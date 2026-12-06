"""VoiceWeaver film · Blender 3D device shots (opening fly-in, closing pull-out).

Run (bpy as a module, or inside Blender):
  python3 competition/blender/devices.py -- --shot opening --w 1920 --h 1080 --fps 30 \
      --out <dir> --ipad <16x9 screen png> --phone <20.4x9 screen png> --land-rect 470,230,980,560 [--samples 24] [--step 1]

Models are generic and procedural (no brand marks):
  display — 16:9 slab, outer 980×560 design px (screen 960×540, bezel 10, radius 22/13), aluminium edge.
  phone   — 20.4:9 slab, symmetric thin bezels, no notch.
Screens are emission textures from the given PNGs (Standard view transform → the PNG's colours, 1:1).
The opening ends with the display perfectly front-facing (image plane parallel → no keystone) and its outer
edge exactly on --land-rect (output px), so the film can crossfade 1:1 into the 2D stage. The closing starts there.
Everything is a pure function of the frame number (no randomness), RGBA with a transparent film.
"""
import sys, os, math, argparse, time

import bpy
import bmesh
from mathutils import Vector, Euler, Matrix

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument('--shot', choices=['opening', 'closing'], required=True)
ap.add_argument('--w', type=int, default=1920)
ap.add_argument('--h', type=int, default=1080)
ap.add_argument('--fps', type=int, default=30)
ap.add_argument('--out', required=True)
ap.add_argument('--ipad', required=True)
ap.add_argument('--phone', required=True)
ap.add_argument('--land-rect', default='470,230,980,560')   # in 1920×1080 design px unless --rect-px
ap.add_argument('--rect-space', type=int, default=1920)     # width of the space --land-rect is given in
ap.add_argument('--samples', type=int, default=24)
ap.add_argument('--step', type=int, default=1)              # render every Nth frame (tests)
ap.add_argument('--frames', default='')                     # e.g. "0,60,120" (tests)
args = ap.parse_args(argv)

DUR = {'opening': 8.0, 'closing': 6.5}[args.shot]
NF = int(round(DUR * args.fps))

# ───────── scene ─────────
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
# GPU when available (env BLENDER_DEVICE=METAL on Apple silicon, CUDA/OPTIX elsewhere); CPU otherwise
_dev = os.environ.get('BLENDER_DEVICE', '').upper()
if _dev in ('METAL', 'CUDA', 'OPTIX', 'HIP', 'ONEAPI'):
    try:
        _cp = bpy.context.preferences.addons['cycles'].preferences
        _cp.compute_device_type = _dev
        _cp.get_devices()
        for _d in _cp.devices:
            _d.use = _d.type == _dev
        if any(_d.use for _d in _cp.devices):
            sc.cycles.device = 'GPU'
            print(f'  Cycles GPU: {_dev}', flush=True)
    except Exception as _e:
        print(f'  GPU {_dev} unavailable, using CPU: {_e}', flush=True)
sc.cycles.samples = args.samples
sc.cycles.use_adaptive_sampling = True
sc.cycles.adaptive_threshold = 0.03
sc.cycles.use_denoising = True
try:
    sc.cycles.denoiser = 'OPENIMAGEDENOISE'
except Exception:
    pass
sc.cycles.max_bounces = 4
sc.cycles.glossy_bounces = 2
sc.cycles.diffuse_bounces = 2
sc.cycles.transmission_bounces = 1
sc.cycles.transparent_max_bounces = 4
sc.render.use_persistent_data = True   # keep BVH + textures between frames (big win for the per-frame loop)
sc.cycles.seed = 7
sc.render.film_transparent = True
sc.render.resolution_x, sc.render.resolution_y = args.w, args.h
sc.render.resolution_percentage = 100
sc.render.fps = args.fps
sc.render.use_motion_blur = True
sc.render.motion_blur_shutter = 0.35
sc.view_settings.view_transform = 'Standard'
sc.view_settings.look = 'None'
sc.view_settings.exposure = 0
sc.view_settings.gamma = 1
sc.render.image_settings.file_format = 'WEBP'
sc.render.image_settings.color_mode = 'RGBA'
sc.render.image_settings.quality = 90
sc.frame_start, sc.frame_end = 0, NF - 1

world = bpy.data.worlds.new('World')
sc.world = world
world.use_nodes = True
bg = world.node_tree.nodes['Background']
bg.inputs['Color'].default_value = (0.92, 0.88, 0.82, 1)   # warm studio ambience (reflections only; film is transparent)
bg.inputs['Strength'].default_value = 0.12

PX = 0.001  # 1 design px = 1 mm


def rounded_rect(w, h, r, seg=12):
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def slab(name, w, h, r, depth, mats, edge_bevel):
    """Rounded slab facing +Z. mats = (front, sides, back). UVs on the front map x,y → 0..1."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    pts = rounded_rect(w, h, r, 14)
    top = [bm.verts.new((x, y, depth / 2)) for x, y in pts]
    bot = [bm.verts.new((x, y, -depth / 2)) for x, y in pts]
    ft = bm.faces.new(top)
    fb = bm.faces.new(list(reversed(bot)))
    n = len(pts)
    sides = []
    for i in range(n):
        j = (i + 1) % n
        sides.append(bm.faces.new((bot[i], bot[j], top[j], top[i])))
    ft.material_index, fb.material_index = 0, 2
    for f in sides:
        f.material_index = 1
        f.smooth = True
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    sc.collection.objects.link(ob)
    for m in mats:
        me.materials.append(m)
    bev = ob.modifiers.new('edge', 'BEVEL')
    bev.width = edge_bevel
    bev.segments = 4
    bev.limit_method = 'ANGLE'
    bev.angle_limit = math.radians(60)
    bev.harden_normals = False
    return ob


def screen_plane(name, w, h, r, mat, z):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    pts = rounded_rect(w, h, r, 14)
    vs = [bm.verts.new((x, y, z)) for x, y in pts]
    f = bm.faces.new(vs)
    uv = bm.loops.layers.uv.new('UVMap')
    for loop in f.loops:
        x, y, _ = loop.vert.co
        loop[uv].uv = (x / w + 0.5, y / h + 0.5)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    sc.collection.objects.link(ob)
    me.materials.append(mat)
    return ob


def pbr(name, color, metallic=0.0, rough=0.4, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Metallic'].default_value = metallic
    b.inputs['Roughness'].default_value = rough
    if coat:
        b.inputs['Coat Weight'].default_value = coat
        b.inputs['Coat Roughness'].default_value = 0.05
    return m


def screen_mat(name, png):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = bpy.data.images.load(os.path.abspath(png))
    tex.image.colorspace_settings.name = 'sRGB'
    tex.interpolation = 'Cubic'
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Strength'].default_value = 1.0
    gl = nt.nodes.new('ShaderNodeBsdfGlossy')
    gl.inputs['Roughness'].default_value = 0.08
    fr = nt.nodes.new('ShaderNodeLayerWeight')
    fr.inputs['Blend'].default_value = 0.12
    sheen = nt.nodes.new('ShaderNodeValue')     # glass reflection amount, animated to 0 when the screen lands flat
    sheen.name = 'sheen'
    sheen.outputs[0].default_value = 1.0
    mul = nt.nodes.new('ShaderNodeMath')
    mul.operation = 'MULTIPLY'
    mix = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(tex.outputs['Color'], em.inputs['Color'])
    nt.links.new(fr.outputs['Fresnel'], mul.inputs[0])
    nt.links.new(sheen.outputs[0], mul.inputs[1])
    nt.links.new(mul.outputs[0], mix.inputs['Fac'])
    nt.links.new(em.outputs[0], mix.inputs[1])
    nt.links.new(gl.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])
    return m, sheen


alu = pbr('aluminium', (0.80, 0.80, 0.82), metallic=1.0, rough=0.28)
alu_dark = pbr('aluminium_back', (0.62, 0.63, 0.66), metallic=1.0, rough=0.42)
bezel = pbr('bezel_glass', (0.004, 0.004, 0.005), rough=0.22)
bezel.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0.25   # near-black like the 2D bezel (#0B0B0C)
phone_back = pbr('phone_back', (0.05, 0.055, 0.06), metallic=0.3, rough=0.25, coat=0.5)

# Display: outer 980×560, screen 960×540 (bezel 10), radius 22 / 13, depth 7.5 mm
DW, DH, DR, DD = 980 * PX, 560 * PX, 22 * PX, 7.5 * PX
SW, SH, SR = 960 * PX, 540 * PX, 13 * PX
disp_scr_mat, disp_sheen = screen_mat('display_screen', args.ipad)
display = slab('display', DW, DH, DR, DD, (bezel, alu, alu_dark), 1.6 * PX)
dscreen = screen_plane('display_screen', SW, SH, SR, disp_scr_mat, DD / 2 + 0.05 * PX)
dscreen.parent = display
disp = bpy.data.objects.new('display_rig', None)
sc.collection.objects.link(disp)
display.parent = disp

# Phone (ROG Phone 5s-like): screen 20.4:9, symmetric bezels 7 / 13 mm-ish (design px), radius 30 / 22
PSW = 205 * PX
PSH = PSW * 20.4 / 9
PW, PH, PR, PD = PSW + 12 * PX, PSH + 26 * PX, 30 * PX, 10 * PX
ph_scr_mat, ph_sheen = screen_mat('phone_screen', args.phone)
phone = slab('phone', PW, PH, PR, PD, (bezel, alu, phone_back), 1.8 * PX)
pscreen = screen_plane('phone_screen', PSW, PSH, 22 * PX, ph_scr_mat, PD / 2 + 0.05 * PX)
pscreen.parent = phone
ph = bpy.data.objects.new('phone_rig', None)
sc.collection.objects.link(ph)
phone.parent = ph

# Floor shadow catcher (subtle contact shadow; sinks away as the display lands so the last frame is clean)
bpy.ops.mesh.primitive_plane_add(size=12)
floor = bpy.context.active_object
floor.name = 'floor'
floor.is_shadow_catcher = True
floor.rotation_euler = (math.radians(-90), 0, 0)   # plane normal → +Y (a floor below the devices)


def area(name, loc, look, size, energy, color):
    L = bpy.data.lights.new(name, 'AREA')
    L.shape = 'RECTANGLE'
    L.size, L.size_y = size
    L.energy = energy
    L.color = color
    o = bpy.data.objects.new(name, L)
    sc.collection.objects.link(o)
    o.location = loc
    d = (Vector(look) - Vector(loc)).normalized()
    o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()   # lights are symmetric: roll doesn't matter
    return o


area('key', (-2.2, 2.4, 2.6), (0, 0, 0), (2.4, 1.6), 900, (1.0, 0.92, 0.82))     # warm softbox, top-left
area('fill', (2.6, 0.6, 2.0), (0, 0, 0), (2.0, 2.0), 260, (0.86, 0.93, 1.0))      # cool fill, right
area('rim', (0.4, 1.8, -2.4), (0, 0, 0), (3.0, 0.6), 700, (1.0, 0.95, 0.9))       # rim from behind for the alu edge
area('top', (0, 3.2, 0.5), (0, 0, 0), (3.0, 3.0), 260, (1.0, 0.97, 0.93))

# Camera: final pose = looking down -Z at the display; distance + lens shift put the display's outer edge
# exactly on the land rect (perspective projection of a plane parallel to the image plane = pure scale).
cam_data = bpy.data.cameras.new('cam')
cam_data.lens = 50
cam_data.sensor_fit = 'HORIZONTAL'
cam_data.sensor_width = 36
cam_data.clip_start = 0.01
cam = bpy.data.objects.new('cam', cam_data)
sc.collection.objects.link(cam)
sc.camera = cam

rx, ry, rw, rh = [float(v) for v in args.land_rect.split(',')]
k = args.w / args.rect_space
rx, ry, rw, rh = rx * k, ry * k, rw * k, rh * k
vis_w = DW * args.w / rw                       # visible width at the display's front plane
dist_front = vis_w * cam_data.lens / cam_data.sensor_width
D_FINAL = dist_front + DD / 2                  # camera z (display centre at origin)
cx, cy = rx + rw / 2, ry + rh / 2
# Blender shift_x > 0 moves the camera window right (subject appears further left); shift_y > 0 moves it up
# (subject appears lower). Image y grows downward → shift_x = (w/2 − cx)/max, shift_y = (cy − h/2)/max.
SHIFT_X0 = (args.w / 2 - cx) / max(args.w, args.h)
SHIFT_Y0 = (cy - args.h / 2) / max(args.w, args.h)


# ───────── animation (pure functions of u = 0..1) ─────────
def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def smoother(x):
    x = clamp(x)
    return x * x * x * (x * (x * 6 - 15) + 10)


def catmull(keys, u):
    """keys: [(u, (values...)), ...] sorted; Catmull-Rom through the keys, flat (zero velocity) at both ends."""
    if u <= keys[0][0]:
        return keys[0][1]
    if u >= keys[-1][0]:
        return keys[-1][1]
    i = max(j for j in range(len(keys) - 1) if keys[j][0] <= u)
    u0, p1 = keys[i]
    u1, p2 = keys[i + 1]
    p0 = keys[i - 1][1] if i > 0 else p1
    p3 = keys[i + 2][1] if i + 2 < len(keys) else p2
    s = (u - u0) / (u1 - u0)
    s = smoother(s) * 0.35 + s * 0.65 if i in (0, len(keys) - 2) else s   # ease into/out of the end keys
    s2, s3 = s * s, s * s * s
    return tuple(0.5 * ((2 * b) + (-a + c) * s + (2 * a - 5 * b + 4 * c - d) * s2 + (-a + 3 * b - 3 * c + d) * s3)
                 for a, b, c, d in zip(p0, p1, p2, p3))


R = math.radians
# Each key: (u, (x, y, z, rx, ry, rz)) — rig position (m) and rotation (deg)
if args.shot == 'opening':
    DISP_KEYS = [
        (0.00, (-0.55, 0.10, -1.40, 14, 48, -8)),
        (0.22, (-0.38, 0.12, -0.95, 10, 34, -5)),
        (0.45, (-0.10, 0.06, -0.55, 6, 14, -2)),     # phone swings across in front of it here
        (0.70, (0.00, 0.02, -0.18, 2, 4, -0.5)),
        (1.00, (0.0, 0.0, 0.0, 0, 0, 0)),
    ]
    PHONE_KEYS = [
        (0.00, (0.85, -0.05, -0.30, -8, -62, 10)),
        (0.18, (0.55, 0.02, 0.05, -6, -40, 6)),
        (0.42, (0.02, 0.05, 0.42, -4, 12, 2)),       # signature move: passes in front of the display
        (0.62, (-0.62, 0.02, 0.30, -2, 58, -6)),
        (0.86, (-1.25, -0.02, -0.25, 0, 82, -8)),    # exits frame left, behind the camera's push
        (1.00, (-1.55, -0.04, -0.6, 0, 90, -8)),
    ]
    CAM_KEYS = [  # camera (x, y, z) and look target (x, y, z)
        (0.00, (0.55, 0.35, 3.9, -0.15, 0.0, -0.6)),
        (0.40, (0.20, 0.18, 3.4, -0.05, 0.02, -0.3)),
        (1.00, (0.0, 0.0, D_FINAL, 0.0, 0.0, 0.0)),
    ]
    SHEEN_KEYS = [(0.0, (1.0,)), (0.8, (0.7,)), (1.0, (0.0,))]
    FLOOR_KEYS = [(0.0, (-0.75,)), (0.6, (-0.85,)), (1.0, (-2.4,))]
else:  # closing: starts flat on the land rect, pulls out to a hero pair (display 3/4 left, phone joins right)
    DISP_KEYS = [
        (0.00, (0.0, 0.0, 0.0, 0, 0, 0)),
        (0.30, (-0.04, 0.01, -0.12, 2, 6, 0)),
        (0.70, (-0.25, 0.05, -0.46, 6, 26, -2)),
        (1.00, (-0.30, 0.06, -0.55, 7, 30, -2.5)),
    ]
    PHONE_KEYS = [
        (0.00, (1.45, -0.05, -0.4, -6, -90, 8)),
        (0.30, (1.20, -0.02, -0.2, -6, -70, 6)),
        (0.72, (0.52, 0.00, 0.10, -4, -28, 2)),
        (1.00, (0.46, 0.00, 0.14, -4, -24, 2)),
    ]
    CAM_KEYS = [
        (0.00, (0.0, 0.0, D_FINAL, 0.0, 0.0, 0.0)),
        (0.45, (0.10, 0.08, 3.2, 0.02, 0.02, -0.2)),
        (1.00, (0.22, 0.16, 3.45, 0.06, 0.06, -0.2)),
    ]
    SHEEN_KEYS = [(0.0, (0.0,)), (0.3, (0.8,)), (1.0, (1.0,))]
    FLOOR_KEYS = [(0.0, (-2.4,)), (0.4, (-0.85,)), (1.0, (-0.75,))]


def look_at(eye, target, up=Vector((0, 1, 0))):
    """Camera rotation looking at target with world +Y up (the scene is Y-up: floor normal +Y)."""
    fwd = (target - eye).normalized()
    right = fwd.cross(up).normalized()
    cup = right.cross(fwd)
    m = Matrix((right, cup, -fwd)).transposed()
    return m.to_euler('XYZ')


def pose(rig, v):
    x, y, z, a, b, c = v
    rig.location = (x, y, z)
    rig.rotation_euler = Euler((R(a), R(b), R(c)), 'XYZ')


def frame_state(fr):
    u = fr / (NF - 1)
    pose(disp, catmull(DISP_KEYS, u))
    pose(ph, catmull(PHONE_KEYS, u))
    c = catmull(CAM_KEYS, u)
    cam.location = c[:3]
    cam.rotation_euler = look_at(Vector(c[:3]), Vector(c[3:]))
    # lens shift only near the landing so the moving shots stay centred on the action
    land = smoother((u - 0.55) / 0.45) if args.shot == 'opening' else 1 - smoother(u / 0.45)
    cam_data.shift_x = SHIFT_X0 * land
    cam_data.shift_y = SHIFT_Y0 * land
    s = catmull(SHEEN_KEYS, u)[0]
    disp_sheen.outputs[0].default_value = s
    ph_sheen.outputs[0].default_value = max(s, 0.6)
    floor.location = (0, catmull(FLOOR_KEYS, u)[0], 0)


# Keyframe every frame (exact poses; also feeds motion blur)
for fr in range(NF):
    sc.frame_set(fr)
    frame_state(fr)
    for ob in (disp, ph, cam, floor):
        ob.keyframe_insert('location', frame=fr)
        if ob is not floor:
            ob.keyframe_insert('rotation_euler', frame=fr)
    cam_data.keyframe_insert('shift_x', frame=fr)
    cam_data.keyframe_insert('shift_y', frame=fr)
    disp_sheen.outputs[0].keyframe_insert('default_value', frame=fr)
    ph_sheen.outputs[0].keyframe_insert('default_value', frame=fr)
for ob in (disp, ph, cam, floor, cam_data):
    ad = ob.animation_data if ob is not cam_data else cam_data.animation_data
    if ad and ad.action:
        try:
            for fc in ad.action.fcurves:
                for kp in fc.keyframe_points:
                    kp.interpolation = 'LINEAR'
        except AttributeError:
            pass

# The landing frame must be pin-sharp: no motion blur on the first (closing) / last (opening) frame.
os.makedirs(args.out, exist_ok=True)
frames = [int(x) for x in args.frames.split(',')] if args.frames else list(range(0, NF, args.step))
t0 = time.time()
for i, fr in enumerate(frames):
    sc.frame_set(fr)
    edge = (args.shot == 'opening' and fr == NF - 1) or (args.shot == 'closing' and fr == 0)
    sc.render.use_motion_blur = not edge
    sc.render.filepath = os.path.join(args.out, f'{fr:05d}.webp')
    bpy.ops.render.render(write_still=True)
    print(f'[blender] {args.shot} frame {fr + 1}/{NF} · {(time.time() - t0) / (i + 1):.2f}s/frame', flush=True)
print(f'[blender] done {args.shot}: {len(frames)} frames in {time.time() - t0:.1f}s → {args.out}')
