# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy", "scipy"]
# ///
"""A made-up car with known sizes, seen by two known cameras. Run with: uv run test_measure.py"""
import unittest
import numpy as np
from scipy.spatial.transform import Rotation
import measure as M

SIZES = {'front': (1344, 756), 'rear': (1344, 756)}
WB, HALF = 9.1, 3.05
CAR = {'lamp': (-1.6, 2.7, 1.2), 'tip': (-2.5, 1.8, .9), 'screen': (2.4, 2.4, 1.7), 'mirror': (3.2, 3.6, 1.8), 'mirror_top': (3.1, 3.2, 2.1), 'tail': (11.3, 2.5, 1.3), 'tail_in': (12, 1.1, 1.4), 'pipe': (12.1, .7, 0),
       'handle': (6.2, 3, 1.2), 'blade': (1.6, 2.9, 1.3), 'sill_f': (1.5, 2.95, -.7), 'sill_r': (7.7, 2.9, -.7), 'window': (8, 2, 2.1), 'door': (2.7, 2.9, -.4), 'arch': (.2, 3.2, 1.45), 'arch_r': (9.2, 3.25, 1.4)}
BOTH = {'front': ('lamp', 'tip', 'screen', 'mirror', 'mirror_top'), 'rear': ('tail', 'tail_in', 'pipe')}


def camera(sign, eye, target, f):
    eye, target = np.array(eye, float)*[1, sign, 1], np.array(target, float)*[1, sign, 1]
    z = target-eye
    z /= np.linalg.norm(z)
    x = np.cross(z, [0, 0, 1.])
    x /= np.linalg.norm(x)
    R = np.array([x, np.cross(z, x), z])
    return np.r_[np.log(f), Rotation.from_matrix(R).as_rotvec(), -R@eye]


def scene(noise=0., rear_nose_left=False):
    s = object.__new__(M.Solver)
    s.sizes, s.sign = SIZES, {'front': -1., 'rear': -1. if rear_nose_left else 1.}
    cams = {'front': camera(s.sign['front'], (-11, 19, 8), (4.5, 0, .6), 2300), 'rear': camera(s.sign['rear'], (21, 18, 6), (5, 0, .6), 2100)}
    rng, data = np.random.default_rng(1), {'rims': {}, 'points': {k: {} for k in CAR}, 'tyre_ratio': 1.2, 'tyre_diameter': 684}
    put = lambda v, X: s.project(v, cams[v], X)[0]+rng.normal(0, noise, 2) if noise else s.project(v, cams[v], X)[0]
    for v in M.VIEWS:
        data['rims'][v] = {}
        for wheel, x in (('front', 0), ('rear', WB)):
            q = s.project(v, cams[v], np.c_[x+np.cos(M.TURN), np.full(120, HALF), np.sin(M.TURN)])
            data['rims'][v][wheel] = [q[:, 0].min(), q[:, 0].max(), q[:, 1].min(), q[:, 1].max()]
        for k, X in CAR.items():
            if k in BOTH[v] or not any(k in b for b in BOTH.values()) or k.startswith('mirror'):
                data['points'][k][v] = list(put(v, X))
            if k in BOTH[v]:
                data['points'][k][v+'_far'] = list(put(v, np.array(X)*[1, -1, 1]))
    return data


class Measure(unittest.TestCase):
    def check(self, data, tol):
        p, agree, spread = M.settle(data, SIZES)
        self.assertGreaterEqual(agree, 3)
        self.assertLess(spread, .02)
        self.assertAlmostEqual(p[14]/WB, 1, delta=tol)
        self.assertAlmostEqual(p[15]/HALF, 1, delta=tol)
        got = dict(zip(data['points'], p[17:].reshape(-1, 3)))
        for k, X in CAR.items():
            self.assertLess(np.abs(got[k]-X).max(), tol*10, k)

    def test_exact(self):
        self.check(scene(), .005)

    def test_both_noses_left(self):
        self.check(scene(rear_nose_left=True), .005)

    def test_marks_one_pixel_off(self):
        self.check(scene(1.), .05)

    def test_arch_height(self):
        """A line 40 mm higher at the centre than at its tie, and a level one."""
        for rise in (0, 40):
            data = scene()
            p, *_ = M.settle(data, SIZES)
            S = M.Solver(data, SIZES)
            L = M.Lift(S, p, 684, 4)
            tie, x = np.array(CAR['tail_in']), np.linspace(-1.1, 1.1, 9)
            u = (x/tie[1])**2
            X = np.c_[tie[0]+.3*(1-u), x, tie[2]+rise/4/L.k*(1-u)]
            px = S.project('rear', L.cams['rear'], X)
            a = M.arch(L, {'tie': 'tail_in', 'view': 'rear', 'px': px.tolist()}, list(X))
            self.assertLess(a['best_error'], .6)
            self.assertTrue(a['mm'][0] <= rise <= a['mm'][1], a)
            self.assertLess(a['mm'][1]-a['mm'][0], 60, a)

    def test_path_passes_by_its_points(self):
        self.assertEqual(M.path([(0, 0), (6, 0), (6, 6)], corners=[1]), 'M0 0C1 0 6 0 6 0C6 0 6 5 6 6')
        self.assertTrue(M.path([(0, 0), (6, 0), (6, 6)], closed=True).endswith('0 0Z'))

    def test_refuses_unlinked_points(self):
        data = scene()
        for k in ('mirror', 'mirror_top'):
            data['points'][k].pop('rear')
        with self.assertRaises(SystemExit):
            M.settle(data, SIZES)


if __name__ == '__main__':
    unittest.main()
