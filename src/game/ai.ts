import type { Track } from './track';
import { steeringLock, type ControlState } from './car';

export interface RivalView {
  x: number;
  z: number;
  s: number;
}

const TAU = Math.PI * 2;
const wrap = (a: number) => {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
};

/**
 * Pure-pursuit racer. Skill 0..1 scales cornering grip, top speed and how
 * early it brakes; lane is a permanent lateral offset so the pack fans out.
 */
export class AIDriver {
  private track: Track;
  private lane: number;
  private skill: number;
  private wobble = Math.random() * TAU;
  private laneShift = 0;
  private laneTarget = 0;

  constructor(track: Track, lane: number, skill: number) {
    this.track = track;
    this.lane = lane;
    this.skill = Math.max(0, Math.min(1, skill));
  }

  control(
    x: number,
    z: number,
    yaw: number,
    speed: number,
    topSpeed: number,
    rivals: RivalView[],
    self: RivalView,
    hint: number,
  ): ControlState {
    const proj = this.track.project(x, z, hint);
    const look = 5.2 + Math.abs(speed) * 0.31;
    const targetS = proj.s + look;

    // fan out and dodge the car directly ahead
    let avoid = 0;
    for (const r of rivals) {
      if (r === self) continue;
      const ds = ((r.s - proj.s + this.track.length) % this.track.length);
      if (ds > 0.5 && ds < 24) {
        const dx = r.x - x;
        const dz = r.z - z;
        const ahead = dx * Math.sin(yaw) + dz * Math.cos(yaw);
        if (ahead > 1) {
          const side = dx * Math.cos(yaw) - dz * Math.sin(yaw);
          if (Math.abs(side) < 3.2) avoid += side > 0 ? -3.4 : 3.4;
        }
      }
    }
    this.wobble += 0.004;
    const laneLimit = this.track.widthAt(targetS) * 0.5 - 1.8;
    const line = this.lane + Math.sin(this.wobble) * 0.4 + avoid;
    this.laneTarget = Math.max(-laneLimit, Math.min(laneLimit, line));
    this.laneShift += (this.laneTarget - this.laneShift) * 0.06;

    const smp = this.track.sampleAt(targetS);
    const nx = Math.cos(smp.heading);
    const nz = -Math.sin(smp.heading);
    const tx = smp.x + nx * this.laneShift;
    const tz = smp.z + nz * this.laneShift;
    const desired = Math.atan2(tx - x, tz - z);
    const err = wrap(desired - yaw);
    const angle = Math.atan2(2 * 2.66 * Math.sin(err), Math.max(4, Math.hypot(tx - x, tz - z)));
    const steer = Math.max(-1, Math.min(1, -angle / steeringLock(speed)));

    const near = this.track.curvatureAhead(proj.s + 6, 34);
    const latAccel = 4.1 + this.skill * 3.4;
    const corner = this.track.cornerSpeed(proj.s, topSpeed * (0.78 + this.skill * 0.2), latAccel);
    const correction = Math.max(0.54, 1 - Math.abs(proj.lateral) * 0.033 - Math.abs(err) * 0.28);
    const targetSpeed = corner * correction * (avoid !== 0 ? 0.9 : 1);
    const dv = targetSpeed - speed;
    const throttle = dv > 0.5 ? Math.min(1, 0.35 + dv * 0.09) : dv > -2 ? 0.16 : 0;
    const brake = dv < -1.2 ? Math.min(1, (-dv - 1.2) * 0.18) : 0;
    return {
      throttle,
      brake,
      steer,
      handbrake: false,
      nitro: targetSpeed > 46 && near < 0.006 && dv > 7 && this.skill > 0.65,
    };
  }
}
