"""Export the relief, solid-colour meshes, circular forest markers, road curves, yards and water in metres."""
import json
import sys
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HALF, SPACING = 750, 3  # metres from the centre to the edge, and between heights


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


def inputs(mod, names):
    items = mod.node_group.interface.items_tree
    return {item.name: getattr(mod.properties.inputs, item.identifier).value for item in items
            if item.item_type == 'SOCKET' and item.in_out == 'INPUT' and item.name in names}


MATERIALS = {'Piedra': 'stone', 'Hormigón': 'concrete', 'Hierro': 'iron', 'Madera': 'wood'}


def bridges(obj):
    # Each bridge is one more modifier on its road. A hidden one is left out.
    for mod in obj.modifiers:
        if mod.type != 'NODES' or not mod.node_group or mod.node_group.name != 'Puente' or not mod.show_viewport:
            continue
        values = inputs(mod, ('Posición', 'Largo', 'Material', 'Pretil'))
        if values['Material'] not in MATERIALS or values['Pretil'] not in ('Ambos', 'Izquierdo', 'Derecho', 'Ninguno'):
            raise ValueError(f'{obj.name}: elige el material y el pretil del puente')
        middle, half = values['Posición'], values['Largo'] / 2
        yield {'from': round(middle - half, 2), 'to': round(middle + half, 2), 'material': MATERIALS[values['Material']],
               'left': values['Pretil'] in ('Ambos', 'Izquierdo'), 'right': values['Pretil'] in ('Ambos', 'Derecho')}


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
        # Width, surface and own height are inputs of the modifier that previews the road.
        mod = next((m for m in obj.modifiers if m.type == 'NODES' and m.node_group
                    and m.node_group.name == 'Carretera'), None)
        if not mod:
            raise ValueError(f'{obj.name}: falta el modificador Carretera. Duplica una carretera existente')
        values = inputs(mod, ('Ancho', 'Asfalto', 'Altura propia'))
        controls = []
        for i, point in enumerate(points):
            if i:
                controls.append(point.handle_left)
            controls.append(point.co)
            if i < len(points) - 1:
                controls.append(point.handle_right)
        controls = [matrix @ c for c in controls]
        road = dict(id=obj.name, width=round(values['Ancho'], 2),
                    surface='asphalt' if values['Asfalto'] else 'gravel',
                    points=[[round(p.x, 3), round(-p.y, 3)] for p in controls])
        if values['Altura propia']:
            road['heights'] = [round(p.z, 3) for p in controls]
        spans = sorted(bridges(obj), key=lambda bridge: bridge['from'])
        if spans:
            road['bridges'] = spans
        yield road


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


def rivers():
    collection = bpy.data.collections.get('Ríos')
    for obj in collection.all_objects if collection else ():
        splines = obj.data.splines if obj.type == 'CURVE' else ()
        if len(splines) != 1 or splines[0].type != 'BEZIER' or splines[0].use_cyclic_u or len(splines[0].bezier_points) < 2:
            raise ValueError(f'{obj.name}: un río es una sola curva Bézier abierta')
        matrix = obj.matrix_world
        euler = matrix.to_euler()
        if max(abs(euler.x), abs(euler.y), *(abs(s - 1) for s in matrix.to_scale())) > .001:
            raise ValueError(f'{obj.name}: usa solo giro Z y aplica la escala (Ctrl A)')
        mod = next((m for m in obj.modifiers if m.type == 'NODES' and m.node_group and m.node_group.name == 'Río'), None)
        if not mod:
            raise ValueError(f'{obj.name}: falta el modificador Río. Duplica un río existente')
        values = inputs(mod, ('Ancho', 'Fondo'))
        points = splines[0].bezier_points
        controls = [matrix @ c for p in points for c in (p.handle_left, p.co, p.handle_right)][1:-1]
        yield dict(name=obj.name, width=round(values['Ancho'], 2), depth=round(values['Fondo'], 3),
                   points=[[round(p.x, 3), round(-p.y, 3)] for p in controls],
                   heights=[round(p.z, 3) for p in controls], radii=[round(p.radius, 3) for p in points])


def lakes():
    collection = bpy.data.collections.get('Agua')
    flowing = bpy.data.collections.get('Ríos')
    for obj in collection.all_objects if collection else ():
        if flowing and obj.name in flowing.all_objects:
            continue
        if obj.type != 'MESH':
            raise ValueError(f'{obj.name}: se esperaba un rectángulo plano')
        loc, rot, scale = obj.matrix_world.decompose()
        euler = rot.to_euler()
        if max(abs(euler.x), abs(euler.y)) > .001 or min(scale) <= 0:
            raise ValueError(f'{obj.name}: el agua debe estar plana. Usa solo giro Z y escala positiva')
        us, vs, ws = ([v.co[k] for v in obj.data.vertices] for k in (0, 1, 2))
        if len(us) != 4 or max(map(abs, ws)) > .001 or abs(max(us) + min(us)) > .001 or abs(max(vs) + min(vs)) > .001:
            raise ValueError(f'{obj.name}: usa un rectángulo plano con el origen en el centro')
        yield dict(name=obj.name, x=round(loc.x, 3), z=round(-loc.y, 3), angle=round(euler.z, 6),
                   size=[round((max(us) - min(us)) * scale.x, 3), round((max(vs) - min(vs)) * scale.y, 3)],
                   level=round(loc.z, 3))


def relief():
    obj = bpy.data.objects.get('Relieve')
    if not obj or obj.type != 'MESH':
        raise ValueError('Falta la malla Relieve')
    # The preview takes out the cuttings. The game does that itself.
    for mod in obj.modifiers:
        if mod.type == 'NODES' and mod.node_group and mod.node_group.name == 'Desmontes':
            mod.show_viewport = False
    deps = bpy.context.evaluated_depsgraph_get()
    evaluated = obj.evaluated_get(deps)
    mesh = evaluated.to_mesh()
    points = [evaluated.matrix_world @ v.co for v in mesh.vertices]
    tree = BVHTree.FromPolygons(points, [p.vertices[:] for p in mesh.polygons])
    evaluated.to_mesh_clear()
    # Look from above, so that the result does not depend on how the mesh is built.
    count = 2 * HALF // SPACING + 1
    edge = HALF - .001
    for j in range(count):
        for i in range(count):
            x, y = (max(-edge, min(edge, c)) for c in (SPACING * i - HALF, HALF - SPACING * j))
            hit = tree.ray_cast(Vector((x, y, 5000)), Vector((0, 0, -1)))[0]
            if not hit:
                raise ValueError(f'Relieve: no hay suelo en X {x:.0f}, Y {y:.0f}')
            yield round(hit.z, 4)


models, houses = buildings()
data = dict(models=models, houses=houses, forests=list(forests()))
ground = dict(spacing=SPACING, heights=list(relief()))
for path, value in zip(sys.argv[-4:], (data, dict(roads=list(roads()), yards=list(yards())), ground, dict(lakes=list(lakes()), rivers=list(rivers())))):
    Path(path).write_text(json.dumps(value, separators=(',', ':'), allow_nan=False)+'\n')
