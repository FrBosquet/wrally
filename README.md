# Wrally

A keyboard-driven rally prototype on an 894 m gravel circuit. The first handoff focuses on the high chase camera, controlled slides and recovery. The in-game controls are in Spanish.

## Run locally

Use Node.js 24 and npm with a WebGL 2 desktop browser. Models, Blender scenes and images are stored in [Git LFS](https://git-lfs.com). Install it before cloning, or run `git lfs pull` afterwards.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. In **Partida rápida**, select the scenario and use **Ir al garaje** or **M** to choose a car. Drag the preview to rotate it. **Opciones** uses the same settings as the pause menu, including the selected car’s driving aids. Choose **Arrancar** to load the selected world and start the engine. From pause, **Menú principal** ends the run and reloads the selector with the current scenario.

| Scenario | URL preset | Driving |
| --- | --- | --- |
| Costa · Circuito | `?world=coast` | Timed laps, session ghost and saved records |
| Valle · Exploración libre | `?world=valley` (default) | Explore connected roads, visit the Posada or stop at the service tent to run La Cantera. B cycles the map and tile boundaries. |
| Valle · Circuito | `?world=valley&mode=lap` | Timed laps with a session ghost |

Both circuits offer gravel and asphalt. In free exploration each wheel follows the surface under it. The surface and ghost settings are hidden in that mode.

On Costa the car starts at the checkered line. The first bend turns left after the straight. Lift off the throttle before turning and tap Space while steering to swing the rear out. Release Space and straighten up to regain grip.

| Key | Action |
| --- | --- |
| W or ↑ | Accelerate |
| S or ↓ | Brake. Once stopped, release and press again to reverse. |
| A / D or ← / → | Steer |
| Space | Handbrake. Hold with throttle to rev, then release Space to launch. In automatics and sequentials it only works at a standstill. |
| Q, X / □ or L1 / LB | Manual: hold the current gear until released. The rev limiter stays active. Sequential: shift when the + or − lamp flashes. At any time, hold it to shift down or press it twice quickly to shift up. Automatic: no effect. |
| R | Return to the road at the current position |
| Enter | Restart at lap one. In Valley exploration, Enter or X / □ talks to the marshal at the service tent or enters a building, with the car stopped in its yard. |
| Esc (Start / Options on a gamepad) | Pause and open the options |
| M | Pause and go straight to the garage |
| T | Toggle gravel and asphalt without resetting the car |
| G | Enter or leave the recording mode. In it, C changes the camera and V starts or stops a clip. |
| Left mouse drag or right stick | Orbit the car. Release the stick to return to the chase camera. A view set with the mouse stays until the car goes over 50 km/h. |

Cross the line to continue into the next lap. The 42 cm shoulder blends gravel and grass under each wheel. Each tyre has independent longitudinal slip and braking. Lateral slip angles are shared per axle. Grass retains 82% of gravel grip and adds rolling resistance in proportion to the number of wheels off the road. Going more than 13 m from the centerline automatically resets the car to the road. Stone walls, the first row of inland boulders and the steel start-line posts use approximate collision shapes. The roadside marker posts can be knocked over: a struck post flies off as a light rigid box with gravity, air drag, ground bounce and friction, barely slowing the car, and returns upright once the car is more than 60 m away and the spot is out of view. Restarting puts every post back. Pine trunks within reach of the road are rigid discs: striking one shakes needles, twigs and bark loose from the tree and plays a woody knock with a rustle of branches.

## Recording mode

Press **G** on track to fill a 9:16 frame with the game alone, without the HUD. **C** cycles four cameras: low rear, side, roadside and the usual chase view. The roadside camera waits ahead of the car, follows it past and then moves on. In tunnels every shot gives way to the chase view.

**V** starts a clip and pressing it again downloads it, at 1080 × 1920. Opening a menu, leaving the mode or hiding the page also ends the clip and saves it. Browsers that can write MP4 do so. The others save WebM, which Instagram may not accept. Clips carry the sound of the car and the road, but never the music, whose rights may not cover publishing. Automatic quality stays at its current level while the mode is on, so choose **Calidad → Alta** first for the full grass and dust.

## Valley

In exploration you start on Avenue at the central crossroads. Drive north on asphalt or turn east onto Ford for gravel. The outer loop follows Pass, Hillside, Pinewood and Ravine. Summit and Mine are dead ends. The gravel road Forest leaves Summit, passes over the Pass tunnel and comes down to Ford. To the west, the asphalt road Corniche leaves Ravine, follows the cliffs and the beach, crosses the mouth of the river and ends on Pinewood. The other two roads are Meadow and Trail. These are the names in Blender and in the code. The map shows them in the language of the player, from the table in [valley-map.ts](src/valley-map.ts), so Avenue is Alameda in Spanish. The map shows asphalt in solid white and gravel in dashed amber. Press **B** for tile boundaries, again to hide both overlays and once more to restore the map. Green tiles are loaded and orange marks the car's tile. **R** returns to the nearest road sample. Restarting from the pause menu returns to the start. The outer barrier marks the map limit. Timing, ghost recording, the global surface switch and automatic recovery are off in exploration.

For **La Cantera**, pull over at the service tent on the left, just past the start line, and press **Enter** or gamepad **X / □**. The marshal explains the route, the time to beat and the prize. Choose **Aceptar el rally** and the car lines up for a three-second countdown, then the clock starts. Follow the arrows and highlighted route through Pass and Hillside to Mine. Temporary barriers close other branches. **R** returns to the last cleared gate without resetting time. **Enter** abandons the run and **Start** pauses it. The finish restores free exploration and displays the time for seven seconds. Beating 1:40 pays 500 €, every time.

To visit the **Posada**, stop in its yard, up Avenue on the right, and press **Enter** or **X / □**. The drive stands still while you are inside. Pick a spot to talk to the shopkeeper, look at the shelves or read the board. **Esc** or **B / ○** closes the conversation, then returns to the car. [Places](src/places.ts) decides what the driver can do and where. Each building to walk into has a file in [src/rooms](src/rooms), like [the Posada's](src/rooms/posada.ts), with its spots and conversations. [Interior](src/interior.ts) draws the room on the game canvas under a dialog. It fetches a room when the car reaches the building and keeps only the last one in memory. [Conversation](src/conversation.ts) is the panel at the side, shared with the marshal. It keeps what has been said above the options: scroll with the mouse wheel, **Page Up** and **Page Down** or the right stick, and choose with the arrows and Enter, the number keys, the mouse or the pad.

Point the mouse at a building with something to do and an orange [outline](src/outline.ts) marks it. Each has a gravel [yard](src/yards.ts) joined to the road, where the prompt appears.

The shopkeeper sells **Morado Vendimia**, a paint for every car, for 1,500 €. Once bought it appears under **Pintura** in the garage. [shop.json](src/shop.json) sets the prize, the time to beat and the paints on sale. The money and purchases are saved in this browser next to the lap records. [Wallet](src/wallet.ts) holds the rules and [wallet store](src/wallet-store.ts) reads and spends the money in one IndexedDB transaction.

[Valley roads](src/valley-roads.json) defines eleven nodes and sixteen bidirectional roads totalling 7.1 km. Coordinates are metres on the XZ plane, with north along negative Z. Each road has a stable ID, two endpoints, the cubic Bézier control points between them, full width, surface and optional heights. The file is generated from Blender. [The exporter](scripts/valley-roads.ts) joins nearby road ends into nodes and rejects layouts that the meshes or La Cantera cannot handle. The graph stays in memory. [Road network](src/road-network.ts) indexes the individual segments in 25 m bins for tyre contact and scenery clearance. Paved surfaces take priority over loose surfaces at mixed junctions. Each wheel uses its own surface, grip multiplier and tyre fit. [Road meshes](src/road-mesh.ts) batch geometry by road surface, shoulder finish and markings per active tile. Adjacent tiles share boundary positions. Each junction replaces the ends of its connecting roads with a single triangulated surface split by material. One road can only cross another over a bridge or a tunnel. Where a road has its own height, [Earthworks](src/earthworks.ts) cuts or fills the terrain around it. Tyres, scenery and meshes all use the resulting ground. [Valley ground](src/valley-ground.ts) leaves an exact hole in the terrain mesh and fills it with the slopes. The edge where they meet is rounded, and the shader breaks the grass up into bare earth there. [Ground paint](src/ground-paint.ts) paints the meadow, the earth, the roads and the boulders in the shader, in squares of 6 cm that double in size with the distance, so no picture repeats. Each road vertex says how far it is from the axis, and the wheel tracks, ruts, cracks and mended stretches follow the road and fade out before a junction. The painted lines share the dust of the asphalt, so a stain at the edge runs over them. Procedural surface relief changes how light falls on the roads, and the irregular outer edges fade into the ground. [Grass field](src/grass-field.ts) grows grass over all the open ground within 84 m of the car, in 15 m patches that are the same on every return, one patch per frame.

[World](src/world.ts) selects a scenario at startup. [Valley sky](src/valley-sky.ts) paints the blue of the sky and replaces the fog of the page, so that whatever is far away fades into the sky behind it. [Valley relief](src/valley-relief.ts) reads the ground sculpted in Blender, a height every 3 m, and joins the heights with a smooth surface. [Valley soils](src/valley-soils.ts) reads the ground painted over it, which decides the look, the plants, the grip and the dust, and comes before the sand and rock that the sea leaves around it. [Rivers](src/river.ts) digs the beds of the rivers out of it and knows their level and current. [Earthworks](src/earthworks.ts) cuts and fills it along the roads with their own height, and keeps the road over a bridge, or through a tunnel, as a second level above or below the ground. [Bridges](src/bridges.ts) divides each one into spans and holds its collisions, and [bridge mesh](src/bridge-mesh.ts) builds it in stone, concrete, iron or wood. [Tunnels](src/tunnels.ts) places the walls and portals of each one and tells the camera, the lamps and the sound who is inside, and [tunnel mesh](src/tunnel-mesh.ts) builds it in stone, concrete or bare rock. No scene light is added: [tunnel light](src/tunnel-light.ts) works out the daylight at the mouths and the headlights in the materials of the tunnel alone. [Water](src/water.ts) floods the ground below the level of each lake and of the sea, slows a car down and carries it away where it is deep, or back to the beach with the waves. [Sea sheet](src/sea-sheet.ts) builds a mesh that is only fine along the shore. [Breakers](src/breakers.ts) times the waves for the shader and for [surf voice](src/surf-voice.ts), so each one is heard as it breaks, on the side where it does. The level follows **Ruedas e impactos**. [Water view](src/water-view.ts) draws the surface, the waves that break in white, the white water where a river meets the feet of a bridge and the wet shore. [Splash](src/splash.ts) throws a jet of square drops from each side of a car that drives through, and splashes around one that a river carries. [Valley land](src/valley-land.ts) generates terrain meshes, pine trees, boulders and collisions per 300 m tile. The same seed restores the same obstacles on return. A 345 m radius covers the fog range and chase camera. The loader looks two seconds ahead, builds at most one speculative tile per frame and releases tiles beyond 410 m from both positions. Mesh generation is synchronous. The lap mode retains its separate closed circuit.

[Editing Valley in Blender](scenery/README.md) covers the relief and its painted ground, roads, bridges, tunnels, buildings, woodland markers, the inside of the buildings and the export commands.

## Checks

- `npm test` runs the fixed-step simulation in Node. It checks braking and reverse, handbrake slip and grip recovery, resetting across the lap line, climbs and descents, crests and jumps, and a complete automated lap at moderate speed. It also covers the keyboard and gamepad mapping in [controls.ts](src/controls.ts) saving preferences and lap records to IndexedDB, which laps count as records, with [fake-indexeddb](https://github.com/dumbmatter/fakeIndexedDB) standing in for the browser.
- The tests are TypeScript in `tests/*.test.ts`. Node 24 runs them directly by stripping the types, so they and the source they import must use only erasable syntax (no enums, namespaces or parameter properties). `npm run typecheck` checks both through [tsconfig.test.json](tsconfig.test.json), which also enforces that rule. Shared fakes live in [tests/helpers.ts](tests/helpers.ts).
- GitHub Actions runs `npm test`, `npm run typecheck` and `npm run build` on pushes to main and on pull requests.
- `npm run build` type-checks the source and writes a production bundle to `dist/`. Use `npm run preview` to serve it locally.
- `npm run build` then runs [check-lfs.js](scripts/check-lfs.js), which fails if any file in `dist/` is a Git LFS pointer instead of the real asset. A host that clones without LFS would otherwise ship a game that stops at the loading screen. On Vercel, turn on Git LFS under Settings → Git for the project.
- For a browser check, drive through the linked bends, slide and recover, resize the window, and restart. Check that the road stays visible as the car rotates and the HUD remains readable.

## Frame pacing

The simulation always advances in fixed 1/120 s steps. Each frame draws the car and the chase camera between the last two steps, in proportion to the time left over, so motion stays even on 60, 144 or 165 Hz displays and when frame times vary. The drawn car runs at most one step (8.3 ms) behind the simulation. Resets and the automatic recovery snap instead of sliding across the gap. Sound, laps, tyre marks, dust and the HUD read the simulation directly. [Interpolation.ts](src/interpolation.ts) holds the blend.

To compare, open the page with `?interpolate=0` (for example `http://localhost:5173/?interpolate=0`). The car and camera then jump to the latest step on every frame, as before.

## Render quality

**Calidad** in the pause menu is **Automática** by default. [Quality.ts](src/quality.ts) watches the time between frames in one-second windows and estimates the display's refresh rate from the fastest frames (never assuming less than 60 Hz). Two windows in a row with more than 10% of frames late by a quarter of a refresh step down one level. Fewer late frames still show as stutter, so two or more every second for six seconds try the next level down; if that does not at least halve them, drawing is not the cause and the sharper level returns for at least a minute. After eight calm seconds it tries the next level up; a level that fails such a probe waits twice as long before the next try, up to about four minutes, so a machine on the edge settles instead of flickering. Long single frames (tab switches, shader compiles) and frames while the game is paused are not judged. **Alta**, **Media** and **Baja** fix the level. The choice is kept in `localStorage`, apart from the driver preferences, and the HUD shows the level after the FPS counter.

[Render-quality.ts](src/render-quality.ts) applies the levels: render resolution (down to half the device pixel ratio, upscaled by the browser), the dust emission budget and the density of the grass tufts. None of them builds a new shader, so a change costs one canvas resize. Shadows stay on at every level: the sun map is drawn once, and turning off the receivers would recompile the scene's shaders.

To try it as a slow machine, open the page with `?load=12`: every frame then busy-waits 12 ms at full resolution, scaled by the pixels drawn. Set `wrallyLoad` in the console to change the load while driving.

## Frame timing

Browsers stamp frames up to a millisecond early or late even when the display shows them at a steady rate. [Frame-clock.ts](src/frame-clock.ts) learns the display's rhythm from those timestamps and gives the game loop even steps, so the scene does not shake at a full frame rate. Missed frames and pauses still advance the scene by the real time. The FPS counter and the automatic quality read the raw timestamps.

## Pause menu

Press **Esc**, or Start / Options on a gamepad, to pause. The menu holds every option (surface, graphics, sound, gamepad, driving aids and brakes), **Reiniciar** to start over at lap one, and **Ir al garaje**. The same press resumes. The race stands still behind the menu, the engine idles so the volume sliders can be heard, and the surface changes live. During ignition, pausing freezes the door and the scheduled sounds together. Resume to continue from the same point.

Leaving the pause or the garage with a different model on track restarts the race with the start sequence: the door shuts and the engine starts. This includes **Restablecer ajustes** when it changes the model. Going back to the same model resumes the lap.

On a gamepad, the D-pad or left stick moves between controls, left and right adjust sliders and lists, A / cross accepts and B / circle goes back. [Menu-pad.ts](src/menu-pad.ts) reads those presses. A does not pull the handbrake after closing the menu until it is released.

## Handling

The 120 Hz simulation uses four wheel contacts with a sprung body. Edit the gravel preset in [vehicle.ts](src/vehicle.ts) to tune the car. Its comments describe each group of parameters: shifting, brakes and ABS, steering rates, slide recovery and the drive cap. [Drive.ts](src/drive.ts) handles course progress and recovery.

- Steering changes front wheel angle. Front and rear slip angles generate lateral forces and a yaw moment. Acceleration and braking share each axle's grip budget with cornering.
- Pitch spring and damper torque shifts normal load between axles. Roll responds to lateral acceleration. The wheels stay on the ground. Rear tyre loads respond to roll. Individual suspension travel is outside this model.
- The Impero has rear-wheel drive. Both cars have five automatic gears. Each rear wheel integrates torque, braking and tyre reaction at 720 Hz. A viscous limited-slip differential transfers torque toward the slower wheel. Longitudinal slip reduces available lateral grip.
- To sustain a slide, release the handbrake, unwind the steering and pulse the throttle. Tap opposite lock to limit rotation. Lift to regain rear grip. Digital throttle is smoothed. On cars with traction control, the straight-line torque cap reserves lateral grip for steering corrections. The cap fades as rear slip angle increases from 0.09 to 0.21 radians (`driveSlipAngle`, `driveSlipRange`).
- To catch an established slide, lift, steer against the rotation and unwind as the car lines up. Countersteering is manual. On equipped models, stability control can damp rotation and ease drive torque during recovery.
- To compare setups, enter the first left at the same speed. Hold throttle on one pass and lift before steering on the next. Compare exit position, nose rotation and recovery.

The scenery is still provisional. See [the plan](docs/PLAN.md) and [the visual target](docs/concepts/README.md).

## Model selection

Choose **Ir al garaje** in the pause menu, or press **M** on track, to choose a make, model and version. The model cards show the year and a render of each car. Each model shows its engine, a short description, peak torque and power, and the full-load curves. Drag to rotate the preview and move the pointer over the curves to read torque and metric horsepower at a given rpm. **Pintura** offers the paints each version comes in. Press **M** or **Volver a pista** to return to the track, or use Escape to go back one level. Picking another model restarts the race with the start sequence. A new paint does not. IndexedDB remembers the model and the paint of each version. **Restablecer ajustes** goes back to the Impero 2.0.

| Model | Engine | Peak torque | Peak power | Mass | Tyres | Exhaust | Dashboard | Looks |
| --- | --- | ---: | ---: | ---: | --- | --- | --- | --- |
| Impero 2.0 | 2.0 I4 | 170 Nm | 125 CV | 1,050 kg | Road | Left, 114 mm | Analog | Red, silver rims, narrow production body |
| Impero 2.8 | 2.8 I6 | 240 Nm | 184 CV | 1,190 kg | Road | Both sides, 100 mm | Analog | Dark green, light silver rims, wheel-arch flares and sills |
| Impero RS | 2.0 I4 Turbo | 276 Nm | 204 CV | 1,090 kg | Dirt | Left, 130 mm | Digital | Cream, flares, spoiler, red mudflaps and roll cage |
| Crusader RPV | 3.2 V6 | 349 Nm | 300 CV | 1,500 kg | Sport | Both sides, 124 mm | White analog | Blue with silver rims |
| Scola 1.4T | 1.4 I4 Turbo | 200 Nm | 130 CV | 1,250 kg | Road | Hidden left, 90 mm | Digital | Electric blue with silver rims |
| Fjordal 77 | 2.4 V6 Biturbo | 450 Nm | 370 CV | 1,340 kg | Sport | Both sides, 100 mm | Digital | Olive with bronze rims |
| Fjordal 77S | 2.4 V6 Biturbo S | 500 Nm | 430 CV | 1,290 kg | Sport | Both sides, 100 mm | Digital | Silver with bronze rims |
| Shrike 5.0 | 5.0 V8 | 560 Nm | 650 CV | 1,380 kg | Sport | Both sides, 110 mm | Digital | Matte blue with bronze rims |
| Toscana GT | 5.0 V10 | 490 Nm | 550 CV | 1,560 kg | Sport | Both sides, 105 mm | Analog | Metallic teal, plain body, silver rims |
| Toscana GTS | 5.0 V10 S | 530 Nm | 640 CV | 1,500 kg | Sport | Both sides, 112 mm | Analog | Metallic dark red, full splitter, ducktail, seven-spoke rims |
| Toscana GTR | 5.0 V10 R | 545 Nm | 708 CV | 1,420 kg | Sport | Both sides, 120 mm | Digital | White, canards, hood outlets, fixed wing, two pairs of round exhaust tips, bronze rims |
| Bled V12 | 6.0 V12 | 610 Nm | 590 CV | 1,640 kg | Sport | Two on each side, 100 mm | Analog | Metallic grey, black roof, ducktail, gold rims |
| Silberfuchs 20T | 2.0 B4 Turbo | 370 Nm | 280 CV | 1,220 kg | Sport | Two on each side, 90 mm | Analog | Metallic blue, bronze trim, silver rims |
| Silberfuchs 26T | 2.6 B6 Turbo | 430 Nm | 340 CV | 1,270 kg | Sport | Two on each side, 100 mm | Analog | Metallic green, bronze trim, silver rims |
| Silberfuchs 26R | 2.6 B6 Turbo R | 500 Nm | 420 CV | 1,240 kg | Sport | Both sides, 115 mm | Digital | White, own front bumper, wing outlets and diffuser, low wing on the boot lid, one round tip on each side |
| Predator | 3.8 V8 Biturbo | 735 Nm | 720 CV | 1,395 kg | Sport | Centre, 125 mm | Digital | Metallic violet over fixed carbon fibre, dark rims, rising wing |
| 158 | 1.8 I6 ST1812 N58 | 150 Nm | 93 CV | 1,220 kg | Road | Both sides, 80 mm | Analog | Ivory, chrome bumpers, wire wheels with whitewall tyres |
| 158 Tour des Alpes | 1.8 I6 ST1812 R59 | 162 Nm | 120 CV | 1,130 kg | Dirt | Both sides, 95 mm | Analog | Ivory, number 58, steel wheels, extra lamps, hood straps, mud flaps and a spare wheel on the rear seat |

The [2010 Crusader RPV](cars/rubens/2010%20Crusader/specs/crusader-rpv.json) uses its own GLB. Its on-demand AWD starts with all torque at the front. The rear clutch progressively engages from 6% to 18% front wheel slip, up to half of the total drive torque. The optional `handling` block sets axle geometry, wheel radius and inertia, yaw inertia and steering rates. Sports tyres use 1.41 grip on asphalt and 0.78 on gravel.

The [2022 Andretti Scola](cars/andretti/2022%20Scola/specs/scola-1.4t.json) also has its own GLB. It is front-wheel drive: power pulls it straight, so it needs the handbrake to hold a slide.

The 2026 Fjordal 77 and [77S](cars/fjordal/2026%2077/specs/fjordal-77s.json) share a GLB. The engine sits behind the seats and drives the rear wheels, with 42% of the weight in front. The 77S has more boost, 50 kg less and weaker driving aids. Two moving parts read their travel from the extras of the GLB nodes:

- `Door_FL` and `Door_FR` carry the `axis` of an inclined hinge, so they swing up and outwards. Doors without it turn about a vertical hinge.
- `Spoiler` carries its `lift` in metres and its `tilt` in radians. [spoiler.ts](src/spoiler.ts) raises it above 110 km/h and stows it below 80 km/h. It also rises when the brake pressure passes 55% above 50 km/h, and stays up for 1.2 s after that. It is visual and does not change the simulated downforce.

The [2020 Alder Shrike](cars/alder/2020%20Shrike/specs/shrike-5.0.json) is a limited-run American supercar with a naturally aspirated flat-plane V8 behind the seats and rear-wheel drive. It revs to 9,000 rpm, set by `redline` in the engine catalogue; engines without one keep the baseline 7,600. The upshift point, the garage chart, the rev bar and the sound follow each engine's limit. Its gull-wing doors turn about hinges along the roof and its spoiler spans the tail. Both use the node extras above. Its driving aids are weak and its rear axle has less grip than the front, so full throttle in a slow bend swings the tail out. In first gear it can spin without a correction. A sequential gearbox runs through seven close `gears` in 70 ms a shift; the lever diagram does not apply to it. Twice the baseline downforce, mostly on the rear axle, settles it as speed rises: it holds 2.4 g at 160 km/h, against 2.0 g for the 77S.

The [2016 CTA Toscana](cars/cta/2016%20Toscana/specs/toscana-gt.json) is a Spanish grand tourer with a naturally aspirated V10 in front, rear-wheel drive and six gears. The GT and GTS have a manual gearbox and the GTR a sequential one with 80 ms shifts. White paint is exclusive to the GTR. The three tunes rev to 9,000, 9,500 and 10,000 rpm. The GT is the heaviest and has the strongest driving aids. The GTS is firmer and its tail answers the throttle sooner. The GTR has the weakest aids and more than twice the baseline downforce: it holds 2.5 g at 160 km/h, and full throttle in a slow bend or on gravel spins it.

The three versions share one GLB that carries every kit. A node with a `kit` extra belongs to that version, and `replaces` names the plain part it stands in for, rims included. `look.bodykit` in the spec picks the kit; without it the car wears its plain parts. `kitRig` in [car-assets.ts](src/car-assets.ts) shows and hides the nodes for the driven car, the ghost and the garage. To give another car kits, add them to its model and name them in its specs. The game only needs new code when a kit moves the exhaust: `kitOutlets` in the same file holds its pipe ends, up to four, for the vapour and flames.

The [2021 Bosquet Bled](cars/bosquet/2021%20Bled/specs/bled-v12.json) is a Spanish grand tourer with a naturally aspirated 6.0 V12 in front, rear-wheel drive and an eight-speed automatic. Its gearbox sits at the rear axle, which the simulation represents by a 48% front weight share. The engine makes more torque than any other here and peaks at 4,900 rpm, well below its 8,000 rpm limit. Its springs sit between the Toscana GT's and the GTS's, and it has slower steering and stronger driving aids than either. It reaches its top speed in seventh, so eighth is for cruising.

The [2020 Riedel Silberfuchs](cars/riedel/2020%20Silberfuchs/specs/silberfuchs-20t.json) is a light German coupé with a turbo boxer in front, rear-wheel drive and a six-speed sequential gearbox. The 20T has four cylinders, the 26T six, and the 26R a stronger tune of the six that revs to 8,000 rpm. All three weigh under 1,300 kg, turn in quickly and are tuned so that a slide is easy to catch. `boxer` in the engine catalogue gives them their sound. The 26R is a kit in the same GLB, with its own drawings on the body and bumpers. Its wing is a child of the boot lid.

The [2015 Orbis Predator](cars/orbis/2015%20Predator/specs/predator-v8.json) is an English supercar with a twin-turbo V8 behind the seats, rear-wheel drive and a seven-speed sequential gearbox. It has the most power and torque here and revs to 8,500 rpm. From a standstill grip holds it level with the Shrike; from 80 to 220 km/h it pulls away once the turbos build boost. Full throttle swings the tail out in the slowest bends, and its downforce holds it steady at speed. The paint covers only the violet areas: the carbon parts keep their finish in every colour.

The [1958 Superturismo 158](cars/superturismo/1958%20158/specs/st158-n58.json) is a Franco-Spanish steel coupé with a 1.8 pushrod straight six in front, rear-wheel drive and a three-speed manual gearbox. It follows a story Fran wrote in 2014: 93 CV at 5,000 rpm and 14.7 s to 100 km/h on asphalt. The story's 170 km/h is the speed its third gear is cut for. In the game it runs out of power at about 128 km/h on the flat, because every car shares the same air resistance. It has soft springs, slow steering, weak drum brakes, no driving aids and no downforce.

The [1959 158 Tour des Alpes](cars/superturismo/1959%20158%20Tour%20des%20Alpes/specs/alpes-r59.json) is a car of its own with the tuning a rally car got at the time: three twin-choke carburettors, a hotter camshaft and higher compression for 120 CV at 5,800 rpm, a close-ratio four-speed gearbox, 90 kg less, firmer springs and dampers, harder brake linings and dirt tyres. `intake` in the engine catalogue sets how loud the carburettors are. The lever in the HUD draws the gate of each gearbox from [shifter.ts](src/shifter.ts), with reverse above first in the three-speed.

### Transmission profiles

Set `drive` in the version JSON to select a [transmission profile](src/transmissions.ts). Omit it for rear-wheel drive (`rwd`). Choose `fwd` for front-wheel drive, `awd` for the on-demand rear clutch with equal front drive, or `rstd` for Rubens Smart Torque Distribution.

RSTD sends progressively more of the front axle torque to the outside wheel as the steering approaches its speed-dependent limit. At full right lock the left front receives all the front torque. If the rear clutch takes 50%, that leaves 50% of total torque for the left front and zero for the right front. Reverse and countersteering use an even front split. Traction assist limits total torque to preserve lateral grip at the outside wheel.

The Impero versions use JSON specs in [the Impero specs folder](cars/rubens/1986%20Impero/specs/) (`impero-2.0.json`, `impero-2.8.json`, `impero-rs.json`) with an `id` that matches the file name, the display `name`, a Spanish `description` for the garage, the `engine` it uses from the [engine catalogue](src/engines.ts), its `exhaust` (`layout` of `left`, `right` or `dual`, `diameter` from 80 to 140 mm and optional `afterfire` from 0 to 1), its `dashboard` (`analog`, `analog-white` or `digital`), the optional `dials` of an analog dashboard, its `tyres` (`road` or `dirt`), its `chassis` and its `look`: the `paint` it leaves the factory with, a `rims` colour that only the Impero uses, and a `kit` list with any of `flares`, `spoiler`, `mudflaps` and `cage`. All Impero versions share one GLB. The game paints it and hides the parts a model lacks; without `flares` it also narrows the bumpers and brings the wheels in to fit the narrow body. This is visual only: the simulated track is the same. [models.ts](src/models.ts) imports the files, validates them and lists them in garage order. Unknown fields are rejected, so a new trait gets a typed field there when a model first needs it. To add a model, add its spec file and its import in models.ts. `npm test` fails if the two disagree.

The Impero engines are sized after 1986 road cars: the 2.0 after the BMW 320i, the 2.8 after the BMW 528i and the RS after the Ford Sierra RS Cosworth. The engine presets drive both the chart and simulation, and the sound follows the model's engine. The turbo curve assumes steady full throttle. Boost builds from 1,750 to 3,500 rpm with a 0.32 s spool time constant and decays faster on lift. All of them share the gearbox. The exhaust is fixed per model. It changes the sound and the looks, not the power. The outlet side pans the exhaust sound, and wider pipes sound louder and darker.

`chassis` sets the mass in kg, the share of it on the front axle, the centre of gravity height in metres, and the spring and damper rates as multiples of the baseline car. The 2.0 is soft and rolls most, the 2.8 is stiff, heavy and nose-heavy, and the RS is strongly damped with more weight over the driven wheels. `setupFor` in [vehicle.ts](src/vehicle.ts) combines them with the surface. The drawn Impero axles keep the baseline weight split, so they can sit up to 8 cm from the simulated ones.

Tyres decide where each car is quick. Road tyres have the full 1.28 grip on asphalt but only 0.80 on gravel, where they also build lateral force later. Dirt tyres have the full 1.00 on gravel and 1.08 on asphalt. Dirt tyres show tread lugs on the car. From a standstill on level ground to 100 km/h:

| Model | Gravel | Asphalt |
| --- | ---: | ---: |
| Impero 2.0 | 9.5 s | 7.8 s |
| Impero 2.8 | 8.8 s | 6.1 s |
| Impero RS | 6.3 s | 6.1 s |
| Crusader RPV | 5.8 s | 5.1 s |
| Scola 1.4T | 10.5 s | 9.6 s |
| Fjordal 77 | 5.5 s | 3.9 s |
| Fjordal 77S | 5.4 s | 3.4 s |
| Shrike 5.0 | 5.1 s | 2.8 s |
| Toscana GT | 6.7 s | 3.5 s |
| Toscana GTS | 6.4 s | 3.2 s |
| Toscana GTR | 5.1 s | 2.8 s |
| Bled V12 | 6.3 s | 3.2 s |
| Silberfuchs 20T | 6.6 s | 4.5 s |
| Silberfuchs 26T | 6.5 s | 4.1 s |
| Silberfuchs 26R | 5.9 s | 3.6 s |
| Predator | 5.0 s | 2.9 s |
| 158 | 14.9 s | 14.7 s |
| 158 Tour des Alpes | 10.3 s | 10.3 s |

### Paint

Each car lists its paints in `specs/paints.json`, with an `id`, a Spanish `name`, a `color` and a `finish` of `solid`, `metallic`, `matte` or `carbon`. A version names its factory paint by `id` in `look.paint`. It comes in the whole range unless `look.paints` lists its own: the Impero RS has two paints and the other versions share five. Liquen is only for the Fjordal 77 and Plata Boreal only for the 77S. [paint.ts](src/paint.ts) defines the finishes and tints the car in the shader, so changing the paint only updates uniforms.

The GLBs hold untinted paint. [car_paint.py](scripts/car_paint.py) marks each painted material with `extras.paint`, the linear colour of plain paint in its texture. Where lamps, grilles or trim share that texture, it stores a mask in the red channel of the metallic-roughness texture. It reads the list of materials from `models/paint.json` and runs at the end of every car export. To run it by hand, with `BLENDER` set to the Blender executable:

```bash
"$BLENDER" -b --python-exit-code 1 -P scripts/car_paint.py -- "cars/rubens/2010 Crusader/models"
```

Preferences saved when the garage picked engines (format version 1) load as the matching model: the I4 as the Impero 2.0, the I6 as the Impero 2.8 and the turbo as the Impero RS.

## Vehicle baseline

The figures in this section are for the baseline car that the models adjust.

The 1,050 kg rear-drive prototype uses a 2.48 m wheelbase, 1.64 m track and 630 mm tyres. The visible Rubens Impero retains its authored 2.58 m wheelbase, with each axle 5 cm farther from the midpoint than its simulated counterpart.

The default 2.0 I4 delivers 170 Nm at 4,300 rpm and peak power is approximately 125 metric hp at 5,859 rpm. The five-speed automatic uses a 4.15 final drive. Driven wheel speed determines engine rpm with a simplified launch floor. The shift logic limits the influence of wheelspin. Each shift opens the clutch for the model’s configured duration. No drive torque reaches the wheels while engine speed moves to the new ratio. Reverse uses a separate force curve.

The straight gravel test in `npm test` runs without corners or track boundaries. The baseline reaches 100 km/h in 8.62 seconds and 157 km/h in fifth. The HUD shows speed, gear and rpm rounded to the nearest 50. The tachometer turns red at 6,500 rpm.

## Braking and gamepads

Pause to see the selected car’s front/rear brake split and shift time. Each model spec sets `brakeBias` as a front fraction (0.50–0.80) and `shiftTime` in seconds (0.05–0.40). Defaults are 0.60 and 0.15. Keyboard braking reaches full pressure in 180 ms. Brake assistance reduces pressure in corners and during slides. ABS monitors each wheel independently and the handbrake bypasses rear ABS.

The Impero's red tail lenses light up when service brake pressure passes 5%. The handbrake leaves them dark. The white reverse lens lights up in reverse. Lamps rise in about 25 ms and fade in about 70 ms. The red, amber and white lenses share one baked texture, so [impero.ts](src/impero.ts) derives a mask from its colours at load time: red lenses in one channel, the reverse lens in another. Only the driven car gets the lamp material. The garage preview keeps the original. A small additive halo on each lit lens stands in for bloom. Lamps change uniforms only, so they never compile a shader mid-drive.

Press a button on a standard-mapped gamepad with the game tab focused. Use the left stick to steer, RT/R2 for throttle, LT/L2 for proportional braking and reverse, and A/cross for the handbrake. Hold A/cross and use RT/R2 to rev with the clutch open, including during a stage countdown. Release A/cross to launch. X/square is the gear button, described below, and L1/LB does the same. After stopping, release LT/L2 fully and squeeze again to reverse. Keyboard controls remain available. Trigger input skips the keyboard ramp and respects the same corner pressure ceiling.

Two more optional fields set how a car stops and turns. `brakeForce` is the total brake force as a fraction of the car's weight (0.6–1.6, default 0.92). `balance` holds an `asphalt` and a `gravel` object with three multiples of the baseline car: `frontGrip`, `rearGrip` (0.8–1.3) and `yawDamping` (0.3–1.5), the resistance to rotation. Each wheel follows the surface under it. The Fjordal, Toscana and Silberfuchs versions, the Shrike and the Bled set them. On asphalt the 77 holds a 30 m radius at 80 km/h, against 38 m for the Impero 2.0, and stops from 100 km/h in 33 m instead of 44 m.

`gearbox` sets how the driver works the gears. All three share the shift points in [vehicle.ts](src/vehicle.ts), which ignore wheelspin:

- **manual** shifts by itself, and the gear button (Q, X/square or L1/LB) holds the gear.
- **automatic** always decides alone, so the gear button does nothing. The handbrake works below 5 km/h (`holdSpeed`), to stay on a slope or launch, and is ignored on the move.
- **sequential** never shifts by itself. The + lamp flashes from 350 rpm before the shift point (`shiftCueRpm`) and the − lamp once the lower gear fits. A tap while a lamp flashes does what it asks for; without it the engine stays on the limiter. Holding the button for 300 ms (`shiftHold`) always shifts down and a second press within 250 ms (`doubleTap`) always shifts up, whatever the revs and the lamps. The gear moves once it is clear which one it is: a tap for the next gear counts on release, and one for a lower gear after 250 ms. Each gesture moves one gear. One made up to 120 ms before another shift ends still counts (`shiftBuffer`). Reverse brings back first.

A sequential has no handbrake on the move either, unless its spec sets `handbrake` to `true`. That is meant for a rally car, and none of the current sequentials does.

[Shifter.ts](src/shifter.ts) moves the lever of each kind: the H gate, an R-N-D selector, or a lever that goes up for the next gear, down for the one below and springs back. A hand works the last two. Set `upshift` to `pull` in the spec of a sequential to turn its lever and lamps upside down (default `push`).

Only a sequential shows its gear next to the revs. `gearDisplay` picks the typeface from [gear-display.ts](src/gear-display.ts). So far there is one, `lcd`, the seven segments of an old digital watch.

The optional `gears` list replaces the baseline's five ratios with 3 to 8 falling ones, from first to top. A manual gearbox takes at most six, the slots of the lever diagram. The final drive stays at 4.15.

The optional `aero` object sets a car's own downforce. `downforce` is the extra load at 100 km/h as a share of its weight (0–0.5, default 0.15) and `frontShare` is the part on the front axle (0.2–0.6). The load grows with the square of speed. More of it on the rear axle makes the car steadier as it goes faster.

The optional `assists` object accepts `abs` and `brakeAssist` booleans and `tractionControl` and `stabilityControl` strengths from 0 to 1. Missing or zero values mean the system is absent. The Impero versions and both 158s have no electronic aids. The Crusader RPV, the Scola, the Fjordal, the Shrike, the Toscana, the Bled, the Silberfuchs and the Predator let the driver toggle their fitted systems independently. Switches are saved per model across surfaces. **Restablecer ajustes** restores all factory settings.

### Vibration

Standard-mapped pads with rumble motors vibrate through the Gamepad API's `dual-rumble` effect. [Rumble.ts](src/rumble.ts) maps each frame's peak events to the two motors:

- Wall and boulder impacts scale with closing speed. Soft taps only buzz the light motor briefly. Hard hits drive the heavy motor at full strength for up to 300 ms.
- Knocking over a marker post counts as a light impact at 30% of its closing speed.
- Landings thump mainly on the heavy motor and grow with the touchdown closing speed. A gentle settle over a crest stays faint, and the big jump on the sea straight lands near full strength.
- Scraping along a wall and ABS intervention add a light, short buzz that renews while it lasts.

A playing effect is not restarted on every frame. Only a clearly stronger event replaces it. Vibration stops when the pad disconnects, the window loses focus or the game is paused. Set **Vibración** under **Mando** in the pause menu from 0% (off) to 100%. The default is 80%.

Browser support, according to MDN's compatibility data in December 2026: Chrome, Edge and other Chromium-based browsers support `dual-rumble`, and Safari supports it from 16.4. Firefox does not implement `playEffect`, so pads never vibrate there. Browsers without the API ignore vibration. The pad must also have rumble motors and a driver that exposes them, and some Bluetooth pads on some platforms do not.

## Instruments and saved preferences

A key press or click in the menu unlocks Web Audio. After **Arrancar**, the game loads the selected scenery. Then the driver's door swings shut, the starter cranks, the engine catches and flares with a cough of vapour from the exhaust, and the player gets the controls 3.6 seconds later, with the engine at idle. The plume thins out as the engine warms up and breaks up with speed. [Ignition.ts](src/ignition.ts) holds the timing, the door swing and the synthesis of both sounds, and [steam.ts](src/steam.ts) draws the vapour. The picture follows what is leaving the speakers, so the door lands with its sound even through slow wireless headphones. The door sound follows **Ruedas e impactos** and the starter follows **Motor**. Start on a gamepad also begins the session, but it cannot unlock audio, so the sequence then plays in silence until a click or key press.

The main menu loops *At home*, from [public/songs/menu](public/songs/menu). Browsers that block autoplay keep it silent until the first click or key press. **Arrancar** fades it out before the start sequence. Shops loop *Cash or financed*, from [public/songs/shops](public/songs/shops). The song of the drive fades out at the door and goes on where it was when you leave.

The jukebox picks a random song from [public/songs](public/songs) each time the game loads. The song comes in as the engine catches. When it ends, the next one in the list starts, and the last one leads back to the first. Changing the model starts the current song over with the engine. Behind the pause menu and the garage, a high-pass filter thins it out. The music pauses while the tab is hidden. Set its level with **Música**. It streams from the files and bypasses the mix of the car's sounds. [Jukebox.ts](src/jukebox.ts) lists the songs and [sound.ts](src/sound.ts) holds the cue. To add a song, put the file in the folder and its name in the list.

[Afterfire](src/afterfire.ts) uses recent engine load, revs and boost to trigger exhaust pops on lift-off, loaded upshifts and sustained rev limiting. Each model sets `exhaust.afterfire` for frequency and strength. Zero or omission disables it. Only the strongest reports produce [flames](src/flames.ts) at the active outlets. Both effects share one event and leave torque and boost unchanged.

The synthesized engine fires one pressure pulse per cylinder through a header pipe and muffler chamber, so idle stays uneven and the six runs smoother than the fours. The V8 sounds one bank stronger than the other, and they fire in turn as on a flat-plane crank, which adds a hard note at half the firing rate. The V10 fires more often with more even banks, so its note is higher and smoother. A boxer four fires each bank twice in a row, with the pulses of one bank later and weaker, which gives an uneven burble below the firing rate. A boxer six alternates banks, so three stronger beats stand out in each turn. At low revs, gas bouncing back up the header adds a gurgle between firings. At high revs, the upper firing harmonics open into a scream. The engine grows louder with revs while its low shelf thins out. Upshifts cut the ignition for up to 50 ms as the clutch opens, then the engine runs on without load while the revs fall, each gear lands with a heavy steel knock, a hot engine can pop on a lift, and the limiter skips firings. Downshifts blip the throttle and the airbox adds an induction roar under load. Straight-cut gears whine with the selected pair. The turbo whistles and rushes air as boost builds, and vents through a blow-off valve when the throttle closes on boost. Wind noise grows with the square of speed. When the camera orbits to the front, the exhaust drops and dulls, the intake grows and the outlet side mirrors. Each contact contributes to rolling noise, loose gravel or tyre squeal. On gravel, stones crack under the tread and hit the wheel arches over a low rumble. On grass the stones fall silent: blades swish against the tyres even when rolling, and a sliding tyre tears out sods that land as dull low thuds. The shoulder blends both with the share of wheels off the road. On asphalt, the rubber sticks and slips, so the squeal is a rough screech with random pitch and level chatter. Contact speed into a wall or boulder controls impact strength, while speed along it controls scraping. An impact is a heavy body thump, a short run of crunching panels and some debris; soft taps stay dull. Scraping grinds in rough grains over a low rumble. Knocking over a marker post plays a hollow plastic snap and rattle, louder and brighter with closing speed. Set **Motor**, **Ruedas e impactos** and **Música** independently under **Sonido**. Set all three to zero to mute the game.

The Impero 2.0 and 2.8, the Toscana GT and GTS, the Bled, the Silberfuchs 20T and 26T and both 158s have dark analog dials. The Crusader has white analog dials and the RS, the Scola, the Fjordal, the Shrike, the Toscana GTR, the Silberfuchs 26R and the Predator use a digital readout. A spec with an analog dashboard can set the range of its `dials`: `rpm`, the end of the rev counter (5,000–12,000 in steps of 1,000), `redline`, where its red band starts, and `speed`, the end of the speedometer (120–400 km/h in steps of 20, or of 40 above 220). Missing values stay at 8,000 rpm, 6,500 rpm and 200 km/h. They change the drawing only; the engine sets the real limit. The left analog dial shows thousands of rpm and the right dial shows km/h. Both layouts include gear, brake pressure and ABS status. The pause menu lists the driving controls. Manual cars show the gear lever from above, to the left of the tachometer. It waits in neutral during the ignition, then goes into first. It moves through the H for the model's `shiftTime` and the engaged gear lights up. With six gears, sixth takes the slot of reverse, which moves to its own channel left of first; a spec with `"gearbox": "automatic"`, like the Crusader's, the Fjordal's or the Bled's, or `"sequential"`, like the Shrike's or the Toscana GTR's, hides it. Every gearbox shifts by itself. A hand fades in over the knob, opens its fingers and eases back while the driver holds the gear, and the knob loses the white rim that marks it as gripped. The Crusader's transmission diagram in the lower left matches the instrument colours and shows each wheel’s share of total drive torque, with the front axle at the top. It includes the rear differential transfer and clears when the drivetrain delivers less than 1 Nm in either direction. IndexedDB stores the surface, audio levels, vibration strength, driving aids and brake settings per browser origin in the wrally database. If storage is unavailable, the controls still work for the current page.

### Saved preferences format

The settings live in one record under the key `driver` in the `preferences` object store. Its shape is `{version, model, paved, controls}`, where `model` is a model id and `controls` maps each settings input id to a number (slider) or a boolean (checkbox). The record's `version` is independent of the IndexedDB database version, which only changes with the object stores. Records saved before versioning have no `version` field and the same shape as version 1, so they are read as version 1. Version 1 stored `engine` and exhaust settings by engine id; the step to version 2 replaces them with the model that uses each engine. Version 2 stored an `analog` dashboard flag and `pipes`, the exhaust settings edited per model; the step to version 3 drops both, since the model sets them. Version 4 renames the saved Crusader selection to `crusader-rpv`. The corresponding records migration keeps the best time for each surface.

[`src/preference-schema.ts`](src/preference-schema.ts) holds the pure logic, with no DOM or storage. On load it runs the migration steps from the record's version to the current one, then validates field by field: an unknown model, a non-boolean flag or a control that is neither a finite number nor a boolean falls back to its default while the rest is kept. A record that is not an object, has a bad version, fails a migration or comes from a newer build is ignored, and the defaults apply. Loading never writes, so a newer build's record stays until the player changes a setting in the older build, which then overwrites it with its own version.

To change the format, append a pure step to `migrations` that turns a record of the previous version into the new shape, update `DriverPreferences` and `validate`, and add a test that loads a record of the previous version. The current version is `migrations.length + 1`. Never edit or remove a step that has shipped.

## Lap records

The HUD shows **Récord**, the best lap saved in this browser for the current surface and model, under the running lap time. Switching surface or model shows that combination's record, or a dash if there is none yet. A lap that beats it is saved at once and the row reads **Nuevo récord** for a few seconds. The per-session **Mejor** highlight in the lap list is unchanged and resets with Enter.

- Records are keyed by surface and model. All aid settings share those records.
- Only laps driven entirely with one surface and model count. A lap that spans a surface change still appears in the lap list but is never saved as a record. Changing it on the grid, before the car first moves, is fine. Changing the model restarts the race.
- **Borrar récords** in the pause menu clears every record after a second click to confirm. **Restablecer ajustes** leaves records alone: they are results, not settings.
- If IndexedDB is unavailable, the game runs as usual, the record row stays hidden and the storage warning in the pause menu explains why.

Records share the `wrally` database (version 1) and its `preferences` object store with the driver preferences, under the key `records`:

```json
{
  "version": 3,
  "best": {
    "gravel/impero-2.0": {"ms": 61234, "date": "2026-12-18T10:00:00.000Z"},
    "asphalt/impero-rs": {"ms": 51890, "date": "2026-12-18T10:12:41.512Z"}
  }
}
```

Keys are `<surface>/<model>`, with `gravel` or `asphalt` and a model id from [models.ts](src/models.ts). `ms` is the lap time in whole milliseconds and `date` is when it was set, as an ISO 8601 string. [Records.ts](src/records.ts) holds the pure logic: keys, comparison, validation and migration. Invalid entries are dropped on load, and anything unreadable loads as no records. A value whose `version` is newer than the game understands is neither shown nor overwritten until the driver clears the records. To change the format, append a migration step to `recordMigrations`, which raises the version. Version 3 dropped the Impero laps set before its engines were detuned to 1986 levels. [Record-store.ts](src/record-store.ts) reads and writes the value; each save reads and writes in one transaction, so a better time set in another tab is kept.

## Regenerating the car

Vite bundles the current [Rubens Impero export](cars/rubens/1986%20Impero/models/impero.glb) directly. Follow the [model workflow](cars/rubens/1986%20Impero/models/README.md) to regenerate it. Reload the development page after exporting and rebuild for production.

To export manual edits, save the Blender scene and run this from the repository root. It overwrites the GLB beside the scene. Set `BLENDER` if the executable is neither in `/Applications` nor on the path.

```sh
npm run export-car "rubens/1986 Impero"
```

The model uses metres, Y up and the nose towards negative Z. Keep the four hub-centred nodes named Wheel_FL, Wheel_FR, Wheel_RL and Wheel_RR at the scene root. The game animates each wheel separately and applies pitch and roll to the remaining parts as a group.

## Coastal terrain

The road follows a continuous world-space elevation profile from about 17 to 40 metres above sea level. The procedural mesh in [terrain.ts](src/terrain.ts) adds the interior slopes, limestone cliffs and shallow coastal waters. The camera uses terrain clearance during orbit. Automatic recovery remains at 13 metres from the centreline.

Gravity pulls the car along the gradient, so climbs slow it and descents speed it up. A climb also moves load onto the driven rear wheels. A car at rest holds on a slope until it moves again. Crests lighten the tyres in proportion to speed squared, so the car runs wide over a brow taken quickly. When the ground drops away faster than gravity, the car leaves the ground and follows a ballistic arc. In the air the tyres carry no load, the body pitches with the trajectory, and the trails stop. Touchdown adds load in proportion to the closing speed and plays an impact above 1.2 m/s.

Two jumps are shaped into the terrain. The bigger one sits on the sea straight and the smaller one comes before a bend. At 40 km/h the car rolls over the larger one. At 85 km/h it flies more than 12 metres. Tyre forces are still computed in the horizontal plane, and the wheels have no individual suspension travel.

## Mediterranean vegetation

Rebuild the three pine variants with Blender 5.3 from the repository root.

```sh
blender --background --factory-startup --python-exit-code 1 --python scripts/blender/build_pines.py
```

The game loads the generated [pines.glb](public/models/pines.glb) and instances the models in sectors alongside procedural scrub and grass. The sun shadow map is static. Request a shadow update if the scenery or lighting changes at runtime.

## Road feedback

The chase camera samples the grade from 4 metres behind to 14 metres ahead. It lowers smoothly on climbs at a constant orbit radius. Gravel, tarmac and hills use seeded textures. Limestone textures cover the walls, rocks and steep cliff faces. Each tyre leaves marks according to slip and emits dust on loose ground or smoke during heavy slip on asphalt. A wheel on the grass, in either surface mode, throws denser, larger olive-brown dust even without slip, plus dark clods and grass bits that arc up and drop back. Across the shoulder the dust blends between gravel and grass with the grass fraction under that wheel. The car's windows hide the dust behind them, so none shows inside the cabin: an invisible copy of the glass writes depth just before the dust draws. Trails use bounded buffers: 1024 dust particles carry their colour in a vertex attribute and recycle the oldest first. Changing surfaces or restarting with Enter clears them.
