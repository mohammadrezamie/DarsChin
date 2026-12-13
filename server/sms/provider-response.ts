/** The send response is small metadata, never a message archive. Keep
 * uncertain transport outcomes fail-closed, including oversized replies. */
const MAX_SEND_RESPONSE_BYTES=256*1024;
export async function readSmsSendResponse(response:Response):Promise<unknown>{
 const length=response.headers.get('content-length');
 if(!response.ok||response.redirected||!response.body||(length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX_SEND_RESPONSE_BYTES))){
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
   if(bytes>MAX_SEND_RESPONSE_BYTES)throw Error('SMS_RESPONSE_TOO_LARGE');
   text+=decoder.decode(value,{stream:true});
  }
  return JSON.parse(text+decoder.decode());
 }finally{
  await reader.cancel().catch(()=>{});
  reader.releaseLock();
 }
}
