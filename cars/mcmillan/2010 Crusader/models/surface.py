from collections import defaultdict
from math import pi,sqrt
import math
fender_normals={}
contact=[]
S=583/4.5
black='101621'
palette_extra={k:'142C92' for k in ['nose','deck','shoulder','frontflare','rearflare']}
palette={'Glass':'233449','Lens':'B9D2FF','Tire':'1B1D22','inlet':'0B1017','valance':'25262A','steel':'ACB2BB','frontopening':'121720','rearopening':'121720','relief':'112673','handles':'162145','fuel':'101B42','pillar_B':'0C121E'}
palette.update({k:paint for k in 'frontflare rearflare shoulder front_cut rear_cut pillar_C scoop deck nose tail'.split()})
G={k:[(303.5-y*S,x*S,218-z*S) for x,y,z in v] for k,v in guides.items()}
used=set()
def rail(k):
 used.add(k)
 return G[k]
def mix(a,b,t):return tuple(u+(v-u)*t for u,v in zip(a,b))
def at(k,t):
 a=rail(k);t=max(0,min(1,t))*(len(a)-1);i=min(len(a)-2,int(t))
 return mix(a[i],a[i+1],t-i)
def hit(k,x,j=0):
 a=rail(k)
 for p,r in zip(a,a[1:]):
  if min(p[j],r[j])-.0001<=x<=max(p[j],r[j])+.0001 and abs(r[j]-p[j])>.0001:return mix(p,r,(x-p[j])/(r[j]-p[j]))
 return min(a,key=lambda p:abs(p[j]-x))
def P(x,w,h):return (w/S,(303.5-x)/S,(218-h)/S)
parts=defaultdict(list)
def emit(n,m,*pts,uv=None):
 pts=list(dict.fromkeys(tuple(round(z,6) for z in v) for v in pts))
 if len(pts)>2:parts[n].append((m,pts,uv))
def ribbon(n,m,A,B,close=False):
 assert len(A)==len(B)
 for j in range(0 if close else 1,len(A)):emit(n,m,A[j-1],A[j],B[j],B[j-1])
def interp(x,p):return float(np.interp(x,*zip(*p)))
def width(x):
 for j in range(8):
  k='envelope'+(str(j) if j else '')
  if rail(k)[-1][0]>=x:return hit(k,x)[1]
 return 0
def surface(k,t):return at(k,t)
def ring(n,m,a,b):ribbon(n,m,a,b,True)
def ink(n,m,points,dx=.65):
 ribbon(n,m,[q(x,w+.46,h) for x,w,h in points],[q(x+dx,w+.46,h+.12) for x,w,h in points])
def sampleline(k,n=8):return [at(k,i/n) for i in range(n+1)]
def fit(a,b,t,bow=0):
 x,w,h=mix(a,b,t)
 return x,w+bow*4*t*(1-t),h
def uvpanel(n,m,A,B):
 dist=[0]
 for a,b in zip(A,A[1:]):dist.append(dist[-1]+(Vector(a)-Vector(b)).length)
 for j in range(1,len(A)):
  emit(n,m,A[j-1],A[j],B[j],B[j-1],uv=[(dist[t]/dist[-1],v) for t,v in [(j-1,1),(j,1),(j,0),(j-1,0)]])
palette.update(palette_extra)
palette['paint']=paint
palette.update({k:'141A29' for k in ['front_pane','rear_pane','quarter','windshield','backlight']})
palette['steel']='979CA7'
def grille(rgb,u,v):
 pattern=(np.cos(2*pi*18*(u+v)) + np.cos(2*pi*18*(u-v)))>.55
 return (.105+.085*pattern[:,:,None])*np.array([.88,.94,1.05])
exec((root/'livery.py').read_text())
bake('222225',192,112,[(735,729),(782,729),(782,760),(735,760)],grille)
def rear_limit(h):
 k='rear_tip' if h<102 else 'rear_sweep' if h<143 else 'rear_shut'
 return min(hit(k,h,2)[0],483-sqrt(max(0,55**2-(171-h)**2)))
for s in (-1,1):
 def q(x,w,h):return P(x,s*w,h)
 def Q(A):return [q(*p) for p in A]
 def patch(n,m,a,b):ribbon(n,m,Q(a),Q(b))
 def panel(n,m,*p):emit(n,m,*Q(p))
 # Greenhouse. Each row terminates on the same station as the side frame.
 panes=[('front_pane',t) for t in (0,.12,.27,.43,.58,.75,1)]+[('rear_pane',t) for t in (0,.29,.62,1)]+[('quarter',t) for t in (0,.5,1)]
 belt=[];tops=[];lows=[];screens={}
 for j,(k,t) in enumerate(panes):
  a=at(k+'_upper',t);b=at(k+'_lower',t)
  if j==0:a=b
  top=[0,.23,.46,.66,.82,.93,1]
  if j<=4 or j>=9:
   front=j<=4
   title='windshield' if front else 'backlight'
   f=([0,.20,.45,.72,1][j] if front else [1,.88,.62,.34,0][j-9])
   edge=at(title+'_ends',f)
   row=[]
   for u in top:
    X,W,Y=mix(at(title+'_lower',u),at(title+'_upper',u),f)
    d=mix(at(title+'_lower',1),at(title+'_upper',1),f)
    row.append((X+(edge[0]-d[0])*u*u,W+(edge[1]-d[1])*u,Y+(edge[2]-d[2])*u*u-3*f*(1-f)*(1-u*u)))
   if j in [0,13]:screens[front]=row
   if j in (4,9):
    patch('Glass',title,row,[(x,w,h+1.1) for x,w,h in row])
  else:
   f=(a[0]-286)/144
   edge=at('roof_edge',f)
   center=at('roof_center',f)
   row=[fit(center,edge,u) for u in top]
   row=[(x,w,center[2]+(h-center[2])*u) for (x,w,h),u in zip(row,top)]
  if j:
   gl=j<=4 or j>9
   if j==13:
    patch('Glass','Glass',previous[:-1],row[:-1])
    panel('Glass','Glass',previous[-2],previous[-1],row[-2])
    panel('Glass','Glass',previous[-1],row[-1],row[-2])
   elif gl:patch('Glass','Glass',previous,row)
   else:
    # Register a roof island to the actual glass and gutter boundaries.
    for i in range(6):
     emit('Body','RoofFinish',*Q([previous[i],previous[i+1],row[i+1],row[i]]),
          uv=[(top[k],1-(l-4)/5) for k,l in [(i,j-1),(i+1,j-1),(i+1,j),(i,j)]])
   patch('Body',paint,[previous[-1],tops[-1]],[row[-1],a])
  previous=row;tops.append(a);lows.append(b)
  pane=[a,fit(a,b,.5,1.7 if j else 0),b]
  if j:
   part='Door_F' if j<=6 else 'Door_R'
   mat='pillar_B' if j in (7,11) else 'Glass'
   patch(part,mat,lastpane,pane)
   for e in [0,2]:
    A=lastpane[e];B=pane[e]
    patch(part,k if not e else ('pillar_B' if j==7 else black),[A,B],[(x,w+.2,h+(-1.3 if e==0 else 1.2)) for x,w,h in (A,B)])
  lastpane=pane
 belt.extend(lows)
 for front in (True,False):
  hood='Hood' if front else 'Tailgate'
  bumper='Bumper_F' if front else 'Bumper_R'
  lamp='Headlight' if front else 'Taillight'
  k='headlight' if front else 'taillight'
  ts=[0,.18,.38,.58,.77,.91,1]
  A=[at(k+'_rim',t) for t in ts];B=[at(k+'_base',t) for t in ts]
  if front:
   duct=rail('inlet_lip')[:-1];deep=rail('inlet_throat')[:-1]
   ring(bumper,'inlet',Q(duct),Q(deep));panel(bumper,'inlet',*deep)
   patch(lamp,'151C29',[duct[0],duct[3]],[(x+.9,w+2.9,h) for x,w,h in (duct[0],duct[3])])
   U=[(31.4,0,126),(30.6,26,126),duct[0]]+A
   V=[(18,0,141),(19,25,140),duct[3]]+B
   # The painted shut line is the shared boundary between bonnet and fascia.
   for i in [0,1]:patch(bumper,paint,U[i:i+2],V[i:i+2])
   # Black surround follows the cover perimeter.
   for r0,r1 in [(A,B),(B,A)]:
    patch(lamp,'0D121C',[(x-.18,w,h) for x,w,h in r0],[(x-.2,w,h) for x,w,h in (mix(a,b,.055) for a,b in zip(r0,r1))])
   # Backing and walls leave an actual opening under the clear lens.
   for r in [A,B]:
    patch(bumper,black,r,[(x+24,w,h) for x,w,h in r])
   for i in (0,-1):patch(bumper,black,[A[i],B[i]],[(x+24,w,h) for x,w,h in (A[i],B[i])])
   patch(bumper,'101420',[(x+24,w,h) for x,w,h in A],[(x+24,w,h) for x,w,h in B])
   uvpanel(lamp,'Lens',Q(A),Q(B))
   for w in [73,89]:
    # Use the guide for diameter and lateral centering, not for the tilt.
    guide=sampleline('optic'+str(w)+'_7',9)[:-1]
    core=sampleline('optic'+str(w)+'_9',9)[:-1]
    r=min(6.3,max(abs(p[1]-w) for p in guide))
    cx=49.4 if w==73 else 59.3
    cy=131.2 if w==73 else 130.6
    def optic(radius,depth):
     def point(t):
      u=radius*cos(t);v=radius*sin(t)
      return q(cx+.21*u-.09*v+depth,w+u,cy+v)
     return circle(12,point)
    lip=optic(r,0)
    inset=optic(min(r*.74,max(abs(p[1]-w) for p in core)),.72)
    glass=optic(r*.53,.32)
    ring(lamp,'151C29',lip,optic(r,3.8))
    ring(lamp,'CCD3DE',lip,inset)
    ring(lamp,'233048',inset,glass)
    emit(lamp,'ABC4E3',*glass)
  else:
   U=[(587,0,104),(586,22,104)]+A
   V=[(588,0,116),(587,20,116)]+B
   patch(hood,paint,U[:3],V[:3])
   uvpanel(lamp,'Tail',Q(A),Q(B))
   cluster=parts[lamp][-6:]
   del parts[lamp][-6:]
   parts[hood].extend(cluster[:3])
   parts[lamp].extend(cluster[3:])
   joint_u=cluster[2][2][1][0]
   lid_edge=[A[3]]
   lid_bottom=B[3]
  # Interpolate the hood/deck from exact lamp corners to the glass seal.
  fractions=[p[1]/U[-1][1] for p in U]
  end=screens[front]
  def linear(t):
   t=t*6;i=min(5,int(t));return mix(end[i],end[i+1],t-i)
  E=[linear(t) for t in fractions]
  last=U;outer=[U[-1]]
  for t in ((.14,.32,.55,.78,1) if front else (.21,.47,1)):
   row=[]
   for i,(a,b) in enumerate(zip(U,E)):
    u=fractions[i];x,w,h=mix(a,b,t)
    if front:
     z=hit('hood_center',x)[2]
     h+= (z-h)*(1-u**2)
     h-=sin(t*pi)*(1+5*u)
     if i>=3:
      section='section_lamp'+str([56,65,75,85,95,99,99][i-3])+'_0'
      wgt=.32*min(1,(180-x)/35)*min(1,(i-2)/2)
      if x<180:h=wgt*hit(section,x)[2]+(1-wgt)*h
    else:
     f=1-(1-t)**3
     h=a[2]+(b[2]-a[2])*f+1.5*sin(t*pi)
     x=a[0]+(b[0]-a[0])*t
    if t==1:x,w,h=b
    row.append((x,w,h))
   if front:patch(hood,'Bonnet',last,row)
   else:
    # Retain the full glass edge, converge the fixed quarter to its outer tip.
    if t<1:
     x,w,h=row[5]
     w=lid_edge[0][1]+4.1*min(1,(lid_edge[0][0]-x)/56)
     row[5]=(x,w,h)
     if t==.21:
      # Two local sections form a rolled, upswept trailing edge without
      # carrying extra stations through the seam or into the rear quarters.
      ridge=[];turn=[]
      for i in range(5):
       u=last[i][1]/75.5
       edge=last[i][0]
       crown=84.7+1.6*u**4
       row[i]=(*row[i][:2],crown)
       ridge.append((edge-4.9,last[i][1],crown-1.7*(1-u**5)))
       turn.append((edge-2.35,last[i][1],crown+.35+1.25*u**4))
      for ra,rb in [(last,turn),(turn,ridge),(ridge,row)]:
       patch(hood,'deck',ra[:5],rb[:5])
      panel(hood,'deck',last[4],last[5],turn[4])
      panel(hood,'deck',turn[4],last[5],ridge[4])
      panel(hood,'deck',ridge[4],last[5],row[5])
      panel(hood,'deck',ridge[4],row[5],row[4])
     else:patch(hood,'deck',last[:6],row[:6])
     lid_edge.append(row[5])
    else:
     row=end
     patch(hood,'deck',last[:5],row[:5])
     panel(hood,'deck',last[4],last[5],row[5],row[4])
     panel(hood,'deck',last[5],row[6],row[5])

     lid_edge.append(row[6])
   last=row;outer.append(row[-1])
  if front:fore=outer
  else:
   # The glass corner terminates on the lid seam. Independent longitudinal
   # bands sweep outboard to the fixed lamp corners without a radial fan.
   aft=[(483,96.9,90.1),(522,98.55,91.6),(545,101.55,95.2),U[8]]
   crown=[(503,89.9,85.6),(535,89.6,86.9),(555,89.2,90.7),U[6]]
   bands=list(zip(lid_edge[::-1],crown,aft[:3]+[U[7]]))
   def fair_quad(m,a,b,c,d):
    def score(p,q,r,t):
     u,v,w,z=map(Vector,(p,q,r,t))
     n=(v-u).cross(w-u);o=(w-u).cross(z-u)
     return n.normalized().dot(o.normalized())-.008*(w-u).length_squared/min(n.length,o.length)
    if score(b,c,d,a)>score(a,b,c,d):a,b,c,d=b,c,d,a
    panel('Body',m,a,b,c)
    panel('Body',m,a,c,d)
   for prev,nxt in zip(bands,bands[1:]):
    for k in range(2):fair_quad('deck',prev[k],nxt[k],nxt[k+1],prev[k+1])
   panel('Body','deck',aft[2],U[7],U[8])
  # End sections follow the full plan outline.
  endrows=[V]
  for j,h in enumerate(([145,151,167,180,185,191] if front else [123,136,157,174,186])):
   row=[]
   for i,p in enumerate(V):
    u=i/(len(V)-1)
    w=([0,24,44,55,61,72,86,96,103,107] if front else [0,19,37,52,66,78,87,94,100])[i]
    if front and i==3:w=55 if j in (0,4) else 59
    r='nose_mid' if front else 'rear_band'
    x=hit(r if w<rail(r)[-1][1] else r+'Corner',w,1)[0]
    x+=(1 if front else -1)*([4,1,0,2,1,0][j] if front else [5,0,1,4,8][j])
    if front and j==0:x=max(x,p[0]-5)
    if not front and j in [0,1] and 48<=w<=91:
     x=.65*x+.35*interp(w,[(f,hit('section_rear'+str(f)+'_2',h,2)[0]) for f in (48,66,79,91)])
    if front and j==1:x-=.4 if i==0 else .25
    row.append((x,w,h-(2 if front else 5)*u**4))
   if not front and j==0:
    for k0 in range(5):row[k0]=(*row[k0][:2],123)
    corner=(.5*(row[4][0]+lid_bottom[0]),70.9,120.9)
    lower_edge=[row[4],corner,lid_bottom]
   for i in range(len(row)-1):
    m=paint;n=bumper
    if front and 1<=j<=4 and i<3:m='222225'
    if front and j==3 and i in (5,6,7):m=black
    if not front and j==4 and i<7:m='valance'
    if front and j==5:m='paint'
    if not front and j==0:
     if i<4:n=hood
     if i==4:
      panel(hood,paint,V[4],V[5],corner,row[4])
      panel(bumper,paint,V[5],row[5],corner)
      panel(bumper,paint,corner,row[5],row[4])
      continue
    if m=='222225':
     pts=endrows[-1][i:i+2]+row[i:i+2][::-1]
     # Recess the mesh behind the existing bumper opening.
     back=[(x+3.1,w,h) for x,w,h in pts]
     for k0,boundary in enumerate([j==1,i==2,j==4,False]):
      if boundary:
       k1=(k0+1)%4
       panel(n,black,pts[k0],pts[k1],back[k1],back[k0])
     emit(n,m,*Q(back),uv=[(w/60,(185-h)/40) for x,w,h in pts])
    else:patch(n,m,endrows[-1][i:i+2],row[i:i+2])
   endrows.append(row)
  if front:frontedge=[r[-1] for r in endrows]
  else:rearedge=[r[-1] for r in endrows]
  panel('Chassis',black,*endrows[-1])
 # Close the sail panel and form the continuous belt.

 upper=fore+belt+aft
 def belt_at(x):
  for a,b in zip(upper,upper[1:]):
   if a[0]<=x<=b[0]:return mix(a,b,(x-a[0])/(b[0]-a[0]))
  return upper[0] if x<80 else upper[-1]
 # A low-frequency skin with no arch stations. The painted UVs cut both openings.
 X=sorted(set([p[0] for p in upper if p[0]<410 and not 330<p[0]<335 and not 205<p[0]<210]+[338,471,483,aft[1][0],upper[-1][0]]))

 assert min(r-l for l,r in zip(X[-3:],X[-2:]))>20
 def flank(x):
  top=belt_at(x)
  h=top[2];w=width(x)
  t=max(0,min(1,(x-420)/110))
  sill=194-4*t
  return [top,(x,w-3.1+max(0,x-544)*.07,h+(sill-h)*interp(x,[(483,.22),(522,.17),(555,.22)])),(x,w-.65,h+(sill-h)*.53),
          (x,w-3.15,181-3*t),(x,w-1.6,sill)]
 rows=[flank(x) for x in X]
 junction=rows[X.index(483)][0]
 panel('Body','pillar_C',tops[-1],lid_edge[-1],crown[0])
 panel('Body','pillar_C',tops[-1],crown[0],junction)
 panel('Body','pillar_C',tops[-1],junction,lows[-1])
 # The door owns a curved boundary independent of the quarter window.
 cut=rows[X.index(471)]
 for level in range(1,5):
  for _ in range(5):cut[level]=flank(rear_limit(cut[level][2]))[level]
 for i,(l,r) in enumerate(zip(X,X[1:])):
  x=(l+r)/2
  a,b=rows[i],rows[i+1]
  n='Door_F' if x<338 else 'Door_R'
  if r==471:
   top=[p for p in upper if l-1e-4<=p[0]<=r+1e-4]
   assert len(top)==5
   mid=flank(431)[1]
   # Fold both jamb stations into one shoulder vertex, then end it.
   panel(n,'Flank',top[0],top[1],mid,a[1])
   panel(n,'Flank',top[1],top[2],mid)
   panel(n,'Flank',top[2],top[3],mid)
   panel(n,'Flank',top[3],top[4],b[1],mid)
   panel(n,'Flank',a[1],mid,b[2],a[2])
   panel(n,'Flank',mid,b[1],b[2])
   panel(n,'Flank',a[2],b[2],b[3],a[3])
   panel('Body','Flank',a[3],b[3],b[4],a[4])
   continue
  for j in range(4):
   part=n if j<3 and 201<x<417 else 'Body'
   extra=[p for p in upper if l+1e-5<p[0]<r-1e-5]
   if j==1 and l==483:
    panel(part,'Flank',a[1],b[1],b[2])
    panel(part,'Flank',a[1],b[2],a[2])
   elif j==0 and len(extra)==1:
    panel(part,'Flank',a[0],extra[0],a[1])
    panel(part,'Flank',extra[0],b[0],b[1],a[1])
   else:panel(part,'Flank',a[j],b[j],b[j+1],a[j+1])
 # A central floor stops inboard of the tires.
 for l,r in [(X[0],84),(84,188),(188,431),(431,535),(535,X[-1])]:
  def edge(u):return (u,78,194-4*max(0,min(1,(u-420)/110)))
  patch('Chassis',black,[edge(l),edge(r)],[(u,0,edge(u)[2]) for u in (l,r)])
  if l not in (84,431):patch('Chassis',black,[edge(l),edge(r)],[flank(l)[-1],flank(r)[-1]])
 def skin_depth(u,h):
  return interp(u,[(x,interp(h,[(z,w) for _,w,z in row])) for row in rows for x in [interp(h,[(z,x0) for x0,_,z in row])]])
 # Independent horseshoe skins. End stations also bound the neighboring sheets.
 cuts=[(136,'front',72.25,200.8),(483,'rear',417.6,547.2)]

 transitions={}
 for k,key,left,right in cuts:
  name='Fender_F' if k==136 else 'Fender_R'
  mat=key+'flare'
  segments=16 if k==136 else 15
  rim=[];seam=[];cap=[];inside=[]
  # Sample the original stamped arch using radial planes about the axle.
  source=rail(key+'_outer')+rail(key+'_outerEnd')[1:]
  angles=[math.atan2(171-h,k-x) for x,w,h in source]
  angles=[a+2*pi if a<0 and p[0]>k else a for a,p in zip(angles,source)]
  assert all(a<b for a,b in zip(angles,angles[1:]))
  for i in range(segments+1):
   t=i*pi/segments
   c=-cos(t);d=-sin(t)
   x=float(np.interp(t,angles,[p[0] for p in source]))
   z=float(np.interp(t,angles,[p[2] for p in source]))
   if i in (0,segments):x,z=(left if i==0 else right),171
   u=k+52.02*c;v=171+52.02*d
   w=skin_depth(x,z)-.23
   # Preserve original fender swell but keep smooth width variation around the ring.
   seat=(x,w,z)
   lip=(u,width(u)+.25,v)
   seam.append(seat);rim.append(lip)
   cap.append((mix(seat,lip,.49)[0],width(.51*x+.49*u)+1.15,.51*z+.49*v))
  # Both lower legs follow the sill. The wheel tub stays on the body.
  for row in [seam,cap,rim]:
   for i in [0,-1]:
    p=row[i];x,w,z=p
    row.insert(0 if i==0 else len(row),(x,w+.3,194 if x<500 else 190))
  for j,(A,B) in enumerate(zip([seam,cap,inside],[cap,rim])):
   patch(name,mat,A,B)
  liner=[(x,78,z) for x,w,z in rim]
  patch('Body',key+'opening',rim,liner)
  for a,b in zip(liner,liner[1:]):panel('Body',black,a,b,(k,78,171))
  for i in [0,-1]:
   panel('Chassis',black,seam[i],rim[i],(rim[i][0],0,rim[i][2]),(seam[i][0],0,seam[i][2]))
  for j,row in enumerate([seam,cap,rim]):
   # Analytic radial normals avoid changes in curvature at the vertical ends.
   for i,(x,w,z) in enumerate(row):
    t=min(pi,max(0,(i-1)*pi/segments))
    slope=[.81,.16,-.6][j]*(.23+.77*sin(t)**.7)
    taper=(width(x+.3)-width(x-.3))/.6
    fender_normals[tuple(round(v,6) for v in q(x,w,z))]=Vector((s,taper+slope*cos(t),slope*sin(t))).normalized()
  assert min(math.hypot(x-k,z-171) for x,w,z in rim)>52
  assert max(abs(171-z) for x,w,z in rim)<53
 for edge,col,n in [(frontedge,rows[0],'Bumper_F'),(rearedge,rows[-1],'Bumper_R')]:
  edge=[col[0]]+edge
  i=j=0
  while i<len(edge)-1 or j<len(col)-1:
   if j==len(col)-1 or (i<len(edge)-1 and edge[i+1][2]<col[j+1][2]):
    panel(n,paint,edge[i],edge[i+1],col[j]);i+=1
   else:
    panel(n,paint,edge[i],col[j],col[j+1]);j+=1
  panel('Chassis',black,col[-1],edge[-1],(edge[-1][0],0,edge[-1][2]),(col[-1][0],0,col[-1][2]))
 # All stem faces stop exactly at the inboard socket of the housing.
 profile=[(-9,-5),(-3,-8),(6,-7.6),(8.5,-5),(8.5,5),(5,7.2),(-3,7.3),(-7,6),(-9.8,3),(-10.2,-1)]
 def mirror(w,r,x=223,z=87):
  return [q(x+u*r,w,z+h*r) for u,h in profile]
 root_ring=mirror(96,.33,219,94)
 socket=mirror(106,.38,221,90)
 levels=[socket,mirror(109,1),mirror(121,1),mirror(125,.68)]
 ring('Door_F','212530',root_ring,socket)
 for i,(a,b) in enumerate(zip(levels,levels[1:])):
  for j in range(len(profile)):
   if i==1 and j==3:
    surround=[a[3],a[4],b[4],b[3]]
    center=tuple(np.mean(surround,axis=0))
    pane=[mix(center,p,.88) for p in surround]
    ring('Door_F','212530',surround,pane)
    emit('Door_F','93ABBF',*pane)
   else:emit('Door_F','182F94',a[j],a[(j+1)%len(profile)],b[(j+1)%len(profile)],b[j])
 emit('Door_F','182F94',*levels[-1])
 assert max(abs(p[0]) for p in root_ring)<min(abs(p[0]) for p in socket)
 assert min(abs(p[0]) for p in levels[1])>max(abs(p[0]) for p in socket)
 def scoop(x,w,y):return [(x,w*t,y+t*t*1.1) for t in (0,.78,1)]
 roof=[scoop(94,41,105),scoop(96,40,96),scoop(101,39,94),scoop(119,37,94),scoop(147,31,99)]
 for i,(a,b) in enumerate(zip(roof,roof[1:])):
  patch('Hood',black if i==0 else 'scoop',a,b)
  panel('Hood',paint,a[-1],b[-1],(b[-1][0],44,110),(a[-1][0],44,110))
 (root.parent/'specs/consumed.json').write_text(json.dumps(sorted(used)))
exec((root/'doors.py').read_text())
for n,fs in parts.items():
 for i,(m,points,uv) in enumerate(fs):
  if m in paint_ids:fs[i]=(m,points,[paint_uv(m,p) for p in points])
  if n=="Body" and m in side_ids and min(218-p[2]*S for p in points)<178:
   xs=[303.5-p[1]*S for p in points]
   assert not (min(xs)>204 and max(xs)<414),('Detached door strip',xs)
exec((root/'equipment.py').read_text())
