// Builds the campus as three.js geometry from data/campus.json.
// Used by the viewer (browser) and by tools/export_glb.mjs (Node).
// Data is x = east, y = north; the scene is X = east, Y = up, Z = south.
import * as THREE from 'three';

const STYLES = {
  stone:    { wall: '#a8957f', bay: 3.4, pier: 0.7, band: 1.25 },
  dark:     { wall: '#6b4a3e', bay: 3.0, pier: 0.6, band: 1.3 },
  light:    { wall: '#e6dfd1', bay: 2.7, pier: 0.95, band: 1.35, shift: 0.45 },
  sand:     { wall: '#cbb596', bay: 2.8, pier: 0.8, band: 1.3, shift: 0.4 },
  grey:     { wall: '#a39c94', bay: 2.8, pier: 0.8, band: 1.3, shift: 0.4 },
  concrete: { wall: '#bdb9b1', bay: 3.6, pier: 0.5, band: 1.2 },
  glass:    { wall: '#dfe9ea', bay: 1.5, pier: 0.09, band: 0.32, glass: '#7fa6ad' },
  steel:    { wall: '#8c8f84', bay: 4.2, pier: 0.18, band: 0.5, glass: '#6f8f96' },
  hall:     { wall: '#9b5d47', bay: 4.6, pier: 1.3, band: 1.5, gable: 4.2 },
  retail:   { plain: true, wall: '#d3ccc0', bay: 5.5, pier: 1.3, band: 2.1 },
  tower:    { wall: '#dddad3', bay: 3.2, pier: 0.4, band: 1.1 },
  housing:  { wall: '#e8d9c0', bay: 3.3, pier: 1.3, band: 1.2, shift: 0.3 },
  parking:  { wall: '#c9c7c0', bay: 1.2, pier: 0.1, band: 1.15, glass: '#2b2d2f', unlit: true },
};
const GROUND = {
  ballast: ['#a59a8c', 0.03], dirt: ['#bfa27c', 0.05], campus: ['#cfc6b8', 0.06], asphalt: ['#8f8c88', 0.09],
  grass: ['#8fa65f', 0.12], scrub: ['#7d9455', 0.12], pitch: ['#b5744f', 0.13], platform: ['#b9b4ab', 0.5], water: ['#5fa3b5', 0.3], river: ['#6f9fae', 0.14],
};

function rng(seed) {            // small seeded generator, so every build is identical
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

class Mesher {                  // collects coloured faces into one BufferGeometry
  constructor() { this.p = []; this.n = []; this.c = []; }
  tri(a, b, c, up, col) {       // `up` = the side the face should be seen from
    const u = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], v = [c[0]-a[0], c[1]-a[1], c[2]-a[2]];
    let n = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
    const len = Math.hypot(...n); if (len < 1e-7) return;
    n = n.map(k => k / len);
    if (n[0]*up[0]+n[1]*up[1]+n[2]*up[2] < 0) { [b, c] = [c, b]; n = n.map(k => -k); }
    this.p.push(...a, ...b, ...c); this.n.push(...n, ...n, ...n);
    for (let i = 0; i < 3; i++) this.c.push(col.r, col.g, col.b);
  }
  quad(a, b, c, d, up, col) { this.tri(a, b, c, up, col); this.tri(a, c, d, up, col); }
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
  box(e, u0, u1, y0, y1, d0, d1, col) {       // box laid along edge e, d = distance outwards
    const P = (u, d, y) => at(e, u, d, y), N = [e.n[0], 0, -e.n[1]], U = [e.u[0], 0, -e.u[1]], neg = v => v.map(k => -k);
    this.quad(P(u0,d1,y0), P(u1,d1,y0), P(u1,d1,y1), P(u0,d1,y1), N, col);
    this.quad(P(u0,d0,y0), P(u1,d0,y0), P(u1,d0,y1), P(u0,d0,y1), neg(N), col);
    this.quad(P(u0,d0,y1), P(u1,d0,y1), P(u1,d1,y1), P(u0,d1,y1), [0,1,0], col);
    this.quad(P(u0,d0,y0), P(u1,d0,y0), P(u1,d1,y0), P(u0,d1,y0), [0,-1,0], col);
    this.quad(P(u0,d0,y0), P(u0,d1,y0), P(u0,d1,y1), P(u0,d0,y1), neg(U), col);
    this.quad(P(u1,d0,y0), P(u1,d1,y0), P(u1,d1,y1), P(u1,d0,y1), U, col);
  }
  ribbon(line, w, y, col, side = 0) {         // flat strip along a polyline, `side` shifts it sideways
    const off = offset(line, side + w/2), of2 = offset(line, side - w/2);
    for (let i = 0; i + 1 < line.length; i++) this.quad(...[off[i], off[i+1], of2[i+1], of2[i]].map(q => [q[0], y, -q[1]]), [0,1,0], col);
  }
  mesh(mat, name) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    const m = new THREE.Mesh(g, mat); m.name = name; m.castShadow = m.receiveShadow = true; return m;
  }
}
const at = (e, u, d, y) => [e.a[0] + e.u[0]*u + e.n[0]*d, y, -(e.a[1] + e.u[1]*u + e.n[1]*d)];
function edges(poly) {
  return poly.map((a, i) => { const b = poly[(i+1) % poly.length], len = Math.hypot(b[0]-a[0], b[1]-a[1]);
    const u = [(b[0]-a[0])/len, (b[1]-a[1])/len]; return { a, b, len, u, n: [u[1], -u[0]] }; }).filter(e => e.len > 0.05);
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
  return {
    wall: std('wall'), ground: std('ground', { roughness: 1 }), context: std('context'), plants: std('plants', { flatShading: true }),
    glass: std('glass', { roughness: 0.18, metalness: 0.35 }),
    lit: std('glass-lit', { roughness: 0.25, metalness: 0.2, emissive: new THREE.Color('#ffc774'), emissiveIntensity: 0 }),
  };
}

// One volume with a real relief facade: dark core, glass panes, protruding bands and piers.
function volume(m, b, poly, holes, y0, levels, st, rnd, roofPlant = true) {
  const wall = new THREE.Color(st.wall), core = new THREE.Color('#33353a'), roof = new THREE.Color('#aba69d'), D = 0.32;
  const top = y0 + levels*b.h, glass = new THREE.Color(st.glass || '#4d6169'), tmp = new THREE.Color();
  m.wall.prism(poly, holes, y0, top, core, roof);
  const face = (e, sgn) => {
    const n = Math.max(1, Math.round(e.len / st.bay)), w = e.len / n, d = v => v*sgn;
    const bx = (u0, u1, a, z, o0, o1, col) => m.wall.box(e, u0, u1, a, z, Math.min(d(o0), d(o1)), Math.max(d(o0), d(o1)), col);
    for (let f = 0; f <= levels; f++) {                 // storey bands; the last one is the parapet
      const y = y0 + f*b.h, last = f === levels;
      if (f === 0) { y0 ? bx(-D, e.len + D, y - st.band/2, y + 0.75, 0, D + 0.01, wall) : bx(0, e.len, 0, 0.35, 0, D, tmp.copy(wall).multiplyScalar(0.7)); continue; }
      bx(-D, e.len + D, y - st.band/2, last ? y + 0.75 : y + st.band/2, last ? -0.25 : 0, D, wall);
    }
    for (let f = 0; f < levels; f++) {
      const lo = y0 + f*b.h + (f ? st.band/2 : 0.35), hi = y0 + (f+1)*b.h - st.band/2, ground = f === 0 && y0 === 0;
      for (let i = 0; i < n; i++) {
        const jitter = st.shift && !ground && rnd() < st.shift, pw = ground ? Math.min(st.pier, 0.5) : st.pier;
        bx(i*w - pw/2, i*w + pw/2, lo, hi, 0, D, wall);
        if (jitter) { const s = i*w + (rnd() < 0.5 ? pw/2 : w*0.62 - pw/2);      // closed panel narrows the window
          bx(s, s + w*0.38, lo, hi, 0, D - 0.04, tmp.copy(wall).multiplyScalar(0.93)); }
        const pane = !st.unlit && rnd() < (st.glass ? 0.55 : 0.4) ? m.lit : m.glass;
        const k = 0.85 + rnd()*0.35, q = (u, y) => at(e, u, d(0.04), y);
        pane.quad(q(i*w, lo), q(i*w+w, lo), q(i*w+w, hi), q(i*w, hi), [e.n[0]*sgn, 0, -e.n[1]*sgn], tmp.copy(glass).multiplyScalar(k));
      }
      bx(e.len - st.pier/2, e.len + st.pier/2, lo, hi, 0, D, wall);
    }
  };
  edges(poly).forEach(e => face(e, 1)); holes.forEach(h => edges(h).forEach(e => face(e, -1)));
  if (roofPlant && !holes.length && !st.unlit && !st.plain) {                      // plant room, simplified
    const s = scaled(poly, 0.36); m.wall.prism(s, [], top, top + 2.2, new THREE.Color('#8d8a85'), new THREE.Color('#9b9892'));
  }
}

// Pitched roof over the long rectangular part of a hall.
function gable(m, poly, y, rise) {
  const [e, f] = edges(poly).sort((a, b) => b.len - a.len), c = new THREE.Color('#7c5145');
  const along = p => (p[0]-e.a[0])*e.u[0] + (p[1]-e.a[1])*e.u[1], [t0, t1] = [along(f.a), along(f.b)].sort((a, b) => a - b);
  const from = Math.max(0, t0), to = Math.min(e.len, t1), w = Math.abs((f.a[0]-e.a[0])*e.n[0] + (f.a[1]-e.a[1])*e.n[1]), o = 0.4;
  const P = (u, d, h) => at(e, u, d, h), r0 = P(from, -w/2, y+rise), r1 = P(to, -w/2, y+rise);
  const a = P(from, o, y), b = P(to, o, y), g = P(from, -w-o, y), h = P(to, -w-o, y);
  m.quad(a, b, r1, r0, [e.n[0], 1, -e.n[1]], c); m.quad(g, h, r1, r0, [-e.n[0], 1, e.n[1]], c);
  m.tri(a, g, r0, [-e.u[0], 0, e.u[1]], c); m.tri(b, h, r1, [e.u[0], 0, -e.u[1]], c);
}

function mound(g, poly, h) {
  const c = centroid(poly), N = 9, a = new THREE.Color('#8aa65a'), b = new THREE.Color('#a4bd70');
  const ringAt = i => { const t = i/N; return scaled(poly, 1 - t, c).map(q => [q[0], 0.1 + h*(0.5 - 0.5*Math.cos(Math.PI*t)), -q[1]]); };
  for (let i = 0; i < N; i++) { const r = ringAt(i), s = ringAt(i+1), col = a.clone().lerp(b, i/N);
    r.forEach((p, k) => { const j = (k+1) % r.length; g.quad(p, r[j], s[j], s[k], [0,1,0], col); }); }
}

function tree(m, x, y, s, rnd, pine) {
  const trunk = new THREE.Color('#6d5644'), leaf = new THREE.Color(pine ? '#4f6f4a' : ['#7f9a4d', '#90a857', '#6f8d49'][Math.floor(rnd()*3)]);
  const ring = (r, h, n = 6) => Array.from({ length: n }, (_, i) => [x + r*Math.cos(i*2*Math.PI/n), h, -y + r*Math.sin(i*2*Math.PI/n)]);
  const loft = (A, B, col) => A.forEach((p, i) => { const j = (i+1) % A.length, mid = [(p[0]+A[j][0])/2 - x, 0.2, (p[2]+A[j][2])/2 + y];
    m.quad(p, A[j], B[j], B[i], mid, col); });
  loft(ring(0.16*s, 0), ring(0.12*s, 2.2*s), trunk);
  const prof = pine ? [[0.2,1.6],[1.7,2],[1.1,4],[1.3,4.2],[0.6,6.2],[0.05,8]] : [[0.3,1.9],[1.7,2.6],[2.1,3.9],[1.6,5.2],[0.6,6]];
  for (let i = 0; i + 1 < prof.length; i++) loft(ring(prof[i][0]*s, prof[i][1]*s, 7), ring(prof[i+1][0]*s, prof[i+1][1]*s, 7), leaf.clone().multiplyScalar(0.86 + i*0.06));
  const t = prof.at(-1), R = ring(t[0]*s, t[1]*s, 7); R.forEach((p, i) => m.tri(p, R[(i+1)%7], [x, t[1]*s+0.1, -y], [0,1,0], leaf));
}

export function buildCampus(data, mats = makeMaterials()) {
  const root = new THREE.Group(); root.name = 'Bildungscampus Heilbronn';
  const col = c => new THREE.Color(c), [X0, X1, Y0, Y1] = data.base, rnd = rng(74076);

  // ground, streets, tracks
  const g = new Mesher();
  g.prism([[X0,Y0],[X1,Y0],[X1,Y1],[X0,Y1]], [], -5, 0, col('#8c4a36'), col('#d6cdbf'));
  for (const a of data.areas) { const [c, y] = GROUND[a.kind]; a.kind === 'platform' || a.kind === 'water' ? g.prism(a.poly, [], 0, y, col(c)) : g.cap(a.poly, [], y, col(c)); }
  for (const r of data.roads) if (r.kind === 'road') g.ribbon(r.line, r.w, 0.16, col('#96928d'));
  for (const r of data.roads) if (r.kind === 'path') g.ribbon(r.line, r.w, 0.2, col('#ddd5c8'));
  for (const r of data.rails) {
    if (r.kind === 'rail') g.ribbon(r.line, 3, 0.24, col('#8d8175'));
    for (const s of [-0.72, 0.72]) g.ribbon(r.line, 0.16, 0.34, col('#5b5652'), s);
  }
  data.mounds.forEach(q => mound(g, q.poly, q.h));
  data.benches.forEach(q => g.prism(q, [], 0.1, 0.55, col('#c08a5a')));
  root.add(g.mesh(mats.ground, 'Gelände'));

  // surrounding city, plain volumes
  const cx = new Mesher(), white = col('#e4ddd1'), roofC = col('#d2c8ba');
  for (const b of data.context) {
    cx.prism(b.poly, [], 0, b.h, white, roofC);
    if (b.roof && b.poly.length <= 8) { const s = scaled(b.poly, 0.4);
      edges(b.poly).length === b.poly.length && b.poly.forEach((p, i) => { const j = (i+1) % b.poly.length;
        cx.quad([p[0],b.h,-p[1]], [b.poly[j][0],b.h,-b.poly[j][1]], [s[j][0],b.h+b.roof,-s[j][1]], [s[i][0],b.h+b.roof,-s[i][1]], [0,1,0], roofC); });
      cx.cap(s, [], b.h + b.roof, roofC); }
  }
  const context = cx.mesh(mats.context, 'Umgebung'); root.add(context);

  // campus buildings
  const buildings = new Map();
  for (const b of data.buildings) {
    const m = { wall: new Mesher(), glass: new Mesher(), lit: new Mesher() }, st = STYLES[b.style], r = rng([...b.key].reduce((s, c) => s*31 + c.charCodeAt(0), 0)*991);
    let anchor = centroid(b.poly);
    if (b.key === 'M' || b.key === 'N') {
      // Three-storey base with an atrium, three more storeys on the southern part.
      // M: OSM maps the raised part (a third of the length). N: half the length is an assumption.
      const p = b.poly, n = p.length, k = b.key === 'M' ? 0.33 : 0.48;
      const i = p.map((q, j) => q[1] + p[(j+1)%n][1]).reduce((best, y, j, all) => y < all[best] ? j : best, 0);
      const A = p[i], B = p[(i+1)%n], south = [A, B, lerp(B, p[(i+2)%n], k), lerp(A, p[(i+n-1)%n], k)];
      volume(m, b, b.poly, b.holes, 0, 3, st, r, false);
      volume(m, b, south, [], 3*b.h, b.levels - 3, st, r);
      const c = centroid(b.poly), s = centroid(south), far = [2*c[0]-s[0], 2*c[1]-s[1]];
      const sky = scaled(south, 0.42, s).map(q => [q[0]-s[0]+far[0], q[1]-s[1]+far[1]]);
      m.lit.prism(sky, [], 3*b.h, 3*b.h + 1.1, col('#9fbcc0'));
      anchor = s;
    } else if (b.style === 'steel') {
      // Staggered storeys with planted terraces. That the levels are offset is documented; the
      // offsets below are a schematic arrangement of our own inside the mapped footprint.
      const [A, B, C, E] = b.poly, at2 = (u, v) => lerp(lerp(A, B, u), lerp(E, C, u), v);
      const box = ([u0, u1, v0, v1]) => [at2(u0, v0), at2(u1, v0), at2(u1, v1), at2(u0, v1)];
      const steps = [[.08, .92, .1, .9], [0, .84, .06, 1], [.14, 1, 0, .86], [.05, .8, .12, .92]], per = b.levels / steps.length;
      steps.forEach((s, i) => {
        const p = box(s), y = i*per*b.h; volume(m, b, p, [], y, per, st, r, i === steps.length - 1);
        if (!i) return;
        m.wall.cap(p, [], y, col('#b99d78'), -1);                                      // timber soffit
        const q = steps[i-1], beds = [];                                              // planting on the roof left free below
        if (s[0] > q[0]) beds.push([q[0]+.02, s[0]-.03, q[2]+.05, q[3]-.05]);
        if (s[1] < q[1]) beds.push([s[1]+.03, q[1]-.02, q[2]+.05, q[3]-.05]);
        for (const d of beds) if (d[1] - d[0] > .02) m.wall.prism(box(d), [], y, y + 0.7, col('#86a058'));
      });
    } else if (b.parts) {
      b.parts.forEach(p => volume(m, b, p, [], 0, b.levels, st, r, false));
      anchor = lerp([0, 0], b.parts.map(p => centroid(p)).reduce((s, c) => [s[0]+c[0], s[1]+c[1]]), 1/b.parts.length);
    } else volume(m, b, b.poly, b.holes, 0, b.levels, st, r, !st.gable);
    if (st.gable) gable(m.wall, b.poly, b.levels*b.h + 0.76, st.gable);
    const grp = new THREE.Group(); grp.name = `${b.key} ${b.name}`;
    grp.add(m.wall.mesh(mats.wall, `${b.key} wall`), m.glass.mesh(mats.glass, `${b.key} glass`), m.lit.mesh(mats.lit, `${b.key} glass-lit`));
    grp.children.forEach(k => { k.userData.key = b.key; if (!k.geometry.attributes.position.count) grp.remove(k); });
    grp.userData = { key: b.key }; root.add(grp);
    const height = b.levels*b.h, radius = Math.max(...(b.parts || [b.poly]).flat().map(p => Math.hypot(p[0]-anchor[0], p[1]-anchor[1])));
    buildings.set(b.key, { ...b, height, radius, group: grp, anchor: new THREE.Vector3(anchor[0], height + (st.gable || 0) + 5, -anchor[1]) });
  }

  // footbridge over the railway, its stairs, and the glazed link between S and T
  const br = { wall: new Mesher(), glass: new Mesher() }, H = 6.2, deck = col('#d9d4ca'), rail = col('#9fb4b8');
  const strip = (line, w, yOf) => { const L = offset(line, w/2), R = offset(line, -w/2), P = (q, y) => [q[0], y, -q[1]];
    for (let i = 0; i + 1 < line.length; i++) { const a = yOf(i), b = yOf(i+1), t = 0.55;
      br.wall.quad(P(L[i],a), P(L[i+1],b), P(R[i+1],b), P(R[i],a), [0,1,0], deck);
      br.wall.quad(P(L[i],a-t), P(L[i+1],b-t), P(R[i+1],b-t), P(R[i],a-t), [0,-1,0], deck);
      for (const [S, k] of [[L, 1], [R, -1]]) { const n = [(L[i][0]-R[i][0])*k, 0, -(L[i][1]-R[i][1])*k];
        br.wall.quad(P(S[i],a-t), P(S[i+1],b-t), P(S[i+1],b), P(S[i],a), n, deck);
        for (const s of [1, -1]) br.glass.quad(P(S[i],a), P(S[i+1],b), P(S[i+1],b+1.15), P(S[i],a+1.15), n.map(v => v*s), rail); } } };
  const main = data.bridges.filter(b => b.kind === 'footway').sort((a, b) => b.line.length - a.line.length)[0].line;
  for (const b of data.bridges) {
    if (b.kind === 'footway') { strip(b.line, b.line === main ? 4.5 : 3, () => H); continue; }
    const dist = p => Math.min(...main.map(q => Math.hypot(p[0]-q[0], p[1]-q[1])));
    let [s, e] = [b.line[0], b.line.at(-1)]; if (dist(s) > dist(e)) [s, e] = [e, s];
    const n = 24, pts = Array.from({ length: n+1 }, (_, i) => lerp(s, e, i/n)); strip(pts, 4, i => H*(1 - i/n) + 0.2);
  }
  for (const i of [1, 5, 9, 12]) { const p = main[Math.min(i, main.length-1)];
    br.wall.prism([[-.4,-.4],[.4,-.4],[.4,.4],[-.4,.4]].map(q => [p[0]+q[0], p[1]+q[1]]), [], 0, H - 0.55, col('#bdb7ac')); }
  const link = [[77,109],[59,116],[58,113],[76,106]];
  br.glass.prism(link, [], 6, 9, col('#86a9b0'), col('#c9c4ba')); br.wall.prism(link, [], 5.7, 6, deck);
  const bg = new THREE.Group(); bg.name = 'Campusbrücke'; bg.add(br.wall.mesh(mats.wall, 'bridge deck'), br.glass.mesh(mats.glass, 'bridge glass')); root.add(bg);

  // mapped trees, plus loose planting inside mapped scrub areas
  const t = new Mesher();
  data.trees.forEach(p => tree(t, p[0], p[1], 0.95 + rnd()*0.4, rnd, false));
  for (const a of data.areas) if (a.kind === 'scrub') {
    const xs = a.poly.map(q => q[0]), ys = a.poly.map(q => q[1]), w = Math.max(...xs)-Math.min(...xs), h = Math.max(...ys)-Math.min(...ys);
    for (let i = 0; i < Math.min(500, w*h/45); i++) { const x = Math.min(...xs)+rnd()*w, y = Math.min(...ys)+rnd()*h; if (inPoly(x, y, a.poly)) tree(t, x, y, 0.45 + rnd()*0.4, rnd, false); }
  }
  root.add(t.mesh(mats.plants, 'Bäume'));
  return { root, buildings, context, mats, base: data.base };
}
