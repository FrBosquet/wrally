import { BoxGeometry, Mesh, MeshStandardMaterial } from "three";
import { SceneObject, type SceneObjectUpdateProps } from "./SceneObject";

export class Cube extends SceneObject {
  protected objects: [Mesh];

  constructor() {
    super();

    const cubeGeometry = new BoxGeometry(1, 1, 1);
    const cubeMaterial = new MeshStandardMaterial({ color: 0x88ff77, roughness: 0.4, metalness: 0.5 });
    const cube = new Mesh(cubeGeometry, cubeMaterial);
    cube.castShadow = true;

    this.objects = [cube];
  }

  override update(props: SceneObjectUpdateProps): void {
    const cube = this.objects[0];
    cube.rotation.y = props.elapsedTime;
  }
}