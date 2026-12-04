"""
Render the station props for The Last Darkroom (offline, Blender 5.x Cycles, headless).

  blender -b -P scripts/tools/props/render_props.py -- <outdir> [prop ...]

Writes <outdir>/<name>.png, <name>_shadow.png and props_meta.json. scripts/tools/props/to_webp.cjs then
converts them to public/assets/room/st_*.webp. Original geometry and procedural materials only.
Lighting: one soft key from the upper right (the safelight), a faint fill and rim; the game's own multiply
layer later tints everything red, so the key here is a warm near-white.
"""
import sys, os, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from blender_lib import *  # noqa
from blender_lib import _finish

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else '/tmp/props'
ONLY = set(argv[1:])
os.makedirs(OUT, exist_ok=True)
META_PATH = os.path.join(OUT, 'props_meta.json')
META = json.load(open(META_PATH)) if os.path.exists(META_PATH) else {}


# One camera elevation for everything that stands or lies on the bench. The room_bg tabletop is a one-point
# perspective view (see docs/evidence/perspective/README.md): at the bench front edge the plane is seen at about
# 24 degrees (estimate 20-28 from the sink rim and bench edges). Props used to be rendered at 12-62 degrees each,
# so rims, trays and sheets showed different top-plane views than the bench they sit on.
TABLE_ELEV = 24   # only used by the orthographic fallback; props on the bench now use the room's perspective camera
# Logical x where each bench prop stands in the game (src/config/tuning.ts LAYOUT). The perspective camera needs it:
# a tray 400 px left of the room's centre line shows a different side face than one in the middle.
ROOM_X = {'enlarger': 790, 'tray_dev': 340, 'tray_stop': 485, 'tray_fix': 630, 'loupe': 232, 'bottle': 912,
          'contact': 68, 'paper': 485}


def setup(target, elev, ortho_w, res, key_power=9000, samples=96, exposure=0.0, wall_y=None, key_pos=None, at=None):
    """at=(logical x, logical y of the frame centre): render with the room's perspective camera as seen from that
    spot on the bench (props on the bench). Without it: the old orthographic view (wall-plane items, HUD)."""
    reset(samples)
    bpy.context.scene.view_settings.exposure = exposure
    world()
    light_rig(target, key_power=key_power, key_pos=key_pos or (38, -6, 34))
    if at:
        room_camera(at[0], at[1], res[0], res[1])
    else:
        camera(target, elev, ortho_w, res[0], res[1])
    floor_plane(wall_y=wall_y)


# ----------------------------------------------------------------------------- ENLARGER
def enlarger():
    # sprite ~220x300 logical => 22 x 30 units
    setup((-1.5, 0, 15), TABLE_ELEV, 28, (2 * 300, 2 * 400), key_power=14000, exposure=0.5, at=(ROOM_X['enlarger'], 342))
    steel = mat('steel', (0.62, 0.60, 0.58), rough=0.32, metal=1.0, bump=0.05, bump_scale=300, stripe=0.15, stripe_scale=900, bevel=0.03)
    dark = mat('darkpaint', (0.07, 0.065, 0.065), rough=0.38, metal=0.2, coat=0.4, bump=0.06, bump_scale=140, bevel=0.05)
    grey = mat('greypaint', (0.50, 0.47, 0.44), rough=0.5, metal=0.1, coat=0.15, bump=0.12, bump_scale=70, bevel=0.06, noise_color=0.4)
    wood = mat('wood', (0.55, 0.38, 0.22), rough=0.55, bump=0.08, bump_scale=40, stripe=0.25, stripe_scale=60, bevel=0.03, noise_color=0.5)
    paper = mat('paper', (0.90, 0.86, 0.80), rough=0.35, coat=0.25, bevel=0.0)
    black = mat('blk', (0.015, 0.015, 0.015), rough=0.55, bevel=0.02)
    brass = mat('brass', (0.82, 0.62, 0.30), rough=0.28, metal=1.0, bevel=0.02, bump=0.04, bump_scale=400)
    rubber = mat('rubber', (0.03, 0.03, 0.03), rough=0.8, bump=0.3, bump_scale=500, bevel=0.01)
    glass = mat('glass', (0.9, 0.95, 1.0), rough=0.02, trans=1.0, ior=1.5, bevel=0)

    # baseboard (wood, edged with steel bars) + easel
    box('base', (18, 10.5, 1.5), (0, 0, 0.75), wood, bevel=0.12)
    box('base_front_bar', (18.1, 0.35, 0.9), (0, -5.3, 0.78), steel, bevel=0.06)
    box('foot_l', (1.6, 1.2, 0.35), (-7.4, -3.8, -0.05), black, bevel=0.1)
    box('foot_r', (1.6, 1.2, 0.35), (7.4, -3.8, -0.05), black, bevel=0.1)
    # easel: sheet of paper held by four steel blades
    box('easel_paper', (8.6, 6.4, 0.06), (0.4, -1.1, 1.53), paper)
    box('blade_b', (9.4, 0.5, 0.14), (0.4, -4.5, 1.6), steel, bevel=0.03)
    box('blade_t', (9.4, 0.5, 0.14), (0.4, 2.3, 1.6), steel, bevel=0.03)
    box('blade_l', (0.5, 7.4, 0.14), (-4.3, -1.1, 1.62), steel, bevel=0.03)
    box('blade_r', (0.5, 7.4, 0.14), (4.7, -1.1, 1.62), steel, bevel=0.03)
    # column: square steel tube behind the lens, with a rack strip and base flange
    box('column', (1.5, 1.5, 27.0), (0, 3.4, 15.0), steel, bevel=0.07)
    box('rack', (0.5, 0.3, 24.0), (0, 2.58, 14.5), dark, bevel=0.02)
    box('flange', (3.6, 3.6, 0.8), (0, 3.4, 1.9), grey, bevel=0.15)
    for i in range(4):
        cyl(f'flangebolt{i}', 0.18, 0.2, (-1.3 + (i % 2) * 2.6, 3.4 - 1.3 + (i // 2) * 2.6, 2.4), brass, verts=16)
    # carriage block clamping the column + height crank wheel
    box('carriage', (3.4, 3.6, 5.2), (0, 3.4, 20.6), grey, bevel=0.2)
    cyl('crank_axle', 0.35, 1.6, (2.3, 3.4, 20.0), steel, rot=(0, math.radians(90), 0), verts=24)
    cyl('crank_wheel', 1.4, 0.6, (3.3, 3.4, 20.0), dark, rot=(0, math.radians(90), 0), verts=48, bevel=0.1)
    cyl('crank_knob', 0.3, 0.9, (3.7, 3.4, 21.0), brass, rot=(0, math.radians(90), 0), verts=16)
    # lamphouse (head): ribbed painted housing, cooling vents on the top, rounded
    head = rrect_prism('head', 12.2, 8.6, 6.6, 1.1, (0, 0.2, 22.9), grey, bevel=0.25)
    for i in range(7):
        box(f'rib{i}', (11.6, 0.18, 0.32), (0, -4.15, 23.6 + i * 0.85), dark, bevel=0.03)
    box('vent', (6.0, 4.0, 0.15), (0, 0.2, 29.6), dark, bevel=0.04)
    for i in range(6):
        box(f'vent_slot{i}', (5.2, 0.25, 0.2), (0, -1.1 + i * 0.55, 29.62), black)
    box('head_plate', (3.4, 0.4, 2.4), (0, 3.6, 22.7), steel, bevel=0.06)  # head <-> carriage
    # condenser / negative stage under the head
    box('neg_carrier', (9.6, 7.4, 0.55), (0, 0.2, 22.35), dark, bevel=0.1)
    box('neg_slot', (9.8, 0.25, 0.25), (0, -3.2, 22.5), black)
    # bellows: concertina with 11 folds
    for i in range(11):
        z = 22.0 - i * 0.40
        w = 8.4 - i * 0.30 if i % 2 == 0 else 7.7 - i * 0.30
        d = w * 0.78
        box(f'bellows{i}', (w, d, 0.26), (0, 0.2, z), rubber if i % 2 == 0 else black, bevel=0.07)
    # lens board + lens barrel (aperture ring ridged, brass mount) pointing down
    box('lensboard', (5.4, 4.6, 0.35), (0, 0.2, 17.5), dark, bevel=0.1)
    cyl('barrel_top', 1.6, 1.0, (0, 0.2, 16.8), steel, verts=64, bevel=0.04)
    cyl('barrel_ring', 1.85, 0.7, (0, 0.2, 15.9), rubber, verts=72)
    for i in range(24):
        a = i / 24 * math.tau
        box(f'ridge{i}', (0.12, 0.28, 0.7), (math.cos(a) * 1.88, 0.2 + math.sin(a) * 1.88, 15.9), black, rot=(0, 0, a))
    cyl('barrel_low', 1.5, 1.4, (0, 0.2, 14.5), steel, verts=64, bevel=0.05)
    cyl('lens_brass', 1.35, 0.35, (0, 0.2, 13.65), brass, verts=64)
    cyl('lens_glass', 1.2, 0.18, (0, 0.2, 13.4), glass, verts=64)
    # focus knob and aperture lever on the side of the lens board
    cyl('focus_stem', 0.28, 2.0, (3.5, 0.2, 17.6), steel, rot=(0, math.radians(90), 0), verts=20)
    cyl('focus_wheel', 1.0, 0.7, (4.7, 0.2, 17.6), dark, rot=(0, math.radians(90), 0), verts=48, bevel=0.08)
    cyl('focus_cap', 0.4, 0.2, (5.15, 0.2, 17.6), brass, rot=(0, math.radians(90), 0), verts=20)
    box('aperture_lever', (1.6, 0.18, 0.18), (-1.9, -1.9, 15.9), brass, rot=(0, 0, math.radians(-30)))

    # lighting accent: a tiny warm bulb glow leaking from the vent is NOT added (lamp is off between exposures)
    anchors = {
        'lens': empty('a_lens', (0, 0.2, 13.2)),
        'easel': empty('a_easel', (0.4, -1.1, 1.6)),
        'base': empty('a_base', (0, 0, 0)),
    }
    return render_pair('st_enlarger', OUT, anchors, crop_pad=2)


# ----------------------------------------------------------------------------- TRAYS
def tray(variant):
    setup((-1.2, 0, 1.0), TABLE_ELEV, 18, (2 * 220, 2 * 150), key_power=5000, exposure=1.0, at=(ROOM_X['tray_' + variant], 471))
    enamel = mat('enamel', (0.86, 0.84, 0.80), rough=0.16, coat=0.5, coat_rough=0.05, bump=0.03, bump_scale=500, bevel=0.06)
    inner = mat('inner', (0.78, 0.76, 0.72), rough=0.2, coat=0.4, bevel=0.05)
    # outer shell with flared wall (cone-ish via two prisms), inner cavity subtracted
    shell = rrect_prism('shell', 13.2, 8.8, 2.6, 1.3, (0, 0, 0), enamel, bevel=0.14)
    cav = rrect_prism('cav', 12.0, 7.6, 2.6, 1.0, (0, 0, 0.45), None, bevel=0.0)
    boolean(shell, cav)
    # rolled rim
    rim = rrect_prism('rim', 13.2, 8.8, 0.22, 1.3, (0, 0, 2.5), enamel, bevel=0.1)
    cav2 = rrect_prism('cav2', 11.7, 7.3, 0.5, 0.95, (0, 0, 2.4), None)
    boolean(rim, cav2)
    # pouring lip on the front-left corner and small ridges in the floor
    for i in range(5):
        box(f'ridge{i}', (10.8, 0.18, 0.1), (0, -2.8 + i * 1.4, 0.5), inner, bevel=0.03)
    # liquid
    levels = {'dev': 1.65, 'stop': 1.55, 'fix': 1.6}
    if variant == 'dev':
        lm = mat('liq_dev', (0.10, 0.05, 0.03), rough=0.03, trans=0.55, ior=1.34, bevel=0, bump=0.02, bump_scale=14)
    elif variant == 'stop':
        lm = mat('liq_stop', (0.72, 0.68, 0.40), rough=0.02, trans=0.9, ior=1.33, bevel=0, bump=0.015, bump_scale=12)
    else:
        lm = mat('liq_fix', (0.80, 0.78, 0.72), rough=0.05, trans=0.75, ior=1.34, bevel=0, bump=0.02, bump_scale=18)
    rrect_prism('liquid', 11.9, 7.5, levels[variant] - 0.5, 0.95, (0, 0, 0.5), lm)
    anchors = {'centre': empty('c', (0, 0, 1.4))}
    return render_pair(f'st_tray_{variant}', OUT, anchors, crop_pad=1)


# ----------------------------------------------------------------------------- LOUPE
def loupe():
    setup((-0.6, 0, 3.5), TABLE_ELEV, 10, (2 * 120, 2 * 100), key_power=3500, exposure=0.7, at=(ROOM_X['loupe'], 480))
    handle_m = mat('handle', (0.045, 0.04, 0.04), rough=0.4, coat=0.5, bump=0.1, bump_scale=300, bevel=0.05)
    ring_m = mat('ring', (0.72, 0.70, 0.66), rough=0.22, metal=1.0, bump=0.05, bump_scale=600, bevel=0.02)
    glass = mat('lens', (0.92, 0.97, 1.0), rough=0.01, trans=1.0, ior=1.52, bevel=0)
    brass = mat('brass', (0.85, 0.66, 0.32), rough=0.3, metal=1.0, bevel=0.02)
    tilt = math.radians(4)    # lies almost flat: ring rim and handle both rest on the bench (it used to lean 52 deg with the handle end below the table plane)
    def tilted(loc):
        return loc
    # build in local frame then rotate whole group using parent empty
    root = empty('root', (0, 0, 0))
    parts = []
    parts.append(torus('ring', 2.55, 0.26, (0, 0, 0), ring_m, seg=96))
    parts.append(torus('ring_inner', 2.3, 0.1, (0, 0, -0.1), brass, seg=96))
    g = cyl('glass', 2.35, 0.55, (0, 0, 0), glass, verts=96)
    g.scale = (1, 1, 0.5)
    parts.append(g)
    # biconvex look: scale a sphere
    parts.append(sphere('dome', 2.38, (0, 0, 0), glass, scale=(1, 1, 0.16)))
    parts.append(cyl('neck', 0.35, 1.3, (0, -3.1, 0), ring_m, rot=(math.radians(90), 0, 0), verts=24))
    parts.append(cyl('handle', 0.62, 4.1, (0, -5.5, 0), handle_m, rot=(math.radians(90), 0, 0), verts=32, bevel=0.1, r2=0.5))
    parts.append(cyl('handle_cap', 0.52, 0.25, (0, -7.6, 0), ring_m, rot=(math.radians(90), 0, 0), verts=24))
    for p in parts:
        p.parent = root
    root.rotation_euler = (tilt, 0, math.radians(-8))
    root.location = (0, 0, 0.72)
    bpy.context.view_layer.update()
    # make it rest on the counter: handle end touches z=0
    anchors = {'glass': empty('g', (0, 0, 0.72))}
    return render_pair('st_loupe', OUT, anchors, crop_pad=1, ox_anchor='glass')   # placed by the ring centre, not the handle tip


# ----------------------------------------------------------------------------- BOTTLE
def bottle(filled):
    setup((-1.2, 0, 4.9), TABLE_ELEV, 12, (2 * 120, 2 * 160), key_power=5200, samples=128, exposure=0.8, at=(ROOM_X['bottle'], 450))
    amber = mat('amber', (0.30, 0.10, 0.02), rough=0.02, trans=1.0, ior=1.5, bevel=0)
    liquid = mat('liq', (0.55, 0.28, 0.07), rough=0.05, trans=0.5, ior=1.34, bevel=0)
    cap_m = mat('cap', (0.05, 0.05, 0.05), rough=0.35, coat=0.6, bump=0.15, bump_scale=500, bevel=0.05)
    label_m = mat('label', (0.86, 0.80, 0.66), rough=0.7, bump=0.2, bump_scale=300, bevel=0)
    metal = mat('collar', (0.6, 0.6, 0.58), rough=0.3, metal=1.0)
    # body profile via lathe
    prof = [(0.0, 0.0), (1.8, 0.0), (2.2, 0.15), (2.45, 0.55), (2.5, 1.0), (2.5, 6.0), (2.42, 6.5), (2.1, 7.0), (1.4, 7.6), (0.98, 8.1),
            (0.9, 8.5), (0.9, 9.0), (1.02, 9.1), (1.02, 9.3)]
    def lathe(name, pts, m, thick=None):
        me = bpy.data.meshes.new(name)
        bm = bmesh.new()
        N = 96
        rows = []
        for r, z in pts:
            rows.append([bm.verts.new((r * math.cos(i / N * math.tau), r * math.sin(i / N * math.tau), z)) for i in range(N)])
        for a, b in zip(rows[:-1], rows[1:]):
            for i in range(N):
                bm.faces.new((a[i], a[(i + 1) % N], b[(i + 1) % N], b[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
        o = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(o)
        if thick:
            sd = o.modifiers.new('sol', 'SOLIDIFY')
            sd.thickness = thick
            sd.offset = -1
        return _finish(o, m)
    lathe('bottle', prof, amber, thick=0.12)
    if filled:
        inner = [(0.0, 0.14), (1.65, 0.14), (2.05, 0.28), (2.28, 0.6), (2.34, 1.0), (2.34, 5.6), (0.0, 5.6)]
        lathe('fill', inner, liquid)
    # label band + cap + collar
    cyl('label', 2.53, 2.4, (0, 0, 3.1), label_m, verts=96)
    lbl = bpy.data.objects['label']
    for i, z in enumerate((3.9, 3.5, 3.1)):
        box(f'stripe{i}', (3.0, 0.06, 0.12), (0, -2.55, z), mat(f'st{i}', (0.2, 0.1, 0.08), rough=0.6, bevel=0))
    cyl('cap', 1.15, 0.9, (0, 0, 9.35), cap_m, verts=48, bevel=0.06)
    cyl('collar', 1.0, 0.18, (0, 0, 8.75), metal, verts=48)
    anchors = {'bottom': empty('b', (0, 0, 0.3)), 'top': empty('t', (0, 0, 5.6)), 'inner_bottom': empty('ib', (0, 0, 0.14))}
    return render_pair('st_bottle_full' if filled else 'st_bottle_empty', OUT, anchors, crop_pad=1)



# ----------------------------------------------------------------------------- BOARD / CARDS
def cork_mat(name='cork'):
    m = mat(name, (0.62, 0.42, 0.24), rough=0.9, bump=2.5, bump_scale=70, bump_detail=14, bevel=0, noise_color=0.8)
    nt = m.node_tree
    v = nt.nodes.new('ShaderNodeTexVoronoi')
    v.inputs['Scale'].default_value = 85
    tc = nt.nodes.new('ShaderNodeTexCoord')
    nt.links.new(tc.outputs['Object'], v.inputs['Vector'])
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.inputs['A'].default_value = (0.78, 0.55, 0.32, 1)
    mix.inputs['B'].default_value = (0.28, 0.15, 0.07, 1)
    nt.links.new(v.outputs['Distance'], mix.inputs['Factor'])
    nt.links.new(mix.outputs['Result'], nt.nodes['Principled BSDF'].inputs['Base Color'])
    return m


def cork_texture(path, w=720, h=1020):
    """Cork painted from layered blurred noise: pale granules, dark pits, a few long fibres."""
    rng = np.random.default_rng(5)
    def blur(a, s):
        f = np.fft.fft2(a)
        fy = np.fft.fftfreq(a.shape[0])[:, None]; fx = np.fft.fftfreq(a.shape[1])[None, :]
        return np.real(np.fft.ifft2(f * np.exp(-2 * (np.pi ** 2) * (s ** 2) * (fx ** 2 + fy ** 2))))
    def norm(a):
        return (a - a.mean()) / (a.std() + 1e-6)
    n = norm(blur(rng.standard_normal((h, w)), 1.2)) * 0.5 + norm(blur(rng.standard_normal((h, w)), 3.5)) * 0.35 + norm(blur(rng.standard_normal((h, w)), 12)) * 0.25
    pits = (norm(blur(rng.standard_normal((h, w)), 1.6)) > 1.5).astype(np.float32)
    base = np.array([0.66, 0.46, 0.27], np.float32)
    img = base[None, None, :] * (1 + 0.28 * n[..., None])
    img *= (1 - 0.55 * blur(pits, 0.8)[..., None] * 3)
    img = np.clip(img, 0, 1)
    out = np.dstack([img, np.ones((h, w), np.float32)])
    save_png(out, path)


def board():
    # display 240x340 logical => 24 x 34 u, seen almost head-on, hung on a wall
    setup((0, 0, 0), 4, 28, (640, 840), key_power=11000, exposure=0.7, wall_y=0.9, key_pos=(30, -28, 26))
    wood = mat('wood', (0.42, 0.26, 0.13), rough=0.5, coat=0.2, bump=0.12, bump_scale=30, stripe=0.4, stripe_scale=25, bevel=0.04, noise_color=0.5)
    W, H = 24.0, 34.0
    ctex = os.path.join(OUT, 'cork_tex.png')
    cork_texture(ctex)
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=2, y_subdivisions=2, size=1, location=(0, 0.0, 0))
    cp = bpy.context.active_object
    cp.scale = (W - 1.4, H - 1.4, 1)
    bpy.ops.object.transform_apply(scale=True)
    cp.rotation_euler = (math.radians(90), 0, 0)
    cm = image_mat('corkimg', ctex, rough=0.92)
    _finish(cp, cm)
    f = 1.0
    box('fr_t', (W, 1.0, f), (0, 0.0, H / 2 - f / 2), wood, bevel=0.16)
    box('fr_b', (W, 1.0, f), (0, 0.0, -H / 2 + f / 2), wood, bevel=0.16)
    box('fr_l', (f, 0.94, H), (-W / 2 + f / 2, 0.0, 0), wood, bevel=0.16)
    box('fr_r', (f, 0.94, H), (W / 2 - f / 2, 0.0, 0), wood, bevel=0.16)
    # old pin holes and a faded string-line
    holes = mat('hole', (0.12, 0.07, 0.04), rough=0.9, bevel=0)
    rng = np.random.default_rng(7)
    for i in range(46):
        x, z = rng.uniform(-W / 2 + 1.2, W / 2 - 1.2), rng.uniform(-H / 2 + 1.2, H / 2 - 1.2)
        cyl(f'ph{i}', 0.07, 0.06, (x, -0.03, z), holes, rot=(math.radians(90), 0, 0), verts=8)
    return render_pair('st_board', OUT, {'c': empty('c', (0, 0, 0))}, crop_pad=0)


def card():
    # 224x44 logical index card, flat on the board, bottom edge curling away
    setup((0, 0, 0), 3, 24.5, (490, 120), key_power=9000, exposure=1.3, wall_y=0.35, key_pos=(30, -28, 26))
    paper = mat('card', (0.90, 0.84, 0.70), rough=0.75, bump=0.35, bump_scale=420, bump_detail=12, bevel=0, noise_color=0.25)
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=60, y_subdivisions=12, size=1, location=(0, 0.04, 0))
    o = bpy.context.active_object
    o.scale = (22.4, 4.4, 1)
    bpy.ops.object.transform_apply(scale=True)
    o.rotation_euler = (math.radians(90), 0, 0)
    bpy.ops.object.transform_apply(rotation=True)
    for v in o.data.vertices:   # lift the right/bottom corner a little off the cork
        u = (v.co.x / 22.4 + 0.5)
        w = (-v.co.z / 4.4 + 0.5)
        v.co.y -= 0.02 + 0.28 * (u ** 6) * (0.4 + w) + 0.08 * (w ** 4)
    _finish(o, paper)
    # ruled line + top margin line, painted as thin dark boxes
    ink = mat('rule', (0.45, 0.50, 0.62), rough=0.8, bevel=0)
    box('rule1', (21.4, 0.01, 0.04), (0, -0.045, -1.2), ink)
    box('margin', (0.04, 0.01, 4.1), (-9.6, -0.045, 0), mat('mg', (0.78, 0.35, 0.33), rough=0.8, bevel=0))
    return render_pair('st_card', OUT, {'c': empty('c', (0, 0, 0))}, crop_pad=0)


def slot():
    # empty evidence slot: four tape corners outline where a card goes
    setup((0, 0, 0), 3, 24.5, (490, 120), key_power=9000, exposure=0.8, wall_y=0.2, key_pos=(30, -28, 26))
    tape = mat('tape', (0.80, 0.70, 0.45), rough=0.6, bump=0.3, bump_scale=300, bevel=0, alpha=0.95)
    W, H, t, L = 22.4, 4.4, 0.32, 2.2
    for sx in (-1, 1):
        for sz in (-1, 1):
            box(f'h{sx}{sz}', (L, 0.03, t), (sx * (W / 2 - L / 2), 0.0, sz * (H / 2 - t / 2)), tape)
            box(f'v{sx}{sz}', (t, 0.03, L), (sx * (W / 2 - t / 2), 0.0, sz * (H / 2 - L / 2)), tape)
    return render_pair('st_slot', OUT, {'c': empty('c', (0, 0, 0))}, crop_pad=0)


def pin():
    setup((0, 0, 0), 28, 2.6, (104, 104), key_power=1400, exposure=0.9, wall_y=0.12, samples=128, key_pos=(30, -28, 26))
    red = mat('pinred', (0.75, 0.05, 0.03), rough=0.12, coat=1.0, coat_rough=0.03, bevel=0)
    steel = mat('needle', (0.7, 0.7, 0.7), rough=0.2, metal=1.0, bevel=0)
    sphere('head', 0.62, (0, -0.25, 0), red)
    cyl('base', 0.5, 0.18, (0, -0.02, 0), steel, rot=(math.radians(90), 0, 0), verts=32)
    return render_pair('st_pin', OUT, {'c': empty('c', (0, 0, 0))}, crop_pad=0)


# ----------------------------------------------------------------------------- CONTACT SHEET
def contact_sheet():
    tex = os.path.join(OUT, 'contact_tex.png')
    W, H, K = 164, 84, 4
    a = np.zeros((H * K, W * K, 4), np.float32)
    a[..., :3] = (0.96, 0.93, 0.87)
    a[..., 3] = 1
    rng = np.random.default_rng(3)
    a[..., :3] *= (1 - 0.035 * rng.random((H * K, W * K, 1)))
    def rect(x0, y0, x1, y1, c):
        a[int(y0 * K):int(y1 * K), int(x0 * K):int(x1 * K), :3] = c
    rect(1, 21, 163, 51, 0.02)                      # developed film strip, edge to edge under the 30x20 thumbnails
    for i in range(27):                              # sprocket holes, top and bottom
        x = 4 + i * 6.0
        rect(x, 22.6, x + 3, 24.6, 0.88)
        rect(x, 47.4, x + 3, 49.4, 0.88)
    for i in range(1, 5):                            # separators between thumbnails (black)
        pass
    # grease-pencil crop marks near the corners
    for (x0, y0, x1, y1) in ((4, 8, 18, 8.6), (4, 8, 4.6, 16), (146, 72, 160, 72.6), (159.4, 64, 160, 72)):
        rect(x0, y0, x1, y1, (0.55, 0.12, 0.10) if False else 0.62)
    save_png(a[::-1].copy()[::-1], tex)
    setup((0, 0, 0), TABLE_ELEV, 19.2, (2 * 300, 2 * 120), key_power=4200, exposure=0.9, at=(ROOM_X['contact'], 482))
    # A real 8x10 print on a mount is smaller than the developer tray it is judged against: scaled so it fits between
    # the board and the loupe without overlapping (the same footprint depth as the other bench props).
    K = 0.72
    mount = mat('mount', (0.30, 0.27, 0.23), rough=0.8, bump=0.15, bump_scale=200, bevel=0.03)
    box('mount', (17.0 * K, 9.0 * K, 0.22), (0, 0, 0.11), mount, bevel=0.05)
    paper = image_mat('sheet', tex, rough=0.28, coat=0.5)
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=48, y_subdivisions=24, size=1, location=(0, 0, 0.26))
    o = bpy.context.active_object
    o.scale = (16.4 * K, 8.4 * K, 1)
    bpy.ops.object.transform_apply(scale=True)
    for v in o.data.vertices:
        u, w = v.co.x / (16.4 * K) + 0.5, v.co.y / (8.4 * K) + 0.5
        v.co.z += 0.16 * (u ** 6) * (w ** 3) + 0.04 * np.sin(u * 5.0)
    _finish(o, paper)
    tape = mat('tape', (0.78, 0.68, 0.43), rough=0.6, bump=0.3, bump_scale=300, bevel=0, alpha=0.93)
    box('t1', (2.4 * K, 1.0 * K, 0.04), (-8.0 * K, 4.0 * K, 0.6), tape, rot=(0, 0, math.radians(38)))
    box('t2', (2.4 * K, 1.0 * K, 0.04), (7.8 * K, -4.0 * K, 0.6), tape, rot=(0, 0, math.radians(38)))
    # Corners of the developed film strip on the sheet (texture rows 21..51 of 84, columns 1..163 of 164; row 0 = far edge).
    # The game draws the five real frames onto exactly this quad, so they lie on the sheet in perspective.
    SW, SH = 16.4 * K, 8.4 * K
    x0s, x1s = -SW / 2 + SW / 164, SW / 2 - SW / 164
    y_far, y_near = SH / 2 - SH * 21 / 84, SH / 2 - SH * 51 / 84
    zs = 0.3
    anchors = {'c': empty('c', (0, 0, 0)), 'strip_tl': empty('tl', (x0s, y_far, zs)), 'strip_tr': empty('tr', (x1s, y_far, zs)),
               'strip_bl': empty('bl', (x0s, y_near, zs)), 'strip_br': empty('br', (x1s, y_near, zs))}
    return render_pair('st_contact_sheet', OUT, anchors, crop_pad=0)


# ----------------------------------------------------------------------------- WATCH
WATCH_DIAL_R = 2.27


def leather_band(name, profile, thickness, material):
    """A tapered strip with a slight crosswise crown and a bent lengthwise profile."""
    verts = []
    for x, y, z, half_w in profile:
        verts.extend([(x - half_w, y, z), (x, y, z + 0.035), (x + half_w, y, z)])
    faces = [(i, i + 1, i + 4, i + 3) for i in range(len(verts) - 3) if i % 3 != 2]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    band = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(band)
    bpy.context.view_layer.objects.active = band
    solid = band.modifiers.new('Leather thickness', 'SOLIDIFY')
    solid.thickness = thickness
    solid.offset = 0
    bpy.ops.object.modifier_apply(modifier=solid.name)
    edge = band.modifiers.new('Worn leather edges', 'BEVEL')
    edge.width = 0.055
    edge.segments = 3
    bpy.ops.object.modifier_apply(modifier=edge.name)
    return _finish(band, material)


def watch(view='bench'):
    bench = view != 'detail'
    if bench:
        setup((0, 0, 0.7), TABLE_ELEV, 15, (410, 230), key_power=6100, exposure=0.8, samples=64,
              key_pos=(-29, 12, 38), at=(1012, 474))
    else:
        setup((0, 0, 0.7), 78, 9.5, (430, 700), key_power=5100, exposure=0.65, samples=64)

    leather = mat('Dark brown leather', (0.110, 0.048, 0.023), rough=0.6, coat=0.12, bump=0.55,
                  bump_scale=105, bevel=0.045, noise_color=0.63)
    lining = mat('Worn leather edge', (0.19, 0.090, 0.047), rough=0.64, bump=0.5, bump_scale=95)
    thread = mat('Faded stitching', (0.29, 0.173, 0.100), rough=0.9, bevel=0)
    steel = mat('Brushed steel', (0.55, 0.53, 0.49), rough=0.35, metal=0.86, aniso=0.3, bevel=0.025,
                stripe=0.2, stripe_scale=110, bump=0.18, bump_scale=160)
    edge = mat('Polished edges', (0.66, 0.64, 0.60), rough=0.23, metal=0.94, bevel=0.027)
    enamel = mat('Aged ivory dial', (0.77, 0.73, 0.63), rough=0.51, bump=0.1, bump_scale=190, noise_color=0.14)
    dark = mat('Oxidised metal', (0.083, 0.068, 0.055), rough=0.43, metal=0.52, bevel=0.015)
    glass = mat('Crystal reflection', (0, 0, 0), rough=0.11, bevel=0, ior=1.53)

    bands = [
        [(0, 2.65, 0.38, 1.01), (-0.03, 3.26, 0.36, 0.99), (-0.12, 4.15, 0.18, 0.91),
         (-0.29, 5.15, 0.14, 0.89), (-0.45, 6.20, 0.29, 0.84), (-0.57, 7.05, 0.49, 0.78),
         (-0.60, 7.42, 0.53, 0.56), (-0.61, 7.53, 0.53, 0.12)],
        [(0, -2.65, 0.38, 1.01), (0.01, -3.28, 0.44, 0.98), (0.13, -4.08, 0.51, 0.90),
         (0.41, -4.97, 0.28, 0.85), (0.57, -5.77, 0.17, 0.81), (0.62, -6.12, 0.18, 0.77)],
    ]
    for index, profile in enumerate(bands):
        strap = leather_band(f'Strap {index}', profile, 0.24, leather)
        strap.data.materials.append(lining)
        for face in strap.data.polygons:
            if abs(face.normal.z) < 0.68:
                face.material_index = 1
        for j, (a, b) in enumerate(zip(profile, profile[1:])):
            count = max(0, round(abs(b[1] - a[1]) * 4))
            for i in range(count):
                x, y, z, w = [u + (v - u) * (i + 0.5) / count for u, v in zip(a, b)]
                for side in (-1, 1):
                    box(f'Stitch {index}:{j}:{i}:{side}', (0.037, 0.16, 0.029),
                        (x + side * (w - 0.14), y, z + 0.137), thread, bevel=0.012)
        if index == 0:
            for i in range(5):
                y = 4.65 + i * 0.48
                a, b = next((a, b) for a, b in zip(profile, profile[1:]) if a[1] <= y <= b[1])
                x = a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])
                boolean(strap, cyl(f'Adjustment {i}', 0.095, 1.8, (x, y, 0.25), verts=16))

    for side in (-1, 1):
        box('Buckle rail', (0.19, 1.27, 0.25), (0.62 + side * 0.91, -6.52, 0.2), steel, bevel=0.088)
        for direction in (-1, 1):
            box('Keeper edge', (0.15, 0.36, 0.48), (0.42 + side * 0.83, -5.07 + direction * 0.28, 0.28), lining, bevel=0.06)
        for end in (-1, 1):
            box('Tapered lug', (0.40, 0.89, 0.36), (side * 1.20, end * 2.58, 0.44),
                steel, bevel=0.13, rot=(end * math.radians(9), 0, side * end * math.radians(8)))
    for y in (-7.10, -5.95):
        box('Buckle crossbar', (1.94, 0.23, 0.24), (0.62, y, 0.2), edge, bevel=0.10)
    box('Buckle tongue', (0.16, 1.09, 0.14), (0.59, -6.54, 0.30), steel, bevel=0.055, rot=(0, 0, 0.06))
    for y in (-5.35, -4.79):
        box('Leather keeper', (1.83, 0.27, 0.12), (0.42, y, 0.49), leather, bevel=0.05)

    cyl('Caseback', 2.38, 0.23, (0, 0, 0.16), steel, bevel=0.09)
    cyl('Case body', 2.69, 0.61, (0, 0, 0.47), steel, bevel=0.145)
    torus('Steel bezel', 2.48, 0.15, (0, 0, 0.82), edge)
    torus('Dial seat', 2.32, 0.043, (0, 0, 0.855), dark)
    cyl('Dial', 2.32, 0.08, (0, 0, 0.79), enamel, bevel=0.018)
    cyl('Crown stem', 0.18, 0.35, (2.69, 0, 0.47), steel, rot=(0, math.pi / 2, 0), verts=24)
    cyl('Knurled crown', 0.26, 0.29, (2.94, 0, 0.47), steel, rot=(0, math.pi / 2, 0), verts=32, bevel=0.055)
    for i in range(12):
        a = i * math.tau / 12
        box('Crown flute', (0.20, 0.035, 0.04), (2.94, 0.249 * math.cos(a), 0.47 + 0.249 * math.sin(a)), dark,
            bevel=0.012, rot=(a, 0, 0))
    for i in range(60):
        a = i * math.tau / 60
        p = (2.10 * math.sin(a), 2.10 * math.cos(a), 0.836)
        interval = i % 5 == 0
        box('Applied index' if interval else 'Minute track',
            (0.095 if interval else 0.028, 0.25 if interval else 0.075, 0.038 if interval else 0.012),
            p, dark, bevel=0.017 if interval else 0, rot=(0, 0, -a))

    crystal = sphere('Crystal', 2.34, (0, 0, 0.965), glass, scale=(1, 1, 0.034), seg=96)
    anchors = {
        'dial': empty('Dial centre', (0, 0, 0.865)),
        'dialRight': empty('Three o’clock', (WATCH_DIAL_R, 0, 0.865)),
        'dialDown': empty('Six o’clock', (0, -WATCH_DIAL_R, 0.865)),
    }
    bpy.context.view_layer.update()
    if bench:
        # The case rests on its back and the strap tips sit on the bench. A slight
        # lean toward the viewer is supported by the folded strap at the rear lug.
        axes = Euler((math.radians(6), math.radians(-4), math.radians(67))).to_matrix().to_4x4()
        for item in bpy.context.scene.objects:
            if item.name != 'floor' and item.type in ('MESH', 'EMPTY'):
                item.matrix_world = axes @ item.matrix_world
        # Bring the lowest corner of the turned geometry back to the tabletop.
        bpy.context.view_layer.update()
        props = [item for item in bpy.context.scene.objects if item.name != 'floor' and item.type in ('MESH', 'EMPTY')]
        low = min((item.matrix_world @ Vector(v)).z for item in props if item.type == 'MESH' for v in item.bound_box)
        for item in props:
            item.location.z -= low
        bpy.context.view_layer.update()

    if view == 'glare':
        # The black crystal only contributes reflected light in the game's additive layer.
        hold = bpy.data.materials.new('Crystal mask')
        hold.use_nodes = True
        hold.node_tree.nodes.clear()
        out = hold.node_tree.nodes.new('ShaderNodeOutputMaterial')
        mask = hold.node_tree.nodes.new('ShaderNodeHoldout')
        hold.node_tree.links.new(mask.outputs[0], out.inputs['Surface'])
        for item in bpy.context.scene.objects:
            if item.type == 'MESH' and item not in (crystal, bpy.data.objects['floor']):
                item.data.materials.clear()
                item.data.materials.append(hold)
    elif bench:
        crystal.hide_render = True
    else:
        nodes = glass.node_tree.nodes
        links = glass.node_tree.links
        mix = nodes.new('ShaderNodeMixShader')
        mix.inputs[0].default_value = 0.1
        links.new(nodes.new('ShaderNodeBsdfTransparent').outputs[0], mix.inputs[1])
        links.new(nodes['Principled BSDF'].outputs[0], mix.inputs[2])
        links.new(mix.outputs[0], nodes['Material Output'].inputs['Surface'])
    key = {'bench': 'st_watch', 'glare': 'st_watch_glare', 'detail': 'st_watch_detail'}[view]
    return render_pair(key, OUT, anchors, shadow=view == 'bench', crop_pad=2)


# ----------------------------------------------------------------------------- PAPER / TONGS / TAPE
def paper_sheet():
    setup((0, 0, 0), TABLE_ELEV, 9.4, (2 * 120, 2 * 70), key_power=3600, exposure=1.0, at=(ROOM_X['paper'], 490))
    paper = mat('rc', (0.94, 0.92, 0.88), rough=0.12, coat=0.7, coat_rough=0.06, bump=0.1, bump_scale=240, bevel=0)
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=40, y_subdivisions=28, size=1, location=(0, 0, 0.1))
    o = bpy.context.active_object
    o.scale = (7.0, 4.6, 1)
    bpy.ops.object.transform_apply(scale=True)
    for v in o.data.vertices:   # wet RC paper: corners lift a little, edges ripple
        u, w = v.co.x / 7.0, v.co.y / 4.6
        v.co.z += 0.22 * (u * u * w * w) * 4 + 0.05 * np.sin(u * 9 + w * 4)
    _finish(o, paper)
    return render_pair('st_paper', OUT, {'c': empty('c', (0, 0, 0))}, crop_pad=0)


def tongs():
    setup((0, 0, 0.3), TABLE_ELEV, 12.5, (2 * 160, 2 * 80), key_power=3800, exposure=0.9, at=(ROOM_X['paper'], 490))
    steel = mat('steel', (0.8, 0.79, 0.77), rough=0.2, metal=1.0, bevel=0.02, bump=0.03, bump_scale=500)
    grip = mat('grip', (0.03, 0.03, 0.03), rough=0.55, coat=0.3, bevel=0.03, bump=0.2, bump_scale=300)
    root = empty('root', (0, 0, 0))
    parts = []
    for sg in (-1, 1):
        # a bent flat arm: two segments from the pivot (right) to the tips (left)
        parts.append(box(f'a{sg}', (6.2, 0.38, 0.22), (-2.2, sg * 0.5, 0.35 + 0.05), steel, bevel=0.05, rot=(0, 0, sg * math.radians(-4))))
        parts.append(box(f'g{sg}', (2.4, 0.5, 0.3), (-5.2, sg * 0.1, 0.35), grip, bevel=0.08))
        parts.append(box(f'h{sg}', (2.8, 0.44, 0.24), (2.6, sg * 0.75, 0.4), grip, bevel=0.08, rot=(0, 0, sg * math.radians(7))))
    parts.append(cyl('pivot', 0.45, 0.5, (1.0, 0, 0.45), steel, verts=24))
    for p in parts:
        p.parent = root
    root.rotation_euler = (0, 0, math.radians(-22))
    bpy.context.view_layer.update()
    anchors = {'tip': empty('tip', (-5.9, 0.05, 0.35))}
    anchors['tip'].parent = root
    return render_pair('st_tongs', OUT, anchors, crop_pad=0)


def easel_tape():
    setup((0, 0, 0), 80, 9, (190, 70), key_power=3000, exposure=1.0)
    tape = mat('masking', (0.86, 0.76, 0.50), rough=0.5, bump=0.5, bump_scale=200, bump_detail=12, bevel=0, noise_color=0.3)
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=60, y_subdivisions=8, size=1, location=(0, 0, 0.05))
    o = bpy.context.active_object
    o.scale = (7.2, 2.1, 1)
    bpy.ops.object.transform_apply(scale=True)
    rng = np.random.default_rng(11)
    for v in o.data.vertices:
        u = v.co.x / 7.2
        v.co.z += 0.05 * np.sin(u * 22) + 0.03 * np.sin(u * 9 + v.co.y)
        if abs(u) > 0.46:   # torn zig-zag ends
            v.co.x += np.sign(u) * 0.12 * np.sin(v.co.y * 5.0 + (3 if u > 0 else 0))
    _finish(o, tape)
    return render_pair('st_easel_tape', OUT, {'c': empty('c', (0, 0, 0))}, crop_pad=0)


# ----------------------------------------------------------------------------- tool dispatch
JOBS = {
    'enlarger': lambda: {'st_enlarger': enlarger()},
    'trays': lambda: {f'st_tray_{v}': tray(v) for v in ('dev', 'stop', 'fix')},
    'loupe': lambda: {'st_loupe': loupe()},
    'bottle': lambda: {'st_bottle_empty': bottle(False)},
    'bottlefull': lambda: {'st_bottle_full': bottle(True)},
    'board': lambda: {'st_board': board(), 'st_card': card(), 'st_slot': slot(), 'st_pin': pin()},
    'contact': lambda: {'st_contact_sheet': contact_sheet()},
    'watch': lambda: {f'st_watch{suffix}': watch(view) for view, suffix in
                      [('bench', ''), ('glare', '_glare'), ('detail', '_detail')]},
    'paper': lambda: {'st_paper': paper_sheet(), 'st_tongs': tongs(), 'st_easel_tape': easel_tape()},
}
for name, fn in JOBS.items():
    if ONLY and name not in ONLY:
        continue
    print('== rendering', name, flush=True)
    META.update(fn())
    json.dump(META, open(META_PATH, 'w'), indent=1)
print('done', flush=True)
