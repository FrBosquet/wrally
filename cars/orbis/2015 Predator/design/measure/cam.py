"""Solved cameras of the Predator in millimetres: s aft from the nose, x half width, z above the ground."""
import sys, json, numpy as np
sys.dont_write_bytecode=True
sys.path.insert(0,'/private/tmp/claude-501/s/734236868084/scratchpad/repo/.agents/skills/wrally-car-assets/scripts')
import measure as m
from pathlib import Path
from scipy.optimize import least_squares
W=Path('/private/tmp/claude-501/s/734236868084/scratchpad'); TR=1.215; LEN=4600.; HALF=3.33
class S2(m.Solver):
    q=1.
    def rims(self,v,cam,wb,tf,tr):
        out=[]
        for wheel,s,t,r in (('front',0,tf,self.q),('rear',wb,tr,1.)):
            a=self.project(v,cam,np.c_[s+r*np.cos(m.TURN),np.full(120,t),r*np.sin(m.TURN)]); l,ri,top,b=self.data['rims'][v][wheel]
            out+=[a[:,0].min()-l,a[:,0].max()-ri,a[:,1].min()-top,a[:,1].max()-b]
        return np.array(out)
d=json.loads((W/'cand/predator/design/trace.json').read_text())
for k in ('tail_kink','roof_fin'): d['points'].pop(k,None)
S=S2(d,{v:(1344,756) for v in m.VIEWS})
def solve():
    best=None
    def f(z):
        S.q=z[-1]; return np.r_[S.residual(z[:-1]),(z[16]-HALF)*300,(z[15]-HALF)*300]
    for h in (2.9,3.6):
        S.q=1.; c,x=S.solve(h); s=least_squares(f,np.r_[x,1.],loss='soft_l1',f_scale=2,x_scale='jac',max_nfev=300)
        if best is None or s.cost<best.cost: best=s
    np.save(W/'cam.npy',best.x); return best
if '--solve' in sys.argv or not (W/'cam.npy').exists(): print('cost',solve().cost)
p=np.load(W/'cam.npy'); S.q=p[-1]; C={'front':p[:7],'rear':p[7:14]}; WB=p[14]
def ray(v,px): return S.ray(v,C[v],px)
def pl(v,px,ax,val):
    o,k=ray(v,px); return o+k*(val-o[ax])/k[ax]
nose=pl('front',(248,604),1,0.)[0]
# The rearmost thing is the bumper at the centre, under the plate.
tail=pl('rear',(268,560),1,0.)[0]
K=LEN/(tail-nose); GR=-TR
def mm(q): q=np.atleast_2d(q); return np.c_[(q[:,0]-nose)*K,q[:,1]*K,(q[:,2]-GR)*K]
def un(q): q=np.atleast_2d(np.array(q,float)); return np.c_[q[:,0]/K+nose,q[:,1]/K,q[:,2]/K+GR]
def proj(v,Q): return S.project(v,C[v],un(Q))
def on(v,px,ax,val):
    """Pixel to car, on the plane where axis s, x or z has this value in mm. x negative is the far side."""
    i='sxz'.index(ax); val={0:val/K+nose,1:val/K,2:val/K+GR}[i]; return mm(pl(v,px,i,val))[0]
PTS=dict(zip(S.names,mm(p[17:-1].reshape(-1,3))))
if __name__=='__main__':
    e=S.errors(p[:-1])
    for v in m.VIEWS: print(v,'rims',S.rims(v,C[v],*p[14:17]).round(1),[(S.names[int(r[0])],int(r[1]),round(float(np.hypot(*q)),1)) for r,q in sorted(zip(S.arr[v],e[v]),key=lambda z:-np.hypot(*z[1]))[:7]])
    print('front axle s %.0f wb %.0f faces %.0f %.0f tyre %.0f front rim ratio %.3f'%(-nose*K,WB*K,p[15]*K,p[16]*K,2*TR*K,p[-1]))
    print('roof z',on('rear',(760,272),'x',0),on('front',(740,274),'x',0))
    for n,q in PTS.items(): print('  %-14s %5.0f %5.0f %5.0f'%(n,*q))
