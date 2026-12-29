import xml.etree.ElementTree as ET, json, math, heapq
from collections import defaultdict

META=json.load(open('src/data/satellite.json'))
Z=META['z']; MPP=META['metersPerPixel']; PX=256*(2**Z)
ox=(META['x0']+(META['pxW']/256)/2)*256; oy=(META['y0']+(META['pxH']/256)/2)*256
def world(lon,lat):
    x=(lon+180.0)/360.0*PX; r=math.radians(lat)
    y=(1.0-math.log(math.tan(r)+1/math.cos(r))/math.pi)/2.0*PX
    return ((x-ox)*MPP,(y-oy)*MPP)

root=ET.parse('data/osm.xml').getroot()
nodes={n.get('id'):world(float(n.get('lon')),float(n.get('lat'))) for n in root.findall('node')}
SKIP={'footway','path','steps','cycleway','pedestrian','corridor','bridleway','track','construction','proposed','motorway','motorway_link','raceway','service'}
PERIM={'学府南路','广贤路','科技东路','旗山大道'}
node_names=defaultdict(set)
G=defaultdict(list)
for w in root.findall('way'):
    tags={t.get('k'):t.get('v') for t in w.findall('tag')}
    hw=tags.get('highway'); name=tags.get('name','')
    if not hw or hw in SKIP: continue
    nds=[nd.get('ref') for nd in w.findall('nd') if nd.get('ref') in nodes]
    if len(nds)<2: continue
    for nid in nds: node_names[nid].add(name)
    for a,b in zip(nds,nds[1:]):
        d=math.dist(nodes[a],nodes[b])
        if d<=0 or d>300: continue
        G[a].append((b,d)); G[b].append((a,d))

def snap(x,z,names):
    best=None;bd=1e9
    for nid,(nx,nz) in nodes.items():
        if names and not (node_names[nid]&names): continue
        d=(nx-x)**2+(nz-z)**2
        if d<bd: bd=d;best=nid
    return best,math.sqrt(bd)

def dij(s,t):
    dist={s:0};prev={};pq=[(0,s)]
    while pq:
        d,u=heapq.heappop(pq)
        if u==t: break
        if d>dist.get(u,1e18): continue
        for v,w in G[u]:
            pen=1.0 if (node_names[v]&PERIM) else 6.0
            nd=d+w*pen
            if nd<dist.get(v,1e18):
                dist[v]=nd;prev[v]=u;heapq.heappush(pq,(nd,v))
    if t not in dist: return None,None
    path=[t];u=t
    while u!=s:
        u=prev[u];path.append(u)
    return path[::-1],sum(math.dist(nodes[a],nodes[b]) for a,b in zip(path,path[1:]))

A=snap(30,984,{'学府南路'}); B=snap(905,750,{'学府南路','旗山大道'}); GM=snap(104,-680,{'旗山大道'})
C=snap(-207,-1242,{'旗山大道','科技东路'}); D=snap(-300,-1210,{'广贤路','科技东路'})
E=snap(-639,81,{'学府南路'}); F=snap(-557,-49,{'广贤路','学府南路'})
anchors=[('start',A),('SE',B),('E-mid',GM),('NE',C),('N',D),('W',F),('SW',E),('back',A)]
for n,(nid,d) in anchors: print(n,nid,round(d),nodes[nid])

pts=[];total=0
order=[x[1][0] for x in anchors]
for a,b in zip(order,order[1:]):
    path,L=dij(a,b)
    if not path: print('NO PATH',a,b);raise SystemExit(1)
    total+=L; pts+=path[:-1]
    print(f'leg {round(L)} m ({len(path)} nodes)')
print('raw total',round(total))
xy=[nodes[n] for n in pts]
def smooth(P,it=4):
    for _ in range(it):
        Q=P[:]
        for i in range(1,len(P)-1):
            Q[i]=(0.3*P[i-1][0]+0.4*P[i][0]+0.3*P[i+1][0],0.3*P[i-1][1]+0.4*P[i][1]+0.3*P[i+1][1])
        P=Q
    return P
xy=smooth(xy,5)
def resample(P,step=6.0):
    Q=P+[P[0]];out=[];acc=0
    for i in range(len(Q)-1):
        x1,z1=Q[i];x2,z2=Q[i+1];seg=math.dist((x1,z1),(x2,z2))
        if seg==0: continue
        t=0
        while acc+(1-t)*seg>=step:
            t+=(step-acc)/seg
            out.append((x1+(x2-x1)*t,z1+(z2-z1)*t));acc=0
        acc+=(1-t)*seg
    return out
loop=resample(xy,6.0)
L=sum(math.dist(loop[i],loop[(i+1)%len(loop)]) for i in range(len(loop)))
print('points',len(loop),'length',round(L))
json.dump({'pts':[[round(x,1),round(z,1)] for x,z in loop],'length':round(L),'width':16},open('src/data/track.json','w'))
json.dump({'pts':[[round(x,1),round(z,1)] for x,z in loop]},open('data/track_raw.json','w'))
