# How the Predator was measured

The two concept images (`../render_front_ns.png`, `../render_rear_ns.png`) were measured directly. The pink studio views are for presentation only.

- `cam.py` solves both cameras from the rims and the points in `../trace.json`, with a free radius for the front rims. The width is loose: 2.00 to 2.30 m fit almost equally well. Fran fixed 2.00 m.
- `tri.py`, `tri2.py` find curves seen twice, in both images or on both sides of one. `even.py` fits curves that cross the centre, `surf.py` a surface through them.
- `curves.py` holds the car as measured 3D curves in millimetres: s aft from the nose, half width, height. `check_curves.py` draws them on the images. That is `../crosscheck.png`.
- `gen_car.py` writes `../car.json` from the curves. `final.py` applies the shortening to the curves and writes them in metres to `curves.json`. `form.py` writes `../../specs/form.json` from that file.

The scripts were run in a temporary folder and still name its paths. Change `W` in `cam.py`, and the paths in `form.py`, before running them again.

## Where the car leaves the images, on purpose

| What | Images | Car | Why |
| --- | --- | --- | --- |
| Length, wheelbase | 4600, 2780 mm | 4300, 2480 mm | The violet haunch leans forward in the images and stretched the car behind the door (Fran) |
| Base of the side windows | 631 to 742 mm from the centre | 688 to 708 mm | Nearly parallel to the axis (Fran) |
| Dark deck | Narrows in the middle | Straight sides | Fran |
| Roof | Black lip at the rear | Violet arch crosses it | Fran |
| Hip over the rear wheel | 940 mm high | 977 mm | More muscular (Fran) |
| Wing | Fixed to the haunches | Separate, rises 100 mm and tilts 10 degrees | Fran |
| Louvres on the haunches | None | Six a side | Added by us |
| Tracks | 1705, 1640 mm | 1626, 1610 mm | The wings cover the tyres |

`crosscheck.png` shows the measured curves, so behind the door it does not match the car. The drawn views show the car before the hip, the deck and the wing changed. Those live only in `form.json`, and the model rules.
