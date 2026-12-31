import { _decorator, Component, Node, Sprite, SpriteFrame, dragonBones, resources, JsonAsset, ImageAsset, Texture2D, assetManager, Color, Graphics, UITransform, Label, input, Input, view, EventKeyboard, KeyCode, Layers, ResolutionPolicy, Vec3 } from 'cc'
import {profiler,director,game} from 'cc'
const {ccclass}= _decorator
const names=['设定','主页','剧情','战斗']
const load=(id:string, type:any)=>new Promise<any>((ok,fail)=>resources.load(id,type,(err,x)=>err?fail(err):ok(x)))
@ccclass('ForgeStage')
export class ForgeStage extends Component {
 data:any; tex:any={}; page=3; act='idle'; alt=false; actor:any; root:Node; fore:Node; bg:Node; face:Node; blink:Node; trail:Graphics
 t=0; age=99; hits=0; revision=0; serial=0; points:number[][]=[]; hud:Label; playing=true; serialAsset=0; headless=window.parent!==window
 query=new URLSearchParams(location.search)
 link:BroadcastChannel|null=null
 liveAssets:any[]=[]
 paired=false
 proof=this.query.has('proof')
 contact=[0,0]; guide:Node; shadow:Node; demo=0
 node2(name:string,parent=this.root){
  const n=new Node(name);n.layer=Layers.Enum.UI_2D;parent.addChild(n);n.addComponent(UITransform);return n
 }
 picture(id:string,w:number,h:number,x=0,y=0){
  const n=this.node2(id),s=n.addComponent(Sprite),sf=new SpriteFrame()
  sf.texture=this.tex[id];s.sizeMode=Sprite.SizeMode.CUSTOM;s.spriteFrame=sf
  n.getComponent(UITransform).setContentSize(w,h);n.setPosition(x,y);return n
 }
 label(x:number,y:number,value:string,size=20){
  const n=this.node2('label'),l=n.addComponent(Label);l.string=value;l.fontSize=size;l.lineHeight=size+4;l.isBold=true
  l.color=new Color(255,255,255,255);l.enableOutline=true;l.outlineColor=new Color(28,47,60,255);l.outlineWidth=2;n.setPosition(x,y);return l
 }
 async start(){
  try{
   profiler.hideStats()
   if(this.proof)view.setDesignResolutionSize(1254,1254,ResolutionPolicy.SHOW_ALL)
   else view.setDesignResolutionSize(960,640,ResolutionPolicy.SHOW_ALL)
   this.data=(await load('manifest',JsonAsset)).json
   await Promise.all(Object.keys(this.data.doc.art).map(async k=>{
    try{this.tex[k]=await load(k+'/texture',Texture2D)}catch(e){console.warn(k,e)}
   }))
   this.tex.guard??=this.tex.rig;this.tex.home??=this.tex.portrait
   if(this.proof){
    const im=await new Promise<ImageAsset>((ok,fail)=>assetManager.loadRemote<ImageAsset>(location.origin+'/assets/courier-approved.png',{ext:'.png'},(err,x)=>err?fail(err):ok(x)))
    const tex=new Texture2D();tex.image=im;this.tex.approved=tex
   }
   if(this.query.has('run')&&this.data.versions[0].skeleton.armature[0].animation.some(a=>a.name==='run'))this.act='run'
   this.draw()
   if(this.proof)this.freeze('idle',0)
   if(this.query.has('showcase'))this.schedule(()=>{
    this.demo=(this.demo+1)%6
    this.play(['idle','move','attack','skill','hurt','death'][this.demo])
   },2)
   window.addEventListener('message',this.receive)
   window.addEventListener('keydown',this.keyboard)
   ;(window as any).forgePreview={stage:this,play:(act:string)=>this.play(act),show:(num:number)=>{this.page=num;this.draw()}}
   if(this.query.has('live')&&typeof BroadcastChannel!=='undefined'){
    this.link=new BroadcastChannel('forge-preview')
    this.link.onmessage=({data})=>{if(data?.channel==='aaf'&&['render','seek','play','stop'].includes(data.kind))this.applyPreview(data)}
    this.link.postMessage({channel:'aaf',kind:'subscribe'})
   }
   this.emit('ready')
  }catch(e){console.error('FORGE_INIT',String(e),e.stack)}
 }
 onDestroy(){this.link?.close();window.removeEventListener('message',this.receive);window.removeEventListener('keydown',this.keyboard)}
 keyboard=(e:KeyboardEvent)=>{if(!this.headless)this.key({keyCode:e.keyCode} as EventKeyboard)}
 key(e:EventKeyboard){
  if(e.keyCode===KeyCode.KEY_B){this.freeze('idle',0);return}
  if(e.keyCode>=KeyCode.DIGIT_1&&e.keyCode<=KeyCode.DIGIT_4){this.page=e.keyCode-KeyCode.DIGIT_1;this.draw()}
  if(e.keyCode===KeyCode.SPACE)this.play('attack')
  if(e.keyCode===KeyCode.KEY_R){this.alt=!this.alt;if(this.act==='run')this.act='move';this.draw()}
  if(e.keyCode===KeyCode.KEY_A&&this.actor){
   const list=this.actor.armature().animation.animationNames
   this.play(list[(list.indexOf(this.act)+1)%list.length])
  }
 }
 freeze(name:string,frame:number){
  if(!this.actor||!this.actor.armature().animation.hasAnimation(name))return
  this.act=name
  this.points=[];this.age=99
  this.actor.timeScale=0
  const arm=this.actor.armature()
  arm.animation.gotoAndStopByFrame(name,frame)
  arm.advanceTime(0)
 }
 compare(original:boolean){
  if(!this.proof)return
  this.guide.active=original;this.actor.node.active=!original
 }
 emit(kind:string,extra={}){
  const msg={channel:'aaf',kind,revision:this.revision,action:this.act,hits:this.hits,page:this.page,...extra}
  if(this.headless)window.parent.postMessage(msg,location.origin)
  if(kind!=='frame')console.info('AAF',JSON.stringify(msg))
 }
 receive=async(e:MessageEvent)=>{
  const m=e.data;if(e.origin!==location.origin||e.source!==window.parent||m?.channel!=='aaf')return
  await this.applyPreview(m)
 }
 async applyPreview(m:any){
  if(m.kind==='hello'){this.emit('ready');return}
  if(m.kind==='seek'){this.freeze(m.action,m.frame);return}
  if(m.kind==='play'){this.play(m.action);if(m.frame&&this.actor?.armature().animation.hasAnimation(m.action))this.actor.armature().animation.gotoAndPlayByFrame(m.action,m.frame);return}
  if(m.kind==='stop'){if(this.actor)this.actor.timeScale=0;return}
  if(m.kind!=='render'||m.seq<=this.serial)return
  this.serial=m.seq
  try{
   if(m.images){
    const fresh={...this.tex}
    await Promise.all(Object.entries(m.images).map(async([key,url]:any)=>{
     if(!/^\/(media|assets)\/[a-z0-9_-]+\.png/i.test(url))throw Error('image')
     const img=await new Promise<ImageAsset>((ok,fail)=>assetManager.loadRemote<ImageAsset>(location.origin+url,{ext:'.png'},(err,x)=>err?fail(err):ok(x)))
     const tex=new Texture2D();tex.image=img;fresh[key]=tex
    }))
    if(this.serial!==m.seq)return
    this.tex=fresh
   }
   const paired=!!m.paired
   if(paired!==this.paired){
    this.paired=paired
    view.setDesignResolutionSize(paired?510:960,640,ResolutionPolicy.SHOW_ALL)
   }
   this.data=m.data;this.page=m.page;this.alt=m.alt;this.act=m.action
   this.revision=m.revision
   this.draw()
   if(!m.playing)this.freeze(m.action,m.frame||0)
   else if(m.frame&&this.actor?.armature().animation.hasAnimation(m.action))this.actor.armature().animation.gotoAndPlayByFrame(m.action,m.frame)
   this.scheduleOnce(()=>{if(m.seq===this.serial)this.emit('shown',{seq:m.seq,art:JSON.stringify(this.data.doc.art)})},0)
  }catch(err){this.emit('error',{message:String(err)})}
 }
 draw(){
  const old=this.root,retired=this.liveAssets
  this.liveAssets=[]
  this.root=this.node2('Stage',this.node)
  this.actor=null;this.fore=null;this.face=null;this.blink=null;this.hud=null;this.trail=null;this.bg=null
  this.points=[];this.age=99
  const d=this.data.doc,v=d.values
  if(this.page===0)this.picture('sheet',960*v.scale/100,640*v.scale/100,v.offset)
  else{
   if(this.proof){
    const matte=this.node2('Matte').addComponent(Graphics)
    matte.fillColor=new Color(235,237,231,255);matte.rect(-640,-640,1280,1280);matte.fill()
    this.guide=this.picture('approved',1254,1254)
    this.guide.active=false
   }else{
    this.bg=this.picture('scene',1190*v.zoom/100,670*v.zoom/100,v.pan)
    const a=Math.min(255,v.day*2.55);this.bg.getComponent(Sprite).color=new Color(a,a,a,255)
   }
   if(this.page===3){
    const db=this.data.versions[+this.alt],tag='preview'+(++this.serialAsset)
    const dar=new dragonBones.DragonBonesAsset(),atlas=new dragonBones.DragonBonesAtlasAsset()
    dar.dragonBonesJson=JSON.stringify({...db.skeleton,name:tag})
    atlas.atlasJson=JSON.stringify({...db.atlas,name:tag})
    atlas.texture=this.tex[this.alt?'guard':'rig']
    if(!this.proof){
     this.shadow=this.node2('Ground')
     const g=this.shadow.addComponent(Graphics)
     for(let i=0;i<8;i++){g.fillColor=new Color(39,30,52,10);g.ellipse(0,0,109-i*10,12-i*.95);g.fill()}
     this.shadow.setPosition(this.paired?-18:-70,-214)
    }
    const n=this.node2('SD');n.setPosition(this.proof?-27:this.paired?-18:-70,this.proof?-603:-215)
    const scale=this.proof?3:.9*v.size/100;n.setScale(scale,scale,1)
    const actor=n.addComponent(dragonBones.ArmatureDisplay)
    actor.dragonAsset=dar;actor.dragonAtlasAsset=atlas;actor.armatureName='Courier'
    this.liveAssets=[dar,atlas];this.actor=actor
    actor.addEventListener(dragonBones.EventObject.FRAME_EVENT,(event:any)=>{
     if(event.name==='hit'){this.hits++;this.age=0;this.emit('hit')}
    },this)
    this.trail=this.node2('FX').addComponent(Graphics)
    this.play(this.act)
   }else if(this.page!==4){
    const w=505*v.portraitScale/100
    this.face=this.picture('portrait',w,w*1.5,v.portraitX)
    this.blink=this.picture('home',w,w*1.5,v.portraitX)
    if(this.page===2){
     const g=this.node2('textbox').addComponent(Graphics)
     g.fillColor=new Color(19,40,50,225);g.roundRect(-440,-278,880,122,16);g.fill()
     this.label(-350,-187,'云港信使',22);this.label(-210,-235,'风向正好，最后一封信也能准时送到。',21)
    }
   }
   if(!this.proof&&this.tex.front&&!d.hidden?.includes('front'))this.fore=this.picture('front',1160,650,0,-8)
  }
  if(!this.proof&&!this.headless&&!this.query.has('clean'))this.hud=this.label(0,295,'',17)
  if(old){old.active=false;old.destroy();this.scheduleOnce(()=>retired.forEach(asset=>asset.destroy()),.12)}
 }
 play(a:string){
  if(!this.actor||!this.actor.armature().animation.hasAnimation(a))return
  this.act=a;this.age=99;this.points=[]
  this.actor.timeScale=this.data.doc.values.speed/100
  this.actor.playAnimation(a,['idle','move','run'].includes(a)?0:1)
  this.emit('play')
 }
 update(dt:number){
  if(!this.root)return
  // The Web Desktop canvas is resized by the host when entering split view.
  // Resize the actual swapchain too, otherwise the camera keeps the old width.
  const canvas=game.canvas,renderer=director.root,win=renderer?.mainWindow
  if(win&&canvas&&canvas.width&&canvas.height&&(win.width!==canvas.width||win.height!==canvas.height))
   renderer.resize(canvas.width,canvas.height)
  if(this.paired&&this.bg){
   const bounds=view.getVisibleSize()
   const scale=Math.max(1,(bounds.height+12)/670,(bounds.width+24)/1190)
   this.bg.setScale(scale,scale,1)
  }
  const v=this.data.doc.values
  this.t+=dt
  if(this.hud)this.hud.string='1–4  '+names[this.page]+'     A  '+this.act+'     R  换人     B  原姿势     空格  攻击     命中 '+this.hits
  if(this.bg)this.bg.setPosition(v.pan+Math.sin(this.t*.35)*v.parallax,0)
  if(this.fore)this.fore.setPosition(-Math.sin(this.t*.35)*v.parallax*2,-8)
  if(this.face){
   const breathe=this.page===1?Math.sin(this.t*2)*v.breath:0
   this.face.setPosition(v.portraitX,-45+breathe)
   this.face.angle=this.page===1?Math.sin(this.t*1.7)*v.sway*.18:0
   this.blink.setPosition(this.face.position);this.blink.angle=this.face.angle
   this.blink.active=this.page===1?this.t%v.blink<.17:!!this.data.doc.expression
   this.face.active=!this.blink.active
  }
  if(this.trail&&this.actor){
   const g=this.trail;g.clear();this.age+=dt
   const bone=this.actor.armature()?.getSlot('sword')?.parent
   if(!bone)return
   const m=bone.globalTransformMatrix,s=this.actor.node.scale.x
   const courier=!this.alt&&this.data.versions[0].atlas.width>1254
   const u=courier?103:0,vv=courier?-81:-130
   // Cocos flips the Y axis in its DragonBones matrix already.
   const x=this.actor.node.position.x+(m.tx+m.a*u+m.c*vv)*s,y=-215+(m.ty+m.b*u+m.d*vv)*s
   const root=this.actor.armature()?.getBone(this.alt?'Origin':'root')
   if(root&&this.shadow)this.shadow.setPosition(this.actor.node.position.x+root.globalTransformMatrix.tx*s,-214)
   if(this.age<=dt)this.contact=[x,y]
   const time=this.actor.armature().animation.lastAnimationState?.currentTime||0
   if(this.actor.timeScale&&['attack','skill'].includes(this.act)&&time>.15&&time<.65)this.points.push([x,y,this.t])
   this.points=this.points.filter(q=>this.t-q[2]<.17)
   for(let j=1;j<this.points.length;j++){
    const a=this.points[j-1],b=this.points[j];g.lineWidth=v.trail*j/this.points.length;g.strokeColor=new Color(255,230,122,235)
    g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke()
   }
   const f=this.age*1000/v.time
   if(f<1){
    for(let i=0;i<v.count;i++){const r=v.reach*(.4+.6*(i%7)/6)*Math.sqrt(f),ang=i*2.4
     g.fillColor=new Color(255,228-i%3*27,88,(1-f)*255)
     g.circle(this.contact[0]+Math.cos(ang)*r,this.contact[1]+Math.sin(ang)*r-f*f*25,2+4*(1-f));g.fill()}
   }
  }
 }
}
