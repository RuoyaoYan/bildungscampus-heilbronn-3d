// Packs the viewer for GitHub Pages into dist/: one minified script including three.js, with the data and textures copied byte for byte.
import { build } from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
await rm('dist', { recursive: true, force: true }); await mkdir('dist/data', { recursive: true });
const out = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', target: 'es2022', legalComments: 'linked', outdir: 'dist/assets', entryNames: '[name]-[hash]', metafile: true });
const js = basename(Object.keys(out.metafile.outputs).find(f => f.endsWith('.js')));
for (const f of ['data/campus.json', 'data/student.json', 'textures/manifest.json', 'textures/web', 'textures/web2']) await cp(f, `dist/${f}`, { recursive: true });
let html = await readFile('index.html', 'utf8'); const swap = (a, b) => { if (!a.test(html)) throw new Error(`index.html: ${a} not found`); html = html.replace(a, b); };
swap(/<script type="importmap">.*?<\/script>/s, `<link rel="modulepreload" href="assets/${js}"><link rel="preload" href="data/campus.json" as="fetch" crossorigin>`);
swap(/<script type="module" src="src\/main\.js"><\/script>/, `<script type="module" src="assets/${js}"></script>`);
await writeFile('dist/index.html', html); await writeFile('dist/.nojekyll', '');
console.log(`dist/assets/${js}`, `${(out.metafile.outputs[`dist/assets/${js}`].bytes/1e3).toFixed(0)} kB`);
