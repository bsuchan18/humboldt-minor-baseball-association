import test from 'node:test'
import assert from 'node:assert/strict'
import {Miniflare} from 'miniflare'
import {build} from 'esbuild'
import {readFileSync} from 'node:fs'
import seed from '../seed/site-data.json' with {type:'json'}
import {contactTopics,dailyLimit,validateContact} from '../src/contact.ts'
import {validateSite,withDefaults} from '../src/content.ts'

const sample={topic:'volunteer',name:'Sample Parent',email:'Parent@example.com',phone:'306-555-0100',message:'I can help coach.\nTuesdays work.'}
const html=readFileSync('public/index.html','utf8')
const origin='http://127.0.0.1:8787'
async function start(bindings={},outboundService=()=>{throw Error('No email expected')}){
 const bundle=await build({entryPoints:['src/worker.ts'],bundle:true,write:false,format:'esm',platform:'browser'})
 const mf=new Miniflare({d1Persist:'.wrangler/tests/'+crypto.randomUUID(),modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2026-05-01',bindings:{LOCAL_ADMIN:'1',...bindings},d1Databases:['DB'],outboundService,cf:false})
 const db=await mf.getD1Database('DB')
 // The deployment runs this migration every time.
 for(let i=0;i<2;i++)await db.prepare(readFileSync('migrations/0005_contact_messages.sql','utf8')).run()
 const call=(path,body,headers={})=>mf.dispatchFetch(origin+path,{method:body?'POST':'GET',headers:{...(body?{Origin:origin,'Content-Type':'application/json'}:{}),...headers},body:body?JSON.stringify(body):undefined})
 return {mf,db,send:(body,headers)=>call('/api/contact',body,headers),messages:(body,role='Administrator')=>call('/api/messages',body,role?{'X-Demo-Role':role}:{})}
}
const settled=async(db,alert)=>{for(let i=0;i<50;i++){const row=await db.prepare('SELECT alert FROM contact_messages').first();if(row?.alert===alert)return;await new Promise(done=>setTimeout(done,20))}assert.fail(`Alert was not recorded as ${alert}`)}

test('contact links open our own form, including in content saved with the TeamLinkt address',()=>{
 assert.doesNotMatch(html,/ContactUs|data-link="contact"/)
 const options=[...html.match(/<select name="topic"[\s\S]*?<\/select>/)[0].matchAll(/<option value="(\w+)">([^<]+)/g)].map(m=>[m[1],m[2]])
 assert.deepEqual(options,Object.entries(contactTopics))
 for(const [,topic] of html.matchAll(/data-topic="(\w+)"/g))assert.ok(topic in contactTopics)
 const old=structuredClone(seed);old.links.contact='https://humboldtminorbaseball.com/humboldtbaseball/ContactUs'
 const site=withDefaults(old);assert.equal(site.links.contact,'#contact');assert.equal(validateSite({...site,links:old.links},site).links.contact,'#contact')
})
test('contact details are checked before a message is accepted',()=>{
 assert.equal(validateContact(sample).email,'parent@example.com');assert.equal(validateContact({...sample,phone:undefined}).phone,'')
 for(const change of [{topic:'toString'},{topic:''},{name:' '},{name:'A\nBcc: x'},{email:'nope'},{phone:'call me'},{message:' '},{message:'x'.repeat(3001)}])assert.throws(()=>validateContact({...sample,...change}))
})
test('anyone can send a message; only Administrators can read, finish and delete it',async()=>{
 const {mf,db,send,messages}=await start()
 try{
  assert.equal((await send(sample,{Origin:'https://other.example'})).status,403)
  assert.equal((await send({...sample,email:'nope'})).status,400)
  assert.equal((await send({...sample,website:'https://spam.example'})).status,201)
  assert.equal((await db.prepare('SELECT count(*) n FROM contact_messages').first()).n,0)
  assert.equal((await send(sample)).status,201)
  for(const role of ['Editor','Coach','Grounds',null])assert.equal((await messages(undefined,role)).status,403)
  const inbox=await (await messages()).json(),[item]=inbox.items
  assert.equal(inbox.alertsTo,null);assert.equal(item.message,sample.message);assert.equal(item.handled,false);assert.equal(item.alert,'off')
  assert.equal((await messages({action:'delete',id:item.id},'Editor')).status,403)
  assert.equal((await (await messages({action:'setHandled',id:item.id,handled:true})).json()).items[0].handled,true)
  assert.equal((await messages({action:'other',id:item.id})).status,400)
  assert.deepEqual((await (await messages({action:'delete',id:item.id})).json()).items,[])
  await db.batch(Array.from({length:dailyLimit},(_,i)=>db.prepare("INSERT INTO contact_messages(id,topic,name,email,phone,message,created_at) VALUES (?,'other','Sample','a@example.com','','Hi',?)").bind(String(i),new Date().toISOString())))
  assert.equal((await send(sample)).status,429)
 }finally{await mf.dispose()}
})
test('email alerts go to the configured address, and a failed alert keeps the message',async()=>{
 for(const [status,alert] of [[200,'sent'],[403,'failed']]){
  const emails=[]
  const {mf,db,send,messages}=await start({RESEND_API_KEY:'test-key',CONTACT_TO:'board@example.com'},async req=>{emails.push({url:req.url,key:req.headers.get('Authorization'),body:await req.json()});return new Response('{}',{status})})
  try{
   assert.equal((await send(sample)).status,201);await settled(db,alert)
   assert.equal(emails.length,1);assert.equal(emails[0].url,'https://api.resend.com/emails');assert.equal(emails[0].key,'Bearer test-key')
   assert.deepEqual(emails[0].body.to,['board@example.com']);assert.equal(emails[0].body.reply_to,'parent@example.com');assert.ok(emails[0].body.text.includes(sample.message))
   const inbox=await (await messages()).json();assert.equal(inbox.alertsTo,'board@example.com');assert.equal(inbox.items[0].alert,alert)
  }finally{await mf.dispose()}
 }
})
