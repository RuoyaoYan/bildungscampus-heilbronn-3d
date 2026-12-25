"""Bakes the sunset sky of the viewer (src/sky.js, colours measured on a photograph) into a panorama for Cycles: textures/src/sky/dusk.png.
The sun lies in the middle column. Needs playwright and Chrome. Run: python3 tools/make_dusk.py"""
import asyncio, pathlib
from playwright.async_api import async_playwright
R = pathlib.Path(__file__).resolve().parent.parent
PAGE = """<body style="margin:0"><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js"}}</script><script type="module">
import * as THREE from 'three'; import { daylight, makeSky } from '/src/sky.js';
const h = makeSky(), m = h.dome.material; h.set(daylight(-2), new THREE.Vector3(0, -.035, -1).normalize(), 0);
m.vertexShader = 'varying vec3 v; void main(){ v = position; gl_Position = vec4(position.xy, 0., 1.); }'; m.fragmentShader = m.fragmentShader.replace('vec3 d = normalize(v);', 'float az = v.x*3.14159265, el = v.y*1.57079633; vec3 d = vec3(sin(az)*cos(el), sin(el), -cos(az)*cos(el));'); m.side = THREE.DoubleSide; m.depthTest = false;
const r = new THREE.WebGLRenderer({ preserveDrawingBuffer: true }); r.setSize(4096, 2048); document.body.append(r.domElement); const s = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; s.add(q); r.render(s, new THREE.Camera()); window.done = r.domElement.toDataURL('image/png');
</script>"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); pg = await b.new_page()
        async def route(r):
            f = r.request.url.split('x.test')[1]; body = PAGE if f == '/' else (R/f[1:]).read_text(); await r.fulfill(body=body, content_type='text/html' if f == '/' else 'text/javascript')
        await pg.route('**/*', route); await pg.goto('http://x.test/'); await pg.wait_for_function('window.done', timeout=90000); import base64
        (R/'textures/src/sky/dusk.png').write_bytes(base64.b64decode((await pg.evaluate('window.done')).split(',')[1])); await b.close()
asyncio.run(main())
