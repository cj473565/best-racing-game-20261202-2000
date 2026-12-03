// The Ember Ridge loop: a closed Catmull-Rom spline through TRACK_POINTS,
// sampled into a dense centreline with cumulative distance, so cars, laps
// and the minimap all speak in "metres along the track".

import { TRACK_POINTS, TRACK } from './config.js';

/** Distance between consecutive samples, in world units. */
const SAMPLE_STEP = 8;

/** One point on the centreline, with its heading and distance from the start. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled centreline once; everything else reads from it. */
export function buildTrack() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const raw = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(4, Math.round(segLen / SAMPLE_STEP));
    for (let s = 0; s < steps; s += 1) raw.push(catmullRom(p0, p1, p2, p3, s / steps));
  }
  // Resample to even spacing so "distance along" is uniform.
  const samples = [];
  let dist = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.round(seg / SAMPLE_STEP));
    for (let s = 0; s < steps; s += 1) {
      const t = s / steps;
      const x = a[0] + (b[0] - a[0]) * t;
      const y = a[1] + (b[1] - a[1]) * t;
      samples.push({ x, y, dist, angle: 0, curve: 0 });
      dist += seg / steps;
    }
  }
  const total = dist;
  const count = samples.length;
  for (let i = 0; i < count; i += 1) {
    const s = samples[i];
    const next = samples[(i + 1) % count];
    const prev = samples[(i - 1 + count) % count];
    s.angle = Math.atan2(next.y - prev.y, next.x - prev.x);
    // Curvature from the heading change over a 60-unit window: the AI brakes for it.
    const ahead = samples[(i + 8) % count];
    const behind = samples[(i - 8 + count) % count];
    let turn = Math.atan2(ahead.y - s.y, ahead.x - s.x) - Math.atan2(s.y - behind.y, s.x - behind.x);
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    s.curve = turn;
  }
  return { samples, total, count };
}

/** Nearest centreline sample to a point; brute force is cheap at this density. */
export function nearestSample(track, x, y) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < track.count; i += 1) {
    const s = track.samples[i];
    const dx = s.x - x;
    const dy = s.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  const s = track.samples[best];
  return { index: best, dist: s.dist, lateral: lateralOffset(s, x, y), gap: Math.sqrt(bestD) };
}

/** Signed sideways distance from the centreline: negative is left of travel. */
function lateralOffset(sample, x, y) {
  const dx = x - sample.x;
  const dy = y - sample.y;
  return -Math.sin(sample.angle) * dx + Math.cos(sample.angle) * dy;
}

/** True when the point is on the asphalt (or its shoulder). */
export function onTrack(track, x, y) {
  const near = nearestSample(track, x, y);
  return { on: Math.abs(near.lateral) <= TRACK.halfWidth + TRACK.shoulder, gap: near.gap, lateral: near.lateral, index: near.index };
}

/** Point `ahead` units along the track from sample `index`, plus its heading. */
export function pointAhead(track, index, ahead) {
  const stepDist = track.total / track.count;
  const steps = Math.round(ahead / stepDist);
  const wrapped = ((index + steps) % track.count + track.count) % track.count;
  const s = track.samples[wrapped];
  return { x: s.x, y: s.y, angle: s.angle, curve: s.curve };
}

/** Grid slot for a car: staggered rows behind the start line. */
export function gridSlot(track, slot) {
  const row = Math.floor(slot / 2);
  const side = slot % 2 === 0 ? -1 : 1;
  const back = 46 + row * 52;
  const s = track.samples[0];
  const behind = pointAhead(track, 0, -back);
  const nx = -Math.sin(behind.angle) * side * 30;
  const ny = Math.cos(behind.angle) * side * 30;
  return { x: behind.x + nx, y: behind.y + ny, angle: behind.angle };
}
