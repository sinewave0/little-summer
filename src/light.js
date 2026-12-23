import * as THREE from 'three';

// Static sun and sky. Sample the same lighting for every triangle just once.
export const sunPosition = new THREE.Vector3(-87,90,-47);
const light = sunPosition.clone().normalize();
const sky = new THREE.Color(0xc1dfff).multiplyScalar(1.88/Math.PI);
const earth = new THREE.Color(0xdaa6a3).multiplyScalar(1.88/Math.PI);
const sun = new THREE.Color(0xffe3ad).multiplyScalar(2.55/Math.PI);

export function bakeLight(geometry) {
  const {color,normal,position} = geometry.attributes;
  const n=new THREE.Vector3(), sunlight=new THREE.Color(), tint=new THREE.Color(), paint=new THREE.Color();
  for(let i=0;i<position.count;i+=3) {
    n.fromBufferAttribute(normal,i);
    tint.copy(earth).lerp(sky,.5+.5*n.y).add(sunlight.copy(sun).multiplyScalar(Math.max(0,n.dot(light))));
    for(let j=i;j<i+3;j++) {
      paint.fromBufferAttribute(color,j).multiply(tint);
      const ao=.78+.22*Math.min(1,Math.abs(position.getY(j))/.85);
      if(position.getY(j)>.17 || n.y<.9) paint.multiplyScalar(ao);
      color.setXYZ(j,paint.r,paint.g,paint.b);
    }
  }
  geometry.deleteAttribute('normal');
}

// Render silhouettes once from overhead, shearing each vertex along the sun ray.
// The ground then costs a single filtered lookup, including on the low tier.
export function bakeShadows(renderer,world,size) {
  const material=world.floor.material;
  if(world.mask?.width===size) return;
  world.mask?.dispose();
  const mask=world.mask=new THREE.WebGLRenderTarget(size,size,{
    depthBuffer:false,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,
  });
  const scene=new THREE.Scene();
  const ink=new THREE.ShaderMaterial({
    uniforms:{sun:{value:sunPosition}},
    vertexShader:`
      uniform vec3 sun;
      void main(){
        vec2 ground = position.xz - position.y*sun.xz/sun.y;
        gl_Position = vec4(ground.x/82., -ground.y/82., 0., 1.);
      }`,
    fragmentShader:'void main(){gl_FragColor=vec4(.59,.69,.82,1.);}',
    side:THREE.DoubleSide,
  });
  for(const geometry of world.casters) {
    const mesh=new THREE.Mesh(geometry,ink);
    mesh.frustumCulled=false;
    scene.add(mesh);
  }
  scene.background=new THREE.Color(0xffffff);
  renderer.setRenderTarget(mask);
  renderer.render(scene,new THREE.Camera());
  renderer.setRenderTarget(null);
  ink.dispose();
  material.map=mask.texture;
  material.needsUpdate=true;
}
