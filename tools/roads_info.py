import json, math
osm=json.load(open('data/osm.json',encoding='utf-8'))
by={}
for r in osm['roads']:
    if not r['n']: continue
    by.setdefault(r['n'],[]).append(r)
def length(pts):
    return sum(math.dist(pts[i],pts[i+1]) for i in range(len(pts)-1))
for name,ways in sorted(by.items(), key=lambda kv:-sum(length(w['pts']) for w in kv[1])):
    L=sum(length(w['pts']) for w in ways)
    if L<120: continue
    allpts=[p for w in ways for p in w['pts']]
    xs=[p[0] for p in allpts]; zs=[p[1] for p in allpts]
    print(f"{name:8s} {ways[0]['k']:10s} {L:6.0f}m  x[{min(xs):6.0f},{max(xs):6.0f}] z[{min(zs):6.0f},{max(zs):6.0f}]  ways={len(ways)}")
