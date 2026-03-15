import type { World } from "@dimforge/rapier3d-compat";
import type { Object3D, Scene } from "three";

export interface SceneObjectUpdateProps {
  elapsedTime: number;
}

export abstract class SceneObject {
  protected abstract objects: Object3D[];

  addToScene(scene: Scene) {
    scene.add(...this.objects);
  }

  addToWorld(_world: World) {
    // No-op; subclasses override when they need to add to the world.
  }

  async load(scene: Scene, world: World) {
    this.addToScene(scene);
    this.addToWorld(world);
  }

  update(_props: SceneObjectUpdateProps): void {
    // No-op; subclasses override when they need per-frame updates.
  }
}