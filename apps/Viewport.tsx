import {isHinge} from '../packages/form.mjs'
import React,{useRef,useEffect,useState} from 'react'
import {api,media,limit,Props} from './api'
import {drawPiece} from './drawPiece'
import {clip,layout,slotsFor,drawOrder,rectsFor,atlasSize,matrices,dragon,localized,joinRect,isCourier,runtimeDoc} from '../packages/rig.mjs'
const loaded=new Map<string,HTMLImageElement>()
const img=(key:string)=>{const url=media(key);if(!loaded.has(url)){const el=new Image();el.src=url;loaded.set(url,el)}return loaded.get(url)!}
export function sample(tracks:any,t:number){
 const pose:any={}
 for(const [bone,list] of Object.entries(tracks) as any){
  const j=list.findIndex((p:any)=>p.t>=t)
  const z=list[j<0?list.length-1:j],a=list[Math.max(0,j-1)]
  const f=(t-a.t)/(z.t-a.t||1)
  pose[bone]={r:a.r+(z.r-a.r)*f,y:a.y+(z.y-a.y)*f,x:(a.x||0)+((z.x||0)-(a.x||0))*f}
 }
 return pose
}
export function Engine({doc,rev,asset,action,alt,show,paired,onNotify,setSync,playing,frame,clockRef}:Props){
 const ref=useRef<HTMLIFrameElement>(null),seq=useRef(0),last=useRef(''),[up,ready]=useState(false)
 const bus=useRef<BroadcastChannel>(null),published=useRef<any>(null)
 const transport=useRef({frame,playing});transport.current={frame,playing}
 // Use the actual rendered armature as clock while the Creator panel is visible.
 // Starting a second timer before the iframe has loaded leaves a permanent phase error.
 useEffect(()=>{
  if(!up||!(paired||show))return
  clockRef.current=(name:string)=>{
   const stage=(ref.current?.contentWindow as any)?.forgePreview?.stage
   if(!stage?.actor?.timeScale||stage.act!==name||stage.revision!==rev)return
   const state=stage.actor.armature()?.animation.lastAnimationState
   if(state?.name===name&&Number.isFinite(state.currentTime))return state.isCompleted?Infinity:state.currentTime*30
  }
  return ()=>{clockRef.current=null}
 },[up,paired,show,rev,clockRef])
 useEffect(()=>{
  if(typeof BroadcastChannel!=='undefined'){
   const b=bus.current=new BroadcastChannel('forge-preview')
   b.onmessage=({data})=>{
    if(data?.kind==='subscribe'&&published.current)b.postMessage({...published.current,...transport.current})
   }
  }
  seq.current=Date.now()*100
  const event=(e:MessageEvent)=>{
   const m=e.data
   if(e.origin!==location.origin||e.source!==ref.current?.contentWindow||m?.channel!=='aaf')return
   if(m.kind==='ready')ready(true)
   if(m.kind==='shown'&&m.seq===seq.current){
    last.current=m.art||''
    setSync('已显示 v'+m.revision)
    if(!transport.current.playing)send({kind:'seek',frame:transport.current.frame,action:m.action})
   }
   if(m.kind==='error')onNotify('引擎 '+m.message)
  }
  window.addEventListener('message',event)
  return ()=>{bus.current?.close();window.removeEventListener('message',event)}
 },[])
 const send=(x:any)=>{
  const msg={channel:'aaf',...x}
  ref.current?.contentWindow?.postMessage(msg,location.origin)
  if(x.kind==='render'){
   published.current={...msg,paired:false,images:x.images??published.current?.images}
   bus.current?.postMessage({...msg,paired:false})
  }else if(x.kind!=='hello')bus.current?.postMessage(msg)
 }
 // Coalesce pointer moves without waiting until the drag ends.
 const pending=useRef<any>(null),timer=useRef<number|undefined>(undefined)
 useEffect(()=>()=>clearTimeout(timer.current),[])
 useEffect(()=>{
  if(!up)return
  pending.current=()=>{
   const page=({sheet:0,home:1,portrait:2,scene:4} as any)[asset]??3
   try{
    const art=JSON.stringify(doc.art),images=last.current===art?undefined:Object.fromEntries(Object.entries(doc.art).map(([k,v])=>[k,media(String(v))]))
    const n=++seq.current
    setSync('正在同步')
    send({kind:'render',seq:n,action,alt,page,paired,revision:rev,images,...transport.current,data:{doc:runtimeDoc(doc),versions:[dragon(doc,false,'Sora'),dragon(doc,true,'Guard')]}})
   }catch(err){onNotify(String(err))}
  }
  if(timer.current===undefined)timer.current=window.setTimeout(()=>{timer.current=undefined;pending.current()},65)
 },[doc,up,asset,action,alt,rev,paired])
 useEffect(()=>{if(up&&playing)send({kind:'play',action,frame})},[playing])
 useEffect(()=>{if(up&&!playing)send({kind:'seek',action,frame})},[playing,frame,show])
 return <iframe className={'game '+(show||paired?'visible':'')} ref={ref} title="Cocos 游戏预览" src="/game/" onLoad={()=>send({kind:'hello'})}/>
}
export function stageFit(w:number,h:number,zoom:number,size:number){
 return {s:zoom*Math.min(w/620,h/590)*size/100,ox:w*.455,oy:h*.89}
}
export function Board({doc,asset,alt,action,frame,mode,zoom,layer,part,select,save,draft,finish,region,setRegion,brush,color,run,rev,accept,grid,meshPoint,setMeshPoint}:Props){
 const ref=useRef<HTMLCanvasElement>(null),geo=useRef<any>({}),pointer=useRef<any>(null)
 const cfg=useRef<Props>({});cfg.current={doc,asset,alt,action,frame,mode,zoom,layer,part,region,brush,color,grid,meshPoint}
 useEffect(()=>{
  const canvas=ref.current!,c=canvas.getContext('2d')!,dpr=Math.min(2,devicePixelRatio)
  let next=0
  const draw=(now:number)=>{
   next=requestAnimationFrame(draw)
   const {doc,asset,alt,action,frame,mode,zoom,layer,part,region,grid,meshPoint}=cfg.current
   const W=canvas.clientWidth,H=canvas.clientHeight
   if(W<40||H<40)return
   if(canvas.width!==Math.round(W*dpr)||canvas.height!==Math.round(H*dpr)){canvas.width=W*dpr;canvas.height=H*dpr}
   c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H)
   const raw=['paint','lock','region','cut'].includes(mode)
   const size=atlasSize(doc,alt),rects=rectsFor(doc,alt),slots=slotsFor(doc,alt)
   const el=img(doc.art[layer]),v=doc.values,T=now/1000
   if(!el?.naturalWidth)return
   const g=geo.current={scale:0,parts:[],points:[],image:null} as any
   const dot=(x:number,y:number,r:number,active=false)=>{
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=active?'#edaa4c':'#f7f5e9';c.fill();c.strokeStyle=active?'#925217':'#14645c';c.lineWidth=1.8;c.stroke()
   }
   if(raw||['sheet','portrait','home','scene'].includes(asset)){
    const pic=(id:string,s:number,x=0,y=0)=>{
     const im=img(id);if(!im.naturalWidth)return
     const w=im.naturalWidth*s,h=im.naturalHeight*s,left=(W-w)/2+x,top=(H-h)/2+y
     c.drawImage(im,left,top,w,h);return {left,top,w,h}
    }
    const fit=(im:HTMLImageElement,p=.92)=>Math.min(W/im.naturalWidth,H/im.naturalHeight)*p*zoom
    let rect:any
    if(raw)rect=pic(doc.art[layer],fit(el))
    else if(asset==='sheet')rect=pic(doc.art.sheet,fit(el)*v.scale/100,v.offset)
    else{
     const town=img(doc.art.scene)
     if(town.naturalWidth){
      c.save();c.filter='brightness('+v.day+'%)'
      pic(doc.art.scene,Math.max(W/town.naturalWidth,H/town.naturalHeight)*v.zoom/100*zoom,v.pan+Math.sin(T*.35)*v.parallax);c.restore()
     }
     if(asset!=='scene'){
      const a=asset==='home'?T%v.blink<.17:doc.expression
      const id=doc.art[a?'home':'portrait'],im=img(id)
      if(im.naturalWidth){
       c.save();c.translate(W/2,H);c.rotate(asset==='home'?Math.sin(T*1.7)*v.sway*.003:0);c.translate(-W/2,-H)
       rect=pic(id,(H*1.09/im.naturalHeight)*v.portraitScale/100*zoom,v.portraitX,H*.065+(asset==='home'?Math.sin(T*2)*v.breath:0));c.restore()
      }
     }
     if(!doc.hidden.includes('front')){
      const fg=img(doc.art.front);if(fg.naturalWidth)pic(doc.art.front,Math.max(W/fg.naturalWidth,H/fg.naturalHeight)*zoom,-Math.sin(T*.35)*v.parallax*2)
     }
    }
    g.image=rect
    if(!rect||!raw)return
    const {left,top,w,h}=rect
    if(mode==='cut')for(const [key,r] of Object.entries(rects) as any){
     c.strokeStyle=key===part?'#eb9f31':'#217c7880';c.setLineDash([5,3]);c.strokeRect(left+w*r[0]/size,top+h*r[1]/size,w*r[2]/size,h*r[3]/size);c.setLineDash([])
    }
    for(const r of [...doc.locks.filter((x:any)=>x.layer===layer),region].filter(Boolean)){
     c.fillStyle=r===region?'#1e8b7b28':'#d2903026';c.strokeStyle=r===region?'#167064':'#d29030'
     const args:[number,number,number,number]=[left+r.x*w,top+r.y*h,r.w*w,r.h*h];c.fillRect(...args);c.setLineDash([5,3]);c.strokeRect(...args);c.setLineDash([])
    }
    const pts=pointer.current?.points
    if(pts){c.lineWidth=cfg.current.brush*2*w/el.naturalWidth;c.strokeStyle=cfg.current.color;c.lineCap='round';c.beginPath();for(const [x,y] of pts)c.lineTo(left+x*w,top+y*h);c.stroke()}
    return
   }
   const {s,ox,oy}=stageFit(W,H,zoom,v.size)
   const bones=layout(doc,alt),ani=clip(doc,action,alt),forms=matrices(bones,sample(ani.frames,frame))
   g.scale=s
   c.save();c.translate(ox,oy);c.scale(s,s)
   const shadow=c.createRadialGradient(0,0,0,0,0,145);shadow.addColorStop(0,'#49503d46');shadow.addColorStop(1,'#42543900')
   c.save();c.scale(1,.125);c.fillStyle=shadow;c.fillRect(-145,-145,290,290);c.restore()
   for(const role of drawOrder(slots,forms)){
    const b=bones.find(k=>k.role===role)!,m=forms[b.name]
    drawPiece(c,el,doc,alt,b,forms,action,frame)
    if(doc.hidden.includes(role))continue
    c.save();c.transform(...m as [number,number,number,number,number,number])
    if(part===role&&mode==='select'){c.strokeStyle='#0a817c9a';c.lineWidth=1/s;c.setLineDash([5/s,4/s]);c.strokeRect(-b.px*b.w,-b.py*b.h,b.w,b.h);c.setLineDash([])}
    c.restore()
    g.parts.push({b,m,x:ox+s*m[4],y:oy+s*m[5],parent:forms[b.parent]})
   }
   if(asset==='fx'){
    const f=(now%v.time)/v.time
    for(let i=0;i<v.count;i++){
     const t=i*2.4,len=v.reach*Math.sqrt(f)*(.4+.1*(i%7));c.fillStyle='rgba(231,149,35,'+(1-f)+')'
     c.beginPath();c.arc(180+Math.cos(t)*len,-158+Math.sin(t)*len,2+5*(1-f),0,Math.PI*2);c.fill()
    }
   }
   c.restore()
   if(mode==='bone'){
    for(const b of bones)if(!slots.includes(b.role)){
     const m=forms[b.name];g.parts.push({b,m,x:ox+s*m[4],y:oy+s*m[5],parent:forms[b.parent]})
    }
    c.strokeStyle='#137968';c.lineWidth=2
    for(const p of g.parts)if(p.parent){c.beginPath();c.moveTo(p.x,p.y);c.lineTo(ox+s*p.parent[4],oy+s*p.parent[5]);c.stroke()}
    for(const p of g.parts)dot(p.x,p.y,5,p.b.role===part)
   }
   if(mode==='mesh'){
    const b=bones.find(b=>b.role==='cape')!,m=forms[b.name]
    for(let j=0;j<9;j++){
     const [dx,dy]=doc.mesh?.vertices?.[j]||[0,0],x=(j%3/2-b.px)*b.w+dx,y=(Math.floor(j/3)/2-b.py)*b.h+dy
     const pos={x:ox+s*(x*m[0]+y*m[2]+m[4]),y:oy+s*(x*m[1]+y*m[3]+m[5]),m}
     g.points.push(pos)
     for(const prev of [j%3?j-1:-1,j>2?j-3:-1,j>2&&j%3!==2?j-2:-1])if(prev>=0){
      c.beginPath();c.strokeStyle='#2db794';c.moveTo(pos.x,pos.y);c.lineTo(g.points[prev].x,g.points[prev].y);c.stroke()
     }
    }
    g.points.forEach((p:any,i:number)=>dot(p.x,p.y,6,i===meshPoint))
   }
  }
  next=requestAnimationFrame(draw);return ()=>cancelAnimationFrame(next)
 },[])
 const coord=(e:any)=>{
  const b=e.currentTarget.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top,r=geo.current.image
  return {x,y,u:r?limit((x-r.left)/r.w,0,1):0,v:r?limit((y-r.top)/r.h,0,1):0}
 }
 function down(e:any){
  const p=coord(e),g=geo.current
  e.currentTarget.setPointerCapture(e.pointerId)
  if(mode==='paint'||['region','lock','cut'].includes(mode)){
   pointer.current={...p,points:mode==='paint'?[[p.u,p.v,e.pressure||.6]]:null};return
  }
  if(mode==='mesh'){
   const i=g.points.findIndex((k:any)=>Math.hypot(p.x-k.x,p.y-k.y)<16)
   if(i>=0&&!doc.locked.includes('cape')){setMeshPoint(i);pointer.current={...p,i,m:g.points[i].m,start:doc.mesh?.vertices?.[i]||[0,0]}}return
  }
  const target=[...(g.parts||[])].reverse().find(({b,m,x,y})=>{
   if(mode==='bone')return Math.hypot(x-p.x,y-p.y)<16
   const u=((p.x-x)*m[0]+(p.y-y)*m[1])/g.scale+b.px*b.w,v=((p.x-x)*m[2]+(p.y-y)*m[3])/g.scale+b.py*b.h
   return u>=0&&u<=b.w&&v>=0&&v<=b.h
  })
  if(!target){select('');return}
  const key=(alt?'guard.':'')+target.b.role
  select(target.b.role)
  if(isCourier(doc,alt)&&isHinge(target.b.role))return
  if(!doc.locked.includes(target.b.role))pointer.current={...p,key,m:target.parent,start:doc.offsets[key]||[0,0]}
 }
 function move(e:any){
  const a=pointer.current;if(!a)return
  const p=coord(e),s=geo.current.scale
  if(a.points){a.points.push([p.u,p.v,e.pressure||.65]);return}
  if(!a.start){setRegion({x:Math.min(p.u,a.u),y:Math.min(p.v,a.v),w:Math.abs(p.u-a.u),h:Math.abs(p.v-a.v)});return}
  const dx=(p.x-a.x)/s,dy=(p.y-a.y)/s,m=a.m||[1,0,0,1],delta=[a.start[0]+dx*m[0]+dy*m[1],a.start[1]+(dx*m[2]+dy*m[3])*(a.key?-1:1)].map(Math.round)
  a.moved=true
  draft((d:any)=>{if(a.key)d.offsets[a.key]=delta;else{d.mesh??={};d.mesh.vertices??={};d.mesh.vertices[a.i]=delta}})
 }
 function up(e:any){
  const a=pointer.current;pointer.current=null;if(!a)return
  if(a.points)run(async()=>accept(await api('stroke',{layer,baseRev:rev,points:a.points,color,radius:brush})))
  else if(a.start&&a.moved)finish('局部拖动')
  else if(region&&region.w>.003&&region.h>.003){
   if(mode==='lock')save((d:any)=>d.locks.push({...region,layer}),'保护局部区域')
   if(mode==='cut'&&part)save((d:any)=>{rectsFor(d,alt)[part]=[region.x,region.y,region.w,region.h].map(x=>Math.floor(x*atlasSize(d,alt)))},'更新切件')
   if(mode!=='region')setRegion(null)
  }
 }
 return <canvas ref={ref} className={'canvas '+mode} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={()=>pointer.current=null}/>
}
