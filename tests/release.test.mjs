import test from 'node:test'
import assert from 'node:assert/strict'
import {compose} from '../netlify/functions/compose.mjs'
import {needsClarification} from '../src/lexicon.mjs'
import {approvedReading,verifyResponse} from '../src/readings.mjs'

async function simulate(ids,generate){
 let n=0
 const clarify=needsClarification(ids)
 const r=await compose(ids,false,'plain','test',async(_,init)=>{
  const {messages}=JSON.parse(init.body)
  const {proof,readings,context}=JSON.parse(messages[1].content)
  assert.deepEqual(context.flatMap(c=>c.ids),ids)
  assert(context.every(c=>c.sources.length===c.ids.length&&c.definitions.every(Boolean)))
  assert.deepEqual(proof.signIds,ids)
  const list=readings.map(({groups,forms})=>({...proof,groups,en:forms.map(p=>p[0]).join(' '),ur:forms.map(p=>p[1]).join(' ')}))
  const candidates=generate(list,n++)
  return Response.json({choices:[{message:{content:JSON.stringify({candidates})}}]})
 },true,clarify)
 assert(verifyResponse(r,ids,clarify,true))
 if(r.source==='mock')for(const item of [r,...r.alternatives])assert(approvedReading(ids,clarify,item.sentences))
 return {r,n}
}
const hungry=['we','hungry','we','need','water']
const clauses=['hello','we','need','water','thankyou','donttouch','door','you','need','help']
for(const [ids,en,ur] of [
 [['donttouch'],"Don't touch!",'مت چھوئیں۔'],
 [['need','help'],'I require assistance.','مجھے مدد چاہیے۔'],
 [['we','need','water'],'What we need is water.','ہمیں پانی چاہیے۔'],
 [hungry,"We're hungry and require water.",'ہمیں بھوک لگی ہے اور پانی چاہیے۔'],
 [['you','need','doctor','you','need','help'],'You require a doctor and assistance.','آپ کو ڈاکٹر اور مدد درکار ہے۔'],
 [clauses,'Hi, we require water. Thanks! Do not touch. Door. You need assistance.','سلام، ہمیں پانی چاہیے۔ شکریہ۔ مت چھوئیں۔ دروازہ۔ آپ کو مدد درکار ہے۔'],
 [[...clauses,...clauses],'Hello! We need water. Thanks! Do not touch. Door. You need help. Hello! We need water. Thanks! Do not touch. Door. You need help.','ہیلو! ہمیں پانی درکار ہے۔ شکریہ۔ مت چھوئیں۔ دروازہ۔ آپ کو مدد چاہیے۔ ہیلو! ہمیں پانی درکار ہے۔ شکریہ۔ مت چھوئیں۔ دروازہ۔ آپ کو مدد چاہیے۔'],
 [['door','bed'],'Door; bed.','دروازہ؛ بستر۔']
])test('provider first, full ordered grounding at '+ids.length+' signs '+ids[0],async()=>{
 const {r,n}=await simulate(ids,([c])=>[{...c,en,ur}])
 assert.equal(n,1)
 assert.equal(r.source,'mock')
 assert.equal(r.en,en)
 assert.equal(r.ur,ur)
})
test('rank supported attachments before fragments, discard an invented relation',async()=>{
 const {r,n}=await simulate(['water','need','bicycle','help'],([a,b,c])=>[c,{...b,en:'Please help my friend.'},a])
 assert.equal(n,1)
 assert.equal(r.groups[0].length,2)
 assert.equal(r.alternatives.length,1)
 assert.equal(r.alternatives[0].groups.length,4)
 assert.equal(r.prepareSpeech,false)
})
test('scope, polarity and roles survive independent grammar choices and bounded repair',async()=>{
 for(const [ids,changes] of [
  [hungry,{en:'We are hungry and need medicine.'}],
  [hungry,{ur:'ہمیں بھوک لگی ہے اور آپ کو پانی چاہیے۔'}],
  [hungry,{en:'We are hungry and urgently need water.'}],
  [hungry,{en:'We are hungry and do not need water.'}],
  [hungry,{en:'We are hungry and need water for my son.'}],
  [hungry,{ur:'ہمیں پانی چاہیے۔'}],
  [['donttouch','door'],{en:'Do not touch the door.'}],
  [['we','need','doctor'],{ur:'مجھے ڈاکٹر چاہیے۔'}],
  [['water','bicycle'],{en:'Bring water and a bicycle.'}]
 ]){
  const {r,n}=await simulate(ids,([a])=>[{...a,...changes}])
  assert.equal(n,2)
  assert.equal(r.problem,'grounding')
  assert.equal(r.source,'local')
 }
})
