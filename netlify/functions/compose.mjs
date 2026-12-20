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
const instruction=`Write fluent English and Urdu for the signer. Use the retrieved meanings and ordered clause groups as evidence. Forms illustrate meaning. Choose natural grammar, conjunctions, word order, articles and punctuation in each language independently. Preserve the subject, polarity, objects, repetitions and specific greetings. Never invent intentions, facts, urgency, emotions, relationships or extra requests. Keep unrelated fragments separate. Keep an implicit first person or command only in a reading where proposed for confirmation. A greeting can introduce a clause with a comma. Use sentence breaks for independent groups. Return one strongest candidate unless competing attachments are flagged, then give up to three genuinely different supported readings. Never offer mere style variants. For each candidate copy its groups unchanged and copy signIds, evidenceIds and clarification exactly from proof. No explanations.`
const repair=' Recompose only the first reading using its exact groups and proof. Use conservative vocabulary from context, one sentence for each group. Check both languages for every meaning before replying. Prior checks failed on: '
function parse(body,proof,plans){
 const text=body?.choices?.[0]?.message?.content
 if(typeof text!=='string'||!text.length||text.length>24000)return {problem:'malformed'}
 let obj
 try{obj=JSON.parse(text)}catch{return {problem:'malformed'}}
 return checkedChoices(exact(obj,['candidates'])?obj.candidates:null,proof,plans)
}
async function run(ids,personal,tone,key,transport,includeParts,clarify,monitor){
 const required=clarify||forkAt(ids)>=0
 const useIntent=personal||clarify
 const plans=readings(ids,useIntent)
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
  const input={tone,intent:required?'unresolved':personal?'confirmed':'literal',proof,
   competingAttachments:forkAt(ids)>=0,context:retrieve(ids,useIntent).map(c=>({ids:c.ids,forms:c.forms,definitions:c.ids.map(id=>findSign(id).meaning),sources:c.sources})),
   readings:plans.map(plan=>{
    const info=describe(plan)
    info.forms=info.forms.map(pair=>pair.map((s,i)=>/[.!۔]$/.test(s)?s:s+(i?'۔':'.')))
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
