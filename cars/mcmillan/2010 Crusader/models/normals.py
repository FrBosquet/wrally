# Keep one tangent plane per smooth joint even across UV islands and object pivots.
owners=defaultdict(set)
samples=defaultdict(list)
for obj,faces0 in parts.items():
 for mat,points,_ in faces0:
  if mat=='Tail' or mat in (paint,'RearPaint','deck','Flank','RoofFinish','pillar_C'):
   for p in points:
    owners[p].add((obj,mat))
    samples[p].append((mat,normal(points)))
shared={}
for p,labels in owners.items():
 if len(labels)<2:continue
 mats={m for n,m in labels}
 x,w,h=303.5-p[1]*S,abs(p[0])*S,218-p[2]*S
 side=1 if p[0]>0 else -1
 if 'Tail' in mats:
  a=[v for m,v in samples[p] if m=='Tail']
  shared[p,'Tail']=sum((v if v.dot(a[0])>=0 else -v for v in a),Vector()).normalized()
 if 'RoofFinish' in mats:
  direction=Vector((.37*side,(360-x)*.0015,1))
 elif x>510 and 'Flank' in mats and 'deck' in mats:
  direction=Vector((.85*side,-.13-.42*max(0,(x-525)/30),.81))
 elif x>510 and ('RearPaint' in mats or 'deck' in mats):
  direction=Vector((side*max(0,(w-54)/45),-1,.55 if h<110 else .08))
 else:continue
 vs=[v if v.dot(direction)>=0 else -v for m,v in samples[p] if m!='Tail']
 if not vs:continue
 result=sum(vs,Vector()).normalized().lerp(direction.normalized(),.6).normalized()
 for m in mats-{'Tail'}:shared[p,m]=result
# Roll the deck smoothly into the fixed shoulder. The glass corner belongs to
# both panels so its normal must be the same as the continuation of the crown.
for p,labels in owners.items():
 if not any(m=='deck' for _,m in labels):continue
 x,w=303.5-p[1]*S,abs(p[0])*S
 side=1 if p[0]>0 else -1
 lip=np.interp(w,[a[1] for a in U],[a[0] for a in U])
 run=max(0,lip-x)
 roll=.08+.84*math.exp(-run/13)
 if w<75 and x>550:
  taper=min(1,(75-w)/12)
  roll=(1-taper)*roll+taper*np.interp(run,[0,2.35,4.9,10,20,36],[6,2.4,.03,-.19,.075,.15])
 edge_w=np.interp(x,[a[0] for a in aft],[a[1] for a in aft])
 u=min(1,w/edge_w)
 outer=.57+.38*min(1,max(0,(x-522)/28))
 v=Vector((side*(.10*u+outer*u**10),-roll*(1-.46*u**6),1)).normalized()
 for obj,m in labels:
  if m!='Tail':shared[p,m]=v

# Blend the bumper return and quarter using a common tangent field.
for obj,fs0 in parts.items():
 for m,pts,_ in fs0:
  if m not in ('FrontPaint','paint','Flank','Bonnet'):continue
  for p in pts:
   x,w,h=303.5-p[1]*S,abs(p[0])*S,218-p[2]*S
   if x>67.1 or w<70 or (m=='Bonnet' and x<66.9):continue
   side=1 if p[0]>0 else -1
   t=min(1,max(0,(x-43)/24))
   angle=np.interp(w,[70,86,96,103,107],[.33,.62,.92,1.10,1.22])
   angle+=t*(1.49-angle)
   lift=.025+.075*math.exp(-max(0,h-138)/10)+.32*max(0,(138-h)/15)
   shared[p,m]=Vector((side*sin(angle),cos(angle),lift)).normalized()
# Match the quarter glass surround, sail and side at their shared belt.
for p,labels in owners.items():
 mats={m for n,m in labels}
 if 'pillar_C' in mats and 'Flank' in mats and 'deck' not in mats:
  v=Vector((1 if p[0]>0 else -1,-.08,.72)).normalized()
  for m in mats:shared[p,m]=v
# Keep the highlight moving along the shoulder rather than the lid perimeter.
for p,labels in owners.items():
 x,w,h=303.5-p[1]*S,abs(p[0])*S,218-p[2]*S
 if not (482<x<556 and 79<w<115 and 80<h<115):continue
 if not any(m in ('Flank','deck','pillar_C') for _,m in labels):continue
 side=1 if p[0]>0 else -1
 angle=interp(w,[(79,.24),(90,.53),(97,.86),(102,1.04),(115,1.34)])
 slope=interp(x,[(482,.01),(522,-.065),(544,-.20),(556,-.34)])
 direction=Vector((side*sin(angle),slope,cos(angle))).normalized()
 for _,m in labels:
  if m!='Tail':shared[p,m]=direction
