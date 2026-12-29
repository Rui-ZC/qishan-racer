"""Export road, plaza, shoreline and sports surfaces from the MIT CityEngine scene."""
import base64
from collections import Counter, defaultdict
import gzip
import json
import math

from PIL import Image, ImageDraw

from build_campus_mesh import BUILDING_LAYER, DATA, OUTPUT, SOURCE, Gltf, add_geometry, world_projection


SURFACES = {'公路': 'road', '主干道': 'avenue', '次级道路及广场': 'path', '水体': 'water', '体育设施': 'sports'}
HEIGHTS = {'avenue': -0.035, 'road': -0.041, 'path': -0.062, 'water': -0.025, 'sports': -0.044}
MATERIALS = {
    'avenue': [0.19, 0.194, 0.18, 1],
    'road': [0.135, 0.147, 0.145, 1],
    'path': [0.32, 0.29, 0.24, 1],
    'hexi-paving': [0.32, 0.21, 0.17, 1],
    'water': [0.045, 0.105, 0.088, 1],
    'sports': [0.29, 0.34, 0.24, 1],
}
ROAD_MASK_SCALE = 2
ROAD_MASK_ORIGIN = 1600


def track_sections(mask, pts):
    """Find both edges along the track's cross section using road polygons only."""
    samples = []
    for i, (x, z) in enumerate(pts):
        ax, az = pts[i - 1]
        bx, bz = pts[(i + 1) % len(pts)]
        distance = math.hypot(bx - ax, bz - az)
        if distance < 0.1:
            samples.append(None)
            continue
        nx = (bz - az) / distance
        nz = (ax - bx) / distance

        def paved(offset):
            point = (round((x + offset * nx + ROAD_MASK_ORIGIN) * ROAD_MASK_SCALE),
                     round((z + offset * nz + ROAD_MASK_ORIGIN) * ROAD_MASK_SCALE))
            return bool(mask.getpixel(point))

        # Require the centre and both sides of the driving line to be on the surveyed road.
        if not all(paved(j) for j in (-2, -1, 0, 1, 2)):
            samples.append(None)
            continue
        left, right = 0, 0
        for j in range(1, 37):
            if not paved(-j / 2):
                break
            left = j / 2
        for j in range(1, 37):
            if not paved(j / 2):
                break
            right = j / 2
        samples.append([left, right] if 5 <= left + right <= 22 and min(left, right) >= 2.5 else None)
    return samples


def width_profile(samples, fallback):
    # A short stretch of overlapping polygons usually indicates a crossing or junction.
    # Require nearby evidence before applying a width and blend across gaps.
    count = len(samples)
    result = []
    for i in range(count):
        window = [samples[(i + offset) % count] for offset in range(-5, 6)]
        observed = sorted(sum(pair) for pair in window if pair)
        extent = (observed[len(observed) // 2] if len(observed) >= 5 else fallback)
        extent = min(16, max(7.5, extent))
        confidence = min(1, len(observed) / 8)
        result.append(fallback * (1 - confidence) + extent * confidence)
    return [
        round(sum(result[(i + j) % count] for j in range(-5, 6)) / 11, 1)
        for i in range(count)
    ]


def mesh_surfaces(scene, project):
    batches = defaultdict(lambda: ([], [], [], []))
    count = Counter()
    mask = Image.new('1', (ROAD_MASK_ORIGIN * ROAD_MASK_SCALE * 2,) * 2)
    draw = ImageDraw.Draw(mask)
    layer = scene['layers'][BUILDING_LAYER]['params']['translation']
    for obj in scene['objects'].values():
        item = obj['params']
        category = SURFACES.get(item.get('attributes', {}).get('Type'))
        if not category or item.get('layer') != BUILDING_LAYER or 'geometries' not in item:
            continue
        if item['extent'][1][1] > 0.12:
            continue
        count[category] += 1
        origin = [a + b for a, b in zip(layer, item['translation'])]
        x, z = project(origin[0], -origin[2])
        east = project(origin[0] + 1, -origin[2])
        south = project(origin[0], -origin[2] - 1)
        east_axis, south_axis = (east[0] - x, east[1] - z), (south[0] - x, south[1] - z)
        tile = math.floor(x / 300), math.floor(z / 300)
        for ref in item['geometries']:
            source = scene['geometries'][ref['geometry']]['params']
            material = scene['materials'][ref['materials'][0]]['params'].get('map')
            key = category if category != 'sports' else f'sports-{material or "base"}'
            # The school's waterfront panorama shows the smaller footpaths in red paving.
            if category == 'path' and -780 < x < -420 and 632 < z < 925:
                bounds = item['extent']
                metres = (bounds[1][0] - bounds[0][0], bounds[1][2] - bounds[0][2])
                if min(metres) < 38:
                    key = 'hexi-paving'
            batch = batches[tile, key]
            start_vertex = len(batch[0]) // 3
            start_index = len(batch[3])
            add_geometry(batch, source, origin, project, east_axis, south_axis)
            position, normal, uv, index = batch
            for i in range(start_vertex, len(position) // 3):
                position[i * 3 + 1] = HEIGHTS[category]
                if category in ('road', 'avenue', 'path', 'water'):
                    tile_size = {'road': 9, 'avenue': 9, 'path': 2.6, 'water': 43}[category]
                    uv[i * 2] = position[i * 3] / tile_size
                    uv[i * 2 + 1] = position[i * 3 + 2] / tile_size
            if category in ('road', 'avenue'):
                for i in range(start_index, len(index), 3):
                    draw.polygon([
                        (round((position[v * 3] + ROAD_MASK_ORIGIN) * ROAD_MASK_SCALE),
                         round((position[v * 3 + 2] + ROAD_MASK_ORIGIN) * ROAD_MASK_SCALE))
                        for v in index[i:i + 3]
                    ], fill=1)
    return batches, count, mask


def write_glb(scene, batches, output):
    gltf = Gltf()
    materials = {}
    tiles = defaultdict(list)
    for (tile, material), (position, normal, uv, indices) in batches.items():
        category, _, name = material.partition('-') if material.startswith('sports-') else (material, '', '')
        if material not in materials:
            pbr = {'baseColorFactor': MATERIALS[category], 'roughnessFactor': 0.92, 'metallicFactor': 0}
            texture = scene['textures'].get(name, {}).get('params', {}).get('uri')
            if texture and texture.startswith('data:image/jpeg;base64,'):
                data = base64.b64decode(texture.split(',', 1)[1], validate=True)
                img = gltf.add('images', {'bufferView': gltf.view(data), 'mimeType': 'image/jpeg'})
                tex = gltf.add('textures', {'source': img, 'sampler': 0})
                pbr['baseColorTexture'] = {'index': tex}
                pbr['baseColorFactor'] = [0.79, 0.77, 0.72, 1]
            materials[material] = gltf.add('materials', {'name': material, 'pbrMetallicRoughness': pbr, 'doubleSided': True})
        tiles[tile].append({
            'attributes': {'POSITION': gltf.accessor(position, 5126, 3, 34962, bounds=True),
                           'NORMAL': gltf.accessor(normal, 5126, 3, 34962),
                           'TEXCOORD_0': gltf.accessor(uv, 5126, 2, 34962)},
            'indices': gltf.accessor(indices, 5125, 1, 34963),
            'material': materials[material],
        })
    for tile, primitives in tiles.items():
        mesh = gltf.add('meshes', {'primitives': primitives})
        node = gltf.add('nodes', {'mesh': mesh, 'name': f'Surface {tile[0]} {tile[1]}'})
        gltf.doc['scenes'][0]['nodes'].append(node)
    gltf.write(output)


def build():
    meta = json.loads((DATA / 'satellite.json').read_text(encoding='utf-8'))
    track = json.loads((DATA / 'track.json').read_text(encoding='utf-8'))
    with gzip.open(SOURCE / '3dmodel/SmartSchool.3ws', 'rt', encoding='utf-8') as file:
        scene = json.load(file)
    batches, count, mask = mesh_surfaces(scene, world_projection(meta))
    samples = track_sections(mask, track['pts'])
    profile = width_profile(samples, track['width'])
    evidence = sum(s is not None for s in samples)
    data = {'widths': profile, 'surveyed': evidence, 'total': len(samples), 'range': [min(profile), max(profile)]}
    (DATA / 'campus-road-profile.json').write_text(json.dumps(data, separators=(',', ':')) + '\n', encoding='utf-8')
    output = OUTPUT / 'surfaces.glb'
    write_glb(scene, batches, output)
    print(dict(count), f'{evidence}/{len(samples)} reliable road sections, widths {min(profile)}–{max(profile)} m')
    print(f'{len(batches)} surface batches, {output.stat().st_size:,} bytes')


if __name__ == '__main__':
    build()
