// What the walking figure needs to know: floors (polygon + height), walls (segment + height range), round posts, doors, lifts.
import * as THREE from 'three';
import { FACADES } from './facades.js';
import { hex, local, block } from './parts.js';
import { COURT, STEPS, ground } from './terrain.js';
import { GREEN } from './ost.js';
import { TIERS } from './etzel.js';
import { pits, wellRail } from './labs.js';
const inside = (x, y, p) => { let r = false; for (let i = 0, j = p.length-1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0]-p[i][0])*(y-p[i][1])/(p[j][1]-p[i][1])+p[i][0]) r = !r; return r; };
const len = Math.hypot;

// Two leaves of a glazed door between a and b; each one turns about its outer edge, away from the figure or into the room.
export function doorLeaves({ a, b, z, h, room }, newKit, mats, made = new Map()) {
  const w = +len(b[0]-a[0], b[1]-a[1]).toFixed(3), id = w + '|' + h, m = [(a[0]+b[0])/2, (a[1]+b[1])/2], out = [];
  for (const [p, q, g] of [[a, b, 1], [b, a, -1]]) {
    const u = [(q[0]-p[0])/w, (q[1]-p[1])/w], kit = newKit(), L = w/2 - .012, e = { a: [0, 0], u: [1, 0], n: [0, -1] }, P = local(kit.get('paint'), e), c = hex('#33383a'), S = local(kit.get('steel'), e);
    for (const [x0, x1, y0, y1] of [[0, .06, 0, h], [L - .06, L, 0, h], [.06, L - .06, 0, .12], [.06, L - .06, h - .07, h]]) block(P, x0, x1, y0, y1, -.025, .025, .004, c);
    for (const s of [1, -1]) { local(kit.get('pane'), e).quad([.06, .12, 0], [L - .06, .12, 0], [L - .06, h - .07, 0], [.06, h - .07, 0], [0, 0, s], hex('#9fb4ad')); block(S, L - .15, L - .12, .75, 1.65, s*.055 - .012, s*.055 + .012, .006, hex('#c9cdce')); }
    if (!made.has(id)) { const t = kit.group(mats, 'Tür'), h0 = t.children.find(m => m.material === mats.steel); made.set(id, t); if (h0) { if (made.has('g' + w)) h0.geometry = made.get('g' + w); else made.set('g' + w, h0.geometry); } } const o = made.get(id).clone(), a0 = Math.atan2(u[1], u[0]), side = u[0]*(room[1]-p[1]) - u[1]*(room[0]-p[0]) > 0 ? 1 : -1; o.position.set(p[0], z, -p[1]); o.rotation.y = a0; out.push({ object: o, mid: m, z, a0, swing: side*1.45, open: 0 });
  }
  return out;
}

export function walkPlan({ data, canteen, hall, os, lobby, crossing, solids, gates = [], pool }) {
  const walls = [], posts = solids.map(p => p), floors = [], rooms = [hall, os, lobby];
  const side = (a, b, lo, hi) => { const l = len(b[0]-a[0], b[1]-a[1]), u = [(b[0]-a[0])/l, (b[1]-a[1])/l]; for (const g of gates) { const x = g.m[0]-a[0], y = g.m[1]-a[1], s = x*u[0] + y*u[1], d = x*u[1] - y*u[0]; if (Math.abs(d) > .5 || s < g.w/2 || s > l - g.w/2 || hi < g.z + g.h) continue; const P = t => [a[0] + u[0]*t, a[1] + u[1]*t]; side(a, P(s - g.w/2), lo, hi); side(P(s + g.w/2), b, lo, hi); walls.push([P(s - g.w/2), P(s + g.w/2), g.z + g.h + .02, hi]); if (g.z > .3) walls.push([P(s - g.w/2), P(s + g.w/2), lo, g.z - .1]); return; } walls.push([a, b, lo, hi]); };      // an outer wall, open where there is a door
  const ring = (p, lo, hi) => p.forEach((v, i) => side(v, p[(i+1)%p.length], lo, hi));
  for (const b of data.buildings) { if (b.key === 'O' || b.key === 'OS' || b.key === 'R') continue; const arc = FACADES[b.key]?.arcade; if (TIERS[b.key]) { for (const [p, lo, hi] of TIERS[b.key](b)) ring(p, lo, hi); continue; }
    for (const p of b.parts || [b.base || b.poly]) { if (!arc) { ring(p, -4, 60); continue; } const i = arc.edge, j = (i+1)%p.length, l = len(p[j][0]-p[i][0], p[j][1]-p[i][1]), n = [(p[j][1]-p[i][1])/l, -(p[j][0]-p[i][0])/l], q = p.map((v, k) => k === i || k === j ? [v[0]-n[0]*arc.depth, v[1]-n[1]*arc.depth] : v); ring(q, -4, 60);
      const gaps = FACADES[b.key].faces[i].filter(o => o[4] === 'o'), ends = [0, ...gaps.flatMap(o => [o[0], o[1]]), l], at = (s, d) => [p[i][0] + (p[j][0]-p[i][0])*s/l - n[0]*d, p[i][1] + (p[j][1]-p[i][1])*s/l - n[1]*d]; for (let k = 0; k < ends.length; k += 2) if (ends[k+1] - ends[k] > .05) ring([at(ends[k], -.32), at(ends[k+1], -.32), at(ends[k+1], .95), at(ends[k], .95)], -4, 8); } }
  for (const b of data.context) ring(b.poly, -8, 60);
  for (const q of data.benches) ring(q, -1, .5);
  for (const r of rooms) { for (const w of r.walls) side(...w); posts.push(...r.posts); floors.push(...r.floors); }
  floors.push(...crossing.floors, ...pool.floors); walls.push(...pool.walls); walls.push(...crossing.walls);
  for (const [c, a, b, t] of [[[-17.2, -19.7], 3.9, 2.9, .5], [[-59.8, -49.6], 2.9, 2.2, .3]]) ring(Array.from({ length: 20 }, (_, i) => { const k = i*Math.PI/10, u = a*Math.cos(k), v = b*Math.sin(k); return [c[0] + u*Math.cos(t) - v*Math.sin(t), c[1] + u*Math.sin(t) + v*Math.cos(t)]; }), -1, .6);
  for (const q of canteen.hills) floors.push({ poly: q.line, z: (x, y) => q.height([x, y]) + .05, hill: true });
  // flight of steps between I and H, as drawn in surroundings.js
  const S = STEPS, P = (u, d) => [S.a[0] + S.u[0]*u + S.n[0]*d, S.a[1] + S.u[1]*u + S.n[1]*d], r = .163, X = k => -1 + 3.6*(k - .5);
  floors.push({ poly: [P(-1, 0), P(21, 0), P(21, -20.5), P(-1, -20.5)], z: (x, y) => { const p = x-S.a[0], q = y-S.a[1], u = p*S.u[0] + q*S.u[1], d = -(p*S.n[0] + q*S.n[1]); let k = 0;
    if (d < 2) { for (let i = 1; i <= 5; i++) if (u >= X(i) && d >= (i-1)*.4) k = i; } else if (d < 4.2) k = Math.min(5, 5*(u + 1)/18); else if (d < 6.4) { for (let i = 1; i <= 5; i++) if (u <= X(i) && d >= 4.2 + (i-1)*.4) k = i; for (let i = 1; i <= 5; i++) if (u > X(i)) k = Math.max(k, i); } else k = d < 13 ? 5 : Math.min(13, 6 + Math.floor((d - 13)/.38));
    return S.low + k*r + .01; }, solid: true });
  { const C = COURT, Q = (u, o) => [C.a[0] + C.u[0]*u + C.n[0]*o, C.a[1] + C.u[1]*u + C.n[1]*o], out = -C.d, h = v => C.low + Math.min(5, Math.max(1, Math.floor(v/(C.run/5)) + 1))*(-C.low/5) + .05, loc = (x, y) => [(x-C.a[0])*C.u[0] + (y-C.a[1])*C.u[1], (x-C.a[0])*C.n[0] + (y-C.a[1])*C.n[1]];
    floors.push({ poly: [Q(-3, out), Q(C.e + C.run, out), Q(C.e + C.run, out + C.run), Q(-3, out + C.run)], z: (x, y) => h(loc(x, y)[1] - out) }, { poly: [Q(C.e, -30), Q(C.e + C.run, -30), Q(C.e + C.run, out), Q(C.e, out)], z: (x, y) => h(loc(x, y)[0] - C.e) }); }
  walls.push(...wellRail(data)); const holes = [...pits(data), ...canteen.holes, GREEN, [P(-1, .02), P(21, .02), P(21, -20.4), P(-1, -20.4)]];
  // spatial index, cells of 6 m
  const C = 6, grid = new Map(), cells = (x0, y0, x1, y1, f) => { for (let i = Math.floor(x0/C); i <= Math.floor(x1/C); i++) for (let j = Math.floor(y0/C); j <= Math.floor(y1/C); j++) f(i*4096 + j); }, get = k => { let g = grid.get(k); if (!g) grid.set(k, g = { walls: [], posts: [], floors: [] }); return g; };
  const add = ({ walls = [], posts = [], floors = [] }) => {
  for (const w of walls) cells(Math.min(w[0][0], w[1][0]) - .5, Math.min(w[0][1], w[1][1]) - .5, Math.max(w[0][0], w[1][0]) + .5, Math.max(w[0][1], w[1][1]) + .5, k => get(k).walls.push(w));
  for (const p of posts) cells(p[0]-1.3, p[1]-1.3, p[0]+1.3, p[1]+1.3, k => get(k).posts.push(p));
  for (const f of floors) { const x = f.poly.map(p => p[0]), y = f.poly.map(p => p[1]); cells(Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y), k => get(k).floors.push(f)); } }; add({ walls, posts, floors });
  const none = { walls: [], posts: [], floors: [] }, cell = (x, y) => grid.get(Math.floor(x/C)*4096 + Math.floor(y/C)) || none;
  // all heights one could stand on at (x, y)
  function levels(x, y) { const out = []; if (!holes.some(h => inside(x, y, h))) out.push(ground(x, y) + .05); for (const f of cell(x, y).floors) if (inside(x, y, f.poly) && !f.holes?.some(h => inside(x, y, h))) out.push(f.z(x, y)); return out; }
  function floorAt(x, y, z, up = .5) { let b = -1e9; for (const h of levels(x, y)) if (h <= z + up && h > b) b = h; return b; }
  function step(p, dx, dy, R = .32) {      // moves p = {x, y, z}, slides along walls, stops at edges and too high steps
    const push = q => { const g = cell(q.x, q.y); for (let k = 0; k < 3; k++) { for (const [a, b, lo, hi] of g.walls) { if (q.z + .45 > hi || q.z + 1.75 < lo) continue; const u = b[0]-a[0], v = b[1]-a[1], t = Math.max(0, Math.min(1, ((q.x-a[0])*u + (q.y-a[1])*v)/(u*u + v*v || 1))), ex = q.x - a[0] - u*t, ey = q.y - a[1] - v*t, d = len(ex, ey); if (d < R && d > 1e-6) { q.x += ex/d*(R-d); q.y += ey/d*(R-d); } }
      for (const [x, y, r, lo, hi] of g.posts) { if (q.z + .3 > hi || q.z + 1.7 < lo) continue; const ex = q.x-x, ey = q.y-y, d = len(ex, ey), m = r + R*.8; if (d < m && d > 1e-6) { q.x += ex/d*(m-d); q.y += ey/d*(m-d); } } } return q; };
    const ok = q => { const z = floorAt(q.x, q.y, p.z); if (z < p.z - .75) return false; for (const h of levels(q.x, q.y)) if (h > z + .5 && h < z + 1.75) return false; q.f = z; return true; };
    const n = Math.max(1, Math.ceil(len(dx, dy)/.12)); let moved = 0;
    for (let i = 0; i < n; i++) for (const [mx, my] of [[dx, dy], [dx, 0], [0, dy]]) { if (!mx && !my) continue; const q = push({ x: p.x + mx/n, y: p.y + my/n, z: p.z }); if (crosses(p, q) || !ok(q)) continue; moved += len(q.x-p.x, q.y-p.y); p.x = q.x; p.y = q.y; p.z = q.f; break; }
    return moved;
  }
  const hit = (a, b, c, d) => { const r = [b[0]-a[0], b[1]-a[1]], s = [d[0]-c[0], d[1]-c[1]], k = r[0]*s[1] - r[1]*s[0]; if (Math.abs(k) < 1e-9) return 2; const t = ((c[0]-a[0])*s[1] - (c[1]-a[1])*s[0])/k, u = ((c[0]-a[0])*r[1] - (c[1]-a[1])*r[0])/k; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : 2; };
  const crosses = (p, q) => cell(p.x, p.y).walls.some(([a, b, lo, hi]) => p.z + .45 <= hi && p.z + 1.75 >= lo && hit([p.x, p.y], [q.x, q.y], a, b) <= 1);
  function sight(a, b, z0, z1, low = 1.2) {      // free part (0..1) of the line from a to b, for the camera
    let t = 1; const l = len(b[0]-a[0], b[1]-a[1]), n = Math.ceil(l/3), seen = new Set(); for (let i = 0; i <= n; i++) { const g = cell(a[0] + (b[0]-a[0])*i/n, a[1] + (b[1]-a[1])*i/n); if (seen.has(g)) continue; seen.add(g); for (const [c, d, lo, hi] of g.walls) { if (hi - lo < low) continue; const k = hit(a, b, c, d), z = z0 + (z1-z0)*k; if (k < t && z > lo && z < hi) t = k; } } return t; }
  const lifts = [...crossing.lifts, ...(hall.lifts || [])], seats = rooms.flatMap(r => r.seats.map(s => [...s, r])).concat(pool.seats.map(s => [...s, null]));
  const join = r => { rooms.push(r); add(r); lifts.push(...(r.lifts || [])); seats.push(...r.seats.map(s => [...s, r])); };      // rooms that are built later, when one comes near
  return { rooms, join, step, floorAt, levels, sight, lifts, seats };
}
