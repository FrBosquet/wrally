"""Mark the car paint in a GLB so the game can tint it at runtime.

  blender -b --python-exit-code 1 -P scripts/car_paint.py -- <models folder> [model.glb]

Blender's Python brings numpy. The build scripts and `npm run export-car` already run there and call `finish`.

`paint.json` in the models folder says which materials wear the paint:

  materials  {name: mask}   mask is a PNG beside the textures, white where the car colour goes.
                            true means the whole material, "auto" finds the paint by colour.
  color      the paint baked into the textures. Leave it out when they are neutral.
  neutral    true turns the baked colour of the "auto" textures into neutral grey.

Every painted material gets `extras.paint`, the linear colour that plain paint has in its texture. The game
divides by it and multiplies by the chosen colour. The mask travels in the red channel of the
metallic-roughness texture, which glTF leaves unused, so other viewers show the car as it is.
A `<material>_gap.png` beside the textures is white in the open gap of the seams. It goes in the blue channel, turned
round, and the game takes the shine out of those texels.
Running it again on a finished GLB changes nothing.
"""
import json, struct, subprocess, sys
from pathlib import Path
import numpy as np

PLAIN = 150        # grey of plain paint in a neutral texture, as in the drawings (build.PAINT)
lin = lambda c: np.where(np.asarray(c) <= .04045, np.asarray(c)/12.92, ((np.asarray(c)+.055)/1.055)**2.4)
srgb = lambda c: np.where(np.asarray(c) <= .0031308, np.asarray(c)*12.92, 1.055*np.maximum(np.asarray(c), 0)**(1/2.4)-.055)
LUMA = np.array([.2126, .7152, .0722])


def decode(data):
    w, h = struct.unpack('>II', data[16:24])
    raw = subprocess.run(['magick', 'png:-', '-depth', '8', 'rgba:-'], input=data, capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(h, w, 4)


def encode(px, alpha=True):
    h, w, _ = px.shape
    return subprocess.run(['magick', '-size', f'{w}x{h}', '-depth', '8', 'rgba:-', *([] if alpha else ['-alpha', 'off']), '-strip', '-define', f'png:color-type={6 if alpha else 2}', 'png:-'],
                          input=px.astype(np.uint8).tobytes(), capture_output=True, check=True).stdout


def find(px, paint):
    """How much of each texel is paint, from 0 to 1. A colourful paint is told from grey trim by its
    saturation and amount of colour, a pale one from dark trim by its brightness."""
    ramp = lambda k, lo, hi: np.clip((k-lo)/(hi-lo), 0, 1)
    c = px[..., :3]/255
    top, span = c.max(-1), np.ptp(c, -1)
    if np.ptp(paint)/paint.max() > .3:
        return ramp(span/np.maximum(top, 1/255), .3, .5)*ramp(span/np.ptp(paint), .16, .3)
    return ramp(top/paint.max(), .37, .57)


def neutral(px, mask, paint):
    """Paint as grey with the same brightness against plain paint, trim as it is."""
    c = px[..., :3]/255
    grey = np.clip(srgb((lin(c) @ LUMA)/(lin(paint) @ LUMA)*lin(PLAIN/255)), 0, 1)[..., None]
    out = px.copy()
    out[..., :3] = np.round(255*(c+(grey-c)*mask[..., None]))
    return out


def read(path):
    data = path.read_bytes()
    n = struct.unpack('<I', data[12:16])[0]
    doc, body = json.loads(data[20:20+n]), data[28+n:]
    views = [body[v.get('byteOffset', 0):v.get('byteOffset', 0)+v['byteLength']] for v in doc['bufferViews']]
    return doc, views


def write(path, doc, views):
    body = b''
    for v, b in zip(doc['bufferViews'], views):
        body += b'\0'*(-len(body) % 4)
        v['byteOffset'], v['byteLength'] = len(body), len(b)
        body += b
    body += b'\0'*(-len(body) % 4)
    doc['buffers'] = [{'byteLength': len(body)}]
    head = json.dumps(doc, separators=(',', ':')).encode()
    head += b' '*(-len(head) % 4)
    path.write_bytes(b'glTF'+struct.pack('<II', 2, 28+len(head)+len(body))+struct.pack('<I', len(head))+b'JSON'+head+struct.pack('<I', len(body))+b'BIN\0'+body)


def finish(folder, glb):
    """Mark the GLB of a car. A car without paint.json is left alone."""
    folder, glb = Path(folder).resolve(), Path(glb).resolve()
    if not (folder/'paint.json').exists():
        return
    spec = json.loads((folder/'paint.json').read_text())
    doc, views = read(glb)
    mats = {m['name']: m for m in doc['materials']}
    if missing := set(spec['materials'])-set(mats):
        raise SystemExit(f'{glb.name} has no material {", ".join(sorted(missing))}')
    if any('paint' in m.get('extras', {}) for m in mats.values()):
        return
    baked = np.array([int(spec['color'][i:i+2], 16)/255 for i in (1, 3, 5)]) if 'color' in spec else None
    grey = [float(lin(PLAIN/255))]*3
    masks, done = {}, {}

    def add(png, sampler):
        """One texture for each different mask."""
        if (png, sampler) not in masks:
            doc['bufferViews'].append({'buffer': 0})
            views.append(png)
            doc['images'].append({'bufferView': len(views)-1, 'mimeType': 'image/png', 'name': f'paint_mask_{len(masks)}'})
            doc['textures'].append({'sampler': sampler, 'source': len(doc['images'])-1})
            masks[png, sampler] = len(doc['textures'])-1
        return masks[png, sampler]

    for name, mask in spec['materials'].items():
        m = mats[name]
        pbr = m['pbrMetallicRoughness']
        plain = grey if baked is None or spec.get('neutral') else [float(x) for x in lin(baked)]
        t = pbr.get('baseColorTexture')
        cover = None
        if t is None:
            if plain != grey:
                plain = pbr['baseColorFactor'][:3]
            if baked is None or spec.get('neutral'):
                shade = np.array(pbr['baseColorFactor'][:3])
                if baked is not None:
                    shade = np.repeat(shade @ LUMA/(lin(baked) @ LUMA)*grey[0], 3)
                pbr['baseColorFactor'] = [*np.clip(shade, 0, 1).tolist(), 1]
        else:
            tex = doc['textures'][t['index']]
            view = doc['images'][tex['source']]['bufferView']
            if mask == 'auto':
                if view not in done:
                    px = decode(views[view])
                    done[view] = find(px, baked)
                    if spec.get('neutral'):
                        views[view] = encode(neutral(px, done[view], baked), px[..., 3].min() < 255)
                cover = done[view]
            elif mask is not True:
                cover = decode((folder/'textures'/mask).read_bytes())[..., 0]/255
            gap = folder/'textures'/f'{name}_gap.png'
            gap = decode(gap.read_bytes())[..., 0]/255 if gap.exists() else np.zeros(1)
            if cover is None and gap.max() > 0:
                cover = np.ones(gap.shape)
            if cover is not None and (cover.min() < 1 or gap.max() > 0):
                # green stays full, so the roughness factor keeps its value, and blue drops only in the seams
                px = np.full((*cover.shape, 4), 255, np.uint8)
                px[..., 0] = np.round(255*cover)
                px[..., 2] = np.round(255*(1-gap)) if gap.max() > 0 else 255
                pbr['metallicRoughnessTexture'] = {'index': add(encode(px, False), tex['sampler'])}
        m.setdefault('extras', {})['paint'] = plain
    write(glb, doc, views)


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:]
    finish(args[0], args[1] if len(args) > 1 else next(Path(args[0]).glob('*.glb')))
