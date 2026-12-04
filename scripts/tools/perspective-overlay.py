"""Annotate a 2x screenshot of the game (2560x1440 = room_bg pixel space) with the perspective evidence lines.
usage: python3 scripts/tools/perspective-overlay.py <screenshot.png> <out.png> [--before]
Measured on room_bg.webp (2560x1440 px). Logical px (1280x720) are half of these."""
import sys, json
from PIL import Image, ImageDraw, ImageFont, ImageEnhance
src, out = sys.argv[1], sys.argv[2]
before = '--before' in sys.argv
im = Image.open(src).convert('RGB')
im = ImageEnhance.Brightness(im).enhance(1.35)
d = ImageDraw.Draw(im, 'RGBA')
font = ImageFont.truetype('/System/Library/Fonts/Menlo.ttc', 22)
small = ImageFont.truetype('/System/Library/Fonts/Menlo.ttc', 18)
W, H = im.size
VPX, HOR = 1280, 330            # used by the renders: logical (640, 165)
Y_BACK, Y_FRONT = 839, 1031     # bench top: back edge / front edge, measured (slope < 0.3 % over 1600 px)
def line(p, q, c, w=3): d.line([p, q], fill=c, width=w)
def dashed(p, q, c, w=2, dash=18, gap=12):
    import math
    L = math.hypot(q[0]-p[0], q[1]-p[1]); n = int(L // (dash+gap)) + 1
    for i in range(n):
        a = i*(dash+gap)/L; b = min(1, (i*(dash+gap)+dash)/L)
        d.line([(p[0]+(q[0]-p[0])*a, p[1]+(q[1]-p[1])*a), (p[0]+(q[0]-p[0])*b, p[1]+(q[1]-p[1])*b)], fill=c, width=w)
def txt(xy, s, c=(255,255,255,255), f=font):
    x, y = xy; bb = d.textbbox((x, y), s, font=f); d.rectangle((bb[0]-4, bb[1]-2, bb[2]+4, bb[3]+2), fill=(0,0,0,170)); d.text((x, y), s, fill=c, font=f)
CY, CG, CM, CW = (255,235,90,255), (110,255,150,255), (255,120,255,255), (255,255,255,255)
# horizon band (sink-rim VP y=329, rim widths y~384; shelf top face visible => above 347)
d.rectangle((0, 330, W, 385), fill=(120,200,255,60)); line((0, 330), (W, 330), (120,200,255,255), 3)
txt((20, 290), 'horizon used y=330 (band 330-385 = logical 165-192)', (170,220,255,255))
# VP x band (frame centre 1280; sink 1480; bench legs ~1062)
d.rectangle((1280-240, 0, 1280+240, H), fill=(255,120,255,28)); line((1280, 0), (1280, H), CM, 2)
txt((1280-230, 20), 'depth VP x used 1280 (+-240)', CM)
# bench top plane
line((0, Y_BACK), (W, Y_BACK), CY, 4); line((0, Y_FRONT), (W, Y_FRONT), CY, 4)
txt((20, Y_BACK-34), 'bench back edge y=839 (horizontal, level camera)', CY); txt((1500, Y_FRONT+6), 'bench front edge y=1031', CY)
# verticals
line((2185, 150), (2185, 1300), CG, 3); txt((1960, 1310), 'door frame x=2185 +-1 (vertical)', CG, small)
line((1820, 280), (1820, 640), CG, 3); txt((1640, 250), 'pipe x~1820 +-4', CG, small)
line((1860, 346), (2140, 346), CG, 3); txt((1900, 300), 'shelf top y=346', CG, small)
# sink rim edges fitted, extended to the VP they imply
dashed((1778, 870), (1480, 329), CW, 3); dashed((2103, 870), (1480, 329), CW, 3)
d.ellipse((1480-10, 329-10, 1480+10, 329+10), outline=CW, width=3); txt((1500, 330), 'sink-rim VP (1480,329)', CW, small)
# props: front contact line and depth rays to the VP
LAY = json.load(open('/dev/stdin')) if False else None
base = 1004 if not before else 1026
xs = {'contact': 68, 'loupe': 232, 'tray dev': 340, 'tray stop': 485, 'tray fix': 630, 'enlarger': 800 if not before else 775, 'bottle': 930 if not before else 900}
meta = json.load(open('src/stations/propMeta.json'))
halfw = {'contact': 40, 'loupe': 20, 'tray dev': 66, 'tray stop': 66, 'tray fix': 66, 'enlarger': 92, 'bottle': 22}
for name, x in xs.items():
    cx = x * 2; hw = halfw[name] * 2
    for sx in (cx - hw, cx + hw):
        dashed((sx, base), (VPX, 330), (255,160,60,200), 2, 14, 14)
    line((cx - hw, base), (cx + hw, base), (255,160,60,255), 4)
    d.ellipse((cx-6, base-6, cx+6, base+6), fill=(255,160,60,255))
txt((20, base+52), ('before: props perched on the front edge (base y=1026), upright ortho renders' if before else 'after: front contact line y=1004 (11 px inside the edge); rays = depth lines every prop edge should follow'), (255,190,110,255), small)
im.save(out)
