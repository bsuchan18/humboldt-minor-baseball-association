import test from 'node:test'
import assert from 'node:assert/strict'
import {Miniflare} from 'miniflare'
import {build} from 'esbuild'
import {readFileSync} from 'node:fs'
import seed from '../seed/site-data.json' with {type:'json'}
import {withDefaults,validateSite,maxPhotos} from '../src/content.ts'
import {webpDimensions} from '../src/website.ts'
const fixture='UklGRkYAAABXRUJQVlA4IDoAAABQAwCdASpAACAAPmEwlUekIyIhJAgAgAwJZwB2AABGlCiZYAD+9Ykf//jePAryXZX//0KNlE0mAAAA'
const fixtureBytes=Uint8Array.from(Buffer.from(fixture,'base64'))
const initial=withDefaults(seed)
test('website content defaults retain the existing guide, links, stories and historic finals',()=>{
 const next=validateSite(initial,initial)
 assert.equal(next.season,2026);assert.equal(next.links.registration,seed.links.registration)
 assert.equal(next.stories.length,seed.stories.length);assert.equal(next.championships.length,seed.championships.length)
 assert.equal(next.faqs.length,5);assert.equal(next.packingList.length,6)
 assert.equal(next.divisions[0].years,'2018 or later')
})
test('content validation rejects invalid age bands, fraudulent registration links, unsanitized links and unknown image paths',()=>{
 for(const mutate of [s=>s.links.registration='https://example.com/register/',s=>s.links.contact='javascript:alert(1)',s=>s.teamlinktWidgets.scheduleUrl='https://evil-teamlinkt.com/embed',s=>s.divisions[0].minYear=2017,s=>s.stories[0].image='assets/../secret.jpg',s=>s.stories[0].alt='',s=>s.championships[0].runs=0,s=>s.copy.tagline='x'.repeat(161),s=>s.packingList=[]]){
  const broken=structuredClone(initial);mutate(broken);assert.throws(()=>validateSite(broken,initial))
 }
 const injected=structuredClone(initial);injected.fieldStatus={state:'OPEN'};injected.spotlights=[{title:'unapproved'}];const safe=validateSite(injected,initial);assert.deepEqual(safe.fieldStatus,seed.fieldStatus);assert.equal(safe.spotlights,undefined)
})
test('WebP metadata/frame checks reject arbitrary files and malformed images',()=>{
 assert.deepEqual(webpDimensions(fixtureBytes),{width:64,height:32})
 assert.throws(()=>webpDimensions(new Uint8Array(300001)))
 assert.throws(()=>webpDimensions(Uint8Array.from(Buffer.from('<svg onload=alert(1)>'))))
 const broken=fixtureBytes.slice();broken[12]=0;assert.throws(()=>webpDimensions(broken))
 const metadata=Uint8Array.from([...fixtureBytes,69,88,73,70,2,0,0,0,0,0]);new DataView(metadata.buffer).setUint32(4,metadata.length-8,true);assert.throws(()=>webpDimensions(metadata))
})
test('isolated D1: Editor photo upload, draft preview, publish, restore and removal preserve permissions and live content',async()=>{
 const bundle=await build({entryPoints:['src/worker.ts'],bundle:true,write:false,format:'esm',platform:'browser'})
 const mf=new Miniflare({d1Persist:'.wrangler/tests/'+crypto.randomUUID(),modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2026-05-01',bindings:{LOCAL_ADMIN:'1'},d1Databases:['DB'],serviceBindings:{ASSETS:()=>new Response(readFileSync('public/index.html','utf8'),{headers:{'Content-Type':'text/html; charset=utf-8'}})},cf:false})
 try{
  const db=await mf.getD1Database('DB')
  for(const migration of ['0000_foundation.sql','0001_publishing.sql','0002_website_content.sql','0002_website_content.sql'])for(const statement of readFileSync('migrations/'+migration,'utf8').split('--> statement-breakpoint'))await db.prepare(statement.trim()).run()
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
  const upload={action:'upload',name:'Test photo',alt:'A fictional blue sample rectangle',permission:true,image:fixture}
  assert.equal((await media({...upload,permission:false})).status,400)
  assert.equal((await media({...upload,alt:''})).status,400)
  assert.equal((await media({...upload,image:'AAAA'})).status,400)
  assert.equal((await request('/api/media','Editor',upload,{Origin:'https://other.example'})).status,403)
  assert.equal((await media(upload,'Coach')).status,403)
  const uploadedResponse=await media(upload);assert.equal(uploadedResponse.status,201,await uploadedResponse.clone().text());const uploaded=await uploadedResponse.json();const item=uploaded.uploaded
  assert.equal(uploaded.items.length,1);assert.equal((await media({action:'update',id:item.id,name:'New sample name',alt:item.alt})).status,200);assert.equal((await (await request('/api/media','Editor')).json()).items[0].name,'New sample name');assert.equal(uploaded.limit,maxPhotos);assert.equal(item.width,64);assert.equal(item.height,32)
  assert.equal((await request('/'+item.path,'Coach')).status,404);const privatePhoto=await request('/'+item.path,'Editor');assert.equal(privatePhoto.status,200);assert.deepEqual(new Uint8Array(await privatePhoto.arrayBuffer()),fixtureBytes)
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
  // Content editor never reseeds or replaces the original seasons row / board.
  const source=await db.prepare('SELECT site FROM seasons WHERE year=2026').first();assert.equal(JSON.parse(source.site).season,2026)
  assert.equal((await request('/api/board','Coach')).status,200)
 }finally{await mf.dispose()}
})
