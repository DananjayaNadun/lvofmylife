import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { carFbx, carTexture } from "./free-car-data.js";
import { CAR_X, CAR_Z, terrainHeight } from "./infinite-garden.js";

export function addGardenCar(THREE, scene) {
  const site=new THREE.Group();
  const h=terrainHeight(CAR_X,CAR_Z);
  const dx=(terrainHeight(CAR_X+.2,CAR_Z)-terrainHeight(CAR_X-.2,CAR_Z))/.4;
  const dz=(terrainHeight(CAR_X,CAR_Z+.2)-terrainHeight(CAR_X,CAR_Z-.2))/.4;
  site.position.set(CAR_X,h+.015,CAR_Z);
  site.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(-dx,1,-dz).normalize());
  scene.add(site);

  const manager=new THREE.LoadingManager();
  manager.setURLModifier(url=>url.startsWith("data:") || url.startsWith("blob:") ? url : carTexture);
  const bytes=Uint8Array.from(atob(carFbx),c=>c.charCodeAt(0));
  try {
    const model=new FBXLoader(manager).parse(bytes.buffer,"");
    // The FBX includes a colorful promotional Text object beside the car.
    const labels=[];
    model.traverse(o=>{ if(/^text(?:[._\d]|$)/i.test(o.name) || /low[ _-]?poly[ _-]?car/i.test(o.name)) labels.push(o); });
    labels.forEach(o=>o.removeFromParent());
    const bounds=new THREE.Box3().setFromObject(model);
    const size=bounds.getSize(new THREE.Vector3());
    const center=bounds.getCenter(new THREE.Vector3());
    const texture=new THREE.TextureLoader().load(carTexture);
    texture.colorSpace=THREE.SRGBColorSpace;
    texture.flipY=true;
    texture.magFilter=THREE.NearestFilter;
    model.traverse(o=>{
      if(!o.isMesh) return;
      o.material=new THREE.MeshStandardMaterial({
        map:texture, color:0xffffff, roughness:.8, metalness:0, side:THREE.DoubleSide
      });
    });
    const centered=new THREE.Group(), offset=new THREE.Group();
    offset.position.set(-center.x,-bounds.min.y,-center.z);
    offset.add(model);
    centered.add(offset);
    centered.scale.setScalar(4.4/Math.max(size.x,size.z));
    centered.rotation.y=(size.z>size.x?Math.PI/2:0)-.22;
    site.add(centered);
  } catch(error) {
    console.error("Could not load garden car",error);
  }
}
