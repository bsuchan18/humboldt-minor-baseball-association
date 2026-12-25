import test from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPair,exportJWK,SignJWT} from 'jose'
import worker from '../src/worker.ts'
import {apply,empty} from '../src/publishing.ts'

const host='https://hmba-clubhouse-dev.humboldt-minor-baseball.workers.dev'
test('development requires verified identity for site, images, API and dashboard',async()=>{
  for(const path of ['/','/admin/','/api/me','/content/site-data.json','/assets/photos/dodgers-huddle.jpg','/api/website','/api/media','/api/volunteers','/assets/uploads/00000000-0000-0000-0000-000000000000.webp']){
    const response=await worker.fetch(new Request(host+path,{headers:{'X-Demo-Role':'Editor'}}),{LOCAL_ADMIN:'1'})
    assert.equal(response.status,403)
  }
})
test('approved identity receives only the role assigned in D1',async t=>{
  const {privateKey,publicKey}=await generateKeyPair('RS256')
  const issuer='https://hmba-test.cloudflareaccess.com'
  const audience='test-application'
  const jwk=await exportJWK(publicKey)
  t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(String(url),issuer+'/cdn-cgi/access/certs')
    return Response.json({keys:[{...jwk,kid:'fixture',alg:'RS256'}]})
  })
  const roles=new Map([['coach@example.org','Coach'],['editor@example.org','Editor'],['grounds@example.org','Grounds'],['admin@example.org','Administrator']])
  const DB={prepare:sql=>({bind:email=>({first:async()=>{assert.match(sql,/volunteer_accounts WHERE email=\? AND active=1/);return roles.has(email)?{role:roles.get(email),name:'Test volunteer',revision:0}:null}})})}
  const env={DB,ACCESS_ISSUER:issuer,ACCESS_AUD:audience}
  for(const [email,aud,role,spoof,status] of [
    ['coach@example.org',audience,'Coach','Editor',200],
    ['editor@example.org',audience,'Editor','Grounds',200],
    ['grounds@example.org',audience,'Grounds','Editor',200],
    ['admin@example.org',audience,'Administrator','Coach',200],
    ['other@example.org',audience,null,'Administrator',403],
    ['coach@example.org','different-app',null,'Editor',403],
  ]){
    const signed=await new SignJWT({email}).setProtectedHeader({alg:'RS256',kid:'fixture'}).setSubject(email.split('@')[0]+'-id').setIssuer(issuer).setAudience(aud).setExpirationTime('5m').sign(privateKey)
    const res=await worker.fetch(new Request(host+'/api/me',{headers:{'Cf-Access-Jwt-Assertion':signed,'X-Demo-Role':spoof}}),env)
    assert.equal(res.status,status)
    if(status===200){assert.deepEqual(await res.json(),{role,local:false,name:'Test volunteer',email,revision:0});assert.match(res.headers.get('cache-control'),/no-store/);if(role!=='Administrator')assert.equal((await worker.fetch(new Request(host+'/api/volunteers',{headers:{'Cf-Access-Jwt-Assertion':signed,'X-Demo-Role':'Administrator'}}),env)).status,403);if(role!=='Editor'&&role!=='Administrator'){for(const path of ['/api/website','/api/media'])assert.equal((await worker.fetch(new Request(host+path,{headers:{'Cf-Access-Jwt-Assertion':signed,'X-Demo-Role':'Editor'}}),env)).status,403)}}
  }
})
test('returned content is restricted to the original contributor',()=>{
  const item={kind:'Notice',action:'submit',title:'Sample',text:'Test'}
  let board=apply(empty(),'Coach',item,Date.now(),'one')
  const id=board.posts[0].id
  board=apply(board,'Editor',{action:'return',id,feedback:'Please revise the announcement.'})
  assert.throws(()=>apply(board,'Coach',{...item,id},Date.now(),'two'))
})
