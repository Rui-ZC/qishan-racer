"""Package the locally staged Khronos Car Concept as a smaller exterior-only GLB."""
import json
from pathlib import Path
import re
import struct


ROOT = Path(__file__).resolve().parents[1]
STAGING = ROOT / '.tmp/car-concept'
OUTPUT = ROOT / 'public/models'


def build():
    doc = json.loads((ROOT / '.tmp/carconcept-probe.gltf').read_text(encoding='utf-8'))
    assert doc['asset']['version'] == '2.0' and len(doc['buffers']) == 1
    data = (STAGING / 'CarConcept.data.bin').read_bytes()
    assert len(data) == doc['buffers'][0]['byteLength']
    payload = bytearray()
    tables = {name: [] for name in ('nodes', 'meshes', 'materials', 'textures', 'images', 'accessors', 'bufferViews')}
    kept = {name: {} for name in tables}

    def view(blob, details):
        payload.extend(b'\0' * (-len(payload) % 4))
        value = {**details, 'buffer': 0, 'byteOffset': len(payload), 'byteLength': len(blob)}
        payload.extend(blob)
        tables['bufferViews'].append(value)
        return len(tables['bufferViews']) - 1

    def copy(table, index):
        if index in kept[table]:
            return kept[table][index]
        value = doc[table][index].copy()
        if table == 'nodes':
            if 'children' in value:
                children = [copy('nodes', i) for i in value['children'] if keep(doc['nodes'][i]['name'] if 'name' in doc['nodes'][i] else '')]
                if children:
                    value['children'] = children
                else:
                    value.pop('children')
            if 'mesh' in value:
                value['mesh'] = copy('meshes', value['mesh'])
        elif table == 'meshes':
            value['primitives'] = [
                {'attributes': {key: copy('accessors', i) for key, i in primitive['attributes'].items() if key != 'TEXCOORD_1'},
                 'indices': copy('accessors', primitive['indices']),
                 'material': copy('materials', primitive['material'])}
                for primitive in value['primitives']
            ]
        elif table == 'materials':
            pbr = value['pbrMetallicRoughness'].copy()
            value['pbrMetallicRoughness'] = pbr
            value.pop('occlusionTexture', None)
            if value.get('name') == 'Glass':
                value['extensions'] = {'KHR_materials_clearcoat': {'clearcoatFactor': 0.9}}
                pbr.update(baseColorFactor=[0.018, 0.026, 0.034, 1], roughnessFactor=0.16, metallicFactor=0.55)
            if value.get('name', '').startswith('Rim'):
                value.pop('emissiveTexture', None)
                value.pop('emissiveFactor', None)
            for container in (value, pbr):
                for key in ('baseColorTexture', 'normalTexture', 'metallicRoughnessTexture', 'emissiveTexture'):
                    if key in container:
                        info = container[key]
                        container[key] = {**info, 'index': copy('textures', info['index'])}
        elif table == 'textures':
            value['source'] = copy('images', value['source'])
        elif table == 'images':
            uri = value.pop('uri')
            if not re.fullmatch(r'[A-Za-z0-9_]+\.png', uri):
                raise ValueError(f'Unexpected image name: {uri}')
            image = (STAGING / uri).read_bytes()
            if not image.startswith(b'\x89PNG\r\n\x1a\n'):
                raise ValueError(f'Unexpected image content: {uri}')
            value.update(bufferView=view(image, {}), mimeType='image/png')
        elif table == 'accessors':
            value['bufferView'] = copy('bufferViews', value['bufferView'])
        elif table == 'bufferViews':
            offset = value.get('byteOffset', 0)
            i = view(data[offset:offset + value['byteLength']], value)
            kept[table][index] = i
            return i
        tables[table].append(value)
        kept[table][index] = len(tables[table]) - 1
        return kept[table][index]

    def keep(name):
        return not name.startswith(('Interior', 'Engine', 'Axles', 'License Plate', 'BodyHoodInterior'))

    root = copy('nodes', doc['scenes'][0]['nodes'][0])
    payload.extend(b'\0' * (-len(payload) % 4))
    result = {
        'asset': {'version': '2.0', 'copyright': doc['asset']['copyright']},
        'scene': 0, 'scenes': [{'nodes': [root]}], **tables,
        'samplers': doc['samplers'], 'buffers': [{'byteLength': len(payload)}],
        'extensionsUsed': ['KHR_materials_clearcoat', 'KHR_materials_emissive_strength', 'KHR_texture_transform'],
    }
    js = json.dumps(result, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    OUTPUT.mkdir(exist_ok=True)
    with (OUTPUT / 'concept-electric.glb').open('wb') as file:
        file.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(payload)))
        file.write(struct.pack('<I4s', len(js), b'JSON'))
        file.write(js)
        file.write(struct.pack('<I4s', len(payload), b'BIN\0'))
        file.write(payload)
    print(f'{len(tables["meshes"])} meshes, {len(payload):,} bytes')


if __name__ == '__main__':
    build()
