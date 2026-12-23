"""Export a saved car scene to GLB. Run through `npm run export-car`."""
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import car_paint

scene, out = sys.argv[sys.argv.index("--") + 1:]
# Opening the scene here raises on failure. Blender would otherwise carry on
# with its default scene.
bpy.ops.wm.open_mainfile(filepath=scene)
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_apply=True)

# Blender exports Closest with nearest mipmaps. Force base-level NEAREST for
# minification too. Both values have four digits, so the chunk length holds.
glb = Path(out)
data = glb.read_bytes()
end = 20 + int.from_bytes(data[12:16], "little")
header = data[:end].replace(b'"minFilter":9984', b'"minFilter":9728')
glb.write_bytes(header + data[end:])

# The game tints the paint, so the materials that wear it must be marked.
car_paint.finish(Path(scene).parent, glb)
