import {Color,DepthTexture,MeshBasicMaterial,NearestFilter,ShaderMaterial,Vector2,WebGLRenderTarget,WebGLRenderer,OrthographicCamera,Scene} from 'three'
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js'

// Draw the visible edges of the actual skinned Blender meshes. The first
// pass stores part, paper tone and guide coverage. Depth separates limbs
// that share a material. Construction lines stay on the visible surface.
function surface(name:string,mat:string){
 const far=/R($|_)/.test(name)
 let group=1,tone=far?.925:.998,guide=0
 if(/^Head/.test(name))group=2
 if(/^Ear/.test(name))group=3
 if(/^neck/.test(name))group=4
 if(/^(arm|fore)/.test(name))group=far?6:5
 if(/^(Palm|Thumb)/.test(name))group=far?8:7
 if(/^(leg|shin|Knee|Patella)/.test(name))group=far?10:9
 if(/^(Foot|Sole|Ankle)/.test(name))group=far?12:11
 if(/^Sole/.test(name))tone=far?.65:.79
 if(mat==='Centre lines'){
  guide=1
  group=/^(Eye|Midline)/.test(name)?2:/^Ear/.test(name)?3:1
 }
 return new MeshBasicMaterial({color:new Color(group/16,tone,guide)})
}
export function constructionLines(renderer:WebGLRenderer,model:any){
 const target=new WebGLRenderTarget(1,1,{depthTexture:new DepthTexture(1,1),minFilter:NearestFilter,magFilter:NearestFilter})
 const parts:any[]=[]
 model.traverse((obj:any)=>{
  if(obj.isSkinnedMesh)parts.push({obj,paint:obj.material,ink:surface(obj.name,obj.material.name)})
 })
 const uniforms={parts:{value:target.texture},depthMap:{value:target.depthTexture},px:{value:new Vector2()},over:{value:false}}
 const pass=new ShaderMaterial({
  uniforms,depthTest:false,depthWrite:false,
  vertexShader:`varying vec2 uv0;
   void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`varying vec2 uv0;
   uniform sampler2D parts,depthMap;
   uniform vec2 px;
   uniform bool over;
   vec4 samplePart(vec2 q){
    return vec4(texture2D(parts,q).rgb,texture2D(depthMap,q).r);
   }
   float edge(vec4 a,vec4 c,vec4 b){
    // Orthographic depth is linear. Reject first-order changes on sloped surfaces.
    float depth=smoothstep(.00075,.0024,abs(a.a+b.a-2.*c.a));
    float join=step(.025,max(abs(a.r-c.r),abs(b.r-c.r)));
    float sole=step(.09,max(abs(a.g-c.g),abs(b.g-c.g)));
    return max(depth,max(join*.88,sole*.72));
   }
   vec4 draw(vec2 q){
    vec4 c=samplePart(q);
    vec2 u=vec2(px.x,0.)*.89,v=vec2(0.,px.y)*.89;
    float line=max(edge(samplePart(q-u),c,samplePart(q+u)),edge(samplePart(q-v),c,samplePart(q+v)));
    bool empty=c.a>.99;
    vec3 paper=empty?vec3(.992,.992,.986):vec3(c.g);
    float ink=max(line,c.b*.81);
    float alpha=empty&&over?ink:1.;
    return vec4(mix(paper,vec3(.15,.17,.19),ink)*alpha,alpha);
   }
   void main(){
    vec2 d=px*.25;
    gl_FragColor=.25*(draw(uv0-d)+draw(uv0+d)+draw(uv0+vec2(d.x,-d.y))+draw(uv0+vec2(-d.x,d.y)));
   }`
 })
 const screen=new FullScreenQuad(pass)
 return {
  render(scene:Scene,cam:OrthographicCamera,over:boolean){
   const {clientWidth:w,clientHeight:h}=renderer.domElement
   if(!w||!h)return
   target.setSize(2*w,2*h)
   uniforms.px.value.set(1/w,1/h);uniforms.over.value=over
   const background=scene.background
   scene.background=null
   for(const p of parts)p.obj.material=p.ink
   try{
    renderer.setRenderTarget(target)
    renderer.render(scene,cam)
   }finally{
    renderer.setRenderTarget(null)
    scene.background=background
    for(const p of parts)p.obj.material=p.paint
   }
   screen.render(renderer)
  },
  dispose(){
   for(const p of parts)p.ink.dispose()
   target.dispose();screen.dispose();pass.dispose()
  }
 }
}
