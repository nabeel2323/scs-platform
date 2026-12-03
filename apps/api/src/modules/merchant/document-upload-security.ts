import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { createConnection } from 'node:net';
const MAX_FILE_BYTES=10*1024*1024, MAX_DOCX_ENTRIES=1000, MAX_DOCX_EXPANDED_BYTES=50*1024*1024, MAX_DOCX_COMPRESSION_RATIO=100;

export function validateDocumentContent(bytes:Buffer,fileName:string,declaredMime:string):{mimeType:string;sha256:string}{
 if(!bytes.length||bytes.length>MAX_FILE_BYTES)throw new BadRequestException('Document is empty or exceeds the 10 MiB limit');
 const ext=fileName.toLowerCase().split('.').pop();let detected:string|null=null;
 if(bytes.subarray(0,5).toString('ascii')==='%PDF-'&&bytes.includes(Buffer.from('%%EOF')))detected='application/pdf';
 else if(bytes.length>=8&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))){if(bytes.length<33||bytes.toString('ascii',12,16)!=='IHDR'||bytes.readUInt32BE(16)===0||bytes.readUInt32BE(20)===0)throw new BadRequestException('PNG document structure is invalid');detected='image/png';}
 else if(bytes.length>=4&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff){validateJpeg(bytes);detected='image/jpeg';}
 else if(bytes.length>=8&&bytes.subarray(0,8).equals(Buffer.from([0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1])))detected='application/msword';
 else if(bytes.length>=4&&bytes[0]===0x50&&bytes[1]===0x4b&&bytes[2]===0x03&&bytes[3]===0x04){validateDocxZip(bytes);detected='application/vnd.openxmlformats-officedocument.wordprocessingml.document';}
 const allowed:Record<string,string>={pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'};
 if(!detected||detected!==declaredMime||allowed[ext||'']!==detected)throw new BadRequestException('Document content does not match an accepted file format, extension and MIME type');
 return {mimeType:detected,sha256:createHash('sha256').update(bytes).digest('hex')};
}
function validateJpeg(bytes:Buffer):void {
 if(bytes[bytes.length-2]!==0xff||bytes[bytes.length-1]!==0xd9)throw new BadRequestException('JPEG end marker is missing');
 let pos=2,hasFrame=false,foundScan=false;
 const frameMarkers=new Set([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf]);
 while(pos<bytes.length-2){
  if(bytes[pos]!==0xff)throw new BadRequestException('JPEG marker stream is malformed');
  while(pos<bytes.length&&bytes[pos]===0xff)pos++;
  const marker=bytes[pos++] ?? -1;
  if(marker===0xda){foundScan=true;break;}
  if(marker===0xd9)break;
  if(marker===0x01||(marker>=0xd0&&marker<=0xd7))continue;
  if(pos+2>bytes.length)throw new BadRequestException('JPEG segment is truncated');
  const length=bytes.readUInt16BE(pos);
  if(length<2||pos+length>bytes.length)throw new BadRequestException('JPEG segment length is invalid');
  if(frameMarkers.has(marker)){
   if(length<7||bytes.readUInt16BE(pos+3)===0||bytes.readUInt16BE(pos+5)===0)throw new BadRequestException('JPEG frame dimensions are invalid');
   hasFrame=true;
  }
  pos+=length;
 }
 if(!hasFrame||!foundScan)throw new BadRequestException('JPEG image frame or scan data is missing');
}

function validateDocxZip(bytes:Buffer):void{
 const min=Math.max(0,bytes.length-65557);let eocd=-1;for(let i=bytes.length-22;i>=min;i--)if(bytes.readUInt32LE(i)===0x06054b50){eocd=i;break;}
 if(eocd<0)throw new BadRequestException('DOCX ZIP directory is missing');
 const entries=bytes.readUInt16LE(eocd+10),size=bytes.readUInt32LE(eocd+12),offset=bytes.readUInt32LE(eocd+16);
 if(bytes.readUInt16LE(eocd+4)!==0||bytes.readUInt16LE(eocd+6)!==0||entries<2||entries>MAX_DOCX_ENTRIES||size>1048576||offset+size>eocd||entries===0xffff||size===0xffffffff||offset===0xffffffff)throw new BadRequestException('DOCX archive exceeds safe structural limits');
 let pos=offset,total=0,types=false,document=false;
 for(let i=0;i<entries;i++){if(pos+46>bytes.length||bytes.readUInt32LE(pos)!==0x02014b50)throw new BadRequestException('DOCX central directory is malformed');
  const flags=bytes.readUInt16LE(pos+8),method=bytes.readUInt16LE(pos+10),compressed=bytes.readUInt32LE(pos+20),expanded=bytes.readUInt32LE(pos+24),nl=bytes.readUInt16LE(pos+28),el=bytes.readUInt16LE(pos+30),cl=bytes.readUInt16LE(pos+32),end=pos+46+nl+el+cl;
  if(end>bytes.length||(flags&1)!==0||![0,8].includes(method)||compressed===0xffffffff||expanded===0xffffffff)throw new BadRequestException('DOCX contains an unsupported or unsafe ZIP entry');
  const name=bytes.toString('utf8',pos+46,pos+46+nl);if(name.startsWith('/')||name.split('/').includes('..'))throw new BadRequestException('DOCX contains an unsafe archive path');
  total+=expanded;if(total>MAX_DOCX_EXPANDED_BYTES||(compressed===0?expanded>0:expanded/compressed>MAX_DOCX_COMPRESSION_RATIO))throw new BadRequestException('DOCX archive expansion ratio exceeds safe limits');
  if(name==='[Content_Types].xml')types=true;if(name==='word/document.xml')document=true;pos=end;
 }
 if(pos>offset+size||!types||!document)throw new BadRequestException('DOCX package is incomplete or malformed');
}
export async function scanDocumentWithClamAv(bytes:Buffer):Promise<{engine:string;version:string;scannedAt:Date}>{
 const host=process.env['CLAMAV_HOST'],port=Number(process.env['CLAMAV_PORT']||3310),version=process.env['CLAMAV_VERSION'];
 if(!host||!version||!Number.isInteger(port)||port<1||port>65535)throw new ServiceUnavailableException('Document malware scanning is not configured');
 const frames:Buffer[]=[Buffer.from('zINSTREAM\0')];for(let off=0;off<bytes.length;off+=65536){const part=bytes.subarray(off,Math.min(off+65536,bytes.length)),len=Buffer.alloc(4);len.writeUInt32BE(part.length);frames.push(len,part);}frames.push(Buffer.alloc(4));
 const reply=await new Promise<string>((resolve,reject)=>{const socket=createConnection({host,port});let output='',done=false;const finish=(err?:Error)=>{if(done)return;done=true;socket.destroy();if(err)reject(err);else resolve(output);};socket.setTimeout(15000);socket.on('connect',()=>socket.end(Buffer.concat(frames)));socket.on('data',(data:Buffer)=>{output+=data.toString('utf8');if(output.length>2048)finish(new Error('response too large'));});socket.on('timeout',()=>finish(new Error('timeout')));socket.on('error',()=>finish(new Error('connection failed')));socket.on('end',()=>finish());}).catch(()=>{throw new ServiceUnavailableException('Document malware scanner is unavailable');});
 if(/FOUND/i.test(reply))throw new BadRequestException('Document failed malware scanning');if(!/stream:\s*OK/i.test(reply))throw new ServiceUnavailableException('Document malware scanner returned an invalid response');
 return {engine:'ClamAV',version,scannedAt:new Date()};
}
