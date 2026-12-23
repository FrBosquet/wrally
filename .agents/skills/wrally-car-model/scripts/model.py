"""Build the game car. Run through make.py, which calls Blender with this file."""
import json, math, sys
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector
sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path(__file__).resolve().parents[2]/'wrally-car-assets/scripts'), str(Path(__file__).resolve().parents[4]/'scripts')]
import build
import car_paint
import relief
from skin import Skin, curve, cut

ROOT = Path(sys.argv[sys.argv.index('--')+1])
CAR, F = json.loads((ROOT/'design/car.json').read_text()), json.loads((ROOT/'specs/form.json').read_text())
TEX = ROOT/'models/textures'
UV = json.loads((TEX/'uv.json').read_text())
D, U = {k: v/1000 for k, v in CAR['dims'].items()}, CAR['unit_mm']/1000
L, H = D['length'], D['height']
PARTS, PIVOT = {}, {}
SIDE = lambda p: (p[0]/U, (H-p[2])/U)
FACE = lambda p: (p[1]/U, (H-p[2])/U)
PROJ = {'side': SIDE, 'front': FACE, 'rear': FACE, 'top': lambda p: (p[0]/U, p[1]/U)}
V3 = lambda *a: np.array(a, float)


def add(part, mat, P, N=None, uv=None, mirror=True, only=None):
    """Add one polygon in (s, x, z). mirror also adds the other side of the car. only: 1 right side, -1 left side."""
    P = [np.array(p, float) for p in P]
    if N is None:
        n = np.cross(P[1]-P[0], P[2]-P[0])
        N = [n/max(1e-12, np.linalg.norm(n))]*len(P)
    for k in ((only,) if only else (1, -1) if mirror else (1,)):
        name = part+('R' if k > 0 else 'L') if part.startswith('Door_') else part
        PARTS.setdefault(name, []).append((mat, [(p[1]*k, L/2-p[0], p[2]) for p in P], [(n[1]*k, -n[0], n[2]) for n in N], uv))


def lid_box():
    """Patch round the fuel cap, on whole texels of the side texture: texel box and drawing box."""
    b, (w, h) = UV['side'], bpy.data.images.load(str(TEX/'side.png'), check_existing=True).size
    q, m = build.bounds(build.named(CAR, 'side')['fuel_cap']), 10
    i = [math.floor((q[0]-m-b[0])/b[2]*w), math.floor((q[1]-m-b[1])/b[3]*h), math.ceil((q[2]+m-b[0])/b[2]*w), math.ceil((q[3]+m-b[1])/b[3]*h)]
    return i, [b[0]+i[0]*b[2]/w, b[1]+i[1]*b[3]/h, (i[2]-i[0])*b[2]/w, (i[3]-i[1])*b[3]/h]


def view_uv(v, p):
    b, q = UV[v], PROJ[v](p)
    return ((q[0]-b[0])/b[2], 1-(q[1]-b[1])/b[3])


def outline(v, name, tol=.5):
    """Named drawing outline with only the points its shape needs."""
    d = name if name[:1] == 'M' else build.named(CAR, v)[name]
    p = build.sample(d, 10)[0]
    p = p[:-1] if p[0] == p[-1] else p

    def thin(q):
        if len(q) < 3:
            return q
        a, b = np.array(q[0]), np.array(q[-1])
        t = b-a
        e = [abs(t[0]*(c[1]-a[1])-t[1]*(c[0]-a[0]))/max(1e-9, np.hypot(*t)) for c in q[1:-1]]
        i = int(np.argmax(e))
        return thin(q[:i+2])[:-1]+thin(q[i+1:]) if e[i] > tol else [q[0], q[-1]]
    h = len(p)//2
    return thin(p[:h+1])[:-1]+thin(p[h:]+p[:1])[:-1]


# ---- body -----------------------------------------------------------------
LID = lid_box() if any(l['id'] == 'fuel_cap' for l in CAR['views']['side']['lines']) else None


def body():
    prof = build.sample(build.named(CAR, 'side')['silhouette'], 12)[0]
    top = sorted({round(x*U, 4): H-y*U for x, y in prof if y < 200 and x < 320}.items())
    skin = Skin(F, lambda s: float(np.interp(s, *zip(*top))))
    tris = skin.triangles()
    # JOIN lines printed below are where the side drawing meets the front and rear ones.
    # Change drawing on one whole column at each corner, so the join is a straight line.
    g, faces = skin.grids['lower'], {}
    for j in range(len(g[0])-1):
        a, b = np.array(g[3][j]), np.array(g[3][j+1])
        faces[j] = 'side' if abs(b[0]-a[0]) > abs(b[1]-a[1]) else 'front' if a[0] < L/2 else 'rear'
    for t in tris:
        n, g = np.abs(t['n']), t['grid']
        t['view'] = {'hood': 'top', 'roof': 'top', 'fillet': 'top', 'windscreen': 'front', 'backlight': 'rear', 'side': 'side'}.get(g) or \
            ('top' if g == 'shoulder' and n[2] > .8 else faces[t['col']] if g == 'lower' else 'side' if n[1] > n[0]*.9 else 'rear')
    for j in range(1, len(faces)):
        if faces[j] != faces[j-1]:
            print('JOIN', faces[j-1], faces[j], [(round(r[j][0]/U), round(r[j][1]/U), round((H-r[j][2])/U)) for r in skin.grids['lower'][::2]])
    mid = lambda t: sum(t['P'])/3
    on = lambda grids, a=-9, b=9: lambda t: t['grid'] in grids and a < mid(t)[0] < b
    for v, name, use in (('front', 'headlight', on(['lower'], -1, 1.0)), ('front', 'headlight_drl', on(['lower'], -1, 1.0)), ('front', 'foglight', on(['lower'], -1, .52)),
                         ('rear', 'taillight_panel', lambda t: t['view'] == 'rear' and on(['lower'], 3.5)(t)),
                         ('side', 'taillight', lambda t: t['view'] == 'side' and on(['lower'], 3.5)(t)), ('rear', 'reflector', on(['lower'], 3.9)),
                         ('side', 'dlo', on(['side', 'shoulder'])), ('side', 'glass_front', on(['side'])), ('side', 'glass_rear', on(['side'])), ('side', 'glass_quarter', on(['side'])),
                         ('front', 'windscreen', on(['windscreen'])), ('rear', 'backlight', on(['backlight']))):
        tris = cut(tris, outline(v, name), PROJ[v], use, name)
    # Black plastic from the hood to the glass, across to the pillars
    g = build.bounds(build.named(CAR, 'front')['windscreen'])
    tris = cut(tris, [(0, g[3]), (g[2], g[3]), (g[2]+12, g[3]+22), (g[2]+12, g[3]+60), (0, g[3]+60)], PROJ['front'], on(['windscreen']), 'cowl')
    C = F['cuts']
    belt = sorted(p for p in outline('side', 'dlo') if p[1] > 95)
    above = lambda t: SIDE(mid(t))[1] < np.interp(SIDE(mid(t))[0], *zip(*belt))+.6
    for name, v, use in (('bumper_front', 'side', on(['lower'], -1, 1.0)), ('bumper_rear', 'side', on(['lower'], 3.5)),
                         ('hatch', 'rear', on(['lower', 'shoulder', 'backlight'], 3.7)),
                         ('door_front', 'side', on(['lower', 'shoulder', 'side'], 1, 3.3)), ('door_rear', 'side', on(['lower', 'shoulder', 'side'], 2, 3.8))):
        if name in C:
            tris = cut(tris, outline(v, C[name], .8), PROJ[v], use, name)
    if LID:
        x, y, w, h = LID[1]
        tris = cut(tris, [(x, y), (x+w, y), (x+w, y+h), (x, y+h)], SIDE, lambda t: t['view'] == 'side' and on(['lower', 'shoulder'], 3.4)(t), 'fuel')
    for t in tris:
        tag, g = t['tag'], t['grid']
        if g in ('side', 'shoulder') and 'dlo' not in tag and above(t):
            tag = t['tag'] = tag-{'door_front', 'door_rear'}      # roof rail and pillars stay on the body
        wrap = next((w for w in ('headlight', 'foglight', 'taillight_panel', 'taillight', 'reflector') if w in tag), None)
        glass = [w for w in tag if w.startswith('glass_') or w in ('windscreen', 'backlight')]
        part = {'glass_front': 'Door_F', 'glass_rear': 'Door_R'}.get(glass[0], 'Glass') if glass else 'Hood' if g == 'hood' else 'Headlight' if wrap == 'headlight' else 'Taillight' if wrap in ('taillight', 'taillight_panel') else \
            'Tailgate' if 'hatch' in tag or g == 'backlight' else 'Bumper_F' if 'bumper_front' in tag else 'Bumper_R' if 'bumper_rear' in tag else \
            'Door_F' if 'door_front' in tag else 'Door_R' if 'door_rear' in tag else 'Body'
        if part == 'Headlight':
            lamp(t)
        elif glass:
            add(part, 'glass', t['P'], t['N'])
        elif 'dlo' in tag or 'cowl' in tag:
            add(part, 'frame' if 'dlo' in tag else 'cowl', t['P'], t['N'])
        elif wrap:
            b, look = UV[wrap], SIDE if wrap == 'taillight' else FACE
            add(part, wrap, t['P'], t['N'], [((look(p)[0]-b[0])/b[2], 1-(look(p)[1]-b[1])/b[3]) for p in t['P']])
        elif 'fuel' in tag:         # the cap is on one side only, so that side gets its own patch of texture
            k, (x, y, w, h) = {'right': 1, 'left': -1}[CAR['fuel_side']], LID[1]
            add(part, 'fuel', t['P'], t['N'], [((SIDE(p)[0]-x)/w, 1-(SIDE(p)[1]-y)/h) for p in t['P']], only=k)
            add(part, 'side', t['P'], t['N'], [view_uv('side', p) for p in t['P']], only=-k)
        else:
            add(part, t['view'], t['P'], t['N'], [view_uv(t['view'], p) for p in t['P']])
    rims(tris)
    return skin


LAMP = []
AIM = V3(-1, .7, 0)/np.hypot(1, .7)     # where the lamp looks
DEEP = -AIM*.1                           # the bowl goes straight back, so its roof never covers the projector


def lamp(t):
    """Clear cover flush with the body, a light strip just behind it and an open bowl below."""
    add('Headlight', 'cover', t['P'], t['N'])
    if 'headlight_drl' in t['tag']:
        add('Headlight', 'light', [p-n*.004 for p, n in zip(t['P'], t['N'])], t['N'])
        return
    b = UV['headlight']
    uv = [((FACE(p)[0]-b[0])/b[2], 1-(FACE(p)[1]-b[1])/b[3]) for p in t['P']]
    add('Headlight', 'headlight', [p+DEEP for p in t['P']], t['N'], uv)
    LAMP.append(t)


def rims(tris):
    """Walls of the bowl, and the projector standing inside it."""
    outlines, top = [outline('front', 'headlight'), outline('front', 'headlight_drl')], curve(F['edge_z'])

    def near(p, poly):
        p = np.array(p)
        for a, b in zip(poly, poly[1:]+poly[:1]):
            a, b = np.array(a), np.array(b)
            k = np.clip((p-a) @ (b-a)/((b-a) @ (b-a)), 0, 1)
            if np.linalg.norm(p-a-(b-a)*k) < .4:
                return True
        return False
    edges = {}
    for t in LAMP:
        for i in range(3):
            a, b = t['P'][i], t['P'][(i+1) % 3]
            k = tuple(sorted((tuple(np.round(a, 5)), tuple(np.round(b, 5)))))
            edges.setdefault(k, []).append((a, b))
    for e in edges.values():
        a, b = e[0]
        m = (a+b)/2
        # Only the outer outline gets a wall: a drawn edge, or the top edge of the body.
        if len(e) == 1 and (any(near(FACE(m), o) for o in outlines) or abs(m[2]-top(m[0])) < .004):
            add('Headlight', 'bowl', [a, b, b+DEEP, a+DEEP])

    def cover(x, z):
        """Station of the cover in front of a point, or None outside the lamp."""
        for t in tris:
            if 'headlight' in t['tag']:
                p, q, r = t['P']
                M = np.array([[q[1]-p[1], r[1]-p[1]], [q[2]-p[2], r[2]-p[2]]])
                if abs(np.linalg.det(M)) > 1e-12:
                    u, v = np.linalg.solve(M, [x-p[1], z-p[2]])
                    if u > -1e-6 and v > -1e-6 and u+v < 1+1e-6:
                        return p[0]+u*(q[0]-p[0])+v*(r[0]-p[0])
    x0, y0, x1, y1 = build.bounds(build.named(CAR, 'front')['headlight_projector'])
    x, z, r = (x0+x1)/2*U, H-(y0+y1)/2*U, (x1-x0)/2*U*.85
    n = AIM
    e, f = np.cross(n, V3(0, 0, 1)), V3(0, 0, 1)
    ring = [e*math.cos(k*math.pi/5)*r+f*math.sin(k*math.pi/5)*r for k in range(10)]
    # Stand far enough back for the whole ring to clear the cover.
    depth = max(cover(x+q[1], z+q[2])-q[0] for q in ring if cover(x+q[1], z+q[2]) is not None)+.012
    c = V3(depth, x, z)
    lathe('Headlight', c, n, [(r, -.05), (r, 0), (r*.8, .002), (r*.72, -.012)], 10, ['trim', 'chrome', 'trim'])
    lathe('Headlight', c, n, [(r*.72, -.012), (0, -.004)], 10, ['light'])


# ---- simple solids --------------------------------------------------------
def lathe(part, c, axis, prof, n, mats, mirror=True, uv=None, smooth=True, phase=0):
    """Revolve (radius, offset) rows around axis."""
    c, a = np.array(c, float), np.array(axis, float)
    a /= np.linalg.norm(a)
    e = np.cross(a, V3(0, 0, 1) if abs(a[2]) < .9 else V3(1, 0, 0))
    e /= np.linalg.norm(e)
    f = np.cross(a, e)
    for i, ((r0, h0), (r1, h1)) in enumerate(zip(prof, prof[1:])):
        for k in range(n):
            w = [2*math.pi*(k+j)/n+phase for j in (0, 1)]
            d = [e*math.cos(q)+f*math.sin(q) for q in w]
            P = [c+d[0]*r0+a*h0, c+d[1]*r0+a*h0, c+d[1]*r1+a*h1, c+d[0]*r1+a*h1]
            nn = [q*(h1-h0)*(-1)-a*(r0-r1)*(-1) for q in d]
            nn = [-q if h1 < h0 and r0 == r1 else q for q in nn]
            nn = [q/max(1e-9, np.linalg.norm(q)) for q in nn]
            nn = [nn[0], nn[1], nn[1], nn[0]]
            keep = [0, 1, 2] if r1 == 0 else [0, 2, 3] if r0 == 0 else [0, 1, 2, 3]
            tex = uv and [uv(P[j]) for j in keep]
            add(part, mats[i % len(mats)], [P[j] for j in keep], [nn[j] for j in keep], tex, mirror)


def box(part, mat, a, b, mirror=True, taper=(0, 0)):
    """Box from corner a to corner b. taper moves the top face in s."""
    (s0, x0, z0), (s1, x1, z1) = a, b
    q = [V3(s, x, z) for z in (z0, z1) for s, x in ((s0, x0), (s1, x0), (s1, x1), (s0, x1))]
    for i, k in ((4, 0), (5, 1), (6, 1), (7, 0)):
        q[i][0] += taper[k]
    for f in ((3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
        P = [q[i] for i in f]
        n = np.cross(P[1]-P[0], P[2]-P[0])
        if n @ (sum(P)/4-sum(q)/8) < 0:
            P = P[::-1]
        add(part, mat, P, mirror=mirror)


def flat(part, mat, P, mirror=True):
    add(part, mat, P, mirror=mirror)


def running_gear():
    R, w = D['tyre_diameter']/2, D['tyre_width']/2
    rim = 64*U
    axles = {'F': D['front_overhang'], 'R': D['front_overhang']+D['wheelbase']}
    for k, s in axles.items():
        x = D['front_track' if k == 'F' else 'rear_track']/2
        for side, sg in (('L', -1), ('R', 1)):
            c, a, part = V3(s, sg*x, R), V3(0, sg, 0), f'Wheel_{k}{side}'
            PIVOT[part] = c
            lathe(part, c, a, [(rim, -w+.01), (R-.018, -w), (R, -w+.03), (R, w-.03), (R-.016, w), (rim, w-.012)], 20, ['tyre', 'tyre', 'tread', 'tyre', 'tyre'], False)
            lathe(part, c, a, [(rim, w-.012), (rim*.93, -.03), (0, -.03)], 20, ['barrel', 'dark'], False)
            b = UV['rim']
            uv = lambda p: ((((p[0]-c[0])/U)-b[0])/b[2], 1-((c[2]-p[2])/U-b[1])/b[3])
            lathe(part, c, a, [(rim, w-.012), (.1, w-.04), (0, w-.034)], 20, ['rim'], False, uv)
        c = V3(s, x, R)
        uvb = lambda p: ((((p[0]-c[0])/U)-b[0])/b[2], 1-((c[2]-p[2])/U-b[1])/b[3])
        lathe('Chassis', c, V3(0, 1, 0), [(.19, .02), (0, .02)], 12, ['brake'], True, uvb)
        d = -1 if k == 'F' else -1
        box('Chassis', 'caliper', (s+d*.215, x-.01, R-.09), (s+d*.13, x+.04, R+.09))
        for q in (-1,):
            lathe('Shock', V3(s, x-.16, R), V3(0, -.12, 1), [(.045, 0), (.045, .3)], 6, ['metal'])
        # Wheel tub
        r, z0 = R+.078, F['bottom']
        xi, xo = x-.17, x+D['tyre_width']/2-.012
        ang = [math.pi*i/8 for i in range(9)]
        arc = [V3(s-math.cos(t)*r, 0, R+math.sin(t)*r) for t in ang]
        arc = [V3(arc[0][0], 0, z0)]+arc+[V3(arc[-1][0], 0, z0)]
        for p, q in zip(arc, arc[1:]):
            flat('Chassis', 'dark', [p+V3(0, xi, 0), q+V3(0, xi, 0), q+V3(0, xo, 0), p+V3(0, xo, 0)])
        for p, q in zip(arc, arc[1:]):
            flat('Chassis', 'dark', [p+V3(0, xi, 0), q+V3(0, xi, 0), V3(s, xi, z0)])
    z = F['bottom']+.012
    for a, b, x in ((.16, axles['F']-.38, .5), (axles['F']-.38, axles['F']+.38, .58), (axles['F']+.38, axles['R']-.38, .80), (axles['R']-.38, axles['R']+.38, .58), (axles['R']+.38, L-.16, .5)):
        flat('Chassis', 'dark', [V3(a, 0, z), V3(b, 0, z), V3(b, x, z), V3(a, x, z)])
    box('Engine', 'metal', (.55, -.38, .32), (1.0, .38, .66), False)
    box('Engine', 'dark', (.6, -.26, .66), (.95, .26, .73), False)
    box('Exhaust', 'metal', (3.95, -.4, .2), (4.18, .4, .3), False)


def cabin():
    dash, floor = F['cowl']['corner'][0], .3
    for a, b in ((dash+.05, 2.75), (2.75, 3.9)):
        zz = floor if a < 2 else floor+.12
        flat('Interior', 'cabin', [V3(a, 0, zz), V3(b, 0, zz), V3(b, .72, zz), V3(a, .72, zz)])
    top = .9
    flat('Interior', 'dash', [V3(dash-.12, 0, top+.035), V3(dash+.42, 0, top), V3(dash+.42, .72, top-.02), V3(dash+.02, .7, top+.0)])
    flat('Interior', 'cabin', [V3(dash+.42, 0, top), V3(dash+.36, 0, floor), V3(dash+.36, .72, floor), V3(dash+.42, .72, top-.02)])
    # Each door carries its own inner panel.
    flat('Door_F', 'cabin', [V3(dash+.24, .735, top-.01), V3(2.45, .735, .925), V3(2.45, .735, floor), V3(dash+.24, .735, floor)])
    flat('Door_R', 'cabin', [V3(2.5, .735, .925), V3(3.34, .735, .94), V3(2.98, .735, floor), V3(2.5, .735, floor)])
    flat('Interior', 'cabin', [V3(3.34, .72, .94), V3(3.9, .70, .94), V3(3.9, .70, .6), V3(3.12, .72, .6)])
    flat('Interior', 'cabin', [V3(3.36, 0, .92), V3(4.12, 0, .93), V3(4.05, .62, .93), V3(3.36, .69, .92)])
    box('Interior', 'dash', (dash+.45, -.1, floor), (2.75, .1, .5), False)
    lathe('Interior', V3(dash+.55, -.36, .93), V3(1, 0, .45), [(.185, 0), (.15, .02)], 12, ['trim'], False)
    flat('Interior', 'trim', [V3(dash+.55, -.53, .915), V3(dash+.55, -.19, .915), V3(dash+.55, -.19, .955), V3(dash+.55, -.53, .955)], False)
    for s in (2.02,):
        box('Seat', 'seat', (s, .13, .42), (s+.5, .59, .58), taper=(0, .02))
        box('Seat', 'seat', (s+.42, .14, .56), (s+.56, .58, 1.06), taper=(.17, .13))
        box('Seat', 'seat', (s+.62, .26, 1.07), (s+.70, .46, 1.23), taper=(.03, .02))
    box('Seat', 'seat', (2.86, 0, .44), (3.32, .64, .6))
    box('Seat', 'seat', (3.24, 0, .58), (3.38, .64, 1.04), taper=(.14, .1))
    box('Seat', 'seat', (3.40, .2, 1.05), (3.47, .42, 1.18), taper=(.03, .02))


def extras(skin):
    # Mirror housing: outline from the side drawing, depth from the front one
    c, r = V3(1.70, .905, .985), V3(.115, .115, .072)
    rows = [(-1, .45, .55), (-.35, .95, .95), (.6, 1, 1), (1, .9, .9)]
    ring = lambda t, a, b: [c+V3(t*r[0]*.8, r[1]*a*math.cos(q), r[2]*b*(math.sin(q) if math.sin(q) > 0 else math.sin(q)*.75)) for q in [math.pi/4*k for k in range(8)]]
    R = [ring(*q) for q in rows]
    for a, b in zip(R, R[1:]):
        for k in range(8):
            P = [a[k], a[(k+1) % 8], b[(k+1) % 8], b[k]]
            N = [(p-c)/r**2*V3(.6, 1, 1) for p in P]
            add('Door_F', 'paint' if k < 4 else 'trim', P, [n/np.linalg.norm(n) for n in N])
    add('Door_F', 'paint', R[0])
    add('Door_F', 'mirror', R[-1][::-1])
    box('Door_F', 'trim', (1.68, .76, .925), (1.76, .85, .955))
    # Roof spoiler
    S = F['spoiler']
    edge = skin.grids['roof'][-1]
    tip = [V3(S['s']-.02*(p[1]/edge[-1][1])**2, p[1]*.98, S['z']-(edge[0][2]-p[2])*.8) for p in edge]
    up = [V3(*p)+V3(-.01, 0, .002) for p in edge]
    low = [p-V3(.004, 0, S['drop']) for p in tip]
    und = [V3(S['under'][0]-.03*(p[1]/edge[-1][1])**2, p[1]*.97, S['under'][1]-(edge[0][2]-p[2])*.8) for p in edge]
    for i in range(len(edge)-1):
        add('Spoiler', 'top', [up[i], up[i+1], tip[i+1], tip[i]], [V3(.15, .1, 1)/1.02]*4, [view_uv('top', p) for p in (up[i], up[i+1], tip[i+1], tip[i])])
        add('Spoiler', 'stop' if i < 2 else 'paint', [tip[i], tip[i+1], low[i+1], low[i]])
        add('Spoiler', 'trim', [low[i], low[i+1], und[i+1], und[i]])
    add('Spoiler', 'paint', [up[-1], tip[-1], low[-1], und[-1]])
    s = V3(4.17, 0, 1.075)
    flat('Tailgate', 'trim', [s+V3(0, -.42, 0), s+V3(0, .1, -.012), s+V3(.012, .1, -.03), s+V3(.012, -.42, -.02)], False)


# ---- Blender --------------------------------------------------------------
FLAT = {'frame': ('#0d0e10', .9, 0), 'cowl': ('#0b0c0d', 1, 0), 'bowl': ('#15181d', .7, 0), 'trim': ('#121314', .5, 0), 'dark': ('#0d0e0f', .95, 0), 'tyre': ('#191919', .85, 0), 'tread': ('#101010', .95, 0), 'barrel': ('#1c1e20', .6, .4),
        'metal': ('#74787c', .5, .5), 'chrome': ('#b4bac0', .25, .8), 'light': ('#d5e2ea', .2, 0), 'caliper': ('#b01c24', .5, 0), 'cabin': ('#191b1f', .9, 0),
        'dash': ('#24272c', .85, 0), 'seat': ('#2c2f35', .9, 0), 'stop': ('#a5202a', .35, 0), 'mirror': ('#8d9aa5', .08, .9)}

# Paint is neutral here, like the textures. The game and the viewers give it the car colour.
FLAT['paint'] = ('#'+f'{build.PAINT:02x}'*3, .36, .3)
FLAT['lampbed'] = ('#'+f'{int(build.PAINT*.42):02x}'*3, .5, .2)     # car colour in the shade
PAINTED = {'paint': True, 'lampbed': True, **{v: f'{v}_mask.png' for v in ('side', 'front', 'rear', 'top', 'fuel')}}


def material(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    lin = lambda h: [(c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4) for c in (int(h[i:i+2], 16)/255 for i in (1, 3, 5))]
    I = b.inputs
    if name in ('glass', 'cover'):
        I['Base Color'].default_value = (.02, .03, .04, 1) if name == 'glass' else (.05, .06, .07, 1)
        I['Alpha'].default_value = .62 if name == 'glass' else .14
        I['Roughness'].default_value = .08
        m.surface_render_method = 'BLENDED'
        return m
    body = name in ('fuel', 'side', 'front', 'rear', 'top', 'paint')
    if name in FLAT:
        h, r, k = FLAT[name]
        I['Base Color'].default_value = (*lin(h), 1)
        I['Roughness'].default_value, I['Metallic'].default_value = r, k
        if name in ('cowl', 'frame'):       # stay black instead of mirroring the ground
            I['Specular IOR Level'].default_value = .1
    else:
        t = m.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(str(TEX/f'{name}.png'))
        t.interpolation, t.extension = 'Closest', 'EXTEND'
        m.node_tree.links.new(t.outputs['Color'], I['Base Color'])
        I['Roughness'].default_value, I['Metallic'].default_value = (.36, .3) if body else (.35, .1)
        if name in ('side', 'rim', 'brake'):
            q = m.node_tree.nodes.new('ShaderNodeMath')
            q.operation, q.inputs[1].default_value = 'GREATER_THAN', .5
            m.node_tree.links.new(t.outputs['Alpha'], q.inputs[0])
            m.node_tree.links.new(q.outputs[0], I['Alpha'])
    if body:
        I['Coat Weight'].default_value, I['Coat Roughness'].default_value = .25, .22
    return m


def fuel_mask(view, texels):
    """Paint mask of the fuel cap, taken from the mask of the view it lies on."""
    im = bpy.data.images.load(str(TEX/f'{view}_mask.png'))
    px = np.array(im.pixels[:], np.float32).reshape(im.size[1], im.size[0], 4)[texels]
    im = bpy.data.images.new('fuel_mask', px.shape[1], px.shape[0])
    im.pixels.foreach_set(px.ravel())
    im.filepath_raw, im.file_format = str(TEX/'fuel_mask.png'), 'PNG'
    im.save()


def relief_lines():
    """Seams where two parts meet, plus the drawn lines, painted on every body and lamp texture."""
    owners, polys = {}, {}
    back = lambda p: np.array((L/2-p[1], p[0], p[2]))
    for part, faces in PARTS.items():
        for mat, P, N, uv in faces:
            if min(p[0] for p in P) < -1e-6 and mat != 'fuel':
                continue
            Q = [back((abs(p[0]), *p[1:])) for p in P]
            if uv and mat in (*PROJ, 'taillight', 'taillight_panel', 'foglight', 'reflector', 'fuel'):
                polys.setdefault(mat, []).append((Q, uv))
            if part in ('Interior', 'Seat', 'Chassis', 'Spoiler') or mat in ('light', 'bowl'):
                continue
            for a, b in zip(Q, Q[1:]+Q[:1]):
                owners.setdefault(tuple(sorted((tuple(np.round(a, 4)), tuple(np.round(b, 4))))), []).append((part, mat))
    seams = relief.seams(owners)
    if LID:                     # the patch starts as a copy of the plain side texture
        i, src = LID[0], bpy.data.images.load(str(TEX/'side.png'), check_existing=True)
        px = np.array(src.pixels[:], np.float32).reshape(src.size[1], src.size[0], 4)
        px = px[src.size[1]-i[3]:src.size[1]-i[1], i[0]:i[2]]
        im = bpy.data.images.new('fuel', i[2]-i[0], i[3]-i[1], alpha=True)
        im.pixels.foreach_set(px.ravel())
        im.filepath_raw, im.file_format = str(TEX/'fuel.png'), 'PNG'
        im.save()
        fuel_mask('side', np.s_[src.size[1]-i[3]:src.size[1]-i[1], i[0]:i[2]])
    sheets = {m: relief.Sheet(TEX/f'{m}.png', q) for m, q in polys.items()}
    lines = []
    for v in PROJ:
        for l in CAR['views'][v]['lines']:
            if l.get('draw', True) and 'color' not in l and not l['id'].startswith(('seam_', 'door_')):
                for run in build.sample(l['d'], 14):
                    lid = l['id'] == 'fuel_cap'
                    b = LID[1] if lid else UV[v]
                    pts = [np.array(a)+(np.array(c)-a)*k for a, c in zip(run, run[1:]) for k in np.linspace(0, 1, max(2, int(np.hypot(*(np.array(c)-a))/8)+1))[:-1]]+[np.array(run[-1])]
                    for P in relief.trace(sheets['fuel' if lid else v], pts, lambda q: ((q[0]-b[0])/b[2], 1-(q[1]-b[1])/b[3])):
                        lines.append({'id': l['id'], 'kind': l.get('kind', 'seam'), 'width': l.get('width', 1), 'P': P})
    lines = relief.connect(lines, seams)
    if 'roof_line' in F:       # windscreen corner to tailgate corner, bowed towards the centre
        g, R = max(outline('front', 'windscreen'), key=lambda q: q[0]-2*q[1])[0]*U, np.array(skin.grids['roof'])
        x0, x1 = g, R[-1][-1][1]
        at = lambda r, x: np.array([np.interp(x, r[:, 1], r[:, k]) for k in range(3)])
        P = []
        for t in np.linspace(0, 1, 33):
            i = min(int(t*(len(R)-1)), len(R)-2)
            P.append(at(R[i]+(R[i+1]-R[i])*(t*(len(R)-1)-i), x0+(x1-x0)*t-F['roof_line']*4*t*(1-t)))
        go = at(np.array(skin.grids['windscreen'][-2]), x0)-P[0]      # on over the header, down to the glass
        P.insert(0, P[0]+go/np.linalg.norm(go)*.07)
        lines.append({'id': 'roof_line', 'kind': 'seam', 'segs': [(a, b, 1, 1, 1) for a, b in zip(P, P[1:])]})
    get = lambda kind: [q for l in lines if l['kind'] == kind and (l['id'] != 'fuel_cap' or m == 'fuel') for q in l['segs']]
    for m, sh in sheets.items():
        sh.paint(seams+get('seam'), get('crease'), get('ledge'), m.startswith('taillight'), 1.5 if m in ('front', 'rear') else 1)


def export():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    relief_lines()
    mats, report, total = {}, {}, 0
    PIVOT.update({'Hood': V3(F['cowl']['corner'][0], 0, F['cowl']['corner'][2]), 'Tailgate': V3(F['rear_header']['center'], 0, F['roof_z'][-1][1]),
                  **{f'Door_{a}{b}': V3(s, k*.8, .6) for a, s in (('F', 1.43), ('R', 2.47)) for b, k in (('L', -1), ('R', 1))}})
    # Door_F and Door_R group two leaves that open on their own hinges.
    pairs = {g: bpy.data.objects.new(g, None) for g in ('Door_F', 'Door_R') if g+'L' in PARTS}
    for g in pairs.values():
        bpy.context.collection.objects.link(g)
    for part, polys in sorted(PARTS.items()):
        s, x, z = PIVOT.get(part, V3(L/2, 0, 0))
        o = Vector((x, L/2-s, z))
        verts, faces, norms, uvs, idx, names = {}, [], [], [], [], []
        for mat, P, N, uv in polys:
            P = [Vector(p) for p in P]
            n = (P[1]-P[0]).cross(P[2]-P[0])
            order = list(range(len(P)))
            if n.dot(sum((Vector(q) for q in N), Vector())) < 0:
                order = order[::-1]
            f = [verts.setdefault(tuple(round(c, 5) for c in P[i]-o), len(verts)) for i in order]
            # Slivers thinner than 0.06 mm would flip when vertices are welded.
            if len(set(f)) < len(f) or n.length < 6e-5*max((P[i]-P[i-1]).length for i in range(len(P))):
                continue
            if mat not in names:
                names.append(mat)
            faces.append(f)
            idx.append(names.index(mat))
            norms += [N[i] for i in order]
            uvs += [(uv[i] if uv else (0, 0)) for i in order]
        me = bpy.data.meshes.new(part)
        me.from_pydata(list(verts), [], faces)
        for n in names:
            if n not in mats:
                mats[n] = material(n)
            me.materials.append(mats[n])
        layer = me.uv_layers.new(name='UVMap')
        assert len(me.loops) == len(uvs), (part, len(me.loops), len(uvs))
        for i, q in enumerate(uvs):
            layer.data[i].uv = q
        for p, m in zip(me.polygons, idx):
            p.material_index, p.use_smooth = m, True
        me.normals_split_custom_set([Vector(n).normalized() for n in norms])
        ob = bpy.data.objects.new(part, me)
        ob.location = o
        ob.parent = pairs.get(part[:-1])
        bpy.context.collection.objects.link(ob)
        me.calc_loop_triangles()
        report[part] = len(me.loop_triangles)
    out = ROOT/'models'
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'car.blend'), check_existing=False)
    bpy.ops.export_scene.gltf(filepath=str(out/'model.glb'), export_format='GLB', export_yup=True, export_apply=True)
    (out/'paint.json').write_text(json.dumps({'materials': {m: PAINTED[m] for m in sorted(mats) if m in PAINTED}}, indent=1))
    car_paint.finish(out, out/'model.glb')
    (out/'parts.json').write_text(json.dumps(report, indent=1))
    print('TRIANGLES', sum(report.values()), report)


skin = body()
running_gear()
cabin()
extras(skin)
export()
