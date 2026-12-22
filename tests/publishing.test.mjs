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
