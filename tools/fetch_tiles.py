import math, os, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from PIL import Image

WEST, EAST, SOUTH, NORTH = 119.1940, 119.2155, 26.0190, 26.0440
Z = 18
OUT = 'public/maps/campus/satellite_z18.jpg'
if len(sys.argv) > 1: OUT = sys.argv[1]
if len(sys.argv) > 2: Z = int(sys.argv[2])

def deg2num(lon, lat, z):
    n = 2 ** z
    x = (lon + 180.0) / 360.0 * n
    r = math.radians(lat)
    y = (1.0 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2.0 * n
    return x, y

x0, y0 = deg2num(WEST, NORTH, Z)
x1, y1 = deg2num(EAST, SOUTH, Z)
tx0, ty0, tx1, ty1 = math.floor(x0), math.floor(y0), math.floor(x1), math.floor(y1)
tw, th = tx1 - tx0 + 1, ty1 - ty0 + 1
print(f'z{Z} tiles {tw}x{th} = {tw*th}, x {tx0}-{tx1} y {ty0}-{ty1}')
img = Image.new('RGB', (tw*256, th*256))

def get(args):
    tx, ty = args
    url = f'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{Z}/{ty}/{tx}'
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'RacerCN/1.0'})
            with urllib.request.urlopen(req, timeout=25) as r:
                data = r.read()
            if len(data) < 500: raise ValueError('small')
            return tx, ty, data
        except Exception:
            time.sleep(0.5 * (attempt + 1))
    print('FAIL', tx, ty)
    return tx, ty, None

jobs = [(x, y) for y in range(ty0, ty1+1) for x in range(tx0, tx1+1)]
done = 0
with ThreadPoolExecutor(max_workers=12) as ex:
    for tx, ty, data in ex.map(get, jobs):
        if data:
            tile = Image.open(BytesIO(data)).convert('RGB')
            img.paste(tile, ((tx-tx0)*256, (ty-ty0)*256))
        done += 1
        if done % 60 == 0: print('tiles', done, '/', len(jobs))

os.makedirs(os.path.dirname(OUT), exist_ok=True)
img.save(OUT, quality=86, optimize=True)

# tile-edge bbox in lon/lat
def num2deg(x, y, z):
    n = 2 ** z
    lon = x / n * 360.0 - 180.0
    lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / n))))
    return lon, lat
w, n = num2deg(tx0, ty0, Z)
e, s = num2deg(tx1 + 1, ty1 + 1, Z)
import json
meta = {'z': Z, 'x0': tx0, 'y0': ty0, 'x1': tx1, 'y1': ty1,
        'west': w, 'east': e, 'south': s, 'north': n,
        'pxW': img.size[0], 'pxH': img.size[1],
        'metersPerPixel': 156543.03392 * math.cos(math.radians((n + s) / 2)) / (2 ** Z)}
json.dump(meta, open('src/data/satellite.json', 'w'), indent=1)
print('saved', OUT, img.size, meta)
