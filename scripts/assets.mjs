import {createHash} from 'node:crypto'
import {existsSync} from 'node:fs'
import {sampleLight,observeHands,resources} from '../src/measure.mjs'
import {handSlots} from '../src/hand-slots.mjs'
import {loadWeights} from '../src/weights.mjs'
import { mkdirSync,copyFileSync,readFileSync,writeFileSync,readdirSync } from 'node:fs'
const mp='node_modules/@mediapipe/holistic', ort='node_modules/onnxruntime-web/dist'
// Bump this directory when changing the pinned browser runtimes or their glue.
const vision='public/runtime/vision-v1/'
mkdirSync(vision,{recursive:true})
// Self-host the pinned Tasks Vision graph. No runtime calls to a CDN.
const tasks='node_modules/@mediapipe/tasks-vision/',destination='public/runtime/tasks-v1/'
mkdirSync(destination+'wasm',{recursive:true})
for(const name of ['vision_bundle.js','wasm/vision_wasm_internal.js','wasm/vision_wasm_internal.wasm']){
 copyFileSync(tasks+name,destination+name)
}
const filename=destination+'hand_landmarker.task'
const digest='fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1'
const verified=bytes=>createHash('sha256').update(bytes).digest('hex')===digest
if(!existsSync(filename)||!verified(readFileSync(filename))){
 const res=await fetch('https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',{signal:AbortSignal.timeout(120000)})
 if(!res.ok)throw Error('Hand Landmarker model download failed')
 const bytes=Buffer.from(await res.arrayBuffer())
 if(!verified(bytes))throw Error('Unexpected Hand Landmarker weights')
 writeFileSync(filename,bytes)
}
const notices=[readFileSync(tasks+'NOTICE','utf8'),readFileSync(tasks+'LICENSE','utf8'),
 'Gesture · Derived classifier and 40 mirrored landmark examples from PakistanSignLanguageDatasetV2.zip, Mohib Ullah Khan Sherwani and the SignSpeak team, Apache 2.0. https://huggingface.co/datasets/mohibkhansherwani/DynamicWordLevelPakistanSignLanguageDataset',
 'Geist by the Geist Project Authors (OFL 1.1).',readFileSync('public/fonts/geist-OFL.txt','utf8'),
 'Offline synthetic audio generated at build time with eSpeak NG via @echogarden/espeak-ng-emscripten (GPL-3.0 build tool). https://github.com/echogarden-project/espeak-ng-emscripten',
 'MediaPipe Hands and Holistic, Google, Apache 2.0. WebGL initialization and model loading modified for Gesture. https://github.com/google-ai-edge/mediapipe',
 readFileSync('models/Apache-2.0.txt','utf8'),
 'ONNX Runtime Web, Copyright (c) Microsoft Corporation. All rights reserved. MIT License. https://github.com/microsoft/onnxruntime',
 readFileSync('models/onnxruntime-LICENSE.txt','utf8'),
 ...['react','react-dom','scheduler','lucide-react','@fontsource-variable/manrope','@fontsource/noto-nastaliq-urdu'].map(pkg=>pkg+'\n'+readFileSync('node_modules/'+pkg+'/LICENSE','utf8'))]
writeFileSync('public/runtime/notices.txt',notices.join('\n\n'))
for(const name of readdirSync(mp)){
 if(/^(holistic.*\.(js|binarypb|data|wasm)|pose_landmark_full.tflite)$/.test(name))copyFileSync(mp+'/'+name,vision+name)
}
// Holistic 0.5.1675471629 stores the input texture GL context only in its DOM branch.
// Mirror that assignment for its OffscreenCanvas branch, without changing the graph.
const glue=readFileSync(mp+'/holistic.js','utf8')
const binding='a.i.GL.makeContextCurrent(f);p.h=4'
const download='fetch(c).then'
if(!glue.includes(binding)||glue.split(download).length!==2||glue.split('fetch(f)').length!==2)throw Error('Review pinned Holistic worker hooks')
// Let the worker supply a verified package while the WASM compiles.
const loader='holistic_solution_packed_assets_loader.js'
const packed=readFileSync(mp+'/'+loader,'utf8')
const xhr='var xhr = new XMLHttpRequest();'
if(!packed.includes(xhr))throw Error('Review the pinned package loader')
writeFileSync(vision+loader,'// Modified for Gesture: use preloaded model bytes when available.\n'+packed.replace(xhr,
 'if(Module.gesturePackage){Module.gesturePackage.then(callback,errback);return;} '+xhr))
writeFileSync(vision+'holistic.js','// Modified for Gesture: reuse worker downloads, use Emscripten majorVersion and bind the worker GL texture context.\n'+glue
 .replace(download,'(self.gesturePreload?.get(c) || fetch(c)).then')
 .replace('fetch(f)','(self.gesturePreload?.get(f) || fetch(f))')
 .replace('alpha:!1,ua:"undefined"','alpha:!1,majorVersion:"undefined"').replace(binding,
 'a.i.GL.makeContextCurrent(f);a.K=a.m.getContext("webgl2")||a.m.getContext("webgl");p.h=4'))
for(const name of ['ort.wasm.min.js','ort-wasm-simd-threaded.wasm','ort-wasm-simd-threaded.mjs'])copyFileSync(ort+'/'+name,vision+name)
// The optional pose-independent tracker uses the identical full landmark model.
const hands='node_modules/@mediapipe/hands/',target='public/runtime/hands-v1/'
mkdirSync(target,{recursive:true})
const full=readFileSync(hands+'hand_landmark_full.tflite')
if(!readFileSync(mp+'/holistic_solution_packed_assets.data').includes(full))throw Error('Review landmark model compatibility')
for(const name of readdirSync(hands)){
 if(/^(hands_solution_.*\.(js|data|wasm)|hands\.binarypb|hand_landmark_full\.tflite)$/.test(name))copyFileSync(hands+name,target+name)
}
const source=readFileSync(hands+'hands.js','utf8')
const bind='a.i.GL.makeContextCurrent(g);p.h=4'
const imports='d=b.filter(function(n){return void 0===n.simd||n.simd&&c||!n.simd&&!c})'
if(!source.includes(bind)||!source.includes(imports))throw Error('Review Hands worker GL binding')
writeFileSync(target+'hands.js','// Modified for Gesture: load TFLite as data and bind the worker GL texture context.\n'+
 // The worker's original importScripts list includes a binary TFLite model.
 // Exclude data entries as in the DOM path. modelComplexity loads the bytes.
 source.replace(imports,'d=b.filter(function(n){return !n.data&&(void 0===n.simd||n.simd&&c||!n.simd&&!c)})')
 .replace('alpha:!1,ua:"undefined"','alpha:!1,majorVersion:"undefined"').replace(bind,
 'a.i.GL.makeContextCurrent(g);a.K=a.m.getContext("webgl2")||a.m.getContext("webgl");p.h=4'))
// Vite fingerprints the active ONNX weights and bundles their matching spec.
copyFileSync('models/examples.bin','public/runtime/examples.bin')
writeFileSync('public/runtime/features.js',readFileSync('src/features.js','utf8')+[sampleLight,observeHands,resources].map(fn=>'\nself.'+fn.name+'='+fn.toString()+';').join('')+'\nself.loadWeights='+loadWeights.toString()+';\nself.handSlots='+handSlots.toString()+';\nself.GestureFeatures={segment,views,chooseResult,pack};\n')

// V1.0.1's worker expects the original Holistic loader, GL binding and
// feature exports. Keep those files separate from the mobile preload hooks.
{
mkdirSync('public/runtime/desktop-v101',{recursive:true})
for(const name of readdirSync(mp)){
 if(/^(holistic.*\.(js|binarypb|data|wasm)|pose_landmark_full.tflite)$/.test(name))copyFileSync(mp+'/'+name,'public/runtime/desktop-v101/'+name)
}
// Holistic 0.5.1675471629 stores the input texture GL context only in its DOM branch.
// Mirror that assignment for its OffscreenCanvas branch, without changing the graph.
const glue=readFileSync(mp+'/holistic.js','utf8')
const binding='a.i.GL.makeContextCurrent(f);p.h=4'
if(!glue.includes(binding))throw Error('Review the pinned Holistic worker GL fix')
writeFileSync('public/runtime/desktop-v101/holistic.js','// Modified for Gesture: use Emscripten majorVersion and bind the GL texture context in workers.\n'+glue.replace('alpha:!1,ua:"undefined"','alpha:!1,majorVersion:"undefined"').replace(binding,
 'a.i.GL.makeContextCurrent(f);a.K=a.m.getContext("webgl2")||a.m.getContext("webgl");p.h=4'))
for(const name of ['ort.wasm.min.js','ort-wasm-simd-threaded.wasm','ort-wasm-simd-threaded.mjs'])copyFileSync(ort+'/'+name,'public/runtime/desktop-v101/'+name)
writeFileSync('public/runtime/desktop-v101/features.js',readFileSync('src/features.js','utf8')+'\nself.GestureFeatures={segment,views,chooseResult,pack};\n')
}
