"""Camera and proportions from two three-quarter renders. World: s aft from front axle, x half width, z from hub. Unit: rim radius."""
import numpy as np, sys
from scipy.optimize import least_squares, brentq
from scipy.spatial.transform import Rotation as Ro
np.seterr(all='ignore')
W,H=1344,756
rims={'F':{'f':(608,765,420,634),'r':(1187,1275,247,410)},'B':{'f':(1125,1196,346,490),'r':(657,783,426,623)}}
# name: [guess, (view, side, px, py, weight)...]  side 1 is the visible flank, -1 the far one
O={
'lamp_in':[(-2.8,1.9,1),('F',1,386,482),('F',-1,131,419)],'lamp_out':[(-1.4,2.9,1.4),('F',1,582,416),('F',-1,189,336)],'lamp_hood':[(-2.4,2,1.2),('F',1,422,448),('F',-1,161,384)],
'ws_top':[(4.4,1.7,2.6),('F',1,890,173),('F',-1,660,139,.4)],'ws_bot':[(2.1,2.5,1.7),('F',1,808,303),('F',-1,466,250,.6)],
'tl_out':[(11.9,2.7,1.3),('B',1,554,407),('B',-1,162,362),('F',1,1275,193,.4)],'tl_in':[(12.7,1.1,1.45),('B',1,366,387),('B',-1,204,367)],'tl_low':[(12.5,1.7,1.2),('B',1,422,415),('B',-1,181,385)],
'boot':[(12.5,1.5,1.6),('B',1,404,369),('B',-1,188,342)],'bl_bot':[(11.3,1.1,1.9),('B',1,466,329),('B',-1,311,317)],'ex_out':[(12.8,.8,.1),('B',1,329,532),('B',-1,220,514)],'ex_in':[(12.8,.1,.1),('B',1,279,525),('B',-1,266,524)],
'mirror_tip':[(3,3.4,1.9),('F',1,977,285,.5),('F',-1,493,212,.5),('B',1,1047,298,.5)],'mirror_top':[(3,3.1,2.1),('F',1,921,257,.5),('F',-1,515,192,.5),('B',1,1012,281,.5)],
'dlo_tip':[(8.7,1.8,2.1),('F',1,1116,163),('B',1,693,287)],'handle_f':[(6.4,2.7,1.2),('F',1,1078,281),('B',1,892,370)],'handle_r':[(7,2.7,1.2),('F',1,1107,266),('B',1,859,370)],
'blade_f':[(1.3,2.6,1.4),('F',1,765,351),('B',1,1108,321)],'blade_r':[(2,2.6,1.4),('F',1,805.5,339),('B',1,1079,321)],'div_top':[(7,1.6,2.4),('F',1,1028,150),('B',1,780,253)],'div_bot':[(6.9,2,1.8),('F',1,1053,211),('B',1,818,312)],
'door_ft':[(2.8,2.4,1.6),('F',1,839,301),('B',1,1033,313)],'door_fb':[(2.6,2.6,-.4),('F',1,855,493),('B',1,1053,475)],'arch_f':[(.3,2.9,1.4),('F',1,712,371),('B',1,1166,314)],'arch_r':[(9.6,2.9,1.4),('F',1,1240,217),('B',1,732,379)],
'sill_f':[(1.4,2.7,-.7),('F',1,779,556),('B',1,1099,479)],'sill_r':[(8.2,2.7,-.7),('F',1,1152,402),('B',1,788,563)],'q_door':[(6.8,2.6,.2),('F',1,1086,354),('B',1,868,462)],'q_arch':[(8.2,2.7,.3),('F',1,1164,329),('B',1,800,477)]}
names=list(O);N=len(names);sgn={'F':-1.,'B':1.}
T=np.linspace(0,2*np.pi,121)[:-1];cc,ss=np.cos(T),np.sin(T)
def P(v,c,X):
    X=np.atleast_2d(X)*[1,sgn[v],1];q=X@Ro.from_rotvec(c[1:4]).as_matrix().T+c[4:7];f=np.exp(c[0]);return np.c_[W/2+f*q[:,0]/q[:,2],H/2+f*q[:,1]/q[:,2]]
obs=[(i,*(tuple(o)+(1,))[:5]) for i,k in enumerate(names) for o in O[k][1:]]
V={v:[j for j,o in enumerate(obs) if o[1]==v] for v in 'FB'}
idx={v:np.array([obs[j][0] for j in V[v]]) for v in V};sd_={v:np.array([[1,obs[j][2],1] for j in V[v]]) for v in V}
px={v:np.array([[obs[j][3],obs[j][4]] for j in V[v]]) for v in V};wt={v:np.array([[obs[j][5]] if len(obs[j])>5 else [1.] for j in V[v]]) for v in V}
def raw(p):
    c={'F':p[:7],'B':p[7:14]};wb,tf,tr=p[14:17];X=p[17:].reshape(-1,3);rm=[];pt={}
    for v in 'FB':
        for k,s,t in(('f',0,tf),('r',wb,tr)):
            q=P(v,c[v],np.c_[s+cc,np.full(120,t),ss]);rm+=[q[:,0].min()-rims[v][k][0],q[:,0].max()-rims[v][k][1],q[:,1].min()-rims[v][k][2],q[:,1].max()-rims[v][k][3]]
        pt[v]=P(v,c[v],X[idx[v]]*sd_[v])-px[v]
    return np.array(rm),pt
def res(p):
    a,b=raw(p);return np.r_[a*.6,(b['F']*wt['F']).ravel(),(b['B']*wt['B']).ravel()]
def start(tf):
    g=np.load('p_good.npy')[:17].copy()
    # slide the car sideways so its flank sits at another half width
    d=tf-g[15];
    for a,v in((0,'F'),(7,'B')): g[a+4:a+7]-=Ro.from_rotvec(g[a+1:a+4]).apply([0,sgn[v]*d,0])
    g[15]+=d;g[16]=g[15]
    X=np.array([O[k][0] for k in names],float);X[:,1]+=d;return np.r_[g,X.ravel()]
if __name__=='__main__':
    tf=float(sys.argv[1]);p0=start(tf)
    s=least_squares(res,p0,loss='soft_l1',f_scale=2,x_scale='jac',max_nfev=150);p=s.x;c={'F':p[:7],'B':p[7:14]};wb=p[14];X=dict(zip(names,p[17:].reshape(-1,3)))
    np.save(f's_{tf}.npy',p);a,b=raw(p)
    def at(v,q,x):
        R=Ro.from_rotvec(c[v][1:4]).as_matrix();d=R.T@[(q[0]-W/2)/np.exp(c[v][0]),(q[1]-H/2)/np.exp(c[v][0]),1];o=-R.T@c[v][4:7];m=np.array([1,sgn[v],1]);d,o=d*m,o*m;return o+d*(x-o[1])/d[1]
    J=s.jac;cv=np.linalg.pinv(J.T@J)*2*s.cost/(len(s.fun)-len(p));e=np.sqrt(np.diag(cv))
    nose=at('F',(206,530),0);tail=at('B',(270,498),0);out=[f'start {tf} cost {s.cost:.1f} nfev {s.nfev} wb {wb:.2f}±{e[14]:.2f} tf {p[15]:.2f}±{e[15]:.2f} tr {p[16]:.2f} f {np.exp(p[0]):.0f} {np.exp(p[7]):.0f} | nose {nose.round(2)} tail {tail.round(2)} | front ovh/wb {-nose[0]/wb:.3f} rear {(tail[0]-wb)/wb:.3f}',
     f' roofs F {at("F",(820,102),0).round(2)} B {at("B",(740,203),0).round(2)}']
    if len(sys.argv)>2:
        out+=[f'  {k} {X[k].round(2)}  '+' '.join(f'{v}{int(sd_[v][j,1])}:{b[v][j].round(1)}' for v in 'FB' for j in range(len(idx[v])) if idx[v][j]==i) for i,k in enumerate(names)]+[str(a.round(1))]
    print('\n'.join(out))
