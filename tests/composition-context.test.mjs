import {test} from 'node:test'
import assert from 'node:assert/strict'
import handler,{compose} from '../netlify/functions/compose.mjs'
import {needsClarification} from '../src/lexicon.mjs'
import {verifyResponse,approvedReading} from '../src/readings.mjs'

const ids=['hello','need','water','hungry']
const en="Hello, I need some water, and I'm hungry."
const ur='ہیلو، مجھے کچھ پانی چاہیے اور مجھے بھوک لگی ہے۔'
const answer=candidates=>Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({candidates})}}]})
async function check(sequence,en,ur){
 const required=needsClarification(sequence)
 const r=await compose(sequence,false,'plain','mock',()=>answer([{en,ur}]),true,required)
 assert(verifyResponse(r,sequence,required,true))
 if(r.source==='mock'){
  assert(approvedReading(r.spokenIds,required,r.sentences))
  assert.deepEqual(r.groupEvidence.flat(),r.evidenceIds)
  assert.equal(r.prepareSpeech,!required)
 }
 return r
}
test('ground a greeting, proposed need and state in either order',async()=>{
 for(const seq of [ids,['hello','water','need','hungry'],['hello','hungry','need','water'],['hello','hungry','water','need']]){
  const r=await check(seq,en,ur)
  assert.equal(r.source,'mock')
  assert.deepEqual(r.scope,{explicit:['e1'],proposed:['e2','e3','e4'],unresolved:[]})
  assert.equal(r.prepareSpeech,false)
 }
})
test('allow matching polite questions and coordinated subjects without changing roles',async()=>{
 for(const [seq,a,b] of [
  [['hungry','need','water'],"I'm hungry. Could I have some water?",'کیا مجھے پانی مل سکتا ہے؟ مجھے بھوک لگی ہے۔'],
  [['need','shampoo','hungry'],'I need some shampoo and am hungry.','مجھے شیمپو چاہیے اور بھوک لگی ہے۔'],
  [['excuseme','umbrella'],'Excuse me, may I have an umbrella?','معاف کیجیے، کیا مجھے چھتری مل سکتی ہے؟'],
  [['we','need','water','we','need','help'],'We need some water and help.','ہمیں پانی اور مدد چاہیے۔']
 ])assert.equal((await check(seq,a,b)).source,'mock',seq.join(' '))
})
test('retain ambiguity and prevent unsupported attachments',async()=>{
 const r=await check(['bicycle','need','water'],'I need some water.','مجھے پانی چاہیے۔')
 assert.deepEqual(r.scope.unresolved,['e1'])
 assert.equal(r.prepareSpeech,false)
 for(const [a,b] of [
  [en.replace('some','my'),ur],[en.replace('some','two bottles of'),ur],
  [en.replace('need',"don't need"),ur],[en,ur.replace('مجھے','آپ کو')],
  [en,ur.replace('پانی','دوا')],[en,ur.replace('بھوک','پیاس')],
  ["Hello, could I have some water? I'm hungry.",ur],
  [en.replace('hungry','hungry because I missed lunch'),ur]
 ])assert.equal((await check(ids,a,b)).problem,'grounding')
})
test('route separates configuration, provider and grounding failures without exposing content or retrying a join',async t=>{
 const key=process.env.GROQ_API_KEY
 t.after(()=>{if(key===undefined)delete process.env.GROQ_API_KEY;else process.env.GROQ_API_KEY=key})
 const logs=[]
 t.mock.method(console,'info',s=>logs.push(JSON.parse(s)))
 let calls=0
 t.mock.method(globalThis,'fetch',async()=>{
  calls++
  if(calls===1)return answer([{en:en.replace('some','my'),ur}])
  return new Response('private upstream error',{status:401})
 })
 const call=async()=>handler(new Request('https://example.test/api/compose',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids})}))
 delete process.env.GROQ_API_KEY
 assert.equal((await (await call()).json()).problem,'configuration')
 assert.equal(calls,0)
 process.env.GROQ_API_KEY='test-only'
 assert.equal((await (await call()).json()).problem,'grounding')
 assert.equal(calls,1)
 assert.equal((await (await call()).json()).problem,'credentials')
 assert.equal(calls,2)
 assert.deepEqual(logs.map(x=>x.attempts.map(y=>y.status)),[[],[200],[401]])
 assert.doesNotMatch(JSON.stringify(logs),/hello|water|hungry|private|test-only|پانی/i)
})
