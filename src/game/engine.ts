import * as THREE from 'three';
import { CARS, getCar, type CarSpec } from '../data/cars';
import type { MapDef } from '../data/maps';
import { AIDriver } from './ai';
import { GameAudio } from './audio';
import { NEUTRAL, CarPhysics, resolveCarPair, type ControlState, type WorldOps } from './car';
import { CarMesh } from './carMesh';
import { SkidMarks, Smoke, Sparks } from './effects';
import { Input } from './input';
import { RaceScene, type Quality } from './scene';
import { Track } from './track';

export type CameraMode = 'chase' | 'hood' | 'far';

export interface Standing {
  id: string;
  name: string;
  color: string;
  car: string;
  isPlayer: boolean;
  lap: number;
  progress: number;
  finished: boolean;
  finishTime: number | null;
  bestLap: number | null;
}

export interface HudSnapshot {
  speed: number;
  gear: number;
  rpm: number;
  nitro: number;
  lap: number;
  laps: number;
  position: number;
  total: number;
  time: number;
  bestLap: number | null;
  lastLap: number | null;
  countdown: number | null;
  drifting: boolean;
  offRoad: boolean;
  paused: boolean;
  camera: CameraMode;
  muted: boolean;
  standings: Standing[];
  minimap: {
    path: [number, number][];
    cars: { x: number; z: number; color: string; player: boolean }[];
  };
}

export interface RaceResult {
  position: number;
  total: number;
  time: number;
  bestLap: number | null;
  laps: number;
  standings: Standing[];
  mapId: string;
  carId: string;
}

export interface RaceEvents {
  onHud?: (hud: HudSnapshot) => void;
  onCountdown?: (n: number | null) => void;
  onLap?: (lap: number, lapTime: number) => void;
  onFinish?: (result: RaceResult) => void;
  onPause?: (paused: boolean) => void;
}

export interface RaceOptions {
  canvas: HTMLCanvasElement;
  map: MapDef;
  carId: string;
  opponents: number;
  difficulty: 0 | 1 | 2;
  quality: Quality;
  lapLimit?: number;
  timeOfDay: number;
  events: RaceEvents;
  onRemoteUpdate?: (state: { s: number; lap: number; speed: number }) => void;
}

interface Racer {
  id: string;
  name: string;
  spec: CarSpec;
  physics: CarPhysics;
  mesh: CarMesh;
  driver: AIDriver | null;
  isPlayer: boolean;
  lap: number;
  prevS: number;
  lapStart: number;
  bestLap: number | null;
  lastLap: number | null;
  finished: boolean;
  finishTime: number | null;
  grid: number;
}

const NAMES = ['林远', '陈默', '苏杭', '周野', '许清', '叶舟', '唐凛'];
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const wrapPi = (a: number) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

export class Race {
  readonly scene: RaceScene;
  readonly track: Track;
  readonly audio = new GameAudio();
  readonly map: MapDef;
  readonly laps: number;
  private opts: RaceOptions;
  private racers: Racer[] = [];
  private player!: Racer;
  private input: Input;
  private skids: SkidMarks;
  private sparks: Sparks;
  private smoke: Smoke;
  private world: WorldOps;
  private clock = new THREE.Clock();
  private raf = 0;
  private simulationDebt = 0;
  private hudTimer = 0;
  private countdown = 3.4;
  private raceTime = 0;
  private started = false;
  private finished = false;
  private paused = false;
  private cameraMode: CameraMode = 'chase';
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private shake = 0;
  private staleHit = 0;
  private lastCount = -1;
  private minimap;
  private muted = false;
  private disposed = false;
  private remoteCb?: (state: { s: number; lap: number; speed: number }) => void;
  private headlights: THREE.SpotLight[] = [];

  constructor(opts: RaceOptions) {
    this.opts = opts;
    this.map = opts.map;
    this.track = new Track(opts.map.track, opts.map.width, undefined, opts.map.roadWidths);
    this.laps = opts.lapLimit ?? opts.map.laps;
    this.remoteCb = opts.onRemoteUpdate;
    this.scene = new RaceScene({
      canvas: opts.canvas,
      map: opts.map,
      track: this.track,
      timeOfDay: opts.timeOfDay,
      quality: opts.quality,
    });
    this.skids = new SkidMarks(this.scene.scene);
    this.sparks = new Sparks(this.scene.scene);
    this.smoke = new Smoke(this.scene.scene);
    this.world = { collide: (x, z, r) => this.scene.collide(x, z, r) };
    this.minimap = this.track.minimap(240, 240);

    this.input = new Input({
      onPause: () => this.togglePause(),
      onCamera: () => this.cycleCamera(),
      onReset: () => this.respawn(),
      onMute: () => this.toggleMute(),
    });
    this.input.attach();

    this.buildGrid();
    this.updateCamera(0.016, true);
    window.addEventListener('resize', this.onResize);
  }

  private buildGrid() {
    const specs = CARS;
    const total = 1 + clamp(this.opts.opponents, 0, 7);
    const playerIdx = Math.min(2, total - 1);
    const skillBase = [0.46, 0.64, 0.84][this.opts.difficulty];
    const namePool = [...NAMES].sort(() => Math.random() - 0.5);
    let nameCursor = 0;
    for (let i = 0; i < total; i++) {
      const isPlayer = i === playerIdx;
      const spec = isPlayer ? getCar(this.opts.carId) : specs[(specs.indexOf(getCar(this.opts.carId)) + i + 1) % specs.length];
      // 13.5 m rows keep the chase camera clear of the car starting behind the player
      const s = (this.track.length - 12 - i * 13.5 + this.track.length) % this.track.length;
      const smp = this.track.sampleAt(s);
      const lat = (i % 2 === 0 ? 1 : -1) * (2.2 + Math.floor(i / 2) * 0.25);
      const nx = Math.cos(smp.heading);
      const nz = -Math.sin(smp.heading);
      const x = smp.x + nx * lat;
      const z = smp.z + nz * lat;
      const physics = new CarPhysics(spec);
      physics.reset(x, z, smp.heading);
      physics.s = s;
      const mesh = new CarMesh(spec, this.scene.renderer, isPlayer || this.opts.quality !== 'perf');
      mesh.group.position.set(x, 0, z);
      mesh.group.rotation.y = smp.heading;
      mesh.setNight(this.scene.nightFactor);
      this.scene.scene.add(mesh.group);
      const skill = isPlayer ? 1 : clamp(skillBase + (Math.random() - 0.5) * 0.12, 0.35, 0.97);
      const driver = isPlayer ? null : new AIDriver(this.track, (Math.random() - 0.5) * 5.5, skill);
      const racer: Racer = {
        id: isPlayer ? 'player' : `ai-${i}`,
        name: isPlayer ? '你' : namePool[nameCursor++ % namePool.length],
        spec,
        physics,
        mesh,
        driver,
        isPlayer,
        lap: 1,
        prevS: s,
        lapStart: 0,
        bestLap: null,
        lastLap: null,
        finished: false,
        finishTime: null,
        grid: i,
      };
      this.racers.push(racer);
      if (isPlayer) this.player = racer;
    }
    const g = this.player.mesh.group;
    for (const side of [-1, 1]) {
      const lamp = new THREE.SpotLight(0xffe9c4, 0, 70, 0.62, 0.6, 1.1);
      lamp.position.set(side * 0.68, 0.74, 2.05);
      lamp.target.position.set(side * 1.3, -0.2, 24);
      lamp.castShadow = false;
      g.add(lamp, lamp.target);
      this.headlights.push(lamp);
    }
    for (const l of this.headlights) l.intensity = this.scene.nightFactor * 55;
  }

  start() {
    void this.audio.init();
    this.clock.start();
    this.loop();
  }

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.11, this.clock.getDelta());
    if (!this.paused) {
      const step = 1 / 60;
      this.simulationDebt += dt;
      while (this.simulationDebt >= step) {
        this.step(step);
        this.simulationDebt -= step;
      }
    } else {
      this.simulationDebt = 0;
    }
    this.scene.update(dt, this.player.physics.x, this.player.physics.z);
    this.scene.render();
    this.hudTimer += dt;
    if (this.hudTimer > 0.08) {
      this.hudTimer = 0;
      this.emitHud();
    }
  };

  private step(dt: number) {
    if (this.countdown > -1) {
      this.countdown -= dt;
      const n = Math.ceil(this.countdown);
      if (n !== this.lastCount && n >= 0) {
        this.lastCount = n;
        this.opts.events.onCountdown?.(n);
        this.audio.beep(n === 0 ? 990 : 620, n === 0 ? 0.3 : 0.1, n === 0 ? 0.24 : 0.16);
      }
      if (this.countdown <= 0) {
        this.countdown = -1;
        this.started = true;
        this.opts.events.onCountdown?.(null);
        this.audio.beep(1320, 0.34, 0.26);
      }
    }

    if (this.finished) {
      this.skids.update(dt);
      this.sparks.update(dt);
      this.smoke.update(dt);
      this.updateVisuals(dt, 0.4);
      return;
    }

    if (this.started) this.raceTime += dt;
    const controlsEnabled = this.started;

    const playerCtrl: ControlState = controlsEnabled ? this.input.control : NEUTRAL;
    const rivals = this.racers.map((r) => ({ x: r.physics.x, z: r.physics.z, s: r.physics.s }));

    for (const r of this.racers) {
      let ctrl: ControlState = NEUTRAL;
      if (controlsEnabled) {
        if (r.isPlayer) ctrl = playerCtrl;
        else if (r.driver) {
          const me = rivals[r.grid];
          const skillTraction = 1 + clamp((this.playerProgress() - this.progress(r)) / 1800, -0.045, 0.07);
          ctrl = r.driver.control(
            r.physics.x,
            r.physics.z,
            r.physics.yaw,
            r.physics.speed,
            r.physics.topSpeed,
            rivals,
            me,
            r.physics.hint,
          );
          const st = r.physics.update(dt, ctrl, this.world, this.track, skillTraction);
          this.afterPhysics(r, st, dt);
          continue;
        }
      }
      const st = r.physics.update(dt, ctrl, this.world, this.track);
      this.afterPhysics(r, st, dt);
    }

    // car to car contact
    for (let i = 0; i < this.racers.length; i++) {
      for (let j = i + 1; j < this.racers.length; j++) {
        const a = this.racers[i].physics;
        const b = this.racers[j].physics;
        if (Math.abs(a.x - b.x) > 4 || Math.abs(a.z - b.z) > 4) continue;
        resolveCarPair(a, b);
      }
    }

    this.updateVisuals(dt, 1);
    this.updateCamera(dt);
    this.updateAudio(dt);

    this.remoteCb?.({ s: this.player.physics.s, lap: this.player.lap, speed: Math.abs(this.player.physics.speed) });
    if (this.player.lap > this.laps && !this.finished) this.finishRace();
  }

  private afterPhysics(r: Racer, st: { s: number; drifting: boolean; offRoad: boolean; hit: number; yaw: number }, dt: number) {
    const L = this.track.length;
    if (this.started && r.prevS > L * 0.8 && st.s < L * 0.2) {
      if (r.lap > 1 || r.lapStart > 0) {
        const time = this.raceTime - r.lapStart;
        if (time > 8) {
          r.lastLap = time;
          if (!r.bestLap || time < r.bestLap) r.bestLap = time;
          if (r.isPlayer) {
            this.saveBest(time);
            this.opts.events.onLap?.(r.lap, time);
          }
          r.lap += 1;
          r.lapStart = this.raceTime;
          if (r.lap > this.laps) {
            r.finished = true;
            r.finishTime = this.raceTime;
          }
        }
      } else {
        r.lapStart = this.raceTime;
      }
    }
    if (!r.isPlayer && r.lap > 1 && !r.lapStart) r.lapStart = this.raceTime;
    r.prevS = st.s;

    if (r.isPlayer && st.hit > 0.16 && performance.now() - this.staleHit > 90) {
      this.staleHit = performance.now();
      this.shake = Math.min(1, st.hit * 1.2);
      this.sparks.burst(r.physics.x, r.physics.z, st.hit, 18);
      this.audio.crash(st.hit);
    }
  }

  private updateVisuals(dt: number, visualScale: number) {
    for (const r of this.racers) {
      const p = r.physics;
      r.mesh.group.position.set(p.x, 0, p.z);
      r.mesh.group.rotation.y = p.yaw;
      r.mesh.update({
        steer: p.steerAngle,
        spin: p.wheelSpin,
        pitch: p.pitch,
        roll: p.roll,
        nitro: p.nitroActive,
        brake: p.braking,
      });
      r.mesh.group.position.y = -Math.abs(p.roll) * 0.2;
    }
    const p = this.player.physics;
    const sliding = (p.drifting || (p.speed > 12 && Math.abs(p.slip) > 1.4)) && !p.offRoad;
    if (sliding && visualScale > 0.5) {
      const fx = Math.sin(p.yaw);
      const fz = Math.cos(p.yaw);
      const rx = Math.cos(p.yaw);
      const rz = -Math.sin(p.yaw);
      const bx = p.x - fx * 1.12;
      const bz = p.z - fz * 1.12;
      const strength = Math.min(1, p.slip / 5);
      this.skids.addWheel(0, bx - rx * 0.78, bz - rz * 0.78, strength);
      this.skids.addWheel(1, bx + rx * 0.78, bz + rz * 0.78, strength);
      if (Math.random() < 0.55) {
        this.smoke.spawn(p.x - fx * 1.2, 0.35, p.z - fz * 1.2, (Math.random() - 0.5) * 1.2, 0.8 + Math.random(), (Math.random() - 0.5) * 1.2, 1.4);
      }
    } else {
      this.skids.lift();
    }
    if (p.offRoad && Math.abs(p.speed) > 6) {
      if (Math.random() < 0.7) {
        this.smoke.spawn(p.x, 0.2, p.z, (Math.random() - 0.5) * 2, 0.9 + Math.random(), (Math.random() - 0.5) * 2, 1.0);
      }
    }
    this.skids.update(dt);
    this.sparks.update(dt);
    this.smoke.update(dt);
  }

  private updateCamera(dt: number, snap = false) {
    const p = this.player.physics;
    const fx = Math.sin(p.yaw);
    const fz = Math.cos(p.yaw);
    const speed = Math.abs(p.speed);
    const mode = this.cameraMode;
    let dist = 6.5 + speed * 0.045;
    let height = 2.45 + speed * 0.011;
    if (mode === 'hood') {
      dist = -0.87;
      height = 1.02;
    } else if (mode === 'far') {
      dist = 13.5 + speed * 0.07;
      height = 6.4;
    }
    const target = new THREE.Vector3(p.x - fx * dist, height, p.z - fz * dist);
    const look = new THREE.Vector3(p.x + fx * (mode === 'hood' ? 24 : 9), mode === 'hood' ? 1.05 : 1.4, p.z + fz * (mode === 'hood' ? 24 : 9));
    if (snap) {
      this.camPos.copy(target);
      this.camLook.copy(look);
    } else {
      const k = 1 - Math.exp(-dt * (mode === 'hood' ? 18 : 5.4));
      this.camPos.lerp(target, k);
      this.camLook.lerp(look, 1 - Math.exp(-dt * 8));
    }
    this.scene.camera.position.copy(this.camPos);
    if (this.shake > 0.001) {
      this.scene.camera.position.x += (Math.random() - 0.5) * this.shake * 0.5;
      this.scene.camera.position.y += (Math.random() - 0.5) * this.shake * 0.4;
      this.shake *= Math.exp(-dt * 5);
    }
    this.scene.camera.lookAt(this.camLook);
    const targetFov = mode === 'hood' ? 68 : 59 + Math.min(1, speed / 62) * 13;
    this.scene.camera.fov += (targetFov - this.scene.camera.fov) * Math.min(1, dt * 4);
    this.scene.camera.updateProjectionMatrix();
  }

  private updateAudio(dt: number) {
    void dt;
    const p = this.player.physics;
    this.audio.update({
      running: this.started && !this.finished && !this.paused,
      rpm: p.rpm,
      throttle: this.started ? this.input.control.throttle : 0,
      speed: Math.abs(p.speed),
      slip: p.slip,
      drifting: p.drifting,
      nitroActive: p.nitroActive,
      offRoad: p.offRoad,
    });
  }

  private progress(r: Racer) {
    // Cars on the grid sit a few metres before the line; treat that stretch as
    // negative progress until they cross it, otherwise they read a lap ahead.
    const preStart = this.started && r.lap === 1 && !r.lapStart;
    const s = preStart ? r.physics.s - this.track.length : r.physics.s;
    return (r.lap - 1) * this.track.length + s + (r.finished ? 1e7 : 0);
  }

  private playerProgress() {
    return this.progress(this.player);
  }

  private standings(): Standing[] {
    return [...this.racers]
      .sort((a, b) => {
        if (a.finished && b.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
        if (a.finished) return -1;
        if (b.finished) return 1;
        return this.progress(b) - this.progress(a);
      })
      .map((r) => ({
        id: r.id,
        name: r.name,
        color: r.spec.paint,
        car: r.spec.name,
        isPlayer: r.isPlayer,
        lap: Math.min(r.lap, this.laps),
        progress: this.progress(r),
        finished: r.finished,
        finishTime: r.finishTime,
        bestLap: r.bestLap,
      }));
  }

  private emitHud() {
    const p = this.player.physics;
    const standings = this.standings();
    const cars = this.racers.map((r) => {
      const [mx, mz] = this.minimap.toMap(r.physics.x, r.physics.z);
      return { x: mx, z: mz, color: r.spec.paint, player: r.isPlayer };
    });
    this.opts.events.onHud?.({
      speed: Math.abs(p.speed) * 3.6,
      gear: p.gear,
      rpm: p.rpm,
      nitro: p.nitro,
      lap: Math.min(this.player.lap, this.laps),
      laps: this.laps,
      position: standings.findIndex((s) => s.isPlayer) + 1,
      total: this.racers.length,
      time: this.raceTime,
      bestLap: this.player.bestLap,
      lastLap: this.player.lastLap,
      countdown: this.countdown > 0 ? Math.ceil(this.countdown) : null,
      drifting: p.drifting,
      offRoad: p.offRoad,
      paused: this.paused,
      camera: this.cameraMode,
      muted: this.muted,
      standings,
      minimap: { path: this.minimap.path, cars },
    });
  }

  private finishRace() {
    this.finished = true;
    const standings = this.standings();
    const position = standings.findIndex((s) => s.isPlayer) + 1;
    const result: RaceResult = {
      position,
      total: this.racers.length,
      time: this.raceTime,
      bestLap: this.player.bestLap,
      laps: this.laps,
      standings,
      mapId: this.map.id,
      carId: this.player.spec.id,
    };
    this.opts.events.onFinish?.(result);
  }

  private saveBest(time: number) {
    try {
      const key = `qishan.best.${this.map.id}`;
      const prev = Number(localStorage.getItem(key) || 0);
      if (!prev || time < prev) localStorage.setItem(key, String(time));
    } catch {
      /* storage disabled */
    }
  }

  togglePause() {
    if (this.finished) return;
    this.paused = !this.paused;
    this.clock.getDelta();
    this.opts.events.onPause?.(this.paused);
    this.emitHud();
  }

  setPaused(v: boolean) {
    this.paused = v;
    this.clock.getDelta();
    this.opts.events.onPause?.(v);
    this.emitHud();
  }

  cycleCamera() {
    const order: CameraMode[] = ['chase', 'hood', 'far'];
    this.cameraMode = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    this.opts.events.onHud?.(this.hudNow());
  }

  toggleMute() {
    this.muted = !this.muted;
    this.audio.setMuted(this.muted);
    this.opts.events.onHud?.(this.hudNow());
  }

  setMuted(m: boolean) {
    this.muted = m;
    this.audio.setMuted(m);
  }

  setVolume(v: number) {
    this.audio.setVolume(v);
  }

  respawn() {
    const p = this.player.physics;
    const proj = this.track.project(p.x, p.z);
    const smp = this.track.sampleAt(proj.s);
    p.reset(smp.x, smp.z, smp.heading, proj.index);
    p.s = proj.s;
    this.player.prevS = proj.s;
    this.skids.lift();
    this.updateCamera(0.016, true);
  }

  private hudNow(): HudSnapshot {
    const p = this.player.physics;
    const standings = this.standings();
    return {
      speed: Math.abs(p.speed) * 3.6,
      gear: p.gear,
      rpm: p.rpm,
      nitro: p.nitro,
      lap: Math.min(this.player.lap, this.laps),
      laps: this.laps,
      position: standings.findIndex((s) => s.isPlayer) + 1,
      total: this.racers.length,
      time: this.raceTime,
      bestLap: this.player.bestLap,
      lastLap: this.player.lastLap,
      countdown: this.countdown > 0 ? Math.ceil(this.countdown) : null,
      drifting: p.drifting,
      offRoad: p.offRoad,
      paused: this.paused,
      camera: this.cameraMode,
      muted: this.muted,
      standings,
      minimap: { path: this.minimap.path, cars: [] },
    };
  }

  private onResize = () => this.scene.resize();

  setTimeOfDay(h: number) {
    this.scene.setTime(h);
    const n = this.scene.nightFactor;
    for (const r of this.racers) r.mesh.setNight(n);
    for (const l of this.headlights) l.intensity = n * 55;
  }

  /** used by online sync: place a translucent ghost car */
  addGhost(id: string, color: string) {
    const spec = { ...CARS[0], id: `ghost-${id}`, paint: color, name: '对手' };
    const mesh = new CarMesh(spec, this.scene.renderer, this.opts.quality !== 'perf');
    mesh.setOpacity(0.55);
    this.scene.scene.add(mesh.group);
    return mesh;
  }

  get playerState() {
    return this.player.physics.state();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    this.input.dispose();
    for (const racer of this.racers) {
      racer.mesh.group.removeFromParent();
      racer.mesh.dispose();
    }
    this.scene.dispose();
    this.audio.setMuted(true);
  }
}
