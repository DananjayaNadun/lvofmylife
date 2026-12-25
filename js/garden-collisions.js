import { CAR_X, CAR_Z, SHIP_X, SHIP_Z } from "./infinite-garden.js";

// Footprints in the same orientations as the displayed models.
const obstacles=[
  [CAR_X,CAR_Z,2.55,1.25,-.22],
  [SHIP_X,SHIP_Z,2.9,2.55,.5],
].map(([x,z,rx,rz,angle])=>({x,z,rx,rz,c:Math.cos(angle),s:Math.sin(angle)}));

export function gardenBlocked(x,z) {
  const playerRadius=.28;
  return obstacles.some(o=>{
    const dx=x-o.x,dz=z-o.z;
    const localX=o.c*dx-o.s*dz,localZ=o.s*dx+o.c*dz;
    return (localX/(o.rx+playerRadius))**2+(localZ/(o.rz+playerRadius))**2<1;
  });
}
