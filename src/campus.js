// Builds the campus as three.js geometry from data/campus.json.
// Used by the viewer (browser) and by tools/export_glb.mjs (Node).
// Data is x = east, y = north; the scene is X = east, Y = up, Z = south.
import * as THREE from 'three';
import { drape, ground, toXY } from './terrain.js';
import { surroundings } from './surroundings.js';
import { Library, block, local, place, span, spot } from './parts.js';

// Long horizontal windows. Each rule returns the openings of one storey as [from, to] fractions of the facade.
const ribbon = {
  plain: (f, n, k) => f ? [[[.05, .95], [.05, .82], [.16, .95]][(f + k) % 3]] : [[.08, .4], [.5, .92]],
  hall: (f, n) => f === n-1 ? [[.03, .97]] : f ? [[.08, .3], [.55, .92]] : [[.06, .44], [.58, .94]],
  tower: (f, n, k) => { const g = k % 2 ? 1 : 0, m = ([a, b]) => g ? [1-b, 1-a] : [a, b];       // groups of storeys, shifted against each other
    return f < 2 ? [m([.05, .16]), m([.2, .34]), m([.4, .64])] : f < 4 ? [m([.05, .65])] : f < 8 ? [m([.2, .97])] : [m([.05, .65])]; },
  slab: (f, n) => f === n-1 ? [[.03, .97]] : [[.03, .31], [.36, .64], [.69, .97]],
  head: (f, n, k) => [f % 3 ? [.04, .82] : [.18, .96]],
};
// Colours, materials and window layouts follow photographs of the buildings; sizes in metres.
const STYLES = {        // mat = PBR material, wall = its tint
  ost:      { mat: 'brick', wall: '#9f998f', band: 1.55, open: ribbon.plain },
  aula:     { mat: 'brick', wall: '#7f6a60', band: 1.5, open: ribbon.hall },
  aim:      { mat: 'brick', wall: '#574d49', band: 1.6, open: ribbon.plain },
  tower10:  { mat: 'brick', wall: '#e6e3dc', band: 1.75, open: ribbon.tower },
  greige:   { mat: 'brick', wall: '#a19e99', band: 1.6, open: ribbon.slab, head: ribbon.head },
  grey:     { mat: 'brick', wall: '#8f8c88', band: 1.6, open: ribbon.slab, head: ribbon.head },
  beige:    { mat: 'brick', wall: '#bdb7ab', bay: 5.4, pier: 1.5, band: 0.95, shift: 0.3, mull: 4 },
  stone:    { mat: 'brick', wall: '#a3a099', bay: 5.4, pier: 1.5, band: 0.95, shift: 0.3, mull: 4 },
  red:      { mat: 'brick', wall: '#6b574e', bay: 3.2, pier: 1.3, band: 1.75 },
  glass:    { mat: 'steel', wall: '#dfe9ea', bay: 1.5, pier: 0.07, band: 0.28, glass: '#86a3a8' },
  gravity:  { glass: '#4a5a5e' },
  hall:     { mat: 'brick', wall: '#9b5d47', bay: 4.6, pier: 1.3, band: 1.5, gable: 4.2 },
  retail:   { mat: 'concrete', plain: true, wall: '#d3ccc0', bay: 5.5, pier: 1.3, band: 2.1 },
  tower:    { mat: 'concrete', wall: '#dddad3', bay: 3.2, pier: 0.4, band: 1.1 },
  housing:  { mat: 'concrete', wall: '#eeebe4', bay: 3.6, pier: 1.5, band: 1.0, plain: true },
  parking:  { mat: 'concrete', pierMat: 'steel', wall: '#b9b8b3', bay: 5, pier: 0.12, band: 0.5, glass: '#26282a', unlit: true, slats: 5 },
};
const GROUND = {       // tint, height, material
  ballast: ['#a59a8c', 0.02, 'gravel'], dirt: ['#bfa27c', 0.02, 'gravel'], campus: ['#cfc6b8', 0.035, 'paving'], asphalt: ['#8f8c88', 0.05, 'asphalt'],
  grass: ['#8fa65f', 0.065, 'grass'], scrub: ['#7d9455', 0.065, 'grass'], pitch: ['#b5744f', 0.08, 'asphalt'], platform: ['#b9b4ab', 0.5, 'paving'],
  water: ['#5fa3b5', 0.3, 'water'], river: ['#6f9fae', 0.05, 'water'],
};
export const PBR = ['brick', 'concrete', 'paving', 'asphalt', 'gravel', 'grass', 'wood', 'fabric', 'steel', 'stone', 'flag', 'bark', 'pinebark'];
const PINES = [[41, 82, 14], [45.5, 86, 15.5], [43.5, 78, 13], [-63, -47, 13], [-60.5, -52, 14.5], [-66, -55, 12.5],
  [-75.6, -97.5, 13.5], [-71.5, -92, 15], [-84.8, -95.5, 12]];      // by the library, west of the canteen, above the steps
const PAVING_ANGLE = -0.39;    // the slabs follow the campus grid, not north
const FRAME = '#3d4043', STEEL = '#8b8f92';

function rng(seed) {            // small seeded generator, so every build is identical
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const neg = v => [-v[0], -v[1], -v[2]];

class Mesher {                  // collects coloured faces into one indexed geometry; UVs are in metres
  constructor(rot = 0) { this.p = []; this.n = []; this.c = []; this.t = []; this.i = []; this.cos = Math.cos(rot); this.sin = Math.sin(rot); }
  add(pts, up, col) {           // convex face; `up` = the side it should be seen from
    let n = null;
    for (let k = 2; k < pts.length && !n; k++) {
      const [a, b, c] = [pts[0], pts[k-1], pts[k]], u = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], v = [c[0]-a[0], c[1]-a[1], c[2]-a[2]];
      const m = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]], len = Math.hypot(...m);
      if (len > 1e-7) n = m.map(q => q/len);
    }
    if (!n) return;
    const flip = n[0]*up[0]+n[1]*up[1]+n[2]*up[2] < 0; if (flip) n = neg(n);
    const base = this.p.length/3, h = Math.hypot(n[0], n[2]) || 1, tx = n[2]/h, tz = -n[0]/h, flat = Math.abs(n[1]) > 0.75;
    for (const q of pts) {
      this.p.push(q[0], q[1], q[2]); this.n.push(n[0], n[1], n[2]); this.c.push(col.r, col.g, col.b);
      if (flat) this.t.push(q[0]*this.cos + q[2]*this.sin, q[0]*this.sin - q[2]*this.cos); else this.t.push(q[0]*tx + q[2]*tz, q[1]);
    }
    for (let k = 2; k < pts.length; k++) this.i.push(base, base + (flip ? k : k-1), base + (flip ? k-1 : k));
  }
  tri(a, b, c, up, col) { this.add([a, b, c], up, col); }
  quad(a, b, c, d, up, col) { this.add([a, b, c, d], up, col); }
  cap(poly, holes, y, col, up = 1) {
    const v = r => r.map(q => new THREE.Vector2(q[0], q[1])), all = [poly, ...holes].flat();
    for (const f of THREE.ShapeUtils.triangulateShape(v(poly), holes.map(v)))
      this.tri(...f.map(i => [all[i][0], y, -all[i][1]]), [0, up, 0], col);
  }
  walls(poly, y0, y1, col, sign = 1) {
    for (const e of edges(poly)) this.quad(at(e, 0, 0, y0), at(e, e.len, 0, y0), at(e, e.len, 0, y1), at(e, 0, 0, y1),
      [e.n[0]*sign, 0, -e.n[1]*sign], col);
  }
  prism(poly, holes, y0, y1, col, top = col) {
    this.walls(poly, y0, y1, col); holes.forEach(h => this.walls(h, y0, y1, col, -1)); this.cap(poly, holes, y1, top);
  }
  // Box along edge e, d = distance outwards. `skip` names faces nobody can see: i(nner) o(uter) t(op) u(nder) l(eft) r(ight).
  box(e, u0, u1, y0, y1, d0, d1, col, skip = '') {
    const P = (u, d, y) => at(e, u, d, y), N = [e.n[0], 0, -e.n[1]], U = [e.u[0], 0, -e.u[1]], on = k => !skip.includes(k);
    if (on('o')) this.quad(P(u0,d1,y0), P(u1,d1,y0), P(u1,d1,y1), P(u0,d1,y1), N, col);
    if (on('i')) this.quad(P(u0,d0,y0), P(u1,d0,y0), P(u1,d0,y1), P(u0,d0,y1), neg(N), col);
    if (on('t')) this.quad(P(u0,d0,y1), P(u1,d0,y1), P(u1,d1,y1), P(u0,d1,y1), [0,1,0], col);
    if (on('u')) this.quad(P(u0,d0,y0), P(u1,d0,y0), P(u1,d1,y0), P(u0,d1,y0), [0,-1,0], col);
    if (on('l')) this.quad(P(u0,d0,y0), P(u0,d1,y0), P(u0,d1,y1), P(u0,d0,y1), neg(U), col);
    if (on('r')) this.quad(P(u1,d0,y0), P(u1,d1,y0), P(u1,d1,y1), P(u1,d0,y1), U, col);
  }
  ribbon(line, w, y, col, side = 0, skirt = 0) {         // flat strip along a polyline, `side` shifts it sideways, `skirt` closes its edges
    const off = offset(line, side + w/2), of2 = offset(line, side - w/2);
    for (let i = 0; i + 1 < line.length; i++) this.quad(...[off[i], off[i+1], of2[i+1], of2[i]].map(q => [q[0], y, -q[1]]), [0,1,0], col);
    if (skirt) for (let i = 0; i + 1 < line.length; i++) for (const [A, B] of [[off, of2], [of2, off]])
      this.quad([A[i][0], y-skirt, -A[i][1]], [A[i+1][0], y-skirt, -A[i+1][1]], [A[i+1][0], y, -A[i+1][1]], [A[i][0], y, -A[i][1]], [A[i][0]-B[i][0], 0, -(A[i][1]-B[i][1])], col);
  }
  tube(x, y, r0, r1, h0, h1, col, n = 8, top = true) {   // vertical (tapered) cylinder
    const R = (r, h) => Array.from({ length: n }, (_, i) => [x + r*Math.cos(i*2*Math.PI/n), h, -y + r*Math.sin(i*2*Math.PI/n)]), A = R(r0, h0), B = R(r1, h1);
    A.forEach((p, i) => { const j = (i+1) % n; this.quad(p, A[j], B[j], B[i], [(p[0]+A[j][0])/2-x, 0.01, (p[2]+A[j][2])/2+y], col); });
    if (top && r1 > 0) this.add(B, [0, 1, 0], col);
  }
  mesh(mat, name, detail) {
    const g = new THREE.BufferGeometry(), n8 = new Int8Array(this.n.length), c8 = new Uint8Array(this.c.length);
    this.n.forEach((v, i) => { n8[i] = Math.round(v*127); }); this.c.forEach((v, i) => { c8[i] = Math.round(Math.min(1, v)*255); });
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(n8, 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(c8, 3, true));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2));
    g.setIndex(this.p.length/3 > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    const m = new THREE.Mesh(g, mat); m.name = name; m.castShadow = !detail; m.receiveShadow = true; m.userData.detail = !!detail; return m;
  }
}
class Kit {                     // one Mesher per material; `detail` parts are only drawn close to the camera
  constructor() { this.parts = new Map(); this.lib = new Library(Mesher); }
  put(...a) { this.lib.put(...a); }        // a copy of a shared shape from parts.js
  get(mat, detail = false) {
    const k = mat + (detail ? '+' : ''); if (!this.parts.has(k)) this.parts.set(k, new Mesher(mat === 'paving' ? PAVING_ANGLE : 0)); return this.parts.get(k);
  }
  group(mats, name) {
    const g = new THREE.Group(); g.name = name;
    for (const [k, m] of this.parts) if (m.i.length) { const mat = k.replace('+', ''); const o = m.mesh(mats[mat], `${name} ${k}`, k.endsWith('+')); if (mat === 'clear' || mat === 'pane') o.castShadow = false; g.add(o); }
    this.lib.build(mats, g, mats.mode || 'batched'); return g;
  }
}
export const at = (e, u, d, y) => [e.a[0] + e.u[0]*u + e.n[0]*d, y, -(e.a[1] + e.u[1]*u + e.n[1]*d)];
export function edges(poly) {
  return poly.map((a, i) => { const b = poly[(i+1) % poly.length], len = Math.hypot(b[0]-a[0], b[1]-a[1]);
    const u = [(b[0]-a[0])/len, (b[1]-a[1])/len]; return { a, b, len, u, n: [u[1], -u[0]] }; }).filter(e => e.len > 0.005);
}
function offset(line, d) {
  return line.map((p, i) => {
    const q = line[Math.max(i-1, 0)], r = line[Math.min(i+1, line.length-1)];
    const nrm = (a, b) => { const l = Math.hypot(b[0]-a[0], b[1]-a[1]) || 1; return [-(b[1]-a[1])/l, (b[0]-a[0])/l]; };
    const a = i ? nrm(q, p) : nrm(p, r), b = i < line.length-1 ? nrm(p, r) : a, m = [a[0]+b[0], a[1]+b[1]];
    const k = 2 / Math.max(m[0]*m[0]+m[1]*m[1], 0.8);
    return [p[0]+m[0]*d*k, p[1]+m[1]*d*k];
  });
}
const centroid = p => { let a = 0, x = 0, y = 0; p.forEach((s, i) => { const t = p[(i+1)%p.length], c = s[0]*t[1]-t[0]*s[1];
  a += c; x += (s[0]+t[0])*c; y += (s[1]+t[1])*c; }); return [x/(3*a), y/(3*a)]; };
const scaled = (p, k, c = centroid(p)) => p.map(q => [c[0]+(q[0]-c[0])*k, c[1]+(q[1]-c[1])*k]);
const lerp = (a, b, t) => [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t];
const inPoly = (x, y, p) => { let r = false; for (let i = 0, j = p.length-1; i < p.length; j = i++)
  if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0]-p[i][0])*(y-p[i][1])/(p[j][1]-p[i][1])+p[i][0]) r = !r; return r; };

export function makeMaterials() {
  const std = (name, o) => Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, ...o }), { name });
  const m = Object.fromEntries(PBR.map(k => [k, std(k, k === 'steel' ? { metalness: 1, roughness: 0.38 } : k === 'fabric' || k === 'flag' ? { side: THREE.DoubleSide, roughness: 1 } : {})]));
  return { ...m, paint: std('paint', { roughness: 0.5 }), clear: std('clear', { roughness: 0.05, transparent: true, opacity: 0.28, depthWrite: false }), pane: std('pane', { roughness: 0.04, transparent: true, opacity: 0.2, depthWrite: false }), leaves: std('leaves', { side: THREE.DoubleSide, roughness: 0.75 }), plants: std('plants', { flatShading: true }), water: std('water', { roughness: 0.08, metalness: 0.1 }),
    glass: std('glass', { roughness: 0.1, metalness: 0.35 }),
    lit: std('lit', { roughness: 0.14, metalness: 0.25, emissive: new THREE.Color('#ffc774'), emissiveIntensity: 0 }) };
}

// One volume with a real relief facade: glass panes set 28 cm back between bands and piers,
// each with a metal frame, mullion and sill; metal coping on the parapet; plant on the roof.
function volume(kit, b, poly, holes, y0, levels, st, rnd, roofPlant = true, open = st.open) {
  const wall = new THREE.Color(st.wall), core = new THREE.Color('#33353a'), roof = new THREE.Color('#aba69d'), D = 0.32, frameCol = new THREE.Color(st.glass && !st.unlit ? '#c3c9ca' : FRAME);
  const top = y0 + levels*b.h, glass = new THREE.Color(st.glass || '#4d6169'), tmp = new THREE.Color(), W = kit.get(st.mat), P = kit.get(st.pierMat || st.mat), F = kit.get('steel', true);
  W.walls(poly, y0, top, core); holes.forEach(h => W.walls(h, y0, top, core, -1)); kit.get('gravel').cap(poly, holes, top, roof);
  const rb = rng(Math.round(poly[0][0]*97 + poly[0][1]*31 + y0)), fc = '#' + frameCol.getHexString(), mm = v => +v.toFixed(3);
  const win = (e, sgn, u, w, lo, h, slim) => kit.put('window', [mm(w), mm(h), fc, slim], place(e, u, 0, lo, { sgn, w }), { near: 38 });
  const shade = (e, sgn, u, w, hi, h, drop) => kit.put('blind', [mm(w), Math.round((h - .2)/.075*drop)], place(e, u, 0, hi, { sgn, w }), { near: 32 });
  const face = (e, sgn, k0 = 0) => {
    const n = Math.max(1, Math.round(e.len / (st.bay || 4))), w = e.len / n, d = v => v*sgn;
    const bx = (M, u0, u1, a, z, o0, o1, col, skip = '') => M.box(e, u0, u1, a, z, Math.min(d(o0), d(o1)), Math.max(d(o0), d(o1)), col,
      sgn > 0 ? skip : skip.replace(/[io]/g, k => k === 'i' ? 'o' : 'i'));
    for (let f = 0; f <= levels; f++) {                 // storey bands; the last one is the parapet
      const y = y0 + f*b.h;
      if (f === 0) { y0 ? bx(W, -D, e.len + D, y - st.band/2, y + 0.75, 0, D + 0.01, wall, 'i') : bx(W, -D, e.len + D, 0, 0.35, 0, D, tmp.copy(wall).multiplyScalar(0.7), 'iu'); continue; }
      if (f < levels) { bx(W, -D, e.len + D, y - st.band/2, y + st.band/2, 0, D, wall, 'i'); continue; }
      bx(W, -D, e.len + D, y - st.band/2, y, 0, D, wall, 'it'); bx(W, -D, e.len + D, y, y + 0.75, -0.25, D, wall, 'u');
      { const w = e.len + 2*D + .06; kit.put('coping', [-.29, D + .04, STEEL], place(e, -D - .03, 0, y + .75, { sgn, w, scale: [w, 1, 1] }), { far: 900 }); }
    }
    for (let f = 0; f < levels; f++) {
      const lo = y0 + f*b.h + (f ? st.band/2 : y0 ? 0.75 : 0.35), hi = y0 + (f+1)*b.h - st.band/2, ground = f === 0 && y0 === 0;
      if (st.slats) for (let k = 1; k < st.slats; k++) { const y = lo - 0.1 + (hi - lo + 0.2)*k/st.slats; bx(kit.get('steel'), -D, e.len + D, y - 0.06, y + 0.06, 0.1, D, tmp.set('#c4c6c4'), 'i'); }
      if (open) {                                         // long windows between solid brickwork
        let u = -D; const list = e.len < 6 ? [] : open(f, levels, k0);
        for (const [p, q] of [...list, [1, 1]]) {
          const a = p === 1 ? e.len + D : p*e.len, z = q*e.len; if (a > u) bx(W, u, a, lo, hi, 0, D, wall, 'itu'); u = z; if (z <= a) continue;
          const cnt = Math.max(1, Math.round((z - a)/1.35)), at4 = (v, y) => at(e, v, d(0.04), y), drop = f && st.mat === 'brick' && rb() < 0.16 ? [.4, .7, 1][Math.floor(rb()*3)] : 0;
          for (let c = 0; c < cnt; c++) { const x0 = a + (z - a)*c/cnt, x1 = a + (z - a)*(c + 1)/cnt;
            kit.get(rnd() < 0.4 ? 'lit' : 'glass').quad(at4(x0, lo), at4(x1, lo), at4(x1, hi), at4(x0, hi), [e.n[0]*sgn, 0, -e.n[1]*sgn], tmp.copy(glass).multiplyScalar(0.85 + rnd()*0.35));
            win(e, sgn, x0, x1 - x0, lo, hi - lo); if (drop) shade(e, sgn, x0, x1 - x0, hi, hi - lo, drop); }
          kit.put('sill', ['#5b5e60'], place(e, a - .02, 0, lo, { sgn, w: z - a + .04, scale: [z - a + .04, 1, 1] }), { far: 160 });
        }
        continue;
      }
      for (let i = 0; i < n; i++) {
        const jitter = st.shift && !ground && rnd() < st.shift, pw = ground ? Math.min(st.pier, 0.5) : st.pier;
        let a = i*w + pw/2, z = i*w + w - pw/2;
        bx(P, Math.max(-D, i*w - pw/2), i*w + pw/2, lo, hi, 0, D, wall, 'itu');
        if (jitter) { const left = rnd() < 0.5, s = i*w + (left ? pw/2 : w*0.62 - pw/2);      // closed panel narrows the window
          bx(W, s, s + w*0.38, lo, hi, 0, D - 0.04, tmp.copy(wall).multiplyScalar(0.93), 'itu'); if (left) a = s + w*0.38; else z = s; }
        const pane = kit.get(!st.unlit && rnd() < (st.glass ? 0.55 : 0.4) ? 'lit' : 'glass'), k = 0.85 + rnd()*0.35, q = (u, y) => at(e, u, d(0.04), y);
        pane.quad(q(a, lo), q(z, lo), q(z, hi), q(a, hi), [e.n[0]*sgn, 0, -e.n[1]*sgn], tmp.copy(glass).multiplyScalar(k));
        if (st.unlit) continue;
        const cnt = z - a > 1.5 && st.mat !== 'steel' ? st.mull || 2 : 1, wd = (z - a)/cnt, drop = !ground && st.mat === 'brick' && rb() < 0.14 ? [.4, .7, 1][Math.floor(rb()*3)] : 0;
        for (let c = 0; c < cnt; c++) { win(e, sgn, a + wd*c, wd, lo, hi - lo, st.mat === 'steel'); if (drop) shade(e, sgn, a + wd*c, wd, hi, hi - lo, drop); }
        if (!ground && st.mat !== 'steel') kit.put('sill', [STEEL], place(e, a - .02, 0, lo, { sgn, w: z - a + .04, scale: [z - a + .04, 1, 1] }), { far: 160 });
      }
      bx(P, e.len - st.pier/2, e.len + Math.min(D, st.pier/2), lo, hi, 0, D, wall, 'itu');
    }
  };
  edges(poly).forEach((e, k) => face(e, 1, k)); holes.forEach(h => edges(h).forEach(e => face(e, -1)));
  const s = scaled(poly, 0.36), hasRoom = roofPlant && !holes.length && !st.unlit && !st.plain;
  if (hasRoom) {                                          // plant room with louvres
    kit.get('concrete').prism(s, [], top, top + 2.2, new THREE.Color('#8d8a85'), new THREE.Color('#9b9892'));
    for (const e of edges(s)) for (let y = top + 0.25; y < top + 2; y += 0.22) F.box(e, 0.15, e.len - 0.15, y, y + 0.05, 0, 0.07, new THREE.Color('#77797a'), 'ilr');
  }
  if (!st.unlit && !st.gable) {                          // air handling units and vents, schematic
    const xs = poly.map(q => q[0]), ys = poly.map(q => q[1]), in2 = scaled(poly, 0.78), out = scaled(poly, 0.46), e0 = edges(poly)[0], C = kit.get('steel', true);
    for (let i = 0, k = 0; i < 60 && k < 9; i++) {
      const x = Math.min(...xs) + rnd()*(Math.max(...xs) - Math.min(...xs)), y = Math.min(...ys) + rnd()*(Math.max(...ys) - Math.min(...ys));
      if (!inPoly(x, y, in2) || !inPoly(x, y, poly) || (hasRoom && inPoly(x, y, out)) || holes.some(h => inPoly(x, y, scaled(h, 1.4)))) continue;
      if (k++ % 3) { C.tube(x, y, 0.22, 0.22, top, top + 0.9, col('#a3a6a6')); C.tube(x, y, 0.36, 0.3, top + 0.9, top + 1.05, col('#a3a6a6')); }
      else { C.prism(rect(x, y, 2.6, 1.5, e0.u), [], top + 0.25, top + 1.6, col('#b1b4b3')); C.prism(rect(x, y, 2.2, 0.2, e0.u), [], top, top + 0.25, col('#666a6c')); C.tube(x, y, 0.5, 0.5, top + 1.6, top + 1.75, col('#55595b'), 12); }
    }
  }
}
export const triangulate = (poly, holes) => { const v = r => r.map(q => new THREE.Vector2(q[0], q[1])); return THREE.ShapeUtils.triangulateShape(v(poly), holes.map(v)); };
export const col = c => new THREE.Color(c);
const rect = (x, y, l, w, u) => [[-l/2, -w/2], [l/2, -w/2], [l/2, w/2], [-l/2, w/2]].map(([a, b]) => [x + a*u[0] - b*u[1], y + a*u[1] + b*u[0]]);

// Street furniture. Positions are schematic; the terrace belongs to the cafeteria on the ground floor of M.
function furniture(kit, terrace, racks) {
  const xy = (e, u, d) => [e.a[0] + e.u[0]*u + e.n[0]*d, e.a[1] + e.u[1]*u + e.n[1]*d], near = { near: 45, far: 250 };
  [4, 9.5, 15, 20.5, 26].forEach((u, i) => {
    kit.put('parasol', [i % 2 ? '#a8452f' : '#efe6d6'], spot(...xy(terrace, u, 4.2), .05, [Math.cos(i*.9), Math.sin(i*.9)]), { near: 40, far: 500 });
    const [tx, ty] = xy(terrace, u + 1.25, 4.35); kit.put('table', [], spot(tx, ty, .05, [Math.cos(i), Math.sin(i)]), near);
    for (let k = 0; k < 4; k++) { const a = k*Math.PI/2 + .6 + i, r = .74 + .07*Math.sin(i*5 + k*3), b = a + Math.PI + .22*Math.sin(i*3 + k*7); kit.put('chair', [], spot(tx + r*Math.cos(a), ty + r*Math.sin(a), .05, [Math.cos(b), Math.sin(b)]), { near: 30, far: 160 }); }
  });
  for (let i = 0; i < 9; i++) kit.put('hoop', [], spot(...xy(racks, 3 + i*.95, 3), .05, racks.n), { far: 160 });
  for (const [x, y] of [[12, 13], [17.5, 26], [23, 39], [-64, -6], [-66, -46], [-6, -30], [-20, -62], [-48, -58]]) kit.put('lamp', [], spot(x, y, .045, [.92, -.39]), { far: 420 });
  [[-20, -25.5, .2], [-19.6, -23, .1], [-19.8, -20.5, 0], [-20.4, -18, -.2]].forEach(([x, y, a], i) => kit.put('deck', [['#a8452f', '#efe6d6', '#5f7f86', '#d3a24c'][i]], spot(x, y, .045, [Math.cos(a), Math.sin(a)]), { far: 160 }));
  for (let i = 0; i < 8; i++) kit.put('bollard', [], spot(-15 + i*1.5, -57.5 - i*1.05, .045), { far: 220 });      // beside the bridge stair
}

// Pitched roof over the long rectangular part of a hall.
// GRAVITY, the Campus Founders building: a recessed two-storey timber and glass base, then three
// single-storey boxes in an exposed grey-green steel frame, each shifted, with set-back terrace
// storeys between them. Offsets are read off photographs, so they are approximate.
function gravity(kit, poly, h, rnd) {
  const south = edges(poly).sort((a, b) => a.n[1] - b.n[1])[0], box = ([x0, x1, y0, y1]) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => { const p = at(south, x, -y, 0); return [p[0], -p[2]]; });
  const W = south.len, green = col('#7b8470'), oak = col('#b88a54'), soffit = col('#c4b59b'), fascia = col('#a9aaa6'), dark = new THREE.Color(STYLES.gravity.glass), tmp = new THREE.Color();
  const P = kit.get('paint'), R = kit.get('paint', true), T = kit.get('wood');
  const glaze = (e, y0, y1, w, back) => { const n = Math.max(1, Math.round(e.len/w)); for (let i = 0; i < n; i++) { const a = e.len*i/n, z = e.len*(i+1)/n, q = (u, y) => at(e, u, -back, y);
    kit.get(rnd() < 0.55 ? 'lit' : 'glass').quad(q(a, y0), q(z, y0), q(z, y1), q(a, y1), [e.n[0], 0, -e.n[1]], tmp.copy(dark).multiplyScalar(0.85 + rnd()*0.35)); } return n; };
  const timber = (r, y0, y1, storeys) => { const p = box(r); for (const e of edges(p)) { const n = Math.max(1, Math.round(e.len/1.35));
    if (storeys === 1) glaze(e, y0, y1, 1.35, 0.1); else for (let i = 0; i < n; i++) for (const g of [1, -1]) { const q = (u, y) => at(e, u, -0.05, y); kit.get('pane').quad(q(e.len*i/n, y0), q(e.len*(i+1)/n, y0), q(e.len*(i+1)/n, y1), q(e.len*i/n, y1), [e.n[0]*g, 0, -e.n[1]*g], tmp.set('#5f7478')); }
    for (let i = 0; i <= n; i++) kit.put('fin', [+(y1 - y0).toFixed(3), storeys === 1 ? -.1 : -.17, .08, '#b88a54'], place(e, e.len*i/n, 0, y0), { near: 40, far: 330 });
    for (let k = 0; k <= storeys; k++) { const y = y0 + (y1 - y0)*k/storeys; T.box(e, 0, e.len, Math.max(y0, y - 0.2), Math.min(y1, y + 0.2), -0.1, 0.06, oak, 'i'); } } };
  const frame = (r, y0, y1) => { const p = box(r); kit.get('gravel').cap(p, [], y1 + 0.02, col('#aba69d')); T.cap(p, [], y0, soffit, -1);
    for (const e of edges(p)) {
      glaze(e, y0 + 0.3, y1 - 0.3, 2.7, 0.6); const n = Math.round(e.len/5.4);
      P.box(e, 0, e.len, y0, y0 + 0.3, -0.62, -0.5, fascia); P.box(e, 0, e.len, y1 - 0.3, y1, -0.62, -0.5, fascia);
      for (const y of [y0 + 0.02, y1 - 0.42]) { P.box(e, -0.02, e.len + 0.02, y, y + 0.4, -0.05, 0, green); P.box(e, 0, e.len, y, y + 0.05, -0.3, 0.02, green); P.box(e, 0, e.len, y + 0.35, y + 0.4, -0.3, 0.02, green); }      // I-beams
      for (let i = 0; i <= n; i++) { const u = Math.min(e.len - 0.15, Math.max(0.15, e.len*i/n)); block(local(P, e), u - 0.15, u + 0.15, y0 + 0.4, y1 - 0.4, -0.32, 0, 0.008, green); for (const y of [y0 + .62, y1 - .62]) kit.put('joint', ['#87907c'], place(e, u, 0, y), { far: 70 }); }
      for (let i = 0; i <= 2*n; i++) { const u = e.len*i/(2*n); R.box(e, u - 0.04, u + 0.04, y0 + 0.3, y1 - 0.3, -0.62, -0.5, col(FRAME), 'itu'); }
      P.box(e, 0, e.len, y1, y1 + 0.32, -0.35, 0, fascia, 'u');
    } };
  const railing = (r, y) => { for (const e of edges(box(r))) { for (let u = 0.1; u < e.len; u += 1.35) kit.put('post', [1.08, FRAME], place(e, u, -.28, y), { far: 150 });
    for (const k of [1.09, 0.88, 0.66, 0.44, 0.22]) kit.put('rail', k > 1 ? [.021, FRAME] : [.005, STEEL], span(at(e, 0, -.28, y + k), at(e, e.len, -.28, y + k)), { near: 60, far: k > 1 ? 330 : 90 }); } };
  const b3 = [0, W, 0, 32], b5 = [3, W + 3, -1.5, 31], b7 = [-2.8, W + 1.4, -0.3, 31.5], y = [0, 2*h, 3*h, 4*h, 5*h, 6*h, 7*h];
  timber([2, W - 0.4, 0.7, 31], 0, y[1], 2); frame(b3, y[1], y[2]);
  timber([4.5, W - 2.5, 2.8, 29], y[2], y[3], 1); frame(b5, y[3], y[4]);
  timber([6, W, 1.6, 28.5], y[4], y[5], 1); frame(b7, y[5], y[6]);
  { // ground floor behind the timber facade: bare rooms, only the facade is after photographs
    const r = [2.25, W - .65, .95, 30.75], C = kit.get('concrete'), f = box(r), lamp = (u, d, yy) => { const p = at(south, u, -d, 0); kit.put('tubeLight', [], spot(p[0], -p[2], yy, south.u), { far: 90 }); };
    kit.get('stone').cap(f, [], .06, col('#b9b2a8')); C.prism(box([13, 27, 11, 23]), [], .06, y[1], col('#cfcac1')); C.prism(box([2.6, W - 1, 18, 30.5]), [box([13, 27, 11.01, 23]).slice().reverse()].slice(1), h - .28, h, col('#d5d0c6')); C.cap(box([2.6, W - 1, 18, 30.5]), [], h - .28, col('#d5d0c6'), -1);
    for (const u of [7.5, 13.2, 19, 24.8, 30.6]) for (const d of [5.4, 28]) { const p = at(south, u, -d, 0); C.tube(p[0], -p[2], .19, .19, .06, y[1], col('#c9c4ba'), 20, false); }
    for (let u = 5; u < W - 2; u += 3.4) for (const [d, yy] of [[4, y[1]], [8.2, y[1]], [21, h - .28], [26, h - .28]]) lamp(u, d, yy);
    for (const [u, d] of [[8.5, 3], [15.4, 3.3], [22.4, 2.9], [28.6, 3.4]]) { const c = at(south, u, -d, 0), x = c[0], yy = -c[2]; kit.put('table', [], spot(x, yy, .06), { near: 45, far: 110 }); for (let k = 0; k < 4; k++) { const a = k*1.571 + u, g = a + Math.PI; kit.put('chair', [], spot(x + .78*Math.cos(a), yy + .78*Math.sin(a), .06, [Math.cos(g), Math.sin(g)]), { near: 30, far: 110 }); } }
  }
  railing(b3, y[2] + 0.32); railing(b5, y[4] + 0.32);
  for (const [r, yy] of [[[W - 1.9, W - 0.9, 4, 26], y[2]], [[1.2, 2.4, 5, 24], y[2]], [[W + 1, W + 2, 3, 24], y[4]], [[8, 30, -0.9, 0.1], y[4]]]) { kit.get('concrete').prism(box(r), [], yy, yy + 0.45, fascia); kit.get('grass').prism(box(r), [], yy + 0.45, yy + 0.8, col('#86a058')); }
  const sky = box([15, 29, 10, 21]); P.walls(sky, y[6], y[6] + 1.1, fascia); kit.get('lit').cap(sky, [], y[6] + 1.1, col('#9fbcc0'));      // glass roof of the atrium
  for (const e of [edges(sky)[0]]) for (let u = 0; u <= e.len; u += 1.4) R.box(e, u, u + 0.06, y[6] + 1.1, y[6] + 1.18, -11, 0, fascia, 'u');
  for (const r of [[34, 38, 8, 14], [34, 37, 17, 22], [6, 10, 12, 19]]) kit.get('steel').prism(box(r), [], y[6] + 0.3, y[6] + 1.9, col('#b1b4b3'));
}

// Balconies and a set-back top storey for the student flats.
function balconies(kit, poly, h, levels) {
  for (const e of edges(poly)) if (e.len > 14) for (let f = 1; f < levels; f++) { const y = f*h;
    kit.get('concrete').box(e, 1, e.len - 1, y - 0.2, y, 0.32, 1.75, col('#e2ded6'), 'i');
    for (let k = 0; k < 5; k++) kit.get('steel').box(e, 1, e.len - 1, y + 0.12 + k*0.2, y + 0.27 + k*0.2, 1.68, 1.74, col('#7d8285'));
    for (let u = 1; u < e.len; u += 3.6) kit.get('wood', true).box(e, u, u + 0.06, y, y + 2.1, 0.32, 1.6, col('#a97c50')); }
}

function gable(m, poly, y, rise) {   // clay red, same bricks as the walls
  const [e, f] = edges(poly).sort((a, b) => b.len - a.len), c = new THREE.Color('#7c5145');
  const along = p => (p[0]-e.a[0])*e.u[0] + (p[1]-e.a[1])*e.u[1], [t0, t1] = [along(f.a), along(f.b)].sort((a, b) => a - b);
  const from = Math.max(0, t0), to = Math.min(e.len, t1), w = Math.abs((f.a[0]-e.a[0])*e.n[0] + (f.a[1]-e.a[1])*e.n[1]), o = 0.4;
  const P = (u, d, h) => at(e, u, d, h), r0 = P(from, -w/2, y+rise), r1 = P(to, -w/2, y+rise);
  const a = P(from, o, y), b = P(to, o, y), g = P(from, -w-o, y), h = P(to, -w-o, y);
  m.quad(a, b, r1, r0, [e.n[0], 1, -e.n[1]], c); m.quad(g, h, r1, r0, [-e.n[0], 1, e.n[1]], c);
  m.tri(a, g, r0, [-e.u[0], 0, e.u[1]], c); m.tri(b, h, r1, [e.u[0], 0, -e.u[1]], c);
}

export function handrail(kit, p, q, a, b, posts = true) {   // round steel rail on posts every 1.5 m, from height a to b
  const l = Math.hypot(q[0]-p[0], q[1]-p[1]); if (l < 0.05) return; const u = [(q[0]-p[0])/l, (q[1]-p[1])/l];
  kit.put('rail', [.0212, STEEL], span([p[0], a + 1.17, -p[1]], [q[0], b + 1.17, -q[1]]), { near: 60, far: 420 });
  if (posts) for (let v = 0.05; v < l; v += 1.5) kit.put('post', [1.17, STEEL], spot(p[0] + u[0]*v, p[1] + u[1]*v, a + (b - a)*v/l, u), { far: 170 });
}
// Straight outdoor stair, 4 m wide: concrete treads and soffit, upright steel bars.
function stairs(kit, p, q, h, tint) {
  const len = Math.hypot(q[0]-p[0], q[1]-p[1]), u = [(q[0]-p[0])/len, (q[1]-p[1])/len], e = { a: p, u, n: [u[1], -u[0]], len }, C = kit.get('concrete'), n = Math.round(h/0.163), g = len/n, r = h/n, P = (v, d, y) => at(e, v, d, y), line = v => h*(1 - v/len);
  for (let i = 0; i < n; i++) kit.put('tread', [+g.toFixed(4), 1.85], place(e, i*g, 0, h - (i+1)*r + .1), { far: 900 });
  C.quad(P(0, -2, h - .5), P(len, -2, 0), P(len, 2, 0), P(0, 2, h - .5), [0,-1,0], tint);
  for (const k of [-1, 1]) { const a = k > 0 ? 1.85 : -2, b = a + 0.15, N = [e.n[0], 0, -e.n[1]];
    for (const [d, m] of [[a, -1], [b, 1]]) C.quad(P(0, d, h - .5), P(len, d, 0), P(len, d, .22), P(0, d, h + .22), N.map(v => v*m), tint);
    C.quad(P(0, a, h + .22), P(len, a, .22), P(len, b, .22), P(0, b, h + .22), [0,1,0], tint);
    for (let v = 0.1; v < len; v += 0.14) kit.put('bar', [.95, .008, STEEL], place(e, v, k*1.92, line(v) + .2), { far: 150 });
    const w = d => [p[0] + e.n[0]*d, p[1] + e.n[1]*d], z = d => [q[0] + e.n[0]*d, q[1] + e.n[1]*d]; handrail(kit, w(k*1.92), z(k*1.92), h, 0); }
}
function dashes(line, on, off, f) {   // calls f(a, b) for each dash along a polyline
  let next = 0, s = 0;
  for (let i = 0; i + 1 < line.length; i++) { const a = line[i], b = line[i+1], l = Math.hypot(b[0]-a[0], b[1]-a[1]);
    for (; next + on <= s + l; next += on + off) if (next >= s) f(lerp(a, b, (next - s)/l), lerp(a, b, (next + on - s)/l)); else break;
    if (next < s + l) next = s + l; s += l; }
}

// The canteen roof: two lawns that rise towards each other and end in a glazed cut.
function mound(kit, poly, h, other, eye) {
  const c = centroid(poly), o = centroid(other), l = Math.hypot(o[0]-c[0], o[1]-c[1]), f = [(o[0]-c[0])/l, (o[1]-c[1])/l], G = kit.get('grass'), a = col('#8aa65a'), b = col('#a4bd70');
  const dense = poly.flatMap((p, i) => [0, 1, 2].map(k => lerp(p, poly[(i+1) % poly.length], k/3))), along = p => (p[0]-c[0])*f[0] + (p[1]-c[1])*f[1], ext = Math.max(...dense.map(along));
  const edge = dense.map(p => h*0.92*THREE.MathUtils.smoothstep(along(p)/ext, 0.25, 0.85)), crest = [c[0] + f[0]*ext*0.35, c[1] + f[1]*ext*0.35], N = 10;
  const P = (i, k) => { const t = k/N, w = 0.5 - 0.5*Math.cos(Math.PI*t), p = lerp(dense[i], crest, t); return [p[0], 0.03 + edge[i]*(1 - w) + h*w, -p[1]]; };
  const glass = kit.get('glass'), sheet = kit.get('clear'), rim = kit.get('concrete'), pale = col('#d8d5cd'), clear = col('#a9c0c2'), n = dense.length;
  for (let i = 0; i < n; i++) { const j = (i+1) % n;
    for (let k = 0; k < N; k++) G.quad(P(i, k), P(j, k), P(j, k+1), P(i, k+1), [0,1,0], a.clone().lerp(b, k/N));
    const p = P(i, 0), q = P(j, 0), up = [dense[i][0]-c[0], 0, -(dense[i][1]-c[1])], low = (v, y) => [v[0], y, v[2]], g = v => Math.max(0, v[1] - 0.45);
    if (Math.max(edge[i], edge[j]) > 0.05) { glass.quad(low(p, 0), low(q, 0), low(q, g(q)), low(p, g(p)), up, col('#4d6169')); rim.quad(low(p, g(p)), low(q, g(q)), low(q, q[1] + 0.12), low(p, p[1] + 0.12), up, pale);
      for (const s of [1, -1]) sheet.quad(low(p, p[1] + 0.12), low(q, q[1] + 0.12), low(q, q[1] + 1.1), low(p, p[1] + 1.1), up.map(v => v*s), clear); } }
  if (eye) well(kit, [c[0] + eye[0], c[1] + eye[1]], 4.6, 2.7, 0.5, h*0.72);
}
function well(kit, [x, y], rx, ry, ang, z) {          // oval light well: pale rim, dark glass, clear balustrade
  const E = (k, r) => Array.from({ length: 28 }, (_, i) => { const t = i*Math.PI/14, a = rx*k*Math.cos(t), b = ry*k*Math.sin(t)*r; return [x + a*Math.cos(ang) - b*Math.sin(ang), y + a*Math.sin(ang) + b*Math.cos(ang)]; });
  const out = E(1.06, 1), inn = E(0.98, 1); kit.get('concrete').prism(out, [], Math.max(0, z - 1.6), z + 0.25, col('#e3e0d8')); kit.get('glass').cap(inn, [], z + 0.27, col('#3f4d52'));
  kit.get('clear').walls(out, z + 0.25, z + 1.25, col('#a9c0c2')); kit.get('clear').walls(out, z + 0.25, z + 1.25, col('#a9c0c2'), -1);
  const e = { a: inn[0], u: [Math.cos(ang), Math.sin(ang)], len: 1, n: [Math.sin(ang), -Math.cos(ang)] }; kit.get('concrete').box({ ...e, a: [x - rx*0.95*Math.cos(ang), y - rx*0.95*Math.sin(ang)] }, 0, rx*1.9, z + 0.27, z + 0.45, -0.16, 0.16, col('#e3e0d8'));
}

// One crown of leaf cards on overlapping clusters, shared by every mapped tree.
function foliage(n, rnd) {
  const m = new Mesher(), ball = r => { const a = rnd()*6.2832, z = rnd()*2 - 1, q = Math.sqrt(1 - z*z); return [q*Math.cos(a)*r, z*r, q*Math.sin(a)*r]; };
  const lumps = Array.from({ length: 13 }, (_, i) => { const b = ball(1.25); return [b[0], 4.1 + b[1]*1.25, b[2], 0.75 + rnd()*0.4]; }), N = [];
  for (let i = 0; i < n; i++) {
    const L = lumps[i % lumps.length], d = ball(1), r = L[3]*(0.82 + rnd()*0.25), c = [L[0] + d[0]*r, L[1] + d[1]*r, L[2] + d[2]*r], u = ball(0.15*Math.sqrt(1300/n) + 0.04), w = ball(1);
    const v = [u[1]*w[2]-u[2]*w[1], u[2]*w[0]-u[0]*w[2], u[0]*w[1]-u[1]*w[0]].map(k => k*0.6), g = 0.75 + rnd()*0.5, before = m.p.length;
    m.add([[c[0]-u[0], c[1]-u[1], c[2]-u[2]], [c[0]+v[0], c[1]+v[1], c[2]+v[2]], [c[0]+u[0], c[1]+u[1], c[2]+u[2]], [c[0]-v[0], c[1]-v[1], c[2]-v[2]]], [0, 1, 0], new THREE.Color(0.17*g, 0.27*g, 0.055*g));
    const o = [c[0], c[1] - 3.6, c[2]], l = Math.hypot(...o); for (let k = before; k < m.p.length; k++) m.n[k] = m.n[k]*0.35 + o[k % 3]/l*0.65;      // soft, crown-shaped shading
  }
  return m.mesh(null, '', true).geometry;
}

function tree(m, x, y, s, rnd, pine, inner = 1, bare = false) {
  const from = m.p.length, z = ground(x, y);
  const trunk = new THREE.Color('#6d5644'), leaf = new THREE.Color(pine ? '#4f6f4a' : ['#7f9a4d', '#90a857', '#6f8d49'][Math.floor(rnd()*3)]);
  const ring = (r, h, n = 6) => Array.from({ length: n }, (_, i) => [x + r*Math.cos(i*2*Math.PI/n), h, -y + r*Math.sin(i*2*Math.PI/n)]);
  const loft = (A, B, col) => A.forEach((p, i) => { const j = (i+1) % A.length, mid = [(p[0]+A[j][0])/2 - x, 0.2, (p[2]+A[j][2])/2 + y];
    m.quad(p, A[j], B[j], B[i], mid, col); });
  if (!bare) loft(ring(0.16*s, 0), ring(0.12*s, 2.2*s), trunk);
  const prof = pine ? [[0.2,1.6],[1.7,2],[1.1,4],[1.3,4.2],[0.6,6.2],[0.05,8]] : [[0.3,1.9],[1.7,2.6],[2.1,3.9],[1.6,5.2],[0.6,6]];
  for (let i = 0; i + 1 < prof.length; i++) loft(ring(prof[i][0]*s*inner, prof[i][1]*s, 7), ring(prof[i+1][0]*s*inner, prof[i+1][1]*s, 7), leaf.clone().multiplyScalar(0.86 + i*0.06));
  const t = prof.at(-1), R = ring(t[0]*s*inner, t[1]*s, 7); R.forEach((p, i) => m.tri(p, R[(i+1)%7], [x, t[1]*s+0.1, -y], [0,1,0], leaf));
  for (let k = from + 1; k < m.p.length; k += 3) m.p[k] += z;      // stand on the terrain
}

export function buildCampus(data, mats = makeMaterials(), opt = {}) {
  mats.mode = opt.mode; mats.shared = new Map(); const root = new THREE.Group(); root.name = 'Bildungscampus Heilbronn';
  const [X0, X1, Y0, Y1] = data.base, rnd = rng(74076);

  // ground, streets, tracks
  const gk = new Kit(), rk = new Kit(), slab = [[X0,Y0],[X1,Y0],[X1,Y1],[X0,Y1]];
  gk.get('concrete').walls(slab, -5, 0, col('#8c4a36')); gk.get('concrete').cap(slab, [], 0, col('#d6cdbf'));
  let step = 0; const lift = () => (step = (step + 1) % 13)*0.0008;      // overlapping pieces never share a plane
  for (const a of data.areas) { const [c, y0, mat] = GROUND[a.kind], y = y0 + lift(), g = gk.get(mat); g.prism(a.poly, [], 0, y, col(c)); }
  for (const r of data.roads) if (r.kind === 'road') {
    gk.get('asphalt').ribbon(r.line, r.w, 0.082 + lift(), col('#96928d'), 0, 0.09);
    if (r.w >= 8) dashes(r.line, 3, 6, (a, b) => gk.get('concrete', true).ribbon([a, b], 0.14, 0.098, col('#efece4')));      // lane marking, schematic
  }
  for (const r of data.roads) if (r.kind === 'path') gk.get('paving').ribbon(r.line, r.w, 0.105 + lift(), col('#ddd5c8'), 0, 0.11);
  gk.get('grass').cap([[-150,-78],[-60,-152],[-36,-177],[-9,-203],[14,-217],[14,-245],[-9,-252],[-60,-219],[-98,-186],[-134,-146],[-152,-118],[-150,-112]].reverse(), [], 0.055, col('#8fa65f'));      // verges and central strip
  gk.get('paving').ribbon([-24, -9, 3, 14, 26].map(t => toXY(21, t)), 6.9, 0.118, col('#cfc9be'), 0, 0.1);      // slabs of the footpath under the bridge
  for (const p of [[[-131.6,-86.4],[-97.2,-119.3],[-95.2,-113.1],[-89,-97.6],[-91.2,-99.2],[-126.8,-84.6]], [[-73.6,-121.3],[-77.5,-131],[-61,-147.5],[-24.5,-114.2],[-65.4,-96.6]], [[25.2,-10.2],[25.2,-24],[36,-24],[44,-10.2]].map(q => toXY(...q)), [[25.2,13.7],[44,13.7],[36,28],[25.2,28]].map(q => toXY(...q))]) gk.get('grass').cap(p.slice().reverse(), [], 0.07, col('#8fa65f'));      // grass banks beside the steps
  rk.get('gravel').ribbon([toXY(-44, 1.75), toXY(38, 1.75)], 18.5, 0.15, col('#a59a8c'), 0, 0.15);      // ballast on the bridge
  const near = p => Math.hypot(p[0], p[1] + 60) < 240;
  for (const r of data.rails) {
    if (r.kind === 'rail') { rk.get('gravel').ribbon(r.line, 3, 0.23 + lift(), col('#8d8175'), 0, 0.23);
      dashes(r.line, 0.26, 0.39, (a, b) => { if (near(a)) { const m = [(a[0]+b[0])/2, (a[1]+b[1])/2], l = Math.hypot(b[0]-a[0], b[1]-a[1]) || 1;      // concrete sleepers, 65 cm apart
        rk.put('sleeper', [], spot(...m, .205, [-(b[1]-a[1])/l, (b[0]-a[0])/l]), { near: 26, far: 260 }); } }); }
    for (const s of [-0.7525, 0.7525]) {                 // standard gauge: 1435 mm between the rail heads
      rk.get('steel').ribbon(r.line, 0.07, 0.45, col('#a8a39d'), s);
      const D = rk.get('steel', true), L = offset(r.line, s + 0.035), R = offset(r.line, s - 0.035), c = col('#6d4f3f');
      for (let i = 0; i + 1 < L.length; i++) if (near(L[i])) for (const [Q, k] of [[L, 1], [R, -1]])
        D.quad([Q[i][0], .3, -Q[i][1]], [Q[i+1][0], .3, -Q[i+1][1]], [Q[i+1][0], .45, -Q[i+1][1]], [Q[i][0], .45, -Q[i][1]], [(L[i][0]-R[i][0])*k, 0, -(L[i][1]-R[i][1])*k], c);
    }
  }
  { const [m1, m2] = [...data.mounds].sort((a, b) => b.h - a.h); mound(gk, m1.poly, m1.h, m2.poly, [-6, 0.5]); mound(gk, m2.poly, m2.h, m1.poly); well(gk, [-18.5, -31], 3.4, 1.7, -0.5, 0.05); }
  data.benches.forEach(q => { gk.get('concrete').prism(scaled(q, 0.92), [], 0.06, 0.4, col('#a9a59d')); const W = gk.get('wood'), t = offset([...q, q[0], q[1]], -.012).slice(1, q.length + 1), top = [t.at(-1), ...t.slice(0, -1)], c = col('#c08a5a');      // seat with a chamfered rim
    W.walls(q, 0.4, 0.468, c); W.cap(q, [], 0.4, c, -1); W.cap(top, [], 0.48, c); q.forEach((a, i) => { const j = (i+1) % q.length, b = q[j]; W.quad([a[0], .468, -a[1]], [b[0], .468, -b[1]], [top[j][0], .48, -top[j][1]], [top[i][0], .48, -top[i][1]], [0,1,0], c); }); });
  gk.parts.forEach(drape);      // lower street level and underpass
  root.add(gk.group(mats, 'Gelände'), rk.group(mats, 'Gleise'));

  // surrounding city, plain volumes
  const cx = new Mesher(), pale = col('#e4ddd1'), roofC = col('#d2c8ba');
  for (const b of data.context) {
    const low = Math.min(...b.poly.map(p => ground(...p))); cx.prism(b.poly, [], low, b.h + low, pale, roofC);
    if (b.roof && b.poly.length <= 8) { const s = scaled(b.poly, 0.4);
      edges(b.poly).length === b.poly.length && b.poly.forEach((p, i) => { const j = (i+1) % b.poly.length;
        cx.quad([p[0],b.h,-p[1]], [b.poly[j][0],b.h,-b.poly[j][1]], [s[j][0],b.h+b.roof,-s[j][1]], [s[i][0],b.h+b.roof,-s[i][1]], [0,1,0], roofC); });
      cx.cap(s, [], b.h + b.roof, roofC); }
  }
  const context = cx.mesh(mats.concrete, 'Umgebung'); root.add(context);

  // campus buildings
  const buildings = new Map();
  for (const b of data.buildings) {
    const m = new Kit(), st = STYLES[b.style], r = rng([...b.key].reduce((s, c) => s*31 + c.charCodeAt(0), 0)*991);
    let anchor = centroid(b.poly);
    if (b.key === 'M' || b.key === 'N') {
      // Three-storey base with an atrium, three more storeys on the southern part.
      // The raised part is a third of the length: at the southern end of M, at the northern end of N (architects' site plan).
      const p = b.poly, n = p.length, k = 0.33, dir = b.key === 'M' ? 1 : -1;
      const i = p.map((q, j) => dir*(q[1] + p[(j+1)%n][1])).reduce((best, y, j, all) => y < all[best] ? j : best, 0);
      const A = p[i], B = p[(i+1)%n], south = [A, B, lerp(B, p[(i+2)%n], k), lerp(A, p[(i+n-1)%n], k)];
      volume(m, b, b.poly, b.holes, 0, 3, st, r, false);
      volume(m, b, south, [], 3*b.h, b.levels - 3, st, r, true, st.head);
      const c = centroid(b.poly), s = centroid(south), far = [2*c[0]-s[0], 2*c[1]-s[1]];
      const sky = scaled(south, 0.42, s).map(q => [q[0]-s[0]+far[0], q[1]-s[1]+far[1]]);
      m.get('lit').cap(sky, [], 3*b.h + 1.1, col('#9fbcc0')); m.get('steel').walls(sky, 3*b.h, 3*b.h + 1.1, col('#c3c9ca'));
      const [q0, q1, q2, q3] = sky;                      // glazing bars of the atrium roof
      for (let k = 0; k <= 8; k++) { m.get('steel', true).ribbon([lerp(q0, q1, k/8), lerp(q3, q2, k/8)], 0.08, 3*b.h + 1.14, col('#c3c9ca')); m.get('steel', true).ribbon([lerp(q0, q3, k/8), lerp(q1, q2, k/8)], 0.08, 3*b.h + 1.14, col('#c3c9ca')); }
      anchor = s;
    } else if (b.style === 'gravity') { gravity(m, b.poly, b.h, r);
    } else if (b.parts) {
      b.parts.forEach(p => { volume(m, b, p, [], 0, b.levels - 1, st, r, false); volume(m, b, scaled(p, 0.86), [], (b.levels - 1)*b.h, 1, { ...st, shift: 0 }, r, false); balconies(m, p, b.h, b.levels); });
      anchor = lerp([0, 0], b.parts.map(p => centroid(p)).reduce((s, c) => [s[0]+c[0], s[1]+c[1]]), 1/b.parts.length);
    } else volume(m, b, b.poly, b.holes, 0, b.levels, st, r, !st.gable);
    if (st.gable) gable(m.get('brick'), b.poly, b.levels*b.h + 0.76, st.gable);
    const grp = m.group(mats, `${b.key} ${b.name}`); grp.children.forEach(k => { k.userData.key = b.key; });
    grp.userData = { key: b.key }; root.add(grp);
    const height = b.levels*b.h, radius = Math.max(...(b.parts || [b.poly]).flat().map(p => Math.hypot(p[0]-anchor[0], p[1]-anchor[1])));
    buildings.set(b.key, { ...b, height, radius, group: grp, anchor: new THREE.Vector3(anchor[0], height + (st.gable || 0) + 5, -anchor[1]) });
  }

  // footbridge over the railway, its stairs, and the glazed link between S and T
  const bk = new Kit(), br = { wall: bk.get('concrete'), glass: bk.get('glass') }, H = 6.2, deck = col('#d9d4ca'), rail = col('#9fb4b8');
  const strip = (line, w, yOf) => { const L = offset(line, w/2), R = offset(line, -w/2), P = (q, y) => [q[0], y, -q[1]];
    for (let i = 0; i + 1 < line.length; i++) { const a = yOf(i), b = yOf(i+1), t = 0.55;
      br.wall.quad(P(L[i],a), P(L[i+1],b), P(R[i+1],b), P(R[i],a), [0,1,0], deck);
      for (const S of [L, R]) { handrail(bk, S[i], S[i+1], a, b); const l = Math.hypot(S[i+1][0]-S[i][0], S[i+1][1]-S[i][1]); for (let v = .8; v < l; v += 1.5) bk.put('clamp', [], spot(...lerp(S[i], S[i+1], v/l), a + .02, [(S[i+1][0]-S[i][0])/l, (S[i+1][1]-S[i][1])/l]), { far: 60 }); }
      br.wall.quad(P(L[i],a-t), P(L[i+1],b-t), P(R[i+1],b-t), P(R[i],a-t), [0,-1,0], deck);
      for (const [S, k] of [[L, 1], [R, -1]]) { const n = [(L[i][0]-R[i][0])*k, 0, -(L[i][1]-R[i][1])*k];
        br.wall.quad(P(S[i],a-t), P(S[i+1],b-t), P(S[i+1],b), P(S[i],a), n, deck);
        for (const s of [1, -1]) bk.get('clear').quad(P(S[i],a), P(S[i+1],b), P(S[i+1],b+1.15), P(S[i],a+1.15), n.map(v => v*s), rail); } } };
  const main = data.bridges.filter(b => b.kind === 'footway').sort((a, b) => b.line.length - a.line.length)[0].line;
  for (const b of data.bridges) {
    if (b.kind === 'footway') { strip(b.line, b.line === main ? 4.5 : 3, () => H); continue; }
    const dist = p => Math.min(...main.map(q => Math.hypot(p[0]-q[0], p[1]-q[1])));
    let [s, e] = [b.line[0], b.line.at(-1)]; if (dist(s) > dist(e)) [s, e] = [e, s];
    stairs(bk, s, e, H, deck);
  }
  for (const i of [1, 5, 9, 12]) { const p = main[Math.min(i, main.length-1)];
    br.wall.prism([[-.4,-.4],[.4,-.4],[.4,.4],[-.4,.4]].map(q => [p[0]+q[0], p[1]+q[1]]), [], 0, H - 0.55, col('#bdb7ac')); }
  const link = [[77,109],[59,116],[58,113],[76,106]];
  br.glass.prism(link, [], 6, 9, col('#86a9b0'), col('#c9c4ba')); br.wall.prism(link, [], 5.7, 6, deck);
  root.add(bk.group(mats, 'Campusbrücke'));

  const fk = new Kit(), M = data.buildings.find(b => b.key === 'M'), L = data.buildings.find(b => b.key === 'L');
  const pickEdge = (b, f) => edges(b.poly).filter(e => e.len > 15).sort((p, q) => f(q.n) - f(p.n))[0];
  furniture(fk, pickEdge(M, n => -n[1]), pickEdge(L, n => n[0])); root.add(fk.group(mats, 'Ausstattung'));
  const ek = new Kit(); surroundings(ek, data); root.add(ek.group(mats, 'Umfeld'));

  // mapped trees, plus loose planting inside mapped scrub areas
  const t = new Mesher(), scrub = [], tk = new Kit(), flat = data.areas.filter(a => a.kind === 'campus'), green = data.areas.filter(a => a.kind === 'grass').map(a => a.poly).concat(data.mounds.map(m => m.poly));
  const trunk = (p, s) => { const z = ground(...p); tk.put('trunk', [], spot(...p, z, [Math.cos(p[0]), Math.sin(p[0])], s), { near: 60, far: 700 });
    if (flat.some(a => inPoly(...p, a.poly)) && !green.some(g => inPoly(...p, g))) tk.put('grate', [], spot(...p, z + .048, [Math.cos(PAVING_ANGLE), Math.sin(PAVING_ANGLE)]), { far: 110 }); };
  const white = col('#ffffff'), crowns = data.trees.filter(p => !PINES.some(q => Math.hypot(p[0]-q[0], p[1]-q[1]) < 3)).map(p => { const s = 1.05 + rnd()*0.5; tree(t, p[0], p[1], s, rnd, false, opt.core || 0.5, true); trunk(p, s); return [p, s, rnd()*6.28, ground(...p)]; });
  for (const [a, b] of [[15.5, -14.5], [15.5, 18.5], [0, -14], [0, 18], [-13, 17.5]]) { const p = toXY(a, b), k = 0.62 + rnd()*0.12; tree(t, ...p, k, rnd, false, opt.core || 0.5, true); trunk(p, k); crowns.push([p, k*0.95, rnd()*6.28, ground(...p)]); }      // evergreens at both ends of the piers
  for (const [x, y, h] of PINES) {                         // Scots pines: bare trunk, flat crowns at the top
    tk.put('pine', [], spot(x, y, 0).scale(new THREE.Vector3(1, h, 1)), { far: 1500 });
    for (let k = 0; k < 7; k++) { const a = rnd()*6.28, r = k ? 0.6 + rnd()*1.5 : 0, s = 0.42 + rnd()*0.22; crowns.push([[x + r*Math.cos(a), y + r*Math.sin(a)], [s, s*0.55, s], a, h*(0.68 + 0.05*k) - 4.1*s*0.55]);
      if (!opt.core) t.tube(x + r*Math.cos(a), y + r*Math.sin(a), s*1.7, s*0.7, h*(0.68 + 0.05*k) - 0.35, h*(0.68 + 0.05*k) + 0.35, col('#3f5638'), 7); }
  }
  const leaves = new THREE.InstancedMesh(foliage(opt.leaves || 1100, rng(5)), mats.leaves, crowns.length), q4 = new THREE.Matrix4(), rot = new THREE.Quaternion();      // leaf cards close to the camera
  crowns.forEach(([p, s, a, z], i) => { const S = Array.isArray(s) ? s : [s, s, s]; leaves.setColorAt(i, Array.isArray(s) ? col('#7f9a86') : white);
    leaves.setMatrixAt(i, q4.compose(new THREE.Vector3(p[0], z || 0, -p[1]), rot.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a), new THREE.Vector3(...S))); });
  root.add(tk.group(mats, 'Stämme'));
  leaves.name = 'Laub'; leaves.receiveShadow = true; leaves.userData.detail = true; root.add(leaves);
  for (const a of data.areas) if (a.kind === 'scrub') {
    const xs = a.poly.map(q => q[0]), ys = a.poly.map(q => q[1]), w = Math.max(...xs)-Math.min(...xs), h = Math.max(...ys)-Math.min(...ys);
    for (let i = 0; i < Math.min(500, w*h/45); i++) { const x = Math.min(...xs)+rnd()*w, y = Math.min(...ys)+rnd()*h; if (inPoly(x, y, a.poly)) { const s = 0.45 + rnd()*0.4; tree(t, x, y, s, rnd, false, opt.core || 1); scrub.push([x, y, s, ground(x, y)]); } }
  }
  root.add(t.mesh(mats.plants, 'Bäume plants'));
  delete mats.mode; delete mats.shared; return { root, buildings, context, mats, scrub, base: data.base };
}
