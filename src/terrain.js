// The lower street level along Mannheimer Straße and Europaplatz, and the dip under the railway.
// Local frame of the crossing: s runs along the tracks (positive = campus side), t along the street (positive = towards the city).
// The shape follows photographs; the depths are estimates, there was no survey data.
const O = [-68, -178], K = Math.SQRT1_2;
export const toST = (x, y) => [((x-O[0]) + (y-O[1]))*K, ((x-O[0]) - (y-O[1]))*K];
export const toXY = (s, t) => [O[0] + (s+t)*K, O[1] + (s-t)*K];
export const DECK = { t0: -9, t1: 12.5, north: 24.6, south: -28.6 };      // bridge deck and the two abutments
const ss = (a, b, v) => { const k = Math.min(1, Math.max(0, (v-a)/(b-a))); return k*k*(3-2*k); };
const table = (rows, t) => { if (t <= rows[0][0]) return rows[0].slice(1); for (let i = 1; i < rows.length; i++) if (t <= rows[i][0]) { const [a, b] = [rows[i-1], rows[i]], k = (t-a[0])/(b[0]-a[0]); return a.slice(1).map((v, j) => v + (b[j+1]-v)*k); } return rows.at(-1).slice(1); };
export const street = t => t < -9 ? -(1.7*ss(-190, -140, t) + 0.3*ss(-120, -90, t) + 3.4*ss(-62, -10, t)) : -5.4*(1 - ss(13, 92, t));
export const walk = t => street(t) + 1.2*ss(-45, -14, t)*(1 - ss(18, 45, t));      // the footpath lies higher than the carriageway

// Flight of steps between I and H: u across (0..20), d downhill from the foot (d = 0) to the campus level (d = -20).
export const STEPS = { a: [-93.57, -113.14], u: [0.931, -0.365], n: [-0.365, -0.931], len: 20, low: -2.0 };
const onSteps = (x, y) => { const p = x-STEPS.a[0], q = y-STEPS.a[1]; return [p*STEPS.u[0] + q*STEPS.u[1], p*STEPS.n[0] + q*STEPS.n[1]]; };

export function height(x, y) {
  let [s, t] = toST(x, y); if (s < -42 || s > 62 || t < -192 || t > 96) return 0;
  const r = s; s -= Math.max(0, t-20)*0.18;               // the street bends north towards the city
  const [a, b] = table([[-120, 28, 50], [-105, 20, 27], [-75, 24.6, 36]], t), up = 1 - ss(a, b, s), side = ss(-38, -28.7, s);
  const w = ss(12.4, 13.4, s), z = street(t)*(1-w) + walk(t)*w; let h = z*up*side;
  const [u, d] = onSteps(x, y), k = ss(-5, -2, u)*(1 - ss(22.5, 25, u))*ss(-17.4, -16.4, d)*(1 - ss(0, 9, d)); h = h*(1-k) + (STEPS.low-0.06)*k;      // room for the steps and the paved forecourt
  const track = 1 - ss(11.6, 17, Math.abs(t-1.75)), out = Math.max(ss(24.6, 25.4, r), 1 - ss(-29.4, -28.6, r)); return h*(1 - track*out);      // the tracks stay level outside the bridge
}

const axis = (a, b, step, extra) => { const v = [...extra]; for (let q = a; q <= b; q += step) if (!extra.some(e => Math.abs(e-q) < step*0.45)) v.push(q); return v.sort((p, q) => p-q); };
const S = axis(-42, 62, 2.4, [-29.4, -28.6, 12.4, 13.4, 24.6, 25.4]), T = axis(-192, 96, 3, [-9.85, 13.35]);
const grid = S.map(s => T.map(t => height(...toXY(s, t))));
const cell = (A, v) => { let i = 0, j = A.length-2; while (i < j) { const m = (i+j+1) >> 1; if (A[m] <= v) i = m; else j = m-1; } return i; };
export function ground(x, y) {     // the drawn surface: linear on the triangles of the grid
  const [s, t] = toST(x, y); if (s <= S[0] || s >= S.at(-1) || t <= T[0] || t >= T.at(-1)) return 0;
  const i = cell(S, s), j = cell(T, t), p = (s-S[i])/(S[i+1]-S[i]), q = (t-T[j])/(T[j+1]-T[j]), [a, b, c, d] = [grid[i][j], grid[i+1][j], grid[i+1][j+1], grid[i][j+1]];
  return p > q ? a + (b-a)*p + (c-b)*q : a + (d-a)*q + (c-d)*p;
}

// Cuts every face of a Mesher along the grid and lowers it, so stacked layers keep their distance exactly.
export function drape(m) {
  const P = [], N = [], C = [], U = [], I = [], v = i => { const x = m.p[i*3], z = m.p[i*3+2], [s, t] = toST(x, -z); return [s, t, m.p[i*3+1], m.t[i*2], m.t[i*2+1], x, z]; };
  const cut = (poly, k, at, sign) => { const o = []; poly.forEach((a, i) => { const b = poly[(i+1) % poly.length], da = sign*(a[k]-at), db = sign*(b[k]-at); if (da >= 0) o.push(a); if (da*db < 0) { const f = da/(da-db); o.push(a.map((q, j) => q + (b[j]-q)*f)); } }); return o; };
  const emit = (poly, n, c, flat) => { const base = P.length/3;
    for (const q of poly) { const x = q[5], y = -q[6], h = ground(x, y); P.push(x, q[2] + h, q[6]); C.push(...c); U.push(q[3], q[4]);
      if (flat) { const gx = (height(x+.6, y) - height(x-.6, y))/1.2, gy = (height(x, y+.6) - height(x, y-.6))/1.2, l = Math.hypot(gx, 1, gy)*n[1]; N.push(-gx/l, 1/l, gy/l); } else N.push(...n); }
    for (let k = 2; k < poly.length; k++) I.push(base, base+k-1, base+k); };
  for (let f = 0; f < m.i.length; f += 3) {
    const ids = [m.i[f], m.i[f+1], m.i[f+2]], tri = ids.map(v), n = m.n.slice(ids[0]*3, ids[0]*3+3), c = m.c.slice(ids[0]*3, ids[0]*3+3), lo = k => Math.min(...tri.map(q => q[k])), hi = k => Math.max(...tri.map(q => q[k])), flat = n[1] > 0.99;
    if (lo(0) >= S.at(-1) || hi(0) <= S[0] || lo(1) >= T.at(-1) || hi(1) <= T[0]) { emit(tri, n, c, false); continue; }
    const rest = [cut(tri, 0, S[0], -1), cut(tri, 0, S.at(-1), 1)]; let mid = cut(cut(tri, 0, S[0], 1), 0, S.at(-1), -1);
    if (mid.length > 2) { rest.push(cut(mid, 1, T[0], -1), cut(mid, 1, T.at(-1), 1)); mid = cut(cut(mid, 1, T[0], 1), 1, T.at(-1), -1); }
    for (const r of rest) if (r.length > 2) emit(r, n, c, false);
    if (mid.length < 3) continue;
    const s0 = Math.min(...mid.map(q => q[0])), s1 = Math.max(...mid.map(q => q[0]));
    for (let i = cell(S, s0); i < S.length-1 && S[i] < s1; i++) { const row = cut(cut(mid, 0, S[i], 1), 0, S[i+1], -1); if (row.length < 3) continue;
      const t0 = Math.min(...row.map(q => q[1])), t1 = Math.max(...row.map(q => q[1]));
      for (let j = cell(T, t0); j < T.length-1 && T[j] < t1; j++) { const q = cut(cut(row, 1, T[j], 1), 1, T[j+1], -1); if (q.length < 3) continue;
        const hs = [grid[i][j], grid[i+1][j], grid[i+1][j+1], grid[i][j+1]]; if (Math.abs(hs[0]-hs[1]+hs[2]-hs[3]) < 1e-6) { emit(q, n, c, flat); continue; }
        const w = q.map(p => [...p, (p[0]-S[i])/(S[i+1]-S[i]) - (p[1]-T[j])/(T[j+1]-T[j])]); for (const g of [1, -1]) { const h = cut(w, 7, 0, g); if (h.length > 2) emit(h, n, c, flat); } } }
  }
  Object.assign(m, { p: P, n: N, c: C, t: U, i: I });
}
