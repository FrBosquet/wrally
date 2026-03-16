import { World } from "@dimforge/rapier3d-compat";
import type GUI from "lil-gui";
import { PCFShadowMap, PerspectiveCamera, Scene, Timer, Vector2, Vector3, WebGLRenderer } from "three";
import { Cube } from "./Cube";
import { OrbitControls } from "./lib/controls";
import type { SceneObject } from "./SceneObject";
export class SceneManager {
  private timer = new Timer();
  private scene = new Scene();
  public camera;
  private orbitControls: OrbitControls;
  private static readonly CAMERA_STATE_KEY = "orbitCameraState";
  private renderer;
  private objects: SceneObject[] = [];
  private world: World;
  private gui: GUI;

  constructor(canvas: HTMLCanvasElement, gui: GUI) {
    this.gui = gui;
    this.renderer = new WebGLRenderer({ canvas });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;

    this.camera = new PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    this.camera.position.z = 5;
    this.scene.add(this.camera);

    this.orbitControls = new OrbitControls(this.camera, canvas);
    this.orbitControls.enableDamping = true;

    this.restoreCameraState();

    this.orbitControls.addEventListener("end", () => {
      this.saveCameraState();
    });

    const gravity = new Vector3(0, -9.81, 0);
    this.world = new World(gravity);
  }

  private saveCameraState() {
    try {
      const state = {
        position: this.camera.position.toArray(),
        target: this.orbitControls.target.toArray(),
      };
      localStorage.setItem(SceneManager.CAMERA_STATE_KEY, JSON.stringify(state));
    } catch (error) {
      console.warn("Failed to save camera state", error);
    }
  }

  private restoreCameraState() {
    try {
      const stored = localStorage.getItem(SceneManager.CAMERA_STATE_KEY);
      if (!stored) return;

      const parsed = JSON.parse(stored) as {
        position?: number[];
        target?: number[];
      };

      if (Array.isArray(parsed.position) && parsed.position.length === 3) {
        this.camera.position.fromArray(parsed.position);
      }

      if (Array.isArray(parsed.target) && parsed.target.length === 3) {
        this.orbitControls.target.fromArray(parsed.target);
      }

      this.camera.updateProjectionMatrix();
      this.orbitControls.update();
    } catch (error) {
      console.warn("Failed to restore camera state", error);
    }
  }

  handleClick(event: MouseEvent) {
    const mouse = new Vector2(
      (event.clientX / window.innerWidth) * 2 - 1,
      -(event.clientY / window.innerHeight) * 2 + 1,
    );

    const vector = new Vector3(mouse.x, mouse.y, 0.5)
      .unproject(this.camera)
      .sub(this.camera.position)
      .normalize()
      .multiplyScalar(10);

    const initialSpeed = vector.clone();
    const initialPosition = vector.clone().add(this.camera.position);

    const cube = new Cube({
      name: "Click cube",
      initialPosition,
      initialSpeed,
      gui: this.gui,
    });

    this.register(cube);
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