# Split UVs by panel. Keep paint normals continuous across material boundaries.
palette.update(Tail='AA0D18',RearPaint=paint,FrontPaint=paint,IntakeMesh='101621')
# Register the joint to the same pair of physical vertices on both lens rails.
palette['RoofFinish']=paint
palette['Hub']='A9AEBC'
joint_top=lid_edge[0][1]
joint_bottom=lid_bottom[1]
joint_z=lid_bottom[2]
# Give the steep trailing face texel area proportional to its drop.
def deck_run(x,h):return x+.93*max(0,h-85)
for n,fs in parts.items():
 for i,(m,pts,uv) in enumerate(fs):
  if uv:continue
  if m==paint and n in ('Tailgate','Bumper_R'):m='RearPaint'
  if m==paint and n in ('Hood','Bumper_F'):m='scoop' if n=='Hood' and min(303.5-p[1]*S for p in pts)>80 else 'FrontPaint'
  if m==black and n=='Bumper_F' and min(218-p[2]*S for p in pts)>148:m='IntakeMesh'
  def coords(p):
   x,w,h=303.5-p[1]*S,abs(p[0])*S,218-p[2]*S
   if m in ('FrontPaint','paint'):
    # Unwrap the return along vehicle length beyond the outer grille.
    return ((w+max(0,x-43)*.94)/144,1-(h-80)/120)
   if m in ('IntakeMesh','RearPaint','valance'):
    return (w/120,1-(h-80)/120)
   if m=='deck':return (w/110,1-(deck_run(x,h)-490)/120)
   if m in ('scoop',paint,'pillar_C'):return (w/112,1-(x-80)/480)
   if m=='Glass':return (w/110,1-(h-30)/90)
   if m=='182F94':return ((w-100)/28,1-(h-78)/20)
   if m in ('202127','4D5059','AFB3BE','CBCED4','111219'):
    return (.5+(x-(136 if x<300 else 483))/100,.5-(h-171)/100)
   if m=='Tire':return ((w-82)/28,.5-(h-171)/100)
   if m in ('CCD3DE','233048','ABC4E3'):return (.5+(w-(73 if np.mean([abs(v[0])*S for v in pts])<81 else 89))/18,.5-(h-132)/18)
   return (w/128,1-h/220)
  mapped=[coords(p) for p in pts]
  # End-on returns need their own plane. Preserve the vertical datum on trim.
  def area(a,b,c):
   return abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))
  if min(area(mapped[k-2],mapped[k-1],mapped[k]) for k in range(len(pts)))<1e-9:
   normal=(Vector(pts[1])-Vector(pts[0])).cross(Vector(pts[2])-Vector(pts[0]))
   axes=[j for j in range(3) if j!=max(range(3),key=lambda j:abs(normal[j]))]
   plane=np.array(pts)[:,axes]
   mapped=(.05+.9*(plane-plane.min(axis=0))/np.maximum(np.ptp(plane,axis=0),1e-8)).tolist()
   if m=='182F94':mapped=[(a,coords(p)[1]) for (a,b),p in zip(mapped,pts)] if 2 in axes else mapped
  fs[i]=(m,pts,mapped)

def texture(key,W,H):
 v,u=np.mgrid[0:2*H,0:2*W]
 u=(u+.5)/(2*W);v=(v+.5)/(2*H)
 x=u*120;y=v*120+80
 def rgb(code):return np.array(list(bytes.fromhex(code)),float)
 color=np.zeros((*x.shape,3))+rgb(palette.get(key,key) if key!='Tail' else 'AA0D18')
 def lay(mask,code):
  a=np.clip(mask,0.,1.)[...,None]
  color[:]=color*(1-a)+rgb(code)*a
 def line(d,width,code,amount=1):
  lay(np.clip(width+.5-abs(d),0,1)*amount,code)
 def seam(d):
  line(d-1.6,1.1,'6288CF',.64)
  line(d,.85,'03091D')
 def step(t):return np.clip(t,0,1)
 if key in ('RearPaint','valance'):
  # Lid joint and raised upper shoulder, then a recessed lower apron.
  # Rounded return into the bottom of the optical cluster.
  # Distance to the physical joint in the rear UV projection.
  def segment(a,b):
   _,ax,ay=a;_,bx,by=b
   dx,dy=bx-ax,by-ay
   t=step(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy))
   return np.hypot(x-ax-t*dx,y-ay-t*dy)
  path=[(0,0,123)]+lower_edge
  distance=np.minimum.reduce([segment(a,b) for a,b in zip(path,path[1:])])
  inside=(x<joint_bottom)&(y<np.interp(x,[p[1] for p in path],[p[2] for p in path]))
  d=np.where(inside,-distance,distance)
  line(d-2.8,2.4,'4166B3',.24*step((y-joint_z)/6))
  line(d,.75,'03091D',.94)
  line(d+1.5,.7,'0A1A57',.6)
  line(y-135+6*(x/105)**5,.65,'09184D',.86)
  line(y-137+6*(x/105)**5,1.15,'4566B0',.6)
  line(y-149,8,'091956',.22)
  d=y-159-np.maximum(x-74,0)**2*.045
  line(d+2,1.4,'5073CD',.65)
  line(d,1.2,'091D58')
  lay(step(d-3),'0A1021')
  lay(step(d-5),'292B35')
  line(d-6,.7,'575B65')
  line(d-8,1,'181920')
  lay(step(y-171)*step(50-x)*step(1.3-abs((x+6)%12-6)),'101218')
  r=np.hypot(x-66,y-178)
  lay(step(12-r),'090A10')
  line(r-12,1,'444654')
  # A single shallow fold between the lamp tips, fading into the trim.
  d=y-105+.00055*x*x
  line(d,1.05,'081649',.79*step((42-x)/5))
  line(d-1.6,1.3,'253F9C',.36*step((42-x)/5))
 elif key=='deck':
  x=u*110;y=490+v*120
  # The clearcoat provides the moving highlight. Shade only the rolled lip.
  t=step((582-y)/56)
  d=x-np.interp(y,[deck_run(p[0],p[2]) for p in lid_edge[::-1]],[p[1] for p in lid_edge[::-1]])
  line(d,.62,'071338',.92)
  line(d-1.15,.62,'3D57A0',.46)
  roll=y-np.interp(x,[p[1] for p in U],[p[0] for p in U])+4.9
  strength=step((74-x)/14)
  lay(step((roll-.25)/2.3)*strength*.32,'050F40')
  line(roll-.68,.54,'6685D2',.52*strength)
  line(roll-3.1,.95,'07123A',.56*strength)
 elif key=='Tail':
  x=u*128;y=v*32
  border=np.minimum.reduce([x,128-x,y,32-y])
  # Dark gasket, ruby upper reflector, light guide and reverse insert.
  color[:]=rgb('B60C13')
  lay(.27+.18*np.cos(1.9*x)*np.sin(2*y),'F42B23')
  d=np.maximum(abs(y-9)-3.4,np.maximum(6-x,x-115))
  lay(step(1-d),'640818')
  lay(step(-d)*(.36+.24*np.cos(x*1.25)),'DC151B')
  line(y-14.5,.8,'FF4E36',.85)
  lay((y>17)&(y<28)&(x>5)&(x<97),'740514')
  d=np.maximum.reduce([18-y,y-26,7+.5*(y-18)-x,x-91+.32*(y-18)])
  lay(step(1-d),'D44A42')
  lay(step(-d),'F3CBC1')
  line(y-21.4,1.4,'FFF6E5',step(-d))
  line(border-2,.65,'FF5642',.76)
  lay(step(1.7-border),'350819')
  line(x-128*joint_u,1.18,'1B0813')
 elif key in ('FrontPaint','paint','IntakeMesh'):
  if key!='IntakeMesh':x=144*u
  # The hood joint terminates at the duct. Do not repeat it beside the lens.
  seam(y-126)
  lay(step((x-49)/2),'142C92')
  seam(y-141+.00034*x*x)
  line(y-147+.00032*x*x,2,'507DD8',.52)
  d=x-58+.09*(y-158)
  line(d-3,1.65,'4B71C9',.64)
  line(d,1.3,'071740')
  line(y-184+.00023*x*x,1.25,'030D2C')
  line(y-186+.00023*x*x,1,'7793D4',.6)
  lay(step(y-188),'111522')
  if key!='IntakeMesh':
   fade=step((x-91)/29)
   lay(fade*fade*(3-2*fade),'142C92')
  if key=='IntakeMesh':
   color[:]=rgb('0A0E16')
   line((y-1)%4-2,.65,'424858')
   line(np.hypot(x-88,y-173)-4.5,1,'676E81')
   lay(np.hypot(x-88,y-173)<3.6,'253349')
   line(np.hypot(x-88,y-172)-1.5,.9,'BCCDDD')
 elif key=='RoofFinish':
  # Fine longitudinal weatherstrips and glass seals, with a quiet crown.
  d=(1-u)*72
  lay(.14*u**4,'0D2058')
  line(d-2.7,.85,'304FAD',.43)
  line(d-1.25,.62,'091643',.89)
  line(d,.46,'111E4D',.8)
  line(np.minimum(v,1-v)*153,.95,'0A1426',.94)
 elif key in (paint,'pillar_C'):
  lay(.09*u**4,'0D2058')
 elif key=='scoop':
  x=u*112
  line(x-72,1,'0A1B51',.7)
  line(x-70,1.5,'5377CE',.57)
  if key=='scoop':line(x-35,3,'5779BF',.58)
 elif key=='Glass':
  lay(.45*(1-v),'090F21')
  line(v-.06,.04,'0B111C',.87)
  lay(step((u-.83)*9)*.35,'0A1422')
 elif key in ('202127','4D5059','AFB3BE','CBCED4','111219','CCD3DE','233048','ABC4E3'):
  r=np.hypot(u-.5,v-.5)
  color*=1+.17*np.cos(r*62)[...,None]
  if key=='4D5059':lay(np.cos(24*np.arctan2(v-.5,u-.5))>.8,'292B35')
  if key=='202127':line(r-.409,.007,'44454B')
  if key=='ABC4E3':lay(r<.12,'EEF8FF')
 elif key=='Hub':
  x=(u-.5)*18;y=(v-.5)*18;r=np.hypot(x,y)
  color[:]=rgb('B9BFCA')
  color*=(.92-.15*y/9+.07*np.cos(1.7*r))[...,None]
  def edge(radius,width,tint):
   lay(step((width-abs(r-radius))*4+.5),tint)
  edge(8.43,.22,'69727F')
  edge(8.1,.16,'E0E6F2')
  lay(r<3.75,'222837')
  lay(r<3.26,'959FB0')
  lay(r<2.86,'242D43')
  edge(2.42,.09,'616D80')
  for angle in np.arange(5)*tau/5:
   a=x-5.85*sin(angle);b=y+5.85*cos(angle)
   d=np.hypot(a,b)
   lay(d<1.98,'EFF2FF')
   lay(np.hypot(a,b+.16)<1.9,'333849')
   lay(d<1.5,'0F1523')
   hexagon=np.maximum(abs(a),.5*abs(a)+.866*abs(b))
   lay(hexagon<1.16,'7B8392')
   lay((hexagon<1.16)&(b<0),'F9FAFF')
   lay(hexagon<.82,'B3BDCC')
 elif key=='Tire':
  lay(np.abs(np.cos(u*14))<.24,'101015')
  lay(np.cos(v*93+4*abs(u-.5))>.78,'15161A')
 else:
  color*=1+(.09*np.cos(5*v)+.025*np.sin(29*u))[...,None]
  if key=='182F94':line(v-.68,.04,'071039')
 rgba=np.ones((2*H,2*W,4),np.float32)
 rgba[:,:,:3]=np.clip(color[::-1]/255,0,1)
 img=bpy.data.images.new(key,W,H,alpha=False)
 img.pixels.foreach_set(pixel_map(rgba).ravel());img.update();img.pack()
 mat=material(key)
 tree=mat.node_tree
 tex=tree.nodes.new('ShaderNodeTexImage');tex.image=img;tex.interpolation='Closest';tex.extension='EXTEND';tex.location=(-600,300)
 tree.links.new(tex.outputs[0],tree.nodes.get('Principled BSDF').inputs['Base Color'])
 if key in ('Tail','RearPaint','FrontPaint','deck','RoofFinish','Hub'):
  img.filepath_raw=str(root/'textures'/(key+'.png'));img.file_format='PNG';img.save();img.pack()

for key in sorted({m for fs in parts.values() for m,_,_ in fs}|{'272C34',dark}):
 if key in materials:continue
 size={'Hub':(64,64),'RoofFinish':(96,160),'RearPaint':(192,192),'FrontPaint':(160,128),'Tail':(128,32),'deck':(192,192),paint:(64,128),'valance':(128,128),'IntakeMesh':(128,128),'paint':(160,128),'scoop':(64,128)}.get(key,(32,32))
 texture(key,*size)
