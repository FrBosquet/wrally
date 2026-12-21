# Keep UV corners attached when orienting the two mirrored exterior skins.
skin={'Glass','Flank','deck','RoofFinish','pillar_C','pillar_B','142C92',
      'Bonnet','frontflare','rearflare','front_pane','rear_pane','quarter',
      'RearPaint','FrontPaint','valance','paint','222225','IntakeMesh','Tail','Lens'}
for name,fs in parts.items():
 for i,(mat,pts,uv) in enumerate(fs):
  if mat not in skin:continue
  x,y,z=np.mean(pts,axis=0)
  outward=Vector((x,.27*y,z-.52))
  if mat in ('front_pane','rear_pane','quarter','pillar_B'):outward=Vector((x,0,0))
  v=sum((Vector(a).cross(Vector(b)) for a,b in zip(pts,pts[1:]+pts[:1])),Vector())
  if v.dot(outward)<0:
   order=[0]+list(range(len(pts)-1,0,-1))
   fs[i]=(mat,[pts[j] for j in order],[uv[j] for j in order])
