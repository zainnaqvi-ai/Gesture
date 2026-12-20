import test from 'node:test'
import assert from 'node:assert/strict'
import {compose} from '../netlify/functions/compose.mjs'
import {needsClarification} from '../src/lexicon.mjs'
import {approvedReading,verifyResponse} from '../src/readings.mjs'

async function simulate(ids,...pairs){
 const required=needsClarification(ids)
 let calls=0,body
 const send=async(_,init)=>{
  calls++
  body=JSON.parse(JSON.parse(init.body).messages[1].content)
  const candidates=pairs.map(([en,ur])=>({en,ur}))
  return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({candidates})}}]},
   {headers:{'x-ratelimit-remaining-tokens':'0'}})
 }
 const result=await compose(ids,false,'plain','mock',send,true,required)
 assert.equal(calls,1)
 assert.deepEqual(body.sequence,ids)
 assert(verifyResponse(result,ids,required,true))
 if(result.source==='mock'){
  assert.equal(required,true)
  assert.equal(result.action,'clarify')
  assert.equal(result.prepareSpeech,false)
  for(const candidate of [result,...result.alternatives]){
   assert.deepEqual(candidate.signIds,ids)
   assert.deepEqual(candidate.groupEvidence.flat(),ids.map((_,i)=>'e'+(i+1)))
   assert(approvedReading(ids,true,candidate.sentences))
   assert(!approvedReading(ids,false,candidate.sentences))
  }
 }
 return {result,body}
}
const drink=['Excuse me, could I have some water?','معاف کیجیے، کیا مجھے کچھ پانی مل سکتا ہے؟']
const assistance=['Excuse me, could you please help me?','معاف کیجیے، کیا آپ میری مدد کر سکتے ہیں؟']
for(const [target,pair] of [
 ['water',drink],['help',assistance],
 ['umbrella',['Pardon me. May I have an umbrella, please?','معاف کیجیے گا، کیا مجھے ایک چھتری مل سکتی ہے؟']],
 ['mobile_phone',['Excuse me, could you give me a mobile phone?','معاف کیجئے، کیا آپ مجھے موبائل فون دے سکتے ہیں؟']]
])test('a polite request for '+target+' preserves evidence in either order',async()=>{
 for(const ids of [[target,'excuseme'],['excuseme',target]]){
  const {result:r,body}=await simulate(ids,pair)
  assert.equal(r.source,'mock',String(r.reasons))
  assert(body.hints.some(([,hint])=>hint.includes('polite request')))
  const attention='e'+(ids.indexOf('excuseme')+1)
  assert.deepEqual(r.scope.explicit,[attention])
  assert.deepEqual(r.scope.proposed,['e'+(ids.indexOf(target)+1)])
  assert(!verifyResponse({...r,prepareSpeech:true},ids,true,true))
  assert(!verifyResponse({...r,scope:{...r.scope,proposed:[attention]}},ids,true,true))
 }
})
test('natural courtesies, pronouns and first-person questions remain bilingual',async()=>{
 const a=['Excuse me, can you help me, please?','معاف کیجیے، کیا آپ براہ کرم میری مدد کر سکتی ہیں؟']
 const b=['Excuse me, would you please give me some water?','معاف کیجیے، کیا آپ مجھے تھوڑا سا پانی دے سکتے ہیں؟']
 for(const [ids,pair] of [
  [['excuseme','help'],a],[['water','excuseme'],b],
  [['hello','water','excuseme','thankyou'],['Hello! '+drink[0]+' Thanks.','ہیلو! '+drink[1]+' شکریہ۔']],
  [['excuseme','help'],['Excuse me, please help me.','معاف کریں، میری مدد کریں۔']],
  [['excuseme','water'],['Excuse me. I need some water.','معاف کیجیے، مجھے پانی چاہیے۔']]
 ])assert.equal((await simulate(ids,pair)).result.source,'mock',ids.join(' '))
})
test('assistance is scoped to the signed topic and distinguishes seeking a professional from asking them for help',async()=>{
 const find=['Could you help me find a doctor?','کیا آپ ڈاکٹر ڈھونڈنے میں میری مدد کر سکتے ہیں؟']
 const help=['Can a doctor help me?','کیا کوئی ڈاکٹر میری مدد کر سکتا ہے؟']
 for(const ids of [['doctor','help'],['help','doctor']]){
  const {result:r}=await simulate(ids,find,help,['I need a doctor’s help.','مجھے ڈاکٹر کی مدد چاہیے۔'])
  assert.equal(r.source,'mock')
  assert.equal(r.alternatives.length,1)
  assert.deepEqual(r.reasons,['duplicate'])
  assert.equal((await simulate(ids,[find[0],help[1]])).result.source,'local')
 }
 for(const ids of [['hungry','help'],['help','hungry']]){
  const {result:r}=await simulate(ids,["I'm hungry and need help.",'مجھے بھوک لگی ہے اور مدد چاہیے۔'])
  assert.equal(r.source,'mock')
  assert(r.review.assistance)
 }
})
test('reject invented facts, altered ownership, wrong recipients, concealed negation and mismatched objects',async()=>{
 for(const [ids,pair] of [
  [['water'],['Could I have some water?','کیا مجھے کچھ پانی مل سکتا ہے؟']],
  [['water','excuseme'],['Excuse me, I have water.','معاف کیجیے، میرے پاس پانی ہے۔']],
  [['water','excuseme'],['Excuse me, could I have some water for my child?',drink[1]]],
  [['water','excuseme'],['Excuse me, could we have some water?',drink[1]]],
  [['water','excuseme'],[drink[0],'معاف کیجیے، کیا مجھے چھتری مل سکتی ہے؟']],
  [['water','excuseme'],[drink[0],'معاف کیجیے، مجھے پانی چاہیے۔']],
  [['water','excuseme'],[drink[0],'معاف کیجیے، کیا ہمیں پانی مل سکتا ہے؟']],
  [['excuseme','help'],['Excuse me, can I help you?',assistance[1]]],
  [['excuseme','help'],['Excuse me, please help me immediately.',assistance[1]]],
  [['excuseme','help'],['Can you help me?',assistance[1]]],
  [['excuseme','help'],[assistance[0],'معاف کیجیے، کیا آپ میری مدد نہیں کر سکتے ہیں؟']],
  [['doctor','help'],['My doctor is here.','میرے ڈاکٹر یہاں ہیں۔']],
  [['doctor','help'],['I need a doctor.','مجھے ڈاکٹر چاہیے۔']],
  [['excuseme','water','umbrella'],drink],[['excuseme','water','water'],drink],
  [['we','water','excuseme'],drink],[['donttouch','water','excuseme'],drink],
  [['mine','water','excuseme'],drink],[['excuseme','water','thankyou'],drink]
 ])assert.equal((await simulate(ids,pair)).result.source,'local',ids.join(' '))
})
