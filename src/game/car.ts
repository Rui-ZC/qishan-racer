import type { CarSpec } from '../data/cars';
import type { Track, Projection } from './track';

export interface ControlState {
  throttle: number;
  brake: number;
  /** Driver's right is positive. World +X is on the left of a camera looking along +Z. */
  steer: number;
  handbrake: boolean;
  nitro: boolean;
}

export const NEUTRAL: ControlState = {
  throttle: 0,
  brake: 0,
  steer: 0,
  handbrake: false,
  nitro: false,
};

export interface CollisionHit {
  nx: number;
  nz: number;
  depth: number;
  strength: number;
}

export interface WorldOps {
  collide(x: number, z: number, radius: number): CollisionHit | null;
}

export interface CarState {
  x: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  speed: number;
  steer: number;
  nitro: number;
  gear: number;
  rpm: number;
  slip: number;
  drifting: boolean;
  offRoad: boolean;
  hit: number;
  lateral: number;
  s: number;
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const WHEELBASE = 2.66;
const TIRE_RADIUS = 0.35;

export function steeringLock(speed: number) {
  const scaledSpeed = Math.abs(speed) / 17;
  return 0.055 + 0.44 / (1 + scaledSpeed * scaledSpeed);
}

export class CarPhysics {
  spec: CarSpec;
  x = 0;
  z = 0;
  yaw = 0;
  vx = 0;
  vz = 0;
  speed = 0;
  steer = 0;
  steerAngle = 0;
  nitro = 1;
  gear = 1;
  rpm = 900;
  slip = 0;
  drifting = false;
  offRoad = false;
  hit = 0;
  hint = -1;
  lateral = 0;
  s = 0;
  radius = 1.5;
  pitch = 0;
  roll = 0;
  wheelSpin = 0;
  nitroActive = false;
  braking = false;
  private yawRate = 0;
  lastHit = 0;
  topSpeed: number;

  constructor(spec: CarSpec) {
    this.spec = spec;
    this.topSpeed = spec.topSpeed / 3.6;
  }

  reset(x: number, z: number, yaw: number, hint = -1) {
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.vx = 0;
    this.vz = 0;
    this.speed = 0;
    this.steer = 0;
    this.steerAngle = 0;
    this.nitro = 1;
    this.gear = 1;
    this.rpm = 900;
    this.slip = 0;
    this.drifting = false;
    this.offRoad = false;
    this.hit = 0;
    this.hint = hint;
    this.lateral = 0;
    this.s = 0;
    this.pitch = 0;
    this.roll = 0;
    this.yawRate = 0;
    this.wheelSpin = 0;
    this.nitroActive = false;
    this.braking = false;
    this.lastHit = 0;
  }

  update(
    dt: number,
    ctrl: ControlState,
    world: WorldOps,
    track: Track,
    traction = 1,
  ): CarState {
    const duration = Math.max(0, Math.min(dt, 0.08));
    const substeps = Math.max(1, Math.ceil(duration * 120));
    const step = duration / substeps;
    const maxSpeed = this.topSpeed * traction;
    this.braking = ctrl.brake > 0.05 || ctrl.handbrake;
    this.hit = Math.max(0, this.hit - duration * 3);
    for (let i = 0; i < substeps; i++) this.integrate(step, ctrl, world, maxSpeed);

    const proj = track.project(this.x, this.z, this.hint);
    this.hint = proj.index;
    this.s = proj.s;
    this.lateral = proj.lateral;
    this.offRoad = Math.abs(proj.lateral) > track.widthAtIndex(proj.index) / 2 + 0.85;
    return this.state();
  }

  private integrate(dt: number, ctrl: ControlState, world: WorldOps, maxSpeed: number) {
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const forward = this.vx * fx + this.vz * fz;
    const lateral = this.vx * fz - this.vz * fx;
    const speed = Math.abs(forward);
    const response = 1 - Math.exp(-dt * (ctrl.steer ? 5.2 : 8.5));
    this.steer += (clamp(ctrl.steer, -1, 1) - this.steer) * response;
    this.steerAngle = -this.steer * steeringLock(speed);

    this.nitroActive = ctrl.nitro && ctrl.throttle > 0.1 && this.nitro > 0.02 && forward > 4;
    this.nitro = clamp(this.nitro + dt * (this.nitroActive ? -0.31 : 0.048), 0, 1);
    const grip = (this.offRoad ? 0.55 : 1) * (0.94 + this.spec.handling * 0.012);
    const speedLimit = maxSpeed * (this.nitroActive ? 1.13 : 1);
    const power = (4.8 + this.spec.accel * 0.43) * (1480 / this.spec.weight) ** 0.23;
    const drive = (power * (1 - 0.8 * clamp(forward / speedLimit, 0, 1) ** 1.55)
      + (this.nitroActive ? 4.7 : 0)) * ctrl.throttle * (this.offRoad ? 0.65 : 1);
    const brakingForce = ctrl.brake * (forward > 0.35 ? 10.8 * grip : 3.35);
    const drag = Math.sign(forward) * Math.min(speed / Math.max(dt, 0.001), 0.17 + speed * speed * 0.00026
      + (this.offRoad ? 0.105 * speed : 0));
    const handbrake = Math.sign(forward) * Math.min(speed / Math.max(dt, 0.001), ctrl.handbrake ? 3.4 : 0);
    const accel = drive - brakingForce - drag - handbrake;
    const nextForward = clamp(forward + accel * dt, -8, speedLimit);

    // Axle slip angles generate separate lateral forces and a yaw moment.
    // Blend in rolling geometry near standstill, where tire slip angles are ill-conditioned.
    const half = WHEELBASE / 2;
    const slipSpeed = Math.max(4, speed);
    const frontSlip = this.steerAngle - Math.atan2(lateral + half * this.yawRate, slipSpeed);
    const rearSlip = -Math.atan2(lateral - half * this.yawRate, slipSpeed);
    const frontForce = 6.2 * grip * Math.tanh(frontSlip * 5.2);
    const rearForce = 6.4 * grip * (ctrl.handbrake ? 0.29 : 1) * Math.tanh(rearSlip * 5.7);
    const dynamic = clamp((forward - 3.5) / 7.5, 0, 1);
    const rollingYaw = Math.tan(this.steerAngle) * nextForward / WHEELBASE;
    const yawAcceleration = (frontForce - rearForce) * 0.61 - this.yawRate * 0.72;
    this.yawRate += (dynamic * yawAcceleration + (1 - dynamic) * (rollingYaw - this.yawRate) * 13) * dt;
    this.yawRate = clamp(this.yawRate, -2.4, 2.4);

    const lateralForce = (frontForce + rearForce) * dynamic - lateral * (1 - dynamic) * 9;
    this.vx += ((nextForward - forward) * fx + lateralForce * fz * dt);
    this.vz += ((nextForward - forward) * fz - lateralForce * fx * dt);
    const yawStep = this.yawRate * dt;
    this.yaw += yawStep;
    if (dynamic < 1) {
      const sin = Math.sin(yawStep * (1 - dynamic));
      const cos = Math.cos(yawStep * (1 - dynamic));
      const vx = this.vx;
      this.vx = vx * cos + this.vz * sin;
      this.vz = this.vz * cos - vx * sin;
    }

    this.x += this.vx * dt;
    this.z += this.vz * dt;
    const hit = world.collide(this.x, this.z, this.radius);
    if (hit) {
      this.x += hit.nx * (hit.depth + 0.005);
      this.z += hit.nz * (hit.depth + 0.005);
      const vn = this.vx * hit.nx + this.vz * hit.nz;
      if (vn < 0) {
        this.vx = (this.vx - hit.nx * vn * 1.12) * 0.83;
        this.vz = (this.vz - hit.nz * vn * 1.12) * 0.83;
        this.yawRate *= 0.7;
        this.hit = Math.max(this.hit, clamp(-vn / 18, 0, 1));
        this.lastHit = performance.now();
      }
    }
    this.speed = this.vx * Math.sin(this.yaw) + this.vz * Math.cos(this.yaw);
    this.slip = Math.abs(this.vx * Math.cos(this.yaw) - this.vz * Math.sin(this.yaw));
    this.drifting = this.slip > Math.max(2.1, Math.abs(this.speed) * 0.1) && this.speed > 7;

    const ratios = [0.24, 0.37, 0.52, 0.69, 0.86, 1.04];
    const ev = this.spec.body === 'hyper';
    const fraction = Math.abs(this.speed) / maxSpeed;
    if (ev || this.speed < -0.4) this.gear = this.speed < -0.4 ? 0 : 1;
    else {
      this.gear = Math.max(1, this.gear);
      if (this.gear < ratios.length && fraction > ratios[this.gear - 1]) this.gear++;
      if (this.gear > 1 && fraction < ratios[this.gear - 2] * 0.86) this.gear--;
    }
    const rpm = 950 + clamp(fraction / (ev ? 1 : ratios[Math.max(0, this.gear - 1)]), 0, 1.13) * 6500;
    this.rpm += (rpm - this.rpm) * (1 - Math.exp(-dt * 11));
    this.wheelSpin += this.speed / TIRE_RADIUS * dt;
    const suspension = 1 - Math.exp(-dt * 7);
    this.pitch += (clamp(-accel * 0.0043, -0.055, 0.06) - this.pitch) * suspension;
    this.roll += (clamp(lateralForce * 0.005, -0.085, 0.085) - this.roll) * suspension;
  }

  state(proj?: Projection): CarState {
    return {
      x: this.x,
      z: this.z,
      yaw: this.yaw,
      vx: this.vx,
      vz: this.vz,
      speed: this.speed,
      steer: this.steerAngle,
      nitro: this.nitro,
      gear: this.gear,
      rpm: this.rpm,
      slip: this.slip,
      drifting: this.drifting,
      offRoad: this.offRoad,
      hit: this.hit,
      lateral: this.lateral,
      s: proj ? proj.s : this.s,
    };
  }
}

/** push a circle out of another circle (used for car-to-car contact) */
export function resolveCarPair(
  a: { x: number; z: number; vx: number; vz: number; radius: number },
  b: { x: number; z: number; vx: number; vz: number; radius: number },
) {
  let dx = b.x - a.x;
  let dz = b.z - a.z;
  const d = Math.hypot(dx, dz);
  const min = a.radius + b.radius;
  if (d >= min || d === 0) return 0;
  dx /= d;
  dz /= d;
  const push = (min - d) * 0.5;
  a.x -= dx * push;
  a.z -= dz * push;
  b.x += dx * push;
  b.z += dz * push;
  const rel = (b.vx - a.vx) * dx + (b.vz - a.vz) * dz;
  if (rel < 0) {
    a.vx += dx * rel * 0.55;
    a.vz += dz * rel * 0.55;
    b.vx -= dx * rel * 0.55;
    b.vz -= dz * rel * 0.55;
  }
  return push;
}
