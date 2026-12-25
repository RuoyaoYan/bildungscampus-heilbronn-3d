import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { buildCampus, PBR } from './campus.js';
import { makeWalk } from './walk.js';
import { liveWater } from './fountain.js';
import { eveningLights } from './lights.js';
import { occlusion } from './occlusion.js';

const $ = id => document.getElementById(id);
const ZONE = { Ost: '东区', Mitte: '中区', Nord: '北区', Extern: '核心区以外的校园建筑', Wohnen: '学生公寓' };
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

// Everything that has to be downloaded starts at once, while the model is still being put together.
const json = async url => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`); return r.json(); };
const plan = json('data/campus.json'), manifest = json('textures/manifest.json'), pictures = new Map(), loader = new THREE.TextureLoader();
for (const f of ['leaf_diff', ...PBR.flatMap(k => ['diff', 'orm', 'nor'].map(m => `${k}_${m}`))]) { const p = loader.loadAsync(`textures/web/${f}.webp`).then(async t => { await t.image.decode?.().catch(() => {}); return t; }); p.catch(() => {}); pictures.set(f, p); }
manifest.catch(() => {});
const say = text => { const m = $('msg'); if (m) m.textContent = text; return new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; requestAnimationFrame(() => c.port2.postMessage(0)); setTimeout(r, 120); }); };      // lets the browser paint the text before the next long step
// Stand-ins of one pixel: the shaders are compiled once, with their final set of maps, and not again for every picture that arrives.
function standIns(mats) {
  const dot = c => { const t = new THREE.DataTexture(new Uint8Array(c), 1, 1); t.needsUpdate = true; return t; }, white = dot([255, 255, 255, 255]), flat = dot([128, 128, 255, 255]);
  for (const k of PBR) { const m = mats[k]; m.map = m.roughnessMap = m.metalnessMap = white; m.normalMap = flat; } Object.assign(mats.leaves, { map: white, alphaTest: 0.36 });
}

async function start() {
  const data = await plan; await say('正在搭建校园…');
  const campus = buildCampus(data); standIns(campus.mats); const { buildings, mats } = campus, noLeaves = (mats.leaves.visible = false), wide0 = innerWidth > 700;

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  $('view').append(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(); scene.add(campus.root);
  scene.fog = new THREE.FogExp2('#cfd9e2', 0.00016);
  // sky backdrop: blue overhead, bright haze at the horizon, thin clouds
  const vault = new THREE.Mesh(new THREE.SphereGeometry(6500, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3() }, sunCol: { value: new THREE.Color() }, day: { value: 1 } },
    vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 v; uniform vec3 top, low, sunDir, sunCol; uniform float day;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){ vec3 d = normalize(v); float y = max(d.y, 0.); vec3 c = mix(low, top, pow(smoothstep(0., .75, y), .62)); vec2 q = d.xz/(y+.12)*1.15; float f = n(q)*.5 + n(q*2.1+4.)*.28 + n(q*4.3+9.)*.15 + n(q*9.)*.07;
        c = mix(c, vec3(1.)*(.25+.75*day), smoothstep(.5, .85, f)*smoothstep(.02, .3, y)*.5*day); c += sunCol*(pow(max(dot(d, sunDir), 0.), 380.)*1.1 + pow(max(dot(d, sunDir), 0.), 9.)*.16); gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }` }));
  vault.renderOrder = -1; vault.frustumCulled = false; scene.add(vault);
  const few = matchMedia('(pointer:coarse)').matches, water = liveWater(campus.pool.water, mats), evening = eveningLights({ scene, lamps: campus.lamps, mats, few }); scene.add(water.group); for (const r of campus.walk.rooms) if (r.object) evening.shine(r.object); let indoor = 0, clock = 3;
  const cam = new THREE.PerspectiveCamera(38, 1, 5, 9000);
  const ctl = new OrbitControls(cam, renderer.domElement);
  Object.assign(ctl, { enableDamping: !calm, dampingFactor: 0.09, maxPolarAngle: 1.52, minDistance: 5, maxDistance: 1900 });

  const sun = new THREE.DirectionalLight('#fff', 3), sky = new THREE.HemisphereLight('#fff', '#b79c80', 1);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.25;
  Object.assign(sun.shadow.camera, { left: -660, right: 660, top: 560, bottom: -560, near: 100, far: 2400 });
  const [bx0, bx1, by0, by1] = campus.base, mid = new THREE.Vector3((bx0 + bx1)/2, 0, -(by0 + by1)/2);
  sun.target.position.copy(mid); scene.add(sun, sun.target, sky);

  // Rooms: ceiling light from just below the ceiling, so that furniture, desks, stairs and walls throw soft shadows on the floor.
  const lampLight = new THREE.DirectionalLight('#fff4e4', 0), roomCast = o => /^(clear|pane|frost|shade|glow|slats|leaves)$/.test(o.material.name) || o.traverse && (o.castShadow = true), REACH = 21; lampLight.castShadow = true; lampLight.shadow.mapSize.set(few ? 1024 : 1536, few ? 1024 : 1536); lampLight.shadow.bias = -.0012; lampLight.shadow.normalBias = .025;
  Object.assign(lampLight.shadow.camera, { left: -REACH, right: REACH, top: REACH, bottom: -REACH, near: .05, far: 9 }); sun.shadow.autoUpdate = lampLight.shadow.autoUpdate = false; scene.add(lampLight, lampLight.target);
  { // The light falls at a slant, but its shadow picture starts at a level plane just below the ceiling, otherwise the ceiling itself would darken half the room.
    const c = lampLight.shadow.camera, all = new THREE.Matrix4(), slant = new THREE.Matrix4().set(1, 0, -1.5/3.05, 0, 0, 1, 1.05/3.05, 0, 0, 0, 1, 0, 0, 0, 0, 1); c.updateProjectionMatrix(); c.projectionMatrix.multiply(slant); c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.rotation.set(-Math.PI/2, 0, 0);
    lampLight.shadow.updateMatrices = function (l) { c.position.set(l.target.position.x, l.position.y, l.target.position.z); c.updateMatrixWorld(); all.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); this._frustum.setFromProjectionMatrix(all, c.coordinateSystem, c.reversedDepth); this.matrix.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(all); }; }
  const lampAt = new THREE.Vector3(1e9, 0, 0);
  function cast() { sun.shadow.needsUpdate = true; if (indoor) lampLight.shadow.needsUpdate = true; renderer.shadowMap.needsUpdate = true; }
  function aimLamp(x, y, z) { if (Math.hypot(x - lampAt.x, y - lampAt.y) < 5 && Math.abs(z - lampAt.z) < .7) return; lampAt.set(x, y, z); lampLight.target.position.set(x, z, -y); lampLight.position.set(x + 1.5, z + 2.9, -y + 1.05); lampLight.updateMatrixWorld(); lampLight.target.updateMatrixWorld(); lampLight.shadow.needsUpdate = true; renderer.shadowMap.needsUpdate = true; redraw(); }
  const wideShadow = { left: -660, right: 660, top: 560, bottom: -560 }, sunDir = new THREE.Vector3(0, 1, 0);
  function aimShadow(p) {      // the whole campus, or a sharp patch around the walking figure
    const k = p ? 62 : 0; Object.assign(sun.shadow.camera, p ? { left: -k, right: k, top: k, bottom: -k } : wideShadow); sun.shadow.normalBias = p ? .035 : .25; sun.shadow.bias = p ? -.00012 : -.0004; spotAt = p; const c = p ? new THREE.Vector3(p[0], 0, -p[1]) : mid; sun.target.position.copy(c); sun.position.copy(sunDir).multiplyScalar(1200).add(c); sun.shadow.camera.updateProjectionMatrix(); cast(); redraw();
  }
  let picked = null, spotAt = null, daytime = 17;
  // Reflections come from a physical sky that follows the time of day.
  const pmrem = new THREE.PMREMGenerator(renderer), skyScene = new THREE.Scene(), dome = new Sky(); let env = null;
  dome.scale.setScalar(1000); Object.assign(dome.material.uniforms.turbidity, { value: 9 }); dome.material.uniforms.rayleigh.value = 0.45;
  dome.material.uniforms.mieCoefficient.value = 0.004; dome.material.uniforms.mieDirectionalG.value = 0.75; skyScene.add(dome);
  function updateSky(day) {
    dome.material.uniforms.sunPosition.value.copy(sunDir);
    const next = pmrem.fromScene(skyScene, 0.02, 1, 2000); for (const k of ['steel', 'glass', 'lit', 'water', 'clear', 'pane', 'frost', 'polished']) { mats[k].envMap = indoors && shiny.includes(k) ? lamps : next.texture; mats[k].envMapIntensity = (k === 'steel' ? 0.4 : k === 'glass' || k === 'lit' ? 0.42 : 0.3)*(0.06 + 0.94*day); base[k] = mats[k].envMapIntensity; }      // matt surfaces keep the plain sky light
    env?.dispose(); env = next; if (picked) pick(picked);
  }

  const base = { color: new THREE.Color(), ground: new THREE.Color(), power: 1 }, shiny = ['steel', 'polished', 'glass', 'lit'];
  let lamps = null, indoors = false;
  function roomLight(k, warm, tone, power = 2.15) { if ((k > .5) !== indoors) { indoors = k > .5; lamps ||= pmrem.fromScene(new RoomEnvironment(), .04).texture; for (const m of shiny) mats[m].envMap = indoors ? lamps : env.texture; } if (k === indoor && k === 0) return; indoor = k; sky.color.copy(base.color); sky.groundColor.copy(base.ground); if (k) { sky.color.lerp(warm, k); sky.groundColor.lerp(tone, k); } sky.intensity = base.power*(1 - k) + power*.5*k; lampLight.intensity = power*.62*k; mats.plaster.emissiveIntensity = .2 - .04*k; for (const m of shiny) mats[m].envMapIntensity = indoors ? (m === 'steel' ? .55 : .3) : base[m]*(1 - .62*k); evening.dim(k); evening.sync(); }
  let dirty = true, fly = null;
  const redraw = () => { dirty = true; };
  ctl.addEventListener('change', redraw);
  ctl.addEventListener('start', () => { fly = null; });

  // --- sun: position for 21 June at the campus, Central European Summer Time
  const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);
  function setHour(h) {
    const lat = 49.149*Math.PI/180, dec = 23.44*Math.PI/180, ha = (h - 2 + 9.2164/15 - 0.03 - 12)*Math.PI/12;
    const alt = Math.asin(Math.sin(lat)*Math.sin(dec) + Math.cos(lat)*Math.cos(dec)*Math.cos(ha));
    const e = -Math.cos(dec)*Math.sin(ha), n = Math.cos(lat)*Math.sin(dec) - Math.sin(lat)*Math.cos(dec)*Math.cos(ha);
    const day = THREE.MathUtils.smoothstep(alt, -0.1, 0.25), up = Math.max(alt, 0.07), k = Math.cos(up)/Math.hypot(e, n);
    sunDir.set(e*k, Math.sin(up), -n*k).normalize(); sun.position.copy(sunDir).multiplyScalar(1200).add(sun.target.position);
    sun.intensity = 3.4*THREE.MathUtils.smoothstep(alt, -0.02, 0.2); sun.color = mix('#ff9a55', '#fff3e0', THREE.MathUtils.smoothstep(alt, 0, 0.6));
    sky.intensity = 1.1 + .5*day; sky.color = mix('#8496cc', '#eaf1fb', day); sky.groundColor = mix('#4a4658', '#8f8d84', day); base.color.copy(sky.color); base.ground.copy(sky.groundColor); base.power = sky.intensity;
    const U = vault.material.uniforms, dusk = alt > -0.12 && alt < 0.24 ? 1 - Math.abs(alt - 0.05)/0.19 : 0; U.day.value = day; U.top.value.copy(mix('#0d1530', '#3f78bd', day)); U.low.value.copy(mix('#2a3350', '#c9dbea', day)).lerp(new THREE.Color('#eba77c'), .6*Math.max(0, dusk));
    U.sunDir.value.copy(sunDir); U.sunCol.value.copy(sun.color).multiplyScalar(THREE.MathUtils.smoothstep(alt, -0.02, 0.1)); scene.background = U.low.value.clone(); scene.fog.color.copy(U.low.value);
    mats.lit.emissiveIntensity = 1.5*(1 - day); mats.leaves.userData.back.value = day*THREE.MathUtils.smoothstep(alt, 0, .35);
    const m = Math.round(h*60); $('clock').value = `${String(Math.floor(m/60)).padStart(2, '0')}:${String(m%60).padStart(2, '0')}`;
    updateSky(day); evening.set(day, indoor); water.light(day, new THREE.Color('#ffffff').lerp(sun.color, .35)); daytime = h; $('daytime').textContent = `时间：${h < 5.5 || h > 21.4 ? '夜晚' : h > 19.5 || h < 7 ? '傍晚' : h > 17.4 ? '下午' : '白天'}`; cast(); redraw();
  }
  $('hour').oninput = e => setHour(+e.target.value);
  const TIMES = [['白天', 14], ['下午', 18.9], ['傍晚', 21], ['夜晚', 22.4]]; $('daytime').onclick = () => { const k = TIMES.find(t => t[1] > daytime + .01) || TIMES[0]; $('hour').value = k[1]; setHour(k[1]); $('daytime').blur(); };

  // --- camera moves
  function goto(pos, target) {
    const portrait = cam.aspect < 1 ? 1.55 : 1;
    const t1 = new THREE.Vector3(...target), p1 = new THREE.Vector3(...pos).sub(t1).multiplyScalar(portrait).add(t1);
    if (calm) { cam.position.copy(p1); ctl.target.copy(t1); ctl.update(); redraw(); return; }
    fly = { t: 0, p0: cam.position.clone(), t0: ctl.target.clone(), p1, t1 };
  }
  const VIEWS = {
    '全景': [[-560, 700, 720], [-20, 0, -165]],
    '核心校区': [[-335, 300, 430], [35, 0, 15]],
    '中央广场': [[-75, 38, 105], [-8, 8, -8]],
    '北区主轴': [[-16, 15, 42], [27, 8, -62]],
    '电梯': [[84, 11, 141], [47, 5.5, 117]],
    '喷泉': [[56, 4.2, -56], [38, 3.2, -74]],
    '旗阵': [[-184, 4.5, 62], [-140, 3.6, 66]],
    '台阶': [[-84, 1.6, 127], [-79.5, 1.2, 100]],
    '隧道': [[-66.6, -2.3, 148.8], [-48, -2.7, 166.5]],
    '大厅': [[-71.2, 3.4, -11.2], [-86, 1.9, -17.6]],
    'GRAVITY': [[-47, 5.5, 22], [-78, 3.5, -4]],
    '俯视': [[-40, 1640, -186], [-40, 0, -187]],
  };
  for (const [name, v] of Object.entries(VIEWS)) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.onclick = () => { pick(null); goto(...v); }; $('views').append(b);
  }

  // --- buildings: list, labels, details
  const marks = new Map(), glow = new Map();
  for (const b of [...buildings.values()].sort((a, c) => (a.key.length > 1) - (c.key.length > 1) || a.key.localeCompare(c.key))) {
    const li = document.createElement('li'), row = document.createElement('button'), k = document.createElement('b'), s = document.createElement('span'), tag = document.createElement('button');
    row.type = tag.type = 'button'; k.textContent = tag.textContent = b.key; s.textContent = b.name; row.append(k, s); li.append(row); $('list').append(li);
    row.title = tag.title = b.name; tag.setAttribute('aria-label', `${b.key} ${b.name}`);
    row.onclick = tag.onclick = () => pick(b.key, true); $('labels').append(tag); marks.set(b.key, { row, tag, b });
  }
  function describe(b) {
    const box = $('info'); box.replaceChildren();
    const add = (tag, text, to = box) => { const e = document.createElement(tag); e.textContent = text; to.append(e); return e; };
    if (!b) { add('h2', `${buildings.size} 栋建筑`); add('p', '点击模型或列表中的建筑查看详情。'); return; }
    add('h2', `${b.key} ${b.name}`); add('p', b.use); const dl = add('dl', '');
    const rows = [['地址', /^\d+$/.test(b.no) ? `Bildungscampus ${b.no}` : b.no], ['分区', ZONE[b.zone]], ['地上层数', b.sketch ? `约 ${b.levels}（估算）` : `${b.levels}`],
      ['高度', b.surveyed ? `${b.surveyed === 'ca' ? '约 ' : ''}${Math.round(b.height)} m` : `约 ${Math.round(b.height)} m（按层数估算）`], ['建成', b.year], ['总建筑面积', b.gfa && `${b.approx ? '约 ' : ''}${b.gfa.toLocaleString('de-DE')} m²`]];
    for (const [t, d] of rows) if (d) { add('dt', t, dl); add('dd', d, dl); }
  }
  function pick(key, move) {
    if (picked) buildings.get(picked).group.children.forEach(m => { m.material = glow.get(m); });
    picked = key;
    for (const [k, m] of marks) for (const e of [m.row, m.tag]) e.setAttribute('aria-pressed', k === key);
    const b = key && buildings.get(key); describe(b); redraw(); if (!b) return;
    b.group.children.forEach(m => { glow.set(m, m.material); if (m.material !== mats.glass && m.material !== mats.lit) { m.material = m.material.clone(); m.material.emissive.set('#c2410c'); m.material.emissiveIntensity = 0.09; } });
    marks.get(key).row.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (move) { const a = b.anchor, dir = (key === 'O' ? new THREE.Vector3(-0.3, 0, -1) : cam.position.clone().sub(ctl.target)).setY(0).normalize()   // O is hidden behind L from the south
        , d = 80 + b.height + b.radius;
      goto([a.x + dir.x*d, b.height + 42 + b.radius*0.7, a.z + dir.z*d], [a.x, b.height*0.4, a.z]); }
  }
  const ray = new THREE.Raycaster(); let down = null;
  renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (walk.on || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    ray.setFromCamera(new THREE.Vector2(e.clientX/innerWidth*2 - 1, 1 - e.clientY/innerHeight*2), cam);
    const hit = ray.intersectObject(campus.root, true).find(h => h.object.visible);
    pick(hit?.object.userData.key ?? null);
  });
  $('ctx').onchange = e => { campus.context.visible = e.target.checked; cast(); redraw(); };
  $('lab').onchange = e => { $('labels').hidden = !e.target.checked; };

  // --- level of detail: window frames, sills, sleepers, furniture only near the camera
  const near = [], watch = root => root.traverse(o => { if (o.userData.detail) { const g = o.isInstancedMesh || o.isBatchedMesh ? o : o.geometry; g.computeBoundingBox(); near.push([o, g.boundingBox]); } }); watch(campus.root);
  const LOD = wide0 ? 330 : 200;
  for (const r of campus.walk.rooms) r.object?.traverse(o => o.isMesh && roomCast(o));
  const middle = r => r.shell.reduce((s, p) => [s[0] + p[0]/r.shell.length, s[1] + p[1]/r.shell.length], [0, 0]), halls = campus.walk.rooms.filter(r => r.object).map(r => { const c = middle(r); return [r, c, Math.max(...r.shell.map(p => Math.hypot(p[0]-c[0], p[1]-c[1])))]; });
  // rooms of the other buildings: built when one comes near, hidden again behind their walls
  const ensure = r => { if (!r.built) { r.build(); watch(r.built.object); evening.shine(r.built.object); r.built.object.traverse(o => o.isMesh && roomCast(o)); cast(); } return r.built; }, later = campus.walk.later;
  const gap = (r, x, y) => { let b = 1e9; for (const p of r.parts) p.forEach((a, i) => { const q = p[(i+1)%p.length], u = q[0]-a[0], v = q[1]-a[1], t = Math.max(0, Math.min(1, ((x-a[0])*u + (y-a[1])*v)/(u*u + v*v || 1))); b = Math.min(b, Math.hypot(a[0]+u*t-x, a[1]+v*t-y)); }); return b; };
  const lod = () => { evening.place(cam.position); const cx = cam.position.x, cy = -cam.position.z; for (const r of later) { const d = Math.max(0, Math.hypot(cx - r.mid[0], cy - r.mid[1]) - r.R), on = r.glass ? d < 150 && cam.position.y < 120 : walk.on && d < 26 && (gap(r, cx, cy) < 22 || r.built?.within(cx, cy, cam.position.y)); if (on) ensure(r); if (r.built && r.built.object.visible !== on || r.plug.visible === on) { if (r.built) r.built.object.visible = on; r.plug.visible = !on; cast(); } }
    for (const [r, c, R] of halls) r.object.visible = Math.hypot(cam.position.x - c[0], cam.position.z + c[1]) < R + 190; for (const [o, box] of near) { if (o.parent.visible === false) continue; o.visible = box.distanceToPoint(cam.position) < (o.isBatchedMesh ? 1500 : LOD); if (o.visible) o.userData.lod?.(cam.position); } };

  // --- PBR textures: loaded after the first picture is on screen
  async function textures() {
    const man = await manifest, aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    let queue = Promise.resolve(); const turn = () => queue = queue.then(() => new Promise(r => { requestAnimationFrame(r); setTimeout(r, 100); }));      // one upload to the graphics card per frame, so the picture keeps moving
    const get = async (name, map, size, srgb) => { const t = await pictures.get(`${name}_${map}`); await turn();
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.setScalar(1/size); t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; renderer.initTexture(t); return t; };
    pictures.get('leaf_diff').then(t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; Object.assign(mats.leaves, { map: t, visible: true }); cast(); redraw(); });
    await Promise.all(PBR.map(async k => {
      const { size } = man.materials[k], [diff, orm, nor] = await Promise.all([get(k, 'diff', size, true), get(k, 'orm', size), get(k, 'nor', size)]), m = mats[k];
      m.map = diff; m.roughnessMap = m.metalnessMap = orm; m.normalMap = nor; m.roughness = m.metalness = 1; m.color.setScalar(1/man.base); evening.sync();
      for (const c of glow.values()) if (c === m) pick(picked);        // refresh the highlighted copy
      redraw();
    }));
  }

  // --- draw only when something changed
  let scale = Math.min(devicePixelRatio, 2), slow = 0;
  function resize() {
    renderer.setPixelRatio(scale); renderer.setSize(innerWidth, innerHeight); cam.aspect = innerWidth/innerHeight;
    // shift the picture so the panels do not cover the middle of the model
    const wide = innerWidth > 700; if (walk.on) { cam.clearViewOffset(); cam.updateProjectionMatrix(); } else cam.setViewOffset(innerWidth, innerHeight, wide ? -145 : 0, wide ? 30 : -30, innerWidth, innerHeight);
    document.documentElement.style.setProperty('--barh', `${$('bar').offsetHeight}px`); redraw();
  }
  addEventListener('resize', resize);
  const v = new THREE.Vector3(), seen = new THREE.Vector3(1e9, 0, 0); let skip = 0;
  let corners = few ? null : occlusion(renderer, scene);      // phones do without it
  const spring = new THREE.Vector3(41, .5, -68);
  function frame(dt) {
    if (!calm && cam.position.distanceTo(spring) < 75) { clock += dt; dirty = true; } water.step(clock, renderer.domElement.height/(2*Math.tan(cam.fov*Math.PI/360)));
    if (walk.on) { const lively = walk.update(dt); if (!lively && !dirty && ++skip % 4) return; dirty = false; if (cam.position.distanceTo(seen) > 1.5) { seen.copy(cam.position); lod(); } vault.position.copy(cam.position); renderer.render(scene, cam); if (corners) corners.draw(cam, .55 + .4*indoor); return; }
    if (fly) { fly.t = Math.min(1, fly.t + dt/1.1); const s = fly.t*fly.t*(3 - 2*fly.t);
      cam.position.lerpVectors(fly.p0, fly.p1, s); ctl.target.lerpVectors(fly.t0, fly.t1, s); if (fly.t === 1) fly = null; dirty = true; }
    ctl.update(); const n = Math.min(5, Math.max(0.4, cam.position.distanceTo(ctl.target)*0.06)); if (Math.abs(n - cam.near) > 0.02) { cam.near = n; cam.updateProjectionMatrix(); dirty = true; }
    if (!dirty) return; dirty = false; vault.position.copy(cam.position); lod(); renderer.render(scene, cam);
    for (const { tag, b } of marks.values()) { v.copy(b.anchor).project(cam);
      tag.style.visibility = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 ? 'visible' : 'hidden';
      tag.style.transform = `translate(${(v.x + 1)*innerWidth/2}px,${(1 - v.y)*innerHeight/2}px) translate(-50%,-50%)`; }
  }
  const walk = makeWalk({ campus, scene, cam, ctl, canvas: renderer.domElement, light: roomLight, lamp: aimLamp, shadow: aimShadow, touch: matchMedia('(pointer:coarse)').matches, load: () => json('data/student.json'), ensure });
  const enter = async place => { fly = null; pick(null); for (const b of document.querySelectorAll('.walkin')) b.disabled = true; try { await walk.start(place); mats.lit.emissiveIntensity ||= 0; resize(); seen.set(1e9, 0, 0); for (const b of $('places').children) b.setAttribute('aria-pressed', b.textContent === place); $('more').value = [...$('more').options].some(o => o.value === place) ? place : ''; } finally { for (const b of document.querySelectorAll('.walkin')) b.disabled = false; } };
  { const list = Object.entries(walk.PLACES).filter(([, p]) => !Array.isArray(p)), group = (label, f) => { const g = document.createElement('optgroup'); g.label = label; for (const [n, p] of list) if (f(p.r)) { const o = document.createElement('option'); o.value = o.textContent = n; g.append(o); } if (g.children.length) $('more').append(g); }; group('按照片和平面图做的室内', r => !r.sketch); group('示意室内（没有找到室内资料）', r => r.sketch); $('more').onchange = e => { if (e.target.value) enter(e.target.value); e.target.blur(); }; }
  for (const name of walk.places.filter(n => Array.isArray(walk.PLACES[n]) || n === '图书馆')) { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.onclick = () => { enter(name); b.blur(); }; $('places').append(b); }
  $('walkin').onclick = () => enter('食堂门口'); $('leave').onclick = () => { walk.stop(); resize(); redraw(); };
  resize(); setHour(+$('hour').value); describe(null);
  cam.position.set(...VIEWS['全景'][0]); ctl.target.set(...VIEWS['全景'][1]);
  if (cam.aspect < 1) cam.position.sub(ctl.target).multiplyScalar(1.55).add(ctl.target);
  ctl.update(); await say('正在准备画面…'); if (!window.__still) await renderer.compileAsync(scene, cam); $('msg').remove();
  let last = performance.now();
  const loop = now => {
    const drew = dirty || fly || walk.on; frame(Math.min(0.05, (now - last)/1000));
    if (drew && now - last < 400 && document.visibilityState === 'visible') { slow = now - last > 30 ? slow + 1 : Math.max(0, slow - 1);      // lower the resolution if frames stay slow
      if (slow > 24 && corners && walk.on && scale <= 1) { corners = null; slow = 0; } if (slow > 24 && scale > 1) { scale = Math.max(1, scale - 0.25); slow = 0; resize(); } }
    last = now; if (!window.__still) requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  textures().catch(err => console.warn('Textures not loaded, showing plain colours.', err));
  window.__campus = { scene, goto, frame, pick, setHour, VIEWS, redraw, renderer, mats, walk, campus, enter, cam };
}
start().catch(err => { console.error(err); const m = $('msg'); if (m) m.textContent = '模型没有加载成功。请刷新页面，或换用支持 WebGL 的浏览器。'; });
