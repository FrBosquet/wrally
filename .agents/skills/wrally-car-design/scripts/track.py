"""Estimate landmark displacements from actual candidate patches, not warp targets."""
from copy import deepcopy
from sequence import axes


def track(before, after, width, marks, views, stage, priority):
    result = deepcopy(marks)
    uncertain = []
    for name, obs in result['points'].items():
        for view, point in obs.items():
            x, y = map(round, point)
            axis = axes(stage, priority).get(view)
            if axis is None:
                continue
            stride = width*4 if axis else 4
            a, b, w, h = views[view]
            offsets = [4*(j*width+i)+c for j in range(max(b, y-3), min(b+h, y+4))
                       for i in range(max(a, x-4), min(a+w, x+5)) for c in range(3)]
            pos, span = (y-b, h) if axis else (x-a, w)
            radius = min(48, max(12, span//10))
            losses = []
            for delta in range(-radius, radius+1):
                if not min(pos, 4) <= pos+delta <= max(pos, span-5):
                    continue
                loss = sum(abs(before[k]-after[k+stride*delta]) for k in offsets)
                losses.append((loss, abs(delta), delta))
            losses.sort()
            loss, _, delta = losses[0]
            if (abs(delta) == radius or loss > 12*len(offsets)
                    or any(v <= loss+len(offsets) and abs(d-delta)>1 for v, _, d in losses[1:])):
                uncertain.append(f'{view}/{name}')
            point[axis] += delta
            if name == 'roof_peak' and view in ('front', 'rear'):
                result['ends'][view][1] = point[1]
    return result, uncertain
