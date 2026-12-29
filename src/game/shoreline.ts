import * as THREE from 'three';

type Point = [x: number, z: number];

export function makeStoneShore(ring: Point[]) {
  const points: THREE.Vector3[] = [];
  const index: number[] = [];
  const uvs: number[] = [];
  const vectors = ring.map(([x, z]) => new THREE.Vector2(x, z));
  const direction = THREE.ShapeUtils.isClockWise(vectors) ? 1 : -1;
  const edgeNormal = (a: THREE.Vector2, b: THREE.Vector2) =>
    new THREE.Vector2(a.y - b.y, b.x - a.x).normalize().multiplyScalar(direction);
  let distance = 0;
  for (let i = 0; i <= vectors.length; i++) {
    const j = i % vectors.length;
    const center = vectors[j];
    const previous = vectors[(j + vectors.length - 1) % vectors.length];
    const next = vectors[(j + 1) % vectors.length];
    const normal = edgeNormal(center, next);
    const outward = edgeNormal(previous, center).add(normal).normalize();
    const miter = 1 / Math.max(0.55, outward.dot(normal));
    if (i) distance += center.distanceTo(previous);
    for (const [offset, height] of [[-0.18, -0.02], [0.02, 0.072], [0.83, 0.077]]) {
      points.push(new THREE.Vector3(center.x + outward.x * offset * miter, height, center.y + outward.y * offset * miter));
      uvs.push(distance / 2.4, offset / 1.1 + 0.18);
    }
    if (!i) continue;
    const base = (i - 1) * 3;
    for (let j = 0; j < 2; j++) {
      const at = base + j;
      index.push(at, at + 1, at + 3, at + 1, at + 4, at + 3);
    }
  }
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
