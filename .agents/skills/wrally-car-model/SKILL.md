---
name: wrally-car-model
description: Build a low-poly WRALLY game car in Blender from the design folder made by wrally-car-assets. Delivers a GLB under 7000 triangles with interior, separate standard parts and pixel textures, plus an interactive viewer. Use to create or revise the 3D model of a car.
---

# WRALLY car model

Speak to Fran in Spanish. Write files in English.

The body is one smooth skin made from a few tables in `specs/form.json`. Doors, hood, bumpers, lamps and glass are cut out of that skin along the drawn lines, so cutting never bends the surface. Everything else is painted.

## Rules

- 7000 triangles at most, interior included.
- Style lines, light catchers, grilles and diffusers stay in the texture. Model only what `decisions.modelled` lists.
- Wheel openings use alpha. Add flares as separate parts only if `decisions.wheel_flares` says so.
- Smoothness beats matching the drawing. Never add a point to a table to fix one view. If two views disagree, keep the smoother shape.
- A modelled headlight is hollow, with everything inside its flush cover. A modelled tail lamp is an open recess with solid rings below its edge. A painted one adds no geometry.
- Pillars keep one thickness. `wrally-car-assets` checks it.

## 0. Check the inputs

You need `design/car.json` and `design/textures` from `wrally-car-assets`, approved by Fran, and Blender. If something is missing, stop and ask.

Work in a candidate folder outside the repository with `design/`, `specs/` and `models/`.

### A new body type

`body` in `car.json` names the template, `assets/<body>.json`. `make.py` stops when there is none. Once Fran has agreed to extend the skill:

1. Write `specs/form.json` for this car, starting from the closest template.
2. Add only what the car needs: surfaces in `scripts/skin.py`, cabin, engine and extra parts in `scripts/model.py`, required parts in `scripts/check.py`. Choose by a table or value in `form.json`, never by the car's name.
3. Rebuild an accepted car of each older type outside the repository. Its triangle count and look must not change.
4. Show Fran the grey shape in the viewer and wait for approval before textures.
5. When Fran accepts the car, save its form as `assets/<body>.json` and update the limits below. Leave out what only this car has, such as scoops, ducts, a moving spoiler, exhaust tips or repainted highlights: they need shapes in its own drawings. List missing parts in `absent_parts`.

## 1. Shape

```bash
python3 scripts/make.py "<car folder>" --grey
```

The first run copies the template of the body type to `specs/form.json`. Adjust its tables to the new car, using `design/lines.json` for the numbers:

| Table | Controls |
| --- | --- |
| `edge_z` | Height of the body edge under the windows, along the car |
| `nose_s`, `tail_s` | Front and rear profile, from the bottom (0) to the edge (1) |
| `sections` | Half width by height at the front axle, middle and rear axle |
| `base_inset`, `base_lift` | Distance from the body edge to the foot of the glasshouse, which always follows that edge |
| `corner_front`, `corner_rear` | Roundness of the corners in plan. Higher `n` is squarer |
| `cowl`, `header`, `rail`, `roof_z`, `rear_header`, `backlight` | Glasshouse |
| `roof_line` (optional) | Roof gap from the windscreen corner to the tailgate corner. The number is how far it bows towards the centre, in metres |
| `cuts` | Outlines of hood, doors, bumpers and hatch, in drawing units. Without `hood`, the hood reaches the crest of the wings |

A form with `deck` builds a coupe instead: wings higher than the hood, a wide shoulder and a roof that runs to the tail with the rear glass in it. `edge_z` is then the crest of wings and haunches. It uses these tables too:

| Table | Controls |
| --- | --- |
| `hood_center`, `hood_section` | Height of the hood on the centre line, and how it climbs to the crest: 0 at the centre, 1 at the crest |
| `foot` | Foot of the cabin, `[s, half width, z]`, from the windscreen corner to behind the rear glass |
| `shoulder_bow` | How far the shoulder swells between the crest and the foot, in metres |
| `rail`, `roof_z` | Edge and centre line of roof and rear glass in one run |
| `deck` | Where the surface behind the rear glass starts |
| `blend` | Where the cabin side starts to melt into the haunch, and over which length |
| `top_rows` | `[until s, row]`: rows of the wing painted from the top drawing. Keep them clear of the wheel opening, which only the side drawing cuts |
| `unseen` | Joints between parts that the design does not show, `[part, part, side box or null]` |
| `skip_lines`, `skip_shapes` | Drawn lines and shapes to leave out of one view when another view already paints them |
| `repaint` | Shapes laid over the texture of a view, where the finished surface needs them. `mat` takes the car colour as in the drawings, `color` is a finished colour that never changes. `shine` is a painted reflection, a share from 0 to 1 of white over the car colour |
| `lamp_disc`, `lamp_aim`, `lamp_depth` | One round lamp face `[x, y, radius]`, centre in units of the front drawing and radius in metres, with light ring and projector drawn on it. Keep the aim almost straight ahead, or the car looks cross-eyed |
| `fuel` | Fuel cap `[s, half width, radius]`. It gets its own flat patch, so it stays round on a sloped panel |
| `exhaust` | How far the tips stand out, in metres. Place and size come from the `exhaust` circle in the rear drawing, or from the `exhaust_tip` outline for tips that are not round |
| `flap` | Moving spoiler: `thickness`, full `lift` in metres, `tilt` in degrees and `strut` `[s, x]`. `cuts.flap` is its outline from above. `base` is the part it leaves, `Tailgate` if missing. On a sloping blade, `sink` sets how far the struts reach below their travel. `cuts.flap_gap`, 6 to 7 mm larger all round, leaves a black open joint: stop it short of the tail edge, so the body keeps that edge behind the spoiler |
| `intake` | Depth at the front and at the back of a recessed duct in the shoulder, in metres. Its outline is `intake` in the `front` group of the top drawing |
| `scoop` | Air scoop on the rear glass, rows of `[s, half width, height]` from the open mouth to the tail. Keep it under the height of the car |
| `engine_mid` | `[front, back, top]` of an engine behind the seats. Give `cabin.bay` the height of the bay floor, so it shows through the glass |
| `cowl.points`, `header.points` | Foot `[s, half width, z]` and top edge `[s, half width]` of a screen that wraps round, point by point from the centre. Both need one point more than the second number of `segments` |
| `screen_view` | `top` cuts the windscreen from the top drawing, for a screen that lies flat. `front` if missing |
| `cuts.hatch_top`, `cuts.rear_frame` | Hatch and black frame round the rear glass, from the top drawing. Cut in the mesh they keep a straight edge, which the coarse top texture cannot give |
| `slats` | Bars across the louvre behind the rear glass: stations `s`, `half` width and depth `wide` |
| `kits` | Versions of one car with their own parts, by kit name. See [Kits](#kits). `plain_name` names the car without a kit in the viewer |
| `fins` | Upright diffuser plates: `depth`, `thick`, `taper` per point and `lines` in rear drawing units, top to bottom |
| `tail_edge` | Sharp edge round the tail panel. `path` closes the panel in the rear drawing, `depth` is how far the panel sinks behind the edge, `fade` `[y, y]` brings it back to the surface at the bottom, `bevel` `[aft, wide]` is the strip that catches the light and `break` turns the light at the edge. Skip the drawn lines it replaces |
| `side_duct` | Depth at the front and at the back of an intake in the flank, in metres. Its outline is `side_duct` in the side drawing, with the carbon rim `side_duct_rim` round it |
| `gull` | Lining and frame of doors that take a piece of the roof: thickness of the `door` and of the body `frame`, height of the lower `card`, station `card_from` where the upper one starts, `tol` of the outline. See [Roof doors](#roof-doors) |
| `thin` | Removes corners that add no shape, within `mm` and `deg`. Borders stay. Use it when many cuts go over the triangle limit, and look at the reflections again |
| `windscreen` | `grid` makes the whole windscreen surface the glass, so it ends exactly on the roof, pillars and hood. `bulge.low` is the share of its bulge that sits in the lower third |
| `glass_top`, `glass_half`, `rear_glass` | Rear glass as a regular trapezoid on the roof mesh: station of its upper edge, half width at the top and at the bottom. `rear_glass` `fixed` keeps it on the body, over a separate boot lid cut by `cuts.hatch_top` |
| `glass_frame` | Width in metres of the black frame round that glass and along the top of a `grid` windscreen. It is cut in the mesh, so it stays straight and even |
| `inlays` | Flat pieces with clean edges, `mat` and outline `d` in the top drawing, such as roof joints and louvres. The last one wins, `inside` keeps a piece within the earlier ones and `tol` simplifies its outline. Skip the drawn shapes they replace |
| `roof_ribs` | Two ends of a soft painted ridge along the roof, `[x, y]` in the top drawing, mirrored |
| `redraw` | New paths for drawn shapes and lines of a view, by id, where the finished surface needs them. It changes the textures only, never the approved drawings |
| `outlines` | New paths, by view and name, for the cuts in the mesh |
| `cuts.door_window` | Outline of the door in the window area, in the side drawing, so the door never cuts the pillars |
| `plain_cover`, `lamp_wall` | Headlight cover without the outline of the light strip, and colour of the walls inside a hollow headlight |
| `floor_end` | Station where the floor ends. Behind the rear wheels it then reaches the skin, so no daylight shows in the open boot |
| `cabin.front` | Station where the top of the dash starts, for a windscreen with its foot far forward |
| `sill_fade` | Stations between which the windows leave the foot of the cabin and return to the drawn edge |
| `splitter`, `skirt`, `mirror`, `cabin`, `engine`, `hinges`, `absent_parts` | Extra parts and their places. A `splitter` without `fin` has no end plates. With `from` it is one blade under each front corner that follows the foot of the body. `cabin.seat_in` brings both seats towards the centre in a narrow cabin. A tailgate hinge is `[s, z]`, at the top of the glass on a fastback. `Door_axis` `[out, up, aft]` inclines the door hinge, for doors that swing up and outwards. The model carries the axis and the game opens the door about it. `Door_pivot` `[s, half width, z]` is a point on that hinge. Put it ahead of the front edge of the door and level with the skin, or the corner of the door sinks into the wing. The model check measures it. `Door_arm` `[axis, elbow, door, half width, half thickness]` with points as `[s, x, z]` draws the hinge arm. It starts on the axis well inside the wing, bends in the footwell and comes out through the door opening, never through the skin. `Door_shell` `[front points, rear points]`, each from the belt down and inside the skin, closes the door into a solid leaf for the arm to bolt to. Keep the upper front points 5 to 8 cm behind the seam so they clear the wing. `check.py` fails if the lining or arm shows through the skin during the swing |

### Roof doors

Doors that take their window and a piece of the roof, such as gull wings, need four cuts that meet: `door_front` for the body side, `door_cab` for the cabin side, both in side drawing units, `door_roof` in top drawing units, and `door_wing` in side units for the wing beside the front corner of the window, which stays on the body. Leave a fixed spine in the middle of the roof and put `Door_pivot` on its edge with `Door_axis` `[0, 0, 1]`. `check.py` follows each point of the door while it opens. If the lining goes through the body, bevel or thin the lining. Do not loosen the check.

### Kits

One model carries the parts of every version. `kits` holds one table per kit, with a `name` and any of these:

| Key | Part |
| --- | --- |
| `rim` | Name of a drawing in `parts` of `design/car.json`, drawn like `wheel`. It becomes `models/textures/rim_<kit>.png` on the same wheel |
| `caliper` | Colour of the brake calipers |
| `splitter`, `skirt`, `fins` | As for the car itself. A splitter with `from` 0 runs across the nose, `steps` sets its smoothness |
| `skirt_fin` | Upright blade on the skirt at half width `x`, `pairs` of `[s, z]` along it |
| `lip` | Raised tail edge, rows of `[half width, front s, back s, rise, aft]`. `lid` is the half width where the boot lid ends: the middle opens with it and the ends stay on the body |
| `canards` | Blades round the front corner, `from` and `to` as `[s, z]` on the skin, `out` in metres |
| `tips` | Round exhaust tips instead of the plain ones: centres `at` `[half width, z]`, radius `r`, how far they stand `out` and optional `sides`. The skin of the diffuser closes the opening of the plain tips |
| `vents` | Louvred outlets on the hood: four `corners` `[s, half width]`, `slats` and `rise` |
| `wing` | Fixed wing on the boot lid: `at`, `section`, `span` `[half width, drop]`, `plate`, `strut_x` and `strut` |

Each part is a node named `<part>_<KIT>` with the extra `kit`, and `replaces` when it stands in for a part of the plain car. Rims are children of their wheel, `Wing` and `Spoiler` of `Tailgate`, `Vent` of `Hood`. The game and the viewer show the parts of the active kit and hide the ones they replace. A form without `kits` keeps its rims in the wheels and its calipers in `Chassis`.

The limit of 7000 triangles counts for each version on its own, and `check.py` checks every one. Open the boot in the viewer with each kit on. `preview.py <car> <views> kit=<name>` renders a version.

Use few rows per table. Look at `models/preview.png` in grey: silhouette, shoulders, corners, roof and the rear pillar meeting the haunch must read as the car in the renders with clean reflections. Fix the shape before looking at textures.

## 2. Textures and parts

```bash
python3 scripts/make.py "<car folder>"
```

This redraws the textures without the separate parts, leaves their paint neutral grey, cuts the parts, shades the seams and style lines by distance on the surface (`relief.py`), adds wheels, interior and mechanics, and checks the result. `CHECK OK` is required.

`OPEN EDGES` means that the skin has a crack, and the build fails. Fix the grids in `skin.py` before going on.

`JOIN` lines give the drawing coordinates where the side texture meets the front and rear ones, one point per height. If a painted light or trim breaks there, change its path in `car.json` so both drawings reach the join at the same height.

Compare `models/preview.png` with `design/reference.png`. The last row shows a headlight up close and the doors open. Three correction rounds at most, all changes of a round in one go.

## 3. Paint

The game tints each car while it runs, so no car colour is baked into a texture. The export does this by itself:

- `models/textures/<view>.png` keeps the paint in neutral grey, with its shading and lines. `<view>_mask.png` is white on paint and black on lamps, grilles, trim and glass.
- `models/paint.json` lists the painted materials with their masks. `scripts/car_paint.py` in the repository reads it and marks the GLB: `extras.paint` holds the colour of plain paint in the texture, and the red channel of the metallic-roughness texture holds the mask.
- `check.py` fails if a painted material is not marked. Blender shows the scene in grey. `preview.py` and the viewer tint it with the colour in `design/car.json`.

Then write `specs/paints.json`, the range the player picks from in the garage:

```json
[{"id": "azul-cobalto", "name": "Azul Cobalto", "color": "#1f4f9c", "finish": "metallic"}]
```

Ask Fran for the range of each new car: they decide the colours and want it short. Do not fill it up yourself. Finishes are `solid`, `metallic` and `matte`. Start with the design colour. Names are commercial and in Spanish, like Azul Cobalto or Rojo Magma, and never a real brand's paint name. `look.paint` in each version's spec is the id it leaves the factory with. Add `look.paints`, a list of ids, when a version does not come in the whole range. `src/models.ts` imports the file. The finishes themselves are in `src/paint.ts`.

Look at the lightest, the darkest and a matte paint in the viewer. Trim that takes colour, or paint that keeps the old one, is a wrong shape or a fixed `color` in the drawings or in `repaint`.

## 4. Show it

```bash
python3 scripts/viewer.py "<car folder>" "<site folder>"
```

Serve the site folder and open the printed path. **Pintura** in the side panel switches between the paints. Always show Fran the model there, not only stills. Say what is still weak.

## Parts

One node per category, left and right together, except the wheels: `Body`, `Hood`, `Bumper_F`, `Bumper_R`, `Tailgate`, `Door_F` (`Door_FL`, `Door_FR`), `Door_R` (`Door_RL`, `Door_RR`), `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`, `Headlight`, `Taillight`, `Glass`, `Spoiler`, `Exhaust`, `Interior`, `Seat`, `Chassis`, `Shock`, `Engine`, and `Splitter` and `Skirt` when the design models them. Each door leaf carries its own window, inner panel and mirror, and opens on its own hinge. `Glass` holds only the fixed windows. Hinged parts and wheels have their pivot at the hinge or hub. A moving spoiler is the node `Spoiler`, closed at rest. Its extras hold the full travel for the game: add `lift` to `position.y` and set `rotation.x` to `tilt`, both times the opening from 0 to 1.

## Limits

There are starting forms for five-door hatchbacks (`hatch5`) and two-door fastback coupes (`coupe2`). For any other, follow [the steps for a new body type](#a-new-body-type). Flares are not built yet. Add them in `extras` in `scripts/model.py`. Follow `cars/AGENTS.md` before replacing an active model.
