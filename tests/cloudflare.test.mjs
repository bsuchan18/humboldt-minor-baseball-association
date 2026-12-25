import {Miniflare} from 'miniflare'
import {build} from 'esbuild'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {skMinute} from '../src/publishing.ts'
test('Cloudflare D1, R2 and the registrar Worker',async()=>{
 const bundle=await build({entryPoints:['src/worker.ts'],bundle:true,write:false,format:'esm',platform:'browser'})
 const mf=new Miniflare({d1Persist:'.wrangler/tests/'+crypto.randomUUID(),r2Persist:'.wrangler/tests/'+crypto.randomUUID(),modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2026-05-01',bindings:{LOCAL_ADMIN:'1'},d1Databases:['DB'],r2Buckets:['MEDIA'],cf:false})
 try{
  const db=await mf.getD1Database('DB')
  for(const sql of readFileSync('migrations/0000_foundation.sql','utf8').split('--> statement-breakpoint'))await db.prepare(sql.trim()).run()
  await db.prepare(readFileSync('migrations/0001_publishing.sql','utf8')).run()
  for(const statement of readFileSync('migrations/0002_website_content.sql','utf8').split(';').filter(s=>s.trim())) await db.prepare(statement).run()
  await db.prepare(readFileSync('migrations/0003_media_tags.sql','utf8')).run()
  await db.prepare('INSERT INTO seasons(year,site) VALUES (?,?)').bind(2026,readFileSync('seed/site-data.json','utf8')).run()
  const bucket=await mf.getR2Bucket('MEDIA')
  await bucket.put('dodgers-huddle.jpg',readFileSync('seed/photos/dodgers-huddle.jpg'))
  const origin='http://127.0.0.1:8787'
  const call=(path,data)=>mf.dispatchFetch(origin+path,data?{method:'PUT',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(data)}:{})
  assert.equal((await call('/assets/photos/dodgers-huddle.jpg')).status,200)
  for(const path of ['/api/totals/2027','/api/forms/2026']){
    assert.equal((await call(path)).status,404)
    assert.equal((await call(path,{rally:1})).status,404)
  }
  const site=await (await call('/content/site-data.json')).json()
  assert.equal(site.links.registration,'https://app.teamlinkt.com/register/find/humboldtbaseball')
  assert.ok(!('registrationForms' in site))
  const send=(role,action)=>mf.dispatchFetch(origin+'/api/board',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Demo-Role':role},body:JSON.stringify({year:2026,...action})})
  const draft={action:'submit',kind:'Spotlight',title:'Sample',text:'Test',revision:0}
  assert.equal((await send('Coach',draft)).status,400)
  const created=await (await send('Coach',{...draft,consent:true})).json()
  assert.equal(created.revision,1)
  const publish={action:'publish',revision:1,id:created.posts[0].id}
  assert.equal((await send('Coach',publish)).status,400)
  const live=async()=> (await call('/content/site-data.json')).json()
  assert.equal((await live()).spotlights.length,0)
  assert.equal((await send('Editor',publish)).status,200)
  assert.equal((await live()).spotlights[0].title,'Sample')
  assert.equal((await send('Editor',publish)).status,409)
  assert.equal((await send('Editor',{...publish,action:'archive',revision:2})).status,200)
  assert.equal((await live()).spotlights.length,0)
  const field={action:'field',state:'CLOSED',message:'Rain',revision:3}
  assert.equal((await send('Coach',field)).status,400)
  assert.equal((await send('Grounds',field)).status,200)
  assert.equal((await live()).fieldStatus.state,'CLOSED')
  const announcement={action:'saveLive',kind:'Notice',title:'Pickup',text:'Monday',revision:4}
  assert.equal((await send('Coach',announcement)).status,400)
  const saved=await (await send('Editor',announcement)).json()
  assert.equal(saved.posts[0].mine,true)
  assert.equal((await live()).bulletins[0].text,'Monday')
  const edit={...announcement,id:saved.posts[0].id,text:'Tuesday',revision:saved.revision}
  assert.equal((await send('Editor',edit)).status,200)
  assert.equal((await send('Editor',edit)).status,409)
  const published=(await live()).bulletins.filter(p=>p.title==='Pickup')
  assert.equal(published.length,1)
  assert.equal(published[0].text,'Tuesday')
  // Exercise the complete volunteer review loop against the real Worker and D1.
  const review={action:'submit',kind:'Notice',title:'[SAMPLE] Equipment pickup',text:'Example only: bring your glove.',revision:6}
  const submitted=await (await send('Coach',review)).json()
  assert.equal(submitted.revision,7)
  const sample=submitted.posts.find(p=>p.title===review.title)
  assert.equal(sample.stage,'Review')
  assert.equal(sample.mine,true)
  const visible=async()=> (await live()).bulletins.filter(p=>p.title===review.title)
  assert.deepEqual(await visible(),[])
  assert.equal((await send('Grounds',{action:'publish',id:sample.id,revision:7})).status,400)
  const returned=await (await send('Editor',{action:'return',id:sample.id,revision:7,feedback:'Please include the helmet.'})).json()
  assert.equal(returned.posts.find(p=>p.id===sample.id).stage,'Returned')
  assert.deepEqual(await visible(),[])
  const resubmitted=await (await send('Coach',{...review,id:sample.id,text:'Example only: bring your glove and helmet.',revision:8})).json()
  assert.equal(resubmitted.posts.find(p=>p.id===sample.id).stage,'Review')
  assert.equal(resubmitted.posts.filter(p=>p.id===sample.id).length,1)
  assert.deepEqual(await visible(),[])
  assert.equal((await send('Editor',{action:'publish',id:sample.id,revision:9})).status,200)
  assert.equal((await visible())[0].text,'Example only: bring your glove and helmet.')
  assert.equal((await send('Coach',{...review,action:'saveLive',id:sample.id,revision:10})).status,400)
  assert.equal((await send('Editor',{...review,action:'saveLive',id:sample.id,revision:10,text:'Example only: bring your glove, helmet and water.'})).status,200)
  assert.equal((await visible())[0].text,'Example only: bring your glove, helmet and water.')
  assert.equal((await visible()).length,1)
  assert.equal((await send('Editor',{action:'archive',id:sample.id,revision:11})).status,200)
  assert.deepEqual(await visible(),[])
  const final=await (await mf.dispatchFetch(origin+'/api/board',{headers:{'X-Demo-Role':'Editor'}})).json()
  assert.equal(final.posts.find(p=>p.id===sample.id).stage,'Archived')
  assert.equal((await send('Grounds',{action:'field',state:'UNPOSTED',message:'Check with your coach before heading out.',revision:12})).status,200)
  assert.equal((await live()).fieldStatus.state,'UNPOSTED')
  assert.equal((await live()).links.registration,site.links.registration)
  // Persist a partial draft, retrieve it in a later request, and verify it is
  // absent from the editor queue, Grounds view and public website.
  const get=async role=>(await mf.dispatchFetch(origin+'/api/board',{headers:{'X-Demo-Role':role}})).json()
  const privateDraft={action:'saveDraft',kind:'Notice',title:'[SAMPLE] Scheduled practice',text:'',revision:13}
  const draftSave=await (await send('Coach',privateDraft)).json()
  assert.equal(draftSave.revision,14)
  const privateId=draftSave.posts.find(p=>p.title===privateDraft.title).id
  assert.equal((await get('Coach')).posts.find(p=>p.id===privateId).stage,'Draft')
  assert.ok(!(await get('Editor')).posts.some(p=>p.id===privateId))
  assert.ok(!(await get('Grounds')).posts.some(p=>p.id===privateId))
  assert.ok(!(await live()).bulletins.some(p=>p.title===privateDraft.title))
  assert.equal((await send('Coach',{...privateDraft,id:privateId,action:'submit',text:'',revision:14})).status,400)
  await send('Coach',{...privateDraft,id:privateId,action:'submit',text:'Sample practice only.',revision:14})
  assert.equal((await get('Editor')).posts.find(p=>p.id===privateId).stage,'Review')
  const future=skMinute(Date.now()+3600000)
  const scheduled=await (await send('Editor',{action:'publish',id:privateId,publishAt:future,revision:15})).json()
  assert.equal(scheduled.posts.find(p=>p.id===privateId).stage,'Scheduled')
  assert.equal(scheduled.posts.find(p=>p.id===privateId).publishAt,future)
  assert.ok(!(await live()).bulletins.some(p=>p.title===privateDraft.title))
  assert.equal((await send('Coach',{action:'publish',id:privateId,revision:16})).status,400)
  const immediate=await (await send('Editor',{action:'publish',id:privateId,revision:16})).json()
  assert.equal(immediate.posts.find(p=>p.id===privateId).publishAt,undefined)
  assert.equal((await live()).bulletins.find(p=>p.title===privateDraft.title).text,'Sample practice only.')
  assert.deepEqual(immediate.posts.find(p=>p.id===privateId).history.map(e=>e.label),['Draft saved','Submitted for review','Publication scheduled','Published'])
  // A City email can contain different conditions in one batch. Only listed
  // diamonds change, and the public summary never implies every field is open.
  const before=await get('Grounds')
  assert.equal(before.diamondRoster.length,4)
  const [a,b,c,d]=before.diamondRoster
  const change={action:'diamonds',revision:before.revision,diamondUpdates:[{id:a.id,state:'OPEN'},{id:b.id,state:'CLOSED'},{id:c.id,state:'CAUTION'}],message:'Sample City email'}
  assert.equal((await send('Coach',change)).status,400)
  assert.equal((await send('Grounds',{...change,diamondUpdates:[{id:'unknown-field',state:'OPEN'}]})).status,400)
  const mixed=await (await send('Grounds',change)).json()
  assert.equal(mixed.revision,before.revision+1)
  let fieldSite=await live()
  assert.deepEqual(fieldSite.diamondStatuses.map(row=>row.state),['OPEN','CLOSED','CAUTION','UNPOSTED'])
  assert.equal(fieldSite.fieldStatus.state,'UNPOSTED')
  assert.equal((await send('Grounds',change)).status,409)
  const allOpen={action:'diamonds',revision:mixed.revision,diamondUpdates:before.diamondRoster.map(row=>({id:row.id,state:'OPEN'})),message:'Sample reopening'}
  const opened=await (await send('Editor',allOpen)).json()
  assert.equal((await live()).fieldStatus.state,'OPEN')
  assert.equal((await send('Grounds',{action:'diamonds',revision:opened.revision,diamondUpdates:[{id:d.id,state:'UNPOSTED'}]})).status,200)
  fieldSite=await live()
  assert.deepEqual(fieldSite.diamondStatuses.map(row=>row.state),['OPEN','OPEN','OPEN','UNPOSTED'])
 }finally{await mf.dispose()}
})
