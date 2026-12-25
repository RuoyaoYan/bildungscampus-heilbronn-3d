// Lamp light worked out in the materials themselves: up to N lamps near the viewer, each a point or a straight strip of diodes, with an optional beam.
import * as THREE from 'three';
export function lampField(mats, N) {
  const vec = () => Array.from({ length: N }, () => new THREE.Vector4(0, -1e4, 0, 1)), U = { uLa: { value: vec() }, uLb: { value: vec() }, uLc: { value: vec() }, uLd: { value: vec() }, uLn: { value: 0 } };
  const head = `uniform vec4 uLa[${N}], uLb[${N}], uLc[${N}], uLd[${N}]; uniform int uLn;`, body = `
    if (uLn > 0) { vec3 Pw = (vec4(-vViewPosition, 0.)*viewMatrix).xyz + cameraPosition, Nl = normalize((vec4(normal, 0.)*viewMatrix).xyz), Vl = normalize(cameraPosition - Pw), sum = vec3(0.), spk = vec3(0.); float rg = max(material.roughness, .12), a2 = rg*rg*rg*rg;
      for (int i = 0; i < ${N}; i++) { if (i >= uLn) break; vec3 A = uLa[i].xyz, AB = uLb[i].xyz - A; float ll = dot(AB, AB); vec3 L = A + AB*(ll > 0. ? clamp(dot(Pw - A, AB)/ll, 0., 1.) : 0.) - Pw; float d2 = dot(L, L), R = uLa[i].w; if (d2 > R*R) continue; float d = sqrt(d2) + 1e-4; L /= d;
        float nl = dot(Nl, L), w = 1. - d2*d2/(R*R*R*R), E = w*w*(ll > 0. ? 1./(d + .05) : pow(d2 + .03, -.8))*smoothstep(uLb[i].w - .22, uLb[i].w + .12, dot(-L, uLd[i].xyz)); sum += uLc[i].rgb*max(nl, 0.)*E; if (nl > 0. && rg < .72) { float nh = max(dot(Nl, normalize(L + Vl)), 0.), q = nh*nh*(a2 - 1.) + 1.; spk += uLc[i].rgb*nl*E*min(a2/(3.1416*q*q), 14.)*.045; } }
      reflectedLight.directDiffuse += sum*BRDF_Lambert(material.diffuseColor); reflectedLight.directSpecular += spk*.25; }
    #include <lights_fragment_end>`;
  for (const m of Object.values(mats)) { if (!m?.isMeshStandardMaterial) continue; const own = m.onBeforeCompile, key = m.customProgramCacheKey.call(m); m.onBeforeCompile = (s, r) => { own?.call(m, s, r); Object.assign(s.uniforms, U); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + head).replace('#include <lights_fragment_end>', /^(leaves|plants)$/.test(m.name) ? body.replace('max(nl, 0.)*E', '(.12 + .4*abs(nl))*E') : body); }; m.customProgramCacheKey = () => key + (/^(leaves|plants)$/.test(m.name) ? '|soft' : '|lamps') + N; }
  const c = new THREE.Color();
  return { N, fill(list, night) { let n = 0; for (const [l, k] of list) { const b = l.b || [l.x, l.y, l.z], p = l.power*night*k; if (p <= 0) continue; U.uLa.value[n].set(l.x, l.z, -l.y, l.reach || l.r*2.2); U.uLb.value[n].set(b[0], b[2], -b[1], l.beam ? l.beam[3] : -9); c.set(l.colour); U.uLc.value[n].set(c.r*p, c.g*p, c.b*p, 0); if (l.beam) U.uLd.value[n].set(l.beam[0], l.beam[2], -l.beam[1], 0); else U.uLd.value[n].set(0, 0, 0, 0); n++; } U.uLn.value = n; }, off() { U.uLn.value = 0; } };
}
