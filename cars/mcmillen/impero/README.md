# Impero geometry review

Run these commands from this directory. The generator replaces the editable scene and GLB, so save manual Blender edits separately before rebuilding.

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b -t 2 --python-exit-code 1 -P build.py
python3 check.py
npm run dev -- --host 127.0.0.1 --port 5194
```

Open [the viewer](http://127.0.0.1:5194/cars/mcmillen/impero/) and [the comparison](http://127.0.0.1:5194/cars/mcmillen/impero/fit.html). Toggle the baseline, inspect the largest offsets, then compare the complete silhouettes with the overlay slider. Inspect both three-quarter views for occlusions and intersections. Check the door perimeter and remove the kit to inspect the base panels.

The checker reads the Blender export directly (flat translated mesh nodes with indexed triangles). It intersects projected triangles with fixed scanlines at manually traced reference positions. Coordinates are relative to the 1774 × 270 crop starting at row 540 of design.png. The signs in the console are positive towards the right or down. The side and plan use a 4.30 m length. The front uses 1.33 m height. These scales match viewer.js. Keep the calibration and traces fixed between passes.

The checker validates the 5000 triangle budget and writes measurements.json for fit.html. v4.json stores the original projection. To inspect an archived GLB without changing the report, pass its path to check.py. An absent intersection receives a 25 px penalty in console diagnostics and prevents report generation. The mean is an in-sample fit, with each point weighted equally. It does not evaluate visibility, shading, panel gaps, or perspective views.
