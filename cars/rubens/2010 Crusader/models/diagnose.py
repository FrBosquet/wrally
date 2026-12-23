from pathlib import Path
src=Path('check.py').read_text().split('\nvalidate_coverage()')[0]
exec(src)
test=measure
def measure(triangles,uvs):
 original=cfg['traces'];rows=[];missing=[]
 import subprocess
 rgba=subprocess.check_output(['magick',str(folder/'textures/Flank.png'),'-depth','8','rgb:-'])
 mats={'shoulder','relief','Flank','rearflare','frontflare'}
 panels=[(tri,[(u,v*2) for u,v in uv]) for (_,mat,tri),uv in zip(triangles,uvs) if mat in mats and all(p[0]<0 for p in tri)]
 def mark(k,q):
  vertical=k in ('front_cut','rear_cut')
  # Locate the dark seam or illuminated ridge on the packed profile map.
  if vertical:
   bounds=(184,216) if k=='front_cut' else (412,480)
   coords=[(i,int(0.5*(q-580-70))) for i in range((bounds[0]-55)//2,(bounds[1]-55)//2)]
  else:
   bounds=(96,121) if k=='shoulder' else (165,181)
   coords=[(int(0.5*(q-908-55)),j) for j in range((bounds[0]-70)//2,(bounds[1]-70)//2)]
  def value(ij):
   i,j=ij
   return rgba[(256*j+i)*3+2]
  i,j=(min if vertical else max)(coords,key=value)
  point=texture_point('side',panels,[i+.5,j+.5],[0,0,256,64])
  if point is None and not vertical:
   # The ridge ends at the rear corner. Inspect the nearest visible portion.
   for offset in range(1,3):
    point=texture_point('side',panels,[i,j+.5+offset],[0,0,256,64])
    if point is not None:break
  if point is None:return None
  return point[0 if vertical else 1]
 for v,k,e,s,p,m,*opt in original:
  if p=='Taillight':
   p=['Taillight','Tailgate']
   m=['Tail']
  if k in ('front_flare','rear_flare'):p=['Fender','Door_R']
  if k=='arches':p=['Fender','Door_R'];m=['frontflare','rearflare']
  if k=='handles':
   for q,r in s:
    i=int((q-908-55)/2)
    j=next(j for j in range(14,26) if rgba[3*(256*j+i)+2]<95)
    door='Door_F' if q<1250 else 'Door_R'
    patches=[(tri,[(u,v*2) for u,v in uv]) for (name,mat,tri),uv in zip(triangles,uvs) if name==door and mat in mats and all(p[0]<0 for p in tri)]
    pt=texture_point('side',patches,[i+.5,j+.5],[0,0,256,64])
    assert pt is not None
    rows.append([v,k,e,q,r,pt[1]])
   continue
  if k=='fuel':
   dark=[(i,j) for i in range(232,248) for j in range(12,28) if rgba[3*(256*j+i)+2]<100]
   center=[(min(a)+max(a)+1)/2 for a in zip(*dark)]
   pt=texture_point('side',panels,center,[0,0,256,64])
   assert pt is not None
   rows.append([v,k,e,*s[0],list(pt)])
   continue
  if k in ('front_cut','rear_cut','relief','shoulder'):
   for q,r in s:
    point=mark(k,q)
    if point is None:missing.append((v,k,e,[q,r]))
    else:rows.append([v,k,e,q,r,point])
   continue
  try:
   cfg['traces']=[[v,k,e,s,p,m,*opt]]
   rows+=test(triangles,uvs)
  except AssertionError:
   for item in s:
    cfg['traces']=[[v,k,e,[item],p,m,*opt]]
    try:rows+=test(triangles,uvs)
    except AssertionError:missing.append((v,k,e,item))
 cfg['traces']=original
 import collections
 print(collections.Counter((r[0],r[1]) for r in missing))
 rows.sort(key=lambda r:error(r,5),reverse=True)
 print(len(rows),len(missing),sum(error(r,5)>2 for r in rows),rows[:3])
 print({r[1]:round(max(error(q,5) for q in rows if q[1]==r[1]),1) for r in rows if error(r,5)>2})
 (folder.parent/'specs/prototype-report.json').write_text(json.dumps(dict(rows=rows,missing=missing),indent=1))
validate_coverage()
inspect_model(folder/'model.glb')
