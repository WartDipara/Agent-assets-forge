import {spawn,execFileSync} from 'node:child_process'
import fs from 'node:fs'
import electron from 'electron'
if(!fs.existsSync('dist/index.html'))execFileSync(process.execPath,['node_modules/vite/bin/vite.js','build'],{stdio:'inherit'})
const base='http://127.0.0.1:'+(process.env.PORT||3968)
async function ready(){
 try{const r=await fetch(base+'/api/state',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:'{}'});return r.ok&&(await r.json()).doc?.version===1}catch{return false}
}
let service
if(!await ready()){
 service=spawn(process.execPath,['apps/server.mjs'],{stdio:'inherit',windowsHide:true})
 for(let i=0;i<65&&service.exitCode===null&&!await ready();i++)await new Promise(ok=>setTimeout(ok,140))
 if(!await ready()){service.kill();throw Error('启动本地服务失败，请检查端口')}
}
const app=spawn(electron,['.'],{stdio:'inherit'})
app.on('exit',code=>{service?.kill();process.exitCode=code||0})
