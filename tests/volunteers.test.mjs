import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Miniflare} from 'miniflare'
import {build} from 'esbuild'
import {generateKeyPair,exportJWK,SignJWT} from 'jose'
import {normalizeEmail} from '../src/volunteerRoles.ts'
import {profileApi,volunteerApi} from '../src/volunteers.ts'
import worker from '../src/worker.ts'

test('volunteer emails normalize and reject malformed addresses',()=>{
  assert.equal(normalizeEmail('  COACH@Example.org  '),'coach@example.org')
  for(const email of ['',null,'coach','@example.org','name@example','name@.org','name..x@example.org','name\n@example.org','a'.repeat(65)+'@example.org'])assert.throws(()=>normalizeEmail(email))
})

test('real D1 directory migration, administrator writes, revocation, history and rollback safety',async t=>{
 const bundle=await build({entryPoints:['src/worker.ts'],bundle:true,write:false,format:'esm',platform:'browser'})
 const mf=new Miniflare({d1Persist:'.wrangler/tests/'+crypto.randomUUID(),modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2026-05-01',bindings:{LOCAL_ADMIN:'1'},d1Databases:['DB'],cf:false})
 try{
  const db=await mf.getD1Database('DB')
  // Simulate the original manually provisioned role table, including a role
  // constraint that would reject Administrator if written directly to it.
  await db.prepare("CREATE TABLE volunteers(email TEXT PRIMARY KEY COLLATE NOCASE,role TEXT NOT NULL CHECK(role IN ('Editor','Coach','Grounds')))").run()
  await db.prepare("INSERT INTO volunteers(email,role) VALUES ('Admin@Example.org','Editor'),('coach@example.org','Coach'),('grounds@example.org','Grounds'),('editor@example.org','Editor')").run()
  const migrate=async()=>{for(const statement of readFileSync('migrations/0004_volunteer_administration.sql','utf8').split('--> statement-breakpoint'))await db.prepare(statement.trim()).run()}
  await migrate();await migrate()
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM volunteer_accounts').first()).n,4)
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM volunteer_access_history').first()).n,0)
  // The initial administrator must be bootstrapped through a trusted DB operator.
  await db.prepare("UPDATE volunteer_accounts SET role='Administrator',revision=revision+1,updated_by='Trusted bootstrap' WHERE email='admin@example.org'").run()
  assert.equal((await db.prepare("SELECT role FROM volunteers WHERE email='admin@example.org'").first()).role,'Editor')

  const {privateKey,publicKey}=await generateKeyPair('RS256')
  const issuer='https://hmba-volunteers-test.cloudflareaccess.com',audience='volunteer-directory-fixture',host='https://hmba-clubhouse-dev.humboldt-minor-baseball.workers.dev'
  const jwk=await exportJWK(publicKey),originalFetch=globalThis.fetch
  t.mock.method(globalThis,'fetch',async (url,options)=>String(url)===issuer+'/cdn-cgi/access/certs'?Response.json({keys:[{...jwk,kid:'fixture',alg:'RS256'}]}):originalFetch(url,options))
  const env={DB:db,ACCESS_ISSUER:issuer,ACCESS_AUD:audience,LOCAL_ADMIN:'1'}
  const sign=async email=>new SignJWT({email}).setProtectedHeader({alg:'RS256',kid:'fixture'}).setSubject(email+'-id').setIssuer(issuer).setAudience(audience).setExpirationTime('5m').sign(privateKey)
  const tokens=Object.fromEntries(await Promise.all(['admin','coach','grounds','editor','new','backup'].map(async person=>[person,await sign(person+'@example.org')])))
  const call=(person,change,path='/api/volunteers',extra={})=>worker.fetch(new Request(host+path,{method:change?'POST':'GET',headers:{'Cf-Access-Jwt-Assertion':tokens[person],'X-Demo-Role':'Administrator',...(change?{Origin:host,'Content-Type':'application/json'}:{}),...extra},body:change?JSON.stringify(change):undefined}),env)
  const me=async person=>call(person,undefined,'/api/me')
  for(const person of ['coach','grounds','editor','new']){
    assert.equal((await call(person)).status,403)
    assert.equal((await call(person,{action:'add',email:'extra@example.org',role:'Coach'})).status,403)
  }
  assert.equal((await me('admin')).status,200)
  assert.deepEqual(await (await me('admin')).json(),{role:'Administrator',local:false,email:'admin@example.org',name:'',revision:1})
  const profile=async (person,change,extra={})=>call(person,change,'/api/me',extra)
  for(const person of ['admin','editor','coach','grounds']){
    const before=await (await me(person)).json()
    const change={name:'  Test '+person+'  ',revision:before.revision}
    assert.equal((await profile(person,{...change,role:'Administrator'})).status,400)
    assert.equal((await profile(person,{...change,email:'editor@example.org'})).status,400)
    assert.equal((await profile(person,{...change,active:false})).status,400)
    assert.equal((await profile(person,{...change,name:'bad\nname'})).status,400)
    assert.equal((await profile(person,{...change,name:'x'.repeat(101)})).status,400)
    assert.equal((await profile(person,change,{Origin:'https://untrusted.example.org'})).status,403)
    const res=await profile(person,change);assert.equal(res.status,200);assert.match(res.headers.get('Cache-Control'),/private, no-store/)
    const updated=await res.json();assert.deepEqual(updated,{...before,name:'Test '+person,revision:before.revision+1})
    assert.deepEqual(await (await me(person)).json(),updated)
    assert.equal((await profile(person,change)).status,409)
    assert.equal((await db.prepare('SELECT role FROM volunteers WHERE email=?').bind(before.email).first()).role,person==='admin'?'Editor':before.role)
    assert.equal((await db.prepare("SELECT action FROM volunteer_access_history WHERE email=? AND actor=?").bind(before.email,before.email).first()).action,'Profile updated')
  }
  assert.equal((await profile('new',{name:'Unauthorized',revision:0})).status,403)
  const grounds=await (await me('grounds')).json()
  const clear=await profile('grounds',{name:'',revision:grounds.revision});assert.equal(clear.status,200);assert.equal((await clear.json()).name,'')
  const coach=await (await me('coach')).json()
  await db.prepare("CREATE TRIGGER reject_profile_audit BEFORE INSERT ON volunteer_access_history WHEN NEW.action='Profile updated' AND NEW.email='coach@example.org' BEGIN SELECT RAISE(ABORT,'fixture rejection'); END;").run()
  assert.equal((await profile('coach',{name:'Must roll back',revision:coach.revision})).status,500)
  assert.deepEqual(await (await me('coach')).json(),coach)
  await db.prepare('DROP TRIGGER reject_profile_audit').run()
  let response=await call('admin');assert.equal(response.status,200);assert.match(response.headers.get('Cache-Control'),/no-store/)
  let directory=await response.json();assert.equal(directory.currentEmail,'admin@example.org');assert.equal(directory.items.length,4)
  const add={action:'add',email:' New@Example.org ',name:'New volunteer',role:'Coach'}
  assert.equal((await call('admin',add,'/api/volunteers',{Origin:'https://untrusted.example.org'})).status,403)
  assert.equal((await call('admin',{...add,role:'Owner'})).status,400)
  assert.equal((await call('admin',{...add,email:'bad address'})).status,400)
  response=await call('admin',add);assert.equal(response.status,200);directory=await response.json()
  let account=directory.items.find(p=>p.email==='new@example.org');assert.equal(account.name,'New volunteer');assert.equal(account.role,'Coach');assert.equal(account.active,true)
  assert.equal((await call('admin',add)).status,409)
  // A failure in the compatibility mirror rolls the entire transaction back.
  await db.prepare("CREATE TRIGGER reject_test_grant BEFORE INSERT ON volunteers WHEN NEW.email='blocked@example.org' BEGIN SELECT RAISE(ABORT,'fixture rejection'); END;").run()
  assert.equal((await call('admin',{action:'add',email:'blocked@example.org',role:'Coach'})).status,500)
  assert.equal(await db.prepare("SELECT email FROM volunteer_accounts WHERE email='blocked@example.org'").first(),null)
  assert.equal(await db.prepare("SELECT email FROM volunteer_access_history WHERE email='blocked@example.org'").first(),null)
  assert.equal((await me('new')).status,200);assert.equal((await (await me('new')).json()).role,'Coach')
  const update={action:'update',email:account.email,name:'Renamed volunteer',role:'Editor',revision:account.revision}
  response=await call('admin',update);assert.equal(response.status,200);directory=await response.json();account=directory.items.find(p=>p.email==='new@example.org');assert.equal(account.role,'Editor');assert.equal(account.revision,1);assert.equal((await (await me('new')).json()).role,'Editor')
  assert.equal((await call('admin',update)).status,409)
  assert.equal((await call('admin',{action:'setActive',email:'admin@example.org',revision:1,active:false})).status,403)
  assert.equal((await call('admin',{action:'update',email:'admin@example.org',revision:1,role:'Coach'})).status,403)
  response=await call('admin',{action:'setActive',email:account.email,revision:account.revision,active:false});assert.equal(response.status,200);directory=await response.json();account=directory.items.find(p=>p.email==='new@example.org');assert.equal(account.active,false)
  // Same already-issued JWT must stop working. Legacy auth must also see no row.
  assert.equal((await me('new')).status,403);assert.equal(await db.prepare("SELECT role FROM volunteers WHERE email='new@example.org'").first(),null)
  await migrate();assert.equal((await me('new')).status,403);assert.equal((await db.prepare("SELECT active FROM volunteer_accounts WHERE email='new@example.org'").first()).active,0)
  response=await call('admin',{action:'setActive',email:account.email,revision:account.revision,active:true});assert.equal(response.status,200);directory=await response.json();assert.equal((await (await me('new')).json()).role,'Editor')
  assert.deepEqual(directory.history.filter(h=>h.email==='new@example.org').map(h=>h.action),['Reactivated','Deactivated','Role changed','Added']);assert.ok(directory.history.every(h=>h.action==='Profile updated'?h.email===h.actor:h.actor==='admin@example.org'||h.actor==='Trusted bootstrap'))
  // A second administrator may be granted and revoked, but a stale actor
  // cannot mutate the directory after revocation, even if it had a valid JWT.
  response=await call('admin',{action:'add',email:'backup@example.org',role:'Administrator'});assert.equal(response.status,200)
  directory=await response.json();const backup=directory.items.find(p=>p.email==='backup@example.org');assert.equal((await call('backup')).status,200)
  assert.equal((await call('admin',{action:'setActive',email:backup.email,revision:backup.revision,active:false})).status,200)
  assert.equal((await call('backup')).status,403)
  assert.equal((await profile('backup',{name:'Denied',revision:0})).status,403)
  const staleProfile=await profileApi(new Request(host+'/api/me',{method:'POST',headers:{Origin:host,'Content-Type':'application/json'},body:JSON.stringify({name:'Denied',revision:backup.revision})}),db,{email:backup.email,role:'Administrator',name:backup.name,revision:backup.revision})
  assert.equal(staleProfile.status,409)
  const stale=await volunteerApi(new Request(host+'/api/volunteers',{method:'POST',headers:{Origin:host,'Content-Type':'application/json'},body:JSON.stringify({action:'add',email:'late@example.org',role:'Coach'})}),db,{email:backup.email,role:'Administrator'})
  assert.equal(stale.status,409);assert.equal(await db.prepare("SELECT email FROM volunteer_accounts WHERE email='late@example.org'").first(),null)
  // The preview-only header is permitted on localhost, never the development host.
  const localhost='http://127.0.0.1:8787/api/volunteers'
  assert.equal((await mf.dispatchFetch(localhost,{headers:{'X-Demo-Role':'Administrator'}})).status,200)
  assert.equal((await mf.dispatchFetch(localhost,{headers:{'X-Demo-Role':'Editor'}})).status,403)
  assert.deepEqual(await (await mf.dispatchFetch('http://127.0.0.1:8787/api/me')).json(),{local:true})
  assert.equal((await mf.dispatchFetch('http://127.0.0.1:8787/api/me',{method:'POST',headers:{Origin:'http://127.0.0.1:8787','Content-Type':'application/json','X-Demo-Role':'Administrator'},body:JSON.stringify({name:'Not persisted',revision:0})})).status,403)
 }finally{await mf.dispose()}
})
