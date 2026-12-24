"""Export the inside of a building as one GLB: flat colours and the named spots."""
import sys

import bpy

out, *spots = sys.argv[sys.argv.index('--') + 1:]
for name in spots:
    if name not in bpy.data.objects or bpy.data.objects[name].type != 'EMPTY':
        raise ValueError(f'Falta el vacío "{name}" que marca un punto de la escena')

deps = bpy.context.evaluated_depsgraph_get()
sources = [o for o in bpy.context.scene.objects if o.type == 'MESH' and not o.hide_render]
if not sources:
    raise ValueError('La escena no tiene mallas')
# One mesh for the whole room draws each material once. The .blend is not saved.
parts = []
for obj in sources:
    if not obj.material_slots or any(slot.material is None for slot in obj.material_slots):
        raise ValueError(f'{obj.name}: falta un material')
    mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(deps), depsgraph=deps)
    mesh.transform(obj.matrix_world)
    if obj.matrix_world.determinant() < 0:
        mesh.flip_normals()
    part = bpy.data.objects.new(obj.name, mesh)
    bpy.context.collection.objects.link(part)
    parts.append(part)
bpy.ops.object.select_all(action='DESELECT')
for part in parts:
    part.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
room = bpy.context.view_layer.objects.active
room.name = 'interior'
for name in spots:
    bpy.data.objects[name].select_set(True)
room.data.calc_loop_triangles()
print(f'{len(sources)} objetos, {len(room.data.loop_triangles)} triángulos, {len(room.data.materials)} materiales')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_yup=True,
                          export_normals=False, export_texcoords=False, export_animations=False)
