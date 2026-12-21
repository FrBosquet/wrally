# Four design sheets

Produce these four separate PNGs in design/ for a complete new design or authorized full refresh. Keep the same variant, trim, wheels, steering angle and visible equipment throughout. Keep approved SVGs as the geometry source whenever present. The six-view design.png and its original design.json remain internal calibration inputs for old tools. The red-line verification is a separate diagnostic. Never put registration lines or labels over any deliverable image.

| File | Views | Use |
| --- | --- | --- |
| reference.png | Front and rear three-quarter | Final paint, stance, materials and identity |
| flat.png | Plan, front, profile, rear | Authoritative tracing, masks and measurement |
| studio.png | Same four orthographics | Surface interpretation and highlight continuity |
| textures.png | Same four orthographics | Clean base-color detail for UV baking |

## Workflow

1. Complete registration and five-pair verification first. Keep accepted SVGs and technical crops flat. For new designs use the approved SVG raster exports in the four calibrated rectangles where available. Never reillustrate a locked master to obtain different lighting.
2. In an isolated candidate containing the six-view inputs run `python3 "$S/sheets.py" bases "$CANDIDATE"` with S pointing at the skill's scripts directory. This makes the first two sheets from the exact crops without rescaling. Their new crop origins are independent of design.json. Each row has 16 px gutters. The other two sheets must use the exact flat layout.
3. Use the built-in image generator for appearance edits with the approved flat image as the geometry input and the painted perspectives as supporting evidence. Work on one projection at a time when needed. Use the same masks for panels, glazing, lamps and background across passes. Lock the camera, shape, seams, silhouette and all feature positions. Render each appearance directly from the flat base. Preserve native framing when reassembling. Reject changed shapes and regenerate affected crops. Never stretch a projection or deform a locked SVG to accommodate a generated image.

**Studio prompt.** Preserve this exact parallel projection. Neutral gray satin clay body. Broad, controlled studio strips and soft fill at a consistent vehicle-relative direction. Reveal changes in curvature, pillar transitions, wheel arch lips, shoulder, door recesses, hood and deck. Retain all seams. No glare obscuring edges, text, scenery, new trim or ground shadows. Do not invent character lines from highlights.

**Texture prompt.** Preserve this exact parallel projection. Use the approved final base colors and material divisions. Flat diffuse albedo-like illumination. Retain unlit lamp internals and side returns, grille cells, tires, wheels, seals, badges, handles and trim. No specular reflection, cast shadow, baked lighting gradients, ambient occlusion, bloom or studio streaks. Keep sharp local detail, especially at the face-to-side transitions. This is a source for texture baking, not a finished UV atlas or measured PBR data.

4. Record independent observations in sheet-points.json. Use crop-local pixel coordinates from the top left. Include at least six distinct stations per view, distributed across the full silhouette and interior. Add every relevant corner, pillar, door seam, arch, wheel center, lamp tip and return. Example of one station only:

```json
{"side":{"front_arch_apex":{"flat":[136,130],"studio":[136,131],"textures":[136,130]}}}
```

5. Run `python3 "$S/sheets.py" finalize "$CANDIDATE"`. It verifies base crops, layout, distinct appearance pixels in each projection and a maximum two-pixel Euclidean displacement from flat for every recorded observation. It writes sheets.json with per-sheet views, hashes and worst residuals. The script cannot identify features or certify unmeasured geometry. Inspect each variant over flat at native resolution by toggling and overlaying the visible contours. Check silhouettes, interior seams, wheel openings and face-to-side optical continuity. Inspect the texture crops at baking size. Record checks, inferred volumes and unresolved ambiguities in design-notes.md. Never copy coordinates across passes as a substitute for remeasurement.
6. Run `python3 "$S/sheets.py" check "$CANDIDATE"` and repeat after authorized publication. On failure keep the current design untouched and return a provisional preview with the failed view and feature. Never substitute a recolored duplicate, blank image or legacy flat crop for a missing appearance pass.

## Coordinate contract

Keep design.json, landmarks.json and the five-pair verification in original six-view coordinates. For a point in design.png subtract the view origin in design.json and add the matching origin in sheets.json → sheets → role → views. Do not apply a scale factor. The three orthographic sheets share identical rectangles. Geometry comes from flat, inferred volumes from studio, and texture samples from textures. Use reference for independent visual review. Resolve contradictions in favor of the approved geometry and flag drift.
