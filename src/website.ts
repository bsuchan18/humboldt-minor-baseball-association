import {maxPhotoBytes,maxPhotos,photoIds,uploadPath,validateSite,withDefaults,type MediaItem,type SiteDocument,type WebsiteState} from './content.ts'
import type {Role} from './publishing.ts'

type Row={year:number;revision:number;published:string;draft:string|null;previous:string|null;updated_at:string}
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
const parse=(s:string|null,base:unknown)=>s?withDefaults(JSON.parse(s)):withDefaults(base)
export async function loadWebsite(db:D1Database,year:number,base:unknown){
 const row=await db.prepare('SELECT * FROM website_content WHERE year = ?').bind(year).first<Row>()
 return {row,published:parse(row?.published??null,base),draft:row?.draft?parse(row.draft,base):null,previous:row?.previous?parse(row.previous,base):null}
}
function view(state:Awaited<ReturnType<typeof loadWebsite>>):WebsiteState {return {revision:state.row?.revision??0,published:state.published,draft:state.draft,hasPrevious:!!state.previous,updatedAt:state.row?.updated_at??null,guideYear:Number(state.published.season)}}
async function readJson(req:Request,limit:number){
 const declared=Number(req.headers.get('Content-Length')??0)
 if(declared>limit)throw Error('Request is too large.')
 const reader=req.body?.getReader();if(!reader)throw Error('Request body is required.')
 const chunks:Uint8Array[]=[];let size=0
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw Error('Request is too large.')}chunks.push(value)}}finally{reader.releaseLock()}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}
 return JSON.parse(new TextDecoder().decode(bytes)) as Record<string,unknown>
}
const canWrite=(req:Request)=>req.method==='POST'&&req.headers.get('Origin')===new URL(req.url).origin&&req.headers.get('Content-Type')==='application/json'
export async function websiteApi(req:Request,db:D1Database,year:number,base:unknown,role:Role|string|null){
 if(role!=='Editor')return json({error:'Only editors can manage website content.'},403)
 const current=await loadWebsite(db,year,base)
 if(req.method==='GET')return json(view(current))
 if(!canWrite(req))return json({error:'Request denied'},403)
 try{
  const input=await readJson(req,300_000),revision=current.row?.revision??0
  if(input.revision!==revision)return json({error:'Someone else updated the website. Reload before saving.'},409)
  let {published,draft,previous}=current
  switch(input.action){
   case 'save':draft=validateSite(input.content,published);break
   case 'publish':if(!draft)throw Error('Save a draft before publishing.');previous=published;published=validateSite(draft,published);draft=null;break
   case 'discard':if(!draft)throw Error('There is no saved draft.');draft=null;break
   case 'restore':if(draft)throw Error('Publish or discard the saved draft before restoring.');if(!previous)throw Error('There is no previous version.');[published,previous]=[previous,published];break
   case 'clearPrevious':previous=null;break
   default:throw Error('Unknown website action.')
  }
  const refs=JSON.stringify([...new Set([published,draft,previous].flatMap(s=>s?photoIds(s):[]))])
  // Check media references inside the write itself so a concurrent delete cannot orphan a photo.
  const saved=await db.prepare(`INSERT INTO website_content(year,revision,published,draft,previous,updated_at)
   SELECT ?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM json_each(?) ref WHERE NOT EXISTS (SELECT 1 FROM website_media m WHERE m.id=ref.value))
   ON CONFLICT(year) DO UPDATE SET revision=excluded.revision,published=excluded.published,draft=excluded.draft,previous=excluded.previous,updated_at=excluded.updated_at WHERE website_content.revision=?
   RETURNING revision`).bind(year,revision+1,JSON.stringify(published),draft?JSON.stringify(draft):null,previous?JSON.stringify(previous):null,new Date().toISOString(),refs,revision).first()
  if(!saved)return json({error:'Content or photo library changed. Reload and check that selected photos are still available.'},409)
  return json(view(await loadWebsite(db,year,base)))
 }catch(error){return json({error:error instanceof Error?error.message:'Unable to update website.'},400)}
}
const four=(b:Uint8Array,o:number)=>String.fromCharCode(...b.slice(o,o+4))
const le24=(b:Uint8Array,o:number)=>b[o]+b[o+1]*256+b[o+2]*65536
export function webpDimensions(b:Uint8Array){
 if(b.length<30||b.length>maxPhotoBytes||four(b,0)!=='RIFF'||four(b,8)!=='WEBP')throw Error('Choose a supported WebP image under 300 KB.')
 const dv=new DataView(b.buffer,b.byteOffset,b.byteLength)
 if(dv.getUint32(4,true)+8!==b.length)throw Error('Invalid WebP image.')
 let width=0,height=0,frame=false,extended=false,offset=12
 while(offset+8<=b.length){
  const tag=four(b,offset),length=dv.getUint32(offset+4,true),start=offset+8,end=start+length
  if(end>b.length||end+(length%2)>b.length)throw Error('Invalid WebP image length.')
  if(tag==='VP8X'){
   if(extended||frame||length!==10||(b[start]&~0x10)!==0)throw Error('Animated or metadata-containing images are not accepted.')
   extended=true;width=le24(b,start+4)+1;height=le24(b,start+7)+1
  }else if(tag==='VP8 '){
   if(frame||length<10||(b[start]&1)!==0||b[start+3]!==0x9d||b[start+4]!==1||b[start+5]!==0x2a)throw Error('Invalid WebP frame.')
   const w=dv.getUint16(start+6,true)&0x3fff,h=dv.getUint16(start+8,true)&0x3fff
   if(extended&&(w!==width||h!==height))throw Error('Invalid WebP dimensions.');width=w;height=h;frame=true
  }else if(tag==='VP8L'){
   if(frame||length<5||b[start]!==0x2f)throw Error('Invalid WebP frame.')
   const packed=dv.getUint32(start+1,true),w=(packed&0x3fff)+1,h=((packed>>>14)&0x3fff)+1
   if(extended&&(w!==width||h!==height))throw Error('Invalid WebP dimensions.');width=w;height=h;frame=true
  }else if(tag!=='ALPH'||!extended||frame)throw Error('Image contains unsupported metadata or frames.')
  offset=end+(length%2)
 }
 if(offset!==b.length||!frame||width<1||height<1||width>1600||height>1600)throw Error('Image must be a single frame no larger than 1600 pixels per side.')
 return {width,height}
}
type MediaRow={id:string;name:string;alt:string;bytes:number;width:number;height:number;created_at:string}
const mediaItem=(r:MediaRow):MediaItem=>({id:r.id,name:r.name,alt:r.alt,bytes:r.bytes,width:r.width,height:r.height,createdAt:r.created_at,path:`assets/uploads/${r.id}.webp`})
async function library(db:D1Database){const rows=await db.prepare('SELECT id,name,alt,bytes,width,height,created_at FROM website_media ORDER BY created_at DESC,id').all<MediaRow>();return {items:rows.results.map(mediaItem),limit:maxPhotos,maxBytes:maxPhotoBytes,usedBytes:rows.results.reduce((sum,r)=>sum+r.bytes,0)}}
export async function mediaApi(req:Request,db:D1Database,role:Role|string|null){
 if(role!=='Editor')return json({error:'Only editors can manage media.'},403)
 if(req.method==='GET')return json(await library(db))
 if(!canWrite(req))return json({error:'Request denied'},403)
 try{
  const input=await readJson(req,410_000)
  if(input.action==='upload'){
   const {name,alt,image,permission}=input
   if(typeof name!=='string'||!name.trim()||name.length>120||typeof alt!=='string'||!alt.trim()||alt.length>180)throw Error('Enter a photo name and an accessible description.')
   if(permission!==true)throw Error('Confirm that HMBA has permission to use this image on the website.')
   if(typeof image!=='string'||image.length>400_000||!/^([A-Za-z0-9+/]{4})*([A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(image))throw Error('Invalid photo data.')
   const raw=atob(image),data=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)data[i]=raw.charCodeAt(i)
   const {width,height}=webpDimensions(data)
   const id=crypto.randomUUID(),createdAt=new Date().toISOString()
   const saved=await db.prepare(`INSERT INTO website_media(id,name,alt,bytes,width,height,created_at,body) SELECT ?,?,?,?,?,?,?,? WHERE (SELECT count(*) FROM website_media) < ? RETURNING id`).bind(id,name.trim(),alt.trim(),data.byteLength,width,height,createdAt,data.buffer,maxPhotos).first()
   if(!saved)return json({error:'Photo library is full. Remove unused photos before uploading more.'},409)
   return json({...await library(db),uploaded:mediaItem({id,name:name.trim(),alt:alt.trim(),bytes:data.byteLength,width,height,created_at:createdAt})},201)
  }
  if(input.action==='delete'){
   const id=input.id
   if(typeof id!=='string'||!uploadPath.test(`assets/uploads/${id}.webp`))throw Error('Invalid photo.')
   const path=`assets/uploads/${id}.webp`
   const deleted=await db.prepare(`DELETE FROM website_media WHERE id=? AND NOT EXISTS(SELECT 1 FROM website_content WHERE instr(published,?)>0 OR instr(coalesce(draft,''),?)>0 OR instr(coalesce(previous,''),?)>0) RETURNING id`).bind(id,path,path,path).first()
   if(!deleted)return json({error:'Photo is in use or no longer exists. Remove it from website content, publish the change, and clear the previous version if needed.'},409)
   return json(await library(db))
  }
  if(input.action==='update'){
   const {id,name,alt}=input
   if(typeof id!=='string'||!uploadPath.test(`assets/uploads/${id}.webp`))throw Error('Invalid photo.')
   if(typeof name!=='string'||!name.trim()||name.length>120||typeof alt!=='string'||!alt.trim()||alt.length>180)throw Error('Enter a photo name and an accessible description.')
   const updated=await db.prepare('UPDATE website_media SET name=?,alt=? WHERE id=? RETURNING id').bind(name.trim(),alt.trim(),id).first()
   if(!updated)return json({error:'This photo no longer exists.'},404)
   return json(await library(db))
  }
  throw Error('Unknown media action.')
 }catch(error){return json({error:error instanceof Error?error.message:'Unable to update the photo library.'},400)}
}

export function renderSiteHtml(response:Response,site:SiteDocument,preview:boolean){
 if(!response.ok||!response.headers.get('Content-Type')?.includes('text/html'))return response
 const copy=site.copy as Record<string,string>,links=site.links as Record<string,string>,visibility=site.visibility as Record<string,boolean>
 const rewrite=new HTMLRewriter()
  .on('[data-copy]',{element(el){const key=el.getAttribute('data-copy')??'';if(typeof copy[key]==='string')el.setInnerContent(copy[key])}})
  .on('[data-link]',{element(el){const value=links[el.getAttribute('data-link')??''];try{const url=new URL(value);if(url.protocol==='https:'&&!url.username&&!url.password)el.setAttribute('href',url.href)}catch{/* keep fallback if the existing seed has no link */}}})
  .on('[data-section]',{element(el){if(visibility[el.getAttribute('data-section')??'']===false)el.setAttribute('hidden','')}})
  .on('title',{element(el){el.setInnerContent(copy.seoTitle)}})
  .on('meta[name="description"]',{element(el){el.setAttribute('content',copy.seoDescription)}})
  .on('#public-phone',{element(el){el.setInnerContent(copy.phone);if(copy.phone)el.setAttribute('href','tel:'+copy.phone.replace(/[^0-9+]/g,''));else el.setAttribute('hidden','')}})
 if(preview)rewrite.on('body',{element(el){el.prepend('<div class="draft-preview-banner">DRAFT PREVIEW — saved website changes are not live.</div>',{html:true})}})
 const transformed=rewrite.transform(response),headers=new Headers(transformed.headers)
 headers.set('Cache-Control','private, no-store')
 // A CDN asset ETag relates to the original file, not its content-driven rewrite.
 headers.delete('ETag');headers.delete('Content-Length')
 return new Response(transformed.body,{status:transformed.status,headers})
}
export async function servePhoto(db:D1Database,path:string,year:number,base:unknown,role:Role|string|null){
 const match=uploadPath.exec(path);if(!match)return new Response(null,{status:404})
 if(role!=='Editor'&&!photoIds((await loadWebsite(db,year,base)).published).includes(match[1]))return new Response(null,{status:404,headers:{'Cache-Control':'no-store'}})
 const row=await db.prepare('SELECT body FROM website_media WHERE id=?').bind(match[1]).first<{body:ArrayBuffer|number[]}>()
 if(!row)return new Response(null,{status:404,headers:{'Cache-Control':'no-store'}})
 const body=row.body instanceof ArrayBuffer?row.body:Uint8Array.from(row.body).buffer
 return new Response(body,{headers:{'Content-Type':'image/webp','X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store'}})
}
