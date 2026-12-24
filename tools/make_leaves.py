"""Draws textures/web/leaf_diff.webp: a leaf cluster (left) and a pine shoot cluster (right), with alpha. Run: python tools/make_leaves.py"""
import pathlib, cv2, numpy as np
r = np.random.default_rng(12); S = 1024; rgb = np.zeros((S, 2*S, 3), np.float32); a = np.zeros((S, 2*S), np.uint8)
def leaf(c, ang, l):
    t = np.linspace(0, 1, 14); w = l*.36*np.sin(np.pi*t**.8)*(1-.25*t); d = np.array([np.cos(ang), np.sin(ang)]); n = np.array([-d[1], d[0]]); m = np.array(c)+np.outer(t*l, d)
    p = np.round(np.concatenate([m+n*w[:, None], (m-n*w[:, None])[::-1]])).astype(np.int32); g = r.uniform(.62, 1.0); col = np.array([.62+r.uniform(-.1, .1), 1, .86+r.uniform(-.12, .1)])*g
    cv2.fillPoly(rgb, [p], (col*255).tolist(), cv2.LINE_AA); cv2.fillPoly(a, [p], 255, cv2.LINE_AA); cv2.line(rgb, tuple(np.round(m[0]).astype(int).tolist()), tuple(np.round(m[-2]).astype(int).tolist()), (col*300).clip(0, 255).tolist(), 2, cv2.LINE_AA)
for k in range(230):
    q = r.random()**.6*S*.4; t = r.random()*2*np.pi; c = (S/2+q*np.cos(t), S/2+q*np.sin(t)); leaf(c, t+r.normal(0, 1.1), r.uniform(62, 105)*(1-.25*q/(S*.42)))
for k in range(34):
    q = r.random()**.7*S*.3; t = r.random()*2*np.pi; c = np.array([S*1.5+q*np.cos(t), S/2+q*np.sin(t)]); an = t+r.normal(0, .7); d = np.array([np.cos(an), np.sin(an)])
    for j in range(95):
        s = r.random(); p = c+d*s*170; e = an+r.choice([-1, 1])*r.uniform(.25, 1.0); f = p+np.array([np.cos(e), np.sin(e)])*r.uniform(55, 95); g = r.uniform(.55, 1)*255; w = (int(p[0]), int(p[1])), (int(f[0]), int(f[1]))
        cv2.line(rgb, *w, (.82*g, g, .84*g), 4, cv2.LINE_AA); cv2.line(a, *w, 255, 4, cv2.LINE_AA)
a[:, S-6:S+6] = 0; a[:6] = a[-6:] = 0; a[:, :6] = a[:, -6:] = 0
m = (a > 40).astype(np.float32); s, w = cv2.GaussianBlur(rgb*m[..., None], (0, 0), 24), cv2.GaussianBlur(m, (0, 0), 24); rgb = np.where(m[..., None] > 0, rgb, s/np.maximum(w, 1e-3)[..., None])      # colour bleeds under the cut-out
im = np.dstack([np.clip(rgb, 0, 255), a]).astype(np.uint8); out = pathlib.Path(__file__).resolve().parent.parent/'textures/web/leaf_diff.webp'
cv2.imwrite(str(out), cv2.resize(im, (1024, 512), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 84]); print(out.name, out.stat().st_size//1000, 'kB')
