import * as THREE from 'three';

// A continuous painted panorama. Only its rotation relative to the camera matters.
export function createSky(scene, random) {
  const canvas = document.createElement('canvas');
  canvas.width = 4096;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  function wash(y, end, ...colors) {
    const grad = ctx.createLinearGradient(0, y, 0, end);
    colors.forEach((color, i) => grad.addColorStop(i / (colors.length - 1), color));
    ctx.fillStyle = grad;
  }
  function oval(x,y,w,h) {
    ctx.beginPath();
    ctx.ellipse(x,y,w,h,0,0,Math.PI*2);
    ctx.fill();
  }
  wash(170, 515, '#217dc9','#4ba7e4','#98daf5','#fff0cc');
  ctx.fillRect(0,0,4096,1024);
  for (let i=0; i<22; i++) {
    const x = i*188 + 55, y = 418 + random()*62, s = .55 + random()*.8;
    const puffs = [];
    for(let j=0;j<55;j++) {
      const u = random()*2-1;
      const v = random()*(1-u*u);
      puffs.push([u*124, -v*95, 8+random()*28]);
    }
    for(const offset of [-4096,0,4096]) {
      ctx.save();
      ctx.translate(x+offset,y);
      ctx.scale(s,s);
      wash(-106,20,'#ffe6be','#fff5d9','#d0e3f1','#b3d8ee');
      for(const [a,b,r] of puffs) oval(a,b,r*1.32,r);
      wash(-96,0,'#fff8df','#fff1d3','#ffedcc00');
      for(const [a,b,r] of puffs) oval(a-4,b-5,r*1.25,r*.85);
      ctx.restore();
    }
  }
  // The cylinder seam is behind the starting view.
  ctx.save();
  ctx.translate(2076,512);
  wash(-165,0,'#7d99c5','#abc9db','#ffedc8');
  const ridge = [[-300,0],[-170,-46],[-88,-91],[-25,-149],[-6,-151],[10,-148],[24,-150],[80,-96],[165,-42],[305,0]];
  ctx.beginPath();
  for(const [x,y] of ridge) ctx.lineTo(x,y);
  ctx.fill();
  ctx.fillStyle='#fff6df';
  ctx.beginPath();
  for(const [x,y] of ridge.slice(2,7)) ctx.lineTo(x,y);
  for(const [x,y] of [[91,-89],[48,-116],[54,-103],[23,-126],[27,-108],[13,-123],[9,-113],[-1,-129],[-24,-100],[-18,-122],[-53,-94],[-43,-112]]) ctx.lineTo(x,y);
  ctx.fill();
  ctx.restore();
  for(let layer=0;layer<3;layer++){
    ctx.fillStyle=['#93bcca','#73a9ae','#579894'][layer];
    ctx.beginPath();
    ctx.moveTo(0,660);
    for(let x=0;x<=4096;x+=4){
      const a=x*Math.PI/2048;
      ctx.lineTo(x,469+layer*16+Math.sin(a*13+layer)*13+Math.cos(a*29)*6+Math.sin(a*53)*3+random()*4);
    }
    ctx.lineTo(4096,660);
    ctx.fill();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  const sky = new THREE.Mesh(new THREE.CylinderGeometry(169,169,265.5,96,1,true),
    new THREE.MeshBasicMaterial({map,side:THREE.BackSide,fog:false,depthWrite:false}));
  sky.renderOrder = 10;
  scene.add(sky);
  scene.background = new THREE.Color('#217dc9');
  return sky;
}
