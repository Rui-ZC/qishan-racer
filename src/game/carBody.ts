import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CarSpec } from '../data/cars';

type Section = [z: number, width: number, top: number, shoulder: number, base: number];

const gt: Section[] = [
  [-2.27, 0.77, 0.65, 0.51, 0.22], [-2.1, 0.92, 0.7, 0.58, 0.19],
  [-1.34, 1, 0.82, 0.66, 0.19], [-0.62, 0.91, 0.79, 0.64, 0.19],
  [0.28, 0.94, 0.78, 0.63, 0.19], [1.32, 0.99, 0.74, 0.62, 0.19],
  [1.95, 0.91, 0.58, 0.49, 0.18], [2.26, 0.72, 0.46, 0.37, 0.21],
];
const rs: Section[] = [
  [-2.04, 0.83, 0.93, 0.76, 0.29], [-1.88, 0.93, 0.99, 0.77, 0.26],
  [-1.28, 1.01, 0.99, 0.78, 0.25], [-0.55, 0.92, 0.95, 0.78, 0.24],
  [0.48, 0.92, 0.93, 0.75, 0.24], [1.29, 1, 0.88, 0.72, 0.25],
  [1.85, 0.92, 0.77, 0.61, 0.28], [2.06, 0.79, 0.65, 0.51, 0.29],
];

function sampleSections(sections: Section[]) {
  const result: Section[] = [];
  for (let i = 0; i < sections.length - 1; i++) {
    const a = sections[Math.max(0, i - 1)];
    const b = sections[i];
    const c = sections[i + 1];
    const d = sections[Math.min(sections.length - 1, i + 2)];
    for (let k = 0; k < 10; k++) {
      const t = k / 10;
      const values = b.map((v, j) => {
        if (j === 0) return THREE.MathUtils.lerp(v, c[j], t);
        const slope0 = (c[j] - a[j]) * 0.49;
        const slope1 = (d[j] - v) * 0.49;
        return v + t * (slope0 + t * (3 * (c[j] - v) - 2 * slope0 - slope1
          + t * (2 * (v - c[j]) + slope0 + slope1)));
      });
      result.push(values as Section);
    }
  }
  result.push(sections[sections.length - 1]);
  return result;
}

function loft(sections: Section[], wheelbase: number, tireRadius: number) {
  const positions: number[] = [];
  const indices: number[] = [];
  const spans = 24;
  const rings = sampleSections(sections);
  for (const [z, width, top, shoulder, sill] of rings) {
    const archDistance = Math.abs(Math.abs(z) - wheelbase / 2);
    const radius = tireRadius + 0.084;
    const arch = Math.sqrt(Math.max(0, radius * radius - archDistance * archDistance));
    const floor = Math.max(sill, tireRadius + arch - 0.075);
    for (let i = 0; i <= spans; i++) {
      const a = Math.PI * i / spans;
      const x = Math.cos(a);
      const y = Math.sin(a);
      const edgeX = width * x * (0.91 + 0.35 * y * (1 - y));
      const edgeY = y < 0.50
        ? THREE.MathUtils.lerp(floor, shoulder, y / 0.5)
        : THREE.MathUtils.lerp(shoulder, top, 1 - ((1 - y) * 2) ** 1.65);
      positions.push(edgeX, edgeY, z);
    }
  }
  const stride = spans + 1;
  for (let j = 0; j < rings.length - 1; j++) {
    for (let i = 0; i < spans; i++) {
      const a = j * stride + i;
      indices.push(a, a + 1, a + stride, a + 1, a + stride + 1, a + stride);
    }
  }
  for (const end of [0, rings.length - 1]) {
    const first = end * stride;
    const last = first + spans;
    const j = positions.length / 3;
    positions.push(0, (positions[first * 3 + 1] + positions[last * 3 + 1]) / 2, rings[end][0]);
    for (let i = first; i < last; i++) {
      if (end === 0) indices.push(j, i + 1, i);
      else indices.push(j, i, i + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function strip(points: [number, number, number][], width: number, vertical: boolean) {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const [i, [x, y, z]] of points.entries()) {
    positions.push(x, y, z, x, y + (vertical ? width : 0), z + (vertical ? 0 : width));
    const j = i * 2;
    if (i > 0) indices.push(j - 2, j - 1, j, j, j - 1, j + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function makeCarBody(spec: CarSpec, wheelbase: number, tireRadius: number) {
  const body = new THREE.Group();
  const rally = spec.body === 'rally';
  const hyper = spec.body === 'hyper';
  const roadBody = hyper ? gt.map(([z, w, top, side, base]): Section => [z * 1.04, w * 1.02, top - 0.025, side, base]) : gt;
  const shell = rally ? rs : roadBody;
  const paint = new THREE.MeshPhysicalMaterial({
    color: spec.paint, metalness: 0.58, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.12,
    envMapIntensity: 1.42, side: THREE.DoubleSide,
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x141718, metalness: 0.32, roughness: 0.45, side: THREE.DoubleSide });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x263e50, metalness: 0.52, roughness: 0.20, clearcoat: 1, clearcoatRoughness: 0.13,
    envMapIntensity: 1.32, side: THREE.DoubleSide,
  });
  const lighting = new THREE.MeshStandardMaterial({ color: 0xe7f5ff, emissive: 0xd4e7ff, emissiveIntensity: 1.65, side: THREE.DoubleSide });
  const brakeLights = new THREE.MeshStandardMaterial({ color: 0x7d121a, emissive: 0xf22529, emissiveIntensity: 0.7, side: THREE.DoubleSide });
  const patches = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const add = (mask: THREE.Material, geo: THREE.BufferGeometry) => {
    const list = patches.get(mask) ?? [];
    list.push(geo);
    patches.set(mask, list);
  };
  const box = (mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(mat, new THREE.BoxGeometry(w, h, d).deleteAttribute('uv').translate(x, y, z));
  add(paint, loft(shell, wheelbase, tireRadius));

  const cabin: Section[] = rally
    ? [[-1.79, 0.73, 1.1, 1, 0.92], [-1.44, 0.79, 1.43, 1.32, 0.94], [-0.83, 0.79, 1.52, 1.39, 0.92],
      [0.16, 0.79, 1.51, 1.37, 0.92], [0.53, 0.83, 1.42, 1.28, 0.90], [1.04, 0.84, 0.91, 0.88, 0.86]]
    : [[-1.35, 0.72, 0.88, 0.83, 0.73], [-0.93, 0.76, 1.10, 0.99, 0.76], [-0.42, 0.77, 1.32, 1.18, 0.76],
      [0.04, 0.78, 1.32, 1.18, 0.76], [0.39, 0.77, 1.23, 1.09, 0.74], [0.96, 0.79, 0.79, 0.77, 0.72]];
  add(glass, loft(cabin, 0, 0));
  const roof = cabin.slice(1, -1).map(([z, w, t, s, b]): Section => [z, w * 0.78, t + 0.018, (t + s) / 2, b + (t - b) * 0.78]);
  add(rally ? paint : dark, loft(roof, 0, 0));

  const frontZ = shell[shell.length - 1][0];
  const backZ = shell[0][0];
  box(dark, rally ? 1.54 : 1.68, 0.055, 0.25, 0, 0.19, frontZ - 0.07);
  box(dark, rally ? 1.44 : 1.62, 0.10, 0.20, 0, 0.25, backZ + 0.036);
  box(dark, rally ? 0.81 : 0.93, rally ? 0.20 : 0.11, 0.034, 0, rally ? 0.47 : 0.34, frontZ + 0.006);
  for (const side of [-1, 1]) {
    add(lighting, strip([
      [side * 0.48, rally ? 0.60 : 0.39, frontZ + 0.016],
      [side * 0.72, rally ? 0.61 : 0.415, frontZ + 0.016],
      [side * 0.84, rally ? 0.623 : 0.465, frontZ - 0.15],
    ], rally ? 0.068 : 0.035, true));
    add(brakeLights, strip([
      [side * 0.20, rally ? 0.75 : 0.48, backZ - 0.012],
      [side * 0.69, rally ? 0.77 : 0.51, backZ - 0.012],
      [side * 0.86, rally ? 0.83 : 0.54, backZ + 0.14],
    ], rally ? 0.08 : 0.038, true));
    box(dark, 0.054, 0.092, 0.92, side * 0.91, 0.29, 0);
    const mirror = new THREE.SphereGeometry(1, 16, 10).deleteAttribute('uv');
    mirror.scale(0.126, 0.065, 0.11).translate(side * 0.94, rally ? 1.13 : 0.94, 0.56);
    add(paint, mirror);
    box(dark, 0.14, 0.034, 0.04, side * 0.85, rally ? 1.10 : 0.91, 0.54);
    box(dark, 0.065, rally ? 0.20 : 0.24, 0.16, side * 0.55, rally ? 1.27 : 0.82, backZ + 0.44);
    box(dark, 0.08, 0.13, 0.34, side * 0.82, rally ? 1.39 : 0.97, backZ + 0.38);
  }
  box(dark, 1.67, 0.048, rally ? 0.37 : 0.25, 0, rally ? 1.39 : 0.97, backZ + 0.38);
  if (rally) {
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.21;
      const lamp = new THREE.CylinderGeometry(0.083, 0.083, 0.035, 18).deleteAttribute('uv');
      add(lighting, lamp.rotateX(Math.PI / 2).translate(x, 0.65, frontZ + 0.064));
    }
    box(dark, 0.44, 0.075, 0.32, 0, 1.53, -0.22);
  }
  box(new THREE.MeshStandardMaterial({ color: 0xd3dce0, roughness: 0.7 }), 0.30, 0.097, 0.022, 0, rally ? 0.47 : 0.39, backZ - 0.018);
  for (const [material, geometries] of patches) {
    const geometry = mergeGeometries(geometries);
    geometries.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    body.add(mesh);
  }
  return { body, brakeLights };
}
