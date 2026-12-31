import {anatomy,editFrame,editValue,motionMix,writePose,zero} from './form.mjs'
import angles from './leg-angles.json' with {type:'json'}
import {durationOf} from './tween.mjs'

export const wearables=['bag','strap','skirt','cape','braid','sword','collar','hat']
export const poseRoles=[...anatomy,...wearables]
const wrap=n=>n-360*Math.floor((n+180)/360)
const vector=v=>Array.isArray(v)?v:[v,0,0]
const clean=v=>v.map(x=>Math.round(x*1e6)/1e6)

// Author against Blender's rest axes. Legs are [hip swing, knee flexion,
// foot pitch, abduction]. Arms are the two projected segment headings in
// design space (right=0, down=90). A single local rotation travels down
// the hierarchy. The weapon stays in the right hand in every silhouette.
function pose(id,name,group,spine,left,right,back,front,blade,gear={},rise=0){
 const [hips,chest,gaze]=spine
 const offsets={root:[0,-rise,0],pelvis:hips,body:chest-hips,head:gaze-chest,...gear}
 for(const [s,leg,arm] of [['L',left,back],['R',right,front]]){
  const [swing,bend,pitch,side=0,yaw=0]=leg
  const [x,k,f]=angles.idle[0][s]
  offsets['leg'+s]=[swing-x,side,yaw]
  offsets['shin'+s]=bend-k
  offsets['boot'+s]=pitch-f
  const upper=(s==='L'?145.82:37.31)-arm[0]
  const lower=(s==='L'?29.41:-17.98)-arm[1]
  offsets['arm'+s]=wrap(upper-chest)
  offsets['fore'+s]=wrap(lower-upper)
  if(s==='R')offsets.handR=wrap(blade-39-lower)
 }
 return {id,name,group,mix:{'idle.0':1},offsets:Object.fromEntries(Object.entries(offsets).map(([k,v])=>[k,clean(vector(v))]))}
}
export const presets=[
 pose('stand','自然站立','日常',[-6,6,2],[3,6,80,-4],[5,9,63,4],[111,74],[65,24],-25,{cape:12}),
 pose('hip','叉腰歪头','日常',[-3,10,-10],[-1,7,81,-7],[7,12,59,6],[149,19],[49,-8],26,{bag:-6,braid:8}),
 pose('bow','躬身致意','日常',[-6,-16,-27],[4,12,82],[16,16,57],[95,28],[62,24],-29,{cape:-10,bag:8}),
 pose('wave','举手招呼','日常',[-7,7,12],[2,9,82,-5],[13,12,60],[180,-132],[58,0],4,{cape:8}),
 pose('sit','坐姿歇脚','日常',[2,12,-4],[92,103,77,-12],[84,72,43,12],[85,50],[51,8],-18,{skirt:7,bag:6,cape:14}),
 pose('stretch','伸腿小憩','日常',[1,16,10],[84,12,66,-12],[99,44,51,13],[120,105],[47,-13],19,{skirt:8,bag:-6,cape:15}),
 pose('heel','单脚后勾','移动',[0,1,8],[-5,88,64],[8,12,58],[128,9],[25,-26],47,{skirt:3,braid:-8}),
 pose('stride','向前迈步','移动',[-2,-2,2],[-19,19,77],[43,19,43],[62,5],[66,-7],-16,{cape:-6,skirt:4}),
 pose('knee','抬膝准备','移动',[5,10,4],[1,10,74],[85,108,62,8],[126,-14],[53,-37],68,{skirt:9,cape:10}),
 pose('dash','俯身疾跑','移动',[-4,-12,-5],[-33,63,51],[69,62,46],[161,58],[15,-31],22,{cape:-15,bag:9,braid:-15,skirt:7}),
 pose('leap','腾空跃起','移动',[4,11,14],[-22,83,59],[60,86,67],[158,92],[0,-51],66,{skirt:6,cape:19,braid:17},108),
 pose('guard','持剑防守','战斗',[-6,5,-4],[-17,26,82,-8],[31,44,72,9],[109,-28],[39,-50],72,{cape:11,bag:6}),
 pose('lunge','低身突刺','战斗',[-7,-14,-3],[-36,22,82],[69,64,55],[169,115],[15,-8],1,{cape:-17,braid:-12,skirt:6}),
 pose('squat','屈膝蓄力','战斗',[-5,-13,-15],[39,98,82,-16],[61,82,79,12],[114,19],[52,-19],24,{skirt:11,cape:-4,bag:7}),
 pose('kneel','单膝跪地','战斗',[-1,-4,-9],[15,108,59],[93,93,52,6],[93,36],[61,-15],53,{skirt:10,bag:9,cape:8}),
 pose('kick','前踢平衡','战斗',[2,14,-3],[-4,6,78],[79,14,60,5],[163,95],[14,-26],35,{skirt:13,braid:11}),
 pose('jump','跃起挥剑','战斗',[-7,-10,-11],[52,95,53,-6],[-23,78,59,4],[152,44],[-4,-39],-9,{cape:25,braid:-14,skirt:9},155)
]

// Two alternating steps, authored in the same joint channels as every
// other library card. Sword and satchel stay on their anatomical sides.
export const runCards=[]
for(const foot of ['R','L']){
 const right=foot==='R',half=right?0:10
 const steps=[
  ['触地',right?[36.5,17,43.5]:[50,49,68.5],[-23,76,57],-8,-3,0],
  ['缓冲',right?[48.5,72.5,73]:[64,95,82],[0,108,60],-12,-5,0],
  ['支撑',right?[23.5,64,80]:[46,93.5,82],[35,109,66],-10,-4,0],
  ['蹬离',right?[5.5,52.5,67.5]:[11.5,66,82],[65,91,66],-6,0,0],
  ['腾空',[-16,54,63],[66,57,53],-4,2,right?59:75]
 ]
 const swing=[1,.72,.05,-.66,-1]
 for(const [i,[phase,support,recover,chest,head,lift]] of steps.entries()){
  const a=swing[i]*(right?1:-1)
  const card=pose('run-'+(half+2*i),(right?'远侧':'近侧')+phase,'跑步',
   [0,chest,head],right?recover:support,right?support:recover,
   [113-36*a,16-31*a],[48+21*a,-18+16*a],28-16*a,
   {cape:-7,skirt:3},lift)
  card.contact=i===4?'':foot
  runCards.push(card)
 }
}
export const stampAt=(doc,act,t)=>doc.form?.stamps?.[act]?.[editFrame(doc,act,t)]
export function capturePose(doc,act,t,id,name){
 const offsets={}
 for(const role of poseRoles){
  const local=editValue(doc,act,role,t,true),base=editValue(doc,act,role,t,false)
  const value=clean(local.map((v,i)=>v+base[i]))
  if(value.some(Boolean))offsets[role]=value
 }
 return {id,name,mix:motionMix(doc,act,t),offsets,contact:stampAt(doc,act,t)?.contact||''}
}
export function applyPose(doc,act,t,pose){
 const {id,name,mix,offsets}=pose
 if(doc.locked.includes('rig'))throw Error('信使骨架已锁定')
 const frame=editFrame(doc,act,t),keys=[]
 for(const role of poseRoles){
  if(doc.locked.includes(role))continue
  const base=doc.form?.pose?.[role]||zero
  const value=clean((offsets[role]||zero).map((v,i)=>v-base[i]))
  if(value.some(x=>Math.abs(x)>180))throw Error('姿势超出可编辑范围，请先检查整体姿势')
  keys.push([role,value])
 }
 const f=doc.form??={}
 f.stamps??={}
 f.stamps[act]??={}
 const before=f.stamps[act][frame]?.before??{}
 for(const [role] of keys)if(!Object.hasOwn(before,role))
  before[role]=f.keys?.[act+'.'+role]?.[frame]??null
 f.stamps[act][frame]={id,name,mix:{...mix},before,contact:pose.contact||''}
 for(const [role,value] of keys)writePose(doc,act,role,frame,true,value)
}
export function clearPose(doc,act,t){
 const frame=editFrame(doc,act,t),current=stampAt(doc,act,t)
 if(!current||doc.locked.includes('rig'))return
 const f=doc.form
 for(const [role,old] of Object.entries(current.before)){
  if(doc.locked.includes(role))continue
  if(old)writePose(doc,act,role,frame,true,old)
  else{
   const name=act+'.'+role,track=f.keys?.[name]
   if(track){delete track[frame];if(!Object.keys(track).length)delete f.keys[name]}
  }
 }
 delete f.stamps[act][frame]
 if(!Object.keys(f.stamps[act]).length)delete f.stamps[act]
 if(!Object.keys(f.stamps).length)delete f.stamps
 if(f.keys&&!Object.keys(f.keys).length)delete f.keys
 if(!Object.keys(f).length)delete doc.form
}
export function previewDoc(doc,pose){
 const {shape,length,socket,plant}=doc.form||{}
 const thumb={...doc,form:{shape,length,socket,plant},locked:[],keys:{}}
 applyPose(thumb,'idle',0,pose)
 return thumb
}

export function dropPose(doc,act,t,pose){
 if(!pose||!Number.isInteger(t)||t<0||t>durationOf(act))throw Error('无效的姿势或帧号')
 applyPose(doc,act,t,pose)
 const timeline=doc.form.timeline??={}
 timeline[act]??={curve:'smooth',inertia:100}
}
export function movePose(doc,act,from,to){
 if(!Number.isInteger(to)||to<0||to>durationOf(act))throw Error('无效的姿势帧号')
 const key=stampAt(doc,act,from)
 if(!key||editFrame(doc,act,from)===editFrame(doc,act,to))return
 if(stampAt(doc,act,to))throw Error('这里已有姿势，请移到空白帧')
 const pose=capturePose(doc,act,from,key.id,key.name)
 dropPose(doc,act,to,pose)
 clearPose(doc,act,from)
}
export function addRun(doc){
 if(doc.form?.timeline?.run)throw Error('跑步片段已存在')
 for(const [i,p] of runCards.entries())dropPose(doc,'run',i*2,p)
}
