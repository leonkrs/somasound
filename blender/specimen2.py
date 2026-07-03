# SOMA.TONE · L·08 SPECIMEN — FORM II, the metamorph.
# Form I turns; Form II *lives*. The harmonic amplitudes themselves are
# animated: each (l, m) component pulses with its own phase across the
# loop, so the body flows continuously from one harmonic mixture to the
# next — constant movement, seamless, never twice the same silhouette,
# with only a slow quarter-turn of rotation underneath.
#
# No keyframes: every frame recomputes the vertices and renders. That
# keeps the deformation law explicit and the loop mathematically seamless.
#
# Run headless:
#   blender --background --python specimen2.py

import bpy
import math
import os

# ---------------- PARAMS ----------------
FRAMES = 60
RES = 600
SAMPLES = 24
SUBDIV = 4
WIRE = 0.012
# (l, m, base amplitude, pulse depth, phase) — each component breathes
# on its own phase; the sum flows
HARMONICS = [
    (3, 2, 0.22, 0.16, 0.0),
    (5, 3, 0.16, 0.13, 2.1),
    (6, 4, 0.13, 0.11, 4.2),
    (4, 0, 0.12, 0.09, 1.1),
]
ROT_TURNS = 0.25                # slow quarter turn across the loop
EMIT_COLOR = (0.92, 0.88, 0.80, 1.0)
EMIT_STRENGTH = 4.0
OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                       '..', 'assets', 'specimen2')
# -----------------------------------------


def assoc_legendre(l, m, x):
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
    p = assoc_legendre(l, abs(m), math.cos(theta))
    if m > 0:
        return p * math.cos(m * phi)
    if m < 0:
        return p * math.sin(-m * phi)
    return p


_NORM = {}


def harm_norm(l, m):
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


def clean_scene():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)


def build_specimen():
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=SUBDIV, radius=1.0)
    obj = bpy.context.active_object
    obj.name = 'SPECIMEN2'

    wire = obj.modifiers.new('Wire', 'WIREFRAME')
    wire.thickness = WIRE
    wire.use_even_offset = False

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

    # remember every vertex's direction on the unit sphere
    dirs = [v.co.normalized().copy() for v in obj.data.vertices]
    return obj, dirs


def deform(obj, dirs, loop_phase):
    """Set vertices for one instant of the metamorphosis."""
    mesh = obj.data
    for v, n in zip(mesh.vertices, dirs):
        theta = math.acos(max(-1.0, min(1.0, n.z)))
        phi = math.atan2(n.y, n.x)
        r = 1.0
        for (l, m, base, depth, ph) in HARMONICS:
            amp = base + depth * math.sin(loop_phase + ph)
            r += amp * sph_harm_real(l, m, theta, phi) / harm_norm(l, m)
        v.co = n * r
    mesh.update()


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

    world = bpy.data.worlds.get('World') or bpy.data.worlds.new('World')
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get('Background')
    if bg and 'Color' in bg.inputs:
        bg.inputs['Color'].default_value = (0.0, 0.0, 0.0, 1.0)
        bg.inputs['Strength'].default_value = 0.0


def main():
    clean_scene()
    obj, dirs = build_specimen()
    setup_camera()
    setup_render()
    scene = bpy.context.scene
    for f in range(FRAMES):
        loop_phase = math.tau * f / FRAMES
        deform(obj, dirs, loop_phase)
        obj.rotation_euler = (0.0, 0.0, math.tau * ROT_TURNS * f / FRAMES)
        scene.render.filepath = os.path.join(OUT_DIR, f'frame_{f + 1:04d}.png')
        bpy.ops.render.render(write_still=True)
    print('METAMORPH FORGED →', OUT_DIR)


main()
