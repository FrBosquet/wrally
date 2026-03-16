// import { Car } from "./Car";
import { init } from "@dimforge/rapier3d-compat";
import GUI from "lil-gui";
import { Vector3 } from "three";
import { Cube } from "./Cube";
import { Light } from "./Light";
import { Plane } from "./Plane";
import { SceneManager } from "./SceneManager";

import "./style.css";

const canvas = document.querySelector<HTMLCanvasElement>("#webgl");
const gui = new GUI();
gui.title("WRally physics Simulation");

async function main() {
  await init();

  if (!canvas) throw new Error("Canvas not found");
  const sceneManager = new SceneManager(canvas, gui);

  await sceneManager.register(new Plane(new Vector3(0, -3, 0)));
  await sceneManager.register(new Light());
  await sceneManager.register(new Cube({
    name: "Main cube",
    initialPosition: new Vector3(0, 3, 0),
    gui,
  }));
  await sceneManager.register(new Cube({
    name: "Second cube",
    initialPosition: new Vector3(-0.5, 5, 0.2),
    gui,
  }));
  // await sceneManager.register(new Car());

  const observeViewport = new ResizeObserver(() => {
    sceneManager.resize(window.innerWidth, window.innerHeight);
  });

  observeViewport.observe(window.document.body);

  window.addEventListener('click', async (event) => {
    sceneManager.handleClick(event);
  });

  const tick = () => {
    sceneManager.update();

    window.requestAnimationFrame(tick);
  };

  tick();
}

main();