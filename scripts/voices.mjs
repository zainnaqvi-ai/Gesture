// Development time only. No voice engine or external service is needed in the client.
import factory from '@echogarden/espeak-ng-emscripten'
import {recordings,audioFile} from '../src/lexicon.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
const engine=await factory(),synth=new engine.eSpeakNGWorker()
mkdirSync('public/runtime/voice',{recursive:true})
for(const [i,language] of ['en','ur'].entries()){
 const locale=language==='en'?'en-us':'ur'
 if(!synth.list_voices().some(v=>v.identifier.toLowerCase().endsWith('/'+locale))||synth.set_voice('',locale,0,0,0)!==0)throw Error('Missing '+locale)
 synth.set_rate(148)
 for(const [id,phrase] of recordings[i].entries()){
  const blocks=[]
  synth.synthesize(phrase,samples=>{blocks.push(Buffer.from(samples.buffer,samples.byteOffset,samples.byteLength));return 0})
  const data=Buffer.concat(blocks),n=data.length,h=Buffer.alloc(44)
  if(n<4000||!data.some(v=>v!==0))throw Error('Empty audio '+phrase)
  h.write('RIFF');h.writeUInt32LE(n+36,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16)
  h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);h.writeUInt32LE(synth.get_samplerate(),24)
  h.writeUInt32LE(synth.get_samplerate()*2,28);h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(n,40)
  writeFileSync('public/runtime/voice/'+audioFile(language,id),Buffer.concat([h,data]))
 }
 console.log(locale,recordings[i].length,'offline phrases')
}
