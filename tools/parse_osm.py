import xml.etree.ElementTree as ET, json, math

META = json.load(open('src/data/satellite.json'))
Z = META['z']; MPP = META['metersPerPixel']; PX = 256 * (2 ** Z)
ox = (META['x0'] + (META['pxW'] / 256) / 2) * 256
oy = (META['y0'] + (META['pxH'] / 256) / 2) * 256

def merc(lon, lat):
    x = (lon + 180.0) / 360.0 * PX
    r = math.radians(lat)
    y = (1.0 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2.0 * PX
    return x, y

def world(lon, lat):
    x, y = merc(lon, lat)
    return ((x - ox) * MPP, (y - oy) * MPP)

root = ET.parse('data/osm.xml').getroot()
nodes = {n.get('id'): (float(n.get('lon')), float(n.get('lat'))) for n in root.findall('node')}

def ring(nds):
    pts = [world(*nodes[r]) for r in nds if r in nodes]
    if len(pts) > 3 and math.dist(pts[0], pts[-1]) < 1.5:
        pts = pts[:-1]
    return pts

out = {'roads': [], 'water': [], 'green': [], 'pitch': [], 'wood': [], 'parking': []}

for w in root.findall('way'):
    tags = {t.get('k'): t.get('v') for t in w.findall('tag')}
    nds = [nd.get('ref') for nd in w.findall('nd')]
    pts = ring(nds)
    if len(pts) < 2: continue
    name = tags.get('name', '')
    hw = tags.get('highway')
    if hw:
        if hw in ('footway','path','steps','cycleway','pedestrian','corridor','bridleway','track','proposed','construction'): continue
        out['roads'].append({'n': name, 'k': hw, 'pts': [[round(x,1),round(z,1)] for x,z in pts]})
    if tags.get('natural') == 'water' or tags.get('waterway') in ('riverbank',):
        if len(pts) >= 3: out['water'].append({'n': name, 'pts': [[round(x,1),round(z,1)] for x,z in pts]})
    if tags.get('natural') == 'wood' and len(pts) >= 3:
        out['wood'].append({'n': name, 'pts': [[round(x,1),round(z,1)] for x,z in pts]})
    if tags.get('landuse') in ('grass','education','forest','meadow','recreation_ground','village_green','pitch') and len(pts) >= 3:
        out['green'].append({'n': name, 'k': tags['landuse'], 'pts': [[round(x,1),round(z,1)] for x,z in pts]})
    if tags.get('leisure') in ('pitch','track','stadium','sports_centre','park') and len(pts) >= 3:
        out['pitch'].append({'n': name, 'k': tags.get('leisure'), 's': tags.get('sport',''), 'pts': [[round(x,1),round(z,1)] for x,z in pts]})
    if tags.get('amenity') == 'parking' and len(pts) >= 3:
        out['parking'].append({'n': name, 'pts': [[round(x,1),round(z,1)] for x,z in pts]})

def inside(pts):
    return any(-1400 < x < 1400 and -1550 < z < 1550 for x, z in pts)
for k in out:
    out[k] = [f for f in out[k] if inside(f['pts'])]

json.dump(out, open('data/osm.json','w',encoding='utf-8'), ensure_ascii=False, separators=(',',':'))
print({k: len(v) for k,v in out.items()})
print('ROADS:', ' | '.join(sorted({r['n'] for r in out['roads'] if r['n']})))
