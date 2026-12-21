"""Progressive vehicle registration. All working directories are disposable."""
import argparse
import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import verify
from warp import render
from track import track
from sequence import axes, rules

FILES = ('design.png', 'design.json', 'landmarks.json')
def require(ok, message):
    if not ok:
        raise ValueError(message)


def load(path):
    return json.loads(path.read_text())


def digest(root):
    return {f: hashlib.sha256((root/f).read_bytes()).hexdigest() for f in FILES}


def inspect(root):
    with tempfile.TemporaryDirectory() as tmp:
        crops = Path(tmp)/'crops'
        subprocess.run([sys.executable, Path(__file__).with_name('check.py'), root, crops],
                       check=True)
        verify.main(root, crops)
        return load(crops/'residuals.json')


def pixels(root):
    path = root/'design.png'
    w, h, depth = map(int, subprocess.check_output(
        ['magick', 'identify', '-format', '%w %h %z', path], text=True).split())
    require(depth == 8, 'Use PNG de 8 bits')
    raw = subprocess.check_output(['magick', path, '-depth', '8', 'rgba:-'])
    require(len(raw) == w*h*4, 'PNG incorrecto')
    return w, h, raw


def check_pixels(old, new, views, stage, priority):
    w, h, a = pixels(old)
    u, v, b = pixels(new)
    require((w, h) == (u, v), 'Cambió el tamaño de la lámina')
    for y in range(h):
        start = y*w*4
        end = start+4*w
        if a[start:end] == b[start:end]:
            continue
        row = bytearray(b[start:end])
        for name, (x, top, width, height) in views.items():
            if not top <= y < top+height:
                continue
            left, right = x, x+width
            if name not in axes(stage, priority):
                continue
            row[4*left:4*right] = a[start+4*left:start+4*right]
        require(row == a[start:end], f'Píxeles bloqueados modificados en fila {y}')


def compare_detail(old, new, views, stage, priority):
    for view in axes(stage, priority):
        x, y, w, h = views[view]
        subprocess.run(['magick', old/'design.png', new/'design.png', '-crop',
                        f'{w}x{h}+{x}+{y}', '+repage', '+append', '-resize', '300%',
                        new/f'compare-{view}.png'], check=True)


def check_marks(old, new, stage, priority):
    for key in ('origins', 'elevation_scale'):
        require(old[key] == new[key], f'Calibración modificada: {key}')
    require(old['points'].keys() == new['points'].keys(), 'Cobertura distinta')
    for view, end in old['ends'].items():
        if stage or view not in ('front', 'rear'):
            require(end == new['ends'][view], f'Ancla modificada: {view}')
    for name, obs in old['points'].items():
        current = new['points'][name]
        require(current.keys() == obs.keys(), f'Cobertura distinta: {name}')
        for view, point in obs.items():
            other = current[view]
            axis = axes(stage, priority).get(view)
            if axis is not None:
                require(point[1-axis] == other[1-axis], f'Eje bloqueado: {name}')
                continue
            require(point == other, f'Punto bloqueado: {view} {name}')


def validate(root, data, marks):
    require(marks.get('elevation_scale') == 'side', 'Falta elevation_scale=side')
    boxes = list(data['views'].values())
    for i, (x, y, w, h) in enumerate(boxes):
        for u, v, a, b in boxes[:i]:
            require(x+w <= u or u+a <= x or y+h <= v or v+b <= y, 'Recortes solapados')
    for view in ('front', 'rear'):
        require(marks['ends'][view][1] == marks['points']['roof_peak'][view][1],
                f'Techo y extremo inconsistentes: {view}')
    side = marks['origins']['side']
    scale = data['length_mm']/(marks['ends']['side'][0]-side[0])
    height = (side[1]-marks['points']['roof_peak']['side'][1])*scale
    require(abs(height-data['height_mm']) <= scale, 'Altura incompatible con el perfil')
    return inspect(root)


def commit(state, source, index, report, priority):
    dest = state/str(index)
    with tempfile.TemporaryDirectory(dir=state) as tmp:
        snap = Path(tmp)/'snapshot'
        snap.mkdir()
        for f in (*FILES, 'verification.html'):
            shutil.copyfile(source/f, snap/f)
        record = dict(hashes=digest(snap), report=report, priority=priority)
        (snap/'record.json').write_text(json.dumps(record, indent=2))
        snap.rename(dest)
    print(('Perfil', 'Pregunta a Fran qué extremo priorizar', 'Planta bloqueada',
           'Verificación visual final')[index])


def run(args):
    state = args.state
    if args.action == 'start':
        state.mkdir()
        with tempfile.TemporaryDirectory(dir=state) as tmp:
            src = Path(tmp)
            for f in FILES:
                shutil.copyfile(args.source/f, src/f)
            data, marks = load(src/'design.json'), load(src/'landmarks.json')
            report = validate(src, data, marks)
            commit(state, src, 0, report, None)
        return
    stage = next(i for i in range(4) if not (state/str(i+1)).exists())
    require(stage < 3, 'Todas las fases completadas')
    old = state/str(stage)
    rec = load(old/'record.json')
    require(digest(old) == rec['hashes'], 'Referencia alterada')
    data, marks = load(old/'design.json'), load(old/'landmarks.json')
    priority, base = rec['priority'], rec['report']
    if args.action == 'choose':
        require(stage == 1 and priority is None, 'Elige una sola vez tras aprobar el perfil')
        rec['priority'] = args.priority
        (old/'record.json').write_text(json.dumps(rec, indent=2))
        return
    rules(stage, priority)
    new = args.candidate
    if args.action == 'propose':
        new.mkdir()
        shutil.copyfile(old/'design.json', new/'design.json')
        controls = load(args.controls) if args.controls else {}
        render(pixels(old), new, data, marks, stage, priority, base, controls)
        (new/'controls.json').write_text(json.dumps(controls, indent=2))
        width, _, before = pixels(old)
        measured, uncertain = track(before, pixels(new)[2], width, marks, data['views'], stage, priority)
        (new/'landmarks.json').write_text(json.dumps(measured, indent=2))
        (new/'uncertain.json').write_text(json.dumps(uncertain, indent=2))
        print('Puntos que requieren especial atención:', len(uncertain))
        return
    require(new.resolve() != old.resolve(), 'Usa una carpeta candidata independiente')
    require(data == load(new/'design.json'), 'Dimensiones o encuadres modificados')
    latest = load(new/'landmarks.json')
    check_marks(marks, latest, stage, priority)
    check_pixels(old, new, data['views'], stage, priority)
    if stage:
        # Reject unrecorded local edits, even when their landmark residuals pass.
        with tempfile.TemporaryDirectory() as tmp:
            render(pixels(old), Path(tmp), data, marks, stage, priority, base,
                   load(new/'controls.json'))
            require(pixels(Path(tmp)) == pixels(new), 'Deformación local no autorizada')
    compare_detail(old, new, data['views'], stage, priority)
    report = validate(new, data, latest)
    if marks != latest:
        require(pixels(old)[2] != pixels(new)[2],
                'Han cambiado las cotas sin modificar la imagen. Revisa la referencia inicial.')
    gate(base, report, stage, priority)
    if args.action == 'accept':
        commit(state, new, stage+1, report, priority)
    else:
        print('Comprobaciones numéricas superadas. Revisa las imágenes antes de aceptar.')


def gate(base, report, stage, priority):
    required = {pair for i in range(stage+1) for pair in rules(i, priority)}
    blocked = []
    for key, limit in base['limits'].items():
        if abs(report['errors'][key]) <= limit+1e-8:
            continue
        if key.split()[0] in required or abs(base['errors'][key]) <= limit+1e-8:
            blocked.append(key)
    require(not blocked, 'Fase bloqueada: '+', '.join(blocked))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='action', required=True)
    choice = commands.add_parser('choose')
    choice.add_argument('state', type=Path)
    choice.add_argument('priority', choices=('front', 'rear'))
    for name in ('start', 'propose', 'check', 'accept'):
        cmd = commands.add_parser(name)
        cmd.add_argument('state', type=Path)
        cmd.add_argument('source' if name == 'start' else 'candidate', type=Path)
        if name == 'propose':
            cmd.add_argument('--controls', type=Path)
        if name == 'accept':
            cmd.add_argument('--reviewed', action='store_true', required=True)
    try:
        run(parser.parse_args())
    except (ValueError, KeyError, OSError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
