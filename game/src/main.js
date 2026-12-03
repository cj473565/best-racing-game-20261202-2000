// Ember Ridge GP: the game loop, input, race state machine and camera.
// Title -> countdown -> race -> results, with a fixed-step simulation and
// a camera that chases the player down the ridge road.

import { VIEW, STEP, LAPS, FIELD_SIZE, PLAYER_CAR, RIVALS, TRACK, BEST_KEY, CAR, CAMERA_ZOOM, PALETTE } from './config.js';
import { buildTrack, gridSlot, nearestSample } from './track.js';
import { makeCar, stepCar, collide, aiInput } from './cars.js';
import { makeScenery, makeGrass, drawWorld, drawHud, drawTitle, drawResults, drawPaused } from './render.js';
import { ensureAudio, updateAudio, toggleMute, countBeep, fanfare } from './audio.js';
import { shotScene } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const track = buildTrack();
const grass = makeGrass(track);
const scenery = makeScenery(track);

const race = {
  track, grass, scenery,
  cars: [],
  positions: [],
  skidMarks: [],
  particles: [],
  screen: 'title',
  countdown: 3,
  raceTime: 0,
  finalLapBanner: 0,
  bestEver: null,
  camera: { x: 1300, y: 900 },
  cameraSnap: false,
  shotMode: false,
  updatePositions,
  spawnSkid,
  spawnSmoke,
};

try {
  const best = localStorage.getItem(BEST_KEY);
  race.bestEver = best === null ? null : Number(best);
} catch { race.bestEver = null; }

/** Fresh grid: player last on the grid, rivals ahead, all facing the line. */
function resetRace() {
  race.cars = [];
  const specs = [PLAYER_CAR, ...RIVALS];
  const order = [3, 1, 2, 0]; // player starts last, rivals in 3-1-2 ahead
  for (let slot = 0; slot < FIELD_SIZE; slot += 1) {
    const specIndex = order[slot];
    const spec = specs[specIndex];
    const grid = gridSlot(track, slot);
    const car = makeCar(spec, grid.x, grid.y, grid.angle);
    car.number = String(slot + 1);
    car.gridSlot = slot;
    car.isPlayer = specIndex === 0;
    const near = nearestSample(track, car.x, car.y);
    car.lastIndex = near.index;
    car.progress = -(46 + Math.floor(slot / 2) * 52);
    car.totalProgress = car.progress;
    car.lapStart = 0;
    race.cars.push(car);
  }
  // Player first in the array for the HUD, rivals after.
  race.cars.sort((a, b) => (a.isPlayer ? -1 : b.isPlayer ? 1 : 0));
  race.skidMarks = [];
  race.particles = [];
  race.raceTime = 0;
  race.finalLapBanner = 0;
  race.countdown = 3;
  race.cameraSnap = true;
  updatePositions();
  setStatus('On the grid. Three laps of Ember Ridge.');
}

function updatePositions() {
  const order = [...race.cars]
    .map((c, i) => ({ i, c }))
    .sort((a, b) => {
      if (a.c.finished && b.c.finished) return a.c.finishTime - b.c.finishTime;
      if (a.c.finished) return -1;
      if (b.c.finished) return 1;
      const gap = b.c.totalProgress - a.c.totalProgress;
      if (Math.abs(gap) < 0.01) return a.c.gridSlot - b.c.gridSlot;
      return gap;
    });
  race.positions = new Array(race.cars.length);
  order.forEach((entry, rank) => { race.positions[entry.i] = rank + 1; });
}

function rearWheels(car) {
  const bx = Math.cos(car.angle);
  const by = Math.sin(car.angle);
  const lx = -by;
  const ly = bx;
  return [
    { x: car.x - bx * 14 - lx * 10, y: car.y - by * 14 - ly * 10 },
    { x: car.x - bx * 14 + lx * 10, y: car.y - by * 14 + ly * 10 },
  ];
}

function spawnSkid(car) {
  const wheels = rearWheels(car);
  for (const w of wheels) {
    race.skidMarks.push({ x1: w.x, y1: w.y, x2: w.x + Math.cos(car.angle) * 6, y2: w.y + Math.sin(car.angle) * 6, life: 1 });
  }
  if (race.skidMarks.length > 500) race.skidMarks.splice(0, race.skidMarks.length - 500);
}

function spawnSmoke(car) {
  const wheels = rearWheels(car);
  for (const w of wheels) {
    race.particles.push({ x: w.x, y: w.y, size: 7 + Math.random() * 6, life: 1, kind: 'smoke', vx: -Math.cos(car.angle) * 20, vy: -Math.sin(car.angle) * 20 });
  }
}

function spawnDust(car) {
  race.particles.push({ x: car.x, y: car.y, size: 6 + Math.random() * 5, life: 0.8, kind: 'dust', vx: 0, vy: 0 });
}

function spawnSparks(car) {
  for (let i = 0; i < 3; i += 1) {
    race.particles.push({ x: car.x + (Math.random() - 0.5) * 30, y: car.y + (Math.random() - 0.5) * 30, size: 2 + Math.random() * 2, life: 0.5, kind: 'spark', vx: (Math.random() - 0.5) * 120, vy: (Math.random() - 0.5) * 120 });
  }
}

function setStatus(text) {
  if (statusEl) statusEl.textContent = text;
}

// ---- input ----

const keys = new Set();
let lastCountBeep = 4;

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  ensureAudio();
  if (e.repeat) return;
  keys.add(e.key.toLowerCase());
  if (e.key === 'Enter') {
    if (race.screen === 'title' || race.screen === 'results') startCountdown();
  } else if (e.key.toLowerCase() === 'r') {
    if (race.screen === 'play' || race.screen === 'countdown') startCountdown();
  } else if (e.key.toLowerCase() === 'p') {
    if (race.screen === 'play') { race.screen = 'paused'; setStatus('Paused.'); }
    else if (race.screen === 'paused') { race.screen = 'play'; setStatus('Racing.'); }
  } else if (e.key.toLowerCase() === 'm') {
    toggleMute();
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('pointerdown', () => {
  ensureAudio();
  if (race.screen === 'title' || race.screen === 'results') startCountdown();
});

function playerInput() {
  const up = keys.has('arrowup') || keys.has('w');
  const down = keys.has('arrowdown') || keys.has('s');
  const left = keys.has('arrowleft') || keys.has('a');
  const right = keys.has('arrowright') || keys.has('d');
  return {
    throttle: up ? 1 : 0,
    brake: down,
    steer: (left ? -1 : 0) + (right ? 1 : 0),
  };
}

function startCountdown() {
  resetRace();
  race.screen = 'countdown';
  race.countdown = 3;
  lastCountBeep = 4;
  setStatus('Lights out in three...');
}

// ---- simulation ----

function stepRace(dt) {
  if (race.screen === 'countdown') {
    const before = Math.ceil(race.countdown);
    race.countdown -= dt;
    const now = Math.ceil(race.countdown);
    if (now !== before && now >= 1 && now < lastCountBeep) {
      lastCountBeep = now;
      countBeep(false);
    }
    if (race.countdown <= 0) {
      race.screen = 'play';
      race.raceTime = 0;
      for (const car of race.cars) car.lapStart = 0;
      countBeep(true);
      setStatus('GO! Three laps of Ember Ridge.');
    }
    return;
  }
  if (race.screen !== 'play') return;
  race.raceTime += dt;
  if (race.finalLapBanner > 0) race.finalLapBanner -= dt;

  for (let i = 0; i < race.cars.length; i += 1) {
    const car = race.cars[i];
    if (car.finished) continue;
    const input = car.isPlayer
      ? playerInput()
      : aiInput(car, track, race.raceTime, race.cars[0].totalProgress);
    stepCar(car, input, track, dt);
    if (car.lapJustChanged) {
      const lapTime = race.raceTime - car.lapStart;
      car.lastLap = lapTime;
      if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lapStart = race.raceTime;
      if (car.isPlayer && car.lap === LAPS) {
        race.finalLapBanner = 3;
        setStatus('Final lap!');
      }
    }
    if (car.progress >= LAPS * track.total && !car.finished) {
      car.finished = true;
      car.finishTime = race.raceTime;
      if (car.isPlayer) {
        fanfare();
        if (race.bestEver === null || car.finishTime < race.bestEver) {
          race.bestEver = car.finishTime;
          try { localStorage.setItem(BEST_KEY, String(car.finishTime)); } catch { /* private mode */ }
        }
      }
    }
    if (car.drifting) { spawnSkid(car); spawnSmoke(car); }
    if (car.offTrack && Math.abs(car.speed) > 120) spawnDust(car);
    if (car.sparks > 0) { spawnSparks(car); car.sparks -= 1; }
  }
  for (let a = 0; a < race.cars.length; a += 1) {
    for (let b = a + 1; b < race.cars.length; b += 1) collide(race.cars[a], race.cars[b]);
  }
  updatePositions();

  // Skid marks fade; particles drift and fade.
  for (const m of race.skidMarks) m.life -= dt * 0.06;
  race.skidMarks = race.skidMarks.filter((m) => m.life > 0);
  for (const p of race.particles) {
    p.life -= dt * 1.4;
    p.x += (p.vx || 0) * dt;
    p.y += (p.vy || 0) * dt;
  }
  race.particles = race.particles.filter((p) => p.life > 0);

  if (race.cars[0].finished) {
    // Let the rivals trickle home, then show the standings.
    const allDone = race.cars.every((c) => c.finished);
    if (allDone || race.raceTime - race.cars[0].finishTime > 12) {
      for (const car of race.cars) {
        if (!car.finished) {
          car.finished = true;
          const remaining = (LAPS * track.total - car.progress) / Math.max(60, car.speed);
          car.finishTime = race.raceTime + remaining;
        }
      }
      updatePositions();
      race.screen = 'results';
      setStatus(`Finished ${race.positions[0] === 1 ? 'first' : 'in position ' + race.positions[0]}.`);
    }
  }
}

function updateCamera(dt) {
  const player = race.cars[0];
  const lookX = player.x + Math.cos(player.angle) * Math.abs(player.speed) * 0.22;
  const lookY = player.y + Math.sin(player.angle) * Math.abs(player.speed) * 0.22;
  if (race.cameraSnap) {
    race.camera.x = lookX;
    race.camera.y = lookY;
    race.cameraSnap = false;
    return;
  }
  const k = 1 - Math.exp(-5 * dt);
  race.camera.x += (lookX - race.camera.x) * k;
  race.camera.y += (lookY - race.camera.y) * k;
  // Keep the view inside the world, accounting for the zoom.
  const halfW = VIEW.width / 2 / CAMERA_ZOOM;
  const halfH = VIEW.height / 2 / CAMERA_ZOOM;
  race.camera.x = Math.max(halfW, Math.min(2600 - halfW, race.camera.x));
  race.camera.y = Math.max(halfH, Math.min(1800 - halfH, race.camera.y));
}

function draw() {
  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawWorld(ctx, race, race.camera);
  if (race.screen === 'title') drawTitle(ctx, race);
  else if (race.screen === 'results') drawResults(ctx, race);
  else if (race.screen === 'paused') { drawHud(ctx, race); drawPaused(ctx); }
  else { drawHud(ctx, race); }
}

// ---- boot ----

resetRace();

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  race.shotMode = true;
  const scene = shotScene(race, shot);
  if (scene) {
    updateCamera(1);
    draw();
    setStatus(`Staged shot: ${shot}.`);
  } else {
    draw();
  }
} else {
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += dt;
    while (acc >= STEP) {
      stepRace(STEP);
      acc -= STEP;
    }
    updateCamera(dt);
    const player = race.cars[0];
    updateAudio(player.speed, player.topSpeed, player.throttle, player.drifting, player.offTrack);
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
