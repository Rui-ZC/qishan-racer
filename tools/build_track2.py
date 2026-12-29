"""Build the on-campus loop: 协和 -> 星槎桥 -> 溪源路 -> 明德路 -> 仓山大道 -> 学府桥 -> 协和.

Every leg uses real OSM road centerlines (service/unclassified included) so the
racing line stays on tarmac and inside the FJNU Qishan + Xiehe campuses.
"""
import xml.etree.ElementTree as ET, json, math, heapq
from collections import defaultdict

META = json.load(open('src/data/satellite.json', encoding='utf-8'))
Z = META['z']; MPP = META['metersPerPixel']; PX = 256 * (2 ** Z)
ox = (META['x0'] + (META['pxW'] / 256) / 2) * 256
oy = (META['y0'] + (META['pxH'] / 256) / 2) * 256


def world(lon, lat):
    x = (lon + 180.0) / 360.0 * PX
    r = math.radians(lat)
    y = (1.0 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2.0 * PX
    return ((x - ox) * MPP, (y - oy) * MPP)


root = ET.parse('data/osm.xml').getroot()
nodes = {n.get('id'): world(float(n.get('lon')), float(n.get('lat'))) for n in root.findall('node')}

DRIVE = {'service', 'unclassified', 'tertiary', 'secondary', 'residential',
         'primary_link', 'secondary_link', 'trunk_link'}
G = defaultdict(list)
names_at = defaultdict(set)
for w in root.findall('way'):
    tags = {t.get('k'): t.get('v') for t in w.findall('tag')}
    if tags.get('highway') not in DRIVE:
        continue
    nds = [nd.get('ref') for nd in w.findall('nd')]
    pts = [n for n in nds if n in nodes]
    nm = tags.get('name', '')
    for a, b in zip(pts, pts[1:]):
        d = math.dist(nodes[a], nodes[b])
        if d < 0.5 or d > 400:
            continue
        G[a].append((b, d))
        G[b].append((a, d))
    for n in pts:
        names_at[n].add(nm)

# The two river crossings, taken from their OSM bridge ways so the track rides
# the real bridge decks.
BRIDGES = {'xingcha': [(-241.1, 428.6), (-162.7, 357.6)],
           'xuefu': [(-81.0, 935.4), (31.5, 974.8)]}


def snap(x, z):
    best, bd = None, 1e18
    for nid, (nx, nz) in nodes.items():
        if not (-1400 < nx < 1400 and -1400 < nz < 1300):
            continue
        d = (nx - x) ** 2 + (nz - z) ** 2
        if d < bd:
            bd, best = d, nid
    return best


def dij(s, t):
    dist = {s: 0.0}
    prev = {}
    pq = [(0.0, s)]
    while pq:
        d, u = heapq.heappop(pq)
        if u == t:
            break
        if d > dist.get(u, 1e18):
            continue
        for v, w in G[u]:
            nd = d + w
            if nd < dist.get(v, 1e18):
                dist[v] = nd
                prev[v] = u
                heapq.heappush(pq, (nd, v))
    if t not in dist:
        raise SystemExit(f'NO PATH {s}->{t}')
    path = [t]
    u = t
    while u != s:
        u = prev[u]
        path.append(u)
    return path[::-1], dist[t]


P = {
    'xingcha_w': (-241.1, 428.6),
    'xingcha_e': (-162.7, 357.6),
    'xiyuan_n': (-369.0, 67.0),
    'cangshan_n': (-72.0, -371.0),
    'cangshan_s': (575.0, 864.0),
    'xuefu_e': (31.5, 974.8),
    'xuefu_w': (-81.0, 935.4),
}
ids = {k: snap(*v) for k, v in P.items()}
for k, nid in ids.items():
    print(f'{k:10s} node {nid} ({nodes[nid][0]:.1f},{nodes[nid][1]:.1f})')

# Assemble clockwise: west bank -> 星槎桥 -> 溪源路 -> 明德路 -> 仓山大道 -> 学府桥 -> west bank
legs = [
    ('xingcha', BRIDGES['xingcha']),
    ('溪源路', dij(ids['xingcha_e'], ids['xiyuan_n'])[0]),
    ('明德路', dij(ids['xiyuan_n'], ids['cangshan_n'])[0]),
    ('仓山大道', dij(ids['cangshan_n'], ids['cangshan_s'])[0]),
    ('学府南路南段', dij(ids['cangshan_s'], ids['xuefu_e'])[0]),
    ('学府桥', BRIDGES['xuefu']),
    ('协和沿江', dij(ids['xuefu_w'], ids['xingcha_w'])[0]),
]

pts = []
for label, seq in legs:
    coords = seq if isinstance(seq[0], tuple) else [nodes[n] for n in seq]
    # bridge list is west->east / east->west; orient by proximity to the previous point
    if pts:
        if math.dist(coords[0], pts[-1]) > math.dist(coords[-1], pts[-1]):
            coords = coords[::-1]
    for c in coords:
        if not pts or math.dist(c, pts[-1]) > 0.3:
            pts.append(c)
    L = sum(math.dist(a, b) for a, b in zip(coords, coords[1:]))
    print(f'  {label:10s} {L:6.0f} m  {len(coords):3d} pts')
print('raw total', round(sum(math.dist(a, b) for a, b in zip(pts, pts[1:]))))

# light corner-preserving smoothing (campus roads have tight 90-degree bends)
for _ in range(2):
    Q = pts[:]
    for i in range(1, len(pts) - 1):
        Q[i] = (0.25 * pts[i - 1][0] + 0.5 * pts[i][0] + 0.25 * pts[i + 1][0],
                0.25 * pts[i - 1][1] + 0.5 * pts[i][1] + 0.25 * pts[i + 1][1])
    pts = Q


def resample(P0, step):
    Q = P0 + [P0[0]]
    out, acc = [], 0.0
    for i in range(len(Q) - 1):
        x1, z1 = Q[i]
        x2, z2 = Q[i + 1]
        seg = math.dist((x1, z1), (x2, z2))
        if seg == 0:
            continue
        t = 0.0
        while acc + (1 - t) * seg >= step:
            t += (step - acc) / seg
            out.append((x1 + (x2 - x1) * t, z1 + (z2 - z1) * t))
            acc = 0.0
        acc += (1 - t) * seg
    return out


loop = resample(pts, 5.0)
L = sum(math.dist(loop[i], loop[(i + 1) % len(loop)]) for i in range(len(loop)))
print('points', len(loop), 'length', round(L))

# start line: on the west-bank approach, ~55 m before 星槎桥
start_i = 0
bs = BRIDGES['xingcha'][0]
best = 1e18
for i, p in enumerate(loop):
    d = math.dist(p, bs)
    if d < best:
        best, start_i = d, i
start_i = (start_i - int(55 / 5)) % len(loop)
loop = loop[start_i:] + loop[:start_i]

start = loop[0]
out = {
    'name': '旗山 · 协和—星槎桥校内环线',
    'pts': [[round(x, 1), round(z, 1)] for x, z in loop],
    'length': round(L),
    'width': 15,
    'laps': 3,
    'start': [round(start[0], 1), round(start[1], 1)],
    'bridges': {k: [round(v[0][0], 1), round(v[0][1], 1)] for k, v in BRIDGES.items()},
}
json.dump(out, open('src/data/track.json', 'w', encoding='utf-8'), ensure_ascii=False)
json.dump({'pts': out['pts']}, open('data/track_raw.json', 'w', encoding='utf-8'))
print('start', out['start'])
