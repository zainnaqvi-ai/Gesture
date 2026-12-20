import {findSign,needsClarification,retrieve,forkAt} from '../../src/lexicon.mjs'
import {limit} from '../../src/grammar.mjs'
import {readings,evidence,describe,checkedChoices,recognized} from '../../src/readings.mjs'
import {singleFlight,failure,headers,validKey,allowed,exact,readJSON,boundedBytes,metrics} from '../providers.mjs'
export {retrieve}
const once=singleFlight(3,'busy')
const string={type:'string'}
const array=items=>({type:'array',items})
const object=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false})
const schema=object({candidates:array(object({en:string,ur:string}))})
const instruction=`Speak as the signer. Never answer them. Interpret the whole PSL sequence as a conversation turn, not a list. Choose the most plausible speech acts: greetings, statements, requests or questions. Group related needs and states, reordering naturally. Use pronouns, articles, connectors and polite wording. Write concise conversational English and natural Pakistani Urdu with equivalent subjects, polarity, objects and intentions.
Use the signed concepts and one-based hints. Proposals are inferences for signer confirmation, not facts. Keep every meaning, distinct greetings and deliberate repetitions in the first version. With a request cue you may suggest a polite question even without a need sign. Put signed attention first. A bare noun establishes no relationship. Omit review-only items for clarification. Never add ownership, entities, facts, quantities, purposes, commitments, urgency or feelings.
Return one strong interpretation. Offer up to three only for distinct supported meanings or an optional shorter greeting. No paraphrases or commentary.`
const repair=' Correct both languages once. Preserve every supported meaning. Validation: '

// Retrieve each lexical sense once. Occurrences stay in capture order even
// when the corresponding words move, merge or stay in the review strip.
function contextFor(ids,plans,tone){
 const meanings=Object.fromEntries([...new Set(ids)].map(id=>{
  const sign=findSign(id)
  return [id,[sign.name,sign.ur,sign.meaning.split('. ')[0]]]
 }))
 const primary=describe(plans[0])
 const hints=[]
 let offset=0
 for(const [i,group] of plans[0].entries()){
  const positions=group.ids.map(()=>++offset)
  const act=primary.acts[i]
  if(act==='review only')hints.push([positions,'review only'])
  else if(group.frame){
   const {attention,assisted,target,professional}=group.frame
   const aim=assisted?(professional?'ask for help finding the professional or ask for their assistance':'ask for help finding or getting the item'):
    target==='help'?'ask the listener for help':professional?'ask to see the professional':'ask to receive the item'
   hints.push([positions,'propose one polite request question: '+(attention?'get attention first, then ':'')+aim])
  }
  else if(group.assistance)hints.push([positions,'propose first-person hunger and asking for help together'])
  else if(group.joined){
   const subject=group.joined.some(c=>c.intent)?'propose first-person':'preserve explicit subject'
   hints.push([positions,subject+' across both predicates, state each naturally'])
  }
  else if(group.intent)hints.push([positions,group.ids.includes('bring')?'propose bring request':group.ids.includes('need')?'propose personal need':'propose first-person state'])
  else if(group.ids.length>1||group.kind)hints.push([positions,act])
 }
 const fork=forkAt(ids)
 if(fork>=0){
  hints.length=0
  for(const plan of plans){
   let n=0
   for(const group of plan){
    if(group.intent)hints.push([group.ids.map((_,i)=>n+i+1),'possible personal need, choose one binding per version and leave unrelated items for review'])
    n+=group.ids.length
   }
  }
 }
 if(plans.some(p=>p.some(g=>g.merged)))hints.push('Optional alternative may say a repeated greeting once.')
 return {tone,sequence:ids,meanings,hints}
}
function parse(body,proof,plans,trusted){
 const finish=body?.choices?.[0]?.finish_reason
 if(finish==='length')return {problem:'truncated'}
 if((trusted||finish!==undefined)&&finish!=='stop')return {problem:'malformed'}
 const text=body?.choices?.[0]?.message?.content
 if(typeof text!=='string'||!text.length||text.length>24000)return {problem:'malformed'}
 let obj
 try{obj=JSON.parse(text)}catch{return {problem:'malformed'}}
 return checkedChoices(exact(obj,['candidates'])?obj.candidates:null,proof,plans)
}
async function run(ids,personal,tone,key,transport,includeParts,clarify,monitor){
 const useIntent=personal||clarify
 const plans=readings(ids,useIntent)
 const contextual=plans.some(plan=>plan.some(c=>c.kind))
 const required=clarify||forkAt(ids)>=0||contextual&&plans.some(plan=>plan.some(c=>c.merged||c.assistance||c.items||c.intent))
 const proof=evidence(ids,required)
 const trusted=transport===undefined
 function message(result){
  const generated=!!result.values?.length
  const source=generated?(trusted?'groq':'mock'):'local'
  const choices=generated?result.values.map(v=>({...v,source})):[recognized(ids,required)]
  const [main,...alternatives]=choices
  if(!includeParts)return {en:main.en,ur:main.ur,source}
  return {...main,alternatives,action:required?'clarify':'compose',prepareSpeech:generated&&!required,
   state:generated?(required?'clarification':'valid'):result.problem==='grounding'?'validation':'provider',
   ...(result.problem?{problem:result.problem}:{}),...(result.retry?{retry:result.retry}:{}),
   ...(result.reasons?.length?{reasons:result.reasons}:{})}
 }
 if(!validKey(key))return message({problem:'configuration'})
 async function generate(){
  const interpret=plans[0].some(group=>group.assistance||group.frame)
  const offered=interpret?plans.filter(plan=>plan.some(group=>group.assistance||group.frame)):plans
  const input=contextFor(ids,offered,tone)
  const signal=AbortSignal.timeout(11000)
  const reasons=[]
  // A single bounded correction is allowed only after validation failure.
  const cap=ids.length>12?5120:4096
  let remaining=trusted?0:Infinity
  for(let attempt=0;attempt<(interpret||monitor?.repair===false?1:2);attempt++){
   if(signal.aborted)return {problem:'timeout',reasons}
   if(monitor&&!monitor.reserve(attempt))return {problem:'budget',reasons}
   const init={method:'POST',headers:{Authorization:'Bearer '+key.trim(),'Content-Type':'application/json'},redirect:'error',signal,
    body:JSON.stringify({model:'openai/gpt-oss-120b',reasoning_effort:'medium',max_completion_tokens:cap,temperature:0.1,
     messages:[{role:'system',content:instruction+(attempt?repair+reasons.join(', '):'')},{role:'user',content:JSON.stringify(input)}],
     response_format:{type:'json_schema',json_schema:{name:'bilingual',strict:true,schema}}
    })}
   const start=performance.now()
   let response,bytes,body
   try{
    response=await (transport??fetch)('https://api.groq.com/openai/v1/chat/completions',init)
    if(!response.ok){
     const issue=await failure(response,true)
     return {...issue,reasons}
    }
    const quota=response.headers.get('x-ratelimit-remaining-tokens')
    if(quota!==null)remaining=Number(quota)
    if(trusted&&!(Number(response.headers.get('x-ratelimit-remaining-requests'))>0))remaining=0
    bytes=await boundedBytes(response,65536)
    body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))
   }catch(e){
    const problem=signal.aborted||e?.name==='TimeoutError'||e?.name==='AbortError'?'timeout':
     e instanceof SyntaxError||e instanceof RangeError||bytes?'malformed':'network'
    return {problem,reasons}
   }finally{
    if(response)monitor?.record(metrics('groq',start,init,response,bytes?.length??(Number(response.headers.get('content-length'))||undefined),body?.usage))
   }
   const result=parse(body,proof,offered,trusted)
   if(result.problem)return {problem:result.problem,reasons}
   reasons.push(...result.reasons)
   if(result.values.length)return {values:result.values,reasons}
   if(!(remaining>=cap+(body.usage?.prompt_tokens??0)+64))break
  }
  return {problem:'grounding',reasons}
 }
 const result=trusted?await once(JSON.stringify([ids,personal,tone,clarify]),generate):await generate()
 return message(result)
}
// An injected transport is always a simulation, even if it produces valid content.
export function compose(ids,personal,tone,key,send=()=>Promise.reject(),includeParts=false,clarify=false){
 return run(ids,personal,tone,key,send,includeParts,clarify)
}
export function production(data,key,monitor){
 const {ids,personal=false,tone='plain'}=data
 const ambiguous=needsClarification(ids)
 return run(ids,personal&&ambiguous,tone,key,undefined,true,ambiguous,monitor)
}
export default async function handler(req){
 const responseHeaders=retry=>({...headers(retry),'X-Gesture-Version':'1.0.3'})
 const reject=status=>new Response(null,{status,headers:responseHeaders()})
 if(req.method!=='POST')return reject(405)
 if(!allowed(req))return reject(400)
 let data
 try{data=await readJSON(req,1024)}catch(e){return reject(e instanceof RangeError?413:400)}
 if(!exact(data,['ids'],['personal','tone']))return reject(400)
 const {ids,personal=false,tone='plain'}=data
 if(!Array.isArray(ids)||!ids.length||ids.length>limit||ids.some(i=>typeof i!=='string'||!findSign(i))||
    typeof personal!=='boolean'||!['plain','formal'].includes(tone))return reject(400)
 // No repair for coordinated predicates. Record only bounded operational metadata.
 const attempts=[]
 const monitor={
  repair:!readings(ids,needsClarification(ids)).some(plan=>plan.some(c=>c.joined)),
  reserve:attempt=>attempt===0||attempt===1&&monitor.repair,
  record:({status,ms,tokens})=>attempts.push({status,ms,tokens})
 }
 const result=await production(data,process.env.GROQ_API_KEY,monitor)
 console.info(JSON.stringify({event:'composition',state:result.state,problem:result.problem,attempts,reasons:result.reasons}))
 return Response.json(result,{headers:responseHeaders(result.retry)})
}
export const config={path:'/api/compose',rateLimit:{windowLimit:12,windowSize:60,aggregateBy:['ip']}}
