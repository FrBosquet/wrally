"""python3 viewer.py <car dir> <site dir>   put the model in the interactive viewer, with the drawings as overlay

Serve <site dir> over HTTP and open /<car>/models/.
"""
import json, re, shutil, subprocess, sys
from pathlib import Path
root, site = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
repo = Path(__file__).resolve().parents[4]
car = json.loads((root/'design/car.json').read_text())
name = re.sub(r'\W+', '-', car['name'].lower()).strip('-')
out = site/name
for d in ('design', 'specs', 'models'):
    (out/d).mkdir(parents=True, exist_ok=True)
source = Path(__file__).resolve().parents[1]/'assets/viewer'
shutil.copy(source/'index.html', out/'models')
(out/'models/viewer.js').write_text((source/'viewer.js').read_text())
# The viewer tints the paint with the game's own code, so both show the same colour.
strip = "const {stripTypeScriptTypes:s}=require('module');process.stdout.write(s(require('fs').readFileSync(process.argv[1],'utf8')))"
(out/'models/paint.js').write_text(subprocess.run(['node', '--no-warnings', '-e', strip, str(repo/'src/paint.ts')], capture_output=True, text=True, check=True).stdout)
shutil.copy(next(repo.glob('cars/*/*/models/studio.hdr')), out/'models')
shutil.copy(root/'models/model.glb', out/'models')
three = site/'three'
if not three.exists():
    main = Path(subprocess.run(['git', '-C', str(repo), 'rev-parse', '--path-format=absolute', '--git-common-dir'], capture_output=True, text=True, check=True).stdout.strip()).parent
    three.symlink_to(main/'node_modules/three')
# The four drawings in one row, 2 pixels per drawing unit, with a margin of 48 units.
D, u, x, crops, anchors = car['dims'], car['unit_mm'], 0, {}, {}
k = 2000/u
for v in ('side', 'front', 'rear', 'top'):
    w, h = map(int, subprocess.run(['magick', 'identify', '-format', '%w %h', str(root/f'design/views/{v}.png')], capture_output=True, text=True, check=True).stdout.split())
    crops[v] = [x, 0, w, h]
    half = (D['length'] if v in ('side', 'top') else D['width'])/2000*k
    anchors[v] = [x+96+half, 96+(D['width']/2000 if v == 'top' else D['height']/1000)*k, k]
    x += w
subprocess.run(['magick', *[str(root/f'design/views/{v}.png') for v in crops], '+append', str(out/'design/design.png')], check=True)
(out/'design/design.json').write_text(json.dumps({'length_mm': D['length'], 'width_mm': D['width'], 'height_mm': D['height'], 'views': crops}))
detail = {'Faro': {'target': [-.65, .73, -1.88], 'offset': [-1.95, .49, -2.36]}, 'Piloto': {'target': [-.6, .89, 1.85], 'offset': [-2.2, .5, 2.8]}}
if {'deck', 'round_lamps'} & set(json.loads((root/'specs/form.json').read_text())):      # low cars and round lamps: aim at the lamps of the drawings
    sys.path.insert(0, str(repo/'.agents/skills/wrally-car-assets/scripts'))
    import build
    for label, face, lamp in (('Faro', 'front', 'headlight'), ('Piloto', 'rear', 'taillight')):
        b, s = build.bounds(build.named(car, face)[lamp]), build.bounds(build.named(car, 'side')[lamp])
        detail[label]['target'] = [round(q, 3) for q in (-(b[0]+b[2])/2*u/1000, (D['height']-(b[1]+b[3])/2*u)/1000, ((s[0]+s[2])/2*u-D['length']/2)/1000)]
own = root/'specs/paints.json'
kits = json.loads((root/'specs/form.json').read_text()).get('kits', {})
paints = json.loads(own.read_text()) if own.exists() else [{'name': 'Color del diseño', 'color': car['paint'], 'finish': k} for k in ('metallic', 'solid', 'matte')]
(out/'specs/review.json').write_text(json.dumps({'name': f"{car['name']} {car['year']}", 'previous': False, **({'kits': {'': json.loads((root/'specs/form.json').read_text()).get('plain_name', 'Serie'), **{k: q['name'] for k, q in kits.items()}}} if kits else {}), 'paints': paints, 'anchors': anchors, 'labels': {'Spoiler': 'Alerón móvil'} if 'flap' in json.loads((root/'specs/form.json').read_text()) else {}, 'detailViews': detail}))
print(f'/{name}/models/')
