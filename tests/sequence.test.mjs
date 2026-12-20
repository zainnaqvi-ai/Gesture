import {test} from 'node:test'
import assert from 'node:assert/strict'
import {sequence,stillPalm} from '../src/sequence.mjs'
function mock(){
 const finished=[],partials=[]
 const s=sequence((rows,final,id)=>(final?finished:partials).push([id,rows.length]))
 let time=0
 function add(n,style,step=65){
  for(let i=0;i<n;i++){
   const row=new Float32Array(126)
   row[63]=style==='move'?.5+.12*Math.sin(i/3):style
   s.push(row,time);time+=step
  }
 }
 return {s,finished,partials,add}
}
test('idle, brief loss and repeats preserve two complete clips',()=>{
 const {s,add,partials,finished}=mock()
 add(30,0);add(13,'move');add(2,0);add(12,'move');add(12,0);add(23,'move');s.finish()
 assert.equal(finished.length,2);assert(partials.length>=2)
})
test('a sustained pose cannot repeat until released',()=>{
 const {s,add,finished}=mock()
 add(120,.4);add(10,0);add(35,.4);s.finish()
 assert.equal(finished.length,2)
})
test('noise is ignored and unseparated long motion cannot become a message',()=>{
 const {s,add,finished}=mock()
 add(2,.2);add(20,0);add(68,'move',100);s.finish()
 assert.equal(finished[0][1],0)
})

test('still palms with landmark jitter, loss or slot flips are not signs',()=>{
 const rows=Array.from({length:42},(_,i)=>{
  const r=new Float32Array(126)
  if(i===19)return r
  const h=i%2?63:0
  for(let j=0;j<21;j++){
   r[h+3*j]=.4+(i%5)*.002
   r[h+3*j+1]=.8-j*.02
  }
  return r
 })
 assert.equal(stillPalm(rows),true)
 rows[7][63+24]+=.1
 assert.equal(stillPalm(rows),true)
 rows[8][24]+=.1
 assert.equal(stillPalm(rows),false)
})
