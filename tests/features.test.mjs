import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const spec=JSON.parse(readFileSync('models/forty-spec.json'))
const {chooseResult,views,segment,pack}=new Function('spec',readFileSync('src/features.js','utf8')+';return {chooseResult,views,segment,pack}')(spec)
const data=new Float32Array(readFileSync('models/examples.bin').buffer)
const rows=Array.from({length:60},(_,j)=>data.subarray(j*126,j*126+126))
test('right hand always in second slot, absent left zero-filled',()=>{
 const r=pack({rightHandLandmarks:Array(21).fill({x:.5,y:.25,z:0})})
 assert.equal(r.length,126);assert.equal(r[63],.5);assert.equal(r[0],0)
})
test('reject blank and frozen',()=>{
 assert.equal(segment(Array(60).fill(new Float32Array(126))).error,'coverage')
 assert.equal(segment(Array(60).fill(rows.find(r=>r.some(Boolean)))).error,'frozen')
})
test('isolated sign ignores idle padding and retains shape',()=>{
 const a=views(segment(rows).active),empty=new Float32Array(126)
 assert.equal(a.length,3*952);assert.deepEqual(views(segment([empty,...rows,empty]).active),a)
})
test('reject weak and conflicting windows',()=>{
 const scores=new Float32Array(3*spec.width),a=segment(rows).active
 scores[1]=.48;assert.equal(chooseResult(a,scores,spec.scope).label,'unknown')
 scores[1]=.91;scores[spec.width]=1;assert.equal(chooseResult(a,scores,spec.scope).label,'unknown')
})
