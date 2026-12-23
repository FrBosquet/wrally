"""python3 make.py <car dir> [--grey]   textures, model, checks and preview sheet"""
import json, os, shutil, struct, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
HERE = Path(__file__).resolve().parent
BLENDER = os.environ.get('BLENDER') or shutil.which('blender') or '/Applications/Blender.app/Contents/MacOS/Blender'


def blender(script, *a):
    r = subprocess.run([BLENDER, '-b', '--factory-startup', '--python-exit-code', '3', '-P', str(HERE/script), '--', *map(str, a)], capture_output=True, text=True)
    if r.returncode:
        sys.exit((r.stdout+r.stderr)[-2500:])
    return r.stdout


def main():
    root = Path(sys.argv[1]).resolve()
    if not (root/'specs/form.json').exists():
        kind = json.loads((root/'design/car.json').read_text()).get('body', 'hatch5')
        form = HERE.parent/f'assets/{kind}.json'
        if not form.exists():
            sys.exit(f'No template for body type "{kind}". Stop and follow "A new body type" in SKILL.md.')
        (root/'specs').mkdir(exist_ok=True)
        shutil.copy(form, root/'specs/form.json')
    subprocess.run([sys.executable, str(HERE/'textures.py'), str(root)], check=True)
    log = [x for x in blender('model.py', root).splitlines() if x.startswith(('TRIANGLES', 'JOIN', 'OPEN'))]
    print('\n'.join(log))
    # The check and three preview processes only read the model, so they run together.
    look = ['grey'] if '--grey' in sys.argv else []
    with ThreadPoolExecutor(4) as pool:
        jobs = [pool.submit(blender, 'check.py', root)]+[pool.submit(blender, 'preview.py', root, k, *look) for k in ('fr', 'sh', 'ntlo')]
        line = [x for x in jobs[0].result().splitlines() if x.startswith('CHECK')][0]
        [j.result() for j in jobs]
    print(line)
    ok = line.startswith('CHECK OK') and not any(x.startswith('OPEN') for x in log)
    p = [str(root/f'models/.p_{k}.png') for k in 'frshntlo']
    subprocess.run(['magick', 'montage', *p, '-tile', '2x4', '-geometry', '+4+4', str(root/'models/preview.png')], check=True)
    for q in p:
        os.remove(q)
    sys.exit(not ok)


if __name__ == '__main__':
    main()
