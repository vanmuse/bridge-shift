// BRIDGE SHIFT — closed island circuit geometry.
//
// One closed loop, sampled as a Catmull-Rom spline through 15 control
// points: a top start/finish straight, an S-bend down the east side, a
// 150-degree south-bay hairpin, a long bottom straight with the twin-bridge
// chicane, and a 90-degree harbour corner up the west side. The whole loop
// fits the 1280x720 frame, so every screenshot shows the track's shape.
//
// Four bridge zones sit on STRAIGHT sections (guardrail 11: the player
// aligns before arrival, never mid-corner). Each zone is a stretch of sea
// where the island road is missing and only the sliding deck can carry
// the car. Checkpoints at 1/3 and 2/3 of the lap plus the finish line make
// lap counting sequential — driving back and forth over the line cannot
// win (guardrail 7).

import {
  BRIDGE_LENGTH,
  mulberry32,
} from './types.js';

/** Control points of the loop, clockwise from the start straight. */
export const CONTROL_POINTS = [
  [280, 150], // start straight west
  [640, 150], // finish line sits on this stretch (x = 640)
  [1000, 150], // start straight east
  [1085, 210], // S-bend out of start
  [1105, 320], // east descent
  [1050, 430], // into the south bay
  [1010, 520], // hairpin entry (150 deg)
  [900, 575], // hairpin exit, bottom straight east
  [700, 575], // bottom straight
  [520, 560], // bottom straight west
  [360, 570], // chicane approach
  [250, 520], // twin-bridge chicane
  [180, 420], // harbour corner (90 deg)
  [170, 300], // west ascent
  [195, 205], // back to the start straight
];

const SAMPLES_PER_SEGMENT = 48;

/** Sample a closed Catmull-Rom spline. Returns { pts, cum, total }. */
function sampleLoop(points, per) {
  const n = points.length;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let j = 0; j < per; j++) {
      const t = j / per;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      pts.push({ x, y });
    }
  }
  const cum = [0];
  for (let i = 1; i <= pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i % pts.length];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  return { pts, cum, total: cum[pts.length] };
}

const LOOP = sampleLoop(CONTROL_POINTS, SAMPLES_PER_SEGMENT);

/** Total lap length in px (about 2,900 — ~18-21 s a lap at cruise). */
export const TRACK_LENGTH = LOOP.total;

/** Number of sampled points on the loop. */
export const SAMPLE_COUNT = LOOP.pts.length;

/** Point on the centreline at along-track distance s (wraps). */
export function pointAt(s) {
  const t = ((s % LOOP.total) + LOOP.total) % LOOP.total;
  let lo = 0;
  let hi = LOOP.cum.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (LOOP.cum[mid] <= t) lo = mid;
    else hi = mid;
  }
  const segLen = LOOP.cum[lo + 1] - LOOP.cum[lo];
  const f = segLen > 0 ? (t - LOOP.cum[lo]) / segLen : 0;
  const a = LOOP.pts[lo % LOOP.pts.length];
  const b = LOOP.pts[(lo + 1) % LOOP.pts.length];
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}

/** Heading (radians) of the centreline at along-track distance s. */
export function tangentAt(s) {
  const a = pointAt(s - 2);
  const b = pointAt(s + 2);
  return Math.atan2(b.y - a.y, b.x - a.x);
}

/**
 * Nearest along-track position to (x, y). Returns { s, d } where d is the
 * signed lateral offset from the centreline (positive = left of travel).
 * A coarse scan plus local refine keeps it cheap enough per frame.
 */
export function nearestOnTrack(x, y) {
  let best = 0;
  let bestD2 = Infinity;
  const step = 6;
  for (let i = 0; i < LOOP.pts.length; i += step) {
    const p = LOOP.pts[i];
    const d2 = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  for (let k = -step; k <= step; k++) {
    const i = (best + k + LOOP.pts.length) % LOOP.pts.length;
    const p = LOOP.pts[i];
    const d2 = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  const p = LOOP.pts[best];
  const ang = tangentAt(LOOP.cum[best]);
  const dx = x - p.x;
  const dy = y - p.y;
  // Lateral offset: cross product of tangent and (pos - point).
  const d = -Math.sin(ang) * dx + Math.cos(ang) * dy;
  return { s: LOOP.cum[best], d };
}

/** Along-track distance of the point on the loop nearest (x, y). */
export function sNear(x, y) {
  return nearestOnTrack(x, y).s;
}

/**
 * The four slide-span bridges. Zones are picked by nearest spline point
 * to straight-section anchor spots, so every approach is a straight
 * (guardrail 11). Phases come from a fixed seed — bridge motion is a
 * deterministic function of time, never unannounced randomness.
 */
function buildBridges() {
  const rng = mulberry32(20261203);
  const spots = [
    { name: 'TIMUR', x: 1105, y: 320 }, // east descent straight
    { name: 'TELUK', x: 800, y: 575 }, // bottom straight east
    { name: 'BARAT', x: 440, y: 565 }, // bottom straight west (chicane)
    { name: 'PELABUHAN', x: 175, y: 360 }, // west ascent straight
  ];
  return spots.map((spot, i) => {
    const c = sNear(spot.x, spot.y);
    return {
      id: i,
      name: spot.name,
      s0: c - BRIDGE_LENGTH / 2,
      s1: c + BRIDGE_LENGTH / 2,
      phase: rng() * Math.PI * 2,
      offset: 0,
      targetOffset: 0,
      vel: 0,
      snapT: 0,
      mouseIdleT: 99,
    };
  });
}

export const BRIDGES = buildBridges();

/** Centre of a bridge zone (for drawing and mouse projection). */
export function bridgeCentre(b) {
  return pointAt((b.s0 + b.s1) / 2);
}

/** Tangent angle at a bridge zone's centre. */
export function bridgeAngle(b) {
  return tangentAt((b.s0 + b.s1) / 2);
}

/** Finish line: along-track distance of the checkered band (top straight). */
export const FINISH_S = sNear(640, 150);

/** Sequential checkpoints: finish, 1/3, 2/3 of the lap. */
export const CHECKPOINTS = [
  FINISH_S,
  (FINISH_S + TRACK_LENGTH / 3) % TRACK_LENGTH,
  (FINISH_S + (2 * TRACK_LENGTH) / 3) % TRACK_LENGTH,
];

/** Along-track distance wrapped into [0, TRACK_LENGTH). */
export function wrapS(s) {
  return ((s % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
}

/** Forward along-track distance from a to b (0..TRACK_LENGTH). */
export function forwardDist(a, b) {
  return (wrapS(b) - wrapS(a) + TRACK_LENGTH) % TRACK_LENGTH;
}
