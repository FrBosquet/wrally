"""Publish the four review sheets without changing the six-view coordinate system."""
import argparse
import hashlib
import json
from math import dist, isfinite
from pathlib import Path
import subprocess
import tempfile

PERSPECTIVES = ("front_3q", "rear_3q")
ORTHO = ("top", "front", "side", "rear")
ROLES = ("reference", "flat", "studio", "textures")


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def require(ok, message):
    if not ok:
        raise ValueError(message)


def size(path):
    fmt, w, h = subprocess.check_output(
        ["magick", "identify", "-format", "%m %w %h", path], text=True).split()
    require(fmt == "PNG", f"Expected PNG: {path}")
    return int(w), int(h)


def layout(views, keys):
    width = 16
    height = max(views[k][3] for k in keys) + 32
    boxes = {}
    for key in keys:
        _, _, w, h = views[key]
        boxes[key] = [width, (height-h)//2, w, h]
        width += w + 16
    return (width, height), boxes


def compose(root, role, views):
    dims, boxes = layout(views, PERSPECTIVES if role == "reference" else ORTHO)
    cmd = ["magick", "-size", "%dx%d" % dims, "xc:#F5DADA"]
    for key, (x, y, w, h) in boxes.items():
        a, b = views[key][:2]
        cmd += ["(", root/"design.png", "+repage", "-crop", f"{w}x{h}+{a}+{b}", "+repage", ")",
                "-geometry", f"+{x}+{y}", "-compose", "Copy", "-composite"]
    subprocess.run([*cmd, root/f"{role}.png"], check=True)


def bases(root):
    with tempfile.TemporaryDirectory() as work:
        subprocess.run(["python3", Path(__file__).with_name("check.py"), root, Path(work)/"crops"], check=True)
    views = json.loads((root/"design.json").read_text())["views"]
    for role in ROLES[:2]:
        require(not (root/f"{role}.png").exists(), "Use a fresh staging directory")
    for role in ROLES[:2]:
        compose(root, role, views)


def registration(views, observations):
    results = {}
    require(set(observations) == set(ORTHO), "Missing orthographic view")
    for view, features in observations.items():
        w, h = views[view][2:]
        points = set()
        errors = []
        for feature, samples in features.items():
            require(feature.strip() and set(samples) == set(ROLES[1:]), "Need three observations per point")
            for role, (x, y) in samples.items():
                require(isfinite(x) and isfinite(y) and 0 <= x < w and 0 <= y < h,
                        f"Invalid crop-local point: {view}/{feature}/{role}")
            points.add(tuple(round(v) for v in samples["flat"]))
            for role in ROLES[2:]:
                errors.append((dist(samples["flat"], samples[role]), role, feature))
        require(len(points) >= 6, f"Insufficient distinct registration points: {view}")
        worst, role, feature = max(errors)
        require(worst <= 2, f"Drift {worst:.2f} px: {view}/{feature}/{role}")
        results[view] = dict(count=len(points), maxPx=worst, role=role, feature=feature)
    return results


def validate(root, publish=False):
    views = json.loads((root/"design.json").read_text())["views"]
    report = {"version": 1, "sources": {name: sha(root/name) for name in
              ("design.png", "design.json", "sheet-points.json")}, "sheets": {}}
    with tempfile.TemporaryDirectory() as work:
        temp = Path(work)
        (temp/"design.png").write_bytes((root/"design.png").read_bytes())
        for role in ROLES:
            path = root/f"{role}.png"
            dims, boxes = layout(views, PERSPECTIVES if role == "reference" else ORTHO)
            require(size(path) == dims, f"Wrong canvas: {role}")
            if role in ROLES[:2]:
                compose(temp, role, views)
                subprocess.run(["magick", "compare", "-metric", "AE", path, temp/path.name,
                                "null:"], check=True, capture_output=True)
            report["sheets"][role] = dict(file=path.name, views=boxes, sha256=sha(path))
        for key in ORTHO:
            x, y, w, h = report["sheets"]["flat"]["views"][key]
            signatures = {subprocess.check_output(["magick",root/f"{role}.png","+repage",
                          "-crop", f"{w}x{h}+{x}+{y}", "+repage", "-format", "%#", "info:"])
                          for role in ROLES[1:]}
            require(len(signatures) == 3, f"Repeated appearance crop: {key}")
    report["registration"] = registration(views, json.loads((root/"sheet-points.json").read_text()))
    manifest = root/"sheets.json"
    if publish:
        manifest.write_text(json.dumps(report, indent=2)+"\n")
    else:
        require(json.loads(manifest.read_text()) == report, "Stale four-sheet manifest")
    print(json.dumps(report["registration"], indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("step", choices=("bases", "finalize", "check"))
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    if args.step == "bases":
        bases(args.directory)
    else:
        validate(args.directory, args.step == "finalize")
