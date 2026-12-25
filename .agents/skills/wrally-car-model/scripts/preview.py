"""Contact sheet of the exported model, with the same framing as the renders. blender -b -P preview.py -- <car dir> <view letters> [grey] [kit=<name>]"""
import json, math, sys
from pathlib import Path
import bpy
from mathutils import Quaternion, Vector
A = sys.argv[sys.argv.index('--')+1:]
root, grey = Path(A[0]), 'grey' in A
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(root/'models/model.glb'))
sc = bpy.context.scene
# The plain car, or the car with one kit on.
kit = next((a[4:] for a in A if a.startswith('kit=')), None)
out = {o.get('replaces') for o in sc.objects if kit and o.get('kit') == kit}
for o in sc.objects:
    o.hide_render = o.name in out or o.get('kit', kit) != kit
    if o.hide_render:
        for c in o.children:
            c.hide_render = True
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
                if s.material.name in ('front', 'rear', 'top', 'fuel', 'paint', 'glass'):
                    s.material = m
                elif s.material.name in ('side', 'side_r'):     # keeps its alpha, so the wheel openings stay open
                    t, b = s.material.node_tree, next(n for n in s.material.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
                    for k in [k for k in t.links if k.to_socket == b.inputs['Base Color']]:
                        t.links.remove(k)
                    b.inputs['Base Color'].default_value, b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value = (.35, .35, .37, 1), .28, 0
for i in bpy.data.images:
    for m in bpy.data.materials:
        if m.use_nodes:
            for n in m.node_tree.nodes:
                if n.type == 'TEX_IMAGE':
                    n.interpolation = 'Closest'
if not grey:                        # the model carries neutral paint, so give it the car colour of the drawings
    hexed = json.loads((root/'design/car.json').read_text())['paint']
    lin = [(c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4) for c in (int(hexed[i:i+2], 16)/255 for i in (1, 3, 5))]
    for m in bpy.data.materials:
        if not m.get('paint'):
            continue
        t = m.node_tree
        base = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color']
        tint, mix = t.nodes.new('ShaderNodeMix'), t.nodes.new('ShaderNodeMix')
        for n in (tint, mix):
            n.data_type = 'RGBA'
        a1, b1, out1 = ([s for s in q if s.type == 'RGBA'][k] for q, k in ((tint.inputs, 0), (tint.inputs, 1), (tint.outputs, 0)))
        tint.blend_type, tint.inputs[0].default_value = 'MULTIPLY', 1
        b1.default_value = (*(c/p for c, p in zip(lin, m['paint'])), 1)
        a2, b2, out2 = ([s for s in q if s.type == 'RGBA'][k] for q, k in ((mix.inputs, 0), (mix.inputs, 1), (mix.outputs, 0)))
        if base.links:
            for s in (a1, a2):
                t.links.new(base.links[0].from_socket, s)
        else:
            a1.default_value = a2.default_value = base.default_value
        mask = next((n for n in t.nodes if n.type == 'TEX_IMAGE' and n.image and n.image.name.startswith('paint_mask')), None)
        mix.inputs[0].default_value = 1
        if mask:
            red = t.nodes.new('ShaderNodeSeparateColor')
            t.links.new(mask.outputs['Color'], red.inputs[0])
            t.links.new(red.outputs[0], mix.inputs[0])
        t.links.new(out1, b2)
        t.links.new(out2, base)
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
                x, y, z = o.get('axis') or (0, 1 if o.name[-1] == 'R' else -1, 0)       # glTF axes
                o.rotation_mode = 'QUATERNION'
                o.rotation_quaternion = Quaternion((x, -z, y), math.radians(60))
    cam.rotation_euler = (Vector((-.65, 1.9, .72) if k == 'l' else (0, 0, .68))-Vector(p)).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = str(root/f'models/.p_{k}.png')
    bpy.ops.render.render(write_still=True)
