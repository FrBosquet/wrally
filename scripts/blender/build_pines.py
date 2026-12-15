"""Build three reusable stone pines with bent trunks and tiered crowns."""
from math import cos, sin, tau
from pathlib import Path
from random import Random

import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
out = Path(__file__).resolve().parents[2] / "public/models/pines.glb"
out.parent.mkdir(parents=True, exist_ok=True)


def pine(index, lean, spread, height):
    rng = Random(485 + index)
    verts, colors, faces = [], [], []

    def ring(points, rgb, variation):
        ids = []
        for point in points:
            ids.append(len(verts))
            verts.append(point)
            light = rng.uniform(1-variation, 1+variation)
            colors.append(tuple(v*light/255 for v in rgb) + (1,))
        return ids

    def connect(a, b):
        for i in range(len(a)):
            faces.append((a[i-1], a[i], b[i], b[i-1]))

    def wood(path, sides):
        last = None
        for j, (centre, radius) in enumerate(path):
            tangent = (path[min(j+1,len(path)-1)][0]-path[max(j-1,0)][0]).normalized()
            axis = tangent.orthogonal().normalized() if last is None else tangent.cross(axis.cross(tangent)).normalized()
            other = tangent.cross(axis)
            points = [centre+radius*(axis*cos(tau*i/sides)+other*sin(tau*i/sides)) for i in range(sides)]
            current = ring(points, (105,68,46), .24)
            if last:
                connect(last,current)
            last = current

    def crown(origin, width, depth, phase):
        count = 8
        angles = [tau*i/count+phase+rng.uniform(-.13,.13) for i in range(count)]
        radii = [rng.uniform(.83,1.14) for _ in angles]
        last = None
        for z, size, tint in [(-.55,.51,(45,63,38)),(-.18,1,(70,90,35)),
                              (.43,.84,(107,125,43)),(.78,.42,(139,148,55))]:
            points = [origin+Vector((cos(a)*r*size*width,sin(a)*r*size*width*.91,
                                     (z+rng.uniform(-.15,.15))*depth)) for a,r in zip(angles,radii)]
            current = ring(points,tint,.14)
            if last:
                connect(last,current)
            else:
                faces.append(tuple(reversed(current)))
            last = current
        faces.append(tuple(last))

    fork = Vector((lean*.56,.12,height*.5))
    peak = Vector((lean,0,height))
    wood([(Vector((0,0,-.8)),.52),(Vector((-.12,.04,.5)),.39),
          (Vector((.12,-.15,height*.28)),.32),(fork,.28),
          (Vector((lean*.68,.32,height*.77)),.2),(peak,.095)],8)
    for i in range(6):
        a = i*tau/6+rng.uniform(-.28,.28)
        outward = Vector((cos(a),sin(a),0))*spread*rng.uniform(.49,.73)
        end = peak+outward-Vector((0,0,rng.uniform(.35,1.72)))
        base = fork.lerp(peak,rng.uniform(-.03,.32))
        bend = base.lerp(end,.64)+outward*.16-Vector((0,0,.4))
        wood([(base,.16),(bend,.112),(end,.06)],4)
        crown(end,spread*rng.uniform(.42,.64),rng.uniform(1.05,1.53),a)
    crown(peak,spread*.68,1.64,.3)
    mesh = bpy.data.meshes.new("Pine")
    mesh.from_pydata(verts,[],faces)
    attr = mesh.color_attributes.new(name="Color",type="BYTE_COLOR",domain="POINT")
    for item,color in zip(attr.data,colors):
        item.color_srgb = color
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    mesh.update()
    obj = bpy.data.objects.new("Pine"+str(index),mesh)
    bpy.context.collection.objects.link(obj)
    print(obj.name,sum(len(f)-2 for f in faces),"triangles")


pine(0,1.45,3.8,7.4)
pine(1,-.65,4.55,6.35)
pine(2,2.1,3.45,8.65)
bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB",
                          export_vertex_color="ACTIVE", export_materials="NONE")
