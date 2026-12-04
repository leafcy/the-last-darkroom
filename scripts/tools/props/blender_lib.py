"""
Shared Blender helpers for the station props (run headless: blender -b -P scripts/tools/props/render_props.py).
Everything is modelled from primitives with procedural materials and rendered with Cycles. No imported
meshes, textures or AI images are used. 1 Blender unit = 10 logical px of the 1280x720 game canvas.
"""
import bpy, bmesh, math, os, json
import numpy as np
from mathutils import Vector, Euler
from bpy_extras.object_utils import world_to_camera_view

SCALE = 2          # render pixels per logical pixel (sprites are drawn at half size in game)
UNIT = 10.0        # logical px per Blender unit


def reset(samples=96):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.cycles.device = 'CPU'
    sc.render.film_transparent = True
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.look = 'None'
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.render.image_settings.color_depth = '8'
    sc.cycles.max_bounces = 8
    sc.cycles.transmission_bounces = 8
    sc.cycles.glossy_bounces = 6
    sc.cycles.caustics_reflective = False
    sc.cycles.caustics_refractive = False
    sc.cycles.sample_clamp_indirect = 8
    return sc


def world(color=(0.36, 0.29, 0.26), strength=0.55):
    w = bpy.data.worlds.new('w')
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (*color, 1)
    bg.inputs['Strength'].default_value = strength
    bpy.context.scene.world = w


def light_rig(target=(0, 0, 0), key=(1.0, 0.93, 0.86), key_power=9000, fill_power=900, rim_power=1500, key_pos=(38, -6, 34)):
    """Safelight upper right: key from the right/above, weak fill from the left, thin rim from behind."""
    t = Vector(target)

    def area(name, pos, power, color, size):
        d = bpy.data.lights.new(name, 'AREA')
        d.energy = power
        d.color = color
        d.size = size
        o = bpy.data.objects.new(name, d)
        bpy.context.scene.collection.objects.link(o)
        o.location = t + Vector(pos)
        direction = t - o.location
        o.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
        return o
    area('key', key_pos, key_power, key, 26)
    area('fill', (-40, -30, 14), fill_power, (0.9, 0.72, 0.64), 40)
    area('rim', (-6, 40, 26), rim_power, (1.0, 0.8, 0.7), 20)


# The room_bg camera, reconstructed from its tabletop (docs/evidence/perspective/README.md): a level pinhole camera,
# optical axis along the bench depth, principal point at logical (ROOM_VPX, ROOM_HORIZON_Y), focal length ROOM_F_PX.
# 1 Blender unit = UNIT logical px at the depth where props stand, so the camera sits ROOM_F_PX/UNIT units from
# the prop and (base line - horizon)/UNIT units above the bench top (about 0.9 m if 1 unit is 2.7-3 cm).
ROOM_VPX = 640.0          # x of the depth-lines' vanishing point, logical px. Sink rim edges say ~740, bench leg pairs ~530,
                          # the frame centre is 640: used, with an uncertainty of about +-120
ROOM_HORIZON_Y = 165.0    # y of the horizon, logical px (sink rim; shelf; +-25)
ROOM_F_PX = 760.0         # focal length in logical px (from the 24 degree view of the bench front edge; +-120)
ROOM_BASE_Y = 502.0       # logical y of the line where props touch the bench


def room_camera(x_p, yc, res_w, res_h):
    """Perspective camera that sees a prop standing at logical (x_p, ROOM_BASE_Y) exactly as the room camera would.
    The frame is centred on logical (x_p, yc) with lens shift, so converging depth lines, visible side faces and top
    planes are those of that spot on the bench. Render size is res_w x res_h at SCALE render px per logical px."""
    sc = bpy.context.scene
    cd = bpy.data.cameras.new('cam')
    cd.type = 'PERSP'
    cd.sensor_fit = 'HORIZONTAL'
    cd.sensor_width = 36.0
    cd.lens = ROOM_F_PX * SCALE / res_w * cd.sensor_width
    cd.shift_x = (x_p - ROOM_VPX) * SCALE / res_w   # frame centre on the prop (the camera is also moved, below)
    cd.shift_y = -(yc - ROOM_HORIZON_Y) * SCALE / res_w
    cd.clip_end = 2000
    cam = bpy.data.objects.new('cam', cd)
    cam['x_p'] = x_p
    sc.collection.objects.link(cam)
    h_units = (ROOM_BASE_Y - ROOM_HORIZON_Y) / UNIT
    # the prop is at the world origin; the camera is offset so the prop appears (x_p - ROOM_VPX) px from the principal axis
    cam.location = Vector(((ROOM_VPX - x_p) / UNIT, -ROOM_F_PX / UNIT, h_units))
    cam.rotation_euler = (math.radians(90), 0, 0)   # level, looking along +Y
    sc.camera = cam
    sc.render.resolution_x = res_w
    sc.render.resolution_y = res_h
    sc.render.resolution_percentage = 100
    return cam


def camera(target, elev_deg, ortho_w, res_w, res_h, dist=120, azim_deg=0):
    sc = bpy.context.scene
    cd = bpy.data.cameras.new('cam')
    cd.type = 'ORTHO'
    cd.ortho_scale = ortho_w * max(res_w, res_h) / res_w   # ortho_scale spans the larger side
    cd.clip_end = 1000
    cam = bpy.data.objects.new('cam', cd)
    sc.collection.objects.link(cam)
    e = math.radians(elev_deg)
    a = math.radians(azim_deg)
    off = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * dist
    cam.location = Vector(target) + off
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = cam
    sc.render.resolution_x = res_w
    sc.render.resolution_y = res_h
    sc.render.resolution_percentage = 100
    return cam


# ----------------------------------------------------------------------------- materials
def mat(name, base=(0.5, 0.5, 0.5), rough=0.5, metal=0.0, bump=0.0, bump_scale=60.0, bump_detail=8.0,
        coat=0.0, coat_rough=0.1, trans=0.0, ior=1.45, emit=None, emit_strength=0.0, alpha=1.0,
        bevel=0.04, noise_color=0.0, aniso=0.0, stripe=0.0, stripe_scale=300.0, sheen=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nodes, links = nt.nodes, nt.links
    b = nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*base, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['IOR'].default_value = ior
    b.inputs['Alpha'].default_value = alpha
    if 'Coat Weight' in b.inputs:
        b.inputs['Coat Weight'].default_value = coat
        b.inputs['Coat Roughness'].default_value = coat_rough
    if trans:
        b.inputs['Transmission Weight'].default_value = trans
    if aniso and 'Anisotropic' in b.inputs:
        b.inputs['Anisotropic'].default_value = aniso
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = emit_strength
    texcoord = nodes.new('ShaderNodeTexCoord')
    normal_src = None
    if bevel:
        bv = nodes.new('ShaderNodeBevel')
        bv.inputs['Radius'].default_value = bevel
        bv.samples = 6
        normal_src = bv.outputs['Normal']
    if bump:
        n = nodes.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = bump_scale
        n.inputs['Detail'].default_value = bump_detail
        links.new(texcoord.outputs['Object'], n.inputs['Vector'])
        bp = nodes.new('ShaderNodeBump')
        bp.inputs['Strength'].default_value = bump
        bp.inputs['Distance'].default_value = 0.02
        links.new(n.outputs['Fac'], bp.inputs['Height'])
        if normal_src:
            links.new(normal_src, bp.inputs['Normal'])
        normal_src = bp.outputs['Normal']
    if stripe:  # fine linear grooves (brushed metal / ribbing) along Z
        w = nodes.new('ShaderNodeTexWave')
        w.wave_type = 'BANDS'
        w.bands_direction = 'Z'
        w.inputs['Scale'].default_value = stripe_scale
        w.inputs['Distortion'].default_value = 0.4
        links.new(texcoord.outputs['Object'], w.inputs['Vector'])
        sb = nodes.new('ShaderNodeBump')
        sb.inputs['Strength'].default_value = stripe
        sb.inputs['Distance'].default_value = 0.01
        links.new(w.outputs['Fac'], sb.inputs['Height'])
        if normal_src:
            links.new(normal_src, sb.inputs['Normal'])
        normal_src = sb.outputs['Normal']
    if normal_src:
        links.new(normal_src, b.inputs['Normal'])
    if noise_color:
        n2 = nodes.new('ShaderNodeTexNoise')
        n2.inputs['Scale'].default_value = 12
        n2.inputs['Detail'].default_value = 10
        links.new(texcoord.outputs['Object'], n2.inputs['Vector'])
        mix = nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.inputs['Factor'].default_value = noise_color
        mix.inputs['A'].default_value = (*base, 1)
        mix.inputs['B'].default_value = (base[0] * 0.55, base[1] * 0.55, base[2] * 0.55, 1)
        links.new(n2.outputs['Fac'], mix.inputs['Factor'])
        links.new(mix.outputs['Result'], b.inputs['Base Color'])
    return m


def image_mat(name, path, rough=0.5, bump=0.0, bevel=0.0, coat=0.0, metal=0.0, tint=None):
    m = mat(name, rough=rough, bevel=bevel, bump=bump, coat=coat, metal=metal)
    nt = m.node_tree
    img = nt.nodes.new('ShaderNodeTexImage')
    img.image = bpy.data.images.load(path)
    uv = nt.nodes.new('ShaderNodeUVMap')
    nt.links.new(uv.outputs['UV'], img.inputs['Vector'])
    nt.links.new(img.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color'])
    return m


# ----------------------------------------------------------------------------- primitives
def _finish(o, m, smooth=True):
    if m:
        o.data.materials.append(m)
    if smooth:
        for p in o.data.polygons:
            p.use_smooth = True
    return o


def box(name, size, loc, m=None, bevel=0.0, seg=3, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    o.rotation_euler = rot
    if bevel:
        md = o.modifiers.new('bv', 'BEVEL')
        md.width = bevel
        md.segments = seg
        md.limit_method = 'ANGLE'
        md.angle_limit = math.radians(30)
        bpy.ops.object.modifier_apply(modifier='bv')
    return _finish(o, m)


def cyl(name, r, h, loc, m=None, rot=(0, 0, 0), verts=64, bevel=0.0, r2=None):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=(r if r2 is None else r2), depth=h, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.rotation_euler = rot
    if bevel:
        md = o.modifiers.new('bv', 'BEVEL')
        md.width = bevel
        md.segments = 3
        md.limit_method = 'ANGLE'
        bpy.ops.object.modifier_apply(modifier='bv')
    return _finish(o, m)


def sphere(name, r, loc, m=None, scale=(1, 1, 1), seg=64):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=seg, ring_count=seg // 2)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    return _finish(o, m)


def torus(name, R, r, loc, m=None, rot=(0, 0, 0), seg=96):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=loc, major_segments=seg, minor_segments=24)
    o = bpy.context.active_object
    o.name = name
    o.rotation_euler = rot
    return _finish(o, m)


def rrect_prism(name, w, d, h, rad, loc, m=None, bevel=0.0, seg=10):
    """Rounded-corner rectangular prism (footprint w x d, corner radius rad, height h), z from loc.z up."""
    bm = bmesh.new()
    pts = []
    for cx, cy, a0 in ((w / 2 - rad, d / 2 - rad, 0), (-w / 2 + rad, d / 2 - rad, 90),
                       (-w / 2 + rad, -d / 2 + rad, 180), (w / 2 - rad, -d / 2 + rad, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            pts.append((cx + rad * math.cos(a), cy + rad * math.sin(a)))
    v0 = [bm.verts.new((x, y, 0)) for x, y in pts]
    f = bm.faces.new(v0)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    vs = [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=vs, vec=(0, 0, h))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    bpy.context.view_layer.objects.active = o
    if bevel:
        md = o.modifiers.new('bv', 'BEVEL')
        md.width = bevel
        md.segments = 3
        md.limit_method = 'ANGLE'
        md.angle_limit = math.radians(35)
        bpy.ops.object.modifier_apply(modifier='bv')
    return _finish(o, m)


def boolean(a, b, op='DIFFERENCE'):
    md = a.modifiers.new('bool', 'BOOLEAN')
    md.operation = op
    md.object = b
    md.solver = 'EXACT'
    bpy.context.view_layer.objects.active = a
    bpy.ops.object.modifier_apply(modifier='bool')
    bpy.data.objects.remove(b, do_unlink=True)


def empty(name, loc):
    o = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    return o


def floor_plane(size=200, wall_y=None):
    """Shadow-catching surface: the counter (z=0) or, with wall_y, a vertical wall behind the object."""
    bpy.ops.mesh.primitive_plane_add(size=size, location=(0, wall_y if wall_y is not None else 0, 0))
    o = bpy.context.active_object
    o.name = 'floor'
    if wall_y is not None:
        o.rotation_euler = (math.radians(90), 0, 0)
    m = mat('floor_m', base=(0.5, 0.5, 0.5), rough=0.8, bevel=0)
    o.data.materials.append(m)
    o.is_shadow_catcher = True
    return o


# ----------------------------------------------------------------------------- rendering
def _render_to_array(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(path)
    w, h = img.size
    a = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)[::-1]  # top row first
    bpy.data.images.remove(img)
    return a


def render_pair(name, outdir, anchors, shadow=True, crop_pad=0, ox_anchor=None):
    """Render object (floor hidden) and shadow-only pass (objects invisible to camera, floor = shadow catcher).
    Returns meta: object size, shadow offset/size, anchors in logical px relative to the object's top-left."""
    sc = bpy.context.scene
    cam = sc.camera
    fl = bpy.data.objects.get('floor')
    objs = [o for o in sc.objects if o.type in ('MESH',) and o.name != 'floor']
    # logical px per render px (1 Blender unit = UNIT logical px)
    front_y = 0.0
    if cam.data.type == 'PERSP':
        # Props touch the bench along their FRONT edge at ROOM_BASE_Y, so the camera is ROOM_F_PX/UNIT units from that edge
        # (a tray is nearer at its front edge than at its middle: its front line is wider than its back line).
        pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
        front_y = min(p.y for p in pts)
        mid_x = (min(p.x for p in pts) + max(p.x for p in pts)) / 2   # geometric centre, models are not all built on x = 0
        cam.location.y = front_y - ROOM_F_PX / UNIT
        cam.location.x = mid_x + (ROOM_VPX - cam['x_p']) / UNIT
        bpy.context.view_layer.update()
    LP = (1.0 / SCALE) if cam.data.type == 'PERSP' else UNIT * cam.data.ortho_scale / max(sc.render.resolution_x, sc.render.resolution_y)
    if fl:
        fl.hide_render = True
    a = _render_to_array(os.path.join(outdir, f'{name}_obj_raw.png'))
    ys, xs = np.where(a[..., 3] > 0.02)
    x0, x1, y0, y1 = xs.min() - crop_pad, xs.max() + 1 + crop_pad, ys.min() - crop_pad, ys.max() + 1 + crop_pad
    x0, y0 = max(0, x0), max(0, y0)
    obj = a[y0:y1, x0:x1]
    meta = {'w': round((x1 - x0) * LP, 2), 'h': round((y1 - y0) * LP, 2), 'px': [int(x1 - x0), int(y1 - y0)]}
    save_png(obj, os.path.join(outdir, f'{name}.png'))
    meta['anchors'] = {}
    rw, rh = sc.render.resolution_x, sc.render.resolution_y
    if cam.data.type == 'PERSP':
        # Where the centre of the prop's front edge (the spot it was placed on the bench) lands inside the cropped sprite. With a
        # perspective camera the visible side faces make the sprite lopsided, so the game places the sprite by this.
        co0 = world_to_camera_view(sc, cam, Vector((mid_x, front_y, 0)))   # centre of the front edge
        meta['ox'] = round((co0.x * rw - x0) * LP, 2)
    for k, e in anchors.items():
        co = world_to_camera_view(sc, cam, Vector(e.matrix_world.translation))
        px, py = co.x * rw, (1 - co.y) * rh
        meta['anchors'][k] = [round((px - x0) * LP, 2), round((py - y0) * LP, 2)]
    if shadow and fl:
        fl.hide_render = False
        for o in objs:
            o.visible_camera = False
        s = _render_to_array(os.path.join(outdir, f'{name}_sh_raw.png'))
        for o in objs:
            o.visible_camera = True
        # Shadow catcher: shadow = alpha. Keep as black with that alpha, trimmed.
        al = s[..., 3]
        al = np.clip(al, 0, 1)
        sy, sx = np.where(al > 0.015)
        if len(sx):
            sx0, sx1, sy0, sy1 = sx.min(), sx.max() + 1, sy.min(), sy.max() + 1
            sh = np.zeros((sy1 - sy0, sx1 - sx0, 4), np.float32)
            sh[..., 3] = al[sy0:sy1, sx0:sx1]
            save_png(sh, os.path.join(outdir, f'{name}_shadow.png'))
            meta['shadow'] = {'dx': round((sx0 - x0) * LP, 2), 'dy': round((sy0 - y0) * LP, 2),
                              'w': round((sx1 - sx0) * LP, 2), 'h': round((sy1 - sy0) * LP, 2)}
    if ox_anchor and ox_anchor in meta['anchors']:
        meta['ox'] = meta['anchors'][ox_anchor][0]
    for f in os.listdir(outdir):
        if f.endswith('_raw.png') and f.startswith(name + '_'):
            os.remove(os.path.join(outdir, f))
    return meta


def save_png(arr, path, fmt='PNG'):
    h, w = arr.shape[:2]
    img = bpy.data.images.new('tmp', w, h, alpha=True)
    img.pixels = arr[::-1].reshape(-1).tolist()
    img.filepath_raw = path
    img.file_format = fmt
    img.save()
    bpy.data.images.remove(img)


def pil_free_texture(path, w, h, painter):
    """Create an image file from a numpy painter(w,h)->float32 RGBA array (used for labels / contact sheet)."""
    arr = painter(w, h)
    save_png(arr, path)
    return path
