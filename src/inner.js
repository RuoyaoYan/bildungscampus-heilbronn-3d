// Toolkit for the rooms inside the buildings: a plan frame in metres (s along the entrance front, d into the house), from which floors,
// walls, windows, stairs, lifts, lamps and furniture are drawn; everything also leaves its trace in the walk plan.
import { block, hex, local, pipe, place, spot } from './parts.js';
const H = Math.hypot, TAU = Math.PI*2;
export const S3 = (p, z) => [p[0], z, -p[1]], tone = (c, k) => c.clone().multiplyScalar(k), seeded = s => () => (s = (s*16807) % 2147483647)/2147483647;
export const inside = (x, y, p) => { let r = false; for (let i = 0, j = p.length-1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0]-p[i][0])*(y-p[i][1])/(p[j][1]-p[i][1])+p[i][0]) r = !r; return r; };
export const area = p => p.reduce((s, a, i) => { const b = p[(i+1)%p.length]; return s + a[0]*b[1] - b[0]*a[1]; }, 0)/2;
export const ccw = p => area(p) > 0 ? p : [...p].reverse(), rect = (a, b, c, d) => [[a, c], [b, c], [b, d], [a, d]];
export const LOOK = { wall: '#e9e6df', floor: '#a7a39a', floorMat: 'polished', ceil: '#efede8', frame: '#4a4d50', door: '#e4e1da', lamp: 'bar' };

const FLAT = /^(whiteboard|wallscreen|cabinet|reception|kitchenette|shutdoor)$/;      // parts with a front; they turn round in a mirrored plan frame
export class Inner {
  constructor(kit, { A, u, n, poly, open = [], look = {}, seed = 7 }) {
    Object.assign(this, { kit, A, u, n, poly, open, look: { ...LOOK, ...look }, rnd: seeded(seed), nav: { floors: [], walls: [], posts: [], seats: [], lifts: [] }, drawn: new Map() });
    this.F = { a: A, u, n }; this.mirror = u[0]*n[1] - u[1]*n[0] < 0; if (poly) { this.own = poly.map(p => this.back(p)); const s = this.own.map(p => p[0]), d = this.own.map(p => p[1]); this.box = [Math.min(...s), Math.max(...s), Math.min(...d), Math.max(...d)]; }
  }
  q(s, d) { return [this.A[0] + this.u[0]*s + this.n[0]*d, this.A[1] + this.u[1]*s + this.n[1]*d]; }
  back([x, y]) { x -= this.A[0]; y -= this.A[1]; return [x*this.u[0] + y*this.u[1], x*this.n[0] + y*this.n[1]]; }
  sub(s, d, turn = 0, flip = false) {      // a second frame on the same kit, turned by quarter turns, for things drawn along another axis
    const c = [1, 0, -1, 0][turn & 3], k = [0, 1, 0, -1][turn & 3], u = [this.u[0]*c + this.n[0]*k, this.u[1]*c + this.n[1]*k], n = [this.n[0]*c - this.u[0]*k, this.n[1]*c - this.u[1]*k].map(v => flip ? -v : v), o = Object.create(this); return Object.assign(o, { A: this.q(s, d), u, n, F: { a: this.q(s, d), u, n } });
  }
  dir(a) { return [this.u[0]*Math.cos(a) + this.n[0]*Math.sin(a), this.u[1]*Math.cos(a) + this.n[1]*Math.sin(a)]; }
  B(mat, s0, s1, z0, z1, d0, d1, c, r = .006, skip) { block(local(this.kit.get(mat), this.F), s0, s1, z0, z1, d0, d1, r, typeof c === 'string' ? hex(c) : c, skip); }
  put(name, args, s, d, z, a = 0, o = {}, k = 1) { if (this.own && !this.free(s, d, .25)) return false; if (this.mirror && FLAT.test(name)) a += Math.PI; this.kit.put(name, args, spot(...this.q(s, d), z, this.dir(a), k), { near: 16, far: 60, ...o }); return true; }
  free(s, d, m = .25) { const [x, y] = this.q(s, d), P = this.poly; if (!inside(x, y, P)) return false; return P.every((a, i) => { const b = P[(i+1)%P.length], u = b[0]-a[0], v = b[1]-a[1], t = Math.max(0, Math.min(1, ((x-a[0])*u + (y-a[1])*v)/(u*u + v*v))); return H(a[0]+u*t-x, a[1]+v*t-y) > m; }); }
  line(a, b, lo, hi) { this.nav.walls.push([this.q(...a), this.q(...b), lo, hi]); }
  ring(s0, s1, d0, d1, lo, hi) { const p = rect(s0, s1, d0, d1); p.forEach((v, i) => this.line(v, p[(i+1)%4], lo, hi)); }
  thing(s, d, w, h, a, lo, hi) { const c = Math.cos(a), k = Math.sin(a), p = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => [s + x*c - y*k, d + x*k + y*c]); p.forEach((v, i) => this.line(v, p[(i+1)%4], lo, hi)); }
  seat(s, d, z, a) { const f = this.dir(a); this.nav.seats.push([...this.q(s, d), z, Math.atan2(f[0], -f[1])]); }
  walk(poly, z, holes = []) { this.nav.floors.push({ poly: poly.map(p => this.q(...p)), z: typeof z === 'function' ? z : () => z, holes: holes.map(h => h.map(p => this.q(...p))) }); }

  // --- horizontal faces; polygons in plan coordinates, holes as polygons too
  cap(mat, poly, holes, z, c, up = 1) { const P = ccw(poly.map(p => this.q(...p))), h = holes.map(k => ccw(k.map(p => this.q(...p))).reverse()); this.kit.get(mat).cap(P, h, z, typeof c === 'string' ? hex(c) : c, up); }
  deck(poly, holes, z, under, { mat, c, ceil, ceilMat = 'plaster' } = {}) {      // floor finish at z, ceiling of the storey below at `under`, and the edges of the holes
    const L = this.look; this.cap(mat || L.floorMat, poly, holes, z, c || L.floor); this.walk(poly, z, holes); if (under === undefined) return; this.cap(ceilMat, poly, holes, under, ceil || L.ceil, -1);
    for (const h of holes) this.kit.get('plaster').walls(ccw(h.map(p => this.q(...p))), under, z, hex(ceil || L.ceil), -1);
  }
  // Wall face with soft darkening towards floor, ceiling and corners. e = edge frame, side = which way it looks.
  face(mat, e, x0, x1, y0, y1, z, side, c, full) {
    if (x1 - x0 < .004 || y1 - y0 < .004) return; const m = this.kit.get(mat), [X0, X1, Y0, Y1] = full || [x0, x1, y0, y1], K = .55, cut = (a, b, l) => [a, ...l.filter(v => v > a + .02 && v < b - .02), b];
    const xs = cut(x0, x1, [X0 + K, X1 - K].sort((a, b) => a - b)), ys = cut(y0, y1, [Y0 + K, Y1 - .5*K].sort((a, b) => a - b)), f = (x, y) => { const a = Math.min(1, Math.max(0, Math.min(x - X0, X1 - x)/K)), b = Math.min(1, Math.max(0, (y - Y0)/K)), d = Math.min(1, Math.max(0, (Y1 - y)/(.5*K))); return tone(c, (.84 + .16*a)*(.78 + .22*b)*(.88 + .12*d)); };
    const P = (x, y) => [e.a[0] + e.u[0]*x + e.n[0]*z, y, -(e.a[1] + e.u[1]*x + e.n[1]*z)], N = [e.n[0]*side, 0, -e.n[1]*side];
    for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) m.quad(P(xs[i], ys[j]), P(xs[i+1], ys[j]), P(xs[i+1], ys[j+1]), P(xs[i], ys[j+1]), N, [f(xs[i], ys[j]), f(xs[i+1], ys[j]), f(xs[i+1], ys[j+1]), f(xs[i], ys[j+1])]);
  }
  foot(e, x0, x1, z, side, y, up = 1, w = .5) {      // contact shadow of a wall on the floor or the ceiling
    const m = this.kit.get('shade'); if (!m || x1 - x0 < .05) return; const dark = hex(up > 0 ? '#a8a49e' : '#c4c1bb'), lit = hex('#ffffff'), P = (x, d) => [e.a[0] + e.u[0]*x + e.n[0]*d, y + up*.006, -(e.a[1] + e.u[1]*x + e.n[1]*d)]; const t = Math.min(w, (x1 - x0)/2), Q = (a, b, ca, cb) => m.quad(P(a, z), P(b, z), P(b, z + side*w), P(a, z + side*w), [0, up, 0], [ca, cb, lit, lit]); if (x1 - x0 < 2*w) return; Q(x0, x0 + t, lit, dark); Q(x0 + t, x1 - t, dark, dark); Q(x1 - t, x1, dark, lit);
  }
  // Inner wall between plan points a and b. holes: [from, to, low, high, kind]; kind '' = opening, 'door' = open leaf, 'glass' = pane
  wall(a, b, z0, z1, { mat = 'plaster', c, c2, holes = [], t = .12, nav = true, foot = true, glass = false, frame } = {}) {
    if (this.own && this.irregular) { const r = this.clip(a, b); if (!r) return; const l0 = H(b[0]-a[0], b[1]-a[1]); holes = holes.map(h => [h[0] - r[0]*l0, h[1] - r[0]*l0, ...h.slice(2)]); [a, b] = [this.mix(a, b, r[0]), this.mix(a, b, r[1])]; }
    const l = H(b[0]-a[0], b[1]-a[1]); if (l < .02) return; const p = this.q(...a), r = this.q(...b), u = [(r[0]-p[0])/l, (r[1]-p[1])/l], e = { a: p, u, n: [u[1], -u[0]] }, h = t/2, q = x => [p[0] + u[0]*x, p[1] + u[1]*x], C = hex(c || this.look.wall), C2 = c2 ? hex(c2) : C, fc = hex(frame || this.look.frame), k = local(this.kit.get('paint'), e);
    holes = holes.filter(o => o[1] > .05 && o[0] < l - .05).map(([x, y, ...o]) => [Math.max(.02, x), Math.min(l - .02, y), ...o]).sort((x, y) => x[0] - y[0]);
    if (glass) {      // room-high glazing with slim frames, doors are gaps in it
      let x = 0; const run = (x0, x1, lo) => { if (x1 - x0 < .05) return; const m = Math.max(1, Math.round((x1 - x0)/1.25)); for (const g of [1, -1]) { const P = (v, y) => [p[0] + u[0]*v, y, -(p[1] + u[1]*v)]; this.kit.get('pane').quad(P(x0, lo), P(x1, lo), P(x1, z1), P(x0, z1), [e.n[0]*g, 0, -e.n[1]*g], hex('#a9bdb6')); } for (let i = 0; i <= m; i++) { const v = x0 + (x1 - x0)*i/m; block(k, v - .025, v + .025, lo, z1, -.04, .04, .004, fc); } block(k, x0, x1, lo, lo + .07, -.04, .04, .004, fc); block(k, x0, x1, z1 - .07, z1, -.04, .04, .004, fc); if (nav) this.nav.walls.push([q(x0), q(x1), lo > z0 + 1.5 ? lo : z0, z1]); };
      for (const o of [...holes, null]) { run(x, o ? o[0] : l, z0); if (o) { run(o[0], o[1], o[3]); x = o[1]; } }
    } else {
      const ys = [...new Set([z0, z1, ...holes.flatMap(o => [o[2], Math.min(o[3], z1)])])].sort((x, y) => x - y), full = [0, l, z0, z1];
      for (let j = 0; j + 1 < ys.length; j++) { const lo = ys[j], hi = ys[j+1], m = (lo + hi)/2; let x = 0; for (const o of [...holes.filter(o => o[2] < m && o[3] > m), null]) { const y = o ? o[0] : l; if (y > x + .004) { this.face(mat, e, x, y, lo, hi, h, 1, C, full); this.face(mat, e, x, y, lo, hi, -h, -1, C2, full); } if (o) x = o[1]; } }
      let x = 0; for (const o of [...holes.filter(o => o[2] < z0 + .1), null]) { const y = o ? o[0] : l; if (y - x > .02) { if (foot) for (const g of [1, -1]) { this.foot(e, x, y, h*g, g, z0); this.foot(e, x, y, h*g, g, z1, -1, .4); } if (nav) this.nav.walls.push([q(x), q(y), z0, z1]); } if (o) { x = o[1]; if (nav && o[3] < z1 - .1) this.nav.walls.push([q(o[0]), q(o[1]), o[3] + .1, z1]); } } if (nav) for (const o of holes) if (o[2] >= z0 + .1) this.nav.walls.push([q(o[0]), q(o[1]), z0, z1]);
      for (const o of holes) { const [x0, x1, lo, hi, kind] = o, w = .05, H1 = Math.min(hi, z1); if (kind === 'none') continue; for (const [s0, s1, y0, y1] of [[x0, x0 + w, lo, H1], [x1 - w, x1, lo, H1], [x0, x1, H1 - w, H1], ...(lo > z0 + .1 ? [[x0, x1, lo, lo + w]] : [])]) block(k, s0, s1, y0, y1, -h - .012, h + .012, .003, kind === 'glass' ? fc : hex(this.look.door));
        if (kind === 'glass') for (const g of [1, -1]) { const P = (v, y) => [p[0] + u[0]*v, y, -(p[1] + u[1]*v)]; this.kit.get('pane').quad(P(x0, lo), P(x1, lo), P(x1, H1), P(x0, H1), [e.n[0]*g, 0, -e.n[1]*g], hex('#a9bdb6')); }
        if (kind === 'door') { const side = (o[5] || 1)*(this.mirror ? -1 : 1), W = +(x1 - x0 - 2*w).toFixed(2), v = [u[0]*.1 + e.n[0]*side, u[1]*.1 + e.n[1]*side], g = H(...v); this.kit.put('leaf', [W, +(H1 - lo - w).toFixed(2), this.look.door], place({ a: [q(x0 + w)[0] + e.n[0]*h*side, q(x0 + w)[1] + e.n[1]*h*side], u: v.map(t => t/g), n: [v[1]/g, -v[0]/g] }, 0, 0, lo), { near: 14, far: 50 }); } }
      const ends = local(this.kit.get(mat), e); for (const [x0, g] of [[0, -1], [l, 1]]) ends.quad([x0, z0, -h], [x0, z0, h], [x0, z1, h], [x0, z1, -h], [g, 0, 0], C);
    }
  }
  mix(a, b, t) { return [a[0] + (b[0]-a[0])*t, a[1] + (b[1]-a[1])*t]; }
  clip(a, b) { const ok = t => { const p = this.q(...this.mix(a, b, t)); return inside(...p, this.poly); }, n = 60; let i = 0, j = n; while (i < n && !ok(i/n)) i++; while (j > 0 && !ok(j/n)) j--; if (j <= i) return null; const fine = (x, y) => { for (let k = 0; k < 12; k++) { const m = (x + y)/2; ok(m) ? x = m : y = m; } return x; }; return [i ? fine(i/n, (i-1)/n) : 0, j < n ? fine(j/n, (j+1)/n) : 1]; }

  // Inside of the outer walls: the same openings as the facade, with reveals, sills, frames; [z, ceiling] for each storey.
  lining(storeys, { c, mat = 'plaster', t = .14, only, doors = [], frame = '#3d4043' } = {}) {
    const C = hex(c || this.look.wall), P = ccw(this.poly); P.forEach((a, i) => { const b = P[(i+1)%P.length], l = H(b[0]-a[0], b[1]-a[1]); if (l < .05 || only && !only(a, b, i)) return; const u = [(b[0]-a[0])/l, (b[1]-a[1])/l], e = { a, u, n: [u[1], -u[0]] }, W = local(this.kit.get(mat), e);
      const mine = this.open.map(o => { const s = (o.a[0]-a[0])*u[0] + (o.a[1]-a[1])*u[1], d = (o.a[0]-a[0])*e.n[0] + (o.a[1]-a[1])*e.n[1], k = o.u[0]*u[0] + o.u[1]*u[1]; return Math.abs(d) > .6 || k < .98 ? null : [s + o.x0, s + o.x1, o.y0, o.y1]; }).filter(o => o && o[1] > .1 && o[0] < l - .1).map(o => [Math.max(t + .01, o[0]), Math.min(l - t - .01, o[1]), o[2], o[3]]);
      const gates = doors.map(g => { const s = (g.m[0]-a[0])*u[0] + (g.m[1]-a[1])*u[1], d = (g.m[0]-a[0])*e.n[0] + (g.m[1]-a[1])*e.n[1]; return Math.abs(d) < .7 && s > 0 && s < l ? [s - g.w/2, s + g.w/2, g.z ?? 0, (g.z ?? 0) + g.h, 'gate'] : null; }).filter(Boolean);
      for (const [z0, z1] of storeys) { const L = [...gates.filter(g => g[2] < z1 && g[3] > z0 + .5), ...mine.filter(o => o[3] > z0 + .3 && o[2] < z1 - .3 && !gates.some(g => o[0] > g[0] - .02 && o[1] < g[1] + .02 && o[3] < g[3] + .3)).map(o => [o[0], o[1], Math.max(z0, o[2]), Math.min(z1, o[3])])].sort((x, y) => x[0] - y[0]);
        const ys = [...new Set([z0, z1, ...L.flatMap(o => [Math.max(z0, o[2]), Math.min(z1, o[3])])])].sort((x, y) => x - y), full = [t, l - t, z0, z1];
        for (let j = 0; j + 1 < ys.length; j++) { const lo = ys[j], hi = ys[j+1], m = (lo + hi)/2; let x = t; for (const o of [...L.filter(o => o[2] < m && o[3] > m), null]) { const y = o ? o[0] : l - t; if (y > x + .012) { this.face(mat, e, x, y, lo, hi, -t, -1, C, full); for (const [v, g] of [[x, -1], [y, 1]]) if (v > t + .01 && v < l - t - .01) W.quad([v, lo, -t], [v, lo, .03], [v, hi, .03], [v, hi, -t], [g, 0, 0], tone(C, .93)); } if (o) x = Math.max(x, o[1]); } }
        let run = null; const flush = () => { if (!run) return; const [x0, x1, y0, y1] = run; W.quad([x0, y1, -t], [x1, y1, -t], [x1, y1, .03], [x0, y1, .03], [0, -1, 0], tone(C, .85)); if (y0 > z0 + .05) block(local(this.kit.get('paint'), e), x0 - .02, x1 + .02, y0 - .03, y0, -t - .05, .03, .005, hex('#dcd9d2')); run = null; };
        for (const o of L) { if (o[4] === 'gate') { flush(); W.quad([o[0], o[3], -t], [o[1], o[3], -t], [o[1], o[3], .03], [o[0], o[3], .03], [0, -1, 0], tone(C, .85)); continue; } if (run && Math.abs(run[1] - o[0]) < .03 && Math.abs(run[2] - o[2]) < .02 && Math.abs(run[3] - o[3]) < .02) run[1] = o[1]; else { flush(); run = [...o]; }
          const w = o[1] - o[0], h = o[3] - o[2]; if (w > .1 && h > .1) { this.kit.put('iframe', [+w.toFixed(2), +h.toFixed(2), frame], place(e, o[0], 0, o[2]), { near: 24, far: 70 }); } } flush();
        this.foot(e, t, l - t, -t, -1, z0); this.foot(e, t, l - t, -t, -1, z1, -1, .4); } });
  }

  rail(pts, z, { h = 1.05, solid, col = '#c9cdce', nav = true } = {}) {      // balustrade: glass with a round rail, or a white parapet
    const y = i => typeof z === 'function' ? z(i) : z; for (let i = 0; i + 1 < pts.length; i++) { const a = this.q(...pts[i]), b = this.q(...pts[i+1]), l = H(b[0]-a[0], b[1]-a[1]); if (l < .01) continue; const n = [(b[1]-a[1])/l, 0, (b[0]-a[0])/l];
      if (solid) { for (const g of [1, -1]) this.kit.get('plaster').quad(S3(a, y(i)), S3(b, y(i+1)), S3(b, y(i+1) + h), S3(a, y(i) + h), n.map(v => v*g), hex(solid)); }
      else for (const g of [1, -1]) this.kit.get('pane').quad(S3(a, y(i) - .25), S3(b, y(i+1) - .25), S3(b, y(i+1) + h - .04), S3(a, y(i) + h - .04), n.map(v => v*g), hex('#9db5ad'));
      if (nav) this.nav.walls.push([a, b, Math.min(y(i), y(i+1)) - .3, Math.max(y(i), y(i+1)) + h]); }
    pipe(this.kit.get('steel'), pts.map((p, i) => S3(this.q(...p), y(i) + h)), .021, 7, hex(col));
  }
  // Straight flight from plan point a in direction +s of this frame: run r, width w, heights z0 to z1, optional landing halfway.
  flight(s, d, r, w, z0, z1, { c = '#8d8b87', side = '#d9d8d4', land = 0, rails = [1, 1], mat = 'concrete', open = true } = {}) {
    const n = Math.round((z1 - z0)/.168), g = (r - land)/n, half = Math.floor(n/2), X = i => s + i*g + (i > half ? land : 0), h = (z1 - z0)/n, C = hex(c), K = hex(side), nose = [];
    for (let i = 0; i < n; i++) { const x0 = X(i) + (i === half ? 0 : 0), x1 = i === half ? X(i) + g + land : X(i) + g, y = z0 + (i+1)*h; this.B(mat, x0 - .02, x1, y - .05, y, d + .04, d + w - .04, C, .004); if (!open) this.B(mat, x0 - .02, x0, y - h, y - .04, d + .04, d + w - .04, tone(C, .85), 0); }
    const under = i => z0 + i*h; for (const e of [d, d + w - .04]) { const pts = [[s, z0], [X(half), under(half)], ...(land ? [[X(half) + g + land, under(half) + h]] : []), [s + r, z1]], m = local(this.kit.get('paint'), this.F); for (let i = 0; i + 1 < pts.length; i++) { const [a, y0] = pts[i], [b, y1] = pts[i+1]; for (const [z, k] of [[e, -1], [e + .04, 1]]) m.quad([a, y0 - .24, z], [b, y1 - .24, z], [b, y1 + .1, z], [a, y0 + .1, z], [0, 0, k], K); m.quad([a, y0 + .1, e], [b, y1 + .1, e], [b, y1 + .1, e + .04], [a, y0 + .1, e + .04], [0, 1, 0], K); m.quad([a, y0 - .24, e], [b, y1 - .24, e], [b, y1 - .24, e + .04], [a, y0 - .24, e + .04], [0, -1, 0], K); } if (e === d) { for (let i = 0; i + 1 < pts.length; i++) { const [a, y0] = pts[i], [b, y1] = pts[i+1]; m.quad([a, y0 - .2, d + .04], [b, y1 - .2, d + .04], [b, y1 - .2, d + w - .04], [a, y0 - .2, d + w - .04], [0, -1, 0], tone(K, .9)); } nose.push(...pts); } }
    rails.forEach((on, i) => { const e = i ? d + w - .02 : d + .02; if (on) this.rail(nose.map(p => [p[0], e]), k => nose[k][1] + .08, { nav: false }); if (on !== undefined) nose.slice(1).forEach((p, k) => this.nav.walls.push([this.q(nose[k][0], e), this.q(p[0], e), nose[k][1] - .3, p[1] + 1])); });
    const pos = (x, y) => this.back([x, y])[0]; this.walk(rect(s, s + r, d, d + w), (x, y) => { const v = pos(x, y); let i = 0; while (i < n && v >= X(i) - .001) i++; return z0 + Math.max(0, i)*h; });
  }
  // Enclosed stair with two flights per storey. Door at d = 0 of this frame, zs = floor heights.
  stairwell(zs, { w = 2.7, c = '#b9b6ae', wall, rise = 3.9 } = {}) {
    const n = Math.ceil(rise/2/.17), g = .28, L = 2.7 + n*g, top = zs.length - 1, a0 = 1.35, C = hex(c), last = zs[top] + 2.9, m = w/2, Lk = { c: wall, foot: false }; for (let i = 0; i < top; i++) { const z = zs[i], h = (zs[i+1] - z)/(2*n);
      for (let k = 0; k < n; k++) for (const f of [0, 1]) { const y = z + (k + 1 + f*n)*h, x0 = f ? L - 1.35 - k*g - g : a0 + k*g, s0 = f ? m + .06 : .07, s1 = f ? w - .07 : m - .06; this.B('concrete', s0, s1, y - h - .1, y, x0, x0 + g + .01, C, .003); }
      const mid = z + n*h; this.B('concrete', .07, w - .07, mid - .18, mid, L - 1.36, L - .07, C, .004); this.walk(rect(0, w, L - 1.36, L), mid);
      const pos = (x, y) => this.back([x, y])[1]; this.walk(rect(0, m, a0, L - 1.35), (x, y) => z + Math.min(n, Math.floor((pos(x, y) - a0)/g) + 1)*h); this.walk(rect(m, w, a0, L - 1.35), (x, y) => mid + Math.min(n, Math.floor((L - 1.35 - pos(x, y))/g) + 1)*h);
      for (const [x, f] of [[m - .05, 0], [m + .05, 1]]) { const y0 = f ? zs[i+1] : z, P = t => S3(this.q(x, a0 + (L - 2.7)*t), y0 + (mid - y0)*t + 1.0); pipe(this.kit.get('steel'), [P(0), P(1)], .02, 7, hex('#c9cdce')); for (let t = .06; t < 1; t += .11) { const p = this.q(x, a0 + (L - 2.7)*t), y = y0 + (mid - y0)*t; pipe(this.kit.get('paint'), [S3(p, y), S3(p, y + 1)], .008, 4, hex('#6d7173'), false); } } }
    this.line([m, a0], [m, L - 1.35], zs[0] - 1, last); this.rail([[.07, a0], [m, a0]], zs[top], { h: 1 }); this.line([m, a0], [w, a0], zs[0], zs[0] + 1.6); this.B('plaster', m, w - .07, zs[0], zs[0] + 1.4, a0, a0 + .08, wall || this.look.wall); this.line([.05, a0 + .02], [m, a0 + .02], zs[top] - .2, last);
    zs.forEach((z, i) => { const z1 = i < top ? zs[i+1] : last; this.wall([0, 0], [0, L], z, z1, Lk); this.wall([w, L], [w, 0], z, z1, Lk); this.wall([0, L], [w, L], z, z1, Lk); this.wall([0, 0], [w, 0], z, i < top ? zs[i+1] - .3 : last, { ...Lk, holes: [[.35, 1.35, z, z + 2.12, 'door', -1]] }); this.B('glow', m - .5, m + .5, (i < top ? z1 - .5 : last - .05), (i < top ? z1 - .46 : last - .02), .55, .67, '#fff6e4', 0); this.kit.put('exit', [], place(this.F, .85, .08, z + 2.3), { near: 20, far: 40 }); }); this.cap('plaster', rect(0, w, 0, L), [], last, '#efede8', -1);
    return { L, w, hole: rect(.0, w, a0, L) };
  }
  // Lift doors on a wall that looks towards -d of this frame; one can ride to every floor in zs.
  lift(s, d, zs, { n = 1, name = '电梯', c = '#b9bdbe' } = {}) { for (const z of zs) for (let i = 0; i < n; i++) this.kit.put('liftdoor', [c], spot(...this.q(s + i*2.1, d), z, this.dir(0)), { near: 18, far: 60 }); this.nav.lifts.push({ name, stops: zs.map(z => [...this.q(s + (n - 1)*1.05, d - 1.05), z]) }); }

  // --- lamps on a ceiling
  lamps(s0, s1, d0, d1, z, kind = this.look.lamp) {
    const w = s1 - s0, l = d1 - d0; if (w < .8 || l < .8) return; if (kind === 'panel') { const a = Math.max(1, Math.round(w/2.6)), b = Math.max(1, Math.round(l/2.6)); for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) this.put('ledpanel', [], s0 + w*(i + .5)/a, d0 + l*(j + .5)/b, z, 0, { near: 60, far: 80 }); return; }
    const long = w >= l, m = Math.max(1, Math.round((long ? l : w)/2.3)), t = Math.max(1, Math.round((long ? w : l)/3.1)); for (let i = 0; i < m; i++) for (let j = 0; j < t; j++) { const a = (i + .5)/m, b = (j + .5)/t; this.put(kind === 'hang' ? 'hangbar' : 'ledbar', [], long ? s0 + w*b : s0 + w*a, long ? d0 + l*a : d0 + l*b, z, long ? 0 : Math.PI/2, { near: 60, far: 80 }); }
  }

  // --- furnishing. A room is a rectangle with a front side (the board wall): 's0', 's1', 'd0' or 'd1'.
  room(r, z, h, front, type, o = {}) {
    const [s0, s1, d0, d1] = r, F = { s0: [s0, d0, 1, 0, d1 - d0, s1 - s0], s1: [s1, d1, -1, 0, d1 - d0, s1 - s0], d0: [s1, d0, 0, 1, s1 - s0, d1 - d0], d1: [s0, d1, 0, -1, s1 - s0, d1 - d0] }[front], [x, y, a, b, W, L] = F, at = (t, v) => [x + a*t - b*v, y + b*t + a*v], ang = Math.atan2(b, a), look = ang + Math.PI, rnd = this.rnd;      // t = distance from the front, v = across
    const put = (n, g, t, v, k = 0, opt, sc) => { const p = at(t, v); return this.put(n, g, p[0], p[1], z, ang + k, opt, sc); }, thing = (t, v, w, l, k = 0, hi = 1) => { const p = at(t, v); if (!this.own || this.free(...p, .2)) this.thing(p[0], p[1], w, l, ang + k, z, z + hi); }, chair = (n, g, t, v, k, sit = .2) => { if (put(n, g, t, v, k) && rnd() < sit) this.seat(...at(t, v), z, ang + k); };
    const ch = o.chair || ['classchair', ['#c8a877']], top = o.top || '#eeece6';
    if (type === 'seminar' || type === 'lecture') {
      const step = type === 'lecture' ? 1.12 : 1.4, rows = Math.max(1, Math.floor((L - 3.3)/step) + 0), gap = W > 6.4 ? 1.1 : 0, tl = 1.6, m = Math.max(1, Math.floor((W - gap - 1.2)/tl)), n1 = gap ? Math.floor(m/2) : m;
      const cols = gap ? [...Array(n1).keys()].flatMap(i => [-gap/2 - tl*(i + .5), gap/2 + tl*(i + .5)]) : [...Array(n1).keys()].map(i => (i - (n1 - 1)/2)*tl); for (let i = 0; i < rows; i++) { const t = 2.9 + i*step; for (const c of cols) { put(o.bench ? 'benchtable' : 'classtable', [tl, top], t, W/2 + c, Math.PI/2); for (const g of [-.4, .4]) chair(...ch, t + .52, W/2 + c + g, Math.PI, .12); } for (const s of gap ? [-1, 1] : [0]) { const w = n1*tl/2; thing(t, W/2 + (gap ? s*(gap/2 + w) : 0), .26, w - .04, 0, .8); } }
      put('whiteboard', [o.board || 3.2], .1, W/2, Math.PI/2, { near: 40 }); put('lectern', ['#e9e7e1'], 1.3, W/2 + W*.3, 0); thing(1.3, W/2 + W*.3, .3, .4, 0, 1.1); { const p = at(Math.min(L - 1, 3.6), W/2); this.put('beamer', [], p[0], p[1], z + h, ang, { near: 30 }); }
    } else if (type === 'office') {
      const n = Math.max(1, Math.floor((W - .8)/2.7)); for (let i = 0; i < n; i++) { const v = (i + .5)*W/n, k = Math.max(1, Math.floor((L - 1.4)/1.75)); for (let j = 0; j < Math.min(k, 3); j++) { const t = L - 1.15 - j*1.75; if (t < 1.5) break; for (const g of [-1, 1]) { put('worktable', [], t, v + g*.42, 0); put('display', [], t, v + g*.24, g*Math.PI/2); chair('swivel', [o.seat || '#4b4f52'], t + (rnd() - .5)*.2, v + g*1.18, -g*Math.PI/2 + (rnd() - .5)*.6, .25); } thing(t, v, .8, .82, 0, .9); } } put('cabinet', [Math.min(3.2, +(Math.floor(W/.8)*.8 - .8).toFixed(1)) || .8], .24, W*.42, Math.PI/2); thing(.24, W*.42, .24, 1.5, 0, 2); if (rnd() < .6) put('pot', [], L - .5, W - .45, 0, { near: 30 });
    } else if (type === 'meeting') {
      const l = Math.min(L - 3, 5.6), t = 1.9 + l/2, k = Math.max(2, Math.floor(l/.72)); if (l > 1.4) { put('boardtable', [+l.toFixed(1), 1.2, top], t, W/2, 0); thing(t, W/2, l/2, .6, 0, .9); for (let i = 0; i < k; i++) for (const g of [-1, 1]) chair(...(o.chair || ['cantilever', ['#26282a']]), t - l/2 + (i + .5)*l/k, W/2 + g*.92, -g*Math.PI/2, .2); } put('wallscreen', [], .08, W/2, Math.PI/2, { near: 40 }); put('cabinet', [1.6], L*.5, .24, Math.PI);
    } else if (type === 'group') {      // loose tables for four
      const a = Math.max(1, Math.floor((L - .8)/2.9)), b = Math.max(1, Math.floor((W - .6)/2.7)); for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { const t = (i + .5)*L/a, v = (j + .5)*W/b, k = (rnd() - .5)*.3; put('classtable', [1.6, top], t, v - .28, k); put('classtable', [1.6, top], t, v + .28, k); thing(t, v, .8, .54, k, .8); for (const g of [-.4, .4]) for (const s of [-1, 1]) chair(...ch, t + g, v + s*.86, -s*Math.PI/2 + (rnd() - .5)*.4, .25); }
    } else if (type === 'lounge') {
      const a = Math.max(1, Math.floor(L/4)), b = Math.max(1, Math.floor(W/3.6)); for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { const t = (i + .5)*L/a, v = (j + .5)*W/b; put('lowtable', [], t, v, 0); thing(t, v, .55, .35, 0, .4); for (const [x, y, k] of [[-1.15, 0, 0], [1.15, 0, Math.PI], [-.4, 1, -Math.PI/2], [.45, 1, -Math.PI/2]]) if (rnd() < .9) { chair('fauteuil', [o.sofa || '#3a3b3d'], t + x, v + y, k, .4); thing(t + x, v + y, .36, .36, k, .7); } } if (o.plant !== false) put('pot', [], L - .5, .5, 0, { near: 30 });
    } else if (type === 'lab') {      // screens on long benches
      const n = Math.max(1, Math.floor((L - 1.2)/2.3)), l = +Math.max(1.6, Math.floor((W - 1.8)/1.6)*1.6).toFixed(1), k = Math.round(l/1.6); for (let i = 0; i < n; i++) { const t = 1.6 + i*2.3; for (let j = 0; j < k; j++) { const v = W/2 + (j - (k - 1)/2)*1.6; put('classtable', [1.6, top], t - .27, v, Math.PI/2); put('classtable', [1.6, top], t + .27, v, Math.PI/2); for (const g of [-1, 1]) for (const x of [-.4, .4]) { put('display', [], t + g*.12, v + x, g > 0 ? 0 : Math.PI); chair('swivel', ['#33373a'], t + g*.95, v + x, g > 0 ? Math.PI : 0, .15); } } thing(t, W/2, .54, l/2, 0, 1); }
    } else if (type === 'flat') {      // a student's room: bed, desk, wardrobe, kitchenette
      put('bed', [], L - 1.15, W - .6, Math.PI); thing(L - 1.15, W - .6, 1.02, .48, 0, .6); put('worktable', [], L - .9, .62, Math.PI/2); thing(L - .9, .62, .4, .4, 0, .8); chair('swivel', ['#4b4f52'], L - 1.65, .62, 0, 1); put('cabinet', [1.6], 1.9, W - .24, 0); thing(1.9, W - .24, .8, .24, 0, 2); put('kitchenette', [], 1.3, .34, Math.PI); thing(1.3, .34, .85, .32, 0, 2);
    } else if (type === 'shop') {
      const n = Math.max(1, Math.floor((W - 1.6)/2.5)), m = Math.floor((L - 4)/1.25); for (let i = 0; i < n; i++) { const v = (i + .5)*W/n; for (let j = 0; j < m; j++) if (m < 9 || j % 9 !== 4) put('gondola', [(i*3 + j) % 4], 2.6 + j*1.25, v, 0, { near: 20, far: 70 }); const k = m < 9 ? 1 : 2; if (k < 2) thing(2 + m*.625, v, m*.625, .45, 0, 1.8); else for (let j = 0; j < m; j += 9) { for (const [p, q] of [[j, Math.min(m, j + 4)], [j + 5, Math.min(m, j + 9)]]) if (q > p) thing(2 + (p + q)*.625, v, (q - p)*.625, .45, 0, 1.8); } }
    } else if (type === 'reception') { const p = o.counter ?? .5; put('reception', [3.2, o.front || '#e6e3dc'], L*.62, W*p, -Math.PI/2, { near: 60 }); thing(L*.62, W*p, .36, 1.6, 0, 1.1); chair('swivel', ['#33373a'], L*.62 + .8, W*p, Math.PI, 0); put('pot', [], L*.62, W*p + 2.2, 0, { near: 30 }); }
    if (o.lamps !== false) this.lamps(s0 + .5, s1 - .5, d0 + .5, d1 - .5, z + h, o.lamp || (type === 'seminar' || type === 'lecture' || type === 'lab' ? o.lamp0 : undefined));
  }
  // Draws the walls of a room once, even when a neighbour shares them; sides on the outer wall are left to the lining.
  cell(r, z, h, front, type, { door = null, glass = [], c, mat, doors = [], bare = false, ...o } = {}) {
    const [s0, s1, d0, d1] = r, box = this.box || [-1e9, 1e9, -1e9, 1e9], W = { d0: ['d', d0, s0, s1], d1: ['d', d1, s0, s1], s0: ['s', s0, d0, d1], s1: ['s', s1, d0, d1] }, key = z.toFixed(1); if (!this.drawn.has(key)) this.drawn.set(key, []); const seen = this.drawn.get(key);
    for (const [k, [ax, at, a, b]] of Object.entries(W)) { if (!this.irregular && (Math.abs(at - (ax === 's' ? box[0] : box[2])) < .35 || Math.abs(at - (ax === 's' ? box[1] : box[3])) < .35)) continue; let parts = [[a, b]]; for (const w of seen) if (w[0] === ax && Math.abs(w[1] - at) < .15) parts = parts.flatMap(([p, q]) => [[p, Math.min(q, w[2])], [Math.max(p, w[3]), q]].filter(v => v[1] - v[0] > .05)); seen.push([ax, at, a, b]);
      const D = [...(door && door[0] === k ? [door] : []), ...doors.filter(d => d[0] === k)]; for (const [p, q] of parts) { const g = v => ax === 's' ? [at, v] : [v, at], inner = (k === 's0' || k === 'd1') ? 1 : -1; this.wall(g(p), g(q), z, z + h, { glass: glass.includes(k), c, mat, holes: D.map(([, m, w = 1, H1 = 2.15, kind = 'door']) => [m - p - w/2, m - p + w/2, z, z + H1, kind, ax === 's' ? (k === 's0' ? 1 : -1) : (k === 'd0' ? -1 : 1)]) }); } }
    if (!bare && type) this.room([s0 + .1, s1 - .1, d0 + .1, d1 - .1], z, h, front, type, o);
  }
}
