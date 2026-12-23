# Shared UV registration in profile and half-plan coordinates.
side_ids={'Flank','shoulder','relief','frontflare','rearflare'}
paint_ids=side_ids|{'Bonnet'}
def atlas(name,w,h,ids):
 y,x=np.mgrid[0:h,0:w].astype(float)
 x=(x+.5)/w; y=(y+.5)/h
 field=np.ones_like(x)
 def stroke(d,size):
  return np.exp(-.5*(d/size)**2)
 if name=='Flank':
  x=x*512+55;z=70+y*128
  def trace(keys,axis=0):
   a=np.array([p for k in keys for p in rail(k)])
   v=a[:,axis];f=a[:,2-axis];ix=np.argsort(v)
   q=x if not axis else z
   return np.interp(q,v[ix],f[ix]),(q>=min(v))&(q<=max(v))
  h,inside=trace(['shoulder'])
  h=np.where(x<175,114+.095*(175-x),h)
  d=z-h
  fade=np.clip((x-80)/55,0,1)*np.clip((578-x)/48,0,1)
  field+=fade*(.22*stroke(d+1.6,1.35)-.15*stroke(d-1.6,2.1)-.055*stroke(d-6,5))
  h,inside=trace(['scallop'])
  fade=np.clip((x-202)/35,0,1)*np.clip((435-x)/30,0,1)
  field+=fade*(.26*stroke(z-h-1.8,1.2)-.24*stroke(z-h+2.3,3.8))
  for k in ['front','rear']:
   arch,keep=trace([k+'_outer',k+'_outerEnd'])
   field+=keep*(.16*stroke(z-arch-1.5,1.3)-.09*stroke(z-arch+1,1.3))
  for keys in [['front_shut','front_return'],['rear_tip','rear_sweep','rear_shut'],['b_shut']]:
   seam,keep=trace(keys,2)
   if keys[0]=='rear_tip':
    # Route the rear edge on sheet metal outside the tire cutout.
    seam=np.minimum(seam,483-np.sqrt(np.maximum(0,55**2-(171-z)**2)))
   field+=keep*(.14*stroke(x-seam-1.1,.5)-.72*stroke(x-seam,.55))
  bottom,keep=trace(['front_lower','rear_lower'])
  field+=keep*(-.52*stroke(z-bottom,.62)+.13*stroke(z-bottom-1.25,.7))
  for k in ('handle_front','handle_rear'):
   center=np.array(rail(k)[:-1]).mean(axis=0)
   a=x-center[0];b=z-center[2]
   bowl=np.hypot(a/12,b/3.5)
   field-=.26*stroke(bowl,.8)
   bar=np.hypot(np.maximum(0,np.abs(a)-11),b)
   field+=.37*stroke(b+1.6,.68)*(np.abs(a)<12)-.55*stroke(bar,1.15)
  # Use a second UV band so the filler appears only on the profile side.
  outline=np.array(rail('fuel_outline')[:-1])
  cx,_,cz=outline.mean(axis=0)
  r=np.hypot(outline[:,0]-cx,outline[:,2]-cz).mean()
  distance=np.hypot(x-cx,z-cz)-r
  cap=field-.61*stroke(distance,.7)+.12*stroke(distance+1.3,.65)
  field=np.vstack((cap,field))
 else:
  x0=x
  x=12+y*200;u=np.abs(x0-.5)*224
  for k,mag in [('hood_ridge',.28),('hood_seam',.14)]:
   a=np.array(rail(k))
   d=u-np.interp(x,a[:,0],a[:,1])
   fade=np.clip((x-34)/23,0,1)*np.clip((201-x)/18,0,1)
   field+=mag*fade*(stroke(d+1.3,1.3)-.74*stroke(d-1.45,2))
   if k=='hood_seam':field-=fade*.54*stroke(d,.5)
  field-=.15*stroke(u-41,1.9)*np.clip((x-93)/9,0,1)*np.clip((143-x)/16,0,1)
  # The Impero uses 15 neighboring horizontal samples to reject broad lighting.
  local=field-sum(np.roll(field,k,axis=1) for k in range(-7,8))/15
  field=1+np.clip(local*1.65,-.19,.07)
 rgb=field[:,:,None]*np.array([20,44,146])/255
 rgba=np.ones((*field.shape,4),np.float32)
 rgba[:,:,:3]=np.clip(rgb[::-1],0,1)
 H0,W0=field.shape
 img=bpy.data.images.new(name+' finish',W0//2,H0//2,alpha=False)
 img.pixels.foreach_set(pixel_map(rgba).ravel());img.update()
 img.filepath_raw=str(root/'textures'/(name+'.png'));img.file_format='PNG';img.save();img.pack()
 if name!='Flank':
  for key in ids:material(key,img)
  return
 for key in ['frontflare','rearflare']:material(key,img)
 # Binary coverage at texel centers, extending through the sill.
 yy,xx=np.mgrid[0:128,0:256]
 xx=55+(xx+.5)*2
 yy=70+(yy%64+.5)*2
 holes=np.minimum((xx-136)**2,(xx-483)**2)+np.maximum(171-yy,0)**2 < 57**2
 masked=pixel_map(rgba)
 masked[:,:,3]=(~holes)[::-1]
 atlas=bpy.data.images.new('Masked lateral',256,128,alpha=True)
 atlas.alpha_mode='STRAIGHT'
 atlas.pixels.foreach_set(masked.ravel());atlas.update()
 atlas.filepath_raw=str(root/'textures'/'Cutout.png');atlas.file_format='PNG';atlas.save();atlas.pack()
 for key in ['Flank','shoulder','relief']:material(key,atlas)
atlas('Flank',512,128,sorted(side_ids))
atlas('Bonnet',192,144,['Bonnet'])
def paint_uv(key,p):
 x,w,z=303.5-p[1]*S,abs(p[0])*S,218-p[2]*S
 if key=='Bonnet':return (.5+p[0]*S/224,1-(x-12)/200)
 return ((x-55)/512,1-(z-70)/256-(.5 if p[0]>0 else 0))
