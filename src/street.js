// Campusbrücke with its lifts, and the things that fill the streets: lamps, signals, cars, hedges, overhead line.
// Bridge: 122 m cable-stayed bridge, 77 m main span, deck about 9 m above the tracks, inclined mast 31 m with five stays
// (Fischer et al., Footbridge 2022); plan positions measured on satellite pictures, lift and stairs after a photograph.
import { at, col, edges, offset, inPoly } from './campus.js';
import { block, lathe, local, place, span, spot } from './parts.js';
import './car.js';
import { ground } from './terrain.js';

const DARK = '#54565a', GREY = '#8d9093', LOW = 8, RISE = 1;
const len = (a, b) => Math.hypot(b[0]-a[0], b[1]-a[1]), mixP = (a, b, t) => a.map((v, i) => v + (b[i]-v)*t);
export function resample(line, step) { const out = [line[0]]; let s = 0, next = step; for (let i = 0; i + 1 < line.length; i++) { const l = len(line[i], line[i+1]); while (next < s + l) { out.push(mixP(line[i], line[i+1], (next-s)/l)); next += step; } s += l; } out.push(line.at(-1)); return out; }
function smoothLine(l, n = 2) { for (let k = 0; k < n; k++) l = l.flatMap((p, i) => i + 1 < l.length ? [...(i ? [] : [p]), mixP(p, l[i+1], .25), mixP(p, l[i+1], .75), ...(i + 2 === l.length ? [l[i+1]] : [])] : []); return l; }

function railing(kit, P, bars = true) {                  // P = foot points [x, height, z]; round top rail, posts, close upright bars
  const up = (p, h) => [p[0], p[1] + h, p[2]]; railLight(kit, P);
  for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i+1], l = Math.hypot(b[0]-a[0], b[2]-a[2]); if (l < .02) continue; const u = [(b[0]-a[0])/l, -(b[2]-a[2])/l];
    kit.put('rail', [.024, GREY], span(up(a, 1.3), up(b, 1.3)), { near: 60, far: 700 }); kit.put('rail', [.018, GREY], span(up(a, .95), up(b, .95)), { near: 40, far: 260 }); for (let k = 0, m = Math.max(1, Math.round(l/.25)); k < m; k++) { const p = mixP(a, b, (k + .5)/m); kit.put('leddot', [], spot(p[0], -p[2], p[1] + .93, u), { far: 240 }); } kit.put('rail', [.014, DARK], span(up(a, .1), up(b, .1)), { near: 40, far: 260 });
    const q = t => mixP(a, b, t), n = Math.max(1, Math.round(l/.125)); kit.put('slab', [.03, .012, 1.28, DARK], spot(a[0], -a[2], a[1], u), { far: 260 }); if (bars) for (let k = 1; k < n; k++) { const p = q(k/n); kit.put('bar', [1.2, .006, DARK], spot(p[0], -p[2], p[1] + .1, u), { far: 110 }); } }
}
function railLight(kit, P) { for (let i = 0; i + 1 < P.length; i += 5) { const a = P[i], b = P[Math.min(P.length - 1, i + 5)]; kit.light({ x: a[0], y: -a[2], z: a[1] + .9, b: [b[0], -b[2], b[1] + .9], colour: '#ffbe6a', power: .6, r: 3, reach: 3.2 }); } }      // diodes under the hand rail, lit in a photograph taken at dusk
function stair(kit, p, q, h, landing) {                  // steel stair, 3 m wide: folded plates between deep side girders
  const L = len(p, q), u = [(q[0]-p[0])/L, (q[1]-p[1])/L], e = { a: p, u, n: [u[1], -u[0]], len: L }, M = kit.get('paint'), n = Math.round(h/.165), r = h/n, flat = landing ? 1.6 : 0, g = (L - flat)/n, cut = landing ? Math.round(n*landing) : n;
  const X = i => i*g + (i > cut ? flat : 0), prof = [[0, h], [X(cut), h - cut*r], ...(landing ? [[X(cut) + flat, h - cut*r]] : []), [L, 0]], P = (v, d, y) => at(e, v, d, y), dark = col(DARK);
  for (let i = 0; i < n; i++) kit.put('tread', [+g.toFixed(4), 1.42], place(e, X(i) + (i === cut ? flat : 0), 0, h - (i+1)*r), { far: 900 });
  if (landing) kit.get('concrete').box(e, X(cut), X(cut) + flat, h - cut*r - .12, h - cut*r, -1.45, 1.45, col('#a7a6a2'));
  for (let i = 0; i + 1 < prof.length; i++) { const [a, ya] = prof[i], [b, yb] = prof[i+1], z = i + 2 === prof.length ? .05 : yb - .62;
    M.quad(P(a, -1.1, ya - .62), P(b, -1.1, z), P(b, 1.1, z), P(a, 1.1, ya - .62), [0,-1,0], dark);
    for (const s of [-1, 1]) { M.quad(P(a, s*1.5, ya + .1), P(b, s*1.5, yb + .1), P(b, s*1.5, yb - .2), P(a, s*1.5, ya - .32), [e.n[0]*s, 0, -e.n[1]*s], dark); M.quad(P(a, s*1.5, ya - .32), P(b, s*1.5, yb - .2), P(b, s*1.1, z), P(a, s*1.1, ya - .62), [e.n[0]*s, -1, -e.n[1]*s], dark);
      M.quad(P(a, s*1.42, ya + .1), P(b, s*1.42, yb + .1), P(b, s*1.5, yb + .1), P(a, s*1.5, ya + .1), [0,1,0], dark); M.quad(P(a, s*1.42, ya + .1), P(b, s*1.42, yb + .1), P(b, s*1.42, yb - .3), P(a, s*1.42, ya - .3), [-e.n[0]*s, 0, e.n[1]*s], dark);
      const m = Math.max(1, Math.round((b-a)/1.5)); railing(kit, Array.from({ length: m+1 }, (_, k) => P(a + (b-a)*k/m, s*1.46, ya + (yb-ya)*k/m + .1))); } }
}
function lift(kit, [x, y], door, deck) {                 // frosted glass tower on a steel frame, 2.8 m square; doors face `door`
  const n = door, u = [-n[1], n[0]], w = 1.4, H = deck + 4.6, sides = [n, u, n.map(v => -v), u.map(v => -v)].map(m => { const t = [-m[1], m[0]]; return { a: [x + m[0]*w - t[0]*w, y + m[1]*w - t[1]*w], u: t, n: m, len: 2*w }; });
  const M = kit.get('paint'), dark = col('#5b605f'), glass = col('#a9c0b5'), G = kit.get('frost'), C = kit.get('concrete'); C.prism(sides.map(e => e.a.map((v, i) => v + (v - [x, y][i])*.12)), [], 0, .16, col('#a9a8a4'));
  for (const e of sides) { const c = e.a.map((v, i) => v + (v - [x, y][i])*.08); for (const [y0, y1] of [[.35, deck - .6], [deck + .15, H - .15]]) lathe(kit.get('led'), [[.032, y0], [.032, y1]], 8, col('#fff04a'), c[0], -c[1]); kit.light({ x: c[0], y: c[1], z: .5, b: [c[0], c[1], H - .3], colour: '#ffee6a', power: 3, r: 6, reach: 7 }); }      // light lines on the edges of the tower, after a photograph by the user
  const rows = 6; sides.forEach((e, s) => { const m = local(M, e);
    block(m, -.06, .06, .16, H, -.06, .06, .008, dark); for (let k = 0; k <= rows; k++) { const yy = .16 + (H - .16)*k/rows; block(m, .05, 2*w - .05, yy - (k ? .035 : 0), yy + .035, -.05, .045, .006, dark); }
    for (const v of [w - .62, w + .62]) block(m, v - .02, v + .02, .2, H, -.03, .035, .004, col('#8d9894'));
    for (let k = 0; k < rows; k++) { const lo = .2 + (H-.16)*k/rows, hi = .12 + (H-.16)*(k+1)/rows; for (const [a, b] of [[.06, w-.64], [w-.6, w+.6], [w+.64, 2*w-.06]]) { if (s === 0 && a === w-.6 && ((k === 0) || (lo < deck + 1.2 && hi > deck + .4))) continue; G.quad(at(e, a, .02, lo), at(e, b, .02, lo), at(e, b, .02, hi), at(e, a, .02, hi), [e.n[0], 0, -e.n[1]], glass); } }
    if (s === 0) for (const yy of [.16, deck]) { block(m, w-.6, w+.6, yy, yy + 2.25, -.1, .02, .006, col('#8e9696')); block(m, w-.02, w+.02, yy + .05, yy + 2.2, .018, .024, .002, dark); block(m, w-.75, w+.75, yy + 2.3, yy + 2.36, 0, .95, .008, col('#c3c9c8')); block(m, w+.72, w+.84, yy + .95, yy + 1.2, .03, .06, .006, col('#c9ced0')); }
    if (s % 2) block(m, w-.5, w+.5, H - .95, H - .35, .03, .3, .01, col('#9aa3a1')); });
  M.prism(sides.map(e => e.a.map((v, i) => v + (v - [x, y][i])*.04)), [], H, H + .1, col('#7f8785'));
  const cab = (k, a, b, c, mat) => kit.get(mat).prism(sides.map(e => e.a.map((v, i) => [x, y][i] + (v - [x, y][i])*k)), [], a, b, col(c)); cab(.68, 4.1, 4.25, '#4b4f50', 'paint'); cab(.62, 4.25, 6.35, '#aeb7b6', 'frost'); cab(.68, 6.35, 6.5, '#4b4f50', 'paint');      // the car, half way up
  for (const s of [-1, 1]) block(local(M, sides[1]), w + s*.95 - .04, w + s*.95 + .04, .2, H - .1, -.32, -.24, .004, dark);
}

export function bridge(kit, data) {
  const main = data.bridges.filter(b => b.kind === 'footway').sort((a, b) => b.line.length - a.line.length)[0].line, line = resample(smoothLine(main), 1.5), n = line.length - 1, S = [0]; for (let i = 0; i < n; i++) S.push(S[i] + len(line[i], line[i+1])); const total = S[n];
  const H = i => LOW + RISE*Math.sin(Math.PI*S[i]/total), M = kit.get('paint'), D = kit.get('concrete'), hull = col('#777a7d'), top = col('#b3b4b3');
  const O = d => offset(line, d), prof = [[2.05, 0], [2.05, -.22], [.95, -.85], [-.95, -.85], [-2.05, -.22], [-2.05, 0]].map(([d, y]) => [O(d), y]), P = (l, i, y) => [l[i][0], H(i) + y, -l[i][1]];
  for (let i = 0; i < n; i++) { D.quad(P(prof[0][0], i, 0), P(prof[0][0], i+1, 0), P(prof[5][0], i+1, 0), P(prof[5][0], i, 0), [0,1,0], top);
    for (let k = 0; k < 5; k++) { const [a, ya] = prof[k], [b, yb] = prof[k+1], m = [(a[i][0]+b[i][0])/2 - line[i][0], (ya+yb)/2 + .3, -((a[i][1]+b[i][1])/2 - line[i][1])]; M.quad(P(a, i, ya), P(a, i+1, ya), P(b, i+1, yb), P(b, i, yb), k === 2 ? [0,-1,0] : m, hull); } }
  const over = i => S[i] > total*.2 && S[i] < total*.62, open = (i, side) => side > 0 && ((i >= n-3 && i < n) || (i <= 3 && i >= 1));      // gaps where the lift platforms join
  for (const side of [1, -1]) { const e = O(side*1.98), f = O(side*3.45); let run = []; for (let i = 0; i <= n; i++) { if (open(i, side)) { if (run.length > 1) railing(kit, run); run = []; } else run.push(P(e, i, 0)); } if (run.length > 1) railing(kit, run);
    for (let i = 0; i < n; i++) if (over(i)) { for (const g of [1, -1]) kit.get('frost').quad(P(e, i, -.05), P(e, i+1, -.05), P(f, i+1, .12), P(f, i, .12), [0,g,0], col('#c6d0cf')); kit.put('rail', [.03, DARK], span(P(e, i, -.12), P(f, i, .06)), { far: 260 }); kit.put('rail', [.02, DARK], span(P(f, i, .12), P(f, i+1, .12)), { far: 260 }); } }      // contact protection over the tracks
  const flat = (poly, y) => { D.cap(poly, [], y, top); M.walls(poly, y - .35, y, hull); M.cap(poly, [], y - .35, hull, -1); };
  // east and west heads: platform, lift, stair and a pair of columns
  const E = main.at(-1), W = main[0]; flat([[43.4,-118.7],[50.9,-118.5],[50.9,-114.15],[43.4,-114.6]], LOW + .012); railing(kit, [[47.2,LOW,118.6],[49,LOW,118.55],[50.8,LOW,118.5],[50.8,LOW,116.4],[50.8,LOW,114.2]]);
  lift(kit, [49.35, -112.7], [0, -1], LOW); flat([[7.3,-58.2],[10.1,-59.6],[13.05,-58.35],[14.0,-55.8],[9.6,-54.1]], LOW + .012); railing(kit, [[7.6,LOW,57.7],[9.6,LOW,54.2],[11.7,LOW,55],[13.6,LOW,55.7]]); lift(kit, [15.25, -56.9], [-.934, .356], LOW);
  stair(kit, E, [42.16, -144.4], LOW, .7); stair(kit, W, [-10.56, -52.51], LOW, 0);
  const nav = { floors: [], walls: [], lifts: [{ name: '东侧电梯', low: [49.35, -115.3, .1], high: [49.35, -115.2, LOW] }, { name: '西侧电梯', low: [12.8, -56, .1], high: [12.6, -56, LOW] }] };
  { const L = O(1.92), R = O(-1.92); for (let i = 0; i < n; i++) { const a = line[i], b = line[i+1], l2 = (b[0]-a[0])**2 + (b[1]-a[1])**2, h0 = H(i), h1 = H(i+1); nav.floors.push({ poly: [R[i], R[i+1], L[i+1], L[i]], z: (x, y) => h0 + (h1-h0)*Math.min(1, Math.max(0, ((x-a[0])*(b[0]-a[0]) + (y-a[1])*(b[1]-a[1]))/l2)) }); }
    for (const poly of [[[43.4,-118.7],[50.8,-118.5],[50.8,-114.15],[43.4,-114.6]], [[7.3,-58.2],[10.1,-59.6],[13.05,-58.35],[13.9,-55.8],[9.6,-54.1]]]) nav.floors.push({ poly, z: () => LOW + .012 });
    for (const [p, q, land] of [[E, [42.16, -144.4], .7], [W, [-10.56, -52.51], 0]]) { const T = len(p, q), u = [(q[0]-p[0])/T, (q[1]-p[1])/T], m = [u[1], -u[0]], c = (s, d) => [p[0] + u[0]*s + m[0]*d, p[1] + u[1]*s + m[1]*d], N = Math.round(LOW/.165), r = LOW/N, flat = land ? 1.6 : 0, g = (T - flat)/N, cut = land ? Math.round(N*land) : N, z = s => s < cut*g ? LOW - s/g*r : s < cut*g + flat ? LOW - cut*r : LOW - (s - flat)/g*r;
      nav.floors.push({ poly: [c(-.8, -1.42), c(T + .1, -1.42), c(T + .1, 1.42), c(-.8, 1.42)], z: (x, y) => Math.max(.05, Math.min(LOW, z((x-p[0])*u[0] + (y-p[1])*u[1]))) }); for (const d of [-1.5, 1.5]) for (let s = 0; s < T; s += .7) { const y = z(s); nav.walls.push([c(s, d), c(Math.min(T, s + .7), d), y - 1, y + 1.4]); } }
    for (const [x, y] of [[49.35, -112.7], [15.25, -56.9]]) nav.walls.push(...[[-1.4,-1.4],[1.4,-1.4],[1.4,1.4],[-1.4,1.4]].map(([a, b], i, all) => { const [c, d] = all[(i+1)%4]; return [[x+a, y+b], [x+c, y+d], 0, 14]; })); }
  for (const [c, d] of [[[45.3,-116.9], [1,0]], [[6.9,-58.9], [.36,.93]]]) for (const s of [-1, 1]) { const x = c[0] + d[0]*s*.95, y = c[1] + d[1]*s*.95; M.prism([[x-.2,y-.28],[x+.2,y-.28],[x+.2,y+.28],[x-.2,y+.28]], [], 0, LOW - .4, col('#6d6762')); }
  { const c = [45.3, -116.9]; block(local(M, { a: c, u: [1, 0], n: [0, -1] }), -.76, .76, 4.3, 5.9, -.24, .24, .006, col('#6d6762')); }      // plate that joins the eastern pair, after a photograph by the user
  // mast, five stays to the outer edge of the deck, two back stays, foundation
  const foot = [63.3, .5, 80.9], head = [55.7, 30.9, 76.6], edge = O(2.05), white = '#d5d8d9';
  kit.put('pylon', [white], span(foot, head), { far: 5000 });
  for (let k = 0; k < 5; k++) { const i = Math.round(n*(.3 + .105*k)), a = mixP(foot, head, .985 - .018*k), b = P(edge, i, .05); kit.put('rail', [.032, white], span(a, b), { near: 200, far: 5000 }); kit.put('rail', [.06, DARK], span(b, mixP(b, a, 1.3/Math.hypot(...a.map((v, j) => v-b[j])))), { far: 300 }); }
  for (const [x, y] of [[74, -76.8], [75.1, -83.4]]) { kit.put('rail', [.045, white], span(mixP(foot, head, .99), [x, .5, -y]), { near: 200, far: 5000 }); D.box({ a: [x, y], u: [1, 0], n: [0, -1] }, -.55, .55, 0, .75, -.55, .55, col('#aeaca7')); }
  const F = [[62.2,-80],[63.2,-82.2],[68.5,-81.9],[74.6,-84.3],[76,-83.6],[74.6,-80],[74.8,-76],[73.4,-75.8],[69,-79.4]]; D.prism(F, [], 0, .5, col('#b1afaa')); for (let k = 0; k < 26; k++) { const x = 66 + (k*3.7)%7.5, y = -80.4 - ((k*1.9)%2.4) + .6; kit.put('shrub', [k % 3], spot(x, y, .5, [Math.cos(k), Math.sin(k)], .28 + (k%4)*.06), { near: 40, far: 260 }); }
  return nav;
}

export function street(kit, data) {
  const near = p => p[0] > -210 && p[0] < 190 && p[1] > -262 && p[1] < 190, rnd = (s => () => (s = (s*16807) % 2147483647)/2147483647)(4711), blocked = p => data.buildings.concat(data.context).some(b => (b.parts || [b.poly]).some(q => inPoly(...p, q)));
  // overhead line: contact and messenger wire over every track, masts beside the outer ones
  const rails = data.rails.filter(r => r.kind === 'rail').map(r => resample(r.line, 11)), all = rails.flat(), M = kit.get('steel');
  const sagged = (a, b, y) => span([a[0], y, -a[1]], [b[0], y, -b[1]]);
  rails.forEach(l => l.forEach((p, i) => { if (!near(p) || i + 1 >= l.length) return; const q = l[i+1], z = .45, k = i % 5, k1 = k + 1, sag = v => 1.35 - .75*Math.sin(Math.PI*v/5); kit.put('rail', [.008, '#4f4238'], sagged(p, q, z + 5.5), { far: 420 }); kit.put('rail', [.008, '#4f4238'], span([p[0], z + 5.5 + sag(k), -p[1]], [q[0], z + 5.5 + sag(k1), -q[1]]), { far: 420 }); kit.put('rail', [.004, '#4f4238'], span([p[0], z + 5.5, -p[1]], [p[0], z + 5.5 + sag(k), -p[1]]), { far: 160 });
    if (k === 0) { const m = len(p, q) || 1, nx = -(q[1]-p[1])/m, ny = (q[0]-p[0])/m; for (const s of [1, -1]) { const t = [p[0] + nx*s*3.1, p[1] + ny*s*3.1]; if (all.some(o => len(o, t) < 2.3) || blocked(t) || inPoly(...t, [[-78,-205],[-105,-180],[-52,-133],[-28,-160]])) continue; kit.put('catenary', [], spot(...t, .05, [-nx*s, -ny*s]), { near: 90, far: 900 }); break; } } }));
  // lamps, cars on the lanes
  for (const r of data.roads) if (r.kind === 'road' && r.w >= 6) { const c = resample(r.line, 27), L = offset(c, r.w/2 + .8);
    c.forEach((p, i) => { if (!near(p) || i + 1 >= c.length) return; const q = c[i+1], m = len(p, q) || 1, u = [(q[0]-p[0])/m, (q[1]-p[1])/m], t = L[i]; if (!blocked(t) && !(t[0] > -60 && t[0] < 20 && t[1] > -75 && t[1] < 60) && rnd() < .45) kit.put('streetlamp', [], spot(...t, ground(...t) + .05, [u[1], -u[0]]), { near: 90, far: 700 });
      if (rnd() < .42 && i) { const o = r.w >= 8 ? (rnd() < .5 ? 1.8 : -1.8) : -1.5, x = p[0] - u[1]*o, y = p[1] + u[0]*o, g = [x + u[0]*1.3, y + u[1]*1.3], b = [x - u[0]*1.3, y - u[1]*1.3], a = ground(...g), d = ground(...b); if (Math.abs(a - d) < .5 && Math.hypot(x + 162, y + 62) > 14) kit.put('car', [CARS[Math.floor(rnd()*CARS.length)]], tilt([x, y], o > 0 && r.w >= 8 ? u.map(v => -v) : u, (a + d)/2 + .1, (o > 0 && r.w >= 8 ? d - a : a - d)/2.6), { near: 70, far: 600 }); } }); }
  // parked cars: car park by the eastern lift, along the tracks
  for (const [x, ys, d] of [[54.8, [-112.4,-115.1,-120.4], [1,0]], [63.3, [-111.4,-114,-116.7], [-1,0]], [66.4,[-94.7],[.2,-1]], [75.2, [-109.8,-112.4,-115.2,-117.8], [1,0]], [56.5, [-131.5,-134.2,-139.6,-142.2], [1,0]], [68.6, [-131.4,-136.8,-139.5], [-1,0]]]) for (const y of ys) if (!blocked([x, y])) kit.put('car', [CARS[Math.floor(rnd()*CARS.length)]], spot(x, y, .09, d), { near: 70, far: 600 });
  // Europaplatz: signals, signs, the clipped red hedge in front of the letters
  for (const [x, y, a] of [[-148.6,-73,2.5], [-163.9,-75.2,-.4], [-151.6,-61.6,3.6], [-139.5,-92.5,2.4]]) kit.put('signal', [], spot(x, y, ground(x, y) + .1, [Math.cos(a), Math.sin(a)]), { near: 80, far: 500 });
  for (const l of [[[-160.2,-43.4],[-157.6,-51.5],[-153.4,-61.2]], [[-164.6,-88.6],[-161.4,-94.4]], [[-162.2,-87.2],[-158.4,-93.8]]]) for (const p of resample(l, .8)) kit.put('hedge', [Math.floor(rnd()*2)], spot(...p, ground(...p) + .06, [Math.cos(1.2), Math.sin(1.2)]), { near: 50, far: 420 });
}
const CARS = ['#e9eaea', '#e9eaea', '#26292c', '#26292c', '#8b9094', '#8b9094', '#5a6066', '#7a2420', '#2f4866'];
function tilt([x, y], u, z, slope) { const m = spot(x, y, z, u), e = m.elements, l = Math.hypot(1, slope); e[0] = u[0]/l; e[1] = slope/l; e[2] = -u[1]/l; const X = [e[0], e[1], e[2]], Z = [e[8], e[9], e[10]]; e[4] = Z[1]*X[2]-Z[2]*X[1]; e[5] = Z[2]*X[0]-Z[0]*X[2]; e[6] = Z[0]*X[1]-Z[1]*X[0]; return m; }
