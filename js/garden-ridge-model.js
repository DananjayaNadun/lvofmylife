import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { hornetGlb } from "./hornet-model-data.js";
import { terrainHeight } from "./infinite-garden.js";

export function addRidgeModel(THREE,scene) {
  const x=-7, z=1;
  const site=new THREE.Group();
  site.position.set(x,terrainHeight(x,z)+.025,z);
  scene.add(site);
  const bytes=Uint8Array.from(atob(hornetGlb),c=>c.charCodeAt(0));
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
    display.scale.setScalar(.7/Math.max(size.x,size.y,size.z));
    // Turn the face toward the garden's starting viewpoint.
    display.rotation.y=Math.atan2(-x,11.5-z);
    // The small decoration sits directly on the meadow.
    model.traverse(o=>{
      if(!o.isMesh) return;
      for(const material of (Array.isArray(o.material)?o.material:[o.material])) {
        material.fog=true;
      }
    });
    site.add(display);
  },error=>console.error("Could not load ridge model",error));
}
