"""Turn the raw OpenStreetMap extract into data/campus.json.

Output coordinates are metres: x = east, y = north, origin at ORIGIN.
Run: python3 tools/build_data.py
"""
import json, math, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
ORIGIN = (9.2164, 49.1487)
KX = 111320 * math.cos(math.radians(ORIGIN[1]))
KY = 111250
X0, X1, Y0, Y1 = -480, 400, -275, 670   # edge of the model base

# Facts per building. levels = storeys above ground, h = storey height in m.
# Storeys: OSM, except L (ten, as stated by the architects Auer Weber). gfa/year/spaces: DHBW site plan, Dec 2018.
CAMPUS = {
 'r2593757':  dict(key='A', name='Forum', no='1', use='论坛楼，0 楼是餐厅 Campus Garden', levels=2, h=5.05, style='ost', year=2011, gfa=3357, zone='Ost'),
 'w130362423':dict(key='D', name='D-Bau', no='2', use='教学楼（TUM / GGS）', levels=5, h=4.36, style='ost', year=2011, gfa=5163, zone='Ost'),
 'w130362357':dict(key='B', name='DHBW', no='4', use='巴符州双元制大学', levels=4, h=3.8, style='ost', year=2011, gfa=5963, zone='Ost'),
 'w130362412':dict(key='C', name='DHBW', no='5', use='巴符州双元制大学', levels=3, h=4.2, style='ost', year=2011, gfa=3324, zone='Ost'),
 'w192491951':dict(key='G', name='Parkhaus Ost', no='Dammstraße 1', use='停车楼，332 个车位', levels=3, h=3.0, style='parking', year=2011, gfa=8018, zone='Ost'),
 'w317145745':dict(key='H', name='Aula', no='6', use='礼堂与活动中心', levels=3, h=5.0, style='aula', year=2015, gfa=4700, zone='Mitte'),
 'w317145744':dict(key='I', name='aim', no='7', use='创新教育与管理学院 aim', levels=4, h=3.9, style='aim', year=2015, gfa=6770, zone='Mitte'),
 'w443802898':dict(key='L', name='TUM', no='9', use='慕尼黑工业大学与 Dieter Schwarz 基金会，校园地标高楼', levels=10, h=3.8, style='tower10', year=2018, zone='Mitte'),
 'w53308944': dict(key='V', name='Josef-Schwarz-Schule', no='10', use='学校', levels=6, h=23/6, style='red', year=2012, gfa=3783, zone='Mitte', surveyed=True),
 'w443802900':dict(key='N', name='HHN', no='12', use='海尔布隆应用技术大学', levels=6, h=3.8, style='grey', year=2016, gfa=9324, zone='Nord'),
 'w443802899':dict(key='M', name='DHBW CAS', no='13', use='双元制大学高等研究中心，0 楼有咖啡厅', levels=6, h=3.8, style='greige', year=2016, gfa=12920, zone='Nord'),
 'w721224007':dict(key='T', name='HHN', no='14', use='海尔布隆应用技术大学', levels=4, h=3.9, style='stone', year=2019, gfa=11145, zone='Nord'),
 'w721195956':dict(key='R', name='LIV Bibliothek', no='15', use='图书馆，双层玻璃幕墙', levels=6, h=3.9, style='glass', year=2019, gfa=8172, zone='Nord'),
 'w721224006':dict(key='S', name='HHN', no='17', use='海尔布隆应用技术大学', levels=4, h=3.9, style='beige', year=2019, gfa=7973, zone='Nord'),
 'w53308947': dict(key='O', name='GRAVITY – Campus Founders', no='11', use='Campus Founders 创业与创新中心，钢框架错层，带绿化露台', levels=7, h=3.95, style='gravity', year=2025, gfa=10930, zone='Mitte'),
 'w443802901':dict(key='K', name='Parkhaus Mitte', no='Weipertstraße 51', use='停车楼，520 个车位', levels=7, h=2.9, style='parking', year=2016, gfa=14777, zone='Mitte'),

 # Campus sites outside the core
 'w1420183536': dict(key='SB', name='shop.box', no='Bildungscampus Nord', use='无人自助超市，扫码进门', levels=1, h=3.5, style='box', year=2021, zone='Nord', surveyed='ca'),
 'w1420183535': dict(key='CB', name='care.box', no='Bildungscampus Nord', use='S | Medical-Center 远程问诊；2025 年前是 collect.box', levels=1, h=3.5, style='box', year=2021, zone='Nord', surveyed='ca'),
 'w48925351': dict(key='AL', name='ALDI SÜD', no='Gaswerkstraße 41', use='超市', levels=1, h=7.2, style='box', zone='Extern', surveyed='ca'),
 'w35710237': dict(key='OS', name='OpenSpace · 42', no='Weipertstraße 8–10', use='OpenSpace 活动空间、编程学校 42 Heilbronn，TUM 也在这里', levels=2, h=4.5, style='hall', zone='Extern'),
 'w89070893': dict(key='E38', name='Weipertzentrum · TUM', no='Etzelstraße 38', use='TUM 教室和 magic X 在 1 楼，0 楼是 REWE、dm、Takko 等商店', levels=2, h=5, style='retail', zone='Extern'),
 'w33874755': dict(key='E3', name='TUM Edisonstraße', no='Edisonstraße 3', use='TUM 场地', levels=3, h=4, style='retail', zone='Extern'),
 'w1457907541': dict(key='HIP', name='hip-Turm', no='Edisonstraße 15', use='ETH Zürich 与 TUM', levels=9, h=35/9, style='tower', year=2025, gfa=8000, approx=True, surveyed='ca', zone='Extern'),
}
# Weipertzentrum: the mapped outline is that of the upper storey. On the ground the drum and the link beside it stand back behind columns
# (the mapped driveway runs below), and the supermarket takes the front 26 m of the northern wing; its depth is an estimate.
def weipert(b):
    c, r, W0, W1, back, corner = (10.38, 558.06), 7.6, [-21.48, 592.3], [12.89, 577.28], [23.3, 601.1], [-11.44, 616.28]
    p = b['poly']; i = p.index(W0); j = next(k for k, q in enumerate(p) if q[0] == 2.91)
    arc = [[round(c[0]+r*math.cos(math.radians(a)), 2), round(c[1]+r*math.sin(math.radians(a)), 2)] for a in range(85, 236, 15)]
    b['poly'] = p[:i]+[corner, back, W1, [17.47, 575.28], [14.85, 568.94]]+arc+p[j:]
    return dict(id=b['id']+'-rewe', key='RW', name='REWE', no='Etzelstraße 38', use='超市，在 Weipertzentrum 北翼 0 楼', levels=2, h=5, style='box', zone='Extern', surveyed='ca', poly=[W0, W1, back, corner], holes=[])
# i Live Campus Living: three blocks with 180 flats, not yet drawn in OSM. The outlines OSM
# still holds for these addresses stand in for them; four storeys is an estimate from the flat count.
ILIVE = dict(id='ilive', key='iL', name='i Live Campus Living', no='Paulinenstraße 23–25', use='学生公寓，三栋楼共 180 套', levels=4, h=3.0, style='housing', zone='Wohnen', sketch=True)
ILIVE_PARTS = {51366518, 51366515, 51366562, 289011673}
MOUNDS = {'w517420284': 3.4, 'w901597808': 2.4}
SKIP = {'w1257181560', 'w1257181561', 'w901597809'}
WIDTH = dict(primary=9, secondary=8, residential=6, unclassified=6, living_street=6, service=4,
             pedestrian=6, footway=2.2, path=2, cycleway=2.4, steps=3)

def loc(p):
    return [round((p[0]-ORIGIN[0])*KX, 2), round((p[1]-ORIGIN[1])*KY, 2)]

def area(p):
    return sum(a[0]*b[1]-b[0]*a[1] for a, b in zip(p, p[1:]+p[:1]))/2

def ring(p):
    """Open, counter-clockwise ring without repeated or collinear points."""
    p = [q for i, q in enumerate(p) if i == 0 or q != p[i-1]]
    if len(p) > 1 and p[0] == p[-1]: p = p[:-1]
    out = []
    for i, b in enumerate(p):
        a, c = p[i-1], p[(i+1) % len(p)]
        cross = (b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0])
        if abs(cross) > 0.02*math.dist(a, b)*math.dist(b, c): out.append(b)
    if len(out) < 3: out = p
    return out if area(out) > 0 else out[::-1]

def inside(p): return X0 <= p[0] <= X1 and Y0 <= p[1] <= Y1

def clip_poly(p):
    for ax, lim, sg in ((0, X0, 1), (0, X1, -1), (1, Y0, 1), (1, Y1, -1)):
        out = []
        for a, b in zip(p, p[1:]+p[:1]):
            da, db = sg*(a[ax]-lim), sg*(b[ax]-lim)
            if da >= 0: out.append(a)
            if da*db < 0:
                t = da/(da-db); out.append([round(a[k]+t*(b[k]-a[k]), 2) for k in (0, 1)])
        p = out
        if not p: return []
    return p

def clip_line(p):
    """Split a polyline into the parts that lie on the base."""
    parts, cur = [], []
    for a, b in zip(p, p[1:]):
        t0, t1, ok = 0.0, 1.0, True
        for ax, lo, hi in ((0, X0, X1), (1, Y0, Y1)):
            d = b[ax]-a[ax]
            if abs(d) < 1e-9: ok &= lo <= a[ax] <= hi; continue
            u, v = sorted(((lo-a[ax])/d, (hi-a[ax])/d)); t0, t1 = max(t0, u), min(t1, v)
        if not ok or t0 >= t1:
            if cur: parts.append(cur); cur = []
            continue
        q = [[round(a[k]+t*(b[k]-a[k]), 2) for k in (0, 1)] for t in (t0, t1)]
        cur = cur+[q[1]] if cur and t0 == 0 else (parts.append(cur) if cur else None) or q
        if t1 < 1: parts.append(cur); cur = []
    if cur: parts.append(cur)
    return parts

def num(v, d):
    try: return float(v)
    except (TypeError, ValueError): return d

raw = json.loads((ROOT/'data/osm-extract.json').read_text())
out = dict(attribution='© OpenStreetMap contributors, ODbL 1.0', origin=ORIGIN, base=[X0, X1, Y0, Y1],
           buildings=[], mounds=[], context=[], areas=[], roads=[], rails=[], bridges=[], trees=[], benches=[])

def building(uid, t, outer, holes=()):
    if uid in CAMPUS:
        if CAMPUS[uid]['key'] == 'A': out['buildings'].append(dict(id=uid, **CAMPUS[uid], poly=ring(outer), holes=[[[40.38, -191.55], [53.15, -193.32], [54.41, -184.25], [41.63, -182.49]]])); return      # courtyard after the floor plan by Kami Blusch, OSM draws it 1.2 m too far south-west
        out['buildings'].append(dict(id=uid, **CAMPUS[uid], poly=ring(outer), holes=[ring(h) for h in holes])); return
    if uid in MOUNDS:
        out['mounds'].append(dict(id=uid, poly=ring(outer), h=MOUNDS[uid])); return
    if uid in SKIP or t.get('building') in (None, 'roof', 'bridge') or not all(map(inside, outer)): return
    small = t.get('building') in ('garage', 'garages', 'kiosk', 'service')
    lv = num(t.get('building:levels'), 1 if small else 2)
    out['context'].append(dict(poly=ring(outer), h=round(num(t.get('height'), max(lv, 1)*3), 1),
        roof=2.6 if t.get('roof:shape') in ('gabled', 'hipped') and num(t.get('roof:levels'), 0) else 0))

ilive = []
for w in raw['ways']:
    t, p, uid = w['t'], [loc(q) for q in w['p']], f"w{w['id']}"
    if len(p) < 2: continue
    closed = p[0] == p[-1] and len(p) > 3
    if w['id'] in ILIVE_PARTS: ilive.append(ring(p)); continue
    if 'building' in t: building(uid, t, p); continue
    if 'building:part' in t: continue
    kind = {'grass': 'grass', 'meadow': 'grass', 'construction': 'dirt', 'brownfield': 'dirt', 'allotments': 'grass',
            'railway': 'ballast'}.get(t.get('landuse')) or {'scrub': 'scrub', 'water': 'river'}.get(t.get('natural')) \
        or {'park': 'grass', 'pitch': 'pitch'}.get(t.get('leisure')) \
        or {'university': 'campus', 'fountain': 'water', 'parking': 'asphalt'}.get(t.get('amenity')) \
        or ('platform' if t.get('railway') == 'platform' else None)
    if closed and kind:
        q = clip_poly(ring(p))
        if len(q) > 2: out['areas'].append(dict(kind=kind, poly=q, name=t.get('name', '')))
        continue
    if t.get('amenity') == 'bench' and closed: out['benches'].append(ring(p)); continue
    if t.get('natural') == 'tree_row':
        (a, b) = p[0], p[-1]; n = max(2, round(math.dist(a, b)/5))
        out['trees'] += [[round(a[k]+(b[k]-a[k])*i/n, 2) for k in (0, 1)] for i in range(n+1)]; continue
    if t.get('railway') in ('rail', 'tram') and not t.get('tunnel'):
        out['rails'] += [dict(kind=t['railway'], line=l) for l in clip_line(p)]; continue
    hw = t.get('highway')
    if hw in WIDTH and t.get('tunnel') in (None, 'no'):
        if t.get('bridge') and hw in ('footway', 'steps'):
            if any(math.dist(q, (0, -80)) > 120 for q in p): continue   # only the Campusbrücke
            out['bridges'].append(dict(kind=hw, line=p)); continue
        soft = hw in ('footway', 'path', 'pedestrian', 'steps', 'cycleway', 'living_street')
        out['roads'] += [dict(kind='path' if soft else 'road', w=WIDTH[hw], line=l) for l in clip_line(p)]

# ground floors of the Forum and D-Bau stand back below the brick storeys: distance per edge of the outline, read off photographs
def base(b, back):
    p, n = b['poly'], 4
    def line(i):
        (x0, y0), (x1, y1) = p[i], p[(i+1) % n]; l = math.dist(p[i], p[(i+1) % n]); u = ((x1-x0)/l, (y1-y0)/l); return (x0-u[1]*back[i], y0+u[0]*back[i]), u
    def meet(i):
        (a, u), (c, v) = line(i-1), line(i); d = u[0]*v[1]-u[1]*v[0]; t = ((c[0]-a[0])*v[1]-(c[1]-a[1])*v[0])/d; return [round(a[0]+u[0]*t, 2), round(a[1]+u[1]*t, 2)]
    return [meet(i) for i in range(n)]
out['buildings'].append(weipert(next(b for b in out['buildings'] if b['key'] == 'E38')))
assert len(ilive) == len(ILIVE_PARTS)
out['buildings'].append(dict(**ILIVE, poly=ilive[0], parts=ilive, holes=[]))

for r in raw['rels']:
    if r['t'].get('natural') == 'water':
        for m in r['m']:
            q = [loc(k) for k in m['p']]
            if m['role'] == 'outer' and q[0] == q[-1]:
                q = clip_poly(ring(q))
                if len(q) > 2: out['areas'].append(dict(kind='river', poly=q, name=r['t'].get('name', '')))
    if 'building' not in r['t']: continue
    o = [[loc(q) for q in m['p']] for m in r['m'] if m['role'] == 'outer']
    i = [[loc(q) for q in m['p']] for m in r['m'] if m['role'] == 'inner']
    if len(o) == 1: building(f"r{r['id']}", r['t'], o[0], i)
canopy = ROOT/'data/planting.json'                       # crowns traced from an aerial photo
if canopy.exists(): out['canopy'] = json.loads(canopy.read_text())['canopy']
out['trees'] += [q for n in raw['nodes'] if n['t'].get('natural') == 'tree' for q in [loc(n['p'])] if inside(q)]

for b in out['buildings']:
    if b['key'] in 'AD':      # the outline is the outer face of the brick, the shell is drawn 32 cm in front of `poly`
        b['poly'] = base(b, [.32]*4); b['base'] = base(b, [0, .5, .5, 0] if b['key'] == 'A' else [2.3, 0, 0, .9])

# Large areas first, so that small ones are drawn on top of them.
out['areas'].sort(key=lambda a: -area(a['poly']))
missing = set(CAMPUS)-{b['id'] for b in out['buildings']}
assert not missing, f'campus buildings missing from the extract: {missing}'
(ROOT/'data/campus.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
print({k: len(v) for k, v in out.items() if isinstance(v, list)})
