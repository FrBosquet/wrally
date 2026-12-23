"""Package the current model and its measured reference points for local viewing."""
import base64
import hashlib
import json
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

root = Path(__file__).resolve().parent
repo = Path(os.environ.get('WRALLY_ROOT', root.parents[3]))
spec = Path('../specs')


def data(path, mime='application/octet-stream'):
    return 'data:' + mime + ';base64,' + base64.b64encode(Path(path).read_bytes()).decode()


src = Path('viewer.js').read_text()
for path in ('../design/design.json', '../specs/review.json'):
    src = src.replace(f"await (await fetch('{path}')).json()", Path(path).read_text())
src = src.replace("'./textures/studio.hdr'", repr(data('textures/studio.hdr')))
src = src.replace('new GLTFLoader().loadAsync(url)',
                  'new GLTFLoader().loadAsync(' + repr(data('model.glb','model/gltf-binary')) + ')')
three = (repo/'node_modules/three').as_posix()
src = src.replace("'../../../../src/paint.ts'", repr((repo/'src/paint.ts').as_posix()))
src = src.replace("from 'three'", f"from '{three}/build/three.module.js'")
src = src.replace("from 'three/addons/", f"from '{three}/examples/jsm/")
with TemporaryDirectory() as tmp:
    entry, output = Path(tmp)/'viewer.js', Path(tmp)/'packed.js'
    entry.write_text(src)
    subprocess.run([repo/'node_modules/.bin/rolldown',entry,'--file',output,
                    '--format','esm','--minify'], check=True)
    js = output.read_text().replace('</script', r'<\/script')
    html = Path('viewer-template.html').read_text()
    Path('index.html').write_text(html.replace('<script type="module" src="./viewer.js"></script>',
                                               '<script type="module">'+js+'</script>'))

report = json.loads((spec/'prototype-report.json').read_text())
assert not report['missing'] and len(report['rows']) == 911
# The viewer uses two slots even for a single model. No previous export is loaded.
(spec/'measurements.json').write_text(json.dumps([r+[r[-1]] for r in report['rows']]))
inputs = [spec/(name+'.json') for name in ('measurements','review','curves','character',
          'guide-targets','section-errors','prototype-inputs','flow','valence','topology')]
inputs += [Path('../design/design.json'),Path('../design/design.png'),Path('model.glb')]
inputs += sorted(Path('.').glob('*.py')) + sorted(Path('textures').glob('*.png'))
manifest = {str(k):hashlib.sha256(k.read_bytes()).hexdigest() for k in inputs}
(spec/'measurement-sources.json').write_text(json.dumps(manifest,indent=2))
html = Path('fit-template.html').read_text()
html = html.replace("await (await fetch('../specs/measurement-sources.json',{cache:'no-store'})).json()",json.dumps(manifest))
html = html.replace('const files={}','const files={}, embedded='+json.dumps({k:data(k) for k in manifest}))
Path('fit.html').write_text(html.replace("fetch(path,{cache:'no-store'})","fetch(embedded[path])"))
