function features(rows){
 const data=[],sum=[0,0,0,0],cnt=[0,0];
 for(const r of rows){
  const v=new Float64Array(136);
  for(let h=0;h<2;h++){
   let i=h*63;
   if(!r.subarray(i,i+63).some(Boolean))continue;
   const scale=Math.max(.02,Math.hypot(r[i+27]-r[i],r[i+28]-r[i+1]));
   for(let j=0;j<63;j++)v[i+j]=(r[i+j]-r[i+j%3])/scale;
   for(let j=0;j<2;j++){let k=h*2+j;sum[k]+=r[i+j]-.5;v[126+k]=5*(r[i+j]-.5)}
   cnt[h]++;v[134+h]=1.5;
  }
  if(v[134]||v[135])data.push(v)
 }
 const n=data.length,out=new Float32Array(952),avg=new Float64Array(136),ss=new Float64Array(136);
 if(n<6)return null;
 let a=0;
 for(let i=0;i<6;i++){
  let size=Math.floor(n/6)+(i<n%6);
  for(let j=0;j<size;j++){
   let v=data[a++];
   for(let k=0;k<4;k++)if(v[134+(k>>1)])v[130+k]=v[126+k]*2-10*sum[k]/cnt[k>>1];
   for(let k=0;k<136;k++){out[i*136+k]+=v[k]/size;avg[k]+=v[k]/n;ss[k]+=v[k]*v[k]/n}
  }
 }
 for(let k=0;k<136;k++)out[816+k]=2*Math.sqrt(Math.max(0,ss[k]-avg[k]*avg[k]));
 return out;
}
function pack(result){
 const row=new Float32Array(126);
 for(const [h,list] of [result.leftHandLandmarks,result.rightHandLandmarks].entries()){
  if(list?.length===21)list.forEach(({x,y,z},i)=>row.set([x,y,z],h*63+3*i))
 }
 return row;
}
function decode(scores,labels=spec.labels){
 let best=0;for(let k=1;k<scores.length;k++)if(scores[k]>scores[best])best=k;
 return {top:best,label:(labels[best]&&scores[best]>=spec.threshold)?labels[best]:'unknown',score:scores[best]}
}
// Keep the full set of competing classes. The practice prompt is never a model input.
const practice=['hello','assalam-o-alaikum','help','need'];
function tracked(r,h){return r.subarray(h*63,h*63+63).some(Boolean)}
function segment(rows){
 const positions=[];
 rows.forEach((r,i)=>{if(r.some(Boolean))positions.push(i)});
 // A stray frame left over from the previous pose is not a second sign.
 for(let i=2;i>0;i--)if(positions[i]-positions[i-1]>=5)positions.splice(0,i);
 for(let i=2;i>0;i--)if(positions.at(-i)-positions.at(-i-1)>=5)positions.splice(-i);
 const active=positions.map(i=>rows[i]);
 if(active.length<12)return {error:'coverage'};
 if(new Set(active.map(r=>r.join(','))).size<6)return {error:'frozen'};
 const span=rows.slice(positions[0],positions.at(-1)+1);
 let missing=0;
 for(const r of span){
  missing=r.some(Boolean)?0:missing+1;
  if(missing>=Math.max(3,Math.ceil(span.length*.18)))return {error:'gap'};
 }
 if(active.length<.65*span.length)return {error:'gap'};
 return {active}
}
function views(active){
 const k=Math.ceil(active.length*.8);
 const input=new Float32Array(3*952);
 [active,active.slice(0,k),active.slice(-k)].forEach((t,i)=>input.set(features(t),952*i));
 return input;
}
function chooseResult(active,S,scope){
 const labels=scope?Object.fromEntries(scope.map(s=>[s.slot,s.id])):spec.labels;
 const width=spec.width,full=S.subarray(0,width),best=decode(full,labels);
 const reject=reason=>({label:'unknown',reason,score:best.score});
 const floor=Math.max(spec.threshold,spec.thresholds?.[best.top]??0);
 if(!Number.isFinite(best.score)||best.score<floor)return reject('weak');
 if(scope?!scope.some(s=>s.id===best.label):!practice.includes(best.label))return reject('outside');
 const hands=scope?scope.find(s=>s.id===best.label).hands:(['need','help'].includes(best.label)?2:1);
 const right=active.filter(r=>tracked(r,1)),both=right.filter(r=>tracked(r,0));
 if(right.length<.65*active.length || (hands===2&&both.length<.55*active.length)||(hands===1&&both.length>.35*active.length))return reject('hands');
 if(best.label==='hello'){
  // Repeated lateral reversals resemble the archive's Goodbye examples.
  const path=Array.from({length:12},(_,i)=>right[Math.round(i*(right.length-1)/11)][90]);
  const extra=path.slice(1).reduce((sum,x,i)=>sum+Math.abs(x-path[i]),0)-Math.abs(path.at(-1)-path[0]);
  if(extra>.30)return reject('wave');
 }
 if(full.some((v,i)=>i!==best.top && v>best.score-.12))return reject('ambiguous');
 let supported=false;
 for(let i=1;i<=2;i++){
  const part=decode(S.subarray(i*width,(i+1)*width),labels);
  if(part.top!==best.top)return reject('unstable');
  if(part.label===best.label)supported=true;
 }
 if(!supported)return reject('unstable');
 return {...best,reason:'accepted'};
}
