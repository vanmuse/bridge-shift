// JEMBATAN GESER — car physics, bridge control, laps, ghost.
//
// Two-hand control: the keyboard drives the car, the mouse slides the
// active bridge. Bridge motion is a seeded function of race time (a slow
// sine drift, +12% faster every lap) plus the mouse's pull — deterministic,
// never unannounced randomness. A bridge shows green exactly when its
// |offset| is inside BRIDGE_ALIGN_TOLERANCE, and the fall test reads that
// same constant, so the screen never lies about a gap.

import {
  BRIDGE_ALIGN_TOLERANCE,
  BRIDGE_LENGTH,
  BRIDGE_SLIDE_MAX,
  CLEAN_BRIDGE_PTS,
  DECK_HALF,
  FALL_PENALTY_S,
  GHOST_TARGET_S,
  HOP_COOLDOWN,
  HOP_SAFE_PX,
  HOP_TIME,
  KMH_PER_PXS,
  LAP_BONUS_PTS,
  OSC_PER_LAP,
  RECORD_TARGET_S,
  RESPAWN_KMH,
  ROAD_HALF,
  SNAP_BOOST_TIME,
  SNAP_LOCK_TIME,
  TOP_SPEED_KMH,
  TOP_SPEED_PXS,
  TOTAL_LAPS,
} from './types.js';
import {
  BRIDGES,
  CHECKPOINTS,
  FINISH_S,
  TRACK_LENGTH,
  bridgeAngle,
  bridgeCentre,
  forwardDist,
  nearestOnTrack,
  pointAt,
  tangentAt,
  wrapS,
} from './track.js';

/** A fresh race state. The car waits just past the finish line. */
export function createGame() {
  const startS = wrapS(FINISH_S + 10);
  const start = pointAt(startS);
  return {
    screen: 'title', // 'title' | 'racing' | 'finished'
    lap: 1,
    raceTime: 0,
    animT: 0, // backdrop clock for the title screen
    score: 0,
    falls: 0,
    pos: 2, // 1 = ahead of the ghost, 2 = behind
    deltaS: 0, // seconds behind (-) / ahead of the ghost's pace
    car: {
      x: start.x,
      y: start.y,
      angle: tangentAt(startS),
      speed: 0,
      steer: 0,
      hopT: 0,
      hopCd: 0,
      airGap: 0,
      s: startS,
      d: 0,
    },
    ghostS: startS,
    bridges: BRIDGES.map((b) => ({ ...b })),
    activeBridge: 0,
    nextCp: 1, // next checkpoint index expected (1/3, then 2/3, then 0)
    finished: false,
    finalTime: 0,
    won: false,
    record: false,
    boostT: 0,
    snapFlash: 0,
    fellFlash: 0,
    bridgeClean: [true, true, true, true],
    inZone: [false, false, false, false],
    msg: '',
    msgT: 0,
  };
}

/** km/h shown on the speed readout. */
export function kmhOf(speed) {
  return Math.round(Math.abs(speed) * KMH_PER_PXS);
}

/** The player's total race progress in px. At the finish moment the lap
 *  counter still reads 3 while the car sits on the line, so a finished
 *  race counts as the full 3 laps — otherwise POS and the delta would
 *  wrongly show the winner a lap behind. */
export function playerProgress(game) {
  if (game.finished) return TOTAL_LAPS * TRACK_LENGTH;
  return (game.lap - 1) * TRACK_LENGTH + forwardDist(FINISH_S, game.car.s);
}

/** Is a bridge aligned right now (green) or open (red)? */
export function bridgeAligned(b) {
  return Math.abs(b.offset) <= BRIDGE_ALIGN_TOLERANCE;
}

/** Pick the active bridge: the nearest bridge ahead of the car. */
export function autoActiveBridge(game) {
  let best = game.activeBridge;
  let bestD = Infinity;
  for (let i = 0; i < game.bridges.length; i++) {
    const b = game.bridges[i];
    const d = forwardDist(game.car.s, b.s0);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/** Point the active bridge at the mouse: project the cursor onto the
 *  bridge's lateral (slide) axis and pull the deck toward it. */
export function mouseSlide(game, mx, my) {
  const b = game.bridges[game.activeBridge];
  const c = bridgeCentre(b);
  const a = bridgeAngle(b);
  // Lateral axis is perpendicular to travel: (-sin a, cos a).
  const px = mx - c.x;
  const py = my - c.y;
  const along = -Math.sin(a) * px + Math.cos(a) * py;
  b.targetOffset = Math.max(-BRIDGE_SLIDE_MAX, Math.min(BRIDGE_SLIDE_MAX, along));
  b.mouseIdleT = 0;
}

/** Snap-Lock the active bridge: freeze its drift for 0.6 s. */
export function snapLock(game) {
  const b = game.bridges[game.activeBridge];
  b.snapT = SNAP_LOCK_TIME;
  game.snapFlash = SNAP_LOCK_TIME;
}

/** Cycle bridge focus to the next bridge ahead (right-click / wheel). */
export function cycleBridge(game) {
  const order = game.bridges
    .map((b, i) => ({ i, d: forwardDist(game.car.s, b.s0) }))
    .sort((p, q) => p.d - q.d);
  const cur = order.findIndex((p) => p.i === game.activeBridge);
  game.activeBridge = order[(cur + 1) % order.length].i;
}

/** Try a hop. Only a fresh key press counts, and only off cooldown. */
export function tryHop(game) {
  const car = game.car;
  if (car.hopCd > 0 || car.hopT > 0) return;
  car.hopT = HOP_TIME;
  car.hopCd = HOP_COOLDOWN;
}

function respawnAtBridge(game, b) {
  const car = game.car;
  const s = b.s0 - 40;
  const p = pointAt(s);
  car.x = p.x;
  car.y = p.y;
  car.angle = tangentAt(s);
  car.speed = RESPAWN_KMH / KMH_PER_PXS;
  car.hopT = 0;
  car.hopCd = 0;
  car.airGap = 0;
  car.s = wrapS(s);
  car.d = 0;
  game.fellFlash = 1.0;
  game.msg = `+${FALL_PENALTY_S.toFixed(1)}s — JATUH! RESPAWN DI UJUNG JEMBATAN`;
  game.msgT = 1.6;
}

function fall(game, b) {
  game.falls += 1;
  game.raceTime += FALL_PENALTY_S;
  game.bridgeClean[b.id] = false;
  respawnAtBridge(game, b);
}

function crossCheckpoint(game, cpIndex) {
  if (cpIndex !== game.nextCp) return; // out of order: ignore it
  if (cpIndex === 0) {
    // Finish line with both checkpoints done: a lap is complete.
    game.score += LAP_BONUS_PTS;
    if (game.lap >= TOTAL_LAPS) {
      game.finished = true;
      game.screen = 'finished';
      game.finalTime = game.raceTime;
      game.won = game.finalTime < GHOST_TARGET_S;
      game.record = game.finalTime < RECORD_TARGET_S;
      game.msg = '';
      return;
    }
    game.lap += 1;
    game.nextCp = 1;
  } else {
    game.nextCp = cpIndex + 1;
    if (game.nextCp > 2) game.nextCp = 0;
  }
}

/** One fixed physics step. Input: { gas, brake, steer, hop } booleans. */
export function stepGame(game, input, dt) {
  const car = game.car;
  game.animT += dt;

  // Timers always tick.
  if (car.hopT > 0) car.hopT = Math.max(0, car.hopT - dt);
  if (car.hopCd > 0) car.hopCd = Math.max(0, car.hopCd - dt);
  if (game.boostT > 0) game.boostT = Math.max(0, game.boostT - dt);
  if (game.snapFlash > 0) game.snapFlash = Math.max(0, game.snapFlash - dt);
  if (game.fellFlash > 0) game.fellFlash = Math.max(0, game.fellFlash - dt);
  if (game.msgT > 0) game.msgT = Math.max(0, game.msgT - dt);

  // Bridge drift: a seeded sine of race time, +12% faster every lap.
  // The mouse pulls toward its target while it is being moved; idle
  // bridges drift back to their own rhythm. Snap-Lock freezes a bridge.
  const lapFactor = 1 + OSC_PER_LAP * (game.lap - 1);
  for (const b of game.bridges) {
    b.mouseIdleT += dt;
    if (b.snapT > 0) {
      b.snapT = Math.max(0, b.snapT - dt);
      continue;
    }
    // animT is the bridge clock in every screen (raceTime freezes on the
    // title screen, so it would freeze the bridges there too).
    const base = 55 * Math.sin(game.animT * 0.7 * lapFactor + b.phase);
    if (b.mouseIdleT < 0.8) {
      const diff = b.targetOffset - b.offset;
      const step = Math.max(-500 * dt, Math.min(500 * dt, diff));
      b.offset += step;
    } else {
      // Drift back to the bridge's own rhythm SLOWLY (45 px/s): a snap
      // (0.6 s) plus the mouse-hold window (0.8 s) already cover a
      // 1.1 s crossing, so a bridge aligned once does not slide away
      // mid-crossing — but it still returns to its own rhythm, so the
      // player cannot align once and forget it.
      const diff = base - b.offset;
      const step = Math.max(-45 * dt, Math.min(45 * dt, diff));
      b.offset += step;
    }
    b.offset = Math.max(-BRIDGE_SLIDE_MAX, Math.min(BRIDGE_SLIDE_MAX, b.offset));
  }

  if (game.screen !== 'racing') {
    // Title / finished: the car sits still, the ghost waits at the line.
    if (game.screen === 'finished' && car.speed > 0) {
      car.speed = Math.max(0, car.speed - 140 * dt);
      car.x += Math.cos(car.angle) * car.speed * dt;
      car.y += Math.sin(car.angle) * car.speed * dt;
      const near = nearestOnTrack(car.x, car.y);
      car.s = near.s;
      car.d = near.d;
    }
    return;
  }

  game.raceTime += dt;

  // --- car ---
  const accel = game.boostT > 0 ? 180 : 120;
  if (input.gas) car.speed += accel * dt;
  if (input.brake) car.speed -= 200 * dt;
  if (!input.gas && !input.brake) {
    const drag = 40 * dt;
    car.speed -= Math.sign(car.speed) * Math.min(Math.abs(car.speed), drag);
  }
  if (input.hop) tryHop(game);

  // Steering: sharper the faster the car goes, never while standing still.
  const speedFactor = Math.max(0.25, Math.min(1, Math.abs(car.speed) / TOP_SPEED_PXS));
  car.steer += (input.steer - car.steer) * Math.min(1, dt * 10);
  car.angle += car.steer * 2.4 * speedFactor * Math.sign(car.speed || 1) * dt;

  // Top speed cap: 200 KM/H, even with a slipstream.
  car.speed = Math.max(-42, Math.min(TOP_SPEED_PXS, car.speed));

  const prevS = car.s;
  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;
  const near = nearestOnTrack(car.x, car.y);
  car.s = near.s;
  car.d = near.d;

  // Off-road (island grass) drags hard — the road is the fast line.
  const inAnyZone = game.bridges.some(
    (b) => forwardDist(b.s0, car.s) <= BRIDGE_LENGTH,
  );
  if (!inAnyZone && Math.abs(car.d) > ROAD_HALF + 6) {
    car.speed -= Math.sign(car.speed) * Math.min(Math.abs(car.speed), 90 * dt);
  }

  // --- bridges: fall, hop, clean-crossing bonus ---
  for (const b of game.bridges) {
    const ds = forwardDist(b.s0, car.s);
    const inZone = ds <= BRIDGE_LENGTH;
    const wasIn = game.inZone[b.id];
    if (inZone) {
      const onDeck = Math.abs(car.d - b.offset) <= DECK_HALF;
      if (!onDeck) {
        if (car.hopT > 0) {
          // Airborne over water: the hop only covers HOP_SAFE_PX of gap.
          car.airGap += Math.abs(car.speed) * dt;
          if (car.airGap > HOP_SAFE_PX) fall(game, b);
        } else {
          fall(game, b);
        }
      } else {
        car.airGap = 0;
      }
      // Slipstream: crossing a bridge locked by Snap-Lock right now.
      if (onDeck && b.snapT > 0 && game.boostT <= 0) {
        game.boostT = SNAP_BOOST_TIME;
      }
    } else {
      car.airGap = 0;
      if (wasIn && ds < 400 && game.bridgeClean[b.id] && game.screen === 'racing') {
        // Left the zone forward, on the deck the whole way: clean crossing.
        game.score += CLEAN_BRIDGE_PTS;
        game.bridgeClean[b.id] = false;
      }
    }
    game.inZone[b.id] = inZone;
    if (!inZone) game.bridgeClean[b.id] = true;
  }

  // --- checkpoints / laps (forward crossings only, in order) ---
  const moved = forwardDist(prevS, car.s);
  if (moved < 100) {
    for (let i = 0; i < CHECKPOINTS.length; i++) {
      const toCp = forwardDist(prevS, CHECKPOINTS[i]);
      if (toCp > 0 && toCp <= moved) {
        crossCheckpoint(game, i);
        if (game.screen !== 'racing') break;
      }
    }
  }

  // --- ghost rival: same clock, fixed 64.50 s target for 3 laps ---
  const ghostProg = (game.raceTime / GHOST_TARGET_S) * TOTAL_LAPS * TRACK_LENGTH;
  game.ghostS = wrapS(FINISH_S + ghostProg);
  const playerProg = playerProgress(game);
  const ghostProgNow = Math.min(ghostProg, TOTAL_LAPS * TRACK_LENGTH);
  game.pos = playerProg >= ghostProgNow ? 1 : 2;
  const ghostTimeAtPlayer = (playerProg / (TOTAL_LAPS * TRACK_LENGTH)) * GHOST_TARGET_S;
  game.deltaS = game.raceTime - ghostTimeAtPlayer;

  // Active bridge follows the car: nearest bridge ahead.
  game.activeBridge = autoActiveBridge(game);
}

/** Start the race from the title screen. */
export function startRace(game) {
  const fresh = createGame();
  fresh.screen = 'racing';
  fresh.car = game.car;
  fresh.bridges = game.bridges;
  // Keep the title screen's car and bridge positions, reset the clock.
  fresh.car.speed = 0;
  fresh.car.hopT = 0;
  fresh.car.hopCd = 0;
  fresh.car.airGap = 0;
  return fresh;
}
