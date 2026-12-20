// Bake the existing C.2 mesh once, without its animated graph. SVG supplies the overlay.
import {chromium} from 'playwright-core'
import ts from 'typescript'
import {readFileSync,writeFileSync} from 'node:fs'
const source=readFileSync('src/hand.worker.ts','utf8')
 .replace("import joints from './joints.json'",'const joints='+readFileSync('src/joints.json','utf8'))
 .replace(/gl\.disable\(gl\.DEPTH_TEST\)[\s\S]+?const image=/,'const image=')
 .replace('draw(performance.now())','draw(0)')
const script=ts.transpile(source,{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage()
 await page.route('**/*',r=>{
  const path=new URL(r.request().url()).pathname
  if(path==='/c2/hand.bin')return r.fulfill({body:readFileSync('public/c2/hand.bin')})
  if(path==='/worker.js')return r.fulfill({contentType:'text/javascript',body:script})
  return r.fulfill({contentType:'text/html',body:'<!doctype html>'})
 })
 await page.goto('http://localhost/')
 const url=await page.evaluate(()=>new Promise((resolve,reject)=>{
  const worker=new Worker('/worker.js',{type:'module'})
  worker.onerror=()=>reject(Error('Worker failed'))
  worker.onmessage=({data})=>{
   if(!data)return reject(Error('WebGL unavailable'))
   const c=document.createElement('canvas')
   c.width=data.width;c.height=data.height
   c.getContext('2d').drawImage(data,0,0)
   resolve(c.toDataURL('image/webp',.91))
  }
  worker.postMessage({size:720})
 }))
 const bytes=Buffer.from(url.split(',')[1],'base64')
 if(bytes.length<4000||!url.startsWith('data:image/webp;'))throw Error('Check rendering')
 writeFileSync('src/hand-poster.webp',bytes)
 console.log(bytes.length,'poster bytes')
}finally{await browser.close()}
