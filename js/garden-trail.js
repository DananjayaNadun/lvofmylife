import { trailPoints } from "./garden-trail-route.js";
import { terrainHeight } from "./infinite-garden.js";
import { createPlantGeometry } from "../vendor/weedsjs/src/geometry.js";

export function addGardenTrail(THREE,scene) {
  let seed=18372;
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const vertices=[],colors=[],indices=[],edges=[];
  const dirt=new THREE.Color(0x816448), rut=new THREE.Color(0x654a34), verge=new THREE.Color(0x57613a);
  const color=new THREE.Color();
  trailPoints.forEach(([x,z],i)=>{
    const a=trailPoints[Math.max(0,i-1)],b=trailPoints[Math.min(trailPoints.length-1,i+1)];
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]),nx=-(b[1]-a[1])/len,nz=(b[0]-a[0])/len;
    const width=1.18+rand()*.12;
    const bands=[-1,-.83,-.65,-.42,-.25,0,.25,.42,.65,.83,1];
    bands.forEach((u,j)=>{
      const xx=x+nx*u*width,zz=z+nz*u*width;
      vertices.push(xx,terrainHeight(xx,zz)+.065,zz);
      color.copy(dirt).lerp(rut,Math.abs(u)>.35 && Math.abs(u)<.7?.8:0)
        .lerp(verge,Math.abs(u)>.8?.75:0).multiplyScalar(.87+rand()*.2);
      colors.push(color.r,color.g,color.b);
      if(i && j) {const k=i*bands.length+j;indices.push(k-bands.length-1,k-1,k,k-bands.length-1,k,k-bands.length);}
    });
    edges.push({x,z,nx,nz});
  });
  const geo=new THREE.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  scene.add(new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1})));
  const dummy=new THREE.Object3D(), stones=[];
  const plants=[[],[],[]];
  for(const {x,z,nx,nz} of edges) {
    for(let k=0;k<2;k++) {
      const u=(rand()-.5)*2.5,xx=x+nx*u,zz=z+nz*u;
      dummy.position.set(xx,terrainHeight(xx,zz)+.075,zz);
      dummy.rotation.set(rand(),rand()*6.28,rand());
      dummy.scale.set(.025+rand()*.07,.015+rand()*.035,.03+rand()*.07);
      dummy.updateMatrix();stones.push(dummy.matrix.clone());
      const side=k?1:-1,off=side*(1.6+rand()*.65),px=x+nx*off,pz=z+nz*off;
      dummy.position.set(px,terrainHeight(px,pz)-.025,pz);
      dummy.rotation.set(0,rand()*6.28,0);
      dummy.scale.setScalar(.35+rand()*.35);
      dummy.updateMatrix();plants[Math.floor(rand()*3)].push(dummy.matrix.clone());
    }
  }
  function batch(geometry,material,matrices) {
    const mesh=new THREE.InstancedMesh(geometry,material,matrices.length);
    matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));scene.add(mesh);
  }
  batch(new THREE.DodecahedronGeometry(1),new THREE.MeshStandardMaterial({color:0x796956,roughness:1}),stones);
  ["whiteClover","daisy","yarrow"].forEach((species,i)=>{
    batch(createPlantGeometry(species,{lod:"far",variant:0,maturity:.5,growth:1}),
      new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:1}),plants[i]);
  });
}
