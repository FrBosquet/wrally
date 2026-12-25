from tri2 import *
from even import even,E1
from scipy.interpolate import RBFInterpolator
from scipy.optimize import brentq
def curve(k,shift=0):
    c,T,e=even(*E1[k]); return [tuple(q+[shift,0,0]) for q in T]
def sheet(P,ax,smooth=30):
    P=np.array(P,float); i='sxz'.index(ax); rest=[j for j in range(3) if j!=i]
    if i!=1: P=np.r_[P,P*[1,-1,1]]
    P=P[np.unique(P.round(0),axis=0,return_index=True)[1]]
    f=RBFInterpolator(P[:,rest]/500,P[:,i],kernel='thin_plate_spline',smoothing=smooth*1e-4)
    return lambda Q: np.atleast_2d(Q)[:,i]-f(np.atleast_2d(Q)[:,rest]/500)
def hit(v,px,f,lo=0,hi=4700):
    o,k=ray(v,px); t=np.linspace(0.3,1.7,400)*np.linalg.norm(o-un([2300,0,500])[0])/np.linalg.norm(k)
    Q=mm(o+k*t[:,None]); g=f(Q); ok=(Q[:,0]>lo-300)&(Q[:,0]<hi+300)&(abs(Q[:,1])<1150)&(Q[:,2]>-100)&(Q[:,2]<1400)
    for a,b,m1,m2,u,w in zip(t,t[1:],g,g[1:],ok,ok[1:]):
        if u and w and m1*m2<0:
            r=brentq(lambda z: f(mm(o+k*z))[0],a,b); return mm(o+k*r)[0]
    return np.array([np.nan]*3)
tail_pts=curve('tail_bar')+curve('tail_lip')+curve('mouth_top',-55)+[tuple(q[:3]) for q in tri(*G['tail_edge'][:4],1,-1,n=11,lo=0)][1:]+[(4600,0,450),(4596,248,546),(4596,248,440),(4540,250,250),(4560,0,200),(4400,700,250),(4300,850,250),(4390,850,460),(4470,620,250)]
nose_pts=curve('nose_lip',30)+[tuple(q[:3]) for k in ('lamp_up','hood_side','drl') for q in tri(*G[k][:4],1,-1,n=11,lo=0)]+[(128,0,497),(300,0,590),(500,0,672),(110,480,350),(60,300,300),(60,0,300),(594,850,580),(519,850,481),(456,850,382),(400,850,290),(640,850,650),(330,700,430)]
TAIL=sheet(tail_pts,'s'); NOSE=sheet(nose_pts,'s')
def lift(v,P,f): return [hit(v,q,f) for q in P]
if __name__=='__main__':
    def pr(n,v,P,f): print('%-14s'%n,' '.join('(%.0f %.0f %.0f)'%tuple(q) for q in lift(v,P,f)))
    pr('lamp_low','front',[(395,506),(420,505),(450,500),(480,492),(520,479),(555,466),(571,458),(574,445),(568,432),(555,424),(535,423),(514,427),(503,428)],NOSE)
    pr('drl','front',[(420,497),(440,485),(461,474),(490,471),(511,469.5),(523,477)],NOSE)
    pr('proj_a','front',[(478,485),(548,449),(520,443)],NOSE)
    pr('mouth_side','front',[(400,554),(420,569),(440,588),(452,602)],NOSE)
    pr('panel','front',[(440,590),(470,596),(500,592),(517,583),(525,565),(535,540),(550,505),(568,470)],NOSE)
    pr('fin','front',[(332,547),(309,606),(345,548),(366,552),(378,580)],NOSE)
    pr('red','rear',[(510,407.5),(488,408),(440,404.5),(400,402.5),(350,401),(350,404),(400,407),(440,411),(477,414),(470,431),(480,430),(500,421)],TAIL)
    pr('vent','rear',[(420,470),(455,460),(487,452),(488,480),(495,530),(499,575),(493,583),(470,583),(452,575),(440,545),(425,505),(419,490)],TAIL)
    pr('plate','rear',[(315,482),(314,519),(268,476),(268,508)],TAIL)
    pr('mouth side','rear',[(320,480),(340,484),(355,498),(372,515),(385,523),(320,519)],TAIL)
    pr('diff','rear',[(304,525),(310,523),(360,526),(375,532),(395,552),(420,580),(440,603),(460,612),(500,612),(570,609)],TAIL)
    pr('fins','rear',[(357,545),(375,600),(304,530),(308,560),(325,597)],TAIL)
    pr('exh','rear',[(237,535),(290,542),(301,550),(304,570),(250,562),(243,555),(297,548),(299,568),(256,560),(242,540)],TAIL)
    pr('reverse','rear',[(249,518),(288,522),(287,526),(252,523)],TAIL)
    pr('mesh_up','rear',[(470,414),(440,413),(400,410),(362,432),(400,440),(440,434),(465,430)],TAIL)
    pr('cut','rear',[(497,537),(530,546),(577,557),(575,608),(500,612)],TAIL)
