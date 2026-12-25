// Daylight by the height of the sun. Sky colours are measured on photographs taken on the campus by the user: midday from the bridge,
// low sun on the green, the sunset behind the Forum; the blue hour follows a photograph by Roland Halbe.
import * as THREE from 'three';
//  sun height, sky overhead, 20 degrees up, horizon | clouds: lit, shaded, cover, drawn out | sun: strength, colour | sky light: strength, colour, from the ground | horizon on the side of the sun
const KEYS = [
  [62, '#4a83cf', '#86b0e4', '#c3d8ee', '#ffffff', '#b4c0d2', .60, 0, 3.1, '#fff3e4', 1.15, '#cfdef3', '#8e8a82', '#d3e2f0'],
  [27, '#5088d8', '#8db5ea', '#cadff3', '#fffdf8', '#b2c0d6', .50, .1, 5.2, '#ffeed8', .88, '#bcd1f2', '#8a857c', '#e3e8ea'],
  [10, '#5a8fd9', '#86b4eb', '#acd3f0', '#fff4e6', '#a6b8d6', .30, .3, 3.9, '#ffb67c', 1.0, '#b3c6e6', '#6e6966', '#f3e2c4'],
  [3, '#6d8fc4', '#a8c0de', '#d6d3cf', '#ffc9a0', '#9aa5ba', .42, .8, 1.9, '#ff9252', .92, '#b6c0d8', '#5f5a58', '#ffd3a0'],
  [-2, '#7d92b4', '#b4c3d3', '#c5c4c6', '#ff9a6e', '#a6a4b0', .56, 1, 0, '#ff8a50', .80, '#c0c6d2', '#5a5552', '#f6d5b2'],
  [-5, '#38497f', '#5f73a6', '#8d8fae', '#8d7f9c', '#525e8c', .50, 1, 0, '#ff8a50', .50, '#98a6d0', '#36353c', '#d8a790'],
  [-8.5, '#17194a', '#252a68', '#3c3f78', '#30346f', '#191b48', .55, .6, 0, '#ff8a50', .5, '#8390c8', '#26262f', '#5b4f7c'],
];
const C = c => new THREE.Color(c);
export function daylight(alt) {      // alt in degrees
  const i = Math.max(1, KEYS.findIndex(k => k[0] <= alt) === -1 ? KEYS.length - 1 : KEYS.findIndex(k => k[0] <= alt)), a = KEYS[i-1], b = KEYS[i], t = Math.min(1, Math.max(0, (a[0] - alt)/(a[0] - b[0]))), m = j => typeof a[j] === 'number' ? a[j] + (b[j] - a[j])*t : C(a[j]).lerp(C(b[j]), t);
  return { zen: m(1), mid: m(2), low: m(3), lit: m(4), shade: m(5), cover: m(6), streak: m(7), sun: m(8), sunCol: m(9), sky: m(10), skyCol: m(11), ground: m(12), glow: m(13) };
}
export function makeSky() {
  const v3 = () => ({ value: new THREE.Color() }), U = { zen: v3(), mid: v3(), low: v3(), lit: v3(), shade: v3(), glow: v3(), sunCol: v3(), floor: v3(), cover: { value: .5 }, streak: { value: 0 }, disc: { value: 1 }, sunDir: { value: new THREE.Vector3(0, 1, 0) } };
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U, vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 v; uniform vec3 zen, mid, low, lit, shade, glow, sunCol, floor_, sunDir; uniform float cover, streak, disc;
      float h(vec2 p){ p = fract(p*vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y)*p.x*7.13); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      const mat2 R = mat2(.80, .60, -.60, .80);
      float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 6; i++) { s += a*n(p); p = R*p*2.03 + 7.1; a *= .5; } return s; }
      float cloud(vec2 q){ vec2 w = q + .55*vec2(n(q*1.1 + 3.), n(q*1.1 + 11.)); return fbm(w*1.25); }
      void main(){ vec3 d = normalize(v); float y = max(d.y, 0.); vec2 s2 = normalize(sunDir.xz), d2 = normalize(d.xz + 1e-5); float side = clamp(.5 + .5*dot(s2, d2), 0., 1.);
        vec3 hor = mix(low, glow, pow(side, 3.)); vec3 c = mix(hor, mid, smoothstep(0., .34, y)); c = mix(c, zen, smoothstep(.22, .95, y));
        // clouds: heaps at midday, drawn out into bands towards the evening; lit from the side of the sun
        vec2 q = d.xz/(y + .14); vec2 along = normalize(vec2(-s2.y, s2.x) + .10*s2), Q = vec2(dot(q, along)*mix(1., .30, streak), dot(q, vec2(-along.y, along.x))*mix(1., 1.35, streak))*.95 + 2.7;
        float f = cloud(Q), g = cloud(Q + .13*vec2(dot(s2, along), dot(s2, vec2(-along.y, along.x)))), T = 1.02 - cover - streak*(.06 + .20*exp(-pow((y - .20)/.13, 2.))), a = smoothstep(T - .02, T + mix(.17, .30, streak), f + .22*0.)*smoothstep(.015, .16, y)*mix(1., mix(1., .10, smoothstep(.26, .52, y)), streak);
        float k = clamp(.62 + (f - g)*3.4 - .9*max(0., f - T - .13), 0., 1.); vec3 warm = mix(shade, mix(lit, lit*vec3(1.06, .92, .80), streak*(1. - smoothstep(.12, .40, y))), mix(k, k*(.25 + .75*pow(side, 1.6)), streak)); c = mix(c, warm, a*mix(.94, .82, streak));
        float m = max(dot(d, sunDir), 0.); c += sunCol*disc*(1. - .7*a)*(pow(m, 1400.)*2.4 + pow(m, 90.)*.22 + pow(m, 9.)*.10);
        c = mix(c, floor_, (1. - smoothstep(-.05, -.005, d.y))); gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`.replaceAll('floor_', 'ground') });
  U.ground = U.floor; delete U.floor; const dome = new THREE.Mesh(new THREE.SphereGeometry(6500, 48, 24), mat); dome.renderOrder = -1; dome.frustumCulled = false;
  const scene = new THREE.Scene(), inner = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), mat); scene.add(inner);      // the same sky, for reflections
  return { dome, scene, set(L, dir, disc) { for (const k of ['zen', 'mid', 'low', 'lit', 'shade', 'glow', 'sunCol']) U[k].value.copy(L[k]); U.ground.value.copy(L.ground).multiplyScalar(.10 + .30*L.sky); U.cover.value = L.cover; U.streak.value = L.streak; U.sunDir.value.copy(dir); U.disc.value = disc; } };
}
