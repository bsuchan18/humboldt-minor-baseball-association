import {test} from 'node:test'
import assert from 'node:assert/strict'
import {apply,empty,publicContent} from '../src/publishing.ts'
test('returned notice can be revised and expires at midnight Saskatchewan time',()=>{
 const time=Date.parse('2027-05-05T12:00:00Z')
 const notice={action:'submit',kind:'Notice',title:'Test',text:'Example',expires:'2027-05-06'}
 let b=apply(empty(),'Coach',notice,time)
 const id=b.posts[0].id
 b=apply(b,'Editor',{action:'return',id},time)
 b=apply(b,'Coach',{...notice,id,title:'Corrected'},time)
 assert.equal(publicContent(b,time).notices.length,0)
 b=apply(b,'Editor',{action:'publish',id},time)
 assert.equal(publicContent(b,Date.parse('2027-05-07T05:59:59Z')).notices[0].title,'Corrected')
 assert.equal(publicContent(b,Date.parse('2027-05-07T06:00:00Z')).notices.length,0)
})
test('ground reports expire after one day',()=>{
 const board=apply(empty(),'Grounds',{action:'field',state:'CAUTION',message:'Wet'},0)
 assert.equal(publicContent(board,1).field.state,'CAUTION')
 assert.equal(publicContent(board,86400000).field,undefined)
})
test('editors can publish and correct a notice without losing its identity',()=>{
 const post={action:'saveLive',kind:'Notice',title:'Pickup',text:'Monday'}
 for(const role of ['Coach','Grounds'])assert.throws(()=>apply(empty(),role,post))
 const board=apply(empty(),'Editor',post,100,'editor1')
 const id=board.posts[0].id
 const edited=apply(board,'Editor',{...post,id,text:'Tuesday'},200,'editor2')
 assert.equal(edited.posts.length,1)
 assert.equal(edited.posts[0].owner,'editor1')
 assert.equal(edited.posts[0].id,id)
 assert.equal(edited.posts[0].updatedAt,new Date(200).toISOString())
 assert.equal(publicContent(edited).notices[0].text,'Tuesday')
 assert.throws(()=>apply(edited,'Coach',{...post,id}))
 const archived=apply(edited,'Editor',{action:'archive',id})
 assert.throws(()=>apply(archived,'Editor',{...post,id}))
})
test('direct publishing requires consent and cannot overwrite a review',()=>{
 const post={action:'saveLive',kind:'Spotlight',title:'Test',text:'Example'}
 assert.throws(()=>apply(empty(),'Editor',post))
 const board=apply(empty(),'Coach',{...post,action:'submit',consent:true})
 const id=board.posts[0].id
 assert.throws(()=>apply(board,'Editor',{...post,id,consent:true}))
 const published=apply(board,'Editor',{action:'publish',id})
 assert.throws(()=>apply(published,'Editor',{...post,id}))
 assert.equal(publicContent(published).cards.length,1)
})
