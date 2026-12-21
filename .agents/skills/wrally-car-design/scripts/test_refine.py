"""Regression tests for the progressive registration workflow."""
import unittest
from unittest.mock import patch

from refine import check_marks, check_pixels, gate
from warp import deform
from track import track
from sequence import axes
from transverse import curve, transverse


class RegistrationTests(unittest.TestCase):
    def test_choice(self):
        with self.assertRaises(ValueError):
            axes(1, None)
        for choice, other in [('front','rear'), ('rear','front')]:
            self.assertEqual(axes(1, choice), {'top':1})
            self.assertEqual(axes(2, choice), {other:0})
            self.assertEqual(axes(2, choice).get('top'), None)

    def test_continuity(self):
        knots = [[0,0],[20,18],[30,30],[38,38]]
        field = curve(knots)
        self.assertAlmostEqual(field(18), 20)
        with self.assertRaises(ValueError):
            curve([[0,0],[20,12],[25,11],[38,38]])
        raw = bytes([j for j in range(80) for _ in range(80*4)])
        out = bytearray(raw)
        transverse(raw, out, 80, (0,0,80,80), 1, 40, {'bands':knots})
        for j in range(80):
            line = out[320*j:320*(j+1)]
            self.assertEqual(len(set(line)), 1)
            if abs(j-40)>=30:
                self.assertEqual(line[0],j)
        for r in range(1,38):
            self.assertEqual(out[320*(40+r)]+out[320*(40-r)],80)

    def test_phase_dependencies(self):
        for pair, first in [('front/side', 0), ('side/rear', 0), ('top/side', 0),
                            ('front/top', 1), ('top/rear', 2)]:
            k = pair+' lamp'
            failed = {'errors': {k: -5}, 'limits': {k: 4}}
            passed = {'errors': {k: 3}, 'limits': {k: 4}}
            for stage in range(3):
                with self.assertRaises(ValueError):
                    gate(passed, failed, stage, 'front')
                if stage >= first:
                    with self.assertRaises(ValueError):
                        gate(failed, failed, stage, 'front')
                else:
                    gate(failed, failed, stage, 'front')

    def test_locked_pixels(self):
        views = dict(side=[0, 0, 2, 1], top=[2, 0, 4, 1], front=[6, 0, 2, 1], rear=[8, 0, 1, 1])
        for stage, allowed in enumerate(({2, 3, 4, 5, 6, 7, 8}, {2, 3, 4, 5}, {8})):
            for x in range(9):
                old = bytes(36)
                new = bytearray(old)
                new[x*4] = 255
                with patch('refine.pixels', side_effect=[(9, 1, old), (9, 1, new)]):
                    if x in allowed:
                        check_pixels(None, None, views, stage, 'front')
                    else:
                        with self.assertRaises(ValueError):
                            check_pixels(None, None, views, stage, 'front')

    def test_locked_coordinates(self):
        def marks(x, y):
            return dict(origins={}, ends={}, elevation_scale='side',
                        points={'lamp': {'top': [x,y], 'front': [2,3]}})
        check_marks(marks(2, 3), marks(2, 5), 1, 'front')
        for stage in (0, 2):
            with self.assertRaises(ValueError):
                check_marks(marks(2, 3), marks(2, 5), stage, 'front')
        with self.assertRaises(ValueError):
            check_marks(marks(2, 3), marks(3, 3), 1, 'front')

    def test_rigid_patch_and_tracking(self):
        raw = bytes((i*i+i//7)%251 for i in range(80*80*4))
        for axis in (0, 1):
            out = bytearray(raw)
            deform(raw, out, 80, (0, 0, 80, 80), axis, [], [(30, 30, 20, 20, 3, 12)])
            for j in range(30, 50):
                a = (80*j+30)*4
                b = a+3*(320 if axis else 4)
                self.assertEqual(raw[a:a+80], out[b:b+80])
            marks = {'points': {'seam': {'top': [40,40]}}}
            result, _ = track(raw, out, 80, marks, {'top': [0,0,80,80]}, axis, 'front')
            self.assertEqual(result['points']['seam']['top'][axis], 43)

    def test_fold_rejected(self):
        with self.assertRaises(ValueError):
            deform(bytes(80*80*4), bytearray(80*80*4), 80, (0,0,80,80), 1,
                   [(40,30,0), (40,31,20)], [(30,30,20,20,18,1)])


if __name__ == '__main__':
    unittest.main()
