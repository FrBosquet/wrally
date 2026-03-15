// import { Car } from "./Car";
import { init } from "@dimforge/rapier3d-compat";
import { Cube } from "./Cube";
import { Light } from "./Light";
import { Plane } from "./Plane";
import { SceneManager } from "./SceneManager";
import "./style.css";

const canvas = document.querySelector<HTMLCanvasElement>("#webgl");


async function main() {
  await init();

  if (!canvas) throw new Error("Canvas not found");
  const sceneManager = new SceneManager(canvas);

  await sceneManager.register(new Plane());
  await sceneManager.register(new Light());
  await sceneManager.register(new Cube());
  // await sceneManager.register(new Car());

  const observeViewport = new ResizeObserver(() => {
    sceneManager.resize(window.innerWidth, window.innerHeight);
  });

  observeViewport.observe(window.document.body);

  const tick = () => {
    sceneManager.update();

    window.requestAnimationFrame(tick);
  };

  tick();
}

main();