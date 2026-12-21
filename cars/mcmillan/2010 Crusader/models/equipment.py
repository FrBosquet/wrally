import math
for s in [-1,1]:
 for k in (136,483):
  n='Wheel_'+('F' if k==136 else 'R')+('L' if s<0 else 'R')
  def wheel(w,r,N=20):return circle(N,lambda t:P(k+r*cos(t+pi/2),s*w,171+r*sin(t+pi/2)))
  rings=[(83,47),(106,47),(110.7,44),(114,34),(113,31)]
  for i,(a,b) in enumerate(zip(rings,rings[1:])):ribbon(n,['Tire','202127','202127','AFB3BE'][i],wheel(*a),wheel(*b),True)
  for w,r,c in [(83,47,black),(113,31,'111219'),(113.2,24,'4D5059')]:emit(n,c,*wheel(w,r,20))
  # Raised hub with a beveled rim, front-facing bolt recesses and center cap.
  hub=wheel(116,9,12)
  ribbon(n,steel,wheel(114.9,10.5,12),hub,True)
  emit(n,'Hub',*hub,uv=[(.5+(303.5-v[1]*S-k)/18,.5+(v[2]*S-47)/18) for v in hub])
  for t in np.arange(7)*tau/7:
   spoke=[P(k+r*cos(t+a),w*s,171+r*sin(t+a)) for r,a,w in [(6,-.38,115.45),(33,-.09,115),(33,.09,115),(6,.38,115.45)]]
   emit(n,'CBCED4',*spoke)
   for a,b in [(0,1),(2,3)]:
    emit(n,steel,spoke[a],spoke[b],*[(p[0]-s*1.65/S,p[1],p[2]) for p in (spoke[b],spoke[a])])
 # Rolled metal lip and visible internal wall of each exhaust.
 def outlet(x,r):return circle(12,lambda t:P(x,66*s+r*cos(t),178+r*sin(t)))
 ribbon('Exhaust',steel,outlet(560,8),outlet(590,8),True)
 ribbon('Exhaust','steel',outlet(590,8),outlet(590,6.85),True)
 ribbon('Exhaust','202127',outlet(590,6.85),outlet(583,6.85),True)
 emit('Exhaust','090A10',*outlet(583,6.85))
 # Three pairs of shallow vertical vanes under the rear valance.
 for w0 in (10,24,38):
  a=[P(x,s*(w0+.65),h) for x,h in [(562,181),(589,176),(588,186),(562,189)]]
  b=[(p[0]-s*1.3/S,p[1],p[2]) for p in a]
  emit('Bumper_R',black,*a);emit('Bumper_R',black,*b[::-1])
  ribbon('Bumper_R','202127',a[:4],b[:4])
exec((root/"trim.py").read_text())
exec((root/"orient.py").read_text())
# Accumulate shared paint normals before splitting by ownership.
norm=defaultdict(list)
def normal(p):
 a,b,c=map(Vector,p[:3]);return (b-a).cross(c-a).normalized()
for name,fs in parts.items():
 for m,pts,uv in fs:
  if m not in ('frontflare','rearflare') and (m in paint_ids or palette.get(m,m)==paint):
   v=normal(pts)
   for p in pts:norm[p].append(v)
exec((root/'normals.py').read_text())
for name,fs in parts.items():
 for m,pts,uv in fs:face(m,*pts,uv=uv)
 pivot=(0,0,0)
 if name.startswith('Wheel'):pivot=P(136 if name[6]=='F' else 483,98 if name[-1]=='R' else -98,171)
 if name in ['Hood','Tailgate','Door_F','Door_R']:pivot=P({'Hood':178,'Tailgate':524,'Door_F':201,'Door_R':345}[name],0,106)
 finish(name,pivot)
 me=bpy.data.objects[name].data
 ns=[n.vector.copy() for n in me.corner_normals]
 for poly,(m,pts,uv) in zip(me.polygons,fs):
  if m in paint_ids or palette.get(m,m)==paint:
   for j,p in zip(poly.loop_indices,pts):
    total=Vector((0,0,0))
    for other in norm[p]:
     a=other.dot(poly.normal)
     if abs(a)>.76:total+=other if a>0 else -other
    if m in side_ids:
     x,z=303.5-p[1]*S,218-p[2]*S
     side=1 if p[0]>0 else -1
     weight=min(1,max(0,(x-110)/62),max(0,(519-x)/73))
     control=Vector((side,.03*cos(x/54),.70*math.exp(-max(z-95,0)/14)-.075)).normalized()
     if control.dot(poly.normal)<0:control.negate()
     if x>375:
      # Blend the shoulder normal smoothly across the rear door and quarter.
      f=min(1,(x-375)/108)
      f=f*f*(3-2*f)
      slope=(width(x+10)-width(x-10))/20
      wing=Vector((side,slope,.68*math.exp(-max(z-95,0)/17)-.03)).normalized()
      if wing.dot(poly.normal)<0:wing.negate()
      control=control.lerp(wing,f).normalized()
      weight=max(weight,.8)
     if x<197:
      taper=(width(x+.3)-width(x-.3))/.6
      control=Vector((side,taper,.68*math.exp(-max(z-95,0)/17)-.03)).normalized()
      if control.dot(poly.normal)<0:control.negate()
      weight=max(weight,.8)
     total=total.normalized().lerp(control,weight)
    if m=='Bonnet':
     x,z=303.5-p[1]*S,218-p[2]*S
     control=Vector((.155*p[0],.09+.38*math.exp(-max(0,x-45)/50),1)).normalized()
     if control.dot(poly.normal)<0:control.negate()
     total=total.normalized().lerp(control,.77)
    if m in ('frontflare','rearflare'):
     total=fender_normals[p].copy()
     if total.dot(poly.normal)<0:total.negate()
    if total.length:ns[j]=total.normalized()
  for j,p in zip(poly.loop_indices,pts):
   if (p,m) in shared:
    v=shared[p,m]
    ns[j]=v if v.dot(poly.normal)>=0 else -v
 me.normals_split_custom_set(ns)
exec((root/'cabin.py').read_text())

for s in [-1,1]:
 for y in [1.29,-1.39]:tube(Vector((s*.57,y,.33)),Vector((s*.51,y,.77)),.045,steel)
finish('Shock')
box(steel,0,1.46,.56,.93,.75,.51);box(black,0,1.48,.83,.68,.44,.07);finish('Engine')
