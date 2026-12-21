import json,subprocess
from math import dist
d=json.load(open('design.json'))['views']
roles=['flat','studio','textures']
frames=[subprocess.check_output(['magick',f+'.png','-depth','8','rgb:-']) for f in roles]
output={}
left=16
for k in ['top','front','side','rear']:
 a,b,w,h=d[k];y0=(290-h)//2
 def pixel(buf,x,y):
  i=((y+y0)*1837+left+x)*3
  return buf[i:i+3]
 picks=output[k]={}
 def add(key,test):
  row={f:test(buf) for f,buf in zip(roles,frames)}
  picks[key]=row
  if max(dist(row['flat'],xy) for xy in row.values())>2:raise ValueError((k,key,row))
 for x in range(42,w-42,13):
  for key,order in [('upper',range(h)),('lower',reversed(range(h)))]:
   order=list(order)
   def edge(buf):
    for y in order:
     p=pixel(buf,x,y)
     if dist(p,[250,214,218])>56:return [x,y]
    raise ValueError((k,x))
   add(key+'_'+str(x),edge)
 for y in range(49,h-31,13):
  for key,order in [('left',range(w)),('right',reversed(range(w)))]:
   order=list(order)
   def edge(buf):
    for x in order:
     if dist(pixel(buf,x,y),[250,214,218])>56:return [x,y]
    raise ValueError((k,y))
   add(key+'_'+str(y),edge)
 # Local transects across internal seams. Use peak contrast, with subpixel weighting.
 def line(name,x,y,axis):
  def detect(buf):
   def pix(i):return pixel(buf,x+i*(1-axis),y+i*axis)
   weights=[dist(pix(i-1),pix(i))**2 for i in range(-3,4)]
   if max(weights)<9:raise ValueError(('low contrast',k,name))
   delta=round(sum(i*t for i,t in zip(range(-3,4),weights))/max(1,sum(weights)),2)
   return [x+delta*(1-axis),y+delta*axis]
  add(name,detect)
 if k=='side':
  for X in [136,483]:
   for key,Y in [('outer',108),('inner',119),('rim',137)]:line(str(X)+key,X,Y,1)
  for X,Y in [(197,126),(198,146),(338,130),(337,162),(444,140),(460,120)]:line(f'door_{X}',X,Y,0)
  for name,X,Y in [('header',299,49),('glass_base',305,93),('headlamp',46,124),('tail',578,99),('arch_sill',280,181),('mirror',238,79),('scoop',122,94)]:line(name,X,Y,1)
 elif k=='top':
  for name,X in [('nose_light',31),('cowl',157),('header',235),('roof',408),('rear_glass',477),('scoop',96)]:line(name,X,128,0)
  for X in [255,347,380]:
   for Y in [72,183]:line(f'rail_{X}_{Y}',X,Y,1)
  for X,Y in [(43,55),(43,200),(507,57),(507,198)]:line(f'lamp_{X}_{Y}',X,Y,0)
 else:
  X=152 if k=='front' else 149
  for i in [-45,0,45]:
   line('header'+str(i),X+i,49 if k=='front' else 47,1)
   line('base'+str(i),X+i,92 if k=='front' else 80,1)
  for i in [-1,1]:
   for j in [58,82,97]:
    for y in ([127,138] if k=='front' else [101,115]):line(f'lamp_{i*j}_{y}',X+i*j,y,1)
   if k=='front':
    line('grille'+str(i),X+i*59,159,0);line('scoop'+str(i),X+i*38,100,0)
   else:line('exhaust'+str(i),X+i*66,169,1)
 left+=w+16
json.dump(output,open('sheet-points.json','w'),indent=2)
