import type { Object3D, Object3DEventMap, Scene } from "three";
import { MTLLoader, OBJLoader } from "three/examples/jsm/Addons.js";
import { SceneObject, type SceneObjectUpdateProps } from "./SceneObject";

export class Car extends SceneObject {
  protected objects: Object3D<Object3DEventMap>[] = [];

  private objLoader = new OBJLoader();
  private mtlLoader = new MTLLoader();

  async load(scene: Scene) {
    console.log("loading car");
    // Load MTL first so OBJ gets the red material from Blender
    const materials = await this.mtlLoader.loadAsync("/car.mtl");
    materials.preload();
    this.objLoader.setMaterials(materials);

    const objFile = await this.objLoader.loadAsync("/car.obj");
    console.log("car loaded", objFile);
    this.objects = [objFile];

    this.addToScene(scene);
  }

  update(props: SceneObjectUpdateProps) {
    const car = this.objects[0];

    if (!car) return;

    car.position.x = props.elapsedTime / 10;
  }
}