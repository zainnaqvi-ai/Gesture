// Cache only the two large, static model files. A reload may evict them
// from the HTTP cache. Verify the bytes before using or persisting them.
export async function loadWeights(url,digest,onHit=bytes=>{}){
 const checked=async response=>{
  if(!response?.ok)return
  const bytes=await response.arrayBuffer()
  if(!globalThis.crypto?.subtle)return bytes
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
  if(Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('')===digest)return bytes
 }
 let cache
 try{
  if(globalThis.crypto?.subtle&&globalThis.caches){
   cache=await caches.open('gesture-weights-v1')
   const hit=await checked(await cache.match(url))
   if(hit){onHit?.(hit.byteLength);return hit}
  }
 }catch{ /* Private browsing or restricted storage. */ }
 const weights=await checked(await fetch(url))
 if(!weights)throw Error('Model unavailable or invalid')
 if(cache)cache.put(url,new Response(weights)).catch(()=>{})
 return weights
}
