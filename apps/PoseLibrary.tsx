import {useEffect,useMemo,useState,useRef} from 'react'
import {ArrowLeft,Check,Plus,Ellipsis,SquarePen,Trash2,X} from 'lucide-react'
import {Proof} from './Study'
import {Props} from './api'
import {actionNames,courierActions as actions,localized} from '../packages/rig.mjs'
import {applyPose,capturePose,clearPose,poseRoles,presets,previewDoc,stampAt,runCards} from '../packages/poses.mjs'
import {dragType} from './PoseTrack'
import {editFrame} from '../packages/form.mjs'

export default function PoseLibrary({doc,action,frame,play,save,scope,close,notify,edit,saving,playing}:Props){
 const [filter,choose]=useState(action==='run'?'跑姿':'全部'),[ink,setInk]=useState(true),[name,type]=useState(''),[id,manage]=useState('')
 useEffect(()=>{if(action==='run')choose('跑姿')},[action])
 const [removing,remove]=useState(false)
 const grid=useRef<HTMLDivElement>(null)
 const t=editFrame(doc,action,frame),current=!playing&&stampAt(doc,action,t)
 const personal=doc.poseLibrary||[],item=personal.find((p:any)=>p.id===id)
 const f=doc.form||{}
 // Only rebuild thumbnails when the character's proportions, art, or library change.
 const input=JSON.stringify([doc.poseLibrary,f.shape,f.length,f.socket,doc.values,doc.art.rig,doc.courier,doc.hidden,doc.changes,doc.offsets])
 const cards=useMemo(()=>(filter==='跑姿'?runCards:[...personal.map((p:any)=>({...p,group:'我的'})),...presets]
  .filter(p=>filter==='全部'||p.group===filter)).map(p=>({...p,thumb:previewDoc(doc,p)})),[input,filter])
 useEffect(()=>{
  if(!ink||!cards.length)return
  let disposed=false
  import('./CourierForm').then(m=>m.drawThumbnails(cards,grid.current,()=>disposed)).catch(()=>{if(!disposed)setInk(false)})
  return ()=>{disposed=true}
 },[cards,ink])
 const locked=poseRoles.filter(k=>doc.locked.includes(k))
 const blocked=doc.locked.includes('rig')
 function apply(p:any){
  play(false);scope(true)
  try{
   save((d:any)=>applyPose(d,action,t,p),'套用姿势 · '+p.name)
   edit()
  }catch(e:any){notify(e.message)}
 }
 function open(item?:any){
  play(false);manage(item?.id||'new');type(item?.name||'');remove(false)
 }
 function cancel(){manage('');type('');remove(false)}
 function store(mode:string){
  const label=name.trim()
  if(mode!=='delete'&&(!label||personal.some((p:any)=>p.name===label&&p.id!==id))){
   notify('请填写不重复的姿势名');return
  }
  const operation=({create:'保存姿势',replace:'更新姿势',rename:'重命名姿势',delete:'删除姿势'} as any)[mode]
  save((d:any)=>{
   const set=d.poseLibrary??=[],index=set.findIndex((p:any)=>p.id===id)
   if(mode==='delete')set.splice(index,1)
   else if(mode==='rename')set[index].name=label
   else if(mode==='replace')set[index]=capturePose(d,action,t,id,label)
   else set.unshift(capturePose(d,action,t,'mine-'+crypto.randomUUID(),label))
  },operation+' · '+(mode==='delete'?item.name:label))
  cancel();choose('我的')
 }
 return <aside className="poseLibrary">
  <header><button title="返回资源库" onClick={close}><ArrowLeft/></button><strong>姿势库</strong><small>{cards.length}</small>
   <div className="grow"/>
   <div className="switch">{['线稿','着装'].map((s,i)=><button key={s} aria-label={'缩略图 · '+s} className={ink===!i?'on':''} onClick={()=>setInk(!i)}>{s}</button>)}</div>
  </header>
  <div className="poseFilters">{['全部','日常','移动','战斗','跑姿','我的'].map(g=><button key={g} aria-label={'筛选 · '+g} className={filter===g?'active':''} onClick={()=>{choose(g);grid.current?.scrollTo(0,0)}}>{g}</button>)}</div>
  <div className="poseHint">{blocked?'骨架已锁定':<>拖入时间轴或点选 · {actionNames[actions.indexOf(action)]} 第 {t} 帧</>}
   {locked.length>0&&<small>保留锁定轨道 · {locked.map(k=>localized[k]).join('、')}</small>}
  </div>
  {(current||f.timeline?.[action])&&<div className="poseApplied"><b>{current?(personal.find((p:any)=>p.id===current.id)?.name||current.name):playing?'暂停后可调整当前帧':'补间帧'}</b>
   <button disabled={blocked||!current} title="恢复本帧套用前的骨骼和穿戴调整" onClick={()=>{play(false);save((d:any)=>clearPose(d,action,t),'还原套用前的姿势')}}>还原本帧</button>
  </div>}
  <div className="poseGrid" ref={grid}>
   {cards.map(p=><div key={p.id} className={'poseTile'+(p.id===current?.id?' chosen':'')}>
    <button className="posePick" disabled={blocked} aria-label={'套用 · '+p.name} aria-pressed={p.id===current?.id} data-pose-id={p.id} onClick={()=>apply(p)}
     draggable={!blocked} onDragStart={e=>{play(false);e.dataTransfer.effectAllowed='copy';e.dataTransfer.setData(dragType,p.id)}}>
     {ink?<canvas data-thumb={p.id} width="212" height="220"/>:<Proof size={212} ratio={1} doc={p.thumb} alt={false}/>}
     <span>{p.name}</span>{p.id===current?.id&&<Check/>}
    </button>
    {p.group==='我的'&&<button className="poseMore" title={'管理 · '+p.name} onClick={()=>open(p)}><Ellipsis/></button>}
   </div>)}
   {!cards.length&&<p>还没有保存的姿势。调整骨骼后，点击下方「保存当前姿势」。</p>}
  </div>
  <footer>
   {id&&(item||id==='new')?<div className="poseSave">
    <div className="row"><b>{item?'管理姿势':'保存到我的姿势'}</b><button title="取消" onClick={cancel}><X/></button></div>
    {removing?<><p>从库中删除「{item.name}」？已套用的帧会保留。</p><button className="outline full" disabled={saving} onClick={()=>store('delete')}>确认删除</button></>:
     <><input autoFocus aria-label="姿势名称" placeholder="给这个姿势命名" maxLength={32} value={name} onChange={e=>type(e.target.value)}
      onKeyDown={e=>{if(e.key==='Escape')cancel();if(!e.nativeEvent.isComposing&&e.key==='Enter'&&!saving)store(item?'rename':'create')}}/>
      {item&&<div className="row"><button disabled={saving} onClick={()=>store('rename')}><SquarePen/>重命名</button><button onClick={()=>remove(true)}><Trash2/>删除</button></div>}
      <button className="primary full" disabled={saving||!name.trim()} onClick={()=>store(item?'replace':'create')}>{item?'用当前帧更新':'保存姿势'}</button></>}
    </div>:<button className="primary full" onClick={()=>open()}><Plus/>保存当前姿势</button>}
  </footer>
 </aside>
}
