import type { Object3D, Scene } from "three";

export interface SceneObjectUpdateProps {
  elapsedTime: number;
}

export abstract class SceneObject {
  protected abstract objects: Object3D[];

  addToScene(scene: Scene) {
    scene.add(...this.objects);
  }

  async load(scene: Scene) {
    this.addToScene(scene);
  }

  update(_props: SceneObjectUpdateProps): void {
    // No-op; subclasses override when they need per-frame updates.
  }
}