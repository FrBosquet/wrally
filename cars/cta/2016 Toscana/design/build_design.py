"""Rebuild the Toscana design: textures with the shared skill, views as editable SVG plus PNG.

    python3 build_design.py [--views]     run from anywhere, needs Google Chrome for the view PNGs
"""
import copy, importlib.util, json, subprocess, sys, tempfile
from pathlib import Path
HERE = Path(__file__).resolve().parent
SKILL = next(p for p in HERE.parents if (p/'.agents/skills').exists())/'.agents/skills/wrally-car-assets/scripts/build.py'
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
spec = importlib.util.spec_from_file_location('build', SKILL)
B = importlib.util.module_from_spec(spec)
spec.loader.exec_module(B)
plain = B.run


def run(*a):
    """ImageMagick turns a grey base into a grey palette, which would drain the lamps. Ask for RGB after the reduction."""
    a = list(a)
    if '-colors' in a and '-composite' in a:
        i = a.index('-colors')+2
        a[i:i] = ['-type', 'TrueColorAlpha', '-colorspace', 'sRGB']
    plain(*a)


def shade(paint, k):
    return '#'+''.join(f'{min(255, round(int(paint[i:i+2], 16)*k)):02x}' for i in (1, 3, 5))


def body_of(st, kind, k):
    up = kind == 'crease'
    return st('#bff', 1.5*k, .5, (-.7 if up else .9)*k)+st('#00080a', 1.5*k, .45, (.7 if up else -.6)*k)


def view(self, v, out, scale=1.0):
    self = copy.copy(self)          # own palette, the textures share this drawer
    self.mats = dict(self.mats)
    car, V, b = self.car, self.car['views'][v], self.box(v)
    P, m = car['paint'], 40
    x, y, w, h = b[0]-m, b[1]-m, b[2]+2*m, b[3]+2*m
    self.mats.update({k: P for k in B.TINT}, body=P, bodylight=shade(P, 1.9), shade=shade(P, .45), handle=shade(P, 1.1))
    tag = lambda s: {**s, '_v': v}
    group = lambda id, body: f'<g id="{id}">{body}</g>\n'
    one = lambda s: f'<g id="{v}-{s["id"]}">{self.path(tag(s), extra="fill-rule=%sevenodd%s" % (chr(34), chr(34)))}</g>'
    sil = next(s for s in V['shapes'] if s['id'] == 'silhouette')
    stops = ''.join(f'<stop offset="{o}" stop-color="{shade(P, c/B.PAINT)}"/>' for o, c in V['tone'])
    blurs = sorted({s['blur'] for s in V['light']})
    defs = f'<linearGradient id="paint" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="{b[1]}" y2="{b[1]+b[3]}">{stops}</linearGradient>'
    defs += '<clipPath id="half"><rect x="0" y="-999" width="1999" height="2999"/></clipPath>'
    defs += f'<clipPath id="body"><path d="{sil["d"]}"/></clipPath>'
    defs += ''.join(f'<filter id="b{str(k).replace(".", "_")}" filterUnits="userSpaceOnUse" x="{x}" y="{y}" width="{w}" height="{h}"><feGaussianBlur stdDeviation="{k}"/></filter>' for k in blurs)
    defs += ('<pattern id="mesh" patternUnits="userSpaceOnUse" width="8" height="7"><rect width="8" height="7" fill="#07090b"/>'
             '<path d="M0 3.5L2 0H6L8 3.5L6 7H2Z" fill="none" stroke="#3a4046" stroke-width=".9"/></pattern>')
    light = ''
    for s in V['light']:
        c = '#d8fffb' if s['v'] > 0 else '#00090c'
        light += f'<g opacity="{abs(s["v"])}" filter="url(#b{str(s["blur"]).replace(".", "_")})">{self.path(tag(s), c)}</g>'
    lines = ''
    for s in V['lines']:
        if s.get('draw', True) and s['id'] != 'fuel_cap':
            k, kind, t = s.get('width', 1), s.get('kind', 'seam'), tag(s)
            st = lambda c, wd, a, dy=0: self.path(t, 'none', f'stroke="{c}" stroke-width="{wd}" stroke-opacity="{a}" transform="translate(0 {dy})"')
            line = lambda: st('#9ff', 1.3*k, .35, 1.1*k)+st('#00080a', 1.25*k, .95) if kind == 'seam' else body_of(st, kind, k)
            body = line()
            if s.get('sym') and v in ('front', 'rear'):
                t = {**t, 'sym': False}
                body = line()
                body = f'<g clip-path="url(#half)">{body}</g>'
                body += self.mirror(body, v)
            lines += f'<g id="{v}-{s["id"]}">{body}</g>'
    body = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#f5dada"/>'
    body += group('behind', ''.join(map(one, V.get('behind', []))))
    body += '<g clip-path="url(#body)">'+f'<path d="{sil["d"]}" fill="url(#paint)"/>'+group('light', light)
    shapes = [s for s in V['shapes'] if s['id'] != 'silhouette']
    detail = ''
    for s in shapes:
        detail += one(s)+(self.path(tag(s), 'none', f'stroke="{s["edge"]}" stroke-width="1"') if isinstance(s.get('edge'), str) else '')
    glass = lines+detail
    body += group('details', glass)+group('openings', ''.join(self.path(tag(s), '#07090b') for s in V.get('cut', [])))+'</g>'
    body += f'<path id="outline" d="{sil["d"]}" fill="none" stroke="#071c20" stroke-width="1.2"/>'
    if v == 'side':
        D, wheel = car['dims'], car['parts']['wheel']['shapes']
        for n, cx in (('front', D['front_overhang']), ('rear', D['front_overhang']+D['wheelbase'])):
            body += f'<g id="wheel-{n}" transform="translate({cx/self.u} {(D["height"]-D["tyre_diameter"]/2)/self.u})">'+''.join(
                f'<g transform="rotate({360*k/s.get("repeat", 1)})">{self.path(tag(s))}</g>' for s in wheel for k in range(s.get('repeat', 1)))+'</g>'
    body += group('front', ''.join(map(one, V.get('front', []))))
    px = 2
    svg = Path(out).with_suffix('.svg')
    svg.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{round(w*px)}" height="{round(h*px)}" viewBox="{x} {y} {w} {h}"><title>{car["name"]} {v}, 1 unit = {self.u} mm</title>'
                   f'<defs>{defs}</defs>\n<g stroke-linejoin="round" stroke-linecap="round">{body}</g></svg>\n')
    with tempfile.TemporaryDirectory() as t:
        subprocess.run([CHROME, '--headless', '--disable-gpu', '--hide-scrollbars', f'--user-data-dir={t}', f'--window-size={round(w*px)},{round(h*px)}',
                        f'--screenshot={out}', svg.as_uri()], check=True, capture_output=True, timeout=90)


mark = B.Draw.mark


def seamless(self, s):
    """Mirrored lines overlap at the centre and leave a dot. Clip each half there."""
    if not s.get('sym') or s['_v'] not in ('front', 'rear'):
        return mark(self, s)
    half = f'<g clip-path="url(#half)">{mark(self, {**s, "sym": False})}</g>'
    return '<clipPath id="half"><rect x="0" y="-999" width="1999" height="2999"/></clipPath>'+half+self.mirror(half, s['_v'])


B.run, B.Draw.view, B.Draw.mark = run, view, seamless
if __name__ == '__main__':
    if '--views' in sys.argv:
        car = json.loads((HERE/'car.json').read_text())
        (HERE/'views').mkdir(exist_ok=True)
        for v, d in B.drawers(car, HERE, HERE).items():
            d.view(v, HERE/'views'/f'{v}.png')
    else:
        sys.argv = [sys.argv[0], str(HERE)]
        B.main()
