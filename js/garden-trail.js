import { trailPoints } from "./garden-trail-route.js";
import { terrainHeight } from "./infinite-garden.js";
import { createPlantGeometry } from "../vendor/weedsjs/src/geometry.js";

export function addGardenTrail(THREE,scene) {
  let seed=18372;
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const vertices=[],colors=[],indices=[],edges=[],edgeValues=[];
  const dirt=new THREE.Color(0x816448), rut=new THREE.Color(0x654a34), verge=new THREE.Color(0x57613a);
  const color=new THREE.Color();
  trailPoints.forEach(([x,z],i)=>{
    const a=trailPoints[Math.max(0,i-1)],b=trailPoints[Math.min(trailPoints.length-1,i+1)];
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]),nx=-(b[1]-a[1])/len,nz=(b[0]-a[0])/len;
    const width=1.43+.12*Math.sin(i*.39)+.07*Math.sin(i*1.71);
    const bands=[-1,-.83,-.65,-.42,-.25,0,.25,.42,.65,.83,1];
    bands.forEach((u,j)=>{
      const xx=x+nx*u*width,zz=z+nz*u*width;
      vertices.push(xx,terrainHeight(xx,zz)+.045,zz);
      edgeValues.push(Math.abs(u));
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
  geo.setAttribute("edgeAmount",new THREE.Float32BufferAttribute(edgeValues,1));
  geo.computeVertexNormals();
  const soil=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1});
  soil.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace("#include <common>","#include <common>\nvarying vec2 vSoil; attribute float edgeAmount; varying float vEdge;")
      .replace("#include <begin_vertex>","#include <begin_vertex>\nvSoil=position.xz; vEdge=edgeAmount;");
    shader.fragmentShader=shader.fragmentShader.replace("#include <common>",`#include <common>
      varying vec2 vSoil; varying float vEdge;
      float soilHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float soilNoise(vec2 p){
        vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(soilHash(i),soilHash(i+vec2(1,0)),f.x),
          mix(soilHash(i+vec2(0,1)),soilHash(i+vec2(1,1)),f.x),f.y);
      }`)
      .replace("#include <color_fragment>",`#include <color_fragment>
        float distanceFade=1.0-smoothstep(15.0,45.0,distance(cameraPosition.xz,vSoil));
        float patches=soilNoise(vSoil*2.7)*.6+soilNoise(vSoil*8.0)*.4;
        float grit=soilNoise(vSoil*65.0);
        float breakup=soilNoise(vSoil*11.0)*.55+soilNoise(vSoil*3.1)*.45;
        if(vEdge > .67 + breakup*.34) discard;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.065,.095,.028),
          smoothstep(.62,.98,vEdge)*(.35+breakup*.45));
        diffuseColor.rgb *= .76+patches*.42+distanceFade*(grit-.5)*.38;
      `);
  };
  scene.add(new THREE.Mesh(geo,soil));
  const dummy=new THREE.Object3D(), stones=[];
  const plants=[[],[],[]];
  for(const {x,z,nx,nz} of edges) {
    for(let k=0;k<5;k++) {
      const u=(rand()-.5)*2.5,xx=x+nx*u,zz=z+nz*u;
      dummy.position.set(xx,terrainHeight(xx,zz)+.075,zz);
      dummy.rotation.set(rand(),rand()*6.28,rand());
      const pebble=.008+rand()**3*.045;
      dummy.scale.set(pebble*(.8+rand()),pebble*.42,pebble*(.8+rand()));
      dummy.updateMatrix();stones.push(dummy.matrix.clone());
      if(k>1) continue;
      const side=k?1:-1,off=side*(1.05+rand()*1.05),px=x+nx*off,pz=z+nz*off;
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
