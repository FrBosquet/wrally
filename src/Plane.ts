import { ColliderDesc, type World } from "@dimforge/rapier3d-compat";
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

    this.objects = [plane];
  }

  addToWorld(world: World) {
    const HALF_HEIGHT = 0.1;

    const groundColliderDesc = ColliderDesc.cuboid(10, HALF_HEIGHT, 10);
    groundColliderDesc.setTranslation(0, -3, 0);
    world.createCollider(groundColliderDesc)

    const { x, y, z } = groundColliderDesc.translation;
    this.objects[0].position.set(x, y + HALF_HEIGHT, z);
  }
}