"""Everything of form.json that is not the shape of the skin. Run after form1.py."""
import sys, json
from pathlib import Path
HERE=Path(__file__).resolve().parent; CAR=HERE.parents[1]; SKILLS=next(p for p in HERE.parents if (p/'.agents/skills').exists())/'.agents/skills'
sys.path[:0]=[str(HERE),str(SKILLS/'wrally-car-model/scripts')]
import wire_stub
from skin import skin as mk
import numpy as np
P=CAR/'specs/form.json'; F=json.load(open(P)); H=1.258
C=json.load(open(CAR/'design/car.json')); sys.path.insert(0,str(SKILLS/'wrally-car-assets/scripts')); import build
prof=build.sample(build.named(C,'side')['silhouette'],12)[0]; top=sorted({round(x*.004,4):H-y*.004 for x,y in prof if y<200 and x<320}.items())
G=mk(F,lambda s:float(np.interp(s,*zip(*top)))).grids
E=[]
for A in (np.array(G['lower'],float),): 
    for B in (A,A.transpose(1,0,2)): E.append(np.stack([B[:,:-1].reshape(-1,3),B[:,1:].reshape(-1,3)],1))
E=np.concatenate(E); L=np.array(G['lower'],float)
def half(s,z):
    """Half width of the flank at a station and a height."""
    c=np.array([[np.interp(s,L[i][:,0][L[i][:,0].argsort()],L[i][:,k][L[i][:,0].argsort()]) for k in (1,2)] for i in range(len(L))]) if False else None
    v=[]
    for r in L:
        j=[k for k in range(len(r)-1) if min(r[k][0],r[k+1][0])<=s<=max(r[k][0],r[k+1][0]) and abs(r[k+1][0]-r[k][0])>1e-9]
        q=max(((r[k]+(r[k+1]-r[k])*(s-r[k][0])/(r[k+1][0]-r[k][0])) for k in j),key=lambda q:q[1]); v.append((q[2],q[1]))
    v.sort(); return float(np.interp(z,*zip(*v)))
line=lambda v,i:build.sample(build.named(C,v)[i],12)
seam={i:np.array(build.sample(next(l['d'] for l in C['views']['side']['lines'] if l['id']==i),12)[0]) for i in ('seam_door_front','seam_door_rear','door_floor')}
path=lambda a:'L'.join(f'{x:.1f} {y:.1f}' for x,y in a)
a,b,c=seam['seam_door_front'],seam['door_floor'],seam['seam_door_rear']; b=b[b[:,0]>a[-1][0]]; 
F['belt']=[[490.8,97.9],[549.5,99.3],[639.5,98.9],[717,97.2],[762,94.4],[809.5,89.2],[844.5,82.9],[867,75.7],[890.8,63.7]]
at=lambda q,z,d:float(np.interp((H-z)/.004,q[:,1][q[:,1].argsort()],q[:,0][q[:,1].argsort()]))*.004+d
shell=lambda q,Z,d,i:[[round(at(q,z,d if n else d+(.02 if d>0 else 0)),3),round(half(at(q,z,d),min(z,.83))-i-(.035 if z>.8 else 0),3),z] for n,z in enumerate(Z)]
F.update({
 'outline_tol':{'headlight':1.4,'taillight_panel':1.2,'taillight':1.2,'dlo':1.1,'glass_front':1.1,'glass_quarter':1.1,'exhaust_tip':1.3},
 'glass_alpha':.78,'plain_cover':True,'floor_end':4.24,'top_rows':[[1.78,5]],'windscreen':'grid','rear_glass':'fixed','glass_top':3.5,'glass_half':[.485,.452],'glass_frame':.013,
 'hood_reach':1.2,'lamp_lights':['headlight_drl_'+k for k in ('ul','ur','ll','lr','mid')],'exhaust':-.012,'lamp_aim':[-1,.2,.1],'lamp_depth':.09,'lamp_wall':'#56616a','thin':{'mm':.5,'deg':4},
 'cuts':{
  'hood':(lambda q:f'M{q[0][0]} -10'+''.join(f'L{x} {y}' for x,y in q)+f'L{q[-1][0]} -10Z')(json.load(open(HERE/'hood_front.json'))),
  'bumper_front':'M172 168.7H142L128.3 168.2L120.8 164.4L100 158L80 163L72.5 166.9L69 163L62.8 163.9L62 140H-40V330H172Z',
  'bumper_rear':'M984 155L999.5 152L1034.5 145L1068.3 134L1085 128L1160 118V330H984Z',
  'hatch':'M-10 80H131V119H-10Z',
  'hatch_top':'M1000 -5V119L1020.8 133.7L1042 145.5L1062 147L1084.5 143L1102 136.2L1111 131.2L1165 128V-5Z',
  'door_front':'M'+path(a)+'L'+path(b)+'L'+path(c)+'L764 80L772 -20H440L470 90Z',
  'door_window':'M300 -20H783L777 39L761 86L757.6 96V120H300Z'},
 'skip_shapes':{'side':['sill_edge_light','splitter_edge'],'front':['splitter_edge','windscreen_seal'],'rear':['backlight_seal'],'top':['backlight_seal','windscreen_seal']},
 'unseen':[['Body','Bumper_F',[-10,0,58,330]]],
 'mirror':{'at':[2.2,.958,.925],'size':[.1,.084,.052],'foot':[2.08,.805,.852]},
 'splitter':{'from':0,'to':.65,'out':.024,'top':.142,'bottom':.11,'depth':.12,'rise':.012,'steps':9},
 'skirt':[[s,round(half(s,.17)+.018,3),round(half(s,.17)-.07,3),t,.118] for s,t in ((1.43,.15),(2.0,.17),(2.75,.193),(3.2,.182),(3.335,.162))],
 'cabin':{'front':1.52,'dash':1.96,'top':.828,'floor':.235,'half_width':.69,'back':3.1,'shelf':[[3.12,.835,.63],[3.6,.85,.6],[4.0,.86,.54],[4.13,.895,.46],[4.215,.9,.2]],'seat':[2.42,.28,1.07]},
 'engine':[.9,1.5,.6],
 'hinges':{'Door_F':1.747,'Door_pivot':[1.747,round(half(1.747,.6)-.008,3),.6],'Door_axis':[0,1,0],
  'Door_shell':[shell(a,(.82,.775,.71,.6,.4,.35,.32),.06,.028),shell(c,(.835,.8,.72,.6,.45,.40,.355),-.03,.012)],'card_foot':[.305,.335],'jamb':[.865,.8],'Tailgate':[4.27,.905]},
 'fuel':[3.985,round(half(3.985,.825),3),.05],
})
F['tail_wrap']='rear'
F['scale']=.93     # Fran, 2026-12-25: 4.28 m instead of 4.60
json.dump(F,open(P,'w'),indent=1); print(F['hinges'],F['fuel'],F['skirt'])
