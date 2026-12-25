# Car assets

Use `cars/<make>/<YYYY> <Model>/` with a lowercase make and the model's proper spelling, e.g. `cars/rubens/2010 Crusader/`. Quote paths containing spaces.

- `design/` contains the reference sheet, crop metadata, design notes, landmarks and verification page.
- `specs/` contains model configuration, calibration, measurements and their source manifest.
- `specs/paints.json` lists the paints the player can pick for the car. Textures and GLBs keep their paint untinted. `models/paint.json` tells `scripts/car_paint.py` which materials are painted, and every export has to run it. `models/textures/<material>_gap.png` marks the open panel seams, which never reflect light in any car.
- `models/` contains Blender scenes, exports, generators, checkers, textures, previews and viewer files. Run model tools from here.

Fran wants one current design and one current model per car during development.
This also applies when a design or Blender skill suggests archiving iterations.

- Use an isolated temporary directory outside the repository for candidates, rebuilds and comparisons. Keep the active files intact during previews.
- When a replacement is authorized, overwrite the existing paths. Keep one design sheet with its metadata, one Blender scene, one GLB and the inputs and tools needed to reproduce and inspect them.
- Keep the main preview beside the model, additional current renders in `previews/` and external texture inputs in `textures/`. Remove obsolete renders when replacing the model.
- Do not add numbered revision folders, duplicate exports, Blender backups or a previous GLB. Verify the generator, viewer and measurements with only the current files available.
