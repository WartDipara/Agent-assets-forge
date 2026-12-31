import {useEffect,useRef,useState} from 'react'
import {Color,HemisphereLight,DirectionalLight,OrthographicCamera,Scene,WebGLRenderer,Vector3,Quaternion,Matrix4} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {constructionLines} from './ConstructionLines'
import {stageFit} from './Viewport'
import {Props} from './api'
import {anatomy,isHinge,hingeInfo,dragArc,solveForm,boneScale,thickness,factor,editValue,writePose,angleQuat,quatAngles} from '../packages/form.mjs'
import {localized} from '../packages/rig.mjs'

const world=([x,y,z]:number[])=>new Vector3((x-600)/200,(1230-y)/200,-z/200)
const clamp=(v:number,lo:number,hi:number)=>Math.round(Math.max(lo,Math.min(hi,v)))
const adjustable=(k:string)=>!['head','handL','handR','root'].includes(k)

// Recompose each glTF bind matrix independently so child joints never inherit
// a parent's nonuniform scale. The imported Blender vertex groups do the skinning.
function skin(model:any){
 let skeleton:any
 const trunk:any[]=[]
 model.traverse((o:any)=>{
  if(!o.isSkinnedMesh)return
  skeleton=o.skeleton;o.frustumCulled=false
  if(/^(Trunk_rings|Section)/.test(o.name)){
   const attr=o.geometry.attributes.position
   trunk.push({attr,base:attr.array.slice(),geometry:o.geometry})
  }
 })
 const bones=skeleton.bones.map((bone:any,i:number)=>{
  bone.matrixAutoUpdate=false
  const neutral=new Quaternion().setFromRotationMatrix(skeleton.boneInverses[i].clone().invert())
  return {bone,neutral,k:bone.name}
 })
 let previous=''
 return (doc:any,pose:any)=>{
  const chest=factor(doc,'shoulder'),hip=factor(doc,'hip'),waist=factor(doc,'waist')
  const signature=[chest,hip,waist].join('/')
  if(signature!==previous){
   previous=signature
   for(const {attr,base,geometry} of trunk){
    for(let i=0;i<attr.count;i++){
     const y=base[3*i+1],t=Math.min(1,Math.abs(y-2.02)/(y<2.02?.37:.55))
     const support=hip+(chest-hip)*Math.min(1,Math.max(0,(y-1.65)/.8))
     const ratio=1+(waist/support-1)*(1-t*t*(3-2*t))
     const x=-.185+(y-1.58)*.14,z=(y-1.58)*.09
     attr.setXYZ(i,x+(base[3*i]-x)*ratio,y,z+(base[3*i+2]-z)*ratio)
    }
    attr.needsUpdate=true;geometry.computeVertexNormals()
   }
  }
  for(const {bone,k,neutral} of bones){
   const q=pose.rotation[k],scale=thickness(doc,k)
   const rotation=new Quaternion(q.x,-q.y,-q.z,q.w).multiply(neutral)
   const global=new Matrix4().compose(world(pose.figure[k][0]),rotation,new Vector3(scale,boneScale(doc,k),scale))
   bone.matrix.copy(bone.parent.matrixWorld).invert().multiply(global)
   bone.updateMatrixWorld(true)
  }
 }
}

// One small offscreen surface for the whole library. Project the same GLB
// and vertex weights as the main editor, including custom proportions.
export async function drawThumbnails(cards:any[],grid:HTMLDivElement|null,cancelled:()=>boolean){
 if(!grid||cancelled())return
 const {scene:model}=await new GLTFLoader().loadAsync('/assets/courier-v1/form/Courier-Body.glb')
 if(cancelled())return
 const scene=new Scene(),cam=new OrthographicCamera(-4,4,4,-4,.01,120)
 const renderer=new WebGLRenderer({alpha:true})
 const el=renderer.domElement
 renderer.setSize(212,220)
 el.style.cssText+=';position:fixed;left:-1000px;top:-1000px;pointer-events:none'
 document.body.append(el)
 scene.add(model);scene.updateMatrixWorld(true)
 const apply=skin(model),lines=constructionLines(renderer,model)
 try{
  for(const card of cards){
   if(cancelled())break
   const target=grid.querySelector<HTMLCanvasElement>('canvas[data-thumb="'+card.id+'"]')
   if(!target)continue
   const d=card.thumb,pose=solveForm(d,'idle',0)
   apply(d,pose)
   const points=anatomy.filter(k=>k!=='root').flatMap(k=>pose.figure[k].slice(0,2).map(world))
   const [a,b]=pose.figure.head
   const centre=world(a).lerp(world(b),.58),r=boneScale(d,'head')*1.5
   const x=points.map(p=>p.x),y=points.map(p=>p.y)
   const l=Math.min(centre.x-r,...x)-.38,h=Math.max(centre.x+r,...x)+.38
   const top=Math.max(centre.y+r,...y)+.25,bottom=Math.min(centre.y-r,...y)-.42
   const size=Math.max((h-l)*220/212,top-bottom)
   cam.top=size/2;cam.bottom=-cam.top;cam.right=size*106/220;cam.left=-cam.right
   cam.position.set((l+h)/2,(top+bottom)/2,14)
   cam.updateProjectionMatrix()
   lines.render(scene,cam,false)
   target.getContext('2d')!.drawImage(el,0,0)
   target.dataset.ready='true'
   await new Promise(resolve=>requestAnimationFrame(resolve))
  }
 }finally{
  model.traverse((o:any)=>{o.geometry?.dispose();o.material?.dispose();o.skeleton?.dispose()})
  lines.dispose();renderer.dispose();renderer.forceContextLoss();el.remove()
 }
}

export default function CourierForm(props:Props){
 const {doc,action,frame,zoom,selected,tab}=props
 const [overlay,align]=useState(false),[opacity,fade]=useState(64),[view,angle]=useState(0),[handles,toggle]=useState(tab!=='shape')
 const [ink,setInk]=useState(true)
 useEffect(()=>toggle(tab==='bone'||tab==='pose'),[tab])
 const canvas=useRef<HTMLCanvasElement>(null),control=useRef<any>(null),svg=useRef<SVGSVGElement>(null)
 const [message,status]=useState('正在载入 Blender 骨架…')
 const latest=useRef<any>(null)
 latest.current={...props,overlay,view,ink}
 useEffect(()=>{
  const el=canvas.current!,scene=new Scene(),cam=new OrthographicCamera(-4,4,4,-4,.01,120)
  const renderer=new WebGLRenderer({canvas:el,antialias:true,alpha:true})
  renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  const light=new DirectionalLight(0xffefdf,2.35)
  light.position.set(-4,7,6)
  scene.add(new HemisphereLight(0xffffff,0xb0a6ad,2.1),light)
  const orbit=new OrbitControls(cam,el)
  orbit.enablePan=true;orbit.minZoom=.45;orbit.maxZoom=4
  let apply:any,model:any,closed=false,pose:any,drag:any,lines:ReturnType<typeof constructionLines>
  const refs=Array.from(svg.current!.querySelectorAll('g')).map(g=>({
   k:g.dataset.role!,line:g.querySelector('line')!,dot:g.querySelector('circle')!
  }))
  const screen=(p:number[])=>{
   const v=world(p).project(cam)
   return [(1+v.x)*el.clientWidth/2,(1-v.y)*el.clientHeight/2]
  }
  function render(){
   if(lines&&latest.current.ink)lines.render(scene,cam,latest.current.overlay)
   else renderer.render(scene,cam)
   if(!pose)return
   for(const {k,line,dot} of refs){
    const [h,t]=pose.figure[k],a=screen(h),b=screen(k==='root'?pose.figure.pelvis[0]:t)
    for(const [attr,v] of Object.entries({x1:a[0],y1:a[1],x2:b[0],y2:b[1]}))line.setAttribute(attr,String(v))
    dot.setAttribute('cx',String(b[0]));dot.setAttribute('cy',String(b[1]))
   }
   const info=svg.current!.querySelector('.kneeGuide')!,{doc,action,frame,selected,tab,local}=latest.current
   if(/^(leg|shin|boot)/.test(selected)&&tab==='pose'){
    info.removeAttribute('visibility')
    const side=selected.at(-1),shin='shin'+side
    const [x,y]=screen(pose.figure[shin][0])
    const [hx,hy]=screen(pose.figure['leg'+side][0])
    const [ax,ay]=screen(pose.figure[shin][1])
    const [tx,ty]=screen(pose.figure['boot'+side][1])
    const scale=boneScale(doc,shin)*137/(boneScale(doc,'leg'+side)*154)
    const dx=(x-hx)*scale,dy=(y-hy)*scale
    info.querySelector('path')!.setAttribute('d',`M${x},${y} l${dx},${dy}`)
    const [knee,ankle,toe]=info.querySelectorAll('text')
    const right=dx*(ay-y)-dy*(ax-x)>=0?1:-1
    for(const [tag,u,v,sign] of [[knee,x,y,right],[ankle,ax,ay,-right]] as const){
     tag.setAttribute('x',String(u+sign*15));tag.setAttribute('y',String(v+5))
     tag.setAttribute('text-anchor',sign>0?'start':'end')
    }
    knee.textContent='膝 '+Math.round(hingeInfo(doc,action,shin,frame,local).value)+'°'
    toe.setAttribute('x',String(tx));toe.setAttribute('y',String(ty+23))
   }else info.setAttribute('visibility','hidden')
  }
  orbit.addEventListener('change',render)
  const fit=()=>{
   const w=el.clientWidth,h=el.clientHeight
   if(!w||!h)return
   const {doc,zoom,overlay,view}=latest.current
   orbit.enabled=!overlay
   if(overlay){
    const {s,ox,oy}=stageFit(w,h,zoom,doc.values.size),px=200*s/3
    scene.background=null
    orbit.target.set(0,0,0);cam.position.set(0,0,14);cam.zoom=1;cam.lookAt(0,0,0)
    cam.left=-ox/px;cam.right=(w-ox)/px;cam.top=oy/px;cam.bottom=(oy-h)/px
   }else{
    scene.background=new Color('#f2f2eb')
    const extent=Math.max(3.8,3.55*h/w)/zoom
    cam.left=-extent*w/h;cam.right=-cam.left;cam.top=extent;cam.bottom=-extent
    orbit.target.set(0,3.1,0)
    cam.position.set(14*Math.sin(view),3.1,14*Math.cos(view));cam.zoom=1;orbit.update()
   }
   cam.updateProjectionMatrix();renderer.setSize(w,h,false);render()
  }
  const resize=new ResizeObserver(fit)
  resize.observe(el)
  function seek(){
   if(!apply)return
   const {action,frame,doc}=latest.current
   pose=solveForm(doc,action,frame)
   apply(doc,pose)
   render();el.dataset.pose=action+'-'+frame
  }
  function down(e:any,k:string){
   if(!pose||drag||e.button!==0)return
   const {doc,tab,select,play,action,frame,local}=latest.current
   const length=tab==='bone'&&adjustable(k)
   select(k,length?'bone':'pose');play(false)
   if(doc.locked.includes(k)||doc.locked.includes('rig'))return
   const [a,b,parent]=pose.figure[k],p=screen(a),q=screen(b)
   const v=new Vector3(0,0,1).applyQuaternion(cam.quaternion)
   const axis=new Vector3(v.x,-v.y,-v.z)
   if(parent)axis.applyQuaternion(pose.delta[parent].clone().invert())
   e.currentTarget.setPointerCapture(e.pointerId)
   const current=editValue(doc,action,k,frame,local),other=editValue(doc,action,k,frame,!local)
   const arc=!length&&(isHinge(k)||k.startsWith('leg'))?dragArc(doc,action,frame,k,local,pose)
    .map(({deg,tip}:any)=>({deg,xy:screen(tip)})):null
   drag={k,length,arc,origin:q,previous:current[0],x:e.clientX,y:e.clientY,dx:q[0]-p[0],dy:q[1]-p[1],local,current,other,
    action,frame,axis,ratio:doc.form?.length?.[k]??100,pp:(cam.top-cam.bottom)*200/(el.clientHeight*cam.zoom)}
  }
  function move(e:any){
   if(!drag||!e.currentTarget.hasPointerCapture(e.pointerId))return
   const a=drag,{draft}=latest.current
   const x=e.clientX-a.x,y=e.clientY-a.y
   if(!a.dirty&&Math.hypot(x,y)<2)return
   a.dirty=true
   draft((d:any)=>{
    const u=a.dx+x,v=a.dy+y
    if(a.length){
     d.form??={};d.form.length??={}
     d.form.length[a.k]=clamp(a.ratio*Math.hypot(u,v)/Math.max(3,Math.hypot(a.dx,a.dy)),80,120)
     return
    }
    let out
    if(a.k==='root'){
     const offset=new Vector3(x*a.pp,-y*a.pp,0).applyQuaternion(cam.quaternion)
     out=[offset.x,-offset.y,-offset.z].map((n,i)=>clamp(n+a.current[i],-180,180))
    }else if(a.arc){
     // Find the closest reachable tip. Prefer continuity at edge-on views
     // where two angles can produce the same projected endpoint.
     let best=Infinity,next=a.previous
     for(const {deg,xy} of a.arc){
      const cost=(xy[0]-a.origin[0]-x)**2+(xy[1]-a.origin[1]-y)**2+.003*(deg-a.previous)**2
      if(cost<best){best=cost;next=deg}
     }
     a.previous=next
     out=[next,a.current[1],a.current[2]]
    }else{
     const rotation=Math.atan2(a.dy*u-a.dx*v,a.dx*u+a.dy*v)
     const base=angleQuat(a.current.map((n:number,i:number)=>n+a.other[i]))
     const angles=quatAngles(new Quaternion().setFromAxisAngle(a.axis,rotation).multiply(base))
     out=angles.map((n,i)=>clamp(n-a.other[i],-180,180))
    }
    writePose(d,a.action,a.k,a.frame,a.local,out)
   })
  }
  function up(){
   if(drag&&!drag.dirty&&!drag.length&&drag.k.startsWith('leg'))latest.current.select('shin'+drag.k.at(-1),'pose')
   if(drag?.dirty)latest.current.finish(drag.length?'调整骨长':drag.local?'设置三维姿势帧':'调整基础姿势')
   drag=null
  }
  control.current={fit,seek,down,move,up}
  const dispose=(root:any)=>root?.traverse((node:any)=>{
   node.geometry?.dispose()
   for(const mat of [node.material].flat())mat?.dispose()
   node.skeleton?.dispose()
  })
  new GLTFLoader().load('/assets/courier-v1/form/Courier-Body.glb',gltf=>{
   if(closed){dispose(gltf.scene);return}
   model=gltf.scene;scene.add(model);scene.updateMatrixWorld(true);apply=skin(model)
   lines=constructionLines(renderer,model)
   fit();seek();status('')
  },undefined,()=>{if(!closed)status('素体未载入，请检查 Blender 导出文件')})
  return ()=>{closed=true;control.current=null;resize.disconnect();orbit.dispose();lines?.dispose();dispose(model);renderer.dispose()}
 },[])
 useEffect(()=>control.current?.seek(),[doc,action,frame,selected,tab,ink])
 useEffect(()=>control.current?.fit(),[overlay,zoom,doc.values.size,view])
 return <div className={'formView'+(overlay?' overlay':'')}>
  <canvas className="canvas" style={{opacity:overlay?opacity/100:1}} ref={canvas} aria-label="Blender 三维素体"/>
  <svg ref={svg} className={'joints'+(handles?'':' off')} aria-label="可编辑关节">
   {anatomy.map(k=><g key={k} data-role={k} className={k===selected?'picked':''}>
    {k!=='root'&&<line/>}
    {k==='root'&&<line visibility="hidden"/>}
    <circle r={k===selected?7:5} aria-label={'拖动'+localized[k]} onPointerDown={e=>control.current?.down(e,k)}
     onPointerMove={e=>control.current?.move(e)} onPointerUp={()=>control.current?.up()} onLostPointerCapture={()=>control.current?.up()}>
     <title>{k==='root'?'移动整体':k.startsWith('leg')?'膝 · 单击编辑屈膝，拖动摆腿':k.startsWith('shin')?'踝 · 拖动改变屈膝角度':k.startsWith('boot')?'脚尖 · 拖动转动脚掌':localized[k]}</title>
    </circle>
   </g>)}
   <svg className="kneeGuide" visibility="hidden">
    <path fill="none" stroke="#a66328" strokeWidth="1.8" strokeDasharray="4 4"/>
    <text className="angleTag"/><text className="angleTag">踝</text>
    <text className="angleTag" textAnchor="middle">脚尖</text>
   </svg>
  </svg>
  <div className="formAngles switch">
  <button aria-pressed={ink} className={ink?'on':''} onClick={()=>setInk(true)}>线稿</button>
  <button aria-pressed={!ink} className={!ink?'on':''} onClick={()=>setInk(false)}>体块</button>
  <i/>
  {['原角度','正面','侧面','背面'].map((t,i)=><button key={t} onClick={()=>{align(false);angle([0,.82,-Math.acos(.875),.82+Math.PI][i]);if(view===[0,.82,-Math.acos(.875),.82+Math.PI][i])control.current?.fit()}}>{t}</button>)}
  <i/>
  <button aria-pressed={overlay} className={overlay?'on':''} onClick={()=>align(!overlay)}>叠图</button>
  <button aria-pressed={handles} className={handles?'on':''} onClick={()=>toggle(!handles)}>关节</button></div>
  {overlay?<label>素体透明度 <input aria-label="素体透明度" type="range" min={0} max={100} value={100-opacity} onChange={e=>fade(100-Number(e.target.value))}/>{100-opacity}%</label>:<small>{message||(handles?(selected.startsWith('shin')&&tab==='pose'?'虚线为大腿延长线 · 拖动踝点屈膝':tab==='bone'?'拖动端点改骨长 · 拖动空白转视角':'拖动关节摆姿势 · 拖动空白转视角'):'拖动旋转 · 滚轮缩放 · 右键平移')}</small>}
 </div>
}
