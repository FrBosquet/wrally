import { ColliderDesc, type RigidBody, RigidBodyDesc, type World } from "@dimforge/rapier3d-compat";
import type GUI from "lil-gui";
import { BoxGeometry, type Color, Mesh, MeshStandardMaterial, Vector3 } from "three";
import { SceneObject } from "./SceneObject";

type Props = {
  name: string;
  initialPosition: Vector3;
  initialSpeed?: Vector3;
  gui: GUI;
}

export class Cube extends SceneObject {
  protected objects: [Mesh];
  protected initialPosition: Vector3;
  private rigidBody!: RigidBody;
  private gui: GUI;
  private initialSpeed: Vector3;

  constructor({
    name,
    initialPosition = new Vector3(0, 0, 0),
    initialSpeed = new Vector3(0, 0, 0),
    gui,
  }: Props) {
    super();

    const cubeGeometry = new BoxGeometry(1, 1, 1);
    const cubeMaterial = new MeshStandardMaterial({ color: 0x88ff77, roughness: 0.4, metalness: 0.5 });
    const cube = new Mesh(cubeGeometry, cubeMaterial);
    cube.castShadow = true;

    this.objects = [cube];
    this.initialPosition = initialPosition;
    this.initialSpeed = initialSpeed;
    this.gui = gui;

    this.gui
      .addColor({ color: 0x88ff77 }, 'color')
      .name(`${name} color`)
      .onChange((v: Color) => {
        cubeMaterial.color.set(v);
      });

  }

  addToWorld(world: World) {
    const iS = this.initialSpeed;
    const rigidBodyDesc = RigidBodyDesc
      .dynamic()
      .setLinvel(iS.x, iS.y, iS.z);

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