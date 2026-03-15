import { ColliderDesc, type RigidBody, RigidBodyDesc, type World } from "@dimforge/rapier3d-compat";
import { BoxGeometry, Mesh, MeshStandardMaterial } from "three";
import { SceneObject } from "./SceneObject";

export class Cube extends SceneObject {
  protected objects: [Mesh];
  private rigidBody!: RigidBody;

  constructor() {
    super();

    const cubeGeometry = new BoxGeometry(1, 1, 1);
    const cubeMaterial = new MeshStandardMaterial({ color: 0x88ff77, roughness: 0.4, metalness: 0.5 });
    const cube = new Mesh(cubeGeometry, cubeMaterial);
    cube.castShadow = true;

    this.objects = [cube];
  }

  addToWorld(world: World) {
    const rigidBodyDesc = RigidBodyDesc.dynamic()

    rigidBodyDesc.setTranslation(0, 3, 0);

    this.rigidBody = world.createRigidBody(rigidBodyDesc);

    const colliderDesc = ColliderDesc.cuboid(0.5, 0.5, 0.5);

    world.createCollider(colliderDesc, this.rigidBody);
  }

  override update(): void {
    const translation = this.rigidBody.translation();

    this.objects[0].position.set(translation.x, translation.y, translation.z);
  }
}