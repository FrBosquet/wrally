"""Validate a sheet and export lossless inspection crops to a new directory."""
import json
from pathlib import Path
import subprocess
import sys

if len(sys.argv) != 3:
    sys.exit("Uso: check.py carpeta_del_modelo carpeta_nueva")
root, output = map(Path, sys.argv[1:])
data = json.loads((root / "design.json").read_text())
png = root / "design.png"
for key in ("length_mm", "width_mm", "height_mm"):
    if type(data.get(key)) is not int or data[key] <= 0:
        sys.exit(f"Medida incorrecta: {key}")
views = data.get("views")
if not isinstance(views, dict) or set(views) != set("front_3q rear_3q top front side rear".split()):
    sys.exit("Se requieren las seis vistas con sus nombres exactos")
fmt, width, height = subprocess.check_output(
    ["magick", "identify", "-format", "%m %w %h", png], text=True
).split()
if fmt != "PNG":
    sys.exit("Se requiere PNG")
seen = set()
for name, box in views.items():
    if type(box) is not list or len(box) != 4 or any(type(n) is not int for n in box):
        sys.exit(f"Formato incorrecto: {name}")
    x, y, w, h = box
    if min(x, y) < 0 or min(w, h) <= 0 or x+w > int(width) or y+h > int(height):
        sys.exit(f"Encuadre fuera de límites: {name}")
    if tuple(box) in seen:
        sys.exit(f"Encuadre repetido: {name}")
    seen.add(tuple(box))
output.mkdir(parents=True)
for name, (x, y, w, h) in views.items():
    subprocess.run(["magick", png, "+repage", "-crop", f"{w}x{h}+{x}+{y}",
                    "+repage", output / f"{name}.png"], check=True)
print(f"Seis recortes listos para revisión visual en {output}")
