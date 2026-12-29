import * as THREE from 'three';

const MAX_QUADS = 900;
const MAX_SPARKS = 220;
const MAX_SMOKE = 160;

export class SkidMarks {
  private positions = new Float32Array(MAX_QUADS * 4 * 3);
  private colors = new Float32Array(MAX_QUADS * 4 * 4);
  private geometry = new THREE.BufferGeometry();
  private head = 0;
  private ages = new Float32Array(MAX_QUADS);
  private prev: ([number, number] | null)[] = [null, null];
  mesh: THREE.Mesh;

  constructor(scene: THREE.Scene) {
    const idx: number[] = [];
    for (let q = 0; q < MAX_QUADS; q++) {
      const b = q * 4;
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 4));
    this.geometry.setIndex(idx);
    this.geometry.setDrawRange(0, 0);
    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.mesh = new THREE.Mesh(this.geometry, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    scene.add(this.mesh);
  }

  reset() {
    this.head = 0;
    this.prev = [null, null];
    this.ages.fill(0);
    this.geometry.setDrawRange(0, 0);
  }

  /** wheel positions in world space, called every frame while sliding */
  addWheel(wheel: number, x: number, z: number, strength: number) {
    const p = this.prev[wheel];
    if (!p) {
      this.prev[wheel] = [x, z];
      return;
    }
    const dx = x - p[0];
    const dz = z - p[1];
    const d = Math.hypot(dx, dz);
    if (d < 0.45) return;
    if (d > 4) {
      this.prev[wheel] = [x, z];
      return;
    }
    const nx = -dz / d;
    const nz = dx / d;
    const w = 0.13;
    const b = this.head * 12;
    const c = this.head * 16;
    const P = this.positions;
    P[b] = p[0] + nx * w; P[b + 1] = 0.062; P[b + 2] = p[1] + nz * w;
    P[b + 3] = p[0] - nx * w; P[b + 4] = 0.062; P[b + 5] = p[1] - nz * w;
    P[b + 6] = x + nx * w; P[b + 7] = 0.062; P[b + 8] = z + nz * w;
    P[b + 9] = x - nx * w; P[b + 10] = 0.062; P[b + 11] = z - nz * w;
    const a = 0.42 * Math.min(1, strength);
    for (let k = 0; k < 4; k++) {
      this.colors[c + k * 4] = 0.06;
      this.colors[c + k * 4 + 1] = 0.06;
      this.colors[c + k * 4 + 2] = 0.07;
      this.colors[c + k * 4 + 3] = a;
    }
    this.ages[this.head] = 1;
    this.head = (this.head + 1) % MAX_QUADS;
    this.prev[wheel] = [x, z];
    this.geometry.setDrawRange(0, Math.min(MAX_QUADS, this.head === 0 ? MAX_QUADS : this.head + 1) * 6);
    (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }

  lift() {
    this.prev = [null, null];
  }

  update(dt: number) {
    let dirty = false;
    for (let q = 0; q < MAX_QUADS; q++) {
      if (this.ages[q] <= 0) continue;
      this.ages[q] = Math.max(0, this.ages[q] - dt * 0.055);
      const c = q * 16;
      const a = this.ages[q] * 0.42;
      for (let k = 0; k < 4; k++) this.colors[c + k * 4 + 3] = a;
      dirty = true;
    }
    if (dirty) (this.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }
}

class PointsFx {
  points: THREE.Points;
  protected pos: Float32Array;
  protected vel: Float32Array;
  protected life: Float32Array;
  protected maxLife: Float32Array;
  protected head = 0;
  protected count: number;
  private geo: THREE.BufferGeometry;

  constructor(scene: THREE.Scene, count: number, mat: THREE.PointsMaterial, gravity: number) {
    this.count = count;
    this.pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    this.maxLife = new Float32Array(count);
    this.gravity = gravity;
    for (let i = 0; i < count; i++) this.pos[i * 3 + 1] = -999;
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  protected gravity: number;

  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number) {
    const i = this.head;
    this.head = (this.head + 1) % this.count;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = life; this.maxLife[i] = life;
  }

  update(dt: number) {
    const P = this.pos;
    const V = this.vel;
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        P[i * 3 + 1] = -999;
        continue;
      }
      V[i * 3 + 1] -= this.gravity * dt;
      P[i * 3] += V[i * 3] * dt;
      P[i * 3 + 1] += V[i * 3 + 1] * dt;
      P[i * 3 + 2] += V[i * 3 + 2] * dt;
      V[i * 3] *= 1 - dt * 0.9;
      V[i * 3 + 2] *= 1 - dt * 0.9;
    }
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}

export class Sparks extends PointsFx {
  constructor(scene: THREE.Scene) {
    super(
      scene,
      MAX_SPARKS,
      new THREE.PointsMaterial({
        color: 0xffb15a,
        size: 0.22,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      14,
    );
  }

  burst(x: number, z: number, strength: number, count = 16) {
    const n = Math.round(count * Math.min(1, strength + 0.15));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 2 + Math.random() * 7 * (0.4 + strength);
      this.spawn(
        x,
        0.45 + Math.random() * 0.4,
        z,
        Math.cos(a) * sp,
        1.6 + Math.random() * 3.4 * strength,
        Math.sin(a) * sp,
        0.35 + Math.random() * 0.4,
      );
    }
  }
}

export class Smoke extends PointsFx {
  constructor(scene: THREE.Scene) {
    super(
      scene,
      MAX_SMOKE,
      new THREE.PointsMaterial({
        color: 0xd8d2c6,
        size: 1.5,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
      }),
      -0.6,
    );
  }
}
