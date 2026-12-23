from lift import *
import re, json, math
old=open('helpers_source.py').read()
exec(old[old.index('def S('):old.index('AX=(235')])
nan=lambda L:[q for q in L if not np.isnan(q[0])]
L3={k:nan(v) for k,v in out.items() if isinstance(v,list)}
AN=out['anchor'];CE=out['centre']
sd=lambda k,a=0,b=None:[(q[0],q[2]) for q in L3[k][a:b]]
fr=lambda k,a=0,b=None:[(q[1],q[2]) for q in L3[k][a:b]]
tp=lambda k,a=0,b=None:[(q[0],q[1]) for q in L3[k][a:b]]
def cv(pts,closed=False,corners=(),ax=None):
    """Smooth curve through points. Corners keep a sharp turn."""
    n=len(pts);co={i%n for i in corners};pts=[tuple(map(float,q)) for q in pts]
    def tan(i):
        q=pts[i]
        if ax is not None and abs(q[ax])<.01 and (not closed or i in co): return ((1 if i==0 or not closed and i==0 else -1),0) if ax==0 else (0,(1 if i==0 else -1))
        if not closed and i in(0,n-1): return None
        if i in co: return None
        a,b=pts[(i-1)%n],pts[(i+1)%n];return (b[0]-a[0],b[1]-a[1])
    d=f"M{f(pts[0][0])} {f(pts[0][1])}"
    for i in range(n if closed else n-1):
        a,b=pts[i],pts[(i+1)%n];ta,tb=tan(i),tan((i+1)%n);ch=(b[0]-a[0],b[1]-a[1]);l=math.hypot(*ch)
        def ctl(t,s,o):
            if t is None: t=ch
            m=math.hypot(*t) or 1;return (o[0]+s*t[0]/m*l/3,o[1]+s*t[1]/m*l/3)
        c1,c2=ctl(ta,1,a),ctl(tb,-1,b);d+="C"+" ".join(f(z) for z in(*c1,*c2,*b))
    return d+("Z" if closed else "")
def inset(pts,g):
    cx=[np.mean([q[i] for q in pts]) for i in(0,1)];n=len(pts);A=sum(pts[i][0]*pts[(i+1)%n][1]-pts[(i+1)%n][0]*pts[i][1] for i in range(n));o=[]
    for i in range(n):
        a,b=np.array(pts[i-1]),np.array(pts[(i+1)%n]);t=b-a;t=t/(np.hypot(*t) or 1);o.append(tuple(np.array(pts[i])+g*(1 if A>0 else -1)*np.array([-t[1],t[0]])))
    return o
def guide(L):
    q=[]
    for i in range(len(L)-1):
        a,b,c_,d=L[max(0,i-1)],L[i],L[i+1],L[min(len(L)-1,i+2)]
        for k in range(6):
            t=k/6;q.append(tuple(.5*(2*b[m]+(c_[m]-a[m])*t+(2*a[m]-5*b[m]+4*c_[m]-d[m])*t*t+(3*b[m]-a[m]-3*c_[m]+d[m])*t**3) for m in(0,1)))
    q.append(L[-1]);n=len(q);return ribbon(q,[1.2+2.8*math.sin(math.pi*min(1,.12+i/(n-1)*.88))**.6 for i in range(n)])
def mir(half,close=True):
    return half+[(-x,y) for x,y in half[::-1] if abs(x)>.01]
F0,R0,GY=224.0,921.0,212.0
def arch(cx,r,foot):
    k=r*.5523;return f"{f(cx-r+4)} {foot}L{f(cx-r)} {GY}C{f(cx-r)} {f(GY-k)} {f(cx-k)} {f(GY-r)} {f(cx)} {f(GY-r)}C{f(cx+k)} {f(GY-r)} {f(cx+r)} {f(GY-k)} {f(cx+r)} {GY}L{f(cx+r-4)} {foot}"
# --- side ---
sil=[(0,212),(3,198),(9,176),(20,158),(42,140),(75,123),(112,109),(160,97),(218,88.5),(274,85),(330,85.5),(380,89),(404,91),(440,69),(484,47),(530,27),(577,13),(612,5),(652,0),(700,3),(762,11.5),(821,23),(878,38),(932,53),(990,68),(1047,81),(1095,89),(1118,92.5),(1123,98),(1121,116),(1118,140),(1117,165),(1121,184),(1125,198),(1123,222),(1118,236),(1098,244),(1066,253),(1040,262),(330,265),(120,270),(14,270),(5,258),(1,236)]
SIL=cv(sil,True,[12,27,28,33,34,38,39,40,41])
dloo=[(426,100),(473,79),(505,60),(548,41),(598,31),(650,28),(706,30.5),(770,40),(831,52),(855,61),(836,69),(776,79.5),(728,85),(621,93),(534,96)]
gf=[(438,97),(476,81),(509,62),(550,45),(599,35),(650,32),(704,34),(732,37.5),(724,82),(621,90),(534,93.5)]
gq=[(742,39),(793,48.5),(834,58),(846,62),(830,67),(776,76.5),(734,81)]
va=[(sd('vent')[i]) for i in range(len(L3['vent']))]
ventS=[(400,128),(368,128),(347,132),(338,146),(342,168),(355,192),(371,217),(388,235),(396,220),(393,200),(384,172),(383,150)]
valS=[(1125,196),(1108,197),(1096,198),(1086,202),(1076,213),(1067,228),(1058,243),(1040,248)]
side={"tone":[[0,190],[.12,165],[.27,178],[.38,160],[.5,135],[.65,118],[.8,112],[.9,90],[1,60]],
"shapes":[S("silhouette","paint",SIL),
S("splitter","carbon","M4 258C20 266 50 268 70 268L122 256V271H4Z"),S("splitter_edge","edge",cv([(6,263),(27,266),(70,267),(90,265),(121,255)])+"L121 257L90 267L70 269L27 268L6 265Z"),
S("grille_lower","jet",cv([(-3,200),(9,196),(19,200),(28,209),(38,225),(48,244),(20,245),(-3,243)],True,[0,5,7])),
S("cheek_slot","jet",cv(sd('cheek')+[(56,243),(63,232),(67,216),(69,203),(70,188),(68,178),(62,171),(49,167)],True,[0,11])),
S("windscreen","glass",cv([(396,96),(440,67),(484,45),(530,25),(562,15),(566,26),(538,34),(494,55),(411,99)],True,[0,4,5,8])),
S("dlo","jet",cv(dloo,True,[0,9])),S("glass_front","glass",cv(gf,True,[0,7,8])),
S("glass_front_shine","glaze",cv([(509,62),(550,45),(599,35),(650,32),(704,34),(732,37.5),(730,51),(660,47),(590,53),(516,74)],True,[0,5,6,9])),
S("glass_quarter","glass",cv(gq,True,[0,3,6])),S("glass_quarter_shine","glaze",cv([(742,39),(793,48.5),(834,58),(790,55),(740,52)],True,[0,2,4])),
S("backlight","glass",cv([(848,25),(905,42),(960,57),(1012,70),(1047,79),(1047,85),(1013,83),(975,72),(930,58),(885,45),(845,35)],True,[0,4,5,6,10])),
S("louvre","carbon",cv([(828,34),(845,36),(885,46),(930,59),(975,73),(1011,83),(999,83),(980,79),(938,66),(890,52),(848,42)],True,[0,5])),
S("louvre_slots","jet","".join(f"M{f(862+25*i)} {f(42+7.8*i)}L{f(874+25*i)} {f(46+7.8*i)}L{f(870+25*i)} {f(50.5+7.8*i)}Z" for i in range(5))),
S("vent","jet",cv(ventS,True,[0,7])),
S("vent_wall","vent",cv([(398,131),(372,132),(361,142),(363,168),(373,195),(388,229),(393,216),(390,198),(381,172),(381,150)],True,[0,5])),
S("blade","jet",cv([(318,112.5),(323,110),(371,109),(364,115.5),(325,117.5)],True,[0,1,2,3,4])),S("blade_light","silver",cv([(322,112.8),(325,111.4),(366.5,110.6),(362,114),(326,115.8)],True,[0,1,2,3,4])),
S("sill","carbon",cv([(322,258),(426,255.5),(539,255),(661,252),(712,249),(754,251.5),(783,254.5),(830,260)],False)+"L830 270H322Z"),
S("sill_edge_light","edge",cv([(322,258),(426,255.5),(539,255),(661,252),(712,249),(754,251.5),(783,254.5),(830,260)])+"L783 256.6L754 253.6L712 251.2L661 254L539 257L426 257.6L322 260Z"),
S("sill_facet","graph","M340 262L539 262L705 261L805 260.5L705 264.5L539 266H340Z"),
S("headlight","jet",cv(sd('headlight'),True,[0])),S("headlight_inner","lens",cv(inset(sd('headlight'),2.6),True,[0])),
S("headlight_drl","led_w",guide(sd('headlight_drl'))),
S("headlight_projector","dark",circ(7.5,117,131.7)),S("headlight_eye","led_w",circ(4.8,117,131.7)),
S("taillight_panel","jet",cv([(1054.5,117),(1062,111.5),(1078,108),(1093,105.5),(1112,105.5),(1112,120),(1105,125),(1097,132),(1075,130.5),(1055.5,128)],True,[0,4,5,9])),
S("taillight","redcell","M1056.5 120L1070 114L1103 113L1108 116L1099 128.5L1078 128.7L1057 126Z"),
S("taillight_bar","red_l",ribbon(sd('tl_loop'),[2.6,3,3.4,3.6,3.6,3.6,3.6,3.6,3.4,3.2,2.8,2.4])),
S("bumper_vent","jet",cv(sd('bumper_vent',1),True,[1,6])),
S("valance","carbon",cv(valS)+"L1030 275H1130V196Z"),S("valance_edge_light","edge",cv(valS)+"L1059 245L1069 230L1078 215L1087 204.5L1097 200.4L1125 198.4Z"),
S("reflector","reflex",cv(sd('reflector'),True,[0,1,2,3,4])),
S("handle","handle",cv([(693,125),(699,122.5),(730,121),(736,123),(736,127),(731,129),(699,130.5),(693,128.5)],True),edge="#0c2529")],
"lines":[Ln("seam_hood",cv([(74,137),(88,129),(100,122),(124,116),(160,109),(212,104),(256,102),(319,101),(372,100),(405,99)])),
Ln("seam_door_front",cv([(426,100),(407,114),(401,130),(408,158),(420,192),(425,216),(414,231),(415,242)])),
Ln("door_floor",cv([(415,242),(539,238.5),(647,230.5),(676,222)])),
Ln("seam_door_rear",cv([(676,222),(699,207),(718,186),(745,152),(754,127),(750,108),(744,95),(734,85)])),
Ln("belt","M426 100L621 94L855 61",draw=False),Ln("character",cv(sd('catch_top')),draw=False),
Ln("catch_top",cv([(385,127.5),(400,127),(484,126),(578,123.5),(690,120)]),"crease",width=1.7),
Ln("catch_low",cv([(384,234),(398,225),(426,216),(538,211.5),(600,214)]),"crease",width=1.2),
Ln("vent_lip",cv([(400,126),(368,126),(345,130),(335.5,146),(340,168),(353,193),(369,218),(388,237)]),"crease"),
Ln("seam_bumper_front",cv(sd('seam_bumper_front')),width=.7),Ln("seam_bumper_rear",cv(sd('seam_lamp_rear')),width=.7),
Ln("seam_lamp_front",cv([(150,122),(166,125),(178,129)]),width=.7),
Ln("seam_quarter",cv([(716,196),(824,193)]),width=.7),Ln("fuel_cap",circ(13,1003,104),width=.7),
Ln("tail_corner",cv(sd('corner')),"crease",width=1.1),
Ln("arch_lip_front","M"+arch(F0,101,250),"crease",width=.7),Ln("arch_lip_rear","M"+arch(R0,99,250),"crease",width=.7),
Ln("cheek_lip",cv([(q[0]+3,q[1]-1.5) for q in sd('cheek')]),"crease",width=.7),
Ln("deck_lip",cv([(1117,95),(1109,97),(1101,99.6),(1078,104),(1065,106.5)]),"crease",width=.8)],
"cut":[{"id":"arch_front","d":"M"+arch(F0,97,300)+"Z"},{"id":"arch_rear","d":"M"+arch(R0,95,300)+"Z"}],
"light":[
Lt(cv([(150,108),(205,97),(275,93),(340,94),(395,100),(335,104),(270,104),(205,108)],True,[0,4]),.8,4),
Lt(cv([(352,121),(420,108),(520,104),(640,101),(740,97),(752,108),(690,116),(578,120),(484,123),(400,124)],True,[0,4]),.62,4),
Lt(cv([(404,130),(484,129),(578,127),(690,126),(738,140),(716,180),(660,200),(538,206),(430,210),(418,175)],True,[0,4,8]),-.42,10),
Lt(cv([(386,233),(426,217),(538,212),(650,211),(690,212),(628,221),(517,229),(426,234)],True,[0,4]),.85,2.2),
Lt(cv([(426,238),(540,234),(660,224),(660,232),(540,242),(426,246)],True,[0,2]),-.25,4),
Lt(cv([(768,104),(820,92),(880,87),(940,89),(1000,98),(1046,108),(980,108),(900,104),(830,110)],True,[0,5]),.78,4),
Lt(cv([(620,3),(700,6),(780,17),(850,34),(790,28),(700,14),(630,11)],True,[0,3]),.65,2.5),
Lt(cv([(24,165),(60,158),(110,156),(140,146),(120,166),(76,172),(40,166)],True,[0,3]),.5,4),
Lt(cv([(16,170),(40,150),(60,152),(40,160),(20,186)],True,[0,2]),.45,4),
Lt(cv([(82,190),(110,178),(122,190),(118,235),(80,248)],True,[0,2]),-.16,8),
Lt(cv([(1016,140),(1046,134),(1050,160),(1062,184),(1050,220),(1022,230),(1026,180)],True),-.2,8),
Lt(cv([(1062,140),(1116,136),(1116,146),(1066,150)],True,[0,1,2,3]),.45,3),Lt(cv([(1068,152),(1116,150),(1116,176),(1078,178)],True,[0,1,2,3]),-.35,4),
Lt(cv([(1074,182),(1100,186),(1122,186),(1122,193),(1096,194),(1072,190)],True,[0,2,3]),.55,2.5)],
"front":[S("mirror_foot","jet","M452 100L470 97L488 92L496 99L474 104L456 105Z"),
S("mirror","body",cv([(478,88),(482,77),(494,70.5),(510,72),(521,79),(525,89),(520,96),(500,99),(484,97)],True)),
S("mirror_base","jet",cv([(480,92),(500,95),(523,92),(519,97),(500,100),(485,98)],True,[0,2])),
S("mirror_light","bodylight",cv([(486,81),(496,75.5),(512,77),(500,79.5)],True,[0,2]))]}
# --- front ---
def silpath(h): return cv(mir(h),True,CORN)
hf=[(0,0),(60,2),(108,7.5),(138,16.5),(158,30),(170,46),(179,64),(185,84),(192,85),(208,92),(224,107),(234,128),(238.1,155),(238.1,205),(236,240),(229,262),(212,269.5)]
CORN=[7,16,17,26]
mF=[S("mirror_foot","jet","M196 103L206 96L222 92L230 96L212 102L200 108Z",sym=True),
S("mirror","body",cv([(203,86),(206,75),(217,69.5),(234,70.5),(248,76),(256.5,86),(255,94),(244,97.5),(224,98),(208,95)],True),sym=True),
S("mirror_light","bodylight",cv([(211,80),(219,74.5),(236,78),(222,79.5)],True,[0,2]),sym=True)]
gr=[(0,197),(48,197),(98,197),(119,200.5),(132,209),(143,225),(151.5,244),(115,244),(60,243),(0,241)]
hl=fr('headlight')
wsF=[(0,24),(70,25.5),(137,31),(150,49),(164,72),(181,98),(120,103),(60,105),(0,106)]
front={"tone":[[0,185],[.25,165],[.42,176],[.55,165],[.7,130],[.85,100],[1,60]],
"shapes":[S("silhouette","paint",silpath(hf)),
S("windscreen_seal","jet",cv(mir([(0,21),(72,22.5),(141,28),(155,48),(169,71),(187,100),(120,106),(60,108.5),(0,109)]),True,[2,5,11,14])),
S("windscreen","glass",cv(mir(wsF),True,[2,5,11,14])),
S("windscreen_shine","glaze",cv(mir([(0,24),(70,25.5),(137,31),(147,44),(70,39),(0,37.5)]),True,[2,3,7,8])),
S("wipers","jet",ribbon([(4,104),(50,99),(110,96),(150,94)],[3.4,3.4,3,2]),sym=True),
S("dlo_sliver","jet",cv([(157,31),(169,48),(178,66),(195,97),(190,97),(173,67),(164,49)],True,[0,3]),sym=True),
S("grille_lower","mesh",cv(mir(gr),True,[6,7,11,12]),edge="#07090b"),
S("chin_shadow","jet",cv([(0,241),(60,243),(115,244),(151.5,244),(148,248),(110,248),(0,245.5)],True,[0,3,6]),sym=True),
S("cheek_slot","jet",cv(fr('cheek')+[(154,241),(163,229),(168,214),(170,203),(169.5,188),(167,178),(161,171.5),(146,166)],True,[0,11]),sym=True),
S("splitter","carbon",cv([(70,262),(91,266),(122,266),(152,267),(185,265.6),(202,262),(213,254)])+"L232 262V271H70Z",sym=True),
S("splitter_edge","edge",cv([(74,262),(91,265.6),(122,266),(152,266.4),(185,264.6),(202,261),(213,253.6)])+"L213 256L202 263.4L185 267L152 268.6L122 268L91 267.6Z",sym=True),
S("headlight","jet",cv(hl,True,[0]),sym=True),S("headlight_inner","lens",cv(inset(hl,2.6),True,[0]),sym=True),
S("headlight_fin","glaze",cv([(158,146),(171,134),(178,140),(172,146)],True,[0,1,2,3]),sym=True),
S("headlight_drl","led_w",guide(fr('headlight_drl')),sym=True),
S("headlight_projector","dark",circ(9,181.6,130.5),sym=True),S("headlight_ring","silver",circ(7.4,181.6,130.5),sym=True),S("headlight_eye","led_w",circ(5.6,181.6,130.5),sym=True)],
"lines":[Ln("seam_hood",cv(ax=0,pts=[(0,137),(54,137),(85,137),(111,137),(128,137),(141,137)])+cv([(163,115.6),(168,107),(174,102),(186,99.9)]),sym=True),
Ln("rib_outer",cv([(82,107),(88,116),(97,132)]),"crease",sym=True,width=.9),Ln("rib_inner",cv([(26,107),(30,117),(36,128)]),"crease",sym=True,width=.6),
Ln("cheek",cv([(q[0]+2.5,q[1]-1.5) for q in fr('cheek')]),"crease",sym=True),Ln("grille_brow",cv(ax=0,pts=[(0,194.6),(48,194.6),(99,194.6),(121,198),(135,207),(146,223),(155,243)]),"ledge",sym=True,width=.8),
Ln("seam_bumper",cv(fr('seam_bumper_front')+[(238,196)]),sym=True,width=.7),Ln("seam_lamp",cv([(209,122),(222,126),(236,133)]),sym=True,width=.7)],
"light":[Lt(cv([(92,109),(130,106),(146,110),(128,124),(100,133),(104,120)],True,[0,2,4]),-.28,4,sym=True),
Lt(cv([(40,108),(78,108),(92,130),(70,130),(46,126)],True,[0,1,2]),.5,4,sym=True),
Lt(cv([(176,90),(196,89),(214,100),(222,112),(200,109),(178,106)],True,[0,3]),.8,3.5,sym=True),
Lt(cv(mir([(0,150),(60,148),(112,151),(136,160),(112,175),(60,184),(0,186)]),True,[3,9]),.5,5),
Lt(cv([(150,168),(166,176),(166,206),(152,238),(140,214),(128,198)],True,[0]),-.35,5,sym=True),
Lt(cv([(180,158),(206,148),(222,138),(222,150),(200,166),(182,172)],True,[0,2]),.5,4,sym=True),
Lt(cv([(226,140),(236,150),(236,250),(222,256),(214,220)],True),-.25,6,sym=True),
Lt("M0 249C60 250 110 250 150 249L148 254C100 257 50 256 0 255Z",.6,1.5,sym=True),
Lt(cv([(0,2),(60,5),(100,13),(60,10),(0,7)],True,[0,2,4]),.6,2,sym=True)],
"behind":[S("tyre","tyre","M167 255H228V289Q228 297.5 220 297.5H175Q167 297.5 167 289Z",sym=True),S("tread","jet","M181 262H183V297.5H181ZM196 262H198V297.5H196ZM211 262H213V297.5H211Z",sym=True)],"front":mF}
# --- rear ---
hr=[(0,0),(60,2),(108,7.5),(138,16.5),(158,30),(170,46),(179,64),(183,77),(193,79),(208,85),(225,100),(235,122),(238.1,150),(238.1,205),(236,240),(222,250),(208,253)]
co=fr('corner');inner=[(0,96)]+[(71,99),(108,101),(154,105)]+co
va=[(0,196),(57,196),(94,196.5),(127,197.4),(145,199),(157,203.2),(168,214),(178.5,229),(189,243),(221,247)]
ho=[(0,102),(36,102.4),(71,103.6),(109,105.3),(150,108.2),(183,112.5),(197.5,118.6),(198,127.3),(124,132.3),(102,124.5),(74,119.7),(0,118)]
bl=[(0,24.5),(39,25),(83,29.8),(104,33.5),(105,38),(99,55),(89,68),(78,83),(43,83.4),(0,82)]
lo=[(104,32.5),(116,34.3),(133,41.5),(134,50),(120,64),(110,73),(101,80),(92,83),(79,83.2),(90,68),(100,55),(106,38)]
rear={"tone":[[0,185],[.2,160],[.28,180],[.45,155],[.6,125],[.75,105],[1,60]],
"shapes":[S("silhouette","paint",cv(mir(hr),True,[7,16,17,26])),
S("fascia_shadow","shade",cv([(q[0]+1.5,q[1]+.8) for q in co]+[(0,186),(0,182.5)]+[(q[0]-1.8,q[1]-1) for q in co[::-1]],True,[0,11,12,13]),sym=True),
S("louvres","carbon",cv(lo,True,[0,8]),sym=True),
S("louvre_slots","jet","".join(f"M{f(121-7*i)} {f(39+7.6*i)}L{f(131-7.4*i)} {f(43+7.4*i)}L{f(118-7*i)} {f(45.5+7.4*i)}Z" for i in range(5)),sym=True),
S("backlight_seal","jet",cv(mir(inset(bl[:9],-2.2)+[(0,84.5)]) if 0 else mir([(0,22),(40,22.5),(85,27.3),(107,32),(108.5,39),(102,56),(92,69.5),(80,85.6),(43,86),(0,84.6)]),True,[3,7,11,15])),
S("backlight","glass",cv(mir(bl),True,[3,7,11,15])),S("backlight_shine","glaze",cv(mir([(0,24.5),(39,25),(83,29.8),(104,33.5),(103,42),(60,37),(0,35)]),True,[3,4,8,9])),
S("taillight_panel","jet",cv(ho,True,[0,6,7,11],0),sym=True),S("tail_bar","carbon","M0 110.4L82 111.8V116.6L0 115.2Z",sym=True),S("tail_bar_light","edge","M0 109.8L82 111.2V112.4L0 111Z",sym=True),
S("taillight","redcell",cv([(104,114),(140,114),(190,116.5),(195,120),(194.5,125),(156,128),(126,128)],True,[0,5,6]),sym=True),
S("taillight_cells","reflex","".join(f"M{f(136+5*i)} 118.6H{f(138.6+5*i)}L{f(137+5*i)} 123.4H{f(134.4+5*i)}Z" for i in range(11)),sym=True),
S("taillight_bar","red_l",ribbon(fr('tl_loop'),[2.8,3.2,3.6,3.8,3.8,4,4,3.8,3.6,3.4,3,2.6]),sym=True),
S("taillight_glow","red_h",ribbon([(86,114),(140,113.8),(188,115.4)],[.6,1.2,.8]),sym=True),
S("bumper_vent","mesh",cv([(140,153.4),(191,146.8),(189.5,157),(184,167),(172,169.6),(155,170.2),(145,168),(141,160)],True,[0,1]),sym=True,edge="#07090b"),
S("vent_shadow","jet",cv([(108,155.8),(140,152.6),(191,145.8),(191,148.6),(141,156)],True,[0,2,3]),sym=True),
S("valance","carbon",cv(va)+"L214 256H0Z",sym=True),S("valance_edge_light","edge",cv(va)+"L188 245L176.5 231L166 216L155.5 205.4L144 201.2L127 199.6L94 198.6L0 198Z",sym=True),
S("diffuser","jet",cv([(66,206),(84,207),(110,207.5),(144,211),(156,216),(166,232),(178,250),(150,254),(60,250),(62,236)],True,[0,5,6,7,8]),sym=True),
S("reflector","reflex",cv(fr('reflector'),True,[0,1,2,3,4]),sym=True),
S("diffuser_fins","graph","M98 212L102 213L108 240L112 252H106ZM131 214L135 215L142 242L147 253H140Z",sym=True),
S("exhaust_surround","carbon","M0 205H60Q67 206 65 214L56 234Q54 238 48 238H0Z",sym=True),
S("exhaust_tip","silver",cv([(5,213.6),(8,211.5),(50,210.4),(57,212),(57.5,217),(49,229),(44,231.4),(18,231.4),(9,229),(5,221)],True),sym=True),
S("exhaust_hole","jet",cv([(8,215),(10,213.6),(50,212.8),(54.6,214.2),(54.4,217.4),(47,227.6),(43,229),(19,229),(11,227),(8,221)],True),sym=True),
S("exhaust_depth","graph","M14 223.5H48L45.5 227.4H18Z",sym=True)],
"lines":[Ln("seam_boot",cv([(101,79),(112,82.5),(120,86),(125,92),(120,97),(110,101)]),sym=True,width=.8),
Ln("deck_lip",cv(ax=0,pts=[(0,95),(36,95.5),(71,97),(109,99.6),(154,104),(177,106.5)]),"crease",sym=True),
Ln("tail_corner",cv(co+[(0,183.6)],ax=0),"crease",sym=True,width=1.3),
Ln("plate_recess",cv(ax=0,pts=[(0,153.5),(56,153.6),(68,155),(76,161),(83,173),(90,179),(100,179),(122,175),(142,169)]),"ledge",sym=True,width=.9),
Ln("seam_lamp",cv([(200,123.6),(212,129),(228,137.5),(238,143)]),sym=True,width=.7)],
"light":[Lt(cv([(0,86),(80,87),(112,90),(98,96),(50,93.6),(0,92.8)],True,[0,2,5]),.42,2.5,sym=True),
Lt(cv([(136,86),(176,81),(204,86),(226,104),(200,100),(160,98)],True,[0,3]),.8,3.5,sym=True),
Lt(cv([(140,20),(162,36),(180,72),(170,66),(154,38)],True,[0,2]),.6,2.5,sym=True),
Lt(cv([(0,135.5),(100,135.5),(192,131),(192,140),(110,145),(0,145)],True,[0,2,3,5]),.6,2.5,sym=True),
Lt(cv([(0,146),(110,149),(192,143),(180,170),(120,176),(90,178),(0,178)],True,[0,2,6]),-.4,5,sym=True),
Lt(cv([(60,181),(110,178),(144,171),(176,173),(150,181),(100,184),(0,183),(0,180)],True,[2,3,6,7]),.75,1.8,sym=True),
Lt(cv([(0,186),(110,187.5),(160,184),(150,194),(0,193)],True,[0,2,4]),-.2,2.5,sym=True),
Lt(cv([(206,130),(232,142),(234,200),(226,240),(200,236),(182,200),(196,170)],True),-.2,8,sym=True),
Lt(cv([(0,2),(60,5),(100,13),(60,10),(0,7)],True,[0,2,4]),.6,2,sym=True)],
"behind":[S("tyre","tyre","M160 238H232V289Q232 297.5 224 297.5H168Q160 297.5 160 289Z",sym=True),S("tread","jet","M176 250H178V297.5H176ZM195 250H197V297.5H195ZM214 250H216V297.5H214Z",sym=True)],"front":mF}
# --- top ---
ht=[(0,0),(1.5,50),(8,95),(26,131),(48,156),(74,178),(99,198),(126,216),(165,231),(215,237.5),(260,237),(320,226),(380,218),(430,216),(540,214.5),(650,215.5),(730,221),(800,229),(860,236),(921,238.1),(970,231),(1017,215),(1054,200),(1066,178),(1080,156),(1099,113),(1112,75),(1121,45),(1125,0)]
hal=ht+[(x,-y) for x,y in ht[-2:0:-1]]
W1=[(392,0),(394,60),(400,120),(411,178),(465,166),(520,152),(564,138),(571,70),(573,0)]
mt=lambda h:h+[(x,-y) for x,y in h[::-1] if abs(y)>.01]
dt=[(427,197),(473,181),(505,173.5),(548,165),(598,157),(650,153),(706,152.5),(770,153.5),(831,153.5),(855,156),(835,165),(776,175),(728,180.5),(621,188),(534,193)]
top={"tone":[[0,118],[.1,150],[.5,162],[.9,150],[1,118]],
"shapes":[S("silhouette","paint",cv(hal,True,[22,len(hal)-22])),
S("windscreen_seal","jet",cv(mt([(388,0),(390,60),(396,121),(408,183),(465,170),(520,156),(568,142),(575,70),(577,0)]),True,[3,6,10,13])),
S("windscreen","glass",cv(mt(W1),True,[3,6,10,13])),S("windscreen_shine","glaze",cv(mt([(573,0),(571,70),(564,138),(539,146),(545,70),(547,0)]),True,[2,3,7,8])),
S("wipers","jet",ribbon([(397,4),(399,60),(406,120),(416,160)],[3.4,3.4,3,2]),sym=True),
S("louvres","carbon",cv([(828,104),(826,116),(848,133),(891,133.5),(938,119),(982,102),(1000,98.6),(1012,79),(976,83),(932,91),(889,100),(846,106)],True,[0,7]),sym=True),
S("louvre_slots","jet","".join(f"M{f(858+26*i)} {f(110-3.4*i)}L{f(872+26*i)} {f(108-3.4*i)}L{f(866+26*i)} {f(126-5.4*i)}Z" for i in range(5)),sym=True),
S("backlight_seal","jet",cv(mt([(854,0),(849,39),(833,83),(828,105),(846,108),(889,101.5),(932,92),(976,84.5),(1013,81),(1040,44),(1050,0)]),True,[3,8,12,17])),
S("backlight","glass",cv(mt([(858,0),(853,38),(837,82),(832,102),(846,104.5),(889,98),(932,88.5),(976,81),(1010,77.5),(1036,43),(1046,0)]),True,[3,8,12,17])),
S("backlight_shine","glaze",cv(mt([(858,0),(853,38),(837,82),(832,102),(860,102),(874,60),(880,0)]),True,[3,4,8,9])),
S("dlo","jet",cv(dt,True,[0,9]),sym=True),S("glass_front","glass",cv([(448,194),(476,184),(508,177),(549,169),(599,161),(650,157),(704,156),(731,156.3),(723,177),(621,184),(534,189.5)],True,[0,7,8]),sym=True),
S("glass_quarter","glass",cv([(741,156.6),(795,157),(834,157),(846,157.5),(830,162),(776,171),(733,176)],True,[0,3,6]),sym=True),
S("headlight","jet",cv(tp('headlight'),True,[0]),sym=True),S("headlight_inner","lens",cv(inset(tp('headlight'),2.6),True,[0]),sym=True),
S("headlight_drl","led_w",guide(tp('headlight_drl')),sym=True),
S("headlight_projector","dark",circ(7.5,117,181.6),sym=True),S("headlight_eye","led_w",circ(4.8,117,181.6),sym=True),
S("tail_bar","jet",cv([(1116,0),(1112,60),(1100,105),(1106,107),(1117,62),(1121,0)],True,[0,2,3,5]),sym=True),
S("taillight","red_l",cv([(1108,82),(1100,109),(1086,140),(1070,169),(1057,194),(1060,196),(1074,171),(1090,142),(1104,111),(1112,83)],True,[0,4,5,9]),sym=True),
S("blade_light","silver",cv([(322,221),(366,214),(366,217),(323,224)],True,[0,1,2,3]),sym=True)],
"lines":[Ln("seam_hood",cv(ax=1,pts=[(41,0),(42,40),(45,80),(50,111),(57,125),(74,141.5)])+cv([(124,173),(160,176),(212,178),(256,180),(319,182),(372,185),(408,186)]),sym=True),
Ln("rib_outer",cv([(62,78),(120,88),(196,92),(300,92),(392,88)]),"crease",sym=True,width=.9),Ln("rib_inner",cv([(97,24),(196,25),(300,22),(390,16)]),"crease",sym=True,width=.6),
Ln("seam_door_front",cv([(426,197),(407,206),(400,217)]),sym=True),Ln("seam_door_rear",cv([(734,181),(751,194.5),(750,207),(754,222)]),sym=True),
Ln("seam_lamp_rear",cv([(1055,199),(1017,212),(975,228)]),sym=True,width=.6),
Ln("seam_boot",cv([(1000,100),(1013,120),(1047,125),(1080,113),(1101,109)]),sym=True,width=.8),Ln("deck_lip",cv(ax=1,pts=[(1117,0),(1109,71),(1099,108),(1078,154),(1065,177)]),"crease",sym=True,width=.8)],
"light":[Lt(cv([(70,92),(130,98),(200,102),(300,104),(388,106),(396,134),(300,134),(200,132),(110,122)],True,[0,4,5]),-.28,6,sym=True),
Lt(cv([(60,40),(130,46),(250,48),(384,42),(388,80),(300,84),(180,82),(80,68)],True,[0,3,4]),.42,6,sym=True),
Lt(cv([(150,192),(210,192),(290,194),(396,198),(320,212),(240,216),(180,210)],True,[0,3]),.8,5,sym=True),
Lt(cv([(10,0),(14,60),(34,110),(46,110),(26,60),(20,0)],True,[0,5]),.5,4,sym=True),
Lt(cv([(590,122),(700,130),(812,122),(700,104)],True,[0,2]),.6,6,sym=True),
Lt(cv([(770,188),(840,190),(930,186),(1040,180),(990,200),(920,210),(840,210)],True,[0,3]),.8,5,sym=True),
Lt(cv([(860,146),(940,140),(1020,136),(1050,142),(980,164),(880,166)],True),-.22,7,sym=True),
Lt(cv([(1050,90),(1100,70),(1110,20),(1116,20),(1106,84),(1086,104)],True,[0,2,3]),.5,4,sym=True)],
"behind":[],"front":[S("mirror_foot","jet","M452 194L474 192L496 210L484 216Z",sym=True),
S("mirror","body",cv([(482,206),(500,203),(518,208),(526,222),(524,240),(513,256),(500,254),(488,238),(480,220)],True),sym=True),
S("mirror_light","bodylight",cv([(488,214),(486,226),(500,248),(492,228)],True,[0,2]),sym=True)]}
# --- wheel, traced on the wheel plane of the rear three-quarter ---
def wh(L):
    o=[]
    for q in z4(L):
        w=plane('B',q,tr);o.append(((w[0]-wb)*K,-w[2]*K))
    return o
# The back view shows the right flank, nose to the right. The side view has the nose to the left, so it reads mirrored.
U=wh([(607,966),(560,953),(520,952),(470,963),(432,980),(414,1000),(413,1014),(430,1040),(460,1065),(490,1082),(530,1100),(577,1118)])
hub=wh([(378,997)])[0];print('hub off',np.round(hub,1),'tips',[tuple(np.round([math.hypot(*q),math.degrees(math.atan2(q[1],q[0]))],1)) for q in U])
g=[math.hypot(*q) for q in U]
def fit(L):
    # end both tips exactly on the rim
    o=[(x-hub[0]*.8*(1-math.hypot(x,y)/70),y-hub[1]*.8*(1-math.hypot(x,y)/70)) for x,y in L]
    for i in(0,-1):
        r=math.hypot(*o[i]);o[i]=(o[i][0]*67.5/r,o[i][1]*67.5/r)
    return o
U=fit(U)
exec(old[old.index('def smooth('):old.index('def arm(')])
Us=smooth(U,4);n=len(Us);ws=[2.4+2.4*abs(2*i/(n-1)-1) for i in range(n)]
W_=[S("tyre","tyre",circ(85.5)),S("tyre_wall","tyrewall",circ(81)),S("tyre_bead","tyre",circ(74)),S("rim","silver",circ(71.25)),S("rim_in","graph",circ(68.6)),S("barrel","jet",circ(66)),
S("disc","disc",circ(46)),S("disc_ring","dark",circ(27)),S("disc_hole","jet",circ(1.3,0,-41)+circ(1.3,7,-34),repeat=12),S("caliper","graph","M30 -36Q48 -18 48 0T32 34L24 26Q34 14 34 0T22 -28Z"),
S("spoke_body","vent",ribbon(Us,[w+9 for w in ws]),repeat=5),S("spoke_edge","graph",ribbon(Us,[w+3.4 for w in ws]),repeat=5),S("spoke","silver",ribbon(Us,ws),repeat=5),
S("hub","vent",circ(12)),S("cap","jet",circ(7)),S("cap_ring","silver",circ(5.4)),S("cap_core","graph",circ(4.2))]
tail_=old[old.index('A="2026-12-23"'):]
W=W_
tail_=tail_.replace('"length":4721,"width":1905,"height":1280,"wheelbase":2740,"front_overhang":940,"rear_overhang":1041,"front_track":1590,"rear_track":1580','"length":4500,"width":1905,"height":1190,"wheelbase":2788,"front_overhang":896,"rear_overhang":816,"front_track":1580,"rear_track":1568')
tail_=tail_.replace('"size":{"value":"Aston Martin DBS V12 coupe","source":"Carried over from the design made earlier the same day, which credits Fran","asked":A}','"size":{"value":"Measured on the concept renders. The Aston Martin DBS reference is dropped","source":"Fran","asked":A}')
tail_=tail_.replace('"size":{','"views":{"value":"The four drawings are approved","source":"Fran","asked":A},"size":{')
tail_=tail_.replace('"dimensions":"Aston Martin DBS V12 coupe, 4721 x 1905 x 1280 mm without mirrors"','"dimensions":"Two-view camera solve of the concept renders gives the ratios. Absolute size assumes a 684 mm tyre"').replace('"assumptions":"Axle position, pillar, tyre diameter and volume sections are estimates"','"assumptions":"Wheelbase ratio is good to about 3 percent. Volume sections are estimates"')
tail_=re.sub(r'"box":\[104,130,124,64\]','"box":[134,108,80,52]',tail_);tail_=re.sub(r'"box":\[20,124,148,66\]','"box":[42,108,114,50]',tail_)
tail_=re.sub(r'"box":\[0,110,238,41\]','"box":[0,98,204,40]',tail_);tail_=re.sub(r'"box":\[1077,113,104,38\]','"box":[1050,102,68,34]',tail_)
i=tail_.index('"front_axle":');j=tail_.index('"notes":["The bonnet')
tail_=tail_[:i]+'''"front_axle":[[770,0],[785,90],[790,360],[800,560],[845,680],[850,760],[820,840],[740,920],[620,950],[400,952]],
"b_pillar":[[1185,0],[1180,240],[1160,432],[1124,552],[1070,625],[945,700],[840,735],[790,790],[690,860],[600,850],[480,845],[350,858],[250,862],[130,850]],
"rear_axle":[[990,0],[975,340],[930,480],[900,600],[872,700],[874,760],[840,840],[760,920],[640,950],[400,952]],
'''+tail_[j:]
tail_=tail_.replace('"The tail is hollow between the lamp band and the bumper."','"The tail face is inset: a rim runs from the lamps down to the bumper about 150 mm inside the flanks.","Two edges leave the vent, one above and one below, and hold the hollow of the door between them."')
tail_=tail_.replace('"clip":["taillight"]','"clip":["taillight_panel"]')
exec(tail_)
