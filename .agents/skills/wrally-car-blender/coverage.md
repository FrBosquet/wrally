# Reference coverage and fitting

Create `../specs/review.json` from the models directory before adjusting the mesh. Use at least 300 distinct reference pixels per car. Sample every available orthographic view with at least 40 controls. The 3/4 drawings are independent visual checks unless a perspective camera has been solved. Never pad counts with generated interpolants, repeated coordinates, measurements from the mesh itself or the same measurement projected twice.

## Visibility inventory

Before tracing, inspect each crop separately. Record the SHA-256 of design.png as sheetSha256 in review.json (shasum -a 256 ../design/design.png). On sheet replacement, archive the previous calibration, retrace all affected targets and recheck anchors before refreshing the hash. Keep the actual UV source separate if the mesh still uses a previous sheet. Reuse an existing GLB pair without rebaking when auditing measurements only.

Define coveragePlan independently of the measured rows. Every key in groups needs a map from visible view to minimum number of distinct targets. For example, "headlamp": {"front": 12, "side": 6, "top": 10}. Use separate IDs for distinct details. Include both sides when visible. The same point on the texture can have different reference targets in several views. Targets that land on the same rounded pixel in one view count once. Missing required views or points fail validation even if there are hundreds elsewhere. The inventory is a human judgment. Compare the finished coverage table against the actual sheet, including every blank cell.

- In profile inspect headlight shape and tip, indicator, grille corner, intake, bumper lip, windshield rake, rear glass edges, spoiler, tail lamp wrap, reflector, panel cuts and both legs of each arch.
- In plan inspect both headlamps, grille, hood, front and rear corners, mirrors, pillars, glass, door hardware, rear lights, spoiler and cabin taper.
- In front and rear inspect screens, pillars, hood or tailgate perimeter, upper and lower lamp edges, valances and wheel contacts. Sample the center and both corners of the tailgate seam below the lamps. Verify accessories individually.
- Skip genuinely hidden features. Record exclusions in the car notes. A missing model feature is a defect. Never invent a target on another surface. Check cropped overlays with Solo referencias enabled, then inspect both versions with error vectors.

## Coverage plan

Assign each trace a stable English ID and register it in groups as [category, Spanish display name]. Include every category below, with at least six distinct points each. In absent, justify genuinely missing equipment or views in English. A missing model part that exists in the drawing is a defect. Adapt this example distribution to the car.

| Category | Suggested points | Required coverage when present |
| --- | ---: | --- |
| arches | 32 | Both wheel openings, lips, apex, leading and trailing transitions. Exclude tires and liners from the opening edge. |
| lights | 30 | Both ends of the car, inner and outer corners, upper and lower boundaries, light strips. |
| intakes | 26 | Grille, intake, fog pockets and diffuser. |
| side_glass | 18–24 | Favor corners and changes of slope. Avoid dense runs on straight sections. |
| pillars | 26 | Both sides of each visible A, B, C and D pillar, lean and end junctions. |
| hardpoints | 22 | Axle centers, wheelbase, tire contact, track and body extrema. Verify engineering dimensions separately in metres. |
| sills | 12 | Ends, height and ground clearance along each visible sill. |
| bumpers | 30 | Front and rear lower edges, corners, overhangs, splitter and apron. |
| mirrors | 16 | Mounts, span, top and bottom in multiple views. |
| spoiler | 12 | Plan sweep, section, overhang and supports. |
| screens | 38 | Windshield and rear glass headers, base, corners, rake and plan curvature. |
| cabin | 32 | Both window bases and roof edges in plan. Compare paired widths at the same stations from cowl to tail, including the direction of taper. |
| panels | 20 | Hood, door cuts, handles, splitters and tailgate seam. |
| outline | 48 | Exclude mirrors. Measure the envelope at multiple heights in front and rear, plus plan and side silhouettes. |

When drawings disagree, preserve the physical dimensions and fixed calibration. Report contradictory station widths or heights. Identify estimates such as tire diameter explicitly. Prefer a satin, evenly lit orthographic reference with visible seals, unobscured wheel contacts and little cast shadow. Use soft highlights in 3/4 views to inspect curvature.

## Reconcile physical references

After calibrating views independently, give shared landmarks stable IDs in review.json. Each sharedPoints entry holds at least two observations as [view, full-sheet x, full-sheet y]. Include repeat observations from one view when horizontal and vertical traces purport to identify the same physical point. These links reference the drawing and never increase the control count. The following coordinates only illustrate the format.

```json
{"sharedPoints":{"left_headlamp_tip":[["front",742,707],["side",926,692],["top",99,625]]}}
```

Run `python3 check.py --reference` before generating geometry. For legacy inputs with no sharedPoints, perform the same reconciliation manually and add links wherever the same landmark can be identified. Compare X across plan and end elevations, Y across profile and end elevations, Z across profile and plan, using GLB axes in millimetres. Match the same side, depth and station. Silhouette extrema seen from different directions may come from different surfaces.

For each shared axis the diagnostic reports a lower bound on the worst pixel error. It divides the pairwise separation in millimetres by the sum of the two millimetres-per-pixel scales. A bound above 10 px means no single coordinate can satisfy both observations. This blocks reference preflight and final acceptance. The full model check still writes its diagnostic report. Recheck the trace, axes and point identity first. Smaller bounds still need review because several axes can contribute to one Euclidean error. Check crossing traces, wheelbase, tracks, overhangs, height, widths by station, tapers, pillar and glazing boundaries, lights and mounting points even when there are no exact point pairs.

Respect explicit dimensions and approved geometry. For unresolved coordinates start with the profile for longitudinal and vertical profiles, plan for width and taper, and end elevations for transverse sections. Choose the most reliable evidence per feature, record deviations and priorities, and inspect both three-quarter drawings. Project the common 3D stations back into all views before proceeding. Separate source disagreements from modeling errors in the report. If the references cannot satisfy both limits after verification, flag the incompatible landmarks for a concept correction or a decision. Never discard references to force acceptance.

## Trace schema

Use full-sheet coordinates. Every entry in traces is [view,id,mode,samples,nodePrefix,materialNames] with an optional seventh item [[xmin,xmax],[ymin,ymax],[zmin,zmax]] selecting triangle centroids in GLB metres. nodePrefix can be a string or a list of prefixes. Empty string and empty material list match everything. Isolate the actual feature in both GLBs. A grouped Door_F includes both front doors. Use centroid filters for the correct side and material filters for glass or mirrors. For grouped front and rear screens use distinct materials or a longitudinal filter. A previous version with separate nodes can use an explicit selector mapping in the car checker. Keep point identities, calibration and target coordinates identical for both versions. Check for false extrema from wheels, mirrors, opposite panes, unrelated materials and hidden edges.

- top and bottom use [x,targetY]. left and right use [y,targetX]. The checker intersects projected triangles with the scanline.
- center takes one [targetX,targetY] for the bounding-box center of an isolated part. Use wheel pivots or fitted axle centers for asymmetric wheels.
- uv uses one material with TEXCOORD_0. Set uvRects[material] to [left,top,width,height] of the continuous source rectangle in pixels. For a custom atlas use [0,0,atlasWidth,atlasHeight]. Each sample is [atlasX,atlasY,targetX,targetY]. Pick actual features in the baked image. The checker inverts the exported UV triangles and selects the nearest matching projection. For overlapping UVs isolate a single patch. Retain the same atlas layout for comparisons. This verifies registration only. Verify texture content, visibility, clipping, mirrored lettering and color separately in the viewer. Keep the 300 minimum achievable from geometry alone where possible.

## Review

Run check.py after every build. The global limits are at most 200 measurements strictly above 2 px and none above 10 px. Use absolute scanline errors and Euclidean center and UV errors before rounding. Filters, comparison mode and per-view statistics never change the current model verdict. A numerical failure returns a nonzero exit code after saving fresh diagnostics. Continue iterating until both limits and the visual inspections pass. The coverage guard checks distinct rounded targets, available views and categories. A missing intersection, unmapped UV, stale sheet, uncovered view of a feature or absent category stops the report. Keep measurement-sources.json with the report. The browser verifies the sheet, design metadata, review, measurements and GLBs on localhost or HTTPS before rendering. Investigate the selector or geometry and rerun. Retain the same valid samples for both versions. Never discard an outlier to lower the average. Legacy reports need groups and the new coverage before migration. Keep their original sources.

Open fit.html. Compare the same camera and version, isolate each category and review maximum errors and counts over two pixels. Inspect the worst points and regressions even when the average improves. Report geometry separately from UV registration, plus per-view means and unresolved local errors. UV projection onto a matching planar crop can have zero error even if the body shape is wrong. Neither the 300 point minimum nor the mean establishes approval.

For a plan view, define widthChecks as a list of objects with label set to a cabin trace ID and stations set to an increasing list of full-sheet X coordinates. Supply paired top and bottom targets under that ID at every station. The report converts each span and its front-to-rear reduction to millimetres using the fixed plan scale. These derived measurements carry no extra weight.

## Feature coverage and glass ranges

Use workflow.md and the per-car register before drawing curves. Keep the existing category minimums. A named trace must isolate its actual feature. For example, a hood silhouette cannot stand in for the door perimeter. Give every included feature independent controls and a physical inspection. For a wrapping lamp declare separate UV samples on an end view and the side. Record the mapping landmarks in the planned atlas before building. Validate the same texels after export.

In review.json, glassRanges is an array of [nodeName,startZ,endZ,sideSign,minimumAbsoluteX,shape,toleranceMm] in GLB coordinates. Use metres except the final tolerance. Supply a range for each uninterrupted pane on each side, slightly inside the seals, excluding pillars. Derive and freeze ranges from references. Keep the minimum below the upper rail. Retain the original glass stations within ranges. Use outward with a small numerical tolerance such as 0.05 mm for convex glass. Use flat with a justified manufacturing or drawing tolerance for planar panes. The checker samples the ends and multiple off-grid sections in every mesh interval. It detects inward offsets relative to the chord. It cannot certify smooth curvature, depth or the intended shape between cuts. Inspect highlights and add feature-specific tests for those. Never shrink a range to bypass a failed section.
