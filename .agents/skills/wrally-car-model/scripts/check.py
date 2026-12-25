"""Checks on the exported GLB."""
import json, struct, sys
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parents[4]/'scripts'))
import car_paint
REQUIRED = 'Body Hood Bumper_F Bumper_R Tailgate Door_FL Door_FR Wheel_FL Wheel_FR Wheel_RL Wheel_RR Headlight Taillight Glass Exhaust Interior Seat Chassis Shock Engine'.split()


def load(path):
    b = Path(path).read_bytes()
    n = struct.unpack('<I', b[12:16])[0]
    g, data = json.loads(b[20:20+n]), b[28+n:]

    def acc(i):
        a = g['accessors'][i]
        v = g['bufferViews'][a['bufferView']]
        t = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']]
        k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        return np.frombuffer(data, t, a['count']*k, v.get('byteOffset', 0)+a.get('byteOffset', 0)).reshape(-1, k)
    out, up = {}, {k: x for x in g['nodes'] for k in x.get('children', [])}
    for i, x in enumerate(g['nodes']):
        if 'mesh' in x:
            out[x['name']] = [(g['materials'][p['material']]['name'], acc(p['attributes']['POSITION'])+np.array(x.get('translation', [0, 0, 0]))+np.array(up.get(i, {}).get('translation', [0, 0, 0])),
                               acc(p['attributes']['NORMAL']), acc(p['indices']).reshape(-1, 3)) for p in g['meshes'][x['mesh']]['primitives']]
    return g, out


def dark_seams(path):
    """True if the side textures mark open gaps, in the blue channel of their paint mask, for the game to take their shine."""
    doc, views = car_paint.read(Path(path))
    maps = [m['pbrMetallicRoughness'].get('metallicRoughnessTexture') for m in doc['materials'] if m['name'] in ('side', 'side_r')]
    return bool(maps) and all(t is not None and car_paint.decode(views[doc['images'][doc['textures'][t['index']]['source']]['bufferView']])[..., 2].min() < 128 for t in maps)


def turn(axis, angle):
    x, y, z = np.array(axis)/np.linalg.norm(axis)
    K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3)+np.sin(angle)*K+(1-np.cos(angle))*K@K


def cloud(parts, step):
    """Points no more than one step apart over the faces."""
    out = []
    for P, I in parts:
        T = P[I]
        size = np.linalg.norm(T-np.roll(T, 1, 1), axis=2).max(1)
        for t, k in zip(T, np.maximum(1, np.ceil(size/step)).astype(int)):
            i, j = (g.ravel() for g in np.meshgrid(range(k+1), range(k+1)))
            i, j = i[i+j <= k], j[i+j <= k]
            out.append((t[0]*i[:, None]+t[1]*j[:, None]+t[2]*(k-i-j)[:, None])/k)
    return np.vstack(out)


def lifted(door, M):
    """A door that takes a piece of the roof leaves upwards, so a side view cannot judge it. Each of its points is followed
    from one angle to the next and may not go through the body, except within 12 mm of the shut line, where both parts meet."""
    pivot, axis, bad = np.array(door['translation']), door['extras']['axis'], []
    T = np.vstack([P[I] for k in ('Body', 'Hood', 'Skirt', 'Glass') for m, P, N, I in M.get(k, ()) if m not in ('cabin', 'dark', 'bowl')])
    T = T[T[:, :, 0].min(1) < 0]
    a, e1, e2 = T[:, 0], T[:, 1]-T[:, 0], T[:, 2]-T[:, 0]
    wall = cloud([(T.reshape(-1, 3), np.arange(len(T)*3).reshape(-1, 3))], .012)
    for what, lining in (('door', False), ('door lining', True)):
        leaf = np.unique(cloud([(P, I) for m, P, N, I in M['Door_FL'] if (m == 'cabin') == lining], .04).round(4), axis=0)
        leaf = np.vstack([q[np.array([((wall-p)**2).sum(1).min() for p in q]) > .012**2] for q in np.array_split(leaf, 8)])
        last, count = leaf, 0
        for t in (1, 2, 3, 4, 6, 8, 11, 15, 20, 26, 33, 41, 50, 60):
            Q = (leaf-pivot)@turn(axis, np.radians(t)).T+pivot
            for p, r in zip(last, Q-last):
                h = np.cross(r, e2)
                D = (e1*h).sum(1)
                with np.errstate(divide='ignore', invalid='ignore'):
                    k = np.cross(p-a, e1)
                    u, v, w = ((p-a)*h).sum(1)/D, k@r/D, (e2*k).sum(1)/D
                    if ((u > 0) & (v > 0) & (u+v < 1) & (w > 0) & (w < 1)).any():
                        count += 1
                        where = t, p.round(2).tolist()
            last = Q
        if count:
            bad.append(f'{what} goes through the body at {count} points, the last one at {where[0]} degrees near {where[1]}')
    return bad


def moving(g, M):
    """An inclined door must clear the body all the way, and a raised spoiler must still stand on its struts."""
    bad, node = [], {x['name']: x for x in g['nodes']}
    door = node.get('Door_FL', {})
    axis = door.get('extras', {}).get('axis')
    if axis and abs(axis[2]) > .9:
        bad += lifted(door, M)
    elif axis:
        cell, pivot = .02, np.array(door['translation'])
        skin = cloud([(P, I) for k in ('Body', 'Hood', 'Bumper_F', 'Glass', 'Skirt', 'Wheel_FL') for m, P, N, I in M.get(k, ()) if m not in ('cabin', 'dark')], .012)
        side = np.full((300, 120), 9.)      # outermost x of the left side, seen from the side
        i, j = np.round(skin[:, 2]/cell).astype(int)+150, np.round(skin[:, 1]/cell).astype(int)
        np.minimum.at(side, (i, j.clip(0, 119)), skin[:, 0])

        def sunk(P):
            i, j = np.round(P[:, 2]/cell).astype(int)+150, np.round(P[:, 1]/cell).astype(int)
            return P[:, 0]-side[i.clip(0, 299), j.clip(0, 119)]
        # The hinge arm belongs inside. The lining has no seam to tuck under, so it gets the tighter limit.
        for what, limit, keep in (('door', .02, lambda m: m not in ('dark', 'cabin')), ('door lining', .005, lambda m: m == 'cabin')):
            leaf = cloud([(P, I) for m, P, N, I in M['Door_FL'] if keep(m)], .025)
            leaf = leaf[sunk(leaf) < .004]      # the seams already tuck under the skin when shut
            for a in (3, 6, 10, 15, 20, 30, 40, 50, 60):
                Q = (leaf-pivot)@turn(axis, np.radians(a)).T+pivot
                d = sunk(Q)
                if d.max() > limit:
                    bad.append(f'{what} sinks {d.max()*1000:.0f} mm into the body at {a} degrees near {Q[d.argmax()].round(2).tolist()}')
                    break
        cover = np.full((300, 120), 9.)     # outermost x of the door's own skin
        own = cloud([(P, I) for m, P, N, I in M['Door_FL'] if m in ('side', 'top')], .012)
        i, j = np.round(own[:, 2]/cell).astype(int)+150, np.round(own[:, 1]/cell).astype(int)
        np.minimum.at(cover, (i, j.clip(0, 119)), own[:, 0])
        inner = cloud([(P, I) for m, P, N, I in M['Door_FL'] if m in ('cabin', 'dark')], .02)
        i, j = np.round(inner[:, 2]/cell).astype(int)+150, np.round(inner[:, 1]/cell).astype(int)
        side = cover[i.clip(0, 299), j.clip(0, 119)]
        proud = np.where(side < 9, side-inner[:, 0], -9)
        if proud.max() > .005:
            bad.append(f'door lining or hinge shows {proud.max()*1000:.0f} mm through the door skin near {inner[proud.argmax()].round(2).tolist()}')
        arm = [(P, I) for m, P, N, I in M['Door_FL'] if m == 'dark']
        if arm:         # it lives inside the wing, so look for the nearest skin instead
            arm, wall = cloud(arm, .02), skin[(skin[:, 2] > -1.2) & (skin[:, 2] < .1) & (skin[:, 0] < -.3)]
            for a in range(0, 61, 10):
                Q = (arm-pivot)@turn(axis, np.radians(a)).T+pivot
                gap = min(np.sqrt(((q[:, None]-wall[None])**2).sum(2).min(1)).min() for q in np.array_split(Q, 1+len(Q)//200))
                if gap < .015:
                    bad.append(f'hinge arm comes within {gap*1000:.0f} mm of the skin at {a} degrees')
                    break
    wing = node.get('Spoiler', {})
    if travel := wing.get('extras', {}).get('lift'):
        pivot = np.array(wing['translation'])
        strut = np.vstack([P for m, P, N, I in M['Spoiler'] if m == 'trim'])
        blade = np.vstack([P for m, P, N, I in M['Spoiler'] if m != 'trim'])
        foot = ((strut-pivot)@turn((1, 0, 0), wing['extras']['tilt']).T+pivot)[:, 1].min()+travel
        if foot > blade[:, 1].min():
            bad.append(f'raised spoiler floats, its struts end at {foot:.2f} m')
    return bad


def main(root):
    root = Path(root)
    g, M = load(root/'models/model.glb')
    D = json.loads((root/'design/car.json').read_text())['dims']
    F = json.loads((root/'specs/form.json').read_text())
    need = [n for n in REQUIRED if n not in F.get('absent_parts', ())]+[n for k, n in (('splitter', 'Splitter'), ('skirt', 'Skirt'), ('flap', 'Spoiler')) if k in F]
    bad = [f'missing part {n}' for n in need if n not in M]
    # Each version is the car with one kit on: its parts take the place of the ones they replace.
    own = {x['name']: x['extras'] for x in g['nodes'] if x.get('extras', {}).get('kit')}
    every, M = M, {k: v for k, v in M.items() if k not in own}
    versions = {'': M}
    for kit in sorted({x['kit'] for x in own.values()}):
        mine = {k: x for k, x in own.items() if x['kit'] == kit}
        out = {x['replaces'] for x in mine.values() if 'replaces' in x}
        if out-set(M):
            bad.append(f'{kit} replaces unknown parts {sorted(out-set(M))}')
        versions[kit] = {**{k: v for k, v in M.items() if k not in out}, **{x.get('replaces', k): every[k] for k, x in mine.items()}}
    if set(F.get('kits', {})) != set(versions)-{''}:
        bad.append(f'kits in the model are {sorted(set(versions)-{""})}')
    n = {kit: sum(len(p[3]) for v in m.values() for p in v) for kit, m in versions.items()}
    for kit, count in n.items():
        if count > 7000:
            bad.append(f'{count} triangles {kit and "with "+kit}, limit 7000')
    for k, v in M.items():
        if k.startswith('Door_') and 'glass' not in [p[0] for p in v]:
            bad.append(f'{k} has no window')
    if 'Headlight' in M:        # nothing in a lamp may stand proud of its cover
        lampv = {m: P for m, P, *_ in M['Headlight']}
        if inner := {'chrome', 'projector'} & set(lampv):
            tri = next(P[I] for m, P, N, I in M['Headlight'] if m == 'cover')

            def near(q):        # the cover straight in front of the point
                a, b, c = tri[:, 0], tri[:, 1]-tri[:, 0], tri[:, 2]-tri[:, 0]
                with np.errstate(divide='ignore', invalid='ignore'):
                    k = b[:, 0]*c[:, 1]-c[:, 0]*b[:, 1]
                    u, v = ((q[0]-a[:, 0])*c[:, 1]-c[:, 0]*(q[1]-a[:, 1]))/k, (b[:, 0]*(q[1]-a[:, 1])-(q[0]-a[:, 0])*b[:, 1])/k
                    m = (u >= 0) & (v >= 0) & (u+v <= 1)
                return (a[:, 2]+u*b[:, 2]+v*c[:, 2])[m].min() if m.any() else -9
            if any(q[2] < near(q) for m in inner for q in lampv[m] if near(q) > -9):
                bad.append('headlight projector sticks out')
    ext = np.vstack([p[1] for k, v in M.items() if not k.startswith(('Wheel', 'Door_F')) for p in v])
    allp = np.vstack([p[1] for v in M.values() for p in v])
    for label, got, want in (('length', np.ptp(ext[:, 2]), D['length']), ('width', np.ptp(ext[:, 0]), D['width']), ('height', allp[:, 1].max(), D['height'])):
        if abs(got*1000-want) > 15:
            bad.append(f'{label} {got*1000:.0f} mm, expected {want}')
    if abs(allp[:, 1].min()) > .006:
        bad.append(f'lowest point {allp[:, 1].min():.3f} m')
    for v in every.values():
        for m, P, N, I in v:
            f = np.cross(P[I[:, 1]]-P[I[:, 0]], P[I[:, 2]]-P[I[:, 0]])
            a = np.linalg.norm(f, axis=1)
            back = (np.einsum('ij,ij->i', f, N[I].sum(1)) < -.1*a) & (a > 2e-6)
            if back.any():
                bad.append(f'{back.sum()} reversed faces in {m} near {np.round(P[I[back]].mean(1)[0], 2).tolist()}')
    painted = [m for m in g['materials'] if 'paint' in m.get('extras', {})]
    if not {'side', 'front', 'rear', 'top', *(m['name'] for m in g['materials'] if m['name'] == 'paint')} <= {m['name'] for m in painted}:
        bad.append('body materials are not marked as paint')
    for m in painted:
        if m['name'] in ('front', 'rear') and 'metallicRoughnessTexture' not in m['pbrMetallicRoughness']:
            bad.append(f"{m['name']} has no paint mask")
    if not dark_seams(root/'models/model.glb'):
        bad.append('the door seams have no gap in the mask of side, so they would shine')
    for kit, m in versions.items():
        bad += [f'{kit}: {q}' if kit else q for q in moving(g, m)]
        low = min(p[1][:, 1].min() for k, v in m.items() if not k.startswith(('Wheel', 'Rim')) for p in v)
        if kit and low < .08:
            bad.append(f'{kit} hangs {low:.3f} m above the road')
    for s in g.get('samplers', []):
        if s.get('magFilter') != 9728:
            bad.append('texture is not nearest-pixel')
    print('CHECK', 'OK' if not bad else bad, ', '.join(f'{kit} {count}'.strip() for kit, count in n.items()), 'triangles')
    return not bad


if __name__ == '__main__':
    main(sys.argv[-1])
