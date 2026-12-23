const knots=[[-5,-5],[-12,-13],[-24,-17],[-32,-28],[-45,-37],[-58,-40],
  [-70,-53],[-83,-56],[-94,-69],[-106,-72],[-119,-85],[-131,-86],[-137,-91]];
function cubic(a,b,c,d,t) {
  return .5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t);
}
export const trailPoints=[];
for(let i=0;i<knots.length-1;i++) {
  const a=knots[Math.max(0,i-1)], b=knots[i], c=knots[i+1], d=knots[Math.min(knots.length-1,i+2)];
  for(let j=0;j<12;j++) trailPoints.push([cubic(a[0],b[0],c[0],d[0],j/12),cubic(a[1],b[1],c[1],d[1],j/12)]);
}
trailPoints.push(knots.at(-1));
const segments=trailPoints.slice(0,-1).map(([x,z],i)=>{
  const dx=trailPoints[i+1][0]-x,dz=trailPoints[i+1][1]-z;
  return {x,z,dx,dz,inv:1/(dx*dx+dz*dz)};
});
const cells=new Map();
for(const s of segments) {
  for(let x=Math.floor((s.x-3)/8);x<=Math.floor((s.x+3)/8);x++)
    for(let z=Math.floor((s.z-3)/8);z<=Math.floor((s.z+3)/8);z++) {
      const key=x+","+z;
      if(!cells.has(key)) cells.set(key,[]);
      cells.get(key).push(s);
    }
}
export function trailDistance(x,z) {
  if(x>0 || x< -142 || z>0 || z< -96) return Infinity;
  let best=Infinity;
  const nearby=cells.get(Math.floor(x/8)+","+Math.floor(z/8));
  if(!nearby) return Infinity;
  for(const s of nearby) {
    if(Math.abs(x-s.x)>10 || Math.abs(z-s.z)>10) continue;
    const t=Math.max(0,Math.min(1,((x-s.x)*s.dx+(z-s.z)*s.dz)*s.inv));
    best=Math.min(best,(x-s.x-t*s.dx)**2+(z-s.z-t*s.dz)**2);
  }
  return Math.sqrt(best);
}
