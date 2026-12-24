import * as THREE from 'three';

// Project the moving skeleton onto a small alpha mask instead of re-rendering
// the village's depth map on every step. All coordinates here are world units.
export function createShadow(scene, actor) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d');
  const texture=new THREE.CanvasTexture(canvas);
  texture.generateMipmaps=false;
  texture.minFilter=THREE.LinearFilter;
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(4,4),
    new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,color:0x22213e,opacity:.48}));
  shadow.rotation.x=-Math.PI/2;
  scene.add(shadow);
  const tmp=new THREE.Vector3();
  const origin=actor.group.position;
  function project(bone,y=0,z=0) {
    tmp.set(0,y,z).applyMatrix4(bone.matrixWorld).sub(origin);
    return [tmp.x+tmp.y*87/90,tmp.z+tmp.y*47/90];
  }
  function stroke(width,...points) {
    ctx.lineWidth=width;
    ctx.beginPath();
    for(const p of points) ctx.lineTo(...p);
    ctx.stroke();
  }
  ctx.lineCap=ctx.lineJoin='round';
  ctx.setTransform(32,0,0,32,32,48);
  return function updateShadow() {
    const lift = actor.airHeight || 0;
    shadow.position.set(origin.x + 1, origin.y - lift + .019, origin.z + .5);
    const s = THREE.MathUtils.clamp(1 - lift * 0.32, 0.5, 1);
    shadow.scale.set(s, s, s);
    shadow.material.opacity = 0.46 * (0.4 + 0.6 * s);
    actor.group.updateMatrixWorld();
    ctx.clearRect(-1,-1.5,4,4);
    for(const {thigh,knee,arm,elbow} of actor.limbs) {
      stroke(.17,project(thigh),project(knee),project(knee,-.37),project(knee,-.37,.13));
      stroke(.14,project(arm),project(elbow),project(elbow,-.32));
    }
    stroke(.58,project(actor.hips),project(actor.body,.5));
    stroke(.48,project(actor.body,.5),project(actor.head,.12));
    const [x,z]=project(actor.head,.2);
    ctx.beginPath();
    ctx.ellipse(x,z,.49,.46,0,0,Math.PI*2);
    ctx.fill();
    texture.needsUpdate=true;
  };
}
