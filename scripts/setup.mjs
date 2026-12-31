import fs from 'node:fs'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
const run=(cmd,args,cwd='.')=>execFileSync(cmd,args,{cwd,windowsHide:true,stdio:'inherit'})
const cache=path.resolve('.cache')
fs.mkdirSync(cache,{recursive:true})
const bones=cache+'/bones'
function get(name,url,sha){
 const d=cache+'/'+name
 if(!fs.existsSync(d+'/.git')){
 run('git',['init',d]);run('git',['fetch','--depth','1',url,sha],d);run('git',['checkout','--detach','FETCH_HEAD'],d)}
 if(execFileSync('git',['rev-parse','HEAD'],{cwd:d,encoding:'utf8'}).trim()!==sha)throw Error('Check upstream revision: '+name)
}
if(!process.argv.includes('--brush')){
 get('bones','https://github.com/skeletal-animation/editor.git','91224935bf75cff047908d32617cfd44179c9604')
 if(!fs.existsSync(bones+'/node_modules/vite'))run(process.platform==='win32'?'cmd.exe':'npm',process.platform==='win32'?['/d','/c','npm ci --ignore-scripts --no-audit --no-fund']:['ci','--ignore-scripts'],bones)
 const dir=bones+'/forge-build'
 fs.mkdirSync(dir,{recursive:true})
 for(const f of ['src','tsconfig.json','vite.config.ts'])fs.cpSync(bones+'/'+f,dir+'/'+f,{recursive:true,filter:x=>path.basename(x)!=='demo'})
 fs.mkdirSync(dir+'/src/store/demo',{recursive:true})
 fs.writeFileSync(dir+'/src/store/demo/art.ts','export const drawDemoImages=async()=>({}),decodeTemplateImages=drawDemoImages')
 fs.writeFileSync(dir+'/src/store/demo/adventurer.ts',"import {emptyProject} from '@/core/model';export const buildAdventurerProject=()=>emptyProject('Forge')")
 fs.writeFileSync(dir+'/src/store/demo/stickPack.ts',"export {buildAdventurerProject as buildStickPackProject} from './adventurer';export const STICK_PACK_CAMERA={x:0,y:0,zoom:1},STICK_PACK_IMAGE_DATA={},STICK_PACK_IMAGES=[]")
 fs.writeFileSync(dir+'/index.html','<!doctype html><meta charset=utf-8><title>Forge · 绑定</title><div id="root"></div><script type="module" src="/src/main.tsx"></script>')
 fs.copyFileSync(dir+'/index.html',dir+'/player.html')
 const patch=(f,transform)=>{const name=dir+'/'+f;fs.writeFileSync(name,transform(fs.readFileSync(name,'utf8')))}
 patch('src/editor/cloud.ts',s=>s.replace("}, '*')","}, location.origin)").replace('e.source !== window.parent','e.origin !== location.origin || e.source !== window.parent'))
 patch('src/editor/App.tsx',s=>s.replace(/<img src="\/favicon.svg"[^>]*>/g,'<strong>AF</strong>'))
 patch('vite.config.ts',s=>s.replace('sourcemap: true','sourcemap: false'))
 run(process.execPath,[bones+'/node_modules/vite/bin/vite.js','build'],dir)
 for(const f of ['LICENSE','NOTICE'])fs.copyFileSync(bones+'/'+f,dir+'/dist/'+f)
}
if(!process.argv.includes('--bones')){
 const root=cache+'/native',native=root+'/ucrt64'
 fs.mkdirSync(root,{recursive:true})
 const hashes=JSON.parse(fs.readFileSync('scripts/native-lock.json','utf8'))
 const {createHash}=await import('node:crypto')
 for(const [file,sum] of Object.entries(hashes)){
 const dest=root+'/'+file
 if(!fs.existsSync(dest))run('curl.exe',['-Lf','--retry','2','https://repo.msys2.org/mingw/ucrt64/'+file,'-o',dest])
 if(createHash('sha256').update(fs.readFileSync(dest)).digest('hex')!==sum)throw Error('Package mismatch: '+file)
 run('tar',['-xf',file],root)
 }
 const cc=process.env.FORGE_CC||'D:/MSYS2/bin/ucrt64/bin/gcc.exe'
 process.env.PATH=path.dirname(cc)+path.delimiter+process.env.PATH
 run(cc,['-O2','adapters/brush.c','-I'+native+'/include/libmypaint','-L'+native+'/lib','-lmypaint','-o',native+'/bin/brush.exe'])
 console.log('Brush ready')
}
