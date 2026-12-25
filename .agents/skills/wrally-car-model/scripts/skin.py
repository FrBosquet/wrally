"""Smooth body skin from a few tables, then cuts that never move the surface."""
import math
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt


def curve(table):
    """Monotone cubic through [position, value...] rows. No overshoot, so no ripples between controls."""
    t = np.array(table, float)
    x, Y = t[:, 0], t[:, 1:]
    h, d = np.diff(x), np.diff(Y, axis=0)/np.diff(x)[:, None]
    m = np.zeros_like(Y)
    m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(x)-1):
        a, b = 2*h[i]+h[i-1], h[i]+2*h[i-1]
        with np.errstate(divide='ignore', invalid='ignore'):
            m[i] = np.where(d[i-1]*d[i] > 0, (a+b)/(a/d[i-1]+b/d[i]), 0)

    def f(q):
        q = min(max(q, x[0]), x[-1])
        i = min(int(np.searchsorted(x, q, 'right'))-1, len(x)-2)
        k = (q-x[i])/h[i]
        v = (1+2*k)*(1-k)**2*Y[i]+k*(1-k)**2*h[i]*m[i]+k*k*(3-2*k)*Y[i+1]+k*k*(k-1)*h[i]*m[i+1]
        return float(v[0]) if len(v) == 1 else v
    return f


class Skin:
    """Half of the car as grids of (s, x, z). Neighbouring grids share their edge points."""

    def __init__(self, F, profile):
        self.F, self.profile = F, profile
        self.edge, self.tail, self.nose = curve(F['edge_z']), curve(F['tail_s']), curve(F['nose_s'])
        self.nf, self.nr = curve(F['corner_front']['n']), curve(F['corner_rear']['n'])
        self.sec = [(s['s'], curve(s['x'])) for s in F['sections']]
        self.NC, self.K = F.get('segments', (10, 4))    # per corner, and across the hood and the backlight
        self.grids, self.shade = {}, {}
        self.split = None               # share of the rear corner taken by the rear glass
        self.lower()
        self.upper()

    def width(self, q, s):
        return curve([[p, f(q)] for p, f in self.sec])(s)

    def ring(self, q, n=400):
        """Plan outline of one height, from the nose centre to the tail centre."""
        F, out = self.F, []
        a, b, sn, st = F['corner_front']['s'], F['corner_rear']['s'], self.nose(q), self.tail(q)

        def corner(s0, s1, e, rear=False):
            p = []
            for i in range(n+1):
                t = math.pi/2*i/n
                s = s0+(s1-s0)*(1-math.cos(t)**(2/e))
                p.append((s, self.width(q, s)*math.sin(t)**(2/e)))
            p = np.array(p)
            d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
            at = [k/self.NC for k in range(self.NC+1)]
            if rear:
                if self.split is None:      # measured once, on the top edge
                    self.split = F['deck']['split'] if 'deck' in F else F['boot_split'] if 'boot_split' in F else float(np.interp(F['backlight']['corner'][1]+F['base_inset'], p[:, 1], d))/d[-1]
                g, K = self.split, self.K
                at = [g*k/K for k in range(K)]+[g+(1-g)*k/(self.NC-K) for k in range(self.NC-K+1)]
            return [tuple(np.interp(d[-1]*k, d, p[:, j]) for j in (0, 1)) for k in at]
        front, rear = corner(sn, a, self.nf(q)), corner(st, b, self.nr(q), True)
        flank = [(s, self.width(q, s)) for s in F['flank_columns']]
        return front+flank+rear[::-1]

    def lower(self):
        z0 = self.F['bottom']
        self.ring(1)
        self.grids['lower'] = [[(s, x, z0+q*(self.edge(s)-z0)) for s, x in self.ring(q)] for q in self.F['rows']]

    @staticmethod
    def patch(a, b, c, d):
        """Coons patch. a and b run across, c and d run along, sharing corners."""
        A, B, C, D = (np.array([p[:2] for p in e], float) for e in (a, b, c, d))
        m, n, out = len(C)-1, len(A)-1, []
        for i in range(m+1):
            v, row = i/m, []
            for j in range(n+1):
                u = j/n
                row.append((1-v)*A[j]+v*B[j]+(1-u)*C[i]+u*D[i]-((1-u)*(1-v)*A[0]+u*(1-v)*A[-1]+(1-u)*v*B[0]+u*v*B[-1]))
            out.append(row)
        return out

    def upper(self):
        F, K = self.F, self.K
        E = self.grids['lower'][-1]
        kE = self.NC+1                              # column where the hood meets the pillar base
        # Hood
        (cs, cz), (ks, kx, kz) = F['cowl']['center'], F['cowl']['corner']
        arc = lambda c, k, x, n: [(c+(k-c)*(j/n)**2, x*j/n) for j in range(n+1)]
        cowl = arc(cs, ks, kx, K)
        side = [p[:2] for p in E[K:kE+1]]
        n = len(side)-1
        side_in = side[:-1]+[cowl[-1]]
        s0 = E[0][0]
        center = [(s0+(cs-s0)*(i/n)**1.15, 0) for i in range(n+1)]
        xe = np.array([p[:2] for p in E[:kE+1]])
        zc = self.profile

        def hood_z(s, x):
            u = min(1, x/max(1e-6, np.interp(s, xe[:, 0], xe[:, 1])))
            e = self.edge(s)
            return e+(max(zc(s), e)-e)*(1-u**F['hood_crown'])
        g = self.patch([p[:2] for p in E[:K+1]], cowl, center, side_in)
        hood = [[(s, x, hood_z(s, x)) for s, x in map(tuple, r)] for r in g]
        hood[0] = E[:K+1]
        for i in range(n):
            hood[i][-1] = E[K+i]
        for j, (s, x) in enumerate(cowl):
            hood[-1][j] = (s, x, cz+(kz-cz)*(j/K)**2)
        self.grids['hood'] = hood
        # Shoulder between the body edge and the glasshouse
        last = len(E)-1
        kR = last-K                                 # column of the rear glass corner
        bz, rz = F['backlight']['center'][1], F['backlight']['corner'][2]
        xy = np.array([p[:2] for p in E])

        def inset(c):
            """Body edge moved inwards. The glasshouse stands on this line, so it can never overhang the body."""
            t = xy[min(c+1, last)]-xy[c-1] if c < last else np.array([0, -1.])
            t = t/np.linalg.norm(t)
            return xy[c]+np.array([t[1], -t[0]])*F['base_inset']
        rs, base = inset(kR)[0], []
        for c in range(kE, kR+1):
            s, x = inset(c)
            w0, w1 = max(0, 1-(c-kE)/2), max(0, 1-(kR-c)/4)
            z = self.edge(E[c][0])+F['base_lift']
            base.append((s*(1-w0)+ks*w0, x*(1-w0)+kx*w0, z*(1-w0)*(1-w1)+kz*w0+rz*w1))
        back = [(*inset(c), bz+(rz-bz)*((last-c)/K)**2) for c in range(kR, last+1)]
        back = [(s, x if i < K else 0.0, z) for i, (s, x, z) in enumerate(back)]
        inner = base[:-1]+back
        self.grids['shoulder'] = [E[kE:], inner]
        self.grids['fillet'] = [[E[kE-1], E[kE-1]], [E[kE], inner[0]]]
        # Roof
        rail, zr = curve(F['rail']), F['rail']
        hc, (hs, hx) = F['header']['center'], F['header']['corner']
        qc, (qs, qx) = F['rear_header']['center'], F['rear_header']['corner']
        zc2 = curve(F['roof_z'])

        def roof_z(s, x):
            xr, z = rail(s)
            return z+(zc2(s)-z)*(1-min(1, x/xr)**F['roof_crown'])
        m = len(base)-1
        rs_ = [hs+(qs-hs)*(p[0]-ks)/(rs-ks) for p in base]
        rail_pts = [(s, rail(s)[0]) for s in rs_]
        cen = [(hc+(qc-hc)*(s-hs)/(qs-hs), 0) for s in rs_]
        g = self.patch(arc(hc, hs, hx, K), arc(qc, qs, qx, K), cen, rail_pts)
        roof = [[(s, x, roof_z(s, x)) for s, x in map(tuple, r)] for r in g]
        self.grids['roof'] = roof
        # Glasshouse walls
        B = F['bulge']
        self.grids['windscreen'] = self.loft(hood[-1], roof[0], [B['windscreen']]*K+[(B['windscreen']+B['side'])/2])
        side_b = [B['side']]*(m+1)
        side_b[0], side_b[-1] = (B['windscreen']+B['side'])/2, (B['backlight']+B['side'])/2
        self.grids['side'] = self.loft(base, [r[-1] for r in roof], side_b)
        self.grids['backlight'] = self.loft(back, roof[-1][::-1], [side_b[-1]]+[B['backlight']]*K)
        for g, j in (('windscreen', 0), ('backlight', -1)):     # the centre line stays on the centre plane
            for r in self.grids[g]:
                r[j] = (r[j][0], 0.0, r[j][2])
        # One shared column on each pillar
        for i in range(len(self.grids['side'])):
            for a, b, ia, ib in (('windscreen', 'side', -1, 0), ('side', 'backlight', -1, 0)):
                p = tuple((np.array(self.grids[a][i][ia])+np.array(self.grids[b][i][ib]))/2)
                self.grids[a][i][ia] = self.grids[b][i][ib] = p

    @staticmethod
    def loft(a, b, bulge, rows=(0, .33, .67, 1), low=0):
        """Wall between two edges. low: share of the bulge that sits in the lower third."""
        a, b, out = np.array(a, float), np.array(b, float), []
        for t in rows:
            row = []
            for i in range(len(a)):
                tan = a[min(i+1, len(a)-1)]-a[max(i-1, 0)]
                n = np.cross(b[i]-a[i], tan)
                n /= np.linalg.norm(n)
                mid = (a[i]+b[i])/2-np.array([2.9, 0, .9])
                if n @ mid < 0:
                    n = -n
                row.append(tuple(a[i]+(b[i]-a[i])*t+n*bulge[i]*((1-low)*4*t*(1-t)+low*6.75*t*(1-t)**2)))
            out.append(row)
        return out

    def triangles(self):
        """Triangles with smooth normals. Normals join across grids of the same group."""
        hard = self.F.get('creases', ())     # rows of the flank where the light breaks, aft of a station
        group = {'bay': 9, 'lower': 0, 'hood': 0, 'shoulder': 0, 'fillet': 0, 'fillet_rear': 0, 'boot': 0, 'roof': 1, 'side': 1, 'windscreen': 1, 'backlight': 1}
        F, tris, acc = self.F, [], {}
        key = lambda g, p: (g, *(round(c, 5) for c in p))
        # below such a row its own corners take another key, so the light breaks along the row and nowhere else
        below = lambda name, i, ring, s: name == 'lower' and any(ring == c['row'] > i and s > c['from'] for c in hard)
        for name, g in self.grids.items():
            for i in range(self.lip if name == 'roof' and 'bay' in F else len(g)-1):
                for j in range(len(g[0])-1):
                    q = [np.array(p, float) for p in (g[i][j], g[i][j+1], g[i+1][j+1], g[i+1][j])]
                    flip = np.linalg.norm(q[0]-q[2]) > np.linalg.norm(q[1]-q[3])
                    for ids in (((0, 1, 3), (1, 2, 3)) if flip else ((0, 1, 2), (0, 2, 3))):
                        P = [q[k] for k in ids]
                        n = np.cross(P[1]-P[0], P[2]-P[0])
                        if np.linalg.norm(n) < 1e-9:
                            continue
                        mid = sum(P)/3
                        core = np.array([min(max(mid[0], .9), 3.5), 0, .55 if name == 'lower' else F.get('core_z', .7)])
                        if (n @ (np.array([3.3, 0, 1.6])-mid) if name == 'bay' else n @ (mid-core)) < 0:
                            P, n = P[::-1], -n
                        ring = [i+(k > 1) for k in ids]
                        ring = ring if P[0] is q[ids[0]] else ring[::-1]
                        own = [group[name]+20*below(name, i, r, p[0]) for r, p in zip(ring, P)]
                        tris.append({'P': P, 'n': n/np.linalg.norm(n), 'grid': name, 'row': i, 'col': j, 'tag': {'bay_wall'} if name == 'bay' and j == len(g[0])-2 else set(), 'band': own})
                        for k, p in enumerate(P):
                            e1, e2 = P[(k+1) % 3]-p, P[(k+2) % 3]-p
                            ang = math.acos(np.clip(e1 @ e2/np.linalg.norm(e1)/np.linalg.norm(e2), -1, 1))
                            kk = key(own[k], p)
                            acc[kk] = acc.get(kk, 0)+n/np.linalg.norm(n)*ang
        ease = lambda k: (lambda k: k*k*(3-2*k))(min(max(k, 0), 1))
        for t in tris:
            N = []
            for p, own in zip(t['P'], t['band']):
                v = self.shade.get(key(0, p)[1:], acc[key(own, p)]).copy()
                other = acc.get(key(1-own, p)) if own < 2 else None
                if other is not None:       # the rear pillar flows into the haunch without a crease
                    v += other*(ease((p[0]-F['blend'][0])/F['blend'][1]) if 'blend' in F else ease((p[0]-3.3)/.4)*ease((p[1]-.5)/.1))
                if abs(p[1]) < 1e-6:
                    v[1] = 0            # the mirrored half continues the surface
                N.append(v/np.linalg.norm(v))
            t['N'] = N
        return tris


class Fastback(Skin):
    """Wings higher than the hood, a wide shoulder between the crest and the cabin, and a roof that runs down
    to the tail with the rear glass in it. The top edge of the body is the crest of wings and haunches."""

    def upper(self):
        F, K = self.F, self.K
        E = self.grids['lower'][-1]
        last = len(E)-1
        kE, kR = self.NC+F['hood_columns'], last-K
        (cs, cz), (ks, kx, kz) = F['cowl']['center'], F['cowl']['corner']
        ease = lambda t: t*t*(3-2*t)
        arc = lambda c, k, x: [(c+(k-c)*(j/K)**2, x*j/K) for j in range(K+1)]
        # Hood: the centre line and the crest are given, hood_section goes from one (0) to the other (1)
        base_z = [cz+(kz-cz)*(j/K)**2 for j in range(K+1)]
        cowl, side = arc(cs, ks, kx), [p[:2] for p in E[K:kE+1]]
        if 'points' in F['cowl']:       # a screen that wraps round, given point by point
            cowl, base_z = [tuple(p[:2]) for p in F['cowl']['points']], [p[2] for p in F['cowl']['points']]
        n, s0 = len(side)-1, E[0][0]
        side_in = side[:-1]+[cowl[-1]]
        xe, center, section = np.array([p[:2] for p in E[:kE+1]]), curve(F['hood_center']), curve(F['hood_section'])

        side_foot = curve(F['cowl']['points']) if 'points' in F['cowl'] else None

        def hood_z(s, x):
            a, b, w = center(s), self.edge(s), np.interp(s, xe[:, 0], xe[:, 1])
            z = lambda q: a+(b-a)*section(min(1, q/max(1e-6, w)))
            if side_foot is None or s <= cs:
                return z(x)
            xb, zb = side_foot(s)       # beside the screen: lifted to meet its foot, fading out towards the crest
            return z(x)+(zb-z(xb))*(1-ease(min(1, max(0, (x-xb)/max(1e-6, w-xb)))))
        g = self.patch([p[:2] for p in E[:K+1]], cowl, [(s0+(cs-s0)*(i/n), 0) for i in range(n+1)], side_in)
        hood = [[(s, x, hood_z(s, x)) for s, x in map(tuple, r)] for r in g]
        hood[0] = E[:K+1]
        for i in range(n):
            hood[i][-1] = E[K+i]
        for i in range(n+1):            # the last columns lean to the height of the cabin foot
            w = ease(max(0, (i/n-.6)/.4)) if 'points' not in F['cowl'] else 0
            for j in range(K):
                s, x, z = hood[i][j]
                # hood_lean "end": only the gap left at the cowl is spread over the rows, so their own curve stays clean
                gap = (cz+(kz-cz)*(x/kx)**2)-(hood_z(*cowl[j]) if F.get('hood_lean') == 'end' else z)
                hood[i][j] = (s, x, z+w*gap) if i else hood[i][j]
        hood[-1] = [(s, x, z) for (s, x), z in zip(cowl, base_z)]
        self.grids['hood'] = hood
        # Shoulder from the crest to the foot of the cabin, then round behind the rear glass
        foot, bow = curve(F['foot']), curve(F['shoulder_bow'])
        se = F['foot'][-1][0]
        base = [(s, *foot(s)) for s in (ks+(se-ks)*(E[c][0]-E[kE][0])/(E[kR][0]-E[kE][0]) for c in range(kE, kR+1))]
        base[0] = (ks, kx, kz)
        qc, qz = F['deck']['center']
        back = [(qc+(se-qc)*(j/K)**2, base[-1][1]*j/K, qz+(base[-1][2]-qz)*(j/K)**2) for j in range(K, -1, -1)]
        inner = base[:-1]+back
        rows = []
        for t in F['shoulder_rows']:
            row = []
            for a, b in zip(E[kE:], inner):
                m = [a[k]+(b[k]-a[k])*t for k in (0, 1)]
                row.append((*m, a[2]+(b[2]-a[2])*ease(t)+bow(a[0])*4*t*(1-t)))
            rows.append(row)
        rows[0], rows[-1] = E[kE:], inner
        self.grids['shoulder'] = rows
        self.grids['fillet'] = [[E[kE-1]]*len(rows), [r[0] for r in rows]]     # meets every point of the shoulder edge
        # Roof and rear glass in one surface between the rails
        rail, zc = curve(F['rail']), curve(F['roof_z'])
        hc, (hs, hx) = F['header']['center'], F['header']['corner']
        rc, (qs, qx) = F['rear_header']['center'], F['rear_header']['corner']

        def roof_z(s, x):
            xr, z = rail(s)
            return z+(zc(s)-z)*(1-min(1, x/xr)**F['roof_crown'])
        rs = [hs+(qs-hs)*(p[0]-ks)/(se-ks) for p in base]
        front = [tuple(p) for p in F['header']['points']] if 'points' in F['header'] else arc(hc, hs, hx)
        if 'glass_top' in F:            # one row of the roof is the upper edge of the rear glass
            q = min(range(1, len(rs)-1), key=lambda i: abs(rs[i]-F['glass_top']))
            rs = [float(np.interp(s, [hs, rs[q], qs], [hs, F['glass_top'], qs])) for s in rs]
            self.glass_row = q
        if 'bay' in F:                  # one row of the roof is its rear lip
            q = min(range(1, len(rs)-1), key=lambda i: abs(rs[i]-F['bay']['lip']))
            rs = [float(np.interp(s, [hs, rs[q], qs], [hs, F['bay']['lip'], qs])) for s in rs]
        g = self.patch(front, arc(rc, qs, qx), [(hc+(rc-hc)*(s-hs)/(qs-hs), 0) for s in rs], [(s, rail(s)[0]) for s in rs])
        if 'glass_top' in F:            # rows are plain arcs, and the sides of the glass are straight in the top view
            top = F['glass_top']
            for i, s in enumerate(rs):
                c, xr = float(np.interp(s, [hs, top, qs], [hc, top+F.get('glass_arc', .02), rc])), float(rail(s)[0])
                r = [j/K for j in range(K+1)]
                if i >= q:
                    k = float(np.interp(s, [top, qs], F['glass_half']))/xr
                    r = [j/(K-1)*k for j in range(K)]+[1]
                g[i] = [np.array([c+(s-c)*(j/K)**2, xr*r[j]]) for j in range(K+1)]
        roof = [[(s, x, roof_z(s, x)) for s, x in map(tuple, r)] for r in g]
        self.grids['roof'] = roof
        if 'bay' in F:
            self.bay(roof)
        B, m = F['bulge'], len(base)-1
        self.grids['windscreen'] = self.loft(hood[-1], roof[0], [B['windscreen']]*K+[(B['windscreen']+B['side'])/2], F.get('wall_rows', (0, .33, .67, 1)), low=B.get('low', 0))
        fade = [B['side']*(1-ease(min(1, max(0, (p[0]-F['blend'][0])/F['blend'][1])))) for p in base]
        fade[0] = (B['windscreen']+B['side'])/2
        walls = F.get('wall_rows', (0, .33, .67, 1))
        g = self.grids['side'] = self.loft(base, [r[-1] for r in roof], fade, walls)
        for i, t in enumerate(walls[1:-1], 1):
            g[i][-1] = g[0][-1] if t < .5 else g[-1][-1]         # one edge, like the surface behind it
        if B.get('one'):                # screen, front pillar and side glass in one curve, so the light runs across the pillar
            foot_, top_ = list(hood[-1])+list(base[1:]), list(roof[0])+[r[-1] for r in roof[1:]]
            swell = [B['windscreen']+(B['side']-B['windscreen'])*ease(min(1, max(0, (j-K+3)/6))) for j in range(K+1)]
            swell += [q*ease(min(1, (j+4)/6))+B['windscreen']*(1-ease(min(1, (j+4)/6))) if j < 2 else q for j, q in enumerate(fade[1:])]
            wall = self.loft(foot_, top_, swell, walls)
            self.grids['windscreen'] = [r[:K+1] for r in wall]
            kept = [r[-1] for r in g]
            g = self.grids['side'] = [r[K:-1]+[q] for r, q in zip(wall, kept)]
        self.grids['backlight'] = self.loft(back, roof[-1][::-1], [0]*(K+1), (0, 1))
        for r in self.grids['windscreen']:
            r[0] = (r[0][0], 0.0, r[0][2])
        for i in range(len(self.grids['side'])):
            p = tuple((np.array(self.grids['windscreen'][i][-1])+np.array(self.grids['side'][i][0]))/2)
            self.grids['windscreen'][i][-1] = self.grids['side'][i][0] = p


    def bay(self, roof):
        """Open bay between two buttresses: behind the roof lip the lid of the roof is left out, and a floor with side
        walls hangs from its edges. The first row is the roof lip, the last one the end of the lid, so nothing gapes."""
        M, K = self.F['bay'], self.K
        q = self.lip = min(range(1, len(roof)-1), key=lambda i: abs(roof[i][-1][0]-M['lip']))
        floor, rail = curve(M['floor']), [r[-1] for r in roof[q:]]
        s0, s1 = M['floor'][0][0], M['floor'][-1][0]
        n, rows = len(rail)-1, [list(roof[q])]
        for i in range(1, n):
            s = s0+(s1-s0)*(rail[i][0]-rail[1][0])/(rail[n-1][0]-rail[1][0])
            half, z = floor(s)
            rows.append([(s, half*j/(K-1), z) for j in range(K)]+[rail[i]])
        self.grids['bay'] = rows+[list(roof[-1])]


class ThreeBox(Skin):
    """Hood, cabin and boot as three volumes. The top edge of the body is the crest of the wings, the cabin stands
    on its own foot inside it, and a flat boot lid runs from the upright rear glass to the tail."""

    def lower(self):
        z0 = self.F['bottom'] if not isinstance(self.F['bottom'], list) else None
        low = curve(self.F['bottom']) if z0 is None else lambda s: z0
        self.ring(1)
        self.grids['lower'] = [[(s, x, low(s)+q*(self.edge(s)-low(s))) for s, x in self.ring(q)] for q in self.F['rows']]

    def lid(self, E, n, arc, center, section, seam=None):
        """Hood or boot between the edge E, which starts at the centre line, and the foot of the glass. With a seam
        [s, x, z] the lid falls from the centre to it, and the wing rises again from there to its crest."""
        K, ease = self.K, lambda t: t*t*(3-2*t)
        side = [p[:2] for p in E[K:K+n+1]]
        (c0, c1), sign = (E[0][0], arc[0][0]), 1 if arc[0][0] > E[0][0] else -1
        xe = np.array([(p[0]*sign, p[1]) for p in E[:K+n+1]])
        g = self.patch([p[:2] for p in E[:K+1]], [p[:2] for p in arc], [(c0+(c1-c0)*i/n, 0) for i in range(n+1)], side[:-1]+[arc[-1][:2]])
        foot = lambda x: float(np.interp(x, [p[1] for p in arc], [p[2] for p in arc]))
        reach = self.F.get('lid_reach', .24)       # distance over which the lid rises to the foot of the glass
        foot_s = lambda x: float(np.interp(x, [p[1] for p in arc], [p[0] for p in arc]))

        def height(s, x):
            a, b, full, x = center(s), self.edge(s), max(1e-6, float(np.interp(s*sign, xe[:, 0], xe[:, 1]))), abs(x)
            if seam:
                xl, zl = seam(s)
                u = x/xl
                z = a+(zl-a)*u*u*(1.5-.5*u*u) if u <= 1 else zl+(b-zl)*ease(min(1, (x-xl)/max(.02, full-xl)))
            else:
                z = a+(b-a)*section(min(1, x/full))
            w = ease(min(1, max(0, 1-(foot_s(x)-s)*sign/reach)))
            return z+w*(foot(x)-z)
        out = []
        for i, r in enumerate(g):
            out.append([(s, x, height(s, x)) for s, x in map(tuple, r)])
            for j, (s, x) in enumerate(map(tuple, r)):     # shading follows the smooth surface, not the few triangles that carry it
                if 0 < i < n and j < K:
                    d = .03
                    e = np.array([-(height(s+d, x)-height(s-d, x))/(2*d), -(height(s, x+d)-height(s, x-d))/(2*d), 1.])
                    self.shade[tuple(round(float(c), 5) for c in out[-1][j])] = e/np.linalg.norm(e)
        out[0] = [tuple(p) for p in E[:K+1]]
        for i in range(n):
            out[i][-1] = E[K+i]
        out[-1] = [tuple(p) for p in arc]
        return out

    def upper(self):
        F, K = self.F, self.K
        E = self.grids['lower'][-1]
        last = len(E)-1
        kE, kR = self.NC+F['hood_columns'], last-self.NC-F['boot_columns']
        arc = lambda c, k: [(c[0]+(k[0]-c[0])*(j/K)**2, k[1]*j/K, c[1]+(k[2]-c[1])*(j/K)**2) for j in range(K+1)]
        front, back = arc(F['cowl']['center'], F['cowl']['corner']), arc(F['backlight']['center'], F['backlight']['corner'])
        self.grids['hood'] = self.lid(E, kE-K, front, curve(F['hood_center']), curve(F['hood_section']), curve(F['hood_seam']) if 'hood_seam' in F else None)
        self.grids['boot'] = self.lid(E[::-1], last-kR-K, back, curve(F['boot_center']), curve(F['boot_section']), curve(F['boot_seam']) if 'boot_seam' in F else None)
        # Shoulder from the crest to the foot of the cabin
        ease = lambda t: t*t*(3-2*t)
        foot, bow = curve(F['foot']), curve(F['shoulder_bow'])
        s0, s1 = front[-1][0], back[-1][0]
        base = [(s, *foot(s)) for s in (s0+(s1-s0)*(E[c][0]-E[kE][0])/(E[kR][0]-E[kE][0]) for c in range(kE, kR+1))]
        base[0], base[-1] = front[-1], back[-1]
        rows = [[tuple([a[k]+(b[k]-a[k])*t for k in (0, 1)]+[a[2]+(b[2]-a[2])*ease(t)+bow(a[0])*4*t*(1-t)]) for a, b in zip(E[kE:kR+1], base)] for t in F['shoulder_rows']]
        rows[0], rows[-1] = E[kE:kR+1], base
        self.grids['shoulder'] = rows
        self.grids['fillet'] = [[E[kE-1]]*len(rows), [r[0] for r in rows]]
        self.grids['fillet_rear'] = [[E[kR+1]]*len(rows), [r[-1] for r in rows]]
        # Roof between the rails
        rail, zc = curve(F['rail']), curve(F['roof_z'])
        hc, (hs, hx) = F['header']['center'], F['header']['corner']
        qc, (qs, qx) = F['rear_header']['center'], F['rear_header']['corner']
        flat = lambda c, s, x: [(c+(s-c)*(j/K)**F.get('header_curve', 2), x*j/K) for j in range(K+1)]
        rs = [hs+(qs-hs)*(p[0]-s0)/(s1-s0) for p in base]
        g = self.patch(flat(hc, hs, hx), flat(qc, qs, qx), [(hc+(qc-hc)*(s-hs)/(qs-hs), 0) for s in rs], [(s, rail(s)[0]) for s in rs])

        def roof_z(s, x):
            xr, z = rail(s)
            return z+(zc(s)-z)*(1-min(1, x/xr)**F['roof_crown'])
        roof = self.grids['roof'] = [[(s, x, roof_z(s, x)) for s, x in map(tuple, r)] for r in g]
        B, m = F['bulge'], len(base)-1
        ends = [B.get('pillar', (B[k]+B['side'])/2) for k in ('windscreen', 'backlight')]
        self.grids['windscreen'] = self.loft(front, roof[0], [B['windscreen']]*K+[ends[0]])
        self.grids['side'] = self.loft(base, [r[-1] for r in roof], [ends[0]]+[B['side']]*(m-1)+[ends[1]])
        self.grids['backlight'] = self.loft(back[::-1], roof[-1][::-1], [ends[1]]+[B['backlight']]*K)
        for k, j in (('windscreen', 0), ('backlight', -1)):
            for r in self.grids[k]:
                r[j] = (r[j][0], 0.0, r[j][2])
        for i in range(len(self.grids['side'])):        # one shared column on each pillar
            for a, b, ia, ib in (('windscreen', 'side', -1, 0), ('side', 'backlight', -1, 0)):
                p = tuple((np.array(self.grids[a][i][ia])+np.array(self.grids[b][i][ib]))/2)
                self.grids[a][i][ia] = self.grids[b][i][ib] = p


def open_edges(tris, bottom=None):
    """Edges with a triangle on one side only, away from the centre plane and the bottom. The skin must have none."""
    n, key = {}, lambda p: tuple(round(float(c), 5) for c in p)
    for t in tris:
        for i in range(3):
            k = tuple(sorted((key(t['P'][i]), key(t['P'][i-1]))))
            n[k] = n.get(k, 0)+1
    low = min(p[2] for e in n for p in e)
    low = curve(bottom) if isinstance(bottom, list) else lambda s, z=low: z
    return [e for e, c in n.items() if c == 1 and max(p[1] for p in e) > 1e-4 and max(p[2]-low(p[0]) for p in e) > 1e-4]


def skin(F, profile):
    return (ThreeBox if 'boot_center' in F else Fastback if 'deck' in F else Skin)(F, profile)


def inside(p, poly):
    c, n = False, len(poly)
    for i in range(n):
        (x1, y1), (x2, y2) = poly[i], poly[i-1]
        if (y1 > p[1]) != (y2 > p[1]) and p[0] < (x2-x1)*(p[1]-y1)/(y2-y1)+x1:
            c = not c
    return c


def cut(tris, poly, proj, use, tag):
    """Split the triangles accepted by use along a drawn outline and tag the inside."""
    out, m = [], len(poly)
    for t in tris:
        if not use(t):
            out.append(t)
            continue
        T = [proj(p) for p in t['P']]
        area = (T[1][0]-T[0][0])*(T[2][1]-T[0][1])-(T[2][0]-T[0][0])*(T[1][1]-T[0][1])
        if abs(area) < 1e-9:
            out.append(t)
            continue
        bary = lambda p: ((lambda b, c: (1-b-c, b, c))(((p[0]-T[0][0])*(T[2][1]-T[0][1])-(T[2][0]-T[0][0])*(p[1]-T[0][1]))/area,
                                                     ((T[1][0]-T[0][0])*(p[1]-T[0][1])-(p[0]-T[0][0])*(T[1][1]-T[0][1]))/area))
        V, S = [Vector(p) for p in T], [(0, 1), (1, 2), (2, 0)]
        for i in range(m):
            a, b = bary(poly[i]), bary(poly[(i+1) % m])
            lo, hi = 0, 1
            for u, v in zip(a, b):
                if u < 0 and v < 0:
                    lo = 2
                    break
                if u < 0:
                    lo = max(lo, u/(u-v))
                elif v < 0:
                    hi = min(hi, u/(u-v))
            if hi-lo < 1e-5:
                continue
            p, q = poly[i], poly[(i+1) % m]
            V += [Vector((p[0]+(q[0]-p[0])*k, p[1]+(q[1]-p[1])*k)) for k in (lo, hi)]
            S.append((len(V)-2, len(V)-1))
        if len(S) == 3:
            c = tuple(sum(p[k] for p in T)/3 for k in (0, 1))
            out.append({**t, 'tag': t['tag'] | {tag}} if inside(c, poly) else t)
            continue
        vs, _, fs, *_ = delaunay_2d_cdt(V, S, [], 0, 2e-4)
        for f in fs:
            w = [bary(vs[k]) for k in f]
            P = [sum(b*p for b, p in zip(k, t['P'])) for k in w]
            n = np.cross(P[1]-P[0], P[2]-P[0])
            side = max(np.linalg.norm(P[k]-P[k-1]) for k in range(len(P)))
            if np.linalg.norm(n) < side*3e-4:      # needle along an edge, its neighbours already meet there
                continue
            if n @ t['n'] < 0:
                P, w = P[::-1], w[::-1]
            N = [sum(b*p for b, p in zip(k, t['N'])) for k in w]
            c = tuple(sum(vs[k][j] for k in f)/3 for j in (0, 1))
            out.append({**t, 'P': P, 'N': [v/np.linalg.norm(v) for v in N], 'tag': t['tag'] | ({tag} if inside(c, poly) else set())})
    return out
