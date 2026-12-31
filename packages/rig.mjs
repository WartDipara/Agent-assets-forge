import {activeForm,editWeight} from './form.mjs'
import {loops} from './tween.mjs'
// Source space: design pixels, local axes to the right and up. All time is in ticks @30Hz.
import {courier,courierLayout,courierClip,isCourier,joinRect,limbs,limbTrack,limbRect,visiblePart,cleanCloth,faces,displays,sleeveEnds,sleeveAxis,sleeveStretch} from './courier.mjs'
export {isCourier,joinRect}
export const slots=['cape','legL','legR','armL','body','head','sword','armR']
export const rects={head:[1,78,368,500],body:[369,66,333,496],armL:[732,83,167,478],armR:[1030,80,174,483],legL:[45,632,231,580],legR:[346,632,237,580],sword:[640,633,210,575],cape:[850,716,404,389]}
export const localized={head:'头部',body:'躯干',legL:'近侧大腿',legR:'远侧大腿',armL:'后臂',armR:'持剑臂',cape:'披风',sword:'短剑',root:'根节点'}
Object.assign(localized,{pelvis:'骨盆',neck:'颈部',hat:'贝雷帽',strap:'斜背带',skirt:'裙摆',shinL:'近侧小腿（膝）',shinR:'远侧小腿（膝）',handL:'提包手',handR:'持剑手',foreL:'提包前臂',foreR:'持剑前臂',bootL:'近侧脚（踝）',bootR:'远侧脚（踝）',bag:'邮包',braid:'辫结',collar:'披肩'})
export const slotsFor=(d,alt=false)=>isCourier(d,alt)?courier.order:slots
// A raised near forearm passes in front of the hair and shoulder cape.
// Use the evaluated joints, not a particular preset, for manual edits too.
function raised(m){
 return m.handL&&m.handL[5]<m.armL[5]-3&&m.handL[4]<m.body[4]
}
export function drawOrder(order,m){
 return raised(m)?[...order.filter(k=>k!=='foreL'),'foreL']:order
}
function sleeveOrder(layers,bones,frames,duration){
 const slots=layers.map((l,i)=>l.parent==='foreL'?i:-1).filter(i=>i>=0)
 if(!slots.length)return
 const front=slots.flatMap((k,n)=>[k,layers.length-slots.length+n-k]),frame=[]
 let last
 for(let t=0;t<duration;t++){
  const sample=Object.fromEntries(Object.entries(frames).map(([k,list])=>[k,list[t]?.t===t?list[t]:list.find(f=>f.t===t)]))
  const show=!!raised(matrices(bones,sample))
  if(last===show)frame.at(-1).duration++
  else frame.push({duration:1,zOrder:show?front:[]})
  last=show
 }
 return frame.some(f=>f.zOrder.length)?{frame}:undefined
}
export const rectsFor=(d,alt=false)=>isCourier(d,alt)?d.courier.rects:d.rects
export const atlasSize=(d,alt=false)=>isCourier(d,alt)?courier.size:1254
export function installCourier(d){
 d.courier={version:2,rects:structuredClone(courier.rects)}
 d.art.rig='courier-form'
 d.sd={...d.sd,rig:'courier-approved'}
 return d
}
export const actions=['idle','move','attack','hurt','death','skill']
export const courierActions=[...actions,'run']
export const actionsFor=(doc,alt=false)=>isCourier(doc,alt)&&doc.form?.timeline?.run?courierActions:actions
export const actionNames=['待机','移动','攻击','受击','倒地','技能','跑步']
export const kinds=['sheet','rig','motion','portrait','home','scene','fx']
export const categories=['角色设定','SD 战斗角色','战斗动作','剧情立绘','主页动态','场景画面','战斗特效']
export const ranges={
 size:['角色比例',60,145,100,'%'],head:['头部比例',70,130,100,'%'],arm:['持剑臂角度',-65,70,0,'°'],grip:['握点偏移',-42,42,0,'px'],angle:['剑身角度',-70,80,0,'°'],cape:['披风摆角',-65,65,0,'°'],width:['披风宽度',50,155,100,'%'],speed:['动作速度',25,200,100,'%'],strength:['动作幅度',0,155,100,'%'],hit:['命中帧',2,22,12,'帧'],zoom:['镜头缩放',100,165,105,'%'],pan:['水平位移',-80,80,0,'px'],parallax:['视差幅度',0,60,18,'px'],day:['环境亮度',35,115,100,'%'],portraitScale:['立绘比例',60,145,100,'%'],portraitX:['横向站位',-260,260,0,'px'],breath:['呼吸幅度',0,25,7,'px'],blink:['眨眼间隔',1,10,4,'s'],sway:['发梢摆幅',0,15,4,'°'],count:['粒子数量',2,90,30,'枚'],reach:['扩散半径',30,230,115,'px'],trail:['剑光宽度',1,30,10,'px'],time:['持续时间',100,1500,460,'ms'],scale:['画稿比例',50,170,100,'%'],offset:['水平位置',-250,250,0,'px']}
export const controls={sheet:['scale','offset'],rig:['size','head','arm','grip','angle','cape','width'],motion:['speed','strength','hit'],portrait:['portraitScale','portraitX'],home:['breath','blink','sway'],scene:['zoom','pan','parallax','day'],fx:['count','reach','trail','time']}
export const defaults=()=>Object.fromEntries(Object.entries(ranges).map(([key,r])=>[key,r[3]]))
export function runtimeDoc({values,art,expression,hidden}){
 return {values,art,expression,hidden}
}
export function newDoc(){
 return installCourier({version:1,values:defaults(),art:{sheet:'sheet',rig:'courier-form',guard:'guard',portrait:'portrait',scene:'town',home:'blink',front:'front'},expression:0,hidden:[],locked:[],locks:[],tints:{},paint:{},params:{},changes:{},mapping:{},keys:{},events:{},style:[],rules:[],refs:[],rects:structuredClone(rects),tools:[],notes:{},layers:{},offsets:{},skeletons:{},mesh:null})
}
const names={body:'Spine',armL:'LeftArm',armR:'RightHand',legL:'LeftLeg',legR:'RightLeg',head:'Skull',sword:'Weapon',cape:'Mantle',root:'Origin'}
const aliases={head:/head|skull|头/i,armR:/armr|right(hand|arm)|r_hand|右手/i,armL:/arml|leftarm|左臂/i,body:/body|spine|torso|躯干/i,legL:/legl|leftleg|左腿/i,legR:/legr|rightleg|右腿/i,sword:/weapon|sword|剑/i,cape:/cloak|cape|mantle|披风/i,root:/origin|root|根/i}
export function mapRig(bones,override={}){
 const matches={},missing=[]
 for(const [role,re] of Object.entries(aliases)){
  const list=bones.filter(b=>override[role]!==undefined?b.name===override[role]:re.test(b.name))
  if(list.length===1&&!Object.values(matches).includes(list[0].name))matches[role]=list[0].name
  else missing.push(role)
 }
 return {matches,missing}
}
export function layout(doc,target=false){
 if(isCourier(doc,target))return courierLayout(doc)
 const v=doc.values,tall=target?1.15:1,len=target?112:136,shoulder=target?43:52
 const pieces=[
 ['root',null,0,0,0,0,0],['body','root',0,178*tall,0,145,192*tall,.5,.49],
 ['legL','root',-25,115*tall,-8,57,132*tall,.5,.16],['legR','root',20,115*tall,8,57,132*tall,.5,.16],
 ['head','body',2,84*tall,0,214*v.head/100,260*v.head/100,.5,.77],
 ['armL','body',-shoulder,36*tall,-24,48,len,.5,.13],
 ['armR','body',shoulder,36*tall,39+v.arm,48,len,.5,.13],
 ['sword',target?'helper':'armR',0,target?0:-len*.75,-90+v.angle,58,170,.5,.81],
 ['cape','body',-40,47*tall,v.cape,140*v.width/100,124,.86,.13]]
 if(target)pieces.splice(7,0,['helper','armR',0,-len*.75,0,0,0])
 return pieces.map(([role,parent,x,y,angle,w,h,px=.5,py=.5])=>{
  const [dx,dy]=doc.offsets[(target?'guard.':'')+role]||[0,0]
  return {role,name:target?(names[role]||'WristLink'):role,parent:parent&&(target?names[parent]||'WristLink':parent),x:x+dx+(role==='sword'?v.grip:0),y:y+dy,angle:angle+(doc.changes[(target?'guard.':'')+role]||0),w,h,px,py}
 })
}
const tracks={
 idle:{body:[0,1,0,-1,0],head:[0,-2,0,2,0],cape:[0,-8,0,4,0],armR:[0,-4,0,3,0]},
 move:{body:[-5,-8,-5,-8,-5],armL:[-25,0,50,0,-25],armR:[26,0,-26,0,26],legL:[-24,0,31,0,-24],legR:[24,0,-31,0,24],cape:[-20,-28,-22,-28,-20]},
 attack:{body:[0,14,-24,-13,0],head:[0,4,-8,-3,0],armR:[0,92,47,-19,0],sword:[0,-28,-104,-112,0],cape:[0,-17,16,-5,0],armL:[0,20,-54,-30,0]},
 hurt:{body:[0,24,13,6,0],head:[0,17,10,0,0],armR:[0,20,18,-5,0],cape:[0,25,5,0,0]},
 death:{root:[0,9,54,88,90],armR:[0,-20,-30,-37,-39],head:[0,8,12,12,12]},
 skill:{armR:[0,121,34,4,0],sword:[0,23,-100,-86,0],body:[0,9,-18,-9,0],head:[0,10,-4,-4,0],cape:[0,-50,14,-8,0]}}
export function clip(doc,act,target=false){
 if(isCourier(doc,target))return courierClip(doc,act)
 const duration=act==='idle'?60:act==='skill'?32:24
 const hit=doc.values.hit
 const times=['attack','skill'].includes(act)?[0,Math.floor(hit/2),hit,Math.round((hit+duration)/2),duration]:Array.from({length:5},(_,i)=>i*duration/4)
 const bones=layout(doc,target),{matches,missing}=mapRig(bones,target?doc.mapping:{})
 if(missing.length)throw Error('请修正骨骼映射 '+missing.join(' / '))
 const frames={}
 for(const role of Object.keys(matches)){
   const values=tracks[act]?.[role]||[0,0,0,0,0]
   const source=doc.keys[act+'.'+role]||{}
   const keys=target?{...source,...doc.keys['guard.'+act+'.'+role]}:source
   // Preserve target overrides. Compensate for the target's shorter sword arm.
   function retarget(r,t){
    if(!target||role!=='armR'||doc.keys['guard.'+act+'.'+role]?.[t]!==undefined)return r
    const bind=matrices(layout(doc))
    const src={x:bind.sword[4]-bind.armR[4],y:bind.sword[5]-bind.armR[5]}
    const dst=bones.find(b=>b.role==='helper')
    const rad=r*Math.PI/180
    return r+Math.atan2((Math.hypot(src.x,src.y)/Math.hypot(dst.x,dst.y)-1)*Math.sin(rad),1)*180/Math.PI
   }
   const angleAt=t=>{
    const k=times.indexOf(t)
    return k>=0?values[k]*doc.values.strength/100:0
   }
   frames[matches[role]]=[...new Set([...times,...Object.keys(keys).map(Number)])].filter(t=>Number.isFinite(t)&&t>=0&&t<=duration).sort((a,b)=>a-b).map(t=>({t,r:retarget(keys[t]??angleAt(t),t),y:role==='body'?(act==='idle'?5*Math.sin(t/duration*2*Math.PI):act==='move'?Math.abs(Math.sin(t/duration*Math.PI*2))*9:0):0}))
 }
 return {duration,hit,frames,times}
}
export function matrices(bones,pose={}){
 const out={}
 for(const b of bones){
  const [a,f,c,d,x,y]=out[b.parent]||[1,0,0,1,0,0],r=-(b.angle+(pose[b.name]?.r||0))*Math.PI/180
  const cos=Math.cos(r),sin=Math.sin(r),dy=-b.y-(pose[b.name]?.y||0)
  const dx=b.x+(pose[b.name]?.x||0)
  out[b.name]=[a*cos+c*sin,f*cos+d*sin,c*cos-a*sin,d*cos-f*sin,x+a*dx+c*dy,y+f*dx+d*dy]
 }
 return out
}
export function capeMesh(bones,b,doc,target){
 const binds=matrices(bones),pars=doc.mesh||{},factor=pars.weight??.72
 const ids=[bones.indexOf(b),bones.findIndex(k=>k.role==='body')]
 const vertices=[],uvs=[],triangles=[],weights=[]
 for(let y=0;y<3;y++)for(let x=0;x<3;x++){
  const n=y*3+x,delta=pars.vertices?.[n]||[0,0],weight=pars.weights?.[n]??(factor+(1-factor)*y/2)
  vertices.push((x/2-b.px)*b.w+delta[0],(y/2-b.py)*b.h+delta[1]);uvs.push(x/2,y/2)
  weights.push(2,ids[0],weight,ids[1],1-weight)
  if(x<2&&y<2)triangles.push(n,n+1,n+3,n+1,n+4,n+3)
 }
 return {name:'cape',type:'mesh',vertices,uvs,triangles,weights,slotPose:binds[b.name],bonePose:ids.flatMap(i=>[i,...binds[bones[i].name]])}
}
export function dragon(doc,target=false,tag='unit'){
 const bones=layout(doc,target),byRole=Object.fromEntries(bones.map(b=>[b.role,b]))
 const main=isCourier(doc,target),rectangles=rectsFor(doc,target),size=atlasSize(doc,target)
 const layers=[]
 for(const name of slotsFor(doc,target)){
  if(main&&name==='legR'&&['legL','legR'].some(k=>visiblePart(doc,k)))layers.push({name:'hipVolume',parent:'pelvis',join:joinRect(doc,'pelvis','hipVolume')})
  if(main?!visiblePart(doc,name):doc.hidden.includes(name))continue
  const join=main&&joinRect(doc,name)
  if(join)layers.push({name:join.name,parent:name,join})
  const original=main&&!!limbs[name]
  if(main&&cleanCloth(doc,name))continue
  if(original)for(const edge of [true,false])for(const k of [name,limbs[name]])layers.push({name:(edge?'edge_':'cloth_')+k,parent:'cloth_'+k,join:limbRect(doc,k,edge)})
  layers.push({name,parent:name,original})
 }
 const atlas={name:tag,imagePath:'atlas.png',width:size,height:size,SubTexture:Object.entries(rectangles).map(([name,[x,y,width,height]])=>({name,x,y,width,height}))}
 const animations=actionsFor(doc,target).map(name=>{
   const {duration,frames,hit}=clip(doc,name,target)
   const a={name,duration,playTimes:loops(name)?0:1,bone:Object.entries(frames).map(([name,list])=>({name,
    rotateFrame:list.map(({t,r},i)=>({duration:(list[i+1]?.t??duration)-t,rotate:-r,tweenEasing:0})),
    translateFrame:list.map(({t,y,x},i)=>({duration:(list[i+1]?.t??duration)-t,x:x||0,y:-y,tweenEasing:0}))}))}
   if(main){
    if(activeForm(doc))a.zOrder=sleeveOrder(layers,bones,frames,duration)
    for(const [k,child] of Object.entries(limbs))a.bone.push(limbTrack(k,byRole[child],frames,duration))
    a.slot=layers.filter(l=>l.join||l.original||l.name==='head').map(l=>({name:l.name,displayFrame:displays(doc,l,name,duration)}))
   }
   if(['attack','skill'].includes(name))a.frame=[{duration:hit},{duration:duration-hit,event:'hit'}]
   return a
 })
 const arm={name:'Courier',type:'Armature',frameRate:30,bone:bones.map(b=>({name:b.name,...(b.parent?{parent:b.parent}:{}),transform:{x:b.x,y:-b.y,skX:-b.angle,skY:-b.angle}})),
 slot:layers.map(l=>({name:l.name,parent:byRole[l.parent]?.name??l.parent,displayIndex:main&&(l.join||l.original)?displays(doc,l,'idle',1)[0].value:0})),skin:[{name:'default',slot:layers.map(({name,join})=>{
  if(join)return {name,display:[{name:join.name,type:'image',transform:{x:join.x+join.w/2,y:join.y+join.h/2,scX:join.w/join.r[2],scY:join.h/join.r[3]}}]}
  const b=byRole[name],r=rectangles[name]
  if(name==='cape')return {name,display:[capeMesh(bones,b,doc,target)]}
  const display={name,type:'image',transform:{x:(.5-b.px)*b.w,y:(.5-b.py)*b.h,scX:b.w/r[2],scY:b.h/r[3]}}
  return {name,display:main&&name==='head'?faces.map(name=>({...display,name})):[display]}
 })}],animation:animations,defaultActions:[{gotoAndPlay:'idle'}]}
 if(main)for(const k of Object.keys(limbs))arm.bone.push({name:'cloth_'+k,parent:k})
 // Nonuniform sleeve stretch lives on an auxiliary bone. Rotate the art
 // back out of its basis so neither the hand nor its weapon is stretched.
 if(main&&activeForm(doc))for(const [k,end] of Object.entries(sleeveEnds)){
  const {angle}=sleeveAxis(k),a=angle*180/Math.PI,child=byRole[end],name='sleeve_'+k
  arm.bone.push({name,parent:k,transform:{skX:a,skY:a}})
  for(const slot of arm.slot.filter(s=>s.parent===k)){
   slot.parent=name
   const m=arm.skin[0].slot.find(s=>s.name===slot.name).display[0].transform
   const {x,y}=m,c=Math.cos(angle),sn=Math.sin(angle)
   Object.assign(m,{x:c*x+sn*y,y:c*y-sn*x,skX:-a,skY:-a})
  }
  for(const anim of animations){
   const list=clip(doc,anim.name).frames[end],weight=editWeight(doc,anim.name)
   anim.bone.push({name,scaleFrame:list.map(({x,y,t},i)=>({duration:(list[i+1]?.t??anim.duration)-t,
    x:1+weight(t)*(sleeveStretch(k,child.x+x,child.y+y)-1),y:1,tweenEasing:0}))})
  }
 }
 return {atlas,skeleton:{version:'5.5',compatibleVersion:'5.5',name:tag,frameRate:30,armature:[arm]}}
}
