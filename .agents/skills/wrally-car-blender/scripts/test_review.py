import hashlib
import json
from pathlib import Path
import shutil
import sys
import tempfile
import unittest

ASSETS = Path(__file__).resolve().parents[1] / "assets"
sys.path.insert(0, str(ASSETS))
from guides import approved, inventory, preview, project
from optics import lamp_strip
from panes import audit_panes


class Review(unittest.TestCase):
    def test_local_topology(self):
        from topology import audit
        mats={'paint':{'pbrMetallicRoughness':{'baseColorTexture':{'index':0}}}}
        tri=('Bumper_R','paint',[(0,0,0),(.1,0,0),(.1,.001,0)])
        r=audit([tri]*13,mats,[None]*12+[[(0,0),(1,0),(1,1)]])
        self.assertEqual((r['peak'],len(r['clusters']),len(r['slivers'])),(13,1,13))
        self.assertEqual(r['invalid_uv'],{'Bumper_R/paint':12})
        self.assertEqual(r['textured'],13)

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        base = Path(tmp.name)
        self.root = base / "models"
        self.specs = base / "specs"
        for path in (self.root, self.specs, base / "design"):
            path.mkdir()
        shutil.copy(ASSETS / "guides-template.html", self.root)
        (base / "design/design.png").write_bytes(b"fixture")
        (base / "design/design.json").write_text('{"views":{"side":[0,0,10,10]}}')
        digest = hashlib.sha256(b"fixture").hexdigest()
        self.feature = dict(label="Faro", evidence="wrap", reason="confirmed", decision="include",
                            controls=["lens"], curves=["edge"], test="UV", kind="lamp",
                            wrap=True, construction="cavity_lens")
        self.register = dict(sheetSha256=digest, features={"lamp":self.feature})
        self.write("character", self.register)
        self.write("review", dict(sheetSha256=digest, anchors={"side":[0,0,1]}, groups={"lens":[]},
                  traces=[[v,"lens","uv",[[1,2,3,4]]] for v in ("front","side")]))
        self.write("curves", {"edge":[[0,0,0],[1,1,1]]})

        shutil.copy(ASSETS / "reproject.py", self.root)
        self.targets = dict(lines={"edge":dict(references={"side":dict(
            points=[[0,0],[-1,-1]], extent="full", source="fixture")}, missing={}, estimate="depth")})
        self.write("guide-targets", self.targets)

    def test_midspan_drift(self):
        self.write("curves", {"edge":[[0,0,0],[1,9,1],[1,1,1]]})
        preview(self.root)
        with self.assertRaisesRegex(ValueError, "guide conflicts"):
            approved(self.root, record=True)

    def test_missing_evidence(self):
        self.write("guide-targets", {"lines":{}})
        with self.assertRaises(ValueError):
            preview(self.root)

    def test_changed_evidence(self):
        preview(self.root)
        self.targets["lines"]["edge"]["references"]["side"]["points"][1]=[-1,-1.5]
        self.write("guide-targets", self.targets)
        with self.assertRaisesRegex(ValueError, "Stale preview"):
            approved(self.root, record=True)

    def write(self, name, data):
        (self.specs / (name+".json")).write_text(json.dumps(data))

    def test_decisions(self):
        for key in ("decision","construction"):
            original = self.feature[key]
            self.feature[key]="pending"
            self.write("character", self.register)
            with self.assertRaises(ValueError):
                inventory(self.root)
            self.feature[key]=original
        self.register["features"]["other"]=self.feature.copy()
        self.write("character", self.register)
        with self.assertRaises(ValueError):
            inventory(self.root)

    def test_review(self):
        preview(self.root)
        with self.assertRaises(ValueError):
            approved(self.root)
        approved(self.root, record=True)
        self.assertIn("edge", approved(self.root))
        self.write("curves", {"edge":[[0,0,0],[1,2,1]]})
        with self.assertRaises(ValueError):
            approved(self.root, record=True)
        preview(self.root)
        with self.assertRaises(ValueError):
            approved(self.root)

    def test_section_checks(self):
        from reproject import inspect_sections
        curves = dict(hood=[[0,2,2],[0,1,1]], lens=[[0,1,1],[0,0,0]],
                      rim=[[-1,1,1],[1,1,1]])
        cut = dict(label="Lamp", axis=0, station=0, lines=["hood","lens"],
                   span=1, crossings=[[1,"rim"]], source="fixture", range=[-48,-42])
        targets = dict(lines={k:dict(references={}) for k in curves}, sections=[cut])
        def rejected():
            return inspect_sections(curves,targets,{},project)[2]
        self.assertFalse(rejected())
        curves["lens"][-1]=[0,1,0]
        self.assertTrue(rejected())
        curves["lens"][-1]=[0,0,0]
        curves["hood"][0]=[0,1,2]
        self.assertTrue(rejected())
        cut["creases"]=[0]
        self.assertFalse(rejected())
        curves["rim"]=[[-1,2,1],[1,2,1]]
        self.assertTrue(rejected())
        with self.assertRaises(ValueError):
            inspect_sections(curves,targets,{"side":[],"top":[]},project)

    def test_wrong_tangent(self):
        from reproject import inspect_sections
        curves = dict(edge=[[0,0,0],[0,4,0],[0,10,10]])
        self.targets["lines"]["edge"]["references"]["side"]["points"]=[[0,0],[-10,-10]]
        result = inspect_sections(curves,self.targets,{"side":[0,0,1]},project)
        self.assertIn("edge",result[2])

    def test_projection(self):
        self.assertEqual([project(v,(1,2,3),(10,20,2)) for v in ("side","front","top","rear")],
                         [(6,14),(8,14),(6,22),(12,14)])

    def test_wrap(self):
        uv=lamp_strip([(0,0,1),(2,0,1),(2,1,1)],[(0,0,0),(2,0,0),(2,1,0)])
        self.assertEqual(uv[0][1],uv[1][0])
        self.assertAlmostEqual(uv[1][0][0],2/3)

    def test_between_stations(self):
        def pane(bend):
            sections=[[(1,0,z),(1+b,.5,z),(1,1,z)] for z,b in [(0,0),(.5,bend),(1,0)]]
            return [('Door_F','Glass',tri) for a,b in zip(sections,sections[1:]) for i in [0,1]
                    for tri in ([a[i],b[i],b[i+1]],[a[i],b[i+1],a[i+1]])]
        audit_panes(pane(0),[['Door_F',.01,.99,1,.6,'flat',.05]])
        with self.assertRaises(AssertionError):
            audit_panes(pane(-.01),[['Door_F',.01,.99,1,.6,'outward',.05]])


if __name__ == "__main__":
    unittest.main()
