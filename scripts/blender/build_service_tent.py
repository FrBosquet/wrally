"""Rebuild the service tent from the original Valley marshal and procedural workshop parts."""
from math import sin, cos, pi
from pathlib import Path
from random import Random
import struct
import zlib

import bpy
from mathutils import Vector

root = Path(__file__).resolve().parents[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
parts = bpy.data.collections.new('Workshop')
scene.collection.children.link(parts)
parts.hide_render = parts.hide_viewport = True

# Pixel artwork in top-left coordinates. Each row of a glyph is a five-bit mask.
glyphs = {
    'W':[17,17,17,21,21,21,10], 'R':[30,17,17,30,20,18,17],
    'A':[14,17,17,31,17,17,17], 'L':[16,16,16,16,16,16,31],
    'Y':[17,17,10,4,4,4,4]
}
size = 256
rng = Random(1978)
cream, ink, red = 'f7e6be','202934','b53929'
pixels = [[['efede6',0,128] for x in range(size)] for y in range(size)]

def lettering(word,x,y,scale,color):
    for char in word:
        for i,row in enumerate(glyphs[char]):
            for j in range(5):
                if row & (16>>j):
                    for dy in range(scale):
                        for dx in range(scale):
                            pixels[y+i*scale+dy][x+j*scale+dx+(6-i)*scale//4][0] = color
        x += 6*scale

# One continuous faded sailcloth, with a woven edge tape around the skirt.
for y in range(156):
    for x in range(112):
        seam = x%24==0 or y in (1,45,103,145)
        fold = int(5*sin(.75*x+.06*y)+3*sin(1.7*x-.1*y))
        color = cream
        if 62<=y<70:
            color = [cream,cream,cream,'b65432',cream,ink,ink,ink][y-62]
        if y>=100:
            fold -= max(0,y-131)*2
        pixels[y+8][x+8] = [color,fold-14*seam,128-36*seam+fold*2]
lettering('WRALLY',19,25,2,ink)

def chunk(tag,data):
    return struct.pack('>I',len(data))+tag+data+struct.pack('>I',zlib.crc32(tag+data))

def texture(height):
    path = root/'public/models'/('service-tent-height.png' if height else 'service-tent.png')
    raw = bytearray()
    for row in pixels:
        raw.append(0)
        for color,tone,relief in row:
            noise = rng.randint(-10,9) - (rng.random()<.035)*24
            for channel in bytes.fromhex(color):
                raw.append(max(0,relief+noise) if height else max(0,min(255,channel+tone+noise)))
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',size,size,8,2,0,0,0))
                     +chunk(b'IDAT',zlib.compress(raw))+chunk(b'IEND',b''))
    image = bpy.data.images.load(str(path))
    if height:
        image.colorspace_settings.name = 'Non-Color'
    image.pack()
    return image

atlas, heightmap = texture(False), texture(True)
palette = {}

def material(color):
    if color in palette:
        return palette[color]
    mat = bpy.data.materials.new('Workshop · '+color)
    mat.diffuse_color = [((c/255+.055)/1.055)**2.4 for c in bytes.fromhex(color)]+[1]
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    link = mat.node_tree.links.new
    shader = nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value = .92
    tex = nodes.new('ShaderNodeTexImage')
    tex.image, tex.interpolation, tex.location = atlas,'Closest',(-730,200)
    tint = nodes.new('ShaderNodeMixRGB')
    tint.location, tint.blend_type = (-410,200),'MULTIPLY'
    tint.inputs[0].default_value = 1
    tint.inputs[2].default_value = mat.diffuse_color
    link(tex.outputs[0],tint.inputs[1])
    link(tint.outputs[0],shader.inputs['Base Color'])
    height = nodes.new('ShaderNodeTexImage')
    height.image, height.location = heightmap,(-730,-160)
    bump = nodes.new('ShaderNodeBump')
    bump.location = (-410,-160)
    bump.inputs['Distance'].default_value = .025
    link(height.outputs[0],bump.inputs['Height'])
    link(bump.outputs[0],shader.inputs['Normal'])
    palette[color] = mat
    return mat

faces = []
white, steel, rubber, orange = 'ffffff','a8a99e','29282a','f16124'

def face(points,color,uv=None):
    points = list(map(Vector,points))
    if uv is None:
        u = (points[1]-points[0]).normalized()
        v = u.cross(points[-1]-points[0]).cross(u).normalized()
        x,y = rng.randrange(137,150),rng.randrange(105,140)
        uv = [(x+(p-points[0]).dot(u)*512/30,y-(p-points[0]).dot(v)*512/30) for p in points]
    assert all(0<x<size and 0<y<size for x,y in uv),uv
    faces.append((points,color,[(x/size,1-y/size) for x,y in uv]))

def beam(a,b,w,color,depth=None):
    a,b = Vector(a),Vector(b)
    axis = (b-a).normalized()
    u = axis.cross(Vector((0,1,0) if abs(axis.y)<.99 else (1,0,0))).normalized()
    v = axis.cross(u)
    corners = [u*i*w/2+v*j*(depth or w)/2 for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    face([a+t for t in reversed(corners)],color)
    face([b+t for t in corners],color)
    for i,t in enumerate(corners):
        s = corners[i-1]
        face([a+s,a+t,b+t,b+s],color)

def box(x,y,z,w,d,h,color):
    beam((x,y,z),(x,y,z+h),w,color,d)

def lathe(profile,n=12):
    last = None
    for radius,z,color in profile:
        ring = [(radius*cos(2*pi*i/n),radius*sin(2*pi*i/n),z) for i in range(n)]
        if last:
            for i in range(n):
                face([last[i-1],last[i],ring[i],ring[i-1]],color)
        else:
            face(reversed(ring),color)
        last = ring
    face(last,color)

group = bpy.data.node_groups.new('WR · Service Tent','GeometryNodeTree')
group.is_modifier = True
group.asset_mark()
group.interface.new_socket(name='Geometry',in_out='OUTPUT',socket_type='NodeSocketGeometry')
group.interface.new_socket(name='Geometry',in_out='INPUT',socket_type='NodeSocketGeometry')
wire = group.links.new

def node(kind,x,y):
    item = group.nodes.new(kind)
    item.location = x,y
    return item

join = node('GeometryNodeJoinGeometry',810,0)
wire(join.outputs[0],node('NodeGroupOutput',1020,0).inputs[0])

def part(name,locations,optional=True):
    mesh = bpy.data.meshes.new(name)
    verts,polys,coords = [],[],[]
    indices = {}
    for points,color,uv in faces:
        poly = []
        for p in points:
            key = tuple(p)
            if key not in indices:
                indices[key] = len(verts)
                verts.append(p)
            poly.append(indices[key])
        polys.append(poly)
        coords.extend(uv)
    mesh.from_pydata(verts,[],polys)
    layer = mesh.uv_layers.new(name='ServiceTentUV')
    for loop,coord in zip(layer.data,coords):
        loop.uv = coord
    for polygon,(_,color,_) in zip(mesh.polygons,faces):
        mat = material(color)
        if mat.name not in mesh.materials:
            mesh.materials.append(mat)
        polygon.material_index = mesh.materials.find(mat.name)
    faces.clear()
    obj = bpy.data.objects.new(name,mesh)
    parts.objects.link(obj)
    obj.asset_mark()
    y = -550*len(parts.objects)
    source = node('GeometryNodeObjectInfo',-800,y)
    source.inputs['Object'].default_value = obj
    if optional:
        group.interface.new_socket(name=name,in_out='INPUT',socket_type='NodeSocketBool').default_value = True
        switch = node('GeometryNodeSwitch',100,y)
        switch.input_type = 'GEOMETRY'
        wire(node('NodeGroupInput',-800,y-260).outputs[name],switch.inputs[0])
        wire(source.outputs['Geometry'],switch.inputs[2])
        output = switch.outputs[0]
    else:
        output = source.outputs['Geometry']
    for i,(x,dy,z) in enumerate(locations):
        tr = node('GeometryNodeTransform',320+i*210,y-i*120)
        tr.inputs['Translation'].default_value = (x,dy,z)
        wire(output,tr.inputs['Geometry'])
        wire(tr.outputs[0],join.inputs[0])

# The existing parking pad falls towards the right front corner.
def ground(x,y):
    return x,y,.041*y-.0867*x-.025

# A short ridge leaves sloping hips. Adjacent panels share their tension lines.
def fabric(cols,rows,sample,sample_is_inward):
    grid = [[sample(i/cols,j/rows) for i in range(cols+1)] for j in range(rows+1)]
    for low,high in zip(grid,grid[1:]):
        for i in range(cols):
            corners = [low[i],low[i+1],high[i+1],high[i]]
            if corners[2][0]==corners[3][0]:
                corners.pop()
            if sample_is_inward:
                corners.reverse()
            points,uv = zip(*corners)
            face(points,white,uv)

def roof(u,v,side):
    t = 2*u-1
    span = 1-t*t
    droop = 4*v*(1-v)
    z = 2.64+1.11*v-.21*droop-span*(.14*(1-v)+.085*v+.08*droop)
    if side:
        z += span*v*(.085+.08*droop)
        pos = (2.8-1.42*v,2.32*t*(1-v),z)
        uv = (56+39*t*(1-v),136-42*v)
    else:
        pos = (t*(2.8-1.42*v),-2.32*(1-v),z)
        uv = (56+48*t*(1-.28*v),54-46*v)
    return pos,uv

def skirt(u,v,side):
    t = 2*u-1
    sag = 1-t*t
    ripple = sin(6*pi*u)**2
    inset = (.018+.042*ripple)*v*v*sag
    z = 2.64-.14*sag-v*(.34+.055*sag+.04*ripple)
    pos = (2.8-inset,2.32*t,z) if side else (2.8*t,-2.32+inset,z)
    return pos,(8+u*(79 if side else 96),70+7.9*v)

def curtain(u,v,side):
    waves = sin(pi*u)*(.045*sin(10*pi*u+.6*v)+.033*sin(6*pi*u))
    z = 2.35-2.85*v
    if side:
        pos = (2.71+waves,.22+1.97*u+.035*v, z)
    else:
        pos = (5.42*u-2.71,2.19+.035*v+waves,z)
    return pos,(8+u*(34 if side else 92),108+48*v)

for sign in (-1,1):
    x,y = 2.8*sign,2.32*sign
    def panel(fn,side,cols,rows):
        def sample(u,v):
            (px,py,z),uv = fn(u,v,side)
            if fn==curtain:
                return (-sign*px,py,z),uv
            return (-sign*px,-sign*py,z),uv
        fabric(cols,rows,sample,fn==skirt or (fn==curtain and side and sign==-1))

    for side in (False,True):
        panel(roof,side,8 if side else 12,5)
        panel(skirt,side,18,2)
    panel(curtain,True,18,3)
    if sign==-1:
        panel(curtain,False,24,3)
    beam((x*.94,-2.16,2.35),(x*.94,2.16,2.35),.075,steel)
    beam((-2.64,y*.93,2.35),(2.64,y*.93,2.35),.075,steel)
    for py in (-2.15,2.15):
        px = sign*2.64
        box(px,py,-.46,.085,.085,2.82,steel)
        box(px,py,1.76,.115,.115,.14,ink)
        beam((px,py,1.83),(px-sign*.54,py,2.34),.05,steel)
        beam((px,py,1.83),(px,py*.72,2.34),.05,steel)
        box(px,py,ground(px,py)[2]-.07,.29,.29,.18,ink)
part('Canopy',[(0,0,0)],False)

for i in range(4):
    z = i*.235
    lathe([(.28,z,rubber),(.35,z+.04,rubber),(.35,z+.19,'383737'),
           (.28,z+.23,rubber),(.203,z+.23,rubber),(.186,z+.205,steel),
           (.16,z+.17,'626362'),(.055,z+.17,steel),(.047,z+.175,ink)])
    for a in range(0,12,3):
        t = a*pi/6+pi/12
        beam((.337*cos(t),.337*sin(t),z+.07),(.337*cos(t),.337*sin(t),z+.15),.026,cream)
part('Tyres',[ground(-2.11,-1.37),ground(-1.39,-1.05)])

box(0,0,.115,1.13,.58,.82,red)
for x in (-.43,.43):
    for y in (-.21,.21):
        box(x,y,-.04,.12,.1,.18,rubber)
for i in range(5):
    box(0,-.304,.16+i*.147,1.02,.04,.131,'9d3226')
    box(0,-.345,.25+i*.147,.9,.047,.027,steel)
box(0,0,.935,1.19,.64,.06,ink)
box(-.28,0,.995,.38,.26,.18,'425765')
box(-.28,0,1.175,.17,.05,.05,steel)
part('Tool Trolley',[ground(1.86,-1.22)])

for x in (-.18,.18):
    for y in (-.16,.16):
        beam((x,y,-.04),(0,0,.46),.055,orange)
    beam((x*.61,-.1,.16),(x*.61,.1,.16),.04,orange)
box(0,0,.31,.12,.12,.16,orange)
box(0,0,.47,.071,.071,.15,steel)
box(0,0,.62,.22,.11,.055,ink)
part('Jack Stands',[ground(.95,-1.32),ground(.55,-.89)])

box(0,0,-.055,.43,.43,.09,rubber)
lathe([(.186,.035,orange),(.118,.29,orange),(.081,.43,cream),(.033,.61,orange)],8)
part('Cones',[ground(-2.43,-2.775),ground(2.43,-2.775)])

box(0,0,.81,2.54,.87,.09,'a5764a')
for x in (-1,1):
    for y in (-.34,.34):
        beam((x,y,-.14),(x*.81,y,.81),.06,ink)
    beam((x*.9,-.34,.36),(x*.9,.34,.36),.06,steel)
box(-.6,0,.9,.56,.39,.04,ink)
box(-.6,.18,.94,.56,.05,.35,ink)
box(-.6,.146,.97,.5,.025,.285,'69919c')
box(.13,-.14,.9,.39,.31,.02,cream)
box(.89,0,.9,.38,.34,.46,'39516a')
box(.89,0,1.36,.41,.37,.075,white)
part('Control Table',[ground(-.31,1.21)])

# Valley retains its unmodified base mesh under the linked modifier.
with bpy.data.libraries.load(str(root/'scenery/Valley.blend')) as (_,out):
    out.meshes = ['Service Tent']
original = out.meshes[0]
for poly in original.polygons:
    if poly.center.y < -2.35 and .78 < poly.center.x < 1.73:
        color = original.materials[poly.material_index].name[:6]
        face([original.vertices[i].co-Vector((1.25,-2.68,-.18)) for i in poly.vertices],color)
assert len(faces)>100
part('Marshal',[(1.25,-2.68,-.235)])

master = bpy.data.objects.new('Service Tent',bpy.data.meshes.new('Service Tent'))
scene.collection.objects.link(master)
master.modifiers.new('Service Tent','NODES').node_group = group
bpy.ops.object.camera_add(location=(-4.3,-13.7,7.3))
scene.camera = bpy.context.object
scene.camera.rotation_euler = (Vector((0,-.32,1.38))-scene.camera.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.light_add(type='SUN',rotation=(.65,-.35,-.3))
bpy.context.object.data.energy = 3
bpy.ops.mesh.primitive_plane_add(size=200)
floor = bpy.context.object
floor.rotation_euler = (.041,.0867,0)
sand = bpy.data.materials.new('Sand')
sand.diffuse_color = (.46,.31,.155,1)
sand.use_nodes = True
sand.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value = sand.diffuse_color
floor.data.materials.append(sand)
scene.world = bpy.data.worlds.new('Afternoon')
scene.world.color = (.73,.76,.82)
scene.render.engine = 'CYCLES'
scene.cycles.samples = 5
scene.render.resolution_x,scene.render.resolution_y = 1080,720
scene.view_settings.view_transform = 'Standard'
bpy.ops.object.select_all(action='DESELECT')
master.select_set(True)
bpy.context.view_layer.objects.active = master
bpy.context.preferences.filepaths.save_version = 0
scene.render.filepath = '//ServiceTent.png'
bpy.ops.wm.save_as_mainfile(filepath=str(root/'scenery/architecture/ServiceTent.blend'))
bpy.ops.render.render(write_still=True)
