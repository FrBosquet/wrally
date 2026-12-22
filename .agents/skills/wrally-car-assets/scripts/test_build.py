import copy, json, unittest
from pathlib import Path
import build

CAR = json.loads((Path(__file__).parent.parent/'assets/hatch5.json').read_text())


def answered():
    car = copy.deepcopy(CAR)
    for d in car['decisions']:
        car['decisions'][d] = 'answered'
    return car


class Check(unittest.TestCase):
    def test_starting_file_needs_only_decisions(self):
        self.assertTrue(all('decision' in e for e in build.check(CAR)[0]))
        self.assertEqual(build.check(answered())[0], [])

    def test_reused_answer_is_refused(self):
        car = answered()
        car['decisions']['headlight'] = {'value': 'painted', 'source': 'old notes'}
        self.assertTrue(any('asked date' in e for e in build.check(car)[0]))
        car['decisions']['headlight']['asked'] = '2026-01-01'
        self.assertEqual(build.check(car)[0], [])

    def test_missing_name(self):
        car = answered()
        car['views']['side']['cut'].pop()
        self.assertIn('side: missing arch_rear', build.check(car)[0])
        car['absent'] = {'arch_rear': 'test'}
        self.assertEqual(build.check(car)[0], [])

    def test_wrong_size(self):
        car = answered()
        car['dims']['length'] += 100
        self.assertTrue(any('side length' in e for e in build.check(car)[0]))

    def test_uneven_pillar(self):
        car = answered()
        glass = next(s for s in car['views']['side']['shapes'] if s['id'] == 'glass_rear')
        glass['d'] = glass['d'].replace('L633 114', 'L645 114')
        self.assertTrue(any('pillar' in e for e in build.check(car)[0]))

    def test_curves(self):
        self.assertEqual(build.bounds('M0 0H10V5L2 8Z'), (0, 0, 10, 8))
        self.assertAlmostEqual(build.bounds('M0 0Q5 10 10 0')[3], 5)
        self.assertAlmostEqual(build.bounds('M0 0Q5 10 10 0T20 0')[1], -5)
        self.assertRaises(ValueError, build.sample, 'M0 0l5 5')

    def test_millimetres(self):
        s = build.lines_mm(answered())['side']['silhouette'][0]
        self.assertEqual(max(p[1] for p in s), CAR['dims']['height'])


if __name__ == '__main__':
    unittest.main()
