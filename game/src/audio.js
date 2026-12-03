// JEMBATAN GESER — tiny Web Audio synth, no external files.
// Engine hum follows speed; slide, snap, splash and finish are short
// synthesized blips. Created on the first user gesture; M mutes.

let ctx = null;
let engineOsc = null;
let engineGain = null;
let muted = false;

function ensure() {
  if (ctx) return true;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 60;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    return true;
  } catch {
    return false;
  }
}

/** Call from a user gesture (key/click) so the context is allowed. */
export function unlockAudio() {
  if (ensure() && ctx.state === 'suspended') ctx.resume();
}

/** Engine pitch follows speed (0..1 of top speed). */
export function engine(speedNorm, racing) {
  if (!ctx || muted || !engineGain) return;
  const target = racing ? 0.035 + speedNorm * 0.05 : 0;
  engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
  if (engineOsc) engineOsc.frequency.setTargetAtTime(55 + speedNorm * 130, ctx.currentTime, 0.08);
}

function blip(freq, dur, type, vol, slideTo) {
  if (!ctx || muted) return;
  try {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    g.gain.value = vol;
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + dur);
  } catch {
    // Audio is decoration; a failure never breaks the race.
  }
}

export function sfxSlide() {
  blip(320, 0.12, 'triangle', 0.05, 520);
}

export function sfxSnap() {
  blip(880, 0.08, 'square', 0.06, 1320);
}

export function sfxSplash() {
  if (!ctx || muted) return;
  try {
    const len = Math.floor(ctx.sampleRate * 0.4);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    const g = ctx.createGain();
    g.gain.value = 0.25;
    src.connect(filter).connect(g).connect(ctx.destination);
    src.start();
  } catch {
    // Decoration only.
  }
}

export function sfxFinish() {
  blip(523, 0.16, 'triangle', 0.08);
  setTimeout(() => blip(659, 0.16, 'triangle', 0.08), 140);
  setTimeout(() => blip(784, 0.3, 'triangle', 0.09), 280);
}

export function toggleMute() {
  muted = !muted;
  if (engineGain) engineGain.gain.value = 0;
  return muted;
}
