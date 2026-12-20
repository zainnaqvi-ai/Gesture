import test from 'node:test'
import assert from 'node:assert/strict'
import {handSlots,portraitInput} from '../src/hand-slots.mjs'
import {sequence} from '../src/sequence.mjs'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const pack=runInNewContext(readFileSync('src/features.js','utf8')+'\npack')
const points=x=>Array.from({length:21},(_,i)=>({x:x+i/100,y:.1+i/50,z:-i/100}))
const left=points(.6),right=points(.1)
const slots=(labels,...hands)=>handSlots({multiHandedness:labels.map(label=>({label})),multiHandLandmarks:hands})
test('raw video Hands labels map to Holistic anatomical slots with no pixel reflection',()=>{
 for(const [labels,hands,leftHandLandmarks,rightHandLandmarks] of [
  [['Left'],[right],undefined,right],[['Right'],[left],left,undefined],
  [['Left','Right'],[right,left],left,right],[['Right','Left'],[left,right],left,right]
 ]){
  const row=pack(slots(labels,...hands))
  assert.equal(row.length,126)
  assert.deepEqual(row,pack({leftHandLandmarks,rightHandLandmarks}))
 }
})
test('invalid, incomplete and conflicting hand slots cannot create a sign',()=>{
 for(const input of [slots(['Right','Right'],left,right),slots(['Left'],left.slice(1)),slots([],right),
  slots(['Left'],[...right.slice(0,20),{x:NaN,y:0,z:0}]),slots([])])assert(!pack(input).some(Boolean))
})
test('rotation and backend changes discard the unfinished window and invalidate old partials',()=>{
 const final=[]
 const s=sequence((rows,done)=>{if(done)final.push(rows)})
 const row=pack(slots(['Left'],right))
 for(let i=0;i<14;i++)s.push(row,i*100)
 const revision=s.revision
 s.reset()
 assert(s.revision>revision)
 assert.equal(s.count,0)
 for(let i=0;i<15;i++)s.push(row,2000+i*100)
 s.finish()
 assert.equal(final.length,1)
 assert.equal(final[0].length,15)
})
test('portrait fallback preserves depth scale, missing hands, preview coordinates and landscape input',()=>{
 const row=new Float32Array(pack(slots(['Left'],right)))
 const raw=row.slice()
 const input=portraitInput(row,480,640)
 assert.deepEqual(row,raw)
 assert(!input.subarray(0,63).some(Boolean))
 for(let i=63;i<126;i+=3){
  assert(Math.abs((input[i]-.5)*16/9+.5-row[i])<1e-6)
  assert.equal(input[i+1],row[i+1])
  assert(Math.abs(input[i+2]*16/9-row[i+2])<1e-6)
 }
 assert.equal(portraitInput(row,640,480),row)
})
