"""Shared Blender scene, palette and metric mesh builder for the Valley architecture kits."""
from math import cos, sin, pi
from pathlib import Path
import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
parts = bpy.data.collections.new('Parts')
scene.collection.children.link(parts)
parts.hide_render = parts.hide_viewport = True
palette = {}
atlas = bpy.data.images.load(str(Path('public/models/farmhouse.png').resolve()))
atlas.pack()
heightmap = bpy.data.images.load(str(Path('public/models/farmhouse-height.png').resolve()))
heightmap.colorspace_settings.name = 'Non-Color'
heightmap.pack()
for key, color in dict(wall='ffdfaa', tile='f08849', door='ffffff', pane='ffffff',
                       shutter='939c83', blue='599292', red='b65939', flower='ff468a',
                       plaster='fff6db', light='ffe3b5', sandstone='e6c692', reveal='ab8059', bronze='988567', wood='693e2b', iron='554a40',
                       olive='889947', olive_dark='6c8139', olive_lit='9aa953', oak='cf945b', stone='c5a27e', herb='ffffff', lavender='bf91ed', leaf='ffffff', pot='bf633b', cream='fff4de', grape='814562', glass='ffbf54', pine='657878', moss='9caa43', straw='ffffff', straw_dark='cda875', grey_oak='a99378', plank='ae8053', faded='9c896e', dry='ffcf80', shadow='392d27').items():
    mat = bpy.data.materials.new('Farmhouse · '+key)
    mat.diffuse_color = [((int(color[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4)] + [1]
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    shader = nodes.get('Principled BSDF')
    if key in ('door','shutter','red','blue','oak','wood'):
        shader.inputs['Roughness'].default_value = .94
    tex = nodes.new('ShaderNodeTexImage')
    tex.image = atlas
    tex.interpolation = 'Closest'
    tex.location = (-760,200)
    tint = nodes.new('ShaderNodeMixRGB')
    tint.location = (-430,200)
    tint.blend_type = 'MULTIPLY'
    tint.inputs[0].default_value = 1
    tint.inputs[2].default_value = mat.diffuse_color
    link = mat.node_tree.links.new
    link(tex.outputs['Color'],tint.inputs[1])
    link(tint.outputs[0],shader.inputs['Base Color'])
    if key in ('wall','tile','stone','plaster','door','straw','straw_dark'):
        height = nodes.new('ShaderNodeTexImage')
        height.image = heightmap
        height.location = (-760,-240)
        bump = nodes.new('ShaderNodeBump')
        bump.location = (-410,-200)
        bump.inputs['Distance'].default_value = .06
        link(height.outputs[0],bump.inputs['Height'])
        link(bump.outputs[0],shader.inputs['Normal'])
    if key in ('leaf','flower','herb','lavender','dry') or key.startswith('olive'):
        link(tex.outputs['Alpha'],shader.inputs['Alpha'])
    mat.use_fake_user = True
    palette[key] = mat

verts, faces, colors, uv = [], [], [], []
# Physical grain of Valley terrain. Crop the two large atlas patches by
# length instead of stretching one repeat over each wall or roof.
speck = 30/512
regions = [(8,264,240,240),(264,264,240,240),(8,8,31,47),(136,8,18,23),
           (264,8,9,23),(392,8,112,112),(8,128,80,120),(104,128,80,120),
           (264,136,112,112),(392,136,112,112),(64,8,32,24),(64,64,32,24),(176,8,56,56),(288,8,88,104)]
tiles = dict(wall=0,stone=0,tile=1,door=2,pane=3,shutter=4,pine=4,light=5,leaf=6,flower=7,
             wood=9,oak=9,grey_oak=9,plank=9,faded=9,straw=13,straw_dark=13,dry=10,herb=10,lavender=11,olive=12,olive_dark=12,olive_lit=12)
window_ids, states = [], []

def face(points,c,coords=None,window=0,state=0):
    if coords is None:
        coords = [(0,0),(1,0),(1,1),(0,1)]
    tile = tiles.get(c,8)
    faces.append(list(range(len(verts),len(verts)+len(points))))
    verts.extend(points)
    colors.append(c)
    window_ids.append(window)
    states.append(state)
    x,y,w,h = regions[tile]
    if c=='cream':
        coords = [(0,0)]*len(points)
    elif tile in (0,1,5,8,9,12,13):
        # Project onto the face plane, including sloping roofs and gables.
        origin = Vector(points[0])
        along = (Vector(points[1])-origin).normalized()
        across = along.cross(Vector(points[-1])-origin).cross(along).normalized()
        if tile==1 or c in ('plank','faded'):
            along,across = across,along
        offsets = [Vector(q)-origin for q in points]
        coords = [(q.dot(along)/speck,q.dot(across)/speck) for q in offsets]
        u0,v0 = map(min,zip(*coords))
        coords = [(u-u0,v-v0) for u,v in coords]
        if max(u for u,v in coords)>w or max(v for u,v in coords)>h:
            raise ValueError(f'Atlas overflow: {c} {points}')
    else:
        coords = [(u*w,v*h) for u,v in coords]
    for u,v in coords:
        uv.append(((x+u)/512,1-(y+h-v)/512))

def box(x,y,z,w,d,h,c,opening=None):
    a = [(x+i*w/2,y+j*d/2,z) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    b = [(u,v,z+h) for u,v,_ in a]
    for i in range(4):
        if opening and i==1:
            # Front wall is one concave polygon. Leave a real opening all
            # the way down to the threshold, with continuous masonry UVs.
            face([a[0],*opening,a[1],b[1],b[0]],c)
        else:
            face([a[i-1],a[i],b[i],b[i-1]],c)
    face(b,c)
    face(a[::-1],c)

def panel(x,z,w,h,c,y=-.035):
    face([(x-w/2,y,z),(x+w/2,y,z),(x+w/2,y,z+h),(x-w/2,y,z+h)],c)

def module(name,prop=0):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    layer = mesh.uv_layers.new(name='FarmhouseUV')
    for loop,value in zip(layer.data,uv):
        loop.uv = value
    keys = sorted(set(colors))
    for k in keys:
        mesh.materials.append(palette[k])
    for f,c in zip(mesh.polygons,colors):
        f.material_index = keys.index(c)
    for key,values in [('window_id',window_ids),('shutter_state',states),('prop_id',[prop]*len(faces))]:
        if any(values):
            attr = mesh.attributes.new(key,'INT','FACE')
            attr.data.foreach_set('value',values)
    mesh.update()
    obj = bpy.data.objects.new(name,mesh)
    parts.objects.link(obj)
    if prop:
        obj.asset_mark()
    for values in (verts,faces,colors,uv,window_ids,states):
        values.clear()
    return obj

def limb(a,b,r,t):
    axis = (Vector(b)-Vector(a)).normalized()
    u = axis.cross(Vector((0,1,0))).normalized()
    v = axis.cross(u)
    def ring(p,r,i):
        return Vector(p)+r*(u*cos(i*pi/3)+v*sin(i*pi/3))
    for i in range(6):
        face([ring(a,r,i),ring(a,r,i+1),ring(b,t,i+1),ring(b,t,i)],'wood')
