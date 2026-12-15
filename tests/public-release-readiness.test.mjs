import {describe,it,expect,vi} from 'vitest';
import {checkPublicRelease,parseArgs} from '../scripts/check-public-release.mjs';
const sha='a'.repeat(40),origin='https://preview.invalid';
const input={origin,sha,mode:'local',registrationOtpRequired:true,issueLocalChallenge:false};
const health={status:'ok',product:'درس‌چین',releaseSha:sha};
const missing={success:false,error:'not found'};
const config={success:true,data:{enabled:false,siteKey:'',registrationOtpRequired:true}};
const image={success:true,data:{id:'516c068b-68a5-4bdd-809d-04f8a3548954',svg:'<svg xmlns="http://www.w3.org/2000/svg"></svg>'}};
const json=(value,status=200,cache='no-store',type='application/json')=>new Response(JSON.stringify(value),{status,headers:{'content-type':type,'cache-control':cache}});
const valid=()=>vi.fn().mockResolvedValueOnce(json(health)).mockResolvedValueOnce(json(missing,404)).mockResolvedValueOnce(json(config));
describe('public release reachability, not authentication or deployment approval',()=>{
  it('requires explicit HTTPS origin, exact SHA, provider and OTP policy before requesting anything',async()=>{
    const fetcher=vi.fn();
    for(const override of [{origin:'http://preview.invalid'},{origin:origin+'/path'},{origin:'https://u:p@preview.invalid'},{origin:origin+'/?x=1'},{sha:'a'.repeat(7)},{mode:'other'},{registrationOtpRequired:undefined},{mode:'turnstile',issueLocalChallenge:true}])
      expect((await checkPublicRelease({...input,...override},fetcher)).ok).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
    expect(()=>parseArgs(['--apply'])).toThrow();
    expect(()=>parseArgs(['--origin',origin,'--sha',sha,'--mode','local','--registration-otp','required','--unknown'])).toThrow();
  });
  it('checks one exact release, JSON fallback and configuration without generating a challenge by default',async()=>{
    const fetcher=valid(),result=await checkPublicRelease(input,fetcher);
    expect(result).toMatchObject({ok:true,code:'LOCAL_CONFIG_REACHABLE_ONLY',sha,authenticationVerified:false,smsDeliveryVerified:false,authorizationGranted:false,localChallengeRequested:false});
    expect(fetcher.mock.calls.map(([url])=>url)).toEqual([origin+'/api/health',origin+'/api/__vahedchi_release_probe_not_found__',origin+'/api/security/challenge']);
    for(const [,init] of fetcher.mock.calls)expect(init).toMatchObject({method:'GET',redirect:'error',cache:'no-store',credentials:'omit'});
  });
  it('stops at a wrong release, non-JSON, cacheable or unavailable health response',async()=>{
    for(const response of [json({...health,releaseSha:'b'.repeat(40)}),json(health,200,'public'),json(health,200,'no-store','text/application/json-spoof'),json({},404),new Response('redirect',{status:302})]){
      const fetcher=vi.fn().mockResolvedValueOnce(response);
      expect((await checkPublicRelease(input,fetcher)).ok).toBe(false);
      expect(fetcher).toHaveBeenCalledTimes(1);
    }
    expect((await checkPublicRelease(input,vi.fn().mockRejectedValue(Error('synthetic unavailable')))).code).toBe('HEALTH_UNAVAILABLE');
  });
  it('rejects both declared and streamed oversize data without returning contents',async()=>{
    const declared=new Response('{}',{headers:{'content-type':'application/json','cache-control':'no-store','content-length':'300000'}});
    const streamed=new Response('x'.repeat(300000),{headers:{'content-type':'application/json','cache-control':'no-store'}});
    for(const response of [declared,streamed]){
      const result=await checkPublicRelease(input,vi.fn().mockResolvedValue(response));
      expect(result).toEqual({ok:false,code:'HEALTH_INVALID_OR_OVERSIZED_JSON',authorizationGranted:false});
    }
  });
  it('refuses frontend fallbacks before looking at CAPTCHA',async()=>{
    for(const response of [json(missing,200),json(missing,404,'public'),json({},404)]){
      const fetcher=vi.fn().mockResolvedValueOnce(json(health)).mockResolvedValueOnce(response);
      expect((await checkPublicRelease(input,fetcher)).ok).toBe(false);
      expect(fetcher).toHaveBeenCalledTimes(2);
    }
  });
  it('requires exact provider and registration policy, rejects unexpected config fields',async()=>{
    for(const data of [{...config.data,registrationOtpRequired:false},{...config.data,enabled:true,siteKey:'public-site-key'},{...config.data,siteKey:'unexpected'},{...config.data,secret:'synthetic'}]){
      const fetcher=vi.fn().mockResolvedValueOnce(json(health)).mockResolvedValueOnce(json(missing,404)).mockResolvedValueOnce(json({success:true,data}));
      expect((await checkPublicRelease(input,fetcher)).ok).toBe(false);
      expect(fetcher).toHaveBeenCalledTimes(3);
    }
  });
  it('reports Turnstile configuration only, refuses public test keys',async()=>{
    for(const [siteKey,ok] of [['public-site-key',true],['1x00000000000000000000AA',false]]){
      const fetcher=vi.fn().mockResolvedValueOnce(json(health)).mockResolvedValueOnce(json(missing,404)).mockResolvedValueOnce(json({success:true,data:{...config.data,enabled:true,siteKey}}));
      const result=await checkPublicRelease({...input,mode:'turnstile'},fetcher);
      expect(result.ok).toBe(ok);
      if(ok)expect(result).toMatchObject({code:'TURNSTILE_CONFIG_REACHABLE_ONLY',authenticationVerified:false});
      expect(fetcher).toHaveBeenCalledTimes(3);
    }
  });
  it('only issues one normal image when explicitly opted in and never exposes challenge data',async()=>{
    const fetcher=valid().mockResolvedValueOnce(json(image));
    const result=await checkPublicRelease({...input,issueLocalChallenge:true},fetcher);
    expect(result).toMatchObject({ok:true,code:'LOCAL_IMAGE_ISSUED',localChallengeRequested:true,authenticationVerified:false});
    expect(JSON.stringify(result)).not.toContain(image.data.id);
    expect(JSON.stringify(result)).not.toContain('<svg');
    expect(fetcher.mock.calls[3][0]).toBe(origin+'/api/auth/otp/captcha/generate?action=login');
    expect(fetcher).toHaveBeenCalledTimes(4);
  });
  it('fails closed on malformed or unexpected image payloads',async()=>{
    for(const data of [{...image.data,id:'bad'},{...image.data,svg:'not-svg'},{...image.data,answer:'synthetic'},{...image.data,value:'synthetic'}]){
      const result=await checkPublicRelease({...input,issueLocalChallenge:true},valid().mockResolvedValueOnce(json({success:true,data})));
      expect(result.code).toBe('INVALID_LOCAL_CHALLENGE');
    }
  });
});
