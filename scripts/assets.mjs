import { mkdirSync,copyFileSync,readFileSync,writeFileSync,readdirSync } from 'node:fs'
const mp='node_modules/@mediapipe/holistic', ort='node_modules/onnxruntime-web/dist'
mkdirSync('public/runtime',{recursive:true})
const notices=['Gesture · Derived classifier and 40 mirrored landmark examples from PakistanSignLanguageDatasetV2.zip, Mohib Ullah Khan Sherwani and the SignSpeak team, Apache 2.0. https://huggingface.co/datasets/mohibkhansherwani/DynamicWordLevelPakistanSignLanguageDataset',
 'Geist by the Geist Project Authors (OFL 1.1).',readFileSync('public/fonts/geist-OFL.txt','utf8'),
 'Offline synthetic audio generated at build time with eSpeak NG via @echogarden/espeak-ng-emscripten (GPL-3.0 build tool). https://github.com/echogarden-project/espeak-ng-emscripten',
 'MediaPipe Holistic, Google, Apache 2.0. WebGL initialization modified for Gesture. https://github.com/google-ai-edge/mediapipe',
 readFileSync('models/Apache-2.0.txt','utf8'),
 'ONNX Runtime Web, Copyright (c) Microsoft Corporation. All rights reserved. MIT License. https://github.com/microsoft/onnxruntime',
 readFileSync('models/onnxruntime-LICENSE.txt','utf8'),
 ...['react','react-dom','scheduler','lucide-react','@fontsource-variable/manrope','@fontsource/noto-nastaliq-urdu'].map(pkg=>pkg+'\n'+readFileSync('node_modules/'+pkg+'/LICENSE','utf8'))]
writeFileSync('public/runtime/notices.txt',notices.join('\n\n'))
for(const name of readdirSync(mp)){
 if(/^(holistic.*\.(js|binarypb|data|wasm)|pose_landmark_full.tflite)$/.test(name))copyFileSync(mp+'/'+name,'public/runtime/'+name)
}
// Holistic 0.5.1675471629 stores the input texture GL context only in its DOM branch.
// Mirror that assignment for its OffscreenCanvas branch, without changing the graph.
const glue=readFileSync(mp+'/holistic.js','utf8')
const binding='a.i.GL.makeContextCurrent(f);p.h=4'
if(!glue.includes(binding))throw Error('Review the pinned Holistic worker GL fix')
writeFileSync('public/runtime/holistic.js','// Modified for Gesture: use Emscripten majorVersion and bind the GL texture context in workers.\n'+glue.replace('alpha:!1,ua:"undefined"','alpha:!1,majorVersion:"undefined"').replace(binding,
 'a.i.GL.makeContextCurrent(f);a.K=a.m.getContext("webgl2")||a.m.getContext("webgl");p.h=4'))
for(const name of ['ort.wasm.min.js','ort-wasm-simd-threaded.wasm','ort-wasm-simd-threaded.mjs'])copyFileSync(ort+'/'+name,'public/runtime/'+name)
// Vite fingerprints the active ONNX weights and bundles their matching spec.
copyFileSync('models/examples.bin','public/runtime/examples.bin')
writeFileSync('public/runtime/features.js',readFileSync('src/features.js','utf8')+'\nself.GestureFeatures={segment,views,chooseResult,pack};\n')
