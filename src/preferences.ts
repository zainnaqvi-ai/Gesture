import {createContext,useContext,useEffect,useState} from 'react'
import type {Language} from './speech'
export type Prefs={ui:Language;text:Language;speech:Language;appearance:'light'|'dark'|'contrast';large:boolean;reduce:boolean;rate:number;voices:Record<Language,string>}
const initial:Prefs={ui:'en',text:'en',speech:'en',appearance:'light',large:false,reduce:false,rate:1,voices:{en:'david',ur:'sarah'}}
function restored(){
 try{
  const p=JSON.parse(localStorage.getItem('gesture:preferences')||'{}')
  const valid={...initial}
  for(const k of ['ui','text','speech'] as const)if(p[k]==='ur')valid[k]='ur'
  if(['dark','contrast'].includes(p.appearance))valid.appearance=p.appearance
  if(p.rate>=.6&&p.rate<=1.5)valid.rate=Number(p.rate)
  if(/\bzira\b/i.test(String(p.voices?.en)))valid.voices={en:'zira',ur:'sarah'}
  return {...valid,reduce:p.reduce===true,large:p.large===true}
 }catch{return initial}
}
export function usePreferences(){
 const [prefs,set]=useState<Prefs>(restored)
 const motion=matchMedia('(prefers-reduced-motion: reduce)')
 const [reduced,reduce]=useState(motion.matches)
 useEffect(()=>{const sync=()=>reduce(motion.matches);motion.addEventListener('change',sync);return ()=>motion.removeEventListener('change',sync)},[])
 useEffect(()=>{
  const root=document.documentElement
  root.dir=prefs.ui==='ur'?'rtl':'ltr';root.lang=prefs.ui;root.dataset.theme=prefs.appearance
  root.classList.toggle('large',prefs.large);root.classList.toggle('reduce',prefs.reduce||reduced)
  try{localStorage.setItem('gesture:preferences',JSON.stringify(prefs))}catch{}
 },[prefs,reduced])
 return {prefs,reduced:reduced||prefs.reduce,change:(patch:Partial<Prefs>)=>set(p=>({...p,...patch})),t:(en:string,ur:string)=>prefs.ui==='ur'?ur:en}
}
export const Preferences=createContext<ReturnType<typeof usePreferences>>(null!)
export const usePrefs=()=>useContext(Preferences)
