"""Rays from the renders onto the car's own skin, so every traced line lies on the surface that will be modelled."""
import types
from lib import *
def vec():
    m = types.ModuleType('mathutils'); g = types.ModuleType('mathutils.geometry')
    m.Vector = tuple; g.delaunay_2d_cdt = None; sys.modules.setdefault('mathutils', m); sys.modules.setdefault('mathutils.geometry', g)
vec(); sys.path.insert(0, str(Path(SKILL).parents[1]/'wrally-car-model/scripts'))
import skin as SK
F = json.loads((D.parent/'specs/form.json').read_text())
sk = SK.skin(F, None); T = sk.triangles(); H = TOP*K+data['tyre_diameter']/8
U = lambda q: np.c_[np.atleast_2d(q)[:, 0]*250, np.atleast_2d(q)[:, 1]*250, H-np.atleast_2d(q)[:, 2]*250]
V = np.array([U(t['P']) for t in T]); G = np.array([t['grid'] for t in T])
def hit(v, px, far=False, only=None):
    o, d = ray(v, px); m = np.array([1, -1 if far else 1, 1]); W = V*m
    e1, e2 = W[:, 1]-W[:, 0], W[:, 2]-W[:, 0]; h = np.cross(d, e2); a = (e1*h).sum(1)
    with np.errstate(all='ignore'):
        f = 1/a; s = o-W[:, 0]; u = f*(s*h).sum(1); q = np.cross(s, e1); w = f*(q@d); t = f*(e2*q).sum(1)
    ok = (u > -1e-6) & (w > -1e-6) & (u+w < 1+1e-6) & (t > 0) & (abs(a) > 1e-9)
    if only: ok &= np.isin(G, only)
    if not ok.any(): return None
    return (o+d*t[ok].min())*m
def tr(v, pxs, only=None, far=False):
    out = [hit(v, q, far, only) for q in pxs]
    if any(q is None for q in out): print('miss', v, [p for p, q in zip(pxs, out) if q is None])
    return np.array([q for q in out if q is not None])
