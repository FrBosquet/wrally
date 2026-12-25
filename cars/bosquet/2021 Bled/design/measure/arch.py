"""Upper arch of the side window: one continuous curve in space, fitted to its chrome strip in both renders."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from lib import *
from math import comb
from scipy.optimize import least_squares
RP = np.array([(951, 329.5), (940, 320), (920, 303), (900, 282.5), (880, 267), (860, 255.5), (840, 244.8), (820, 238), (800, 234.5), (780, 232.9), (760, 235.5), (740, 241.3), (720, 254), (710, 263.6), (700, 278), (695.6, 289.3), (695, 298.5)], float)
FP = np.array([(885.3, 315), (890, 297), (900, 274.4), (910, 260), (920, 250.5), (930, 244), (940, 241.4), (950, 241.9), (960, 244.8), (970, 249), (980, 255.2), (990, 261.7), (1000, 269.4), (1010, 277.8), (1020, 286), (1030, 295.6), (1040, 305.6), (1046.5, 313)], float)
N = 5
def curve(c, t): return sum(comb(N, i)*t[:, None]**i*(1-t[:, None])**(N-i)*c[i] for i in range(N+1))
def fine(P, k=6): return np.concatenate([P[i]+(P[i+1]-P[i])*np.linspace(0, 1, k, endpoint=False)[:, None] for i in range(len(P)-1)]+[P[-1:]])
t = np.linspace(0, 1, 60)
def bend(X):
    """Curvature seen from the side: it must keep one sign from tip to tip."""
    d1 = np.gradient(X[:, [0, 2]], axis=0); d2 = np.gradient(d1, axis=0); return ((d1[:, 0]*d2[:, 1]-d1[:, 1]*d2[:, 0])/np.hypot(*d1.T)**3)[2:-2]
def dist(A, B): return polyd(A, B)
def cost(q, w=.12):
    c = q.reshape(N+1, 3); X = curve(c, t); r, f = proj('rear', X), proj('front', X)
    e = c[-1]-c[-2]; steep = np.degrees(np.arctan2(e[2], e[0]))         # it comes down to the sill almost upright, as in the rear render
    return np.r_[.15*min(0, steep-74), .6*(X[0]-[527, 191.5, 110.2]), dist(RP, r), dist(FP, f), .5*dist(r, RP), .5*dist(f, FP), 2*(r[0]-RP[0]), 2*(f[-1]-FP[-1]), 2*(r[-1]-RP[-1]), 2*(f[0]-FP[0]), .01*w*np.diff(c, 3, axis=0).ravel(), .8*np.minimum(0, bend(X)*1000-1.5)]
def fit():
    c0 = np.array([(526, 191, 110), (585, 170, 50), (680, 148, 0), (800, 145, 10), (882, 155, 55), (886, 169, 92)], float)
    s = least_squares(cost, c0.ravel(), x_scale=10); return s.x.reshape(N+1, 3), s
if __name__ == '__main__':
    np.set_printoptions(precision=2, suppress=True)
    c, s = fit(); X = curve(c, t); r, f = dist(RP, proj('rear', X)), dist(FP, proj('front', X))
    print(c); print('px rear', r, '\nfront', f)
    d1, d2 = np.gradient(X, axis=0), np.gradient(np.gradient(X, axis=0), axis=0)
    for n, a, b in (('side', 0, 2), ('plan', 0, 1), ('rear', 1, 2)):
        k = (d1[:, a]*d2[:, b]-d1[:, b]*d2[:, a])/np.hypot(d1[:, a], d1[:, b])**3; print(n, 'curvature*1000', k[2:-2:5]*1000)
    print(X[::5])
