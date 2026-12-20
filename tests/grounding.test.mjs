import test from 'node:test'
import assert from 'node:assert/strict'
import {compose} from '../netlify/functions/compose.mjs'
import {needsClarification} from '../src/lexicon.mjs'
import {approvedReading,verifyResponse} from '../src/readings.mjs'
import {limit} from '../src/grammar.mjs'

const ids=['hello','hello','bicycle','water','bicycle','excuseme','hungry','help','thankyou']
const en="Hello! Hello! Excuse me, I need help. I'm hungry. Thanks."
const ur='ہیلو! ہیلو! معاف کیجیے، مجھے بھوک لگی ہے اور مدد چاہیے۔ شکریہ۔'
async function run(sequence,examples,finish='stop'){
 let calls=0,request,input
 const send=async(_,init)=>{
  calls++
  request=JSON.parse(init.body)
  input=JSON.parse(request.messages[1].content)
  const candidates=examples.map(([en,ur,index=0,extra])=>({en,ur,...extra}))
  return Response.json({choices:[{finish_reason:finish,message:{content:JSON.stringify({candidates})}}]})
 }
 const required=needsClarification(sequence)
 const r=await compose(sequence,false,'plain','mock',send,true,required)
 assert.equal(calls,1)
 assert.equal(request.model,'openai/gpt-oss-120b')
 assert.equal(request.reasoning_effort,'medium')
 assert.equal(request.response_format.json_schema.strict,true)
 assert(request.max_completion_tokens>=4096)
 assert(verifyResponse(r,sequence,required,true))
 return {r,input}
}
test('inferred predicates and held nouns require confirmation and an independently verified projection',async()=>{
 const {r,input}=await run(ids,[[en,ur],[en.replace('Hello!','Hello.'),ur.replace('!','۔')],[en.slice(7),ur.slice(6),1]])
 assert.equal(r.source,'mock')
 assert.equal(r.prepareSpeech,false)
 assert.equal(r.alternatives.length,1)
 assert.deepEqual(r.reasons,['duplicate'])
 assert(r.alternatives[0].review.merged)
 assert.deepEqual(r.scope,{explicit:['e1','e2','e6','e9'],proposed:['e7','e8'],unresolved:['e3','e4','e5']})
 assert.deepEqual(input.hints.find(([,act])=>act==='review only')[0],[3,4,5])
 assert.deepEqual(r.spokenIds,['hello','hello','excuseme','hungry','help','thankyou'])
 assert(approvedReading(r.spokenIds,true,r.sentences))
 assert(!approvedReading(ids,true,r.sentences))
 assert(!verifyResponse({...r,spokenIds:ids},ids,true,true))
 assert(!verifyResponse({...r,scope:{...r.scope,unresolved:[]}},ids,true,true))
})
test('held items do not license possession, relationships, negation, conflicting translations or partial coverage',async()=>{
 for(const bad of [
  [en.replace('Excuse me','I have a bicycle. Excuse me'),ur],
  [en,ur.replace('معاف','میرے پاس پانی ہے۔ معاف')],
  [en.replace('I need','My friend needs'),ur],
  [en.replace("I'm hungry","I'm not hungry"),ur],
  [en,ur.replace('مجھے','آپ کو')],[en,ur.replace('شکریہ۔','')],
  [en,ur,0,{evidenceIds:['e1','e2','e6','e7','e8','e9']}],
  [en,ur,0,{scope:{explicit:[],proposed:[],unresolved:[]}}]
 ]){
  const {r}=await run(ids,[bad])
  assert.equal(r.problem,'grounding')
  assert.equal(r.source,'local')
 }
})
test('a non-terminal or limited provider completion cannot pass even with valid structured text',async()=>{
 for(const reason of ['length','content_filter','tool_calls',null]){
  const {r}=await run(['hello'],[['Hello!','ہیلو!']],reason)
  assert.equal(r.source,'local')
  assert.equal(r.problem,reason==='length'?'truncated':'malformed')
 }
})
test('the full capacity preserves repeated unassigned objects for review without assigning a relationship',async()=>{
 const sequence=[...Array(limit-2).fill('doctor'),'help','hungry']
 const {r}=await run(sequence,[['I am hungry and need help.','مجھے بھوک لگی ہے اور مدد چاہیے۔']])
 assert.equal(r.source,'mock')
 assert.equal(r.scope.unresolved.length,limit-2)
 assert.equal(r.groupEvidence.flat().length,limit)
 assert.deepEqual(r.spokenIds,['help','hungry'])
})
