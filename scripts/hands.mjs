// npm run dev + the webcam fixtures produced by scripts/fixtures.py
import {chromium} from 'playwright-core'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const {truth}=JSON.parse(readFileSync('.validation/forty.json'))
const browser=await chromium.launch({channel:'chrome'})
try{
 const page=await browser.newPage()
 await page.route('**/__clips',r=>r.fulfill({path:resolve('.validation/forty-clips.bin')}))
 await page.route('**/api/**',r=>r.fulfill({json:{enabled:false}}))
 await page.goto((process.env.GESTURE_DEV||'http://127.0.0.1:5180/')+(process.env.GESTURE_MODE?'?visual='+process.env.GESTURE_MODE:''))
 const stats=await page.evaluate(async ({truth,desktop})=>{
  const {classify,initModel}=desktop?await import('/src/desktop/engine.ts'):await import('/src/engine.ts')
  const {reflectHands}=await import('/src/handedness.mjs')
  await initModel()
  const {scope}=window.spec
  const data=async path=>new Float32Array(await(await fetch(path)).arrayBuffer())
  const raw=await data('/__clips'),examples=await data('/runtime/examples.bin')
  const rows=(raw,i)=>Array.from({length:60},(_,j)=>raw.subarray((i*60+j)*126,(i*60+j+1)*126))
  const {handSlots,portraitInput}=await import('/src/hand-slots.mjs')
  // Archived rows are already in the training camera's 4:3 space. Repackage
  // occupied hands as unmirrored detector results. This tests the adapter,
  // not the ability to recover those landmarks from the original pixels.
  function throughHands(row){
   const multiHandLandmarks=[],multiHandedness=[]
   for(const offset of [0,63]){
    if(!row.subarray(offset,offset+63).some(Boolean))continue
    multiHandedness.push({label:offset?'Left':'Right'})
    multiHandLandmarks.push(Array.from({length:21},(_,j)=>{
     const i=offset+3*j
     return {x:row[i],y:row[i+1],z:row[i+2]}
    }))
   }
   return portraitInput(window.GestureFeatures.pack(handSlots({multiHandLandmarks,multiHandedness})),640,480)
  }
  const decisions=[]
  const stats={handOnlyParity:0,hit:0,wrong:0,rejected:0,falseAccept:0,outside:0,leftLabel:[],diff:[],mirrored:0,match:0,originalCorrect:0,mirrorCorrect:0,mirrorUnknown:0,mirrorFalse:0,exampleCount:0,exampleHits:0}
  for(const [i,id] of truth.entries()){
   const input=rows(raw,i),slot=scope.find(s=>s.id===id)
   const orig=await classify(input),{label}=orig
   const converted=await classify(input.map(throughHands))
   if(converted.label===label&&converted.reason===orig.reason&&converted.score===orig.score)stats.handOnlyParity++
   decisions.push([orig.label,orig.reason,orig.score])
   if(!slot){
    stats.outside++
    if(label!=='unknown'){stats.falseAccept++;if(id==='left_hand')stats.leftLabel.push(orig)}
   }else if(label===id)stats.hit++
   else if(label==='unknown')stats.rejected++
   else stats.wrong++
   if(slot?.hands===1||!slot){
    const reflected=await classify(reflectHands(input)),mirror=reflected.label
    if(slot){
     stats.mirrored++
     if(label===id)stats.originalCorrect++
     if(mirror===label)stats.match++;else stats.diff.push({id,orig,reflected,left:input.filter(x=>x.slice(0,63).some(Boolean)).length,right:input.filter(x=>x.slice(63).some(Boolean)).length})
     if(mirror===id)stats.mirrorCorrect++
    }else{
     stats.mirrorUnknown++
     if(mirror!=='unknown')stats.mirrorFalse++
    }
   }
  }
  for(const {id,slot,hands} of scope)if(hands===1){
   stats.exampleCount++
   if((await classify(reflectHands(rows(examples,slot)))).label===id)stats.exampleHits++
  }
  const bytes=new TextEncoder().encode(JSON.stringify(decisions))
  stats.decisionDigest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
  return stats
 },{truth,desktop:process.argv.includes('--desktop')})
 console.log(JSON.stringify(stats))
 assert.equal(stats.handOnlyParity,1209)
 assert.equal(stats.decisionDigest,'59a4e22161edcebd6716bd2151cc742bbc80379a9010e0c6044e82ec473b9066')
 assert.equal(stats.mirrorCorrect,stats.originalCorrect)
 assert(stats.diff.every(d=>d.orig.label!==d.id&&d.reflected.label==='unknown'))
 assert.equal(stats.leftLabel.length,0)
 assert(stats.falseAccept<=11)
 assert(stats.hit>=620)
}finally{await browser.close()}
