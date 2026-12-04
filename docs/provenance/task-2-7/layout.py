from PIL import Image, ImageOps
from pathlib import Path
import json
D=Path.cwd(); O=D/'ready'; O.mkdir(exist_ok=True)
B=Path.home()/'Projects/the-last-darkroom/public/assets/plates'
W,H=1800,1200
R=Image.Resampling.LANCZOS
def source(key):
    im=Image.open(D/(key+'.png')).convert('RGBA')
    a=im.getchannel('A'); box=a.point(lambda n:255 if n>=20 else 0).getbbox()
    if not box or a.getextrema()[0]>10: raise ValueError(f'No real alpha: {key}')
    return im.crop(box)
def tone(im, table):
    levels=[round(table[0]+(table[1]-table[0])*i/255) for i in range(256)]
    g=ImageOps.grayscale(im).point(levels);return Image.merge('RGBA',(g,g,g,im.getchannel('A')))
def place(im, box, table=(0,255), opacity=1.0):
    x,y,X,Y=box
    v=tone(im.resize((X-x,Y-y),R),table)
    if opacity!=1:v.putalpha(v.getchannel('A').point(lambda a:round(a*opacity)))
    c=Image.new('RGBA',(W,H));c.alpha_composite(v,(x,y));return c
def put(key,im):
    f=O/(key+'.webp');im.save(f,format='WEBP',lossless=True,method=6,exact=False)
    v=Image.open(f).convert('RGBA');assert v.size==(W,H);assert v.getchannel('A').getextrema()[0]==0;assert f.stat().st_size<=409600,(key,f.stat().st_size)
    return {'name':f.name,'bytes':f.stat().st_size,'bounds':v.getchannel('A').getbbox(),'transform':entries.get(key)}
def composite(plate,keys,preview):
    base=Image.open(B/plate).convert('RGBA')
    for k in keys:base.alpha_composite(Image.open(O/(k+'.webp')).convert('RGBA'))
    base.convert('RGB').save(O/(preview+'.jpg'),quality=88)
    return base
entries={}
report=[]
for key,box,levels in [
    ('fig_ilse',(238,330,436,668),(2,174)),
    ('fig_tomas',(559,333,791,668),(4,187)),
    ('fig_june',(909,307,1111,668),(2,177)),
]:
    if (D/(key+'.png')).exists():
        entries[key]={'box':box,'tones':levels}
        report.append(put(key,place(source(key),box,levels)))
if (D/'mara_combined.png').exists():
    a=source('mara_combined'); w,h=a.size
    x,y,X,Y=1210,249,1689,668
    # Pin fingertips, wrist/cuff, elbow, head, and hanging wrist to game geometry.
    ss=[0,.151,.216,.586,.75,1]
    tt=[0,120,186,264,350,X-x]
    zones=[]
    for i in range(len(ss)-1):
        l,r=ss[i]*w,ss[i+1]*w
        dy1=round(max(0,1-tt[i]/264)*14*h/(Y-y));dy2=round(max(0,1-tt[i+1]/264)*14*h/(Y-y))
        zones.append(((tt[i],0,tt[i+1],Y-y),(l,-dy1,l,h-dy1,r,h-dy2,r,-dy2)))
    a=a.transform((X-x,Y-y),Image.Transform.MESH,zones,Image.Resampling.BICUBIC)
    g=ImageOps.grayscale(a)
    curve=[int(v*.82) if v<=42 else min(248,round(34+214*((v-42)/213)**.58)) for v in range(256)]
    graded=g.point(curve)
    # Protect the unreadable face, resting hand, and exposed left wrist from the sweater grade.
    graded.paste(g.crop((0,0,X-x,158)),(0,0))
    graded.paste(g.crop((0,0,120,Y-y)),(0,0))
    from PIL import ImageFilter, ImageDraw
    wrist_mask=Image.new('L',a.size,0)
    ImageDraw.Draw(wrist_mask).polygon([(422,377),(X-x,372),(X-x,Y-y),(414,Y-y)],fill=255)
    graded=Image.composite(g,graded,wrist_mask.filter(ImageFilter.GaussianBlur(8)))
    a=Image.merge('RGBA',(graded,graded,graded,a.getchannel('A')))
    shared=Image.new('RGBA',(W,H));shared.alpha_composite(a,(x,y))
    # Extend the lower waist into the desk occlusion instead of leaving a hovering waistline.
    from PIL import ImageDraw, ImageChops
    hem=a.crop((0,310,X-x,Y-y)).resize((X-x,158),R)
    shared.paste((0,0,0,0),(x,y+310,X,1200))
    shared.alpha_composite(hem,(x,y+310))
    # Raise the sleeve edge on viewer-right; at (1660,645) the program's watch must cover skin.
    band=shared.crop((1628,556,1696,720))
    shifted=Image.new('RGBA',band.size)
    for t0,t1,s0,s1 in [(0,64,0,96),(64,86,96,123),(86,164,123,164)]:
        shifted.paste(band.crop((0,s0,68,s1)).resize((68,t1-t0),R),(0,t0))
    fade=Image.new('L',band.size,0)
    fw=ImageDraw.Draw(fade)
    for xx in range(68):
        fw.line((xx,0,xx,163),fill=round(255*min(1,xx/25)))
    shared.paste(Image.composite(shifted,band,fade),(1628,556))
    occ=Image.new('L',(W,H),255)
    ImageDraw.Draw(occ).polygon([(0,668),(1200,668),(1500,670),(1580,681),(1612,698),(1650,720),(1678,741),(1680,1200),(0,1200)],fill=0)
    # The photo's table masks the waist; retain the wrist but ease out its very last pixels.
    for yy in range(674,717):
        end=max(1650,1688-(yy-674)//2)
        ImageDraw.Draw(occ).line(((end,yy),(1689,yy)),fill=max(0,255-(yy-674)*6))
    shared.putalpha(ImageChops.multiply(shared.getchannel('A'),occ))
    arm=(0,437,1474,568)
    hand=Image.new('RGBA',(W,H)); hand.paste(shared.crop(arm),arm[:2])
    body=shared.copy();body.paste((0,0,0,0),arm)
    for k,im in [('fig_mara_body',body),('fig_mara_hand',hand)]:
        entries[k]={'box':(x,y,X,Y),'split':arm,'shared_source':'mara_combined.png'}
        report.append(put(k,im))
if all((O/(k+'.webp')).exists() for k in ('fig_ilse','fig_tomas','fig_june','fig_mara_body','fig_mara_hand')):
    c=composite('plate_clubroom.webp',('fig_ilse','fig_tomas','fig_june','fig_mara_body','fig_mara_hand'),'f14a-wide')
    c.crop((0,0,1404,1200)).convert('RGB').save(O/'p1-narrow.jpg',quality=90)
def register_xy(im, xsrc, ysrc, xs, ys):
    w,h=im.size;ox,oy=xs[0],ys[0]
    zones=[]
    for i in range(len(xs)-1):
        for j in range(len(ys)-1):
            l,r=xsrc[i]*w,xsrc[i+1]*w; t,b=ysrc[j]*h,ysrc[j+1]*h
            zones.append(((xs[i]-ox,ys[j]-oy,xs[i+1]-ox,ys[j+1]-oy),(l,t,l,b,r,b,r,t)))
    a=im.transform((xs[-1]-ox,ys[-1]-oy),Image.Transform.MESH,zones,Image.Resampling.BICUBIC)
    return a,(ox,oy,xs[-1],ys[-1])
k='fig_mara_back'
if (D/(k+'.png')).exists():
    a,box=register_xy(source(k),[0,.25,.58,1],[0,.18,.31,.42,1],[1080,1220,1450,1668],[320,470,540,600,1190])
    entries[k]={'box':box,'calibration':'hair, camera, and tripod feet; darker photographic grayscale'}
    back=place(a,box,(4,231))
    hem=back.crop((1370,1120,1668,1190)).resize((298,80),R)
    back.paste(hem,(1370,1120))
    report.append(put(k,back))
k='refl_mara_camera'
if (D/(k+'.png')).exists():
    a,box=register_xy(source(k),[0,.48,.70,1],[0,.20,.38,1],[1118,1296,1350,1465],[252,323,365,640])
    entries[k]={'box':box,'calibration':'camera and bare wrist; reflection already pictured in mirror orientation','alpha':.7}
    report.append(put(k,place(a,box,(12,134),opacity=.7)))
if (O/'fig_mara_back.webp').exists():composite('plate_clubroom.webp',('fig_mara_back',),'f11-back')
if (O/'refl_mara_camera.webp').exists():composite('plate_window_night.webp',('refl_mara_camera',),'f13-reflection')
print(json.dumps(report,ensure_ascii=False,indent=2))
