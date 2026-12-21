# Progressive registration

Use Python 3 and ImageMagick 7. Start from the user's approved master or the first credible new sheet. Resolve scale, handedness, independent measurements and gross framing before fine registration. Preserve an approved master's pixels throughout. Front and rear must already share the profile ground row and nominal scale. Size the end views against body width and the side length scale, leaving their actual roof heights measurable. Use 8-bit RGB or RGBA PNG, disjoint padded crops and an empty temporary workspace outside the repository. Never run the commands on active assets.

## One state per attempt at the full sequence

Use absolute paths and quote spaces. Set S to this skill's scripts directory, T to a fresh temporary directory and SOURCE to the calibrated candidate containing design.png, design.json and landmarks.json. Plan nose points left. Never subdivide the plan into independently warped regions.

```sh
python3 "$S/refine.py" start "$T/state" "$SOURCE"
```

The program stores a frozen baseline and derives the next stage from accepted snapshots. Use a fresh candidate path and controls file for each proposal. For each stage execute the following commands separately, inspecting output between commands.

```sh
python3 "$S/refine.py" propose "$T/state" "$CANDIDATE" --controls "$CONTROLS"
python3 "$S/refine.py" check "$T/state" "$CANDIDATE"
python3 "$S/refine.py" accept "$T/state" "$CANDIDATE" --reviewed
```

1. **Profile**. Keep the profile and both perspectives unchanged. Move front and rear only vertically. Move plan only longitudinally. Resolve front/side, side/rear and top/side, including overall roof height. The first accepted snapshot is state/1.
2. **Choose the controlling end**. After accepting the profile, ask Fran to choose front or rear unless he already specified it for this design. Do not select a default. Run `python3 "$S/refine.py" choose "$T/state" front` or replace front with rear. This choice is immutable for this sequence. Preserve both ends for now. Adjust only widths across the whole plan against the selected end. Keep every longitudinal coordinate fixed. Inspect all longitudinal contours before accepting state/2. This locks the complete plan.
3. **Remaining end**. Edit only the horizontal coordinate of the unselected end against the frozen plan. Keep all heights, earlier agreements, other views and coverage fixed. Require all five pairs within tolerance before accepting state/3.
4. **Final review**. Inspect all six crops, every verification panel, all physical spans with compare.py and all locked views at native resolution. Record stage counts, controls, visual exceptions and physical uncertainties. Use the verified state/3 files as the internal master. Complete the four-sheet workflow in sheets.md before publication. Leave the state, comparison images and temporary controls outside the repository.

## Transverse passes (after choosing the controlling end)

Use one symmetric monotone cubic mapping of lateral distance for the entire view. This applies identical motion at every longitudinal station of the plan or every height of the remaining end. Never use a local spline, front/rear split, or a fade around the midpoint for these passes. Check and accept replay the stored controls and reject any pixel mismatch.

Build a controls file from actual landmark measurements. Example only for a plan with 130 px of room on each side of its centerline:

```json
{"views":{"top":{"bands":[[0,0],[35,35],[63,57],[74,69],[90,90],[105,105],[114,111],[127,127]]}}}
```

For the last pass use the remaining view name instead of top. Each band knot is [source radius, target radius] in pixels from the frozen centerline. Compute target radius from the controlling view's absolute lateral offset in mm divided by the movable view's mm/px. Keep zero fixed, use increasing radii on both axes, end on a fixed anchor inside both margins. Two consecutive unchanged knots protect that entire strip byte for byte. Protect the outer body, arch flares, handles and mirror roots where possible. Translate a rigid contour by the same amount across its extent or keep it in a fixed strip. Do not trade a wavy outline for a passing score. If a single monotone map cannot preserve the design and meet constraints, keep the best clean preview, report the conflict and request direction. Omitting controls performs an identity check.

Inspect the full-width plan at native size and enlarged, especially the silhouette behind the mirrors, wheel arches, roof rails, handles and glazing. Compare against the pre-registration image and the last accepted design. Reject new extrema, pinching, kinks or ripples even when all numerical gates pass. Do not force asymmetrical designs into symmetric targets.

## Profile pass controls only

Before each pass, mark sensitive features, including lights, glazing outlines, grilles, mirrors, tires, handles, character lines and panel junctions. Build controls for the affected areas. Select these regions visually for this car, never by fixed model coordinates. Example syntax only:

```json
{
  "gain": 1,
  "views": {
    "front": {
      "rigid": [[610,690,55,26,-2,18]],
      "pins": [[610,690,-2],[637,690,-2],[664,690,-2]]
    }
  }
}
```

- All coordinates are absolute source sheet pixels for the current stage. Rigid entries are [left, top, width, height, integer translation, feather radius]. Positive motion is right on longitudinal passes or down on vertical passes. Zero holds a region still. Use whole rectangles for straight edges and rigid components. Translation is verified byte for byte. Keep rectangles and their destinations inside the editable area. Avoid incompatible overlaps.
- Pins are [x, y, displacement]. Sample endpoints, intermediate stations, inflections and both sides of shared seams. Use a common translation for protected contours or linearly varying displacement along a straight edge. Add nearby stationary pins to limit drift. Pins are soft constraints. Inspect curves between them. Preserve left/right symmetry where appropriate.
- The inverse thin plate spline uses measured signed residuals. Passing landmarks act as soft anchors. Gain in (0,1] attenuates automatic corrections only. The renderer rejects folds and excessive local compression or stretch. Use smaller moves, broader transitions or revised constraints when rejected. The controls file may be omitted on an identity pass or a diagnostic run.

## Review and rejection

The tracker matches original pixel neighborhoods in the candidate along the editable axis. Inspect every moved mark and all uncertain.json entries. Independently remeasure ambiguous edges, ground, roof, and affected boundaries on the image before acceptance. Correct only actual measurement errors. Never replace observations with desired coordinates. A featureless or repetitive patch can produce a false match.

Check writes verification.html and enlarged compare-*.png pairs (before on the left). Inspect these even on a numeric pass. Reject kinks, new waves, softened features, displaced seams and distorted circles. Only the agent after visual review may invoke accept with --reviewed. This flag attests to inspection and requires no user confirmation beyond the controlling end choice. Accept reruns all gates. Locked pixels, calibration, point coverage, frozen coordinates and earlier comparisons must survive. No newly failing comparison is permitted, including a future pair.

On failure, retry from the same frozen stage with revised controls and a fresh candidate. Keep the best visually valid improvement. Stop after two consecutive non-improvements or five corrective attempts per stage unless directed otherwise. Never bypass a blocked phase. If an earlier assumption, priority or reference must change, start a fresh sequence from the corrected baseline while preserving user locks. If conflicting references prevent convergence, preserve the active design and report the blocked pair and residuals. A successful numerical pass cannot certify the underlying 3D geometry.
