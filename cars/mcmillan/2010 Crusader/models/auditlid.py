from pathlib import Path
from collections import defaultdict, Counter
import math
src=Path('check.py').read_text().split('\nvalidate_coverage()')[0]
exec(src.replace('    triangles=[]','    triangles=[]').replace('            coords=','            normals=read(p["attributes"]["NORMAL"])\n            coords=').replace('                uvs.append','                ns.append([normals[k] for k in ids[i:i+3]])\n                uvs.append'))
ns=[]
def measure(ts,uvs):
 edges=defaultdict(list)
 for (node,m,tri),norm,uv in zip(ts,ns,uvs):
  for i in range(3):
   pts=[(tuple(round(a,5) for a in tri[k]),norm[k],uv[k]) for k in (i-1,i)]
   xyz,n,t=zip(*sorted(pts))
   edges[xyz].append((node,m,n,t))
 counts=Counter()
 angles=defaultdict(list)
 for e,faces in edges.items():
  if len(faces)!=2:
   assert not any(f[0]=='Tailgate' for f in faces), ('Open lid edge',e)
   continue
  (a,m,b,u),(c,n,d,v)=faces
  if a==c and m==n:continue
  if 'Tailgate' in [a,c] and a!=c:counts[(a,m,c,n)]+=1
  if (set([m,n])&{'deck','pillar_C','RoofFinish','RearPaint','Tail'}) and not ('Glass' in (m,n)):
   delta=max(math.degrees(math.acos(min(1,abs(sum(i*j for i,j in zip(x,y)))))) for x,y in zip(b,d))
   angles[(m,n)].append(round(delta,2))
   if m==n and a!=c:assert max(math.dist(i,j) for i,j in zip(u,v))<.0001
 assert sorted(counts.values())==[2,6,12,12]
 for pair in [("142C92","RoofFinish"),("deck","deck"),("Tail","Tail"),("RearPaint","RearPaint"),("deck","Flank")]:assert max(angles[pair])<.1,pair
 print(counts)
 print({k:max(v) for k,v in angles.items()})
inspect_model(folder/'model.glb')
