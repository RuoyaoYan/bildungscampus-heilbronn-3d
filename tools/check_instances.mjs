// Confirms that identical shapes share one mesh in the exported scene. Run: npm run check
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { buildCampus } from '../src/campus.js';
const { root, walk } = buildCampus(JSON.parse(await readFile(new URL('../data/campus.json', import.meta.url), 'utf8')), undefined, { mode: 'instanced' });
for (const r of walk.later) r.build();      // with all rooms
const seen = new Map(), known = new Set(); let copies = 0, drawn = 0, stored = 0, bytes = 0, plain = 0, twins = 0;
root.traverse(o => { if (!o.isMesh) return; const g = o.geometry, n = o.count || 1, t = g.index.count/3, b = [g.index, ...Object.values(g.attributes)].reduce((s, a) => s + a.array.byteLength, 0), h = createHash('sha1').update(o.material.name);
  for (const a of [g.index, ...Object.keys(g.attributes).sort().map(k => g.attributes[k])]) h.update(Buffer.from(a.array.buffer, a.array.byteOffset, a.array.byteLength));
  const k = h.digest('hex'), first = !known.has(g); known.add(g); if (first && seen.has(k)) { twins++; console.log('same data twice:', seen.get(k), '=', o.name); } seen.set(k, o.name); copies += n; drawn += t*n; plain += b*n; if (first) { stored += t; bytes += b; } });
console.log(`${known.size} meshes, ${copies} placed copies; triangles ${stored} stored, ${drawn} shown; ${(bytes/1e6).toFixed(1)} MB instead of ${(plain/1e6).toFixed(1)} MB; duplicates left: ${twins}`);
process.exitCode = twins ? 1 : 0;
