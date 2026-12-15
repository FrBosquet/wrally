# Impero geometry review

Run these commands from this directory. The generator replaces the editable scene and GLB, so save manual Blender edits separately before rebuilding.

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b -t 2 --python-exit-code 1 -P build.py
python3 check.py
npm run dev -- --host 127.0.0.1 --port 5194
```

Open [the viewer](http://127.0.0.1:5194/cars/mcmillen/impero/) and [the comparison](http://127.0.0.1:5194/cars/mcmillen/impero/fit.html). Toggle the baseline, inspect the largest offsets, then compare the complete silhouettes with the overlay slider. Inspect both three-quarter views for occlusions and intersections. Check the door perimeter and remove the kit to inspect the base panels.

The checker reads the Blender export directly (flat translated mesh nodes with indexed triangles). It intersects projected triangles with fixed scanlines at manually traced reference positions. Coordinates are relative to the 1774 × 270 crop starting at row 540 of design.png. The signs in the console are positive towards the right or down. The side and plan use a 4.30 m length. The front uses 1.33 m height. These scales match viewer.js. Keep the calibration and traces fixed between passes.

The checker validates the 5000 triangle budget and writes measurements.json for fit.html. The viewer shows V5 through V10 without changing the camera. The v5, v6, v7, v8 and v9 directories preserve the corresponding generator, scene and GLB. The measurement report compares V9 and V10. v4.json is the historical V4 projection.

Run the checker with a GLB argument for a report without writing new measurements. A missing intersection incurs a 25 px penalty in console diagnostics and blocks report generation. The original 170 samples are reported separately from the 19 V6 samples across the B pillar, rear window header and wing. Each point has equal weight within its set. The in-sample error does not measure overall fidelity. For example, extending the tailpipe past the rear bumper changes the lowest point on the rear silhouette.

## V10 spoiler

Seven cross sections follow the rear deck. The lower edges intersect the deck and the recess opens upward between the side plates. The removable spoiler uses 100 triangles, bringing the car to 4999. The original seven plan samples measure the leading edge. Inspect the rear view separately for gaps under the blade.

## V9 spoiler

The removable spoiler uses a curved 12 mm blade with short side plates. Its leading seam sits inside the deck. The spoiler has 98 triangles and the complete car has 4997. The side reference takes priority over the narrower band in the plan view. The original seven plan samples remain unchanged to show this difference.

## V8 surface pass

Keep design.png alongside build.py. The Blender generator uses its bundled NumPy to sample UV detail from the five-view sheet. It packs the nine material textures and studio environment in the blend. The GLB carries the material textures, clearcoat and custom normals. For matching reflections outside the viewer, load studio.hdr as the scene environment. No extra geometry is needed.

The V8 generator checks for 4979 triangles after removing the hood louvers and handle decals. check.py intersects each lateral pane in the GLB with a vertical plane. It checks the signed outward offset of the intermediate glass vertices and edge intersections relative to the chord between the visible upper and lower boundaries. The 24 mm bow in the generator is relative to the full frame. The visible glass covers only part of that span.

Use the version selector to compare silhouettes and the reflections toggle to inspect the HDR lighting on V7 through V10. V5 and V6 retain the original light setup.

V8 bakes the handle into the door texture and averages each 2 × 2 texel block once. Blender, the GLB and the viewer use nearest sampling. The viewer disables mipmaps for V8 through V10.

## Visual checks

- Profile: follow the upper window seals and the roof. Check both ends of the B pillar, its rearward lean, the two screen headers, and the shoulder rolling down towards the tail lights.
- Front: follow the roof corner down the A pillar and the flare into the lower apron. Check that the bumper meets the ridge on both sides.
- Plan: check the clean hood, painted rear header, rounded rear glazing and narrow wing.
- Three-quarter views: verify the two bumper transitions, the visible exhaust, the short spokes and central hub. Hide the wheels to inspect the black wheelhouse returns.
