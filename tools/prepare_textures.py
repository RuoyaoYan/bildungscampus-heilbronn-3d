"""Turn textures/src into the sets used by the model.

textures/2k: for Cycles (diff, rough, nor_gl, disp).   textures/web: 1K WebP for the viewer and the GLB.
Base colours are divided by their average, so the palette in src/campus.js still sets each
building's colour and the texture adds only its variation.
"""
import json, pathlib, numpy as np, cv2

ROOT = pathlib.Path(__file__).resolve().parent.parent; T = ROOT/'textures'; BASE = 0.72
lin = lambda x: np.where(x <= .04045, x/12.92, ((x+.055)/1.055)**2.4)
srgb = lambda x: np.where(x <= .0031308, 12.92*x, 1.055*np.clip(x, 1e-9, None)**(1/2.4)-.055)
out = {}
for name, m in json.loads((T/'materials.json').read_text()).items():
    s = T/'src'/name; info = json.loads((s/'info.json').read_text()); hi, web = T/'full'/name, T/'web'
    hi.mkdir(parents=True, exist_ok=True); web.mkdir(exist_ok=True)
    c = lin(cv2.imread(str(s/'diff.jpg')).astype(np.float32)/255); c = np.clip(c/c.reshape(-1, 3).mean(0)*BASE, 0, 1)
    c = (srgb(c)*255+.5).astype(np.uint8); r = cv2.imread(str(s/'rough.jpg'), 0); n = cv2.imread(str(s/'nor_gl.jpg'))
    d = cv2.imread(str(s/'disp.png'), cv2.IMREAD_UNCHANGED); d = d[..., 0] if d.ndim == 3 else d
    q = [cv2.IMWRITE_JPEG_QUALITY, 92]
    cv2.imwrite(str(hi/'diff.jpg'), c, q); cv2.imwrite(str(hi/'rough.jpg'), r, q); cv2.imwrite(str(hi/'nor_gl.jpg'), n, q); cv2.imwrite(str(hi/'disp.png'), d)
    small = lambda a: cv2.resize(a, (1024, 1024), interpolation=cv2.INTER_AREA); w = lambda f, a, k: cv2.imwrite(str(web/f'{name}_{f}.webp'), a, [cv2.IMWRITE_WEBP_QUALITY, k])
    orm = np.stack([np.full_like(r, 255*m['metal']), r, np.full_like(r, 255)], -1)      # BGR = metal, rough, AO
    w('diff', small(c), 78); w('orm', small(orm), 70); w('nor', small(n), 82)
    out[name] = dict(size=info['size'], height=info['height'], metal=m['metal'], source=info['source'])
(T/'manifest.json').write_text(json.dumps(dict(base=BASE, materials=out), indent=1))
print('web set', round(sum(f.stat().st_size for f in (T/'web').iterdir())/1e6, 1), 'MB')
