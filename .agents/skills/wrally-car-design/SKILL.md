---
name: wrally-car-design
description: Create or revise WRally six-view vehicle design sheets and measured design.json crops from photos, hand sketches or legacy sheets. Use for styling, proportion research and modeling references. Leave mesh creation to wrally-car-blender.
---

# WRally vehicle design

Speak Spanish with Fran. Write repository notes in English. Work in cars/<make>/<model>/ using existing naming conventions. Treat cars/mcmillen/impero/ as read-only.

## Establish the brief

Inspect all supplied images and existing files first. Identify fixed features, inferred hidden details and the requested change. Ask together for missing inputs only.

- Ask for length, body width excluding mirrors and height in mm. Accept a reference vehicle or era and class instead. Never infer absolute scale from an unscaled drawing.
- For a named reference such as a 2018 Mercedes S-Class, search the web for manufacturer technical sheets or brochures for that year and market. Check body style, standard vs long wheelbase, trim, units and mirror convention. Present materially different candidates with dimensions and direct links and ask which applies if unresolved. Never mix variants. Cite sources in the reply and record URLs, variant and provenance per dimension in design-notes.md. Distinguish user values, documented figures, reference-derived targets and estimates. Flag conflicts and missing evidence.
- If styling is unclear, ask about era, category or visual cues. Search web images for relevant examples (early 1990s sedans or 2020 coupes), inspect and cite them. Extract stance, glasshouse, overhangs and surface treatment. Preserve the sketch's identity. For category-only sizing compare dated peer specifications and explain estimated targets.
- Lock wheelbase, wheel diameter, track, roofline, door count, lights, trim and paint before generation. Derive plausible ratios from dimensions and references.

### Preserve wheel presence

Before rendering, inspect the original three-quarter sketch and the approved profile together. For each axle compare the visible tire and opening against the local body side at that axle. Note tire diameter relative to local ground-to-fender height, arch span, crown height above ground, exposed sheet metal to hood or shoulder, and clearance above and around the tire. Compare near and far wheels locally because perspective changes apparent size. Use sketches for visual intent and calibrated orthographics for physical dimensions.

Treat three-quarter references as read-only unless explicitly requested otherwise. For local revisions isolate the requested area on the approved sheet, preserve all other pixels and verify the difference mask. Never enlarge wheels or arches merely to match a sketch.

Lock the arch contour independently of tire diameter, rim size and ride height. Never shrink an opening automatically to preserve a constant tire gap. If a confirmed smaller tire is required, maintain ground contact, preserve the approved arch and body stance, and allow more visible wheel well. Treat donor estimates as guidance. Prioritize the approved silhouette when an estimate conflicts with it. Flag hard dimension conflicts explicitly.

## Render and refine

Use $imagegen with the built-in tool. Inspect the Impero design.png when available for presentation only. Its five views omit the straight rear. Supply the user's photo/sketch as identity input and the latest accepted sheet for edits. Adapt this prompt with the locked brief and numeric ratios.

> One wide automotive studio sheet, one identical build shown exactly six times. Warm blush seamless background, clear silhouette contrast, crisp panel gaps and realistic materials. Use identical geometry, proportions, trim and wheel alignment in all six views. Apply finishes by view as specified below. Upper row large front and rear three-quarter perspectives at matching low camera heights. Lower row four separated true parallel projections, overhead nose left, head-on front, full left profile nose left, straight rear. Allocate more horizontal room to top and profile. Match projection scale where possible. Wheels straight, level ground, no perspective in orthographics. Show all extremities and tires, clear margins and empty gutters. No text, dimensions, frames or scenery.

Include these lighting and geometry instructions in both new and revision prompts. Explicit user instructions override these defaults. Treat hex values as approximate sRGB guides. Record the final paint and technical palette separately in design-notes.md so Blender can recover the intended finish from the three-quarter views and sample details from the orthographics.

> Both three-quarter views show the actual final vehicle color and finish with soft broad reflections to reveal curvature. Use the same pale pink background as the technical views.

> Four orthographic views for tracing and texture sampling. Use a consistent technical palette across all four projections. Medium-light neutral satin gray body #A6A6A6, dark blue-gray glass #344454, anthracite tires #252525, silver rims #B8B8B8, black seals and grilles #151515, pale pink background #F5DADA. Use uniform diffuse studio lighting, aligned wheels and straight steering. No metallic finishes, visible reflections, white streaks, environment maps, cast shadows, bloom or metallic sparkle. Use gentle diffuse shading to reveal form. Clearly separate glass, seals and pillars. Keep lamps unlit with legible lens colors, grille cells, door handles and seams crisp. Keep the ground clear at tire contacts and under bumpers. Preserve identical geometry and trim. Show roof edges, windshield boundaries, rear glass and cabin width changes clearly in plan. Use equal orthographic pixels per metre where possible and a common ground line for front, side and rear.

For revisions specify only the requested delta and list unchanged features, camera angles and placement. Propagate changes to every affected view. Compare against the previous version and retry drift. Stage candidates and comparison crops in an isolated temporary directory outside the repository. Never create numbered archives. Keep only the active design in cars/<make>/<model>/. For an authorized replacement, after validation and before overwriting, save exactly one undo snapshot in the Git-ignored repository-root .design-backup/<make>/<model>/. Verify exclusion with git check-ignore. Copy only the previous active design.png, design.json and design-notes.md when present. Verify the snapshot before replacing the active files. Replace the old snapshot on each accepted change, removing stale optional files. Never rotate on previews, failed candidates or unchanged designs. First publication needs no backup. To undo, stage the snapshot before swapping it with the current design. Never include Blender assets. For previews leave active files untouched.

## Measure and deliver

Inspect the actual full-resolution PNG. For legacy input without JSON identify views visually and measure available bounds. If incomplete, retain the original and generate missing projections in a new revision for a complete handoff. Never label a perspective as an orthographic.

Create design.json with positive integer length_mm, width_mm (without mirrors), height_mm and a views object with exactly front_3q, rear_3q, top, front, side, rear. Each value is [x,y,width,height] in original pixels from top left. Measure each separately including mirrors and small clear padding, excluding neighbors. Convert preview coordinates using actual axis scales. Remeasure after every edit.

Run python3 <skill-dir>/scripts/check.py <candidate-dir> <fresh-preview-dir> with ImageMagick 7. Inspect all six resulting crops. Verify angle, completeness, separation, symmetry, shared axle positions, glass, lamps and trim. Compare body-only pixel ratios in side L/H, top L/W and both ends W/H excluding mirrors, padding and shadows. Correct visible discrepancies with imagegen and repeat validation. Report remaining deviations. These are modeling references, not CAD measurements.

## Blender handoff checks

Review each orthographic independently at native resolution. Record results by view and feature in design-notes.md in original full-sheet pixels (x right, y down). Keep design.json compatible. Provide measured landmarks for Blender calibration, separate from inferred targets. Never use crop edges as body bounds.

- Side and plan: measure bumper endpoints, axle centers where visible and pixels per metre from bumper span. At several matching longitudinal stations including pillars and rear quarters, trace both roof edges and beltline in plan. Check cabin taper against the three-quarter views. Preserve the actual pillar rake and window arcs.
- Front and rear separately: measure roof, ground, body width excluding mirrors, tire contacts, wheel centers, lower bumper clearance, lamp edges, glass and shoulder widths. Derive pixels per metre from roof-to-ground height. Compare normalized heights against profile and widths against plan. Check for inflated ends, floating tires and perspective distortion.
- Sample along each visible contour, tightening spacing around corners and transitions. Report worst discrepancies by element and view in pixels at the comparison view's scale. Mark occluded points unknown. Compare with the last accepted sheet on edits. Flag changed landmarks for recalibration in Blender.
- Verify the final color in both perspectives and the technical palette in all four projections. Check material separation, straight steering and clear tire contact without cast shadows. Accept small shading variations.
- Inspect paint, handles, lamps and grille at native and reduced texture size. If glare resembles a crease, masks a boundary or contaminates texture samples, rerender with flatter lighting. Preserve the silhouette and verify it again. Retry geometry mismatches before handoff. Document unresolved differences and avoid claiming precise alignment from an overall average.

### Physical consistency before publication

Calibrate each projection once. Use one isotropic scale per view and fixed datums. Measure longitudinal offsets aft of the front bumper, heights above ground and lateral offsets from the vehicle centerline positive toward vehicle right. Resolve image handedness from the camera, reversing lateral signs as needed. Record datums, source endpoints and orientation. Never stretch an axis, align individual features independently or count calibration anchors as independent evidence.

Create a temporary CSV with header `feature,side,top,front,rear,target_mm`. Enter measured pixel spans or signed offsets, one homologous quantity per row. Leave hidden or inapplicable observations blank. Include length (side and top), height (side and both ends), width (plan and both ends), excluding mirrors. The script takes these three targets from design.json. Add known physical targets in mm for other rows. Example for a 4 m car:

```csv
feature,side,top,front,rear,target_mm
length,800,400,,,
height,300,,225,150,
width,,180,270,180,
wheelbase,500,250,,,2500
front_track,,150,225,,1500
left_headlamp_inner_height,130,,97.5,,
```

Run `python3 <skill-dir>/scripts/compare.py design.json measurements.csv` in the candidate directory using the temporary CSV path. Exit 1 flags pairwise differences exceeding a screening allowance of two pixels per measured span per view. Inspect every residual against landmark clarity, calibration uncertainty and source precision. A clean run cannot establish coverage or physical agreement. Check the following manually and add corresponding measurable spans to the CSV.

- Before publication compare both arches against the sketch and approved three-quarter and side views. Record before/after tire and arch proportions and clearance in design-notes.md. Retry unintended extra sheet metal, undersized openings or lost wheel presence even when numeric dimensions pass.
- Within each view verify axle order, overhangs plus wheelbase against length, hub spacing, circular tires in profile, rolling radii, ground contact, arch centers and clearances. Check each track between tire center planes, left/right symmetry where intended, and that glazing, pillars, openings and lamps fit their surrounding panels. Keep front and rear tracks distinct.
- Across views compare longitudinal positions in plan/profile, heights in profile/ends and lateral positions in plan/ends. Match actual physical points at axle, cowl, A/B/C pillar, roof peak and hatch stations. Tabulate body, shoulder, cabin and roof widths and corresponding heights where observable. Trace windshield and backlight corners, pillar feet and headers, door cuts, lamp tips, grille, sills, bumper edges and spoiler. An end silhouette may combine multiple depths. Never assign its maximum width to every station. Use both perspectives to check taper, curvature, occlusion and feature identity visually only.
- Correct genuine mismatches with a targeted revision, then remeasure all affected views and rerun checks. When unresolved, identify the sheet as provisional and state which dimensions require reconciliation before modeling. Preserve the approved pair until replacement is authorized.

In design-notes.md include calibration and a table with feature/station, priority source and rationale, observed values by view, common proposed mm value and provenance, signed discrepancies, uncertainty and resolution. Prefer confirmed dimensions for scale, clear profile for axle placement and heights, plan for taper, and the corresponding end for lamp spacing and track unless better evidence exists. Document exceptions. Retain conflicting measurements and label estimates or unknowns explicitly. Never silently average incompatible points.

Publish the verified design.png and design.json together with notes in the model directory for a new or authorized updated design. Recheck the published pair. Link the active sheet and JSON in Spanish, summarize checks and estimates, and identify any unresolved issues before handing off to $wrally-car-blender.
