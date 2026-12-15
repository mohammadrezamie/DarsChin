import crypto from 'node:crypto';
// Use an installation-specific key. Derive a separate encryption domain from
// the existing server secret when no independent SMS key is supplied.
function encryptionKey(){
 const source=process.env.SMS_CONFIG_ENCRYPTION_KEY||process.env.JWT_SECRET;
 if(!source)throw Error('SMS_SECRET_KEY_UNAVAILABLE');
 return Buffer.from(crypto.hkdfSync('sha256',Buffer.from(source),Buffer.from('vahedchi-sms-v1'),Buffer.from('provider-credential'),32));
}
export function sealSmsKey(value:string){
 const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',encryptionKey(),iv);
 const encrypted=Buffer.concat([cipher.update(value,'utf8'),cipher.final()]);
 return ['v1',iv.toString('base64url'),cipher.getAuthTag().toString('base64url'),encrypted.toString('base64url')].join('.');
}
export function openSmsKey(sealed:string){
 try{
 const [version,iv,tag,body,...extra]=sealed.split('.');
 if(version!=='v1'||extra.length||!iv||!tag||!body)return '';
 const decipher=crypto.createDecipheriv('aes-256-gcm',encryptionKey(),Buffer.from(iv,'base64url'));
 decipher.setAuthTag(Buffer.from(tag,'base64url'));
 return Buffer.concat([decipher.update(Buffer.from(body,'base64url')),decipher.final()]).toString('utf8');
 }catch{return '';}
}
