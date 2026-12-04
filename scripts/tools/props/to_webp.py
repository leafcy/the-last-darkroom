"""PNG -> WebP (with alpha) for the rendered props, using Blender's own encoder.
blender -b -P scripts/tools/props/to_webp.py -- <pngdir> <outdir> [meta.json]"""
import bpy, sys, os, json
a = sys.argv[sys.argv.index('--') + 1:]
src, dst = a[0], a[1]
os.makedirs(dst, exist_ok=True)
meta = json.load(open(os.path.join(src, 'props_meta.json')))
names = []
for k, v in meta.items():
    names.append(k)
    if 'shadow' in v:
        names.append(k + '_shadow')
for n in names:
    p = os.path.join(src, n + '.png')
    if not os.path.exists(p):
        print('missing', n); continue
    img = bpy.data.images.load(p)
    sc = bpy.context.scene
    sc.render.image_settings.file_format = 'WEBP'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.render.image_settings.quality = 88
    img.save_render(os.path.join(dst, n + '.webp'), scene=sc)
    bpy.data.images.remove(img)
    print('ok', n)

out = {k: {kk: vv for kk, vv in v.items() if kk != 'px'} for k, v in meta.items()}
if len(a) > 2:
    json.dump(out, open(a[2], 'w'), indent=1)
