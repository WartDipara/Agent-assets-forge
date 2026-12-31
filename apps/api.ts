export async function api(op:string,data:any={}){
 const r=await fetch('/api/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 const v=await r.json(); if(!r.ok) throw Error(v.error); return v
}
export const media=(id:string)=>id?.length===64?'/media/'+id+'.png':'/assets/'+id+'.png'
export function upload(file:File):Promise<any>{
 return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>api('import',{bytes:String(reader.result).split(',')[1]}).then(resolve,reject);reader.onerror=reject;reader.readAsDataURL(file)})
}
export const clone=structuredClone
export const limit=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x))
export type Props=Record<string,any>
