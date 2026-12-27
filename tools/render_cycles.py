"""Path-traced stills with Blender Cycles.

Run: python tools/render_cycles.py [shot ...] [--samples 96] [--width 1920] [--sun 26]
Needs the bpy package (pip install bpy) or: blender -b -P tools/render_cycles.py -- plaza
Rooms: node tools/export_glb.mjs rooms M S H   (writes model/rooms/, needed for dhbw, hhn and aula)
Reads model/bildungscampus-heilbronn.glb and the full-resolution maps in textures/full.
"""
import argparse, json, math, pathlib, sys
import bpy, numpy as np
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = {   # camera position, target (metres, x east, y north, z up), focal length, f-stop, grass radius
    'plaza':    ((-58.5, -7.5, 1.7), (-14, -9.5, 5.2), 24, 5.6, 40),
    'axis':     ((-13, -39, 2.2), (27, 62, 9.5), 30, 5.6, 0),
    'bridge':   ((21, -112, 7.5), (49, -38, 6.4), 32, 8, 0),
    'terrace':  ((-31.2, -10.4, 1.5), (-25.6, -9.6, 1.05), 40, 2.8, 0),
    'mensa':    ((-9.5, -27, 13), (-44, -33, 0.6), 24, 0, 0),
    'mensa_edge': ((-21.5, -35.2, 1.7), (-44, -44.6, 2.3), 24, 0, 22),
    'gravity':  ((-33, -31, 9), (-77, 15, 12.2), 27, 0, 0),
    'flags':    ((-171, -62.5, 1.0), (-137, -66.5, 3.4), 24, 0, 0),
    'steps':    ((-83, -130, -0.1), (-81, -102, 1.7), 24, 0, 0),
    'tunnel':   ((-68.5, -147.0, -2.55), (-49.5, -166.2, -2.95), 23, 0, 0),
    'aerial':   ((82, -190, 105), (-38, 4, 4), 31, 0, 0),
    'lobby':    ((-71.2, 11.2, 3.3), (-86, 17.6, 1.7), 20, 0, 0),
    'court':    ((-60.4, -2.6, 0.95), (-86, 1.2, 0.35), 22, 0, 0),
    'lift':     ((86, -146, 9.5), (45, -113, 6.0), 34, 0, 0),
    'entrance': ((-26.83, -69.84, 1.83), (-26.83+20*0.42101, -69.84+20*0.89272, 1.83+20*0.17631), 27.7, 0, 30),      # same place and lens as Kiliansmännle's photograph, solved from 25 points
    'hall':     ((-50.6, -36.2, -3.0), (-38.5, -25.5, -2.35), 19, 0, 0),
    'counters': ((-26.2, -27.2, -2.95), (-34.5, -41, -3.75), 21, 0, 0),
    'openspace': ((-58.6, 335.6, 1.6), (-68.6, 311.4, 2.7), 21, 0, 0),
    'cafe':     ((-69.9, 331.2, 1.6), (-63.4, 346.8, 1.65), 21, 0, 0),
    'osyard':   ((-88.5, 330.5, 1.7), (-68.5, 343, 2.9), 22, 0, 0),
    'woodtables': ((-37.6, -11.8, 1.65), (-22.5, -7.2, 1.2), 26, 0, 14),
    'liv':      ((52.5, 61.5, 1.65), (24.5, 86, 9.4), 20, 0, 14),
    'boxes':    ((54.8, 57.6, 1.7), (64.0, 43.2, 1.9), 24, 0, 0),
    'aldi':     ((38, 226, 1.75), (58, 178, 4.0), 24, 0, 0),
    'rewe':     ((-20.4, 572.2, 1.7), (.5, 582.7, 3.9), 20, 0, 0),
    'liv_night': ((52.5, 60.5, 1.65), (30.5, 80.5, 5.6), 20, 0, 14),
    'square':   ((-37.55, -40.91, 1.5), (-53.91, -52.41, 3.4), 29, 0, 14),      # place and lens of the user's video
    'green':    ((74, -192, 1.6), (100, -188, 4.0), 24, 0, 26),
    'carpark':  ((61.6, -146.2, 1.45), (56.0, -140.4, .95), 30, 5.6, 0),
    'forum_evening': ((86.65, -194.95, 2.2), (80.39, -185.42, 5.14), 24.6, 0, 16),      # place and lens of the user's evening photograph
    'flag_detail': ((-147, -69.4, 1.6), (-134.5, -72.6, 4.6), 30, 0, 0),
}
# Shots inside other buildings: file, building, edge of its outline that carries the plan frame, camera and target as (along, inwards, z), lens, lamps (s0, s1, d0, d1, z, count, count, watt)
CAMPUS = {b['key']: b['poly'] for b in json.loads((ROOT/'data/campus.json').read_text())['buildings']}
def framed(key, edge):
    a, b = CAMPUS[key][edge], CAMPUS[key][(edge+1) % len(CAMPUS[key])]; l = math.dist(a, b); u = ((b[0]-a[0])/l, (b[1]-a[1])/l); return lambda s, d, z: (a[0]+u[0]*s-u[1]*d, a[1]+u[1]*s+u[0]*d, z)
ROOMS = {
    'liv_hall':   ('interior-library', 'R', 2, (19.4, 5.2, 1.62), (16.6, 17.0, 1.75), 20, [(3, 31, 4, 30, 3.3, 4, 4, 70)]),
    'aldi_in':    ('rooms/AL', 'AL', 3, (17.6, 12.3, 1.6), (-8, 13.4, 1.3), 20, [(-20, 32, 7, 23, 3.0, 8, 4, 60)]),
    'rewe_in':    ('rooms/RW', 'RW', 0, (6.3, 7.6, 1.62), (9.6, 20, 1.35), 19, [(2, 36, 2, 25, 3.05, 7, 5, 55)]),
    'dm_in':      ('rooms/DM', 'E38', 25, (36.4, 4.6, 1.62), (42.5, 15, 1.5), 18, [(32, 55, 1.5, 20, 3.3, 6, 4, 55)]),
    'etzel':      ('rooms/E38', 'E38', 0, (116.6, 38.6, 6.62), (131.2, 38.15, 7.35), 22, [(118, 138, 42, 48, 8.0, 5, 2, 60)]),
    'liv_hill':   ('interior-library', 'R', 2, (27.9, 13.2, 5.35), (11.0, 11.4, 6.6), 17, [(3, 31, 4, 30, z, 4, 4, 55) for z in (7.2, 11.1, 15.0, 18.9, 22.8)]),
    'liv_atrium': ('interior-library', 'R', 2, (27.9, 7.4, 17.2), (11.2, 9.8, 12.4), 17, [(3, 31, 4, 30, z, 4, 4, 55) for z in (7.2, 11.1, 15.0, 18.9, 22.8)]),
    'liv_top':    ('interior-library', 'R', 2, (20.9, 22.6, 21.0), (15.4, 6, 20.8), 18, [(3, 31, 4, 30, 22.8, 4, 4, 70)]),
    'dhbw':       ('rooms/M', 'M', 2, (43.0, 13.4, 1.65), (27, 17.2, 4.4), 17, [(18, 66, 9.2, 10.9, z, 7, 1, 60) for z in (3.2, 7.1, 11.0)]+[(18, 66, 22.2, 24.2, z, 7, 1, 60) for z in (3.2, 7.1, 11.0)]),
    'hhn':        ('rooms/S', 'S', 2, (36.6, 21.9, 1.65), (27.2, 15.2, 5.4), 16, [(8, 48, 9, 11.9, z, 6, 1, 60) for z in (3.1, 7.0, 10.9, 14.8)]+[(8, 48, 22.8, 24.2, z, 6, 1, 60) for z in (3.1, 7.0, 10.9, 14.8)]+[(39, 44, 14, 21, z, 2, 2, 50) for z in (3.1, 7.0, 10.9)]),
    'nxt_office': ('rooms/A', 'A', 0, (23.4, 4.4, 6.35), (22.6, 15, 6.5), 16, [(8.5, 27, 1.7, 14.3, 8.2, 6, 4, 45)]),
    'nxt_arena':  ('rooms/A', 'A', 0, (15.7, 29.55, 6.3), (22.2, 32.4, 6.0), 15, [(16.5, 25, 28.5, 33.5, 8.3, 3, 2, 45), (27, 35, 27, 34, 8.3, 3, 3, 35)]),
    'xrlab':      ('rooms/L', 'L', 1, (8.2, 18.8, -2.9), (18.6, 23.2, -3.6), 17, [(8.5, 18.7, 19, 23.2, -1.7, 4, 2, 40)]),
    'aula':       ('rooms/H', 'H', 5, (29.3, 17.4, 2.2), (13, 9.4, 2.2), 17, [(10, 32, 2, 19, 7.2, 4, 3, 160)]),
}
for k, (f, b, e, c, t, l, _) in ROOMS.items(): q = framed(b, e); SHOTS[k] = (q(*c), q(*t), l, 0, 0)
# Positions, headings (rad), focal lengths, lens shifts and formats of photographs by Roland Halbe, solved from the facades. For comparison.
SHIFT = {
    'forum': (88.50, -158.80, 2.30, -2.4330, 29.84, 0.0, 0.0959, 0.675),      # the user's photograph of Forum and D-Bau
    'halbe_ne': (1.50, -15.43, 1.65, -2.0970, 27.72, 0.0005, 0.2208, 0.7503),
    'halbe_sw': (-56.30, -63.47, 1.56, 0.3697, 25.47, 0.0834, 0.1941, 0.7503),
    'halbe_e': (-5.24, -44.68, 1.59, -1.1815, 24.73, -0.0847, 0.1253, 0.7503),
    'halbe_well': (-10.18, -33.07, 1.47, -1.1845, 16.65, -0.0448, 0.0516, 0.7497),
    'halbe_bridge': (8.24, -62.43, 10.43, -1.1893, 25.29, 0.0681, -0.0607, 0.7497),
}
for k, v in SHIFT.items(): SHOTS[k] = (v[:3], (v[0]+20*math.sin(v[3]), v[1]+20*math.cos(v[3]), v[2]), v[4], 0, 24 if v[2] < 3 else 0)
ROLL = {'entrance': (-0.0276, 2/3), 'forum_evening': (0, .7446)}      # camera roll and picture format of the photograph
NIGHT = {'liv_night', 'forum_evening'}; DUSK = 'forum_evening' in sys.argv; EVENING = any(s in NIGHT for s in sys.argv)      # blue hour; render these in a run of their own
EXPOSURE = {'green': .3, 'square': .15, 'liv_hall': .75, 'aldi_in': 1.0, 'rewe_in': 1.0, 'boxes': .3, 'liv_night': 1.75, 'liv': .25, 'liv_hill': -.05, 'liv_atrium': 0, 'liv_top': .1, 'dhbw': .8, 'hhn': .7, 'aula': .9, 'hall': .75, 'counters': .75, 'cafe': .7, 'osyard': .25, 'openspace': .75, 'lobby': 1.75, 'court': 1.0}
SPRING = {'entrance', *SHIFT}      # taken in April: thin young leaves
MORNING = {'square': (277, 25), 'green': (286, 15), 'carpark': (262, 32), 'liv_hall': (128, 38), 'boxes': (292, 34), 'aldi_in': (200, 40), 'rewe_in': (200, 40), 'liv': (128, 38), 'liv_hill': (112, 42), 'liv_atrium': (112, 42), 'liv_top': (200, 48), 'dhbw': (210, 56), 'hhn': (210, 56), 'aula': (200, 40), 'hall': (200, 44), 'counters': (200, 44), 'openspace': (235, 32), 'cafe': (235, 32), 'osyard': (262, 34), 'woodtables': (200, 42), 'halbe_ne': (200, 40), 'halbe_sw': (190, 42), 'halbe_e': (165, 40), 'halbe_well': (165, 40), 'halbe_bridge': (165, 40), 'mensa': (118, 36), 'mensa_edge': (105, 34), 'entrance': (200, 46), 'gravity': (128, 24), 'lobby': (232, 37), 'court': (232, 38)}      # azimuth and height of the sun where the evening light would leave the subject in shade
# thin mist: density per metre and the box (centre, size) it fills; small boxes leave the rest of the scene clear
MIST = {'square': (0.0014, (-65, -62, 10), (90, 90, 24)), 'green': (0.0012, (105, -188, 14), (110, 90, 32)), 'forum_evening': (0.0016, (75, -178, 9), (90, 90, 22)), 'tunnel': (0.004, (-52, -163, 1), (60, 60, 14)), 'lobby': (0.003, (-76, 16, 4.1), (75, 75, 7.6)), 'plaza': (0.002, (-20, 5, 14), (130, 130, 30)), 'axis': (0.0022, (10, 15, 16), (150, 150, 34)),
        'terrace': (0.004, (-20, 0, 8), (70, 70, 18)), 'steps': (0.0018, (-80, -100, 9), (120, 120, 24)), 'flags': (0.0016, (-150, -60, 12), (150, 150, 30)), 'gravity': (0.0016, (-55, -5, 15), (140, 140, 36)), 'gravity_w': (0.002, (-105, 0, 14), (120, 120, 34))}
ap = argparse.ArgumentParser(); ap.add_argument('shots', nargs='*'); ap.add_argument('--samples', type=int, default=96)
ap.add_argument('--texture', default='2048', help='largest texture in memory; 4096 needs about 14 GB')
ap.add_argument('--width', type=int, default=1920); ap.add_argument('--sun', type=float, default=33); ap.add_argument('--azimuth', type=float, default=218)
A = ap.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:])
MAN = json.loads((ROOT/'textures/manifest.json').read_text())

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ROOT/'model/bildungscampus-heilbronn.glb'))
scene = bpy.context.scene
need = {ROOMS[s][0] for s in A.shots if s in ROOMS} | ({'interior-library'} if {'liv', 'liv_night'} & set(A.shots) else set())      # rooms come from files of their own; only the building of the shot is kept
for f in need:
    keep = {ROOMS[s][1] for s in A.shots if s in ROOMS} | {ROOMS[s][0].split('/')[-1] for s in A.shots if s in ROOMS} | {'R'} | ({'MX'} if 'etzel' in A.shots else set()); old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=str(ROOT/f'model/{f}.glb'))
    for o in [o for o in bpy.data.objects if o not in old and o.type == 'MESH' and (o.parent.name if o.name.startswith('Mesh_') and o.parent else o.name).split(' ')[0] not in keep]: bpy.data.objects.remove(o)
    for o in [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith(tuple(f'{k} Glas' for k in keep))]: bpy.data.objects.remove(o)
for d in (bpy.data.meshes,): [d.remove(m) for m in list(d) if not m.users]

def graph(mat):
    mat.use_nodes = True; t = mat.node_tree; t.nodes.clear()
    def node(kind, **kw):
        n = t.nodes.new('ShaderNode'+kind)
        for k, v in kw.items():
            if k.startswith('_'): setattr(n, k[1:], v)
            else: n.inputs[k.replace('_', ' ')].default_value = v
        return n
    return t, node, t.links.new

def image(name, f, data=True):
    im = bpy.data.images.load(str(ROOT/'textures/full'/name/f), check_existing=True); im.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; return im

def rounded(node, link, normal, radius):
    """Soft edges: add the difference between the bevelled and the flat normal to the textured one."""
    bev, geo = node('Bevel', Radius=radius, _samples=3), node('NewGeometry'); d, a, n = (node('VectorMath', _operation=o) for o in ('SUBTRACT', 'ADD', 'NORMALIZE'))
    link(bev.outputs[0], d.inputs[0]); link(geo.outputs['Normal'], d.inputs[1]); link(d.outputs[0], a.inputs[0]); link(normal, a.inputs[1]); link(a.outputs[0], n.inputs[0]); return n.outputs[0]

# wear: strength of the broad stains, of the vertical rain streaks and of the dirt in corners; roughness swing
WEAR = {'brick': (.09, .06, .34, .05), 'oldbrick': (.2, .25, .5, .05), 'concrete': (.16, .30, .45, .08), 'paving': (.24, 0, .5, .22), 'asphalt': (.34, 0, .3, .15), 'stone': (.2, .1, .5, .1), 'grass': (.30, 0, 0, 0), 'gravel': (.3, 0, .3, 0)}
def worn(node, link, color, rough, broad, streak, corner, swing):
    """Nothing outdoors has one even colour: stains several metres wide, rain streaks and dirt where surfaces meet."""
    geo = node('NewGeometry'); f = None
    def layer(scale, lo, hi, amount, detail=5.0):
        nonlocal f
        mp, n, m = node('Mapping'), node('TexNoise', Scale=1.0, Detail=detail, Roughness=.6), node('MapRange'); mp.inputs['Scale'].default_value = scale; link(geo.outputs['Position'], mp.inputs[0]); link(mp.outputs[0], n.inputs[0]); link(n.outputs[0], m.inputs[0])
        for k, v in zip(('From Min', 'From Max', 'To Min', 'To Max'), (lo, hi, 1-amount, 1+amount*.35)): m.inputs[k].default_value = v
        if f is None: f = m.outputs[0]
        else: x = node('Math', _operation='MULTIPLY'); link(f, x.inputs[0]); link(m.outputs[0], x.inputs[1]); f = x.outputs[0]
        return n.outputs[0]
    big = layer((.23, .23, .23), .32, .68, broad)
    if name_flat(corner, streak): layer((1.7, 1.7, 1.7), .35, .65, broad*.45)
    if streak: layer((2.6, 2.6, .11), .38, .62, streak)
    if corner:
        ao, m, x = node('AmbientOcclusion', _samples=3, Distance=.55), node('MapRange'), node('Math', _operation='MULTIPLY'); link(ao.outputs['AO'], m.inputs[0]); m.inputs['From Min'].default_value = .25; m.inputs['From Max'].default_value = .85; m.inputs['To Min'].default_value = 1-corner; link(f, x.inputs[0]); link(m.outputs[0], x.inputs[1]); f = x.outputs[0]
    c, mul = node('CombineColor'), node('Mix', _data_type='RGBA', _blend_type='MULTIPLY'); mul.inputs[0].default_value = 1
    for i in range(3): link(f, c.inputs[i])
    link(color, mul.inputs[6]); link(c.outputs[0], mul.inputs[7]); a = node('MapRange'); link(big, a.inputs[0]); a.inputs['From Min'].default_value = .35; a.inputs['From Max'].default_value = .65; a.inputs['To Min'].default_value = -swing; a.inputs['To Max'].default_value = swing*.3
    s = node('Math', _operation='ADD', _use_clamp=True); link(rough, s.inputs[0]); link(a.outputs[0], s.inputs[1]); return mul.outputs[2], s.outputs[0]
name_flat = lambda corner, streak: streak == 0

def pbr(mat, name):
    """Base colour x tint, roughness, normal map and height (bump), all scaled to real size."""
    info = MAN['materials'][name]; t, node, link = graph(mat)
    uv, mp = node('UVMap'), node('Mapping'); mp.inputs['Scale'].default_value = [1/info['size']]*3; link(uv.outputs[0], mp.inputs[0])
    tex = {}
    for k, f, data in (('diff', 'diff.jpg', False), ('rough', 'rough.jpg', True), ('nor', 'nor_gl.jpg', True), ('disp', 'disp.png', True)):
        tex[k] = node('TexImage', _image=image(name, f, data)); link(mp.outputs[0], tex[k].inputs[0])
    tint, mul = node('VertexColor'), node('Mix', _data_type='RGBA', _blend_type='MULTIPLY'); mul.inputs[0].default_value = 1; albedo = mul.outputs[2]; gloss = tex['rough'].outputs[0]
    link(tex['diff'].outputs[0], mul.inputs[6]); link(tint.outputs[0], mul.inputs[7])
    if name in WEAR: albedo, gloss = worn(node, link, albedo, gloss, *WEAR[name])
    dg = 1.6 if name in ('flag', 'fabric') else 1
    nm, bump = node('NormalMap', Strength=0.8*dg), node('Bump', Strength=0.35, Distance=info['height'])      # the height map only adds the fine relief on top
    link(tex['nor'].outputs[0], nm.inputs['Color']); link(tex['disp'].outputs[0], bump.inputs['Height']); link(nm.outputs[0], bump.inputs['Normal'])
    b, out = node('BsdfPrincipled'), node('OutputMaterial'); link(albedo, b.inputs['Base Color']); link(gloss, b.inputs['Roughness']); normal = bump.outputs[0]
    if name in ('concrete', 'stone', 'steel', 'wood', 'brick', 'oldbrick'): normal = rounded(node, link, normal, 0.004 if name in ('steel', 'wood') else 0.009)
    link(normal, b.inputs['Normal'])
    b.inputs['IOR'].default_value = {'brick': 1.45, 'paving': 1.5, 'fabric': 1.3}.get(name, 1.45); surface = b.outputs[0]
    if name == 'steel': b.inputs['Metallic'].default_value = 1; b.inputs['Anisotropic'].default_value = 0.35      # directional highlight of brushed metal
    if name in ('fabric', 'flag'):                                     # soft edge sheen, and light shining through the cloth
        b.inputs['Sheen Weight'].default_value = 0.45; b.inputs['Sheen Roughness'].default_value = 0.4; b.inputs['Specular IOR Level'].default_value = 0.15
        tr, mix = node('BsdfTranslucent'), node('MixShader'); mix.inputs[0].default_value = 0.3 if name == 'fabric' else 0.42; link(mul.outputs[2], tr.inputs[0]); link(b.outputs[0], mix.inputs[1]); link(tr.outputs[0], mix.inputs[2]); surface = mix.outputs[0]
    link(surface, out.inputs[0])

def simple(mat, rough, dark=1.0, leaf=False, glass=False):
    t, node, link = graph(mat); tint, b, out = node('VertexColor'), node('BsdfPrincipled', Roughness=rough), node('OutputMaterial')
    mul = node('Mix', _data_type='RGBA', _blend_type='MULTIPLY'); mul.inputs[0].default_value = 1; mul.inputs[7].default_value = (dark, dark, dark, 1)
    link(tint.outputs[0], mul.inputs[6]); link(mul.outputs[2], b.inputs['Base Color']); surface = b.outputs[0]
    if glass:                                                # coated glazing: dark room behind, clear Fresnel reflection, slight waviness
        b.inputs['IOR'].default_value = 1.75; b.inputs['Coat Weight'].default_value = 0.6; b.inputs['Coat Roughness'].default_value = 0.01
        co, n, bp = node('TexCoord'), node('TexNoise', Scale=0.55, Detail=1.0), node('Bump', Strength=0.05, Distance=0.02); link(co.outputs['Object'], n.inputs[0]); link(n.outputs[0], bp.inputs['Height']); link(bp.outputs[0], b.inputs['Normal'])
    if leaf:
        tr, mix = node('BsdfTranslucent'), node('MixShader'); mix.inputs[0].default_value = 0.4; link(mul.outputs[2], tr.inputs[0]); link(b.outputs[0], mix.inputs[1]); link(tr.outputs[0], mix.inputs[2]); surface = mix.outputs[0]
    link(surface, out.inputs[0])

def window(mat):                                            # insulating glass: slightly wavy outer pane, mirror image of the sky, a real room behind
    t, node, link = graph(mat); tint, rm, em, gl, fr, mix, out = node('VertexColor'), node('Script'), node('Emission'), node('BsdfAnisotropic', Roughness=0.006), node('Fresnel', IOR=1.95), node('MixShader'), node('OutputMaterial')
    import _cycles, hashlib, tempfile                     # compiled by hand, because the bpy wheel lacks the oslquery module
    oso = pathlib.Path(tempfile.gettempdir())/'rooms.oso'
    if not _cycles.osl_compile(str(ROOT/'tools/rooms.osl'), str(oso)): raise SystemExit('rooms.osl did not compile')
    rm.mode = 'INTERNAL'; rm.bytecode = oso.read_text(); rm.bytecode_hash = hashlib.md5(oso.read_bytes()).hexdigest(); rm.inputs.new('NodeSocketColor', 'Tint'); rm.outputs.new('NodeSocketColor', 'Room')
    link(tint.outputs[0], rm.inputs['Tint'])
    # curtains and blinds are light panes: they are lit like cloth instead of showing a room
    sep, light, cloth, inner = node('SeparateColor'), node('Math', _operation='GREATER_THAN'), node('BsdfDiffuse'), node('MixShader'); light.inputs[1].default_value = .16; link(tint.outputs[0], sep.inputs[0]); link(sep.outputs[0], light.inputs[0])
    dim = node('Mix', _data_type='RGBA', _blend_type='MULTIPLY'); dim.inputs[0].default_value = 1; dim.inputs[7].default_value = (.62, .64, .62, 1); link(tint.outputs[0], dim.inputs[6]); link(dim.outputs[2], cloth.inputs[0]); link(rm.outputs['Room'], em.inputs[0]); link(light.outputs[0], inner.inputs[0]); link(em.outputs[0], inner.inputs[1]); link(cloth.outputs[0], inner.inputs[2])
    # every pane bends its reflection a little differently
    geo, n, bp = node('NewGeometry'), node('TexNoise', Scale=.42, Detail=.5), node('Bump', Strength=.16, Distance=.03); link(geo.outputs['Position'], n.inputs[0]); link(n.outputs[0], bp.inputs['Height']); link(bp.outputs[0], gl.inputs['Normal']); link(bp.outputs[0], fr.inputs['Normal'])
    link(fr.outputs[0], mix.inputs[0]); link(inner.outputs[0], mix.inputs[1]); link(gl.outputs[0], mix.inputs[2]); link(mix.outputs[0], out.inputs[0]); mat.cycles.emission_sampling = 'NONE'

def clear(mat):                                             # thin balustrade glass: see-through, reflecting at grazing angles
    t, node, link = graph(mat); a, g, f, mix, out = node('BsdfTransparent'), node('BsdfAnisotropic', Roughness=0.02), node('Fresnel'), node('MixShader'), node('OutputMaterial'); a.inputs[0].default_value = (.93, .96, .955, 1)
    geo, ior = node('NewGeometry'), node('MapRange'); ior.inputs['To Min'].default_value = 1.5; ior.inputs['To Max'].default_value = 1/1.5; link(geo.outputs['Backfacing'], ior.inputs[0]); link(ior.outputs[0], f.inputs[0])      # panes have two sides; the back must not turn into a mirror
    link(f.outputs[0], mix.inputs[0]); link(a.outputs[0], mix.inputs[1]); link(g.outputs[0], mix.inputs[2]); link(mix.outputs[0], out.inputs[0])

def tiled(mat):                                             # beige floor tiles, 30 cm
    t, node, link = graph(mat); uv, br, tint, mul, b, out = node('UVMap'), node('TexBrick', _offset=0), node('VertexColor'), node('Mix', _data_type='RGBA', _blend_type='MULTIPLY'), node('BsdfPrincipled', Roughness=.32), node('OutputMaterial'); mul.inputs[0].default_value = 1
    for k, v in (('Color1', (1, 1, 1, 1)), ('Color2', (.82, .8, .76, 1)), ('Mortar', (.42, .38, .32, 1)), ('Scale', 1), ('Mortar Size', .004), ('Brick Width', .3), ('Row Height', .3)): br.inputs[k].default_value = v
    link(uv.outputs[0], br.inputs[0]); link(tint.outputs[0], mul.inputs[6]); link(br.outputs[0], mul.inputs[7]); link(mul.outputs[2], b.inputs['Base Color']); link(b.outputs[0], out.inputs[0])

def rippled(mat):                                           # polished stainless steel pressed into ripples (shop.box, care.box)
    t, node, link = graph(mat); uv, mp, n1, bump, b, out = node('UVMap'), node('Mapping'), node('TexNoise'), node('Bump', Strength=1.0, Distance=.035), node('BsdfPrincipled', Metallic=1, Roughness=.05), node('OutputMaterial'); mp.inputs['Scale'].default_value = (5.5, 11, 1); n1.inputs['Scale'].default_value = 1; n1.inputs['Detail'].default_value = 1.2; n1.inputs['Distortion'].default_value = .6; b.inputs['Base Color'].default_value = (.78, .78, .77, 1)
    link(uv.outputs[0], mp.inputs[0]); link(mp.outputs[0], n1.inputs[0]); link(n1.outputs[0], bump.inputs['Height']); link(bump.outputs[0], b.inputs['Normal']); link(b.outputs[0], out.inputs[0])

def lamp(mat, colour=None, power=3.2):                                              # lamps: shine, but the light in the rooms comes mainly from area lights
    t, node, link = graph(mat); tint, em, out = node('VertexColor'), node('Emission'), node('OutputMaterial'); em.inputs[1].default_value = power; em.inputs[0].default_value = (*(colour or (1, 1, 1)), 1); colour or link(tint.outputs[0], em.inputs[0]); link(em.outputs[0], out.inputs[0]); mat.cycles.emission_sampling = 'NONE'

def frosted(mat):                                           # etched, slightly green glass: half see-through, half scattering
    t, node, link = graph(mat); tint, a, d, g, m1, m2, out = node('VertexColor'), node('BsdfTransparent'), node('BsdfTranslucent'), node('BsdfAnisotropic', Roughness=0.12), node('MixShader'), node('MixShader'), node('OutputMaterial')
    a.inputs[0].default_value = (.84, .92, .89, 1); link(tint.outputs[0], d.inputs[0]); m1.inputs[0].default_value = .38; m2.inputs[0].default_value = .08; link(a.outputs[0], m1.inputs[1]); link(d.outputs[0], m1.inputs[2]); link(m1.outputs[0], m2.inputs[1]); link(g.outputs[0], m2.inputs[2]); link(m2.outputs[0], out.inputs[0])

def made_floor(mat, kind):
    """Grooved wood panels, terrazzo and oak mosaic, worked out from the UVs in metres like in the viewer."""
    t, node, link = graph(mat); uv, sep, tint, b, out = node('UVMap'), node('SeparateXYZ'), node('VertexColor'), node('BsdfPrincipled', Roughness={'ribs': .5, 'terrazzo': .26, 'parquet': .38}.get(kind, .7)), node('OutputMaterial'); link(uv.outputs[0], sep.inputs[0]); mul = node('Mix', _data_type='RGBA', _blend_type='MULTIPLY'); mul.inputs[0].default_value = 1; link(tint.outputs[0], mul.inputs[6]); ramp = node('MapRange')
    if kind == 'ribs':
        w, s = node('Math', _operation='MULTIPLY'), node('Math', _operation='COSINE'); w.inputs[1].default_value = 2*math.pi/.034; link(sep.outputs[0], w.inputs[0]); link(w.outputs[0], s.inputs[0]); link(s.outputs[0], ramp.inputs[0]); v = (-.9, .2, .42, 1.05); bp = node('Bump', Strength=.6, Distance=.008); link(s.outputs[0], bp.inputs['Height'])
        cd, near = node('CameraData'), node('MapRange'); link(cd.outputs['View Distance'], near.inputs[0]); far = node('Mix', _data_type='FLOAT'); far.inputs[3].default_value = .86; link(near.outputs[0], far.inputs[0]); link(ramp.outputs[0], far.inputs[2])      # farther away the grooves are finer than a pixel
        for k, x in zip(('From Min', 'From Max', 'To Min', 'To Max'), (3.5, 9, 0, 1)): near.inputs[k].default_value = x
        dim = node('Math', _operation='SUBTRACT', _use_clamp=True); dim.inputs[0].default_value = .6; link(near.outputs[0], dim.inputs[1]); link(dim.outputs[0], bp.inputs['Strength']); link(bp.outputs[0], b.inputs['Normal'])
    else:
        vor = node('TexVoronoi', _voronoi_dimensions='2D', Scale=70 if kind == 'terrazzo' else 1.0) if kind == 'terrazzo' else node('TexWhiteNoise', _noise_dimensions='2D')
        if kind == 'terrazzo': link(uv.outputs[0], vor.inputs['Vector']); c = node('SeparateColor'); link(vor.outputs['Color'], c.inputs[0]); link(c.outputs[0], ramp.inputs[0]); v = (0, 1, .72, 1.2)
        else:
            fl, sc = node('VectorMath', _operation='FLOOR'), node('Mapping'); sc.inputs['Scale'].default_value = (1/.022, 1/.16, 1); link(uv.outputs[0], sc.inputs[0]); link(sc.outputs[0], fl.inputs[0]); link(fl.outputs[0], vor.inputs[0]); link(vor.outputs[0], ramp.inputs[0]); v = (0, 1, .78, 1.12)
    for k, x in zip(('From Min', 'From Max', 'To Min', 'To Max'), v): ramp.inputs[k].default_value = x
    c = node('CombineColor'); [link((far if kind == 'ribs' else ramp).outputs[0], c.inputs[i]) for i in range(3)]; link(c.outputs[0], mul.inputs[7]); link(mul.outputs[2], b.inputs['Base Color']); link(b.outputs[0], out.inputs[0])

for m in bpy.data.materials:
    n = m.name.split('.')[0]
    if n in MAN['materials']: pbr(m, n)
    elif n == 'lit' and EVENING: lamp(m, (1, .74, .42), .55)
    elif n in ('glass', 'lit'): window(m)
    elif n in ('clear', 'pane'): clear(m)
    elif n == 'frost': frosted(m)
    elif n == 'ripple': rippled(m)
    elif n == 'tiles': simple(m, .7)
    elif n == 'quarry': tiled(m)
    elif n == 'polished': simple(m, 0.16, 0.9)
    elif n == 'led' and EVENING: 
        lamp(m, (1, .66, .30), 70); t = m.node_tree; em = next(x for x in t.nodes if x.type == 'EMISSION'); v, c, g, k = (t.nodes.new('ShaderNode'+q) for q in ('VertexColor', 'SeparateColor', 'Math', 'MapRange')); g.operation = 'GREATER_THAN'; g.inputs[1].default_value = .15; k.inputs['To Min'].default_value = 5; k.inputs['To Max'].default_value = 70      # strips of diodes really light the letters; deep yellow neon and the lines on the lift are weaker
        for a, b in ((v.outputs[0], c.inputs[0]), (c.outputs[2], g.inputs[0]), (g.outputs[0], k.inputs[0]), (k.outputs[0], em.inputs[1])): t.links.new(a, b)
    elif n == 'led': simple(m, .5, .45)      # switched off by day
    elif n == 'glow': lamp(m)
    elif n == 'plaster': simple(m, 0.8)
    elif n == 'paint': simple(m, 0.42)
    elif n == 'lack': simple(m, 0.38); [setattr(x.inputs[k], 'default_value', v) for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED' for k, v in (('Coat Weight', 1), ('Coat Roughness', .03))]      # car paint under clear lacquer
    elif n in ('ribs', 'terrazzo', 'parquet', 'slats'): made_floor(m, n)
    elif n == 'water': simple(m, 0.04, 0.35)
    elif n in ('leaves', 'plants'): simple(m, 0.6, 1.9 if n == 'leaves' else 0.6, leaf=True)

# From inside, a facade is only its frames: walls seen from behind let light through (the rooms have walls of their own), panes and roof covering go.
for key in {ROOMS[s][1] for s in A.shots if s in ROOMS} - {'R'}:
    thin = {}
    for o in [o for o in bpy.data.objects if o.type == 'MESH' and (o.parent.name if o.name.startswith('Mesh_') and o.parent else o.name).startswith(f'{key} ') and ' innen' not in (o.parent.name if o.parent else '')+o.name]:
        n = o.data.materials[0].name.split('.')[0]
        if n in ('glass', 'lit', 'gravel'): bpy.data.objects.remove(o); continue
        if n not in thin:
            m = thin[n] = o.data.materials[0].copy(); t = m.node_tree; end = next(x for x in t.nodes if x.type == 'OUTPUT_MATERIAL'); src = end.inputs[0].links[0].from_socket; mx, gm, tr = (t.nodes.new('ShaderNode'+k) for k in ('MixShader', 'NewGeometry', 'BsdfTransparent')); t.links.new(gm.outputs['Backfacing'], mx.inputs[0]); t.links.new(src, mx.inputs[1]); t.links.new(tr.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], end.inputs[0])
        if o.data.users == 1 or o.name.startswith(f'{key} '): o.data = o.data.copy(); o.data.materials[0] = thin[n]

# --- foliage: real leaves and needles take the place of the cut-out cards in the GLB
def coloured(name, V, C, rough, dark):
    me = bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co', V.astype(np.float32).ravel()); me.loops.add(len(V)); me.loops.foreach_set('vertex_index', np.arange(len(V), dtype=np.int32))
    me.polygons.add(len(V)//3); me.polygons.foreach_set('loop_start', np.arange(0, len(V), 3, dtype=np.int32)); me.update()
    c = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', C.astype(np.float32).ravel()); me.color_attributes.active_color = c
    m = bpy.data.materials.new(name); simple(m, rough, dark, leaf=True); me.materials.append(m); return me
def needles(clumps, seed, many=95, tint=(.06, .092, .045), flat=.5):
    """A whole pine crown on the clumps of parts.js: shoots with 60 needles each."""
    r = np.random.default_rng(seed); V = []; C = []
    for x, y, z, R in clumps:
        for _ in range(int(many*R)):
            d = r.normal(size=3); d /= np.linalg.norm(d); c = np.array([x, -z, y])+d*np.array([R, R, R*flat])*r.random()**.4; ax = d*.6+r.normal(size=3)*.35+np.array([0, 0, .5]); ax /= np.linalg.norm(ax)
            t = r.random(60); p = c+ax*(t[:, None]-.5)*.42; n = r.normal(size=(60, 3)); n -= ax*(n@ax)[:, None]; n /= np.linalg.norm(n, axis=1)[:, None]; n = n*.8+ax*.6
            L = .11+.07*r.random(60); w = np.cross(n, r.normal(size=(60, 3))); w /= np.linalg.norm(w, axis=1)[:, None]
            V.append(np.stack([p-w*.0045, p+w*.0045, p+n*L[:, None]], 1).reshape(-1, 3)); g = (.7+.6*r.random())*np.array(tint); C.append(np.tile(np.append(g, 1), (180, 1)))
    return coloured('Needles', np.concatenate(V), np.concatenate(C), 0.5, 1.6)
def foliage(name, L, R, twigs, size, tint, seed, squash=1.0):
    """Twigs with nine folded leaves on lumps with centres L and radii R."""
    r = np.random.default_rng(seed); V, C = [], []
    for i in range(twigs):
        k = i % len(R); d = r.normal(size=3); d /= np.linalg.norm(d); c = L[k]+d*np.array([1, 1, squash])*R[k]*r.random()**.33; g = np.array(tint)*r.uniform(.65, 1.35); n = 9
        ax = d*.7+r.normal(size=3)*.5+np.array([0, 0, -.15]); ax /= np.linalg.norm(ax); p = c+ax*(np.linspace(0, size*3.2, n)[:, None]); f = r.normal(size=(n, 3))+ax*.7; f /= np.linalg.norm(f, axis=1)[:, None]
        up = np.array([0, 0, 1.])+r.normal(size=(n, 3))*.45; w = np.cross(f, up); w /= np.linalg.norm(w, axis=1)[:, None]; q = np.cross(w, f); l = r.uniform(.75, 1.3, n)[:, None]*size
        a, b, m1, m2 = p, p+f*l, p+f*l*.42+w*l*.4+q*l*.14, p+f*l*.42-w*l*.4+q*l*.14
        V.append(np.stack([a, m1, b, a, b, m2], 1).reshape(-1, 3)); C.append(np.tile(np.append(g, 1), (6*n, 1)))
    return coloured(name, np.concatenate(V), np.concatenate(C), 0.5, 1.5)
def crown(seed, tint):
    r = np.random.default_rng(seed); L = r.normal(size=(20, 3)); L /= np.linalg.norm(L, axis=1)[:, None]; L = L*np.array([1.3, 1.3, 1.5])*r.uniform(.55, 1, (20, 1))+np.array([0, 0, 4.05]); return foliage('Crown', L, r.uniform(.5, .85, 20), 3000, .085, tint, seed+1)
def spring(seed):
    """A crown in April: bare twigs with small, light leaves."""
    r = np.random.default_rng(seed); V, C = [], []
    def twig(a, b, w0, w1):
        d = b-a; s = np.cross(d, r.normal(size=3)); s /= np.linalg.norm(s); t = np.cross(d, s); t /= np.linalg.norm(t)
        for q in (s, t): V.append(np.array([a-q*w0, a+q*w0, b+q*w1, a-q*w0, b+q*w1, b-q*w1])); C.append(np.tile([.16, .125, .085, 1], (6, 1)))
    tips = []
    for i in range(26):
        z = 2.0+2.5*(i/26); ang = i*2.4+r.random(); reach = 1.45*math.sin(math.pi*(.2+.62*i/26))*r.uniform(.8, 1.1); a = np.array([0, 0, z]); b = a+np.array([math.cos(ang)*reach, math.sin(ang)*reach, reach*1.05+.35]); m = (a+b)/2+r.normal(size=3)*.07; twig(a, m, .022, .015); twig(m, b, .015, .006)
        for _ in range(11):
            f = r.uniform(.3, 1); c = a+(m-a)*2*f if f < .5 else m+(b-m)*(2*f-1); e = c+(b-a)/np.linalg.norm(b-a)*r.uniform(.25, .6)+r.normal(size=3)*.2; twig(c, e, .006, .003); tips += [c+(e-c)*.6, e]
    leaf = foliage('tmp', np.array(tips), np.full(len(tips), .05), 700, .03, (.30, .34, .10), seed+1); n = len(leaf.vertices); v = np.empty(3*n, np.float32); leaf.vertices.foreach_get('co', v); V.append(v.reshape(-1, 3)); C.append(np.tile([.30, .34, .10, 1], (n, 1)))
    return coloured('Spring', np.concatenate(V).astype(np.float32), np.concatenate(C).astype(np.float32), 0.6, 1.0)
TINT = [(.105, .15, .04), (.14, .18, .045), (.085, .125, .042)]; made = {}
def replacement(kind, k):
    if (kind, k) not in made:
        if kind == 'crown': made[kind, k] = crown(4+k, TINT[k%3])
        elif kind == 'spread': r = np.random.default_rng(k+50); L = r.normal(size=(34, 3)); L /= np.linalg.norm(L, axis=1)[:, None]; made[kind, k] = foliage('Spread', L*np.array([3.0, 3.0, 2.5])*r.uniform(.5, 1, (34, 1))+np.array([0, 0, 6.2]), r.uniform(.9, 1.35, 34), 9000, .10, (.075, .105, .045), k+51)
        elif kind == 'pinetree': made[kind, k] = needles(json.loads((ROOT/'model/pines.json').read_text())[k%2], 8+k)
        elif kind == 'cedar': made[kind, k] = needles(json.loads((ROOT/'model/pines.json').read_text())[2+k%2], 18+k, 130, (.075, .098, .075), .28)
        elif kind == 'shrub': r = np.random.default_rng(k); made[kind, k] = foliage('Shrub', np.column_stack([r.uniform(-.65, .65, 6), r.uniform(-.65, .65, 6), r.uniform(.5, 1.2, 6)]), np.full(6, .62), 1000, .06, TINT[k%3], k)
        else: made[kind, k] = foliage('Hedge', np.array([[x, y, z] for x in (-.3, 0, .3) for y in (-.18, .18) for z in (.2, .45)]), np.full(12, .24), 900, .028, (.10, .035, .04), k)
    return made[kind, k]
kinds = {}
for o in list(bpy.data.objects):
    if o.type != 'MESH' or not o.data.materials or not o.data.materials[0]: continue
    mat = o.data.materials[0].name.split('.')[0]
    if mat == 'leaves':
        if o.data not in kinds:
            n = len(o.data.polygons); z = max(v.co.z for v in o.data.vertices); kind = 'spread' if 8 < z < 10.8 else 'cedar' if 9 < z < 12.9 else 'pinetree' if z > 9 else 'crown' if z > 4 else 'shrub' if z > 1.2 else 'hedge'; kinds[o.data] = replacement(kind, sum(1 for q in kinds.values() if q.name.split('.')[0] == {'pinetree': 'Needles', 'cedar': 'Needles', 'crown': 'Crown', 'shrub': 'Shrub', 'hedge': 'Hedge'}[kind]))
        o.data = kinds[o.data]
    elif mat == 'plants' and 'Umland' not in o.name and not any(w in (o.parent.name if o.parent else '') for w in ('OpenSpace', 'innen')): bpy.data.objects.remove(o)      # dark cores, only needed in the viewer

# --- low, slanting sun and a clear evening sky
sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN')); scene.collection.objects.link(sun)
sun.data.energy, sun.data.angle, sun.data.color = 5.2, math.radians(0.6), (1, 0.89, 0.74)
world = scene.world = bpy.data.worlds.new('Sky'); world.use_nodes = True; wt = world.node_tree; wt.nodes.clear()
env, spin, co, bg, wo = (wt.nodes.new('ShaderNode'+k) for k in ('TexEnvironment', 'Mapping', 'TexCoord', 'Background', 'OutputWorld'))
import cv2
def sky_image():
    """Poly Haven's photographed sky without its sun disc; the sun lamp gives the direct light. Returns the image and the sun's azimuth in it."""
    src, dst = ROOT/'textures/src/sky/sky_8k.hdr', ROOT/'textures/full/sky.hdr'; h = cv2.imread(str(src), -1); L = cv2.GaussianBlur(cv2.resize(h.sum(2), (1024, 512), interpolation=cv2.INTER_AREA), (0, 0), 2); x = L.argmax() % 1024
    dst = dst.with_name('sky4k.hdr')
    if not dst.exists(): cv2.imwrite(str(dst), cv2.resize(np.minimum(h, 5.0), (4096, 2048), interpolation=cv2.INTER_AREA))
    del h
    return bpy.data.images.load(str(dst)), -(((x+.5)/1024)-.5)*2*math.pi
env.image, SUN_AT = sky_image(); SKY = 0.85
wt.links.new(co.outputs['Generated'], spin.inputs[0]); wt.links.new(spin.outputs[0], env.inputs[0]); path, more = (wt.nodes.new('ShaderNode'+k) for k in ("LightPath", "Mix")); more.data_type = 'RGBA'; more.blend_type = 'MULTIPLY'; more.inputs[0].default_value = 1; seen = wt.nodes.new('ShaderNodeCombineColor')
for i, (a, b) in enumerate(((1, 2.05), (1, 2.0), (1, 1.85))):      # the sky seen directly and in mirrors is exposed as in a photograph, its light on the scene stays physical
    m = wt.nodes.new('ShaderNodeMapRange'); m.inputs['To Min'].default_value = b; m.inputs['To Max'].default_value = a; wt.links.new(path.outputs['Is Diffuse Ray'], m.inputs[0]); wt.links.new(m.outputs[0], seen.inputs[i])
wt.links.new(env.outputs[0], more.inputs[6]); wt.links.new(seen.outputs[0], more.inputs[7]); wt.links.new(more.outputs[2], bg.inputs[0]); wt.links.new(bg.outputs[0], wo.inputs[0]); bg.inputs[1].default_value = SKY
if DUSK:      # the sunset of the viewer, measured on the user's photograph (tools/make_dusk.py); the sun went down in its middle column
    env.image = bpy.data.images.load(str(ROOT/'textures/src/sky/dusk.png')); SUN_AT = 0; SKY = .62
elif EVENING: wt.links.remove(bg.inputs[0].links[0]); bg.inputs[0].default_value = (.16, .27, .62, 1); SKY = .11

def light(azimuth, elevation):
    az, el = math.radians(azimuth), math.radians(elevation); spin.inputs['Rotation'].default_value[2] = SUN_AT-(math.pi/2-az); w = min(1, max(0, (elevation-18)/30)); sun.data.color = (1, .84+.12*w, .66+.25*w); sun.data.energy = 4.2+1.2*w
    sun.rotation_euler = Vector((math.sin(az)*math.cos(el), math.cos(az)*math.cos(el), math.sin(el))).to_track_quat('Z', 'Y').to_euler()

def area(at, w, d, power, colour):
    l = bpy.data.lights.new('Panel', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = w, d; l.energy = power; l.color = colour; o = bpy.data.objects.new('Panel', l); scene.collection.objects.link(o); o.location = at; o.visible_camera = o.visible_glossy = False; return o

def lamps(name):
    """The foyer has large light panels; area lights stand in for them."""
    out = []
    if name == 'lobby':
        for u, d in ((20.5, 3.2), (21.7, 5.4), (21.5, 7.6), (30, 3.8), (31.7, 6.6), (12, 6), (28, 12), (18, 14)):
            l = bpy.data.lights.new('Panel', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = 6, 1; l.energy = 300; l.color = (1, .95, .88); o = bpy.data.objects.new('Panel', l); scene.collection.objects.link(o)
            o.location = (-102.89+.92365*u+.38324*d, 17.24-.38324*u+.92365*d, 6.55); o.rotation_euler = (0, 0, -.393); o.visible_camera = o.visible_glossy = False; out.append(o)
    if name in ('hall', 'counters'):
        for x, y, z, w in ((-50, -30, .2, 8), (-41, -22, .2, 7), (-40, -31, 1.8, 6), (-33, -22, .1, 6), (-29, -31.5, -1.85, 6), (-33, -38, -1.85, 6), (-37, -44, -1.85, 6), (-44, -44, -1.85, 6), (-24.5, -25, -1.85, 5)): out.append(area((x, y, z), w, w, 42*w, (1, .87, .7)))
    for key, edge, rows in ([ROOMS[name][1:3]+(ROOMS[name][6],)] if name in ROOMS else [ROOMS['liv_hill'][1:3]+(ROOMS['liv_hill'][6]+([(3, 31, 4, 30, 3.45, 4, 4, 55)] if name == 'liv_night' else []),)] if name in ('liv', 'liv_night') else []):
        q = framed(key, edge)
        for s0, s1, d0, d1, z, n, m, watt in rows:
            for i in range(n):
                for j in range(m): out.append(area(q(s0+(s1-s0)*(i+.5)/n, d0+(d1-d0)*(j+.5)/m, z), (s1-s0)/n*.6, max(1, (d1-d0)/m*.6), watt, (1, .95, .87)))
    if name == 'liv_night':      # lamps under the jets, light over the doors, the two lamps on the axis; colours and power are estimates
        def bulb(at, power, colour, size=.05): l = bpy.data.lights.new('Bulb', 'POINT'); l.energy = power; l.color = colour; l.shadow_soft_size = size; o = bpy.data.objects.new('Bulb', l); scene.collection.objects.link(o); o.location = at; o.visible_camera = o.visible_glossy = False; out.append(o)
        for x, y in ((36.35, 71.1), (37.2, 68.3), (38.95, 66.9), (40.7, 66.3), (42.5, 66.7), (44.1, 67.35), (45.4, 68.15)): bulb((x+.16, y-.1, .52), 5, (.62, .95, .86)); bulb((x-.16, y+.1, .52), 5, (.62, .95, .86))
        for x, y in ((12, 13), (17.5, 26), (23, 39)): bulb((x, y, 4.35), 160, (1, .82, .6), .15)
    if name in ('openspace', 'cafe', 'osyard'):
        for s in range(66, 132, 7):
            for d in (3.4, 20.2): out.append(area((-106.75+.3771*s+.9262*d, 250.2+.9262*s-.3771*d, 3.36), 5, 4, 120, (1, .95, .88)))
            out.append(area((-106.75+.3771*s+.9262*11.8, 250.2+.9262*s-.3771*11.8, 10), 5, 5, 60, (.55, .4, 1)))
    return out

def mist(name):
    if name not in MIST: return None
    dens, c, size = MIST[name]; bpy.ops.mesh.primitive_cube_add(size=1, location=c); o = bpy.context.object; o.scale = size; m = bpy.data.materials.new('mist'); o.data.materials.append(m)
    t, node, link = graph(m); v, out = node('VolumeScatter', Density=dens, Anisotropy=0.55), node('OutputMaterial'); v.inputs['Color'].default_value = (1, .97, .93, 1); link(v.outputs[0], out.inputs['Volume']); return o

def blades(cam, radius):
    """Real grass blades on the lawns close to the camera."""
    V, F = [], []
    for src in [o for o in bpy.data.objects if o.name.startswith(('Gelände grass', 'Mensa grass', 'Brunnen grass', 'Straße Läden grass'))]: b = len(V); V += [src.matrix_world @ v.co for v in src.data.vertices]; F += [[b+i for i in p.vertices] for p in src.data.polygons]
    tree = BVHTree.FromPolygons(V, F)
    r = np.random.default_rng(3); n = 520000; q = radius*r.random(n)**0.62; a = r.random(n)*2*np.pi; pts = []
    for x, y in zip(cam[0]+q*np.cos(a), cam[1]+q*np.sin(a)):
        hit = tree.ray_cast(Vector((x, y, 30)), Vector((0, 0, -1)))
        if hit[0]: pts.append(hit[0][:])
    if not pts: return None
    p = np.array(pts, np.float32); n = len(p); a = r.random(n)*2*np.pi; d = np.linalg.norm(p[:, :2]-np.array(cam[:2]), axis=1)
    w = (0.0022+0.00022*d)*(0.7+0.6*r.random(n)); h = 0.035+0.04*r.random(n); lean = r.normal(0, 0.022, (n, 2)); s = np.stack([np.cos(a)*w, np.sin(a)*w, 0*w], 1)
    v = np.stack([p-s, p+s, p+np.column_stack([lean, h])], 1).reshape(-1, 3).astype(np.float32)
    me = bpy.data.meshes.new('Blades'); me.vertices.add(3*n); me.vertices.foreach_set('co', v.ravel()); me.loops.add(3*n); me.loops.foreach_set('vertex_index', np.arange(3*n, dtype=np.int32))
    me.polygons.add(n); me.polygons.foreach_set('loop_start', np.arange(0, 3*n, 3, dtype=np.int32)); me.update()
    c = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); g = (0.7+0.6*r.random(n))[:, None]; col = np.concatenate([np.array([.105, .165, .042])*g, np.ones((n, 1))], 1)
    c.data.foreach_set('color', np.repeat(col, 3, 0).astype(np.float32).ravel()); me.color_attributes.active_color = c
    mat = bpy.data.materials.new('blades'); simple(mat, 0.55, leaf=True); me.materials.append(mat); ob = bpy.data.objects.new('Blades', me); scene.collection.objects.link(ob); return ob

# --- renderer
scene.render.engine = 'CYCLES'; cy = scene.cycles; cy.shading_system = True; cy.samples = A.samples; cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.04
cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.max_bounces, cy.diffuse_bounces, cy.glossy_bounces, cy.transmission_bounces = 6, 3, 3, 3; cy.sample_clamp_indirect = 6; cy.volume_bounces = 1; cy.transparent_max_bounces = 24
scene.render.use_persistent_data = False; scene.render.use_simplify = True; cy.texture_limit_render = A.texture; scene.render.resolution_x, scene.render.resolution_y = A.width, round(A.width*9/16)
view = scene.view_settings; look = 'AgX - High Contrast'
cam = scene.camera = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera')); scene.collection.objects.link(cam); cam.data.clip_end = 6000
fog = bpy.data.materials.new('distance'); t, node, link = graph(fog); cd, em, o, dv = node('CameraData'), node('Emission'), node('OutputMaterial'), node('Math', _operation='DIVIDE'); dv.inputs[1].default_value = 1500
link(cd.outputs['View Distance'], dv.inputs[0]); link(dv.outputs[0], em.inputs[0]); link(em.outputs[0], o.inputs[0])
layer = scene.view_layers[0]; out = ROOT/'render'; out.mkdir(exist_ok=True)

def shoot(path, depth, lift=0):
    im = scene.render.image_settings; im.file_format, im.color_mode, im.color_depth = 'PNG', 'BW' if depth else 'RGB', '16'
    layer.material_override = fog if depth else None; cy.samples = 4 if depth else A.samples; cy.use_denoising = not depth; bg.inputs[1].default_value = 0 if depth else SKY; sun.hide_render = depth or EVENING
    view.view_transform = 'Raw' if depth else 'AgX'; view.look = 'None' if depth else look; view.exposure = 0 if depth else 0.34+lift
    scene.render.filepath = str(path); bpy.ops.render.render(write_still=True)

import cv2
for name in A.shots or [k for k in SHOTS if k not in SHIFT]:
    pos, target, lens, stop, grass = SHOTS[name]; light(*(MORNING | {'forum_evening': (317, 3)}).get(name, (A.azimuth, A.sun))); cam.location = pos; aim = Vector(target)-Vector(pos); cam.rotation_euler = aim.to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = lens
    cam.data.shift_x, cam.data.shift_y = SHIFT[name][5:7] if name in SHIFT else (0, 0)
    if name in ROLL: cam.rotation_euler = (cam.rotation_euler.to_matrix() @ Matrix.Rotation(ROLL[name][0], 3, 'Z')).to_euler()
    scene.render.resolution_y = round(A.width*ROLL[name][1]) if name in ROLL else round(A.width*SHIFT[name][7]) if name in SHIFT else round(A.width*9/16)
    cam.data.dof.use_dof = stop > 0; cam.data.dof.focus_distance = aim.length; cam.data.dof.aperture_fstop = stop or 8
    swap = [o for o in bpy.data.objects if o.type == 'MESH' and o.data.name.startswith('Crown')] if name in SPRING else []; keep = [o.data for o in swap]; bare = {d: spring(40+i) for i, d in enumerate(dict.fromkeys(keep))}
    for o in swap: o.data = bare[o.data]
    extra = blades(pos, grass) if grass else None; fogbox = mist(name); extra_l = lamps(name)
    shoot(out/f'{name}_raw.png', False, EXPOSURE.get(name, 0))
    if fogbox: bpy.data.objects.remove(fogbox)
    for o in extra_l: bpy.data.objects.remove(o)
    if name not in ROOMS: shoot(out/f'{name}_z.png', True)      # rooms need no aerial perspective
    if extra: bpy.data.objects.remove(extra)
    for o, d in zip(swap, keep): o.data = d
    # aerial perspective: distant surfaces fade towards the warm light of the sky
    c = cv2.imread(str(out/f'{name}_raw.png'), -1).astype(np.float32)/65535; z = np.zeros(c.shape[:2], np.float32) if name in ROOMS else cv2.imread(str(out/f'{name}_z.png'), -1).astype(np.float32)/65535*1500
    f = np.where(z > 1, 1-np.exp(-np.maximum(z-40, 0)/2100), 0)[..., None]; c = c*(1-f)+np.array([0.10, 0.14, 0.25] if name in NIGHT else [0.74, 0.83, 0.93], np.float32)[::-1 if name in NIGHT else 1]*f
    glow = cv2.GaussianBlur(np.clip(c-0.82, 0, 1), (0, 0), A.width/90); c = np.clip(c+0.5*glow, 0, 1)
    cv2.imwrite(str(out/f'{name}.jpg'), (c*255+0.5).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 93])
    for s in ('raw', 'z'): (out/f'{name}_{s}.png').unlink(missing_ok=True)
    print('SHOT', name, flush=True)
