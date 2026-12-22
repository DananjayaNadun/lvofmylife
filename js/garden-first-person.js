export function createStandingView(THREE, camera, canvas) {
  let yaw=.035, pitch=.09, pointer=null, lastX=0, lastY=0;
  const rotation=new THREE.Euler(0,0,0,"YXZ");
  function update() {
    rotation.set(pitch,yaw,0,"YXZ");
    camera.quaternion.setFromEuler(rotation);
    camera.updateMatrixWorld();
  }
  canvas.style.touchAction="none";
  canvas.addEventListener("pointerdown",e=>{
    if(e.button!==0 || pointer!==null) return;
    pointer=e.pointerId; lastX=e.clientX; lastY=e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove",e=>{
    if(e.pointerId!==pointer) return;
    yaw-=(e.clientX-lastX)*.0035;
    pitch=Math.max(-1.35,Math.min(1.35,pitch-(e.clientY-lastY)*.0035));
    lastX=e.clientX; lastY=e.clientY;
    update();
  });
  for(const name of ["pointerup","pointercancel","lostpointercapture"]) {
    canvas.addEventListener(name,e=>{ if(e.pointerId===pointer) pointer=null; });
  }
  function reset() { yaw=.035; pitch=.09; update(); }
  reset();
  return {update,reset};
}
