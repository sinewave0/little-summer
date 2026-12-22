import * as THREE from 'three';

function part(geometry, material, parent, x, y, z) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

export class Character {
  constructor(scene) {
    this.group = new THREE.Group();
    this.visual = new THREE.Group();
    this.group.add(this.visual);
    this.phase = 0;
    this.heading = Math.PI;

    const skin = new THREE.MeshStandardMaterial({ color: 0xb97852, roughness: 1, flatShading: true });
    const shirt = new THREE.MeshStandardMaterial({ color: 0xffedcf, roughness: 1, flatShading: true });
    const shorts = new THREE.MeshStandardMaterial({ color: 0x4e9588, roughness: 1, flatShading: true });
    const hair = new THREE.MeshStandardMaterial({ color: 0x4d4034, roughness: 1, flatShading: true });
    const straw = new THREE.MeshStandardMaterial({ color: 0xe6bd63, roughness: 1, flatShading: true });
    const ribbon = new THREE.MeshStandardMaterial({ color: 0x5d9487, roughness: 1, flatShading: true });
    const shoe = new THREE.MeshStandardMaterial({ color: 0x795f48, roughness: 1, flatShading: true });
    const eye = new THREE.MeshBasicMaterial({ color: 0x3d3c34 });

    part(new THREE.CylinderGeometry(0.26, 0.31, 0.64, 7), shirt, this.visual, 0, 1.14, 0);
    part(new THREE.CylinderGeometry(0.28, 0.25, 0.3, 7), shorts, this.visual, 0, 0.76, 0);
    part(new THREE.SphereGeometry(0.235, 8, 6), skin, this.visual, 0, 1.66, 0);
    const hairCap = part(new THREE.SphereGeometry(0.242, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, this.visual, 0, 1.7, -0.015);
    hairCap.rotation.x = -0.08;
    part(new THREE.ConeGeometry(0.035, 0.09, 5), skin, this.visual, 0, 1.65, 0.235).rotation.x = Math.PI / 2;
    part(new THREE.SphereGeometry(0.018, 5, 4), eye, this.visual, -0.082, 1.72, 0.213);
    part(new THREE.SphereGeometry(0.018, 5, 4), eye, this.visual, 0.082, 1.72, 0.213);

    const brim = part(new THREE.CylinderGeometry(0.43, 0.46, 0.055, 14), straw, this.visual, 0, 1.87, 0);
    brim.rotation.z = -0.06;
    const crown = part(new THREE.CylinderGeometry(0.21, 0.28, 0.23, 10), straw, this.visual, 0, 1.99, 0);
    crown.rotation.z = -0.06;
    part(new THREE.CylinderGeometry(0.277, 0.283, 0.06, 10), ribbon, this.visual, 0, 1.91, 0);

    this.arms = [];
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.33, 1.39, 0);
      this.visual.add(pivot);
      const sleeve = part(new THREE.CylinderGeometry(0.115, 0.1, 0.25, 6), shirt, pivot, 0, -0.1, 0);
      sleeve.rotation.z = side * -0.08;
      part(new THREE.CylinderGeometry(0.07, 0.06, 0.48, 6), skin, pivot, side * 0.025, -0.43, 0);
      part(new THREE.SphereGeometry(0.075, 6, 5), skin, pivot, side * 0.025, -0.69, 0);
      this.arms.push(pivot);
    }

    this.legs = [];
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.14, 0.73, 0);
      this.visual.add(pivot);
      part(new THREE.CylinderGeometry(0.105, 0.08, 0.53, 6), skin, pivot, 0, -0.29, 0);
      const foot = part(new THREE.BoxGeometry(0.18, 0.12, 0.32), shoe, pivot, 0, -0.59, 0.065);
      foot.rotation.x = -0.05;
      this.legs.push(pivot);
    }

    this.group.position.set(0, 0.12, 42);
    this.group.rotation.y = this.heading;
    scene.add(this.group);
  }

  update(dt, moving, running) {
    if (moving) this.phase += dt * (running ? 13 : 9);
    else this.phase += dt * 2;
    const swing = moving ? Math.sin(this.phase) * (running ? 0.72 : 0.48) : 0;
    const blend = 1 - Math.exp(-dt * 12);
    this.legs[0].rotation.x = THREE.MathUtils.lerp(this.legs[0].rotation.x, swing, blend);
    this.legs[1].rotation.x = THREE.MathUtils.lerp(this.legs[1].rotation.x, -swing, blend);
    this.arms[0].rotation.x = THREE.MathUtils.lerp(this.arms[0].rotation.x, -swing * 0.7, blend);
    this.arms[1].rotation.x = THREE.MathUtils.lerp(this.arms[1].rotation.x, swing * 0.7, blend);
    this.visual.position.y = moving ? Math.abs(Math.sin(this.phase)) * 0.035 : Math.sin(this.phase) * 0.008;
    this.visual.rotation.z = moving ? Math.sin(this.phase * 0.5) * 0.025 : 0;
  }

  face(direction, dt) {
    const target = Math.atan2(direction.x, direction.z);
    const delta = Math.atan2(Math.sin(target - this.heading), Math.cos(target - this.heading));
    this.heading += delta * (1 - Math.exp(-dt * 16));
    this.group.rotation.y = this.heading;
  }
}
