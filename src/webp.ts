import {maxPhotoBytes} from './content.ts'

const four=(b:Uint8Array,o:number)=>String.fromCharCode(...b.slice(o,o+4))
const le24=(b:Uint8Array,o:number)=>b[o]+b[o+1]*256+b[o+2]*65536
const metadataTags=new Set(['ICCP','EXIF','XMP '])
const metadataFlags=0x20|0x08|0x04

function chunks(b:Uint8Array){
 if(b.length<30||b.length>maxPhotoBytes||four(b,0)!=='RIFF'||four(b,8)!=='WEBP')throw Error('Choose a supported WebP image under 300 KB.')
 const dv=new DataView(b.buffer,b.byteOffset,b.byteLength)
 if(dv.getUint32(4,true)+8!==b.length)throw Error('Invalid WebP image.')
 const result:{tag:string;offset:number;start:number;length:number;next:number}[]=[]
 let offset=12
 while(offset+8<=b.length){
  const tag=four(b,offset),length=dv.getUint32(offset+4,true),start=offset+8,next=start+length+(length%2)
  if(next>b.length)throw Error('Invalid WebP image length.')
  result.push({tag,offset,start,length,next});offset=next
 }
 if(offset!==b.length)throw Error('Invalid WebP image length.')
 return result
}

// Only the image container is rewritten. The compressed pixel data is untouched.
// Some browser canvas encoders add ICC/EXIF chunks even after rasterizing a photo.
// Remove all recognized metadata, clear its VP8X feature bits, and retain alpha.
// Animation, reserved feature bits, unknown chunks and malformed frames still fail.
// Run this in both the browser and Worker so neither old clients nor direct uploads
// can save metadata in the library.
export function stripWebpMetadata(b:Uint8Array):Uint8Array<ArrayBuffer>{
 const parts=chunks(b)
 const retained=parts.filter(c=>!metadataTags.has(c.tag))
 for(const c of parts){
  if(c.tag==='ANIM'||c.tag==='ANMF')throw Error('Animated images are not accepted. Choose a still photo.')
  if(c.tag==='VP8X'&&(c.length!==10||(b[c.start]&~(metadataFlags|0x10))!==0))throw Error('Animated or unsupported WebP images are not accepted.')
 }
 const cleaned=new Uint8Array(12+retained.reduce((total,c)=>total+c.next-c.offset,0))
 cleaned.set(b.subarray(0,12));let position=12
 for(const c of retained){
  cleaned.set(b.subarray(c.offset,c.next),position)
  if(c.tag==='VP8X')cleaned[position+8]&=~metadataFlags
  // RIFF padding is not part of the pixel stream or metadata.
  if(c.length%2)cleaned[position+8+c.length]=0
  position+=c.next-c.offset
 }
 new DataView(cleaned.buffer).setUint32(4,cleaned.length-8,true)
 webpDimensions(cleaned)
 return cleaned
}

export function webpDimensions(b:Uint8Array){
 const parts=chunks(b),dv=new DataView(b.buffer,b.byteOffset,b.byteLength)
 let width=0,height=0,frame=false,extended=false,alpha=false,lossless=false,flags=0
 for(const {tag,offset,start,length} of parts){
  if(tag==='VP8X'){
   if(offset!==12||extended||frame||length!==10||(b[start]&~0x10)!==0||b[start+1]||b[start+2]||b[start+3])throw Error('Animated or metadata-containing images are not accepted.')
   flags=b[start];extended=true;width=le24(b,start+4)+1;height=le24(b,start+7)+1
  }else if(tag==='VP8 '){
   if(frame||length<10||(b[start]&1)!==0||b[start+3]!==0x9d||b[start+4]!==1||b[start+5]!==0x2a)throw Error('Invalid WebP frame.')
   const w=dv.getUint16(start+6,true)&0x3fff,h=dv.getUint16(start+8,true)&0x3fff
   if(extended&&(w!==width||h!==height))throw Error('Invalid WebP dimensions.');width=w;height=h;frame=true
  }else if(tag==='VP8L'){
   if(frame||alpha||length<5||b[start]!==0x2f)throw Error('Invalid WebP frame.')
   const packed=dv.getUint32(start+1,true),w=(packed&0x3fff)+1,h=((packed>>>14)&0x3fff)+1
   if(extended&&(w!==width||h!==height))throw Error('Invalid WebP dimensions.');width=w;height=h;frame=true;lossless=true
  }else if(tag==='ALPH'){
   if(!extended||!(flags&0x10)||frame||alpha||length<1)throw Error('Invalid WebP transparency chunk.')
   alpha=true
  }else throw Error('Image contains unsupported metadata or frames.')
 }
 if(!frame||width<1||height<1||width>1600||height>1600||(!lossless&&Boolean(flags&0x10)!==alpha))throw Error('Image must be a single frame no larger than 1600 pixels per side.')
 return {width,height}
}
