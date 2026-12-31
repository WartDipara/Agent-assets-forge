import {Vector3,Quaternion,Euler,Matrix4} from 'three'
import angles from './leg-angles.json' with {type:'json'}
import source from './figure.json' with {type:'json'}
import timing from '../scripts/courier-timing.json' with {type:'json'}
import {durationOf,loops,span,interpolate,sequence} from './tween.mjs'

// Camera coordinates in original pixels. X right, Y down, Z away from the lens.
// The Blender model and the DragonBones exporter consume the same evaluated rig.
export const bind=source.idle[0],sockets=['armL','armR','legL','legR'],anatomy=Object.keys(bind)
export const proportions={
 shoulder:['肩宽',80,125],waist:['腰围',80,120],hip:['骨盆宽度',80,125],body:['上身长度',78,128],
 pelvis:['骨盆高度',82,122],neck:['颈长',78,118],arm:['上臂长度',80,125],fore:['前臂长度',80,125],
 leg:['大腿长度',78,130],shin:['小腿长度',78,130],stout:['腿部粗细',80,124],boot:['靴子大小',84,120]
}
const V=a=>new Vector3(...a)
const axes=Object.fromEntries(anatomy.map(k=>[k,V(bind[k][1]).sub(V(bind[k][0])).normalize()]))
const rad=Math.PI/180
export const zero=[0,0,0]
export const factor=(doc,k)=>(doc.form?.shape?.[k]??100)/100
export function boneScale(doc,k){
 const ratio=(doc.form?.length?.[k]??100)/100
 if(k==='head')return doc.values.head/100
 return ratio*factor(doc,k.replace(/[LR]$/,''))
}
export const thickness=(doc,k)=>k==='head'||k.startsWith('boot')?boneScale(doc,k):
 k==='pelvis'?factor(doc,'hip'):k==='body'?factor(doc,'shoulder'):/^(leg|shin)/.test(k)?factor(doc,'stout'):1
function globalEdits(doc){
 const f=doc.form
 return doc.values.head!==100||doc.values.strength!==100||!!f&&(
  Object.values(f.shape||{}).some(v=>v!==100)||Object.values(f.length||{}).some(v=>v!==100)||
  [f.socket,f.pose].some(g=>Object.values(g||{}).some(a=>a.some(Boolean))))
}
export function activeForm(doc,act,t){
 return globalEdits(doc)||!!sequence(doc,act)||Object.entries(doc.form?.keys||{}).some(([track,g])=>
  act===undefined?Object.keys(g).length:track.startsWith(act+'.')&&g[editFrame(doc,act,t)])
}
// Fade secondary motion only in the spans touched by local edits. Keeping a
// single pose in "move" must not change the idle art or the other clips.
export function editWeight(doc,act){
 if(globalEdits(doc)||sequence(doc,act))return ()=>1
 const keys=new Set()
 for(const [name,track] of Object.entries(doc.form?.keys||{})){
  if(name.startsWith(act+'.'))for(const k of Object.keys(track))keys.add(+k)
 }
 if(!keys.size)return ()=>0
 const times=[...new Set([...actionTimes(doc,act),...keys])].sort((a,b)=>a-b)
 const weight=i=>Number(keys.has(editFrame(doc,act,times[i])))
 return t=>{
  const [i,j,u]=bracket(times,t)
  return weight(i)*(1-u)+weight(j)*u
 }
}
export function actionTimes(doc,act){
 if(act==='run')return [0,durationOf(act)]
 const t=timing[act].t,duration=t.at(-1),hit=doc.values.hit
 return ['attack','skill'].includes(act)?t.map(f=>Math.round(f<=12?f*hit/12:hit+(f-12)*(duration-hit)/(duration-12))):t
}
export function bracket(times,t){
 const i=t<=0?0:times.findLastIndex(v=>v<=t),j=Math.min(times.length-1,i+1)
 return [i,j,Math.min(1,Math.max(0,(t-times[i])/(times[j]-times[i]||1)))]
}
// Additive keys ease back to the adjacent Blender knot and wrap at loop ends.
export function editFrame(doc,act,frame){
 return loops(act)&&frame===durationOf(act)?0:frame
}
export function correction(doc,act,role,frame){
 const keys=doc.form?.keys?.[act+'.'+role]
 if(!keys)return zero
 const times=actionTimes(doc,act),end=times.at(-1),loop=loops(act)
 const at=t=>keys[loop&&t===end?0:t]||zero
 if(keys[frame])return keys[frame]
 const tween=sequence(doc,act)
 if(tween&&Object.keys(keys).length)return interpolate(keys,act,frame,role,tween.curve)
 const list=[...new Set([...times,...Object.keys(keys).map(Number)])].sort((a,b)=>a-b)
 const [i,j,u]=bracket(list,frame)
 return at(list[i]).map((v,n)=>v+(at(list[j])[n]-v)*u)
}
export function editValue(doc,act,role,t,local){
 return local?correction(doc,act,role,t):doc.form?.pose?.[role]||zero
}
export function writePose(doc,act,role,t,local,value){
 const f=doc.form??={}
 if(local){
  f.keys??={}
  const track=f.keys[act+'.'+role]??={}
  track[editFrame(doc,act,t)]=value
 }else{
  f.pose??={}
  f.pose[role]=value
 }
}
// A pose keeps its source sample as well as its editable joint offsets.
// Otherwise pasting an idle pose onto a moving frame adds the running swing
// twice. Store references into the immutable Blender clips, never world pixels.
function mixSamples(a,b,u){
 if(!u)return a
 if(u===1)return b
 const weights={}
 for(const [set,factor] of [[a,1-u],[b,u]])for(const [key,v] of Object.entries(set))
  weights[key]=(weights[key]||0)+v*factor
 return Object.fromEntries(Object.entries(weights).filter(([,v])=>Math.abs(v)>1e-10))
}
export function motionMix(doc,act,t){
 const stamps=doc.form?.stamps?.[act],times=actionTimes(doc,act),power=doc.values.strength/100
 const tween=sequence(doc,act)
 if(tween){
  const {values:[,a,b],u}=span(stamps,act,t)
  return mixSamples(a.mix,b.mix,tween.curve==='linear'?u:u*u*(3-2*u))
 }
 if(act==='run')return {'idle.0':1}
 const at=n=>stamps?.[editFrame(doc,act,n)]?.mix??
  mixSamples({'idle.0':1},{[act+'.'+times.lastIndexOf(n)]:1},power)
 const ticks=stamps?[...new Set([...times,...Object.keys(stamps).map(Number)])].sort((a,b)=>a-b):times
 const [i,j,u]=bracket(ticks,t)
 return mixSamples(at(ticks[i]),at(ticks[j]),u)
}
export function motionSamples(doc,act,t){
 return Object.entries(motionMix(doc,act,t)).map(([key,weight])=>{
  const [name,i]=key.split('.')
  return {name,i,weight,points:source[name][i],angles:angles[name][i]}
 })
}
// Per-leg Blender channels. All three segments share one moving plane.
// A signed bend is never interpolated as unrelated Cartesian endpoints.
export const isHinge=k=>/^(shin|boot)[LR]$/.test(k)
const bounded=(v,a,b)=>Math.max(a,Math.min(b,v))
// Flexion is signed relative to the thigh, never the screen or gravity.
// A forward kick can bring the ankle ahead of the knee without inversion.
const kneeRange=[3,115],footRange=[42,82]
function channels(doc,act,t,side,samples=motionSamples(doc,act,t)){
 const p=angles.idle[0][side].map((_,n)=>samples.reduce((v,s)=>v+s.angles[side][n]*s.weight,0))
 p[0]=bounded(p[0],-48,105)
 p[1]=bounded(p[1],...kneeRange)
 p[2]=bounded(p[2],...footRange)
 return p
}
function axisFor([,,,yaw,roll]){
 const a=yaw*rad,b=roll*rad
 return new Vector3(Math.cos(a)*Math.cos(b),-Math.cos(a)*Math.sin(b),Math.sin(a))
}
function planar(p,[,,,yaw,roll]){
 const v=new Vector3(Math.sin(yaw*rad)*Math.sin(p*rad),Math.cos(p*rad),-Math.cos(yaw*rad)*Math.sin(p*rad))
 return v.applyAxisAngle(new Vector3(0,0,1),-roll*rad)
}
function swingAngle(doc,act,t,side,p){
 const k='leg'+side
 return bounded(p[0]+editValue(doc,act,k,t,false)[0]+editValue(doc,act,k,t,true)[0],-48,105)
}
export function hingeInfo(doc,act,k,t,local,p=channels(doc,act,t,k.at(-1))){
 const knee=k.startsWith('shin'),base=p[knee?1:2]
 const [min,max]=knee?kneeRange:footRange
 const neutral=base+editValue(doc,act,k,t,!local)[0]
 return {base,min,max,neutral,value:bounded(neutral+editValue(doc,act,k,t,local)[0],min,max)}
}
function legRotation(doc,act,t,k,offset,p){
 const normal=axisFor(p)
 if(isHinge(k)){
  const {base,value}=hingeInfo(doc,act,k,t,true,p)
  return new Quaternion().setFromAxisAngle(normal,(value-base)*rad*(k.startsWith('shin')?1:-1))
 }
 // Hip rotation carries the entire hinge. There is no calf yaw control.
 const swing=swingAngle(doc,act,t,k.at(-1),p)-p[0]
 return new Quaternion().setFromAxisAngle(planar(0,p),-bounded(offset.z,-30,30)*rad)
  .multiply(new Quaternion().setFromAxisAngle(planar(90,p),bounded(offset.y,-32,32)*rad))
  .multiply(new Quaternion().setFromAxisAngle(normal,-swing*rad))
}
// Match Blender's align_roll: restoring only the long axis loses which side
// of the knee is anterior when the hip turns or the leg is foreshortened.
function legFrame(axis,normal){
 const front=axis.clone().cross(normal).normalize()
 return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(front,axis,front.clone().cross(axis)))
}
const inverseBind=Object.fromEntries(anatomy.filter(k=>/^(leg|shin|boot)/.test(k)).map(k=>
 [k,legFrame(axes[k],axisFor(angles.idle[0][k.at(-1)])).invert()]))

// Compute the arc in 3D. An orthographic projection can turn it into an
// ellipse or a straight line, so a signed screen angle is not sufficient.
export function dragArc(doc,act,t,k,local,pose){
 const side=k.at(-1),p=channels(doc,act,t,side),hinge=isHinge(k)
 const swing=swingAngle(doc,act,t,side,p)
 const {min,max,value,neutral}=hinge?hingeInfo(doc,act,k,t,local,p):
  {min:-48,max:105,value:swing,neutral:p[0]+editValue(doc,act,k,t,!local)[0]}
 const [a,b]=pose.figure[k],axis=axisFor(p).applyQuaternion(pose.delta[k])
 const start=V(a),segment=V(b).sub(start),sign=k.startsWith('shin')?1:-1
 const points=[],limit=hinge?180:90
 for(let deg=Math.round(bounded(min-neutral,-limit,limit));deg<=Math.round(bounded(max-neutral,-limit,limit));deg++){
  const v=segment.clone().applyAxisAngle(axis,(bounded(deg+neutral,min,max)-value)*rad*sign)
  points.push({deg,tip:v.add(start).toArray()})
 }
 return points
}
export function sourceAt(doc,act,t,samples=motionSamples(doc,act,t)){
 if(samples.length===1&&samples[0].weight===1)return samples[0].points
 const result={}
 for(const k of anatomy){
  const [h,b,p]=bind[k]
  const pos=n=>samples.reduce((v,s)=>v.addScaledVector(V(s.points[k][n]),s.weight),new Vector3())
  const start=pos(0),direction=pos(1).sub(start)
  direction.setLength(V(b).distanceTo(V(h)))
  result[k]=[start.toArray(),start.add(direction).toArray(),p]
 }
 for(const side of ['L','R']){
  const p=channels(doc,act,t,side,samples),[swing,flex,pitch]=p
  let start=V(result['leg'+side][0])
  for(const [k,angle,len] of [['leg',swing,154],['shin',swing-flex,137],['boot',swing-flex+pitch,133]]){
   const end=start.clone().addScaledVector(planar(angle,p),len)
   result[k+side]=[start.toArray(),end.toArray(),bind[k+side][2]]
   start=end
  }
 }
 return result
}
export function angleQuat([turn,pitch,yaw]){
 return new Quaternion().setFromEuler(new Euler(pitch*rad,-yaw*rad,-turn*rad,'ZXY'))
}
export function quatAngles(q){
 const e=new Euler().setFromQuaternion(q,'ZXY')
 return [-e.z/rad,e.x/rad,-e.y/rad]
}
const contactPts={bootL:[[154,1099],[156,1116],[166,1132],[188,992],[198,978],[188,1141],[320,1104]],
 bootR:[[677,1215],[714,1230],[790,1229],[889,1203]]}
function floor(figure,doc){
 let bottom=-Infinity
 for(const [name,points] of Object.entries(contactPts)){
  const [[x,y],[u,v]]=figure[name],[ox,oy]=bind[name][0],dir=axes[name]
  const a=Math.atan2(v-y,u-x)-Math.atan2(dir.y,dir.x)
  for(const [a0,b0] of points)bottom=Math.max(bottom,y+((a0-ox)*Math.sin(a)+(b0-oy)*Math.cos(a))*(doc?boneScale(doc,name):1))
 }
 return bottom
}
function rawForm(doc,act,t,samples=motionSamples(doc,act,t)){
 const src=sourceAt(doc,act,t,samples),figure={},delta={},rotation={}
 const legs={L:channels(doc,act,t,'L',samples),R:channels(doc,act,t,'R',samples)}
 for(const k of anatomy){
  const [a,b,parent]=src[k]
  const start=V(a),vector=V(b).sub(start)
  const offset=V(doc.form?.pose?.[k]||zero).add(V(correction(doc,act,k,t)))
  if(parent){
   const attached=bind[parent][1].every((v,i)=>Math.abs(v-bind[k][0][i])<.002)
   if(attached)start.copy(V(figure[parent][1]))
   else{
    const isArm=k.startsWith('arm'),end=isArm?1:0
    const rel=start.clone().sub(V(src[parent][end]))
    if(sockets.includes(k)){
     rel.multiplyScalar(factor(doc,isArm?'shoulder':'hip')).add(V(doc.form?.socket?.[k]||zero))
    }
    start.copy(V(figure[parent][end])).add(rel.applyQuaternion(delta[parent]))
   }
  }
  const plane=inverseBind[k]&&legs[k.at(-1)]
  const edit=plane?legRotation(doc,act,t,k,offset,plane):angleQuat(offset.toArray())
  delta[k]=parent?delta[parent].clone().multiply(edit):new Quaternion()
  const dir=vector.clone().normalize()
  const restToPose=plane?legFrame(dir,axisFor(plane)).multiply(inverseBind[k]):new Quaternion().setFromUnitVectors(axes[k],dir)
  rotation[k]=delta[k].clone().multiply(restToPose)
  const tail=vector.multiplyScalar(boneScale(doc,k)).applyQuaternion(delta[k]).add(start)
  figure[k]=[start.toArray(),tail.toArray(),parent]
 }
 // Preserve authored air time. A free root override is applied after planting.
 const shift=V(doc.form?.pose?.root||zero).add(V(correction(doc,act,'root',t)))
 if(doc.form?.plant!==false){
  const grounded=bounded(samples.reduce((v,s)=>v+(s.name==='death'?0:s.weight),0),0,1)
  shift.y+=grounded*(floor(src)-floor(figure,doc))
 }
 for(const seg of Object.values(figure))for(const p of seg.slice(0,2)){
  p[0]+=shift.x;p[1]+=shift.y;p[2]+=shift.z
 }
 return {figure,rotation,delta}
}

// The two original painted soles have different pivots. Measure the ball
// of the foot after projection so the in-place run matches ground speed.
export function supportX(figure,doc,side){
 const k='boot'+side,[[x,y],[u,v]]=figure[k],dir=axes[k]
 const [ox,oy]=bind[k][0],[px,py]=side==='L'?[156,1116]:[845,1215]
 const a=Math.atan2(v-y,u-x)-Math.atan2(dir.y,dir.x)
 return x+((px-ox)*Math.cos(a)-(py-oy)*Math.sin(a))*boneScale(doc,k)
}
function translateY(figure,y){
 for(const [a,b] of Object.values(figure)){a[1]+=y;b[1]+=y}
}
export function solveForm(doc,act,t,samples=motionSamples(doc,act,t)){
 const pose=rawForm(doc,act,t,samples)
 if(doc.form?.plant===false||!sequence(doc,act))return pose
 const stamps=doc.form.stamps[act]
 if(stamps[editFrame(doc,act,t)]||Object.keys(stamps).length<2)return pose
 const {p,a,b,q,u,values:[prev,left,right,next]}=span(stamps,act,t)
 if(!u||(!left.contact&&!right.contact))return pose
 const at=n=>rawForm(doc,act,loops(act)?(n%durationOf(act)+durationOf(act))%durationOf(act):n).figure
 const {figure,delta,rotation}=pose
 const side=left.contact
 const leg='leg'+side,shin='shin'+side,boot='boot'+side
 const edited=k=>doc.form.keys?.[act+'.'+k]?.[t]||doc.locked.includes(k)
 if(edited('root')||edited('pelvis'))return pose
 if(side&&side===right.contact){
  if([leg,shin,boot].some(edited))return pose
  const first=supportX(at(a),doc,side),last=supportX(at(b),doc,side)
  const goal=first+(last-first)*u
  // Solve a small hip adjustment along the actual 3D hinge arc. Rotate
  // all distal segments together: no scaling, ankle twist, or knee flip.
  const hip=V(figure[leg][0])
  const normal=axisFor(channels(doc,act,t,side,samples)).applyQuaternion(delta[leg])
  const projected=theta=>figure[boot].slice(0,2).map(end=>V(end).sub(hip).applyAxisAngle(normal,theta).add(hip).toArray())
  const x=theta=>supportX({[boot]:projected(theta)},doc,side)
  let theta=0
  for(let i=0;i<4;i++){
   const value=x(theta),slope=(x(theta+.0001)-value)*10000
   if(Math.abs(slope)<5)break
   theta=bounded(theta+(goal-value)/slope,-6*rad,6*rad)
  }
  const turn=new Quaternion().setFromAxisAngle(normal,theta)
  const oldFloor=floor(figure,doc)
  for(const k of [leg,shin,boot]){
   delta[k].premultiply(turn);rotation[k].premultiply(turn)
   for(const end of figure[k].slice(0,2))V(end).sub(hip).applyQuaternion(turn).add(hip).toArray(end)
  }
  translateY(figure,oldFloor-floor(figure,doc))
 }else if((side&&!right.contact&&next.contact)||(!side&&right.contact&&prev.contact)){
  // Free flight uses a parabola through release, airborne key and landing.
  // Keep authored clearance when the arc would cause a ground collision.
  const [i,j,k]=side?[a,b,q]:[p,a,b]
  if(i<j&&j<k){
   const height=(m,n,l)=>at(m).pelvis[0][1]*(t-n)*(t-l)/((m-n)*(m-l))
   const target=height(i,j,k)+height(j,i,k)+height(k,i,j)
   translateY(figure,Math.min(1230-floor(figure,doc),target-figure.pelvis[0][1]))
  }
 }
 return pose
}
export function fit(doc,k){
 const chest=factor(doc,'shoulder'),waist=factor(doc,'waist'),hip=factor(doc,'hip'),torso=boneScale(doc,'body')
 const head=doc.values.head/100
 if(['hat','braid','head'].includes(k))return [head,head]
 if(['body','strap'].includes(k))return [(chest+waist)/2,torso]
 if(k==='skirt')return [hip*.62+waist*.38,boneScale(doc,'pelvis')*.65+factor(doc,'leg')*.35]
 if(k==='pelvis')return [hip,boneScale(doc,k)]
 if(k==='collar')return [chest,Math.sqrt(torso)]
 if(k==='cape')return [chest*doc.values.width/100,torso]
 if(k.startsWith('boot'))return [boneScale(doc,k),boneScale(doc,k)]
 return [1,1]
}
export function mount(doc,k){
 if(['hat','braid'].includes(k))return fit(doc,k)
 if(['cape','collar','strap','bag'].includes(k))return [k==='bag'?factor(doc,'waist'):factor(doc,'shoulder'),boneScale(doc,'body')]
 if(k==='skirt')return fit(doc,'pelvis')
 return [1,1]
}
