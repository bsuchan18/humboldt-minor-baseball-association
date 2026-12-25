import {test} from 'node:test'
import assert from 'node:assert/strict'
import {apply,empty} from '../src/publishing.ts'
import {defaultDiamonds,diamondRows,summarizeDiamonds,legacyDiamondReport,validateDiamondRoster,reportLifetime} from '../src/diamonds.ts'
import {withDefaults,validateSite} from '../src/content.ts'
import seed from '../seed/site-data.json' with {type:'json'}
const t = Date.parse('2027-05-07T15:00:00Z')
const roster = defaultDiamonds, [a,b,c,d]=roster
const report = (board, ids, state, now=t, role='Grounds', message='City field update')=>apply(board,role,{action:'diamonds',diamondUpdates:ids.map(id=>({id,state})),message},now,'grounds',roster)
test('all listed diamonds can be set open and then selectively closed or cleared without refreshing others',()=>{
 let board=report(empty(),roster.map(x=>x.id),'OPEN')
 assert.equal(diamondRows(board,roster,t).every(r=>r.state==='OPEN'),true)
 assert.equal(board.field.state,'OPEN')
 board=report(board,[b.id,c.id],'CLOSED',t+1000)
 let rows=diamondRows(board,roster,t+1000)
 assert.deepEqual(rows.map(r=>r.state),['OPEN','CLOSED','CLOSED','OPEN'])
 assert.equal(rows[0].updatedAt,new Date(t).toISOString())
 assert.equal(rows[1].updatedAt,new Date(t+1000).toISOString())
 assert.equal(summarizeDiamonds(rows).state,'MIXED')
 assert.equal(board.field.state,'UNPOSTED') // safe for older website versions
 board=report(board,[c.id],'UNPOSTED',t+2000)
 assert.deepEqual(diamondRows(board,roster,t+2000).map(r=>r.state),['OPEN','CLOSED','UNPOSTED','OPEN'])
 assert.deepEqual(diamondRows(board,roster,t+reportLifetime).map(r=>r.state),['UNPOSTED','CLOSED','UNPOSTED','UNPOSTED'])
 assert.equal(board.diamondReports[b.id].message,'City field update')
 assert.equal(diamondRows(board,roster,t+reportLifetime+1000).every(r=>r.state==='UNPOSTED'),true)
})
test('single save accepts mixed updates, rejects invalid/duplicate targets, and blocks Coaches',()=>{
 const change={action:'diamonds',diamondUpdates:[{id:a.id,state:'OPEN'},{id:b.id,state:'CAUTION'},{id:c.id,state:'CLOSED'}],message:'City report'}
 const board=apply(empty(),'Editor',change,t,'editor',roster)
 assert.deepEqual(diamondRows(board,roster,t).map(r=>r.state),['OPEN','CAUTION','CLOSED','UNPOSTED'])
 assert.equal(board.revision,1)
 assert.throws(()=>apply(empty(),'Coach',change,t,'coach',roster),/Grounds or editor/)
 for (const updates of [[],[{id:'unknown',state:'OPEN'}],[{id:a.id,state:'MAYBE'}],[{id:a.id,state:'OPEN'},{id:a.id,state:'CLOSED'}]]) assert.throws(()=>apply(empty(),'Grounds',{...change,diamondUpdates:updates},t,'grounds',roster))
 assert.throws(()=>apply(empty(),'Grounds',{...change,message:'x'.repeat(151)},t,'grounds',roster))
})
test('legacy all-field reports transition safely; newly added fields are not implicitly open',()=>{
 const legacy=apply(empty(),'Editor',{action:'field',state:'OPEN',message:'Dry'},t)
 assert.equal(diamondRows(legacy,roster,t).every(r=>r.state==='OPEN'),true)
 const board=report(legacy,[b.id],'CLOSED',t+1000)
 const expanded=[...roster,{id:'new-field',name:'Example field',park:'Example park'}]
 assert.deepEqual(diamondRows(board,expanded,t+1000).map(r=>r.state),['OPEN','CLOSED','OPEN','OPEN','UNPOSTED'])
 assert.equal(legacyDiamondReport(diamondRows(board,expanded,t+1000)).state,'UNPOSTED')
 const renamed=[{...a,name:'Diamond 5 corrected'},...roster.slice(1)]
 assert.equal(diamondRows(board,renamed,t+1000)[0].state,'OPEN')
})
test('published website content owns a unique editable roster with stable IDs',()=>{
 const previous=withDefaults(seed)
 assert.deepEqual(previous.diamondLocations,roster)
 const next=structuredClone(previous)
 next.diamondLocations=[...roster,{id:'new-field',name:'Example field',park:'Example park'}]
 const validated=validateSite(next,previous)
 assert.equal(validated.diamondLocations.at(-1).id,'new-field')
 assert.throws(()=>validateDiamondRoster([...roster,{...a}]),/unique/)
 assert.throws(()=>validateDiamondRoster([...roster,{...a,id:'duplicate-name'}]),/distinct/)
 assert.throws(()=>validateDiamondRoster([{id:'',name:'',park:''}]))
})
