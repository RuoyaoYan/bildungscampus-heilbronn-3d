// Ambient occlusion for the walk: corners, feet of furniture and undersides get darker, as they do under soft light.
// The picture itself is drawn as always; a depth picture of half the size gives the shading, which is laid over it at the end.
import * as THREE from 'three';
export function occlusion(renderer, scene) {
  const depth = new THREE.WebGLRenderTarget(4, 4, { depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) }), soft = new THREE.WebGLRenderTarget(4, 4, { format: THREE.RGFormat, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
  const blank = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }), tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const U = { tD: { value: depth.depthTexture }, inv: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, tA: { value: soft.texture }, power: { value: 1 } }, vertexShader = 'varying vec2 u; void main(){ u = position.xy*.5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
  const calc = new THREE.ShaderMaterial({ uniforms: U, vertexShader, depthTest: false, depthWrite: false, toneMapped: false, fragmentShader: `varying vec2 u; uniform sampler2D tD; uniform mat4 inv, proj; uniform vec2 px;
    vec3 at(vec2 p){ vec4 v = inv*vec4(vec3(p, texture2D(tD, p).x)*2. - 1., 1.); return v.xyz/v.w; }
    void main(){ float z = texture2D(tD, u).x; vec3 P = at(u); if (z >= 1. || P.z < -48.) { gl_FragColor = vec4(1., 48., 0., 1.); return; }
      vec3 r = at(u + vec2(px.x, 0.)) - P, l = P - at(u - vec2(px.x, 0.)), t = at(u + vec2(0., px.y)) - P, b = P - at(u - vec2(0., px.y)); vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
      float R = .62, s = min(.22, .5*proj[1][1]*R/-P.z), turn = .3927*mod(floor(mod(gl_FragCoord.x, 4.))*5. + floor(mod(gl_FragCoord.y, 4.))*4. + floor(mod(gl_FragCoord.y, 4.)*.5)*2., 16.), o = 0.; vec2 asp = vec2(proj[0][0]/proj[1][1], 1.);
      for (int i = 0; i < 14; i++) { float k = (float(i) + .5)/14., a = turn + float(i)*2.39996; vec3 Q = at(u + vec2(cos(a), sin(a))*asp*s*sqrt(k)) - P; float d = length(Q) + 1e-4; o += max(0., dot(N, Q)/d - .09 - .0012*-P.z)*smoothstep(R*1.7, R*.35, d); }
      gl_FragColor = vec4(1. - min(1., o/14.*2.1)*smoothstep(48., 26., -P.z), -P.z, 0., 1.); }` });
  const lay = new THREE.ShaderMaterial({ uniforms: U, vertexShader, depthTest: false, depthWrite: false, toneMapped: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, fragmentShader: `varying vec2 u; uniform sampler2D tA; uniform vec2 px; uniform float power;
    void main(){ vec2 c = texture2D(tA, u).xy; float s = 0., w = 0.; for (int i = -2; i < 2; i++) for (int j = -2; j < 2; j++) { vec2 q = texture2D(tA, u + (vec2(float(i), float(j)) + .5)*px).xy; float k = exp(-abs(q.y - c.y)*14./(1. + .25*c.y)); s += q.x*k; w += k; } float a = mix(1., s/max(w, 1e-4), power); gl_FragColor = vec4(a, a, a, 1.); }` });
  const full = new THREE.Mesh(tri, calc), stage = new THREE.Scene(), eye = new THREE.Camera(); full.frustumCulled = false; stage.add(full); const size = new THREE.Vector2(), THIN = /^(leaves|plants|shade|glow|led)$/; let hidden = [];
  return { draw(cam, power) {
    renderer.getDrawingBufferSize(size); const w = size.x >> 1, h = size.y >> 1; if (depth.width !== w || depth.height !== h) { depth.setSize(w, h); soft.setSize(w, h); U.px.value.set(1/w, 1/h); }
    hidden.length = 0; scene.traverseVisible(o => { if (o.isPoints || o.isMesh && (o.material.transparent || o.renderOrder < 0 || THIN.test(o.material.name) || Array.isArray(o.material))) hidden.push(o); }); for (const o of hidden) o.visible = false;
    const back = scene.background, over = scene.overrideMaterial, clear = renderer.autoClear; scene.background = null; scene.overrideMaterial = blank; renderer.setRenderTarget(depth); renderer.clear(); renderer.render(scene, cam); scene.background = back; scene.overrideMaterial = over; for (const o of hidden) o.visible = true;
    U.inv.value.copy(cam.projectionMatrixInverse); U.proj.value.copy(cam.projectionMatrix); U.power.value = power; full.material = calc; renderer.setRenderTarget(soft); renderer.render(stage, eye); full.material = lay; renderer.setRenderTarget(null); renderer.autoClear = false; renderer.render(stage, eye); renderer.autoClear = clear; } };
}
