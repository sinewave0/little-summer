import { Vector3 } from 'three';

export const WALK = 6.15;
export const RUN = 10.5;

export class Motion {
  velocity = new Vector3();
  target = new Vector3();
  displacement = new Vector3();

  reset() {
    this.velocity.setScalar(0);
  }

  advance(actor, world, dt, x, y, yaw, running) {
    const magnitude = Math.hypot(x,y);
    const speed = magnitude > .08 ? (running ? RUN : WALK) / Math.max(1,magnitude) : 0;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const target = this.target.set(x*cos-y*sin, 0, -x*sin-y*cos).multiplyScalar(speed);
    if (speed) actor.face(target,dt);

    // Integrate exponential easing over the frame so that braking distance and
    // the first few steps are independent of the monitor refresh rate.
    const rate = !speed ? 44 : this.velocity.dot(target) < 0 ? 52 : 31;
    const blend = -Math.expm1(-rate*dt);
    const delta = this.displacement.copy(this.velocity).sub(target)
      .multiplyScalar(blend/rate).addScaledVector(target,dt);
    this.velocity.lerp(target,blend);
    if (this.velocity.lengthSq() < .0001) this.reset();

    const p = actor.group.position;
    const startX = p.x, startZ = p.z;
    // Short substeps preserve sliding at corners even on slow frames.
    const steps = Math.ceil(delta.length()/.18);
    for (let i=0; i<steps; i++) {
      const dx = delta.x/steps, dz = delta.z/steps;
      if (dx && world.canMove(p.x+dx,p.z)) p.x+=dx;
      if (dz && world.canMove(p.x,p.z+dz)) p.z+=dz;
    }
    p.y = world.height(p.x,p.z);
    return actor.update(dt, Math.hypot(p.x-startX,p.z-startZ));
  }
}
