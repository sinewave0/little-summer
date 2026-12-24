import * as THREE from 'three';

export function createDust(scene) {
  const count = 40;
  const pos = new Float32Array(count * 3);
  const vel = new Float32Array(count * 3);
  const life = new Float32Array(count);
  for (let i = 0; i < count; i++) pos[i * 3 + 1] = -20;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xf4e2bf,
    size: 0.085,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 2;
  scene.add(points);

  function burst(x, y, z, power = 1) {
    let left = Math.min(count, 10 + Math.round(power * 8));
    for (let i = 0; i < count && left > 0; i++) {
      if (life[i] > 0) continue;
      const a = Math.random() * Math.PI * 2;
      const sp = (0.7 + Math.random() * 1.5) * (0.65 + power * 0.35);
      pos[i * 3] = x + Math.cos(a) * 0.12;
      pos[i * 3 + 1] = y + 0.04;
      pos[i * 3 + 2] = z + Math.sin(a) * 0.12;
      vel[i * 3] = Math.cos(a) * sp;
      vel[i * 3 + 1] = 0.55 + Math.random() * 1.35 * power;
      vel[i * 3 + 2] = Math.sin(a) * sp;
      life[i] = 0.28 + Math.random() * 0.22;
      left--;
    }
    points.visible = true;
    geo.attributes.position.needsUpdate = true;
  }

  function update(dt) {
    let any = false;
    for (let i = 0; i < count; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      if (life[i] <= 0) {
        pos[i * 3 + 1] = -20;
        continue;
      }
      any = true;
      vel[i * 3 + 1] -= 4.2 * dt;
      pos[i * 3] += vel[i * 3] * dt;
      pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
      pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
    }
    if (any) geo.attributes.position.needsUpdate = true;
    else points.visible = false;
  }

  return {
    burst,
    update,
    dispose() {
      scene.remove(points);
      geo.dispose();
      mat.dispose();
    },
  };
}
