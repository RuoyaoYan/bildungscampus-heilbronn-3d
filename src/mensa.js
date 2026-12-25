// The canteen: two grass hills, cut apart by the diagonal passage, with an egg-shaped courtyard and an oval light well.
// Outlines come from OpenStreetMap and are rounded. The heights of the cut edges were measured on five photographs by Roland
// Halbe (2020): camera positions solved from the facades of L, M and V, errors about 1 to 2 px; the doors come out at 2.44 m.
const BIG = [[-56.4,-40.9,0],[-55.8,-41.1,.26],[-54.5,-41.6,.89],[-52.9,-42,1.56],[-50.9,-42.1,2.3],[-48.9,-42,3.08],[-47.1,-41.7,3.85],[-44.6,-41,4.44],[-42.1,-40.1,4.77],[-39.8,-39.1,4.84],[-37.4,-37.9,4.75],[-33.8,-35.6,4.58],[-31,-33,4.3],[-29.6,-31.3,3.95],[-28.2,-29.3,3.35],[-27.1,-27.5,2.6],[-26,-25.4,1.65],[-25.2,-23.1,.95],[-25,-21.7,.6],[-25.1,-19.8,.25],[-25.7,-17.6,0]];
const SMALL = [[-18.2,-44.7,0],[-20.8,-42.8,.6],[-23.5,-41.5,1.25],[-25.3,-41,1.65],[-26.6,-40.7,2],[-28.8,-40.6,2.65],[-30.5,-40.7,3.3],[-31.9,-41,3.65],[-34.9,-42.1,3.95],[-36.4,-42.9,4.05],[-38.5,-44.4,4],[-40.2,-46.3,3.55],[-41.4,-48.1,2.75],[-41.6,-48.8,2.1],[-41.8,-49.6,1.35],[-41.9,-50.5,.85],[-41.8,-51.3,.55],[-41,-52.5,.25],[-40.2,-53.3,0]];
import { hex, pipe, smooth, spot } from './parts.js';
import { COURTYARD, GATES } from './interior.js';
const DEEP = -4.7, H = Math.hypot, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v)*t), S = (p, z) => [p[0], z, -p[1]];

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

// Hill with the measured edge profile: points [x, y, height] along the cut, in order.
function hill(poly, profile, dome) {
  const n = 180, line = rounded(poly, n, 26), c = middle(line), at = profile.map(q => nearest(line, q)), dir = ((at[2] - at[0] + n) % n) < n/2 ? 1 : -1, steps = i => (dir*(i - at[0]) + 2*n) % n, S0 = at.map(steps), last = S0.at(-1);
  const raw = line.map((_, i) => { const s = steps(i); if (s >= last) return 0; let k = 0; while (S0[k+1] <= s) k++; return profile[k][2] + (profile[k+1][2] - profile[k][2])*(s - S0[k])/(S0[k+1] - S0[k]); });
  let edge = raw; for (let k = 0; k < 5; k++) edge = edge.map((v, i) => raw[i] === 0 ? 0 : (edge[(i+n-1)%n] + 2*v + edge[(i+1)%n])/4);
  // Called some hundred thousand times while loading: the same sums as before in flat arrays, and every point only once.
  const LX = Float64Array.from(line, q => q[0]), LY = Float64Array.from(line, q => q[1]), vx = new Float64Array(n), vy = new Float64Array(n), d = new Float64Array(n), tan = new Float64Array(n), known = new Map();
  const height = p => { let row = known.get(p[0]); if (!row) known.set(p[0], row = new Map()); let z = row.get(p[1]); if (z === undefined) row.set(p[1], z = heightAt(p)); return z; };
  const heightAt = p => {      // mean-value interpolation of the edge heights plus a low dome: smooth everywhere
    let sw = 0, sz = 0, r = 0; for (let i = 0; i < n; i++) { vx[i] = LX[i] - p[0]; vy[i] = LY[i] - p[1]; d[i] = H(vx[i], vy[i]); if (d[i] < 1e-4) return edge[i]; }
    for (let i = 0; i < n; i++) { const j = i + 1 === n ? 0 : i + 1; tan[i] = Math.tan(Math.atan2(vx[i]*vy[j]-vy[i]*vx[j], vx[i]*vx[j]+vy[i]*vy[j])/2); } for (let i = 0; i < n; i++) { const w = (tan[i ? i - 1 : n - 1] + tan[i])/d[i]; sw += w; sz += w*edge[i]; }
    const ux = p[0]-c[0], uy = p[1]-c[1], l = H(ux, uy); if (l > 1e-6) for (let i = 0; i < n; i++) { const j = i + 1 === n ? 0 : i + 1, ex = LX[j]-LX[i], ey = LY[j]-LY[i], D = ux*ey - uy*ex; if (Math.abs(D) < 1e-9) continue; const ax = LX[i]-c[0], ay = LY[i]-c[1], t = (ax*ey - ay*ex)/D, s = (ax*uy - ay*ux)/D; if (t > 0 && s >= 0 && s <= 1) { r = 1/t; break; } }
    return sz/sw + dome*(1 - Math.min(1, r)**2); };
  return { line, edge, height, c, order: Array.from({ length: last + 1 }, (_, s) => (at[0] + dir*s + 2*n) % n), dir };
}
const egg = ([x, y], a, b, ang, n = 96) => Array.from({ length: n }, (_, i) => { const t = i*2*Math.PI/n, u = a*Math.cos(t), v = b*Math.sin(t)*(1 - .22*Math.cos(t)); return [x + u*Math.cos(ang) - v*Math.sin(ang), y + u*Math.sin(ang) + v*Math.cos(ang)]; });

export function plan(mounds) {
  const [big, small] = [...mounds].sort((a, b) => b.h - a.h), eye = rounded(COURTYARD, 96, 3), well = egg([-17.9, -32.7], 2.9, 2.2, -.05), near = p => nearest(eye, p);
  const H0 = hill(big.poly, BIG, .9), H1 = hill(small.poly, SMALL, .45);
  return { eye, well, gates: GATES.map(near), holes: [H0.line, well].map(l => l.map(p => p)),
    hills: [{ ...H0, eye, doors: [[-42.4, -40.2], [-40.6, -39.4], [-39.2, -38.8], [-37.6, -38]] }, H1] };
}

const PALE = hex('#d9d8d2'), BAND = hex('#b9bbb8'), DARK = hex('#33383a'), PORTAL = hex('#6b675f'), GLASS = hex('#4c625c'), CLEAR = hex('#a9c6bd'), PANE = hex('#93aca4'), STONES = hex('#4b4b4a'), LOW = hex('#74904a'), TOP = hex('#7f9b51');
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

export function mensa(kit, { hills, eye, well, gates }) {
  const leaves = [];
  for (const q of hills) {
    const { line, edge, height, c, order } = q, steps = p => order.reduce((b, i, k) => H(line[i][0]-p[0], line[i][1]-p[1]) < H(line[order[b]][0]-p[0], line[order[b]][1]-p[1]) ? k : b, 0), n = line.length, N = 18, G = kit.get('grass'), inner = q.eye && line.map(p => { const e = middle(q.eye), a = Math.atan2(p[1]-e[1], p[0]-e[0]); return q.eye.reduce((b, v) => { const d = Math.abs(((Math.atan2(v[1]-e[1], v[0]-e[0]) - a + 9.4248) % 6.28319) - 3.14159); return d < b[0] ? [d, v] : b; }, [9])[1]; });
    const at = (i, k) => mix(line[(i+n)%n], inner ? inner[(i+n)%n] : c, k/N), Z = p => height(p) + .04, up = p => { const d = .12, a = Z([p[0]+d, p[1]]) - Z([p[0]-d, p[1]]), b = Z([p[0], p[1]+d]) - Z([p[0], p[1]-d]), l = H(a/2/d, 1, b/2/d); return [-a/2/d/l, 1/l, b/2/d/l]; };
    const grid = Array.from({ length: n }, (_, i) => Array.from({ length: N + 1 }, (_, k) => { const p = at(i, k), s = k ? p : mix(p, at(i, N), .012); return { P: S(p, k ? Z(p) : edge[i] + .04), N: up(s), t: [p[0], p[1]], z: Z(s) }; }));
    for (let i = 0; i < n; i++) for (let k = 0; k < N; k++) { const v = [grid[i][k], grid[(i+1)%n][k], grid[(i+1)%n][k+1], grid[i][k+1]]; smooth(G, v.map(w => w.P), v.map(w => w.N), v.map(w => w.t), LOW.clone().lerp(TOP, Math.min(1, v[0].z/3.5))); }
    // kerb, dark gravel strip, metal band and curved glass front
    const z = add => (p, i, d) => (d ? height(p) : edge[i]) + add, tall = order.filter(i => edge[i] > .02), high = order, sill = i => Math.max(0, edge[i] - 1.2);
    strip(kit.get('concrete'), line, ring(line), -.06, .1, (p, i) => edge[i] + .075, PALE); strip(kit.get('gravel'), line, tall, .1, i => .1 + .52*Math.min(1, edge[i]/.7), z(.07), STONES);
    band(kit.get('concrete'), line, ring(line), i => Math.max(0, edge[i] - .06), i => edge[i] + .075, PALE, { off: .06 });
    band(kit.get('paint'), line, tall, i => Math.max(0, edge[i] - .5), i => edge[i] + .02, BAND, { off: .03 }); band(kit.get('paint'), line, tall, sill, i => Math.max(0, edge[i] - .53), BAND, { off: .03 }); band(kit.get('paint'), line, tall, i => Math.max(0, edge[i] - .55), i => Math.max(0, edge[i] - .48), DARK, { off: .015 });
    const doors = (q.doors || []).map(steps), inDoor = i => { const k = order.indexOf(i); return [0, 2].some(d => doors.length && k >= Math.min(doors[d], doors[d+1]) && k < Math.max(doors[d], doors[d+1])); };
    for (let k = 0; k + 1 < tall.length; k++) { const door = inDoor(tall[k]); band(kit.get('pane'), line, [tall[k], tall[k+1]], () => door ? 2.44 : 0, sill, PANE, { off: -.05, both: true }); if (!door) band(kit.get('paint'), line, [tall[k], tall[k+1]], () => 0, i => Math.min(.09, edge[i]), DARK, { off: 0 }); } band(kit.get('paint'), line, tall, i => Math.max(0, sill(i) - .05), sill, DARK, { off: .01 });
    const posts = []; every(line, tall, 2.2, i => { if (sill(i) > .15) { const m = normal(line, i); pipe(kit.get('paint'), [S([line[i][0] - m[0]*.03, line[i][1] - m[1]*.03], 0), S([line[i][0] - m[0]*.03, line[i][1] - m[1]*.03], sill(i))], .035, 6, DARK); posts.push(i); } });
    if (q.doors) for (let k = 0; k < q.doors.length; k += 2) { const a = steps(q.doors[k]), b = steps(q.doors[k+1]), run = order.slice(Math.min(a, b), Math.max(a, b) + 1), mid = run[run.length >> 1], up = (i, d, z) => { const m = normal(line, i); return S([line[i][0] + m[0]*d, line[i][1] + m[1]*d], z); };
      band(kit.get('paint'), line, run, () => 2.44, () => 2.6, PORTAL, { off: .1 }); band(kit.get('paint'), line, run, () => 3.2, () => 3.3, PORTAL, { off: .1 }); band(kit.get('steel'), line, run, () => 2.6, () => 3.2, hex('#4a5052'), { off: .02 });
      for (const i of [run[0], run.at(-1)]) pipe(kit.get('paint'), [up(i, .05, 0), up(i, .05, 3.3)], .09, 4, PORTAL); leaves.push({ a: line[run[0]], b: line[run.at(-1)], z: .05, h: 2.38, room: c }); }
    balustrade(kit, line, high, i => edge[i] + .07, 1.12); for (const i of [high[0], high.at(-1)]) { const m = normal(line, i), p = [line[i][0] - m[0]*.07, line[i][1] - m[1]*.07]; pipe(kit.get('steel'), [S(p, edge[i]), S(p, edge[i] + 1.19)], .021, 8, hex('#c9cdce')); }
  }
  pit(kit, eye, p => hills[0].height(p) + .04, 'wood', gates); pit(kit, well, () => .05, 'stone'); furniture(kit); return leaves;
}
// Courtyard or light well: a real opening down to the level of the dining hall, glazed all round.
function pit(kit, l, z, floor, gates) {
  const idx = ring(l), top = l.map(z), c = middle(l), wood = floor === 'wood';
  kit.get(floor).cap(l, [], DEEP, wood ? hex('#c9a778') : hex('#b9b3a6')); if (wood) l.forEach((p, i) => band(kit.get('pane'), l, [i, (i+1)%l.length], () => DEEP + (gates.some(g => Math.abs(i - g + .5) < 4) ? 2.4 : 0), i => top[i] - .55, PANE, { both: true })); else band(kit.get('pane'), l, idx, () => DEEP, i => top[i] - .8, PANE, { both: true });
  band(kit.get('concrete'), l, idx, i => top[i] - (wood ? .55 : .8), i => top[i] + (wood ? .16 : .01), PALE, { sgn: -1, off: -.02 }); if (wood) band(kit.get('concrete'), l, idx, i => top[i] - .05, i => top[i] + .16, PALE, { off: .3 });
  if (wood) { strip(kit.get('concrete'), l, idx, -.3, .02, (p, i) => top[i] + .16, PALE); strip(kit.get('gravel'), l, idx, -1.05, -.3, p => z(p) + .035, STONES); }
  else { strip(kit.get('steel'), l, idx, -.42, -.03, () => .062, hex('#6a6d6c')); strip(kit.get('steel'), l, idx, -.05, .03, () => .09, hex('#c9cdce')); for (let k = 0; k < l.length; k++) for (const t of [.12, .22, .32]) { const n = normal(l, k), a = [l[k][0] + n[0]*(t - .035), l[k][1] + n[1]*(t - .035)], b = [l[k][0] + n[0]*(t + .035), l[k][1] + n[1]*(t + .035)], u = [-n[1]*.05, n[0]*.05]; kit.get('paint', true).quad(S([a[0]-u[0], a[1]-u[1]], .067), S([b[0]-u[0], b[1]-u[1]], .067), S([b[0]+u[0], b[1]+u[1]], .067), S([a[0]+u[0], a[1]+u[1]], .067), [0, 1, 0], hex('#1c1e1e')); } }      // drain grating
  every(l, idx, 1.7, i => { const n = normal(l, i), p = [l[i][0] - n[0]*.05, l[i][1] - n[1]*.05]; pipe(kit.get('paint'), [S(p, DEEP), S(p, top[i] - .55)], .035, 5, DARK); });
  if (wood) { const n = l.length, a = l[0], b = l[n/2], m = kit.get('steel'), k = H(b[0]-a[0], b[1]-a[1]), u = [(b[0]-a[0])/k, (b[1]-a[1])/k], e = { a, u, n: [u[1], -u[0]], len: k }, y = Math.min(top[0], top[n/2]); m.box(e, 0, k, y - .42, y - .1, -.14, .14, hex('#7d8583')); }
  balustrade(kit, l, idx, i => top[i] + (wood ? .16 : .04), 1.1);
}

// Things on the square around the hills, positions solved from the same photographs.
function furniture(kit) {
  const seat = (c, a, b, ang) => { const l = egg(c, a, b, ang, 72), idx = ring(l), W = kit.get('concrete'); band(kit.get('paint'), l, idx, () => .04, () => .42, hex('#4d4a44'), { off: -.22 }); band(W, l, idx, () => .42, () => .54, hex('#e4ddcb')); W.cap(l, [], .54, hex('#e9e2d0')); W.cap(l, [], .42, hex('#8d887c'), -1); };
  seat([-17.2, -19.7], 3.9, 2.9, .5); seat([-59.8, -49.6], 2.9, 2.2, .3);      // round benches with a tree in the middle
  for (const [x, y] of [[-45.6, -54.1], [-27.1, -60.1]]) kit.put('spotmast', [], spot(x, y, .045, [.92, -.39]), { far: 700 });
  kit.put('fingerpost', [], spot(-13.8, -41, .045, [.38, .92]), { far: 260 });
}
