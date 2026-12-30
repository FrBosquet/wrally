"""Adds "Pegar al terreno", "Poner puente" and "Poner túnel" to the right-click menu of the road points in Blender.

The first lowers or raises points back to the terrain, which they follow again in
the game. The others lay a bridge or dig a tunnel between two points. A copy lives
inside scenery/Valle.blend, where Blender registers it on load.
"""
import bmesh
import bpy
from mathutils import Vector
from mathutils.geometry import interpolate_bezier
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


class SpanBetweenPoints:
    """Adds the modifier of a bridge or a tunnel, from the first selected point to the last."""
    bl_options = {'REGISTER', 'UNDO'}

    @classmethod
    def poll(cls, context):
        obj = context.object
        return context.mode == 'EDIT_CURVE' and cls.group in bpy.data.node_groups and any(
            m.type == 'NODES' and m.node_group and m.node_group.name == 'Carretera' for m in obj.modifiers)

    def execute(self, context):
        obj = context.object
        points = obj.data.splines[0].bezier_points
        chosen = [i for i, p in enumerate(points) if p.select_control_point]
        if len(chosen) < 2:
            self.report({'WARNING'}, f'Selecciona el punto donde empieza el {self.group.lower()} y el punto donde acaba')
            return {'CANCELLED'}
        # Metres from the start of the road to each point.
        along = [0]
        for a, b in zip(points, points[1:]):
            line = interpolate_bezier(a.co, a.handle_right, b.handle_left, b.co, 200)
            along.append(along[-1] + sum((q - p).length for p, q in zip(line, line[1:])))
        start, end = along[chosen[0]], along[chosen[-1]]
        group = bpy.data.node_groups[self.group]
        mod = obj.modifiers.new(self.group, 'NODES')
        mod.node_group = group
        for item in group.interface.items_tree:
            if item.name in ('Posición', 'Largo'):
                value = (start + end) / 2 if item.name == 'Posición' else end - start
                getattr(mod.properties.inputs, item.identifier).value = value
        obj.update_tag()
        return {'FINISHED'}


class CURVE_OT_lay_bridge(SpanBetweenPoints, bpy.types.Operator):
    bl_idname = 'curve.lay_bridge'
    bl_label = 'Poner puente'
    bl_description = 'Pone un puente entre los puntos seleccionados de la carretera'
    group = 'Puente'


class CURVE_OT_dig_tunnel(SpanBetweenPoints, bpy.types.Operator):
    bl_idname = 'curve.dig_tunnel'
    bl_label = 'Poner túnel'
    bl_description = 'Pone un túnel entre los puntos seleccionados de la carretera'
    group = 'Túnel'


def draw(self, context):
    self.layout.operator(CURVE_OT_glue_to_terrain.bl_idname, icon='SNAP_FACE')
    self.layout.operator(CURVE_OT_lay_bridge.bl_idname, icon='MOD_ARRAY')
    self.layout.operator(CURVE_OT_dig_tunnel.bl_idname, icon='CURVE_NCIRCLE')
    self.layout.separator()


def register():
    # Running the script again replaces the entry instead of adding another.
    menu = bpy.types.VIEW3D_MT_edit_curve_context_menu
    old = bpy.app.driver_namespace.pop('wrally_road_menu', None)
    if old:
        menu.remove(old)
    bpy.utils.register_class(CURVE_OT_glue_to_terrain)
    bpy.utils.register_class(CURVE_OT_lay_bridge)
    bpy.utils.register_class(CURVE_OT_dig_tunnel)
    menu.prepend(draw)
    bpy.app.driver_namespace['wrally_road_menu'] = draw


def unregister():
    old = bpy.app.driver_namespace.pop('wrally_road_menu', None)
    if old:
        bpy.types.VIEW3D_MT_edit_curve_context_menu.remove(old)
    bpy.utils.unregister_class(CURVE_OT_dig_tunnel)
    bpy.utils.unregister_class(CURVE_OT_lay_bridge)
    bpy.utils.unregister_class(CURVE_OT_glue_to_terrain)


if __name__ == '__main__':
    register()
