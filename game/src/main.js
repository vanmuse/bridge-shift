// JEMBATAN GESER (SLIDE-SPAN) — entry point.
//
// One fixed-canvas game loop (requestAnimationFrame, clamped delta):
// keyboard drives the car, the mouse slides the active bridge. The game
// is plain static files — no build step, no network, no external assets.
//
// How it differs from the nearest relative, GapSnap (BossByte, Nov 2026):
// the four bridge segments PRE-EXIST on rails and are ALIGNED, not built
// from scratch; control is simultaneous two-hand (mouse + keyboard);
// and the view is top-down 2D coastal daylight, not voxel 3D.

import { VIEW_H, VIEW_W } from './types.js';
import { createGame, cycleBridge, mouseSlide, snapLock, startRace, stepGame } from './physics.js';
import { render } from './renderer.js';
import { applyShot } from './shots.js';
import {
  engine,
  sfxFinish,
  sfxSnap,
  sfxSplash,
  toggleMute,
  unlockAudio,
} from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

let game = createGame();
const input = { gas: false, brake: false, steer: 0, hop: false };

// Staged screenshot states are real game states (?shot=1..4).
const params = new URLSearchParams(location.search);
const shot = Number(params.get('shot') || 0);
if (shot >= 1 && shot <= 4) applyShot(game, shot);

let prevFell = 0;
let prevScreen = game.screen;
let lastStatus = '';

function toLogical(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) / r.width) * VIEW_W,
    y: ((e.clientY - r.top) / r.height) * VIEW_H,
  };
}

function keyState(e) {
  const k = e.key.toLowerCase();
  if (k === 'w' || k === 'arrowup') input.gas = e.type === 'keydown';
  if (k === 's' || k === 'arrowdown') input.brake = e.type === 'keydown';
  if (k === 'a' || k === 'arrowleft') input.steer = e.type === 'keydown' ? -1 : input.steer === -1 ? 0 : input.steer;
  if (k === 'd' || k === 'arrowright') input.steer = e.type === 'keydown' ? 1 : input.steer === 1 ? 0 : input.steer;
}

window.addEventListener('keydown', (e) => {
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(e.key.toLowerCase())) e.preventDefault();
  unlockAudio();
  const k = e.key.toLowerCase();
  if (k === 'enter' && game.screen === 'title') {
    game = startRace(game);
    return;
  }
  if (k === 'r' && (game.screen === 'finished' || game.screen === 'racing')) {
    const fresh = createGame();
    fresh.screen = 'racing';
    game = fresh;
    return;
  }
  if (k === 'm') {
    toggleMute();
    return;
  }
  if (k === ' ' && e.type === 'keydown' && !e.repeat) input.hop = true;
  keyState(e);
});
window.addEventListener('keyup', keyState);

canvas.addEventListener('mousemove', (e) => {
  if (game.screen !== 'racing') return;
  const p = toLogical(e);
  mouseSlide(game, p.x, p.y);
});
canvas.addEventListener('mousedown', (e) => {
  unlockAudio();
  if (game.screen === 'title') {
    game = startRace(game);
    return;
  }
  if (game.screen !== 'racing') return;
  if (e.button === 0) {
    snapLock(game);
    sfxSnap();
  }
});
canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (game.screen === 'racing') cycleBridge(game);
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (game.screen === 'racing') cycleBridge(game);
}, { passive: false });

function announce() {
  const text =
    game.screen === 'finished'
      ? `Finish. Waktu ${game.finalTime.toFixed(2)} detik. ${game.won ? 'Menang.' : 'PACER-01 menang.'}`
      : `Lap ${game.lap} dari 3. Skor ${game.score}.`;
  if (text !== lastStatus) {
    lastStatus = text;
    statusEl.textContent = text;
  }
}

let last = performance.now();
function frame(now) {
  // Staged shots render one frozen, reachable state (dt = 0).
  const dt = game.shotFrozen
    ? 0
    : Math.min(0.033, Math.max(0.001, (now - last) / 1000));
  last = now;
  const hop = input.hop;
  input.hop = false;
  stepGame(game, { gas: input.gas, brake: input.brake, steer: input.steer, hop }, dt);
  if (game.fellFlash === 1 && prevFell < 1) sfxSplash();
  prevFell = game.fellFlash;
  if (game.screen === 'finished' && prevScreen !== 'finished') sfxFinish();
  prevScreen = game.screen;
  engine(Math.abs(game.car.speed) / 140, game.screen === 'racing');
  render(ctx, game, dt);
  announce();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
