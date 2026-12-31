import {useRef,useState} from 'react'
import {Plus,Trash2} from 'lucide-react'
import {Props} from './api'
import {editFrame} from '../packages/form.mjs'
import {presets,runCards,stampAt,clearPose,dropPose,movePose,addRun} from '../packages/poses.mjs'
import {loops} from '../packages/tween.mjs'

export const dragType='application/x-forge-pose'
export function PoseTrack({doc,action,frame,play,scope,save,draft,finish,notify,seek,setAct,duration,edit,playing}:Props){
 const rail=useRef<HTMLDivElement>(null)
 const [hover,point]=useState<number|null>(null)
 const track=doc.form?.stamps?.[action]||{},options=doc.form?.timeline?.[action]
 const keys=Object.keys(track).map(Number).sort((a,b)=>a-b)
 const t=editFrame(doc,action,frame),current=!playing&&stampAt(doc,action,t)
 const locked=doc.locked.includes('rig')
 const at=(e:any)=>{
  const box=rail.current!.getBoundingClientRect()
  return Math.max(0,Math.min(duration,Math.round(duration*(e.clientX-box.left)/box.width)))
 }
 const position=(k:number)=>k/duration*100+'%'
 const goto=(k:number)=>{play(false);seek(k);scope(true)}
 const change=(fn:any,label:string,k=t)=>{
  if(locked)return
  try{save(fn,label);goto(k)}catch(e:any){notify(e.message)}
 }
 function relocate(from:number,to:number){
  const dest=editFrame(doc,action,to)
  if(from===dest)return goto(dest)
  change((d:any)=>movePose(d,action,from,dest),'移动姿势 · '+from+' → '+dest,dest)
 }
 function drop(e:any){
  e.preventDefault()
  point(null)
  if(locked)return
  const data=e.dataTransfer.getData(dragType),k=editFrame(doc,action,at(e))
  if(data.startsWith('frame:'))return relocate(+data.slice(6),k)
  const card=[...presets,...runCards,...(doc.poseLibrary||[])].find(p=>p.id===data)
  if(!card)return
  change((d:any)=>dropPose(d,action,k,card),'拖入姿势 · '+card.name+' · '+k+' F',k)
  edit()
 }
 function remove(k:number){
  change((d:any)=>clearPose(d,action,k),'移除姿势 · '+track[k].name,k)
 }
 function adjust(key:string,value:any){
  change((d:any)=>{d.form.timeline[action][key]=value},'修改补间参数')
 }
 const status=hover!==null?'落点 · '+editFrame(doc,action,hover)+' F':playing?'播放中 · '+keys.length+' 个姿势':current?current.name:options&&keys.length?'自动补间':'将姿势拖到下方轨道'
 return <div className={'poseTrack'+(hover!==null?' dropping':'')} onDragOver={e=>{
  if(locked||!e.dataTransfer.types.includes(dragType))return
  e.preventDefault();e.dataTransfer.dropEffect=e.dataTransfer.effectAllowed==='move'?'move':'copy'
  point(at(e))
 }} onDragLeave={e=>{if(!(e.relatedTarget instanceof Node)||!e.currentTarget.contains(e.relatedTarget))point(null)}} onDrop={drop}>
  <div className="sequenceControls">
   <strong>{status}</strong>
   {current&&<>{options&&<select disabled={locked} value={current.contact||''} aria-label="支撑脚" onChange={e=>change((d:any)=>{d.form.stamps[action][t].contact=e.target.value},'设置支撑脚')}>
    <option value="">自由</option><option value="L">近脚支撑</option><option value="R">远脚支撑</option>
   </select>}<button title="移除姿势" disabled={locked} onClick={()=>remove(t)}><Trash2/></button></>}
   <div className="grow"/>
   {!options&&keys.length>0&&<button className="outline" disabled={locked} onClick={()=>change((d:any)=>{d.form.timeline??={};d.form.timeline[action]={curve:"smooth",inertia:100}},"启用姿势补间")}>启用补间</button>}
   {options&&<>
    <select disabled={locked} aria-label="补间方式" value={options.curve} onChange={e=>adjust('curve',e.target.value)}>
     <option value="smooth">平滑补间</option><option value="linear">线性补间</option>
    </select>
    <label>惯性<input disabled={locked} aria-label="穿戴惯性" type="range" min="0" max="150" step="5" value={options.inertia}
     onChange={e=>{play(false);const v=+e.target.value;draft((d:any)=>{d.form.timeline[action].inertia=v})}}
     onPointerUp={()=>finish('穿戴惯性')} onKeyUp={()=>finish('穿戴惯性')}/>{options.inertia}%</label>
   </>}
   {!doc.form?.timeline?.run&&<button className="addRun" disabled={locked} onClick={()=>{change(addRun,'创建信使跑步循环');setAct('run')}}><Plus/>跑步示例</button>}
  </div>
  <div ref={rail} className="poseRail" data-duration={duration} onClick={e=>goto(at(e))}>
   {Array.from({length:duration+1},(_,k)=><i key={k} style={{left:position(k)}}>{k%(duration>32?6:4)===0||k===duration?k:''}</i>)}
   {keys.map((k,i)=>{
    const next=keys[i+1]??(loops(action)?keys[0]+duration:k)
    const support=track[k].contact
    const phase=support&&support===track[editFrame(doc,action,next)]?.contact?support:''
    return <div key={k} className="poseMark" style={{left:position(k)}}>
     {phase&&<span className={'stance '+phase} style={{width:((next-k)/duration*100)+'cqw'}}/>}
     <button className={k===t?'chosen':''} draggable={!locked} title={track[k].name+' · '+k+' F'} aria-label={'姿势帧 '+k+' '+track[k].name}
      onClick={e=>{e.stopPropagation();goto(k)}}
      onDragStart={e=>{play(false);e.dataTransfer.effectAllowed='move';e.dataTransfer.setData(dragType,'frame:'+k)}}
      onDragEnd={()=>point(null)}
      onKeyDown={e=>{
       if(['Delete','Backspace'].includes(e.key)){e.preventDefault();remove(k)}
       if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();relocate(k,Math.min(duration,Math.max(0,k+(e.key==='ArrowLeft'?-1:1))))}
      }}/>
    </div>
   })}
   <div className="poseCursor" style={{left:position(hover??frame)}}/>
   <input type="range" min="0" max={duration} value={frame} aria-label="当前帧" onClick={e=>e.stopPropagation()} onChange={e=>goto(+e.target.value)}/>
  </div>
 </div>
}
