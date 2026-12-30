"""Build an editable guide and static reference meshes in a fresh background session."""
import json
from pathlib import Path
import sys
import bpy

source, output = map(Path, sys.argv[sys.argv.index("--") + 1:])
if not bpy.app.background or output.exists() or output.suffix != ".blend":
    raise ValueError("Run in background with a new .blend output path")
data = json.loads(source.read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"


def add(name, geometry):
    obj = bpy.data.objects.new(name, geometry)
    scene.collection.objects.link(obj)
    return obj


def grid(name, rows, closed, color):
    width = len(rows[0])
    faces = []
    for i in range(len(rows) if closed else len(rows) - 1):
        for j in range(width - 1):
            a = i * width + j
            b = ((i + 1) % len(rows)) * width + j
            # Road runs forward. Terrain rows run towards negative Blender Y.
            faces.append((a, a+1, b+1, b) if closed else (a, b, b+1, a+1))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(x, -z, y) for row in rows for x, y, z in row], [], faces)
    mesh.update()
    obj = add(name, mesh)
    obj.hide_select = True
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = color
    mesh.materials.append(mat)


rows = data["rows"]
mid = data["halfWidth"]
grid("REF_Road", rows, True, (0.76, 0.39, 0.15, 1))
step = data["spacing"]
grid("REF_Terrain", [[(data["x0"] + j*step, h, data["z0"] + i*step)
                      for j, h in enumerate(line)] for i, line in enumerate(data["heights"])],
     False, (0.18, 0.32, 0.09, 1))
curve = bpy.data.curves.new("Coast", "CURVE")
curve.dimensions = "3D"
line = curve.splines.new("POLY")
line.points.add(len(rows)-1)
line.use_cyclic_u = True
for point, row in zip(line.points, rows):
    x, y, z = row[mid]
    point.co = (x, -z, y, 1)
axis = add("ROAD_Coast", curve)
axis.show_in_front = True
axis["width_m"] = 2 * mid
axis["road_id"] = "coast"
axis.select_set(True)
bpy.context.view_layer.objects.active = axis
add("START", None).location = line.points[0].co.xyz
bpy.ops.wm.save_as_mainfile(filepath=str(output.resolve()))
