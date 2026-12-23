import * as THREE from 'three';

// Single meadow buffer. Blade tips bend in a travelling wave, roots stay fixed,
// and blades lean away from the player as they walk through.
export function breeze(scene,random) {
  const pos=[], colors=[], tips=[];
  const green=[0x739844,0x749f42,0xe4dc6c,0x639446].map(c=>new THREE.Color(c));
  for(let i=0;i<4100;i++) {
    const x=146*random()-73, z=144*random()-72;
    if(Math.abs(x)<7.2 || (Math.abs(z+8)<6.25 && Math.abs(x)<54)
        || ((x-34)/12.5)**2+((z+28)/9)**2<1) continue;
    const tint=green[i%4];
    for(let j=-1;j<=1;j++) {
      const h=.11+.26*random(), u=x+j*.12;
      pos.push(u-.05,0,z,u+.05,0,z+.045,u+j*.11,h,z);
      colors.push(tint.r*.4,tint.g*.55,tint.b*.65,tint.r*.4,tint.g*.55,tint.b*.65,tint.r,tint.g,tint.b);
      tips.push(0,0,h);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setAttribute('tip',new THREE.Float32BufferAttribute(tips,1));
  const grass=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
  const time={value:0};
  const playerPos={value:new THREE.Vector3(0,-999,0)};
  const playerPush={value:0};
  grass.onBeforeCompile=shader=>{
    shader.uniforms.breeze=time;
    shader.uniforms.playerPos=playerPos;
    shader.uniforms.playerPush=playerPush;
    shader.vertexShader='uniform float breeze; uniform vec3 playerPos; uniform float playerPush; attribute float tip;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',
      `vec3 transformed=position;
       vec2 away=position.xz-playerPos.xz;
       float reach=1.0-smoothstep(0.35,2.6,length(away));
       transformed.xz+=normalize(away+vec2(1e-4))*tip*reach*playerPush*0.62;
       transformed.x+=tip*.3*sin(position.z*.4+position.x*.74+breeze*2.6);`
    );
  };
  scene.add(new THREE.Mesh(geometry,grass));

  const leaf=new THREE.OctahedronGeometry(.085);
  const leaves=new THREE.InstancedMesh(leaf,new THREE.MeshBasicMaterial({color:0xdce375}),85);
  const dummy=new THREE.Object3D();
  const seeds=Array.from({length:leaves.count},()=>[random()*20,random()*125,random()*7]);
  leaves.frustumCulled=false;
  scene.add(leaves);
  function update(t,player=null) {
    time.value=t;
    if (player) {
      playerPos.value.set(player.x,0,player.z);
      playerPush.value=player.speed??0;
    }
    seeds.forEach(([x,z,h],i)=>{
      const age=(t*.105+h)%1;
      dummy.position.set(x-11+age*4+Math.sin(t+i),6.8*(1-age),z-63+Math.sin(2*age+i));
      dummy.rotation.set(t*1.5+i,i+t,age*8);
      dummy.scale.set(.92,.18,.49).multiplyScalar(Math.sin(age*Math.PI));
      dummy.updateMatrix();
      leaves.setMatrixAt(i,dummy.matrix);
    });
    leaves.instanceMatrix.needsUpdate=true;
  }
  update.setPlayer=(x,z,speed)=>{ playerPos.value.set(x,0,z); playerPush.value=speed; };
  update(0);
  return update;
}
