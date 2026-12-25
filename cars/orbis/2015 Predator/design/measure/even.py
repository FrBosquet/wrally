from tri import *
def even(v,px,x0,s,z,xm,reg=.012,plan=None):
    """One even curve across the centre: s and z are polynomials in (x/xm)^2. Starts are the values at the centre; the
    regulariser keeps the plan close to `plan`, how far the ends sit from the centre in mm."""
    P=dense(px,90); u=np.linspace(-1,1,161)
    def Q(c): t=u*u; return np.c_[c[0]+c[1]*t+c[2]*t**2+c[3]*t**4, u*xm, c[4]+c[5]*t+c[6]*t**2]
    lead=plan if plan is not None else 0
    def f(c):
        q=proj(v,Q(c)*[1,1,1]); D=np.sqrt(((P[:,None]-q[None])**2).sum(2))
        i=D.argmin(1); r=[]
        for p_,j in zip(P,i):
            a,b=q[max(j-1,0)],q[min(j+1,len(q)-1)]; t=b-a; r.append(((p_-a)[0]*t[1]-(p_-a)[1]*t[0])/max(np.hypot(*t),1e-9))
        ends=[np.hypot(*(q[0]-P[np.argmin(((P-q[0])**2).sum(1))])),np.hypot(*(q[-1]-P[np.argmin(((P-q[-1])**2).sum(1))]))]
        return np.r_[r,np.array(ends)*(3 if x0 else 0),(c[1]+c[2]+c[3]-lead)*reg,c[2]*reg*.6,c[3]*reg*.6,c[6]*reg*2]
    b=least_squares(f,[s,lead,0,0,z,0,0],loss='soft_l1'); c=b.x; e=np.abs(f(c)[:90])
    T=Q(c)[80::16]
    return c,T,(e.mean(),e.max())
E1={
# tail, x0 True: both ends are marked
'blade_top':('rear',[(513,397),(480,391),(420,381),(360,376),(300,372),(240,367),(200,364.5),(184,366)],1,4500,850,850,.012,-170),
'blade_low':('rear',[(514,401),(470,395),(410,386),(350,379),(270,374),(189,373)],1,4500,830,850,.012,-170),
'tail_bar':('rear',[(510,407.5),(488,408),(440,404.5),(400,402.5),(350,401),(300,399),(250,394.5),(212,391.5),(178,387)],1,4460,785,850,.012,-120),
'tail_lip':('rear',[(502,421),(470,431),(420,440),(380,447),(340,450),(310,449),(270,447),(230,440),(195,425),(177,407)],1,4520,630,850,.012,-160),
'mouth_top':('rear',[(385,522),(372,503),(352,485),(330,480),(315,479),(222,467),(205,465),(198,467),(192,480),(187,497)],1,4600,560,530,.012,-60),
'lip_roof':('rear',[(735,297),(728,292),(710,288),(682,286),(675,290),(626,289),(620,287),(590,290),(563,295)],1,2900,1090,455,.012,-20),
'nose_lip':('front',[(175,500),(200,511),(240,520),(300,526),(360,532),(420,534),(480,530),(520,523)],0,60,440,850,.012,350),
'mouth_f':('front',[(178,517),(200,522),(260,535),(330,546),(385,549),(400,554)],1,40,390,560,.012,120),
'splitter':('front',[(165,590),(195,592),(230,600),(300,613),(312,620),(326,626),(400,630),(470,630),(585,619)],0,0,110,930,.012,400),
'screen_top':('front',[(772,302),(740,296.5),(700,292.5),(660,290.7),(640,290.5),(605,290.5)],1,1800,1130,480,.012,130),
'screen_base':('front',[(405,384),(412,387),(460,391.5),(540,393),(580,391)],0,900,760,560,.012,250),
}
if __name__=='__main__':
    for k,a in E1.items():
        c,T,e=even(*a); print('%-11s err %.1f max %.1f '%(k,*e),' '.join('(%.0f %.0f %.0f)'%tuple(q) for q in T))
