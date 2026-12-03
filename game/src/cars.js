// Cars: one arcade physics model for every car on the grid, plus the AI
// driver that steers the rivals (and, for screenshots, the player).

import { CAR, STEP, TRACK } from './config.js';
import { nearestSample, pointAhead } from './track.js';

/** A fresh car on the grid, facing down the track. */
export function makeCar(spec, x, y, angle) {
  return {
    name: spec.name,
    color: spec.color,
    dark: spec.dark,
    topSpeed: spec.topSpeed,
    accel: spec.accel,
    brake: spec.brake ?? 520,
    grip: spec.grip,
    turn: spec.turn,
    skill: spec.skill ?? 1,
    x, y, angle,
    speed: 0,
    slideX: 0,
    slideY: 0,
    throttle: 0,
    steer: 0,
    braking: false,
    drifting: false,
    offTrack: false,
    lap: 1,
    progress: 0,
    totalProgress: 0,
    lastIndex: 0,
    wrongWay: false,
    finished: false,
    finishTime: null,
    lapStart: 0,
    lastLap: null,
    bestLap: null,
    sparks: 0,
  };
}

/**
 * One fixed step of arcade driving. `input` is {throttle 0..1, brake, steer -1..1}.
 * Forward speed builds with the throttle; steering bites harder the faster
 * you go, then fades near the top speed; grass drags and slides.
 */
export function stepCar(car, input, track, dt) {
  const near = nearestSample(track, car.x, car.y);
  car.offTrack = Math.abs(near.lateral) > TRACK.halfWidth;
  const grip = car.offTrack ? car.grip * 0.45 : car.grip;
  const drag = car.offTrack ? 0.9 : 0.25;

  // Longitudinal: throttle up, brake hard, rolling drag always.
  if (input.throttle > 0) car.speed += car.accel * input.throttle * dt * (car.offTrack ? 0.45 : 1);
  if (input.brake) car.speed -= car.brake * dt;
  car.speed -= car.speed * drag * dt;
  if (car.speed < 0) car.speed = Math.max(car.speed, -90);
  const cap = car.offTrack ? car.topSpeed * 0.55 : car.topSpeed;
  if (car.speed > cap) car.speed = cap;

  // Steering: full lock at crawl, eased off at speed so fast corners stay stable.
  const steerAuthority = Math.min(1, Math.abs(car.speed) / 120) * (1 - Math.min(0.55, Math.abs(car.speed) / car.topSpeed * 0.55));
  car.angle += input.steer * car.turn * steerAuthority * dt * (car.speed < 0 ? -1 : 1);

  // Velocity: mostly forward, a little sideways when the tail steps out.
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const forward = car.speed;
  // Recompute lateral slide from the steering: hard steering at speed breaks traction.
  const latDecay = Math.exp(-grip * dt);
  const slideTarget = -input.steer * Math.min(90, Math.abs(car.speed) * 0.28) * (car.offTrack ? 1.6 : 1);
  car.slideX = car.slideX * latDecay + slideTarget * (1 - latDecay) * 0.55;
  car.drifting = Math.abs(car.slideX) > 34 && Math.abs(car.speed) > 180;
  const lx = -fy;
  const ly = fx;
  const vx = fx * forward + lx * car.slideX;
  const vy = fy * forward + ly * car.slideX;
  car.x += vx * dt;
  car.y += vy * dt;

  // Lap / progress bookkeeping from the nearest centreline sample.
  const idx = near.index;
  const total = track.total;
  const prev = car.lastIndex;
  let delta = idx - prev;
  if (delta > track.count / 2) delta -= track.count;
  if (delta < -track.count / 2) delta += track.count;
  const stepDist = total / track.count;
  car.progress += delta * stepDist;
  car.lastIndex = idx;
  const lapFloat = car.progress / total;
  const newLap = car.progress < 0 ? 1 : Math.floor(lapFloat) + 1;
  if (newLap !== car.lap && delta > 0) {
    car.lapJustChanged = true;
    car.lap = newLap;
  } else {
    car.lapJustChanged = false;
  }
  car.totalProgress = car.progress;
  // Wrong way: moving against the centreline's direction while at speed.
  const tx = Math.cos(near.angle);
  const ty = Math.sin(near.angle);
  const along = vx * tx + vy * ty;
  car.wrongWay = along < -40 && car.speed > 60;
  car.throttle = input.throttle;
  car.steer = input.steer;
  car.braking = input.brake;
}

/** Push two overlapping cars apart and trade a little speed; returns true on contact. */
export function collide(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = CAR.radius * 2 - 4;
  if (d === 0 || d >= min) return false;
  const push = (min - d) / 2;
  const nx = dx / d;
  const ny = dy / d;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const swap = (a.speed + b.speed) / 2;
  a.speed = a.speed * 0.82 + swap * 0.12;
  b.speed = b.speed * 0.82 + swap * 0.12;
  a.sparks = 6;
  b.sparks = 6;
  return true;
}

/**
 * The AI driver: chase a point ahead on the racing line, brake for the
 * corner after it, and mind the rubber band so the field stays close.
 */
export function aiInput(car, track, raceTime, playerProgress) {
  const near = nearestSample(track, car.x, car.y);
  const look = 90 + Math.abs(car.speed) * 0.55;
  const target = pointAhead(track, near.index, look);
  // Aim slightly inside the corner: cut the apex when the road bends.
  const apex = Math.max(-1, Math.min(1, target.curve * 6)) * -TRACK.halfWidth * 0.35;
  const tx = target.x - Math.sin(target.angle) * apex;
  const ty = target.y + Math.cos(target.angle) * apex;
  const dx = tx - car.x;
  const dy = ty - car.y;
  const wantAngle = Math.atan2(dy, dx);
  let diff = wantAngle - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.2));

  // Corner speed: the tighter the bend ahead, the earlier the lift.
  const ahead = pointAhead(track, near.index, 190);
  const cornerSpeed = 150 + (1 - Math.min(1, Math.abs(ahead.curve) * 3.2)) * 300;
  let top = Math.min(car.topSpeed, cornerSpeed) * car.skill;
  // Rubber band: reel the leader in, ease off when well clear.
  if (playerProgress !== null) {
    const gap = playerProgress - car.totalProgress;
    if (gap > 350) top *= 1.07;
    else if (gap < -450) top *= 0.93;
  }
  const throttle = car.speed < top ? 1 : 0;
  const brake = car.speed > top + 40 || Math.abs(diff) > 1.1;
  return { throttle, brake, steer };
}
