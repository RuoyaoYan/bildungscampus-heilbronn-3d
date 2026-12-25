// Writes model/bildungscampus-heilbronn.glb: geometry, tints and the 1K PBR set.
// Run: npm install && npm run export
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { Group } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRTextureTransform } from '@gltf-transform/extensions';
import { buildCampus, PBR } from '../src/campus.js';
import { cedarClumps } from '../src/details.js';
import { pineClumps } from '../src/parts.js';

globalThis.FileReader = class {           // the exporter expects this browser API
  readAsArrayBuffer(blob) { blob.arrayBuffer().then(r => { this.result = r; this.onloadend(); }); }
};
const warn = console.warn; console.warn = (...a) => { if (!/normalized normal/.test(a[0])) warn(...a); };
const url = p => new URL(p, import.meta.url), json = async p => JSON.parse(await readFile(url(p), 'utf8'));
const man = await json('../textures/manifest.json');
const campus = buildCampus(await json('../data/campus.json'), undefined, { mode: 'instanced', apart: true }), { root, buildings, walk } = campus, { EXTTextureWebP } = await import('@gltf-transform/extensions'), done = new Set();
async function save(root, file) {
  let tris = 0; root.updateMatrixWorld();
root.traverse(o => { if (!o.isMesh) return; tris += o.geometry.index.count/3*(o.count || 1);
    if (PBR.includes(o.material.name) && !done.has(o.geometry)) { done.add(o.geometry); const c = o.geometry.attributes.color.array; for (let i = 0; i < c.length; i++) c[i] = Math.min(255, Math.round(c[i]/man.base)); } });      // base colours average man.base
  const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).readBinary(new Uint8Array(await new GLTFExporter().parseAsync(root, { binary: true })));
  const transform = doc.createExtension(KHRTextureTransform);
  for (const m of doc.getRoot().listMaterials()) {
    const k = m.getName(); if (!man.materials[k]) continue;
    const tex = async map => doc.createTexture(`${k}_${map}`).setMimeType('image/webp').setImage(new Uint8Array(await readFile(url(`../textures/web/${k}_${map}.webp`))));
    const orm = await tex('orm'), s = 1/man.materials[k].size;
    m.setBaseColorTexture(await tex('diff')).setMetallicRoughnessTexture(orm).setNormalTexture(await tex('nor')).setRoughnessFactor(1).setMetallicFactor(1);
    for (const i of [m.getBaseColorTextureInfo(), m.getMetallicRoughnessTextureInfo(), m.getNormalTextureInfo()]) i.setWrapS(10497).setWrapT(10497).setExtension('KHR_texture_transform', transform.createTransform().setScale([s, s]));
  }
  const leaf = doc.getRoot().listMaterials().find(m => m.getName() === 'leaves'); leaf?.setBaseColorTexture(doc.createTexture('leaf').setMimeType('image/webp').setImage(new Uint8Array(await readFile(url('../textures/web/leaf_diff.webp'))))).setAlphaMode('MASK').setAlphaCutoff(0.36);
  doc.createExtension(EXTTextureWebP).setRequired(true);
  const glb = await new NodeIO().registerExtensions(ALL_EXTENSIONS).writeBinary(doc); await writeFile(url(`../model/${file}`), glb); console.log(`${file}: ${Math.round(tris)} triangles, ${(glb.byteLength/1e6).toFixed(1)} MB`);
}
const group = (name, list) => { const g = new Group(); g.name = name; for (const r of list) g.add(r.build().object); return g; };
if (process.argv[2] === 'rooms') { await mkdir(url('../model/rooms'), { recursive: true }); for (const a of process.argv.slice(3)) { const [k, ...more] = a.split('+'); await save(group(`${k} innen`, walk.later.filter(r => r.key === k || more.includes(r.key))), `rooms/${k}.glb`); }; process.exit(); }      // single buildings for render_cycles.py, which runs out of memory with all of them
await save(root, 'bildungscampus-heilbronn.glb');
// Rooms of the other buildings in files of their own: the library, Etzelstraße 38, and all the rest. Same origin, so they fit into the campus model.
await save(group('Bibliothek LIV innen', walk.later.filter(r => r.key === 'R')), 'interior-library.glb');
const ETZEL = ['E38', 'DM', 'MX', 'RW']; await save(group('Etzelstraße 38 innen', walk.later.filter(r => ETZEL.includes(r.key))), 'interior-etzelstrasse.glb');
await save(group('Innenräume', walk.later.filter(r => r.key !== 'R' && !ETZEL.includes(r.key))), 'interiors.glb');
await writeFile(url('../model/pines.json'), JSON.stringify([...[0, 1].map(pineClumps), ...[0, 1].map(cedarClumps)].map(c => c.map(p => p.map(v => +v.toFixed(3))))));      // render_cycles.py puts needles on these
console.log(`${buildings.size} buildings`);
