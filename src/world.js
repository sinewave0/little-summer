import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const MAT = {
  grass: new THREE.MeshStandardMaterial({ color: 0x8dbd72, roughness: 1, flatShading: true }),
  grassLight: new THREE.MeshStandardMaterial({ color: 0xa8ca7c, roughness: 1, flatShading: true }),
  road: new THREE.MeshStandardMaterial({ color: 0x8e9995, roughness: 1 }),
  roadEdge: new THREE.MeshStandardMaterial({ color: 0xd9d7bd, roughness: 1 }),
  roadLine: new THREE.MeshStandardMaterial({ color: 0xf7edcf, roughness: 1 }),
  sand: new THREE.MeshStandardMaterial({ color: 0xe7d5a3, roughness: 1, flatShading: true }),
  water: new THREE.MeshStandardMaterial({ color: 0x73c4c5, roughness: 0.25, metalness: 0.05, transparent: true, opacity: 0.88, flatShading: true }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x826849, roughness: 1, flatShading: true }),
  leaves: [0x3f8c68, 0x4d9b6d, 0x6ca866, 0x367c63].map(color => new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true })),
  white: new THREE.MeshStandardMaterial({ color: 0xfff5dc, roughness: 1, flatShading: true }),
  dark: new THREE.MeshStandardMaterial({ color: 0x3e554f, roughness: 1, flatShading: true }),
  wood: new THREE.MeshStandardMaterial({ color: 0xa97a4f, roughness: 1, flatShading: true }),
  metal: new THREE.MeshStandardMaterial({ color: 0x526c67, roughness: 0.8, flatShading: true }),
  stone: new THREE.MeshStandardMaterial({ color: 0xa9afa0, roughness: 1, flatShading: true }),
  cloud: new THREE.MeshStandardMaterial({ color: 0xfff4d8, roughness: 1, flatShading: true }),
};

const materialCache = new Map();
function cachedMaterial(color) {
  if (!materialCache.has(color)) {
    materialCache.set(color, new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true }));
  }
  return materialCache.get(color);
}

const TREE_TRUNK_GEOMETRY = new THREE.CylinderGeometry(0.23, 0.34, 2.8, 6);
const TREE_CROWN_GEOMETRY = new THREE.IcosahedronGeometry(1.55, 1);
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
  const roofMat = cachedMaterial(roof);
  const trim = cachedMaterial(0xf8edcf);
  const glass = new THREE.MeshStandardMaterial({ color: 0x78a9ac, roughness: 0.35, metalness: 0.05 });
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
  const leafMat = MAT.leaves[colorIndex % MAT.leaves.length];
  const crowns = [
    [-0.65, 3.25, 0.1, 1], [0.65, 3.35, 0.15, 1.1],
    [0, 4.25, 0, 1.15], [0.05, 3.3, -0.75, 0.9],
  ];
  for (const [cx, cy, cz, cs] of crowns) {
    const crown = mesh(TREE_CROWN_GEOMETRY, leafMat, cx, cy, cz);
    crown.scale.set(cs, cs * 0.9, cs);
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
  return { water, ripples, placeRipples };
}

function createUtilityPoles(scene, colliders) {
  const positions = [54, 30, 6, -18, -42, -66];
  const x = -7.2;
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

function createCloud(scene, x, y, z, scale) {
  const group = new THREE.Group();
  const material = MAT.cloud;
  const geometry = new THREE.IcosahedronGeometry(2.3, 1);
  const parts = [[-3, 0, 0, 1], [0, 0.7, 0, 1.35], [3, 0, 0, 1.1], [0.8, -0.5, 0, 1.25]];
  const puffGeometries = parts.map(([px, py, pz, ps]) => {
    const puff = new THREE.Object3D();
    puff.position.set(px, py, pz);
    puff.scale.set(ps, ps * 0.72, ps);
    puff.updateMatrix();
    const puffGeometry = geometry.clone();
    puffGeometry.applyMatrix4(puff.matrix);
    return puffGeometry;
  });
  const cloudGeometry = mergeGeometries(puffGeometries, false);
  puffGeometries.forEach(item => item.dispose());
  group.add(mesh(cloudGeometry, material, 0, 0, 0, false));
  group.position.set(x, y, z);
  group.scale.setScalar(scale);
  group.userData.speed = range(0.25, 0.55);
  group.userData.dynamic = true;
  scene.add(group);
  return group;
}

function createDistantHills(scene) {
  const colors = [0x8eb485, 0x9cbd88, 0x7da77e];
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2;
    const radius = range(85, 110);
    const hillMat = cachedMaterial(colors[i % colors.length]);
    const hill = mesh(new THREE.IcosahedronGeometry(range(12, 24), 1), hillMat,
      Math.cos(angle) * radius, range(-9, -3), Math.sin(angle) * radius, false);
    hill.scale.y = range(0.65, 1.25);
    scene.add(hill);
  }
}

function createSun(scene) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(64, 64, 4, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(255,248,205,1)');
  gradient.addColorStop(0.18, 'rgba(255,235,170,.9)');
  gradient.addColorStop(0.5, 'rgba(255,220,145,.2)');
  gradient.addColorStop(1, 'rgba(255,220,145,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, fog: false,
  }));
  sprite.position.set(-52, 48, -105);
  sprite.scale.set(42, 42, 1);
  scene.add(sprite);
}

function createBirds(scene) {
  const birds = [];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -0.65, 0, 0, 0, 0.18, 0, 0, 0.18, 0, 0.65, 0, 0,
  ], 3));
  const birdMaterial = new THREE.LineBasicMaterial({ color: 0x526c67, transparent: true, opacity: 0.65 });
  for (let i = 0; i < 6; i++) {
    const group = new THREE.Group();
    group.add(new THREE.LineSegments(geometry, birdMaterial));
    group.userData.origin = new THREE.Vector3(-35 + i * 12, 20 + range(-3, 5), -55 - range(0, 22));
    group.userData.dynamic = true;
    group.position.copy(group.userData.origin);
    group.scale.setScalar(range(0.7, 1.2));
    scene.add(group);
    birds.push(group);
  }
  return birds;
}

function mergeStaticWorld(root) {
  root.updateMatrixWorld(true);
  const buckets = new Map();
  let originalCount = 0;
  root.traverse(object => {
    if (!object.isMesh || object.isInstancedMesh || Array.isArray(object.material)) return;
    for (let parent = object; parent; parent = parent.parent) {
      if (parent.userData.dynamic) return;
    }
    originalCount++;
    const key = `${object.material.uuid}/${object.castShadow}/${object.receiveShadow}`;
    if (!buckets.has(key)) buckets.set(key, { material: object.material, cast: object.castShadow, receive: object.receiveShadow, objects: [] });
    buckets.get(key).objects.push(object);
  });

  let mergedCount = 0;
  const mergedSources = new Set();
  const retainedSources = new Set();
  for (const bucket of buckets.values()) {
    if (bucket.objects.length < 2) {
      for (const object of bucket.objects) retainedSources.add(object.geometry);
      continue;
    }
    const geometries = bucket.objects.map(object => {
      let geometry = object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone();
      for (const name of Object.keys(geometry.attributes)) {
        if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name);
      }
      geometry.applyMatrix4(object.matrixWorld);
      return geometry;
    });
    const geometry = mergeGeometries(geometries, false);
    geometries.forEach(item => item.dispose());
    if (!geometry) continue;
    geometry.computeBoundingSphere();
    const combined = new THREE.Mesh(geometry, bucket.material);
    combined.castShadow = bucket.cast;
    combined.receiveShadow = bucket.receive;
    combined.name = 'merged-static-world';
    combined.matrixAutoUpdate = false;
    root.add(combined);
    for (const object of bucket.objects) {
      mergedSources.add(object.geometry);
      object.removeFromParent();
    }
    mergedCount += bucket.objects.length - 1;
  }
  // Release the hundreds of one-off geometry objects now folded into the merged meshes.
  for (const geometry of mergedSources) {
    if (!retainedSources.has(geometry)) geometry.dispose();
  }
  return { originalCount, mergedCount };
}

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
  createSun(root);

  root.add(box(12.2, 0.06, 142, MAT.roadEdge, 0, 0.03, -3));
  root.add(box(10.6, 0.075, 142, MAT.road, 0, 0.055, -3));
  root.add(box(108, 0.06, 10.4, MAT.roadEdge, 0, 0.035, -8));
  root.add(box(108, 0.075, 9, MAT.road, 0, 0.06, -8));
  for (const x of [-6.5, 6.5]) root.add(box(1.25, 0.12, 142, MAT.roadEdge, x, 0.08, -3));
  for (const z of [-13.6, -2.4]) root.add(box(108, 0.12, 1.1, MAT.roadEdge, 0, 0.08, z));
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
  createDistantHills(root);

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

  const clouds = [
    createCloud(root, -42, 28, -68, 1.5), createCloud(root, 22, 34, -76, 1.8),
    createCloud(root, 63, 26, -40, 1.1), createCloud(root, -65, 24, 5, 1.15),
    createCloud(root, 15, 31, 45, 0.9), createCloud(root, -18, 25, -48, 1.05),
  ];
  const birds = createBirds(root);
  const stats = mergeStaticWorld(root);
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

  function update(dt, time = 0) {
    for (const cloud of clouds) {
      cloud.position.x += cloud.userData.speed * dt;
      if (cloud.position.x > 100) cloud.position.x = -100;
    }
    pond.placeRipples(time);
    pond.water.material.opacity = 0.86 + Math.sin(time * 0.8) * 0.025;
    for (let i = 0; i < birds.length; i++) {
      const bird = birds[i];
      bird.position.x = bird.userData.origin.x + Math.sin(time * 0.09 + i) * 14;
      bird.position.y = bird.userData.origin.y + Math.sin(time * 0.7 + i * 2) * 0.8;
      bird.scale.y = 0.75 + Math.sin(time * 6 + i) * 0.3;
    }
  }

  return { colliders, canMove, update, stats };
}
