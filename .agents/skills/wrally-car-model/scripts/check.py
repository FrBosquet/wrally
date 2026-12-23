"""Checks on the exported GLB."""
import json, struct, sys
from pathlib import Path
import numpy as np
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


def main(root):
    root = Path(root)
    g, M = load(root/'models/model.glb')
    D = json.loads((root/'design/car.json').read_text())['dims']
    bad = [f'missing part {n}' for n in REQUIRED if n not in M]
    n = {k: sum(len(p[3]) for p in v) for k, v in M.items()}
    if sum(n.values()) > 7000:
        bad.append(f'{sum(n.values())} triangles, limit 7000')
    for k, v in M.items():
        if k.startswith('Door_') and 'glass' not in [p[0] for p in v]:
            bad.append(f'{k} has no window')
    if 'Headlight' in M:        # nothing in a lamp may stand proud of its cover
        lampv = {m: P for m, P, *_ in M['Headlight']}
        if 'chrome' in lampv:
            near = lambda q: lampv['cover'][np.argsort(np.linalg.norm(lampv['cover'][:, :2]-q[:2], axis=1))[:3]][:, 2].min()
            if any(q[2] < near(q) for q in lampv['chrome']):
                bad.append('headlight projector sticks out')
    ext = np.vstack([p[1] for k, v in M.items() if not k.startswith(('Wheel', 'Door_F')) for p in v])
    allp = np.vstack([p[1] for v in M.values() for p in v])
    for label, got, want in (('length', np.ptp(ext[:, 2]), D['length']), ('width', np.ptp(ext[:, 0]), D['width']), ('height', allp[:, 1].max(), D['height'])):
        if abs(got*1000-want) > 15:
            bad.append(f'{label} {got*1000:.0f} mm, expected {want}')
    if abs(allp[:, 1].min()) > .006:
        bad.append(f'lowest point {allp[:, 1].min():.3f} m')
    for v in M.values():
        for m, P, N, I in v:
            f = np.cross(P[I[:, 1]]-P[I[:, 0]], P[I[:, 2]]-P[I[:, 0]])
            a = np.linalg.norm(f, axis=1)
            back = (np.einsum('ij,ij->i', f, N[I].sum(1)) < -.1*a) & (a > 2e-6)
            if back.any():
                bad.append(f'{back.sum()} reversed faces in {m} near {np.round(P[I[back]].mean(1)[0], 2).tolist()}')
    painted = [m for m in g['materials'] if 'paint' in m.get('extras', {})]
    if not {'side', 'front', 'rear', 'top', 'paint'} <= {m['name'] for m in painted}:
        bad.append('body materials are not marked as paint')
    for m in painted:
        if m['name'] in ('front', 'rear') and 'metallicRoughnessTexture' not in m['pbrMetallicRoughness']:
            bad.append(f"{m['name']} has no paint mask")
    for s in g.get('samplers', []):
        if s.get('magFilter') != 9728:
            bad.append('texture is not nearest-pixel')
    print('CHECK', 'OK' if not bad else bad, sum(n.values()), 'triangles')
    return not bad


if __name__ == '__main__':
    main(sys.argv[-1])
