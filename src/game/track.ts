import * as THREE from 'three';

export interface TrackSample {
  x: number;
  z: number;
  s: number;
  heading: number;
  curvature: number;
}

export interface Projection {
  index: number;
  s: number;
  lateral: number;
  heading: number;
}

const TAU = Math.PI * 2;

function wrapAngle(a: number) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

export class Track {
  readonly points: THREE.Vector2[] = [];
  readonly samples: TrackSample[] = [];
  readonly length: number;
  readonly width: number;
  readonly step: number;
  private readonly n: number;
  private readonly widths: number[];

  constructor(pts: [number, number][], width: number, sampleCount = 3200, profile?: readonly number[]) {
    const v3 = pts.map(([x, z]) => new THREE.Vector3(x, 0, z));
    const curve = new THREE.CatmullRomCurve3(v3, true, 'centripetal', 0.5);
    curve.arcLengthDivisions = Math.max(pts.length * 5, sampleCount);
    const spaced = curve.getSpacedPoints(sampleCount);
    spaced.pop();
    for (const p of spaced) this.points.push(new THREE.Vector2(p.x, p.z));
    this.n = this.points.length;
    this.width = width;
    const length = curve.getLength();
    this.widths = this.points.map((_point, i) => {
      if (profile?.length !== pts.length) return width;
      const position = Math.min(profile.length, Math.max(0, curve.getUtoTmapping(i / this.n, i * length / this.n) * profile.length));
      const index = Math.floor(position);
      return THREE.MathUtils.lerp(profile[index % profile.length], profile[(index + 1) % profile.length], position - index);
    });

    let total = 0;
    for (let i = 0; i < this.n; i++) {
      const a = this.points[i];
      const b = this.points[(i + 1) % this.n];
      const heading = Math.atan2(b.x - a.x, b.y - a.y);
      this.samples.push({ x: a.x, z: a.y, s: total, heading, curvature: 0 });
      total += Math.hypot(b.x - a.x, b.y - a.y);
    }
    this.length = total;
    this.step = total / this.n;

    for (let i = 0; i < this.n; i++) {
      const prev = this.samples[(i - 1 + this.n) % this.n];
      const next = this.samples[(i + 1) % this.n];
      const dh = wrapAngle(next.heading - prev.heading);
      const ds = this.step * 2;
      this.samples[i].curvature = dh / ds;
    }
    // cheap low-pass so curvature noise does not wobble the AI
    for (let pass = 0; pass < 3; pass++) {
      const copy = this.samples.map((s) => s.curvature);
      for (let i = 0; i < this.n; i++) {
        this.samples[i].curvature =
          0.25 * copy[(i - 1 + this.n) % this.n] + 0.5 * copy[i] + 0.25 * copy[(i + 1) % this.n];
      }
    }
  }

  indexAt(s: number) {
    const wrapped = ((s % this.length) + this.length) % this.length;
    return Math.floor((wrapped / this.length) * this.n) % this.n;
  }

  sampleAt(s: number): TrackSample {
    return this.samples[this.indexAt(s)];
  }

  widthAt(s: number) {
    return this.widths[this.indexAt(s)];
  }

  widthAtIndex(i: number) {
    return this.widths[i];
  }

  project(x: number, z: number, hint = -1): Projection {
    let best = 1e18;
    let bi = 0;
    let bt = 0;
    const scan = (i: number) => {
      const a = this.points[i];
      const b = this.points[(i + 1) % this.n];
      const dx = b.x - a.x;
      const dz = b.y - a.y;
      const l2 = dx * dx + dz * dz;
      let t = l2 > 0 ? ((x - a.x) * dx + (z - a.y) * dz) / l2 : 0;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const px = a.x + dx * t;
      const pz = a.y + dz * t;
      const d = (x - px) * (x - px) + (z - pz) * (z - pz);
      if (d < best) {
        best = d;
        bi = i;
        bt = t;
      }
    };
    if (hint < 0) {
      for (let i = 0; i < this.n; i++) scan(i);
    } else {
      const range = 50;
      for (let k = -range; k <= range; k++) scan((hint + k + this.n) % this.n);
      // if the local result is suspicious (teleport), fall back to a coarse global scan
      if (best > 60 * 60) {
        best = 1e18;
        for (let i = 0; i < this.n; i += 4) scan(i);
      }
    }
    const a = this.points[bi];
    const b = this.points[(bi + 1) % this.n];
    const heading = Math.atan2(b.x - a.x, b.y - a.y);
    const nx = Math.cos(heading);
    const nz = -Math.sin(heading);
    const lateral = (x - a.x) * nx + (z - a.y) * nz;
    return {
      index: bi,
      s: this.samples[bi].s + bt * this.step,
      lateral,
      heading,
    };
  }

  /** average signed curvature over the next `dist` metres */
  curvatureAhead(s: number, dist: number) {
    const count = Math.max(3, Math.round(dist / this.step));
    let sum = 0;
    let wsum = 0;
    for (let k = 0; k < count; k++) {
      const idx = this.indexAt(s + k * this.step);
      const w = 1 - k / count * 0.55;
      sum += Math.abs(this.samples[idx].curvature) * w;
      wsum += w;
    }
    return sum / Math.max(wsum, 0.0001);
  }

  /** Speed from the tightest upcoming bend after allowing for braking distance. */
  cornerSpeed(s: number, maxSpeed: number, lateralGrip: number) {
    let limit = maxSpeed;
    for (let distance = 4; distance < 115; distance += 5) {
      const curvature = this.curvatureAhead(s + distance - 2, 9);
      const corner = lateralGrip / Math.max(0.001, curvature);
      limit = Math.min(limit, Math.sqrt(corner + Math.max(0, distance - 8) * 11));
    }
    return limit;
  }

  pointAt(s: number): [number, number] {
    const smp = this.sampleAt(s);
    return [smp.x, smp.z];
  }

  headingAt(s: number) {
    return this.sampleAt(s).heading;
  }

  /** minimap polyline in the [0,1] box */
  minimap(width: number, height: number) {
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (const p of this.points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minZ) minZ = p.y;
      if (p.y > maxZ) maxZ = p.y;
    }
    const pad = 18;
    const scale = Math.min((width - pad * 2) / (maxX - minX), (height - pad * 2) / (maxZ - minZ));
    const ox = (width - (maxX - minX) * scale) / 2;
    const oy = (height - (maxZ - minZ) * scale) / 2;
    return {
      path: this.points.map((p) => [ox + (p.x - minX) * scale, oy + (p.y - minZ) * scale] as [number, number]),
      toMap: (x: number, z: number) => [ox + (x - minX) * scale, oy + (z - minZ) * scale] as [number, number],
    };
  }
}
