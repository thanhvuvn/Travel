import { toByteArray } from 'base64-js';
import type { Coordinates } from './distance';

// Local projection centred on 16° N. Source coordinates have 1e-5 degree resolution.
const SX = 1.070, SY = 1.107, CELL = 280, MAX_SNAP = 350;
const cellKey = (x: number, y: number) => Math.floor(x / CELL) * 512 + Math.floor(y / CELL);
const key = (p: Coordinates) => Math.round(p.lat * 1e5) + ',' + Math.round(p.lng * 1e5);
type Snap = { edge: number; offset: number; access: number };

function network() {
  const bytes = toByteArray(require('../data/roads.json'));
  const raw = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const n = raw.getUint32(0,true);
  const m = (bytes.length - 4 - 4*n)/8;
  const x = new Float32Array(n), y = new Float32Array(n);
  const head = new Int32Array(n).fill(-1), next = new Int32Array(m*2);
  const ends = new Uint32Array(m*2), length = new Float32Array(m);
  const flags = new Uint8Array(m);
  const cells = new Map<number, number[]>();
  for (let i=0;i<n;i++) {
    x[i]=raw.getUint16(4+i*4,true)*SX;
    y[i]=raw.getUint16(6+i*4,true)*SY;
  }
  for (let i=0;i<m;i++) {
    const pos=4+4*n+i*8;
    const a=raw.getUint32(pos,true), b=raw.getUint32(pos+4,true)&0x3fffffff;
    ends[2*i]=a;
    ends[2*i+1]=b;
    flags[i]=raw.getUint32(pos+4,true)>>>30;
    if (flags[i]&1) { next[2*i]=head[a]; head[a]=2*i; }
    if (flags[i]&2) { next[2*i+1]=head[b]; head[b]=2*i+1; }
    const dx=x[b]-x[a], dy=y[b]-y[a];
    length[i]=Math.sqrt(dx*dx+dy*dy);
    const count=Math.max(1,Math.ceil(length[i]/CELL));
    for (let j=0;j<count;j++) {
      const t=(j+.5)/count;
      const k=cellKey(x[a]+t*dx,y[a]+t*dy);
      const list=cells.get(k);
      if (list) list.push(i); else cells.set(k,[i]);
    }
  }

  const snaps = new Map<string,Snap|null>();
  function snap(p: Coordinates) {
    const id=key(p);
    if (snaps.has(id)) return snaps.get(id)!;
    const px=(p.lng-107.89)*1e5*SX, py=(p.lat-15.72)*1e5*SY;
    let best: Snap|null=null, closest=MAX_SNAP*MAX_SNAP;
    const k=cellKey(px,py);
    for (let u=-2;u<=2;u++) for (let v=-2;v<=2;v++) {
      const edges=cells.get(k+u*512+v);
      if (!edges) continue;
      for (const i of edges) {
        const a=ends[i*2], b=ends[i*2+1];
        const dx=x[b]-x[a], dy=y[b]-y[a];
        if (!length[i]) continue;
        const t=Math.min(1,Math.max(0,((px-x[a])*dx+(py-y[a])*dy)/(dx*dx+dy*dy)));
        const ex=px-x[a]-t*dx, ey=py-y[a]-t*dy;
        const d=ex*ex+ey*ey;
        if (d<closest) {
          closest=d;
          best={edge:i,offset:t*length[i],access:Math.sqrt(d)};
        }
      }
    }
    if (snaps.size>512) snaps.clear();
    snaps.set(id,best);
    return best;
  }

  // One shortest-path tree serves every destination for the same origin.
  const trees=new Map<string, (a:number,b:number) => { dist: Float64Array; prev: Int32Array }>();
  function tree(id:string, start:Snap) {
    const cached=trees.get(id);
    if (cached) return cached;
    const dist=new Float64Array(n).fill(Infinity);
    const prev=new Int32Array(n).fill(-1);
    const heap=new Uint32Array(n), position=new Int32Array(n).fill(-1);
    let size=0;
    function relax(node:number,cost:number, via=-1) {
      if (cost>=dist[node]) return;
      dist[node]=cost;
      prev[node]=via;
      let j=position[node];
      if (j<0) j=size++;
      while (j>0) {
        const parent=(j-1)>>1, above=heap[parent];
        if (dist[above]<=cost) break;
        heap[j]=above; position[above]=j; j=parent;
      }
      heap[j]=node; position[node]=j;
    }
    const {edge:i,offset:d}=start;
    if (flags[i]&2 || d<0.1) relax(ends[2*i],d);
    if (flags[i]&1 || length[i]-d<0.1) relax(ends[2*i+1],length[i]-d);
    const until = (a:number,b:number) => {
      while (size && (position[a]!==-2 || position[b]!==-2)) {
        const node=heap[0], last=heap[--size];
        let j=0;
        while (2*j+1<size) {
          let child=2*j+1;
          if (child+1<size && dist[heap[child+1]]<dist[heap[child]]) child++;
          if (dist[last]<=dist[heap[child]]) break;
          heap[j]=heap[child]; position[heap[j]]=j; j=child;
        }
        heap[j]=last; position[last]=j;
        position[node]=-2;
        for (let h=head[node];h>=0;h=next[h]) relax(ends[h^1],dist[node]+length[h>>1],node);
      }
      return {dist,prev};
    };
    if (trees.size>=3) trees.delete(trees.keys().next().value!);
    trees.set(id,until);
    return until;
  }
  const pairs=new Map<string,number|null>();
  return (from:Coordinates,to:Coordinates,path?:number[][]):number|null => {
    const id=key(from), pair=id+'>'+key(to);
    if (!path && pairs.has(pair)) return pairs.get(pair)!;
    const start=snap(from), goal=snap(to);
    if (!start || !goal) return null;
    if (id===key(to)) return 0;
    const {edge:i,offset:d}=goal;
    const {dist,prev}=tree(id,start)(ends[2*i],ends[2*i+1]);
    let meters=Infinity, last=-1;
    const a=ends[2*i], b=ends[2*i+1];
    if (flags[i]&1 || d<0.1) { meters=dist[a]+d; last=a; }
    if ((flags[i]&2 || length[i]-d<0.1) && dist[b]+length[i]-d < meters) {
      meters=dist[b]+length[i]-d; last=b;
    }
    if (start.edge===i && (flags[i] & (start.offset<=d ? 1 : 2)) && Math.abs(start.offset-d)<=meters) {
      meters=Math.abs(start.offset-d); last=-1;
    }
    if (path && Number.isFinite(meters)) {
      const point=(px:number,py:number) => [
        +(py/SY/1e5+15.72).toFixed(5), +(px/SX/1e5+107.89).toFixed(5)
      ];
      const projected=(snap:Snap) => {
        const left=ends[snap.edge*2], right=ends[snap.edge*2+1], t=snap.offset/length[snap.edge];
        return point(x[left]+t*(x[right]-x[left]),y[left]+t*(y[right]-y[left]));
      };
      for (let node=last;node>=0;node=prev[node]) path.push(point(x[node],y[node]));
      path.reverse();
      path.unshift(projected(start));
      path.push(projected(goal));
    }
    const km=Number.isFinite(meters) ? (meters+start.access+goal.access)/1000 : null;
    if (pairs.size>=1500) pairs.clear();
    pairs.set(pair,km);
    return km;
  };
}

let lookup: ReturnType<typeof network> | undefined;
export function roadDistance(from: Coordinates, to: Coordinates): number|null {
  lookup ??= network();
  return lookup(from,to);
}

export function roadPath(from: Coordinates, to: Coordinates) {
  lookup ??= network();
  const path:number[][]=[];
  lookup(from,to,path);
  return path;
}
