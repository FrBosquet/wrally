from pathlib import Path
from topology import audit_flow
exec(Path('check.py').read_text().split('\nvalidate_coverage()')[0])
scale=583/4.5
rules=[dict(id='quarter-'+str(side),side=side,materials=['Flank','deck','pillar_C'],
            span=[(x-303.5)/scale for x in (483,555)],intervals=24,
            heights=[(218-h)/scale for h in (93,96,99,104,111)],
            limits=dict(dentMM=6,turnDeg=18,turnChangeDeg=20)) for side in (-1,1)]
def measure(ts,uv):
 return audit_flow(ts,rules)
result={'rules':rules}
result.update(inspect_model(folder/'model.glb'))
Path('../specs/flow.json').write_text(json.dumps(result,indent=2))
assert not result['failures'], result['failures']
