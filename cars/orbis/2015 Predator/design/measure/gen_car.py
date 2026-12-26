"""Write design/car.json of the Orbis Predator from the measured curves.   python3 measure/gen_car.py"""
import json, math
from pathlib import Path
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
from curves import C
H, U = 1160, 4
ROOT = Path(__file__).resolve().parent.parent
# ---- side windows, changed on purpose ------------------------------------------------------------
# Fran, 2026-12-24: seen from above the windows opened like a balloon. Their base runs nearly parallel to the axis of the car,
# 688 to 708 mm from the centre (measured 631 to 742), and only the upper edge closes towards the roof.
def straight(s):
    P = [(1447, 688), (1700, 698), (2000, 706), (2300, 707), (2728, 690)]
    for (a, u), (b, w) in zip(P, P[1:]):
        if s <= b:
            return u+(w-u)*(s-a)/(b-a)
    return P[-1][1]


C['win_sill'] = [(s, straight(s), z) for s, x, z in C['win_sill']]
C['win_top'] = [(s, x+57*max(0, 1-(s-1447)/383)**1.5, z) for s, x, z in C['win_top']]
C['b_seam'] = C['b_seam'][:-1]+[(2460, straight(2460), 853)]
C['door_back'] = [(2460, straight(2460), 853)]+C['door_back'][1:]

# ---- proportions changed on purpose --------------------------------------------------------------
# Fran, 2026-12-24: the renders lean the violet haunch far forward at the top, which stretches the car behind the door.
# The haunch front edge stands up, and the car loses SHORT mm between the door and the rear axle. Nose and tail keep their shape.
import os
SHORT = float(os.environ.get('SHORT', 300))
DOOR = .2*SHORT                                        # part of it taken from the door itself
EDGE = [(q[2], q[0]) for q in C['haunch_front'] if q[2] < 1120]       # height, station as measured
EDGE_X = [(q[1], q[2]) for q in C['haunch_front']]
FOOT, HEAD = 3339-SHORT-215, 2590-.2*SHORT             # new stations of its foot and its head


def interp(x, P):
    P = sorted(P)
    if x <= P[0][0]:
        return P[0][1]
    for (a, u), (b, w) in zip(P, P[1:]):
        if x <= b:
            return u+(w-u)*(x-a)/((b-a) or 1)
    return P[-1][1]


def fit(s, z):
    """Measured station to final station at one height."""
    h = min(max((z-308)/(1112-308), 0), 1)
    new = FOOT+(HEAD-FOOT)*(.55*h+.45*h*h)             # nearly straight, a little more lean at the top
    return interp(s, [(-999, -999), (1500, 1500), (2400, 2400-DOOR), (interp(z, EDGE), new), (3339, 3339-SHORT), (9999, 9999-SHORT)])


def plan(q):
    z = q[2] or (1000 if q[1] < 500 else interp(q[1], EDGE_X))
    return fit(q[0], z)/U, q[1]/U


AX = {'side': lambda q: (fit(q[0], q[2])/U, (H-q[2])/U), 'front': lambda q: (q[1]/U, (H-q[2])/U), 'rear': lambda q: (q[1]/U, (H-q[2])/U), 'top': plan}


def path(P, closed=False, corners=(), sharp=False):
    P, n = [tuple(map(float, p)) for p in P], len(P)
    if sharp:
        return 'M'+'L'.join('%.1f %.1f' % p for p in P)+('Z' if closed else '')
    c = {i % n for i in corners}
    at = lambda i: P[i % n] if closed else P[min(max(i, 0), n-1)]

    def lean(i):
        if i % n in c:
            return 0, 0
        a, b, p = at(i-1), at(i+1), at(i)
        k = min(1, 2.2*min(math.dist(a, p), math.dist(b, p))/max(math.dist(a, b), 1e-9))/6
        return (b[0]-a[0])*k, (b[1]-a[1])*k
    d = 'M%.1f %.1f' % P[0]
    for i in range(n if closed else n-1):
        a, b, u, v = at(i), at(i+1), lean(i), lean(i+1)
        d += 'C%.1f %.1f %.1f %.1f %.1f %.1f' % (a[0]+u[0], a[1]+u[1], b[0]-v[0], b[1]-v[1], *b)
    return d+('Z' if closed else '')


def join(v, *parts):
    """One closed outline from curves (names, '-name' reversed, 'name:a:b' a slice) and loose points. Joints are corners."""
    out, corners = [], []
    for p in parts:
        if isinstance(p, str):
            back = p.startswith('-')
            n, *cut = p.lstrip('-').split(':')
            q = C[n]
            if cut:
                q = q[int(cut[0] or 0):int(cut[1]) if cut[1] else None]
            q = [AX[v](a) for a in (q[::-1] if back else q)]
        else:
            q = [AX[v](a) for a in ([p] if isinstance(p, tuple) else p)]
        if out and math.dist(out[-1], q[0]) < .6:
            q = q[1:]
            corners.append(len(out)-1)
        else:
            corners += [len(out)-1] if out else []
            corners.append(len(out))
        out += q
    if math.dist(out[-1], out[0]) < .6:
        out.pop()
    return path(out, True, corners+[0, len(out)-1])


V = {v: {'shapes': [], 'lines': [], 'light': [], 'cut': [], 'front': [], 'behind': []} for v in AX}
SY = {'side': {}, 'front': {'sym': True}, 'rear': {'sym': True}, 'top': {'sym': True}}


def shape(v, id, mat, *parts, under=False, d=None, **k):
    V[v]['shapes'].append({'id': id, 'mat': mat, 'd': d or join(v, *parts), **SY[v], **({'under': True} if under else {}), **k})


def line(v, id, P, corners=(), **k):
    V[v]['lines'].append({'id': id, 'd': path([AX[v](q) for q in (C[P] if isinstance(P, str) else P)], False, corners), **SY[v], **k})


def light(v, val, blur, P, wide):
    """A soft stroke, tapered at both ends."""
    q = [AX[v](a) for a in (C[P] if isinstance(P, str) else P)]
    n, up, low = len(q), [], []
    for i, p in enumerate(q):
        a, b = q[max(i-1, 0)], q[min(i+1, n-1)]
        l = math.dist(a, b) or 1
        w = wide/U/2*math.sin(math.pi*(i+.35)/(n-.3))**.6
        up.append((p[0]-(b[1]-a[1])/l*w, p[1]+(b[0]-a[0])/l*w))
        low.append((p[0]+(b[1]-a[1])/l*w, p[1]-(b[0]-a[0])/l*w))
    V[v]['light'].append({'v': val, 'blur': blur, 'd': path(up+low[::-1], True), **SY[v]})


def circle(cx, cy, r):
    k = .5523*r
    return f'M{cx-r:.2f} {cy:.2f}C{cx-r:.2f} {cy-k:.2f} {cx-k:.2f} {cy-r:.2f} {cx:.2f} {cy-r:.2f}C{cx+k:.2f} {cy-r:.2f} {cx+r:.2f} {cy-k:.2f} {cx+r:.2f} {cy:.2f}C{cx+r:.2f} {cy+k:.2f} {cx+k:.2f} {cy+r:.2f} {cx:.2f} {cy+r:.2f}C{cx-k:.2f} {cy+r:.2f} {cx-r:.2f} {cy+k:.2f} {cx-r:.2f} {cy:.2f}Z'


sz = lambda *P: [(s, 0, z) for s, z in P]           # side points
xz = lambda *P: [(0, x, z) for x, z in P]           # front and rear points
sx = lambda *P: [(s, x, 0) for s, x in P]           # top points
off = lambda n, ds=0, dx=0, dz=0: [(s+ds, x+dx, z+dz) for s, x, z in (C[n] if isinstance(n, str) else n)]
FA, RA, WZ = 945, 3725-SHORT, 355                          # axles and hub height
ROOF_EDGE = [(2527, 478, 1112), (2610, 476, 1113), (2700, 473, 1112), (2790, 470, 1106)]
HF = C['haunch_front'][:-2]
C['haunch_front'] = HF
SCREEN_MID = [(819, 0, 776), (1100, 0, 893), (1400, 0, 1004), (1706, 0, 1100)]

# ============================ SIDE ============================
v = 'side'
sil = sz((575, 120), (300, 119), (60, 119), (10, 124), (0, 136), (6, 150), (40, 168), (62, 230), (60, 349), (30, 368), (8, 395), (4, 423), (22, 452), (70, 480), (128, 500), (185, 516),
         (255, 556), (324, 599), (393, 640), (460, 677), (510, 705), (545, 727), (610, 768), (680, 794), (780, 813), (880, 822), (950, 830), (1100, 893), (1400, 1004), (1706, 1100), (1850, 1129), (2000, 1147), (2150, 1157),
         (2300, 1160), (2450, 1159), (2600, 1152), (2700, 1141), (2800, 1115), (2910, 1074), (3030, 1031), (3160, 991), (3310, 960), (3490, 943), (3650, 941), (3800, 936), (3930, 926), (4030, 908), (4130, 886), (4230, 865), (4300, 855),
         (4370, 854), (4450, 865), (4530, 878), (4590, 885), (4594, 872), (4580, 861), (4540, 846), (4505, 836), (4458, 822), (4450, 787), (4480, 740), (4512, 690), (4532, 640), (4560, 604), (4598, 575), (4600, 440), (4598, 408), (4580, 300),
         (4550, 200), (4515, 150), (4150, 130), (3355, 118), (2300, 118), (1300, 118))
V[v]['shapes'].append({'id': 'silhouette', 'mat': 'paint', 'd': path([AX[v](q) for q in sil], True, [0, 4, 7, 8, 53, 54, 58, 59, 64, 68])})
shape(v, 'carbon_nose', 'weave', [(-60, 0, 800), (505, 0, 800)], 'lamp_edge:3:', 'lobe_top', (-60, 0, 168), under=True)
shape(v, 'mouth', 'jet', (-60, 0, 349), 'mouth_top', 'lobe_top', (-60, 0, 168))
shape(v, 'grille_lower', 'mesh', (60, 0, 336), (104, 0, 338), (100, 0, 190), (30, 0, 186))
shape(v, 'fin', 'weave', 'fin_lead', '-fin_back')
shape(v, 'splitter', 'carbon', sz((-4, 118), (-4, 146), (40, 150), (572, 148), (572, 118)))
shape(v, 'splitter_edge', 'edge', sz((0, 146), (40, 151), (572, 149), (572, 145), (40, 146), (0, 141)))
shape(v, 'carbon_cabin', 'weave', [(935, 0, 1300), (2527, 0, 1300)], '-haunch_front', '-strip_in', sz((1220, 766), (1130, 800), (1020, 819), (935, 824)), under=True)
shape(v, 'carbon_roof_lip', 'jet', sz((2527, 1200), (2700, 1200), (2800, 1114), (2850, 1092), (2790, 1104), (2700, 1112), (2527, 1112)))
shape(v, 'carbon_tail', 'weave', (4325, 0, 787), 'tail_edge', 'cut_line', sz((4120, 322), (4120, 60), (4720, 60), (4720, 787)), under=True)
shape(v, 'arch_gap', 'jet', 'strip_out', sz((1604, 100), (1200, 100), (1050, 600)))
shape(v, 'winglet', 'weave', sz((1300, 146), (1318, 288), (1420, 296), (1494, 293), (1602, 158), (1604, 146)), d=path([AX[v](q) for q in sz((1300, 146), (1318, 288), (1494, 293), (1606, 146))], True, sharp=True))
shape(v, 'winglet_edge', 'edge', d=path([AX[v](q) for q in sz((1318, 289), (1494, 294), (1500, 286), (1318, 282))], True, sharp=True))
shape(v, 'windscreen_seal', 'jet', SCREEN_MID, 'screen_top', '-screen_side', sz((1200, 786), (1130, 800), (1020, 819), (930, 824)))
shape(v, 'windscreen', 'glass', sz((965, 829), (1100, 884), (1400, 994), (1706, 1090), (1852, 1070), (1905, 1052), (1820, 1026), (1740, 994), (1655, 958), (1560, 914), (1455, 850), (1368, 797), (1215, 794), (1130, 808), (1030, 826)))
shape(v, 'windscreen_shine', 'glaze', sz((1400, 994), (1706, 1090), (1780, 1080), (1560, 994), (1380, 905), (1290, 850), (1200, 850)))
shape(v, 'dlo', 'jet', 'win_top', 'win_back', '-win_sill')
shape(v, 'glass_front', 'glass', sz((1480, 789), (1545, 848), (1632, 904), (1758, 969), (1908, 1017), (1997, 1036), (2095, 1050), (2200, 1059), (2351, 1060), (2387, 977), (2428, 892), (2442, 862), (2241, 856), (2027, 839), (1814, 820), (1618, 803)))
shape(v, 'glass_front_shine', 'glaze', sz((1632, 904), (1758, 969), (1908, 1017), (1997, 1036), (2095, 1050), (2200, 1059), (2351, 1060), (2378, 997), (2200, 978), (2000, 940), (1820, 896), (1690, 872)))
shape(v, 'glass_quarter', 'glass', sz((2373, 1060), (2460, 1054), (2546, 1043), (2590, 1004), (2634, 957), (2676, 913), (2706, 886), (2640, 881), (2464, 865), (2450, 892), (2409, 977)))
shape(v, 'glass_quarter_shine', 'glaze', sz((2373, 1060), (2460, 1054), (2546, 1043), (2590, 1004), (2610, 984), (2500, 985), (2407, 981)))
shape(v, 'intake', 'jet', 'haunch_front:0:9', 'intake_in')
shape(v, 'intake_mesh', 'mesh', sz((3112, 322), (3074, 408), (3036, 494), (2992, 580), (2948, 660), (2935, 600), (2925, 520), (2930, 430), (2945, 330)))
shape(v, 'strip_vent', 'jet', 'strip_in:0:9', sz((1836, 340), (1770, 420), (1670, 505), (1570, 590), (1480, 665), (1390, 722), (1320, 748)))
shape(v, 'sill', 'weave', sz((1296, 118), (1296, 134), (1330, 142), (3352, 134), (3352, 118)))
shape(v, 'sill_edge_light', 'edge', sz((1300, 137), (1330, 144), (3352, 136), (3352, 131), (1330, 138), (1300, 132)))
shape(v, 'headlight', 'jet', 'lamp')
shape(v, 'headlight_inner', 'lens', sz((196, 503), (255, 540), (324, 582), (393, 621), (460, 658), (520, 688), (575, 702), (608, 694), (622, 668), (606, 628), (560, 602), (470, 573), (365, 538), (285, 518)))
shape(v, 'headlight_well', 'dark', sz((300, 536), (350, 566), (430, 606), (520, 648), (590, 672), (606, 640), (560, 612), (465, 582), (370, 548)))
shape(v, 'headlight_drl', 'led_w', [(s, x, z+7) for s, x, z in C['drl']], [(s, x, z-7) for s, x, z in C['drl'][::-1]])
for n, (s, z, r) in {'headlight_projector': (400, 552, 20), 'headlight_projector_b': (560, 650, 24)}.items():
    shape(v, n, 'silver', d=circle(s/U, (H-z)/U, r/U))
    shape(v, n+'_eye', 'led_w', d=circle(s/U, (H-z)/U, r/U*.45))
shape(v, 'blade_gap', 'jet', 'blade_low', 'tail_bar')
shape(v, 'taillight_panel', 'jet', 'tail_bar', 'tail_lip')
shape(v, 'taillight', 'red_l', sz((4325, 784), (4400, 786), (4440, 784), (4420, 772), (4380, 764), (4372, 745), (4388, 722), (4362, 738), (4345, 760)))
shape(v, 'taillight_glow', 'red_h', sz((4330, 780), (4400, 782), (4400, 776), (4345, 773)))
shape(v, 'vent', 'mesh', sz((4392, 640), (4366, 646), (4358, 585), (4358, 540), (4370, 470), (4378, 430), (4376, 396), (4352, 310), (4336, 262), (4392, 250), (4440, 330), (4462, 500), (4450, 600)))
shape(v, 'valance', 'jet', sz((4600, 412), (4543, 408), (4508, 339), (4479, 257), (4435, 185), (4394, 157), (4321, 150), (4321, 100), (4700, 100), (4700, 412)))
shape(v, 'valance_edge_light', 'edge', sz((4543, 412), (4508, 341), (4479, 259), (4435, 187), (4394, 159), (4394, 153), (4440, 178), (4486, 254), (4515, 338), (4550, 408)))
line(v, 'seam_door_front', 'door_front', draw=False)
line(v, 'seam_door_rear', C['b_seam'][:-1]+C['door_back'], width=.9)
line(v, 'seam_sill', 'sill_seam', width=.6)
line(v, 'seam_wing', 'wing_seam', width=.8)
line(v, 'seam_haunch', 'haunch_seam', width=.7)
line(v, 'seam_quarter', [(3134, 0, 308), (3230, 0, 307), (3345, 0, 312)], width=.6)
line(v, 'belt', 'win_sill', draw=False)
line(v, 'character', 'side_crease', kind='crease', width=1.1)
line(v, 'shoulder', 'shoulder', kind='crease', width=.8)
line(v, 'low_crease', 'low_crease', kind='crease', width=1.1)
line(v, 'crease_nose', C['nose_lip']+[(430, 0, 470)], kind='ledge', width=.9)
line(v, 'arch_lip_front', d := [(560, 0, 250), (566, 0, 440), (640, 0, 585), (760, 0, 702), (945, 0, 752), (1090, 0, 722), (1190, 0, 668)], kind='crease', width=.7)
line(v, 'arch_lip_rear', [(3318, 0, 180), (3312, 0, 380), (3362, 0, 580), (3500, 0, 715), (3725, 0, 768), (3950, 0, 715), (4088, 0, 580), (4138, 0, 400)], kind='crease', width=.7)
line(v, 'strip_crease', [(1850, 0, 292), (2300, 0, 293), (2800, 0, 296), (3134, 0, 300), (3300, 0, 300)], kind='crease', width=.6)
light(v, .8, 5, sz((620, 745), (700, 780), (820, 802), (950, 806), (1080, 795), (1190, 760)), 34)
light(v, .5, 4, sz((1300, 690), (1400, 600), (1520, 500), (1640, 400), (1740, 300)), 26)
light(v, .75, 3, sz((1850, 288), (2200, 286), (2600, 288), (3000, 292)), 22)
light(v, -.35, 5, sz((1660, 200), (2000, 185), (2600, 180), (3200, 170)), 70)
light(v, .85, 5, sz((2900, 1010), (3060, 960), (3250, 900), (3500, 880), (3750, 880), (3950, 855), (4120, 810)), 60)
light(v, .5, 6, sz((2840, 890), (2940, 800), (3020, 700), (3080, 590)), 50)
light(v, -.3, 7, sz((3180, 700), (3260, 560), (3290, 420)), 70)
light(v, .4, 5, sz((4190, 690), (4260, 640), (4300, 560), (4310, 470)), 60)
light(v, .42, 4, sz((1560, 735), (1800, 762), (2060, 785), (2300, 805), (2470, 815)), 46)
light(v, .5, 2, sz((1900, 690), (2100, 708), (2320, 726), (2560, 738), (2780, 740)), 12)
light(v, -.35, 6, sz((1620, 600), (1900, 590), (2200, 600), (2600, 620)), 150)
light(v, .5, 2.4, sz((1880, 366), (2100, 378), (2350, 388), (2650, 398)), 14)
light(v, .16, 5, sz((1900, 325), (2200, 330), (2480, 332)), 34)
light(v, .5, 3, sz((1960, 1090), (2120, 1112), (2300, 1118), (2480, 1108)), 22)
light(v, .35, 4, sz((90, 455), (200, 470), (330, 500), (450, 520)), 24)
light(v, .16, 5, sz((3990, 240), (4180, 250), (4300, 290)), 60)
V[v]['cut'] = [{'id': 'arch_front', 'd': f'M{(FA-376)/U} 320V{(H-WZ)/U}C{(FA-376)/U} {(H-WZ-208)/U} {(FA-208)/U} {(H-WZ-376)/U} {FA/U} {(H-WZ-376)/U}C{(FA+208)/U} {(H-WZ-376)/U} {(FA+376)/U} {(H-WZ-208)/U} {(FA+376)/U} {(H-WZ)/U}V320Z'},
               {'id': 'arch_rear', 'd': f'M{(RA-388)/U} 320V{(H-WZ)/U}C{(RA-388)/U} {(H-WZ-214)/U} {(RA-214)/U} {(H-WZ-388)/U} {RA/U} {(H-WZ-388)/U}C{(RA+214)/U} {(H-WZ-388)/U} {(RA+388)/U} {(H-WZ-214)/U} {(RA+388)/U} {(H-WZ)/U}V320Z'}]

# ============================ FRONT ============================
v = 'front'
HAUNCH = xz((475, 1112), (536, 1070), (600, 1012), (668, 970), (735, 951), (800, 940), (862, 912), (915, 865), (955, 800), (982, 720), (997, 630), (1000, 540), (992, 440), (984, 330), (972, 230), (960, 150))
GREEN = xz((0, 1160), (150, 1156), (280, 1147), (390, 1131), (475, 1112))
def outline(P, corners=()):
    P = [AX['front'](q) for q in P]
    return path(P+[(-x, y) for x, y in P[::-1] if x > .1], True, [c for i in corners for c in (i, 2*len(P)-2-i)])
P = GREEN+HAUNCH[1:]+xz((945, 119), (600, 118), (0, 118))
V[v]['shapes'].append({'id': 'silhouette', 'mat': 'paint', 'd': outline(P, [len(P)-4, len(P)-3])})
shape(v, 'intake', 'jet', xz((478, 1112), (536, 1070), (587, 1017), (631, 959), (684, 902), (741, 868), (805, 846), (869, 813), (907, 747), (907, 700), (600, 700), (500, 1000)), under=True)
shape(v, 'carbon_cabin', 'weave', xz((-4, 1200), (430, 1200), (478, 1112), (540, 1074), (584, 1050), (598, 1008), (626, 947), (664, 850), (690, 836), (744, 838), (800, 800), (842, 742), (850, 700), (-4, 700)), under=True)
shape(v, 'dlo_sliver', 'jet', xz((560, 1072), (588, 1014), (612, 970), (640, 925), (672, 885), (700, 850), (708, 836), (706, 824), (674, 818), (662, 850), (638, 913), (624, 947), (610, 980), (598, 1006), (584, 1040)))
shape(v, 'dlo_glass', 'glass', xz((612, 958), (634, 922), (664, 882), (692, 848), (697, 832), (682, 829), (670, 852), (646, 912), (630, 940)))
shape(v, 'windscreen_seal', 'jet', (0, -4, 1103), 'screen_top', '-screen_side', '-screen_base', (0, -4, 768))
shape(v, 'windscreen', 'glass', xz((-4, 1090), (96, 1089), (192, 1086), (288, 1080), (376, 1068), (448, 1046), (495, 992), (532, 928), (562, 855), (572, 806), (540, 800), (440, 798), (320, 795), (-4, 795)))
shape(v, 'windscreen_shine', 'glaze', xz((-4, 1090), (96, 1089), (192, 1086), (288, 1080), (376, 1068), (400, 1062), (330, 1044), (200, 1050), (-4, 1052)))
shape(v, 'wing_paint', 'paint', 'wing_in', '-wing_in:7:', xz((560, 792), (640, 812), (740, 822), (830, 812), (890, 780), (935, 732), (975, 644), (1040, 560), (1040, 100), (480, 100), (560, 154)), '-lobe_top', '-lamp_edge', under=True)
shape(v, 'carbon_nose', 'weave', xz((-4, 776), (336, 777), (448, 780), (520, 771)), '-wing_in', 'lamp_edge', 'lobe_top', xz((560, 154), (500, 100), (-4, 100)), under=True)
shape(v, 'mouth', 'jet', (0, -4, 349), 'mouth_top', 'lobe_top', xz((560, 154), (500, 140), (-4, 140)))
shape(v, 'grille_lower', 'mesh', xz((-4, 338), (300, 339), (331, 336), (318, 290), (296, 186), (-4, 186)))
shape(v, 'fin', 'weave', 'fin_lead', '-fin_back')
shape(v, 'fin_light', 'edge', xz((355, 352), (331, 270), (306, 178), (312, 178), (338, 270), (362, 352)))
shape(v, 'fin_back_light', 'graph', xz((470, 350), (510, 310), (543, 268), (549, 268), (516, 312), (477, 350)))
shape(v, 'splitter', 'carbon', xz((-4, 118), (-4, 150), (330, 150), (570, 151), (800, 150), (948, 148), (944, 118)))
shape(v, 'splitter_edge', 'edge', xz((-4, 151), (330, 151), (570, 152), (800, 151), (946, 149), (946, 145), (800, 146), (570, 147), (330, 146), (-4, 146)))
shape(v, 'headlight', 'jet', 'lamp')
shape(v, 'headlight_inner', 'lens', xz((548, 500), (560, 548), (580, 590), (600, 632), (620, 676), (650, 694), (712, 702), (752, 698), (790, 680), (816, 650), (816, 624), (790, 598), (735, 572), (690, 540), (640, 512), (590, 498)))
shape(v, 'headlight_well', 'dark', xz((612, 536), (640, 560), (680, 590), (730, 622), (780, 652), (806, 640), (792, 606), (735, 580), (690, 548), (650, 526)))
shape(v, 'headlight_drl', 'led_w', [(s, x-2, z+8) for s, x, z in C['drl']], [(s, x+2, z-7) for s, x, z in C['drl'][::-1]])
for n, (x, z, r) in {'headlight_projector': (697, 556, 20), 'headlight_projector_b': (756, 660, 24)}.items():
    for q, m, k in (('', 'silver', 1), ('_core', 'dark', .78), ('_eye', 'led_w', .42)):
        shape(v, n+q, m, d=circle(x/U, (H-z)/U, r/U*k))
line(v, 'seam_hood', 'hood_front', width=.8)
line(v, 'rib', 'rib', kind='crease', width=1.1)
line(v, 'crease_nose', 'nose_lip', kind='ledge', width=1)
line(v, 'mouth_lip', [(s, x, z+12) for s, x, z in C['mouth_top'][:7]], kind='crease', width=.7)
line(v, 'wing_edge', [(s, x, z) for s, x, z in C['wing_in']], kind='crease', width=.7)
light(v, .8, 4.5, xz((700, 795), (770, 800), (840, 780), (890, 735)), 34)
light(v, .5, 5, xz((900, 640), (925, 540), (930, 430), (922, 320)), 34)
light(v, .6, 4, xz((700, 180), (780, 195), (860, 205), (920, 200)), 16)
light(v, .55, 5, xz((690, 940), (780, 915), (850, 880), (910, 820)), 30)
light(v, .45, 4, xz((40, 520), (150, 520), (300, 545), (420, 590)), 30)
light(v, .35, 4, xz((150, 590), (180, 650), (225, 715)), 16)
light(v, -.4, 5, xz((60, 600), (80, 680), (100, 750)), 70)
light(v, .35, 3.4, xz((80, 440), (300, 440), (520, 436), (720, 440)), 16)
light(v, .16, 5, xz((720, 330), (780, 330), (830, 350)), 60)
light(v, .5, 2, xz((60, 1140), (220, 1134), (360, 1118)), 14)

# ============================ REAR ============================
v = 'rear'
REAR = [q for q in HAUNCH if q[2] > 340]+xz((985, 330), (975, 240), (965, 146))
P = GREEN+REAR[1:]+xz((800, 146), (0, 146))
V[v]['shapes'].append({'id': 'silhouette', 'mat': 'paint', 'd': outline(P, [len(P)-3, len(P)-2])})
shape(v, 'carbon_roof', 'weave', xz((-4, 1200), (520, 1200), (478, 1112), (470, 1104), (-4, 1090)), under=True)
shape(v, 'roof_lip', 'jet', xz((-4, 1124), (262, 1122), (278, 1134), (400, 1126), (474, 1106), (482, 1080), (440, 1068), (-4, 1080)))
shape(v, 'backlight_seal', 'jet', 'bay', xz((-4, 851), (-4, 1095)))
shape(v, 'backlight', 'glass', xz((-4, 1082), (270, 1078), (380, 1070), (432, 1050), (440, 1020), (420, 975), (330, 940), (-4, 940)))
V[v]['shapes'].append({'id': 'backlight_shine', 'mat': 'glaze', 'd': path([AX[v](q) for q in xz((-150, 1080), (60, 1080), (-40, 941), (-250, 941))], True, sharp=True)})
shape(v, 'bay_wall', 'weave', xz((478, 1040), (500, 1010), (506, 973), (494, 946), (466, 930), (430, 914), (391, 900), (347, 888), (302, 876), (252, 866), (200, 859), (230, 895), (330, 935), (425, 975), (452, 1015)))
shape(v, 'engine_cover', 'weave', xz((-4, 932), (320, 930), (222, 893), (196, 860), (-4, 853)))
shape(v, 'engine_vents', 'jet', xz((70, 912), (190, 910), (170, 896), (70, 897)))
shape(v, 'engine_vents_low', 'jet', xz((-4, 882), (170, 880), (160, 866), (-4, 866)))
shape(v, 'carbon_tail', 'weave', (0, -4, 785), 'tail_bar', 'tail_edge', 'cut_line', xz((1040, 300), (1040, 100), (-4, 100)), under=True)
shape(v, 'blade_gap', 'jet', (0, -4, 862), 'blade_low', '-tail_bar', (0, -4, 785))
shape(v, 'blade_foot', 'weave', xz((520, 846), (600, 838), (585, 784), (550, 784)))
shape(v, 'taillight_panel', 'jet', (0, -4, 785), 'tail_bar', '-tail_lip', (0, -4, 632))
shape(v, 'tail_glass', 'gloss', xz((-4, 772), (430, 770), (330, 690), (250, 652), (-4, 644)))
shape(v, 'tail_mesh', 'mesh', 'mesh_up')
shape(v, 'tail_slot', 'weave', xz((-4, 788), (240, 788), (240, 773), (-4, 773)))
shape(v, 'tail_slot_light', 'edge', xz((-4, 789), (240, 789), (240, 785), (-4, 785)))
shape(v, 'taillight', 'red_l', 'red')
shape(v, 'taillight_glow', 'red_h', xz((235, 785), (430, 785), (600, 784), (740, 782), (836, 778), (820, 773), (740, 776), (600, 779), (430, 781), (235, 781)))
shape(v, 'taillight_well', 'redcell', xz((772, 762), (832, 758), (828, 745), (786, 734), (768, 744)))
shape(v, 'mouth_rear', 'jet', (0, -4, 566), 'mouth_rear', xz((478, 418), (-4, 418)))
shape(v, 'mesh_rear', 'mesh', 'mesh_rear')
shape(v, 'plate', 'plate', xz((-4, 547), (236, 546), (236, 432), (-4, 432)), d=path([AX[v](q) for q in xz((-4, 547), (236, 546), (236, 432), (-4, 432))], True, sharp=True))
shape(v, 'vent', 'mesh', 'vent')
shape(v, 'valance', 'jet', (0, -4, 408), 'diffuser', xz((900, 100), (-4, 100)))
shape(v, 'valance_edge_light', 'edge', 'diffuser', [(s, x-(4 if z < 390 else 0), z-5) for s, x, z in C['diffuser'][::-1]])
shape(v, 'exhaust_box', 'weave', xz((-4, 388), (196, 388), (180, 290), (150, 215), (130, 170), (-4, 170)))
shape(v, 'exhaust', 'edge', xz((-4, 340), (166, 340), (174, 332), (168, 316), (126, 260), (112, 252), (-4, 252)))
shape(v, 'exhaust_hole', 'jet', xz((-4, 334), (160, 334), (166, 330), (160, 316), (120, 264), (108, 258), (-4, 258)))
shape(v, 'reverse_light', 'light', xz((-4, 407), (96, 407), (88, 396), (-4, 396)))
for n in ('fin_a', 'fin_b'):
    shape(v, 'diffuser_'+n, 'graph', C[n], [(s, x+16, z) for s, x, z in C[n][::-1]])
    shape(v, 'diffuser_'+n+'_light', 'edge', C[n], [(s, x+5, z) for s, x, z in C[n][::-1]])
line(v, 'seam_hatch', xz((0, 932), (320, 930), (222, 893), (196, 860), (0, 853)), draw=False)
line(v, 'bay_edge', 'bay', kind='crease', width=.8)
line(v, 'blade_edge', 'blade_low', kind='crease', width=.7)
line(v, 'blade_top', 'blade', kind='crease', width=.6)
line(v, 'seam_haunch', 'haunch_seam', width=.7)
line(v, 'tail_corner', C['tail_edge'][2:], kind='crease', width=1)
line(v, 'body_cut', 'cut_line', width=.6)
line(v, 'tail_lip', 'tail_lip', kind='crease', width=1.1)
line(v, 'mouth_edge', off('mouth_rear', dz=7), kind='crease', width=.8)
light(v, .8, 4, xz((560, 1010), (640, 960), (740, 930), (850, 890), (920, 820)), 36)
light(v, .45, 5, xz((900, 740), (945, 660), (960, 560), (955, 450)), 40)
light(v, .55, 3, xz((40, 876), (250, 872), (450, 862), (620, 846)), 10)
light(v, .3, 4, xz((40, 600), (250, 602), (450, 610), (620, 640), (740, 680)), 26)
light(v, .22, 5, xz((560, 520), (620, 420), (680, 300)), 60)
light(v, .16, 5, xz((820, 260), (880, 280), (930, 300)), 60)
light(v, .5, 2, xz((60, 1148), (220, 1142), (360, 1128)), 12)

# ============================ TOP ============================
v = 'top'
P = sx((0, 0), (4, 180), (12, 340), (30, 480), (62, 600), (110, 700), (190, 800), (300, 875), (430, 925), (576, 955), (760, 978), (945, 985), (1120, 982), (1300, 968), (1480, 955), (1700, 946), (2100, 945), (2600, 945), (3000, 948), (3134, 952),
       (3340, 972), (3530, 992), (3725, 1000), (3920, 993), (4080, 970), (4200, 940), (4290, 902), (4345, 862), (4430, 802), (4490, 705), (4530, 590), (4562, 460), (4582, 300), (4597, 130), (4600, 0))
q = [AX[v](a) for a in P]
V[v]['shapes'].append({'id': 'silhouette', 'mat': 'paint', 'd': path(q+[(a, -b) for a, b in q[::-1][1:-1]], True, [27, 2*len(q)-2-27])})
SPLIT = ('splitter', 'carbon', (-20, -4, 0), sx((-20, 1000), (565, 1000), (565, 942), (430, 902), (310, 842), (200, 756), (120, 640), (62, 480), (34, 300), (18, 150), (14, -4)))
shape(v, 'carbon_nose', 'weave', (-20, -4, 0), sx((-20, 560), (60, 640), (150, 745), (250, 815), (350, 858), (470, 874), (560, 866)), '-lamp_edge:0:18', 'wing_in', sx((967, 448), (901, 336), (855, 224), (819, -4)), under=True)
shape(v, *SPLIT)
shape(v, 'carbon_cabin', 'weave', (819, -4, 0), 'screen_base', '-screen_base:4:', 'wing_rear', 'strip_in', 'haunch_front', ROOF_EDGE, sx((2800, 440), (2800, -4)), under=True)
shape(v, 'windscreen_seal', 'jet', (819, -4, 0), 'screen_base', 'screen_side', '-screen_top', (1706, -4, 0))
shape(v, 'windscreen', 'glass', sx((850, -4), (858, 112), (884, 224), (928, 336), (996, 440), (1080, 522), (1210, 566), (1385, 574), (1480, 558), (1585, 538), (1680, 518), (1762, 498), (1850, 473), (1900, 454), (1826, 384), (1764, 288), (1720, 192), (1694, 96), (1686, -4)))
shape(v, 'windscreen_shine', 'glaze', sx((1686, -4), (1694, 96), (1720, 192), (1764, 288), (1826, 384), (1900, 454), (1810, 478), (1700, 380), (1610, 250), (1570, 120), (1560, -4)))
shape(v, 'dlo', 'jet', 'win_top', 'win_back', '-win_sill')
shape(v, 'glass_front', 'glass', sx((1530, 676), (1620, 650), (1700, 632), (1770, 617), (1910, 600), (2090, 584), (2260, 570), (2352, 566), (2394, 624), (2434, 680), (2436, 693), (2240, 698), (2030, 697), (1815, 692), (1618, 685)))
shape(v, 'glass_quarter', 'glass', sx((2372, 563), (2460, 555), (2548, 552), (2592, 584), (2636, 620), (2676, 656), (2698, 678), (2640, 685), (2530, 690), (2456, 693), (2450, 680), (2410, 622)))
shape(v, 'intake', 'jet', 'haunch_front:0:9', sx((2690, 742), (2700, 800), (2740, 850), (2790, 900), (2810, 944)))
shape(v, 'strip_vent', 'jet', 'strip_in:0:9', sx((1780, 930), (1680, 905), (1560, 872), (1450, 850), (1350, 860)))
shape(v, 'backlight_seal', 'jet', (2800, -4, 0), sx((2795, 150), (2792, 262), (2775, 280), (2765, 400), (2790, 470)), 'bay:4:', (3930, -4, 0))
shape(v, 'backlight', 'glass', sx((2905, -4), (2897, 140), (2884, 270), (2880, 380), (2905, 440), (2990, 420), (3020, 270), (3030, -4)))
shape(v, 'bay_wall', 'weave', sx((2960, 478), (3014, 497), (3156, 504), (3284, 492), (3386, 464), (3480, 428), (3579, 389), (3668, 345), (3754, 300), (3837, 250), (3892, 200), (3830, 205), (3700, 262), (3500, 350), (3300, 420), (3120, 440), (3000, 440)))
shape(v, 'engine_cover', 'weave', sx((3060, -4), (3060, 400), (3120, 424), (3290, 404), (3480, 336), (3680, 250), (3820, 188), (3900, 140), (3915, -4)))
shape(v, 'engine_vents', 'jet', d=''.join(path([AX[v](a) for a in sx((s, 60), (s, x), (s+34, x-14), (s+34, 60))], True, sharp=True) for s, x in ((3180, 300), (3250, 285), (3320, 268), (3390, 248))))
shape(v, 'engine_vents_low', 'jet', sx((3720, -4), (3720, 170), (3800, 140), (3870, 110), (3880, -4)))
shape(v, 'headlight', 'jet', 'lamp')
shape(v, 'headlight_inner', 'lens', sx((186, 552), (255, 560), (324, 570), (393, 588), (460, 611), (520, 642), (575, 712), (606, 752), (618, 798), (606, 828), (571, 802), (479, 744), (369, 688), (286, 646), (213, 596)))
shape(v, 'headlight_well', 'dark', sx((290, 612), (380, 640), (470, 690), (550, 748), (596, 800), (571, 796), (479, 738), (369, 682)))
shape(v, 'headlight_drl', 'led_w', [(s, x-8, z) for s, x, z in C['drl']], [(s, x+8, z) for s, x, z in C['drl'][::-1]])
for n, (s, x, r) in {'headlight_projector': (400, 684, 18), 'headlight_projector_b': (556, 744, 22)}.items():
    shape(v, n, 'silver', d=circle(s/U, x/U, r/U))
    shape(v, n+'_eye', 'led_w', d=circle(s/U, x/U, r/U*.45))
shape(v, 'taillight', 'red_l', sx((4325, 860), (4352, 800), (4372, 740), (4366, 736), (4340, 800), (4316, 852)))
line(v, 'seam_hood', 'hood_front', width=.8)
line(v, 'rib', 'rib', kind='crease', width=1.1)
line(v, 'wing_edge', 'wing_in', kind='crease', width=.8)
line(v, 'seam_wing', 'wing_seam', width=.7)
line(v, 'seam_door_split', 'b_seam', draw=False)
line(v, 'seam_door_rear', C['b_seam'][:-1]+C['door_back'][:5], width=.9)
line(v, 'seam_roof', [(1935, 466, 0), (2100, 486, 0), (2300, 496, 0), (2527, 478, 0)], width=.6)
line(v, 'shoulder', 'shoulder', kind='crease', width=.8)
line(v, 'bay_edge', 'bay', kind='crease', width=.8)
line(v, 'seam_hatch', sx((3060, 0), (3060, 400), (3120, 424), (3290, 404), (3480, 336), (3680, 250), (3820, 188), (3900, 140), (3915, 0)), width=.7)
line(v, 'blade_front', [(4300, 800, 0), (4390, 700, 0), (4450, 540, 0), (4485, 340, 0), (4500, 140, 0), (4502, 0, 0)], kind='ledge', width=.8)
line(v, 'seam_haunch', 'haunch_seam', width=.7)
light(v, .8, 5, sx((620, 740), (760, 770), (920, 790), (1080, 800), (1200, 840)), 54)
light(v, .5, 4, sx((640, 910), (800, 935), (980, 942), (1150, 938)), 26)
light(v, .5, 5, sx((180, 80), (300, 90), (420, 95), (560, 100)), 60)
light(v, .35, 3.5, sx((330, 230), (450, 260), (590, 300), (720, 330)), 26)
light(v, -.35, 5, sx((420, 215), (560, 240), (700, 280)), 34)
light(v, .5, 4, sx((1560, 700), (1800, 745), (2060, 780), (2300, 800), (2480, 805)), 32)
light(v, .5, 6, sx((1960, 120), (2150, 130), (2350, 130), (2550, 120)), 130)
light(v, .85, 5, sx((2860, 720), (3050, 790), (3300, 830), (3600, 850), (3900, 850), (4120, 830)), 70)
light(v, .45, 4, sx((3050, 560), (3250, 545), (3450, 490), (3650, 420), (3850, 320), (4000, 230)), 40)
light(v, -.2, 7, sx((3200, 670), (3450, 670), (3750, 660), (4050, 640)), 90)
light(v, .55, 3, sx((4555, 40), (4545, 200), (4520, 380), (4475, 560), (4410, 700)), 26)
light(v, .3, 5, sx((3250, 960), (3500, 975), (3800, 975), (4050, 945)), 24)

# ============================ PARTS ============================
def poly(P):
    return 'M'+'L'.join('%.2f %.2f' % p for p in P)+'Z'
def spoke(w0, w1, w2, w3, dx=0, dy=0):
    """One Y: a stem from the hub that splits into two arms at the rim."""
    a = math.radians(18)
    arm = lambda r, w, side: (side*(r*math.sin(a))+w*math.cos(a)+dx, -r*math.cos(a)+w*math.sin(a)*side+dy)
    r1, r2 = 29, 68.5
    L = [(-w0+dx, -9+dy), (-w1+dx, -r1+dy), (-r2*math.sin(a)-w3+dx, -r2*math.cos(a)+dy), (-r2*math.sin(a)+w3+dx, -r2*math.cos(a)-1.6+dy), (dx, -r1-7-(4.6-w2)*2+dy)]
    R = [(-x+2*dx, y) for x, y in L[:4]][::-1]
    return poly(L+R)
wheel = [('tyre', 'tyre', circle(0, 0, 88.75)), ('tyre_wall', 'tyrewall', circle(0, 0, 84.5)), ('tyre_bead', 'tyre', circle(0, 0, 77)), ('rim', 'rimlight', circle(0, 0, 73)), ('rim_in', 'graph', circle(0, 0, 71)), ('barrel', 'jet', circle(0, 0, 66.5)),
         ('disc', 'disc', circle(0, 0, 50)), ('disc_ring', 'dark', circle(0, 0, 29))]
W = [{'id': i, 'mat': m, 'd': d} for i, m, d in wheel]
W.append({'id': 'disc_hole', 'mat': 'jet', 'repeat': 12, 'd': circle(0, -45, 1.3)+circle(6.5, -38, 1.3)+circle(-3, -33, 1.2)})
W.append({'id': 'caliper', 'mat': 'caliper', 'd': 'M34 -34Q50 -18 50 0T34 34L25 25Q35 14 35 0T25 -25Z'})
W += [{'id': 'spoke_body', 'mat': 'jet', 'repeat': 5, 'd': spoke(8, 6.4, 3.6, 4.4, 1.2, 1)}, {'id': 'spoke_edge', 'mat': 'rimlight', 'repeat': 5, 'd': spoke(7, 5.4, 4, 3.6)},
      {'id': 'spoke', 'mat': 'rimdark', 'repeat': 5, 'd': spoke(6.2, 4.6, 4.4, 2.6, .5, .4)}]
W += [{'id': 'hub', 'mat': 'rimdark', 'd': circle(0, 0, 14)}, {'id': 'bolt', 'mat': 'jet', 'repeat': 5, 'd': circle(5.6, -7.7, 1.9)}, {'id': 'cap', 'mat': 'jet', 'd': circle(0, 0, 6.2)}, {'id': 'cap_ring', 'mat': 'rimlight', 'd': circle(0, 0, 5)}, {'id': 'cap_core', 'mat': 'dark', 'd': circle(0, 0, 4)}]
box = lambda s0, z1, s1, z0: [s0/U, (H-z1)/U, (s1-s0)/U, (z1-z0)/U]
parts = {'headlight_front': {'from': 'front', 'box': box(530, 730, 860, 480), 'clip': ['headlight']}, 'headlight_side': {'from': 'side', 'box': box(155, 730, 655, 480), 'clip': ['headlight']},
         'taillight_rear': {'from': 'rear', 'box': box(0, 800, 870, 620), 'clip': ['taillight_panel']}, 'taillight_side': {'from': 'side', 'box': box(4310-SHORT, 800, 4550-SHORT, 620), 'clip': ['taillight_panel']}, 'wheel': {'box': [-90, -90, 180, 180], 'shapes': W}}
V['front']['behind'] = [{'id': 'tyre', 'mat': 'tyre', 'sym': True, 'd': path([AX['front'](q) for q in xz((698, 200), (953, 200), (953, 40), (938, 2), (713, 2), (698, 40))], True, sharp=True)}]
V['rear']['behind'] = [{'id': 'tyre', 'mat': 'tyre', 'sym': True, 'd': path([AX['rear'](q) for q in xz((640, 200), (970, 200), (970, 40), (955, 2), (655, 2), (640, 40))], True, sharp=True)}]
TONE = {'side': [[0, 190], [.12, 172], [.25, 178], [.42, 158], [.6, 130], [.78, 116], [.9, 96], [1, 60]], 'front': [[0, 185], [.2, 176], [.32, 180], [.5, 166], [.64, 146], [.75, 120], [.88, 98], [1, 60]],
        'rear': [[0, 185], [.2, 176], [.32, 176], [.45, 150], [.62, 130], [.75, 112], [1, 60]], 'top': [[0, 118], [.1, 150], [.5, 165], [.9, 150], [1, 118]]}
for v in V:
    V[v]['tone'] = TONE[v]
ask = lambda t, asked='2026-12-24': {'value': t, 'source': 'Fran', 'asked': asked}
car = {'name': 'Orbis Predator', 'year': 2015, 'body': 'coupe2', 'unit_mm': U, 'colors': 96, 'paint': '#6f6dba',
       'dims': {'length': round(4600-SHORT), 'width': 2000, 'height': H, 'wheelbase': round(RA-FA), 'front_overhang': FA, 'rear_overhang': 875, 'front_track': 1626, 'rear_track': 1610, 'tyre_diameter': 710, 'tyre_width': 255, 'rear_tyre_width': 325, 'pillar_b': 22},
       'decisions': {'inputs': ask('The concept images are measured directly, without new renders'),
                     'wheel_flares': ask('none, smooth arches that belong to the body'), 'headlight': ask('modelled hollow, with a clear cover flush with the body'), 'taillight': ask('painted, everything in the texture'),
                     'modelled': ask('front splitter and side skirts; sunken side intake behind the door; violet strip of the front wing with its air outlet; sunken rear window between buttresses and the black lip of the roof; rear blade, diffuser fins and central exhaust. The rest is painted'),
                     'size': ask('2.00 m wide. The first answer was 4.60 m long, then Fran asked to shorten the car a lot behind the door'),
                     'windows': ask('seen from above the base of the side windows runs nearly parallel to the axis of the car. The measured curves bulged by 110 mm'),
                     'haunch': ask('the violet piece behind the door stands nearly upright. The renders lean it far forward and stretch the car, so the drawings do not follow them there'), 'doors': ask('open up and outwards like the Fjordal 77 and leave the roof alone. The violet strip stays on the body'),
                     'rear_blade': ask('first fixed and joined to the rear wings. On 2026-12-25 Fran asked for a slim blade, a part of its own that rises at high speed'), 'mirrors': ask('small carbon housings on a thin blade from the door, not in the concept images', '2026-12-25'), 'fuel_cap': ask('none on the outside, it is under the engine cover'),
                     'two_tone': ask('carbon never changes, the player colour goes only on the violet zones'), 'skill': ask('new code for the sunken rear window, the blade with a gap and the free strip is agreed'),
                     'paint_range': ask('violet blue of the render, metallic, plus two more that Fran will choose later')},
       'volume': {'source': 'Curves in measure/curves.py, solved from both renders', 'front_axle': [[150, 945], [300, 968], [500, 985], [640, 980], [740, 930], [800, 850], [822, 760], [780, 560], [745, 456], [745, 0]],
                  'b_pillar': [[140, 945], [300, 944], [320, 880], [400, 846], [560, 846], [730, 842], [800, 790], [850, 704], [977, 613], [1068, 548], [1125, 420], [1160, 0]],
                  'rear_axle': [[135, 965], [350, 990], [540, 1000], [680, 990], [800, 955], [900, 880], [940, 795], [915, 560], [875, 308], [868, 0]],
                  'notes': ['Two colours. Carbon covers nose, hood, roof, doors and tail and never changes. Paint covers the front wings, the strip under the doors and the rear haunches.',
                            'The strip of the front wing runs free down to the sill. The door passes behind it, 60 to 140 mm further in, and leaves a dark air outlet.',
                            'The flank is a deep hollow between strip and haunch. The front edge of the haunch stands 100 to 150 mm out from the door and is the mouth of the intake.',
                            'Two buttresses run from the roof to the tail and close to a point in plan. The rear window and the engine cover lie sunken between them.',
                            'The blade is the end of the haunches. A gap separates it from the tail lamps.']},
       'views': V, 'parts': parts, 'density': {'side': 128, 'top': 128, 'front': 192, 'rear': 192},
       'absent': {'glass_rear': 'Two-door coupe. The quarter glass follows the door glass', 'seam_door_split': 'One door per side, closed by seam_door_rear'},
       'sources': {'dimensions': 'Two-camera solve of the concept images, measure/README.md', 'assumptions': 'The images hold the width loosely: 2.00 to 2.30 m fit almost equally well, so Fran fixed 2.00 m. Between the door and the rear axle the drawings are 300 mm shorter than the measured curves, on purpose, see fit() in measure/gen_car.py. The door front edge behind the strip, the bay floor and the depth of the blade at the centre are estimates'},
       'materials': {'jet': '#090c10', 'gloss': '#171a1f', 'glass': '#232c33', 'glaze': '#4a5860', 'lens': '#77818a', 'led_w': '#f6fcff', 'dark': '#1c2229', 'silver': '#8d9399', 'graph': '#3b3e43', 'rimdark': '#2d2e31', 'caliper': '#43464a', 'rimlight': '#56595d', 'carbon': '#1b1d20', 'edge': '#6a7077',
                     'plate': '#33363a', 'red_l': '#d8232c', 'red_h': '#ff7d70', 'redcell': '#6a1018', 'tyre': '#17191b', 'tyrewall': '#26282b', 'disc': '#393b3f', 'shade': '#3e3e3e', 'light': '#d9e2e6'}}
(ROOT/'car.json').write_text(json.dumps(car, separators=(',', ':')))
print('car.json', (ROOT/'car.json').stat().st_size)
