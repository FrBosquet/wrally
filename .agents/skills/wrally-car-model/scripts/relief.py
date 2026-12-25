"""Paint seams and style lines on the textures by real distance on the car surface.

Every texel knows its point on the car. The shade depends on the distance in metres from that point to the
line, so a line keeps its width on sloped panels and continues from one part or texture to the next.
Points are (s aft, x out, z up).
"""
import bpy
import numpy as np

REACH = .045
FALL = np.array([.45, .5, -.74])/np.linalg.norm([.45, .5, -.74])    # away from the light
smooth = lambda a, b, x: (lambda t: t*t*(3-2*t))(np.clip((x-a)/(b-a), 0, 1))


class Sheet:
    """One texture with the surface point and the texel steps of every texel."""
    def __init__(self, path, polys):
        self.path, self.img = path, bpy.data.images.load(str(path))
        self.w, self.h = w, h = self.img.size
        px = np.empty(w*h*4, np.float32)
        self.img.pixels.foreach_get(px)
        self.px = px.reshape(h, w, 4)
        self.P, self.J, best = np.full((h, w, 3), 99.), np.zeros((h, w, 2, 3)), np.full((h, w), 2.)
        for P, uv in polys:
            for k in range(1, len(P)-1):
                p, t = np.array([P[0], P[k], P[k+1]]), np.array([uv[0], uv[k], uv[k+1]])*(w, h)-.5
                M = np.array([t[1]-t[0], t[2]-t[0]])
                if abs(np.linalg.det(M)) < 1e-4:
                    continue
                J = np.linalg.inv(M) @ np.array([p[1]-p[0], p[2]-p[0]])
                lo = np.maximum(np.floor(t.min(0)-2), 0).astype(int)
                hi = np.minimum(np.ceil(t.max(0)+3), (w, h)).astype(int)
                if (hi <= lo).any():
                    continue
                X, Y = np.meshgrid(np.arange(lo[0], hi[0]), np.arange(lo[1], hi[1]))
                turn, out = np.sign(np.linalg.det(M)), np.zeros(X.shape)
                for a, b in ((0, 1), (1, 2), (2, 0)):       # texels outside the triangle, up to 2 texels away
                    e = t[b]-t[a]
                    out = np.maximum(out, -turn*(e[0]*(Y-t[a][1])-e[1]*(X-t[a][0]))/max(1e-9, np.hypot(*e)))
                box = (slice(lo[1], hi[1]), slice(lo[0], hi[0]))
                m = out < best[box]
                best[box][m] = out[m]
                self.P[box][m] = (p[0]+(X-t[0][0])[..., None]*J[0]+(Y-t[0][1])[..., None]*J[1])[m]
                self.J[box][m] = J

    def nearest(self, segs):
        """Distance, direction, texel size across the line, weight and width of the nearest segment."""
        P = self.P.reshape(-1, 3)
        n = len(P)
        D, U, Z, W, K = np.full(n, 9.), np.zeros((n, 3)), np.ones(n), np.zeros(n), np.ones(n)
        J = self.J.reshape(n, 2, 3)
        for a, b, wa, wb, k in segs:
            m = np.flatnonzero(((P > np.minimum(a, b)-REACH) & (P < np.maximum(a, b)+REACH)).all(1))
            if not len(m):
                continue
            t = b-a
            q = np.clip((P[m]-a) @ t/max(1e-12, t @ t), 0, 1)
            v = P[m]-a-q[:, None]*t
            d = np.linalg.norm(v, axis=1)
            c = d < D[m]
            m, q, v, d = m[c], q[c], v[c], d[c]
            D[m], U[m], W[m], K[m] = d, v/np.maximum(d, 1e-9)[:, None], wa+(wb-wa)*q, k
            t = t/max(1e-9, np.linalg.norm(t))
            across = J[m]-(J[m] @ t)[..., None]*t
            Z[m] = np.linalg.norm(across, axis=2).max(1)
        return [x.reshape(self.h, self.w, *x.shape[1:]) for x in (D, U, Z, W, K)]

    def paint(self, seams, creases, ledges, lamp=False, depth=1):
        """Shade the texture. Returns how much of each texel is the open gap of a seam, from 0 to 1."""
        f, gap = np.ones((self.h, self.w)), np.zeros((self.h, self.w))
        for kind, segs in (('crease', creases), ('ledge', ledges), ('seam', seams)):
            if not segs:
                continue
            d, u, size, weight, k = self.nearest(segs)
            low, d, near = u @ FALL, d/k, d < 1
            if kind == 'seam':
                # paint darkens towards the gap, a near black core, then a lit band on the far lip
                half = np.clip(.5*size, .0025, .006)
                core = np.clip((half-d)/size+.5, 0, 1)
                g = 1-np.exp(-np.maximum(d-half, 0)/.008)*(.2-.1*low)*depth
                g *= 1+.11*depth*np.clip(low*1.4, 0, 1)*smooth(.003, .007, d)*(1-smooth(.012, .03, d))
                if lamp:                            # bright inner rim of a lens
                    g *= 1+.5*smooth(.007, .01, d)*(1-smooth(.014, .02, d))
                g = g*(1-core)+(.52-.14*depth)*core
                gap = np.where(near, core*weight, gap)
            else:
                way = low if kind == 'ledge' else -low
                lit = smooth(-1.2, 1.2, d*np.sign(way)/np.maximum(size, .008))
                up = .15*depth*lit*(1-smooth(.006, .036, d))
                down = .2*depth*(1-lit)*np.exp(-d/.014)
                g = 1+(up-down)*np.clip(np.abs(way)*1.6, 0, 1)
            f = np.where(near, f*(1+(g-1)*weight), f)
        self.px[..., :3] = np.clip(self.px[..., :3]*f[..., None], 0, 1)
        self.img.pixels.foreach_set(self.px.ravel())
        self.img.filepath_raw, self.img.file_format = str(self.path), 'PNG'
        self.img.save()
        bpy.data.images.remove(self.img)
        return gap


def save_gap(path, gap):
    """Keep the gaps beside the texture. car_paint.py passes them to the game, which takes the shine out of them."""
    im = bpy.data.images.new(path.stem, gap.shape[1], gap.shape[0])
    im.pixels.foreach_set(np.dstack([gap, gap, gap, np.ones_like(gap)]).astype(np.float32).ravel())
    im.filepath_raw, im.file_format = str(path), 'PNG'
    im.save()
    bpy.data.images.remove(im)


def seams(owners, step=.03, tol=.004, unseen=(), look=None):
    """Border edges of one part that run along the border of another, even when their corners do not match.
    unseen lists joints the design does not show, as [part, other part, side box or null]."""
    quiet = lambda a, b, m: any({p, q} == {a, b} and (not box or (lambda c: box[0] <= c[0] <= box[2] and box[1] <= c[1] <= box[3])(look(m))) for p, q, box in unseen)
    A, B, who = [], [], []
    for (a, b), own in owners.items():
        parts = [o[0] for o in own]
        for part, mat in own:
            if parts.count(part) == 1 and mat not in ('glass', 'trim', 'frame', 'cowl'):
                a_, b_ = np.array(a), np.array(b)
                n = max(1, int(np.ceil(np.linalg.norm(b_-a_)/step)))
                for k in range(n):
                    A.append(a_+(b_-a_)*k/n)
                    B.append(a_+(b_-a_)*(k+1)/n)
                    who.append(part)
    A, B, who = np.array(A), np.array(B), np.array(who)
    T, out = B-A, []
    for a, b, w in zip(A, B, who):
        m = (a+b)/2
        q = np.clip(((m-A)*T).sum(1)/np.maximum((T*T).sum(1), 1e-12), 0, 1)
        d = np.linalg.norm(A+T*q[:, None]-m, axis=1)
        along = np.abs(T @ (b-a)) > .8*np.linalg.norm(T, axis=1)*np.linalg.norm(b-a)
        if any(not quiet(w, o, m) for o in set(who[(d < tol) & (who != w) & along])):
            out.append((a, b, 1, 1, 1))
    return out


def trace(sheet, pts, to_uv):
    """Drawn curve to runs of surface points."""
    runs, run = [], []
    for p in pts:
        x, y = (np.array(to_uv(p))*(sheet.w, sheet.h)).astype(int)
        q = sheet.P[y, x] if 0 <= x < sheet.w and 0 <= y < sheet.h else None
        if q is None or q[0] > 50 or (run and np.linalg.norm(q-run[-1]) > .12):
            if len(run) > 1:
                runs.append(run)
            run = [q] if q is not None and q[0] < 50 else []
        else:
            run.append(q)
    return runs+([run] if len(run) > 1 else [])


def connect(lines, seams, gap=.07, fade=.12):
    """Join loose ends to the nearest line. An end with nothing near fades out instead of stopping dead."""
    segs = {}
    for i, l in enumerate(lines):
        segs[i] = [(a, b) for a, b in zip(l['P'], l['P'][1:])]
    out = []
    for i, l in enumerate(lines):
        P, ends = list(l['P']), []
        closed = np.linalg.norm(P[0]-P[-1]) < .012
        for e in (0, -1):
            p, best = P[e], (gap, None)
            go = p-(P[1] if e == 0 else P[-2])
            go = go/max(1e-9, np.linalg.norm(go))
            for a, b in [q for j, s in segs.items() if j != i for q in s]+[(s[0], s[1]) for s in seams]:
                t = b-a
                q = a+np.clip((p-a) @ t/max(1e-12, t @ t), 0, 1)*t
                d = np.linalg.norm(p-q)
                # only straight on: a line that would have to turn keeps its own end
                if d < best[0] and p[1] > .02 and (d < .008 or (q-p) @ go > .75*d):
                    best = (d, q)
            ends.append(closed or p[1] < .02 or best[1] is not None)
            if best[1] is not None and not closed:
                P = [best[1]]+P if e == 0 else P+[best[1]]
        s = np.concatenate([[0], np.cumsum([np.linalg.norm(b-a) for a, b in zip(P, P[1:])])])
        w = np.ones(len(P))
        if not ends[0]:
            w = np.minimum(w, s/fade)
        if not ends[1]:
            w = np.minimum(w, (s[-1]-s)/fade)
        w = np.clip(w, 0, 1)
        out.append({**l, 'segs': [(a, b, u, v, l['width']) for a, b, u, v in zip(P, P[1:], w, w[1:])]})
    return out
