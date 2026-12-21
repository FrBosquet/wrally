"""Integration tests with synthetic images, independent of production designs."""
import json
from pathlib import Path
import subprocess
import tempfile
import unittest

from sheets import ORTHO, PERSPECTIVES, bases, registration, validate


class Sheets(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.views = {key: [i*30, 0, 25, 20] for i,key in enumerate(PERSPECTIVES+ORTHO)}
        self.points = {k:{str(i):dict(flat=[i,5],studio=[i,6],textures=[i,4])
                          for i in range(6)} for k in ORTHO}

    def test_registration(self):
        registration(self.views,self.points)
        self.points["front"]["0"]["studio"]=[2,6]
        with self.assertRaisesRegex(ValueError,"Drift"):
            registration(self.views,self.points)
        del self.points["front"]
        with self.assertRaisesRegex(ValueError,"Missing"):
            registration(self.views,self.points)

    def test_publish(self):
        root = self.root
        data = dict(length_mm=4000,width_mm=1700,height_mm=1400,views=self.views)
        (root/"design.json").write_text(json.dumps(data))
        (root/"sheet-points.json").write_text(json.dumps(self.points))
        subprocess.run(["magick","-size","180x20","gradient:red-blue",root/"design.png"],check=True)
        bases(root)
        for role,op in [("studio","-negate"),("textures","-flip")]:
            subprocess.run(["magick",root/"flat.png",op,root/f"{role}.png"],check=True)
        validate(root,True)
        validate(root)
        (root/"studio.png").write_bytes((root/"flat.png").read_bytes())
        with self.assertRaisesRegex(ValueError,"Repeated"):
            validate(root)


if __name__ == "__main__":
    unittest.main()
