// A walking figure: geometry from data/student.json, skeleton of 16 bones, gait computed from the walking speed.
import * as THREE from 'three';
const bytes = (s, T) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(i); return new T(a.buffer); };
const LOOK = { jacket: '#39424f', trousers: '#2c313a', shoes: '#d9d6cf', soles: '#f0eee8', hands: '#d9a487', skin: '#d9a487', eyes: '#1c1614', hat: '#2a2d32', hair: '#2b211b', pack: '#5b3a2c' };
const shared = new WeakMap();
function parts(D) {
  let g = shared.get(D); if (g) return g; const p = bytes(D.position, Int16Array), P = new Float32Array(p.length); for (let i = 0; i < p.length; i++) P[i] = p[i]*D.scale;
  g = { position: new THREE.BufferAttribute(P, 3), normal: new THREE.BufferAttribute(bytes(D.normal, Int8Array), 3, true), skinIndex: new THREE.BufferAttribute(bytes(D.skinIndex, Uint8Array), 4), skinWeight: new THREE.BufferAttribute(bytes(D.skinWeight, Uint8Array), 4, true), index: new THREE.BufferAttribute(bytes(D.index, Uint16Array), 1), group: bytes(D.group, Uint8Array), shade: bytes(D.shade, Uint8Array),
    material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82 }) }; shared.set(D, g); return g;
}
export function makeStudent(D, look = {}, size = 1) {
  const g = parts(D), geo = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'skinIndex', 'skinWeight']) geo.setAttribute(k, g[k]); geo.setIndex(g.index);
  const tone = D.groups.map(n => new THREE.Color(look[n] || (n === 'hands' && look.skin) || LOOK[n])), c = new Uint8Array(D.count*3); for (let i = 0; i < D.count; i++) { const t = tone[g.group[i]], s = g.shade[i]/255; c[i*3] = t.r*s*255; c[i*3+1] = t.g*s*255; c[i*3+2] = t.b*s*255; } geo.setAttribute('color', new THREE.BufferAttribute(c, 3, true));
  const bones = D.bones.map(b => { const o = new THREE.Bone(); o.name = b.name; return o; }), at = D.bones.map(b => b.at); let root; D.bones.forEach((b, i) => { const q = b.parent < 0 ? [0, 0, 0] : at[b.parent]; bones[i].position.set(at[i][0]-q[0], at[i][1]-q[1], at[i][2]-q[2]); if (b.parent < 0) root = bones[i]; else bones[b.parent].add(bones[i]); });
  const mesh = new THREE.SkinnedMesh(geo, g.material), object = new THREE.Group(), body = new THREE.Group(); mesh.add(root); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones)); mesh.frustumCulled = false; body.add(mesh); object.add(body); object.scale.setScalar(size);
  const J = Object.fromEntries(bones.map(b => [b.name, b])), hipY = root.position.y; let phase = Math.random()*6.28, pace = 0, t = Math.random()*9, lean = 0;
  const self = { object, sit: false, turn: 0, update(dt, speed) {
    t += dt; pace += (speed - pace)*Math.min(1, dt*9); const v = pace/size, run = THREE.MathUtils.smoothstep(v, 3, 5.2), go = THREE.MathUtils.smoothstep(v, .05, 1), stride = .72 + .42*Math.min(v, 2.6)/1.4*.5 + run*.95; phase += dt*v/stride*Math.PI; const S = Math.sin, C = Math.cos;
    lean += ((self.turn || 0) - lean)*Math.min(1, dt*6); root.position.y = hipY; body.rotation.z = -lean*.07*go; J.spine.rotation.set(.03*S(t*1.7)*(1-go)*.3, 0, 0);
    for (const [s, o] of [['L', 0], ['R', Math.PI]]) { const p = phase + o, k = s === 'L' ? 1 : -1, amp = (.46 + run*.30)*go, lift = Math.max(0, S(p + .55));
      J['leg'+s].rotation.set(-amp*S(p) - run*.14 - lift*.10*go, 0, 0); J['shin'+s].rotation.x = go*(.10 + (.62 + run*.85)*Math.max(0, C(p + .25))**1.6 + .12*lift) + run*.12; J['foot'+s].rotation.x = go*(-.18*Math.max(0, S(p)) + .42*Math.max(0, -S(p + .3))**2*(1 - lift));
      J['arm'+s].rotation.set((.40 + run*.42)*go*S(p) + .04, 0, k*(.045 + run*.06)); J['fore'+s].rotation.x = -(.16 + .22*go + run*1.15) - .16*go*Math.max(0, -S(p)); J['hand'+s].rotation.set(0, 0, 0); }
    J.hips.rotation.y = .09*go*S(phase)*(1 + run*.4); J.hips.rotation.x = .02*go + run*.13; J.chest.rotation.set(.02*go + run*.05 + .008*S(t*1.6), -.16*go*S(phase)*(1 + run*.3), 0); J.neck.rotation.y = .06*go*S(phase); J.head.rotation.set(-.05*run, .10*S(t*.37)*(1-go), 0);
    root.position.y = hipY - go*(.016 + run*.028) + go*(.015 + run*.035)*C(phase*2 + .5); root.position.x = go*(1-run)*.012*S(phase);
    if (self.sit) { root.position.y = hipY - .46; for (const s of 'LR') { const k = s === 'L' ? 1 : -1; J['leg'+s].rotation.set(-1.48, 0, k*.06); J['shin'+s].rotation.x = 1.46; J['foot'+s].rotation.x = 0; J['arm'+s].rotation.set(-.52, 0, k*.05); J['fore'+s].rotation.x = -1.05 + .05*S(t*.8 + k); } J.chest.rotation.x = .10 + .02*S(t*.6); J.head.rotation.set(.12, .35*S(t*.23), 0); J.spine.rotation.x = .03; }
  } }; return self;
}
