"""Export the relief and its painted ground, building meshes, circular forest markers, road curves, yards and water in metres."""
import json
import runpy
import sys
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HALF, SPACING = 750, 3  # metres from the centre to the edge, and between heights


def extract(mesh, triangles):
    # Reindex each submesh so garden props cannot enlarge the house collider.
    layer = mesh.uv_layers.get('ServiceTentUV')
    atlas = 'service-tent' if layer else 'farmhouse'
    if not layer:
        layer = mesh.uv_layers.get('FarmhouseUV')
    occlusion = mesh.uv_layers.get('PorchUV')
    ao = []
    points, faces, uv, indices = [], [], [], {}
    for tri in triangles:
        if layer:
            for loop in tri.loops:
                uv.extend(round(c, 6) for c in layer.data[loop].uv)
        if occlusion:
            coords = [round(c,6) for loop in tri.loops for c in occlusion.data[loop].uv]
            if any(coords):
                ao.append([len(faces), *coords])
        slot = tri.material_index
        mat = mesh.materials[slot] if slot < len(mesh.materials) else None
        rgb = mat.diffuse_color[:3] if mat else (.65, .6, .5)
        for i in tri.vertices:
            if i not in indices:
                indices[i] = len(points)
                x, y, z = mesh.vertices[i].co
                points.append([round(x,4), round(z,4), round(-y,4)])
        faces.append([*(indices[i] for i in tri.vertices), *[round(c,4) for c in rgb]])
    model = dict(points=points, faces=faces)
    if uv:
        model.update(atlas=atlas, uv=uv)
    if ao:
        model['porchAO'] = ao
    return model


def metric_uv(mesh, scale):
    # At export account for both Geometry Nodes dimensions and object scale.
    # Preserve the orientation (in particular the fall of the roof tiles).
    layer = mesh.uv_layers.get('FarmhouseUV')
    if not layer:
        return
    for polygon in mesh.polygons:
        loops = polygon.loop_indices
        start = layer.data[loops[0]].uv.copy()
        if start.y > .5:
            continue
        def position(i):
            return mesh.vertices[mesh.loops[i].vertex_index].co * scale
        origin = position(loops[0])
        along = (position(loops[1])-origin).normalized()
        across = along.cross(position(loops[-1])-origin).cross(along).normalized()
        direction = layer.data[loops[1]].uv-start
        roof = start.x > .5
        corner = Vector(((264 if roof else 8)/512, 8/512))
        for i in loops:
            delta = position(i)-origin
            u,v = delta.dot(along),delta.dot(across)
            if abs(direction.y)>abs(direction.x):
                u,v = v,u
            if max(u,v)>240*30/512:
                raise ValueError('Face too large for the farmhouse atlas')
            layer.data[i].uv = corner+Vector((u,v))/30


def buildings():
    models, instances, props = [], [], []
    deps = bpy.context.evaluated_depsgraph_get()
    for collection in ('Buildings','Decoration'):
        if collection not in bpy.data.collections:
            continue
        for obj in bpy.data.collections[collection].all_objects:
            if obj.type != 'MESH':
                raise ValueError(f'{obj.name}: expected a mesh')
            evaluated = obj.evaluated_get(deps)
            loc, rot, scale = evaluated.matrix_world.decompose()
            euler = rot.to_euler()
            if max(abs(euler.x), abs(euler.y)) > .001 or min(scale) <= 0:
                raise ValueError(f'{obj.name}: use only Z rotation and a positive scale')
            # Keep vertical placement out of the model key so buildings on different
            # gradients still share vertex and texture buffers.
            lift = 0
            ao_map = 'inn'
            for mod in obj.modifiers:
                if mod.type=='NODES' and mod.node_group and mod.node_group.name.startswith(('WR · Inn','WR · Barn')):
                    if mod.node_group.name.startswith('WR · Barn'):
                        ao_map = 'barn'
                    socket = mod.node_group.interface.items_tree['Ground Offset']
                    lift = mod.properties.inputs[socket.identifier]['value']
            mesh = evaluated.to_mesh()
            mesh.calc_loop_triangles()
            metric_uv(mesh,scale)
            tags = mesh.attributes.get('prop_id')
            groups = {}
            for tri in mesh.loop_triangles:
                key = tags.data[tri.polygon_index].value if tags else 0
                groups.setdefault(key,[]).append(tri)
            if not groups:
                raise ValueError(f'{obj.name}: empty mesh')
            for key, triangles in groups.items():
                model = extract(mesh,triangles)
                if 'porchAO' in model:
                    model['aoMap'] = ao_map
                if lift:
                    for p in model['points']:
                        p[1] = round(p[1]-lift,4)
                prop = key or collection=='Decoration'
                anchor = loc
                if prop:
                    # Each prop sits on the terrain at its own centre.
                    pts = model['points']
                    u,v = [(min(p[i] for p in pts)+max(p[i] for p in pts))/2 for i in (0,2)]
                    anchor = evaluated.matrix_world @ Vector((u,-v,0))
                    for p in pts:
                        p[0],p[2] = round(p[0]-u,4),round(p[2]-v,4)
                if model not in models:
                    models.append(model)
                item = dict(name=obj.name, model=models.index(model),
                            x=round(anchor.x,3), z=round(-anchor.y,3), angle=round(euler.z,6),
                            scale=[round(s,4) for s in (scale.x,scale.z,scale.y)])
                if lift and not prop:
                    item['lift'] = round(lift*scale.z,4)
                if prop:
                    item['kind'] = key
                    props.append(item)
                    continue
                if ao_map=='barn':
                    # The gate is centred on the nave, excluding the lean-to.
                    item['barnGate'] = dict(x=-2.43, z=4.08, seed=round(loc.x*31+loc.y*17))
                for mod in obj.modifiers:
                    if mod.type!='NODES' or not mod.node_group or not mod.node_group.name.startswith('WR · Farmhouse'):
                        continue
                    def get(name):
                        socket = mod.node_group.interface.items_tree[name]
                        return mod.properties.inputs[socket.identifier]['value']
                    if get('Garden'):
                        item['garden'] = dict(seed=get('Seed'),door=get('Width') if get('Model')==1 else 0)
                instances.append(item)
            evaluated.to_mesh_clear()
    return models, instances, props


def forests():
    for obj in bpy.data.collections['Woods'].all_objects:
        if obj.type != 'EMPTY':
            raise ValueError(f'{obj.name}: expected a circular empty')
        loc, _, scale = obj.matrix_world.decompose()
        radius = obj.empty_display_size * scale.x
        if abs(scale.y - scale.x) > .001 or not 1 <= radius <= 400:
            raise ValueError(f'{obj.name}: use a uniform scale and a radius between 1 and 400 m')
        yield dict(x=round(loc.x, 3), z=round(-loc.y, 3), radius=round(radius, 3))


def inputs(mod, names):
    items = mod.node_group.interface.items_tree
    return {item.name: getattr(mod.properties.inputs, item.identifier).value for item in items
            if item.item_type == 'SOCKET' and item.in_out == 'INPUT' and item.name in names}


MATERIALS = {'Stone': 'stone', 'Concrete': 'concrete', 'Iron': 'iron', 'Wood': 'wood'}


FINISHES = {'Stone': 'stone', 'Concrete': 'concrete', 'Bare Rock': 'rock'}


def spans(obj, group):
    # Each bridge or tunnel is one more modifier on its road. A hidden one is left out.
    return [mod for mod in obj.modifiers
            if mod.type == 'NODES' and mod.node_group and mod.node_group.name == group and mod.show_viewport]


def bridges(obj):
    for mod in spans(obj, 'Bridge'):
        values = inputs(mod, ('Position', 'Length', 'Material', 'Parapet'))
        if values['Material'] not in MATERIALS or values['Parapet'] not in ('Both', 'Left', 'Right', 'None'):
            raise ValueError(f'{obj.name}: choose the material and the parapet of the bridge')
        middle, half = values['Position'], values['Length'] / 2
        yield {'from': round(middle - half, 2), 'to': round(middle + half, 2), 'material': MATERIALS[values['Material']],
               'left': values['Parapet'] in ('Both', 'Left'), 'right': values['Parapet'] in ('Both', 'Right')}


def tunnels(obj):
    for mod in spans(obj, 'Tunnel'):
        values = inputs(mod, ('Position', 'Length', 'Finish'))
        if values['Finish'] not in FINISHES:
            raise ValueError(f'{obj.name}: choose the finish of the tunnel')
        middle, half = values['Position'], values['Length'] / 2
        yield {'from': round(middle - half, 2), 'to': round(middle + half, 2), 'finish': FINISHES[values['Finish']]}


def roads():
    for obj in bpy.data.collections['Roads'].all_objects:
        if obj.type != 'CURVE':
            raise ValueError(f'{obj.name}: expected a curve')
        splines = obj.data.splines
        if len(splines) != 1 or splines[0].type != 'BEZIER' or splines[0].use_cyclic_u:
            raise ValueError(f'{obj.name}: use a single open Bézier curve per road')
        points = splines[0].bezier_points
        if len(points) < 2:
            raise ValueError(f'{obj.name}: needs at least two points')
        matrix = obj.matrix_world
        _, rot, scale = matrix.decompose()
        euler = rot.to_euler()
        if max(abs(euler.x), abs(euler.y), *(abs(s - 1) for s in scale)) > .001:
            raise ValueError(f'{obj.name}: use only Z rotation and apply the scale (Ctrl A)')
        # Width, surface and own height are inputs of the modifier that previews the road.
        mod = next((m for m in obj.modifiers if m.type == 'NODES' and m.node_group
                    and m.node_group.name == 'Road'), None)
        if not mod:
            raise ValueError(f'{obj.name}: the Road modifier is missing. Duplicate an existing road')
        values = inputs(mod, ('Width', 'Asphalt', 'Own Height'))
        controls = []
        for i, point in enumerate(points):
            if i:
                controls.append(point.handle_left)
            controls.append(point.co)
            if i < len(points) - 1:
                controls.append(point.handle_right)
        controls = [matrix @ c for c in controls]
        road = dict(id=obj.name, width=round(values['Width'], 2),
                    surface='asphalt' if values['Asphalt'] else 'dirt',
                    points=[[round(p.x, 3), round(-p.y, 3)] for p in controls])
        for key in ('finish', 'shoulder', 'pattern'):
            if key in obj:
                road[key] = obj[key]
        if values['Own Height']:
            road['heights'] = [round(p.z, 3) for p in controls]
        for key, found in (('bridges', bridges(obj)), ('tunnels', tunnels(obj))):
            found = sorted(found, key=lambda span: span['from'])
            if found:
                road[key] = found
        yield road


def yards():
    collection = bpy.data.collections.get('Yards')
    for obj in collection.all_objects if collection else ():
        prefix = 'Yard '
        if obj.type != 'MESH' or not obj.name.startswith(prefix):
            raise ValueError(f'{obj.name}: expected a rectangle named "{prefix}" and the name of a building')
        loc, rot, scale = obj.matrix_world.decompose()
        euler = rot.to_euler()
        if max(abs(euler.x), abs(euler.y)) > .001 or min(scale) <= 0:
            raise ValueError(f'{obj.name}: use only Z rotation and a positive scale')
        us, vs = ([v.co[k] for v in obj.data.vertices] for k in (0, 1))
        if abs(max(us) + min(us)) > .001 or abs(max(vs) + min(vs)) > .001:
            raise ValueError(f'{obj.name}: the origin must be in the centre')
        yield dict(building=obj.name[len(prefix):], x=round(loc.x, 3), z=round(-loc.y, 3), angle=round(euler.z, 6),
                   size=[round((max(us) - min(us)) * scale.x, 3), round((max(vs) - min(vs)) * scale.y, 3)])


def rivers():
    collection = bpy.data.collections.get('Rivers')
    for obj in collection.all_objects if collection else ():
        splines = obj.data.splines if obj.type == 'CURVE' else ()
        if len(splines) != 1 or splines[0].type != 'BEZIER' or splines[0].use_cyclic_u or len(splines[0].bezier_points) < 2:
            raise ValueError(f'{obj.name}: a river is a single open Bézier curve')
        matrix = obj.matrix_world
        euler = matrix.to_euler()
        if max(abs(euler.x), abs(euler.y), *(abs(s - 1) for s in matrix.to_scale())) > .001:
            raise ValueError(f'{obj.name}: use only Z rotation and apply the scale (Ctrl A)')
        mod = next((m for m in obj.modifiers if m.type == 'NODES' and m.node_group and m.node_group.name == 'River'), None)
        if not mod:
            raise ValueError(f'{obj.name}: the River modifier is missing. Duplicate an existing river')
        values = inputs(mod, ('Width', 'Depth'))
        points = splines[0].bezier_points
        controls = [matrix @ c for p in points for c in (p.handle_left, p.co, p.handle_right)][1:-1]
        yield dict(name=obj.name, width=round(values['Width'], 2), depth=round(values['Depth'], 3),
                   points=[[round(p.x, 3), round(-p.y, 3)] for p in controls],
                   heights=[round(p.z, 3) for p in controls], radii=[round(p.radius, 3) for p in points])


def lakes():
    collection = bpy.data.collections.get('Water')
    flowing = bpy.data.collections.get('Rivers')
    for obj in collection.all_objects if collection else ():
        if flowing and obj.name in flowing.all_objects:
            continue
        if obj.type != 'MESH':
            raise ValueError(f'{obj.name}: expected a flat rectangle')
        loc, rot, scale = obj.matrix_world.decompose()
        euler = rot.to_euler()
        if max(abs(euler.x), abs(euler.y)) > .001 or min(scale) <= 0:
            raise ValueError(f'{obj.name}: water must be flat. Use only Z rotation and a positive scale')
        us, vs, ws = ([v.co[k] for v in obj.data.vertices] for k in (0, 1, 2))
        if len(us) != 4 or max(map(abs, ws)) > .001 or abs(max(us) + min(us)) > .001 or abs(max(vs) + min(vs)) > .001:
            raise ValueError(f'{obj.name}: use a flat rectangle with its origin in the centre')
        yield dict(name=obj.name, x=round(loc.x, 3), z=round(-loc.y, 3), angle=round(euler.z, 6),
                   size=[round((max(us) - min(us)) * scale.x, 3), round((max(vs) - min(vs)) * scale.y, 3)],
                   level=round(loc.z, 3))


# In the order of src/valley-soils.ts, with the colours of ground_tools.py.
GROUNDS = list(runpy.run_path(str(Path(__file__).with_name('ground_tools.py')))['GROUNDS'].values())


def grounds(mesh):
    # The nearest colour of the palette, so that a soft brush does no harm.
    layer = mesh.color_attributes.get('Ground')
    if not layer or layer.domain != 'POINT':
        raise ValueError('Relief: the per-vertex colour attribute Ground is missing')
    known = {}
    for item in layer.data:
        color = tuple(item.color[:3])
        if color not in known:
            known[color] = min(range(len(GROUNDS)), key=lambda k: sum((a - b) ** 2 for a, b in zip(color, GROUNDS[k])))
        yield known[color]


def relief():
    obj = bpy.data.objects.get('Relief')
    if not obj or obj.type != 'MESH':
        raise ValueError('The mesh Relief is missing')
    # The preview takes out the cuttings and colours the ground. The game does that itself.
    for mod in obj.modifiers:
        if mod.type == 'NODES' and mod.node_group and mod.node_group.name in ('Cuttings', 'Grounds'):
            mod.show_viewport = False
    deps = bpy.context.evaluated_depsgraph_get()
    evaluated = obj.evaluated_get(deps)
    mesh = evaluated.to_mesh()
    points = [evaluated.matrix_world @ v.co for v in mesh.vertices]
    corners = [p.vertices[:] for p in mesh.polygons]
    tree = BVHTree.FromPolygons(points, corners)
    kinds = list(grounds(mesh))
    evaluated.to_mesh_clear()
    # Look from above, so that the result does not depend on how the mesh is built.
    count = 2 * HALF // SPACING + 1
    edge = HALF - .001
    for j in range(count):
        for i in range(count):
            x, y = (max(-edge, min(edge, c)) for c in (SPACING * i - HALF, HALF - SPACING * j))
            hit, _, face, _ = tree.ray_cast(Vector((x, y, 5000)), Vector((0, 0, -1)))
            if not hit:
                raise ValueError(f'Relief: there is no ground at X {x:.0f}, Y {y:.0f}')
            yield round(hit.z, 4), kinds[min(corners[face], key=lambda k: (points[k].xy - hit.xy).length_squared)]


models, houses, props = buildings()
data = dict(models=models, houses=houses, props=props, forests=list(forests()))
heights, kinds = zip(*relief())
ground = dict(spacing=SPACING, heights=heights, kinds=kinds)
for path, value in zip(sys.argv[-4:], (data, dict(roads=list(roads()), yards=list(yards())), ground, dict(lakes=list(lakes()), rivers=list(rivers())))):
    Path(path).write_text(json.dumps(value, separators=(',', ':'), allow_nan=False)+'\n')
