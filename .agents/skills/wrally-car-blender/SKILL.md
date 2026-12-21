---
name: wrally-car-blender
description: Characterize, plan master curves, build, fit, review or revise a modular low-poly WRALLY car in Blender from a wrally-car-design sheet or legacy concept. Use for reproducible Python generators, blend and GLB exports and browser geometry checks. Concept sheet creation alone belongs to wrally-car-design.
---

Work with Fran in Spanish. Write code and documentation in English and product UI in Spanish.

Use [the approved Crusader R4 benchmark](benchmarks/README.md) for visual quality and the review loop. Compare with [the reference views](benchmarks/crusader.jpg). Adapt the construction to the car and era. Keep visual approval and numerical acceptance separate.

For smooth convex transitions, trace continuous bands before cutting parts and configure bilateral `flowRegions` using [the section checks](workflow.md#continuous-shell-flow). Compare identical sections and local density before and after each revision.

For every new exterior build, define bilateral `valenceRegions` at continuous panel transitions in `specs/review.json`. Inspect the exported faces with Normales and Ver malla. Follow the vertex valence checks in [workflow.md](workflow.md#vertex-valence).

## Four-step workflow

For new models and geometry revisions read [workflow.md](workflow.md) first. Respect the project's car storage rules. Work on candidates outside the repository until a replacement is authorized. For a read-only audit of a legacy asset use its original checker and report missing evidence without overwriting it or inventing approvals.

1. Inventory character features and reconcile references. Ask Fran about unresolved distinguishing traits and suspected recessed lamps before generating 3D lines. Reuse explicit answers.
2. Build the master lines and show Fran the interactive preview and overlays. Wait for his review before generating surfaces. Record approval only after he gives it.
3. Build and inspect surfaces from those lines. Apply the lamp construction and UV rules in workflow.md. Simplify the verified form for the game.
4. Check the exported geometry between stations and against both perspectives. Require an individual physical verdict for each included feature, in addition to the controls below.

## 1. Establish the reference

Locate `cars/<make>/<YYYY> <Model>/design/design.png`. Inspect the full sheet and individual crops. Read design.json with positive length_mm, width_mm excluding mirrors, height_mm and views keyed front_3q, rear_3q, top, front, side, rear. Each rectangle is [x,y,width,height] in original pixels from upper left. For legacy art without metadata, measure available crops, recover dimensions from project notes or the existing generator and create a design.json beside design.png. Document estimates and absent views. Resolve unknown absolute scale with Fran if no reliable dimension exists. Never fabricate a missing view.

When design/sheets.json exists inspect all four companion sheets. Use reference.png for identity and camera comparisons, flat.png for measurements, studio.png to infer and discuss relief, and textures.png for baking. Treat studio highlights as hypotheses. Keep full design.png coordinates for every trace and bake input. The template places texture crops at their original coordinates automatically. Reject incomplete or stale packages. Legacy cars without a manifest keep their original sheet workflow.

Mirror the car layout in the candidate with design/, specs/ and models/. Keep paths relative to models/. Copy the skill assets together including guides.py, reproject.py, guides-template.html, panes.py, topology.py, masks.py and optics.py. Merge existing custom logic selectively. Keep any comparison snapshot outside the repository and preserve original manual scenes. Set previous to false for a standalone model. Use previous.glb only in isolated comparisons with compatible trace selectors. For active assets follow cars/AGENTS.md.

### Calibrate before modeling

Read [coverage.md](coverage.md) before tracing. Require at least 300 distinct controls across the applicable features and all available orthographic views. Inventory visible features per view before sampling. Set sheetSha256 and coveragePlan. Use the bundled coverage guard, UV projection and per-element report. Author review.json with these fields. Use full-sheet pixels throughout.

- name is the display title, previous a boolean, labels an optional object mapping exact node names to Spanish labels.
- anchors maps each available orthographic view to [originX,originY,pixelsPerMetre]. Locate the projected ground origin halfway along the length and on the centerline. Use the center of the footprint in plan. Compute scale separately from measured bumper span divided by length in metres or roof-to-ground span divided by height. Verify width without mirrors, axle centers and ground. Crop margins are unrelated to scale. Side and top face left, top shows vehicle left above center. Normalize rotated or mirrored art in a working copy and remap rectangles first.
- Define groups, absent, optional uvRects and extended trace modes as specified in coverage.md. For scanlines, traces is an array of [view,label,edge,points,nodePrefix,materialNames]. For top/bottom edges use [x,targetY] points, for left/right use [y,targetX]. Empty string and empty array select all nodes and materials. Trace both exterior extrema and isolated boundaries using exact exported names. Sample roof, corners, nose, tail, lower edges, doors, frames, glazing, arches, grille and wing. Use distinct materials to isolate overlapping surfaces. Freeze samples and calibration across iterations.
- glass contains [nodeName,longitudinalMetres,sideSign,minDistanceFromCenterMetres] per section of lateral Glass material. Declare glassRanges as described in coverage.md to audit between stations. Use -1 left and +1 right. Choose cuts inside each pane away from posts and exclude opposite or interior geometry. Use [] only when inapplicable.

### Reconcile views before building

Read the feature and station table in design-notes.md when available. Carry over its calibration, priority sources, common dimensions, signed discrepancies and uncertainties. Recheck them against the current sheet. Keep the design span screening separate from the model acceptance limits. Run `python3 check.py --reference` with the calibrated traces and sharedPoints described in coverage.md. Resolve any CONFLICT reported by the reference check before meshing. Cross-check the same feature within each drawing and across all available views. Compare physical coordinates and widths at matching stations. Explain conflicts, choose the controlling source for each coordinate and reproject one common 3D reference before authoring the mesh. Keep raw samples separate from the reconciled construction curves. Resolve genuine tracing mistakes against the artwork and document them. Never move a target or refit an anchor to improve a score.

## 2. Review master lines

Follow step 2 of workflow.md. Freeze independent per-line observations in specs/guide-targets.json before fitting. Build intersecting longitudinal and transverse sections. Match each physical edge separately and review signed inclinations, tangent changes and continuity in specs/section-errors.json. Review specs/guide-errors.json for every line and resolve all conflicts before requesting approval. Use the actual 3D guide samples for all four projections. Hand off the preview and stop for review before meshing. If Fran changes a feature, update the affected evidence, regenerate the preview and review it again.

## 3. Build surfaces

### Fixed part inventory and budgets

Use one independently hideable object per category in Blender and one mesh node per category in the GLB. **Only the four wheels are individual instances.** Collect both sides and all repeated geometry within their category, including disconnected inserts, materials and UV islands. Call finish once for each category. Keep bumpers, doors, fixed lights, wings and spoilers in their respective categories. Keep moving optical inserts on the panel that carries them and link the light filter by material. Keep unlisted details on their owning part.

- Mandatory, **5000 exported triangles combined**. Bodywork `Body`, hood `Hood`, bumpers `Bumper_F` and `Bumper_R`, trunk lid or hatch `Tailgate`, both front doors with their windows `Door_F`, wheels `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`, both headlights `Headlight`, fixed rear lights `Taillight`, all non-door glazing `Glass`, all exhausts `Exhaust`, seatless cabin `Interior`, all seats together `Seat`, chassis `Chassis`, all dampers `Shock` and engine `Engine`.
- Independent flare pairs `Fender_F` and `Fender_R` are permitted where justified. Count them against the mandatory body budget. If the runtime lacks these nodes, merge the fixed skins into Body before final export and rerun checks.
- Optional, **2000 exported triangles combined**. Separate `Roof` only for convertibles or contrasting roofs, both rear doors and their windows `Door_R` for four- or five-door cars, rear wing `Wing` (alerón), `Splitter`, `Spoiler`, all canards `Canard`, `Diffuser` and `RollCage`. Keep a conventional same-color fixed roof in Body. Ask Fran before deciding any optional inclusion that the concept and existing instructions leave uncertain.
- Never transfer unused triangles between budgets. Run the bundled parts.py checks in both the generator and exported GLB reader. Inspect the contents of each category against the concept. Keep parts.py with the generator and snapshots. Preserve archived comparison models. Use material or spatial filters to measure individual sides inside grouped nodes. Adapt legacy selectors without changing samples.

### Author build.py

The bundled generator supplies mesh, texture, custom normal, studio and export helpers. Implement the marked geometry block for this specific design. It deliberately refuses empty scenes. Use Blender metres, X right, negative Y rear, Z up, ground at zero. GLB axes are X right, Y up, Z rear. Invert the anchors to derive station positions and heights. Check against L, B and Hm. Reconcile inconsistent drawings explicitly using dimensions and both perspective crops.

- Build a realistic PSX/PS2 silhouette with sparse longitudinal sections at changes of curvature. Interpolate half widths from plan and end elevations. Share boundary functions across adjacent patches. Use face, strip, loft, box, circle and tube, then finish(name,origin) per component with world-space vertices and functional pivots. Keep flat translated mesh nodes with applied rotation and scale, indexed triangles and assigned materials.
- Model black wheel wells, returns and cabin backing. Bow glazing outward between shared seals and add supporting sections. Check normals, crease thresholds and moving highlights.
- Set paint and trim from the concept. Use crop or bake with measured sheet corners in TL, TR, BR, BL order and even dimensions twice the final low resolution. Keep bilinear samples inside image bounds. Map UVs explicitly with face(...,uv=...) in vertex order. Bake handles, grilles and panel details into textures. Use dedicated optical materials on the corresponding fixed and moving meshes. Remove broad baked highlights while retaining local contrast. Pack textures and HDR. Preserve Closest, base-level NEAREST and disabled mipmaps.

### Surface continuity and fit

- Generate adjoining panels from shared boundary samples and tangents. Match positions and edge subdivisions, including across removable objects. Check for open seams, T-junction cracks, overlapping skins, accidental holes and abrupt curvature changes. Fix gaps in geometry first. Transfer or compute compatible normals across smooth seams and retain hard edges only where designed. Inspect moving highlights, wireframe, unlit color, UVs and material coverage. Check the hood, fender and headlight junction and the entire C-pillar for exposed or untextured strips.
- Construct the windshield edge, A-pillar, seals and door window opening from the same stations in one operation. Subdivide locally through the base, bends and header. Offset the two rails in a common cross-section to keep a uniform, continuous pillar width. Split output into owning categories only after constructing the shared boundaries. Sample thickness across the full run on both sides, check for pinching and intersections, and inspect oblique views. A straight edge alone cannot establish width.
- For a recessed headlight cut a physical opening. Build its inner walls and recessed backing. Remove any underlying intact body panel or duplicate painted lamp. Hide the single Headlight object and inspect both empty sockets from the front and at an angle. Restore it and check both rims. Toggle the Taillight group separately.
- Derive wing and spoiler roots from actual roof, hatch or support sections. Shape the bearing surfaces to the local curvature and seat the supports without floating ends, buried blocks or unintended steps. Verify with the part hidden and restored.
- Keep the bumper out of the visible exhaust bore. Cut a proper opening, route the outlet below the bumper or close the bore with a recessed black cap. Inspect each outlet along its axis and obliquely from below.
- Add model-specific checks to the generator or GLB reader for shared rims, pillar sections and mating edges. Inspect every joint visually as well. Simplify low-impact areas first if critical transitions need more triangles.

Follow the surface passes in workflow.md. Include explicit shared-edge checks in review.json for critical panel cuts. Use the movable-part, texture and reflection checks from the benchmark on every refinement.

## 4. Validate the export and inspect perspectives

After the guide review, run from the models folder with Blender 5.3 or compatible and regular Python 3 with assertions enabled.

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b -t 2 --python-exit-code 1 -P build.py
python3 check.py
```

Use blender on PATH elsewhere. Serve via the project's Vite server from the repo root with npm run dev -- --host 127.0.0.1 and open `/cars/<make>/<YYYY>%20<Model>/models/` and its fit.html. The viewer needs the repo's Three.js dependencies. Review density, thin triangles and UV coverage in specs/topology.json per workflow.md. Verify model.blend, model.glb, studio.hdr, measurements.json and measurement-sources.json. Keep the manifest with the candidate. Smoke-test the filters and the actual markers in every view in fit.html. Rerun from clean inputs and compare counts, dimensions, node names and measurements.

Review signed errors (positive right/down), worst misses and individual regressions against the approved version. Missing intersections block reporting. Never use an old report after failure. Toggle versions at the same camera, slide overlays, inspect red points over 2 px and compare unmeasured silhouettes. Perspective views require visual comparison against the source crops. Orbit both sides, above and underneath, switch wireframe and reflections, hide individual wheels, lights and optional parts, inspect door seams, A/B pillars, glass curvature, screen headers, arch clearance, tire contact, bumper transitions, exhaust, wing supports, gaps, intersections and light leaks. Check in Blender if browser rendering is unavailable. Sample errors and chord tests cannot establish continuity or visual approval.

### Optional budget refinement after visual approval

Keep the approved base intact. Count exported triangles by node and calculate mandatory and optional headroom separately. Show Fran a proposed allocation ranked by silhouette and visibility from gameplay cameras. When requested, build an isolated comparison variant. Preserve the approved broad surfaces, existing seams and pivots. Spend only where there is a visible benefit. Consider tire shoulders and spokes, interior silhouettes through glazing, lamp buckets, bumper recesses, mirrors and exhaust lips. Repeat the local density checks at every arch and moving cut. Avoid a new strip of narrow faces when increasing radial resolution.

Recheck the deck profile against both three-quarter renders. A subtle upsweep stamped into the lid belongs to Tailgate and the mandatory budget. Use local sections, a tapered crest and a narrow texture accent that follows the drop. Keep separate wings and add-on spoilers distinct. Verify from a low oblique angle, profile and with the lid hidden.

Compare both exports at an identical orbit, zoom and lighting. Show base and candidate buttons, per-part deltas, remaining headroom in each budget and any measurement regressions. Re-run the existing physical and fit checks. Keep the approved baseline until Fran chooses the candidate.

## Completion criteria

At most **200 controls may exceed 2 px** and **no control may exceed 10 px**. Apply both limits to all current controls together, including geometric and UV controls, at full precision. Exactly 2 px is within tolerance. Exactly 10 px counts toward the 200 and is allowed. A low average cannot override either limit.

When either limit fails, check.py writes the diagnostic report and exits unsuccessfully. Keep correcting and rebuilding within scope, preserving approved seams, UVs and pivots. Never present a failing candidate as finished. If contradictory sources or a locked decision prevent progress, identify the exact conflict and request the needed decision from Fran. Preserve evidence and label the result unfinished.

Require approved guides, a feature-by-feature surface report, both numerical limits, the inventory and budgets, and successful visual and physical checks before delivery. Report the count over 2 px, maximum and location, both triangle counts, comparisons, visual findings, assumptions and unresolved issues. Deliver the generator, editable scene, GLB and review files together.
