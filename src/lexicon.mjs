import {canJoin,join} from './grammar.mjs'
// First 24 slots refer to the original model. Negative slots have no output there.
const entries=[
 ['hello',1,'Hello','ہیلو',1,'65-sentences/4309-hello','Greet someone.'],
 ['assalam-o-alaikum',0,'Assalam-o-Alaikum','السلام علیکم',1,'65-sentences/4268-assalam-o-alaikum','Offer a greeting of peace.'],
 ['help',12,'Help','مدد',2,'72-verbs/5071-help','Assistance. Confirm who needs help.'],
 ['need',13,'Need','ضرورت',2,'72-verbs/5134-need','Express a need. Follow with what is needed.'],
 ['water',9,'Water','پانی',1,'31-drinks/7070-water','The drink. Try following Need with Water.'],
 ['thankyou',3,'Thank you','شکریہ',1,'65-sentences/4369-thank-you','Express gratitude.'],
 ['goodbye',2,'Goodbye','خدا حافظ',1,'65-sentences/4305-goodbye','Say farewell. Compare the motion with Hello.'],
 ['excuseme',4,'Excuse me','معاف کیجیے',2,'65-sentences/4299-excuse-me','A polite way to get attention.'],
 ['goodmorning',37,'Good morning','صبح بخیر',1,'65-sentences/4303-good-morning','A morning greeting.'],
 ['door',43,'Door','دروازہ',2,'10-around-the-house/412-door','A door. No action is implied.'],
 ['fan',44,'Fan','پنکھا',1,'10-around-the-house/415-fan','An appliance that moves air.'],
 ['tissue',47,'Tissue paper','ٹشو پیپر',1,'13-bathroom/569-tissue-paper','A paper tissue.'],
 ['doctor',15,'Doctor','ڈاکٹر',1,'62-professions/3957-doctor','A medical professional. No urgency is implied.'],
 ['bring',6,'Bring','لانا',1,'72-verbs/4871-bring','Bring something. Specify the object.'],
 ['welldone',5,'Well done','شاباش',0,'65-sentences/4381-well-done!','Praise someone.'],
 ['donttouch',39,'Don’t touch','مت چھوئیں',0,'65-sentences/4297-don-t-touch','Ask someone not to touch. Preserve the negative.'],
 ['we',40,'We','ہم',1,'63-pronouns/4123-we','A group including the speaker.'],
 ['both',8,'Both','دونوں',1,'63-pronouns/4096-both','Two together.'],
 ['umbrella',10,'Umbrella','چھتری',2,'14-beach/628-umbrella','An umbrella.'],
 ['bicycle',11,'Bicycle','سائیکل',2,'70-transport/4644-bicycle','A pedal bicycle.'],
 ['mine',7,'Mine','میرا',1,'63-pronouns/4106-mine','Belonging to the speaker.'],
 ['hungry',14,'Hungry','بھوک',1,'1-adjectives/5665-hungry','Feeling hunger.'],
 ['bed',45,'Bed','بستر',0,'16-bedroom/717-bed','A place to sleep.'],
 ['mobile_phone',42,'Mobile phone','موبائل فون',0,'9-appliances/296-mobile-phone','A mobile telephone.'],
 ['you',-1,'You','آپ',0,'63-pronouns/4124-you','The person being addressed.'],
 ['ihaveacomplaint',-2,'I have a complaint','مجھے شکایت ہے',0,'81-kfc/6741-i-have-an-complaint','The signer has a complaint. No reason is specified.'],
 ['policecar',-3,'Police car','پولیس کی گاڑی',0,'70-transport/4706-police-car','A vehicle. No call to the police is implied.'],
 ['bridge',-4,'Bridge','پل',0,'70-transport/4646-bridge','A physical bridge.'],
 ['sunglasses',-5,'Sunglasses','دھوپ کا چشمہ',0,'14-beach/623-sunglasses','Glasses worn in sunlight.'],
 ['bulb',-6,'Light bulb','بلب',0,'9-appliances/293-light-bulb','An electric light bulb.'],
 ['airplane',-7,'Airplane','ہوائی جہاز',0,'3-airport/162-airplane','An aircraft.'],
 ['bench',-8,'Bench','بینچ',0,'10-around-the-house/406-bench','A long seat.'],
 ['have_a_good_day',-9,'Have a good day','آپ کا دن اچھا گزرے',0,'81-kfc/6740-have-a-good-day!','Wish someone a good day.'],
 ['absolutely',-10,'Absolutely','بالکل',0,'2-adverbs/209-absolutely','Emphasis. Do not assume consent.'],
 ['atm',-11,'ATM','اے ٹی ایم',0,'12-banking/576-atm-automated-teller-machine','A cash machine.'],
 ['shampoo',-12,'Shampoo','شیمپو',0,'13-bathroom/564-shampoo','A product for washing hair.'],
 ['shower',-13,'Shower','شاور',0,'13-bathroom/565-shower','The bathroom fixture.'],
 ['also',-14,'Also','بھی',0,'2-adverbs/212-also','In addition. Preserve incomplete fragments.'],
 ['cupboard',-15,'Cupboard','الماری',0,'16-bedroom/725-cupboard','A piece of furniture for storage.'],
 ['arrival',-16,'Arrival','آمد',0,'3-airport/163-arrival','Arrival. Do not add a destination or time.']
]
export const signs=entries.map(([id,slot,name,ur,hands,ref,meaning],index)=>({
 id:String(id),slot:Number(slot),name:String(name),ur:String(ur),hands:Number(hands),ref:String(ref),meaning:String(meaning),
 url:'https://psl.org.pk/dictionary/'+ref,index
}))
export const findSign=id=>signs.find(s=>s.id===id)
export const objects={
 help:['help','مدد'],water:['water','پانی'],tissue:['a tissue','ٹشو پیپر'],doctor:['a doctor','ڈاکٹر'],
 fan:['a fan','پنکھا'],umbrella:['an umbrella','چھتری'],bicycle:['a bicycle','سائیکل'],
 mobile_phone:['a mobile phone','موبائل فون'],shampoo:['shampoo','شیمپو'],sunglasses:['sunglasses','دھوپ کا چشمہ'],bulb:['a light bulb','بلب']
}
const nouns=new Set([...Object.keys(objects),'door','bed','policecar','bridge','airplane','bench','atm','shower','cupboard','arrival'])
export const greeting=id=>['hello','assalam-o-alaikum','goodmorning','thankyou','excuseme'].includes(id)
export const forkAt=ids=>ids.findIndex((id,i)=>id==='need'&&nouns.has(ids[i-1])&&nouns.has(ids[i+1]))
export const listItem=id=>id!=='help'&&nouns.has(id)
export const openingSign=id=>['hello','assalam-o-alaikum','goodmorning'].includes(id)
const professionals=new Set(['doctor'])
// Identify a single potential request within social framing. An explicit
// subject, action, negation, repeated cue or competing topic blocks inference.
export function requestFrame(ids){
 let start=0,end=ids.length
 while(openingSign(ids[start]))start++
 while(['thankyou','goodbye','have_a_good_day'].includes(ids[end-1]))end--
 const core=ids.slice(start,end)
 const attention=core.includes('excuseme'),help=core.includes('help')
 if(!attention&&!help||new Set(core).size!==core.length)return
 const topics=core.filter(id=>id!=='excuseme'&&id!=='help')
 if(topics.length>1||!topics.length&&!(attention&&help))return
 const target=topics[0]??'help'
 if(!Object.hasOwn(objects,target))return
 return {start,end,target,attention,assisted:help&&topics.length===1,professional:professionals.has(target)}
}
export function needsClarification(ids){
 if(forkAt(ids)>=0||requestFrame(ids))return true
 const base=retrieve(ids,true)
 return base.some((c,i)=>{
  if(c.intent)return true
  const a=c.ids[0],b=base[i+1]?.ids[0]
  if(c.ids.length!==1||base[i+1]?.ids.length!==1)return false
  return (openingSign(a)&&a===b)||(listItem(a)&&listItem(b))||
   (!!objects[a]&&b==='need')||(!!objects[a]&&['we','you'].includes(b)&&base[i+2]?.ids[0]==='need')
 })
}
export const catalog=[]
for(const [id,[en,ur]] of Object.entries(objects)){
 const one=['I need '+en+'.','مجھے '+ur+' کی ضرورت ہے۔']
 const required=ur+' درکار ہے۔'
 const two=['I need '+en+'.','مجھے '+required]
 if(id==='help')two[0]='I need assistance.'
 catalog.push({ids:['we','need',id],sense:'The group explicitly includes the speaker.',forms:[['We need '+en+'.','ہمیں '+ur+' کی ضرورت ہے۔'],['We require '+en+'.','ہمیں '+ur+' درکار ہے۔']]})
 catalog.push({ids:['you','need',id],sense:'The signer explicitly addressed the listener. Do not change the subject.',forms:[['You need '+en+'.','آپ کو '+ur+' کی ضرورت ہے۔'],['You need '+en+'.','آپ کو '+required]]})
 catalog.push({ids:['need',id],intent:true,sense:'The speaker explicitly confirmed their own need.',forms:[one,two]})
 // A possible reading of a standalone object-first request. Never infer a
 // first-person subject from a fragment within a longer message.
 catalog.push({ids:[id,'need'],standalone:true,intent:true,sense:'The speaker explicitly confirmed their own need.',forms:[one,two]})
 if(!['doctor','help'].includes(id))catalog.push({ids:['bring',id],intent:true,sense:'The signer confirmed an instruction to bring this object.',forms:[['Bring '+en+'.',ur+' لائیں۔']]})
}
catalog.push(
 {ids:['we','hungry'],sense:'The group explicitly includes the speaker.',forms:[['We are hungry.','ہمیں بھوک لگی ہے۔']]},
 {ids:['you','hungry'],sense:'The listener is the subject.',forms:[['You are hungry.','آپ کو بھوک لگی ہے۔']]},
 {ids:['hungry'],intent:true,sense:'The speaker confirmed that they are hungry.',forms:[['I am hungry.','مجھے بھوک لگی ہے۔'],['I’m hungry.','مجھے بھوک لگی ہے۔']]}
)
const forms={
 ihaveacomplaint:[['I have a complaint.','مجھے شکایت ہے۔'],['I have a complaint.','مجھے ایک شکایت ہے۔']],
 have_a_good_day:[['Have a good day!','آپ کا دن اچھا گزرے۔']],
 hello:[['Hello!','ہیلو!'],['Hello.','ہیلو۔']],
 'assalam-o-alaikum':[['Assalam-o-Alaikum.','السلام علیکم۔'],['Peace be upon you.','آپ پر سلامتی ہو۔']],
 help:[['Help','مدد'],['Assistance','مدد']],
 thankyou:[['Thank you.','شکریہ۔'],['Thanks!','شکریہ!']],
 excuseme:[['Excuse me.','معاف کیجیے۔']],goodbye:[['Goodbye.','خدا حافظ۔']],
 goodmorning:[['Good morning!','صبح بخیر!']],welldone:[['Well done!','شاباش!']],
 donttouch:[['Don’t touch.','مت چھوئیں۔'],['Do not touch.','مت چھوئیں۔']]
}
for(const s of signs)catalog.push({ids:[s.id],sense:s.meaning,forms:forms[s.id]||[[s.name,s.ur]]})
export function retrieve(ids,personal=false){
 // A noun on both sides makes the greedy pair unsafe for dictionary output.
 const neutral=forkAt(ids)>=0
 const clauses=[]
 for(let i=0;i<ids.length;){
  const c=catalog.find(c=>(!neutral||c.ids.length===1&&!c.intent)&&(!c.standalone||ids.slice(0,i).every(greeting)&&ids.slice(i+2).every(greeting))&&(!c.intent||personal)&&c.ids.every((k,j)=>ids[i+j]===k))
  if(!c)throw Error('Unsupported sign')
  clauses.push({...c,sources:c.ids.map(id=>findSign(id).url)})
  i+=c.ids.length
 }
 return clauses
}
export function literal(ids){
 return ids.map(id=>[findSign(id).name,findSign(id).ur])
}
export function render(forms,source){
 const join=lang=>forms.map(f=>f[lang]).join(' ')
 return {en:join(0),ur:join(1),source}
}
export const recordings=['en','ur'].map((_,i)=>Array.from(new Set([...catalog.flatMap(c=>c.forms.map(f=>f[i])),...literal(signs.map(s=>s.id)).map(f=>f[i])])))
// Preserve the exact approved wording offline. Append shared fragments so
// coordinated clauses do not replay as two unjoined template sentences.
export function fragments(text,index){
 const conjunction=index?' اور ':' and '
 const mid=text.indexOf(conjunction)
 return mid<0?[text]:[text.slice(0,mid),text.slice(mid+1)]
}
for(const a of catalog)for(const b of catalog){
 if(!canJoin(a,b))continue
 for(const f of a.forms)for(const g of b.forms)for(const sentence of join(a,b,f,g)){
  sentence.forEach((text,index)=>{
   for(const fragment of fragments(text,index)){
    if(!recordings[index].includes(fragment))recordings[index].push(fragment)
   }
  })
 }
}
// Keep old tabs from playing a different phrase after the catalog is reordered.
export const audioVersion='v3'
export const audioFile=(lang,index)=>audioVersion+'-'+lang+'-'+index+'.wav'
