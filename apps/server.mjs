import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import {spawn} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {zipSync,strToU8} from 'fflate'
import {z} from 'zod'
import sharp from 'sharp'
import {runCodex} from '../adapters/codex.mjs'
import {storeAt,boneSource,id} from '../packages/project.mjs'
import {dragon,controls,ranges,slots,runtimeDoc,rectsFor,atlasSize} from '../packages/rig.mjs'
import {importRig} from '../adapters/rig-import.mjs'
import {presets,runCards} from '../packages/poses.mjs'

const COCOS='examples/cocos-3.8.8'
const root=process.env.FORGE_DATA||'.forge'
const store=storeAt(root),tasks=new Map()
const port=Number(process.env.PORT||3968)
const origin='http://127.0.0.1:'+port
const staticPaths={'/assets/':'assets','/media/':root+'/media','/game/':COCOS+'/build/web-desktop','/bones/':'.cache/bones/forge-build/dist'}
const mime={'.glb':'model/gltf-binary','.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.png':'image/png','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2','.wasm':'application/wasm','.jpg':'image/jpeg'}
const status=()=>({history:store.list(),tools:store.toolList(),game:fs.existsSync(staticPaths['/game/']+'/index.html'),bones:fs.existsSync(staticPaths['/bones/']+'/index.html'),brush:fs.existsSync('.cache/native/ucrt64/bin/brush.exe')})
const imagesFor=d=>Object.fromEntries(Object.entries(d.art).map(([key,v])=>[key,(store.file(v).startsWith('assets/')?'/assets/':'/media/')+v+'.png']))
function manifest({doc,rev}){
 return {doc:runtimeDoc(doc),rev,versions:[dragon(doc,false,'Courier'+rev),dragon(doc,true,'Guard'+rev)]}
}
function publishStandalone(row){
 if(process.env.FORGE_DATA)return
 const dest=COCOS+'/assets/resources'
 fs.mkdirSync(dest,{recursive:true})
 for(const [key,value] of Object.entries(row.doc.art)){
   const p=dest+'/'+key+'.png'
   if(!fs.existsSync(p)||!fs.readFileSync(p).equals(fs.readFileSync(store.file(value))))fs.copyFileSync(store.file(value),p)
 }
 fs.writeFileSync(dest+'/manifest.json',JSON.stringify(manifest(row),null,2))
}
async function packageGame(row,key){
 const d=row.doc,files={},json=x=>strToU8(JSON.stringify(x,null,2))
 const stage=manifest(row)
 files['resources/manifest.json']=json(stage)
 if(d.courier)files['DragonBones/rig/body.json']=json({form:d.form??{},head:d.values.head,hit:d.values.hit,strength:d.values.strength})
 if(d.courier)files['DragonBones/rig/poses.json']=json({version:1,presets,runCards,custom:d.poseLibrary??[]})
 files['Stage.ts']=fs.readFileSync(COCOS+'/assets/Stage.ts')
 for(const [k,v] of Object.entries(d.art)) files['resources/'+k+'.png']=fs.readFileSync(store.file(v))
 for(const [j,skin] of ['rig','guard'].entries()){
  const prefix='DragonBones/'+skin+'/'
  files[prefix+'courier_ske.json']=json(stage.versions[j].skeleton)
  files[prefix+'courier_tex.json']=json({...stage.versions[j].atlas,imagePath:'courier_tex.png'})
  files[prefix+'courier_tex.png']=files['resources/'+skin+'.png']
 }
 if(key&&Object.keys(controls).includes(key)){
   const type=['rig','motion'].includes(key)?'rig':key
   const filtered=Object.fromEntries(Object.entries(files).filter(([k])=>type==='rig'?k.startsWith('DragonBones'):k==='resources/'+type+'.png'||(type==='scene'&&k.endsWith('/front.png'))||(type==='home'&&k.endsWith('/portrait.png'))))
   filtered[key+'.json']=json({kind:key,revision:row.rev,params:Object.fromEntries(controls[key].map(k=>[k,d.values[k]])),keys:key==='motion'?d.keys:undefined,layers:d.layers[key],dependencies:key==='fx'?['sword','hit']:[]})
   return zipSync(filtered,{level:1})
 }
 return zipSync(files,{level:1})
}
function jobInfo(j){
 if(!j)throw Error('任务已结束或不存在')
 return {id:j.id,kind:j.kind,status:j.status,error:j.error,result:j.result,baseRev:j.baseRev}
}
function generate(b){
 const row=store.read(),doc=row.doc
 if(b.baseRev!==row.rev)throw Error('版本不同')
 const kind=z.enum(['image','tool','intent','style']).parse(b.kind)
 const job={kind,id:randomUUID(),status:'排队',controller:new AbortController(),baseRev:row.rev}
 for(const [key,previous] of tasks){
  if(tasks.size<64)break
  if(['failed','done'].includes(previous.status))tasks.delete(key)
 }
 if(tasks.size>=64)throw Error('任务队列已满')
 tasks.set(job.id,job)
 const run=async()=>{
  const files=[],roles=[]
  for(const ref of doc.refs.slice(0,5)){
   const p=store.file(ref.key)
   if(ref.area){
    const {width:w,height:h}=await sharp(p).metadata(),r=ref.area
    const cropped=await sharp(p).extract({left:Math.floor(r.x*w),top:Math.floor(r.y*h),width:Math.max(1,Math.floor(r.w*w)),height:Math.max(1,Math.floor(r.h*h))}).png().toBuffer()
    files.push(store.file(store.blob(cropped)))
   }else files.push(p)
   roles.push({role:ref.role,priority:ref.strength,exclude:ref.exclude})
  }
  const target=b.layer,sd=['rig','guard'].includes(target)&&kind==='image'
  if(!Object.hasOwn(doc.art,target))throw Error('无效的图层')
  const design=sd&&!b.atlas
  if(sd){
   if(!design&&!doc.sd?.[target])throw Error('请先审阅并采用整身 Q 版稿')
   files.push(store.file(design?(doc.sd?.[target]||doc.art.sheet):doc.sd[target]))
   roles.push({role:design?'身份、服装和色彩参考，重新设计全身比例':'已采用的完整 Q 版造型'})
  }
  if(!design&&(b.context||sd))files.push(store.file(doc.art[target]))
  const schemas={
   image:'Use reference roles as directed. '+(b.context?'The last image is the original to edit. Preserve unrequested details. ':'')+'Produce only the requested original game artwork, no labels. '+({rig:'Transparent atlas of separated SD cutouts matching the layout.',guard:'Alternative SD cutouts on transparent background.',portrait:'Portrait illustration on transparent background.',home:'Matching expression, transparent background.',sheet:'Full model sheet: front, side, back, costume, props and swatches.',scene:'Landscape 16:9 side scrolling RPG background.',front:'Transparent foreground overlay.'}[target]),
   tool:'Return JSON {name:string,target:string,bindings:[{param:string,start:number,end:number}]}. Compose a new reusable control for target '+b.asset+' with only the following legal params and ranges: '+JSON.stringify(controls[b.asset]?.map(k=>[k,...ranges[k]]))+' . One or more numeric bindings with distinct endpoints.',
   style:'Suggest one reusable, non-character-specific style rule in Chinese as JSON {"rule":"..."}.',
   intent:'Analyze the references and infer the purpose of each picture. Respond in Chinese as JSON {"summary":"...","roles":["..."]}.'
  }
  if(design)schemas.image='One coherent whole-body original SD battle illustration, transparent, 3/4 facing right. Reconstruct the entire pose from expressive rounded masses. Low eye line, full cheeks, compact collar-to-hem silhouette, short substantial arms, clear mitten grips, planted broad boots, asymmetrical weight and legible weapon silhouette. Character identity must read at 96px and gesture without the head. No disjoint parts, grid, enlarged head on adult anatomy, or labels.'
  else if(sd)schemas.image='Use the last image strictly as a spatial cutting template only, match each tile in '+JSON.stringify(rectsFor(doc,target==='guard'))+' on '+atlasSize(doc,target==='guard')+'px square transparent atlas. Use penultimate image for all proportions, costume, and personality. Repaint overlap at joints.'
  const prompt=schemas[kind]+'\n需求 '+String(b.prompt||'').slice(0,4096)+'\n设定笔记 '+String(doc.notes.sheet||'').slice(0,1500)+'\n已确认的美术规范 '+JSON.stringify(doc.style)+'\n参考分工 '+JSON.stringify(roles)+'\n区域 '+JSON.stringify(design?'全图':b.region||'全图')
  const r=await runCodex({mode:kind,images:kind==='tool'?[]:files,prompt,signal:job.controller.signal,status:s=>{job.status=s}})
  if(job.controller.signal.aborted)throw Error('已取消')
  if(kind==='image')job.result={key:store.blob(r),target,design}
  else if(kind==='tool')job.result=store.register(r)
  else job.result=r
  job.status='done'
 }
 run().catch(e=>{job.status='failed';job.error=e.message})
 return jobInfo(job)
}
async function api(action,b){
 const row=store.read()
 if(action==='state')return {...row,...status()}
 if(action==='history')return store.read(Number(b.rev))
 if(action==='job')return jobInfo(tasks.get(b.id))
 if(action==='cancel'){tasks.get(b.id)?.controller.abort();return {ok:true}}
 if(action==='generate')return generate(b)
 if(action==='import'){
  const bytes=Buffer.from(b.bytes,'base64')
  const png=await sharp(bytes,{limitInputPixels:28000000}).resize(4096,4096,{fit:'inside',withoutEnlargement:true}).png().toBuffer()
  return {key:store.blob(png)}
 }
 if(action==='bones'){
  const key=row.doc.skeletons[b.alt?'guard':'rig']
  if(key)return JSON.parse(fs.readFileSync(root+'/media/'+id.parse(key)+'.json','utf8'))
  return boneSource(store,row.doc,!!b.alt)
 }
 if(action==='toolStatus'){
  store.db.prepare('UPDATE tools SET status=? WHERE id=?').run(b.enabled?'enabled':'disabled',id.parse(b.id));return status()
 }
 if(action==='versions')return {data:manifest(row),images:imagesFor(row.doc)}
 let next
 if(action==='save')next=store.save(b.doc,b.label,b.baseRev)
 if(action==='restore')next=store.save(store.read(Number(b.rev)).doc,'恢复版本 '+b.rev,b.baseRev,true)
 if(action==='stroke')next=await store.stroke(b.layer,b.baseRev,b)
 if(action==='apply')next=await store.composite(b.layer,fs.readFileSync(store.file(b.key)),b.baseRev,false,b.region)
 if(action==='saveBones'){
  const d=structuredClone(row.doc),k=b.alt?'guard':'rig'
  d.skeletons[k]=store.blob(Buffer.from(b.text),'json')
  const skipped=importRig(d,JSON.parse(b.text),b.alt)
  next=store.save(d,'骨骼与动画工程',b.baseRev);next.warnings=skipped
 }
 if(action==='blender'){
  const p=path.resolve(root,'blender',randomUUID()),file=p+'/request.json'
  fs.mkdirSync(p,{recursive:true});fs.writeFileSync(file,JSON.stringify(b.settings))
  await new Promise((ok,fail)=>{
   const proc=spawn(process.env.BLENDER||'E:/Blender/blender.exe',['-b','--factory-startup','-t','4','--python-exit-code','1','-P','adapters/blender.py','--',file],{windowsHide:true,timeout:120000})
   let log='';proc.stdout.on('data',s=>log+=s);proc.stderr.on('data',s=>log+=s)
   proc.on('error',fail);proc.on('exit',code=>{fs.writeFileSync(p+'/last.log',log);code===0?ok():fail(Error('Blender 导出失败 '+log.slice(-300)))})
  })
  return {key:store.blob(fs.readFileSync(p+'/prop.png')),file:p+'/prop.blend'}
 }
 if(!next)throw Error('未知操作')
 let publishError=''
 try{publishStandalone(next)}catch(e){publishError=e.message}
 return {...next,...status(),publishError}
}
const server=http.createServer(async(req,res)=>{
 const reply=(code,value)=>{res.writeHead(code,{'Content-Type':'application/json;charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(value))}
 try{
 if(req.headers.host!=='127.0.0.1:'+port||req.headers.origin&&req.headers.origin!==origin)return reply(403,{error:'仅接受本机工作台请求'})
 const url=new URL(req.url,origin),route=url.pathname
 if(route==='/favicon.ico'){res.writeHead(204);res.end();return}
 if(route.startsWith('/api/')){
  if(req.method!=='POST'||req.headers['content-type']!=='application/json'||req.headers.origin!==origin)return reply(403,{error:'请求来源错误'})
  const parts=[];let size=0
  for await (const chunk of req){size+=chunk.length;if(size>65000000)throw Error('文件太大');parts.push(chunk)}
  return reply(200,await api(route.slice(5),JSON.parse(Buffer.concat(parts).toString())))
 }
 if(route==='/download'){
  const files=await packageGame(store.read(),url.searchParams.get('asset'))
  res.writeHead(200,{'Content-Type':'application/zip','Content-Disposition':'attachment; filename="Forge-'+store.read().rev+'.zip"'});res.end(files);return
 }
 let rootDir='dist',sub=route.slice(1)
 for(const [prefix,loc] of Object.entries(staticPaths))if(route.startsWith(prefix)){rootDir=loc;sub=route.slice(prefix.length);break}
 if(rootDir==='assets'&&!sub.endsWith('.png')&&sub!=='courier-v1/form/Courier-Body.glb')rootDir='dist'
 if(rootDir==='assets'&&!fs.existsSync(path.resolve(rootDir,sub)))rootDir='dist'
 if(rootDir==='dist')sub=route.slice(1)
 if(!sub||sub.endsWith('/'))sub+='index.html'
 const safe=path.resolve(rootDir,decodeURIComponent(sub))
 if(!safe.startsWith(path.resolve(rootDir)+path.sep)||!fs.existsSync(safe)||!fs.statSync(safe).isFile())return reply(404,{error:'不存在'})
 res.writeHead(200,{'Content-Type':mime[path.extname(safe)]||'application/octet-stream','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','X-Frame-Options':'SAMEORIGIN'})
 fs.createReadStream(safe).pipe(res)
 }catch(e){reply(400,{error:e.message.slice(0,700)})}
})
server.listen(port,'127.0.0.1',()=>console.log('Agent Assets Forge '+origin))
