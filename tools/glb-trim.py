"""Copies a GLB keeping only the animation clips named, and drops the buffer data nothing uses.

    python3 tools/glb-trim.py in.glb out.glb clip [clip ...]

Kenney's mini characters carry some twenty clips each; the game poses them from a few. No
dependencies: the GLB's JSON is edited, then its binary chunk rebuilt from the buffer views still
referenced (by accessors, images or sparse accessors), each aligned to 4 bytes.
"""
import json
import struct
import sys


def main(src, dst, keep):
    b = open(src, 'rb').read()
    magic, version, _ = struct.unpack('<III', b[:12])
    assert magic == 0x46546C67, 'not a GLB'
    jl, jt = struct.unpack('<II', b[12:20])
    j = json.loads(b[20:20 + jl])
    rest = b[20 + jl:]
    bl, bt = struct.unpack('<II', rest[:8])
    binary = rest[8:8 + bl]

    j['animations'] = [a for a in j.get('animations', []) if a.get('name') in keep]
    used_acc = set()
    for a in j['animations']:
        for s in a['samplers']:
            used_acc.update([s['input'], s['output']])
    for m in j.get('meshes', []):
        for p in m['primitives']:
            used_acc.update(p['attributes'].values())
            if 'indices' in p:
                used_acc.add(p['indices'])
            for t in p.get('targets', []):
                used_acc.update(t.values())
    for s in j.get('skins', []):
        if 'inverseBindMatrices' in s:
            used_acc.add(s['inverseBindMatrices'])

    # renumber the accessors
    acc_map = {}
    accessors = []
    for i, a in enumerate(j.get('accessors', [])):
        if i in used_acc:
            acc_map[i] = len(accessors)
            accessors.append(a)
    j['accessors'] = accessors
    for a in j['animations']:
        for s in a['samplers']:
            s['input'] = acc_map[s['input']]
            s['output'] = acc_map[s['output']]
    for m in j.get('meshes', []):
        for p in m['primitives']:
            p['attributes'] = {k: acc_map[v] for k, v in p['attributes'].items()}
            if 'indices' in p:
                p['indices'] = acc_map[p['indices']]
            if 'targets' in p:
                p['targets'] = [{k: acc_map[v] for k, v in t.items()} for t in p['targets']]
    for s in j.get('skins', []):
        if 'inverseBindMatrices' in s:
            s['inverseBindMatrices'] = acc_map[s['inverseBindMatrices']]

    used_bv = set()
    for a in accessors:
        if 'bufferView' in a:
            used_bv.add(a['bufferView'])
        sp = a.get('sparse')
        if sp:
            used_bv.update([sp['indices']['bufferView'], sp['values']['bufferView']])
    for im in j.get('images', []):
        if 'bufferView' in im:
            used_bv.add(im['bufferView'])

    out = bytearray()
    bv_map = {}
    views = []
    for i, v in enumerate(j.get('bufferViews', [])):
        if i not in used_bv:
            continue
        while len(out) % 4:
            out.append(0)
        start = v.get('byteOffset', 0)
        data = binary[start:start + v['byteLength']]
        nv = dict(v)
        nv['byteOffset'] = len(out)
        out += data
        bv_map[i] = len(views)
        views.append(nv)
    while len(out) % 4:
        out.append(0)
    j['bufferViews'] = views
    for a in accessors:
        if 'bufferView' in a:
            a['bufferView'] = bv_map[a['bufferView']]
        sp = a.get('sparse')
        if sp:
            sp['indices']['bufferView'] = bv_map[sp['indices']['bufferView']]
            sp['values']['bufferView'] = bv_map[sp['values']['bufferView']]
    for im in j.get('images', []):
        if 'bufferView' in im:
            im['bufferView'] = bv_map[im['bufferView']]
    j['buffers'] = [{'byteLength': len(out)}]

    js = json.dumps(j, separators=(',', ':')).encode()
    while len(js) % 4:
        js += b' '
    total = 12 + 8 + len(js) + 8 + len(out)
    with open(dst, 'wb') as f:
        f.write(struct.pack('<III', magic, version, total))
        f.write(struct.pack('<II', len(js), 0x4E4F534A))
        f.write(js)
        f.write(struct.pack('<II', len(out), 0x004E4942))
        f.write(out)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], set(sys.argv[3:]))
