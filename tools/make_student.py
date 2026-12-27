"""People of the viewer: clothed figures of about 1.77 m modelled with smooth distance fields. FIGURES says who wears what.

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
    d = cap(p, (0, 1.36, -.02), (0, 1.02, -.004), .165, .150, (1, 1, 1.42)); d = su(d, cap(p, (-.125, 1.415, -.024), (.125, 1.415, -.024), .072, .072), .06); d = su(d, cap(p, (0, .985, 0), (0, .9, 0), .172, .184, (1, 1, 1.3)), .07); d = np.maximum(d, .845-p[..., 1])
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
# --- second skeleton with narrower shoulders, and the clothes and hair of the other figures. All invented, no real person
RIGS = {'m': J, 'f': {**J}}
for s, k in (('L', 1), ('R', -1)): RIGS['f'] |= {f'arm{s}': (.152*k, 1.41, -.02), f'fore{s}': (.196*k, 1.155, -.03), f'hand{s}': (.216*k, .925, .015)}
def tips(j): t = dict(TIP); [t.update({f'arm{s}': j[f'fore{s}'], f'fore{s}': j[f'hand{s}'], f'hand{s}': (j[f'hand{s}'][0]*1.05, .81, .03)}) for s in 'LR']; return t
TIPS = {r: tips(j) for r, j in RIGS.items()}
def sleeves(p, d, r0, r1, r2, k=.03, amp=.005):      # sewn on at the shoulder only: below the elbow the cloth must not grow together with the hem
    k = .002+k*np.clip((p[..., 1]-1.17)/.1, 0, 1)
    for s in 'LR': a = su(cap(p, J['arm'+s], J['fore'+s], r0, r1), cap(p, J['fore'+s], J['hand'+s], r1, r2), .03)+folds(p, J['fore'+s], amp, .075, 150); d = su(d, a, k)
    return d
def bust(p, d, r=0): return su(d, np.minimum(ell(p, (.058, 1.292, .062), (.062+r, .066+r, .058+r)), ell(p, (-.058, 1.292, .062), (.062+r, .066+r, .058+r))), .045)
def trunk(p, r, waist, hip, end, sq=1.38):      # female trunk: shoulders, waist, hips
    d = cap(p, (0, 1.35, -.018), (0, 1.10, -.004), .138+r, waist+r, (1, 1, sq)); d = su(d, cap(p, (-.096, 1.408, -.022), (.096, 1.408, -.022), .054+r, .058+r), .06); d = su(d, cap(p, (0, 1.06, 0), (0, .92, 0), waist+r, hip+r, (1, 1, 1.25)), .06); return np.maximum(bust(p, d, r), end-p[..., 1])
def hoodie(p):
    d = sleeves(p, trunk(p, .010, .134, .160, .862), .057, .051, .042)
    hood = su(cap(p, (-.076, 1.478, -.078), (.076, 1.478, -.078), .05, .05), cap(p, (0, 1.44, -.122), (0, 1.36, -.124), .056, .034), .05); d = su(d, hood, .02); q = V(.02, 1, 0); rim = np.minimum(cap(p, (.074, 1.485, -.04), (.020, 1.432, .078), .026, .017), cap(p, (-.074, 1.485, -.04), (-.020, 1.432, .078), .026, .017)); d = su(d, rim, .015)
    pocket = np.maximum(np.abs(p[..., 1]-1.0)-.075, np.abs(p[..., 0])-.105+np.clip(p[..., 1]-.99, 0, 1)*.6); d = d-.007*np.clip(-pocket/.004, 0, 1)*(p[..., 2] > 0)
    for y in (.905, ): d = d+.0045*np.exp(-((p[..., 1]-y)/.005)**2)
    for s in 'LR': c = V(*J['hand'+s])+V(0, .045, -.008); d = d+.004*np.exp(-((p[..., 1]-c[1])/.005)**2)*(np.abs(p[..., 0]) > .17)
    return d+wob(p, .0026)+folds(p, (0, .97, 0), .004, .13, 105)
def cords(p): return np.minimum(cap(p, (.026, 1.43, .098), (.031, 1.30, .134), .0042, .0042), cap(p, (-.026, 1.43, .098), (-.029, 1.32, .134), .0042, .0042))
def polo(p):
    d = trunk(p, 0, .115, .128, .90); r = np.hypot(p[..., 0], (p[..., 2]+.012)*1.05); y = p[..., 1]; fall = .066+(1.505-y)*.55; col = np.abs(r-fall)-.0055; col = np.maximum(col, np.maximum(y-1.508, 1.452-.022*np.clip(p[..., 2]/.08, 0, 1)-y)); notch = np.abs(p[..., 0])-.006-np.clip(1.50-y, 0, 1)*.35; col = np.where(p[..., 2] > .02, np.maximum(col, -notch), col); d = np.minimum(d, col); plac = np.maximum(np.abs(p[..., 0])-.013, np.maximum(1.33-y, y-1.45)); return d-.003*np.clip(-plac/.003, 0, 1)*(p[..., 2] > 0)+folds(p, (0, 1.0, 0), .003, .1, 110)
def cardigan(p):
    d = sleeves(p, trunk(p, .015, .120, .13, 1.045), .058, .050, .039); y = p[..., 1]; op = np.abs(p[..., 0])-.028-np.clip(y-1.20, 0, 1)*.16; op = np.where(p[..., 2] > 0, op, 1.); rib = np.abs(op-.012)-.010; d = np.maximum(d, -np.minimum(op, 1)); d = np.maximum(d, y-1.478+.03*np.clip(p[..., 2]/.06, 0, 1)); d = d+.004*np.exp(-((op-.024)/.0035)**2)+.004*np.exp(-((y-1.085)/.004)**2)
    for s in 'LR': d = d+.0035*np.exp(-((y-.985)/.004)**2)*(np.abs(p[..., 0]) > .17)
    return d+.0011*np.sin(p[..., 0]*420)*(np.abs(p[..., 0]) < .15)+wob(p, .002)
def jeans(p):
    d = cap(p, (-.045, .925, -.008), (.045, .925, -.008), .103, .103, (1, 1, 1.0)); d = su(d, cap(p, (0, .97, 0), (0, 1.02, 0), .132, .120, (1, 1, 1.22)), .04)
    for s in 'LR': a = su(cap(p, J['leg'+s], J['shin'+s], .080, .062), cap(p, J['shin'+s], V(*J['foot'+s])+V(0, .02, .004), .061, .058), .03)+folds(p, J['shin'+s], .004, .09, 120)+folds(p, V(*J['foot'+s])+V(0, .05, 0), .005, .06, 170); d = su(d, a, .02)
    d = np.maximum(d, np.maximum(.075-p[..., 1], p[..., 1]-1.035)); return d+wob(p, .0014)+.003*np.exp(-((p[..., 1]-.995)/.0035)**2)
def sweater(p):
    d = cap(p, (0, 1.36, -.02), (0, 1.02, -.004), .160, .148, (1, 1, 1.42)); d = su(d, cap(p, (-.125, 1.412, -.024), (.125, 1.412, -.024), .068, .068), .06); d = su(d, cap(p, (0, .985, 0), (0, .9, 0), .170, .184, (1, 1, 1.3)), .07); d = np.maximum(d, .868-p[..., 1]); d = sleeves(p, d, .064, .053, .042, .035)
    ring = np.hypot(np.hypot(p[..., 0], p[..., 2]+.014)-.069, p[..., 1]-1.474+.35*p[..., 2])-.0115; d = su(d, ring, .004); return d+wob(p, .0026)+folds(p, (0, 1.03, 0), .004, .17, 95)+.004*np.exp(-((p[..., 1]-.915)/.005)**2)
def bare(p):      # arms under short sleeves
    d = np.full(p.shape[:-1], 9.)
    for s in 'LR': a, b, c = V(*J['arm'+s]), V(*J['fore'+s]), V(*J['hand'+s]); d = np.minimum(d, su(su(cap(p, a+(b-a)*.35, b, .044, .037), cap(p, b, c+V(0, -.020, .002), .038, .0285), .02), cap(p, b+(c-b)*.12, b+(c-b)*.42, .038, .034, (1.08, 1, 1)), .02))
    return d
def tee(p):
    d = cap(p, (0, 1.36, -.02), (0, 1.02, -.004), .157, .148, (1, 1, 1.42)); d = su(d, cap(p, (-.125, 1.412, -.024), (.125, 1.412, -.024), .064, .064), .06); d = su(d, cap(p, (0, .985, 0), (0, .9, 0), .172, .188, (1, 1, 1.24)), .07); d = np.maximum(d, .862-p[..., 1]); k = .002+.033*np.clip((p[..., 1]-1.19)/.1, 0, 1); inner = bare(p)-.009
    for s in 'LR': a, b = V(*J['arm'+s]), V(*J['fore'+s]); l = np.linalg.norm(b-a); t = (p-a)@((b-a)/l); q = cap(p, a, b, .063, .062)+folds(p, a+(b-a)*.6, .003, .08, 120)+.0028*np.exp(-((t-.158)/.004)**2); q = np.maximum(q, t-.178); q = np.maximum(q, -np.maximum(inner, .150-t)); d = su(d, q, k)
    ring = np.hypot(np.hypot(p[..., 0], p[..., 2]+.014)-.068, p[..., 1]-1.474+.35*p[..., 2])-.0085; d = su(d, ring, .004); return d+wob(p, .0022)+folds(p, (0, 1.03, 0), .004, .17, 95)+.0025*np.exp(-((p[..., 1]-.882)/.004)**2)
def skin_f(p):
    d = ell(p, (0, 1.668, .002), (.073, .102, .091)); d = su(d, ell(p, (0, 1.597, .036), (.043, .050, .050)), .05); d = su(d, cap(p, (0, 1.40, -.012), (0, 1.58, -.012), .050, .045), .03); d = su(d, cap(p, (0, 1.662, .092), (0, 1.636, .1045), .0065, .0105), .013); d = su(d, cap(p, (-.028, 1.688, .080), (.028, 1.688, .080), .009, .009), .018)
    for k in (1, -1): d = su(d, ell(p, (.074*k, 1.65, -.006), (.010, .028, .017)), .012); d = -su(-d, ell(p, (.031*k, 1.667, .097), (.018, .010, .010)), .010); d = su(d, ell(p, (.031*k, 1.6665, .0815), (.0145, .0135, .0135)), .003); d = su(d, ell(p, (.040*k, 1.632, .066), (.023, .021, .019)), .03)
    return np.maximum(d, 1.40-p[..., 1])
# painted parts of a face: thin patches that follow the skin, drawn in the plane x, y
flat = lambda p: p*V(1, 1, 0); oval = lambda p, x, y, a, b: (np.hypot((np.abs(p[..., 0])-x)/a, (p[..., 1]-y)/b)-1)*b
def patch(p, skin, d, t): return np.maximum(np.maximum(skin(p)-t, d), .02-p[..., 2])
def stroke(p, a, b, r0, r1): q = flat(p); q[..., 0] = np.abs(q[..., 0]); return cap(q, (*a, 0), (*b, 0), r0, r1)
def face(skin, brow, lash): return (lambda p: patch(p, skin, np.minimum(oval(p, .0315, 1.6662, .0066, .0074), np.minimum(np.minimum(stroke(p, (.019, 1.6860), (.034, 1.6893), brow, brow), stroke(p, (.034, 1.6893), (.048, 1.6855), brow, brow*.5)), np.minimum(stroke(p, (.0185, 1.6695), (.031, 1.6748), lash, lash), stroke(p, (.031, 1.6748), (.0465, 1.6705), lash, lash)))), .0022), lambda p: patch(p, skin, oval(p, .032, 1.6663, .0142, .0078), .0012))
eyes_f, whites_f = face(skin_f, .0019, .0015); eyes_m, whites_m = face(skin, .0032, .0011)
mouth = lambda p, w, h: np.minimum(np.maximum(np.hypot(p[..., 0]/w, (p[..., 1]-1.6085)/h)-1, 1.6085-p[..., 1])*h, (np.hypot(p[..., 0]/(w*.86), (p[..., 1]-1.6085)/(h*1.25))-1)*h)
def lips(p): return patch(p, skin_f, mouth(p, .0185, .0052), .0024)
def lips_m(p): return patch(p, skin, mouth(p, .0205, .0045), .0020)
strands = lambda p, a: a*np.cos(np.arctan2(p[..., 0], p[..., 2]+.01)*38+np.sin(p[..., 1]*26)*1.6)
def bob(p):      # short black hair: to the chin, a little shorter in the neck, fringe
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; a = np.arctan2(x, z+.01); d = ell(p, (0, 1.678, -.006), (.093, .112, .112)); f = np.clip(1.67-y, 0, .12); col = (np.hypot(x/(.093+.16*f), (z+.010)/(.107+.10*f))-1)*.095; ends = 1.556-.12*np.clip(z, 0, .1)+.12*np.clip(-z-.02, 0, .1)+.006*np.sin(a*11)+.004*np.sin(a*27+1); d = su(d, np.maximum(col, np.maximum(y-1.68, ends-y)), .02)
    face = np.maximum(np.maximum(.030-z, np.abs(x)-.064), y-1.700-.05*np.abs(x)-.0025*np.sin(x*240)); nape = np.maximum(np.maximum(cap(p, (0, 1.40, -.012), (0, 1.60, -.012), .052, .052), y-1.60), 0*y-1); return np.maximum(np.maximum(d, -face), -nape)+.0030*np.cos(a*26+np.sin(y*30)*1.3)*np.clip((1.775-y)/.05, 0, 1)
def long_hair(p):      # fair hair, parted in the middle, over the shoulders to the shoulder blades
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; d = ell(p, (0, 1.678, -.008), (.091, .112, .110)); back = cap(p, (0, 1.66, -.040), (0, 1.36, -.112), .092, .078, (1, 1, 1.0)); back = np.maximum(back, 1.315+.35*np.abs(x)-y); d = su(d, back, .03)
    for k in (1, -1): d = su(d, su(cap(p, (.074*k, 1.67, .018), (.084*k, 1.54, .022), .024, .026), cap(p, (.084*k, 1.54, .022), (.092*k, 1.37, .092), .026, .013), .02), .015)
    face = np.maximum(.028-z, np.maximum(np.abs(x)-.060, y-1.742+1.1*np.abs(x))); d = np.maximum(d, -np.where(y > 1.52, face, 1.)); part = np.exp(-(x/.004)**2)*(y > 1.7); return d+strands(p, .0022)+.004*part
def crop(p):      # short black hair of a man, a little fuller on top
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; d = ell(p, (0, 1.684, -.004), (.085, .108, .106)); line = np.interp(z, [-.10, -.06, -.02, .012, .03, .06, .1], [1.605, 1.615, 1.665, 1.655, 1.70, 1.722, 1.722]); d = np.maximum(d, line-y); top = ell(p, (.006, 1.735, .018), (.075, .058, .088)); d = su(d, top, .02); d = np.maximum(d, line-y); return d+.0026*np.sin(x*150+np.sin(z*60)*2)*np.clip((y-1.70)/.03, 0, 1)+wob(p, .003)
def glasses(p):
    d = np.full(p.shape[:-1], 9.)
    for k in (1, -1): c = V(.034*k, 1.6635, .1075); q = p-c; d = np.minimum(d, np.hypot(np.hypot(q[..., 0], q[..., 1])-.0245, q[..., 2]+np.abs(q[..., 0])*.10)-.0021); d = np.minimum(d, cap(p, (.0575*k, 1.668, .104), (.082*k, 1.672, .075), .0019, .0019)); d = np.minimum(d, cap(p, (.082*k, 1.672, .075), (.086*k, 1.664, -.012), .0019, .0019))
    return np.minimum(d, cap(p, (-.011, 1.670, .1095), (.011, 1.670, .1095), .0019, .0019))
def pack_f(p):
    d = box(p, (0, 1.205, -.200), (.128, .195, .072), .055); d = su(d, box(p, (0, 1.13, -.274), (.100, .100, .028), .024), .012); d = d+.0035*np.exp(-((box(p, (0, 1.205, -.22), (.145, .18, .2), .05))/.004)**2)+wob(p, .002)
    for pts in STRAPS:
        for a, b in zip(pts, pts[1:]): d = np.minimum(d, cap(p, a, b, .0155, .0155, (.8, 1, 1)))
    return su(d, cap(p, (-.03, 1.415, -.19), (.03, 1.415, -.19), .009, .009), .01)
def straps():      # laid on the cloth: points pushed along the normal until they touch it
    out = []
    for k in (1, -1):
        c = np.array([(.07*k, 1.40, -.14), (.080*k, 1.49, -.06), (.088*k, 1.46, .05), (.098*k, 1.33, .12), (.118*k, 1.17, .09), (.13*k, 1.07, -.06)]); t = np.linspace(0, 5, 22); q = np.stack([np.interp(t, range(6), c[:, i]) for i in range(3)], 1)
        for _ in range(8): g = np.stack([(hoodie(q+V(*(.004*(np.arange(3) == i))))-hoodie(q-V(*(.004*(np.arange(3) == i)))))/.008 for i in range(3)], 1); q = q-g*((hoodie(q)-.006)*.7)[:, None]
        out.append(q)
    return out
# name, field, box, cell size, target triangles, bones
arms = [f'{a}{s}' for a in ('arm', 'fore') for s in 'LR']; G = {n: (f, b, h, t, w) for n, f, b, h, t, w in [
 ('jacket', jacket, ((-.38, .82, -.24), (.38, 1.56, .2)), .0075, 5200, ['hips', 'spine', 'chest', 'neck', *arms]), ('trousers', trousers, ((-.24, .08, -.18), (.24, 1.0, .18)), .0075, 3200, ['hips', 'legL', 'legR', 'shinL', 'shinR']),
 ('shoes', shoes, ((-.2, -.01, -.14), (.2, .19, .2)), .005, 1400, ['footL', 'footR', 'shinL', 'shinR']), ('soles', lambda p: shoes(p, True), ((-.2, -.01, -.14), (.2, .06, .22)), .005, 700, ['footL', 'footR']),
 ('hands', hands, ((-.36, .72, -.06), (.36, .95, .12)), .0042, 1700, ['handL', 'handR']), ('skin', skin, ((-.12, 1.43, -.14), (.12, 1.79, .15)), .0036, 3800, ['neck', 'head']),
 ('eyes', eyes, ((-.06, 1.65, .07), (.06, 1.70, .115)), .002, 420, ['head']), ('hat', hat, ((-.13, 1.64, -.15), (.13, 1.83, .14)), .0036, 1900, ['head']), ('hair', hair, ((-.12, 1.56, -.14), (.12, 1.74, .06)), .0045, 500, ['head']), ('pack', pack, ((-.2, .95, -.34), (.2, 1.53, .16)), .006, 2600, ['chest', 'spine']),
 ('hoodie', hoodie, ((-.34, .84, -.24), (.34, 1.56, .2)), .0070, 5200, ['hips', 'spine', 'chest', 'neck', *arms]), ('cords', cords, ((-.05, 1.28, .07), (.05, 1.45, .15)), .0025, 160, ['chest']), ('jeans', jeans, ((-.24, .06, -.18), (.24, 1.06, .18)), .0072, 3400, ['hips', 'spine', 'legL', 'legR', 'shinL', 'shinR']),
 ('hands_f', hands, ((-.33, .73, -.06), (.33, .96, .12)), .0042, 1500, ['handL', 'handR']), ('skin_f', skin_f, ((-.12, 1.39, -.14), (.12, 1.79, .15)), .0036, 3600, ['neck', 'head']), ('eyes_f', eyes_f, ((-.06, 1.65, .04), (.06, 1.70, .115)), .0014, 700, ['head']), ('whites_f', whites_f, ((-.06, 1.65, .04), (.06, 1.70, .115)), .0018, 220, ['head']), ('lips', lips, ((-.03, 1.595, .05), (.03, 1.62, .115)), .0014, 200, ['head']),
 ('eyes_m', eyes_m, ((-.06, 1.65, .04), (.06, 1.70, .12)), .0014, 700, ['head']), ('whites_m', whites_m, ((-.06, 1.65, .04), (.06, 1.70, .12)), .0018, 220, ['head']), ('lips_m', lips_m, ((-.03, 1.595, .05), (.03, 1.62, .12)), .0014, 200, ['head']),
 ('bob', bob, ((-.14, 1.52, -.15), (.14, 1.81, .14)), .0036, 3400, ['head']), ('pack_f', pack_f, ((-.2, .95, -.33), (.2, 1.54, .19)), .006, 2600, ['chest', 'spine']),
 ('polo', polo, ((-.22, .88, -.18), (.22, 1.53, .18)), .0055, 2600, ['hips', 'spine', 'chest', 'neck']), ('cardigan', cardigan, ((-.34, .87, -.2), (.34, 1.53, .19)), .0062, 5200, ['spine', 'chest', 'neck', *arms]), ('long_hair', long_hair, ((-.15, 1.29, -.23), (.15, 1.81, .14)), .0042, 3400, ['head', 'neck', 'chest']),
 ('sweater', sweater, ((-.38, .84, -.2), (.38, 1.53, .18)), .0075, 4600, ['hips', 'spine', 'chest', 'neck', *arms]), ('tee', tee, ((-.36, .84, -.2), (.36, 1.53, .18)), .0060, 4600, ['hips', 'spine', 'chest', 'neck', *arms]), ('bare', bare, ((-.36, .86, -.12), (.36, 1.42, .09)), .0055, 1500, ['armL', 'armR', 'foreL', 'foreR', 'handL', 'handR']), ('crop', crop, ((-.12, 1.58, -.14), (.12, 1.83, .14)), .0036, 2200, ['head']), ('glasses', glasses, ((-.1, 1.63, -.03), (.1, 1.70, .125)), .0016, 1500, ['head'])]}
FIGURES = dict(student=('m', ['jacket', 'trousers', 'shoes', 'soles', 'hands', 'skin', 'eyes', 'hat', 'hair', 'pack']), hoodie=('f', ['hoodie', 'cords', 'jeans', 'shoes', 'soles', 'hands_f', 'skin_f', 'eyes_f', 'whites_f', 'lips', 'bob', 'pack_f']),
 cardigan=('f', ['cardigan', 'polo', 'jeans', 'shoes', 'soles', 'hands_f', 'skin_f', 'eyes_f', 'whites_f', 'lips', 'long_hair']), glasses=('m', ['sweater', 'trousers', 'shoes', 'soles', 'hands', 'skin', 'eyes_m', 'whites_m', 'lips_m', 'crop', 'glasses']),
 tee=('m', ['tee', 'bare', 'trousers', 'shoes', 'soles', 'hands', 'skin', 'eyes_m', 'whites_m', 'lips_m', 'crop']))
P, N, C, SI, SW, I = [], [], [], [], [], []; base = 0; order, spans = [], []
J = RIGS['f']; STRAPS = straps()
for name, rig in [(n, r) for r, names in FIGURES.values() for n in names]:
    if name in order: continue
    order.append(name); gi = len(order)-1; J, TIP = RIGS[rig], TIPS[rig]; f, (lo, hi), h, tris, bones = G[name]; fields = [G[n][0] for n in next(v[1] for v in FIGURES.values() if name in v[1])]; upper = name in ('jacket', 'hoodie', 'cardigan', 'sweater', 'tee')
    ax = [np.arange(a, b, h) for a, b in zip(lo, hi)]; g = np.stack(np.meshgrid(*ax, indexing='ij'), -1); d = f(g); v, t, _, _ = marching_cubes(d, 0, spacing=(h,)*3); v = v+V(*lo)
    v, t = fs.simplify(v.astype(np.float32), t.astype(np.int64), target_count=min(tris, len(t)-10)); v = v.astype(float); e = .002; n = np.stack([f(v+V(*(e*(np.arange(3) == k))))-f(v-V(*(e*(np.arange(3) == k)))) for k in range(3)], -1); n /= np.linalg.norm(n, axis=1)[:, None]+1e-9
    a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]; wrong = (np.cross(b-a, c-a)*(n[t].mean(1))).sum(1) < 0; t[wrong] = t[wrong][:, ::-1]
    occ = np.zeros(len(v))      # soft shadow in folds and under straps: how close is other cloth along the normal
    for k, s in enumerate((.012, .03, .07, .14)): q = v+n*s; m = np.min([ff(q) for ff in fields], 0); occ += np.clip((s-m)/s, 0, 1)*(.42, .3, .2, .16)[k]
    ao = np.clip(1-occ*(.35 if name in ('shoes', 'soles', 'eyes', 'eyes_f', 'whites_f', 'lips', 'eyes_m', 'whites_m', 'lips_m', 'glasses', 'cords') else .2 if name in ('hands', 'bare') else .5 if name == 'skin_f' else .85), .25, 1)
    w = np.stack([np.exp(-(seg(v, J[b], TIP[b])[0]/.062)**2) for b in bones], 1)+1e-9
    if upper:
        torso = cap(v, (0, 1.36, -.02), (0, .95, -.004), .165, .160, (1, 1, 1.42)) if rig == 'm' else trunk(v, *((.010, .134, .160) if name == 'hoodie' else (.015, .120, .13)), .8); limb = np.min([cap(v, J['arm'+q], J['fore'+q], .068, .055) for q in 'LR']+[cap(v, J['fore'+q], J['hand'+q], .054, .042) for q in 'LR'], 0); side = np.clip((torso-limb-.004)/.03+.15 if rig == 'm' else (torso-limb)/np.interp(v[:, 1], [1.1, 1.3], [.012, .03])+np.interp(v[:, 1], [1.1, 1.3], [-.1, .15]), 0, 1)*np.clip((np.abs(v[:, 0])-(.13 if rig == 'm' else .105))/.05, 0, 1); below = np.clip((1.47-v[:, 1])/.1, 0, 1)
        for i, b in enumerate(bones):
            if b[:-1] in ('arm', 'fore'): w[:, i] *= side*(np.sign(v[:, 0]) == (1 if b[-1] == 'L' else -1))
            else: w[:, i] *= 1-.96*side*(v[:, 1] < 1.40)
    if name in ('trousers', 'jeans'):
        for i, b in enumerate(bones):
            if b == 'spine': w[:, i] *= np.clip((v[:, 1]-.98)/.05, 0, 1)
            elif b != 'hips': w[:, i] *= np.clip(.5+v[:, 0]*(1 if b[-1] == 'L' else -1)/.02, 0, 1)
            else: w[:, i] *= np.clip((v[:, 1]-.82)/.1, 0, 1)*3
    if name in ('hands', 'hands_f', 'bare', 'shoes', 'soles'):
        for i, b in enumerate(bones): w[:, i] *= np.sign(v[:, 0]) == (1 if b[-1] == 'L' else -1)
        if name == 'shoes': w[:, 2:] *= np.clip((v[:, 1]-.1)/.05, 0, 1)[:, None]
    if name == 'long_hair': y = v[:, 1]; w = np.stack([np.clip((y-1.46)/.14, 0, 1), np.clip(1-np.abs(y-1.48)/.12, 0, 1), np.clip((1.52-y)/.12, 0, 1)], 1)+1e-9
    w /= w.sum(1)[:, None]; o = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, o, 1); ww = np.pad(ww, ((0, 0), (0, 4-ww.shape[1]))); oo = np.pad(np.array([B.index(b) for b in bones])[o], ((0, 0), (0, 4-o.shape[1]))); ww /= ww.sum(1)[:, None]
    P.append(v); N.append(n); C.append(np.stack([np.full(len(v), gi), ao], 1)); SI.append(oo); SW.append(ww); I.append(t+base); base += len(v); spans.append([int(sum(len(q) for q in I[:-1])*3), int(len(t)*3)]); print(name, len(v), len(t))
P, N, C, SI, SW, I = map(np.concatenate, (P, N, C, SI, SW, I)); import base64
b64 = lambda a: base64.b64encode(a.tobytes()).decode()
out = dict(count=len(P), scale=2/32767, groups=order, spans=spans, figures={k: dict(rig=r, groups=[order.index(n) for n in g]) for k, (r, g) in FIGURES.items()}, rigs={r: [dict(name=b, parent=B.index(PARENT[b]) if PARENT[b] else -1, at=[round(float(x), 4) for x in j[b]]) for b in B] for r, j in RIGS.items()}, position=b64((P*32767/2).round().astype('<i2')), normal=b64((N*127).round().astype('i1')), group=b64(C[:, 0].astype('u1')), shade=b64((C[:, 1]*255).round().astype('u1')), skinIndex=b64(SI.astype('u1')), skinWeight=b64((SW*255).round().astype('u1')), index=b64(I.astype('<u2')))
(ROOT/'data/student.json').write_text(json.dumps(out)); print(len(P), 'vertices', len(I), 'triangles', round((ROOT/'data/student.json').stat().st_size/1e3), 'KB')
