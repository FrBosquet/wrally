# 2010 McMillan Crusader

## Sources and authority

The approved sketch interpretation is a compact four-door sporting sedan. The two original painted three-quarter views in reference.png establish paint and character. The four approved SVGs remain the geometry authority. Profile first, front elevation second, complete plan third, rear last. No silhouette, scale, camera or approved SVG was changed in this refresh. design.png retains the legacy six-view calibration and design.json retains its source rectangles. The new sheet origins are in sheets.json.

Flat body #A6A6A6, glazing #344454, tires #252525. The albedo interpretation uses cobalt #112C9A and slate #24303E. Studio and albedo studies generated from the concept informed the two passes. The generated drafts changed wheels and apertures so the distributed sheets use vector materials on the original SVG paths. Studio shading is an artistic interpretation of curvature, especially arch depth and door relief. It does not measure depth or simulate a physical light rig. Textures are material and detail sources, not a finished atlas. Keep the projector and side lens landmarks in a single developed strip per cluster. Preserve ten spokes from the orthographics. The drawings simplify tire tread, reflectors and glazing.

## Calibration

All dimensions are project targets. Length 4500 mm, width 1810 mm without mirrors, height 1405 mm. Profile span 583 px, elevations 129.556 px/m, ground y=798, roof y=616 in the composite. Plan length 511 px at 113.556 px/m. Widths of 205 plan pixels and 234 end pixels imply 1805.3 and 1806.2 mm respectively within rounding. Height 182 px gives 1404.8 mm. Axle centers in the side crop are x=136 and 483, y=171. Wheelbase about 2678 mm and nominal tire diameter about 719 mm are estimates. Track is provisional. Plan glazing headers have half widths of 57 and 58 px. Resolve group transforms, mirrored uses and clipping before sampling SVG paths.

## Verification

The 70 shared observations pass the existing per-pair tolerance. Largest absolute residuals in mm are front/profile hood seam 23.16, front/plan right light 8.01, plan/profile mirror center 27.20, plan/rear right tail lamp 12.36 and profile/rear outer lamp 23.16. Keep these as drawing uncertainties. The same projection and independent raster measurements serve different purposes.

The companion sheets have 401 distinct registration stations across four views. sheet-points.json contains crop-local positions from independent background transitions and contrast-weighted transects near selected seams. A material change can shift a contrast peak within the same outline. Maximum sampled displacement 1.22 px at the rear door cut. The station counts are 116 plan, 82 front, 125 profile and 78 rear. Visual review covered the outer profile, arches and door cuts, front projectors, grille and scoop, plan glass and edges, rear light returns and exhausts. The side elevation does not establish lens depth. The dark recess under the nose, thickness of the arch lips and secondary reflection on the trunk require three-dimensional judgment.

## Reproduction

Use the design skill's sheets.py bases in a fresh staging directory containing design.png and design.json. Copy the four SVGs and appearance.cjs beside the master. Run node appearance.cjs there with playwright-core and Chrome available. Run python3 measure.py with ImageMagick 7 to remeasure the registered planes for this unchanged design. Update transects after a design change. Run sheets.py finalize followed by check and repeat the visual review. Retain the flat technical plate for measurement, the three-quarter images for independent visual comparisons and the texture sheet for color sampling.
