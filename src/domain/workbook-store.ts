// A deliberately small STORE-only ZIP writer for bounded, generated XLSX parts.
// No external input filenames, decompression, networking, or dynamic code.
const encoder=new TextEncoder();
function crc32(data:Uint8Array){
  let crc=0xffffffff;
  for(const byte of data){
    crc^=byte;
    for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  return (crc^0xffffffff)>>>0;
}
export function storeWorkbookParts(parts:ReadonlyMap<string,string>):ArrayBuffer{
  if(parts.size<1||parts.size>32)throw Error('Invalid workbook part count');
  const chunks:Uint8Array[]=[];const central:Uint8Array[]=[];
  let offset=0,centralSize=0;
  for(const [name,text] of parts){
    if(!/^[A-Za-z0-9_.\/\[\]-]+$/.test(name)||name.startsWith('/')||name.split('/').includes('..'))
      throw Error('Invalid generated workbook path');
    const filename=encoder.encode(name),data=encoder.encode(text),crc=crc32(data);
    if(data.length>4_000_000||offset+data.length>16_000_000)throw Error('Workbook exceeds export limit');
    const local=new Uint8Array(30+filename.length),l=new DataView(local.buffer);
    l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);
    l.setUint16(12,33,true);l.setUint32(14,crc,true);
    l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);
    l.setUint16(26,filename.length,true);local.set(filename,30);
    chunks.push(local,data);
    const entry=new Uint8Array(46+filename.length),v=new DataView(entry.buffer);
    v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);
    v.setUint16(14,33,true);v.setUint32(16,crc,true);v.setUint32(20,data.length,true);
    v.setUint32(24,data.length,true);v.setUint16(28,filename.length,true);v.setUint32(42,offset,true);
    entry.set(filename,46);central.push(entry);centralSize+=entry.length;
    offset+=local.length+data.length;
  }
  const end=new Uint8Array(22),e=new DataView(end.buffer);
  e.setUint32(0,0x06054b50,true);e.setUint16(8,parts.size,true);e.setUint16(10,parts.size,true);
  e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
  const buffer=new ArrayBuffer(offset+centralSize+end.length),out=new Uint8Array(buffer);
  let cursor=0;
  for(const chunk of [...chunks,...central,end]){out.set(chunk,cursor);cursor+=chunk.length;}
  return buffer;
}
