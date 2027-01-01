import {describe,it,expect,vi} from 'vitest';
import {checkAuthOrigin} from '../scripts/check-auth-origin.mjs';
const origin='https://preview.invalid';
const config=(data={enabled:false,siteKey:'',registrationOtpRequired:false})=>({success:true,data});
const json=(data,status=200,cache='no-store')=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json','cache-control':cache}});
const image={success:true,data:{id:'12345678-1234-1234-1234-123456789abc',svg:'<svg xmlns="http://www.w3.org/2000/svg"></svg>'}};
describe('public authentication origin readiness',()=>{
  it('rejects invalid origins without issuing a request',async()=>{
    const fetcher=vi.fn();
    for(const input of ['http://preview.invalid','https://preview.invalid/path','https://u:p@preview.invalid','https://preview.invalid/?q=1'])expect((await checkAuthOrigin(input,fetcher)).ok).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('reports the static deployment 404 without reading or printing the response',async()=>{
    const fetcher=vi.fn(async()=>new Response('not found',{status:404}));
    expect(await checkAuthOrigin(origin,fetcher)).toEqual({ok:false,code:'CONFIG_HTTP_404'});
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('fails closed on missing no-store and non-JSON',async()=>{
    expect((await checkAuthOrigin(origin,async()=>json(config(),200,'public'))).code).toBe('CONFIG_CACHE_POLICY');
    expect((await checkAuthOrigin(origin,async()=>new Response('<html></html>'))).code).toBe('CONFIG_NON_JSON');
  });
  it('reports local challenge reachability without returning the challenge contents',async()=>{
    const fetcher=vi.fn().mockResolvedValueOnce(json(config())).mockResolvedValueOnce(json(image));
    expect(await checkAuthOrigin(origin,fetcher)).toEqual({ok:true,code:'LOCAL_CHALLENGE_REACHABLE',mode:'local'});
    expect(fetcher.mock.calls.map(([url])=>url)).toEqual([origin+'/api/security/challenge',origin+'/api/auth/otp/captcha/generate?action=login']);
    for(const [,init] of fetcher.mock.calls){expect(init.method).toBe('GET');expect(init.redirect).toBe('error');}
  });
  it('does not silently switch provider modes or treat public configuration as a solved challenge',async()=>{
    const fetcher=vi.fn(async()=>json(config({enabled:true,siteKey:'public-site-key',registrationOtpRequired:true})));
    expect(await checkAuthOrigin(origin,fetcher)).toEqual({ok:true,code:'TURNSTILE_CONFIG_REACHABLE_ONLY',mode:'turnstile'});
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect((await checkAuthOrigin(origin,async()=>json(config({enabled:true,siteKey:'',registrationOtpRequired:true})))).ok).toBe(false);
  });
  it('rejects malformed or leaked local challenge responses',async()=>{
    for(const data of [{...image.data,answer:'synthetic'},{...image.data,value:'synthetic'},{...image.data,svg:'not-svg'}]){
      const fetcher=vi.fn().mockResolvedValueOnce(json(config())).mockResolvedValueOnce(json({success:true,data}));
      expect((await checkAuthOrigin(origin,fetcher)).code).toBe('INVALID_IMAGE_RESPONSE');
    }
  });
});
