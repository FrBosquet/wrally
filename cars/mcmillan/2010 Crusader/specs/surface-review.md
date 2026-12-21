# McMillan 2010 Crusader

Open `models/index.html` to inspect the current car, master lines and measurements. The GLB and Blender scene use the same generator. The rear quarter uses two longitudinal bands and an integrated deck lip. The front lamp has recessed optics and an adjacent inlet. The rear lamps use a wrapped texture.

For an isolated rebuild, copy the car folder outside the repository. From its models directory run `WRALLY_ROOT=/path/to/wrally sh generate` with the repository's npm dependencies installed, Blender 5.3, Python 3 and ImageMagick. Set BLENDER to the executable if needed. The script regenerates the guide preview, scene, GLB, textures, section reports, measurements and local HTML viewers.

The current visual model still has reference discrepancies. Of 911 measured points, 194 exceed two pixels. The largest deviation is 29.8 pixels at the side projection of the headlight. The guide review has 24 unresolved conflicts. The independent measurement report does not imply strict acceptance by check.py. See flow.json and valence.json for the scoped rear-quarter checks.
