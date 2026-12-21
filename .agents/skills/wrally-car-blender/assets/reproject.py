"""Numerical preflight for 3D master curves, independent of surface mesh fitting."""
import math


def sample(line, step=1):
    for a,b in zip(line,line[1:]):
        n=max(1,math.ceil(math.dist(a,b)/step))
        for i in range(n):
            yield tuple(u+(v-u)*i/n for u,v in zip(a,b))
    yield line[-1]


def errors(a,b):
    # Point to segment, including endpoints. Parameter speeds need not match.
    segments=[(x,y,u-x,v-y,(u-x)**2+(v-y)**2) for (x,y),(u,v) in zip(b,b[1:])]
    for x,y in sample(a):
        best=float('inf')
        for u,v,dx,dy,n in segments:
            t=max(0,min(1,((x-u)*dx+(y-v)*dy)/n)) if n else 0
            d=(x-u-t*dx)**2+(y-v-t*dy)**2
            if d<best:best=d
        yield math.sqrt(best)


def audit(curves,targets,anchors,project):
    if set(curves)!=set(targets['lines']):
        raise ValueError('Each guide needs its own visibility record')
    result={}
    for name,line in curves.items():
        row=targets['lines'][name]
        refs=row['references']
        if set(refs) | set(row['missing']) != set(anchors) or set(refs)&set(row['missing']):
            raise ValueError(f'{name}: incomplete visibility map')
        if not all(row['missing'].values()) or len(refs)<2 and not row.get('estimate'):
            raise ValueError(f'{name}: explain unobserved coordinates')
        metrics={}
        for view,ref in refs.items():
            raw=ref['points']
            if not ref['source'] or len(raw)<2 or not all(len(p)==2 and all(map(math.isfinite,p)) for p in raw):
                raise ValueError(f'{name}: invalid reference')
            pts=[project(view,p,anchors[view]) for p in line]
            if 'visibleFrom' in ref:
                start=round(ref['visibleFrom']*(len(pts)-1))
                if not 0 <= start < len(pts)-1:
                    raise ValueError(f'{name}: invalid visibility range')
                pts=pts[start:]
            values=list(errors(pts,raw))
            if ref['extent']=='full':
                values.extend(errors(raw,pts))
                values.extend([math.dist(pts[0],raw[0]),math.dist(pts[-1],raw[-1])])
            elif ref['extent']!='subset':
                raise ValueError('Unknown comparison extent')
            metrics[view]=max(values)
        result[name]=metrics
    for test in targets.get('envelopes',[]):
        view=test['view']
        edge=test['positive']
        center=anchors[view][1]
        for name in test['lines']:
            maximum=0
            for x,y in sample([project(view,p,anchors[view]) for p in curves[name]],.75):
                from bisect import bisect_right
                i=max(0,min(len(edge)-2,bisect_right(edge,[x,float("inf")])-1))
                u,r=edge[i]
                v,s=edge[i+1]
                width=r+(s-r)*(x-u)/(v-u) if v!=u else max(r,s)
                if x<edge[0][0] or x>edge[-1][0] or abs(y-center)>width:
                    maximum=max(maximum,next(errors([(x,abs(y-center))],edge)))
            result[name]['envelope']=maximum
    return result


def failures(result):
    return {k:v for k,v in result.items() if any(e>(1 if view=='envelope' else 2) for view,e in v.items())}


def direction(a, b):
    return [v-u for u, v in zip(a, b)]


def angle(a, b):
    norm = math.hypot(*a) * math.hypot(*b)
    if norm < 1e-12:
        raise ValueError("Degenerate direction")
    return math.degrees(math.acos(max(-1, min(1, sum(u*v for u,v in zip(a,b))/norm))))


def point_distance(p, line):
    def distance(a, b):
        d = direction(a, b)
        t = sum(u*v for u,v in zip(direction(a,p),d)) / sum(u*u for u in d)
        return math.dist(p, [x+max(0,min(1,t))*v for x,v in zip(a,d)])
    return min(distance(a,b) for a,b in zip(line,line[1:]))


def inspect_sections(curves, targets, anchors, project):
    sections = targets.get("sections", [])
    if {"side","top"} <= set(anchors) and {s["axis"] for s in sections} != {0,1}:
        raise ValueError("Both longitudinal and transverse sections are required")
    failed = set()
    orientation = {}
    for key, line in curves.items():
        orientation[key] = {}
        for view, ref in targets["lines"][key]["references"].items():
            if ref["extent"] != "full" or "visibleFrom" in ref:
                continue
            raw = ref["points"]
            points = [project(view,p,anchors[view]) for p in line]
            def tangents(seq):
                for part in (seq,seq[::-1]):
                    end = next((p for p in part if math.dist(part[0],p)>=4), None)
                    if end is not None:
                        yield direction(part[0],end)
            a,b = list(tangents(points)),list(tangents(raw))
            if a and b:
                error = max(angle(u,v) for u,v in zip(a,b))
                orientation[key][view] = error
                if error > 15:
                    failed.add(key)
            elif b:
                failed.add(key)
    for s in sections:
        ids = s["lines"]
        paths = [curves[k] for k in ids]
        axis = s["axis"]
        if axis not in (0,1) or len(paths)<2 or not s.get("source"):
            raise ValueError("Invalid section")
        plane = max(abs(p[axis]-s["station"]) for path in paths for p in path)*1000
        gap = turn = 0
        for i,(a,b) in enumerate(zip(paths,paths[1:])):
            gap = max(gap,1000*math.dist(a[-1],b[0]))
            if i not in s.get("creases",[]):
                turn = max(turn,angle(direction(a[-2],a[-1]),direction(b[0],b[1])))
        for i,edge in s["crossings"]:
            gap = max(gap,1000*point_distance(paths[i][0],curves[edge]))
        m = s["metrics"] = dict(gap=gap, turn=turn, plane=plane)
        if gap>1 or turn>8 or plane>.1:
            failed.update(ids)
        if "span" in s:
            path = paths[s["span"]]
            delta = direction(path[0],path[-1])
            m["angle"] = math.degrees(math.atan2(delta[1-axis],-delta[2]))
            if not s["range"][0] <= m["angle"] <= s["range"][1]:
                failed.update(ids)
    return sections,orientation,failed
