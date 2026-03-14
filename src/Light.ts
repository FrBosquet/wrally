import { AmbientLight, DirectionalLight } from "three";
import { SceneObject } from "./SceneObject";

export class Light extends SceneObject {
  protected objects: Array<DirectionalLight | AmbientLight>;

  constructor() {
    super();

    const directionalLight = new DirectionalLight(0xffffff, 1.2);
    directionalLight.position.set(3, 5, 4);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.set(1024, 1024);
    directionalLight.shadow.camera.near = 0.5;
    directionalLight.shadow.camera.far = 15;
    directionalLight.shadow.camera.left = -5;
    directionalLight.shadow.camera.right = 5;
    directionalLight.shadow.camera.top = 5;
    directionalLight.shadow.camera.bottom = -5;

    const ambientLight = new AmbientLight(0xffffff, 0.2);

    this.objects = [directionalLight, ambientLight];
  }
}