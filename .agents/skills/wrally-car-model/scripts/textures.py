"""Draw the model textures from design/car.json: features that become separate parts are left out.

Paint stays neutral grey. `<view>_mask.png` is white where the car colour goes, so the game can tint it.
"""
import copy, json, math, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2]/'wrally-car-assets/scripts'))
import build

# Cut from the front or rear drawing and wrapped around the corner, so both sides of the edge always match.
WRAPS = {'headlight': 'front', 'foglight': 'front', 'taillight_panel': 'rear', 'taillight': 'side', 'reflector': 'rear'}
OMIT = {'side': 'dlo windscreen backlight headlight taillight reflector grille_lower foglight glass_ seam_ door_',
        'front': 'windscreen headlight foglight seam_',
        'rear': 'backlight spoiler stop wiper taillight reverse reflector seam_',
        'top': 'cowl windscreen backlight spoiler stop dlo glass_ headlight taillight seam_ splitter'}

SEALED = ('coupe2',)          # bodies whose glass lies in the painted surface, so its black border is painted
RING = ('taillight', 'taillight_glow', 'taillight_tube', 'taillight_well', 'taillight_hole')     # solid when the lamp is hollow


def circle(r, back=False):
    y, k = (-1 if back else 1)*r, .7071*r
    y2 = (-1 if back else 1)*k
    return f'M0 {-y}Q{r*.4142} {-y} {k} {-y2}T{r} 0T{k} {y2}T0 {y}T{-k} {y2}T{-r} 0T{-k} {-y2}T0 {-y}Z'


def dress(car, kit):
    """The car with the drawings of one version: per view, `drop` takes shapes and lines away, `shapes` go in at the first dropped shape, `lines` at the end."""
    car = copy.deepcopy(car)
    for v, q in car['kits'][kit].items():
        V, gone = car['views'][v], set(q.get('drop', ()))
        at = next((i for i, s in enumerate(V['shapes']) if s['id'] in gone), len(V['shapes']))
        V['shapes'] = [*(s for s in V['shapes'][:at] if s['id'] not in gone), *q.get('shapes', ()), *(s for s in V['shapes'][at:] if s['id'] not in gone)]
        V['lines'] = [*(s for s in V['lines'] if s['id'] not in gone), *q.get('lines', ())]
    return car


def bare(car, form):
    """The drawings without the features that become separate parts."""
    body = copy.deepcopy(car)
    for v, names in OMIT.items():
        for group in ('shapes', 'lines'):
            body['views'][v][group] = [s for s in body['views'][v][group] if not s['id'].startswith(tuple(names.split())) or (car['body'] in SEALED and s['id'].endswith('_seal'))]
    for v in build.VIEWS:       # model.py paints the lines on the finished surface
        body['views'][v]['lines'] = [s for s in body['views'][v]['lines'] if 'color' in s]
    if car['body'] in SEALED or 'round_lamps' in form:   # the game lights these round shapes, a painted soft shine would stop at every change of drawing
        for v in build.VIEWS:
            body['views'][v]['light'] = [q for q in body['views'][v].get('light', []) if q['v'] < 0 or q['blur'] < 3]
            # one shade for each height, so the drawings meet without a step
            body['views'][v]['tone'] = [[0, 155], [1, 155]] if v == 'top' else [[0, 155], [.42, 155], [.6, 140], [.74, 116], [.9, 95], [1, 60]]
    for v, gone in form.get('skip_light', {}).items():      # painted light that the modelled shape now makes by itself
        body['views'][v]['light'] = [q for i, q in enumerate(car['views'][v].get('light', [])) if i not in gone and q in body['views'][v]['light']]
    for v, more in form.get('add_light', {}).items():
        body['views'][v]['light'] = body['views'][v].get('light', [])+more
    if 'repaint' in form:       # shapes laid over the drawings, where the finished surface needs them
        for v in build.VIEWS:
            body['views'][v]['shapes'] += [q for q in form['repaint'].get(v, []) if 'mat' in q]
    for v, names in form.get('skip_shapes', {}).items():        # drawn again, and better, in the view next to it
        body['views'][v]['shapes'] = [s for s in body['views'][v]['shapes'] if not s['id'].startswith(tuple(names))]
    if 'exhaust' in form:       # the tips are solid
        body['views']['rear']['shapes'] = [s for s in body['views']['rear']['shapes'] if not s['id'].startswith('exhaust') or s['id'] == 'exhaust_surround']
    return body


def main(root):
    car, out = json.loads((root/'design/car.json').read_text()), root/'models/textures'
    out.mkdir(parents=True, exist_ok=True)
    form = json.loads((root/'specs/form.json').read_text())
    for v, new in form.get('redraw', {}).items():       # drawn shapes and lines refitted to the finished surface
        for s in car['views'][v]['shapes']+car['views'][v]['lines']:
            s['d'] = new.get(s['id'], s['d'])
    hollow_tail = isinstance(q := car['decisions']['taillight'], dict) and q['value'].startswith('modelled')
    wraps = {k: v for k, v in WRAPS.items() if any(s['id'].startswith(k) for s in car['views'][v]['shapes']) and not ((hollow_tail or form.get('tail_wrap') == 'rear') and k == 'taillight')}
    body, *worn = (bare(q, form) for q in (car, *(dress(car, k) for k in car.get('kits', {}))))
    # Two materials whose border is cut in the mesh: every view is drawn twice, all in the fixed material above and all in paint below
    two, plain = 'panels' in form, None
    if two:
        plain = copy.deepcopy(body)
        for v in build.VIEWS:
            q = body['views'][v]
            plain['views'][v]['shapes'] = [s for s in q['shapes'] if s['id'] == 'silhouette']+form['panels'].get('on_paint', {}).get(v, [])
            plain['views'][v]['light'] = [s for s in q.get('light', []) if s['v'] > 0 and not form['panels'].get('plain_paint')]      # dark strokes read as dirt on plain paint, and with plain_paint so do all
            q['shapes'] = [{'id': 'ground', 'mat': form['panels']['ground'], 'under': True, 'd': 'M-999 -999L2999 -999L2999 1999L-999 1999Z'}]+[s for s in q['shapes'] if s.get('mat') != 'paint' or s['id'] == 'silhouette']
            if form['panels'].get('arches'):
                q['cut'] = plain['views'][v]['cut'] = []
    info = {}
    with tempfile.TemporaryDirectory() as t:
        ds = build.drawers(body, root/'design', Path(t))
        if two:
            (Path(t)/'plain').mkdir()
            dp = build.drawers(plain, root/'design', Path(t)/'plain')

        def face(v, ds=ds, name=None):
            d, name = ds[v], name or v
            raw, mask = d.tmp/f'{v}_n.png', out/f'{name}_mask.png'
            d.texture(v, raw)
            d.mask(v, mask)
            # finished colours never take the car colour, a shine takes most of it
            over = [{**q, '_v': v} for q in form.get('repaint', {}).get(v, []) if 'mat' not in q]
            top = []
            if over:
                m, w, h = d.svg(f'{v}_o', d.half(v), build.SS, ''.join(d.path(q, q.get('color', '#fff')) for q in over))
                top = ['(', m, '-sample', f'{w}x{h}!', '-channel', 'A', '-threshold', '50%', '+channel', ')', '-compose', 'Over', '-composite']
                grey = lambda q: round(255*(1-q['shine'])) if 'shine' in q else 0
                m, *_ = d.svg(f'{v}_om', d.half(v), build.SS, ''.join(d.path(q, f'rgb({grey(q)},{grey(q)},{grey(q)})') for q in over))
                build.run('magick', mask, '(', m, '-sample', f'{w}x{h}!', '-channel', 'A', '-threshold', '50%', '+channel', ')', '-compose', 'Over', '-composite', mask)
            build.run('magick', raw, '-alpha', 'off', *top, '(', raw, '-alpha', 'extract', ')', '-compose', 'CopyOpacity', '-composite', '-define', 'png:color-type=6', out/f'{name}.png')
            if two and name == v:
                a, b = Path(t)/f'{v}_plain.png', Path(t)/f'{v}_plain_mask.png'
                dp[v].texture(v, a)
                dp[v].mask(v, b)
                build.run('magick', out/f'{v}.png', a, '-append', '-define', 'png:color-type=6', out/f'{v}.png')
                build.run('magick', mask, b, '-append', mask)

        def wrap(name, v):
            """Lamp drawing with its outer end stretched, on an opaque ground."""
            d, prefix = ds['front'], name.split('_')[0]
            shapes = [s for s in car['views'][v]['shapes'] if not (hollow_tail and s['id'] in RING) and s['id'].startswith((prefix, 'reverse_light', 'tail_slot') if prefix == 'taillight' else prefix)]
            b = [build.bounds(s['d']) for s in shapes if s['id'].startswith(name)]
            box = [0 if name == 'taillight_panel' else min(q[0] for q in b), min(q[1] for q in b), 0, max(q[3] for q in b)-min(q[1] for q in b)]
            box[2] = max(q[2] for q in b)-box[0]
            k = 1 if v == 'side' else 1.7
            painted = str(car['decisions'].get('headlight', {}).get('value', '')).startswith('painted') if isinstance(car['decisions'].get('headlight'), dict) else False
            ink = ''.join(d.path({**s, 'sym': False, '_v': v}) for s in shapes if not (name == 'headlight' and not painted and s['id'] in ('headlight_projector', 'headlight_eye', 'headlight_drl', *form.get('lamp_lights', ()))))
            if hollow_tail and name == 'taillight_panel':       # nothing shows past the solid ring
                r = build.bounds(next(s['d'] for s in car['views'][v]['shapes'] if s['id'] == 'taillight'))
                ink += f'<rect x="{(r[0]+r[2])/2}" y="{box[1]}" width="999" height="{box[3]}" fill="{car["materials"].get("jet", "#151515")}"/>'
            ground = f'<rect x="{box[0]*k}" y="{box[1]}" width="{box[2]*k}" height="{box[3]}" fill="#151515"/>'
            m, w, h = d.svg('w_'+name, (box[0]*k, box[1], box[2]*k, box[3]), 4, f'{ground}<g transform="scale({k} 1)">{ink}</g>')
            build.run('magick', m, '-alpha', 'off', '-sample', f'{w}x{h}!', out/f'{name}.png')
            info[name] = [box[0], box[1], w*d.px/k, h*d.px]

        def wheel(name, shapes):
            q = copy.deepcopy(car['parts']['wheel'])
            d = build.Draw(car, root/'design', Path(t), q['ppm']) if 'ppm' in q else ds['side']
            d.part(name, {'box': q['box'], 'shapes': shapes}, out/f'{name}.png')

        def lamp(q):
            """Face of one round lamp, cropped from its drawing."""
            v, x, y, r = q['view'], q['x'], q['y'], q['lens']
            d = build.Draw(car, root/'design', Path(t), 240)
            shapes = [{**s, 'sym': False} for s in car['views'][v]['shapes']+car['views'][v].get('front', []) if s['id'] in q['shapes']]
            ground = {'id': 'ground', 'mat': shapes[0]['mat'], 'd': f'M{x-r} {y-r}h{2*r}v{2*r}h{-2*r}Z'}      # the corners show at the edge of a lens with few sides
            d.part('lamp_'+q['name'], {'box': [x-r, y-r, 2*r, 2*r], 'shapes': [ground, *shapes]}, out/f"lamp_{q['name']}.png")
            info['lamp_'+q['name']] = [x-r, y-r, 2*r, 2*r]

        def plate(q):
            """Drawing of a thin plate on the body, finer than the panel under it."""
            d = build.Draw(car, root/'design', Path(t), q.get('ppm', 256))
            shapes = [{**s, '_v': q['view']} for s in car['views'][q['view']]['shapes'] if s['id'].startswith(q['shapes'])]
            b = [build.bounds(s['d']) for s in shapes]
            x, y = min(k[0] for k in b), min(k[1] for k in b)
            box = [x, y, max(k[2] for k in b)-x, max(k[3] for k in b)-y]
            d.part(q['name'], {'box': box, 'shapes': shapes}, out/f"{q['name']}.png")
            info[q['name']] = [x, y, *(max(1, math.ceil(k/d.px-1e-6))*d.px for k in box[2:])]

        def loose(q):
            """Drawing of a strap, along x from its first end, centred on y = 0."""
            d, p = build.Draw(car, root/'design', Path(t), q.get('ppm', 512)), car['parts'][q['name']]
            d.part(q['name'], p, out/f"{q['name']}.png")
            info[q['name']] = [*p['box'][:2], *(max(1, math.ceil(k/d.px-1e-6))*d.px for k in p['box'][2:])]

        W = car['parts']['wheel']['shapes']
        rid = {s['id']: s for s in W}
        rim = [dict(id='ring', mat='metal', d=circle(64)+circle(57, True))]+[s for s in W if s['id'] in ('spoke', 'hub', 'cap', 'bolt')]
        if 'barrel' not in rid:     # a solid disc with painted windows
            rim = [s for s in W if not s['id'].startswith('tyre')]
        elif 'rim_in' in rid:         # rim edge drawn in two tones, and spokes in several shapes
            r = [build.bounds(rid[k]['d'])[2] for k in ('rim', 'rim_in', 'barrel')]
            rim = [dict(id=f'ring{i}', mat=rid[k]['mat'], d=circle(r[i])+circle(r[i+1], True)) for i, k in enumerate(('rim', 'rim_in'))]
            rim += [s for s in W if s['id'].startswith(('spoke', 'hub', 'cap', 'bolt'))]
        jobs = [(face, v) for v in build.VIEWS]+[(wrap, n, v) for n, v in wraps.items()]
        jobs += [(wheel, 'rim', rim), (wheel, 'brake', [s for s in W if s['id'].startswith('disc') or s['id'] == 'hub'])]
        if form.get('solid_rim'):
            jobs.append((wheel, 'tyre_face', [s for s in W if s['id'].startswith('tyre')]))
        jobs += [(lamp, q) for q in form.get('round_lamps', [])+[q for q in form.get('stalk_lamps', []) if 'shapes' in q]]
        jobs += [(plate, q) for q in form.get('decals', [])]+[(loose, q) for q in form.get('strips', [])]
        for v, (middle, *names) in form.get('split', {}).items():       # a texture of its own for the right side, where the named shapes are turned round to read well
            other = copy.deepcopy(body)
            for s in other['views'][v]['shapes']:
                if s['id'].startswith(tuple(names)):
                    s['turn'] = middle
            (Path(t)/f'{v}_r').mkdir()
            jobs.append((face, v, build.drawers(other, root/'design', Path(t)/f'{v}_r'), f'{v}_r'))
        for kit, q in form.get('kits', {}).items():     # other rims for the same wheel, one drawing each
            if 'rim' in q:
                jobs.append((wheel, f'rim_{kit}', [s for s in car['parts'][q['rim']]['shapes'] if not s['id'].startswith(('tyre', 'barrel', 'disc', 'caliper'))]))
        for kit, b in zip(car.get('kits', {}), worn):      # the views a version draws in its own way
            (tmp := Path(t)/f'kit_{kit}').mkdir()
            own = build.drawers(b, root/'design', tmp)
            jobs += [(face, v, own, f'{v}_{kit}') for v in car['kits'][kit]]
        with ThreadPoolExecutor(4) as pool:
            for j in [pool.submit(*q) for q in jobs]:
                j.result()
        for v in build.VIEWS:
            d = ds[v]
            b = d.half(v)
            w, h = map(int, subprocess.run(['magick', 'identify', '-format', '%w %h', str(out/f'{v}.png')], capture_output=True, text=True, check=True).stdout.split())
            info[v] = [b[0], b[1], w*d.px, h*d.px/(2 if two else 1)]
        if 'lamp_disc' in form:     # round lamp face: light ring open at the top, projector in the middle
            M, r = {'jet': '#090c10', 'dark': '#1c2229', 'silver': '#c3cad0', 'lens': '#77818a', 'led_w': '#f6fcff', **car['materials']}, 20
            disc = [('jet', 20), ('dark', 18.6), ('led_w', 17.6), ('jet', 13.4), ('silver', 10.6), ('dark', 9.3), ('silver', 6.6), ('lens', 5.6), ('jet', 4.4)]
            ink = ''.join(f'<circle r="{k}" fill="{M[m]}"/>'+('<path d="M0 0L-7 -20H7Z" fill="%s"/>' % M['dark'] if m == 'led_w' else '') for m, k in disc)
            m, *_ = ds['front'].svg('projector', (-r, -r, 2*r, 2*r), 4, ink+f'<rect x="-3" y="-4" width="2.4" height="2.4" fill="{M["led_w"]}"/>')
            build.run('magick', m, '-alpha', 'off', '-sample', '40x40!', out/'projector.png')
        info['rim'] = info['brake'] = [*car['parts']['wheel']['box']]
    (out/'uv.json').write_text(json.dumps(info))


if __name__ == '__main__':
    main(Path(sys.argv[1]).resolve())
