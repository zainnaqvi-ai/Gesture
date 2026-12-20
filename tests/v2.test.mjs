import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,statSync} from 'node:fs'
import {signs,findSign,needsClarification,retrieve,catalog,recordings} from '../src/lexicon.mjs'
import {compose} from '../netlify/functions/compose.mjs'
import {dictionary} from '../src/readings.mjs'
// Exercise trusted lexical forms independently from generation failure.
const local=ids=>dictionary(ids,true,false)
test('preserve explicit subjects and clarify implicit hunger',async()=>{
 const listening=['you','need','help']
 assert.equal(needsClarification(listening),false)
 assert.equal((await local(listening)).en,'You need help.')
 assert.equal((await local(listening)).ur,'آپ کو مدد کی ضرورت ہے۔')
 assert.equal((await local(['we','hungry'])).ur,'ہمیں بھوک لگی ہے۔')
 assert.equal(needsClarification(['hungry']),true)
 assert.equal((await compose(['hungry'],false,'plain',undefined)).en,'Hungry')
 assert.equal((await local(['hungry'])).ur,'مجھے بھوک لگی ہے۔')
})
test('absent credentials never trigger an external request',async()=>{
 let called=false
 for(const key of [undefined,'undefined',' ','null']){
  const out=await compose(['need','help'],true,'plain',key,()=>{called=true})
  assert.equal(out.source,'local')
 }
 assert.equal(called,false)
})
test('first person and instruction require explicit confirmation',async()=>{
 for(const id of ['water','tissue','doctor','help']){
  assert(needsClarification(['need',id]))
  assert.match((await local(['need',id])).en,/^I need/)
  assert(!needsClarification(['we','need',id]))
  assert.match((await local(['we','need',id])).en,/^We need/)
 }
 assert(needsClarification(['bring','water']))
 assert.equal((await local(['bring','water'])).ur,'پانی لائیں۔')
 assert.equal((await local(['donttouch'])).ur,'مت چھوئیں۔')
})
test('model projection remains unique, closed and ordered',()=>{
 assert.deepEqual(signs.slice(0,4).map(s=>s.slot),[1,0,12,13])
 assert.equal(new Set(signs.map(s=>s.slot)).size,40)
 const spec=JSON.parse(readFileSync('models/forty-spec.json'))
 assert.deepEqual(spec.scope.map(s=>s.id),signs.map(s=>s.id))
 assert(spec.thresholds.every(v=>v>=.5))
 assert.equal(statSync('models/examples.bin').size,40*60*126*4)
 for(const sign of signs)assert(sign.url.startsWith('https://psl.org.pk/dictionary/'))
})
test('all supported pairs preserve order and approved bilingual audio coverage',()=>{
 for(const a of signs)for(const b of signs)for(const approved of [true,false]){
  const matches=retrieve([a.id,b.id],approved)
  assert.deepEqual(matches.flatMap(c=>c.ids),[a.id,b.id])
  if(!approved)assert(matches.every(c=>!c.intent))
 }
 for(const clause of catalog){
  for(const key of clause.ids)assert(findSign(key))
  for(const form of clause.forms)for(const i of [0,1])assert(recordings[i].includes(form[i]))
 }
})
test('all forty output slots map to their dictionary entries and enforce calibrated floors',()=>{
 const spec=JSON.parse(readFileSync('models/forty-spec.json'))
 const choose=new Function('spec',readFileSync('src/features.js','utf8')+';return chooseResult')(spec)
 for(const {id,slot,hands} of spec.scope){
  const rows=Array.from({length:20},(_,i)=>{
   const r=new Float32Array(126)
   r[63]=.4+i*.001
   if(hands===2)r[0]=.6
   return r
  })
  const scores=new Float32Array(3*spec.width)
  for(let j=0;j<3;j++)scores[spec.width*j+slot]=.99
  assert.equal(choose(rows,scores,spec.scope).label,id)
  scores[slot]=spec.thresholds[slot]-.01
  assert.equal(choose(rows,scores,spec.scope).label,'unknown')
 }
})
test('archived model keeps its original scope when replayed',()=>{
 const spec={width:52,threshold:.50}
 const fn=new Function('spec',readFileSync('src/features.js','utf8')+';return chooseResult')(spec)
 const scores=new Float32Array(3*52)
 for(let j=0;j<3;j++)scores[52*j+9]=.97
 const row=new Float32Array(126);row[63]=1
 const r=Array(20).fill(row)
 assert.equal(fn(r,scores,signs.slice(0,4)).label,'unknown')
 assert.equal(fn(r,scores,signs.slice(0,8)).label,'water')
 scores[9]=.49
 assert.equal(fn(r,scores,signs.slice(0,20)).label,'unknown')
})
