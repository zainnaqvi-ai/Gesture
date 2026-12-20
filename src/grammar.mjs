// The LLM may join two compatible clauses, but must account for each sign once.
export const limit=20
const subject=c=>c?.ids[0]==='we'?'We':c?.ids[0]==='you'?'You':c?.intent?'I':null
const predicate=c=>c.ids.includes('hungry')?'hunger':c.ids.includes('need')&&c.ids.length>1?'need':null
export function canJoin(a,b){
 if(!b||!predicate(a)||predicate(b)!=='need'||!subject(a)||subject(a)!==subject(b))return false
 return !a.ids.some(id=>id!=='need'&&id!=='we'&&id!=='you'&&b.ids.includes(id))
}
export function join(a,b,first,second){
 const [x,u]=first,[y,v]=second
 // Drop a repeated subject under coordination. Keep a shared need predicate
 // only for parallel object lists. Do not collapse deliberate repetitions.
 const prefix=subject(a)+' need ',ur={I:'مجھے ',We:'ہمیں ',You:'آپ کو '}[subject(a)]
 const end=' کی ضرورت ہے۔'
 if(!y.startsWith(prefix)||!v.startsWith(ur)||!v.endsWith(end))return []
 if(predicate(a)==='hunger')return [
  [x.slice(0,-1)+' and '+y.slice(subject(a).length+1),u.slice(0,-1)+' اور '+v.slice(ur.length)],
  [x.slice(0,-1)+' and '+(subject(b)==='I'?y:y.toLowerCase()),u.slice(0,-1)+' اور '+v]
 ]
 if(!x.startsWith(prefix)||!u.endsWith(end))return []
 return [[x.slice(0,-1)+' and '+y.slice(prefix.length),u.slice(0,-end.length)+' اور '+v.slice(ur.length)]]
}
// Names, digits and mixed script are legal only in retrieved or derived pairs.
function validPair(pair,count){
 if(!Array.isArray(pair)||pair.length!==2||pair.some(s=>typeof s!=='string'||!s.trim()||s.length>64*count||/[\p{Cc}\p{Cf}]/u.test(s)))return false
 return /[\p{Script=Latin}\p{N}]/u.test(pair[0])&&/[\p{Script=Arabic}\p{N}]/u.test(pair[1])
}
export const evidenceId=i=>'e'+(i+1)
export function validate(context,sentences,refs){
 if(refs!==undefined&&(!Array.isArray(refs)||refs.length!==sentences?.length))return
 if(!Array.isArray(sentences)||!sentences.length||sentences.length>context.length)return
 const parts=[]
 let i=0
 for(const [index,pair] of sentences.entries()){
  if(!context[i]||!Array.isArray(pair)||pair.length!==2)return
  const supports=n=>{
   const ids=refs?.[index]
   return refs===undefined||Array.isArray(ids)&&ids.length===n&&ids.every((id,j)=>id===evidenceId(i-1+j))
  }
  const matches=([en,ur])=>pair[0]===en&&pair[1]===ur
  const a=context[i++],b=context[i],single=a.forms.find(matches)
  if(single){
   if(!supports(1)||!validPair(pair,a.ids.length))return
   parts.push(single);continue
  }
  if(!canJoin(a,b)||!supports(2)||!validPair(pair,a.ids.length+b.ids.length))return
  let found=false
  for(const f of a.forms)for(const g of b.forms){
   if(!found&&join(a,b,f,g).some(matches)){parts.push(f,g);found=true}
  }
  if(!found)return
  i++
 }
 return i===context.length?parts:undefined
}
export function proof(ids,context,clarify){
 return {signIds:[...ids],evidenceIds:context.map((_,i)=>evidenceId(i)),
  clarification:{required:clarify,options:clarify?['confirm','literal']:[]}}
}
export function matchesProof(result,expected){
 return ['signIds','evidenceIds','clarification'].every(k=>JSON.stringify(result[k])===JSON.stringify(expected[k]))
}
