# SOMA.TONE · L·08 SPECIMEN forge
# A sphere displaced by a sum of real spherical harmonics, rendered as
# an emissive ivory wireframe on transparent film — a seamless 60-frame
# turntable. The lens tints and blooms it live; Blender ships it clean.
#
# Run headless:
#   blender --background --python specimen.py
#
# Cross-version discipline per blender-worldsmith: no bare enum
# assumptions, guarded node inputs, CPU fallback for Cycles.

import bpy
import math
import os

# ---------------- PARAMS ----------------
FRAMES = 60
RES = 600
SAMPLES = 24
SUBDIV = 4                      # icosphere subdivisions (2562 verts) — a readable lattice
WIRE = 0.012                    # wireframe thickness
BREATHE = 0.30                  # shape-key swell amount across the loop
# (l, m, amplitude) — the harmonic recipe of the specimen
HARMONICS = [(3, 2, 0.34), (4, 0, 0.22), (5, 3, 0.20)]
EMIT_COLOR = (0.92, 0.88, 0.80, 1.0)   # ivory — pigment happens in the lens
EMIT_STRENGTH = 4.0
OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                       '..', 'assets', 'specimen')
# -----------------------------------------


def assoc_legendre(l, m, x):
    """Associated Legendre P_l^m(x), plain recursion — enough for l<=6."""
    pmm = 1.0
    if m > 0:
        somx2 = math.sqrt(max(0.0, (1.0 - x) * (1.0 + x)))
        fact = 1.0
        for _ in range(m):
            pmm *= -fact * somx2
            fact += 2.0
    if l == m:
        return pmm
    pmmp1 = x * (2.0 * m + 1.0) * pmm
    if l == m + 1:
        return pmmp1
    pll = 0.0
    for ll in range(m + 2, l + 1):
        pll = ((2.0 * ll - 1.0) * x * pmmp1 - (ll + m - 1.0) * pmm) / (ll - m)
        pmm = pmmp1
        pmmp1 = pll
    return pll


def sph_harm_real(l, m, theta, phi):
    """Real spherical harmonic (unnormalized) — shape is what matters."""
    p = assoc_legendre(l, abs(m), math.cos(theta))
    if m > 0:
        return p * math.cos(m * phi)
    if m < 0:
        return p * math.sin(-m * phi)
    return p


_NORM = {}


def harm_norm(l, m):
    """Max |Y| over the sphere — unnormalized Legendre magnitudes blow up
    with l, so every harmonic is scaled to unit peak before use."""
    key = (l, m)
    if key not in _NORM:
        peak = 1e-9
        for i in range(64):
            theta = math.pi * (i + 0.5) / 64
            for j in range(128):
                phi = math.tau * j / 128
                peak = max(peak, abs(sph_harm_real(l, m, theta, phi)))
        _NORM[key] = peak
    return _NORM[key]


def displaced_radius(co, scale=1.0):
    r = co.length
    if r < 1e-9:
        return 1.0
    theta = math.acos(max(-1.0, min(1.0, co.z / r)))
    phi = math.atan2(co.y, co.x)
    d = 0.0
    for (l, m, amp) in HARMONICS:
        d += amp * sph_harm_real(l, m, theta, phi) / harm_norm(l, m)
    return 1.0 + d * scale


def clean_scene():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)


def build_specimen():
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=SUBDIV, radius=1.0)
    obj = bpy.context.active_object
    obj.name = 'SPECIMEN'
    mesh = obj.data

    # basis: the harmonic form at rest
    base = [(v.co.normalized() * displaced_radius(v.co, 1.0)) for v in mesh.vertices]
    for v, co in zip(mesh.vertices, base):
        v.co = co

    # shape key: the same form, swollen — the specimen breathes
    obj.shape_key_add(name='Basis', from_mix=False)
    key = obj.shape_key_add(name='Swell', from_mix=False)
    for i, v in enumerate(mesh.vertices):
        n = base[i].normalized() if base[i].length > 1e-9 else base[i]
        key.data[i].co = n * displaced_radius(n, 1.0 + BREATHE)

    # the lattice: wireframe of the displaced sphere
    wire = obj.modifiers.new('Wire', 'WIREFRAME')
    wire.thickness = WIRE
    wire.use_even_offset = False

    # emissive ivory, version-guarded
    mat = bpy.data.materials.new('SpecimenEmit')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    emit = nt.nodes.new('ShaderNodeEmission')
    if 'Color' in emit.inputs:
        emit.inputs['Color'].default_value = EMIT_COLOR
    if 'Strength' in emit.inputs:
        emit.inputs['Strength'].default_value = EMIT_STRENGTH
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(emit.outputs['Emission'], out.inputs['Surface'])
    obj.data.materials.append(mat)

    return obj, key


def action_fcurves(action):
    """Blender 5.x layered actions dropped Action.fcurves — walk both."""
    try:
        return list(action.fcurves)
    except AttributeError:
        pass
    fcs = []
    for layer in getattr(action, 'layers', []):
        for strip in layer.strips:
            for bag in getattr(strip, 'channelbags', []):
                fcs.extend(bag.fcurves)
    return fcs


def animate(obj, key):
    scene = bpy.context.scene
    scene.frame_start = 1
    scene.frame_end = FRAMES

    # turntable: exactly one revolution across the loop, linear
    obj.rotation_euler = (0.0, 0.0, 0.0)
    obj.keyframe_insert('rotation_euler', frame=1)
    obj.rotation_euler = (0.0, 0.0, math.tau)
    obj.keyframe_insert('rotation_euler', frame=FRAMES + 1)
    for fc in action_fcurves(obj.animation_data.action):
        for kp in fc.keyframe_points:
            kp.interpolation = 'LINEAR'

    # the swell: up and back across the loop, seam-flat
    key.value = 0.0
    key.keyframe_insert('value', frame=1)
    key.value = 1.0
    key.keyframe_insert('value', frame=FRAMES // 2 + 1)
    key.value = 0.0
    key.keyframe_insert('value', frame=FRAMES + 1)


def setup_camera():
    cam_data = bpy.data.cameras.new('Cam')
    cam_data.lens = 62
    cam = bpy.data.objects.new('Cam', cam_data)
    bpy.context.collection.objects.link(cam)
    cam.location = (0.0, -4.1, 0.5)
    cam.rotation_euler = (math.radians(83.5), 0.0, 0.0)
    bpy.context.scene.camera = cam


def setup_render():
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    # device: try GPU backends, fall back to CPU — same script, any machine
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        for dev_type in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI', 'METAL'):
            try:
                prefs.compute_device_type = dev_type
                prefs.get_devices()
                if any(d.type != 'CPU' for d in prefs.devices):
                    for d in prefs.devices:
                        d.use = True
                    scene.cycles.device = 'GPU'
                    break
            except Exception:
                continue
    except Exception:
        pass
    scene.cycles.samples = SAMPLES
    try:
        scene.cycles.use_denoising = True
    except Exception:
        pass
    scene.render.resolution_x = RES
    scene.render.resolution_y = RES
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    os.makedirs(OUT_DIR, exist_ok=True)
    scene.render.filepath = os.path.join(OUT_DIR, 'frame_')

    # a black void behind the transparency, in case film flag shifts
    world = bpy.data.worlds.get('World') or bpy.data.worlds.new('World')
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get('Background')
    if bg and 'Color' in bg.inputs:
        bg.inputs['Color'].default_value = (0.0, 0.0, 0.0, 1.0)
        bg.inputs['Strength'].default_value = 0.0


def main():
    clean_scene()
    obj, key = build_specimen()
    animate(obj, key)
    setup_camera()
    setup_render()
    bpy.ops.render.render(animation=True)
    print('SPECIMEN FORGED →', OUT_DIR)


main()
