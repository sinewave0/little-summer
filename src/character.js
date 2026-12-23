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
    this.heading += delta*(1-Math.exp(-32*dt));
    this.group.rotation.y = this.heading;
    this.bank = THREE.MathUtils.clamp(-delta*.16,-.17,.17);
  }

  update(dt,distance) {
    const speed = dt ? distance/dt : 0;
    const smooth = THREE.MathUtils.damp;
    this.time += dt;
    this.weight = smooth(this.weight,Math.min(speed/3,1),27,dt);
    this.sprint = smooth(this.sprint,THREE.MathUtils.smoothstep(speed,5.7,10.5),15,dt);
    const w=this.weight, run=this.sprint;
    const oldStep = Math.floor(this.phase/Math.PI);
    this.phase += distance * Math.PI / (1.3 + .79*run);
    const swing = Math.cos(this.phase)*w;
    const lift = Math.sin(this.phase)*w;
    for(const {side,arm,elbow,thigh,knee} of this.limbs) {
      const bend = Math.max(0,side*lift)*(.64+run*.72);
      thigh.rotation.x = side*swing*(.63+.29*run)-bend*.46;
      knee.rotation.x = bend+.05*w;
      arm.rotation.x = -side*swing*(.55+run*.35)+run*.27;
      elbow.rotation.x = -.13-w*.23-run*.74;
    }
    this.hips.position.y = .76 + w*(.04+.055*run)*-Math.cos(this.phase*2);
    this.body.position.y = .009*Math.sin(this.time*2.7)*(1-w);
    this.body.rotation.x = w*.075+run*.21;
    this.body.rotation.y = swing*.165;
    this.body.rotation.z = smooth(this.body.rotation.z,this.bank+lift*.046,19,dt);
    this.bank *= Math.exp(-dt*16);
    this.head.rotation.x = -.7*this.body.rotation.x+.025*lift;
    this.head.rotation.y = -.72*this.body.rotation.y+.11*Math.sin(this.time*1.4)*(1-w);
    if (!dt || w>.001 || this.shadowHeight !== this.group.position.y) this.updateShadow();
    this.shadowHeight = this.group.position.y;
    return Math.floor(this.phase/Math.PI)!==oldStep;
  }
}
