import {test} from 'node:test'
import assert from 'node:assert/strict'
import {serveSpeech} from '../netlify/functions/speech.mjs'
import {singleFlight} from '../netlify/providers.mjs'
const env={ELEVENLABS_API_KEY:'test-key'}
const demo={language:'ur',voice:'sarah',ids:['water','need'],personal:true,approved:true,sentences:[['I need water.','مجھے پانی کی ضرورت ہے۔']]}
const post=data=>new Request('https://example.test/api/speech',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...demo,...data})})
test('no speech on capability check, missing key, unapproved, mismatched or invalid input',async()=>{
 const req=new Request('https://example.test/api/speech')
 assert.deepEqual(await (await serveSpeech(req,env)).json(),{enabled:true})
 assert.deepEqual(await (await serveSpeech(req,{})).json(),{enabled:false})
 assert.equal((await serveSpeech(post({}),{})).status,503)
 let calls=0
 for(const data of [{language:'en'},{voice:'brian'},{voice:'saira'},{text:'arbitrary'},{approved:false},{personal:false},{voice:'__proto__'},{voice:'invalid'},{ids:['no']},{ids:Array(21).fill('water')},{sentences:[['I need water.','مجھے مدد کی ضرورت ہے۔']]}]){
  assert.equal((await serveSpeech(post(data),env,()=>{calls++})).status,400)
 }
 assert.equal(calls,0)
})
test('ElevenLabs only receives validated Urdu and no raw prompt',async()=>{
 for(const voice of ['sarah']){
  const r=await serveSpeech(post({voice}),env,async(url,init)=>{
   assert(url.startsWith('https://api.elevenlabs.io/v1/text-to-speech/EXAVITQu4vr4xnSDxMaL?'))
   assert.equal(init.headers['xi-api-key'],env.ELEVENLABS_API_KEY)
   assert.deepEqual(JSON.parse(init.body),{text:demo.sentences[0][1],language_code:'ur',model_id:'eleven_v3'})
   const bytes=new Uint8Array(900);bytes.set([255,251])
   return new Response(bytes,{headers:{'Content-Type':'audio/mpeg'}})
  })
  assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'private, no-store')
 }
})
test('reject provider problems and invalid audio safely',async()=>{
 for(const [send,problem] of [[async()=>new Response('private',{status:401}),'credentials'],[async()=>Response.json({detail:{status:'quota_exceeded'}},{status:401}),'quota'],[async()=>new Response('',{status:402}),'plan'],[async()=>new Response('',{status:429}),'rate'],[async()=>{throw Error('timeout')},'offline'],[async()=>new Response('private',{headers:{'Content-Type':'audio/mpeg'}}),'offline']]){
  const r=await serveSpeech(post({}),env,send)
  assert.deepEqual(await r.json(),{problem})
 }
})
test('single flight and bounded concurrency without cross-user completed response caching',async()=>{
 const once=singleFlight(1)
 let count=0,resolve
 const work=async()=>{count++;return new Promise(r=>{resolve=r})}
 const a=once('a',work),b=once('a',work)
 assert.equal((await once('b',work)).problem,'rate')
 assert.equal(count,1)
 resolve({n:1})
 assert.deepEqual(await a,await b)
 await once('a',async()=>({n:++count}))
 assert.equal(count,2)
 await once('b',async()=>({problem:'rate',retry:100}))
 assert.equal((await once('c',work)).problem,'rate')
 assert.equal(count,2)
})
test('reject oversized and cross-site speech without synthesis',async()=>{
 for(const req of [post({ids:['پ'.repeat(2800)]}),post({sentences:[['Water','پانی']]}),post({})]){
  if((await req.clone().text())===JSON.stringify(demo))req.headers.set('sec-fetch-site','cross-site')
  assert([400,413,415].includes((await serveSpeech(req,env,()=>{throw Error()})).status))
 }
})
