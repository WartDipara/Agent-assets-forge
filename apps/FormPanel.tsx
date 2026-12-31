import {useState} from 'react'
import {RotateCcw,KeyRound,ExternalLink} from 'lucide-react'
import {Props} from './api'
import {anatomy,isHinge,hingeInfo,proportions,editFrame,editValue,writePose,sockets,zero} from '../packages/form.mjs'
import {localized} from '../packages/rig.mjs'
import {wearables} from '../packages/poses.mjs'

export function FormPanel({doc,role,select,action,frame,tab,changeTab,local,scope,draft,save,finish,play,Slider}:Props){
 const [gear,pick]=useState('bag')
 if(tab==='gear'){role=gear;local=true}
 const f=doc.form||{},id=action+'.'+role,t=editFrame(doc,action,frame)
 const hasKey=!!f.keys?.[id]?.[t],pose=editValue(doc,action,role,frame,local)
 const hinge=isHinge(role)?hingeInfo(doc,action,role,frame,local):null
 const thigh=role.startsWith('leg')
 const root=role==='root',locked=doc.locked.includes('rig')||doc.locked.includes(role)
 const modify=(fn:any)=>{play(false);draft(fn)}
 const number=(title:string,v:number,min:number,max:number,unit:string,fn:any,base=100)=>
  <Slider key={title} {...{title,value:Math.round(v),min,max,unit,change:(n:number)=>modify((d:any)=>fn(d,n)),commit:()=>finish('素体 · '+title),reset:()=>save((d:any)=>fn(d,base),'重置'+title)}}/>
 const change=(d:any,k:string,key:string,v:any)=>{d.form??={};d.form[k]??={};d.form[k][key]=v}
 const prop=(k:string)=>{
  const [label,min,max]=proportions[k]
  return number(label,f.shape?.[k]??100,min,max,'%',(d:any,v:number)=>change(d,'shape',k,v))
 }
 const head=number('头部比例',doc.values.head,70,130,'%',(d:any,n:number)=>d.values.head=n)
 const vector=(a:number[],i:number,n:number)=>a.map((v,j)=>i===j?n:v)
 const resetPose=()=>save((d:any)=>{
  if(local&&d.form?.keys?.[id])delete d.form.keys[id][t]
  if(!local&&d.form?.pose)delete d.form.pose[role]
 },local?'移除三维关键帧':'恢复关节姿势')
 return <div className="anatomyPanel">
  <div className="anatomyTabs">{[['shape','比例'],['bone','骨骼'],['pose','姿势'],['gear','穿戴']].map(([k,label])=><button key={k} className={k===tab?'active':''} onClick={()=>changeTab(k)}>{label}</button>)}</div>
  {tab==='gear'?<div className="row"><b>衣服与配饰</b><select aria-label="穿戴部件" value={gear} onChange={e=>pick(e.target.value)}>{wearables.map(k=><option key={k} value={k}>{localized[k]}</option>)}</select></div>:tab!=='shape'&&<div className="row"><b>当前关节</b><select aria-label="三维关节" value={role} onChange={e=>select(e.target.value,tab)}>{anatomy.map(k=><option key={k} value={k}>{localized[k]}</option>)}</select></div>}
  <fieldset disabled={tab==='shape'?doc.locked.includes('rig'):locked}>
   {tab==='gear'&&<>
    <h4>{localized[gear]} · 第 {t} 帧<button title="清除本帧穿戴修正" onClick={resetPose}><RotateCcw/></button></h4>
    {(gear==='sword'?['握剑角度']:['穿戴角度','横向微调','纵向微调']).map((label,i)=>{
     const limit=i?54:90
     return number(label,pose[i],-limit,limit,i?'px':'°',(d:any,n:number)=>writePose(d,action,gear,t,true,vector(pose,i,n)),0)
    })}
    <p>{gear==='sword'?'剑柄固定在持剑手，拖动滑杆围绕握点转动剑身。':'部件随骨骼运动。可对当前帧微调，打开联动对照查看着装效果。'}保存姿势会同时记下这些调整。</p>
   </>}
   {tab==='shape'&&<>
    <h4>头部与躯干<button title="重置比例" onClick={()=>save((d:any)=>{if(d.form)d.form.shape={};d.values.head=100},'恢复人体比例')}><RotateCcw/></button></h4>
    {head}{['neck','shoulder','body','waist','hip','pelvis'].map(prop)}
    <h4>四肢</h4>{['arm','fore','leg','shin','stout','boot'].map(prop)}
   </>}
   {tab==='bone'&&<>
    <h4>关节结构<button title="重置当前骨骼" onClick={()=>save((d:any)=>{if(d.form?.length)delete d.form.length[role];if(d.form?.socket)delete d.form.socket[role]},'恢复骨长与关节位置')}><RotateCcw/></button></h4>
    {role==='head'?head:root||role.startsWith('hand')?<p>这个关节用于定位。切到姿势可调整{root?'整体位移':'手腕方向'}。</p>:
     number('单侧骨长',f.length?.[role]??100,80,120,'%',(d:any,n:number)=>change(d,'length',role,n))}
    {sockets.includes(role)&&['横向偏移','纵向偏移','深度偏移'].map((label,i)=>number(label,(f.socket?.[role]||zero)[i],-30,30,'px',(d:any,n:number)=>change(d,'socket',role,vector(f.socket?.[role]||zero,i,n)),0))}
    <p>骨长在比例基础上调整。选上臂或大腿可单独移动肩、髋关节。结构调整会应用到全部动作。</p>
   </>}
   {tab==='pose'&&<>
    <div className="switch wide">{['整体姿势','当前帧'].map((k,i)=><button key={k} onClick={()=>scope(!!i)} className={+local===i?'on':''}>{k}</button>)}</div>
    <h4>{local?'动作修正 · '+t+' F':'全部动作'}<button title="重置当前姿势" onClick={resetPose}><RotateCcw/></button></h4>
    {hinge?<>{number(role.startsWith('shin')?'屈膝角度':'脚踝角度',hinge.value,hinge.min,hinge.max,'°',(d:any,v:number)=>writePose(d,action,role,frame,local,[Math.round(v-hinge.neutral),0,0]),Math.round(hinge.neutral))}
    <p>{role.startsWith('shin')?'膝到踝是小腿。拖动踝点屈伸膝盖，虚线标出大腿延长线。':'踝到脚尖是脚。拖动脚尖只调整脚掌朝向，小腿保持不动。'}</p></>:
    (root?['水平位移','垂直位移','深度位移']:thigh?['前后摆腿','侧抬','腿部朝向']:['平面旋转','前后俯仰','左右转向']).map((label,i)=>{
     const max=thigh?[90,32,30][i]:180
     return number(label,pose[i],-max,max,root?'px':'°',(d:any,v:number)=>writePose(d,action,role,frame,local,vector(pose,i,v)),0)
    })}
    {local&&<button className="outline full" onClick={()=>hasKey?resetPose():save((d:any)=>writePose(d,action,role,frame,true,pose),'插入三维关键帧')}><KeyRound/>{hasKey?'移除三维关键帧':'插入三维关键帧'}</button>}
    <p>{local?'拖动自动写入当前帧，向相邻动作关键帧过渡。循环动作首尾共用一帧。':'将所选关节的姿势叠加到全部动作上。'}</p>
   </>}
  </fieldset>
  {locked&&tab!=='shape'&&<p>请在图层面板解锁当前关节。</p>}
  <hr/>
  <label className="plant"><input type="checkbox" disabled={doc.locked.includes('rig')} checked={f.plant!==false} onChange={e=>save((d:any)=>{d.form??={};d.form.plant=e.target.checked},'调整脚底接地')}/>保持脚底接地</label>
  <button className="outline full" disabled={doc.locked.includes('rig')} onClick={()=>save((d:any)=>{if(d.form)for(const k of ['shape','length','socket','pose','plant'])delete d.form[k];d.values.head=100},'恢复 Blender 原始素体')}><RotateCcw/>恢复原始素体（保留动作）</button>
  <a className="liveLink" href="/game/?live=1" target="_blank" rel="noreferrer"><ExternalLink size={14}/>独立打开 Cocos 联动窗口</a>
 </div>
}
