import { ColliderDesc, type World } from "@dimforge/rapier3d-compat";
import { Mesh, MeshStandardMaterial, PlaneGeometry, type Vector3 } from "three";
import { SceneObject } from "./SceneObject";

export class Plane extends SceneObject {
  protected objects: Array<Mesh>;
  protected initialPosition: Vector3;

  constructor(initialPosition: Vector3) {
    super();

    const planeGeometry = new PlaneGeometry(10, 10);
    const planeMaterial = new MeshStandardMaterial({ color: 0x888888, roughness: 0.4, metalness: 0.5 });
    const plane = new Mesh(planeGeometry, planeMaterial);
    plane.receiveShadow = true;
    plane.rotation.x = -Math.PI / 2;

    this.objects = [plane];
    this.initialPosition = initialPosition;
  }

  addToWorld(world: World) {
    const HALF_HEIGHT = 0.1;

    const groundColliderDesc = ColliderDesc.cuboid(10, HALF_HEIGHT, 10);
    const { x, y, z } = this.initialPosition;
    groundColliderDesc.setTranslation(x, y, z);
    world.createCollider(groundColliderDesc)

    this.objects[0].position.set(x, y + HALF_HEIGHT, z);
  }
}