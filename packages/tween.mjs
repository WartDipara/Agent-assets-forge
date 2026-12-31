import timing from '../scripts/courier-timing.json' with {type:'json'}

export const loops=act=>['idle','move','run'].includes(act)
export const durationOf=act=>act==='run'?20:timing[act].t.at(-1)
export function sequence(doc,act){
 const options=doc.form?.timeline?.[act]
 return options&&Object.keys(doc.form?.stamps?.[act]||{}).length?options:null
}

// Neighbours in continuous time, including the last-to-first interval.
export function span(keys,act,time){
 const ticks=Object.keys(keys).map(Number).sort((a,b)=>a-b)
 const n=ticks.length,end=durationOf(act),loop=loops(act)
 const index=ticks.findLastIndex(t=>t<=time)
 const at=i=>loop?ticks[(i%n+n)%n]+Math.floor(i/n)*end:ticks[Math.max(0,Math.min(n-1,i))]
 const [p,a,b,q]=[-1,0,1,2].map(offset=>at(index+offset))
 const tick=t=>loop?(t%end+end)%end:t
 const u=b>a?Math.min(1,Math.max(0,(time-a)/(b-a))):0
 return {p,a,b,q,u,values:[p,a,b,q].map(t=>keys[tick(t)])}
}
const wrap=x=>x-360*Math.floor((x+180)/360)
// Nonuniform, shape-preserving cubic Hermite. At extrema the tangent is
// zero, so the curve cannot overshoot a flexion limit or a hand-authored peak.
function tangent(a,b,h,k){
 if(a*b<=0||h<=0||k<=0)return 0
 return 3*(h+k)/((h+2*k)/a+(2*h+k)/b)
}
export function interpolate(keys,act,time,role,curve){
 const {p,a,b,q,u,values:[prev,left,right,next]}=span(keys,act,time)
 if(!u)return left
 const duration=b-a
 return left.map((value,i)=>{
  const angle=!/^(root|leg|shin|boot)/.test(role)&&(i===0||/^(arm|fore|hand|pelvis|body|neck|head)/.test(role))
  const diff=x=>angle?wrap(x):x
  const d=diff(right[i]-value)
  let v=value+u*d
  if(curve!=='linear'){
   const m=d/duration
   const s=tangent(diff(value-prev[i])/(a-p||1),m,a-p,duration)
   const t=tangent(m,diff(next[i]-right[i])/(q-b||1),duration,q-b)
   v=value+d*u*u*(3-2*u)+duration*u*(1-u)*((1-u)*s-u*t)
  }
  return angle?wrap(v):v
 })
}

// Driven damped oscillators in local channels. Excitation is measured at
// the moving attachment, in design pixels, not an independent canned swing.
export function settleWear(doc,act,poses,figures){
 const options=sequence(doc,act)
 if(!options||!options.inertia)return
 const end=poses.length-1,loop=loops(act),count=loop?end:end+1
 const idx=t=>loop?(t%end+end)%end:Math.max(0,Math.min(end,t))
 const amount=options.inertia/100
 const dt=1/30/4
 function drive(bone,anchor,hz,damping,limit,forcing){
  if(doc.locked.includes(bone))return
  const omega=Math.PI*2*hz
  const targets=Array.from({length:count},(_,t)=>{
   const [a,b,c]=[-1,0,1].map(z=>figures[idx(t+z)][anchor][0])
   const [dx,dy]=b.map((x,i)=>a[i]-2*x+c[i])
   const turn=wrap(poses[idx(t+1)].body.r-poses[idx(t-1)].body.r)/2
   const v=forcing(dx,dy,turn,poses[t])
   return limit*Math.tanh(v/limit)*amount
  })
  let x=0,v=0
  // Warm up on the repeated clip to reach the same phase at both ends.
  for(let tick=loop?-count*6:0;tick<count;tick++){
   if(tick>=0)poses[tick][bone].r+=x
   for(let s=0;s<4;s++){
    const target=targets[idx(tick)]+(targets[idx(tick+1)]-targets[idx(tick)])*s/4
    v+=((target-x)*omega*omega-2*damping*omega*v)*dt
    x+=v*dt
   }
  }
  if(loop)poses[end][bone].r=poses[0][bone].r
 }
 drive('cape','neck',3.8,.62,23,(x,y,r)=>.35*x-.86*y-2.3*r)
 drive('braid','head',4.6,.62,15,(x,y,r)=>-.34*x+.54*y-1.25*r)
 drive('skirt','pelvis',5.7,.74,10,(x,y,r,p)=>-.42*x+.34*y-.45*r+.045*(p.legL.r-p.legR.r))
 drive('bag','body',4.3,.72,12,(x,y,r)=>.55*x-.36*y-1.5*r)
 drive('hat','head',6.8,.82,2.8,(x,y,r)=>.09*x-.065*y-.3*r)
}
