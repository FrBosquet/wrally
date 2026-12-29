"""Generate the linked Valle hay barn and its catalogue from the repository root."""
from math import sin, cos, pi
from pathlib import Path
import sys

import bpy
from mathutils import Vector

sys.path.insert(0,str(Path(__file__).parent))
from mediterranean import box, face, module, panel, scene
from porch_ao import bake_surfaces

# Local -Y faces the road. Both roof variants retain the old driveable boundary.
cx, left, right = -2.43,-7.52,2.66
floor, loft, eaves = .38,3.98,5.47
front, back = -4.08,4.52
limit = 4.9998

def beam(a,b,w,c='wood',depth=None):
    a,b = Vector(a),Vector(b)
    axis = (b-a).normalized()
    u = axis.cross(Vector((0,1,0) if abs(axis.y)<.99 else (1,0,0))).normalized()
    v = axis.cross(u)
    corners = [u*i*w/2+v*j*(depth or w)/2 for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    face([a+t for t in reversed(corners)],c)
    face([b+t for t in corners],c)
    for i,t in enumerate(corners):
        s = corners[i-1]
        face([a+s,a+t,b+t,b+s],c)

def roof(x,z,u,h,a,b,cap_left=True,cap_right=True):
    # Closed eaves, with the rows of tiles following the fall of the roof.
    for dz,c in [(0,'tile'),(-.14,'stone')]:
        pts=[(x,a,z+dz),(u,a,h+dz),(u,b,h+dz),(x,b,z+dz)]
        face(pts if not dz else pts[::-1],c)
    for y in (a,b):
        face([(x,y,z-.14),(u,y,h-.14),(u,y,h),(x,y,z)],'wood')
    for px,pz,cap in [(x,z,cap_left),(u,h,cap_right)]:
        if not cap:
            continue
        for i in range(2):
            lo,hi = a+(b-a)*i/2,a+(b-a)*(i+1)/2
            face([(px,lo,pz-.14),(px,hi,pz-.14),(px,hi,pz),(px,lo,pz)],'wood')

box(cx,.22,-3.3,10.18,8.6,3.68,'stone')
box(5.09,.22,-3.3,4.86,8.6,3.68,'stone')
box(cx,-4.32,-1.7,4.24,.48,1.98,'stone')
box(cx,-4.77,-1.7,4.48,.42,1.81,'stone')
# Deep recesses behind the sliding gates, the hayloft and the lean-to.
box(cx,1.34,floor,10.18,6.36,eaves-floor,'wall')
for s in (-1,1):
    box(cx+s*3.47,-2.96,floor,3.24,2.24,eaves-floor,'wall')
    box(cx+s*1.94,-4.17,floor,.2,.24,3.41,'wood')
    for i in range(3):
        panel(cx+s*(3.25+.41*i),2.52,.15,.87,'shadow',-4.104)
    for j in range(6):
        x=cx+s*(j+.5)*.84
        box(x,-4.38,eaves+1.98-.375*abs(x-cx)-.32,.15,1.08,.2,'wood')
box(cx,-2.98,loft-.21,3.7,2.28,.21,'wood')
box(cx,-4.25,loft-.29,4.66,.35,.29,'grey_oak')
box(cx,-4.46,3.69,6.19,.083,.086,'iron')
for y in (front,back):
    face([(left,y,eaves),(right,y,eaves),(cx,y,7.44)],'wall')
    if y==front:
        # The opening stops at the tie beam, below the gable.
        box(cx,-4.16,eaves-.08,5.44,.2,.19,'wood')
        for s in (-1,1):
            beam((cx+s*1.83,-4.18,4.83),(cx+s*1.28,-4.18,5.43),.12)
            box(cx+s*1.8,-4.16,loft,.14,.19,1.45,'oak')
            for i in range(3):
                panel(cx+s*(.55+i*.44),5.86,.18,.51-.09*i,'shadow',-4.115)
        box(cx,-4.23,6.17,.23,1.45,.23,'wood')
        box(cx,-4.83,5.86,.15,.15,.32,'iron')
    else:
        for x in (-5.85,cx,.99):
            panel(x,2,1.08,1.4,'pane',4.55)
for y in (-2.15,.42,2.99):
    face([(left-.03,y+t,2.02+z) for t,z in [(-.55,0),(.55,0),(.55,1.36),(-.55,1.36)]],'pane')
# A narrow boarded ridge hides the join between roof planes.
roof(-7.98,5.42,cx,7.62,-limit,limit,cap_right=False)
roof(cx,7.62,3.12,5.42,-limit,limit,cap_left=False)
for y in (-2.49,2.49):
    box(cx,y,7.57,.23,4.98,.14,'tile')
# The open shed has braced posts and a shorter stone rear wall.
box(5.1,3.97,floor,4.88,1.1,2.36,'wall')
for y in (-3.82,.15,3.25):
    box(7.21,y,floor,.26,.26,2.47,'wood')
    box(7.21,y,.36,.44,.44,.39,'stone')
    beam((7.21,y,2.01),(6.37,y,3.06),.16)
    beam((2.61,y,4.42),(7.81,y,2.69),.18)
    if y<0:
        beam((7.21,y,2.01),(7.21,y+.8,2.81),.14)
for y in (-2.21,2.2):
    box(7.21,y,2.68,.22,4.4,.22,'wood')
    box(4.79,y,3.49,.18,4.4,.21,'wood')
# A stepped tile edge and a short exposed rafter at the corner.
for i,lip in enumerate((4.63,4.59,4.65,4.55,4.58,4.49,4.54,4.32,4.23)):
    x=2.58+i*.6
    roof(x,4.74-i*.2,x+.6,4.54-i*.2,-lip,4.62,i==0,i==8)
structure=module('Pajar · estructura')

def covered(poly):
    x,y,z = poly.center
    if abs(z-floor)<.001 and poly.normal.z>.9 and poly.area>30:
        return True
    if z<floor or z>eaves:
        return False
    return (abs(x-cx)<1.86 and -4.1<y< -1.82) or (x>=2.65 and y<3.45 and z<4.6)

bake_surfaces(structure,'pajar',covered)

def bale(x,y,z,dark=False):
    # Clipped corners and two bands of twine.
    w,d,h=.59,.42,.55
    outline=[(-w+.07,0),(w-.07,0),(w,.07),(w,h-.07),(w-.07,h),(-w+.07,h),(-w,h-.07),(-w,.07)]
    shade='straw_dark' if dark else 'straw'
    for s in (-1,1):
        face([(x+a,y+s*d,z+b) for a,b in outline],shade)
    for i,(a,b) in enumerate(outline):
        u,v=outline[i-1]
        face([(x+u,y-d,z+v),(x+a,y-d,z+b),(x+a,y+d,z+b),(x+u,y+d,z+v)],shade)
    for s in (-1,1):
        u=x+s*.32
        panel(u,z+.055,.038,h-.11,'wood',y-d-.012)
        face([(u+t,y+k,z+h+.009) for t,k in [(-.019,-d),(.019,-d),(.019,d),(-.019,d)]],'wood')

for j,count in enumerate((3,2)):
    for i in range(count):
        bale((i-(count-1)/2)*1.19,0,.554*j,(j+i)%2==1)
stack=module('Balas de paja')
bale(0,0,0,True)
single=module('Bala suelta')

def doors(worn):
    for s in (-1,1):
        center=cx+s*(1.02 if not worn else 1.94)
        for i in range(8):
            if worn and s==1 and i==2:
                continue
            h=3.22-(.24*(i%3) if worn else 0)
            x=center+(i-3.5)*.25
            box(x,-4.32,3.65-h,.242,.11,h,'faded' if worn or i%3==0 else 'plank')
        for z in (.94,3.21):
            box(center,-4.42,z,1.98,.105,.17,'wood')
        beam((center-s*.89,-4.42,1.1),(center+s*.89,-4.42,3.22),.15,'wood',.087)
        for t in (-1,1):
            box(center+t*.74,-4.45,3.49,.105,.085,.29,'iron')
        box(center-s*.81,-4.431,1.68,.105,.13,.34,'iron')
    if worn:
        panel(-6.48,.06,2.1,3.93,'leaf',-4.19)
        panel(1.47,.12,1.99,2.33,'leaf',-4.21)
        for i in range(8):
            x=3.32+i*.46
            beam((x,-.4,floor),(x+.12*sin(i),-.4,1.19+.23*sin(i*3)),.42,'grey_oak',.09)
        box(4.91,-.32,.75,3.82,.12,.17,'wood')
    return module('Portones desvencijados' if worn else 'Portones cerrados')

closed,open_gate = doors(False),doors(True)

# Coopers' hoops, oak staves and the iron-bound cart wheel.
def barrel():
    profile=[(.35,0),(.38,.13),(.39,.21),(.425,.51),(.39,.83),(.38,.91),(.35,1.04)]
    def point(i,r,z):
        return r*cos(i*pi/6),r*sin(i*pi/6),z
    for i in range(12):
        for j,((a,z),(b,h)) in enumerate(zip(profile,profile[1:])):
            face([point(i,a,z),point(i+1,a,z),point(i+1,b,h),point(i,b,h)],
                 'iron' if j in (1,4) else 'oak' if i%2 else 'grey_oak')
    face([point(i,.35,1.04) for i in range(12)],'oak')
    return module('Barril')
cask=barrel()

def wheel_point(i,r,y):
    return r*cos(i*pi/8),y,.79+r*sin(i*pi/8)
for i in range(16):
    for r,t,y,k,c in [(.79,.79,-.08,.08,'iron'),(.665,.665,.08,-.08,'wood'),
                      (.665,.79,-.08,-.08,'oak'),(.79,.665,.08,.08,'wood')]:
        face([wheel_point(i,r,y),wheel_point(i+1,r,y),wheel_point(i+1,t,k),wheel_point(i,t,k)],c)
    if i%2==0:
        beam(wheel_point(i,.08,0),wheel_point(i,.69,0),.067,'oak')
box(0,0,.68,.22,.35,.22,'wood')
wheel=module('Rueda de carro')
for i in range(4):
    x=.093*(i-1.5)
    box(x,0,0,.028,.05,.38,'iron')
box(0,0,.38,.35,.05,.06,'iron')
beam((0,0,.41),(.31,.19,2.01),.059,'oak')
fork=module('Horca')
for i in range(3):
    a=pi*i/3
    face([(x*cos(a),x*sin(a),z) for x,z in [(-.74,-.08),(.74,-.08),(.74,.87),(-.74,.87)]],'dry')
grass=module('Hierba seca')
# The two outdoor clumps have separate ground anchors in Valle.
verge=[]
for i in range(2):
    obj=grass.copy()
    obj.data=grass.data.copy()
    grass.users_collection[0].objects.link(obj)
    tag=obj.data.attributes.new('prop_id','INT','FACE')
    for f in tag.data:
        f.value=7+i
    verge.append(obj)

group=bpy.data.node_groups.new('WR · Pajar','GeometryNodeTree')
group.is_modifier=True
group.asset_mark()
wire=group.links.new
def node(kind,x,y):
    n=group.nodes.new(kind)
    n.location=(x,y)
    return n

def socket(name,kind,direction='INPUT'):
    return group.interface.new_socket(name=name,in_out=direction,socket_type='NodeSocket'+kind)
socket('Geometry','Geometry','OUTPUT')
socket('Geometry','Geometry')
for name in ['Abandonado','Paja','Utensilios','Vegetación']:
    socket(name,'Bool').default_value=name!='Abandonado'
offset=socket('Desnivel','Float')
offset.min_value,offset.max_value=-.5,2.5
join=node('GeometryNodeJoinGeometry',620,0)

def attach(obj,locations,control=None,reverse=False):
    row=-420*len(join.inputs[0].links)
    info=node('GeometryNodeObjectInfo',-450,row)
    info.inputs['Object'].default_value=obj
    source=info.outputs['Geometry']
    if obj!=structure and obj not in verge:
        obj.asset_mark()
    if control:
        gate=node('GeometryNodeSwitch',-200,row)
        gate.input_type='GEOMETRY'
        wire(node('NodeGroupInput',-650,row).outputs[control],gate.inputs[0])
        wire(source,gate.inputs[1 if reverse else 2])
        source=gate.outputs[0]
    for i,p in enumerate(locations):
        tr=node('GeometryNodeTransform',30+i%3*190,row-i*370)
        tr.inputs['Translation'].default_value=p
        wire(source,tr.inputs['Geometry'])
        wire(tr.outputs[0],join.inputs[0])

attach(structure,[(0,0,0)])
attach(closed,[(0,0,0)],'Abandonado',True)
attach(open_gate,[(0,0,0)],'Abandonado')
attach(stack,[(cx,-3.49,loft),(4.83,-1.34,floor)],'Paja')
attach(single,[(cx-.72,-2.61,floor),(3.89,-2.24,floor)],'Paja')
attach(cask,[(6.46,-2.44,floor),(6.11,-3.27,floor)],'Utensilios')
attach(wheel,[(3.48,-3.84,floor)],'Utensilios')
attach(fork,[(6.94,-4.08,floor)],'Utensilios')
attach(grass,[(7.13,-3.42,floor),(3.03,-3.41,floor)],'Vegetación')
for obj,x in zip(verge,(-6.62,.96)):
    attach(obj,[(x,-4.26,0)],'Vegetación')
height=node('ShaderNodeCombineXYZ',600,-310)
wire(node('NodeGroupInput',380,-360).outputs['Desnivel'],height.inputs['Z'])
move=node('GeometryNodeTransform',850,0)
wire(height.outputs[0],move.inputs['Translation'])
wire(join.outputs[0],move.inputs[0])
wire(move.outputs[0],node('NodeGroupOutput',1100,0).inputs[0])
master=bpy.data.objects.new('Pajar',bpy.data.meshes.new('Base'))
scene.collection.objects.link(master)
modifier=master.modifiers.new('Pajar','NODES')
modifier.node_group=group

scene.render.engine='CYCLES'
scene.cycles.samples=4
scene.render.resolution_x,scene.render.resolution_y=1060,640
scene.world=bpy.data.worlds.new('Cielo')
scene.world.color=(.91,.91,.92)
bpy.ops.object.camera_add(location=(9,-28,11))
scene.camera=bpy.context.object
scene.camera.rotation_euler=(Vector((0,-.3,3.55))-scene.camera.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.light_add(type='SUN',rotation=(.82,.38,.16))
bpy.context.object.data.energy=3
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,0))
sand=bpy.data.materials.new('Tierra')
sand.use_nodes=True
sand.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.51,.35,.17,1)
bpy.context.object.data.materials.append(sand)
bpy.ops.object.select_all(action='DESELECT')
master.select_set(True)
bpy.context.view_layer.objects.active=master
scene.view_settings.view_transform='Standard'
scene.render.filepath='//Pajar.png'
bpy.context.preferences.filepaths.save_version=0
dest=Path('scenery/architecture/mediterranean/Pajar.blend').resolve()
bpy.ops.wm.save_as_mainfile(filepath=str(dest),compress=True)
bpy.ops.render.render(write_still=True)
for name,value in [('Abandonado',True),('Paja',False),('Utensilios',False)]:
    modifier.properties.inputs[group.interface.items_tree[name].identifier]['value']=value
master.update_tag()
scene.render.filepath='//Pajar-abandonado.png'
bpy.ops.render.render(write_still=True)
