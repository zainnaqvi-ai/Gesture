import {ExternalLink,Search,Check,ArrowUpRight} from 'lucide-react'
import {useState} from 'react'
import {usePrefs,type Prefs} from './preferences'
import {signs} from './lexicon.mjs'
import {GuideClip} from './Visuals'
import type {Language} from './speech'

export function Languages({value,set,label}:{value:Language;set:(v:Language)=>void;label:string}){
 return <div className="switch" role="group" aria-label={label}>
  <button lang="en" aria-pressed={value==='en'} onClick={()=>set('en')}>English</button>
  <button lang="ur" aria-pressed={value==='ur'} onClick={()=>set('ur')}>اردو</button>
 </div>
}
export function Settings({cloud,calibrate}:{cloud:boolean;calibrate?:()=>void}){
 const {prefs:p,change,t}=usePrefs()

 return <section className="page settings">
  <h1>{t('Settings','ترتیبات')}</h1>
  {calibrate&&<div className="row">{t('Hand tracking','ہاتھوں کی شناخت')}<button onClick={calibrate}>{t('Calibrate camera','کیمرہ ترتیب دیں')}</button></div>}
  {(['ui','text'] as const).map((k,i)=>{
   const label=[t('Interface language','انٹرفیس کی زبان'),t('Message language','پیغام کی زبان')][i]
   return <div className="row" key={k}>{label}<Languages label={label} value={p[k]} set={v=>change({[k]:v})}/></div>
  })}
  <label className="row">{t('English voice','انگریزی آواز')}
   <select value={p.voices.en} onChange={e=>change({voices:{...p.voices,en:e.target.value}})}>
    <option value="david">David · {t('Male','مرد')}</option>
    <option value="zira">Zira · {t('Female','خاتون')}</option>
   </select>
  </label>
  <div className="row">
   {t('Preferred Urdu voice','ترجیحی اردو آواز')}
   <span className="voiceName"><bdi lang="en">Sarah</bdi> · {t('Female','خاتون')}</span>
  </div>
  <p className="voiceHint">{cloud?t('Voice availability varies by device.','دستیاب آوازیں آپ کے آلے پر منحصر ہیں۔'):t('Urdu will play locally.','اردو اسی آلے پر سنائی جائے گی۔')}</p>
  <label className="row">{t('Speech speed','آواز کی رفتار')}<span><input type="range" min=".6" max="1.5" step=".1" value={p.rate} onChange={e=>change({rate:Number(e.target.value)})}/> {p.rate.toFixed(1)}×</span></label>
  <label className="row">{t('Appearance','ظاہری انداز')}
   <select value={p.appearance} onChange={e=>change({appearance:e.target.value as Prefs['appearance']})}>
    <option value="light">{t('Light','روشن')}</option>
    <option value="dark">{t('Dark','تاریک')}</option><option value="contrast">{t('High contrast','زیادہ تضاد')}</option>
   </select>
  </label>
  <label className="row">{t('Larger text','بڑا متن')}<input type="checkbox" checked={p.large} onChange={e=>change({large:e.target.checked})}/></label>
  <label className="row">{t('Reduce motion','حرکت کم کریں')}<input type="checkbox" checked={p.reduce} onChange={e=>change({reduce:e.target.checked})}/></label>
 </section>
}
export function Learn(){
 const {t}=usePrefs()
 const [q,set]=useState(''),[index,pick]=useState(0)
 const results=signs.filter(s=>(s.name+' '+s.ur).toLowerCase().includes(q.trim().toLowerCase()))
 const current=results.find(x=>x.index===index)??results[0]
 return <section className="page learn">
  <h1>{t('Learn PSL','اشاروں کی زبان سیکھیں')}</h1>
  <div className="lessons">
   <div>
    <label className="search"><Search/><input type="search" value={q} onChange={e=>set(e.target.value)} placeholder={t('Search English or Urdu','انگریزی یا اردو میں تلاش کریں')} aria-label={t('Search signs','اشارے تلاش کریں')}/></label>
    <div className="entries">{results.map(s=><button key={s.id} aria-pressed={s===current} onClick={()=>pick(s.index)}>
     <span lang="en">{s.name}</span><span lang="ur" dir="rtl">{s.ur}</span></button>)}</div>
   </div>
   {current?<article>
    <div className="lessonHead"><h2 lang="en">{current.name}</h2><span lang="ur" dir="rtl">{current.ur}</span></div>
    <GuideClip index={current.index} key={current.id}/>
    <div className="lessonFoot"><span><Check/>{t('Available with camera','کیمرے کے لیے دستیاب')}</span>
    <a href={current.url} target="_blank" rel="noreferrer">{t('PSL dictionary video','اشارے کی ویڈیو')} <ExternalLink/></a></div>
   </article>:<p role="status">{t('No matching signs.','کوئی اشارہ نہیں ملا۔')}</p>}
  </div>
 </section>
}
export function About(){
 const {t}=usePrefs()
 return <section className="page about">
  <h1>{t('About Gesture','جیسچر کا تعارف')}</h1>
  <p>{t('Gesture is an AI-powered communication platform that interprets Pakistan Sign Language in real time and transforms recognized signs into meaningful bilingual text and speech.','جیسچر مصنوعی ذہانت کی مدد سے پاکستانی اشاروں کی زبان کے اشارے فوراً پہچان کر انہیں انگریزی اور اردو میں تحریری اور صوتی پیغامات میں بدلتا ہے۔')}</p>
  <h2>{t('Signing with Gesture','جیسچر کے ساتھ گفتگو')}</h2>
  <p>{t('Learn PSL lists the 40 signs the camera recognizes. Pause briefly between signs and check each message before sharing. Gesture can make mistakes and cannot interpret unrestricted PSL or replace an interpreter.','اشارے سیکھیں میں وہ ۴۰ اشارے دیکھیں جو کیمرہ پہچان سکتا ہے۔ اشاروں کے درمیان مختصر وقفہ دیں اور پیغام دکھانے سے پہلے اسے جانچیں۔ جیسچر سے غلطی ہو سکتی ہے۔ یہ ہر طرح کی گفتگو نہیں سمجھ سکتا اور ترجمان کا متبادل نہیں ہے۔')}</p>
  <h2>{t('Accessibility','رسائی')}</h2>
  <p>{t('Choose text and speech languages separately. Open a message in full screen or use Settings to enlarge text, increase contrast, reduce motion or adjust speech speed.','تحریر اور آواز کی زبان الگ الگ منتخب کریں۔ پیغام پوری سکرین پر دیکھیں۔ ترتیبات میں متن بڑا کریں، رنگوں کا تضاد بڑھائیں یا حرکت اور آواز کی رفتار بدلیں۔')}</p>
  <h2>{t('Privacy','رازداری')}</h2>
  <p>{t('Camera frames stay on your device. Compose sends reviewed signs to our server and relevant meanings and examples to Groq when available. Urdu playback can send approved wording to ElevenLabs. Gesture saves preferences and the selected tracking setup in this browser. Diagnostic recording is optional and local.','کیمرے کی ویڈیو آپ کے آلے پر رہتی ہے۔ پیغام بناتے وقت منتخب اشارے سرور کو اور متعلقہ معنی اور مثالیں گروک کو بھیجی جا سکتی ہیں۔ اردو سننے پر منظور شدہ عبارت الیون لیبز کو بھیجی جا سکتی ہے۔ جیسچر براؤزر میں آپ کی ترجیحات اور کیمرے کی ترتیبات محفوظ کرتا ہے۔ آزمائشی ریکارڈنگ اختیاری اور مقامی ہے۔')}</p>
  <h2>{t('Credits and licensing','حوالہ جات اور لائسنس')}</h2>
  <p>{t('Training examples come from Mohib Ullah Khan Sherwani and the SignSpeak team under Apache 2.0. Dictionary videos belong to their publishers. Independent PSL review is pending.','تربیتی نمونے محب اللہ خان شیروانی اور سائن اسپیک ٹیم سے اپاچی ۲ کے تحت لیے گئے ہیں۔ ویڈیوز کے حقوق ان کے مالکان کے پاس ہیں۔ اشاروں کی زبان کے ماہرین سے آزادانہ جائزہ باقی ہے۔')}</p>
  <a href="https://elevenlabs.io/" rel="noreferrer" target="_blank">{t('Cloud speech by elevenlabs.io · noncommercial use','آن لائن آواز از elevenlabs.io · غیر تجارتی استعمال')} <ArrowUpRight/></a>
  <div className="links"><a href="https://huggingface.co/datasets/mohibkhansherwani/DynamicWordLevelPakistanSignLanguageDataset" target="_blank" rel="noreferrer">SignSpeak V2 <ArrowUpRight/></a>
   <a href="https://psl.org.pk/dictionary" target="_blank" rel="noreferrer">{t('PSL dictionary','اشاروں کی لغت')} <ArrowUpRight/></a>
   <a href="/runtime/notices.txt" target="_blank" rel="noreferrer">{t('Licenses','لائسنس')} <ArrowUpRight/></a></div>
 </section>
}
