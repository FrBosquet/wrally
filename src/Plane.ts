import { Mesh, MeshStandardMaterial, PlaneGeometry } from "three";
import { SceneObject } from "./SceneObject";

export class Plane extends SceneObject {
  protected objects: Array<Mesh>;

  constructor() {
    super();

    const planeGeometry = new PlaneGeometry(10, 10);
    const planeMaterial = new MeshStandardMaterial({ color: 0x888888, roughness: 0.4, metalness: 0.5 });
    const plane = new Mesh(planeGeometry, planeMaterial);
    plane.receiveShadow = true;
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = -0.5;

    this.objects = [plane];
  }
}