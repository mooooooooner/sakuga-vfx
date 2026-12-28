// Set 04: 【潮汐雷鳗】 (Tidal Volt Eel) — Sakuga Anime VFX Renderer
// High-voltage cyan-gold plasma fishing line, Tesla coil bobber aura,
// 2pc rod/dock static arcs, 4pc branching fractal chain lightning across water,
// and 7pc living anime thunderstorm sky + overcharged sky-rending thunderbolt ultimate!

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
  drawAnimeRipple,
  drawFractalLightning,
  drawStarburst,
  drawSpeedLines,
  drawKanjiStamp,
} from '../vfxEngine.js';

// ═══════════════════════════════════════════════════════════════════════════
//  1. PALETTE, LIMITS & COORDINATE HELPERS
// ═══════════════════════════════════════════════════════════════════════════

const PAL = {
  ink: INK,
  core: '#ffffff',
  iceCore: '#e8feff',
  cyan: '#42dcff',
  brightCyan: '#7ef6ff',
  azure: '#1da1f2',
  deepBlue: '#1458c4',
  gold: '#fff066',
  amber: '#ffd23f',
  hotGold: '#fffbe0',
  cloudBackFill: '#3b487a',
  cloudBackShade: '#1d2448',
  cloudFrontFill: '#2c3766',
  cloudFrontShade: '#161b38',
  cloudRim: '#7bd8ff',
  cloudFlashRim: '#e8feff',
  ozoneFill: '#e6fcff',
  ozoneShade: '#69d9ff',
};

const MAX_STORM_BOLTS = 3;
const MAX_WATER_SPARKS = 16;
const MAX_CHAIN_STRIKES = 6;
const MAX_THUNDER_ULTS = 3;
const MAX_OVERCHARGE_MOTES = 48;
const MAX_OZONE_PUFFS = 24;
const MAX_CHARGE_RINGS = 18;
const MAX_ZA_STAMPS = 4;

const _rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));

function _resolveCoord(val, dim, fallbackFrac) {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return val <= 1.5 ? val * dim : val;
  }
  return dim * fallbackFrac;
}

function _quadPoint(x0, y0, cx, cy, x1, y1, u) {
  const inv = 1 - u;
  return {
    x: inv * inv * x0 + 2 * inv * u * cx + u * u * x1,
    y: inv * inv * y0 + 2 * inv * u * cy + u * u * y1,
  };
}

function _quadTangent(x0, y0, cx, cy, x1, y1, u) {
  const dx = 2 * (1 - u) * (cx - x0) + 2 * u * (x1 - cx);
  const dy = 2 * (1 - u) * (cy - y0) + 2 * u * (y1 - cy);
  const len = Math.hypot(dx, dy) || 1;
  return { tx: dx / len, ty: dy / len, nx: -dy / len, ny: dx / len };
}

function _pushBounded(arr, item, maxLen) {
  if (arr.length >= maxLen) arr.shift();
  arr.push(item);
}

// ═══════════════════════════════════════════════════════════════════════════
//  2. BESPOKE ANIME CALLIGRAPHY STAMP: 「ザッ!」 (Cached Offscreen Canvas)
// ═══════════════════════════════════════════════════════════════════════════

let _zaStampCache = null;

function _buildZaPath() {
  if (typeof Path2D === 'undefined') return null;
  const p = new Path2D();

  // 「ザ」 horizontal bar (bold sweeping brush stroke)
  p.moveTo(16, 72);
  p.lineTo(136, 48);
  p.lineTo(138, 66);
  p.lineTo(20, 90);
  p.closePath();

  // 「ザ」 left vertical stub
  p.moveTo(42, 34);
  p.lineTo(62, 30);
  p.lineTo(58, 108);
  p.lineTo(40, 110);
  p.closePath();

  // 「ザ」 right sweeping downward hook leg
  p.moveTo(90, 24);
  p.lineTo(112, 20);
  p.lineTo(108, 86);
  p.quadraticCurveTo(104, 134, 42, 168);
  p.lineTo(32, 154);
  p.quadraticCurveTo(84, 124, 88, 82);
  p.closePath();

  // 「゛」 twin electric dakuten wedges
  p.moveTo(126, 16);
  p.lineTo(142, 12);
  p.lineTo(134, 46);
  p.lineTo(120, 44);
  p.closePath();

  p.moveTo(148, 12);
  p.lineTo(164, 10);
  p.lineTo(154, 44);
  p.lineTo(140, 42);
  p.closePath();

  // 「ッ」 left & middle slanted speed ticks
  p.moveTo(168, 86);
  p.lineTo(184, 80);
  p.lineTo(192, 114);
  p.lineTo(176, 118);
  p.closePath();

  p.moveTo(194, 76);
  p.lineTo(210, 70);
  p.lineTo(216, 106);
  p.lineTo(200, 110);
  p.closePath();

  // 「ッ」 right sweeping tail stroke
  p.moveTo(234, 70);
  p.lineTo(250, 74);
  p.quadraticCurveTo(234, 134, 184, 166);
  p.lineTo(174, 154);
  p.quadraticCurveTo(214, 126, 226, 84);
  p.closePath();

  // 「!」 lightning-notched exclamation shaft
  p.moveTo(276, 12);
  p.lineTo(306, 16);
  p.lineTo(284, 76);
  p.lineTo(298, 78);
  p.lineTo(266, 128);
  p.lineTo(254, 124);
  p.lineTo(272, 82);
  p.lineTo(258, 80);
  p.closePath();

  // 「!」 sharp diamond exclamation dot
  p.moveTo(258, 136);
  p.lineTo(276, 140);
  p.lineTo(268, 164);
  p.lineTo(248, 158);
  p.closePath();

  return p;
}

function _getBakedZaStamp() {
  if (_zaStampCache) return _zaStampCache;
  const path = _buildZaPath();
  if (!path || typeof document === 'undefined') return null;

  const w = 324;
  const h = 184;
  const pad = 28;
  const c = document.createElement('canvas');
  c.width = w + pad * 2;
  c.height = h + pad * 2;
  const ctx = c.getContext('2d');
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 1. Offset chunky comic drop shadow
  ctx.save();
  ctx.translate(pad + 7, pad + 9);
  ctx.strokeStyle = PAL.ink;
  ctx.fillStyle = PAL.ink;
  ctx.globalAlpha = 0.88;
  ctx.lineWidth = 22;
  ctx.stroke(path);
  ctx.fill(path);
  ctx.restore();

  ctx.save();
  ctx.translate(pad, pad);

  // 2. Bold outer indigo anime ink border
  ctx.strokeStyle = PAL.ink;
  ctx.fillStyle = PAL.ink;
  ctx.lineWidth = 24;
  ctx.stroke(path);
  ctx.fill(path);

  // 3. Crisp bright white sticker contour
  ctx.strokeStyle = PAL.core;
  ctx.fillStyle = PAL.core;
  ctx.lineWidth = 12;
  ctx.stroke(path);
  ctx.fill(path);

  // 4. Electric gold-to-cyan interior gradient + specular slash
  ctx.save();
  ctx.clip(path);
  const grad = ctx.createLinearGradient(0, 0, 24, h);
  grad.addColorStop(0, PAL.hotGold);
  grad.addColorStop(0.45, PAL.gold);
  grad.addColorStop(0.75, PAL.cyan);
  grad.addColorStop(1, PAL.azure);
  ctx.fillStyle = grad;
  ctx.fillRect(-10, -10, w + 20, h + 20);

  // Sharp anime top gloss ribbon
  ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.lineTo(w + 10, -12);
  ctx.lineTo(w + 10, h * 0.34);
  ctx.lineTo(-10, h * 0.48);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.restore();

  _zaStampCache = { canvas: c, w, h, pad };
  return _zaStampCache;
}

function _drawZaStamp(g, x, y, scale, rot, alpha) {
  if (alpha <= 0.01 || scale <= 0.01) return;
  const baked = _getBakedZaStamp();
  const baseWidth = 118;
  if (baked) {
    const k0 = (baseWidth / baked.w) * scale;
    const dw = baked.canvas.width * k0;
    const dh = baked.canvas.height * k0;
    g.save();
    g.globalAlpha *= clamp(alpha, 0, 1);
    g.translate(x, y);
    g.rotate(rot);
    g.drawImage(baked.canvas, -dw * 0.5, -dh * 0.5, dw, dh);
    g.restore();
    return;
  }
  // Fallback when document is unavailable
  drawKanjiStamp(g, 'shu', x, y, {
    scale,
    rot,
    fill: PAL.gold,
    fillEnd: PAL.cyan,
    outline: PAL.core,
    outerOutline: PAL.ink,
    alpha,
  });
}

// ═══════════════════════════════════════════════════════════════════════════
//  3. SPECIALIZED VOLT VISUAL PRIMITIVES
// ═══════════════════════════════════════════════════════════════════════════

/** Glowing ionized plasma node with crisp 4-point diamond flare. */
function _drawIonNode(g, x, y, radius, color, coreColor, alpha = 1) {
  if (alpha <= 0.01 || radius <= 0.5) return;
  const baseA = g.globalAlpha * clamp(alpha, 0, 1);

  g.save();
  g.globalCompositeOperation = 'lighter';
  const rg = g.createRadialGradient(x, y, 0, x, y, radius * 2.5);
  rg.addColorStop(0, coreColor);
  rg.addColorStop(0.4, color);
  rg.addColorStop(1, 'rgba(66,220,255,0)');
  g.globalAlpha = 0.72 * baseA;
  g.fillStyle = rg;
  g.beginPath();
  g.arc(x, y, radius * 2.5, 0, TAU);
  g.fill();

  // Sharp 4-point electric needle flare
  const q = radius * 0.24;
  const rLen = radius * 1.9;
  g.globalAlpha = 0.96 * baseA;
  g.fillStyle = coreColor;
  g.beginPath();
  g.moveTo(x, y - rLen);
  g.quadraticCurveTo(x + q, y - q, x + rLen * 0.85, y);
  g.quadraticCurveTo(x + q, y + q, x, y + rLen);
  g.quadraticCurveTo(x - q, y + q, x - rLen * 0.85, y);
  g.quadraticCurveTo(x - q, y - q, x, y - rLen);
  g.closePath();
  g.fill();
  g.restore();
}

/** Shimmering golden-cyan water-charge ring with electric tick arcs on the water plane. */
function _drawWaterChargeRing(g, x, y, rx, ry, progress, time, isGoldHeavy = false) {
  const k = clamp(progress, 0, 1);
  if (k >= 0.995 || rx <= 1) return;
  const exp = 0.25 + easeOutCubic(k) * 0.85;
  const fade = 1 - easeInCubic(clamp((k - 0.25) / 0.75, 0, 1));
  if (fade <= 0.01) return;

  const curRx = rx * exp;
  const curRy = ry * exp;
  const baseA = g.globalAlpha * fade;

  // Base anime water ripple
  drawAnimeRipple(g, x, y, rx * 1.08, ry * 1.08, k, {
    color: isGoldHeavy ? PAL.hotGold : PAL.iceCore,
    accent: isGoldHeavy ? PAL.gold : PAL.cyan,
    lw: isGoldHeavy ? 3.1 : 2.5,
    doubleRing: true,
  });

  // Additive ionized plasma halo ring + orbiting golden-cyan charge arcs
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.lineCap = 'round';

  g.strokeStyle = isGoldHeavy ? PAL.gold : PAL.cyan;
  g.lineWidth = Math.max(1.2, 5.5 * (1 - k * 0.65));
  g.globalAlpha = 0.36 * baseA;
  g.beginPath();
  g.ellipse(x, y, curRx, curRy, 0, 0, TAU);
  g.stroke();

  // Segmented spinning static rim arcs
  const spin = time * (isGoldHeavy ? 5.2 : 3.8);
  for (let i = 0; i < 4; i++) {
    const a0 = spin + (i * TAU) / 4;
    const a1 = a0 + 0.72;
    g.strokeStyle = i % 2 === 0 ? PAL.gold : PAL.brightCyan;
    g.lineWidth = Math.max(1.0, 2.6 * (1 - k * 0.6));
    g.globalAlpha = 0.82 * baseA;
    g.beginPath();
    g.ellipse(x, y, curRx * 0.92, curRy * 0.92, 0, a0, a1);
    g.stroke();
  }

  // Crisp inner white ionized specular shimmer
  g.strokeStyle = PAL.core;
  g.lineWidth = Math.max(0.8, 1.4 * (1 - k * 0.5));
  g.globalAlpha = 0.9 * baseA;
  g.beginPath();
  g.ellipse(x, y, curRx * 0.68, curRy * 0.68, 0, 0.25 - spin * 0.6, 1.85 - spin * 0.6);
  g.stroke();

  g.restore();
}

/** Radiating golden-white Faraday static cage dome on the water surface (7pc Ultimate). */
function _drawStaticCage(g, cx, cy, maxRx, domeH, progress, time, seed) {
  const k = clamp(progress, 0, 1);
  if (k <= 0.005 || k >= 0.995) return;

  const grow = easeOutBack(clamp(k / 0.22, 0, 1));
  const spread = 0.45 + easeOutCubic(k) * 0.68;
  const fade = k > 0.62 ? 1 - easeInCubic((k - 0.62) / 0.38) : 1;
  if (fade <= 0.01) return;

  const rx = maxRx * spread;
  const ry = rx * 0.34;
  const h = domeH * clamp(grow, 0.1, 1.12) * (1 - k * 0.18);
  const step15 = Math.floor(time * 15);
  const baseA = g.globalAlpha * fade;

  g.save();
  g.globalAlpha = baseA;

  // 1. Ionized water-surface plasma pool inside cage base
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.translate(cx, cy);
  g.scale(1, ry / Math.max(1, rx));
  const rg = g.createRadialGradient(0, 0, rx * 0.06, 0, 0, rx * 1.15);
  rg.addColorStop(0, 'rgba(255, 255, 240, 0.72)');
  rg.addColorStop(0.38, 'rgba(255, 240, 102, 0.44)');
  rg.addColorStop(0.72, 'rgba(66, 220, 255, 0.28)');
  rg.addColorStop(1, 'rgba(66, 220, 255, 0)');
  g.fillStyle = rg;
  g.beginPath();
  g.arc(0, 0, rx * 1.15, 0, TAU);
  g.fill();
  g.restore();

  // 2. Concentric golden-white equatorial cage bands (base + mid-elevation)
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let b = 0; b < 3; b++) {
    const frac = b / 3;
    const brx = rx * Math.cos(frac * Math.PI * 0.44);
    const bry = ry * Math.cos(frac * Math.PI * 0.44);
    const by = cy - Math.sin(frac * Math.PI * 0.48) * h;
    g.strokeStyle = b === 0 ? PAL.gold : b === 1 ? PAL.core : PAL.brightCyan;
    g.lineWidth = Math.max(1.1, (3.2 - b * 0.7) * fade);
    g.globalAlpha = (0.78 - b * 0.14) * baseA;
    g.beginPath();
    g.ellipse(cx, by, brx, bry, 0, 0, TAU);
    g.stroke();
  }
  g.restore();

  // 3. Meridian fractal lightning ribs arching from water rim to dome apex
  const ribCount = 6;
  const apexX = cx + Math.sin(time * 24) * 3;
  const apexY = cy - h;
  for (let i = 0; i < ribCount; i++) {
    const ang = (i / ribCount) * TAU + time * 1.15;
    const px = cx + Math.cos(ang) * rx;
    const py = cy + Math.sin(ang) * ry;
    // Shoulder waypoint gives curved Faraday dome silhouette
    const shX = cx + Math.cos(ang) * rx * 0.68;
    const shY = cy + Math.sin(ang) * ry * 0.62 - h * 0.68;
    const isGold = i % 2 === 0;
    const ribSeed = seed * 29 + step15 * 13 + i * 7;

    drawFractalLightning(g, px, py, shX, shY, {
      seed: ribSeed,
      depth: 2,
      jagged: 0.18,
      branches: 0,
      coreColor: PAL.core,
      glowColor: isGold ? PAL.gold : PAL.cyan,
      width: (isGold ? 2.4 : 1.9) * fade,
      alpha: 0.92 * fade,
    });
    drawFractalLightning(g, shX, shY, apexX, apexY, {
      seed: ribSeed + 101,
      depth: 2,
      jagged: 0.18,
      branches: i % 3 === 0 ? 1 : 0,
      coreColor: PAL.core,
      glowColor: isGold ? PAL.gold : PAL.brightCyan,
      width: (isGold ? 2.2 : 1.7) * fade,
      alpha: 0.88 * fade,
    });
  }

  // 4. Water-skimming lateral ground arcs darting outside the cage base
  for (let j = 0; j < 4; j++) {
    const a = (j / 4) * TAU + hash2(step15 + j * 5.3, seed) * 1.1;
    const sx = cx + Math.cos(a) * rx * 0.85;
    const sy = cy + Math.sin(a) * ry * 0.85;
    const ex = cx + Math.cos(a) * rx * 1.38;
    const ey = cy + Math.sin(a) * ry * 1.38;
    drawFractalLightning(g, sx, sy, ex, ey, {
      seed: seed * 17 + step15 * 23 + j * 11,
      depth: 2,
      jagged: 0.22,
      branches: 1,
      coreColor: PAL.hotGold,
      glowColor: j % 2 === 0 ? PAL.cyan : PAL.gold,
      width: 1.8 * fade,
      alpha: 0.78 * fade,
    });
  }

  // Blazing apex ionization crown
  _drawIonNode(g, apexX, apexY, 9 * fade, PAL.gold, PAL.core, 0.95 * fade);

  g.restore();
}

/** Custom stage-confined Electric-Cyan Sakuga Impact Frame (7pc Ultimate climax). */
function _drawVoltImpactFrame(g, W, H, cx, cy, k, time) {
  if (k <= 0 || k >= 1) return;
  const inv = 1 - k;
  g.save();

  if (k < 0.42) {
    // Beat A: High-contrast electric cyan & white blinding flash + deep indigo ink speedlines
    g.fillStyle = '#d6feff';
    g.globalAlpha = 0.62 * (1 - k * 0.45);
    g.fillRect(0, 0, W, H);

    g.save();
    g.globalCompositeOperation = 'lighter';
    const rg = g.createRadialGradient(cx, cy, 8, cx, cy, Math.max(W, H) * 0.65);
    rg.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    rg.addColorStop(0.32, 'rgba(66, 220, 255, 0.65)');
    rg.addColorStop(0.75, 'rgba(29, 161, 242, 0.2)');
    rg.addColorStop(1, 'rgba(29, 161, 242, 0)');
    g.fillStyle = rg;
    g.fillRect(0, 0, W, H);
    g.restore();

    drawSpeedLines(g, W, H, {
      cx,
      cy,
      innerR: Math.min(W, H) * 0.24,
      count: 54,
      color: PAL.ink,
      alpha: 0.85,
      time: time * 2.4,
      thickness: 6.2,
    });
  } else {
    // Beat B: Stark midnight-indigo silhouette invert beat + electric cyan/gold needle lines
    const sub = (k - 0.42) / 0.58;
    g.fillStyle = '#0c1842';
    g.globalAlpha = 0.52 * (1 - sub);
    g.fillRect(0, 0, W, H);

    drawSpeedLines(g, W, H, {
      cx,
      cy,
      innerR: Math.min(W, H) * 0.28,
      count: 52,
      color: sub < 0.45 ? PAL.cyan : PAL.gold,
      alpha: 0.88 * (1 - sub),
      time: time * 2.8,
      thickness: 5.4,
    });
  }

  // Crisp cyan-gold impact frame border flash
  g.strokeStyle = k < 0.5 ? PAL.cyan : PAL.gold;
  g.lineWidth = 10 * inv;
  g.globalAlpha = 0.65 * inv;
  g.strokeRect(0, 0, W, H);

  g.restore();
}

// ═══════════════════════════════════════════════════════════════════════════
//  4. SET 04 RENDERER FACTORY
// ═══════════════════════════════════════════════════════════════════════════

export function createSetRenderer() {
  let _time = 0;
  let _seedSeq = 17;
  let _lastW = 960;
  let _lastH = 540;
  let _lastWaterY = 540 * 0.62;
  let _lastTierCount = 0;

  // Periodic ambient storm timers (7pc)
  let _stormBoltTimer = 1.6;
  let _sheetFlashTimer = 0.9;
  let _skyFlashAlpha = 0;
  let _waterSparkTimer = 0.12;
  let _ultImpactCd = 0;

  // Fixed cel-shaded storm cloud banks (layer 0 = far anvil, layer 1 = foreground shelf)
  const _clouds = [
    // Far anvil thunderheads (6)
    { xNorm: 0.06, yNorm: 0.04, rScale: 0.135, layer: 0, speed: 0.008, lobes: 7, seed: 11, flash: 0 },
    { xNorm: 0.24, yNorm: 0.025, rScale: 0.155, layer: 0, speed: 0.007, lobes: 8, seed: 23, flash: 0 },
    { xNorm: 0.44, yNorm: 0.045, rScale: 0.165, layer: 0, speed: 0.009, lobes: 7, seed: 37, flash: 0 },
    { xNorm: 0.65, yNorm: 0.03, rScale: 0.15, layer: 0, speed: 0.0075, lobes: 8, seed: 53, flash: 0 },
    { xNorm: 0.84, yNorm: 0.04, rScale: 0.16, layer: 0, speed: 0.0085, lobes: 7, seed: 71, flash: 0 },
    { xNorm: 1.02, yNorm: 0.035, rScale: 0.14, layer: 0, speed: 0.008, lobes: 7, seed: 89, flash: 0 },
    // Front brooding cumulus shelf (5)
    { xNorm: 0.14, yNorm: 0.085, rScale: 0.115, layer: 1, speed: 0.013, lobes: 6, seed: 103, flash: 0 },
    { xNorm: 0.36, yNorm: 0.092, rScale: 0.125, layer: 1, speed: 0.012, lobes: 6, seed: 127, flash: 0 },
    { xNorm: 0.58, yNorm: 0.082, rScale: 0.13, layer: 1, speed: 0.014, lobes: 7, seed: 149, flash: 0 },
    { xNorm: 0.78, yNorm: 0.095, rScale: 0.12, layer: 1, speed: 0.0125, lobes: 6, seed: 173, flash: 0 },
    { xNorm: 0.96, yNorm: 0.086, rScale: 0.11, layer: 1, speed: 0.0135, lobes: 6, seed: 197, flash: 0 },
  ];

  // Fixed diagonal electric rain streak pool (42 streaks)
  const _rain = Array.from({ length: 42 }, (_, i) => ({
    x: hash2(i * 3.1, 7.7),
    y: hash2(i * 9.3, 2.1),
    speed: 0.78 + hash2(i * 5.7, 13.3) * 0.55,
    len: 16 + hash2(i * 11.1, 4.9) * 22,
    bright: i % 4 === 0,
    phase: hash2(i, 19.7) * TAU,
  }));

  // Bounded dynamic VFX pools
  const _stormBolts = [];     // Distant 7pc ambient cloud-to-water lightning strikes
  const _waterSparks = [];    // 2pc+ dancing static sparks over water
  const _chainStrikes = [];   // 4pc multi-hop branching fractal chain lightning
  const _thunderUlts = [];    // 7pc sky-rending thunderbolt ultimates
  const _overchargeMotes = []; // Ascending golden overcharge motes
  const _ozonePuffs = [];     // Rising cel-shaded ionized ozone clouds
  const _chargeRings = [];    // Shimmering golden-cyan water-charge rings
  const _zaStamps = [];       // Spring-popping custom 「ザッ!」 calligraphy stamps

  const nextSeed = () => {
    _seedSeq = (_seedSeq % 9967) + 1;
    return _seedSeq;
  };

  function spawnOzoneCluster(x, y, count = 3, scale = 1, goldTint = false) {
    for (let i = 0; i < count; i++) {
      _pushBounded(_ozonePuffs, {
        x: x + _rnd(-18, 18) * scale,
        y: y - _rnd(2, 12) * scale,
        vx: _rnd(-20, 20) * scale,
        vy: _rnd(-42, -20) * scale,
        radius: _rnd(9, 15) * scale,
        fill: goldTint && i === 0 ? '#fffbe6' : PAL.ozoneFill,
        shade: goldTint && i === 0 ? '#ffe580' : PAL.ozoneShade,
        rim: PAL.core,
        lobes: 4 + (i % 2),
        seed: nextSeed(),
        t: 0,
        dur: _rnd(0.55, 0.85),
        alpha: 0.72,
      }, MAX_OZONE_PUFFS);
    }
  }

  function spawnChargeRing(x, y, rx = 46, isGoldHeavy = false, dur = 0.72) {
    _pushBounded(_chargeRings, {
      x,
      y,
      rx,
      ry: rx * 0.34,
      isGoldHeavy,
      t: 0,
      dur,
    }, MAX_CHARGE_RINGS);
  }

  function spawnOverchargeMotes(x, y, count = 16, spreadX = 90) {
    for (let i = 0; i < count; i++) {
      _pushBounded(_overchargeMotes, {
        x: x + _rnd(-spreadX, spreadX),
        y: y + _rnd(-16, 12),
        vx: _rnd(-24, 24),
        vy: _rnd(-135, -52),
        size: _rnd(3.2, 6.8),
        swayAmp: _rnd(16, 44),
        swayFreq: _rnd(3.2, 6.5),
        phase: _rnd(TAU),
        isGold: i % 4 !== 0,
        t: 0,
        dur: _rnd(0.9, 1.55),
      }, MAX_OVERCHARGE_MOTES);
    }
  }

  function spawnZaStamp(x, y, scale = 0.92, rot = -0.16, life = 0.85, word = 'za') {
    _pushBounded(_zaStamps, {
      word,
      x,
      y,
      scale,
      rot,
      sx: 0.15,
      sv: 7.2,
      t: 0,
      dur: life,
    }, MAX_ZA_STAMPS);
  }

  function triggerCloudFlash(nearXNorm, strength = 1) {
    _skyFlashAlpha = Math.max(_skyFlashAlpha, 0.32 * strength);
    for (let i = 0; i < _clouds.length; i++) {
      const c = _clouds[i];
      const dist = Math.abs(c.xNorm - nearXNorm);
      if (dist < 0.34) {
        c.flash = Math.max(c.flash, clamp((1 - dist / 0.34) * strength, 0.25, 1));
      }
    }
  }

  function spawnAmbientStormBolt(W, H, waterY) {
    const xNorm = _rnd(0.42, 0.93);
    const tx = xNorm * W;
    const ty = waterY + _rnd(6, Math.max(24, (H - waterY) * 0.28));
    const topX = tx + _rnd(-48, 48);
    const topY = H * _rnd(0.06, 0.13);

    triggerCloudFlash(xNorm, 0.95);
    _pushBounded(_stormBolts, {
      x0: topX,
      y0: topY,
      x1: tx,
      y1: ty,
      t: 0,
      dur: 0.62,
      strikeAt: 0.11,
      struck: false,
      seed: nextSeed(),
    }, MAX_STORM_BOLTS);
  }

  function launchChainLightning(payload, ctx) {
    const W = ctx?.W || _lastW;
    const H = ctx?.H || _lastH;
    const waterY = _resolveCoord(ctx?.waterY, H, 0.62);
    const tierCount = ctx?.tierCount ?? _lastTierCount;
    const vfx = ctx?.vfx || null;

    const xNorm = clamp(payload?.xNorm ?? 0.6, 0.32, 0.92);
    const yNorm = clamp(payload?.yNorm ?? 0.72, 0.56, 0.9);
    const x0 = xNorm * W;
    const y0 = Math.max(waterY + 12, yNorm * H);

    // Ensure 2–3 vibrant water bounce targets after the initial bobber strike
    const rawJumps = Number(payload?.jumps) || 2;
    const hopCount = clamp(Math.max(2, rawJumps), 2, 3);
    const nodes = [{ x: x0, y: y0, triggered: false, activateAt: 0.07, isMain: true }];

    let curX = x0;
    let curY = y0;
    const minWaterX = W * 0.36;
    const maxWaterX = W * 0.93;
    const minWaterY = waterY + 16;
    const maxWaterY = H * 0.89;
    // Choose initial sweep direction with room to bounce across water
    let dir = curX > W * 0.72 ? -1 : 1;

    for (let h = 0; h < hopCount; h++) {
      let stepX = dir * _rnd(W * 0.085, W * 0.145);
      let nx = curX + stepX;
      if (nx > maxWaterX || nx < minWaterX) {
        dir = -dir;
        stepX = dir * _rnd(W * 0.085, W * 0.14);
        nx = clamp(curX + stepX, minWaterX, maxWaterX);
      }
      const ny = clamp(
        curY + (h % 2 === 0 ? -1 : 1) * _rnd(16, 38) + _rnd(-10, 10),
        minWaterY,
        maxWaterY
      );
      nodes.push({
        x: nx,
        y: ny,
        triggered: false,
        activateAt: 0.07 + (h + 1) * 0.085,
        isMain: false,
      });
      curX = nx;
      curY = ny;
    }

    const isOvercharged = tierCount >= 7;
    triggerCloudFlash(xNorm, isOvercharged ? 1.0 : 0.75);

    _pushBounded(_chainStrikes, {
      skyX: x0 + _rnd(-34, 34),
      skyY: 0,
      nodes,
      isOvercharged,
      t: 0,
      dur: isOvercharged ? 1.05 : 0.9,
      seed: nextSeed(),
    }, MAX_CHAIN_STRIKES);

    // At 7pc+, intensify chain-lightning with overcharged thunderbolt spectacle (rate-limited for crisp readability)
    if (isOvercharged) {
      spawnOverchargeMotes(x0, y0, 12, 85);
      if (_ultImpactCd <= 0) {
        launchThunderUltimate({ xNorm, yNorm, fromChain: true }, ctx);
        _ultImpactCd = 2.6;
      } else {
        // Quick crackling static cage accent + 「ザッ!」 stamp even while impact frame is on cooldown
        spawnChargeRing(x0, y0, 74, true, 0.8);
        spawnZaStamp(
          clamp(x0 + (x0 > W * 0.65 ? -68 : 68), 84, W - 84),
          clamp(y0 - 74, 62, H - 80),
          0.84,
          _rnd(-0.2, -0.08),
          0.75
        );
        if (vfx) vfx.addCameraShake(6);
      }
    }
  }

  function launchThunderUltimate(payload, ctx) {
    const W = ctx?.W || _lastW;
    const H = ctx?.H || _lastH;
    const waterY = _resolveCoord(ctx?.waterY, H, 0.62);

    const xNorm = clamp(payload?.xNorm ?? 0.62, 0.34, 0.9);
    const yNorm = clamp(payload?.yNorm ?? 0.72, 0.56, 0.88);
    const tx = xNorm * W;
    const ty = Math.max(waterY + 14, yNorm * H);
    const fromChain = !!payload?.fromChain;

    triggerCloudFlash(xNorm, 1.0);

    _pushBounded(_thunderUlts, {
      tx,
      ty,
      skyX: tx + _rnd(-26, 26),
      t: 0,
      dur: 1.55,
      climaxAt: 0.16,
      climaxTriggered: false,
      fromChain,
      seed: nextSeed(),
    }, MAX_THUNDER_ULTS);
  }

  // ─── Renderer Contract Methods ───────────────────────────────────────────

  return {
    id: 'set04_volt',

    update(dt, ctx) {
      const safeDt = clamp(Number(dt) || 0, 0, 0.05);
      _time += safeDt;

      const W = ctx?.W || _lastW;
      const H = ctx?.H || _lastH;
      const waterY = _resolveCoord(ctx?.waterY, H, 0.62);
      const tierCount = ctx?.tierCount || 0;
      const lines = ctx?.lines || [];
      const vfx = ctx?.vfx || null;

      _lastW = W;
      _lastH = H;
      _lastWaterY = waterY;
      _lastTierCount = tierCount;

      if (_ultImpactCd > 0) _ultImpactCd = Math.max(0, _ultImpactCd - safeDt);
      if (_skyFlashAlpha > 0) _skyFlashAlpha = Math.max(0, _skyFlashAlpha - safeDt * 1.9);

      // 1. Step 7pc living thunderstorm atmosphere (clouds, rain, sheet lightning, distant strikes)
      if (tierCount >= 7) {
        for (let i = 0; i < _clouds.length; i++) {
          const c = _clouds[i];
          c.xNorm += c.speed * safeDt;
          if (c.xNorm > 1.16) c.xNorm -= 1.32;
          if (c.flash > 0) c.flash = Math.max(0, c.flash - safeDt * 2.4);
        }

        // Diagonal electric rain streaks
        for (let i = 0; i < _rain.length; i++) {
          const r = _rain[i];
          r.y += r.speed * safeDt;
          r.x -= r.speed * 0.3 * safeDt;
          if (r.y > 0.96) {
            r.y = _rnd(-0.08, 0.02);
            r.x = _rnd(0.05, 1.25);
          }
          if (r.x < -0.05) r.x += 1.2;
        }

        // Internal sheet-lightning pulse inside brooding thunderheads
        _sheetFlashTimer -= safeDt;
        if (_sheetFlashTimer <= 0) {
          _sheetFlashTimer = _rnd(1.1, 2.7);
          const pick = _clouds[Math.floor(Math.random() * _clouds.length)];
          if (pick) {
            pick.flash = _rnd(0.65, 1.0);
            _skyFlashAlpha = Math.max(_skyFlashAlpha, 0.14);
          }
        }

        // Periodic distant cloud-to-water lightning strike
        _stormBoltTimer -= safeDt;
        if (_stormBoltTimer <= 0) {
          _stormBoltTimer = _rnd(2.6, 4.8);
          spawnAmbientStormBolt(W, H, waterY);
        }
      }

      // 2. Step distant ambient storm bolts
      let wIdx = 0;
      for (let i = 0; i < _stormBolts.length; i++) {
        const b = _stormBolts[i];
        b.t += safeDt;
        if (!b.struck && b.t >= b.strikeAt) {
          b.struck = true;
          triggerCloudFlash(b.x1 / Math.max(1, W), 0.85);
          spawnChargeRing(b.x1, b.y1, 44, false, 0.72);
          spawnOzoneCluster(b.x1, b.y1, 3, 0.9, false);
          if (vfx) {
            vfx.spawnRipple(b.x1, b.y1 + 2, {
              rx: 42,
              ry: 13,
              dur: 0.75,
              color: PAL.iceCore,
              accent: PAL.cyan,
              lw: 2.2,
            });
            vfx.spawnParticles(b.x1, b.y1, {
              count: 6,
              kind: 'spark',
              color: PAL.core,
              accent: PAL.cyan,
              speed: 170,
              spread: Math.PI,
              dir: -Math.PI * 0.5,
              grav: 240,
              size: 3.4,
              life: 0.36,
            });
          }
        }
        if (b.t < b.dur) _stormBolts[wIdx++] = b;
      }
      _stormBolts.length = wIdx;

      // 3. Step 2pc+ dancing static sparks over water near active lines
      if (tierCount >= 2) {
        _waterSparkTimer -= safeDt;
        if (_waterSparkTimer <= 0) {
          _waterSparkTimer = tierCount >= 7 ? _rnd(0.08, 0.18) : _rnd(0.16, 0.32);
          const activeLine = lines.find((l) => l && l.phase !== 'idle');
          const baseX = activeLine ? activeLine.xNorm * W : W * _rnd(0.42, 0.78);
          const baseY = activeLine ? activeLine.yNorm * H : waterY + _rnd(16, (H - waterY) * 0.45);
          const sx = clamp(baseX + _rnd(-110, 110), W * 0.26, W * 0.94);
          const sy = clamp(baseY + _rnd(-24, 34), waterY + 6, H * 0.92);
          _pushBounded(_waterSparks, {
            x0: sx,
            y0: sy,
            x1: sx + _rnd(-26, 26),
            y1: sy - _rnd(8, 22),
            isGold: tierCount >= 4 && Math.random() < (tierCount >= 7 ? 0.45 : 0.22),
            seed: nextSeed(),
            t: 0,
            dur: _rnd(0.18, 0.34),
          }, MAX_WATER_SPARKS);
        }
      }

      wIdx = 0;
      for (let i = 0; i < _waterSparks.length; i++) {
        const s = _waterSparks[i];
        s.t += safeDt;
        if (s.t < s.dur) _waterSparks[wIdx++] = s;
      }
      _waterSparks.length = wIdx;

      // 4. Step 4pc multi-hop branching chain lightning events
      wIdx = 0;
      for (let i = 0; i < _chainStrikes.length; i++) {
        const ch = _chainStrikes[i];
        ch.t += safeDt;

        for (let n = 0; n < ch.nodes.length; n++) {
          const node = ch.nodes[n];
          if (!node.triggered && ch.t >= node.activateAt) {
            node.triggered = true;
            const isMain = node.isMain;
            const sc = isMain ? 1.0 : Math.max(0.68, 0.9 - n * 0.1);
            spawnChargeRing(node.x, node.y, 56 * sc, ch.isOvercharged || !isMain, 0.74);
            spawnOzoneCluster(node.x, node.y, isMain ? 3 : 2, sc, ch.isOvercharged);
            if (vfx) {
              vfx.spawnParticles(node.x, node.y, {
                count: isMain ? 12 : 8,
                kind: 'spark',
                color: PAL.core,
                accent: isMain ? PAL.cyan : PAL.gold,
                speed: isMain ? 245 : 195,
                spread: Math.PI * 1.25,
                dir: -Math.PI * 0.5,
                grav: 250,
                size: isMain ? 4.4 : 3.6,
                life: 0.42,
              });
              vfx.spawnKira(node.x, node.y - 12 * sc, {
                count: isMain ? 3 : 2,
                radius: 10 * sc,
                color: PAL.hotGold,
                accent: PAL.cyan,
                spread: 26 * sc,
                life: 0.48,
              });
              if (isMain) {
                vfx.spawnWaterSplash(node.x, node.y, {
                  scale: 0.85,
                  tier: 2,
                  color: PAL.cyan,
                  foamColor: PAL.iceCore,
                  droplets: 8,
                  mist: false,
                });
                vfx.addCameraShake(ch.isOvercharged ? 8 : 5);
              } else {
                vfx.spawnRipple(node.x, node.y + 2, {
                  rx: 38 * sc,
                  ry: 12 * sc,
                  dur: 0.65,
                  color: PAL.hotGold,
                  accent: PAL.cyan,
                  lw: 2.2,
                });
              }
            }
          }
        }

        if (ch.t < ch.dur) _chainStrikes[wIdx++] = ch;
      }
      _chainStrikes.length = wIdx;

      // 5. Step 7pc Overcharged Sky-Rending Thunderbolt Ultimates
      wIdx = 0;
      for (let i = 0; i < _thunderUlts.length; i++) {
        const u = _thunderUlts[i];
        u.t += safeDt;
        if (!u.climaxTriggered && u.t >= u.climaxAt) {
          u.climaxTriggered = true;
          triggerCloudFlash(u.tx / Math.max(1, W), 1.0);
          spawnChargeRing(u.tx, u.ty, 108, true, 0.95);
          spawnChargeRing(u.tx, u.ty, 68, false, 0.72);
          spawnOzoneCluster(u.tx, u.ty, 5, 1.25, true);
          spawnOverchargeMotes(u.tx, u.ty, 22, 118);

          const stampSide = u.tx > W * 0.62 ? -1 : 1;
          const sx = clamp(u.tx + stampSide * 86, 92, W - 92);
          const sy = clamp(u.ty - 98, 72, H - 88);

          if (u.fromChain) {
            // Razor-crisp 「ザッ!」 electric calligraphy on overcharged chain strikes
            spawnZaStamp(sx, sy, 1.08, -0.15, 0.92);
          } else {
            // Massive 「ドン!」 + companion crackling 「ザッ!」 on full thunder-strike ultimate
            if (vfx) {
              vfx.spawnKanji('don', sx, sy, {
                scale: 1.08,
                rot: -0.14,
                fill: PAL.gold,
                fillEnd: PAL.cyan,
                outline: PAL.core,
                outerOutline: PAL.ink,
                halftone: true,
                life: 1.05,
              });
            } else {
              spawnZaStamp(sx, sy, 1.08, -0.14, 1.05, 'don');
            }
            spawnZaStamp(
              clamp(u.tx - stampSide * 74, 80, W - 80),
              clamp(u.ty - 52, 66, H - 72),
              0.78,
              0.12,
              0.82
            );
          }

          if (vfx) {
            vfx.addCameraShake(14);
            vfx.spawnWaterSplash(u.tx, u.ty, {
              scale: 1.22,
              tier: 3,
              color: PAL.cyan,
              foamColor: PAL.hotGold,
              droplets: 14,
              mist: false,
            });
            vfx.spawnParticles(u.tx, u.ty, {
              count: 18,
              kind: 'spark',
              color: PAL.hotGold,
              accent: PAL.cyan,
              speed: 310,
              spread: Math.PI * 1.4,
              dir: -Math.PI * 0.5,
              grav: 210,
              size: 5.2,
              life: 0.56,
            });
            vfx.spawnKira(u.tx, u.ty - 24, {
              count: 5,
              radius: 13,
              color: PAL.gold,
              accent: PAL.cyan,
              spread: 56,
              life: 0.65,
            });
          }
        }
        if (u.t < u.dur) _thunderUlts[wIdx++] = u;
      }
      _thunderUlts.length = wIdx;

      // 6. Step ascending golden overcharge motes
      wIdx = 0;
      for (let i = 0; i < _overchargeMotes.length; i++) {
        const m = _overchargeMotes[i];
        m.t += safeDt;
        m.x += (m.vx + Math.sin(m.t * m.swayFreq + m.phase) * m.swayAmp) * safeDt;
        m.y += m.vy * safeDt;
        m.vy *= Math.pow(0.985, safeDt * 60);
        if (m.t < m.dur) _overchargeMotes[wIdx++] = m;
      }
      _overchargeMotes.length = wIdx;

      // 7. Step rising ozone mist puffs
      wIdx = 0;
      for (let i = 0; i < _ozonePuffs.length; i++) {
        const p = _ozonePuffs[i];
        p.t += safeDt;
        p.x += p.vx * safeDt;
        p.y += p.vy * safeDt;
        p.vx *= Math.pow(0.95, safeDt * 60);
        p.vy *= Math.pow(0.96, safeDt * 60);
        if (p.t < p.dur) _ozonePuffs[wIdx++] = p;
      }
      _ozonePuffs.length = wIdx;

      // 8. Step shimmering water-charge rings
      wIdx = 0;
      for (let i = 0; i < _chargeRings.length; i++) {
        const r = _chargeRings[i];
        r.t += safeDt;
        if (r.t < r.dur) _chargeRings[wIdx++] = r;
      }
      _chargeRings.length = wIdx;

      // 9. Step spring-animated 「ザッ!」 calligraphy stamps
      wIdx = 0;
      for (let i = 0; i < _zaStamps.length; i++) {
        const st = _zaStamps[i];
        st.t += safeDt;
        const steps = Math.max(1, Math.ceil(safeDt / 0.008));
        const h = safeDt / steps;
        for (let s = 0; s < steps; s++) {
          st.sv += (-540 * (st.sx - 1) - 18 * st.sv) * h;
          st.sx += st.sv * h;
        }
        if (st.t < st.dur) _zaStamps[wIdx++] = st;
      }
      _zaStamps.length = wIdx;
    },

    // ─── 1. Custom Fishing Line Shader (15fps Anime Crackling Plasma Conduit) ─

    drawLine(g, x0, y0, x1, y1, opts = {}) {
      const {
        t = _time,
        tension = 0,
        phase = 'waiting',
        slot = 0,
        castFrac = 1,
      } = opts;

      const dist = Math.hypot(x1 - x0, y1 - y0);
      if (dist < 2) return;

      const isBiting = phase === 'biting' || phase === 'reeling';
      const isCasting = phase === 'casting';
      const effTension = clamp(
        isBiting ? Math.max(tension, 0.88) : isCasting ? Math.max(tension, 0.55) : tension,
        0,
        1
      );

      // Quantized 15fps ("on-twos") anime electric crackle clock & 10fps gold counter-clock
      const tick15 = Math.floor(t * 15);
      const tick10 = Math.floor(t * 10);
      const baseSeed = tick15 * 37 + slot * 131 + 19;

      // Natural slack catenary droop that snaps razor-taut under bite tension
      const cx = (x0 + x1) * 0.5;
      const straightMidY = (y0 + y1) * 0.5;
      const slackMidY = Math.max(y0, y1) * 0.5 + (y0 + y1) * 0.25 + 24;
      const cy = isCasting
        ? straightMidY - Math.sin(clamp(castFrac, 0, 1) * Math.PI) * 26
        : lerp(slackMidY, straightMidY + 2, easeOutCubic(effTension));
      const mid = _quadPoint(x0, y0, cx, cy, x1, y1, 0.5);

      g.save();
      g.lineCap = 'round';
      g.lineJoin = 'round';

      // Layer A: Luminous magnetic containment sheath hugging the catenary spine
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = isBiting ? PAL.gold : PAL.cyan;
      g.lineWidth = 7.5 + effTension * 4.5;
      g.globalAlpha = 0.22 + effTension * 0.14;
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo(cx, cy, x1, y1);
      g.stroke();

      g.strokeStyle = PAL.azure;
      g.lineWidth = 3.2 + effTension * 1.4;
      g.globalAlpha = 0.52;
      g.stroke();
      g.restore();

      // Layer B: Primary 15fps high-voltage cyan-white plasma conduit (2 catenary-fitted fractal spans)
      const jag = lerp(0.11, 0.22, effTension);
      const mainWidth = lerp(2.1, 3.3, effTension);
      const mainBranches = isBiting ? 2 : 1;

      drawFractalLightning(g, x0, y0, mid.x, mid.y, {
        seed: baseSeed,
        depth: 3,
        jagged: jag,
        branches: mainBranches,
        coreColor: PAL.core,
        glowColor: PAL.cyan,
        width: mainWidth,
        alpha: 0.96,
      });
      drawFractalLightning(g, mid.x, mid.y, x1, y1, {
        seed: baseSeed + 53,
        depth: 3,
        jagged: jag,
        branches: mainBranches,
        coreColor: PAL.core,
        glowColor: PAL.cyan,
        width: mainWidth,
        alpha: 0.96,
      });

      // Layer C: Counter-oscillating golden plasma filament intertwining around the cyan conduit
      const goldPhase = Math.sin(t * 9 + slot * 2.1);
      const midTan = _quadTangent(x0, y0, cx, cy, x1, y1, 0.5);
      const goldShift = (5 + effTension * 6) * goldPhase;
      const gMidX = mid.x + midTan.nx * goldShift;
      const gMidY = mid.y + midTan.ny * goldShift;
      const goldSeed = tick10 * 41 + slot * 79 + 7;

      drawFractalLightning(g, x0, y0, gMidX, gMidY, {
        seed: goldSeed,
        depth: 2,
        jagged: jag * 1.15,
        branches: isBiting ? 1 : 0,
        coreColor: PAL.hotGold,
        glowColor: PAL.gold,
        width: lerp(1.25, 2.3, effTension),
        alpha: lerp(0.68, 0.98, effTension),
      });
      drawFractalLightning(g, gMidX, gMidY, x1, y1, {
        seed: goldSeed + 29,
        depth: 2,
        jagged: jag * 1.15,
        branches: isBiting ? 1 : 0,
        coreColor: PAL.hotGold,
        glowColor: PAL.gold,
        width: lerp(1.25, 2.3, effTension),
        alpha: lerp(0.68, 0.98, effTension),
      });

      // Layer D: Traveling ionized core nodes streaming from rod tip down into the water
      const nodeCount = isBiting ? 4 : 3;
      const travelSpeed = isBiting ? 2.1 : isCasting ? 2.6 : 0.78;
      for (let i = 0; i < nodeCount; i++) {
        const u = ((t * travelSpeed + i / nodeCount + slot * 0.37) % 1);
        const pt = _quadPoint(x0, y0, cx, cy, x1, y1, u);
        const env = Math.sin(u * Math.PI);
        const r = (2.6 + env * 2.6 + effTension * 1.8);
        const useGold = isBiting || i % 2 === 1;
        _drawIonNode(
          g,
          pt.x,
          pt.y,
          r,
          useGold ? PAL.gold : PAL.cyan,
          PAL.core,
          0.75 + env * 0.25
        );
      }

      // Layer E: Tiny escaping blue-white electric arcs snapping off the line into air (15fps)
      const escapeCount = isBiting ? 3 : 2;
      for (let i = 0; i < escapeCount; i++) {
        const hU = hash2(tick15 * 0.73 + i * 5.9, slot * 11.3 + 4.1);
        const u = 0.16 + hU * 0.68;
        const pt = _quadPoint(x0, y0, cx, cy, x1, y1, u);
        const tan = _quadTangent(x0, y0, cx, cy, x1, y1, u);
        const side = hash2(tick15 + i * 3.7, 17.1) > 0.5 ? 1 : -1;
        const arcLen = (14 + hash2(i * 8.3, tick15 * 1.9) * 18) * (1 + effTension * 0.45);
        const drift = (hash2(tick15 * 2.3, i * 6.1) - 0.5) * 16;
        const ex = pt.x + tan.nx * side * arcLen + tan.tx * drift;
        const ey = pt.y + tan.ny * side * arcLen + tan.ty * drift;

        drawFractalLightning(g, pt.x, pt.y, ex, ey, {
          seed: baseSeed + 211 + i * 19,
          depth: 2,
          jagged: 0.28,
          branches: 1,
          coreColor: PAL.core,
          glowColor: i === 0 && isBiting ? PAL.gold : PAL.brightCyan,
          width: 1.15 + effTension * 0.45,
          alpha: 0.76,
        });
      }

      // Layer F: Rod-tip contact discharge spark node
      _drawIonNode(
        g,
        x0,
        y0,
        isBiting ? 6.2 : 3.8,
        isBiting ? PAL.gold : PAL.cyan,
        PAL.core,
        isBiting ? 0.95 : 0.72
      );

      g.restore();
    },

    // ─── 2. Custom Bobber Aura (Tesla Coil Ionized Plasma Field) ───────────

    drawBobber(g, x, y, opts = {}) {
      const {
        t = _time,
        phase = 'waiting',
        waitProgress = 0,
        slot = 0,
      } = opts;

      if (phase === 'idle' || phase === 'casting') return;
      const isBiting = phase === 'biting' || phase === 'reeling';
      const charge = clamp(isBiting ? 1 : waitProgress, 0, 1);
      const tick15 = Math.floor(t * 15);
      const waterPlaneY = y + 7;

      g.save();

      // 1. Ionized underwater cyan-gold plasma glow pool
      g.save();
      g.globalCompositeOperation = 'lighter';
      const glowRx = 30 + charge * 14 + Math.sin(t * 8 + slot) * 3;
      const glowRy = glowRx * 0.38;
      g.translate(x, waterPlaneY);
      g.scale(1, glowRy / glowRx);
      const rg = g.createRadialGradient(0, 0, 2, 0, 0, glowRx);
      rg.addColorStop(0, isBiting ? 'rgba(255, 251, 224, 0.72)' : 'rgba(232, 254, 255, 0.56)');
      rg.addColorStop(0.42, isBiting ? 'rgba(255, 240, 102, 0.48)' : 'rgba(66, 220, 255, 0.42)');
      rg.addColorStop(1, 'rgba(29, 161, 242, 0)');
      g.fillStyle = rg;
      g.beginPath();
      g.arc(0, 0, glowRx, 0, TAU);
      g.fill();
      g.restore();

      // 2. Staggered glowing cyan electro-ripples radiating across water surface
      const rippleRate = isBiting ? 1.55 : 0.72 + charge * 0.35;
      for (let i = 0; i < 2; i++) {
        const prog = ((t * rippleRate + i * 0.5 + slot * 0.27) % 1);
        drawAnimeRipple(g, x, waterPlaneY, 34 + charge * 16, 12 + charge * 5, prog, {
          color: isBiting ? PAL.hotGold : PAL.iceCore,
          accent: isBiting ? PAL.gold : PAL.cyan,
          lw: isBiting ? 2.6 : 2.0,
          doubleRing: i === 0,
        });
      }

      // 3. Rotating Tesla coil equatorial field rings (counter-spinning electromagnetic halos)
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.lineCap = 'round';
      const ringRx = 22 + charge * 5;
      const ringRy = 8.5 + charge * 2;
      const spinA = t * (isBiting ? 6.5 : 3.2) + slot * 1.4;

      for (let i = 0; i < 3; i++) {
        const a0 = spinA + (i * TAU) / 3;
        const a1 = a0 + 0.85;
        g.strokeStyle = i === 0 && isBiting ? PAL.gold : PAL.cyan;
        g.lineWidth = isBiting ? 2.4 : 1.7;
        g.globalAlpha = 0.72;
        g.beginPath();
        g.ellipse(x, y - 2, ringRx, ringRy, 0.18, a0, a1);
        g.stroke();

        // Bright pinpoint leading spark on each rotating coil arc
        const lx = x + Math.cos(a1) * ringRx * Math.cos(0.18) - Math.sin(a1) * ringRy * Math.sin(0.18);
        const ly = (y - 2) + Math.cos(a1) * ringRx * Math.sin(0.18) + Math.sin(a1) * ringRy * Math.cos(0.18);
        g.fillStyle = PAL.core;
        g.globalAlpha = 0.95;
        g.beginPath();
        g.arc(lx, ly, isBiting ? 2.2 : 1.5, 0, TAU);
        g.fill();
      }

      // Counter-tilted secondary golden-cyan containment ring
      g.strokeStyle = isBiting ? PAL.gold : PAL.brightCyan;
      g.lineWidth = 1.3;
      g.globalAlpha = 0.55;
      for (let i = 0; i < 2; i++) {
        const a0 = -spinA * 1.25 + i * Math.PI;
        g.beginPath();
        g.ellipse(x, y - 4, ringRx * 0.84, ringRy * 1.15, -0.32, a0, a0 + 1.05);
        g.stroke();
      }
      g.restore();

      // 4. Water-skimming electric charge arcs snapping from bobber to surface (15fps)
      const arcCount = isBiting ? 3 : 2;
      for (let i = 0; i < arcCount; i++) {
        const ang = (i / arcCount) * TAU + tick15 * 0.65 + slot * 2.3;
        const rimX = x + Math.cos(ang) * 10;
        const rimY = y - 5 + Math.sin(ang) * 5;
        const surfDist = 18 + hash2(tick15 * 1.7 + i * 9.1, slot + 3.3) * (14 + charge * 10);
        const sx = x + Math.cos(ang) * surfDist;
        const sy = waterPlaneY + Math.sin(ang) * surfDist * 0.34;

        drawFractalLightning(g, rimX, rimY, sx, sy, {
          seed: tick15 * 29 + i * 17 + slot * 67,
          depth: 2,
          jagged: 0.25,
          branches: isBiting ? 1 : 0,
          coreColor: PAL.core,
          glowColor: isBiting && i === 0 ? PAL.gold : PAL.cyan,
          width: isBiting ? 1.85 : 1.3,
          alpha: isBiting ? 0.92 : 0.74,
        });
      }

      // 5. Tiny crackling blue-white perimeter sparks popping around the bobber
      const sparkN = isBiting ? 5 : 3;
      for (let i = 0; i < sparkN; i++) {
        const h0 = hash2(tick15 * 2.1 + i * 7.3, slot * 5.1 + 1.7);
        const h1 = hash2(i * 11.7, tick15 * 1.3 + 8.9);
        const ang = h0 * TAU;
        const rad = 16 + h1 * (12 + charge * 8);
        const px = x + Math.cos(ang) * rad;
        const py = y - 3 + Math.sin(ang) * rad * 0.62;
        const sz = (isBiting ? 3.2 : 2.3) * (0.65 + h0 * 0.55);

        g.save();
        g.translate(px, py);
        g.rotate(ang);
        g.fillStyle = i === 0 && isBiting ? PAL.gold : PAL.brightCyan;
        g.beginPath();
        g.moveTo(sz * 1.5, 0);
        g.lineTo(0, -sz * 0.52);
        g.lineTo(-sz * 1.5, 0);
        g.lineTo(0, sz * 0.52);
        g.closePath();
        g.fill();
        g.fillStyle = PAL.core;
        g.beginPath();
        g.arc(0, 0, sz * 0.35, 0, TAU);
        g.fill();
        g.restore();
      }

      g.restore();

      // Return false so stageCanvas keeps the equipped bobber sprite visible!
      return false;
    },

    // ─── 3. Back Layer: 2pc+ Dock/Rod Static Aura & 7pc+ Living Thunderstorm ─

    drawBack(g, W, H, ctx = {}) {
      const t = ctx.t ?? _time;
      const tierCount = ctx.tierCount ?? _lastTierCount;
      const waterY = _resolveCoord(ctx.waterY, H, 0.62);
      const dockX = _resolveCoord(ctx.dockX, W, 0.23);
      const dockY = _resolveCoord(ctx.dockY, H, 0.60);
      const sc = ctx.actorScale || clamp(W / 760, 0.78, 1.26);
      const mainTip = ctx.mainTip || null;
      const tick15 = Math.floor(t * 15);

      g.save();

      // ═══════════════════════════════════════════════════════════════════
      //  7pc+ (雷暴狂潮领域): Living Anime Thunderstorm Sky Atmosphere!
      // ═══════════════════════════════════════════════════════════════════
      if (tierCount >= 7) {
        // 1. Brooding twilight storm sky atmospheric veil + sheet-lightning pulse
        const skyH = Math.min(H * 0.52, waterY * 0.88);
        const veilGrad = g.createLinearGradient(0, 0, 0, skyH);
        veilGrad.addColorStop(0, 'rgba(18, 25, 62, 0.58)');
        veilGrad.addColorStop(0.5, 'rgba(28, 42, 92, 0.26)');
        veilGrad.addColorStop(1, 'rgba(28, 42, 92, 0)');
        g.fillStyle = veilGrad;
        g.fillRect(0, 0, W, skyH);

        if (_skyFlashAlpha > 0.01) {
          g.save();
          g.globalCompositeOperation = 'lighter';
          const flashGrad = g.createLinearGradient(0, 0, 0, skyH);
          flashGrad.addColorStop(0, `rgba(126, 246, 255, ${_skyFlashAlpha * 0.72})`);
          flashGrad.addColorStop(0.55, `rgba(66, 220, 255, ${_skyFlashAlpha * 0.34})`);
          flashGrad.addColorStop(1, 'rgba(66, 220, 255, 0)');
          g.fillStyle = flashGrad;
          g.fillRect(0, 0, W, skyH);
          g.restore();
        }

        // 2. Back anvil thunderclouds
        for (let i = 0; i < _clouds.length; i++) {
          const c = _clouds[i];
          if (c.layer !== 0) continue;
          const cx = c.xNorm * W;
          const cy = c.yNorm * H;
          const r = c.rScale * Math.min(W, H * 1.55);
          const lit = c.flash > 0.12;
          drawCelCloud(g, cx, cy, r, {
            fill: lit ? '#5974b8' : PAL.cloudBackFill,
            shade: lit ? '#2d3f75' : PAL.cloudBackShade,
            rim: lit ? PAL.cloudFlashRim : PAL.cloudRim,
            outline: PAL.ink,
            lw: 2.2,
            lobes: c.lobes,
            seed: c.seed,
            alpha: 0.92,
          });
        }

        // 3. Internal sheet-lightning illumination pulses & cloud-to-cloud veins
        for (let i = 0; i < _clouds.length; i++) {
          const c = _clouds[i];
          if (c.flash <= 0.04) continue;
          const cx = c.xNorm * W;
          const cy = c.yNorm * H + 12;
          const r = c.rScale * Math.min(W, H * 1.55) * 1.45;
          // Double-beat Sakuga lightning flicker envelope
          const flick = c.flash * (0.72 + 0.28 * Math.sin(t * 58 + c.seed));

          g.save();
          g.globalCompositeOperation = 'lighter';
          const rg = g.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
          rg.addColorStop(0, `rgba(232, 254, 255, ${0.72 * flick})`);
          rg.addColorStop(0.45, `rgba(66, 220, 255, ${0.42 * flick})`);
          rg.addColorStop(1, 'rgba(29, 161, 242, 0)');
          g.fillStyle = rg;
          g.beginPath();
          g.arc(cx, cy, r, 0, TAU);
          g.fill();
          g.restore();

          // Internal jagged sheet-lightning vein threading through thunderheads
          if (c.flash > 0.36) {
            drawFractalLightning(
              g,
              cx - r * 0.55,
              cy - r * 0.15,
              cx + r * 0.58,
              cy + r * 0.1,
              {
                seed: tick15 * 19 + c.seed,
                depth: 3,
                jagged: 0.24,
                branches: 2,
                coreColor: PAL.core,
                glowColor: PAL.brightCyan,
                width: 2.2 * flick,
                alpha: 0.78 * flick,
              }
            );
          }
        }

        // 4. Periodic distant ambient cloud-to-water lightning bolts
        for (let i = 0; i < _stormBolts.length; i++) {
          const b = _stormBolts[i];
          const k = clamp(b.t / b.dur, 0, 1);

          if (b.t < b.strikeAt) {
            // Anticipation stepped leader descending from storm cloud belly
            const leadFrac = easeInCubic(b.t / b.strikeAt);
            const lx = lerp(b.x0, b.x1, leadFrac * 0.72);
            const ly = lerp(b.y0, b.y1, leadFrac * 0.72);
            drawFractalLightning(g, b.x0, b.y0, lx, ly, {
              seed: b.seed + tick15 * 11,
              depth: 3,
              jagged: 0.25,
              branches: 2,
              coreColor: PAL.iceCore,
              glowColor: PAL.cyan,
              width: 1.8,
              alpha: 0.72,
            });
          } else {
            // Full cloud-to-water strike with water reflection & ionization glow
            const sk = clamp((b.t - b.strikeAt) / (b.dur - b.strikeAt), 0, 1);
            const env = sk < 0.22
              ? 1
              : (1 - easeInCubic((sk - 0.22) / 0.78)) * (0.8 + 0.2 * Math.sin(t * 62 + b.seed));
            const boltSeed = b.seed + tick15 * 29;

            // Shimmering vertical water reflection pillar beneath strike point
            g.save();
            g.globalCompositeOperation = 'lighter';
            const refGrad = g.createLinearGradient(b.x1, b.y1, b.x1, Math.min(H, b.y1 + 65));
            refGrad.addColorStop(0, `rgba(232, 254, 255, ${0.65 * env})`);
            refGrad.addColorStop(0.45, `rgba(66, 220, 255, ${0.35 * env})`);
            refGrad.addColorStop(1, 'rgba(66, 220, 255, 0)');
            g.fillStyle = refGrad;
            g.fillRect(b.x1 - 14, b.y1, 28, 65);
            g.restore();

            drawFractalLightning(g, b.x0, b.y0, b.x1, b.y1, {
              seed: boltSeed,
              depth: 4,
              jagged: 0.24,
              branches: 3,
              coreColor: PAL.core,
              glowColor: PAL.cyan,
              width: 3.9 * (0.45 + env * 0.55),
              alpha: env,
            });

            // Inner golden overcharge filament
            drawFractalLightning(g, b.x0, b.y0, b.x1, b.y1, {
              seed: boltSeed + 71,
              depth: 3,
              jagged: 0.2,
              branches: 1,
              coreColor: PAL.hotGold,
              glowColor: PAL.gold,
              width: 1.9 * env,
              alpha: 0.78 * env,
            });

            // Crisp horizon contact flash starburst on strike
            if (sk < 0.42) {
              drawStarburst(g, b.x1, b.y1 - 3, {
                radius: 26,
                spikes: 11,
                rot: b.seed * 0.9,
                progress: sk / 0.42,
                coreColor: PAL.core,
                shadeColor: PAL.brightCyan,
                accentColor: PAL.gold,
                inkColor: PAL.ink,
              });
            }
          }
        }

        // 5. Foreground brooding cumulus shelf (masks bolt top origin cleanly!)
        for (let i = 0; i < _clouds.length; i++) {
          const c = _clouds[i];
          if (c.layer !== 1) continue;
          const cx = c.xNorm * W;
          const cy = c.yNorm * H;
          const r = c.rScale * Math.min(W, H * 1.55);
          const lit = c.flash > 0.14;
          drawCelCloud(g, cx, cy, r, {
            fill: lit ? '#4f6aad' : PAL.cloudFrontFill,
            shade: lit ? '#253568' : PAL.cloudFrontShade,
            rim: lit ? PAL.cloudFlashRim : PAL.cloudRim,
            outline: PAL.ink,
            lw: 2.4,
            lobes: c.lobes,
            seed: c.seed,
            alpha: 0.96,
          });
        }

        // 6. Diagonal electric rain streaks catching cyan storm light
        g.save();
        g.lineCap = 'round';
        for (let i = 0; i < _rain.length; i++) {
          const r = _rain[i];
          const rx = r.x * W;
          const ry = r.y * H;
          const shimmer = 0.5 + 0.5 * Math.sin(t * 7 + r.phase);
          const dx = -r.len * 0.3;
          const dy = r.len;

          if (r.bright) {
            g.strokeStyle = PAL.brightCyan;
            g.lineWidth = 1.6;
            g.globalAlpha = 0.24 + shimmer * 0.34 + _skyFlashAlpha * 0.35;
          } else {
            g.strokeStyle = '#b4ecff';
            g.lineWidth = 1.05;
            g.globalAlpha = 0.15 + shimmer * 0.18 + _skyFlashAlpha * 0.2;
          }
          g.beginPath();
          g.moveTo(rx, ry);
          g.lineTo(rx + dx, ry + dy);
          g.stroke();
        }
        g.restore();

        // 7. Distant charged waterline electro-shimmer
        g.save();
        g.globalCompositeOperation = 'lighter';
        const shimGrad = g.createLinearGradient(W * 0.28, waterY, W, waterY);
        shimGrad.addColorStop(0, 'rgba(66, 220, 255, 0)');
        shimGrad.addColorStop(0.35, `rgba(66, 220, 255, ${0.18 + _skyFlashAlpha * 0.25})`);
        shimGrad.addColorStop(0.7, `rgba(255, 240, 102, ${0.16 + _skyFlashAlpha * 0.22})`);
        shimGrad.addColorStop(1, 'rgba(66, 220, 255, 0)');
        g.fillStyle = shimGrad;
        g.fillRect(W * 0.28, waterY - 2, W * 0.72, 7);
        g.restore();
      }

      // ═══════════════════════════════════════════════════════════════════
      //  2pc+ (高压鱼线): Dock Piling Static Aura, Rod Charge & Water Sparks
      // ═══════════════════════════════════════════════════════════════════
      if (tierCount >= 2) {
        const isHighTier = tierCount >= 7;

        // A. Subtle pulsing electrostatic ground field around Koma's dock footing & battery creel
        g.save();
        g.globalCompositeOperation = 'lighter';
        const auraPulse = 0.85 + 0.15 * Math.sin(t * 7.5);
        const auraRx = 52 * sc * auraPulse;
        const auraRy = 14 * sc * auraPulse;
        g.translate(dockX - 8 * sc, dockY + 2 * sc);
        g.scale(1, auraRy / auraRx);
        const dg = g.createRadialGradient(0, 0, 4, 0, 0, auraRx);
        dg.addColorStop(0, isHighTier ? 'rgba(255, 240, 102, 0.34)' : 'rgba(66, 220, 255, 0.28)');
        dg.addColorStop(0.55, 'rgba(29, 161, 242, 0.16)');
        dg.addColorStop(1, 'rgba(29, 161, 242, 0)');
        g.fillStyle = dg;
        g.beginPath();
        g.arc(0, 0, auraRx, 0, TAU);
        g.fill();
        g.restore();

        // B. Crackling static arcs jumping around dock pilings / waterline & battery creel
        for (let p = 0; p < 2; p++) {
          const phaseGate = hash2(tick15 * 0.61 + p * 7.7, 3.1);
          if (phaseGate < 0.36) continue;
          const px0 = dockX + (p === 0 ? 22 : -44) * sc;
          const py0 = dockY + (p === 0 ? 8 : -16) * sc;
          const px1 = px0 + (hash2(tick15 + p * 11, 5.3) - 0.5) * 36 * sc;
          const py1 = py0 + (p === 0 ? 18 : -16) * sc + (hash2(p, tick15 * 2.1) - 0.5) * 14 * sc;

          drawFractalLightning(g, px0, py0, px1, py1, {
            seed: tick15 * 23 + p * 47,
            depth: 2,
            jagged: 0.24,
            branches: 1,
            coreColor: PAL.core,
            glowColor: isHighTier && p === 1 ? PAL.gold : PAL.cyan,
            width: 1.35 * sc,
            alpha: 0.72,
          });
        }

        // C. Static charge tendrils coursing along Koma's Tesla rod toward mainTip
        if (mainTip && typeof mainTip.tipX === 'number') {
          const pawX = dockX + 14 * sc;
          const pawY = dockY - 22 * sc;
          const rodPulse = hash2(tick15 * 0.89, 19.3);
          if (rodPulse > 0.25) {
            drawFractalLightning(g, pawX, pawY, mainTip.tipX, mainTip.tipY, {
              seed: tick15 * 31 + 9,
              depth: 2,
              jagged: 0.16,
              branches: 1,
              coreColor: PAL.iceCore,
              glowColor: isHighTier ? PAL.gold : PAL.cyan,
              width: 1.45,
              alpha: 0.65,
            });
          }
          _drawIonNode(
            g,
            mainTip.tipX,
            mainTip.tipY,
            (isHighTier ? 5.2 : 3.6) * (0.85 + 0.15 * Math.sin(t * 16)),
            isHighTier ? PAL.gold : PAL.cyan,
            PAL.core,
            0.78
          );
        }

        // D. Dancing cyan-gold static sparks skipping over the water surface
        for (let i = 0; i < _waterSparks.length; i++) {
          const s = _waterSparks[i];
          const k = clamp(s.t / s.dur, 0, 1);
          const fade = Math.sin(k * Math.PI);
          if (fade <= 0.05) continue;

          drawFractalLightning(g, s.x0, s.y0, s.x1, s.y1, {
            seed: s.seed + Math.floor(s.t * 15) * 13,
            depth: 2,
            jagged: 0.26,
            branches: 0,
            coreColor: PAL.core,
            glowColor: s.isGold ? PAL.gold : PAL.brightCyan,
            width: 1.35 * fade,
            alpha: 0.85 * fade,
          });

          // Tiny water contact glint
          g.save();
          g.globalCompositeOperation = 'lighter';
          g.fillStyle = s.isGold ? PAL.gold : PAL.cyan;
          g.globalAlpha = 0.65 * fade;
          g.beginPath();
          g.ellipse(s.x0, s.y0 + 1, 6 * fade, 2.2 * fade, 0, 0, TAU);
          g.fill();
          g.restore();
        }
      }

      // E. Shimmering water-charge rings (drawn cleanly on the water layer)
      for (let i = 0; i < _chargeRings.length; i++) {
        const r = _chargeRings[i];
        _drawWaterChargeRing(g, r.x, r.y, r.rx, r.ry, r.t / r.dur, t, r.isGoldHeavy);
      }

      g.restore();
    },

    // ─── 4. Front Layer: 4pc Chain Lightning & 7pc Overcharged Thunderbolt ─

    drawFront(g, W, H, ctx = {}) {
      const t = ctx.t ?? _time;
      const tick15 = Math.floor(t * 15);

      g.save();

      // 1. Rising cel-shaded ozone mist puffs (soft volumetric backdrop behind bolts)
      for (let i = 0; i < _ozonePuffs.length; i++) {
        const p = _ozonePuffs[i];
        const k = clamp(p.t / p.dur, 0, 1);
        const grow = easeOutBack(clamp(p.t / 0.16, 0, 1));
        const die = 1 - easeInCubic(clamp((k - 0.48) / 0.52, 0, 1));
        const r = p.radius * grow * die;
        if (r > 1.0) {
          drawCelCloud(g, p.x, p.y, r, {
            fill: p.fill,
            shade: p.shade,
            rim: p.rim,
            outline: PAL.ink,
            lw: Math.max(1.1, 1.8 * die),
            lobes: p.lobes,
            seed: p.seed,
            alpha: p.alpha * die,
          });
        }
      }

      // 2. 4pc Multi-Hop Branching Fractal Chain Lightning!
      for (let i = 0; i < _chainStrikes.length; i++) {
        const ch = _chainStrikes[i];
        const k = clamp(ch.t / ch.dur, 0, 1);
        const n0 = ch.nodes[0];

        // Beat 0: Anticipation charge ring & leader on bobber before crash
        if (ch.t < n0.activateAt) {
          const ak = clamp(ch.t / n0.activateAt, 0, 1);
          const leadY = lerp(ch.skyY, n0.y, easeInCubic(ak));
          const leadX = lerp(ch.skyX, n0.x, easeInCubic(ak));
          drawFractalLightning(g, ch.skyX, ch.skyY, leadX, leadY, {
            seed: ch.seed + tick15 * 17,
            depth: 3,
            jagged: 0.24,
            branches: 2,
            coreColor: PAL.core,
            glowColor: PAL.cyan,
            width: 2.2,
            alpha: 0.85,
          });
          _drawIonNode(g, n0.x, n0.y, 12 * (1 - ak * 0.4), PAL.gold, PAL.core, 0.9);
          continue;
        }

        // Beat 1: Sky-to-water main thunderbolt crashing onto bobber (Node 0)
        const mainAge = ch.t - n0.activateAt;
        const mainDur = ch.dur - n0.activateAt;
        const mk = clamp(mainAge / mainDur, 0, 1);
        const mainEnv = mk < 0.25
          ? 1
          : (1 - easeInCubic((mk - 0.25) / 0.75)) * (0.84 + 0.16 * Math.sin(t * 64 + ch.seed));

        if (mainEnv > 0.02) {
          const mainSeed = ch.seed + tick15 * 31;
          // Primary branching cyan sky bolt
          drawFractalLightning(g, ch.skyX, ch.skyY, n0.x, n0.y, {
            seed: mainSeed,
            depth: 4,
            jagged: 0.23,
            branches: 3,
            coreColor: PAL.core,
            glowColor: PAL.cyan,
            width: (ch.isOvercharged ? 6.0 : 4.8) * (0.45 + mainEnv * 0.55),
            alpha: mainEnv,
          });
          // Twin golden overcharge core filament
          drawFractalLightning(g, ch.skyX, ch.skyY, n0.x, n0.y, {
            seed: mainSeed + 67,
            depth: 3,
            jagged: 0.19,
            branches: ch.isOvercharged ? 2 : 1,
            coreColor: PAL.hotGold,
            glowColor: PAL.gold,
            width: (ch.isOvercharged ? 3.2 : 2.3) * mainEnv,
            alpha: 0.88 * mainEnv,
          });
        }

        // Electric starburst flare at each activated bounce node
        for (let n = 0; n < ch.nodes.length; n++) {
          const node = ch.nodes[n];
          if (ch.t < node.activateAt) continue;
          const nk = clamp((ch.t - node.activateAt) / 0.36, 0, 1);
          if (nk < 1) {
            drawStarburst(g, node.x, node.y - 4, {
              radius: (node.isMain ? 44 : 33) * (ch.isOvercharged ? 1.15 : 1),
              spikes: node.isMain ? 13 : 11,
              rot: ch.seed + n * 1.3,
              progress: nk,
              coreColor: PAL.core,
              shadeColor: node.isMain ? PAL.brightCyan : PAL.gold,
              accentColor: node.isMain ? PAL.gold : PAL.cyan,
              inkColor: PAL.ink,
            });
          }
        }

        // Beat 2: Multi-hop dynamic water-to-water branching fractal arcs!
        for (let h = 0; h < ch.nodes.length - 1; h++) {
          const a = ch.nodes[h];
          const b = ch.nodes[h + 1];
          if (ch.t < b.activateAt) continue;

          const hopAge = ch.t - b.activateAt;
          const hopDur = Math.max(0.28, ch.dur - b.activateAt);
          const hk = clamp(hopAge / hopDur, 0, 1);
          const hopEnv = hk < 0.26
            ? 1
            : (1 - easeInCubic((hk - 0.26) / 0.74)) * (0.82 + 0.18 * Math.sin(t * 56 + h * 4));
          if (hopEnv <= 0.02) continue;

          // Elevated mid-arc apex so lightning leaps heroically over the water surface
          const span = Math.hypot(b.x - a.x, b.y - a.y);
          const lift = clamp(span * 0.28, 22, 54);
          const apexX = (a.x + b.x) * 0.5;
          const apexY = Math.min(a.y, b.y) - lift;
          const hopSeed = ch.seed + tick15 * 29 + h * 97;

          // Dimmed water-surface reflection glow mirroring the leaping arc
          g.save();
          g.globalCompositeOperation = 'lighter';
          g.strokeStyle = PAL.cyan;
          g.lineWidth = 6 * hopEnv;
          g.globalAlpha = 0.2 * hopEnv;
          g.beginPath();
          g.moveTo(a.x, a.y + 4);
          g.quadraticCurveTo(apexX, Math.max(a.y, b.y) + lift * 0.35, b.x, b.y + 4);
          g.stroke();
          g.restore();

          // Cyan primary fractal leap (A -> Apex -> B)
          const wHop = (ch.isOvercharged ? 4.2 : 3.4) * (0.45 + hopEnv * 0.55);
          drawFractalLightning(g, a.x, a.y, apexX, apexY, {
            seed: hopSeed,
            depth: 3,
            jagged: 0.22,
            branches: 2,
            coreColor: PAL.core,
            glowColor: PAL.cyan,
            width: wHop,
            alpha: hopEnv,
          });
          drawFractalLightning(g, apexX, apexY, b.x, b.y, {
            seed: hopSeed + 41,
            depth: 3,
            jagged: 0.22,
            branches: 2,
            coreColor: PAL.core,
            glowColor: PAL.cyan,
            width: wHop,
            alpha: hopEnv,
          });

          // Golden-white inner high-voltage arc
          drawFractalLightning(g, a.x, a.y, apexX, apexY, {
            seed: hopSeed + 109,
            depth: 2,
            jagged: 0.18,
            branches: 0,
            coreColor: PAL.hotGold,
            glowColor: PAL.gold,
            width: wHop * 0.52,
            alpha: 0.85 * hopEnv,
          });
          drawFractalLightning(g, apexX, apexY, b.x, b.y, {
            seed: hopSeed + 151,
            depth: 2,
            jagged: 0.18,
            branches: 1,
            coreColor: PAL.hotGold,
            glowColor: PAL.gold,
            width: wHop * 0.52,
            alpha: 0.85 * hopEnv,
          });

          // Ionized node flare on bounce target
          _drawIonNode(g, b.x, b.y, 7.5 * hopEnv, PAL.gold, PAL.core, 0.9 * hopEnv);
        }

        // Subtle lingering electric crackle at bobber center during aftermath
        if (k > 0.55) {
          const af = 1 - (k - 0.55) / 0.45;
          _drawIonNode(g, n0.x, n0.y, 6 * af, PAL.cyan, PAL.core, 0.7 * af);
        }
      }

      // 3. 7pc Overcharged Sky-Rending Thunderbolt Ultimate!
      for (let i = 0; i < _thunderUlts.length; i++) {
        const u = _thunderUlts[i];

        // Beat 1: Anticipation — condensing cyan-gold charge reticle & sky leader
        if (u.t < u.climaxAt) {
          const ak = clamp(u.t / u.climaxAt, 0, 1);
          const inv = 1 - ak;

          // Contracting electric targeting ring on water
          g.save();
          g.globalCompositeOperation = 'lighter';
          const rx = 24 + inv * 96;
          g.strokeStyle = PAL.gold;
          g.lineWidth = 3.2;
          g.globalAlpha = 0.85 * ak;
          g.beginPath();
          g.ellipse(u.tx, u.ty, rx, rx * 0.35, 0, 0, TAU);
          g.stroke();

          g.strokeStyle = PAL.cyan;
          g.lineWidth = 2;
          g.beginPath();
          g.ellipse(u.tx, u.ty, rx * 0.62, rx * 0.22, 0, 0, TAU);
          g.stroke();
          g.restore();

          // Descending jagged stepped leader tearing from storm zenith
          const ly = lerp(0, u.ty, easeInCubic(ak));
          const lx = lerp(u.skyX, u.tx, easeInCubic(ak));
          drawFractalLightning(g, u.skyX, 0, lx, ly, {
            seed: u.seed + tick15 * 23,
            depth: 4,
            jagged: 0.25,
            branches: 3,
            coreColor: PAL.core,
            glowColor: PAL.cyan,
            width: 3.2,
            alpha: 0.9,
          });

          // Subtle pulling cyan speed lines during anticipation
          drawSpeedLines(g, W, H, {
            cx: u.tx,
            cy: u.ty,
            innerR: Math.min(W, H) * (0.44 - ak * 0.14),
            count: 28,
            color: PAL.cyan,
            alpha: 0.28 * ak,
            time: t,
            thickness: 3.4,
          });
          continue;
        }

        // Beat 2 & 3: Climax Thunderbolt + Radiating Golden-White Static Cage!
        const postT = u.t - u.climaxAt;
        const postDur = u.dur - u.climaxAt;
        const pk = clamp(postT / postDur, 0, 1);

        // Radiating golden-white Faraday static cage on the water
        const cageK = clamp(postT / 0.95, 0, 1);
        if (cageK < 1) {
          _drawStaticCage(
            g,
            u.tx,
            u.ty,
            u.fromChain ? 128 : 162,
            u.fromChain ? 74 : 96,
            cageK,
            t,
            u.seed
          );
        }

        // Colossal sky-rending multi-bolt thunder pillar (blazing 0.00s..0.68s post-climax)
        const boltK = clamp(postT / 0.68, 0, 1);
        if (boltK < 1) {
          const env = boltK < 0.24
            ? 1
            : (1 - easeInCubic((boltK - 0.24) / 0.76)) * (0.86 + 0.14 * Math.sin(t * 72 + u.seed));
          const ultSeed = u.seed + tick15 * 41;

          // Brief blazing atmospheric shock column along the lightning axis
          if (boltK < 0.32) {
            const colA = (1 - boltK / 0.32);
            const colW = (u.fromChain ? 38 : 54) * colA;
            g.save();
            g.globalCompositeOperation = 'lighter';
            const colGrad = g.createLinearGradient(u.tx - colW, 0, u.tx + colW, 0);
            colGrad.addColorStop(0, 'rgba(66, 220, 255, 0)');
            colGrad.addColorStop(0.32, `rgba(66, 220, 255, ${0.42 * colA})`);
            colGrad.addColorStop(0.5, `rgba(255, 255, 240, ${0.72 * colA})`);
            colGrad.addColorStop(0.68, `rgba(255, 240, 102, ${0.42 * colA})`);
            colGrad.addColorStop(1, 'rgba(255, 240, 102, 0)');
            g.fillStyle = colGrad;
            g.fillRect(u.tx - colW, 0, colW * 2, u.ty + 14);
            g.restore();
          }

          // Sky-splitting horizontal cloud-discharge branches at zenith
          for (const side of [-1, 1]) {
            drawFractalLightning(
              g,
              u.skyX,
              H * 0.06,
              u.skyX + side * (110 + (u.fromChain ? 0 : 55)),
              H * 0.14,
              {
                seed: ultSeed + (side > 0 ? 13 : 29),
                depth: 3,
                jagged: 0.26,
                branches: 2,
                coreColor: PAL.core,
                glowColor: PAL.brightCyan,
                width: 3.4 * env,
                alpha: 0.85 * env,
              }
            );
          }

          // Bolt 1: Wide deep-cyan outer super-bolt
          drawFractalLightning(g, u.skyX, 0, u.tx, u.ty, {
            seed: ultSeed,
            depth: 4,
            jagged: 0.22,
            branches: 4,
            coreColor: PAL.core,
            glowColor: PAL.cyan,
            width: (u.fromChain ? 7.0 : 8.6) * (0.4 + env * 0.6),
            alpha: env,
          });

          // Bolt 2: Blazing golden-white intertwined overcharge core bolt
          drawFractalLightning(g, u.skyX + 12, 0, u.tx, u.ty, {
            seed: ultSeed + 83,
            depth: 4,
            jagged: 0.2,
            branches: 2,
            coreColor: PAL.hotGold,
            glowColor: PAL.gold,
            width: (u.fromChain ? 4.2 : 5.4) * (0.4 + env * 0.6),
            alpha: 0.96 * env,
          });

          // Bolt 3: Crackling azure helical counter-strand
          drawFractalLightning(g, u.skyX - 16, 0, u.tx, u.ty, {
            seed: ultSeed + 167,
            depth: 3,
            jagged: 0.26,
            branches: 2,
            coreColor: PAL.iceCore,
            glowColor: PAL.azure,
            width: 3.2 * env,
            alpha: 0.82 * env,
          });
        }

        // Massive electric starburst right at water impact
        const burstK = clamp(postT / 0.44, 0, 1);
        if (burstK < 1) {
          drawStarburst(g, u.tx, u.ty - 6, {
            radius: u.fromChain ? 66 : 84,
            spikes: 17,
            rot: u.seed * 0.7,
            progress: burstK,
            coreColor: PAL.core,
            shadeColor: PAL.brightCyan,
            accentColor: PAL.gold,
            inkColor: PAL.ink,
          });
        }

        // Brief Electric-Cyan Sakuga Impact Frame (0.00s..0.115s post-climax)
        const impactDur = u.fromChain ? 0.085 : 0.115;
        if (postT < impactDur) {
          _drawVoltImpactFrame(g, W, H, u.tx, u.ty, postT / impactDur, t);
        }

        // Aftermath glowing ionization pillar fade
        if (pk > 0.3 && pk < 0.9) {
          const af = Math.sin(((pk - 0.3) / 0.6) * Math.PI);
          _drawIonNode(g, u.tx, u.ty, 10 * af, PAL.gold, PAL.core, 0.72 * af);
        }
      }

      // 4. Ascending Golden Overcharge Motes (7pc aftermath & electrified catches)
      for (let i = 0; i < _overchargeMotes.length; i++) {
        const m = _overchargeMotes[i];
        const k = clamp(m.t / m.dur, 0, 1);
        const env = Math.sin(k * Math.PI);
        const sz = m.size * (0.55 + env * 0.65);
        if (sz <= 0.4) continue;

        g.save();
        g.globalAlpha = env * 0.95;

        // Rising plasma tail filament
        g.save();
        g.globalCompositeOperation = 'lighter';
        const tailLen = 14 + sz * 2.4;
        const tGrad = g.createLinearGradient(m.x, m.y, m.x, m.y + tailLen);
        tGrad.addColorStop(0, m.isGold ? PAL.gold : PAL.cyan);
        tGrad.addColorStop(1, 'rgba(255, 240, 102, 0)');
        g.strokeStyle = tGrad;
        g.lineWidth = Math.max(1.2, sz * 0.45);
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(m.x, m.y);
        g.lineTo(m.x, m.y + tailLen);
        g.stroke();

        // Radial glow bloom
        const rg = g.createRadialGradient(m.x, m.y, 0, m.x, m.y, sz * 2.6);
        rg.addColorStop(0, PAL.core);
        rg.addColorStop(0.45, m.isGold ? PAL.gold : PAL.cyan);
        rg.addColorStop(1, 'rgba(255, 240, 102, 0)');
        g.fillStyle = rg;
        g.beginPath();
        g.arc(m.x, m.y, sz * 2.6, 0, TAU);
        g.fill();
        g.restore();

        // Crisp anime 4-point electric mote diamond with ink rim
        g.translate(m.x, m.y);
        g.rotate(Math.sin(t * 6 + m.phase) * 0.25);
        const q = sz * 0.28;
        g.beginPath();
        g.moveTo(0, -sz * 1.45);
        g.quadraticCurveTo(q, -q, sz * 1.0, 0);
        g.quadraticCurveTo(q, q, 0, sz * 1.45);
        g.quadraticCurveTo(-q, q, -sz * 1.0, 0);
        g.quadraticCurveTo(-q, -q, 0, -sz * 1.45);
        g.closePath();
        g.fillStyle = m.isGold ? PAL.gold : PAL.brightCyan;
        g.fill();
        g.strokeStyle = PAL.ink;
        g.lineWidth = 1.15;
        g.stroke();

        g.fillStyle = PAL.core;
        g.beginPath();
        g.arc(0, 0, sz * 0.34, 0, TAU);
        g.fill();
        g.restore();
      }

      // 5. Crisp Spring-Animated 「ザッ!」 / 「ドン!」 Calligraphy Stamps (top layer)
      for (let i = 0; i < _zaStamps.length; i++) {
        const st = _zaStamps[i];
        const k = clamp(st.t / st.dur, 0, 1);
        const snapOut = 1 - easeInCubic(clamp((k - 0.8) / 0.2, 0, 1));
        const curScale = Math.max(0.01, st.scale * st.sx * snapOut);
        const vib = (1 - k * 0.7) * 1.4;
        const jx = Math.sin(st.t * 42) * vib;
        const jy = Math.cos(st.t * 35) * vib;
        if (st.word === 'don') {
          drawKanjiStamp(g, 'don', st.x + jx, st.y + jy, {
            scale: curScale,
            rot: st.rot + Math.sin(st.t * 9) * 0.03,
            fill: PAL.gold,
            fillEnd: PAL.cyan,
            outline: PAL.core,
            outerOutline: PAL.ink,
            halftone: true,
            alpha: snapOut,
          });
        } else {
          _drawZaStamp(
            g,
            st.x + jx,
            st.y + jy,
            curScale,
            st.rot + Math.sin(st.t * 9) * 0.03,
            snapOut
          );
        }
      }

      g.restore();
    },

    // ─── 5. Event Dispatcher ───────────────────────────────────────────────

    onEvent(eventType, payload = {}, ctx = {}) {
      const W = ctx?.W || _lastW;
      const H = ctx?.H || _lastH;
      const waterY = _resolveCoord(ctx?.waterY, H, 0.62);
      const tierCount = ctx?.tierCount ?? _lastTierCount;
      const vfx = ctx?.vfx || null;

      switch (eventType) {
        case 'chain-lightning': {
          launchChainLightning(payload, ctx);
          break;
        }

        case 'thunder-strike': {
          if (_ultImpactCd <= 0) {
            launchThunderUltimate(payload, ctx);
            _ultImpactCd = 2.6;
          }
          break;
        }

        case 'catch': {
          if (tierCount < 2) break;
          const xNorm = clamp(payload?.xNorm ?? 0.6, 0.25, 0.94);
          const yNorm = clamp(payload?.yNorm ?? 0.72, 0.52, 0.92);
          const cx = xNorm * W;
          const cy = Math.max(waterY + 6, yNorm * H);
          const isOver = tierCount >= 7 || !!payload?.catchObj?.overcharged;

          spawnChargeRing(cx, cy, isOver ? 56 : 38, isOver, 0.62);
          if (isOver) {
            spawnOverchargeMotes(cx, cy, 8, 52);
          }
          if (vfx) {
            vfx.spawnParticles(cx, cy - 6, {
              count: isOver ? 10 : 6,
              kind: 'spark',
              color: PAL.core,
              accent: isOver ? PAL.gold : PAL.cyan,
              speed: isOver ? 230 : 175,
              spread: Math.PI * 1.2,
              dir: -Math.PI * 0.5,
              grav: 220,
              size: isOver ? 4.2 : 3.4,
              life: 0.4,
            });
            if (isOver) {
              vfx.spawnKira(cx, cy - 18, {
                count: 2,
                radius: 9,
                color: PAL.gold,
                accent: PAL.cyan,
                spread: 24,
                life: 0.46,
              });
            }
          }
          break;
        }

        default:
          break;
      }
    },
  };
}

export default createSetRenderer;
