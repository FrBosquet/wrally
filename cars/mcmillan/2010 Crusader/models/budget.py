from pathlib import Path
import json
from parts import check_parts
def counts(path):
 data=path.read_bytes()
 doc=json.loads(data[20:20+int.from_bytes(data[12:16],'little')])
 counts={node['name']:sum(doc['accessors'][p['indices']]['count']//3 for p in doc['meshes'][node['mesh']]['primitives']) for node in doc['nodes']}
 print(path,check_parts(counts.items()))
 return counts
Path('../specs/budget.json').write_text(json.dumps(counts(Path('model.glb')),indent=2))
