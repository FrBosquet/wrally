"""Measure the exported Impero against fixed traces in design.png (rows 540–809)."""
import json
import struct
import sys
from pathlib import Path
from statistics import mean

folder = Path(__file__).parent
data = (Path(sys.argv[1]) if len(sys.argv)>1 else folder/'impero.glb').read_bytes()
end = 20 + int.from_bytes(data[12:16], 'little')
doc = json.loads(data[20:end])
def read(index):
    a=doc['accessors'][index]
    v=doc['bufferViews'][a['bufferView']]
    fmt='<'+{5123:'H',5125:'I',5126:'fff'}[a['componentType']]
    start=end+8+v.get('byteOffset',0)+a.get('byteOffset',0)
    stride=v.get('byteStride',struct.calcsize(fmt))
    return [struct.unpack_from(fmt,data,start+i*stride) for i in range(a['count'])]

triangles=[]
for node in doc['nodes']:
    assert 'matrix' not in node and 'rotation' not in node and 'scale' not in node
    tx,ty,tz=node.get('translation',(0,0,0))
    for p in doc['meshes'][node['mesh']]['primitives']:
        xyz=[(x+tx,y+ty,z+tz) for x,y,z in read(p['attributes']['POSITION'])]
        ids=[i for i, in read(p['indices'])]
        for i in range(0,len(ids),3):
            triangles.append((node['name'],doc['materials'][p['material']]['name'],[xyz[k] for k in ids[i:i+3]]))
assert len(triangles)<=5000
print(len(triangles),'triangles')
def project(view,x,y,z):
    if view=='side': return 1397+z*696/4.3,249-y*696/4.3
    if view=='front': return 809-x*220/1.33,249-y*220/1.33
    return 311+z*522/4.3,141+x*522/4.3

# Each trace samples a boundary along vertical or horizontal scanlines.
def lateral(tri):
    a,b,c=tri
    x,y,z=[i-j for i,j in zip(b,a)]
    u,v,w=[i-j for i,j in zip(c,a)]
    return abs(y*w-z*v)>abs(x*v-y*u)
groups=[]
def trace(view,label,edge,samples,part='',material=''):
    axis=int(edge in ('left','right'))
    matches=[list(tuple(project(view,*p)[::1-2*axis]) for p in tri)
             for name,mat,tri in triangles if (label!='quarter glass' or lateral(tri)) and name.startswith(part) and (not material or material==mat or (material=='A4927E' and mat=='101014'))]
    points=[]
    for q,r in samples:
        hits=[]
        for tri in matches:
            for (a,b),(c,d) in zip(tri,tri[1:]+tri[:1]):
                if min(a,c)<=q<=max(a,c) and a!=c:
                    hits.append(b+(q-a)*(d-b)/(c-a))
        if hits:
            hit=(min if edge in ('top','left') else max)(hits)
            points.append((q,r,round(hit,2)))
        else:
            points.append((q,r,None))
    groups.append((view,label,edge,points))

trace('side','upper','top',[(1066,133),(1080,125),(1100,120),(1130,114),(1170,108),(1210,104),(1250,101),(1285,88),(1310,71),(1330,57),(1350,44),(1370,38),(1410,35),(1450,34),(1500,36),(1535,40),(1560,46),(1580,57),(1600,67),(1630,83),(1660,98),(1680,101),(1700,97),(1720,93)])
trace('side','lower','bottom',[(1068,217),(1095,218),(1177,249),(1260,223),(1290,223),(1400,223),(1500,223),(1595,249),(1670,209),(1710,204),(1730,197)])
trace('side','door front','left',[(126,1272),(140,1270),(165,1271),(183,1273),(200,1276)],'Door_L','393432')
trace('side','door rear','right',[(126,1472),(140,1473),(165,1472),(183,1470),(200,1468)],'Door_L','393432')
trace('side','door window','top',[(1320,89),(1340,74),(1360,59),(1380,54),(1410,52),(1450,52)],'Door_L','Glass')
trace('side','quarter glass','right',[(56,1532),(67,1552),(81,1575),(96,1594)],'Body','Glass')
for key,x in [('F',1177),('R',1595)]:
    trace('side','arch '+key,'top',[(x+dx,r) for dx,r in [(-65,148),(-55,137),(-40,131),(-20,128),(0,127),(20,128),(40,131),(55,138),(65,153)]],'Kit_Arch_'+key+'L')
    trace('side','opening '+key,'top',[(x+dx,r) for dx,r in [(-50,170),(-40,155),(-25,150),(0,148),(25,150),(40,156),(50,170)]],'Kit_Arch_'+key+'L','A4927E')
trace('front','upper','top',[(655,88),(670,87),(690,91),(700,71),(710,53),(725,35),(750,31),(780,29),(809,28),(840,29),(870,31),(893,35),(909,54),(920,74),(943,87),(960,88)])
trace('front','edge','left',[(42,717),(60,705),(76,697),(94,654),(110,675),(122,669),(136,651),(151,652),(175,651),(201,649),(233,649)])
trace('front','bumper','left',[(179,658),(188,659),],'Kit_Bumper_Front')
trace('front','grille','left',[(137,679),(150,678),(162,679)],'Body','Grille')
trace('front','intake','top',[(739,195),(780,195),(809,195),(850,195),(878,195)],'Splitter','Intake')
trace('plan','outer','top',[(62,64),(70,45),(86,38),(110,33),(130,23),(155,21),(185,21),(202,23),(225,31),(255,20),(300,31),(365,31),(397,31),(425,23),(450,21),(480,21),(500,26),(526,33),(552,36),(565,53)])
trace('plan','nose','left',[(55,63),(75,57),(106,52),(141,50),(178,52),(208,57),(227,63)])
trace('plan','tail','right',[(55,566),(81,570),(118,572),(141,572),(175,572),(205,570),(227,566)])
trace('plan','windscreen','left',[(66,226),(88,218),(115,216),(142,215),(174,216),(199,219),(217,225)],'Body','Glass')
trace('plan','rear screen','right',[(77,516),(105,519),(141,520),(177,519),(202,516)],'Body','Glass')
scores=[]
for view,label,edge,points in groups:
    errors=[round(v-r,1) if v is not None else 25 for q,r,v in points]
    scores.extend(abs(e) for e in errors)
    print(f'{view:6} {label:15} {mean(map(abs,errors)):5.2f}',errors)
print(len(scores),'samples, mean absolute error',round(mean(scores),3),'px')

# Compare with a frozen projection so future edits use identical targets.
if len(sys.argv)==1:
    baseline=json.loads((folder/'v4.json').read_text())
    rows=[]
    for view in ('side','front','plan'):
        grouped=[g for g in groups if g[0]==view]
        for _,label,edge,points in grouped:
            previous=baseline[view+'/'+label]
            assert [(q,r) for q,r,_ in previous]==[(q,r) for q,r,_ in points]
            for (q,r,v),(_,_,old) in zip(points,previous):
                assert v is not None and old is not None
                rows.append([view,label,edge,q,r,old,v])
        subset=[r for r in rows if r[0]==view]
        print(view,*(round(mean(abs(r[i]-r[4]) for r in subset),2) for i in [5,6]))
    (folder/'measurements.json').write_text(json.dumps(rows,ensure_ascii=False))
