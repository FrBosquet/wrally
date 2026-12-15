"""Rebuild the fifth Impero study with Blender 5.3 in background mode."""
from math import sin, cos, tau
from pathlib import Path
import bpy
from mathutils import Vector

root = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
paint, dark, rubber, steel, red = 'F4E4C9','1F2026','303036','939397','CD2524'
materials = {}

def material(key, pixels=None):
    if key in materials:
        return materials[key]
    m = materials[key] = bpy.data.materials.new(key)
    m.use_nodes = True
    tree = m.node_tree
    shader = tree.nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value = .64
    if pixels:
        w,h,rows = pixels
        img = bpy.data.images.new(key,w,h)
        img.pixels[:] = [v/255 for row in rows[::-1] for c in row for v in bytes.fromhex(c+'FF')]
        img.pack()
        tex = tree.nodes.new('ShaderNodeTexImage')
        tex.image = img
        tex.interpolation = 'Closest'
        tex.location = (-600,300)
        tree.links.new(tex.outputs[0],shader.inputs['Base Color'])
    else:
        color = '354A60' if key=='Glass' else key
        m.diffuse_color = tuple((n/255)**2.2 for n in bytes.fromhex(color)) + (1,)
        shader.inputs['Base Color'].default_value = m.diffuse_color
        if key=='Glass':
            shader.inputs['Alpha'].default_value = .62
            shader.inputs['Roughness'].default_value = .22
    return m

# Pixel artwork is packed into the blend and exported with the GLB.
def bitmap(name,w,h,fn):
    material(name,(w,h,[[fn(x,y) for x in range(w)] for y in range(h)]))
def fascia(x,y):
    x=min(x,127-x)
    if 3<=x<25 and 2<=y<18:
        if x in (3,24) or y in (2,17): return steel
        return ('FDF5D8','DAD7CB','B5B5B7')[(x%3==0)+(y>12 or y<5)]
    return '494748' if x>=28 and y%3==1 else dark
bitmap('Grille',128,20,fascia)
bitmap('Handle',24,6,lambda x,y: steel if y==1 and 1<x<22 else dark)
bitmap('Tail',30,14,lambda x,y: dark if x%10==0 or x==29 or y in (0,7,13)
       else ('F79020' if x<10 else 'E4D9C9' if x>=20 and y>7 else 'CB2020'))
bitmap('Intake',64,6,lambda x,y: dark if y else '564E47')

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
    if name.startswith(('Body','Door','Hood','Kit_Arch','Kit_Sill')):
        if abs(x)>.78 and z<.86:
            x*=1+curve([(.78,0),(.84,.013),(.865,.038),(.93,.017),(.96,.013)],abs(x))*min(1,max(0,(1.89-abs(y))/.35))
        if name=='Body' and y>1.92 and z<.45:
            y-=.074
        if y>1.82:
            y-=.062*((y-1.82)/.19)*min(1,(abs(x)/.79)**3)
    if name.startswith('Kit_Arch'):
        x*=1-.063*min(1,max(0,(abs(y)-1.594)/.17))
    if name.startswith('Kit_Arch_R') or name=='Body':
        if y < -1.62 and z<.29:
            z+=.051*min(1,(-y-1.62)/.052)
    if name=='Kit_Bumper_Front' or name=='Splitter':
        y-=.091*(abs(x)/.91)**2*min(1,max(0,(y-1.83)/.18))
    if name=='Kit_Bumper_Rear':
        y-=.025*(abs(x)/.92)**3
    return (x,y,z)

def finish(name,origin=(0,0,0)):
    mesh=bpy.data.meshes.new(name)
    verts={}
    polys=[[verts.setdefault(tuple(round(v,6) for v in p),len(verts)) for p in points] for c,points in faces]
    mesh.from_pydata([Vector(fit(name,*p))-Vector(origin) for p in verts],[],polys)
    keys=list(dict.fromkeys(c for c,p in faces))
    for k in keys: mesh.materials.append(material(k))
    uv=mesh.uv_layers.new()
    for poly,(c,p) in zip(mesh.polygons,faces):
        poly.material_index=keys.index(c)
        for i,coord in zip(poly.loop_indices,uvs.get(poly.index,[(0,0),(1,0),(1,1),(0,1)])):
            uv.data[i].uv=coord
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
    return curve([(-2.01,.724),(-1.91,.803),(-1.71,.821),(-1.684,.819),
                  (-.45,.818),(.715,.846),(1.15,.817),(1.55,.766),
                  (1.81,.719),(1.95,.671),(2.01,.636)],y)
def width(y):
    return curve([(0,.847),(.72,.841),(1.54,.833),(1.82,.819),(1.95,.799),(2.01,.785)],abs(y))
def flank(s,y,z):
    inset=curve([(.19,.064),(.23,.043),(.265,.03),(.455,.005),(.475,0),(.49,.003),(.676,.009),(.756,.012),(.82,.026)],z)
    return (s*(width(y)-inset),y,z)
def belt(y):
    return curve([(-1.684,.868),(-.45,.868),(.715,.895)],y)
def sill(y):
    return curve([(-1.684,.724),(-.45,.761),(.715,.742)],y)

axles=[(-1.22,'R'),(1.36,'F')]
sides=[(-1,'L'),(1,'R')]
def arc(w,h,foot):
    path=[(-foot,.19)]
    for i in range(13):
        t=tau*i/24
        path.append((-w*cos(t)*max(abs(cos(t)),.0001)**(-.18),.345+(h-.345)*sin(t)**.69))
    return path+[(foot,.19)]
arch=arc(.338,.625,.398)

# A curved shut line with a tucked lower corner on each end of the door.
seam='393432'
def door_edge(y,z):
    if abs(y+.45)<.02:
        return y+curve([(.19,.095),(.239,.052),(.249,.021),(.272,.007),(.455,-.008),(.676,-.024),(.818,0)],z)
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

def pillar(end,t):
    if end==1:
        return mix(.715,.218,t)+.007*sin(t*tau/2)
    return mix(-1.684,-.876,t)+.017*sin(t*tau/2)
def sideglass(y,t,s):
    return (s*(mix(sill(y),.535,t)+.016*sin(t*tau/2)),y,mix(belt(y),1.257,t))
levels=[0,.05,.093,.23,.55,.81,.901,.945,1]
def window(s,rear):
    rows=[]
    for t in levels:
        middle=mix(-.45,-.427,t)
        corner=curve([(0,.095),(.093,.025),(.23,0),(.81,0),(.901,.012),(1,.068)],t)
        if rear:
            a,b=pillar(-1,t),middle
            lo,hi=mix(-1.35,-.772,t)+corner,b-.018
        else:
            a,b=middle,pillar(1,t)
            lo,hi=a+.018,b-.046-.074*t-corner
        ys=[a,lo,lo+.021,mix(lo,hi,.5),hi-.021,hi,b]
        rows.append([sideglass(y,t,s) for y in ys])
    for j,(a,b) in enumerate(zip(rows,rows[1:])):
        for i in range(6):
            c=paint if i in (0,5) or j in (0,7) else dark if i in (1,4) or j in (1,6) else 'Glass'
            if not rear and i==5:
                # Carry the front shut line into the windscreen trim.
                pa=sideglass(a[-1][1]-.011,levels[j],s)
                pb=sideglass(b[-1][1]-.011,levels[j+1],s)
                face(paint,a[i],pa,pb,b[i])
                face(dark,pa,a[-1],b[-1],pb)
            else:
                if (rear and i==5) or (not rear and i==0):
                    c=dark
                face(c,a[i],a[i+1],b[i+1],b[i])

span=[-1,-.956,-.84,-.687,-.655,-.34,0,.34,.655,.687,.84,.956,1]
def screen(end,t,u):
    y=pillar(end,t)
    w,_,z=sideglass(y,t,1)
    crown=1-u*u
    return (u*w,y+end*crown*(mix(.097 if end==1 else .084,.017,t)+.023*sin(t*tau/2)),
            z+crown*mix(.013,.035,t))
def roofpt(t,u):
    a=screen(-1,1,u)
    b=screen(1,1,u)
    return (u*(.535+.015*sin(t*tau/2)),mix(a[1],b[1],t),
            mix(a[2],b[2],t)+.039*sin(t*tau/2)+.009*(u*u-u**6))
for end in (-1,1):
    for j,(t,v) in enumerate(zip(levels,levels[1:])):
        for i,(u,w) in enumerate(zip(span,span[1:])):
            c=dark if i in (0,len(span)-2) or j in (0,7) else 'Glass'
            face(c,screen(end,t,u),screen(end,t,w),screen(end,v,w),screen(end,v,u))
roofsteps=[0,.09,.26,.45,.68,.89,1]
for a,b in zip(roofsteps,roofsteps[1:]):
    strip(paint,[roofpt(a,u) for u in span],[roofpt(b,u) for u in span])

# The front and rear panels bow out towards the center.
def endpt(end,u,z):
    x=flank(1,2.01*end,z)[0]
    return (u*x,end*(2.01+.082*(1-u*u)+.014*(1-u**6)),z)
def deckrow(y):
    end=1 if y>0 else -1
    t=(y-pillar(end,0))/(end*2.01-pillar(end,0))
    x,_,z=flank(1,y,shoulder(y))
    w=mix(sill(pillar(end,0)),x-.076,t)
    lift=.049+.012*sin(t*tau/2)
    row=[]
    for u in span:
        crown=1-u*u
        ridge=.009*sin(t*tau/2) if abs(u)==.687 and end==1 else 0
        row.append((u*w,y+end*(mix(.097 if end==1 else .084,.074,t)*crown+.025*t*(1-u**6)),z+lift+.013*crown+ridge))
    return [(-x,y,z),(-mix(x,w,.36),y,z+.75*lift)]+row+[(mix(x,w,.36),y,z+.75*lift),(x,y,z)]
def deck(ys):
    for a,b in zip(ys,ys[1:]):
        strip(paint,deckrow(a),deckrow(b))
    edge=deckrow(ys[-1])
    end=1 if ys[-1]>0 else -1
    z=shoulder(ys[-1])
    base=[endpt(end,p[0]/edge[-1][0],z) for p in edge]
    for i in range(len(edge)-1):
        face(paint,*dict.fromkeys([base[i],base[i+1],edge[i+1],edge[i]]))
deck([-1.684,-1.71,-1.91,-2.01])
for s,label in sides:
    sidepanel(s,[(-2.01,.332),(-1.91,.289),(-1.71,.257)]+[(y-1.22,z) for y,z in arch]+[(-.45,.19)])
    sidepanel(s,[(.715,.19)]+[(y+1.36,z) for y,z in arch]+[(1.81,.21),(1.95,.25),(2.01,.27)])
    for a,b in zip([-1.684,-1.22,-.82],[-1.22,-.82,-.45]):
        strip(paint,ledge(s,a),ledge(s,b))
    window(s,True)
    for a,b in zip(roofsteps,roofsteps[1:]):
        pa,pb=roofpt(a,s),roofpt(b,s)
        face(paint,*dict.fromkeys([pa,pb,sideglass(pb[1],1,s),sideglass(pa[1],1,s)]))
    for y,key in axles:
        edge=[flank(s,y+t,z) for t,z in arch]
        inner=[(s*.55,y+t,z) for t,z in arch]
        strip(dark,edge,inner)
        face(dark,*inner)
box(dark,0,0,.183,1.35,3.28,.032)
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
    face('Handle',*[(x+s*.003,y,z) for x,y,z in [flank(s,y,z) for y,z in [(-.399,.731),(-.228,.731),(-.228,.775),(-.399,.775)]]])
    loft(dark,[[(s*x,y,z) for x,z in [(.775,.892),(.792,.873),(.918,.873),(.954,.894),(.954,.962),(.925,.982),(.793,.982),(.775,.966)]] for y in (.405,.528)])

    box(dark,.793*s,.487,.889,.095,.06,.04)
    face(steel,(s*.79,.403,.888),(s*.93,.403,.888),(s*.93,.403,.965),(s*.79,.403,.965))
    finish('Door_'+label,(s*.833,.762,.49))
    for y,key in axles:
        def flare(x,path):
            return [(s*x,y+t,z) for t,z in path]
        root_edge=[flank(s,y+t,z) for t,z in arc(.474,.758,.505)]
        ridge=flare(.933,arc(.423,.697,.465))
        lip=flare(.957,arc(.366,.646,.427))
        cut=flare(.951,arch)
        strip(paint,root_edge,ridge)
        strip(paint,ridge,lip)
        strip(paint,lip,cut)
        strip('A4927E',cut,[flank(s,y+t,z) for t,z in arch])
        finish('Kit_Arch_'+key+label)
        def flap(offset):
            return [(s*x,y+t+offset,z) for x,t,z in [(.68,-.355,.31),(.936,-.355,.31),(.972,-.426,.055),(.69,-.426,.055)]]
        solid(red,flap(0),flap(-.014))
        finish('Mudflap_'+key+label)
    box(paint,.818*s,.07,.201,.094,1.77,.066)
    finish('Kit_Sill_'+label)

def bumper(end,z,w,d):
    half=[(0,d),(.60*w,d-.024),(.829*w,d-.079),
          (.931*w,d-.123),(.965*w,d-.173),(w,d-.253),(.976*w,1.825)]
    return [(x,end*y,z) for x,y in [(-x,y) for x,y in half[:0:-1]]+half]
for s,key in [(1,'Front'),(-1,'Rear')]:
    loft(paint,[bumper(s,z,w,d) for z,w,d in [
        (.337,.853,2.127),(.356,.905,2.143),(.436,.919,2.15),
        (.461,.901,2.148),(.484,.866,2.132),(.491,.828,2.113)]])
    finish('Kit_Bumper_'+key)
loft(paint,[bumper(1,z,w,d) for z,w,d in [
    (.195,.816,2.133),(.208,.826,2.14),(.22,.811,2.114),
    (.26,.802,2.101),(.34,.853,2.127)]])
for s in (-1,1):
    for i in range(3):
        a,b=i/3,(i+1)/3
        def slot(u,v):
            return (s*.475*u,2.108+.019*v-.025*u,.267+.059*v)
        x,y=.5+s*.5*a,.5+s*.5*b
        face('Intake',slot(a,0),slot(b,0),slot(b,1),slot(a,1),uv=[(x,0),(y,0),(y,1),(x,1)])
finish('Splitter')
def wing(u):
    r=u*u
    return [(.739*u,y+.047*r,z-.009*r) for y,z in
            [(-2.055,.809),(-1.747,.843),(-1.855,.918),(-1.973,.972),(-2.045,.972),(-2.067,.945)]]
loft(dark,[wing(u) for u in (-1,-.93,-.62,0,.62,.93,1)])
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
def pipe(y,r): return circle(10,lambda t:(-.46+r*cos(t),y,.305+r*sin(t)))
strip(steel,pipe(-1.84,.058),pipe(-1.958,.058),True)
strip(steel,pipe(-1.958,.058),pipe(-1.958,.048),True)
face('111115',*pipe(-1.957,.048))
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
        profile=[(-.113,.282),(-.084,.31),(.083,.31),(.109,.277),(.11,.20),(.114,.185),(.085,.163)]
        for a,b,c in zip(profile,profile[1:],[dark,dark,rubber,dark,paint,'C3B39C']):
            strip(c,ring(*a),ring(*b),True)
        face(dark,*ring(*profile[0]))
        face('413B39',*ring(*profile[-1]))
        for i in range(5):
            a=tau*i/5+tau/4
            face(paint,*[wheel(.101,r,a+t) for r,t in [(.05,-.56),(.175,-.195),(.175,.195),(.05,.56)]])
        face(paint,*ring(.103,.061))
        face(steel,*circle(8,lambda t:wheel(.105,.036,t)))
        finish('Wheel_'+key+label,(s*.824,y,.31))

for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        view=area.spaces.active
        view.region_3d.view_distance=6
        view.region_3d.view_location=(0,0,.68)
        view.region_3d.view_rotation=Vector((-4,-5,-2)).to_track_quat('-Z','Y')
        view.shading.type='MATERIAL'
        view.overlay.show_overlays=False
triangles=sum(len(obj.data.loop_triangles) for obj in bpy.context.scene.objects)
print("Triangle count",triangles)
assert triangles<=5000
bpy.ops.wm.save_as_mainfile(filepath=str(root/'impero.blend'))
bpy.ops.export_scene.gltf(filepath=str(root/'impero.glb'),export_format='GLB')
