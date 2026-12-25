"""Export solid-colour meshes, circular forest markers, road curves and yards in metres."""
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


def roads():
    for obj in bpy.data.collections['Carreteras'].all_objects:
        if obj.type != 'CURVE':
            raise ValueError(f'{obj.name}: se esperaba una curva')
        splines = obj.data.splines
        if len(splines) != 1 or splines[0].type != 'BEZIER' or splines[0].use_cyclic_u:
            raise ValueError(f'{obj.name}: usa una sola curva Bézier abierta por carretera')
        points = splines[0].bezier_points
        if len(points) < 2:
            raise ValueError(f'{obj.name}: necesita al menos dos puntos')
        matrix = obj.matrix_world
        _, rot, scale = matrix.decompose()
        euler = rot.to_euler()
        if max(abs(euler.x), abs(euler.y), *(abs(s - 1) for s in scale)) > .001:
            raise ValueError(f'{obj.name}: usa solo giro Z y aplica la escala (Ctrl A)')
        # Width and surface are inputs of the modifier that previews the road.
        mod = next((m for m in obj.modifiers if m.type == 'NODES' and m.node_group
                    and m.node_group.name == 'Carretera'), None)
        if not mod:
            raise ValueError(f'{obj.name}: falta el modificador Carretera. Duplica una carretera existente')
        inputs = {item.name: getattr(mod.properties.inputs, item.identifier).value
                  for item in mod.node_group.interface.items_tree
                  if item.item_type == 'SOCKET' and item.in_out == 'INPUT' and item.name in ('Ancho', 'Asfalto')}
        controls = []
        for i, point in enumerate(points):
            if i:
                controls.append(point.handle_left)
            controls.append(point.co)
            if i < len(points) - 1:
                controls.append(point.handle_right)
        yield dict(id=obj.name, width=round(inputs['Ancho'], 2),
                   surface='asphalt' if inputs['Asfalto'] else 'gravel',
                   points=[[round(p.x, 3), round(-p.y, 3)] for p in (matrix @ c for c in controls)])


def yards():
    collection = bpy.data.collections.get('Aparcamientos')
    for obj in collection.all_objects if collection else ():
        prefix = 'Aparcamiento '
        if obj.type != 'MESH' or not obj.name.startswith(prefix):
            raise ValueError(f'{obj.name}: se esperaba un rectángulo llamado "{prefix}" y el nombre de un edificio')
        loc, rot, scale = obj.matrix_world.decompose()
        euler = rot.to_euler()
        if max(abs(euler.x), abs(euler.y)) > .001 or min(scale) <= 0:
            raise ValueError(f'{obj.name}: usa solo giro Z y escala positiva')
        us, vs = ([v.co[k] for v in obj.data.vertices] for k in (0, 1))
        if abs(max(us) + min(us)) > .001 or abs(max(vs) + min(vs)) > .001:
            raise ValueError(f'{obj.name}: el origen debe estar en el centro')
        yield dict(building=obj.name[len(prefix):], x=round(loc.x, 3), z=round(-loc.y, 3), angle=round(euler.z, 6),
                   size=[round((max(us) - min(us)) * scale.x, 3), round((max(vs) - min(vs)) * scale.y, 3)])


models, houses = buildings()
data = dict(models=models, houses=houses, forests=list(forests()))
for path, value in zip(sys.argv[-2:], (data, dict(roads=list(roads()), yards=list(yards())))):
    Path(path).write_text(json.dumps(value, separators=(',', ':'), allow_nan=False)+'\n')
