---
name: wrally-car-assets
description: Turn the approved pair of WRALLY car renders into four orthographic drawings, named measurements, recorded decisions and pixel textures with painted light. Use after wrally-car-renders, or to change the drawings of a car. Does not make the renders or the 3D model.
---

# WRALLY car assets

Speak to Fran in Spanish. Write files in English.

One file, `design/car.json`, holds the whole design. `scripts/build.py` turns it into every drawing and texture. Edit the file, never the output.

## Rules of the model this feeds

- 7000 triangles at most, interior included. Separate standard parts for customisation.
- Style lines, light catchers, grilles, vents and diffusers are painted. Geometry only for features Fran names.
- Wheel openings are cut with alpha. Flares are separate parts over them.
- Pillars keep one constant thickness.
- Smooth surfaces matter more than matching every view. Do not chase pixels between views.

## 0. Check the inputs first

Before any other work, confirm that you have:

- The front and rear three-quarter renders Fran approved, as `design/render_front.png` and `design/render_rear.png`, joined in `design/reference.png`. `wrally-car-renders` makes them. If they are missing, use that skill first. Measure concept images directly only when Fran says so for that car.
- `uv`, ImageMagick 7 (`magick`) and, outside macOS, `rsvg-convert`, for measuring.

If any is missing, stop and ask Fran for it. Do not search the disk for long, reuse older material or start on later steps meanwhile.

### Body type

Name the body type from the renders and look for its template in both skills: `assets/<type>.json` here and in `wrally-car-model`. Only `hatch5`, a five-door hatchback, exists so far. If either template is missing, stop before measuring and tell Fran:

- Which parts of the shape the tools cannot build yet. For a mid-engined car: the deck between the rear glass and the tail, the engine behind the seats and a cabin without rear seats.
- That the first car of a type needs new code in `wrally-car-model`, and that later ones reuse its template.

Continue only after Fran agrees. Never force another body type into the hatchback form. When Fran accepts the finished car, save its template in both skills, without its name, decisions and notes.

## 1. Ask once

Look at the renders first. Then ask everything in one message and record the answers in `decisions`:

1. Does it have wheel flares? On which axles?
2. Are the headlights modelled or painted? And the tail lamps?
3. Which features deserve geometry? Suggest the ones you see, such as a wing, scoop or splitter.
4. One real size to set the scale: the overall length or the tyre diameter. Proportions come from the renders in step 2. Never take them from a real car, even one Fran names as inspiration.

Always ask questions 1 and 2, with these options, even when older notes or a previous attempt hold an answer. Show that answer as the suggestion. For headlights and tail lamps offer:

- Modelled hollow: a real recess with the projector inside and a flush clear cover. Nothing stands proud of the body.
- Painted: everything in the texture on the smooth body.

Save each one as `{"value": ..., "source": "Fran", "asked": "<date>"}`. `build.py` refuses an empty decision or one without that date.

## 2. Measure the renders

Never draw a view by eye. A car drawn with the sizes of a similar real car was rejected: its rear overhang was 22 cm too long and its lamps sat in the wrong place.

Mark the two renders in `design/trace.json`. [CTA Toscana (2016)](<../../../cars/cta/2016 Toscana/design/trace.json>) shows the full format. Two of its marks are known to be off, the front of `dlo` and one pixel of `grille`, and its drawings were corrected by hand. For exact pixels, open enlarged crops with a coordinate grid:

```bash
uv run scripts/measure.py "<design folder>" --grid front 90 300 330 330 3 crop.png
```

The numbers are x, y, width and height of the crop and its enlargement. In `trace.json`:

- `images`: `front` and `rear`, relative to the design folder: `render_front.png` and `render_rear.png`.
- `rims`: for each view, the box `[left, right, top, bottom]` of the metal rim of the `front` and `rear` wheel.
- `tyre_diameter` in mm and `tyre_ratio`, tyre diameter over rim diameter. If Fran gave the length instead, run once and scale the tyre by the wanted length over the measured one.
- `points`: 20 or more sharp features, with their pixel in every view that shows them: `front`, `rear`, and `front_far` or `rear_far` for the same feature on the far side. A third number below 1 lowers the weight of a doubtful mark. At least one point, better three, needs both sides in one view and also a mark in the other view, such as a mirror tip. Without them the width is a guess.
- `centre`: pixels on the centreline, front and rear, including the foremost and rearmost ones. `roof`: the highest pixel of the roof.
- `surfaces`: smooth sheets through named points. `axis` is `x` for flank and glass, `s` for nose and tail, `z` for hood and deck. `extra` adds `[s, x, z]` guesses in rim radii where nothing is marked.
- `traces`: each lamp, seam, window, grille and crease, once, as pixels on one view and one surface. Use the names of `car.json`. Add `closed`, and `corners` with the indices that stay sharp.
- `steered` (optional): wheels turned in a render, as `[view, wheel]` such as `["rear", "front"]`. Only the middle of their rim counts, not its width.
- `hold` (optional): `{"wheelbase": n}` fixes the wheelbase, in rim radii, when the renders leave it loose.
- `tie`: for a line that crosses the centre, a point it passes by that is marked on both sides.

Then run it. It takes under ten seconds:

```bash
uv run scripts/measure.py "<design folder>"
```

- `ERROR`: the solutions disagree or a line does not fit. Fix the marks, never continue with it.
- `NOTE point`: look at that mark again. Leave it only when the feature is really soft, such as a mirror edge.
- `ARCH`: how much a centre line rises. A wrong depth at the centre pinches hood, grille and spoiler lines into a point. Draw the line level unless the level error is clearly the worse one, and compare the shape with the render. The camera sees this poorly, so what Fran sees in the render wins.
- `NOTE trace ... without a tie`: draw it level at the centre, or as one even arch.

Open `trace_check.png`. Magenta lines were traced on the other render and yellow ones on the far side of the same render, so they test the result. Every line must sit on its feature. Do not show Fran any drawing until they do. Two images made by a generator never agree fully. When a feature cannot fit both, the render that shows it from closer rules, and Fran hears about it.

`measured.json` holds `dims`, and for every trace the points and ready `paths` for the side, front or rear, and top views. Extents and lines seen edge-on in both renders, such as the top of the windscreen and the roof in plan, are the weakest. Say so to Fran.

## 3. Draw

Copy `assets/<type>.json` to `design/car.json`. For a new type start from the closest one and set `body` to the new name. Then replace its sizes and curves with those of `measured.json`, and use its points as guides for the outline. Keep the names, because the modeller looks them up. Add names for features it lacks. If the car really lacks a required one, list it in `absent` with the reason.

Wheel shapes use fixed names: `rim`, `rim_in`, `barrel`, and names starting with `spoke`, `hub`, `cap` or `bolt`. The modeller leaves out other names on the rim, and without `rim_in` it cuts the wheel at radius 64.

Units are 4 mm. Side: x runs aft from the nose, y runs down from the roof top. Front and rear: x is measured from the centre, same y. Top: x runs aft, y from the centre. Use absolute `M L H V C Q T Z`. `sym` draws the mirrored copy.

Each view rules different things:

| View | Rules |
| --- | --- |
| Side | Length, height, axles, roofline, windows, doors |
| Top | Width and corner curvature |
| Front and rear | Lamps, grille, hatch |
| Renders | Volume and character |

Draw the side first. If there is a square-on drawing or photo, you can also trace it: add `guides` with an image and the pixels of the datum ends, then look at `views/side_overlay.png`:

```json
"guides": {"side": {"image": "sketch.png", "origin": [120, 900], "end": [1890, 900]}}
```

For side and top, `origin` is the nose and `end` the tail, on the ground line for side and the centreline for top. For front and rear they are the ground and the roof top, on the centreline. Guides must be square-on views. Three-quarter renders go through step 2 instead.

`volume` holds three flank sections, at the front axle, B-pillar and rear axle, as `[height, half width]` in mm. Read them from the measured points. They are estimates and the modeller treats them as such. Add short notes on how the main surfaces turn.

## 4. Paint the light

Paint is neutral grey so the game can tint it. Grey 150 is the plain car colour, brighter is lit and darker is shaded. Each view has:

- `tone`: vertical gradient, light on top and dark at the sill.
- `light`: soft shapes. `v` from -1 to 1 darkens or lightens, `blur` is in drawing units, and `width` turns the path into a stroke.
- `shapes`: glass, lamps, grilles and trim, painted over the light.
- `keep_hue`, at the top level of `car.json`: set it to `true` if coloured trim turns grey in the textures.
- `true_color`: the same as `keep_hue`, under the name used by the Superturismo 158.
- `under`: `true` on a shape draws it below the painted light, for a panel of another material that takes the same shading. The material `weave` is carbon twill.
- `kits`: drawings of a version, `kits.<kit>.<view>` with `drop`, `shapes` and `lines`. `wrally-car-model` explains how they are used.
- `lines`: relief lines. `draw: false` keeps a line as a measurement only, `width` scales one, and `color` makes a flat trim line instead. `kind` is one of:
  - `seam` (default): paint darkens towards a near black gap, then a lit lip. Panel gaps, handles, fuel cap.
  - `crease`: lit above, shadow below. Shoulder, sill, arch lips.
  - `ledge`: shadow above, lit below. Bumper steps and scoops.

Only draw where a line goes. The modelling step shades it by real distance on the finished car, so never paint its shadow by hand. A line that turns a corner is drawn in both views and both must reach the `JOIN` at the same height. Loose ends fade out.

Every car needs this detail, because the smooth body has none of its own:

- The fuel cap is on **one** side only: draw it in the side view and set `fuel_side` (`right` or `left`). A reference that shows a side without a cap tells you it is on the other one.
- Every panel seam: hood, doors, tailgate, bumpers and fuel cap. The modelling step finds the gaps between parts by itself, so those need no line here.
- Style lines: shoulder, sill, wheel arch lips and bumper ledges.
- Diffuser with frame and fins. Grilles with frame, mesh and bar.
- Tail lamps with cells, a dark gap and a reversing light. Headlights with their running light.
- Door handles with a shadow under them.

Take each highlight from the renders. Every crease needs a light side and a dark side. Keep to the 5 to 10 strokes that define the car.

## 5. Build and review

```bash
python3 scripts/build.py "<design folder>"
```

`python3 scripts/build_svg.py "<design folder>"` does the same and also writes the views as tinted, editable SVG. It needs Google Chrome. Use it when Fran is going to look at the views.

It takes a few seconds and prints:

- `ERROR`: missing name, empty decision, wrong overall size or uneven pillar. Fix it.
- `NOTE`: two views disagree, and which one rules. Fix it only when it is quick or looks wrong.

Open `review.png` and compare it with the renders at the top. Check that no line that crosses the centre comes to a point, that lamps sit as far from the edge as in the renders, and that overhangs match. Then check that the car is recognisable from its textures alone, the lamps match, no pillar changes thickness and the wheel openings are clean. Three correction rounds at most, then show it to Fran with what is still weak.

## Delivery

| File | Use |
| --- | --- |
| `reference.png`, `render_front.png`, `render_rear.png` | The approved renders, unchanged |
| `car.json` | Dimensions, decisions, volume, curves, materials |
| `trace.json` | Marks on the renders, to measure again |
| `lines.json` | The same curves in mm, by name. Mirrored features appear once |
| `views/*.png` | Complete drawings with wheels and mirrors |
| `textures/side.png` | Flank without wheels or mirrors, openings cut with alpha |
| `textures/front.png`, `rear.png`, `top.png` | The other faces |
| `textures/*_mask.png` | White where the car colour applies |
| `textures/` lamps and wheel | Cut-out details at the same pixel size |
| `review.png` | Everything on one sheet |

`density` sets the pixels per metre of each view: 192 for front and rear, 128 for side and top. Front, rear and top textures hold half the car and the model mirrors them, so never write text in them. Paint runs past the silhouette on purpose, so edges do not show gaps.

Work in a candidate folder outside the repository. Follow `cars/AGENTS.md` before replacing an active design.
