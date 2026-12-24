"""Build the game car. Run through make.py, which calls Blender with this file."""
import json, math, sys
from contextlib import contextmanager
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path(__file__).resolve().parents[2]/'wrally-car-assets/scripts'), str(Path(__file__).resolve().parents[4]/'scripts')]
import build
import car_paint
import relief
from skin import skin as make_skin, curve, cut, open_edges

ROOT = Path(sys.argv[sys.argv.index('--')+1])
CAR, F = json.loads((ROOT/'design/car.json').read_text()), json.loads((ROOT/'specs/form.json').read_text())
TEX = ROOT/'models/textures'
UV = json.loads((TEX/'uv.json').read_text())
D, U = {k: v/1000 for k, v in CAR['dims'].items()}, CAR['unit_mm']/1000
L, H = D['length'], D['height']
PARTS, PIVOT = {}, {}
HOLLOW_TAIL = str(CAR['decisions']['taillight'].get('value', '')).startswith('modelled') if isinstance(CAR['decisions']['taillight'], dict) else False
PAINTED_LAMP = isinstance(CAR['decisions'].get('headlight'), dict) and str(CAR['decisions']['headlight'].get('value', '')).startswith('painted')
SCREEN = F.get('screen_view', 'front')      # drawing that cuts the windscreen
GRID_GLASS = F.get('windscreen') == 'grid'
SHAPED = 'exhaust' not in build.named(CAR, 'rear') and 'exhaust_tip' in build.named(CAR, 'rear')      # tips that are not round
RIM = (build.bounds(next(s['d'] for s in CAR['parts']['wheel']['shapes'] if s['id'] == 'rim'))[2] if any(s['id'] == 'rim_in' for s in CAR['parts']['wheel']['shapes']) else 64)*U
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
        name = (part+('R' if k > 0 else 'L') if part.startswith('Door_') else part)+(KIT and '_'+KIT.upper())
        PARTS.setdefault(name, []).append((mat, [(p[1]*k, L/2-p[0], p[2]) for p in P], [(n[1]*k, -n[0], n[2]) for n in N], uv))


KIT = ''          # kit under construction. Its parts carry its name at the end


def lid_box():
    """Patch round the fuel cap, on whole texels of the side texture: texel box and drawing box."""
    b, (w, h) = UV['side'], bpy.data.images.load(str(TEX/'side.png'), check_existing=True).size
    q, m = build.bounds(build.named(CAR, 'side')['fuel_cap']), 10
    i = [math.floor((q[0]-m-b[0])/b[2]*w), math.floor((q[1]-m-b[1])/b[3]*h), math.ceil((q[2]+m-b[0])/b[2]*w), math.ceil((q[3]+m-b[1])/b[3]*h)]
    return i, [b[0]+i[0]*b[2]/w, b[1]+i[1]*b[3]/h, (i[2]-i[0])*b[2]/w, (i[3]-i[1])*b[3]/h]


def view_uv(v, p):
    b, q = UV[v], PROJ[v](p)
    return ((q[0]-b[0])/b[2], 1-(q[1]-b[1])/b[3])


def outline(v, name, tol=None):
    """Named drawing outline with only the points its shape needs."""
    tol = tol or F.get('outline_tol', {}).get(name, .5)
    d = name if name[:1] == 'M' else F.get('outlines', {}).get(v, {}).get(name) or build.named(CAR, v)[name]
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
LID = lid_box() if 'fuel' not in F and any(l['id'] == 'fuel_cap' for l in CAR['views']['side']['lines']) else None


def lid_patch(tris):
    """Fuel cap placed by the form as [s, x, radius]. Its square patch lies flat on the surface there, so the cap stays round."""
    s, x, r = F['fuel']
    c, n = top_point(tris, s, x)
    e = V3(1, 0, 0)-n*n[0]
    e = e/np.linalg.norm(e)
    px = UV['top'][2]/bpy.data.images.load(str(TEX/'top.png'), check_existing=True).size[0]*.6        # finer than the paint around it, so a small circle reads round
    half = math.ceil((r/U+4)/px)
    return {'c': c, 'n': n, 'e': e, 'f': np.cross(n, e), 'h': half*px, 'texels': half*2, 'r': r/U}


def top_point(tris, s, x):
    """Point and normal of the upper surface seen from above."""
    for t in sorted(tris, key=lambda t: t['grid'] == 'lower'):      # the flank only when nothing above it is there
        a, b, c = (p[:2] for p in t['P'])
        M = np.array([b-a, c-a]).T
        if t['grid'] in ('roof', 'side', 'shoulder', 'lower') and abs(np.linalg.det(M)) > 1e-12:
            u, v = np.linalg.solve(M, [s-a[0], x-a[1]])
            if min(u, v, 1-u-v) > -1e-6:
                c, n = (sum(k*np.array(q) for k, q in zip((1-u-v, u, v), t[key])) for key in ('P', 'N'))
                return c, n/np.linalg.norm(n)


def lid_uv(p, L):
    q = (np.array(p)-L['c'])/U
    return (q @ L['e'], q @ L['f'])


def to_sill(poly, push):
    """Lower edge of a side window moved onto the foot of the cabin, so no strip of paint and no black spill is left there."""
    foot, belt, out = curve(F['foot']), list(zip(*F['belt'])), []
    for a, b in zip(poly, poly[1:]+poly[:1]):
        low = all(p[1] > np.interp(p[0], *belt)-8 for p in (a, b))
        n = max(1, math.ceil(abs(b[0]-a[0])/28)) if low else 1
        out += [(a[0]+(b[0]-a[0])*k/n, a[1]+(b[1]-a[1])*k/n) for k in range(n)]
    res, (s0, s1) = [], F.get('sill_fade', (2.8, 3.15))
    for x, y in out:
        up = np.interp(x, *belt)-y                      # height over the drawn belt
        w = min(max((x*U-s0)/(s1-s0), 0), 1)
        w = 1-w*w*(3-2*w)                               # towards the rear the drawn edge takes over
        k = w*min(max((20-up)/12, 0), 1)
        res.append((x, y+k*((H-foot(x*U)[1])/U-np.interp(x, *belt)+push)))
    return res


def body():
    global FUEL
    prof = build.sample(build.named(CAR, 'side')['silhouette'], 12)[0]
    top = sorted({round(x*U, 4): H-y*U for x, y in prof if y < 200 and x < 320}.items())
    skin = make_skin(F, lambda s: float(np.interp(s, *zip(*top))))
    tris = skin.triangles()
    if gaps := open_edges(tris):
        print('OPEN EDGES', len(gaps), gaps[:6])
    # JOIN lines printed below are where the side drawing meets the front and rear ones.
    # Change drawing on one whole column at each corner, so the join is a straight line.
    g, faces, deck = skin.grids['lower'], {}, 'deck' in F
    sail = next(j for j, p in enumerate(skin.grids['side'][0]) if p[0] >= F['blend'][0]-.2) if deck else 0
    for j in range(len(g[0])-1):
        a, b = np.array(g[3][j]), np.array(g[3][j+1])
        faces[j] = 'side' if abs(b[0]-a[0]) > abs(b[1]-a[1]) else 'front' if a[0] < L/2 else 'rear'
    for t in tris:
        n, g = np.abs(t['n']), t['grid']
        t['view'] = {'hood': 'top', 'roof': 'top', 'fillet': 'top', 'windscreen': SCREEN, 'backlight': 'rear', 'side': 'side'}.get(g) or \
            ('top' if g == 'shoulder' and n[2] > .8 else faces[t['col']] if g == 'lower' else 'side' if n[1] > n[0]*.9 else 'rear')
        # Whole rows and columns change drawing, never single triangles, so no patchwork appears.
        if deck and (g in ('backlight', 'shoulder') or g == 'side' and t['col'] >= sail or
                     g == 'lower' and any(t['row'] >= r and max(p[0] for p in t['P']) <= s+1e-6 for s, r in F['top_rows'])):
            t['view'] = 'top'
    for j in range(1, len(faces)):
        if faces[j] != faces[j-1]:
            print('JOIN', faces[j-1], faces[j], [(round(r[j][0]/U), round(r[j][1]/U), round((H-r[j][2])/U)) for r in skin.grids['lower'][::2]])
    mid = lambda t: sum(t['P'])/3
    if 'tail_edge' in F:
        tris = cut(tris, outline('rear', F['tail_edge']['path'], .25), FACE, lambda t: t['grid'] == 'lower' and mid(t)[0] > 3.9 and t['n'][0] > .2, 'tail_face')
    on = lambda grids, a=-9, b=9: lambda t: t['grid'] in grids and a < mid(t)[0] < b
    for v, name, use in (('front', 'headlight', on(['lower'], -1, 1.0)), *(() if 'lamp_disc' in F or PAINTED_LAMP else (('front', 'headlight_drl', on(['lower'], -1, 1.0)),)), ('front', 'foglight', on(['lower'], -1, .52)),
                         ('rear', 'taillight_panel', lambda t: t['view'] == 'rear' and on(['lower'], 3.5)(t)),
                         ('side', 'taillight', lambda t: t['view'] == 'side' and on(['lower'], 3.5)(t)), ('rear', 'reflector', on(['lower'], 3.9)),
                         ('side', 'dlo', on(['side'] if deck else ['side', 'shoulder'])), ('side', 'glass_front', on(['side'])), ('side', 'glass_rear', on(['side'])), ('side', 'glass_quarter', on(['side'])),
                         (SCREEN, 'windscreen', on(['windscreen'])), ('top', 'backlight', on(['roof'])) if deck else ('rear', 'backlight', on(['backlight']))):
        if name not in build.named(CAR, v) or HOLLOW_TAIL and name == 'taillight':
            continue
        if name == 'windscreen' and GRID_GLASS:     # the grid is the glass, so its edges are the edges of roof, pillar and hood
            tris = [{**t, 'tag': t['tag'] | {name}} if t['grid'] == name else t for t in tris]
            continue
        if name == 'backlight' and 'glass_top' in F:    # same for the rear glass: from its row to the end of the roof, without the outer column
            tris = [{**t, 'tag': t['tag'] | {name}} if t['grid'] == 'roof' and t['row'] >= skin.glass_row and t['col'] < skin.K-1 else t for t in tris]
            continue
        poly = outline(v, name)
        if deck and v == 'side' and name.startswith(('dlo', 'glass_')):
            poly = to_sill(poly, 1.5 if name == 'dlo' else 0)
        tris = cut(tris, poly, PROJ[v], use, name)
        if name == 'headlight' and F.get('plain_cover'):       # the clear cover does not need the outline of the light strip
            COVER.extend(t for t in tris if 'headlight' in t['tag'])
    if 'intake' in F:
        tris = cut(tris, outline('top', next(q['d'] for q in CAR['views']['top']['front'] if q['id'] == 'intake'), .6), PROJ['top'], on(['shoulder'], 2.5), 'intake')
    if 'exhaust' in F and SHAPED:
        hole = outline('rear', 'exhaust_tip')
        tris = cut(tris, hole, FACE, lambda t: on(['lower'], 3.9)(t) and t['n'][0] > .3, 'exhaust')
    elif 'exhaust' in F:
        x0, y0, x1, y1 = build.bounds(build.named(CAR, 'rear')['exhaust'])
        r, n = (x1-x0)/2*1.16, 10
        hole = [((x0+x1)/2+r*math.cos(2*math.pi*k/n), (y0+y1)/2+r*math.sin(2*math.pi*k/n)) for k in range(n)]
        tris = cut(tris, hole, FACE, lambda t: on(['lower'], 3.9)(t) and t['n'][0] > .3, 'exhaust')
    # Black plastic from the hood to the glass, across to the pillars
    g = build.bounds(build.named(CAR, 'front')['windscreen'])
    tris = tris if SCREEN == 'top' or GRID_GLASS else cut(tris, [(0, g[3]), (g[2], g[3]), (g[2]+12, g[3]+22), (g[2]+12, g[3]+60), (0, g[3]+60)], PROJ['front'], on(['windscreen']), 'cowl')
    C = F['cuts']
    belt = F.get('belt') or sorted(p for p in outline('side', 'dlo') if p[1] > 95)
    above = lambda t: SIDE(mid(t))[1] < np.interp(SIDE(mid(t))[0], *zip(*belt))+.6
    for name, v, use in (('hood', 'top', on(['hood'])), ('bumper_front', 'side', on(['lower'], -1, 1.0)), ('bumper_rear', 'side', on(['lower'], 3.5)),
                         ('hatch', 'rear', on(['lower'] if 'glass_top' in F else ['lower', 'shoulder', 'backlight'], 3.7)), ('hatch_top', 'top', on(['roof', 'shoulder', 'side', 'backlight'], 2.8)), ('rear_frame', 'top', on(['roof', 'shoulder', 'side', 'backlight'], 2.6)), ('flap', 'top', on(['shoulder'], 3.9)), ('flap_gap', 'top', on(['shoulder'], 3.9)),
                         ('door_front', 'side', on(['lower', 'shoulder', 'side'], 1, 3.3)), ('door_wing', 'side', on(['lower', 'shoulder'], 1, 3.3)), ('door_rear', 'side', on(['lower', 'shoulder', 'side'], 2, 3.8)),
                         ('door_cab', 'side', on(['side'], 1, 3.3)), ('door_roof', 'top', on(['roof'], 1, 3.3))):
        if name in C:
            # A door with its own window outline never cuts the pillars, and a lid under fixed glass never cuts the glass.
            if name == 'door_front' and 'door_window' in C:
                tris = cut(tris, outline(v, C['door_window'], .8), PROJ[v], lambda t: t['grid'] == 'side' and 'dlo' in t['tag'], name)
                use = on(['lower', 'shoulder'], 1, 3.3)
            elif name == 'hatch_top' and F.get('rear_glass') == 'fixed':
                use = (lambda f: lambda t: f(t) and 'backlight' not in t['tag'])(use)
            tris = cut(tris, outline(v, C[name], .8), PROJ[v], use, name)
    for name in ('side_duct_rim', 'side_duct') if 'side_duct' in F else ():
        tris = cut(tris, outline('side', name, .3), SIDE, on(['lower'], 2.2, 3.5), name)
    if 'glass_frame' in F:      # black frame of even width along the mesh edge of the rear glass, never a painted one
        G = [np.array(PROJ['top'](p)) for p in [*skin.grids['roof'][skin.glass_row][:skin.K], *[r[skin.K-1] for r in skin.grids['roof'][skin.glass_row+1:]], *skin.grids['roof'][-1][:skin.K-1][::-1]]]
        w, clear = F['glass_frame']/U, lambda t: 'backlight' not in t['tag'] and on(['roof', 'side', 'shoulder', 'backlight'], 2.8)(t)
        go = [(b-a)/np.linalg.norm(b-a) for a, b in zip(G, G[1:])]
        go = [np.array([0., 1])]+go+[np.array([0., -1])]
        ring = []
        for q, a, b in zip(G, go, go[1:]):
            m = V3(a[1]+b[1], -a[0]-b[0], 0)[:2]*-1
            m = m/np.linalg.norm(m)
            ring.append(tuple(q+m*w/max(.5, m @ np.array([-a[1], a[0]]))))
        tris = cut(tris, [(ring[0][0], -9), *ring, (ring[-1][0], -9)], PROJ['top'], clear, 'rim')
        if GRID_GLASS:          # and a strip along the top of the windscreen
            top = [np.array(PROJ['top'](p)) for p in skin.grids['roof'][0]]
            tris = cut(tris, [(top[0][0], -9), (top[0][0]+w, -9), *((q[0]+w, q[1]) for q in top), tuple(top[-1]), *map(tuple, top[-2::-1])], PROJ['top'], on(['roof'], 1.9, 2.8), 'rim')
    for i, q in enumerate(F.get('inlays', ())):             # flat pieces with clean edges, drawn in the top view. The last one wins
        for d in q['d'] if isinstance(q['d'], list) else [q['d']]:
            tris = cut(tris, outline('top', d, q.get('tol', .35)), PROJ['top'], lambda t: on(['roof', 'side', 'shoulder'], 2.2)(t) and not t['tag'] & {'backlight', 'rim', 'dlo'} and
                       (not q.get('inside') or any(k.startswith('inlay') for k in t['tag'])), f'inlay{i}')
    if LID:
        x, y, w, h = LID[1]
        tris = cut(tris, [(x, y), (x+w, y), (x+w, y+h), (x, y+h)], SIDE, lambda t: t['view'] == 'side' and on(['lower', 'shoulder'], 3.4)(t), 'fuel')
    FUEL = lid_patch(tris) if 'fuel' in F else None
    if FUEL:
        h = FUEL['h']
        tris = cut(tris, [(-h, -h), (h, -h), (h, h), (-h, h)], lambda p: lid_uv(p, FUEL),
                   lambda t: np.linalg.norm(mid(t)-FUEL['c']) < .25 and t['n'] @ FUEL['n'] > .4, 'fuel')
    for t in tris:
        tag, g = t['tag'], t['grid']
        if GULL:                # the cabin side has its own cut, and the strip at its foot goes with the door
            tag = t['tag'] = tag-{'door_front', 'door_rear'} if g == 'side' else tag
        elif g == 'side' and 'dlo' not in tag if deck else g in ('side', 'shoulder') and 'dlo' not in tag and above(t):
            tag = t['tag'] = tag-{'door_front', 'door_rear'}      # roof rail and pillars stay on the body
        if 'door_wing' in tag:      # wing beside the front corner of the window, which seen from the side lies in the door
            tag = t['tag'] = tag-{'door_front'}
        wrap = next((w for w in ('headlight', 'foglight', 'taillight_panel', 'taillight', 'reflector') if w in tag), None)
        glass = [w for w in tag if w.startswith('glass_') or w in ('windscreen', 'backlight')]
        part = 'Door_F' if not glass and tag & {'door_cab', 'door_roof'} else 'Tailgate' if deck and 'backlight' in glass and F.get('rear_glass') != 'fixed' else {'glass_front': 'Door_F', 'glass_rear': 'Door_R'}.get(glass[0], 'Glass') if glass else 'Hood' if g == 'hood' and ('hood' in tag or 'hood' not in C) else 'Headlight' if wrap == 'headlight' else 'Taillight' if wrap in ('taillight', 'taillight_panel') else \
            'Tailgate' if tag & {'hatch', 'hatch_top'} or g == 'backlight' and 'rear_frame' not in C and 'glass_top' not in F else 'Bumper_F' if 'bumper_front' in tag else 'Bumper_R' if 'bumper_rear' in tag else \
            'Door_F' if 'door_front' in tag else 'Door_R' if 'door_rear' in tag else 'Body'
        t['own'] = tag, g, wrap, glass, part
    EDGE = []
    if 'tail_edge' in F:
        tris = healed(tris, 3.9)
        EDGE = lip(tris)
    if 'thin' in F:
        tris = thinned(tris, **F['thin'])
    for t in tris:
        tag, g, wrap, glass, part = t['own']
        if GULL and part == 'Door_F':
            LEAF.append(t)
        if part == 'Headlight' and not PAINTED_LAMP:
            lamp(t)
        elif part == 'Taillight' and HOLLOW_TAIL:
            tail_lamp(t)
        elif 'intake' in tag:
            DUCT.append(t)
        elif 'side_duct' in tag:
            SIDE_DUCT.append(t)
        elif 'side_duct_rim' in tag:
            add(part, 'carbon', t['P'], t['N'])
        elif 'exhaust' in tag:
            add(part, 'dark', [p-V3(PIPE, 0, 0) for p in t['P']], t['N'])
            HOLES.append(t)
        elif 'flap' in tag and part == F['flap'].get('base', 'Tailgate'):
            add('Spoiler', t['view'], t['P'], t['N'], [view_uv(t['view'], p) for p in t['P']])
            FLAP.append(t)
        elif 'flap_gap' in tag:     # the open joint round the moving spoiler
            add(part, 'frame', t['P'], t['N'])
        elif glass:
            add(part, 'glass', t['P'], t['N'])
        elif look := 'frame' if 'rim' in tag else next((q['mat'] for i, q in reversed(list(enumerate(F.get('inlays', ())))) if f'inlay{i}' in tag), None):
            add(part, look, t['P'], t['N'])
        elif 'dlo' in tag or 'cowl' in tag or 'rear_frame' in tag:
            add(part, 'cowl' if 'cowl' in tag else 'frame', t['P'], t['N'])
        elif wrap:
            b, look = UV[wrap], SIDE if wrap == 'taillight' else FACE
            add(part, wrap, t['P'], t['N'], [((look(p)[0]-b[0])/b[2], 1-(look(p)[1]-b[1])/b[3]) for p in t['P']])
        elif 'fuel' in tag and FUEL:
            k, h = {'right': 1, 'left': -1}[CAR['fuel_side']], FUEL['h']
            add(part, 'fuel', t['P'], t['N'], [((u+h)/(2*h), (v+h)/(2*h)) for u, v in (lid_uv(p, FUEL) for p in t['P'])], only=k)
            add(part, t['view'], t['P'], t['N'], [view_uv(t['view'], p) for p in t['P']], only=-k)
        elif 'fuel' in tag:         # the cap is on one side only, so that side gets its own patch of texture
            k, (x, y, w, h) = {'right': 1, 'left': -1}[CAR['fuel_side']], LID[1]
            add(part, 'fuel', t['P'], t['N'], [((SIDE(p)[0]-x)/w, 1-(SIDE(p)[1]-y)/h) for p in t['P']], only=k)
            add(part, 'side', t['P'], t['N'], [view_uv('side', p) for p in t['P']], only=-k)
        else:
            add(part, t['view'], t['P'], t['N'], [view_uv(t['view'], p) for p in t['P']])
    for t in COVER:
        add('Headlight', 'cover', t['P'], t['N'])
    global SURFACE
    SURFACE = body_x(tris)
    if not PAINTED_LAMP:
        rims(tris)
    if HOLLOW_TAIL:
        tail_rims()
    if HOLES:
        exhaust(hole)
    if DUCT:                    # the floor slopes down towards the back, where the air goes in
        s0, s1 = (f(p[0] for t in DUCT for p in t['P']) for f in (min, max))
        a, b = F['intake']
        tray('Body', DUCT, lambda p: V3(0, 0, -a-(b-a)*(p[0]-s0)/(s1-s0)), 'lampbed', PROJ['top'])
    if SIDE_DUCT:               # shallow at the front tip and deep at the back, where it meets the wheel arch
        s0, s1 = (f(p[0] for t in SIDE_DUCT for p in t['P']) for f in (min, max))
        a, b = F['side_duct']
        tray('Body', SIDE_DUCT, lambda p: V3(0, -a-(b-a)*(p[0]-s0)/(s1-s0), 0), 'side', SIDE, uv=lambda p: view_uv('side', p))
    for q in EDGE:
        add(*q)
    if 'scoop' in F:
        scoop(tris)
    if FLAP:
        flap()
    if GULL:
        gullwing()
    if 'slats' in F:
        slats(tris)
    if 'fins' in F:
        fins(tris)
    skin.tris = tris
    return skin


LAMP, TAIL, HOLES, FLAP, DUCT, SIDE_DUCT, LEAF, COVER, FUEL = [], [], [], [], [], [], [], [], None
GULL = 'door_roof' in F['cuts']         # doors that take a piece of the roof with them
PIPE = .1                               # depth of the exhaust openings
AIM = V3(*F.get('lamp_aim', (-1, .7, 0)))
AIM = AIM/np.linalg.norm(AIM)           # where the lamp looks
DEEP = -AIM*F.get('lamp_depth', .1)                           # the bowl goes straight back, so its roof never covers the projector


def lamp(t):
    """Clear cover flush with the body, a light strip just behind it and an open bowl below."""
    if not COVER:
        add('Headlight', 'cover', t['P'], t['N'])
    if 'lamp_disc' in F:
        LAMP.append(t)
        return
    if 'headlight_drl' in t['tag']:
        add('Headlight', 'light', [p-n*.004 for p, n in zip(t['P'], t['N'])], t['N'])
        return
    b = UV['headlight']
    uv = [((FACE(p)[0]-b[0])/b[2], 1-(FACE(p)[1]-b[1])/b[3]) for p in t['P']]
    add('Headlight', 'headlight', [p+DEEP for p in t['P']], t['N'], uv)
    LAMP.append(t)


def tail_lamp(t):
    """Open recess. The panel drawing lies on its floor."""
    TAIL.append(t)


def tail_rims():
    """Walls of the recess, and the light rings standing on its floor."""
    deep = V3(-F['tail_depth'], 0, 0)
    b = UV['taillight_panel']
    tray('Taillight', TAIL, lambda p: deep, 'taillight_panel', FACE, lambda p: ((FACE(p)[0]-b[0])/b[2], 1-(FACE(p)[1]-b[1])/b[3]))
    x0, y0, x1, y1 = build.bounds(build.named(CAR, 'rear')['taillight'])
    hole = build.bounds(build.named(CAR, 'rear')['taillight_hole'])
    x, z, r, q = (x0+x1)/2*U, H-(y0+y1)/2*U, (x1-x0)/2*U, (hole[2]-hole[0])/2*U
    P = np.vstack([t['P'] for t in TAIL])
    at = lambda x: min(P[np.argsort(np.hypot(P[:, 1]-x, P[:, 2]-z))[:3]][:, 0])
    a = V3(1, (at(x-r)-at(x+r))/(2*r), 0)       # square to the tail, so the ring stays below its edge
    c = V3(at(x)-.014, x, z)
    lathe('Taillight', c, a, [(r*.97, -.03), (r*.97, 0), ((r+q)/2, .004), (q, 0), (q, -.03)], 12, ['stop', 'glow', 'glow', 'stop'])
    lathe('Taillight', c, a, [(q, -.022), (0, -.022)], 12, ['bowl'])


def walls(part, tris, outlines, deep, also=lambda m: False):
    """Close the sides of a recess along its drawn outline."""
    def near(p, poly):
        p = np.array(p)
        for a, b in zip(poly, poly[1:]+poly[:1]):
            a, b = np.array(a), np.array(b)
            k = np.clip((p-a) @ (b-a)/((b-a) @ (b-a)), 0, 1)
            if np.linalg.norm(p-a-(b-a)*k) < .4:
                return True
        return False
    edges = {}
    for t in tris:
        for i in range(3):
            a, b = t['P'][i], t['P'][(i+1) % 3]
            k = tuple(sorted((tuple(np.round(a, 5)), tuple(np.round(b, 5)))))
            edges.setdefault(k, []).append((a, b))
    for e in edges.values():
        a, b = e[0]
        m = (a+b)/2
        # Only the outer outline gets a wall: a drawn edge, or the top edge of the body.
        if len(e) == 1 and (any(near(FACE(m), o) for o in outlines) or also(m)):
            add(part, 'lampwall' if part == 'Headlight' and 'lamp_wall' in F else 'bowl', [a, b, b+deep, a+deep])


def exhaust(hole):
    """One round tip on each side, standing in an opening of the diffuser."""
    walls('Bumper_R', HOLES, [hole], V3(-PIPE, 0, 0))
    if SHAPED:
        return shaped_tip(hole)
    x0, y0, x1, y1 = build.bounds(build.named(CAR, 'rear')['exhaust'])
    x, z, r = (x0+x1)/2*U, H-(y0+y1)/2*U, (x1-x0)/2*U
    c = V3(max(p[0] for t in HOLES for p in t['P'])+F['exhaust'], x, z)
    lathe('Exhaust', c, V3(1, 0, 0), [(r, -.09), (r, -.006), (r*.94, 0), (r*.84, -.004), (r*.8, -.075), (0, -.075)], 10, ['metal', 'chrome', 'chrome', 'pipe', 'pipe'])


def shaped_tip(hole):
    """A tip that follows its drawn outline: bright lip, dark inside. One on each side of the centre."""
    c = np.mean(hole, 0)
    s = max(p[0] for t in HOLES for p in t['P'])+F['exhaust']
    at = lambda k, back: [V3(s-back, *((c+(np.array(p)-c)*k)*(U, -U)+(0, H))) for p in hole]
    outer, front, lip, inside = at(1, .09), at(1, .004), at(.93, 0), at(.8, .006)
    end = at(.76, .075)
    mid = V3(s, c[0]*U, H-c[1]*U)
    for a, b, mat, out in ((outer, front, 'metal', 1), (front, lip, 'chrome', 1), (lip, inside, 'chrome', 0), (inside, end, 'pipe', -1)):
        for i in range(len(hole)):
            j = (i+1) % len(hole)
            P = [a[i], a[j], b[j], b[i]]
            n = np.cross(P[2]-P[0], P[3]-P[1])
            want = V3(1, 0, 0) if out == 0 or mat == 'chrome' else (sum(P)/4-mid)*V3(0, 1, 1)*out
            add('Exhaust', mat, P, [n/np.linalg.norm(n)*(1 if n @ want > 0 else -1)]*4)
    _, _, faces, *_ = delaunay_2d_cdt([Vector(p) for p in hole], [(i, (i+1) % len(hole)) for i in range(len(hole))], [], 1, 1e-6)
    for f in faces:
        add('Exhaust', 'pipe', [end[i] for i in f], [V3(1, 0, 0)]*len(f))


def border(tris, tol):
    """Outer edge of a patch in order, with only the points it needs. The centre plane is left open."""
    n, key = {}, lambda p: tuple(np.round(p, 5))
    for t in tris:
        for i in range(3):
            a, b = t['P'][i], t['P'][(i+1) % 3]
            n.setdefault(tuple(sorted((key(a), key(b)))), []).append((a, b))
    go = {key(e[0][0]): e[0] for e in n.values() if len(e) == 1 and max(e[0][0][1], e[0][1][1]) > 1e-4}

    def thin(q):
        a, t = q[0], q[-1]-q[0]
        off = [np.linalg.norm(np.cross(p-a, t))/max(1e-9, np.linalg.norm(t)) for p in q[1:-1]]
        i = int(np.argmax(off)) if off else 0
        return [q[0], q[-1]] if not off or off[i] < tol else thin(q[:i+2])[:-1]+thin(q[i+1:])
    out = []
    while go:
        ends = {key(b) for _, b in go.values()}
        k, path = next((k for k in go if k not in ends), next(iter(go))), []
        while k in go:
            a, last = go.pop(k)
            path.append(a)
            k = key(last)
        path.append(last)
        far = int(np.argmax([np.linalg.norm(p-path[0]) for p in path]))
        out.append(thin(path[:far+1])[:-1]+thin(path[far:]) if 0 < far < len(path)-1 else thin(path))
    return max(out, key=lambda q: sum(np.linalg.norm(b-a) for a, b in zip(q, q[1:])))      # the rest are joints inside the patch


def healed(tris, s0, gap=4e-4):
    """Join the corners aft of s0 that the cuts left apart: they drop needles, so an edge can face two shorter ones."""
    key, near = lambda p: tuple(np.round(p, 5)), [t for t in tris if max(p[0] for p in t['P']) > s0]
    far = [t for t in tris if max(p[0] for p in t['P']) <= s0]

    def loose():
        n = {}
        for t in near:
            for i in range(3):
                a, b = t['P'][i], t['P'][(i+1) % 3]
                n.setdefault(tuple(sorted((key(a), key(b)))), []).append((t, i))
        return [e[0] for k, e in n.items() if len(e) == 1 and max(k[0][1], k[1][1]) > 1e-4]
    knots, to = [], {}
    for t, i in loose():
        for p in (t['P'][i], t['P'][(i+1) % 3]):
            if key(p) not in to:
                q = next((k for k in knots if np.linalg.norm(k-p) < gap), None)
                if q is None:
                    knots.append(p)
                to[key(p)] = p if q is None else q
    for t in near:
        t['P'] = [to.get(key(p), p) for p in t['P']]
    near = [t for t in near if len({key(p) for p in t['P']}) == 3]
    for _ in range(6):
        K, cuts = np.array(knots), {}
        for t, i in loose():
            a, b = t['P'][i], t['P'][(i+1) % 3]
            u = np.clip(((K-a) @ (b-a))/((b-a) @ (b-a)), 0, 1)
            on = [j for j in np.flatnonzero(np.linalg.norm(K-a-u[:, None]*(b-a), axis=1) < gap) if min(np.linalg.norm(K[j]-a), np.linalg.norm(K[j]-b)) > gap]
            if on and id(t) not in cuts:
                cuts[id(t)] = i, K[on[0]], u[on[0]]
        if not cuts:
            break
        out = []
        for t in near:
            if id(t) not in cuts:
                out.append(t)
                continue
            i, p, u = cuts[id(t)]
            (a, b, c), (na, nb, nc) = ([t[k][(i+j) % 3] for j in range(3)] for k in 'PN')
            n = na*(1-u)+nb*u
            n = n/np.linalg.norm(n)
            for P, N in (([a, p, c], [na, n, nc]), ([p, b, c], [n, nb, nc])):
                if len({key(q) for q in P}) == 3 and np.linalg.norm(np.cross(P[1]-P[0], P[2]-P[0])) > 1e-10:
                    out.append({**t, 'P': P, 'N': N, 'tag': set(t['tag'])})
        near = out
    return far+near


def lip(tris):
    """Sharp edge round the tail panel: the panel sinks behind the drawn edge, and a small bevel and a wall join both.
    Moves the panel and splits the normals along the edge. Returns the bevel and the wall, ready to add."""
    M, key, unit = F['tail_edge'], lambda p: tuple(np.round(p, 5)), lambda v: v/max(1e-12, np.linalg.norm(v))
    low, high = (H-y*U for y in M['fade'])

    def share(p):               # the panel comes back to the surface at the bottom, over the diffuser
        k = min(1, max(0, (p[2]-low)/(high-low)))
        return k*k*(3-2*k)
    count, outer = {}, {}
    for t in tris:
        for i in range(3):
            a, b, c = (t['P'][(i+k) % 3] for k in range(3))
            k = tuple(sorted((key(a), key(b))))
            if 'tail_face' in t['tag']:
                count.setdefault(k, []).append((a, b, c))
            else:
                outer[k] = t
    edges = [(*e[0], outer.get(k)) for k, e in count.items() if len(e) == 1 and max(e[0][0][1], e[0][1][1]) > 1e-4 and share(e[0][0])+share(e[0][1]) > 1e-3]
    if lost := [tuple(np.round(e[0], 3)) for e in edges if e[3] is None]:
        print('TAIL EDGE has no neighbour at', lost[:6])
    edges = [e for e in edges if e[3] is not None]
    into, top = {}, set()
    for a, b, c, t in edges:
        n = V3(0, -(b-a)[2], (b-a)[1])
        n = unit(n*(1 if n @ (c-a) > 0 else -1))
        for p in (a, b):
            into[key(p)] = into.get(key(p), 0)+n*np.linalg.norm(b-a)
            if t['grid'] == 'shoulder':
                top.add(key(p))
    into = {k: unit(v*V3(0, k[1] > 1e-4, 1)) for k, v in into.items()}
    sums = {}                   # where deck and panel meet, each one keeps its own direction
    for t in tris:
        side = 'tail_face' in t['tag']
        for i, p in enumerate(t['P']):
            if key(p) in top and (side or t['grid'] == 'shoulder'):
                u, v = unit(t['P'][(i+1) % 3]-p), unit(t['P'][(i+2) % 3]-p)
                q = (key(p), side)
                sums[q] = sums.get(q, 0)+t['n']*math.acos(max(-1, min(1, u @ v)))
    for t in tris:
        side = 'tail_face' in t['tag']
        if any(key(p) in top for p in t['P']):
            t['N'] = [unit(sums[key(p), side]*V3(1, p[1] > 1e-4, 1)) if (key(p), side) in sums and (side or t['grid'] == 'shoulder') else n for p, n in zip(t['P'], t['N'])]
        # further down the surface is one curve, so the light has to break at the edge
        t['N'] = [unit(n+into[key(p)]*(M['break']*share(p)*(1 if side else -1))) if key(p) in into and key(p) not in top else n for p, n in zip(t['P'], t['N'])]
        if side:
            t['P'] = [p-V3(M['depth']*share(p), 0, 0) for p in t['P']]
    out, (aft, wide) = [], M['bevel']
    for a, b, c, t in edges:
        part, Q = 'Bumper_R' if 'bumper_rear' in t['tag'] else 'Body', []
        for p in (a, b):
            n, k = into[key(p)], share(p)
            Q.append((p, p+(V3(aft, 0, 0)+n*wide)*k, p-V3(M['depth']*k, 0, 0), unit(V3(wide, 0, 0)-n*aft), n))
        (a, a1, a2, na, wa), (b, b1, b2, nb, wb) = Q
        out += [(part, 'lip', [a, b, b1, a1], [na, nb, nb, na]), (part, 'lampbed', [a1, b1, b2, a2], [wa, wb, wb, wa])]
    print('TAIL EDGE', len(edges))
    return out


def tray(part, tris, deep, floor, look, uv=None, blade=False, tol=.0015):
    """Walls along the border of a patch and one simple floor at deep(p) below it. blade: the same shape seen from outside."""
    N = {tuple(np.round(p, 5)): n for t in tris for p, n in zip(t['P'], t['N'])}
    side = -1 if blade else 1
    path = border(tris, tol)
    mid = sum(path)/len(path)
    if min(p[1] for p in path) < 1e-4:
        mid = mid*V3(1, 0, 1)
    for a, b in zip(path, path[1:]):
        da, db = deep(a), deep(b)
        n = np.cross(b-a, da+db)
        n = n/np.linalg.norm(n)*side*(1 if n @ (mid-(a+b)/2) > 0 else -1)
        add(part, 'bowl', [a, b, b+db, a+da], [n]*4)
    q = path[:-1] if np.linalg.norm(path[0]-path[-1]) < 1e-5 else path
    _, _, faces, *_ = delaunay_2d_cdt([Vector(look(p)) for p in q], [(i, (i+1) % len(q)) for i in range(len(q))], [], 1, 1e-6)
    for f in faces:
        P = [q[i]+deep(q[i]) for i in f]
        add(part, floor, P, [N[tuple(np.round(q[i], 5))]*side for i in f], uv and [uv(p) for p in P])


def scoop(tris):
    """Air scoop on the rear glass. Rows of [s, half width, height] over the surface, the first one is the open mouth."""
    def ring(s, w, h, k=1, base=-.006):
        z = lambda x: top_point(tris, s, x)[0][2]
        return [V3(s, w*k, z(w)+base), V3(s, w*.97*k, z(w)+h*.62), V3(s, w*.7*k, z(0)+h*.95-(1-k)*.05), V3(s, 0, z(0)+h-(1-k)*.05)]
    R = [ring(*q) for q in F['scoop']]
    out = [V3(0, 1, .1), V3(0, .9, .45), V3(0, .4, .9), V3(0, 0, 1)]
    out = [n/np.linalg.norm(n) for n in out]
    for a, b in zip(R, R[1:]):
        for k in range(3):
            add('Tailgate', 'gloss', [a[k], b[k], b[k+1], a[k+1]], [out[k], out[k], out[k+1], out[k+1]])
    s, w, h = F['scoop'][0]
    lip, end = ring(s, w, h, .87, .008), ring(s+.1, w, h-.012, .8, .004)
    for k in range(3):
        add('Tailgate', 'gloss', [R[0][k], R[0][k+1], lip[k+1], lip[k]], [V3(-1, 0, 0)]*4)
        add('Tailgate', 'bowl', [lip[k], lip[k+1], end[k+1], end[k]], [-out[k], -out[k+1], -out[k+1], -out[k]])
    add('Tailgate', 'gloss', [R[0][0], lip[0], lip[0]*V3(1, 0, 1), R[0][0]*V3(1, 0, 1)], [V3(-1, 0, 0)]*4)
    add('Tailgate', 'bowl', [lip[0], end[0], end[0]*V3(1, 0, 1), lip[0]*V3(1, 0, 1)], [V3(0, 0, 1)]*4)
    add('Tailgate', 'pipe', [end[0], end[1], end[2], end[3], end[0]*V3(1, 0, 1)], [V3(-1, 0, 0)]*5)


def fins(tris):
    """Upright plates on the diffuser. Each line is [x, y] in the rear drawing, from top to bottom."""
    M = F['fins']
    T = [t['P'] for t in tris if t['grid'] == 'lower' and t['n'][0] > .2 and t['P'][0][0] > L/2]

    def tail(x, z):
        for p, q, r in T:
            A = np.array([[q[1]-p[1], r[1]-p[1]], [q[2]-p[2], r[2]-p[2]]])
            if abs(np.linalg.det(A)) > 1e-12:
                u, v = np.linalg.solve(A, [x-p[1], z-p[2]])
                if min(u, v, 1-u-v) > -1e-4:
                    return p[0]+u*(q[0]-p[0])+v*(r[0]-p[0])
    side = V3(0, M['thick']/2, 0)
    for line in M['lines']:
        P = [(x*U, H-y*U) for x, y in line]
        root = [V3(tail(x, z)-.006, x, z) for x, z in P]
        tip = [r+V3(.006+M['depth']*k, 0, 0) for r, k in zip(root, M['taper'])]
        for a, b, c, d in zip(root, root[1:], tip[1:], tip):
            add('Diffuser' if KIT else 'Bumper_R', 'carbon', [a+side, b+side, c+side, d+side], [V3(0, 1, 0)]*4)
            add('Diffuser' if KIT else 'Bumper_R', 'carbon', [a-side, d-side, c-side, b-side], [V3(0, -1, 0)]*4)
            add('Diffuser' if KIT else 'Bumper_R', 'edge', [d-side, d+side, c+side, c-side], [V3(1, 0, 0)]*4)


def turned(part, mat, P, want, N=None, mirror=True):
    """Face that looks towards want."""
    n = np.cross(P[1]-P[0], P[2]-P[0])+np.cross(P[2]-P[0], P[-1]-P[0])
    if n @ want < 0:
        P, N = P[::-1], N and N[::-1]
    add(part, mat, P, N, mirror=mirror)


def sheet(part, mat, A, B, want):
    """Strip between two lines, smooth along them."""
    n = [np.cross(b1-a0, b0-a1) for a0, a1, b0, b1 in zip(A, A[1:], B, B[1:])]
    n = [q/np.linalg.norm(q)*(1 if q @ want > 0 else -1) for q in n]
    N = [n[0], *((a+b)/np.linalg.norm(a+b) for a, b in zip(n, n[1:])), n[-1]]
    for i in range(len(A)-1):
        turned(part, mat, [A[i], A[i+1], B[i+1], B[i]], want, [N[i], N[i+1], N[i+1], N[i]])


def ribbon(part, pairs, thick, mat='carbon', edge='carbon', caps=True):
    """Plate given by pairs of points along it. thick is the vector from one face to the other."""
    h = np.array(thick)/2
    A, B = [V3(*a) for a, _ in pairs], [V3(*b) for _, b in pairs]
    for a0, a1, b0, b1 in zip(A, A[1:], B, B[1:]):
        mid = (a0+a1+b0+b1)/4
        for k in (1, -1):
            turned(part, mat, [a0+h*k, a1+h*k, b1+h*k, b0+h*k], h*k)
        for p, q in ((a0, a1), (b0, b1)):
            turned(part, edge, [p-h, q-h, q+h, p+h], (p+q)/2-mid)
    for (a, b), c in ((((A[0], B[0]), A[1]+B[1]), ((A[-1], B[-1]), A[-2]+B[-2])) if caps else ()):
        turned(part, edge, [a-h, b-h, b+h, a+h], (a+b-c)/2)


def kit_parts(tris):
    """Parts of one kit that the car itself does not have. All tables come from the kit in the form."""
    K = F['kits'][KIT]

    def over(s, x, grids=('roof', 'shoulder', 'backlight')):
        """Height of the skin. Just past its edge, the height of the edge."""
        for k in range(12):
            if (p := surface(tris, s-k*.004, x, grids)) is not None:
                return p[2]
        raise SystemExit(f'{KIT}: no surface at {s:.3f}, {x:.3f}')
    if 'splitter' in K:
        splitter()
    if 'skirt' in K:
        skirts()
    if 'skirt_fin' in K:            # upright blade in front of the rear wheel, pairs of [s, z] at half width x
        q = K['skirt_fin']
        ribbon('Skirt', [[(s, q['x'], z) for s, z in pair] for pair in q['pairs']], (0, q['thick'], 0))
    if 'fins' in K:
        fins(tris)
    if 'tips' in K:                 # round tips at [x, z] through the diffuser, whose own skin closes the opening of the plain ones
        q = K['tips']
        for t in HOLES:
            add('Exhaust', t['view'], t['P'], t['N'], [view_uv(t['view'], p) for p in t['P']])
        s, r = max(p[0] for t in HOLES for p in t['P'])+q['out'], q['r']
        for x, z in q['at']:
            lathe('Exhaust', V3(s, x, z), V3(1, 0, 0), [(r, -q['out']-.09), (r, -.006), (r*.94, 0), (r*.84, -.004), (r*.8, -.075), (0, -.075)], q.get('sides', 14), ['metal', 'chrome', 'chrome', 'pipe', 'pipe'])
    if 'lip' in K:                  # raised tail edge: rows of [x, front, back, rise, aft]. It splits where the boot lid ends
        q = K['lip']
        for part, rows in (('Spoiler', [r for r in q['rows'] if r[0] <= q['lid']]), ('Spoiler_Side', [r for r in q['rows'] if r[0] >= q['lid']])):
            L, X = [], np.array(rows, float)
            fine = [X[0]]+[p+(q-p)*k/2 for p, q in zip(X, X[1:]) for k in (1, 2)]
            for x, a, b, up, aft in fine:
                za, zb = over(a, x), over(b, x)
                k = .55
                m = a+(b-a)*k
                L.append([V3(a, x, za+.0015), V3(m, x, over(m, x)+up*.22), V3(b+aft, x, zb+up), V3(b+aft+.002, x, zb+up-.01), V3(b, x, zb-.012)])
            for i, (mat, want) in enumerate((('carbon', V3(-.2, 0, 1)), ('carbon', V3(-.4, 0, 1)), ('edge', V3(1, 0, .2)), ('carbon', V3(1, 0, -.4)))):
                sheet(part, mat, [r[i] for r in L], [r[i+1] for r in L], want)
            for r, d in ((L[0], -1), (L[-1], 1)):
                if r[0][1] > .001:
                    c = sum(r)/5
                    for i in range(4):
                        turned(part, 'carbon', [r[i], r[i+1], c], V3(0, d, 0))
    if 'wing' in K:
        q = K['wing']
        S = [[V3(q['at'][0]+s, x, q['at'][1]+z-drop) for s, z in q['section']] for x, drop in q['span']]
        n = len(q['section'])
        c = sum(S[0])/n
        for i in range(n):
            a, b = S[0][i], S[0][(i+1) % n]
            sheet('Wing', 'edge' if i == q.get('edge') else 'carbon', [r[i] for r in S], [r[(i+1) % n] for r in S], (a+b)/2-c)
        ribbon('Wing', [[(s, q['span'][-1][0], z) for s, z in pair] for pair in q['plate']], (0, q['thick'], 0), edge='edge')
        foot = q['strut'][0]
        ribbon('Wing', [[(s, q['strut_x'], over(s, q['strut_x'])-.0003) for s in foot], *([(s, q['strut_x'], z) for s, z in pair] for pair in q['strut'][1:])], (0, q['thick']*1.4, 0))
    for q in K.get('canards', ()):  # blades round the front corner, from [s, z] to [s, z] on the skin
        (s0, z0), (s1, z1), n = q['from'], q['to'], 3
        root, tip = [], []
        for i in range(n+1):
            s, z = s0+(s1-s0)*i/n, z0+(z1-z0)*(i/n)**1.3
            x, d = SURFACE(s, z), (SURFACE(s+.01, z)-SURFACE(s-.01, z))/.02
            o = V3(-d, 1, 0)/math.hypot(d, 1)
            root.append(V3(s, x, z)-o*.006)
            tip.append(V3(s, x, z)+o*q['out']*(.35+.65*min(1, i/n*1.5))+V3(0, 0, .004))
        low = V3(0, 0, -.007)
        sheet('Canard', 'carbon', root, tip, V3(0, 0, 1))
        sheet('Canard', 'edge', tip, [p+low for p in tip], V3(-.5, 1, 0))
        sheet('Canard', 'carbon', [p+low for p in root], [p+low for p in tip], V3(0, 0, -1))
        turned('Canard', 'carbon', [root[-1], tip[-1], tip[-1]+low, root[-1]+low], V3(1, 0, 0))
    for q in K.get('vents', ()):    # louvred outlet on the hood: corners in plan, front inner, front outer, back outer, back inner
        g, C = ('hood',), [np.array(p, float) for p in q['corners']]
        at = lambda u, v: (C[0]*(1-u)+C[1]*u)*(1-v)+(C[3]*(1-u)+C[2]*u)*v
        on = lambda u, v, h: (lambda p: V3(p[0], p[1], over(*p, g)+h))(at(u, v))
        n, U3 = q['slats'], (0, .5, 1)
        for i in range(n):
            a, b = i/n, (i+1)/n
            sheet('Vent', 'dark', [on(u, a, .0025) for u in U3], [on(u, b, .0025) for u in U3], V3(0, 0, 1))
            m = a+(b-a)*.62
            A, B = [on(u, a, .003) for u in U3], [on(u, m, q['rise']) for u in U3]
            sheet('Vent', 'carbon', A, B, V3(0, 0, 1))
            sheet('Vent', 'dark', B, [on(u, m, .002) for u in U3], V3(1, 0, 0))
            for u, d in ((0, -1), (1, 1)):
                turned('Vent', 'carbon', [on(u, a, .002), on(u, m, .002), on(u, m, q['rise'])], V3(0, d, 0))


def thinned(tris, mm, deg):
    """Remove corners that add no shape: the cuts leave many. Borders between parts, materials and drawings stay where they are."""
    key, unit = lambda p: tuple(np.round(p, 5)), lambda v: v/max(1e-12, np.linalg.norm(v))
    marks = ('dlo', 'cowl', 'rear_frame', 'fuel', 'intake', 'exhaust', 'flap', 'flap_gap', 'side_duct', 'side_duct_rim', 'tail_face', *(() if 'lamp_disc' in F else ('headlight_drl',)))
    ids, pos, T, NN, lab = {}, [], [], [], []
    for t in tris:
        q = []
        for p in t['P']:
            k = ids.setdefault(key(p), len(pos))
            if k == len(pos):
                pos.append(np.array(p, float))
            q.append(k)
        T.append(q)
        NN.append([np.array(n, float) for n in t['N']])
        tag, g, wrap, glass, part = t['own']
        lab.append((part, bool(glass), wrap, t['view'], *(m in tag for m in marks), max((m for m in tag if m == 'rim' or m.startswith('inlay')), key=lambda m: (len(m), m), default='')))
    live, at = [len(set(q)) == 3 for q in T], {}
    for i, q in enumerate(T):
        if live[i]:
            for v in q:
                at.setdefault(v, set()).add(i)
    start, cos_n, cos_f = sum(live), math.cos(math.radians(deg)), math.cos(math.radians(14))

    def attempt(v):
        faces = at[v]
        N = [NN[i][T[i].index(v)] for i in faces]
        if min(N[0] @ n for n in N) < .996:
            return None
        edge = {}
        for i in faces:
            for u in T[i]:
                if u != v:
                    edge.setdefault(u, []).append(i)
        feature = [u for u, f in edge.items() if len(f) != 2 or lab[f[0]] != lab[f[1]]]
        if any(len(edge[u]) != 2 and not (pos[u][1] < 1e-4 and pos[v][1] < 1e-4) for u in feature) or len(feature) not in (0, 2):
            return None
        if feature:
            a, b = (pos[u] for u in feature)
            if (a-pos[v]) @ (b-pos[v]) > 0 or np.linalg.norm(np.cross(pos[v]-a, unit(b-a))) > mm*.0007:
                return None
            if len({tuple(sorted(map(str, {lab[i] for i in edge[u]}))) for u in feature}) > 1:
                return None
        best = None
        for u in feature or edge:
            around = {w for i in at[u] for w in T[i]}-{u, v}
            if len(around & (set(edge)-{u})) != len(edge[u]):
                continue
            keep, hit, ok = [i for i in faces if u not in T[i]], None, True
            for i in keep:
                Q = [pos[u if w == v else w] for w in T[i]]
                old = np.cross(pos[T[i][1]]-pos[T[i][0]], pos[T[i][2]]-pos[T[i][0]])
                n = np.cross(Q[1]-Q[0], Q[2]-Q[0])
                size, long = np.linalg.norm(n), max(np.linalg.norm(Q[k]-Q[k-1]) for k in range(3))
                if size < 1e-9 or unit(n) @ unit(old) < cos_f or size/long < .004:
                    ok = False
                    break
                n = n/size
                d = (pos[v]-Q[0]) @ n
                p = pos[v]-n*d
                M = np.array([Q[1]-Q[0], Q[2]-Q[0]]).T
                b, c = np.linalg.lstsq(M, p-Q[0], rcond=None)[0]
                if min(b, c, 1-b-c) > -.02:
                    nu = next(NN[j][T[j].index(u)] for j in edge[u] if lab[j] == lab[i]) if any(lab[j] == lab[i] for j in edge[u]) else None
                    if nu is None:
                        ok = False
                        break
                    W = [nu if w == v else NN[i][k] for k, w in enumerate(T[i])]
                    turn = unit(W[0]*(1-b-c)+W[1]*b+W[2]*c) @ N[0]
                    if hit is None or abs(d) < hit[0]:
                        hit = (abs(d), turn)
            if ok and hit and hit[0] < mm/1000 and hit[1] > cos_n:
                cost = hit[0]*1000/mm+(1-hit[1])/(1-cos_n)
                if best is None or cost < best[0]:
                    best = (cost, u, keep, edge[u])
        return best
    for _ in range(12):
        todo = sorted(((r[0], v) for v in list(at) if at[v] and (r := attempt(v))), key=lambda q: q[0])
        done, touched = 0, set()
        for _, v in todo:
            if v in touched or not (r := attempt(v)):
                continue
            _, u, keep, gone = r
            nu = {lab[j]: NN[j][T[j].index(u)] for j in gone}
            if any(lab[i] not in nu for i in keep):
                continue
            touched |= {w for i in at[v] for w in T[i]}
            for i in gone:
                live[i] = False
                for w in T[i]:
                    at[w].discard(i)
            for i in keep:
                k = T[i].index(v)
                T[i][k], NN[i][k] = u, nu[lab[i]]
                at[u].add(i)
            at[v] = set()
            done += 1
        if not done:
            break
    print('THINNED', start, sum(live))
    out = []
    for i, t in enumerate(tris):
        if live[i]:
            P = [pos[k] for k in T[i]]
            n = np.cross(P[1]-P[0], P[2]-P[0])
            out.append({**t, 'P': P, 'N': NN[i], 'n': n/np.linalg.norm(n)})
    return out


def rim(tris, tol, gap=.003):
    """Outer edge of a patch made of several surfaces, whose edges meet without sharing every corner."""
    n, key = {}, lambda p: tuple(np.round(p, 5))
    for t in tris:
        for i in range(3):
            a, b = t['P'][i], t['P'][(i+1) % 3]
            n.setdefault(tuple(sorted((key(a), key(b)))), []).append((a, b))
    loose = [e[0] for e in n.values() if len(e) == 1]
    knots = []
    for p in (q for e in loose for q in e):
        if not any(np.linalg.norm(p-k) < gap for k in knots):
            knots.append(p)
    K, count = np.array(knots), {}
    for a, b in loose:              # split at every corner that lies on the edge, then drop what is there twice
        t = b-a
        u = ((K-a) @ t)/max(1e-12, t @ t)
        on = np.flatnonzero((np.linalg.norm(K-a-np.clip(u, 0, 1)[:, None]*t, axis=1) < gap))
        on = on[np.argsort(u[on])]
        for i, j in zip(on, on[1:]):
            count[tuple(sorted((i, j)))] = count.get(tuple(sorted((i, j))), 0)+1
    go = {}
    for (i, j), c in count.items():
        if c % 2:
            go.setdefault(i, set()).add(j)
            go.setdefault(j, set()).add(i)
    loops = []
    while go:
        i = next(iter(go))
        path = [i]
        while go.get(i):
            j = go[i].pop()
            go[j].discard(i)
            path.append(j)
            i = j
        go = {k: v for k, v in go.items() if v}
        loops.append(K[path])
    size = lambda q: np.linalg.norm(np.diff(q, axis=0), axis=1).sum()
    loops.sort(key=size, reverse=True)
    print('RIM', [(len(q), round(float(size(q)), 2), q[0].round(3).tolist(), q[-1].round(3).tolist()) for q in loops[:6]])

    def thin(q):
        a, t = q[0], q[-1]-q[0]
        off = [np.linalg.norm(np.cross(p-a, t))/max(1e-9, np.linalg.norm(t)) for p in q[1:-1]]
        i = int(np.argmax(off)) if off else 0
        return [q[0], q[-1]] if not off or off[i] < tol else thin(q[:i+2])[:-1]+thin(q[i+1:])
    q = list(loops[0][:-1])
    k = int(np.argmin([p[2]+p[0]*.01 for p in q]))         # start at the sill, so both halves have a real corner
    q = q[k:]+q[:k+1]
    far = int(np.argmax([np.linalg.norm(p-q[0]) for p in q]))
    return thin(q[:far+1])[:-1]+thin(q[far:])


def gullwing():
    """Thickness and lining for a door that takes its window and a piece of the roof, and the frame it leaves in the body."""
    path, foot = rim(LEAF, F['gull'].get('tol', .006)), curve(F['foot'])
    lerp = lambda a, b, k: a+(b-a)*k

    def inward(p, low, high, part='Door_F'):       # sideways at the sill, downwards at the roof
        k = min(1, max(0, (p[2]-.74)/.2)) if p[1] > .53 else 1
        if p[0] < 1.66 and p[1] > .53:          # thin beside the wing, which the door has to pass on its way up
            low = low*(1-.88*min(1, max(0, (p[2]-.5)/.18))) if part == 'Door_F' else low
        if p[0] < 1.66 and p[1] <= .53:         # the window tip rests on the wing
            high = .004 if part == 'Door_F' else high
        d = lerp(V3(0, -1, 0), V3(0, -.35, -.94), k)
        d = d*lerp(low, high, k)
        if part == 'Door_F':        # bevelled, so the edge clears the body on its way out
            d = d+V3(min(.035, max(low*.8, .004) if p[0] < 1.66 else 1)*max(-1, min(1, (mid[0]-p[0])/.1)), .015 if p[1] < .1 else 0, .03 if p[2] < .25 else 0)
        return p+d
    mid = sum(path)/len(path)
    for part, low, high, out in (('Door_F', F['gull']['door'], .028, 1), ('Body', F['gull']['frame'], .034, -1)):
        for a, b in zip(path, path[1:]):
            a2, b2 = inward(a, low, high, part), inward(b, low, high, part)
            for P in ([a, b, b2], [a, b2, a2]):
                n = np.cross(P[1]-P[0], P[2]-P[0])
                if np.linalg.norm(n) > 1e-8:
                    n = n/np.linalg.norm(n)
                    add(part, 'cabin', P, [n*(out if n @ ((a+b)/2-mid) > 0 else -out)]*3)
    inner = [inward(p, F['gull']['door'], .028) for p in path[:-1]]
    card_top(path, inner, foot)
    for keep, look, n in ((lambda p, q: p[2] < foot(p[0])[1]+.012 and p[1] > .52, SIDE, V3(0, -1, 0)), (lambda p, q: q[2] > .985 and q[1] < .45, PROJ['top'], V3(0, 0, -1))):
        P, low = [], look is SIDE
        for p, q in zip(path, inner):
            q = V3(q[0], q[1], min(q[2], F['gull']['card'])) if low else q
            if keep(p, p) and (not P or np.hypot(*(np.array(look(q))-look(P[-1]))) > 2):
                P.append(q)
        _, _, faces, *_ = delaunay_2d_cdt([Vector(look(p)) for p in P], [(i, (i+1) % len(P)) for i in range(len(P))], [], 1, 1e-6)
        for f in faces:
            m = np.cross(P[f[1]]-P[f[0]], P[f[2]]-P[f[0]])
            if np.linalg.norm(m) > 1e-9:
                m = m/np.linalg.norm(m)
                add('Door_F', 'cabin', [P[i] for i in f], [m*(1 if m @ n > 0 else -1)]*3)


def card_top(path, inner, foot):
    """Upper strip of the lining, from the card up to the foot of the window."""
    z = F['gull']['card']
    ends = sorted((q for p, q in zip(path, inner) if p[1] > .52 and .6 < p[2] < foot(p[0])[1]+.012), key=lambda q: q[0])
    s0, s1, x0, x1 = max(ends[0][0]+.01, F['gull'].get('card_from', 0)), ends[-1][0]-.035, min(q[1] for q in ends if q[0] < 1.8), min(q[1] for q in ends if q[0] > 2.2)
    S = np.linspace(s0, s1, 4)
    up = [V3(s, foot(s)[0]+.004, foot(s)[1]-.02) for s in S]
    low = [V3(s, x0+(x1-x0)*k/3+.02, z) for k, s in enumerate(S)]
    for a, b, c, d in zip(low, low[1:], up[1:], up):
        flat('Door_F', 'cabin', [a, b, c, d])


def slats(tris):
    """Thin bars across the black louvre behind the rear glass: stations, half width and depth of a bar."""
    M = F['slats']
    lift = V3(0, 0, .0025)
    up = lambda s, x: next(p for p in (surface(tris, s, x),) if p is not None)+lift
    for s in M['s']:
        X = np.linspace(0, M['half'], 3)
        for a, b in zip(X, X[1:]):
            add('Tailgate', 'graph', [up(s, a), up(s, b), up(s+M['wide'], b), up(s+M['wide'], a)], [V3(0, 0, 1)]*4)


def surface(tris, s, x, grids=('roof', 'shoulder', 'backlight')):
    for t in tris:
        if t['grid'] in grids and min(p[0] for p in t['P']) <= s <= max(p[0] for p in t['P']):
            a, b, c = t['P']
            M = np.array([(b-a)[:2], (c-a)[:2]]).T
            if abs(np.linalg.det(M)) > 1e-12:
                u, v = np.linalg.solve(M, [s-a[0], x-a[1]])
                if min(u, v, 1-u-v) > -1e-4:
                    return a+(b-a)*u+(c-a)*v


def flap():
    """Moving spoiler cut out of the tailgate: a closed blade on two struts, over a tray that shows when it rises."""
    M = F['flap']
    under, deep = V3(-.008, 0, -M['thickness']), V3(-.012, 0, -M['thickness']-.012)
    tray('Spoiler', FLAP, lambda p: under, 'bowl', PROJ['top'], blade=True, tol=.002)
    tray(M.get('base', 'Tailgate'), FLAP, lambda p: deep, 'bowl', PROJ['top'], tol=.002)
    s, x = M['strut']
    z = min((p for t in FLAP for p in t['P']), key=lambda p: np.hypot(p[0]-s, p[1]-x))[2]
    if 'sink' in M:             # a sloping blade: its lowest point over the strut
        z = min(p[2] for p in (surface(FLAP, s+a, x+b) for a in (-.025, .025) for b in (-.01, .01)) if p is not None)-.004
    # Long enough to stay under the tray at full travel, so the blade never floats.
    box('Spoiler', 'trim', (s-.025, x-.01, z-M['lift']-M.get('sink', .11)), (s+.025, x+.01, z-.006), skip=(0, 1))
    PIVOT['Spoiler'] = V3(min(p[0] for t in FLAP for p in t['P']), 0, max(p[2] for t in FLAP for p in t['P']))


def lamp_disc(cover, depth):
    """One round face inside the lamp, with the light ring and the projector drawn on it."""
    x, z, r = F['lamp_disc'][0]*U, H-F['lamp_disc'][1]*U, F['lamp_disc'][2]
    e = np.cross(AIM, V3(0, 0, 1))
    e = e/np.linalg.norm(e)
    f = np.cross(e, AIM)
    c = V3(depth([e*math.cos(k*math.pi/8)*r+f*math.sin(k*math.pi/8)*r for k in range(16)], x, z), x, z)
    uv = lambda p: (.5+(p-c) @ e/(2*r), .5+(p-c) @ f/(2*r))
    lathe('Headlight', c, AIM, [(r, -.03), (r, 0)], 16, ['trim'])
    lathe('Headlight', c, AIM, [(r, 0), (r*.5, -.012), (0, -.004)], 16, ['projector'], uv=uv)


def rims(tris):
    """Walls of the bowl, and the projector standing inside it."""
    top = curve(F['edge_z'])
    if 'lamp_disc' in F:
        tray('Headlight', LAMP, lambda p: DEEP, 'lampbed', FACE)
    else:
        walls('Headlight', LAMP, [outline('front', 'headlight'), outline('front', 'headlight_drl')], DEEP, lambda m: abs(m[2]-top(m[0])) < .004)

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

    def depth(ring, x, z):
        """Stand far enough back for the whole ring to clear the cover."""
        return max(cover(x+q[1], z+q[2])-q[0] for q in ring if cover(x+q[1], z+q[2]) is not None)+F.get('projector_gap', .012)
    if 'lamp_disc' in F:
        return lamp_disc(cover, depth)
    x0, y0, x1, y1 = build.bounds(build.named(CAR, 'front')['headlight_projector'])
    x, z, r = (x0+x1)/2*U, H-(y0+y1)/2*U, (x1-x0)/2*U*.85
    n = AIM
    e, f = np.cross(n, V3(0, 0, 1)), V3(0, 0, 1)
    ring = [e*math.cos(k*math.pi/5)*r+f*math.sin(k*math.pi/5)*r for k in range(10)]
    c = V3(depth(ring, x, z), x, z)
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


def box(part, mat, a, b, mirror=True, taper=(0, 0), skip=()):
    """Box from corner a to corner b. taper moves the top face in s. skip leaves out hidden faces: 0 bottom, 1 top, 2 inner side."""
    (s0, x0, z0), (s1, x1, z1) = a, b
    q = [V3(s, x, z) for z in (z0, z1) for s, x in ((s0, x0), (s1, x0), (s1, x1), (s0, x1))]
    for i, k in ((4, 0), (5, 1), (6, 1), (7, 0)):
        q[i][0] += taper[k]
    for m, f in enumerate(((3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7))):
        if m in skip:
            continue
        P = [q[i] for i in f]
        n = np.cross(P[1]-P[0], P[2]-P[0])
        if n @ (sum(P)/4-sum(q)/8) < 0:
            P = P[::-1]
        add(part, mat, P, mirror=mirror)


def flat(part, mat, P, mirror=True):
    add(part, mat, P, mirror=mirror)


def body_x(tris):
    """Half width of the body side at a station and height, or None outside it."""
    T = np.array([t['P'] for t in tris if t['grid'] in ('lower', 'shoulder') and abs(t['n'][1]) > .05])
    A, B, C = (T[:, k][:, [0, 2]] for k in range(3))
    det = (B[:, 0]-A[:, 0])*(C[:, 1]-A[:, 1])-(C[:, 0]-A[:, 0])*(B[:, 1]-A[:, 1])

    def at(s, z):
        with np.errstate(divide='ignore', invalid='ignore'):
            u = ((s-A[:, 0])*(C[:, 1]-A[:, 1])-(C[:, 0]-A[:, 0])*(z-A[:, 1]))/det
            v = ((B[:, 0]-A[:, 0])*(z-A[:, 1])-(s-A[:, 0])*(B[:, 1]-A[:, 1]))/det
        m = (u > -1e-4) & (v > -1e-4) & (u+v < 1+1e-4)
        return float((T[:, 0, 1]+u*(T[:, 1, 1]-T[:, 0, 1])+v*(T[:, 2, 1]-T[:, 0, 1]))[m].max()) if m.any() else None
    return at


@contextmanager
def dressed(kit):
    """Build parts of a kit: they get its name, and its tables stand in for those of the car."""
    global KIT, F
    old = F
    KIT, F = kit, {**F, **F['kits'][kit]} if kit else F
    try:
        yield
    finally:
        KIT, F = '', old


def running_gear():
    R, rim = D['tyre_diameter']/2, RIM
    axles = {'F': D['front_overhang'], 'R': D['front_overhang']+D['wheelbase']}
    for k, s in axles.items():
        x = D['front_track' if k == 'F' else 'rear_track']/2
        w = D['tyre_width' if k == 'F' else 'rear_tyre_width']/2 if 'rear_tyre_width' in D else D['tyre_width']/2
        for side, sg in (('L', -1), ('R', 1)):
            c, a, part = V3(s, sg*x, R), V3(0, sg, 0), f'Wheel_{k}{side}'
            PIVOT[part] = c
            lathe(part, c, a, [(rim, -w+.01), (R-.018, -w), (R, -w+.03), (R, w-.03), (R-.016, w), (rim, w-.012)], 20, ['tyre', 'tyre', 'tread', 'tyre', 'tyre'], False)
            lathe(part, c, a, [(rim, w-.012), (rim*.93, -.03), (0, -.03)], 20, ['barrel', 'dark'], False)
            b = UV['rim']
            uv = lambda p: ((((p[0]-c[0])/U)-b[0])/b[2], 1-((c[2]-p[2])/U-b[1])/b[3])
            for kit in ('', *F.get('kits', {})):       # with kits, rims are parts of their own, so a version can change them
                with dressed(kit):
                    if not kit or 'rim' in F['kits'][kit]:
                        lathe(f'Rim_{k}{side}' if 'kits' in F else part, c, a, [(rim, w-.012), (.1, w-.04), (0, w-.034)], 20, [f'rim_{kit}' if kit else 'rim'], False, uv)
            PIVOT[f'Rim_{k}{side}'] = c
        c = V3(s, x, R)
        uvb = lambda p: ((((p[0]-c[0])/U)-b[0])/b[2], 1-((c[2]-p[2])/U-b[1])/b[3])
        lathe('Chassis', c, V3(0, 1, 0), [(.19, .02), (0, .02)], 10 if 'cabin' in F else 12, ['brake'], True, uvb)
        d = -1 if k == 'F' else -1
        for kit in ('', *F.get('kits', {})):
            with dressed(kit):
                if not kit or 'caliper' in F['kits'][kit]:
                    box('Caliper' if 'kits' in F else 'Chassis', f'caliper_{kit}' if kit else 'caliper', (s+d*.215, x-.01, R-.09), (s+d*.13, x+.04, R+.09), skip=(2,) if 'cabin' in F else ())
        for q in (-1,):
            lathe('Shock', V3(s, x-.16, R), V3(0, -.12, 1), [(.045, 0), (.045, .3)], 4 if 'cabin' in F else 6, ['metal'])
        # Wheel tub
        r, z0 = R+.078, F['bottom']
        xi, xo = x-F.get('tub_depth', .17), x+w-.012
        ang = [math.pi*i/8 for i in range(9)]
        arc = [V3(s-math.cos(t)*r, 0, R+math.sin(t)*r) for t in ang]
        arc = [V3(arc[0][0], 0, z0)]+arc+[V3(arc[-1][0], 0, z0)]
        side = (lambda p: V3(0, min(xo, (SURFACE(p[0], p[2]+.004) or xo)-.006), 0)) if 'deck' in F else (lambda p: V3(0, xo, 0))   # the tub ends at the skin
        for p, q in zip(arc, arc[1:]):
            flat('Chassis', 'dark', [p+V3(0, xi, 0), q+V3(0, xi, 0), q+side(q), p+side(p)])
        for p, q in zip(arc, arc[1:]):
            flat('Chassis', 'dark', [p+V3(0, xi, 0), q+V3(0, xi, 0), V3(s, xi, z0)])
    z = F['bottom']+.012
    for a, b, x in ((.16, axles['F']-.38, .5), (axles['F']-.38, axles['F']+.38, .58), (axles['F']+.38, axles['R']-.38, .80), (axles['R']-.38, axles['R']+.38, .58), (axles['R']+.38, min(L-.16, F.get('floor_end', L)), .5)):
        if 'floor_end' in F and a > axles['R']:         # behind the rear wheels the floor reaches the skin, or daylight shows in the open boot
            st = [a+(b-a)*k/4 for k in range(5)]
            w = [min(.8, (SURFACE(s, z+.004) or x)-.006) for s in st]
            for (s0, w0), (s1, w1) in zip(zip(st, w), zip(st[1:], w[1:])):
                flat('Chassis', 'dark', [V3(s0, 0, z), V3(s1, 0, z), V3(s1, w1, z), V3(s0, w0, z)])
            continue
        if 'floor_end' in F and a > axles['F']:
            x = .62 if x < .6 else min(SURFACE(a+(b-a)*k/6, z+.004) or x+.006 for k in range(7))-.006     # under the wheel tub, and out to the sills
        flat('Chassis', 'dark', [V3(a, 0, z), V3(b, 0, z), V3(b, x, z), V3(a, x, z)])
    if 'engine_mid' in F:
        engine_mid()
    else:
        s0, s1, z1 = F.get('engine', (.55, 1.0, .66))
        box('Engine', 'metal', (s0, -.38, .32), (s1, .38, z1), False)
        box('Engine', 'dark', (s0+.05, -.26, z1), (s1-.05, .26, z1+.07), False)
    if 'exhaust' not in F and 'Exhaust' not in F.get('absent_parts', ()):
        box('Exhaust', 'metal', (3.95, -.4, .2), (4.18, .4, .3), False)


def engine_mid():
    """V engine behind the seats, seen through the rear glass: block, two banks and the intake plenum between them."""
    s0, s1, z = F['engine_mid']                 # front, back and top
    box('Engine', 'metal', (s0, -.2, .3), (s1, .2, z-.16), False)
    bank = [(.09, z-.03), (.27, z-.1), (.21, z-.24), (.03, z-.17)]
    a, b = ([V3(s, *q) for q in bank] for s in (s0+.03, s1-.03))
    for k in range(3):
        flat('Engine', 'head', [a[k], b[k], b[k+1], a[k+1]])
    flat('Engine', 'head', a)
    flat('Engine', 'head', b[::-1])
    box('Engine', 'dark', (s0+.07, -.075, z-.12), (s1-.07, .075, z), False)
    for q in (.2, .5, .8):                      # three runners a side
        s = s0+.07+(s1-s0-.14)*q
        flat('Engine', 'metal', [V3(s-.025, .07, z-.012), V3(s+.025, .07, z-.012), V3(s+.025, .17, z-.05), V3(s-.025, .17, z-.05)])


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


def cabin_two():
    """Two bucket seats, console and a shelf under the rear glass. Heights and stations come from the form."""
    C = F['cabin']
    dash, top, floor, wide, back, shelf = (C[k] for k in ('dash', 'top', 'floor', 'half_width', 'back', 'shelf'))
    # The floor runs out to the sill and the door card leans with the skin, so an open door looks solid.
    sill = wide+.18
    flat('Interior', 'cabin', [V3(dash+.05, -sill, floor), V3(back+.1, -sill, floor), V3(back+.1, sill, floor), V3(dash+.05, sill, floor)], False)
    flat('Interior', 'dash', [V3(C.get('front', dash-.22), 0, top-.005), V3(dash+.40, 0, top), V3(dash+.40, wide, top-.02), V3(dash+.02, wide-.03, top-.02)])
    if 'points' in F['cowl']:           # a long screen: the top of the dash runs forward to its foot
        near = dash-.22
        foot = [(min(p[0]+.015, near), max(0, p[1]-.012), p[2]-.02) for p in F['cowl']['points'] if p[0] < near]
        for (a, xa, za), (b, xb, zb) in zip(foot, foot[1:]+[(near, wide-.03, top-.02)]):
            flat('Interior', 'dash', [V3(a, xa, za), V3(b, xb, zb), V3(near, xb, top-.006), V3(near, xa, top-.006)])
    flat('Interior', 'cabin', [V3(dash+.40, -wide, top-.02), V3(dash+.34, -wide, floor), V3(dash+.34, wide, floor), V3(dash+.40, wide, top-.02)], False)
    if GULL:                    # nothing but the door closes the footwell towards the wheel
        flat('Interior', 'cabin', [V3(dash+.055, 0, floor), V3(dash+.055, wide+.24, floor), V3(dash+.055, wide+.2, top-.025), V3(dash+.055, 0, top-.01)])
        flat('Interior', 'cabin', [V3(dash+.055, 0, floor), V3(dash+.34, 0, floor), V3(dash+.40, 0, top-.02), V3(dash+.055, 0, top-.01)], False)
    GULL or flat('Door_F', 'cabin', [V3(dash+.22, wide+.01, top-.015), V3(back-.05, wide+.01, top+.01), V3(back-.45, sill, floor), V3(dash+.22, sill, floor)])
    flat('Interior', 'cabin', [V3(back+.02, 0, shelf[0][1]), V3(back+.1, 0, floor), V3(back+.1, wide, floor), V3(back+.02, wide-.02, shelf[0][1])])
    if 'Door_shell' in F.get('hinges', {}):     # closes the door between its card and the skin, so it is solid when open
        fore, aft = ([V3(*q) for q in e] for e in F['hinges']['Door_shell'])
        card, foot = V3(dash+.22, wide+.01, top-.015), V3(dash+.22, sill, floor)
        for tip, edge in ((foot, [card, *fore]), (V3(back-.45, sill, floor), [V3(back-.05, wide+.01, F['cabin']['top']+.01), *aft])):
            for p, q in zip(edge, edge[1:]):
                flat('Door_F', 'cabin', [tip, p, q])
        flat('Door_F', 'cabin', [fore[-1], foot, V3(back-.45, sill, floor), aft[-1]])
    if 'Door_arm' in F.get('hinges', {}):       # elbowed hinge arm: axis inside the wing, elbow in the footwell, inside of the door
        *path, wide_, thick = F['hinges']['Door_arm']
        a, k, d = (V3(*q) for q in path)
        # A block on the wheel tub holds the axis. Only its rear and inner sides can be seen.
        s, x, z = a
        box('Chassis', 'cowl', (s-.04, x-.11, z-.24), (s+.095, x+.03, z+.015), skip=(0, 1, 4, 5))
        unit = lambda v: v/np.linalg.norm(v)
        flat_n, e, f = unit(np.cross(k-a, d-k)), unit(k-a), unit(d-k)
        side = [np.cross(flat_n, e), unit(np.cross(flat_n, e+f))/np.cos(np.arccos(np.clip(e@f, -1, 1))/2), np.cross(flat_n, f)]
        rings = [[q+n*w*u+flat_n*thick*v for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for q, n, w in zip((a, k, d), side, (wide_*.8, wide_, wide_*1.5))]
        for p, q in zip(rings, rings[1:]):
            for i in range(4):
                j = (i+1) % 4
                P = [p[i], q[i], q[j], p[j]]
                n = unit(np.cross(P[1]-P[0], P[3]-P[0]))
                n = n if n @ (sum(P)-(sum(p)+sum(q))/2) > 0 else -n
                add('Door_F', 'dark', P, [n]*4)
    low = C.get('bay')          # height of the engine bay floor, or a closed shelf
    for (a, za, xa), (b, zb, xb) in zip(shelf, shelf[1:]):
        flat('Interior', 'dark' if low else 'cabin', [V3(a, 0, low or za), V3(b, 0, low or zb), V3(b, xb, low or zb), V3(a, xa, low or za)])
        if low:
            flat('Interior', 'dark', [V3(a, xa, low), V3(b, xb, low), V3(b, xb, zb), V3(a, xa, za)])
    if low:
        for s, z, x in (shelf[0], shelf[-1]):
            flat('Interior', 'dark', [V3(s, 0, low), V3(s, x, low), V3(s, x, z), V3(s, 0, z)])
    box('Interior', 'dash', (dash+.38, -.1, floor), (back, .1, floor+.27), False)
    k = C.get('seat_in', 0)             # narrower cabins bring both seats towards the centre
    w = V3(dash+.52, k-.36, top-.02)
    lathe('Interior', w, V3(1, 0, .4), [(.18, 0), (.145, .02)], 12, ['trim'], False)
    flat('Interior', 'trim', [w+V3(0, -.16, -.02), w+V3(0, .16, -.02), w+V3(0, .16, .02), w+V3(0, -.16, .02)], False)
    s, z, head = C['seat']
    box('Seat', 'seat', (s, .14-k, z), (s+.5, .58-k, z+.15), taper=(0, .02))
    box('Seat', 'seat', (s+.42, .15-k, z+.13), (s+.56, .57-k, head-.16), taper=(.2, .16))
    box('Seat', 'seat', (s+.64, .25-k, head-.15), (s+.73, .47-k, head), taper=(.03, .02))


def splitter():
    """Plate under the nose, along the drawn plan outline, with one slanted fin on each side."""
    if 'from' in F['splitter']:
        return corner_splitter()
    p, u = F['splitter'], build.sample(build.named(CAR, 'top')['splitter'], 1)[0]
    far = max(range(len(u)), key=lambda i: u[i][1])
    out = [V3(s*U, x*U, 0) for s, x in u[:far+1]]
    dirs = [out[min(i+1, far)]-out[max(i-1, 0)] for i in range(far+1)]
    dirs = [V3(1, 0, 0) if i == 0 else V3(q[1], -q[0], 0)/np.linalg.norm(q) for i, q in enumerate(dirs)]
    ins = [a+q*p['depth'] for a, q in zip(out, dirs)]
    at = lambda q, z: q+V3(0, 0, z)
    for i in range(far):
        a, b, c, d = out[i], out[i+1], ins[i+1], ins[i]
        a2, b2 = a+dirs[i]*.012, b+dirs[i+1]*.012
        flat('Splitter', 'carbon', [at(a2, p['top']), at(b2, p['top']), at(c, p['top']+.012), at(d, p['top']+.012)])
        flat('Splitter', 'edge', [at(a, p['top']-.008), at(b, p['top']-.008), at(b2, p['top']), at(a2, p['top'])])
        flat('Splitter', 'carbon', [at(a, p['bottom']), at(b, p['bottom']), at(b, p['top']-.008), at(a, p['top']-.008)])
        flat('Splitter', 'carbon', [at(d, p['bottom']), at(c, p['bottom']), at(b, p['bottom']), at(a, p['bottom'])])
    a, b = out[far], ins[far]
    flat('Splitter', 'carbon', [at(a, p['bottom']), at(b, p['bottom']), at(b, p['top']+.012), at(a, p['top']-.008)])
    if 'fin' not in p:
        return
    q = [V3(*k) for k in p['fin']]              # upper end, lower outer end, lower inner end
    for k, m in ((V3(0, 0, 0), 'graph'), (V3(.012, -.004, -.004), 'carbon')):
        P = [v+k for v in q]
        flat('Splitter', m, P if m == 'graph' else P[::-1])
    e = V3(-.004, .0, .006)
    flat('Splitter', 'edge', [q[0], q[1], q[1]+e+V3(0, .014, 0), q[0]+e])


def corner_splitter():
    """One blade under each front corner. It follows the foot of the body, so it needs no outline of its own."""
    p, q = F['splitter'], skin.ring(0)
    path = [V3(s, x, 0) for s, x in q if s <= p['to']+.25]
    d = np.r_[0, np.cumsum([np.linalg.norm(b-a) for a, b in zip(path, path[1:])])]
    P = np.array(path)
    at = lambda t: V3(*(np.interp(t, d, P[:, k]) for k in range(3)))
    t0, t1 = np.interp(p['from'], P[:, 1], d), np.interp(p['to'], P[:, 0], d)
    rows, n = [], p.get('steps', 6)
    for i in range(n+1):
        k = i/n
        a, e = at(t0+(t1-t0)*k), at(t0+(t1-t0)*k+.01)-at(t0+(t1-t0)*k-.01)
        o = V3(-e[1], e[0], 0)/np.linalg.norm(e)
        if i == 0 and p['from'] == 0:
            o = V3(-1, 0, 0)
        out, up = p['out']*(1 if p['from'] == 0 else min(1, .15+k*4)), p['rise']*max(0, (k-.6)/.4)**1.5
        z = p['top']+up
        rows.append([a-o*p['depth']+V3(0, 0, z+.012), a+o*(out-.012)+V3(0, 0, z), a+o*out+V3(0, 0, z-.008), a+o*out+V3(0, 0, p['bottom']+up*.7), a-o*p['depth']+V3(0, 0, p['bottom']+up*.7)])
    want = lambda k, o: (V3(0, 0, 1), V3(0, 0, 1), o, V3(0, 0, -1))[k]
    for a, b in zip(rows, rows[1:]):
        o = (a[2]-a[0])*V3(1, 1, 0)
        for k, m in enumerate(('carbon', 'edge', 'carbon', 'carbon')):
            Q = [a[k], b[k], b[k+1], a[k+1]]
            n = np.cross(Q[2]-Q[0], Q[3]-Q[1])
            flat('Splitter', m, Q if n @ want(k, o) > 0 else Q[::-1])
    for r, e in ((rows[0], rows[0][1]-rows[1][1]), (rows[-1], rows[-1][1]-rows[-2][1])):
        if r is rows[0] and p['from'] == 0:     # both halves meet in the middle
            continue
        n = np.cross(r[1]-r[0], r[2]-r[0])
        flat('Splitter', 'carbon', r if n @ e > 0 else r[::-1])


def skirts():
    """Side blades: rows of [s, outer half width, inner half width, top, bottom]."""
    R = F['skirt']
    for (s0, o0, i0, t0, b0), (s1, o1, i1, t1, b1) in zip(R, R[1:]):
        A = lambda o, i, t, b: [(i, t+.022), (o-.012, t), (o, t-.008), (o-.004, b), (i, b)]
        for k, m in enumerate(('carbon', 'edge', 'carbon', 'carbon')):
            p, q = A(o0, i0, t0, b0), A(o1, i1, t1, b1)
            P = [V3(s0, *p[k]), V3(s1, *q[k]), V3(s1, *q[k+1]), V3(s0, *p[k+1])]
            n = np.cross(P[1]-P[0], P[2]-P[0])
            want = ((0, .3, 1), (0, .6, 1), (0, 1, 0), (0, 0, -1))[k]
            flat('Skirt', m, P if n @ V3(*want) > 0 else P[::-1])
    for (s, o, i, t, b), d in ((R[0], -1), (R[-1], 1)):
        P = [V3(s, *q) for q in ((i, t+.022), (o-.012, t), (o, t-.008), (o-.004, b), (i, b))]
        flat('Skirt', 'carbon', P if np.cross(P[1]-P[0], P[2]-P[0])[0]*d > 0 else P[::-1])


def extras(skin):
    # Mirror housing: outline from the side drawing, depth from the front one
    M = F.get('mirror', {'at': (1.70, .905, .985), 'size': (.115, .115, .072)})
    c, r = V3(*M['at']), V3(*M['size'])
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
    if 'foot' in M:                 # slanted stalk from the housing down to the door
        a, b, k, g = V3(*M['foot']), c-V3(0, r[1]*.35, r[2]*.45), V3(.032, 0, 0), V3(0, .006, .012)
        for P in ([a-k-g, b-k-g, b-k+g, a-k+g], [a+k+g, b+k+g, b+k-g, a+k-g], [a-k+g, b-k+g, b+k+g, a+k+g], [a+k-g, b+k-g, b-k-g, a-k-g]):
            flat('Door_F', 'trim', P)
    else:
        box('Door_F', 'trim', (1.68, .76, .925), (1.76, .85, .955))
    if 'splitter' in F:
        splitter()
    if 'skirt' in F:
        skirts()
    for kit in F.get('kits', {}):
        with dressed(kit):
            kit_parts(skin.tris)
    if 'spoiler' not in F:
        return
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
FLAT = {'carbon': ('#1a1d21', .6, 0), 'edge': ('#737a81', .5, .2), 'graph': ('#30343a', .6, 0), 'glow': ('#ff4a38', .3, 0), 'frame': ('#0d0e10', .9, 0), 'cowl': ('#0b0c0d', 1, 0), 'bowl': ('#15181d', .7, 0), 'trim': ('#121314', .5, 0), 'dark': ('#0d0e0f', .95, 0), 'tyre': ('#191919', .85, 0), 'tread': ('#101010', .95, 0), 'barrel': ('#1c1e20', .6, .4),
        'metal': ('#74787c', .5, .5), 'chrome': ('#b4bac0', .25, .8), 'light': ('#d5e2ea', .2, 0), 'caliper': ('#b01c24', .5, 0), 'cabin': ('#191b1f', .9, 0),
        'pipe': ('#08090a', 1, 0), 'head': ('#8a6f53', .45, .4), 'gloss': (CAR.get('materials', {}).get('gloss', '#14171b'), .3, 0), 'dash': ('#24272c', .85, 0), 'seat': ('#2c2f35', .9, 0), 'stop': ('#a5202a', .35, 0), 'mirror': ('#8d9aa5', .08, .9)}

# Paint is neutral here, like the textures. The game and the viewers give it the car colour.
FLAT['paint'] = ('#'+f'{build.PAINT:02x}'*3, .36, .3)
FLAT['lip'] = ('#'+f'{min(255, int(build.PAINT*1.28)):02x}'*3, .3, .3)       # edge that catches the light
FLAT['lampbed'] = ('#'+f'{int(build.PAINT*.42):02x}'*3, .5, .2)     # car colour in the shade
if 'lamp_wall' in F:                    # colour of the walls inside a hollow headlight
    FLAT['lampwall'] = (F['lamp_wall'], .4, .3)
for kit, q in F.get('kits', {}).items():
    if 'caliper' in q:
        FLAT[f'caliper_{kit}'] = (q['caliper'], .5, 0)
PAINTED = {'paint': True, 'lip': True, 'lampbed': True, **{v: f'{v}_mask.png' for v in ('side', 'front', 'rear', 'top', 'fuel')}}

if (q := next((s['mat'] for s in CAR['parts']['wheel']['shapes'] if s['id'] == 'caliper'), None)) in CAR.get('materials', {}):
    FLAT['caliper'] = (CAR['materials'][q], .5, 0)


def material(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    lin = lambda h: [(c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4) for c in (int(h[i:i+2], 16)/255 for i in (1, 3, 5))]
    I = b.inputs
    if name in ('glass', 'cover'):
        I['Base Color'].default_value = (.02, .03, .04, 1) if name == 'glass' else (.05, .06, .07, 1)
        I['Alpha'].default_value = F.get('glass_alpha', .62) if name == 'glass' else .14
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
        if name in ('side', 'rim', 'brake') or name[:4] == 'rim_':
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
    loose = ('Caliper', *(f'_{k.upper()}' for k in F.get('kits', {})))        # they come and go, so they leave no mark on the body
    for part, faces in PARTS.items():
        if part.endswith(loose):
            continue
        for mat, P, N, uv in faces:
            if min(p[0] for p in P) < -1e-6 and mat != 'fuel':
                continue
            Q = [back((abs(p[0]), *p[1:])) for p in P]
            if uv and mat in (*PROJ, 'headlight', 'taillight', 'taillight_panel', 'foglight', 'reflector', 'fuel'):
                polys.setdefault(mat, []).append((Q, uv))
            if part in ('Interior', 'Seat', 'Chassis', *(() if FLAP else ('Spoiler',))) or mat in ('light', 'bowl', 'lampwall') or GULL and mat == 'cabin':
                continue
            for a, b in zip(Q, Q[1:]+Q[:1]):
                owners.setdefault(tuple(sorted((tuple(np.round(a, 4)), tuple(np.round(b, 4))))), []).append((part, mat))
    seams = relief.seams(owners, unseen=F.get('unseen', ()), look=SIDE)
    if LID:                     # the patch starts as a copy of the plain side texture
        i, src = LID[0], bpy.data.images.load(str(TEX/'side.png'), check_existing=True)
        px = np.array(src.pixels[:], np.float32).reshape(src.size[1], src.size[0], 4)
        px = px[src.size[1]-i[3]:src.size[1]-i[1], i[0]:i[2]]
        im = bpy.data.images.new('fuel', i[2]-i[0], i[3]-i[1], alpha=True)
        im.pixels.foreach_set(px.ravel())
        im.filepath_raw, im.file_format = str(TEX/'fuel.png'), 'PNG'
        im.save()
        fuel_mask('side', np.s_[src.size[1]-i[3]:src.size[1]-i[1], i[0]:i[2]])
    if FUEL:
        im = bpy.data.images.new('fuel', FUEL['texels'], FUEL['texels'], alpha=True)
        im.pixels.foreach_set(np.ones(FUEL['texels']**2*4, np.float32))
        im.filepath_raw, im.file_format = str(TEX/'fuel.png'), 'PNG'
        im.save()
    sheets = {m: relief.Sheet(TEX/f'{m}.png', q) for m, q in polys.items()}
    lines = []
    if FUEL:                    # paint under the cap copied point by point, then its round gap
        sh, top = sheets['fuel'], sheets['top']
        row, col = np.zeros((2, sh.h, sh.w), int)
        for y in range(sh.h):
            for x in range(sh.w):
                u, v = view_uv('top', sh.P[y, x])
                row[y, x], col[y, x] = min(int(v*top.h), top.h-1), min(int(u*top.w), top.w-1)
        sh.px[:] = top.px[row, col]
        fuel_mask('top', (row, col))
        h, ring = FUEL['h'], [(FUEL['r']*math.cos(a), FUEL['r']*math.sin(a)) for a in np.linspace(0, 2*math.pi, 49)]
        for P in relief.trace(sh, ring, lambda q: ((q[0]+h)/(2*h), (q[1]+h)/(2*h))):
            lines.append({'id': 'fuel_cap', 'kind': 'seam', 'width': 1, 'P': P})
    for v in PROJ:
        for l in CAR['views'][v]['lines']:
            if l['id'] in F.get('skip_lines', {}).get(v, ()) or FUEL and l['id'] == 'fuel_cap':
                continue
            if l.get('draw', True) and 'color' not in l and not l['id'].startswith(('seam_', 'door_')):
                for run in build.sample(F.get('redraw', {}).get(v, {}).get(l['id'], l['d']), 14):
                    lid = l['id'] == 'fuel_cap'
                    b = LID[1] if lid else UV[v]
                    pts = [np.array(a)+(np.array(c)-a)*k for a, c in zip(run, run[1:]) for k in np.linspace(0, 1, max(2, int(np.hypot(*(np.array(c)-a))/8)+1))[:-1]]+[np.array(run[-1])]
                    for P in relief.trace(sheets['fuel' if lid else v], pts, lambda q: ((q[0]-b[0])/b[2], 1-(q[1]-b[1])/b[3])):
                        lines.append({'id': l['id'], 'kind': l.get('kind', 'seam'), 'width': l.get('width', 1), 'P': P})
    if 'roof_ribs' in F:        # two soft ridges along the roof, in units of the top drawing
        b, (p, q) = UV['top'], (np.array(k, float) for k in F['roof_ribs'])
        for P in relief.trace(sheets['top'], [p+(q-p)*k for k in np.linspace(0, 1, 40)], lambda c: ((c[0]-b[0])/b[2], 1-(c[1]-b[1])/b[3])):
            lines.append({'id': 'roof_rib', 'kind': 'crease', 'width': 2.2, 'P': P})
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
    hinge = F.get('hinges', {})
    PIVOT.update({'Hood': V3(F['cowl']['corner'][0], 0, F['cowl']['corner'][2]), 'Tailgate': V3(hinge['Tailgate'][0], 0, hinge['Tailgate'][1]) if 'Tailgate' in hinge else V3(F['rear_header']['center'], 0, F['roof_z'][-1][1]),
                  **{f'Door_{a}{b}': V3(s, k*.8, .6) for a, s in (('F', hinge.get('Door_F', 1.43)), ('R', hinge.get('Door_R', 2.47))) for b, k in (('L', -1), ('R', 1))}})
    if 'Door_pivot' in hinge:
        s, x, z = hinge['Door_pivot']
        PIVOT.update({'Door_FL': V3(s, -x, z), 'Door_FR': V3(s, x, z)})
    # Door_F and Door_R group two leaves that open on their own hinges.
    pairs = {g: bpy.data.objects.new(g, None) for g in ('Door_F', 'Door_R') if g+'L' in PARTS}
    for g in pairs.values():
        bpy.context.collection.objects.link(g)
    kits, made = {k.upper(): k for k in F.get('kits', {})}, {}
    ride = {'Rim': None, 'Spoiler': 'Tailgate', 'Wing': 'Tailgate', 'Vent': 'Hood'}       # parts that move with another one
    for part, polys in sorted(PARTS.items(), key=lambda q: (q[0].split('_')[0] in ride and 'kits' in F, q[0])):
        plain, _, kit = part.rpartition('_') if part.rpartition('_')[2] in kits else (part, '', '')
        host = 'Wheel'+plain[3:] if plain[:4] == 'Rim_' else ride.get(plain) if kit else None
        s, x, z = PIVOT.get(host or plain, V3(L/2, 0, 0))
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
        if part == 'Spoiler' and FLAP:      # full travel for the game: metres up, then radians about x
            ob['lift'], ob['tilt'] = F['flap']['lift'], -math.radians(F['flap']['tilt'])
        if part[:6] == 'Door_F' and 'Door_axis' in hinge:      # inclined hinge: a positive turn about it opens the door
            k, (out_, up, aft) = 1 if part[-1] == 'L' else -1, Vector(hinge['Door_axis']).normalized()
            ob['axis'] = [-out_, -k*up, -k*aft]
        ob.parent = pairs.get(part[:-1])
        if host:
            ob.parent, ob.location = made[host], (0, 0, 0)
        if kit:                     # the game shows a kit's parts and hides the ones they stand in for
            ob['kit'] = kits[kit]
            if plain in PARTS:
                ob['replaces'] = plain
        made[part] = ob
        bpy.context.collection.objects.link(ob)
        me.calc_loop_triangles()
        report[part] = len(me.loop_triangles)
    out = ROOT/'models'
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'car.blend'), check_existing=False)
    bpy.ops.export_scene.gltf(filepath=str(out/'model.glb'), export_format='GLB', export_yup=True, export_apply=True, **({'export_extras': True} if FLAP or 'Door_axis' in hinge or kits else {}))
    (out/'paint.json').write_text(json.dumps({'materials': {m: PAINTED[m] for m in sorted(mats) if m in PAINTED}}, indent=1))
    car_paint.finish(out, out/'model.glb')
    (out/'parts.json').write_text(json.dumps(report, indent=1))
    print('TRIANGLES', sum(report.values()), report)


skin = body()
running_gear()
cabin_two() if 'cabin' in F else cabin()
extras(skin)
export()
