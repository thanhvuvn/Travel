"""Build with Python 3 + osmium, passing vietnam-latest.osm.pbf from Geofabrik.
Output is a derivative database © OpenStreetMap contributors under ODbL 1.0.
https://www.openstreetmap.org/copyright
"""
import base64, json, struct, sys
from pathlib import Path
import osmium as osm

roads = set('motorway trunk primary secondary tertiary unclassified residential living_street service road'.split())
ids, coords, edges, parent = {}, [], {}, []

def node(ref, x, y):
    if ref not in ids:
        ids[ref] = len(coords)
        parent.append(len(coords))
        coords.append((x,y))
    return ids[ref]

def root(i):
    while parent[i] != i:
        parent[i] = parent[parent[i]]
        i = parent[i]
    return i

class Network(osm.SimpleHandler):
    def way(self, w):
        t = w.tags
        kind = t.get('highway','')
        if kind.removesuffix('_link') not in roads or t.get('area')=='yes':
            return
        access = next((t[k] for k in ('motorcar','motor_vehicle','vehicle','access') if k in t), '')
        if access in ('no','private','agricultural','forestry','delivery','customers') or t.get('service') in ('parking_aisle','driveway','emergency_access'):
            return
        direction = t.get('oneway', 'yes' if kind=='motorway' or t.get('junction')=='roundabout' else '')
        prev = None
        for n in w.nodes:
            if not n.location.valid():
                prev = None
                continue
            x, y = round((n.lon-107.89)*100000), round((n.lat-15.72)*100000)
            if not (0<=x<60000 and 0<=y<57000):
                prev = None
                continue
            i=node(n.ref,x,y)
            if prev is not None and prev!=i:
                a,b = (i,prev) if direction=='-1' else (prev,i)
                flag = 1 if direction in ('-1','yes','1','true') else 3
                if a>b:
                    a,b=b,a
                    if flag==1: flag=2
                edges[a,b]=edges.get((a,b),0)|flag
                parent[root(a)] = root(b)
            prev=i

src=sys.argv[1]
Network().apply_file(src,locations=True,idx='sparse_mem_array',filters=[osm.filter.EntityFilter(osm.osm.WAY),osm.filter.KeyFilter('highway')])
from collections import Counter
largest=Counter(root(i) for i in range(len(coords))).most_common(1)[0][0]
index={i:j for j,i in enumerate(i for i in range(len(coords)) if root(i)==largest)}
def compact():
    import math
    adj = {v: {} for v in index}
    for (a,b),mask in edges.items():
        if a not in index: continue
        adj[a][b] = mask
        adj[b][a] = {1:2,2:1,3:3}[mask]
    # Contract short nearly straight links, retaining intersections and direction changes.
    def delta(u,v):
        return ((coords[u][0]-coords[v][0])*1.07,(coords[u][1]-coords[v][1])*1.107)
    def remove(u):
        if len(adj[u])!=2: return
        a,b=adj[u]
        if b in adj[a] or adj[a][u]!=adj[u][b]: return
        x,y=delta(a,b)
        d=math.hypot(x,y)
        if d>170: return
        xx,yy=delta(u,b)
        if abs(x*yy-y*xx)>3*d or math.hypot(xx,yy)+math.hypot(*delta(a,u))>d*1.004: return
        adj[a][b]=adj[a].pop(u)
        adj[b][a]=adj[b].pop(u)
        del adj[u]
    for u in list(adj): remove(u)
    return ({v:i for i,v in enumerate(adj)}, {(a,b):m for a in adj for b,m in adj[a].items() if a<b})
index,edges=compact()
raw=bytearray(struct.pack('<I',len(index)))
for i in index:
    raw.extend(struct.pack('<HH',*coords[i]))
for (a,b),mask in edges.items():
    if a in index:
        raw.extend(struct.pack('<II',index[a],index[b]|(mask<<30)))
target=Path(__file__).resolve().parents[1]/'src'/'data'/'roads.json'
target.parent.mkdir(exist_ok=True)
target.write_text(json.dumps(base64.b64encode(raw).decode()),encoding='ascii')
print(len(index),'points',len(raw),'bytes',osm.io.Reader(src).header().get('osmosis_replication_timestamp'))
