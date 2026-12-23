"""Review a feature register and project the same 3D guides into every crop."""
import base64
import hashlib
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def require(condition, message):
    if not condition:
        raise ValueError(message)


def inventory(root):
    specs = root.parent / "specs"
    register = read(specs / "character.json")
    features = register["features"]
    require(features, "Empty feature inventory")
    for name, f in features.items():
        require(f.get("decision") in ("include", "exclude"), f"Unresolved decision: {name}")
        for key in ("label", "evidence", "reason"):
            require(f.get(key, "").strip(), f"{name}: missing {key}")
    review = read(specs / "review.json")
    sheet = (root.parent / "design/design.png").read_bytes()
    require(register["sheetSha256"] == review["sheetSha256"] == hashlib.sha256(sheet).hexdigest(),
            "Reference changed, recheck characterization")
    used = set()
    for name, f in features.items():
        if f["decision"] == "exclude":
            continue
        require(f.get("test", "").strip(), f"{name}: missing physical inspection")
        for key in ("curves", "controls"):
            ids = f.get(key)
            require(isinstance(ids, list) and ids and all(isinstance(i, str) and i for i in ids),
                    f"{name}: missing {key}")
        for control in f["controls"]:
            require(control not in used and control in review["groups"] and
                    any(t[1] == control and t[3] for t in review["traces"]),
                    f"{name}: missing or reused trace {control}")
            used.add(control)
        if f.get("kind") == "lamp":
            require(f.get("construction") in ("surface", "cavity_lens") and
                    isinstance(f.get("wrap"), bool), f"{name}: unresolved lamp treatment")
            if f["wrap"]:
                views = {t[0] for t in review["traces"] if t[1] in f["controls"] and t[2] == "uv"}
                require("side" in views and views.intersection({"front", "rear"}),
                        f"{name}: missing end or return UV controls")
    require(used, "No included features")
    return features, review


def validated(root):
    features, review = inventory(root)
    curves = read(root.parent / "specs/curves.json")
    required = {i for f in features.values() if f["decision"] == "include" for i in f["curves"]}
    require(required == set(curves), f"Missing or unassigned curves: {required ^ set(curves)}")
    for name, points in curves.items():
        require(len(points) >= 2 and all(len(p) == 3 and all(map(math.isfinite, p)) for p in points)
                and all(a != b for a, b in zip(points, points[1:])), f"Invalid curve: {name}")
    return features, review, curves


def companions(root):
    directory = root.parent / "design"
    manifest = directory / "sheets.json"
    roles = ("reference", "flat", "studio", "textures")
    if not manifest.exists():
        require(not any((directory / f"{role}.png").exists() for role in roles),
                "Missing sheets.json for companion sheets")
        return []
    data = read(manifest)
    require(data["version"] == 1, "Unknown sheet format")
    hashes = {k: data["sources"][k] for k in ("design.png", "design.json", "sheet-points.json")}
    for role in roles:
        entry = data["sheets"][role]
        require(entry["file"] == role+".png", "Unexpected sheet name")
        hashes[entry["file"]] = entry["sha256"]
    for name, expected in hashes.items():
        require(hashlib.sha256((directory/name).read_bytes()).hexdigest() == expected,
                f"Stale design sheet: {name}")
    return ["design/sheets.json", "design/sheet-points.json"] + [f"design/{r}.png" for r in roles]


def digest(root):
    paths = ["design/design.png", "design/design.json", "specs/character.json",
             "specs/review.json", "specs/curves.json"]
    paths.append("specs/guide-targets.json")
    paths.extend("design/"+file.name for file in sorted((root.parent/"design").glob("*.svg")))
    paths.extend(companions(root))
    return {p: hashlib.sha256((root.parent / p).read_bytes()).hexdigest() for p in paths}


def project(view, point, anchor):
    x, y, z = point
    a, b, scale = anchor
    u, v = {"side": (-y, -z), "top": (-y, x), "front": (-x, -z), "rear": (x, -z)}[view]
    return a + u * scale, b + v * scale


def review_lines(root, features, review, curves):
    from runpy import run_path
    tool=run_path(str(root / "reproject.py"))
    targets=read(root.parent / "specs/guide-targets.json")
    result=tool["audit"](curves,targets,review["anchors"],project)
    for name,f in features.items():
        if f['decision'] != 'include':
            continue
        views={v for key in f['curves'] for v in result[key] if v!='envelope'}
        require(views, f"{name}: no measured guide")
        if f.get('wrap') and 'top' in review["anchors"]:
            require(any("span" in cut and set(cut["lines"]) & set(f["curves"])
                        for cut in targets.get("sections", [])), f"{name}: missing lamp section")
            require('top' in views and 'side' in views and views.intersection({'front','rear'}),
                    f"{name}: missing wrapping light projection")
    cuts, tangents, rejected = tool["inspect_sections"](curves, targets, review["anchors"], project)
    targets["directions"] = tangents
    failed = set(tool["failures"](result)) | rejected
    return targets, result, sorted(failed)


def preview(root):
    features, review, curves = validated(root)
    targets, report, failed = review_lines(root, features, review, curves)
    (root.parent/"specs/guide-errors.json").write_text(json.dumps(report,indent=2))
    print("Guide lines:",len(report),"outside tolerance:",len(failed))
    design = read(root.parent / "design/design.json")
    crops = {}
    for view in ("side", "top", "front", "rear"):
        if view not in design["views"]:
            continue
        crops[view] = [design["views"][view], {
            k: [project(view, p, review["anchors"][view]) for p in line]
            for k, line in curves.items()}]
    diagnostics = dict(sections=targets.get("sections",[]), tangents=targets["directions"], failed=failed)
    (root.parent/"specs/section-errors.json").write_text(json.dumps(diagnostics,indent=2))
    data = {**diagnostics,"targets":targets["lines"], "errors":report,"failed":list(failed), "features": features, "lines": curves, "views": crops,
            "sheet": base64.b64encode((root.parent / "design/design.png").read_bytes()).decode()}
    template = (root / "guides-template.html").read_text(encoding="utf-8")
    page = template.replace("__GUIDES__", json.dumps(data, allow_nan=False).replace("<", r"\u003c"))
    (root / "guides.html").write_text(page, encoding="utf-8")
    snapshot = digest(root)
    snapshot["page"] = hashlib.sha256(page.encode()).hexdigest()
    (root.parent / "specs/guides-preview.json").write_text(json.dumps(snapshot, indent=2))


def approved(root, record=False):
    features, review, curves = validated(root)
    _, _, failed = review_lines(root, features, review, curves)
    require(not failed, f"Resolve guide conflicts before approval: {list(failed)}")
    state = digest(root)
    state["page"] = hashlib.sha256((root / "guides.html").read_bytes()).hexdigest()
    require(state == read(root.parent / "specs/guides-preview.json"), "Stale preview. Show revised guides.")
    path = root.parent / "specs/guides-approved.json"
    if record:
        path.write_text(json.dumps(state, indent=2))
    require(path.exists() and read(path) == state, "Show guides and obtain approval before meshing")
    return curves


if __name__ == "__main__":
    commands = {"inventory": inventory, "preview": preview, "approve": lambda r: approved(r, True),
                "check": approved}
    if len(sys.argv) != 2 or sys.argv[1] not in commands:
        sys.exit("Usage: python3 guides.py inventory|preview|approve|check")
    commands[sys.argv[1]](ROOT)
    print("Guide step complete:", sys.argv[1])
