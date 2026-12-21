"""One-axis inverse thin plate splines with feathered rigid translations."""
import math
import subprocess

from sequence import axes, rules
from transverse import transverse


def smooth(t):
    t = min(1, max(0, t))
    return t*t*(3-2*t)


def spline(pins, axis, scale):
    # Solve for inverse displacements at destination coordinates.
    nodes = []
    for x, y, delta in pins:
        nodes.append(((x+delta*(1-axis))/scale, (y+delta*axis)/scale, -delta))

    def basis(x, y):
        values = []
        for u, v, _ in nodes:
            q = (x-u)**2+(y-v)**2
            values.append(q*math.log(q) if q else 0)
        return values+[1, x, y]

    n = len(nodes)
    rows = [basis(x, y)+[d] for x, y, d in nodes]
    for i in range(n):
        rows[i][i] += 0.0005
    for j in range(3):
        rows.append([r[n+j] for r in rows[:n]]+[0]*4)
    for i in range(n+3):
        k = max(range(i, n+3), key=lambda r: abs(rows[r][i]))
        rows[i], rows[k] = rows[k], rows[i]
        pivot = rows[i][i]
        if abs(pivot) < 1e-12:
            raise ValueError('Controles degenerados')
        rows[i] = [v/pivot for v in rows[i]]
        for j in range(n+3):
            if i != j:
                rows[j] = [a-rows[j][i]*b for a, b in zip(rows[j], rows[i])]
    weights = [row[-1] for row in rows]
    return lambda x, y: sum(a*b for a, b in zip(weights, basis(x/scale, y/scale)))


def deform(raw, out, width, box, axis, pins, rigid):
    x, y, w, h = box
    for a, b, rw, rh, delta, feather in rigid:
        if not (rw > 0 and rh > 0 and feather > 0 and int(delta) == delta):
            raise ValueError('Zona rígida inválida')
        pins.append((a+rw/2, b+rh/2, delta))
    if not any(d for _, _, d in pins):
        return
    for a in (x, x+w-1):
        for b in (y, y+h-1):
            pins.append((a, b, 0))
    field = spline(pins, axis, max(w, h))
    stride = 4 if axis == 0 else width*4
    for u in range(w if axis else h):
        last = None
        for v in range(h if axis else w):
            i, j = (x+u, y+v) if axis else (x+v, y+u)
            edge = min(i-x, j-y, x+w-1-i, y+h-1-j)
            offset = field(i, j)*smooth(edge/16)
            if axis:
                offset *= smooth(min(i-x, x+w-1-i)/min(52, w/4))
            fixed = None
            for a, b, rw, rh, delta, feather in rigid:
                dx = i-a-delta*(1-axis)
                dy = j-b-delta*axis
                distance = math.hypot(max(0, -dx, dx-rw+1), max(0, -dy, dy-rh+1))
                if distance == 0:
                    if fixed is not None and fixed != delta:
                        raise ValueError('Zonas rígidas incompatibles')
                    fixed = delta
                offset += (-delta-offset)*smooth(1-distance/feather)
            if fixed is not None:
                offset = -fixed
            z = v+offset
            if (not 0 <= z <= (h if axis else w)-1 or
                    last is not None and not 0.25 <= z-last <= 2.5):
                raise ValueError(f'Distorsión excesiva en {i},{j}. Reduce el paso o amplía la transición.')
            last = z
            if not offset:
                continue
            k = 4*(j*width+i)
            start = k+(math.floor(z)-v)*stride
            t = z-math.floor(z)
            for c in range(4):
                out[k+c] = round(raw[start+c]*(1-t)+raw[start+c+stride]*t)
    for a, b, rw, rh, delta, _ in rigid:
        for j in range(b, b+rh):
            k = 4*(j*width+a)
            q = k+stride*int(delta)
            if raw[k:k+4*rw] != out[q:q+4*rw]:
                raise ValueError('La zona rígida no conserva sus píxeles')


def render(image, folder, data, marks, stage, priority, report, controls):
    width, height, raw = image
    out = bytearray(raw)
    gain = controls.get('gain', 1)
    if not 0 < gain <= 1:
        raise ValueError('Ganancia fuera de rango')
    views = axes(stage, priority)
    if not set(controls.get('views', {})) <= views.keys():
        raise ValueError('Controles en vista bloqueada')
    for view in sorted(views):
        cfg = controls.get('views', {}).get(view, {})
        x, y, w, h = data['views'][view]
        axis = views[view]
        if stage:
            if cfg:
                transverse(raw, out, width, (x,y,w,h), axis, marks['origins'][view][axis], cfg)
            continue
        anchor = 'top' if view == 'top' else 'side'
        px = (marks['ends'][anchor][0]-marks['origins'][anchor][0])/data['length_mm']
        pins = list(cfg.get('pins', []))
        for key, delta in report['errors'].items():
            pair, name = key.split(' ', 1)
            target, _, sign = rules(stage, priority).get(pair, (None, None, None))
            if target != view:
                continue
            a, b = marks['points'][name][view]
            if x <= a < x+w:
                move = sign*delta*px*gain if abs(delta) > report['limits'][key]+1e-8 else 0
                pins.append((a, b, move))
        rigid = cfg.get('rigid', [])
        for a, b, rw, rh, shift, fade in rigid:
            if not (x <= a+min(0, shift*(1-axis)) and a+rw+max(0, shift*(1-axis)) <= x+w
                    and y <= b+min(0, shift*axis) and b+rh+max(0, shift*axis) <= y+h):
                raise ValueError('Zona rígida fuera del área editable')
        deform(raw, out, width, (x, y, w, h), axis, pins, rigid)
    subprocess.run(['magick', '-size', f'{width}x{height}', '-depth', '8', 'rgba:-',
                    folder/'design.png'], input=out, check=True)
