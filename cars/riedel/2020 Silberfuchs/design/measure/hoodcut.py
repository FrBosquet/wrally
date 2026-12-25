"""Front edge of the hood: the approved front drawing cast on the built faces, written as a plan cut for form2.py."""
import json,struct,sys
from pathlib import Path
import numpy as np
HERE=Path(__file__).resolve().parent; CAR=HERE.parents[1]; sys.path.insert(0,str(next(p for p in HERE.parents if (p/'.agents/skills').exists())/'.agents/skills'/'wrally-car-assets/scripts'))
import build
c=json.load(open(CAR/'design/car.json')); d=next(l['d'] for l in c['views']['front']['lines'] if l['id']=='seam_hood')
R=np.array(build.sample(d,12)[0],float); H=1.258/.004
b=open(CAR/'models/model.glb','rb').read(); n=struct.unpack('<I',b[12:16])[0]; g=json.loads(b[20:20+n]); B=b[28+n:]
def acc(i):
    a=g['accessors'][i]; v=g['bufferViews'][a['bufferView']]; t={5126:'<f4',5123:'<u2',5125:'<u4'}[a['componentType']]; k={'VEC3':3,'SCALAR':1,'VEC2':2}.get(a['type'],4)
    return np.frombuffer(B,t,a['count']*k,v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,k)
T=[]
for nd in g['nodes']:
    if nd.get('name') in('Hood','Body','Bumper_F'):
        for p in g['meshes'][nd['mesh']]['primitives']:
            if g['materials'][p['material']]['name'] in('front','side','top'): T.append((acc(p['attributes']['POSITION'])+np.array(nd.get('translation',[0,0,0])))[acc(p['indices']).reshape(-1,3)])
T=np.concatenate(T).astype(float); Q=np.stack([T[...,0]/.004,H-T[...,1]/.004,(T[...,2]+2.299)/.004],-1)      # half width, height down, station
def cast(y,z):
    a,b_,c_=Q[:,0],Q[:,1],Q[:,2]; e,f=b_[:,:2]-a[:,:2],c_[:,:2]-a[:,:2]; D=e[:,0]*f[:,1]-e[:,1]*f[:,0]; D[abs(D)<1e-9]=1e9
    p=np.array([y,z])-a[:,:2]; u=(p[:,0]*f[:,1]-p[:,1]*f[:,0])/D; v=(e[:,0]*p[:,1]-e[:,1]*p[:,0])/D
    k=(u>-.002)&(v>-.002)&(u+v<1.002); return (a[:,2]+u*(b_[:,2]-a[:,2])+v*(c_[:,2]-a[:,2]))[k].min() if k.any() else None
L=np.r_[0,np.cumsum(np.hypot(*np.diff(R,axis=0).T))]; out=[]
for t in np.arange(0,L[-1],4.):
    y,z=np.interp(t,L,R[:,0]),np.interp(t,L,R[:,1])
    if y>131: break
    x=cast(y,z)
    if x is not None: out.append([round(x,2),round(y,2)])
# The whole seam is one closed convex curve in plan: hull of the cast front and the drawn sides, then a blur along its length.
rest=[(79.5,130.5),(94,134.6),(124.5,140.2),(174.5,150.2),(224.5,157.5),(262,161),(278,158),(300.8,138),(329.5,88),(345.8,38),(349.5,0)]
P=[(a,b) for a,b in out if b<108]+[(47.5,108),(53.5,117),(62,124.5)]+rest; P=np.array(P+[(a,-b) for a,b in P],float)
def hull(P):
    P=sorted(map(tuple,P)); cr=lambda o,a,b:(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]); H=[]
    for Q in(P,P[::-1]):
        h=[]
        for p in Q:
            while len(h)>1 and cr(h[-2],h[-1],p)<=0: h.pop()
            h.append(p)
        H+=h[:-1]
    return np.array(H)
h=hull(P); h=np.r_[h,h[:1]]; l=np.r_[0,np.cumsum(np.hypot(*np.diff(h,axis=0).T))]; n=1200; q=np.linspace(0,l[-1],n,endpoint=False); C=np.stack([np.interp(q,l,h[:,k]) for k in(0,1)],1)
sig=float(sys.argv[1]) if len(sys.argv)>1 else 9.; w=np.exp(-.5*((np.arange(n)-n//2)*l[-1]/n/sig)**2); w/=w.sum()
C=np.stack([np.real(np.fft.ifft(np.fft.fft(C[:,k])*np.fft.fft(np.fft.ifftshift(w)))) for k in(0,1)],1)
C=C[C[:,1]>=0]; a=np.arctan2(C[:,1],C[:,0]-190); C=C[np.argsort(-a)]       # from the nose, round the wing, to the screen
d=np.r_[0,np.cumsum(np.hypot(*np.diff(C,axis=0).T))]; k=np.arange(0,d[-1],7.); C=np.r_[np.stack([np.interp(k,d,C[:,j]) for j in(0,1)],1),C[-1:]]
D=np.diff(C,axis=0); turn=np.diff(np.unwrap(np.arctan2(D[:,1],D[:,0]))); print('points',len(C),'turns the other way:',int((turn>1e-3).sum()),'of',len(turn))
out=[[round(float(a),2),round(float(b),2)] for a,b in C]; out[0][1]=out[-1][1]=0.
json.dump(out,open(HERE/'hood_front.json','w')); print(out)
