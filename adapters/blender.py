"""Render an editable stylized wing post box over a transparent 16:9 foreground."""
import bpy, json, sys, math
from pathlib import Path
from mathutils import Vector
root=Path(sys.argv[-1]).resolve().parent
cfg=json.loads((root/'request.json').read_text(encoding='utf-8-sig'))
width=max(.80,min(1.45,float(cfg.get('width',110))/100))
bevel=max(.01,min(.12,float(cfg.get('bevel',6))/100))
angle=max(-50,min(50,float(cfg.get('angle',-20))))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=5
scene.cycles.use_denoising=True
scene.render.film_transparent=True
scene.render.resolution_x=1280
scene.render.resolution_y=720
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGBA'
scene.render.filepath=str(root/'prop.png')
scene.world=bpy.data.worlds.new('Sky')
scene.world.color=(.55,.64,.83)
bpy.ops.object.empty_add(type='PLAIN_AXES')
pivot=bpy.context.object
pivot.name='Wing post box'
pivot['width']=width
pivot['rounding']=bevel
pivot.rotation_euler.z=math.radians(angle)
def mat(name,rgb):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*rgb,1)
    m.use_nodes=True
    shader=m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=(*rgb,1)
    shader.inputs['Roughness'].default_value=.42
    if name=='Brass':
        shader.inputs['Metallic'].default_value=.5
    return m
teal=mat('Enamel',(.035,.24,.27))
gold=mat('Brass',(.95,.51,.105))
ink=mat('Ink',(.022,.044,.061))
ivory=mat('Paper',(.97,.86,.57))
def box(name,xyz,dim,material,rot=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=xyz)
    o=bpy.context.object
    o.name=name
    o.dimensions=dim
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.parent=pivot
    o.rotation_euler.y=math.radians(rot)
    o.data.materials.append(material)
    m=o.modifiers.new('Edge softness','BEVEL')
    m.width=min(bevel,min(dim)*.42)
    m.segments=4
    return o
box('Base',(0,0,.13),(.79,.66,.26),ink)
box('Foot trim',(0,0,.28),(.57,.51,.12),gold)
box('Stem',(0,0,.88),(.28,.3,1.25),teal)
box('Body',(0,0,2),(width,.7,1.18),teal)
for h in [1.46,2.54]:
    box('Trim',(0,0,h),(width+.12,.76,.11),gold)
box('Crown',(0,0,2.67),(width+.22,.85,.22),teal)
box('Slot',(0,-.36,2.25),(width*.69,.09,.115),ink)
box('Letter',(0,-.39,1.87),(.54,.07,.33),ivory)
for sign in [-1,1]:
    box('Envelope fold',(.124*sign,-.43,1.95),(.31,.022,.027),gold,-32*sign)
    for i in range(3):
        box('Feather',(sign*(width/2+.11-i*.043),-.12,2.12-i*.14),(.49-.09*i,.17,.145),gold,-24*sign)
pivot.location=(-4.6,0,-.25)
def aim(o,at):
    o.rotation_euler=(Vector(at)-o.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.light_add(type='AREA',location=(-7,-4,7))
light=bpy.context.object
light.data.energy=650
light.data.shape='DISK'
light.data.size=5
aim(light,(-4.6,0,1))
bpy.ops.object.camera_add(location=(0,-18,6))
cam=bpy.context.object
cam.data.type='ORTHO'
cam.data.ortho_scale=12
aim(cam,(0,0,3))
scene.camera=cam
bpy.ops.wm.save_as_mainfile(filepath=str(root/'prop.blend'))
bpy.ops.render.render(write_still=True)
