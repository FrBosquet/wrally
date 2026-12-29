"""Bake permanent masonry into a second UV set for Three's indirect light."""
from math import cos, sin, sqrt, ceil
from pathlib import Path
import struct
import zlib

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

SIZE = 512
DENSITY = 512/30
GUTTER = 3

def save_mask(pixels, name):
    def chunk(tag, data):
        return struct.pack('>I',len(data))+tag+data+struct.pack('>I',zlib.crc32(tag+data))
    rows = b''.join(b'\0'+pixels[i:i+SIZE] for i in range(0,len(pixels),SIZE))
    path = Path(f'public/models/{name}-ao.png').resolve()
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',SIZE,SIZE,8,0,0,0,0))
                     +chunk(b'IDAT',zlib.compress(rows))+chunk(b'IEND',b''))
    image = bpy.data.images.load(str(path))
    image.colorspace_settings.name = 'Non-Color'
    image.pack()
    return image

def bake(house, floor, deck, front):
    def inside(poly):
        c = poly.center
        slab = abs(c.z-floor)<.001 and poly.area>90 and poly.normal.z>.9
        return slab or (front+.01<c.y< -2.13 and floor<=c.z<=deck+.001 and abs(c.x)<5.98)
    def flip(c,n):
        return n.dot(Vector((0,-3.1,2.4))-c)<0 and (abs(c.x)>5.5 or c.z>deck-.01)
    bake_surfaces(house,'posada',inside,flip,lambda p:p.y<=-2.1 and abs(p.x)<=5.98)

def bake_surfaces(house,name,inside,flip=lambda c,n:False,visible=lambda p:True):
    mesh = house.data
    tree = BVHTree.FromPolygons([v.co for v in mesh.vertices],[p.vertices[:] for p in mesh.polygons])
    layer = mesh.uv_layers.new(name='PorchUV',do_init=False)
    mesh.uv_layers.active_index = 0
    patches = []
    for poly in mesh.polygons:
        c = poly.center
        if not inside(poly):
            continue
        points = [mesh.vertices[i].co for i in poly.vertices]
        u = (points[1]-points[0]).normalized()
        n = poly.normal.copy()
        v = n.cross(u)
        # Some double-sided surfaces are wound away from the recess.
        if flip(c,n):
            n.negate()
        us,vs = zip(*[(p.dot(u),p.dot(v)) for p in points])
        w,h = [max(1,ceil((max(a)-min(a))*DENSITY)) for a in (us,vs)]
        origin = points[0]+u*(min(us)-us[0])+v*(min(vs)-vs[0])
        patches.append((w,h,poly,origin,u,v,n))

    # Cosine-weighted hemisphere, deterministic so the master is reproducible.
    rays = []
    for i in range(64):
        r = sqrt((i+.5)/64)
        rays.append((r*cos(i*2.399963),r*sin(i*2.399963),sqrt(1-r*r)))
    pixels = bytearray([255])*(SIZE*SIZE)
    x,y,row = GUTTER,16,0
    for w,h,poly,origin,u,v,n in sorted(patches,key=lambda p:-p[1]):
        if x+w+GUTTER>SIZE:
            x,y,row = GUTTER,y+row+2*GUTTER,0
        assert y+h+GUTTER<=SIZE, 'Porch AO atlas overflow'
        for i in poly.loop_indices:
            p = mesh.vertices[mesh.loops[i].vertex_index].co-origin
            layer.data[i].uv = ((x+p.dot(u)*DENSITY)/SIZE,1-(y+p.dot(v)*DENSITY)/SIZE)
        directions = [u*a+v*b+n*c for a,b,c in rays]
        for j in range(h):
            for i in range(w):
                p = origin+u*((i+.5)/DENSITY)+v*((j+.5)/DENSITY)+n*.012
                if not visible(p):
                    continue
                blocked = 0
                for direction in directions:
                    distance = tree.ray_cast(p,direction,5)[3]
                    if distance is not None:
                        blocked += 1-(distance/5)**2
                pixels[(y+j)*SIZE+x+i] = round(255*(1-.89*blocked/len(rays)))
        for j in range(-GUTTER,h+GUTTER):
            for i in range(-GUTTER,w+GUTTER):
                src = (y+min(max(j,0),h-1))*SIZE+x+min(max(i,0),w-1)
                pixels[(y+j)*SIZE+x+i] = pixels[src]
        x += w+2*GUTTER
        row = max(row,h)

    # Unmapped faces use UV (0,0), which stays white. Leave detachable props
    # out of the ray tree so hiding them never leaves a phantom shadow.
    image = save_mask(pixels,name)
    for mat in mesh.materials:
        nodes = mat.node_tree.nodes
        link = mat.node_tree.links.new
        base = nodes.get('Principled BSDF').inputs['Base Color']
        uv = nodes.new('ShaderNodeUVMap')
        uv.uv_map,uv.location = layer.name,(-1030,560)
        tex = nodes.new('ShaderNodeTexImage')
        tex.image,tex.location = image,(-760,560)
        mix = nodes.new('ShaderNodeMixRGB')
        mix.blend_type,mix.location = 'MULTIPLY',(-190,460)
        # Cycles already traces indirect rays in the catalogue view.
        mix.inputs[0].default_value = .45
        link(uv.outputs[0],tex.inputs[0])
        link(base.links[0].from_socket,mix.inputs[1])
        link(tex.outputs[0],mix.inputs[2])
        link(mix.outputs[0],base)
