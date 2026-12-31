"""Build the courier's volumetric posing model, and bake its joint projections for DragonBones."""
import bpy, json, math, sys
from mathutils import Vector as V, Matrix
from pathlib import Path
from math import cos,sin,pi,radians,degrees,atan2,sqrt
base=Path(__file__).resolve().parents[1]
out=base/'assets/courier-v1/form'
out.mkdir(parents=True,exist_ok=True)
motion=json.loads((base/'scripts/courier-timing.json').read_text())
# Work in design pixels. Vector components are screen x, screen y down,
# and depth away from the viewer. Orthographic reference camera.
def spin(p,r):
    a=radians(r)
    x,y,z=p
    return V((x*cos(a)+y*sin(a),y*cos(a)-x*sin(a),z))
def world(p):
    return V(((p.x-600)/200,p.z/200,(1230-p.y)/200))
def projected(p):
    return [round(p.x*200+600,4),round(1230-p.z*200,4),round(p.y*200,4)]
def ik(h,target,pole,a,b):
    d=target-h
    span=max(abs(a-b)+.2,min(a+b-.2,d.length))
    axis=d.normalized()
    end=h+axis*span
    k=(a*a-b*b+span*span)/(2*span)
    ortho=(pole-axis*pole.dot(axis)).normalized()
    return h+axis*k+ortho*sqrt(max(0,a*a-k*k)),end

# Each leg is solved in one sagittal plane. The ankle is derived from
# thigh swing and signed knee flexion, never from an independent XYZ path.
# The toe has a bounded pitch in that same plane. Angles are in degrees.
rest_yaw=math.asin(.875)
def initial(side):
    s=-1 if side=='L' else 1
    x,y=((314,1042) if side=='L' else (731,1098))
    u=(x-563-s*92*cos(.82))/sin(rest_yaw)
    v=y-914+s*8
    bend=math.acos((u*u+v*v-154**2-137**2)/(2*154*137))
    thigh=atan2(u,v)+atan2(137*sin(bend),154+137*cos(bend))
    return (degrees(thigh),degrees(bend),52 if side=='L' else 64)
# One leg through take-off, heel recovery, forward swing, contact and stance.
stride=[initial('L'),(-18,92,54),(12,108,58),(46,98,61),
        initial('R'),(45,70,72),(30,59,78),(-6,46,67)]
leg_keys={k:[] for k in motion}
def leg_angles(act,i,side,v,roll,turn):
    swing,flex,pitch=initial(side)
    near=side=='L'
    if act=='move':
        swing,flex,pitch=stride[(i+(0 if near else 4))%8]
    elif act=='idle':
        swing+=v('body')*(1.3 if near else .2)
        flex+=v('body')*(2 if near else .15)
    elif act=='death':
        q=min(1,v('root')/67)
        swing+=( (19 if near else 38)-swing)*q
        flex+=((51 if near else 63)-flex)*q
        pitch+=5*q
    else:
        swing+=v('body')*(.8 if near else -.46)
        flex+=v('body')*(1 if near else .5)
        if act=='skill':
            lift=v('lift')/53
            swing+=lift*(16 if near else 4)
            flex+=lift*(58 if near else 24)
            pitch-=lift*6
    return [swing,max(3,min(115,flex)),max(42,min(82,pitch)),degrees(rest_yaw+turn*.65),roll+v('root')]
def leg_axis(angles):
    a=radians(angles[3])
    return spin(V((cos(a),0,sin(a))),angles[4])
def direction(p,yaw,roll):
    a=radians(p)
    return spin(V((sin(a)*sin(radians(yaw)),cos(a),-sin(a)*cos(radians(yaw)))),roll)
def chain(h,angles,roll):
    swing,flex,pitch,yaw,_=angles
    knee=h+direction(swing,yaw,roll)*154
    ankle=knee+direction(swing-flex,yaw,roll)*137
    toe=ankle+direction(swing-flex+pitch,yaw,roll)*133
    return knee,ankle,toe
pelvisRoll={'move':[0,3,5,4,1,-3,-5,-3,0],'attack':[0,2,4,3,-5,-6,-4,-1,0],'death':[0,1,5,6,6,4,3,3]}
def make(act,i):
    a=motion[act]
    def v(k):return a[k][i] if k in a else 0
    roll=pelvisRoll[act][i] if act in pelvisRoll else v('body')*.32
    if act=='death':roll*=.42
    turn=0 if act!='move' else sin(i*pi/4)*.13
    H=V((563,914,0))
    W=H+spin(V((14,-86,-5)),roll)
    T=W+spin(V((16,-122,-14)),v('body'))
    N=T+spin(V((13,-69,-7)),v('body'))
    root=V((600,1230,0))
    bones={}
    def bone(n,h,t,p):bones[n]=(h,t,p)
    bone('root',root,root+V((0,-90,0)),None)
    bone('pelvis',H,W,'root')
    bone('body',W,T,'pelvis')
    bone('neck',T,N,'body')
    bone('head',N,N+spin(V((-27,-454,-6)),v('body')+v('head')),'neck')
    angles={}
    for j,side in enumerate('LR'):
        s=-1 if j==0 else 1
        hip=H+spin(V((s*92*cos(.82+turn),-s*8,s*92*sin(.82+turn))),roll)
        angles[side]=leg_angles(act,i,side,v,roll,turn)
        knee,ankle,toe=chain(hip,angles[side],roll)
        bone('leg'+side,hip,knee,'pelvis')
        bone('shin'+side,knee,ankle,'leg'+side)
        bone('boot'+side,ankle,toe,'shin'+side)
        sh=T+spin(V((s*134,8-6*s,s*99)),v('body'))
        aim=V((438,846,-227) if not j else (927,761,-28))
        d=aim-(V((593,706,-19))+V((s*134,8-6*s,s*99)))
        wrist=sh+spin(d,v('body')+v('arm'+side))
        elbow,hand=ik(sh,wrist,V((-.96,.03,.25) if not j else (.06,.88,.48)),139,126)
        bone('arm'+side,sh,elbow,'body')
        bone('fore'+side,elbow,hand,'arm'+side)
        bone('hand'+side,hand,hand+spin(V((35,16,-20)),v('body')+v('arm'+side)),'fore'+side)
    # Rotate about the pelvic centre for collapse. Ground resolution is shared
    # with the 2D renderer through the exported root track.
    if len(leg_keys[act])==i:leg_keys[act].append(angles)
    rot=v('root')
    def transform(p):return root+spin(p-root,rot)
    extremes=[]
    for s,pts in [('L',[(154,1099),(156,1116),(166,1132),(188,992),(198,978),(188,1141),(230,1116),(320,1104)]),('R',[(677,1215),(714,1230),(790,1229),(889,1203)])]:
        foot,tip,_=bones['boot'+s]
        x,y=(314,1042) if s=='L' else (731,1098)
        swing,bend,pitch=initial(s)
        original=direction(swing-bend+pitch,degrees(rest_yaw),0)
        vec=tip-foot
        delta=degrees(atan2(original.y,original.x)-atan2(vec.y,vec.x))
        extremes += [transform(foot+spin(V((u-x,w-y,0)),delta)).y for u,w in pts]
    if act=='death':
        C=transform((N+bones['head'][1])*.5)
        extremes.extend([C.y+305,transform(H).y+172])
        # The hair extends past the round skull and touches down first.
        for x,y in [(126,481),(150,518),(202,550),(258,598),(280,356),(406,177)]:
            p=N+spin(V((x-606,y-637,0)),v('body')+v('head'))
            extremes.append(transform(p).y)
    dy=1230-max(extremes)-v('lift')*3
    move=V((v('rootX')*3,dy,0))
    return {name:(world(transform(h)+move),world(transform(t)+move),p) for name,(h,t,p) in bones.items()}

bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.fps=30
rest=make('idle',0)
arm=bpy.data.armatures.new('Courier · Anatomy')
rig=bpy.data.objects.new('Courier | 3D articulation',arm)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig
rig.select_set(True)
rig.show_in_front=True;arm.display_type='OCTAHEDRAL'
bpy.ops.object.mode_set(mode='EDIT')
for name,(h,t,par) in rest.items():
    b=arm.edit_bones.new(name);b.head=h;b.tail=t
    if name.startswith(('leg','shin','boot')):
        axis=leg_axis(leg_keys['idle'][0][name[-1]])
        b.align_roll(V((axis.x,axis.z,-axis.y)))
    if par:
        b.parent=arm.edit_bones[par]
        b.use_connect=(b.parent.tail-b.head).length<.00001
bpy.ops.object.mode_set(mode='OBJECT')
data={}
for pb in rig.pose.bones:
    if pb.name.startswith(('shin','boot')):
        pb.rotation_mode='XYZ'
        pb.lock_rotation=(True,True,False)
        pb.lock_location=(True,True,True)
        c=pb.constraints.new('LIMIT_ROTATION')
        c.owner_space='LOCAL'
        c.use_limit_x=c.use_limit_y=c.use_limit_z=True
        _,flex,pitch=initial(pb.name[-1])
        lo,hi=(3-flex,115-flex) if pb.name.startswith('shin') else (pitch-82,pitch-42)
        c.min_z=radians(lo);c.max_z=radians(hi)
for act,a in motion.items():
    rig.animation_data_create()
    action=bpy.data.actions.new('Courier.'+act);action.use_fake_user=True
    rig.animation_data.action=action
    keys=[]
    for i,time in enumerate(a['t']):
        scene.frame_set(time)
        points=make(act,i)
        frame={}
        for n,(h,t,parent) in points.items():
            pb=rig.pose.bones[n]
            h0,t0,_=rest[n]
            q=(t0-h0).rotation_difference(t-h)
            if n.startswith(('leg','shin','boot')):
                normal=leg_axis(leg_keys[act][i][n[-1]])
                z=V((normal.x,normal.z,-normal.y)).normalized()
                y=(t-h).normalized()
                orient=Matrix((y.cross(z),y,z)).transposed()
                q=(orient@pb.bone.matrix_local.to_3x3().inverted()).to_quaternion()
            dest=Matrix.Translation(h)@q.to_matrix().to_4x4()@Matrix.Translation(-h0)@pb.bone.matrix_local
            pb.matrix=dest
            bpy.context.view_layer.update()
            pb.keyframe_insert('rotation_quaternion' if pb.rotation_mode=='QUATERNION' else 'rotation_euler',frame=time)
            pb.keyframe_insert('location',frame=time)
            if (pb.head-h).length>.001 or (pb.tail-t).length>.001:raise ValueError((act,n,time,h,pb.head))
            frame[n]=[projected(pb.head),projected(pb.tail),parent]
        keys.append(frame)
    data[act]=keys
(base/'packages/leg-angles.json').write_text(json.dumps(leg_keys,separators=(',',':')))
(base/'packages/figure.json').write_text(json.dumps(data,separators=(',',':')))
rig.animation_data.action=bpy.data.actions['Courier.move']
scene.frame_set(0)
scene.frame_start=0;scene.frame_end=24

def material(n,c):
    m=bpy.data.materials.new(n);m.diffuse_color=(*c,1)
    m.use_nodes=True
    m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(*c,1)
    return m
ivory=material('Porcelain',(.83,.80,.69))
mint=material('Pelvic volume',(.095,.45,.41))
gold=material('Articulation',(.92,.49,.16))
slate=material('Centre lines',(.04,.109,.13))
far=material('Far limbs',(.28,.46,.52))
near=material('Near limbs',(.59,.82,.78))
def bind(obj,name,bone,mat):
    obj.name=name;obj.data.materials.append(mat)
    if bone:obj.vertex_groups.new(name=bone).add(list(range(len(obj.data.vertices))),1,'REPLACE')
    mod=obj.modifiers.new('Anatomical armature','ARMATURE');mod.object=rig;mod.use_deform_preserve_volume=True
    for f in obj.data.polygons:f.use_smooth=True
    return obj
def ell(n,p,s,m,b,axis=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=32,location=p)
    o=bpy.context.object;o.scale=s
    if axis is not None:o.rotation_euler=axis.to_track_quat('Z','Y').to_euler()
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    return bind(o,n,b,m)
def segment(n,r1,r2,mat):
    h,t,_=rest[n];a=t-h
    bpy.ops.mesh.primitive_cone_add(vertices=48,radius1=r1,radius2=r2,depth=a.length,location=(h+t)/2)
    o=bpy.context.object;o.rotation_euler=a.to_track_quat('Z','Y').to_euler()
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    bevel=o.modifiers.new('Radius','BEVEL');bevel.width=.085;bevel.segments=5
    bind(o,n,n,mat)
def guide(n,pts,b,w=.012):
    curve=bpy.data.curves.new(n,'CURVE');curve.dimensions='3D'
    curve.bevel_depth=w;curve.bevel_resolution=2
    poly=curve.splines.new('POLY');poly.points.add(len(pts)-1)
    for q,p in zip(poly.points,pts):q.co=(*p,1)
    obj=bpy.data.objects.new(n,curve);scene.collection.objects.link(obj)
    bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj
    bpy.ops.object.convert(target='MESH')
    return bind(bpy.context.object,n,b,slate)
# A single continuously skinned trunk. Cross-sections are expressed in
# character coordinates. Waist vertices blend chest and pelvis weights.
levels=[(990,50,53,0),(975,113,93,0),(937,145,112,0),(900,148,110,.03),(852,119,96,.27),(826,114,92,.5),(790,124,95,.8),(739,159,109,1),(704,169,115,1),(669,112,89,1),(651,42,48,1)]
verts=[];faces=[];weights=[]
def ring(y,rx,ry):
    p=V((563+(914-y)*.14,y,(y-914)*.09))
    return [world(p+V((.69,.0,.724))*rx*cos(i*pi/32)+V((.724,0,-.69))*ry*sin(i*pi/32)) for i in range(64)]
for j,(y,rx,ry,f) in enumerate(levels):
    verts.extend(ring(y,rx,ry));weights.extend([f]*64)
    if j:
        for i in range(64):
            v=(j-1)*64
            faces.append([v+i,v+i+64,v+(i+1)%64+64,v+(i+1)%64])
faces+=[list(range(64)),list(range(len(verts)-1,len(verts)-65,-1))]
mesh=bpy.data.meshes.new('Trunk rings');mesh.from_pydata(verts,[],faces)
o=bpy.data.objects.new('Chest • waist • pelvis',mesh);scene.collection.objects.link(o)
bind(o,o.name,None,ivory)
mesh.materials.append(mint)
for f in mesh.polygons:
    if f.index<4*64:f.material_index=1
for k in ['body','pelvis']:
    g=o.vertex_groups.new(name=k)
    for i,r in enumerate(weights):g.add([i],r if k=='body' else 1-r,'REPLACE')
sub=o.modifiers.new('Continuous waist','SUBSURF');sub.levels=2;sub.render_levels=2
def trunk_guide(pts):
    o=guide('Section',pts,None,.013)
    for k in ['body','pelvis']:
        g=o.vertex_groups.new(name=k)
        for i,vert in enumerate(o.data.vertices):
            y=1230-200*vert.co.z
            a,b=next(((a,b) for a,b in zip(levels,levels[1:]) if a[0]>=y>=b[0]),(levels[0],levels[-1]))
            w=max(0,min(1,a[3]+(b[3]-a[3])*(a[0]-y)/(a[0]-b[0])))
            g.add([i],w if k=='body' else 1-w,'REPLACE')
for y,rx,ry,_ in [levels[3],levels[5],levels[8]]:
    pts=ring(y,rx,ry);trunk_guide(pts+[pts[0]])
# Curved sternum/pelvis centre line reveals torso orientation at a glance.
pts=[ring(y,rx,ry)[16] for y,rx,ry,w in levels[1:]]
for _ in range(3):
    pts=[pts[0]]+[a.lerp(b,p) for a,b in zip(pts,pts[1:]) for p in (.25,.75)]+[pts[-1]]
trunk_guide(pts)
segment('neck',.216,.23,ivory)
rubber=material('Foot sole',(.055,.135,.155))
def volume(name,bone,mat,sections):
    # Each section has a centre and two oriented radii. Their cross product
    # points towards the following section, including on the far leg.
    verts=[];faces=[];count=32
    for j,(c,u,v) in enumerate(sections):
        verts.extend(c+u*cos(i*pi/16)+v*sin(i*pi/16) for i in range(count))
        if j:
            for i in range(count):
                a=(j-1)*count+i;b=(j-1)*count+(i+1)%count
                faces.append([a,b,b+count,a+count])
    faces.extend([list(reversed(range(count))),list(range(len(verts)-count,len(verts)))])
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    o=bpy.data.objects.new(name,mesh);scene.collection.objects.link(o)
    bind(o,name,bone,mat)
    sub=o.modifiers.new('Rounded sections','SUBSURF');sub.levels=2;sub.render_levels=2

# Build the construction head in character coordinates, with a cranial dome,
# cheek mass, a tapered chin and a pair of ears defining the eye-line plane.
h,t,_=rest['head'];c=h.lerp(t,.58)
across=V((cos(.82),sin(.82),0));forward=V((sin(.82),-cos(.82),0));up=V((0,0,1))
skull=[(-1.37,.42,.14,.18),(-1.33,.42,.39,.55),(-1.17,.32,.76,.98),
       (-.93,.18,1.09,1.225),(-.6,.07,1.28,1.37),(-.32,.03,1.37,1.43),
       (.08,0,1.415,1.474),(.56,-.035,1.33,1.41),(.96,-.035,1.11,1.17),
       (1.245,-.055,.73,.77),(1.38,-.06,.31,.33),(1.4,-.06,.08,.08)]
volume('Head mass','head',ivory,[(c+up*z+forward*shift,forward*d,across*w) for z,shift,d,w in skull])
def head_point(row,a):
    z,shift,d,w=row
    return c+up*z+forward*(shift+d*cos(a))+across*(w*sin(a))
def smooth_line(name,points):
    pts=points[:]
    for _ in range(3):
        pts=[pts[0]]+[a.lerp(b,p) for a,b in zip(pts,pts[1:]) for p in (.25,.75)]+[pts[-1]]
    guide(name,pts,'head',.014)
smooth_line('Midline',[head_point(r,0) for r in skull])
guide('Eye line',[head_point(skull[5],a*pi/90)+up*(.05*cos(a*pi/90)) for a in range(-43,44)],'head',.014)
for s in [-1,1]:
    pos=c+across*(1.356*s)-up*.424+forward*.04
    ell('Ear',pos,(.207,.148,.242),ivory,'head')
    guide('Ear fold',[pos+across*(s*(.074+.062*cos(i*pi/24)))+forward*.153+up*(.075*sin(i*pi/24)) for i in range(-4,29)],'head',.012)

def lower_limb(k,mat):
    axis=leg_axis(leg_keys['idle'][0][k])
    lateral=V((axis.x,axis.z,-axis.y))
    def limb(bone,profile):
        h,t,_=rest[bone]
        front=(t-h).cross(lateral).normalized()
        volume(bone,bone,mat,[(h.lerp(t,r)+front*offset,lateral*w,front*d)
                              for r,offset,w,d in profile])
    # Thigh tapers towards the patella. The calf belly is high and posterior,
    # leaving the anterior tibial edge relatively straight to the ankle.
    limb('leg'+k,[(-.34,0,.09,.10),(-.22,0,.31,.31),(.07,0,.35,.35),
          (.39,.009,.33,.34),(.79,.014,.26,.27),(1,0,.224,.22),(1.17,0,.12,.12)])
    limb('shin'+k,[(-.17,0,.11,.105),(.01,0,.21,.21),(.26,-.045,.233,.24),
          (.45,-.056,.224,.23),(.72,-.027,.17,.17),(.96,0,.146,.15),(1.12,0,.13,.13)])
    h,t,_=rest['shin'+k]
    # The kneecap sits on the anterior bisector, rather than rotating as
    # part of the shin. Blend it between the thigh and the tibia at the hinge.
    front=((t-h).normalized()+(h-rest['leg'+k][0]).normalized()).cross(lateral).normalized()
    ell('Knee '+k,h,(.222,)*3,mat,'shin'+k)
    cap=ell('Patella '+k,h+front*.153,(.155,.155,.117),gold,None,front)
    for b in ('leg'+k,'shin'+k):
        cap.vertex_groups.new(name=b).add(list(range(len(cap.data.vertices))),.5,'REPLACE')
    h,t,_=rest['boot'+k]
    toe=(t-h).normalized()
    # The foot bone runs diagonally from the ankle to the ball of the foot.
    # Model a heel behind it, a raised instep and a flat sole below it.
    along=toe*cos(pi/6)+toe.cross(lateral)*sin(pi/6)
    up=along.cross(lateral)
    def shoe(name,m,rows):
        volume(name+' '+k,'boot'+k,m,[(h+up*y+along*((a+b)/2),along*((b-a)/2),lateral*w)
                                      for y,a,b,w in rows])
    shoe('Sole',rubber,[(-.36,-.18,.67,.208),(-.355,-.235,.722,.246),
                        (-.315,-.25,.746,.253),(-.272,-.243,.738,.25),(-.26,-.21,.703,.23)])
    shoe('Foot',mat,[(-.31,-.23,.694,.23),(-.27,-.242,.729,.248),(-.16,-.232,.714,.26),
                     (-.103,-.21,.617,.247),(-.072,-.20,.31,.209),(.047,-.166,.17,.164),(.121,-.124,.13,.12)])
    ell('Ankle '+k,h,(.169,)*3,mat,'boot'+k)
for k,mat in [('R',far),('L',near)]:
    lower_limb(k,mat)
    for name,r1,r2 in [('arm',.26,.23),('fore',.22,.207)]:
        n=name+k;segment(n,r1,r2,mat)
        r=r1*.99
        ell(n+' socket',rest[n][0],(r,r,r),gold if name in ['shin','fore'] else mat,n)
    wrist,knuckles,_=rest['hand'+k]
    palm=(knuckles-wrist).normalized()
    ell('Palm '+k,wrist+palm*.114,(.222,.223,.291),mat,'hand'+k,palm)
    ell('Thumb '+k,wrist+palm*.142+up*.193-across*.087,(.111,.118,.15),mat,'hand'+k,palm)
scene.render.engine='CYCLES'
scene.cycles.samples=5
scene.cycles.use_denoising=True
scene.render.resolution_x=700;scene.render.resolution_y=800;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.world=bpy.data.worlds.new('Paper');scene.world.color=(.76,.8,.79)
scene.view_settings.view_transform='Standard'
for loc,power in [((-4,-5,9),400),((4,1,7),240)]:
    bpy.ops.object.light_add(type='AREA',location=loc)
    l=bpy.context.object;l.data.energy=power;l.data.size=6
    l.rotation_euler=(V((0,0,3))-l.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(0,-16,3.07))
cam=scene.camera=bpy.context.object;cam.data.type='ORTHO';cam.data.ortho_scale=6.65;cam.rotation_euler=(pi/2,0,0)
bpy.ops.object.select_all(action='DESELECT');rig.select_set(True);bpy.context.view_layer.objects.active=rig
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Courier-Body.blend'))
for act,t,angle in [('move',0,0),('move',0,-.8),('move',6,0),('move',12,0),('attack',12,0)]:
    rig.animation_data.action=bpy.data.actions['Courier.'+act];scene.frame_set(t)
    cam.location=(16*sin(angle),-16*cos(angle),3.07)
    cam.rotation_euler=(V((0,0,3.07))-cam.location).to_track_quat('-Z','Y').to_euler()
    scene.render.filepath=str(out/(act+str(t)+('-turn' if angle else '')+'.png'))
    bpy.ops.render.render(write_still=True)

# A portable copy of this same armature for the workbench orbit inspector.
scene.frame_start=0;scene.frame_end=60;scene.frame_set(0)
rig.animation_data.action=bpy.data.actions['Courier.move']
bpy.ops.export_scene.gltf(filepath=str(out/'Courier-Body.glb'),export_format='GLB',
    export_animations=True,export_animation_mode='ACTIONS',export_force_sampling=True,
    export_frame_range=False,export_apply=True,export_extras=True,export_cameras=False,export_lights=False)
