"""Long-format clinker for the campus facades and the slabs of the squares.

The buildings are faced with thin bricks about 49 cm long and 4 cm high in random bond (Auer Weber's pages; proportions
measured on their photographs). Poly Haven has no such brick, so bond and joints are drawn here at real size; the grain of
the brick faces comes from the Poly Haven scan brick_wall_09. Writes textures/src/brick; run prepare_textures.py afterwards.
"""
import json, pathlib, cv2, numpy as np
ROOT = pathlib.Path(__file__).resolve().parent.parent; S = ROOT/'textures/src'; N = 4096; SIZE = 3.016; COURSES = 58; r = np.random.default_rng(49)
px = N/SIZE; ys = np.round(np.linspace(0, N, COURSES+1)).astype(int); joint = .011*px
height, tone, warm, rough = (np.zeros((N, N), np.float32) for _ in range(4)); body = np.zeros((N, N), np.float32)
warp = cv2.GaussianBlur(np.tile(r.normal(size=(N//4, N//4)).astype(np.float32), (3, 3)), (0, 0), 14)[N//4:N//2, N//4:N//2]; warp = cv2.resize(warp/warp.std(), (N, N), interpolation=cv2.INTER_CUBIC)
X = np.arange(N, dtype=np.float32)
for c in range(COURSES):
    y0, y1 = ys[c], ys[c+1]; w = []; left = SIZE
    while left > .62: l = r.choice([.5, .5, .5, .375, .25]); w.append(l); left -= l
    w.append(left); r.shuffle(w); x = r.uniform(0, SIZE)
    yy = (np.arange(y0, y1) + .5 - (y0+y1)/2)[:, None]
    for l in w:
        a, L = x*px, l*px; d = (X - a - L/2 + N/2 + 2*N) % N - N/2; cols = np.abs(d) < L/2 + 1; dx = d[cols][None]; wob = warp[y0:y1][:, cols]*1.6
        ex = L/2 - joint/2 - np.abs(dx) + wob; ey = (y1-y0)/2 - joint/2 - np.abs(yy + r.normal()*1.2 + dx*r.normal()*.0016) + wob
        e = np.minimum(ex, ey); m = np.clip(e/3.2, 0, 1); m = m*m*(3-2*m); k = m > body[y0:y1][:, cols]
        for A, v in ((body, m), (height, m*(.80 + .2*r.random()) + m*(yy*r.normal()*.0022 + dx*r.normal()*.0002)), (tone, np.full_like(m, r.choice([0, 0, 0, -.24, .12]) + r.normal()*.095)), (warm, np.full_like(m, r.normal()*.018 + (.035 if r.random() < .12 else 0))), (rough, np.full_like(m, r.normal()*.05))):
            t = A[y0:y1]; s = t[:, cols]; s[k] = v[k]; t[:, cols] = s
        x += l
scan = cv2.imread(str(S/'oldbrick/diff.jpg')); g = cv2.cvtColor(scan, cv2.COLOR_BGR2GRAY).astype(np.float32)/255; g = cv2.resize(g, (N, N)); grain = g - cv2.GaussianBlur(g, (0, 0), 9); grain = np.clip(grain/grain.std(), -3, 3)
f = r.normal(size=(N, N)).astype(np.float32); wrinkle = cv2.GaussianBlur(np.tile(f, (1, 1)), (0, 0), sigmaX=26, sigmaY=1.6, borderType=cv2.BORDER_REFLECT_101); wrinkle /= wrinkle.std()      # folds of water-struck brick run lengthwise
fire = cv2.GaussianBlur(np.random.default_rng(3).normal(size=(N, N)).astype(np.float32), (0, 0), 30); fire /= fire.std()
lum = np.exp(tone + .055*grain + .035*wrinkle + .06*fire); col = np.stack([lum*(1-1.3*warm), lum, lum*(1+warm)], -1)      # BGR
mortar = (.43 + .03*grain)[..., None]*np.array([.97, 1, 1.0]); c = .46*(col*body[..., None] + mortar*(1-body[..., None])); c = np.clip(c, 0, 1)
srgb = np.where(c <= .0031308, 12.92*c, 1.055*c**(1/2.4)-.055)
h = height + body*(.035*wrinkle + .03*grain) + (1-body)*(.06*grain*.3); H = .0055*px; gx = (np.roll(h, -1, 1)-np.roll(h, 1, 1))*H/2; gy = (np.roll(h, -1, 0)-np.roll(h, 1, 0))*H/2; n = np.stack([-gx, gy, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
o = S/'brick'; o.mkdir(parents=True, exist_ok=True); q = [cv2.IMWRITE_JPEG_QUALITY, 93]
cv2.imwrite(str(o/'diff.jpg'), (srgb*255+.5).astype(np.uint8), q); cv2.imwrite(str(o/'nor_gl.jpg'), ((n[..., ::-1]*.5+.5)*255+.5).astype(np.uint8), q)
cv2.imwrite(str(o/'rough.jpg'), (np.clip(np.where(body > .5, .74+rough+.03*grain, .92), 0, 1)*255).astype(np.uint8), q); cv2.imwrite(str(o/'disp.png'), (np.clip(h/1.2, 0, 1)*65535).astype(np.uint16))
(o/'info.json').write_text(json.dumps(dict(source='own bond after photographs, grain from https://polyhaven.com/a/brick_wall_09 (CC0)', size=SIZE, height=.0055, resolution='4k')))

# --- stone slabs of the squares: rows 40 cm wide, slabs 60 to 120 cm long, narrow sanded joints; grain from the scan concrete_pavement
SIZE, ROWS = 3.6, 9; px = N/SIZE; joint = .006*px; r = np.random.default_rng(12); ys = np.round(np.linspace(0, N, ROWS+1)).astype(int); body = np.zeros((N, N), np.float32); height, tone, warm, rough = (np.zeros((N, N), np.float32) for _ in range(4))
for c in range(ROWS):
    y0, y1 = ys[c], ys[c+1]; w = list(r.permutation([.6, .8, 1.0, 1.2])); x = r.uniform(0, SIZE); yy = (np.arange(y0, y1)+.5-(y0+y1)/2)[:, None]
    for l in w:
        L = l*px; d = (X - x*px - L/2 + N/2 + 2*N) % N - N/2; cols = np.abs(d) < L/2+1; dx = d[cols][None]; e = np.minimum(L/2-joint/2-np.abs(dx), (y1-y0)/2-joint/2-np.abs(yy)); m = np.clip(e/4, 0, 1); m = m*m*(3-2*m); k = m > body[y0:y1][:, cols]
        for A, v in ((body, m), (height, m*(.86+.14*r.random())), (tone, np.full_like(m, r.normal()*.085)), (warm, np.full_like(m, r.normal()*.012)), (rough, np.full_like(m, r.normal()*.05))): t = A[y0:y1]; s = t[:, cols]; s[k] = v[k]; t[:, cols] = s
        x += l
g = cv2.resize(cv2.cvtColor(cv2.imread(str(S/'oldpaving/diff.jpg')), cv2.COLOR_BGR2GRAY).astype(np.float32)/255, (N, N)); grain = g-cv2.GaussianBlur(g, (0, 0), 14); grain = np.clip(grain/grain.std(), -3, 3); speck = r.normal(size=(N, N)).astype(np.float32); speck = cv2.GaussianBlur(speck, (0, 0), 1.1); speck /= speck.std()
fire = cv2.GaussianBlur(r.normal(size=(N//8, N//8)).astype(np.float32), (0, 0), 14, borderType=cv2.BORDER_REFLECT_101); fire = cv2.resize(fire/fire.std(), (N, N), interpolation=cv2.INTER_CUBIC)
lum = np.exp(tone+.035*grain+.05*speck+.05*fire); c = .5*(np.stack([lum*(1-warm), lum, lum*(1+warm)], -1)*body[..., None] + (.40+.04*speck)[..., None]*(1-body[..., None])); c = np.clip(c, 0, 1); srgb = np.where(c <= .0031308, 12.92*c, 1.055*c**(1/2.4)-.055)
h = height+body*(.012*speck+.02*grain); H = .004*px; gx = (np.roll(h, -1, 1)-np.roll(h, 1, 1))*H/2; gy = (np.roll(h, -1, 0)-np.roll(h, 1, 0))*H/2; n = np.stack([-gx, gy, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); o = S/'paving'
cv2.imwrite(str(o/'diff.jpg'), (srgb*255+.5).astype(np.uint8), q); cv2.imwrite(str(o/'nor_gl.jpg'), ((n[..., ::-1]*.5+.5)*255+.5).astype(np.uint8), q); cv2.imwrite(str(o/'rough.jpg'), (np.clip(np.where(body > .5, .70+rough+.04*speck, .95), 0, 1)*255).astype(np.uint8), q); cv2.imwrite(str(o/'disp.png'), (np.clip(h/1.2, 0, 1)*65535).astype(np.uint16))
(o/'info.json').write_text(json.dumps(dict(source='own layout after photographs, grain from https://polyhaven.com/a/concrete_pavement (CC0)', size=SIZE, height=.004, resolution='4k')))
