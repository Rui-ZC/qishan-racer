import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  const { CarPhysics, NEUTRAL } = await vite.ssrLoadModule('/src/game/car.ts');
  const { AIDriver } = await vite.ssrLoadModule('/src/game/ai.ts');
  const { Track } = await vite.ssrLoadModule('/src/game/track.ts');
  const { MAPS } = await vite.ssrLoadModule('/src/data/maps.ts');
  const { CARS } = await vite.ssrLoadModule('/src/data/cars.ts');
  const free = { collide: () => null };
  const straight = { widthAtIndex: () => 30, project: () => ({ index: 0, s: 0, lateral: 0, heading: 0 }) };
  const run = (car, controls, seconds, track = straight, world = free, frequency = 60) => {
    for (let i = 0; i < seconds * frequency; i++) car.update(1 / frequency, { ...NEUTRAL, ...controls }, world, track);
    return car;
  };
  for (const spec of CARS) {
    const right = run(run(new CarPhysics(spec), { throttle: 1 }, 1.6), { throttle: 1, steer: 1 }, 1);
    const left = run(run(new CarPhysics(spec), { throttle: 1 }, 1.6), { throttle: 1, steer: -1 }, 1);
    assert(right.x < -2 && right.yaw < 0 && right.steerAngle < 0, `${spec.id}: right must follow camera-right`);
    assert(left.x > 2 && left.yaw > 0 && left.steerAngle > 0, `${spec.id}: left must follow camera-left`);
    assert(Math.abs(left.x + right.x) < 0.01, 'Steering must be symmetric');

    const coast = run(new CarPhysics(spec), { throttle: 1 }, 3);
    assert(coast.speed > 15 && coast.speed < 35, `${spec.id}: acceleration out of control`);
    const stopped = run(coast, { brake: 1 }, 1.8);
    assert(stopped.speed < 15, 'Service brakes must decelerate');
    const reverse = run(new CarPhysics(spec), { brake: 1 }, 1.5);
    assert(reverse.speed < -2 && reverse.gear === 0, 'Reverse must engage from rest');
    const slowFrames = run(new CarPhysics(spec), { throttle: 1 }, 3, straight, free, 24);
    const fastFrames = run(new CarPhysics(spec), { throttle: 1 }, 3, straight, free, 120);
    assert(Math.abs(slowFrames.z - fastFrames.z) < 0.02, 'Frame rate must not alter straight-line progress');
  }
  const wall = { collide: (_x, z, radius) => z + radius > 19
    ? { nx: 0, nz: -1, depth: z + radius - 19, strength: 1 }
    : null };
  const hit = run(new CarPhysics(CARS[0]), { throttle: 1 }, 3.2, straight, wall);
  assert(hit.z + hit.radius <= 19 && hit.speed < 3, 'Cars must stop at building facades');

  for (const map of MAPS) {
    const track = new Track(map.track, map.width, undefined, map.roadWidths);
    const widths = track.points.map((_point, i) => track.widthAtIndex(i));
    assert(Math.min(...widths) < map.width && Math.max(...widths) > map.width);
    assert(widths.every((width, i) => Math.abs(width - widths[(i + 1) % widths.length]) < 0.3));
    assert(Math.abs(widths[0] - map.roadWidths[0]) < 0.01);
    const driver = new AIDriver(track, 0, 0.64);
    const car = new CarPhysics(CARS[0]);
    const start = track.sampleAt(0);
    car.reset(start.x, start.z, start.heading, 0);
    let progress = 0;
    let grass = 0;
    let time = 0;
    while (time < 220 && progress < track.length) {
      const state = { x: car.x, z: car.z, s: car.s };
      const ctrl = driver.control(car.x, car.z, car.yaw, car.speed, car.topSpeed, [state], state, car.hint);
      car.update(1 / 60, ctrl, free, track);
      const half = track.length / 2;
      progress += ((car.s - state.s + half + track.length) % track.length) - half;
      grass += Number(car.offRoad) / 60;
      time += 1 / 60;
    }
    assert(progress >= track.length, `${map.id}: AI did not complete a lap`);
    assert(grass < time * 0.12, `${map.id}: AI spent too much time off road`);
    console.log(`${map.id}: ${time.toFixed(1)} s per lap, ${grass.toFixed(1)} s off the road`);
  }
  console.log('Steering, braking, reverse, frame-rate invariance, impact and AI checks passed.');
} finally {
  await vite.close();
}
