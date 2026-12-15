"""Generate the Costa hatchback in metres. Blender +Y is the nose."""
from math import cos, sin, tau
from pathlib import Path
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
out = Path(__file__).resolve().parents[2] / "public/models/costa.glb"
out.parent.mkdir(parents=True, exist_ok=True)
ivory, shade, red = "FFF2D7", "D6C6AE", "E3271D"
black, trim, glass = "15161C", "34333A", "27394A"
silver, ruby, amber = "A8A9AE", "A90915", "FF8416"
vertices, faces, colors = [], [], []


def panel(color, *pts):
    faces.append(tuple(range(len(vertices), len(vertices)+len(pts))))
    vertices.extend(pts)
    colors.extend([tuple(bytes.fromhex(color+"FF"))]*len(pts))


def bridge(a, b, color):
    for i in range(len(a)):
        panel(color, a[i-1], a[i], b[i], b[i-1])


def box(color, x, y, z, w, d, h):
    def ring(height):
        return [(x+i*w/2, y+j*d/2, height) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    lo, hi = ring(z-h/2), ring(z+h/2)
    bridge(lo, hi, color)
    panel(color, *hi)
    panel(color, *reversed(lo))


def finish(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    attr = mesh.color_attributes.new(name="Color", type="BYTE_COLOR", domain="POINT")
    for item, rgba in zip(attr.data, colors):
        item.color_srgb = tuple(v/255 for v in rgba)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    print(name, sum(len(f)-2 for f in faces), "triangles")
    vertices.clear()
    faces.clear()
    colors.clear()


# Octagonal shoulder, inset rocker panels and squared arches.
def belt(w, back, nose, z):
    return [(x,y,z) for x,y in [(-w+.10,back),(w-.10,back),(w,back+.12),
        (w,nose-.16),(w-.12,nose),(-w+.12,nose),(-w,nose-.16),(-w,back+.12)]]


base = belt(.86,-1.96,1.96,.68)
waist = belt(.90,-1.94,1.94,.83)
deck = belt(.84,-1.91,1.89,.92)
bridge(base, waist, ivory)
bridge(waist, deck, ivory)
panel(ivory, *deck)
box(black,0,0,.42,1.29,3.8,.47)
for y, length in [(0,1.66),(-1.79,.32),(1.79,.32)]:
    box(ivory,0,y,.49,1.71,length,.40)
    box(trim,0,y,.31,1.74,length,.11)
for side in [-1,1]:
    box(shade,.87*side,0,.70,.024,1.72,.035)
    box(trim,.87*side,.02,.757,.025,.17,.04)
    for axle in [-1.24,1.24]:
        path = [(-.45,.29),(-.42,.59),(-.26,.77),(.26,.77),(.42,.59),(.45,.29)]
        for (y,z),(yy,zz) in zip(path,path[1:]):
            def lip(t,h):
                return [(side*x,axle+t,h+dz) for x,dz in [(.845,.07),(.965,0),(.965,-.045),(.80,-.045)]]
            bridge(lip(y,z),lip(yy,zz),ivory)
        box(red,side*.825,axle-.39,.226,.255,.042,.32)
    box(black,.91*side,.62,1.01,.22,.115,.118)
    box(silver,.96*side,.559,1.01,.10,.01,.068)

# Glasshouse with distinct pillars and rubber seals.
roof = belt(.68,-1.18,.49,1.36)
sill = belt(.82,-1.78,1.12,.92)
bridge(sill, roof, trim)
for i in [1,3,5,7]:
    def window(u,v):
        return tuple(((1-u)*sill[i-1][k]+u*sill[i][k])*(1-v)
                     +((1-u)*roof[i-1][k]+u*roof[i][k])*v
                     +(.005 if k==2 else 0) for k in range(3))
    for a,b in ([(.09,.39),(.43,.93)] if i in (3,7) else [(.045,.955)]):
        for lo,hi,c in [(.07,.62,glass),(.62,.91,"42566A")]:
            panel(c,window(a,lo),window(b,lo),window(b,hi),window(a,hi))
top = belt(.64,-1.14,.46,1.40)
bridge(roof,top,ivory)
panel(ivory,*top)
box(red,0,-.34,1.401,.37,1.61,.005)
box(red,0,1.505,.924,.37,.77,.007)
box(red,0,-1.85,.924,.37,.14,.006)
box(red,0,-1.96,.77,.37,.052,.28)
box(black,0,-1.935,.93,1.71,.19,.075)
box(trim,0,-1.99,.965,1.72,.08,.04)
for side in [-1,1]:
    box(black,side*.62,-1.99,.697,.442,.06,.225)
    box(ruby,side*.62,-2.023,.70,.4,.018,.18)
    box(amber,side*.77,-2.035,.74,.095,.01,.082)
    box(ivory,side*.48,-2.035,.74,.09,.01,.082)
    box("FF3322",side*.62,-2.035,.65,.36,.01,.052)
    box(black,side*.584,1.958,.695,.47,.06,.22)
    box("FFE5A4",side*.584,1.994,.695,.43,.018,.16)
    for j in range(4):
        box(trim,side*.39,1.31+j*.055,.93,.21,.023,.012)
box(black,0,1.965,.69,.70,.05,.22)
box(black,0,1.97,.426,1.8,.108,.19)
box(black,0,-1.97,.426,1.8,.108,.19)
box(trim,0,-2.026,.49,1.71,.012,.033)
box("F2BB54",0,-1.998,.69,.39,.02,.123)
box(silver,-.56,-1.96,.24,.14,.16,.12)
box(black,-.56,-2.044,.24,.105,.01,.087)
finish("Shell")

# A single reusable wheel, centred at its hub.
def wheel_ring(x,r):
    return [(x,r*cos(i*tau/24),r*sin(i*tau/24)) for i in range(24)]


bridge(wheel_ring(-.10,.315),wheel_ring(.10,.315),"212025")
for side in [-1,1]:
    for x,r,xx,rr,c in [(.10,.315,.12,.286,"27262A"),(.12,.286,.12,.208,black),
                         (.12,.208,.125,.186,ivory),(.125,.186,.105,.172,silver)]:
        bridge(wheel_ring(side*x,r),wheel_ring(side*xx,rr),c)
    panel(trim,*wheel_ring(side*.105,.172))
    for i in range(8):
        def spoke(radius,delta):
            a = i*tau/8+delta
            return (side*.117,radius*cos(a),radius*sin(a))
        panel(ivory,spoke(.03,-.35),spoke(.18,-.135),spoke(.18,.135),spoke(.03,.35))
    panel(ivory,*wheel_ring(side*.12,.063))
finish("Wheel")
bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB",
                          export_vertex_color="ACTIVE", export_materials="NONE")
