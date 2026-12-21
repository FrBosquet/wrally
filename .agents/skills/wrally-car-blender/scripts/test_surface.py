"""Regression cases for panel ownership, seams, cutouts and fender budgets."""
import json
from pathlib import Path
import struct
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'assets'))
from masks import apply_masks
from parts import REQUIRED, check_parts
from topology import audit_joints, audit_valence, audit_flow


class SurfaceTests(unittest.TestCase):
    def setUp(self):
        a,b = (0,0,0), (1,0,0)
        self.triangles = [('Body','Coat',[a,b,(0,1,0)]),
                          ('Tailgate','Coat',[b,a,(0,-1,0)])]
        self.uv = [[(0,.5),(1,.5),(0,1)],[(1,.5),(0,.5),(0,0)]]
        self.normals = [[(0,0,1)]*3 for _ in range(2)]
        self.rule = dict(id='lid', a=['Body','Coat'], b=['Tailgate','Coat'],
                         edges=1, maxDegrees=.1, uvTolerance=.0001)

    def errors(self):
        return audit_joints(self.triangles,self.uv,self.normals,[self.rule])['lid']['problems']

    def test_endpoint_order_and_uv_drift(self):
        self.assertFalse(self.errors())
        self.uv[1][0] = (.95,.5)
        self.assertEqual(self.errors()[0][0], 'UV')

    def test_missing_and_nonmanifold(self):
        self.triangles[1][2][0] = (1,0,.001)
        self.assertEqual(self.errors()[0][0], 'expected edges')
        self.triangles[1][2][0] = (1,0,0)
        for items in (self.triangles,self.uv,self.normals):
            items.append(items[1])
        self.assertEqual(self.errors()[0][0], 'nonmanifold')

    def test_normal_sign_and_crease(self):
        self.normals[1][0] = (0,0,-1)
        self.assertTrue(self.errors())
        self.rule['twoSided'] = True
        self.assertFalse(self.errors())
        self.normals[1][0] = (0,1,0)
        self.assertTrue(self.errors())

    def test_fenders_are_charged_to_body_budget(self):
        parts = [(k,1) for k in REQUIRED]
        self.assertEqual(check_parts(parts+[('Fender_F',32),('Fender_R',24)]),
                         (len(parts)+56,0))
        with self.assertRaises(AssertionError):
            check_parts(parts+[('Fender_R',5000)])

    def test_mask_preserves_glb_chunks_and_lens(self):
        doc = dict(materials=[dict(name='Skin',pbrMetallicRoughness=dict(baseColorTexture=dict(index=0))),
                              dict(name='Lens',alphaMode='BLEND')])
        blob=json.dumps(doc).encode()
        blob+=b' '*(-len(blob)%4)
        tail=struct.pack('<I',4)+b'BIN\0test'
        data=struct.pack('<4sIII4s',b'glTF',2,20+len(blob)+len(tail),len(blob),b'JSON')+blob+tail
        result=apply_masks(data,{'Skin'})
        size,n=struct.unpack_from('<II',result,8)
        self.assertEqual(size,len(result))
        self.assertEqual(n%4,0)
        self.assertEqual(result[20+n:],tail)
        skin,lens=json.loads(result[20:20+n])['materials']
        self.assertEqual((skin['alphaMode'],skin['alphaCutoff']),('MASK',.5))
        self.assertEqual(lens['alphaMode'],'BLEND')
        with self.assertRaises(AssertionError):
            apply_masks(data,{'unknown'})


class FlowTests(unittest.TestCase):
    def test_horizontal_sections(self):
        for side in (-1, 1):
            rule = dict(id='quarter', side=side, heights=[.5], intervals=4,
                        materials=['skin'], span=[0, 4],
                        limits=dict(dentMM=5, turnDeg=10, turnChangeDeg=15))
            for depth in (0, .03):
                points = [(side*(1-depth*(z == 2)), 0, z) for z in range(5)]
                faces = []
                for a,b in zip(points,points[1:]):
                    c,d = (b[0],1,b[2]), (a[0],1,a[2])
                    faces.extend([('Body','skin',t) for t in ([a,b,c],[c,d,a])])
                result = audit_flow(faces, [rule])
                self.assertAlmostEqual(result['sections']['quarter'][0]['dentMM'], depth*1000)
                self.assertEqual(result['failures'], ['quarter'] if depth else [])
            self.assertEqual(audit_flow([], [rule])['failures'], ['quarter'])


class ValenceTests(unittest.TestCase):
    def test_split_fan(self):
        center = (0, 0, 0)
        ring = [(1,0,0),(1,1,0),(0,1,0),(-1,1,0),(-1,0,0),(-1,-1,0),(0,-1,0),(1,-1,0)]
        region = dict(id='join', min=[-.1]*3, max=[.1]*3)
        for n in (7, 8):
            faces = [('Body' if i % 2 else 'Glass', str(i), [center, ring[i], ring[(i+1)%n]])
                     for i in range(n)]
            faces.append(('Body', 'duplicate', list(reversed(faces[0][2]))))
            result = audit_valence(faces, [region])
            self.assertEqual(result['regions']['join']['peak'], n)
            self.assertEqual(result['failures'], ['join'] if n == 8 else [])
            self.assertEqual(len(result['warnings']), int(n == 8))
        self.assertEqual(audit_valence([], [region])['failures'], ['join'])


if __name__ == '__main__':
    unittest.main()
