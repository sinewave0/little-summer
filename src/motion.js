import { Vector3 } from 'three';

export const WALK = 6.85;
export const RUN = 11.6;
export const ACCEL_RATE = 72;
export const BRAKE_RATE = 108;
export const REVERSE_RATE = 128;
export const JUMP_VELOCITY = 8.05;
export const GRAVITY = 20.5;
export const FALL_GRAVITY = 29;
export const COYOTE_TIME = 0.12;
export const JUMP_BUFFER = 0.14;

export class Motion {
  velocity = new Vector3();
  target = new Vector3();
  displacement = new Vector3();
  vy = 0;
  yOff = 0;
  grounded = true;
  coyote = 0;
  buffer = 0;
  cut = false;
  jumpHeld = false;
  landingImpact = 0;
  tookOff = false;

  reset() {
    this.velocity.setScalar(0);
    this.vy = 0;
    this.yOff = 0;
    this.grounded = true;
    this.coyote = 0;
    this.buffer = 0;
    this.cut = false;
    this.jumpHeld = false;
    this.landingImpact = 0;
    this.tookOff = false;
  }

  pressJump() {
    this.buffer = JUMP_BUFFER;
    this.jumpHeld = true;
  }

  // A tap still clears the ground. Releasing early only trims a high rise.
  releaseJump() {
    this.jumpHeld = false;
    if (!this.cut && this.vy > 4.2) {
      this.vy *= 0.62;
      this.cut = true;
    }
  }

  advance(actor, world, dt, x, y, yaw, running) {
    const magnitude = Math.hypot(x, y);
    const speed = magnitude > .08 ? (running ? RUN : WALK) / Math.max(1, magnitude) : 0;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const target = this.target.set(x * cos - y * sin, 0, -x * sin - y * cos).multiplyScalar(speed);
    if (speed) actor.face(target, dt);

    // Integrate exponential easing over the frame so that braking distance and
    // the first few steps are independent of the monitor refresh rate.
    // Airborne steering is lighter so a jump keeps its arc.
    const air = this.grounded ? 1 : 0.42;
    const rate = (!speed ? BRAKE_RATE : this.velocity.dot(target) < 0 ? REVERSE_RATE : ACCEL_RATE) * air;
    const blend = -Math.expm1(-rate * dt);
    const delta = this.displacement.copy(this.velocity).sub(target)
      .multiplyScalar(blend / rate).addScaledVector(target, dt);
    this.velocity.lerp(target, blend);
    if (this.velocity.lengthSq() < .0001) this.velocity.setScalar(0);

    const p = actor.group.position;
    const startX = p.x, startZ = p.z;
    const steps = Math.ceil(delta.length() / .18);
    for (let i = 0; i < steps; i++) {
      const dx = delta.x / steps, dz = delta.z / steps;
      if (dx && world.canMove(p.x + dx, p.z)) p.x += dx;
      if (dz && world.canMove(p.x, p.z + dz)) p.z += dz;
    }

    this.landingImpact = 0;
    this.tookOff = false;
    this.buffer = Math.max(0, this.buffer - dt);
    this.coyote = Math.max(0, this.coyote - dt);
    const groundY = world.height(p.x, p.z);
    if (this.grounded) this.coyote = COYOTE_TIME;
    if (this.buffer > 0 && (this.grounded || this.coyote > 0)) {
      this.vy = JUMP_VELOCITY;
      this.grounded = false;
      this.coyote = 0;
      this.buffer = 0;
      this.cut = !this.jumpHeld;
      if (!this.jumpHeld) this.vy *= 0.72;
      this.tookOff = true;
    }
    if (!this.grounded) {
      const g = this.vy > 0 ? GRAVITY : FALL_GRAVITY;
      this.vy -= g * dt;
      this.yOff += this.vy * dt;
      if (this.yOff <= 0) {
        this.yOff = 0;
        this.landingImpact = -this.vy;
        this.vy = 0;
        this.grounded = true;
        this.coyote = COYOTE_TIME;
      }
    }
    p.y = groundY + this.yOff;
    return actor.update(dt, Math.hypot(p.x - startX, p.z - startZ), {
      height: this.yOff, vy: this.vy, grounded: this.grounded,
      landingImpact: this.landingImpact, tookOff: this.tookOff,
    });
  }
}
