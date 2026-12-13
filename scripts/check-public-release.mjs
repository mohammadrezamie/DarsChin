import {pathToFileURL} from 'node:url';

const FULL_SHA=/^[a-f0-9]{40}$/;
const LIMIT=256*1024;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const keys=(value,expected)=>object(value)&&Object.keys(value).length===expected.length&&expected.every(key=>Object.hasOwn(value,key));
const noStore=response=>/(?:^|,)\s*no-store\s*(?:,|$)/i.test(response.headers.get('cache-control')||'');
const failure=code=>({ok:false,code,authorizationGranted:false});
function normalize(input){
  if(!object(input)||typeof input.origin!=='string'||!FULL_SHA.test(input.sha)||!['local','turnstile'].includes(input.mode)||typeof input.registrationOtpRequired!=='boolean'||typeof input.issueLocalChallenge!=='boolean'||(input.issueLocalChallenge&&input.mode!=='local'))throw Error('INVALID_ARGUMENTS');
  const url=new URL(input.origin);
  if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error('INVALID_ORIGIN');
  return {...input,origin:url.origin};
}
export function parseArgs(args){
  const [originFlag,origin,shaFlag,sha,modeFlag,mode,otpFlag,otp,...rest]=args;
  if(originFlag!=='--origin'||shaFlag!=='--sha'||modeFlag!=='--mode'||otpFlag!=='--registration-otp'||!['required','disabled'].includes(otp)||rest.length>1||(rest.length===1&&rest[0]!=='--issue-local-challenge'))throw Error('INVALID_ARGUMENTS');
  return normalize({origin,sha,mode,registrationOtpRequired:otp==='required',issueLocalChallenge:rest.length===1});
}
async function boundedJSON(response){
  const declared=response.headers.get('content-length');
  if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>LIMIT)){
    await response.body?.cancel().catch(()=>{});
    throw Error('BODY_LIMIT');
  }
  if(!response.body)throw Error('INVALID_JSON');
  const reader=response.body.getReader();
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let bytes=0,text='';
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      bytes+=value.byteLength;
      if(bytes>LIMIT)throw Error('BODY_LIMIT');
      text+=decoder.decode(value,{stream:true});
    }
    text+=decoder.decode();
    return JSON.parse(text);
  }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
/** Operator-only HTTPS diagnostic. Never posts, follows redirects, or prints a payload. */
export async function checkPublicRelease(input,fetcher=globalThis.fetch){
  let c;
  try{c=normalize(input);}catch{return failure('INVALID_ARGUMENTS');}
  async function get(stage,path,status,cacheRequired){
    let response;
    try{
      response=await fetcher(c.origin+path,{method:'GET',redirect:'error',cache:'no-store',credentials:'omit',
        headers:{accept:'application/json','cache-control':'no-cache'},signal:AbortSignal.timeout(10000)});
    }catch{return failure(stage+'_UNAVAILABLE');}
    const reject=async code=>{await response.body?.cancel().catch(()=>{});return failure(stage+'_'+code);};
    if(response.redirected)return reject('REDIRECT');
    if(response.status!==status)return reject('HTTP_'+response.status);
    if((response.headers.get('content-type')||'').split(';',1)[0].trim().toLowerCase()!=='application/json')return reject('NON_JSON');
    if(cacheRequired&&!noStore(response))return reject('CACHE_POLICY');
    try{return {ok:true,data:await boundedJSON(response)};}catch{return failure(stage+'_INVALID_OR_OVERSIZED_JSON');}
  }
  const health=await get('HEALTH','/api/health',200,true);
  if(!health.ok)return health;
  if(!object(health.data)||health.data.status!=='ok'||health.data.product!=='درس‌چین'||health.data.releaseSha!==c.sha)return failure('HEALTH_SHA_OR_PRODUCT_MISMATCH');
  const missing=await get('FALLBACK','/api/__vahedchi_release_probe_not_found__',404,true);
  if(!missing.ok)return missing;
  if(!object(missing.data)||missing.data.success!==false||typeof missing.data.error!=='string')return failure('INVALID_API_FALLBACK');
  const config=await get('CAPTCHA','/api/security/challenge',200,true);
  if(!config.ok)return config;
  const envelope=config.data;
  if(!keys(envelope,['success','data'])||envelope.success!==true||!keys(envelope.data,['enabled','siteKey','registrationOtpRequired']))return failure('INVALID_CAPTCHA_CONFIG');
  const cfg=envelope.data;
  if(typeof cfg.enabled!=='boolean'||typeof cfg.registrationOtpRequired!=='boolean'||typeof cfg.siteKey!=='string'||(cfg.enabled?(!cfg.siteKey.trim()||/^[123]x0{8}/.test(cfg.siteKey)):cfg.siteKey!==''))return failure('INVALID_CAPTCHA_CONFIG');
  if(cfg.enabled!==(c.mode==='turnstile'))return failure('CAPTCHA_MODE_MISMATCH');
  if(cfg.registrationOtpRequired!==c.registrationOtpRequired)return failure('REGISTRATION_OTP_POLICY_MISMATCH');
  if(c.issueLocalChallenge){
    // Unlike the preceding GETs, this normal guest endpoint creates one expiring challenge.
    const image=await get('IMAGE','/api/auth/otp/captcha/generate?action=login',200,true);
    if(!image.ok)return image;
    const value=image.data;
    if(!keys(value,['success','data'])||value.success!==true||!keys(value.data,['id','svg'])||typeof value.data.id!=='string'||!UUID.test(value.data.id)||typeof value.data.svg!=='string'||!/^\s*<svg\b/i.test(value.data.svg))return failure('INVALID_LOCAL_CHALLENGE');
  }
  return {ok:true,code:c.issueLocalChallenge?'LOCAL_IMAGE_ISSUED':c.mode==='turnstile'?'TURNSTILE_CONFIG_REACHABLE_ONLY':'LOCAL_CONFIG_REACHABLE_ONLY',sha:c.sha,mode:c.mode,registrationOtpRequired:c.registrationOtpRequired,localChallengeRequested:c.issueLocalChallenge,authenticationVerified:false,smsDeliveryVerified:false,authorizationGranted:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const result=await checkPublicRelease(parseArgs(process.argv.slice(2)));
    console.log(JSON.stringify(result));
    if(!result.ok)process.exitCode=1;
  }catch{console.error('INVALID_ARGUMENTS: --origin https://approved-host --sha <full-lowercase-sha> --mode local|turnstile --registration-otp required|disabled [--issue-local-challenge]');process.exitCode=2;}
}
