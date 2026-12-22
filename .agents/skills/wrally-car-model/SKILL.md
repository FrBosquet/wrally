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
- A modelled lamp is hollow, with everything inside its flush cover. A painted one adds no geometry.
- Pillars keep one thickness. `wrally-car-assets` checks it.

## 0. Check the inputs

You need `design/car.json` and `design/textures` from `wrally-car-assets`, approved by Fran, and Blender. If something is missing, stop and ask.

Work in a candidate folder outside the repository with `design/`, `specs/` and `models/`.

## 1. Shape

```bash
python3 scripts/make.py "<car folder>" --grey
```

The first run copies `assets/hatch5.json` to `specs/form.json`. Adjust its tables to the new car, using `design/lines.json` for the numbers:

| Table | Controls |
| --- | --- |
| `edge_z` | Height of the body edge under the windows, along the car |
| `nose_s`, `tail_s` | Front and rear profile, from the bottom (0) to the edge (1) |
| `sections` | Half width by height at the front axle, middle and rear axle |
| `base_inset`, `base_lift` | Distance from the body edge to the foot of the glasshouse, which always follows that edge |
| `corner_front`, `corner_rear` | Roundness of the corners in plan. Higher `n` is squarer |
| `cowl`, `header`, `rail`, `roof_z`, `rear_header`, `backlight` | Glasshouse |
| `roof_line` (optional) | Roof gap from the windscreen corner to the tailgate corner. The number is how far it bows towards the centre, in metres |
| `cuts` | Outlines of doors, bumpers and hatch, in drawing units |

Use few rows per table. Look at `models/preview.png` in grey: silhouette, shoulders, corners, roof and the rear pillar meeting the haunch must read as the car in the renders with clean reflections. Fix the shape before looking at textures.

## 2. Textures and parts

```bash
python3 scripts/make.py "<car folder>"
```

This redraws the textures without the separate parts, tints them, cuts the parts, shades the seams and style lines by distance on the surface (`relief.py`), adds wheels, interior and mechanics, and checks the result. `CHECK OK` is required.

`JOIN` lines give the drawing coordinates where the side texture meets the front and rear ones, one point per height. If a painted light or trim breaks there, change its path in `car.json` so both drawings reach the join at the same height.

Compare `models/preview.png` with `design/reference.png`. The last row shows a headlight up close and the doors open. Three correction rounds at most, all changes of a round in one go.

## 3. Show it

```bash
python3 scripts/viewer.py "<car folder>" "<site folder>"
```

Serve the site folder and open the printed path. Always show Fran the model there, not only stills. Say what is still weak.

## Parts

One node per category, left and right together, except the wheels: `Body`, `Hood`, `Bumper_F`, `Bumper_R`, `Tailgate`, `Door_F` (`Door_FL`, `Door_FR`), `Door_R` (`Door_RL`, `Door_RR`), `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`, `Headlight`, `Taillight`, `Glass`, `Spoiler`, `Exhaust`, `Interior`, `Seat`, `Chassis`, `Shock`, `Engine`. Each door leaf carries its own window, inner panel and mirror, and opens on its own hinge. `Glass` holds only the fixed windows. Hinged parts and wheels have their pivot at the hinge or hub.

## Limits

Only five-door hatchbacks have a starting form. Another body type needs its own `assets/<type>.json`, and probably changes in `scripts/skin.py`. Flares, wings and splitters are not built yet. Add them in `extras` in `scripts/model.py`. Follow `cars/AGENTS.md` before replacing an active model.
