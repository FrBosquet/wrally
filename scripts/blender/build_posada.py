"""Generate the three-arch inn, including the linked modifier and reusable props."""
from math import sin, cos, pi
from pathlib import Path
import sys

import bpy
import bmesh
from mathutils import Vector

sys.path.insert(0,str(Path(__file__).parent))
from mediterranean import box, face, limb, module, panel, scene
from porch_ao import bake

# Blender -Y faces the road. Keep the old 12.96 x 10.0098 m collision footprint.
floor, spring, deck = .8, 2.64, 4.12
front, rear = -4.1, 4.02
box(0,-.04,-2.1,12,8.12,2.9,'stone')
face([(-5.54,-3.6,deck),(-5.54,-2.14,deck),(5.54,-2.14,deck),(5.54,-3.6,deck)],'stone')
box(0,-5.325,-.2,3.54,.37,.64,'stone')
box(0,-4.95,.1,3.4,.38,.52,'light')
box(0,-4.43,.16,3.3,.66,.64,'stone')

# The central door and the two windows sit at the back of a walkable-depth loggia.
box(0,.94,floor,12,6.16,deck-floor,'wall')
for s in (-1,1):
    box(s*5.77,-2.87,floor,.46,1.46,deck-floor,'wall')
    panel(3.84*s,1.51,1.28,1.61,'light',-2.17)
    panel(3.84*s,1.63,1.04,1.34,'pane',-2.21)
    box(3.84*s,-2.27,1.5,1.43,.34,.11,'sandstone')
    box(1.05*s,-2.24,floor,.23,.22,2.68,'light')
box(0,-2.24,3.48,2.33,.22,.21,'sandstone')
panel(0,floor,1.88,2.68,'door',-2.18)
# Recessed arch openings, with alternating cut stone and a projecting key.
for x,r in [(-3.85,1.49),(0,1.64),(3.85,1.49)]:
    def arc(i,t,y):
        a = i*pi/11
        return (x+(r+t)*cos(a),y,spring+(1.1+t)*sin(a))
    for i in range(11):
        j = i+1
        y = -4.19 if i==5 else -4.14
        shade = 'plaster' if i==5 else 'sandstone' if i%2 else 'light'
        face([arc(i,0,y),arc(i,.29,y),arc(j,.29,y),arc(j,0,y)],shade)
        face([arc(i,0,-3.6),arc(i,0,y),arc(j,0,y),arc(j,0,-3.6)],'reveal')
        face([arc(i,.29,y),arc(i,.29,front),arc(j,.29,front),arc(j,.29,y)],'stone')
        if i==5:
            for k in (i,j):
                face([arc(k,0,y),arc(k,.29,y),arc(k,.29,-4.14),arc(k,0,-4.14)],'stone')
    for y,t in [(front,.29),(-3.6,0)]:
        edge=[arc(i,t,y) for i in range(12)]
        face([*edge,(edge[-1][0],y,deck),(edge[0][0],y,deck)],'light')
for x,w in [(-5.67,.66),(-2,.72),(2,.72),(5.67,.66)]:
    box(x,-3.85,floor,w,.5,spring-floor,'wall')
    box(x,-3.86,floor,w+.09,.63,.24,'sandstone')
    box(x,-3.86,spring-.19,w+.11,.65,.19,'light')
    if abs(x)>5:
        edge=6 if x>0 else -6
        face([(edge,front,spring),(edge,-3.6,spring),(edge,-3.6,deck),(edge,front,deck)],'wall')
    for y,t in [(front,.29),(-3.6,0)]:
        width = w-2*t
        center=x
        if abs(x)>5:
            width=w-t
            center+=t/2*(1 if x>0 else -1)
        panel(center,spring,width,deck-spring,'wall',y)

# Limewash above the arcade. Split panels to crop the fine plaster patch at real scale.
for y in (front,rear):
    for x in (-3,3):
        panel(x,deck,6,3.63,'plaster',y)
for x in (-6,6):
    for a,b in [(front,0),(0,rear)]:
        face([(x,a,deck),(x,b,deck),(x,b,7.75),(x,a,7.75)],'plaster')
        face([(x,a,7.75),(x,b,7.75),(x,0,9.33)],'light')
    for y in (-2.03,1.98):
        for z in (1.66,5.15):
            for d,w,h,c in [(.031,1.28,1.57,'light'),(.069,1.04,1.34,'pane')]:
                u=x+d*(1 if x>0 else -1)
                face([(u,y-w/2,z),(u,y+w/2,z),(u,y+w/2,z+h),(u,y-w/2,z+h)],c)
for x in (-3.82,0,3.82):
    panel(x,4.27,1.54,2.38,'sandstone',-4.14)
    panel(x,4.27,1.28,2.2,'pane',-4.18)
    for s in (-1,1):
        a=x+s*.65
        b=a+s*(.56 if x*s>=0 else .44)
        face([(a,-4.21,4.29),(b,-4.43,4.29),(b,-4.43,6.49),(a,-4.21,6.49)],'pine')
    panel(x,7.03,.47,.39,'wood',-4.16)
    for z in (1.6,5.14):
        panel(x,z,1.04,1.34,'pane',4.07)

# Timber balcony, corbels and projecting eaves.
for x in (-2.9075,2.9075):
    box(x,-4.64,deck,5.815,1.23,.17,'oak')
for x in (-5.53,-2,2,5.53):
    box(x,-4.58,3.98,.17,1.26,.14,'wood')
    limb((x,-4.05,3.51),(x,-4.94,4.07),.09,.09)
for i in range(31):
    x=5.6*(i/15-1)
    w=.12 if i%5==0 else .058
    box(x,-5.14,4.29,w,w,.94,'wood')
for x in (-2.85,2.85):
    box(x,-5.14,5.23,5.7,.15,.105,'oak')
for x in (-5.6,5.6):
    box(x,-4.6,5.23,.12,.92,.105,'oak')
    for y in (-4.44,-4.79):
        box(x,y,4.29,.065,.065,.94,'wood')
for y in (-4.64,4.4998):
    for i in range(13):
        box(i-6,y*.935,7.48,.135,.53,.2,'wood')
    a,b = -6.48,6.48
    for dz,c in [(0,'tile'),(-.16,'stone')]:
        pts=[(a,y,7.65+dz),(a,0,9.42+dz),(b,0,9.42+dz),(b,y,7.65+dz)]
        face(pts if (y>0)==(dz==0) else pts[::-1],c)
    for x in (a,b):
        face([(x,y,7.49),(x,0,9.26),(x,0,9.42),(x,y,7.65)],'wood')
    for x in (-3.24,3.24):
        panel(x,7.49,6.48,.16,'wood',y)
box(3.6,.59,8.48,.72,.69,1.91,'wall')
box(3.6,.59,10.39,.83,.8,.14,'wood')
box(3.6,.59,10.53,.91,.86,.12,'tile')
house=module('Posada · Edificio')
bake(house,floor,deck,front)

# These objects have their origins at the base for reuse outside the assembly.
for s in (-1,1):
    for y,h in ((-.17,.46),(.17,.95)):
        box(.74*s,y,0,.1,.1,h,'wood')
box(0,0,.46,1.8,.46,.085,'oak')
for z in (.65,.86):
    box(0,.11,z,1.8,.08,.14,'oak')
bench=module('Banco de la galería')
box(0,0,.73,.85,.82,.08,'oak')
for s in (-1,1):
    for y in (-.31,.31):
        box(.32*s,y,0,.07,.07,.73,'wood')
    x=s*.86
    box(x,0,.43,.45,.46,.07,'oak')
    for y in (-.17,.17):
        for t in (-1,1):
            box(x+t*s*.19,y,0,.057,.057,.92 if t==1 else .43,'wood')
    box(x+s*.19,0,.82,.061,.41,.13,'oak')
# Striped table runner draped over the front edge.
box(0,-.015,.81,.45,.87,.02,'cream')
panel(0,.48,.45,.35,'cream',-.45)
for z in (.51,.58):
    panel(0,z,.45,.031,'red',-.456)
table=module('Mesa y sillas')
box(0,0,.09,.24,.24,.35,'glass')
for s in (-1,1):
    for t in (-1,1):
        box(.122*s,.122*t,.08,.024,.024,.36,'iron')
for z in (.04,.44):
    box(0,0,z,.31,.31,.05,'iron')
box(0,.18,.49,.065,.54,.06,'iron')
lamp=module('Farol')

def cluster(p,d,c):
    bm=bmesh.new()
    bmesh.ops.create_icosphere(bm,subdivisions=1,radius=1)
    for f in bm.faces:
        face([tuple(a+b*t for a,b,t in zip(p,d,v.co)) for v in f.verts],c)
    bm.free()

branches=[(0,0,-.5),(-.17,.02,1.32),(.11,0,2.1),(-.04,-.23,3.33),(.21,-.78,4.36),
          (1.42,-.8,4.74),(2.65,-.81,4.86),(3.24,-.8,5.15)]
for i,(a,b) in enumerate(zip(branches,branches[1:])):
    limb(a,b,.14-i*.016,.124-i*.016)
limb(branches[4],(.06,.06,6.3),.075,.03)
for i,(x,y,z) in enumerate([(-.08,-.24,2.91),(.25,-.36,3.44),(-.12,-.55,3.84),
                             (.12,-.84,4.25),(.57,-.85,4.66),(.04,-.26,5),(.16,0,5.54),(.0,.13,5.99),(.23,.18,6.31),
                             (1.16,-.84,4.79),(1.72,-.84,4.61),(2.27,-.82,4.96),
                             (2.78,-.84,4.91),(3.22,-.8,5.16)]):
    cluster((x,y,z),(.47,.27,.39),'moss' if i%3 else 'olive')
    cluster((x+.28,y-.08,z+.21),(.31,.22,.28),'olive_lit')
    if i in (1,4,6,8,11):
        cluster((x,y-.16,z-.35),(.132,.12,.22),'grape')
vine=module('Parra')

group=bpy.data.node_groups.new('WR · Posada','GeometryNodeTree')
group.is_modifier=True
group.asset_mark()
def socket(name,kind,direction='INPUT'):
    return group.interface.new_socket(name=name,in_out=direction,socket_type='NodeSocket'+kind)
socket('Geometry','Geometry','OUTPUT')
socket('Geometry','Geometry')
def node(kind,x,y):
    n=group.nodes.new(kind)
    n.location=(x,y)
    return n
wire=group.links.new
join=node('GeometryNodeJoinGeometry',400,0)
def attach(obj,x=0,y=0,z=0):
    row=-410*len(join.inputs[0].links)
    info=node('GeometryNodeObjectInfo',-350,row)
    info.inputs['Object'].default_value=obj
    source=info.outputs['Geometry']
    if obj!=house:
        obj.asset_mark()
        socket(obj.name,'Bool').default_value=True
        sw=node('GeometryNodeSwitch',-90,row)
        sw.input_type='GEOMETRY'
        wire(node('NodeGroupInput',-550,row).outputs[obj.name],sw.inputs[0])
        wire(source,sw.inputs[2])
        move=node('GeometryNodeTransform',130,row)
        move.inputs['Translation'].default_value=(x,y,z)
        wire(sw.outputs[0],move.inputs[0])
        source=move.outputs[0]
    wire(source,join.inputs[0])
attach(house)
attach(bench,-3.84,-2.64,floor)
attach(table,3.82,-2.98,floor)
attach(vine,-5.63,-4.38,0)
attach(lamp,1.22,-2.58,2.19)
offset=socket('Desnivel','Float')
offset.min_value,offset.max_value=-.5,1.5
height=node('ShaderNodeCombineXYZ',420,-240)
wire(node('NodeGroupInput',200,-210).outputs[offset.name],height.inputs['Z'])
move=node('GeometryNodeTransform',650,0)
wire(height.outputs[0],move.inputs['Translation'])
wire(join.outputs[0],move.inputs[0])
wire(move.outputs[0],node('NodeGroupOutput',900,0).inputs[0])
master=bpy.data.objects.new('Posada',bpy.data.meshes.new('Base'))
scene.collection.objects.link(master)
master.modifiers.new('Posada','NODES').node_group=group

scene.render.engine='CYCLES'
scene.cycles.samples=4
scene.render.resolution_x,scene.render.resolution_y=1050,760
scene.world=bpy.data.worlds.new('Cielo')
scene.world.color=(.91,.91,.92)
bpy.ops.object.camera_add(location=(11,-29,12))
scene.camera=bpy.context.object
scene.camera.rotation_euler=(Vector((0,-.3,4.55))-scene.camera.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.light_add(type='SUN',rotation=(.82,.38,.16))
bpy.context.object.data.energy=3
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,.29))
sand=bpy.data.materials.new('Tierra')
sand.use_nodes=True
sand.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.51,.35,.17,1)
bpy.context.object.data.materials.append(sand)
bpy.ops.object.select_all(action='DESELECT')
master.select_set(True)
bpy.context.view_layer.objects.active=master
scene.view_settings.view_transform='Standard'
scene.render.filepath='//Posada.png'
bpy.context.preferences.filepaths.save_version=0
dest=Path('scenery/architecture/mediterranean/Posada.blend').resolve()
bpy.ops.wm.save_as_mainfile(filepath=str(dest),compress=True)
bpy.ops.render.render(write_still=True)
