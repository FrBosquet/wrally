from panes import audit_panes, glass_sections
import hashlib
import json
import struct
from parts import check_parts
from guides import approved, inventory, companions
from pathlib import Path
from statistics import mean
from math import dist, isfinite
import sys

folder = Path(__file__).parent

cfg=json.loads((folder.parent/'specs'/'review.json').read_text())
design=json.loads((folder.parent/'design'/'design.json').read_text())
W,H=struct.unpack('>II',(folder.parent/'design'/'design.png').read_bytes()[16:24])
for k in ('length','width','height'):
    assert design[k+'_mm']>0
for x,y,w,h in design['views'].values():
    assert 0<=x<x+w<=W and 0<=y<y+h<=H
def project(view,x,y,z):
    a,b,p=cfg['anchors'][view]
    u,v={'side':(z,-y),'top':(z,x),'front':(-x,-y),'rear':(x,-y)}[view]
    return a+p*u,b+p*v

def inspect_model(path):
    data=path.read_bytes()
    end = 20 + int.from_bytes(data[12:16], 'little')
    doc = json.loads(data[20:end])
    def read(index):
        a=doc['accessors'][index]
        v=doc['bufferViews'][a['bufferView']]
        fmt='<'+{5121:'B',5123:'H',5125:'I',5126:'f'}[a['componentType']]*{'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']]
        start=end+8+v.get('byteOffset',0)+a.get('byteOffset',0)
        stride=v.get('byteStride',struct.calcsize(fmt))
        return [struct.unpack_from(fmt,data,start+i*stride) for i in range(a['count'])]
    
    triangles=[]
    uvs=[]
    normals=[]
    counts=[]
    for node in doc['nodes']:
        start=len(triangles)
        assert 'matrix' not in node and 'rotation' not in node and 'scale' not in node
        tx,ty,tz=node.get('translation',(0,0,0))
        for p in doc['meshes'][node['mesh']]['primitives']:
            assert p.get("mode",4)==4
            xyz=[(x+tx,y+ty,z+tz) for x,y,z in read(p['attributes']['POSITION'])]
            ns=read(p['attributes']['NORMAL']) if 'NORMAL' in p['attributes'] else []
            coords=read(p['attributes']['TEXCOORD_0']) if 'TEXCOORD_0' in p['attributes'] else []
            ids=[i for i, in read(p['indices'])]
            for i in range(0,len(ids),3):
                normals.append([ns[k] for k in ids[i:i+3]] if ns else None)
                uvs.append([coords[k] for k in ids[i:i+3]] if coords else None)
                triangles.append((node['name'],doc['materials'][p['material']]['name'],[xyz[k] for k in ids[i:i+3]]))
        counts.append((node['name'],len(triangles)-start))
    print(len(triangles),'triangles')
    if path.name=='model.glb' and path.parent==folder:
        from topology import audit, audit_joints, audit_valence, audit_flow
        report=audit(triangles,{m['name']:m for m in doc['materials']},uvs)
        report['flow']=audit_flow(triangles,cfg.get('flowRegions',[]))
        report['valence']=audit_valence(triangles,cfg.get('valenceRegions',[]))
        report['joints']=audit_joints(triangles,uvs,normals,cfg.get('joints',[]))
        mats={m['name']:m for m in doc['materials']}
        report['badMasks']=[key for key in cfg.get('cutoutMaterials',[])
                            if mats.get(key,{}).get('alphaMode')!='MASK'
                            or mats[key].get('alphaCutoff',.5)!=.5
                            or 'baseColorTexture' not in mats[key].get('pbrMetallicRoughness',{})]
        report['sha256']=hashlib.sha256(data).hexdigest()
        (folder.parent/'specs'/'topology.json').write_text(json.dumps(report,indent=2))
        print('Shell density and aspect warnings:',len(report['clusters']), 'clusters,',
              len(report['slivers']), 'thin triangles. Base color maps:',
              report['textured'], '/',len(triangles), 'Invalid UVs:',report['invalid_uv'])
        print('Shell vertices with 8+ incident edges:',len(report['valence']['warnings']))
        if report['flow']['failures']:
            raise ValueError(('Invalid shell flow', report['flow']['failures']))
        if report['valence']['failures']:
            raise ValueError(('Empty or over-limit valence regions', report['valence']['failures']))
        failures={k:r['problems'] for k,r in report['joints'].items() if r['problems']}
        assert not failures, ('Panel joint mismatch', failures)
        assert not report['badMasks'], ('Invalid wheel masks', report['badMasks'])
        check_parts(counts)
        assert doc.get('textures')
        for tex in doc['textures']:
            sampler=doc['samplers'][tex['sampler']]
            assert sampler['minFilter']==sampler['magFilter']==9728
        ranges = cfg.get('glassRanges', [])
        expected = {(n, side) for n, m, tri in triangles if m=='Glass' and n.startswith('Door')
                    for side in (-1,1) if any(side*p[0] > 0 for p in tri)}
        assert expected <= {(r[0],r[3]) for r in ranges}, 'Missing side glass ranges'
        for name,z,side,minimum in cfg['glass']:
            assert any(n==name and s==side and lo<=z<=hi for n,lo,hi,s,*_ in ranges), 'Uncovered glass station'
        audit_panes(triangles, ranges)
        for name,z,side,minimum in cfg['glass']:
            _,_,low,peak=next(glass_sections(triangles, [(name,z,side,minimum)]))
            for n,lo,hi,s,_,shape,tol in ranges:
                if n==name and s==side and lo<=z<=hi:
                    assert (low>=-tol and peak>0) if shape=='outward' else max(abs(low),abs(peak))<=tol
    return measure(triangles,uvs)

def validate_coverage():
    features={'arches','lights','intakes','side_glass','pillars','hardpoints',
              'sills','bumpers','mirrors','spoiler','screens','cabin','outline','panels'}
    digest=hashlib.sha256((folder.parent/'design'/'design.png').read_bytes()).hexdigest()
    assert cfg.get('sheetSha256')==digest, 'Sheet changed: retrace and recalibrate before updating sheetSha256'
    plan=cfg['coveragePlan']
    assert set(plan)==set(cfg['groups']), 'Each control group needs a visibility plan'
    required={}
    for label,views in plan.items():
        assert views and isinstance(views,dict)
        for view,minimum in views.items():
            assert isinstance(minimum,int) and minimum>0
            required[view,label]=set()
    skipped=cfg.get('absent',{})
    assert set(skipped)<=features and all(skipped.values())
    counts={f:set() for f in features-set(skipped)}
    by_view={k:set() for k in ('front','rear','side','top') if k in design['views']}
    for view,label,edge,samples,part,materials,*filters in cfg['traces']:
        assert view in by_view and cfg['anchors'][view][2]>0
        assert samples and edge in ('top','bottom','left','right','uv','center')
        assert len(filters)<=1
        feature=cfg['groups'][label][0]
        x,y,w,h=design['views'][view]
        for sample in samples:
            assert len(sample)==(4 if edge=='uv' else 2)
            a,b=sample[-2:]
            if edge in ('left','right'): a,b=b,a
            assert x<=a<x+w and y<=b<y+h, (view,label,a,b)
            key=(view,round(a),round(b))
            assert key not in by_view[view],(label,key,'duplicate target pixel')
            assert (view,label) in required,(label,view,'unplanned view')
            required[view,label].add(key)
            counts[feature].add(key)
            by_view[view].add(key)
    total=sum(map(len,by_view.values()))
    print('Distinct reference pixels',total,{k:len(v) for k,v in by_view.items()})
    assert total>=300, 'At least 300 distinct controls required'
    for (view,label),pixels in required.items():
        minimum=plan[label][view]
        assert len(pixels)>=minimum,(view,label,len(pixels),minimum,'insufficient feature coverage')
    for name,pixels in {**counts,**by_view}.items():
        minimum=40 if name in by_view else 6
        assert len(pixels)>=minimum,(name,len(pixels),minimum)

def texture_point(view,selected,sample,rect):
    # Invert the exported UV triangles, choosing the nearest surface when
    # the same texel has multiple instances. glTF uses top-left UV origin.
    u,v=sample[:2]
    x,y,w,h=rect
    u,v=(u-x)/w,(v-y)/h
    assert 0<=u<=1 and 0<=v<=1
    hits=[]
    for tri,uv in selected:
        (a,b),(c,d),(e,f)=uv
        det=(d-f)*(a-e)+(e-c)*(b-f)
        if abs(det)<1e-12: continue
        i=((d-f)*(u-e)+(e-c)*(v-f))/det
        j=((f-b)*(u-e)+(a-e)*(v-f))/det
        if min(i,j,1-i-j)<-1e-6: continue
        p=tuple(i*r+j*s+(1-i-j)*t for r,s,t in zip(*tri))
        depth={'side':-p[0],'top':p[1],'front':-p[2],'rear':p[2]}[view]
        hits.append((depth,project(view,*p)))
    return max(hits)[1] if hits else None

def measure(triangles,uvs):
    rows=[]
    for view,label,edge,samples,part,materials,*filters in cfg['traces']:
        selected=[]
        for (name,mat,tri),uv in zip(triangles,uvs):
            if not name.startswith(tuple(part) if isinstance(part,list) else part) or materials and mat not in materials: continue
            if filters:
                # Select patches by centroid in model space, independent of targets.
                if any(not low<=sum(axis)/3<=high for (low,high),axis in zip(filters[0],zip(*tri))):
                    continue
            selected.append((tri,uv))
        assert selected,(label,'empty patch')
        if edge=='uv':
            assert len(materials)==1
            rect=cfg['uvRects'][materials[0]]
            for sample in samples:
                result=texture_point(view,selected,sample,rect)
                assert result is not None,(label,sample,'unmapped UV')
                rows.append([view,label,edge,*sample[-2:],list(result)])
            continue
        if edge=='center':
            assert len(samples)==1 and part
            projected=[project(view,*p) for tri,uv in selected for p in tri]
            center=[(max(axis)+min(axis))/2 for axis in zip(*projected)]
            rows.append([view,label,edge,*samples[0],center])
            continue
        axis=int(edge in ('left','right'))
        matches=[[project(view,*p)[::1-2*axis] for p in tri] for tri,uv in selected]
        for q,r in samples:
            hits=[]
            for tri in matches:
                for (a,b),(c,d) in zip(tri,tri[1:]+tri[:1]):
                    if min(a,c)<=q<=max(a,c) and a!=c:
                        hits.append(b+(q-a)*(d-b)/(c-a))
            assert hits,(view,label,edge,q,'no intersection')
            hit=(min if edge in ('top','left') else max)(hits)
            rows.append([view,label,edge,q,r,hit])
    return rows

def error(row,index):
    if isinstance(row[index],list):
        dx,dy=(a-b for a,b in zip(row[3:5],row[index]))
        return (dx*dx+dy*dy)**.5
    return abs(row[4]-row[index])

def fit_limits(rows):
    errors=[error(row,6) for row in rows]
    if not errors or not all(map(isfinite,errors)):
        raise ValueError('Missing or non-finite fit errors')
    count=sum(e>2 for e in errors)
    worst=max(errors)
    return count,worst,count<=200 and worst<=10

def reconcile_points():
    # Project each observation back into millimetres on its two known axes.
    axes={'side':(('Z',1),('Y',-1)), 'top':(('Z',1),('X',1)),
          'front':(('X',-1),('Y',-1)), 'rear':(('X',1),('Y',-1))}
    conflicts=[]
    points=cfg.get('sharedPoints',{})
    if not points:
        print('No sharedPoints supplied. Reconcile the sheet manually before modeling.')
    for label,observations in points.items():
        samples={}
        assert len(observations)>=2,(label,'need two observations')
        for view,x,y in observations:
            left,top,w,h=design['views'][view]
            assert left<=x<left+w and top<=y<top+h,(label,view,x,y)
            a,b,scale=cfg['anchors'][view]
            for (axis,sign),delta in zip(axes[view],(x-a,y-b)):
                samples.setdefault(axis,[]).append((view,sign*1000*delta/scale,scale))
        for axis,values in samples.items():
            if len(values)<2:continue
            # One-dimensional lower bound. Pairwise pixel intervals must overlap.
            lower=max(abs(a-b)/(1000/u+1000/v) for _,a,u in values for _,b,v in values)
            if lower>10: conflicts.append((label,axis))
            status='CONFLICT' if lower>10 else 'Compare'
            print(status,label,axis,[(view,round(mm,2)) for view,mm,_ in values],
                  'mm, minimum worst error on this axis (px)',lower)
    return conflicts


validate_coverage()
inventory(folder)
conflicts=reconcile_points()
if sys.argv[1:]==['--reference']:
    if conflicts:
        sys.exit(f'Resolve conflicting reference coordinates before modeling: {conflicts}')
    print('Reference diagnostics only. Model and visual acceptance still pending.')
    raise SystemExit(0)
for spec in cfg.get('widthChecks',[]):
    assert len(spec['stations'])>=2 and spec['stations']==sorted(set(spec['stations']))
    for x in spec['stations']:
        edges=[edge for view,label,edge,samples,*_ in cfg['traces']
               if view=='top' and label==spec['label'] for q,*_ in samples if q==x]
        assert sorted(edges)==['bottom','top'],(spec['label'],x,'missing plan pair')
approved(folder)
current=inspect_model(folder/'model.glb')
baseline=inspect_model(folder/'previous.glb') if cfg.get('previous') else current
assert len(current)==len(baseline)
rows=[]
for before,after in zip(baseline,current):
    assert before[:5]==after[:5]
    rows.append([*before,after[-1]])
for key in dict.fromkeys((r[0],r[1]) for r in rows):
    subset=[r for r in rows if tuple(r[:2])==key]
    worst=max(subset,key=lambda r:error(r,6))
    print(*key,len(subset),'mean px',*[round(mean(error(r,i) for r in subset),2) for i in (5,6)],
          'max',round(error(worst,6),2),'at',worst[3:5])
over,worst,passed=fit_limits(rows)
(folder.parent/'specs'/'measurements.json').write_text(json.dumps(rows,ensure_ascii=False))

# Bind the report to the exact sheet, calibration and exports used by this run.
inputs=['check.py','build.py','parts.py','masks.py','topology.py','../specs/topology.json','../design/design.png','../design/design.json','../specs/review.json','../specs/measurements.json','model.glb']
inputs.extend(['../specs/character.json','../specs/curves.json','../specs/guides-approved.json'])
inputs.extend(cfg.get('generatorInputs',[]))
inputs.extend("../"+name for name in companions(folder))
if cfg.get('previous'):
    inputs.append('previous.glb')
manifest={name:hashlib.sha256((folder/name).read_bytes()).hexdigest() for name in inputs}
(folder.parent/'specs'/'measurement-sources.json').write_text(json.dumps(manifest,indent=2)+'\n')

# Preserve a fresh diagnostic report even when the candidate needs another pass.
print(f'Current model: {over}/200 controls over 2 px, maximum {worst!r}/10 px')
if not passed:
    sys.exit('Fit limits exceeded. Continue fitting before delivery.')
if conflicts:
    sys.exit(f'Fit limits met but reference conflicts remain: {conflicts}')
print('Fit limits met. Complete the physical and visual inspections before delivery.')
