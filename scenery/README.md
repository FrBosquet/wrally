# Editing Valley in Blender

Open [Valle.blend](Valle.blend) in Blender 5.3. The scene uses metres and north is +Y. Top view (numpad 7) is the easiest place to work. Everything editable lives in six collections, whose names the exporter relies on: **Relieve** (the ground), **Carreteras** (roads), **Edificios** (buildings), **Aparcamientos** (yards), **Agua** (lakes and the sea, with the rivers in **Ríos** inside it) and **Bosques** (woodland).

## Relief

The mesh **Relieve** is the ground of the game: hills, valleys, cliffs and river beds, up to the edge of the map. Click on it and press **Ctrl Tab** to enter **Sculpt Mode**.

- **Raise and lower.** Use the **Draw** brush, and hold **Ctrl** to dig. **F** changes its size and **Shift F** its strength. The size is in metres and does not depend on the zoom.
- **Smooth.** Hold **Shift** with any brush.
- **Level.** The **Flatten/Contrast** and **Plateau** brushes make terraces and plateaus.
- **Finish.** Press **Ctrl Tab** again to go back to **Object Mode**.

The brushes only move the ground up and down, because **Lock X** and **Lock Y** are on in the **Symmetry** options. Keep them on. Roads, buildings, yards and woods follow the new ground in the game. In Blender the yards stay at their old height, and so does a building without the **Sobre el terreno** constraint. While sculpting, the cuttings are hidden and the whole ground shows.

The mesh has a vertex every 3 m, the same as the game. The game rounds off anything as narrow as that, so a stream needs a bed at least 10 m wide to keep its shape. Do not remesh it, turn on **Dyntopo** or add vertices: the export still works, but the roads respond slowly in Blender.

A road without its own height climbs whatever the ground climbs, up to 35 %. If the export rejects it, smooth the ground there, move the road or give it its own height. A road with its own height stays where it was when the ground changes, so check its cuttings and embankments. Cars cannot rush up a hillside steeper than about 30°.

### Painting the ground

Press **N** to open the sidebar and choose the **Suelo** tab. Each button selects **Relieve**, enters **Sculpt Mode** and picks a brush that paints one kind of ground. **F** changes its size in metres. **Terminar** goes back to **Object Mode**, which shows the same colours. Paint with the brush at full strength.

| Ground | In the game | Plants | Driving |
| --- | --- | --- | --- |
| **Automático** | Grass, and the sand and rock of the [coast](#water). It is the ground before painting, so use it to erase. | As now | As now |
| **Hierba** | Grass, also where the coast would have sand or rock. | Grass, pines and boulders | As on any meadow |
| **Arena** | The sand of the beach. | None | It slows the car down and has little grip |
| **Roca** | Bare rock, in layers on a slope and as a cracked slab where it is level. | None | More grip than grass |
| **Tierra** | Bare earth. | Pines and boulders | Like a gravel road |
| **Pedregal** | Loose stones. | Pines and boulders | A little less grip than grass, and it slows the car down |

The paint also covers the beds and banks of the rivers and the slopes beside a road, where **Automático** and **Hierba** leave the earth as it is. It never covers a road or a yard. Near the water every ground looks wet. Woods still decide where the pines are: **Arena** and **Roca** clear them.

The paint has a value every 3 m, like the relief, and the game breaks up the edges in ragged patches. Strokes narrower than about 6 m may get lost. The colours are in the attribute **Suelo** of the mesh. The export takes the nearest colour of the panel, so any other brush works too. The panel is a script inside `Valle.blend`, like the road commands below. Its source is [ground_tools.py](../scripts/blender/ground_tools.py).

## Roads

Each object in **Carreteras** is one road between two junctions. Its name is the road's ID in the game. The ribbon shows the real width and height. It is only a preview: the game builds its own mesh. Unless **Altura propia** is on, the road follows the terrain and the height of the curve does not matter.

- **Reshape.** Select a road and press **Tab**. Move points and handles with **G, Shift Z**. To add a point, select two neighbours and use **Segments › Subdivide**.
- **Width and surface.** Set **Ancho** (3 to 16 m) and **Asfalto** in the **Carretera** modifier. Without **Asfalto** the default is dirt. In the curve object’s **Custom Properties**, set the string property `finish` to `asphalt`, `dirt`, `gravel`, `cobblestone` or `concrete` to choose the in-game surface. Set `shoulder` to `dirt`, `gravel` or `cobblestone` on paved roads. Set `pattern` to `staggered` (the default) or `square` for the cobblestone surface and shoulder. The exporter carries forward the existing custom finishes and shoulders when the curve leaves them unspecified.
- **Height.** See [Cuttings and embankments](#cuttings-and-embankments).
- **Bridges.** See [Bridges](#bridges).
- **Tunnels.** See [Tunnels](#tunnels).
- **Add.** Duplicate a road with **Shift D**, rename it and move its points. Duplicating keeps the modifier that the exporter needs.
- **Remove.** Delete the object.

Road ends within 3 m of each other become a junction. There is nothing else to create. To move a junction, select all its roads, press **Tab**, box select the ends that meet and move them together. To join a road to the middle of another, split the second one there: duplicate it, then delete the points on opposite sides of the split in each copy.

The export stops, names the road and keeps the previous files when:

- a road is shorter than 40 m, leaves the valley or bends too tightly for its width
- two roads overlap away from a shared junction without a bridge or a tunnel, or meet there at too narrow an angle
- a road stops just short of another one, or has no connection to the rest
- a building is too close to a road
- an end of a road with its own height is off the terrain, or a raised or lowered point is within 30 m of it
- a road is more than 15 m from the terrain, or 40 m on a bridge, outside a tunnel, or its ramps climb more than 25 %
- a bridge has less than about 3 m of air below it, is within 20 m of an end of its road or 16 m of another bridge, or measures less than 16 m
- a road passes under a bridge with less than 4 m of headroom, or leaves no room for its piers
- a tunnel has less than 30 cm of earth over its vault, bends too tightly, runs below a river, is within 20 m of an end of its road or 16 m of a bridge or another tunnel, or measures less than 25 m
- the relief under a road climbs more than 35 %, or the relief has a hole
- the slopes of a road reach another road, a building or a yard, or do not fit between two of its own bends
- a yard touches no road, lies under its building or is missing where the game needs one

**La Cantera** drives `alameda`, `puerto`, `ladera` and `mina` in their drawn direction. Keep those names, their direction, the junctions between them and at least 120 m of each. The car spawns at the start of `alameda`. All other roads are free to change.

### Cuttings and embankments

Tick **Altura propia** in the **Carretera** modifier to give a road its own height. Then press **Tab**, select a point and move it with **G, Z**. The road passes through that height, and the handles shape the ramp on both sides. A point less than a metre from the terrain stays on it. Leave both ends there.

The slopes appear by themselves:

- **Below the terrain** the road runs in a cutting. The earth above it is gone, for the eye and for the car, and a bank rises at 45° on each side until it meets the terrain.
- **Above the terrain** it runs on an embankment, which drops 1 m for every 1.5 m.

The preview shows both in brown and hides the earth that is dug out. The edges look jagged in Blender. In the game they are rounded, and grass gives way to earth in ragged patches, so a bank less than about a metre high stays mostly green. A car can drive on the slopes, but a fast one loses its speed against the side of a cutting. Pines, rocks and grass keep off them. There is nothing to model.

To put points back on the terrain, select them, right-click and choose **Pegar al terreno**. Clearing **Altura propia** does it for the whole road. The command is a script inside `Valle.blend`, so allow its execution when Blender asks on opening the file. Its source is [road_tools.py](../scripts/blender/road_tools.py).

### Bridges

A bridge replaces part of an embankment, so the road needs **Altura propia** and points above the terrain. Press **Tab**, select the points where the bridge should start and end, right-click and choose **Poner puente**. This adds a **Puente** modifier to the road, below **Carretera**. Its settings are:

- **Posición** and **Largo**. The distance in metres from the start of the road to the middle of the bridge, and its length. Drag the values to slide or stretch it. When the road before the bridge gets longer or shorter, the bridge moves along with it.
- **Material**. **Piedra** (arches), **Hormigón**, **Hierro** or **Madera**, which has a plank floor. It changes the look, but not the grip.
- **Pretil**. **Ambos**, **Izquierdo**, **Derecho** or **Ninguno**, for a driver who follows the road from its start. A car can fall off a side without a parapet.

A road can have several bridges, each with its own modifier. Delete the modifier to remove a bridge. The exporter leaves out one that is hidden in the viewport.

The ground below a bridge is the relief itself. Cars can drive there, between the piers, and a road can cross under it without a junction. That road needs 4 m of headroom. The game works out the arches and piers from the length and the material, and moves them away from the road below. The preview shows the length, the material and the parapets, but its piers are only approximate.

### Tunnels

A tunnel replaces part of a cutting and leaves the hill whole over it. The road needs **Altura propia** and points well below the terrain: about 6 m for a road 7 m wide. Press **Tab**, select the points where the tunnel should start and end, right-click and choose **Poner túnel**. This adds a **Túnel** modifier to the road, below **Carretera**. Its settings are:

- **Posición** and **Largo**. The distance in metres from the start of the road to the middle of the tunnel, and its length. They work as in a bridge.
- **Acabado**. **Piedra** (old masonry), **Hormigón** or **Roca viva** (bare rock, with no portal wall). It changes the look, but not the grip.

A road can have several tunnels. Delete the modifier to remove one. The exporter leaves out one that is hidden in the viewport.

The hill above is the relief itself, with its pines and grass, and cars can drive there. Another road can cross it without a junction. At each mouth the ground steps up behind a wall, which the game trims to fit the hill. Buildings, lakes and rivers do not fit over a tunnel. There are no lamps inside: cars turn on their headlights. The preview shows the vault, the walls and the finish, but the walls are only approximate.

## Buildings

Select an object in **Edificios**. Use **G, Shift Z** to move it horizontally, **R, Z** to turn it and **Shift D** to duplicate it. Copies made with **Alt D** share the mesh. Press **Tab** to model. The exporter reads the triangulated faces, the modifiers and each material's viewport display colour. Buildings with a MasiaUV layer also export per-corner UVs for the [Masía atlas](architecture/README.md). Other textures and shader nodes are ignored.

Each building must be a single mesh with its origin at ground level and some foundation below. The game places the origin at terrain height and derives a rectangular collider from the extents of the mesh, eaves included. Use a positive scale and rotate only around Z. Keep the names of the buildings with something to do: **Posada**, and **Asistencia** for the service tent where La Cantera is offered.

## Yards

A car stops in front of a building to act there. Each rectangle in **Aparcamientos** is a gravel yard named `Aparcamiento` and the name of its building, as in **Aparcamiento Posada**. Move it with **G, Shift Z**, turn it with **R, Z** and resize it with **S, X** and **S, Y**. It must overlap the edge of a road and stop short of the building. The game rounds the corners, clears the trees and keeps the road on top. A yard at least 10 m deep gets low logs that mark the bays on the side of the building. A shallower one is a lay-by without them. A yard also makes its building light up under the mouse.

## Water

A lake is a flat rectangle in the **Agua** collection. Its height is the level of the water, and it floods the ground that lies lower inside the rectangle. The shore is where both surfaces cross, so what you see in Blender is what the game draws.

To make one, sculpt a hollow in **Relieve** or find a natural one. Duplicate **Lago Senda** with **Shift D**, name the copy and raise or lower it with **G, Z** until the water has the shape you want. Move it with **G, Shift Z**, turn it with **R, Z** and resize it with **S, X** and **S, Y**. The rectangle has to be larger than the water on every side, because the shore must close inside it. Deleting the rectangle removes the lake.

The sea is **Mar**, another rectangle in **Agua**. A rectangle that goes past the edge of the map is a sea, and has to go on for at least 350 m, so that the haze hides its end. Only its side inside the map has to close on dry ground, or where a river comes in. Raise or lower it to change the tide.

- **Coast:** sculpt it in **Relieve**. Up to 2.6 m above the water and 70 m from the rectangle the game covers the ground with sand, and slopes over 55 % with bare rock. Nothing grows on either. [Paint](#painting-the-ground) another ground over them to change that.
- **Waves** break wherever the shore is. On a gentle slope they carry a floating car back to the beach. Under a cliff nothing does, and the car goes back to the road after two seconds.

A river is a Bézier curve in the **Ríos** collection, inside **Agua**. It runs from the first point of the curve to the last, and the height of the curve is the level of the water. The bed and the banks are dug out of the relief without touching its mesh, and Blender shows both.

- **Move a point** with **G**, and with **G, Z** to change the level. The water can only go down along the curve, by 30 % at most. The steeper it falls, the faster and whiter it runs.
- **Pools:** select a point and press **Alt S** to change its radius. The width follows the radius and the depth its cube. A radius of 1.5 is wide and deep enough for a car to float.
- **Ancho** and **Fondo** in the **Río** modifier are the width and the depth where the radius is 1. Cars wade through up to half a metre.
- **Roads:** a river goes under a bridge, which needs half a metre of air over the water. Any road that meets it without one goes through a ford, 30 cm deep with gentle ramps. Blender still draws that road at its old height. Cross head on, because a river cannot run along a road.
- **Lakes:** a river that passes through the rectangle of a lake takes its level there. Bring it in at that height or above. Where it goes in or out, the shore of the lake may stay open.

To make another, duplicate **Río Senda** with **Shift D**. Deleting the curve fills in its bed.

A car can drive through half a metre of water, which slows it down and throws a jet to each side. Any deeper and it floats for two seconds, then returns to the road. The game rolls small waves onto the shore, turns it into wet earth and clears the trees, boulders and grass from it.

The export stops and names the lake if it stays dry, reaches the edge of its rectangle or leaves the valley. It also stops if the water reaches a road, a building or a yard. A bridge may cross it.

## Woodland

Each circular empty in **Bosques** marks a pine wood. Move it horizontally, use **S** to change its radius or **Shift D** to create another. The radius is the display size times the uniform scale, between 1 and 400 m. Woods may overlap. The pines appear in the game when their tile loads. The first five metres beside roads and the space around buildings stay clear. Changing a road also reshuffles the scattered pines and boulders in the tiles it crosses.

## Inside the buildings

Each building that can be entered has a scene in [interiors](interiors), in metres. In [posada.blend](interiors/posada.blend), Numpad 0 shows the room from the game's isometric angle. The two walls facing the camera are left out.

- **Model.** Move, edit or add any mesh. Give every mesh a material. The game reads only its base colour and emission, and lights the room itself.
- **Spots.** An empty marks where each label appears. Its name must match a spot in the building's file in [src/rooms](../src/rooms).
- **Export.** Save the files, run `npm run export:interiors` and reload the game. One command exports every building. Add names to export only some, as in `npm run export:interiors posada`. A room with an error keeps its previous model and does not stop the others. Commit the models in [public/models/interiors](../public/models/interiors) with the Blender files.

To open another building to the player:

1. Copy `posada.blend` to `interiors/<id>.blend` and model the room.
2. Copy [posada.ts](../src/rooms/posada.ts) to `src/rooms/<id>.ts`. Set the same `id`, the name of its object in **Edificios** and its spots and conversations.
3. Add it to the list in [src/rooms/index.ts](../src/rooms/index.ts).
4. Draw its yard in **Aparcamientos** and run `npm run export:valley`.
5. Run `npm run export:interiors` and `npm test`. The tests check the model, the spots and the conversations of every building.

## Trying it out

Save the file and run these commands from the repository root.

```sh
npm run export:valley
npm run dev
```

If Vite is already running, exporting is enough. Open the Vite address with `?world=valley`. On macOS the script looks for Blender in Applications. Set the `BLENDER` environment variable to use another executable. Run `npm test` after changing roads: it drives every road and checks that the meshes have no gaps. Commit the Blender file together with the generated [valley-relief.json](../src/valley-relief.json), [valley-soils.json](../src/valley-soils.json), [valley-roads.json](../src/valley-roads.json) and [valley-scenery.json](../src/valley-scenery.json). Do not edit them by hand, because the next export overwrites them.

**Relieve** also holds a hidden second object, **Relieve base**. It shares its mesh with the visible one, without the cuttings, and the roads and buildings use it to find the ground. Do not delete it.
