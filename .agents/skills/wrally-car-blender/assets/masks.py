"""Preserve opaque sorting and binary wheel openings on Blender GLB export."""
import json
import struct


def apply_masks(data, names):
    if not names:
        return data
    end = 20 + int.from_bytes(data[12:16], 'little')
    doc = json.loads(data[20:end])
    pending = set(names)
    for material in doc['materials']:
        if material['name'] in pending:
            assert 'baseColorTexture' in material['pbrMetallicRoughness']
            material.update(alphaMode='MASK', alphaCutoff=.5)
            pending.remove(material['name'])
    assert not pending, ('Missing masked materials', pending)
    blob = json.dumps(doc, separators=(',', ':')).encode()
    blob += b' '*(-len(blob) % 4)
    header = struct.pack('<II', 20+len(blob)+len(data)-end, len(blob))
    return data[:8]+header+b'JSON'+blob+data[end:]
