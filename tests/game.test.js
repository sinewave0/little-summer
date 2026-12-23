import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3 } from 'three';
import { Motion, WALK, RUN, ACCEL_RATE } from '../src/motion.js';
import { Character } from '../src/character.js';
import { createWorld } from '../src/world.js';
import { SECRET_DATA } from '../src/secrets.js';

// Geometry and gameplay only. Canvas painting is covered by the browser pass.
const ctx = new Proxy({
  createLinearGradient: () => ({ addColorStop() {} }),
}, { get: (obj,key) => obj[key] ?? (()=>{}) });
globalThis.document = { createElement: () => ({getContext: () => ctx}) };
const scene = new Scene();
const world = createWorld(scene);

test('all five interactions are reachable from spawn on foot', () => {
  const queue = [[0,42]];
  const visited = new Set(['0,42']);
  const missing = new Set(SECRET_DATA);
  for (const [x,z] of queue) {
    for (const secret of missing) {
      const [sx,,sz] = secret.position;
      if (Math.hypot(x-sx,z-sz)<2.95) missing.delete(secret);
    }
    for (const [dx,dz] of [[.5,0],[-.5,0],[0,.5],[0,-.5]]) {
      const key = [x+dx,z+dz].join(',');
      if (visited.has(key) || !world.canMove(x+dx,z+dz) || !world.canMove(x+dx/2,z+dz/2)) continue;
      queue.push([x+dx,z+dz]);
      visited.add(key);
    }
    if (!missing.size) break;
  }
  assert.deepEqual([...missing].map(s=>s.id), []);
  assert.equal(SECRET_DATA.length,5);
});

test('world geometry, moving train and camera clearance', () => {
  world.update(.016,2);
  assert.ok(!world.canMove(34,-28));
  assert.ok(!world.canMove(6.27,34));
  assert.ok(!world.canMove(3.86,14));
  assert.ok(world.canMove(0,14));
  assert.ok(world.cameraLimit(new Vector3(7,2,27),new Vector3(1,0,0),8)<4.5);
  assert.equal(world.cameraLimit(new Vector3(0,2,42),new Vector3(0,0,1),8),8);
  scene.traverse(o=>{
    if (!o.geometry) return;
    o.geometry.computeBoundingSphere();
    assert.ok(Number.isFinite(o.geometry.boundingSphere.radius));
  });
});

test('same acceleration and top speeds at 30, 60 and 120 Hz', () => {
  for (const hz of [30,60,120]) for (const run of [true,false]) {
    const actor = new Character(new Scene()), motion = new Motion();
    const speed = run ? RUN : WALK;
    for (let i=0;i<hz;i++) motion.advance(actor,world,1/hz,0,1,0,run);
    assert.ok(Math.abs(42-actor.group.position.z-speed*(1-1/ACCEL_RATE))<.001);
    assert.ok(Math.abs(motion.velocity.length()-speed)<.001);
    for(let i=0;i<hz;i++) motion.advance(actor,world,1/hz,0,0,0,false);
    assert.equal(motion.velocity.length(),0);
    assert.ok(actor.weight<.001);
  }
});

test('analog input, reversal, diagonal speed, wall sliding and blocked gait', () => {
  const actor=new Character(new Scene()), motion=new Motion();
  motion.advance(actor,world,.1,.5,0,0,false);
  assert.ok(motion.velocity.length()<WALK*.5);
  motion.advance(actor,world,.033,-1,0,0,false);
  assert.ok(motion.velocity.x<0);
  actor.group.position.set(10.98,0,27);
  for(let i=0;i<15;i++) motion.advance(actor,world,1/60,1,1,0,true);
  assert.ok(motion.velocity.length()<=RUN+.001);
  assert.ok(actor.group.position.x<11.1 && actor.group.position.z<26);
  for(let i=0;i<60;i++) motion.advance(actor,world,1/60,1,0,0,true);
  assert.ok(actor.weight<.001);
});
