// A walking figure: geometry from data/student.json, skeleton of 17 bones, gait computed from the walking speed.
import * as THREE from 'three';
const bytes = (s, T) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(i); return new T(a.buffer); };
const LOOK = { jacket: '#39424f', trousers: '#2c313a', shoes: '#d9d6cf', soles: '#f0eee8', hands: '#d9a487', skin: '#d9a487', eyes: '#1c1614', hat: '#2a2d32', hair: '#2b211b', pack: '#5b3a2c', hoodie: '#2f6b4a', cords: '#e6e3da', jeans: '#2a303b', lips: '#b8685e', lips_m: '#b27562', whites_f: '#e9e4dd', whites_m: '#e9e4dd', bob: '#262123', cardigan: '#d9c7a8', polo: '#f1efe9', long_hair: '#d8b36a', sweater: '#5d6b7a', crop: '#141316', glasses: '#26241f' },
  SKIN = ['skin', 'hands', 'skin_f', 'hands_f', 'bare'], SAME = { pack_f: 'pack', eyes_f: 'eyes', eyes_m: 'eyes' };
// who can be put into the scene; heights in metres, the figures are modelled 1.77 m tall
export const CAST = {
  me: [{ figure: 'hoodie', pack: '#17181a', skin: '#e6b795' }, 1.68/1.77],
  cardigan: [{ figure: 'cardigan', jeans: '#9db7cf', skin: '#ecc3a6', shoes: '#f0eee9' }, 1.78/1.77],
  glasses: [{ figure: 'glasses', trousers: '#3b3f46', skin: '#e0b08c', shoes: '#33363a', soles: '#e9e6df' }, 1.83/1.77],
  mensa: [{ figure: 'tee', tee: '#c62f26', trousers: '#2f3d57', skin: '#d9ab88', lips_m: '#ab6f5e', crop: '#17130f', shoes: '#e8e6e1', soles: '#f4f2ee' }, 1.65/1.77],
};
const shared = new WeakMap();
function parts(D) {
  let g = shared.get(D); if (g) return g; const p = bytes(D.position, Int16Array), P = new Float32Array(p.length); for (let i = 0; i < p.length; i++) P[i] = p[i]*D.scale;
  g = { position: new THREE.BufferAttribute(P, 3), normal: new THREE.BufferAttribute(bytes(D.normal, Int8Array), 3, true), skinIndex: new THREE.BufferAttribute(bytes(D.skinIndex, Uint8Array), 4), skinWeight: new THREE.BufferAttribute(bytes(D.skinWeight, Uint8Array), 4, true), index: bytes(D.index, Uint16Array), sets: new Map(), group: bytes(D.group, Uint8Array), shade: bytes(D.shade, Uint8Array),
    material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82 }) }; shared.set(D, g); return g;
}
// joint angles in degrees over one cycle, every tenth from heel strike to heel strike, after the usual curves of gait analysis; ankle: + is toes up
const rad = a => a.map(v => v*Math.PI/180), WALK = { hip: rad([28, 24, 15, 5, -4, -10, -4, 13, 26, 31]), knee: rad([4, 15, 16, 9, 5, 10, 34, 60, 50, 17]), ankle: rad([1, -5, 2, 6, 9, 6, -15, -8, 1, 3]) }, RUN = { hip: rad([34, 28, 12, -5, -15, -8, 14, 38, 50, 44]), knee: rad([18, 36, 38, 26, 18, 32, 74, 104, 88, 40]), ankle: rad([4, 13, 18, 6, -18, -20, -8, 0, 4, 5]) };
const curve = (a, p) => { const x = p*10, i = Math.floor(x), f = x - i, g = k => a[(k + 10) % 10], [p0, p1, p2, p3] = [g(i-1), g(i), g(i+1), g(i+2)]; return .5*(2*p1 + (p2-p0)*f + (2*p0 - 5*p1 + 4*p2 - p3)*f*f + (3*p1 - p0 - 3*p2 + p3)*f*f*f); }, SOLE = .085;
// index of the garments one figure wears; all figures share the same vertices
function worn(g, D, kind) { let q = g.sets.get(kind); if (!q) { const s = D.figures[kind].groups.map(i => D.spans[i]), a = new Uint16Array(s.reduce((n, v) => n + v[1], 0)); let o = 0; for (const [i, n] of s) { a.set(g.index.subarray(i, i + n), o); o += n; } g.sets.set(kind, q = new THREE.BufferAttribute(a, 1)); } return q; }
export function makeStudent(D, look = {}, size = 1) {
  const kind = look.figure || 'student', rig = D.rigs[D.figures[kind].rig], g = parts(D), geo = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'skinIndex', 'skinWeight']) geo.setAttribute(k, g[k]); geo.setIndex(worn(g, D, kind));
  const tone = D.groups.map(n => new THREE.Color(look[n] || (SKIN.includes(n) ? look.skin || LOOK.skin : SAME[n] && (look[SAME[n]] || LOOK[SAME[n]])) || LOOK[n])), c = new Uint8Array(D.count*3); for (let i = 0; i < D.count; i++) { const t = tone[g.group[i]], s = g.shade[i]/255; c[i*3] = t.r*s*255; c[i*3+1] = t.g*s*255; c[i*3+2] = t.b*s*255; } geo.setAttribute('color', new THREE.BufferAttribute(c, 3, true));
  const bones = rig.map(b => { const o = new THREE.Bone(); o.name = b.name; return o; }), at = rig.map(b => b.at); let root; rig.forEach((b, i) => { const q = b.parent < 0 ? [0, 0, 0] : at[b.parent]; bones[i].position.set(at[i][0]-q[0], at[i][1]-q[1], at[i][2]-q[2]); if (b.parent < 0) root = bones[i]; else bones[b.parent].add(bones[i]); });
  const mesh = new THREE.SkinnedMesh(geo, g.material), object = new THREE.Group(), body = new THREE.Group(); mesh.add(root); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones)); mesh.frustumCulled = false; body.add(mesh); object.add(body); object.scale.setScalar(size);
  const J = Object.fromEntries(bones.map(b => [b.name, b])), hipY = root.position.y; let phase = Math.random()*6.28, pace = 0, t = Math.random()*9, lean = 0, loose = false;
  // standing on a scooter: trunk by hand, arms and legs reach for the grips and the deck
  const A = new THREE.Vector3(), B = new THREE.Vector3(), E = new THREE.Vector3(), W = new THREE.Vector3(), O = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
  function reach(a, b, c, target, pole) {      // two bones; target and pole in the frame of the figure
    const la = b.position.length()*size, lb = c.position.length()*size; a.getWorldPosition(A); W.copy(target).applyMatrix4(object.matrixWorld); O.copy(pole).applyQuaternion(object.quaternion); B.copy(W).sub(A); const d = Math.min(B.length(), (la + lb)*.995); B.normalize(); O.addScaledVector(B, -O.dot(B)).normalize(); const k = (la*la + d*d - lb*lb)/(2*la*d); E.copy(A).addScaledVector(B, la*k).addScaledVector(O, la*Math.sqrt(Math.max(0, 1 - k*k)));
    const turn = (bone, from, to, next) => { bone.parent.getWorldQuaternion(Q).invert(); O.copy(to).sub(from).normalize().applyQuaternion(Q); bone.quaternion.setFromUnitVectors(from === A ? restA.copy(next.position).normalize() : restA.copy(next.position).normalize(), O); bone.updateMatrixWorld(true); }; W.copy(A).addScaledVector(B, d); turn(a, A, E, b); turn(b, E, W, c); }
  const restA = new THREE.Vector3(), foot = new THREE.Vector3(), pole = new THREE.Vector3();
  const grip = new THREE.Vector3();
  function riding(r, t) {
    const down = r.down, S = Math.sin, deck = r.deck/size; root.position.set(-.012 - .05*down, (deck + .855 - .03*down)/1 + .035 + .004*S(t*1.8) - r.crouch*.05, -.075); J.hips.rotation.set(.05 + .1*r.crouch, -.42*(1 - down*.6), 0); J.spine.rotation.set(.03 + .05*r.crouch, .16*(1 - down*.6), 0); J.chest.rotation.set(.05 + .06*r.crouch, .2*(1 - down*.6), 0); J.neck.rotation.set(-.05, 0, 0); J.head.rotation.set(-.08 - .1*r.crouch, r.look + .05*S(t*.4), 0); object.updateMatrixWorld(true);
    for (const s of ['L', 'R']) { const k = s === 'L' ? 1 : -1; reach(J['arm'+s], J['fore'+s], J['hand'+s], grip.copy(r.grips[k > 0 ? 0 : 1]).divideScalar(size), pole.set(k*.75, -.55, -.35)); J['hand'+s].rotation.set(-.25, 0, 0);
      if (k > 0) foot.set(.022, deck + .085, .1); else foot.set(-.03 - .17*down, (deck + .085)*(1 - down) + .09*down, -.17 + .1*down); const yaw = k > 0 ? .12 : -.75*(1 - down) - .1; reach(J['leg'+s], J['shin'+s], J['foot'+s], foot, pole.set(k > 0 ? .1 : -.45, 0, 1)); J['shin'+s].getWorldQuaternion(Q).invert(); J['foot'+s].quaternion.copy(Q).multiply(object.quaternion).multiply(Q2.setFromAxisAngle(UP, yaw)); }
  }
  // at a desk: hands on the keyboard, or one writing while the other holds the page. Heights in metres above the floor
  const spotH = new THREE.Vector3();
  function working(w, t) {
    loose = true; const S = Math.sin, type = w === 'type', look = THREE.MathUtils.smoothstep(S(t*.21), .9, .97); J.spine.rotation.set(.05, 0, 0); J.chest.rotation.set(.13 + .012*S(t*1.5), type ? 0 : .06, 0); J.neck.rotation.set(.10, 0, 0); J.head.rotation.set((type ? .08 : .24) - .3*look, .06*S(t*.6) + .25*look, 0); object.updateMatrixWorld(true);
    for (const s of ['L', 'R']) { const k = s === 'L' ? 1 : -1, tap = type ? .006*Math.max(0, S(t*9 + k*1.7))*(S(t*.7) > -.4) : 0; if (type) spotH.set(k*.085, .845 + tap, .37); else if (k < 0) spotH.set(-.10 + .025*S(t*1.1), .845 + .003*S(t*13), .40 + .006*S(t*11)); else spotH.set(.17, .835, .37); spotH.divideScalar(size); reach(J['arm'+s], J['fore'+s], J['hand'+s], spotH, pole.set(k*.55, -.8, -.25)); J['hand'+s].rotation.set(type ? .12 : .05, 0, k*(type ? .1 : .35)); }
  }
  const self = { object, sit: false, work: null, ride: null, turn: 0, update(dt, speed) {
    t += dt; if (loose) { for (const b of bones) b.rotation.set(0, 0, 0); root.position.z = 0; loose = false; }      // riding and desk work turn joints about all axes; walking sets only some of them again
    pace += (speed - pace)*Math.min(1, dt*9); const v = Math.abs(pace)/size, run = THREE.MathUtils.smoothstep(v, 2.4, 3.8), go = THREE.MathUtils.smoothstep(v, .05, .9), S = Math.sin, C = Math.cos;
    // length of a full cycle (two steps) grows with speed; the swing of the hips grows with it, so the standing foot keeps its place
    const cycle = THREE.MathUtils.lerp(.62 + .56*Math.min(v, 2.6), 1.2 + .36*v, run), reachK = THREE.MathUtils.lerp(cycle/1.5, 1, run)*go; phase = (phase + dt*pace/size/cycle*Math.PI*2) % (Math.PI*2); const p0 = ((phase/(Math.PI*2)) % 1 + 1) % 1;
    lean += ((self.turn || 0) - lean)*Math.min(1, dt*6); body.rotation.z = -lean*.07*go; J.spine.rotation.set(.01*S(t*1.7)*(1-go), 0, 0); let low = 1e9;
    for (const [s, o] of [['L', 0], ['R', .5]]) { const p = (p0 + o) % 1, k = s === 'L' ? 1 : -1, m = c => curve(WALK[c], p)*(1-run) + curve(RUN[c], p)*run, hip = m('hip')*reachK, knee = m('knee')*go + .03, ankle = m('ankle')*go;
      const opp = m('hip')*go; J['leg'+s].rotation.set(-hip, 0, k*(.018 - .03*go)); J['shin'+s].rotation.x = knee; J['foot'+s].rotation.set(-ankle, k*.10, 0);
      const a = -hip, b = a + knee, c = b - ankle, h = J['shin'+s].position.y, q = J['foot'+s].position.y; for (const z of [-.055, .15]) low = Math.min(low, h*C(a) + q*C(b) - SOLE*C(c) - z*S(c));
      const sw = .10 - opp*(.62 + run*.55); J['arm'+s].rotation.set(sw*go*-1 + (1-go)*.03 + .10*go, 0, k*(.05 + run*.05)); const fwd = Math.max(0, -opp + .1); J['fore'+s].rotation.x = -(.14 + .16*go + run*1.2 + fwd*(.5 - .2*run)*go); J['hand'+s].rotation.set(0, 0, 0); }
    const w = Math.PI*2*p0; J.hips.rotation.set(.015*go + run*.12, -.085*go*C(w)*(1 + run*.3), .035*go*(1-run)*S(w)); J.chest.rotation.set(.015*go + run*.05 + .008*S(t*1.6), .15*go*C(w)*(1 + run*.2), -.02*go*S(w)); J.neck.rotation.set(0, -.05*go*C(w), 0); J.head.rotation.set(-.05*run, .10*S(t*.37)*(1-go), 0);
    const contact = -low - .004, bounce = hipY - .035 + .035*C(2*w - 2.4); root.position.y = THREE.MathUtils.lerp(hipY, THREE.MathUtils.lerp(contact, bounce, run), go); root.position.x = go*(1-run)*.018*S(w);
    if (self.ride) { loose = true; riding(self.ride, t); return; }
    if (self.sit) { root.position.y = hipY - .46; for (const s of 'LR') { const k = s === 'L' ? 1 : -1; J['leg'+s].rotation.set(-1.48, 0, k*.06); J['shin'+s].rotation.x = 1.46; J['foot'+s].rotation.x = 0; J['arm'+s].rotation.set(-.52, 0, k*.05); J['fore'+s].rotation.x = -1.05 + .05*S(t*.8 + k); } J.chest.rotation.x = .10 + .02*S(t*.6); J.head.rotation.set(.12, .35*S(t*.23), 0); J.spine.rotation.x = .03; if (self.work) working(self.work, t); }
  } }; return self;
}
