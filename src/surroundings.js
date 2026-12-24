// Flags, name letters, steps and the pedestrian underpass, after photographs (sources in README.md).
import { at, col, edges, handrail, triangulate } from './campus.js';
import { block, local, place, span, spot } from './parts.js';
import { DECK, STEPS, ground, street, toXY, walk } from './terrain.js';

// Plain block letters on a 10-unit cap height: [width, outline, ...holes]
const O4 = [[2,2.2],[2,7.8],[2.2,8],[3.8,8],[4,7.8],[4,7],[6,7],[6,8.6],[4.6,10],[1.4,10],[0,8.6]];
const GLYPH = {
  I: [2, [[0,0],[2,0],[2,10],[0,10]]], L: [5, [[0,0],[5,0],[5,2],[2,2],[2,10],[0,10]]],
  B: [6, [[0,0],[5,0],[6,1],[6,4.3],[5.3,5],[6,5.7],[6,9],[5,10],[0,10]], [[2,2],[4,2],[4,4],[2,4]], [[2,6],[4,6],[4,8],[2,8]]],
  D: [6, [[0,0],[4.6,0],[6,1.4],[6,8.6],[4.6,10],[0,10]], [[2,2],[3.8,2],[4,2.2],[4,7.8],[3.8,8],[2,8]]],
  U: [6, [[1.4,0],[4.6,0],[6,1.4],[6,10],[4,10],[4,2.2],[3.8,2],[2.2,2],[2,2.2],[2,10],[0,10],[0,1.4]]],
  N: [6, [[0,0],[2,0],[2,6],[4,0],[6,0],[6,10],[4,10],[4,4],[2,10],[0,10]]],
  G: [6, [[1.4,0],[4.6,0],[6,1.4],[6,5.4],[3.2,5.4],[3.2,3.6],[4,3.6],[4,2.2],[3.8,2],[2.2,2],...O4,[0,1.4]]],
  C: [6, [[1.4,0],[4.6,0],[6,1.4],[6,3],[4,3],[4,2.2],[3.8,2],[2.2,2],...O4,[0,1.4]]],
  S: [6, [[1.4,0],[4.6,0],[6,1.4],[6,4.8],[4.9,5.9],[2.2,5.9],[2,6.1],[2,7.8],[2.2,8],[3.8,8],[4,7.8],[4,7],[6,7],[6,8.6],[4.6,10],[1.4,10],[0,8.6],[0,5.2],[1.1,4.1],[3.8,4.1],[4,3.9],[4,2.2],[3.8,2],[2.2,2],[2,2.2],[2,3],[0,3],[0,1.4]]],
  A: [7, [[0,0],[2,0],[2.4,2],[4.6,2],[5,0],[7,0],[4.6,10],[2.4,10]], [[2.75,4],[4.25,4],[3.5,7.6]]],
  M: [8, [[0,0],[2,0],[2,6.2],[3.3,2.5],[4.7,2.5],[6,6.2],[6,0],[8,0],[8,10],[5.8,10],[4,5],[2.2,10],[0,10]]],
  P: [6, [[0,0],[2,0],[2,3.8],[4.6,3.8],[6,5.2],[6,8.6],[4.6,10],[0,10]], [[2,5.8],[3.8,5.8],[4,6],[4,7.8],[3.8,8],[2,8]]],
  O: [6, [[1.4,0],[4.6,0],[6,1.4],[6,8.6],[4.6,10],[1.4,10],[0,8.6],[0,1.4]], [[2.2,2],[3.8,2],[4,2.2],[4,7.8],[3.8,8],[2.2,8],[2,7.8],[2,2.2]]],
  T: [6, [[2,0],[4,0],[4,8],[6,8],[6,10],[0,10],[0,8],[2,8]]],
  '>': [10, [[0,4.2],[6.4,4.2],[3.6,1.4],[5.2,-.2],[10,4.6],[10,5.4],[5.2,10.2],[3.6,8.6],[6.4,5.8],[0,5.8]]],
  '<': [10, [[10,4.2],[3.6,4.2],[6.4,1.4],[4.8,-.2],[0,4.6],[0,5.4],[4.8,10.2],[6.4,8.6],[3.6,5.8],[10,5.8]]],
};
// Upright plate with outline [[u, y], …] on edge frame e, from depth d0 to d1.
function plate(m, e, rings, d0, d1, c, back = true, bev = 0) {
  if (bev) { const inset = r => { let a = 0; r.forEach((p, i) => { const q = r[(i+1) % r.length]; a += p[0]*q[1] - q[0]*p[1]; }); const g = a > 0 ? 1 : -1, U = (p, q) => { const l = Math.hypot(q[0]-p[0], q[1]-p[1]); return [-(q[1]-p[1])/l*g, (q[0]-p[0])/l*g]; };
      return r.map((p, i) => { const n0 = U(r[(i+r.length-1) % r.length], p), n1 = U(p, r[(i+1) % r.length]), k = bev/Math.max(.35, 1 + n0[0]*n1[0] + n0[1]*n1[1]); return [p[0] + (n0[0]+n1[0])*k, p[1] + (n0[1]+n1[1])*k]; }); };
    const top = rings.map((r, h) => h ? inset(r).map((q, i) => [2*r[i][0]-q[0], 2*r[i][1]-q[1]]) : inset(r)), N3 = [e.n[0], 0, -e.n[1]]; rings.forEach((r, h) => r.forEach((p, i) => { const j = (i+1) % r.length; m.quad(at(e, p[0], d1-bev, p[1]), at(e, r[j][0], d1-bev, r[j][1]), at(e, top[h][j][0], d1, top[h][j][1]), at(e, top[h][i][0], d1, top[h][i][1]), N3, c); }));
    const all = top.flat(); for (const f of triangulate(top[0], top.slice(1))) m.tri(...f.map(i => at(e, all[i][0], d1, all[i][1])), N3, c); plate(m, e, rings, d0, d1 - bev, c, 'only'); return; }
  const N = [e.n[0], 0, -e.n[1]], all = rings.flat();
  for (const f of triangulate(rings[0], rings.slice(1))) for (const [d, k] of back === 'only' ? [[d0, -1]] : back ? [[d1, 1], [d0, -1]] : [[d1, 1]]) m.tri(...f.map(i => at(e, all[i][0], d, all[i][1])), N.map(v => v*k), c);
  rings.forEach((r, h) => { let a = 0; r.forEach((p, i) => { const q = r[(i+1) % r.length]; a += p[0]*q[1] - q[0]*p[1]; }); const g = (a > 0 ? 1 : -1)*(h ? -1 : 1);
    r.forEach((p, i) => { const q = r[(i+1) % r.length], nu = (q[1]-p[1])*g, ny = -(q[0]-p[0])*g; m.quad(at(e, ...[p[0], d0, p[1]]), at(e, q[0], d0, q[1]), at(e, q[0], d1, q[1]), at(e, p[0], d1, p[1]), [e.u[0]*nu, ny, -e.u[1]*nu], c); }); });
}
function word(m, e, text, u, y, size, d0, d1, c, back, bev) {      // returns where the next letter would start
  const k = size/10; for (const ch of text) { const [w, ...rings] = GLYPH[ch]; plate(m, e, rings.map(r => r.map(p => [u + p[0]*k, y + p[1]*k])), d0, d1, c, back, bev); u += (w + 1.1)*k; } return u;
}
const frame = (a, u) => ({ a, u, n: [u[1], -u[0]], len: 1 });
const BLUE = '#8fb1e3', CONC = '#b3a68f', PALE = '#c9c2b4';

function letters(kit, e, y, size) {
  const m = kit.get('paint'), end = word(m, e, 'BILDUNGSCAMPUS', 0, y, size, -0.12, 0.12, col(BLUE), true, 0.012) + size*0.03;
  plate(m, e, [[[end, y], [end + size*1.05, y], [end + size*1.05, y + size], [end, y + size]]], -0.12, 0.12, col(BLUE), true, 0.012); return end + size*1.05;
}

function flags(kit) {               // nine masts on the slope west of building I; the cloths are left plain
  ['#f1f1ee', '#b3cbf0', '#f1f1ee', '#b3cbf0', '#f1f1ee', '#f1f1ee', '#f1f1ee', '#f1f1ee', '#f1f1ee'].forEach((c, i) => {
    const x = -133.6 + i*2.6*0.378, y = -82 + i*2.6*0.926, z = ground(x, y) + .06, a = 4.45 + 0.2*Math.sin(i*2.1), dir = [Math.cos(a), Math.sin(a)];
    kit.put('mast', [], spot(x, y, z, dir), { far: 900 }); kit.put('flag', [c, [0, 2.1, 4.2][i % 3]], spot(x, y, z + 7.45, dir), { near: 55, far: 900 });
  });
}

function steps(kit) {               // two broad flights with a ramp that cuts through the lower one
  const e = STEPS, z = e.low, r = 0.163, C = kit.get('concrete'), G = local(kit.get('stone'), e), P = kit.get('paving'), dark = col('#8d8a86'), pale = col('#8d8b87'), b = z - 0.5, X = k => -1 + 18*(k-0.5)/5;
  for (let k = 1; k <= 5; k++) {
    block(G, X(k), 21, b, z + k*r, -2, -(k-1)*0.4, .009, dark, 'bk'); block(G, -1, X(k), b, z + k*r, -6.4, -4.2 - (k-1)*0.4, .009, dark, 'bk');
  }
  const q = (u, d, y) => at(e, u, d, y), h = 5*r;
  P.quad(q(-1, -4.2, z + .01), q(17, -4.2, z + h), q(17, -2, z + h), q(-1, -2, z + .01), [0,1,0], pale); for (const [d, g] of [[-2, 1], [-4.2, -1]]) C.quad(q(-1, d, b), q(17, d, b), q(17, d, z + h), q(-1, d, z + .01), [e.n[0]*g, 0, -e.n[1]*g], dark);      // cheeks of the ramp
  P.box(e, 17, 21, b, z + h, -6.4, -2, pale, 'iu'); P.box(e, X(5), 17, b, z + h, -6.4, -4.2, pale, 'iu');
  P.box(e, 17, 21, b, z + h, -13, -6.4, pale, 'iu'); C.box(e, -1, 17, b, z + h, -13, -6.4, dark, 'iu'); kit.get('grass').box(e, -0.7, 16.7, z + h, z + h + 0.07, -12.4, -6.9, col('#8fa65f'), 'iu');
  for (let k = 6; k <= 13; k++) block(G, -1, 21, b, z + k*r, -16.5, -13 - (k-6)*0.38, .009, dark, 'bk');
  P.box(e, -1, 21, b, z + 13*r + .01, -20.5, -16.5, pale, 'iu');
  const side = [[0, b], [20.5, b], [20.5, z + 13*r + .06], [16.2, z + 13*r + .06], [13, z + h + .1], [6, z + h + .1], [4, z + h + .1], [2, z + .5], [0, z + .1]], out = { a: e.a, u: e.n.map(v => -v), n: e.u, len: 1 };
  for (const u of [-1.25, 21]) plate(C, out, [side], u, u + 0.25, col('#9d9a95'));
  const rail = (u, d0, d1, y0, y1) => { const p = at(e, u, d0, 0), t = at(e, u, d1, 0); handrail(kit, [p[0], -p[2]], [t[0], -t[2]], y0, y1); };
  rail(20.6, 0.2, -2, z, z + h); rail(17, 0.2, -2, z, z + h); for (const u of [-0.4, 6.5, 14, 20.6]) rail(u, -12.8, -16.4, z + h, z + 13*r); rail(-0.4, -4.1, -6.2, z, z + h);
  for (const [u, d] of [[4, 3.2], [13, 3.4]]) { const p = at(e, u, d, 0); kit.put('gully', [], spot(p[0], -p[2], ground(p[0], -p[2]) + .046, e.u), { far: 90 }); }
  letters(kit, { ...e, a: [e.a[0] + e.u[0]*0.9 - e.n[0]*7.9, e.a[1] + e.u[1]*0.9 - e.n[1]*7.9] }, z + h + 0.07, 1.42);
}

function underpass(kit) {           // railway bridge over Mannheimer Straße; the footpath runs between the piers and the blue wall
  const e = (s, t = 0) => frame(toXY(s, t), [Math.SQRT1_2, -Math.SQRT1_2]), C = kit.get('concrete'), con = col(CONC), pale = col(PALE), { t0, t1, north, south } = DECK, top = 0.12, under = -0.95;
  const n = 5, w = (t1-t0)/n, road = street(0), path = walk(0), N = e(north), depth = north - south;
  for (let i = 0; i < n; i++) C.box(N, t0 + i*w + 0.13, t0 + (i+1)*w - 0.13, under, top, -1.4, depth + 1.4, con);      // five separate decks with open joints
  for (let i = 0; i <= n; i++) C.box(N, t0 + i*w - 0.14, t0 + i*w + 0.14, top - 0.25, top - 0.02, -1.4, depth + 1.4, col('#2c2b29'));
  for (const [a, b, o] of [[t0 - 0.85, t0 + 0.1, t0 - 0.8], [t1 - 0.1, t1 + 0.85, t1 + 0.75]]) { C.box(N, a, b, -0.4, 0.42, -3, depth + 3, pale);
    for (let d = -2.8; d < depth + 3; d += 1.8) kit.put('post', [1.03, '#7d8285'], place(N, o, d, .42), { far: 260 }); for (const y of [0.75, 1.1, 1.45]) kit.put('rail', [.02, '#7d8285'], span(at(N, o, -2.8, y), at(N, o, depth + 2.8, y)), { near: 60, far: 700 }); }
  for (const [s, k, base] of [[north, 1, path], [south, -1, road]]) { const E = e(s), a = k > 0 ? -1 : 0, b = a + 1; C.box(E, t0 - 0.85, t1 + 0.85, base - 0.6, top - 0.3, a, b, con);
    for (const [p, q] of [[t0 - 0.85, -1], [t1 + 0.85, 1]]) plate(C, E, [[[p, base - 0.6], [p + q*6.5, base - 0.6], [p + q*6.5, base + 0.5], [p, top - 0.3]]], a, b, pale); }
  // piers wider at the head, each with a groove, on a kerb-high plinth
  const row = (s, y) => { const E = e(s); for (let i = 0; i < n; i++) { const m = t0 + (i+0.5)*w, a = 1.35, b = 1.72;
kit.put('pier', [+(under - y).toFixed(3), a, b, CONC], place(E, m, 0, y), { far: 900 }); } };
  C.box(e(17.5), t0 - 5, t1 + 5, road - 0.4, path + 0.16, 0, 4.1, con, 'u'); C.box(e(12.5), t0 - 9, t1 + 9, road - 0.4, road + 0.32, -0.3, 0, pale, 'u');
  C.box(e(1.3), t0 - 4, t1 + 4, road - 0.4, road + 0.45, 0, 2.6, con, 'u'); C.box(e(-12), t0 - 4, t1 + 4, road - 0.4, road + 0.45, 0, 2.6, con, 'u');
  row(15.4, path + 0.16); row(0, road + 0.45); row(-13.3, road + 0.45);
  // blue sign wall beside the footpath
  const M = kit.get('paint'), white = col('#f4f6f8'), y0 = path + 0.12, y1 = path + 2.72, a = t0 - 0.6, k = 10, pw = (t1 + 0.6 - a)/k; C.box(N, a, a + k*pw, y0, y1, 0, 0.1, col('#1b2a45'), 'i');
  for (let i = 0; i < k; i++) { block(local(M, N), a + i*pw + 0.025, a + (i+1)*pw - 0.025, y0 + 0.04, y1 - 0.04, 0.09, 0.13, .004, col('#1f63d6'), 'k'); for (const v of [.06, pw - .06]) for (const y of [y0 + .16, y1 - .22]) kit.put('clamp', [], place(N, a + i*pw + v, .125, y), { far: 60 }); }
  const put = (text, u, y, size) => word(M, N, text, u, y, size, 0.13, 0.145, white, false), yy = y0 + 0.55;
  put('<', a + 0.7, yy, 1.35); put('CAMPUS', a + 2.75, yy, 1.35); put('CAMPUS', a + 11.1, yy, 1.35); put('>', a + 17.5, yy, 1.35); put('OST', a + 20.1, yy + 0.8, 0.5);
  // lamps under the deck
  for (const t of [-6, 0, 6, 11]) { const p = toXY(21, t); kit.put('tubeLight', [], spot(...p, under, [Math.SQRT1_2, -Math.SQRT1_2]), { far: 150 }); }
}

export function surroundings(kit, data) {
  flags(kit); steps(kit); underpass(kit);
  const w = frame([-152.4, -43.6], [0.236, -0.972]), z = Math.max(...[0, 4.5, 9, 13.5, 18].map(k => { const p = at(w, k, 0, 0); return ground(p[0], -p[2]); })) - 0.05; letters(kit, w, z + 0.22, 1.65);
  kit.get('concrete').box(w, -0.3, 18.2, z - 1.8, z + 0.22, -0.3, 0.3, col('#a9a59d'), 'u');
  for (const b of data.buildings) if (b.key === "I" || b.key === "H") { const p = b.poly, m = kit.get('concrete'); for (const e of edges(p)) m.box(e, -0.32, e.len + 0.32, -2.8, 0.02, 0, 0.32, col('#7d7a77'), 'iu'); }      // grey plinth on the slope
}
