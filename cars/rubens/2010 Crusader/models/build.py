from math import sin, cos, tau
import json
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector

root = Path(__file__).resolve().parent
(root/'textures').mkdir(exist_ok=True)
from runpy import run_path
# Explicit visual prototype requested after review. The strict acceptance gate remains unchanged.
api=run_path(str(root/'guides.py'))
assert api['digest'](root)==json.loads((root.parent/'specs/prototype-inputs.json').read_text())
guides=api['validated'](root)[2]
assert len(json.loads((root.parent/'specs/section-errors.json').read_text())['failed'])==24
optics = run_path(str(root/'optics.py'))
lamp_strip = optics['lamp_strip']
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
paint, dark, rubber, steel, red = '142C92','1F2026','303036','939397','CD2524'
materials = {}

def material(key, img=None):
    if key in materials:
        return materials[key]
    m = materials[key] = bpy.data.materials.new(key)
    m.use_nodes = True
    tree = m.node_tree
    shader = tree.nodes.get('Principled BSDF')
    if key in paint_ids or palette.get(key,key)==paint:
        shader.inputs['Roughness'].default_value=.36
        shader.inputs['Metallic'].default_value=.48
        shader.inputs['Coat Weight'].default_value=.26
        shader.inputs['Coat Roughness'].default_value=.22
    elif key in ('Grille','Tail','Rim','Hub',steel):
        shader.inputs['Roughness'].default_value=.32
        shader.inputs['Metallic'].default_value=.32
    else:
        shader.inputs['Roughness'].default_value=.69
    if img is not None:
        tex = tree.nodes.new('ShaderNodeTexImage')
        tex.image = img
        tex.interpolation = 'Closest'
        tex.extension = 'EXTEND'
        tex.location = (-600,300)
        tree.links.new(tex.outputs[0],shader.inputs['Base Color'])
        if key in ['Flank','shoulder','relief']:
            tree.links.new(tex.outputs['Alpha'],shader.inputs['Alpha'])
    else:
        color = palette.get(key,key)
        m.diffuse_color = tuple((n/255)**2.2 for n in bytes.fromhex(color)) + (1,)
        shader.inputs['Base Color'].default_value = m.diffuse_color
    if key in ('Glass','Windscreen','Lens'):
        if img:
            tree.links.new(tex.outputs['Alpha'],shader.inputs['Alpha'])
        else:
            shader.inputs['Alpha'].default_value=.19 if key=='Lens' else .81
        shader.inputs['Roughness'].default_value=.15
        shader.inputs['Metallic'].default_value=.29
        shader.inputs['Coat Weight'].default_value=.46
        shader.inputs['Coat Roughness'].default_value=.115
    return m

# Bake in original calibration coordinates, including on legacy designs.
sheet=bpy.data.images.load(str(root.parent/'design'/'design.png'))
W,H=sheet.size

pixels=np.empty(W*H*4,np.float32)
sheet.pixels.foreach_get(pixels)
pixels=pixels.reshape(H,W,4)[::-1,:,:3]
bpy.data.images.remove(sheet)

def apply_texture_sheet(directory, target):
    manifest = directory / 'sheets.json'
    if not manifest.exists():
        return
    sheets = json.loads(manifest.read_text())['sheets']
    views = json.loads((directory/'design.json').read_text())['views']
    texture = bpy.data.images.load(str(directory/'textures.png'))
    try:
        w, h = texture.size
        rgba = np.empty(w*h*4, np.float32)
        texture.pixels.foreach_get(rgba)
        rgb = rgba.reshape(h,w,4)[::-1,:,:3]
        for key in ('top', 'side', 'front', 'rear'):
            x,y,cw,ch = views[key]
            box = sheets['textures']['views'][key]
            a,b,tw,th = box
            if (cw,ch) != (tw,th) or any(sheets[r]['views'][key] != box for r in ('flat','studio')):
                raise ValueError(f'Unregistered texture crop: {key}')
            if min(a,b)<0 or a+cw>w or b+ch>h:
                raise ValueError(f'Texture crop out of bounds: {key}')
            target[y:y+ch,x:x+cw] = rgb[b:b+ch,a:a+cw]
    finally:
        bpy.data.images.remove(texture)


apply_texture_sheet(root.parent/'design', pixels)


def sample(x,y):
    i,j=np.floor(x).astype(int),np.floor(y).astype(int)
    dx,dy=(x-i)[...,None],(y-j)[...,None]
    return (1-dy)*((1-dx)*pixels[j,i]+dx*pixels[j,i+1])+dy*((1-dx)*pixels[j+1,i]+dx*pixels[j+1,i+1])

def pixel_map(rgba):
    # Average each source block once. Runtime sampling uses nearest texels.
    h,w,_=rgba.shape
    return rgba.reshape(h//2,2,w//2,2,4).mean(axis=(1,3))

def bake(name,w,h,corners,grade=None):
    v,u=np.mgrid[0:h,0:w]
    u,v=(u+.5)/w,(v+.5)/h
    a,b,c,d=np.asarray(corners)
    def coord(i):
        return (a[i]*(1-u)+b[i]*u)*(1-v)+(d[i]*(1-u)+c[i]*u)*v
    rgb=sample(coord(0),coord(1))
    if grade:
        rgb=grade(rgb,u,v)
    rgba=np.ones((h,w,4),np.float32)
    rgba[:,:,:3]=np.clip(rgb[::-1],0,1)
    img=bpy.data.images.new(name,w//2,h//2,alpha=False)
    img.pixels.foreach_set(pixel_map(rgba).ravel())
    img.update()
    img.pack()
    material(name,img)

def bake_lamp(name, top, bottom, patches, w, h):
    """Return matched quad UVs and pack the developed lens texture."""
    for span in patches:
        for quad in span:
            if not all(0 <= x < W-1 and 0 <= y < H-1 for x,y in quad):
                raise ValueError("Lamp sample outside bilinear bounds")
    uv, rgb = optics['lamp_atlas'](top, bottom, patches, sample, w, h)
    rgba = np.ones((h,w,4), np.float32)
    rgba[:,:,:3] = np.clip(rgb[::-1], 0, 1)
    img = bpy.data.images.new(name, w//2, h//2, alpha=False)
    img.pixels.foreach_set(pixel_map(rgba).ravel())
    img.update()
    img.pack()
    material(name, img)
    return uv


def crop(name,w,h,x0,y0,x1,y1,grade=None):
    bake(name,w,h,[(x0,y0),(x1,y0),(x1,y1),(x0,y1)],grade)
def studio():
    # Linear radiance map with softboxes, a low horizon and overhead strips.
    w,h=512,256
    el,az=np.mgrid[0:h,0:w]
    el=((el+.5)/h-.5)*tau/2
    az=((az+.5)/w-.5)*tau
    rgba=np.ones((h,w,4),np.float32)
    sky=.075+.46*np.maximum(0,np.sin(el))
    rgba[:,:,:3]=sky[...,None]*[.90,.94,1.04]
    def panel(center,elevation,width,height,power,tint):
        x=np.sin((az-center)*.5)*2/width
        y=(el-elevation)/height
        strength=power*np.exp(-x**8-y**8)
        rgba[:,:,:3]+=strength[...,None]*tint
    for i in range(4):
        panel(i*tau/4+.37,.38,.54,.085,3.8,[.92,.96,1])
        panel(i*tau/4-.61,.73,.126,.42,3.7,[.95,.98,1])
    # Narrow tilted panels move across the glass as the viewer orbits.
    for angle,height in ((.10,1.03),(3.04,1.03),(-1.45,.58),(1.72,.58)):
        x=np.sin((az-angle)/2)*2
        y=el-height-.23*x
        rgba[:,:,:3]+=(2.7*np.exp(-(x/.41)**8-(y/.062)**6))[...,None]*[.8,.91,1]
    panel(.47,1.28,.116,.30,4.0,[.84,.93,1])
    panel(-1.35,1.11,.84,.19,3.25,[1,.96,.90])
    panel(1.9,1.04,.93,.12,3.15,[1,.97,.94])
    env=bpy.data.images.new('Studio',w,h,float_buffer=True)
    env.pixels.foreach_set(rgba.ravel())
    env.filepath_raw=str(root/'textures'/'studio.hdr')
    env.file_format='HDR'
    env.save()
    env.pack()
    world=bpy.data.worlds.new('Studio')
    world.use_nodes=True
    nodes=world.node_tree.nodes
    light=nodes.new('ShaderNodeTexEnvironment')
    light.image=env
    light.location=(-570,300)
    world.node_tree.links.new(light.outputs[0],nodes.get('Background').inputs[0])
    bpy.context.scene.world=world
studio()

faces=[]
uvs={}
def face(c,*p,uv=None):
    if uv: uvs[len(faces)]=uv
    faces.append((c,p))
def strip(c,a,b,closed=False):
    for i in range(0 if closed else 1,len(a)):
        face(c,a[i-1],a[i],b[i],b[i-1])
def solid(c,a,b):
    strip(c,a,b,True)
    face(c,*a[::-1])
    face(c,*b)
def loft(c,sections):
    face(c,*sections[0][::-1])
    for a,b in zip(sections,sections[1:]):
        strip(c,a,b,True)
    face(c,*sections[-1])
def box(c,x,y,z,w,l,h):
    def end(t):
        return [(x+i*w/2,y+j*l/2,z+t*h/2) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    solid(c,end(-1),end(1))
def shade(mesh,name):
    # Split the normals at creases without changing topology. Some panels
    # are double-sided, so compare tangent planes independently of winding.
    mesh.update()
    threshold=.80 if name.startswith('Wheel') else .855
    incident=[[] for v in mesh.vertices]
    for poly in mesh.polygons:
        poly.use_smooth=True
        for vertex in poly.vertices:
            incident[vertex].append(poly.normal.copy())
    normals=[None]*len(mesh.loops)
    for poly in mesh.polygons:
        n=poly.normal
        for i in poly.loop_indices:
            neighbors=incident[mesh.loops[i].vertex_index]
            total=Vector((0,0,0))
            for other in neighbors:
                alignment=n.dot(other)
                if abs(alignment)>threshold:
                    total+=other if alignment>0 else -other
            normals[i]=total.normalized()
    mesh.normals_split_custom_set(normals)


def finish(name,origin=(0,0,0)):
    mesh=bpy.data.meshes.new(name)
    verts={}
    polys=[[verts.setdefault(tuple(round(v,6) for v in p),len(verts)) for p in points] for c,points in faces]
    mesh.from_pydata([Vector(p)-Vector(origin) for p in verts],[],polys)
    layers=[(c,None) for c,p in faces]
    keys=list(dict.fromkeys(c for c,uv in layers))
    for k in keys: mesh.materials.append(material(k))
    uv=mesh.uv_layers.new()
    for poly,(c,coords) in zip(mesh.polygons,layers):
        poly.material_index=keys.index(c)
        for i,coord in zip(poly.loop_indices,coords or uvs.get(poly.index,[(0,0),(1,0),(1,1),(0,1)])):
            uv.data[i].uv=coord
    shade(mesh,name)
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    obj.location=origin
    faces.clear()
    uvs.clear()
def circle(n,fn): return [fn(tau*i/n) for i in range(n)]
def tube(a,b,r,c):
    a,b=Vector(a),Vector(b)
    u=(a-b).orthogonal().normalized()*r
    v=(a-b).cross(u).normalized()*r
    def ring(p): return circle(5,lambda t:p+u*cos(t)+v*sin(t))
    strip(c,ring(a),ring(b),True)

design=json.loads((root.parent/'design'/'design.json').read_text())
L,B,Hm=[design[k+'_mm']/1000 for k in ('length','width','height')]
exec((root/'surface.py').read_text())
assert bpy.context.scene.objects, 'Add measured parts before export'
check_parts=run_path(str(root/'parts.py'))['check_parts']
check_parts((obj.name,len(obj.data.loop_triangles)) for obj in bpy.context.scene.objects if obj.type=='MESH')
bpy.ops.wm.save_as_mainfile(filepath=str(root/'model.blend'))
bpy.ops.export_scene.gltf(filepath=str(root/'model.glb'),export_format='GLB')

# Blender exports Closest with nearest mipmaps. Force base-level NEAREST
# for minification too, keeping the JSON chunk length and binary offsets.
glb=root/'model.glb'
data=glb.read_bytes()
end=20+int.from_bytes(data[12:16],'little')
header=data[:end].replace(b'"minFilter":9984',b'"minFilter":9728')
glb.write_bytes(header+data[end:])

# Preserve binary visibility in glTF, with no alpha sorting.
import struct
data=glb.read_bytes()
doc=json.loads(data[20:end])
for mat in doc['materials']:
 if mat['name']=='Flank':
  mat.update(alphaMode='MASK',alphaCutoff=.5)
blob=json.dumps(doc,separators=(',',':')).encode()
blob+=b' '*(-len(blob)%4)
glb.write_bytes(data[:8]+struct.pack('<II',20+len(blob)+len(data)-end,len(blob))+b'JSON'+blob+data[end:])

# Mark the paint so the game can tint it at runtime.
import sys
sys.path.insert(0,str(root.parents[3]/'scripts'))
import car_paint,runpy
runpy.run_path(str(root/'gaps.py'))   # the open joints lose their shine
car_paint.finish(root,glb)
