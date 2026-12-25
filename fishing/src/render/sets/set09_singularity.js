// Set 09: 【星际奇点】 (Interstellar Singularity) — Studio-Grade Sakuga VFX Renderer
// Aesthetic: Gurren Lagann × Interstellar Gargantua × Studio Trigger Cosmic Sakuga
// Strictly confined to stage Canvas 2D with bounded pools & crisp 60fps cel-shaded craft.

import {
  INK,
  TAU,
  clamp,
  lerp,
  easeOutCubic,
  easeInCubic,
  easeOutBack,
  hash2,
  drawAnimeSplashCrown,
  drawAnimeRipple,
  drawStarburst,
  drawSpeedLines,
  drawKanjiStamp,
} from '../vfxEngine.js';

// ═══════════════════════════════════════════════════════════════════════════
//  PALETTE & CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════

const PAL = {
  void: '#0b061d',
  voidDeep: '#140a33',
  voidEdge: '#23104f',
  ink: INK,
  violetDeep: '#4c1fd1',
  violet: '#8e5cff',
  violetLit: '#b78cff',
  violetPale: '#e3d4ff',
  amberDeep: '#c84b14',
  amber: '#ff9d42',
  amberBright: '#ffc966',
  goldHot: '#ffe79e',
  whiteHot: '#fffaf0',
  white: '#ffffff',
  cyanIridescent: '#9bf5ff',
  magentaNova: '#e66bff',
};

// Whitehole Supernova 4-Beat Timeline (2.10s total)
const WH_DUR = 2.10;
const WH_B1_END = 0.42; // Implosion crush
const WH_B2_END = 0.65; // Reversal snap (impact frame + diamond flare)
const WH_B3_END = 1.55; // Supernova fountain eruption

// Bounded Pool Caps
const MAX_WHITEHOLES = 2;
const MAX_GRAV_PULLS = 4;
const MAX_CAST_PULSES = 4;
const MAX_BITE_PULSES = 4;
const MAX_CATCH_PULSES = 6;
const EMBER_COUNT = 20;
const STAR_ARC_COUNT = 26;
const FILAMENT_COUNT = 14;
const COMET_SHARD_COUNT = 18;
const NEBULA_WISP_COUNT = 8;
const BOBBER_MOTE_COUNT = 12;

// Pre-computed crystal shard trajectories per seed slot (allocated lazily per burst)
function buildCometShards(seed) {
  const out = [];
  for (let i = 0; i < COMET_SHARD_COUNT; i++) {
    const h0 = hash2(seed * 11.3 + i, 2.7);
    const h1 = hash2(seed * 5.9 + i, 8.3);
    const h2 = hash2(seed * 17.1 + i, 4.1);
    const h3 = hash2(seed * 3.7 + i, 13.9);
    // Fountain cone bursting strongly upward (-PI/2) and fanning outward
    const fan = (i / (COMET_SHARD_COUNT - 1) - 0.5) * 1.95 + (h0 - 0.5) * 0.24;
    const ang = -Math.PI * 0.5 + fan;
    const spd = 210 + h1 * 290;
    const delay = h2 * 0.14;
    const sz = 6 + h3 * 8.5;
    const paletteIdx = i % 3;
    out.push({
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd * (0.95 + h0 * 0.3),
      grav: 260 + h1 * 180,
      delay,
      size: sz,
      rot: ang,
      spin: (h2 - 0.5) * 9,
      fill: paletteIdx === 0 ? PAL.goldHot : paletteIdx === 1 ? PAL.violetLit : PAL.cyanIridescent,
      shade: paletteIdx === 0 ? PAL.amber : paletteIdx === 1 ? PAL.violet : PAL.violetLit,
      tailColor: paletteIdx === 0 ? PAL.amber : paletteIdx === 1 ? PAL.magentaNova : PAL.cyanIridescent,
      seed: seed + i * 7.13,
    });
  }
  return out;
}

function buildNebulaWisps(seed) {
  const out = [];
  for (let i = 0; i < NEBULA_WISP_COUNT; i++) {
    const h0 = hash2(seed * 7.3 + i, 1.9);
    const h1 = hash2(seed * 13.1 + i, 6.4);
    const h2 = hash2(seed * 2.9 + i, 11.7);
    const side = i % 2 === 0 ? 1 : -1;
    out.push({
      dx: side * (26 + h0 * 140),
      dy: -25 - h1 * 195,
      rx: 42 + h2 * 48,
      ry: 14 + h0 * 18,
      rot: side * (0.18 + h1 * 0.45),
      driftX: side * (16 + h2 * 34),
      driftY: -22 - h0 * 44,
      color: i % 3 === 0 ? PAL.violetLit : i % 3 === 1 ? PAL.amberBright : PAL.cyanIridescent,
      shade: i % 3 === 0 ? PAL.violetDeep : i % 3 === 1 ? PAL.magentaNova : PAL.violet,
      seed: seed + i * 3.7,
    });
  }
  return out;
}

function pushBounded(arr, item, max) {
  if (arr.length >= max) arr.shift();
  arr.push(item);
}

// ═══════════════════════════════════════════════════════════════════════════
//  CRAFTED COSMIC SAKUGA DRAWING HELPERS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Crisp anime four-point relativistic diamond star flare with optional anamorphic streak.
 */
function drawDiamondFlare(g, x, y, rx, ry, opts = {}) {
  const {
    rot = 0,
    coreColor = PAL.white,
    rimColor = PAL.violetLit,
    streakW = 0,
    streakH = 0,
    alpha = 1,
  } = opts;
  if (alpha <= 0.01 || (rx <= 0.5 && ry <= 0.5)) return;

  const baseAlpha = g.globalAlpha * clamp(alpha, 0, 1);
  g.save();
  g.translate(x, y);
  g.rotate(rot);

  // Additive radial corona
  const glowR = Math.max(4, Math.max(rx, ry) * 1.15);
  g.save();
  g.globalCompositeOperation = 'lighter';
  const rg = g.createRadialGradient(0, 0, 0, 0, 0, glowR);
  rg.addColorStop(0, coreColor);
  rg.addColorStop(0.32, rimColor);
  rg.addColorStop(1, 'rgba(142,92,255,0)');
  g.globalAlpha = baseAlpha * 0.62;
  g.fillStyle = rg;
  g.beginPath();
  g.arc(0, 0, glowR, 0, TAU);
  g.fill();

  // Horizontal anamorphic cinema lens streak
  if (streakW > 2 && streakH > 0.5) {
    g.globalAlpha = baseAlpha * 0.78;
    const sg = g.createLinearGradient(-streakW, 0, streakW, 0);
    sg.addColorStop(0, 'rgba(142,92,255,0)');
    sg.addColorStop(0.28, rimColor);
    sg.addColorStop(0.5, coreColor);
    sg.addColorStop(0.72, rimColor);
    sg.addColorStop(1, 'rgba(142,92,255,0)');
    g.fillStyle = sg;
    g.beginPath();
    g.moveTo(-streakW, 0);
    g.quadraticCurveTo(0, -streakH, streakW, 0);
    g.quadraticCurveTo(0, streakH, -streakW, 0);
    g.closePath();
    g.fill();
  }
  g.restore();

  // Outer colored razor 4-point star
  const draw4Pt = (w, h, waist) => {
    g.beginPath();
    g.moveTo(0, -h);
    g.quadraticCurveTo(w * waist, -h * waist, w, 0);
    g.quadraticCurveTo(w * waist, h * waist, 0, h);
    g.quadraticCurveTo(-w * waist, h * waist, -w, 0);
    g.quadraticCurveTo(-w * waist, -h * waist, 0, -h);
    g.closePath();
  };

  g.globalAlpha = baseAlpha;
  draw4Pt(rx, ry, 0.14);
  g.fillStyle = rimColor;
  g.fill();

  // Crisp inner incandescent diamond
  draw4Pt(rx * 0.66, ry * 0.66, 0.12);
  g.fillStyle = coreColor;
  g.fill();

  g.restore();
}

/**
 * Cel-shaded crystal comet shard with faceted diamond head and glowing curved arc tail.
 */
function drawCrystalComet(g, x, y, vx, vy, size, opts = {}) {
  const {
    fill = PAL.goldHot,
    shade = PAL.amber,
    tailColor = PAL.violetLit,
    rot = 0,
    alpha = 1,
  } = opts;
  if (alpha <= 0.01 || size <= 0.6) return;

  const spd = Math.hypot(vx, vy);
  const ang = spd > 1 ? Math.atan2(vy, vx) : rot;
  const tailLen = clamp(spd * 0.11, size * 2.1, size * 7.2);
  const baseAlpha = g.globalAlpha * clamp(alpha, 0, 1);

  g.save();
  g.translate(x, y);
  g.rotate(ang);

  // Additive tapered plasma comet tail
  g.save();
  g.globalCompositeOperation = 'lighter';
  const tg = g.createLinearGradient(-tailLen, 0, size * 0.4, 0);
  tg.addColorStop(0, 'rgba(142,92,255,0)');
  tg.addColorStop(0.55, tailColor);
  tg.addColorStop(1, PAL.whiteHot);
  g.globalAlpha = baseAlpha * 0.85;
  g.fillStyle = tg;
  g.beginPath();
  g.moveTo(size * 0.35, -size * 0.48);
  g.quadraticCurveTo(-tailLen * 0.45, -size * 0.16, -tailLen, 0);
  g.quadraticCurveTo(-tailLen * 0.45, size * 0.16, size * 0.35, size * 0.48);
  g.closePath();
  g.fill();
  g.restore();

  // Faceted cel crystal shard head (rotated cleanly with slight tumble feel)
  g.globalAlpha = baseAlpha;
  g.beginPath();
  g.moveTo(size * 1.15, 0);
  g.lineTo(size * 0.12, -size * 0.62);
  g.lineTo(-size * 0.88, -size * 0.12);
  g.lineTo(-size * 0.52, size * 0.36);
  g.lineTo(size * 0.18, size * 0.6);
  g.closePath();

  g.fillStyle = shade;
  g.fill();

  // Upper lit facet
  g.beginPath();
  g.moveTo(size * 1.15, 0);
  g.lineTo(size * 0.12, -size * 0.62);
  g.lineTo(-size * 0.88, -size * 0.12);
  g.lineTo(size * 0.14, 0.04 * size);
  g.closePath();
  g.fillStyle = fill;
  g.fill();

  // Specular glint sliver
  g.beginPath();
  g.moveTo(size * 0.82, -size * 0.06);
  g.lineTo(size * 0.18, -size * 0.36);
  g.lineTo(-size * 0.15, -size * 0.1);
  g.closePath();
  g.fillStyle = PAL.white;
  g.fill();

  // Stark indigo anime ink edge
  g.beginPath();
  g.moveTo(size * 1.15, 0);
  g.lineTo(size * 0.12, -size * 0.62);
  g.lineTo(-size * 0.88, -size * 0.12);
  g.lineTo(-size * 0.52, size * 0.36);
  g.lineTo(size * 0.18, size * 0.6);
  g.closePath();
  g.strokeStyle = PAL.ink;
  g.lineWidth = Math.max(1.2, size * 0.18);
  g.lineJoin = 'round';
  g.stroke();

  g.restore();
}

/**
 * Sculpted cel-shaded cosmic nebula ribbon puff (layered translucent curved wisps).
 */
function drawNebulaWisp(g, x, y, rx, ry, rot, fill, shade, alpha) {
  if (alpha <= 0.01 || rx <= 2 || ry <= 1) return;
  const baseAlpha = g.globalAlpha * clamp(alpha, 0, 1);
  g.save();
  g.translate(x, y);
  g.rotate(rot);

  // Outer diffuse additive glow
  g.save();
  g.globalCompositeOperation = 'lighter';
  const rg = g.createRadialGradient(0, 0, 0, 0, 0, Math.max(rx, 4));
  rg.addColorStop(0, fill);
  rg.addColorStop(0.55, shade);
  rg.addColorStop(1, 'rgba(142,92,255,0)');
  g.globalAlpha = baseAlpha * 0.42;
  g.scale(1, Math.max(0.2, ry / Math.max(1, rx)));
  g.fillStyle = rg;
  g.beginPath();
  g.arc(0, 0, rx * 1.25, 0, TAU);
  g.fill();
  g.restore();

  // Crisp curved cel-shaded wisp body
  g.beginPath();
  g.moveTo(-rx, 0);
  g.bezierCurveTo(-rx * 0.45, -ry * 1.35, rx * 0.35, -ry * 0.65, rx, -ry * 0.18);
  g.bezierCurveTo(rx * 0.45, ry * 1.15, -rx * 0.35, ry * 0.9, -rx, 0);
  g.closePath();

  g.globalAlpha = baseAlpha * 0.45;
  g.fillStyle = shade;
  g.fill();

  // Inner bright ribbon crest
  g.beginPath();
  g.moveTo(-rx * 0.72, -ry * 0.08);
  g.bezierCurveTo(-rx * 0.25, -ry * 0.78, rx * 0.25, -ry * 0.35, rx * 0.75, -ry * 0.16);
  g.bezierCurveTo(rx * 0.32, ry * 0.12, -rx * 0.2, ry * 0.25, -rx * 0.72, -ry * 0.08);
  g.closePath();
  g.globalAlpha = baseAlpha * 0.68;
  g.fillStyle = fill;
  g.fill();

  // Delicate ink wisp accent along top crest
  g.globalAlpha = baseAlpha * 0.36;
  g.strokeStyle = PAL.white;
  g.lineWidth = Math.max(0.9, ry * 0.1);
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-rx * 0.65, -ry * 0.22);
  g.quadraticCurveTo(0, -ry * 0.65, rx * 0.58, -ry * 0.2);
  g.stroke();

  g.restore();
}

/**
 * Tiny silhouette cosmic fish / starlight creature drawn faintly toward the singularity on 4pc+.
 */
function drawTinyFishSilhouette(g, x, y, size, ang, alpha, color) {
  if (alpha <= 0.01 || size <= 1) return;
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.globalAlpha *= clamp(alpha, 0, 1);

  g.fillStyle = color;
  g.beginPath();
  g.moveTo(size * 1.15, 0);
  g.quadraticCurveTo(size * 0.25, -size * 0.62, -size * 0.65, -size * 0.14);
  g.lineTo(-size * 1.25, -size * 0.55);
  g.lineTo(-size * 0.92, 0);
  g.lineTo(-size * 1.25, size * 0.55);
  g.lineTo(-size * 0.65, size * 0.14);
  g.quadraticCurveTo(size * 0.25, size * 0.62, size * 1.15, 0);
  g.closePath();
  g.fill();

  // Bright little dorsal glint
  g.fillStyle = PAL.whiteHot;
  g.globalAlpha *= 0.72;
  g.beginPath();
  g.ellipse(size * 0.35, -size * 0.16, size * 0.32, size * 0.12, -0.2, 0, TAU);
  g.fill();

  g.restore();
}

/**
 * Draws a sculpted half-arc of the bent Einstein relativistic lensing crescent
 * (upper if dir === -1, lower if dir === +1) hugging the black hole event horizon.
 */
function drawEinsteinLensArc(g, rCore, dir, chargeNorm, t, spinDir = 1) {
  const outerRX = rCore * (1.42 + chargeNorm * 0.18);
  const outerRY = rCore * (1.36 + chargeNorm * 0.22);
  const innerRX = rCore * 1.03;
  const innerRY = rCore * 1.02;
  const squash = dir < 0 ? 1.0 : 0.86;
  const thickScale = dir < 0 ? 1.0 : 0.72;

  const arcPath = (outMul, inMul, sway) => {
    const p = new Path2D();
    const ox = outerRX * outMul;
    const oy = outerRY * outMul * squash;
    const ix = innerRX * inMul;
    const iy = innerRY * inMul * squash;
    const xSpread = rCore * 2.02;
    const yBase = dir * rCore * 0.04;

    p.moveTo(-xSpread, yBase);
    p.bezierCurveTo(
      -ox * 1.08, dir * (oy * 0.44 + sway),
      -ox * 0.68, dir * (oy * 1.12 + sway * 0.5),
      0, dir * (oy * 1.08)
    );
    p.bezierCurveTo(
      ox * 0.68, dir * (oy * 1.12 - sway * 0.5),
      ox * 1.08, dir * (oy * 0.44 - sway),
      xSpread, yBase
    );
    p.bezierCurveTo(
      ix * 1.24, dir * (iy * 0.12),
      ix * 0.74, dir * (iy * 0.96),
      0, dir * (iy * 0.98)
    );
    p.bezierCurveTo(
      -ix * 0.74, dir * (iy * 0.96),
      -ix * 1.24, dir * (iy * 0.12),
      -xSpread, yBase
    );
    p.closePath();
    return p;
  };

  const wobble = Math.sin(t * 5.2 * spinDir) * rCore * 0.045;
  const outerShell = arcPath(1.0 + 0.08 * thickScale, 0.99, wobble);
  const midPlasma = arcPath(0.95 + 0.05 * thickScale, 1.0, wobble * 0.7);
  const hotLip = arcPath(0.84 + 0.02 * thickScale, 1.0, wobble * 0.35);

  g.save();
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // Stark cel ink border wrapping the bent Einstein light arc
  g.strokeStyle = PAL.ink;
  g.lineWidth = Math.max(2.1, rCore * 0.16);
  g.stroke(outerShell);

  // Outer electric-violet gravitational redshift rim
  g.fillStyle = dir < 0 ? PAL.violet : PAL.violetDeep;
  g.fill(outerShell);

  // Mid incandescent amber-orange lensed accretion plasma
  g.fillStyle = dir < 0 ? PAL.amber : PAL.amberDeep;
  g.fill(midPlasma);

  // Bright gold-cream Doppler-beamed inner crescent
  g.fillStyle = dir < 0 ? PAL.goldHot : PAL.amberBright;
  g.fill(hotLip);

  // Rotating relativistic hot-spot streak gliding across the lensed arch
  const pulsePhase = (t * 0.72 * spinDir + (dir < 0 ? 0 : 0.48)) % 1;
  const u = pulsePhase < 0 ? pulsePhase + 1 : pulsePhase;
  const ang = dir < 0 ? lerp(Math.PI * 1.12, Math.PI * 1.88, u) : lerp(Math.PI * 0.88, Math.PI * 0.12, u);
  const streakR = rCore * lerp(1.08, 1.24, thickScale * 0.5) * (dir < 0 ? 1 : 0.92);
  g.strokeStyle = PAL.whiteHot;
  g.lineWidth = Math.max(1.4, rCore * 0.11);
  g.globalAlpha *= Math.sin(u * Math.PI) * 0.92;
  g.beginPath();
  g.ellipse(0, 0, streakR * 1.04, streakR * squash * 0.96, 0, ang - 0.34, ang + 0.34);
  g.stroke();

  g.restore();
}

/**
 * Draws the sculpted equatorial accretion disk half (isFront: false = back arc, true = front arc crossing the core).
 */
function drawAccretionDiskHalf(g, rCore, chargeNorm, t, isFront) {
  const rxOut = rCore * (2.52 + chargeNorm * 0.48);
  const ryOut = rCore * (0.64 + chargeNorm * 0.12);
  const rxIn = rCore * 1.08;
  const ryIn = rCore * 0.28;

  const startA = isFront ? 0 : Math.PI;
  const endA = isFront ? Math.PI : TAU;
  const bandPath = (sOut, sIn) => {
    const p = new Path2D();
    p.ellipse(0, 0, rxOut * sOut, ryOut * sOut, 0, startA, endA, false);
    p.ellipse(0, 0, rxIn * sIn, ryIn * sIn, 0, endA, startA, true);
    p.closePath();
    return p;
  };

  const fullBand = bandPath(1.0, 1.0);
  const midBand = bandPath(0.84, 1.0);
  const hotBand = bandPath(0.66, 1.0);

  g.save();
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // Crisp indigo outer ink edge
  g.strokeStyle = PAL.ink;
  g.lineWidth = Math.max(2.4, rCore * 0.18);
  g.stroke(fullBand);

  // Outer violet-magenta plasma sweep
  g.fillStyle = isFront ? PAL.violet : PAL.violetDeep;
  g.fill(fullBand);

  // Rich cel-shaded incandescent orange-amber accretion torus
  g.fillStyle = isFront ? PAL.amber : PAL.amberDeep;
  g.fill(midBand);

  // Hot golden inner photon-fed belt
  g.fillStyle = isFront ? PAL.goldHot : PAL.amberBright;
  g.fill(hotBand);

  // Swirling cel speed streaks racing around the disk
  g.save();
  g.clip(fullBand);
  const streakCount = isFront ? 4 : 3;
  for (let i = 0; i < streakCount; i++) {
    const ph = ((t * (2.6 + i * 0.35) + i * 1.73) % TAU) / TAU;
    const ang = isFront ? lerp(0.08, Math.PI - 0.08, ph) : lerp(Math.PI + 0.08, TAU - 0.08, ph);
    const rr = lerp(0.56, 0.92, i / streakCount);
    g.strokeStyle = i % 2 === 0 ? PAL.whiteHot : PAL.violetPale;
    g.lineWidth = Math.max(1.2, rCore * (i % 2 === 0 ? 0.12 : 0.08));
    g.globalAlpha = Math.sin(ph * Math.PI) * (isFront ? 0.95 : 0.65);
    g.beginPath();
    g.ellipse(0, 0, rxOut * rr, ryOut * rr, 0, ang - 0.38, ang + 0.38);
    g.stroke();
  }
  g.restore();

  // Sharp inner highlight rim on the front sweep crossing the event horizon void
  if (isFront) {
    g.strokeStyle = PAL.whiteHot;
    g.lineWidth = Math.max(1.4, rCore * 0.095);
    g.beginPath();
    g.ellipse(0, 0, rxIn * 1.04, ryIn * 1.06, 0, 0.18, Math.PI - 0.18);
    g.stroke();
  }

  g.restore();
}

/**
 * Evaluates a point and tangent on the curved dark-matter gravity line (cubic Bezier with live ripple).
 */
function evalGravityCurve(x0, y0, cx1, cy1, cx2, cy2, x1, y1, u) {
  const m = 1 - u;
  const x = m * m * m * x0 + 3 * m * m * u * cx1 + 3 * m * u * u * cx2 + u * u * u * x1;
  const y = m * m * m * y0 + 3 * m * m * u * cy1 + 3 * m * u * u * cy2 + u * u * u * y1;
  const tx = 3 * m * m * (cx1 - x0) + 6 * m * u * (cx2 - cx1) + 3 * u * u * (x1 - cx2);
  const ty = 3 * m * m * (cy1 - y0) + 6 * m * u * (cy2 - cy1) + 3 * u * u * (y1 - cy2);
  return { x, y, tx, ty };
}

// ═══════════════════════════════════════════════════════════════════════════
//  SET 09 RENDERER FACTORY
// ═══════════════════════════════════════════════════════════════════════════

export function createSetRenderer() {
  let simTime = 0;
  let lastW = 1280;
  let lastH = 720;
  let lastWaterY = 420;
  let lastBobX = 790;
  let lastBobY = 495;
  let hasBobberPos = false;
  let chargeNorm = 0;
  let rawCharge = 0;
  let seedSeq = 1;

  // Bounded Transient Pools
  const whiteholeBursts = [];
  const gravityPulls = [];
  const castPulses = [];
  const bitePulses = [];
  const catchPulses = [];

  // Fixed-size Ambient Cosmic Pools (zero per-frame allocations)
  const starArcs = Array.from({ length: STAR_ARC_COUNT }, (_, i) => ({
    angle: hash2(i * 4.1, 1.3) * TAU,
    dist: 58 + hash2(i * 9.7, 3.1) * 235,
    len: 0.08 + hash2(i * 2.3, 7.9) * 0.22,
    speed: (0.18 + hash2(i * 6.7, 5.3) * 0.34) * (i % 3 === 0 ? -0.7 : 1),
    alpha: 0.25 + hash2(i * 3.1, 11.7) * 0.5,
    size: 1.2 + hash2(i * 7.7, 9.1) * 2.0,
    warm: i % 4 === 0,
  }));

  const emberStream = Array.from({ length: EMBER_COUNT }, (_, i) => ({
    phase: hash2(i * 5.3, 2.9),
    speed: 0.22 + hash2(i * 8.1, 6.7) * 0.28,
    baseAng: hash2(i * 11.3, 4.1) * TAU,
    startDist: 120 + hash2(i * 3.7, 13.3) * 185,
    curl: (i % 2 === 0 ? 1 : -1) * (0.9 + hash2(i * 6.1, 8.9) * 0.85),
    size: 1.8 + hash2(i * 4.9, 15.1) * 2.8,
    warm: i % 3 === 0,
  }));

  const intakeFilaments = Array.from({ length: FILAMENT_COUNT }, (_, i) => ({
    armOffset: (i / FILAMENT_COUNT) * TAU,
    phase: hash2(i * 3.3, 19.7),
    speed: 0.24 + hash2(i * 6.9, 12.1) * 0.22,
    maxR: 92 + hash2(i * 8.7, 5.5) * 145,
    width: 1.4 + hash2(i * 2.1, 17.3) * 1.8,
    hasFish: i % 4 === 0,
    warm: i % 3 === 1,
  }));

  function nextSeed() {
    seedSeq = (seedSeq + 1.371) % 9973;
    return seedSeq;
  }

  function resolveCharge(ctx) {
    if (!ctx) return;
    const ch = ctx.blackholeCharge ?? ctx.rt?.blackholeCharge;
    const every = ctx.whiteholeEvery ?? ctx.stats?.whiteholeEvery ?? ctx.rt?.whiteholeEvery ?? 0;
    if (typeof ch === 'number' && Number.isFinite(ch)) {
      rawCharge = Math.max(0, ch);
      if (every > 0) {
        chargeNorm = clamp(rawCharge / every, 0, 1);
      } else {
        chargeNorm = clamp(Math.log1p(rawCharge) / Math.log1p(14), 0, 1);
      }
    }
  }

  function syncBobberFromCtx(ctx) {
    if (!ctx) return;
    const W = ctx.W || lastW;
    const H = ctx.H || lastH;
    const line0 = ctx.lines?.[0];
    if (line0 && typeof line0.xNorm === 'number' && typeof line0.yNorm === 'number' && line0.phase !== 'idle') {
      const targetX = line0.xNorm * W;
      const targetY = line0.yNorm * H;
      if (line0.phase === 'casting' && ctx.mainTip) {
        const cf = clamp((line0.phaseT ?? 1) / 0.35, 0, 1);
        const tipX = Number.isFinite(ctx.mainTip.tipX) ? ctx.mainTip.tipX : ctx.mainTip.x;
        const tipY = Number.isFinite(ctx.mainTip.tipY) ? ctx.mainTip.tipY : ctx.mainTip.y;
        if (Number.isFinite(tipX) && Number.isFinite(tipY)) {
          lastBobX = lerp(tipX, targetX, cf);
          lastBobY = lerp(tipY, targetY, cf) - Math.sin(cf * Math.PI) * 95;
        } else {
          lastBobX = targetX;
          lastBobY = targetY;
        }
      } else {
        lastBobX = targetX;
        lastBobY = targetY;
      }
      hasBobberPos = true;
    } else if (!hasBobberPos) {
      lastBobX = W * 0.62;
      lastBobY = (ctx.waterY || H * 0.6) + H * 0.14;
    }
  }

  // ─── UPDATE ──────────────────────────────────────────────────────────────

  function update(rawDt, ctx) {
    const dt = clamp(Number(rawDt) || 0, 0, 0.05);
    simTime += dt;

    if (ctx) {
      if (ctx.W > 0) lastW = ctx.W;
      if (ctx.H > 0) lastH = ctx.H;
      if (ctx.waterY > 0) lastWaterY = ctx.waterY;
      resolveCharge(ctx);
      syncBobberFromCtx(ctx);
    }

    const vfx = ctx?.vfx || null;
    const W = lastW;
    const H = lastH;

    // Step Whitehole Supernova 4-Beat Ultimates
    let wIdx = 0;
    for (let i = 0; i < whiteholeBursts.length; i++) {
      const b = whiteholeBursts[i];
      b.t += dt;
      const bx = b.xNorm * W;
      const by = b.yNorm * H;

      // Trigger Beat 2 Reversal Snap once on crossing 0.42s
      if (!b.beat2Fired && b.t >= WH_B1_END) {
        b.beat2Fired = true;
        if (vfx) {
          vfx.triggerImpactFrame?.(0.16, 'invert', 0.05);
          vfx.addCameraShake?.(19);
        }
      }

      // Trigger Beat 3 Supernova Fountain Eruption once on crossing 0.65s
      if (!b.beat3Fired && b.t >= WH_B2_END) {
        b.beat3Fired = true;
        if (vfx) {
          vfx.addCameraShake?.(14);
          vfx.spawnParticles?.(bx, by - 12, {
            count: 20,
            kind: 'shard',
            color: PAL.goldHot,
            accent: PAL.violet,
            speed: 310,
            spread: Math.PI * 1.45,
            dir: -Math.PI * 0.5,
            grav: 240,
            size: 6.2,
            life: 0.92,
          });
          vfx.spawnParticles?.(bx, by - 8, {
            count: 14,
            kind: 'spark',
            color: PAL.whiteHot,
            accent: PAL.violetLit,
            speed: 360,
            spread: Math.PI * 1.7,
            dir: -Math.PI * 0.5,
            grav: 110,
            size: 4.8,
            life: 0.62,
          });
          vfx.spawnKira?.(bx, by - 46, {
            count: 7,
            radius: 14,
            color: PAL.whiteHot,
            accent: PAL.violetLit,
            spread: 95,
            life: 0.85,
          });
        }
      }

      // Gentle Beat 4 lingering nova sparks
      if (!b.beat4Fired && b.t >= WH_B3_END) {
        b.beat4Fired = true;
        if (vfx) {
          vfx.spawnKira?.(bx, by - 30, {
            count: 5,
            radius: 11,
            color: PAL.cyanIridescent,
            accent: PAL.amberBright,
            spread: 110,
            life: 0.72,
          });
        }
      }

      if (b.t < b.dur) whiteholeBursts[wIdx++] = b;
    }
    whiteholeBursts.length = wIdx;

    // Step Gravity Pull Pulses
    wIdx = 0;
    for (let i = 0; i < gravityPulls.length; i++) {
      const p = gravityPulls[i];
      p.t += dt;
      if (p.t < p.dur) gravityPulls[wIdx++] = p;
    }
    gravityPulls.length = wIdx;

    // Step Cast / Bite / Catch Pulses
    wIdx = 0;
    for (let i = 0; i < castPulses.length; i++) {
      const p = castPulses[i];
      p.t += dt;
      if (p.t < p.dur) castPulses[wIdx++] = p;
    }
    castPulses.length = wIdx;

    wIdx = 0;
    for (let i = 0; i < bitePulses.length; i++) {
      const p = bitePulses[i];
      p.t += dt;
      if (p.t < p.dur) bitePulses[wIdx++] = p;
    }
    bitePulses.length = wIdx;

    wIdx = 0;
    for (let i = 0; i < catchPulses.length; i++) {
      const p = catchPulses[i];
      p.t += dt;
      if (p.t < p.dur) catchPulses[wIdx++] = p;
    }
    catchPulses.length = wIdx;
  }

  // ─── DRAW LINE (Dark-Matter Gravity String) ──────────────────────────────

  function drawLine(g, x0, y0, x1, y1, opts = {}) {
    const t = opts.t ?? simTime;
    const phase = opts.phase || 'waiting';
    const tension = clamp(opts.tension ?? (phase === 'biting' ? 0.92 : phase === 'reeling' ? 0.75 : 0.25), 0, 1);
    const castFrac = clamp(opts.castFrac ?? 1, 0, 1);
    const slot = opts.slot || 0;

    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    if (dist < 4) return;

    const ux = dx / dist;
    const uy = dy / dist;
    const nx = -uy;
    const ny = ux;

    // Sag & live space-time warp vibration
    const sag = lerp(34, 4, tension) * (0.55 + 0.45 * castFrac);
    const warpWave = Math.sin(t * (phase === 'biting' ? 28 : 4.6) + slot * 1.9) * lerp(9, 2.5, tension);
    const cx1 = lerp(x0, x1, 0.30) + nx * warpWave * 0.6;
    const cy1 = lerp(y0, y1, 0.30) + sag * 0.85 + ny * warpWave * 0.35;
    const cx2 = lerp(x0, x1, 0.70) - nx * warpWave * 0.5;
    const cy2 = lerp(y0, y1, 0.70) + sag * 0.68 - ny * warpWave * 0.25;

    const midPt = evalGravityCurve(x0, y0, cx1, cy1, cx2, cy2, x1, y1, 0.5);
    const midAng = Math.atan2(midPt.ty, midPt.tx);

    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';

    // 1. Midpoint starlight lens warp distortion (curved light bowing around gravity string!)
    if (dist > 70 && castFrac > 0.35) {
      const lensScale = clamp((dist - 60) / 220, 0.35, 1.0) * (0.72 + tension * 0.35);
      g.save();
      g.translate(midPt.x, midPt.y);
      g.rotate(midAng);
      g.globalCompositeOperation = 'lighter';

      const haloR = 26 * lensScale;
      const rg = g.createRadialGradient(0, 0, 0, 0, 0, haloR);
      rg.addColorStop(0, 'rgba(183,140,255,0.28)');
      rg.addColorStop(0.55, 'rgba(142,92,255,0.12)');
      rg.addColorStop(1, 'rgba(142,92,255,0)');
      g.fillStyle = rg;
      g.beginPath();
      g.ellipse(0, 0, haloR * 1.45, haloR * 0.72, 0, 0, TAU);
      g.fill();

      // Bowed starlight arcs curving above & below the midpoint
      for (const sgn of [-1, 1]) {
        g.strokeStyle = sgn < 0 ? PAL.violetPale : PAL.amberBright;
        g.lineWidth = 1.45;
        g.globalAlpha = 0.42 + 0.22 * Math.sin(t * 3.8 + sgn);
        g.beginPath();
        g.moveTo(-28 * lensScale, sgn * 3 * lensScale);
        g.quadraticCurveTo(0, sgn * (19 + Math.sin(t * 5) * 3) * lensScale, 28 * lensScale, sgn * 3 * lensScale);
        g.stroke();

        // Outer secondary fainter arc
        g.strokeStyle = PAL.violetLit;
        g.lineWidth = 0.9;
        g.globalAlpha = 0.24;
        g.beginPath();
        g.moveTo(-18 * lensScale, sgn * 9 * lensScale);
        g.quadraticCurveTo(0, sgn * 25 * lensScale, 18 * lensScale, sgn * 9 * lensScale);
        g.stroke();
      }
      g.restore();
    }

    // 2. Outer soft additive violet-amber energy aura along the string
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = tension > 0.65 ? PAL.amber : PAL.violet;
    g.lineWidth = 7.5 + tension * 3.5;
    g.globalAlpha = 0.28 + tension * 0.16;
    g.beginPath();
    g.moveTo(x0, y0);
    g.bezierCurveTo(cx1, cy1, cx2, cy2, x1, y1);
    g.stroke();
    g.restore();

    // 3. Stark dark-matter obsidian string core with deep violet ink edge
    g.strokeStyle = PAL.ink;
    g.lineWidth = 5.4;
    g.beginPath();
    g.moveTo(x0, y0);
    g.bezierCurveTo(cx1, cy1, cx2, cy2, x1, y1);
    g.stroke();

    g.strokeStyle = PAL.void;
    g.lineWidth = 3.2;
    g.stroke();

    // 4. Inner live electric-violet / gold tension filament
    g.strokeStyle = tension > 0.65 ? PAL.goldHot : PAL.violetLit;
    g.lineWidth = 1.45 + tension * 0.55;
    g.beginPath();
    g.moveTo(x0, y0);
    g.bezierCurveTo(cx1, cy1, cx2, cy2, x1, y1);
    g.stroke();

    // 5. Gravitational shear rings sliding smoothly down into the bobber
    const shearCount = 3;
    for (let i = 0; i < shearCount; i++) {
      const su = ((t * (0.68 + tension * 0.55) + i / shearCount + slot * 0.23) % 1);
      const u = easeInCubic(0.18 + su * 0.78);
      const pt = evalGravityCurve(x0, y0, cx1, cy1, cx2, cy2, x1, y1, u);
      const ang = Math.atan2(pt.ty, pt.tx);
      const env = Math.sin(su * Math.PI);
      const ringRy = (5.5 + (1 - su) * 6.5) * (0.75 + tension * 0.35);
      const ringRx = ringRy * 0.34;

      g.save();
      g.translate(pt.x, pt.y);
      g.rotate(ang);
      g.globalAlpha = env * 0.88;
      g.strokeStyle = i % 2 === 0 ? PAL.amberBright : PAL.violetLit;
      g.lineWidth = 1.9;
      g.beginPath();
      g.ellipse(0, 0, ringRx, ringRy, 0, 0, TAU);
      g.stroke();

      g.strokeStyle = PAL.whiteHot;
      g.lineWidth = 0.85;
      g.beginPath();
      g.ellipse(0, 0, ringRx, ringRy, 0, -Math.PI * 0.45, Math.PI * 0.45);
      g.stroke();
      g.restore();
    }

    // 6. Glowing violet & amber orbital beads corkscrewing into the black hole bobber
    const beadCount = 6;
    for (let i = 0; i < beadCount; i++) {
      const bu = ((t * (0.48 + tension * 0.35) + i / beadCount + slot * 0.17) % 1);
      const u = lerp(0.08, 0.96, easeInCubic(bu * 0.92 + 0.08) * 0.96 + 0.04);
      const pt = evalGravityCurve(x0, y0, cx1, cy1, cx2, cy2, x1, y1, clamp(u, 0, 1));
      const tLen = Math.hypot(pt.tx, pt.ty) || 1;
      const pnx = -pt.ty / tLen;
      const pny = pt.tx / tLen;
      const orbitAng = t * 6.5 + i * 2.09 + bu * 7.5;
      const orbitR = (10.5 * (1 - bu * 0.62)) + tension * 2.5;
      const bx = pt.x + pnx * Math.cos(orbitAng) * orbitR;
      const by = pt.y + pny * Math.cos(orbitAng) * orbitR;
      const depth = Math.sin(orbitAng); // -1 behind, +1 front
      const beadR = (2.1 + (depth + 1) * 0.95) * (1 - bu * 0.35);
      const isAmber = i % 2 === 0;
      const fade = Math.sin(bu * Math.PI);

      g.save();
      g.globalAlpha = fade * (0.68 + (depth + 1) * 0.16);
      // Soft halo
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = isAmber ? PAL.amber : PAL.violet;
      g.beginPath();
      g.arc(bx, by, beadR * 2.1, 0, TAU);
      g.fill();
      g.restore();

      // Cel bead with stark ink edge
      g.fillStyle = isAmber ? PAL.goldHot : PAL.violetPale;
      g.strokeStyle = PAL.ink;
      g.lineWidth = 1.25;
      g.beginPath();
      g.arc(bx, by, beadR, 0, TAU);
      g.fill();
      g.stroke();
      g.restore();
    }

    g.restore();
  }

  // ─── DRAW BOBBER (Miniature Rotating Anime Black Hole — REPLACES Sprite!) ─

  function drawBobber(g, x, y, opts = {}) {
    const t = opts.t ?? simTime;
    const phase = opts.phase || 'waiting';
    const slot = opts.slot || 0;

    if (slot === 0) {
      lastBobX = x;
      lastBobY = y;
      hasBobberPos = true;
    }

    const bitePulse = phase === 'biting' ? 1.18 + Math.sin(t * 28) * 0.12 : 1.0;
    const slotScale = slot === 0 ? 1.0 : 0.84;
    // Grow visibly and smoothly with charge while staying crisp and readable
    const rCore = (11.5 + chargeNorm * 7.8 + Math.min(rawCharge, 8) * 0.18) * slotScale * bitePulse;
    const spinSpeed = 1.0 + chargeNorm * 2.2 + (phase === 'biting' ? 1.8 : 0);
    const tilt = -0.24 + Math.sin(t * 1.45 + slot) * 0.06;
    const vibX = (phase === 'biting' || chargeNorm > 0.85) ? Math.sin(t * 53) * (0.9 + chargeNorm * 1.3) : 0;
    const vibY = (phase === 'biting' || chargeNorm > 0.85) ? Math.cos(t * 47) * (0.8 + chargeNorm * 1.0) : 0;

    g.save();
    g.translate(x + vibX, y + vibY);

    // 1. Wide atmospheric violet/amber gravitational glow halo
    g.save();
    g.globalCompositeOperation = 'lighter';
    const haloR = rCore * (3.15 + chargeNorm * 0.65);
    const rg = g.createRadialGradient(0, 0, rCore * 0.6, 0, 0, haloR);
    rg.addColorStop(0, 'rgba(255,201,102,0.42)');
    rg.addColorStop(0.28, 'rgba(183,140,255,0.28)');
    rg.addColorStop(0.62, 'rgba(142,92,255,0.12)');
    rg.addColorStop(1, 'rgba(142,92,255,0)');
    g.fillStyle = rg;
    g.beginPath();
    g.arc(0, 0, haloR, 0, TAU);
    g.fill();
    g.restore();

    // Rotate disk & Einstein lensing plane smoothly
    g.save();
    g.rotate(tilt);

    // 2. Back half of the equatorial accretion disk (behind event horizon)
    drawAccretionDiskHalf(g, rCore, chargeNorm, t * spinSpeed, false);

    // 3. Upper & Lower bent relativistic Einstein lensing arcs (Gargantua signature!)
    drawEinsteinLensArc(g, rCore, 1, chargeNorm, t * spinSpeed, 1);
    drawEinsteinLensArc(g, rCore, -1, chargeNorm, t * spinSpeed, 1);

    // 4. Jet-black event horizon core + crisp dual-ring photon sphere
    g.save();
    // Outer soft violet photon corona
    g.strokeStyle = PAL.violet;
    g.lineWidth = Math.max(2.6, rCore * 0.24);
    g.beginPath();
    g.arc(0, 0, rCore * 1.09, 0, TAU);
    g.stroke();

    // Pure deep-void obsidian singularity sphere
    g.fillStyle = PAL.void;
    g.beginPath();
    g.arc(0, 0, rCore * 0.99, 0, TAU);
    g.fill();

    // Subtle deep-indigo crescent rim inside core for anime cel readability
    g.save();
    g.clip();
    g.fillStyle = '#04020b';
    g.beginPath();
    g.arc(-rCore * 0.16, -rCore * 0.16, rCore * 0.94, 0, TAU);
    g.fill();
    g.restore();

    // Inner bright amber-gold photon ring (dual ring layer 1)
    g.strokeStyle = PAL.goldHot;
    g.lineWidth = Math.max(1.6, rCore * 0.13);
    g.beginPath();
    g.arc(0, 0, rCore * 1.0, 0, TAU);
    g.stroke();

    // Outer razor violet-white photon sphere (dual ring layer 2)
    g.strokeStyle = PAL.violetPale;
    g.lineWidth = Math.max(1.0, rCore * 0.08);
    g.beginPath();
    g.arc(0, 0, rCore * 1.15, 0, TAU);
    g.stroke();

    // Rotating blazing photon-sphere glint dots
    for (let i = 0; i < 2; i++) {
      const ga = t * 3.1 * spinSpeed + i * Math.PI;
      const gx = Math.cos(ga) * rCore * 1.01;
      const gy = Math.sin(ga) * rCore * 1.01;
      g.fillStyle = PAL.whiteHot;
      g.beginPath();
      g.arc(gx, gy, Math.max(1.2, rCore * 0.11), 0, TAU);
      g.fill();
    }
    g.restore();

    // 5. Front half of equatorial accretion disk sweeping cleanly across the void
    drawAccretionDiskHalf(g, rCore, chargeNorm, t * spinSpeed, true);

    g.restore(); // end tilt

    // 6. Swirling infalling stardust motes spiraling down into the photon sphere
    for (let i = 0; i < BOBBER_MOTE_COUNT; i++) {
      const mu = ((t * (0.58 + (i % 3) * 0.2) * (0.85 + chargeNorm * 0.5) + i / BOBBER_MOTE_COUNT) % 1);
      const dist = rCore * lerp(3.35 + chargeNorm * 0.55, 1.05, easeInCubic(mu));
      const ang = i * 2.39996 + mu * 4.8 + t * (1.5 + chargeNorm * 1.2);
      const mx = Math.cos(ang) * dist;
      const my = Math.sin(ang) * dist * 0.44;
      const mr = (1.5 + (i % 3) * 0.65) * (1 - mu * 0.42);
      const mAlpha = Math.sin(mu * Math.PI) * 0.92;
      const isWarm = i % 3 === 0;

      g.save();
      g.globalAlpha = mAlpha;
      // Short curved motion streak tail
      const prevAng = ang - 0.26;
      const prevDist = dist * 1.06;
      g.strokeStyle = isWarm ? PAL.amberBright : PAL.violetLit;
      g.lineWidth = mr * 0.72;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(Math.cos(prevAng) * prevDist, Math.sin(prevAng) * prevDist * 0.44);
      g.lineTo(mx, my);
      g.stroke();

      g.fillStyle = isWarm ? PAL.whiteHot : PAL.violetPale;
      g.beginPath();
      g.arc(mx, my, mr, 0, TAU);
      g.fill();
      g.restore();
    }

    // 7. Extra charged singularity corona ring + diamond glint when near full charge or biting
    if (chargeNorm > 0.65 || phase === 'biting') {
      const inten = phase === 'biting' ? 0.95 : clamp((chargeNorm - 0.65) / 0.35, 0, 1);
      const cr = rCore * (2.6 + Math.sin(t * 14) * 0.14);
      g.save();
      g.globalAlpha = inten * 0.8;
      g.strokeStyle = phase === 'biting' ? PAL.goldHot : PAL.violetPale;
      g.lineWidth = 1.6;
      g.setLineDash([7, 6]);
      g.beginPath();
      g.ellipse(0, 0, cr, cr * 0.34, tilt, 0, TAU);
      g.stroke();
      g.setLineDash([]);
      g.restore();

      if (phase === 'biting') {
        drawDiamondFlare(g, 0, -rCore * 0.1, rCore * 2.2, rCore * 1.4, {
          rot: t * 1.2,
          coreColor: PAL.whiteHot,
          rimColor: PAL.amber,
          alpha: 0.72,
        });
      }
    }

    g.restore();
    return true; // Replace default bobber sprite completely!
  }

  // ─── DRAW BACK (2pc+ Bent Star-Field & Embers / 4pc+ Water Intake Spirals) ─

  function drawBack(g, W, H, ctx) {
    const tier = ctx?.tierCount ?? 0;
    if (tier < 2 && gravityPulls.length === 0 && castPulses.length === 0) return;

    const t = ctx?.t ?? simTime;
    const bx = Number.isFinite(lastBobX) ? lastBobX : W * 0.62;
    const by = Number.isFinite(lastBobY) ? lastBobY : (ctx?.waterY ?? lastWaterY) + H * 0.14;
    const waterY = ctx?.waterY ?? lastWaterY;

    // ── 2pc+: Subtle Bent Star-Field Lens Distortion & Drifting Cosmic Ember Stream ──
    if (tier >= 2) {
      g.save();

      // Subtle concentric curved Einstein lensing rings distorting background space around the bobber
      const lensMaxR = 135 + chargeNorm * 55;
      g.save();
      g.globalCompositeOperation = 'lighter';
      const bgGlow = g.createRadialGradient(bx, by, 14, bx, by, lensMaxR);
      bgGlow.addColorStop(0, `rgba(183,140,255,${0.18 + chargeNorm * 0.14})`);
      bgGlow.addColorStop(0.45, `rgba(142,92,255,${0.09 + chargeNorm * 0.06})`);
      bgGlow.addColorStop(0.75, `rgba(255,157,66,${0.04 + chargeNorm * 0.04})`);
      bgGlow.addColorStop(1, 'rgba(11,6,29,0)');
      g.fillStyle = bgGlow;
      g.beginPath();
      g.arc(bx, by, lensMaxR, 0, TAU);
      g.fill();
      g.restore();

      // Bent tangential starlight arcs bowing around the gravitational well
      for (let i = 0; i < STAR_ARC_COUNT; i++) {
        const s = starArcs[i];
        const ang = s.angle + t * s.speed * (0.65 + chargeNorm * 0.65);
        const rPulse = s.dist * (0.94 + chargeNorm * 0.16 + Math.sin(t * 1.1 + i) * 0.04);
        const span = s.len * (1.0 + chargeNorm * 0.45);
        // Stronger tangential warping closer to the event horizon
        const warpBoost = clamp(150 / Math.max(40, rPulse), 0.55, 1.8);
        const a0 = ang - span * 0.5 * warpBoost;
        const a1 = ang + span * 0.5 * warpBoost;

        g.strokeStyle = s.warm ? PAL.goldHot : PAL.violetPale;
        g.lineWidth = s.size * (rPulse < 120 ? 1.1 : 0.8);
        g.lineCap = 'round';
        g.globalAlpha = s.alpha * (0.45 + chargeNorm * 0.35);
        g.beginPath();
        g.ellipse(bx, by, rPulse, rPulse * 0.58, -0.18, a0, a1);
        g.stroke();

        // Crisp star pinpoint head on brighter arcs
        if (i % 3 === 0) {
          const sx = bx + Math.cos(a1) * rPulse;
          const sy = by + Math.sin(a1) * rPulse * 0.58;
          g.fillStyle = PAL.whiteHot;
          g.globalAlpha = s.alpha * 0.72;
          g.beginPath();
          g.arc(sx, sy, s.size * 0.75, 0, TAU);
          g.fill();
        }
      }

      // Drifting cosmic ember stream curving gracefully into the singularity bobber
      for (let i = 0; i < EMBER_COUNT; i++) {
        const e = emberStream[i];
        const u = ((t * e.speed * (0.85 + chargeNorm * 0.6) + e.phase) % 1);
        const easeU = easeInCubic(u * 0.85 + 0.15) * 0.92 + 0.08 * u;
        const r = lerp(e.startDist, 18, easeU);
        const ang = e.baseAng + e.curl * easeU * 2.2 + t * 0.25;
        const px = bx + Math.cos(ang) * r;
        const py = by + Math.sin(ang) * r * 0.55 - (1 - easeU) * 18;
        const prevU = Math.max(0, u - 0.045);
        const prevE = easeInCubic(prevU * 0.85 + 0.15) * 0.92 + 0.08 * prevU;
        const prevR = lerp(e.startDist, 18, prevE);
        const prevAng = e.baseAng + e.curl * prevE * 2.2 + t * 0.25;
        const ppx = bx + Math.cos(prevAng) * prevR;
        const ppy = by + Math.sin(prevAng) * prevR * 0.55 - (1 - prevE) * 18;
        const fade = Math.sin(u * Math.PI);

        g.strokeStyle = e.warm ? PAL.amber : PAL.violetLit;
        g.lineWidth = e.size * 0.65;
        g.lineCap = 'round';
        g.globalAlpha = fade * 0.56;
        g.beginPath();
        g.moveTo(ppx, ppy);
        g.lineTo(px, py);
        g.stroke();

        g.fillStyle = e.warm ? PAL.goldHot : PAL.whiteHot;
        g.globalAlpha = fade * 0.88;
        g.beginPath();
        g.arc(px, py, e.size * (0.55 + 0.45 * (1 - u)), 0, TAU);
        g.fill();
      }

      g.restore();
    }

    // ── 4pc+: Gravitational Intake Spirals on the Water Surface ──
    if (tier >= 4) {
      const sy = Math.max(waterY + 8, by + 6);
      const perspY = 0.32;

      g.save();
      // Subtle abyssal water darkening directly beneath event horizon
      const wellR = 115 + chargeNorm * 45;
      g.save();
      g.translate(bx, sy);
      g.scale(1, perspY);
      const wg = g.createRadialGradient(0, 0, 8, 0, 0, wellR);
      wg.addColorStop(0, 'rgba(11,6,29,0.58)');
      wg.addColorStop(0.45, 'rgba(76,31,209,0.22)');
      wg.addColorStop(1, 'rgba(11,6,29,0)');
      g.fillStyle = wg;
      g.beginPath();
      g.arc(0, 0, wellR, 0, TAU);
      g.fill();
      g.restore();

      // Logarithmic glowing intake water filaments & trapped silhouette motes
      g.lineCap = 'round';
      for (let i = 0; i < FILAMENT_COUNT; i++) {
        const f = intakeFilaments[i];
        const u = ((t * f.speed * (0.9 + chargeNorm * 0.65) + f.phase) % 1);
        const fade = Math.sin(u * Math.PI);
        const headR = lerp(f.maxR, 18, easeInCubic(u));
        const tailR = lerp(f.maxR * 1.12, 34, easeInCubic(Math.max(0, u - 0.22)));
        const baseA = f.armOffset + t * (0.72 + chargeNorm * 0.55);

        // Draw curved logarithmic spiral filament arc
        g.strokeStyle = f.warm ? PAL.amberBright : PAL.violetLit;
        g.lineWidth = f.width * (0.5 + 0.5 * (1 - u));
        g.globalAlpha = fade * (0.34 + chargeNorm * 0.24);
        g.beginPath();
        const segs = 10;
        for (let s = 0; s <= segs; s++) {
          const q = s / segs;
          const rr = lerp(tailR, headR, q);
          const aa = baseA + q * 1.25 + (1 - u) * 0.8;
          const px = bx + Math.cos(aa) * rr;
          const py = sy + Math.sin(aa) * rr * perspY;
          if (s === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.stroke();

        // Crisp whitewater highlight filament hugging the inner crest
        g.strokeStyle = PAL.whiteHot;
        g.lineWidth = Math.max(0.7, f.width * 0.36);
        g.globalAlpha = fade * 0.28;
        g.stroke();

        // Occasional trapped fish/cosmic silhouette tugged inward toward horizon
        if (f.hasFish) {
          const fa = baseA + 1.25 + (1 - u) * 0.8;
          const fx = bx + Math.cos(fa) * headR;
          const fy = sy + Math.sin(fa) * headR * perspY;
          const tanAng = Math.atan2((sy - fy) * 1.15, bx - fx);
          drawTinyFishSilhouette(
            g,
            fx,
            fy,
            lerp(9.5, 4.5, u),
            tanAng,
            fade * 0.48,
            f.warm ? PAL.amberBright : PAL.violetPale
          );
        }
      }

      // Faint pulsing concentric horizon intake ring
      const intakePulse = (t * 0.55) % 1;
      const inR = lerp(128 + chargeNorm * 32, 22, easeInCubic(intakePulse));
      g.strokeStyle = PAL.violetPale;
      g.lineWidth = 1.6;
      g.globalAlpha = Math.sin(intakePulse * Math.PI) * 0.32;
      g.beginPath();
      g.ellipse(bx, sy, inR, inR * perspY, 0, 0, TAU);
      g.stroke();

      g.restore();
    }

    // ── Cast warp ripples on water back plane ──
    for (let i = 0; i < castPulses.length; i++) {
      const p = castPulses[i];
      const k = clamp(p.t / p.dur, 0, 1);
      drawAnimeRipple(g, p.xNorm * W, p.yNorm * H + 4, 62, 20, k, {
        color: PAL.violetPale,
        accent: PAL.amber,
        lw: 2.5,
        doubleRing: true,
      });
    }

    // ── Gravity-pull suction rings on back plane ──
    for (let i = 0; i < gravityPulls.length; i++) {
      const p = gravityPulls[i];
      const k = clamp(p.t / p.dur, 0, 1);
      const px = p.xNorm * W;
      const py = p.yNorm * H + 4;
      const inv = 1 - easeInCubic(k);
      g.save();
      g.globalAlpha = Math.sin(k * Math.PI) * 0.82;
      g.strokeStyle = PAL.violetLit;
      g.lineWidth = 3.2 * (0.4 + 0.6 * k);
      g.beginPath();
      g.ellipse(px, py, 24 + inv * 125, 8 + inv * 40, 0, 0, TAU);
      g.stroke();
      g.strokeStyle = PAL.amberBright;
      g.lineWidth = 1.7;
      g.beginPath();
      g.ellipse(px, py, 16 + inv * 92, 5 + inv * 29, 0, 0.25, Math.PI - 0.25);
      g.stroke();
      g.restore();
    }
  }

  // ─── DRAW FRONT (7pc Whitehole Supernova + Event Pulses) ─────────────────

  function drawWhiteholeBurst(g, b, W, H) {
    const t = b.t;
    const x = b.xNorm * W;
    const y = b.yNorm * H;
    const scale = clamp(Math.min(W, H) / 720, 0.72, 1.35);

    // ══ BEAT 1 (0.00–0.42s): IMPLOSION CRUSH ═══════════════════════════════
    if (t < WH_B1_END) {
      const k = clamp(t / WH_B1_END, 0, 1);
      const crush = easeInCubic(k);

      // Darkening deep-void vignette squeezing toward singularity
      g.save();
      const vigR = Math.max(W, H) * 0.9;
      const vg = g.createRadialGradient(x, y, Math.max(8, 220 * (1 - crush * 0.8)), x, y, vigR);
      vg.addColorStop(0, 'rgba(11,6,29,0.08)');
      vg.addColorStop(0.55, `rgba(20,10,51,${0.32 + crush * 0.28})`);
      vg.addColorStop(1, `rgba(11,6,29,${0.62 + crush * 0.24})`);
      g.fillStyle = vg;
      g.fillRect(0, 0, W, H);
      g.restore();

      // Collapsing manga ink & violet concentration lines
      drawSpeedLines(g, W, H, {
        cx: x,
        cy: y,
        innerR: lerp(Math.min(W, H) * 0.42, 26 * scale, crush),
        count: 46,
        color: k > 0.7 ? PAL.amberBright : PAL.violetLit,
        alpha: 0.25 + crush * 0.55,
        time: t * 2.2,
        thickness: 2.8 + crush * 2.6,
      });

      // Inward-collapsing light streaks slamming into the pinpoint
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.lineCap = 'round';
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU + hash2(b.seed + i, 3.1) * 0.35;
        const rHead = lerp(240 + hash2(i, b.seed) * 140, 12, crush) * scale;
        const rTail = rHead + (65 + crush * 85) * scale;
        g.strokeStyle = i % 2 === 0 ? PAL.amberBright : PAL.violetPale;
        g.lineWidth = (2.0 + (i % 3) * 0.9) * scale;
        g.globalAlpha = clamp(k * 1.4, 0, 0.92);
        g.beginPath();
        g.moveTo(x + Math.cos(a) * rTail, y + Math.sin(a) * rTail * 0.78);
        g.lineTo(x + Math.cos(a) * rHead, y + Math.sin(a) * rHead * 0.78);
        g.stroke();
      }
      g.restore();

      // Dual shrinking relativistic crush rings
      for (let i = 0; i < 2; i++) {
        const rk = clamp((k - i * 0.14) / 0.86, 0, 1);
        const rr = lerp(225, 16, easeInCubic(rk)) * scale;
        g.save();
        g.strokeStyle = i === 0 ? PAL.amber : PAL.violetLit;
        g.lineWidth = (4.8 - i * 1.4) * scale * (0.4 + 0.6 * rk);
        g.globalAlpha = Math.sin(rk * Math.PI) * 0.9;
        g.beginPath();
        g.ellipse(x, y, rr, rr * (i === 0 ? 0.42 : 0.72), i === 0 ? -0.18 : 0.28, 0, TAU);
        g.stroke();
        g.restore();
      }

      // Vibrating compressed obsidian singularity sphere
      const vib = (2.0 + crush * 7.5) * scale;
      const sx = x + Math.sin(t * 95) * vib;
      const sy = y + Math.cos(t * 83) * vib * 0.7;
      const coreR = lerp(42, 9, crush) * scale;

      g.save();
      // Intense charge aura behind vibrating dark sphere
      g.save();
      g.globalCompositeOperation = 'lighter';
      const cg = g.createRadialGradient(sx, sy, coreR * 0.4, sx, sy, coreR * 4.5);
      cg.addColorStop(0, PAL.whiteHot);
      cg.addColorStop(0.35, PAL.amber);
      cg.addColorStop(0.7, PAL.violet);
      cg.addColorStop(1, 'rgba(142,92,255,0)');
      g.fillStyle = cg;
      g.globalAlpha = 0.55 + crush * 0.45;
      g.beginPath();
      g.arc(sx, sy, coreR * 4.5, 0, TAU);
      g.fill();
      g.restore();

      g.fillStyle = PAL.void;
      g.strokeStyle = k > 0.75 ? PAL.whiteHot : PAL.violetLit;
      g.lineWidth = 3.2 * scale;
      g.beginPath();
      g.arc(sx, sy, coreR, 0, TAU);
      g.fill();
      g.stroke();

      // Razor white-violet pinpoint emerging right at end of Beat 1
      if (k > 0.62) {
        const pk = (k - 0.62) / 0.38;
        drawDiamondFlare(g, sx, sy, (24 + pk * 68) * scale, (14 + pk * 48) * scale, {
          coreColor: PAL.white,
          rimColor: PAL.violetPale,
          streakW: pk * 190 * scale,
          streakH: (2 + pk * 5) * scale,
          alpha: pk,
        });
      }
      g.restore();
      return;
    }

    // ══ BEAT 2 (0.42–0.65s): REVERSAL SNAP ═════════════════════════════════
    if (t < WH_B2_END) {
      const k = clamp((t - WH_B1_END) / (WH_B2_END - WH_B1_END), 0, 1);
      const snap = easeOutCubic(k);
      const inv = 1 - k;

      // Cosmic reversal flash backdrop (brief crisp white-violet bloom)
      g.save();
      g.globalCompositeOperation = 'lighter';
      const fg = g.createRadialGradient(x, y, 0, x, y, Math.max(W, H) * 0.75);
      fg.addColorStop(0, `rgba(255,255,255,${0.9 * inv})`);
      fg.addColorStop(0.28, `rgba(227,212,255,${0.62 * inv})`);
      fg.addColorStop(0.65, `rgba(142,92,255,${0.25 * inv})`);
      fg.addColorStop(1, 'rgba(11,6,29,0)');
      g.fillStyle = fg;
      g.fillRect(0, 0, W, H);
      g.restore();

      // Expanding stark ink-edged inversion shell
      const ringR = lerp(18, 220, snap) * scale;
      g.save();
      g.strokeStyle = PAL.ink;
      g.lineWidth = (11 * inv + 3) * scale;
      g.beginPath();
      g.arc(x, y, ringR, 0, TAU);
      g.stroke();
      g.strokeStyle = PAL.white;
      g.lineWidth = (6.5 * inv + 1.5) * scale;
      g.stroke();
      g.restore();

      // Blinding white-violet diamond flare with massive anamorphic horizontal beam
      const flareScale = (0.85 + Math.sin(k * Math.PI) * 0.95) * scale;
      drawDiamondFlare(g, x, y, 165 * flareScale, 210 * flareScale, {
        rot: lerp(0, 0.2, snap),
        coreColor: PAL.white,
        rimColor: k < 0.45 ? PAL.violetLit : PAL.goldHot,
        streakW: W * 0.56 * (0.55 + snap * 0.5),
        streakH: (16 * inv + 5) * scale,
        alpha: 0.95,
      });

      // Pure whitehole core snapping open
      const wcR = lerp(10, 56, easeOutBack(clamp(k * 1.25, 0, 1))) * scale;
      g.save();
      g.fillStyle = PAL.white;
      g.strokeStyle = PAL.violet;
      g.lineWidth = 4.2 * scale;
      g.beginPath();
      g.arc(x, y, wcR, 0, TAU);
      g.fill();
      g.stroke();
      g.restore();
      return;
    }

    // ══ BEAT 3 (0.65–1.55s): SUPERNOVA FOUNTAIN ERUPTION ═══════════════════
    if (t < WH_B3_END) {
      const k = clamp((t - WH_B2_END) / (WH_B3_END - WH_B2_END), 0, 1);
      const easeOut = easeOutCubic(k);
      const fadeOut = k > 0.72 ? 1 - easeInCubic((k - 0.72) / 0.28) : 1;

      // High-energy manga speed lines flaring outward briefly at eruption start
      if (k < 0.52) {
        drawSpeedLines(g, W, H, {
          cx: x,
          cy: y - 40 * scale,
          innerR: Math.min(W, H) * 0.30,
          count: 42,
          color: k < 0.22 ? PAL.whiteHot : PAL.violetPale,
          alpha: (1 - k / 0.52) * 0.46,
          time: t * 1.8,
          thickness: 3.8,
        });
      }

      // 1. Multi-ring cel-shaded starbursts (outer violet, inner incandescent amber-gold)
      if (k < 0.72) {
        drawStarburst(g, x, y, {
          radius: 175 * scale,
          spikes: 17,
          rot: k * 0.45,
          progress: clamp(k / 0.72, 0, 1),
          coreColor: PAL.whiteHot,
          shadeColor: PAL.violetLit,
          accentColor: PAL.amber,
          inkColor: PAL.ink,
        });
        drawStarburst(g, x, y, {
          radius: 112 * scale,
          spikes: 11,
          rot: -k * 0.65 + 0.3,
          progress: clamp(k / 0.58, 0, 1),
          coreColor: PAL.white,
          shadeColor: PAL.goldHot,
          accentColor: PAL.magentaNova,
          inkColor: PAL.ink,
        });
      }

      // 2. Sweeping expanding relativistic shockwave shells (spherical + water-plane equatorial!)
      for (let i = 0; i < 3; i++) {
        const sk = clamp((k - i * 0.08) / 0.84, 0, 1);
        if (sk <= 0.01 || sk >= 0.99) continue;
        const sExp = easeOutCubic(sk);
        const sAlpha = 1 - easeInCubic(sk);
        const rx = lerp(28, 300 + i * 70, sExp) * scale;
        const ry = rx * (i === 0 ? 0.34 : i === 1 ? 0.28 : 0.72);
        const rot = i === 2 ? -0.18 : 0;

        g.save();
        g.globalAlpha = sAlpha * 0.92;
        g.strokeStyle = PAL.ink;
        g.lineWidth = (6.8 - i * 1.4) * (1 - sk * 0.65) * scale;
        g.beginPath();
        g.ellipse(x, y + (i < 2 ? 4 : 0), rx, ry, rot, 0, TAU);
        g.stroke();

        g.strokeStyle = i === 0 ? PAL.goldHot : i === 1 ? PAL.violetLit : PAL.cyanIridescent;
        g.lineWidth = (4.2 - i * 0.9) * (1 - sk * 0.65) * scale;
        g.stroke();
        g.restore();
      }

      // 3. Dramatic vertical whitehole geyser pillar erupting skyward
      const colTopY = Math.max(-30, y - (430 + easeOut * 110) * scale);
      const colW = (k < 0.14 ? easeOutBack(k / 0.14) : lerp(1.0, 0.28, easeInCubic(clamp((k - 0.14) / 0.86, 0, 1)))) * 98 * scale;
      const colH = Math.max(40, y + 6 - colTopY);

      if (colW > 2) {
        // Orbiting ring geometry (drawn back-half BEFORE pillar, front-half AFTER pillar!)
        const orbRings = [];
        for (let r = 0; r < 3; r++) {
          const ru = clamp((k + r * 0.22) % 1, 0, 1);
          const ryPos = y - lerp(12, colH * 0.82, easeOutCubic(ru));
          const ringRx = colW * (1.28 + r * 0.32) + 36 * scale * easeOut;
          const ringRy = ringRx * 0.26;
          const ringA = Math.sin(ru * Math.PI) * fadeOut;
          orbRings.push({ ryPos, ringRx, ringRy, ringA, tilt: (r - 1) * 0.16, col: r % 2 === 0 ? PAL.goldHot : PAL.violetLit });
        }

        // Back halves of orbiting stardust rings
        g.save();
        g.lineCap = 'round';
        for (const ring of orbRings) {
          g.globalAlpha = ring.ringA * 0.72;
          g.strokeStyle = ring.col;
          g.lineWidth = 3.2 * scale;
          g.beginPath();
          g.ellipse(x, ring.ryPos, ring.ringRx, ring.ringRy, ring.tilt, Math.PI, TAU);
          g.stroke();
        }
        g.restore();

        // Outer wide additive cosmic pillar glow
        g.save();
        g.globalCompositeOperation = 'lighter';
        const gw = colW * 2.2;
        const pGlow = g.createLinearGradient(x - gw, 0, x + gw, 0);
        pGlow.addColorStop(0, 'rgba(142,92,255,0)');
        pGlow.addColorStop(0.25, PAL.violet);
        pGlow.addColorStop(0.5, PAL.goldHot);
        pGlow.addColorStop(0.75, PAL.violet);
        pGlow.addColorStop(1, 'rgba(142,92,255,0)');
        g.globalAlpha = fadeOut * 0.44;
        g.fillStyle = pGlow;
        g.fillRect(x - gw, colTopY, gw * 2, colH + 14);
        g.restore();

        // Crisp cel-shaded multi-band whitehole geyser column
        const traceColumn = (halfW, amp) => {
          const p = new Path2D();
          const segs = 12;
          for (let i = 0; i <= segs; i++) {
            const u = i / segs;
            const py = lerp(y + 8, colTopY, u);
            const flare = 1 + (1 - u) * 0.25 + u * u * 0.42;
            const wave = Math.sin(u * 10 - t * 22) * amp;
            const px = x - halfW * flare + wave;
            if (i === 0) p.moveTo(px, py);
            else p.lineTo(px, py);
          }
          for (let i = segs; i >= 0; i--) {
            const u = i / segs;
            const py = lerp(y + 8, colTopY, u);
            const flare = 1 + (1 - u) * 0.25 + u * u * 0.42;
            const wave = Math.cos(u * 10 - t * 20) * amp;
            p.lineTo(x + halfW * flare + wave, py);
          }
          p.closePath();
          return p;
        };

        const outerP = traceColumn(colW * 0.62, colW * 0.11);
        const midP = traceColumn(colW * 0.44, colW * 0.08);
        const coreP = traceColumn(colW * 0.24, colW * 0.04);

        g.save();
        g.globalAlpha = fadeOut * 0.94;
        g.strokeStyle = PAL.ink;
        g.lineWidth = Math.max(2.2, 3.8 * scale);
        g.stroke(outerP);
        g.fillStyle = PAL.violet;
        g.fill(outerP);

        g.fillStyle = PAL.amber;
        g.fill(midP);

        g.fillStyle = PAL.whiteHot;
        g.fill(coreP);
        g.restore();

        // Racing vertical speed spears inside the geyser shaft
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.lineCap = 'round';
        for (let i = 0; i < 6; i++) {
          const su = (t * 2.8 + i * 0.31) % 1;
          const sx = x + (hash2(b.seed + i, 5.1) - 0.5) * colW * 0.9;
          const sy = lerp(y, colTopY, su);
          g.strokeStyle = i % 2 === 0 ? PAL.white : PAL.cyanIridescent;
          g.lineWidth = (1.6 + (i % 2) * 1.4) * scale;
          g.globalAlpha = Math.sin(su * Math.PI) * fadeOut * 0.9;
          g.beginPath();
          g.moveTo(sx, sy + 52 * scale);
          g.lineTo(sx, sy - 10 * scale);
          g.stroke();
        }
        g.restore();

        // Front halves of orbiting stardust rings + glowing beads
        g.save();
        g.lineCap = 'round';
        for (let r = 0; r < orbRings.length; r++) {
          const ring = orbRings[r];
          g.globalAlpha = ring.ringA * 0.92;
          g.strokeStyle = ring.col;
          g.lineWidth = 3.8 * scale;
          g.beginPath();
          g.ellipse(x, ring.ryPos, ring.ringRx, ring.ringRy, ring.tilt, 0, Math.PI);
          g.stroke();

          g.strokeStyle = PAL.whiteHot;
          g.lineWidth = 1.4 * scale;
          g.beginPath();
          g.ellipse(x, ring.ryPos, ring.ringRx, ring.ringRy, ring.tilt, 0.25, Math.PI - 0.25);
          g.stroke();

          // Orbiting luminous dust node
          const nodeA = t * 5.2 + r * 2.1;
          if (Math.sin(nodeA) > -0.1) {
            const nx = x + Math.cos(nodeA) * ring.ringRx;
            const ny = ring.ryPos + Math.sin(nodeA) * ring.ringRy;
            g.fillStyle = PAL.whiteHot;
            g.beginPath();
            g.arc(nx, ny, 4.2 * scale, 0, TAU);
            g.fill();
          }
        }
        g.restore();
      }

      // 4. Sculpted anime splash crown at base of whitehole geyser
      drawAnimeSplashCrown(g, x, y + 4, k, {
        width: 148 * scale,
        height: 82 * scale,
        fill: PAL.whiteHot,
        mid: PAL.violetLit,
        shade: PAL.violetDeep,
        outline: PAL.ink,
        seed: b.seed,
      });

      // 5. Blazing inverted whitehole core dome at the eruption base
      if (k < 0.78) {
        const ck = 1 - k / 0.78;
        drawDiamondFlare(g, x, y, 82 * ck * scale, 62 * ck * scale, {
          rot: t * 0.9,
          coreColor: PAL.white,
          rimColor: PAL.goldHot,
          alpha: ck,
        });
      }

      // 6. Spewing shimmering crystal comet shards arcing outward!
      const localT = t - WH_B2_END;
      for (let i = 0; i < b.shards.length; i++) {
        const sh = b.shards[i];
        const st = localT - sh.delay;
        if (st <= 0) continue;
        const sk = clamp(st / 0.92, 0, 1);
        if (sk >= 1) continue;
        const px = x + sh.vx * st * scale;
        const py = y - 16 * scale + (sh.vy * st + 0.5 * sh.grav * st * st) * scale;
        const curVx = sh.vx;
        const curVy = sh.vy + sh.grav * st;
        drawCrystalComet(g, px, py, curVx, curVy, sh.size * scale * (1 - sk * 0.35), {
          fill: sh.fill,
          shade: sh.shade,
          tailColor: sh.tailColor,
          rot: sh.rot + sh.spin * st,
          alpha: sk > 0.75 ? (1 - sk) / 0.25 : 1,
        });
      }

      // 7. Bold manga kanji stamp ('don') slamming in on the eruption!
      const kanjiK = clamp((t - WH_B2_END - 0.04) / 0.78, 0, 1);
      if (kanjiK > 0 && kanjiK < 1) {
        const popScale = kanjiK < 0.16 ? easeOutBack(kanjiK / 0.16) : 1.0 + Math.sin(kanjiK * 14) * 0.03;
        const kFade = kanjiK > 0.78 ? 1 - easeInCubic((kanjiK - 0.78) / 0.22) : 1;
        drawKanjiStamp(g, 'don', x + Math.sin(t * 38) * 1.4, y - 108 * scale + Math.cos(t * 31) * 1.2, {
          scale: 1.08 * scale * popScale,
          rot: -0.14 + Math.sin(t * 8) * 0.025,
          fill: PAL.goldHot,
          fillEnd: PAL.violet,
          outline: PAL.white,
          outerOutline: PAL.ink,
          halftone: true,
          alpha: kFade,
        });
      }
      return;
    }

    // ══ BEAT 4 (1.55–2.10s): LINGERING IRIDESCENT NEBULA AFTERGLOW ═════════
    const k = clamp((t - WH_B3_END) / (WH_DUR - WH_B3_END), 0, 1);
    const fade = 1 - easeInCubic(k);

    // 1. Pulsing concentric water surface ripples
    drawAnimeRipple(g, x, y + 4, 155 * scale, 48 * scale, k * 0.92, {
      color: PAL.violetPale,
      accent: PAL.amberBright,
      lw: 3.0,
      doubleRing: true,
    });
    if (k > 0.22) {
      drawAnimeRipple(g, x, y + 4, 108 * scale, 34 * scale, clamp((k - 0.22) / 0.78, 0, 1), {
        color: PAL.cyanIridescent,
        accent: PAL.violet,
        lw: 2.2,
        doubleRing: true,
      });
    }

    // 2. Lingering iridescent nebula wisps drifting skyward
    for (let i = 0; i < b.wisps.length; i++) {
      const w = b.wisps[i];
      const wx = x + (w.dx + w.driftX * k) * scale;
      const wy = y + (w.dy + w.driftY * k) * scale;
      drawNebulaWisp(
        g,
        wx,
        wy,
        w.rx * (0.9 + k * 0.42) * scale,
        w.ry * (0.9 + k * 0.26) * scale,
        w.rot + k * 0.14,
        w.color,
        w.shade,
        fade * (0.65 + 0.35 * Math.sin(t * 3 + i))
      );
    }

    // 3. Gently drifting nova diamond sparks
    for (let i = 0; i < 10; i++) {
      const h0 = hash2(b.seed + i * 3.1, 7.7);
      const h1 = hash2(b.seed + i * 5.9, 13.3);
      const nx = x + ((h0 - 0.5) * 240 + Math.sin(t * 2.5 + i) * 18) * scale;
      const ny = y - (24 + h1 * 185 + k * 55) * scale;
      const sr = (5.5 + h0 * 6.5) * fade * (0.65 + 0.35 * Math.sin(t * 8 + i * 2.1)) * scale;
      drawDiamondFlare(g, nx, ny, sr, sr * 1.25, {
        rot: Math.sin(t * 2 + i) * 0.3,
        coreColor: PAL.whiteHot,
        rimColor: i % 3 === 0 ? PAL.cyanIridescent : i % 3 === 1 ? PAL.amberBright : PAL.violetLit,
        alpha: fade * 0.9,
      });
    }
  }

  function drawFront(g, W, H, ctx) {
    const t = ctx?.t ?? simTime;

    // 1. Cast pulses (front stardust flare)
    for (let i = 0; i < castPulses.length; i++) {
      const p = castPulses[i];
      const k = clamp(p.t / p.dur, 0, 1);
      const px = p.xNorm * W;
      const py = p.yNorm * H;
      drawDiamondFlare(g, px, py - 4, 24 * (1 - k), 16 * (1 - k), {
        coreColor: PAL.whiteHot,
        rimColor: PAL.violetLit,
        alpha: Math.sin(k * Math.PI) * 0.85,
      });
    }

    // 2. Bite pulses (dilation ring + amber-gold gravitational flare!)
    for (let i = 0; i < bitePulses.length; i++) {
      const p = bitePulses[i];
      const k = clamp(p.t / p.dur, 0, 1);
      const px = p.xNorm * W;
      const py = p.yNorm * H;
      const exp = easeOutCubic(k);
      g.save();
      g.globalAlpha = 1 - easeInCubic(k);
      g.strokeStyle = PAL.goldHot;
      g.lineWidth = 3.6 * (1 - k * 0.65);
      g.beginPath();
      g.ellipse(px, py, 18 + exp * 48, 8 + exp * 20, -0.18, 0, TAU);
      g.stroke();
      g.restore();

      drawDiamondFlare(g, px, py, 34 * (1 - k * 0.5), 26 * (1 - k * 0.5), {
        rot: k * 0.6,
        coreColor: PAL.whiteHot,
        rimColor: PAL.amber,
        alpha: 1 - k,
      });
    }

    // 3. Catch pulses (mini Hawking radiation twin polar jets + diamond glints)
    for (let i = 0; i < catchPulses.length; i++) {
      const p = catchPulses[i];
      const k = clamp(p.t / p.dur, 0, 1);
      const px = p.xNorm * W;
      const py = p.yNorm * H;
      const env = Math.sin(k * Math.PI);
      const jetLen = (24 + easeOutCubic(k) * 58);

      g.save();
      g.translate(px, py - 4);
      g.rotate(-0.18);
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = env * 0.88;
      // Twin opposing polar jets
      for (const sgn of [-1, 1]) {
        const jg = g.createLinearGradient(0, 0, 0, sgn * jetLen);
        jg.addColorStop(0, PAL.whiteHot);
        jg.addColorStop(0.45, PAL.violetLit);
        jg.addColorStop(1, 'rgba(142,92,255,0)');
        g.fillStyle = jg;
        g.beginPath();
        g.moveTo(-4.5, 0);
        g.lineTo(0, sgn * jetLen);
        g.lineTo(4.5, 0);
        g.closePath();
        g.fill();
      }
      g.restore();

      drawStarburst(g, px, py - 4, {
        radius: 36,
        spikes: 9,
        rot: p.seed + k * 0.4,
        progress: k,
        coreColor: PAL.whiteHot,
        shadeColor: PAL.violetLit,
        accentColor: PAL.amber,
        inkColor: PAL.ink,
      });
    }

    // 4. Gravity-pull inward starlight streaks (front layer!)
    for (let i = 0; i < gravityPulls.length; i++) {
      const p = gravityPulls[i];
      const k = clamp(p.t / p.dur, 0, 1);
      const px = p.xNorm * W;
      const py = p.yNorm * H;
      const inv = 1 - easeInCubic(k);
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.lineCap = 'round';
      for (let s = 0; s < 10; s++) {
        const a = p.seed + (s / 10) * TAU + k * 1.4;
        const rHead = 16 + inv * 92;
        const rTail = rHead + 28 * (0.4 + 0.6 * Math.sin(k * Math.PI));
        g.strokeStyle = s % 2 === 0 ? PAL.amberBright : PAL.violetPale;
        g.lineWidth = 2.4;
        g.globalAlpha = Math.sin(k * Math.PI) * 0.85;
        g.beginPath();
        g.moveTo(px + Math.cos(a) * rTail, py + Math.sin(a) * rTail * 0.44);
        g.lineTo(px + Math.cos(a) * rHead, py + Math.sin(a) * rHead * 0.44);
        g.stroke();
      }
      g.restore();

      if (k > 0.55) {
        drawDiamondFlare(g, px, py, 26 * (1 - k) * 2, 22 * (1 - k) * 2, {
          rot: t * 2,
          coreColor: PAL.whiteHot,
          rimColor: PAL.violetLit,
          alpha: (1 - k) * 1.8,
        });
      }
    }

    // 5. 7pc ULTIMATE: Whitehole Supernova Eruption
    for (let i = 0; i < whiteholeBursts.length; i++) {
      drawWhiteholeBurst(g, whiteholeBursts[i], W, H);
    }
  }

  // ─── ON EVENT ────────────────────────────────────────────────────────────

  function onEvent(eventType, payload, ctx) {
    if (ctx) {
      if (ctx.W > 0) lastW = ctx.W;
      if (ctx.H > 0) lastH = ctx.H;
      if (ctx.waterY > 0) lastWaterY = ctx.waterY;
      resolveCharge(ctx);
    }

    const vfx = ctx?.vfx || null;
    const W = lastW;
    const H = lastH;
    const xNorm = clamp(payload?.xNorm ?? payload?.line?.xNorm ?? (lastBobX / Math.max(1, W)), 0.12, 0.94);
    const yNorm = clamp(payload?.yNorm ?? payload?.line?.yNorm ?? (lastBobY / Math.max(1, H)), 0.25, 0.92);
    const px = xNorm * W;
    const py = yNorm * H;

    if (eventType === 'cast') {
      pushBounded(castPulses, { xNorm, yNorm, t: 0, dur: 0.48, seed: nextSeed() }, MAX_CAST_PULSES);
      if (vfx) {
        vfx.spawnParticles?.(px, py - 4, {
          count: 7,
          kind: 'spark',
          color: PAL.violetPale,
          accent: PAL.amber,
          speed: 145,
          spread: TAU,
          dir: -Math.PI * 0.5,
          grav: 60,
          size: 3.4,
          life: 0.48,
        });
      }
      return;
    }

    if (eventType === 'bite') {
      pushBounded(bitePulses, { xNorm, yNorm, t: 0, dur: 0.46, seed: nextSeed() }, MAX_BITE_PULSES);
      if (vfx) {
        vfx.spawnRipple?.(px, py + 4, {
          rx: 56,
          ry: 18,
          dur: 0.55,
          color: PAL.goldHot,
          accent: PAL.violet,
          lw: 2.6,
          doubleRing: true,
        });
        vfx.spawnKira?.(px, py - 10, {
          count: 3,
          radius: 9,
          color: PAL.whiteHot,
          accent: PAL.amber,
          spread: 26,
          life: 0.45,
        });
      }
      return;
    }

    if (eventType === 'catch') {
      pushBounded(catchPulses, { xNorm, yNorm, t: 0, dur: 0.56, seed: nextSeed() }, MAX_CATCH_PULSES);
      if (vfx) {
        vfx.spawnParticles?.(px, py - 8, {
          count: 6,
          kind: 'shard',
          color: PAL.goldHot,
          accent: PAL.violet,
          speed: 185,
          spread: Math.PI * 1.35,
          dir: -Math.PI * 0.5,
          grav: 220,
          size: 4.5,
          life: 0.58,
        });
        vfx.spawnKira?.(px, py - 18, {
          count: 4,
          radius: 10,
          color: PAL.whiteHot,
          accent: PAL.violetLit,
          spread: 34,
          life: 0.52,
        });
      }
      return;
    }

    if (eventType === 'gravity-pull') {
      pushBounded(gravityPulls, { xNorm, yNorm, t: 0, dur: 0.62, seed: nextSeed() }, MAX_GRAV_PULLS);
      if (vfx) {
        vfx.addCameraShake?.(4.5);
        vfx.spawnParticles?.(px, py - 6, {
          count: 8,
          kind: 'spark',
          color: PAL.violetPale,
          accent: PAL.amber,
          speed: 165,
          spread: TAU,
          dir: 0,
          grav: -20,
          size: 3.8,
          life: 0.48,
        });
      }
      return;
    }

    if (eventType === 'whitehole-burst') {
      const bSeed = nextSeed();
      pushBounded(whiteholeBursts, {
        xNorm,
        yNorm,
        t: 0,
        dur: WH_DUR,
        seed: bSeed,
        beat2Fired: false,
        beat3Fired: false,
        beat4Fired: false,
        shards: buildCometShards(bSeed),
        wisps: buildNebulaWisps(bSeed + 31.7),
      }, MAX_WHITEHOLES);

      // Beat 1 anticipation charge kick
      if (vfx) {
        vfx.addCameraShake?.(5.5);
        vfx.spawnKira?.(px, py - 12, {
          count: 4,
          radius: 11,
          color: PAL.whiteHot,
          accent: PAL.violetLit,
          spread: 48,
          life: 0.42,
        });
      }
    }
  }

  return {
    id: 'set09_singularity',
    update,
    drawLine,
    drawBobber,
    drawBack,
    drawFront,
    onEvent,
  };
}

export default createSetRenderer;
