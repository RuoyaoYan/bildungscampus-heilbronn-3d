"""Outlines of the lettering on shop.box, care.box and the supermarket, taken from DejaVu fonts (free licence). Writes src/signs.js.
Run: python3 tools/make_signs.py"""
import json, pathlib
from fontTools.ttLib import TTFont
from fontTools.pens.basePen import BasePen
D = pathlib.Path('/usr/share/fonts/truetype/dejavu')
class Pen(BasePen):
    def __init__(s, g): super().__init__(g); s.r = []
    def _moveTo(s, p): s.r.append([p])
    def _lineTo(s, p): s.r[-1].append(p)
    def _curveToOne(s, a, b, c): raise NotImplementedError
    def _qCurveToOne(s, a, b): p = s.r[-1][-1]; s.r[-1] += [((1-t)**2*p[0]+2*t*(1-t)*a[0]+t*t*b[0], (1-t)**2*p[1]+2*t*(1-t)*a[1]+t*t*b[1]) for t in (1/3, 2/3, 1)]
def area(r): return sum(a[0]*b[1]-b[0]*a[1] for a, b in zip(r, r[1:]+r[:1]))/2
def inside(p, r):
    c = False
    for a, b in zip(r, r[1:]+r[:1]):
        if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < (b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0]: c = not c
    return c
def word(parts, cap=None):      # cap: scale so that capitals are this high, as in DejaVu
    out, x = [], 0
    for text, font in parts:
        f = TTFont(D/font); gs, cm, em = f.getGlyphSet(), f.getBestCmap(), f['head'].unitsPerEm; em = f['OS/2'].sCapHeight/cap if cap else em
        for ch in text:
            g = gs[cm[ord(ch)]]; pen = Pen(gs); g.draw(pen); rings = []
            for r in pen.r:
                if r[0] == r[-1]: r = r[:-1]
                rings.append([(round(x+a/em, 3), round(b/em, 3)) for a, b in r])
            outer = [r for r in rings if area(r) < 0]; holes = [r for r in rings if area(r) > 0]
            out += [[o[::-1]]+[h[::-1] for h in holes if inside(h[0], o)] for o in outer]; x += g.width/em
    return dict(w=round(x, 3), f=out)
W = {'shop.box': word([('shop.', 'DejaVuSerif.ttf'), ('box', 'DejaVuSerif-Bold.ttf')]), 'care.box': word([('care.', 'DejaVuSerif.ttf'), ('box', 'DejaVuSerif-Bold.ttf')]), 'ALDI': word([('ALDI', 'DejaVuSans-Bold.ttf')]), 'SÜD': word([('SÜD', 'DejaVuSans-Bold.ttf')]), 'GGS': word([('GGS', 'DejaVuSerif.ttf')]), **{t: word([(t, 'DejaVuSans-Bold.ttf')]) for t in ('REWE', 'dm', 'TAKKO', 'STAPLES', 'Sparkasse', 'Obst & Gemüse', 'Frischetheke', 'Bäckerei', 'Getränke', 'Post · Tabak', 'Sushi', 'FORUM', 'Campus Garden', 'magic X', 'magic', 'X', 'Erotic Megastore', 'TUM', 'Foyer', 'WC', 'Snacks', '101', '102', '104', '109', '116 A', '116 B', '116 C', '117', '118', '119', 'Kosmetik', 'Pflege', 'Baby', 'Haushalt', 'Fotos', 'Bio', '1', 'NXTSpace', 'FabLab', 'Homebase', 'Digital Playground', 'Coaching', 'XR-LAB', 'L.0.10', 'L.0.13', 'L.1.10', 'L.1.11', 'L.1.12', 'L.1.20', 'L.2.41', 'L.3.41', 'L.4.41', 'L.U.12', 'L.U.13', 'Regie', 'BILDUNGSCAMPUS', 'GET UP HERE!', 'GET IN HERE!', 'WE ARE OPEN!', 'GREAT', 'PRODUCT', 'THINK TANK')}}
W['Campus Garden script'] = word([('Campus Garden', pathlib.Path(__file__).resolve().parent/'fonts/Damion-Regular.ttf')])      # neon in the window of the Forum: a free script face (SIL OFL), not the original drawing
# standing letters and house numbers of the campus: a narrow engineers' grotesque in the photographs; Barlow Semi Condensed (SIL OFL) has the same proportions of L, I, V and A
FONTS = pathlib.Path(__file__).resolve().parent/'fonts'
W |= {t: word([(t, FONTS/'BarlowSemiCondensed-Bold.ttf')], .73) for t in ('DHBW', 'AULA', 'aim', 'LIV', 'N')} | {t: word([(t, FONTS/'BarlowSemiCondensed-Medium.ttf')], .73) for t in ('5', '6', '7', '12', '15')}
pathlib.Path(__file__).resolve().parent.parent.joinpath('src/signs.js').write_text('// written by tools/make_signs.py: width and faces [outline, holes…] in units of the letter size\nexport const SIGNS = '+json.dumps(W, ensure_ascii=False, separators=(',', ':'))+';\n')
