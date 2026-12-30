"""Adds the "Ground" tab to the sidebar of the 3D view, to paint the ground of the valley.

Each button starts painting **Relief** with one kind of ground, stored as a colour
in its attribute "Ground". A copy lives inside scenery/Valley.blend, where Blender
registers it on load.
"""
import bpy

# Linear colours, as different from each other as possible: export_valley.py and the
# modifier "Grounds" take the nearest one.
GROUNDS = {
    'Automatic': (.293, .325, .092),
    'Grass': (.06, .45, .05),
    'Sand': (.85, .62, .22),
    'Rock': (.11, .11, .14),
    'Earth': (.42, .11, .03),
    'Scree': (.5, .53, .62),
}
PREFIX = 'Ground · '  # of the materials that show each ground in Object Mode
HINTS = {
    'Automatic': 'Erases the paint: grass, with sand and rock only beside the sea',
    'Grass': 'Grass, also where the coast would have sand or rock',
    'Sand': 'Loose sand. It slows the car down and nothing grows',
    'Rock': 'Bare rock in layers. Nothing grows',
    'Earth': 'Bare earth, with pines and boulders but no grass',
    'Scree': 'Loose stones, with pines and boulders but no grass',
}


class WRALLY_OT_paint_ground(bpy.types.Operator):
    bl_idname = 'wrally.paint_ground'
    bl_label = 'Paint Ground'
    bl_options = {'REGISTER'}

    ground: bpy.props.EnumProperty(items=[(name, name, HINTS[name]) for name in GROUNDS])

    @classmethod
    def description(cls, context, properties):
        return HINTS[properties.ground]

    @classmethod
    def poll(cls, context):
        relief = bpy.data.objects.get('Relief')
        return relief and 'Ground' in relief.data.color_attributes and context.mode in ('OBJECT', 'SCULPT')

    def execute(self, context):
        relief = bpy.data.objects['Relief']
        if context.mode == 'OBJECT':
            bpy.ops.object.select_all(action='DESELECT')
            relief.select_set(True)
            context.view_layer.objects.active = relief
            bpy.ops.object.mode_set(mode='SCULPT')
        elif context.object != relief:
            self.report({'WARNING'}, 'Leave Sculpt Mode first')
            return {'CANCELLED'}
        layers = relief.data.color_attributes
        layers.active_color = layers['Ground']
        bpy.ops.wm.tool_set_by_id(name='builtin.brush')
        bpy.ops.brush.asset_activate(asset_library_type='ESSENTIALS',
            relative_asset_identifier='brushes/essentials_brushes-mesh_sculpt.blend/Brush/Paint Hard')
        sculpt = context.tool_settings.sculpt
        brush, shared = sculpt.brush, sculpt.unified_paint_settings
        # Whole colours up to the edge of the brush, without blending two grounds.
        brush.use_unified_strength = False
        brush.strength = brush.hardness = 1
        brush.curve_distance_falloff_preset = 'CONSTANT'
        brush.use_pressure_strength = False
        brush.color = shared.color = GROUNDS[self.ground]
        return {'FINISHED'}


class VIEW3D_PT_wrally_ground(bpy.types.Panel):
    bl_label = 'Paint Ground'
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = 'Ground'

    def draw(self, context):
        column = self.layout.column()
        column.scale_y = 1.4
        for name in GROUNDS:
            material = bpy.data.materials.get(PREFIX+name)
            icon = material.preview_ensure().icon_id if material else 0
            column.operator(WRALLY_OT_paint_ground.bl_idname, text=name, icon_value=icon).ground = name
        if context.mode == 'SCULPT':
            self.layout.operator('object.mode_set', text='Finish', icon='CHECKMARK').mode = 'OBJECT'


def register():
    # Running the script again replaces the panel instead of failing.
    for name in ('WRALLY_OT_paint_ground', 'VIEW3D_PT_wrally_ground'):
        old = getattr(bpy.types, name, None)
        if old:
            bpy.utils.unregister_class(old)
    bpy.utils.register_class(WRALLY_OT_paint_ground)
    bpy.utils.register_class(VIEW3D_PT_wrally_ground)


def unregister():
    bpy.utils.unregister_class(VIEW3D_PT_wrally_ground)
    bpy.utils.unregister_class(WRALLY_OT_paint_ground)


if __name__ == '__main__':
    register()
