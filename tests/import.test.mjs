import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {csv,table,summarize,guess} from '../src/import.ts'
import {validBody,validLink} from '../src/model.ts'
import worker from '../src/worker.ts'

const map={division:0,status:1,id:2,groups:new Map([['11U Dodgers','11u'],['13U','13u'],['Rally Cap','rally']]),include:['Registered']}
test('CSV handles BOM, quoted delimiters and newlines',()=>{
 assert.deepEqual(csv('\uFEFFName,Form\r\n"Jane, ""J""","11U\nBlue"'),[['Name','Form'],['Jane, "J"','11U\nBlue']])
})
test('invalid or ambiguous files stop before saving',()=>{
 for(const value of ['','A,A\n1,2','A,B\n1','A\n"open'])assert.throws(()=>table(csv(value)))
})
test('counts only selected statuses, registration IDs deduplicate',()=>{
 const {body}=table(csv(readFileSync('samples/demo.csv','utf8')))
 assert.deepEqual(summarize(body,map),{counts:{rally:1,'11u':2,'13u':1},duplicates:1,skipped:2,unresolved:0})
})
test('unmapped groups, missing and conflicting IDs block save',()=>{
 const r=summarize(csv('13U,Registered,1\n11U Dodgers,Registered,1\n13U,Registered,\n18U,Registered,2'),map)
 assert.equal(r.unresolved,3)
})
test('match only unambiguous HMBA groups',()=>{
 assert.equal(guess('2027 Rally Cap'),'rally')
 for(const v of ['13U / 11U','15U','18U','']) assert.equal(guess(v),'')
})
test('only allowed keys and counts can be stored',()=>{
 for(const body of [{},{name:'A'},{rally:'3'},{rally:-1},{rally:3.5},{'15u':4},['a']])assert.equal(validBody(body,'totals'),false)
 assert.equal(validBody({rally:2},'totals'),true)
})
test('direct links are limited to TeamLinkt registration',()=>{
 assert.ok(validLink('https://app.teamlinkt.com/register/find/humboldtbaseball'))
 for(const u of ['https://app.teamlinkt.com.invalid/register/a','http://app.teamlinkt.com/register/a','https://app.teamlinkt.com/'])assert.ok(!validLink(u))
})
test('no local registrar on a deployed hostname or without a local flag',async()=>{
 for(const [host,env] of [['example.org',{LOCAL_ADMIN:'1'}],['localhost',{}]]){
  const res=await worker.fetch(new Request('https://'+host+'/api/totals/2027'),env)
  assert.equal(res.status,403)
 }
})
