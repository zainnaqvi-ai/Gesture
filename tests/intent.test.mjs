import test from 'node:test'
import assert from 'node:assert/strict'
import {compose} from '../netlify/functions/compose.mjs'
import {approvedReading,verifyResponse} from '../src/readings.mjs'
import {needsClarification} from '../src/lexicon.mjs'

async function proposal(ids,en,ur){
 const required=needsClarification(ids)
 let calls=0,input
 const send=async(_,init)=>{
  calls++
  input=JSON.parse(JSON.parse(init.body).messages[1].content)
  const candidate={en,ur}
  return Response.json({choices:[{message:{content:JSON.stringify({candidates:[candidate]})}}]})
 }
 const reply=await compose(ids,false,'plain','mock',send,true,required)
 assert.equal(calls,1)
 assert(verifyResponse(reply,ids,required,true))
 assert.equal(reply.prepareSpeech,false)
 if(reply.source==='mock'){
  assert.equal(reply.action,'clarify')
  assert(reply.review.assistance)
  assert(approvedReading(ids,required,reply.sentences))
  assert.deepEqual(reply.groupEvidence.flat(),ids.map((_,i)=>'e'+(i+1)))
 }else assert.equal(reply.problem,'grounding')
 return {reply,input}
}

test('the main thought may precede intact loose topics without attaching them to a request',async()=>{
 const ids=['hello','goodmorning','water','bicycle','water','excuseme','help','hungry','thankyou']
 const en="Hello! Good morning. Excuse me, I’m hungry. I need help. Water, a bicycle and water. Thank you."
 const ur='ہیلو! صبح بخیر۔ معاف کیجیے، مجھے بھوک لگی ہے اور مدد چاہیے۔ پانی، سائیکل اور پانی۔ شکریہ۔'
 const {reply,input}=await proposal(ids,en,ur)
 assert.equal(reply.source,'mock',JSON.stringify(reply.reasons))
 assert(reply.review.list)
 assert.equal(reply.en,en)
 assert.equal(reply.ur,ur)
 assert(input.hints.some(([,act])=>act.includes('asking for help')))
 assert.equal(input.sequence[2],input.sequence[4])
 assert.deepEqual(input.meanings.water.slice(0,2),['Water','پانی'])
 for(const bad of [en.replace('Water,','I need water,'),en.replace(' and water',''),en.replace('I need help','My friend needs help')]){
  assert.equal((await proposal(ids,bad,ur)).reply.source,'local')
 }
})
test('predicate order and sentence boundaries can vary independently in each language',async()=>{
 for(const [en,ur] of [
  ['I could use some help and I feel hungry.','مجھے بھوک لگی ہے۔ مجھے مدد چاہیے۔'],
  ['I need assistance. I am hungry.','مجھے مدد کی ضرورت ہے اور بھوک لگی ہے۔'],
  ['I feel hungry, and need help.','مجھے بھوک لگ رہی ہے اور مدد چاہیے۔']
 ])assert.equal((await proposal(['hungry','help'],en,ur)).reply.source,'mock',en)
})
test('punctuation cannot turn bare labels, invented intent or contradictory subjects into valid clauses',async()=>{
 const en='I am hungry. I need help.',ur='مجھے بھوک لگی ہے۔ مجھے مدد چاہیے۔'
 for(const pair of [
  ['Help, hungry.','مدد، بھوک۔'],['I am hungry. Need help.',ur],
  ['I am hungry. I urgently need help.',ur],['I am hungry. I need water.',ur],
  ['I am not hungry. I need help.',ur],[en,'مجھے بھوک لگی ہے۔ ہمیں مدد چاہیے۔'],
  [en,'مجھے بھوک لگی ہے۔'],[en,en]
 ])assert.equal((await proposal(['help','hungry'],...pair)).reply.source,'local')
})
