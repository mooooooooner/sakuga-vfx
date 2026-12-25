// Set 08: 【风神翼猫】 (Wind God Winged Cat) — Studio-Grade Sakuga VFX Renderer
// Aesthetic: Studio Ghibli / Makoto Shinkai Sky-Wind Spirits × Crisp Indigo Ink Ribbons
// Palette: Teal-mint #34d2c6, luminous aqua #8af7ef, sky ivory #f4ffff, pure white feathers,
//          warm gold wind-chime glints #ffd84d, and crisp #1d1a4a ink contours.
// Implements the Set VFX Renderer Contract cleanly at 60fps using vfxEngine.js primitives.

import {
  INK,
  TAU,
  clamp,
  lerp,
  easeOutCubic,
  easeInCubic,
  easeOutBack,
  hash2,
  drawCelCloud,
  drawAnimeSplashCrown,
  drawAnimeRipple,
  drawAnimeSlash,
  drawStarburst,
  drawSpeedLines,
  drawKanjiStamp,
} from '../vfxEngine.js';

// ═══════════════════════════════════════════════════════════════════════════
//  PALETTE & TUNING CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════

const PAL = {
  ink: INK,
  tealDeep: '#106e74',
  tealDark: '#1b9496',
  teal: '#34d2c6',
  aquaMid: '#59e8de',
  aqua: '#8af7ef',
  aquaPale: '#c9fffb',
  ivory: '#f4ffff',
  white: '#ffffff',
  skyShade: '#a9d7ea',
  skyCloud: '#e8feff',
  goldCore: '#fffbe0',
  gold: '#ffd84d',
  goldWarm: '#f0a928',
  fishDeep: '#166b7e',
  fishMid: '#2cb3b8',
  fishLit: '#7ff6ee',
  fishGold: '#ffe694',
  fishGoldShade: '#e59a24',
};

const FEATHER_POOL_COUNT = 16;
const SLIP_STREAK_COUNT = 9;
const TORNADO_FISH_COUNT = 12;
const TORNADO_FEATHER_COUNT = 18;
const TORNADO_WISP_COUNT = 10;

const MAX_DOUBLE_CASTS = 4;
const MAX_TORNADO_SUCKS = 3;
const MAX_CAST_GUSTS = 4;
const MAX_BITE_GUSTS = 4;
const MAX_CATCH_FLURRIES = 5;
const MAX_RING_PULSES = 4;

const DOUBLE_CAST_DUR = 0.78;
const TORNADO_SUCK_DUR = 1.48;

// ═══════════════════════════════════════════════════════════════════════════
//  HANDCRAFTED ANIME WIND, FEATHER & SKY-SPIRIT DRAWING HELPERS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Draw a tapered cel-shaded ribbon polygon along a centerline spine `pts = [[x, y], ...]`
 * with per-vertex widths `widths[]`. Produces razor-sharp curved anime wind bands,
 * silk scarf currents, and vortex spiral ribbons (never uniform dashed lines).
 */
function drawTaperedWindRibbon(g, pts, widths, opts = {}) {
  const n = pts.length;
  if (n < 2) return;
  const {
    fill = PAL.aqua,
    shade = PAL.teal,
    rim = PAL.ivory,
    outline = INK,
    lw = 1.5,
    alpha = 1,
    glow = false,
    centerLine = true,
  } = opts;
  const baseAlpha = g.globalAlpha * clamp(alpha, 0, 1);
  if (baseAlpha <= 0.01) return;

  // Compute left/right offset edge arrays from smooth vertex tangents
  const leftX = new Array(n);
  const leftY = new Array(n);
  const rightX = new Array(n);
  const rightY = new Array(n);

  for (let i = 0; i < n; i++) {
    const pPrev = pts[Math.max(0, i - 1)];
    const pNext = pts[Math.min(n - 1, i + 1)];
    let tx = pNext[0] - pPrev[0];
    let ty = pNext[1] - pPrev[1];
    const len = Math.hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;
    const nx = -ty;
    const ny = tx;
    const hw = Math.max(0, (widths[i] ?? 0) * 0.5);
    leftX[i] = pts[i][0] + nx * hw;
    leftY[i] = pts[i][1] + ny * hw;
    rightX[i] = pts[i][0] - nx * hw;
    rightY[i] = pts[i][1] - ny * hw;
  }

  const p = new Path2D();
  p.moveTo(leftX[0], leftY[0]);
  for (let i = 1; i < n; i++) {
    const mx = (leftX[i - 1] + leftX[i]) * 0.5;
    const my = (leftY[i - 1] + leftY[i]) * 0.5;
    p.quadraticCurveTo(leftX[i - 1], leftY[i - 1], mx, my);
  }
  p.lineTo(leftX[n - 1], leftY[n - 1]);
  for (let i = n - 1; i >= 1; i--) {
    const mx = (rightX[i] + rightX[i - 1]) * 0.5;
    const my = (rightY[i] + rightY[i - 1]) * 0.5;
    p.quadraticCurveTo(rightX[i], rightY[i], mx, my);
  }
  p.lineTo(rightX[0], rightY[0]);
  p.closePath();

  g.save();
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // Optional soft additive aqua sky bloom beneath hero ribbons
  if (glow) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = PAL.aqua;
    g.globalAlpha = baseAlpha * 0.24;
    g.fill(p);
    g.restore();
  }

  // Exterior anime ink silhouette pass (stroke behind clipped cel layers for crispness)
  if (outline && lw > 0 && baseAlpha > 0.32) {
    g.globalAlpha = baseAlpha;
    g.strokeStyle = outline;
    g.lineWidth = lw * 1.9;
    g.stroke(p);
  }

  // Two-tone cel body: shadow base, shifted sunlit ribbon core
  g.save();
  g.clip(p);
  g.globalAlpha = baseAlpha;
  g.fillStyle = shade;
  g.fill(p);

  g.fillStyle = fill;
  const lit = new Path2D();
  lit.moveTo(leftX[0], leftY[0]);
  for (let i = 1; i < n; i++) {
    lit.lineTo(leftX[i], leftY[i]);
  }
  for (let i = n - 1; i >= 0; i--) {
    const cx = lerp(leftX[i], rightX[i], 0.58);
    const cy = lerp(leftY[i], rightY[i], 0.58);
    lit.lineTo(cx, cy);
  }
  lit.closePath();
  g.fill(lit);

  // Crisp luminous rim band hugging the sunlit edge
  if (rim) {
    const rimPath = new Path2D();
    rimPath.moveTo(leftX[0], leftY[0]);
    for (let i = 1; i < n; i++) {
      rimPath.lineTo(leftX[i], leftY[i]);
    }
    for (let i = n - 1; i >= 0; i--) {
      rimPath.lineTo(lerp(leftX[i], rightX[i], 0.24), lerp(leftY[i], rightY[i], 0.24));
    }
    rimPath.closePath();
    g.fillStyle = rim;
    g.globalAlpha = baseAlpha * 0.92;
    g.fill(rimPath);
  }

  g.restore();

  // Translucent ink contour fallback when ribbon is airy/semi-transparent
  if (outline && lw > 0 && baseAlpha <= 0.32) {
    g.globalAlpha = baseAlpha * 0.85;
    g.strokeStyle = outline;
    g.lineWidth = lw;
    g.stroke(p);
  }

  // Delicate center speed-current crease line tracing the silk flow
  if (centerLine && n >= 3 && baseAlpha > 0.24) {
    const i0 = Math.floor(n * 0.14);
    const i1 = Math.ceil(n * 0.84);
    g.strokeStyle = rim || PAL.white;
    g.globalAlpha = baseAlpha * 0.65;
    g.lineWidth = Math.max(0.75, lw * 0.58);
    g.beginPath();
    g.moveTo(pts[i0][0], pts[i0][1]);
    for (let i = i0 + 1; i < i1; i++) {
      const mx = (pts[i - 1][0] + pts[i][0]) * 0.5;
      const my = (pts[i - 1][1] + pts[i][1]) * 0.5;
      g.quadraticCurveTo(pts[i - 1][0], pts[i - 1][1], mx, my);
    }
    g.stroke();
  }

  g.restore();
}

/**
 * Handcrafted cel-shaded angel wing feather with barb notch, curved quill spine,
 * ivory-to-sky-aqua two-tone shading, indigo ink contour, and optional wind trail.
 */
function drawAnimeFeather(g, x, y, len, wid, rot, opts = {}) {
  const {
    scaleY = 1,
    alpha = 1,
    fill = PAL.ivory,
    shade = PAL.skyShade,
    quill = PAL.tealDark,
    outline = INK,
    lw = 1.1,
    trail = false,
  } = opts;
  const baseAlpha = g.globalAlpha * clamp(alpha, 0, 1);
  if (baseAlpha <= 0.01 || len <= 1.2) return;

  g.save();
  g.globalAlpha = baseAlpha;
  g.translate(x, y);
  g.rotate(rot);
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // Optional trailing curved breeze filament drifting behind the feather
  if (trail) {
    g.strokeStyle = PAL.aquaPale;
    g.lineWidth = Math.max(0.8, wid * 0.3);
    g.globalAlpha = baseAlpha * 0.62;
    g.beginPath();
    g.moveTo(-len * 0.62, len * 0.04);
    g.quadraticCurveTo(-len * 1.18, wid * 0.8, -len * 1.72, -wid * 0.3);
    g.stroke();
    g.globalAlpha = baseAlpha;
  }

  g.scale(1, clamp(scaleY, 0.25, 1));

  // Asymmetric curved anime feather silhouette with classic barb V-notch
  g.beginPath();
  g.moveTo(-len * 0.56, wid * 0.08);
  g.bezierCurveTo(-len * 0.26, -wid * 0.92, len * 0.28, -wid * 0.98, len * 0.62, -wid * 0.06);
  g.bezierCurveTo(len * 0.28, wid * 0.72, len * 0.04, wid * 0.62, -len * 0.08, wid * 0.48);
  g.lineTo(-len * 0.16, wid * 0.14); // Signature barb notch cutout
  g.lineTo(-len * 0.24, wid * 0.5);
  g.quadraticCurveTo(-len * 0.42, wid * 0.46, -len * 0.56, wid * 0.08);
  g.closePath();

  g.fillStyle = fill;
  g.fill();

  // Cel shadow crescent along lower vane
  g.save();
  g.clip();
  g.fillStyle = shade;
  g.beginPath();
  g.moveTo(-len * 0.65, wid * 0.08);
  g.quadraticCurveTo(0, -wid * 0.02, len * 0.68, -wid * 0.04);
  g.lineTo(len * 0.72, wid * 1.2);
  g.lineTo(-len * 0.65, wid * 1.2);
  g.closePath();
  g.fill();

  // Specular white highlight streak along upper leading barb
  g.fillStyle = PAL.white;
  g.globalAlpha = baseAlpha * 0.92;
  g.beginPath();
  g.ellipse(len * 0.08, -wid * 0.36, len * 0.3, wid * 0.14, -0.06, 0, TAU);
  g.fill();
  g.restore();

  if (outline && lw > 0) {
    g.strokeStyle = outline;
    g.lineWidth = lw;
    g.stroke();
  }

  // Curved central quill spine (rachis) peeking neatly past base
  g.strokeStyle = quill;
  g.lineWidth = Math.max(0.75, lw * 0.78);
  g.beginPath();
  g.moveTo(-len * 0.7, wid * 0.14);
  g.quadraticCurveTo(0, -wid * 0.12, len * 0.52, -wid * 0.04);
  g.stroke();

  g.restore();
}

/**
 * Crisp 4-point warm gold wind-chime diamond glint (Shinkai sunlight on glass furin).
 */
function drawWindChimeGlint(g, x, y, size, rot = 0, alpha = 1) {
  const baseAlpha = g.globalAlpha * clamp(alpha, 0, 1);
  if (baseAlpha <= 0.01 || size <= 0.8) return;
  const q = size * 0.19;

  g.save();
  g.translate(x, y);
  g.rotate(rot);

  // Soft additive gold halo
  g.save();
  g.globalCompositeOperation = 'lighter';
  const rg = g.createRadialGradient(0, 0, 0, 0, 0, size * 1.45);
  rg.addColorStop(0, PAL.goldCore);
  rg.addColorStop(0.42, PAL.gold);
  rg.addColorStop(1, 'rgba(255,216,77,0)');
  g.globalAlpha = baseAlpha * 0.55;
  g.fillStyle = rg;
  g.beginPath();
  g.arc(0, 0, size * 1.45, 0, TAU);
  g.fill();
  g.restore();

  // Sharp four-point concave diamond
  g.globalAlpha = baseAlpha;
  g.beginPath();
  g.moveTo(0, -size * 1.18);
  g.quadraticCurveTo(q, -q, size * 0.86, 0);
  g.quadraticCurveTo(q, q, 0, size * 1.18);
  g.quadraticCurveTo(-q, q, -size * 0.86, 0);
  g.quadraticCurveTo(-q, -q, 0, -size * 1.18);
  g.closePath();

  g.fillStyle = PAL.goldCore;
  g.fill();
  g.strokeStyle = PAL.goldWarm;
  g.lineWidth = Math.max(0.85, size * 0.14);
  g.lineJoin = 'round';
  g.stroke();

  g.restore();
}

/**
 * Handcrafted celestial winged-cat pinion fanning behind Koma (2pc+ aura).
 * Layered primary & secondary cel-shaded feathers + aqua shoulder covert + gold chime pin.
 */
function drawCelestialWing(g, x, y, sc, side, flapAngle, alpha = 1, boost = 0) {
  const baseAlpha = g.globalAlpha * clamp(alpha, 0, 1);
  if (baseAlpha <= 0.02) return;

  g.save();
  g.globalAlpha = baseAlpha;
  g.translate(x, y);
  g.scale(side, 1);
  g.rotate(flapAngle);
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // Soft aqua wind aura halo behind wing silhouette
  g.save();
  g.globalCompositeOperation = 'lighter';
  const rg = g.createRadialGradient(-26 * sc, -18 * sc, 2, -26 * sc, -18 * sc, (54 + boost * 16) * sc);
  rg.addColorStop(0, 'rgba(138, 247, 239, 0.36)');
  rg.addColorStop(0.6, 'rgba(52, 210, 198, 0.16)');
  rg.addColorStop(1, 'rgba(52, 210, 198, 0)');
  g.fillStyle = rg;
  g.beginPath();
  g.arc(-26 * sc, -18 * sc, (54 + boost * 16) * sc, 0, TAU);
  g.fill();
  g.restore();

  // Back row of sweeping primary feathers (fanning outward & upward)
  const primaries = [
    { a: -0.92, len: 56, wid: 10.5, dy: -4, fill: PAL.ivory, shade: PAL.aqua },
    { a: -0.62, len: 62, wid: 11.2, dy: 0, fill: PAL.white, shade: PAL.skyShade },
    { a: -0.34, len: 54, wid: 10.4, dy: 4, fill: PAL.ivory, shade: PAL.aqua },
    { a: -0.06, len: 43, wid: 9.2, dy: 7, fill: PAL.aquaPale, shade: PAL.teal },
    { a: 0.22, len: 31, wid: 7.8, dy: 9, fill: PAL.aquaPale, shade: PAL.aquaMid },
  ];

  for (let i = 0; i < primaries.length; i++) {
    const f = primaries[i];
    const ext = 1 + boost * (0.08 + i * 0.02);
    g.save();
    g.rotate(f.a - boost * 0.08);
    drawAnimeFeather(
      g,
      -f.len * 0.48 * sc * ext,
      f.dy * sc,
      f.len * sc * ext,
      f.wid * sc,
      Math.PI,
      {
        fill: f.fill,
        shade: f.shade,
        quill: PAL.tealDark,
        outline: INK,
        lw: Math.max(1.0, 1.35 * sc),
      }
    );
    g.restore();
  }

  // Sculpted upper shoulder covert crest hugging the wing root
  g.beginPath();
  g.moveTo(4 * sc, 4 * sc);
  g.bezierCurveTo(-14 * sc, -16 * sc, -30 * sc, -18 * sc, -38 * sc, -6 * sc);
  g.quadraticCurveTo(-24 * sc, 6 * sc, -12 * sc, 6 * sc);
  g.quadraticCurveTo(-2 * sc, 10 * sc, 4 * sc, 4 * sc);
  g.closePath();

  g.fillStyle = PAL.ivory;
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = PAL.aquaMid;
  g.beginPath();
  g.ellipse(-18 * sc, 8 * sc, 28 * sc, 11 * sc, 0.14, 0, TAU);
  g.fill();
  g.restore();

  g.strokeStyle = INK;
  g.lineWidth = Math.max(1.1, 1.65 * sc);
  g.stroke();

  // Warm gold wind-chime emblem clasp at shoulder anchor
  drawWindChimeGlint(g, -6 * sc, -1 * sc, 6.2 * sc, -0.25, 0.92);

  g.restore();
}

/**
 * Expressive anime leaping fish silhouette spiraling inside the wind tornado.
 * Features curved body flex, forked swallowtail, sweeping dorsal crest, and pectoral wing-fin.
 */
function drawFishSilhouette(g, x, y, len, ang, swimPhase, variant = 'aqua', alpha = 1, depth = 1) {
  const baseAlpha = g.globalAlpha * clamp(alpha, 0, 1);
  if (baseAlpha <= 0.02 || len <= 2) return;

  const isGold = variant === 'gold';
  const isIvory = variant === 'ivory';
  const flex = Math.sin(swimPhase) * len * 0.14;
  const h = len * 0.28;

  g.save();
  g.globalAlpha = baseAlpha;
  g.translate(x, y);
  g.rotate(ang);
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // Curved streamlined torpedo body + forked swallowtail fin
  g.beginPath();
  // Nose
  g.moveTo(len * 0.56, 0);
  // Upper back curving down to tail peduncle
  g.bezierCurveTo(len * 0.28, -h * 1.12, -len * 0.18, -h * 0.85 + flex * 0.35, -len * 0.44, -h * 0.2 + flex);
  // Forked upper tail lobe
  g.lineTo(-len * 0.72, -h * 1.05 + flex * 1.35);
  g.quadraticCurveTo(-len * 0.58, flex * 1.1, -len * 0.52, flex);
  // Forked lower tail lobe
  g.quadraticCurveTo(-len * 0.58, flex * 0.9, -len * 0.74, h * 0.98 + flex * 1.3);
  g.lineTo(-len * 0.44, h * 0.24 + flex);
  // Belly curving cleanly to nose
  g.bezierCurveTo(-len * 0.12, h * 0.92 + flex * 0.3, len * 0.28, h * 1.06, len * 0.56, 0);
  g.closePath();

  const bodyFill = isGold
    ? PAL.fishGold
    : isIvory
      ? PAL.ivory
      : depth > 0.5
        ? PAL.fishDeep
        : PAL.tealDeep;
  const rimCol = isGold
    ? PAL.goldCore
    : isIvory
      ? PAL.aqua
      : PAL.fishLit;

  g.fillStyle = bodyFill;
  g.fill();

  // Cel highlight along top curve
  g.save();
  g.clip();
  g.fillStyle = isGold ? PAL.goldWarm : isIvory ? PAL.skyShade : PAL.fishMid;
  g.beginPath();
  g.ellipse(0, h * 0.65, len * 0.75, h * 0.85, 0, 0, TAU);
  g.fill();

  g.strokeStyle = rimCol;
  g.lineWidth = Math.max(1.0, len * 0.085);
  g.beginPath();
  g.moveTo(len * 0.45, -h * 0.28);
  g.quadraticCurveTo(len * 0.06, -h * 0.82, -len * 0.35, -h * 0.26 + flex * 0.4);
  g.stroke();
  g.restore();

  // Crisp indigo ink contour
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1.0, len * 0.075 * (depth > 0.5 ? 1 : 0.78));
  g.stroke();

  // Sweeping dorsal fin crest
  g.beginPath();
  g.moveTo(len * 0.14, -h * 0.72);
  g.quadraticCurveTo(-len * 0.06, -h * 1.52, -len * 0.22, -h * 0.58 + flex * 0.28);
  g.closePath();
  g.fillStyle = isGold ? PAL.gold : isIvory ? PAL.aquaPale : PAL.fishMid;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = Math.max(0.85, len * 0.055);
  g.stroke();

  // Sky-fish pectoral wing-fin flaring dynamically
  g.beginPath();
  g.moveTo(len * 0.18, h * 0.15);
  g.quadraticCurveTo(-len * 0.06, h * 1.25, -len * 0.26, h * 0.88 + flex * 0.25);
  g.quadraticCurveTo(-len * 0.08, h * 0.42, len * 0.04, h * 0.2);
  g.closePath();
  g.fillStyle = isGold ? PAL.goldCore : PAL.aquaPale;
  g.globalAlpha = baseAlpha * 0.9;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = Math.max(0.75, len * 0.05);
  g.stroke();

  // Tiny glint eye
  g.fillStyle = isGold ? PAL.ink : PAL.ivory;
  g.globalAlpha = baseAlpha;
  g.beginPath();
  g.arc(len * 0.34, -h * 0.18, Math.max(1.1, len * 0.065), 0, TAU);
  g.fill();

  g.restore();
}

/**
 * Perspective-foreshortened wind slipstream / sonic Mach ring built from layered
 * tapered curved arc bands (split into back/front halves so ribbons & rods pass through).
 */
function drawSlipstreamRingHalf(g, x, y, rx, ry, tilt, rotPhase, half, opts = {}) {
  const {
    thick = 9,
    alpha = 1,
    fill = PAL.aqua,
    shade = PAL.teal,
    rim = PAL.ivory,
    outline = INK,
    lw = 1.25,
    glow = false,
  } = opts;
  const baseAlpha = g.globalAlpha * clamp(alpha, 0, 1);
  if (baseAlpha <= 0.02 || rx <= 2) return;

  // 'back' = upper arc [PI, TAU], 'front' = lower arc [0, PI]
  const segs = half === 'back'
    ? [
        [Math.PI + 0.08, Math.PI * 1.56, 0.9],
        [Math.PI * 1.62, TAU - 0.12, 0.68],
      ]
    : [
        [0.08, Math.PI * 0.46, 1.0],
        [Math.PI * 0.54, Math.PI - 0.1, 0.85],
      ];

  g.save();
  g.translate(x, y);
  g.rotate(tilt);

  for (let s = 0; s < segs.length; s++) {
    const [aStart, aEnd, wMul] = segs[s];
    const pts = [];
    const widths = [];
    const N = 12;
    for (let i = 0; i <= N; i++) {
      const q = i / N;
      const a = lerp(aStart, aEnd, q) + Math.sin(rotPhase + s * 1.7) * 0.14;
      pts.push([Math.cos(a) * rx, Math.sin(a) * ry]);
      widths.push(thick * wMul * Math.pow(Math.sin(q * Math.PI), 0.72));
    }
    drawTaperedWindRibbon(g, pts, widths, {
      fill: half === 'front' ? fill : shade,
      shade: half === 'front' ? shade : PAL.tealDeep,
      rim: half === 'front' ? rim : PAL.aqua,
      outline,
      lw: half === 'front' ? lw : lw * 0.8,
      alpha: baseAlpha * (half === 'front' ? 1 : 0.68),
      glow: glow && half === 'front',
      centerLine: half === 'front',
    });
  }

  g.restore();
}

/**
 * Draw a churning cel-shaded water vortex collar anchoring the tornado base to the waterline.
 */
function drawTornadoWaterCollar(g, tx, baseY, baseR, t, surge, half) {
  const rx = baseR * (1.28 + surge * 0.34);
  const ry = Math.max(10, baseR * (0.31 + surge * 0.08));

  g.save();
  if (half === 'back') {
    // Dark recessed swirling vortex eye on the water surface
    const eyeGrad = g.createRadialGradient(tx, baseY + 1, 2, tx, baseY + 1, rx * 1.05);
    eyeGrad.addColorStop(0, 'rgba(16, 110, 116, 0.82)');
    eyeGrad.addColorStop(0.55, 'rgba(52, 210, 198, 0.42)');
    eyeGrad.addColorStop(1, 'rgba(52, 210, 198, 0)');
    g.fillStyle = eyeGrad;
    g.beginPath();
    g.ellipse(tx, baseY + 1, rx * 1.05, ry * 1.15, 0, 0, TAU);
    g.fill();

    // Crisp outer swirling back lip
    const backArcs = 3;
    for (let i = 0; i < backArcs; i++) {
      const a0 = Math.PI + ((t * (1.8 + surge * 1.6) + i * (TAU / backArcs)) % Math.PI);
      const span = 0.72 + (i % 2) * 0.25;
      const pts = [];
      const widths = [];
      for (let k = 0; k <= 8; k++) {
        const q = k / 8;
        const a = a0 + q * span;
        const rMul = 0.82 + q * 0.34;
        pts.push([tx + Math.cos(a) * rx * rMul, baseY + Math.sin(a) * ry * rMul]);
        widths.push((7 + surge * 4) * Math.sin(q * Math.PI));
      }
      drawTaperedWindRibbon(g, pts, widths, {
        fill: PAL.aquaPale,
        shade: PAL.teal,
        rim: PAL.white,
        outline: INK,
        lw: 1.05,
        alpha: 0.78,
        centerLine: false,
      });
    }

    // Back flanking cumulus mist puffs hugging the vortex base
    for (let i = -1; i <= 1; i += 2) {
      const px = tx + i * rx * 0.78 + Math.sin(t * 2.1 + i) * 3;
      const py = baseY - 6 + Math.cos(t * 2.7 + i) * 2;
      drawCelCloud(g, px, py, baseR * (0.48 + surge * 0.1), {
        fill: PAL.skyCloud,
        shade: PAL.skyShade,
        rim: PAL.white,
        outline: INK,
        lw: 1.6,
        lobes: 4,
        seed: 81 + i * 7,
        alpha: 0.86,
      });
    }
  } else {
    // Front churning anime foam whirlpool ribbons spiraling around the waterline
    const frontArcs = 4;
    for (let i = 0; i < frontArcs; i++) {
      const phase = (t * (2.6 + surge * 2.2) + i * (Math.PI / frontArcs)) % (Math.PI * 1.15);
      const a0 = -0.1 + phase * 0.78;
      const span = 0.68 + (i % 2) * 0.28;
      const pts = [];
      const widths = [];
      for (let k = 0; k <= 10; k++) {
        const q = k / 10;
        const a = a0 + q * span;
        const rMul = 0.72 + q * 0.56;
        const chop = Math.sin(a * 6 - t * 9) * 2.4;
        pts.push([tx + Math.cos(a) * rx * rMul, baseY + Math.sin(a) * ry * rMul + chop]);
        widths.push((9.5 + surge * 5.5) * Math.pow(Math.sin(q * Math.PI), 0.72));
      }
      drawTaperedWindRibbon(g, pts, widths, {
        fill: PAL.ivory,
        shade: PAL.aquaMid,
        rim: PAL.white,
        outline: INK,
        lw: 1.25,
        alpha: 0.94,
        glow: surge > 0.25,
        centerLine: true,
      });
    }

    // Orbiting detached foam beads leaping around the collar rim
    for (let i = 0; i < 6; i++) {
      const a = t * (2.9 + surge * 2.0) + i * (TAU / 6);
      if (Math.sin(a) < -0.25) continue;
      const hop = Math.abs(Math.sin(t * 5.2 + i * 1.7)) * (8 + surge * 10);
      const dx = tx + Math.cos(a) * rx * (1.02 + (i % 2) * 0.14);
      const dy = baseY + Math.sin(a) * ry * 1.05 - hop;
      const br = 2.4 + (i % 3) * 1.0 + surge * 1.1;
      g.fillStyle = PAL.ivory;
      g.strokeStyle = INK;
      g.lineWidth = 1.2;
      g.beginPath();
      g.ellipse(dx, dy, br * 1.25, br * 0.85, Math.cos(a) * 0.4, 0, TAU);
      g.fill();
      g.stroke();
    }

    // Front cel-shaded cumulus spray puffs anchoring the vortex base left & right
    const puffSpecs = [
      { ox: -1.04, oy: 2, r: 0.44, seed: 301 },
      { ox: 1.06, oy: 1, r: 0.46, seed: 307 },
      { ox: -0.52, oy: 6, r: 0.34, seed: 313 },
      { ox: 0.54, oy: 5, r: 0.35, seed: 319 },
    ];
    for (const ps of puffSpecs) {
      const wobble = Math.sin(t * 3.1 + ps.seed) * 2.5;
      drawCelCloud(
        g,
        tx + ps.ox * rx * 0.78 + wobble,
        baseY + ps.oy + Math.cos(t * 2.6 + ps.seed) * 1.8,
        baseR * (ps.r + surge * 0.11),
        {
          fill: PAL.white,
          shade: PAL.aquaPale,
          rim: PAL.white,
          outline: INK,
          lw: 1.5,
          lobes: 4,
          seed: ps.seed,
          alpha: 0.92,
        }
      );
    }
  }
  g.restore();
}

// ═══════════════════════════════════════════════════════════════════════════
//  SET 08 RENDERER FACTORY
// ═══════════════════════════════════════════════════════════════════════════

export function createSetRenderer() {
  let time = 0;
  let seedSeq = 1;
  let tornadoFlare = 0;
  let wingFlare = 0;

  // Bounded ambient pools (allocated once, zero GC churn at 60fps)
  const breezeFeathers = Array.from({ length: FEATHER_POOL_COUNT }, (_, i) => ({
    x: hash2(i * 4.1, 1.7),
    y: 0.08 + hash2(i * 7.3, 3.2) * 0.72,
    vx: 0.055 + hash2(i * 2.9, 8.1) * 0.068,
    vy: -0.012 + hash2(i * 5.7, 2.3) * 0.024,
    len: 10 + hash2(i * 11.3, 4.9) * 10,
    wid: 3.4 + hash2(i * 6.1, 9.7) * 2.2,
    rot: -0.4 + hash2(i * 3.3, 6.4) * 0.8,
    vrot: (hash2(i * 8.9, 1.2) - 0.5) * 1.9,
    ph: hash2(i * 13.7, 5.5) * TAU,
    layer: i % 3 === 0 ? 'front' : 'back',
  }));

  const breezeRibbons = Array.from({ length: SLIP_STREAK_COUNT }, (_, i) => ({
    x: hash2(i * 9.3, 2.1),
    y: 0.06 + hash2(i * 3.7, 7.9) * 0.58,
    vx: 0.16 + hash2(i * 5.1, 4.3) * 0.16,
    len: 0.09 + hash2(i * 6.7, 1.9) * 0.11,
    thick: 2.2 + hash2(i * 2.3, 8.8) * 3.0,
    tilt: -0.14 - hash2(i * 4.9, 6.1) * 0.12,
    ph: hash2(i * 11.1, 3.3) * TAU,
    alpha: 0.34 + hash2(i * 7.7, 5.2) * 0.3,
  }));

  const tornadoFish = Array.from({ length: TORNADO_FISH_COUNT }, (_, i) => ({
    u: i / TORNADO_FISH_COUNT,
    speed: 0.12 + hash2(i * 5.3, 2.9) * 0.075,
    angOff: hash2(i * 11.7, 4.1) * TAU,
    spinRate: 2.3 + hash2(i * 3.9, 9.1) * 1.1,
    rJitter: 0.72 + hash2(i * 7.1, 6.3) * 0.38,
    len: 17 + hash2(i * 13.3, 1.7) * 12,
    ph: hash2(i * 2.7, 8.4) * TAU,
    variant: i % 5 === 0 ? 'ivory' : i % 7 === 0 ? 'gold' : 'aqua',
  }));

  const tornadoFeathers = Array.from({ length: TORNADO_FEATHER_COUNT }, (_, i) => ({
    u: hash2(i * 6.3, 2.2),
    speed: 0.16 + hash2(i * 4.7, 5.9) * 0.12,
    angOff: hash2(i * 9.1, 3.7) * TAU,
    spinRate: 2.9 + hash2(i * 3.1, 7.2) * 1.4,
    rJitter: 0.65 + hash2(i * 8.3, 4.5) * 0.52,
    len: 10 + hash2(i * 12.7, 1.4) * 8,
    ph: hash2(i * 5.9, 6.8) * TAU,
  }));

  const tornadoWisps = Array.from({ length: TORNADO_WISP_COUNT }, (_, i) => ({
    u: i / TORNADO_WISP_COUNT,
    speed: 0.24 + hash2(i * 2.9, 7.1) * 0.14,
    angOff: hash2(i * 6.7, 1.8) * TAU,
    spinRate: 3.4 + hash2(i * 4.3, 8.6) * 1.2,
    rJitter: 0.92 + hash2(i * 10.1, 2.4) * 0.22,
  }));

  // Bounded transient FX pools
  const doubleCasts = [];
  const tornadoSucks = [];
  const castGusts = [];
  const biteGusts = [];
  const catchFlurries = [];
  const ringPulses = [];

  function nextSeed() {
    seedSeq = (seedSeq % 9973) + 1;
    return seedSeq;
  }

  function pushBounded(arr, item, maxLen) {
    if (arr.length >= maxLen) arr.shift();
    arr.push(item);
  }

  function getTipPos(ctx) {
    const W = ctx?.W || 960;
    const H = ctx?.H || 540;
    const sc = ctx?.actorScale || 1;
    const dockX = ctx?.dockX ?? W * 0.2;
    const dockY = ctx?.dockY ?? H * 0.56;
    const mt = ctx?.mainTip;
    return {
      x: mt?.tipX ?? mt?.x ?? (dockX + 54 * sc),
      y: mt?.tipY ?? mt?.y ?? (dockY - 52 * sc),
    };
  }

  function getTornadoGeometry(W, H, waterY, surge = 0) {
    const tx = Math.min(W * 0.74, W - Math.max(72, W * 0.08));
    const baseY = clamp(waterY + Math.min(44, H * 0.08), H * 0.58, H * 0.88);
    const topY = Math.min(H * 0.055, baseY - 120);
    const baseR = clamp(W * 0.044, 30, 50) * (1 + surge * 0.22);
    const topR = clamp(W * 0.132, 92, 148) * (1 + surge * 0.14);

    // Evaluates centerline sway & horizontal funnel radius at normalized height u ∈ [0, 1]
    const spine = (u, t) => {
      const y = lerp(baseY, topY, u);
      const sway =
        Math.sin(u * 4.4 - t * (2.6 + surge * 2.1)) * (10 + 18 * u) +
        Math.cos(u * 2.2 - t * 1.4) * (4 + 8 * u);
      // Graceful anime trumpet silhouette: pinched waist rising into wide billowing cloud bell
      const flare = Math.pow(u, 1.32);
      const waistPinch = 1 - Math.sin(clamp(u / 0.45, 0, 1) * Math.PI) * 0.14;
      const r = lerp(baseR, topR, flare) * waistPinch * (1 + Math.sin(u * 9 - t * 4.2) * 0.045);
      return { x: tx + sway, y, r };
    };

    return { tx, baseY, topY, height: Math.max(100, baseY - topY), baseR, topR, spine };
  }

  // ─── 1. UPDATE ───────────────────────────────────────────────────────────

  function update(dt, ctx = {}) {
    const safeDt = clamp(Number(dt) || 0, 0, 0.05);
    time = ctx.t ?? (time + safeDt);

    const W = ctx.W || 960;
    const H = ctx.H || 540;
    const waterY = ctx.waterY ?? H * 0.62;
    const tierCount = ctx.tierCount || 0;
    const lines = ctx.lines || [];
    const vfx = ctx.vfx || null;

    // Determine wind energy boost from active phases & fever
    let breezeBoost = ctx.rt?.feverActive ? 1.75 : 1.0;
    for (let i = 0; i < lines.length; i++) {
      const ph = lines[i]?.phase;
      if (ph === 'biting') breezeBoost = Math.max(breezeBoost, 2.0);
      else if (ph === 'casting') breezeBoost = Math.max(breezeBoost, 1.55);
    }

    // Smooth flare decay
    tornadoFlare = Math.max(0, tornadoFlare - safeDt * 1.15);
    wingFlare = Math.max(0, wingFlare - safeDt * 1.8);

    // Step ambient drifting feathers (2pc+)
    if (tierCount >= 2) {
      const speedMul = breezeBoost + tornadoFlare * 1.25;
      for (let i = 0; i < breezeFeathers.length; i++) {
        const f = breezeFeathers[i];
        f.x += f.vx * speedMul * safeDt;
        f.y += (f.vy + Math.sin(time * 2.5 + f.ph) * 0.025) * safeDt;
        f.rot += f.vrot * (0.75 + speedMul * 0.3) * safeDt;
        if (f.x > 1.08) {
          f.x = -0.06;
          f.y = 0.08 + hash2(time * 1.3 + i, f.ph) * 0.72;
        }
        if (f.y < -0.08) f.y = 0.85;
        if (f.y > 0.92) f.y = 0.08;
      }

      for (let i = 0; i < breezeRibbons.length; i++) {
        const r = breezeRibbons[i];
        r.x += r.vx * speedMul * safeDt;
        r.y += Math.sin(time * 1.9 + r.ph) * 0.008 * safeDt;
        if (r.x - r.len > 1.12) {
          r.x = -0.08 - hash2(i * 3.1, time) * 0.2;
          r.y = 0.05 + hash2(time * 0.7 + i, r.ph) * 0.56;
        }
      }
    }

    // Step 7pc persistent tornado orbiting pools
    if (tierCount >= 7) {
      const suckBoost = 1 + tornadoFlare * 1.55;
      for (let i = 0; i < tornadoFish.length; i++) {
        const fi = tornadoFish[i];
        fi.u = (fi.u + fi.speed * suckBoost * safeDt) % 1;
      }
      for (let i = 0; i < tornadoFeathers.length; i++) {
        const fe = tornadoFeathers[i];
        fe.u = (fe.u + fe.speed * suckBoost * safeDt) % 1;
      }
      for (let i = 0; i < tornadoWisps.length; i++) {
        const wi = tornadoWisps[i];
        wi.u = (wi.u + wi.speed * suckBoost * safeDt) % 1;
      }
    }

    // Helper: advance & compact bounded transient array
    const stepPool = (arr, onTick) => {
      let w = 0;
      for (let i = 0; i < arr.length; i++) {
        const it = arr[i];
        it.t += safeDt;
        if (onTick) onTick(it);
        if (it.t < it.dur) arr[w++] = it;
      }
      arr.length = w;
    };

    stepPool(castGusts);
    stepPool(biteGusts);
    stepPool(catchFlurries);
    stepPool(ringPulses);

    stepPool(doubleCasts, (dc) => {
      const k = clamp(dc.t / dc.dur, 0, 1);
      if (!dc.burstFired && k >= 0.14) {
        dc.burstFired = true;
        if (vfx) {
          const px = dc.xNorm * W;
          const py = dc.yNorm * H;
          vfx.spawnParticles(px, py - 12, {
            count: 7,
            kind: 'feather',
            color: PAL.ivory,
            accent: PAL.teal,
            speed: 195,
            spread: Math.PI * 1.3,
            dir: -Math.PI * 0.65,
            grav: 42,
            size: 5.5,
            life: 0.78,
          });
          vfx.spawnKira(px, py - 16, {
            count: 3,
            radius: 10,
            color: PAL.goldCore,
            accent: PAL.aqua,
            spread: 26,
            life: 0.45,
          });
        }
      }
    });

    stepPool(tornadoSucks, (ts) => {
      const k = clamp(ts.t / ts.dur, 0, 1);
      const geom = getTornadoGeometry(W, H, waterY, tornadoFlare);

      // Beat 1 peak intake surge
      if (!ts.splashFired && k >= 0.12) {
        ts.splashFired = true;
        if (vfx) {
          vfx.spawnWaterSplash(geom.tx, geom.baseY, {
            scale: 1.15,
            tier: 2,
            color: PAL.aqua,
            foamColor: PAL.ivory,
            droplets: 14,
            mist: true,
          });
          vfx.addCameraShake(5.2);
          vfx.spawnParticles(geom.tx, geom.baseY - 12, {
            count: 10,
            kind: 'feather',
            color: PAL.ivory,
            accent: PAL.teal,
            speed: 220,
            spread: Math.PI * 1.1,
            dir: -Math.PI * 0.5,
            grav: -35,
            size: 5.4,
            life: 0.95,
          });
        }
      }

      // Beat 3 sky-bell exhale shower toward dock
      if (!ts.exhaleFired && k >= 0.66) {
        ts.exhaleFired = true;
        if (vfx) {
          const topPt = geom.spine(0.92, time);
          vfx.spawnKira(topPt.x, topPt.y, {
            count: 5,
            radius: 13,
            color: PAL.goldCore,
            accent: PAL.aqua,
            spread: geom.topR * 0.55,
            life: 0.65,
          });
          vfx.spawnParticles(topPt.x, topPt.y, {
            count: 11,
            kind: 'spark',
            color: PAL.ivory,
            accent: PAL.gold,
            speed: 210,
            spread: Math.PI * 0.9,
            dir: Math.PI * 0.88,
            grav: 85,
            size: 4.5,
            life: 0.68,
          });
        }
      }

      // Keep tornado flare hot during active pull phase
      if (k < 0.72) {
        tornadoFlare = Math.max(tornadoFlare, Math.sin((k / 0.72) * Math.PI * 0.82) * 1.0);
      }
    });
  }

  // ─── 2. CUSTOM WIND-RIBBON FISHING LINE ──────────────────────────────────

  function drawLine(g, x0, y0, x1, y1, opts = {}) {
    const t = opts.t ?? time;
    const tension = clamp(opts.tension ?? 0.25, 0, 1);
    const phase = opts.phase || 'waiting';
    const slot = opts.slot || 0;
    const castFrac = clamp(opts.castFrac ?? 1, 0, 1);

    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    if (dist < 1.5) return;

    const isBiting = phase === 'biting';
    const isCasting = phase === 'casting';
    const tx = dx / dist;
    const ty = dy / dist;
    const nx = -ty;
    const ny = tx;

    // Silk wind ribbon curve: hangs gracefully when relaxed, pulls crisp under high tension
    const sagBase = isCasting
      ? -Math.min(54, dist * 0.19) * Math.sin(castFrac * Math.PI)
      : (1 - tension) * Math.min(58, dist * 0.18);
    const flutterAmp = isBiting ? 4.8 : isCasting ? 6.5 : 4.2 + (1 - tension) * 3.8;
    const flutterFreq = isBiting ? 28 : 5.4;

    const N = 22;
    const pts = new Array(N + 1);
    const widths = new Array(N + 1);
    const strandA = new Array(N + 1);
    const strandW = new Array(N + 1);

    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const arc = Math.sin(u * Math.PI);
      const wave =
        Math.sin(u * 10.5 - t * flutterFreq + slot * 1.7) * flutterAmp * arc +
        Math.cos(u * 5.2 - t * (flutterFreq * 0.62) + slot) * flutterAmp * 0.42 * arc;
      const bx = lerp(x0, x1, u);
      const by = lerp(y0, y1, u) + sagBase * arc + wave;
      pts[i] = [bx + nx * wave * 0.16, by];

      // Graceful tapered silk ribbon width (never clunky!)
      const baseW = isBiting ? 5.6 : isCasting ? 6.2 : 4.4;
      widths[i] = baseW * (0.28 + Math.pow(arc, 0.72) * 0.88);

      // Undulating secondary braided slipstream air-strand curling toward bobber
      const swirl = Math.sin(u * 13.5 - t * 9.5 + slot * 2.1) * (5.5 + (isBiting ? 3.5 : 0)) * arc;
      strandA[i] = [pts[i][0] + nx * swirl, pts[i][1] + ny * swirl * 0.85 - 1.5 * arc];
      strandW[i] = (isBiting ? 3.2 : 2.3) * Math.pow(arc, 0.9);
    }

    g.save();

    // 1. Secondary delicate braided slipstream strand behind main silk line
    drawTaperedWindRibbon(g, strandA, strandW, {
      fill: PAL.aquaPale,
      shade: PAL.aquaMid,
      rim: PAL.white,
      outline: null,
      lw: 0,
      alpha: isBiting ? 0.88 : 0.62,
      centerLine: false,
    });

    // 2. Primary celadon-cyan billowing silk wind ribbon with crisp indigo ink contour
    drawTaperedWindRibbon(g, pts, widths, {
      fill: isBiting ? PAL.ivory : PAL.aqua,
      shade: isBiting ? PAL.aquaMid : PAL.teal,
      rim: PAL.white,
      outline: INK,
      lw: isBiting ? 1.25 : 1.0,
      alpha: 0.96,
      glow: isBiting || isCasting,
      centerLine: true,
    });

    // 3. Spiral air-current crescent arcs orbiting down the line toward the bobber
    const arcCount = isBiting ? 3 : 2;
    for (let c = 0; c < arcCount; c++) {
      const cu = ((t * (isBiting ? 1.15 : 0.52) + c / arcCount + slot * 0.27) % 0.84) + 0.08;
      const idx = clamp(Math.floor(cu * N), 1, N - 2);
      const px = pts[idx][0];
      const py = pts[idx][1];
      const ang = Math.atan2(pts[idx + 1][1] - pts[idx - 1][1], pts[idx + 1][0] - pts[idx - 1][0]);
      const rArc = (8 + Math.sin(cu * Math.PI) * 5) * (isBiting ? 1.25 : 1.0);
      const aFade = Math.sin(cu * Math.PI);

      g.save();
      g.translate(px, py);
      g.rotate(ang);
      g.globalAlpha = 0.82 * aFade;

      const sPts = [];
      const sW = [];
      for (let k = 0; k <= 8; k++) {
        const q = k / 8;
        const th = lerp(-1.25, 1.35, q) + c * 0.4;
        sPts.push([Math.cos(th) * rArc * 0.52, Math.sin(th) * rArc]);
        sW.push(2.8 * Math.sin(q * Math.PI));
      }
      drawTaperedWindRibbon(g, sPts, sW, {
        fill: PAL.ivory,
        shade: PAL.aqua,
        rim: PAL.white,
        outline: INK,
        lw: 0.75,
        alpha: 0.9,
        centerLine: false,
      });
      g.restore();
    }

    // 4. Crisp white anime feather tufts drifting along the slipstream toward the bobber
    const tuftCount = isCasting ? 3 : 2;
    for (let f = 0; f < tuftCount; f++) {
      const fu = ((t * (isBiting ? 0.92 : 0.36) + f / tuftCount + slot * 0.41) % 0.86) + 0.07;
      const idx = clamp(Math.floor(fu * N), 1, N - 2);
      const tang = Math.atan2(pts[idx + 1][1] - pts[idx - 1][1], pts[idx + 1][0] - pts[idx - 1][0]);
      const offSide = Math.sin(t * 4.5 + f * 2.4 + slot) * 6.5;
      const fx = pts[idx][0] + nx * offSide;
      const fy = pts[idx][1] + ny * offSide - 2;
      const fade = Math.sin(clamp((fu - 0.05) / 0.9, 0, 1) * Math.PI);

      drawAnimeFeather(g, fx, fy, 11.5, 3.6, tang + Math.sin(t * 6 + f) * 0.25, {
        scaleY: 0.55 + Math.abs(Math.cos(t * 3.8 + f * 1.9)) * 0.45,
        alpha: fade * 0.92,
        fill: PAL.ivory,
        shade: PAL.aquaPale,
        quill: PAL.tealDark,
        outline: INK,
        lw: 0.9,
        trail: isCasting || isBiting,
      });
    }

    // 5. Warm gold wind-chime glint zipping down the silk line during casts & bites
    if (isCasting || isBiting) {
      const gu = isCasting ? clamp(castFrac * 0.92, 0.08, 0.92) : ((t * 1.45 + slot * 0.3) % 0.86) + 0.07;
      const idx = clamp(Math.floor(gu * N), 0, N);
      drawWindChimeGlint(g, pts[idx][0], pts[idx][1], isBiting ? 7.8 : 6.2, t * 4.2, 0.95);
    }

    g.restore();
  }

  // ─── 3. CUSTOM FLOATING WING-SWIRL BOBBER COLLAR ────────────────────────

  function drawBobber(g, x, y, opts = {}) {
    const t = opts.t ?? time;
    const phase = opts.phase || 'waiting';
    const waitProgress = clamp(opts.waitProgress ?? 0, 0, 1);
    const slot = opts.slot || 0;

    if (phase === 'idle') return false;

    const isBiting = phase === 'biting';
    const isCasting = phase === 'casting';

    g.save();

    // Airborne supersonic slip-cone hugging the bobber sprite during cast flight
    if (isCasting) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      const rg = g.createRadialGradient(x, y, 2, x, y, 26);
      rg.addColorStop(0, PAL.ivory);
      rg.addColorStop(0.5, 'rgba(138, 247, 239, 0.5)');
      rg.addColorStop(1, 'rgba(52, 210, 198, 0)');
      g.fillStyle = rg;
      g.beginPath();
      g.arc(x, y, 26, 0, TAU);
      g.fill();
      g.restore();

      drawSlipstreamRingHalf(g, x - 6, y + 3, 18, 9, -0.55, t * 8, 'front', {
        thick: 5.5,
        fill: PAL.ivory,
        shade: PAL.aqua,
        outline: INK,
        lw: 1.0,
        alpha: 0.92,
      });
      drawAnimeFeather(g, x - 14, y - 6, 12, 3.6, -2.55, { alpha: 0.88, lw: 0.95, trail: true });
      drawAnimeFeather(g, x - 10, y + 10, 10, 3.1, -2.8, { alpha: 0.82, lw: 0.9 });
      g.restore();
      return false;
    }

    const baseY = y + 6;
    const spinSpd = isBiting ? 9.5 : 2.8 + waitProgress * 2.4;
    const rx = isBiting ? 29 : 21 + Math.sin(t * 2.6 + slot) * 1.5;
    const ry = rx * 0.34;

    // 1. Soft aqua swirling wind reflection cushioning the bobber on water
    const glow = g.createRadialGradient(x, baseY, 2, x, baseY, rx * 1.45);
    glow.addColorStop(0, isBiting ? 'rgba(244, 255, 255, 0.52)' : 'rgba(138, 247, 239, 0.34)');
    glow.addColorStop(0.55, 'rgba(52, 210, 198, 0.22)');
    glow.addColorStop(1, 'rgba(52, 210, 198, 0)');
    g.save();
    g.translate(x, baseY);
    g.scale(1, 0.42);
    g.fillStyle = glow;
    g.beginPath();
    g.arc(0, 0, rx * 1.45, 0, TAU);
    g.fill();
    g.restore();

    // 2. Broken anime water ripple pulsing gently outward from the wind vanes
    const ripProg = (t * (isBiting ? 2.1 : 0.72) + slot * 0.45) % 1;
    drawAnimeRipple(g, x, baseY + 1, rx * (1.28 + (isBiting ? 0.35 : 0)), ry * 1.42, ripProg, {
      color: isBiting ? PAL.white : PAL.aquaPale,
      accent: isBiting ? PAL.gold : PAL.teal,
      lw: isBiting ? 2.3 : 1.7,
      doubleRing: true,
    });

    // 3. Back half of rotating breeze vanes orbiting behind the bobber sprite
    const vaneCount = isBiting ? 4 : 3;
    for (let i = 0; i < vaneCount; i++) {
      const a0 = t * spinSpd + i * (TAU / vaneCount) + slot * 1.1;
      const midA = a0 + 0.55;
      if (Math.sin(midA) >= 0) continue; // front pass below
      const pts = [];
      const widths = [];
      for (let k = 0; k <= 8; k++) {
        const q = k / 8;
        const a = a0 + q * 1.1;
        const rMul = 0.85 + q * 0.28;
        pts.push([x + Math.cos(a) * rx * rMul, baseY - 2 + Math.sin(a) * ry * rMul]);
        widths.push((isBiting ? 6.8 : 5.0) * Math.sin(q * Math.PI));
      }
      drawTaperedWindRibbon(g, pts, widths, {
        fill: PAL.aqua,
        shade: PAL.tealDark,
        rim: PAL.ivory,
        outline: INK,
        lw: 0.9,
        alpha: 0.82,
        centerLine: false,
      });
    }

    // 4. Floating miniature wing-swirl cloud collar flanking the bobber sprite
    const flutter = Math.sin(t * (isBiting ? 14 : 3.8) + slot) * (isBiting ? 0.28 : 0.14);
    for (const side of [-1, 1]) {
      // Delicate miniature wing feather hugging left/right side of collar
      g.save();
      g.translate(x + side * 11, baseY - 4);
      g.scale(side, 1);
      g.rotate(-0.35 + flutter);
      drawAnimeFeather(g, 8, -2, isBiting ? 19 : 15, isBiting ? 5.6 : 4.6, -0.18, {
        fill: PAL.ivory,
        shade: PAL.aqua,
        quill: PAL.tealDark,
        outline: INK,
        lw: 1.0,
        alpha: 0.94,
      });
      g.restore();

      // Tiny billowing cel-shaded swirl puff tucked under each winglet
      drawCelCloud(g, x + side * 13, baseY + 1, isBiting ? 7.5 : 6.2, {
        fill: PAL.ivory,
        shade: PAL.aquaPale,
        rim: PAL.white,
        outline: INK,
        lw: 1.1,
        lobes: 3,
        seed: 55 + slot * 11 + side * 3,
        alpha: 0.9,
      });
    }

    // 5. Front rotating breeze vanes curling crisp across the bobber base
    for (let i = 0; i < vaneCount; i++) {
      const a0 = t * spinSpd + i * (TAU / vaneCount) + slot * 1.1;
      const midA = a0 + 0.55;
      if (Math.sin(midA) < 0) continue;
      const pts = [];
      const widths = [];
      for (let k = 0; k <= 8; k++) {
        const q = k / 8;
        const a = a0 + q * 1.12;
        const rMul = 0.88 + q * 0.3;
        pts.push([x + Math.cos(a) * rx * rMul, baseY - 1 + Math.sin(a) * ry * rMul]);
        widths.push((isBiting ? 7.5 : 5.4) * Math.sin(q * Math.PI));
      }
      drawTaperedWindRibbon(g, pts, widths, {
        fill: isBiting ? PAL.ivory : PAL.aquaPale,
        shade: PAL.teal,
        rim: PAL.white,
        outline: INK,
        lw: 1.05,
        alpha: 0.95,
        glow: isBiting,
        centerLine: true,
      });
    }

    // 6. Warm gold chime glint twinkling along the collar crest (brighter on bite / near-ready)
    if (isBiting || waitProgress > 0.45) {
      const ga = t * 3.5 + slot;
      drawWindChimeGlint(
        g,
        x + Math.cos(ga) * rx * 0.86,
        baseY - 7 + Math.sin(ga) * ry * 0.65,
        isBiting ? 6.8 : 4.6,
        t * 2.5,
        isBiting ? 0.96 : 0.78
      );
    }

    g.restore();
    // Always return false so the actual bobber sprite renders cleanly inside our wind collar
    return false;
  }

  // ─── 4. BACK LAYER (2pc+ Wing Aura & Ribbons, 4pc+ Slipstream Arc Rings) ─

  function drawBack(g, W, H, ctx = {}) {
    const t = ctx.t ?? time;
    const tierCount = ctx.tierCount || 0;
    const sc = ctx.actorScale || 1;
    const dockX = ctx.dockX ?? W * 0.2;
    const dockY = ctx.dockY ?? H * 0.56;
    const waterY = ctx.waterY ?? H * 0.62;
    const lines = ctx.lines || [];

    if (tierCount < 2) return;

    g.save();

    // ── A. Crisp diagonal Shinkai slipstream wind streaks across upper sky ──
    for (let i = 0; i < breezeRibbons.length; i++) {
      const r = breezeRibbons[i];
      const xHead = r.x * W;
      const yHead = r.y * H;
      const segLen = r.len * W * (1 + tornadoFlare * 0.35);
      const pts = [];
      const widths = [];
      for (let k = 0; k <= 8; k++) {
        const q = k / 8;
        const px = xHead - (1 - q) * segLen;
        const py = yHead - (1 - q) * segLen * r.tilt + Math.sin(q * Math.PI * 1.6 + t * 2.8 + r.ph) * 4.2;
        pts.push([px, py]);
        widths.push(r.thick * Math.pow(Math.sin(q * Math.PI), 0.75) * (1 + tornadoFlare * 0.35));
      }
      drawTaperedWindRibbon(g, pts, widths, {
        fill: PAL.ivory,
        shade: PAL.aqua,
        rim: PAL.white,
        outline: null,
        lw: 0,
        alpha: r.alpha * (0.85 + Math.sin(t * 2 + r.ph) * 0.15),
        centerLine: false,
      });
    }

    // ── B. 7pc subtle sky-funnel atmospheric halo behind water horizon ──
    if (tierCount >= 7) {
      const geom = getTornadoGeometry(W, H, waterY, tornadoFlare);
      const topPt = geom.spine(0.75, t);
      const rg = g.createRadialGradient(topPt.x, topPt.y + 40, 14, topPt.x, topPt.y + 40, geom.topR * 1.9);
      rg.addColorStop(0, `rgba(138, 247, 239, ${0.22 + tornadoFlare * 0.16})`);
      rg.addColorStop(0.55, `rgba(52, 210, 198, ${0.10 + tornadoFlare * 0.08})`);
      rg.addColorStop(1, 'rgba(52, 210, 198, 0)');
      g.fillStyle = rg;
      g.beginPath();
      g.ellipse(topPt.x, geom.baseY - geom.height * 0.45, geom.topR * 1.85, geom.height * 0.68, 0, 0, TAU);
      g.fill();
    }

    // ── C. 2pc+ Cel-shaded angel-feather wing aura fanning behind Koma ──
    const isCastingAny = lines.some((l) => l?.phase === 'casting');
    const isBitingAny = lines.some((l) => l?.phase === 'biting');
    const boost = clamp(
      wingFlare + (isCastingAny ? 0.55 : isBitingAny ? 0.42 : 0) + (ctx.rt?.feverActive ? 0.4 : 0),
      0,
      1.1
    );
    const breath = Math.sin(t * (2.6 + boost * 2.2)) * (0.09 + boost * 0.06);
    const wingAnchorX = dockX - 10 * sc;
    const wingAnchorY = dockY - 38 * sc;

    drawCelestialWing(g, wingAnchorX - 6 * sc, wingAnchorY, sc * 0.94, 1, breath - 0.08, 0.94, boost);
    drawCelestialWing(g, wingAnchorX + 12 * sc, wingAnchorY + 2 * sc, sc * 0.78, -1, -breath + 0.14, 0.84, boost);

    // ── D. 2pc+ Sweeping stylized anime wind-ribbon scarf currents behind Koma ──
    const scarfSpecs = [
      { oy: -34, len: 138, amp: 14, freq: 4.8, w: 11.5, ph: 0.0, col: PAL.ivory, shade: PAL.aqua },
      { oy: -26, len: 162, amp: 19, freq: 3.9, w: 13.5, ph: 1.7, col: PAL.aqua, shade: PAL.teal },
      { oy: -12, len: 112, amp: 11, freq: 5.5, w: 8.2, ph: 3.1, col: PAL.aquaPale, shade: PAL.aquaMid },
    ];
    for (let s = 0; s < scarfSpecs.length; s++) {
      const sp = scarfSpecs[s];
      const pts = [];
      const widths = [];
      const N = 14;
      for (let i = 0; i <= N; i++) {
        const u = i / N;
        const reach = sp.len * sc * (1 + boost * 0.25);
        // Sweeps gracefully leftward behind Koma, curling upward like a Ghibli sky-spirit scarf
        const px = dockX - 4 * sc - u * reach + Math.sin(u * 4.2 - t * sp.freq + sp.ph) * 6 * sc * u;
        const lift = -Math.pow(u, 1.55) * (28 + s * 16) * sc;
        const py = dockY + sp.oy * sc + lift + Math.sin(u * 6.5 - t * sp.freq + sp.ph) * sp.amp * sc * Math.sin(u * Math.PI * 0.85);
        pts.push([px, py]);
        widths.push(sp.w * sc * (0.2 + Math.pow(Math.sin(u * Math.PI), 0.65) * 0.95));
      }
      drawTaperedWindRibbon(g, pts, widths, {
        fill: sp.col,
        shade: sp.shade,
        rim: PAL.white,
        outline: INK,
        lw: Math.max(0.95, 1.25 * sc),
        alpha: 0.9 - s * 0.08,
        glow: boost > 0.3 && s === 0,
        centerLine: true,
      });
    }

    // ── E. 4pc+ Mid-air tailwind slipstream rings linking dock arc -> water target ──
    if (tierCount >= 4) {
      const tip = getTipPos(ctx);
      const firstLine = lines.find((l) => l && l.phase !== 'idle');
      const targetX = firstLine ? (firstLine.curX ?? firstLine.x ?? (firstLine.xNorm ?? 0.62) * W) : W * 0.62;
      const targetY = firstLine ? (firstLine.curY ?? firstLine.y ?? (firstLine.yNorm ?? 0.72) * H) : waterY + 26;

      // Quadratic arc guiding the tailwind tunnel
      const p0x = tip.x + 14 * sc;
      const p0y = tip.y - 6 * sc;
      const p1x = lerp(p0x, targetX, 0.48);
      const p1y = Math.min(p0y, targetY) - clamp(H * 0.17, 56, 108);
      const p2x = targetX;
      const p2y = targetY - 12 * sc;

      const evalArc = (u) => {
        const inv = 1 - u;
        return {
          x: inv * inv * p0x + 2 * inv * u * p1x + u * u * p2x,
          y: inv * inv * p0y + 2 * inv * u * p1y + u * u * p2y,
          tx: 2 * inv * (p1x - p0x) + 2 * u * (p2x - p1x),
          ty: 2 * inv * (p1y - p0y) + 2 * u * (p2y - p1y),
        };
      };

      // Subtle continuous curved tailwind guide silk connecting the rings
      const guidePts = [];
      const guideW = [];
      for (let i = 0; i <= 18; i++) {
        const u = lerp(0.1, 0.9, i / 18);
        const pt = evalArc(u);
        guidePts.push([pt.x, pt.y + Math.sin(u * 10 - t * 4.2) * 3.5]);
        guideW.push(3.6 * Math.sin((i / 18) * Math.PI));
      }
      drawTaperedWindRibbon(g, guidePts, guideW, {
        fill: PAL.ivory,
        shade: PAL.aqua,
        rim: PAL.white,
        outline: null,
        lw: 0,
        alpha: 0.48 + boost * 0.2,
        glow: boost > 0.25,
        centerLine: false,
      });

      const ringFracs = [0.22, 0.52, 0.8];
      for (let r = 0; r < ringFracs.length; r++) {
        const u = ringFracs[r];
        const pt = evalArc(u);
        const tang = Math.atan2(pt.ty, pt.tx);

        // Clean sequential pulse wave driven by cast / wind-double events
        let pulse = 0;
        for (let p = 0; p < ringPulses.length; p++) {
          const rp = ringPulses[p];
          const wavePos = (rp.t / rp.dur) * 1.15;
          const distU = Math.abs(wavePos - u);
          if (distU < 0.28) {
            pulse = Math.max(pulse, (1 - distU / 0.28) * (1 - rp.t / rp.dur * 0.5));
          }
        }

        const rx = (28 + r * 6) * sc * (1 + pulse * 0.34);
        const ry = rx * 0.36;
        const rotPh = t * (2.2 + pulse * 4.0) + r * 1.4;
        const tilt = tang - Math.PI * 0.5;

        drawSlipstreamRingHalf(g, pt.x, pt.y, rx, ry, tilt, rotPh, 'back', {
          thick: 5.5 + pulse * 3.2,
          fill: PAL.aqua,
          shade: PAL.teal,
          rim: PAL.ivory,
          outline: INK,
          lw: 0.95,
          alpha: 0.72 + pulse * 0.26,
        });
        drawSlipstreamRingHalf(g, pt.x, pt.y, rx, ry, tilt, rotPh, 'front', {
          thick: 6.2 + pulse * 3.8,
          fill: pulse > 0.3 ? PAL.ivory : PAL.aquaPale,
          shade: PAL.teal,
          rim: PAL.white,
          outline: INK,
          lw: 1.05,
          alpha: 0.84 + pulse * 0.16,
          glow: pulse > 0.15,
        });

        if (pulse > 0.25) {
          drawWindChimeGlint(g, pt.x, pt.y - rx * 0.58, (6 + pulse * 4) * sc, t * 3.5 + r, pulse);
        }
      }
    }

    // ── F. Ambient drifting feathers (back parallax pass) ──
    for (let i = 0; i < breezeFeathers.length; i++) {
      const f = breezeFeathers[i];
      if (f.layer !== 'back') continue;
      drawAnimeFeather(g, f.x * W, f.y * H, f.len, f.wid, f.rot + Math.sin(t * 2.4 + f.ph) * 0.26, {
        scaleY: 0.44 + Math.abs(Math.cos(t * 2.1 + f.ph)) * 0.56,
        alpha: 0.74,
        fill: PAL.ivory,
        shade: PAL.skyShade,
        quill: PAL.tealDark,
        outline: INK,
        lw: 0.9,
      });
    }

    g.restore();
  }

  // ─── 5. 7pc PERSISTENT ANIME FISH TORNADO VORTEX ─────────────────────────

  function drawFishTornado(g, W, H, waterY, t) {
    const surge = clamp(tornadoFlare, 0, 1);
    const geom = getTornadoGeometry(W, H, waterY, surge);
    const { tx, baseY, height, baseR, topR, spine } = geom;

    g.save();

    // 1. Back half of churning water vortex collar & base cumulus clouds
    drawTornadoWaterCollar(g, tx, baseY, baseR, t, surge, 'back');

    // 2. Soft airy sky-funnel translucent core silhouette (keeps background legible!)
    const leftPts = [];
    const rightPts = [];
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const s = spine(u, t);
      leftPts.push([s.x - s.r * 0.92, s.y]);
      rightPts.push([s.x + s.r * 0.92, s.y]);
    }
    const bodyGrad = g.createLinearGradient(tx, baseY, tx, geom.topY);
    bodyGrad.addColorStop(0, `rgba(52, 210, 198, ${0.30 + surge * 0.16})`);
    bodyGrad.addColorStop(0.5, `rgba(138, 247, 239, ${0.18 + surge * 0.12})`);
    bodyGrad.addColorStop(1, `rgba(244, 255, 255, ${0.26 + surge * 0.14})`);

    g.fillStyle = bodyGrad;
    g.beginPath();
    g.moveTo(leftPts[0][0], leftPts[0][1]);
    for (let i = 1; i <= steps; i++) g.lineTo(leftPts[i][0], leftPts[i][1]);
    for (let i = steps; i >= 0; i--) g.lineTo(rightPts[i][0], rightPts[i][1]);
    g.closePath();
    g.fill();

    // 3. Distant upper storm-bell cumulus crown clouds (behind top ribbons)
    const bell = spine(0.96, t);
    const crownSpecs = [
      { ox: -0.78, oy: -4, r: 0.46, seed: 401 },
      { ox: 0.72, oy: -8, r: 0.50, seed: 409 },
      { ox: -0.18, oy: -18, r: 0.58, seed: 419 },
      { ox: 0.34, oy: -12, r: 0.42, seed: 421 },
    ];
    for (const cs of crownSpecs) {
      drawCelCloud(
        g,
        bell.x + cs.ox * bell.r + Math.sin(t * 1.6 + cs.seed) * 4,
        bell.y + cs.oy + Math.cos(t * 1.8 + cs.seed) * 2.5,
        bell.r * cs.r * (0.94 + surge * 0.08),
        {
          fill: PAL.skyCloud,
          shade: PAL.skyShade,
          rim: PAL.white,
          outline: INK,
          lw: 1.5,
          lobes: 5,
          seed: cs.seed,
          alpha: 0.76,
        }
      );
    }

    // 4. Layered spiral wind-ribbon bands — climbing & twisting upward continuously
    const bandCount = 8;
    const drawSpiralBand = (i, half) => {
      const climb = (t * (0.26 + surge * 0.34) + i / bandCount) % 1;
      const uStart = climb * 1.04 - 0.08;
      const uSpan = 0.24 + (i % 2) * 0.05;
      const climbFade = Math.sin(clamp(climb, 0, 1) * Math.PI);
      if (climbFade <= 0.04) return;
      const pts = [];
      const widths = [];
      const spinSpeed = 3.2 + surge * 3.1 + (i % 3) * 0.35;
      const segN = 14;
      for (let k = 0; k <= segN; k++) {
        const q = k / segN;
        const u = clamp(uStart + q * uSpan * 0.65, 0.01, 0.99);
        const s = spine(u, t);
        const angBase = half === 'back' ? Math.PI : 0;
        const swirlOsc = Math.sin(t * spinSpeed + i * 1.15) * 0.22;
        const a = angBase + q * Math.PI + swirlOsc;
        const ry = s.r * (0.20 + u * 0.07);
        const rx = s.r * (0.96 + (half === 'front' ? 0.08 : 0.02));
        pts.push([s.x + Math.cos(a) * rx, s.y + Math.sin(a) * ry]);
        const bandThick = lerp(11.5, 23.0, u) * (1 + surge * 0.22);
        widths.push(bandThick * Math.pow(Math.sin(q * Math.PI), 0.72) * (0.65 + climbFade * 0.45));
      }

      if (half === 'back') {
        drawTaperedWindRibbon(g, pts, widths, {
          fill: PAL.teal,
          shade: PAL.tealDark,
          rim: PAL.aqua,
          outline: INK,
          lw: 1.0,
          alpha: (0.56 + surge * 0.16) * (0.35 + climbFade * 0.65),
          centerLine: false,
        });
      } else {
        drawTaperedWindRibbon(g, pts, widths, {
          fill: i % 2 === 0 ? PAL.ivory : PAL.aquaPale,
          shade: i % 2 === 0 ? PAL.aquaMid : PAL.teal,
          rim: PAL.white,
          outline: INK,
          lw: 1.45,
          alpha: 0.92 * (0.25 + climbFade * 0.75),
          glow: surge > 0.22 && i % 2 === 0,
          centerLine: true,
        });
      }
    };

    for (let i = 0; i < bandCount; i++) drawSpiralBand(i, 'back');

    // 5. Orbiting fish silhouettes & feathers — BACK PASS (sin(theta) < 0)
    const drawOrbitEntities = (isFront) => {
      for (let i = 0; i < tornadoFish.length; i++) {
        const fi = tornadoFish[i];
        const th = fi.angOff + t * (fi.spinRate + surge * 2.2) + fi.u * 4.5;
        const sTh = Math.sin(th);
        if ((sTh >= 0) !== isFront) continue;
        const s = spine(fi.u, t);
        const rx = s.r * fi.rJitter;
        const ry = rx * 0.24;
        const px = s.x + Math.cos(th) * rx;
        const py = s.y + sTh * ry;
        const tangentX = -Math.sin(th) * rx;
        const tangentY = -0.32 * height * fi.speed + Math.cos(th) * ry * 0.6;
        const ang = Math.atan2(tangentY, tangentX);
        const env = Math.sin(clamp(fi.u / 0.95, 0, 1) * Math.PI);
        const scaleLen = fi.len * (0.72 + fi.u * 0.56) * (isFront ? 1.04 : 0.8);
        const varType = surge > 0.35 && i % 3 === 0 ? 'gold' : fi.variant;

        drawFishSilhouette(
          g,
          px,
          py,
          scaleLen,
          ang,
          t * 11 + fi.ph,
          varType,
          env * (isFront ? 0.96 : 0.62),
          isFront ? 1 : 0.4
        );
      }

      for (let i = 0; i < tornadoFeathers.length; i++) {
        const fe = tornadoFeathers[i];
        const th = fe.angOff + t * (fe.spinRate + surge * 2.0) + fe.u * 5.2;
        const sTh = Math.sin(th);
        if ((sTh >= 0) !== isFront) continue;
        const s = spine(fe.u, t);
        const rx = s.r * fe.rJitter;
        const px = s.x + Math.cos(th) * rx;
        const py = s.y + sTh * rx * 0.25;
        const env = Math.sin(fe.u * Math.PI);
        drawAnimeFeather(
          g,
          px,
          py,
          fe.len * (0.8 + fe.u * 0.4),
          fe.len * 0.32,
          Math.cos(th) * 0.7 - 0.5 + Math.sin(t * 4 + fe.ph) * 0.25,
          {
            scaleY: 0.48 + Math.abs(Math.sin(t * 3.5 + fe.ph)) * 0.52,
            alpha: env * (isFront ? 0.94 : 0.58),
            fill: PAL.ivory,
            shade: PAL.aquaPale,
            quill: PAL.tealDark,
            outline: INK,
            lw: isFront ? 0.95 : 0.7,
            trail: isFront && surge > 0.25,
          }
        );
      }
    };

    drawOrbitEntities(false);

    // 6. Slender vertical inner updraft slipstream wisps inside the hollow funnel eye
    for (let i = 0; i < tornadoWisps.length; i++) {
      const wi = tornadoWisps[i];
      const u0 = clamp(wi.u - 0.08, 0.02, 0.92);
      const u1 = clamp(wi.u + 0.14, 0.08, 0.99);
      const pts = [];
      const widths = [];
      for (let k = 0; k <= 7; k++) {
        const q = k / 7;
        const u = lerp(u0, u1, q);
        const s = spine(u, t);
        const th = wi.angOff + t * wi.spinRate + u * 5.6;
        pts.push([s.x + Math.cos(th) * s.r * 0.55 * wi.rJitter, s.y + Math.sin(th) * s.r * 0.12]);
        widths.push((3.5 + surge * 2.5) * Math.sin(q * Math.PI));
      }
      drawTaperedWindRibbon(g, pts, widths, {
        fill: PAL.white,
        shade: PAL.aqua,
        rim: PAL.white,
        outline: null,
        lw: 0,
        alpha: 0.52 + surge * 0.24,
        centerLine: false,
      });
    }

    // 7. Orbiting fish silhouettes & feathers — FRONT PASS
    drawOrbitEntities(true);

    // 8. Layered spiral wind-ribbon bands — FRONT HALF (bold inked cel ribbons!)
    for (let i = 0; i < bandCount; i++) drawSpiralBand(i, 'front');

    // 9. Dramatic intake air-stream ribbons curving into the vortex foot
    const intakeCount = surge > 0.15 ? 5 : 3;
    for (let i = 0; i < intakeCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const pull = (t * (1.1 + surge * 1.4) + i * 0.37) % 1;
      const farX = tx + side * (baseR * (2.6 + (i % 3) * 0.8) + surge * 55);
      const farY = baseY - (8 + (i % 3) * 18) + Math.sin(t * 2.3 + i) * 8;
      const nearX = tx + side * baseR * 0.65;
      const nearY = baseY - 12 - pull * 26;
      const pts = [];
      const widths = [];
      for (let k = 0; k <= 8; k++) {
        const q = k / 8;
        const u = lerp(pull * 0.25, Math.min(1, pull * 0.25 + 0.68), q);
        const cx = lerp(farX, nearX, easeInCubic(u));
        const cy = lerp(farY, nearY, u) + Math.sin(u * Math.PI) * (10 + i * 3);
        pts.push([cx, cy]);
        widths.push((4.2 + surge * 4.0) * Math.sin(q * Math.PI));
      }
      drawTaperedWindRibbon(g, pts, widths, {
        fill: PAL.ivory,
        shade: PAL.aqua,
        rim: PAL.white,
        outline: INK,
        lw: 0.9,
        alpha: Math.sin(pull * Math.PI) * (0.58 + surge * 0.34),
        centerLine: false,
      });
    }

    // 10. Front churning water foam collar & cel cumulus base clouds
    drawTornadoWaterCollar(g, tx, baseY, baseR, t, surge, 'front');

    // 11. Subtle warm gold wind-chime glints twinkling around the vortex crest
    for (let i = 0; i < 3; i++) {
      const u = 0.72 + i * 0.1;
      const s = spine(u, t);
      const ga = t * 1.4 + i * 2.1;
      const gx = s.x + Math.cos(ga) * s.r * 0.88;
      const gy = s.y + Math.sin(ga) * 12;
      const tw = Math.pow(Math.max(0, Math.sin(t * 3.8 + i * 2.3)), 3);
      if (tw > 0.12) {
        drawWindChimeGlint(g, gx, gy, (5.5 + surge * 3.5) * (0.6 + tw * 0.7), t * 2, tw);
      }
    }

    g.restore();
  }

  // ─── 6. ACTIVE 'tornado-suck' SEQUENCE ───────────────────────────────────

  function drawTornadoSuckSequence(g, W, H, waterY, anim, t) {
    const k = clamp(anim.t / anim.dur, 0, 1);
    const geom = getTornadoGeometry(W, H, waterY, tornadoFlare);
    const { tx, baseY, height, baseR, topR, spine } = geom;

    g.save();

    // Subtle radial speedlines pulling toward the tornado column at surge climax
    if (k > 0.06 && k < 0.68) {
      const slEnv = Math.sin(clamp((k - 0.06) / 0.62, 0, 1) * Math.PI);
      drawSpeedLines(g, W, H, {
        cx: tx,
        cy: baseY - height * 0.42,
        innerR: Math.min(W, H) * 0.22,
        count: 30,
        color: PAL.ivory,
        alpha: 0.24 * slEnv,
        time: t,
        thickness: 3.8,
      });
    }

    // Water vortex splash crown & expanding ripple right at base
    if (k < 0.58) {
      const sk = k / 0.58;
      drawAnimeRipple(g, tx, baseY + 2, baseR * 2.9, baseR * 0.76, sk, {
        color: PAL.white,
        accent: PAL.aqua,
        lw: 3.0,
        doubleRing: true,
      });
      drawAnimeSplashCrown(g, tx, baseY + 2, sk, {
        width: baseR * 2.75,
        height: 54,
        fill: PAL.ivory,
        mid: PAL.aqua,
        shade: PAL.teal,
        outline: INK,
        seed: anim.seed,
      });
    }

    // Rising supersonic Mach suction rings climbing rapidly up the funnel
    for (let r = 0; r < 3; r++) {
      const rk = clamp((k - r * 0.14) / 0.58, 0, 1);
      if (rk <= 0 || rk >= 1) continue;
      const u = easeOutCubic(rk);
      const s = spine(u, t);
      const env = Math.sin(rk * Math.PI);
      drawSlipstreamRingHalf(g, s.x, s.y, s.r * 1.18, s.r * 0.32, 0, t * 8 + r, 'front', {
        thick: 11 * env,
        fill: PAL.ivory,
        shade: PAL.aqua,
        rim: PAL.white,
        outline: INK,
        lw: 1.35,
        alpha: env * 0.96,
        glow: true,
      });
    }

    // 7 hero leaping fish silhouettes (incl. golden chime carp!) visibly sucked skyward
    const heroFishCount = 7;
    for (let i = 0; i < heroFishCount; i++) {
      const delay = i * 0.065;
      const fk = clamp((k - delay) / 0.72, 0, 1);
      if (fk <= 0 || fk >= 1) continue;
      const u = easeInCubic(fk * 0.96);
      const side = i % 2 === 0 ? -1 : 1;
      const startX = tx + side * (baseR * (2.8 + (i % 3) * 0.9) + (anim.seed % 19));
      const startY = baseY + 14;
      const s = spine(u, t);
      const swirlA = fk * TAU * 1.65 + i * 1.1;
      const fx = fk < 0.28
        ? lerp(startX, s.x + Math.cos(swirlA) * s.r * 0.9, easeOutCubic(fk / 0.28))
        : s.x + Math.cos(swirlA) * s.r * 0.95;
      const fy = lerp(startY, s.y, Math.pow(fk, 0.85)) + Math.sin(swirlA) * s.r * 0.2;
      const fade = fk > 0.82 ? 1 - (fk - 0.82) / 0.18 : clamp(fk * 7, 0, 1);

      drawFishSilhouette(
        g,
        fx,
        fy,
        24 + (i % 3) * 6,
        -Math.PI * 0.42 + Math.cos(swirlA) * 0.52,
        t * 15 + i * 1.3,
        i % 3 === 0 ? 'gold' : i % 2 === 0 ? 'ivory' : 'aqua',
        fade,
        1
      );
    }

    // Punchy manga SFX calligraphy stamp ('zuza') right off the tornado shoulder
    if (k > 0.1 && k < 0.84) {
      const sk = (k - 0.1) / 0.74;
      const pop = sk < 0.22 ? easeOutBack(sk / 0.22) : 1;
      const fade = sk > 0.78 ? 1 - (sk - 0.78) / 0.22 : 1;
      drawKanjiStamp(g, 'zuza', tx - topR * 0.76, baseY - height * 0.56, {
        scale: 0.76 * pop,
        rot: -0.18 + Math.sin(t * 9) * 0.03,
        fill: PAL.ivory,
        fillEnd: PAL.aqua,
        outline: INK,
        outerOutline: PAL.tealDeep,
        halftone: true,
        alpha: fade * 0.95,
      });
    }

    g.restore();
  }

  // ─── 7. ACTIVE 'wind-double' SEQUENCE ────────────────────────────────────

  function drawWindDoubleSequence(g, W, H, tip, anim, t) {
    const k = clamp(anim.t / anim.dur, 0, 1);
    const tx = anim.xNorm * W;
    const ty = anim.yNorm * H;
    const midX = lerp(tip.x, tx, 0.52);
    const midY = Math.min(tip.y, ty) - clamp(H * 0.12, 42, 78);
    const dirAng = Math.atan2(ty - tip.y, tx - tip.x);

    g.save();

    // 1. Mid-air sonic Mach ring snapping open around the double-cast apex
    if (k < 0.82) {
      const rk = k / 0.82;
      const exp = 0.28 + easeOutCubic(rk) * 1.15;
      const fade = 1 - easeInCubic(clamp((rk - 0.25) / 0.75, 0, 1));
      const tilt = dirAng - Math.PI * 0.5;
      drawSlipstreamRingHalf(g, midX, midY, 54 * exp, 22 * exp, tilt, t * 7, 'back', {
        thick: 9.5 * fade,
        fill: PAL.aqua,
        shade: PAL.teal,
        rim: PAL.ivory,
        outline: INK,
        lw: 1.25,
        alpha: fade * 0.88,
      });
      drawSlipstreamRingHalf(g, midX, midY, 54 * exp, 22 * exp, tilt, t * 7, 'front', {
        thick: 11.5 * fade,
        fill: PAL.ivory,
        shade: PAL.aquaMid,
        rim: PAL.white,
        outline: INK,
        lw: 1.45,
        alpha: fade * 0.96,
        glow: true,
      });
    }

    // 2. Twin feather slash arcs slicing in a dynamic X-crescent
    const s1k = clamp(k / 0.52, 0, 1);
    const s2k = clamp((k - 0.08) / 0.54, 0, 1);
    if (s1k > 0 && s1k < 1) {
      drawAnimeSlash(g, midX, midY, {
        radius: 68,
        angle: -0.42,
        sweep: 1.85,
        thickness: 16,
        progress: s1k,
        coreColor: PAL.white,
        midColor: PAL.aqua,
        edgeColor: PAL.teal,
        inkColor: INK,
      });
    }
    if (s2k > 0 && s2k < 1) {
      drawAnimeSlash(g, midX, midY, {
        radius: 58,
        angle: 0.48,
        sweep: 1.65,
        thickness: 13,
        progress: s2k,
        coreColor: PAL.ivory,
        midColor: PAL.aquaPale,
        edgeColor: PAL.tealDark,
        inkColor: INK,
      });
    }

    // 3. Rapid snap-whip wind ribbon boomerang shooting back to rod tip -> snapping out to water
    const whipPts = [];
    const whipW = [];
    const head = easeOutCubic(clamp(k / 0.45, 0, 1));
    const tail = easeInCubic(clamp((k - 0.22) / 0.78, 0, 1));
    if (head - tail > 0.03) {
      const segN = 16;
      for (let i = 0; i <= segN; i++) {
        const u = lerp(tail, head, i / segN);
        // First half snaps from target back up over mid-air apex to tip; second whips back down
        let px;
        let py;
        if (u < 0.5) {
          const q = u * 2;
          const inv = 1 - q;
          px = inv * inv * tx + 2 * inv * q * (midX - 24) + q * q * tip.x;
          py = inv * inv * ty + 2 * inv * q * (midY - 34) + q * q * tip.y;
        } else {
          const q = (u - 0.5) * 2;
          const inv = 1 - q;
          px = inv * inv * tip.x + 2 * inv * q * (midX + 18) + q * q * tx;
          py = inv * inv * tip.y + 2 * inv * q * (midY + 12) + q * q * ty;
        }
        whipPts.push([px, py]);
        whipW.push(11.5 * Math.pow(Math.sin((i / segN) * Math.PI), 0.65));
      }
      drawTaperedWindRibbon(g, whipPts, whipW, {
        fill: PAL.ivory,
        shade: PAL.aqua,
        rim: PAL.white,
        outline: INK,
        lw: 1.25,
        alpha: 0.94,
        glow: true,
        centerLine: true,
      });
    }

    // 4. Crisp starburst pop & fleeing white feathers around Mach ring apex
    if (k < 0.44) {
      drawStarburst(g, midX, midY, {
        radius: 34,
        spikes: 11,
        rot: anim.seed * 0.7,
        progress: k / 0.44,
        coreColor: PAL.white,
        shadeColor: PAL.aqua,
        accentColor: PAL.gold,
        inkColor: INK,
      });
    }

    // 4 fanned feathers hurtling outward from the Mach break
    for (let i = 0; i < 4; i++) {
      const fk = clamp(k / 0.85, 0, 1);
      const a = dirAng + (i - 1.5) * 0.78 + Math.PI * 0.5;
      const dist = easeOutCubic(fk) * (46 + (i % 2) * 20);
      drawAnimeFeather(
        g,
        midX + Math.cos(a) * dist,
        midY + Math.sin(a) * dist,
        14.5,
        4.6,
        a + Math.sin(t * 7 + i) * 0.28,
        {
          alpha: 1 - easeInCubic(fk),
          fill: PAL.ivory,
          shade: PAL.aqua,
          outline: INK,
          lw: 1.0,
          trail: fk < 0.5,
        }
      );
    }

    // 5. Crisp compact 'shu' whoosh calligraphy stamp
    if (k > 0.05 && k < 0.72) {
      const sk = (k - 0.05) / 0.67;
      const pop = sk < 0.24 ? easeOutBack(sk / 0.24) : 1;
      const fade = sk > 0.74 ? 1 - (sk - 0.74) / 0.26 : 1;
      drawKanjiStamp(g, 'shu', midX + 18, midY - 36, {
        scale: 0.56 * pop,
        rot: -0.14,
        fill: PAL.ivory,
        fillEnd: PAL.teal,
        outline: INK,
        outerOutline: PAL.white,
        alpha: fade * 0.94,
      });
    }

    g.restore();
  }

  // ─── 8. FRONT LAYER ──────────────────────────────────────────────────────

  function drawFront(g, W, H, ctx = {}) {
    const t = ctx.t ?? time;
    const tierCount = ctx.tierCount || 0;
    const sc = ctx.actorScale || 1;
    const waterY = ctx.waterY ?? H * 0.62;
    const tip = getTipPos(ctx);

    g.save();

    // 1. 7pc persistent anime fish tornado vortex
    if (tierCount >= 7) {
      drawFishTornado(g, W, H, waterY, t);
    }

    // 2. Active 'tornado-suck' surge sequences
    for (let i = 0; i < tornadoSucks.length; i++) {
      drawTornadoSuckSequence(g, W, H, waterY, tornadoSucks[i], t);
    }

    // 3. Subtle cast wind-gust arcs near Koma's rod tip
    for (let i = 0; i < castGusts.length; i++) {
      const cg = castGusts[i];
      const k = clamp(cg.t / cg.dur, 0, 1);
      const fade = 1 - easeInCubic(k);
      const r = (28 + easeOutCubic(k) * 44) * sc;
      const pts = [];
      const widths = [];
      for (let j = 0; j <= 10; j++) {
        const q = j / 10;
        const a = lerp(-1.35, 0.95, q);
        pts.push([tip.x + Math.cos(a) * r, tip.y + Math.sin(a) * r * 0.85]);
        widths.push(8.5 * fade * Math.sin(q * Math.PI));
      }
      drawTaperedWindRibbon(g, pts, widths, {
        fill: PAL.ivory,
        shade: PAL.aqua,
        rim: PAL.white,
        outline: INK,
        lw: 1.0,
        alpha: fade * 0.92,
        centerLine: false,
      });
    }

    // 4. Crisp bite gusts over hooked bobbers
    for (let i = 0; i < biteGusts.length; i++) {
      const bg = biteGusts[i];
      const k = clamp(bg.t / bg.dur, 0, 1);
      const px = bg.xNorm * W;
      const py = bg.yNorm * H;
      const fade = 1 - easeInCubic(k);
      drawSlipstreamRingHalf(g, px, py - easeOutCubic(k) * 26, (26 + k * 28) * sc, (10 + k * 9) * sc, 0, t * 5, 'front', {
        thick: 6.5 * fade,
        fill: PAL.ivory,
        shade: PAL.aqua,
        outline: INK,
        lw: 0.95,
        alpha: fade * 0.95,
      });
      if (k < 0.5) {
        drawWindChimeGlint(g, px, py - 18 * sc, 10 * sc * (1 - k), t * 4, 1 - k * 2);
      }
    }

    // 5. Catch feather swirl flurries
    for (let i = 0; i < catchFlurries.length; i++) {
      const cf = catchFlurries[i];
      const k = clamp(cf.t / cf.dur, 0, 1);
      const px = cf.xNorm * W;
      const py = cf.yNorm * H;
      const fade = 1 - easeInCubic(k);
      for (let f = 0; f < 4; f++) {
        const a = cf.seed + f * (TAU / 4) + k * 2.1;
        const r = easeOutCubic(k) * 42 * sc;
        drawAnimeFeather(
          g,
          px + Math.cos(a) * r,
          py - 12 * sc + Math.sin(a) * r * 0.68 - k * 20,
          12 * sc,
          3.8 * sc,
          a + 0.6,
          { alpha: fade, fill: PAL.ivory, shade: PAL.aquaPale, outline: INK, lw: 0.9 }
        );
      }
      if (k < 0.62) {
        drawWindChimeGlint(g, px, py - 24 * sc, 8.5 * sc * Math.sin((k / 0.62) * Math.PI), t * 3, fade);
      }
    }

    // 6. Active 'wind-double' sequences (Mach ring + twin feather slash + whip snap)
    for (let i = 0; i < doubleCasts.length; i++) {
      drawWindDoubleSequence(g, W, H, tip, doubleCasts[i], t);
    }

    // 7. Foreground drifting feather parallax pass (2pc+)
    if (tierCount >= 2) {
      for (let i = 0; i < breezeFeathers.length; i++) {
        const f = breezeFeathers[i];
        if (f.layer !== 'front') continue;
        drawAnimeFeather(g, f.x * W, f.y * H, f.len * 1.15, f.wid * 1.12, f.rot + Math.sin(t * 2.8 + f.ph) * 0.3, {
          scaleY: 0.42 + Math.abs(Math.cos(t * 2.4 + f.ph)) * 0.58,
          alpha: 0.88,
          fill: PAL.white,
          shade: PAL.aquaPale,
          quill: PAL.tealDark,
          outline: INK,
          lw: 1.05,
        });
      }
    }

    g.restore();
  }

  // ─── 9. EVENT HANDLER ────────────────────────────────────────────────────

  function onEvent(eventType, payload = {}, ctx = {}) {
    const W = ctx?.W || 960;
    const H = ctx?.H || 540;
    const sc = ctx?.actorScale || 1;
    const tip = getTipPos(ctx);
    const vfx = ctx?.vfx || null;

    if (eventType === 'cast') {
      wingFlare = Math.max(wingFlare, 0.78);
      pushBounded(castGusts, { t: 0, dur: 0.38, seed: nextSeed() }, MAX_CAST_GUSTS);
      pushBounded(ringPulses, { t: 0, dur: 0.55 }, MAX_RING_PULSES);

      if (vfx) {
        vfx.spawnParticles(tip.x, tip.y, {
          count: 5,
          kind: 'feather',
          color: PAL.ivory,
          accent: PAL.teal,
          speed: 145,
          spread: 0.9,
          dir: -0.25,
          grav: 36,
          size: 4.8,
          life: 0.78,
        });
      }
      return;
    }

    if (eventType === 'bite') {
      const xNorm = clamp(payload?.xNorm ?? payload?.line?.xNorm ?? 0.62, 0.1, 0.95);
      const yNorm = clamp(payload?.yNorm ?? payload?.line?.yNorm ?? 0.72, 0.1, 0.95);
      pushBounded(biteGusts, { xNorm, yNorm, t: 0, dur: 0.42, seed: nextSeed() }, MAX_BITE_GUSTS);

      if (vfx) {
        vfx.spawnRipple(xNorm * W, yNorm * H + 4, {
          rx: 42 * sc,
          ry: 13 * sc,
          dur: 0.68,
          color: PAL.ivory,
          accent: PAL.aqua,
          lw: 2.2,
          doubleRing: true,
        });
        vfx.spawnParticles(xNorm * W, yNorm * H - 6, {
          count: 4,
          kind: 'feather',
          color: PAL.ivory,
          accent: PAL.aqua,
          speed: 120,
          spread: Math.PI * 1.1,
          dir: -Math.PI * 0.5,
          grav: 28,
          size: 4.5,
          life: 0.72,
        });
      }
      return;
    }

    if (eventType === 'catch') {
      const xNorm = clamp(payload?.xNorm ?? payload?.line?.xNorm ?? 0.62, 0.1, 0.95);
      const yNorm = clamp(payload?.yNorm ?? payload?.line?.yNorm ?? 0.72, 0.1, 0.95);
      pushBounded(catchFlurries, { xNorm, yNorm, t: 0, dur: 0.58, seed: nextSeed() }, MAX_CATCH_FLURRIES);

      if (vfx) {
        vfx.spawnKira(xNorm * W, yNorm * H - 14 * sc, {
          count: 3,
          radius: 9.5 * sc,
          color: PAL.goldCore,
          accent: PAL.aqua,
          spread: 24 * sc,
          life: 0.5,
        });
        vfx.spawnParticles(xNorm * W, yNorm * H - 8 * sc, {
          count: 5,
          kind: 'feather',
          color: PAL.ivory,
          accent: PAL.teal,
          speed: 125,
          spread: Math.PI * 1.35,
          dir: -Math.PI * 0.5,
          grav: 36,
          size: 4.9,
          life: 0.8,
        });
      }
      return;
    }

    if (eventType === 'wind-double') {
      const xNorm = clamp(payload?.xNorm ?? payload?.line?.xNorm ?? 0.62, 0.18, 0.92);
      const yNorm = clamp(payload?.yNorm ?? payload?.line?.yNorm ?? 0.72, 0.28, 0.90);
      wingFlare = Math.max(wingFlare, 1.0);
      pushBounded(ringPulses, { t: 0, dur: 0.48 }, MAX_RING_PULSES);
      pushBounded(doubleCasts, {
        xNorm,
        yNorm,
        t: 0,
        dur: DOUBLE_CAST_DUR,
        seed: nextSeed(),
        burstFired: false,
      }, MAX_DOUBLE_CASTS);

      if (vfx) {
        vfx.addCameraShake(3.2);
        vfx.spawnParticles(tip.x, tip.y, {
          count: 6,
          kind: 'spark',
          color: PAL.white,
          accent: PAL.aqua,
          speed: 240,
          spread: 0.75,
          dir: Math.atan2(yNorm * H - tip.y, xNorm * W - tip.x),
          grav: 60,
          size: 4.2,
          life: 0.42,
        });
      }
      return;
    }

    if (eventType === 'tornado-suck') {
      tornadoFlare = 1.0;
      wingFlare = Math.max(wingFlare, 0.65);
      pushBounded(tornadoSucks, {
        t: 0,
        dur: TORNADO_SUCK_DUR,
        seed: nextSeed(),
        splashFired: false,
        exhaleFired: false,
      }, MAX_TORNADO_SUCKS);

      if (vfx) {
        vfx.addCameraShake(2.6);
      }
    }
  }

  return {
    id: 'set08_wind',
    update,
    drawLine,
    drawBobber,
    drawBack,
    drawFront,
    onEvent,
  };
}

export default createSetRenderer;
