"""Duck tail asked for by Fran on 2026-12-24. It is not in the renders: it grows out of the boot lid and fades on the wings."""
import numpy as np
import skinhit as K
Vm, H = K.V/250, K.H/250
DECK = np.isin(K.G, ['shoulder', 'roof']); BACK = np.isin(K.G, ['shoulder', 'lower'])

def ray(keep, i, j, p, q):
    """Points of the skin over the drawing point (p, q) of the axes i, j."""
    T = Vm[keep]; a, b, c = T[:, 0][:, [i, j]], T[:, 1][:, [i, j]], T[:, 2][:, [i, j]]
    d = (b[:, 0]-a[:, 0])*(c[:, 1]-a[:, 1])-(c[:, 0]-a[:, 0])*(b[:, 1]-a[:, 1])
    with np.errstate(all='ignore'):
        u = ((p-a[:, 0])*(c[:, 1]-a[:, 1])-(c[:, 0]-a[:, 0])*(q-a[:, 1]))/d; v = ((b[:, 0]-a[:, 0])*(q-a[:, 1])-(p-a[:, 0])*(b[:, 1]-a[:, 1]))/d
    ok = (u > -1e-6) & (v > -1e-6) & (u+v < 1+1e-6) & (abs(d) > 1e-9)
    return T[ok, 0]+u[ok, None]*(T[ok, 1]-T[ok, 0])+v[ok, None]*(T[ok, 2]-T[ok, 0])

def deck(s, x):
    q = ray(DECK, 0, 1, s, x); return None if not len(q) else H-q[:, 2].min()

def back(x, z): return ray(BACK, 1, 2, x, H-z)[:, 0].max()

def rim(x):
    """Last station of the deck at a half width."""
    T = Vm[K.G == 'shoulder']; out = []
    for t in T:
        for a, b in zip(t, np.roll(t, -1, 0)):
            if (a[1]-x)*(b[1]-x) <= 0 and a[1] != b[1]: out.append(a[0]+(b[0]-a[0])*(x-a[1])/(b[1]-a[1]))
    return max(out)

RISE = [[0, .055], [.3, .055], [.45, .051], [.5625, .041], [.61, .025], [.66, .008], [.71, .0]]
LONG = [[0, .235], [.45, .215], [.5625, .185], [.71, .13]]
STEP = [0, .35, .65, .87, 1]
def row(x):
    """One section at a half width: deck, sweep, tip, lip and rear face down to the tail panel, as (s, x, z) in metres."""
    up, long = np.interp(x, *zip(*RISE)), np.interp(x, *zip(*LONG)); e = rim(x)-.002; k = up/.055; aft = .03*k
    out = []
    for t in STEP:
        s = e-long+t*long; out.append([s+aft*t**2, x, deck(s, x)-.0012*(1-t)**4+up*t**1.8])
    tip = out[-1]; zb = deck(e, x)-.006-.034*k; sb = back(x, zb)-.0015
    low = [tip[0]+.0015*k, x, tip[2]-.007*k]
    mid = [sb+(low[0]-sb)*.36, x, (low[2]+zb)/2]
    return [[round(float(c), 4) for c in p] for p in (*out, low, mid, [sb, x, zb])]
LID = [row(x) for x in (0, .14, .28, .4, .48, .53, .5625)]
SIDE_ = [row(x) for x in (.5655, .595, .63, .67, .71)]
if __name__ == '__main__':
    for r in LID+SIDE_: print(r[0], r[len(STEP)-1], r[-1])
