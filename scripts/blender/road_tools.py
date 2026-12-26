"""Adds "Pegar al terreno" to the right-click menu of the road points in Blender.

The points that it lowers or raises back to the terrain follow it again in the
game. A copy lives inside scenery/Valle.blend, where Blender registers it on load.
"""
import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


class CURVE_OT_glue_to_terrain(bpy.types.Operator):
    bl_idname = 'curve.glue_to_terrain'
    bl_label = 'Pegar al terreno'
    bl_description = 'Devuelve al terreno los puntos seleccionados de la carretera'
    bl_options = {'REGISTER', 'UNDO'}

    @classmethod
    def poll(cls, context):
        return context.mode == 'EDIT_CURVE' and 'Relieve base' in bpy.data.objects

    def execute(self, context):
        # The visible relief has holes at the cuttings. The hidden copy is whole.
        relief = bpy.data.objects['Relieve base']
        mesh = bmesh.new()
        mesh.from_mesh(relief.data)
        mesh.transform(relief.matrix_world)
        tree = BVHTree.FromBMesh(mesh)
        mesh.free()
        count = outside = 0
        for obj in context.objects_in_mode_unique_data:
            to_world, to_local = obj.matrix_world, obj.matrix_world.inverted()
            for spline in obj.data.splines:
                for point in spline.bezier_points:
                    if not point.select_control_point:
                        continue
                    at = to_world @ point.co
                    hit = tree.ray_cast(Vector((at.x, at.y, 1000)), Vector((0, 0, -1)))[0]
                    if not hit:
                        outside += 1
                        continue
                    # Level handles, as in a road that was never raised.
                    ends = [to_world @ p for p in (point.handle_left, point.co, point.handle_right)]
                    left, co, right = (to_local @ Vector((p.x, p.y, hit.z)) for p in ends)
                    point.co, point.handle_left, point.handle_right = co, left, right
                    count += 1
            obj.data.update_tag()
        if outside:
            self.report({'WARNING'}, f'{outside} puntos están fuera del relieve')
        elif not count:
            self.report({'WARNING'}, 'Selecciona antes algún punto de la carretera')
        else:
            self.report({'INFO'}, f'{count} puntos pegados al terreno')
        return {'FINISHED'} if count else {'CANCELLED'}


def draw(self, context):
    self.layout.operator(CURVE_OT_glue_to_terrain.bl_idname, icon='SNAP_FACE')
    self.layout.separator()


def register():
    # Running the script again replaces the entry instead of adding another.
    menu = bpy.types.VIEW3D_MT_edit_curve_context_menu
    old = bpy.app.driver_namespace.pop('wrally_road_menu', None)
    if old:
        menu.remove(old)
    bpy.utils.register_class(CURVE_OT_glue_to_terrain)
    menu.prepend(draw)
    bpy.app.driver_namespace['wrally_road_menu'] = draw


def unregister():
    old = bpy.app.driver_namespace.pop('wrally_road_menu', None)
    if old:
        bpy.types.VIEW3D_MT_edit_curve_context_menu.remove(old)
    bpy.utils.unregister_class(CURVE_OT_glue_to_terrain)


if __name__ == '__main__':
    register()
