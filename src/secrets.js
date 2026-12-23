import * as THREE from 'three';

const cream = new THREE.MeshStandardMaterial({ color: 0xfff5df, roughness: 1, flatShading: true, side: THREE.DoubleSide });
const gold = new THREE.MeshBasicMaterial({ color: 0xffd777, transparent: true, opacity: 0.6, side: THREE.DoubleSide });

function add(parent, geometry, material, x = 0, y = 0, z = 0) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  object.castShadow = false;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function crane() {
  const group = new THREE.Group();
  const body = add(group, new THREE.TetrahedronGeometry(0.25, 0), cream, 0, 0.2, 0);
  body.scale.set(1, 0.65, 1.35);
  const wingGeometry = new THREE.BufferGeometry();
  wingGeometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.72, 0.48, -0.08, 0.28, 0.02, 0.25], 3));
  wingGeometry.computeVertexNormals();
  const left = add(group, wingGeometry, cream, 0, 0.23, 0);
  const right = add(group, wingGeometry, cream, 0, 0.23, 0);
  right.scale.x = -1;
  const neck = add(group, new THREE.ConeGeometry(0.08, 0.52, 3), cream, 0, 0.4, 0.25);
  neck.rotation.x = -0.55;
  add(group, new THREE.ConeGeometry(0.045, 0.25, 4), new THREE.MeshStandardMaterial({ color: 0xdca45b, flatShading: true }), 0, 0.64, 0.45).rotation.x = Math.PI / 2;
  return group;
}

function cat() {
  const group = new THREE.Group();
  const orange = new THREE.MeshStandardMaterial({ color: 0xcc8b53, roughness: 1, flatShading: true });
  const dark = new THREE.MeshBasicMaterial({ color: 0x3f453b });
  const body = add(group, new THREE.SphereGeometry(0.32, 8, 6), orange, 0, 0.3, 0);
  body.scale.set(0.85, 1.1, 1.25);
  add(group, new THREE.SphereGeometry(0.24, 8, 6), orange, 0, 0.56, 0.27);
  for (const side of [-1, 1]) {
    add(group, new THREE.ConeGeometry(0.1, 0.25, 4), orange, side * 0.14, 0.79, 0.25);
    add(group, new THREE.SphereGeometry(0.025, 5, 4), dark, side * 0.085, 0.59, 0.485);
  }
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.27, -0.28), new THREE.Vector3(0.4, 0.35, -0.42),
    new THREE.Vector3(0.48, 0.68, -0.25), new THREE.Vector3(0.32, 0.73, -0.1),
  ]);
  add(group, new THREE.TubeGeometry(tailCurve, 12, 0.055, 5, false), orange);
  return group;
}

function bottle() {
  const group = new THREE.Group();
  const glass = new THREE.MeshStandardMaterial({ color: 0x79b9a0, roughness: 0.2, transparent: true, opacity: 0.68, flatShading: true });
  const paper = new THREE.MeshStandardMaterial({ color: 0xf2dfae, roughness: 1 });
  add(group, new THREE.CylinderGeometry(0.16, 0.2, 0.55, 8), glass, 0, 0.31, 0);
  add(group, new THREE.CylinderGeometry(0.085, 0.11, 0.25, 8), glass, 0, 0.7, 0);
  add(group, new THREE.CylinderGeometry(0.09, 0.09, 0.1, 8), new THREE.MeshStandardMaterial({ color: 0x9a724b, roughness: 1 }), 0, 0.86, 0);
  const note = add(group, new THREE.CylinderGeometry(0.07, 0.07, 0.36, 10), paper, 0, 0.33, 0);
  note.rotation.z = 0.2;
  group.rotation.z = -0.22;
  return group;
}

function kite() {
  const group = new THREE.Group();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.65, 0, -0.46, 0, 0, 0, -0.75, 0, 0.46, 0, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ color: 0xdf7e62, roughness: 1, side: THREE.DoubleSide, flatShading: true });
  add(group, geometry, material, 0, 0.5, 0);
  const spar = new THREE.MeshStandardMaterial({ color: 0xf8dca5, roughness: 1 });
  const vertical = add(group, new THREE.CylinderGeometry(0.015, 0.015, 1.38, 4), spar, 0, 0.47, 0.015);
  const horizontal = add(group, new THREE.CylinderGeometry(0.015, 0.015, 0.9, 4), spar, 0, 0.5, 0.015);
  horizontal.rotation.z = Math.PI / 2;
  const lineMaterial = new THREE.LineBasicMaterial({ color: 0xf5e3bd });
  const tail = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.25, 0), new THREE.Vector3(0.2, -0.65, 0),
    new THREE.Vector3(-0.18, -1.05, 0), new THREE.Vector3(0.12, -1.5, 0),
  ]);
  group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(tail.getPoints(18)), lineMaterial));
  group.rotation.set(-0.15, 0.3, -0.25);
  return group;
}

function tinyDoor() {
  const group = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: 0xa85343, roughness: 1, flatShading: true });
  const stone = new THREE.MeshStandardMaterial({ color: 0xb7b5a0, roughness: 1, flatShading: true });
  add(group, new THREE.BoxGeometry(0.62, 0.9, 0.12), red, 0, 0.47, 0);
  add(group, new THREE.BoxGeometry(0.14, 1.03, 0.24), stone, -0.39, 0.52, -0.02);
  add(group, new THREE.BoxGeometry(0.14, 1.03, 0.24), stone, 0.39, 0.52, -0.02);
  add(group, new THREE.BoxGeometry(0.92, 0.15, 0.24), stone, 0, 1.04, -0.02);
  add(group, new THREE.SphereGeometry(0.035, 6, 5), new THREE.MeshStandardMaterial({ color: 0xe2b85d, metalness: 0.3 }), 0.2, 0.48, 0.09);
  add(group, new THREE.BoxGeometry(0.9, 0.1, 0.45), stone, 0, 0.05, 0.13);
  return group;
}

export const SECRET_DATA = [
  { id: 'crane', title: 'A paper passenger', copy: 'A little paper crane, patiently waiting for a breeze and its next great adventure.', hint: 'Someone left something at the picnic table.', position: [-29, 1.17, -24], make: crane, float: true },
  { id: 'cat', title: 'The neighborhood supervisor', copy: 'A very busy cat taking a very important break from doing absolutely nothing.', hint: 'A warm porch is a good place for a nap.', position: [10.4, 0.12, 27], make: cat },
  { id: 'bottle', title: 'A note for the tide', copy: 'The paper inside says: “I hope today feels a little slower than yesterday.”', hint: 'Look where the water meets the western shore.', position: [21.1, 0.16, -28], make: bottle, float: true },
  { id: 'kite', title: 'A runaway afternoon', copy: 'The string broke, but the old tree has been taking good care of this runaway kite.', hint: 'One old tree has something bright in its branches.', position: [-32.6, 1.1, 28.5], make: kite, markerOffset: -1 },
  { id: 'door', title: 'The smallest front door', copy: 'No one knows who lives here. The welcome mat suggests someone with very small shoes.', hint: 'The last tree at the north end has an unusual tenant.', position: [6, 0.12, -60.35], make: tinyDoor },
];

export function createSecrets(scene) {
  return SECRET_DATA.map((data, index) => {
    const group = new THREE.Group();
    const model = data.make();
    group.add(model);
    const ring = add(group, new THREE.RingGeometry(0.48, 0.51, 32), gold.clone(), 0, data.markerOffset ?? 0.025, 0);
    ring.rotation.x = -Math.PI / 2;
    ring.castShadow = false;
    const spark = add(group, new THREE.OctahedronGeometry(0.065, 0), gold.clone(), 0, (data.markerOffset ?? 0) + 0.8, 0);
    spark.castShadow = false;
    group.position.set(...data.position);
    scene.add(group);
    return { ...data, index, group, model, ring, spark, baseY: data.position[1], found: false };
  });
}

export function updateSecrets(secrets, time) {
  for (const secret of secrets) {
    if (secret.found) continue;
    secret.ring.rotation.z = time * 0.45;
    secret.ring.material.opacity = 0.35 + Math.sin(time * 2 + secret.index) * 0.15;
    secret.spark.rotation.y = time * 1.4;
    secret.spark.position.y = (secret.markerOffset ?? 0) + 0.78 + Math.sin(time * 2.2 + secret.index) * 0.12;
    if (secret.float) secret.model.position.y = Math.sin(time * 1.8 + secret.index) * 0.045;
  }
}
