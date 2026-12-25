"""Measured curves with the agreed changes (shorter car, straight window base), in metres."""
import sys, runpy, json, io, contextlib
sys.path.insert(0, 'cand/predator/design/measure')
import os; os.environ.pop('SHORT', None)
src = open('cand/predator/design/measure/gen_car.py').read().replace("(ROOT/'car.json').write_text", "(lambda *_: None)")
g = {'__file__': os.path.abspath('cand/predator/design/measure/gen_car.py'), '__name__': 'gen'}
with contextlib.redirect_stdout(io.StringIO()):
    exec(compile(src, 'gen', 'exec'), g)
C, fit = g['C'], g['fit']
R = {k: [[round(fit(float(s), float(z))/1000, 4), round(float(x)/1000, 4), round(float(z)/1000, 4)] for s, x, z in v] for k, v in C.items()}
json.dump(R, open('m3/curves.json', 'w'))
for k, v in R.items(): print(k, ' '.join(f'({a:.3f},{b:.3f},{c:.3f})' for a, b, c in v))
