"""Path-traced stills with Blender Cycles.

Run: python tools/render_cycles.py [shot ...] [--samples 96] [--width 1920] [--sun 26]
Needs the bpy package (pip install bpy) or: blender -b -P tools/render_cycles.py -- plaza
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
    'gravity':  ((-33, -31, 9), (-77, 15, 12.2), 27, 0, 0),
    'gravity_w': ((-119.5, -31, 1.8), (-93, 34, 16.5), 24, 0, 0),
    'flags':    ((-187, -52, 1.6), (-139, -65, 3.4), 28, 8, 0),
    'steps':    ((-91, -127.5, 0.55), (-79.8, -103, 1.35), 24, 8, 0),
    'tunnel':   ((-68.5, -147.0, -2.55), (-49.5, -166.2, -2.95), 23, 0, 0),
    'aerial':   ((82, -190, 105), (-38, 4, 4), 31, 0, 0),
    'lobby':    ((-71.6, 6.4, 1.65), (-61.2, 23.4, 2.5), 20, 0, 0),
    'flag_detail': ((-141.5, -70.5, 3.2), (-130.9, -73.2, 5.0), 34, 5.6, 0),
}
EXPOSURE = {'lobby': 0.95}
MORNING = {'gravity': (128, 24), 'lobby': (150, 24)}      # azimuth and height of the sun where the evening light would leave the subject in shade
# thin mist: density per metre and the box (centre, size) it fills; small boxes leave the rest of the scene clear
MIST = {'tunnel': (0.009, (-52, -163, 1), (60, 60, 14)), 'lobby': (0.012, (-76, 16, 4.1), (75, 75, 7.6)), 'plaza': (0.002, (-20, 5, 14), (130, 130, 30)), 'axis': (0.0022, (10, 15, 16), (150, 150, 34)),
        'terrace': (0.004, (-20, 0, 8), (70, 70, 18)), 'steps': (0.0018, (-80, -100, 9), (120, 120, 24)), 'flags': (0.0016, (-150, -60, 12), (150, 150, 30)), 'gravity': (0.0016, (-55, -5, 15), (140, 140, 36)), 'gravity_w': (0.002, (-105, 0, 14), (120, 120, 34))}
ap = argparse.ArgumentParser(); ap.add_argument('shots', nargs='*'); ap.add_argument('--samples', type=int, default=96)
ap.add_argument('--width', type=int, default=1920); ap.add_argument('--sun', type=float, default=26); ap.add_argument('--azimuth', type=float, default=218)
A = ap.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:])
MAN = json.loads((ROOT/'textures/manifest.json').read_text())

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ROOT/'model/bildungscampus-heilbronn.glb'))
scene = bpy.context.scene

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

def pbr(mat, name):
    """Base colour x tint, roughness, normal map and height (bump), all scaled to real size."""
    info = MAN['materials'][name]; t, node, link = graph(mat)
    uv, mp = node('UVMap'), node('Mapping'); mp.inputs['Scale'].default_value = [1/info['size']]*3; link(uv.outputs[0], mp.inputs[0])
    tex = {}
    for k, f, data in (('diff', 'diff.jpg', False), ('rough', 'rough.jpg', True), ('nor', 'nor_gl.jpg', True), ('disp', 'disp.png', True)):
        tex[k] = node('TexImage', _image=image(name, f, data)); link(mp.outputs[0], tex[k].inputs[0])
    tint, mul = node('VertexColor'), node('Mix', _data_type='RGBA', _blend_type='MULTIPLY'); mul.inputs[0].default_value = 1
    link(tex['diff'].outputs[0], mul.inputs[6]); link(tint.outputs[0], mul.inputs[7])
    dg = 1.6 if name in ('flag', 'fabric') else 1
    nm, bump = node('NormalMap', Strength=0.8*dg), node('Bump', Strength=0.35, Distance=info['height'])      # the height map only adds the fine relief on top
    link(tex['nor'].outputs[0], nm.inputs['Color']); link(tex['disp'].outputs[0], bump.inputs['Height']); link(nm.outputs[0], bump.inputs['Normal'])
    b, out = node('BsdfPrincipled'), node('OutputMaterial'); link(mul.outputs[2], b.inputs['Base Color']); link(tex['rough'].outputs[0], b.inputs['Roughness']); normal = bump.outputs[0]
    if name in ('concrete', 'stone', 'steel', 'wood', 'brick'): normal = rounded(node, link, normal, 0.004 if name in ('steel', 'wood') else 0.009)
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

def clear(mat):                                             # thin balustrade glass: see-through, reflecting at grazing angles
    t, node, link = graph(mat); a, g, f, mix, out = node('BsdfTransparent'), node('BsdfAnisotropic', Roughness=0.02), node('Fresnel'), node('MixShader'), node('OutputMaterial'); a.inputs[0].default_value = (.93, .96, .955, 1)
    geo, ior = node('NewGeometry'), node('MapRange'); ior.inputs['To Min'].default_value = 1.5; ior.inputs['To Max'].default_value = 1/1.5; link(geo.outputs['Backfacing'], ior.inputs[0]); link(ior.outputs[0], f.inputs[0])      # panes have two sides; the back must not turn into a mirror
    link(f.outputs[0], mix.inputs[0]); link(a.outputs[0], mix.inputs[1]); link(g.outputs[0], mix.inputs[2]); link(mix.outputs[0], out.inputs[0])

for m in bpy.data.materials:
    n = m.name.split('.')[0]
    if n in MAN['materials']: pbr(m, n)
    elif n in ('glass', 'lit'): simple(m, 0.03, 0.16 if n == 'glass' else 0.24, glass=True)
    elif n in ('clear', 'pane'): clear(m)
    elif n == 'paint': simple(m, 0.42)
    elif n == 'water': simple(m, 0.04, 0.35)
    elif n in ('leaves', 'plants'): simple(m, 0.6, 1.9 if n == 'leaves' else 0.6, leaf=True)

# --- trees: the crowns in the GLB stand in for these
stand = next(o for o in bpy.data.objects if o.type == 'MESH' and any(s.material and s.material.name.startswith('leaves') for s in o.material_slots)).data
def needles():
    """One pine clump: about 260 shoots with 70 needles each, in the space of one crown lump (unit scale of the GLB crown)."""
    r = np.random.default_rng(8); V = []; C = []
    for _ in range(260):
        d = r.normal(size=3); d /= np.linalg.norm(d); c = np.array([0, 0, 4.1])+d*np.array([1.75, 1.75, 1.35])*r.random()**0.4; ax = d*0.6+r.normal(size=3)*0.35+np.array([0, 0, .5]); ax /= np.linalg.norm(ax)
        t = r.random(70); p = c+ax*(t[:, None]-.5)*.62; n = r.normal(size=(70, 3)); n -= ax*(n@ax)[:, None]; n /= np.linalg.norm(n, axis=1)[:, None]; n = n*.8+ax*.6
        L = .26+.14*r.random(70); w = np.cross(n, r.normal(size=(70, 3))); w /= np.linalg.norm(w, axis=1)[:, None]
        V.append(np.stack([p-w*.0075, p+w*.0075, p+n*L[:, None]], 1).reshape(-1, 3)); g = (.7+.6*r.random())*np.array([.055, .095, .04]); C.append(np.tile(np.append(g, 1), (210, 1)))
    V, C = np.concatenate(V), np.concatenate(C); me = bpy.data.meshes.new('Needles'); me.from_pydata(V.tolist(), [], np.arange(len(V)).reshape(-1, 3).tolist())
    c = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', C.astype(np.float32).ravel()); me.color_attributes.active_color = c
    m = bpy.data.materials.new('needles'); simple(m, 0.5, 1.6, leaf=True); me.materials.append(m); return me
def broadleaf():
    """One crown: 2600 twigs on overlapping lumps, 9 folded leaves each, in the space of the GLB crown (unit scale)."""
    r = np.random.default_rng(4); L = r.normal(size=(17, 3)); L /= np.linalg.norm(L, axis=1)[:, None]; L = L*np.array([1.2, 1.2, 1.5])*r.uniform(.55, 1, (17, 1))+np.array([0, 0, 4.05]); R = r.uniform(.5, .85, 17); V, C = [], []
    for i in range(2600):
        k = i % 17; d = r.normal(size=3); d /= np.linalg.norm(d); c = L[k]+d*R[k]*r.random()**.33; g = np.array([.115, .2, .038])*r.uniform(.65, 1.35); n = 9
        ax = d*.7+r.normal(size=3)*.5+np.array([0, 0, -.15]); ax /= np.linalg.norm(ax); p = c+ax*(np.linspace(0, .3, n)[:, None]); f = r.normal(size=(n, 3))+ax*.7; f /= np.linalg.norm(f, axis=1)[:, None]
        up = np.array([0, 0, 1.])+r.normal(size=(n, 3))*.45; w = np.cross(f, up); w /= np.linalg.norm(w, axis=1)[:, None]; q = np.cross(w, f); l = r.uniform(.07, .12, n)[:, None]
        a, b, m1, m2, e = p, p+f*l, p+f*l*.42+w*l*.4+q*l*.14, p+f*l*.42-w*l*.4+q*l*.14, p+f*l*.45
        V.append(np.stack([a, m1, b, a, b, m2], 1).reshape(-1, 3)); C.append(np.tile(np.append(g, 1), (6*n, 1)))
    V, C = np.concatenate(V), np.concatenate(C); me = bpy.data.meshes.new('Crown'); me.from_pydata(V.tolist(), [], np.arange(len(V)).reshape(-1, 3).tolist())
    c = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', C.astype(np.float32).ravel()); me.color_attributes.active_color = c
    m = bpy.data.materials.new('crown'); simple(m, 0.5, 1.5, leaf=True); me.materials.append(m); return me
pine, crown = needles(), broadleaf()
for o in [o for o in bpy.data.objects if o.data == stand]:
    sc = o.matrix_world.to_scale(); o.data = pine if sc[2] < 0.8*sc[0] else crown
for i, (x, y, s, z) in enumerate(json.loads((ROOT/'model/scrub.json').read_text())):
    o = bpy.data.objects.new('Scrub', crown); o.matrix_world = Matrix.LocRotScale(Vector((x, y, z)), Euler((0, 0, i*2.4)), Vector((s, s, s))); scene.collection.objects.link(o)
for o in [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('Bäume')]: bpy.data.objects.remove(o)      # solid cores, only needed in the viewer

# --- low, slanting sun and a clear evening sky
sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN')); scene.collection.objects.link(sun)
sun.data.energy, sun.data.angle, sun.data.color = 5.2, math.radians(0.6), (1, 0.80, 0.58)
world = scene.world = bpy.data.worlds.new('Sky'); world.use_nodes = True; wt = world.node_tree; wt.nodes.clear()
sky, bg, wo = wt.nodes.new('ShaderNodeTexSky'), wt.nodes.new('ShaderNodeBackground'), wt.nodes.new('ShaderNodeOutputWorld')
sky.sky_type = 'MULTIPLE_SCATTERING'; sky.sun_disc = False
bg.inputs[1].default_value = 0.085; wt.links.new(sky.outputs[0], bg.inputs[0]); wt.links.new(bg.outputs[0], wo.inputs[0])

# --- land beyond the mapped base
x0, x1, y0, y1 = json.loads((ROOT/'data/campus.json').read_text())['base']; R = 4500; me = bpy.data.meshes.new('Far')      # a frame around the base, which has streets below zero
me.from_pydata([(-R, -R, -.05), (R, -R, -.05), (R, R, -.05), (-R, R, -.05), (x0, y0, -.05), (x1, y0, -.05), (x1, y1, -.05), (x0, y1, -.05)], [], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
far = bpy.data.objects.new('Far', me); scene.collection.objects.link(far); m = bpy.data.materials.new('far'); far.data.materials.append(m)
t, node, link = graph(m); b, o = node('BsdfPrincipled', Roughness=0.95), node('OutputMaterial'); b.inputs['Base Color'].default_value = (0.30, 0.29, 0.20, 1); link(b.outputs[0], o.inputs[0])

def light(azimuth, elevation):
    az, el = math.radians(azimuth), math.radians(elevation); sky.sun_elevation, sky.sun_rotation = el, az
    sun.rotation_euler = Vector((math.sin(az)*math.cos(el), math.cos(az)*math.cos(el), math.sin(el))).to_track_quat('Z', 'Y').to_euler()

def mist(name):
    if name not in MIST: return None
    dens, c, size = MIST[name]; bpy.ops.mesh.primitive_cube_add(size=1, location=c); o = bpy.context.object; o.scale = size; m = bpy.data.materials.new('mist'); o.data.materials.append(m)
    t, node, link = graph(m); v, out = node('VolumeScatter', Density=dens, Anisotropy=0.55), node('OutputMaterial'); v.inputs['Color'].default_value = (1, .97, .93, 1); link(v.outputs[0], out.inputs['Volume']); return o

def blades(cam, radius):
    """Real grass blades on the lawns close to the camera."""
    src = next(o for o in bpy.data.objects if o.name.startswith('Gelände grass')); mw = src.matrix_world
    tree = BVHTree.FromPolygons([mw @ v.co for v in src.data.vertices], [p.vertices[:] for p in src.data.polygons])
    r = np.random.default_rng(3); n = 520000; q = radius*r.random(n)**0.62; a = r.random(n)*2*np.pi; pts = []
    for x, y in zip(cam[0]+q*np.cos(a), cam[1]+q*np.sin(a)):
        hit = tree.ray_cast(Vector((x, y, 30)), Vector((0, 0, -1)))
        if hit[0]: pts.append(hit[0][:])
    p = np.array(pts, np.float32); n = len(p); a = r.random(n)*2*np.pi; d = np.linalg.norm(p[:, :2]-np.array(cam[:2]), axis=1)
    w = (0.0022+0.00022*d)*(0.7+0.6*r.random(n)); h = 0.035+0.04*r.random(n); lean = r.normal(0, 0.022, (n, 2)); s = np.stack([np.cos(a)*w, np.sin(a)*w, 0*w], 1)
    v = np.stack([p-s, p+s, p+np.column_stack([lean, h])], 1).reshape(-1, 3).astype(np.float32)
    me = bpy.data.meshes.new('Blades'); me.vertices.add(3*n); me.vertices.foreach_set('co', v.ravel()); me.loops.add(3*n); me.loops.foreach_set('vertex_index', np.arange(3*n, dtype=np.int32))
    me.polygons.add(n); me.polygons.foreach_set('loop_start', np.arange(0, 3*n, 3, dtype=np.int32)); me.update()
    c = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); g = (0.7+0.6*r.random(n))[:, None]; col = np.concatenate([np.array([.155, .235, .055])*g, np.ones((n, 1))], 1)
    c.data.foreach_set('color', np.repeat(col, 3, 0).astype(np.float32).ravel()); me.color_attributes.active_color = c
    mat = bpy.data.materials.new('blades'); simple(mat, 0.55, leaf=True); me.materials.append(mat); ob = bpy.data.objects.new('Blades', me); scene.collection.objects.link(ob); return ob

# --- renderer
scene.render.engine = 'CYCLES'; cy = scene.cycles; cy.samples = A.samples; cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.04
cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.max_bounces, cy.diffuse_bounces, cy.glossy_bounces, cy.transmission_bounces = 6, 3, 3, 3; cy.sample_clamp_indirect = 6; cy.volume_bounces = 1; cy.transparent_max_bounces = 24
scene.render.use_persistent_data = True; scene.render.resolution_x, scene.render.resolution_y = A.width, round(A.width*9/16)
view = scene.view_settings; look = 'AgX - Medium High Contrast'
cam = scene.camera = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera')); scene.collection.objects.link(cam); cam.data.clip_end = 6000
fog = bpy.data.materials.new('distance'); t, node, link = graph(fog); cd, em, o, dv = node('CameraData'), node('Emission'), node('OutputMaterial'), node('Math', _operation='DIVIDE'); dv.inputs[1].default_value = 1500
link(cd.outputs['View Distance'], dv.inputs[0]); link(dv.outputs[0], em.inputs[0]); link(em.outputs[0], o.inputs[0])
layer = scene.view_layers[0]; out = ROOT/'render'; out.mkdir(exist_ok=True)

def shoot(path, depth, lift=0):
    im = scene.render.image_settings; im.file_format, im.color_mode, im.color_depth = 'PNG', 'BW' if depth else 'RGB', '16'
    layer.material_override = fog if depth else None; cy.samples = 4 if depth else A.samples; cy.use_denoising = not depth; bg.inputs[1].default_value = 0 if depth else 0.085; sun.hide_render = depth
    view.view_transform = 'Raw' if depth else 'AgX'; view.look = 'None' if depth else look; view.exposure = 0 if depth else 0.15+lift
    scene.render.filepath = str(path); bpy.ops.render.render(write_still=True)

import cv2
for name in A.shots or SHOTS:
    pos, target, lens, stop, grass = SHOTS[name]; light(*MORNING.get(name, (A.azimuth, A.sun))); cam.location = pos; aim = Vector(target)-Vector(pos); cam.rotation_euler = aim.to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = lens
    cam.data.dof.use_dof = stop > 0; cam.data.dof.focus_distance = aim.length; cam.data.dof.aperture_fstop = stop or 8
    extra = blades(pos, grass) if grass else None; fogbox = mist(name)
    shoot(out/f'{name}_raw.png', False, EXPOSURE.get(name, 0))
    if fogbox: bpy.data.objects.remove(fogbox)
    shoot(out/f'{name}_z.png', True)
    if extra: bpy.data.objects.remove(extra)
    # aerial perspective: distant surfaces fade towards the warm light of the sky
    c = cv2.imread(str(out/f'{name}_raw.png'), -1).astype(np.float32)/65535; z = cv2.imread(str(out/f'{name}_z.png'), -1).astype(np.float32)/65535*1500
    f = np.where(z > 1, 1-np.exp(-np.maximum(z-40, 0)/2100), 0)[..., None]; c = c*(1-f)+np.array([0.74, 0.83, 0.93], np.float32)*f
    glow = cv2.GaussianBlur(np.clip(c-0.82, 0, 1), (0, 0), A.width/90); c = np.clip(c+0.5*glow, 0, 1)
    cv2.imwrite(str(out/f'{name}.jpg'), (c*255+0.5).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 93])
    for s in ('raw', 'z'): (out/f'{name}_{s}.png').unlink()
    print('SHOT', name, flush=True)
