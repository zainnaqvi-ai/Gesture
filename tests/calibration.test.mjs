import test from 'node:test'
import assert from 'node:assert/strict'
import {selectProfile,geometry,inputSize,reconcile,candidates} from '../src/profile.mjs'
import {measure,winner,cached,remember} from '../src/calibration.mjs'
import {trackingState} from '../src/tracking.mjs'
import {sequence} from '../src/sequence.mjs'

test('coarse compact screens use orientation-aware front camera constraints',()=>{
 const phone=selectProfile(true,412,880,true),wide=selectProfile(true,880,412,false)
 assert.equal(phone.video.width.ideal,720)
 assert.equal(phone.video.height.ideal,960)
 assert.equal(phone.video.width.max,1280)
 assert.equal(phone.video.facingMode.ideal,'user')
 assert.equal(wide.video.aspectRatio.ideal,4/3)
 assert.equal(wide.key,phone.key)
 for(const p of [selectProfile(false,400,800,true),selectProfile(true,1920,1080,false)]){
  assert.equal(p.calibrate,false)
  assert.equal(p.video.width.ideal,640)
  assert.equal(p.video.height.ideal,480)
  assert.equal(p.tracker.id,'holistic-640-0.4')
 }
})
test('actual camera settings trigger one bounded correction with no device identifier',async()=>{
 let calls=0,width=1920
 const track={getSettings:()=>({width,height:960,deviceId:'private'}),applyConstraints:async t=>{width=t.width.ideal;calls++}}
 const p=selectProfile(true,400,800,true)
 const text=await reconcile(track,p)
 assert.match(text,/1920.*720/)
 assert.doesNotMatch(text,/private/)
 await reconcile(track,p)
 assert.equal(calls,1)
})
test('natural dimensions, containment, cropping, orientation and mirror',()=>{
 assert.deepEqual(inputSize(720,960,640),[480,640])
 assert.deepEqual(inputSize(1280,720,480),[480,270])
 assert.deepEqual(inputSize(320,240,480),[320,240])
 assert.deepEqual(geometry(720,960,400,400).point(0,0),[350,0])
 assert.deepEqual(geometry(960,720,400,400,'contain',false).point(1,0),[400,50])
 assert.deepEqual(geometry(400,800,400,400,'cover',true).point(.25,.25),[300,0])
 assert.deepEqual(geometry(800,400,400,400,'cover',false).point(.25,1),[0,400])
})
test('one shared state gates startup, retains a 280ms loss and reports terminal failures',()=>{
 const log=[],g=trackingState(s=>log.push(s.phase))
 assert.equal(g.frame(0,1).ready,false)
 g.frame(40,1);g.frame(80,0)
 assert.equal(g.frame(120,0).phase,'ready')
 assert.equal(g.frame(150,2).hands,2)
 assert.equal(g.frame(429,0).present,true)
 assert.equal(g.frame(430,0).present,false)
 g.reset('failed','worker')
 assert.equal(g.frame(460,1).reason,'worker')
 assert.deepEqual(log,['ready','tracking','lost','none','failed'])
 g.reset()
 assert.equal(g.frame(700,1).ready,false)
})
test('retained presence never invents coordinates or duplicates the completed sign',()=>{
 const result=[],g=trackingState(()=>{}),q=sequence((rows,final)=>{if(final)result.push(rows)})
 for(const t of [0,60,120,200,280,340,510,560,750,800,900]){
  const visible=t>=120&&t<=280
  const state=g.frame(t,Number(visible))
  if(state.ready)q.push(Float32Array.of(+visible),t,state.present)
 }
 assert.equal(result.length,1)
 assert.equal(result[0].filter(row=>row[0]).length,3)
})
test('eight bounded configurations and CPU selection when both GPU paths miss a gate',()=>{
 assert.equal(new Set(candidates.map(c=>c.id)).size,8)
 const device={first:100,rate:.95,fps:15,ms:44}
 const fail=[{...device,rate:.94},{...device,fps:14.99},{...device,first:1001}]
 assert.equal(winner(fail),undefined)
 assert.equal(winner([...fail,{...device,id:'cpu'}]).id,'cpu')
 assert.equal(winner([{...device,ms:20},{...device,rate:1,ms:40},{...device,rate:1,ms:30}]).ms,30)
})
test('all processed frames contribute, missing frames break jitter pairs',()=>{
 const m=measure()
 for(let i=0;i<4;i++){
  const row=new Float32Array(126)
  if(i!==2)row.fill(.1,0,63)
  m.frame(row,10*(i+1),i*40+40)
 }
 const r=m.result('test',4000)
 assert.deepEqual([r.hits,r.n,r.rate,r.fps,r.ms,r.jitter,r.first],[3,4,.75,1,25,0,40])
})
test('storage contains only a versioned known config id, with safe denial',()=>{
 const map=new Map(),p=selectProfile(true,390,800,true)
 const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
 try{
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>map.get(key),setItem:(key,value)=>map.set(key,value)}})
  assert(!remember(p,'arbitrary'))
  assert(remember(p,candidates[3].id))
  assert.equal(cached(p),candidates[3])
  assert.equal(cached({...p,key:p.key+'-future'}),undefined)
  Object.defineProperty(globalThis,'localStorage',{get(){throw Error()},configurable:true})
  assert(!remember(p,candidates[0].id))
 }finally{if(old)Object.defineProperty(globalThis,'localStorage',old);else delete globalThis.localStorage}
})

test('hand-only Tasks is selected on mobile, with two-hand support and explicit rollback',()=>{
 for(const portrait of [true,false]){
  const p=selectProfile(true,412,915,portrait)
  assert.equal(p.tracker.kind,'tasks')
  assert.equal(p.tracker.options.delegate,'GPU')
  assert.equal(p.tracker.options.maxNumHands,2)
  assert.equal(p.tracker.options.minDetectionConfidence,.3)
  assert.equal(selectProfile(true,412,915,portrait,true).tracker.kind,'holistic')
 }
 assert.equal(selectProfile(false,1360,768,false).tracker.kind,'holistic')
})
