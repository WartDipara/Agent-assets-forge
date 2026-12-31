import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import {createHash,randomUUID} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import sharp from 'sharp'
import {z} from 'zod'
import {newDoc,installCourier,dragon,layout,slotsFor,rectsFor,clip,courierActions as actions,actionsFor,controls,ranges} from './rig.mjs'
import {durationOf,loops} from './tween.mjs'
import {courier} from './courier.mjs'
import {anatomy,proportions,sockets,isHinge} from './form.mjs'
import timing from '../scripts/courier-timing.json' with {type:'json'}
import {poseRoles,wearables} from './poses.mjs'
const slots=courier.order
export const id=z.string().regex(/^[a-z0-9_-]{1,80}$/i)
const bounded=(min,max)=>z.number().finite().min(min).max(max)
const vector=(limit)=>z.array(bounded(-limit,limit)).length(3)
const poseName=z.string().trim().min(1).max(32)
const samples=z.enum(Object.entries(timing).flatMap(([a,m])=>m.t.map((_,i)=>a+'.'+i)))
const stamp=z.object({
 id,name:poseName,contact:z.enum(['','L','R']).optional(),mix:z.partialRecord(samples,bounded(-.56,1.56))
  .refine(m=>Math.abs(Object.values(m).reduce((a,b)=>a+b,0)-1)<1e-7&&Object.values(m).reduce((a,b)=>a+Math.abs(b),0)<2.11)
}).strict()
const library=z.array(stamp.extend({offsets:z.partialRecord(z.enum(poseRoles),vector(360))}).strict())
 .refine(list=>new Set(list.map(p=>p.id)).size===list.length)
const formSchema=z.object({
 shape:z.object(Object.fromEntries(Object.entries(proportions).map(([k,[,min,max]])=>[k,bounded(min,max).optional()]))).strict().optional(),
 length:z.partialRecord(z.enum(anatomy.filter(k=>!['root','head','handL','handR'].includes(k))),bounded(80,120)).optional(),
 socket:z.partialRecord(z.enum(sockets),vector(30)).optional(),
 pose:z.partialRecord(z.enum(anatomy),vector(180)).optional(),
 keys:z.record(z.string(),z.record(z.string(),vector(180))).optional(),
 timeline:z.partialRecord(z.enum(actions),z.object({curve:z.enum(['smooth','linear']),inertia:bounded(0,150)}).strict()).optional(),
 stamps:z.partialRecord(z.enum(actions),z.record(z.string(),stamp.extend({
  before:z.partialRecord(z.enum(poseRoles),vector(180).nullable())
 }))).optional(),
 plant:z.boolean().optional()
}).strict()
function validateForm(f){
 const validFrame=(a,t)=>/^(0|[1-9]\d*)$/.test(t)&&+t<=durationOf(a)-(loops(a)?1:0)
 formSchema.parse(f)
 const hinge=(key,v)=>{if(isHinge(key)&&(v[1]||v[2]))throw Error('膝踝关节仅允许在腿部平面中屈伸')}
 for(const [k,value] of Object.entries(f.pose||{}))hinge(k,value)
 for(const [track,keys] of Object.entries(f.keys||{})){
  const [a,b,...tail]=track.split('.')
  if(!actions.includes(a)||!poseRoles.includes(b)||tail.length)throw Error('无效的姿势轨道')
  for(const v of Object.values(keys))hinge(b,v)
  if(Object.keys(keys).some(t=>!validFrame(a,t)))throw Error('无效的姿势时间')
 }
 for(const [a,stamps] of Object.entries(f.stamps||{})){
  if(Object.keys(stamps).some(t=>!validFrame(a,t)))throw Error('无效的套用帧')
  for(const stamp of Object.values(stamps))for(const [role,v] of Object.entries(stamp.before))if(v)hinge(role,v)
 }
}
export const digest=b=>createHash('sha256').update(b).digest('hex')
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const mediaKeys=Object.keys(newDoc().art)
const validKey=k=>{if(!mediaKeys.includes(k))throw Error('未知图层')}
export function validate(d,prev){
 if(d?.version!==1)throw Error('源文件版本不匹配')
 for(const [k,[,min,max]] of Object.entries(ranges))z.number().min(min).max(max).parse(d.values[k])
 for(const [k,v] of Object.entries(d.art)){validKey(k);id.parse(v)}
 for(const [key,v] of Object.entries(d.rects)) {
  if(!slots.includes(key))throw Error('无效的切件')
  const [x,y,w,h]=z.array(z.number().int().nonnegative()).length(4).parse(v)
  if(!w||!h||x+w>1254||y+h>1254)throw Error('切件超出图集')
 }
 if(d.form)validateForm(d.form)
 if(d.poseLibrary)for(const item of library.parse(d.poseLibrary)){
  for(const [k,v] of Object.entries(item.offsets))if(isHinge(k)&&(v[1]||v[2]))throw Error('姿势库中的膝踝仅允许屈伸')
 }
 if(d.courier){
  for(const name of Object.keys(courier.rects)){
   const [x,y,w,h]=z.array(z.number().int().nonnegative()).length(4).parse(d.courier.rects[name])
   if(!w||!h||x+w>courier.size||y+h>courier.size)throw Error('信使切件超出图集')
  }
 }
 if(prev){
  for(const key of prev.locked){
   if(key==='rig'&&!equal(d.form,prev.form))throw Error('信使骨架已锁定')
   if(anatomy.includes(key)||wearables.includes(key)){
    for(const prop of ['length','pose','socket'])if(!equal(d.form?.[prop]?.[key],prev.form?.[prop]?.[key]))throw Error('关节已锁定')
    for(const a of actions)if(!equal(d.form?.keys?.[a+'.'+key],prev.form?.keys?.[a+'.'+key]))throw Error('姿势已锁定')
   }
   if(!equal(d.art[key],prev.art[key])||!equal(d.paint[key],prev.paint[key])||!equal(d.offsets[key],prev.offsets[key])||!equal(d.rects[key],prev.rects[key]))throw Error('先解锁再编辑 '+key)
   if(slots.includes(key)&&(!equal(d.art.rig,prev.art.rig)||!equal(d.art.guard,prev.art.guard)))throw Error('切件已锁定，不能替换整张图集')
   if(slots.includes(key)){
    if(!equal(d.courier?.rects[key],prev.courier?.rects[key]))throw Error('信使切件已锁定')
    if(key==='cape'&&!equal(d.mesh,prev.mesh))throw Error('披风网格已锁定')
    const direct={head:['head'],armR:['arm'],sword:['grip','angle'],cape:['cape','width']}[key]||[]
    if(direct.some(k=>d.values[k]!==prev.values[k]))throw Error('切件参数已锁定')
    for(const prefix of ['','guard.']){
     const name=prefix+key
     if(!equal(d.offsets[name],prev.offsets[name])||!equal(d.changes[name],prev.changes[name]))throw Error('骨骼已锁定')
     for(const a of actions){
      const track=prefix+a+'.'+key
      if(!equal(d.keys[track],prev.keys[track]))throw Error('轨道已锁定')
     }
    }
   }
  }
 }
 for(const guard of [false,true])dragon(d,guard)
}
export function storeAt(root='.forge'){
 fs.mkdirSync(root+'/media',{recursive:true})
 const db=new DatabaseSync(root+'/history.sqlite')
 db.exec('PRAGMA journal_mode=WAL;CREATE TABLE IF NOT EXISTS history(rev INTEGER PRIMARY KEY,at TEXT,label TEXT,doc TEXT);CREATE TABLE IF NOT EXISTS tools(id TEXT PRIMARY KEY,json TEXT,status TEXT,created INTEGER)')
 const read=(rev)=>{const r=rev?db.prepare('SELECT * FROM history WHERE rev=?').get(rev):db.prepare('SELECT * FROM history ORDER BY rev DESC LIMIT 1').get();if(!r)throw Error('没有该版本');const doc=JSON.parse(r.doc);if((doc.courier?.version===1&&doc.art.rig==='courier-v1')||(doc.art.rig==='courier-form'&&doc.courier&&!doc.courier.rects.thighEdge))installCourier(doc);return {...r,doc}}
 const list=()=>db.prepare('SELECT rev,at,label FROM history ORDER BY rev DESC LIMIT 200').all()
 const toolList=()=>db.prepare('SELECT * FROM tools ORDER BY created DESC').all().map(r=>({...JSON.parse(r.json),status:r.status}))
 const file=key=>{id.parse(key);const p=root+'/media/'+key+'.png';if(fs.existsSync(p))return p;return 'assets/'+key+'.png'}
 const blob=(bytes,ext='png')=>{const key=digest(bytes);const p=root+'/media/'+key+'.'+ext;if(!fs.existsSync(p)){const tmp=p+'.'+randomUUID();fs.writeFileSync(tmp,bytes);fs.renameSync(tmp,p)}return key}
 const save=(doc,label,baseRev,restore=false)=>{
  const prev=baseRev===0&&!list().length?null:read()
  if(prev&&prev.rev!==baseRev)throw Error('版本冲突，请刷新并对照历史版本')
  validate(doc,restore?undefined:prev?.doc)
  if(prev&&!restore){
   if(!equal(prev.doc.locks,doc.locks)&&!equal(prev.doc.art,doc.art))throw Error('锁区和底图需要分开修改')
   for(const k of mediaKeys){
    if(prev.doc.art[k]!==doc.art[k]&&prev.doc.locks.some(l=>l.layer===k)&&!restore)throw Error('有保护区时请用局部合成')
   }
  }
  for(const k of [...mediaKeys.map(k=>doc.art[k]),...Object.values(doc.sd||{}),...doc.refs.map(r=>r.key)])if(!fs.existsSync(file(k)))throw Error('素材不存在 '+k)
  const raw=JSON.stringify(doc)
  const row=db.prepare('INSERT INTO history(at,label,doc) SELECT ?,?,? WHERE COALESCE((SELECT MAX(rev) FROM history),0)=?').run(new Date().toISOString(),String(label).slice(0,96),raw,baseRev)
  if(!row.changes)throw Error('版本冲突，请刷新并对照历史版本')
  try{fs.writeFileSync(root+'/current.tmp',raw);fs.renameSync(root+'/current.tmp',root+'/current.json')}catch(e){console.warn('索引待重建',e.message)}
  return {rev:Number(row.lastInsertRowid),doc}
 }
 if(!list().length)save(newDoc(),'云港信使 · 初始工程',0)
 // All painting and generative updates pass through this write mask.
 async function composite(key,buffer,baseRev,stroke=false,region=null){
  validKey(key)
  if(!Number.isInteger(baseRev)||baseRev<1)throw Error('版本冲突')
  const base=read(baseRev).doc,{doc,rev}=read()
  if(doc.locked.includes(key)||(['rig','guard'].includes(key)&&doc.locked.some(k=>slots.includes(k))))throw Error('目标已锁定')
  if(!equal(base.art[key],doc.art[key])||!equal(base.locks,doc.locks))throw Error('目标已变更，保留候选供比较')
  const input=file(doc.art[key])
  const {data,info:{width,height}}=await sharp(input).ensureAlpha().raw().toBuffer({resolveWithObject:true})
  const candidate=await sharp(buffer).resize(width,height,{fit:'fill'}).ensureAlpha().raw().toBuffer()
  const locks=doc.locks.filter(l=>l.layer===key)
  let changed=0
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=(y*width+x)*4
    const inside=r=>x>=r.x*width&&y>=r.y*height&&x<(r.x+r.w)*width&&y<(r.y+r.h)*height
    if(locks.some(inside)||(region&&!inside(region)))continue
    if(!stroke){candidate.copy(data,i,i,i+4);changed++;continue}
    const alpha=candidate[i+3]/255
    if(!alpha)continue
    const retained=data[i+3]/255*(1-alpha),out=retained+alpha
    for(let c=0;c<3;c++)data[i+c]=Math.round((candidate[i+c]*alpha+data[i+c]*retained)/out)
    data[i+3]=Math.round(255*out);changed++
  }
  if(!changed)throw Error('没有可修改的像素')
  const bytes=await sharp(data,{raw:{width,height,channels:4}}).png().toBuffer()
  const source=doc.art[key],next=blob(bytes)
  doc.art[key]=next
  doc.layers[key]??=[]
  doc.layers[key].push({source,output:next,input:blob(buffer),kind:stroke?'手绘':'候选图',region,locks})
  validate(doc,read(rev).doc)
  return save(doc,stroke?'手绘笔触':'采用候选图',rev,true)
 }
 async function stroke(k,baseRev,info){
  validKey(k)
  const {width:w,height:h}=await sharp(file(read(baseRev).doc.art[k])).metadata()
  const points=z.array(z.tuple([z.number().min(0).max(1),z.number().min(0).max(1),z.number().min(0).max(1)])).min(1).max(30000).parse(info.points)
  const [r,g,b]=z.string().regex(/^#[0-9a-f]{6}$/i).parse(info.color).slice(1).match(/../g).map(v=>parseInt(v,16)/255)
  const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min
  const hue=!d?0:((max===r?(g-b)/d:max===g?2+(b-r)/d:4+(r-g)/d)+6)%6/6
  const input=[w,h,points.length,z.number().min(1).max(120).parse(info.radius),hue,max?d/max:0,max,...points.flatMap(([x,y,p])=>[x*w,y*h,p])].join(' ')
  const proc=spawnSync('.cache/native/ucrt64/bin/brush.exe',[],{input,windowsHide:true,timeout:12000,maxBuffer:70000000})
  if(proc.status!==0||proc.stdout.length!==w*h*4)throw Error('libmypaint 未就绪，请运行 npm run setup')
  const bytes=await sharp(proc.stdout,{raw:{width:w,height:h,channels:4}}).png().toBuffer()
  return composite(k,bytes,baseRev,true)
 }
 function register(input){
  const tool=z.object({name:z.string().min(2).max(26),target:z.enum(['rig','motion','scene','home','fx','portrait','sheet']),bindings:z.array(z.object({param:z.string(),start:z.number(),end:z.number()})).min(1).max(6)}).parse(input)
  const checks=[]
  for(const b of tool.bindings){
   if(!controls[tool.target].includes(b.param))throw Error('工具试图写入未授权参数')
   const [,lo,hi]=ranges[b.param]
   if(b.start===b.end||Math.min(b.start,b.end)<lo||Math.max(b.start,b.end)>hi)throw Error('无效的参数范围')
  }
  if(new Set(tool.bindings.map(b=>b.param)).size!==tool.bindings.length)throw Error('重复绑定')
  for(const alt of [false,true])for(const f of [0,.5,1]){
   const d=newDoc(),before=structuredClone(d)
   for(const b of tool.bindings)d.values[b.param]=Math.round(b.start+(b.end-b.start)*f)
   const round=JSON.parse(JSON.stringify(d))
   validate(round);dragon(round,alt)
   if(!equal(round,d)||!equal(d.art,before.art))throw Error('工具破坏了源图或保存结果')
   checks.push([+alt,f])
  }
  const item={...tool,id:digest(JSON.stringify(tool)).slice(0,16),checks}
  db.prepare('INSERT OR REPLACE INTO tools VALUES(?,?,?,?)').run(item.id,JSON.stringify(item),'enabled',Date.now())
  return item
 }
 return {db,read,list,save,file,blob,composite,stroke,register,toolList,root}
}
export async function boneSource(store,doc,alt=false){
 const bones=layout(doc,alt)
 const attachments={},images={},color=[1,1,1,1]
 const skeleton={name:'Courier',fps:30,slots:[],skins:[{id:'default',name:'default',attachments,bones:[],constraints:[]}],constraints:[],events:[],animations:[],bones:bones.map(b=>({id:b.name,name:b.name,parent:b.parent,length:b.h*.38,x:b.x,y:b.y,rotation:b.angle,scaleX:1,scaleY:1,shearX:0,shearY:0,inherit:'normal',color:[.15,.65,.58,1],skinRequired:false,hidden:false,locked:doc.locked.includes(b.role)}))}
 const refs=[]
 for(const role of slotsFor(doc,alt)){
  const b=bones.find(n=>n.role===role),[left,top,width,height]=rectsFor(doc,alt)[role]
  const bytes=await sharp(store.file(doc.art[alt?'guard':'rig'])).extract({left,top,width,height}).png().toBuffer()
  refs.push({id:role,name:role,width,height});images[role]='data:image/png;base64,'+bytes.toString('base64')
  skeleton.slots.push({id:'s_'+role,name:role,bone:b.name,color,dark:null,attachment:role,blend:'normal',hidden:doc.hidden.includes(role)})
  attachments['s_'+role]={[role]:{name:role,type:'region',path:role,x:(.5-b.px)*b.w,y:(b.py-.5)*b.h,width:b.w,height:b.h,rotation:0,scaleX:1,scaleY:1,color}}
 }
 for(const act of actionsFor(doc,alt)){
  const {frames,duration}=clip(doc,act,alt)
  const a={id:act,name:act,duration:duration/30,bones:{},slots:{},ik:{},transform:{},slider:{},path:{},physics:{},deform:{},drawOrder:[],events:[]}
  for(const [name,f] of Object.entries(frames))a.bones[name]={rotate:f.map(({r,t})=>({time:t/30,value:[r]})),translate:f.map(({x,y,t})=>({time:t/30,value:[x||0,y]}))}
  skeleton.animations.push(a)
 }
 return {bone2d:1,project:{format:'bone2d',version:1,name:'Courier',images:refs,skeleton},images,ui:{camera:{x:0,y:245,zoom:1}}}
}
