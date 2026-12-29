"""Bake the local CityEngine 3WS into a self-contained glTF 2.0 campus model."""
from array import array
import base64
from collections import defaultdict
import gzip
import json
import math
from pathlib import Path
import struct
import sys

from pyproj import Transformer


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'data/refs-fjnu'
OUTPUT = ROOT / 'public/maps/campus'
DATA = ROOT / 'src/data'
BUILDING_LAYER = 'Shapes FujianNormalUniversitymodel'
TILE_METRES = 220


def decode(encoded, kind):
    result = array(kind)
    result.frombytes(base64.b64decode(encoded, validate=True))
    if sys.byteorder != 'little':
        result.byteswap()
    return result


def world_projection(meta):
    projection = Transformer.from_crs(32650, 4326, always_xy=True)
    pixel_span = 256 * (2 ** meta['z'])
    origin_x = meta['x0'] * 256 + meta['pxW'] / 2
    origin_y = meta['y0'] * 256 + meta['pxH'] / 2
    metres = meta['metersPerPixel']

    def project(east, north):
        lon, lat = projection.transform(east, north)
        pixel_x = (lon + 180) / 360 * pixel_span
        pixel_y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) * pixel_span / 2
        return (pixel_x - origin_x) * metres, (pixel_y - origin_y) * metres

    return project


def to_linear(channel):
    return channel / 12.92 if channel <= 0.04045 else ((channel + 0.055) / 1.055) ** 2.4


class Gltf:
    def __init__(self):
        self.payload = bytearray()
        self.doc = {
            'asset': {'version': '2.0', 'copyright': '2020 DaiShaoqing, MIT License'},
            'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [], 'materials': [],
            'images': [], 'samplers': [{'wrapS': 10497, 'wrapT': 10497, 'minFilter': 9987, 'magFilter': 9729}],
            'textures': [], 'accessors': [], 'bufferViews': [],
        }

    def add(self, key, value):
        target = self.doc[key]
        target.append(value)
        return len(target) - 1

    def view(self, data, target=None):
        self.payload.extend(b'\0' * (-len(self.payload) % 4))
        value = {'buffer': 0, 'byteOffset': len(self.payload), 'byteLength': len(data)}
        if target is not None:
            value['target'] = target
        self.payload.extend(data)
        return self.add('bufferViews', value)

    def accessor(self, items, kind, size, target, bounds=False):
        values = array('f' if kind == 5126 else 'I', items)
        if sys.byteorder != 'little':
            values.byteswap()
        entry = {
            'bufferView': self.view(values.tobytes(), target), 'componentType': kind,
            'count': len(items) // size, 'type': {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3'}[size],
        }
        if bounds:
            entry['min'] = [min(values[i::size]) for i in range(size)]
            entry['max'] = [max(values[i::size]) for i in range(size)]
        return self.add('accessors', entry)

    def write(self, path):
        self.payload.extend(b'\0' * (-len(self.payload) % 4))
        self.doc['buffers'] = [{'byteLength': len(self.payload)}]
        metadata = json.dumps(self.doc, ensure_ascii=False, separators=(',', ':')).encode()
        metadata += b' ' * (-len(metadata) % 4)
        with path.open('wb') as output:
            output.write(struct.pack('<4sII', b'glTF', 2, 28 + len(metadata) + len(self.payload)))
            output.write(struct.pack('<I4s', len(metadata), b'JSON'))
            output.write(metadata)
            output.write(struct.pack('<I4s', len(self.payload), b'BIN\0'))
            output.write(self.payload)


def bounds(rings):
    points = [point for ring in rings for point in ring]
    return min(p[0] for p in points), min(p[1] for p in points), max(p[0] for p in points), max(p[1] for p in points)


def overlap(a, b):
    common = max(0, min(a[2], b[2]) - max(a[0], b[0])) * max(0, min(a[3], b[3]) - max(a[1], b[1]))
    area = lambda c: (c[2] - c[0]) * (c[3] - c[1])
    return common / max(1, area(a) + area(b) - common)


def add_geometry(batch, source, origin, project, east_axis, south_axis):
    positions, normals, uvs, indices = batch
    attributes = source['vertexAttr']
    raw_position = decode(attributes['position']['data'], 'f')
    raw_normal = decode(attributes['normal']['data'], 'f')
    raw_uv = decode(attributes['uv0']['data'], 'f') if 'uv0' in attributes else []
    world_positions = []
    for i in range(0, len(raw_position), 3):
        x, y, z = raw_position[i:i + 3]
        wx, wz = project(origin[0] + x, -origin[2] - z)
        world_positions.append((wx, y + origin[1], wz))
    keys = {}
    for faces in source['faces']:
        if faces['type'] != 'triangle':
            raise ValueError(f"Unexpected face type {faces['type']}")
        streams = {key: decode(value, 'I') for key, value in faces['indices'].items()}
        for i, position in enumerate(streams['position']):
            normal = streams['normal'][i]
            uv = streams['uv0'][i] if 'uv0' in streams else -1
            key = position, normal, uv
            if key not in keys:
                keys[key] = len(positions) // 3
                positions.extend(world_positions[position])
                x, y, z = raw_normal[normal * 3:normal * 3 + 3]
                nx = x * east_axis[0] + z * south_axis[0]
                nz = x * east_axis[1] + z * south_axis[1]
                length = math.sqrt(nx * nx + y * y + nz * nz) or 1
                normals.extend((nx / length, y / length, nz / length))
                uvs.extend((raw_uv[uv * 2], 1 - raw_uv[uv * 2 + 1]) if uv >= 0 else (0, 0))
            indices.append(keys[key])


def build():
    meta = json.loads((DATA / 'satellite.json').read_text(encoding='utf-8'))
    footprints = json.loads((DATA / 'campus.json').read_text(encoding='utf-8'))['buildings']
    footprint_bounds = [bounds(b['pts']) for b in footprints]
    project = world_projection(meta)
    with gzip.open(SOURCE / '3dmodel/SmartSchool.3ws', 'rt', encoding='utf-8') as source:
        scene = json.load(source)
    assert scene['metadata']['spatialReference']['wkid'] == '32650'
    gltf = Gltf()
    materials = {}
    textures = {}
    batches = defaultdict(lambda: ([], [], [], []))
    replacements = set()

    def get_material(source_key, building):
        source = scene['materials'][source_key]['params']
        tex = source.get('map')
        hexi_office = building == '协和行政楼' and tex == 'tex_mainofficebuilding2'
        key = source_key, hexi_office
        if key in materials:
            return materials[key]
        color = [to_linear(c) for c in source['color']]
        if hexi_office:
            color = [0.61, 0.53, 0.48]
        pbr = {'baseColorFactor': [*color, 1], 'roughnessFactor': 0.86, 'metallicFactor': 0}
        if tex:
            if tex not in textures:
                uri = scene['textures'][tex]['params']['uri']
                prefix, data = uri.split(',', 1)
                mime = {'data:image/jpeg;base64': 'image/jpeg', 'data:image/png;base64': 'image/png'}[prefix]
                image = gltf.add('images', {'bufferView': gltf.view(base64.b64decode(data, validate=True)), 'mimeType': mime, 'name': tex})
                textures[tex] = gltf.add('textures', {'source': image, 'sampler': 0})
            pbr['baseColorTexture'] = {'index': textures[tex]}
        material = {'name': tex or source_key, 'pbrMetallicRoughness': pbr}
        if tex and (tex in ('tex_KejiBuildingwall', 'tex_lab', 'tex_librarycelewall') or 'wall' in tex.lower()):
            material['emissiveFactor'] = [0.24, 0.20, 0.15]
            material['emissiveTexture'] = pbr['baseColorTexture']
        materials[key] = gltf.add('materials', material)
        return materials[key]

    for obj in scene['objects'].values():
        item = obj['params']
        layer = item.get('layer')
        if layer != BUILDING_LAYER or 'geometries' not in item:
            continue
        low, high = item['extent']
        if high[1] < 2:
            continue
        corners = [project(x, -z) for x in (low[0], high[0]) for z in (low[2], high[2])]
        outline = bounds([corners])
        name = item['attributes'].get('Name') or item['attributes'].get('SName') or ''
        matches = [(overlap(outline, footprint_bounds[i]), i) for i, b in enumerate(footprints) if b['n'] == name]
        score, index = max(matches, default=(0, -1))
        if score < 0.72 or index in replacements:
            continue
        replacements.add(index)
        origin = [a + b for a, b in zip(scene['layers'][layer]['params']['translation'], item['translation'])]
        x, z = project(origin[0], -origin[2])
        east = project(origin[0] + 1, -origin[2])
        south = project(origin[0], -origin[2] - 1)
        east_axis = east[0] - x, east[1] - z
        south_axis = south[0] - x, south[1] - z
        tile = math.floor(x / TILE_METRES), math.floor(z / TILE_METRES)
        for ref in item['geometries']:
            asset = scene['geometries'][ref['geometry']]['params']
            material = get_material(ref['materials'][0], name)
            add_geometry(batches[tile, material], asset, origin, project, east_axis, south_axis)

    tiles = defaultdict(list)
    for (tile, material), (position, normal, uv, index) in batches.items():
        tiles[tile].append({
            'attributes': {'POSITION': gltf.accessor(position, 5126, 3, 34962, bounds=True),
                           'NORMAL': gltf.accessor(normal, 5126, 3, 34962),
                           'TEXCOORD_0': gltf.accessor(uv, 5126, 2, 34962)},
            'indices': gltf.accessor(index, 5125, 1, 34963),
            'material': material,
        })
    for tile, primitives in tiles.items():
        mesh = gltf.add('meshes', {'primitives': primitives})
        node = gltf.add('nodes', {'mesh': mesh, 'name': f'Campus {tile[0]} {tile[1]}'})
        gltf.doc['scenes'][0]['nodes'].append(node)
    gltf.write(OUTPUT / 'buildings.glb')
    (DATA / 'campus-mesh.json').write_text(json.dumps(sorted(replacements)) + '\n', encoding='utf-8')
    (OUTPUT / 'buildings.LICENSE.txt').write_bytes((SOURCE / 'LICENSE').read_bytes())
    print(f'{len(replacements)}/{len(footprints)} matching footprints, {len(tiles)} tiles, {len(batches)} batches, {len(gltf.payload):,} bytes')


if __name__ == '__main__':
    build()
