import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
(async()=>{
const cfg=await window.NYShared.initShared("bouquet");
function applyTag(c){
  document.getElementById("tagTitle").textContent=c.bouquetTagTitle||"To My Favorite Person";
  document.getElementById("tagMsg").textContent=c.bouquetTagMessage||"";
  document.getElementById("tagSig").textContent="— "+(c.yourName||"Yours Forever");
}
applyTag(cfg);
window.addEventListener("ny-config-updated",e=>applyTag(e.detail));
const V=(x,y,z)=>new THREE.Vector3(x,y,z), UP=V(0,1,0), GA=2.39996;
let seed=7; const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const box=document.getElementById('bouquetContainer');
const scene=new THREE.Scene();
const cam=new THREE.PerspectiveCamera(36,1,.1,200);
const ren=new THREE.WebGLRenderer({antialias:true,alpha:true});
ren.setPixelRatio(Math.min(devicePixelRatio,2));
ren.outputColorSpace=THREE.SRGBColorSpace;
ren.shadowMap.enabled=true; ren.shadowMap.type=THREE.PCFSoftShadowMap;
box.appendChild(ren.domElement);
const ctl=new OrbitControls(cam,ren.domElement);
ctl.enableDamping=true; ctl.enablePan=false; ctl.target.set(0,-.1,0);
ctl.autoRotate=!matchMedia('(prefers-reduced-motion: reduce)').matches; ctl.autoRotateSpeed=.6;
function resize(){
  ren.setSize(innerWidth,innerHeight); cam.aspect=innerWidth/innerHeight; cam.updateProjectionMatrix();
}
addEventListener('resize',resize); resize();
const dist=Math.max(13,10.5/cam.aspect); cam.position.set(0,dist*.42,dist*.91);

scene.add(new THREE.HemisphereLight(0xfff4ee,0x35243a,.75));
const sun=new THREE.DirectionalLight(0xfff0df,.75); sun.position.set(4,8,6); sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048); sun.shadow.bias=-.001;
Object.assign(sun.shadow.camera,{left:-5,right:5,top:5,bottom:-5}); scene.add(sun);
const back=new THREE.DirectionalLight(0x8fa8ff,.35); back.position.set(-5,3,-6); scene.add(back);

// Paint a petal texture on a canvas. u runs across the petal, v from base to tip.
function paint(draw){
  const c=document.createElement('canvas'); c.width=c.height=256;
  draw(c.getContext('2d'));
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=8; return t;
}
function roseTex(base,edge){
  return paint(g=>{
    const gr=g.createLinearGradient(0,256,0,0); gr.addColorStop(0,base); gr.addColorStop(.75,edge);
    g.fillStyle=gr; g.fillRect(0,0,256,256);
    g.strokeStyle='rgba(90,20,30,.09)';
    for(let i=0;i<46;i++){g.beginPath();g.moveTo(128,270);g.quadraticCurveTo(128+(rnd()-.5)*120,150,rnd()*256,0);g.stroke();}
  });
}
const lilyTex=paint(g=>{
  g.fillStyle='#fffaf6'; g.fillRect(0,0,256,256);
  const s=g.createLinearGradient(52,0,204,0);
  s.addColorStop(0,'rgba(200,15,65,0)'); s.addColorStop(.5,'rgba(190,10,55,.95)'); s.addColorStop(1,'rgba(200,15,65,0)');
  g.fillStyle=s; g.fillRect(52,35,152,221);
  g.fillStyle='rgba(150,0,45,.85)';
  for(let i=0;i<120;i++){g.beginPath();g.arc(128+(rnd()-.5)*130,70+rnd()*160,1+rnd()*2.2,0,7);g.fill();}
  g.strokeStyle='#dfeaa8'; g.lineWidth=7; g.beginPath(); g.moveTo(128,256); g.lineTo(128,120); g.stroke();
});
const mat=o=>new THREE.MeshStandardMaterial(Object.assign({side:THREE.DoubleSide,roughness:.65},o));

function petalGeo(len,wid,shape,cup,belly,curl){
  const g=new THREE.PlaneGeometry(1,1,14,16), p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const u=p.getX(i), v=p.getY(i)+.5;
    const w=shape==='rose'?Math.pow(Math.sin(Math.min(v*.8+.02,1)*Math.PI),.6):Math.pow(Math.sin((v*.94+.03)*Math.PI),.8);
    const x=u*w*wid;
    const y=v*len - (shape==='rose'?u*u*v*v*len*.7:0);
    const z=-cup*u*u*4*w + belly*Math.sin(v*Math.PI) + curl*Math.pow(v,4)
      + (shape==='lily'? .05*Math.abs(u)*2 + .018*Math.sin(v*38)*Math.abs(u)*2 : .012*Math.sin(u*22)*v*v);
    p.setXYZ(i,x,y,z);
  }
  g.computeVertexNormals(); return g;
}
function addPetal(group,geo,m,angle,radius,tilt,y){
  const pivot=new THREE.Group(); pivot.rotation.y=angle;
  const mesh=new THREE.Mesh(geo,m); mesh.position.set(0,y||0,radius); mesh.rotation.x=tilt;
  mesh.castShadow=mesh.receiveShadow=true; pivot.add(mesh); group.add(pivot);
}
// fine veins and grain, used as relief on petals, leaves and paper
const veins=paint(g=>{
  g.fillStyle='#808080'; g.fillRect(0,0,256,256);
  for(let i=0;i<60;i++){g.strokeStyle=i%2?'#999':'#666'; g.beginPath(); g.moveTo(128,256); g.quadraticCurveTo(128+(rnd()-.5)*180,140,rnd()*256,0); g.stroke();}
  for(let i=0;i<5000;i++){g.fillStyle=rnd()<.5?'#777':'#8a8a8a'; g.fillRect(rnd()*256,rnd()*256,2,2);}
});

const petalMat=tex=>mat({map:tex,bumpMap:veins,bumpScale:.012,roughness:.55,vertexColors:true,emissive:0xffffff,emissiveMap:tex,emissiveIntensity:.07});
// darken the base of each petal, where little light reaches
function shade(g,fn){
  const n=g.attributes.position.count, c=[];
  for(let i=0;i<n;i++){const k=fn(g.attributes.uv.getY(i),g.attributes.uv.getX(i)-.5); c.push(k,k,k);}
  g.setAttribute('color',new THREE.Float32BufferAttribute(c,3)); return g;
}
const lilyMat=petalMat(lilyTex);
const filament=mat({color:0xcbd98a}), anther=mat({color:0x8a3510,roughness:.9});
// each rose petal is a curved piece of a cup: tight in the centre, open and rolled back outside
function rosePetal(t,i){
  const g=new THREE.PlaneGeometry(1,1,20,18), p=g.attributes.position;
  const span=3.7-2*t, R=.06+.33*t, H=.4+.1*Math.sin(t*3.14)+rnd()*.03;
  for(let k=0;k<p.count;k++){
    const u=p.getX(k), v=p.getY(k)+.5, e=4*u*u;
    const a=u*span*Math.pow(Math.sin(Math.min(v*.76+.07,1)*Math.PI),.45);
    const r=R*Math.pow(Math.sin(v*1.73),.65) + .2*t*t*Math.pow(v,4) + .1*t*e*v*v*v
      + .009*Math.sin(u*23+i)*v*v*v;
    const y=H*v*(1-.4*t*v) - .11*e*v*v - .1*t*t*t*Math.pow(v,6) + .012*Math.sin(u*14+i*2)*v*v;
    p.setXYZ(k,r*Math.sin(a),y,r*Math.cos(a));
  }
  g.computeVertexNormals();
  return shade(g,(v,u)=>Math.min(1,.3+.75*v+.12*t)*(1-.12*Math.abs(u)));
}
function makeRose(m){
  const r=new THREE.Group();
  for(let i=0;i<38;i++){
    const t=i/37, mesh=new THREE.Mesh(rosePetal(t,i),m);
    mesh.rotation.y=i*GA; mesh.position.y=-.2-.04*t; mesh.scale.setScalar(.96+rnd()*.08);
    mesh.castShadow=mesh.receiveShadow=true; r.add(mesh);
  }
  const sepal=petalGeo(.42,.13,'lily',0,.03,.1), green=mat({color:0x3f6b32});
  for(let i=0;i<5;i++) addPetal(r,sepal,green,i*1.257,.04,1.9,-.22);
  return r;
}
function makeLily(){
  const l=new THREE.Group(), deep=v=>.55+.45*Math.min(1,v*1.8);
  const wide=petalGeo(1.12,.54,'lily',.09,-.05,.45), thin=petalGeo(1.08,.38,'lily',.07,-.05,.5);
  shade(wide,deep); shade(thin,deep);
  for(let i=0;i<6;i++) addPetal(l,i%2?thin:wide,lilyMat,i*Math.PI/3,.04,.72+(i%2)*.08,i%2?.03:0);
  for(let i=0;i<7;i++){
    const a=i*GA, pistil=i===6, h=pistil?.9:.72, out=pistil?.04:.26;
    const curve=new THREE.QuadraticBezierCurve3(V(0,0,0),V(0,h*.65,0),V(Math.cos(a)*out,h,Math.sin(a)*out));
    l.add(new THREE.Mesh(new THREE.TubeGeometry(curve,12,.012,6),filament));
    const tip=new THREE.Mesh(new THREE.SphereGeometry(.035,8,8),pistil?filament:anther);
    tip.scale.set(pistil?1:2.3,1,1); tip.position.copy(curve.v2); tip.rotation.y=a+1.5; l.add(tip);
  }
  return l;
}

const roses=[['#d99a10','#ffe14a'],['#e9e0c4','#fffdf7'],['#6d0012','#d3132f'],['#d9477a','#ffb3cb'],['#d96a32','#ffb183'],['#5d2b80','#b684d6']]
  .map(c=>makeRose(petalMat(roseTex(c[0],c[1]))));
const lily=makeLily();
const bouquet=new THREE.Group(); scene.add(bouquet);
const heads=[], N=26, lilyAt=[0,1,2,3,4];
const leafGeo=petalGeo(.95,.42,'lily',.05,.08,.18);
for(let i=0,p=leafGeo.attributes.position;i<p.count;i++) p.setX(i,p.getX(i)*(1+.06*Math.abs(Math.sin(p.getY(i)*40))));
leafGeo.computeVertexNormals();
const leafTex=paint(g=>{
  g.fillStyle='#285a2c'; g.fillRect(0,0,256,256); g.strokeStyle='#73a35a'; g.lineWidth=2;
  for(let y=240;y>20;y-=28) [-1,1].forEach(d=>{g.beginPath();g.moveTo(128,y);g.quadraticCurveTo(128+d*60,y-15,128+d*125,y-60);g.stroke();});
  g.lineWidth=5; g.beginPath(); g.moveTo(128,256); g.lineTo(128,0); g.stroke();
});
const leafMat=mat({map:leafTex,bumpMap:veins,bumpScale:.02,roughness:.5});
const stemMat=mat({color:0x3d6b30});
let roseCount=0;
// Layout: one lily in the middle and four around it; roses are nudged apart to fit between them
const sphere=(po,az)=>V(Math.sin(po)*Math.sin(az),Math.cos(po),Math.sin(po)*Math.cos(az));
const dirs=[sphere(.08,0)];
for(let i=0;i<4;i++) dirs.push(sphere(.92,i*Math.PI/2+.35));
for(let i=0;i<N-5;i++) dirs.push(sphere(Math.acos(1-(.12+.88*(i+.5)/(N-5))*(1-Math.cos(1.34))),i*GA+1.1));
for(let pass=0;pass<80;pass++) for(let i=5;i<N;i++){
  dirs.forEach((o,j)=>{
    if(i===j) return;
    const want=j<5?.5:.54, gap=dirs[i].angleTo(o);
    if(gap<want) dirs[i].add(dirs[i].clone().sub(o).normalize().multiplyScalar((want-gap)*.18)).normalize();
  });
  if(dirs[i].y<.22){dirs[i].y=.22; const k=Math.sqrt(1-.0484)/Math.hypot(dirs[i].x,dirs[i].z); dirs[i].x*=k; dirs[i].z*=k;}
}
for(let i=0;i<N;i++){
  const dir=dirs[i];
  const isLily=lilyAt.includes(i);
  const holder=new THREE.Group();
  holder.position.copy(dir).multiplyScalar(isLily?1.83:1.93); holder.position.y+=.25;
  holder.quaternion.setFromUnitVectors(UP,dir); holder.rotateY(rnd()*6.28);
  // yellow and white come up most often
  const color=[0,1,2,0,1,3,4,0,1,5][isLily?0:roseCount++%10];
  holder.userData={type:isLily?'lily':'rose',color,size:isLily?1.05:.92+rnd()*.18};
  holder.add((isLily?lily:roses[color]).clone());
  bouquet.add(holder); heads.push(holder);
  const stem=new THREE.CatmullRomCurve3([V(dir.x*.08,-2.7,dir.z*.08),V(dir.x*.6,-.8,dir.z*.6),holder.position.clone().multiplyScalar(.6)]);
  bouquet.add(new THREE.Mesh(new THREE.TubeGeometry(stem,14,.035,6),stemMat));
}

// Baby's breath: only in the free space around the roses and lilies
// each flower fills a short cylinder along its own axis
const taken=heads.map(h=>{const up=V(0,1,0).applyQuaternion(h.quaternion), lil=h.userData.type==='lily';
  return {up,c:h.position.clone().addScaledVector(up,.15),r:lil?.72:.62*h.userData.size,top:lil?.65:.38};});
const clear=(p,pad)=>taken.every(f=>{const d=p.clone().sub(f.c), y=d.dot(f.up);
  return y<-.4-pad || y>f.top+pad || Math.sqrt(Math.max(0,d.lengthSq()-y*y))>f.r+pad;});
// stay inside the paper: .94 allows for its creases, pad for the size of a bud cluster
const inPaper=(p,pad)=>Math.hypot(p.x,p.z) < (.5+1.72*Math.pow(Math.max(0,p.y+1.9)/2.4,.82))*.94-pad;
const sprigs=[];
for(let n=0;n<20000&&sprigs.length<46;n++){
  const a=rnd()*6.283, po=rnd()*1.45, d=2.15+rnd()*.5;
  const tip=V(Math.sin(po)*Math.sin(a),Math.cos(po),Math.sin(po)*Math.cos(a)).multiplyScalar(d); tip.y+=.25;
  const foot=tip.clone().multiplyScalar(.45);
  const stick=new THREE.LineCurve3(foot,tip);
  if(tip.y<.35||!inPaper(tip,.08)||!clear(tip,.05)||sprigs.some(q=>q.distanceTo(tip)<.25)) continue;
  if(![.65,.8,.9].every(t=>clear(stick.getPoint(t),-.02)&&inPaper(stick.getPoint(t),.03))) continue;
  sprigs.push(tip); bouquet.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(stick.getPoint(.65),tip),1,.008,4),stemMat));
}
const buds=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.035,1),mat({color:0xfffbf2,roughness:.9}),sprigs.length*12);
const dummy=new THREE.Object3D();
sprigs.forEach((tip,i)=>{for(let k=0;k<12;k++){
  dummy.position.set(rnd()-.5,rnd()-.5,rnd()-.5).multiplyScalar(.26).add(tip);
  dummy.scale.setScalar(.5+rnd()*.8); dummy.updateMatrix(); buds.setMatrixAt(i*12+k,dummy.matrix);
}});
buds.castShadow=true; bouquet.add(buds);

// Foliage: three overlapping layers of leaves, with no solid surface underneath
const bedY=h=>.1+1.65*Math.pow(Math.max(0,1-(h/1.95)**2),.8);
const path=[[0,bedY(0)]];
for(let h=.1;h<1.95;h+=.1) path.push([h,bedY(h)]);
path.push([1.95,.1],[1.6,-.4],[1.28,-.82]);
// pick spots evenly over the surface, so the outer rings get as many leaves as they need
const rings=[]; let area=0;
for(let k=1;k<path.length;k++){
  const [h0,y0]=path[k-1],[h1,y1]=path[k], w=Math.hypot(h1-h0,y1-y0)*(h0+h1+.1);
  rings.push({h0,y0,h1,y1,from:area,w}); area+=w;
}
const spots=[];
[.04,.18,.34].forEach((depth,layer)=>{
  for(let n=0;n<430;n++){
    const q=(n+rnd())/430*area, g=rings.find(r=>q<=r.from+r.w)||rings[rings.length-1], f=(q-g.from)/g.w;
    const a=n*GA+layer*1.3, out=V(Math.sin(a),0,Math.cos(a));
    const down=out.clone().multiplyScalar(g.h1-g.h0).setY(g.y1-g.y0).normalize();
    const nor=out.clone().multiplyScalar(g.y0-g.y1).setY(g.h1-g.h0).normalize();
    const along=down.clone().applyAxisAngle(nor,(rnd()-.5)*3.6), side=along.clone().cross(nor);
    const size=.5+rnd()*.3;
    const base=out.clone().multiplyScalar(g.h0+(g.h1-g.h0)*f).setY(g.y0+(g.y1-g.y0)*f)
      .addScaledVector(nor,.06-depth).addScaledVector(along,-.4*size);
    const at=(l,w)=>base.clone().addScaledVector(along,l*size).addScaledVector(side,w*size).addScaledVector(nor,.12*l*size);
    if(![at(.1,0),at(.5,.3),at(.5,-.3),at(.95,0)].every(p=>clear(p,-.08)&&(p.y>.45||inPaper(p,0)))) continue;
    const m=new THREE.Matrix4().makeBasis(side,along,nor.clone().addScaledVector(along,-.12).normalize());
    m.scale(V(size*1.7,size,size)); m.setPosition(base); spots.push(m);
  }
});
const foliage=new THREE.InstancedMesh(leafGeo,leafMat,spots.length), tint=new THREE.Color();
spots.forEach((m,i)=>{foliage.setMatrixAt(i,m); foliage.setColorAt(i,tint.setHSL(.27+rnd()*.07,.25,.62+rnd()*.3));});
foliage.castShadow=foliage.receiveShadow=true; bouquet.add(foliage);
const leafCount=spots.length;

// Wrapping: separate overlapping florist sheets, gathered at the tie
const TIE=-1.9;
const lin=c=>new THREE.Color(c);
function surface(nu,nv,fn){
  const g=new THREE.PlaneGeometry(1,1,nu,nv), p=g.attributes.position;
  for(let i=0;i<p.count;i++){const q=fn(p.getX(i),p.getY(i)+.5); p.setXYZ(i,q.x,q.y,q.z);}
  g.computeVertexNormals(); return g;
}
// pull the radius in to the waist size close to the tie
function gather(y,r,waist){return THREE.MathUtils.lerp(waist,r,THREE.MathUtils.smoothstep(Math.abs(y-TIE),.1,.4));}
function sheet(mid,half,top,peak,layer,outer){
  const at=(u,v)=>{
    const tipY=top+peak*Math.pow(1-Math.abs(2*u),1.3)+.04*Math.sin(u*19+mid*3);
    const y=-3.15+v*(tipY+3.15), h=Math.max(0,y-TIE);
    const a=mid+2*u*half*(.55+.45*Math.min(1,h/1.2));
    const open=Math.min(1,Math.abs(y-TIE)/1.1);
    const crease=(Math.abs(Math.sin(a*8+layer*2.1))-.6)*.09*open;
    const r=(y>TIE? .5+1.72*Math.pow(h/2.4,.82) : .5+(TIE-y)*.3)*(1+crease)+layer*.035
      + .2*Math.pow(v,6)*(1-Math.abs(2*u));
    const rr=gather(y,r,.55+layer*.012);
    return V(Math.sin(a)*rr,y,Math.cos(a)*rr);
  };
  const g=surface(48,40,at);
  [[THREE.FrontSide,outer],[THREE.BackSide,'#f6e3da']].forEach(c=>{
    const m=new THREE.Mesh(g,mat({color:lin(c[1]),side:c[0],roughness:.8,bumpMap:veins,bumpScale:.025}));
    m.castShadow=m.receiveShadow=true; bouquet.add(m);
  });
  const edge=[]; for(let i=0;i<=40;i++) edge.push(at(i/40-.5,1));
  bouquet.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge),80,.012,5),mat({color:lin('#fbeee8')})));
}
[1.9,3.14,4.38].forEach((a,i)=>sheet(a,.92,.45,1.15,i*.4,i%2?'#d58c9e':'#cc7d92'));
sheet(1.05,1.17,.05,.75,1.4,'#dc97a8'); sheet(-1.05,1.17,.05,.75,1.7,'#dc97a8');
sheet(.5,.9,-.75,.7,2.3,'#e3a7b5'); sheet(-.5,.9,-.75,.7,2.7,'#e3a7b5');

// Inner sleeve: one unbroken layer behind the sheets, so there are no slits between them
const sleeve=[];
for(let i=0;i<=40;i++){
  const y=-3.15+i/40*2.65;
  sleeve.push(new THREE.Vector2(gather(y,(y>TIE? .5+1.72*Math.pow((y-TIE)/2.4,.82) : .5+(TIE-y)*.3)*.955,.53), y));
}
bouquet.add(new THREE.Mesh(new THREE.LatheGeometry(sleeve,96),mat({color:lin('#d58c9e'),bumpMap:veins,bumpScale:.025,roughness:.8})));

// White base plate closing the bottom
const plate=new THREE.Mesh(new THREE.CylinderGeometry(.94,.94,.08,96),mat({color:lin('#fbf7f2'),roughness:.5,emissive:lin('#fbf7f2'),emissiveIntensity:.25}));
plate.position.y=-3.12; bouquet.add(plate);

// Bow: one snug band, two small loops, a knot and two tails in matte white satin
const silk=new THREE.MeshPhysicalMaterial({color:lin('#fbf9f6'),roughness:.42,metalness:.05,clearcoat:.3,side:THREE.DoubleSide,emissive:lin('#fbf9f6'),emissiveIntensity:.12});
const band=new THREE.Mesh(new THREE.LatheGeometry([[.575,-.095],[.605,-.075],[.612,0],[.605,.075],[.575,.095]].map(q=>new THREE.Vector2(q[0],q[1])),96),silk);
band.position.y=TIE; band.castShadow=true; bouquet.add(band);
// front surface of the wrapping, so the bow can rest on it
const paperZ=(x,y)=>{
  const r=gather(y, y>TIE? .6+1.72*Math.pow((y-TIE)/2.4,.82) : .6+(TIE-y)*.3, .6);
  return Math.sqrt(Math.max(.04,r*r-x*x));
};
function ribbon(pts,width,loop){
  const c=new THREE.CatmullRomCurve3(pts.map(q=>V(q[0],TIE+q[1],q[2])));
  const g=surface(8,64,(s,t)=>{
    const P=c.getPoint(t), T=c.getTangent(t), W=V(-T.y,T.x,0).normalize();
    const w=width*(loop? .4+.6*Math.pow(Math.sin(Math.PI*t),.5) : .7+.3*t);
    const lift=P.z;
    P.addScaledVector(W,s*w);
    if(!loop) P.addScaledVector(T,-.09*(1-Math.abs(2*s))*Math.pow(t,12));
    P.z=paperZ(P.x,P.y)+lift+.018*(1-4*s*s);
    return P;
  });
  const m=new THREE.Mesh(g,silk); m.castShadow=m.receiveShadow=true; bouquet.add(m);
}
// points are [sideways, height from the tie, distance in front of the paper]
[-1,1].forEach(s=>{
  ribbon([[0,0,.05],[s*.24,.17,.09],[s*.52,.2,.08],[s*.6,.02,.08],[s*.4,-.11,.07],[0,-.01,.04]],.15,true);
  ribbon([[s*.03,-.02,.045],[s*.14,-.3,.04],[s*.19,-.62,.04],[s*.3,s>0?-.98:-.86,.05]],.13,false);
});
const knot=new THREE.Mesh(new THREE.SphereGeometry(.1,32,24),silk);
knot.scale.set(1,1.1,.65); knot.position.set(0,TIE,paperZ(0,TIE)+.07); bouquet.add(knot);

const renderer=ren, camera=cam;
    // ===== 6. Iridescent Blue Morpho Butterfly (Point-Cloud Wings) =====
    const bflyGroup = new THREE.Group();
    const leftWingPts = [];
    const leftWingCols = [];
    const rightWingPts = [];
    const rightWingCols = [];

    function sampleWing(side) {
      const pts = [];
      const cols = [];
      for (let i = 0; i < 240; i++) {
        const u = Math.random(); // radial outward 0..1
        const v = (Math.random() - 0.38) * Math.PI * 0.92;
        const fore = v > 0 ? 1.0 : 0.78;
        const r = (0.08 + u * 0.32) * fore * (0.75 + 0.25 * Math.cos(v * 2));
        const x = side * r * Math.cos(v * 0.42);
        const z = -r * Math.sin(v * 0.85);
        const y = Math.sin(u * Math.PI) * 0.025;
        pts.push(x, y, z);

        // Iridescent morpho blue core with dark navy border & white edge flecks
        const isEdge = u > 0.85;
        const isDot = isEdge && Math.sin(v * 14) > 0.72;
        if (isDot) cols.push(0.95, 0.98, 1.0);
        else if (isEdge) cols.push(0.05, 0.12, 0.30);
        else cols.push(0.12 + 0.18 * (1 - u), 0.56 + 0.35 * (1 - u), 1.0);
      }
      return { pts, cols };
    }

    const lw = sampleWing(-1);
    const rw = sampleWing(1);
    const lwGeo = new THREE.BufferGeometry();
    lwGeo.setAttribute("position", new THREE.Float32BufferAttribute(lw.pts, 3));
    lwGeo.setAttribute("color", new THREE.Float32BufferAttribute(lw.cols, 3));
    const rwGeo = new THREE.BufferGeometry();
    rwGeo.setAttribute("position", new THREE.Float32BufferAttribute(rw.pts, 3));
    rwGeo.setAttribute("color", new THREE.Float32BufferAttribute(rw.cols, 3));

    const wingMat = new THREE.PointsMaterial({
      size: 0.032,
      vertexColors: true,
      transparent: true,
      opacity: 0.95
    });
    const leftWing = new THREE.Points(lwGeo, wingMat);
    const rightWing = new THREE.Points(rwGeo, wingMat);

    // Butterfly body
    const bodyGeo = new THREE.BufferGeometry();
    const bodyPts = [];
    for (let i = 0; i < 24; i++) {
      const z = -0.14 + (i / 23) * 0.28;
      bodyPts.push(0, 0, z);
    }
    bodyGeo.setAttribute("position", new THREE.Float32BufferAttribute(bodyPts, 3));
    const bflyBody = new THREE.Points(bodyGeo, new THREE.PointsMaterial({ size: 0.034, color: 0x162238 }));

    bflyGroup.add(leftWing, rightWing, bflyBody);
    scene.add(bflyGroup);
    // A small invisible hit area makes the moving point-cloud wings clickable.
    const butterflyHit = new THREE.Mesh(
      new THREE.SphereGeometry(1, 16, 12),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
    );
    butterflyHit.scale.set(.45, .2, .36);
    bflyGroup.add(butterflyHit);
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const canvas = renderer.domElement;
    let pointerStart = null;
    function overButterfly(event) {
      const rect = canvas.getBoundingClientRect();
      pointer.set((event.clientX-rect.left)/rect.width*2-1, -(event.clientY-rect.top)/rect.height*2+1);
      raycaster.setFromCamera(pointer, camera);
      butterflyHit.updateWorldMatrix(true, false);
      return raycaster.intersectObject(butterflyHit, false).length > 0;
    }
    canvas.addEventListener("pointerdown", event => {
      if (event.button === 0) pointerStart = [event.clientX, event.clientY, overButterfly(event)];
    });
    canvas.addEventListener("pointermove", event => {
      canvas.style.cursor = overButterfly(event) ? "pointer" : "grab";
    });
    canvas.addEventListener("pointercancel", () => { pointerStart = null; });
    canvas.addEventListener("pointerup", event => {
      const click = pointerStart && pointerStart[2] &&
        Math.hypot(event.clientX-pointerStart[0], event.clientY-pointerStart[1]) < 7;
      pointerStart = null;
      if (!click) return;
      if (window.parent !== window && new URLSearchParams(location.search).get("combined") === "1") {
        window.parent.postMessage({type:"newyear:navigate", page:"lanterns"}, "*");
      } else {
        location.href = "lanterns.html";
      }
    });


const stars=[]; for(let i=0;i<700;i++){const v=V(rnd()-.5,rnd()-.5,rnd()-.5).normalize().multiplyScalar(60); stars.push(v.x,v.y,v.z);}
const sg=new THREE.BufferGeometry(); sg.setAttribute('position',new THREE.Float32BufferAttribute(stars,3));
scene.add(new THREE.Points(sg,new THREE.PointsMaterial({size:.12,color:0x9aa4c8})));

const note=document.getElementById('bouquetNoteCard');
document.getElementById('toggleNoteBtn').onclick=()=>note.classList.toggle('open');
document.getElementById('closeNoteBtn').onclick=()=>note.classList.remove('open');
// Intro: stardust flies in from every direction, settles on the bouquet, then turns into flowers
heads.forEach(h=>h.scale.setScalar(h.userData.size));
bouquet.updateMatrixWorld(true);
const sources=[]; let total=0;
bouquet.traverse(o=>{
  if(!o.isMesh||o.geometry.type==='TubeGeometry') return;
  o.geometry.computeBoundingSphere();
  const add=m=>{const r=o.geometry.boundingSphere.radius*m.getMaxScaleOnAxis(); total+=r*r; sources.push({geo:o.geometry,m,upTo:total});};
  if(o.isInstancedMesh) for(let i=0;i<o.count;i++){const m=new THREE.Matrix4(); o.getMatrixAt(i,m); add(m.premultiply(o.matrixWorld));}
  else add(o.matrixWorld);
});
const COUNT=innerWidth<700?11000:24000;
const to=new Float32Array(COUNT*3), from=new Float32Array(COUNT*3), delay=new Float32Array(COUNT);
const A=V(0,0,0), B=V(0,0,0), C=V(0,0,0);
for(let n=0;n<COUNT;n++){
  const q=Math.random()*total; let lo=0, hi=sources.length-1;
  while(lo<hi){const md=(lo+hi)>>1; if(sources[md].upTo<q) lo=md+1; else hi=md;}
  const {geo,m}=sources[lo], p=geo.attributes.position, ix=geo.index;
  const f=3*Math.floor(Math.random()*((ix?ix.count:p.count)/3));
  [A,B,C].forEach((v,k)=>v.fromBufferAttribute(p,ix?ix.getX(f+k):f+k));
  let u=Math.random(), w=Math.random(); if(u+w>1){u=1-u; w=1-w;}
  B.sub(A); C.sub(A);
  A.addScaledVector(B,u).addScaledVector(C,w).applyMatrix4(m).toArray(to,n*3);
  delay[n]=Math.max(0,(A.y+3.2)/6)*2+Math.random()*.9;
  V(Math.random()-.5,Math.random()-.5,Math.random()-.5).normalize().multiplyScalar(22+Math.random()*38).toArray(from,n*3);
}
const dg=new THREE.BufferGeometry();
[['position',to,3],['from',from,3],['delay',delay,1]].forEach(a=>dg.setAttribute(a[0],new THREE.BufferAttribute(a[1],a[2])));
const dust=new THREE.Points(dg,new THREE.ShaderMaterial({
  uniforms:{t:{value:0},fade:{value:1},px:{value:ren.getPixelRatio()}},
  vertexShader:`attribute vec3 from; attribute float delay; uniform float t,px; varying float glow;
    void main(){
      float k=clamp((t-delay)/2.8,0.,1.), e=1.-pow(1.-k,3.);
      vec3 p=mix(from,position,e)+cross(from,vec3(0.,1.,0.))*sin(e*3.14159)*.12;
      vec4 mv=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*mv;
      gl_PointSize=px*clamp(36./-mv.z,1.3,4.);
      glow=.75+.25*sin(t*7.+delay*40.);
    }`,
  fragmentShader:`uniform float fade; varying float glow;
    void main(){
      float d=length(gl_PointCoord-.5); if(d>.5) discard;
      gl_FragColor=vec4(1.,.97,.94,(1.-smoothstep(.1,.5,d))*glow*fade);
    }`,
  transparent:true, depthWrite:false, blending:THREE.AdditiveBlending
}));
dust.frustumCulled=false; scene.add(dust);

// Sequin sparkle: steady white dots on the outside of the wrapping only
const faces=[]; let paperArea=0;
bouquet.children.forEach(o=>{
  const g=o.geometry;
  if(!o.isMesh||!(g.type==='LatheGeometry'||(g.type==='PlaneGeometry'&&o.material.side===THREE.FrontSide))) return;
  const p=g.attributes.position, ix=g.index;
  for(let f=0;f<ix.count;f+=3){
    const [a,b,c]=[0,1,2].map(k=>V(0,0,0).fromBufferAttribute(p,ix.getX(f+k)));
    const size=b.clone().sub(a).cross(c.clone().sub(a)).length();
    if(size>0){paperArea+=size; faces.push({a,b,c,upTo:paperArea});}
  }
});
const SEQUINS=6500, spot=new Float32Array(SEQUINS*3), grain=new Float32Array(SEQUINS);
for(let n=0;n<SEQUINS;n++){
  const q=Math.random()*paperArea; let lo=0, hi=faces.length-1;
  while(lo<hi){const md=(lo+hi)>>1; if(faces[md].upTo<q) lo=md+1; else hi=md;}
  const {a,b,c}=faces[lo]; let u=Math.random(), w=Math.random(); if(u+w>1){u=1-u; w=1-w;}
  const p=a.clone().addScaledVector(b.clone().sub(a),u).addScaledVector(c.clone().sub(a),w);
  const out=1+.018/Math.max(.1,Math.hypot(p.x,p.z)); p.x*=out; p.z*=out; p.toArray(spot,n*3);
  grain[n]=Math.pow(Math.random(),3); // most are fine, a few are bright
}
const qg=new THREE.BufferGeometry();
qg.setAttribute('position',new THREE.BufferAttribute(spot,3)); qg.setAttribute('grain',new THREE.BufferAttribute(grain,1));
const sequins=new THREE.Points(qg,new THREE.ShaderMaterial({
  uniforms:{fade:{value:0},px:{value:ren.getPixelRatio()}},
  vertexShader:`attribute float grain; uniform float px; varying float g;
    void main(){ g=grain; vec4 mv=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*mv; gl_PointSize=px*(1.6+3.4*grain)*11./-mv.z; }`,
  fragmentShader:`uniform float fade; varying float g;
    void main(){ float d=length(gl_PointCoord-.5); if(d>.5) discard;
      float core=(1.-smoothstep(.05,.22,d)), halo=smoothstep(.5,.1,d)*g*.5;
      gl_FragColor=vec4(1.,.96,.97,(core*(.55+.45*g)+halo)*fade); }`,
  transparent:true, depthWrite:false, blending:THREE.AdditiveBlending
}));
scene.add(sequins);

// Batch static flower and paper meshes after sampling the intro particles.
bouquet.updateMatrixWorld(true);
const batches=new Map(), originals=[];
bouquet.traverse(o=>{
  if(!o.isMesh||o.isInstancedMesh||Array.isArray(o.material)) return;
  const key=o.material.uuid+':'+Object.keys(o.geometry.attributes).sort().join(',');
  if(!batches.has(key)) batches.set(key,{material:o.material,geometries:[]});
  const g=o.geometry.clone().applyMatrix4(o.matrixWorld);
  batches.get(key).geometries.push(g); originals.push(o);
});
for(const o of originals) o.removeFromParent();
for(const {material,geometries} of batches.values()){
  const g=mergeGeometries(geometries,false);
  if(g) {
    const mesh=new THREE.Mesh(g,material);
    mesh.castShadow=mesh.receiveShadow=true;
    bouquet.add(mesh);
  } else {
    for(const part of geometries) bouquet.add(new THREE.Mesh(part,material));
  }
  for(const part of geometries) part.dispose();
}
let previousOpacity=-1;
function setOpacity(a){
  if(a===previousOpacity) return;
  previousOpacity=a;
  bouquet.visible=a>0;
  bouquet.traverse(o=>{ if(!o.material) return;
    const solid=a>=1;
    if(o.material.transparent===solid){o.material.transparent=!solid; o.material.needsUpdate=true;}
    o.material.opacity=a;
  });
}
let start=null;
document.getElementById('replayBouquetBtn').onclick=()=>start=null;
ren.setAnimationLoop(now=>{
  if(start===null) start=now;
  const el=(now-start)/1000, t=now/1000;
  const smooth=(a,b)=>THREE.MathUtils.smoothstep(el,a,b);
  dust.material.uniforms.t.value=el;
  dust.material.uniforms.fade.value=1-smooth(6,7.4);
  dust.visible=el<7.4;
  setOpacity(smooth(5,6.6));
  sequins.material.uniforms.fade.value=smooth(5.4,7);
  bflyGroup.visible=el>6.6;
  bflyGroup.position.set(2.7+Math.sin(t*.42)*.65,2.05+Math.sin(t*.84)*.24,1.1+Math.cos(t*.42)*.7);
  bflyGroup.rotation.y=Math.atan2(Math.cos(t*.42)*1.44,-Math.sin(t*.42)*1.12);
  bflyGroup.rotation.x=.25; bflyGroup.scale.setScalar(1.7);
  const flap=Math.sin(t*15)*.85;
  leftWing.rotation.z=-Math.abs(flap)*.85+.25;
  rightWing.rotation.z=Math.abs(flap)*.85-.25;
  ctl.update(); ren.render(scene,cam);
});

})().catch(error=>{console.error(error); const p=document.createElement("p"); p.textContent="The 3D bouquet could not start. Please reload the page."; p.style.cssText="position:fixed;top:40%;width:100%;text-align:center;color:white"; document.body.append(p);});
