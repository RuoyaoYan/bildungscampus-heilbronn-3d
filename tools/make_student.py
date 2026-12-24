"""The student one steers through the viewer: a clothed figure of 1.76 m modelled with smooth distance fields.

Every garment is one group (its own mesh and colour), weighted to a skeleton of 16 bones. Writes data/student.json.
Needs numpy, scikit-image, fast-simplification.
"""
import json, pathlib, numpy as np
from skimage.measure import marching_cubes
import fast_simplification as fs
ROOT = pathlib.Path(__file__).resolve().parent.parent; V = lambda *a: np.array(a, float)
J = dict(hips=(0, .95, 0), spine=(0, 1.08, -.005), chest=(0, 1.25, -.012), neck=(0, 1.475, -.02), head=(0, 1.555, -.005))
for s, k in (('L', 1), ('R', -1)): J |= {f'arm{s}': (.185*k, 1.42, -.02), f'fore{s}': (.245*k, 1.155, -.03), f'hand{s}': (.272*k, .915, .015), f'leg{s}': (.092*k, .915, 0), f'shin{s}': (.103*k, .5, .012), f'foot{s}': (.108*k, .085, -.02)}
PARENT = dict(hips=None, spine='hips', chest='spine', neck='chest', head='neck'); TIP = dict(hips=(0, .86, 0), spine=(0, 1.25, 0), chest=(0, 1.45, 0), neck=(0, 1.555, 0), head=(0, 1.72, 0))
for s, k in (('L', 1), ('R', -1)): PARENT |= {f'arm{s}': 'chest', f'fore{s}': f'arm{s}', f'hand{s}': f'fore{s}', f'leg{s}': 'hips', f'shin{s}': f'leg{s}', f'foot{s}': f'shin{s}'}; TIP |= {f'arm{s}': J[f'fore{s}'], f'fore{s}': J[f'hand{s}'], f'hand{s}': (.285*k, .80, .03), f'leg{s}': J[f'shin{s}'], f'shin{s}': J[f'foot{s}'], f'foot{s}': (.115*k, .03, .13)}
B = list(J)

def seg(p, a, b): a, b = V(*a), V(*b); d = b-a; t = np.clip(((p-a)@d)/(d@d), 0, 1); return np.linalg.norm(p-a-t[..., None]*d, axis=-1), t
def cap(p, a, b, r0, r1, sq=(1, 1, 1)): q = p*V(*sq); d, t = seg(q, V(*a)*V(*sq), V(*b)*V(*sq)); return d-(r0+(r1-r0)*t)
def ell(p, c, r): q = (p-V(*c))/V(*r); l = np.linalg.norm(q, axis=-1); return (l-1)*min(r)*np.where(l > 1, .9, 1)
def box(p, c, h, r): q = np.abs(p-V(*c))-V(*h)+r; return np.linalg.norm(np.maximum(q, 0), axis=-1)+np.minimum(q.max(-1), 0)-r
def su(a, b, k): h = np.clip(.5+.5*(b-a)/k, 0, 1); return b+(a-b)*h-k*h*(1-h)
def folds(p, c, amp, w, f): d = np.linalg.norm(p-V(*c), axis=-1); return amp*np.exp(-(d/w)**2)*np.sin(p[..., 1]*f+p[..., 0]*31+np.sin(p[..., 2]*40)*1.2)
wob = lambda p, a: a*(np.sin(p[..., 0]*37+p[..., 1]*23)*np.sin(p[..., 1]*41+p[..., 2]*29))

def jacket(p):
    d = cap(p, (0, 1.36, -.02), (0, 1.02, -.004), .165, .150, (1, 1, 1.42)); d = su(d, cap(p, (-.125, 1.415, -.024), (.125, 1.415, -.024), .072, .072), .06); d = su(d, cap(p, (0, .985, 0), (0, .9, 0), .168, .172, (1, 1, 1.3)), .07); d = np.maximum(d, .845-p[..., 1])
    for s, k in (('L', 1), ('R', -1)):
        a = cap(p, J['arm'+s], J['fore'+s], .068, .055); a = su(a, cap(p, J['fore'+s], J['hand'+s], .054, .042), .03); a += folds(p, J['fore'+s], .0055, .075, 150); d = su(d, a, .035)
    hood = su(cap(p, (-.085, 1.475, -.085), (.085, 1.475, -.085), .052, .052), cap(p, (0, 1.44, -.125), (0, 1.37, -.13), .055, .03), .05); d = su(d, hood, .02); collar = np.abs(cap(p, (0, 1.45, -.018), (0, 1.515, -.01), .082, .078))-.012; collar = np.maximum(collar, np.abs(p[..., 1]-1.485)-.04); d = su(d, collar, .015)
    d += wob(p, .0028)+folds(p, (0, 1.05, 0), .0035, .2, 95)
    zipp = np.maximum(np.abs(p[..., 0])-.006, -p[..., 2]); d = d+.004*np.exp(-(zipp/.004)**2)*(p[..., 2] > 0); hem = np.abs(p[..., 1]-.882); return d+.003*np.exp(-(hem/.005)**2)
def trousers(p):
    d = cap(p, (-.05, .93, -.005), (.05, .93, -.005), .118, .118, (1, 1, 1.1))
    for s in 'LR': a = cap(p, J['leg'+s], J['shin'+s], .092, .064); a = su(a, cap(p, J['shin'+s], np.array(J['foot'+s])+[0, .045, 0], .062, .050), .03); a += folds(p, J['shin'+s], .005, .09, 120)+folds(p, np.array(J['foot'+s])+[0, .07, 0], .006, .07, 170); d = su(d, a, .025)
    return np.maximum(d+wob(p, .0018), np.maximum(.105-p[..., 1], p[..., 1]-.93))
def shoes(p, sole=False):
    out = np.full(p.shape[:-1], 9.)
    for s, k in (('L', 1), ('R', -1)):
        x = .11*k; up = su(cap(p, (x, .062, -.055), (x*1.05, .05, .115), .044, .036, (1, 1, 1)), cap(p, (x, .07, -.04), (x, .125, -.035), .046, .043), .03); so = box(p, (x*1.02, .022, .033), (.047, .022, .137), .017); so = np.maximum(so, cap(p, (x, .02, -.055), (x*1.04, .02, .12), .047, .044)); out = np.minimum(out, so if sole else np.maximum(up, .03-p[..., 1]))
    return out
def hands(p):
    out = np.full(p.shape[:-1], 9.)
    for s, k in (('L', 1), ('R', -1)):
        h = V(*J['hand'+s]); d = cap(p, h+[0, -.01, 0], h+[.004*k, -.075, .012], .028, .030, (1.35, 1, 1))
        for i in range(4): z = -.022+i*.0155; d = su(d, su(cap(p, h+[.004*k, -.075, .012+z], h+[-.002*k, -.115, .02+z], .0088, .0082), cap(p, h+[-.002*k, -.115, .02+z], h+[-.016*k, -.145+abs(i-1.6)*.005, .024+z], .0082, .007), .006), .008)
        d = su(d, cap(p, h+[-.008*k, -.03, .032], h+[-.018*k, -.085, .05], .012, .0085), .015); out = np.minimum(out, d)
    return out
def skin(p):
    d = ell(p, (0, 1.665, .004), (.076, .105, .094)); d = su(d, ell(p, (0, 1.598, .032), (.056, .056, .060)), .045); d = su(d, cap(p, (0, 1.46, -.02), (0, 1.58, -.012), .056, .052), .03)
    nose = cap(p, (0, 1.668, .094), (0, 1.632, .112), .0085, .0135); d = su(d, nose, .014); d = su(d, cap(p, (-.030, 1.688, .082), (.030, 1.688, .082), .011, .011), .018)
    for k in (1, -1): d = su(d, ell(p, (.078*k, 1.648, -.006), (.011, .031, .019)), .012); d = -su(-d, ell(p, (.031*k, 1.667, .100), (.017, .009, .010)), .010); d = su(d, ell(p, (.031*k, 1.6665, .085), (.0135, .0125, .0125)), .003); d = su(d, ell(p, (.042*k, 1.632, .072), (.024, .02, .018)), .03)
    d = su(d, cap(p, (-.016, 1.607, .0905), (.016, 1.607, .0905), .0072, .0072), .008); return np.maximum(d, 1.44-p[..., 1])
def eyes(p):
    d = np.minimum(ell(p, (.031, 1.6665, .0935), (.0098, .0072, .0072)), ell(p, (-.031, 1.6665, .0935), (.0098, .0072, .0072)))
    for k in (1, -1): d = np.minimum(d, cap(p, (.018*k, 1.6865, .0985), (.047*k, 1.687, .0865), .0032, .0024))
    return d
def hat(p):
    d = ell(p, (0, 1.695, -.006), (.093, .102, .110)); d = np.maximum(d, 1.700-p[..., 1]-.10*np.clip(-(p[..., 2])*2.2, 0, .35)); cuff = np.abs(ell(p, (0, 1.695, -.006), (.099, .106, .116)))-.006; cuff = np.maximum(cuff, np.abs(p[..., 1]-1.722+.10*np.clip(-(p[..., 2])*2.2, 0, .35))-.024); d = su(d, cuff, .008); a = np.arctan2(p[..., 0], p[..., 2]); return d-.0016*np.cos(a*46)
def hair(p): d = ell(p, (0, 1.665, -.012), (.084, .092, .098)); return np.maximum(np.maximum(d, p[..., 2]-.035), np.maximum(p[..., 1]-1.72, 1.585-p[..., 1]))
def pack(p):
    d = box(p, (0, 1.215, -.215), (.135, .205, .075), .055); d = su(d, box(p, (0, 1.135, -.292), (.105, .105, .028), .024), .012); d = d+.0035*np.exp(-((box(p, (0, 1.215, -.235), (.15, .19, .2), .05))/.004)**2)+wob(p, .003)
    for k in (1, -1):
        pts = [(.085*k, 1.40, -.145), (.098*k, 1.482, -.07), (.105*k, 1.462, .045), (.112*k, 1.33, .112), (.128*k, 1.17, .085), (.135*k, 1.08, -.08)]
        for a, b in zip(pts, pts[1:]): d = np.minimum(d, cap(p, a, b, .0165, .0165, (.75, 1, 1.0)))
    return su(d, cap(p, (-.03, 1.435, -.2), (.03, 1.435, -.2), .009, .009), .01)
# name, field, box, cell size, target triangles, bones
arms = [f'{a}{s}' for a in ('arm', 'fore') for s in 'LR']; G = [
 ('jacket', jacket, ((-.38, .82, -.24), (.38, 1.56, .2)), .0075, 5200, ['hips', 'spine', 'chest', 'neck', *arms]), ('trousers', trousers, ((-.24, .08, -.18), (.24, 1.0, .18)), .0075, 3200, ['hips', 'legL', 'legR', 'shinL', 'shinR']),
 ('shoes', shoes, ((-.2, -.01, -.14), (.2, .19, .2)), .005, 1400, ['footL', 'footR', 'shinL', 'shinR']), ('soles', lambda p: shoes(p, True), ((-.2, -.01, -.14), (.2, .06, .22)), .005, 700, ['footL', 'footR']),
 ('hands', hands, ((-.36, .72, -.06), (.36, .95, .12)), .0042, 1700, ['handL', 'handR']), ('skin', skin, ((-.12, 1.43, -.14), (.12, 1.79, .15)), .0036, 3800, ['neck', 'head']),
 ('eyes', eyes, ((-.06, 1.65, .07), (.06, 1.70, .115)), .002, 420, ['head']), ('hat', hat, ((-.13, 1.64, -.15), (.13, 1.83, .14)), .0036, 1900, ['head']), ('hair', hair, ((-.12, 1.56, -.14), (.12, 1.74, .06)), .0045, 500, ['head']), ('pack', pack, ((-.2, .95, -.34), (.2, 1.53, .16)), .006, 2600, ['chest', 'spine'])]
fields = [g[1] for g in G]; P, N, C, SI, SW, I = [], [], [], [], [], []; base = 0; LODI = []
for gi, (name, f, (lo, hi), h, tris, bones) in enumerate(G):
    ax = [np.arange(a, b, h) for a, b in zip(lo, hi)]; g = np.stack(np.meshgrid(*ax, indexing='ij'), -1); d = f(g); v, t, _, _ = marching_cubes(d, 0, spacing=(h,)*3); v = v+V(*lo)
    v, t = fs.simplify(v.astype(np.float32), t.astype(np.int64), target_count=min(tris, len(t)-10)); v = v.astype(float); e = .002; n = np.stack([f(v+V(*(e*(np.arange(3) == k))))-f(v-V(*(e*(np.arange(3) == k)))) for k in range(3)], -1); n /= np.linalg.norm(n, axis=1)[:, None]+1e-9
    a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]; wrong = (np.cross(b-a, c-a)*(n[t].mean(1))).sum(1) < 0; t[wrong] = t[wrong][:, ::-1]
    occ = np.zeros(len(v))      # soft shadow in folds and under straps: how close is other cloth along the normal
    for k, s in enumerate((.012, .03, .07, .14)): q = v+n*s; m = np.min([ff(q) for ff in fields], 0); occ += np.clip((s-m)/s, 0, 1)*(.42, .3, .2, .16)[k]
    ao = np.clip(1-occ*(.35 if name in ('shoes', 'soles', 'eyes') else .85), .25, 1)
    w = np.stack([np.exp(-(seg(v, J[b], TIP[b])[0]/.062)**2) for b in bones], 1)+1e-9
    if name == 'jacket':
        torso = cap(v, (0, 1.36, -.02), (0, .95, -.004), .165, .160, (1, 1, 1.42)); limb = np.min([cap(v, J['arm'+q], J['fore'+q], .068, .055) for q in 'LR']+[cap(v, J['fore'+q], J['hand'+q], .054, .042) for q in 'LR'], 0); side = np.clip((torso-limb-.004)/.03+.15, 0, 1)*np.clip((np.abs(v[:, 0])-.13)/.05, 0, 1); below = np.clip((1.47-v[:, 1])/.1, 0, 1)
        for i, b in enumerate(bones):
            if b[:-1] in ('arm', 'fore'): w[:, i] *= side*(np.sign(v[:, 0]) == (1 if b[-1] == 'L' else -1))
            else: w[:, i] *= 1-.96*side*(v[:, 1] < 1.40)
    if name == 'trousers':
        for i, b in enumerate(bones):
            if b != 'hips': w[:, i] *= np.clip(.5+v[:, 0]*(1 if b[-1] == 'L' else -1)/.02, 0, 1)
            else: w[:, i] *= np.clip((v[:, 1]-.82)/.1, 0, 1)*3
    if name in ('hands', 'shoes', 'soles'):
        for i, b in enumerate(bones): w[:, i] *= np.sign(v[:, 0]) == (1 if b[-1] == 'L' else -1)
        if name == 'shoes': w[:, 2:] *= np.clip((v[:, 1]-.1)/.05, 0, 1)[:, None]
    w /= w.sum(1)[:, None]; o = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, o, 1); ww = np.pad(ww, ((0, 0), (0, 4-ww.shape[1]))); oo = np.pad(np.array([B.index(b) for b in bones])[o], ((0, 0), (0, 4-o.shape[1]))); ww /= ww.sum(1)[:, None]
    P.append(v); N.append(n); C.append(np.stack([np.full(len(v), gi), ao], 1)); SI.append(oo); SW.append(ww); I.append(t+base); base += len(v); print(name, len(v), len(t))
P, N, C, SI, SW, I = map(np.concatenate, (P, N, C, SI, SW, I)); import base64
b64 = lambda a: base64.b64encode(a.tobytes()).decode()
out = dict(count=len(P), scale=2/32767, groups=[g[0] for g in G], bones=[dict(name=b, parent=B.index(PARENT[b]) if PARENT[b] else -1, at=[round(float(x), 4) for x in J[b]]) for b in B], position=b64((P*32767/2).round().astype('<i2')), normal=b64((N*127).round().astype('i1')), group=b64(C[:, 0].astype('u1')), shade=b64((C[:, 1]*255).round().astype('u1')), skinIndex=b64(SI.astype('u1')), skinWeight=b64((SW*255).round().astype('u1')), index=b64(I.astype('<u2')))
(ROOT/'data/student.json').write_text(json.dumps(out)); print(len(P), 'vertices', len(I), 'triangles', round((ROOT/'data/student.json').stat().st_size/1e3), 'KB')
