"""Compare measured spans or signed offsets under one fixed scale per view."""
import csv
import json
import math
import sys
from itertools import combinations
from pathlib import Path

if len(sys.argv) != 3:
    sys.exit("Uso: compare.py design.json medidas.csv")
design = json.loads(Path(sys.argv[1]).read_text())
views = ("side", "top", "front", "rear")
rows = {}
with open(sys.argv[2], newline="", encoding="utf-8-sig") as source:
    for row in csv.DictReader(source):
        name = row["feature"].strip()
        if not name or name in rows:
            sys.exit("Nombre vacío o duplicado")
        rows[name] = {k: float(row[k]) for k in (*views, "target_mm") if row[k].strip()}
        if not all(map(math.isfinite, rows[name].values())):
            sys.exit("Medida no finita")
scales = {}
marks = Path(sys.argv[1]).with_name("landmarks.json")
locked = marks.exists() and json.loads(marks.read_text()).get("elevation_scale") == "side"
for v in views:
    if locked and v in ("front", "rear"):
        scales[v] = scales["side"]
        print(f"{v}: {scales[v]:.4f} mm/px (perfil)")
        continue
    anchor = "length" if v in ("side", "top") else "height"
    span = rows.get(anchor, {}).get(v, 0)
    if span <= 0 or design[anchor + "_mm"] <= 0:
        sys.exit(f"Calibración incorrecta: {v}")
    scales[v] = design[anchor + "_mm"] / span
    print(f"{v}: {scales[v]:.4f} mm/px")
failed = False
for name, data in rows.items():
    if name in ("length", "width", "height"):
        data["target_mm"] = design[name + "_mm"]
    values = {v: data[v] * scales[v] for v in views if v in data}
    print(name, *(f"{v}={n:.1f}mm" for v, n in values.items()))
    if "target_mm" in data:
        values["target"] = data["target_mm"]
    if len(values) < 2:
        print("  Sin contraste independiente")
    for a, b in combinations(values, 2):
        delta = values[a] - values[b]
        # Two endpoint pixels per observed span, combined conservatively.
        limit = 2 * (scales[a] + scales.get(b, 0))
        flag = abs(delta) > limit + 1e-8
        failed |= flag
        print(f"  {a}-{b}: {delta:+.1f} mm ({delta/scales[a]:+.2f} px en {a})",
              "REVISAR" if flag else "")
sys.exit(1 if failed else 0)
