# From references to a reviewed car

## 1. Characterization

Inspect the two three-quarter crops separately before tracing. Identify what makes this particular variant recognizable. Review the four orthographic crops next. If an SVG exists, treat IDs as hints. Verify edges against the visible sheet. Do not equate paint highlights with geometric creases. Use the user's explicit corrections as evidence.

Maintain a running register in specs/character.json per car. Keep declined traits, decisions, rationale and unresolved evidence across iterations. Reuse an answer only while its scope and evidence still match. When a new recurring type is confirmed, extend the shared catalogue below with its observable cue, alternatives and inspection method. Never transfer one car's answers to another. Year and segment suggest questions, they do not choose a construction.

| Look for | Possible treatments | What to verify |
|---|---|---|
| Second arc, shoulder shading around wheel | Flush opening, rolled lip, stamped flare, bolt-on extension | Inner and outer arcs separately, depth at crown and both ends, transition to doors |
| Reflections across door and rocker | Flat slab, convex skin, lower scallop, applied molding | Cross sections at front, middle, rear and between them, belt and sill highlights |
| Door outline and shut lines | Coach doors, frameless, sliding, long coupe, rear cut around arch | Each seam from the actual drawing, hinge, handles and wrap onto plan |
| Roof and glazing | Upright flat panes, compound glass, gutter, inset seal, continuous greenhouse | Separate pillars and seals, plan taper, signed curvature including end regions |
| Hood and deck | Bluff, crowned, rolled, ducktail, scoop or pressed channel | Center and lateral profiles, edge tangents, corner roll and side return |
| Lamps, including separate indicators | Sealed beam, pop-up, flush cluster, wraparound, open bucket with cover | Socket depth, visible return, lens silhouette, backing, reflector and UV registration |
| Bumper and lower valance | Separate chrome blade, exposed rubber, integrated fascia, splitter | Offset, joints, end caps, openings and ground clearance |
| Period and variant equipment | Spats, quarter windows, vents, badges, aerial, trim, wing | Visible mounting, clearance, material and geometry versus baked detail |

Add other distinctive details as separate items. Always inventory each visible door cut, inner opening, outer arch relief when present, pane, lamp assembly, corner transition and body-side relief individually. Do not bundle these into a generic outline. Use stable IDs. Record explicit absence where relevant. Include both ends independently.

For a plausible characteristic that changes modeling, show the relevant crops and ask Fran in Spanish before any 3D construction. Group related decisions, suggest an evidence-based choice and explain its effect. For example, “Veo un segundo arco en ambas aletas. ¿Lo hacemos como un ensanche estampado, un añadido o un borde discreto?” If a recessed assembly under a lens seems plausible, explicitly ask which construction to use, independently of whether it wraps. Do not assume flat by default. Keep undecided items pending until answered. Respect prior explicit decisions. Do not ask for routine implementation details.

Example of one register entry before the answer, with placeholder hash and descriptive evidence in English. Use actual sheet coordinates or an unambiguous crop reference.

```json
{"sheetSha256":"…","features":{"front_lamp":{"label":"Faros","evidence":"front_3q dark buckets behind clear cover, side shows a return","decision":"pending","reason":"Depth uncertain","kind":"lamp","construction":"pending","wrap":true,"curves":["lamp_rim","lamp_return"],"controls":["front_lamp_face","front_lamp_side"],"test":"Inspect socket without cover and continuity at the outside corner"}}}
```

Allowed decisions are pending, include, exclude. Set reason to the answer or clear evidence. For an included lamp set construction to surface or cavity_lens and wrap to true or false. Give each included feature its own curve IDs, exclusive trace IDs from review.json and a specific physical test. For a relief feature, trace the visible defining contour and record inferred depth separately. Do not fabricate invisible controls. For completely hidden mechanical items use the mechanical inventory in SKILL.md.

Run python3 check.py --reference and python3 guides.py inventory after recording decisions. Freeze controls and calibration before generating guides. A new interpretation requires revisiting the affected decision and documenting any genuine tracing correction.

## 2. Show the master lines

Before fitting, trace each visible span in every applicable orthographic drawing into specs/guide-targets.json. Use full-sheet pixels and the same anchors as review.json. Preserve raw SVG paths or raster measurements independently of the fitted samples. Example for a single visible section in a four-view sheet

```json
{"lines":{"lip":{"references":{"side":{"points":[[230,340],[234,342]],"source":"side.svg #lip","extent":"full"}},"missing":{"top":"covered by fender","front":"behind bumper","rear":"behind bumper"},"estimate":"depth from neighboring fender sections"}}}
```

Record every curve, including mirrored parts. Use full for corresponding ordered endpoints and bidirectional distance. Use subset only for a span along a longer contour. Document occlusion in source and use visibleFrom only for a hidden prefix, as a fraction of sample indices. Split partially hidden curves where possible. Explain each missing view and any inferred coordinate. Each included feature needs measured evidence. Wrapping lamps need side, plan and corresponding end traces when available. Derive corner depth from the plan at matching transverse stations. Check tangent direction, curvature, joins and extrema visually against all projections and both three-quarter renders.

For symmetric bodies add an envelopes array with entries such as {"view":"top","positive":[[10,0],[20,12],[30,0]],"lines":["lip"]}. Sample the actual shell by increasing sheet x and positive half-width in pixels from the calibrated center. Include both flanks and exclude intentional protrusions. Preview writes specs/guide-errors.json with maximum distances in sheet pixels at intervals up to one pixel. Errors above 2 px on traces or 1 px outside the envelope block approval. Treat estimates as unverified even when contained. Resolve discrepancies by refitting shared coordinates and rerun every view. If locked artwork conflicts, show the competing measurements and ask which drawing to revise before changing the source.

Save specs/curves.json as a mapping of IDs to ordered arrays of sampled [X,Y,Z] points in Blender metres. Keep editable source splines or their generator with the samples. Convert matching observations into common 3D landmarks. Fit smooth spans between them, sampling at bends, intersections and extrema. Split hard breaks. Preserve actual panel cuts and both boundaries of a flare. Use supporting sections at intermediate stations to describe convexity, recesses and corner radii. Do not infer a surface from a single silhouette. Label assumptions in the inventory.

### Section and direction review

Match upper, lower, inner and outer edges individually. Never score both rims against the same closed silhouette. Check the signed setback through the cover at several widths, using the side drawing and both perspective renders to disambiguate visible and hidden edges. Keep distinct plan depths at each height. A return, inlet or painted outline may not be the same physical edge as the lens. Report incompatible measurements before changing any locked drawing.

Add sections to guide-targets.json for all cars with side and top drawings. Include longitudinal cuts through the front, rear and each wrapping light, transverse cuts at pillars, doors, both flares and intermediate stations. Link the same ordered sampled 3D curves used by the viewer and builder. Include mirrors of symmetric cuts. Each wrapping lamp requires a measured or estimated slope span belonging to the feature. Record the evidence and uncertainty behind each range. Use separate curve IDs per smooth piece, and record deliberate creases. Example

```json
{"sections":[{"label":"Capó y faro","axis":0,"station":0.55,"lines":["hood_cut","cover_cut","nose_cut"],"crossings":[[1,"upper_rim"],[2,"lower_rim"]],"span":1,"range":[18,48],"creases":[],"source":"Estimated from the profile and plan at this width"}]}
```

Axis 0 fixes Blender X for a longitudinal slice. Axis 1 fixes Y for a transverse slice. Stations are in metres. A crossing pairs the start of a zero-based piece with a rail to intersect. A crease index marks the joint after that piece. An optional span names a zero-based descending piece and requires a signed degree range from downward vertical toward positive Y or X respectively. Fit bounds to each design. The sample values above are illustrative. Never use a universal lamp angle.

Inspect specs/section-errors.json and the section selector in guides.html. The gate checks planarity within 0.1 mm, gaps and crossings within 1 mm, smooth join direction within 8 degrees, and the specified slope ranges. Full projected traces with a usable four-pixel chord also receive a 15 degree endpoint tangent check. Inspect shorter edges, partial traces and curvature visually. A fitted section is an inference between rails. Verify the same section again on the final mesh. The viewer fits on selection or reset, keeps scale while orbiting, zooms around the pointer with the wheel and pans with right drag or Shift-drag.

Run python3 guides.py preview. Open models/guides.html and inspect projections, individual features and the rotating wire drawing. This is a review of 3D curves, without faces. Provide Fran with a clickable viewer and a rendered overview in chat, mention unresolved inferences and ask whether to proceed or change lines. Never silently approve. On edits regenerate and show the revised preview. Only after explicit acceptance run python3 guides.py approve. The snapshot binds the exact references, decisions, calibration and lines. Changing any input reopens review. Approval records a conversation decision, the command cannot authenticate who gave it.

## 3. Surfaces and topology

Use the approved guides returned in build.py as actual edge samples and cross sections. Every included feature must affect geometry or mapped detail. Construct the high-quality surface first in an isolated candidate. Match boundary positions and tangents across smooth joins, check curvature on broad highlights and label designed creases. Keep door cuts independent of generic longitudinal stations. Build inner arc, lip, shoulder and return with the specified relief. Record sections through the side at several heights. Reduce geometry only after this review, preserving the original production budgets. Recheck the exported triangles after reduction.

### Apply the visual benchmark

Open [the R4 review](benchmarks/README.md) and its images. Plan the following passes inside the surface stage. Reuse earlier decisions during revisions.

1. Establish the volume on a sparse continuous skin. Derive shared edges from approved physical curves, including the crown, glass, pillars, deck and overhangs. Build smooth normals from the unsplit skin before assigning parts. Inspect a grazing reflection over the assembled shell.
2. Divide by physical ownership. The painted shut line, removable boundary and adjacent fixed return share samples. Hide the hood, doors and lid one at a time. Look for an orphan belt strip, door cut short by an arch, bumper band moving with the hood or light insert left behind. A panel crossing a lamp carries its portion of the continuous lamp UV strip. Select both owners by the dedicated optical material for measurement. Apply the same discipline to stems terminating inside mirror sockets and wheel hubs on their axle pivots.
3. For pronounced arches, try independent low-density flare skins over a continuous lateral panel. Keep inner liners, lip thickness and wheel clearance. If binary alpha is supported, mask the underlying opening with a small overlap behind the lip. Inspect both wheel wells, grazing angles, shadows and the chassis with the flare hidden. Otherwise use a local geometric opening. Keep flat period arches simple. Attach a moving segment to its door. Verify runtime node support before shipping separate fenders.
4. Map shallow detail in local low-resolution UV islands. Use the feature register for press lines, handles, filler door, wheel fasteners, ducts, lid joints, seals, split lamps and lower trim. Map the roof between glass seals and gutters. Retain bevels and volumes that change the silhouette. Use a common normal field for smooth paint across UV splits. Follow surface distance around returns and stop the hood line at its physical endpoint. Blend accents into the adjacent paint before the last texel. Inspect all four corners without paint, without studio reflections and with both restored.

### Configure the templates

Before freezing review.json, define the relevant fields illustrated by exampleReview in [crusader.json](benchmarks/crusader.json). Use names and dimensions from the current model. Include extra generator files in generatorInputs as paths relative to models/. Document any later configuration change and refresh the review evidence when inputs change.

- paintMaterials maps painted material names to their plain CSS colors. cutoutMaterials lists binary wheel masks. Pass a packed RGBA image with actual alpha to material() for each. The exporter writes MASK at 0.5. Keep glass and transparent covers separate. Verify that paint toggling preserves the opening and shaded wire respects the same mask.
- linkedMaterials maps a component toggle to material names on other owners, for example a tail insert on the lid. Keep the material exclusive to that feature. detailViews maps Spanish labels to target and offset vectors in GLB metres. Include the disputed area, keep the same framing across versions and test pan, wheel zoom and orbit.
- For each critical shared joint supply a unique id, a and b as [node, material], and the expected count of paired edges from the planned boundary. Set uvTolerance in normalized units on continuous UV islands only. Set maxDegrees for smooth joins only. Default normal checks are signed. Reserve twoSided for deliberately double-sided surfaces with opposite winding. Verify the geometry and outward shading independently.
- check.py writes the joint results to specs/topology.json. It matches segment endpoints rounded to five decimals in metres and rejects incorrect counts, ambiguous shared edges, missing requested attributes and excessive deltas. Counts cannot verify location, silhouette, T-junctions elsewhere or correspondence with an actual painted stroke. On localhost or HTTPS, compare the eight-character GLB hash shown in the viewer with the start of topology.json sha256. Check boundaries directly against the master curves and with parts hidden. Use dedicated clearance tests for projectors, mirrors and wheels.

### Panel density and paint coverage

Keep lamp and deck samples local. Terminate closely spaced glazing jambs at the belt or first shoulder row. Use an independent door return and check highlights with the windows and doors hidden individually. Terminate extra stations at the next suitable shoulder row with balanced triangles. Preserve the edge vertices and tangents. Check the return into each bumper at grazing incidence and with shaded wireframe. Compare equal regions on the old and new GLBs. Inspect specs/topology.json from check.py. For Body, Hood, Tailgate, doors and both bumpers it flags cells containing more than 12 triangle centroids per 15 cm cube and triangles whose longest edge exceeds ten times its altitude. These are review prompts. Explain intentional thin strips, correct accidental concentrations and repeat the inspection.

Plan low-resolution texture coverage on every visible surface including front, rear, sides, roof, returns, optical assemblies and trim. Give panel gaps, reflectors, grille mesh, diffuser details and shallow creases registered UVs. Preserve silhouette, openings and deep recesses in geometry. Keep alpha cutouts independent of paint toggles. Compare the packed maps on all views against the references. The report counts base-color texture assignments and missing or collapsed UV triangles separately. Inspect seams and stretching visually even with full coverage.

### Optical assemblies

Use a distinct UV island per lens or continuous cluster. Mark corresponding landmarks on end and side crops. Include both lamp tips, lens corners, bend, reflector centers and indicator divisions. Create one developed strip by resampling the two source patches along matching landmarks. Align exposure, color and orientation and mask or blend their overlap once. Preserve optical divisions. For foreshortened or occluded details use the other view or explicitly document missing information. Do not stretch an end crop over the side or use a flat color wedge.

Use lamp_strip(top, bottom) from optics.py with matching ordered 3D rim samples. It returns per-quad UVs in Blender order for [top[i], top[i+1], bottom[i+1], bottom[i]]. Call bake_lamp(name, top, bottom, patches, w, h) in build.py to generate a packed texture and matching UVs at once. Each span in patches contains [endQuad], [endQuad, sideQuad] for a registered transition, or [sideQuad]. Each source quad uses full-sheet pixel pairs in TL, TR, BR, BL order following the rail direction. Mark the same optical features in both transition quads. Align brightness before sampling. The same arc-length fractions position the corresponding columns in the baked atlas. Use extra rows for compound curvature. For a genuinely flat face a planar island suffices. Inspect a checker texture and the final packed image at both ends, side and three-quarter views. Add UV controls for the face AND return of each wrapping cluster using actual texel landmarks. Isolate the correct side. Never mirror lettering or swap indicator positions.

For a recessed assembly derive projector axes independently of the cover. Check vertical rake, aim, separate ducts and clearance to both the cover and backing across each projector face. Inspect in front and profile.

For cavity_lens cut the body opening, build the return wall and dark bucket, recessed reflector and emitters, a gasket and a separate curved transparent cover with thickness or a modeled rim. Keep subparts independently inspectable by material in the owning light category. Avoid duplicate painted lamps, coplanar faces and transparency sorting artifacts. Check with cover hidden, restored and viewed edge-on in the exported viewer. A surface lamp still needs the proper fitted socket and continuous mapping.

## 4. Independent validation

Use the original frozen traces. Sample the exported mesh between guide stations, near transitions and close to both ends of each pane. Compare curvature sign and magnitude against the chosen construction. Flat period glass should remain flat. The automated glass test handles outward and flat sections only. Document other shapes with a dedicated car-specific test. Evaluate offsets over the whole section rather than just its midpoint. Do not add control-aligned mesh rings to mask failed cuts. Inspect face normals before smoothing and reflected stripes after smoothing. Report each feature's physical test separately.

Match both three-quarter cameras using independent landmarks (wheel centers, windshield corners, roof and overhangs). Freeze the cameras before fitting local details. Show paired renders with the original crops, check highlights, visible widths, silhouette, doors, lamp returns and arch relief. A stylized reference may not admit an exact camera. Record residuals or explicitly label an approximate visual match. Never report perspective accuracy from orthographic counts.

For each included feature record evidence, remaining differences, pass or fail in specs/surface-review.md. Include side, overhead, low grazing and both matched three-quarter views. Inspect the final GLB as well as Blender. Any unresolved characteristic, unintended bulge, pinch, kink, fold, crack, flat patch or UV stretch blocks final acceptance even when check.py succeeds. Return to the affected step. Retain the approved guides unless the requested design changes.

## Vertex valence

Inspect Normales alone and with Ver malla in both versions. RGB encodes the signed XYZ geometric face normal in glTF world axes as (normal + 1) / 2. Check for abrupt color changes across smooth panels, reversed winding and slivers. Compare the shaded result under grazing light as well.

Add boxes to `valenceRegions` in specs/review.json before changing triangulation. Use glTF metres, one box per side, and include neighboring rows. Example for one rear pillar:

```json
{"valenceRegions":[{"id":"rear-pillar-left","min":[-0.95,0.55,1.46],"max":[-0.50,1.20,1.90],"limit":7}]}
```

The exported shell audit welds positions rounded to five decimal places across parts, materials and UV seams for counting only. Each distinct adjacent position counts once. Review all vertices at eight or more edges in specs/topology.json. Intentional hubs and multi-part joins may warrant those edges. Empty boxes and peaks over the configured limit (at most seven) fail the check. Legacy reviews without boxes get warnings only. Check both endpoints of each changed diagonal, resolve T-junctions and redistribute edge flow before adding vertices. Recheck UVs, winding, aspect ratio and silhouette after export.

## Continuous shell flow

Trace the main surface paths from several views before introducing panel ownership. For a saloon quarter, run the belt and lower shoulder around the tail to the lamp. Start the lid transition at the C pillar independently. Keep the glass tip off the outer flank. Preserve only the extra rows needed for the rolled lip. Adapt the paths to the actual body style.

Construct shared quadrilateral bands, then split the pieces. Compare both diagonal choices using geometric normal agreement and aspect ratio. Recheck the exported triangles. A low valence alone cannot establish continuity. On the old and new GLBs compare the same spatial bounds, material filters, triangle totals, peak centroids per 15 cm cell and sliver counts. Investigate local increases before approval. Inspect both versions from above, grazing and three-quarter views with flat normals, wire overlay and paint.

For each convex run add mirrored entries in specs/review.json under `flowRegions`. Example for one side in glTF metres:

```json
{"flowRegions":[{"id":"quarter-left","side":-1,"materials":["Flank","deck","pillar_C"],"heights":[0.83,0.88,0.92,0.94,0.96],"span":[1.39,1.94],"intervals":24,"limits":{"dentMM":6,"turnDeg":18,"turnChangeDeg":20}}]}
```

Set the Z span, horizontal Y cuts and sampling interval from the reference scale. Select only the contributing skin materials, excluding trim and independent flares. Choose limits for this shape before fitting. Keep the sampling and thresholds fixed across comparisons. Split around intentional hollows and creases. Use separate reference checks there. The outer signed X envelope at each Z station is compared to the upper convex hull in plan. The checker measures inward depth in millimetres, tangent angle change and its successive difference in degrees at uniform spacing. Missing samples or exceeded limits fail after writing specs/topology.json. Legacy reviews without rules skip this test. Sampling does not guarantee continuity between sections.
