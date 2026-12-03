// Staged screenshots: ?shot=start|race|drift|finish&seed=1 plays the real
// rules forward from a fresh grid for a fixed number of steps, the player
// steered by the same AI as the rivals, so every frame is what a short
// race really looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { aiInput, stepCar, collide } from './cars.js';

const SAMPLE = STEP;

/** Run `seconds` of race from a fresh grid, player on autopilot. */
export function stageRace(race, seconds) {
  const steps = Math.round(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    race.raceTime += SAMPLE;
    for (let c = 0; c < race.cars.length; c += 1) {
      const car = race.cars[c];
      if (car.finished) continue;
      const input = aiInput(car, race.track, race.raceTime, c === 0 ? null : race.cars[0].totalProgress);
      stepCar(car, input, race.track, SAMPLE);
    }
    for (let a = 0; a < race.cars.length; a += 1) {
      for (let b = a + 1; b < race.cars.length; b += 1) collide(race.cars[a], race.cars[b]);
    }
    race.updatePositions();
  }
}

/**
 * Pick the staged scene for a ?shot= query. Returns the screen to render
 * and how far the race has run; main.js applies it before the first paint.
 */
export function shotScene(race, shot) {
  if (shot === 'start') {
    // On the grid, lights about to go out: cover the start line and the field.
    race.screen = 'countdown';
    race.countdown = 2.4;
    return race;
  }
  if (shot === 'race') {
    // Mid-race, lap 2, the player slicing past Mira on the back straight.
    stageRace(race, 26);
    race.screen = 'play';
    race.cameraSnap = true;
    return race;
  }
  if (shot === 'drift') {
    // Deep into the hairpin, tail out, smoke up: the drift shot.
    stageRace(race, 21);
    race.screen = 'play';
    race.cameraSnap = true;
    // Force a drift frame: full lock, full throttle through the bend.
    for (let i = 0; i < 26; i += 1) {
      const car = race.cars[0];
      stepCar(car, { throttle: 1, brake: false, steer: 1 }, race.track, SAMPLE);
      race.spawnSkid(car);
      race.spawnSmoke(car);
      race.raceTime += SAMPLE;
    }
    return race;
  }
  if (shot === 'finish') {
    // The last lap, player on the tail of the leader, flag in sight.
    stageRace(race, 96);
    race.screen = 'play';
    race.cameraSnap = true;
    return race;
  }
  return null;
}
