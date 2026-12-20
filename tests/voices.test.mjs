import {test} from 'node:test'
import assert from 'node:assert/strict'
import {resolveVoice,waitForVoice} from '../src/voices.mjs'
import {fragments,recordings,retrieve,catalog} from '../src/lexicon.mjs'
import {validate,join,canJoin,matchesProof,proof} from '../src/grammar.mjs'
const voice=(name,lang='en-US',localService=true)=>({name,lang,localService})
const mark=voice('Microsoft Mark'),david=voice('Microsoft David Desktop'),zira=voice('Microsoft Zira'),sam=voice('Samantha'),anon=voice('Default')
const pak=voice('System','ur_PK'),other=voice('Urdu','ur-IN')
test('resolve exact preferences, known device substitutes and unknown characteristics',()=>{
 const pool=[mark,anon,david,sam,zira]
 assert.equal(resolveVoice(pool,'en','david').voice,david)
 assert.equal(resolveVoice(pool,'en','zira').voice,zira)
 assert.equal(resolveVoice([other,mark,sam],'en','zira').voice,sam)
 assert.equal(resolveVoice([sam,mark],'en','david').voice,mark)
 assert.deepEqual(resolveVoice([anon,other],'en','zira'),{voice:anon,matched:false})
 assert.equal(resolveVoice([voice('Zira','en-US',false),other],'en','zira').voice,undefined)
})
test('Urdu is local Pakistani first, another Urdu dialect second, never English',()=>{
 assert.equal(resolveVoice([david,other,pak],'ur').voice,pak)
 assert.equal(resolveVoice([david,other],'ur').voice,other)
 assert.equal(resolveVoice([david,voice('Online','ur-PK',false)],'ur').voice,undefined)
})
test('a delayed voiceschanged event can supply the preferred voice',async()=>{
 const synth=new EventTarget()
 synth.getVoices=()=>[mark]
 const ctrl=new AbortController()
 const task=waitForVoice(synth,'en','zira',ctrl.signal)
 synth.getVoices=()=>[mark,zira]
 synth.dispatchEvent(new Event('voiceschanged'))
 assert.equal((await task).voice,zira)
 assert.equal((await waitForVoice(synth,'ur','david',ctrl.signal,2)).voice,undefined)
})
test('all allowed coordinated messages have exact words in offline clip order',()=>{
 let checked=0
 for(const a of catalog)for(const b of catalog){
  if(!canJoin(a,b))continue
  for(const f of a.forms)for(const g of b.forms)for(const result of join(a,b,f,g)){
   assert(validate([a,b],[result],[['e1','e2']]))
   result.forEach((text,i)=>{
    const pieces=fragments(text,i)
    assert.equal(pieces.join(' '),text)
    assert(pieces.every(piece=>recordings[i].includes(piece)))
   })
   checked++
  }
 }
 assert(checked>100)
})
test('legitimate mixed-script names and digits require exact evidence',()=>{
 const pair=['Ali 24','علی 24']
 const ctx=[{forms:[pair],ids:['fixture']}]
 assert(validate(ctx,[pair],[['e1']]))
 assert(!validate(ctx,[['Ali 24','علی 42']],[['e1']]))
 assert(!validate(ctx,[pair],[['e1','e1']]))
 const expected=proof(['water'],retrieve(['water']),false)
 assert(!matchesProof({...expected,signIds:['help']},expected))
 assert(!matchesProof({...expected,evidenceIds:['e9']},expected))
})
