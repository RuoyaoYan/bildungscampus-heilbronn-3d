// The canteen: two grass hills, cut apart by the diagonal passage, with an egg-shaped courtyard and an oval light well.
// Outlines come from OpenStreetMap and are rounded; heights and details follow the photographs on Auer Weber's project page.
import { hex, pipe, smooth } from './parts.js';
const DEEP = -3.9, H = Math.hypot, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v)*t), S = (p, z) => [p[0], z, -p[1]];

// Closed curve: Catmull-Rom through the mapped points, evened out, then `n` points at equal distance.
function rounded(poly, n, passes) {
  const m = poly.length, raw = []; for (let i = 0; i < m; i++) { const [a, b, c, d] = [-1, 0, 1, 2].map(k => poly[(i+k+m)%m]); for (let k = 0; k < 24; k++) { const t = k/24; raw.push([0, 1].map(j => .5*(2*b[j] + (c[j]-a[j])*t + (2*a[j]-5*b[j]+4*c[j]-d[j])*t*t + (3*b[j]-a[j]-3*c[j]+d[j])*t*t*t))); } }
  const even = l => { const s = [0]; l.forEach((p, i) => { const q = l[(i+1)%l.length]; s.push(s[i] + H(q[0]-p[0], q[1]-p[1])); }); const out = []; let i = 0; for (let k = 0; k < n; k++) { const v = s.at(-1)*k/n; while (s[i+1] < v) i++; out.push(mix(l[i], l[(i+1)%l.length], (v - s[i])/(s[i+1]-s[i] || 1))); } return out; };
  let c = even(raw); const area = l => l.reduce((s, p, i) => { const q = l[(i+1)%l.length]; return s + p[0]*q[1] - q[0]*p[1]; }, 0)/2, a0 = area(c), o = middle(c);
  for (let k = 0; k < passes; k++) c = c.map((p, i) => { const a = c[(i+n-1)%n], b = c[(i+1)%n]; return [(a[0]+2*p[0]+b[0])/4, (a[1]+2*p[1]+b[1])/4]; });
  const f = Math.sqrt(a0/area(c)); c = c.map(p => [o[0] + (p[0]-o[0])*f, o[1] + (p[1]-o[1])*f]); return a0 < 0 ? c.reverse() : c;
}
const middle = l => l.reduce((s, p) => [s[0] + p[0]/l.length, s[1] + p[1]/l.length], [0, 0]);
const nearest = (l, q) => l.reduce((b, p, i) => H(p[0]-q[0], p[1]-q[1]) < H(l[b][0]-q[0], l[b][1]-q[1]) ? i : b, 0);

// Hill: `low` is where the cut edge leaves the ground, `peak` its highest point, `end` where it is back on the ground.
function hill(poly, { low, peak, end, h, dome }) {
  const n = 180, line = rounded(poly, n, 26), c = middle(line), [i0, i1, i2] = [low, peak, end].map(q => nearest(line, q)), dir = ((i1 - i0 + n) % n) < n/2 ? 1 : -1, steps = (a, b) => (dir*(b - a) + 2*n) % n, up = steps(i0, i1), down = steps(i1, i2);
  const edge = line.map((_, i) => { const s = steps(i0, i); return s <= up ? h*Math.sin(Math.PI/2*s/up)**1.5 : s < up + down ? h*Math.cos(Math.PI/2*(s - up)/down)**2 : 0; });
  const height = p => {      // mean-value interpolation of the edge heights plus a low dome: smooth everywhere
    let sw = 0, sz = 0, r = 0; const v = line.map(q => [q[0]-p[0], q[1]-p[1]]), d = v.map(q => H(...q)), k0 = d.findIndex(q => q < 1e-4); if (k0 >= 0) return edge[k0];
    const tan = v.map((a, i) => { const j = (i+1)%n, b = v[j]; return Math.tan(Math.atan2(a[0]*b[1]-a[1]*b[0], a[0]*b[0]+a[1]*b[1])/2); }); for (let i = 0; i < n; i++) { const w = (tan[(i+n-1)%n] + tan[i])/d[i]; sw += w; sz += w*edge[i]; }
    const u = [p[0]-c[0], p[1]-c[1]], l = H(...u); if (l > 1e-6) for (let i = 0; i < n; i++) { const a = line[i], b = line[(i+1)%n], e = [b[0]-a[0], b[1]-a[1]], D = u[0]*e[1] - u[1]*e[0]; if (Math.abs(D) < 1e-9) continue; const A = [a[0]-c[0], a[1]-c[1]], t = (A[0]*e[1] - A[1]*e[0])/D, s = (A[0]*u[1] - A[1]*u[0])/D; if (t > 0 && s >= 0 && s <= 1) { r = 1/t; break; } }
    return sz/sw + dome*(1 - Math.min(1, r)**2); };
  return { line, edge, height, c, order: Array.from({ length: up + down + 1 }, (_, s) => (i0 + dir*s + 2*n) % n), dir };
}
const egg = ([x, y], a, b, ang, n = 96) => Array.from({ length: n }, (_, i) => { const t = i*2*Math.PI/n, u = a*Math.cos(t), v = b*Math.sin(t)*(1 - .22*Math.cos(t)); return [x + u*Math.cos(ang) - v*Math.sin(ang), y + u*Math.sin(ang) + v*Math.cos(ang)]; });

export function plan(mounds) {
  const [big, small] = [...mounds].sort((a, b) => b.h - a.h), eye = egg([-48.6, -23.4], 5, 3.7, 1.0), well = egg([-18.5, -31], 3.9, 2.3, -.5);
  return { eye, well, holes: [eye.map(p => p), well.map(p => p)],
    hills: [{ ...hill(big.poly, { low: [-25.1, -20.5], peak: [-46.5, -41.6], end: [-60.6, -33], h: 3.7, dome: .75 }), eye, doors: true }, hill(small.poly, { low: [-18.9, -44.2], peak: [-40.4, -47], end: [-39.5, -54.4], h: 3.2, dome: .3 })] };
}

const PALE = hex('#d9d8d2'), BAND = hex('#b9bbb8'), DARK = hex('#33383a'), GLASS = hex('#4c625c'), CLEAR = hex('#a9c6bd'), STONES = hex('#4b4b4a'), LOW = hex('#74904a'), TOP = hex('#7f9b51');
const normal = (l, i, s = 1) => { const n = l.length, a = l[(i+n-1)%n], b = l[(i+1)%n], k = H(b[0]-a[0], b[1]-a[1]); return [(b[1]-a[1])/k*s, -(b[0]-a[0])/k*s]; };
// Upright band between two heights along a curve, shaded as one curved surface; `both` adds the back.
function band(m, l, idx, lo, hi, c, { sgn = 1, off = 0, both = false } = {}) {
  let run = 0; for (let k = 0; k + 1 < idx.length; k++) { const i = idx[k], j = idx[k+1], ni = normal(l, i), nj = normal(l, j), p = [l[i][0] + ni[0]*off, l[i][1] + ni[1]*off], q = [l[j][0] + nj[0]*off, l[j][1] + nj[1]*off], d = H(q[0]-p[0], q[1]-p[1]), y = [lo(i), lo(j), hi(j), hi(i)];
    if (y[2] - y[1] > .004 || y[3] - y[0] > .004) for (const g of both ? [1, -1] : [sgn]) { const N = [[ni[0]*g, 0, -ni[1]*g], [nj[0]*g, 0, -nj[1]*g]]; smooth(m, [S(p, y[0]), S(q, y[1]), S(q, Math.max(y[1], y[2])), S(p, Math.max(y[0], y[3]))], [N[0], N[1], N[1], N[0]], [[run, y[0]], [run + d, y[1]], [run + d, y[2]], [run, y[3]]], c); } run += d; }
}
// Flat strip that lies on the hill, from `a` to `b` metres inside the edge.
function strip(m, l, idx, a, b, z, c, sgn = 1) {
  for (let k = 0; k + 1 < idx.length; k++) { const Q = (i, d) => { const n = normal(l, i, sgn), p = [l[i][0] - n[0]*d, l[i][1] - n[1]*d]; return S(p, z(p, i, d)); }, [i, j] = [idx[k], idx[k+1]]; const w = v => typeof b === 'function' ? b(v) : b; m.quad(Q(i, a), Q(j, a), Q(j, w(j)), Q(i, w(i)), [0, 1, 0], c); }
}
// Glass balustrade: panes on the kerb, thin joints and a round steel handrail.
function balustrade(kit, l, idx, foot, h) {
  band(kit.get('clear'), l, idx, i => foot(i), i => foot(i) + h, CLEAR, { both: true, off: -.07 }); const P = i => { const n = normal(l, i); return [l[i][0] - n[0]*.07, l[i][1] - n[1]*.07]; };
  pipe(kit.get('steel'), idx.map(i => S(P(i), foot(i) + h)), .021, 8, hex('#c9cdce')); every(l, idx, 1.9, i => pipe(kit.get('steel', true), [S(P(i), foot(i)), S(P(i), foot(i) + h)], .007, 5, hex('#8f9a99')));
}
function every(l, idx, step, f) { let s = 0, next = 0; idx.forEach((i, k) => { if (k) s += H(l[i][0]-l[idx[k-1]][0], l[i][1]-l[idx[k-1]][1]); if (s >= next) { f(i, k); next += step; } }); }
const ring = l => [...l.keys(), 0];

export function mensa(kit, { hills, eye, well }) {
  for (const q of hills) {
    const { line, edge, height, c, order } = q, n = line.length, N = 18, G = kit.get('grass'), inner = q.eye && line.map(p => { const e = middle(q.eye), a = Math.atan2(p[1]-e[1], p[0]-e[0]); return q.eye.reduce((b, v) => { const d = Math.abs(((Math.atan2(v[1]-e[1], v[0]-e[0]) - a + 9.4248) % 6.28319) - 3.14159); return d < b[0] ? [d, v] : b; }, [9])[1]; });
    const at = (i, k) => mix(line[(i+n)%n], inner ? inner[(i+n)%n] : c, k/N), Z = p => height(p) + .04, up = p => { const d = .12, a = Z([p[0]+d, p[1]]) - Z([p[0]-d, p[1]]), b = Z([p[0], p[1]+d]) - Z([p[0], p[1]-d]), l = H(a/2/d, 1, b/2/d); return [-a/2/d/l, 1/l, b/2/d/l]; };
    const grid = Array.from({ length: n }, (_, i) => Array.from({ length: N + 1 }, (_, k) => { const p = at(i, k), s = k ? p : mix(p, at(i, N), .012); return { P: S(p, k ? Z(p) : edge[i] + .04), N: up(s), t: [p[0], p[1]], z: Z(s) }; }));
    for (let i = 0; i < n; i++) for (let k = 0; k < N; k++) { const v = [grid[i][k], grid[(i+1)%n][k], grid[(i+1)%n][k+1], grid[i][k+1]]; smooth(G, v.map(w => w.P), v.map(w => w.N), v.map(w => w.t), LOW.clone().lerp(TOP, Math.min(1, v[0].z/3.5))); }
    // kerb, dark gravel strip, metal band and curved glass front
    const z = add => (p, i, d) => (d ? height(p) : edge[i]) + add, tall = order.filter(i => edge[i] > .02), high = order.filter(i => edge[i] > .3), sill = i => Math.max(0, edge[i] - .82);
    strip(kit.get('concrete'), line, ring(line), -.06, .1, (p, i) => edge[i] + .075, PALE); strip(kit.get('gravel'), line, tall, .1, i => .1 + .52*Math.min(1, edge[i]/.7), z(.07), STONES);
    band(kit.get('concrete'), line, ring(line), i => Math.max(0, edge[i] - .06), i => edge[i] + .075, PALE, { off: .06 });
    band(kit.get('paint'), line, tall, i => Math.max(0, edge[i] - .4), i => edge[i] + .02, BAND, { off: .03 }); band(kit.get('paint'), line, tall, sill, i => Math.max(0, edge[i] - .425), BAND, { off: .03 }); band(kit.get('paint'), line, tall, i => Math.max(0, edge[i] - .45), i => Math.max(0, edge[i] - .38), DARK, { off: .015 });
    band(kit.get('glass'), line, tall, () => 0, sill, GLASS, { off: -.05 }); band(kit.get('paint'), line, tall, () => 0, i => Math.min(.09, edge[i]), DARK, { off: 0 }); band(kit.get('paint'), line, tall, i => Math.max(0, sill(i) - .05), sill, DARK, { off: .01 });
    const posts = []; every(line, tall, 2.2, i => { if (sill(i) > .15) { const m = normal(line, i); pipe(kit.get('paint'), [S([line[i][0] - m[0]*.03, line[i][1] - m[1]*.03], 0), S([line[i][0] - m[0]*.03, line[i][1] - m[1]*.03], sill(i))], .035, 6, DARK); posts.push(i); } });
    if (q.doors) { const o = posts.map(i => order.indexOf(i)); for (const k of o.map((v, j) => j).filter(j => sill(order[o[j]]) > 2.55 && o[j+1] !== undefined).slice(2, 5).filter((_, j) => j !== 1)) { const span = order.slice(o[k], o[k+1] + 1), mid = span[span.length >> 1];
      band(kit.get('paint'), line, span, () => 2.3, () => 2.42, DARK, { off: .05 }); band(kit.get('paint'), line, span, () => .02, () => .14, DARK, { off: .03 }); for (const i of [span[0], mid, span.at(-1)]) { const m = normal(line, i); pipe(kit.get('paint'), [S([line[i][0] + m[0]*.02, line[i][1] + m[1]*.02], 0), S([line[i][0] + m[0]*.02, line[i][1] + m[1]*.02], 2.4)], .055, 6, DARK); } } }
    balustrade(kit, line, high, i => edge[i] + .07, 1.0);
  }
  pit(kit, eye, p => hills[0].height(p) + .04, 'wood'); pit(kit, well, () => .05, 'stone');
}
// Courtyard or light well: a real opening down to the level of the dining hall, glazed all round.
function pit(kit, l, z, floor) {
  const idx = ring(l), top = l.map(z), c = middle(l), wood = floor === 'wood';
  kit.get(floor).cap(l, [], DEEP, wood ? hex('#c9a778') : hex('#c8c5bd')); band(kit.get('glass'), l, idx, () => DEEP, i => top[i] - .55, GLASS, { sgn: -1 }); band(kit.get('concrete'), l, idx, i => top[i] - .55, i => top[i] + .08, PALE, { sgn: -1, off: -.02 }); band(kit.get('concrete'), l, idx, i => top[i] - .05, i => top[i] + .08, PALE, { off: .3 });
  strip(kit.get('concrete'), l, idx, -.3, .02, (p, i) => top[i] + .08, PALE); if (wood) strip(kit.get('gravel'), l, idx, -.75, -.3, p => z(p) + .035, STONES);
  every(l, idx, 1.7, i => { const n = normal(l, i), p = [l[i][0] - n[0]*.05, l[i][1] - n[1]*.05]; pipe(kit.get('paint'), [S(p, DEEP), S(p, top[i] - .55)], .035, 5, DARK); });
  if (wood) { const n = l.length, a = l[0], b = l[n/2], m = kit.get('concrete'), k = H(b[0]-a[0], b[1]-a[1]), u = [(b[0]-a[0])/k, (b[1]-a[1])/k], e = { a, u, n: [u[1], -u[0]], len: k }, y = Math.min(top[0], top[n/2]); m.box(e, 0, k, y - .55, y - .1, -.17, .17, PALE); }
  balustrade(kit, l, idx, i => top[i] + .08, 1.0);
}
