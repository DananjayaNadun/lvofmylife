import { plantCatalog, createPlantGeometry } from "../vendor/weedsjs/src/geometry.js";
import { trailDistance } from "./garden-trail-route.js";

// Flowering terrestrial species and pond flowers from the WeedsJS catalog.
const flowers = [
  "greatBurnet","brownKnapweed","redClover","oxeyeDaisy","grapeHyacinth",
  "trailingPelargonium","uprightGeranium","nasturtium","lavender","calendula",
  "dahlia","shrubRose","wildGarlic","woodAnemone","whiteClover","daisy",
  "dandelion","wildCarrot","chicory","bugloss","mullein","yarrow","poppy",
  "cornflower","chamomile","hollyhock","sage","thistle","teasel","sunflower",
  "flax","buckwheat","clematis","honeysuckle","climbingRose","stonecrop",
  "yellowIris","marshMarigold","floweringRush","arrowhead","waterCrowfoot",
  "whiteWaterLily","yellowPondLily","frogbit"
];
const aquatic = new Set(["whiteWaterLily","yellowPondLily","frogbit","waterCrowfoot"]);
const shore = new Set(["yellowIris","marshMarigold","floweringRush","arrowhead"]);
export const CAR_X=2.0, CAR_Z=-0.5;
export const BUDDHA_X=-140, BUDDHA_Z=-95;
export const SHIP_X=-128, SHIP_Z=-109;
const templeClearing=(x,z)=>Math.hypot(x-BUDDHA_X,z-BUDDHA_Z)<5.8 || Math.hypot(x-SHIP_X,z-SHIP_Z)<3.3;
const carClearing=(x,z)=>Math.hypot(x-CAR_X,z-CAR_Z)<3.7 || Math.hypot(x+3.7,z+1.8)<3.2;
const smooth = (a,b,x) => { const t=Math.max(0,Math.min(1,(x-a)/(b-a))); return t*t*(3-2*t); };
function hash(x,z) {
  let n = Math.imul(x,374761393) + Math.imul(z,668265263);
  n = Math.imul(n ^ (n >>> 13),1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function noise(x,z) {
  const i=Math.floor(x), j=Math.floor(z);
  let u=x-i,v=z-j; u=u*u*(3-2*u); v=v*v*(3-2*v);
  return (hash(i,j)*(1-u)+hash(i+1,j)*u)*(1-v)
    +(hash(i,j+1)*(1-u)+hash(i+1,j+1)*u)*v;
}
function pondDistance(x,z) {
  // Preserve the original starting pond as the only depression.
  const cx=(hash(52,0)-.5)*30, cz=-22+(hash(0,91)-.5)*30;
  const rx=8+hash(9,19)*7, rz=7+hash(-17,8)*6;
  return Math.hypot((x-cx)/rx,(z-cz)/rz);
}
function naturalTerrainHeight(x,z) {
  const hills=1.5+noise(x*.021,z*.021)*4+noise(x*.045+9,z*.045)*1.4;
  const mountain=smooth(.43,.78,noise(x*.007+32,z*.007-12));
  const ridge=.53+noise(x*.025,z*.025+70)*.34+noise(x*.065+14,z*.065)*.13;
  const h=hills+mountain*ridge*35;
  const p=pondDistance(x,z);
  const blend=smooth(.55,1.2,p);
  return -2.2*(1-blend)+h*blend;
}
export function terrainHeight(x,z) {
  const natural=naturalTerrainHeight(x,z);
  const dx=x-BUDDHA_X, dz=z-BUDDHA_Z;
  const distance=Math.hypot(dx,dz);
  if(distance>=9) return natural;
  // Grade the hillside to support the original stairway and statue layout.
  const forward=dx*Math.sin(.65)+dz*Math.cos(.65);
  const grade=naturalTerrainHeight(BUDDHA_X,BUDDHA_Z)-Math.max(-3,Math.min(4,forward))*.33;
  const blend=smooth(5.8,9,distance);
  return grade*(1-blend)+natural*blend;
}
export function createInfiniteLandscape(THREE, scene) {
  const SIZE=48, RADIUS=4, PLANT_RADIUS=2;
  const tiles=new Map(), templates=new Map(), queue=[];
  const climbers=["climbingRose","honeysuckle","clematis"];
  const available=flowers.filter(s=>plantCatalog[s] && !climbers.includes(s));
  const meadowBlooms=["poppy","cornflower","chamomile","daisy","dandelion","lavender",
    "calendula","dahlia","oxeyeDaisy","grapeHyacinth","whiteClover","yarrow"]
    .filter(s=>plantCatalog[s]);
  const terrainMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,side:THREE.DoubleSide});
  terrainMat.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace("#include <common>",
      "#include <common>\nvarying vec3 vMeadowWorld;")
      .replace("#include <begin_vertex>",
      "#include <begin_vertex>\nvMeadowWorld=(modelMatrix*vec4(position,1.0)).xyz;");
    shader.fragmentShader=shader.fragmentShader.replace("#include <common>",
      "#include <common>\nvarying vec3 vMeadowWorld;\n"+
      "float turfHash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }\n"+
      "float meadowGrain(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); "+
      "return mix(mix(turfHash(i),turfHash(i+vec2(1,0)),f.x),"+
      "mix(turfHash(i+vec2(0,1)),turfHash(i+vec2(1,1)),f.x),f.y); }")
      .replace("#include <color_fragment>",
      "#include <color_fragment>\n"+
      "vec2 turf=vMeadowWorld.xz*38.0; float grain=meadowGrain(turf);\n"+
      "float nearTurf=1.0-smoothstep(12.0,42.0,distance(cameraPosition,vMeadowWorld));\n"+
      "diffuseColor.rgb *= mix(1.0,0.86+grain*.28,nearTurf*.7);");
  };
  const waterMat=new THREE.MeshStandardMaterial({color:0x398f9b,roughness:.23,
    metalness:.35,transparent:true,opacity:.87,side:THREE.DoubleSide});
  const plantMat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,
    roughness:.78});
  const wind={value:0};
  const glow={value:0};
  waterMat.onBeforeCompile = shader => {
    shader.uniforms.uWaterTime=wind;
    shader.vertexShader=shader.vertexShader.replace("#include <common>",
      "#include <common>\nvarying vec2 vWaterXZ;")
      .replace("#include <begin_vertex>",
      "#include <begin_vertex>\nvWaterXZ=(modelMatrix*vec4(position,1.0)).xz;");
    shader.fragmentShader=shader.fragmentShader.replace("#include <common>",
      "#include <common>\nvarying vec2 vWaterXZ;\nuniform float uWaterTime;")
      .replace("#include <color_fragment>",
      "#include <color_fragment>\nfloat ripple=sin(vWaterXZ.x*2.1+vWaterXZ.y*3.4+uWaterTime*1.3)*sin(vWaterXZ.y*2.6-uWaterTime*.8);\ndiffuseColor.rgb *= .93 + .12*ripple;");
  };
  plantMat.onBeforeCompile = shader => {
    shader.uniforms.uGardenTime=wind;
    shader.uniforms.uFlowerGlow=glow;
    shader.fragmentShader=shader.fragmentShader.replace("#include <common>",
      "#include <common>\nuniform float uFlowerGlow;")
      .replace("#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\nfloat bloomTint=max(0.0,max(vColor.r,vColor.b)-vColor.g*1.08);\ntotalEmissiveRadiance += vColor.rgb * uFlowerGlow * smoothstep(0.015,0.18,bloomTint);");
    shader.vertexShader=shader.vertexShader.replace("#include <common>",
      "#include <common>\nuniform float uGardenTime;")
      .replace("#include <begin_vertex>",
      "#include <begin_vertex>\n#ifdef USE_INSTANCING\n"+
      "float sway = sin(uGardenTime*1.4 + instanceMatrix[3].x*.38 + instanceMatrix[3].z*.26);\n"+
      "transformed.x += sway * .028 * max(position.y,0.0) * max(position.y,0.0);\n#endif");
  };
  const grassGeo=new THREE.BufferGeometry();
  const grassVertices=[], grassColors=[];
  for(let i=0;i<5;i++) {
    const a=i*2.39996, dx=Math.cos(a), dz=Math.sin(a);
    const x=dx*.045,z=dz*.045, h=.15+(i%3)*.043;
    grassVertices.push(x-dz*.014,0,z+dx*.014, x+dz*.014,0,z-dx*.014,
      x+dx*.055,h,z+dz*.055);
    grassColors.push(.09,.18,.055,.09,.18,.055,.31,.49,.14);
  }
  grassGeo.setAttribute("position",new THREE.Float32BufferAttribute(grassVertices,3));
  grassGeo.setAttribute("color",new THREE.Float32BufferAttribute(grassColors,3));
  grassGeo.computeVertexNormals();
  const grassMat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:1});
  const waterGeo=new THREE.PlaneGeometry(SIZE,SIZE);
  waterGeo.rotateX(-Math.PI/2);
  const dummy=new THREE.Object3D();
  const low=new THREE.Color(0x324f2c), high=new THREE.Color(0x647b47);
  const rock=new THREE.Color(0x77736b), sand=new THREE.Color(0x93805a), c=new THREE.Color();
  const templeMoss=new THREE.Color(0x365531);
  function template(species,lod,variant=0) {
    const key=species+":"+lod+":"+variant;
    // Peak bloom occurs around mid-maturity in WeedsJS. Mature seed heads
    // replace petals late in the plant lifecycle.
    if(!templates.has(key)) templates.set(key,createPlantGeometry(species,{lod,variant,maturity:.50,growth:1}));
    return templates.get(key);
  }
  function build(ix,iz,withPlants,detail,existing=null) {
    const x0=ix*SIZE,z0=iz*SIZE;
    let state=(hash(ix+719,iz-83)*4294967296)>>>0;
    const rand=()=>{ state=(Math.imul(state,1664525)+1013904223)>>>0; return state/4294967296; };
    const group=existing ? existing.group : new THREE.Group();
    const geo=existing ? existing.geo : new THREE.PlaneGeometry(SIZE,SIZE,32,32);
    if(!existing) {
    geo.rotateX(-Math.PI/2);
    const pos=geo.attributes.position, colors=new Float32Array(pos.count*3);
    for(let i=0;i<pos.count;i++) {
      const x=x0+SIZE/2+pos.getX(i),z=z0+SIZE/2+pos.getZ(i),h=terrainHeight(x,z);
      pos.setY(i,h);
      c.copy(low).lerp(high,noise(x*.10,z*.10)*.65+smooth(5,15,h)*.35);
      c.lerp(rock,smooth(15,30,h)*.8);
      c.lerp(sand,1-smooth(.1,1.4,h));
      c.lerp(templeMoss, .85*(1-smooth(4.5,8,Math.hypot(x-BUDDHA_X,z-BUDDHA_Z))));
      c.toArray(colors,i*3);
    }
    geo.setAttribute("color",new THREE.BufferAttribute(colors,3));
    geo.computeVertexNormals();
    const land=new THREE.Mesh(geo,terrainMat);
    land.position.set(x0+SIZE/2,0,z0+SIZE/2);
    group.add(land);
    const water=new THREE.Mesh(waterGeo,waterMat);
    water.position.set(x0+SIZE/2,0,z0+SIZE/2);
    group.add(water);
    }
    if(withPlants) {
      const batches=new Map(), grass=[];
      // Each patch mixes a handful of species. The hash makes all species
      // recur across the landscape, including after revisiting a tile.
      const base=Math.floor(hash(ix+32,iz+71)*available.length);
      const patchSpecies=[
        ...Array.from({length:5},(_,i)=>meadowBlooms[(base+i*5)%meadowBlooms.length]),
        ...Array.from({length:7},(_,i)=>available[(base+i*9)%available.length])
      ];
      for(let i=0;i<2400;i++) {
        const x=x0+rand()*SIZE,z=z0+rand()*SIZE,h=terrainHeight(x,z);
        if(carClearing(x,z) || templeClearing(x,z) || trailDistance(x,z)<1.55) continue;
        // Neighboring plants share a habitat while individual varieties vary.
        const patch=noise(x*.075+17,z*.075-8);
        const speciesIndex=rand()<.55 ? Math.min(11,Math.floor(patch*12)) : Math.floor(rand()*12);
        let species=patchSpecies[speciesIndex];
        // Arching climbers occur as occasional specimens, never as meadow colonies.
        if(i<2 && hash(ix+97,iz-34)<.12) {
          species=climbers[Math.floor(hash(ix+23,iz+56)*climbers.length)];
        }
        if(h<.12) {
          if(rand()>.44) continue;
          species=["whiteWaterLily","yellowPondLily","frogbit","waterCrowfoot"][Math.floor(rand()*4)];
        } else if(h<1.25 && rand()<.55) {
          species=["yellowIris","marshMarigold","floweringRush","arrowhead"][Math.floor(rand()*4)];
        }
        if(aquatic.has(species) && h>=0 || shore.has(species) && h>2.5) continue;
        const variants=plantCatalog[species].variants || 1;
        const variant=detail ? Math.floor(rand()*variants) : Math.floor(rand()*Math.min(2,variants));
        const batchKey=species+":"+variant;
        if(!batches.has(batchKey)) batches.set(batchKey,{species,variant,matrices:[]});
        dummy.position.set(x,aquatic.has(species)?0.025:h-.045,z);
        dummy.rotation.set(0,rand()*Math.PI*2,0);
        const nominal=plantCatalog[species].height || .7;
        // Keep each species near its botanical size. Small meadow flowers
        // stay below the knees; taller species retain some height variation.
        const naturalScale=.75+rand()*.45;
        const maxHeight=nominal>1.1 ? 1.35 : .78;
        const scale=Math.min(naturalScale,maxHeight/nominal);
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        batches.get(batchKey).matrices.push(dummy.matrix.clone());
      }
      // Low flowering colonies fill the spaces between the taller species.
      const lowBlooms=["poppy","cornflower","chamomile","daisy","calendula","whiteClover"]
        .filter(s=>plantCatalog[s]);
      const colony=Array.from({length:4},(_,i)=>lowBlooms[(base+i*5)%lowBlooms.length]);
      for(let i=0;i<1900;i++) {
        const x=x0+rand()*SIZE,z=z0+rand()*SIZE,h=terrainHeight(x,z);
        if(h<.3 || carClearing(x,z) || templeClearing(x,z) || trailDistance(x,z)<1.55) continue;
        const species=colony[Math.floor(rand()*colony.length)];
        const variant=0, batchKey=species+":"+variant;
        if(!batches.has(batchKey)) batches.set(batchKey,{species,variant,matrices:[]});
        dummy.position.set(x,h-.035,z);
        dummy.rotation.set(0,rand()*Math.PI*2,0);
        dummy.scale.setScalar(.65+rand()*.4);
        dummy.updateMatrix();
        batches.get(batchKey).matrices.push(dummy.matrix.clone());
      }
      for(const {species,variant,matrices} of batches.values()) {
        const mesh=new THREE.InstancedMesh(template(species,detail?"mid":"far",variant),plantMat,matrices.length);
        matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));
        group.add(mesh);
      }
      const grassCount=detail?50000:18000;
      for(let i=0;i<grassCount;i++) {
        const x=x0+rand()*SIZE,z=z0+rand()*SIZE,h=terrainHeight(x,z);
        if(h<.18 || Math.hypot(x-BUDDHA_X,z-BUDDHA_Z)<5.8 || trailDistance(x,z)<1.45) continue;
        dummy.position.set(x,h-.035,z);
        dummy.rotation.set(0,rand()*Math.PI*2,0);
        dummy.scale.setScalar(.65+rand()*.7);
        dummy.updateMatrix(); grass.push(dummy.matrix.clone());
      }
      const blades=new THREE.InstancedMesh(grassGeo,grassMat,grass.length);
      grass.forEach((m,i)=>blades.setMatrixAt(i,m)); group.add(blades);
    }
    if(!existing) scene.add(group);
    return {group,geo,withPlants,detail};
  }
  let lastX=Infinity,lastZ=Infinity;
  function update(x,z,time,night=0) {
    wind.value=time;
    glow.value=.035+night*.36;
    const cx=Math.floor(x/SIZE),cz=Math.floor(z/SIZE);
    if(cx!==lastX || cz!==lastZ) {
      lastX=cx; lastZ=cz;
      const desired=new Map();
      for(let a=-RADIUS;a<=RADIUS;a++) for(let b=-RADIUS;b<=RADIUS;b++) {
        const key=(cx+a)+","+(cz+b);
        desired.set(key,{ix:cx+a,iz:cz+b,plants:Math.max(Math.abs(a),Math.abs(b))<=PLANT_RADIUS,
          detail:a===0 && b===0,
          distance:a*a+b*b});
      }
      for(const [key,tile] of tiles) {
        if(!desired.has(key) || tile.detail!==desired.get(key).detail ||
          (tile.withPlants && !desired.get(key).plants)) {
          scene.remove(tile.group); tile.geo.dispose();
          tile.group.traverse(o=>{if(o.isInstancedMesh) o.dispose();});
          tiles.delete(key);
        }
      }
      queue.length=0;
      // Create all ground tiles before drawing a frame. Plants can arrive
      // incrementally without exposing the sky beneath the landscape.
      for(const [key,entry] of desired) {
        if(!tiles.has(key)) tiles.set(key,build(entry.ix,entry.iz,false,entry.detail));
        if(entry.plants && !tiles.get(key).withPlants) queue.push({key,...entry});
      }
      queue.sort((a,b)=>a.distance-b.distance);
    }
    // Incremental construction keeps movement responsive across tile boundaries.
    const budget=tiles.size===0?1:2;
    for(let n=0;n<budget && queue.length;n++) {
      const e=queue.shift(); tiles.set(e.key,build(e.ix,e.iz,true,e.detail,tiles.get(e.key)));
    }
  }
  return {update};
}
