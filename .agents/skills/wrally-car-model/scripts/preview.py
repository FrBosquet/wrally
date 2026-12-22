"""Contact sheet of the exported model, with the same framing as the renders. blender -b -P preview.py -- <car dir> <view letters> [grey]"""
import math, sys
from pathlib import Path
import bpy
from mathutils import Vector
A = sys.argv[sys.argv.index('--')+1:]
root, grey = Path(A[0]), 'grey' in A
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(root/'models/model.glb'))
sc = bpy.context.scene
sc.render.engine = 'BLENDER_EEVEE'
sc.eevee.taa_render_samples = 16
sc.view_settings.view_transform = 'Standard'
sc.world = bpy.data.worlds.new('w')
sc.world.use_nodes = True
sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.95, .8, .82, 1)
sc.world.node_tree.nodes['Background'].inputs[1].default_value = .9
for d, e in (((-2, 3, 5), 2.4), ((4, -2, 3), 1.2)):
    s = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    s.data.energy, s.data.angle = e, .3
    s.rotation_euler = Vector(d).to_track_quat('Z', 'Y').to_euler()
    sc.collection.objects.link(s)
if grey:
    m = bpy.data.materials.new('grey')
    m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.35, .35, .37, 1)
    m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .28
    for o in sc.objects:
        if o.type == 'MESH':
            for k, s in enumerate(o.material_slots):
                if s.material.name in ('side', 'front', 'rear', 'top', 'paint', 'glass'):
                    s.material = m
for i in bpy.data.images:
    for m in bpy.data.materials:
        if m.use_nodes:
            for n in m.node_tree.nodes:
                if n.type == 'TEX_IMAGE':
                    n.interpolation = 'Closest'
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
sc.collection.objects.link(cam)
sc.camera = cam
sc.render.resolution_x, sc.render.resolution_y = 900, 480
VIEWS = {'f': ((-4.2, 5.6, 1.45), 45), 'r': ((-4.4, -5.6, 1.6), 45), 's': ((-9, 0, .75), 60), 'h': ((-3.4, 5, 3.4), 45), 'n': ((0, 9, .9), 60), 't': ((0, -9, .9), 60),
         'o': ((-4.6, 4.6, 2.2), 42), 'l': ((-1.9, 4.2, 1.15), 85)}
for k, (p, lens) in VIEWS.items():
    if k not in A[1]:
        continue
    cam.location, cam.data.lens = p, lens
    if k == 'o':                    # doors open, to see that glass and panel travel with them
        for o in sc.objects:
            if o.name[:5] == 'Door_' and o.name[-1] in 'LR' and len(o.name) == 7:
                o.rotation_mode = 'XYZ'
                o.rotation_euler.z += math.radians(55 if o.name[-1] == 'R' else -55)
    cam.rotation_euler = (Vector((-.65, 1.9, .72) if k == 'l' else (0, 0, .68))-Vector(p)).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = str(root/f'models/.p_{k}.png')
    bpy.ops.render.render(write_still=True)
