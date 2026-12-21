"""Build a self-contained verification sheet from measured full-sheet points."""
import base64
from html import escape
import json
from math import isfinite
from pathlib import Path
import sys

PAIRS = [
    ("front", "side", "Altura"),
    ("front", "top", "Anchura"),
    ("top", "side", "Longitud"),
    ("top", "rear", "Anchura"),
    ("side", "rear", "Altura"),
]
LABEL = dict(front="Frontal", side="Perfil", top="Planta", rear="Trasera")


def xy(point):
    if (not isinstance(point, list) or len(point) != 2 or
            not all(type(v) in (int, float) and isfinite(v) for v in point)):
        raise ValueError(f"Coordenadas inválidas {point}")
    return point


def validate(points, views):
    for name, observations in points.items():
        if not name.strip() or len(observations) < 2:
            raise ValueError(name)
        for view, point in observations.items():
            x, y = xy(point)
            u, v, w, h = views[view]
            if view not in LABEL or not (u <= x < u+w and v <= y < v+h):
                raise ValueError(f"{name} fuera de {view}")


def panel(a, b, axis, views, scales, origins, points, report):
    # Stack length and width pairs vertically. Rotate plan nose up for width.
    vertical = axis != "Altura"
    images, transforms = [], {}
    cursor = 0
    bounds = []
    for view in (a, b):
        x, y, w, h = views[view]
        ox, oy = origins[view]
        s = scales[view]
        if axis == "Anchura" and view == "top":
            x, y, w, h, ox = -y-h, x, h, w, -oy
            orient = "rotate(90)"
        elif view == "front" and axis == "Anchura":
            x, ox = -x-w, -ox
            orient = "scale(-1 1)"
        else:
            orient = ""
        dx, dy = (-ox*s, cursor-y*s) if vertical else (cursor-x*s, -oy*s)
        transforms[view] = (dx, dy, orient)
        images.append(f'<use href="#{view}" transform="translate({dx} {dy}) scale({s}) {orient}"/>')
        start = (x-ox if vertical else y-oy)*s
        bounds.extend([start, start+(w if vertical else h)*s])
        cursor += (h if vertical else w)*s + 300
    lo, size = min(bounds)-40, max(bounds)-min(bounds)+80
    box = (lo, -40, size, cursor-220) if vertical else (-40, lo, cursor-220, size)
    guides, rows = [], []
    for name, obs in points.items():
        if a not in obs or b not in obs:
            continue
        coords = []
        for view in (a, b):
            dx, dy, orient = transforms[view]
            x, y = obs[view]
            if orient == "rotate(90)":
                x, y = -y, x
            elif orient:
                x = -x
            coords.append((dx+x*scales[view], dy+y*scales[view]))
        (x, y), (u, v) = coords
        p, q = (x, u) if vertical else (-y, -v)
        key = f"{a}/{b} {name}"
        report['errors'][key] = q-p
        report['limits'][key] = 2*(scales[a]+scales[b])
        bend = (x, v) if vertical else (u, y)
        label = escape(name)
        guides.append(f'<g><title>{label}</title><path d="M{x} {y} L{bend[0]} {bend[1]}"/>'
                      f'<path class="gap" d="M{bend[0]} {bend[1]} L{u} {v}"/>'
                      f'<circle cx="{x}" cy="{y}" r="13"/><circle cx="{u}" cy="{v}" r="13"/></g>')
        rows.append(f'<tr tabindex="0"><td>{label}</td><td>{p:.1f}</td><td>{q:.1f}</td>'
                    f'<td>{q-p:+.1f}</td></tr>')
    if not rows:
        raise ValueError(f"Faltan puntos comunes {a} / {b}")
    return f"""<section><h2>{LABEL[a]} · {LABEL[b]} — {axis}</h2>
    <svg viewBox="{' '.join(map(str, box))}">{''.join(images)}{''.join(guides)}</svg>
    <div><table><thead><tr><th>Punto</th><th>{LABEL[a]}</th><th>{LABEL[b]}</th>
    <th>Δ mm</th></tr></thead><tbody>{''.join(rows)}</tbody></table></div></section>"""


def assess(current, baseline, best):
    for previous in (baseline, best):
        if (previous['dimensions'] != current['dimensions'] or
                previous['errors'].keys() != current['errors'].keys()):
            raise ValueError("Han cambiado las dimensiones o la cobertura de puntos")

    # Freeze the initial pixel allowance so that lower resolution cannot win.
    limits = baseline['limits']

    def excess(report, key):
        return max(0, abs(report['errors'][key]) - limits[key] - 1e-8)

    def score(report):
        values = [excess(report, key) for key in limits]
        return max(values), sum(values), sum(v > 0 for v in values)

    worst, total, count = score(current)
    print(f"Fuera de tolerancia: {count}/{len(limits)}. "
          f"Exceso máximo {worst:.2f} mm, acumulado {total:.2f} mm")
    regression = False
    for key in sorted(limits, key=lambda k: -excess(current, k)):
        if excess(current, key):
            new = not excess(best, key)
            regression |= new
            print(key, f"{current['errors'][key]:+.2f} mm",
                  f"(±{limits[key]:.2f} mm)", "NUEVO" if new else "")
    old_worst, old_total, _ = score(best)
    if not count:
        print("DENTRO DE TOLERANCIA")
    elif current is baseline:
        print("REFERENCIA INICIAL")
    elif not regression and worst <= old_worst + 1e-8 and total < old_total - 1e-8:
        print("MEJORA")
    else:
        print("SIN MEJORA")


def main(root, crops, baseline=None, best=None):
    if (baseline is None) != (best is None):
        raise ValueError("Indica tanto la referencia inicial como la mejor pasada")
    data = json.loads((root/'design.json').read_text())
    marks = json.loads((root/'landmarks.json').read_text())
    views, origins, points = data['views'], marks['origins'], marks['points']
    validate({'origin': origins, 'end': marks['ends']}, views)
    validate(points, views)
    defs, scales = [], {}
    for view in LABEL:
        i = int(view in ('front', 'rear'))
        span = (marks['ends'][view][i]-origins[view][i]) * (-1 if i else 1)
        if span <= 0:
            raise ValueError(view)
        scales[view] = data['height_mm' if i else 'length_mm']/span
        x, y, w, h = views[view]
        png = base64.b64encode((crops / f"{view}.png").read_bytes()).decode()
        defs.append(f'<image id="{view}" x="{x}" y="{y}" width="{w}" height="{h}" '
                    f'href="data:image/png;base64,{png}"/>')
    if marks.get("elevation_scale") == "side":
        # A roof calibrated against itself cannot reveal a height error.
        for view in ("front", "rear"):
            scales[view] = scales["side"]
        for view in ("front", "side", "rear"):
            if view not in points.get("roof_peak", {}):
                raise ValueError(f"Falta la cota superior del techo en {view}")
            if origins[view][1] != origins["side"][1]:
                raise ValueError(f"Suelo desalineado en {view}")
    report = dict(dimensions=[data[k] for k in ('length_mm', 'width_mm', 'height_mm')],
                  errors={}, limits={})
    panels = ''.join(panel(*pair, views, scales, origins, points, report) for pair in PAIRS)
    if marks.get("elevation_scale") == "side":
        for key in ("front/side roof_peak", "side/rear roof_peak"):
            report["limits"][key] = scales["side"]
    def read_report(folder):
        return json.loads((folder/'residuals.json').read_text()) if folder else report

    assess(report, read_report(baseline), read_report(best))
    (crops/'residuals.json').write_text(json.dumps(report, indent=2))
    (root/'verification.html').write_text(HEADER + ''.join(defs) + '</defs></svg>' + panels + SCRIPT)


HEADER = """<!doctype html><meta charset="utf-8"><title>Verificación de vistas</title>
<style>
body{font:16px system-ui;color:#192637;margin:3% auto;max-width:1200px}
section{break-inside:avoid;border-top:1px solid #ccd4df;margin:3em 0}
section svg{max-height:65vh}section div{max-height:26vh;overflow:auto}section svg,table{width:100%}g{stroke:#d40016;stroke-width:6;fill:none;opacity:.72}
circle{fill:white}.gap{stroke:#005dd6;stroke-width:10}
table{border-collapse:collapse;font-variant-numeric:tabular-nums}
td,th{text-align:right;padding:.4em;border-bottom:1px solid #ddd}
:first-child:is(td,th){text-align:left}tbody tr{cursor:pointer}
tr:hover,tr:focus{background:#ffeadf}section.active g{opacity:.04}section.active g.on{opacity:1}
@media print{section div{max-height:none;overflow:visible}section{break-before:page}section.active g{opacity:.72}}
</style><h1>Verificación de vistas</h1>
<p>La guía roja proyecta el primer punto. El tramo azul muestra el desfase hasta el segundo.
Pasa el cursor por una fila o selecciónala con el teclado para aislar la guía.</p>
<p>Medidas en mm. Δ = segunda vista menos primera. Altura desde el suelo, longitud desde el morro,
anchura desde el centro hacia la derecha del coche. Frontal reflejado y planta con morro arriba
al comparar anchuras. La primera vista aparece arriba o a la izquierda.</p>
<svg width="0" height="0"><defs>"""
SCRIPT = """<script>
for(const section of document.querySelectorAll('section')){
 const guides=section.querySelectorAll('g')
 function select(i){
   section.classList.toggle('active',i>=0)
   guides.forEach((g,j)=>g.classList.toggle('on',i===j))
 }
 section.querySelectorAll('tbody tr').forEach((row,i)=>{
   row.onmouseenter=row.onfocus=()=>select(i)
   row.onmouseleave=row.onblur=()=>select(-1)
 })
}
</script>"""

if __name__ == '__main__':
    main(*map(Path, sys.argv[1:]))
