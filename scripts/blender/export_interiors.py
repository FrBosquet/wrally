"""Export the inside of each building as one GLB: flat colours and the named spots."""
import json
import os
import sys

import bpy


def export(scene, out, spots):
    if not os.path.exists(scene):
        raise ValueError('falta el archivo')
    bpy.ops.wm.open_mainfile(filepath=os.path.abspath(scene), load_ui=False, use_scripts=False)
    for name in spots:
        if name not in bpy.data.objects or bpy.data.objects[name].type != 'EMPTY':
            raise ValueError(f'falta el vacío "{name}" que marca un punto de la escena')

    deps = bpy.context.evaluated_depsgraph_get()
    sources = [o for o in bpy.context.scene.objects if o.type == 'MESH' and not o.hide_render]
    if not sources:
        raise ValueError('la escena no tiene mallas')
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
    bpy.context.view_layer.objects.active.name = 'interior'
    for name in spots:
        bpy.data.objects[name].select_set(True)
    # Written under another name first, so a failure leaves no file behind.
    draft = out + '.draft.glb'
    bpy.ops.export_scene.gltf(filepath=draft, export_format='GLB', use_selection=True, export_yup=True,
                              export_normals=False, export_texcoords=False, export_animations=False)
    os.replace(draft, out)


with open(sys.argv[sys.argv.index('--') + 1], encoding='utf-8') as file:
    jobs = json.load(file)
for job in jobs:
    try:
        export(job['scene'], job['out'], job['spots'])
    except Exception as error:  # Report every broken room in one go.
        print(f'{job["scene"]}: {error}', file=sys.stderr)
