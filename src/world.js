import { breeze } from './breeze.js';
import * as THREE from 'three';
import { batch } from './batch.js';
import { createSky } from './sky.js';

const MAT = {
  grass: new THREE.MeshStandardMaterial({ color: 0x9bc559, roughness: 1, flatShading: true }),
  road: new THREE.MeshStandardMaterial({ color: 0x9193a1, roughness: 1 }),
  roadEdge: new THREE.MeshStandardMaterial({ color: 0xeacc9c, roughness: 1 }),
  roadLine: new THREE.MeshStandardMaterial({ color: 0xf7edcf, roughness: 1 }),
  sand: new THREE.MeshStandardMaterial({ color: 0xe7d5a3, roughness: 1, flatShading: true }),
  water: new THREE.MeshStandardMaterial({ color: 0x269da9, roughness: 0.25, metalness: 0.05, transparent: true, opacity: 0.88, flatShading: true }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x674442, roughness: 1, flatShading: true }),
  leaves: [0x247861, 0x4c9952, 0x8bb63d, 0x246665].map(color => new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true })),
  white: new THREE.MeshStandardMaterial({ color: 0xfff5dc, roughness: 1, flatShading: true }),
  dark: new THREE.MeshStandardMaterial({ color: 0x3e554f, roughness: 1, flatShading: true }),
  wood: new THREE.MeshStandardMaterial({ color: 0xa97a4f, roughness: 1, flatShading: true }),
  metal: new THREE.MeshStandardMaterial({ color: 0x526c67, roughness: 0.8, flatShading: true }),
  stone: new THREE.MeshStandardMaterial({ color: 0xa9afa0, roughness: 1, flatShading: true }),
};

const materialCache = new Map();
function cachedMaterial(color) {
  if (!materialCache.has(color)) {
    materialCache.set(color, new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true }));
  }
  return materialCache.get(color);
}

const TREE_TRUNK_GEOMETRY = new THREE.CylinderGeometry(0.23, 0.34, 2.8, 6);
const TREE_CROWN_GEOMETRY = new THREE.IcosahedronGeometry(1.55, 0);
const RIPPLE_GEOMETRY = new THREE.RingGeometry(0.46, 0.5, 24).rotateX(-Math.PI / 2);

function mesh(geometry, material, x = 0, y = 0, z = 0, shadows = true) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  object.castShadow = shadows;
  object.receiveShadow = shadows;
  return object;
}

function box(w, h, d, material, x = 0, y = h / 2, z = 0) {
  return mesh(new THREE.BoxGeometry(w, h, d), material, x, y, z);
}

let seed = 8291;
function random() {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}
function range(min, max) { return min + random() * (max - min); }

function roofGeometry(width, depth, height) {
  const w = width / 2;
  const d = depth / 2;
  const positions = new Float32Array([
    -w, 0, d, w, 0, d, 0, height, d,
    -w, 0, -d, w, 0, -d, 0, height, -d,
  ]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex([0, 1, 2, 5, 4, 3, 3, 0, 2, 3, 2, 5, 1, 4, 5, 1, 5, 2, 0, 3, 4, 0, 4, 1]);
  geometry.computeVertexNormals();
  return geometry;
}

function createHouse(scene, colliders, options) {
  const { x, z, rotation = 0, color = 0xf0cf9d, roof = 0xc86f55, width = 8, depth = 7 } = options;
  const group = new THREE.Group();
  const wall = cachedMaterial(color);
  const roofMat = cachedMaterial(x < 0 ? 0x33435c : roof);
  const trim = cachedMaterial(0x54383b);
  const glass = cachedMaterial(0x32617a);
  const doorMat = cachedMaterial(0x668376);

  group.add(box(width, 3.7, depth, wall, 0, 1.85, 0));
  const roofMesh = mesh(roofGeometry(width + 0.8, depth + 0.8, 2), roofMat, 0, 3.7, 0);
  group.add(roofMesh);
  group.add(box(0.75, 2.1, 0.18, doorMat, 0.6, 1.05, depth / 2 + 0.05));
  group.add(box(0.09, 0.09, 0.09, MAT.metal, 0.85, 1.05, depth / 2 + 0.18));

  for (const wx of [-width * 0.28, width * 0.28]) {
    group.add(box(1.55, 1.25, 0.12, trim, wx, 2.2, depth / 2 + 0.04));
    group.add(box(1.35, 1.05, 0.15, glass, wx, 2.2, depth / 2 + 0.12));
    group.add(box(0.06, 1.05, 0.04, trim, wx, 2.2, depth / 2 + 0.21));
  }
  group.add(box(width * 0.7, 0.22, 1.5, MAT.roadEdge, 0, 0.11, depth / 2 + 0.65));
  group.add(box(0.65, 1.6, 0.65, wall, -width * 0.28, 4.9, -depth * 0.15));
  group.add(box(0.83, 0.15, 0.83, trim, -width * 0.28, 5.72, -depth * 0.15));

  // A small awning gives every porch a lived-in feel.
  const awning = box(3.2, 0.13, 1.25, roofMat, 0.35, 3.05, depth / 2 + 0.55);
  awning.rotation.x = -0.13;
  group.add(awning);
  // Dark timber grid, overhanging tiled eaves and split shop curtains.
  const timber = cachedMaterial(0x593a37);
  for (const side of [-1,1]) {
    group.add(box(width+.98,.23,.28,timber,0,3.69,side*(depth/2+.31)));
    group.add(box(.23,.24,depth+.96,timber,side*(width/2+.33),3.69,0));
    group.add(box(.2,.34,depth+.16,timber,side*width/2,.18,0));
    for(let i=-2;i<=2;i++) group.add(box(.17,3.72,.135,timber,side*width/2,1.86,i*depth*.245));
    group.add(box(.13,1.48,3,glass,side*(width/2+.02),2.07,0));
    for(let i=-4;i<=4;i++) group.add(box(.14,1.53,.05,timber,side*(width/2+.08),2.07,i*.365));
    for(const y of [1.33,2.34,2.83]) group.add(box(.22,.085,3.13,timber,side*(width/2+.04),y,0));
    for(let i=0;i<4;i++) group.add(box(.075,3.4,.09,timber,side*(width*.5-.16-i*.165),1.7,depth/2+.08));
  }
  for(let i=0;i<5;i++) group.add(box(.48,.62,.05,cachedMaterial(x<0?0x245176:0xd43a25),i*.51-.61,2.61,depth/2+1.08));
  group.add(box(.24,.21,depth+1,roofMat,0,5.7,0));
  group.position.set(x, 0, z);
  group.rotation.y = rotation;
  scene.add(group);

  const turned = Math.abs(Math.sin(rotation)) > 0.5;
  colliders.push({
    type: 'box', x, z,
    hx: (turned ? depth : width) / 2,
    hz: (turned ? width : depth) / 2,
  });
  return group;
}

function createTree(scene, colliders, x, z, scale = 1, colorIndex = 0) {
  const group = new THREE.Group();
  const trunk = mesh(TREE_TRUNK_GEOMETRY, MAT.trunk, 0, 1.4, 0);
  group.add(trunk);
  for(let i=0;i<9;i++) {
    const a=i*2.39996;
    const foliage=mesh(TREE_CROWN_GEOMETRY,MAT.leaves[(i%3===0?2:colorIndex)],Math.cos(a)*1.49,3.06+(i%4)*.47,Math.sin(a)*1.49);
    foliage.scale.set(.53,.43,.56);
    foliage.rotation.y=a;
    group.add(foliage);
  }

  const crowns = [
    [-0.65, 3.25, 0.1, 1], [0.65, 3.35, 0.15, 1.1],
    [0, 4.25, 0, 1.15], [0.05, 3.3, -0.75, 0.9],
  ];
  for (const [cx, cy, cz, cs] of crowns) {
    const crown = mesh(TREE_CROWN_GEOMETRY, cy>4 ? MAT.leaves[2] : MAT.leaves[colorIndex % 4], cx, cy, cz);
    crown.scale.set(cs*1.09, cs * .94, cs*1.09);
    crown.rotation.set(range(0, 1), range(0, 1), range(0, 1));
    group.add(crown);
  }
  group.position.set(x, 0, z);
  group.scale.setScalar(scale);
  scene.add(group);
  colliders.push({ type: 'circle', x, z, radius: 0.55 * scale });
  return group;
}

function createBench(scene, x, z, rotation = 0) {
  const group = new THREE.Group();
  group.add(box(2.8, 0.16, 0.65, MAT.wood, 0, 0.75, 0));
  group.add(box(2.8, 0.65, 0.13, MAT.wood, 0, 1.15, -0.3));
  for (const sx of [-1.05, 1.05]) {
    group.add(box(0.15, 0.75, 0.15, MAT.metal, sx, 0.375, 0));
  }
  group.position.set(x, 0, z);
  group.rotation.y = rotation;
  scene.add(group);
}

function createPicnicTable(scene, x, z) {
  const group = new THREE.Group();
  for (let i = -2; i <= 2; i++) group.add(box(0.48, 0.13, 2.7, MAT.wood, i * 0.48, 1.05, 0));
  for (const side of [-1, 1]) {
    group.add(box(0.65, 0.14, 2.8, MAT.wood, side * 1.25, 0.62, 0));
    for (const end of [-0.9, 0.9]) {
      const leg = box(0.16, 1.05, 0.16, MAT.wood, side * 0.75, 0.52, end);
      leg.rotation.z = side * -0.3;
      group.add(leg);
    }
  }
  group.position.set(x, 0, z);
  group.rotation.y = 0.3;
  scene.add(group);
}

function createPond(scene, colliders) {
  const cx = 34, cz = -28, rx = 11, rz = 7.5;
  const shore = mesh(new THREE.CircleGeometry(1, 32), MAT.sand, cx, 0.035, cz, false);
  shore.rotation.x = -Math.PI / 2;
  shore.scale.set(rx + 1.6, rz + 1.6, 1);
  shore.receiveShadow = true;
  scene.add(shore);
  const water = mesh(new THREE.CircleGeometry(1, 32), MAT.water, cx, 0.065, cz, false);
  water.rotation.x = -Math.PI / 2;
  water.scale.set(rx, rz, 1);
  water.userData.dynamic = true;
  scene.add(water);
  colliders.push({ type: 'ellipse', x: cx, z: cz, rx: rx + 0.25, rz: rz + 0.25 });

  const rippleMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false });
  const rippleWaterTint = new THREE.Color(0x73c4c5);
  const rippleFoamTint = new THREE.Color(0xd9f2df);
  const rippleTint = new THREE.Color();
  const rippleData = [];
  const rippleCount = 6;
  for (let i = 0; i < rippleCount; i++) {
    rippleData.push({ x: cx + range(-5, 5), z: cz + range(-3, 3), phase: i / rippleCount });
  }
  const ripples = new THREE.InstancedMesh(RIPPLE_GEOMETRY, rippleMaterial, rippleCount);
  ripples.castShadow = false;
  ripples.receiveShadow = false;
  ripples.frustumCulled = false;
  ripples.userData.dynamic = true;
  const rippleDummy = new THREE.Object3D();
  function placeRipples(time) {
    for (let i = 0; i < rippleCount; i++) {
      const data = rippleData[i];
      const phase = (time * 0.16 + data.phase) % 1;
      const scale = 0.7 + phase * 5;
      rippleDummy.position.set(data.x, 0.085, data.z);
      rippleDummy.scale.set(scale, 1, scale);
      rippleDummy.updateMatrix();
      ripples.setMatrixAt(i, rippleDummy.matrix);
      // Fade each ring toward the water colour instead of relying on per-ring opacity.
      rippleTint.copy(rippleWaterTint).lerp(rippleFoamTint, 1 - phase);
      ripples.setColorAt(i, rippleTint);
    }
    ripples.instanceMatrix.needsUpdate = true;
    if (ripples.instanceColor) ripples.instanceColor.needsUpdate = true;
    ripples.material.opacity = 0.18 + Math.sin(time * 1.1) * 0.03;
  }
  placeRipples(0);
  scene.add(ripples);

  // Sun glints drifting across the pond surface.
  const glintMaterial = new THREE.MeshBasicMaterial({ color: 0xfffbe6, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide });
  const glintGeometry = new THREE.PlaneGeometry(0.55, 0.1);
  const glintCount = 24;
  const glints = new THREE.InstancedMesh(glintGeometry, glintMaterial, glintCount);
  glints.castShadow = false;
  glints.receiveShadow = false;
  glints.frustumCulled = false;
  glints.userData.dynamic = true;
  const glintData = Array.from({ length: glintCount }, () => ({
    x: cx + range(-rx * 0.78, rx * 0.78), z: cz + range(-rz * 0.72, rz * 0.72),
    phase: range(0, Math.PI * 2), speed: range(0.55, 1.35),
  }));
  const glintDummy = new THREE.Object3D();
  function placeGlints(time) {
    for (let i = 0; i < glintCount; i++) {
      const data = glintData[i];
      const twinkle = Math.max(0, Math.sin(time * data.speed * 1.6 + data.phase * 3));
      glintDummy.position.set(
        data.x + Math.sin(time * 0.25 + data.phase) * 0.9,
        0.086,
        data.z + Math.cos(time * 0.21 + data.phase) * 0.5,
      );
      glintDummy.rotation.set(-Math.PI / 2, 0, time * 0.2 * data.speed + data.phase);
      glintDummy.scale.set(0.25 + twinkle * 1.15, 0.45 + twinkle * 0.55, 1);
      glintDummy.updateMatrix();
      glints.setMatrixAt(i, glintDummy.matrix);
    }
    glints.instanceMatrix.needsUpdate = true;
  }
  placeGlints(0);
  scene.add(glints);

  for (let i = 0; i < 19; i++) {
    const a = (i / 19) * Math.PI * 2 + range(-0.08, 0.08);
    const stone = mesh(new THREE.DodecahedronGeometry(range(0.25, 0.55), 0), MAT.stone,
      cx + Math.cos(a) * (rx + 0.35), range(0.1, 0.25), cz + Math.sin(a) * (rz + 0.35));
    stone.scale.y = 0.65;
    stone.rotation.y = range(0, Math.PI);
    scene.add(stone);
  }

  const reedsMat = new THREE.MeshStandardMaterial({ color: 0x6f9b5d, roughness: 1 });
  for (let i = 0; i < 24; i++) {
    const a = range(0, Math.PI * 2);
    const reed = mesh(new THREE.CylinderGeometry(0.025, 0.04, range(0.7, 1.3), 4), reedsMat,
      cx + Math.cos(a) * (rx + 0.8), 0.5, cz + Math.sin(a) * (rz + 0.8), false);
    reed.rotation.z = range(-0.15, 0.15);
    scene.add(reed);
  }
  return { water, ripples, placeRipples, placeGlints };
}

function createUtilityPoles(scene, colliders) {
  const positions = [54, 30, 6, -18, -42, -66];
  const x = -5.95;
  for (const z of positions) {
    scene.add(mesh(new THREE.CylinderGeometry(0.11, 0.17, 7.7, 7), MAT.wood, x, 3.85, z));
    scene.add(box(2.1, 0.14, 0.16, MAT.wood, x, 7.25, z));
    colliders.push({ type: 'circle', x, z, radius: 0.22 });
    for (const dx of [-0.8, 0, 0.8]) {
      scene.add(mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.22, 6), MAT.white, x + dx, 7.43, z));
    }
  }
  const wireMat = new THREE.LineBasicMaterial({ color: 0x4d5d55, transparent: true, opacity: 0.75 });
  const wirePositions = [];
  for (let i = 0; i < positions.length - 1; i++) {
    for (const dx of [-0.8, 0, 0.8]) {
      const z1 = positions[i], z2 = positions[i + 1];
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(x + dx, 7.52, z1),
        new THREE.Vector3(x + dx, 6.7, (z1 + z2) / 2),
        new THREE.Vector3(x + dx, 7.52, z2),
      ]);
      const points = curve.getPoints(18);
      for (let p = 0; p < points.length - 1; p++) {
        const a = points[p], b = points[p + 1];
        wirePositions.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
    }
  }
  const wireGeometry = new THREE.BufferGeometry();
  wireGeometry.setAttribute('position', new THREE.Float32BufferAttribute(wirePositions, 3));
  scene.add(new THREE.LineSegments(wireGeometry, wireMat));
}

function createFlowers(scene) {
  const count = 180;
  const geometry = new THREE.IcosahedronGeometry(0.09, 0);
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true });
  const flowers = new THREE.InstancedMesh(geometry, material, count);
  const dummy = new THREE.Object3D();
  const colors = [new THREE.Color(0xffe59a), new THREE.Color(0xfff4d8), new THREE.Color(0xe9a79a), new THREE.Color(0xc3d8ef)];
  let placed = 0;
  while (placed < count) {
    const x = range(-63, 63), z = range(-65, 62);
    if (Math.abs(x) < 8 || Math.abs(z + 8) < 6 || ((x - 34) / 13) ** 2 + ((z + 28) / 9) ** 2 < 1) continue;
    dummy.position.set(x, 0.24, z);
    dummy.scale.setScalar(range(0.7, 1.4));
    dummy.updateMatrix();
    flowers.setMatrixAt(placed, dummy.matrix);
    flowers.setColorAt(placed, colors[Math.floor(random() * colors.length)]);
    placed++;
  }
  flowers.castShadow = false;
  scene.add(flowers);
}

function createBirds(scene) {
  // A small flock of instanced gull-like silhouettes. Wing tips flap in the
  // vertex shader, so the whole flock is one draw call and zero CPU geometry work.
  const count = 14;
  const positions = new Float32Array([
    0, 0, .24, -.72, 0, -.02, -.16, 0, -.15,
    0, 0, .24, .16, 0, -.15, .72, 0, -.02,
  ]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const flapTime = { value: 0 };
  const birdMaterial = new THREE.MeshBasicMaterial({ color: 0x4c6660, transparent: true, opacity: 0.78, side: THREE.DoubleSide });
  birdMaterial.onBeforeCompile = shader => {
    shader.uniforms.uTime = flapTime;
    shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `vec3 transformed = vec3( position );
       float phase = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 0.9;
       transformed.y += sin( uTime * 6.5 + phase ) * abs( transformed.x ) * 0.85 + abs( transformed.x ) * 0.1;`
    );
  };
  const birds = new THREE.InstancedMesh(geometry, birdMaterial, count);
  birds.name = 'birds';
  birds.frustumCulled = false;
  const paths = [];
  for (let i = 0; i < count; i++) {
    paths.push({
      cx: -14 + range(-18, 18), cz: -34 + range(-16, 16),
      ax: range(22, 42), az: range(14, 28),
      y: range(15, 27),
      speed: range(0.045, 0.085) * (i % 2 ? 1 : -1),
      phase: range(0, Math.PI * 2), wobble: range(0.7, 1.6),
      scale: range(0.8, 1.3),
    });
  }
  scene.add(birds);
  const dummy = new THREE.Object3D();
  return function placeBirds(time) {
    flapTime.value = time;
    for (let i = 0; i < count; i++) {
      const p = paths[i];
      const a = time * p.speed + p.phase;
      const x = p.cx + Math.cos(a) * p.ax;
      const z = p.cz + Math.sin(a) * p.az;
      const tx = -Math.sin(a) * p.ax * p.speed;
      const tz = Math.cos(a) * p.az * p.speed;
      dummy.position.set(x, p.y + Math.sin(time * 0.6 + p.phase) * p.wobble, z);
      dummy.rotation.set(0, Math.atan2(tx, tz), Math.sin(a * 2 + p.phase) * 0.18);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      birds.setMatrixAt(i, dummy.matrix);
    }
    birds.instanceMatrix.needsUpdate = true;
  };
}

function mergeStaticWorld(root) {
  const groups = new Map();
  root.updateMatrixWorld(true);
  let originalCount = 0;
  root.traverse(object => {
    if (!object.isMesh || object.isInstancedMesh || object.userData.dynamic || object.material.map) return;
    center.setFromMatrixPosition(object.matrixWorld);
    const key = center.y > .17
      ? Math.floor(center.x / 36) + ',' + Math.floor(center.z / 36)
      : 'ground';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(object);
    originalCount++;
  });
  const casters = [];
  let floor;
  for (const [key, objects] of groups) {
    // Draw paint, curbs and asphalt ahead of the full ground plane, so
    // depth rejection skips covered pixels instead of shading them repeatedly.
    if (key === 'ground') objects.sort((a,b)=>b.position.y-a.position.y);
    const mesh=batch(root,objects,true);
    mesh.geometry.computeBoundingBox();
    mesh.geometry.computeBoundingSphere();
    if(key!=='ground') {
      casters.push(mesh.geometry);
      continue;
    }
    floor=mesh;
    floor.renderOrder=2;
    mesh.material=mesh.material.clone();
    const pos=mesh.geometry.attributes.position;
    const uv=new Float32Array(pos.count*2);
    for(let i=0;i<pos.count;i++) {
      uv[i*2]=.5+pos.getX(i)/164;
      uv[i*2+1]=.5-pos.getZ(i)/164;
    }
    mesh.geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  }
  for (const child of [...root.children]) {
    if (child.isGroup && !child.children.length) child.removeFromParent();
  }
  return {floor,casters,stats:{originalCount, mergedCount:originalCount-groups.size}};
}
const center = new THREE.Vector3();

export function createWorld(scene) {
  seed = 8291;
  const colliders = [];
  const root = new THREE.Group();
  root.name = 'summer-world';
  scene.add(root);

  const ground = mesh(new THREE.PlaneGeometry(190, 190), MAT.grass, 0, 0, 0, false);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  root.add(ground);
  const sky = createSky(scene,random);

  for (const x of [-5.7,5.7]) root.add(box(.8,.06,142,MAT.roadEdge,x,.03,-3));
  root.add(box(10.6, 0.075, 142, MAT.road, 0, 0.055, -3));
  for (const z of [-12.85,-3.15]) root.add(box(108,.06,.7,MAT.roadEdge,0,.035,z));
  root.add(box(108, 0.075, 9, MAT.road, 0, 0.06, -8));
  for (const x of [-6.5, 6.5]) {
    for (const [z,l] of [[32.5,71],[-43.5,61]]) root.add(box(1.25,.12,l,MAT.roadEdge,x,.08,z));
  }
  for (const z of [-13.6,-2.4]) {
    for(const x of [-30,30]) root.add(box(48,.12,1.1,MAT.roadEdge,x,.08,z));
  }
  for (const side of [-1,1]) {
    for (const [z,len] of [[32,70],[-43,60]]) root.add(box(.11,.01,len,MAT.roadLine,side*4.97,.103,z));
    for(let z=-65;z<=65;z+=3) {
      if(Math.abs(z+8)<6) continue;
      root.add(box(.25,.15,2.985,MAT.stone,side*5.42,.08,z));
    }
  }
  for (let z = -66; z < 65; z += 7) {
    if (z > -16 && z < 1) continue;
    root.add(box(0.17, 0.025, 3.1, MAT.roadLine, 0, 0.105, z));
  }
  for (let x = -48; x <= 48; x += 7) {
    if (Math.abs(x) < 9) continue;
    root.add(box(3, 0.025, 0.15, MAT.roadLine, x, 0.11, -8));
  }
  for (const z of [-16, 1]) {
    for (let x = -4; x <= 4; x += 1.35) root.add(box(0.7, 0.025, 2.2, MAT.roadLine, x, 0.115, z));
  }

  createHouse(root, colliders, { x: -14.5, z: 30, rotation: Math.PI / 2, color: 0xe8c997, roof: 0xbb6f57 });
  createHouse(root, colliders, { x: 15, z: 27, rotation: -Math.PI / 2, color: 0xf2dcad, roof: 0xcf7657, width: 8.5 });
  createHouse(root, colliders, { x: -15, z: 5, rotation: Math.PI / 2, color: 0xd9c7a8, roof: 0x9f6670 });
  createHouse(root, colliders, { x: 15.5, z: 6, rotation: -Math.PI / 2, color: 0xe5b892, roof: 0xc8614c });
  createHouse(root, colliders, { x: -15.5, z: -30, rotation: Math.PI / 2, color: 0xf0d5a6, roof: 0xb96e51, width: 9 });
  createHouse(root, colliders, { x: 15, z: -51, rotation: -Math.PI / 2, color: 0xd6d6b0, roof: 0x718d7a });
  createHouse(root, colliders, { x: -39, z: -18, rotation: 0, color: 0xe8d8b7, roof: 0x9b7563, width: 7.5 });
  createHouse(root, colliders, { x: 46, z: 2, rotation: Math.PI, color: 0xf0c99e, roof: 0xbc6d51, width: 8 });

  const pond = createPond(root, colliders);
  createPicnicTable(root, -29, -24);
  createBench(root, 22, -20, Math.PI * 0.78);
  createBench(root, -25, 19, -Math.PI / 2);
  colliders.push(
    { type: 'box', x: -29, z: -24, hx: 1.7, hz: 1.7 },
    { type: 'box', x: 22, z: -20, hx: 1.35, hz: 1.35 },
    { type: 'box', x: -25, z: 19, hx: 0.75, hz: 1.55 },
  );

  const treePositions = [
    [-34, 29, 1.5, 1], [-27, 35, 1, 0], [-45, 36, 1.25, 2], [29, 35, 1.25, 1],
    [42, 29, 1.45, 0], [27, 17, 0.9, 2], [-28, 8, 1.15, 1], [-42, 4, 1.35, 0],
    [34, 9, 1.2, 2], [-31, -35, 1.35, 1], [-42, -42, 1.1, 3], [31, -48, 1.4, 0],
    [45, -45, 1.15, 1], [50, -18, 1.2, 2], [-53, -25, 1.25, 0], [53, 46, 1.4, 1],
    [-55, 51, 1.25, 2], [6, -61, 1.1, 0], [-7, -62, 1.3, 1],
  ];
  for (const [x, z, scale, color] of treePositions) createTree(root, colliders, x, z, scale, color);

  for (let i = 0; i < 24; i++) {
    const x = range(-62, 62), z = range(-62, 58);
    if (Math.abs(x) < 10 || Math.abs(z + 8) < 8 || ((x - 34) / 15) ** 2 + ((z + 28) / 11) ** 2 < 1) { i--; continue; }
    const blocked = colliders.some(c => c.type === 'box' && Math.abs(x - c.x) < c.hx + 4 && Math.abs(z - c.z) < c.hz + 4);
    if (blocked) { i--; continue; }
    createTree(root, colliders, x, z, range(0.65, 1.05), i % 4);
  }

  createUtilityPoles(root, colliders);
  createFlowers(root);
  village(root,colliders);

  for (let i = 0; i < 8; i++) {
    root.add(box(0.12, 1.05, 0.12, MAT.white, -24 + i * 1.4, 0.52, 42));
    if (i < 7) root.add(box(1.4, 0.1, 0.1, MAT.white, -23.3 + i * 1.4, 0.72, 42));
  }
  root.add(box(5, 0.09, 3.5, cachedMaterial(0x987954), 28, 0.06, 46));
  for (let i = 0; i < 5; i++) {
    for (let j = 0; j < 3; j++) {
      root.add(mesh(new THREE.IcosahedronGeometry(0.28, 0), MAT.leaves[(i + j) % 4], 26.2 + i * 0.85, 0.28, 44.9 + j * 0.9));
    }
  }

  colliders.push({type:'box',x:-19.1,z:42,hx:4.96,hz:.06,height:1.05});
  const birds = createBirds(root);
  const train = railway(root);
  const wind = breeze(scene,random);
  const baked = mergeStaticWorld(root);
  root.matrixAutoUpdate = false;

  function canMove(x, z, radius = 0.42) {
    if (Math.abs(x) > 70 || z > 66 || z < -70) return false;
    for (const c of colliders) {
      if (c.type === 'box') {
        if (Math.abs(x - c.x) < c.hx + radius && Math.abs(z - c.z) < c.hz + radius) return false;
      } else if (c.type === 'circle') {
        if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.radius + radius) ** 2) return false;
      } else if (c.type === 'ellipse') {
        if (((x - c.x) / (c.rx + radius)) ** 2 + ((z - c.z) / (c.rz + radius)) ** 2 < 1) return false;
      }
    }
    return true;
  }

  function update(dt, time = 0, player = null) {
    train(time);
    wind(time, player);
    birds(time);
    pond.placeRipples(time);
    pond.placeGlints(time);
    pond.water.material.opacity = 0.94 + Math.sin(time * 0.8) * 0.025;
  }

  function height(x,z) {
    if (Math.abs(x)<5.32 || (Math.abs(z+8)<4.51 && Math.abs(x)<54)) return .106;
    if (Math.abs(x)<7.15 || (Math.abs(z+8)<6.2 && Math.abs(x)<54)) return .148;
    if (Math.abs(x-28)<2.5 && Math.abs(z-46)<1.75) return .11;
    return .006;
  }

  function cameraLimit(origin,dir,distance) {
    for (const c of colliders) {
      if (c.type==='ellipse' || Math.abs(c.x-origin.x)>distance+6 || Math.abs(c.z-origin.z)>distance+6) continue;
      const hx=(c.hx ?? c.radius)+.22, hz=(c.hz ?? c.radius)+.22;
      const dx=dir.x || 1e-8, dz=dir.z || 1e-8;
      const x1=(c.x-origin.x-hx)/dx, x2=(c.x-origin.x+hx)/dx;
      const z1=(c.z-origin.z-hz)/dz, z2=(c.z-origin.z+hz)/dz;
      const near=Math.max(0,Math.min(x1,x2),Math.min(z1,z2));
      if(near < Math.min(distance,Math.max(x1,x2),Math.max(z1,z2))
        && origin.y+near*dir.y < (c.height ?? 6)) distance=Math.max(.65,near);
    }
    return distance;
  }
  return { colliders, canMove, height, cameraLimit, sky, update, ...baked };
}

function village(root,colliders) {
  const charcoal = cachedMaterial(0x212e43), vermilion = cachedMaterial(0xe63717);
  const cream = cachedMaterial(0xffedc2), gold = cachedMaterial(0xffb332);
  const cube = new THREE.BoxGeometry();
  function rect(x,y,z,w,h,d,material) {
    const item = mesh(cube,material,x,y,z);
    item.scale.set(w,h,d);
    root.add(item);
    return item;
  }
  function post(x,z,radius,height) {
    colliders.push({type:'circle',x,z,radius,height});
  }
  function sign(x,y,z,w,h,label,background,foreground) {
    const canvas=document.createElement('canvas');
    canvas.width=512;
    canvas.height=256;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle=background;
    ctx.fillRect(0,0,512,256);
    ctx.strokeStyle=ctx.fillStyle=foreground;
    ctx.lineWidth=6;
    ctx.strokeRect(12,12,488,232);
    ctx.font='bold 136px "Yu Gothic", sans-serif';
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.fillText(label,256,131,444);
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    const plate=mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map}),x,y,z,false);
    root.add(plate);
  }
  // Shrine approach
  for (const side of [-1,1]) {
    const x=side*3.86;
    rect(x,3.21,14,.51,6.42,.49,vermilion);
    rect(x,.51,14,.61,1.02,.62,charcoal);
    rect(x,1,14,.66,.11,.67,gold);
    rect(x,6.06,14,.81,.15,.82,charcoal);
    post(x,14,.39,6.5);
    rect(side*5.05,6.68,14,1.65,.28,.91,charcoal).rotation.z=side*.13;
    rect(side*5.02,6.46,14,1.62,.19,.72,vermilion).rotation.z=side*.13;
  }
  rect(0,6.58,14,8.62,.28,.91,charcoal);
  rect(0,6.34,14,8.62,.25,.72,vermilion);
  rect(0,5.1,14,9.86,.31,.31,vermilion);
  rect(0,5.71,14,.54,1.05,.39,vermilion);
  rect(0,5.68,14.27,1.08,1.36,.13,gold);
  rect(0,5.68,14.35,.95,1.25,.12,charcoal);
  sign(0,5.68,14.42,.83,.61,'夏','#212e43','#ffcd65');

  const lantern = new THREE.SphereGeometry(1,8,5);
  for (const z of [30,-22,53]) {
    for(const x of [-5.66,5.66]) {
      rect(x,3.4,z,.135,6.8,.135,charcoal);
      post(x,z,.1,6.8);
    }
    for(let i=-9;i<=9;i++) {
      const x=i*.59, y=5.92+.026*x*x;
      rect(x,y,z,.608,.034,.036,charcoal).rotation.z=.076*x;
      if(i%2) continue;
      const light=mesh(lantern,i%4===0?vermilion:cream,x,y-.38,z);
      light.scale.set(.23,.32,.23);
      root.add(light);
      rect(x,y-.095,z,.26,.14,.24,charcoal);
      rect(x,y-.67,z,.24,.073,.22,charcoal);
      rect(x,y-.8,z,.035,.24,.035,gold);
    }
  }
  // Ramune dispenser and a beside-the-road bus stop.
  rect(6.27,1.37,34,1.82,2.74,.96,vermilion);
  colliders.push({type:'box',x:6.27,z:34,hx:.91,hz:.48,height:2.74});
  rect(6.27,1.94,34.49,1.63,1.32,.05,cream);
  for(let j=0;j<3;j++) {
    for(let i=0;i<8;i++) {
      const x=5.58+i*.197, y=1.58+j*.41;
      rect(x,y,34.55,.129,.246,.095,[vermilion,MAT.leaves[1],gold,cachedMaterial(0x158ada)][(j*3+i)%4]);
      rect(x,y+.02,34.605,.131,.075,.016,cream);
    }
    rect(6.27,1.39+j*.41,34.56,1.63,.064,.1,charcoal);
  }
  rect(6.28,.43,34.51,1.19,.31,.12,charcoal);
  rect(6.85,.94,34.52,.38,.44,.11,charcoal);
  sign(6.04,.94,34.536,1.03,.48,'ラムネ','#db3019','#fff2ce');
  rect(-5.66,1.62,35,.097,3.24,.097,charcoal);
  post(-5.66,35,.15,3.6);
  rect(-5.66,2.73,35,1.22,.74,.13,vermilion);
  sign(-5.66,2.73,35.08,1.17,.69,'バス停','#cc3925','#fff5d9');
  rect(-5.66,1.6,35,.66,.98,.115,cream);
  for(let j=0;j<8;j++) rect(-5.66,1.94-j*.09,35.07,.49,.022,.02,charcoal);

  for(const [x,z,s] of [[-8.7,39,1.66],[8.8,39,1.47],[-8.7,21,1.55],[8.2,18,1.7],
    [-9.4,-18,1.9],[10,-24,1.7],[9,-42,1.3],[-9,55,1.3],[9,59,1.5],[-7,-47,1.3]]) {
    createTree(root,colliders,x,z,s,x<0?0:1);
  }
  const shrub=new THREE.IcosahedronGeometry(1,0);
  for(const side of [-1,1]) {
    for(let i=0;i<125;i++) {
      const z=range(-67,65);
      if(Math.abs(z+8)<7 || [5,27,30,-30,-51].some(p=>Math.abs(z-p)<3.1)) continue;
      const x=side*range(7.3,9.6);
      const bush=mesh(shrub,MAT.leaves[i%4],x,.36,z);
      bush.scale.set(range(.45,1.1),range(.36,1),range(.4,1.23));
      root.add(bush);
    }
    for (const z of [38,19,-20,48,-40]) {
      for (let i=-2;i<=2;i++) rect(6.93*side,.53,z+i*1.44,.14,1.06,.14,cream);
      for (const y of [.48,.89]) rect(6.93*side,y,z,.095,.115,5.85,cream);
      colliders.push({type:'box',x:6.93*side,z,hx:.08,hz:2.95,height:1.06});
    }
  }
  // Sunflower clusters
  const disc=new THREE.CylinderGeometry(.18,.18,.059,10).rotateX(Math.PI/2);
  for (let i=0;i<92;i++) {
    const x=(i%2?-1:1)*range(7.16,8.3),z=[37,21,-18,49][Math.floor(i/2)%4]+range(-2,2);
    const h=range(.84,1.63);
    rect(x,h/2,z,.037,h,.037,MAT.leaves[0]);
    root.add(mesh(disc,gold,x,h,z));
    const center=mesh(disc,cachedMaterial(0x733715),x,h,z+.035);
    center.scale.set(.55,.55,1);
    root.add(center);
    rect(x+.1,h*.61,z,.32,.065,.135,MAT.leaves[1]).rotation.z=.52;
  }
  // Stepping stones lead away from the crossing to the pond and picnic clearing.
  for(const [start,end,side] of [[-16,-24,-1],[16,-21,1]]) {
    for(let i=0;i<14;i++) {
      const t=i/13;
      const x=start+side*(10*t+1.3*Math.sin(t*Math.PI)), z=-15+(end+15)*t;
      const stone=mesh(shrub,cachedMaterial(i%3===0?0xded0a3:0xc6c39d),x,.018,z);
      stone.scale.set(.76,.068,.59);
      stone.rotation.y=i*1.3;
      root.add(stone);
    }
  }
  // Lakeside rest pavilion
  for (const x of [31.7,36.3]) for (const z of [-17,-14.9]) {
    rect(x,1.57,z,.2,3.14,.2,charcoal);
    post(x,z,.14,3.2);
  }
  rect(34,3.12,-16,5.83,.26,3.46,vermilion);
  root.add(mesh(roofGeometry(6.3,4,1.42),charcoal,34,3.23,-16));
  createBench(root,34,-16,Math.PI);
  colliders.push({type:'box',x:34,z:-16,hx:1.41,hz:.37,height:1.47});
  // Forested perimeter with gaps for mountain views.
  for(let i=0;i<160;i++) {
    const angle=i*Math.PI/80;
    const radius=Math.cos(angle)<-.63?range(88,96):range(76,87);
    const grove=mesh(TREE_CROWN_GEOMETRY,MAT.leaves[i%4],Math.sin(angle)*radius,1,Math.cos(angle)*radius,false);
    grove.scale.set(range(2,5),range(2,7),range(2,5));
    root.add(grove);
  }
}

// Elevated local line beyond the northern walking boundary.
function railway(root) {
  const rail=cachedMaterial(0x455268), concrete=cachedMaterial(0x9193a1);
  const jade=cachedMaterial(0x167468), glass=cachedMaterial(0x24415c);
  const train=new THREE.Group();
  root.add(box(202,.65,4.3,concrete,0,3.2,-76));
  for(const z of [-77,-75]) root.add(box(202,.13,.18,rail,0,3.59,z));
  for(let x=-96;x<=96;x+=12) {
    root.add(box(1.16,3.2,2.65,concrete,x,1.6,-76));
    root.add(box(3.2,.6,3.2,concrete,x,2.7,-76));
    root.add(box(.125,5,.13,rail,x,6,-78));
    root.add(box(.125,.12,2.44,rail,x,8.45,-77));
  }
  root.add(box(202,.035,.035,rail,0,8.35,-76));
  for(let i=-1;i<=1;i++) {
    const x=i*14.7;
    train.add(box(14.4,2.89,2.84,MAT.white,x,5.4,0));
    train.add(box(14.44,.68,2.9,jade,x,4.52,0));
    train.add(box(14.5,.22,2.93,rail,x,6.88,0));
    train.add(box(6,.36,1.7,concrete,x,7.09,0));
    for(let j=-5;j<=5;j++) {
      const door=Math.abs(j)===4;
      train.add(box(1.03,door?2.23:1.05,2.95,door?jade:glass,x+j*1.25,door?5.28:5.8,0));
      if(door) train.add(box(.75,1,3,glass,x+j*1.25,5.8,0));
    }
    for(const dx of [-5,5]) train.add(box(2,.54,2.58,rail,x+dx,3.86,0));
    for(const dx of [-7.21,7.21]) train.add(box(.04,1.21,2.62,glass,x+dx,5.81,0));
  }
  batch(train,[...train.children]);
  train.position.set(-17,0,-76);
  root.parent.add(train);
  return t=>{ train.position.x=((t*12+116)%266)-133; };
}
