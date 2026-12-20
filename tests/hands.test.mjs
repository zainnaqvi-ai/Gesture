import {test} from 'node:test'
import assert from 'node:assert/strict'
import {normalizeHand,reflectHands} from '../src/handedness.mjs'
const makeRow=(left,right)=>{
 const row=new Float32Array(126)
 if(left)row.set([.25,.4,-.03])
 if(right)row.set([.75,.4,-.03],63)
 return row
}
test('left-handed normalization reflects x and swaps anatomical slots without editing the tracker',()=>{
 const input=[makeRow(true,false),makeRow(true,false),makeRow(true,true)]
 const out=normalizeHand(input)
 assert.equal(out[0][63],.75)
 assert.equal(out[0][64],input[0][1])
 assert.equal(out[0][65],input[0][2])
 assert(!out[0].slice(0,63).some(Boolean))
 assert.equal(input[0][0],.25)
 assert.deepEqual(reflectHands(out),input)
 assert(!reflectHands([makeRow(false,false)])[0].some(Boolean))
})
test('right, two-hand and switching sequences keep their original slots',()=>{
 for(const input of [[makeRow(false,true)],[makeRow(true,true)],[makeRow(true,false),makeRow(false,true)]]){
  assert.equal(normalizeHand(input),input)
 }
})
