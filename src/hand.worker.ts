// Welcome only. Offscreen WebGL2 renders the packed hand directly into
// transferable frames. Neither shader compilation nor readback runs on the UI.
import joints from './joints.json'

const vertex=`#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in vec3 norm;
layout(location=2) in float bone;
uniform vec4 joint[16],pose[16];
uniform vec2 look;
uniform float scale;
uniform int layer;
out vec3 N,P,local;
out float depth;
void main(){
 int b=int(bone);
 vec4 root=joint[b], move=pose[b];
 vec2 dir=vec2(root.w,move.w);
 float angle=length(dir);
 vec3 axis=vec3(dir/max(.0001,angle),0.);
 mat3 K=mat3(0.,0.,-axis.y, 0.,0.,axis.x, axis.y,-axis.x,0.);
 mat3 R=mat3(1.)+sin(angle)*K+(1.-cos(angle))*K*K;
 local=pos;
 vec3 p=R*(pos-root.xyz)+root.xyz+move.xyz-vec3(540.,580.,0.);
 vec2 c=cos(look),s=sin(look);
 mat3 view=mat3(c.x,0.,-s.x,0.,1.,0.,s.x,0.,c.x)*mat3(1.,0.,0.,0.,c.y,s.y,0.,-s.y,c.y);
 N=view*R*norm;
 P=view*p;
 float w=1.-P.z/2250.;
 gl_Position=vec4(P.xy/vec2(540.,-580.),-P.z*.002,w);
 depth=norm.x;
 gl_PointSize=scale*(mod(norm.x,4.)==0.?31.:21.)/w;
}`
const fragment=`#version 300 es
precision highp float;
in vec3 N,P,local;
in float depth;
uniform int layer;
uniform float time;
out vec4 color;
// Gentle palmar folds in bind space, following the thenar eminence and
// the transverse arch. Attenuate across the back and the ends of each fold.
float fold(vec2 p,vec2 a,vec2 b,float bend){
 vec2 ab=b-a;
 float t=clamp(dot(p-a,ab)/dot(ab,ab),0.,1.);
 float d=dot(p-mix(a,b,t),normalize(vec2(-ab.y,ab.x)))-bend*4.*t*(1.-t);
 return (exp(-.1*d*d)-.55*exp(-.12*(d-4.)*(d-4.)))*sin(3.14159*t);
}
void main(){
 float beat=mod(time,4.8);
 float rank=depth<.5?0.:mod(depth-1.,4.)+1.;
 float wave=2.*exp(-9.*pow(abs(beat-.25*rank-.2),2.))-1.;
 if(layer>0){
  if(layer==1){color=vec4(.90,.83,1.,.67+.24*wave);return;}
  float r=length(gl_PointCoord-.5)*2.;
  float pin=1.-smoothstep(.30,.45,r);
  float ring=smoothstep(.62,.76,r)*(1.-smoothstep(.8,.96,r));
  color=vec4(mix(vec3(.80,.68,1.),vec3(1.),pin),max(pin*(.85+.15*wave),ring*(.68+.32*wave)));
  return;
 }
 vec3 n=normalize(N);
 vec3 eye=normalize(vec3(0.,0.,2250.)-P);
 vec3 light=normalize(vec3(-.76+.19*sin(time*.54),-.87,.47));
 vec3 fill=normalize(vec3(.66,.45,.43));
 float key=max(.0,dot(n,light)), wrap=max(.0,dot(n,fill));
 float fres=pow(1.-clamp(dot(n,eye),0.,1.),2.4);
 float rim=max(0.,dot(n,normalize(vec3(.85,-.27,-.3))));
 vec3 r=reflect(-eye,n);
 float band=exp(-18.*abs(r.y+.36*r.x+.36+.08*cos(time*.67)));
 float spec=pow(max(0.,dot(normalize(eye+light),n)),36.);
 vec3 ink=vec3(.038,.021,.105)+vec3(.206,.128,.365)*max(n.z,0.);
 ink+=vec3(.72,.673,.83)*pow(key,1.38)+vec3(.22,.145,.33)*pow(wrap,2.);
 ink+=vec3(.33,.29,.44)*spec+vec3(.145,.129,.21)*band;
 ink+=vec3(.46,.37,.66)*fres+vec3(.73,.47,.87)*pow(rim,1.75);
 float contour=sin((local.y+.38*local.x+.35*local.z)*.72);
 float lines=fold(local.xy,vec2(391,538),vec2(421,773),-71.)
   +fold(local.xy,vec2(398,542),vec2(611,683),7.)
   +fold(local.xy,vec2(495,565),vec2(684,693),24.)
   +.6*fold(local.xy,vec2(306,751),vec2(456,838),16.);
 ink-=.083*lines*smoothstep(10.,55.,local.z);
 ink+=.019*contour*(1.-smoothstep(2.,7.,fwidth(local.y)));
 ink*=1.-.16*smoothstep(880.,1130.,local.y);
 color=vec4(ink,1.);
}`
type Vec=number[]
const scope=self as unknown as {postMessage:(data:ImageBitmap|null,transfer?:Transferable[])=>void}
let x=0,y=0,playing=true,draw:((t:number)=>void)|undefined
async function start(size:number){
 const data=await fetch('/c2/hand.bin').then(r=>{if(!r.ok)throw Error();return r.arrayBuffer()})
 const count=new DataView(data).getUint32(0,true)
 const canvas=new OffscreenCanvas(size,Math.round(size*1160/1080))
 const context=canvas.getContext('webgl2',{alpha:true,antialias:true,depth:true,powerPreference:'low-power'})
 if(!context)throw Error()
 const gl=context
 const program=gl.createProgram()!
 for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const){
  const shader=gl.createShader(type)!
  gl.shaderSource(shader,src);gl.compileShader(shader);gl.attachShader(program,shader);gl.deleteShader(shader)
 }
 gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('shader')
 gl.useProgram(program)
 const uniform=(name:string)=>gl.getUniformLocation(program,name)
 const time=uniform('time'),layer=uniform('layer'),view=uniform('look'),joint=uniform('joint[0]'),pose=uniform('pose[0]')
 gl.uniform1f(uniform('scale'),size/1080)
 const surface=gl.createVertexArray(),graph=gl.createVertexArray()
 function buffer(data:ArrayBufferView,index=false){
  const target=index?gl.ELEMENT_ARRAY_BUFFER:gl.ARRAY_BUFFER
  gl.bindBuffer(target,gl.createBuffer());gl.bufferData(target,data as Uint8Array<ArrayBuffer>,gl.STATIC_DRAW)
 }
 gl.bindVertexArray(surface)
 // Quantized positions are expanded once for the shared projection.
 const unpack=new DataView(data,4)
 const verts=new Float32Array(count*7)
 for(let i=0;i<count;i++){
  const j=i*10
  for(let k=0;k<3;k++){
   verts[i*7+k]=unpack.getInt16(j+k*2,true)/16
   verts[i*7+k+3]=unpack.getInt8(j+6+k)/127
  }
  verts[i*7+6]=unpack.getUint8(j+9)
 }
 const config=()=>{
  for(let i=0;i<3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i===2?1:3,gl.FLOAT,false,28,i*12)}
 }
 buffer(verts);config()
 const indices=new Uint16Array(data,4+count*10)
 buffer(indices,true)
 gl.bindVertexArray(graph)
 const links=[0,1,0,5,0,17,5,9,9,13,13,17]
 const pins=joints.flatMap(([u,v,w],i)=>{
  const digit=Math.floor((i-1)/4),segment=(i-1)%4
  if(i&&segment<3)links.push(i,i+1)
  return [u,v,w+(i===0?65:34),i,0,1,i?1+digit*3+Math.min(2,segment):0]
 })
 buffer(new Float32Array(pins));config();buffer(new Uint16Array(links),true)
 const origins=new Float32Array(64),offsets=new Float32Array(64)
 let yaw=0,pitch=0
 draw=ms=>{
  if(gl.isContextLost())throw Error()
  const t=ms*.001
  yaw+=(x*.277+.055*Math.sin(t*.52)-yaw)*.14
  pitch+=(y*.171+.028*Math.sin(t*.88)-pitch)*.14
  gl.uniform2f(view,yaw,pitch);gl.uniform1f(time,t)
  // Forward kinematics. Bend each segment toward the palm around a
  // transverse axis, propagating the transformed tip into the next joint.
  for(let f=0;f<5;f++){
   let delta:Vec=[0,0,0]
   const curl=.074+.064*Math.sin(t*.82+f*.84)+.033*x
   for(let j=0;j<3;j++){
    const a=joints[1+f*4+j],b=joints[2+f*4+j],index=(1+f*3+j)*4
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],len=Math.hypot(dx,dy)
    const angle=curl*[.28,.81,1.22][j],s=Math.sin(angle),c=Math.cos(angle)
    origins.set([...a,dy/len*angle],index)
    offsets.set([...delta,-dx/len*angle],index)
    const shift=(len*c-dz*s-len)/len
    delta=[delta[0]+dx*shift,delta[1]+dy*shift,delta[2]+len*s+dz*(c-1)]
   }
  }
  gl.uniform4fv(joint,origins);gl.uniform4fv(pose,offsets)
  gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
  gl.bindVertexArray(surface);gl.uniform1i(layer,0)
  gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0)
  gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
  gl.bindVertexArray(graph);gl.uniform1i(layer,1)
  gl.drawElements(gl.LINES,links.length,gl.UNSIGNED_SHORT,0)
  gl.uniform1i(layer,2);gl.drawArrays(gl.POINTS,0,joints.length)
  const image=canvas.transferToImageBitmap()
  scope.postMessage(image,[image])
 }
 if(playing)draw(performance.now())
}
self.onmessage=({data})=>{
 if(data.size){start(data.size).catch(()=>scope.postMessage(null));return}
 playing=data.playing
 x=data.x;y=data.y
 if(playing&&draw)try{draw(performance.now())}catch{scope.postMessage(null)}
}
