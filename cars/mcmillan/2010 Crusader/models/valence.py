from pathlib import Path
from topology import audit_valence
exec(Path('check.py').read_text().split('\nvalidate_coverage()')[0])
regions=[dict(id='pillar-'+side,min=[a,.55,1.46],max=[b,1.20,1.90])
         for side,a,b in [('left',-.95,-.50),('right',.50,.95)]]
def measure(ts,uv):
 return audit_valence(ts,regions)
result={'boxes':regions}
result.update(inspect_model(folder/'model.glb'))
Path('../specs/valence.json').write_text(json.dumps(result,indent=2))
assert not result['failures'], result['failures']
