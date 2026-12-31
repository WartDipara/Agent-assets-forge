import {isHinge} from '../packages/form.mjs'
import {layout,actionsFor,clip,isCourier} from '../packages/rig.mjs'
export function importRig(d,data,alt){
 const main=isCourier(d,alt),actions=actionsFor(d,alt)
 const original=main?Object.fromEntries(actions.map(a=>[a,clip(d,a).frames])):null
 const {skeleton}=data.project, prefix=alt?'guard.':'',missing=[]
 const rig=layout({...d,offsets:{}},alt)
 const byId=new Map(skeleton.bones.map(b=>[b.id,b]))
 for(const part of rig){
  const b=byId.get(part.name)
  if(!b||b.parent!==part.parent){missing.push('层级 '+part.name);continue}
  if(main&&isHinge(part.role)){
   if(Math.abs(b.x-part.x)>.001||Math.abs(b.y-part.y)>.001||Math.abs(b.rotation-part.angle)>.001)missing.push('请在立体素体中调整膝踝')
   continue
  }
  if(!d.locked.includes(part.role)){
    d.offsets[prefix+part.role]=[b.x-part.x,b.y-part.y]
    d.changes[prefix+part.role]=(d.changes[prefix+part.role]||0)+b.rotation-part.angle
  }
 }
 for(const a of skeleton.animations){
  if(!actions.includes(a.name)){missing.push(a.name);continue}
  for(const [id,track] of Object.entries(a.bones)){
    const part=rig.find(b=>b.name===id)
    if(!part||d.locked.includes(part.role))continue
    if(!track.rotate)continue
    const key=prefix+a.name+'.'+part.role,kept={}
    for(const f of track.rotate){
      const t=Math.round(f.time*30),r=f.value[0]
      const base=original?.[a.name][id]?.find(p=>p.t===t)
      if(base&&Math.abs(base.r-r)<.001&&d.keys[key]?.[t]===undefined)continue
      if(main&&isHinge(part.role)){
       if(!missing.includes('请在立体素体中调整膝踝'))missing.push('请在立体素体中调整膝踝')
       continue
      }
      kept[t]=r
    }
    if(!(main&&isHinge(part.role))){
      if(Object.keys(kept).length)d.keys[key]=kept
      else delete d.keys[key]
    }
  }
 }
 if(skeleton.constraints.length)missing.push('额外约束保留在专业源稿')
 return missing
}
