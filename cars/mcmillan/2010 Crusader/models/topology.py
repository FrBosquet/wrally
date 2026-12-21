"""Measure density and aspect of exported shell triangles in glTF metres."""
from collections import Counter
from math import dist, sqrt, floor

def audit(triangles, materials, uvs, cell=.15, aspect_limit=10, density_limit=12):
    bins=Counter()
    issues=[]
    mapped=0
    invalid=Counter()
    shell=0
    for i,(name,key,tri) in enumerate(triangles):
        mapped+=int('baseColorTexture' in materials[key].get('pbrMetallicRoughness',{}))
        uv=uvs[i]
        if not uv or abs((uv[1][0]-uv[0][0])*(uv[2][1]-uv[0][1])-(uv[1][1]-uv[0][1])*(uv[2][0]-uv[0][0]))<1e-10:
            invalid[name+'/'+key]+=1
        if name not in {'Body','Bumper_R','Bumper_F','Tailgate','Hood','Door_F','Door_R'}:
            continue
        shell+=1
        center=tuple(sum(v)/3 for v in zip(*tri))
        bins[tuple(floor(c/cell) for c in center)]+=1
        a,b,c=sorted(dist(tri[j-1],tri[j]) for j in range(3))
        p=(a+b+c)/2
        area=sqrt(max(0,p*(p-a)*(p-b)*(p-c)))
        ratio=c*c/max(2*area,1e-12)
        if ratio>aspect_limit or area<1e-10:
            issues.append(dict(index=i,node=name,material=key,center=center,aspect=round(ratio,2)))
    return dict(triangles=len(triangles),textured=mapped,invalid_uv=dict(invalid),shell=shell,cell_m=cell,
                peak=max(bins.values(),default=0),density_limit=density_limit,
                clusters=[(cell_id,n) for cell_id,n in bins.most_common() if n>density_limit],
                aspect_limit=aspect_limit,slivers=issues)


def audit_joints(triangles, uvs, normals, rules):
    """Compare corresponding exported edge endpoints across named patches."""
    from collections import defaultdict
    from math import acos, degrees, hypot, isfinite

    edges = defaultdict(list)
    for (node, material, tri), uv, ns in zip(triangles, uvs, normals):
        for i in range(3):
            a, b = sorted((i-1, i), key=lambda k: tri[k])
            key = tuple(tuple(round(v, 5) for v in tri[k]) for k in (a, b))
            if key[0] == key[1]:
                continue
            edges[key].append(((node, material), uv and (uv[a], uv[b]),
                               ns and (ns[a], ns[b])))

    results = {}
    for rule in rules:
        name = rule['id']
        a, b = tuple(rule['a']), tuple(rule['b'])
        assert name not in results and a != b and rule['edges'] > 0
        count = 0
        problems = []
        angles, offsets = [], []
        for edge, faces in edges.items():
            patches = [f[0] for f in faces]
            if a not in patches or b not in patches:
                continue
            count += 1
            if len(faces) != 2:
                problems.append(['nonmanifold', edge])
                continue
            (_, u, n), (_, v, m) = faces
            if 'uvTolerance' in rule:
                if not u or not v:
                    problems.append(['missing UV', edge])
                else:
                    delta = max(dist(x, y) for x, y in zip(u, v))
                    offsets.append(delta)
                    if not isfinite(delta) or delta > rule['uvTolerance']:
                        problems.append(['UV', edge])
            if 'maxDegrees' in rule:
                if not n or not m:
                    problems.append(['missing normal', edge])
                    continue
                for x, y in zip(n, m):
                    length = hypot(*x)*hypot(*y)
                    if not isfinite(length) or length < 1e-10:
                        problems.append(['invalid normal', edge])
                        continue
                    cosine = sum(i*j for i, j in zip(x, y))/length
                    if rule.get('twoSided', False):
                        cosine = abs(cosine)
                    angle = degrees(acos(max(-1, min(1, cosine))))
                    angles.append(angle)
                    if angle > rule['maxDegrees']:
                        problems.append(['normal', edge])
        if count != rule['edges']:
            problems.append(['expected edges', rule['edges'], 'found', count])
        results[name] = dict(edges=count, maxDegrees=max(angles, default=None),
                             maxUV=max(offsets, default=None), problems=problems)
    return results


def audit_valence(triangles, regions=()):
    """Count distinct shell edges across UV splits, materials and adjoining parts."""
    shell = {'Body', 'Bumper_R', 'Bumper_F', 'Tailgate', 'Hood', 'Door_F',
             'Door_R', 'Glass', 'Roof', 'Fender_F', 'Fender_R', 'Headlight', 'Taillight'}
    neighbors, owners = {}, {}
    for part, material, tri in triangles:
        if part not in shell:
            continue
        points = {tuple(round(v, 5) for v in p) for p in tri}
        if len(points) != 3:
            continue
        for p in points:
            neighbors.setdefault(p, set()).update(points - {p})
            owners.setdefault(p, set()).add(part + '/' + material)
    counts = {p: len(edges) for p, edges in neighbors.items()}
    warnings = [dict(position=p, edges=n, surfaces=sorted(owners[p]))
                for p, n in sorted(counts.items()) if n >= 8]
    results, failures = {}, []
    for region in regions:
        key, lo, hi = region['id'], region['min'], region['max']
        limit = region.get('limit', 7)
        if key in results or not key or len(lo) != 3 or len(hi) != 3 or not 1 <= limit <= 7:
            raise ValueError(f'Invalid valence region {key}')
        values = {p:n for p,n in counts.items() if all(a <= v <= b for a,v,b in zip(lo,p,hi))}
        peak = max(values.values(), default=0)
        results[key] = dict(vertices=len(values), peak=peak, limit=limit,
                            violations=[p for p,n in values.items() if n > limit])
        if not values or peak > limit:
            failures.append(key)
    return dict(histogram=dict(Counter(counts.values())), warnings=warnings,
                regions=results, failures=failures)


def audit_flow(triangles, rules):
    """Sample the outside of convex horizontal shell sections in glTF metres."""
    from math import atan2, degrees
    reports, failures = {}, []
    for rule in rules:
        key, side = rule['id'], rule['side']
        start, stop = rule['span']
        n = rule['intervals']
        heights, materials = rule['heights'], set(rule['materials'])
        if (not key or key in reports or side not in (-1, 1) or start >= stop
                or n < 3 or not heights or not materials):
            raise ValueError(f'Invalid flow region {key}')
        step = (stop-start)/n
        shell = [tri for _,m,tri in triangles if m in materials
                 and any(side*p[0] > 0 for p in tri)]
        rows = []
        for y in heights:
            widths = [None]*(n+1)
            for tri in shell:
                hits = []
                for a,b in zip(tri,tri[1:]+tri[:1]):
                    if min(a[1],b[1]) <= y < max(a[1],b[1]):
                        t = (y-a[1])/(b[1]-a[1])
                        hits.append(tuple(a[j]+t*(b[j]-a[j]) for j in (2,0)))
                if len(hits) != 2:
                    continue
                (z0,x0),(z1,x1) = sorted(hits)
                if z1-z0 < 1e-9 or z0 > stop or z1 < start:
                    continue
                for i,w in enumerate(widths):
                    z = start+i*step
                    if z0-1e-7 <= z <= z1+1e-7:
                        x = side*(x0+(x1-x0)*(z-z0)/(z1-z0))
                        if x > 0 and (w is None or x > w):
                            widths[i] = x
            row = dict(height=y, widths=widths)
            rows.append(row)
            if None in widths:
                row['problems'] = ['missing section']
                continue
            # Maximum inward deviation from the least concave majorant.
            hull = []
            for i,w in enumerate(widths):
                while len(hull) >= 2:
                    a,b = hull[-2:]
                    if (widths[b]-widths[a])*(i-b) > (w-widths[b])*(b-a):
                        break
                    hull.pop()
                hull.append(i)
            depth,index = max((widths[a]+(widths[b]-widths[a])*(i-a)/(b-a)-widths[i],i)
                              for a,b in zip(hull,hull[1:]) for i in range(a,b+1))
            angles = [degrees(atan2(b-a,step)) for a,b in zip(widths,widths[1:])]
            turns = [b-a for a,b in zip(angles,angles[1:])]
            row.update(dentMM=depth*1000, worstZ=start+index*step,
                       turnDeg=max(map(abs,turns)),
                       turnChangeDeg=max(abs(b-a) for a,b in zip(turns,turns[1:])))
            row['problems'] = [k for k in ('dentMM','turnDeg','turnChangeDeg')
                               if row[k] > rule['limits'][k]]
        reports[key] = rows
        if any(row['problems'] for row in rows):
            failures.append(key)
    return dict(sections=reports, failures=failures)
