---
name: wrally-car-design
description: Create or revise four WRally vehicle design sheets (three-quarter references, flat orthographics, studio shading and texture sources) with measured crops and five-pair verification from photos, hand sketches or legacy sheets. Lock the profile, ask which end controls the complete plan, then fit the other end. Use for styling, proportion research and modeling references. Leave mesh creation to wrally-car-blender.
---

# WRally vehicle design

Speak Spanish with Fran. Write repository notes in English. Work in `cars/<make>/<YYYY> <Model>/design/` using existing naming conventions. Treat the McMillan Impero as read-only.

Use a lowercase make and a four-digit model year followed by a space and the model name, e.g. `cars/mcmillan/2010 Crusader/design/`. Confirm an unknown year with Fran. Quote shell paths. Create sibling `specs/` and `models/` directories for new cars, preserving existing contents. Publish all design outputs in `design/`.

## Deliver four sheets

Read [sheets.md](sheets.md) for all complete designs. Deliver reference.png, flat.png, studio.png and textures.png. Use a single locked geometry and common orthographic layout. The six-view composite below is an internal working master for registration and compatibility. Keep verification.html separate. Respect limited requests and preserve existing designs during previews. Flag any affected companion sheets when a partial edit would invalidate their manifest.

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

Use image generation for the initial concept, studio and texture passes, and explicitly requested styling revisions. Once the geometry pass starts, use the progressive programmatic workflow below. Keep all approved views frozen.

Use $imagegen with the built-in tool. Inspect the Impero design.png when available for presentation only. Its five views omit the straight rear. Supply the user's photo/sketch as identity input and the latest accepted sheet for edits. Adapt this prompt for the internal master with the locked brief and numeric ratios. Generate the two appearance passes separately after registration as described in sheets.md.

> One wide automotive studio sheet, one identical build shown exactly six times. Warm blush seamless background, clear silhouette contrast, crisp panel gaps and realistic materials. Use identical geometry, proportions, trim and wheel alignment in all six views. Apply finishes by view as specified below. Upper row large front and rear three-quarter perspectives at matching low camera heights. Lower row four separated true parallel projections, overhead nose left, head-on front, full left profile nose left, straight rear. Allocate more horizontal room to top and profile. Match projection scale where possible. Wheels straight, level ground, no perspective in orthographics. Show all extremities and tires, clear margins and empty gutters. No text, dimensions, frames or scenery.

Include these lighting and geometry instructions in both new and revision prompts. Explicit user instructions override these defaults. Treat hex values as approximate sRGB guides. Record the final paint and technical palette separately in design-notes.md so Blender can recover the intended finish from the three-quarter views and sample details from the orthographics.

> Both three-quarter views show the actual final vehicle color and finish with soft broad reflections to reveal curvature. Use the same pale pink background as the technical views.

> Four orthographic views for technical tracing. Use a consistent technical palette across all four projections. Medium-light neutral satin gray body #A6A6A6, dark blue-gray glass #344454, anthracite tires #252525, silver rims #B8B8B8, black seals and grilles #151515, pale pink background #F5DADA. Use uniform diffuse studio lighting, aligned wheels and straight steering. No metallic finishes, visible reflections, white streaks, environment maps, cast shadows, bloom or metallic sparkle. Use solid, flat fills without gradients or modeling shadows. Clearly separate glass, seals and pillars. Keep lamps unlit with legible lens colors, grille cells, door handles and seams crisp. Keep the ground clear at tire contacts and under bumpers. Preserve identical geometry and trim. Show roof edges, windshield boundaries, rear glass and cabin width changes clearly in plan. Use equal orthographic pixels per metre where possible and a common ground line for front, side and rear.

For revisions specify only the requested delta and list unchanged features, camera angles and placement. Propagate changes to every affected view. Compare against the previous version and retry drift. Stage candidates and comparison crops in an isolated temporary directory outside the repository. Never create numbered archives. Keep only the active design in `cars/<make>/<YYYY> <Model>/design/`. For an authorized replacement, after validation and before overwriting, save exactly one undo snapshot in the Git-ignored repository-root `.design-backup/<make>/<YYYY> <Model>/`. Verify exclusion with git check-ignore. Copy the previous active design.png, design.json, design-notes.md, landmarks.json, verification.html, all four sheets, sheets.json, sheet-points.json and the editable design sources being replaced when present. Verify the snapshot before replacing the active files. Replace the old snapshot on each accepted change, removing stale optional files. Never rotate on previews, failed candidates or unchanged designs. First publication needs no backup. To undo, stage the snapshot before swapping it with the current design. Never include Blender assets. For previews leave active files untouched.

## Measure and deliver

Inspect the actual full-resolution PNG. For legacy input without JSON identify views visually and measure available bounds. If incomplete, retain the original and generate missing projections in a new revision for a complete handoff. Never label a perspective as an orthographic.

Create design.json with positive integer length_mm, width_mm (without mirrors), height_mm and a views object with exactly front_3q, rear_3q, top, front, side, rear. Each value is [x,y,width,height] in original pixels from top left. Measure each separately including mirrors and small clear padding, excluding neighbors. Convert preview coordinates using actual axis scales. Remeasure after every edit.

Run python3 <skill-dir>/scripts/check.py <candidate-dir> <fresh-preview-dir> with ImageMagick 7. Inspect all six resulting crops. Verify angle, completeness, separation, symmetry, shared axle positions, glass, lamps and trim. Compare body-only pixel ratios in side L/H, top L/W and both ends W/H excluding mirrors, padding and shadows. Resolve gross generation errors before locking and use the progressive workflow for registration. Report remaining deviations. These are modeling references, not CAD measurements.

## Blender handoff checks

Review each orthographic independently at native resolution. Record results by view and feature in design-notes.md in original full-sheet pixels (x right, y down). Keep design.json compatible. Provide measured landmarks for Blender calibration, separate from inferred targets. Never use crop edges as body bounds.

- Side and plan: measure bumper endpoints, axle centers where visible and pixels per metre from bumper span. At several matching longitudinal stations including pillars and rear quarters, trace both roof edges and beltline in plan. Check cabin taper against the three-quarter views. Preserve the actual pillar rake and window arcs.
- Front and rear separately: measure roof, ground, body width excluding mirrors, tire contacts, wheel centers, lower bumper clearance, lamp edges, glass and shoulder widths. For a locked profile use its length calibration for all three elevations. Otherwise derive pixels per metre from roof-to-ground height and flag that this prevents independent height verification. Compare normalized heights against profile and widths against plan. Check for inflated ends, floating tires and perspective distortion.
- Sample along each visible contour, tightening spacing around corners and transitions. Report worst discrepancies by element and view in pixels at the comparison view's scale. Mark occluded points unknown. Compare with the last accepted sheet on edits. Flag changed landmarks for recalibration in Blender.
- Verify the final color in both perspectives and the technical palette in all four projections. Check material separation, straight steering and clear tire contact without cast shadows. Keep the technical palette flat. Use studio.png for shading and textures.png for base colors.
- Inspect paint, handles, lamps and grille in textures.png at native and reduced texture size. If glare resembles a crease, masks a boundary or contaminates texture samples, rerender with flatter lighting. Preserve the silhouette and verify it again. Retry geometry mismatches before handoff. Document unresolved differences and avoid claiming precise alignment from an overall average.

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
- Correct genuine mismatches with a targeted revision, then remeasure all affected views and rerun checks. When unresolved, identify the sheet as provisional and state which dimensions require reconciliation before modeling. Preserve the approved files until replacement is authorized.

In design-notes.md include calibration and a table with feature/station, priority source and rationale, observed values by view, common proposed mm value and provenance, signed discrepancies, uncertainty and resolution. Prefer confirmed dimensions for scale, clear profile for axle placement and heights, plan for taper, and the corresponding end for lamp spacing and track unless better evidence exists. Document exceptions. Retain conflicting measurements and label estimates or unknowns explicitly. Never silently average incompatible points.

### Verify overall height against a locked profile

When the profile is locked, preserve its pixels and use its bumper span and length as the only scale for side, front and rear. Recompose both ends at this scale on the same ground row. Set `"elevation_scale": "side"` in landmarks.json. Include `roof_peak` in points with the measured highest structural roof pixel in each elevation, excluding antennas. Measure each independently on the final PNG. Verify both red height guides and inspect a common-ground lineup. Require equal roof rows within one pixel. Never calibrate the ends from their own roof height in this mode. Record the profile-derived overall height and flag conflicts with confirmed dimensions.

### Refine against red projection guides

For every new design or revision, build a separate verification sheet from the actual checked crops. Keep the six-view concept clean. Never ask imagegen to draw guides. Use the same calibration as above. Save landmarks.json in the candidate directory. Example structure with illustrative coordinates only (expand to all features):

```json
{
  "origins": {"side":[100,500], "top":[100,800], "front":[1200,500], "rear":[1700,500]},
  "ends": {"side":[900,500], "top":[900,800], "front":[1200,200], "rear":[1700,200]},
  "points": {
    "left_headlamp_outer_upper": {"front":[1360,360], "side":[150,361], "top":[152,959]},
    "left_tail_lamp_outer_upper": {"rear":[1540,320], "side":[850,322], "top":[851,961]}
  }
}
```

- Use original full-sheet [x,y] pixels. For nose-left side and plan, origins and ends are front and rear bumper stations projected onto ground and vehicle centerline respectively. For both ends use ground and roof levels on the centerline. Verify orientation before measuring. Vehicle right is up in plan, image left head-on and image right from behind.
- Measure each physical point independently in every applicable view. Name by vehicle side, feature and station. Omit hidden observations and explain omissions in notes. Never project a missing measurement into another view as evidence. For curves use the same physical midpoint or named intermediate station across views, never independent projected arc midpoints.
- Include every corner of headlights, tail lamps, windows and glazing, each axle center and tire top and bottom where visible. Trace start, middle and end of every defining line including hood, doors, arches, grille, windshield, backlight, roof, bumpers and panel seams. Add extrema, inflections, changes in curvature and design-specific details. Check coverage manually against each crop.
- Run `python3 <skill-dir>/scripts/verify.py <candidate-dir> <fresh-preview-dir>` using the crops just exported by check.py. Open verification.html and inspect all five panels. Front/profile and profile/rear share height, front/plan and plan/rear share signed lateral position, plan/profile share longitudinal position. The script rotates plan and reflects front for lateral checks only. Red guides project from the first measurement, blue segments show residuals to the second. Hover or focus rows to isolate crowded guides.
- Review every offset alongside compare.py and source uncertainty. Check point identity and calibration first. For real drift, retain the authoritative view, register the affected projections using the progressive workflow, then recrop, remeasure and regenerate both checks until reconciled. Never move a mark to hide an error. Missing pairs block generation. Sparse or unverified coverage and unresolved discrepancies require a provisional result. Record worst residuals per pair and remaining exceptions in notes.

### Mandatory progressive locks and automatic correction

For every new sheet or geometric revision, read [registration.md](registration.md) and run scripts/refine.py. After approving the profile ask Fran whether front or rear has priority unless already specified. Otherwise work autonomously. Respect explicit edit scope and master choices. The bundled sequence assumes a locked nose-left profile. Use elevation_scale side and measure roof_peak on all three elevations. Stage all work outside the repository.

1. Lock profile and both perspectives. Reconcile heights in both ends and longitudinal positions in plan.
2. Lock the chosen end. Reconcile the entire plan as a continuous surface with that end. Preserve longitudinal stations.
3. Lock the plan. Reconcile only the remaining end horizontally.
4. Require the final five-pair verification and physical and visual inspections before publication.

Never advance with unresolved active pairs or regressions. Use protected thin plate splines for profile reconciliation only. Use continuous monotone transverse bands for the entire plan and then the remaining end. Reject any new ripples, pinching or loss of silhouette before scoring. Review enlarged comparisons and independently verify tracked landmarks. A clean verify.py run alone cannot authorize promotion. Keep the active files unchanged if blocked.

After geometric verification run the four-sheet workflow in [sheets.md](sheets.md). Publish the four validated PNGs, sheets.json, sheet-points.json and the matching design.png, design.json, design-notes.md, landmarks.json, verification.html and applicable editable sources together. Recheck the published files. Link all four sheets individually, the verification and metadata in Spanish. Report geometric and appearance checks separately, including estimates and unresolved issues before handing off to $wrally-car-blender.
