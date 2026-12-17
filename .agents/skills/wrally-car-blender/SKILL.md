---
name: wrally-car-blender
description: Build, fit, review or revise a modular low-poly WRALLY car in Blender from a wrally-car-design sheet or legacy concept. Use for reproducible Python generators, blend and GLB exports and browser geometry checks. Concept sheet creation alone belongs to wrally-car-design.
---

Work with Fran in Spanish. Write code and documentation in English and product UI in Spanish.

## Establish the reference

Locate cars/<make>/<model>/design.png. Inspect the full sheet and individual crops. Read design.json with positive length_mm, width_mm excluding mirrors, height_mm and views keyed front_3q, rear_3q, top, front, side, rear. Each rectangle is [x,y,width,height] in original pixels from upper left. For legacy art without metadata, measure available crops, recover dimensions from project notes or the existing generator and create a local design.json. Document estimates and absent views. Resolve unknown absolute scale with Fran if no reliable dimension exists. Never fabricate a missing view.

Work in the target directory. Copy missing files from this skill's assets directory. Merge existing work selectively. When revising an older car, migrate its parts.py, generator, check.py and viewer to these grouping and acceptance rules while retaining model-specific checks. Preserve manual scenes and snapshot the complete last approved generator, inputs, review data, HDR and outputs in a fresh version directory before rebuilding. Keep the approved GLB as previous.glb and set previous true in review.json. On first build set false (both measurement columns then show current). Never modify another car as a template.

## Calibrate before modeling

Read [coverage.md](coverage.md) before tracing. Require at least 300 distinct controls across the applicable features and all available orthographic views. Inventory visible features per view before sampling. Set sheetSha256 and coveragePlan. Use the bundled coverage guard, UV projection and per-element report. Author review.json with these fields. Use full-sheet pixels throughout.

- name is the display title, previous a boolean, labels an optional object mapping exact node names to Spanish labels.
- anchors maps each available orthographic view to [originX,originY,pixelsPerMetre]. Locate the projected ground origin halfway along the length and on the centerline. Use the center of the footprint in plan. Compute scale separately from measured bumper span divided by length in metres or roof-to-ground span divided by height. Verify width without mirrors, axle centers and ground. Crop margins are unrelated to scale. Side and top face left, top shows vehicle left above center. Normalize rotated or mirrored art in a working copy and remap rectangles first.
- Define groups, absent, optional uvRects and extended trace modes as specified in coverage.md. For scanlines, traces is an array of [view,label,edge,points,nodePrefix,materialNames]. For top/bottom edges use [x,targetY] points, for left/right use [y,targetX]. Empty string and empty array select all nodes and materials. Trace both exterior extrema and isolated boundaries using exact exported names. Sample roof, corners, nose, tail, lower edges, doors, frames, glazing, arches, grille and wing. Use distinct materials to isolate overlapping surfaces. Freeze samples and calibration across iterations.
- glass contains [nodeName,longitudinalMetres,sideSign,minDistanceFromCenterMetres] per section of lateral Glass material. Use -1 left and +1 right. Choose cuts inside each pane away from posts and exclude opposite or interior geometry. Use [] only when inapplicable.

## Reconcile views before building

Read the feature and station table in design-notes.md when available. Carry over its calibration, priority sources, common dimensions, signed discrepancies and uncertainties. Recheck them against the current sheet. Keep the design span screening separate from the model acceptance limits. Run `python3 check.py --reference` with the calibrated traces and sharedPoints described in coverage.md. Resolve any CONFLICT reported by the reference check before meshing. Cross-check the same feature within each drawing and across all available views. Compare physical coordinates and widths at matching stations. Explain conflicts, choose the controlling source for each coordinate and reproject one common 3D reference before authoring the mesh. Keep raw samples separate from the reconciled construction curves. Resolve genuine tracing mistakes against the artwork and document them. Never move a target or refit an anchor to improve a score.

## Fixed part inventory and budgets

Use one independently hideable object per category in Blender and one mesh node per category in the GLB. **Only the four wheels are individual instances.** Collect both sides and all repeated geometry within their category, including disconnected inserts, materials and UV islands. Call finish once for each category. Keep front and rear bumpers, front and rear doors, front and rear lights, and the rear wing and spoiler in their respective categories. Keep unlisted details on their owning part.

- Mandatory, **5000 exported triangles combined**. Bodywork `Body`, hood `Hood`, bumpers `Bumper_F` and `Bumper_R`, trunk lid or hatch `Tailgate`, both front doors with their windows `Door_F`, wheels `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`, both headlights `Headlight`, all rear lights `Taillight`, all non-door glazing `Glass`, all exhausts `Exhaust`, seatless cabin `Interior`, all seats together `Seat`, chassis `Chassis`, all dampers `Shock` and engine `Engine`.
- Optional, **2000 exported triangles combined**. Separate `Roof` only for convertibles or contrasting roofs, both rear doors and their windows `Door_R` for four- or five-door cars, rear wing `Wing` (alerón), `Splitter`, `Spoiler`, all canards `Canard`, `Diffuser` and `RollCage`. Keep a conventional same-color fixed roof in Body. Ask Fran before deciding any optional inclusion that the concept and existing instructions leave uncertain.
- Never transfer unused triangles between budgets. Run the bundled parts.py checks in both the generator and exported GLB reader. Inspect the contents of each category against the concept. Keep parts.py with the generator and snapshots. Preserve archived comparison models. Use material or spatial filters to measure individual sides inside grouped nodes. Adapt legacy selectors without changing samples.

## Author build.py

The bundled generator supplies mesh, texture, custom normal, studio and export helpers. Implement the marked geometry block for this specific design. It deliberately refuses empty scenes. Use Blender metres, X right, negative Y rear, Z up, ground at zero. GLB axes are X right, Y up, Z rear. Invert the anchors to derive station positions and heights. Check against L, B and Hm. Reconcile inconsistent drawings explicitly using dimensions and both perspective crops.

- Build a realistic PSX/PS2 silhouette with sparse longitudinal sections at changes of curvature. Interpolate half widths from plan and end elevations. Share boundary functions across adjacent patches. Use face, strip, loft, box, circle and tube, then finish(name,origin) per component with world-space vertices and functional pivots. Keep flat translated mesh nodes with applied rotation and scale, indexed triangles and assigned materials.
- Model black wheel wells, returns and cabin backing. Bow glazing outward between shared seals and add supporting sections. Check normals, crease thresholds and moving highlights.
- Set paint and trim from the concept. Use crop or bake with measured sheet corners in TL, TR, BR, BL order and even dimensions twice the final low resolution. Keep bilinear samples inside image bounds. Map UVs explicitly with face(...,uv=...) in vertex order. Bake handles, grilles and panel details into textures. Put optical details only on the separate light meshes. Remove broad baked highlights while retaining local contrast. Pack textures and HDR. Preserve Closest, base-level NEAREST and disabled mipmaps.

## Surface continuity and fit

- Generate adjoining panels from shared boundary samples and tangents. Match positions and edge subdivisions, including across removable objects. Check for open seams, T-junction cracks, overlapping skins, accidental holes and abrupt curvature changes. Fix gaps in geometry first. Transfer or compute compatible normals across smooth seams and retain hard edges only where designed. Inspect moving highlights, wireframe, unlit color, UVs and material coverage. Check the hood, fender and headlight junction and the entire C-pillar for exposed or untextured strips.
- Construct the windshield edge, A-pillar, seals and door window opening from the same stations in one operation. Subdivide locally through the base, bends and header. Offset the two rails in a common cross-section to keep a uniform, continuous pillar width. Split output into owning categories only after constructing the shared boundaries. Sample thickness across the full run on both sides, check for pinching and intersections, and inspect oblique views. A straight edge alone cannot establish width.
- Cut a physical opening for each headlight. Build its inner walls and recessed backing. Remove any underlying intact body panel or duplicate painted lamp. Hide the single Headlight object and inspect both empty sockets from the front and at an angle. Restore it and check both rims. Toggle the Taillight group separately.
- Derive wing and spoiler roots from actual roof, hatch or support sections. Shape the bearing surfaces to the local curvature and seat the supports without floating ends, buried blocks or unintended steps. Verify with the part hidden and restored.
- Keep the bumper out of the visible exhaust bore. Cut a proper opening, route the outlet below the bumper or close the bore with a recessed black cap. Inspect each outlet along its axis and obliquely from below.
- Add model-specific checks to the generator or GLB reader for shared rims, pillar sections and mating edges. Inspect every joint visually as well. Simplify low-impact areas first if critical transitions need more triangles.

## Build and inspect

Run from the car folder with Blender 5.3 or compatible and regular Python 3 with assertions enabled.

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b -t 2 --python-exit-code 1 -P build.py
python3 check.py
```

Use blender on PATH elsewhere. Serve via the project's Vite server from the repo root with npm run dev -- --host 127.0.0.1 and open /cars/<make>/<model>/ and fit.html. The viewer needs the repo's Three.js dependencies. Verify model.blend, model.glb, studio.hdr, measurements.json and measurement-sources.json. Archive the manifest with the version. Smoke-test the filters and the actual markers in every view in fit.html. Rerun from clean inputs and compare counts, dimensions, node names and measurements.

Review signed errors (positive right/down), worst misses and individual regressions against the approved version. Missing intersections block reporting. Never use an old report after failure. Toggle versions at the same camera, slide overlays, inspect red points over 2 px and compare unmeasured silhouettes. Perspective views require visual comparison against the source crops. Orbit both sides, above and underneath, switch wireframe and reflections, hide individual wheels, lights and optional parts, inspect door seams, A/B pillars, glass curvature, screen headers, arch clearance, tire contact, bumper transitions, exhaust, wing supports, gaps, intersections and light leaks. Check in Blender if browser rendering is unavailable. Sample errors and chord tests cannot establish continuity or visual approval.

## Completion criteria

At most **200 controls may exceed 2 px** and **no control may exceed 10 px**. Apply both limits to all current controls together, including geometric and UV controls, at full precision. Exactly 2 px is within tolerance. Exactly 10 px counts toward the 200 and is allowed. A low average cannot override either limit.

When either limit fails, check.py writes the diagnostic report and exits unsuccessfully. Keep correcting and rebuilding within scope, preserving approved seams, UVs and pivots. Never present a failing candidate as finished. If contradictory sources or a locked decision prevent progress, identify the exact conflict and request the needed decision from Fran. Preserve evidence and label the result unfinished.

Require both numerical limits, the inventory and budgets, and successful visual and physical checks before delivery. Report the count over 2 px, maximum and location, both triangle counts, comparisons, visual findings, assumptions and unresolved issues. Deliver the generator, editable scene, GLB and review files together.
