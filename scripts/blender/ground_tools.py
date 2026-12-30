"""Adds the "Suelo" tab to the sidebar of the 3D view, to paint the ground of the valley.

Each button starts painting **Relieve** with one kind of ground, stored as a colour
in its attribute "Suelo". A copy lives inside scenery/Valle.blend, where Blender
registers it on load.
"""
import bpy

# Linear colours, as different from each other as possible: export_valley.py and the
# modifier "Suelos" take the nearest one.
GROUNDS = {
    'Automático': (.293, .325, .092),
    'Hierba': (.06, .45, .05),
    'Arena': (.85, .62, .22),
    'Roca': (.11, .11, .14),
    'Tierra': (.42, .11, .03),
    'Pedregal': (.5, .53, .62),
}
PREFIX = 'Suelo · '  # of the materials that show each ground in Object Mode
HINTS = {
    'Automático': 'Borra lo pintado: hierba, con arena y roca solo junto al mar',
    'Hierba': 'Hierba también donde la costa pondría arena o roca',
    'Arena': 'Arena suelta. Frena el coche y no crece nada',
    'Roca': 'Roca viva en capas. No crece nada',
    'Tierra': 'Tierra desnuda, con pinos y piedras pero sin hierba',
    'Pedregal': 'Piedra suelta, con pinos y piedras pero sin hierba',
}


class WRALLY_OT_paint_ground(bpy.types.Operator):
    bl_idname = 'wrally.paint_ground'
    bl_label = 'Pintar suelo'
    bl_options = {'REGISTER'}

    ground: bpy.props.EnumProperty(items=[(name, name, HINTS[name]) for name in GROUNDS])

    @classmethod
    def description(cls, context, properties):
        return HINTS[properties.ground]

    @classmethod
    def poll(cls, context):
        relief = bpy.data.objects.get('Relieve')
        return relief and 'Suelo' in relief.data.color_attributes and context.mode in ('OBJECT', 'SCULPT')

    def execute(self, context):
        relief = bpy.data.objects['Relieve']
        if context.mode == 'OBJECT':
            bpy.ops.object.select_all(action='DESELECT')
            relief.select_set(True)
            context.view_layer.objects.active = relief
            bpy.ops.object.mode_set(mode='SCULPT')
        elif context.object != relief:
            self.report({'WARNING'}, 'Sal antes del modo Sculpt')
            return {'CANCELLED'}
        layers = relief.data.color_attributes
        layers.active_color = layers['Suelo']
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
    bl_label = 'Pintar suelo'
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = 'Suelo'

    def draw(self, context):
        column = self.layout.column()
        column.scale_y = 1.4
        for name in GROUNDS:
            material = bpy.data.materials.get(PREFIX+name)
            icon = material.preview_ensure().icon_id if material else 0
            column.operator(WRALLY_OT_paint_ground.bl_idname, text=name, icon_value=icon).ground = name
        if context.mode == 'SCULPT':
            self.layout.operator('object.mode_set', text='Terminar', icon='CHECKMARK').mode = 'OBJECT'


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
