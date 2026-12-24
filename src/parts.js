// Finely modelled parts that occur many times: each shape exists once, every copy only has a matrix.
// Local axes of a part on a facade: X along the wall, Y up, Z outwards. Sizes in metres.
import * as THREE from 'three';
import { triangulate } from './campus.js';
import { DOTS, GLYPH } from './glyphs.js';

const TAU = Math.PI*2, unit = v => { const l = Math.hypot(...v) || 1; return v.map(q => q/l); };
const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]], cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
export const hex = c => new THREE.Color(c);

// Smooth face: every corner has its own normal.
export function smooth(m, P, N, T, c) {
  const base = m.p.length/3, n = cross(sub(P[1], P[0]), sub(P[2], P[0])), a = n[0]*N[0][0]+n[1]*N[0][1]+n[2]*N[0][2], q = Math.hypot(...n) < 1e-10 ? cross(sub(P[2], P[0]), sub(P[3], P[0])) : n, flip = (Math.hypot(...n) < 1e-10 ? q[0]*N[0][0]+q[1]*N[0][1]+q[2]*N[0][2] : a) < 0;
  P.forEach((p, i) => { m.p.push(...p); m.n.push(...N[i]); m.t.push(...T[i]); m.c.push(c.r, c.g, c.b); });
  for (let k = 2; k < P.length; k++) m.i.push(base, base + (flip ? k : k-1), base + (flip ? k-1 : k));
}
export function lathe(m, prof, n, c, x = 0, z = 0) {        // round part; profile [radius, height] from bottom to top
  for (let k = 0; k + 1 < prof.length; k++) { const [r0, y0] = prof[k], [r1, y1] = prof[k+1], l = Math.hypot(r1-r0, y1-y0) || 1, a = (y1-y0)/l, b = (r0-r1)/l;
    for (let i = 0; i < n; i++) { const t0 = i*TAU/n, t1 = (i+1)*TAU/n, P = (r, t, y) => [x + r*Math.cos(t), y, z + r*Math.sin(t)], N = t => [a*Math.cos(t), b, a*Math.sin(t)], R = Math.max(r0, r1);
      smooth(m, [P(r0, t0, y0), P(r0, t1, y0), P(r1, t1, y1), P(r1, t0, y1)], [N(t0), N(t1), N(t1), N(t0)], [[t0*R, y0], [t1*R, y0], [t1*R, y1], [t0*R, y1]], c); } }
}
export function pipe(m, pts, r, n, c, caps = true) {        // round tube along a polyline, mitred at the bends
  let ref = null, s = 0; const rings = pts.map((p, i) => {
    const d = unit(i === 0 ? sub(pts[1], p) : i === pts.length-1 ? sub(p, pts[i-1]) : unit(sub(p, pts[i-1])).map((v, k) => v + unit(sub(pts[i+1], p))[k]));
    const h = ref || (Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]), a = unit(cross(cross(d, h), d)), b = cross(d, a); ref = a; if (i) s += Math.hypot(...sub(p, pts[i-1]));
    return { p, d, s, v: Array.from({ length: n+1 }, (_, k) => { const t = k*TAU/n, q = a.map((w, j) => w*Math.cos(t) + b[j]*Math.sin(t)); return [q, p.map((w, j) => w + q[j]*r), t*r]; }) }; });
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < n; k++) { const A = rings[i], B = rings[i+1], q = [A.v[k], A.v[k+1], B.v[k+1], B.v[k]];
    smooth(m, q.map(v => v[1]), q.map(v => v[0]), [[A.v[k][2], A.s], [A.v[k+1][2], A.s], [A.v[k+1][2], B.s], [A.v[k][2], B.s]], c); }
  if (caps) for (const [R, g] of [[rings[0], -1], [rings.at(-1), 1]]) m.add(R.v.slice(0, n).map(v => v[1]), R.d.map(v => v*g), c);
}
export function sheet(m, F, nu, nv, c, size = [1, 1]) {     // curved surface F(u, v), smooth normals
  const e = 1e-3, N = (u, v) => unit(cross(sub(F(u+e, v), F(u-e, v)), sub(F(u, v+e), F(u, v-e)))), V = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = i/nu, v = j/nv; V.push([F(u, v), N(u, v), [u*size[0], v*size[1]]]); }
  const base = m.p.length/3; for (const [p, n, t] of V) { m.p.push(...p); m.n.push(...n); m.t.push(...t); const g = typeof c === 'function' ? c(t[0]/size[0], t[1]/size[1]) : c; m.c.push(g.r, g.g, g.b); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = base + i*(nv+1) + j, b = a + nv + 1; m.i.push(a, b, b+1, a, b+1, a+1); }
}
export function block(m, x0, x1, y0, y1, z0, z1, r, c, skip = '') {      // box with chamfered edges; skip b(ottom) or k (back)
  const X = [x0, x1], Y = [y0, y1], Z = [z0, z1], g = [-1, 1], q = (i, j, k, ax) => [X[i] - (ax === 0 ? 0 : g[i]*r), Y[j] - (ax === 1 ? 0 : g[j]*r), Z[k] - (ax === 2 ? 0 : g[k]*r)];
  for (const s of [0, 1]) {
    m.quad(q(s,0,0,0), q(s,1,0,0), q(s,1,1,0), q(s,0,1,0), [g[s],0,0], c);
    if (s || !skip.includes('b')) m.quad(q(0,s,0,1), q(1,s,0,1), q(1,s,1,1), q(0,s,1,1), [0,g[s],0], c);
    if (s || !skip.includes('k')) m.quad(q(0,0,s,2), q(1,0,s,2), q(1,1,s,2), q(0,1,s,2), [0,0,g[s]], c);
  }
  for (const a of [0, 1]) for (const b of [0, 1]) {
    if (!(skip.includes('b') && !a)) m.quad(q(0,a,b,1), q(1,a,b,1), q(1,a,b,2), q(0,a,b,2), [0,g[a],g[b]], c);
    m.quad(q(a,0,b,0), q(a,1,b,0), q(a,1,b,2), q(a,0,b,2), [g[a],0,g[b]], c); if (!(skip.includes('b') && !b)) m.quad(q(a,b,0,0), q(a,b,1,0), q(a,b,1,1), q(a,b,0,1), [g[a],g[b],0], c);
    for (const k of [0, 1]) m.tri(q(a,b,k,0), q(a,b,k,1), q(a,b,k,2), [g[a],g[b],g[k]], c);
  }
}
export function frameRing(m, w, h, prof, x = 0, y = 0) {    // mitred frame: profile of [inset, depth, colour] from the outside in
  const C = (i, d) => [[i,i],[w-i,i],[w-i,h-i],[i,h-i]].map(q => [x + q[0], y + q[1], d]), S = [[0,1],[-1,0],[0,-1],[1,0]];
  for (let k = 0; k + 1 < prof.length; k++) { const [i0, d0] = prof[k], [i1, d1, c] = prof[k+1], A = C(i0, d0), B = C(i1, d1), l = Math.hypot(i1-i0, d1-d0), ni = -(d1-d0)/l, nd = (i1-i0)/l;
    for (let s = 0; s < 4; s++) { const t = (s+1)%4; m.quad(A[s], A[t], B[t], B[s], [S[s][0]*ni, S[s][1]*ni, nd], c); } }
}
export function extrude(m, prof, c, x0 = 0, x1 = 1) {       // bar along X; convex profile [y, z], counted so that the outside is on its right
  const cy = prof.reduce((s, p) => s + p[0], 0)/prof.length, cz = prof.reduce((s, p) => s + p[1], 0)/prof.length;
  prof.forEach((p, i) => { const q = prof[(i+1) % prof.length], n = [0, -(q[1]-p[1]), q[0]-p[0]], g = n[1]*((p[0]+q[0])/2-cy) + n[2]*((p[1]+q[1])/2-cz) < 0 ? -1 : 1;
    m.quad([x0, ...p], [x1, ...p], [x1, ...q], [x0, ...q], n.map(v => v*g), c); });
  m.add(prof.map(p => [x0, ...p]), [-1,0,0], c); m.add(prof.map(p => [x1, ...p]), [1,0,0], c);
}
// A Mesher front that takes local facade coordinates [along, up, out] of edge frame e.
export function local(m, e) { const P = q => [e.a[0] + e.u[0]*q[0] + e.n[0]*q[2], q[1], -(e.a[1] + e.u[1]*q[0] + e.n[1]*q[2])], N = n => [e.u[0]*n[0] + e.n[0]*n[2], n[1], -(e.u[1]*n[0] + e.n[1]*n[2])];
  return { add: (q, n, c) => m.add(q.map(P), N(n), c), quad: (a, b, c, d, n, k) => m.quad(P(a), P(b), P(c), P(d), N(n), k), tri: (a, b, c, n, k) => m.tri(P(a), P(b), P(c), N(n), k) }; }
const bolt = (m, x, y, z, r, c, up) => {                    // hexagon head with washer, on a wall (Z) or on the ground (Y)
  const R = (k, d, o = 0) => Array.from({ length: 6 }, (_, i) => { const a = i*Math.PI/3 + o, u = k*Math.cos(a), v = k*Math.sin(a); return up ? [x+u, y+d, z+v] : [x+u, y+v, z+d]; }), A = R(r, 0), B = R(r, r*0.8), n = up ? [0,1,0] : [0,0,1];
  A.forEach((p, i) => { const j = (i+1)%6, d = [(p[0]+A[j][0])/2-x, (p[1]+A[j][1])/2-y, (p[2]+A[j][2])/2-z]; m.quad(p, A[j], B[j], B[i], d, c); }); m.add(B, n, c);
};

// --- placing
export function place(e, u, d, y, { sgn = 1, w = 0, scale = [1, 1, 1] } = {}) {      // on edge frame e; sgn = -1 looks into a courtyard
  const X = [e.u[0]*sgn, 0, -e.u[1]*sgn], Z = [e.n[0]*sgn, 0, -e.n[1]*sgn], v = sgn > 0 ? u : u + w, D = d*sgn;
  return new THREE.Matrix4().makeBasis(new THREE.Vector3(...X).multiplyScalar(scale[0]), new THREE.Vector3(0, scale[1], 0), new THREE.Vector3(...Z).multiplyScalar(scale[2]))
    .setPosition(e.a[0] + e.u[0]*v + e.n[0]*D, y, -(e.a[1] + e.u[1]*v + e.n[1]*D));
}
export const spot = (x, y, z, dir = [1, 0], s = 1) => place({ a: [x, y], u: dir, n: [dir[1], -dir[0]] }, 0, 0, z, { scale: [s, s, s] });
export function span(p, q) {                                // unit part stretched along X from p to q (scene coordinates)
  const d = sub(q, p), l = Math.hypot(...d), X = d.map(v => v/l), Z = unit(cross(X, Math.abs(X[1]) > 0.99 ? [0,0,1] : [0,1,0])), Y = cross(Z, X), V = a => new THREE.Vector3(...a);
  return new THREE.Matrix4().makeBasis(V(X).multiplyScalar(l), V(Y), V(Z)).setPosition(...p);
}

// Lettering on a hanging cloth, read from bottom to top; both sides, so it is mirrored on the back as on a real flag.
function print(m, F, text, ink, fine, lift) {
  let w = 0; for (const ch of text) w += GLYPH[ch][0] + 1.3; const size = Math.min(.62, 27/w), k = size/10; let at = .5 + (w - 1.3)*k/2/3.6;      // text length along v (3.6 m)
  const P = ([x, y], g) => { const u = .5 + (5 - y)*k/1.22, v = at - x*k/3.6, p = F(u, v), e = .004, n = unit(cross(sub(F(u+e, v), F(u-e, v)), sub(F(u, v+e), F(u, v-e)))); return p.map((q, j) => q + n[j]*g*lift); };
  const put = (t, d) => { if (d) { const h = [0,1,2].map(i => t[i].map((v, j) => (v + t[(i+1)%3][j])/2)); for (const q of [[t[0],h[0],h[2]], [h[0],t[1],h[1]], [h[2],h[1],t[2]], h]) put(q, d-1); return; } for (const g of [1, -1]) { const q = t.map(p => P(p, g)), n = cross(sub(q[1], q[0]), sub(q[2], q[0])), z = sub(P(t[0], g), P(t[0], -g)); m.tri(...q, n[0]*z[0]+n[1]*z[1]+n[2]*z[2] < 0 ? n.map(v => -v) : n, ink); } };
  for (const ch of text) { const [cw, ...rings] = GLYPH[ch]; if (rings.length) { const all = rings.flat(); for (const f of triangulate(rings[0], rings.slice(1))) put(f.map(i => all[i]), fine); if (ch === 'Ü') for (const q of DOTS) for (const t of [[0,1,2], [0,2,3]]) put(t.map(i => q[i]), fine); } at -= (cw + 1.3)*k/3.6; }
}
const seeded = v => { let q = v*7919 + 13; return () => (q = (q*16807) % 2147483647)/2147483647; };
const ball = r => { const a = r()*TAU, z = r()*2 - 1, q = Math.sqrt(1 - z*z); return [q*Math.cos(a), z, q*Math.sin(a)]; };
function lump(m, [x, y, z], [a, b, c], colour, nu = 7, nv = 5, jag = 0, r = () => .5) {      // closed ellipsoid, darker below
  const R = Array.from({ length: (nu)*(nv+1) }, () => 1 + jag*(r()-.5)*2), P = (i, j) => { const t = (i%nu)*TAU/nu, f = Math.PI*j/nv, k = R[(i%nu)*(nv+1) + j], s = Math.sin(f); return [s*Math.cos(t), -Math.cos(f), s*Math.sin(t), k]; };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const q = [P(i,j), P(i+1,j), P(i+1,j+1), P(i,j+1)], g = .62 + .5*(j+.5)/nv; smooth(m, q.map(p => [x + p[0]*a*p[3], y + p[1]*b*p[3], z + p[2]*c*p[3]]), q.map(p => unit([p[0]/a, p[1]/b, p[2]/c])), q.map(p => [p[0], p[1]]), colour.clone().multiplyScalar(g)); }
}
function cards(m, c, r, n, size, colour, rnd, squash = 1, tile = 0) {      // cut-out cards of a leaf cluster (tile 0) or pine shoots (1), lit like the lump they cover
  for (let i = 0; i < n; i++) { const d = ball(rnd), k = r*(.7 + rnd()*.3), p = [c[0] + d[0]*k, c[1] + d[1]*k*squash, c[2] + d[2]*k], u = unit(cross(d, ball(rnd))), w = unit(cross(unit([d[0] + (rnd()-.5)*1.2, d[1] + (rnd()-.5)*1.2, d[2] + (rnd()-.5)*1.2]), u)), l = size*(.8 + rnd()*.45)/2, g = (.8 + rnd()*.35)*(.8 + .28*d[1]), q = colour.clone().multiplyScalar(g*1.2), N = unit([d[0], d[1] + .4, d[2]]);
    smooth(m, [[-1,-1],[1,-1],[1,1],[-1,1]].map(([s, t]) => p.map((v, j) => v + u[j]*l*s + w[j]*l*t)), [N, N, N, N], [[0,0],[.5,0],[.5,1],[0,1]].map(([a, b]) => [a + tile*.5, b]), q); }
}
// Broadleaf crown for a tree of about 6 m; pine of 14 m: clumps on real branches from a third of the height upwards.
const crownLumps = seed => { const r = seeded(seed + 3), out = [[0, 4.1, 0, 1.25]]; for (let i = 0; i < 13; i++) { const a = i*2.4 + r(), h = i/12, R = 1.25*Math.sin(Math.PI*(.22 + .68*h)); out.push([R*Math.cos(a), 2.75 + 2.75*h + r()*.3, R*Math.sin(a), .72 + .4*r() - .15*h]); } return out; };
export const pineClumps = seed => { const r = seeded(seed + 40), out = []; for (let i = 0; i < 30; i++) { const h = .34 + .64*Math.pow(i/29, .85), a = i*2.4 + r()*.8, R = 14*(.055 + .15*Math.sin(Math.PI*Math.min(1, (h-.26)/.76)))*(.75 + .5*r()); out.push([R*Math.cos(a), 14*h + r()*.5, R*Math.sin(a), .85 + .55*r()*(1.15 - .5*h)]); } return out; };
const GREEN = ['#6c7c44', '#7a8549', '#5f7342'];

// --- the shapes. Each takes a kit in local axes; `lo` variants are drawn farther away.
const DARK = '#1b1c1e';
export const SHAPES = {
  window: (w, h, c, slim) => k => { const f = hex(c), g = hex(DARK), t = slim ? 0.02 : 0.034, s = slim ? 0 : 0.036;      // fixed frame, sash, glazing gasket
    frameRing(k.get('steel'), w, h, [[0, .03], [0, .112, f], [.005, .118, f], [t-.005, .118, f], [t, .113, f], [t, .096, f], [t+.004, .096, g], ...(s ? [[t+.004, .1, f], [t+.009, .106, f], [t+s-.004, .106, f], [t+s, .1, f], [t+s, .08, f]] : []), [t+s+.009, .074, g], [t+s+.009, .038, g]]); },
  windowLo: (w, h, c, slim) => k => frameRing(k.get('steel'), w, h, [[0, .118], [slim ? .024 : .07, .118, hex(c)], [slim ? .024 : .07, .04, hex(DARK)]]),
  blind: (w, n) => k => { const S = k.get('steel'), P = k.get('paint'), c = hex('#a9adae');      // external blind: curved slats, 75 mm apart, on two cords
    block(P, 0.012, w - .012, -.12, 0, .13, .25, .006, hex('#4a4d50'));
    for (let i = 0; i < n; i++) { const y = -.16 - i*.075, q = [[-.035, .024], [-.012, .014], [.012, -.003], [.035, -.026]]; for (let j = 0; j < 3; j++) for (const g of [1, -1]) S.quad([.02, y - q[j][1] - .0006*g, .19 - q[j][0]], [w-.02, y - q[j][1] - .0006*g, .19 - q[j][0]], [w-.02, y - q[j+1][1] - .0006*g, .19 - q[j+1][0]], [.02, y - q[j+1][1] - .0006*g, .19 - q[j+1][0]], [0, -g, .1], c); }
    const b = -.16 - n*.075; block(S, .02, w - .02, b - .014, b + .006, .165, .215, .004, c); for (const x of [.14, w - .14]) for (const z of [.153, .227]) pipe(P, [[x, -.12, z], [x, b, z]], .0016, 4, hex(DARK), false);
    for (const x of [.016, w - .016]) pipe(P, [[x, -.12, .19], [x, b - .1, .19]], .004, 5, hex(DARK), false); },
  blindLo: (w, n) => k => { k.get('steel').quad([.02, -.02, .2], [w-.02, -.02, .2], [w-.02, -.16-n*.075, .2], [.02, -.16-n*.075, .2], [0,0,1], hex('#85898a')); },
  sill: c => k => extrude(k.get('steel'), [[0, .04], [.034, .04], [.012, .345], [.009, .35], [-.028, .35], [-.03, .346], [-.03, .344]], hex(c)),      // sloping sheet with a drip edge
  coping: (d0, d1, c) => k => { const S = k.get('steel'); extrude(S, [[.006, d0], [.054, d0], [.06, d0+.006], [.046, d1-.006], [.04, d1], [.006, d1]], hex(c)); extrude(S, [[-.05, d1-.012], [.006, d1-.004], [.006, d1], [-.046, d1], [-.05, d1-.004]], hex(c)); },
  rail: (r, c) => k => pipe(k.get('steel'), [[0,0,0], [1,0,0]], r, 12, hex(c)), railLo: (r, c) => k => pipe(k.get('steel'), [[0,0,0], [1,0,0]], r, 4, hex(c)),
  post: (h, c) => k => { const S = k.get('steel'), C = hex(c); lathe(S, [[.055, 0], [.055, .008], [.052, .011], [.024, .011], [.0212, .018], [.0212, h-.045], [.012, h-.04], [.012, h]], 14, C); for (let i = 0; i < 4; i++) bolt(S, .04*Math.cos(i*Math.PI/2+.78), .011, .04*Math.sin(i*Math.PI/2+.78), .0085, C, true); },
  bar: (h, r, c) => k => lathe(k.get('steel'), [[r, 0], [r, h]], 8, hex(c)),
  clamp: () => k => { const S = k.get('steel'); block(S, -.03, .03, 0, .07, -.024, .024, .005, hex('#a9adaf')); bolt(S, 0, .035, .024, .009, hex('#8b8f92')); },
  joint: c => k => { const P = k.get('paint'), q = hex(c); block(P, -.17, .17, -.23, .23, 0, .016, .004, q); for (const x of [-.11, .11]) for (const y of [-.17, -.057, .057, .17]) bolt(P, x, y, .016, .017, q); },
  fin: (h, d0, d1, c) => k => block(k.get('wood'), -.045, .045, 0, h, d0, d1, .007, hex(c)), finLo: (h, d0, d1, c) => k => { const T = k.get('wood'), q = hex(c); T.quad([-.045,0,d1], [.045,0,d1], [.045,h,d1], [-.045,h,d1], [0,0,1], q); for (const s of [-1, 1]) T.quad([.045*s,0,d0], [.045*s,0,d1], [.045*s,h,d1], [.045*s,h,d0], [s,0,0], q); },
  sleeper: () => k => { const C = k.get('concrete'), S = k.get('steel'), c = hex('#b3aca1');      // concrete sleeper: lower in the middle, four rail clips
    for (const s of [-1, 1]) block(C, s < 0 ? -1.3 : .45, s < 0 ? -.45 : 1.3, .02, .105, -.13, .13, .018, c, 'b'); block(C, -.46, .46, .01, .075, -.11, .11, .015, c, 'b');
    for (const x of [-.7525, .7525]) { block(C, x-.09, x+.09, .1, .118, -.085, .085, .004, hex('#4a4744'), 'b'); for (const s of [-1, 1]) { pipe(S, [[x+s*.12, .118, -.04], [x+s*.12, .15, -.03], [x+s*.06, .152, -.012], [x+s*.06, .152, .012], [x+s*.12, .15, .03], [x+s*.12, .118, .04]], .008, 5, hex('#5b4335')); bolt(S, x+s*.1, .118, 0, .018, hex('#5b4335'), true); } } },
  sleeperLo: () => k => { const C = k.get('concrete'), c = hex('#b3aca1'); C.quad([-1.3,.1,-.12], [1.3,.1,-.12], [1.3,.1,.12], [-1.3,.1,.12], [0,1,0], c); for (const s of [-1, 1]) C.quad([-1.3,.01,.12*s], [1.3,.01,.12*s], [1.3,.1,.12*s], [-1.3,.1,.12*s], [0,0,s], c); },
  shade: (w, h) => k => { const m = k.get('shade'); if (m) sheet(m, (u, v) => [(u-.5)*w, 0, (v-.5)*h], 8, 8, (u, v) => { const a = Math.max(0, 1 - Math.hypot((u-.5)*2, (v-.5)*2)), b = 1 - .84*Math.min(1, a*1.25)**1.3; return new THREE.Color(b, b, b); }); },
  // --- canteen
  longtable: () => k => { const P = k.get('paint'), T = k.get('steel'), c = hex('#c9cdce'); block(P, -1.2, 1.2, .715, .745, -.4, .4, .008, hex('#f1f0ec')); block(P, -1.17, 1.17, .69, .715, -.37, .37, .004, hex('#a9876a')); for (const x of [-.82, .82]) { pipe(T, [[x, .04, 0], [x, .69, 0]], .03, 12, c); pipe(T, [[x, .69, -.26], [x, .69, .26]], .014, 8, c); pipe(T, [[x, .012, -.36], [x, .05, -.05], [x, .05, .05], [x, .012, .36]], .016, 8, c); } },
  longtableLo: () => k => { block(k.get('paint'), -1.2, 1.2, .69, .745, -.4, .4, 0, hex('#efeeea'), 'b'); for (const x of [-.82, .82]) block(k.get('paint'), x - .025, x + .025, 0, .69, -.025, .025, 0, hex('#aeb2b3'), 'b'); },
  shellchair: v => k => { const P = k.get('paint'), T = k.get('steel'), q = hex(v), c = hex('#c9cdce'), F = (u, w) => { const a = (u - .5)*2, s = w*.92, x = a*(.23 - .03*Math.max(0, s - .5)) , seat = Math.min(1, s/.5), up = Math.max(0, s - .5)/.42; return [x, .445 + .035*a*a + .02*(1 - seat)*-1 + up*.37*(1 - .12*a*a*up), .2 - seat*.36 - up*.10 + .05*a*a*up*2.2]; };      // one-piece shell with a rounded back
    for (let i = 0; i < 8; i++) for (let j = 0; j < 12; j++) { if (j > 7 && j < 10 && i > 2 && i < 5) continue; const Q = [F(i/8, j/12), F((i+1)/8, j/12), F((i+1)/8, (j+1)/12), F(i/8, (j+1)/12)], a = sub(Q[1], Q[0]), b = sub(Q[3], Q[0]), n = unit(cross(b, a)); for (const g of [1, -1]) P.quad(...Q.map(p => p.map((x, t) => x + n[t]*g*.004)), n.map(x => x*g), q); }
    for (const [x, z] of [[-.17, .13], [.17, .13], [-.17, -.13], [.17, -.13]]) pipe(T, [[x*.7, .42, z*.7], [x*1.18, .005, z*1.45]], .009, 6, c); },
  shellchairLo: v => k => { const P = k.get('paint'), q = hex(v); block(P, -.21, .21, .435, .46, -.17, .2, 0, q); block(P, -.2, .2, .46, .82, -.24, -.2, 0, q, 'b'); for (const [x, z] of [[-.18, .17], [.18, .17], [-.18, -.18], [.18, -.18]]) block(P, x - .01, x + .01, 0, .435, z - .01, z + .01, 0, hex('#a9adad'), 'b'); },
  pebble: v => k => { const r = seeded(v + 21), t = r()*.5 - .25, m = k.get('glow'), c = hex('#fff0d2'), F = (u, w) => { const a = u*TAU, b = (w - .5)*Math.PI, s = 1 + .12*Math.sin(a*2 + v) + .06*Math.sin(b*3 + v); const x = .5*Math.cos(b)*Math.cos(a)*s, y = .27*Math.sin(b)*(1 + .1*Math.cos(a)), z = .4*Math.cos(b)*Math.sin(a)*s; return [x*Math.cos(t) - y*Math.sin(t), x*Math.sin(t) + y*Math.cos(t), z]; }; sheet(m, F, 20, 12, c); },
  downlight: () => k => { const m = k.get('glow'), n = 8, P = Array.from({ length: n }, (_, i) => [.035*Math.cos(i*TAU/n), 0, .035*Math.sin(i*TAU/n)]); for (let i = 1; i + 1 < n; i++) m.tri(P[0], P[i], P[i+1], [0, -1, 0], hex('#ffffff')); },
  disc: v => k => lathe(k.get('paint'), [[0, -.012], [.1, -.012], [.1, .012], [0, .012]], 14, hex(v)),
  // --- OpenSpace
  lattice: h => k => { const P = k.get('paint'), c = hex('#5d5a59'), d = hex('#6c6866'); for (const x of [-.2, .2]) { block(P, x - .012, x + .012, 0, h, -.16, .16, .003, c); for (const z of [-.16, .16]) block(P, Math.min(x, x - Math.sign(x)*.07), Math.max(x, x - Math.sign(x)*.07), 0, h, z - .006, z + .006, .002, c); } for (let y = .5; y < h; y += .62) for (const z of [-.166, .166]) { block(P, -.2, .2, y, y + .24, z - .006, z + .006, .003, d); for (const [a, b] of [[-.16, .05], [.16, .05], [-.16, .19], [.16, .19]]) bolt(P, a, y + b, z + Math.sign(z)*.006, .013, hex('#7d7976')); } block(P, -.3, .3, 0, .03, -.26, .26, .004, d); },
  latticeLo: h => k => block(k.get('paint'), -.2, .2, 0, h, -.16, .16, 0, hex('#5d5a59'), 'b'),
  sofa: v => k => { const F = k.get('fabric'), c = hex(v), d = c.clone().multiplyScalar(.85); block(F, -1.08, 1.08, .22, .44, -.42, .42, .045, c); block(F, -1.08, 1.08, .40, .84, -.44, -.20, .05, d); for (const x of [-.95, .95]) for (const z of [-.33, .33]) { pipe(k.get('paint'), [[x, .012, z], [x, .22, z]], .014, 8, hex('#17181a')); pipe(k.get('paint'), [[x, 0, z], [x, .012, z]], .04, 12, hex('#17181a')); } },
  pouf: v => k => block(k.get('fabric'), -.42, .42, .015, .45, -.24, .24, .05, hex(v)),
  sidetable: (v, r) => k => { const P = k.get('paint'), c = hex(v); lathe(P, [[0, .44], [r, .44], [r, .452], [0, .452]], 40, c); block(P, -r*.78, r*.78, 0, .44, -.006, .006, .002, c); block(P, -.006, .006, 0, .44, -r*.78, r*.78, .002, c); },
  screen: () => k => { const P = k.get('paint'), c = hex('#1a1b1d'); block(P, -.82, .82, 1.0, 1.98, -.03, .03, .008, c); const G = k.get('glow'); G.quad([-.8, 1.02, .032], [.8, 1.02, .032], [.8, 1.96, .032], [-.8, 1.96, .032], [0, 0, 1], hex('#1c4a70')); for (let i = 0; i < 8; i++) { const x = -.74 + (i%2)*.76, y = 1.12 + Math.floor(i/2)*.17; G.quad([x, y, .034], [x + .11, y, .034], [x + .11, y + .12, .034], [x, y + .12, .034], [0, 0, 1], hex('#a9d6ee')); for (let j = 0; j < 3; j++) G.quad([x + .15, y + .09 - j*.04, .034], [x + .62 - j*.09, y + .09 - j*.04, .034], [x + .62 - j*.09, y + .108 - j*.04, .034], [x + .15, y + .108 - j*.04, .034], [0, 0, 1], hex('#8fc3e0')); }
    block(P, -.07, .07, .12, 1.0, -.05, .02, .006, c); for (const x of [-.45, .45]) { block(P, x - .035, x + .035, .07, .12, -.32, .32, .01, c); for (const z of [-.28, .28]) pipe(P, [[x - .02, .035, z], [x + .02, .035, z]], .035, 10, c); } block(P, -.45, .45, .07, .12, -.035, .035, .01, c); },
  hightable: () => k => { const P = k.get('paint'), c = hex('#1f2022'); block(k.get('wood'), -.8, .8, 1.06, 1.09, -.35, .35, .006, hex('#c9ab7e')); for (const x of [-.74, .74]) for (const z of [-.3, .3]) block(P, x - .015, x + .015, 0, 1.06, z - .015, z + .015, .003, c); for (const z of [-.3, .3]) block(P, -.74, .74, .22, .245, z - .012, z + .012, .003, c); for (const [x, z] of [[-.42, -.62], [.42, -.62], [-.42, .62], [.42, .62]]) { lathe(P, [[0, .74], [.17, .74], [.17, .76], [0, .76]], 18, c, x, z); for (let i = 0; i < 4; i++) { const a = i*TAU/4 + .78; pipe(P, [[x + .12*Math.cos(a), .74, z + .12*Math.sin(a)], [x + .2*Math.cos(a), 0, z + .2*Math.sin(a)]], .008, 6, c); } } },
  shelf: () => k => { const P = k.get('paint'), c = hex('#ecebe7'), r = seeded(5); for (const x of [-.7, .7]) for (const z of [-.17, .17]) block(P, x - .015, x + .015, 0, 2.0, z - .015, z + .015, .003, c); for (let i = 0; i < 5; i++) { const y = .14 + i*.42; block(P, -.7, .7, y, y + .02, -.18, .18, .003, c); for (let j = 0; j < 5; j++) if (r() < .8) block(P, -.62 + j*.25, -.44 + j*.25 + r()*.05, y + .02, y + .14 + r()*.14, -.13, .13, .006, hex(['#b8413a', '#e8e6e0', '#d9792b', '#5b7f93', '#cfcabd'][Math.floor(r()*5)])); } },
  board: () => k => { const P = k.get('paint'), c = hex('#26272a'); block(P, -.8, .8, .35, 1.95, -.02, .02, .006, hex('#f2f1ed')); for (const x of [-.82, .82]) { block(P, x - .015, x + .015, .06, 2.0, -.02, .02, .003, c); block(P, x - .025, x + .025, .05, .09, -.3, .3, .006, c); } for (let i = 1; i < 6; i++) block(P, -.8 + i*.267, -.795 + i*.267, .4, 1.9, .02, .022, 0, hex('#9aa0a2')); for (let i = 0; i < 5; i++) block(P, -.74 + i*.31, -.62 + i*.31, 1.78, 1.86, .021, .024, 0, hex(i % 2 ? '#c23b33' : '#3c8a5a')); },
  vine: v => k => { const r = seeded(v + 31), P = k.get('plants'); for (let i = 0; i < 9; i++) { const x = (r() - .5)*.6, z = r()*.18, l = .35 + r()*1.5; pipe(P, [[x, .1, z - .1], [x*1.05, .16, z], [x*1.1, -l*.5, z + .05], [x*1.12 + r()*.08, -l, z + .04]], .006, 3, hex('#4f5b33'), false); for (let j = 0; j < 16; j++) { const t = r(), y = .16 - l*t, a = r()*TAU, s = .05 + r()*.05, q = [x*1.1 + (r() - .5)*.14, y, z + .05 + (r() - .5)*.12], d = [Math.cos(a)*s, -s*.5, Math.sin(a)*s], e = [-Math.sin(a)*s*.5, 0, Math.cos(a)*s*.5]; for (const g of [1, -1]) P.quad(q, [q[0] + d[0]*.5 + e[0], q[1] + d[1]*.4, q[2] + d[2]*.5 + e[2]], [q[0] + d[0], q[1] + d[1], q[2] + d[2]], [q[0] + d[0]*.5 - e[0], q[1] + d[1]*.4, q[2] + d[2]*.5 - e[2]], [0, g, 0], hex(['#4d6b34', '#5f7f3a', '#3f5a30'][Math.floor(r()*3)])); } } },
  vineLo: v => k => { const r = seeded(v + 31), P = k.get('plants'); for (let i = 0; i < 26; i++) { const x = (r() - .5)*.75, y = .15 - r()*r()*1.4, z = r()*.25, s = .1 + r()*.1; for (const g of [1, -1]) P.quad([x - s, y, z], [x + s, y - s*.3, z + .03], [x + s*.8, y - s*1.4, z], [x - s*.6, y - s, z], [0, .2, g], hex(['#4d6b34', '#5f7f3a', '#3f5a30'][i % 3])); } },
  pot: () => k => { const r = seeded(77), P = k.get('plants'); lathe(k.get('paint'), [[.2, 0], [.26, .02], [.3, .5], [.27, .5], [.25, .44], [0, .44]], 24, hex('#2f3032')); for (let i = 0; i < 13; i++) { const a = i*2.4, l = .7 + r()*.5, w = .09, C = [Math.cos(a), Math.sin(a)], F = (u, t) => { const s = (u - .5)*2*w*Math.sin(Math.PI*Math.min(1, t*.9 + .1)), o = l*t; return [C[0]*o*.75 - C[1]*s, .44 + l*(1.35*t - .75*t*t), C[1]*o*.75 + C[0]*s]; }; for (let j = 0; j < 6; j++) for (const g of [1, -1]) P.quad(F(0, j/6), F(1, j/6), F(1, (j+1)/6), F(0, (j+1)/6), [0, g, 0], hex(i % 2 ? '#4f7038' : '#64873f')); } },
  spotmast: () => k => { const P = k.get('paint'), c = hex('#a9a390'), d = hex('#5c5a52'), T = TAU; lathe(P, [[.13, 0], [.13, 3.1], [.085, 3.14], [.08, 9.3], [0, 9.32]], 20, c);      // square lighting: three rings of small floodlights
    for (const y of [7.55, 8.25, 8.95]) for (let i = 0; i < 4; i++) { const a = i*T/4 + .4, x = Math.cos(a), z = Math.sin(a), at = (r, h) => [x*r, y + h, z*r]; pipe(P, [at(.07, 0), at(.34, 0)], .025, 6, c); pipe(P, [at(.34, .1), at(.38, -.02)], .07, 10, d); pipe(P, [at(.38, -.02), at(.45, -.2)], .13, 12, d); pipe(k.get('glow'), [at(.45, -.2), at(.452, -.206)], .115, 12, hex('#e9e6da')); } },
  fingerpost: () => k => { const P = k.get('paint'), c = hex('#33383a'); pipe(P, [[0, 0, 0], [0, 3.42, 0]], .055, 14, c); for (const [y, x0, x1, z] of [[3.2, .05, 1.05, .07], [3.2, -.9, -.05, .07], [2.98, .05, 1.05, .07], [2.98, -.9, -.05, .07], [2.76, -.95, -.05, .07]]) block(P, x0, x1, y - .09, y + .09, z - .012, z + .012, .003, c); for (const [y, s] of [[3.12, 1], [2.84, -1], [2.6, 1]]) block(P, -.012, .012, y - .09, y + .09, s > 0 ? .06 : -.95, s > 0 ? .95 : -.06, .003, c); },
  lamp: () => k => { const P = k.get('paint'), c = hex('#54585b'); lathe(P, [[.16, 0], [.16, .016], [.154, .022], [.09, .022], [.085, .03], [.083, .9], [.079, .912], [.066, .93], [.05, 4.52], [.044, 4.54], [0, 4.545]], 20, c); block(P, -.045, .045, .42, .78, .06, .088, .006, c); bolt(P, 0, .74, .088, .009, hex('#8b8f92'));
    for (let i = 0; i < 4; i++) bolt(k.get('steel'), .125*Math.cos(i*1.5708+.785), .022, .125*Math.sin(i*1.5708+.785), .015, hex('#8b8f92'), true);
    block(P, -.12, .82, 4.5, 4.565, -.12, .12, .016, c); for (let i = 0; i < 9; i++) block(P, .08+i*.07, .1+i*.07, 4.56, 4.59, -.09, .09, .004, c, 'b'); block(k.get('lit'), .1, .74, 4.488, 4.502, -.085, .085, .005, hex('#f2f1ea')); },
  bollard: () => k => { const S = k.get('steel'), c = hex('#a4a8aa'); lathe(S, [[.085, 0], [.085, .008], [.057, .012], [.057, .78], [.053, .784], [.053, .8], [.057, .804], [.057, .885], [.05, .897], [0, .9]], 24, c); },
  grate: () => k => { const S = k.get('steel'), P = k.get('paint'), c = hex('#4b4845'), a = .8;      // pierced tree grate in four quarters
    for (let r = .3; r < a - .03; r += .048) for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const w = .024; if (sx) block(S, Math.min(sx*r, sx*(r+w)), Math.max(sx*r, sx*(r+w)), 0, .028, -r-w, r+w, .003, c, 'b'); else block(S, -r, r, 0, .028, Math.min(sz*r, sz*(r+w)), Math.max(sz*r, sz*(r+w)), .003, c, 'b'); }
    for (const [x0, x1, z0, z1] of [[-.018, .018, .3, a], [-.018, .018, -a, -.3], [.3, a, -.018, .018], [-a, -.3, -.018, .018]]) block(S, x0, x1, .001, .03, z0, z1, .003, c, 'b');
    for (let i = 1; i < 4; i++) for (const s of [-1, 1]) for (const t of [-1, 1]) { block(S, .3 + .2*(i-1), .3 + .2*(i-1) + .018, .0005, .029, Math.min(s*.12*i, s*.12*i + .012), s*.12*i + .02, .002, c, 'b'); block(S, t*.2*i - .009, t*.2*i + .009, .0006, .029, s*(.42 + .1*i) - .05, s*(.42 + .1*i) + .05, .002, c, 'b'); }
    for (const [x0, x1, z0, z1] of [[-a-.03, a+.03, a, a+.03], [-a-.03, a+.03, -a-.03, -a], [a, a+.03, -a, a], [-a-.03, -a, -a, a]]) block(P, x0, x1, -.02, .03, z0, z1, .003, hex('#5d5a56'), 'b');
    k.get('gravel').quad([-a, -.012, -a], [a, -.012, -a], [a, -.012, a], [-a, -.012, a], [0,1,0], hex('#7a6a58')); },
  parasol: c => k => { const T = k.get('fabric'), S = k.get('steel'), W = k.get('wood'), q = hex(c), n = 8, R = 1.62, al = hex('#c3c7c9');      // eight stretched panels, ribs, struts, scalloped valance
    const top = (a, r) => { const t = (a*n/TAU) % 1, sag = Math.sin(Math.PI*((t+1)%1)); return 2.98 - .62*Math.pow(r/R, 1.18) - .055*sag*Math.sin(Math.PI*Math.min(1, r/R*.92)) + .006*Math.sin(a*n*5)*(1 - r/R)*(r/R)*4; }, edge = a => { const t = ((a*n/TAU) % 1 + 1) % 1; return R*Math.cos(Math.PI/n)/Math.cos((t-.5)*TAU/n) - .05*Math.sin(Math.PI*t); };
    const P = (a, r, y) => [r*Math.cos(a), y, r*Math.sin(a)];
    for (let i = 0; i < n; i++) { const A = v => (i+v)*TAU/n; sheet(T, (u, v) => { const a = A(v), r = .1 + (edge(a)-.1)*u; return P(a, r, top(a, r)); }, 9, 10, q, [1.5, 1.2]);
      sheet(T, (u, v) => { const a = A(v), r = edge(a), w = .012*Math.sin(v*TAU*3 + i)*u; return P(a, r + .012*u + w, top(a, r) - u*(.13 + .045*Math.sin(Math.PI*v))); }, 5, 18, q, [.17, 1.2]);
      sheet(T, (u, v) => { const a = A(v), r = .02 + .36*u; return P(a, r, 3.07 - .1*u - .012*Math.sin(Math.PI*v)*u); }, 3, 6, q, [.4, .3]);
      const a = i*TAU/n, e = edge(a); pipe(W, [P(a, .05, 2.9), P(a, e*.5, top(a, e*.5) - .022), P(a, e-.01, top(a, e) - .016)], .0095, 6, hex('#a87950')); pipe(S, [P(a, .045, 2.12), P(a, e*.52, top(a, e*.52) - .03)], .0065, 6, al); }
    lathe(W, [[.024, .1], [.024, 2.98], [.018, 3.08], [.03, 3.1], [.032, 3.13], [.018, 3.165], [0, 3.17]], 16, hex('#a87950')); lathe(S, [[.043, 2.07], [.05, 2.08], [.05, 2.15], [.043, 2.16], [.026, 2.165]], 16, al); lathe(S, [[.045, 2.85], [.045, 2.91], [.026, 2.92]], 16, al);
    pipe(k.get('paint'), [[.055, 2.1, 0], [.05, 1.6, .01], [.034, 1.35, .012]], .003, 5, hex('#e8e4da')); block(k.get('stone'), -.3, .3, 0, .075, -.3, .3, .012, hex('#8f8b86'), 'b'); lathe(S, [[.05, .075], [.046, .08], [.031, .085], [.031, .36], [.026, .365]], 16, al); },
  parasolLo: c => k => { const T = k.get('fabric'), q = hex(c), n = 8, P = (i, r, y) => [r*Math.cos(i*TAU/n), y, r*Math.sin(i*TAU/n)]; for (let i = 0; i < n; i++) { const o = P(i+.5, 1, 0); T.tri(P(i, 1.62, 2.36), P(i+1, 1.62, 2.36), [0, 3.02, 0], [o[0], 2, o[2]], q); T.quad(P(i, 1.62, 2.2), P(i+1, 1.62, 2.2), P(i+1, 1.62, 2.36), P(i, 1.62, 2.36), o, q); } lathe(k.get('wood'), [[.024, 0], [.024, 3]], 5, hex('#a87950')); },
  table: () => k => { const P = k.get('paint'), W = k.get('wood'), c = hex('#4a4d50'), o = hex('#c08a5a'); lathe(P, [[.24, 0], [.24, .012], [.225, .02], [.05, .035], [.034, .06], [.034, .69], [.05, .705], [.16, .712], [.16, .718]], 28, c); lathe(W, [[0, .718], [.404, .718], [.412, .724], [.415, .73], [.415, .74], [.41, .747], [.4, .75], [0, .75]], 40, o); },
  chair: () => k => { const P = k.get('paint'), T = k.get('fabric'), c = hex('#4a4d50'), f = hex('#7c8a83');      // tube frame, stretched seat and back with a slight sag; faces +X
    for (const s of [-.225, .225]) { pipe(P, [[-.24, 0, s*1.03], [-.2, .44, s], [-.255, .62, s], [-.3, .86, s*.93], [-.302, .875, s*.86]], .0105, 8, c); pipe(P, [[-.2, .44, s], [.18, .455, s], [.205, .44, s], [.235, 0, s*1.03]], .0105, 8, c); for (const x of [-.24, .235]) lathe(P, [[.016, 0], [.016, .02], [.011, .022]], 8, hex(DARK), x, s*1.03); }
    pipe(P, [[-.302, .875, -.194], [-.302, .875, .194]], .0105, 8, c); pipe(P, [[.18, .455, -.225], [.18, .455, .225]], .0105, 8, c); pipe(P, [[-.2, .44, -.225], [-.2, .44, .225]], .0105, 8, c);
    const sag = (u, v) => Math.sin(Math.PI*u)*Math.sin(Math.PI*v), fold = (u, v) => .0022*Math.sin(v*38 + 3*u)*Math.sin(Math.PI*u);
    sheet(T, (u, v) => [-.2 + .385*u, .462 - .024*sag(u, v) + fold(u, v), -.225 + .45*v], 12, 16, f, [.4, .45]); sheet(T, (u, v) => [-.232 - .066*u - .03*sag(u, v) + fold(u, v), .53 + .34*u, (-.222 + .444*v)*(1 - .09*u)], 12, 16, f, [.35, .45]); },
  chairLo: () => k => { const P = k.get('paint'), f = hex('#7c8a83'); P.quad([-.2,.46,-.22], [.19,.46,-.22], [.19,.46,.22], [-.2,.46,.22], [0,1,0], f); P.quad([-.24,.54,-.22], [-.24,.54,.22], [-.3,.87,.2], [-.3,.87,-.2], [1,0,0], f); P.quad([-.24,.54,-.22], [-.24,.54,.22], [-.3,.87,.2], [-.3,.87,-.2], [-1,0,0], f); for (const x of [-.22, .22]) for (const z of [-.22, .22]) lathe(P, [[.011, 0], [.011, .45]], 3, hex('#4a4d50'), x, z); },
  hoop: () => k => { const S = k.get('steel'), c = hex('#a4a8aa'), p = [[-.4, 0, 0], [-.4, .62, 0]]; for (let i = 0; i <= 8; i++) { const a = Math.PI - i*Math.PI/8; p.push([a > Math.PI/2 ? -.22 + .18*Math.cos(a) : .22 + .18*Math.cos(a), .62 + .18*Math.sin(a), 0]); } p.push([.4, 0, 0]); pipe(S, p, .024, 14, c, false); pipe(S, [[-.4, .4, 0], [.4, .4, 0]], .011, 8, c); for (const x of [-.4, .4]) lathe(S, [[.06, 0], [.06, .007], [.025, .011]], 16, c, x, 0); },
  deck: c => k => { const W = k.get('wood'), T = k.get('fabric'), o = hex('#c08a5a'), q = hex(c);      // deck chair with a hanging cloth
    const slat = (a, b, z) => { const d = unit(sub([...b, 0], [...a, 0])), n = [-d[1]*.022, d[0]*.022], P = (p, s, w) => [p[0] + n[0]*s, p[1] + n[1]*s, z + w*.013]; for (const [s, w, m, x] of [[1, 0, [n[0], n[1], 0], 0], [-1, 0, [-n[0], -n[1], 0], 0], [0, 1, [0, 0, 1], 1], [0, -1, [0, 0, -1], 1]]) x ? W.quad(P(a, -.9, w), P(b, -.9, w), P(b, .9, w), P(a, .9, w), m, o) : W.quad(P(a, s, -.85), P(b, s, -.85), P(b, s, .85), P(a, s, .85), m, o); for (const w of [-1, 1]) for (const s of [-1, 1]) W.quad(P(a, .9*s, w), P(b, .9*s, w), P(b, s, .85*w), P(a, s, .85*w), [n[0]*s*40, n[1]*s*40, w], o); W.add([P(a, 1, -.85), P(a, 1, .85), P(a, -1, .85), P(a, -1, -.85)], [-d[0], -d[1], 0], o); W.add([P(b, 1, -.85), P(b, 1, .85), P(b, -1, .85), P(b, -1, -.85)], [d[0], d[1], 0], o); };
    for (const z of [-.3, .3]) { slat([.62, .44], [-.62, .03], z); slat([.5, .03], [-.82, 1.02], z*.9); slat([-.45, .74], [-.62, .06], z*1.08); } for (const [x, y] of [[.6, .435], [-.8, 1.0], [-.58, .05], [.47, .06]]) pipe(W, [[x, y, -.31], [x, y, .31]], .013, 10, o);
    const L = [[.6, .449], [.3, .295], [0, .275], [-.3, .42], [-.58, .72], [-.8, 1.014]], at = u => { const t = Math.min(4.999, Math.max(0, u*5)), i = Math.floor(t), f = t-i, g = j => L[Math.max(0, Math.min(5, j))], h = d => .5*((2*g(i)[d]) + (g(i+1)[d]-g(i-1)[d])*f + (2*g(i-1)[d]-5*g(i)[d]+4*g(i+1)[d]-g(i+2)[d])*f*f + (3*g(i)[d]-g(i-1)[d]-3*g(i+1)[d]+g(i+2)[d])*f*f*f); return [h(0), h(1)]; };
    sheet(T, (u, v) => { const [x, y] = at(u), b = Math.sin(Math.PI*Math.min(1, Math.max(0, u))), w = .255 - .02*b, z = (v-.5)*2*w; return [x, y - .035*b*(1 - Math.pow(2*v-1, 2)) + .006*b*Math.sin(v*24 + u*7) + .003*Math.sin(v*51 - u*11)*b, z]; }, 40, 28, q, [1.7, .52]);
    for (const g of [0, 1]) sheet(T, (u, v) => { const [x, y] = at(u), b = Math.sin(Math.PI*Math.min(1, Math.max(0, u))), a = v*TAU; return [x, y + .003*Math.sin(a), (g ? 1 : -1)*(.255 - .02*b) + .005*Math.cos(a)]; }, 24, 6, q, [1.7, .03]); },
  flag: (c, ph, text, ink) => k => { const T = k.get('flag'), q = hex(c), w = 1.25, h = 3.6;      // hoisted banner: held by the mast and the boom, folds deepen towards the free corner
    const F = (u, v) => { const loose = u*(.25 + .75*v), z = .15*loose*Math.sin(v*5.2 + u*3.1 + ph) + .055*Math.pow(Math.max(0, v), .7)*Math.sin(u*9.5 - v*4.2 + ph*1.7) + .014*v*Math.sin(u*27 + v*9 + ph) + .01*Math.sin(Math.PI*u)*Math.sin(v*40)*Math.exp(-v*9); return [.05 + u*w*(1 - .075*v*v - .02*Math.sin(v*6 + ph)), -v*h - .07*u*v - .012*Math.sin(u*Math.PI*6)*Math.exp(-v*30), z]; };
    sheet(T, F, 26, 72, q, [w, h]); const seam = (a, b) => sheet(T, (s, t) => { const p = F(a(s, t), b(s, t)); return [p[0], p[1], p[2] + .0035]; }, a.length ? 3 : 3, 60, q.clone().multiplyScalar(.93), [.03, 3.6]); seam((s) => s*.025, (s, t) => t); seam((s) => 1 - .02*s, (s, t) => t);
    print(T, F, text, hex(ink), 3, .006); const S = k.get('steel'), P = k.get('paint'); for (let i = 0; i < 7; i++) { const y = -.06 - i*.57; const ring = Array.from({ length: 13 }, (_, j) => { const a = j*TAU/12; return [.004 + .052*Math.cos(a), y, .05*Math.sin(a)]; }); pipe(P, ring, .004, 5, hex('#e9e9e6'), false); } pipe(S, [[-.03, .015, 0], [w + .06, .015, 0]], .012, 10, hex('#c9cccd')); },
  flagLo: (c, ph, text, ink) => k => { const T = k.get('flag'), q = hex(c), P = (u, v) => [.05 + u*1.22, -v*3.6, .15*u*v*Math.sin(v*5.2 + u*3.1 + ph)]; for (let i = 0; i < 3; i++) for (let j = 0; j < 8; j++) T.quad(P(i/3, j/8), P((i+1)/3, j/8), P((i+1)/3, (j+1)/8), P(i/3, (j+1)/8), [0,0,1], q); print(T, P, text, hex(ink), 0, .05); },
  mast: () => k => { const S = k.get('steel'), c = hex('#d3d6d7'); lathe(S, [[.17, 0], [.17, .014], [.164, .02], [.085, .02], [.08, .03], [.066, .05], [.06, .3], [.034, 7.62], [.034, 7.68], [.05, 7.7], [.062, 7.74], [.05, 7.79], [0, 7.81]], 24, c); block(k.get('paint'), -.03, .03, .85, 1.2, .045, .07, .005, hex('#8b8f92')); for (let i = 0; i < 6; i++) bolt(S, .13*Math.cos(i*TAU/6), .02, .13*Math.sin(i*TAU/6), .016, hex('#8b8f92'), true); pipe(k.get('paint'), [[0, 1.1, .072], [0, 7.6, .045]], .003, 5, hex('#e9e9e6')); },
  trunk: () => k => { const B = k.get('bark'), c = hex('#aaa296'), T = TAU; lathe(B, [[.13, 0], [.105, .1], [.09, .5], [.083, 1.4], [.078, 2.1], [.065, 3], [.05, 4.2], [.012, 5.4]], 14, c);
    for (let i = 0; i < 11; i++) { const a = i*2.4, y = 2 + i*.27, l = 1.5 - i*.075, P = f => [Math.cos(a + f*.25)*l*f, y + l*(.75*f - .12*f*f), Math.sin(a + f*.25)*l*f]; pipe(B, [P(0), P(.35), P(.7), P(1)], .034 - i*.0016, 6, c); for (const g of [-.7, .8]) { const q = P(.6); pipe(B, [q, [q[0] + Math.cos(a+g)*l*.4, q[1] + l*.32, q[2] + Math.sin(a+g)*l*.4]], .013, 5, c); } } },
  trunkLo: () => k => lathe(k.get('bark'), [[.16, 0], [.11, 2.2], [.02, 5]], 5, hex('#a08d7c')),
  pine: () => k => { const B = k.get('pinebark'), c = hex('#b98a6c'); lathe(B, [[.31, 0], [.25, .012], [.21, .06], [.185, .3], [.165, .6], [.12, .85], [.05, 1]], 16, c); },
  tread: (g, w) => k => block(k.get('concrete'), 0, g + .025, -.27, 0, -w, w, .009, hex('#d5d0c6')),
  pier: (h, a, b, c) => k => { const C = k.get('concrete'), q = hex(c), D = hex('#4c463c'), z = .38, t = .035, W = y => a + (b-a)*y/h;      // tapered, chamfered, with board marks and a centre groove
    for (const g of [1, -1]) { for (const s of [-1, 1]) C.quad([s*.07, 0, g*z], [s*(a-t), 0, g*z], [s*(b-t), h, g*z], [s*.07, h, g*z], [0,0,g], q); C.quad([-.07, 0, g*(z-.05)], [.07, 0, g*(z-.05)], [.07, h, g*(z-.05)], [-.07, h, g*(z-.05)], [0,0,g], D);
      for (const s of [-1, 1]) { C.quad([s*.07, 0, g*z], [s*.07, h, g*z], [s*.07, h, g*(z-.05)], [s*.07, 0, g*(z-.05)], [-s,0,0], D); C.quad([s*(a-t), 0, g*z], [s*a, 0, g*(z-t)], [s*b, h, g*(z-t)], [s*(b-t), h, g*z], [s,0,g], q); }
      for (let i = 1; i < 12; i++) for (const s of [-1, 1]) { const x = s*(.07 + i*.108), y1 = h, w = .006, e = .007; if (Math.abs(x) + .02 > a - t) continue; C.quad([x-w, 0, g*z], [x, 0, g*(z+e)], [x, y1, g*(z+e)], [x-w, y1, g*z], [-1,0,g], q); C.quad([x, 0, g*(z+e)], [x+w, 0, g*z], [x+w, y1, g*z], [x, y1, g*(z+e)], [1,0,g], q); } }
    for (const s of [-1, 1]) C.quad([s*a, 0, -z+t], [s*a, 0, z-t], [s*b, h, z-t], [s*b, h, -z+t], [s,0,0], q); },
  slab: (w, d, h, c) => k => block(k.get('paint'), -w/2, w/2, 0, h, -d/2, d/2, .003, hex(c)),
  pylon: c => k => { const q = hex(c), n = 24, R = x => .24 + .2*Math.pow(Math.sin(Math.PI*(.12 + .8*x)), .8), P = k.get('paint'); for (let i = 0; i < 14; i++) for (let j = 0; j < n; j++) { const V = (x, t) => [x, R(x)*Math.cos(t), R(x)*Math.sin(t)], a = i/14, b = (i+1)/14, t0 = j*TAU/n, t1 = (j+1)*TAU/n, N = t => [0, Math.cos(t), Math.sin(t)]; smooth(P, [V(a,t0), V(a,t1), V(b,t1), V(b,t0)], [N(t0), N(t1), N(t1), N(t0)], [[a*30,t0], [a*30,t1], [b*30,t1], [b*30,t0]], q); } for (const x of [0, 1]) P.add(Array.from({ length: n }, (_, j) => [x, R(x)*Math.cos(j*TAU/n), R(x)*Math.sin(j*TAU/n)]), [x*2-1, 0, 0], q); },
  catenary: () => k => { const S = k.get('steel'), P = k.get('paint'), c = hex('#6f7a70'), H = 8.3, w = y => .24 - .012*y; block(k.get('concrete'), -.45, .45, 0, .35, -.45, .45, .02, hex('#a9a59d'), 'b');      // lattice mast with a cantilever over the track (towards +X)
    for (const x of [-1, 1]) for (const z of [-1, 1]) pipe(P, [[x*w(0), .3, z*w(0)], [x*w(H), H, z*w(H)]], .035, 5, c); for (let i = 0; i < 13; i++) { const a = .35 + i*.61, b = a + .61, f = i % 2 ? 1 : -1; for (const z of [-1, 1]) { pipe(P, [[-f*w(a), a, z*w(a)], [f*w(b), b, z*w(b)]], .014, 4, c, false); pipe(P, [[z*w(a), a, -f*w(a)], [z*w(b), b, f*w(b)]], .014, 4, c, false); } }
    pipe(S, [[.15, 7.35, 0], [3.1, 7.32, 0]], .03, 8, hex('#8f9694')); pipe(S, [[.17, 5.85, 0], [3.1, 7.3, 0]], .035, 8, hex('#8f9694')); pipe(S, [[1.4, 6.45, 0], [3.3, 6.02, 0]], .02, 6, hex('#8f9694')); for (const [x, y] of [[.42, 7.35], [.42, 5.97]]) for (let i = 0; i < 4; i++) lathe(P, [[.03, y-.09], [.085, y-.02], [.085, y+.02], [.03, y+.09]], 10, hex('#6b3f2c'), x + i*.08, 0); },
  catenaryLo: () => k => { const P = k.get('paint'), c = hex('#7d877e'); lathe(P, [[.16, 0], [.1, 8.3]], 4, c); P.quad([0,7.4,0], [3.1,7.4,0], [3.1,7.3,0], [0,7.3,0], [0,0,1], c); P.quad([0,7.4,0], [3.1,7.4,0], [3.1,7.3,0], [0,7.3,0], [0,0,-1], c); },
  streetlamp: () => k => { const P = k.get('paint'), c = hex('#4a4e51'); lathe(P, [[.1, 0], [.095, 1.1], [.075, 1.15], [.05, 8], [0, 8.02]], 14, c); pipe(P, [[0, 7.85, 0], [.5, 8.02, 0], [1.25, 8.1, 0]], .035, 8, c); block(P, 1.1, 1.85, 8.05, 8.13, -.14, .14, .018, c); block(k.get('lit'), 1.2, 1.78, 8.035, 8.05, -.1, .1, .004, hex('#e9e8df')); block(P, -.05, .05, .45, .85, .09, .105, .004, hex('#3c4043')); },
  streetlampLo: () => k => { const P = k.get('paint'), c = hex('#4a4e51'); lathe(P, [[.09, 0], [.05, 8]], 4, c); block(P, 0, 1.85, 8.03, 8.12, -.07, .07, .01, c); },
  signal: () => k => { const P = k.get('paint'), c = hex('#7b8184'), d = hex('#2b2e30'); lathe(P, [[.09, 0], [.07, 5.4], [0, 5.42]], 12, c); pipe(P, [[0, 5.1, 0], [.3, 5.6, 0], [1.2, 5.9, 0], [4.3, 6.05, 0]], .055, 10, c);
    for (const [x, y, z] of [[4.2, 5.35, .12], [.02, 2.3, .22]]) { block(P, x-.16, x+.16, y, y + .95, z-.1, z+.1, .03, d); [['#4a1512', .76], ['#4a3a10', .475], ['#1fae62', .19]].forEach(([q, h]) => { const o = z + .1; pipe(P, [[x, y+h, o-.01], [x, y+h, o+.004]], .1, 14, hex(q)); pipe(P, [[x, y+h+.01, o], [x, y+h+.01, o+.13]], .12, 12, d, false); }); }
    block(P, -.045, .045, 1.05, 1.25, .07, .13, .01, hex('#d9a514')); pipe(P, [[0, 3.6, .08], [0, 3.6, .1]], .3, 24, hex('#2360b8')); },
  signalLo: () => k => { const P = k.get('paint'); lathe(P, [[.08, 0], [.07, 5.4]], 4, hex('#7b8184')); block(P, 0, 4.3, 5.9, 6, -.05, .05, .01, hex('#7b8184')); block(P, 4.05, 4.35, 5.35, 6.3, .02, .22, .01, hex('#2b2e30')); },
  car: c => k => { const P = k.get('paint'), G = k.get('glass'), q = hex(c), g = hex('#20272b'), D = hex('#17181a');      // hatchback, 4.3 m; generic, no make
    const T = [[-2.12,.42,.78,0], [-2.16,.72,.84,0], [-2.06,1.0,.8,1], [-1.62,1.42,.62,0], [-1.2,1.5,.6,0], [.1,1.48,.6,1], [.92,1.02,.76,0], [1.6,.93,.76,0], [2.04,.78,.74,0], [2.14,.55,.76,0], [2.1,.28,.74,0]], B = .9;
    for (let i = 0; i + 1 < T.length; i++) { const [x0, y0, w0, m] = T[i], [x1, y1, w1] = T[i+1], n = [-(y1-y0), x1-x0, 0]; (m ? G : P).quad([x0,y0,-w0], [x1,y1,-w1], [x1,y1,w1], [x0,y0,w0], n, m ? g : q); }
    const belt = [[-2.12,.42,.78],[-2.16,.72,.84],[-2.06,1.0,.8],[-1.2,.99,B-.03],[0,.99,B-.02],[.92,1.02,.76],[1.6,.93,.76],[2.04,.78,.74],[2.14,.55,.76]], low = x => [x, .24, B-.06], mid = x => [x, .62, B];
    for (const s of [1, -1]) { const V = p => [p[0], p[1], p[2]*s], N = [0, .1, s]; for (let i = 0; i + 1 < belt.length; i++) { const a = belt[i], b = belt[i+1], ma = [a[0], Math.min(.62, a[1]), Math.abs(a[0]) > 2 ? a[2] : B], mb = [b[0], Math.min(.62, b[1]), Math.abs(b[0]) > 2 ? b[2] : B]; P.quad(V(a), V(b), V(mb), V(ma), N, q); P.quad(V(ma), V(mb), V([b[0], .26, mb[2]-.05]), V([a[0], .26, ma[2]-.05]), [0, -.1, s], q); }
      const W = [[-1.9,1.0,.81],[-1.55,1.37,.65],[-1.15,1.44,.62],[.08,1.42,.62],[.8,1.03,.775],[0,1.0,B-.03],[-1.2,1.0,B-.04]]; G.add(W.map(p => [p[0], p[1], (p[2]+.012)*s]), [0, .3, s], g); P.add([T[2],T[3],T[4],T[5],T[6]].map(p => [p[0], p[1], p[2]*s]), [0, .3, s], q); block(P, -.35, -.29, 1.0, 1.44, s > 0 ? .7 : -.76, s > 0 ? .76 : -.7, .004, D);
      for (const x of [-1.32, 1.34]) { pipe(P, [[x, .32, s*.66], [x, .32, s*.905]], .32, 20, D); pipe(k.get('steel'), [[x, .32, s*.9], [x, .32, s*.912]], .2, 12, hex('#b9bdbf')); pipe(P, [[x, .36, s*.88], [x, .36, s*.902]], .385, 20, hex('#101112')); }
      block(k.get('lit'), 2.0, 2.13, .62, .74, s > 0 ? .42 : -.7, s > 0 ? .7 : -.42, .02, hex('#dfe6e8')); block(P, -2.17, -2.08, .74, .92, s > 0 ? .5 : -.78, s > 0 ? .78 : -.5, .015, hex('#8d1a17')); block(P, .62, .8, 1.0, 1.13, s > 0 ? .9 : -1.04, s > 0 ? 1.04 : -.9, .02, q); }
    block(P, -2.05, 2.05, .2, .3, -.8, .8, .01, D); },
  carLo: c => k => { const P = k.get('paint'), q = hex(c); block(P, -2.12, 2.1, .25, .95, -.88, .88, .1, q, 'b'); block(k.get('glass'), -1.8, .75, .95, 1.4, -.72, .72, .16, hex('#20272b'), 'b'); block(P, -1.4, .1, 1.38, 1.48, -.6, .6, .03, q, 'b'); },
  hedge: v => k => { const r = seeded(v + 9), c = hex('#5e3338'); block(k.get('plants'), -.42, .42, 0, .5, -.34, .34, .08, hex('#3d2226'), 'b'); for (const x of [-.3, 0, .3]) cards(k.get('leaves'), [x, .32, 0], .4, 16, .42, hex('#74363c'), r, .62); }, hedgeLo: v => k => block(k.get('plants'), -.42, .42, 0, .62, -.42, .42, .1, hex('#5a3036'), 'b'),
  shrub: v => k => { const r = seeded(v + 21), c = hex(['#5f7a3c', '#74843f', '#4f6b39'][v]); for (let i = 0; i < 5; i++) { const p = [(r()-.5)*1.3, .75 + r()*.5, (r()-.5)*1.3]; lump(k.get('plants'), p, [.42, .46, .42], c.clone().multiplyScalar(.4), 6, 4); cards(k.get('leaves'), p, .7, 20, .62, c, r); } }, shrubLo: v => k => { const c = hex(['#5f7a3c', '#74843f', '#4f6b39'][v]); lump(k.get('plants'), [0, .8, 0], [.8, .75, .8], c.clone().multiplyScalar(.4), 5, 3); cards(k.get('leaves'), [0, .85, 0], 1.05, 14, 1.15, c, seeded(v + 21), .8); },
  crown: v => k => { const r = seeded(v + 5), c = hex(GREEN[v]); for (const [x, y, z, R] of crownLumps(v)) { cards(k.get('leaves'), [x, y, z], R*1.06, 26, .8, c, r, .95); } },
  crownLo: v => k => { const r = seeded(v + 5), c = hex(GREEN[v]); lump(k.get('plants'), [0, 4.05, 0], [.6, .8, .6], c.clone().multiplyScalar(.5), 6, 4); for (const [x, y, z, R] of crownLumps(v)) cards(k.get('leaves'), [x, y, z], R, 5, 1.35, c, r, .95); },
  pinetree: v => k => { const r = seeded(v + 70), B = k.get('pinebark'), b = hex('#a07c63'), g = hex('#4d6440'), bend = h => [.35*Math.sin(h*.22 + v), .25*Math.sin(h*.3 + v*2)], pts = Array.from({ length: 9 }, (_, i) => { const h = i*13.6/8, q = bend(h); return [q[0]-bend(0)[0], h, q[1]-bend(0)[1]]; });
    for (let i = 0; i < 8; i++) pipe(B, [pts[i], pts[i+1]], .25*(1 - i*.105), 10, b, false); for (const [x, y, z, R] of pineClumps(v)) { const h = Math.max(3.2, y - 1.1 - .2*Math.hypot(x, z)), i = Math.min(7, Math.floor(h/1.7)), t = pts[i].map((q, j) => q + (pts[i+1][j]-q)*(h/1.7 - i)); pipe(B, [t, [(x+t[0])*.55, (y+h)/2 + .1, (z+t[2])*.55], [x, y - .15, z]], .035, 5, b, false); cards(k.get('leaves'), [x, y, z], R*1.05, 18, 1.1, g, r, .5, 1); } },
  pinetreeLo: v => k => { lathe(k.get('pinebark'), [[.26, 0], [.16, 7], [.04, 13.5]], 5, hex('#a07c63')); const r = seeded(v); for (const [x, y, z, R] of pineClumps(v)) cards(k.get('leaves'), [x, y, z], R*1.05, 5, 1.7, hex('#4d6440'), r, .5, 1); },
  mesh: (w, h) => k => { const S = k.get('steel'), c = hex('#9da3a5'), n = 9; for (const g of [1, -1]) for (let i = -8; i < n + 8; i++) { let x0 = i*w/n, x1 = x0 + g*h*.62, y0 = 0, y1 = h; const cl = (x, a, ya, b, yb) => ya + (yb-ya)*(x-a)/(b-a); let A = [x0, y0], B = [x1, y1]; if (A[0] > B[0]) [A, B] = [B, A]; if (B[0] <= 0 || A[0] >= w) continue; const [a, b] = [A, B]; if (a[0] < 0) A = [0, cl(0, ...a, ...b)]; if (b[0] > w) B = [w, cl(w, ...a, ...b)]; pipe(S, [[...A, 0], [...B, 0]], .0016, 3, c, false); } },
  tubeLight: () => k => { block(k.get('paint'), -.65, .65, -.045, 0, -.09, .09, .008, hex('#a9adae')); block(k.get('lit'), -.62, .62, -.085, -.04, -.065, .065, .02, hex('#f2f4f4')); for (const x of [-.64, .64]) block(k.get('paint'), x-.015, x+.015, -.09, -.004, -.075, .075, .006, hex('#7d8285')); },
  gully: () => k => { const S = k.get('steel'), c = hex('#6b5040'); block(S, -.24, .24, -.01, .012, -.16, .16, .004, hex('#5b4a3f'), 'b'); for (let i = 0; i < 9; i++) block(S, -.2 + i*.045, -.178 + i*.045, .011, .02, -.13, .13, .003, c, 'b'); },
};

const finger = g => { let a = 2166136261, b = 5381; for (const k of ['position', 'normal', 'uv', 'color']) { const v = g.attributes[k].array, w = v.BYTES_PER_ELEMENT > 1 ? new Uint32Array(v.buffer, v.byteOffset, v.byteLength >> 2) : v; for (let i = 0; i < w.length; i++) { a = Math.imul(a ^ w[i], 16777619); b = (Math.imul(b, 33) + w[i]) | 0; } } return `${g.attributes.position.count}|${g.index.count}|${a}|${b}`; };
// Collects the copies. `mode` instanced: one InstancedMesh per shape (export); batched: one draw per material with a near and a far shape (viewer).
export class Library {
  constructor(Mesher) { this.Mesher = Mesher; this.items = new Map(); }
  put(name, args, matrix, { near = 45, far = 330, key } = {}) {
    const id = name + JSON.stringify(args); if (!this.items.has(id)) this.items.set(id, { name, args, near, far, at: [], key }); this.items.get(id).at.push(matrix);
  }
  shape(name, args) { const parts = new Map(), { Mesher } = this, kit = { get: m => { if (!parts.has(m)) parts.set(m, new Mesher()); return parts.get(m); } }; SHAPES[name](...args)(kit); return [...parts].map(([mat, m]) => [mat, m.mesh(null, '', true).geometry]); }
  build(mats, group, mode) {
    if (mode === 'instanced') { for (const it of this.items.values()) if (it.name !== 'shade') for (const [mat, raw] of this.shape(it.name, it.args)) { const k = `${mat}|${finger(raw)}`, g = mats.shared.get(k) || raw; mats.shared.set(k, g);      // the same geometry object for every building
      const o = new THREE.InstancedMesh(g, mats[mat], it.at.length); it.at.forEach((m, i) => o.setMatrixAt(i, m)); o.name = `${group.name} ${it.name} ${mat}`; o.userData.detail = true; group.add(o); } return; }
    const by = new Map(), slot = m => { if (!by.has(m)) by.set(m, { geo: [], add: [] }); return by.get(m); };
    for (const it of this.items.values()) {
      const hi = new Map(this.shape(it.name, it.args)), lo = SHAPES[it.name + 'Lo'] ? new Map(this.shape(it.name + 'Lo', it.args)) : null;
      for (const mat of new Set([...hi.keys(), ...(lo ? lo.keys() : [])])) { const s = slot(mat), h = hi.has(mat) ? s.geo.push(hi.get(mat)) - 1 : -1, l = lo ? (lo.has(mat) ? s.geo.push(lo.get(mat)) - 1 : -1) : null; s.add.push([it, h, l]); }
    }
    for (const [mat, s] of by) {
      const n = s.add.reduce((a, [it]) => a + it.at.length, 0), o = new THREE.BatchedMesh(n, s.geo.reduce((a, g) => a + g.attributes.position.count, 0), s.geo.reduce((a, g) => a + g.index.count, 0), mats[mat]), ids = s.geo.map(g => o.addGeometry(g)), list = [], p = new THREE.Vector3();
      for (const [it, h, l] of s.add) for (const m of it.at) { const i = o.addInstance(ids[Math.max(h, l ?? 0, 0)]); o.setMatrixAt(i, m); p.set(.5, 0, 0).applyMatrix4(m); list.push({ i, x: p.x, y: p.y, z: p.z, h: h < 0 ? -1 : ids[h], l: l === null ? null : l < 0 ? -1 : ids[l], near: l === null ? it.far : it.near, far: it.far, now: -2 }); }
      o.sortObjects = false; o.name = `${group.name} ${mat} parts`; o.receiveShadow = true; o.userData.detail = true; o.castShadow = /Bäume|Straße|Campusbrücke/.test(group.name) && mat !== 'frost';
      o.userData.lod = c => { for (const q of list) { const d = Math.hypot(q.x-c.x, q.y-c.y, q.z-c.z), g = d < q.near ? q.h : d < q.far ? (q.l ?? -1) : -1; if (g === q.now) continue; o.setVisibleAt(q.i, g >= 0); if (g >= 0) o.setGeometryIdAt(q.i, g); q.now = g; } };
      group.add(o);
    }
  }
}
