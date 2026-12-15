"""Rebuild the sixth Impero study with Blender 5.3 in background mode."""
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
bitmap('Cowl',12,32,lambda x,y: '887E70' if 1<x<10 and y%4==1 else
       ('C8B89D' if x in (0,11) or y%4==2 else paint))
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
    # A short rolled edge takes the pillar into the crown with no overhang.
    roll=curve([(0,0),(.57,.009),(.883,.014),(.935,.011),(.974,.007),(1,0)],t)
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
            face(c,screen(end,t,u),screen(end,t,w),screen(end,v,w),screen(end,v,u))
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
# Louver texture follows the hood surface on each side of the windscreen.
for side in [-1,1]:
    def vent(u,t):
        i=7 if side==1 else 4
        def row(n):
            return Vector(n[i+2]).lerp(Vector(n[i+3]),u)
        p=row(deckrow(.715)).lerp(row(deckrow(1.15)),t)
        return tuple(p+Vector((0,0,.002)))
    face('Cowl',vent(.06,.029),vent(.06,.15),vent(.94,.15),vent(.94,.029))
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

def wing(u):
    r=u*u
    return [(.709*u,y+.047*r,z-.008*r) for y,z in
            [(-2.102,.795),(-1.977,.811),(-1.991,.897),(-2.045,.965),(-2.081,.968),(-2.114,.947)]]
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
        view.overlay.show_overlays=False
triangles=sum(len(obj.data.loop_triangles) for obj in bpy.context.scene.objects)
print("Triangle count",triangles)
assert triangles<=5000
bpy.ops.wm.save_as_mainfile(filepath=str(root/'impero.blend'))
bpy.ops.export_scene.gltf(filepath=str(root/'impero.glb'),export_format='GLB')
