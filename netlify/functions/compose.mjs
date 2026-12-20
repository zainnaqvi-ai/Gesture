import {findSign,needsClarification,retrieve,forkAt} from '../../src/lexicon.mjs'
import {limit} from '../../src/grammar.mjs'
import {readings,evidence,describe,checkedChoices,dictionary} from '../../src/readings.mjs'
import {singleFlight,failure,headers,validKey,allowed,exact,readJSON,boundedBytes,metrics} from '../providers.mjs'
export {retrieve}
const once=singleFlight(3,'busy')
const string={type:'string'}
const array=items=>({type:'array',items})
const object=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false})
const schema=object({candidates:array(object({
 en:string,ur:string,groups:array(array(string)),signIds:array(string),evidenceIds:array(string),
 clarification:object({required:{type:'boolean'},options:array(string)})
}))})
const instruction=`Interpret the whole PSL message in idiomatic English and Urdu. Groups map evidence, not word order. Use natural word order, articles and conjunctions in each language. Coordinate compatible meanings with and / اور. List loose objects without inventing a verb. Keep unrelated clauses separate. A greeting may introduce a clause with a comma. Preserve subject, negation, repetitions and distinct greetings. Only propose implicit personal intent or commands where licensed. Never invent facts, relationships, urgency or emotion. Give the best reading, plus distinct alternatives only when useful (max 3). Always offer a reading retaining every repetition before proposing one opening. Copy groups exactly from each chosen reading and signIds, evidenceIds and clarification from proof. No explanations.`
const repair=' Return the first reading only. Check all meanings in both languages. Keep lists and coordinated predicates together. Previous validation codes: '
function parse(body,proof,plans){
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
  const choices=generated?result.values.map(v=>({...v,source})):[dictionary(ids,useIntent,required)]
  const [main,...alternatives]=choices
  if(!includeParts)return {en:main.en,ur:main.ur,source}
  return {...main,alternatives,action:required?'clarify':'compose',prepareSpeech:!required,
   state:generated?(required?'clarification':'valid'):result.problem==='grounding'?'validation':'provider',
   ...(result.problem?{problem:result.problem}:{}),...(result.retry?{retry:result.retry}:{}),
   ...(result.reasons?.length?{reasons:result.reasons}:{})}
 }
 if(!validKey(key))return message({problem:'credentials'})
 async function generate(){
  const seen=new Map()
  const context=retrieve(ids,useIntent).map(c=>{
   const definitions=[],sources=[],forms=[]
   for(const id of c.ids){
    const ref=seen.get(id)
    if(ref){definitions.push(ref);sources.push(ref);continue}
    const sign=findSign(id)
    seen.set(id,proof.evidenceIds[ids.indexOf(id)])
    definitions.push(sign.meaning);sources.push(sign.url)
    if(contextual)forms.push([sign.name,sign.ur])
   }
   return {ids:c.ids,definitions,sources,forms:contextual?forms:c.forms}
  })
  const input={tone,intent:required?'unresolved':personal?'confirmed':'literal',proof,
   competingAttachments:forkAt(ids)>=0||contextual&&plans.length>1,context,
   readings:plans.map(plan=>{
    const info=describe(plan)
    info.forms=contextual?[]:info.forms.map(pair=>pair.map((s,i)=>/[.!۔]$/.test(s)?s:s+(i?'۔':'.')))
    return info
   })}
  const signal=AbortSignal.timeout(11000)
  const reasons=[]
  for(let attempt=0;attempt<2;attempt++){
   if(signal.aborted)return {problem:'timeout',reasons}
   if(monitor&&!monitor.reserve(attempt))return {problem:'budget',reasons}
   const init={method:'POST',headers:{Authorization:'Bearer '+key.trim(),'Content-Type':'application/json'},redirect:'error',signal,
    body:JSON.stringify({model:'openai/gpt-oss-20b',reasoning_effort:'low',max_completion_tokens:Math.min(4096,780+74*ids.length*(attempt?1:plans.length)),temperature:0.1,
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
    bytes=await boundedBytes(response,65536)
    body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))
   }catch(e){
    const problem=signal.aborted||e?.name==='TimeoutError'||e?.name==='AbortError'?'timeout':
     e instanceof SyntaxError||e instanceof RangeError||bytes?'malformed':'network'
    return {problem,reasons}
   }finally{
    if(response)monitor?.record(metrics('groq',start,init,response,bytes?.length??(Number(response.headers.get('content-length'))||undefined),body?.usage))
   }
   const result=parse(body,proof,plans)
   if(result.problem)return {problem:result.problem,reasons}
   reasons.push(...result.reasons)
   if(result.values.length)return {values:result.values,reasons}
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
 return run(ids,personal&&ambiguous,tone,key,undefined,true,ambiguous&&data.personal===undefined,monitor)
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
