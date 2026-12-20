import {findSign,render} from '../../src/lexicon.mjs'
import {approvedReading} from '../../src/readings.mjs'
import {limit} from '../../src/grammar.mjs'
import {singleFlight,failure,headers,validKey,allowed,exact,readJSON,boundedBytes,metrics} from '../providers.mjs'
const sarah='EXAVITQu4vr4xnSDxMaL'
const once=singleFlight(2)
const reject=(status,problem='invalid',retry)=>Response.json({problem},{status,headers:headers(retry)})
export async function serveSpeech(req,env,send,record){
 const key=env.ELEVENLABS_API_KEY?.trim()
 const enabled=!!validKey(key)
 if(req.method==='GET')return Response.json({enabled},{headers:headers()})
 if(req.method!=='POST')return reject(405)
 if(!allowed(req))return reject(415)
 let data
 try{data=await readJSON(req,5000)}catch(e){return reject(e instanceof RangeError?413:400)}
 if(!exact(data,['voice','language','ids','sentences','personal','approved']))return reject(400)
 const {voice,language,ids,sentences,personal,approved}=data
 if(approved!==true||typeof personal!=='boolean'||voice!=='sarah'||language!=='ur'||
  !Array.isArray(ids)||!ids.length||ids.length>limit||ids.some(id=>typeof id!=='string'||!findSign(id))||
  !approvedReading(ids,personal,sentences))return reject(400)
 if(!enabled)return reject(503,'credentials')
 const words=render(sentences,'speech').ur
 if(words.length>260)return reject(413,'length')
 async function generate(){
  const init={method:'POST',signal:AbortSignal.timeout(14000),redirect:'error',
   headers:{'xi-api-key':key,'Content-Type':'application/json',Accept:'audio/mpeg'},
   body:JSON.stringify({text:words,model_id:'eleven_v3',language_code:'ur'})}
  const start=performance.now()
  const response=await (send??fetch)('https://api.elevenlabs.io/v1/text-to-speech/'+sarah+'?output_format=mp3_44100_128',init)
  if(!response.ok){
   record?.(metrics('speech',start,init,response,Number(response.headers.get('content-length'))||undefined))
   return failure(response)
  }
  if(!response.headers.get('content-type')?.startsWith('audio/mpeg'))return {problem:'offline'}
  const bytes=await boundedBytes(response,4000000)
  record?.(metrics('speech',start,init,response,bytes.length))
  if(bytes.length<512||!(bytes[0]===255&&(bytes[1]&224)===224||bytes[0]===73&&bytes[1]===68&&bytes[2]===51))return {problem:'offline'}
  return {bytes}
 }
 try{
  const result=send?await generate():await once(words,generate)
  if(result.problem)return reject(result.problem==='rate'?429:503,result.problem,result.retry)
  return new Response(result.bytes,{headers:{...headers(),'Content-Type':'audio/mpeg'}})
 }catch{return reject(503,'offline')}
}
export default req=>serveSpeech(req,process.env)
export const config={path:'/api/speech',rateLimit:{windowLimit:5,windowSize:60,aggregateBy:['ip']}}
