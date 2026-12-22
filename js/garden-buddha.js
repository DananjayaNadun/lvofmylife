import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { buddhaGlb } from "./buddha-model-data.js";
import { terrainHeight, BUDDHA_X, BUDDHA_Z } from "./infinite-garden.js";

export function addBuddhaStatues(THREE, scene) {
  let mixer;
  // The left hillside, well apart from the Baby Hornet ridge.
  const x = BUDDHA_X, z = BUDDHA_Z;
  const site = new THREE.Group();
  site.position.set(x, terrainHeight(x, z) + .03, z);
  scene.add(site);
  const bytes = Uint8Array.from(atob(buddhaGlb), c => c.charCodeAt(0));
  new GLTFLoader().parse(bytes.buffer, "", gltf => {
    const model = gltf.scene;
    // Replace the slab with the cleared, graded hillside.
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    model.updateMatrixWorld(true);
    const statueBounds = new THREE.Box3();
    model.traverse(object => {
      if (!object.isMesh) return;
      if (/^pCube4/i.test(object.name)) object.visible = false;
      if (/budha|^Object_7/i.test(object.name)) statueBounds.union(new THREE.Box3().setFromObject(object));
    });
    const center = statueBounds.getCenter(new THREE.Vector3());
    const offset = new THREE.Group();
    offset.position.set(-center.x, -statueBounds.min.y, -center.z);
    offset.add(model);
    const display = new THREE.Group();
    display.add(offset);
    display.scale.setScalar(7.5 / Math.max(size.x, size.y, size.z));
    display.rotation.y = .65;
    model.traverse(object => {
      if (!object.isMesh) return;
      for (const material of (Array.isArray(object.material) ? object.material : [object.material])) {
        material.fog = false;
      }
    });
    site.add(display);
    if (gltf.animations.length) {
      mixer = new THREE.AnimationMixer(model);
      for (const clip of gltf.animations) mixer.clipAction(clip).play();
    }
  }, error => console.error("Could not load Buddha statues", error));
  return delta => mixer?.update(delta);
}
