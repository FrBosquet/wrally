---
name: wrally-car-assets
description: Turn a WRALLY car sketch, photo or approved render into everything the modelling step needs. Delivers two renders, four orthographic drawings, named measurements, recorded decisions and pixel textures with painted light. Use for a new car or to change the design of one. Does not make the 3D model.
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

- The sketch or photo as an image you can open. Save it as `design/sketch.png`, with more contrast if it is faint.
- An image generator, or renders Fran has already approved.

If either is missing, stop and ask Fran for it. Do not search the disk for long, reuse older material or start on later steps meanwhile.

### Body type

Name the body type from the sketch and look for its template in both skills: `assets/<type>.json` here and in `wrally-car-model`. Only `hatch5`, a five-door hatchback, exists so far. If either template is missing, stop before the renders and tell Fran:

- Which parts of the shape the tools cannot build yet. For a mid-engined car: the deck between the rear glass and the tail, the engine behind the seats and a cabin without rear seats.
- That the first car of a type needs new code in `wrally-car-model`, and that later ones reuse its template.

Continue only after Fran agrees. Never force another body type into the hatchback form. When Fran accepts the finished car, save its template in both skills, without its name, decisions and notes.

## 1. Ask once

Look at the sketch first. Then ask everything in one message and record the answers in `decisions`:

1. Does it have wheel flares? On which axles?
2. Are the headlights modelled or painted? And the tail lamps?
3. Which features deserve geometry? Suggest the ones you see, such as a wing, scoop or splitter.
4. Real length, width, height and wheelbase, or a real car of the same size.

Always ask questions 1 and 2, with these options, even when older notes or a previous attempt hold an answer. Show that answer as the suggestion. For headlights and tail lamps offer:

- Modelled hollow: a real recess with the projector inside and a flush clear cover. Nothing stands proud of the body.
- Painted: everything in the texture on the smooth body.

Save each one as `{"value": ..., "source": "Fran", "asked": "<date>"}`. `build.py` refuses an empty decision or one without that date.

## 2. Renders

Make one front three-quarter and one rear three-quarter render with the image generator, using the sketch as input. In Codex this is `$imagegen`. Without an image generator, ask Fran for the renders and say why.

Ask for: the same car in both, plain light background, soft studio light, no text, no logos, wheels straight, full car in frame. The sketch decides proportions, lamps and lines. Join them side by side as `design/reference.png`.

Show them to Fran and wait for approval. Everything after this copies them, so changes are cheapest here.

## 3. Draw

Copy `assets/<type>.json` to `design/car.json`. For a new type start from the closest one and set `body` to the new name. Then move its curves to the new car. Keep the names, because the modeller looks them up. Add names for features it lacks. If the car really lacks a required one, list it in `absent` with the reason.

Units are 4 mm. Side: x runs aft from the nose, y runs down from the roof top. Front and rear: x is measured from the centre, same y. Top: x runs aft, y from the centre. Use absolute `M L H V C Q T Z`. `sym` draws the mirrored copy.

Each view rules different things:

| View | Rules |
| --- | --- |
| Side | Length, height, axles, roofline, windows, doors |
| Top | Width and corner curvature |
| Front and rear | Lamps, grille, hatch |
| Renders | Volume and character |

Draw the side first. To trace, add `guides` with an image and the pixels of the datum ends, then look at `views/side_overlay.png`:

```json
"guides": {"side": {"image": "sketch.png", "origin": [120, 900], "end": [1890, 900]}}
```

For side and top, `origin` is the nose and `end` the tail, on the ground line for side and the centreline for top. For front and rear they are the ground and the roof top, on the centreline. Guides must be square-on views. Never trace a three-quarter render.

`volume` holds three flank sections, at the front axle, B-pillar and rear axle, as `[height, half width]` in mm. Read them from the renders. They are estimates and the modeller treats them as such. Add short notes on how the main surfaces turn.

## 4. Paint the light

Paint is neutral grey so the game can tint it. Grey 150 is the plain car colour, brighter is lit and darker is shaded. Each view has:

- `tone`: vertical gradient, light on top and dark at the sill.
- `light`: soft shapes. `v` from -1 to 1 darkens or lightens, `blur` is in drawing units, and `width` turns the path into a stroke.
- `shapes`: glass, lamps, grilles and trim, painted over the light.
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

It takes a few seconds and prints:

- `ERROR`: missing name, empty decision, wrong overall size or uneven pillar. Fix it.
- `NOTE`: two views disagree, and which one rules. Fix it only when it is quick or looks wrong.

Open `review.png` and compare it with the renders at the top. Check that the car is recognisable from its textures alone, the lamps match, no pillar changes thickness and the wheel openings are clean. Three correction rounds at most, then show it to Fran with what is still weak.

## Delivery

| File | Use |
| --- | --- |
| `reference.png` | The two renders |
| `car.json` | Dimensions, decisions, volume, curves, materials |
| `lines.json` | The same curves in mm, by name. Mirrored features appear once |
| `views/*.png` | Complete drawings with wheels and mirrors |
| `textures/side.png` | Flank without wheels or mirrors, openings cut with alpha |
| `textures/front.png`, `rear.png`, `top.png` | The other faces |
| `textures/*_mask.png` | White where the car colour applies |
| `textures/` lamps and wheel | Cut-out details at the same pixel size |
| `review.png` | Everything on one sheet |

`density` sets the pixels per metre of each view: 192 for front and rear, 128 for side and top. Front, rear and top textures hold half the car and the model mirrors them, so never write text in them. Paint runs past the silhouette on purpose, so edges do not show gaps.

Work in a candidate folder outside the repository. Follow `cars/AGENTS.md` before replacing an active design.
