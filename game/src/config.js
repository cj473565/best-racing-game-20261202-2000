// Every tuning number, colour and track shape in one place.
// The world is a fixed 2600x1800 logical area; the renderer follows the
// player car with a camera, so no rule below depends on the screen size.

export const VIEW = { width: 1280, height: 800 };

/** How close the camera sits: the world is drawn 15% larger than life. */
export const CAMERA_ZOOM = 1.15;

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps to the chequered flag. */
export const LAPS = 3;

/** How many cars share the grid, player included. */
export const FIELD_SIZE = 4;

/** Track ribbon: half-width of the asphalt, and the grass shoulder beyond it. */
export const TRACK = { halfWidth: 62, shoulder: 26, curb: 10 };

/** Control points of the Ember Ridge loop, clockwise, start/finish on the bottom straight. */
export const TRACK_POINTS = [
  [400, 1350], [1100, 1500], [1800, 1420], [2200, 1050], [2150, 650],
  [1750, 420], [1200, 480], [950, 780], [1150, 1050], [800, 1180],
  [450, 1000],
];

/** The car the player drives: ember orange, quick off the line. */
export const PLAYER_CAR = {
  name: 'You',
  color: '#ff6a2a',
  dark: '#c73e0d',
  topSpeed: 430,
  accel: 300,
  brake: 520,
  grip: 8.5,
  turn: 2.55,
};

/** The three rivals, each with a different temperament. */
export const RIVALS = [
  { name: 'Vex', color: '#3fa7ff', dark: '#1d6fc4', topSpeed: 438, accel: 285, grip: 8.2, turn: 2.5, skill: 0.97 },
  { name: 'Mira', color: '#ffd23f', dark: '#c79a12', topSpeed: 426, accel: 305, grip: 8.8, turn: 2.65, skill: 0.99 },
  { name: 'Juno', color: '#7ee081', dark: '#3f9e4d', topSpeed: 420, accel: 295, grip: 8.4, turn: 2.6, skill: 0.94 },
];

export const CAR = { length: 34, width: 18, radius: 17 };

export const PALETTE = {
  grass: '#3d7a34',
  grassDark: '#356b2d',
  grassLight: '#478a3c',
  asphalt: '#3a3d44',
  asphaltEdge: '#2e3138',
  curbA: '#e8e4da',
  curbB: '#c8352c',
  startLine: '#f2f0e8',
  sand: '#c9a86a',
  tree: '#2c5c26',
  treeTop: '#4a8a3a',
  tire: '#22242a',
  tireRing: '#3c3f47',
  hudPanel: 'rgba(12, 16, 22, 0.72)',
  hudText: '#f4f6f8',
  hudMuted: '#aab4c0',
  hudGold: '#ffd23f',
  smoke: 'rgba(220, 220, 220, 0.55)',
  dust: 'rgba(201, 168, 106, 0.6)',
  spark: '#ffd76a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total time is kept between visits (this browser only). */
export const BEST_KEY = 'ember-ridge-gp.best';
