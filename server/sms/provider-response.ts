/** Both provider endpoints return bounded metadata, never message archives. */
export const MAX_SMS_RESPONSE_BYTES=256*1024;
export const SMS_PROVIDER_TIMEOUT_MS=12000;
const BASE='https://login.niazpardaz.ir/api/v2/RestWebApi/';
async function readSmsProviderResponse(response:Response):Promise<unknown>{
 const length=response.headers.get('content-length');
 if(!response.ok||response.redirected||!response.body||(length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX_SMS_RESPONSE_BYTES))){
  await response.body?.cancel().catch(()=>{});
  throw Error('SMS_RESPONSE_INVALID');
 }
 const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
 let bytes=0,text='';
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   bytes+=value.byteLength;
   if(bytes>MAX_SMS_RESPONSE_BYTES)throw Error('SMS_RESPONSE_TOO_LARGE');
   text+=decoder.decode(value,{stream:true});
  }
  return JSON.parse(text+decoder.decode());
 }finally{
  await reader.cancel().catch(()=>{});
  reader.releaseLock();
 }
}

/** Fixed endpoints only, explicit redirect refusal, one request, and the same
 * abort deadline from connection through body consumption. No secret/error
 * payload is included in exceptions returned to the calling route. */
export async function postSmsProvider(endpoint:'SendBatchSms'|'GetBatchDelivery',key:string,payload:object):Promise<unknown>{
 if((endpoint!=='SendBatchSms'&&endpoint!=='GetBatchDelivery')||!key.trim())throw Error('SMS_REQUEST_INVALID');
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),SMS_PROVIDER_TIMEOUT_MS);
 try{
  const response=await fetch(BASE+endpoint,{method:'POST',redirect:'error',credentials:'omit',cache:'no-store',headers:{'X-API-Key':key,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:controller.signal});
  return await readSmsProviderResponse(response);
 }catch{throw Error('SMS_PROVIDER_UNAVAILABLE');}
 finally{clearTimeout(timer);}
}
