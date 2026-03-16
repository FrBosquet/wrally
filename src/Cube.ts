import { ColliderDesc, type RigidBody, RigidBodyDesc, type World } from "@dimforge/rapier3d-compat";
import { BoxGeometry, Mesh, MeshStandardMaterial, type Vector3 } from "three";
import { SceneObject } from "./SceneObject";

export class Cube extends SceneObject {
  protected objects: [Mesh];
  private rigidBody!: RigidBody;
  protected initialPosition: Vector3;

  constructor(initialPosition: Vector3) {
    super();

    const cubeGeometry = new BoxGeometry(1, 1, 1);
    const cubeMaterial = new MeshStandardMaterial({ color: 0x88ff77, roughness: 0.4, metalness: 0.5 });
    const cube = new Mesh(cubeGeometry, cubeMaterial);
    cube.castShadow = true;

    this.objects = [cube];
    this.initialPosition = initialPosition;
  }

  addToWorld(world: World) {
    const rigidBodyDesc = RigidBodyDesc.dynamic()

    const { x, y, z } = this.initialPosition;
    rigidBodyDesc.setTranslation(x, y, z);

    this.rigidBody = world.createRigidBody(rigidBodyDesc);

    const colliderDesc = ColliderDesc.cuboid(0.5, 0.5, 0.5);

    world.createCollider(colliderDesc, this.rigidBody);
  }

  override update(): void {
    const translation = this.rigidBody.translation();
    const rotation = this.rigidBody.rotation();

    this.objects[0].position.set(translation.x, translation.y, translation.z);
    this.objects[0].quaternion.copy(rotation);
  }
}