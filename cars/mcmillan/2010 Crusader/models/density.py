from pathlib import Path
from topology import audit
exec(Path('check.py').read_text().split('\nvalidate_coverage()')[0])
def measure(triangles,uvs):
 data=path.read_bytes()
 doc=json.loads(data[20:20+int.from_bytes(data[12:16],'little')])
 mats={m['name']:m for m in doc['materials']}
 def rear(t):
  x,y,z=[sum(v)/3 for v in zip(*t[2])]
  return abs(x)>.65 and z>1.63 and t[0] in ('Body','Bumper_R','Tailgate')
 def waist(t):
  x,y,z=[sum(v)/3 for v in zip(*t[2])]
  return abs(x)>.65 and .69<z<1.285 and .31<y<.98 and t[1]=='Flank'
 for k,accept in [('shell',lambda t:True),('rear',rear),('waist',waist)]:
  ts=[t for t in triangles if accept(t)]
  r=audit(ts,mats,[u for t,u in zip(triangles,uvs) if accept(t)])
  print(r['invalid_uv'])
  print(k,r['triangles'],r['textured'],r['peak'],len(r['slivers']),max((s['aspect'] for s in r['slivers']),default='<=10'))
  results[k]=r
path=folder/'model.glb'
results={}
inspect_model(path)
Path('../specs/topology.json').write_text(json.dumps(results,indent=2))
