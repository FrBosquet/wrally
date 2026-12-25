# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy", "scipy"]
# ///
"""Measure a car from its front and rear three-quarter renders and lift traced outlines to the square views.

    uv run measure.py <design-dir>            solve, lift, write trace_check.png
    uv run measure.py <design-dir> --grid front 90 300 520 380 4 out.png     enlarged crop with pixel coordinates

Reads design/trace.json, writes design/measured.json. Needs ImageMagick 7, and sips (macOS) or rsvg-convert.
Inside, the unit is one rim radius: s runs aft from the front axle, x outwards from the centre, z up from the hubs.
Results are in drawing units, in the axes of car.json.
"""
import json, shutil, subprocess, sys, tempfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
from scipy.interpolate import RBFInterpolator
from scipy.optimize import brentq, least_squares
from scipy.spatial.transform import Rotation

np.seterr(all='ignore')
STARTS = (2.4, 2.9, 3.4, 3.9)      # half widths, in rim radii, the solver starts from
VIEWS = ('front', 'rear')
TURN = np.linspace(0, 2*np.pi, 121)[:-1]


class Solver:
    def __init__(self, data, sizes):
        self.data, self.sizes = data, sizes
        self.sign = {v: -1. if self.mid(v, 'front')[0] < self.mid(v, 'rear')[0] else 1. for v in VIEWS}
        self.names = list(data['points'])
        self.obs = {v: [] for v in VIEWS}
        for i, k in enumerate(self.names):
            for key, px in data['points'][k].items():
                v, _, far = key.partition('_')
                if v in VIEWS:
                    self.obs[v].append((i, -1. if far else 1., px[0], px[1], px[2] if len(px) > 2 else 1.))
        self.arr = {v: np.array(o, float).reshape(-1, 5) for v, o in self.obs.items()}

    def mid(self, v, wheel):
        l, r, t, b = self.data['rims'][v][wheel]
        return (l+r)/2, (t+b)/2

    def project(self, v, cam, X):
        X = np.atleast_2d(X)*[1, self.sign[v], 1]
        q = X@Rotation.from_rotvec(cam[1:4]).as_matrix().T+cam[4:7]
        w, h = self.sizes[v]
        return np.c_[w/2, h/2]+np.exp(cam[0])*q[:, :2]/q[:, 2:]

    def ray(self, v, cam, px):
        R, m = Rotation.from_rotvec(cam[1:4]).as_matrix(), np.array([1, self.sign[v], 1])
        w, h = self.sizes[v]
        f = np.exp(cam[0])
        return -R.T@cam[4:7]*m, R.T@[(px[0]-w/2)/f, (px[1]-h/2)/f, 1]*m

    def rims(self, v, cam, wb, tf, tr):
        out = []
        for wheel, s, t in (('front', 0, tf), ('rear', wb, tr)):
            q = self.project(v, cam, np.c_[s+np.cos(TURN), np.full(120, t), np.sin(TURN)])
            l, r, top, b = self.data['rims'][v][wheel]
            dl, dr = q[:, 0].min()-l, q[:, 0].max()-r
            if [v, wheel] in self.data.get('steered', []):     # a turned wheel looks wider or narrower, only its middle counts
                dl = dr = (dl+dr)/2
            out += [dl, dr, q[:, 1].min()-top, q[:, 1].max()-b]
        return np.array(out)

    def first_camera(self, v, half, wb=9.6):
        """Rough camera from the size and place of the two rims alone, then a fit to their outlines."""
        w, h = self.sizes[v]
        f, best = 1.7*w, None
        C = []
        for wheel in ('front', 'rear'):
            l, r, t, b = self.data['rims'][v][wheel]
            z = 2*f/(b-t)
            C.append(np.array([((l+r)/2-w/2)*z/f, ((t+b)/2-h/2)*z/f, z]))
        ax = C[1]-C[0]
        ax /= np.linalg.norm(ax)
        for pitch in (.1, .25, .4):
            up = np.array([0, -1, -pitch])
            up -= up@ax*ax
            up /= np.linalg.norm(up)
            # Rows of a proper rotation: car axes seen from the camera, with x mirrored when the nose points left.
            side = np.cross(up, ax)
            R = np.c_[ax, side, up]
            t = C[0]-R@[0, self.sign[v]*half, 0]
            p = np.r_[np.log(f), Rotation.from_matrix(R).as_rotvec(), t]
            g = least_squares(lambda q: self.rims(v, q, wb, half, half), p, max_nfev=80)
            if best is None or g.cost < best.cost:
                best = g
        return best.x

    def first_points(self, cams):
        """Point closest to all its rays, each far ray mirrored to the near flank."""
        out = []
        for i in range(len(self.names)):
            A, b = np.eye(3)*1e-6, np.zeros(3)
            for v in VIEWS:
                for n, side, x, y, _ in self.obs[v]:
                    if n == i:
                        o, d = self.ray(v, cams[v], (x, y))
                        o, d = o*[1, side, 1], d*[1, side, 1]
                        d = d/np.linalg.norm(d)
                        M = np.eye(3)-np.outer(d, d)
                        A, b = A+M, b+M@o
            out.append(np.linalg.solve(A, b))
        return np.array(out)

    def split(self, p):
        return {'front': p[:7], 'rear': p[7:14]}, p[14], p[15], p[16], p[17:].reshape(-1, 3)

    def errors(self, p):
        cams, wb, tf, tr, X = self.split(p)
        return {v: self.project(v, cams[v], X[self.arr[v][:, 0].astype(int)]*np.c_[np.ones(len(self.arr[v])), self.arr[v][:, 1], np.ones(len(self.arr[v]))]) -
                self.arr[v][:, 2:4] for v in VIEWS}

    def residual(self, p):
        cams, wb, tf, tr, _ = self.split(p)
        e = self.errors(p)
        held = self.data.get('hold', {}).get('wheelbase')      # in rim radii, when the renders leave it loose
        return np.concatenate([self.rims(v, cams[v], wb, tf, tr)*.6 for v in VIEWS]+[(e[v]*self.arr[v][:, 4:]).ravel() for v in VIEWS]+([[(wb-held)*300]] if held else []))

    def solve(self, half):
        cams = {v: self.first_camera(v, half) for v in VIEWS}
        p = np.r_[cams['front'], cams['rear'], 9.6, half, half, self.first_points(cams).ravel()]
        s = least_squares(self.residual, p, loss='soft_l1', f_scale=2, x_scale='jac', max_nfev=200)
        return s.cost, s.x


def start(args):
    data, sizes, half = args
    try:
        return Solver(data, sizes).solve(half)
    except (ValueError, np.linalg.LinAlgError):
        return np.inf, None


def linked(data):
    """Points seen on both sides in one render and also in the other. They tie the flank to the centre plane."""
    return [k for k, o in data['points'].items() if any(v in o and v+'_far' in o for v in VIEWS) and all(v in o for v in VIEWS)]


def settle(data, sizes):
    """Best solution, and whether starts from different widths agree on it."""
    if not linked(data):
        sys.exit('ERROR no linked point. Mark one feature on both sides of a render and on the other render too, for example a mirror tip')
    with ProcessPoolExecutor(4) as pool:
        runs = [r for r in pool.map(start, [(data, sizes, h) for h in STARTS]) if r[1] is not None and r[1][14] > 0 and r[1][15] > 0]
    if not runs:
        sys.exit('ERROR no valid solution, check the rims and the points')
    runs.sort(key=lambda r: r[0])
    good = [r for r in runs if r[0] <= runs[0][0]*1.05+.5]
    spread = max(abs(r[1][15]/runs[0][1][15]-1) for r in good)
    return runs[0][1], len(good), spread


class Lift:
    """From render pixels to the car, through smooth surfaces that pass by the solved points."""
    def __init__(self, solver, p, tyre, unit, height=None):
        self.S, self.data = solver, solver.data
        self.cams, self.wb, self.tf, self.tr, X = solver.split(p)
        self.X = dict(zip(solver.names, X))
        self.k = tyre/2/self.data['tyre_ratio']/unit          # drawing units per rim radius
        self.hub = tyre/2/unit
        self.centre = {k: self.plane(o['view'], o['px'], 0) for k, o in self.data.get('centre', {}).items()}
        self.nose = -min([q[0] for q in self.centre.values()]+[q[0] for q in self.X.values()])
        self.tail = max([q[0] for q in self.centre.values()]+[q[0] for q in self.X.values()])
        self.surfaces = {k: self.surface(o) for k, o in self.data.get('surfaces', {}).items()}
        roof = self.data.get('roof', [])
        self.top = float(np.mean([self.plane(o['view'], o['px'], 0)[2] for o in roof])) if roof else max(q[2] for q in self.X.values())

    def plane(self, v, px, x):
        o, d = self.S.ray(v, self.cams[v], px)
        return o+d*(x-o[1])/d[1]

    def surface(self, o):
        ax = 'sxz'.index(o['axis'])
        A = np.array([self.X[k] if k in self.X else self.centre[k] for k in o['through']]+o.get('extra', []))
        if ax != 1:
            A = np.r_[A, A*[1, -1, 1]]
        A = A[np.unique(A.round(3), axis=0, return_index=True)[1]]
        rest = [i for i in range(3) if i != ax]
        f = RBFInterpolator(A[:, rest], A[:, ax], kernel='thin_plate_spline' if len(A) > 5 else 'linear', smoothing=.02)
        return lambda Q: Q[:, ax]-f(Q[:, rest])

    def hit(self, v, px, f):
        o, d = self.S.ray(v, self.cams[v], px)
        d = d/np.linalg.norm(d)
        n = np.linalg.norm(o-[self.wb/2, 0, 1])
        t = np.linspace(n-self.wb, n+self.wb, 97)
        g = f(o+d*t[:, None])
        for a, b, m, k in zip(t, t[1:], g, g[1:]):
            if m*k < 0:
                q = o+d*brentq(lambda u: f((o+d*u)[None])[0], a, b)
                # A surface runs on past the car, so a crossing out there is not the traced part.
                if -self.nose-.4 < q[0] < self.tail+.4 and abs(q[1]) < max(self.tf, self.tr)*1.25:
                    return q
        return None

    def draw(self, q):
        """Side x, half width and side y, as in car.json."""
        return [round(float(z), 1) for z in ((q[0]+self.nose)*self.k, q[1]*self.k, (self.top-q[2])*self.k)]


def arch(L, o, lifted):
    """Height of a line that crosses the centre. It passes by a tie point seen on both sides, and its plan is even.

    The depth at the centre is a guess otherwise, and a wrong guess pinches the line up or down.
    Marks further out than the tie are left out, the line may turn a corner there.
    """
    tie, S, v = L.X[o['tie']], L.S, o['view']
    x, rows = np.linspace(-abs(tie[1])*1.3, abs(tie[1])*1.3, 241), []
    px = np.array([q for q, X in zip(o['px'], lifted) if X is not None and abs(X[1]) < abs(tie[1])*1.1], float)
    if len(px) < 3:
        return None
    u = (x/tie[1])**2
    for rise in np.arange(-50, 51, 5)/L.k/4:
        best = np.inf
        for bulge in np.linspace(0, .7, 36):
            s = tie[0]+(bulge if v == 'rear' else -bulge)*(1-u)
            q = S.project(v, L.cams[v], np.c_[s, x, tie[2]+rise*(1-u)])
            best = min(best, np.sqrt(np.mean([np.min(((q-p)**2).sum(1)) for p in px])))
        rows.append((rise*L.k*4, best))
    low = min(r[1] for r in rows)
    ok = [r[0] for r in rows if r[1] < low+.5]
    flat = next(r[1] for r in rows if abs(r[0]) < 1e-6)
    return {'mm': [round(min(ok)), round(max(ok))], 'level_error': round(float(flat), 2), 'best_error': round(float(low), 2)}


def path(P, closed=False, corners=()):
    """Smooth curve through the points, sharp at the listed corners, in the commands car.json accepts."""
    P, n = np.array(P, float), len(P)
    at = lambda i: P[i % n] if closed else P[min(max(i, 0), n-1)]
    lean = lambda i: np.zeros(2) if i % n in corners else (at(i+1)-at(i-1))/6
    d = 'M%g %g' % tuple(P[0])
    for i in range(n if closed else n-1):
        d += 'C%g %g %g %g %g %g' % tuple(np.r_[at(i)+lean(i), at(i+1)-lean(i+1), at(i+1)].round(1))
    return d+('Z' if closed else '')


def raster(svg, out):
    run = ['sips', '-s', 'format', 'png', svg, '--out', out] if shutil.which('sips') else ['rsvg-convert', svg, '-o', out]
    subprocess.run([str(a) for a in run], check=True, capture_output=True)


def picture(L, lifted, root, sizes, out):
    """Magenta: traced on the other render. Yellow: traced on this one and mirrored to the far side."""
    with tempfile.TemporaryDirectory() as t:
        made = []
        for v in VIEWS:
            body = ''
            for k, o in L.data['traces'].items():
                Q = [q for q in lifted[k] if q is not None]
                side = L.data['surfaces'][o['surface']]['axis'] == 'x'
                if len(Q) < 2 or side == (o['view'] == v):
                    continue
                q = L.S.project(v, L.cams[v], np.array(Q)*(1 if side else [1, -1, 1]))
                body += f'<path d="M{"L".join(f"{a:.1f} {b:.1f}" for a, b in q)}{"Z" if o.get("closed") else ""}" fill="none" stroke="{"#ff2bd6" if side else "#ffe600"}" stroke-width="{sizes[v][0]/800:.1f}"/>'
            s = Path(t)/f'{v}.svg'
            s.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{sizes[v][0]}" height="{sizes[v][1]}">{body}</svg>')
            raster(s, s.with_suffix('.png'))
            subprocess.run(['magick', str(root/L.data['images'][v]), str(s.with_suffix('.png')), '-composite', f'{t}/{v}_on.png'], check=True)
            made.append(f'{t}/{v}_on.png')
        subprocess.run(['magick', *made, '+append', str(out)], check=True)


def size(image):
    return tuple(int(n) for n in subprocess.run(['magick', 'identify', '-format', '%w %h', str(image)], check=True, capture_output=True, text=True).stdout.split())


def grid(image, x, y, w, h, k, out):
    """Enlarged crop with a line every 20 pixels of the original image, labelled every 40."""
    a = []
    for i in range((x//20+1)*20, x+w, 20):
        a += ['-draw', f'line {(i-x)*k},0 {(i-x)*k},{h*k}'] + (['-draw', f"text {(i-x)*k+2},12 '{i}'"] if i % 40 == 0 else [])
    for j in range((y//20+1)*20, y+h, 20):
        a += ['-draw', f'line 0,{(j-y)*k} {w*k},{(j-y)*k}'] + (['-draw', f"text 2,{(j-y)*k-2} '{j}'"] if j % 40 == 0 else [])
    font = '/System/Library/Fonts/Helvetica.ttc'
    subprocess.run(['magick', str(image), '-crop', f'{w}x{h}+{x}+{y}', '+repage', '-resize', f'{k*100}%', '-brightness-contrast', '15x10',
                    *(['-font', font] if Path(font).exists() else []), '-pointsize', '13', '-stroke', 'rgba(255,255,255,0.22)', '-fill', 'yellow', *a, str(out)], check=True)


def main():
    root = Path(sys.argv[1]).resolve()
    data = json.loads((root/'trace.json').read_text())
    if '--grid' in sys.argv:
        v, *n, out = sys.argv[sys.argv.index('--grid')+1:]
        return grid(root/data['images'][v], *map(int, n), out)
    sizes = {v: size(root/data['images'][v]) for v in VIEWS}
    p, agree, spread = settle(data, sizes)
    S = Solver(data, sizes)
    tyre, unit = data['tyre_diameter'], data.get('unit_mm', 4)
    L, e = Lift(S, p, tyre, unit), S.errors(p)
    if agree < 3 or spread > .02:
        print(f'ERROR only {agree} of {len(STARTS)} starts agree, width differs {spread:.0%}. Add linked points')
    worst = {}
    for v in VIEWS:
        for row, d in zip(S.arr[v], e[v]):
            k = S.names[int(row[0])]
            worst[k] = max(worst.get(k, 0), float(np.hypot(*d)))
    limit = 6*sizes['front'][0]/1344
    for k, d in worst.items():
        if d > limit:
            print(f'NOTE point {k} is {d:.0f} px off, check where it was marked')
    lifted = {k: [L.hit(o['view'], q, L.surfaces[o['surface']]) for q in o['px']] for k, o in data.get('traces', {}).items()}
    for k, q in lifted.items():
        if n := sum(z is None for z in q):
            print(f'NOTE trace {k}: {n} pixels miss the surface {data["traces"][k]["surface"]}')
    arches = {k: arch(L, o, lifted[k]) for k, o in data.get('traces', {}).items() if 'tie' in o}
    for k, a in arches.items():
        if a is None or a['best_error'] > limit:
            print(f'ERROR arch {k}: ' + ('fewer than 3 marks between the tie points' if a is None else f'no even line fits, {a["best_error"]} px off. Check the marks and the tie'))
            continue
        print(f'ARCH {k}: the centre is {a["mm"][0]} to {a["mm"][1]} mm above its tie point. Level fits within {a["level_error"]} px, best {a["best_error"]} px')
    for k, q in lifted.items():
        o, xs = data['traces'][k], [z[1] for z in q if z is not None]
        if not o.get('closed') and 'tie' not in o and xs and min(xs) < 0 < max(xs):
            print(f'NOTE trace {k} crosses the centre without a tie, its height there is a guess')
    mm = L.k*unit
    dims = {'length': (L.nose+L.tail)*mm, 'height': L.top*mm+tyre/2, 'wheelbase': L.wb*mm, 'front_overhang': L.nose*mm, 'rear_overhang': (L.tail-L.wb)*mm}
    dims = {k: round(float(d)) for k, d in dims.items()}
    out = {'dims': dims, 'rim_faces_half_track': [round(float(t*mm)) for t in (L.tf, L.tr)], 'hub_y': round(float(L.top*L.k), 1), 'points': {k: L.draw(q) for k, q in L.X.items()},
           'centre': {k: L.draw(q) for k, q in L.centre.items()}, 'traces': {k: [L.draw(z) for z in q if z is not None] for k, q in lifted.items()}, 'arches': arches}
    out['paths'] = {}
    for k, o in data.get('traces', {}).items():
        t, keep = out['traces'][k], [i for i, z in enumerate(lifted[k]) if z is not None]
        if len(t) > 1:
            c = [keep.index(i) for i in o.get('corners', []) if i in keep]
            out['paths'][k] = {v: path([[q[a], q[b]] for q in t], o.get('closed'), c) for v, a, b in (('side', 0, 2), (o['view'], 1, 2), ('top', 0, 1))}
    (root/'measured.json').write_text(json.dumps(out, indent=1))
    if lifted:
        picture(L, lifted, root, sizes, root/'trace_check.png')
    print('DIMS', ' '.join(f'{k} {d}' for k, d in dims.items()))
    print(f'OVERHANG front {L.nose/L.wb:.2f} rear {(L.tail-L.wb)/L.wb:.2f} of the wheelbase')
    print('OK', root/'measured.json')
    sys.exit(1 if agree < 3 or spread > .02 or any(a is None or a['best_error'] > limit for a in arches.values()) else 0)


if __name__ == '__main__':
    main()
