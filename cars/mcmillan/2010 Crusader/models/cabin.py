# Compact sports interior. Use shared seat patterns and low-poly bolsters.
def cushion(x,y,z,w,d):
 return [(x+u*w,y+v*d,z) for u,v in [(-1,-.8),(1,-.8),(1,.7),(.68,1),(-.68,1),(-1,.7)]]
box(dark,0,-.29,.34,1.45,2.1,.12)
box(dark,0,-1.35,.93,1.44,.46,.08)
def dash(y,z,h,width):
 return [(x,y,z+v*h) for x,v in [(-width,-1),(width,-1),(width,.5),(.6*width,1),(-.6*width,1),(-width,.5)]]
loft('272C34',[dash(.50,.81,.11,.73),dash(.69,.85,.132,.77),dash(.86,.85,.09,.71)])
box(black,0,.49,.79,.31,.06,.24)
box(dark,0,.45,.82,.245,.023,.12)
box(dark,0,.045,.505,.215,.82,.205)
box(black,0,.23,.62,.155,.16,.045)
box('272C34',-.37,.44,.924,.39,.2,.125)
# Inclined steering rim with three spokes and a hub.
def steering(t,r,depth=0):
 return (-.37+r*cos(t),.332+.36*r*sin(t)+depth,.875+.93*r*sin(t))
rim=[circle(14,lambda t:steering(t,r,dep)) for r,dep in [(.15,0),(.177,-.012),(.177,.018)]]
for a,b in zip(rim,rim[1:]):strip(black,a,b,True)
strip(black,rim[-1],rim[0],True)
tube(Vector((-.37,.33,.875)),Vector((-.37,.548,.79)),.036,black)
for t in (0,pi,1.5*pi):
 face(dark,steering(t-.4,.04),steering(t-.12,.155),steering(t+.12,.155),steering(t+.4,.04))
box(black,-.37,.337,.875,.135,.075,.105)
finish('Interior')
for s in [-1,1]:
 x=s*.375
 for y in [.08,-.78]:
  front=y>0
  solid('272C34',cushion(x,y,.42,.242,.24),cushion(x,y,.565,.242,.24))
  # Bolstered back with a continuous tapered shoulder profile.
  def back(z,w,shift,depth):
   return [(x+w*u,y+shift+v*depth,z) for u,v in [(-1,-.6),(1,-.6),(1,.68),(.73,1),(.6,.27),(-.6,.27),(-.73,1),(-1,.68)]]
  loft('272C34',[back(.49,.229,-.17,.102),back(.885,.255,-.251,.11),back(1.047,.17,-.278,.065)])
  solid(dark,cushion(x,y-.286,1.029,.138,.083),cushion(x,y-.307,1.195 if front else 1.15,.109,.063))
  if front:
   for side in (-1,1):
    box(dark,x+side*.202,y+.017,.57,.072,.426,.068)
finish('Seat')
