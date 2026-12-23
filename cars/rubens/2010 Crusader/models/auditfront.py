from pathlib import Path
from math import atan,degrees
exec(Path('check.py').read_text().split('\nvalidate_coverage()')[0])
def measure(ts,uvs):
 def points(material):
  return {p for _,m,t in ts if m==material for p in t}
 def depth(x,y,m):
  for _,mat,t in ts:
   if mat!=m:continue
   (a,b,c),(d,e,f),(g,h,k)=t
   det=(a-g)*(e-h)-(d-g)*(b-h)
   if abs(det)<1e-10:continue
   i=((x-g)*(e-h)-(d-g)*(y-h))/det
   j=((a-g)*(y-h)-(x-g)*(b-h))/det
   if min(i,j,1-i-j)>-1e-5:return i*c+j*f+(1-i-j)*k
  raise ValueError((x,y,m))
 def edges(node,material):
  return {tuple(sorted(tuple(round(q,5) for q in p) for p in (t[i-1],t[i]))) for n,m,t in ts if n==node and m==material for i in range(3)}
 joint=edges('Hood','Bonnet') & edges('Bumper_F','FrontPaint')
 assert len(joint)==4 and all(abs(y*583/4.5-92)<.001 for e in joint for x,y,z in e)
 assert not any(n=='Hood' and m=='FrontPaint' for n,m,t in ts)
 assert len({n for n,m,t in ts if m=='Hub'})==4
 samples=set()
 for n,m,t in ts:
  if n=='Headlight' and m in ('CCD3DE','233048','ABC4E3','151C29') and min(abs(p[0]) for p in t)>.47:
   for i in range(9):
    for j in range(9-i):
     samples.add(tuple((a*i+b*j+c*(8-i-j))/8 for a,b,c in zip(*t)))
 assert len(samples)>500
 gaps=[(z-depth(x,y,'Lens'),depth(x,y,'101420')-z) for x,y,z in samples]
 print('Samples',len(samples),'minimum clearance in mm (cover, back)',[round(min(v)*1000,2) for v in zip(*gaps)])
 assert min(map(min,gaps))>0
 for side in (-1,1):
  for w in (73,89):
   pts=[(x,y,z) for x,y,z in points('ABC4E3') if abs(x*583/4.5-side*w)<5]
   assert len(pts)==12
   z0=[z-abs(x)*.21-y*.09 for x,y,z in pts]
   assert max(z0)-min(z0)<.00001
 print('Vertical tilt',round(degrees(atan(.09)),2),'four hubs and four fascia joints verified')
inspect_model(folder/'model.glb')
