// A reading is an ordered partition of occurrences, not a bag of keywords.
// The same grammar checks the server response, the browser and approved speech.
import {retrieve,render,literal,forkAt,catalog,greeting,objects,listItem,openingSign,requestFrame} from './lexicon.mjs'
import {canJoin,join,evidenceId} from './grammar.mjs'

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const marks=/[.!۔,،;؛]$/u
const finish=(s,i)=>marks.test(s)?s:s+(i?'۔':'.')
const stem=s=>s.replace(marks,'').replaceAll('’',"'").toLowerCase().replace(/ +/g,' ')
const aliases={
 goodbye:[['Goodbye','اللہ حافظ'],['Good bye','خدا حافظ']],
 excuseme:[['Excuse me','معاف کیجئے'],['Excuse me','معاف کریں']],
 hello:[['Hi','ہیلو'],['Hello','سلام'],['Hi','سلام']],
 'assalam-o-alaikum':[['Assalamu Alaikum','السلام علیکم'],['Assalam Alaikum','السلام علیکم'],['Assalam-u-Alaikum','السلام علیکم'],['Peace be upon you','السلام علیکم']],
 thankyou:[['Thanks','شکریہ']],donttouch:[["Don't touch",'نہ چھوئیں'],['Do not touch','نہ چھوئیں']],
 ihaveacomplaint:[["I've got a complaint",'مجھے شکایت ہے']],
 hungry:[["I'm hungry",'مجھے بھوک لگی ہے'],['I feel hungry','مجھے بھوک لگ رہی ہے']]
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
 // Object-first bindings become clauses during this pass. Coordinate only
 // adjacent, unambiguous predicates with the same subject, in evidence order.
 for(let i=1;i<out.length;i++){
  const a=out[i-1],b=out[i]
  if(a.joined||b.joined||!(a.kind||b.kind)||a.items||b.items)continue
  const pair=canJoin(a,b)?[a,b]:canJoin(b,a)?[b,a]:null
  if(pair)out.splice(i-1,2,{...combined(...pair),ids:[...a.ids,...b.ids],kind:'shared subject'})
 }
 return out
}
const groups=plan=>plan.map(c=>c.ids)
const acts=plan=>plan.map(c=>c.ids.includes('need')&&c.ids.length>1?'need':
 c.ids.includes('donttouch')?'prohibition':c.ids.includes('bring')&&c.ids.length>1?'instruction':
 greeting(c.ids[0])?'formula':'statement')
export function readings(ids,personal){
 const base=retrieve(ids,personal),fork=forkAt(ids)
 const frame=personal&&requestFrame(ids)
 if(frame){
  // Keep the original indices, even when the attention marker is spoken first.
  const {start,end}=frame
  const group={ids:ids.slice(start,end),frame,intent:true,kind:'suggest a polite request',forms:[]}
  const make=merge=>[...organize(base.slice(0,start),merge,false,false),group,...base.slice(end)]
  const concise=make(true)
  return concise.some(c=>c.merged)?[make(false),concise]:[make(false)]
 }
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
export function recognized(ids,required){
 const parts=literal(ids)
 return {...render(parts,'local'),sentences:parts,parts,groups:ids.map(id=>[id]),...evidence(ids,required)}
}
// The signer controls proposed predicates. Unbound objects beside a proposal
// stay in the review strip with every occurrence, outside the spoken text.
function partition(plan){
 const scope={explicit:[],proposed:[],unresolved:[]},spoken=[]
 const inferred=c=>c.assistance||c.intent||c.joined?.some(p=>p.intent)
 const separate=plan.some(inferred)
 let i=0
 for(const c of plan){
  const held=separate&&(c.items||c.ids.length===1&&(listItem(c.ids[0])||c.ids[0]==='help'))
  const bucket=held?'unresolved':c.merged||inferred(c)?'proposed':'explicit'
  for(const id of c.ids)scope[c.frame&&id==='excuseme'?'explicit':bucket].push(evidenceId(i++))
  if(!held)spoken.push(c)
 }
 return {scope,spoken}
}
export function describe(plan){
 const labels=acts(plan)
 const {scope,spoken}=partition(plan)
 return {groups:groups(plan),scope,acts:plan.map((c,i)=>!spoken.includes(c)?'review only':c.kind||labels[i]),
  forms:plan.some(c=>c.kind)?[]:plan.map(c=>c.forms[0])}
}
const fields=['en','ur']
const shape=(o,keys)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k))
function textIssue(text,lang,n){
 if(typeof text!=='string'||!text.trim())return 'schema'
 if(text.length>64*n)return 'length'
 if(!(lang?/^[\p{Script=Arabic}\u064B-\u065F .!?؟،,۔؛;]+$/u:/^[\p{Script=Latin} .!?;,'’‐‑\-]+$/u).test(text))return 'script'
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
 // Indefinite mass nouns introduce no count, container or ownership.
 if(['water','shampoo','help'].includes(id)){
  text=lang?text.replace('کچھ '+ur,ur):text.replace('some '+en,en)
 }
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
// Recognize speech acts against lexical slots. Only grammatical politeness
// markers may be omitted, never the speaker, action, object or negation.
function requestText(s,lang){
 const q=s.trim().toLowerCase().replace(/ +/g,' ')
 if(lang)return q.replace(/\?$/u,'؟').replace(/^(کیا (?:آپ |مجھے )?)?(?:براہ کرم|برائے مہربانی|مہربانی کرکے|مہربانی کر کے|ذرا)[،,]? /u,'$1')
 return q.replace(/^please,? /,'').replace(/^(can|may|could|would) (i|you) please /,'$1 $2 ').replace(/,? please(?=[?.!]$)/,'')
}
function nounMatches(id,part,lang){
 const noun=objects[id][lang]
 if(part===noun)return true
 if(!lang&&id==='help'&&/^(?:some )?assistance$/.test(part))return true
 if(lang&&id==='tissue'&&part==='ٹشو')return true
 if(lang&&part==='ایک '+noun&&/^an? /.test(objects[id][0]))return true
 if(!['water','shampoo','help'].includes(id))return false
 return lang?part.replace(/^(?:کچھ|ذرا|تھوڑا(?: سا)?|تھوڑی(?: سی)?) /u,'')===noun:part==='some '+noun
}
function asksFor(id,q,lang){
 if(!lang){
  if(id==='help'&&/^(?:can|could|would) you (?:help|assist) me\?$/.test(q))return true
  const m=q.match(/^(?:(?:can|may|could) i (?:have|get)|(?:can|could|would) you give me) (.+)\?$/)
  return !!m&&nounMatches(id,m[1],0)
 }
 if(id==='help'&&/^کیا آپ میری مدد کر سکت[ےی] ہیں؟$/u.test(q))return true
 const give=q.match(/^کیا آپ مجھے (.+) (?:دے سکت[ےی] ہیں|دیں گے|دیں گی)؟$/u)
 if(give)return nounMatches(id,give[1],1)
 const m=q.match(/^کیا مجھے (.+) مل (سکتا ہے|سکتی ہے|سکتے ہیں)؟$/u)
 const agree=['bicycle','umbrella','help'].includes(id)?'سکتی ہے':id==='sunglasses'?'سکتے ہیں':'سکتا ہے'
 return !!m&&m[2]===agree&&nounMatches(id,m[1],1)
}
function request(c,s,lang){
 if(!c.intent||!c.ids.includes('need')||c.ids.length!==2)return false
 const id=c.ids.find(id=>id!=='need')
 return !!objects[id]&&asksFor(id,requestText(s,lang),lang)
}
function proposal(frame,s,lang){
 const {target,attention,assisted,professional}=frame
 if(attention){
  const cue=lang?/^(?:معاف (?:کیجیے|کیجئے|کریں)(?: گا)?|معذرت|سنیے|سنئے)(?:[،,۔.!] *| +)/u:/^(?:excuse me|pardon me)(?:[,.!] *| +)/i
  if(!cue.test(s))return
  s=s.replace(cue,'')
 }
 const q=requestText(s,lang)
 if(professional){
  const [name,ur]=objects[target]
  if(assisted){
   const helper=lang?q.match(/^کیا (?:کوئی )?(.+) میری مدد کر سکت[ای] ہے؟$/u):q.match(/^(?:can|could) (.+) help me\?$/)
   if(helper&&helper[1]===(lang?ur:name))return 'professional help'
   const from=lang?stem(q).match(/^مجھے (.+) کی مدد (?:چاہیے|درکار ہے|کی ضرورت ہے)$/u):stem(q).match(/^i need (?:help from (.+)|(.+)'s help)$/)
   if(from&&(from[1]||from[2])===(lang?ur:name))return 'professional need'
  }else{
   const see=lang?q.match(/^کیا (?:میری )?(.+) سے ملاقات ہو سکتی ہے؟$/u):q.match(/^(?:can|could|may) i see (.+)\?$/)
   if(see&&see[1]===(lang?ur:name))return 'consult'
  }
 }
 if(assisted){
  // Seeking help getting something and asking for help finding it differ.
  const m=lang?q.match(/^کیا آپ (.+) (ڈھونڈنے|تلاش کرنے|حاصل کرنے) میں میری مدد کر سکت[ےی] ہیں؟$/u):
   q.match(/^(?:can|could|would) you help me (?:to )?(find|locate|get) (.+)\?$/)
  if(m&&nounMatches(target,m[lang?1:2],lang))return ['get','حاصل کرنے'].includes(m[lang?2:1])?'obtain':'locate'
  return
 }
 if(!professional&&asksFor(target,q,lang))return 'request'
 if(/[?؟]/u.test(q))return
 const text=stem(q)
 const m=lang?text.match(/^مجھے (.+) (?:کی ضرورت ہے|درکار ہے|چاہیے|چاہیئے)$/u):
  text.match(/^i (?:need|require|could use) (.+)$/)
 if(m&&nounMatches(target,m[1],lang))return 'need'
 if(target==='help'&&(lang?/^میری مدد (?:کریں|کیجیے|کیجئے)$/u:/^(?:help|assist) me$/).test(text))return 'appeal'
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
  // A single evidence group may contain two complete predicates with very
  // different punctuation in the two languages. Never accept bare labels.
  const pieces=text.split(lang?/،? اور |[۔!؛;.,،] +|(?<=؟) +/u:/,? and |[.!;,] +|(?<=\?) +/u)
  if(pieces.length!==2)return false
  const [left,right]=pieces
  const coordinated=lang?text.includes(' اور '):text.includes(' and ')
  const assistance=(part,omit=false)=>a.ids.includes('hungry')&&request(b,part,lang)||need(b,part,lang,omit)||c.assistance&&!lang&&
   /^(i )?(?:need|require|could use) (?:some )?(?:help|assistance)$/.test(part)&&(omit||part.startsWith('i '))
  if(grounded(a,left,lang)&&assistance(right,coordinated))return true
  if(assistance(left)&&grounded(a,right,lang))return true
  if(a.intent&&a.ids.includes('hungry')&&coordinated&&assistance(left)&&
     (lang?['بھوک لگی ہے','بھوک لگ رہی ہے'].includes(right):['am hungry','feel hungry'].includes(right)))return true
  if(!coordinated)return false
  if(!a.ids.includes('need'))return false
  // Parallel objects share the English verb or the Urdu final predicate.
  if(lang){
   const tail=right.match(/ (?:کی ضرورت ہے|درکار ہے|چاہیے|چاہیئے)$/u)
   return !!tail&&need(a,left+tail[0],lang)&&need(b,right,lang,true)
  }
  const verb=left.match(/^(?:i|we|you) (need|require) /)
  return !!verb&&need(a,left,lang)&&need(b,verb[1]+' '+right,lang,true)
 }
 if(c.ids.length>1&&c.ids.includes('need'))return need(c,text,lang)||request(c,text,lang)
 return variants(c).some(pair=>stem(pair[lang])===text)
}
function decode(plan,en,ur){
 // A standalone topic list can follow the main thought. Move only intact
 // evidence spans, keeping attention with its predicate and polarity fixed.
 const original=decodeOrder(plan,en,ur)
 if(original.sentences)return original
 const spoken=[]
 for(let i=0;i<plan.length;i++){
  const next=i+(plan[i+1]?.ids[0]==='excuseme'?2:1)
  if(plan[i].items&&plan[next]?.joined){
   spoken.push(...plan.slice(i+1,next+1),plan[i])
   i=next
  }else spoken.push(plan[i])
 }
 if(spoken.every((c,i)=>c===plan[i]))return original
 const reordered=decodeOrder(spoken,en,ur)
 return reordered.sentences?reordered:original
}
function decodeOrder(plan,en,ur){
 const n=greetingCount(plan)
 const sentences=[]
 let relation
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
 const split=s=>s.trim().split(/(?<=[.!?؟۔;؛]) *|(?<=[,،])(?! *(?:and |اور )) */u).map(s=>s.trim()).filter(Boolean)
 function align(text,lang){
  const parts=split(text),spans=[]
  let start=0
  for(const c of plan){
   if(start>=parts.length)return
   let end=start+1
   if(c.frame){
    // Attention, a question and a trailing courtesy may have different
    // punctuation in each language. Consume only a complete licensed act.
    while(end<parts.length&&end-start<4&&!proposal(c.frame,parts.slice(start,end).join(' '),lang))end++
   }
   if(c.items){
    while(end<parts.length&&end-start<c.items.length&&!grounded(c,parts.slice(start,end).join(' '),lang))end++
   }
   if(c.joined&&end<parts.length&&!grounded(c,parts[start],lang))end++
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
  if(c.frame){
   const intent=proposal(c.frame,pair[0],0)
   if(!intent||intent!==proposal(c.frame,pair[1],1))return {reason:'intent'}
   if(c.frame.assisted)relation=intent==='professional need'?'professional help':intent
   sentences.push(pair)
   continue
  }
  if(pair[0].includes('?')!==/[?؟]/u.test(pair[1]))return {reason:'intent'}
  if(!pair.every((s,lang)=>grounded(c,s,lang))){
   return {reason:c.ids.includes('donttouch')?'negation':c.intent||c.ids.includes('need')?'intent':'content'}
  }
  sentences.push(pair)
 }
 return {sentences,relation}
}
// A provider supplies only the two texts. Bind them to the same locally
// derived meaning before constructing any public evidence references.
export function assess(c,proof,plans){
 if(!shape(c,fields))return {reason:'schema'}
 const issue=textIssue(c.en,0,proof.signIds.length)||textIssue(c.ur,1,proof.signIds.length)
 if(issue)return {reason:issue}
 let reason
 for(const [rank,plan] of plans.entries()){
  const match=bind(c,proof,plan,rank)
  if(match.value)return match
  reason??=match.reason
 }
 return {reason:reason||'grouping'}
}
function bind(c,proof,plan,rank){
 if(forkAt(proof.signIds)>=0&&!plan.some(g=>g.intent)&&proof.clarification.required)return {reason:'intent'}
 const {scope,spoken}=partition(plan)
 if(scope.unresolved.length&&!proof.clarification.required)return {reason:'intent'}
 // A fully grounded neutral enumeration is also safe if every object is
 // present in both texts. Never accept a partial list or an attached verb.
 let spokenIds=spoken.flatMap(group=>group.ids)
 let decoded=decode(spoken,c.en,c.ur)
 if(!decoded.sentences&&scope.unresolved.length&&forkAt(proof.signIds)<0){
  decoded=decode(plan,c.en,c.ur)
  spokenIds=proof.signIds
 }
 const {sentences,reason}=decoded
 if(!sentences)return {reason}
 // Confirm the exact projected sequence also passes the unchanged speech gate.
 if(scope.unresolved.length&&!approvedReading(spokenIds,true,sentences))return {reason:'grouping'}
 // Derive occurrence references and review flags here, never trust model annotations.
 let offset=0
 const groupEvidence=groups(plan).map(group=>group.map(()=>proof.evidenceIds[offset++]))
 const review={
  merged:plan.some(c=>c.merged),assistance:plan.some(c=>c.assistance),
  list:plan.some(c=>c.items),personal:plan.some(c=>c.intent||c.joined?.some(p=>p.intent))
 }
 const key=JSON.stringify([plan.flatMap(g=>g.joined&&!g.assistance?g.joined.map(part=>part.ids):[g.ids]),scope,decoded.relation])
 return {rank,key,value:{...render(sentences,'verified'),sentences,parts:sentences,groups:groups(plan),groupEvidence,review,scope,spokenIds,...proof}}
}
const wording=value=>[value.en,value.ur].map(s=>s.toLowerCase().replace(/[\p{P}\s]/gu,'')).join('|')
export function checkedChoices(candidates,proof,plans){
 const keys=new Set(),texts=new Set(),values=[],reasons=[]
 if(!Array.isArray(candidates)||!candidates.length||candidates.length>3)return {values,reasons:['schema']}
 for(const c of candidates){
  const {key,value,reason,rank}=assess(c,proof,plans)
  if(reason)reasons.push(reason)
  else if(keys.has(key)||texts.has(wording(value)))reasons.push('duplicate')
  else {keys.add(key);texts.add(wording(value));values.push({rank,value})}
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
 if(!result||result.action!==(required?'clarify':'compose')||result.prepareSpeech!==(result.source!=='local'&&!required)||
    !Array.isArray(result.alternatives)||result.alternatives.length>2)return false
 const candidates=[result,...result.alternatives]
 if(result.source==='local'){
  const local=recognized(ids,required)
  return candidates.length===1&&!!result.problem&&Object.keys(local).every(k=>same(local[k],result[k]))
 }
 if((result.source!=='groq'&&!(allowMock&&result.source==='mock'))||result.problem)return false
 const plans=readings(ids,required),keys=new Set(),texts=new Set()
 for(const item of candidates){
  if(!item||item.source!==result.source||item.problem)return false
  const {key,value}=assess(Object.fromEntries(fields.map(k=>[k,item[k]])),proof,plans)
  if(!value||keys.has(key)||!same(value.sentences,item.sentences)||!same(value.parts,item.parts)||item.en!==value.en||item.ur!==value.ur)return false
  if(!same(item.groups,value.groups)||!same(item.signIds,proof.signIds)||
     !same(item.evidenceIds,proof.evidenceIds)||!same(item.clarification,proof.clarification)||
     !same(item.groupEvidence,value.groupEvidence)||!same(item.review,value.review)||
     !same(item.scope,value.scope)||!same(item.spokenIds,value.spokenIds)||texts.has(wording(value)))return false
  keys.add(key)
  texts.add(wording(value))
 }
 return candidates.some(item=>!item.review.merged)
}
