import {pathToFileURL} from 'node:url';

const fail=code=>({ok:false,code});
/** GET-only origin check: never return or print response bodies, keys or challenges. */
export async function checkAuthOrigin(input, fetcher=fetch){
  let origin;
  try{
    const url=new URL(input);
    if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)return fail('INVALID_HTTPS_ORIGIN');
    origin=url.origin;
  }catch{return fail('INVALID_HTTPS_ORIGIN');}
  async function get(path){
    try{
      const response=await fetcher(origin+path,{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000),headers:{accept:'application/json'}});
      if(!response.ok)return fail('HTTP_'+response.status);
      if(!response.headers.get('content-type')?.toLowerCase().includes('application/json'))return fail('NON_JSON');
      if(!/(?:^|[,\s])no-store(?:$|[,\s])/i.test(response.headers.get('cache-control')||''))return fail('CACHE_POLICY');
      const body=await response.json();
      return body?.success===true&&body.data&&typeof body.data==='object'&&!Array.isArray(body.data)?{ok:true,data:body.data}:fail('INVALID_ENVELOPE');
    }catch{return fail('UNAVAILABLE');}
  }
  const config=await get('/api/security/challenge');
  if(!config.ok)return fail('CONFIG_'+config.code);
  const c=config.data;
  if(typeof c.enabled!=='boolean'||typeof c.siteKey!=='string'||typeof c.registrationOtpRequired!=='boolean'||(c.enabled&&!c.siteKey.trim()))return fail('INVALID_CONFIG');
  if(c.enabled)return {ok:true,code:'TURNSTILE_CONFIG_REACHABLE_ONLY',mode:'turnstile'};
  const image=await get('/api/auth/otp/captcha/generate?action=login');
  if(!image.ok)return fail('IMAGE_'+image.code);
  const value=image.data;
  if(typeof value.id!=='string'||!/^[a-f0-9-]{36}$/i.test(value.id)||typeof value.svg!=='string'||!/^\s*<svg\b/i.test(value.svg)||'answer' in value||'value' in value)return fail('INVALID_IMAGE_RESPONSE');
  return {ok:true,code:'LOCAL_CHALLENGE_REACHABLE',mode:'local'};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const result=await checkAuthOrigin(process.argv[2]||'');
  console.log(result.code);
  if(!result.ok)process.exitCode=1;
}
