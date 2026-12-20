// A reading is an ordered partition of occurrences, not a bag of keywords.
// The same grammar checks the server response, the browser and approved speech.
import {retrieve,render,forkAt,catalog,greeting,objects,listItem,openingSign} from './lexicon.mjs'
import {canJoin,join,evidenceId} from './grammar.mjs'

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const marks=/[.!۔,،;؛]$/u
const finish=(s,i)=>marks.test(s)?s:s+(i?'۔':'.')
const stem=s=>s.replace(marks,'').replaceAll('’',"'").toLowerCase().replace(/ +/g,' ')
const aliases={
 goodbye:[['Goodbye','اللہ حافظ'],['Good bye','خدا حافظ']],
 hello:[['Hi','ہیلو'],['Hello','سلام'],['Hi','سلام']],
 'assalam-o-alaikum':[['Assalamu Alaikum','السلام علیکم'],['Assalam Alaikum','السلام علیکم'],['Assalam-u-Alaikum','السلام علیکم'],['Peace be upon you','السلام علیکم']],
 thankyou:[['Thanks','شکریہ']],donttouch:[["Don't touch",'نہ چھوئیں'],['Do not touch','نہ چھوئیں']],
 ihaveacomplaint:[["I've got a complaint",'مجھے شکایت ہے']],
 hungry:[["I'm hungry",'مجھے بھوک لگی ہے']]
}
function variants(c){
 const pairs=[...c.forms]
 if(c.ids.length===1)pairs.push(...(aliases[c.ids[0]]||[]))
 for(const [en,ur] of c.forms){
  if(c.ids.length===1&&objects[c.ids[0]]&&c.ids[0]!=='help'){
   const [noun]=objects[c.ids[0]]
   pairs.push([noun,ur],['the '+noun.replace(/^(?:a|an) /,''),ur])
  }
  if(en.startsWith('Bring '))pairs.push([en.replace(/^Bring (?:an? )?/,'Bring the '),ur])
  if(en.includes('are hungry'))pairs.push([en.replace(' are','’re'),ur])
 }
 return pairs
}
function combined(a,b){
 return {joined:[a,b],ids:[...a.ids,...b.ids],forms:a.forms.flatMap(x=>b.forms.flatMap(y=>join(a,b,x,y)))}
}
// Evidence stays in capture order. Only the language inside a licensed span
// can move. A separate reading can propose merging repeated openings.
function organize(base,merge,assist,personal){
 const out=[]
 const single=i=>base[i]?.ids.length===1?base[i].ids[0]:undefined
 const subject=id=>id==='we'||id==='you'
 for(let i=0;i<base.length;){
  const a=single(i),b=single(i+1),d=single(i+2)
  if(merge&&openingSign(a)&&a===b){
   let end=i+2
   while(single(end)===a)end++
   out.push({...base[i],ids:base.slice(i,end).flatMap(c=>c.ids),kind:'one opening, confirm repetition',merged:true})
   i=end;continue
  }
  // A displaced object can precede the subject or come between subject and verb.
  const who=subject(a)?a:subject(b)?b:null
  const object=subject(a)?b:a
  const explicit=who&&objects[object]&&d==='need'
  const implicit=objects[a]&&b==='need'&&!subject(d)&&!subject(single(i-1))&&!listItem(single(i-1))
  if(personal&&(explicit||implicit)){
   const ids=explicit?[who,'need',object]:['need',a]
   const clause=catalog.find(c=>same(c.ids,ids))
   const end=i+ids.length
   out.push({...clause,ids:base.slice(i,end).flatMap(c=>c.ids),kind:explicit?'explicit need':'confirm personal need'})
   i=end;continue
  }
  // Help is a possible request, never permission to attach a new object.
  // Offer this only alongside an unassigned first-person hunger fragment.
  if(assist&&((a==='help'&&b==='hungry')||(a==='hungry'&&b==='help'))&&
     !subject(single(i-1))&&!subject(single(i+2))){
   const hunger=base[a==='hungry'?i:i+1]
   const help=catalog.find(c=>same(c.ids,['need','help']))
   out.push({...combined(hunger,help),ids:[a,b],assistance:true,kind:'confirm personal hunger and need for assistance'})
   i+=2;continue
  }
  if(personal&&listItem(a)&&listItem(b)){
   let end=i+2
   while(listItem(single(end)))end++
   const items=base.slice(i,end)
   out.push({ids:items.map(c=>c.ids[0]),items,kind:'unordered list only',forms:[]})
   i=end;continue
  }
  if(canJoin(base[i],base[i+1])){out.push(combined(base[i],base[i+1]));i+=2;continue}
  if(base[i+1]&&canJoin(base[i+1],base[i])){
   out.push({...combined(base[i+1],base[i]),ids:[...base[i].ids,...base[i+1].ids],kind:'shared subject'})
   i+=2;continue
  }
  out.push(base[i++])
 }
 return out
}
const groups=plan=>plan.map(c=>c.ids)
const acts=plan=>plan.map(c=>c.ids.includes('need')&&c.ids.length>1?'need':
 c.ids.includes('donttouch')?'prohibition':c.ids.includes('bring')&&c.ids.length>1?'instruction':
 greeting(c.ids[0])?'formula':'statement')
export function readings(ids,personal){
 const base=retrieve(ids,personal),fork=forkAt(ids)
 if(fork>=0&&personal){
  const choices=[]
  // Competing attachments are proposals only. Keep every other sign separate.
  for(const start of [fork-1,fork]){
   const pair=catalog.find(c=>c.intent&&same(c.ids,ids.slice(start,start+2)))
   if(!pair||ids[start-1]==='we'||ids[start-1]==='you')continue
   choices.push([...base.slice(0,start),pair,...base.slice(start+2)])
  }
  return [...choices,base]
 }
 const full=organize(base,false,personal,personal)
 const concise=personal?organize(base,true,true,true):full
 const options=[full,concise,organize(base,false,false,personal)]
 if(!full.some(c=>c.kind))options.push(base)
 const seen=new Set()
 return options.filter(p=>{
  const key=JSON.stringify(groups(p))
  if(seen.has(key))return false
  seen.add(key);return true
 }).slice(0,3)
}
export function evidence(ids,required){
 return {signIds:[...ids],evidenceIds:ids.map((_,i)=>evidenceId(i)),
  clarification:{required,options:required?['confirm','edit']:[]}}
}
export function dictionary(ids,personal,required){
 const plan=retrieve(ids,personal)
 const sentences=plan.map(c=>ids.length===1?c.forms[0]:c.forms[0].map(finish))
 return {...render(sentences,'local'),sentences,parts:sentences,groups:groups(plan),...evidence(ids,required)}
}
export function describe(plan){
 const labels=acts(plan)
 return {groups:groups(plan),acts:plan.map((c,i)=>c.kind||labels[i]),
  forms:plan.some(c=>c.kind)?[]:plan.map(c=>c.forms[0])}
}
const fields=['en','ur','groups','signIds','evidenceIds','clarification']
const shape=(o,keys)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k))
function textIssue(text,lang,n){
 if(typeof text!=='string'||!text.trim())return 'schema'
 if(text.length>64*n)return 'length'
 if(!(lang?/^[\p{Script=Arabic}\u064B-\u065F .!،,۔؛;]+$/u:/^[\p{Script=Latin} .!;,'’‐‑\-]+$/u).test(text))return 'script'
}
// Only these two salutations share the generic act of opening a conversation.
// Collapsing their adjacency must keep the more specific greeting of peace.
// Identical repeated signs and other formulae (thanks, morning, etc.) still count.
const peace='assalam-o-alaikum'
const salutation=id=>id==='hello'||id===peace
function greetingCount(plan){
 const end=plan.findIndex(c=>!salutation(c.ids[0]))
 return end<0?plan.length:end
}
function matchesGroups(plan,provided){
 if(plan.some(c=>c.merged))return false
 const count=greetingCount(plan)
 if(count<2)return same(groups(plan),provided)
 // The caller already checked flattened IDs including order and multiplicity.
 let n=0,i=0
 while(n<count&&i<provided.length){
  if(!provided[i].length)return false
  n+=provided[i++].length
 }
 return n===count&&same(groups(plan.slice(count)),provided.slice(i))
}
const openings=[
 /^(?:(hello|hi)|(?:as[ ‐‑-]?s?ala{1,2}m(?:[ ‐‑-]?[ou])?[ ‐‑-]al(?:ai|ay|ei)kum|peace be upon you))(?=$|[ .!,])/iu,
 /^(?:(ہیلو|سلام)|(?:الس[َّ]*لامُ? علیکم|آپ پر سلامتی ہو))(?=$|[ .!،,۔])/u
]
function opening(text,lang,ids){
 let rest=text.trim()
 const seen=[],tokens=[]
 while(seen.length<ids.length){
  const m=rest.match(openings[lang])
  if(!m)break
  seen.push(m[1]?'hello':peace)
  const tail=rest.slice(m[0].length).replace(/^\s*[.!۔,،]?\s*/u,'')
  tokens.push(rest.slice(0,rest.length-tail.length).trimEnd())
  rest=tail
 }
 // Cover one sign or an adjacent equivalent pair. No other skips are legal.
 let positions=new Set([0])
 for(const act of seen){
  const next=new Set()
  for(const i of positions){
   if(ids[i]===act)next.add(i+1)
   if(act===peace&&ids[i+1]&&ids[i]!==ids[i+1])next.add(i+2)
  }
  positions=next
 }
 if(!positions.has(ids.length))return
 const prefix=text.trim().slice(0,text.trim().length-rest.length).trimEnd()
 if(prefix.length>64*ids.length||(!rest&&/[,،]$/.test(prefix)))return
 return {prefix,rest,tokens}
}
// Bind each language to the same retrieved role slots. A subject or predicate
// can be elided only inside a join already licensed by canJoin.
function need(c,text,lang,omitSubject=false){
 const plural=c.ids.includes('we'),listener=c.ids.includes('you')
 const id=c.ids.find(id=>objects[id])
 if(!id||!c.ids.includes('need')||c.ids.length>3)return false
 const [en,ur]=objects[id]
 if(lang){
  const who=plural?'ہمیں':listener?'آپ کو':'مجھے'
  for(const noun of new Set([ur,...(id==='tissue'?['ٹشو']:[])])){
   const predicate='(?:کی ضرورت ہے|درکار ہے|چاہیے|چاہیئے)'
   // Object labels come from the closed lexicon, never provider input.
   if(new RegExp('^'+who+' '+noun+' '+predicate+'$').test(text)||
      new RegExp('^'+noun+' '+who+' '+predicate+'$').test(text)||
      text===noun+' کی '+who+' ضرورت ہے'||
      (omitSubject&&new RegExp('^'+noun+' '+predicate+'$').test(text)))return true
  }
  return false
 }
 const who=plural?'we':listener?'you':'i'
 const noun=en.replace(/^an? /,'')
 const names=new Set([en,noun,'the '+noun])
 if(id==='help')names.add('assistance')
 for(const item of names){
  for(const verb of ['need','require']){
   const predicate=verb+' '+item
   if(text===who+' '+predicate||omitSubject&&text===predicate||
      text==='what '+who+' '+verb+' is '+item||text===item+' is what '+who+' '+verb)return true
  }
  if(text===who+(who==='i'?' am':' are')+' in need of '+item||
     text===who+(who==='i'?"'m":"'re")+' in need of '+item)return true
 }
 return false
}
function grounded(c,s,lang){
 const text=stem(s).trim()
 if(c.items){
  // Lists can change order, but each occurrence consumes exactly one item.
  const remaining=c.items.slice()
  const words=text.split(lang?/\s*(?:[،,؛;]\s*(?:اور )?| اور )\s*/u:/\s*(?:[,;]\s*(?:and )?| and )\s*/u)
  if(words.length!==remaining.length)return false
  for(const word of words){
   const at=remaining.findIndex(item=>variants(item).some(pair=>stem(pair[lang])===word))
   if(at<0)return false
   remaining.splice(at,1)
  }
  return !remaining.length
 }
 if(c.joined){
  const [a,b]=c.joined
  const pieces=text.split(lang?/،? اور /u:/,? and /u)
  if(pieces.length!==2)return false
  let [left,right]=pieces
  if(grounded(a,left,lang)&&need(b,right,lang,true))return true
  if(!a.ids.includes('need'))return false
  // Parallel objects share the English verb or the Urdu final predicate.
  if(lang){
   const tail=right.match(/ (?:کی ضرورت ہے|درکار ہے|چاہیے|چاہیئے)$/u)
   return !!tail&&need(a,left+tail[0],lang)&&need(b,right,lang,true)
  }
  const verb=left.match(/^(?:i|we|you) (need|require) /)
  return !!verb&&need(a,left,lang)&&need(b,verb[1]+' '+right,lang,true)
 }
 if(c.ids.length>1&&c.ids.includes('need'))return need(c,text,lang)
 return variants(c).some(pair=>stem(pair[lang])===text)
}
function decode(plan,en,ur){
 const n=greetingCount(plan)
 const sentences=[]
 if(n){
  const ids=plan.slice(0,n).map(c=>c.ids[0])
  const a=opening(en,0,ids),b=opening(ur,1,ids)
  if(!a||!b)return {reason:'greeting_coverage'}
  if(a.tokens.length===b.tokens.length){
   for(const [i,t] of a.tokens.entries())sentences.push([t,b.tokens[i]])
  }else sentences.push([a.prefix,b.prefix])
  plan=plan.slice(n)
  en=a.rest
  ur=b.rest
 }
 // A comma before a coordinating conjunction belongs to its predicate.
 const split=s=>s.trim().split(/(?<=[.!۔;؛]) *|(?<=[,،])(?! *(?:and |اور )) */u).map(s=>s.trim()).filter(Boolean)
 function align(text,lang){
  const parts=split(text),spans=[]
  let start=0
  for(const c of plan){
   if(start>=parts.length)return
   let end=start+1
   if(c.items){
    while(end<parts.length&&end-start<c.items.length&&!grounded(c,parts.slice(start,end).join(' '),lang))end++
   }
   spans.push(parts.slice(start,end).join(' '))
   start=end
  }
  if(start===parts.length)return spans
 }
 const x=align(en,0),y=align(ur,1)
 if(!x||!y)return {reason:'clause_count'}
 for(const [i,c] of plan.entries()){
  const pair=[x[i],y[i]]
  if(pair.some(s=>s.length>64*c.ids.length))return {reason:'length'}
  if(pair.some(s=>/[,،;؛]$/.test(s))&&i===plan.length-1)return {reason:'comma'}
  if(pair.some(s=>/[,،]$/.test(s))&&!greeting(c.ids[0])&&!greeting(plan[i+1].ids[0])&&
     !(c.ids.length===1&&plan[i+1].ids.length===1&&objects[c.ids[0]]&&objects[plan[i+1].ids[0]]))return {reason:'comma'}
  if(!pair.every((s,lang)=>grounded(c,s,lang))){
   return {reason:c.ids.includes('donttouch')?'negation':c.intent||c.ids.includes('need')?'intent':'content'}
  }
  sentences.push(pair)
 }
 return {sentences}
}
export function assess(c,proof,plans){
 if(!shape(c,fields)||!shape(c.clarification,['required','options']))return {reason:'schema'}
 if(!same(c.signIds,proof.signIds))return {reason:'sign_ids'}
 if(!same(c.evidenceIds,proof.evidenceIds))return {reason:'evidence_ids'}
 if(c.clarification.required!==proof.clarification.required||!same(c.clarification.options,proof.clarification.options))return {reason:'intent'}
 if(!Array.isArray(c.groups)||!c.groups.every(Array.isArray)||!same(c.groups.flat(),proof.signIds))return {reason:'sign_ids'}
 const plan=plans.find(p=>same(groups(p),c.groups))||plans.find(p=>matchesGroups(p,c.groups))
 if(!plan)return {reason:'grouping'}
 const issue=textIssue(c.en,0,c.signIds.length)||textIssue(c.ur,1,c.signIds.length)
 if(issue)return {reason:issue}
 const {sentences,reason}=decode(plan,c.en,c.ur)
 if(!sentences)return {reason}
 // Derive occurrence references and review flags here, never trust model annotations.
 let offset=0
 const groupEvidence=c.groups.map(group=>group.map(()=>proof.evidenceIds[offset++]))
 const review={
  merged:plan.some(c=>c.merged),assistance:plan.some(c=>c.assistance),
  list:plan.some(c=>c.items),personal:plan.some(c=>c.intent)
 }
 return {rank:plans.indexOf(plan),key:JSON.stringify([groups(plan),acts(plan)]),value:{...render(sentences,'verified'),sentences,parts:sentences,groups:c.groups,groupEvidence,review,...proof}}
}
export function checkedChoices(candidates,proof,plans){
 const keys=new Set(),values=[],reasons=[]
 if(!Array.isArray(candidates)||!candidates.length||candidates.length>3)return {values,reasons:['schema']}
 for(const c of candidates){
  const {key,value,reason,rank}=assess(c,proof,plans)
  if(reason)reasons.push(reason)
  else if(keys.has(key))reasons.push('duplicate')
  else {keys.add(key);values.push({rank,value})}
 }
 // An abridged opening cannot be the only option.
 if(values.length&&values.every(x=>x.value.review.merged))return {values:[],reasons:[...reasons,'repetition']}
 // Prefer grounded attachments to a literal fragment list regardless of response order.
 return {values:values.sort((a,b)=>a.rank-b.rank).map(x=>x.value),reasons}
}
export function approvedReading(ids,personal,sentences){
 if(!Array.isArray(sentences)||!sentences.length||sentences.length>ids.length||
    !sentences.every(p=>Array.isArray(p)&&p.length===2&&p.every((s,k)=>!textIssue(s,k,ids.length))))return false
 if(same(sentences,dictionary(ids,personal,false).sentences))return true
 const {en,ur}=render(sentences,'speech')
 return readings(ids,personal).some(plan=>same(decode(plan,en,ur).sentences,sentences))
}

// Only accept proposals whose wording, grouping and evidence still match these signs.
export function verifyResponse(result,ids,required,allowMock=false){
 const proof=evidence(ids,required)
 if(!result||result.action!==(required?'clarify':'compose')||result.prepareSpeech!==!required||
    !Array.isArray(result.alternatives)||result.alternatives.length>2)return false
 const candidates=[result,...result.alternatives]
 if(result.source==='local'){
  const local=dictionary(ids,required,required)
  return candidates.length===1&&!!result.problem&&Object.keys(local).every(k=>same(local[k],result[k]))
 }
 if((result.source!=='groq'&&!(allowMock&&result.source==='mock'))||result.problem)return false
 const plans=readings(ids,required),keys=new Set()
 for(const item of candidates){
  if(!item||item.source!==result.source||item.problem)return false
  const {key,value}=assess(Object.fromEntries(fields.map(k=>[k,item[k]])),proof,plans)
  if(!value||keys.has(key)||!same(value.sentences,item.sentences)||!same(value.parts,item.parts)||item.en!==value.en||item.ur!==value.ur)return false
  if(!same(item.groupEvidence,value.groupEvidence)||!same(item.review,value.review))return false
  keys.add(key)
 }
 return candidates.some(item=>!item.review.merged)
}
