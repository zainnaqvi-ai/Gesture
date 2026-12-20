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
const instruction=`Speak as the signer, never reply to them. Interpret the whole PSL sequence. Compose what they might say in concise conversational English and natural Pakistani Urdu. Both texts must convey the same speech acts, subjects and polarity. Combine related thoughts, reorder naturally and use polite questions for requests when appropriate. Preserve distinct greetings and repetitions in the first version. Never invent facts, ownership, relationships, urgency or emotions.
Hints use one-based positions. Proposals require signer confirmation. A lone noun establishes no relationship. With a request hint, infer a polite question on the signer's behalf even without an explicit need. Put signed attention first regardless of input order. Preserve the object without adding quantities, containers or purposes. Leave review-only items to the app for clarification. Coordinate compatible states naturally.
Examples of intent, only when supported:
excuseme + tissue → Excuse me, could I have a tissue? / معاف کیجیے، کیا مجھے ٹشو پیپر مل سکتا ہے؟
we + hungry + we + need + water → We're hungry and need water. / ہمیں بھوک لگی ہے اور پانی چاہیے۔
Return one strong version. Add alternatives only for a different supported meaning or a genuinely optional shorter greeting, up to three. No paraphrase variants or explanations.`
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
  else if(group.joined)hints.push([positions,'coordinate shared subject'])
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
 if(!validKey(key))return message({problem:'credentials'})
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
 const reject=status=>new Response(null,{status,headers:headers()})
 if(req.method!=='POST')return reject(405)
 if(!allowed(req))return reject(400)
 let data
 try{data=await readJSON(req,1024)}catch(e){return reject(e instanceof RangeError?413:400)}
 if(!exact(data,['ids'],['personal','tone']))return reject(400)
 const {ids,personal=false,tone='plain'}=data
 if(!Array.isArray(ids)||!ids.length||ids.length>limit||ids.some(i=>typeof i!=='string'||!findSign(i))||
    typeof personal!=='boolean'||!['plain','formal'].includes(tone))return reject(400)
 const result=await production(data,process.env.GROQ_API_KEY)
 return Response.json(result,{headers:headers(result.retry)})
}
export const config={path:'/api/compose',rateLimit:{windowLimit:12,windowSize:60,aggregateBy:['ip']}}
