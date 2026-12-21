# Visual benchmark · 2010 McMillan Crusader R4

Fran accepted this appearance on 2026-12-18. Inspect [the eight views](crusader.jpg) before building surfaces and when comparing a candidate. The [measured baseline](crusader.json) identifies the source GLB by SHA-256 and includes a working configuration example. The images show the approved GLB in the reusable viewer. They illustrate the expected level of finish. Fit every new car to its own evidence.

| Left | Right | What to look for |
| --- | --- | --- |
| Front three-quarter | Rear three-quarter | Continuous highlights through corners, distinct wheel shoulders, readable gaps and lower trim |
| Shaded profile | Shaded wire overlay | Sparse lateral skin, separate flare relief, jamb detail ending at the shoulder |
| Outer lamp corner | Front wheel | Independent emitter axes, clear cover, controlled return of the bumper accent, bevel and readable fasteners |
| Closed trunk | Lid hidden | Painted line coincides with the moving edge, inner lights leave with the lid and the quarters stay fixed |

The car used 3,654 mandatory and 220 optional triangles. Every exported triangle had a base color map and noncollapsed UVs. The profile used a 256 × 128 mask, the bonnet a 96 × 72 map and each shared hub a 64 × 64 map. Twelve angular intervals and two radial bands formed each flare. Treat these as starting points for comparable cars. Use the actual reference to choose topology, cuts, glass curvature, wheel design, equipment and optics.

The local density check found six cells for review and 144 high-aspect triangles across the monitored shell including doors and trim. Both rear corners and the rear door skin below the quarter windows had zero high-aspect warnings in the sampled areas. Compare the same physical areas across revisions. Global totals alone can conceal a dense strip.

## Acceptance record

R4 is a visual benchmark. It still had 24 section conflicts and 197 of 911 controls exceeded 2 px. The maximum was 29.80 px on the front lens in profile. The corresponding texel had incompatible profile and front targets. Keep the 10 px production maximum and the existing guide checks. The headlight registration issue, placeholder mechanical parts and untested runtime support for separate fender nodes remain open. Do not copy the prototype's approval bypass, raw coordinates or unresolved errors into a production build.

## Repeating a review

1. Save current inputs and camera positions in the isolated candidate. Record the previous GLB hash, part counts, projections and local issues. Keep today's approved design decisions fixed for this car.
2. Compare the same view with paint and reflections switched off separately. Use the shaded wire overlay, then isolate the panel and inspect the hole it leaves. Separate color errors, normal discontinuities and physical ownership before choosing a correction.
3. Correct the responsible layer locally. Test both sides, the neighboring surfaces and every affected visibility combination. Check that a paint-only fix preserves vertex positions, triangles and part assignment. Compare numerical regressions without moving targets.
4. Regenerate the scene, GLB, maps, reports and viewer together. Show the previous and current images at identical framing, then a link to the current viewer. Mark the revision visibly, verify the displayed triangle count and ensure downloads target the same export. Keep the prior candidate available outside the car tree until review. Record visual approval separately from fit and runtime validation.
