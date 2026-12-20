// Original open hand. Sample an implicit surface offline and join intersected
// cells with indexed quads. The runtime only uploads the packed buffers.
import {mkdirSync,writeFileSync} from 'node:fs'
import joints from '../src/joints.json' with {type:'json'}
const clamp=n=>Math.max(0,Math.min(1,n))
const mix=(a,b,t)=>a+(b-a)*t
const unite=(a,b,k)=>Math.min(a,b)-k*.25*clamp(1-Math.abs(a-b)/k)**2
const shapes=[]
function volume(a,b,r,s,depth,blend,bone=0){
 const [x,y,z]=a,dx=b[0]-x,dy=b[1]-y,dz=b[2]-z
 const l=dx*dx+dy*dy+dz*dz
 shapes.push((u,v,w)=>{
  const h=clamp(((u-x)*dx+(v-y)*dy+(w-z)*dz)/l)
  const d=Math.sqrt((u-x-h*dx)**2+(v-y-h*dy)**2+((w-z-h*dz)/depth)**2)
  return d-mix(r,s,h)
 })
 Object.assign(shapes.at(-1),{blend,bone})
}
volume([166,1200,-68],[389,812,0],164,101,.73,25)
volume([389,809,0],[518,595,-6],100,155,.48,32)
volume([410,577,5],[652,659,2],65,71,.84,29)
volume([455,563,2],[605,600,-5],77,86,.71,23)
volume([383,718,38],[383,611,36],72,75,.64,23)
volume([467,773,26],[618,678,25],63,59,.61,26)
volume([409,723,16],[355,593,47],75,63,.78,21)
volume([366,614,30],[423,551,15],47,40,.67,19)
const sizes=[[60,45,39,36],[54,40,34,32],[55,42,35,33],[50,38,32,30],[41,31,27,25]]
for(let f=0;f<5;f++){
 const root=1+f*4,r=sizes[f]
 for(let j=0;j<3;j++){
  const a=joints[root+j],b=joints[root+j+1],bone=1+f*3+j
  const c=a.map((v,i)=>mix(v,b[i],j===0?.59:.54))
  volume(a,c,r[j],(r[j]+r[j+1])*.46,.93,j===0?21:7,bone)
  volume(c,b,(r[j]+r[j+1])*.46,r[j+1],.93,5,bone)
 }
}
function field(x,y,z,tag=false){
 let d=10000,best=d,id=0
 for(const s of shapes){
  const v=s(x,y,z)
  if(v<best){best=v;id=s.bone}
  d=unite(d,v,s.blend)
 }
 return tag?id:d
}
const step=8,nx=124,ny=144,nz=46,total=nx*ny*nz
const stride=[1,nx,nx*ny]
const offsets=Array.from({length:8},(_,i)=>(i&1)+(i>>1&1)*nx+(i>>2)*nx*ny)
const samples=new Float32Array(total),cells=new Int32Array(total)
const vertices=[],faces=[]
for(let z=0,k=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++,k++)
 samples[k]=field(x*step,80+y*step,z*step-200)
for(let z=0;z<nz-1;z++)for(let y=0;y<ny-1;y++)for(let x=0;x<nx-1;x++){
 const k=x+nx*(y+ny*z)
 const inside=samples[k]<0
 if(offsets.every(o=>(samples[k+o]<0)===inside))continue
 const point=[0,0,0]
 let n=0
 for(let i=0;i<8;i++)for(let axis=0;axis<3;axis++){
  if(i&(1<<axis))continue
  const p=k+offsets[i],a=samples[p],b=samples[p+stride[axis]]
  if((a<0)===(b<0))continue
  for(let j=0;j<3;j++)point[j]+=axis===j?a/(a-b):((i>>j)&1)
  n++
 }
 const [u,v,w]=point.map((a,j)=>[0,80,-200][j]+step*([x,y,z][j]+a/n))
 const normal=[field(u+2,v,w)-field(u-2,v,w),field(u,v+2,w)-field(u,v-2,w),field(u,v,w+2)-field(u,v,w-2)]
 const mag=Math.hypot(...normal)||1
 cells[k]=vertices.length
 vertices.push([u,v,w,...normal.map(a=>a/mag),field(u,v,w,true)])
 for(let axis=0;axis<3;axis++){
  if((samples[k+stride[axis]]<0)===inside)continue
  const j=(axis+1)%3,h=(axis+2)%3
  if(![x,y,z][j]||![x,y,z][h])continue
  const a=cells[k],b=cells[k-stride[j]],c=cells[k-stride[j]-stride[h]],d=cells[k-stride[h]]
  faces.push(a,b,c,a,c,d)
 }
}
if(vertices.length>=65536)throw Error('mesh overflow')
const data=Buffer.alloc(4+vertices.length*10+faces.length*2)
data.writeUInt32LE(vertices.length)
let pos=4
for(const v of vertices){
 for(let i=0;i<3;i++){data.writeInt16LE(Math.round(v[i]*16),pos);pos+=2}
 for(let i=3;i<6;i++)data.writeInt8(Math.round(v[i]*127),pos++)
 data[pos++]=v[6]
}
for(const i of faces){data.writeUInt16LE(i,pos);pos+=2}
mkdirSync('public/c2',{recursive:true})
writeFileSync('public/c2/hand.bin',data)
console.log({vertices:vertices.length,triangles:faces.length/3,bytes:data.length})
