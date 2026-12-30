"""Rebuild the linked farmhouse kit. Run from repository root with Blender 5.3."""
from math import sin, cos, pi
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector

import sys
sys.path.insert(0,str(Path(__file__).parent))
from mediterranean import box, face, limb, module, palette, panel, parts, scene, window_ids

def window(x,z,y=0,side=0,back=False):
    # Local u runs to the viewer's right. Each pair shares one random draw.
    index = max(window_ids,default=0)+1
    def point(u,out,h):
        if side:
            return (x+side*out,y+side*u,z+h)
        return (x-u,y+out,z+h) if back else (x+u,y-out,z+h)
    for w,base,height,c,offset in [(1.26,-.09,1.53,'light',.025),(1.04,0,1.34,'pane',.045)]:
        face([point(u,offset,h) for u,h in [(-w/2,base),(w/2,base),(w/2,base+height),(-w/2,base+height)]],c)
    # A projecting sill catches the sun below the shutters.
    if not side and not back:
        box(x,-.088,z-.115,1.34,.235,.105,'light')
    for state,(dx,dy) in enumerate([(.52,0),(-.28,.44),(-.52,0)],1):
        for sign in (-1,1):
            a,b = sign*.52,sign*(.52+dx)
            pts = [point(a,.076,0),point(b,.076+dy,0),point(b,.076+dy,1.34),point(a,.076,1.34)]
            face(pts if b>a else pts[::-1],'shutter',window=index,state=state)

def portal(x):
    # Nine voussoirs follow the exact silhouette of the wall cutout.
    r,h,back = .93,1.91,.31
    def point(i,radius,y):
        a = i*pi/9
        return (x+radius*cos(a),y,h+radius*sin(a))
    def outline(y):
        return [(x-r,y,0)]+[point(i,r,y) for i in range(9,-1,-1)]+[(x+r,y,0)]
    door = outline(back)
    face(door[::-1],'door',[(.5+(u-x)/(2*r),z/(h+r)) for u,_,z in door[::-1]])
    jamb = .215
    depths = [jamb,.231,.257,.205,.34,.205,.257,.231,jamb]
    shoulder = r+.285
    for i,depth in enumerate(depths):
        key = i==4
        outer = r+.405 if key else shoulder
        # Recessed soffit, front block and its exposed outer return.
        p,q = point(i,r,-depth),point(i+1,r,-depth)
        a,b = point(i,outer,-depth),point(i+1,outer,-depth)
        face([point(i,r,back),p,q,point(i+1,r,back)],'reveal')
        face([p,a,b,q], 'plaster' if key else ('light' if i%2 else 'sandstone'))
        face([a,point(i,outer,0),point(i+1,outer,0),b],'stone')
        # A joint has only one exposed side, from the shallower block
        # to the deeper one. The keystone also rises above its neighbours.
        for side,other in ((i,i-1),(i+1,i+1)):
            if not 0<=other<len(depths) or depths[other]>=depth:
                continue
            face([point(side,r,-depths[other]),point(side,shoulder,-depths[other]),
                  point(side,shoulder,-depth),point(side,r,-depth)],'stone')
            if key:
                face([point(side,shoulder,0),point(side,outer,0),
                      point(side,outer,-depth),point(side,shoulder,-depth)],'stone')
    for sign in (-1,1):
        u,v = x+sign*r,x+sign*shoulder
        # One continuous reveal all the way to the door. A closed box
        # here would duplicate the front part of this plane on both sides.
        face([(u,-jamb,0),(u,back,0),(u,back,h),(u,-jamb,h)],'reveal')
        panel((u+v)/2,0,shoulder-r,h,'light',-jamb)
        face([(v,0,0),(v,-jamb,0),(v,-jamb,h),(v,0,h)],'stone')
        # Stops, straps and handles share the oak surface in the atlas.
        # No narrow, nearly parallel strips over the recessed door.
    return outline(0)

def arch(x,z,r,h,c):
    def curve(i,t):
        return x+t*cos(i*pi/8),z+h+t*sin(i*pi/8)
    outline = [(x+r,z)]+[curve(i,r) for i in range(9)]+[(x-r,z)]
    face([(u,-.055,v) for u,v in outline],c,
         [(.5+(u-x)/(2*r),(v-z)/(h+r)) for u,v in outline])
    for i in range(8):
        inner,outer = r,r+.2
        depth = .17 if 3<=i<=4 else .135
        ring = [curve(i,inner),curve(i,outer),curve(i+1,outer),curve(i+1,inner)]
        face([(u,-depth,v) for u,v in ring],'light' if i%3 else 'plaster')
        for j in (0,2):
            a,b = ring[j-1],ring[j]
            face([(u,y,v) for (u,v),y in [(a,0),(b,0),(b,-depth),(a,-depth)]],'stone')
    for s in (-1,1):
        box(x+s*(r+.1),-.068,z,.2,.136,h,'light')

def roof(a,b,h,k,d):
    e,f = -.32,d+.32
    face([(a,e,h),(b,e,k),(b,f,k),(a,f,h)],'tile',
         [(0,0),(0,1),(1,1),(1,0)] if k>h else [(1,1),(1,0),(0,0),(0,1)])
    # Close the soffit for low chase camera angles.
    face([(a,e,h-.13),(a,f,h-.13),(b,f,k-.13),(b,e,k-.13)],'stone')
    for y in (e,f):
        pts = [(a,y,h-.13),(b,y,k-.13),(b,y,k),(a,y,h)]
        face(pts if y==e else pts[::-1],'wood')
    for x,z in [(a,h),(b,k)]:
        for u,v in [(e,d/2),(d/2,f)]:
            pts = [(x,u,z-.13),(x,v,z-.13),(x,v,z),(x,u,z)]
            face(pts if x==b else pts[::-1],'wood')

def body(x,w,h,d,opening=None):
    box(x,d/2,-2.5,w,d,2.5,'stone')
    box(x,d/2,0,w,d,h,'wall',opening)
    if opening:
        # Terminate the plinth inside the jamb, clear of the reveal.
        for a,b in [(x-w/2-.016,opening[0][0]-.27),(opening[-1][0]+.27,x+w/2+.016)]:
            box((a+b)/2,d/2,-.55,b-a,d+.035,.89,'stone')
        # Continuous backing under the rear wall.
        box((opening[0][0]+opening[-1][0])/2,d,-.55,opening[-1][0]-opening[0][0],.035,.89,'stone')
    else:
        box(x,d/2,-.55,w+.032,d+.052,.89,'stone')

def gable(left,right,peak,h,rise,d):
    for y in (0,d):
        pts = [(left,y,h),(right,y,h),(peak,y,h+rise)]
        coords = [(0,0),(1,0),((peak-left)/(right-left),.23)]
        face(pts if y==0 else [pts[1],pts[0],pts[2]],'wall')

def house(i):
    w = [5.4,9,5.6,5.8,5.8,6][i]
    h = [3.4,3.4,6,6,6,8.5][i]
    d = [5,6,6,6,6.6,7][i]
    a = w/2
    door = 1 if i==0 else 0
    body(0,w,h,d,portal(door))
    rise = a*.41
    gable(-a,a,0,h,rise,d)
    roof(-a-.32,0,h-.025,h+rise+.11,d)
    roof(0,a+.32,h+rise+.11,h-.025,d)

    box(door,-.09,-.54,2.12,.82,.79,'stone')
    box(door,-.66,-.54,2.26,.34,.65,'stone')

    if i==0:
        window(-1.25,.84)
    if i==1:
        for x in (-2.85,2.85):
            window(x,.84)
    if i>=2:
        for x in (-1.35,1.35):
            window(x,3.68)
        if i==5:
            for x in (-1.6,0,1.6):
                arch(x,6.32,.48,.92,'pane')
            box(0,-.55,3.31,4.7,1.1,.18,'light')
            for j in range(8):
                box(-2.24+j*.64,-1,3.47,.05,.05,.91,'iron')
            box(0,-1,4.36,4.6,.08,.08,'iron')
        else:
            panel(0,6.05,.34,.59,'iron')
    for z in ([.9,3.75] if i>=2 else [.9]):
        for x in (-a*.51,a*.51):
            window(x,z,d,back=True)
    for side in (-1,1):
        wing = i>=4 or (i==3 and side==1)
        for z in ([.9,3.75] if i>=2 and (not wing or i==5) else [.9]):
            for y in (d*.3,d*.7):
                x = side*(a+(3.25 if wing else 0))
                window(x,z,y,side)
    for s in ([1] if i==3 else [-1,1] if i>=4 else []):
        b = a+3.25
        low = 5.72 if i==5 else 3.04
        x = s*(a+1.625)
        body(x,3.25,low,d)
        left,right = sorted([s*a,s*b])
        l,r = (low+1.2,low) if s==1 else (low,low+1.2)
        gable(left,right,s*a,low,1.2,d)
        roof(left-.12,right+.12,l+.073,r+.073,d)
        window(x,.85)
        if i==5:
            window(x,3.68)
    if i==3:
        for x in (a+.28,a+2.97):
            box(x,-1.3,0,.14,.14,2.72,'wood')
        for j in range(6):
            box(a+.22+j*.56,-.73,2.68,.21,1.62,.12,'wood')
        box(a+1.6,-1.29,2.52,3.12,.16,.16,'wood')
    return module('House %02d'%(i+1)),d,h,door

houses = [house(i) for i in range(6)]
# Clip both cutouts inside the masonry, before the inner edge at x=-.93.
for c,y in [('leaf',-.155),('flower',-.17)]:
    left,right = -2.965,-.99
    end = (right-left)/2.35
    face([(left,y,0),(right,y,0),(right,y,3.56),(left,y,3.56)],c,
         [(0,0),(end,0),(end,1),(0,1)])
flowers = module('Bougainvillea')
# Objects are assets in their own right. The exporter detaches them from the
# rectangular building collider and the game seats each on the local slope.
for y in (-.13,.08):
    box(0,y,.435,1.76,.195,.078,'oak')
for x in (-.69,.69):
    box(x,-.14,-.16,.105,.095,.60,'wood')
    box(x,.208,-.16,.122,.11,1.16,'oak')
    box(x,0,.34,.11,.44,.10,'wood')
box(0,.196,.16,1.37,.082,.095,'wood')
for z in (.61,.815):
    box(0,.14,z,1.76,.06,.17,'oak')
bench = module('Bench',1)
for i in range(8):
    for (r,z),(t,h) in zip([(.19,-.08),(.33,.38),(.19,.68)],[(.33,.38),(.19,.68),(.23,.74)]):
        face([(q*cos(j*pi/4),q*sin(j*pi/4),k)
              for j,q,k in [(i,r,z),(i+1,r,z),(i+1,t,h),(i,t,h)]],'pot')
face([(.22*cos(i*pi/4),.22*sin(i*pi/4),.72) for i in range(8)],'iron')
jar = module('Jar',2)
for i in range(3):
    for c,off in [('herb',0),('lavender',.009)]:
        a=i*pi/3
        face([(x*cos(a)+off*sin(a),x*sin(a)-off*cos(a),z)
              for x,z in [(-.72,-.09),(.72,-.09),(.72,1.02),(-.72,1.02)]],c)
bush = module('Lavender',3)
box(0,0,-.33,.42,2.1,1,'stone')
box(0,0,.67,.47,2.15,.095,'light')
wall = module('Low Wall',4)
# Bent wood and overlapping, closed lobes instead of intersecting sprites.
fork = (-.19,0,1.23)
limb((0,0,-.4),fork,.235,.155)
for knee,tip in [((.43,.04,1.97),(1.15,.13,2.46)),
                 ((-.82,.13,1.8),(-1.11,.38,2.18)),
                 ((-.1,-.55,2),(.05,-.89,2.39)),
                 ((.02,.37,2.2),(-.28,.6,3.1))]:
    limb(fork,knee,.143,.093)
    limb(knee,tip,.097,.049)

def crown(x,y,z,w,d,h,shade):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm,subdivisions=2,radius=1)
    for vertex in bm.verts:
        u,v,t = vertex.co
        vertex.co = (x+w*u,y+d*v,z+h*t+.097*sin(u*4+v*5+x))
    for f in bm.faces:
        face([tuple(v.co) for v in f.verts],shade)
    bm.free()

crown(-1.03,.22,2.32,1.05,1.06,.66,'olive_dark')
crown(1.03,.14,2.55,1.04,1.01,.71,'olive')
crown(.06,-.85,2.44,1.18,.85,.67,'olive')
crown(-.32,.56,2.99,1.26,.98,.79,'olive_lit')
crown(.35,-.18,3.21,1.04,.98,.68,'olive_lit')
tree = module('Olive Tree',5)
for angle in (0,pi/3,2*pi/3):
    face([(x*cos(angle),x*sin(angle),z)
          for x,z in [(-.57,-.15),(.57,-.15),(.57,.74),(-.57,.74)]],'herb')
sage = module('Rosemary',6)

box(1.46,3,-1,.64,.68,2.7,'plaster')
box(1.46,3,1.7,.68,.72,.24,'wood')
box(1.46,3,1.94,.83,.88,.15,'tile')
chimney = module('Chimney')

group = bpy.data.node_groups.new('WR · Farmhouse','GeometryNodeTree')
group.is_modifier = True
group.asset_mark()
interface = group.interface
interface.new_socket(name='Geometry',in_out='OUTPUT',socket_type='NodeSocketGeometry')
interface.new_socket(name='Geometry',in_out='INPUT',socket_type='NodeSocketGeometry')
def control(name,kind,value,low=None,high=None):
    item = interface.new_socket(name=name,in_out='INPUT',socket_type='NodeSocket'+kind)
    if low is not None:
        item.min_value,item.max_value = low,high
    item.default_value = value

control('Model','Int',5,1,6)
for name in ['Width','Depth','Height']:
    control(name,'Float',1,.8,1.25)
control('Bougainvillea','Bool',True)
# Retire Socket_7 without renumbering linked modifiers in existing maps.
retired = interface.new_socket(name='Reserved',in_out='INPUT',socket_type='NodeSocketBool')
control('Chimney','Bool',True)
interface.remove(retired)
finishes = {'Facade':'wall','Shutters':'shutter','Flowers':'flower','Roof Tiles':'tile'}
for name,key in finishes.items():
    control(name,'Material',palette[key])

control('Garden','Bool',True)
control('Seed','Int',37,0,1000000)

def node(kind,x,y):
    n = group.nodes.new(kind)
    n.location = x,y
    return n

def wire(socket,target):
    group.links.new(socket,target)

def inputs(x,y):
    n = node('NodeGroupInput',x,y)
    return n.outputs

def info(obj,x,y):
    n = node('GeometryNodeObjectInfo',x,y)
    n.inputs['Object'].default_value = obj
    return n.outputs['Geometry']

def choose(kind,values,x,y):
    n = node('GeometryNodeIndexSwitch',x,y)
    n.data_type = kind
    while len(n.index_switch_items)<7:
        n.index_switch_items.new()
    wire(inputs(x-240,y+400)['Model'],n.inputs[0])
    for j,val in enumerate(values,1):
        if kind=='GEOMETRY':
            wire(info(val,x-460,y-j*260),n.inputs[j+1])
        else:
            n.inputs[j+1].default_value = val
    return n.outputs[0]

def move(geo,coords,x,y):
    n = node('GeometryNodeTransform',x,y)
    wire(geo,n.inputs[0])
    vec = node('ShaderNodeCombineXYZ',x-200,y-160)
    for j,c in enumerate(coords):
        if isinstance(c,(float,int)):
            vec.inputs[j].default_value = c
        else:
            wire(c,vec.inputs[j])
    wire(vec.outputs[0],n.inputs['Translation'])
    return n.outputs[0]

join = node('GeometryNodeJoinGeometry',300,50)
wire(choose('GEOMETRY',[h[0] for h in houses],-300,1900),join.inputs[0])
dx = choose('FLOAT',[h[3] for h in houses],-950,-420)
top = choose('FLOAT',[h[2] for h in houses],-950,-1310)
for i,obj in [(0,flowers),(2,chimney)]:
    y = -500-i*500
    geo = move(info(obj,-740,y),[dx,0,0] if i<2 else [0,0,top],-230,y)
    sw = node('GeometryNodeSwitch',40,y)
    sw.input_type = 'GEOMETRY'
    wire(inputs(-200,y+220)[obj.name],sw.inputs[0])
    wire(geo,sw.inputs[2])
    wire(sw.outputs[0],join.inputs[0])
def random_value(key,x,y):
    if isinstance(key,int):
        # A geometry switch needs a single value rather than a per-face field.
        noise = node('ShaderNodeTexWhiteNoise',x,y)
        noise.noise_dimensions = '2D'
        pair = node('ShaderNodeCombineXYZ',x-200,y)
        pair.inputs[1].default_value = key
        wire(inputs(x-440,y-220)['Seed'],pair.inputs[0])
        wire(pair.outputs[0],noise.inputs['Vector'])
        return noise.outputs['Value']
    rand = node('FunctionNodeRandomValue',x,y)
    rand.data_type = 'FLOAT'
    wire(key,rand.inputs['ID'])
    wire(inputs(x-240,y-230)['Seed'],rand.inputs['Seed'])
    return next(s for s in rand.outputs if s.enabled)

def compare(op,a,b,x,y):
    n = node('FunctionNodeCompare',x,y)
    n.data_type = 'FLOAT'
    n.operation = op
    for socket,value in zip(n.inputs,[a,b]):
        if isinstance(value,(int,float)):
            socket.default_value = value
        else:
            wire(value,socket)
    return n.outputs[0]

def either(kind,cond,no,yes,x,y):
    n = node('GeometryNodeSwitch',x,y)
    n.input_type = kind
    wire(cond,n.inputs[0])
    for socket,value in zip(list(n.inputs)[1:3],[no,yes]):
        if isinstance(value,(int,float)):
            socket.default_value = value
        elif value is not None:
            wire(value,socket)
    return n.outputs[0]

garden = node('GeometryNodeJoinGeometry',-200,-2400)
# Coordinates relative to the front wall before centring the house.
for j,(asset,offsets,out,prob) in enumerate([
        (bench,[-1.42,2.9,1.9,-1.85,4.35,4.35],.62,.78),
        (jar,[2.2,-1.52,-1.6,1.62,1.72,1.72],.55,.65),
        (bush,[-2.5,-3.85,-2.36,5.75,-4.8,-4.8],1.22,1),
        (wall,[-3.3,-4.96,-3.22,-3.55,-6.56,-6.56],1.87,.55),
        (tree,[-4.5,-6.2,-4.55,-4.65,-7.65,-7.65],.52,.62),
        (sage,[2.8,4.35,2.81,-2.83,5.84,5.84],.66,.86)]):
    y = -2300-j*720
    u = choose('FLOAT',offsets,-1570,y)
    placed = move(info(asset,-1550,y+280),[u,-out,0],-1110,y+280)
    include = compare('LESS_THAN',random_value(101+j,-1180,y),prob,-900,y)
    wire(either('GEOMETRY',include,None,placed,-420,y),garden.inputs[0])
wire(either('GEOMETRY',inputs(-170,-2790)['Garden'],None,garden.outputs[0],60,-2480),join.inputs[0])

# Keep the selected pair of leaves at each window. State zero is ordinary mesh.
def attribute(name,x,y):
    attr = node('GeometryNodeInputNamedAttribute',x,y)
    attr.data_type = 'INT'
    attr.inputs['Name'].default_value = name
    return attr.outputs[0]

draw = random_value(attribute('window_id',-1100,3090),-820,3090)
pick = node('ShaderNodeMath',-580,3080)
pick.operation = 'MULTIPLY_ADD'
wire(draw,pick.inputs[0])
pick.inputs[1].default_value = 3
pick.inputs[2].default_value = 1
floor_node = node('ShaderNodeMath',-380,3080)
floor_node.operation = 'FLOOR'
wire(pick.outputs[0],floor_node.inputs[0])
state = attribute('shutter_state',-380,2760)
wrong = compare('NOT_EQUAL',state,floor_node.outputs[0],-120,3030)
selected = compare('GREATER_THAN',state,0,-120,2750)
reject = node('FunctionNodeBooleanMath',100,2900)
reject.operation = 'AND'
wire(wrong,reject.inputs[0])
wire(selected,reject.inputs[1])
delete = node('GeometryNodeDeleteGeometry',350,2450)
delete.domain = 'FACE'
wire(join.outputs[0],delete.inputs[0])
wire(reject.outputs[0],delete.inputs[1])
geo = move(delete.outputs[0],[0,choose('FLOAT',[-h[1]/2 for h in houses],250,-650),0],780,50)
scale = node('GeometryNodeTransform',1030,50)
vec = node('ShaderNodeCombineXYZ',800,-470)
settings = inputs(550,-420)
for j,name in enumerate(['Width','Depth','Height']):
    wire(settings[name],vec.inputs[j])
wire(vec.outputs[0],scale.inputs['Scale'])
wire(geo,scale.inputs[0])
geo = scale.outputs[0]
for j,(name,key) in enumerate(finishes.items()):
    x = 1320+j*300
    n = node('GeometryNodeReplaceMaterial',x,50)
    n.inputs[1].default_value = palette[key]
    wire(inputs(x-60,-230)[name],n.inputs[2])
    wire(geo,n.inputs[0])
    geo = n.outputs[0]
wire(geo,node('NodeGroupOutput',2610,50).inputs[0])
for n in group.nodes:
    if n.type=='GROUP_INPUT':
        for s in n.outputs:
            s.hide = not s.is_linked

for i in range(6):
    obj = bpy.data.objects.new('Farmhouse %02d'%(i+1),bpy.data.meshes.new('Base'))
    scene.collection.objects.link(obj)
    obj.location = ((i%3-1)*16, (1-i//3)*22,0)
    mod = obj.modifiers.new('Farmhouse','NODES')
    mod.node_group = group
    for k,v in {'Model':i+1,'Seed':76 if i==4 else 71+i,'Bougainvillea':i in (2,4),'Chimney':i in (1,5),
                'Facade':palette['plaster' if i==3 else 'wall'],
                'Shutters':palette[['shutter','blue','red','blue','shutter','shutter'][i]]}.items():
        mod.properties.inputs[interface.items_tree[k].identifier]['value'] = v
    if i==4:
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
# Keep the presentation rig local to the catalogue, outside the linked group.
scene.render.engine = 'CYCLES'
scene.cycles.samples = 8
scene.render.resolution_x = 1800
scene.render.resolution_y = 1080
scene.world = bpy.data.worlds.new('Sky')
scene.world.color = (.72,.72,.72)
camera = bpy.data.objects.new('View',bpy.data.cameras.new('View'))
scene.collection.objects.link(camera)
camera.location = (11,-60,54)
camera.rotation_euler = (Vector((0,11,3))-camera.location).to_track_quat('-Z','Y').to_euler()
camera.data.type = 'ORTHO'
camera.data.ortho_scale = 54
scene.camera = camera
sun = bpy.data.objects.new('Sun',bpy.data.lights.new('Sun','SUN'))
scene.collection.objects.link(sun)
sun.rotation_euler = (.73,-.48,-.4)
sun.data.energy = 3.6
sun.data.angle = .14
box(0,0,-.2,150,150,.2,'cream')
floor = module('Ground')
scene.collection.objects.link(floor)
parts.objects.unlink(floor)
bpy.context.view_layer.update()
for helper in (floor,sun,camera):
    helper.hide_set(True)
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space = area.spaces.active
        space.shading.type = 'MATERIAL'
        space.overlay.show_overlays = False
        view = space.region_3d
        view.view_location = (0,11,3)
        view.view_distance = 42
        view.view_rotation = Vector((-.18,1,-.8)).to_track_quat('-Z','Y')
        view.view_perspective = 'ORTHO'
    if area.type=='PROPERTIES':
        area.spaces.active.context = 'MODIFIER'
bpy.context.preferences.filepaths.save_version = 0
dest = Path('scenery/architecture/mediterranean/Farmhouse.blend').resolve()
bpy.ops.wm.save_as_mainfile(filepath=str(dest),compress=True)
