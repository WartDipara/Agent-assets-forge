import fs from 'node:fs'
import path from 'node:path'
import {spawn} from 'node:child_process'
import {dragon,newDoc,runtimeDoc} from '../packages/rig.mjs'
import {addRun} from '../packages/poses.mjs'
import {randomUUID} from 'node:crypto'
const creator=process.env.COCOS_CREATOR||'E:/CocosEditors/Creator/3.8.8/CocosCreator.exe'
const dir=path.resolve('examples/cocos-3.8.8'),res=path.dirname(creator)+'/resources'
const out=dir+'/assets/resources'
const json=(p,x)=>fs.writeFileSync(p,JSON.stringify(x,null,2))
fs.mkdirSync(out,{recursive:true})
if(!fs.existsSync(dir+'/package.json')){
 const template=res+'/templates/empty-2d'
 for(const k of ['settings','.creator','tsconfig.json'])fs.cpSync(template+'/'+k,dir+'/'+k,{recursive:true})
 const file=dir+'/settings/v2/packages/engine.json',engine=JSON.parse(fs.readFileSync(file)),config=engine.modules.configs.defaultConfig
 config.cache.spine._value=false
 config.includeModules=config.includeModules.filter(n=>!n.startsWith('spine'))
 json(file,engine)
 json(dir+'/package.json',{name:'ForgeGallery',uuid:randomUUID(),creator:{version:'3.8.8'}})
 const id=randomUUID(),hex=id.replaceAll('-',''),cid=hex.slice(0,5)+Buffer.from(hex.slice(2),'hex').toString('base64').slice(2)
 const scene=JSON.parse(fs.readFileSync(res+'/resources/3d/engine/editor/assets/default_file_content/scene/scene-2d.scene','utf8'))
 const sid=randomUUID()
 scene[0]._name=scene[1]._name='Gallery';scene[1]._id=sid
 scene[2]._components.push({__id__:scene.length})
 scene.push({__type__:cid,node:{__id__:2},_enabled:true,_id:'',_name:'',_objFlags:0,__prefab:null})
 json(dir+'/assets/Gallery.scene',scene)
 json(dir+'/assets/Gallery.scene.meta',{ver:'1.1.50',importer:'scene',imported:true,uuid:sid,files:['.json'],subMetas:{},userData:{}})
 json(dir+'/assets/Stage.ts.meta',{ver:'4.0.24',importer:'typescript',imported:true,uuid:id,files:[],subMetas:{},userData:{}})
}
const data=process.env.FORGE_DATA||'.forge'
const sample=process.argv.includes('--sample')||!fs.existsSync(data+'/current.json')
const doc=sample?newDoc():JSON.parse(fs.readFileSync(data+'/current.json'))
if(sample)addRun(doc)
for(const [key,src] of Object.entries({...doc.art,guard:doc.art.guard??'guard'})){
 let file='assets/'+src+'.png'
 if(!fs.existsSync(file))file=data+'/media/'+src+'.png'
 if(fs.existsSync(file))fs.copyFileSync(file,out+'/'+key+'.png')
}
json(out+'/manifest.json',{doc:runtimeDoc(doc),versions:[dragon(doc,false,'Sora'),dragon(doc,true,'Arden')]})
const scene=JSON.parse(fs.readFileSync(dir+'/assets/Gallery.scene.meta')).uuid
const opts={platform:'web-desktop',buildPath:'project://build',name:'Forge',debug:true,md5Cache:false,mainBundleCompressionType:'merge_dep',startScene:scene,scenes:[{url:'db://assets/Gallery.scene',uuid:scene}],outputName:'web-desktop',designResolution:{width:960,height:640,fitHeight:true,fitWidth:false}}
json(dir+'/build-config.json',opts)
if(!process.argv.includes('--prepare')){
const proc=spawn(creator,['--project',dir,'--build','configPath='+dir+'/build-config.json'],{stdio:'inherit',windowsHide:true})
proc.on('exit',code=>{
 console.log('Creator exit:',code);process.exitCode=code===36||code===0?0:1
 if(process.exitCode===0){
 const p=dir+'/build/web-desktop/index.html'
 fs.writeFileSync(p,fs.readFileSync(p,'utf8').replace('cc_exact_fit_screen="false"','cc_exact_fit_screen="true"').replace('</head>','<style>html,body{margin:0;padding:0;overflow:hidden;background:#232a2e}.header,.footer{display:none}#GameDiv{width:100vw!important;height:100vh!important;border:none;box-shadow:none;border-radius:0}</style></head>'))
 }
})
}
