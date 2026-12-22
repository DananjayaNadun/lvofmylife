import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { roverGlb } from "./rover-model-data.js";
import { terrainHeight } from "./infinite-garden.js";

export const ROVER_X = -3.7, ROVER_Z = -1.8;

export function addGardenRover(THREE, scene) {
  const x = ROVER_X, z = ROVER_Z;
  const dx = (terrainHeight(x+.2,z)-terrainHeight(x-.2,z))/.4;
  const dz = (terrainHeight(x,z+.2)-terrainHeight(x,z-.2))/.4;
  const site = new THREE.Group();
  site.position.set(x,terrainHeight(x,z)+.015,z);
  site.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(-dx,1,-dz).normalize());
  scene.add(site);
  const bytes = Uint8Array.from(atob(roverGlb), c => c.charCodeAt(0));
  new GLTFLoader().parse(bytes.buffer,"",gltf => {
    const model = gltf.scene;
    // The meadow has no environment map for metallic reflections.
    model.traverse(object => {
      if (!object.isMesh) return;
      for (const material of (Array.isArray(object.material) ? object.material : [object.material])) {
        if (material.isMeshStandardMaterial) {
          material.metalness = Math.min(material.metalness, .15);
          material.roughness = Math.max(material.roughness, .48);
        }
      }
    });
    const bounds = new THREE.Box3().setFromObject(model);
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    const offset = new THREE.Group();
    offset.position.set(-center.x,-bounds.min.y,-center.z);
    offset.add(model);
    const display = new THREE.Group();
    display.add(offset);
    display.scale.setScalar(4.98 / Math.max(size.x,size.z));
    display.rotation.y = -.22;
    site.add(display);
  },error => console.error("Could not load garden rover",error));
}
