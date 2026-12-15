# Wrally browser demo

Build an original single-player Mediterranean arcade rally game with Three.js, TypeScript and Vite. Start with desktop keyboard controls. See [the approved art direction](concepts/README.md) and [concept 04](concepts/04-high-chase.png). Judge handling and visibility in motion before spending time on art.

## 1. Playable greybox

- Create a minimal project with reproducible install, dev and production build commands. Keep runtime dependencies small.
- Generate a continuous gravel stage from a spline with straights, linked bends and a tight turn. Give the player readable edges, roadside speed cues and a clear start and finish or lap line.
- Use a boxy placeholder with four wheels and a contrasting roof stripe. Follow high from behind as in 04. Smooth camera rotation independently of abrupt changes in yaw so slides leave the road ahead visible.
- Support arrows and WASD, braking, reverse, space for handbrake and R for recovery. Show controls and speed. Allow repeated runs.
- Verify build, launch and drive in a browser. Check bends, sliding, recovery and resizing. Record any untested behavior.

## 2. Handling

Start with fixed-step arcade dynamics in the greybox. Separate simulation from rendering. Tune acceleration, braking, lateral grip, surface changes and controllable oversteer. Add a configuration model incrementally for mass, chassis and wheelbase, suspension geometry and damping, engine torque, gearing and tyres. Test how each change affects driving. Review feel with the player before detailed art.

## 3. Vehicle

Generate a rugged, clean PS2-era rally car with separate wheels. Use reproducible Python scripts under scripts/blender and export GLB. Keep Blender local and headless. Use small Workbench or Eevee previews, no Cycles or GUI automation. Limit each asset to a first pass and two visual revisions before review. Reuse meshes and materials. Avoid extra image generation unless needed.

## 4. Coast

Build terrain and roads procedurally in Three.js. Add 3–5 Blender pine variants, procedural rocks, instanced stone walls, billboard scrub and a simple sea shader. Protect sightlines on bends.

## 5. Polish and profile

Add warm directional light, pine shadows, restrained dust and engine and surface sounds. Profile on desktop and aim for 60 FPS. Starting budgets in triangles are 3,000–5,000 per car, 300–600 per pine and 30–80 per rock. Start with 256–512 px environment textures and a 1024 px car texture. Adjust based on measurements.

## First handoff

Deliver phase 1 with enough handling from phase 2 to evaluate a slide and recovery. Stop before final assets. Document controls, checks and remaining work. Keep repository text in English and game UI in Spanish.
