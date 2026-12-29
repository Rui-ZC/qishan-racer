import json, math, shapefile
from pyproj import Transformer

SRC = 'data/refs-fjnu/shp/FujianNormalUniversitymodel'
META = json.load(open('src/data/satellite.json', encoding='utf-8'))
Z = META['z']; MPP = META['metersPerPixel']; PX = 256 * (2 ** Z)
# world origin = mosaic pixel center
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

def rdp(pts, eps=1.1):
    if len(pts) < 3: return pts
    def d(p, a, b):
        ax, az = a; bx, bz = b; px, pz = p
        dx, dz = bx - ax, bz - az
        L = dx * dx + dz * dz
        if L == 0: return math.hypot(px - ax, pz - az)
        t = max(0, min(1, ((px - ax) * dx + (pz - az) * dz) / L))
        return math.hypot(px - (ax + t * dx), pz - (az + t * dz))
    dmax, idx = 0, 0
    for i in range(1, len(pts) - 1):
        dd = d(pts[i], pts[0], pts[-1])
        if dd > dmax: dmax, idx = dd, i
    if dmax > eps:
        return rdp(pts[:idx+1], eps)[:-1] + rdp(pts[idx:], eps)
    return [pts[0], pts[-1]]

def area(pts):
    s = 0
    for i in range(len(pts)):
        x1, z1 = pts[i]; x2, z2 = pts[(i+1) % len(pts)]
        s += x1 * z2 - x2 * z1
    return abs(s) / 2

tr = Transformer.from_crs('EPSG:32650', 'EPSG:4326', always_xy=True)
r = shapefile.Reader(SRC, encoding='gbk')
fields = [f[0] for f in r.fields[1:]]
out = {'buildings': [], 'water': [], 'grass': [], 'sports': [], 'roads': []}
all_names = []

for shp, rec in zip(r.shapes(), r.records()):
    tags = dict(zip(fields, rec))
    typ = (tags.get('Type') or '').strip()
    name = (tags.get('Name') or '').strip() or (tags.get('SName') or '').strip()
    pts = []
    parts = list(shp.parts) + [len(shp.points)]
    for i in range(len(parts) - 1):
        ring = shp.points[parts[i]:parts[i+1]]
        ring = [world(*tr.transform(x, y)) for x, y in ring]
        if len(ring) > 3 and math.dist(ring[0], ring[-1]) < 3:
            ring = ring[:-1]
        ring = rdp(ring, 1.2)
        if len(ring) >= 3:
            pts.append([[round(x, 1), round(z, 1)] for x, z in ring])
    if not pts: continue
    a = sum(area(p) for p in pts)

    def emit(bucket, extra=None):
        item = {'n': name, 'a': round(a), 'pts': pts}
        if extra: item.update(extra)
        out[bucket].append(item)

    if typ in ('宿舍楼', '教学设施', '办公楼', '公共服务设施', '体育设施'):
        if a < 60: continue
        h = tags.get('Height') or 0
        floors = tags.get('flnumber') or 0
        if not h or h <= 0:
            h = floors * 3.4 if floors and floors > 0 else {'宿舍楼': 26, '教学设施': 20, '办公楼': 18, '公共服务设施': 14, '体育设施': 12}.get(typ, 15)
        flat_keys = ('田径场', '操场', '足球场', '篮球场', '排球场', '网球场', '羽毛球场', '跑道', '绿地')
        if typ == '体育设施' and any(k in name for k in flat_keys):
            emit('sports', {'t': 'flat', 'h': 0.15})
            continue
        if '观众席' in name:
            emit('sports', {'t': 'stand', 'h': 3.2})
            continue
        if typ == '体育设施' and h < 4:
            emit('sports', {'t': 'flat', 'h': 0.15})
            continue
        emit('buildings', {'t': typ, 'h': round(float(h), 1), 'f': int(floors or 0)})
        all_names.append((typ, name, round(a), h))
    elif typ == '水体':
        if a > 120: emit('water')
    elif typ == '草地':
        if a > 250: emit('grass')
    elif typ in ('主干道', '公路', '次级道路及广场'):
        if a > 100: emit('roads')

json.dump(out, open('src/data/campus.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print({k: len(v) for k, v in out.items()})
print('origin world size', META['pxW'] * MPP, META['pxH'] * MPP)
from collections import Counter
print(Counter(n[0] for n in all_names))
print('--- landmarks ---')
for t, n, a, h in all_names:
    if n and any(k in n for k in ('图书', '行政', '田径', '体育', '大会堂', '音乐', '美术', '实验', '教学楼', '食堂', '餐厅', '学院', '楼')) and a > 300:
        print(t, n, a, h)
