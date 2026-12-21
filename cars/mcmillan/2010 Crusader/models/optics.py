"""Develop a light strip along the mean length of its two 3D rims."""
from math import dist, isfinite


def lamp_strip(top, bottom):
    if len(top) != len(bottom) or len(top) < 2:
        raise ValueError("Provide paired lamp rails")
    u = [0.0]
    for i, (a, b) in enumerate(zip(top, bottom)):
        if len(a) != 3 or len(b) != 3 or not all(map(isfinite, (*a, *b))) or dist(a, b) == 0:
            raise ValueError("Invalid lamp section")
        if i:
            left, right = dist(top[i-1], a), dist(bottom[i-1], b)
            if min(left, right) == 0:
                raise ValueError("Duplicate rail sample")
            u.append(u[-1] + (left + right) / 2)
    u = [v / u[-1] for v in u]
    return [[(a, 1), (b, 1), (b, 0), (a, 0)] for a, b in zip(u, u[1:])]


def lamp_atlas(top, bottom, patches, sample, width, height):
    """Sample a strip from per-span source quads in full-sheet pixels.

    Each span accepts one quadrilateral or two registered quads to crossfade
    between the end and side crops. Corners follow TL, TR, BR, BL.
    """
    import numpy as np
    uv = lamp_strip(top, bottom)
    if len(uv) != len(patches) or min(width, height) <= 0 or width % 2 or height % 2:
        raise ValueError("Provide one patch per span and even source dimensions")
    v, u = np.mgrid[0:height, 0:width]
    u, v = (u + .5) / width, (v + .5) / height
    rgb = np.empty((height, width, 3), dtype=float)
    for quad, sources in zip(uv, patches):
        lo, hi = quad[0][0], quad[1][0]
        mask = (u >= lo) & (u < hi)
        if not mask.any() or len(sources) not in (1, 2):
            raise ValueError("Unresolved span or missing lamp crop")
        t = ((u[mask] - lo) / (hi - lo))[:, None]
        r = v[mask, None]
        images = []
        for source in sources:
            a, b, c, d = np.asarray(source, dtype=float)
            xy = ((1-t)*a + t*b)*(1-r) + ((1-t)*d + t*c)*r
            images.append(sample(xy[:, 0], xy[:, 1]))
        rgb[mask] = (1-t)*images[0] + t*images[-1]
    return uv, rgb
