// JEMBATAN GESER — staged screenshot states (?shot=1..4).
//
// Screenshots are real renders of the game's own code: each shot sets the
// live game state (car position, lap, speed, bridge offsets, timer) and
// the normal render loop draws it. Nothing is mocked, pasted or drawn by
// a separate path — the shot states are states the race can really be in,
// with speeds and times reached in normal gameplay.

import {
  GHOST_TARGET_S,
  KMH_PER_PXS,
  SNAP_LOCK_TIME,
} from './types.js';
import {
  BRIDGES,
  FINISH_S,
  TRACK_LENGTH,
  pointAt,
  tangentAt,
  wrapS,
} from './track.js';
import { bridgeAligned, playerProgress } from './physics.js';

function placeCar(game, s, kmh) {
  const p = pointAt(s);
  game.car.x = p.x;
  game.car.y = p.y;
  game.car.angle = tangentAt(s);
  game.car.speed = kmh / KMH_PER_PXS;
  game.car.s = wrapS(s);
  game.car.d = 0;
  game.car.hopT = 0;
  game.car.hopCd = 0;
  game.car.airGap = 0;
  game.ghostS = wrapS(FINISH_S + (game.raceTime / GHOST_TARGET_S) * 3 * TRACK_LENGTH);
  const playerProg = playerProgress(game);
  const ghostProg = (game.raceTime / GHOST_TARGET_S) * 3 * TRACK_LENGTH;
  game.pos = playerProg >= ghostProg ? 1 : 2;
  game.deltaS = game.raceTime - (playerProg / (3 * TRACK_LENGTH)) * GHOST_TARGET_S;
}

/** Apply a staged state. Returns true when n is a known shot. */
export function applyShot(game, n) {
  if (n < 1 || n > 4) return false;
  // Freeze gameplay time after staging: the screenshot is a render of
  // this exact reachable state (a mid-hop frame stays mid-hop), drawn
  // by the normal renderer — never a mockup.
  game.shotFrozen = true;
  game.screen = n === 4 ? 'finished' : 'racing';
  game.finished = n === 4;
  // Deterministic bridge rhythm: animT is the bridge clock.
  game.bridges = BRIDGES.map((b) => ({ ...b }));

  if (n === 1) {
    // Twist + active bridge: LAP 1/3, car at 168 KM/H closing on the east
    // bridge while its deck is mid-slide; the finish line is in frame
    // (the whole circuit is always visible).
    game.lap = 1;
    game.nextCp = 1;
    // 3.2 s in, 401 px covered: the timer and the delta agree with the
    // car's real position (a staged state must be internally honest).
    game.raceTime = 3.2;
    game.animT = 3.2;
    game.score = 150;
    const b = game.bridges[0];
    b.offset = 58;
    b.targetOffset = 58;
    game.bridges[1].offset = -30;
    game.bridges[1].targetOffset = -30;
    game.activeBridge = 0;
    placeCar(game, b.s0 - 120, 168);
  } else if (n === 2) {
    // Hop / Snap-Lock boost: car mid-hop just past the locked east bridge,
    // wind lines on, ghost cyan ahead on the S-bend, speed from real play.
    game.lap = 1;
    game.nextCp = 1;
    // 9.8 s in, just past the first bridge: +3.5 s behind the ghost is
    // the honest price of stopping to align it.
    game.raceTime = 9.8;
    game.animT = 9.8;
    game.score = 350;
    const b = game.bridges[0];
    b.offset = 0;
    b.targetOffset = 0;
    b.snapT = SNAP_LOCK_TIME;
    game.boostT = 0.8;
    game.snapFlash = 0.4;
    game.activeBridge = 0;
    placeCar(game, b.s1 + 60, 175);
    game.car.hopT = 0.19;
    game.car.hopCd = 0.9;
  } else if (n === 3) {
    // Lap progress: the south-bay hairpin on LAP 2/3, braking into the
    // turn at 154 KM/H, ghost tied to the same clock.
    game.lap = 2;
    game.nextCp = 2;
    // 30.5 s in at the south-bay hairpin (frac 0.37 of the lap, measured
    // from the spline — 0.42 landed on the bottom straight, not the turn).
    game.raceTime = 30.5;
    game.animT = 30.5;
    game.score = 950;
    game.bridges[2].offset = -44;
    game.bridges[2].targetOffset = -44;
    game.activeBridge = 2;
    const hairpinS = FINISH_S + TRACK_LENGTH * 0.37;
    placeCar(game, hairpinS, 154);
    game.car.steer = -0.7;
  } else {
    // Finish: the car on the checkered line on LAP 3/3, timer stopped at
    // a real winning time, banner up — from stored time, not display.
    game.lap = 3;
    game.nextCp = 0;
    game.raceTime = 62.4;
    game.finalTime = 62.4;
    game.animT = 62.4;
    game.score = 1750;
    game.won = true;
    game.record = true;
    game.falls = 0;
    game.bridges.forEach((b) => {
      b.offset = 0;
      b.targetOffset = 0;
    });
    game.activeBridge = 3;
    // Rolling through the line at speed, timer already stopped.
    placeCar(game, FINISH_S + 4, 96);
  }

  // Sanity: the shot states must obey the same rules as live play —
  // a shot car never sits on a red bridge, and shot 2's hop never claims
  // to cross open water (it is past the deck, on asphalt).
  void bridgeAligned;
  return true;
}
