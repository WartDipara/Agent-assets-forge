import {useEffect,useRef,useState} from 'react'
import {X,ExternalLink} from 'lucide-react'
import {layout,slotsFor,drawOrder,rectsFor,matrices,clip,isCourier,joinRect} from '../packages/rig.mjs'
import {sample} from './Viewport'
import {drawPiece} from './drawPiece'
import {media,Props} from './api'

export function Proof({doc,alt,action='idle',frame=0,kind='',size=128,ratio=1.45}:Props){
 const ref=useRef<HTMLCanvasElement>(null)
 useEffect(()=>{
  const el=new Image(),canvas=ref.current!,c=canvas.getContext('2d')!
  const work=document.createElement('canvas');work.width=1100;work.height=1050
  const p=work.getContext('2d',{willReadFrequently:true})!
  el.onload=()=>{
   const b=layout(doc,alt),forms=matrices(b,sample(clip(doc,action,alt).frames,frame))
   p.translate(480,760)
   for(const role of drawOrder(slotsFor(doc,alt),forms)){
    if(kind==='body'&&['head','hat','braid'].includes(role))continue
    drawPiece(p,el,doc,alt,b.find(x=>x.role===role),forms,action,frame)
   }
   if(kind==='ink'){
    p.resetTransform();p.globalCompositeOperation='source-in';p.fillStyle='#233135';p.fillRect(0,0,1100,1050)
   }
   const alpha=p.getImageData(0,0,1100,1050).data
   let l=1100,t=1050,r=0,bottom=0
   for(let i=3;i<alpha.length;i+=4)if(alpha[i]>32){
    const n=i>>2,x=n%1100,y=Math.floor(n/1100)
    l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);bottom=Math.max(bottom,y)
   }
   c.clearRect(0,0,canvas.width,canvas.height);if(r<=l||bottom<=t)return
   const s=Math.min(size/(bottom-t+1),canvas.width/(r-l+1)),w=(r-l+1)*s,h=(bottom-t+1)*s
   c.imageSmoothingQuality='high';c.drawImage(work,l,t,r-l+1,bottom-t+1,(canvas.width-w)/2,(size-h)/2,w,h)
  }
  el.src=media(doc.art[alt?'guard':'rig'])
  return ()=>{el.onload=null}
 },[doc,action,frame,alt,size,kind,ratio])
 return <canvas width={Math.floor(size*ratio)} height={size} ref={ref}/>
}
const prompts=[
 ['遮住头部','手能看出在握剑吗？躯干、靴头和重心是否仍像一个小小的战斗角色？'],
 ['只看剪影','找前脚、蓄力的后脚和出剑方向。检查手肘、衣摆、武器之间的空隙。'],
 ['缩小检查','在小图里看翼章帽、青披风和邮包能否分开。腰带小扣和碎褶应让位给表情。']
]
export function Study({doc,alt,close,plan}:Props){
 const [pose,setPose]=useState(0),[action,frame]=[['idle',0],['attack',Math.floor(doc.values.hit/2)],['attack',doc.values.hit]][pose]
 const props={doc,alt,action,frame},key=doc.sd?.[alt?'guard':'rig']
 return <div className="shade"><section className="dialog study">
 <header><div><small>SD &nbsp; / &nbsp; FORM STUDY</small><h2>Q 版造型对照</h2></div><button title="关闭" onClick={close}><X/></button></header>
 <div className="row"><b>当前切件 · {alt?'卫士':'信使'}</b><div className="switch">{['待机','蓄力','命中'].map((v,i)=><button key={v} className={pose===i?'on':''} onClick={()=>setPose(i)}>{v}</button>)}</div></div>
 <div className="proofs">{['body','ink',''].map((kind,i)=><div key={kind}><figure><Proof {...props} kind={kind} size={i===2?96:128}/></figure><b>{prompts[i][0]} · {i===2?96:128} px</b><p>{prompts[i][1]}</p></div>)}</div>
 <div className="reference"><img src={media(key||doc.art.sheet)}/><div><b>{key?'已采用的整身稿':'等身设定与战斗造型'}</b><p>{key?'比对整身造型和回贴后的关节、轮廓、表情及持剑位置。':'当前样例保留了等身稿的收腰、长筒靴与直臂。下一稿先构思抱住邮包、迈步出剑的整个人，再拆分关节。'}</p><div className="links">{[['黄帽旅人','6710892834'],['无五官素体','5580082193'],['持物动态','7017022046']].map(([t,id])=><a key={id} href={'https://huaban.com/pins/'+id} target="_blank" rel="noreferrer">{t}<ExternalLink size={12}/></a>)}</div></div></div>
 <footer><span>仅用于审阅，不会更新风格库</span><button className="primary" onClick={plan}>准备整身稿</button></footer>
 </section></div>
}
