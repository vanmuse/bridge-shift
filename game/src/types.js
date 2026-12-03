// BRIDGE SHIFT — shared types and constants.
//
// The one shared tolerance constant lives here: renderer and physics both
// read BRIDGE_ALIGN_TOLERANCE, so what the screen shows as aligned (green)
// is exactly what the physics treats as safe to cross (guardrail 4).
// All numbers the player needs are also written on the start screen, so
// nothing about the game is hidden (guardrail 6).

/** Logical canvas size. The whole circuit fits in one frame, so the track,
 *  the car, the lap counter, the speed readout and the finish line are all
 *  visible at once — no camera to hide a gap behind. */
export const VIEW_W = 1280;
export const VIEW_H = 720;

/** Road half-width in px. The car is 26 px long, so the road reads wide
 *  enough to steer on and narrow enough that a bridge gap matters. */
export const ROAD_HALF = 34;

/** Bridge deck half-width (lateral). A bridge is safe to cross while the
 *  car's lateral position sits inside the deck. */
export const DECK_HALF = 32;

/** |offset| at or under this is ALIGNED (green check). The same constant
 *  drives the green/red paint and the fall test — preview == reality. */
export const BRIDGE_ALIGN_TOLERANCE = 14;

/** How far a bridge deck may slide sideways from its rail centre. */
export const BRIDGE_SLIDE_MAX = 110;

/** Along-track length of a bridge zone (deck length). */
export const BRIDGE_LENGTH = 130;

/** A hop protects at most this many px of open water. The shortest open
 *  bridge gap is 96 px, so a hop can NEVER carry the car over a misaligned
 *  bridge — it only saves a lip of at most 40 px (guardrail 10). */
export const HOP_SAFE_PX = 40;

/** Shortest along-track water stretch when a bridge is fully misaligned. */
export const GAP_MIN_PX = 96;

/** Hop: airborne 0.38 s, then a 1.4 s cooldown shown beside the car. */
export const HOP_TIME = 0.38;
export const HOP_COOLDOWN = 1.4;

/** Snap-Lock (left click): freezes a bridge's drift for 0.6 s. Crossing a
 *  just-locked bridge gives a small slipstream, never over 200 KM/H. */
export const SNAP_LOCK_TIME = 0.6;
export const SNAP_BOOST_TIME = 1.1;

/** Falling in costs +1.3 s of race time, written "+1.3s" everywhere —
 *  never "-1.3s", which would read as a reward (guardrail 7). */
export const FALL_PENALTY_S = 1.3;

/** Respawn speed after a fall, and lap bonus. */
export const RESPAWN_KMH = 65;
export const LAP_BONUS_PTS = 500;
export const CLEAN_BRIDGE_PTS = 50;

/** Bridges oscillate faster every lap: +12% per lap. */
export const OSC_PER_LAP = 0.12;

/** Perfect-alignment combo (U1): a bridge crossed with alignment at or
 *  above this fraction is PERFECT. Alignment is 1 - |offset| / slide max,
 *  so 0.95 means the deck sits within 5.5 px of dead centre — the
 *  Snap-Lock freeze makes that reachable, the drift makes it earned. */
export const PERFECT_ALIGN = 0.95;
/** Points for one PERFECT crossing, times the combo multiplier. */
export const PERFECT_BASE_PTS = 250;
/** Combo multiplier caps at x4 (1st PERFECT x1, 2nd x2, 3rd x3, 4th+ x4). */
export const COMBO_MAX_MULT = 4;
/** Sectors per lap (U2): the lap is split at its three checkpoints. */
export const SECTORS_PER_LAP = 3;

/** Fluid bridge motion (guardrail 16): a deck follows its target on a
 *  soft spring, never a hard clamp — lag + ease-out, a slight overshoot,
 *  then it settles. Stiffness k, damping c; zeta = c / (2*sqrt(k)) is
 *  about 0.67, so a 100 px move overshoots ~6 px and settles in ~1 s.
 *  Snap-Lock is the ONLY deliberate rigid hold. */
export const SPRING_K = 55;
export const SPRING_C = 10;
export const SPRING_VEL_MAX = 600;
/** Idle return is capped at 60 px/s: a deck that was aligned and then
 *  left alone must not slide away mid-crossing — at top speed a crossing
 *  takes ~1.1 s, the mouse-hold window covers 0.8 s, so the exposed
 *  ~0.3 s moves the deck at most ~20 px, inside the 32 px deck. The
 *  sine itself never needs more than ~48 px/s (lap 3), so 60 px/s still
 *  tracks the rhythm. */
export const IDLE_VEL_MAX = 60;

/** Speed: 1 px/s shows as 200/140 KM/H, so the 200 KM/H top speed is
 *  140 px/s. A lap is 2,410 px: ~21 s at the ghost's cruise pace
 *  (112 px/s = 160 KM/H), ~17 s flat-out — the ghost's 64.50 s target
 *  for 3 laps is beatable by clean driving, not by cruising. */
export const KMH_PER_PXS = 200 / 140;
export const TOP_SPEED_PXS = 140;
export const TOP_SPEED_KMH = 200;

/** Ghost rival PACER-01 target: 3 laps in 64.50 s. */
export const GHOST_TARGET_S = 64.5;
export const RECORD_TARGET_S = 65.0;

/** Race length. */
export const TOTAL_LAPS = 3;

/** The ghost's pace per sector (U2/U3): 64.50 s over 9 sectors (3 laps
 *  x 3 sectors). A sector delta is the player's sector time minus this. */
export const GHOST_SECTOR_S = GHOST_TARGET_S / (TOTAL_LAPS * SECTORS_PER_LAP);

/** Palette — "Coastal Daylight Motorsport": bright, sharp, high contrast,
 *  never dark neon. The orange car keeps a 2 px dark outline so it reads
 *  against the red bridge (contrast gate, guardrail 8). */
export const COLORS = {
  sea: '#0EA5E9',
  seaDeep: '#0369A1',
  seaUnderBridge: '#16324F', // measured: red deck reads 3.14:1 on this, ghost 9.04:1
  foam: '#E0F2FE',
  island: '#65A30D',
  rock: '#A3A3A3',
  asphalt: '#272A34',
  asphaltLine: '#FFFDF7',
  bridge: '#E63946',
  bridgeGuide: '#FACC15',
  rail: '#CBD5E1',
  car: '#FF7B00',
  carOutline: '#111827',
  carRoof: '#FFFFFF',
  ghost: '#67E8F9',
  ok: '#22C55E',
  danger: '#EF4444',
  kerbRed: '#E63946',
  kerbWhite: '#F8F9FA',
  hudBg: 'rgba(10, 20, 35, 0.78)',
  hudText: '#FFFFFF',
};

/**
 * @typedef {Object} Vec
 * @property {number} x
 * @property {number} y
 */

/**
 * @typedef {Object} Bridge
 * @property {number} id
 * @property {string} name
 * @property {number} s0 along-track start of the zone
 * @property {number} s1 along-track end of the zone
 * @property {number} phase seeded oscillation phase (radians)
 * @property {number} offset current lateral slide, px (-110..110)
 * @property {number} targetOffset where the mouse is pulling it
 * @property {number} vel lateral slide velocity, px/s (spring state)
 * @property {number} snapT seconds of Snap-Lock left (0 = none)
 * @property {number} mouseIdleT seconds since the mouse last moved it
 */

/**
 * @typedef {Object} CarState
 * @property {number} x
 * @property {number} y
 * @property {number} angle heading, radians
 * @property {number} speed px/s (signed; negative = reversing)
 * @property {number} steer -1..1, smoothed
 * @property {number} hopT seconds airborne left (0 = on the ground)
 * @property {number} hopCd seconds of hop cooldown left
 * @property {number} airGap px of open water crossed while airborne
 * @property {number} s along-track progress
 * @property {number} d lateral offset from the centreline
 */

/** Deterministic seeded RNG (mulberry32) — bridge phases, waves and
 *  particles come from seeds, never from unannounced randomness. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Format race time as MM:SS.cc (centiseconds). */
export function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`;
}

/** WCAG relative luminance, for the contrast gate (measured, not eyeballed). */
export function luminance(hex) {
  const c = hex.replace('#', '');
  const f = (v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  };
  const r = f(parseInt(c.slice(0, 2), 16));
  const g = f(parseInt(c.slice(2, 4), 16));
  const b = f(parseInt(c.slice(4, 6), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two hex colours. */
export function contrastRatio(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}
