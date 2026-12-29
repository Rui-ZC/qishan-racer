"""Sample the local, cached Mapzen Terrarium tiles into the campus elevation grid."""
import json
import math
from pathlib import Path
import struct

from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
ZOOM = 12
CELL_COUNT = 144
RADIUS = 9000


def build():
    public = ROOT / 'public/maps/campus'
    meta = json.loads((ROOT / 'src/data/satellite.json').read_text(encoding='utf-8'))
    scale = 2 ** (meta['z'] - ZOOM)
    origin_x = (meta['x0'] * 256 + meta['pxW'] / 2) / scale
    origin_y = (meta['y0'] * 256 + meta['pxH'] / 2) / scale
    metres_per_pixel = meta['metersPerPixel'] * scale
    tiles = {}

    def height(px, py):
        tile = px // 256, py // 256
        if tile not in tiles:
            path = ROOT / '.tmp' / f'terrain-{tile[0]}-{tile[1]}.png'
            with Image.open(path) as image:
                tiles[tile] = image.convert('RGB')
        r, g, b = tiles[tile].getpixel((px % 256, py % 256))
        return r * 256 + g + b / 256 - 32768

    def sample(x, z):
        x = origin_x + x / metres_per_pixel
        z = origin_y + z / metres_per_pixel
        px, pz = math.floor(x), math.floor(z)
        dx, dz = x - px, z - pz
        a = (1 - dx) * height(px, pz) + dx * height(px + 1, pz)
        b = (1 - dx) * height(px, pz + 1) + dx * height(px + 1, pz + 1)
        return (1 - dz) * a + dz * b

    samples = []
    baseline = sample(0, 0)
    for row in range(CELL_COUNT + 1):
        for column in range(CELL_COUNT + 1):
            x = RADIUS * (column * 2 / CELL_COUNT - 1)
            z = RADIUS * (row * 2 / CELL_COUNT - 1)
            samples.append(round((sample(x, z) - baseline) * 10))
    (public / 'terrain.bin').write_bytes(struct.pack(f'<{len(samples)}h', *samples))
    (ROOT / 'src/data/campus-terrain.json').write_text(
        json.dumps({'extent': RADIUS, 'segments': CELL_COUNT, 'unitsPerMetre': 10}) + '\n',
        encoding='utf-8',
    )
    print(f'{len(samples)} terrain samples with baseline {baseline:.1f} m over tiles {sorted(tiles)}')


if __name__ == '__main__':
    build()
