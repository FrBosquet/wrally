"""Build every drawing and texture of a car from design/car.json.

    python3 build.py <design-dir>            check, then write views, textures and review.png
    python3 build.py <design-dir> --check    check only

Needs ImageMagick 7. Uses sips (macOS) or rsvg-convert to rasterize SVG.
"""
import json, math, re, shutil, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

SS = 4                      # supersampling per texture pixel
PAINT = 150                 # neutral value that stands for the plain car colour. Brighter pixels are painted light.
VIEWS = ('side', 'front', 'rear', 'top')
MATS = {'paint': '#969696', 'trim': '#151515', 'glass': '#2c3946', 'mesh': 'url(#mesh)', 'dark': '#252b35',
        'plastic': '#4b4d51', 'metal': '#b8b8b8', 'disc': '#656a70', 'tyre': '#232323', 'light': '#e6eef2',
        'lens': '#565e66', 'red': '#9b1827', 'redlight': '#e8343a', 'handle': '#a8a8a8', 'shade': '#3e3e3e', 'redcell': '#5d0c14', 'fin': '#0c0d0e', 'finlight': '#6a6d72', 'weave': 'url(#weave)'}
TINT = ('paint', 'handle', 'shade')       # materials that take the car colour
# Names the modelling template looks for. A car may add more.
REQUIRED = {
    'side': 'silhouette dlo glass_front glass_rear glass_quarter headlight taillight sill seam_door_front seam_door_split '
            'seam_door_rear belt character arch_front arch_rear',
    'front': 'silhouette windscreen headlight grille_lower seam_hood',
    'rear': 'silhouette backlight taillight seam_hatch valance',
    'top': 'silhouette windscreen backlight headlight taillight seam_hood seam_door_split'}

COMPARE = {'headlight', 'taillight', 'foglight', 'reflector', 'grille_lower'}


def run(*a):
    subprocess.run([str(x) for x in a], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)


# ---- geometry -------------------------------------------------------------
def sample(d, n=12):
    """Absolute M L H V C Q T Z path to a list of polylines."""
    out, cur, p, start, q, i = [], [], (0, 0), (0, 0), None, 0
    tok = re.findall(r'[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?', d)
    cmd = None

    def num():
        nonlocal i
        i += 1
        return float(tok[i - 1])
    while i < len(tok):
        if tok[i].isalpha():
            cmd = tok[i]
            i += 1
        if cmd not in 'MLHVCQTZ':
            raise ValueError(f'Use absolute M L H V C Q T Z commands, found {cmd}')
        if cmd == 'Z':
            cur.append(start)
            p = start
            continue
        if cmd == 'M':
            p = start = (num(), num())
            cur = [p]
            out.append(cur)
            cmd = 'L'
            continue
        a, ctrl = p, []
        if cmd == 'H':
            b = (num(), a[1])
        elif cmd == 'V':
            b = (a[0], num())
        else:
            if cmd == 'C':
                ctrl = [(num(), num()), (num(), num())]
            elif cmd == 'Q':
                ctrl = [(num(), num())]
            elif cmd == 'T':
                ctrl = [(2*a[0]-q[0], 2*a[1]-q[1])] if q else [a]
            b = (num(), num())
        pts = [a, *ctrl, b]
        for k in range(1, (n if ctrl else 1)+1):
            t, w = k/(n if ctrl else 1), pts
            while len(w) > 1:
                w = [tuple(u+(v-u)*t for u, v in zip(m, o)) for m, o in zip(w, w[1:])]
            cur.append(w[0])
        q = ctrl[-1] if cmd in 'QT' else None
        p = b
    return out


def bounds(d):
    pts = [p for s in sample(d) for p in s]
    return min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts), max(p[1] for p in pts)


def items(view):
    return [*view.get('shapes', []), *view.get('lines', []), *view.get('cut', [])]


def named(car, v):
    return {s['id']: s['d'] for s in items(car['views'][v])}


def check(car):
    """Missing names and broken scale are errors. Disagreeing views are notes: the model follows the ruling view."""
    errors, notes, u, D = [], [], car['unit_mm'], car['dims']
    errors += [f'decision {k} is empty, ask Fran' for k, v in car['decisions'].items() if v in (None, '')]
    errors += [f'decision {k} has no asked date. Ask Fran, older notes do not count' for k in ('wheel_flares', 'headlight', 'taillight')
               if isinstance(v := car['decisions'].get(k), dict) and not v.get('asked')]
    for v in VIEWS:
        ids = [s['id'] for s in items(car['views'][v])]
        errors += [f'{v}: missing {n}' for n in REQUIRED[v].split() if n not in ids and n not in car.get('absent', {})]
        errors += [f'{v}: repeated {n}' for n in sorted({n for n in ids if ids.count(n) > 1})]
    if any('missing' in e or 'repeated' in e for e in errors):
        return errors, notes
    N = {v: {k: bounds(d) for k, d in named(car, v).items()} for v in VIEWS}
    s, f, r, t = (N[v]['silhouette'] for v in VIEWS)
    H, shapes = D['height']/u, {v: {k: sample(d, 40) for k, d in named(car, v).items()} for v in VIEWS}
    for label, got, want in (('side length', (s[2]-s[0])*u, D['length']), ('top length', (t[2]-t[0])*u, D['length']),
                             ('side roof', (H-s[1])*u, D['height']), ('front width', (f[2]-f[0])*u, D['width']),
                             ('rear width', (r[2]-r[0])*u, D['width']), ('top width', (t[3]-t[1])*u, D['width'])):
        if abs(got-want) > 12:
            errors.append(f'{label} is {got:.0f} mm, expected {want}')
    # Pillars keep one thickness: compare the gap between neighbouring windows near the top and the bottom.
    def edge(k, y, side):
        xs = [m[0]+(o[0]-m[0])*(y-m[1])/(o[1]-m[1]) for w in shapes['side'][k] for m, o in zip(w, w[1:]) if (m[1]-y)*(o[1]-y) < 0]
        return side(xs)
    for a, b in (('glass_front', 'glass_rear'), ('glass_rear', 'glass_quarter')):
        if a in N['side'] and b in N['side']:
            lo, hi = max(N['side'][a][1], N['side'][b][1]), min(N['side'][a][3], N['side'][b][3])
            gap = [(edge(b, y, min)-edge(a, y, max))*u for y in (lo+(hi-lo)*.15, lo+(hi-lo)*.85)]
            if abs(gap[0]-gap[1]) > 12:
                errors.append(f'pillar between {a} and {b} goes from {gap[0]:.0f} to {gap[1]:.0f} mm, keep it constant')
    # Only closed features drawn whole in both views are comparable.
    for v in ('front', 'rear'):
        for k in COMPARE & N['side'].keys() & N[v].keys():
            gap = max(abs(N['side'][k][j]-N[v][k][j]) for j in (1, 3))*u
            if gap > 25:
                notes.append(f'{k}: height differs {gap:.0f} mm between side and {v}, side rules')
            # Where the plan outline puts the inner end seen from the front or the rear.
            pts = [q for w in shapes[v][k] for q in w]
            inner = min(abs(q[0]) for q in pts)
            edge = [q for w in shapes['top']['silhouette'] for q in w]
            half = [q for q in edge if (q[0] < t[2]/2) == (v == 'front')]
            near = min(half, key=lambda q: abs(abs(q[1])-inner))[0]
            end = N['side'][k][0 if v == 'front' else 2]
            if abs(end-near)*u > 40:
                notes.append(f'{k}: side view ends at {end*u:.0f} mm, plan and {v} put it at {near*u:.0f} mm, plan rules')
    return errors, notes


def lines_mm(car):
    """Named curves in millimetres. s runs aft from the nose, x is half width, z is height above ground."""
    u, H, out = car['unit_mm'], car['dims']['height'], {}
    for v in VIEWS:
        axes = {'side': 's,z', 'front': 'x,z', 'rear': 'x,z', 'top': 's,x'}[v]
        conv = (lambda p: [round(p[0]*u), round(p[1]*u)]) if v == 'top' else (lambda p: [round(p[0]*u), round(H-p[1]*u)])
        out[v] = {'axes': axes, **{k: [[conv(p) for p in s] for s in sample(d, 8)] for k, d in named(car, v).items()}}
    return out


# ---- drawing --------------------------------------------------------------
class Draw:
    def __init__(self, car, root, tmp, ppm=96):
        self.car, self.root, self.tmp = car, root, tmp
        self.u, self.ppm = car['unit_mm'], ppm
        self.px = 1000/self.ppm/self.u          # drawing units per texture pixel
        self.mats = {**MATS, **car.get('materials', {})}

    def box(self, v):
        D = self.car['dims']
        L, W, H = (D[k]/self.u for k in ('length', 'width', 'height'))
        return {'side': (0, 0, L, H), 'top': (0, -W/2, L, W)}.get(v, (-W/2, 0, W, H))

    def half(self, v):
        """Part of the view that gets a texture. Symmetric faces are painted once and mirrored on the car."""
        x, y, w, h = self.box(v)
        return {'side': (x, y, w, h), 'top': (x, 0, w, h/2)}.get(v, (0, y, w/2, h))

    def svg(self, name, box, scale, body):
        w, h = (max(1, math.ceil(n/self.px-1e-6)) for n in box[2:])
        x, y, p = box[0], box[1], self.px
        W, Hh = round(w*scale), round(h*scale)
        # Diamond mesh drawn on whole texture pixels, so it survives the reduction.
        cells = ''.join(f'<rect x="{a*p}" y="{b*p}" width="{p}" height="{p}" fill="{"#50545a" if (a-b) % 8 else "#34373c"}"/>'
                        for a in range(8) for b in range(8) if (a+b) % 8 == 0 or (a-b) % 8 == 0)
        # Carbon twill of 4 x 4 texture pixels, drawn on whole pixels like the mesh.
        twill = ''.join(f'<rect x="{a*p}" y="{b*p}" width="{p}" height="{p}" fill="#2b2d30"/>' for a in range(4) for b in range(4) if (a+b) % 4 < 2)
        text = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{Hh}" viewBox="{x} {y} {w*p} {h*p}"><defs>'
                f'<pattern id="mesh" patternUnits="userSpaceOnUse" x="{x}" y="{y}" width="{8*p}" height="{8*p}">'
                f'<rect width="{8*p}" height="{8*p}" fill="#0b0c0e"/>{cells}</pattern>'
                f'<pattern id="weave" patternUnits="userSpaceOnUse" x="{x}" y="{y}" width="{4*p}" height="{4*p}">'
                f'<rect width="{4*p}" height="{4*p}" fill="#232528"/>{twill}</pattern></defs>'
                f'<g stroke-linejoin="round" stroke-linecap="round">{body}</g></svg>')
        s, o = self.tmp/f'{name}.svg', self.tmp/f'{name}.png'
        s.write_text(text)
        if shutil.which('sips'):
            run('sips', '-s', 'format', 'png', s, '--out', o)
        else:
            run('rsvg-convert', s, '-o', o)
        return o, w, h

    def path(self, s, fill=None, extra=''):
        fill = fill or self.mats[s.get('mat', 'paint')]
        one = f'<path d="{s["d"]}" fill="{fill}" {extra}/>'
        if 'turn' in s:         # mirrored about this station, so it reads well on the other side of the car
            one = f'<g transform="translate({2*s["turn"]} 0) scale(-1 1)">{one}</g>'
        if s.get('at'):
            one = ''.join(f'<g transform="translate({a} {b})">{one}</g>' for a, b in s['at'])
        return one + (self.mirror(one, s['_v']) if s.get('sym') else '')

    @staticmethod
    def mirror(one, v):
        return f'<g transform="scale({"1 -1" if v == "top" else "-1 1"})">{one}</g>'

    def stroke(self, s, width, color):
        return self.path({**s, 'sym': s.get('sym')}, 'none', f'stroke="{color}" stroke-width="{width}"')

    def mark(self, s):
        """Flat preview of a line. The model paints the final one by distance on the car surface."""
        k = s.get('width', 1)
        if 'color' in s:
            return self.stroke(s, self.px*1.15*k, s['color'])

        def soft(width, color, alpha, dy=0):
            return self.path(s, 'none', f'stroke="{color}" stroke-width="{width*k}" stroke-opacity="{alpha}" transform="translate(0 {dy*k})"')
        if s.get('kind', 'seam') == 'seam':
            return soft(6, '#fff', .16, 4.5)+soft(7, '#000', .16, -1.5)+soft(4, '#000', .25, -.6)+soft(2.2, '#111', .9)
        up = -1 if s['kind'] == 'crease' else 1
        return soft(5, '#fff', .22, 2.5*up)+soft(3, '#000', .2, -2*up)+soft(1.5, '#000', .3, -up)

    def layers(self, v, ids=False, under=None):
        """Flat drawing of the panels. With ids, white is tintable paint and black is everything else.
        Shapes marked `under` have a fixed or a paint colour and lie below the painted light. under picks one kind only."""
        view, out = self.car['views'][v], ''
        for s in view['shapes']:
            if s['id'] == 'silhouette' or (under is not None and under != bool(s.get('under'))):
                continue
            s = {**s, '_v': v}
            tint = s.get('mat', 'paint') in TINT
            out += self.path(s, ('#fff' if tint else '#000') if ids else None)
            if s.get('edge') and not ids:
                out += self.stroke(s, self.px*.9, s['edge'] if isinstance(s['edge'], str) else '#1b1d20')
        return out

    def texture(self, v, out, box=None, keep=None, clip=None):
        """Neutral paint, painted light, panels, wheel openings, then nearest-pixel reduction."""
        view, box, n = self.car['views'][v], box or self.half(v), out.stem
        tone = view.get('tone', [[0, PAINT], [1, PAINT]])
        b = self.box(v)
        base = (f'<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="{b[1]}" y2="{b[1]+b[3]}">' +
                ''.join(f'<stop offset="{o}" stop-color="rgb({c},{c},{c})"/>' for o, c in tone) +
                f'</linearGradient></defs><rect x="{b[0]-99}" y="{b[1]-99}" width="{b[2]+198}" height="{b[3]+198}" fill="url(#g)"/>')
        img, w, h = self.svg(n+'_base', box, 1, base)
        cmd = ['magick', img]
        if any(s.get('under') for s in view['shapes']):
            low, *_ = self.svg(n+'_u', box, SS, self.layers(v, under=True))
            cmd += ['(', low, '-sample', f'{w}x{h}!', '-channel', 'A', '-threshold', '50%', '+channel', ')', '-composite']
        for i, s in enumerate(view.get('light', [])):
            c = '#fff' if s['v'] > 0 else '#000'
            s = {**s, '_v': v}
            shape = self.stroke(s, s['width'], c) if 'width' in s else self.path(s, c)
            lay, *_ = self.svg(f'{n}_l{i}', box, 1, f'<g opacity="{abs(s["v"])}">{shape}</g>')
            cmd += ['(', lay, '-channel', 'RGBA', '-blur', f'0x{s.get("blur", 2)/self.px:.1f}', ')', '-composite']
        panels, *_ = self.svg(n+'_p', box, SS, self.layers(v, under=False))
        lines, *_ = self.svg(n+'_s', box, SS, ''.join(self.mark({**s, '_v': v}) for s in view.get('lines', []) if s.get('draw', True)))
        # Panels are sampled, never averaged, so their edges stay sharp. Lines keep their soft shadow.
        cmd += ['+dither', '-colors', self.car.get('colors', 24), '-colorspace', 'sRGB', *(['-type', 'TrueColorAlpha'] if self.car.get('keep_hue') or self.car.get('true_color') else []),      # an all grey ground would take the colour out of the panels
                '(', panels, '-sample', f'{w}x{h}!', '-channel', 'A', '-threshold', '50%', '+channel', ')', '-composite',
                '(', lines, '-filter', 'box', '-resize', f'{w}x{h}!', ')', '-composite']
        cut = ''.join(self.path({**s, '_v': v}, '#000') for s in view.get('cut', []))
        if clip:
            hole = f'<rect x="{box[0]-9}" y="{box[1]-9}" width="{box[2]+18}" height="{box[3]+18}" fill="#000"/>' + \
                ''.join(self.path({**s, 'sym': False, '_v': v}, '#fff') for s in view['shapes'] if s['id'] in clip)
        elif cut:
            hole = f'<rect x="{box[0]-9}" y="{box[1]-9}" width="{box[2]+18}" height="{box[3]+18}" fill="#fff"/>{cut}'
        else:
            hole = None
        if hole:
            m, *_ = self.svg(n+'_a', box, SS, hole)
            cmd += ['(', m, '-alpha', 'off', '-filter', 'box', '-resize', f'{w}x{h}!', '-threshold', '50%', ')',
                    '-alpha', 'off', '-compose', 'CopyOpacity', '-composite']
        run(*cmd, '-define', 'png:color-type=6', out)

    def mask(self, v, out):
        body = '<rect x="-9999" y="-9999" width="29999" height="29999" fill="#fff"/>' + self.layers(v, True)
        m, w, h = self.svg(out.stem, self.half(v), SS, body)
        run('magick', m, '-alpha', 'off', '-sample', f'{w}x{h}!', '-threshold', '50%', out)

    def part(self, name, p, out):
        """A detail with its own drawing, for example a wheel face, or a crop of a view cut to named shapes."""
        if 'from' in p:
            return self.texture(p['from'], out, p['box'], clip=p.get('clip'))
        body = ''.join(self.path({**s, '_v': 'side'}) if not s.get('repeat') else ''.join(
            f'<g transform="rotate({360*k/s["repeat"]})">{self.path({**s, "_v": "side"})}</g>' for k in range(s['repeat']))
            for s in p['shapes'])
        m, w, h = self.svg('part_'+name, p['box'], SS, body)
        run('magick', m, '-filter', 'box', '-resize', f'{w}x{h}!', '-channel', 'A', '-threshold', '50%', '+channel',
            '+dither', '-colors', 24, '-define', 'png:color-type=6', out)

    def view(self, v, out, scale=1.0):
        """Complete orthographic drawing with wheels and mirrors, for people and for overlays."""
        view, b = self.car['views'][v], self.box(v)
        m = 48
        box = (b[0]-m, b[1]-m, b[2]+2*m, b[3]+2*m)
        sil = next(s for s in view['shapes'] if s['id'] == 'silhouette')
        body = f'<rect x="{box[0]}" y="{box[1]}" width="{box[2]+9}" height="{box[3]+9}" fill="#f5dada"/>'
        under = ''.join(self.path({**s, '_v': v}) for s in view.get('behind', []))
        cut = ''.join(self.path({**s, '_v': v}, '#151515') for s in view.get('cut', []))
        body += under+self.path({**sil, '_v': v}, '#a6a6a6', 'stroke="#171a20" stroke-width="1.3"')
        # Trim may run past the outline for the textures. The drawing shows it only inside.
        body += f'<clipPath id="sil"><path d="{sil["d"]}"/></clipPath><g clip-path="url(#sil)">{self.layers(v)}</g>'+cut
        body += ''.join(self.path({**s, '_v': v}) for s in view.get('front', []))
        if v == 'side' and 'wheel' in self.car['parts']:
            D, wheel = self.car['dims'], self.car['parts']['wheel']['shapes']
            for x in (D['front_overhang'], D['front_overhang']+D['wheelbase']):
                body += f'<g transform="translate({x/self.u} {(D["height"]-D["tyre_diameter"]/2)/self.u})">' + ''.join(
                    ''.join(f'<g transform="rotate({360*k/s.get("repeat", 1)})">{self.path({**s, "_v": v})}</g>'
                            for k in range(s.get('repeat', 1))) for s in wheel)+'</g>'
        p, w, h = self.svg('view_'+v, box, self.px*2, body)
        shutil.copy(p, out)

    def overlay(self, v, g, out):
        """Lines over a guide image. origin and end are the pixels of the view datum ends."""
        (x0, y0), (x1, y1) = g['origin'], g['end']
        D, u = self.car['dims'], self.u
        k = {'side': (x1-x0)/(D['length']/u), 'top': (x1-x0)/(D['length']/u)}.get(v, (y0-y1)/(D['height']/u))
        oy = y0 if v == 'top' else y0-D['height']/u*k
        body = ''.join(self.stroke({**s, '_v': v}, 1.2, '#f0f') for s in items(self.car['views'][v]))
        src = self.root/g['image']
        w, h = subprocess.run(['magick', 'identify', '-format', '%w %h', str(src)], capture_output=True, text=True, check=True).stdout.split()
        s = self.tmp/f'over_{v}.svg'
        s.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}"><g transform="translate({x0} {oy}) scale({k})">{body}</g></svg>')
        o = s.with_suffix('.png')
        run('sips', '-s', 'format', 'png', s, '--out', o) if shutil.which('sips') else run('rsvg-convert', s, '-o', o)
        run('magick', src, o, '-composite', *(['-crop', g['crop'], '+repage'] if 'crop' in g else []), out)


def drawers(car, root, tmp):
    """One drawer per view. Front and rear get the most pixels, because they are seen up close."""
    ppm = {'side': 128, 'top': 128, 'front': 192, 'rear': 192, **car.get('density', {})}
    return {v: Draw(car, root, tmp, ppm[v]) for v in VIEWS}


def main():
    root = Path(sys.argv[1]).resolve()
    car = json.loads((root/'car.json').read_text())
    errors, notes = check(car)
    for e in errors:
        print('ERROR', e)
    for n in notes:
        print('NOTE', n)
    if errors or '--check' in sys.argv:
        sys.exit(bool(errors))
    (root/'lines.json').write_text(json.dumps(lines_mm(car), separators=(',', ':')))
    tex, views = root/'textures', root/'views'
    tex.mkdir(exist_ok=True)
    views.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as t:
        d = drawers(car, root, Path(t))
        jobs = [(d[v].view, v, views/f'{v}.png') for v in VIEWS]
        jobs += [(d[v].texture, v, tex/f'{v}.png') for v in VIEWS]+[(d[v].mask, v, tex/f'{v}_mask.png') for v in VIEWS]
        jobs += [((Draw(car, root, Path(t), p['ppm']) if 'ppm' in p else d[p.get('from', 'side')]).part, k, p, tex/f'{k}.png') for k, p in car['parts'].items()]
        jobs += [(d[v].overlay, v, g, Path(t)/f'overlay_{v}.png') for v, g in car.get('guides', {}).items()]
        with ThreadPoolExecutor(4) as pool:
            for j in [pool.submit(*q) for q in jobs]:
                j.result()
        # Review sheet: renders, drawings, neutral textures and the same textures tinted.
        tint = car['paint']
        big = lambda p, k: ['(', p, '-filter', 'point', '-resize', f'{k}%', '-bordercolor', 'none', '-border', '10', ')']
        rows, T = [], Path(t)
        if (root/'reference.png').exists():
            run('magick', root/'reference.png', '-resize', '2400x', T/'r0.png')
            rows.append(T/'r0.png')
        run('magick', *[views/f'{v}.png' for v in ('top', 'front', 'side', 'rear')], '-background', '#f5dada', '-gravity', 'center', '+append', '-resize', '2400x', T/'r1.png')
        run('magick', '-background', 'none', *big(tex/'side.png', 280), *big(tex/'top.png', 280), '+append', '+repage', '-background', '#d9d4e8', '-flatten', '-resize', '2400x', T/'r2.png')
        for v in VIEWS:
            run('magick', tex/f'{v}.png', '(', '+clone', '-alpha', 'off', '-fill', tint, '-colorize', '100', '-evaluate', 'multiply', str(255/PAINT), ')',
                '-compose', 'Multiply', '-composite', '(', tex/f'{v}.png', '-alpha', 'off', '(', tex/f'{v}_mask.png', '-negate', ')',
                '-compose', 'CopyOpacity', '-composite', ')', '-compose', 'Over', '-composite', '(', tex/f'{v}.png', '-alpha', 'extract', ')',
                '-compose', 'CopyOpacity', '-composite', T/f'tint_{v}.png')
        for v in ('front', 'rear'):
            run('magick', '(', T/f'tint_{v}.png', '-flop', ')', T/f'tint_{v}.png', '+append', T/f'tint_{v}.png')
        run('magick', '-background', 'none', *big(T/'tint_side.png', 300), *big(T/'tint_front.png', 200), *big(T/'tint_rear.png', 200), '-gravity', 'center', '+append', '+repage', '-background', '#d9d4e8', '-flatten', '-resize', '2400x', T/'r3.png')
        run('magick', '-background', 'none', *[x for k in car['parts'] for x in big(tex/f'{k}.png', 500)], '-gravity', 'center', '+append', '+repage', '-background', '#d9d4e8', '-flatten', '-resize', '2400x>', T/'r4.png')
        run('magick', *rows, T/'r1.png', T/'r2.png', T/'r3.png', T/'r4.png', '-background', '#d9d4e8', '-gravity', 'center', '-append', root/'review.png')
        for v in car.get('guides', {}):
            shutil.copy(T/f'overlay_{v}.png', views/f'{v}_overlay.png')
    print('OK', root/'review.png')


if __name__ == '__main__':
    main()
