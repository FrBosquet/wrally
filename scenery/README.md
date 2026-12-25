# Editing Valley in Blender

Open [Valle.blend](Valle.blend) in Blender 5.3. The scene uses metres and north is +Y. Top view (numpad 7) is the easiest place to work. Everything editable lives in four collections, whose names the exporter relies on: **Carreteras** (roads), **Edificios** (buildings), **Aparcamientos** (yards) and **Bosques** (woodland).

## Roads

Each object in **Carreteras** is one road between two junctions. Its name is the road's ID in the game. The ribbon shows the real width and follows the terrain. It is only a preview: the game builds its own mesh and takes the height from the terrain, so the height of the curve does not matter.

- **Reshape.** Select a road and press **Tab**. Move points and handles with **G, Shift Z**. To add a point, select two neighbours and use **Segments › Subdivide**.
- **Width and surface.** Set **Ancho** (3 to 16 m) and **Asfalto** in the **Carretera** modifier. Without **Asfalto** the road is gravel.
- **Add.** Duplicate a road with **Shift D**, rename it and move its points. Duplicating keeps the modifier that the exporter needs.
- **Remove.** Delete the object.

Road ends within 3 m of each other become a junction. There is nothing else to create. To move a junction, select all its roads, press **Tab**, box select the ends that meet and move them together. To join a road to the middle of another, split the second one there: duplicate it, then delete the points on opposite sides of the split in each copy.

The export stops, names the road and keeps the previous files when:

- a road is shorter than 40 m, leaves the valley or bends too tightly for its width
- two roads overlap away from a shared junction, or meet there at too narrow an angle
- a road stops just short of another one, or has no connection to the rest
- a building is too close to a road
- a yard touches no road, lies under its building or is missing where the game needs one

**La Cantera** drives `alameda`, `puerto`, `ladera` and `mina` in their drawn direction. Keep those names, their direction, the junctions between them and at least 120 m of each. The car spawns at the start of `alameda`. All other roads are free to change.

## Buildings

Select an object in **Edificios**. Use **G, Shift Z** to move it horizontally, **R, Z** to turn it and **Shift D** to duplicate it. Copies made with **Alt D** share the mesh. Press **Tab** to model. The exporter reads the triangulated faces, the modifiers and each material's viewport display colour. It ignores textures and shader nodes.

Each building must be a single mesh with its origin at ground level and some foundation below. The game places the origin at terrain height and derives a rectangular collider from the extents of the mesh, eaves included. Use a positive scale and rotate only around Z. Keep the names of the buildings with something to do: **Posada**, and **Asistencia** for the service tent where La Cantera is offered.

## Yards

A car stops in front of a building to act there. Each rectangle in **Aparcamientos** is a gravel yard named `Aparcamiento` and the name of its building, as in **Aparcamiento Posada**. Move it with **G, Shift Z**, turn it with **R, Z** and resize it with **S, X** and **S, Y**. It must overlap the edge of a road and stop short of the building. The game rounds the corners, clears the trees and keeps the road on top. A yard at least 10 m deep gets low logs that mark the bays on the side of the building. A shallower one is a lay-by without them. A yard also makes its building light up under the mouse.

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

If Vite is already running, exporting is enough. Open the Vite address with `?world=valley`. On macOS the script looks for Blender in Applications. Set the `BLENDER` environment variable to use another executable. Run `npm test` after changing roads: it drives every road and checks that the meshes have no gaps. Commit the Blender file together with the generated [valley-roads.json](../src/valley-roads.json) and [valley-scenery.json](../src/valley-scenery.json). Do not edit either JSON by hand, because the next export overwrites it.

**Referencia · Valle** is a locked copy of the terrain. Terrain height is still defined in [valley-land.ts](../src/valley-land.ts), so changing the reference in Blender does not affect the game.
