"""Inspect side glass on the exported GLB triangle soup."""
import math


def audit_panes(triangles, ranges):
    # Test the exported triangles at off-grid cuts across each uninterrupted pane.
    for name, start, end, side, minimum, shape, tolerance in ranges:
        assert start < end and side in (-1, 1) and minimum >= 0
        assert shape in ('flat', 'outward') and 0 <= tolerance < float('inf')
        cuts = {start, end}
        nodes = {p[2] for n, m, tri in triangles if n == name and m == 'Glass'
                 for p in tri if p[0]*side > minimum and start < p[2] < end}
        bounds = sorted(nodes | cuts)
        for a, b in zip(bounds, bounds[1:]):
            if b-a < 1e-6:
                continue
            count = max(3, math.ceil((b-a)/.025))
            cuts.update(a+(b-a)*(i+.5)/count for i in range(count))
        for z in sorted(cuts):
            _, _, low, peak = next(glass_sections(triangles, [(name,z,side,minimum)]))
            valid = (low >= -tolerance and peak > 0) if shape == 'outward' else max(abs(low),abs(peak)) <= tolerance
            assert valid, (name,side,'pane section',z,low,peak,shape)
        print(name,side,shape,len(cuts),'glass cuts')


def glass_sections(triangles, sections):
    """Report signed outward offsets from the glass chord, in millimetres."""

    for name,z_cut,side,minimum in sections:
        section=set()
        for node,mat,tri in triangles:
            if node!=name or mat!='Glass':
                continue
            for (x,y,z),(a,b,c) in zip(tri,tri[1:]+tri[:1]):
                if min(c,z)<=z_cut<=max(c,z) and c!=z:
                    f=(z_cut-z)/(c-z)
                    r=side*(x+f*(a-x))
                    if r>minimum:
                        section.add((round(y+f*(b-y),6),round(r,6)))
        section=sorted(section)
        assert len(section)>=2, (name,side,z_cut,'missing side glass')
        y0,x0=section[0]
        y1,x1=section[-1]
        assert y1 > y0, (name,side,z_cut,"collapsed glass")
        offsets=[1000*(x-x0-(x1-x0)*(y-y0)/(y1-y0)) for y,x in section[1:-1]]
        yield name,side,min(offsets,default=0),max(offsets,default=0)
