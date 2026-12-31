import React,{useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Brush,Box,ChevronDown,ChevronRight,CircleHelp,Clock3,CloudCheck,Crosshair,Download,Eye,EyeOff,FileImage,FolderOpen,Frame,Grid2X2,History,ImagePlus,Layers,LockKeyhole,Maximize,Minus,MousePointer2,Network,Orbit,Pause,Play,Plus,Redo2,RefreshCcw,RotateCcw,Scan,Scissors,Settings2,Shapes,SlidersHorizontal,Sparkles,Spline,SquareDashed,Undo2,UnlockKeyhole,Upload,X} from 'lucide-react'
import {api,media,clone,limit,upload,Props} from './api'
import PoseLibrary from './PoseLibrary'
import {PoseTrack} from './PoseTrack'
import {durationOf,loops} from '../packages/tween.mjs'
import {actionsFor} from '../packages/rig.mjs'
import {FormPanel} from './FormPanel'
import {anatomy,isHinge} from '../packages/form.mjs'
import {Board,Engine,sample} from './Viewport'
import {Study,Proof} from './Study'
import {controls,categories,ranges,slotsFor,layout,clip,localized,kinds,actions,actionNames,mapRig} from '../packages/rig.mjs'
import './style.css'
import './poses.css'
const CourierForm=React.lazy(()=>import('./CourierForm'))
const labels:any={sheet:'角色设定',portrait:'标准立绘',home:'闭眼立绘',rig:'信使图集',guard:'卫士图集',scene:'远景',front:'前景',...localized}
const hints:any={paint:'在原画上拖动绘制',region:'拖出重绘范围',lock:'在原画上框选保护区域',cut:'为选中切件重画取样框',bone:'拖动关节调整骨架',mesh:'拖动披风顶点，调整权重'}
const modes:any[]=[['select','选择与移动',MousePointer2],['paint','手绘修正',Brush],['region','局部重绘',SquareDashed],['lock','锁定区域',LockKeyhole],['cut','切件取样',Scissors],['bone','骨骼',Spline],['mesh','网格权重',Network]]
const atlas=['rig','motion','fx']
const toggle=(list:string[],k:string)=>list.includes(k)?list.filter(x=>x!==k):[...list,k]
type Mutate=(d:any)=>void

function Slider({title,value,min,max,unit,change,commit,reset,step=1}:Props){
 const dirty=useRef(false)
 function edit(v:number){if(Number.isFinite(v)){dirty.current=true;change(limit(v,min,max))}}
 function apply(){if(dirty.current){dirty.current=false;commit()}}
 return <label className="slider"><span>{title}{reset&&<button title="恢复默认" onClick={reset}><RotateCcw size={12}/></button>}</span>
 <input type="range" min={min} max={max} step={step} value={value} style={{'--fill':100*(value-min)/(max-min)+'%'} as any} onChange={e=>edit(e.target.valueAsNumber)} onPointerUp={apply} onPointerCancel={apply} onKeyUp={apply} onBlur={apply}/>
 <div className="number"><input aria-label={title+'数值'} type="number" value={value} min={min} max={max} onChange={e=>edit(e.target.valueAsNumber)} onBlur={apply} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/>{unit}</div></label>
}
function Bones({alt,close,run,rev,accept,notify}:Props){
 const ref=useRef<HTMLIFrameElement>(null),[loaded,setLoaded]=useState(false)
 const send=(type:string,data:any={})=>ref.current?.contentWindow?.postMessage({channel:'bone2d',type,...data},location.origin)
 useEffect(()=>{
  const listen=(e:MessageEvent)=>{
   const m=e.data;if(e.origin!==location.origin||e.source!==ref.current?.contentWindow||m?.channel!=='bone2d')return
   if(m.type==='ready')run(async()=>{send('lang',{lang:'zh'});send('load',{project:JSON.stringify(await api('bones',{alt}))})})
   if(m.type==='loaded')setLoaded(true)
   if(m.type==='error')notify('专业编辑器 '+m.message)
   if(m.type==='save')run(async()=>{const n=await api('saveBones',{text:typeof m.project==='string'?m.project:JSON.stringify(m.project),alt,baseRev:rev});accept(n);send('saved');notify(n.warnings?.length?'仅存入专业源稿 · '+n.warnings.join('、'):'专业源稿已保存，已同步位置和旋转')})
  }
  window.addEventListener('message',listen);return ()=>window.removeEventListener('message',listen)
 },[rev])
 return <div className="professional"><header><b>骨骼编辑器</b><span>保留完整源稿 · 位置与旋转轨可回写当前骨架</span><button className="primary" disabled={!loaded} onClick={()=>send('save-request')}>保存到工程</button><button onClick={close}>返回工作台</button></header><iframe ref={ref} src="/bones/?cloud=1" title="专业骨骼编辑"/></div>
}
function App(){
 const [library,browse]=useState(false)
 const [wear,wardrobe]=useState(0),[split,pair]=useState(true),[formTab,formMode]=useState('shape'),[local,scope]=useState(true)
 const [joint,setJoint]=useState('pelvis')
 const [state,setState]=useState<any>(null),live=useRef<any>(null),[asset,setAsset]=useState('sheet'),[tab,setTab]=useState(0),[mode,setMode]=useState('select'),[alt,setAlt]=useState(false),[action,setAction]=useState('idle'),[frame,setFrame]=useState(0),[playing,play]=useState(false),[zoom,setZoom]=useState(1),[layer,setLayer]=useState('sheet'),[part,setPart]=useState(''),[region,setRegion]=useState<any>(null),[brush,setBrush]=useState(12),[color,setColor]=useState('#29877d'),[grid,setGrid]=useState(false),[meshPoint,setMeshPoint]=useState(0),[show,engine]=useState(false),[sync,setSync]=useState('连接中'),[modal,dialog]=useState(''),[msg,setMsg]=useState(''),timer=useRef<number>(0)
 const [prompt,ask]=useState(''),[context,contextOn]=useState(true),[pro,advanced]=useState(false),[task,job]=useState<any>(null),[result,out]=useState<any>(null),[settings,configure]=useState({width:110,bevel:6,angle:-20}),[expanded,expand]=useState(false)
 const [undo,undoList]=useState<number[]>([]),[redo,redoList]=useState<number[]>([]),[saving,savingNow]=useState(false)
 const notify=(m:string)=>{setMsg(m);clearTimeout(timer.current);timer.current=window.setTimeout(()=>setMsg(''),5500)}
 const set=(s:any)=>{live.current=s;setState(s)}
 function accept(s:any,record=true){
  if(record&&live.current&&live.current.rev!==s.rev){const r=live.current.rev;undoList(a=>[...a,r]);redoList([])}
  set(s);if(s.publishError)notify('本地已存档，引擎写入失败 '+s.publishError)
 }
 async function run(fn:()=>Promise<any>){try{await fn()}catch(e:any){notify(e.message)}}
 function draft(fn:Mutate){const s=live.current,d=clone(s.doc);fn(d);set({...s,doc:d})}
 const queue=useRef(Promise.resolve()),batch=useRef(0)
 function finish(label:string){
  const d=live.current.doc,id=++batch.current;savingNow(true)
  queue.current=queue.current.then(async()=>{
   try{
    const s=await api('save',{doc:d,label,baseRev:live.current.rev})
    if(id!==batch.current||live.current.doc!==d)s.doc=live.current.doc
    accept(s)
   }catch(e:any){notify(e.message);set(await api('state'))}finally{if(id===batch.current)savingNow(false)}
  })
 }
 function save(fn:Mutate,title:string){draft(fn);finish(title)}
 function restore(n:number,dir=''){
  run(async()=>{const rev=live.current.rev;const s=await api('restore',{rev:n,baseRev:rev})
   if(dir==='undo'){undoList(undo.slice(0,-1));redoList([...redo,rev])}
   if(dir==='redo'){redoList(redo.slice(0,-1));undoList([...undo,rev])}
   accept(s,!dir);dialog('')})
 }
 useEffect(()=>{run(async()=>{
  const initial=await api('state')
  set(initial)
  if(location.hash==='#run'){
   go('motion',false);openLibrary()
   if(initial.doc.form?.timeline?.run){setAct('run');play(true)}
  }
  if(location.hash==='#study'){go('rig');dialog('study')}
  if(location.hash==='#courier')go('rig')
  if(location.hash==='#poses'){go('rig');openLibrary()}
  if(location.hash==='#anatomy'){go('rig');wardrobe(2)}
 })},[])
 useEffect(()=>{
  if(!task)return
  const id=setInterval(()=>run(async()=>{
   const r=await api('job',{id:task.id})
   if(r.status==='failed'){notify(r.error);job(null)}
   else if(r.status==='done'){
    job(null);out({...task,...r.result})
    if(r.kind==='tool'){set({...live.current,tools:(await api('state')).tools});notify('工具已通过测试并加入工具库')}
   }else job({...task,status:r.status})
  }),1500)
  return ()=>clearInterval(id)
 },[task])
 const clockRef=useRef<null|((name:string)=>number|undefined)>(null)
 const duration=durationOf(action)
 useEffect(()=>{
  if(action==='run'&&!state?.doc.form?.timeline?.run)setAct('move')
 },[action,state?.doc.form?.timeline?.run])
 useEffect(()=>{
  if(!playing)return
  let f=frame,last=performance.now(),id=0
  function tick(t:number){
   const current=clockRef.current?.(action)
   if(!loops(action)&&current===Infinity){setFrame(duration);play(false);return}
   const fromEngine=current!==undefined&&Number.isFinite(current)
   f=fromEngine?current:f+(t-last)*.03*live.current.doc.values.speed/100
   last=t
   if(f>=duration&&!loops(action)){setFrame(duration);play(false);return}
   setFrame(fromEngine&&loops(action)?Math.round(f)%duration:Math.floor(f%duration))
   id=requestAnimationFrame(tick)
  }
  id=requestAnimationFrame(tick);return ()=>cancelAnimationFrame(id)
 },[playing,action])
 const viewed=React.useMemo(()=>{
  const d=state?.doc
  if(!d?.courier||alt||!atlas.includes(asset)||wear!==1)return d
  return {...d,hidden:[...new Set([...d.hidden,'hat','bag','strap','cape','collar','sword'])]}
 },[state?.doc,wear,asset,alt])
 if(!state)return <div className="boot">{msg||'正在读取本地工程…'}</div>
 const {doc,rev}=state,rig=atlas.includes(asset),index=kinds.indexOf(asset),ani=clip(doc,action,alt),bones=layout(doc,alt),raw=['region','paint','lock','cut'].includes(mode)
 const modeling=wear===2&&rig&&!alt&&!show,paired=modeling&&split&&state.game
 const selectJoint=(k:string,t:string)=>{if(anatomy.includes(k)){setJoint(k);setPart(k);formMode(t);setTab(0)}}
 const formProps={doc,action,frame,playing,draft,save,finish,play,local,scope,tab:formTab,select:selectJoint}
 const primary=rig?(alt?'guard':'rig'):asset==='home'?'portrait':asset
 const slots=slotsFor(doc,alt)
 const layers=rig?[primary,...slots.slice().reverse()]:asset==='scene'?['front','scene']:asset==='portrait'||asset==='home'?['portrait','home','front','scene']:['sheet']
 const bone=bones.find(b=>b.role===part)||bones[1],track=(alt?'guard.':'')+action+'.'+bone.role
 function setAct(a:string){setAction(a);setFrame(0);play(false)}
 function openLibrary(){
  play(false);setMode('select');engine(false);wardrobe(2);setTab(0);scope(true);browse(true)
  formMode('pose');setPart(joint)
 }
 function go(k:string,target=alt){
  browse(false)
  wardrobe(0);setAsset(k);setAlt(target);setLayer(atlas.includes(k)?target?'guard':'rig':k==='home'?'portrait':k)
  setPart('');setMode('select');setTab(0);setRegion(null);setZoom(1);setAct(k==='fx'?'attack':'idle')
 }
 function tool(k:string){
  if(wear===2||['cut','paint','region','lock','mesh'].includes(k))wardrobe(0);setMode(k);setRegion(null);engine(false);play(false)
  if(k==='mesh')setPart('cape')
  if(k==='cut'&&!slots.includes(part))setPart('head')
  setTab(k==='region'?2:k==='lock'||k==='cut'?1:0)
 }
 function create(kind:string,cut=false){
  run(async()=>{
   const body={baseRev:rev,asset,layer,context,kind,prompt,region:mode==='region'?region:null,atlas:cut}
   const r=await api('generate',body);job({...body,...r});out(null)
  })
 }
 const useArt=()=>run(async()=>{
  if(result.design){
   if(rev!==result.baseRev)throw Error('版本已变更，请先检查设定')
   save(d=>{d.sd??={};d.sd[result.target]=result.key},'采用 Q 版整身造型')
  }else accept(await api('apply',{...result,layer:result.target}))
  out(null);notify(result.design?'已采用整身稿，可继续制作切件':'已应用到 '+labels[result.target])
 })
 function inputFiles(files:FileList|null,refs:boolean){
  if(!files?.length)return
  const input=Array.from(files)
  run(async()=>{
   if(refs){
    if(doc.refs.length+input.length>5)throw Error('本轮最多使用 5 张参考图')
    const keys=await Promise.all(input.map(upload))
    save(d=>d.refs.push(...keys.map(k=>({...k,role:'智能分析',strength:70,exclude:''}))),'添加参考图')
    setTab(2)
   }else{out({...await upload(input[0]),baseRev:rev,target:layer,kind:'image',region:mode==='region'?region:null});setTab(2)}
  })
 }
 const input=(refs:boolean,caption:string)=> <label className="file"><ImagePlus size={16}/>{caption}<input type="file" accept="image/png,image/jpeg,image/webp" multiple={refs} onChange={e=>{inputFiles(e.target.files,refs);e.target.value=''}}/></label>
 const slider=(key:string)=>{
  const [title,min,max,val,unit]=ranges[key]
  return <Slider key={key} {...{title,min,max,unit,value:doc.values[key]}} change={(v:number)=>draft(d=>d.values[key]=v)} commit={()=>finish('调整'+title)} reset={()=>save(d=>d.values[key]=val,'重置'+title)}/>
 }
 const preset=(t:any)=><div key={t.id}><div className="row"><b>{t.name}</b><button onClick={()=>run(async()=>set({...state,...await api('toolStatus',{id:t.id,enabled:t.status!=='enabled'})}))}>{t.status==='enabled'?'停用':'启用'}</button></div>
 {t.status==='enabled'&&<Slider title="应用程度" value={doc.params[t.id]||0} min={0} max={100} unit="%" change={(v:number)=>draft(d=>{d.params[t.id]=v;for(const b of t.bindings)d.values[b.param]=Math.round(b.start+(b.end-b.start)*v/100)})} commit={()=>finish(t.name)}/>}</div>
 const time=rig&&!raw
 const browsing=library&&modeling
 return <main className={browsing?'browsing':''}>
 <header className="top">
 <div className="brand"><span className="logo"><svg width="26" height="26" viewBox="0 0 32 32" fill="none"><path d="M3 17 16 3l13 14-13 12z" stroke="#fcf8ec" strokeWidth="2"/><path d="m8 19 8-10 8 10-8-4z" fill="#f3c075"/><path d="M16 17v9" stroke="white" strokeWidth="2"/></svg></span>Assets Forge</div>
 <button className="project" onClick={()=>dialog('history')}><FolderOpen size={17}/>云港信使<ChevronDown size={15}/></button>
 <span className="muted"><CloudCheck size={16}/>{saving?'保存中':'已保存 · v'+rev}</span><div className="grow"/>
 <button title="撤销" disabled={saving||!undo.length} onClick={()=>restore(undo.at(-1)!,'undo')}><Undo2/></button>
 <button title="重做" disabled={saving||!redo.length} onClick={()=>restore(redo.at(-1)!,'redo')}><Redo2/></button>
 <button onClick={()=>dialog('history')}><History/>历史版本</button><i/>
 <button className="primary" onClick={()=>dialog('export')}><Download/>导出资源</button></header>
 {browsing?<PoseLibrary {...formProps} saving={saving} notify={notify} edit={()=>{setTab(0);formMode('pose')}} close={()=>browse(false)}/>:<aside className="library">
 <h3>资源库 <small>07</small></h3>
 <nav>{kinds.map((k,i)=><button key={k} className={asset===k?'selected':''} onClick={()=>go(k)}>
 <div className={'thumb '+k}>{atlas.includes(k)?<Proof doc={doc} alt={alt} size={48} action={k==='motion'?'move':k==='fx'?'skill':'idle'} frame={k==='rig'?0:9}/>:<img src={media(doc.art[k])}/>}</div>
 <div><strong>{categories[i]}</strong><small>{['原画设定','骨骼与切件',actionsFor(doc,alt).length+' 个片段','2 个表情','呼吸与眨眼','远景与前景','剑光与粒子'][i]}</small></div></button>)}</nav>
 <div className="grow"/><button className="review" onClick={()=>dialog('study')}><Scan/>Q 版造型对照<ChevronRight/></button>
 <button className="local" onClick={()=>dialog('info')}><CircleHelp/>工作台说明</button></aside>}
 <section className="center">
 <header className="toolbar"><div>{rig&&!alt&&doc.courier&&<button className={browsing?'active':''} aria-pressed={browsing} onClick={()=>browsing?browse(false):openLibrary()}><Orbit/>姿势库</button>}{modeling?<><button className={paired?'active':''} disabled={!state.game} aria-pressed={paired} onClick={()=>pair(!split)}><Box/>联动对照</button><button onClick={()=>wardrobe(0)}>返回二维</button></>:modes.slice(0,rig?7:4).map(([k,t,I])=><button key={k} title={t} aria-label={t} disabled={k==='paint'&&!state.brush} className={mode===k&&!show?'active':''} onClick={()=>tool(k)}><I/></button>)}</div>
 <div className="switch"><button className={!show?'on':''} onClick={()=>engine(false)}>编辑</button><button disabled={!state.game} onClick={()=>{if(wear===2)wardrobe(0);engine(true);setMode('select')}} className={show?'on':''}><Box/>Cocos 预览</button></div></header>
 <div className={'stage '+(grid?'grid':'')+(paired?' paired':'')}>
 <Board {...{doc:viewed,asset,alt,action,frame,mode,zoom,layer,part,select:setPart,save,draft,finish,region,setRegion,brush,color,run,rev,accept,grid,meshPoint,setMeshPoint}}/>
 {state.game&&<Engine {...{doc:viewed,rev,asset,action,alt,show,paired,onNotify:notify,setSync,playing,frame,clockRef}}/>}
 {modeling&&<React.Suspense fallback={<div className="hint">载入立体素体…</div>}><CourierForm {...formProps} selected={joint} zoom={zoom}/></React.Suspense>}
 {paired&&<div className="engineTag"><span className="led"/>Cocos 3.8.8 · {sync}</div>}
 {!show&&mode!=='select'&&<div className="hint">{hints[mode]} · {labels[mode==='cut'?part:layer]}</div>}
 </div>
 <div className="foot"><span className="muted">{show||paired?<><span className="led"/>Creator 3.8.8 · {sync}</>:<><Frame size={14}/>{categories[index]} {part?' / '+labels[part]:''}</>}</span>
 {!show&&<div><button title="网格" className={grid?'active':''} onClick={()=>setGrid(!grid)}><Grid2X2/></button><button title="缩小" onClick={()=>setZoom(Math.max(.25,zoom-.25))}><Minus/></button>{Math.round(zoom*100)}%<button title="放大" onClick={()=>setZoom(Math.min(4,zoom+.25))}><Plus/></button><button title="适应画布" onClick={()=>setZoom(1)}><Maximize/></button></div>}</div>
 {time&&<section className="timeline"><header><button className="primary" title={playing?'暂停':'播放'} onClick={()=>{if(frame===duration)setFrame(0);play(!playing)}}>{playing?<Pause/>:<Play/>}</button>{actionsFor(doc,alt).map((a,i)=><button key={a} onClick={()=>setAct(a)} className={a===action?'active':''}>{actionNames[i]}</button>)}<div className="grow"/><small>{frame} / {duration} F</small></header>
 {browsing?<PoseTrack {...formProps} {...{duration,notify,setAct}} seek={setFrame} edit={()=>{setTab(0);formMode("pose")}}/>:<div className="track">{ani.frames[bone.name]?.filter((p:any)=>ani.times.includes(p.t)||doc.keys[track]?.[p.t]!==undefined).map((p:any)=><b key={p.t} style={{left:p.t/duration*100+'%'}}/>)}{modeling&&Object.keys(doc.form?.keys?.[action+'.'+joint]||{}).map(t=><b key={'pose'+t} className="poseDot" style={{left:+t/duration*100+'%'}}/>)}<input aria-label="当前帧" type="range" min="0" max={duration} value={frame} onChange={e=>{play(false);setFrame(+e.target.value)}}/></div>}</section>}
 </section>
<aside className="inspector">
 <div className="tabs">{[Settings2,Layers,Sparkles].map((I,i)=><button key={i} className={tab===i?'current':''} onClick={()=>setTab(i)}><I/>{['属性','图层','Codex'][i]}</button>)}</div>
 <section className="scroll">
 {tab===0&&<>
 <h2>{categories[index]}</h2>
 {rig&&<><div className="switch wide">{['信使 · '+layout(doc,false).length+' 骨','卫士 · 10 骨'].map((v,i)=><button className={i===+alt?'on':''} key={i} onClick={()=>go(asset,!!i)}>{v}</button>)}</div><p>{alt?'已映射 '+Object.keys(mapRig(bones,doc.mapping).matches).length+' 个骨骼角色 · 腕部辅助骨':doc.courier?'17 个身体关节 · 8 个穿戴挂点 · 18 个原画切件':'早期技术样例'}</p></>}
 {rig&&doc.courier&&!alt&&<><div className="switch wide">{['完整着装','去配饰','立体素体'].map((v,i)=><button className={i===wear?'on':''} key={v} onClick={()=>{wardrobe(i);setMode('select');if(i===2){engine(false);setPart(joint)}else browse(false)}}>{v}</button>)}</div>
 {modeling&&<FormPanel {...formProps} role={joint} changeTab={formMode} Slider={Slider}/>}{wear===1&&<p>临时隐藏帽子、披风、邮包、背带和短剑。图层状态保持不变。</p>}</>}
 {mode==='paint'&&<><div className="row"><b>压感笔刷 · libmypaint</b><input aria-label="笔色" type="color" value={color} onChange={e=>setColor(e.target.value)}/></div><Slider title="笔刷半径" value={brush} min={1} max={90} unit="px" change={setBrush} commit={()=>{}}/></>}
 {mode==='mesh'&&<><h4>披风顶点 {meshPoint+1}</h4><Slider title="披风权重" min={0} max={100} unit="%" value={Math.round(100*(doc.mesh?.weights?.[meshPoint]??(.72+.14*Math.floor(meshPoint/3))))} change={(v:number)=>draft(d=>{d.mesh??={};d.mesh.weights??={};d.mesh.weights[meshPoint]=v/100})} commit={()=>finish('蒙皮权重')}/><p>其余权重分配给躯干。切到 Cocos 查看变形。</p></>}
 {asset==='portrait'&&<div className="switch wide">{['睁眼','闭眼'].map((t,i)=><button key={t} className={doc.expression===i?'on':''} onClick={()=>save(d=>d.expression=i,'切换表情')}>{t}</button>)}</div>}
 {!modeling&&<><h4>画面参数<button title="重置本组" onClick={()=>save(d=>controls[asset].forEach((k:string)=>d.values[k]=ranges[k][3]),'重置参数')}><RotateCcw/></button></h4>
 {controls[asset].map(slider)}
 {asset==='sheet'&&<><hr/><h4>设定要素</h4><p>正面、侧面与背面 · 服装与武器</p><div className="palette">{['#2d7883','#343852','#fbefd8','#d78132','#724631'].map(c=><button key={c} style={{background:c}} title={c} onClick={()=>{setColor(c);tool('paint')}}/>)}</div><hr/><h4>创作笔记</h4><textarea placeholder="记录不可改变的造型特征…" value={doc.notes.sheet??''} onChange={e=>draft(d=>d.notes.sheet=e.target.value)} onBlur={()=>finish('保存创作笔记')}/><button className="outline full" onClick={()=>setTab(2)}><Sparkles/>参考图与提示词</button></>}
 {rig&&<><hr/><div className="row"><b>关键帧 · {frame} F</b><select value={bone.role} onChange={e=>setPart(e.target.value)}>{(doc.courier&&!alt?bones.map(b=>b.role):slots).map(k=><option key={k} value={k}>{labels[k]}</option>)}</select></div>
 {doc.courier&&!alt&&isHinge(bone.role)?<button className="outline full" onClick={()=>{selectJoint(bone.role,'pose');wardrobe(2);engine(false);setMode('select')}}>在素体中调整屈伸</button>:<Slider title="旋转" min={-180} max={180} unit="°" value={Math.round(sample(ani.frames,frame)[bone.name].r)} change={(v:number)=>{play(false);draft(d=>{d.keys[track]??={};d.keys[track][frame]=v})}} commit={()=>finish('设置旋转关键帧')}/> }
 <div className="row"><button onClick={()=>save(d=>{if(d.keys[track])delete d.keys[track][frame]},'移除自定义帧')}>移除此帧</button><button disabled={!state.bones} className="outline" onClick={()=>dialog('bones')}><Spline/>专业骨骼编辑</button></div>
 {asset==='rig'&&<><hr/><button className="outline full" onClick={()=>dialog('study')}><Scan/>Q 版造型对照</button></>}
 </>}
 </>}
 {asset==='scene'&&<><hr/><h4>Blender 道具 · 翼章邮筒</h4>{Object.entries(settings).map(([k,v],i)=><Slider key={k} title={['宽度','倒角','转角'][i]} value={v} min={[80,1,-50][i]} max={[145,12,50][i]} unit={i===2?'°':'%'} change={(n:number)=>configure({...settings,[k]:n})} commit={()=>{}}/>)}
 <button className="outline full" onClick={()=>run(async()=>{notify('Blender 后台渲染中');out({...await api('blender',{settings}),target:'front',baseRev:rev,kind:'image'});setTab(2)})}><Box/>渲染前景候选</button></>}
 {state.tools.filter((t:any)=>t.target===asset).map(preset)}
 </>}
 {tab===1&&<><h4>源图与切件</h4>
 {layers.map(k=><div className={'layer '+((part||layer)===k?'active':'')} key={k}>
 <button onClick={()=>{setPart(slots.includes(k)?k:'');if(doc.art[k]){setLayer(k);setMode('select');setRegion(null)}}}>{slots.includes(k)?<Shapes/>:<FileImage/>}{labels[k]}</button>
 {(slots.includes(k)||k==='front')&&<button title="切换可见" onClick={()=>save(d=>d.hidden=toggle(d.hidden,k),'图层可见性')}>{doc.hidden.includes(k)?<EyeOff/>:<Eye/>}</button>}
 <button title="切换锁定" onClick={()=>save(d=>d.locked=toggle(d.locked,k),'锁定状态')}>{doc.locked.includes(k)?<LockKeyhole/>:<UnlockKeyhole/>}</button></div>)}
 <hr/><h4>保护区 · {labels[layer]}<button title="新增保护区" onClick={()=>tool('lock')}><Plus/></button></h4>
 {doc.locks.map((r:any,i:number)=>r.layer===layer&&<div className="row" key={i}><span>区域 {i+1} · {Math.round(r.w*r.h*100)}%</span><button onClick={()=>save(d=>d.locks.splice(i,1),'移除保护区')}><X/></button></div>)}
 <p>在原图上框选需要保留的细节。新笔触和候选合成都会避开该区域。</p>
 {input(false,'导入候选图')}
 {doc.layers[layer]?.length>0&&<><h4>合成记录</h4>{doc.layers[layer].map((v:any,i:number)=><div className="row" key={i}><span>{i+1} · {v.kind}</span><button onClick={()=>{out({kind:'image',key:v.input,target:layer,baseRev:rev});setTab(2)}}>查看原层</button></div>)}</>}
 </>}
 {tab===2&&<>
 <h4>创作意图<div className="switch"><button className={!pro?'on':''} onClick={()=>advanced(false)}>智能</button><button className={pro?'on':''} onClick={()=>advanced(true)}>专业</button></div></h4>
 {input(true,'添加参考图 · '+doc.refs.length+' / 5')}
 {doc.refs.map((r:any,i:number)=><div key={i} className="refitem"><div className="row"><img src={media(r.key)}/><input value={r.role} onChange={e=>draft(d=>d.refs[i].role=e.target.value)} onBlur={()=>finish('参考分工')}/><button title="移除" onClick={()=>save(d=>d.refs.splice(i,1),'移除参考')}><X/></button></div>
 {pro&&<><Slider title="优先级" min={1} max={100} unit="%" value={r.strength} change={(x:number)=>draft(d=>d.refs[i].strength=x)} commit={()=>finish('优先级')}/>
 <input placeholder="排除项，如发色" value={r.exclude} onChange={e=>draft(d=>d.refs[i].exclude=e.target.value)} onBlur={()=>finish('排除项')}/>
 <button onClick={()=>save(d=>d.refs[i].area=r.area?null:{x:0,y:0,w:1,h:1},'参考裁剪')}>{r.area?'清除取样区域':'指定取样区域'}</button>
 {r.area&&['x','y','w','h'].map((k,j)=><Slider key={k} title={['左','上','宽','高'][j]} min={j<2?0:1} max={j<2?99:100-Math.round(r.area[j===2?'x':'y']*100)} unit="%" value={Math.round(r.area[k]*100)} change={(x:number)=>draft(d=>{const a=d.refs[i].area;a[k]=x/100;a.w=Math.min(a.w,1-a.x);a.h=Math.min(a.h,1-a.y)})} commit={()=>finish('修改取样范围')}/>)}</>}
 </div>)}
 <h4>{rig?'战斗造型':labels[layer]}{region&&mode==='region'?' · 局部':''}</h4>
 <textarea placeholder="描述角色、动作与要保留的细节…" value={prompt} onChange={e=>ask(e.target.value)}/>
 {!rig&&<label className="check"><input type="checkbox" checked={context} onChange={e=>contextOn(e.target.checked)}/>附带当前底图</label>}
 {rig&&<p>先评审完整造型，再制作分件。整身稿不替换现有骨架。</p>}
 {task?<button className="outline full" onClick={()=>api('cancel',{id:task.id})}>{task.status} · 取消</button>:<>
 <button className="primary full" disabled={saving} onClick={()=>create('image')}><Sparkles/>{rig?'生成 Q 版整身稿':'生成候选图'}</button>
 {rig&&doc.sd?.[layer]&&<button className="outline full" onClick={()=>create('image',true)}>按已选造型生成切件</button>}
 <div className="row"><button onClick={()=>create('intent')}>分析意图</button><button onClick={()=>create('style')}>总结风格</button><button onClick={()=>create('tool')}>构建控件</button></div></>}
 {result&&<section className="result"><div className="row"><b>候选 · {labels[result.target]||'建议'}</b><button onClick={()=>out(null)}><X/></button></div>
 {result.kind==='image'&&<><img src={media(result.key)} onClick={()=>dialog('art')}/><button className="outline full" onClick={useArt}>{result.design?'采用这张整身稿':'应用到'+labels[result.target]}</button></>}
 {result.kind==='intent'&&<><p>{result.summary}</p><p>{result.roles?.join(' / ')}</p><button onClick={()=>{save(d=>d.refs.forEach((r:any,i:number)=>r.role=result.roles[i]||r.role),'采纳参考分工');ask(result.summary);out(null)}}>采用分工与提示词</button></>}
 {result.kind==='style'&&<><p>{result.rule}</p><button onClick={()=>{save(d=>d.style.push(result.rule),'确认风格');out(null)}}>确认加入风格库</button></>}
 {result.kind==='tool'&&<p>{result.name} · {result.checks.length} 项检查通过，可在属性中调节。</p>}
 </section>}
 <hr/><h4>已确认风格 · {doc.style.length}</h4>
 {doc.style.map((r:string,i:number)=><p key={i}>{r}<button onClick={()=>save(d=>d.style.splice(i,1),'移除风格')}><X/></button></p>)}
 <p>调用本机 Codex。参考图与提示词会发送给模型，仅在确认后保存风格。</p>
 </>}
 </section></aside>
 {modal==='study'&&<Study {...{doc,alt}} close={()=>dialog('')} plan={()=>{go('rig');setTab(2);engine(false);dialog('')}}/>}
 {modal==='bones'&&<Bones {...{rev,alt,accept,run,notify}} close={()=>dialog('')}/>}
 {['history','export','art','info'].includes(modal)&&<div className="shade"><section className={'dialog '+modal}>
 <header><h2>{({history:'历史版本',export:'导出资源',art:'候选图',info:'工作台说明'} as any)[modal]}</h2><button onClick={()=>dialog('')}><X/></button></header>
 {modal==='history'&&state.history.map((h:any)=><div className="record" key={h.rev}><small>v{h.rev}</small><div>{h.label}<small>{new Date(h.at).toLocaleString('zh-CN')}</small></div><button disabled={rev===h.rev} onClick={()=>restore(h.rev)}>{rev===h.rev?'当前':'恢复副本'}</button></div>)}
 {modal==='export'&&<><p>本地源稿和历史版本仍保留在工作台。导出的压缩包可用于 Cocos Creator 3.8.8。</p><a className="outline full" href={'/download?asset='+asset} download>当前资源 · {categories[index]}</a><a className="primary full" href="/download" download>完整组合 · Cocos 资源与脚本</a></>}
 {modal==='art'&&result?.key&&<img src={media(result.key)}/>}
 {modal==='info'&&<><p>从角色设定开始，打开 Codex 面板添加参考图。新角色先做完整设定稿，SD 战斗角色另做整身造型。图层支持局部保护和手绘修订。</p><p>左侧七类资源可分别编辑或导出。切到 Cocos 预览查看当前版本，动作及特效使用同一角色骨架。工作台的切件预览用于编辑，蒙皮与剑光以引擎为准。</p><p>示例仅供管线测试。专业源稿独立保存，回写当前模板的位置和旋转轨。外部骨架与任意自定义约束尚未支持。</p></>}
 </section></div>}
 {msg&&<button className="toast" onClick={()=>setMsg('')}>{msg}</button>}
 </main>
}
createRoot(document.getElementById('root')!).render(<App/>)
