"""Export solid-colour meshes and circular forest markers in metres."""
import json
import sys
from pathlib import Path

import bpy


def buildings():
    models = []
    instances = []
    deps = bpy.context.evaluated_depsgraph_get()
    for obj in bpy.data.collections['Edificios'].all_objects:
        if obj.type != 'MESH':
            raise ValueError(f'{obj.name}: se esperaba una malla')
        evaluated = obj.evaluated_get(deps)
        mesh = evaluated.to_mesh()
        mesh.calc_loop_triangles()
        points = [[round(x, 4), round(z, 4), round(-y, 4)] for x, y, z in
                  (v.co for v in mesh.vertices)]
        faces = []
        for tri in mesh.loop_triangles:
            slot = tri.material_index
            mat = mesh.materials[slot] if slot < len(mesh.materials) else None
            rgb = mat.diffuse_color[:3] if mat else (.65, .6, .5)
            faces.append([*tri.vertices, *[round(c, 4) for c in rgb]])
        evaluated.to_mesh_clear()
        if not faces:
            raise ValueError(f'{obj.name}: malla vacía')
        model = dict(points=points, faces=faces)
        if model not in models:
            models.append(model)
        loc, rot, scale = evaluated.matrix_world.decompose()
        euler = rot.to_euler()
        if max(abs(euler.x), abs(euler.y)) > .001 or min(scale) <= 0:
            raise ValueError(f'{obj.name}: usa solo giro Z y escala positiva')
        instances.append(dict(name=obj.name, model=models.index(model),
                              x=round(loc.x, 3), z=round(-loc.y, 3), angle=round(euler.z, 6),
                              scale=[round(s, 4) for s in (scale.x, scale.z, scale.y)]))
    return models, instances


def forests():
    for obj in bpy.data.collections['Bosques'].all_objects:
        if obj.type != 'EMPTY':
            raise ValueError(f'{obj.name}: se esperaba un vacío circular')
        loc, _, scale = obj.matrix_world.decompose()
        radius = obj.empty_display_size * scale.x
        if abs(scale.y - scale.x) > .001 or not 1 <= radius <= 400:
            raise ValueError(f'{obj.name}: usa escala uniforme y radio entre 1 y 400 m')
        yield dict(x=round(loc.x, 3), z=round(-loc.y, 3), radius=round(radius, 3))


models, houses = buildings()
data = dict(models=models, houses=houses, forests=list(forests()))
Path(sys.argv[-1]).write_text(json.dumps(data, separators=(',', ':'), allow_nan=False)+'\n')
