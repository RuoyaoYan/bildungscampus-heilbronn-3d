"""Turn textures/src into the sets used by the model.

textures/2k: for Cycles (diff, rough, nor_gl, disp).   textures/web: 1K WebP for the viewer and the GLB.
Base colours are divided by their average, so the palette in src/campus.js still sets each
building's colour and the texture adds only its variation.
"""
import json, pathlib, numpy as np, cv2

ROOT = pathlib.Path(__file__).resolve().parent.parent; T = ROOT/'textures'; BASE = 0.72
lin = lambda x: np.where(x <= .04045, x/12.92, ((x+.055)/1.055)**2.4)
srgb = lambda x: np.where(x <= .0031308, 12.92*x, 1.055*np.clip(x, 1e-9, None)**(1/2.4)-.055)
def even(c):
    """Scale to an average of 1 and take out most of the large light and dark patches, which would show as repeats."""
    s = cv2.resize(c, (128, 128), interpolation=cv2.INTER_AREA); big = cv2.GaussianBlur(np.tile(s, (3, 3, 1)), (0, 0), 12)[128:256, 128:256]
    big = cv2.resize(np.pad(big, ((1, 1), (1, 1), (0, 0)), 'wrap'), None, fx=c.shape[1]/128, fy=c.shape[0]/128, interpolation=cv2.INTER_LINEAR)
    m = (big.shape[0]-c.shape[0])//2; big = big[m:m+c.shape[0], m:m+c.shape[1]]; c = c/np.maximum(big, 1e-4)**0.85; return c/c.reshape(-1, 3).mean(0)
FINE = ['grass', 'stone', 'asphalt', 'wood', 'concrete', 'parquet', 'terrazzo', 'polished', 'fabric', 'pinebark', 'bark']; out = {}
for name, m in json.loads((T/'materials.json').read_text()).items():
    if name == 'oldpaving': continue
    s = T/'src'/name; info = json.loads((s/'info.json').read_text()); hi, web = T/'full'/name, T/'web'
    hi.mkdir(parents=True, exist_ok=True); web.mkdir(exist_ok=True)
    c = lin(cv2.imread(str(s/'diff.jpg')).astype(np.float32)/255); c = np.clip(even(c)*BASE, 0, 1)
    c = (srgb(c)*255+.5).astype(np.uint8); r = cv2.imread(str(s/'rough.jpg'), 0); r = (r*m.get('gloss', 1)+.5).astype(np.uint8); n = cv2.imread(str(s/'nor_gl.jpg'))
    d = cv2.imread(str(s/'disp.png'), cv2.IMREAD_UNCHANGED); d = d[..., 0] if d.ndim == 3 else d
    q = [cv2.IMWRITE_JPEG_QUALITY, 92]
    cv2.imwrite(str(hi/'diff.jpg'), c, q); cv2.imwrite(str(hi/'rough.jpg'), r, q); cv2.imwrite(str(hi/'nor_gl.jpg'), n, q); cv2.imwrite(str(hi/'disp.png'), d)
    k = 2048 if name in ('brick', 'paving') else 1024; small = lambda a: cv2.resize(a, (k, k), interpolation=cv2.INTER_AREA); w = lambda f, a, q: cv2.imwrite(str(web/f'{name}_{f}.webp'), a, [cv2.IMWRITE_WEBP_QUALITY, q])
    orm = np.stack([np.full_like(r, 255*m['metal']), r, np.full_like(r, 255)], -1)      # BGR = metal, rough, AO
    w('diff', small(c), 78); w('orm', small(orm), 70); w('nor', small(n), 82)
    if name in FINE:      # finer set for computers, fetched when everything else is there
        k = 2048; (T/'web2').mkdir(exist_ok=True); [cv2.imwrite(str(T/'web2'/f'{name}_{f}.webp'), small(a), [cv2.IMWRITE_WEBP_QUALITY, q]) for f, a, q in (('diff', c, 68), ('nor', n, 66))]
    out[name] = dict(size=info['size'], height=info['height'], metal=m['metal'], source=info['source'])
(T/'manifest.json').write_text(json.dumps(dict(base=BASE, fine=FINE, materials=out), indent=1))
print('web set', round(sum(f.stat().st_size for f in (T/'web').iterdir())/1e6, 1), 'MB')
