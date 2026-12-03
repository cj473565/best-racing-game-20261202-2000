// Sound, all synthesised: no audio files ship with the game. An engine hum
// that follows the throttle, a skid hiss, countdown beeps and a finish fanfare.

let ctx = null;
let engineOsc = null;
let engineGain = null;
let skidSrc = null;
let skidGain = null;
let muted = false;

/** Start the audio graph on the first user gesture; browsers demand one. */
export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  ctx = new AudioCtx();
  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 55;
  const engineFilter = ctx.createBiquadFilter();
  engineFilter.type = 'lowpass';
  engineFilter.frequency.value = 420;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
  engineOsc.start();

  const noiseLen = ctx.sampleRate;
  const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < noiseLen; i += 1) data[i] = Math.random() * 2 - 1;
  skidSrc = ctx.createBufferSource();
  skidSrc.buffer = noiseBuf;
  skidSrc.loop = true;
  const skidFilter = ctx.createBiquadFilter();
  skidFilter.type = 'bandpass';
  skidFilter.frequency.value = 900;
  skidGain = ctx.createGain();
  skidGain.gain.value = 0;
  skidSrc.connect(skidFilter).connect(skidGain).connect(ctx.destination);
  skidSrc.start();
}

/** Per-frame: engine pitch from speed, skid volume from drifting. */
export function updateAudio(speed, topSpeed, throttle, drifting, offTrack) {
  if (!ctx || muted) {
    if (engineGain) engineGain.gain.value = 0;
    if (skidGain) skidGain.gain.value = 0;
    return;
  }
  const t = ctx.currentTime;
  engineOsc.frequency.setTargetAtTime(52 + Math.abs(speed) / topSpeed * 165 + throttle * 18, t, 0.08);
  engineGain.gain.setTargetAtTime(throttle > 0 ? 0.05 + Math.abs(speed) / topSpeed * 0.05 : 0.02, t, 0.1);
  skidGain.gain.setTargetAtTime(drifting ? 0.06 : offTrack ? 0.03 : 0, t, 0.06);
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function isMuted() {
  return muted;
}

function beep(freq, when, dur, vol) {
  if (!ctx || muted) return;
  const osc = ctx.createOscillator();
  osc.type = 'square';
  osc.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, ctx.currentTime + when);
  gain.gain.linearRampToValueAtTime(vol, ctx.currentTime + when + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(ctx.currentTime + when);
  osc.stop(ctx.currentTime + when + dur + 0.05);
}

export function countBeep(final) {
  beep(final ? 880 : 440, 0, final ? 0.5 : 0.18, 0.12);
}

export function fanfare() {
  [523, 659, 784, 1047].forEach((f, i) => beep(f, i * 0.14, 0.22, 0.12));
}
