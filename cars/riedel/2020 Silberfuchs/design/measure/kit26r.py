"""Drawings and tables of the 26R: front bumper, outlet of the front wing, diffuser, round tips and the wing on the boot lid. Run after form2.py."""
import json,math,struct,sys
import numpy as np
from pathlib import Path
HERE=Path(__file__).resolve().parent; CAR=HERE.parents[1]; SKILLS=next(p for p in HERE.parents if (p/'.agents/skills').exists())/'.agents/skills'; sys.path.insert(0,str(SKILLS/'wrally-car-assets/scripts')); import build as B
p=CAR/'design/car.json'; c=json.load(open(p)); H=1.258
b=open(CAR/'models/model.glb','rb').read(); n=struct.unpack('<I',b[12:16])[0]; g=json.loads(b[20:20+n]); D=b[28+n:]
def acc(i):
    a=g['accessors'][i]; v=g['bufferViews'][a['bufferView']]; t={5126:'<f4',5123:'<u2',5125:'<u4'}[a['componentType']]; k={'SCALAR':1,'VEC2':2,'VEC3':3}.get(a['type'],4)
    return np.frombuffer(D,t,a['count']*k,v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,k)
T=[]
for N in g['nodes']:
    if N.get('name') in('Body','Bumper_F'):
        for q in g['meshes'][N['mesh']]['primitives']:
            if g['materials'][q['material']]['name'] in('front','side','top'): T.append((acc(q['attributes']['POSITION'])+np.array(N.get('translation',[0,0,0])))[acc(q['indices']).reshape(-1,3)]/.93)
T=np.concatenate(T); T[:,:,2]+=2.299; T=T[(T[:,:,2].max(1)<1.05)&(T[:,:,0].min(1)>-.01)]
def side(d):
    """The front drawing cast on the built faces and seen from the side."""
    out=''
    for w in B.sample(d,14):
        P=[]
        for (x0,y0),(x1,y1) in zip(w,w[1:]+w[:1]):
            for k in range(max(1,int(math.hypot(x1-x0,y1-y0)/3))):
                f=k/max(1,int(math.hypot(x1-x0,y1-y0)/3)); x,y=x0+(x1-x0)*f,y0+(y1-y0)*f; X,Z=x*.004,H-y*.004
                A=T[:,0,:2]; e=T[:,1,:2]-A; h=T[:,2,:2]-A; q=np.array([X,Z])-A; det=e[:,0]*h[:,1]-e[:,1]*h[:,0]
                with np.errstate(all='ignore'): u=(q[:,0]*h[:,1]-q[:,1]*h[:,0])/det; v=(e[:,0]*q[:,1]-e[:,1]*q[:,0])/det
                m=(abs(det)>1e-9)&(u>=-1e-3)&(v>=-1e-3)&(u+v<=1.002)
                if m.any(): s=(T[:,0,2]+u*(T[:,1,2]-T[:,0,2])+v*(T[:,2,2]-T[:,0,2]))[m].min(); P.append((s/.004,y))
        out+='M'+'L'.join(f'{a:.2f} {b_:.2f}' for a,b_ in P)+'Z'
    return out
F=[('mouth26','mesh','M0 205H110C120 205 126 208 130 214L151 251C153 256 151 259 146 259H0Z'),
 ('mouth26_bar','graph','M0 229H138L140.5 233.5H0Z'),
 ('intake26','jet','M152 211C168 211 190 212 206 216C213 218 216 223 215 230L209 250C207 256 203 258 197 258H178C172 258 169 255 166 250L149 218C146 213 147 211 152 211Z'),
 ('intake26_mesh','mesh','M154 214C170 214 190 215 204 218.5C210 220 213 224 212 230L206.5 249C205 254 202 255.5 197 255.5H179C173 255.5 171 253 168.5 249L152 218C150.5 215 151 214 154 214Z'),
 ('intake26_blade','bronze','M154 229L215 224.5L213.5 233L159 238Z'),
 ('blade26','bronze','M0 262.5H198C210 262.5 218 254 224 241L230 241C226 258 216 269 201 269H0Z'),
 ('blade26_light','bronze_l','M0 262.5H198L199 264.2H0Z')]
arc=[(259.5+113*math.cos(a),229.4-113*math.sin(a)) for a in [math.radians(k) for k in range(2,46,4)]]
gill='M'+'L'.join(f'{x:.1f} {y:.1f}' for x,y in arc)+'C350 143 358 140.6 372 140.2L433.3 139.4V151C421 154 411 158 405 166C397 180 393 200 395 219C395.4 224 393 226.5 388 226.8L375 227.3Z'
old=['bronze_front','grille_lower','mouth','cheek_slot','bronze_front_light','bronze_front_shade','bronze_lip_light','mouth_bars','duct','duct_lip']
sh=lambda i,m,d,**k: dict(id=i,mat=m,d=d,**k)
blade=[s for s in c['views']['side']['shapes'] if s['id'] in('blade','blade_shade')]
c['kits']={'26r':{
 'front':{'drop':old,'shapes':[sh(i,m,d,sym=True) for i,m,d in F]},
 'side':{'drop':[*old,'vent','blade','blade_shade'],'shapes':[*(sh(i,m,side(d)) for i,m,d in F),sh('gill26','jet',gill),*blade]},
 'rear':{'drop':['diffuser_fins','diffuser_edge'],'shapes':[sh('diffuser26','jet','M0 236H84C94 236 101 243 108 254L121 280H0Z',sym=True)]}}}
json.dump(c,open(p,'w'),indent=1)
q=CAR/'specs/form.json'; f=json.load(open(q)); f['plain_name']='20T / 26T'
f['kits']={'26r':{'name':'26R','parts':['Body','Bumper_F','Bumper_R'],
 'fins':{'depth':.05,'thick':.012,'taper':[0,.35,.65,.85,.96,1],'lines':[[[x+7*k+x*.02*k,238+43*k] for k in(0,.2,.4,.6,.8,1)] for x in(20,49,78)]},
 'tips':{'at':[[.635,.332,4.511]],'bore_at':[[.6285,.332]],'turn':14,'r':.06,'out':.03,'deep':.13,'bore':.08,'sides':18},
 'wing':{'at':[4.385,1.0],'section':[[0,.004],[.08,.019],[.205,.034],[.207,.022],[.09,-.001]],'edge':2,'thick':.01,
  'span':[[0,.0,1,0],[.35,0,1,0],[.583,0,1,0]],
  'strut_x':[.485,.515,.555,.60],'strut_mat':'paint','strut_thick':.03,'sink':.012,
  'strut':[[4.285,4.45],[[4.312,.925],[4.492,.91]],[[4.343,.965],[4.545,.965]],[[4.372,1.012],[4.603,1.045]]]}}}
json.dump(f,open(q,'w'),indent=1)
