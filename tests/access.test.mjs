import test from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPair,exportJWK,SignJWT} from 'jose'
import worker from '../src/worker.ts'
import {apply,empty} from '../src/publishing.ts'

const host='https://hmba-clubhouse-dev.humboldt-minor-baseball.workers.dev'
test('development requires verified identity for site, images, API and dashboard',async()=>{
  for(const path of ['/','/admin/','/api/me','/content/site-data.json','/assets/photos/dodgers-huddle.jpg']){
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
  const DB={prepare:()=>({bind:email=>({first:async()=>email==='coach@example.org'?{role:'Coach'}:null})})}
  const env={DB,ACCESS_ISSUER:issuer,ACCESS_AUD:audience}
  for(const [email,aud,status] of [['coach@example.org',audience,200],['other@example.org',audience,403],['coach@example.org','different-app',403]]){
    const signed=await new SignJWT({email}).setProtectedHeader({alg:'RS256',kid:'fixture'}).setSubject('coach-id').setIssuer(issuer).setAudience(aud).setExpirationTime('5m').sign(privateKey)
    const res=await worker.fetch(new Request(host+'/api/me',{headers:{'Cf-Access-Jwt-Assertion':signed,'X-Demo-Role':'Editor'}}),env)
    assert.equal(res.status,status)
    if(status===200)assert.deepEqual(await res.json(),{role:'Coach',local:false})
  }
})
test('returned content is restricted to the original contributor',()=>{
  const item={kind:'Notice',action:'submit',title:'Sample',text:'Test'}
  let board=apply(empty(),'Coach',item,Date.now(),'one')
  const id=board.posts[0].id
  board=apply(board,'Editor',{action:'return',id})
  assert.throws(()=>apply(board,'Coach',{...item,id},Date.now(),'two'))
})
