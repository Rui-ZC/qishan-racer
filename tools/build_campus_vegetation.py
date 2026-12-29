"""Find likely tree crowns in the local orthophoto and reject mapped structures."""
import json
import math
from pathlib import Path
import random

from PIL import Image, ImageFilter


ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'src/data'


def inside(x, z, ring):
    found = False
    for (a, b), (c, d) in zip(ring, ring[1:] + ring[:1]):
        if (b > z) != (d > z) and x < (c - a) * (z - b) / (d - b) + a:
            found = not found
    return found


def build():
    geo = json.loads((DATA / 'campus.json').read_text(encoding='utf-8'))
    track = json.loads((DATA / 'track.json').read_text(encoding='utf-8'))
    meta = json.loads((DATA / 'satellite.json').read_text(encoding='utf-8'))
    image = Image.open(ROOT / 'public/maps/campus/satellite.jpg').convert('RGB').filter(ImageFilter.BoxBlur(2))
    world_w = meta['pxW'] * meta['metersPerPixel']
    world_h = meta['pxH'] * meta['metersPerPixel']
    exclusions = [
        (min(p[0] for p in ring), min(p[1] for p in ring),
         max(p[0] for p in ring), max(p[1] for p in ring), ring)
        for kind in ('buildings', 'water', 'sports', 'roads')
        for record in geo[kind]
        for ring in record['pts'] if len(ring) > 2
    ]
    position = []
    rng = random.Random(2026)
    for grid_z in range(-1090, 1100, 9):
        for grid_x in range(-875, 880, 9):
            x = grid_x + rng.uniform(-3.3, 3.3)
            z = grid_z + rng.uniform(-3.3, 3.3)
            r, g, b = image.getpixel((round((x / world_w + 0.5) * image.width), round((z / world_h + 0.5) * image.height)))
            if not (43 < g < 166 and g > r * 1.075 and g > b * 1.24 and r < 142):
                continue
            road_distance = min((x - px) ** 2 + (z - pz) ** 2 for px, pz in track['pts'][::3])
            if road_distance < 12.5 ** 2 or road_distance > 350 ** 2:
                continue
            if any(lo_x < x < hi_x and lo_z < z < hi_z and inside(x, z, ring)
                   for lo_x, lo_z, hi_x, hi_z, ring in exclusions):
                continue
            scale = min(1.7, max(0.82, 1.23 + (g - r) / 80 + rng.uniform(-0.19, 0.23)))
            position.append([round(x, 1), round(z, 1), round(scale, 2)])
    print(f'{len(position)} vegetation candidates')
    (DATA / 'campus-trees.json').write_text(json.dumps(position, separators=(',', ':')) + '\n', encoding='utf-8')


if __name__ == '__main__':
    build()
