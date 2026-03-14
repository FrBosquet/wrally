import type { Object3D, Object3DEventMap, Scene } from "three";
import { OBJLoader } from "three/examples/jsm/Addons.js";
import { SceneObject, type SceneObjectUpdateProps } from "./SceneObject";

export class Car extends SceneObject {
  protected objects: Object3D<Object3DEventMap>[] = [];

  loader = new OBJLoader();

  async load(scene: Scene) {
    console.log('loading car');
    const objFile = await this.loader.loadAsync('car.obj');
    console.log('car loaded', objFile);
    this.objects = [objFile];

    this.addToScene(scene);
  }

  update(props: SceneObjectUpdateProps) {
    const car = this.objects[0];

    if (!car) return;

    car.position.x = props.elapsedTime / 10;
  }
}