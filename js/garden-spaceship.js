import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { spaceshipGlb } from "./spaceship-model-data.js";
import { terrainHeight, SHIP_X, SHIP_Z } from "./infinite-garden.js";

export function addGardenSpaceship(THREE, scene) {
  const x=SHIP_X, z=SHIP_Z;
  const dx=(terrainHeight(x+.2,z)-terrainHeight(x-.2,z))/.4;
  const dz=(terrainHeight(x,z+.2)-terrainHeight(x,z-.2))/.4;
  const site=new THREE.Group();
  site.position.set(x,terrainHeight(x,z)+.05,z);
  site.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(-dx,1,-dz).normalize());
  scene.add(site);
  const bytes=Uint8Array.from(atob(spaceshipGlb),c=>c.charCodeAt(0));
  new GLTFLoader().parse(bytes.buffer,"",gltf=>{
    const model=gltf.scene;
    const bounds=new THREE.Box3().setFromObject(model);
    const size=bounds.getSize(new THREE.Vector3());
    const center=bounds.getCenter(new THREE.Vector3());
    const offset=new THREE.Group();
    offset.position.set(-center.x,-bounds.min.y,-center.z);
    offset.add(model);
    const display=new THREE.Group();
    display.add(offset);
    display.scale.setScalar(5.5/Math.max(size.x,size.z));
    display.rotation.y=.5;
    site.add(display);
  },error=>console.error("Could not load garden spaceship",error));
}
