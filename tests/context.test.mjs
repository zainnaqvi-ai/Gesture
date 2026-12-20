import test from 'node:test'
import assert from 'node:assert/strict'
import {compose} from '../netlify/functions/compose.mjs'
import {needsClarification} from '../src/lexicon.mjs'
import {approvedReading,verifyResponse} from '../src/readings.mjs'

async function simulate(ids,examples){
 const required=needsClarification(ids),bodies=[]
 const send=async(_,init)=>{
  const request=JSON.parse(init.body)
  const input=JSON.parse(request.messages[1].content)
  bodies.push(input)
  const candidates=examples.map(([en,ur,index=0,extra={}])=>({
   ...input.proof,groups:input.readings[index].groups,en,ur,...extra
  }))
  return Response.json({choices:[{message:{content:JSON.stringify({candidates})}}]})
 }
 const r=await compose(ids,false,'plain','mock',send,true,required)
 assert(verifyResponse(r,ids,required,true))
 if(r.source==='mock'){
  assert.equal(bodies.length,1)
  assert(!verifyResponse(r,ids,required))
  for(const item of [r,...r.alternatives]){
   assert.deepEqual(item.groupEvidence.flat(),bodies[0].proof.evidenceIds)
   assert(approvedReading(ids,required,item.sentences))
  }
 }else{
  assert.equal(bodies.length,2)
  assert.equal(r.problem,'grounding')
 }
 return {r,input:bodies[0]}
}
const peace='assalam-o-alaikum'
const sequence=[peace,peace,'goodmorning','water','bicycle','water','excuseme','hungry','help','thankyou']
const retained=["Assalam-o-Alaikum! Assalam-o-Alaikum! Good morning! Water, a bicycle and water. Excuse me, I'm hungry and need help. Thank you.",
 'السلام علیکم! السلام علیکم! صبح بخیر! پانی، سائیکل اور پانی۔ معاف کیجیے، مجھے بھوک لگی ہے اور مدد چاہیے۔ شکریہ۔']
const merged=['Assalam-o-Alaikum! Good morning! Water, a bicycle and water. Excuse me, I am hungry and need assistance. Thanks.',
 'السلام علیکم! صبح بخیر! پانی، سائیکل اور پانی۔ معاف کیجیے، مجھے بھوک لگی ہے اور مدد کی ضرورت ہے۔ شکریہ۔',1]
test('a bilingual suggestion preserves every occurrence and labels inferred help and compressed greetings',async()=>{
 const {r,input}=await simulate(sequence,[merged,retained])
 assert.equal(r.source,'mock')
 assert.equal(r.en,retained[0])
 assert.equal(r.ur,retained[1])
 assert(r.review.assistance&&r.review.list&&!r.review.merged)
 assert.equal(r.prepareSpeech,false)
 assert.equal(r.action,'clarify')
 assert.equal(r.alternatives.length,1)
 assert(r.alternatives[0].review.merged)
 assert.deepEqual(r.groupEvidence[3],['e4','e5','e6'])
 assert.equal(input.context[1].definitions[0],'e1')
 assert.equal(input.context[5].definitions[0],'e4')
 assert(input.readings.every(c=>c.forms.length===0))
 for(const change of [{review:{...r.review,assistance:false}},{groupEvidence:[['e1']]}]){
  assert(!verifyResponse({...r,...change},sequence,true,true))
 }
 assert(!verifyResponse({...r,...r.alternatives[0],alternatives:[]},sequence,true,true))
})
test('intentional repetitions always have a full version, including long runs',async()=>{
 const ids=['hello','hello','doctor']
 const short=['Hi, a doctor.','ہیلو، ڈاکٹر۔',1]
 assert.equal((await simulate(ids,[short])).r.source,'local')
 const {r}=await simulate(ids,[short,['Hi! Hi! A doctor.','ہیلو! ہیلو! ڈاکٹر۔']])
 assert.equal(r.alternatives.length,1)
 assert(!r.review.merged&&r.alternatives[0].review.merged)
 const many=Array(20).fill('hello')
 const long=await simulate(many,[['Hello! '.repeat(20).trim(),'ہیلو! '.repeat(20).trim()]])
 assert.equal(long.r.source,'mock')
 assert.equal(long.r.groupEvidence.length,20)
})
test('bind reordered fragments by role, permit unordered noun lists without an implied request',async()=>{
 for(const [ids,en,ur] of [
  [['you','umbrella','need'],'You need an umbrella.','آپ کو چھتری درکار ہے۔'],
  [['bicycle','we','need'],'We require a bicycle.','ہمیں سائیکل چاہیے۔'],
  [['water','need','goodbye'],'I need water. Goodbye.','مجھے پانی چاہیے۔ خدا حافظ۔'],
  [['we','need','water','we','hungry'],'We are hungry and need water.','ہمیں بھوک لگی ہے اور پانی کی ضرورت ہے۔'],
  [['water','umbrella','doctor'],'A doctor, water and an umbrella.','پانی، چھتری اور ڈاکٹر۔'],
  [['hungry','help'],"I'm hungry and need assistance.",'مجھے بھوک لگی ہے اور مدد درکار ہے۔'],
  [['donttouch','water','umbrella'],'Do not touch. Water and an umbrella.','مت چھوئیں۔ پانی اور چھتری۔']
 ]){
  const {r}=await simulate(ids,[[en,ur]])
  assert.equal(r.source,'mock',ids.join(' '))
  assert.equal(r.en,en)
  assert.equal(r.ur,ur)
 }
})
test('inference cannot move a negation, change a subject, invent a need or hide repetitions',async()=>{
 for(const [ids,en,ur] of [
  [['you','umbrella','need'],'I need an umbrella.','مجھے چھتری چاہیے۔'],
  [['water','we','need'],'We need water.','آپ کو پانی چاہیے۔'],
  [['water','umbrella'],'I need water and an umbrella.','مجھے پانی اور چھتری چاہیے۔'],
  [['water','umbrella','water'],'Water and an umbrella.','پانی اور چھتری۔'],
  [['water','umbrella'],'Water and an umbrella.','پانی اور ڈاکٹر۔'],
  [['hungry','help'],'I am hungry and urgently need help.','مجھے بھوک لگی ہے اور مدد چاہیے۔'],
  [['help','hungry'],'I am hungry and need help.','مجھے بھوک لگی ہے اور ڈاکٹر چاہیے۔'],
  [['donttouch','water','umbrella'],'Touch. Water and an umbrella.','مت چھوئیں۔ پانی اور چھتری۔'],
  [['hello','hello','thankyou'],'Hello! Thanks.','ہیلو! شکریہ۔']
 ])assert.equal((await simulate(ids,[[en,ur]])).r.source,'local')
})
test('a mixed batch retains only grounded alternatives and never manufactures provenance',async()=>{
 const {r}=await simulate(sequence,[retained,[...retained,0,{source:'groq'}],[...retained,0,{evidenceIds:['e1']}]])
 assert.equal(r.source,'mock')
 assert.deepEqual(r.reasons,['schema','evidence_ids'])
 assert.equal(r.alternatives.length,0)
})
