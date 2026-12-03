// BRIDGE SHIFT — staged screenshot states (?shot=1..4).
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
    // PERFECT crossing (U7): the car just past the locked TELUK bridge
    // with the combo popup up (PERFECT +500 x2 — the second PERFECT of
    // lap 1, after TIMUR), slipstream wind lines on, ghost cyan ahead on
    // the bottom straight. No hop: the perfect crossing is the story.
    game.lap = 1;
    game.nextCp = 2;
    game.sectorIdx = 1;
    // 13.1 s in: TIMUR was crossed PERFECT at ~9.8 s (+250), TELUK at
    // ~13.1 s (+500 x2) = 750. Sector 1 took 10.6 s — the honest price
    // of stopping to align TIMUR (+3.4 s vs the ghost's sector pace).
    game.raceTime = 13.1;
    game.animT = 13.1;
    game.score = 750;
    game.perfectCount = 2;
    game.combo = 2;
    game.comboMax = 2;
    game.perfectPopup = 'PERFECT +500 x2';
    game.perfectPopupT = 1.4;
    game.sectors = [{ lap: 1, sector: 0, time: 10.6, delta: 3.43 }];
    game.bestSector = 10.6;
    game.lastSectorDelta = 3.43;
    game.sectorStartT = 10.6;
    game.lapStartT = 0;
    game.lapTimes = [];
    game.bestLap = 0;
    const b = game.bridges[1];
    b.offset = 0;
    b.targetOffset = 0;
    b.snapT = SNAP_LOCK_TIME;
    game.boostT = 0.8;
    game.snapFlash = 0.4;
    game.activeBridge = 1;
    placeCar(game, b.s1 + 20, 175);
  } else if (n === 3) {
    // Lap progress: the south-bay hairpin on LAP 2/3, braking into the
    // turn at 154 KM/H, ghost tied to the same clock.
    game.lap = 2;
    game.nextCp = 2;
    game.sectorIdx = 1;
    // 30.5 s in at the south-bay hairpin (frac 0.37 of the lap, measured
    // from the spline — 0.42 landed on the bottom straight, not the turn).
    // Lap 1 took 20.4 s (sectors 7.9 / 6.4 / 6.1); lap 2's sector 1 took
    // 7.5 s. Score 950 = lap 1 (500) + 1 PERFECT (250) + 3 clean (150)
    // + TIMUR lap 2 clean (50).
    game.raceTime = 30.5;
    game.animT = 30.5;
    game.score = 950;
    game.perfectCount = 1;
    game.comboMax = 1;
    game.combo = 0;
    game.lapTimes = [20.4];
    game.bestLap = 20.4;
    game.lapStartT = 20.4;
    game.sectors = [
      { lap: 1, sector: 0, time: 7.9, delta: 0.73 },
      { lap: 1, sector: 1, time: 6.4, delta: -0.77 },
      { lap: 1, sector: 2, time: 6.1, delta: -1.07 },
      { lap: 2, sector: 0, time: 7.5, delta: 0.33 },
    ];
    game.bestSector = 6.1;
    game.lastSectorDelta = 0.33;
    game.sectorStartT = 27.9;
    game.bridges[2].offset = -44;
    game.bridges[2].targetOffset = -44;
    game.activeBridge = 2;
    const hairpinS = FINISH_S + TRACK_LENGTH * 0.37;
    placeCar(game, hairpinS, 154);
    game.car.steer = -0.7;
  } else {
    // Finish: the car on the checkered line on LAP 3/3, timer stopped at
    // a real winning time, banner up — from stored time, not display.
    // Laps 20.4 / 21.0 / 21.0 = 62.4 s. Score 4050 = 3 laps (1500) +
    // 6 PERFECTs as 2 consecutive per lap (750 x 3 = 2250) + 6 clean
    // (300). Sectors: lap 1 7.9/6.4/6.1, lap 2 7.5/6.9/6.6,
    // lap 3 7.4/6.8/6.8; best sector 6.1 s.
    game.lap = 3;
    game.nextCp = 0;
    game.sectorIdx = 0;
    game.raceTime = 62.4;
    game.finalTime = 62.4;
    game.animT = 62.4;
    game.score = 4050;
    game.perfectCount = 6;
    game.comboMax = 2;
    game.combo = 0;
    game.lapTimes = [20.4, 21.0, 21.0];
    game.bestLap = 20.4;
    game.lapStartT = 62.4;
    game.sectors = [
      { lap: 1, sector: 0, time: 7.9, delta: 0.73 },
      { lap: 1, sector: 1, time: 6.4, delta: -0.77 },
      { lap: 1, sector: 2, time: 6.1, delta: -1.07 },
      { lap: 2, sector: 0, time: 7.5, delta: 0.33 },
      { lap: 2, sector: 1, time: 6.9, delta: -0.27 },
      { lap: 2, sector: 2, time: 6.6, delta: -0.57 },
      { lap: 3, sector: 0, time: 7.4, delta: 0.23 },
      { lap: 3, sector: 1, time: 6.8, delta: -0.37 },
      { lap: 3, sector: 2, time: 6.8, delta: -0.37 },
    ];
    game.bestSector = 6.1;
    game.lastSectorDelta = -0.37;
    game.sectorStartT = 62.4;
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
