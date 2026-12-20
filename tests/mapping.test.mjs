import test from 'node:test'
import assert from 'node:assert/strict'
import {compose} from '../netlify/functions/compose.mjs'
import {needsClarification} from '../src/lexicon.mjs'
import {approvedReading,verifyResponse} from '../src/readings.mjs'

async function simulate(ids,candidates){
 let calls=0,request
 const send=async(_,init)=>{
  calls++
  request=JSON.parse(init.body)
  return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({candidates})}}]},
   {headers:{'x-ratelimit-remaining-tokens':'25'}})
 }
 const required=needsClarification(ids)
 const r=await compose(ids,false,'plain','mock',send,true,required)
 assert.equal(calls,1)
 assert.deepEqual(request.response_format.json_schema.schema.properties.candidates.items.required,['en','ur'])
 const input=JSON.parse(request.messages[1].content)
 assert.deepEqual(input.sequence,ids)
 assert.equal(input.proof,undefined)
 assert.equal(Object.keys(input.meanings).length,new Set(ids).size)
 assert(verifyResponse(r,ids,required,true))
 return r
}
test('questions are bounded to proposed needs and retain their subjects and objects in both languages',async()=>{
 for(const [ids,en,ur] of [
  [['tissue','need'],'Could I have a tissue?','کیا مجھے ٹشو پیپر مل سکتا ہے؟'],
  [['hello','need','umbrella'],'Hi, may I have an umbrella?','ہیلو، کیا مجھے چھتری مل سکتی ہے؟'],
  [['need','help'],'Can you help me?','کیا آپ میری مدد کر سکتی ہیں؟'],
  [['excuseme','hungry','help'],"Excuse me, I'm hungry. Could you please help me?",'معاف کیجیے، مجھے بھوک لگی ہے۔ کیا آپ میری مدد کر سکتے ہیں؟']
 ]){
  const r=await simulate(ids,[{en,ur}])
  assert.equal(r.source,'mock',en)
  assert(r.scope.proposed.length&&r.clarification.required&&!r.prepareSpeech)
  assert(approvedReading(r.spokenIds,true,r.sentences))
 }
})
test('reject possession, unlicensed questions and bilingual changes in request, object or subject',async()=>{
 const en='May I have some water?',ur='کیا مجھے پانی مل سکتا ہے؟'
 for(const [ids,c] of [
  [['water'],{en,ur}],[['you','need','water'],{en,ur}],
  [['water','need'],{en,ur:'مجھے پانی چاہیے۔'}],
  [['water','need'],{en,ur:'کیا مجھے چھتری مل سکتی ہے؟'}],
  [['water','need'],{en:'I have water.',ur:'میرے پاس پانی ہے۔'}],
  [['donttouch'],{en:'Touch?',ur:'چھوئیں؟'}]
 ]){
  const r=await simulate(ids,[c])
  assert.equal(r.source,'local')
  assert.equal(r.prepareSpeech,false)
  assert.deepEqual(r.parts.length,ids.length)
 }
})
test('provider evidence is forbidden and browser rechecks all server references even when wording is valid',async()=>{
 const ids=['water','need','bicycle','help']
 const text={en:'I need water.',ur:'مجھے پانی چاہیے۔'}
 const r=await simulate(ids,[text,{en:'Could I have some water?',ur:'کیا مجھے پانی مل سکتا ہے؟'},{en:'I need a bicycle.',ur:'مجھے سائیکل چاہیے۔'}])
 assert.equal(r.source,'mock')
 assert.deepEqual(r.reasons,['duplicate'])
 assert.equal(r.alternatives.length,1)
 assert.deepEqual(r.scope.proposed,['e1','e2'])
 assert.deepEqual(r.scope.unresolved,['e3','e4'])
 assert.deepEqual(r.alternatives[0].scope.proposed,['e2','e3'])
 for(const refs of [undefined,[],['e1','e1','e3','e4'],['e1','e2','e3','e9'],[1,2,3,4],r.evidenceIds.toReversed()]){
  assert(!verifyResponse({...r,evidenceIds:refs},ids,true,true))
  if(refs)assert.equal((await simulate(ids,[{...text,evidenceIds:refs}])).source,'local')
 }
 for(const changed of [{groups:[ids]},{groupEvidence:[r.evidenceIds]},{clarification:{required:false,options:[]}},{signIds:ids.toReversed()}])
  assert(!verifyResponse({...r,...changed},ids,true,true))
})
test('unrelated repetitions stay editable alongside the independently grounded suggestion',async()=>{
 const ids=['hello','hello','doctor','bicycle','doctor','excuseme','help','hungry','goodbye']
 const c={en:"Hello. Hello. Excuse me, I need help and I'm hungry. Goodbye.",ur:'ہیلو۔ ہیلو۔ معاف کیجیے، مجھے بھوک لگی ہے اور مدد چاہیے۔ خدا حافظ۔'}
 const r=await simulate(ids,[c,c])
 assert.equal(r.source,'mock')
 assert.deepEqual(r.reasons,['duplicate'])
 assert.deepEqual(r.scope.explicit,['e1','e2','e6','e9'])
 assert.deepEqual(r.scope.proposed,['e7','e8'])
 assert.deepEqual(r.scope.unresolved,['e3','e4','e5'])
 assert.equal(r.alternatives.length,0)
 assert.deepEqual(r.groupEvidence.flat(),r.evidenceIds)
 assert.equal(r.prepareSpeech,false)
})
