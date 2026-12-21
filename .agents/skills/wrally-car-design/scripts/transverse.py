"""Symmetric monotone transverse registration, identical at every station."""
import math
from bisect import bisect_right


def curve(knots):
    # Interpolate source radius as a function of output radius. Harmonic
    # tangents keep adjacent bands monotone without overshooting extrema.
    if not knots or knots[0] != [0, 0] or knots[-1][0] != knots[-1][1]:
        raise ValueError('Faltan anclas fijas en el centro y el exterior')
    src, dst = zip(*knots)
    slopes = []
    for a, b, u, v in zip(src, src[1:], dst, dst[1:]):
        if not (a < b and u < v and .55 <= (b-a)/(v-u) <= 1.8):
            raise ValueError('Bandas demasiado comprimidas o cruzadas')
        slopes.append((b-a)/(v-u))
    tangents = [slopes[0]]+[2*a*b/(a+b) for a,b in zip(slopes,slopes[1:])]+[1.]
    for i, (a,b,u,v) in enumerate(zip(src,src[1:],dst,dst[1:])):
        if a == u and b == v:
            tangents[i] = tangents[i+1] = 1.

    def source(r):
        if r >= dst[-1]:
            return r
        i = bisect_right(dst,r)-1
        span = dst[i+1]-dst[i]
        t = (r-dst[i])/span
        return (src[i]+(src[i+1]-src[i])*t*t*(3-2*t)
                +span*t*(1-t)*((1-t)*tangents[i]-t*tangents[i+1]))
    return source


def transverse(raw, out, width, box, axis, center, cfg):
    if set(cfg) != {'bands'}:
        raise ValueError('Define bands para la anchura completa, sin controles locales')
    x, y, w, h = box
    lo, size, stride = (y,h,width*4) if axis else (x,w,4)
    source = curve(cfg['bands'])
    if cfg['bands'][-1][0] > min(center-lo,lo+size-1-center):
        raise ValueError('Bandas fuera del recorte')
    previous = lo-1
    for pos in range(lo,lo+size):
        old = center+math.copysign(source(abs(pos-center)),pos-center)
        if not .45 <= old-previous <= 2:
            raise ValueError('Exceso de distorsión transversal')
        previous = old
        if abs(old-pos) < 1e-8:
            continue
        j = math.floor(old)
        t = old-j
        indices = (range(4*(pos*width+x),4*(pos*width+x+w),4) if axis else
                   range(4*(y*width+pos),4*((y+h)*width+pos),4*width))
        for k in indices:
            a = k+(j-pos)*stride
            for c in range(4):
                out[k+c] = round(raw[a+c]*(1-t)+raw[a+stride+c]*t)
