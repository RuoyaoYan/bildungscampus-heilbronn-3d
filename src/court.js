// Court between M (house 9) and N (house 12), on the way from the library to the canteen, after a photograph by the user. The camera was solved from
// the corners and windows of both houses; benches, trunks, lamps and the bin were put back on the ground from there. Where the front trees hide the
// view, the layout goes on in the rhythm of the trees, which are mapped (western row) or traced on the aerial photo (eastern row).
import { SHAPES, block, cards, hex, lathe, local, pipe, spot } from './parts.js';
import { ground } from './terrain.js';
import { frame } from './shops.js';
import { text } from './ost.js';
import { seeded } from './inner.js';
const TAU = Math.PI*2, O = [15, 54.5], U = [.388, .9217], N = [.9217, -.388];      // s runs from the northern end of M to the canteen, d from M to N
const q = (s, d) => [O[0] - U[0]*s + N[0]*d, O[1] - U[1]*s + N[1]*d];
export const inCourt = ([x, y]) => { const a = x - O[0], b = y - O[1], s = -a*U[0] - b*U[1], d = a*N[0] + b*N[1]; return s > 5 && s < 56 && d > 1 && d < 10; };
const LEAF = ['#5a5f50', '#636856'];
// wide crown on a short trunk with feathered leaves: 9.4 m high, 8.4 m across
const lumps = v => { const r = seeded(v*13 + 4), out = [[0, 6.4, 0, 1.7]]; for (let i = 0; i < 30; i++) { const h = i/29, a = i*2.4 + r()*.5, R = 3.15*Math.sin(Math.PI*(.20 + .66*h))*(.72 + .34*r()); out.push([R*Math.cos(a), 3.6 + 4.7*h + .4*r() - .05*R*R, R*Math.sin(a), 1.12 + .35*r() - .35*h]); } return out; };
Object.assign(SHAPES, {
  spread: v => k => { const r = seeded(v + 31), c = hex(LEAF[v]); for (const [x, y, z, R] of lumps(v)) cards(k.get('leaves'), [x, y, z], R*1.08, 34, .78, c, r, .8); },
  spreadLo: v => k => { const r = seeded(v + 31), c = hex(LEAF[v]); for (const [x, y, z, R] of lumps(v)) cards(k.get('leaves'), [x, y, z], R*1.04, 8, 1.4, c, r, .8); },
  spreadtrunk: v => k => { const B = k.get('bark'), c = hex('#8d8579'), r = seeded(v + 8); lathe(B, [[.17, 0], [.135, .12], [.12, .6], [.112, 1.8], [.115, 2.5], [.06, 3]], 14, c); lumps(v).forEach(([x, y, z], i) => { if (i % 2 && i > 2) return; const m = [x*.42 + .2*(r() - .5), 2.5 + (y - 2.5)*.55, z*.42 + .2*(r() - .5)]; pipe(B, [[0, 2.35, 0], m, [x*.92, y, z*.92]], .055 - .001*i, 6, c); }); },
  spreadtrunkLo: () => k => lathe(k.get('bark'), [[.16, 0], [.115, 2.5], [.03, 6]], 6, hex('#8d8579')),
  // cylindrical lamp: steel column with a glass tube under the cap
  column: () => k => { const P = k.get('paint'), c = hex('#a5a6a3'); lathe(P, [[.1, 0], [.1, 2.9], [.096, 2.904], [.096, 2.92], [.1, 2.924], [.1, 4.86], [.085, 4.87], [0, 4.87]], 24, c); lathe(P, [[0, 5.28], [.1, 5.28], [.1, 5.49], [.095, 5.5], [0, 5.5]], 24, c); lathe(k.get('lit'), [[.03, 4.87], [.03, 5.28]], 12, hex('#f1efe6')); lathe(k.get('pane'), [[.097, 4.87], [.097, 5.28]], 24, hex('#e8eeee')); block(P, -.03, .03, .5, .8, .096, .104, .003, hex('#66686a')); block(P, .095, .15, 4.55, 4.63, -.025, .025, .004, hex('#55585a')); },
  columnLo: () => k => { const P = k.get('paint'), c = hex('#a5a6a3'); lathe(P, [[.1, 0], [.1, 4.87]], 6, c); lathe(k.get('lit'), [[.08, 4.87], [.08, 5.28]], 6, hex('#f1efe6')); lathe(P, [[.1, 5.28], [.1, 5.5], [0, 5.5]], 6, c); },
  // external blind let down and nearly closed: matt slats of 80 mm on two guide wires
  louvre: (w, n, c) => k => { const P = k.get('paint'), g = hex(c), d = hex('#3a3c3e'), b = .055; block(P, .02, w - .02, -.09, -.01, .15, .23, .003, d); for (let i = 0; i < n; i++) { const y = -.1 - i*.075; P.quad([.02, y - .062, .19 + b/2], [w - .02, y - .062, .19 + b/2], [w - .02, y, .19 - b/2], [.02, y, .19 - b/2], [0, b, .062], g); P.quad([.02, y - .062, .188 + b/2], [w - .02, y - .062, .188 + b/2], [w - .02, y, .188 - b/2], [.02, y, .188 - b/2], [0, -b, -.062], g); } block(P, .02, w - .02, -.13 - n*.075, -.1 - n*.075, .17, .21, .003, d); for (const x of [.22, w - .22]) block(P, x - .004, x + .004, -.1 - n*.075, -.05, .222, .228, 0, d); },
  louvreLo: (w, n, c) => k => { const g = hex(c).multiplyScalar(.86); for (const s of [1, -1]) k.get('paint').quad([.02, -.02, .2], [w - .02, -.02, .2], [w - .02, -.12 - n*.075, .2], [.02, -.12 - n*.075, .2], [0, 0, s], g); },
  // bin hung on a flat post
  postbin: () => k => { const P = k.get('paint'); block(P, -.04, .04, 0, 1.02, -.03, .03, .003, hex('#2c2e30')); block(P, -.19, .19, .36, .92, .03, .27, .012, hex('#8a8983')); block(P, -.15, .15, .905, .925, .06, .24, 0, hex('#1d1e1f')); },
});

export function court(kit, out, house) {
  const P = kit.get('paint'), F = { a: O, u: U, n: N }, L = m => local(kit.get(m), F), z = .05, box = (m, s0, s1, y0, y1, d0, d1, c, r = .004) => block(L(m), -s1, -s0, y0, y1, d0, d1, r, hex(c)), wall = (s0, s1, d0, d1, h) => { const c = [q(s0, d0), q(s1, d0), q(s1, d1), q(s0, d1)]; c.forEach((v, i) => out.walls.push([v, c[(i + 1) % 4], -.2, h])); }, r = seeded(912);
  // bed of fine gravel with fallen leaves, flush with the paving
  { const bed = [q(5.6, 8.1), q(5.6, 3.1), q(48.5, 3.1), q(48.5, 8.1)]; kit.get('gravel').cap(bed.slice().reverse(), [], z + .006, hex('#928d83')); for (const [a, b, c, d] of [[5.52, 5.6, 3.02, 8.18], [48.5, 48.58, 3.02, 8.18], [5.52, 48.58, 3.02, 3.1], [5.52, 48.58, 8.1, 8.18]]) box('concrete', a, b, z - .02, z + .012, c, d, '#8b8880', 0);
    for (let i = 0; i < 900; i++) { const s = 5.8 + 42.4*r(), d = 3.3 + 4.6*r(), a = r()*TAU, l = .02 + .025*r(), c = q(s, d), v = [Math.cos(a)*l, Math.sin(a)*l], y = z + .010 + .006*r(); P.quad([c[0] - v[0], y, -c[1] + v[1]], [c[0] + v[1]*.4, y + .004, -c[1] + v[0]*.4], [c[0] + v[0], y, -c[1] - v[1]], [c[0] - v[1]*.4, y + .004, -c[1] - v[0]*.4], [0, 1, 0], hex(['#a08a4e', '#8a7a4a', '#6f7443', '#b39a5c'][i % 4])); } }
  // low benches: dark concrete on a recessed base, seat of weathered boards along the bench; some with a wooden back
  const bench = (s0, s1, d0, d1, back = 0) => { const along = s1 - s0 > d1 - d0; box('concrete', s0 + .07, s1 - .07, z, z + .1, d0 + .07, d1 - .07, '#2f3032', 0); box('concrete', s0, s1, z + .07, z + .40, d0, d1, '#74767a', .008); const w = along ? d1 - d0 : s1 - s0, n = Math.round(w/.115), g = w/n; for (let i = 0; i < n; i++) { const a = i*g + .004, b = (i + 1)*g - .004, c = ['#a39b8b', '#988f7f', '#aca494', '#9b9384'][(i*3 + Math.round(s0)) % 4]; along ? box('wood', s0 - .005, s1 + .005, z + .40, z + .44, d0 + a, d0 + b, c, .003) : box('wood', s0 + a, s0 + b, z + .40, z + .44, d0 - .005, d1 + .005, c, .003); } wall(s0, s1, d0, d1, .6);
    if (back) { const s = back > 0 ? s1 - .06 : s0 + .06; for (const y of [.56, .72]) box('wood', s - .025, s + .025, z + y, z + y + .15, d0 + .05, d1 - .05, y > .6 ? '#a39b8b' : '#988f7f', .005); for (let i = 0; i < 3; i++) { const d = d0 + .35 + (d1 - d0 - .7)*i/2; box('paint', s + (back > 0 ? .025 : -.045), s + (back > 0 ? .045 : -.025), z + .4, z + .84, d - .025, d + .025, '#4b4e51', .002); } wall(s - .05, s + .05, d0, d1, .95); } };
  // two forms in turn: an angle that opens to the library and one that opens to the canteen
  const A = s => { bench(s + 4.9, s + 5.5, 5.1, 8, 1); bench(s, s + 5.5, 4.45, 5.05); }, B = s => { bench(s, s + .6, 4.0, 6.9); bench(s, s + 4.4, 3.35, 3.95); bench(s + 3.8, s + 4.4, 4.0, 5.6, 1); };
  A(7.2); B(16.6); A(24.6); B(34); A(41.6);
  // two rows of trees, the eastern one between the others
  const tree = (s, d, v, k) => { const c = q(s, d), y = ground(...c), a = [Math.cos(s), Math.sin(s)]; kit.put('spreadtrunk', [v], spot(...c, y, a, k), { near: 45, far: 700 }); kit.put('spread', [v], spot(...c, y, a, k), { near: 60, far: 6000, key: 'tree' }); wall(s - .14, s + .14, d - .14, d + .14, 2.2); };
  [[11.6, 7.05, 0, 1], [22.6, 6.9, 1, 1.04], [31.2, 7.0, 0, .97], [40.5, 7.2, 1, 1.02], [47.4, 7.4, 0, .93], [27.2, 3.7, 1, .9], [36.4, 3.3, 0, .97], [45.3, 4.0, 1, .85]].forEach(t => tree(...t));
  for (const [s, d] of [[2.6, 11.9], [16, 9.9], [38.8, 9.3], [44.5, .7], [56, 4.4], [-9.4, .15]]) { const c = q(s, d), y = ground(...c) + .045; kit.put('column', [], spot(...c, y, N), { far: 420 }); kit.light({ x: c[0], y: c[1], z: y + 5.08, ground: y, halo: true, colour: '#ffe3ba', power: 110, r: 9 }); wall(s - .1, s + .1, d - .1, d + .1, 2.2); }
  for (const [s, d] of [[1.7, .35], [12.4, 8.5]]) { kit.put('postbin', [], spot(...q(s, d), z, [-N[0], -N[1]]), { near: 45, far: 200 }); wall(s - .2, s + .2, d - .15, d + .3, 1); }
  // grass pavers north of M, bicycles on them
  { const s0 = -8.6, s1 = -.36, d0 = -13, d1 = -.12, c = '#77756c', y = z + .004; kit.get('grass').cap([q(s0, d0), q(s0, d1), q(s1, d1), q(s1, d0)], [], y, hex('#8a9560')); const M = L('concrete'); box('concrete', s0 - .08, s1, z - .02, z + .02, d1, d1 + .08, '#8b8880', 0); box('concrete', s0 - .08, s0, z - .02, z + .02, d0, d1, '#8b8880', 0);
    const ns = Math.floor((s1 - s0)/.17), nd = Math.floor((d1 - d0)/.3), t = (a, b, e, f) => M.quad([-b, y + .009, e], [-a, y + .009, e], [-a, y + .009, f], [-b, y + .009, f], [0, 1, 0], hex(c)); for (let i = 0; i <= ns; i++) { const s = s0 + i*.17; t(s, s + .045, d0, d1); if (i < ns) for (let j = 0; j < nd; j++) { const d = d0 + (j + (i % 2)/2)*.3; t(s + .045, s + .17, d, d + .06); } }
    for (const [s, d, k, i] of [[-3.1, -1.6, '#3a2430', 0], [-4.5, -1.75, '#1f2023', 1], [-3.4, -4.4, '#8d9092', 2], [-4.2, -6.1, '#2f4a3b', 0]]) kit.put('bicycle', [k, i], spot(...q(s, d), z + .01, (a => [U[0]*Math.cos(a) + N[0]*Math.sin(a), U[1]*Math.cos(a) + N[1]*Math.sin(a)])(.55 + .12*i)), { near: 45, far: 260 }); }
  // N: door of house 12 beside the first windows, the letter on the glass of the second entrance, door stops
  { const e = frame(house.poly, 0), K = local(P, e), D = hex('#3a3f44'); block(K, 15.84, 17.0, .02, 2.62, .05, .15, .004, D); block(K, 15.84, 17.0, 2.66, 3.24, .05, .13, .004, D); block(K, 15.95, 16.89, 2.74, 3.16, .13, .135, 0, hex('#6d8078')); block(K, 15.96, 16.88, .06, 2.56, .15, .165, .003, hex('#434a50')); block(K, 16.05, 16.55, 1.75, 2.3, .165, .168, 0, hex('#75857f')); text(kit, e, '12', 16.42, 1.18, .42, .165, .003, hex('#e6e6e2')); block(K, 16.01, 16.15, .99, 1.012, .2, .22, .003, hex('#b5b8ba')); block(K, 16.01, 16.03, .99, 1.012, .165, .2, 0, hex('#b5b8ba')); text(kit, e, 'N', 11.75, .32, .95, .075, .003, hex('#c9cdca'));
    for (const s of [1.6, 6.7, 25.3, 31.4]) { const c = [e.a[0] + e.u[0]*s + e.n[0]*.95, e.a[1] + e.u[1]*s + e.n[1]*.95]; lathe(P, [[.028, z], [.028, .98], [.024, .985], [0, .985]], 12, hex('#6d7072'), c[0], -c[1]); } }
}
