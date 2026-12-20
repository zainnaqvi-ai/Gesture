import {defineConfig,loadEnv} from 'vite'
import {readFileSync} from 'node:fs'
import handler from './netlify/functions/compose.mjs'
import speech from './netlify/functions/speech.mjs'
function connect(server){
 for(const [path,handle] of [['/api/compose',handler],['/api/speech',speech]])server.middlewares.use(path,async(req,res)=>{
  try{
   const parts=[];let length=0
   for await(const p of req){length+=p.length;if(length>12000){res.writeHead(413);res.end();return}parts.push(p)}
   const response=await handle(new Request('http://localhost'+path+req.url,{method:req.method,headers:{'Content-Type':req.headers['content-type']||'','Sec-Fetch-Site':req.headers['sec-fetch-site']||''},body:req.method==='POST'?Buffer.concat(parts):undefined}))
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()))
  }catch{res.writeHead(500);res.end()}
 })
}
export default defineConfig(({mode})=>{
 const env=loadEnv(mode,process.cwd(),['GROQ_API_KEY','ELEVENLABS_API_KEY'])
 for(const k of ['GROQ_API_KEY','ELEVENLABS_API_KEY']){
  if(env[k]?.trim())process.env[k]=env[k].trim()
 }
 const csp=readFileSync('netlify.toml','utf8').match(/Content-Security-Policy = "([^"]+)"/)[1]
 return {preview:{headers:{'Content-Security-Policy':csp}},plugins:[{name:'local-composition',configureServer:connect,configurePreviewServer:connect}],
 server:{fs:{deny:['.env','.env.*','**/.git/**','**/.validation/**','**/*.pem','**/*.key']}}}
})
