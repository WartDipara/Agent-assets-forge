import {activeForm,isHinge,solveForm,factor,fit,mount,bracket,actionTimes,motionSamples,correction,editWeight} from './form.mjs'
import spec from '../assets/courier-form/registration.json' with {type:'json'}
export const courier=spec
export const isCourier=(doc,alt=false)=>!!doc.courier&&!alt
export const units=3
export function courierLayout(doc){
 const v=doc.values
 return Object.entries(spec.joints).map(([role,[u,w,parent]])=>{
  const [p,q]=parent?spec.joints[parent]:[u,w]
  const [dx,dy]=isHinge(role)?[0,0]:doc.offsets[role]||[0,0]
  const [l,t]=spec.origin[role]||[u,w]
  const [,,width,height]=doc.courier.rects[role]||[0,0,0,0]
  const [sx,sy]=fit(doc,role),[mx,my]=mount(doc,role)
  const angle=isHinge(role)?0:({sword:v.angle,cape:v.cape,armR:v.arm}[role]||0)+(doc.changes[role]||0)
  return {role,name:role,parent,x:(u-p)/units*mx+dx+(role==='sword'?v.grip:0),
   y:(q-w)/units*my+dy,angle,w:width/units*sx,h:height/units*sy,
   px:width?(u-l)/width:0,py:height?(w-t)/height:0}
 })
}
// Position of the companion underlay in the parent's local space.
export function joinRect(doc,role,name=role+'_join'){
 const r=doc.courier?.rects[name]
 if(!r)return null
 const [x,y]=spec.origin[name],[u,w]=spec.joints[role]
 const [sx,sy]=fit(doc,role).map(v=>v/units)
 return {name,r,x:(x-u)*sx,y:(y-w)*sy,w:r[2]*sx,h:r[3]*sy}
}

import poses from './figure.json' with {type:'json'}
import motion from '../scripts/courier-timing.json' with {type:'json'}
import {durationOf,settleWear,sequence} from './tween.mjs'
const rest=poses.idle[0],deg=180/Math.PI
const wrap=a=>a-360*Math.floor((a+180)/360)
const direction=([[u,v],[x,y]])=>Math.atan2(y-v,x-u)*deg
export function faceIndex(act,t){
 if((act==='hurt'&&t>=1&&t<16)||(act==='death'&&t>=3))return 2
 return act==='idle'&&t>=44&&t<47?1:0
}
export const faces=['head','blink','hurt']
export const limbs={legR:'shinR',shinR:'bootR',legL:'shinL',shinL:'bootL'}
export const limbRect=(doc,k,edge=false)=>{
 const name=(k.startsWith('leg')?'thigh':'calf')+(edge?'Edge':''),r=doc.courier.rects[name]
 const [u,v]=spec.origin[name]
 return {name,r,x:(u-68)/units,y:(v-73)*factor(doc,'stout')/units,w:r[2]/units,h:r[3]*factor(doc,'stout')/units}
}
export const visiblePart=(doc,k)=>!doc.hidden.includes(k)&&!(['hat','braid'].includes(k)&&doc.hidden.includes('head'))
export const cleanCloth=(doc,name)=>(name==='body'&&doc.hidden.includes('strap'))||
 (['armL','armR'].includes(name)&&doc.hidden.includes('collar'))
export const openPose=(doc,act,t)=>activeForm(doc,act,t)||spec.order.some(k=>doc.hidden.includes(k))
// Convert camera-space Blender joints to local DragonBones channels. The
// projected endpoint distance varies when a limb approaches the camera.
function project(figure){
 const r={},delta={}
 for(const [k,seg] of Object.entries(figure)){
  const [[x,y],,parent]=seg
  r[k]=wrap(direction(rest[k])-direction(seg))
  const [u,v]=rest[k][0]
  if(!parent){delta[k]={x:(x-u)/units,y:(v-y)/units,r:r[k]};continue}
  const [px,py]=figure[parent][0],[a,b]=rest[parent][0]
  const theta=r[parent]/deg,c=Math.cos(theta),s=Math.sin(theta)
  delta[k]={x:((x-px)*c-(y-py)*s-(u-a))/units,
   y:((v-b)-(x-px)*s-(y-py)*c)/units,r:wrap(r[k]-r[parent])}
 }
 return delta
}
const cache=new WeakMap()
export const sleeveEnds={armL:'foreL',foreL:'handL',armR:'foreR',foreR:'handR'}
export function sleeveAxis(k){
 const [[x,y],[u,v]]=rest[k]
 return {angle:Math.atan2(v-y,u-x),span:Math.hypot(v-y,u-x)/units}
}
export function sleeveStretch(k,dx,dy){
 return Math.min(1.45,Math.max(.56,Math.hypot(dx,dy)/sleeveAxis(k).span))
}
export function courierClip(doc,act){
 const duration=durationOf(act),hit=doc.values.hit,power=doc.values.strength/100
 const state=JSON.stringify([doc.form,power,hit,doc.values.head,doc.keys,doc.locked])
 if(cache.get(doc)?.key!==state)cache.set(doc,{key:state,clips:{}})
 const memo=cache.get(doc).clips
 if(memo[act])return memo[act]
 const times=sequence(doc,act)?Object.keys(doc.form.stamps[act]).map(Number):actionTimes(doc,act),weight=editWeight(doc,act),frames={},figures=[]
 const ticks=Array.from({length:duration+1},(_,i)=>i)
 const posesAt=ticks.map(t=>{
  const samples=motionSamples(doc,act,t)
  const sample=key=>samples.reduce((v,s)=>v+(motion[s.name][key]?.[s.i]||0)*s.weight,0)
  const figure=solveForm(doc,act,t,samples).figure
  figures.push(figure)
  const result=project(figure)
  for(const k of Object.keys(spec.joints)){
   if(result[k])continue
   const [turn,x,y]=correction(doc,act,k,t)
   result[k]={r:sample(k)+turn,x:sample(k+'X')+x/units,y:-y/units}
  }
  const live=weight(t)
  if(live){
   // A short tether: the pouch follows the carrying wrist partway, while
   // the strap remains anchored to the opposite shoulder.
   const [bx,by]=figure.body[0],[hx,hy]=figure.handL[0],theta=result.body.r/deg
   const clamp=(v,n)=>Math.max(-n,Math.min(n,v))
   const dx=clamp((hx-bx)*Math.cos(theta)-(hy-by)*Math.sin(theta)+139*factor(doc,'waist'),72)
   const dy=clamp((hx-bx)*Math.sin(theta)+(hy-by)*Math.cos(theta)-18,60)
   result.bag.x+=dx*.12*live;result.bag.y-=dy*.12*live;result.bag.r-=dx*.06*live
   // Aim the strap from shoulder towards the moving pouch. Gravity keeps
   // the hanging fabric closer to vertical as the upper body leans.
   const bag=result.bag
   result.strap.r+=live*clamp((Math.atan2(85,-252)-Math.atan2(85-bag.y*units,-252+bag.x*units))*deg,-10,10)
   const lean=result.pelvis.r+result.body.r
   bag.r-=live*clamp(.27*lean,-12,12)
   result.cape.r-=live*clamp(.32*lean,-15,15)
   result.braid.r-=live*clamp(.17*(lean+result.neck.r+result.head.r),-8,8)
   const lift=Math.max(0,result.legR.r,result.legL.r-76)
   result.skirt.r+=live*clamp((result.legL.r+result.legR.r)*.06+lift*.17,-7,11)
   result.skirt.y+=live*clamp(lift*.17,0,7)
  }
  return result
 })
 settleWear(doc,act,posesAt,figures)
 for(const k of Object.keys(spec.joints)){
  const keys=isHinge(k)?{}:doc.keys[act+'.'+k]||{}
  const series=posesAt.map(pose=>({...pose[k]}))
  for(let j=1;j<series.length;j++)series[j].r=series[j-1].r+wrap(series[j].r-series[j-1].r)
  frames[k]=[...new Set([...ticks,...Object.keys(keys).map(Number)])].filter(t=>t>=0&&t<=duration).sort((a,b)=>a-b)
   .map(t=>{
    const [i,j,f]=bracket(ticks,t),u=series[i],w=series[j],at=axis=>u[axis]+(w[axis]-u[axis])*f
    return {t,r:keys[t]??at('r'),x:at('x'),y:at('y')}
   })
 }
 return memo[act]={duration,hit,frames,times:[...new Set(times)]}
}
// A helper scales each textile along its projected axis. Scaling the
// anatomical parent itself would also stretch the foot and the next joint.
export function limbTrack(k,child,frames,duration){
 const list=frames[child.name]
 const values=list.map(({t,x,y},i)=>{
  const dx=child.x+x,dy=-child.y-y
  return {duration:(list[i+1]?.t??duration)-t,rotate:Math.atan2(dy,dx)*deg,x:Math.hypot(dx,dy)*units/150}
 })
 return {name:'cloth_'+k,
  rotateFrame:values.map(({duration,rotate})=>({duration,rotate,tweenEasing:0})),
  scaleFrame:values.map(({duration,x})=>({duration,x,y:1,tweenEasing:0}))}
}
export function displays(doc,layer,act,duration){
 const track=[]
 for(let t=0;t<duration;t++){
  const moving=t>=1||act==='move'||openPose(doc,act,t)
  const value=layer.name==='head'?faceIndex(act,t):layer.original?(moving?-1:0):moving?0:-1
  if(track.at(-1)?.value===value)track.at(-1).duration++
  else track.push({duration:1,value})
 }
 return track
}
