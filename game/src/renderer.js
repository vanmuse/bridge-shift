// BRIDGE SHIFT — 2D canvas renderer (coastal daylight, no neon).
//
// One shared geometry with physics: the renderer draws the track from the
// same spline the physics drives on, and a bridge is painted green only
// when physics calls it aligned (same BRIDGE_ALIGN_TOLERANCE). The whole
// circuit fits the 1280x720 frame, so the track, the car, the lap counter,
// the speed readout and the finish line are visible in every screenshot.

import {
  BRIDGE_ALIGN_TOLERANCE,
  BRIDGE_LENGTH,
  BRIDGE_SLIDE_MAX,
  COLORS,
  DECK_HALF,
  GHOST_TARGET_S,
  HOP_COOLDOWN,
  HOP_TIME,
  ROAD_HALF,
  TOTAL_LAPS,
  VIEW_H,
  VIEW_W,
  fmtTime,
  mulberry32,
} from './types.js';
import {
  FINISH_S,
  TRACK_LENGTH,
  bridgeAngle,
  bridgeCentre,
  pointAt,
  tangentAt,
} from './track.js';
import { bridgeAligned, gapOf, kmhOf } from './physics.js';

// --- loop polyline, sampled from the same spline physics uses ---
const LOOP_PTS = [];
for (let s = 0; s < TRACK_LENGTH; s += 4) LOOP_PTS.push(pointAt(s));

function loopPath() {
  const p = new Path2D();
  p.moveTo(LOOP_PTS[0].x, LOOP_PTS[0].y);
  for (let i = 1; i < LOOP_PTS.length; i++) p.lineTo(LOOP_PTS[i].x, LOOP_PTS[i].y);
  p.closePath();
  return p;
}
const LOOP_PATH = loopPath();

// Seeded wave spots on the sea — fixed positions, gentle bob with animT.
const WAVES = [];
{
  const rng = mulberry32(7701);
  for (let i = 0; i < 46; i++) {
    WAVES.push({ x: 30 + rng() * (VIEW_W - 60), y: 30 + rng() * (VIEW_H - 60), r: 6 + rng() * 14, p: rng() * 6.28 });
  }
}

// --- particles (splash, dust, wind) live here, fed by game state ---
const particles = [];
let prevFellFlash = 0;

function spawnSplash(x, y) {
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const sp = 60 + (i % 5) * 30;
    particles.push({ kind: 'splash', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, t: 0.9, max: 0.9 });
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function capsule(ctx, x, y, w, h) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fillStyle = COLORS.hudBg;
  ctx.fill();
}

function drawCarShape(ctx, color, outline, dashed) {
  ctx.beginPath();
  ctx.roundRect(-13, -7, 26, 14, 4);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = outline;
  if (dashed) ctx.setLineDash([4, 3]);
  ctx.stroke();
  ctx.setLineDash([]);
  // White roof, dark windshield, nose stripe.
  ctx.fillStyle = COLORS.carRoof;
  ctx.beginPath();
  ctx.roundRect(-6, -5, 12, 10, 3);
  ctx.fill();
  ctx.fillStyle = COLORS.carOutline;
  ctx.fillRect(6, -5, 3, 10);
  ctx.fillStyle = color;
  ctx.fillRect(-13, -1.5, 4, 3);
}

function drawCar(ctx, car, steer) {
  // Wheels: the front pair turns with the steering input.
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  ctx.fillStyle = COLORS.carOutline;
  const wy = 8;
  ctx.fillRect(7, -wy - 2, 6, 4);
  ctx.fillRect(7, wy - 2, 6, 4);
  ctx.save();
  ctx.translate(7, -wy);
  ctx.rotate(steer * 0.35);
  ctx.fillRect(-3, -2, 6, 4);
  ctx.restore();
  ctx.save();
  ctx.translate(7, wy);
  ctx.rotate(steer * 0.35);
  ctx.fillRect(-3, -2, 6, 4);
  ctx.restore();
  ctx.fillRect(-11, -wy - 2, 6, 4);
  ctx.fillRect(-11, wy - 2, 6, 4);
  drawCarShape(ctx, COLORS.car, COLORS.carOutline, false);
  ctx.restore();
}

function drawGhost(ctx, s, angle) {
  const p = pointAt(s);
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.translate(p.x, p.y);
  ctx.rotate(angle);
  ctx.scale(0.92, 0.92);
  drawCarShape(ctx, COLORS.ghost, COLORS.carOutline, true);
  ctx.restore();
  ctx.globalAlpha = 1;
  // Label in screen space: on the return leg the ghost heads west and a
  // rotated label would print upside-down.
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.fillStyle = COLORS.ghost;
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PACER-01', 0, -20);
  ctx.restore();
}

function drawBridge(ctx, game, b, isActive) {
  const c = bridgeCentre(b);
  const a = bridgeAngle(b);
  const aligned = bridgeAligned(b);
  const halfLen = BRIDGE_LENGTH / 2;

  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(a);

  // Sea channel cutting the island: the road is missing here. No
  // border is drawn — the dark water against the green island is the
  // gap, and a dashed box would read as a selection rectangle.
  ctx.fillStyle = COLORS.seaUnderBridge;
  ctx.beginPath();
  ctx.roundRect(-halfLen - 12, -150, BRIDGE_LENGTH + 24, 300, 10);
  ctx.fill();

  // Rails: two steel lines the deck slides along, past the deck's reach.
  for (const edge of [-halfLen + 8, halfLen - 8]) {
    ctx.strokeStyle = COLORS.rail;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(edge, -BRIDGE_SLIDE_MAX - 8);
    ctx.lineTo(edge, BRIDGE_SLIDE_MAX + 8);
    ctx.stroke();
    ctx.strokeStyle = COLORS.bridgeGuide;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(edge, -BRIDGE_SLIDE_MAX - 8);
    ctx.lineTo(edge, BRIDGE_SLIDE_MAX + 8);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Deck: red, slid sideways by b.offset, with white chevrons. The deck
  // edge is WHITE, not dark: on the darkened channel water a dark edge
  // would vanish (measured 1.54:1), while white reads at 13:1.
  ctx.save();
  ctx.translate(0, b.offset);
  ctx.fillStyle = COLORS.bridge;
  ctx.beginPath();
  ctx.roundRect(-halfLen, -DECK_HALF, BRIDGE_LENGTH, DECK_HALF * 2, 6);
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3;
  for (const cx of [-38, 0, 38]) {
    ctx.beginPath();
    ctx.moveTo(cx - 10, -14);
    ctx.lineTo(cx + 6, 0);
    ctx.lineTo(cx - 10, 14);
    ctx.stroke();
  }
  if (isActive) {
    ctx.strokeStyle = COLORS.bridgeGuide;
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 6]);
    ctx.beginPath();
    ctx.roundRect(-halfLen - 5, -DECK_HALF - 5, BRIDGE_LENGTH + 10, DECK_HALF * 2 + 10, 8);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();

  ctx.restore();

  // Status chip: colour AND shape, so it reads without colour vision.
  // Drawn in SCREEN space (never rotated with the bridge): it floats
  // toward the loop's empty interior, so it is always horizontal and
  // never clipped by the frame edge or upside-down.
  const dx = VIEW_W / 2 - c.x;
  const dy = VIEW_H / 2 - c.y;
  const dl = Math.hypot(dx, dy) || 1;
  const chipX = c.x + (dx / dl) * 128;
  const chipY = c.y + (dy / dl) * 128;
  ctx.fillStyle = aligned ? COLORS.ok : COLORS.danger;
  ctx.beginPath();
  ctx.roundRect(chipX - 46, chipY - 13, 92, 26, 13);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(aligned ? '✓ SEJAJAR' : '✕ CELAH!', chipX, chipY + 1);
  if (isActive && !aligned) {
    ctx.fillStyle = COLORS.hudBg;
    ctx.beginPath();
    ctx.roundRect(chipX - 78, chipY + 18, 156, 22, 11);
    ctx.fill();
    ctx.fillStyle = '#FFE9A8';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.fillText('AKTIF — GESER DENGAN MOUSE', chipX, chipY + 29);
  }
  ctx.textBaseline = 'alphabetic';
}

function drawFinish(ctx, game) {
  const p = pointAt(FINISH_S);
  const a = tangentAt(FINISH_S);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(a);
  // Checkered band across the road.
  const sq = 8.5;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 8; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#FFFFFF';
      ctx.fillRect(-ROAD_HALF + c * sq, -sq + r * sq, sq, sq);
    }
  }
  // Marshalling towers with lap lights, flanking the line.
  for (const side of [-1, 1]) {
    const ty = side * (ROAD_HALF + 22);
    ctx.fillStyle = '#F97316';
    ctx.fillRect(-6, ty - 13, 12, 26);
    ctx.fillStyle = COLORS.carOutline;
    ctx.fillRect(-6, ty - 13, 12, 4);
    for (let l = 0; l < TOTAL_LAPS; l++) {
      ctx.beginPath();
      ctx.arc(0, ty - 8 + l * 8, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = l < game.lap - 1 ? COLORS.ok : l === game.lap - 1 ? '#FACC15' : '#334155';
      ctx.fill();
    }
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.moveTo(0, ty - 26);
    ctx.lineTo(12, ty - 20);
    ctx.lineTo(0, ty - 14);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawTrack(ctx) {
  // Island: rock rim, then green, on the sea.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = COLORS.rock;
  ctx.lineWidth = ROAD_HALF * 2 + 76;
  ctx.stroke(LOOP_PATH);
  ctx.strokeStyle = COLORS.island;
  ctx.lineWidth = ROAD_HALF * 2 + 64;
  ctx.stroke(LOOP_PATH);
  // Kerbs: red/white dashes ringing the asphalt.
  ctx.strokeStyle = COLORS.kerbRed;
  ctx.lineWidth = ROAD_HALF * 2 + 8;
  ctx.setLineDash([18, 18]);
  ctx.stroke(LOOP_PATH);
  ctx.strokeStyle = COLORS.kerbWhite;
  ctx.lineDashOffset = 18;
  ctx.stroke(LOOP_PATH);
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;
  // Asphalt + centre dashes.
  ctx.strokeStyle = COLORS.asphalt;
  ctx.lineWidth = ROAD_HALF * 2;
  ctx.stroke(LOOP_PATH);
  ctx.strokeStyle = COLORS.asphaltLine;
  ctx.lineWidth = 2;
  ctx.setLineDash([14, 20]);
  ctx.stroke(LOOP_PATH);
  ctx.setLineDash([]);
  // Start arrow painted on the asphalt, just past the line.
  const p = pointAt(FINISH_S + 46);
  const a = tangentAt(FINISH_S + 46);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(a);
  ctx.fillStyle = COLORS.asphaltLine;
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(-8, -10);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-8, 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSea(ctx, t) {
  ctx.fillStyle = COLORS.sea;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Deeper patches for depth.
  ctx.fillStyle = COLORS.seaDeep;
  ctx.globalAlpha = 0.35;
  ctx.beginPath();
  ctx.ellipse(180, 620, 220, 60, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(1120, 110, 200, 55, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  // Waves: seeded spots, gentle bob.
  ctx.strokeStyle = COLORS.foam;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.55;
  for (const w of WAVES) {
    const bob = Math.sin(t * 0.9 + w.p) * 2;
    ctx.beginPath();
    ctx.arc(w.x, w.y + bob, w.r, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawHud(ctx, game) {
  const car = game.car;
  // Top-left: lap + time on row 1, last sector + its delta on row 2,
  // best sector + falls on row 3. Rows never overlap.
  capsule(ctx, 16, 14, 264, 110);
  ctx.textAlign = 'left';
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillStyle = COLORS.hudText;
  ctx.fillText(`LAP ${Math.min(game.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 32, 48);
  ctx.textAlign = 'right';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText(game.screen === 'finished' ? fmtTime(game.finalTime) : fmtTime(game.raceTime), 264, 48);
  // Row 2: the sector just completed and its delta vs the ghost's pace.
  const last = game.sectors[game.sectors.length - 1];
  ctx.textAlign = 'left';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillStyle = COLORS.hudText;
  ctx.fillText(last ? `SEKTOR ${last.sector + 1} ${last.time.toFixed(1)}s` : 'SEKTOR 1 —', 32, 76);
  ctx.textAlign = 'right';
  if (last) {
    const sd = last.delta;
    ctx.fillStyle = sd <= 0 ? '#4ADE80' : '#F87171';
    ctx.fillText(`${sd <= 0 ? '−' : '+'}${Math.abs(sd).toFixed(1)}s`, 264, 76);
  } else {
    ctx.fillStyle = '#94A3B8';
    ctx.fillText('Δ —', 264, 76);
  }
  // Row 3: best sector so far + falls.
  ctx.textAlign = 'left';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillStyle = '#CBD5E1';
  ctx.fillText(game.bestSector > 0 ? `TERBAIK ${game.bestSector.toFixed(1)}s` : 'TERBAIK —', 32, 100);
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.hudText;
  ctx.fillText(`JATUH ×${game.falls}`, 264, 100);

  // Top-right: position + score (+ live combo) + GAP vs the ghost.
  capsule(ctx, VIEW_W - 216, 14, 200, 110);
  ctx.fillStyle = COLORS.hudText;
  ctx.textAlign = 'right';
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText(`POS ${game.pos}/2`, VIEW_W - 32, 48);
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText(`${game.score.toLocaleString('en-US')} PTS`, VIEW_W - 32, 76);
  if (game.combo >= 2) {
    // Gold multiplier at the capsule's left edge, clear of the score.
    ctx.textAlign = 'left';
    ctx.fillStyle = '#FACC15';
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillText(`×${game.combo}`, VIEW_W - 200, 76);
  }
  // Row 3: live gap vs the ghost, prominent (U3). + means ahead.
  const gap = gapOf(game);
  ctx.textAlign = 'right';
  ctx.font = '800 18px system-ui, sans-serif';
  ctx.fillStyle = gap >= 0 ? '#4ADE80' : '#F87171';
  ctx.fillText(`GAP ${gap >= 0 ? '+' : '−'}${Math.abs(gap).toFixed(1)}s`, VIEW_W - 32, 100);

  // Bottom-right: three stacked rows — hop, snap, then the big number
  // with KM/H. The number never shares its row with a status line.
  capsule(ctx, VIEW_W - 236, VIEW_H - 116, 220, 102);
  ctx.textAlign = 'left';
  ctx.font = '700 13px system-ui, sans-serif';
  const hopReady = car.hopCd <= 0;
  ctx.fillStyle = hopReady ? '#4ADE80' : '#94A3B8';
  ctx.fillText(hopReady ? 'HOP SIAP (SPASI)' : `HOP ${car.hopCd.toFixed(1)}s`, VIEW_W - 220, VIEW_H - 88);
  ctx.fillStyle = game.snapFlash > 0 ? '#FACC15' : '#94A3B8';
  ctx.fillText(game.snapFlash > 0 ? 'SNAP-LOCK AKTIF' : 'KLIK: SNAP-LOCK 0.6s', VIEW_W - 220, VIEW_H - 66);
  ctx.fillStyle = COLORS.hudText;
  ctx.textAlign = 'right';
  ctx.font = '800 44px system-ui, sans-serif';
  ctx.fillText(`${kmhOf(car.speed)}`, VIEW_W - 92, VIEW_H - 28);
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText('KM/H', VIEW_W - 32, VIEW_H - 28);

  // Bottom-left: all four bridge statuses at a glance.
  capsule(ctx, 16, VIEW_H - 62, 380, 48);
  ctx.fillStyle = COLORS.hudText;
  ctx.textAlign = 'left';
  ctx.font = '700 15px system-ui, sans-serif';
  const chips = game.bridges
    .map((b) => `${b.name} ${bridgeAligned(b) ? '✓' : '✕'}`)
    .join('   ');
  ctx.fillText(chips, 32, VIEW_H - 44);
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillStyle = '#CBD5E1';
  ctx.fillText('MOUSE: geser jembatan  •  KLIK-KANAN: ganti', 32, VIEW_H - 26);

  // Transient message (falls, bonuses) — low on the frame, off the track.
  if (game.msgT > 0 && game.msg) {
    ctx.font = '800 22px system-ui, sans-serif';
    const w = ctx.measureText(game.msg).width + 36;
    capsule(ctx, (VIEW_W - w) / 2, VIEW_H - 132, w, 40);
    ctx.fillStyle = '#FDE68A';
    ctx.textAlign = 'center';
    ctx.fillText(game.msg, VIEW_W / 2, VIEW_H - 104);
  }

  // PERFECT popup (U1): a gold pill over the loop's empty interior,
  // fading out. It never shows with the finish banner (racing only).
  if (game.perfectPopupT > 0 && game.perfectPopup) {
    ctx.globalAlpha = Math.min(1, game.perfectPopupT / 0.4);
    ctx.font = '800 30px system-ui, sans-serif';
    const w = ctx.measureText(game.perfectPopup).width + 48;
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.roundRect((VIEW_W - w) / 2, 330, w, 52, 26);
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.textAlign = 'center';
    ctx.fillText(game.perfectPopup, VIEW_W / 2, 365);
    ctx.globalAlpha = 1;
  }
}

function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(4, 12, 24, 0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 64px system-ui, sans-serif';
  ctx.fillText('BRIDGE SHIFT', VIEW_W / 2, 150);
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillStyle = '#FACC15';
  ctx.fillText('SLIDE THE BRIDGES  •  BEAT THE GHOST', VIEW_W / 2, 196);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText('Balapan 3 lap di atas laut — jembatannya geser, mobilnya jangan jatuh.', VIEW_W / 2, 240);

  const lines = [
    'W / ↑ gas    •    S / ↓ rem & mundur    •    A D setir    •    SPASI lompat (0.38s, jeda 1.4s)',
    'MOUSE geser jembatan aktif (±110px)    •    KLIK-KIRI Snap-Lock 0.6s    •    KLIK-KANAN ganti jembatan',
    'Jembatan yang SEJAJAR (✓ hijau) aman dilintasi — yang CELAH (✕ merah) menjatuhkan mobil ke laut.',
    'Jatuh = +1.3s & respawn di ujung jembatan (65 KM/H). 1 lap = +500 PTS. Jembatan bersih = +50 PTS.',
    'PERFECT (≥95% sejajar) = +250 PTS, beruntun ×2/×3/×4 dalam 1 lap. 3 sektor per lap, GAP live vs PACER-01.',
    'Lompat hanya menolong celah ≤ 40px — jembatan yang terbuka lebar TIDAK bisa dilompati.',
    'Kalahkan PACER-01 (target 01:04.50) atau cetak di bawah 01:05.00 untuk REKOR BARU.',
  ];
  ctx.font = '600 17px system-ui, sans-serif';
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 296 + i * 28));

  ctx.font = '800 26px system-ui, sans-serif';
  ctx.fillStyle = '#4ADE80';
  const blink = Math.sin(game.animT * 4) > -0.4;
  if (blink) ctx.fillText('TEKAN ENTER ATAU KLIK UNTUK MULAI', VIEW_W / 2, 510);
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('M: suara on/off  •  R: ulang balapan', VIEW_W / 2, 548);
}

function drawFinishBanner(ctx, game) {
  // Centred inside the loop, where no track or gap sits — never over the car.
  // Full race depth (U4), all from stored values: best lap, best sector,
  // perfect count, max combo, total score.
  const cx = VIEW_W / 2;
  const cy = 330;
  ctx.fillStyle = 'rgba(10, 20, 35, 0.88)';
  ctx.beginPath();
  ctx.roundRect(cx - 280, cy - 105, 560, 210, 18);
  ctx.fill();
  ctx.strokeStyle = game.record ? '#FACC15' : '#FFFFFF';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 40px system-ui, sans-serif';
  ctx.fillText('FINISH — ' + fmtTime(game.finalTime), cx, cy - 66);
  ctx.font = '800 24px system-ui, sans-serif';
  if (game.won && game.record) {
    ctx.fillStyle = '#4ADE80';
    ctx.fillText('MENANG • REKOR BARU!', cx, cy - 30);
  } else if (game.won) {
    ctx.fillStyle = '#4ADE80';
    ctx.fillText('MENANG vs PACER-01!', cx, cy - 30);
  } else if (game.record) {
    ctx.fillStyle = '#FACC15';
    ctx.fillText('REKOR BARU — PACER-01 tetap di depan', cx, cy - 30);
  } else {
    ctx.fillStyle = '#F87171';
    ctx.fillText('SELESAI — PACER-01 menang kali ini', cx, cy - 30);
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText(`LAP TERBAIK ${game.bestLap > 0 ? fmtTime(game.bestLap) : '—'}  •  SEKTOR TERBAIK ${game.bestSector > 0 ? game.bestSector.toFixed(2) + 's' : '—'}`, cx, cy + 2);
  ctx.fillStyle = '#FACC15';
  ctx.fillText(`PERFECT ${game.perfectCount}/${TOTAL_LAPS * 4}  •  KOMBO MAKS ${game.comboMax > 0 ? '×' + game.comboMax : '—'}  •  SKOR ${game.score.toLocaleString('en-US')} PTS`, cx, cy + 28);
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText(`Jatuh ×${game.falls}  •  TEKAN R UNTUK ULANG`, cx, cy + 62);
}

/** Draw one frame. dt advances particles only; the game state is the
 *  single source of truth, so a screenshot is a render of live state. */
export function render(ctx, game, dt) {
  if (game.fellFlash === 1 && prevFellFlash < 1) {
    const b = game.bridges[game.activeBridge];
    const c = bridgeCentre(b);
    spawnSplash(c.x, c.y);
  }
  prevFellFlash = game.fellFlash;

  drawSea(ctx, game.animT);
  drawTrack(ctx);
  for (const b of game.bridges) {
    drawBridge(ctx, game, b, b.id === game.activeBridge && game.screen === 'racing');
  }
  drawFinish(ctx, game);

  // Ghost rival (skip on the finished screen once the race is over? No —
  // the ghost keeps its pace and parks at its own finish, same clock).
  drawGhost(ctx, game.ghostS, tangentAt(game.ghostS));

  // Player car (+ separated shadow while hopping).
  const car = game.car;
  if (car.hopT > 0) {
    // Airborne: the shadow stays on the ground, separated from the car,
    // so the hop reads even in a still frame.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(car.x + 5, car.y + 14, 15, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(0, -14);
    drawCar(ctx, { ...car, y: car.y }, car.steer);
    ctx.restore();
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(car.x + 2, car.y + 4, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    drawCar(ctx, car, car.steer);
  }

  // Slipstream wind lines while the Snap-Lock boost runs.
  if (game.boostT > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    const a = car.angle;
    for (let i = 0; i < 3; i++) {
      const off = (i - 1) * 12;
      const bx = car.x - Math.cos(a) * (20 + i * 8) - Math.sin(a) * off;
      const by = car.y - Math.sin(a) * (20 + i * 8) + Math.cos(a) * off;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx - Math.cos(a) * 16, by - Math.sin(a) * 16);
      ctx.stroke();
    }
  }

  // Particles.
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.t -= dt;
    if (p.t <= 0) {
      particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 160 * dt;
    ctx.fillStyle = p.kind === 'splash' ? 'rgba(224,242,254,0.9)' : 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3 + (1 - p.t / p.max) * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  drawHud(ctx, game);
  if (game.screen === 'title') drawTitle(ctx, game);
  if (game.screen === 'finished') drawFinishBanner(ctx, game);
}
