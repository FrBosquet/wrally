from lift import *
from scipy.optimize import minimize_scalar
Bp=np.array(tr_['dlo'][2]);seg=list(zip(Bp,np.r_[Bp[1:],Bp[:1]]))
def dist(q): return min(np.hypot(*(a+(b-a)*np.clip(np.dot(q-a,b-a)/np.dot(b-a,b-a),0,1)-q)) for a,b in seg)
R=[]
for q in tr_['dlo_front'][2]:
    g=np.linspace(1.3,3.1,60);d=[dist(P('B',c['B'],plane('F',q,x))[0]) for x in g]
    # keep the crossing closest to the smooth surface
    x0=hit('F',q,glass)[1];m=[i for i in range(1,59) if d[i]<=d[i-1] and d[i]<=d[i+1] and d[i]<4];i=min(m,key=lambda i:abs(g[i]-x0)) if m else None
    if i is None: print(q,'none',round(min(d),1));continue
    s=minimize_scalar(lambda x:dist(P('B',c['B'],plane('F',q,x))[0]),bounds=(g[i-1],g[i+1]),method='bounded');w=plane('F',q,s.x);print([float(z) for z in D(w)],round(s.fun,1))
