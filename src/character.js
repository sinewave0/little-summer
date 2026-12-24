import { createShadow } from './shadow.js';
import * as THREE from 'three';
import { batch } from './batch.js';

const ink = 0x283048, hair = 0x41293a, skin = 0xeaa06b, cotton = 0xfff1cb;
const red = 0xe3412e, straw = 0xffbe49, denim = 0x315388;
function joint(parent,x,y,z) {
  const pivot = new THREE.Group();
  pivot.position.set(x,y,z);
  parent.add(pivot);
  return pivot;
}
function piece(parent,geometry,color,x,y,z) {
  const part = new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color}));
  part.position.set(x,y,z);
  parent.add(part);
  return part;
}
function oval(parent,color,x,y,z,w,h,d) {
  const part = piece(parent,new THREE.SphereGeometry(1,10,7),color,x,y,z);
  part.scale.set(w,h,d);
  return part;
}
function tube(parent,color,x,y,z,top,bottom,height) {
  return piece(parent,new THREE.CylinderGeometry(top,bottom,height,12),color,x,y,z);
}
function block(parent,color,x,y,z,w,h,d) {
  return piece(parent,new THREE.BoxGeometry(w,h,d),color,x,y,z);
}

export class Character {
  constructor(scene) {
    this.group = joint(scene,0,.095,42);
    this.heading = this.group.rotation.y = Math.PI;
    this.phase = this.weight = this.sprint = this.time = this.bank = 0;
    this.airBlend = this.spring = this.springV = 0;
    this.idleTime = 0;
    this.bored = 0;
    this.reducedMotion = false;
    const hips = this.hips = joint(this.group,0,.76,0);
    const body = this.body = joint(hips,0,0,0);
    tube(body, cotton,0,.34,0,.247,.29,.58);
    tube(body, denim,0,.035,0,.25,.235,.2);
    tube(body, skin,0,.655,0,.112,.115,.17);
    tube(body,red,0,.623,0,.15,.195,.065);
    // Canvas daypack with a flap, gusset, straps and brass fasteners.
    block(body,0x8c3426,0,.345,-.276,.432,.47,.22);
    block(body,red,0,.365,-.302,.414,.438,.211);
    block(body,0xff6735,0,.47,-.406,.438,.17,.046);
    block(body,cotton,0,.478,-.434,.129,.064,.012);
    const head = this.head = joint(body,0,.89,0);
    oval(head,skin,0,0,0,.273,.286,.257);
    oval(head,hair,0,.065,-.075,.287,.28,.247);
    for(let i=-2;i<=2;i++) oval(head,hair,i*.088,.161,.173,.078,.09,.074);
    const hat = joint(head,0,.194,0);
    hat.rotation.z = -.061;
    hat.rotation.x = -.065;
    tube(hat,0xcb712c,0,-.009,0,.49,.485,.027);
    tube(hat,straw,0,.016,0,.475,.5,.033);
    tube(hat,straw,0,.13,0,.254,.322,.235);
    tube(hat,red,0,.074,0,.309,.325,.074);
    this.limbs = [];
    for (const side of [-1,1]) {
      oval(head,skin,.257*side,-.035,0,.048,.065,.048);
      oval(head,ink,.102*side,.009,.235,.022,.04,.014);
      oval(head,0xee7957,.155*side,-.064,.201,.043,.02,.013);
      block(body,0x813f27,side*.148,.31,-.422,.046,.18,.023);
      block(body,straw,side*.148,.329,-.44,.055,.043,.017);
      oval(body,0xa34425,side*.199,.45,0,.044,.21,.202);
      const arm = joint(body,.285*side,.53,0);
      arm.rotation.z = side*.115;
      tube(arm,cotton,0,-.075,0,.106,.117,.226);
      oval(arm,cotton,0,.017,0,.104,.066,.104);
      tube(arm,skin,0,-.268,0,.072,.064,.19);
      const elbow = joint(arm,0,-.335,0);
      tube(elbow,skin,0,-.136,0,.067,.055,.293);
      oval(elbow,skin,0,-.303,.013,.067,.091,.08);
      const thigh = joint(hips,.131*side,0,0);
      tube(thigh,denim,0,-.119,0,.126,.129,.276);
      tube(thigh,0x5177a1,0,-.245,0,.134,.136,.057);
      tube(thigh,skin,0,-.306,0,.085,.076,.144);
      const knee = joint(thigh,0,-.337,0);
      tube(knee,skin,0,-.133,0,.079,.055,.315);
      tube(knee,cotton,0,-.267,0,.073,.067,.147);
      tube(knee,red,0,-.219,0,.074,.074,.023);
      oval(knee,red,0,-.348,.044,.101,.079,.156);
      block(knee,cotton,0,-.399,.047,.18,.045,.278);
      this.limbs.push({side,arm,elbow,thigh,knee});
    }
    // Merge once per moving joint, retaining independent knees and elbows.
    for(const p of [...hat.children]) head.attach(p);
    const joints = [];
    hips.traverse(o => joints.push(o));
    for (const o of joints) {
      if(o.isGroup) {
        const parts = o.children.filter(c=>c.isMesh);
        if(parts.length) batch(o,parts);
      }
    }
    this.updateShadow = createShadow(scene,this);
    this.update(0,0);
  }

  face(direction,dt) {
    const angle = Math.atan2(direction.x,direction.z)-this.heading;
    const delta = Math.atan2(Math.sin(angle),Math.cos(angle));
    this.heading += delta*(1-Math.exp(-16*dt));
    this.group.rotation.y = this.heading;
    this.bank = THREE.MathUtils.clamp(-delta*.2,-.22,.22);
  }

  update(dt,distance,air = null) {
    const speed = dt ? distance/dt : 0;
    const smooth = THREE.MathUtils.damp;
    this.time += dt;
    // After a long quiet spell the idle fidgets give way to a bored look-around.
    const still = speed < .05;
    this.idleTime = still && dt ? this.idleTime + dt : 0;
    this.bored = smooth(this.bored, this.idleTime > 60 ? 1 : 0, 2.5, dt);
    // Airborne pose blend and the takeoff/landing squash-and-stretch spring.
    this.airHeight = air ? air.height : 0;
    const airborne = air && !air.grounded;
    this.airBlend = smooth(this.airBlend, airborne ? 1 : 0, 22, dt);
    if (!this.reducedMotion && air) {
      if (air.tookOff) {
        this.spring = -0.2;
        this.springV = 8.2;
      }
      if (air.landingImpact > 0) {
        this.springV = -Math.min(air.landingImpact, 9) * 1.55;
      }
    }
    if (dt) {
      const steps = Math.max(1,Math.ceil(dt/.016)), h = dt/steps;
      for (let i=0;i<steps;i++) {
        this.springV += (-150*this.spring - 13*this.springV) * h;
        this.spring += this.springV * h;
      }
      this.spring = THREE.MathUtils.clamp(this.spring,-.3,.25);
    }
    const squash = this.reducedMotion ? 0 : this.spring;
    this.group.scale.set(1-squash*.4, 1+squash, 1-squash*.4);
    this.weight = smooth(this.weight,Math.min(speed/3,1),27,dt);
    this.sprint = smooth(this.sprint,THREE.MathUtils.smoothstep(speed,6.4,11.4),18,dt);
    const w=this.weight, run=this.sprint, a=this.airBlend;
    const oldStep = Math.floor(this.phase/Math.PI);
    // Feet leave the ground without stepping: freeze the gait while airborne.
    this.phase += distance * Math.PI / (1.02 + .48 * run) * (1 - a);
    const swing = Math.cos(this.phase) * w * (1 - a);
    const lift = Math.sin(this.phase) * w * (1 - a);
    const rising = airborne && air.vy > 0.15 ? 1 : 0;
    const falling = airborne && air.vy < -0.15 ? 1 : 0;
    for (const { side, arm, elbow, thigh, knee } of this.limbs) {
      const bend = Math.max(0, side * lift) * (.64 + run * .72);
      thigh.rotation.x = side * swing * (.7 + .24 * run) - bend * .46;
      knee.rotation.x = bend + .08 * w;
      arm.rotation.x = -side * swing * (.62 + run * .28) + run * .2;
      elbow.rotation.x = -.16 - w * .2 - run * .55;
      if (a > .001) {
        // Summer hop: both knees tuck on the way up, arms reach overhead,
        // then the legs stretch to meet the ground.
        const tuck = 0.55 + rising * 0.7;
        thigh.rotation.x = THREE.MathUtils.lerp(thigh.rotation.x, -0.15 - rising * 0.55 + falling * 0.35, a);
        knee.rotation.x = THREE.MathUtils.lerp(knee.rotation.x, tuck + falling * 0.15, a);
        arm.rotation.x = THREE.MathUtils.lerp(arm.rotation.x, -1.15 * rising - 0.25 + falling * 0.35, a);
        arm.rotation.z = side * (.08 + a * (0.55 + rising * 0.25));
        elbow.rotation.x = THREE.MathUtils.lerp(elbow.rotation.x, -0.15 - rising * 0.35, a);
      } else {
        arm.rotation.z = side * .1;
      }
    }
    this.hips.position.y = .76 + w * (.075 + .07 * run) * -Math.cos(this.phase * 2) + a * (rising ? .12 : .02);
    this.body.position.y = .012 * Math.sin(this.time * 2.4) * (1 - w) * (1 - a);
    this.body.rotation.x = w * .05 + run * .12 + a * (rising ? -.28 : falling ? .22 : .04);
    this.body.rotation.y = swing * .14;
    this.body.rotation.z = smooth(this.body.rotation.z, this.bank + lift * .05, 16, dt);
    this.bank *= Math.exp(-dt*16);
    this.head.position.y = .89 + (this.reducedMotion ? 0 : this.spring * .12 + (airborne ? air.vy * -.012 : 0));
    this.head.rotation.x = -.55 * this.body.rotation.x + .025 * lift + (airborne ? air.vy * -.015 : 0);
    this.head.rotation.y = -.72*this.body.rotation.y+.11*Math.sin(this.time*1.4)*(1-w);
    if (this.bored > .001 && !a) {
      const b = this.bored * (1-w);
      // Glance around, shift the weight, and tap one toe while waiting.
      this.head.rotation.y += (Math.sin(this.time*.42)*.62+Math.sin(this.time*.19+1.2)*.24)*b*.62;
      this.head.rotation.x += (Math.sin(this.time*.31)*.06-.05)*b;
      this.body.rotation.z += Math.sin(this.time*.55)*.045*b;
      this.body.position.x = Math.sin(this.time*.55)*.035*b;
      const tap = Math.max(0,Math.sin(this.time*8.5))*.15*b;
      const tapping = this.limbs.find(limb=>limb.side===1);
      tapping.knee.rotation.x += tap;
      tapping.thigh.rotation.x -= tap*.35;
    } else {
      this.body.position.x = 0;
    }
    const stepped = Math.floor(this.phase/Math.PI)!==oldStep;
    if (stepped && !airborne && w > .2 && !this.reducedMotion) this.springV -= 1.15;
    if (!dt || w>.001 || this.shadowHeight !== this.group.position.y) this.updateShadow();
    this.shadowHeight = this.group.position.y;
    return stepped;
  }
}
