import json
from PIL import Image, ImageDraw, ImageFont
meta=json.load(open('src/data/satellite.json'))
campus=json.load(open('src/data/campus.json',encoding='utf-8'))
osm=json.load(open('data/osm.json',encoding='utf-8'))
MPP=meta['metersPerPixel']; W=meta['pxW']; H=meta['pxH']
S=0.5
im=Image.open('public/maps/campus/satellite_z18.jpg').resize((int(W*S),int(H*S)))
d=ImageDraw.Draw(im,'RGBA')
def px(p): return (p[0]/MPP*S+W*S/2, p[1]/MPP*S+H*S/2)
for w in campus['water']:
    for r in w['pts']: d.polygon([px(p) for p in r], fill=(40,110,220,90), outline=(60,150,255,180))
for g in campus['grass']:
    for r in g['pts']: d.polygon([px(p) for p in r], fill=(40,180,70,45))
for g in osm['wood']:
    d.polygon([px(p) for p in g['pts']], fill=(20,80,30,80))
for s in campus['sports']:
    for r in s['pts']: d.polygon([px(p) for p in r], fill=(220,90,40,60), outline=(255,120,60,200))
for b in campus['buildings']:
    for r in b['pts']: d.polygon([px(p) for p in r], outline=(255,60,60,230), fill=(255,80,80,35))
colors={'primary':(255,220,0,255),'secondary':(255,170,0,255),'tertiary':(255,140,0,255),'residential':(0,220,255,220),'service':(160,160,160,180),'trunk':(255,255,0,255),'motorway':(255,255,0,255)}
for r in osm['roads']:
    col=colors.get(r['k'],(0,255,180,150))
    d.line([px(p) for p in r['pts']], fill=col, width=2 if r['k'] in ('primary','secondary','motorway','trunk') else 1)
im.save('data/overlay.jpg', quality=88)
print('saved', im.size)
