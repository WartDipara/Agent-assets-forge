import {activeForm,editWeight} from '../packages/form.mjs'
import {faces,faceIndex,sleeveEnds,sleeveAxis,sleeveStretch,limbs,limbRect,cleanCloth,openPose,units} from '../packages/courier.mjs'
import {joinRect,isCourier,rectsFor} from '../packages/rig.mjs'
export function drawPiece(c:CanvasRenderingContext2D,el:HTMLImageElement,doc:any,alt:boolean,b:any,forms:any,action:string,frame:number){
 const role=b.role,main=isCourier(doc,alt),moving=main&&(frame>=1||action==='move'||openPose(doc,action,frame))
 const blit=({r,x,y,w,h}:any)=>c.drawImage(el,r[0],r[1],r[2],r[3],x,y,w,h)
 const local=(key:string)=>{c.save();c.transform(...forms[key] as [number,number,number,number,number,number])}
 if(moving&&role==='legR'&&!(doc.hidden.includes('legL')&&doc.hidden.includes('legR'))){
  local('pelvis');blit(joinRect(doc,'pelvis','hipVolume'));c.restore()
 }
 if(doc.hidden.includes(role)||main&&doc.hidden.includes('head')&&['hat','braid'].includes(role))return
 if(moving&&limbs[role]){
  for(const edge of [true,false])for(const k of [role,limbs[role]]){
   const base=forms[k],end=forms[limbs[k]],x=end[4]-base[4],y=end[5]-base[5]
   c.save();c.translate(base[4],base[5]);c.rotate(Math.atan2(y,x));c.scale(Math.hypot(x,y)*units/150,1)
   blit(limbRect(doc,k,edge));c.restore()
  }
  return
 }
 local(b.name)
 if(main&&activeForm(doc)&&sleeveEnds[role]){
  const {angle}=sleeveAxis(role),a=forms[role],z=forms[sleeveEnds[role]]
  c.rotate(angle);c.scale(1+editWeight(doc,action)(frame)*(sleeveStretch(role,z[4]-a[4],z[5]-a[5])-1),1);c.rotate(-angle)
 }
 const join=moving&&joinRect(doc,role)
 if(join)blit(join)
 const name=main&&role==='head'?faces[faceIndex(action,frame)]:role
 if(!main||!cleanCloth(doc,role))blit({r:rectsFor(doc,alt)[name],x:-b.px*b.w,y:-b.py*b.h,w:b.w,h:b.h})
 c.restore()
}
