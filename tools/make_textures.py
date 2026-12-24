"""Generate tileable PBR source maps (diff, rough, nor_gl, disp) at true physical scale.

Steel uses this set. For the other materials it is the offline fallback:
tools/fetch_polyhaven.py overwrites them with Poly Haven scans in textures/src/<material>/.
Heights are modelled in metres, so the normal maps have physically correct slopes.
Run: python3 tools/make_textures.py [resolution]     (numpy, scipy, opencv)
"""
import json, pathlib, sys
import numpy as np, cv2
from scipy.spatial import cKDTree

ROOT = pathlib.Path(__file__).resolve().parent.parent
N = int(sys.argv[1]) if len(sys.argv) > 1 else 2048
MATS = json.loads((ROOT/'textures/materials.json').read_text())
Y, X = np.mgrid[0:N, 0:N].astype(np.float32)/N          # 0..1 across the tile, Y down

def noise(seed, lo, hi, aspect=1.0, slope=1.0):
    """Periodic noise with lo..hi cycles per tile, zero mean and unit deviation."""
    r = np.random.default_rng(seed)
    f = np.fft.rfft2(r.standard_normal((N, N), dtype=np.float32))
    ky, kx = np.fft.fftfreq(N)[:, None]*N, np.fft.rfftfreq(N)[None]*N
    k = np.hypot(kx*aspect, ky/aspect); k[0, 0] = 1
    a = np.fft.irfft2(f*np.where((k >= lo) & (k <= hi), k**-slope, 0), s=(N, N)).astype(np.float32)
    return a/(a.std()+1e-9)

def smooth(a, b, x): t = np.clip((x-a)/(b-a), 0, 1); return t*t*(3-2*t)

def bond(cols, rows, w, h, joint, edge, seed, shift=0.5):
    """Laid units of w x h metres; returns face mask, unit id noise and edge distance."""
    r = np.random.default_rng(seed); row = np.floor(Y*rows).astype(int) % rows
    x = X*cols + (row % 2)*shift; col = np.floor(x).astype(int) % cols
    wob = 0.0012*noise(seed+1, 20, 200)
    dx = np.minimum(x % 1, 1-x % 1)*w; dy = np.minimum(Y*rows % 1, 1-Y*rows % 1)*h
    d = np.minimum(dx, dy) - joint/2 + wob
    return smooth(0, edge, d), r.random((rows, cols)).astype(np.float32)[row, col], r.random((rows, cols)).astype(np.float32)[row, col]

def stones(count, seed):
    r = np.random.default_rng(seed); p = r.random((count, 2)); q = np.concatenate([p+[i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    d, i = cKDTree(q).query(np.stack([X.ravel(), Y.ravel()], 1), k=2, workers=-1)
    return ((d[:, 1]-d[:, 0]).reshape(N, N)*count**.5).astype(np.float32), r.random(count).astype(np.float32)[(i[:, 0] % count)].reshape(N, N)

def rgb(base, *layers):
    out = np.ones((N, N, 3), np.float32)*np.array(base, np.float32)
    for v in layers: out *= (1+v)[..., None]
    return out

def brick(s):                                             # German NF: 240 x 71 mm, 10 mm joints
    m, t, u = bond(8, 24, .25, 1/12, .010, .004, 1); g = noise(2, 60, 900, slope=.6); big = noise(3, 1, 8)
    h = m*(.006+.0012*u) + .0004*g*(.4+m) + .0003*big
    c = rgb((.50, .26, .18), (t-.5)*.55*m, .06*g, .05*big); c += ((u-.5)*.10*m)[..., None]*np.array([1, .3, -.2]); mortar = rgb((.52, .49, .45), .06*g)
    return c*m[..., None]+mortar*(1-m[..., None]), .80+.12*(1-m)+.05*g-.08*(u > .85)*m, h
def concrete(s):
    a, b, g = noise(4, 3, 14), noise(5, 10, 120), noise(6, 200, 1000, slope=.3); r = np.random.default_rng(7); pores = np.zeros((N, N), np.float32)
    for x, y, q in zip(r.integers(8, N-8, 900), r.integers(8, N-8, 900), r.random(900)): cv2.circle(pores, (int(x), int(y)), int(1+q**3*5*N/2048), 1, -1, cv2.LINE_AA)
    return rgb((.55, .54, .51), .025*a, .03*b, .02*g, -.25*pores), .82+.04*a+.03*b, .0004*a+.00015*b+.00004*g-.0015*pores
def paving(s):                                            # 600 x 300 mm slabs, 5 mm joints
    m, t, u = bond(4, 8, .6, .3, .005, .003, 8); g = noise(9, 100, 1000, slope=.4); b = noise(10, 5, 24)
    return rgb((.50, .48, .45), (t-.5)*.20*m, .05*g, .03*b, -.45*(1-m)), .74+.05*b+.04*g+.15*(1-m), m*(.004+.0008*u)+.00012*g
def asphalt(s):
    e, t = stones(26000, 11); b = noise(12, 6, 30); m = smooth(.03, .35, e)
    return rgb((.17, .17, .17), (t-.45)*.9*m, .04*b, -.35*(1-m)), .88-.10*m*t+.03*b, .0022*m*(.5+t)+.0004*b
def gravel(s):                                            # 30-60 mm stone
    e, t = stones(1300, 13); g = noise(14, 60, 700, slope=.7); m = smooth(0, .75, e)
    return rgb((.42, .39, .36), (t-.5)*.7, .08*g, -.75*(1-smooth(0, .3, e))), .86+.05*g, .022*m*(.55+.6*t)+.0006*g
def grass(s):
    a, b, c = noise(15, 60, 420, 2.2, .5), noise(16, 60, 420, .5, .5), noise(17, 8, 40); h = np.maximum(a, b)
    return rgb((.20, .29, .09), .24*np.clip(h-.6, -1.6, 1.6), .05*c), .90-.05*h.clip(-1, 1), .006*h.clip(-2, 2)
def wood(s):                                              # 120 mm boards along x, 4 mm gaps
    r = np.random.default_rng(18); i = np.floor(Y*10).astype(int) % 10; t = r.random(10).astype(np.float32)[i]; d = np.minimum(Y*10 % 1, 1-Y*10 % 1)*.12
    m = smooth(.002, .005, d); g = noise(19, 6, 500, 10, .8)
    return rgb((.42, .27, .15), .16*g, (t-.5)*.35, -.8*(1-m)), .62+.06*g+.2*(1-m), m*.005+.00018*g
def fabric(s):                                            # plain weave, 1.5 mm yarns
    k = 200; a, b = np.abs(np.sin(np.pi*X*k)), np.abs(np.sin(np.pi*Y*k)); over = (np.floor(X*k)+np.floor(Y*k)) % 2
    h = np.where(over > 0, a*(.6+.4*b), b*(.6+.4*a)); y = noise(20, 3, 160, 3)+noise(21, 3, 160, 1/3)
    return rgb((.72, .68, .60), .22*(h-.7), .035*y), .93+.03*y, .0004*h
def steel(s):                                             # powder-coated / brushed sheet
    a, b = noise(22, 20, 900, .06, .2), noise(23, 4, 20)
    return rgb((.62, .63, .64), .015*a, .006*b), .34+.035*a+.012*b, .000012*a+.00005*b

def save(name, size, diff, rough, h):
    d = ROOT/'textures/src'/name; d.mkdir(parents=True, exist_ok=True); px = size/N
    gx = (np.roll(h, -1, 1)-np.roll(h, 1, 1))/(2*px); gy = (np.roll(h, 1, 0)-np.roll(h, -1, 0))/(2*px)   # +Y up (OpenGL)
    n = np.stack([-gx, -gy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    srgb = lambda x: np.where(x <= .0031308, 12.92*x, 1.055*np.clip(x, 1e-9, None)**(1/2.4)-.055)
    lo, hi = float(h.min()), float(h.max()); put = lambda f, a: cv2.imwrite(str(d/f), a, [cv2.IMWRITE_JPEG_QUALITY, 93])
    put('diff.jpg', (srgb(np.clip(diff, 0, 1))[..., ::-1]*255+.5).astype(np.uint8)); put('rough.jpg', (np.clip(rough, .04, 1)*255+.5).astype(np.uint8))
    put('nor_gl.jpg', ((n[..., ::-1]*.5+.5)*255+.5).astype(np.uint8)); cv2.imwrite(str(d/'disp.png'), ((h-lo)/(hi-lo)*65535).astype(np.uint16))
    (d/'info.json').write_text(json.dumps(dict(source='procedural (tools/make_textures.py)', size=size, height=round(hi-lo, 5), resolution=N)))
    print(f'{name:9s} {size} m  relief {1000*(hi-lo):.1f} mm')

for name, m in MATS.items(): save(name, m['size'], *globals()[name](m['size']))
