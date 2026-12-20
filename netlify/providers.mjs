// Per warm instance only. Retain no completed text or audio between requests.
export function singleFlight(max=3,busy="rate"){
 const pending=new Map()
 let hold
 return async (id,run)=>{
  if(pending.has(id))return pending.get(id)
  if(hold?.until>Date.now())return {problem:hold.problem,retry:Math.ceil((hold.until-Date.now())/1000)}
  if(pending.size>=max)return {problem:busy,retry:5}
  const task=Promise.resolve().then(run).catch(()=>({problem:'offline'})).then(value=>{
   if(value.problem){
    const delay=value.retry||({quota:900,plan:300,rate:60,credentials:300,offline:8})[value.problem]
    const until=Date.now()+delay*1000
    if(delay&&(!hold||until>hold.until))hold={until,problem:value.problem}
   }
   return value
  }).finally(()=>pending.delete(id))
  pending.set(id,task)
  return task
 }
}
export function exact(obj,required,optional=[]){
 return !!obj&&typeof obj==='object'&&!Array.isArray(obj)&&required.every(k=>Object.hasOwn(obj,k))&&
  Object.keys(obj).every(k=>required.includes(k)||optional.includes(k))
}
export async function boundedBytes(message,max){
 if(Number(message.headers.get('content-length'))>max)throw RangeError()
 const reader=message.body?.getReader()
 if(!reader)return new Uint8Array()
 const chunks=[]
 let size=0
 try{
  for(;;){
   const {done,value}=await reader.read()
   if(done)break
   size+=value.byteLength
   if(size>max){await reader.cancel();throw RangeError()}
   chunks.push(value)
  }
 }finally{reader.releaseLock()}
 const out=new Uint8Array(size)
 let pos=0
 for(const chunk of chunks){out.set(chunk,pos);pos+=chunk.byteLength}
 return out
}
export async function readJSON(message,max){
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await boundedBytes(message,max)))
}
export async function failure(response,composition=false){
 const header=response.headers.get('retry-after')
 const retry=header?Math.ceil(/^\d+(\.\d+)?$/.test(header)?Number(header):(Date.parse(header)-Date.now())/1000):0
 const body=await readJSON(response,8192).catch(()=>null)
 const reason=[body?.detail?.status,body?.detail?.code,body?.error?.code,body?.error?.type].join(' ')
 const problem=/quota|credit|billing_limit/i.test(reason)?'quota':
  response.status===402||/subscription|payment|plan/i.test(reason)?'plan':
  [401,403].includes(response.status)?'credentials':
  response.status===429||composition&&/rate_limit/i.test(reason)?'rate':
  composition&&[408,504].includes(response.status)?'timeout':'offline'
 return {problem,...(retry>0?{retry}:{})}
}
export const headers=retry=>({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',...(retry?{'Retry-After':String(retry)}:{})})
export const validKey=k=>typeof k==='string'&&k.trim()&&!['undefined','null'].includes(k.trim())
export const allowed=req=>!['cross-site','same-site'].includes(req.headers.get('sec-fetch-site'))&&/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers.get('content-type')||'')&&!new URL(req.url).search
// No content, credentials, paths, IDs or provider error strings in telemetry.
export function metrics(provider,start,init,r,bytes,usage){
 const num=v=>v!=null&&Number.isFinite(Number(v))?Number(v):undefined
 return {provider,ms:Math.round(performance.now()-start),status:r.status,
  sent:Buffer.byteLength(init.body),received:bytes,
  tokens:num(usage?.total_tokens),remainingTokens:num(r.headers.get('x-ratelimit-remaining-tokens')),
  cost:num(r.headers.get('character-cost'))}
}
