"""Rebuild the eighth Impero study with Blender 5.3 in background mode."""
from math import sin, cos, tau
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector

root = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
paint, dark, rubber, steel, red = 'F4E4C9','1F2026','303036','939397','CD2524'
materials = {}

def material(key, img=None):
    if key in materials:
        return materials[key]
    m = materials[key] = bpy.data.materials.new(key)
    m.use_nodes = True
    tree = m.node_tree
    shader = tree.nodes.get('Principled BSDF')
    if key in (paint,'DoorPaint','Bonnet'):
        shader.inputs['Roughness'].default_value=.285
        shader.inputs['Metallic'].default_value=.10
        shader.inputs['Coat Weight'].default_value=.38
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
    else:
        color = '354A60' if key=='Glass' else key
        m.diffuse_color = tuple((n/255)**2.2 for n in bytes.fromhex(color)) + (1,)
        shader.inputs['Base Color'].default_value = m.diffuse_color
    if key in ('Glass','Windscreen'):
        if img:
            tree.links.new(tex.outputs['Alpha'],shader.inputs['Alpha'])
        else:
            shader.inputs['Alpha'].default_value=.73
        shader.inputs['Roughness'].default_value=.15
        shader.inputs['Metallic'].default_value=.29
        shader.inputs['Coat Weight'].default_value=.46
        shader.inputs['Coat Roughness'].default_value=.115
    return m

# The five-view sheet supplies albedo detail. Sample in sRGB and reserve
# surface reflections for the material, so they move as the camera turns.
sheet=bpy.data.images.load(str(root.parent/'design'/'design.png'))
W,H=sheet.size
assert (W,H)==(1774,887)
pixels=np.empty(W*H*4,np.float32)
sheet.pixels.foreach_get(pixels)
pixels=pixels.reshape(H,W,4)[::-1,:,:3]
bpy.data.images.remove(sheet)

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

def crop(name,w,h,x0,y0,x1,y1,grade=None):
    bake(name,w,h,[(x0,y0),(x1,y0),(x1,y1),(x0,y1)],grade)

crop('Grille',256,32,678,673,941,704)
crop('Intake',128,8,732,735,887,744)
bake('Tail',96,40,[(1355,287),(1439,282),(1439,317),(1351,322)])
# Map only local contrast onto the ivory hood. Suppress the broad baked
# lighting gradient, keep stamped ribs, panel gaps and small highlights.
def hood_detail(rgb,u,v):
    lum=rgb.mean(axis=2)
    blurred=sum(np.roll(lum,k,axis=1) for k in range(-7,8))/15
    fade=np.clip(np.minimum.reduce([u,1-u,v,1-v])*18,0,1)
    gain=1+fade*np.clip(1.65*(lum-blurred),-.19,.07)
    return gain[...,None]*np.array([.957,.894,.788])
bake('Bonnet',192,144,[(81,590),(81,773),(199,766),(199,596)],hood_detail)
# Keep the shallow relief and the recess behind the handle on the door.
def door_detail(rgb,u,v):
    lum=rgb.mean(axis=2)
    mask=np.clip(np.minimum.reduce([u,1-u,v,1-v])*9,0,1)
    # Replace baked lighting behind the handle before sampling its metal inset.
    lum=np.where((v<.17)&(u>.79),lum[:,60:61],lum)
    gain=1+mask*np.clip((lum-lum[:,60:61])*.68+(lum-np.roll(lum,3,axis=0))*.63,-.24,.10)
    door=gain[...,None]*np.array([.957,.894,.788])
    handle=sample(1434+np.clip((u-.816)/.146,0,1)*29,660+np.clip((v-.139)/.083,0,1)*7)
    return np.where(((u>.816)&(u<.962)&(v>.139)&(v<.222))[...,None],handle,door)
crop('DoorPaint',192,96,1278,650,1466,744,door_detail)

# Polar sidewall UVs follow the rotating mesh. Keep the hub and spokes
# as geometry; only the outer tire, lip and cap use the source artwork.
crop('Sidewall',100,100,1128,690,1226,788,lambda rgb,u,v: np.clip(rgb*.84,.055,.225))
crop('Rim',66,66,1144,706,1210,772,lambda rgb,u,v: np.clip(rgb,.42,1))
crop('Hub',14,14,1171,733,1183,745)
# Lift the clearer of the two wiper silhouettes from the front three-quarter view. Keep
# the glass alpha outside the blades, without baking the seats into it.
def windscreen():
    rows,cols=np.mgrid[0:80,0:256]
    u,v=cols/255,rows/79
    # Place the sampled blade twice to keep the arm pivots
    # aligned to the bottom gasket on both halves of the windshield.
    right=u>.48
    t=np.where(right,(u-.48)/.44,(u-.045)/.405)
    x=443+102*t
    y=196+2*t
    pivot=np.maximum(t-.41,0)
    distance=(v-np.where(right,.875,.862))*55
    source=sample(x,y+distance)
    mask=np.clip((.258-source.mean(axis=2))*15,0,1)
    mask*=np.clip((distance+3.1)*1.5,0,1)*np.clip(2.4+11*pivot-distance,0,1)
    mask*=np.clip(2.6+distance-19*pivot,0,1)+(t<.67)*(distance<2.0)
    mask=np.clip(mask,0,1)*(t>0)*(t<1)
    rgba=np.ones((80,256,4),np.float32)
    rgba[:,:,:3]=np.array([.207,.29,.376])*(1-mask[...,None])+source*mask[...,None]
    rgba[:,:,3]=.73+.27*mask
    img=bpy.data.images.new('Windscreen',128,40,alpha=True)
    img.pixels.foreach_set(pixel_map(rgba[::-1]).ravel())
    img.update()
    img.pack()
    material('Windscreen',img)
windscreen()
del pixels

def projected(name,origin,c,points):
    if c==paint and name=='Hood' and min(p[2] for p in points)>.64:
        return 'Bonnet',[(.5+x/1.49,(y-.78)/1.31) for x,y,z in points]
    if c==paint and name.startswith('Door') and max(z for x,y,z in points)<.855:
        return 'DoorPaint',[(.5+(.15-y)/1.20,(z-.27)/.59) for x,y,z in points]
    if name.startswith('Wheel'):
        radius={rubber:.31,dark:.31,paint:.205,'E0CCAE':.205,steel:.038}.get(c)
        r=min(((y-origin[1])**2+(z-origin[2])**2)**.5 for x,y,z in points)
        if c==steel or (r>.17 and radius and min(abs(x)-.824 for x,y,z in points)>.08):
            key='Hub' if c==steel else 'Sidewall' if radius==.31 else 'Rim'
            return key,[(.5+(y-origin[1])/(2*radius),.5+(z-origin[2])/(2*radius)) for x,y,z in points]
    return c,None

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
    env=bpy.data.images.new('Impero studio',w,h,float_buffer=True)
    env.pixels.foreach_set(rgba.ravel())
    env.filepath_raw=str(root/'studio.hdr')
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
def fit(name,x,y,z):
    # Apply shared longitudinal sections to all panels crossing a joint.
    if name.startswith(('Body','Door','Hood','Kit_Sill')):
        if abs(x)>.78 and z<.86:
            x*=1+curve([(.78,0),(.84,.013),(.865,.038),(.93,.017),(.96,.013)],abs(x))*min(1,max(0,(1.89-abs(y))/.35))
        if name=='Body' and y>1.92 and z<.45:
            y-=.105
        if y>1.82:
            y-=.062*((y-1.82)/.19)*min(1,(abs(x)/.79)**3)
    if name in ('Kit_Bumper_Front','Splitter'):
        y-=.088*min(1,(abs(x)/.91)**2)*min(1,max(0,(y-1.785)/.22))
    if name=='Kit_Bumper_Rear':
        y+=.016*min(1,(abs(x)/.91)**2)*min(1,max(0,(-y-1.78)/.22))
    return (x,y,z)

def shade(mesh,name):
    # Split the normals at creases without changing topology. Some panels
    # are double-sided, so compare tangent planes independently of winding.
    mesh.update()
    threshold=.80 if name.startswith('Wheel') else .855
    if name.startswith('Kit_Arch'):
        threshold=.837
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
    mesh.from_pydata([Vector(fit(name,*p))-Vector(origin) for p in verts],[],polys)
    layers=[projected(name,origin,c,p) for c,p in faces]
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

# Stations in metres. The glazing shares its perimeter with the roof and decks.
def mix(a,b,t): return a+(b-a)*t
def curve(stations,t):
    for (a,x),(b,y) in zip(stations,stations[1:]):
        if t<=b: return mix(x,y,max(0,(t-a)/(b-a)))
    return stations[-1][1]

def shoulder(y):
    return curve([(-2.01,.726),(-1.91,.754),(-1.71,.777),(-1.684,.78),
                  (-1.45,.797),(-1.22,.81),(-.82,.825),(-.45,.833),
                  (.17,.843),(.715,.846),(1.15,.817),(1.55,.766),
                  (1.81,.719),(1.95,.671),(2.01,.636)],y)
def width(y):
    return curve([(0,.847),(.72,.841),(1.54,.833),(1.82,.819),(1.95,.799),(2.01,.785)],abs(y))
def flank(s,y,z):
    inset=curve([(.19,.064),(.23,.043),(.265,.03),(.455,.005),(.475,0),(.49,.003),(.676,.009),(.756,.012),(.85,.021)],z)
    return (s*(width(y)-inset),y,z)
def belt(y):
    return curve([(-1.684,.861),(-1.22,.878),(-.45,.886),(.17,.89),(.715,.895)],y)
def sill(y):
    return curve([(-1.684,.724),(-.45,.761),(.715,.742)],y)

axles=[(-1.22,'R'),(1.36,'F')]
sides=[(-1,'L'),(1,'R')]
# Half profiles from the rocker to the crown. Each lower leg follows a
# single rake. The common heights also locate the ends of the bumpers.
def mirror_arc(half):
    return [(-y,z) for y,z in half[:-1]]+half[::-1]
arch=mirror_arc([(.405,.19),(.35,.365),(.315,.478),(.284,.548),(.221,.599),(.136,.621),(0,.626)])
liner='101014'
def opening(key):
    return [(-.381,.265)]+arch[1:] if key=='R' else arch

# A curved shut line with a tucked lower corner on each end of the door.
seam='393432'
def door_edge(y,z):
    if abs(y+.45)<.02:
        return y+curve([(.19,.095),(.239,.052),(.249,.021),(.272,.007),(.455,-.008),(.676,-.024),(.833,0)],z)
    if abs(y-.715)<.02:
        return y+curve([(.19,-.031),(.239,-.026),(.249,.003),(.272,.025),(.455,.059),(.676,.067),(.756,.066),(.846,0)],z)
    return y
def panel_row(s,y,bottom):
    top=shoulder(y)
    return [flank(s,door_edge(y,k),k) for k in [bottom]+[min(top,max(bottom,z)) for z in (.239,.249,.272,.455,.475,.49,.676,.756)]+[top]]
def sidepanel(s,path,door=False):
    for a,b in zip(path,path[1:]):
        ra,rb=panel_row(s,*a),panel_row(s,*b)
        for i in range(len(ra)-1):
            pts=list(dict.fromkeys([ra[i],rb[i],rb[i+1],ra[i+1]]))
            if len(pts)>2: face(seam if door and i==1 else paint,*pts)
def ledge(s,y):
    x,_,z=flank(1,y,shoulder(y))
    return [(s*x,y,z),(s*mix(x,sill(y),.36),y,mix(z,belt(y),.75)),(s*sill(y),y,belt(y))]

# The side windows, roof and screen edges use a common rail. Its curvature
# also determines the upper edge of both window seals.
def pillar(end,t):
    if end==1:
        return mix(.715,.221,t)+.019*sin(t*tau/2)
    return mix(-1.684,-.948,t)+.048*sin(t*tau/2)

def rail(y):
    d=(y+.396)/.62
    return .528-.011*d*d,1.289-.029*d*d

def sideglass(y,t,s):
    w,z=rail(y)
    # Positive camber: maximum 24 mm outward sag at mid-height.
    # The same arch is used for the glass, seals and both pillars.
    roll=.096*t*(1-t)
    return (s*(mix(sill(y),w,t)+roll),y,mix(belt(y),z,t))

levels=[0,.031,.083,.194,.57,.798,.85,.918,1]
def rear_station(t):
    return curve([(0,0),(.031,.01),(.083,.045),(.194,.16),(.57,.5),
                  (.798,.714),(.85,.762),(.918,.831),(1,1)],t)

def window_row(s,rear,t):
    middle=mix(-.45,-.483,t)
    if rear:
        a,b=pillar(-1,t),middle
        corner=curve([(0,.143),(.083,.048),(.194,0),(.798,0),(.85,.021),(1,.092)],t)
        lo,hi=mix(-1.376,-.715,t)+corner,b-.011
    else:
        a,b=middle,pillar(1,t)
        corner=curve([(0,.084),(.083,.020),(.194,0),(.798,0),(.85,.015),(1,.056)],t)
        lo,hi=a+.023,b-.064-.052*t-corner
    row=[sideglass(y,t,s) for y in [a,lo,lo+.021,mix(lo,hi,.5),hi-.021,hi,b]]
    if rear:
        v=rear_station(t)
        row[0]=sideglass(pillar(-1,v),v,s)
    return row

def window(s,rear):
    rows=[window_row(s,rear,t) for t in levels]
    for j,(a,b) in enumerate(zip(rows,rows[1:])):
        for i in range(6):
            if j in (0,7) or i==(0 if rear else 5):
                c=paint
            elif j in (1,6) or i not in (2,3):
                c=dark
            else:
                c='Glass'
            face(c,a[i],a[i+1],b[i+1],b[i])

span=[-1,-.956,-.84,-.687,-.655,-.34,0,.34,.655,.687,.84,.956,1]
def screen(end,t,u):
    # Round off the corners in plan and leave a painted header above each pane.
    if abs(u)<1:
        corner=max(0,(abs(u)-.84)/.116)
        if t==.083:
            t+=.018*corner
        if t==.85:
            t-=(.031 if end<0 else .024)*corner
        if t==.918:
            t-=.016*corner
    if end<0:
        t=rear_station(t)
    y=pillar(end,t)
    w,_,z=sideglass(y,t,1)
    if end<0 and abs(u)<1:
        w+=.013*sin(t*tau/2)
        y-=(.013+.032*u*u)*curve([(0,0),(.50,.2),(.76,1),(.85,.74),(1,0)],t)
    crown=1-u*u
    bow=mix(.118 if end==1 else .087,.018,t)+.023*sin(t*tau/2)
    return (u*w,y+end*crown*bow,z+crown*mix(.013,.029,t))

def roofpt(y,u):
    w,z=rail(y)
    f=(y-pillar(-1,1))/(pillar(1,1)-pillar(-1,1))
    crown=1-u*u
    return (u*w,y+.018*(2*f-1)*crown,
            z+crown*(.029+.017*sin(f*tau/2))+.016*sin(f*tau/2)*(u*u-u**6))

glass_span=[-1,-.974,-.935,-.84,-.50,0,.50,.84,.935,.974,1]
for end in (-1,1):
    for j,(t,v) in enumerate(zip(levels,levels[1:])):
        for i,(u,w) in enumerate(zip(glass_span,glass_span[1:])):
            if j in (0,7) or i in (0,9):
                c=paint
            else:
                c=dark if i in (1,8) or j in (1,6) else 'Glass'
            uv=None
            if end==1 and c=='Glass':
                c='Windscreen'
                uv=[(.5-x/1.87,(z-.083)/.767) for x,z in [(u,t),(w,t),(w,v),(u,v)]]
            face(c,screen(end,t,u),screen(end,t,w),screen(end,v,w),screen(end,v,u),uv=uv)
# One roof skin, with the same boundary vertices as the side glass.
roofsteps=[p[1] for p in window_row(1,True,1)[:-1]+window_row(1,False,1)]
for a,b in zip(roofsteps,roofsteps[1:]):
    strip(paint,[roofpt(a,u) for u in glass_span],[roofpt(b,u) for u in glass_span])


# The front and rear panels bow out towards the center.
def endpt(end,u,z):
    x=flank(1,2.01*end,z)[0]
    return (u*x,end*(2.01+.082*(1-u*u)+.014*(1-u**6)),z)
def deckrow(y):
    end=1 if y>0 else -1
    t=(y-pillar(end,0))/(end*2.01-pillar(end,0))
    x,_,z=flank(1,y,shoulder(y))
    w=mix(sill(pillar(end,0)),x-.076,t)
    lift=mix(belt(pillar(end,0))-shoulder(pillar(end,0)),.049,t)+.012*sin(t*tau/2)
    row=[]
    for u in span:
        crown=1-u*u
        ridge=.009*sin(t*tau/2) if abs(u)==.687 and end==1 else 0
        row.append((u*w,y+end*(mix(.118 if end==1 else .087,.074,t)*crown+.025*t*(1-u**6)),z+lift+.013*crown+ridge))
    return [(-x,y,z),(-mix(x,w,.36),y,z+.75*lift)]+row+[(mix(x,w,.36),y,z+.75*lift),(x,y,z)]
def deck(ys):
    for a,b in zip(ys,ys[1:]):
        left,right=deckrow(a),deckrow(b)
        strip(paint,left[1:-1],right[1:-1])
        for side,i,j in [(-1,0,1),(1,-1,-2)]:
            # Follow every station used on the body below the hood shut line.
            samples=sorted([1.36+y for y,z in arch if a<1.36+y<b])
            edge=[flank(side,y,shoulder(y)) for y in samples]
            face(paint,left[i],*edge,right[i],right[j],left[j])
    edge=deckrow(ys[-1])
    end=1 if ys[-1]>0 else -1
    z=shoulder(ys[-1])
    base=[endpt(end,p[0]/edge[-1][0],z) for p in edge]
    for i in range(len(edge)-1):
        face(paint,*dict.fromkeys([base[i],base[i+1],edge[i+1],edge[i]]))
deck([-1.684,-1.71,-1.91,-2.01])
for s,label in sides:
    sidepanel(s,[(-2.01,.332),(-1.91,.289),(-1.71,.257)]+[(y-1.22,z) for y,z in opening('R')]+[(-.45,.19)])
    sidepanel(s,[(.715,.19)]+[(y+1.36,z) for y,z in arch]+[(1.81,.21),(1.95,.25),(2.01,.27)])
    for a,b in zip([-1.684,-1.45,-1.22,-.82],[-1.45,-1.22,-.82,-.45]):
        strip(paint,ledge(s,a),ledge(s,b))
    window(s,True)
    for y,key in axles:
        edge=[flank(s,y+t,z) for t,z in opening(key)]
        inner=[(s*.55,y+t,z) for t,z in opening(key)]
        strip(liner,edge,inner)
        face(liner,*inner)
box(dark,0,0,.183,1.35,3.16,.032)
box(liner,0,-1.786,.284,1.35,.38,.085)
box(liner,0,-1.56,.228,1.283,.19,.075)
for end in (-1,1):
    zs=[.27 if end==1 else .32,.455,.49,shoulder(2.01*end)]
    for a,b in zip(zs,zs[1:]):
        strip(paint,[endpt(end,u,a) for u in span],[endpt(end,u,b) for u in span])
    for s,label in sides:
        for i in range(5):
            def corner(u,v):
                p=endpt(end,s*u,mix(.502,.692 if end==1 else .696,v))
                return (p[0],p[1]+end*.007,p[2])
            a,b=i/5,(i+1)/5
            if end==1:
                u,v=a,b
                left,right=.5+s*.5*a,.5+s*.5*b
            else:
                u,v=.553+.447*a,.553+.447*b
                left,right=1-a,1-b
            face('Grille' if end==1 else 'Tail',corner(u,0),corner(v,0),corner(v,1),corner(u,1),
                 uv=[(left,0),(right,0),(right,1),(left,1)])
finish('Body')
deck([.715,1.15,1.55,1.81,1.95,2.01])
finish('Hood',(0,.715,.856))

for s,label in sides:
    # Build the perimeter from shared edges, including the shoulder and lower return.
    for outer,inner in [(-.45,-.439),(.715,.704)]:
        outside,inside=panel_row(s,outer,.19),panel_row(s,inner,.19)
        strip(paint,outside[:2],inside[:2])
        strip(seam,outside[1:],inside[1:])
        strip(seam,ledge(s,outer),ledge(s,inner))
    stations=[-.439,-.20,.17,.48,.704]
    sidepanel(s,[(y,.19) for y in stations],door=True)
    for a,b in zip(stations,stations[1:]):
        strip(paint,ledge(s,a),ledge(s,b))
    window(s,False)
    loft(dark,[[(s*x,y,z) for x,z in [(.775,.892),(.792,.873),(.918,.873),(.954,.894),(.954,.962),(.925,.982),(.793,.982),(.775,.966)]] for y in (.405,.528)])

    box(dark,.793*s,.487,.889,.095,.06,.04)
    face(steel,(s*.79,.403,.888),(s*.93,.403,.888),(s*.93,.403,.965),(s*.79,.403,.965))
    finish('Door_'+label,(s*.833,.762,.49))
    for y,key in axles:
        # The flare rolls inward as it approaches the floor. Keep the outside
        # ridge shared with the bumper, and the return black all the way in.
        root_path=mirror_arc([(.528,.19),(.481,.365),(.449,.478),(.402,.623),(.32,.709),(.202,.749),(0,.755)])
        root_edge=[fit('Body',*flank(s,y+t,z)) for t,z in root_path]
        def rail_points(half):
            return [(s*x,y-t,z) for t,z,x in half[:-1]]+[(s*x,y+t,z) for t,z,x in half[::-1]]
        ridge=rail_points([(.455,.19,.85),(.404,.365,.913),(.37,.478,.949),
                           (.336,.587,.966),(.267,.661,.972),(.158,.69,.974),(0,.695,.974)])
        lip=rail_points([(.424,.19,.86),(.37,.365,.927),(.335,.478,.958),
                         (.296,.565,.971),(.235,.619,.976),(.14,.645,.977),(0,.65,.977)])
        cut=[(s*x,y+t,z) for (t,z),x in zip(arch,[.859,.925,.956,.97,.972,.973,.973,.973,.972,.97,.956,.925,.859])]
        if key=='R':
            # Sweep the tail side of the rear flare into the lower valance.
            for path in (root_edge,ridge,lip,cut):
                x0,y0,z0=path[0]
                x1,y1,z1=path[1]
                path[0]=(mix(x0,x1,.43),mix(y0,y1,.43),mix(z0,z1,.43))
        strip(paint,root_edge,ridge)
        strip(paint,ridge,lip)
        strip(paint,lip,cut)
        strip(liner,cut,[fit('Body',*flank(s,y+t,z)) for t,z in opening(key)])

        finish('Kit_Arch_'+key+label)
        def flap(offset):
            return [(s*x,y+t+offset,z) for x,t,z in [(.68,-.355,.31),(.936,-.355,.31),(.972,-.426,.055),(.69,-.426,.055)]]
        solid(red,flap(0),flap(-.014))
        finish('Mudflap_'+key+label)
    box(paint,.818*s,.07,.198,.094,1.77,.072)
    finish('Kit_Sill_'+label)

# The bumper ends coincide with the outer ridge of the adjacent flare.
def bumper(end,z,w,d):
    t=(z-.365)/.113
    join=(mix(.913,.949,t), (1.36 if end>0 else 1.22)+mix(.404,.37,t))
    half=[(0,d),(.51,d-.021),(.717,d-.060),(.82,d-.116),
          (w-.04,d-.179),(w-.009,d-.227),join]
    return [(x,end*y,z) for x,y in [(-x,y) for x,y in half[:0:-1]]+half]
for end,key in [(1,'Front'),(-1,'Rear')]:
    rows=[bumper(end,z,w,d) for z,w,d in [
        (.365,.88,2.127),(.378,.896,2.148),(.457,.897,2.15),(.478,.877,2.132)]]
    for a,b in zip(rows,rows[1:]):
        strip(paint,a,b)
    # Horizontal ledges tuck back into the fascia.
    inner=[(x*.88,y-end*.105,.478) for x,y,z in rows[-1]]
    strip(paint,rows[-1],inner)
    if end<0:
        edge=[(x*.943,y+.066,.291) for x,y,z in rows[0]]
        edge[0]=(-.87709,-1.65307,.26525)
        edge[-1]=(.87709,-1.65307,.26525)
        strip(paint,rows[0],edge)
    finish('Kit_Bumper_'+key)

def apron(z,w,d):
    f=(z-.19)/.175
    half=[(0,d),(.5,d-.02),(.695,d-.049),(w-.034,d-.087),
          (w,d-.142),(mix(.85,.913,f),1.36+mix(.455,.404,f))]
    return [(x,y,z) for x,y in [(-x,y) for x,y in half[:0:-1]]+half]
rows=[apron(z,w,d) for z,w,d in [(.19,.836,2.132),(.204,.84,2.14),(.235,.819,2.101),(.345,.872,2.117)]]
# Recess the intake in the apron skin so its silhouette remains painted.
for a,b in zip(rows[:2],rows[1:3]):
    strip(paint,a,b)
a,b=rows[-2:]
strip(paint,a[:5],b[:5])
strip(paint,a[6:],b[6:])
for i in [4,5]:
    def inner_slot(u,v):
        j=i
        left=Vector(a[j]).lerp(Vector(b[j]),v)
        right=Vector(a[j+1]).lerp(Vector(b[j+1]),v)
        return tuple(left.lerp(right,u))
    lo,hi=(.05,1) if i==4 else (0,.95)
    cut=[inner_slot(lo,.29),inner_slot(hi,.29),inner_slot(hi,.83),inner_slot(lo,.83)]
    face('Intake',*cut)
    face(paint,a[i],a[i+1],cut[1],cut[0])
    face(paint,cut[3],cut[2],b[i+1],b[i])
    if i==4: face(paint,a[i],cut[0],cut[3],b[i])
    else: face(paint,cut[1],a[i+1],b[i+1],cut[2])
# Follow the exact lower edge of the interchangeable bumper.
base=bumper(1,.365,.88,2.127)
for s in (-1,1):
    for i in range(5):
        a,b=5+s*i,5+s*(i+1)
        c,d=6+s*i,6+s*(i+1)
        if i==4:
            face(paint,rows[-1][a],rows[-1][b],base[d+s],base[d],base[c])
        else:
            face(paint,rows[-1][a],rows[-1][b],base[d],base[c])
face(paint,*rows[0])
finish('Splitter')

# Open-top ducktail. Front and rear feet follow the curved deck independently.
# Each station gives width, front depth and height, rear depth and height.
stations=[(0,1.985,.839,2.104,.790),(.237,1.977,.838,2.095,.789),
          (.480,1.956,.832,2.065,.785),(.697,1.939,.812,2.006,.777)]
def wing(x,front,h,back,k):
    r=(x/.697)**2
    lip=2.132-.065*r
    crest=.953-.015*r
    return [(x,-front,h+.009),(x,-mix(front,back,.51),h-.004),
            (x,-(back-.017),h+.011),(x,-(lip-.017),crest),
            (x,-lip,crest-.006),(x,-back,k-.005),(x,-front,h-.006)]
blade=[wing(-x,*v) for x,*v in stations[:0:-1]]+[wing(*v) for v in stations]
for a,b in zip(blade,blade[1:]):
    for i in range(7):
        face('504F51' if i==4 else '363539',a[i-1],a[i],b[i],b[i-1])
for row in (blade[0],blade[-1]):
    # Close the ends across the recess, leaving the span open above.
    x,y,z=row[0]
    rim=(x,-1.855,.838)
    face('2F2E31',*(row if x>0 else row[::-1]))
    panel=[rim,row[3],row[2],row[1],row[0]]
    face('39383A',*(panel if x>0 else panel[::-1]))
finish('Spoiler')

def circle(n,fn): return [fn(tau*i/n) for i in range(n)]
def tube(a,b,r,c):
    a,b=Vector(a),Vector(b)
    u=(a-b).orthogonal().normalized()*r
    v=(a-b).cross(u).normalized()*r
    def ring(p): return circle(5,lambda t:p+u*cos(t)+v*sin(t))
    strip(c,ring(a),ring(b),True)
for s,label in sides:
    tube((s*.6,-.46,.21),(s*.488,-.46,1.201),.026,steel)
    tube((s*.49,-.87,1.117),(-s*.58,-1.55,.783),.022,"C6C7CF")
    tube((s*.488,-.46,1.201),(s*.58,-1.55,.783),.026,steel)
tube((-.488,-.46,1.201),(.488,-.46,1.201),.026,steel)
finish('RollCage')
def pipe(y,r): return circle(10,lambda t:(-.46+r*cos(t),y,.244+r*sin(t)))
def runner(y,h):
    return [(x,y,z+h-.244) for x,y,z in pipe(y,.057)]
strip(steel,runner(-1.67,.331),runner(-1.998,.252),True)
strip(steel,runner(-1.998,.252),pipe(-2.169,.057),True)
strip(steel,pipe(-2.169,.057),pipe(-2.169,.046),True)
strip(liner,pipe(-2.169,.046),pipe(-2.135,.046),True)
face('09090C',*pipe(-2.135,.046))
finish('Exhaust')

box(dark,0,.62,.715,1.45,.23,.17)
box(dark,0,-1.04,.73,1.46,1.12,.08)
box(dark,0,1.31,.52,1.29,1.21,.32)
for s,label in sides:
    box(rubber,s*.342,-.18,.685,.41,.13,.61)
    box(rubber,s*.342,.08,.42,.41,.45,.12)
    box(dark,s*.342,-.19,1.049,.244,.12,.17)
finish('Interior')

for s,label in sides:
    for y,key in axles:
        def wheel(x,r,t): return (s*(.824+x),y+r*cos(t),.31+r*sin(t))
        def ring(x,r): return circle(16,lambda t:wheel(x,r,t))
        profile=[(-.113,.282),(-.084,.31),(.083,.31),(.109,.277),(.11,.205),(.116,.177),(.079,.156)]
        for a,b,c in zip(profile,profile[1:],[dark,dark,rubber,dark,paint,'C3B39C']):
            strip(c,ring(*a),ring(*b),True)
        strip('E0CCAE',ring(.116,.177),ring(.119,.186),True)
        face(dark,*ring(*profile[0]))
        face('413B39',*ring(*profile[-1]))
        for i in range(5):
            a=tau*i/5+tau/4
            face(paint,*[wheel(.091,r,a+t) for r,t in [(.068,-.447),(.165,-.186),(.165,.186),(.068,.447)]])
        face('CFBFA7',*ring(.095,.084))
        face(paint,*circle(10,lambda t:wheel(.097,.066,t)))
        face(steel,*circle(10,lambda t:wheel(.101,.038,t)))
        for i in range(5):
            a=tau*i/5
            face('887969',*circle(5,lambda t:(s*.928,y+.054*cos(a)+.008*cos(t),.31+.054*sin(a)+.008*sin(t))))

        finish('Wheel_'+key+label,(s*.824,y,.31))

for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        view=area.spaces.active
        view.region_3d.view_distance=6
        view.region_3d.view_location=(0,0,.68)
        view.region_3d.view_rotation=Vector((-4,-5,-2)).to_track_quat('-Z','Y')
        view.shading.type='MATERIAL'
        view.shading.use_scene_world=True
        view.overlay.show_overlays=False
triangles=sum(len(obj.data.loop_triangles) for obj in bpy.context.scene.objects)
print("Triangle count",triangles)
assert triangles==4999, f"Blade pass changed triangle count: {triangles}"
bpy.ops.wm.save_as_mainfile(filepath=str(root/'impero.blend'))
bpy.ops.export_scene.gltf(filepath=str(root/'impero.glb'),export_format='GLB')

# Blender exports Closest with nearest mipmaps. Force base-level NEAREST
# for minification too, keeping the JSON chunk length and binary offsets.
glb=root/'impero.glb'
data=glb.read_bytes()
end=20+int.from_bytes(data[12:16],'little')
header=data[:end].replace(b'"minFilter":9984',b'"minFilter":9728')
glb.write_bytes(header+data[end:])

# Mark the paint so the game can tint it at runtime.
import sys
sys.path.insert(0,str(root.parents[3]/'scripts'))
import car_paint
car_paint.finish(root,glb)
