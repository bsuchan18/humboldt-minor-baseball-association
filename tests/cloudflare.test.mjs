import {Miniflare} from 'miniflare'
import {build} from 'esbuild'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
test('Cloudflare D1, R2 and the registrar Worker',async()=>{
 const bundle=await build({entryPoints:['src/worker.ts'],bundle:true,write:false,format:'esm',platform:'browser'})
 const mf=new Miniflare({d1Persist:'.wrangler/tests/'+crypto.randomUUID(),r2Persist:'.wrangler/tests/'+crypto.randomUUID(),modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2026-05-01',bindings:{LOCAL_ADMIN:'1'},d1Databases:['DB'],r2Buckets:['MEDIA'],cf:false})
 try{
  const db=await mf.getD1Database('DB')
  for(const sql of readFileSync('migrations/0000_foundation.sql','utf8').split('--> statement-breakpoint'))await db.prepare(sql.trim()).run()
  await db.prepare(readFileSync('migrations/0001_publishing.sql','utf8')).run()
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
 }finally{await mf.dispose()}
})
