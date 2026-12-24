"""Download the Poly Haven (CC0) scans named in textures/materials.json.

Run: python3 tools/fetch_polyhaven.py [2k|4k|8k] [material ...]     (default: the resolution set per material) needs api.polyhaven.com and dl.polyhaven.org
Then: python3 tools/prepare_textures.py && npm run export
The real-world tile size is read from Poly Haven, so bricks and slabs keep their true scale.
"""
import hashlib, json, pathlib, sys, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
RES = next((a for a in sys.argv[1:] if a[:1].isdigit()), None)
MAPS = {'diff.jpg': ('Diffuse', 'jpg'), 'rough.jpg': ('Rough', 'jpg'), 'nor_gl.jpg': ('nor_gl', 'jpg'), 'disp.png': ('Displacement', 'png')}

def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'bildungscampus-heilbronn-3d'})
    with urllib.request.urlopen(req, timeout=120) as r: return r.read()

ONLY = [a for a in sys.argv[1:] if not a[:1].isdigit()]
for name, m in json.loads((ROOT/'textures/materials.json').read_text()).items():
    slug = m['polyhaven']
    if ONLY and name not in ONLY: continue
    if not slug: print(f'{name}: stays procedural'); continue
    info = json.loads(get(f'https://api.polyhaven.com/info/{slug}')); files = json.loads(get(f'https://api.polyhaven.com/files/{slug}'))
    d = ROOT/'textures/src'/name; got = {}; res = RES or m['res']
    for out, (kind, ext) in MAPS.items():
        f = files[kind][res][ext]; data = get(f['url'])
        if hashlib.md5(data).hexdigest() != f['md5']: raise SystemExit(f'{slug} {kind}: checksum does not match')
        got[out] = data
    d.mkdir(parents=True, exist_ok=True)
    for out, data in got.items(): (d/out).write_bytes(data)
    size = round(info['dimensions'][0]/1000, 4)                     # Poly Haven gives millimetres
    (d/'info.json').write_text(json.dumps(dict(source=f'https://polyhaven.com/a/{slug} (CC0)', size=size, height=m.get('height', 0.02), resolution=res)))
    print(f'{name}: {slug}, {size:.2f} m, {res}, {sum(map(len, got.values()))/1e6:.0f} MB')

# the sky of the Cycles pictures
sky = ROOT/'textures/src/sky/sky_8k.hdr'
if not sky.exists() and not ONLY:
    f = json.loads(get('https://api.polyhaven.com/files/kloofendal_48d_partly_cloudy_puresky'))['hdri']['8k']['hdr']; sky.parent.mkdir(parents=True, exist_ok=True); sky.write_bytes(get(f['url'])); print('sky: kloofendal_48d_partly_cloudy_puresky, 8k')
