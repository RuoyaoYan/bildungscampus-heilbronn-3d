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
}
MORNING = {'gravity': (128, 24)}      # azimuth and height of the sun where the evening light would leave the subject in shade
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

def pbr(mat, name):
    """Base colour x tint, roughness, normal map and height (bump), all scaled to real size."""
    info = MAN['materials'][name]; t, node, link = graph(mat)
    uv, mp = node('UVMap'), node('Mapping'); mp.inputs['Scale'].default_value = [1/info['size']]*3; link(uv.outputs[0], mp.inputs[0])
    tex = {}
    for k, f, data in (('diff', 'diff.jpg', False), ('rough', 'rough.jpg', True), ('nor', 'nor_gl.jpg', True), ('disp', 'disp.png', True)):
        tex[k] = node('TexImage', _image=image(name, f, data)); link(mp.outputs[0], tex[k].inputs[0])
    tint, mul = node('VertexColor'), node('Mix', _data_type='RGBA', _blend_type='MULTIPLY'); mul.inputs[0].default_value = 1
    link(tex['diff'].outputs[0], mul.inputs[6]); link(tint.outputs[0], mul.inputs[7])
    nm, bump = node('NormalMap', Strength=0.8), node('Bump', Strength=0.35, Distance=info['height'])      # the height map only adds the fine relief on top
    link(tex['nor'].outputs[0], nm.inputs['Color']); link(tex['disp'].outputs[0], bump.inputs['Height']); link(nm.outputs[0], bump.inputs['Normal'])
    b, out = node('BsdfPrincipled'), node('OutputMaterial'); link(mul.outputs[2], b.inputs['Base Color']); link(tex['rough'].outputs[0], b.inputs['Roughness']); link(bump.outputs[0], b.inputs['Normal'])
    b.inputs['IOR'].default_value = {'brick': 1.45, 'paving': 1.5, 'fabric': 1.3}.get(name, 1.45); surface = b.outputs[0]
    if name == 'steel': b.inputs['Metallic'].default_value = 1; b.inputs['Anisotropic'].default_value = 0.35      # directional highlight of brushed metal
    if name == 'fabric':                                     # soft edge sheen, and light shining through the cloth
        b.inputs['Sheen Weight'].default_value = 0.45; b.inputs['Sheen Roughness'].default_value = 0.4; b.inputs['Specular IOR Level'].default_value = 0.15
        tr, mix = node('BsdfTranslucent'), node('MixShader'); mix.inputs[0].default_value = 0.3; link(mul.outputs[2], tr.inputs[0]); link(b.outputs[0], mix.inputs[1]); link(tr.outputs[0], mix.inputs[2]); surface = mix.outputs[0]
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
    t, node, link = graph(mat); a, g, f, mix, out = node('BsdfTransparent'), node('BsdfAnisotropic', Roughness=0.02), node('Fresnel', IOR=1.5), node('MixShader'), node('OutputMaterial'); a.inputs[0].default_value = (.86, .92, .91, 1)
    link(f.outputs[0], mix.inputs[0]); link(a.outputs[0], mix.inputs[1]); link(g.outputs[0], mix.inputs[2]); link(mix.outputs[0], out.inputs[0])

for m in bpy.data.materials:
    n = m.name.split('.')[0]
    if n in MAN['materials']: pbr(m, n)
    elif n in ('glass', 'lit'): simple(m, 0.03, 0.16 if n == 'glass' else 0.24, glass=True)
    elif n == 'clear': clear(m)
    elif n == 'paint': simple(m, 0.42)
    elif n == 'water': simple(m, 0.04, 0.35)
    elif n in ('leaves', 'plants'): simple(m, 0.6, 1.9 if n == 'leaves' else 0.6, leaf=True)

# --- leaves for the planting along the tracks (instances of the crown the GLB already holds)
crown = next(o for o in bpy.data.objects if o.type == 'MESH' and any(s.material and s.material.name.startswith('leaves') for s in o.material_slots))
for i, (x, y, s, z) in enumerate(json.loads((ROOT/'model/scrub.json').read_text())):
    o = bpy.data.objects.new('Scrub', crown.data); o.matrix_world = Matrix.LocRotScale(Vector((x, y, z)), Euler((0, 0, i*2.4)), Vector((s, s, s))); scene.collection.objects.link(o)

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
cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.max_bounces, cy.diffuse_bounces, cy.glossy_bounces, cy.transmission_bounces = 6, 3, 3, 3; cy.sample_clamp_indirect = 6
scene.render.use_persistent_data = True; scene.render.resolution_x, scene.render.resolution_y = A.width, round(A.width*9/16)
view = scene.view_settings; look = 'AgX - Medium High Contrast'
cam = scene.camera = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera')); scene.collection.objects.link(cam); cam.data.clip_end = 6000
fog = bpy.data.materials.new('distance'); t, node, link = graph(fog); cd, em, o, dv = node('CameraData'), node('Emission'), node('OutputMaterial'), node('Math', _operation='DIVIDE'); dv.inputs[1].default_value = 1500
link(cd.outputs['View Distance'], dv.inputs[0]); link(dv.outputs[0], em.inputs[0]); link(em.outputs[0], o.inputs[0])
layer = scene.view_layers[0]; out = ROOT/'render'; out.mkdir(exist_ok=True)

def shoot(path, depth):
    im = scene.render.image_settings; im.file_format, im.color_mode, im.color_depth = 'PNG', 'BW' if depth else 'RGB', '16'
    layer.material_override = fog if depth else None; cy.samples = 4 if depth else A.samples; cy.use_denoising = not depth; bg.inputs[1].default_value = 0 if depth else 0.085; sun.hide_render = depth
    view.view_transform = 'Raw' if depth else 'AgX'; view.look = 'None' if depth else look; view.exposure = 0 if depth else 0.15
    scene.render.filepath = str(path); bpy.ops.render.render(write_still=True)

import cv2
for name in A.shots or SHOTS:
    pos, target, lens, stop, grass = SHOTS[name]; light(*MORNING.get(name, (A.azimuth, A.sun))); cam.location = pos; aim = Vector(target)-Vector(pos); cam.rotation_euler = aim.to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = lens
    cam.data.dof.use_dof = stop > 0; cam.data.dof.focus_distance = aim.length; cam.data.dof.aperture_fstop = stop or 8
    extra = blades(pos, grass) if grass else None
    shoot(out/f'{name}_raw.png', False); shoot(out/f'{name}_z.png', True)
    if extra: bpy.data.objects.remove(extra)
    # aerial perspective: distant surfaces fade towards the warm light of the sky
    c = cv2.imread(str(out/f'{name}_raw.png'), -1).astype(np.float32)/65535; z = cv2.imread(str(out/f'{name}_z.png'), -1).astype(np.float32)/65535*1500
    f = np.where(z > 1, 1-np.exp(-np.maximum(z-40, 0)/2100), 0)[..., None]; c = c*(1-f)+np.array([0.74, 0.83, 0.93], np.float32)*f
    glow = cv2.GaussianBlur(np.clip(c-0.82, 0, 1), (0, 0), A.width/90); c = np.clip(c+0.5*glow, 0, 1)
    cv2.imwrite(str(out/f'{name}.jpg'), (c*255+0.5).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 93])
    for s in ('raw', 'z'): (out/f'{name}_{s}.png').unlink()
    print('SHOT', name, flush=True)
