// Drawing: the world (grass, ribbon, curbs, start line, trees), the cars,
// skid marks and particles, and every screen the player sees (title,
// countdown, HUD, minimap, results). All art is drawn, never loaded.

import { VIEW, TRACK, PALETTE, FONT, LAPS, CAMERA_ZOOM } from './config.js';

/** Tiny seeded RNG so the scenery is the same every load. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Scatter trees and tyre stacks clear of the ribbon, once, at boot. */
export function makeScenery(track) {
  const rand = mulberry32(20261202);
  const trees = [];
  const tires = [];
  const worldW = 2600;
  const worldH = 1800;
  const clearance = TRACK.halfWidth + TRACK.shoulder + 46;
  for (let i = 0; i < 900; i += 1) {
    const x = rand() * worldW;
    const y = rand() * worldH;
    let clear = true;
    for (let s = 0; s < track.count; s += 14) {
      const p = track.samples[s];
      const dx = p.x - x;
      const dy = p.y - y;
      if (dx * dx + dy * dy < clearance * clearance) { clear = false; break; }
    }
    if (!clear) continue;
    const r = rand();
    if (r < 0.62) trees.push({ x, y, size: 14 + rand() * 16 });
    else if (r < 0.78) tires.push({ x, y, size: 10 + rand() * 6 });
  }
  return { trees, tires };
}

/** The grass, pre-rendered once to an offscreen canvas. */
export function makeGrass(track) {
  const c = document.createElement('canvas');
  c.width = 2600;
  c.height = 1800;
  const g = c.getContext('2d');
  g.fillStyle = PALETTE.grass;
  g.fillRect(0, 0, 2600, 1800);
  const rand = mulberry32(777);
  for (let i = 0; i < 2600; i += 1) {
    g.fillStyle = rand() < 0.5 ? PALETTE.grassDark : PALETTE.grassLight;
    g.globalAlpha = 0.12 + rand() * 0.16;
    const r = 12 + rand() * 42;
    g.beginPath();
    g.arc(rand() * 2600, rand() * 1800, r, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  // A sandy run-off outside the hairpin, where the brave end up.
  const hair = track.samples[Math.floor(track.count * 0.42)];
  g.fillStyle = PALETTE.sand;
  g.globalAlpha = 0.85;
  g.beginPath();
  g.arc(hair.x, hair.y, 130, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;
  return c;
}

function trackPath(g, track) {
  g.beginPath();
  const s0 = track.samples[0];
  g.moveTo(s0.x, s0.y);
  for (let i = 1; i < track.count; i += 1) g.lineTo(track.samples[i].x, track.samples[i].y);
  g.closePath();
}

function drawStartLine(g, track) {
  const s = track.samples[0];
  const nx = -Math.sin(s.angle);
  const ny = Math.cos(s.angle);
  const hw = TRACK.halfWidth;
  const rows = 2;
  const cols = 8;
  for (let r = 0; r < rows; r += 1) {
    for (let cI = 0; cI < cols; cI += 1) {
      const across = -hw + (cI + 0.5) * (hw * 2 / cols);
      const along = (r - 0.5) * 9;
      const cx = s.x + Math.cos(s.angle) * along + nx * across;
      const cy = s.y + Math.sin(s.angle) * along + ny * across;
      g.fillStyle = (r + cI) % 2 === 0 ? PALETTE.startLine : '#14161a';
      g.save();
      g.translate(cx, cy);
      g.rotate(s.angle);
      g.fillRect(-4.5, -hw / cols, 9, hw * 2 / cols);
      g.restore();
    }
  }
}

function drawCar(g, car) {
  g.save();
  g.translate(car.x, car.y);
  g.rotate(car.angle);
  // Wheels.
  g.fillStyle = '#101216';
  const wl = 16;
  const ww = 7;
  g.fillRect(9, -11, wl, ww);
  g.fillRect(9, 5, wl, ww);
  g.fillRect(-14, -11, wl, ww);
  g.fillRect(-14, 5, wl, ww);
  // Body.
  g.fillStyle = car.dark;
  roundRect(g, -18, -10, 36, 20, 6);
  g.fill();
  g.fillStyle = car.color;
  roundRect(g, -17, -9, 34, 18, 5);
  g.fill();
  // Nose stripe and cockpit.
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.fillRect(8, -2.5, 8, 5);
  g.fillStyle = '#18202c';
  roundRect(g, -4, -6.5, 12, 13, 4);
  g.fill();
  g.fillStyle = 'rgba(180,220,255,0.7)';
  roundRect(g, -2, -5, 7, 10, 3);
  g.fill();
  // Rear wing.
  g.fillStyle = car.dark;
  g.fillRect(-19, -11, 4, 22);
  // Number roundel on the roof.
  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.beginPath();
  g.arc(-8, 0, 5, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#14161a';
  g.font = 'bold 7px ' + FONT;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(car.number, -8, 0.5);
  g.restore();
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** The world, in world coordinates, under the camera. */
export function drawWorld(g, race, camera) {
  const { track, grass, scenery, skidMarks, particles, cars } = race;
  g.save();
  g.translate(VIEW.width / 2, VIEW.height / 2);
  g.scale(CAMERA_ZOOM, CAMERA_ZOOM);
  g.translate(-camera.x, -camera.y);
  g.drawImage(grass, 0, 0);
  // Tyre stacks.
  for (const t of scenery.tires) {
    g.fillStyle = PALETTE.tire;
    g.beginPath();
    g.arc(t.x, t.y, t.size, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = PALETTE.tireRing;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(t.x, t.y, t.size * 0.55, 0, Math.PI * 2);
    g.stroke();
  }
  // Asphalt ribbon.
  g.lineJoin = 'round';
  g.lineCap = 'round';
  trackPath(g, track);
  g.strokeStyle = PALETTE.asphaltEdge;
  g.lineWidth = (TRACK.halfWidth + TRACK.shoulder) * 2;
  g.stroke();
  trackPath(g, track);
  g.strokeStyle = PALETTE.asphalt;
  g.lineWidth = TRACK.halfWidth * 2;
  g.stroke();
  // Red/white curbs on both edges.
  for (const side of [-1, 1]) {
    g.save();
    g.setLineDash([26, 26]);
    g.lineDashOffset = side > 0 ? 0 : 26;
    trackPath(g, track);
    g.strokeStyle = side > 0 ? PALETTE.curbA : PALETTE.curbB;
    g.lineWidth = TRACK.curb;
    g.stroke();
    g.restore();
  }
  // Centre dashes.
  g.save();
  g.setLineDash([30, 46]);
  trackPath(g, track);
  g.strokeStyle = 'rgba(232, 228, 218, 0.5)';
  g.lineWidth = 3;
  g.stroke();
  g.restore();
  drawStartLine(g, track);
  // Trees.
  for (const t of scenery.trees) {
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.beginPath();
    g.ellipse(t.x + 4, t.y + 5, t.size, t.size * 0.7, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = PALETTE.tree;
    g.beginPath();
    g.arc(t.x, t.y, t.size, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = PALETTE.treeTop;
    g.beginPath();
    g.arc(t.x - t.size * 0.25, t.y - t.size * 0.25, t.size * 0.55, 0, Math.PI * 2);
    g.fill();
  }
  // Skid marks.
  for (const m of skidMarks) {
    g.save();
    g.globalAlpha = Math.max(0, m.life);
    g.strokeStyle = '#17191d';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(m.x1, m.y1);
    g.lineTo(m.x2, m.y2);
    g.stroke();
    g.restore();
  }
  // Particles: smoke, dust, sparks.
  for (const p of particles) {
    g.save();
    g.globalAlpha = Math.max(0, p.life);
    g.fillStyle = p.kind === 'spark' ? PALETTE.spark : p.kind === 'dust' ? PALETTE.dust : PALETTE.smoke;
    g.beginPath();
    g.arc(p.x, p.y, p.size * (1.6 - p.life * 0.6), 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  // Cars, slowest first so the leader paints last.
  const ordered = [...cars].sort((a, b) => a.totalProgress - b.totalProgress);
  for (const car of ordered) drawCar(g, car);
  g.restore();
}

function panel(g, x, y, w, h) {
  g.fillStyle = PALETTE.hudPanel;
  roundRect(g, x, y, w, h, 10);
  g.fill();
}

export function fmtTime(t) {
  if (t === null || t === undefined || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

/** The HUD, in screen coordinates. */
export function drawHud(g, race) {
  const player = race.cars[0];
  const pos = race.positions[0];
  g.textBaseline = 'alphabetic';
  // Top-left: lap and position.
  panel(g, 16, 16, 168, 86);
  g.fillStyle = PALETTE.hudMuted;
  g.font = '600 12px ' + FONT;
  g.textAlign = 'left';
  g.fillText('LAP', 30, 38);
  g.fillStyle = PALETTE.hudText;
  g.font = 'bold 26px ' + FONT;
  g.fillText(`${Math.min(player.lap, LAPS)}/${LAPS}`, 30, 66);
  g.fillStyle = PALETTE.hudGold;
  g.font = 'bold 26px ' + FONT;
  g.textAlign = 'right';
  g.fillText(ordinal(pos), 170, 66);
  g.fillStyle = PALETTE.hudMuted;
  g.font = '600 12px ' + FONT;
  g.textAlign = 'left';
  g.fillText('POSITION', 30, 90);
  // Top-centre: race clock and best lap.
  g.textAlign = 'center';
  g.fillStyle = PALETTE.hudText;
  g.font = 'bold 30px ' + FONT;
  g.fillText(fmtTime(race.raceTime), VIEW.width / 2, 52);
  g.fillStyle = PALETTE.hudMuted;
  g.font = '600 12px ' + FONT;
  const best = player.bestLap !== null ? fmtTime(player.bestLap) : (race.bestEver !== null ? `BEST ${fmtTime(race.bestEver)}` : 'BEST --:--.---');
  g.fillText(`LAST ${fmtTime(player.lastLap)}   ·   ${best}`, VIEW.width / 2, 74);
  // Bottom-right: speed.
  panel(g, VIEW.width - 196, VIEW.height - 96, 180, 80);
  g.fillStyle = PALETTE.hudText;
  g.font = 'bold 44px ' + FONT;
  g.textAlign = 'right';
  g.fillText(String(Math.round(Math.abs(player.speed) * 0.9)), VIEW.width - 52, VIEW.height - 40);
  g.fillStyle = PALETTE.hudMuted;
  g.font = '600 13px ' + FONT;
  g.textAlign = 'left';
  g.fillText('km/h', VIEW.width - 46, VIEW.height - 40);
  // Throttle bar under the speed.
  const bw = 148;
  g.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(g, VIEW.width - 180, VIEW.height - 30, bw, 8, 4);
  g.fill();
  g.fillStyle = player.braking ? '#e5534b' : PALETTE.hudGold;
  const frac = Math.min(1, Math.abs(player.speed) / player.topSpeed);
  if (frac > 0.01) {
    roundRect(g, VIEW.width - 180, VIEW.height - 30, bw * frac, 8, 4);
    g.fill();
  }
  // Messages.
  g.textAlign = 'center';
  if (race.screen === 'countdown') {
    g.fillStyle = PALETTE.hudText;
    g.font = 'bold 120px ' + FONT;
    const n = race.countdown > 0.5 ? Math.ceil(race.countdown) : 'GO!';
    g.fillText(String(n), VIEW.width / 2, VIEW.height / 2 + 40);
  } else if (race.screen === 'play') {
    if (player.wrongWay) {
      g.fillStyle = '#ff5a4e';
      g.font = 'bold 34px ' + FONT;
      g.fillText('WRONG WAY', VIEW.width / 2, 130);
    } else if (race.finalLapBanner > 0) {
      g.fillStyle = PALETTE.hudGold;
      g.font = 'bold 34px ' + FONT;
      g.fillText('FINAL LAP', VIEW.width / 2, 130);
    }
  }
  drawMinimap(g, race);
}

/** The minimap: the whole loop, top-right, with a dot per car. */
export function drawMinimap(g, race) {
  const w = 190;
  const h = 132;
  const x0 = VIEW.width - w - 16;
  const y0 = 16;
  panel(g, x0, y0, w, h);
  const scale = Math.min((w - 24) / 2600, (h - 24) / 1800);
  const ox = x0 + (w - 2600 * scale) / 2;
  const oy = y0 + (h - 1800 * scale) / 2;
  g.strokeStyle = 'rgba(244,246,248,0.85)';
  g.lineWidth = 2.5;
  g.lineJoin = 'round';
  g.beginPath();
  const s0 = race.track.samples[0];
  g.moveTo(ox + s0.x * scale, oy + s0.y * scale);
  for (let i = 8; i < race.track.count; i += 8) {
    const s = race.track.samples[i];
    g.lineTo(ox + s.x * scale, oy + s.y * scale);
  }
  g.closePath();
  g.stroke();
  for (let i = 0; i < race.cars.length; i += 1) {
    const car = race.cars[i];
    g.fillStyle = car.color;
    g.beginPath();
    g.arc(ox + car.x * scale, oy + car.y * scale, i === 0 ? 5 : 3.5, 0, Math.PI * 2);
    g.fill();
    if (i === 0) {
      g.strokeStyle = '#fff';
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(ox + car.x * scale, oy + car.y * scale, 7, 0, Math.PI * 2);
      g.stroke();
    }
  }
}

export function drawTitle(g, race) {
  g.fillStyle = 'rgba(10, 14, 18, 0.55)';
  g.fillRect(0, 0, VIEW.width, VIEW.height);
  g.textAlign = 'center';
  g.fillStyle = PALETTE.hudGold;
  g.font = 'bold 64px ' + FONT;
  g.fillText('EMBER RIDGE GP', VIEW.width / 2, 250);
  g.fillStyle = PALETTE.hudText;
  g.font = '600 22px ' + FONT;
  g.fillText('Three laps. Four cars. One ridge road with no mercy.', VIEW.width / 2, 296);
  g.fillStyle = PALETTE.hudMuted;
  g.font = '16px ' + FONT;
  g.fillText('↑ / W accelerate    ↓ / S brake    ← → / A D steer    R restart    P pause    M mute', VIEW.width / 2, 350);
  g.fillStyle = PALETTE.hudText;
  g.font = 'bold 24px ' + FONT;
  g.fillText('Press ENTER to race', VIEW.width / 2, 420);
  if (race.bestEver !== null) {
    g.fillStyle = PALETTE.hudMuted;
    g.font = '16px ' + FONT;
    g.fillText(`Your best total: ${fmtTime(race.bestEver)}`, VIEW.width / 2, 462);
  }
  g.fillStyle = PALETTE.hudMuted;
  g.font = '14px ' + FONT;
  g.fillText('Brake early for the hairpin. Cut the S. Mind the sand.', VIEW.width / 2, 520);
}

export function drawResults(g, race) {
  g.fillStyle = 'rgba(10, 14, 18, 0.62)';
  g.fillRect(0, 0, VIEW.width, VIEW.height);
  g.textAlign = 'center';
  const player = race.cars[0];
  const pos = race.positions[0];
  g.fillStyle = pos === 1 ? PALETTE.hudGold : PALETTE.hudText;
  g.font = 'bold 54px ' + FONT;
  g.fillText(pos === 1 ? 'YOU WIN THE RIDGE' : `YOU FINISH ${ordinal(pos).toUpperCase()}`, VIEW.width / 2, 170);
  g.fillStyle = PALETTE.hudMuted;
  g.font = '18px ' + FONT;
  g.fillText(`Total ${fmtTime(player.finishTime)}   ·   Best lap ${fmtTime(player.bestLap)}`, VIEW.width / 2, 210);
  // Standings table.
  const rows = race.cars.map((c, i) => ({ name: c.name, time: c.finishTime, pos: race.positions[i], color: c.color }));
  rows.sort((a, b) => a.pos - b.pos);
  const tableW = 460;
  const tx = (VIEW.width - tableW) / 2;
  let ty = 260;
  panel(g, tx, ty - 34, tableW, 44 + rows.length * 36);
  g.font = 'bold 20px ' + FONT;
  for (const r of rows) {
    g.textAlign = 'left';
    g.fillStyle = r.color;
    g.fillText(`${ordinal(r.pos)}`, tx + 24, ty);
    g.fillStyle = PALETTE.hudText;
    g.fillText(r.name, tx + 90, ty);
    g.textAlign = 'right';
    g.fillText(fmtTime(r.time), tx + tableW - 24, ty);
    ty += 36;
  }
  g.textAlign = 'center';
  g.fillStyle = PALETTE.hudText;
  g.font = 'bold 22px ' + FONT;
  g.fillText('Press ENTER to race again', VIEW.width / 2, ty + 44);
}

export function drawPaused(g) {
  g.fillStyle = 'rgba(10, 14, 18, 0.55)';
  g.fillRect(0, 0, VIEW.width, VIEW.height);
  g.textAlign = 'center';
  g.fillStyle = PALETTE.hudText;
  g.font = 'bold 48px ' + FONT;
  g.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
  g.fillStyle = PALETTE.hudMuted;
  g.font = '18px ' + FONT;
  g.fillText('Press P to keep racing', VIEW.width / 2, VIEW.height / 2 + 44);
}
