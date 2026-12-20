import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {test} from 'node:test'
const css=readFileSync(new URL('../src/style.css',import.meta.url),'utf8')
function luminance(hex){
 const rgb=hex.length===3?Array.from(hex,c=>c+c):hex.match(/../g)
 const [r,g,b]=rgb.map(c=>parseInt(c,16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
 return .2126*r+.7152*g+.0722*b
}
const art=readFileSync(new URL('../src/art.css',import.meta.url),'utf8')
for(const mode of ['b','c'])for(const theme of ['light','dark','contrast']){
 test('Text, icons, boundaries and keyboard focus contrast in '+mode+' '+theme,()=>{
  let rule=css.split('\n').find(s=>s.startsWith(theme==='light'?':root{':':root[data-theme='+theme+']'))
  if(mode==='c')rule+=' '+art.split(theme==='light'?'html[data-visual=c]{':'&[data-theme='+theme+']{')[1].split(/&|}/)[0]
  const colors=Object.fromEntries([...rule.matchAll(/--(\w+):#(\w+)/g)].map(([,name,hex])=>[name,luminance(hex)]))
  function check(a,b,min){
   const ratio=(Math.max(colors[a],colors[b])+.05)/(Math.min(colors[a],colors[b])+.05)
   assert(ratio>=min,[theme,a,b,ratio].join(' '))
   return Number(ratio.toFixed(2))
  }
  const text=theme==='contrast'?7:4.5
  const ratios=['ink','muted','accent'].flatMap(a=>['bg','surface','wash'].map(b=>check(a,b,text)))
  console.log(theme,{minText:Math.min(...ratios),body:check('ink','bg',text),muted:check('muted','bg',text),
   primary:check('on','primary',text),focus:check('focus','bg',3),boundary:check('muted','surface',3)})
 })
}
