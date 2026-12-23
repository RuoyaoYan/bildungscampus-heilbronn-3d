// Writes model/bildungscampus-heilbronn.glb. Run: npm install && npm run export
import { readFile, writeFile } from 'node:fs/promises';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { buildCampus } from '../src/campus.js';

globalThis.FileReader = class {           // the exporter expects this browser API
  readAsArrayBuffer(blob) { blob.arrayBuffer().then(r => { this.result = r; this.onloadend(); }); }
};
const url = p => new URL(p, import.meta.url);
const { root, buildings } = buildCampus(JSON.parse(await readFile(url('../data/campus.json'), 'utf8')));
let tris = 0; root.traverse(o => { if (o.isMesh) tris += o.geometry.attributes.position.count / 3; });
const glb = await new GLTFExporter().parseAsync(root, { binary: true });
await writeFile(url('../model/bildungscampus-heilbronn.glb'), Buffer.from(glb));
console.log(`${buildings.size} campus buildings, ${tris} triangles, ${(glb.byteLength / 1e6).toFixed(1)} MB`);
