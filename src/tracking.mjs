export const loading={phase:'loading',hands:0,present:false,ready:false,reason:''}

// A lost hand keeps the segment open briefly. Never manufacture landmarks.
export function trackingState(publish){
 let state=loading,first=0,frames=0,positive=-Infinity
 function set(phase,hands=0,reason=''){
  if(phase!==state.phase||hands!==state.hands||reason!==state.reason){
   state={phase,hands,present:phase==='tracking'||phase==='lost',
    ready:!['loading','failed','ending'].includes(phase),reason}
   publish(state)
  }
  return state
 }
 return {
  get current(){return state},
  reset(phase='loading',reason=''){
   frames=first=0;positive=-Infinity
   return set(phase,0,reason)
  },
  frame(time,hands){
   if(state.phase==='failed'||state.phase==='ending')return state
   if(!frames)first=time
   if(++frames<3||time-first<120)return state
   if(hands){positive=time;return set('tracking',hands)}
   if(time-positive<280)return set('lost',state.hands)
   return set(state.ready?'none':'ready')
  }
 }
}
