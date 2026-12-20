const links=[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[0,17]]
export function skeleton(c:HTMLCanvasElement,row:Float32Array){
 const ctx=c.getContext('2d')!,w=c.width,h=c.height
 ctx.clearRect(0,0,w,h)
 for(let m=0;m<2;m++){
  const offset=m*63
  if(!row.subarray(offset,offset+63).some(Boolean))continue
  const xy=(i:number):[number,number]=>[row[offset+3*i]*w,row[offset+3*i+1]*h]
  ctx.strokeStyle='#67f2d5';ctx.lineWidth=w/260;ctx.shadowColor='#061935';ctx.shadowBlur=0
  for(const link of links){ctx.beginPath();for(const i of link)ctx.lineTo(...xy(i));ctx.stroke()}
  ctx.fillStyle=ctx.strokeStyle
  for(let i=0;i<21;i++){ctx.beginPath();ctx.arc(...xy(i),w/190,0,Math.PI*2);ctx.fill();ctx.stroke()}
 }
}
