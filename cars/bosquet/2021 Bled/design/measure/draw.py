"""Write design/car.json. Lines are traced on the renders, dropped on the skin of specs/form.json, and seen square-on.

    SKILL=<wrally-car-assets/scripts> uv run --with numpy --with scipy python measure/draw.py
"""
from skinhit import *
r1 = lambda x: round(float(x), 1)
AX = {'side': (0, 2), 'front': (1, 2), 'rear': (1, 2), 'top': (0, 1)}
def pth(Q, v, closed=False, corners=()):
    a, b = AX[v]; return M.path([[q[a], q[b]] for q in Q], closed, corners)
def poly(P, closed=True): return 'M'+'L'.join(f'{r1(a)} {r1(b)}' for a, b in P)+('Z' if closed else '')
def ell(x, y, a, b=None):
    b = b or a; k = .5523
    return (f'M{r1(x-a)} {r1(y)}C{r1(x-a)} {r1(y-b*k)} {r1(x-a*k)} {r1(y-b)} {r1(x)} {r1(y-b)}C{r1(x+a*k)} {r1(y-b)} {r1(x+a)} {r1(y-b*k)} {r1(x+a)} {r1(y)}'
            f'C{r1(x+a)} {r1(y+b*k)} {r1(x+a*k)} {r1(y+b)} {r1(x)} {r1(y+b)}C{r1(x-a*k)} {r1(y+b)} {r1(x-a)} {r1(y+b*k)} {r1(x-a)} {r1(y)}Z')
def level(Q, y): Q = Q.copy(); Q[:, 2] = y; return Q
FR, RR = 'front', 'rear'
AF, AR, HUB = NOSE*K, (NOSE+L.wb)*K, H-data['tyre_diameter']/8
LEN, WID = V[..., 0].max(), V[..., 1].max()
SH, LI, LT = {v: [] for v in AX}, {v: [] for v in AX}, {v: [] for v in AX}
BE, FT, CUT = {v: [] for v in AX}, {v: [] for v in AX}, []
def shape(v, id, mat, d, **k): SH[v].append({'id': id, 'mat': mat, 'd': d, **({'sym': True} if v != 'side' and k.pop('sym', True) else {}), **{a: b for a, b in k.items() if a != 'sym'}})
def line(v, id, d, **k): LI[v].append({'id': id, 'd': d, **({'sym': True} if v != 'side' else {}), **k})
def light(v, d, val, blur=3, **k): LT[v].append({'d': d, 'v': val, 'blur': blur, **({'sym': True} if v != 'side' else {}), **k})
def both(views, fn, id, Q, *a, closed=False, corners=(), **k):
    for v in views:
        if fn is shape: shape(v, id, a[0], pth(Q, v, closed, corners), **k)
        else: line(v, id, pth(Q, v, closed, corners), **k)

# ---- outlines of the skin --------------------------------------------------
dense = np.concatenate([U(g[i]) for g in ([np.array(r) for r in g] for g in sk.grids.values()) for i in range(len(g))])
w = np.random.default_rng(1).dirichlet([.5]*3, 60); pts = np.concatenate([np.einsum('ij,njk->nik', w, V).reshape(-1, 3), V.reshape(-1, 3)])
def env(key, val, n, fn):
    e = np.linspace(pts[:, key].min(), pts[:, key].max(), n+1); i = np.clip(np.digitize(pts[:, key], e)-1, 0, n-1)
    return [(float((e[j]+e[j+1])/2), float(fn(pts[i == j, val]))) for j in range(n) if (i == j).any()]
def simple(P, tol):
    P = np.array(P); keep = {0, len(P)-1}; todo = [(0, len(P)-1)]
    while todo:
        a, b = todo.pop(); 
        if b-a < 2: continue
        d = P[b]-P[a]; e = abs(d[0]*(P[a:b, 1]-P[a, 1])-d[1]*(P[a:b, 0]-P[a, 0]))/max(np.hypot(*d), 1e-9); i = int(e.argmax())
        if e[i] > tol: keep.add(a+i); todo += [(a, a+i), (a+i, b)]
    return P[sorted(keep)]
BOT = pts[:, 2].max()
def end(f):
    out = []
    for q in np.linspace(0, 1, 25): s = f(q); out.append((s*250, H-(F['bottom']+q*(sk.edge(s)-F['bottom']))*250))
    return out
nose, tail = end(sk.nose), end(sk.tail)
yc = lambda s, z: (s*250, H-z*250)
(c0s, c0z), hc_ = F['cowl']['center'], F['header']['center']; rz = SK.curve(F['roof_z'])
crest = [yc(s, max(sk.edge(s), SK.curve(F['hood_center'])(s) if s < 1.6 else 0)) for s in np.linspace(nose[-1][0]/250+.02, c0s, 24)]
u = np.linspace(0, 1, 9); screen = [yc(c0s+(hc_-c0s)*t, c0z+(rz(hc_)-c0z)*t+.085*t*(1-t)) for t in u]
over = [yc(s, rz(s)) for s in np.linspace(hc_+.04, F['roof_z'][-1][0], 24)]
deck_ = [yc(s, .947+(sk.edge(4.6)-.947)*((s-4.24)/.36)**1.3) for s in np.linspace(4.3, 4.52, 4)]
from scipy.interpolate import UnivariateSpline, splprep, splev
cab = np.array(screen[1:]+over+deck_); cab_ = UnivariateSpline(cab[:, 0], cab[:, 1], k=4, s=len(cab)*.6)
top = crest+[(s, float(cab_(s))) for s in np.linspace(cab[0][0], cab[-1][0], 60)]
soft_ = lambda P, k: np.array([np.average(np.array(P)[max(0, i-k):i+k+1], axis=0) if k <= i < len(P)-k else P[i] for i in range(len(P))])
side = simple(nose, .4).tolist()+simple(soft_(top, 1), .4).tolist()+simple(tail[::-1], .4).tolist()
SIDE = M.path(side, True, (0, len(side)-1))
fr = simple(soft_([(x, y) for y, x in env(2, 1, 90, np.max)], 2), .3); rl, xs = SK.curve(F['rail']), np.linspace(0, 120, 9)
over_ = [(x, min(H-250*(rl(s)[1]+(rz(s)-rl(s)[1])*(1-(x/250/rl(s)[0])**F['roof_crown'])) for s in np.linspace(2.6, 3.4, 33))) for x in xs]
fr = np.r_[over_, fr[fr[:, 1] > over_[-1][1]+3]]; k_ = splprep(np.r_[fr[:0:-1]*[-1, 1], fr].T, s=len(fr)*2*.35)[0]; fr = np.c_[splev(np.linspace(.5, 1, 60), k_)].T; fr[:, 0] *= pts[:, 1].max()/fr[:, 0].max(); fr[0][0] = 0
fr = np.r_[fr, [[fr[-1][0], BOT]]]
def mirrored(P): Q = [(-x, y) for x, y in P[::-1]]; return Q+[tuple(q) for q in P[1:]]
m = mirrored(fr); FACE = M.path(m, True, (0, len(m)-1))
pl = np.array(sk.ring(.42))*250; tt = np.r_[0, np.cumsum(np.hypot(*np.diff(pl, axis=0).T))]; tn = np.linspace(0, tt[-1], 160); pl = np.c_[np.interp(tn, tt, pl[:, 0]), np.interp(tn, tt, pl[:, 1])]; pl = simple(soft_(pl, 3), .3)
q = [(s, -x) for s, x in pl[::-1]][1:-1]; PLAN = M.path([tuple(z) for z in pl]+q, True)
for v, d in (('side', SIDE), (FR, FACE), (RR, FACE), ('top', PLAN)): shape(v, 'silhouette', 'paint', d, sym=False)

# ---- glasshouse, straight from the skin ------------------------------------
g = {k: [U(r) for r in v] for k, v in sk.grids.items()}
ws, roof, back = g['windscreen'], g['roof'], g['backlight']
base, head = ws[0], ws[-1]; pillar = np.array([r[-1] for r in ws])
rail = np.array([r[-1] for r in roof]); tailline = back[0]
iq = int(np.argmin(abs(rail[:, 0]-842))); glass_top = roof[iq]
def shrink(P, d):
    """Closed outline moved inwards."""
    P = np.array(P, float); n = len(P); A = .5*sum(P[i][0]*P[(i+1) % n][1]-P[(i+1) % n][0]*P[i][1] for i in range(n)); out = []
    for i in range(n):
        a, b = P[i]-P[i-1], P[(i+1) % n]-P[i]; a, b = a/max(np.hypot(*a), 1e-9), b/max(np.hypot(*b), 1e-9); t = a+b; t /= max(np.hypot(*t), 1e-9)
        out.append(P[i]+np.array([-t[1], t[0]])*np.sign(A)*d/max(.5, t@a))
    return out
def pane(v, id, half, inset, mat, corners):
    """Screen across the centre: half is the right outline from the centre top/base, mirrored."""
    a, b = AX[v]; R = [(q[a], q[b]) for q in half]; mir = (lambda q: (q[0], -q[1])) if v == 'top' else (lambda q: (-q[0], q[1]))
    n = len(R); P = R+[mir(q) for q in R[::-1]][1:-1]; P = shrink(P, inset) if inset else P
    c = [i for i in corners]+[2*(n-1)-i for i in corners]
    shape(v, id, mat, M.path([tuple(q) for q in P], True, c), sym=False)
def screens(v):
    W = list(base)+list(pillar[1:-1])+list(head[::-1]); cw = (len(base)-1, len(base)+len(pillar)-2)
    pane(v, 'windscreen_seal', W, 0, 'jet', cw); pane(v, 'windscreen', W, 3, 'glass', cw)
def roofs(v):
    R = list(head)+list(rail[1:iq])+list(glass_top[::-1]); pane(v, 'roof_panel', R, 0, 'roof', (len(head)-1, len(head)+iq-1))
    B = list(glass_top)+list(rail[iq+1:-1])+list(roof[-1][::-1]); cb = (len(glass_top)-1, len(glass_top)+len(rail)-iq-2)
    pane(v, 'backlight_seal', B, 0, 'jet', cb); pane(v, 'backlight', B, 3, 'glass', cb)
def cap(v, edge):
    """Black roof as seen from the front or the rear: from the edge of the screen up to the crown."""
    E = np.array([(q[1], q[2]) for q in edge]); xs = np.linspace(0, E[-1][0], 14); R = np.concatenate([r for r in roof])
    top_ = [min(R[abs(R[:, 1]-x) < 16][:, 2].min()+0*x, np.interp(x, E[:, 0], E[:, 1])) for x in xs]; k = np.polyfit(xs**2, top_, 2); up = [(x, min(np.polyval(k, x*x), np.interp(x, E[:, 0], E[:, 1]))) for x in xs]
    half = [tuple(q) for q in E]+up[::-1][1:]; shape(v, 'roof_panel', 'roof', poly(mirrored_poly(half)), sym=False)
def mirrored_poly(h): return h+[(-x, y) for x, y in h[::-1]]
roofs('top'); screens('top'); cap(FR, head); screens(FR); cap(RR, glass_top); roofs(RR); SH[RR] = [q for i, q in enumerate(SH[RR]) if not (q['id'] == 'roof_panel' and any(p['id'] == 'roof_panel' for p in SH[RR][:i]))]
# Seen from the side only the black edge of roof and glass over the rail is visible
T_ = np.array(soft_(top, 1)); crown = lambda a, b: [(s, float(np.interp(s, T_[:, 0], T_[:, 1]))) for s in np.linspace(a, b, 14)]
from scipy.interpolate import UnivariateSpline
chain = np.r_[pillar[:-1], rail]; edge_ = UnivariateSpline(chain[:, 0], chain[:, 2], k=4, s=len(chain)*.35)      # pillar, roof edge and rear glass in one curve
def fair(P): return [(u, 0, float(edge_(u))) for u in np.linspace(P[0][0], P[-1][0], 30)]
cuts_ = [base[0][0], head[0][0], roof[iq][0][0], roof[-1][0][0]]
shape('side', 'roof_panel', 'roof', poly([(q[0], q[2]) for q in fair(rail) if q[0] <= rail[iq][0]]+[(rail[iq][0], float(edge_(rail[iq][0])))]+crown(cuts_[1], cuts_[2])[::-1]))
shape('side', 'backlight', 'glass', poly([(q[0], q[2]) for q in [(rail[iq][0], 0, float(edge_(rail[iq][0])))]+[p for p in fair(rail) if p[0] > rail[iq][0]]]+crown(cuts_[2], cuts_[3])[::-1]))
shape('side', 'windscreen', 'glass', poly([(q[0], q[2]) for q in fair(pillar)]+crown(cuts_[0], cuts_[1])[::-1]))
# Side window: the arch is one continuous curve in space (arch.py), the base a straight sill, and they meet in a small round corner
import arch
BZ = arch.fit()[0]; AC = arch.curve(BZ, np.r_[np.linspace(0, .9, 13), .94, .97])
TIP = arch.curve(BZ, np.array([1.]))[0]
sill_ = lambda s_: np.array([s_, np.interp(s_, [527, 579, 683, 784, 890], [191.5, 190.6, 185, 179, 171]), 110.2-(s_-527)*.0521])
def turn(a, b, c_, n=5): return [a*(1-u)**2+2*b*u*(1-u)+c_*u*u for u in np.linspace(0, 1, n)]
T1 = .93; t_ = np.linspace(-.12, .05, 300); e_ = arch.curve(BZ, t_); T0 = t_[np.argmin([abs(q[2]-sill_(q[0])[2]) for q in e_])]        # the arch runs on until it meets the sill
AC = arch.curve(BZ, np.linspace(T0, T1, 60)); CO = sill_(TIP[0]+.6)
D0 = np.r_[AC, turn(AC[-1], CO, sill_(TIP[0]-15), 14)[1:], [sill_(s_) for s_ in np.linspace(TIP[0]-20, AC[0][0]+25, 30)]]
from shapely.geometry import Polygon
def offset(P2, d):
    G_ = Polygon(P2).buffer(-d, join_style=2, mitre_limit=8).simplify(.05)
    out = np.array(max(getattr(G_, 'geoms', [G_]), key=lambda g_: g_.area).exterior.coords)[:-1]
    return [tuple(q) for q in out]
c = (0,)
for v in ('side', 'top'): shape(v, 'dlo_chrome', 'silver', poly(offset([(q[0], q[2 if v == 'side' else 1]) for q in D0], -1.2)))      # the traced line is the middle of the strip
# From behind the cabin narrows towards the tail, so the window shows between the pillar and the shoulder
Q_ = [(x, y) for s_, x, y in D0 if y < 97]
shape(RR, 'dlo_chrome', 'silver', poly(Q_))
def inner(d): return offset([(q[0], q[2]) for q in D0], d)
shape(RR, 'dlo', 'jet', poly(offset(Q_, 1.3))); shape(RR, 'glass_quarter', 'glass', poly(offset(Q_, 2.6)))
x_at = lambda s, y: float(D0[np.argmin((D0[:, 0]-s)**2+4*(D0[:, 2]-y)**2), 1])
shape('side', 'dlo', 'jet', poly(inner(1.3)))
shape('top', 'dlo', 'jet', poly(offset([(q[0], q[1]) for q in D0], 1.2)))
bar = tr(RR, [(735, 247), (759, 293.6), (743, 243.7), (773, 294)], only=['side'])      # both edges of the pillar, on the plane of the glass
def clipx(P, a, b, left):
    """Part of the window on one side of the line a-b."""
    out, f = [], lambda p: (p[0]-a[0])*(b[1]-a[1])-(p[1]-a[1])*(b[0]-a[0])
    s = 1 if left else -1
    for i in range(len(P)):
        p, q = np.array(P[i-1]), np.array(P[i]); fp, fq = f(p)*s, f(q)*s
        if fp*fq < 0: out.append(tuple(p+(q-p)*fp/(fp-fq)))
        if fq > 0: out.append(tuple(q))
    return out
fine = np.array(inner(3.9))
yy = lambda q, dx=0: (q[0]+dx, q[2])
a, b = yy(bar[2]), yy(bar[3]); a2, b2 = yy(bar[0]), yy(bar[1])
mid_ = [[(p[0]+q[0])/2, p[1]] for p, q in ((a, a2), (b, b2))]; (D/'measure/pillar.json').write_text(json.dumps(mid_))        # the door glass ends here
gf = clipx(fine, a, b, True); gq = clipx(fine, a2, b2, False)
if np.mean([p[0] for p in gf]) > a[0]: gf, gq = clipx(fine, a, b, False), clipx(fine, a2, b2, True)
print('window tip', AC[0], T0); print('panes', len(gf), len(gq), a, b)
shape('side', 'glass_front', 'glass', poly(gf)); shape('side', 'glass_quarter', 'glass', poly(gq))
sg = np.mean([p[0] for p in gf]) < a[0]; shine = next((z for f1 in (True, False) for f2 in (True, False) for z in [clipx(clipx(gf, (660, 20), (610, 110), f1), (700, 20), (650, 110), f2)] if len(z) > 2 and 600 < np.mean([p[0] for p in z]) < 710 and max(p[0] for p in z) < 705 and min(p[0] for p in z) > 605), [])
if len(shine) > 2: shape('side', 'glass_shine', 'glaze', poly(shine))
# ---- lamps -------------------------------------------------------------------
HL = tr(FR, [(431, 411), (433, 403), (440, 397), (455, 388), (480, 374), (510, 362), (531, 357), (543, 358), (552, 366), (556, 378), (554, 388), (546, 398), (530, 411), (510, 424), (490, 432), (470, 435), (450, 433), (437, 425)])
blocks = {'led_a': [(498, 381), (529, 380), (529, 391), (497, 391)], 'led_b': [(468, 399), (490, 399), (490, 406), (468, 407)], 'led_c': [(519, 399), (542, 400), (535, 407), (518, 406)], 'led_d': [(475, 415), (496, 415), (496, 422), (474, 422)]}
soft = {'lens_a': [(530, 380), (549, 381), (548, 390), (530, 391)], 'lens_b': [(491, 399), (515, 397), (508, 407), (491, 407)]}
HV = ('side', FR, 'top')
both(HV, shape, 'headlight', HL, 'jet', closed=True)
for v in HV:
    a, b = AX[v]; shape(v, 'headlight_inner', 'lens', M.path([tuple(q) for q in shrink([(q[a], q[b]) for q in HL], 2.2 if v == FR else 1.4)], True))
both(HV, shape, 'headlight_shade', tr(FR, [(440, 402), (455, 391), (480, 377), (510, 365), (530, 360), (525, 368), (500, 378), (470, 392), (452, 408), (441, 415)]), 'dark', closed=True)
for k, q in soft.items(): both(HV, shape, k, tr(FR, q), 'lens_l', closed=True, corners=range(4))
for k, q in blocks.items(): both(HV, shape, k, tr(FR, q), 'led_w', closed=True, corners=range(4))
TL = tr(RR, [(368, 409), (377, 394), (390, 378), (405, 366), (425, 357), (443, 354.5), (470, 355), (500, 358), (540, 359), (565, 357), (570, 363), (568, 372), (545, 380), (520, 392), (500, 403), (485, 408), (460, 409), (410, 409)])
TV = ('side', RR, 'top')
both((RR,), shape, 'taillight_panel', TL, 'jet', closed=True, corners=(0,))     # the model cuts the rear lamp by this name
both(TV, shape, 'taillight', TL, 'redcell', closed=True, corners=(0,))
both(TV, shape, 'taillight_cell', tr(RR, [(392, 397), (402, 380), (420, 371), (445, 370), (470, 373), (482, 384), (487, 398)]), 'redmid', closed=True, corners=(0, 6))
both(TV, shape, 'taillight_wing', tr(RR, [(505, 377), (547, 369), (543, 377), (520, 384), (506, 389)]), 'redmid', closed=True, corners=range(5))
both(TV, shape, 'taillight_arch', tr(RR, [(410, 370), (425, 363), (445, 359), (468, 359), (485, 363), (496, 373), (501, 388), (501, 404), (491, 402), (488, 388), (481, 376), (468, 369), (445, 368), (425, 370)]), 'red_l', closed=True, corners=(0, 7, 8))
both(TV, shape, 'taillight_bar', tr(RR, [(377, 401), (420, 401), (460, 401), (500, 400), (500, 405), (460, 406), (420, 406), (374, 406)]), 'red_l', closed=True, corners=(0, 3, 4, 7))
# ---- lower nose ---------------------------------------------------------------
cz = 240.0
C1 = tr(FR, [(320, 510), (360, 511), (400, 512.5), (430, 514), (446, 517), (458, 523), (470, 535), (483, 551), (495, 567), (508, 580), (520, 593), (527, 600)])
low = lambda q: np.r_[q[:2], [BOT+3]]
c0 = np.array([[2.0, 0, cz]]); CF = np.r_[c0, C1]
CF[:4, 2] = [cz-.3, cz-.3, cz-.2, cz]
end = np.array([[C1[-1][0]+4, C1[-1][1]+1, BOT+3], [2, 0, BOT+3]])
shape(FR, 'nose_carbon', 'carbon', pth(np.r_[CF, end], FR, True, (0, len(CF), len(CF)+1, len(CF)-1)))
shape('side', 'nose_carbon', 'carbon', 'M-4 239.7'+pth(np.r_[CF[1:], end[:1]], 'side', False, (0, len(CF)-2, len(CF)-1)).replace('M', 'L', 1)+f'L-4 {r1(BOT+3)}Z')
MO = tr(FR, [(300, 516.5), (350, 518), (393, 520), (406, 524), (416, 532), (422, 546), (426, 562), (427, 574), (422, 580), (408, 583.5), (350, 581), (300, 579)])
MO[:3, 2] = MO[2, 2]; MO[-3:, 2] = MO[-3, 2]
MC = np.r_[[[2, 0, MO[0, 2]]], MO, [[2, 0, MO[-1, 2]]]]
shape(FR, 'grille_lower', 'mesh', pth(MC, FR, True, (0, len(MC)-1)))
shape('side', 'grille_lower', 'jet', f'M-4 {r1(MO[2,2])}'+pth(MO[2:-2], 'side').replace('M', 'L', 1)+f'L-4 {r1(MO[-3,2])}Z')
both((FR,), shape, 'post', tr(FR, [(309, 521), (325, 522), (316, 581), (286, 577)]), 'graph', closed=True, corners=range(4))
both((FR,), shape, 'post_edge', tr(FR, [(309, 521), (311, 521), (288, 578), (286, 577)]), 'edge', closed=True, corners=range(4))
shape(FR, 'camera', 'jet', ell(0, 255.3, 9)); shape(FR, 'camera_eye', 'dark', ell(0, 255.3, 4.5))
for i, q in enumerate(([(388, 541), (406, 541), (406, 546), (388, 546)], [(373, 550), (392, 551), (391, 556), (374, 557)], [(387, 562), (406, 563), (405, 567), (388, 567)])):
    both((FR, 'side'), shape, f'nose_led_{i}', tr(FR, q), 'led_w', closed=True, corners=range(4))
both((FR, 'side'), shape, 'carbon_shine', tr(FR, [(428, 531), (450, 521), (456, 524), (434, 537)]), 'edge', closed=True, corners=range(4))
lip = np.array([[4, 0, 291], [9, 60, 291], [20, 110, 291.5], [36, 146, 292.5], [36.5, 147, 294.5], [20, 111, 293.7], [9, 60, 293.2], [4, 0, 293.2]])
both((FR,), shape, 'splitter_edge', lip, 'edge', closed=True, corners=(0, 3, 4, 7))
# ---- vent --------------------------------------------------------------------
outer = tr(RR, [(1050, 388.5), (1058, 392), (1065, 398), (1068, 410), (1065, 430), (1060, 447), (1050, 470), (1042, 486), (1034, 494)])
inn = tr(RR, [(1030, 490), (1027, 476), (1031, 460), (1039, 440), (1044, 420), (1047, 400)])
outer = np.array([(441, 220, 158.6), (405, 219.5, 161.5), (384, 224, 165.5), (372, 229, 174), (370, 231, 183), (379, 232, 201), (398, 232, 224), (421, 232, 246), (440, 231, 257), (462, 229, 262.3)])
inn = np.array([(450, 226, 250), (435, 224, 237), (420, 222, 219), (409, 221, 200), (404, 221, 184), (408, 220, 170), (420, 220, 163)])
VT = np.r_[outer, inn]
both(('side',), shape, 'vent', VT, 'jet', closed=True, corners=(0, len(outer)-1, len(outer)))
both(('side',), shape, 'vent_wall', np.r_[np.array([(400, 219, 166), (391, 222, 175), (391, 222, 186), (397, 223, 202), (409, 224, 222), (427, 225, 241), (446, 226, 254)]), inn], 'vent', closed=True)
# ---- tail --------------------------------------------------------------------
cy = 228.5
CR = tr(RR, [(330, 500), (370, 502), (400, 504), (420, 506), (437, 511), (450, 521), (463, 535), (480, 553), (495, 566), (508, 573), (530, 576), (570, 578), (600, 579), (633, 580)])
CR[:3, 2] = [cy, cy, cy+.6]
RC = np.r_[[[1174, 0, cy]], CR]; e2 = np.array([[CR[-1][0], CR[-1][1], CR[-1][2]+8], [1100, 190, 288], [1130, 172, 289], [1150, 100, 289], [1160, 60, 289], [1165, 0, 289]])
under = np.r_[CR[-1:]+[0, 0, 6], [[1090, 192, 286], [1130, 172, 288], [1165, 0, 288], [1165, 0, BOT+3], [1025, 224, BOT+3]]]
shape(RR, 'under', 'jet', poly([(q[1], q[2]) for q in under])); shape('side', 'under', 'jet', poly([(under[0][0], under[0][2]), (1185, 284), (1185, BOT+3), (under[0][0], BOT+3)]))
shape(RR, 'valance', 'carbon', pth(np.r_[RC, e2], RR, True, (0, len(RC)-1, len(RC), len(RC)+len(e2)-1)))
shape('side', 'valance', 'carbon', 'M1180 228.5'+pth(np.r_[CR, e2[:4]], 'side', False, (0, len(CR)-1, len(CR), len(CR)+3)).replace('M', 'L', 1)+'L1180 289Z')
IN = np.array([[1172, 0, 234.5], [1168, 72, 234.5], [1158, 122, 236], [1150, 140, 239], [1140, 152, 250], [1130, 164, 268], [1122, 170, 277], [1130, 160, 283], [1150, 80, 283], [1160, 0, 283]])
shape(RR, 'valance_in', 'jet', pth(IN, RR, True, (0, 9, 7)))
both((RR,), shape, 'diffuser_plate', np.array([[1170, 0, 247], [1168, 50, 247], [1165, 66, 251], [1160, 78, 266], [1155, 88, 276], [1150, 150, 279], [1150, 150, 283], [1155, 88, 283], [1165, 0, 283]]), 'graph', closed=True, corners=(0, 5, 6, 8))
both((RR,), shape, 'diffuser_core', np.array([[1170, 0, 254], [1168, 46, 254], [1165, 58, 262], [1160, 66, 283], [1165, 0, 283]]), 'jet', closed=True, corners=(0, 3, 4))
both((RR,), shape, 'tail_mesh', np.array([[1172, 0, 236.5], [1168, 62, 236.5], [1168, 55, 244.5], [1172, 0, 244.5]]), 'mesh', closed=True, corners=range(4))
shape(RR, 'camera', 'jet', ell(0, 240.5, 8, 4.5))
both((RR,), shape, 'fin', np.array([[1170, 38, 250], [1170, 40.5, 250], [1165, 50, 283], [1165, 46, 283]]), 'edge', closed=True, corners=range(4))
both((RR, 'side'), shape, 'reflector', tr(RR, [(343, 515), (375, 516), (405, 518.5), (416, 524.5), (411, 526), (380, 524.5), (350, 522)]), 'reflex', closed=True, corners=(0, 3))
RS = tr(RR, [(353, 543), (357, 534), (366, 528.5), (390, 529), (417, 531), (428, 538), (434, 552), (430, 565), (418, 571), (395, 571), (368, 568), (357, 559)])
both((RR,), shape, 'tip_frame', RS, 'edge', closed=True)
shape(RR, 'tip_box', 'jet', M.path([tuple(q) for q in shrink([(q[1], q[2]) for q in RS], 1.4)], True))
for n, x in (('exhaust', 127.5), ('exhaust_in', 102.5)):
    shape(RR, n, 'silver', ell(x, 262, 9)); shape(RR, n+'_hole', 'jet', ell(x, 262, 7.6))
VR = tr(RR, [(475, 455), (481, 453), (493, 470), (503, 492), (511, 515), (513, 528), (508, 534), (500, 534), (499, 520), (494, 500), (486, 477)])
both((RR, 'side'), shape, 'marker_side', VR, 'reflex', closed=True, corners=(0, 1, 6, 7))
# ---- lines -------------------------------------------------------------------
y0 = 174.6
SHo = tr(FR, [(390, 408), (400, 406.5), (412, 402.5), (425, 399.5), (440, 398)])
x_ = np.linspace(0, SHo[-1][1], 12)         # one even curve through the traced points, with no corner beside the lamp
hood = np.c_[36+.001*x_**2+2.1e-8*x_**4, x_, 175.4-6.3*np.clip((x_-80)/54, 0, None)**2]
hs = np.array([(s_, x_, 0) for s_, x_ in ((115.8, 165.2), (150, 168.2), (200, 169.6), (280, 169.6), (380, 168.3), (484, 167))])
def drop(q):
    """Height of the skin over a point of the plan."""
    a, b, c_ = V[:, 0, :2], V[:, 1, :2], V[:, 2, :2]; den = (b[:, 1]-c_[:, 1])*(a[:, 0]-c_[:, 0])+(c_[:, 0]-b[:, 0])*(a[:, 1]-c_[:, 1])
    with np.errstate(all='ignore'):
        l1 = ((b[:, 1]-c_[:, 1])*(q[0]-c_[:, 0])+(c_[:, 0]-b[:, 0])*(q[1]-c_[:, 1]))/den; l2 = ((c_[:, 1]-a[:, 1])*(q[0]-c_[:, 0])+(a[:, 0]-c_[:, 0])*(q[1]-c_[:, 1]))/den
    ok = (l1 >= -1e-6) & (l2 >= -1e-6) & (l1+l2 <= 1+1e-6); z = l1*V[:, 0, 2]+l2*V[:, 1, 2]+(1-l1-l2)*V[:, 2, 2]
    return np.array([q[0], q[1], z[ok].min()])
hs = np.array([q if q[2] else drop(q) for q in hs])
for v in (FR, 'top'): line(v, 'seam_hood', pth(hood, v)+pth(hs, v))
line('side', 'seam_hood', pth(hood, 'side')+pth(hs, 'side'))
both(('side', FR, 'top'), line, 'seam_bumper_front', tr(FR, [(551, 392), (580, 404), (610, 417), (648, 434)]))
SF = np.r_[tr(FR, [(892, 331), (898, 340), (902, 355), (903, 378), (893, 400), (894, 440), (891, 470), (890, 488), (893, 500), (900, 508), (908, 515), (915, 524)]), tr(RR, [(980, 517), (940, 520.5), (900, 524)])]
SR = tr(RR, [(787, 313), (800, 321), (812, 330), (820, 342), (826, 358), (828, 372), (832, 395), (838, 425), (841, 450), (844, 470), (848, 490), (854, 505), (862, 514), (872, 521), (882, 524), (900, 524)])
# Found in both renders at once, so these do not depend on the hollow of the skin
SFs = [(516, 113), (509.5, 124), (503.5, 136), (498, 155), (494, 175), (492.3, 204), (491.3, 228), (491.5, 244), (494, 254.5), (500, 263.5), (510, 270), (524, 272), (560, 271), (620, 269.5), (690, 268)]
SRs = [(782, 101), (789, 107.5), (794.8, 114.8), (798.8, 122.8), (800.4, 131.5), (800, 142), (797, 158), (792, 176), (786, 196), (778, 217), (768, 237), (755, 252), (737, 262), (715, 266.8), (690, 268)]
line('side', 'seam_door_front', M.path(SFs)); line('side', 'seam_door_rear', M.path(SRs))
both(('top',), line, 'seam_door_front', SF[:4]); both(('top',), line, 'seam_door_rear', np.array([(782, 190, 0), (789, 204, 0), (794.8, 214, 0), (798.8, 222, 0), (800.4, 229, 0)]))
both(('side',), line, 'seam_quarter', tr(RR, [(816, 496), (848, 490)]), width=.7)
SL = tr(RR, [(570, 373), (620, 393), (660, 408), (687, 426)])
both(('side', RR, 'top'), line, 'seam_lamp_rear', SL)
hy = 149.5
HA = np.r_[[[1167, 0, hy], [1167, 45, hy], [1163, 90, hy]], tr(RR, [(388, 379)])]; HA[-1, 2] = hy
line(RR, 'seam_boot_low', pth(HA, RR))
SB = tr(RR, [(443, 354), (445, 340), (446, 328), (449, 324.5), (470, 322), (490, 318), (508, 315)])
SB = np.r_[SB[:3], [drop(q) for q in ((1112, 141), (1080, 141), (1040, 140), (1003, 137.5))]]
both((RR, 'side', 'top'), line, 'seam_boot', SB, corners=(2,))
LP = tr(RR, [(420, 320), (447, 326), (470, 334), (490, 342), (510, 348), (530, 351), (560, 350)])
LP = np.r_[[[1151, 0, LP[0, 2]-3], [1149, 50, LP[0, 2]-2.6], [1143, 90, LP[0, 2]-1.4]], LP]
import ducktail as DT          # not in the renders, asked for by Fran
UN = lambda q: np.array([(a*250, b*250, H-c*250) for a, b, c in q]); DR = DT.LID+DT.SIDE_; NT = len(DT.STEP)-1
TIP_, BASE_, FROM_ = (UN([r[i] for r in DR]) for i in (NT, -1, 0)); C0 = UN(DR[0])
# It stands above the outline of the body, so it is drawn over it, like the mirrors
FT['side'].append({'id': 'ducktail', 'mat': 'body', 'd': poly([(q[0], q[2]) for q in C0])})
FT[RR].append({'id': 'ducktail', 'mat': 'body', 'd': poly([(q[1], q[2]) for q in [*TIP_, *BASE_[::-1]]]), 'sym': True})
both((RR, 'side', 'top'), line, 'ducktail_edge', TIP_, kind='crease')
LG = tr(RR, [(340, 436), (400, 441), (440, 443), (470, 446), (482, 450), (490, 460), (500, 480), (508, 500), (514, 520), (513, 531), (504, 536.5), (478, 539)])
LG = np.r_[[[1173, 0, LG[0, 2]], [1172, 40, LG[0, 2]]], LG]; LG[2:4, 2] = LG[0, 2]
both((RR, 'side'), line, 'tail_ledge', LG, kind='ledge')
line(RR, 'plate_recess', 'M0 200H60Q68 200 70 206L80 227', kind='ledge', width=.8)
CT = np.r_[np.array([(405, 219.5, 161.5), (441, 222, 158.6), (497, 226, 155)]), tr(RR, [(940, 373), (886, 369.5)])]; both(('side',), line, 'character', CT, kind='crease', width=1.2)
CL = np.r_[np.array([(462, 229, 262.3), (497, 231, 262.7)]), tr(RR, [ (960, 510), (900, 514), (860, 515), (838, 513)])]; both(('side',), line, 'sill', CL, kind='crease', width=1.2)
both(('side',), line, 'vent_lip', outer, kind='crease', width=.9)
BL = np.array([[float(s)*250, 0, H-float(sk.edge(s))*250] for s in np.linspace(.5, 4.3, 12)]); line('side', 'belt', pth(BL, 'side'), draw=False)
NL = tr(FR, [(445, 469.5), (480, 470), (505, 465), (530, 457), (560, 449), (600, 441)]); both((FR, 'side'), line, 'nose_crease', NL, kind='crease', width=.9)
line('side', 'handle', pth(tr(RR, [(855, 369), (857, 364), (866, 362.5), (880, 364), (886, 370), (884, 376), (875, 379), (862, 377)]), 'side', True), width=.7)
def arch(cx, r, y=BOT+4):
    a0 = np.arccos(min(1, (y-HUB)/r)) if r > y-HUB else 0
    t = np.linspace(-np.pi*1.09, np.pi*.09, 17); P = [(cx+r*np.cos(u), HUB+r*np.sin(u)) for u in t]
    return [(P[0][0], y)]+P+[(P[-1][0], y)]
for n, cx in (('front', AF), ('rear', AR)):
    CUT.append({'id': f'arch_{n}', 'd': M.path(arch(cx, 91), True, (0, 18))}); q = arch(cx, 100.5)
    line('side', f'arch_lip_{n}', M.path(q[1:-1]), kind='crease', width=.9)
line('side', 'fuel_cap', ell(1003, 133, 10.5), width=.8)
fc = [[s, 0, 0] for s in (0,)]; 
# ---- parts outside the skin ------------------------------------------------
MR = P['mirror_tip']; mx, my, ms = 233, 88, 577
rx = [(206, 88), (208, 80), (216, 75.5), (228, 74), (243, 76), (255, 81), (260, 88), (257, 95), (246, 100), (230, 102), (214, 99)]
for v in (FR, RR):
    BE[v].append({'id': 'tyre', 'mat': 'tyre', 'd': (lambda a, b: f'M{a} 235H{b}V{r1(H-8)}Q{b} {r1(H)} {b-8} {r1(H)}H{a+8}Q{a} {r1(H)} {a} {r1(H-8)}Z')(*((171, 232) if v == FR else (163, 238))), 'sym': True})
    FT[v] += [{'id': 'mirror_foot', 'mat': 'jet', 'd': poly([(196, 120), (206, 104), (216, 97), (226, 99), (214, 108), (208, 121)]), 'sym': True},
              {'id': 'mirror', 'mat': 'body', 'd': M.path(rx, True), 'sym': True}]
FT[FR].append({'id': 'mirror_light', 'mat': 'bodylight', 'd': M.path([(214, 82), (226, 77.5), (244, 79.5), (250, 83), (232, 82)], True), 'sym': True})
FT[RR].append({'id': 'mirror_glass', 'mat': 'glaze', 'd': M.path([(210, 88), (213, 81), (226, 78), (243, 80), (251, 87), (246, 95), (230, 98), (215, 95)], True), 'sym': True})
FT['side'] += [{'id': 'mirror_foot', 'mat': 'jet', 'd': poly([(556, 121), (566, 100), (580, 98), (576, 110), (570, 121)])},
               {'id': 'mirror', 'mat': 'body', 'd': M.path([(556, 90), (560, 80), (571, 74.5), (585, 75), (594, 80), (595, 95), (586, 101), (570, 102), (559, 98)], True)},
               {'id': 'mirror_light', 'mat': 'bodylight', 'd': M.path([(562, 84), (570, 78.5), (584, 78.5), (574, 82)], True)}]
FT['top'] += [{'id': 'mirror_foot', 'mat': 'jet', 'd': poly([(552, 200), (566, 200), (582, 220), (570, 222)]), 'sym': True},
              {'id': 'mirror', 'mat': 'body', 'd': M.path([(560, 212), (570, 206), (586, 207), (594, 214), (595, 240), (590, 255), (581, 260), (571, 254), (562, 236)], True), 'sym': True}]
# ---- light -------------------------------------------------------------------
exec((HERE/'light.py').read_text())
for v, val in (('side', [[0, 175], [.08, 172], [.27, 188], [.36, 172], [.46, 150], [.6, 128], [.78, 118], [.9, 92], [1, 64]]), (FR, [[0, 190], [.3, 180], [.5, 158], [.68, 128], [.85, 100], [1, 70]]),
               (RR, [[0, 190], [.3, 178], [.45, 158], [.6, 138], [.66, 112], [.85, 95], [1, 70]]), ('top', [[0, 122], [.12, 150], [.5, 164], [.88, 150], [1, 122]])): LT[v].insert(0, val)
# ---- wheel ---------------------------------------------------------------------
R = data['tyre_diameter']/8; rim = R/data['tyre_ratio']
ang = lambda r, a: (r*np.sin(np.radians(a)), -r*np.cos(np.radians(a)))
def bar_(r0, a0, w0, r1_, a1, w1):
    p, q = np.array(ang(r0, a0)), np.array(ang(r1_, a1)); d = (q-p)/np.hypot(*(q-p)); n = np.array([-d[1], d[0]])
    return poly([p+n*w0, q+n*w1, q-n*w1, p-n*w0])
W = [{'id': 'tyre', 'mat': 'tyre', 'd': ell(0, 0, R)}, {'id': 'tyrewall', 'mat': 'tyrewall', 'd': ell(0, 0, R-5)}, {'id': 'bead', 'mat': 'tyre', 'd': ell(0, 0, rim+2.5)},
     {'id': 'rim', 'mat': 'gold', 'd': ell(0, 0, rim)}, {'id': 'rim_in', 'mat': 'gold_d', 'd': ell(0, 0, rim-5)}, {'id': 'barrel', 'mat': 'jet', 'd': ell(0, 0, rim-7)},
     {'id': 'disc', 'mat': 'disc', 'd': ell(0, 0, 45)}, {'id': 'disc_in', 'mat': 'dark', 'd': ell(0, 0, 24)}, {'id': 'caliper', 'mat': 'caliper', 'd': poly([ang(47, 62), ang(48, 80), ang(47, 98), ang(30, 98), ang(29, 80), ang(30, 62)])},
     {'id': 'spoke_side', 'mat': 'gold_d', 'repeat': 6, 'd': bar_(8, 0, 9, 42, 0, 6.6)}, {'id': 'spoke_arm_side_l', 'mat': 'gold_d', 'repeat': 6, 'd': bar_(37, -1, 5, 64, -14.5, 4.4)}, {'id': 'spoke_arm_side_r', 'mat': 'gold_d', 'repeat': 6, 'd': bar_(37, 1, 5, 64, 14.5, 4.4)},
     {'id': 'spoke', 'mat': 'gold', 'repeat': 6, 'd': bar_(8, 0, 7.4, 42, 0, 5)}, {'id': 'spoke_arm_l', 'mat': 'gold', 'repeat': 6, 'd': bar_(37, -1, 3.8, 66, -14.5, 3)}, {'id': 'spoke_arm_r', 'mat': 'gold', 'repeat': 6, 'd': bar_(37, 1, 3.8, 66, 14.5, 3)},
     {'id': 'spoke_light', 'mat': 'gold_l', 'repeat': 6, 'd': bar_(40, -3.5, .9, 65, -15.8, .9)}, {'id': 'hub', 'mat': 'gold', 'd': ell(0, 0, 17.5)}, {'id': 'bolt', 'mat': 'gold_d', 'repeat': 6, 'd': ell(*[r1(z) for z in ang(12.2, 30)], 2.6)},
     {'id': 'cap', 'mat': 'gold_d', 'd': ell(0, 0, 7.4)}, {'id': 'cap_in', 'mat': 'gold_l', 'd': ell(0, 0, 5.4)}]
def bx(ids, v, m=4):
    B = __import__('build'); b = [B.bounds(s['d']) for s in SH[v] if s['id'] in ids]; x0, y0_, x1, y1 = min(q[0] for q in b)-m, min(q[1] for q in b)-m, max(q[2] for q in b)+m, max(q[3] for q in b)+m
    return [r1(x0), r1(y0_), r1(x1-x0), r1(y1-y0_)]
today = '2026-12-24'
dec = lambda v: {'value': v, 'source': 'Fran', 'asked': today}
car = {'name': 'Bosquet Bled', 'year': 2021, 'body': 'coupe2', 'unit_mm': 4, 'fuel_side': 'right', 'colors': 96, 'paint': '#6f7276',
 'dims': {'length': round(LEN*4), 'width': round(WID*8), 'height': round(H*4), 'wheelbase': round(L.wb*K*4), 'front_overhang': round(AF*4), 'rear_overhang': round((LEN-AR)*4),
          'front_track': 1610, 'rear_track': 1600, 'tyre_diameter': data['tyre_diameter'], 'tyre_width': 245, 'rear_tyre_width': 295, 'pillar_b': 40},
 'decisions': {'wheel_flares': dec('none, integrated arch lips on both axles'), 'headlight': dec('modelled hollow, light blocks inside a real recess under a flush clear cover'), 'taillight': dec('painted flush'),
  'modelled': dec('four round exhaust tips, side vent recessed for real, front lip as a thin separate part. Painted: grilles, carbon frames, diffuser with its fins, reflectors'),
  'spoiler': {**dec('fixed ducktail in the body colour, part of the boot lid, about 55 mm high at the centre. Not in the renders, accepted on the model'), 'asked': '2026-12-25'}, 'size': dec('4700 mm long, about 1930 mm wide. Wheelbase and overhangs as measured on the concept renders, rear overhang kept long'),
  'quarter_window': dec('rounded at the back, as in the rear render'), 'calipers': dec('red on all four wheels'), 'fuel_cap': dec('right rear wing'),
  'roof_wheels_interior': dec('black roof and gold wheels with every paint, brown leather interior'), 'paints': dec('metallic grey, metallic dark green, solid white')},
 'volume': {'source': 'read from the skin fitted to both renders, [height, half width] mm', **{n: [[round((sk.F['bottom']+q*(sk.edge(s)-sk.F['bottom']))*1000), round(sk.width(q, s)*1000)] for q in (1, .95, .85, .7, .5, .3, .15, 0)] for n, s in (('front_axle', .9), ('b_pillar', 3.0), ('rear_axle', 3.72))},
  'notes': ['The hood is almost flat across and climbs to the wing crests.', 'The door is hollow behind the front wheel: a crease above and a lit blade below run from the vent and fade towards the rear wheel.', 'The boot lid ends in a lip that sweeps down over the lamps.']},
 'views': {v: {'tone': LT[v][0], 'shapes': SH[v], 'lines': LI[v], 'light': LT[v][1:], 'cut': CUT if v == 'side' else [], 'behind': BE[v], 'front': FT[v]} for v in AX},
 'parts': {'headlight_front': {'from': FR, 'box': bx(['headlight'], FR), 'clip': ['headlight']}, 'headlight_side': {'from': 'side', 'box': bx(['headlight'], 'side'), 'clip': ['headlight']},
           'taillight_rear': {'from': RR, 'box': bx(['taillight'], RR), 'clip': ['taillight']}, 'taillight_side': {'from': 'side', 'box': bx(['taillight'], 'side'), 'clip': ['taillight']},
           'wheel': {'box': [-86, -86, 172, 172], 'shapes': W}},
 'density': {'side': 128, 'top': 128, 'front': 192, 'rear': 192},
 'absent': {'glass_rear': 'Two-door coupe. The fixed quarter glass follows the door glass', 'seam_door_split': 'One door per side, closed by seam_door_rear', 'seam_hatch': 'Separate boot lid under a fixed rear glass, see seam_boot and seam_boot_low'},
 'sources': {'dimensions': 'Two-view camera solve of the concept renders gives the ratios. Absolute size from the 4700 mm length', 'assumptions': 'Width good to about 5 percent, wheelbase to about 3 percent', 'fuel_cap': 'Not visible in either render, its place is a proposal'},
 'materials': {'jet': '#090c10', 'glass': '#1f2a33', 'glaze': '#465662', 'roof': '#101316', 'lens': '#3a444d', 'lens_l': '#8d9aa5', 'led_w': '#f6fcff', 'dark': '#1c2229', 'silver': '#c3cad0', 'graph': '#2b2f34', 'carbon': '#1a1d21', 'edge': '#737a81', 'vent': '#2a3036',
  'red_l': '#ff3426', 'redcell': '#4a0d13', 'redmid': '#7d1219', 'reflex': '#8a1b1e', 'tyre': '#17191b', 'tyrewall': '#26282b', 'disc': '#5c6167', 'caliper': '#b3261c', 'body': '#a6a6a6', 'bodylight': '#e2e2e2', 'gold': '#a98a4c', 'gold_d': '#5f4a24', 'gold_l': '#dcc487'}}
(D/'car.json').write_text(json.dumps(car, indent=1))
print(car['dims'])

from PIL import Image, ImageDraw
ims = []
for v, far, near in ((FR, {'lamp': HL, 'seam_hood': SHo, 'mouth': MO, 'carbon': C1}, {'dlo': D0, 'door_rear': np.array([(s, x_, y) for (s, y) in SRs for x_ in [float(np.interp(y, [100, 112, 121, 142, 260], [189, 212, 222, 231, 233]))]]), 'vent': outer, 'blade': CL, 'character': CT}),
                     (RR, {'taillight': TL, 'carbon': CR[3:], 'exhaust': RS, 'side_reflector': VR, 'reflector': tr(RR, [(343, 515), (415, 524)])}, {'door_front': np.array([(s, x_, y) for (s, y) in SFs[:10] for x_ in [float(np.interp(y, [113, 124, 136, 155, 172, 204, 240, 258, 264], [205, 215, 223, 227, 220, 221, 218, 226, 231]))]])})):
    im = Image.open(D/f'render_{v}.png').convert('RGB').resize((2688, 1512)); d = ImageDraw.Draw(im)
    for k, Q in near.items(): d.line([tuple(q*2) for q in proj(v, Q)], fill=(255, 43, 214), width=3)
    for k, Q in far.items(): d.line([tuple(q*2) for q in proj(v, Q*[1, -1, 1])], fill=(255, 230, 0), width=3)
    ims.append(im.crop((180, 380, 2400, 1340)))
W_ = Image.new('RGB', (2220, 1920)); W_.paste(ims[0], (0, 0)); W_.paste(ims[1], (0, 960)); W_.save(D/'crosscheck.png')
