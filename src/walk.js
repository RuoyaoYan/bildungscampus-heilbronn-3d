// Walking through the campus: a student one steers, camera behind the back, doors that open, lifts, seats, other people.
import * as THREE from 'three';
import { CAST, makeStudent } from './student.js';
import { AXLE, GRIP, TILT, makeScooter } from './scooter.js';
const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const PLACES = {       // [x, y, height, looking towards x, y]
  '中央广场': [-22, -66, .1, -34, -42], '食堂门口': [-44.6, -48.6, .1, -41.5, -39.8], '食堂里': null, 'GRAVITY': null, 'OpenSpace 门口': null, 'OpenSpace': null, '喷泉': [50.6, 60.4, .1, 41, 69], '校园桥': [14.5, -62.5, 8.3, 45, -92], '人行隧道': [-66.6, -148.8, -2, -48, -166.5],
};
const PEOPLE = [       // others: colours, and a loop they walk
  [{ jacket: '#6d7f5c', trousers: '#3a4356', hat: '#2b211b', pack: '#26282b' }, [[-20, -52], [-31, -58], [-46, -52], [-52, -46.5], [-58, -56], [-40, -64]]],
  [{ jacket: '#b8a98c', trousers: '#2b2e33', hat: '#6b4a32', hair: '#6b4a32', pack: '#7a2f2f', skin: '#e3b596' }, [[-49, -47], [-37, -40.6], [-27, -37], [-20, -36], [-11, -34], [-20, -37.5], [-34, -41.2]]],
  [{ jacket: '#8c3b2e', trousers: '#59616e', hat: '#1d1a18', hair: '#1d1a18', skin: '#a8745a' }, [[-9, -28], [-10, -14], [-20, -11], [-34, -8], [-20, -12], [-11, -20]]],
  [{ jacket: '#cfd2d2', trousers: '#31415c', hat: '#a5774a', hair: '#a5774a', pack: '#3c5a4c' }, [[-66, -30], [-70, -12], [-76, 2], [-70, -10], [-64, -34]]],
  [{ jacket: '#3d5876', trousers: '#8a7f6d', hat: '#15120f', hair: '#15120f' }, [[-140, -88], [-120, -112], [-104, -128], [-88, -140], [-104, -126], [-124, -106]]],
  [{ jacket: '#26282c', trousers: '#4d3f36', hat: '#c9b28a', hair: '#c9b28a', skin: '#e8c0a5' }, [[26, -72], [36, -84], [44, -97], [45, -110], [44, -97], [34, -81]], 8.4],
];
// walks to and fro in the dining hall, along the aisle from the foot of the stairs to the middle of the hall, and stops a moment at either end
const MENSA = [[-49.6, -34.3], [-46.4, -33.9], [-43.6, -33], [-40.6, -31.1], [-38.4, -29.3], [-34.6, -28.2]];
const SIT = [{ jacket: '#506a86' }, { jacket: '#a4483c', hat: '#3a2a20' }, { jacket: '#d6cfbf', hat: '#1b1816' }, { jacket: '#47604a', hat: '#8a5f3c' }, { jacket: '#2b2d31', hat: '#2b211b' }, { jacket: '#c49a3f', hat: '#15120f' }, { jacket: '#7b6a86', hat: '#5a3c28' }, { jacket: '#3a4a5c', hat: '#caa777' }];

export function makeWalk({ campus, scene, cam, ctl, canvas, light, lamp, shadow, load, touch, ensure }) {
  const { walk } = campus, keys = new Set(), look = { yaw: 0, pitch: .12, dist: 3.3, want: 3.3 }, stick = { x: 0, y: 0, id: null }, me = { x: 0, y: 0, z: 0 }, drag = new Map(), head = new THREE.Vector3(), eye = new THREE.Vector3(), warm = new THREE.Color('#fff2dc'), floorTone = new THREE.Color('#dccdb2'), cool = new THREE.Color('#fffbf3'), pale = new THREE.Color('#e4dfd5');
  for (const r of walk.rooms) { const s = r.start || r.enter, z = r.name === '食堂' ? -4.7 : 1; PLACES[r.name === '食堂' ? '食堂里' : r.name] = [...s.at, z, ...s.look]; if (r.name === 'OpenSpace') PLACES['OpenSpace 门口'] = [...r.enter.at, 1, ...r.enter.look]; }
  for (const r of walk.later) { PLACES[r.name] = { r }; for (const v of r.views) PLACES[v] = { r, v }; }
  let on = false, student = null, others = [], face = 0, vz = 0, speed = 0, run = false, inside = 0, seat = null, action = null, still = 0, blob = null, moved = 1e9, sx = 0, sy = 0, ready = null, lens = null;
  // scooter: `on` while riding; otherwise it stands where one got off
  const bike = { on: false, v: 0, angle: 0, roll: 0, pitch: 0, crouch: 0, down: 1, park: null, out: null, model: null, dragged: 9, ride: { grips: [new THREE.Vector3(), new THREE.Vector3()], deck: .18, down: 1, crouch: 0, look: 0 } }, TOP = [4.2, 5.56];      // 15 km/h, with Shift 20 km/h, the legal limit in Germany
  let D0 = null, add0 = null, here = null; const people = () => [me, ...others.filter(o => o.near).map(o => o.at)];

  function prepare() { return ready ??= load().then(D => {
    const shade = new THREE.CanvasTexture(Object.assign(document.createElement('canvas'), { width: 64, height: 64 })), c = shade.image.getContext('2d'), g = c.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(.5, 'rgba(0,0,0,.28)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    const disc = new THREE.PlaneGeometry(.95, .95).rotateX(-Math.PI/2), mat = new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), add = (lk, size) => { const s = makeStudent(D, lk, size), b = new THREE.Mesh(disc, mat); b.position.y = .025; s.object.add(b); s.blob = b; s.object.traverse(o => { o.receiveShadow = o.isSkinnedMesh; }); scene.add(s.object); s.object.visible = false; return s; }; D0 = D; add0 = add;
    student = add(...CAST.me); student.object.rotation.order = 'YXZ'; bike.model = makeScooter(); bike.model.object.visible = false; scene.add(bike.model.object);
    others = PEOPLE.slice(0, touch ? 4 : 6).map(([lk, path, z], i) => { const s = add(lk, .94 + (i*37 % 12)/100), at = { x: path[0][0], y: path[0][1], z: z ?? 0 }; at.z = walk.floorAt(at.x, at.y, at.z + .3); return { s, at, path, k: 1, v: 1.15 + (i*17 % 10)/30, a: 0, near: false }; });
    { const s = add(...CAST.mensa), [x, y] = MENSA[0], last = MENSA.length - 1; others.push({ s, at: { x, y, z: walk.floorAt(x, y, -4.4) }, path: [...MENSA, ...MENSA.slice(1, -1).reverse()], halts: [0, last], hold: 0, k: 1, v: 1.2, a: Math.atan2(MENSA[1][0] - x, y - MENSA[1][1]), near: false }); }
    const chairs = walk.seats.filter((_, i) => i % 7 === 2 || i >= walk.seats.length - 2); chairs.slice(-(touch ? 5 : 8)).forEach((q, i) => { const s = add(SIT[i], .95 + (i % 3)*.03); s.sit = true; s.taken = q; q.taken = true; s.object.position.set(q[0], q[2], -q[1]); s.object.rotation.y = q[3]; s.object.children[0].traverse(o => { if (o.isSkinnedMesh) o.frustumCulled = false; }); others.push({ s, at: { x: q[0], y: q[1], z: q[2] }, near: false }); });
  }); }

  function put(name) {
    let P = PLACES[name]; if (!Array.isArray(P)) { const r = ensure(P.r), s = P.v ? r.views[P.v] : r.start || r.enter; P = [s.at[0], s.at[1], s.at[2] ?? .1, ...s.look]; crowd(r); } const [x, y, z, lx, ly] = P; seat = null; if (student) student.sit = false; Object.assign(me, { x, y, z: walk.floorAt(x, y, z + .4) }); vz = me.z; look.yaw = Math.atan2(lx - x, ly - y); look.pitch = .1; face = Math.PI - look.yaw; speed = 0; moved = 1e9; still = 0; look.dist = look.want = (cam.aspect < 1 ? 4.3 : 3.3) + (bike.on ? .7 : 0); bike.v = bike.angle = 0; bike.out = null; if (!bike.on) bike.park = null;
  }
  // a few people at the desks of a room that was just built
  const more = (r, n) => { if (!D0 || r.crowd || !r.seats?.length) return; r.crowd = true; const free = walk.seats.filter(q => q[4] === r && !q.taken), step = Math.max(1, Math.floor(free.length/n)); for (let i = 0, k = 0; i < free.length && k < n; i += step, k++) { const q = free[i], s = add0(SIT[(k*3 + free.length) % SIT.length], .95 + (k % 3)*.03); s.sit = true; q.taken = true; s.object.position.set(q[0], q[2], -q[1]); s.object.rotation.y = q[3]; s.object.children[0].traverse(o => { if (o.isSkinnedMesh) o.frustumCulled = false; }); others.push({ s, room: r, at: { x: q[0], y: q[1], z: q[2] }, near: false }); } };
  // people with a place of their own: they work at a certain desk
  const folk = r => { if (!D0 || r.settled || !r.folk) return; r.settled = true; for (const f of r.folk) { const s = add0(...CAST[f.who]); s.sit = true; s.work = f.who === 'cardigan' ? 'type' : 'write'; s.object.position.set(f.at[0], f.z, -f.at[1]); s.object.rotation.y = f.turn; others.push({ s, room: r, at: { x: f.at[0], y: f.at[1], z: f.z }, near: false }); } };
  function crowd(r) { folk(r); more(r, r.key === 'R' ? (touch ? 5 : 12) : touch ? 2 : 4); }
  async function start(place = '食堂门口') {
    await prepare(); if (!on) { on = true; ctl.enabled = false; lens = { fov: cam.fov, near: cam.near, pos: cam.position.clone(), target: ctl.target.clone() }; cam.clearViewOffset(); cam.fov = 58; cam.near = .16; cam.updateProjectionMatrix(); document.body.classList.add('walking'); } put(place); student.object.visible = true; canvas.focus?.({ preventScroll: true });
  }
  function stop() { if (!on) return; on = false; mount(false); bike.park = null; bike.model.object.visible = false; floors(null); here = null; $('where').hidden = true; seat = null; keys.clear(); student.object.visible = false; for (const o of others) { o.s.object.visible = false; o.near = false; } document.body.classList.remove('walking'); cam.fov = lens.fov; cam.near = lens.near; cam.position.copy(lens.pos); ctl.target.copy(lens.target); cam.updateProjectionMatrix(); ctl.enabled = true; inside = 0; light(0); shadow(null); }

  function mount(v) {      // get on or off; at doors one gets off by oneself
    if (v === bike.on) return; if (v && here) { note('室内不能骑，出门后再按 F'); return; } bike.on = v; bike.v = bike.angle = 0; bike.dragged = 9; $('ride').setAttribute('aria-pressed', v); $('ride').textContent = v ? '下车走路' : '骑滑板车'; $('hint').textContent = v ? 'W 加速，S 刹车和后退，A D 转弯，按住 Shift 更快，F 下车走路' : HINT;
    if (v) { if (seat) { action?.go(); } student.sit = false; look.want += .7; if (bike.park && Math.hypot(bike.park.x - me.x, bike.park.y - me.y) < 4) { Object.assign(me, { x: bike.park.x, y: bike.park.y, z: walk.floorAt(bike.park.x, bike.park.y, me.z + .3) }); face = bike.park.face; } bike.park = null; look.yaw = Math.PI - face; student.ride = bike.ride; }
    else { look.want = Math.max(1.2, look.want - .7); student.ride = null; student.object.rotation.set(0, face, 0); const at = here && bike.out || { x: me.x, y: me.y, z: vz, face }; bike.park = { ...at }; if (!here) walk.step(me, Math.cos(face)*.55, Math.sin(face)*.55); speed = 0; }
  }
  const HINT = $('hint').textContent; let told = 0; function note(t) { const w = $('hint'), old = bike.on ? w.textContent : HINT; w.textContent = t; w.classList.add('now'); clearTimeout(told); told = setTimeout(() => { w.textContent = old; w.classList.remove('now'); }, 2200); }
  $('ride').onclick = () => { mount(!bike.on); $('ride').blur(); };
  // --- controls
  const MOVE = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], KeyD: [1, 0], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  addEventListener('keydown', e => { if (!on) return; if (e.metaKey || e.ctrlKey) { keys.clear(); return; } if (MOVE[e.code] || e.code.startsWith('Shift')) { keys.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); } else if (e.code === 'KeyE' && action) action.go(); else if (e.code === 'KeyF' && !e.repeat) mount(!bike.on); else if (e.code === 'Escape') $('leave').click(); });
  addEventListener('keyup', e => { if (e.key === 'Meta') keys.clear(); keys.delete(e.code); });      // a Mac sends no keyup for letters released while Cmd is held addEventListener('blur', () => { keys.clear(); });
  canvas.addEventListener('pointerdown', e => { if (!on) return; drag.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { const p = drag.get(e.pointerId); if (!on || !p) return; const q = [...drag.values()], d0 = q.length > 1 ? Math.hypot(q[0][0]-q[1][0], q[0][1]-q[1][1]) : 0; const k = touch ? .0062 : .0042; if (q.length < 2) { look.yaw += (e.clientX - p[0])*k; look.pitch = clamp(look.pitch + (e.clientY - p[1])*k, -.75, 1.15); } p[0] = e.clientX; p[1] = e.clientY; if (q.length > 1) look.want = clamp(look.want*d0/Math.max(1, Math.hypot(q[0][0]-q[1][0], q[0][1]-q[1][1])), 1.2, 7); });
  for (const k of ['pointerup', 'pointercancel']) canvas.addEventListener(k, e => drag.delete(e.pointerId));
  canvas.addEventListener('wheel', e => { if (on) { look.want = clamp(look.want*Math.exp(e.deltaY*.0012), 1.2, 7); e.preventDefault(); } }, { passive: false });
  const S = $('stick'), knob = S.firstElementChild, drop = () => { stick.id = null; stick.x = stick.y = 0; knob.style.transform = ''; };
  S.addEventListener('pointerdown', e => { stick.id = e.pointerId; S.setPointerCapture(e.pointerId); aim(e); }); S.addEventListener('pointermove', e => { if (e.pointerId === stick.id) aim(e); }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) S.addEventListener(k, drop);
  function aim(e) { const b = S.getBoundingClientRect(), R = b.width*.36; let x = (e.clientX - b.left - b.width/2)/R, y = -(e.clientY - b.top - b.height/2)/R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = x; stick.y = y; knob.style.transform = `translate(${x*R}px,${-y*R}px)`; }
  $('run').onclick = () => { run = !run; $('run').setAttribute('aria-pressed', run); };
  $('act').onclick = () => action?.go();

  function ride(q) { $('fade').classList.add('on'); setTimeout(() => { Object.assign(me, { x: q[0], y: q[1], z: walk.floorAt(q[0], q[1], q[2] + .4) }); vz = me.z; moved = 1e9; look.yaw += Math.PI; face += Math.PI; setTimeout(() => $('fade').classList.remove('on'), 500); }, 420); }
  let panel = null; function floors(l, k) { const box = $('floors'), id = l ? l.stops.length + '|' + k + '|' + l.stops[0].join() : null; if (id === panel) return; panel = id; box.hidden = !l; box.replaceChildren(); if (!l) return; const t = document.createElement('span'); t.textContent = touch ? '电梯' : '电梯（按数字键，0 是地面层）'; box.append(t); l.stops.forEach((q, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = l.stops[0][2] < -1 && !i ? '−1 楼' : `${i - (l.stops[0][2] < -1)} 楼`; b.disabled = i === k; b.onclick = () => ride(q); box.append(b); }); }
  addEventListener('keydown', e => { if (on && panel && /^(Digit[0-9]|Minus|Slash)$/.test(e.code)) [...$('floors').querySelectorAll('button')].find(b => b.textContent === (e.code[0] === 'D' ? `${e.code[5]} 楼` : '−1 楼'))?.click(); });
  function offer() {      // what one can do here: ride a lift, sit down, get up
    let a = null; if (seat) a = { text: '站起来', go() { const [x, y, z, r] = seat; student.sit = false; const s = seat; seat = null; for (const d of [.75, .95, 1.2]) for (const t of [Math.PI, Math.PI*.75, -Math.PI*.75, Math.PI/2, -Math.PI/2]) { const p = { x: x + Math.sin(r + t)*d, y: y - Math.cos(r + t)*d, z }; if (Math.abs(walk.floorAt(p.x, p.y, z) - z) > .1 || !walk.sight([p.x + .01, p.y], [p.x + .3, p.y], z + .5, z + .5, .3)) continue; const q = { ...p }; walk.step(q, .02, .02); if (Math.hypot(q.x-p.x, q.y-p.y) < .2) { Object.assign(me, q); return; } } Object.assign(me, { x: s[0], y: s[1], z: s[2] }); } };
    let cab = null; if (!seat) for (const l of walk.lifts) if (l.stops) { const k = l.stops.findIndex(p => Math.hypot(p[0]-me.x, p[1]-me.y) < 1.7 && Math.abs(p[2]-me.z) < 1); if (k >= 0) cab = [l, k]; } floors(...(cab || [null]));
    if (!seat) { for (const l of walk.lifts) if (!l.stops) for (const [p, q, t] of [[l.low, l.high, '坐电梯上去'], [l.high, l.low, '坐电梯下去']]) if (Math.hypot(p[0]-me.x, p[1]-me.y) < 1.5 && Math.abs(p[2]-me.z) < 1) a = { text: t, go() { ride(q); } };
      if (!a && !(bike.on && bike.v > .6)) { let b = 1.15; for (const s of walk.seats) { const d = Math.hypot(s[0]-me.x, s[1]-me.y); if (!s.taken && d < b && Math.abs(s[2]-me.z) < .4) { b = d; a = { text: '坐下', go() { mount(false); seat = s; student.sit = true; Object.assign(me, { x: s[0], y: s[1], z: s[2] }); face = s[3]; speed = 0; } }; } } } }
    if (a?.text !== action?.text) { $('act').hidden = !a; $('act').textContent = a ? a.text + (touch ? '' : '（E）') : ''; } action = a;
  }

  function drive(dt, ix, iy, quick) {      // the scooter steers like a vehicle: turning needs way on, and the faster, the wider the curve
    const top = TOP[+quick], goal = iy > .08 ? top*Math.max(.35, Math.min(1, iy)) : iy < -.08 ? (bike.v > .15 ? 0 : -.8) : 0, rate = iy < -.08 && bike.v > .15 ? 4.6 : goal > bike.v ? 2.1 : iy > .08 ? 2.4 : 1.1; bike.v += Math.max(-rate*dt, Math.min(rate*dt, goal - bike.v)); if (Math.abs(bike.v) < .02 && !goal) bike.v = 0;
    const v = Math.abs(bike.v), want = -ix*Math.min(.62, Math.atan(.92*4.6/Math.max(.6, v*v))); bike.angle += (want - bike.angle)*Math.min(1, dt*7); const w = v < .35 && Math.abs(ix) > .1 ? -ix*.9 : bike.v*Math.tan(bike.angle)/.92; face += w*dt;
    const x0 = me.x, y0 = me.y, z0 = me.z, f = [Math.sin(face), -Math.cos(face)]; if (bike.v) walk.step(me, f[0]*bike.v*dt, f[1]*bike.v*dt, .36); const real = Math.hypot(me.x-x0, me.y-y0)/Math.max(dt, 1e-3); if (real < v*.8) bike.v = Math.sign(bike.v)*Math.max(0, real); if (Math.abs(me.z - z0) > .1) bike.v = Math.max(-1.6, Math.min(1.6, bike.v));
    const fore = walk.floorAt(me.x + f[0]*.48, me.y + f[1]*.48, me.z, .3), aft = walk.floorAt(me.x - f[0]*.45, me.y - f[1]*.45, me.z, .3), slope = Math.abs(fore - me.z) < .35 && Math.abs(aft - me.z) < .35 ? Math.atan2(fore - aft, .93) : 0;
    bike.pitch += (-slope - bike.pitch)*Math.min(1, dt*9); bike.roll += (Math.max(-.32, Math.min(.32, -bike.v*w/9.81*.9)) - bike.roll)*Math.min(1, dt*6); bike.down += ((v < .25 ? 1 : 0) - bike.down)*Math.min(1, dt*5); bike.crouch += (Math.min(1, v/6) - bike.crouch)*Math.min(1, dt*3); bike.dragged = drag.size ? 0 : bike.dragged + dt;
    if (bike.dragged > .9 && v > .4) { const t = Math.PI - face - look.yaw; look.yaw += Math.atan2(Math.sin(t), Math.cos(t))*Math.min(1, dt*2.6); }
    return real;
  }
  function pose(dt) {      // scooter and rider in one piece
    const o = student.object, r = bike.ride, c = Math.cos(bike.angle), s = Math.sin(bike.angle); bike.model.set(me.x, vz, me.y, face, { v: bike.v, dt, angle: bike.angle, roll: bike.roll, pitch: bike.pitch }); o.position.set(me.x, vz, -me.y); o.rotation.set(bike.pitch, face, bike.roll);
    for (const k of [0, 1]) { const x = (k ? -1 : 1)*(GRIP[0] - .01), y = GRIP[1] + .02, z = -.065, X = x*c + z*s, Z = -x*s + z*c; r.grips[k].set(X, AXLE[0] + y*Math.cos(TILT) + Z*Math.sin(TILT), AXLE[1] - y*Math.sin(TILT) + Z*Math.cos(TILT)); }
    r.down = bike.down; r.crouch = bike.crouch; r.look = Math.max(-.5, Math.min(.5, bike.angle*.9));
  }

  function update(dt) {
    let ix = stick.x, iy = stick.y; for (const k of keys) if (MOVE[k]) { ix += MOVE[k][0]; iy += MOVE[k][1]; } const l = Math.hypot(ix, iy), quick = run || keys.has('ShiftLeft') || keys.has('ShiftRight'); if (l > 1) { ix /= l; iy /= l; }
    const B = bike.on && !seat; const amount = seat || B ? 0 : Math.min(1, l), goal = amount < .08 ? 0 : (quick ? 4.6 : 1.75)*Math.max(.45, amount); speed += (goal - speed)*Math.min(1, dt*8); if (speed < .02) speed = 0;
    let real = 0, turn = 0; if (B) real = drive(dt, ix, iy, quick);
    if (goal && !drag.size) look.yaw += ix*dt*(touch ? .9 : .7);      // the camera swings round gently in curves
    const sn = Math.sin(look.yaw), cs = Math.cos(look.yaw);
    if (goal) { const dx = sn*iy + cs*ix, dy = cs*iy - sn*ix, want = Math.atan2(dx, -dy); turn = Math.atan2(Math.sin(want - face), Math.cos(want - face)); face += turn*Math.min(1, dt*10); }
    if (speed) { const x0 = me.x, y0 = me.y; walk.step(me, Math.sin(face)*speed*dt, -Math.cos(face)*speed*dt); real = Math.min(speed, Math.hypot(me.x-x0, me.y-y0)/Math.max(dt, 1e-3)); }
    vz += (me.z - vz)*Math.min(1, dt*13); if (B) { pose(dt); student.update(dt, 0); } else { student.turn = clamp(turn, -1, 1); student.update(dt, real); student.object.position.set(me.x, vz, -me.y); student.object.rotation.set(0, face, 0); } student.blob.visible = !seat;
    const room0 = walk.rooms.find(r => r.within(me.x, me.y, me.z + .3)); if (B && !room0) bike.out = { x: me.x - Math.sin(face)*.9, y: me.y + Math.cos(face)*.9, z: me.z, face }; if (room0 !== here) { here = room0; $('where').hidden = !here; if (here) { $('where').replaceChildren(here.name); if (here.sketch) { const i = document.createElement('i'); i.textContent = '示意'; $('where').append(i, here.note || '没有找到室内照片，布局是示意'); } crowd(here); } }
    if (here && bike.on) mount(false); { const p = bike.park, m = bike.model; m.object.visible = bike.on || !!p && Math.hypot(p.x - me.x, p.y - me.y) < 120; if (p && !bike.on) m.set(p.x, p.z, p.y, p.face, { angle: .35, roll: .1 }); }
    // the others
    for (const o of others) { const d = Math.hypot(o.at.x-me.x, o.at.y-me.y); o.near = d < 85 && !(o.room && (!o.room.object.visible || Math.abs(o.at.z - me.z) > 6 && room0 !== o.room)) && !(me.z > -1 && o.at.z < -1 && d > 34); o.s.object.visible = o.near; if (o.s.sit) { if (o.near) o.s.update(dt, 0); continue; }
      const q = o.path[o.k], ex = q[0]-o.at.x, ey = q[1]-o.at.y, r = Math.hypot(ex, ey); if (r < .5) { if (o.halts?.includes(o.k)) o.hold = 1.6; o.k = (o.k + 1) % o.path.length; continue; } if (o.hold > 0) o.hold -= dt; const w = Math.atan2(ex, -ey), t = Math.atan2(Math.sin(w - o.a), Math.cos(w - o.a)), wait = d < 1.1 && Math.abs(o.at.z - me.z) < 1.5 && (me.x-o.at.x)*ex + (me.y-o.at.y)*ey > 0; o.a += t*Math.min(1, dt*3.5); const v = wait || o.hold > 0 ? 0 : o.v;
      o.at.x += Math.sin(o.a)*v*dt; o.at.y -= Math.cos(o.a)*v*dt; if (o.near) { o.at.z += (walk.floorAt(o.at.x, o.at.y, o.at.z) - o.at.z)*Math.min(1, dt*12); o.s.turn = clamp(t, -1, 1); o.s.update(dt, v); o.s.object.position.set(o.at.x, o.at.z, -o.at.y); o.s.object.rotation.y = o.a; } }
    // doors
    const P = people(); for (const d of walk.doors) { const near = P.some(p => Math.abs(p.z - d.z) < 1.2 && Math.hypot(p.x-d.mid[0], p.y-d.mid[1]) < 2.3); if (near || d.open) { d.open = clamp(d.open + (near ? 1.9 : -1.2)*dt, 0, 1); d.object.rotation.y = d.a0 + d.swing*d.open*d.open*(3 - 2*d.open); } }
    // light: rooms get their own lamps
    const room = room0; inside += ((room ? 1 : 0) - inside)*Math.min(1, dt*3.5); if (Math.abs(inside - (room ? 1 : 0)) < .004) inside = room ? 1 : 0; light(inside, room?.key ? cool : warm, room?.key ? pale : floorTone, room?.key ? 2.45 : 2.15); if (room) lamp(me.x, me.y, me.z);
    // camera behind the back, in front of walls, below ceilings
    look.dist += (look.want - look.dist)*Math.min(1, dt*8); const h = seat ? 1.15 : 1.52, D = look.dist, cp = Math.cos(look.pitch), off = [sn*cp*D, cs*cp*D], z0 = vz + h; let zt = z0 + Math.sin(look.pitch)*D, k = walk.sight([me.x, me.y], [me.x - off[0], me.y - off[1]], z0, zt); k = Math.max(.1, k - (k < 1 ? .25/D : 0));
    let cx = me.x - off[0]*k, cy = me.y - off[1]*k, cz = z0 + (zt - z0)*k; const fl = walk.floorAt(cx, cy, Math.max(me.z, cz), 0); if (fl > -100 && cz < fl + .25) cz = fl + .25; if (room && room.within(cx, cy, vz + 1)) cz = Math.min(cz, room.ceil(cx, cy, me.z) - .35); if (!room && me.z < -1.4) cz = Math.min(cz, -1.15);
    eye.set(cx, cz, -cy); head.set(me.x, z0, -me.y); if (k*D < .75) head.set(me.x + sn*3, z0 - Math.sin(look.pitch)*3, -(me.y + cs*3)); cam.position.copy(eye); cam.lookAt(head); student.object.children[0].visible = eye.distanceTo(head) > .7 && k*D > .55;
    if (Math.hypot(me.x-sx, me.y-sy) > 26 || moved > 1e8) { sx = me.x; sy = me.y; moved = 0; shadow([me.x, me.y]); }
    offer(); still = goal || B && (bike.v || Math.abs(ix) > .1) || drag.size || others.some(o => o.near && !o.s.sit) ? 0 : still + dt; return still < 3;
  }
  return { start, stop, update, mount, bike, places: Object.keys(PLACES), PLACES, get on() { return on; }, me, look, stick, keys, get people() { return others; }, get student() { return student; } };
}
