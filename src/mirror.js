// The pool in front of the Forum shows the sky, the trees and the lamps upside down. Drawn a second time at reduced size, only while the pool is near and in view.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { POOL } from './ost.js';
export function poolMirror(scene, details) {
  const g = new THREE.BufferGeometry(), y = .094, mid = new THREE.Vector3(), box = new THREE.Box3(), look = new THREE.Frustum(), M = new THREE.Matrix4(); { const c = POOL.reduce((s, p) => [s[0] + p[0]/4, s[1] + p[1]/4], [0, 0]); mid.set(c[0], y, -c[1]); }
  // Reflector expects a plane that faces +z
  g.setAttribute('position', new THREE.Float32BufferAttribute(POOL.flatMap(p => [p[0] - mid.x, -(-p[1] - mid.z), 0]), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0,0,1, 0,0,1, 0,0,1, 0,0,1], 3)); const s = (POOL[1][0]-POOL[0][0])*(POOL[2][1]-POOL[0][1]) - (POOL[1][1]-POOL[0][1])*(POOL[2][0]-POOL[0][0]); g.setIndex(s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
  const m = new Reflector(g, { textureWidth: 1024, textureHeight: 640, clipBias: .001, multisample: 2, shader: { name: 'Pool', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
    vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; void main(){ vUv = textureMatrix*vec4(position, 1.); vW = (modelMatrix*vec4(position, 1.)).xyz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
    fragmentShader: `uniform vec3 color; uniform sampler2D tDiffuse; varying vec4 vUv; varying vec3 vW;
      void main(){ vec3 V = cameraPosition - vW; float d = length(V); V /= d; vec2 p = vW.xz, r = vec2(sin(p.x*7.1 + p.y*3.3) + .6*sin(p.y*17. - p.x*9.), cos(p.y*6.3 - p.x*4.1) + .6*cos(p.x*19. + p.y*7.))*.0006; vec4 u = vUv; u.xy += r*u.w*(.4 + 2./(1. + d*.2)); vec3 c = texture2DProj(tDiffuse, u).rgb; float F = .035 + .965*pow(1. - max(V.y, 0.), 4.2); gl_FragColor = vec4(mix(color, c, clamp(F*1.1, 0., 1.)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` } });
  m.material.transparent = true; m.material.uniforms.color.value = new THREE.Color('#0d0c0a'); m.position.copy(mid); m.rotation.x = -Math.PI/2; m.visible = false; m.frustumCulled = false; scene.add(m); m.updateMatrixWorld(); for (const p of POOL) box.expandByPoint(new THREE.Vector3(p[0], y, -p[1]));
  const draw = m.onBeforeRender; m.onBeforeRender = (...a) => { const hid = details().filter(o => o.visible && !/^(leaves|bark|plants|led)$/.test(o.material.name)); for (const o of hid) o.visible = false; draw.apply(m, a); for (const o of hid) o.visible = true; };
  return { mesh: m, get on() { return m.visible; }, stop() { scene.remove(m); m.dispose(); }, aim(cam) { cam.updateMatrixWorld(); look.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); m.visible = cam.position.y > y + .1 && cam.position.y < 45 && box.distanceToPoint(cam.position) < 70 && look.intersectsBox(box); } };
}
