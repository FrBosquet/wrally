---
name: wrally-car-renders
description: Turn car sketches, photos or concept images into the matching pair of WRALLY studio renders, front and rear three-quarter, ready for Fran's approval. Use for the first images of a new car or to change how an existing one looks. Does not make drawings, measurements, textures or the 3D model.
---

# WRALLY car renders

Speak to Fran in Spanish. Write files and prompts in English.

This is the first of three skills. `wrally-car-assets` measures the approved pair and draws the car from it, then `wrally-car-model` builds it. Any mistake in these images reaches the finished car, and changes are cheapest here.

## 1. Check the inputs

- Fran's sketches, photos or concept images, readable and all open in front of you. New concepts are in `concepts/<make>/<YYYY> <Model>/`. If they contradict each other, ask Fran which one rules.
- An image generator that accepts reference images (`$imagegen` in Codex). Without one, do steps 2 and 3, then give Fran the finished prompts and the list of images to attach, and stop. Continue at step 4 when Fran brings the results.

Always generate a new pair, even when Fran supplies photos or photorealistic renders at the right angles. Those are design inputs. Never save them as `design/reference.png` or ask Fran to approve them in place of the new pair. Only Fran can make an exception for a car.

## 2. Describe the car

List what must survive, taken from Fran's inputs and nothing else:

- Proportions: overhangs against the wheelbase, roof height, how far the cabin sits back, wheel size against body height.
- Lamps: outline, how far they sit from the body edge, and the shape of the running light. Say what shape it is and what it is not, for example "half-moon, not teardrop".
- Flank: every crease, vent and light catcher, with where it starts and ends.
- Grille, bumpers, diffuser, exhausts, glass outline, wheels and colour.

Do not add, remove or improve parts. Ask Fran about anything the inputs leave open that shows in the pair, such as a rear nobody has drawn.

## 3. Write the prompts

Attach [Rubens Crusader (2010)](<../../../cars/rubens/2010 Crusader/design/reference.png>) and [Andretti Scola (2022)](<../../../cars/andretti/2022 Scola/design/reference.png>) as style and framing references only, and Fran's images as the design. Say in the prompt which is which, so the generator does not borrow parts from the reference cars.

Fill this in, once per view:

```text
[Front | Rear] three-quarter studio illustration of one car. Images 1 and 2 set the style and framing only.
The remaining images set the design: keep its proportions, silhouette, colour, wheels, lamps and body lines exactly.
Design: <the list from step 2>.
Style: realistic proportions, crisp silhouette, fine panel gaps, smooth tonal gradients. Glossy paint shaped by
broad, clean bands of light along the bonnet, shoulders and arches. No environmental reflections, photographic grain
or heavy outlines. Dark tinted glass with soft reflections and a subdued interior. Sharp lamps, grille mesh, rims and tyre edges.
Setting: seamless pale pink background, soft studio light, compact soft-edged contact shadow. No scenery, text, plates, badges or logos.
Framing: nose pointing left, camera slightly above the bonnet, moderate focal length. Whole car visible with a small margin.
Wheels straight. Both wheels of the near side fully visible. [Front: both headlights and both mirrors visible.
| Rear: both tail lamps and the near mirror visible.]
```

Each view must be at least 1300 pixels wide. The wheels, lamps and mirrors named under framing are what the next skill measures from, so they are not optional.

Generate the front first. Give it to the generator as an extra design image for the rear, so both show the same car.

## 4. Check the pair

Look at each image enlarged, next to Fran's inputs and the two style references:

- Design: go through the list from step 2 item by item. Compare overhangs and lamp positions as fractions of the wheelbase and body width, not by impression.
- Same car: wheels, colour, glass, flank lines, mirrors and door handles agree between the two views. Near-side features are at the same place along the body.
- Symmetry: the two lamps of a view are mirror images, and lines that cross the centre do not come to a point unless the inputs show it.
- Framing: every item of the framing line is met, with the same camera height, scale and ground line in both.
- Clean: no text, logos, plates, warped wheels or extra parts.

Regenerate or edit only the view that fails, naming the fault in the prompt. After three rounds, show Fran the best pair and say what is still wrong.

## 5. Approval and delivery

Work outside the repository until Fran approves. Show Fran the joined pair with a short list of what differs from the inputs. When Fran approves, save these in `cars/<make>/<YYYY> <Model>/design/`:

| File | Use |
| --- | --- |
| `render_front.png`, `render_rear.png` | The two views at full size, for measuring |
| `reference.png` | Both side by side, front on the left |
| `sketch.png` | Fran's main input image, with more contrast if it is faint |

```bash
magick render_front.png render_rear.png +append reference.png
```

Follow `cars/AGENTS.md` when the car already has a design. New renders make its drawings and model out of date, so tell Fran before replacing anything. Then continue with `wrally-car-assets`.
