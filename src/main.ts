import { Car } from "./Car";
import { Cube } from "./Cube";
import { Light } from "./Light";
import { Plane } from "./Plane";
import { SceneManager } from "./SceneManager";
import "./style.css";

const canvas = document.querySelector<HTMLCanvasElement>("#webgl");

if (!canvas) throw new Error("Canvas not found");

const sceneManager = new SceneManager(canvas);

sceneManager.register(new Plane());
sceneManager.register(new Light());
sceneManager.register(new Cube());
sceneManager.register(new Car());

const observeViewport = new ResizeObserver(() => {
  sceneManager.resize(window.innerWidth, window.innerHeight);
});

observeViewport.observe(window.document.body);

const tick = () => {
  sceneManager.update();

  window.requestAnimationFrame(tick);
}

tick();