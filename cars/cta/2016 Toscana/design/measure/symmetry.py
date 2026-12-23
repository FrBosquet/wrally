"""Arch of a line that crosses the centre, tied to a point seen on both sides.

Height y = a + b (x/100)^2 and plan s = c + d (x/100)^2, both through the tie point. For each centre height a the
best plan is found and the error is the distance in pixels to the traced line. Drawing units.
"""
from lift import *
def test(v,px,tie,heights):
    s0,x0,y0=tie;px=np.array(px);out=[];xs=np.linspace(-190,190,381)
    for a in heights:
        best=None
        for c0 in np.arange(1095,1150,1.):
            b,d=(y0-a)/(x0/100)**2,(s0-c0)/(x0/100)**2;u=(xs/100)**2
            q=P(v,c[v],np.c_[(c0+d*u)/K-NOSE,xs/K,(Y0-a-b*u)/K]);e=np.sqrt(np.mean([np.min(np.sum((q-p_)**2,1)) for p_ in px]))
            if best is None or e<best[1]: best=(c0,float(e))
        out.append((float(a),*best))
    return out
if __name__=='__main__':
    lip=z3([(250,600),(330,603),(440,614),(560,630),(730,658),(900,688),(1100,712)])
    for r in test('B',lip,D(X['boot']),np.arange(90,103,1.)): print('deck lip: centre height %.0f, centre s %.0f, error %.2f px'%r)
    for k in ('boot','tl_in','tl_low','tl_out','bl_bot','ex_out'): print(k,[float(z) for z in D(X[k])])
