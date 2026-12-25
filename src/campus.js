// Builds the campus as three.js geometry from data/campus.json.
// Used by the viewer (browser) and by tools/export_glb.mjs (Node).
// Data is x = east, y = north; the scene is X = east, Y = up, Z = south.
import * as THREE from 'three';
import { COURT, drape, ground, toXY } from './terrain.js';
import { FACADES, HEADS } from './facades.js';
import { mensa, plan } from './mensa.js';
import { diningHall, factoryShell, openSpace } from './interior.js';
import { doorLeaves, walkPlan } from './nav.js';
import { surroundings } from './surroundings.js';
import { shopYard } from './shops.js';
import { weipertYard } from './weipert.js';
import { CEDARS, GREEN, cedarBase, green as campusGreen } from './ost.js';
import { JETS, basin } from './fountain.js';
import { bridge, resample, street } from './street.js';
import { HOUSES, courtRoof, gateOf, planFrame } from './rooms.js';
import { pits } from './labs.js';
import { photographed } from './details.js';
import { Library, block, local, place, smooth, span, spot } from './parts.js';

// Long horizontal windows. Each rule returns the openings of one storey as [from, to] fractions of the facade.
const ribbon = {
  plain: (f, n, k) => f ? [[[.05, .95], [.05, .82], [.16, .95]][(f + k) % 3]] : [[.08, .4], [.5, .92]],
  hall: (f, n) => f === n-1 ? [[.03, .97]] : f ? [[.08, .3], [.55, .92]] : [[.06, .44], [.58, .94]],
};
// Colours, materials and window layouts follow photographs of the buildings; sizes in metres.
const STYLES = {        // mat = PBR material, wall = its tint
  ost:      { mat: 'brick', wall: '#7c7a86', band: 1.55, open: ribbon.plain },
  aula:     { mat: 'brick', wall: '#706e79', band: 1.5, open: ribbon.hall },
  aim:      { mat: 'brick', wall: '#6a6972' },
  tower10:  { mat: 'brick', wall: '#dbd9d3' },
  greige:   { mat: 'brick', wall: '#d3d0ca' },
  grey:     { mat: 'brick', wall: '#bfbbb5' },
  beige:    { mat: 'brick', wall: '#bdb7ab', bay: 5.4, pier: 1.5, band: 0.95, shift: 0.3, mull: 4 },
  stone:    { mat: 'brick', wall: '#a3a099', bay: 5.4, pier: 1.5, band: 0.95, shift: 0.3, mull: 4 },
  red:      { mat: 'brick', wall: '#7a675f' },
  glass:    { mat: 'steel', wall: '#dfe9ea', bay: 1.5, pier: 0.07, band: 0.28, glass: '#86a3a8' },
  gravity:  { glass: '#4a5a5e' },
  hall:     { mat: 'oldbrick', wall: '#9b5d47', bay: 4.6, pier: 1.3, band: 1.5, gable: 4.2 },
  retail:   { mat: 'concrete', plain: true, wall: '#d3ccc0', bay: 5.5, pier: 1.3, band: 2.1 },
  tower:    { mat: 'concrete', wall: '#dddad3', bay: 3.2, pier: 0.4, band: 1.1 },
  box:      { mat: 'steel', wall: '#c9cccd' },      // drawn by shops.js
  housing:  { mat: 'concrete', wall: '#eeebe4', bay: 3.6, pier: 1.5, band: 1.0, plain: true },
  parking:  { mat: 'concrete', pierMat: 'steel', wall: '#b9b8b3', bay: 5, pier: 0.12, band: 0.5, glass: '#26282a', unlit: true, slats: 5 },
};
const GROUND = {       // tint, height, material
  ballast: ['#a59a8c', 0.02, 'gravel'], dirt: ['#bfa27c', 0.02, 'gravel'], campus: ['#a5a4a1', 0.035, 'paving'], asphalt: ['#7c7c7d', 0.05, 'asphalt'],
  grass: ['#6d8046', 0.065, 'grass'], scrub: ['#69794a', 0.065, 'grass'], pitch: ['#b5744f', 0.08, 'asphalt'], platform: ['#b9b4ab', 0.5, 'paving'],
  water: ['#5fa3b5', 0.3, 'water'], river: ['#6f9fae', 0.05, 'water'],
};
export const PBR = ['brick', 'oldbrick', 'concrete', 'paving', 'asphalt', 'gravel', 'grass', 'wood', 'fabric', 'steel', 'stone', 'flag', 'bark', 'pinebark'];
// shadows that had been read as crowns, and trees which photographs of 2026 do not show
const GONE = [[39.2, -168], [38.3, -162.2], [75.6, -153.4], [-43.5, -52], [-75.2, -62.1], [-61.9, -36.8]];
const PINES = [[41, 82, 14], [45.5, 86, 15.5], [43.5, 78, 13], [-52.7, -52.15, 15.5], [-59.8, -49.6, 16],      // the video of June 2026 shows two in front of the canteen
 
  [-75.6, -97.5, 13.5], [-71.5, -92, 15], [-84.8, -95.5, 12]];      // by the library, west of the canteen, above the steps
const PAVING_ANGLE = -0.39 + Math.PI/2;    // the slabs follow the campus grid, not north
const FRAME = '#3d4043', STEEL = '#8b8f92';

function rng(seed) {            // small seeded generator, so every build is identical
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const neg = v => [-v[0], -v[1], -v[2]];

// Doorways: every face of a facade is cut along the door openings, so that one can really walk through. A cut is a frame plus width and height.
const halfPlane = (p, k, v, g) => { const out = []; p.forEach((a, i) => { const b = p[(i+1)%p.length], x = (a[k] - v)*g, y = (b[k] - v)*g; if (x >= 0) out.push(a); if ((x > 0 && y < 0) || (x < 0 && y > 0)) { const t = x/(x - y); out.push(a.map((q, j) => q + (b[j] - q)*t)); } }); return out; };
function carve(pts, cuts) {
  for (const c of cuts) { const q = pts.map(([x, y, z]) => { const a = x - c.m[0], b = -z - c.m[1]; return [x, y, z, a*c.u[0] + b*c.u[1], a*c.n[0] + b*c.n[1]]; }), w = c.w/2, lo = (k) => Math.min(...q.map(v => v[k])), hi = k => Math.max(...q.map(v => v[k]));
    if (lo(4) > .7 || hi(4) < -.7 || lo(3) > w - .001 || hi(3) < -w + .001 || lo(1) > c.z + c.h - .001 || hi(1) < c.z + .001) continue;
    const mid = halfPlane(halfPlane(q, 3, -w, 1), 3, w, -1); return [halfPlane(q, 3, -w, -1), halfPlane(q, 3, w, 1), halfPlane(mid, 1, c.z + c.h, 1), halfPlane(mid, 1, c.z, -1)].filter(v => v.length > 2).map(v => v.map(r => r.slice(0, 3))); }
  return null;
}
class Mesher {                  // collects coloured faces into one indexed geometry; UVs are in metres
  constructor(rot = 0, cuts = null) { this.cuts = cuts; this.p = []; this.n = []; this.c = []; this.t = []; this.i = []; this.cos = Math.cos(rot); this.sin = Math.sin(rot); }
  add(pts, up, col) {           // convex face; `up` = the side it should be seen from; col = one colour or one per corner
    if (this.cuts) { const rest = carve(pts, this.cuts); if (rest) { const c = this.cuts; this.cuts = null; for (const q of rest) this.add(q, up, col); this.cuts = c; return; } }
    let n = null;
    for (let k = 2; k < pts.length && !n; k++) {
      const a = pts[0], b = pts[k-1], c = pts[k], u0 = b[0]-a[0], u1 = b[1]-a[1], u2 = b[2]-a[2], v0 = c[0]-a[0], v1 = c[1]-a[1], v2 = c[2]-a[2];
      const x = u1*v2-u2*v1, y = u2*v0-u0*v2, z = u0*v1-u1*v0, len = Math.hypot(x, y, z);
      if (len > 1e-7) n = [x/len, y/len, z/len];
    }
    if (!n) return;
    const flip = n[0]*up[0]+n[1]*up[1]+n[2]*up[2] < 0; if (flip) n = neg(n);
    const base = this.p.length/3, h = Math.hypot(n[0], n[2]) || 1, tx = n[2]/h, tz = -n[0]/h, flat = Math.abs(n[1]) > 0.75, many = Array.isArray(col); let g = 0;
    for (const q of pts) {
      this.p.push(q[0], q[1], q[2]); this.n.push(n[0], n[1], n[2]); { const q = many ? col[g] : col; g++; this.c.push(q.r, q.g, q.b); }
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
    for (let i = 0; i < n8.length; i++) { n8[i] = Math.round(this.n[i]*127); c8[i] = Math.round(Math.min(1, this.c[i])*255); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(n8, 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(c8, 3, true));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2));
    g.setIndex(this.p.length/3 > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    const m = new THREE.Mesh(g, mat); m.name = name; m.castShadow = !detail; m.receiveShadow = true; m.userData.detail = !!detail; return m;
  }
}
const SOLID = { trunk: .2, pinetree: .28, lamp: .12, streetlamp: .12, mast: .09, spotmast: .16, fingerpost: .1, signal: .12, catenary: .2, bollard: .1, parasol: .06, table: .42, woodtable: .62, picnic: .8, planter: .7, car: .95, hedge: .5 };      // things one walks around
const SHADE = { longtable: [4.4, 2.5], roundtable: [2.4, 2.4], sofa: [3, 1.7], seat: [1.7, 1.4], cube: [1.1, 1.1], desk: [2.4, 1.6], pouf: [1.5, 1.1], sidetable: [1.2, 1.2], hightable: [2.3, 2.1], shelf: [2, .95], board: [2, 1], screen: [1.5, 1.2], pot: [1.2, 1.2], lattice: [1.3, 1.2], counter: [1, 1] };      // soft contact shadows, only in the viewer
let solids = [], lamps = [], REAL = false;
class Kit {                     // one Mesher per material; `detail` parts are only drawn close to the camera
  constructor({ rot = 0, cuts = null, quiet = false } = {}) { this.parts = new Map(); this.lib = new Library(Mesher); this.rot = rot; this.cuts = cuts; this.quiet = quiet; this.real = REAL; this.open = []; }
  light(o) { lamps.push(o); }
  put(...a) { if (['lamp', 'streetlamp', 'spotmast'].includes(a[0])) { const p = new THREE.Vector3(...({ lamp: [0, 4.35, 0], streetlamp: [1.5, 7.95, 0], spotmast: [0, 8.7, 0] }[a[0]])).applyMatrix4(a[2]); lamps.push({ x: p.x, y: -p.z, z: p.y, ground: a[2].elements[13], halo: true, ...(a[0] === 'lamp' ? { colour: '#ffe3ba', power: 110, r: 9 } : a[0] === 'spotmast' ? { colour: '#ffeccf', power: 190, r: 19, beam: [0, 0, -1, .02] } : { colour: '#ffd6a0', power: 210, r: 14, beam: [0, 0, -1, .02] }) }); }
    if (this.cuts && blocked(a, this.cuts)) return; const r = !this.quiet && SOLID[a[0]]; if (r && !a[0].endsWith('Lo')) { const e = a[2].elements, k = Math.hypot(e[0], e[1], e[2]); if (a[0] === 'car') for (const s of [-1.35, 0, 1.35]) solids.push([e[12] + e[0]*s, -(e[14] + e[2]*s), r, e[13] - .5, e[13] + 1.6]); else solids.push([e[12], -e[14], r*Math.min(k, 1.6), e[13] - 1, e[13] + 2.2]); } const f = SHADE[a[0]]; if (f) { const m = a[2].clone(); m.elements[13] += a[0] === 'lattice' ? .012 : .008; this.lib.put('shade', f, m, { far: 70 }); } this.lib.put(...a); }        // a copy of a shared shape from parts.js
  get(mat, detail = false) {
    if (mat === 'shade' && REAL) return null; const k = mat + (detail ? '+' : ''); if (!this.parts.has(k)) this.parts.set(k, new Mesher(mat === 'paving' ? PAVING_ANGLE : this.rot, this.cuts)); return this.parts.get(k);
  }
  group(mats, name) {
    const g = new THREE.Group(); g.name = name;
    for (const [k, m] of this.parts) if (m.i.length) { const mat = k.replace('+', ''); const o = m.mesh(mats[mat], `${name} ${k}`, k.endsWith('+')); if (/^(clear|pane|frost|shade|glow|led)$/.test(mat)) o.castShadow = false; if (mat === 'slats') { const n = o.geometry.attributes.normal, c = Math.round(127*m.cos), q = Math.round(127*m.sin); for (let i = 0; i < n.count && !REAL; i++) { n.array[3*i] = c; n.array[3*i+1] = 0; n.array[3*i+2] = q; } } g.add(o); }      // the normal of a slatted ceiling carries the direction of the slats, see makeMaterials
    this.lib.build(mats, g, mats.mode || 'batched'); return g;
  }
}
const blocked = ([name, args, M], cuts) => { if (!/^(window|blind|sill)/.test(name)) return false; const e = M.elements, w = name === 'sill' ? 1 : args[0], h = name === 'window' ? args[1] : .1, x = e[12] + e[0]*w/2, y = -(e[14] + e[2]*w/2), W = w*Math.hypot(e[0], e[2]);
  return cuts.some(c => { const a = x - c.m[0], b = y - c.m[1], t = a*c.u[0] + b*c.u[1], d = a*c.n[0] + b*c.n[1]; return Math.abs(d) < 1 && Math.abs(t) < (W + c.w)/2 - .06 && (name === 'blind' ? e[13] - .5 : e[13]) < c.z + c.h - .06 && e[13] + h > c.z + .06; }); };
export const at = (e, u, d, y) => [e.a[0] + e.u[0]*u + e.n[0]*d, y, -(e.a[1] + e.u[1]*u + e.n[1]*d)];
export function edges(poly) {
  return poly.map((a, i) => { const b = poly[(i+1) % poly.length], len = Math.hypot(b[0]-a[0], b[1]-a[1]);
    const u = [(b[0]-a[0])/len, (b[1]-a[1])/len]; return { a, b, len, u, n: [u[1], -u[0]] }; }).filter(e => e.len > 0.005);
}
export function offset(line, d) {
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
export const inPoly = (x, y, p) => { let r = false; for (let i = 0, j = p.length-1; i < p.length; j = i++)
  if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0]-p[i][0])*(y-p[i][1])/(p[j][1]-p[i][1])+p[i][0]) r = !r; return r; };

// What one sees behind a pane: mostly a dark room, sometimes a drawn curtain or a pulled-down blind.
function behind(kit, r, Q, up, tint) {
  const v = r(); if (v > .34) return; const c = new THREE.Color(v < .1 ? '#b9b5ab' : v < .2 ? '#8f938f' : '#a39c8f'), G = kit.get('glass'), put = (a, b, lo, hi, k) => G.quad(Q(a, lo), Q(b, lo), Q(b, hi), Q(a, hi), up, c.clone().multiplyScalar(k));
  if (v < .2) { const w = .25 + r()*.7, right = r() < .5, n = Math.max(3, Math.round(w*9)); for (let i = 0; i < n; i++) { const a = w*i/n, b = w*(i+1)/n; put(right ? 1-b : a, right ? 1-a : b, 0, 1, i % 2 ? .82 : 1); } } else put(0, 1, 1 - (.25 + .7*r()), 1, 1);
}
// Surfaces drawn by a few lines of shader in metres; without WebGL (GLB export) they are plain tinted materials.
function ribbed(m, code, slats) {
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRib; varying vec2 vAxis; varying vec3 vWorld;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRib = uv; vWorld = (modelMatrix*vec4(position, 1.)).xyz;');
    if (slats) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vAxis = normal.xz; vec3 objectNormal = vec3(0., -1., 0.);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRib; varying vec2 vAxis; varying vec3 vWorld;').replace('#include <color_fragment>', `#include <color_fragment>\n{ ${code} }`);
  }; m.customProgramCacheKey = () => m.name; return m;
}
export function makeMaterials() {
  const std = (name, o) => Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, ...o }), { name });
  const m = Object.fromEntries(PBR.map(k => [k, std(k, k === 'steel' ? { metalness: 1, roughness: 0.38 } : k === 'fabric' || k === 'flag' ? { side: THREE.DoubleSide, roughness: 1 } : {})]));
  // leaves let light through: a part of the daylight reaches the eye from behind
  const all = { ...m, paint: std('paint', { roughness: 0.5 }), glow: Object.assign(new THREE.MeshBasicMaterial({ vertexColors: true }), { name: 'glow' }), led: Object.assign(new THREE.MeshBasicMaterial({ vertexColors: true }), { name: 'led' }), plaster: std('plaster', { roughness: .85, emissive: new THREE.Color('#fff0d6'), emissiveIntensity: .2 }), shade: Object.assign(new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.MultiplyBlending, side: THREE.DoubleSide, premultipliedAlpha: true, transparent: true, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), { name: 'shade' }), clear: std('clear', { roughness: 0.05, transparent: true, opacity: 0.28, depthWrite: false }), pane: std('pane', { roughness: 0.04, transparent: true, opacity: 0.2, depthWrite: false }), leaves: std('leaves', { side: THREE.DoubleSide, roughness: 0.75 }), frost: std('frost', { roughness: 0.22, transparent: true, opacity: 0.5, depthWrite: false }), polished: std('polished', { roughness: 0.22 }), plants: std('plants', {}), water: std('water', { roughness: 0.08, metalness: 0.1 }),
    slats: ribbed(std('slats', { roughness: .8 }), `vec3 V0 = normalize(cameraPosition - vWorld); vec2 ax = normalize(vAxis); float x = vRib.x/.1, w = fwidth(x), f = fract(x), W = .4, L = dot(V0.xz, ax)/max(abs(V0.y), .04), D = (L < 0. ? 1. - f : f - W)*.1/max(abs(L), .001), hit = 1. - smoothstep(.07, .09, D), gap = mix(.05, mix(.62, .2, clamp(D/.09, 0., 1.)), hit), e = abs(f - W*.5); e = min(e, 1. - e);
      float k = mix(gap, 1., clamp(.5 + (W*.5 - e)/max(w, .001), 0., 1.)), mean = W + (1. - W)*mix(.05, .36, min(1., abs(L)*1.5)); diffuseColor.rgb *= mix(k, mean, smoothstep(.3, .9, w))*(.94 + .12*fract(sin(floor(x)*78.2)*437.5));`, true),      // timber slats, 10 cm apart: depth and shade are worked out per pixel, so they neither flicker nor cost triangles
    ribs: ribbed(std('ribs', { roughness: .62 }), `float x = vRib.x/.034, w = fwidth(x), g = .5 + .5*cos(6.2832*x), b = floor(vRib.x/.62), fade = smoothstep(.1, .3, w); diffuseColor.rgb *= mix(mix(.58, 1.06, smoothstep(.12, .5, g)), .92, fade)*(.94 + .12*fract(sin(b*41.7 + floor(vRib.y/2.4)*7.)*137.3)); float j = abs(fract(vRib.x/.62) - .5); diffuseColor.rgb *= mix(1., .72, smoothstep(.494, .497, j)*(1. - smoothstep(.02, .2, w*.034)));`),      // grooved wood panels
    terrazzo: ribbed(std('terrazzo', { roughness: .34 }), `vec2 c = vRib/.013; float w = max(fwidth(c.x), fwidth(c.y)), h = fract(sin(dot(floor(c + .35*sin(c.yx*1.7)), vec2(41.3, 289.1)))*43758.5); diffuseColor.rgb *= 1. + (h - .5)*.5*(1. - smoothstep(.3, 1.2, w)); vec2 q = abs(fract(vRib/6.) - .5); diffuseColor.rgb *= 1. - .25*step(.4992, max(q.x, q.y))*(1. - smoothstep(.01, .05, w*.013));`),
    parquet: ribbed(std('parquet', { roughness: .5 }), `float r = floor(vRib.y/.16), o = fract(sin(r*12.9)*43.7)*.022, x = (vRib.x + o)/.022, w = fwidth(x), c = floor(x), h = fract(sin(c*91.7 + r*47.3)*437.5); diffuseColor.rgb *= mix(.80 + .36*h, .98, smoothstep(.3, 1.3, w)); float j = min(abs(fract(x) - .5), 1.); diffuseColor.rgb *= 1. - .22*smoothstep(.44, .5, j)*(1. - smoothstep(.1, .5, w)); diffuseColor.rgb *= .96 + .08*fract(sin(r*3.1 + floor(vRib.x/1.3)*5.3)*91.7);`),
    // stainless steel sheets pressed into ripples: every point mirrors another piece of paving, hedge, facade or sky
    ripple: ribbed(std('ripple', { roughness: .2 }), `vec2 p = vRib*vec2(8., 15.), g = vec2(0.); float a = 1.; for (int i = 0; i < 4; i++) { vec2 q = p + 1.9*vec2(sin(p.y*.47 + float(i)*2.1), cos(p.x*.53 + float(i)*1.3)); g += a*vec2(cos(q.x + 1.6*sin(q.y*.7)), 1.3*cos(q.y + 1.3*sin(q.x*.8))); p = mat2(.8, .6, -.6, .8)*p*1.7; a *= .6; }
      vec3 Nw = normalize(cross(dFdx(vWorld), dFdy(vWorld))), Vw = normalize(vWorld - cameraPosition), Tw = normalize(cross(vec3(0., 1., 0.), Nw)); float far = smoothstep(10., 70., distance(vWorld, cameraPosition)); vec3 n = normalize(Nw + (Tw*g.x + vec3(0., 1., 0.)*g.y)*.17*(1. - .5*far)), r = reflect(Vw, n); float h = r.y + .06*sin(r.x*7. + r.z*5.) + .05*sin(r.x*19. - r.z*11.);
      float facade = .5 + .5*sin(r.x*3.1 + r.z*2.3 + 1.), leaf = smoothstep(.35, .75, .5 + .5*sin(r.x*4.3 - r.z*3.7)); vec3 c = mix(vec3(.50, .49, .47), vec3(.30, .295, .285), smoothstep(-.9, -.25, h)); c = mix(c, vec3(.10, .105, .10), smoothstep(-.3, -.02, h)); c = mix(c, mix(mix(vec3(.30, .285, .26), vec3(.16, .17, .18), facade), vec3(.21, .26, .11), leaf), smoothstep(-.04, .10, h)); c = mix(c, vec3(.46, .46, .44), smoothstep(.12, .34, h)); c = mix(c, vec3(.86, .91, .97), smoothstep(.26, .62, h)); diffuseColor.rgb *= c*1.3*(.9 + .2*smoothstep(.4, 1., dot(n, Nw)));`),
    tiles: ribbed(std('tiles', { roughness: .75 }), `float y = vRib.y/.34, r = floor(y), x = vRib.x/.3 + .5*mod(r, 2.), w = max(fwidth(x), fwidth(y)), fy = fract(y), fx = abs(fract(x) - .5), h = fract(sin(dot(vec2(r, floor(x)), vec2(41.3, 289.1)))*43758.5); diffuseColor.rgb *= mix((.86 + .24*h)*(1. - .5*smoothstep(.12, 0., fy))*(1. - .4*smoothstep(.45, .5, fx)), .88, smoothstep(.25, .8, w));`),
    quarry: ribbed(std('quarry', { roughness: .45 }), `vec2 c = vRib/.3; float w = max(fwidth(c.x), fwidth(c.y)), h = fract(sin(dot(floor(c), vec2(41.3, 289.1)))*43758.5); vec2 q = abs(fract(c) - .5); diffuseColor.rgb *= mix((.9 + .2*h)*(1. - .42*smoothstep(.47, .485, max(q.x, q.y))), .97, smoothstep(.12, .5, w));`),
    glass: std('glass', { roughness: 0.06, metalness: 0.25 }),
    lit: std('lit', { roughness: 0.14, metalness: 0.25, emissive: new THREE.Color('#ffc774'), emissiveIntensity: 0 }) };
  const back = { value: 1 }; for (const [k, a] of [['leaves', .42], ['plants', .16]]) { const f = all[k]; f.userData.back = back; f.onBeforeCompile = s => { s.uniforms.uBack = back; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uBack;').replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb*vec3(1.08, 1.12, .72)*uBack*${a.toFixed(2)};\n#include <opaque_fragment>`); }; f.customProgramCacheKey = () => k + 'back'; } return all;
}

// One volume with a real relief facade: glass panes set 28 cm back between bands and piers,
// each with a metal frame, mullion and sill; metal coping on the parapet; plant on the roof.
function volume(kit, b, poly, holes, y0, levels, st, rnd, roofPlant = true, open = st.open) {
  const wall = new THREE.Color(st.wall), core = new THREE.Color('#33353a'), roof = new THREE.Color('#aba69d'), D = 0.32, frameCol = new THREE.Color(st.glass && !st.unlit ? '#c3c9ca' : FRAME);
  const hollow = st.hollow, skin = new THREE.Color('#dedbd4'); const top = y0 + levels*b.h, glass = new THREE.Color(st.glass || '#2f3a3f'), tmp = new THREE.Color(), W = kit.get(st.mat), P = kit.get(st.pierMat || st.mat), F = kit.get('steel', true);
  const own = HOUSES[b.key]?.own || [], under = HOUSES[b.key]?.low || []; if (!hollow) { if (own.length || under.length) poly.forEach((a, i) => { const q = poly[(i+1)%poly.length], l = Math.hypot(q[0]-a[0], q[1]-a[1]); const up = under.includes(i) ? 4.4 : top; if (!own.includes(i)) W.quad([a[0], y0, -a[1]], [q[0], y0, -q[1]], [q[0], up, -q[1]], [a[0], up, -a[1]], [(q[1]-a[1])/l, 0, (q[0]-a[0])/l], core); }); else W.walls(poly, y0, top, core); holes.forEach(h => W.walls(h, y0, top, core, -1)); kit.get('gravel').cap(poly, [...holes, ...HOUSES[b.key]?.sky?.(b) || []], top, roof); }
  const rb = rng(Math.round(poly[0][0]*97 + poly[0][1]*31 + y0)), fc = '#' + frameCol.getHexString(), mm = v => +v.toFixed(3);
  const win = (e, sgn, u, w, lo, h, slim) => kit.put('window', [mm(w), mm(h), fc, slim], place(e, u, 0, lo, { sgn, w }), { near: 38 });
  const shade = (e, sgn, u, w, hi, h, drop) => kit.put('blind', [mm(w), Math.round((h - .2)/.075*drop)], place(e, u, 0, hi, { sgn, w }), { near: 32 });
  const face = (e, sgn, k0 = 0) => {
    const n = Math.max(1, Math.round(e.len / (st.bay || 4))), w = e.len / n, d = v => v*sgn;
    const door = hollow && k0 === hollow.edge ? hollow.door : null;
    const bx = (M, u0, u1, a, z, o0, o1, col, skip = '') => { if (door && !y0 && a < .01 && u1 - u0 > door[1]) { bx(M, u0, door[0], a, z, o0, o1, col, skip); bx(M, door[1], u1, a, z, o0, o1, col, skip); return; } if (hollow && (M === W || M === P) && o0 <= 0) { const N = [-e.n[0], 0, e.n[1]], p = Math.max(0, u0), q = Math.min(e.len, u1); { const g = Math.min(-.01, o0 - .01), T = a > 8.9 ? 9.9 : z; W.quad(at(e, p, g, a), at(e, q, g, a), at(e, q, g, T), at(e, p, g, T), N, skin); } if (u0 > 0) W.quad(at(e, u0 - .004, -.01, a), at(e, u0 - .004, D - .05, a), at(e, u0 - .004, D - .05, z), at(e, u0 - .004, -.01, z), [-e.u[0], 0, e.u[1]], skin); if (u1 < e.len) W.quad(at(e, u1 + .004, -.01, a), at(e, u1 + .004, D - .05, a), at(e, u1 + .004, D - .05, z), at(e, u1 + .004, -.01, z), [e.u[0], 0, -e.u[1]], skin); if (a > .5) W.quad(at(e, p, -.01, a), at(e, q, -.01, a), at(e, q, D, a), at(e, p, D, a), [0, -1, 0], skin); } M.box(e, u0, u1, a, z, Math.min(d(o0), d(o1)), Math.max(d(o0), d(o1)), col,
      sgn > 0 ? skip : skip.replace(/[io]/g, k => k === 'i' ? 'o' : 'i')); };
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
          const cnt = Math.max(1, Math.round((z - a)/1.35)), at4 = (v, y) => at(e, v, d(0.04), y), drop = f && /brick/.test(st.mat) && rb() < 0.16 ? [.4, .7, 1][Math.floor(rb()*3)] : 0;
          for (let c = 0; c < cnt; c++) { const x0 = a + (z - a)*c/cnt, x1 = a + (z - a)*(c + 1)/cnt;
            kit.get(rnd() < 0.4 ? 'lit' : 'glass').quad(at4(x0, lo), at4(x1, lo), at4(x1, hi), at4(x0, hi), [e.n[0]*sgn, 0, -e.n[1]*sgn], tmp.copy(glass).multiplyScalar(0.85 + rnd()*0.35)); if (sgn > 0) kit.open.push({ a: e.a, u: e.u, x0, x1, y0: lo, y1: hi });
            behind(kit, rb, (p, q) => at(e, x0 + (x1-x0)*p, d(.052), lo + (hi-lo)*q), [e.n[0]*sgn, 0, -e.n[1]*sgn]);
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
        if (hollow) { const G = kit.get('pane'), q = (u, y) => at(e, u, .04, y), cut = door && ground && a < door[0] && z > door[1], put = (a, z, lo, hi) => { for (const g of [1, -1]) G.quad(q(a, lo), q(z, lo), q(z, hi), q(a, hi), [e.n[0]*g, 0, -e.n[1]*g], glass.clone().lerp(new THREE.Color('#8fa9a4'), .7)); };
          if (cut) { put(a, door[0], lo, hi); put(door[1], z, lo, hi); put(door[0], door[1], 2.62, hi); const F2 = kit.get('paint'), c = col('#33373a'); for (const u of [door[0] - .08, door[1]]) F2.box(e, u, u + .08, 0, hi, -.04, .16, c); F2.box(e, door[0], door[1], 2.54, 2.64, -.04, .16, c); win(e, sgn, a, door[0] - a - .08, lo, hi - lo); win(e, sgn, door[1] + .08, z - door[1] - .08, lo, hi - lo); }
          else { put(a, z, lo, hi); const cnt = st.mull || 2; for (let c = 0; c < cnt; c++) win(e, sgn, a + (z-a)*c/cnt, (z-a)/cnt, lo, hi - lo); if (!ground) kit.put('sill', [STEEL], place(e, a - .02, 0, lo, { sgn, w: z - a + .04, scale: [z - a + .04, 1, 1] }), { far: 160 }); } continue; }
        const pane = kit.get(!st.unlit && rnd() < (st.glass ? 0.55 : 0.4) ? 'lit' : 'glass'), k = 0.85 + rnd()*0.35, q = (u, y) => at(e, u, d(0.04), y);
        pane.quad(q(a, lo), q(z, lo), q(z, hi), q(a, hi), [e.n[0]*sgn, 0, -e.n[1]*sgn], tmp.copy(glass).multiplyScalar(k));
        if (st.unlit) continue; if (sgn > 0) { const m = z - a > 1.5 && st.mat !== 'steel' ? st.mull || 2 : 1; for (let c = 0; c < m; c++) kit.open.push({ a: e.a, u: e.u, x0: a + (z-a)*c/m, x1: a + (z-a)*(c+1)/m, y0: lo, y1: hi }); }
        const cnt = z - a > 1.5 && st.mat !== 'steel' ? st.mull || 2 : 1, wd = (z - a)/cnt, drop = !ground && /brick/.test(st.mat) && rb() < 0.14 ? [.4, .7, 1][Math.floor(rb()*3)] : 0;
        for (let c = 0; c < cnt; c++) { if (st.mat !== 'steel') behind(kit, rb, (p, q) => at(e, a + wd*(c+p), d(.052), lo + (hi-lo)*q), [e.n[0]*sgn, 0, -e.n[1]*sgn]); win(e, sgn, a + wd*c, wd, lo, hi - lo, st.mat === 'steel'); if (drop) shade(e, sgn, a + wd*c, wd, hi, hi - lo, drop); }
        if (!ground && st.mat !== 'steel') kit.put('sill', [STEEL], place(e, a - .02, 0, lo, { sgn, w: z - a + .04, scale: [z - a + .04, 1, 1] }), { far: 160 });
      }
      bx(P, e.len - st.pier/2, e.len + Math.min(D, st.pier/2), lo, hi, 0, D, wall, 'itu');
    }
  };
  edges(poly).forEach((e, k) => { if (!own.includes(k)) face(e, 1, k); }); holes.forEach(h => edges(h).forEach(e => face(e, -1)));
  rooftop(kit, poly, holes, top, st, rnd, roofPlant);
}

function rooftop(kit, poly, holes, top, st, rnd, roofPlant) {
  const s = scaled(poly, 0.36), hasRoom = roofPlant && !holes.length && !st.unlit && !st.plain;
  if (hasRoom) {                                          // plant room with louvres
    kit.get('concrete').prism(s, [], top, top + 2.2, new THREE.Color('#8d8a85'), new THREE.Color('#9b9892'));
    for (const e of edges(s)) for (let y = top + 0.25; y < top + 2; y += 0.22) kit.get('steel', true).box(e, 0.15, e.len - 0.15, y, y + 0.05, 0, 0.07, new THREE.Color('#77797a'), 'ilr');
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

// Walls with openings at measured places (src/facades.js). The brick is cut into rectangles around the openings.
// `skip` lists edges without a wall; `flush` lists [edge, end] pairs where the wall runs on in the neighbouring volume.
function elevation(kit, poly, faces, y0, top, st, rnd, { skip = [], flush = [], plinth = 0, core = [[poly, y0, top - .7]], coping = true } = {}) {
  const W = kit.get(st.mat), C = kit.get('concrete'), wall = col(st.wall), D = .32, P = kit.get('paint'), F = kit.get('steel', true), tmp = new THREE.Color(), rb = rng(Math.round(poly[0][0]*97 + poly[0][1]*31 + y0)), mm = v => +v.toFixed(3), grey = col('#7e8083'), dark = col('#3a3c3f');
  for (const [p, a, b] of core) edges(p).forEach((e, k) => { if (!skip.includes(k)) W.quad(at(e, 0, 0, a), at(e, e.len, 0, a), at(e, e.len, 0, b), at(e, 0, 0, b), [e.n[0], 0, -e.n[1]], col('#33353a')); });
  edges(poly).forEach((e, k) => { if (skip.includes(k)) return;
    const N = [e.n[0], 0, -e.n[1]], open = faces[k] || [], L = e.len, from = flush.some(q => q[0] === k && !q[1]) ? 0 : -D, to = flush.some(q => q[0] === k && q[1]) ? L : L + D;
    const ys = [...new Set([y0, top, top - .72, ...(plinth ? [plinth] : []), ...open.flatMap(o => [o[2], o[3]])])].filter(y => y >= y0 && y <= top).sort((a, b) => a - b);
    for (let i = 0; i + 1 < ys.length; i++) { const lo = ys[i], hi = ys[i+1], mid = (lo + hi)/2, list = open.filter(o => o[2] < mid && o[3] > mid).sort((a, b) => a[0] - b[0]); let u = from;
      for (const [p, q] of [...list, [1e9]]) { const a = Math.min(p <= .01 ? from : p, to); if (a > u + .01) (mid < plinth ? C : W).box(e, u, a, lo, hi, lo > top - .73 ? -.25 : 0, D, mid < plinth ? grey : wall, lo > top - .73 ? '' : 'i'); u = q >= L - .01 ? to : q; if (u >= to) break; } }
    if (coping) kit.put('coping', [-.29, D + .04, STEEL], place(e, from - .03, 0, top, { w: to - from + .06, scale: [to - from + .06, 1, 1] }), { far: 900 });
    for (const [a, b, lo, hi, kind] of open) { if (kind === 'o') continue;
      const big = kind === 'c' || kind === 'p', m = kind === 'p' ? .42 : 0, u0 = a + m, u1 = b - m, y1 = hi - m, w = u1 - u0;
      const n = kind === 'n' ? 2 : Math.max(1, Math.round(w/(big ? 1.75 : 1.3))), rows = big ? (y1 > 6 ? [lo, 2.7, 5, y1] : [lo, 2.7, y1]) : [lo, hi], drop = !big && rb() < (kind ? .12 : .22);
      for (let c = 0; c < n; c++) for (let r = 0; r + 1 < rows.length; r++) { const x0 = u0 + w*c/n, x1 = u0 + w*(c + 1)/n, p = rows[r], q = rows[r+1], Q = (u, v) => at(e, x0 + (x1 - x0)*u, .052, p + (q - p)*v), G = (u, y) => at(e, u, .04, y);
        kit.get(rnd() < (big ? .6 : .4) ? 'lit' : 'glass').quad(G(x0, p), G(x1, p), G(x1, q), G(x0, q), N, tmp.set(big ? '#43564f' : '#2f3a3f').multiplyScalar(.85 + rnd()*.35));
        kit.open.push({ a: e.a, u: e.u, x0, x1, y0: p, y1: q }); if (!big) behind(kit, rb, Q, N); kit.put('window', [mm(x1 - x0), mm(q - p), FRAME, big], place(e, x0, 0, p, { w: x1 - x0 }), { near: 38 });
        if (drop && rb() < .75) kit.put('blind', [mm(x1 - x0), Math.round((q - p - .2)/.075*[.55, .8, 1][Math.floor(rb()*3)])], place(e, x0, 0, q, { w: x1 - x0 }), { near: 32 }); }
      if (!big && lo > .5) kit.put('sill', ['#5b5e60'], place(e, a - .02, 0, lo, { w: b - a + .04, scale: [b - a + .04, 1, 1] }), { far: 160 });
      if (kind === 'p') { const c = (a + b)/2; for (const [p, q, r, s] of [[a, u0, 0, hi], [u1, b, 0, hi], [u0, u1, y1, hi], [c - .25, c + .25, 0, y1]]) P.box(e, p, q, r, s, 0, D + .05, dark, 'i'); P.box(e, u0, u1, 4.1, 4.45, 0, .2, dark, 'i'); }
      if (big && !m) for (const y of [2.7, 5]) if (y < y1 - 1) F.box(e, a, b, y - .05, y + .05, .04, .16, col(FRAME), 'i');
    } });
}

// M and N: the head and the low body are two volumes whose brick skin runs through without a joint.
function headed(kit, b, st, rnd) {
  const H = HEADS[b.key], p = b.poly, n = p.length, dir = H.flip ? -1 : 1, i = p.map((q, j) => dir*(q[1] + p[(j+1)%n][1])).reduce((m, y, j, all) => y < all[m] ? j : m, 0);
  const A = p[i], B = p[(i+1)%n], C = p[(i+2)%n], E = p[(i+3)%n], len = Math.hypot(C[0]-B[0], C[1]-B[1]), k = H.head/len, B1 = lerp(B, C, k), A1 = lerp(A, E, k), h = H.head;
  const cut = (list, a, z, map) => list.filter(o => o[1] > a + .3 && o[0] < z - .3).map(([u, v, ...r]) => { const [x, y] = [map(Math.max(u, a)), map(Math.min(v, z))]; return [Math.min(x, y), Math.max(x, y), ...r]; });
  elevation(kit, [A, B, B1, A1], [H.end, cut(H.long, 0, h, u => u), [], cut(H.back, 0, h, u => h - u)], 0, H.top, st, rnd, { skip: [2], flush: [[1, 1], [3, 0]] });
  elevation(kit, [A, B, B1, A1], [[], [], H.inner, []], H.low - .6, H.top, st, rnd, { skip: [0, 1, 3], core: [] });
  elevation(kit, [A1, B1, C, E], [[], cut(H.long, h, len, u => u - h), H.far, cut(H.back, h, len, u => len - u)], 0, H.low, st, rnd, { skip: [0], flush: [[1, 0], [3, 1]] });
  const roof = col('#aba69d'), G = kit.get('gravel'); G.cap([A, B, B1, A1], [], H.top - .7, roof); G.cap([A1, B1, C, E], [], H.low - .7, roof);
  rooftop(kit, [A, B, B1, A1], [], H.top - .7, st, rnd, true); return { head: [A, B, B1, A1], body: [A1, B1, C, E], low: H.low - .7 };
}

// V, I and L: one volume; L stands on an arcade along its south side.
function measured(kit, b, st, rnd) {
  const { top, faces, plinth, arcade } = FACADES[b.key], opt = { plinth };
  if (arcade) { const { edge, depth, h } = arcade, e = edges(b.poly)[edge], q = b.poly.map((p, i) => i === edge || i === (edge + 1) % 4 ? [p[0] - e.n[0]*depth, p[1] - e.n[1]*depth] : p), W = kit.get(st.mat), wall = col(st.wall);
    opt.core = [[q, 0, h], [b.poly, h, top - .7]]; kit.get('concrete').cap(b.poly, [], h, col('#d9d6cf'), -1);
    const g = edges(q)[edge], blank = [[], [], [], []]; blank[edge] = [[.6, g.len - .6, 0, h, 'c']]; elevation(kit, q, blank, 0, h, { ...st }, rnd, { skip: [0, 1, 2, 3].filter(i => i !== edge), core: [], coping: false });
    const gaps = faces[edge].filter(o => o[4] === 'o'), ends = [0, ...gaps.flatMap(o => [o[0], o[1]]), e.len]; for (let i = 0; i < ends.length; i += 2) W.box(e, ends[i], ends[i+1], 0, h, -.95, .01, wall, 'otu');      // depth of the piers
  }
  elevation(kit, b.poly, faces, 0, top, st, rnd, opt); kit.get('gravel').cap(b.poly, [], top - .7, col('#aba69d')); rooftop(kit, b.poly, [], top - .7, st, rnd, true);
}
export const triangulate = (poly, holes) => { const v = r => r.map(q => new THREE.Vector2(q[0], q[1])); return THREE.ShapeUtils.triangulateShape(v(poly), holes.map(v)); };
export const col = c => new THREE.Color(c);
const ccwRect = b => { const [edge, a, z, d0, d1] = b.key === 'M' ? [2, 26.8, 43.8, 11.3, 21.8] : [0, 21.3, 36.7, 13, 20.8], f = planFrame(b.poly, edge); return [[a, d0], [z, d0], [z, d1], [a, d1]].map(([s, d]) => [f.A[0] + f.u[0]*s + f.n[0]*d, f.A[1] + f.u[1]*s + f.n[1]*d]); };
const rect = (x, y, l, w, u) => [[-l/2, -w/2], [l/2, -w/2], [l/2, w/2], [-l/2, w/2]].map(([a, b]) => [x + a*u[0] - b*u[1], y + a*u[1] + b*u[0]]);

// Street furniture. Positions are schematic; the terrace belongs to the cafeteria on the ground floor of M.
function furniture(kit, terrace, racks) {
  const xy = (e, u, d) => [e.a[0] + e.u[0]*u + e.n[0]*d, e.a[1] + e.u[1]*u + e.n[1]*d], near = { near: 45, far: 250 };
  [19.5, 24, 28.5].forEach((u, i) => kit.put('parasol', ['#343a44'], spot(...xy(terrace, u, 4.2), .05, [Math.cos(i*.9), Math.sin(i*.9)]), { near: 40, far: 500 }));
  // wooden tables and chairs between the grass hill and M, on the way to the library (after a photograph by the user, 2025; number and spacing are read off it)
  { let k = 0; for (const [d, us] of [[2.6, [2.2, 5.1, 8, 10.9, 13.8, 18, 21.6, 25.2, 28.8]], [5.3, [1.2, 4.1, 7, 9.9, 12.8, 15.7]], [8, [2.6, 5.6, 8.6]]]) for (const u0 of us) { const a = .05*Math.sin(k*2.1), t = terrace.u, dir = [t[0]*Math.cos(a) - t[1]*Math.sin(a), t[1]*Math.cos(a) + t[0]*Math.sin(a)], m = [dir[1], -dir[0]], c = xy(terrace, u0 + .15*Math.sin(k*3.7), d); k++; kit.put('woodtable', [], spot(...c, .05, dir), { near: 40, far: 300 });
      for (const [x, g] of [[-.4, 1], [.4, 1], [-.4, -1], [.4, -1]]) { const b = .22*Math.sin(k*5 + x*9 + g), y = g*(.72 + .1*Math.sin(k*3 + x*7)), f = [-m[0]*g*Math.cos(b) + dir[0]*Math.sin(b), -m[1]*g*Math.cos(b) + dir[1]*Math.sin(b)]; kit.put('woodchair', [], spot(c[0] + dir[0]*x + m[0]*y, c[1] + dir[1]*x + m[1]*y, .05, f), { near: 30, far: 200 }); } } }
  // in front of GRAVITY: picnic tables, concrete blocks and large planters, from the same photograph
  { const C = COURT, at2 = (u, d) => [C.a[0] + C.u[0]*u - C.n[0]*d, C.a[1] + C.u[1]*u - C.n[1]*d], z = C.low + .05; for (const [u, d, c, a] of [[33.5, -3.6, '#a9a69d', .2], [29.4, -3.2, '#a9a69d', -.15], [12.5, -3.8, '#8fa06a', .3], [8, -3.2, '#8fa06a', -.2]]) kit.put('picnic', [c], spot(...at2(u, d), z, [C.u[0]*Math.cos(a) - C.u[1]*Math.sin(a), C.u[1]*Math.cos(a) + C.u[0]*Math.sin(a)]), { far: 260 });
    for (const [u, d] of [[17.2, -4.2], [15.2, -3.4], [4.6, -3.4]]) { kit.put('planter', [], spot(...at2(u, d), z), { far: 400 }); kit.put('shrub', [Math.round(u) % 3], spot(...at2(u, d), z + .8, [1, 0], .95), { near: 45, far: 600 }); } for (const [u, d] of [[25.6, -5], [27.2, -5.1], [19.6, -5], [31.2, -5.1]]) kit.put('slab', [1.3, .6, .5, '#b3aea4'], spot(...at2(u, d), z, C.u), { far: 260 }); }
  for (let i = 0; i < 9; i++) kit.put('hoop', [], spot(...xy(racks, 3 + i*.95, 3), .05, racks.n), { far: 160 });
  for (const [x, y] of [[12, 13], [17.5, 26], [23, 39], [-66, -46], [-6, -30]]) kit.put('lamp', [], spot(x, y, ground(x, y) + .045, [.92, -.39]), { far: 420 });
  [['WISSEN TEILEN', 0], ['BILDUNG', 2.1], ['AULA', 4.2], ['DIETER SCHWARZ STIFTUNG', 0]].forEach(([t, ph], i) => { const [x, y] = [[-29.6, -69], [-33.2, -67.5], [-36.8, -66], [-40.3, -64.5]][i]; kit.put('mast', [], spot(x, y, .045, [.92, -.39], .92), { far: 900 }); kit.put('flag', ['#2b5a93', ph, t, '#ffffff'], spot(x, y, 6.9, [.92, -.39], .92), { near: 40, far: 900 }); });      // four blue flags in front of the Aula; the second and third text cannot be read
  // bollards and signs beside the bridge stair, positions solved from Kiliansmännle's photograph
  for (const [x, y] of [[-13.11,-53.52],[-13.47,-54.61],[-14.61,-56.59],[-15.44,-58.2],[-16.13,-59.67],[-16.66,-61.01],[-17.32,-62.48],[-17.79,-63.85]]) kit.put('bollard', [], spot(x, y, .045), { far: 220 });
  kit.put('slab', [.62, .34, 2.35, '#2f3234'], spot(-9.92, -49.91, .04, [.92, -.39]), { far: 400 }); kit.put('slab', [.62, .16, 2.5, '#2b2d2f'], spot(-15.29, -59.28, .04, [.92, -.39]), { far: 400 });
}

// Portal of an entrance that was cut into a facade.
function doorway(kit, g) {
  const e = { a: [g.m[0] - g.u[0]*g.w/2, g.m[1] - g.u[1]*g.w/2], u: g.u, n: g.n }, P = local(kit.get('paint'), e), c = col('#34383a'); kit.cuts = null; for (const m of kit.parts.values()) m.cuts = null;
  for (const [a, b] of [[-.1, 0], [g.w, g.w + .1]]) block(P, a, b, g.z, g.z + g.h + .1, -.2, .38, .008, c); block(P, 0, g.w, g.z + g.h, g.z + g.h + .1, -.2, .38, .008, c); P.quad([0, g.z + .052, -.3], [g.w, g.z + .052, -.3], [g.w, g.z + .052, .7], [0, g.z + .052, .7], [0, 1, 0], col('#55565a'));
}

// Pitched roof over the long rectangular part of a hall.
// GRAVITY, the Campus Founders building: a recessed two-storey timber and glass base, then three
// single-storey boxes in an exposed grey-green steel frame, each shifted, with set-back terrace
// storeys between them. Offsets are read off photographs, so they are approximate.
function gravity(kit, poly, h, rnd) {
  const south = edges(poly).sort((a, b) => a.n[1] - b.n[1])[0], box = ([x0, x1, y0, y1]) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => { const p = at(south, x, -y, 0); return [p[0], -p[2]]; });
  const W = south.len, green = col('#8a9672'), oak = col('#cbb08c'), soffit = col('#b9ad94'), fascia = col('#a9aaa6'), dark = new THREE.Color('#35454a'), tmp = new THREE.Color();
  const P = kit.get('paint'), R = kit.get('paint', true), T = kit.get('wood');
  const glaze = (e, y0, y1, w, back) => { const n = Math.max(1, Math.round(e.len/w)); for (let i = 0; i < n; i++) { const a = e.len*i/n, z = e.len*(i+1)/n, q = (u, y) => at(e, u, -back, y);
    kit.get(rnd() < 0.55 ? 'lit' : 'glass').quad(q(a, y0), q(z, y0), q(z, y1), q(a, y1), [e.n[0], 0, -e.n[1]], tmp.copy(dark).multiplyScalar(0.85 + rnd()*0.35)); } return n; };
  const timber = (r, y0, y1, storeys) => { const p = box(r); for (const e of edges(p)) { const n = Math.max(1, Math.round(e.len/1.35));
    if (storeys === 1) glaze(e, y0, y1, 1.35, 0.1); else for (let i = 0; i < n; i++) for (const g of [1, -1]) { const south1 = Math.abs(e.n[0]*south.n[0] + e.n[1]*south.n[1] - 1) < .01 && r[2] === .7, a = e.len*i/n + r[0], b = e.len*(i+1)/n + r[0], cut = south1 && b > 21.08 && a < 23.28, y00 = y0; const q = (u, y) => at(e, u, -0.05, cut && y === y00 ? 2.6 : y); kit.get('pane').quad(q(e.len*i/n, y0), q(e.len*(i+1)/n, y0), q(e.len*(i+1)/n, y1), q(e.len*i/n, y1), [e.n[0]*g, 0, -e.n[1]*g], tmp.set('#9fb0ad')); }
    for (let i = 0; i <= n; i++) { const u = e.len*i/n + r[0], cut = storeys > 1 && r[2] === .7 && Math.abs(e.n[0]*south.n[0] + e.n[1]*south.n[1] - 1) < .01 && u > 21.1 && u < 23.26 ? 2.6 : 0; kit.put('fin', [+(y1 - y0 - cut).toFixed(3), storeys === 1 ? -.1 : -.24, .06, '#cbb08c'], place(e, e.len*i/n, 0, y0 + cut), { near: 60, far: 500 }); }
    for (let k = 0; k <= storeys; k++) { const y = y0 + (y1 - y0)*k/storeys, mid = storeys > 1 && k === 1; if (!k && storeys > 1 && r[2] === .7 && Math.abs(e.n[0]*south.n[0] + e.n[1]*south.n[1] - 1) < .01) { T.box(e, 0, 21.08 - r[0], y, y + .2, -.1, .045, oak); T.box(e, 23.28 - r[0], e.len, y, y + .2, -.1, .045, oak); continue; } T.box(e, 0, e.len, Math.max(y0, y - (mid ? .16 : .2)), Math.min(y1, y + (mid ? .26 : .2)), mid ? -.2 : -.1, 0.045, oak); if (mid) T.box(e, 0, e.len, y - .62, y - .54, -.18, .03, oak); } } };
  const frame = (r, y0, y1) => { const p = box(r); kit.get('gravel').cap(p, [], y1 + 0.02, col('#aba69d')); T.cap(p, [], y0, soffit, -1);
    for (const e of edges(p)) {
      glaze(e, y0 + 0.3, y1 - 0.3, 2.7, 0.6); { const m = Math.round(e.len/2.7); for (let i = 0; i < m; i++) if (rnd() < .3) { const a = e.len*i/m, b = e.len*(i+1)/m, d = .3 + rnd()*1.6, q = (u, y) => at(e, u, -.585, y); kit.get('glass').quad(q(a, y1-.3-d), q(b, y1-.3-d), q(b, y1-.3), q(a, y1-.3), [e.n[0], 0, -e.n[1]], col('#a9a89f')); } } const n = Math.round(e.len/5.4);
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
  { // entrance floor and foyer after the architects' photographs: bright spruce posts, dark polished floor, wooden
    // arena stair beside a dark flight, gallery with wire-mesh balustrade, green steel. Room sizes are read off the pictures.
    const C = kit.get('concrete'), F = kit.get('polished'), q = (u, d, yy) => at(south, u, -d, yy), xy = (u, d) => { const p = q(u, d, 0); return [p[0], -p[2]]; }, bx = (m, u0, u1, y0, y1, d0, d1, c, z = '') => m.box(south, u0, u1, y0, y1, -d1, -d0, c, z);
    const spruce = col('#d3b892'), grey = col('#8b8d8c'), steel = col('#6f7d64'), floor = col('#4d4f51'), top = y[1] - .45, slab = h - .02; F.cap(box([2.25, W - .65, .95, 30.75]), [], .06, floor);
    // door in the south front
    const D = kit.get('steel'); bx(T, 20.8, 23.6, 2.55, 2.95, .55, .8, oak); for (const u of [20.8, 23.3]) bx(T, u, u + .28, .06, 2.6, .55, .8, oak);
    // arena stair climbing west, the walking flight beside it
    const A0 = 18.2, tiers = 9; for (let i = 0; i < tiers; i++) { const u1 = A0 - i*.82, y1 = (i+1)*slab/tiers; bx(T, u1 - .82, u1, .06, y1, 3.1, 7, i % 2 ? spruce : spruce.clone().multiplyScalar(.95), 'u'); for (const [d, k] of [[3.9, 3], [5.9, 2]]) if ((i + k) % 2) bx(kit.get('fabric'), u1 - .66, u1 - .16, y1, y1 + .06, d - .45, d + .45, col('#7d8587'), 'u'); }
    for (let i = 0; i < 24; i++) { const g = tiers*.82/24, u1 = A0 - i*g; bx(C, u1 - g, u1, .06, (i+1)*slab/24, 7.04, 9.1, col('#53565a'), 'u'); }
    for (const d of [3.02, 9.16]) { bx(D, 0, .001, 0, .001, d, d + .01, grey); const p = u => .06 + (A0 - u)/(tiers*.82)*slab; for (let i = 0; i < 6; i++) { const a = A0 - i*tiers*.82/6, b = A0 - (i+1)*tiers*.82/6; kit.put('rail', [.024, '#8f9596'], span(q(a, d, p(a) + 1), q(b, d, p(b) + 1)), { far: 120 }); kit.put('slab', [.05, .02, 1, '#8f9596'], spot(...xy(a, d), p(a), south.u), { far: 120 }); } }
    // upper level: landing in the west, gallery along the north side
    const west = A0 - tiers*.82; for (const [u0, u1, d0, d1] of [[2.4, west, 1.3, 30.6], [west, W - .8, 11.4, 30.6]]) { bx(C, u0, u1, slab - .3, slab - .02, d0, d1, col('#a3a29d')); F.quad(q(u0, d0, slab), q(u1, d0, slab), q(u1, d1, slab), q(u0, d1, slab), [0,1,0], floor); }
    const guard = (a, b) => { const l = Math.hypot(b[0]-a[0], b[1]-a[1]), n = Math.round(l/1.35), P = t => [a[0] + (b[0]-a[0])*t, a[1] + (b[1]-a[1])*t], u = (([x, y], [X, Y]) => [(X-x)/l, (Y-y)/l])(xy(...a), xy(...b)); for (let i = 0; i <= n; i++) kit.put('slab', [.05, .02, 1.05, '#8f9596'], spot(...xy(...P(i/n)), slab, u), { far: 120 }); for (let i = 0; i < n; i++) kit.put('mesh', [+(l/n).toFixed(3), .95], spot(...xy(...P(i/n)), slab + .06, u), { far: 40 }); kit.put('rail', [.024, '#8f9596'], span(q(...a, slab + 1.06), q(...b, slab + 1.06)), { far: 140 }); };
    guard([west, 11.4], [W - .8, 11.4]); guard([west, 1.4], [west, 3.1]); guard([west, 9.1], [west, 11.4]);
    // walls, columns, beams, trapezoidal ceiling, light panels, reception and seats
    bx(C, 3.6, 3.9, slab, top, 3, 10, grey); C.prism(box([5, 16, 14, 24]), [], .06, top, col('#a9aaa7')); bx(kit.get('paint'), 3.9, 3.93, slab, slab + 2.2, 7.2, 8.2, col('#9fa2a1'));
    for (const u of [8.4, 16, 23.6, 31.2, 38.8]) for (const d of [2.1, 11.2, 20.4, 29.4]) if (u < W - 1) { for (const [a, b, c, e] of [[-.15,.15,-.15,-.13], [-.15,.15,.13,.15], [-.008,.008,-.13,.13]]) bx(P, u + a, u + b, .06, top, d + c, d + e, steel, 'tu'); }
    for (const u of [8.4, 16, 23.6, 31.2, 38.8]) if (u < W - 1) { bx(P, u - .15, u + .15, top - .02, top, 1.2, 30.4, steel); bx(P, u - .01, u + .01, top, y[1], 1.2, 30.4, steel); } for (const d of [2.1, 11.2, 20.4]) { bx(P, 2.4, W - .8, top - .02, top, d - .15, d + .15, steel); bx(P, 2.4, W - .8, top, y[1], d - .01, d + .01, steel); }
    for (let d = 1.4; d < 30.2; d += .3) bx(kit.get('steel', true), 2.4, W - .8, y[1] - .06, y[1] - .005, d, d + .16, col('#8a8f86'), 't');
    const L = kit.get('glow'); for (const [u0, u1, d0, d1] of [[17, 24, 2.6, 3.7], [18, 25.5, 4.8, 5.9], [19, 24, 7, 8.1], [26, 34, 3.2, 4.3], [27.5, 36, 6, 7.1]]) { bx(P, u0, u1, top - .7, top - .46, d0, d1, col('#1d1e1f')); L.cap(box([u0 + .12, u1 - .12, d0 + .12, d1 - .12]), [], top - .705, col('#e9ebea'), -1); }
    bx(T, 26, 27, .06, 1.12, 7.6, 11, spruce); bx(kit.get('paint'), 25.92, 25.98, .1, 1.02, 7.7, 10.9, col('#7f95a8'));
    for (const [u, d, t] of [[24.4, 3.4, '#4d6a62'], [26.6, 2.9, '#4d6a62'], [30, 3.6, '#8d8f8b'], [32, 5.4, '#4d6a62'], [6.6, 2.7, '#9c5f49'], [5.2, 2.6, '#9c5f49']]) { const yy = d < 2.8 && u < 8 ? slab : .06, m = kit.get('fabric'); bx(m, u - .38, u + .38, yy + .24, yy + .44, d - .36, d + .36, col(t)); bx(m, u - .42, u - .3, yy + .24, yy + .82, d - .38, d + .38, col(t)); for (const g of [-.4, .3]) bx(m, u - .38, u + .3, yy + .24, yy + .62, d + g, d + g + .1, col(t)); for (const a of [-.3, .3]) for (const c of [-.3, .3]) bx(P, u + a - .012, u + a + .012, yy, yy + .24, d + c - .012, d + c + .012, col('#3c3f40')); }
    for (const [u, d] of [[25.5, 3.6], [31, 4.5]]) kit.put('table', [], spot(...xy(u, d), -.2), { near: 45, far: 110 });
    for (const [u, d] of [[22.5, 2.6], [24.6, 1.9], [33.5, 2.4]]) kit.put('shrub', [2], spot(...xy(u + 5, d), .3, [1, 0], .42), { near: 60, far: 110 });
  }
  const nav = (() => { const s = at(south, 0, 0, 0), xy = (u, d) => { const p = at(south, u, -d, 0); return [p[0], -p[2]]; }, R = (a, b, c, d) => [[a, c], [b, c], [b, d], [a, d]].map(p => xy(...p)), Y = COURT.low, slab = h - .02, A0 = 18.2, n = 9, west = A0 - n*.82, loc = (x, y) => (x - s[0])*south.u[0] + (y + s[2])*south.u[1], floors = [], walls = [], out = [2, W - .4, .7, 31], line = (a, b, lo = 0, hi = 3.6) => walls.push([xy(...a), xy(...b), lo + Y, hi + Y]);
    floors.push({ poly: R(2.1, W - .5, .75, 30.9), z: () => Y + .06 }); floors.push({ poly: R(west, A0, 3.1, 7), z: (x, y) => Y + Math.min(n, 1 + Math.floor((A0 - loc(x, y))/.82))*slab/n }, { poly: R(west, A0, 7.04, 9.1), z: (x, y) => Y + Math.min(1, (A0 - loc(x, y))/(n*.82) + .02)*slab }, { poly: R(2.4, west + .02, 1.3, 30.6), z: () => Y + slab }, { poly: R(west, W - .8, 11.4, 30.6), z: () => Y + slab });
    line([out[0], .7], [21.05, .7], 0, 8); line([23.3, .7], [out[1], .7], 0, 8); line([21.05, .7], [23.3, .7], 2.9, 8); line([out[1], .7], [out[1], 31], 0, 8); line([out[1], 31], [out[0], 31], 0, 8); line([out[0], 31], [out[0], .7], 0, 8);
    for (const [a, b, c, d, hi] of [[5, 16, 14, 24, 8], [25.9, 27, 7.6, 11, 1.2]]) { line([a, c], [b, c], 0, hi); line([b, c], [b, d], 0, hi); line([b, d], [a, d], 0, hi); line([a, d], [a, c], 0, hi); } line([3.75, 3], [3.75, 10], slab, 8);
    for (const [a, b] of [[[west, 11.4], [W - .8, 11.4]], [[west, 1.4], [west, 3.1]], [[west, 9.1], [west, 11.4]]]) line(a, b, slab - .3, slab + 1.1); const posts = []; for (const u of [8.4, 16, 23.6, 31.2, 38.8]) for (const d of [2.1, 11.2, 20.4, 29.4]) if (u < W - 1) posts.push([...xy(u, d), .24, Y, 8]);
    return { name: 'GRAVITY', floors, walls, posts, seats: [], shell: R(...out), ceil: () => Y + y[1] - .6, within: (x, y0, z) => inPoly(x, y0, R(...out)) && z < Y + y[1], enter: { at: xy(22.2, -7), look: xy(22, 6) }, leaves: { a: xy(21.08, .64), b: xy(23.28, .64), z: Y + .07, h: 2.45, room: xy(22, 10) } }; })();
  railing(b3, y[2] + 0.32); railing(b5, y[4] + 0.32);
  for (const [r, yy] of [[[W - 1.9, W - 0.9, 4, 26], y[2]], [[1.2, 2.4, 5, 24], y[2]], [[W + 1, W + 2, 3, 24], y[4]], [[8, 30, -0.9, 0.1], y[4]]]) { kit.get('concrete').prism(box(r), [], yy, yy + 0.45, fascia); kit.get('grass').prism(box(r), [], yy + 0.45, yy + 0.8, col('#86a058')); }
  const sky = box([15, 29, 10, 21]); P.walls(sky, y[6], y[6] + 1.1, fascia); kit.get('lit').cap(sky, [], y[6] + 1.1, col('#9fbcc0'));      // glass roof of the atrium
  for (const e of [edges(sky)[0]]) for (let u = 0; u <= e.len; u += 1.4) R.box(e, u, u + 0.06, y[6] + 1.1, y[6] + 1.18, -11, 0, fascia, 'u');
  for (const r of [[34, 38, 8, 14], [34, 37, 17, 22], [6, 10, 12, 19]]) kit.get('steel').prism(box(r), [], y[6] + 0.3, y[6] + 1.9, col('#b1b4b3'));
  return nav;
}

// Balconies and a set-back top storey for the student flats.
function balconies(kit, poly, h, levels) {
  for (const e of edges(poly)) if (e.len > 14) for (let f = 1; f < levels; f++) { const y = f*h;
    kit.get('concrete').box(e, 1, e.len - 1, y - 0.2, y, 0.32, 1.75, col('#e2ded6'), 'i');
    for (let k = 0; k < 5; k++) kit.get('steel').box(e, 1, e.len - 1, y + 0.12 + k*0.2, y + 0.27 + k*0.2, 1.68, 1.74, col('#7d8285'));
    for (let u = 1; u < e.len; u += 3.6) kit.get('wood', true).box(e, u, u + 0.06, y, y + 2.1, 0.32, 1.6, col('#a97c50')); }
}

function gable(m, poly, y, rise, hollow) {   // clay red, same bricks as the walls
  const [e, f] = edges(poly).sort((a, b) => b.len - a.len), c = new THREE.Color('#7c5145');
  const along = p => (p[0]-e.a[0])*e.u[0] + (p[1]-e.a[1])*e.u[1], [t0, t1] = [along(f.a), along(f.b)].sort((a, b) => a - b);
  const from = Math.max(0, t0), to = Math.min(e.len, t1), w = Math.abs((f.a[0]-e.a[0])*e.n[0] + (f.a[1]-e.a[1])*e.n[1]), o = 0.4;
  const P = (u, d, h) => at(e, u, d, h), r0 = P(from, -w/2, y+rise), r1 = P(to, -w/2, y+rise);
  const a = P(from, o, y), b = P(to, o, y), g = P(from, -w-o, y), h = P(to, -w-o, y);
  m.quad(a, b, r1, r0, [e.n[0], 1, -e.n[1]], c); m.quad(g, h, r1, r0, [-e.n[0], 1, e.n[1]], c);
  m.tri(a, g, r0, [-e.u[0], 0, e.u[1]], c); m.tri(b, h, r1, [e.u[0], 0, -e.u[1]], c); if (hollow) { const w = new THREE.Color('#dedbd4'); m.tri(a, g, r0, [e.u[0], 0, -e.u[1]], w); m.tri(b, h, r1, [-e.u[0], 0, e.u[1]], w); }
}

export function handrail(kit, p, q, a, b, posts = true) {   // round steel rail on posts every 1.5 m, from height a to b
  const l = Math.hypot(q[0]-p[0], q[1]-p[1]); if (l < 0.05) return; const u = [(q[0]-p[0])/l, (q[1]-p[1])/l];
  kit.put('rail', [.0212, STEEL], span([p[0], a + 1.17, -p[1]], [q[0], b + 1.17, -q[1]]), { near: 60, far: 420 });
  if (posts) for (let v = 0.05; v < l; v += 1.5) kit.put('post', [1.17, STEEL], spot(p[0] + u[0]*v, p[1] + u[1]*v, a + (b - a)*v/l, u), { far: 170 });
}
function dashes(line, on, off, f) {   // calls f(a, b) for each dash along a polyline
  let next = 0, s = 0;
  for (let i = 0; i + 1 < line.length; i++) { const a = line[i], b = line[i+1], l = Math.hypot(b[0]-a[0], b[1]-a[1]);
    for (; next + on <= s + l; next += on + off) if (next >= s) f(lerp(a, b, (next - s)/l), lerp(a, b, (next + on - s)/l)); else break;
    if (next < s + l) next = s + l; s += l; }
}

export function buildCampus(data, mats = makeMaterials(), opt = {}) {
  solids = []; lamps = []; REAL = opt.mode === 'instanced'; mats.mode = opt.mode; mats.shared = new Map(); const root = new THREE.Group(); root.name = 'Bildungscampus Heilbronn';
  const [X0, X1, Y0, Y1] = data.base, rnd = rng(74076);

  // ground, streets, tracks
  const gk = new Kit(), rk = new Kit(), slab = [[X0,Y0],[X1,Y0],[X1,Y1],[X0,Y1]];
  gk.get('concrete').walls(slab, -5, 0, col('#8c4a36')); const canteen = plan(data.mounds), within = p => [...canteen.holes, GREEN, ...pits(data)].filter(h => h.every(q => inPoly(...q, p))).map(h => h.slice().reverse()); gk.get('concrete').cap(slab, within(slab), 0, col('#a29f98'));
  let step = 0; const lift = () => (step = (step + 1) % 13)*0.0008;      // overlapping pieces never share a plane
  const wk = new Kit(), pool = basin(wk); root.add(wk.group(mats, 'Brunnen'));
  for (const a of data.areas) { const [c, y0, mat] = GROUND[a.kind], y = y0 + lift(), g = gk.get(mat), m = centroid(a.poly); if ((a.kind === 'water' || a.kind === 'grass') && Math.hypot(m[0] - 42, m[1] - 78) < 16 || a.kind === 'grass' && Math.hypot(m[0] - 97.6, m[1] + 188.7) < 3) continue;      // the basin and its mound come from fountain.js
    g.walls(a.poly, 0, y, col(c)); g.cap(a.poly, within(a.poly), y, col(c)); }
  // the delivery road ends at the bollards; paths across the paved squares are not visible there, so only those across lawns are drawn
  const lawns = data.areas.filter(a => ['grass', 'scrub'].includes(a.kind)).map(a => a.poly), squares = data.areas.filter(a => a.kind === 'campus').map(a => a.poly), shown = q => !(q[0] > -100 && q[0] < -38 && q[1] > -22 && q[1] < 45) && lawns.some(g => inPoly(...q, g)) || !squares.some(g => inPoly(...q, g)), runs = l => { const out = []; let r = []; for (const q of resample(l, 1)) if (shown(q)) r.push(q); else { if (r.length > 8) out.push(r); r = []; } if (r.length > 8) out.push(r); return out; };
  for (const r of data.roads) if (r.kind === 'road') {
    if (Math.hypot(r.line[0][0] + 23.81, r.line[0][1] + 62.41) < .1) r.line = [[-16.6, -64.98], ...r.line.slice(2)];
    gk.get('asphalt').ribbon(r.line, r.w, 0.082 + lift(), col('#7f7f80'), 0, 0.09);
    if (r.w >= 8) dashes(r.line, 3, 6, (a, b) => gk.get('concrete', true).ribbon([a, b], 0.14, 0.098, col('#efece4')));      // lane marking, schematic
  }
  for (const r of data.roads) if (r.kind === 'path') for (const l of r.line.every(shown) ? [r.line] : runs(r.line)) gk.get('paving').ribbon(l, r.w, 0.105 + lift(), col('#b0aeaa'), 0, 0.11);
  gk.get('grass').prism([[-12.21,-54.15],[-12.52,-56.19],[-12.69,-57.8],[-11.71,-58.06],[-9.48,-58.61],[-5.43,-56.04],[-9.18,-52.04]], [], 0, .115, col('#75894a')); gk.get('asphalt').cap([[-13.3,-54.4],[-17.5,-62.9],[-17.3,-67.2],[-2.84,-72],[6,-68],[-5.4,-56]], [], .066, col('#7f7f80'));      // small lawn and yard beside the bridge stair
  gk.get('grass').cap([[-150,-78],[-60,-152],[-36,-177],[-9,-203],[14,-217],[14,-245],[-9,-252],[-60,-219],[-98,-186],[-134,-146],[-152,-118],[-150,-112]].reverse(), [], 0.055, col('#75894a'));      // verges and central strip
  gk.get('paving').ribbon([-24, -9, 3, 14, 26].map(t => toXY(21, t)), 6.9, 0.118, col('#a19f9b'), 0, 0.1);      // slabs of the footpath under the bridge
  for (const p of [[[-131.6,-86.4],[-97.2,-119.3],[-95.2,-113.1],[-89,-97.6],[-91.2,-99.2],[-126.8,-84.6]], [[-73.6,-121.3],[-77.5,-131],[-61,-147.5],[-24.5,-114.2],[-65.4,-96.6]], [[25.2,-10.2],[25.2,-24],[36,-24],[44,-10.2]].map(q => toXY(...q)), [[25.2,13.7],[44,13.7],[36,28],[25.2,28]].map(q => toXY(...q))]) gk.get('grass').cap(p.slice().reverse(), [], 0.07, col('#75894a'));      // grass banks beside the steps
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
  const ck = new Kit(), leaves = mensa(ck, canteen); root.add(ck.group(mats, 'Mensa')); const ik = new Kit(), hall = diningHall(ik, canteen), inner = ik.group(mats, 'Mensa innen'); root.add(inner);      // apart from the draped ground, which would lose the smooth shading
  data.benches.forEach(q => { gk.get('concrete').prism(scaled(q, 0.92), [], 0.06, 0.4, col('#66686a')); const W = gk.get('wood'), t = offset([...q, q[0], q[1]], -.012).slice(1, q.length + 1), top = [t.at(-1), ...t.slice(0, -1)], c = col('#cfc9bd');      // seat of weathered boards with a chamfered rim
    W.walls(q, 0.4, 0.468, c); W.cap(q, [], 0.4, c, -1); W.cap(top, [], 0.48, c); q.forEach((a, i) => { const j = (i+1) % q.length, b = q[j]; W.quad([a[0], .468, -a[1]], [b[0], .468, -b[1]], [top[j][0], .48, -top[j][1]], [top[i][0], .48, -top[i][1]], [0,1,0], c); });
    const l = edges(q).sort((a, b) => b.len - a.len)[0].u, k = [-l[1], l[0]], cr = p => p[0]*k[0] + p[1]*k[1], al = p => p[0]*l[0] + p[1]*l[1], lo = Math.min(...q.map(cr)), hi = Math.max(...q.map(cr));      // joints between the boards
    for (let v = lo + .12; v < hi - .03; v += .12) { const x = []; q.forEach((a, i) => { const b = q[(i+1) % q.length], g = cr(a) - v, h = cr(b) - v; if (g*h < 0) x.push(al(a) + (al(b) - al(a))*g/(g - h)); }); x.sort((a, b) => a - b); for (let i = 0; i + 1 < x.length; i += 2) { const P = (t, w) => [l[0]*t + k[0]*w, .4815, -(l[1]*t + k[1]*w)]; gk.get('paint').quad(P(x[i] + .01, v - .005), P(x[i+1] - .01, v - .005), P(x[i+1] - .01, v + .005), P(x[i] + .01, v + .005), [0, 1, 0], col('#4f4b45')); } } });
  gk.parts.forEach(drape);      // lower street level and underpass
  root.add(gk.group(mats, 'Gelände'), rk.group(mats, 'Gleise'));

  // surrounding city: heights and outlines are mapped, colours, roofs and windows are typical for the quarter
  const cx = new Kit(), cr = rng(311), WALL = ['#c9c0ac', '#bdb29d', '#cfcabd', '#ada28f', '#c0b5a5', '#a8957d'], CLAY = ['#8a4636', '#7a4034', '#96543f', '#6b4a40'], FLAT = ['#87857f', '#96938c', '#78776f', '#6d7565'];
  for (const b of data.context) {
    const low = Math.min(...b.poly.map(p => ground(...p))), C = cx.get('concrete'), home = b.roof > 0, pick = a => col(a[Math.floor(cr()*a.length)]), wall = home ? pick(WALL) : pick(['#aba8a1', '#96948f', '#b9b6b0', '#a49d91', '#8b8d8e']), top = b.h + low, roof = home ? pick(CLAY) : pick(FLAT);
    C.walls(b.poly, low - .3, top + (home ? 0 : .5), wall); if (!home || b.poly.length > 8) { C.walls(b.poly, top, top + .5, wall, -1); C.cap(b.poly, [], top + .02, roof); }
    if (home && b.poly.length <= 8) { const s = scaled(b.poly, 0.3), n = b.poly.length; b.poly.forEach((p, i) => { const j = (i+1) % n, q = b.poly[j]; C.quad([p[0],top,-p[1]], [q[0],top,-q[1]], [s[j][0],top+b.roof*1.25,-s[j][1]], [s[i][0],top+b.roof*1.25,-s[i][1]], [0,1,0], roof); }); C.cap(s, [], top + b.roof*1.25, roof); }
    const fl = Math.max(1, Math.round(b.h/3)), g = cx.get('glass'), gap = home ? 2.7 : 3.6, w = home ? 1.05 : 2.3; for (const e of edges(b.poly)) { const n = Math.floor((e.len - .8)/gap); if (n < 1 || n > 40) continue; for (let f = 0; f < fl; f++) for (let k = 0; k < n; k++) { if (cr() < .12) continue; const u = e.len/2 + (k - (n-1)/2)*gap, y = low + f*b.h/fl + .95, h = Math.min(1.45, b.h/fl - 1.2); if (h < .6) continue; g.quad(at(e, u-w/2, .03, y), at(e, u+w/2, .03, y), at(e, u+w/2, .03, y+h), at(e, u-w/2, .03, y+h), [e.n[0], 0, -e.n[1]], col(cr() < .3 ? '#8f8c84' : '#39444a')); } }
  }
  const context = cx.group(mats, 'Umgebung'); context.name = 'Umgebung'; root.add(context);

  // land around the mapped area, with the vineyard hills east and north of the town (shape after an aerial view, simplified)
  { const L = new Kit(), g = L.get('grass'), R = 4600, a = [X0,Y0], b = [X1,Y0], c = [X1,Y1], d = [X0,Y1], q = [[-R,-R],[R,-R],[R,R],[-R,R]], P = p => [p[0], -.12, -p[1]], land = col('#7f8b61'); [[a,b,0,1],[b,c,1,2],[c,d,2,3],[d,a,3,0]].forEach(([u, v, i, k]) => g.quad(P(u), P(v), P(q[k]), P(q[i]), [0,1,0], land));
    const hill = (t, z) => { const w = (c, s) => Math.exp(-Math.pow(((t - c + 540) % 360 - 180)/s, 2)); return Math.max(0, (150*w(62, 24) + 135*w(18, 17) + 120*w(108, 20) + 60*w(330, 26) + 45*w(150, 26) + 38)*(1 + .12*Math.sin(t*.35) + .06*Math.sin(t*1.1)))*Math.sin(Math.PI*Math.min(1, z))**1.2; }, H = (i, j) => { const t = i*3, z = j/8, r = 1700 + 1900*z + 160*Math.sin(t*.09); return [r*Math.sin(t*Math.PI/180), hill(t, z*1.02) - 2, -r*Math.cos(t*Math.PI/180)]; };
    const M = L.get('plants'), hr = rng(8); for (let i = 0; i < 120; i++) for (let j = 0; j < 8; j++) { const k = .9 + hr()*.14; M.quad(H(i,j), H(i+1,j), H(i+1,j+1), H(i,j+1), [0,1,0], (j >= 3 ? col('#50633d') : hr() < .5 ? col('#76854f') : col('#6f7f4a')).multiplyScalar(k)); }
    const o = L.group(mats, 'Umland'); o.children.forEach(k => { k.castShadow = false; }); root.add(o); }

  // campus buildings
  const buildings = new Map(), later = []; let lobby = null;
  for (const b of data.buildings) {
    let st = STYLES[b.style]; const house = HOUSES[b.key], gate = house?.gate ? gateOf(b, house) : null, m = new Kit({ cuts: gate }), r = rng([...b.key].reduce((s, c) => s*31 + c.charCodeAt(0), 0)*991);
    let anchor = centroid(b.poly);
    if (house?.shell) house.shell(m, b, { elevation, rooftop, st, r });
    else if (b.key === 'M' || b.key === 'N') {
      // Three-storey base with an atrium and three more storeys at the southern end of M and the northern end of N.
      const v = headed(m, b, st, r), z0 = v.low;
      const e = edges(v.body)[1], sky = ccwRect(b);      // position and size after the site plan of the architects
      m.get('lit').cap(sky, [], z0 + 1.1, col('#9fbcc0')); m.get('steel').walls(sky, z0, z0 + 1.1, col('#c3c9ca'));
      const [q0, q1, q2, q3] = sky;                      // glazing bars of the atrium roof
      for (let k = 0; k <= 8; k++) { m.get('steel', true).ribbon([lerp(q0, q1, k/8), lerp(q3, q2, k/8)], 0.08, z0 + 1.14, col('#c3c9ca')); m.get('steel', true).ribbon([lerp(q0, q3, k/8), lerp(q1, q2, k/8)], 0.08, z0 + 1.14, col('#c3c9ca')); }
      anchor = centroid(v.head);
    } else if (FACADES[b.key]) { measured(m, b, st, r);
    } else if (b.key === 'OS') { factoryShell(m, b); st = { ...st, gable: 0 };
    } else if (b.style === 'gravity') { lobby = gravity(m, b.poly, b.h, r);
    } else if (b.parts) {
      b.parts.forEach(p => { volume(m, b, p, [], 0, b.levels - 1, st, r, false); volume(m, b, scaled(p, 0.86), [], (b.levels - 1)*b.h, 1, { ...st, shift: 0 }, r, false); balconies(m, p, b.h, b.levels); });
      anchor = lerp([0, 0], b.parts.map(p => centroid(p)).reduce((s, c) => [s[0]+c[0], s[1]+c[1]]), 1/b.parts.length);
    } else { const court = b.key === 'S' || b.key === 'T'; volume(m, b, b.poly, b.holes, 0, b.levels, st, r, !st.gable && !court); if (court) courtRoof(m, b, b.levels*b.h); }
    house?.front?.(m, b);
    if (st.gable) gable(m.get('oldbrick'), b.poly, b.levels*b.h + 0.76, st.gable, st.hollow);
    if (gate && house.bare) { m.cuts = null; for (const k of m.parts.values()) k.cuts = null; } else if (gate) for (const g of gate) doorway(m, g); if (house) { later.push({ b, house, gate, open: m.open }); for (const u of house.units || []) later.push({ b: { key: u.key, poly: u.poly(b) }, house: { ...u, rot: () => house.rot(b), leaves: () => [], build: (k, _, x) => u.build(k, b, x), ...(u.plug ? { plug: k => u.plug(k, b) } : {}) }, gate: [], open: m.open }); }
    const grp = m.group(mats, `${b.key} ${b.name}`); grp.children.forEach(k => { k.userData.key = b.key; });
    if (b.style === 'gravity') grp.position.y = COURT.low;
    grp.userData = { key: b.key }; root.add(grp);
    const height = (FACADES[b.key] || HEADS[b.key])?.top || b.levels*b.h, radius = Math.max(...(b.parts || [b.poly]).flat().map(p => Math.hypot(p[0]-anchor[0], p[1]-anchor[1])));
    buildings.set(b.key, { ...b, height, radius, group: grp, anchor: new THREE.Vector3(anchor[0], height + (st.gable || 0) + 5, -anchor[1]) });
  }

  // bridge over the railway, and the glazed link between S and T
  const bk = new Kit(), br = { wall: bk.get('concrete'), glass: bk.get('glass') }, deck = col('#d9d4ca');
  const crossing = bridge(bk, data);
  void br; void deck; const extra = photographed(bk, data);
  root.add(bk.group(mats, 'Campusbrücke')); const yard = {}; { const yk = new Kit(); Object.assign(yard, shopYard(yk, data)); for (const w of [weipertYard(yk, data), campusGreen(yk), extra]) { for (const k in w) yard[k].push(...w[k]); } pool.floors.push(...yard.floors); pool.walls.push(...yard.walls); for (const [x, y, z] of yard.lamp) lamps.push({ x, y, z, ground: .2, halo: true, colour: '#ffe9c9', power: 16, r: 8 }); root.add(yk.group(mats, 'Straße Läden')); } const vk = new Kit(); street(vk, data); root.add(vk.group(mats, 'Straße'));

  const fk = new Kit(), M = data.buildings.find(b => b.key === 'M'), L = data.buildings.find(b => b.key === 'L');
  const pickEdge = (b, f) => edges(b.poly).filter(e => e.len > 15).sort((p, q) => f(q.n) - f(p.n))[0];
  furniture(fk, pickEdge(M, n => -n[1]), pickEdge(L, n => n[0])); root.add(fk.group(mats, 'Ausstattung'));
  const ok = new Kit(), os = openSpace(ok, data.buildings.find(b => b.key === 'OS')), osIn = ok.group(mats, 'OpenSpace innen'); root.add(osIn);
  const ek = new Kit(); surroundings(ek, data); root.add(ek.group(mats, 'Umfeld'));

  // trees: mapped ones, crowns traced from the aerial photo, and loose planting in mapped scrub outside that photo
  const tk = new Kit(), flat = data.areas.filter(a => a.kind === 'campus'), green = data.areas.filter(a => a.kind === 'grass').map(a => a.poly).concat(data.mounds.map(m => m.poly)), planted = [];
  const trees = (p, s, grate, k = Math.floor(rnd()*3)) => { const z = ground(...p), a = rnd()*6.28, dir = [Math.cos(a), Math.sin(a)]; planted.push(p); tk.put('trunk', [], spot(...p, z, dir, s), { near: 45, far: 700 }); tk.put('crown', [k], spot(...p, z, dir, s), { near: 55, far: 6000, key: 'tree' });
    if (grate && flat.some(a => inPoly(...p, a.poly)) && !green.some(g => inPoly(...p, g))) tk.put('grate', [], spot(...p, z + .048, [Math.cos(PAVING_ANGLE), Math.sin(PAVING_ANGLE)]), { far: 110 }); };
  const pines = (x, y, h) => tk.put('pinetree', [Math.floor(rnd()*2)], spot(x, y, ground(x, y), [Math.cos(x), Math.sin(x)], h/14), { near: 70, far: 6000 }), noPine = p => !PINES.some(q => Math.hypot(p[0]-q[0], p[1]-q[1]) < 5);
  for (const q of data.trees) { const p = q[0] === -19.59 && q[1] === -21.46 ? [-17.3, -19.5] : q; if (noPine(p)) { const big = Math.hypot(p[0] + 79.29, p[1] + 60.75) < 1; trees(p, big ? 2.7 : 1.05 + rnd()*0.5, !big); } }
  const steps = [[-94,-122],[-72,-128],[-62,-98],[-90,-94]], flags = [[-146,-60],[-128,-60],[-124,-82],[-138,-84]], ring = [-187, -59], keep = [[44,-119],[53,-119],[53,-109],[44,-109]], lane = data.bridges.flatMap(b => resample(b.line, 2));
  for (const [cx, cy, w] of [...(data.canopy || []), [56.8, -150.2, 2.9], ...yard.trees]) { const p = cx === -21.2 && cy === -57.3 ? [-19.53, -55.71] : [cx, cy], [x, y] = p;      // one trunk is placed after a photograph
     if (GONE.some(q => Math.hypot(q[0]-x, q[1]-y) < 1.5) || !noPine(p) || inPoly(x, y, GREEN) || CEDARS.some(q => Math.hypot(q[0]-x, q[1]-y) < 3) || inPoly(x, y, steps) || inPoly(x, y, flags) || inPoly(x, y, keep) || Math.hypot(x-65, y+80) < 11 || Math.hypot(x+57.6, y+10) < 5.5) continue; const under = Math.min(...lane.map(q => Math.hypot(q[0]-x, q[1]-y))) < 6, isle = Math.hypot(x - ring[0], y - ring[1]) < 24; if (isle) continue;
    if (isle || under) tk.put('shrub', [Math.floor(rnd()*3)], spot(x, y, ground(x, y) + .05, [Math.cos(x), Math.sin(x)], 1 + rnd()*.6), { near: 45, far: 1500 }); else trees(p, Math.min(2.5, w/1.75)*(.9 + rnd()*.2)); }
  for (const [x, y] of [[-140.5,-49.5],[-139.2,-55.4],[-134.6,-52.2],[-135.6,-57.2],[-131.4,-59.2]]) trees([x, y], 1.2 + rnd()*.25);      // young trees between the letters and building I
  for (const [a, b] of [[15.5, -14.5], [15.5, 18.5], [0, -14], [0, 18], [-13, 17.5]]) trees(toXY(a, b), 0.62 + rnd()*0.12);      // evergreens at both ends of the piers
  for (let i = 0; i < 6; i++) { const u = 8 + i*6.6; trees([COURT.a[0] + COURT.u[0]*u + COURT.n[0]*13.4, COURT.a[1] + COURT.u[1]*u + COURT.n[1]*13.4], 1.35 + rnd()*.3); }      // row along the north side of L
  for (const [x, y, h] of PINES) pines(x, y, h); for (const c of CEDARS) tk.put('cedar', [Math.round(c[2]) % 2], spot(c[0], c[1], cedarBase(c), [Math.cos(c[0]), Math.sin(c[0])], c[2]/12), { near: 90, far: 6000 });
  const photo = [[-95,225],[312,37],[171,-305],[-236,-117]];
  for (const a of data.areas) if (a.kind === 'scrub') {
    const xs = a.poly.map(q => q[0]), ys = a.poly.map(q => q[1]), w = Math.max(...xs)-Math.min(...xs), h = Math.max(...ys)-Math.min(...ys);
    for (let i = 0; i < Math.min(500, w*h/60); i++) { const x = Math.min(...xs)+rnd()*w, y = Math.min(...ys)+rnd()*h; if (inPoly(x, y, a.poly) && !inPoly(x, y, photo) && !planted.some(q => Math.hypot(q[0]-x, q[1]-y) < 4)) rnd() < .5 ? trees([x, y], .7 + rnd()*.7) : tk.put('shrub', [Math.floor(rnd()*3)], spot(x, y, ground(x, y), [Math.cos(i), Math.sin(i)], .9 + rnd()*.8), { near: 45, far: 1500 }); }
  }
  root.add(tk.group(mats, 'Bäume'));
  leaves.push(...os.leaves, lobby.leaves); for (const { b, house, gate } of later) if (house.leaves) leaves.push(...house.leaves(b)); else for (const g of gate || []) { const P = t => [g.m[0] + g.u[0]*t - g.n[0]*.05, g.m[1] + g.u[1]*t - g.n[1]*.05]; leaves.push({ a: P(-g.w/2 + .02), b: P(g.w/2 - .02), z: g.z + .055, h: +(g.h - .07).toFixed(2), room: P(0).map((v, i) => v - g.n[i]*6) }); }
  const doors = (c => leaves.flatMap(l => doorLeaves(l, () => new Kit(), mats, c)))(new Map()); doors.forEach(d => root.add(d.object));
  const walk = walkPlan({ data, canteen, hall, os, lobby, crossing, solids, pool, gates: later.flatMap(l => l.gate || []) }); walk.doors = doors; hall.object = inner; os.object = osIn;
  // Rooms of the other buildings are only drawn when somebody comes near. Until then a pane closes the doorway.
  const ctx = { ...mats }; walk.later = later.map(({ b, house, gate, open }) => { const pk = new Kit(); if (house.plug) house.plug(pk, b); else for (const g of gate || []) { const P = (t, y) => [g.m[0] + g.u[0]*t, y, -(g.m[1] + g.u[1]*t)]; pk.get('glass').quad(P(-g.w/2, g.z), P(g.w/2, g.z), P(g.w/2, g.z + g.h), P(-g.w/2, g.z + g.h), [g.n[0], 0, -g.n[1]], col('#3c4a4c')); } const plug = pk.group(ctx, `${b.key} Glas`); root.add(plug);
    const shell = (b.parts || [b.poly]).flat(), c = [0, 1].map(k => (Math.min(...shell.map(p => p[k])) + Math.max(...shell.map(p => p[k])))/2), room = { key: b.key, name: house.name, sketch: !!house.sketch, note: house.note, views: house.views || [], glass: !!house.plug, mid: c, R: Math.max(...shell.map(p => Math.hypot(p[0]-c[0], p[1]-c[1]))), shell, parts: b.parts || [b.poly], plug, built: null };
    room.build = () => { if (room.built) return room.built; const kit = new Kit({ quiet: true, rot: house.rot ? house.rot(b) : 0 }), r = house.build(kit, b, { open, data, gate }); room.built = Object.assign(r, { key: b.key, sketch: room.sketch, note: room.note, object: kit.group(ctx, `${b.key} innen`) }); if (!opt.apart) root.add(r.object); walk.join(r); return r; }; return room; });
  for (const [x, y] of [JETS[0], JETS[1], JETS[3], JETS[5]]) lamps.push({ x, y, z: .62, colour: '#bdeee0', power: 7, r: 5 });
  for (const { b, house, gate } of later) for (const l of house.leaves ? house.leaves(b) : (gate || []).map(g => ({ a: g.m, b: g.m, n: g.n, z: g.z }))) { const m = lerp(l.a, l.b, .5), n = l.n || (([x, y]) => { const d = Math.hypot(x, y); return [x/d, y/d]; })([m[0] - l.room[0], m[1] - l.room[1]]); lamps.push({ x: m[0] + n[0]*1.3, y: m[1] + n[1]*1.3, z: l.z + 2.75, ground: .05, colour: '#ffe9c9', ...(b.key === 'R' || b.key === 'AL' || b.key === 'RW' ? { power: 60, r: 13 } : { power: 16, r: 5 }) }); }      // light over the entrances
  for (const [l, depth, z, k] of [[lobby.leaves, 4, 3.6, { power: 130, r: 16 }], ...os.leaves.map(l => [l, -1.4, 2.8, { power: 20, r: 6 }])]) { const m = lerp(l.a, l.b, .5), d = Math.hypot(l.room[0] - m[0], l.room[1] - m[1]); lamps.push({ x: m[0] + (l.room[0] - m[0])/d*depth, y: m[1] + (l.room[1] - m[1])/d*depth, z: l.z + z, colour: '#ffe9c9', ...k }); }
  delete mats.mode; delete mats.shared; return { lamps, pool, root, buildings, context, mats, base: data.base, walk };
}
