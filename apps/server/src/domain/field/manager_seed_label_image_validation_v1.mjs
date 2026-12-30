// Shared exact validation for retained seed photo intake and science evidence.
function jpegDimensionsV1(bytes){
 let offset=2;
 while(offset+3<bytes.length){
  if(bytes[offset++]!==255)return null;
  while(bytes[offset]===255)offset++;
  const marker=bytes[offset++];
  if(marker===0xda||marker===0xd9)return null;
  if(marker===0x01||marker>=0xd0&&marker<=0xd7)continue;
  if(offset+2>bytes.length)return null;
  const size=bytes.readUInt16BE(offset);
  if(size<2||offset+size>bytes.length)return null;
  if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)){
   if(size<8)return null;return [bytes.readUInt16BE(offset+5),bytes.readUInt16BE(offset+3)];
  }
  offset+=size;
 }
 return null;
}
export const MAX_SEED_LABEL_IMAGE_BYTES_V1=4*1024*1024;
export function validateSeedLabelImageV1(bytes,mime){
 if(!Buffer.isBuffer(bytes)||!['image/png','image/jpeg'].includes(mime))throw Error('SEED_LABEL_IMAGE_SIGNATURE');
 if(bytes.length===0||bytes.length>MAX_SEED_LABEL_IMAGE_BYTES_V1)throw Error('SEED_LABEL_IMAGE_SIZE');
 const png=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
 const jpeg=bytes[0]===255&&bytes[1]===216&&bytes.at(-2)===255&&bytes.at(-1)===217;
 if(mime==='image/png'&&!png||mime==='image/jpeg'&&!jpeg)throw Error('SEED_LABEL_IMAGE_SIGNATURE');
 const dimensions=png&&bytes.length>=24&&bytes.toString('ascii',12,16)==='IHDR'?[bytes.readUInt32BE(16),bytes.readUInt32BE(20)]:jpeg?jpegDimensionsV1(bytes):null;
 if(!dimensions||dimensions[0]<1||dimensions[1]<1||dimensions[0]*dimensions[1]>24_000_000)throw Error('SEED_LABEL_IMAGE_DIMENSIONS');
 return dimensions;
}
