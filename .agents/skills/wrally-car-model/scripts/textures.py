"""Draw the model textures from design/car.json: features that become separate parts are left out."""
import copy, json, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2]/'wrally-car-assets/scripts'))
import build

# Cut from the front or rear drawing and wrapped around the corner, so both sides of the edge always match.
WRAPS = {'headlight': 'front', 'foglight': 'front', 'taillight_panel': 'rear', 'taillight': 'side', 'reflector': 'rear'}
OMIT = {'side': 'dlo windscreen backlight headlight taillight reflector grille_lower foglight glass_ seam_ door_',
        'front': 'windscreen headlight foglight seam_',
        'rear': 'backlight spoiler stop wiper taillight reverse reflector seam_',
        'top': 'cowl windscreen backlight spoiler stop dlo glass_ headlight taillight seam_'}


def circle(r, back=False):
    y, k = (-1 if back else 1)*r, .7071*r
    y2 = (-1 if back else 1)*k
    return f'M0 {-y}Q{r*.4142} {-y} {k} {-y2}T{r} 0T{k} {y2}T0 {y}T{-k} {y2}T{-r} 0T{-k} {-y2}T0 {-y}Z'


def main(root):
    car, out = json.loads((root/'design/car.json').read_text()), root/'models/textures'
    out.mkdir(parents=True, exist_ok=True)
    body = copy.deepcopy(car)
    for v, names in OMIT.items():
        for group in ('shapes', 'lines'):
            body['views'][v][group] = [s for s in body['views'][v][group] if not s['id'].startswith(tuple(names.split()))]
    for v in build.VIEWS:       # model.py paints the lines on the finished surface
        body['views'][v]['lines'] = [s for s in body['views'][v]['lines'] if 'color' in s]
    info = {}
    with tempfile.TemporaryDirectory() as t:
        ds, tint = build.drawers(body, root/'design', Path(t)), car['paint']

        def face(v):
            d = ds[v]
            raw, mask = Path(t)/f'{v}_n.png', Path(t)/f'{v}_m.png'
            d.texture(v, raw)
            d.mask(v, mask)
            build.run('magick', raw, '(', '+clone', '-alpha', 'off', '-fill', tint, '-colorize', '100', '-evaluate', 'multiply', str(255/build.PAINT), ')',
                      '-compose', 'Multiply', '-composite', '(', raw, '-alpha', 'off', '(', mask, '-negate', ')', '-compose', 'CopyOpacity', '-composite', ')',
                      '-compose', 'Over', '-composite', '(', raw, '-alpha', 'extract', ')', '-compose', 'CopyOpacity', '-composite', '-define', 'png:color-type=6', out/f'{v}.png')

        def wrap(name, v):
            """Lamp drawing with its outer end stretched, on an opaque ground."""
            d, prefix = ds['front'], name.split('_')[0]
            shapes = [s for s in car['views'][v]['shapes'] if s['id'].startswith((prefix, 'reverse_light') if prefix == 'taillight' else prefix)]
            b = [build.bounds(s['d']) for s in shapes if s['id'].startswith(name)]
            box = [0 if name == 'taillight_panel' else min(q[0] for q in b), min(q[1] for q in b), 0, max(q[3] for q in b)-min(q[1] for q in b)]
            box[2] = max(q[2] for q in b)-box[0]
            k = 1 if v == 'side' else 1.7
            ink = ''.join(d.path({**s, 'sym': False, '_v': v}) for s in shapes if not (name == 'headlight' and s['id'] in ('headlight_projector', 'headlight_eye', 'headlight_drl')))
            ground = f'<rect x="{box[0]*k}" y="{box[1]}" width="{box[2]*k}" height="{box[3]}" fill="#151515"/>'
            m, w, h = d.svg('w_'+name, (box[0]*k, box[1], box[2]*k, box[3]), 4, f'{ground}<g transform="scale({k} 1)">{ink}</g>')
            build.run('magick', m, '-alpha', 'off', '-sample', f'{w}x{h}!', out/f'{name}.png')
            info[name] = [box[0], box[1], w*d.px/k, h*d.px]

        def wheel(name, shapes):
            q = copy.deepcopy(car['parts']['wheel'])
            ds['side'].part(name, {'box': q['box'], 'shapes': shapes}, out/f'{name}.png')

        W = car['parts']['wheel']['shapes']
        rim = [dict(id='ring', mat='metal', d=circle(64)+circle(57, True))]+[s for s in W if s['id'] in ('spoke', 'hub', 'cap', 'bolt')]
        jobs = [(face, v) for v in build.VIEWS]+[(wrap, n, v) for n, v in WRAPS.items()]
        jobs += [(wheel, 'rim', rim), (wheel, 'brake', [s for s in W if s['id'] in ('disc', 'hub')])]
        with ThreadPoolExecutor(4) as pool:
            for j in [pool.submit(*q) for q in jobs]:
                j.result()
        for v in build.VIEWS:
            d = ds[v]
            b = d.half(v)
            w, h = map(int, subprocess.run(['magick', 'identify', '-format', '%w %h', str(out/f'{v}.png')], capture_output=True, text=True, check=True).stdout.split())
            info[v] = [b[0], b[1], w*d.px, h*d.px]
        info['rim'] = info['brake'] = [*car['parts']['wheel']['box']]
    (out/'uv.json').write_text(json.dumps(info))


if __name__ == '__main__':
    main(Path(sys.argv[1]).resolve())
