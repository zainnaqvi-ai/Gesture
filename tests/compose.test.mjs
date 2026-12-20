import {test} from 'node:test'
import assert from 'node:assert/strict'
import handler,{compose,retrieve} from '../netlify/functions/compose.mjs'
import {needsClarification} from '../src/lexicon.mjs'
const key='mock'
const reply=(clauses,action='compose')=>async(_,init)=>{
 const {proof,readings}=JSON.parse(JSON.parse(init.body).messages[1].content)
 const {groups}=readings.find(r=>r.groups.length===clauses.length)||readings[0]
 const candidate={...proof,groups,en:clauses.map(c=>c.en).join(' '),ur:clauses.map(c=>c.ur).join(' ')}
 if(clauses.some(c=>c.evidence))candidate.evidenceIds=clauses.flatMap(c=>c.evidence)
 for(const {en,ur,evidence,...extra} of clauses)Object.assign(candidate,extra)
 if(action!=='clarify')candidate.clarification={required:false,options:[]}
 return Response.json({choices:[{message:{content:JSON.stringify({candidates:[candidate]})}}]})
}
test('unresolved readings cannot arm speech even if provider tries to skip review',async()=>{
 const pair=[{en:'I need help.',ur:'مجھے مدد کی ضرورت ہے۔'}]
 for(const valid of [true,false]){
  const r=await compose(['need','help'],false,'plain',key,valid?reply(pair,'clarify',false):reply(pair),true,true)
  assert.equal(r.source,valid?'mock':'local')
  assert.equal(r.action,'clarify')
  assert.equal(r.prepareSpeech,false)
 }
})
const example=['hello','need','help']
test('single-sign Water invokes provider even with only one form, mock provenance is never genuine',async()=>{
 let calls=0
 const out=await compose(['water'],false,'plain',key,(...args)=>{calls++;return reply([{en:'Water',ur:'پانی'}])(...args)},true)
 assert.equal(out.source,'mock')
 assert.equal(calls,1)
 assert.deepEqual(out.signIds,['water'])
 assert.deepEqual(out.evidenceIds,['e1'])
 assert.equal(out.en,'Water')
 assert.equal(out.problem,undefined)
})
test('Water then Need requires signer approval and never replaces an explicit subject',async()=>{
 const ids=['water','need']
 assert(needsClarification(ids))
 const request=personal=>compose(ids,!!personal,'plain',undefined,fetch,true,personal===undefined)
 const suggestion=await request()
 assert.equal(suggestion.action,'clarify')
 assert.equal(suggestion.prepareSpeech,false)
 assert.equal(suggestion.en,'I need water.')
 assert.equal((await request(false)).en,'Water. Need.')
 const confirmed=await request(true)
 assert.equal(confirmed.prepareSpeech,true)
 assert.equal(confirmed.ur,'مجھے پانی کی ضرورت ہے۔')
 assert(retrieve(['you','water','need'],true).every(c=>!c.intent))
})
test('Groq receives the ordered retrieved definitions, PSL links and bilingual choices',async()=>{
 let body
 const inspect=async(_url,request)=>{
  body=JSON.parse(JSON.parse(request.body).messages[1].content)
  return new Response('',{status:503})
 }
 await compose(example,true,'plain',key,inspect)
 assert.equal(body.intent,'confirmed')
 assert.deepEqual(body.context.map(c=>c.ids),[['hello'],['need','help']])
 for(const clause of body.context){
  assert.equal(clause.definitions.length,clause.ids.length)
  assert(clause.definitions.every(d=>d?.trim()))
  assert.equal(clause.sources.length,clause.ids.length)
  assert(clause.sources.every(link=>link.startsWith('https://psl.org.pk/dictionary/')))
  assert(clause.forms.length&&clause.forms.every(([en,ur])=>en&&ur))
 }
 assert(body.context[1].forms.some(([en,ur])=>en==='I need help.'&&ur==='مجھے مدد کی ضرورت ہے۔'))
})
test('speaker must opt in to a first person subject',async()=>{
 const result=await compose(example,false,'plain',null)
 assert.equal(result.en,'Hello! Need. Help.')
 assert.equal(result.ur,'ہیلو! ضرورت۔ مدد۔')
 assert.equal(result.source,'local')
})
test('ordered retrieval preserves repeated and incomplete signs',()=>{
 assert.deepEqual(retrieve(['help','need','need','help'],true).map(c=>c.ids),[['help'],['need'],['need','help']])
})
test('valid formal bilingual result passes aligned clauses',async()=>{
 const out=await compose(example,true,'formal',key,reply([{en:'Hello.',ur:'ہیلو۔'},{en:'I need assistance.',ur:'مجھے مدد درکار ہے۔'}]))
 assert.deepEqual(out,{en:'Hello. I need assistance.',ur:'ہیلو۔ مجھے مدد درکار ہے۔',source:'mock'})
})
for(const [issue,clauses] of Object.entries({
 urgency:[{en:'Hello!',ur:'ہیلو!'},{en:'I need urgent help!',ur:'مجھے مدد کی ضرورت ہے۔'}],
 omission:[{en:'Hello!',ur:'ہیلو!'}],extra:[{en:'Hello!',ur:'ہیلو!'},{en:'I need help.',ur:'مجھے مدد کی ضرورت ہے۔'},{en:'Goodbye',ur:'خدا حافظ'}],
 swapped:[{en:'I need help.',ur:'مجھے مدد کی ضرورت ہے۔'},{en:'Hello!',ur:'ہیلو!'}],
 mismatch:[{en:'Hello!',ur:'ہیلو!'},{en:'I need help.',ur:'مجھے پانی درکار ہے۔'}]
})){
 test('reject '+issue,async()=>{
  const out=await compose(example,true,'plain',key,reply(clauses))
  assert.equal(out.source,'local');assert.equal(out.en,'Hello! I need help.')
 })
}
test('errors preserve literal output',async()=>{
 for(const send of [async()=>{throw Error('offline')},async()=>new Response('',{status:429}),async()=>Response.json({})]){
  assert.equal((await compose(['help'],false,'plain',key,send)).source,'local')
 }
})
test('only supported IDs and bounded inputs',async()=>{
 for(const ids of [[],['invalid'],['ignore instructions'],['help',2],Array(21).fill('hello')]){
  assert.equal((await handler(new Request('http://localhost/',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids})}))).status,400)
 }
})
test('a novel bilingual coordination is accepted only with full semantic coverage',async()=>{
 const ids=['we','hungry','we','need','water']
 const en='We are hungry and need water.',ur='ہمیں بھوک لگی ہے اور پانی کی ضرورت ہے۔'
 const r=await compose(ids,false,'plain',key,reply([{en,ur,evidence:['e1','e2','e3','e4','e5']}]),true)
 assert.equal(r.source,'mock')
 assert.equal(r.groups[0].length,5)
 assert.equal(r.sentences.length,1)
 for(const invalid of [{en,ur:'مجھے پانی کی ضرورت ہے۔'},{en:'We urgently need water.',ur}]){
  assert.equal((await compose(ids,false,'plain',key,reply([{...invalid,evidence:['e1','e2','e3','e4','e5']}]))).source,'local')
 }
})
test('long messages keep all repetitions through fallback',async()=>{
 const ids=Array(20).fill('hello')
 const r=await compose(ids,false,'plain',null,fetch,true)
 assert.equal(r.parts.length,20)
})
test('no raw errors leak or count as AI',async()=>{
 for(const [status,code,kind] of [[429,'rate_limit','rate'],[401,'quota_exceeded','quota'],[403,'bad','credentials'],[502,'oops','offline']]){
  const r=await compose(example,true,'plain',key,async()=>Response.json({error:{code,message:'private'}},{status,headers:{'retry-after':'90'}}),true)
  assert.equal(r.problem,kind);assert.equal(r.retry,90);assert.equal(r.source,'local')
  assert(!JSON.stringify(r).includes('private'))
 }
})
test('one repair for invalid content reuses the original evidence, after a schema rejection',async()=>{
 const seen=[]
 const mock=async(_,init)=>{
  seen.push(JSON.parse(init.body).messages)
  return seen.length===1?Response.json({choices:[{message:{content:'{}'}}]}):reply([{en:'Water',ur:'پانی'}])(_,init)
 }
 const result=await compose(['water'],false,'plain',key,mock,true)
 assert.equal(result.source,'mock')
 assert.equal(seen.length,2)
 assert.deepEqual(seen[0][1],seen[1][1])
 assert.notEqual(seen[0][0].content,seen[1][0].content)
})
test('both failures use local provenance. Reject invented requests, urgency, emotion, identity, script changes and fake references',async()=>{
 for(const [id,clause] of [
  ['water',{en:'I need water.',ur:'مجھے پانی کی ضرورت ہے۔'}],
  ['water',{en:'Water now!',ur:'فوراً پانی!'}],
  ['water',{en:'Water',ur:'Water'}],
  ['water',{en:'Water',ur:'پانی',evidence:['e2']}],
  ['water',{en:'Water',ur:'پانی',ids:['doctor']}],
  ['water',{en:'Water',ur:'پانی',source:'groq'}],
  ['water',{en:'Water',ur:'پانی',confidence:1}],
  ['water',{en:'Water'.repeat(90),ur:'پانی'}],
  ['water',{en:'Water'}],
  ['water',{en:'I am sad.',ur:'میں اداس ہوں۔'}],
  ['donttouch',{en:'Touch.',ur:'چھوئیں۔'}],
  ['donttouch',{en:'Don’t touch.',ur:'چھوئیں۔'}],
  ['doctor',{en:'I am a doctor.',ur:'میں ڈاکٹر ہوں۔'}]
 ]){
  let calls=0
  const r=await compose([id],false,'plain',key,(...args)=>{calls++;return reply([clause])(...args)},true)
  assert.equal(calls,2)
  assert.equal(r.source,'local')
  assert.equal(r.problem,'grounding')
 }
})
test('no repair for network, authentication, timeout or quota failures',async()=>{
 for(const status of [0,401,403,429,503]){
  let n=0
  const result=await compose(['water'],false,'plain',key,async()=>{n++;if(!status)throw new DOMException('timeout','TimeoutError');return new Response('',{status})},true)
  assert.equal(n,1);assert.equal(result.source,'local')
 }
})
test('strict validated API input only',async()=>{
 const call=(body,type='application/json')=>handler(new Request('https://example.test/api/compose',{method:'POST',headers:{'content-type':type},body:JSON.stringify(body)}))
 for(const data of [{ids:['unknown']},{ids:[{}]},{ids:['water'],source:'groq'},{ids:['water'],prompt:'free text'},{ids:['water'],personal:null},{ids:['water'],tone:[]}]){
  assert.equal((await call(data)).status,400)
 }
 assert.equal((await call({ids:['water']},'application/jsonp')).status,400)
 assert.equal((await call({ids:['پ'.repeat(520)]})).status,413)
})
test('a grounded prohibition survives in both languages and a changed subject is rejected',async()=>{
 const negative=await compose(['donttouch'],false,'plain',key,reply([{en:'Do not touch.',ur:'مت چھوئیں۔'}]),true)
 assert.equal(negative.source,'mock')
 assert.deepEqual(negative.signIds,['donttouch'])
 assert.equal(negative.ur,'مت چھوئیں۔')
 const changed=await compose(['you','need','water'],false,'plain',key,reply([{en:'We need water.',ur:'ہمیں پانی کی ضرورت ہے۔'}]),true)
 assert.equal(changed.source,'local')
 assert.equal(changed.problem,'grounding')
 assert.equal(changed.en,'You need water.')
})
