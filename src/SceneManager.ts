import { World } from "@dimforge/rapier3d-compat";
import { PCFShadowMap, PerspectiveCamera, Scene, Timer, Vector3, WebGLRenderer } from "three";
import { OrbitControls } from "./lib/controls";
import type { SceneObject } from "./SceneObject";

export class SceneManager {
  private timer = new Timer();
  private scene = new Scene();
  private camera;
  private orbitControls: OrbitControls;
  private renderer;
  private objects: SceneObject[] = [];
  private world: World;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;

    this.camera = new PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    this.camera.position.z = 5;
    this.scene.add(this.camera);

    this.orbitControls = new OrbitControls(this.camera, canvas);
    this.orbitControls.enableDamping = true;

    const gravity = new Vector3(0, -9.81, 0);
    this.world = new World(gravity);
  }

  update() {
    this.timer.update();
    this.world.step();
    this.orbitControls.update();

    const elapsedTime = this.timer.getElapsed();
    this.objects.forEach(object => { object.update({ elapsedTime }) });

    this.renderer.render(this.scene, this.camera);
  }

  resize(width: number, height: number) {
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.update();
  }

  async register(object: SceneObject) {
    await object.load(this.scene, this.world);
    this.objects.push(object);
  }
}