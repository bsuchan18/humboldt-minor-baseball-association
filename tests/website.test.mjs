import test from 'node:test'
import assert from 'node:assert/strict'
import {Miniflare} from 'miniflare'
import {build} from 'esbuild'
import {readFileSync} from 'node:fs'
import seed from '../seed/site-data.json' with {type:'json'}
import {withDefaults,validateSite,maxPhotos} from '../src/content.ts'
import {webpDimensions} from '../src/website.ts'
import {stripWebpMetadata} from '../src/webp.ts'
import {emptyTags,defaultPhotoFilters,filterPhotos,photoPage,photoPageSize,validatePhotoTags} from '../src/media.ts'
const fixture='UklGRkYAAABXRUJQVlA4IDoAAABQAwCdASpAACAAPmEwlUekIyIhJAgAgAwJZwB2AABGlCiZYAD+9Ykf//jePAryXZX//0KNlE0mAAAA'
const fixtureBytes=Uint8Array.from(Buffer.from(fixture,'base64'))
const chunk=(tag,bytes)=>{const header=Buffer.alloc(8);header.write(tag,'ascii');header.writeUInt32LE(bytes.length,4);return Buffer.concat([header,Buffer.from(bytes),Buffer.alloc(bytes.length%2)])}
const riff=(...chunks)=>{const result=Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBP'),...chunks]);result.writeUInt32LE(result.length-8,4);return Uint8Array.from(result)}
const extended=(flags)=>chunk('VP8X',[flags,0,0,0,63,0,0,31,0,0])
const frame=fixtureBytes.subarray(12)
// Canvas encoders can emit an extended WebP with a color profile and/or generated EXIF.
const withMetadata=riff(extended(0x2c),chunk('ICCP',Buffer.from('sample color profile')),frame,chunk('EXIF',Buffer.from('synthetic metadata')),chunk('XMP ',Buffer.from('synthetic XMP')))
const cleanExtended=riff(extended(0),frame)
const initial=withDefaults(seed)
test('photo browsing supports 500 photos, search by tags, combined filters and bounded pages',()=>{
 const items=Array.from({length:500},(_,i)=>({path:`test/${i}`,name:`Photo ${i}`,alt:i===20?'Pitcher on the mound':'Team sample',createdAt:new Date(2026,0,1,0,0,i).toISOString(),tags:i%2===0?{category:'Game action',division:'11U',season:2026}:{...emptyTags}}))
 const recent=filterPhotos(items,defaultPhotoFilters);assert.equal(recent[0].name,'Photo 499');assert.equal(photoPage(recent,0).items.length,photoPageSize);assert.equal(photoPage(recent,999).items.length,8)
 assert.equal(photoPage(recent,999).page,41);assert.equal(photoPage([],9).page,0)
 assert.equal(filterPhotos(items,{...defaultPhotoFilters,query:'PITCHER 11u',category:'Game action',division:'11U',season:'2026'})[0].name,'Photo 20')
 assert.equal(filterPhotos(items,{...defaultPhotoFilters,category:'untagged'}).length,250)
 assert.equal(filterPhotos([...items,{...items[0],path:'built-in',builtin:true}],{...defaultPhotoFilters,source:'builtin'}).length,1)
 assert.deepEqual(validatePhotoTags(undefined),emptyTags);assert.deepEqual(validatePhotoTags({category:'Sponsors',division:'',season:2027}),{category:'Sponsors',division:'',season:2027})
 for(const tags of [[],{category:'Unknown'},{division:'8U'},{season:'2026'},{season:2026.1},{season:1800}])assert.throws(()=>validatePhotoTags(tags))
})
test('website content defaults retain the existing guide, links, stories and historic finals',()=>{
 const next=validateSite(initial,initial)
 assert.equal(next.season,2026);assert.equal(next.links.registration,seed.links.registration)
 assert.equal(next.stories.length,seed.stories.length);assert.equal(next.championships.length,seed.championships.length)
 assert.equal(next.faqs.length,5);assert.equal(next.packingList.length,6)
 assert.equal(next.divisions[0].years,'2018 or later')
})
test('content validation rejects invalid age bands, fraudulent registration links, unsanitized links and unknown image paths',()=>{
 for(const mutate of [s=>s.links.registration='https://example.com/register/',s=>s.links.facebook='javascript:alert(1)',s=>s.teamlinktWidgets.scheduleUrl='https://evil-teamlinkt.com/embed',s=>s.divisions[0].minYear=2017,s=>s.stories[0].image='assets/../secret.jpg',s=>s.stories[0].alt='',s=>s.championships[0].runs=0,s=>s.copy.tagline='x'.repeat(161),s=>s.packingList=[]]){
  const broken=structuredClone(initial);mutate(broken);assert.throws(()=>validateSite(broken,initial))
 }
 const injected=structuredClone(initial);injected.fieldStatus={state:'OPEN'};injected.spotlights=[{title:'unapproved'}];const safe=validateSite(injected,initial);assert.deepEqual(safe.fieldStatus,seed.fieldStatus);assert.equal(safe.spotlights,undefined)
})
test('a saved single Rally Cap entry becomes Junior and Senior, and their ranges are checked',()=>{
 const old=structuredClone(seed);old.divisions.splice(0,2,{...old.divisions[0],id:'rally',name:'Rally Cap',minYear:2018,maxYear:null})
 const next=withDefaults(old);assert.deepEqual(next.divisions.map(d=>d.id),['rally-junior','rally-senior','11u','13u','15u','18u'])
 assert.deepEqual(withDefaults(next),next);assert.equal(validateSite(next,next).divisions[1].years,'2018 or later')
 const ranges=(junior,senior)=>{const site=structuredClone(next);[site.divisions[0].minYear,site.divisions[0].maxYear]=junior;[site.divisions[1].minYear,site.divisions[1].maxYear]=senior;return validateSite(site,next)}
 assert.equal(ranges([2020,null],[2018,2019]).divisions[1].years,'2018-2019')
 assert.equal(ranges([2019,2021],[2018,2018]).divisions[1].years,'2018')
 assert.throws(()=>ranges([2019,null],[2018,2019]),/overlap/);assert.throws(()=>ranges([2018,2019],[2020,null]),/later birth years/)
 assert.throws(()=>ranges([2017,null],[2017,null]),/overlap/)
})
test('alumni start empty and hidden, and need a path and agreement before they can be shown',()=>{
 assert.deepEqual(initial.alumni,[]);assert.equal(initial.visibility.alumni,false)
 const player={name:'Sample player',college:true,teamSask:false,nationals:false,headline:'',years:'',story:'',image:'',alt:'',source:'',permission:false}
 const save=(changes,visible)=>{const site=structuredClone(initial);site.alumni=[{...player,...changes}];site.visibility.alumni=visible;return validateSite(site,initial)}
 assert.equal(save({},false).alumni[0].name,'Sample player')
 assert.throws(()=>save({},true),/agreed to be featured/);assert.equal(save({permission:true},true).visibility.alumni,true)
 assert.throws(()=>save({college:false},false),/Choose college/);assert.throws(()=>save({image:'assets/photos/dodgers-huddle.jpg'},false),/alt text/)
 assert.throws(()=>save({source:'javascript:alert(1)'},false),/HTTPS/)
})
test('WebP metadata/frame checks reject arbitrary files and malformed images',()=>{
 assert.deepEqual(webpDimensions(fixtureBytes),{width:64,height:32})
 assert.throws(()=>webpDimensions(new Uint8Array(300001)))
 assert.throws(()=>webpDimensions(Uint8Array.from(Buffer.from('<svg onload=alert(1)>'))))
 const broken=fixtureBytes.slice();broken[12]=0;assert.throws(()=>webpDimensions(broken))
 const metadata=Uint8Array.from([...fixtureBytes,69,88,73,70,2,0,0,0,0,0]);new DataView(metadata.buffer).setUint32(4,metadata.length-8,true);assert.throws(()=>webpDimensions(metadata))
})
test('normalization strips encoder metadata and retains the original still frame',()=>{
 assert.throws(()=>webpDimensions(withMetadata),/metadata/)
 assert.deepEqual(stripWebpMetadata(fixtureBytes),fixtureBytes)
 assert.deepEqual(stripWebpMetadata(withMetadata),cleanExtended)
 assert.deepEqual(webpDimensions(stripWebpMetadata(withMetadata)),{width:64,height:32})
 assert.deepEqual(stripWebpMetadata(cleanExtended),cleanExtended)
 // Genuine lossy WebP with an ALPH chunk (transparent sample), now wrapped with metadata.
 const alphaFixture=Uint8Array.from(Buffer.from('UklGRloAAABXRUJQVlA4WAoAAAAQAAAACwAABwAAQUxQSAoAAAABB1DAiAhERP8DVlA4ICoAAACQAQCdASoMAAgAAUAmJaACdLoAA5gA/uC5f/OJfyR+gXdn/3GtufrEAAA=','base64'))
 const alphaHeader=alphaFixture.slice(12,30);alphaHeader[8]|=0x20
 const profiledAlpha=riff(alphaHeader,chunk('ICCP',Buffer.from('synthetic profile')),alphaFixture.subarray(30))
 assert.deepEqual(stripWebpMetadata(profiledAlpha),alphaFixture)
 assert.deepEqual(webpDimensions(alphaFixture),{width:12,height:8})
 assert.throws(()=>stripWebpMetadata(riff(extended(0x02),frame)),/Animated/)
 assert.throws(()=>stripWebpMetadata(riff(extended(0),chunk('ANIM',[0,0,0,0,0,0]),frame)),/Animated/)
 assert.throws(()=>stripWebpMetadata(riff(extended(0x80),frame)),/unsupported/)
 assert.throws(()=>stripWebpMetadata(riff(extended(0),frame,chunk('EVIL',[1,2,3]))),/unsupported/)
 assert.throws(()=>stripWebpMetadata(withMetadata.slice(0,-1)),/Invalid/)
})
test('isolated D1: Editor photo upload, draft preview, publish, restore and removal preserve permissions and live content',async()=>{
 const bundle=await build({entryPoints:['src/worker.ts'],bundle:true,write:false,format:'esm',platform:'browser'})
 const mf=new Miniflare({d1Persist:'.wrangler/tests/'+crypto.randomUUID(),modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2026-05-01',bindings:{LOCAL_ADMIN:'1'},d1Databases:['DB'],serviceBindings:{ASSETS:()=>new Response(readFileSync('public/index.html','utf8'),{headers:{'Content-Type':'text/html; charset=utf-8'}})},cf:false})
 try{
  const db=await mf.getD1Database('DB')
  for(const migration of ['0000_foundation.sql','0001_publishing.sql','0002_website_content.sql','0002_website_content.sql','0003_media_tags.sql','0003_media_tags.sql'])for(const statement of readFileSync('migrations/'+migration,'utf8').split('--> statement-breakpoint'))await db.prepare(statement.trim()).run()
  await db.prepare('INSERT INTO seasons(year,site) VALUES (?,?)').bind(2026,JSON.stringify(seed)).run()
  const origin='http://127.0.0.1:8787'
  const request=(path,role,body,headers={})=>mf.dispatchFetch(origin+path,{method:body?'POST':'GET',headers:{...(role?{'X-Demo-Role':role}:{}),...(body?{Origin:origin,'Content-Type':'application/json'}:{}),...headers},body:body?JSON.stringify(body):undefined})
  const post=(body,role='Editor')=>request('/api/website',role,body)
  const media=(body,role='Editor')=>request('/api/media',role,body)
  const live=async()=> (await request('/content/site-data.json')).json()
  const preview=async()=> (await request('/content/site-data.json?preview=1','Editor')).json()
  for(const role of ['Coach','Grounds']){
   assert.equal((await request('/api/website',role)).status,403);assert.equal((await request('/api/media',role)).status,403);assert.equal((await request('/content/site-data.json?preview=1',role)).status,403)
   assert.equal((await post({action:'save',revision:0,content:initial},role)).status,403)
  }
  const before=await live();assert.equal(before.copy.tagline,initial.copy.tagline)
  const get=await (await request('/api/website','Editor')).json();assert.equal(get.revision,0);assert.equal(get.draft,null)
  const upload={action:'upload',name:'Test photo',alt:'A fictional blue sample rectangle',permission:true,image:Buffer.from(withMetadata).toString('base64')}
  // A pre-tagging photo remains discoverable after the additive migration.
  const legacyId=crypto.randomUUID();await db.prepare('INSERT INTO website_media(id,name,alt,bytes,width,height,created_at,body) VALUES (?,?,?,?,?,?,?,?)').bind(legacyId,'Legacy photo','Existing photo',fixtureBytes.byteLength,64,32,new Date().toISOString(),fixtureBytes.buffer).run()
  assert.deepEqual((await (await media()).json()).items.find(p=>p.id===legacyId).tags,emptyTags)
  const tags={category:'Game action',division:'11U',season:2027}
  assert.equal((await media({...upload,tags:{...tags,season:1800}})).status,400)
  assert.equal((await media({action:'update',id:legacyId,name:'Legacy photo',alt:'Existing photo',tags})).status,200)
  assert.deepEqual((await (await media()).json()).items.find(p=>p.id===legacyId).tags,tags)
  assert.equal((await media({action:'delete',id:legacyId})).status,200)
  assert.equal(await db.prepare('SELECT media_id FROM website_media_tags WHERE media_id=?').bind(legacyId).first(),null)
  assert.equal((await media({...upload,permission:false})).status,400)
  assert.equal((await media({...upload,alt:''})).status,400)
  assert.equal((await media({...upload,image:'AAAA'})).status,400)
  assert.equal((await request('/api/media','Editor',upload,{Origin:'https://other.example'})).status,403)
  assert.equal((await media(upload,'Coach')).status,403)
  const uploadedResponse=await media({...upload,tags});assert.equal(uploadedResponse.status,201,await uploadedResponse.clone().text());const uploaded=await uploadedResponse.json();const item=uploaded.uploaded
  assert.deepEqual(item.tags,tags)
  assert.equal(uploaded.items.length,1);assert.equal((await media({action:'update',id:item.id,name:'New sample name',alt:item.alt})).status,200);assert.equal((await (await request('/api/media','Editor')).json()).items[0].name,'New sample name');assert.equal(uploaded.limit,maxPhotos);assert.equal(item.width,64);assert.equal(item.height,32)
  assert.deepEqual((await (await media()).json()).items[0].tags,tags)
  assert.equal((await media({action:'update',id:item.id,name:'New sample name',alt:item.alt,tags:{...tags,division:'13U'}},'Coach')).status,403)
  assert.equal((await media({action:'update',id:item.id,name:'New sample name',alt:item.alt,tags:{...tags,division:'13U'}})).status,200)
  assert.equal((await (await media()).json()).items[0].tags.division,'13U')
  assert.equal((await request('/'+item.path,'Coach')).status,404);const privatePhoto=await request('/'+item.path,'Editor');assert.equal(privatePhoto.status,200);assert.deepEqual(new Uint8Array(await privatePhoto.arrayBuffer()),cleanExtended);assert.equal(item.bytes,cleanExtended.length)
  const edited=structuredClone(get.published);edited.copy.tagline='A new sample tagline';edited.faqs[0].answer='Sample FAQ.';edited.stories[0].image=item.path;edited.stories[0].alt=item.alt;edited.sponsors.push({name:'Sample sponsor',url:'',logo:item.path});edited.visibility.sponsors=true;edited.parks[0].name='Sample park';edited.bulletins[0].title='Sample notice';edited.headwear.model='Sample cap';edited.championships[0].title='Sample trophy';edited.desk.schedule.description='Sample schedules'
  const missing=structuredClone(edited);missing.stories[0].image='assets/uploads/00000000-0000-0000-0000-000000000000.webp';assert.equal((await post({action:'save',revision:0,content:missing})).status,409)
  const savedResponse=await post({action:'save',revision:0,content:edited});assert.equal(savedResponse.status,200,await savedResponse.clone().text());const saved=await savedResponse.json();assert.equal(saved.revision,1);assert.equal(saved.draft.copy.tagline,edited.copy.tagline);assert.equal((await live()).copy.tagline,before.copy.tagline);assert.equal((await preview()).copy.tagline,edited.copy.tagline);assert.ok((await (await request('/?preview=1','Editor')).text()).includes('DRAFT PREVIEW'));assert.ok((await (await request('/?preview=1','Editor')).text()).includes(edited.copy.tagline));assert.ok(!(await (await request('/')).text()).includes(edited.copy.tagline))
  assert.equal((await media({action:'delete',id:item.id})).status,409);assert.equal((await request('/'+item.path,'Coach')).status,404)
  assert.equal((await post({action:'publish',revision:0})).status,409)
  const pub=await (await post({action:'publish',revision:1})).json();assert.equal(pub.revision,2);assert.equal(pub.draft,null);assert.equal(pub.hasPrevious,true);assert.equal((await live()).copy.tagline,edited.copy.tagline);assert.equal((await live()).sponsors[0].logo,item.path);const html=await request('/');assert.equal(html.headers.get('Cache-Control'),'private, no-store');assert.ok((await html.text()).includes(edited.copy.tagline));assert.equal((await request('/'+item.path,'Coach')).status,200)
  assert.equal((await media({action:'delete',id:item.id})).status,409)
  const restored=await (await post({action:'restore',revision:2})).json();assert.equal(restored.revision,3);assert.equal((await live()).copy.tagline,before.copy.tagline);assert.equal((await request('/'+item.path,'Coach')).status,404)
  assert.equal((await media({action:'delete',id:item.id})).status,409)
  assert.equal((await post({action:'clearPrevious',revision:3})).status,200)
  assert.equal((await media({action:'delete',id:item.id})).status,200);assert.equal((await request('/'+item.path,'Editor')).status,404)
  const modified=structuredClone(restored.published);modified.copy.tagline='Never published';assert.equal((await post({action:'save',revision:4,content:modified})).status,200);assert.equal((await post({action:'discard',revision:5})).status,200);assert.equal((await live()).copy.tagline,before.copy.tagline);assert.equal((await (await request('/api/website','Editor')).json()).draft,null)
  // Alumni being collected stay out of the public feed until the section is shown.
  const site=await (await request('/api/website','Editor')).json(),collecting=structuredClone(site.published)
  collecting.alumni=[{name:'Sample alumni player',college:true,teamSask:false,nationals:false,headline:'',years:'',story:'',image:'',alt:'',source:'',permission:true}]
  const hiddenDraft=await (await post({action:'save',revision:site.revision,content:collecting})).json(),hidden=await (await post({action:'publish',revision:hiddenDraft.revision})).json()
  assert.deepEqual((await live()).alumni,[]);assert.match(await (await request('/')).text(),/<section[^>]*id="alumni"[^>]*hidden/)
  collecting.visibility.alumni=true
  const shownDraft=await (await post({action:'save',revision:hidden.revision,content:collecting})).json();assert.equal((await post({action:'publish',revision:shownDraft.revision})).status,200)
  assert.equal((await live()).alumni[0].name,'Sample alumni player');assert.doesNotMatch(await (await request('/')).text(),/<section[^>]*id="alumni"[^>]*hidden/)
  // Content editor never reseeds or replaces the original seasons row / board.
  const source=await db.prepare('SELECT site FROM seasons WHERE year=2026').first();assert.equal(JSON.parse(source.site).season,2026)
  assert.equal((await request('/api/board','Coach')).status,200)
  // Grounds can update only the published list, even when an editor has added
  // another location in a private website draft.
  const getBoard=async()=> (await request('/api/board','Grounds')).json()
  const oldBoard=await getBoard(), oldRoster=oldBoard.diamondRoster
  const allOpen={action:'diamonds',year:oldBoard.year,revision:oldBoard.revision,diamondUpdates:oldRoster.map(({id})=>({id,state:'OPEN'}))}
  const opened=await (await request('/api/board','Grounds',allOpen)).json()
  const website=await (await request('/api/website','Editor')).json(), rosterDraft=structuredClone(website.published)
  rosterDraft.diamondLocations.push({id:'sample-extra-diamond',name:'Sample diamond',park:'Sample park'})
  const draftRoster=await (await post({action:'save',revision:website.revision,content:rosterDraft})).json()
  assert.equal((await getBoard()).diamondRoster.length,oldRoster.length)
  assert.equal((await request('/api/board','Grounds',{...allOpen,revision:opened.revision,diamondUpdates:[{id:'sample-extra-diamond',state:'OPEN'}]})).status,400)
  assert.equal((await post({action:'publish',revision:draftRoster.revision},'Administrator')).status,200)
  assert.equal((await getBoard()).diamondRoster.length,oldRoster.length+1)
  const publicRows=(await live()).diamondStatuses
  assert.equal(publicRows.at(-1).state,'UNPOSTED')
  assert.ok(publicRows.slice(0,-1).every(row=>row.state==='OPEN'))
 }finally{await mf.dispose()}
})
