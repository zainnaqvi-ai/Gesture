// Web Speech does not guarantee gender metadata. Only use known hints.
const known=/\b(david|zira|mark|guy|daniel|george|alex|james|ryan|samantha|karen|victoria|hazel|susan|jenny|siri|aria)\b/i
const masculine=new Set(['david','mark','guy','daniel','george','alex','james','ryan'])
const language=v=>String(v.lang).replaceAll('_','-').toLowerCase()
export function resolveVoice(voices,lang,preference='david'){
 const candidates=voices.filter(v=>v.localService&&language(v).split('-')[0]===lang)
 if(lang==='ur'){
  const voice=candidates.find(v=>/^ur-pk(-|$)/.test(language(v)))||candidates.find(v=>v.default)||candidates[0]
  return {voice,matched:!!voice}
 }
 if(lang!=='en')return {matched:false}
 const identity=v=>v.name?.match(known)?.[1].toLowerCase()
 const exact=candidates.find(v=>identity(v)===preference)
 const match=exact||candidates.find(v=>{
  const name=identity(v)
  return name&&name!=='siri'&&masculine.has(name)===(preference==='david')
 })
 return {voice:match||candidates.find(v=>v.default)||candidates[0],matched:!!match}
}
export function waitForVoice(synth,lang,preference,signal,timeout=1100){
 if(!synth||signal.aborted)return Promise.resolve({matched:false})
 return new Promise(resolve=>{
  const finish=()=>{
   clearTimeout(timer)
   signal.removeEventListener('abort',finish)
   synth.removeEventListener('voiceschanged',sync)
   resolve(resolveVoice(synth.getVoices(),lang,preference))
  }
  const sync=()=>{
   const {voice}=resolveVoice(synth.getVoices(),lang,preference)
   if(voice&&(lang==='ur'?language(voice).startsWith('ur-pk'):voice.name.toLowerCase().includes(preference)))finish()
  }
  const timer=setTimeout(finish,timeout)
  synth.addEventListener('voiceschanged',sync)
  signal.addEventListener('abort',finish,{once:true})
  sync()
 })
}
