# Split existing triangles at the actual rear door return, keeping the rolling
# part of the arch with the door where the seam crosses it.
def gap(p):
 x,h=303.5-S*p[1],218-S*p[2]
 return x-rear_limit(h)
def separate(a,b):
 if a>b:return separate(b,a)
 lo,hi=0.,1.
 sign=gap(a)<0
 for _ in range(24):
  t=(lo+hi)/2
  if (gap(mix(a,b,t))<0)==sign:lo=t
  else:hi=t
 p=tuple(round(c,6) for c in mix(a,b,t))
 if a in fender_normals and b in fender_normals:
  fender_normals[p]=fender_normals[a].lerp(fender_normals[b],t).normalized()
 return p
for part in ['Fender_R']:
 original=parts[part];parts[part]=[]
 for mat,pts,uv in original:
  if mat not in side_ids or min(303.5-S*p[1] for p in pts)<416 or min(218-S*p[2] for p in pts)>178:
   parts[part].append((mat,pts,uv));continue
  if all(gap(p)>=0 for p in pts):
   parts[part].append((mat,pts,uv));continue
  if all(gap(p)<=0 for p in pts):
   parts['Door_R'].append((mat,pts,uv));continue
  for i in range(1,len(pts)-1):
   tri=[pts[0],pts[i],pts[i+1]]
   halves=[[],[]]
   for a,b in zip(tri,tri[1:]+tri[:1]):
    side=gap(a)<0
    halves[side].append(a)
    if side!=(gap(b)<0):
     p=separate(a,b)
     for half in halves:half.append(p)
   for dest,half in zip([part,'Door_R'],halves):emit(dest,mat,*half)
