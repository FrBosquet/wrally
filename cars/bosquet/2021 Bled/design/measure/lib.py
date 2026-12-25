"""Cameras of the two renders, and ways to turn pixels into car coordinates (s aft, x out, y down from the roof, 4 mm units)."""
import json, os, sys
sys.dont_write_bytecode = True
from pathlib import Path
import numpy as np
HERE = Path(__file__).resolve().parent
D = HERE.parent
SKILL = os.environ.get('SKILL') or next(str(p/'.agents/skills/wrally-car-assets/scripts') for p in HERE.parents if (p/'.agents/skills').exists())
sys.path.insert(0, SKILL)
import measure as M
data = json.loads((D/'trace.json').read_text())
sizes = {v: (1344, 756) for v in M.VIEWS}
S = M.Solver(data, sizes)
_c = Path(os.environ.get('TMPDIR', '/tmp'))/'bled_cam.npy'
key = json.dumps([data['points'], data['rims']])
try:
    c = np.load(_c, allow_pickle=True).item(); assert c['key'] == key; p = c['p']
except Exception:
    p = min((S.solve(h) for h in (2.9, 3.4)), key=lambda r: r[0])[1]; np.save(_c, {'key': key, 'p': p}, allow_pickle=True)
L = M.Lift(S, p, data['tyre_diameter'], 4)
K, NOSE, TOP = L.k, L.nose, L.top
P = {k: np.array(L.draw(q)) for k, q in L.X.items()}
C = {k: np.array(L.draw(q)) for k, q in L.centre.items()}
def raw(Q):
    Q = np.atleast_2d(np.asarray(Q, float)); return np.c_[Q[:, 0]/K-NOSE, Q[:, 1]/K, TOP-Q[:, 2]/K]
def proj(v, Q): return S.project(v, L.cams[v], raw(Q))
def ray(v, px):
    o, d = S.ray(v, L.cams[v], px)
    o = np.array([(o[0]+NOSE)*K, o[1]*K, (TOP-o[2])*K]); d = np.array([d[0], d[1], -d[2]]); return o, d/np.linalg.norm(d)
def polyd(q, poly):
    a, b = np.array(poly[:-1], float), np.array(poly[1:], float); d = b-a
    t = np.clip(((q[:, None]-a)*d).sum(-1)/np.maximum((d*d).sum(-1), 1e-9), 0, 1)
    return np.sqrt((((a+t[..., None]*d)-q[:, None])**2).sum(-1)).min(1)
def plane(v, px, axis, val):
    o, d = ray(v, px); return o+d*(val-o[axis])/d[axis]
def match(v, px, v2, poly, far=False, lo=None, hi=None):
    """Point on the ray of px whose image in v2 (mirrored if far) falls on poly. lo, hi: allowed half width."""
    o, d = ray(v, px)
    x = np.linspace(lo, hi, 600); X = o+d*((x-o[1])/d[1])[:, None]
    e = polyd(proj(v2, X*[1, -1 if far else 1, 1]), poly); i = e.argmin()
    return np.r_[X[i], e[i]]
