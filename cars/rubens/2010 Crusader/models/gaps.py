"""python3 gaps.py   mark the open joints of the finished textures, so the game takes the shine out of them

Writes `<material>_gap.png` beside the textures, white where a panel ends. scripts/car_paint.py puts them in the
model. Run it after the textures are drawn and before the model is marked. The joints are the dark lines of livery.py
and trim.py. Folds, handles and the grilles keep their shine or have none to lose.
"""
import subprocess
from pathlib import Path
import numpy as np
root = Path(__file__).resolve().parent
PAINT = 146         # blue of plain paint


def field(name):
    path = root/'textures'/f'{name}.png'
    w, h = map(int, subprocess.run(['magick', 'identify', '-format', '%w %h', path], capture_output=True, text=True, check=True).stdout.split())
    raw = subprocess.run(['magick', path, '-alpha', 'off', '-depth', '8', 'rgb:-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(h, w, 3)[..., 2]/PAINT


def dark(f, light=.8, black=.45):
    return np.clip((light-f)/(light-black), 0, 1)


def near(shape, *paths, reach=2.2):
    """True within reach texels of the given lines, as x, y points in units of the texture."""
    h, w = shape
    y, x = np.mgrid[:h, :w]+.5
    best = np.full(shape, 1e9)
    for path in paths:
        P = np.array(path, float)*(w, h)
        for a, b in zip(P, P[1:]):
            t = np.clip(((x-a[0])*(b-a)[0]+(y-a[1])*(b-a)[1])/((b-a) @ (b-a)), 0, 1)
            best = np.minimum(best, np.hypot(x-a[0]-t*(b-a)[0], y-a[1]-t*(b-a)[1]))
    return best < reach


def save(gap, *names):
    h, w = gap.shape
    for name in names:
        subprocess.run(['magick', '-size', f'{w}x{h}', '-depth', '8', 'gray:-', '-strip', root/'textures'/f'{name}_gap.png'],
                       input=np.round(255*gap).astype(np.uint8).tobytes(), check=True)


# Door joints and the fuel cap, in texels of one band. The atlas holds the profile twice, one band under the other
doors = [[(73, 11), (71, 16), (70.5, 35), (74, 55), (181, 53.5), (186, 45)], [(143, 10), (141, 19), (140.5, 40), (141.5, 55)], [(208, 9), (203.5, 23)]]
cap = [[(239.5+5.3*np.cos(a), 19.5+5.3*np.sin(a)) for a in np.linspace(0, 2*np.pi, 25)]]
lines = [[(x/256, (y+k)/128) for x, y in p] for k in (0, 64) for p in doors+(cap if not k else [])]
for name, names in (('Cutout', ['Flank']), ('Flank', ['frontflare', 'rearflare'])):
    f = field(name)
    save(dark(f, .86, .6)*near(f.shape, *lines, reach=1.6), *names)          # these lines are thinner than a texel
for name, size, paths, names in (
        ('deck', (192, 192), [[(139.4, 0), (138.8, 51.7), (133.5, 118), (131.4, 192)]], ['deck']),                       # side of the boot lid
        ('FrontPaint', (160, 128), [[(0, 49), (55.5, 49)], [(0, 64.8), (60, 64), (100, 62.5), (125, 60.7)], [(72, 0), (62, 109)]], ['FrontPaint', 'paint']),      # hood and wing
        ('RearPaint', (192, 192), [[(0, 68.6), (106, 68.6), (113, 65), (117, 56)]], ['RearPaint'])):                    # foot of the boot lid
    f = field(name)
    save(dark(f)*near(f.shape, *([(x/size[0], y/size[1]) for x, y in p] for p in paths)), *names)
