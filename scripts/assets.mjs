import {loadWeights} from '../src/weights.mjs'
import { mkdirSync,copyFileSync,readFileSync,writeFileSync,readdirSync } from 'node:fs'
const mp='node_modules/@mediapipe/holistic', ort='node_modules/onnxruntime-web/dist'
// Bump this directory when changing the pinned browser runtimes or their glue.
const vision='public/runtime/vision-v1/'
mkdirSync(vision,{recursive:true})
const notices=['Gesture · Derived classifier and 40 mirrored landmark examples from PakistanSignLanguageDatasetV2.zip, Mohib Ullah Khan Sherwani and the SignSpeak team, Apache 2.0. https://huggingface.co/datasets/mohibkhansherwani/DynamicWordLevelPakistanSignLanguageDataset',
 'Geist by the Geist Project Authors (OFL 1.1).',readFileSync('public/fonts/geist-OFL.txt','utf8'),
 'Offline synthetic audio generated at build time with eSpeak NG via @echogarden/espeak-ng-emscripten (GPL-3.0 build tool). https://github.com/echogarden-project/espeak-ng-emscripten',
 'MediaPipe Holistic, Google, Apache 2.0. WebGL initialization and model loading modified for Gesture. https://github.com/google-ai-edge/mediapipe',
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
// Vite fingerprints the active ONNX weights and bundles their matching spec.
copyFileSync('models/examples.bin','public/runtime/examples.bin')
writeFileSync('public/runtime/features.js',readFileSync('src/features.js','utf8')+'\nself.loadWeights='+loadWeights.toString()+';\n'+'\nself.GestureFeatures={segment,views,chooseResult,pack};\n')
