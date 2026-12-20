import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compose} from '../netlify/functions/compose.mjs'
import {needsClarification} from '../src/lexicon.mjs'
import {approvedReading,verifyResponse,readings} from '../src/readings.mjs'
import {singleFlight} from '../netlify/providers.mjs'

const ambiguous=['water','need','bicycle','help']
const welcome=['hello','assalam-o-alaikum','water','need']
const mock=(ids,send)=>compose(ids,false,'plain','mock',send,true,needsClarification(ids))
function replies(change=x=>x){
 return async(_,init)=>{
  const request=JSON.parse(init.body)
  const {sequence}=JSON.parse(request.messages[1].content)
  assert.equal(request.response_format.json_schema.strict,true)
  const list=readings(sequence,needsClarification(sequence)).map(plan=>{
   const parts=plan.some(c=>c.intent)&&sequence.join()===ambiguous.join()?plan.filter(c=>c.intent):plan
   return {en:parts.map(c=>c.forms[0][0]).join(' '),ur:parts.map(c=>c.forms[0][1]).join(' ')}
  })
  return Response.json({choices:[{message:{content:JSON.stringify({candidates:change(list)})}}]})
 }
}
test('overlapping Need yields grounded choices with separate Help, no auto-confirm or extra calls',async()=>{
 let calls=0
 const r=await mock(ambiguous,replies(list=>{calls++;return list}))
 assert.equal(calls,1)
 assert.equal(r.source,'mock')
 assert.equal(r.state,'clarification')
 assert.equal(r.prepareSpeech,false)
 assert.equal(r.en,'I need water.')
 assert.equal(r.alternatives[0].en,'I need a bicycle.')
 assert.equal(r.alternatives.length,1)
 assert.deepEqual(r.scope.unresolved,['e3','e4'])
 assert.deepEqual(r.alternatives[0].scope.unresolved,['e1','e4'])
 for(const item of [r,...r.alternatives])assert(approvedReading(item.spokenIds,true,item.sentences))
 assert(verifyResponse(r,ambiguous,true,true))
 assert(!verifyResponse(r,ambiguous,true))
 assert(!verifyResponse({...r,alternatives:[{...r.alternatives[0],ur:'فوراً پانی'}]},ambiguous,true,true))
 const only=await mock(ambiguous,replies(list=>list.slice(1,2)))
 assert(only.clarification.required&&!only.prepareSpeech)
})
test('recognized-sign fallback preserves every neutral fragment in both languages',async()=>{
 const r=await mock(ambiguous,replies(()=>[]))
 assert.equal(r.en,'Water Need Bicycle Help')
 assert.equal(r.ur,'پانی ضرورت سائیکل مدد')
 assert.equal(r.problem,'grounding')
 assert.equal(r.source,'local')
 assert(verifyResponse(r,ambiguous,true))
 assert.equal((await mock(['door','need','water'],replies(()=>[]))).en,'Door Need Water')
})
test('greeting prefix preserves Need, order and valid inflections',async()=>{
 for(const [ids,en,ur] of [
  [welcome,'Hi! Assalamu Alaikum, I need water.','سلام! السلام علیکم، مجھے پانی کی ضرورت ہے۔'],
  [['assalam-o-alaikum','need','water'],'Assalam-o-Alaikum, I need water.','السلام علیکم، مجھے پانی درکار ہے۔'],
  [['need','bicycle'],'I am in need of a bicycle.','مجھے سائیکل کی ضرورت ہے۔'],
  [['we','need','umbrella'],'We require the umbrella.','ہمیں چھتری درکار ہے۔'],
  [['we','hungry','we','need','water'],'We are hungry and need water.','ہمیں بھوک لگی ہے اور پانی کی ضرورت ہے۔'],
  [['donttouch'],'Do not touch.','نہ چھوئیں۔'],
  [['thankyou'],'Thanks.','شکریہ۔']
 ]){
  const r=await mock(ids,replies(([a])=>[{...a,en,ur}]))
  assert.equal(r.source,'mock',en)
  assert.equal(r.en,en)
  assert(verifyResponse(r,ids,needsClarification(ids),true))
 }
})
test('distinctness follows meaning and order, not wording, and each candidate is independent',async()=>{
 const r=await mock(welcome,replies(([a])=>[{...a,source:'groq'},a,{...a,en:a.en.replace('Hello','Hi')}]))
 assert.equal(r.source,'mock')
 assert.deepEqual(r.reasons,['schema','duplicate'])
 assert.equal(r.alternatives.length,0)
 const joined=await mock(['we','hungry','we','need','water'],replies())
 assert.equal(joined.alternatives.length,0)
 assert.deepEqual(joined.reasons,['duplicate'])
})
test('reject unsupported bilingual readings and report only bounded reason codes',async()=>{
 for(const [ids,override,reason] of [
  [['water'],{en:'I need water.'},'content'],
  [['water'],{en:'I am sad.'},'content'],
  [['water'],{ur:'فوراً پانی۔'},'content'],
  [['water'],{en:'Water for Ali.'},'content'],
  [['water'],{ur:'پانی لاہور میں۔'},'content'],
  [['doctor'],{en:'I am the doctor.'},'content'],
  [['donttouch'],{ur:'چھوئیں۔'},'negation'],
  [['donttouch'],{en:'Touch.'},'negation'],
  [['we','need','water'],{ur:'آپ کو پانی کی ضرورت ہے۔'},'intent'],
  [['need','doctor'],{en:'I needed a doctor yesterday.'},'intent'],
  [ambiguous,{groups:[ambiguous]},'schema'],
  [ambiguous,{evidenceIds:['e1','e1','e3','e4']},'schema'],
  [welcome,{signIds:welcome.slice(1)},'schema'],
  [welcome,{clarification:{required:false,options:[]}},'schema'],
  [welcome,{ur:'English'},'script'],
  [welcome,{en:'A'.repeat(400)},'length'],
  [welcome,{source:'groq'},'schema']
 ]){
  let n=0
  const r=await mock(ids,replies(([a])=>{n++;return [{...a,...override}]}))
  assert.equal(n,2)
  assert.equal(r.state,'validation')
  assert.equal(r.source,'local')
  assert.deepEqual(r.reasons,[reason,reason])
 }
})
test('provider failures do not spend repair, only a confirmed limit triggers rate notice',async()=>{
 for(const [problem,send] of [
  ['malformed',()=>new Response('{')],
  ['malformed',()=>Response.json({choices:[]})],
  ['malformed',()=>Response.json({choices:[{message:{content:'{'}}]})],
  ['timeout',()=>{throw new DOMException('','TimeoutError')}],
  ['network',()=>{throw new TypeError()}],
  ['rate',()=>new Response('',{status:429,headers:{'Retry-After':'88'}})],
  ['quota',()=>Response.json({error:{code:'insufficient_quota'}},{status:429})],
  ['credentials',()=>new Response('',{status:401})]
 ]){
  let n=0
  const r=await mock(welcome,()=>{n++;return send()})
  assert.equal(n,1)
  assert.equal(r.problem,problem)
  assert.equal(r.state,'provider')
  assert.equal(r.source,'local')
  if(problem==='rate')assert.equal(r.retry,88)
 }
 const gate=singleFlight(1,'busy')
 let calls=0
 const limited=()=>{calls++;return {problem:'rate',retry:88}}
 await gate('a',limited)
 assert((await gate('b',limited)).retry>=87)
 assert.equal(calls,1)
})

const peace='assalam-o-alaikum'
test('bilingual openings preserve the specific greeting, with flexible punctuation and word order',async()=>{
 for(const [ids,en,ur] of [
  [['hello','need','water'],'Hi, I need water.','ہیلو، مجھے پانی کی ضرورت ہے۔'],
  [[peace,'doctor','need'],'AS-SALAM-O-ALAIKUM. What I need is a doctor.','السلام علیکم۔ ڈاکٹر کی مجھے ضرورت ہے۔'],
  [['hello',peace,'need','umbrella'],'Hello Assalamu alaykum, I need an umbrella.','ہیلو، السلام علیکم۔ مجھے چھتری درکار ہے۔'],
  [[peace,'hello','bicycle','need'],'Assalam o Alaikum, a bicycle is what I need.','السلام علیکم، سائیکل مجھے درکار ہے۔'],
  [welcome,'Peace be upon you! I need water.','ہیلو! السلام علیکم، مجھے پانی چاہیے۔'],
  [['hello',peace,'we','need','water'],'Hello, Assalam‑o‑Alaikum! We need water.','السلام علیکم۔ ہمیں پانی کی ضرورت ہے۔'],
  [['hello',peace,'donttouch'],'Assalam-o-Alaikum. Do not touch.','السلام علیکم، مت چھوئیں۔']
 ]){
  let calls=0
  const r=await mock(ids,replies(([a])=>{calls++;return [{...a,en,ur}]}))
  assert.equal(calls,1)
  assert.equal(r.source,'mock')
  assert(verifyResponse(r,ids,needsClarification(ids),true))
  assert(approvedReading(ids,needsClarification(ids),r.sentences))
 }
})
test('greeting punctuation and grouping cannot create new interpretations',async()=>{
 const ids=['hello',peace,'need','doctor']
 const r=await mock(ids,replies(([a])=>[a,{...a,en:'Assalam-o-Alaikum, I need a doctor.',ur:'السلام علیکم، مجھے ڈاکٹر درکار ہے۔'}]))
 assert.deepEqual(r.reasons,['duplicate'])
 assert.deepEqual(r.alternatives,[])
})
test('a greeting cannot hide lost meaning, unsupported intent, negation changes or proof errors',async()=>{
 for(const [ids,override] of [
  [welcome,{en:'Hello, I need water.'}],
  [welcome,{ur:'ہیلو! مجھے پانی کی ضرورت ہے۔'}],
  [welcome,{en:'Assalam-o-Alaikum, I need a doctor.'}],
  [welcome,{en:'Assalam-o-Alaikum! I need water immediately.'}],
  [welcome,{ur:'السلام علیکم، مجھے فوراً پانی چاہیے۔'}],
  [welcome,{en:'Assalam-o-Alaikum, I am afraid.'}],
  [welcome,{ur:'السلام علیکم، ہمیں پانی چاہیے۔'}],
  [welcome,{ur:'Assalam-o-Alaikum, I need water.'}],
  [welcome,{en:'Assalam-o-Alaikum.'}],
  [welcome,{groups:[welcome]}],
  [welcome,{signIds:['hello',peace,'door','need']}],
  [welcome,{evidenceIds:['e1','e2','e3','e9']}],
  [welcome,{en:'Hi '.repeat(100)}],
  [['hello','goodmorning','need','water'],{en:'Hello, I need water.'}],
  [['hello','hello','need','doctor'],{en:'Hi, I need a doctor.'}],
  [['hello',peace,'thankyou'],{ur:'السلام علیکم۔'}],
  [['hello','water'],{en:'Hello! Bring water.',ur:'ہیلو، پانی لائیں۔'}],
  [['hello',peace,'donttouch'],{en:'Assalam-o-Alaikum! Touch.'}],
  [[peace,'donttouch'],{ur:'السلام علیکم، چھوئیں۔'}]
 ]){
  const r=await mock(ids,replies(([a])=>[{...a,...override}]))
  assert.equal(r.state,'validation')
  assert.equal(r.source,'local')
  assert.deepEqual(r.alternatives,[])
 }
})
