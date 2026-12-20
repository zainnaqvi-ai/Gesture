import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readdirSync,readFileSync} from 'node:fs'

test('V1 camera-only surface and input paths',()=>{
 const files=['index.html','public/tracker.js',...readdirSync('src').filter(n=>/\.(tsx?|mjs)$/.test(n)).map(n=>'src/'+n)]
 const source=path=>readFileSync(path,'utf8')
 for(const f of files){
  assert.doesNotMatch(source(f),/\bupload\w*\b|ویڈیو اپ لوڈ|type\s*=\s*['"]file|FileReader|showOpenFilePicker|onDrop\s*=|DataTransfer/i,f)
 }
 assert.match(source('src/Studio.tsx'),/getUserMedia/)
 assert.match(source('src/Capture.tsx'),/v\.srcObject=stream/)
})
