// Set 03: 【海盗舰长】 (Pirate Captain) — Sakuga Anime Set VFX Renderer
// Implements the full Set VFX Renderer Contract:
//   - Custom braided golden-hemp hawser & interlocking 3D gilded anchor-chain fishing line
//   - Sizzling animated cannonball-fuse spark fountain & churning waterline wake ripples
//   - 2pc+ Finely illustrated cel-shaded Ornate Bronze Naval Deck Cannon with recoil & smoke
//   - 4pc  Multi-beat Deck Cannon Blast (muzzle flash, smoke cloud, flaming cannonball, water geyser, splinters & doubloons)
//   - 7pc  ULTIMATE 【幽灵舰队齐射】 3.2s cinematic Ghost Galleon broadside barrage + crimson-gold ドン! stamp

import {
  INK,
  TAU,
  clamp,
  lerp,
  easeOutCubic,
  easeInCubic,
  easeOutBack,
  hash2,
  drawInkShape,
  drawCelCloud,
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
  ink: INK,
  goldLight: '#fff6c4',
  gold: '#ffd659',
  goldMid: '#e8a227',
  goldDeep: '#9e5d14',
  hempLight: '#ffe49e',
  hemp: '#dfa244',
  hempShade: '#965c1e',
  woodLight: '#c4763c',
  wood: '#944f22',
  woodShade: '#5c2c12',
  bronzeLight: '#e6a652',
  bronze: '#a86932',
  bronzeShade: '#693c1b',
  ironLight: '#5a5f85',
  iron: '#393b5c',
  ironDark: '#23223e',
  crimsonLight: '#ff6e8c',
  crimson: '#d9264b',
  crimsonShade: '#8a1432',
  ivory: '#fff5e0',
  ivoryShade: '#d8c5a8',
  fireCore: '#fff9cf',
  fireMid: '#ffb638',
  fireOuter: '#f24822',
  ghostTeal: '#5cf5e0',
  ghostMist: '#d4fff9',
  ghostMid: '#4998ad',
  ghostDeep: '#1d274f',
  hullLit: '#2c2f63',
  hullShade: '#17173a',
  waterLight: '#e8fcff',
  waterMid: '#6be0ff',
  waterShade: '#2188c7',
};

const MAX_BLASTS = 8;
const MAX_GEYSERS = 14;
const MAX_SPLINTERS = 72;
const MAX_SMOKE = 34;
const MAX_FUSE_EMBERS = 28;

// Broadside gunports in Spectral Galleon local coordinates (bow left -> stern right)
const GALLEON_GUNPORTS = [
  { lx: -72, ly: -11, deck: 0 },
  { lx: -46, ly: -7,  deck: 0 },
  { lx: -20, ly: -6,  deck: 0 },
  { lx:   6, ly: -7,  deck: 0 },
  { lx:  32, ly: -10, deck: 0 },
  { lx:  56, ly: -15, deck: 0 },
  { lx: -32, ly: -24, deck: 1 },
  { lx:  18, ly: -25, deck: 1 },
];

// 6 staggered broadside shot definitions during 3.2s barrage
const BARRAGE_SHOTS = [
  { fireAt: 0.58, flight: 0.40, portIdx: 0, targetX: 0.39, targetYOff: 0.09, geyserH: 132 },
  { fireAt: 0.76, flight: 0.41, portIdx: 2, targetX: 0.56, targetYOff: 0.14, geyserH: 150 },
  { fireAt: 0.94, flight: 0.39, portIdx: 4, targetX: 0.74, targetYOff: 0.10, geyserH: 142 },
  { fireAt: 1.12, flight: 0.42, portIdx: 6, targetX: 0.47, targetYOff: 0.19, geyserH: 162 },
  { fireAt: 1.29, flight: 0.40, portIdx: 5, targetX: 0.85, targetYOff: 0.13, geyserH: 148 },
  { fireAt: 1.46, flight: 0.42, portIdx: 7, targetX: 0.64, targetYOff: 0.17, geyserH: 185 },
];

// ═══════════════════════════════════════════════════════════════════════════
//  PURE GEOMETRY & DRAWING HELPERS
// ═══════════════════════════════════════════════════════════════════════════

function resolvePx(v, dim, fallbackNorm) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return dim * fallbackNorm;
  return v <= 1.5 ? v * dim : v;
}

function pushBounded(arr, item, maxLen) {
  if (arr.length >= maxLen) arr.shift();
  arr.push(item);
}

/**
 * Draws the cute Pirate Captain Jolly-Neko cat-skull & crossed-bones emblem.
 * Used on the bronze cannon barrel medallion and the Spectral Galleon mainsail.
 */
function drawJollyNekoCrest(g, x, y, r, opts = {}) {
  const {
    skullFill = PAL.ivory,
    skullShade = PAL.ivoryShade,
    boneFill = PAL.ivory,
    ink = PAL.ink,
    lw = 1.6,
    showBones = true,
  } = opts;

  g.save();
  g.translate(x, y);
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // Crossed bones behind skull
  if (showBones) {
    for (const ang of [-0.42, 0.42]) {
      g.save();
      g.translate(0, r * 0.52);
      g.rotate(ang);
      g.fillStyle = boneFill;
      g.strokeStyle = ink;
      g.lineWidth = Math.max(0.9, lw * 0.85);
      g.beginPath();
      g.moveTo(-r * 0.95, -r * 0.14);
      g.lineTo(r * 0.95, -r * 0.14);
      g.arc(r * 1.0, -r * 0.14, r * 0.18, -Math.PI * 0.65, Math.PI * 0.2);
      g.arc(r * 1.0, r * 0.14, r * 0.18, -Math.PI * 0.2, Math.PI * 0.65);
      g.lineTo(-r * 0.95, r * 0.14);
      g.arc(-r * 1.0, r * 0.14, r * 0.18, Math.PI * 0.35, Math.PI * 1.2);
      g.arc(-r * 1.0, -r * 0.14, r * 0.18, Math.PI * 0.8, Math.PI * 1.65);
      g.closePath();
      g.fill();
      g.stroke();
      g.restore();
    }
  }

  // Cat skull silhouette with pointed feline ears
  const skull = new Path2D();
  skull.moveTo(-r * 0.68, -r * 0.12);
  // Left ear
  skull.quadraticCurveTo(-r * 0.82, -r * 0.62, -r * 0.58, -r * 0.96);
  skull.quadraticCurveTo(-r * 0.28, -r * 0.72, -r * 0.2, -r * 0.56);
  // Forehead bridge
  skull.quadraticCurveTo(0, -r * 0.65, r * 0.2, -r * 0.56);
  // Right ear
  skull.quadraticCurveTo(r * 0.28, -r * 0.72, r * 0.58, -r * 0.96);
  skull.quadraticCurveTo(r * 0.82, -r * 0.62, r * 0.68, -r * 0.12);
  // Cheek & jaw scallops
  skull.bezierCurveTo(r * 0.84, r * 0.22, r * 0.56, r * 0.54, r * 0.3, r * 0.52);
  skull.quadraticCurveTo(0, r * 0.66, -r * 0.3, r * 0.52);
  skull.bezierCurveTo(-r * 0.56, r * 0.54, -r * 0.84, r * 0.22, -r * 0.68, -r * 0.12);
  skull.closePath();

  drawInkShape(g, skull, {
    fill: skullFill,
    shade: skullShade,
    outline: ink,
    lw,
    offset: Math.max(1.2, r * 0.18),
  });

  // Hollow eye sockets + tiny cat-nose & pirate grin
  g.fillStyle = ink;
  g.beginPath();
  g.ellipse(-r * 0.28, -r * 0.04, r * 0.17, r * 0.19, -0.18, 0, TAU);
  g.ellipse(r * 0.28, -r * 0.04, r * 0.17, r * 0.19, 0.18, 0, TAU);
  g.fill();

  // Tiny triangular nose
  g.beginPath();
  g.moveTo(0, r * 0.08);
  g.lineTo(r * 0.1, r * 0.22);
  g.lineTo(-r * 0.1, r * 0.22);
  g.closePath();
  g.fill();

  // Cute skeletal cat mouth ticks
  if (r >= 6) {
    g.strokeStyle = ink;
    g.lineWidth = Math.max(0.8, lw * 0.72);
    g.beginPath();
    g.moveTo(-r * 0.22, r * 0.34);
    g.quadraticCurveTo(-r * 0.1, r * 0.43, 0, r * 0.32);
    g.quadraticCurveTo(r * 0.1, r * 0.43, r * 0.22, r * 0.34);
    g.stroke();
  }

  g.restore();
}

/**
 * Draws a sizzling animated fuse spark fountain at (fx, fy).
 * Used both on the bobber's cannonball fuse and the dock cannon's touchhole fuse.
 */
function drawFuseSparkFountain(g, fx, fy, t, opts = {}) {
  const {
    scale = 1,
    intensity = 1,
    seed = 7,
    sparkCount = 8,
    danger = false,
  } = opts;

  const sc = Math.max(0.35, scale);
  const pulse = 0.84 + 0.26 * Math.sin(t * 36 + seed) + 0.14 * Math.cos(t * 53);

  g.save();

  // 1. Soft additive blazing glow around burning wick tip
  g.save();
  g.globalCompositeOperation = 'lighter';
  const haloR = (13 + intensity * 6) * sc * pulse;
  const rg = g.createRadialGradient(fx, fy, 0, fx, fy, haloR);
  rg.addColorStop(0, PAL.fireCore);
  rg.addColorStop(0.35, danger ? '#ff6438' : PAL.fireMid);
  rg.addColorStop(0.72, danger ? 'rgba(255,40,40,0.45)' : 'rgba(242,72,34,0.34)');
  rg.addColorStop(1, 'rgba(242,72,34,0)');
  g.fillStyle = rg;
  g.beginPath();
  g.arc(fx, fy, haloR, 0, TAU);
  g.fill();
  g.restore();

  // 2. Tiny curling smoke wisps rising off the sizzling fuse
  for (let i = 0; i < 3; i++) {
    const cycle = (t * 1.35 + i * 0.33 + hash2(seed, i) * 0.2) % 1;
    const sx = fx - cycle * 11 * sc + Math.sin(cycle * 7 + i * 2) * 3.5 * sc;
    const sy = fy - (4 + cycle * 20) * sc;
    const sr = (2.1 + cycle * 3.8) * sc;
    const a = Math.sin(cycle * Math.PI) * 0.42;
    if (a > 0.03) {
      g.fillStyle = '#e7e3f5';
      g.strokeStyle = PAL.ink;
      g.globalAlpha = a;
      g.lineWidth = 0.9 * sc;
      g.beginPath();
      g.arc(sx, sy, sr, 0, TAU);
      g.fill();
      g.stroke();
    }
  }
  g.globalAlpha = 1;

  // 3. Fountain of shooting orange-gold ember streaks arcing out from wick
  const n = Math.max(4, Math.round(sparkCount));
  for (let i = 0; i < n; i++) {
    const rate = 2.4 + hash2(i * 4.3, seed) * 1.9;
    const raw = t * rate + hash2(seed * 3.1, i * 7.7) * 5;
    const cycle = raw - Math.floor(raw);
    const id = Math.floor(raw);

    const h0 = hash2(id * 11.3 + i, seed * 2.1);
    const h1 = hash2(id * 5.7 + seed, i * 9.3);
    const ang = -Math.PI * 0.48 + (h0 - 0.5) * (danger ? 2.5 : 1.95);
    const spd = (24 + h1 * 34) * sc * (0.75 + intensity * 0.42);

    const px = fx + Math.cos(ang) * spd * cycle;
    const py = fy + Math.sin(ang) * spd * cycle + 48 * sc * cycle * cycle;
    const vx = Math.cos(ang) * spd;
    const vy = Math.sin(ang) * spd + 96 * sc * cycle;
    const vLen = Math.hypot(vx, vy) || 1;
    const tailLen = Math.min(11 * sc, (3.2 + (1 - cycle) * 7.5) * sc);
    const tx = px - (vx / vLen) * tailLen;
    const ty = py - (vy / vLen) * tailLen;

    const fade = 1 - easeInCubic(cycle);
    if (fade <= 0.04) continue;

    // Glowing ember streak
    g.strokeStyle = cycle < 0.35 ? PAL.fireCore : (cycle < 0.72 ? PAL.fireMid : PAL.fireOuter);
    g.lineWidth = Math.max(0.8, (2.3 - cycle * 1.5) * sc);
    g.lineCap = 'round';
    g.globalAlpha = fade;
    g.beginPath();
    g.moveTo(tx, ty);
    g.lineTo(px, py);
    g.stroke();

    // Hot white-gold spark bead at leading tip
    if (cycle < 0.65) {
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(px, py, Math.max(0.6, (1.55 - cycle * 1.1) * sc), 0, TAU);
      g.fill();
    }
  }
  g.globalAlpha = 1;

  // 4. Crisp animated starburst crackle anchored right on the fuse tip
  const spikes = danger ? 7 : 5;
  const rOuter = (5.4 + intensity * 2.6) * sc * pulse;
  const rInner = rOuter * 0.34;
  const rot = t * (danger ? 11 : 6.5) + seed;
  const star = new Path2D();
  for (let i = 0; i < spikes * 2; i++) {
    const a = rot + (i / (spikes * 2)) * TAU;
    const rr = i % 2 === 0 ? rOuter * (0.82 + hash2(i, Math.floor(t * 24)) * 0.38) : rInner;
    const sx = fx + Math.cos(a) * rr;
    const sy = fy + Math.sin(a) * rr;
    if (i === 0) star.moveTo(sx, sy);
    else star.lineTo(sx, sy);
  }
  star.closePath();

  g.fillStyle = danger ? '#ff4626' : PAL.fireOuter;
  g.strokeStyle = PAL.ink;
  g.lineWidth = Math.max(0.9, 1.35 * sc);
  g.lineJoin = 'round';
  g.fill(star);
  g.stroke(star);

  g.fillStyle = PAL.fireMid;
  g.beginPath();
  g.arc(fx, fy, rOuter * 0.44, 0, TAU);
  g.fill();

  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(fx, fy, rOuter * 0.22, 0, TAU);
  g.fill();

  g.restore();
}

/**
 * Draws a flaming iron pirate cannonball with rotating gold bands, wind-swept anime fire sheath,
 * and thick curved dark gunpowder smoke ribbon trailing behind it.
 */
function drawFlamingCannonball(g, x, y, vx, vy, radius, trail, t, seed) {
  const r = Math.max(3, radius);
  const flightAng = Math.atan2(vy, vx);

  g.save();
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // 1. Thick curved cel-shaded dark gunpowder smoke ribbon behind projectile
  if (trail && trail.length >= 2) {
    const n = trail.length;
    const leftPts = [];
    const rightPts = [];
    for (let i = 0; i < n; i++) {
      const pt = trail[i];
      const u = i / (n - 1); // 0 = oldest tail, 1 = head at cannonball
      const prev = trail[Math.max(0, i - 1)];
      const next = trail[Math.min(n - 1, i + 1)];
      let dx = next.x - prev.x;
      let dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      // Billowing bulbous width along smoke trail, tapering near very tail
      const wave = Math.sin(u * 15 - t * 22 + seed) * 0.24;
      const halfW = r * (0.28 + Math.sin(u * Math.PI * 0.85) * 1.05 + u * 0.22) * (1 + wave);
      leftPts.push([pt.x + nx * halfW, pt.y + ny * halfW]);
      rightPts.push([pt.x - nx * halfW, pt.y - ny * halfW]);
    }

    const smokePath = new Path2D();
    smokePath.moveTo(leftPts[0][0], leftPts[0][1]);
    for (let i = 1; i < n; i++) smokePath.lineTo(leftPts[i][0], leftPts[i][1]);
    for (let i = n - 1; i >= 0; i--) smokePath.lineTo(rightPts[i][0], rightPts[i][1]);
    smokePath.closePath();

    // Outer ink contour of smoke plume
    g.strokeStyle = PAL.ink;
    g.lineWidth = Math.max(1.4, r * 0.28);
    g.globalAlpha = 0.72;
    g.stroke(smokePath);

    // Gradient fill from smoky charcoal tail to warm fire-lit soot near cannonball
    const tailPt = trail[0];
    const headPt = trail[n - 1];
    const grad = g.createLinearGradient(tailPt.x, tailPt.y, headPt.x, headPt.y);
    grad.addColorStop(0, 'rgba(66, 62, 102, 0.12)');
    grad.addColorStop(0.45, 'rgba(54, 52, 88, 0.72)');
    grad.addColorStop(0.82, 'rgba(128, 62, 46, 0.88)');
    grad.addColorStop(1, 'rgba(255, 166, 62, 0.94)');
    g.globalAlpha = 1;
    g.fillStyle = grad;
    g.fill(smokePath);

    // Hot orange-gold flame core streak inside the leading 45% of the trail
    const startHot = Math.floor(n * 0.52);
    if (n - startHot >= 2) {
      g.strokeStyle = PAL.fireMid;
      g.lineWidth = Math.max(1.8, r * 0.65);
      g.globalAlpha = 0.88;
      g.beginPath();
      g.moveTo(trail[startHot].x, trail[startHot].y);
      for (let i = startHot + 1; i < n; i++) g.lineTo(trail[i].x, trail[i].y);
      g.stroke();

      g.strokeStyle = PAL.fireCore;
      g.lineWidth = Math.max(1.0, r * 0.3);
      g.beginPath();
      g.moveTo(trail[Math.min(n - 1, startHot + 1)].x, trail[Math.min(n - 1, startHot + 1)].y);
      for (let i = startHot + 2; i < n; i++) g.lineTo(trail[i].x, trail[i].y);
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  // 2. Wind-swept anime fire sheath enveloping the flying cannonball
  g.save();
  g.translate(x, y);
  g.rotate(flightAng);

  // Additive outer fire bloom
  g.save();
  g.globalCompositeOperation = 'lighter';
  const glowR = r * 2.5;
  const rg = g.createRadialGradient(-r * 0.25, 0, r * 0.2, -r * 0.25, 0, glowR);
  rg.addColorStop(0, 'rgba(255, 245, 190, 0.9)');
  rg.addColorStop(0.42, 'rgba(255, 130, 30, 0.58)');
  rg.addColorStop(1, 'rgba(242, 60, 20, 0)');
  g.fillStyle = rg;
  g.beginPath();
  g.arc(-r * 0.25, 0, glowR, 0, TAU);
  g.fill();
  g.restore();

  // Outer jagged crimson-orange flame envelope sweeping behind the ball
  const flick = Math.sin(t * 42 + seed) * r * 0.26;
  const flick2 = Math.cos(t * 35 + seed * 1.7) * r * 0.22;
  const flameOuter = new Path2D();
  flameOuter.moveTo(r * 1.18, 0);
  flameOuter.bezierCurveTo(r * 1.12, -r * 1.18, -r * 0.55, -r * 1.38, -r * 2.45, -r * 0.58 + flick);
  flameOuter.quadraticCurveTo(-r * 1.65, -r * 0.2, -r * 3.15, flick2);
  flameOuter.quadraticCurveTo(-r * 1.65, r * 0.22, -r * 2.38, r * 0.62 - flick);
  flameOuter.bezierCurveTo(-r * 0.55, r * 1.38, r * 1.12, r * 1.18, r * 1.18, 0);
  flameOuter.closePath();

  g.fillStyle = PAL.fireOuter;
  g.strokeStyle = PAL.ink;
  g.lineWidth = Math.max(1.2, r * 0.18);
  g.fill(flameOuter);
  g.stroke(flameOuter);

  // Inner bright gold flame tongue
  const flameMid = new Path2D();
  flameMid.moveTo(r * 1.05, 0);
  flameMid.bezierCurveTo(r * 0.95, -r * 0.92, -r * 0.4, -r * 0.95, -r * 1.95, -r * 0.22 + flick * 0.6);
  flameMid.quadraticCurveTo(-r * 1.4, 0, -r * 1.9, r * 0.26 - flick * 0.6);
  flameMid.bezierCurveTo(-r * 0.4, r * 0.95, r * 0.95, r * 0.92, r * 1.05, 0);
  flameMid.closePath();
  g.fillStyle = PAL.fireMid;
  g.fill(flameMid);

  // 3. Banded Iron Cannonball Core (spinning with gold pirate band & crisp cel specular)
  const ball = new Path2D();
  ball.arc(0, 0, r * 0.92, 0, TAU);

  drawInkShape(g, ball, {
    fill: PAL.iron,
    shade: PAL.ironDark,
    outline: PAL.ink,
    lw: Math.max(1.4, r * 0.22),
    lightX: -0.55,
    lightY: -0.75,
    offset: r * 0.34,
    rim: PAL.fireMid,
  });

  // Rotating gold pirate equatorial band clipped inside cannonball
  g.save();
  g.clip(ball);
  g.rotate(t * 11 + seed);
  g.fillStyle = PAL.gold;
  g.strokeStyle = PAL.ink;
  g.lineWidth = Math.max(0.9, r * 0.12);
  g.beginPath();
  g.rect(-r * 1.2, -r * 0.22, r * 2.4, r * 0.44);
  g.fill();
  g.stroke();
  g.fillStyle = PAL.goldLight;
  g.fillRect(-r * 1.2, -r * 0.16, r * 2.4, r * 0.12);
  g.restore();

  // Glossy anime specular highlight bean
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.ellipse(-r * 0.26, -r * 0.34, r * 0.3, r * 0.15, -0.55, 0, TAU);
  g.fill();

  g.restore();
  g.restore();
}

/**
 * Draws a towering cel-shaded Sakuga water geyser column erupting from a cannon impact!
 */
function drawAnimeWaterGeyser(g, x, y, progress, height, width, seed) {
  const k = clamp(progress, 0, 1);
  if (k <= 0.005 || k >= 0.995) return;

  // Snappy explosive surge up, brief apex hang, then frothy collapse
  const rise = k < 0.26
    ? easeOutCubic(k / 0.26)
    : (k < 0.62 ? 1 + Math.sin(((k - 0.26) / 0.36) * Math.PI) * 0.08 : 1 - easeInCubic((k - 0.62) / 0.38));
  const spread = 0.65 + easeOutCubic(k) * 0.55;
  const fade = k > 0.72 ? 1 - easeInCubic((k - 0.72) / 0.28) : 1;
  if (fade <= 0.01 || rise <= 0.02) return;

  const h = height * rise;
  const baseW = width * (0.62 + 0.32 * spread);
  const topW = width * (0.48 + 0.58 * easeOutCubic(k));
  const sway = Math.sin(k * 6.5 + seed) * 5;

  const buildPlume = (wMul, hMul, lean) => {
    const p = new Path2D();
    const bw = baseW * wMul;
    const tw = topW * wMul;
    const ph = h * hMul;
    const tx = x + sway + lean * ph * 0.18;

    p.moveTo(x - bw * 0.62, y + 3);
    // Concave rushing upward pillar neck flaring outward into a dramatic curling plume top
    p.bezierCurveTo(
      x - bw * 0.36, y - ph * 0.38,
      tx - tw * 0.32, y - ph * 0.74,
      tx - tw * 0.66, y - ph * 0.92
    );
    // Left curling crest lobe
    p.quadraticCurveTo(tx - tw * 0.44, y - ph * 1.12, tx - tw * 0.16, y - ph * 0.98);
    // Central towering foam crown peak
    p.quadraticCurveTo(tx, y - ph * 1.18, tx + tw * 0.18, y - ph * 0.97);
    // Right curling crest lobe
    p.quadraticCurveTo(tx + tw * 0.48, y - ph * 1.11, tx + tw * 0.68, y - ph * 0.9);
    // Right concave rushing pillar wall back to waterline
    p.bezierCurveTo(
      tx + tw * 0.34, y - ph * 0.72,
      x + bw * 0.38, y - ph * 0.36,
      x + bw * 0.62, y + 3
    );
    p.quadraticCurveTo(x, y + 9, x - bw * 0.62, y + 3);
    p.closePath();
    return p;
  };

  g.save();
  g.globalAlpha *= fade;
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // 1. Back shadow hydro pillar for volumetric cylindrical depth
  const backPlume = buildPlume(1.12, 0.88, -0.25);
  g.strokeStyle = PAL.ink;
  g.lineWidth = 3.2;
  g.stroke(backPlume);
  g.fillStyle = PAL.waterShade;
  g.fill(backPlume);

  // 2. Main luminous foreground geyser column
  const mainPlume = buildPlume(0.95, 1.0, 0.06);
  g.strokeStyle = PAL.ink;
  g.lineWidth = 4.4;
  g.stroke(mainPlume);

  g.save();
  g.clip(mainPlume);
  const grad = g.createLinearGradient(x, y - h * 1.15, x, y + 6);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.24, PAL.waterLight);
  grad.addColorStop(0.58, PAL.waterMid);
  grad.addColorStop(1, PAL.waterShade);
  g.fillStyle = grad;
  g.fill(mainPlume);

  // High-speed vertical anime foam speed streaks rushing up the geyser shaft
  g.strokeStyle = '#ffffff';
  for (let i = -2; i <= 2; i++) {
    const sx = x + i * baseW * 0.15 + sway * 0.4;
    const hFrac = 0.55 + hash2(seed + i * 3.1, 7.2) * 0.4;
    g.lineWidth = i === 0 ? 3.2 : 1.9;
    g.globalAlpha = fade * (i === 0 ? 0.92 : 0.72);
    g.beginPath();
    g.moveTo(sx, y - h * 0.08);
    g.quadraticCurveTo(sx + i * 4, y - h * hFrac * 0.55, sx + sway * 0.45 + i * topW * 0.12, y - h * hFrac);
    g.stroke();
  }
  g.globalAlpha = fade;

  // Frothy white foam crown cap at top of geyser
  g.fillStyle = '#ffffff';
  for (const [ox, oy, rx, ry] of [
    [-0.36, -0.94, 0.28, 0.14],
    [0.0,   -1.02, 0.34, 0.18],
    [0.36,  -0.92, 0.28, 0.14],
  ]) {
    g.beginPath();
    g.ellipse(x + sway + ox * topW, y + oy * h, Math.max(3, rx * topW), Math.max(3, ry * h * 0.45 + 5), ox * 0.4, 0, TAU);
    g.fill();
  }
  g.restore();

  // 3. Base splash crown hugging waterline + foaming collar
  drawAnimeSplashCrown(g, x, y + 2, clamp(k * 1.15, 0, 1), {
    width: width * 1.45,
    height: Math.min(62, height * 0.42),
    fill: '#ffffff',
    mid: PAL.waterMid,
    shade: PAL.waterShade,
    outline: PAL.ink,
    seed: seed + 13,
  });

  // 4. Detached cel-shaded foam droplets flying off the apex
  if (k > 0.16) {
    const dk = clamp((k - 0.16) / 0.84, 0, 1);
    for (let i = 0; i < 6; i++) {
      const side = (i % 2 === 0 ? -1 : 1) * (0.4 + hash2(seed, i * 4.7) * 0.9);
      const px = x + sway + side * (topW * 0.45 + dk * 34);
      const py = y - h * (0.85 + hash2(i, seed * 2.3) * 0.22) - dk * 16 + dk * dk * 52;
      const dr = Math.max(1.2, (3.2 + hash2(seed + i, 9.1) * 3.2) * (1 - dk * 0.65));
      g.fillStyle = i % 2 === 0 ? '#ffffff' : PAL.waterLight;
      g.strokeStyle = PAL.ink;
      g.lineWidth = 1.4;
      g.beginPath();
      g.arc(px, py, dr, 0, TAU);
      g.fill();
      g.stroke();
    }
  }

  g.restore();
}

// ═══════════════════════════════════════════════════════════════════════════
//  SET 03 RENDERER FACTORY
// ═══════════════════════════════════════════════════════════════════════════

export function createSetRenderer() {
  // Cached stage layout metrics (updated every frame so onEvent always has exact coords)
  let stageW = 960;
  let stageH = 540;
  let stageDockX = 960 * 0.22;
  let stageDockY = 540 * 0.608;
  let stageWaterY = 540 * 0.575;
  let stageScale = 1.0;
  let timeNow = 0;
  let seedSeq = 1;

  const nextSeed = () => {
    seedSeq = (seedSeq % 9973) + 1;
    return seedSeq;
  };

  // Dock Cannon physical state (2pc+)
  const cannon = {
    recoilX: 0,       // horizontal kickback in unscaled cannon units
    recoilV: 0,
    pitchKick: 0,     // upward barrel recoil kick (radians)
    pitchV: 0,
    aimAngle: -0.28,  // smooth tracking elevation toward active water target
    heat: 0,          // glowing hot bronze muzzle after firing (0..1)
    fuseFlare: 0,     // extra fuse flare burst right on fire
    muzzleFlashT: 0,  // remaining muzzle flash duration
    muzzleFlashDur: 0.22,
    wheelAngle: 0,
    idlePuffTimer: 1.6,
  };

  // Bounded local VFX pools
  const blasts = [];      // 4pc & 7pc flying cannonballs
  const geysers = [];     // towering water geyser columns
  const splinters = [];   // flying cel-shaded wood planks & spinning gold doubloons
  const smokePuffs = [];  // cel-shaded gunpowder clouds (cannon + galleon broadsides)
  const fuseEmbers = [];  // real physics embers spitting from dock cannon fuse

  // 7pc Ultimate 【幽灵舰队齐射】 3.2s cinematic state
  let barrage = null;

  function syncLayout(ctx, W, H) {
    if (W > 0) stageW = W;
    if (H > 0) stageH = H;
    if (!ctx) return;
    if (ctx.W > 0) stageW = ctx.W;
    if (ctx.H > 0) stageH = ctx.H;
    if (typeof ctx.dockX === 'number') stageDockX = resolvePx(ctx.dockX, stageW, 0.22);
    if (typeof ctx.dockY === 'number') stageDockY = resolvePx(ctx.dockY, stageH, 0.608);
    if (typeof ctx.waterY === 'number') stageWaterY = resolvePx(ctx.waterY, stageH, 0.575);
    if (typeof ctx.actorScale === 'number' && ctx.actorScale > 0) {
      stageScale = ctx.actorScale;
    } else {
      stageScale = clamp(stageW / 760, 0.78, 1.26);
    }
    if (typeof ctx.t === 'number') timeNow = ctx.t;
  }

  function getCannonBase() {
    return {
      cx: stageDockX + 46 * stageScale,
      cy: stageDockY + 2 * stageScale,
      sc: stageScale,
    };
  }

  function getCannonMuzzle() {
    const { cx, cy, sc } = getCannonBase();
    const bx = cx - cannon.recoilX * sc;
    const by = cy;
    const trunnionX = bx + 2 * sc;
    const trunnionY = by - 21 * sc;
    const ang = cannon.aimAngle - cannon.pitchKick;
    return {
      x: trunnionX + Math.cos(ang) * 32 * sc,
      y: trunnionY + Math.sin(ang) * 32 * sc,
      ang,
      bx,
      by,
      sc,
    };
  }

  function getGalleonTransform(b, W, H, waterY) {
    const k = clamp(b.t / b.dur, 0, 1);
    // Cinematic emerge (0..0.24) -> majestic cruise (0.24..0.78) -> vanish into fog (0.78..1.0)
    const emerge = easeOutCubic(clamp((k - 0.04) / 0.22, 0, 1));
    const vanish = 1 - easeInCubic(clamp((k - 0.76) / 0.24, 0, 1));
    const vis = emerge * vanish;

    const shipScale = clamp(W / 900, 0.68, 1.35) * (0.86 + emerge * 0.16);
    // Ship glides proudly from right-horizon toward center-right
    const shipX = W * lerp(0.76, 0.56, easeOutCubic(k));
    const heave = Math.sin(b.t * 2.8) * 3.8 * shipScale;
    const shipY = waterY + 12 * shipScale + (1 - emerge) * 34 * shipScale + heave;
    const pitch = Math.sin(b.t * 2.1 + 0.6) * 0.032 - (1 - emerge) * 0.05;
    const fogAlpha = Math.sin(clamp(k / 0.96, 0, 1) * Math.PI);

    return { x: shipX, y: shipY, scale: shipScale, pitch, alpha: vis, emerge, fogAlpha, k };
  }

  function getGalleonPortWorld(tr, portIdx) {
    const port = GALLEON_GUNPORTS[portIdx % GALLEON_GUNPORTS.length];
    const cos = Math.cos(tr.pitch);
    const sin = Math.sin(tr.pitch);
    const lx = port.lx * tr.scale;
    const ly = port.ly * tr.scale;
    return {
      x: tr.x + lx * cos - ly * sin,
      y: tr.y + lx * sin + ly * cos,
    };
  }

  function spawnGunpowderCloud(x, y, vx, vy, count, baseSize, layer = 'front') {
    for (let i = 0; i < count; i++) {
      const spreadA = (i / Math.max(1, count)) * TAU + Math.random() * 0.7;
      const spd = 16 + Math.random() * 44;
      pushBounded(smokePuffs, {
        x: x + Math.cos(spreadA) * baseSize * 0.45,
        y: y + Math.sin(spreadA) * baseSize * 0.35,
        vx: vx + Math.cos(spreadA) * spd,
        vy: vy + Math.sin(spreadA) * spd * 0.5 - 12 - Math.random() * 22,
        size: baseSize * (0.72 + Math.random() * 0.55),
        t: 0,
        dur: 0.68 + Math.random() * 0.48,
        seed: nextSeed(),
        warm: i < 2 ? 1 : 0.4,
        layer,
      }, MAX_SMOKE);
    }
  }

  function spawnImpactDebris(x, y, scale, vfx, extraCoins = 0) {
    // Tumbling cel-shaded wood splinters + spinning gold doubloons
    const plankCount = Math.round(6 * scale);
    for (let i = 0; i < plankCount; i++) {
      const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.75;
      const spd = (155 + Math.random() * 175) * Math.sqrt(scale);
      pushBounded(splinters, {
        kind: 'wood',
        x: x + (Math.random() - 0.5) * 20 * scale,
        y: y - 6 * scale,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        grav: 520,
        len: (9 + Math.random() * 9) * Math.min(1.3, scale),
        thick: (2.6 + Math.random() * 2.2) * Math.min(1.25, scale),
        rot: Math.random() * TAU,
        vrot: (Math.random() - 0.5) * 15,
        t: 0,
        life: 0.72 + Math.random() * 0.45,
        seed: nextSeed(),
      }, MAX_SPLINTERS);
    }

    const coinCount = Math.round(7 * scale) + extraCoins;
    for (let i = 0; i < coinCount; i++) {
      const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.6;
      const spd = (145 + Math.random() * 185) * Math.sqrt(scale);
      pushBounded(splinters, {
        kind: 'doubloon',
        x: x + (Math.random() - 0.5) * 22 * scale,
        y: y - 8 * scale,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        grav: 440,
        size: (4.4 + Math.random() * 2.8) * Math.min(1.3, scale),
        rot: Math.random() * TAU,
        vrot: (Math.random() - 0.5) * 9,
        spinSpeed: 10 + Math.random() * 7,
        ph: Math.random() * TAU,
        t: 0,
        life: 0.85 + Math.random() * 0.55,
        seed: nextSeed(),
      }, MAX_SPLINTERS);
    }

    if (vfx) {
      vfx.spawnParticles?.(x, y - 10, {
        count: Math.round(7 * scale),
        kind: 'coin',
        color: PAL.gold,
        accent: PAL.goldDeep,
        speed: 205 * Math.sqrt(scale),
        spread: 1.5,
        dir: -Math.PI * 0.5,
        grav: 420,
        size: 5.8 * Math.min(1.25, scale),
        life: 0.85,
      });
      vfx.spawnParticles?.(x, y - 6, {
        count: Math.round(8 * scale),
        kind: 'ember',
        color: PAL.fireMid,
        accent: PAL.fireOuter,
        speed: 190 * Math.sqrt(scale),
        spread: 2.1,
        dir: -Math.PI * 0.5,
        grav: 180,
        size: 4.5,
        life: 0.58,
      });
      vfx.spawnKira?.(x, y - 34 * scale, {
        count: Math.round(3 * scale),
        radius: 12 * Math.min(1.3, scale),
        color: PAL.goldLight,
        accent: PAL.goldMid,
        spread: 38 * scale,
        life: 0.65,
      });
    }
  }

  function triggerCannonImpact(blast, vfx) {
    const { tx, ty, isBarrage, geyserH } = blast;
    const sc = isBarrage ? 1.25 : 1.05;

    // 1. Towering cel-shaded anime water geyser column
    pushBounded(geysers, {
      x: tx,
      y: ty,
      height: (geyserH || 118) * stageScale,
      width: (isBarrage ? 46 : 38) * stageScale,
      t: 0,
      dur: isBarrage ? 0.92 : 0.78,
      seed: nextSeed(),
      isBarrage,
    }, MAX_GEYSERS);

    // 2. Steaming impact smoke puff
    spawnGunpowderCloud(tx, ty - 14 * stageScale, 0, -48, isBarrage ? 3 : 2, (isBarrage ? 16 : 13) * stageScale, 'front');

    // 3. Flying wood splinters & gleaming gold doubloons
    spawnImpactDebris(tx, ty, sc, vfx, isBarrage ? 3 : 0);

    // 4. Shared VFX Engine splashes, shockwaves, starburst & camera shake
    if (vfx) {
      vfx.spawnWaterSplash?.(tx, ty, {
        scale: isBarrage ? 1.35 : 1.15,
        tier: isBarrage ? 4 : 3,
        color: PAL.waterMid,
        foamColor: '#ffffff',
        droplets: isBarrage ? 14 : 11,
        mist: true,
      });
      vfx.spawnRipple?.(tx, ty + 3, {
        rx: (isBarrage ? 96 : 74) * stageScale,
        ry: (isBarrage ? 28 : 22) * stageScale,
        dur: 0.95,
        color: '#ffffff',
        accent: isBarrage ? PAL.gold : PAL.waterMid,
        lw: isBarrage ? 3.4 : 2.8,
        doubleRing: true,
      });
      vfx.spawnImpactBurst?.(tx, ty - 16 * stageScale, {
        scale: isBarrage ? 1.15 : 0.92,
        color: PAL.fireCore,
        shade: PAL.gold,
        accent: isBarrage ? PAL.crimson : PAL.fireOuter,
        shards: isBarrage ? 8 : 6,
        rings: 2,
        shake: isBarrage ? 9.5 : 7.5,
      });
    }
  }

  function fireDeckCannon(xNorm, yNorm, ctx, opts = {}) {
    syncLayout(ctx);
    const vfx = ctx?.vfx;
    const tx = resolvePx(xNorm, stageW, 0.64);
    const ty = resolvePx(yNorm, stageH, 0.72);
    const muzzle = getCannonMuzzle();

    // Spring recoil kickback & heat glow
    cannon.recoilV = 195;
    cannon.pitchV = 3.8;
    cannon.heat = 1.0;
    cannon.fuseFlare = 1.0;
    cannon.muzzleFlashT = cannon.muzzleFlashDur;

    // Billowing anime gunpowder clouds right out of the bronze muzzle
    const dirX = Math.cos(muzzle.ang);
    const dirY = Math.sin(muzzle.ang);
    spawnGunpowderCloud(muzzle.x + dirX * 6, muzzle.y + dirY * 6, dirX * 72, dirY * 42 - 18, 5, 14 * stageScale, 'front');

    if (vfx) {
      vfx.addCameraShake?.(opts.salute ? 4.5 : 6.5);
      vfx.spawnParticles?.(muzzle.x, muzzle.y, {
        count: 10,
        kind: 'ember',
        color: PAL.fireMid,
        accent: PAL.fireOuter,
        speed: 220,
        spread: 0.85,
        dir: muzzle.ang,
        grav: 260,
        size: 4.5,
        life: 0.48,
      });
      vfx.spawnImpactBurst?.(muzzle.x + dirX * 6, muzzle.y + dirY * 6, {
        scale: 0.62 * stageScale,
        color: PAL.fireCore,
        shade: PAL.gold,
        accent: PAL.fireOuter,
        shards: 4,
        rings: 1,
        shake: 0,
      });
    }

    if (!opts.salute) {
      pushBounded(blasts, {
        sx: muzzle.x,
        sy: muzzle.y,
        tx,
        ty,
        arcH: clamp(Math.abs(tx - muzzle.x) * 0.28, 72, 138) * stageScale,
        t: 0,
        dur: 0.39,
        rStart: 7.5 * stageScale,
        rEnd: 9.5 * stageScale,
        trail: [{ x: muzzle.x, y: muzzle.y }],
        impacted: false,
        isBarrage: false,
        geyserH: 118,
        seed: nextSeed(),
      }, MAX_BLASTS);
    }
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  RENDER HELPER: ORNATE BRONZE NAVAL DECK CANNON (2pc+)
  // ═════════════════════════════════════════════════════════════════════════

  function drawOrnateDockCannon(g, cx, cy, sc, t) {
    const rx = cannon.recoilX;
    const ang = cannon.aimAngle - cannon.pitchKick;

    g.save();
    g.translate(cx, cy);
    g.scale(sc, sc);
    g.lineJoin = 'round';
    g.lineCap = 'round';

    // 1. Grounded dock contact shadow ellipse
    g.fillStyle = 'rgba(29, 26, 74, 0.24)';
    g.beginPath();
    g.ellipse(-rx * 0.65 - 2, 7.5, 34, 6.2, 0, 0, TAU);
    g.fill();

    // 2. Coiled golden-hemp breeching rope & stacked iron cannonballs behind carriage
    //    (anchored to dock, stays put while cannon recoils!)
    g.save();
    g.translate(-27, 4.5);
    // Coiled nautical rope rings
    for (let i = 0; i < 3; i++) {
      const rr = 9.5 - i * 2.4;
      const ry = 3.5 - i * 0.7;
      g.fillStyle = i % 2 === 0 ? PAL.hemp : PAL.hempLight;
      g.strokeStyle = PAL.ink;
      g.lineWidth = 1.65;
      g.beginPath();
      g.ellipse(0, -i * 1.4, rr, ry, 0, 0, TAU);
      g.fill();
      g.stroke();
    }
    // Breeching rope tether stretching from coil to recoiling carriage breech ring
    g.strokeStyle = PAL.ink;
    g.lineWidth = 4.2;
    g.beginPath();
    g.moveTo(6, -2);
    g.quadraticCurveTo(14 - rx * 0.5, 4.5, 19 - rx, -7);
    g.stroke();
    g.strokeStyle = PAL.hemp;
    g.lineWidth = 2.1;
    g.stroke();
    g.restore();

    // Neat pyramid of 3 glossy iron cannonballs resting beside dock edge
    for (const [bx, by] of [[-18, 3.8], [-10, 4.2], [-14, -1.8]]) {
      const cb = new Path2D();
      cb.arc(bx, by, 4.6, 0, TAU);
      drawInkShape(g, cb, {
        fill: PAL.iron,
        shade: PAL.ironDark,
        outline: PAL.ink,
        lw: 1.5,
        offset: 1.8,
      });
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(bx - 1.5, by - 1.7, 1.4, 0.75, -0.5, 0, TAU);
      g.fill();
    }

    // ── Recoiling Gun Carriage & Bronze Barrel Assembly ──
    g.save();
    g.translate(-rx, 0);

    // 3. Far carriage cheek & far spoked wheel (3/4 anime perspective depth!)
    g.save();
    g.translate(4, -3.5);
    g.fillStyle = PAL.woodShade;
    g.strokeStyle = PAL.ink;
    g.lineWidth = 1.8;
    g.beginPath();
    g.arc(9, 2.5, 7.2, 0, TAU);
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(-10, 3.0, 6.2, 0, TAU);
    g.fill();
    g.stroke();
    g.restore();

    // 4. Stepped Naval Hardwood Gun-Carriage Cheek (back-facing wooden frame)
    const carriage = new Path2D();
    carriage.moveTo(-20, 3);
    carriage.lineTo(-20, -4);
    carriage.lineTo(-14, -4);
    carriage.lineTo(-14, -8.5);
    carriage.lineTo(-7.5, -8.5);
    carriage.lineTo(-7.5, -13);
    carriage.lineTo(-1.5, -13);
    carriage.lineTo(-1.5, -18.5);
    carriage.lineTo(13, -18.5);
    carriage.quadraticCurveTo(17.5, -18.5, 18.5, -12.5);
    carriage.lineTo(19.5, 2.5);
    carriage.closePath();

    drawInkShape(g, carriage, {
      fill: PAL.wood,
      shade: PAL.woodShade,
      outline: PAL.ink,
      lw: 2.1,
      lightX: -0.45,
      lightY: -0.88,
      offset: 2.8,
      rim: PAL.woodLight,
    });

    // Subtle wood plank seam & brass iron bolts on carriage cheek
    g.strokeStyle = PAL.ink;
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(-17, -1.5);
    g.lineTo(16, -1.5);
    g.moveTo(-11, -6.5);
    g.lineTo(16, -6.5);
    g.stroke();

    for (const [vx, vy] of [[-11, -3.5], [1, -10.5], [12, -11.5], [13.5, -3.5]]) {
      g.fillStyle = PAL.gold;
      g.strokeStyle = PAL.ink;
      g.lineWidth = 0.95;
      g.beginPath();
      g.arc(vx, vy, 1.55, 0, TAU);
      g.fill();
      g.stroke();
    }

    // 5. Ornate Flared Bronze Naval Barrel (pivots on trunnion!)
    g.save();
    g.translate(2, -21);
    g.rotate(ang);

    // Ornate cascabel pommel knob & neck ring at breech
    const cascabel = new Path2D();
    cascabel.arc(-20.5, 0, 4.1, 0, TAU);
    drawInkShape(g, cascabel, {
      fill: PAL.goldMid,
      shade: PAL.goldDeep,
      outline: PAL.ink,
      lw: 1.8,
      offset: 1.6,
    });

    // Main tapered bronze-iron culverin silhouette with graceful flared tulip muzzle
    const barrel = new Path2D();
    barrel.moveTo(-17, -7.8);
    // Breech curve tapering toward chase
    barrel.bezierCurveTo(-9, -8.5, 8, -6.6, 21.5, -5.6);
    // Tulip bell muzzle flare (upper lip)
    barrel.quadraticCurveTo(25.5, -5.6, 28.5, -7.8);
    barrel.quadraticCurveTo(31.2, -8.0, 31.8, -5.5);
    // Muzzle face arc
    barrel.quadraticCurveTo(33.2, 0, 31.8, 5.5);
    // Tulip bell muzzle flare (lower lip)
    barrel.quadraticCurveTo(31.2, 8.0, 28.5, 7.8);
    barrel.quadraticCurveTo(25.5, 5.6, 21.5, 5.6);
    // Lower tapered chase back to breech
    barrel.bezierCurveTo(8, 6.6, -9, 8.5, -17, 7.8);
    barrel.quadraticCurveTo(-19.5, 0, -17, -7.8);
    barrel.closePath();

    // Exterior ink + rich bronze/gunmetal multi-tone metallic cel shading
    g.strokeStyle = PAL.ink;
    g.lineWidth = 4.2;
    g.stroke(barrel);

    g.save();
    g.clip(barrel);
    // Metallic cylindrical cel gradient along barrel cross-section
    const bGrad = g.createLinearGradient(0, -9, 0, 9);
    bGrad.addColorStop(0, PAL.bronzeLight);
    bGrad.addColorStop(0.24, PAL.bronze);
    bGrad.addColorStop(0.55, PAL.iron);
    bGrad.addColorStop(0.84, PAL.ironDark);
    bGrad.addColorStop(1, '#1a1733');
    g.fillStyle = bGrad;
    g.fill(barrel);

    // Crisp anime upper specular sheen strip running down the bronze barrel ridge
    g.fillStyle = PAL.goldLight;
    g.globalAlpha = 0.68;
    g.beginPath();
    g.moveTo(-15, -5.4);
    g.lineTo(25, -4.1);
    g.lineTo(25, -2.5);
    g.lineTo(-15, -3.5);
    g.closePath();
    g.fill();
    g.globalAlpha = 1;

    // Hot orange heat-glow inside muzzle after firing!
    if (cannon.heat > 0.04) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      const hg = g.createLinearGradient(14, 0, 33, 0);
      hg.addColorStop(0, 'rgba(255, 110, 30, 0)');
      hg.addColorStop(1, `rgba(255, 150, 45, ${0.75 * cannon.heat})`);
      g.fillStyle = hg;
      g.fill(barrel);
      g.restore();
    }
    g.restore();

    // 3 Raised Ornate Brass Reinforcement Bands (Astragals)
    for (const [bx, bw, bh] of [[-13.5, 4.2, 9.0], [3.5, 3.8, 7.6], [22.8, 3.6, 7.2]]) {
      const band = new Path2D();
      band.roundRect(bx, -bh, bw, bh * 2, 1.8);
      drawInkShape(g, band, {
        fill: PAL.gold,
        shade: PAL.goldDeep,
        outline: PAL.ink,
        lw: 1.55,
        lightX: -0.3,
        lightY: -0.95,
        offset: 2.2,
        rim: PAL.goldLight,
      });
    }

    // Dark foreshortened muzzle bore opening
    g.fillStyle = cannon.heat > 0.1 ? `rgb(${Math.round(50 + cannon.heat * 205)}, ${Math.round(30 + cannon.heat * 115)}, 35)` : '#14112e';
    g.strokeStyle = PAL.ink;
    g.lineWidth = 1.5;
    g.beginPath();
    g.ellipse(31.2, 0, 2.2, 5.1, 0, 0, TAU);
    g.fill();
    g.stroke();

    // Embossed Gilded Jolly-Neko Skull-Cat Crest Emblem on barrel waist!
    g.fillStyle = PAL.crimsonShade;
    g.strokeStyle = PAL.gold;
    g.lineWidth = 1.3;
    g.beginPath();
    g.ellipse(-4.5, 0.5, 5.2, 4.8, 0, 0, TAU);
    g.fill();
    g.stroke();
    drawJollyNekoCrest(g, -4.5, 0.3, 3.6, { lw: 0.9, showBones: false });

    // Heavy Brass Trunnion Bracket Pin anchoring barrel to carriage
    g.fillStyle = PAL.gold;
    g.strokeStyle = PAL.ink;
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(1.2, 3.6, 3.2, 0, TAU);
    g.fill();
    g.stroke();

    // Braided Fuse emerging from brass vent/touchhole atop breech
    const fuseTipX = -15.5 + Math.sin(t * 9) * 0.7;
    const fuseTipY = -16.8 + Math.cos(t * 7) * 0.5;
    g.fillStyle = PAL.goldMid;
    g.strokeStyle = PAL.ink;
    g.lineWidth = 1.3;
    g.beginPath();
    g.roundRect(-13.2, -10.2, 4.4, 2.8, 1);
    g.fill();
    g.stroke();

    g.strokeStyle = PAL.ink;
    g.lineWidth = 3.4;
    g.beginPath();
    g.moveTo(-11, -10);
    g.quadraticCurveTo(-11.5, -15, fuseTipX, fuseTipY);
    g.stroke();
    g.strokeStyle = PAL.hempLight;
    g.lineWidth = 1.5;
    g.stroke();

    // Live sizzling spark fountain on dock cannon fuse!
    drawFuseSparkFountain(g, fuseTipX, fuseTipY, t, {
      scale: 0.74,
      intensity: 0.75 + cannon.fuseFlare * 1.15,
      seed: 31,
      sparkCount: 6,
      danger: cannon.fuseFlare > 0.3,
    });

    // Muzzle blast starburst flash right on the cannon mouth during firing
    if (cannon.muzzleFlashT > 0) {
      const fk = 1 - cannon.muzzleFlashT / cannon.muzzleFlashDur;
      drawStarburst(g, 36, 0, {
        radius: 26,
        spikes: 11,
        rot: 0.25,
        progress: fk,
        coreColor: '#ffffff',
        shadeColor: PAL.gold,
        accentColor: PAL.fireOuter,
        inkColor: PAL.ink,
      });
    }

    g.restore(); // end barrel transform

    // 6. Two Foreground Spoked Hardwood Naval Carriage Wheels (rotate physically with recoil!)
    const drawSpokedWheel = (wx, wy, rad) => {
      g.save();
      g.translate(wx, wy);
      g.rotate(cannon.wheelAngle);

      // Iron outer tire + hardwood felloe rim
      g.fillStyle = PAL.iron;
      g.strokeStyle = PAL.ink;
      g.lineWidth = 2.0;
      g.beginPath();
      g.arc(0, 0, rad, 0, TAU);
      g.fill();
      g.stroke();

      g.fillStyle = PAL.wood;
      g.beginPath();
      g.arc(0, 0, rad * 0.84, 0, TAU);
      g.fill();
      g.stroke();

      // Cut inner wheel hollow to expose spokes cleanly
      g.fillStyle = '#252142';
      g.beginPath();
      g.arc(0, 0, rad * 0.62, 0, TAU);
      g.fill();

      // 6 Tapered Hardwood Spokes
      g.strokeStyle = PAL.ink;
      g.lineWidth = 2.7;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(Math.cos(a) * rad * 0.72, Math.sin(a) * rad * 0.72);
        g.stroke();
      }
      g.strokeStyle = PAL.woodLight;
      g.lineWidth = 1.3;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(Math.cos(a) * rad * 0.72, Math.sin(a) * rad * 0.72);
        g.stroke();
      }

      // Inner rim ink contour
      g.strokeStyle = PAL.ink;
      g.lineWidth = 1.4;
      g.beginPath();
      g.arc(0, 0, rad * 0.62, 0, TAU);
      g.stroke();

      // Gleaming Brass Hubcap & Linchpin
      g.fillStyle = PAL.gold;
      g.strokeStyle = PAL.ink;
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(0, 0, rad * 0.3, 0, TAU);
      g.fill();
      g.stroke();
      g.fillStyle = PAL.goldLight;
      g.beginPath();
      g.arc(-rad * 0.08, -rad * 0.09, rad * 0.1, 0, TAU);
      g.fill();

      g.restore();
    };

    drawSpokedWheel(10, 0.5, 8.6);   // larger front wheel
    drawSpokedWheel(-12, 1.5, 7.2);  // smaller rear truck wheel

    g.restore(); // end recoiling assembly
    g.restore();
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  RENDER HELPER: TOWERING CEL-SHADED SPECTRAL PIRATE GALLEON (7pc ULTIMATE)
  // ═════════════════════════════════════════════════════════════════════════

  function drawSpectralGalleonBackdrop(g, W, H, waterY, b, t) {
    const tr = getGalleonTransform(b, W, H, waterY);

    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';

    // 1. Atmospheric Twilight Storm Veil over upper sky so golden lanterns & broadsides POP!
    if (tr.fogAlpha > 0.01) {
      const skyGrad = g.createLinearGradient(0, 0, 0, waterY + 26);
      skyGrad.addColorStop(0, `rgba(18, 22, 58, ${0.42 * tr.fogAlpha})`);
      skyGrad.addColorStop(0.65, `rgba(26, 48, 78, ${0.34 * tr.fogAlpha})`);
      skyGrad.addColorStop(1, `rgba(74, 178, 178, ${0.28 * tr.fogAlpha})`);
      g.fillStyle = skyGrad;
      g.fillRect(0, 0, W, waterY + 26);
    }

    // 2. Back Rolling Cel-Shaded Spectral Sea-Fog Banks along Horizon
    if (tr.fogAlpha > 0.01) {
      for (let i = 0; i < 7; i++) {
        const fx = W * (0.22 + i * 0.13) - b.t * (14 + (i % 3) * 7);
        const fy = waterY - 8 + Math.sin(t * 1.4 + i * 1.9) * 7;
        const fr = (38 + hash2(i, 7.3) * 26) * tr.scale;
        drawCelCloud(g, fx, fy, fr, {
          fill: PAL.ghostMist,
          shade: PAL.ghostMid,
          rim: '#ffffff',
          outline: PAL.ghostDeep,
          lw: 1.5,
          lobes: 5,
          seed: 40 + i,
          alpha: 0.44 * tr.fogAlpha,
        });
      }
    }

    // 3. THE TOWERING CEL-SHADED SPECTRAL PIRATE GALLEON!
    if (tr.alpha > 0.015) {
      g.save();
      g.globalAlpha = clamp(tr.alpha * 0.98, 0, 1);

      // Eerie ghostly sea-foam moonlight aura behind silhouette
      g.save();
      g.globalCompositeOperation = 'lighter';
      const auraR = 175 * tr.scale;
      const ag = g.createRadialGradient(tr.x, tr.y - 68 * tr.scale, 18 * tr.scale, tr.x, tr.y - 68 * tr.scale, auraR);
      ag.addColorStop(0, 'rgba(104, 248, 232, 0.36)');
      ag.addColorStop(0.55, 'rgba(62, 168, 195, 0.16)');
      ag.addColorStop(1, 'rgba(30, 60, 120, 0)');
      g.fillStyle = ag;
      g.beginPath();
      g.ellipse(tr.x, tr.y - 68 * tr.scale, auraR * 1.15, auraR * 0.88, 0, 0, TAU);
      g.fill();
      g.restore();

      g.translate(tr.x, tr.y);
      g.rotate(tr.pitch);
      g.scale(tr.scale, tr.scale);

      const windWave = Math.sin(t * 7.5);
      const windWave2 = Math.cos(t * 9.2);

      // ── 3A. Standing Rigging Stays & Shroud Ratline Webs (behind sails) ──
      g.strokeStyle = 'rgba(29, 26, 74, 0.72)';
      g.lineWidth = 1.25;
      // Forestay, mainstay, backstay diagonal lines
      g.beginPath();
      g.moveTo(-162, -46); g.lineTo(-56, -126); // bowsprit -> foremast top
      g.moveTo(-140, -38); g.lineTo(-4, -162);  // bowsprit -> mainmast top
      g.moveTo(-56, -126); g.lineTo(-4, -162);  // fore -> main stay
      g.moveTo(-4, -162);  g.lineTo(58, -122);  // main -> mizzen stay
      g.moveTo(58, -122);  g.lineTo(106, -54);  // mizzen -> stern castle
      g.stroke();

      // Shroud ratlines on main & fore masts
      for (const [mx, topY, botY] of [[-56, -120, -28], [-4, -152, -26], [58, -118, -36]]) {
        g.strokeStyle = 'rgba(29, 26, 74, 0.55)';
        g.lineWidth = 1.1;
        g.beginPath();
        g.moveTo(mx, topY); g.lineTo(mx - 12, botY);
        g.moveTo(mx, topY); g.lineTo(mx + 12, botY);
        for (let r = 1; r <= 5; r++) {
          const u = r / 6;
          const ry = lerp(topY, botY, u);
          const hw = 12 * u;
          g.moveTo(mx - hw, ry);
          g.lineTo(mx + hw, ry);
        }
        g.stroke();
      }

      // ── 3B. Three Tall Timber Masts & Slatted Crow's Nests ──
      const drawMast = (mx, baseY, topY, wBot) => {
        const mp = new Path2D();
        mp.moveTo(mx - wBot * 0.5, baseY);
        mp.lineTo(mx - wBot * 0.24, topY);
        mp.lineTo(mx + wBot * 0.24, topY);
        mp.lineTo(mx + wBot * 0.5, baseY);
        mp.closePath();
        drawInkShape(g, mp, {
          fill: PAL.wood,
          shade: PAL.hullShade,
          outline: PAL.ink,
          lw: 1.8,
          offset: 1.8,
        });
      };
      drawMast(-56, -24, -138, 6.2); // Foremast
      drawMast(-4,  -22, -176, 7.6); // Mainmast (tallest!)
      drawMast(58,  -32, -132, 5.8); // Mizzenmast

      // ── 3C. Helper for Billowing Tattered Crimson/Ivory Pirate Sails ──
      const drawBillowingSail = (cx, topY, botY, halfW, opts = {}) => {
        const {
          bulge = 22,
          stripe = true,
          crest = false,
          seed = 1,
          phase = 0,
        } = opts;

        const h = botY - topY;
        const flutter = Math.sin(t * 8.5 + phase) * 3.5;
        const sail = new Path2D();

        // Top yard attachment edge (gentle wind-bow)
        sail.moveTo(cx - halfW, topY);
        sail.quadraticCurveTo(cx - bulge * 0.25, topY - 4, cx + halfW, topY);

        // Right wind-inflated billowing leech curve
        sail.bezierCurveTo(
          cx + halfW - bulge * 0.15, topY + h * 0.34,
          cx + halfW - bulge * 0.35 + flutter * 0.4, topY + h * 0.72,
          cx + halfW * 0.92, botY
        );

        // Dramatic tattered battle-worn jagged foot hem with fluttering notches!
        const notches = 5;
        for (let i = notches - 1; i >= 0; i--) {
          const u = i / notches;
          const uNext = (i + 0.5) / notches;
          const nx = lerp(cx - halfW * 1.08, cx + halfW * 0.92, u);
          const mx = lerp(cx - halfW * 1.08, cx + halfW * 0.92, uNext);
          const jagDepth = (i % 2 === 0 ? 7.5 : 4.2) + hash2(seed, i * 3.7) * 5;
          const wag = Math.sin(t * 11 + i * 1.7 + phase) * 2.2;
          sail.lineTo(mx - bulge * 0.12, botY - jagDepth + wag * 0.4);
          sail.lineTo(nx - bulge * 0.18, botY + (hash2(i, seed) - 0.3) * 5 + wag);
        }

        // Left forward-billowing belly curve catching strong sea wind!
        sail.bezierCurveTo(
          cx - halfW - bulge * 0.95 + flutter, topY + h * 0.72,
          cx - halfW - bulge * 0.72 + flutter * 0.6, topY + h * 0.3,
          cx - halfW, topY
        );
        sail.closePath();

        // Crisp anime ink outline
        g.strokeStyle = PAL.ink;
        g.lineWidth = 3.6;
        g.stroke(sail);

        g.save();
        g.clip(sail);

        // Warm weathered ivory base with moonlight-crimson cel shading
        const sGrad = g.createLinearGradient(cx - halfW - bulge, topY, cx + halfW, botY);
        sGrad.addColorStop(0, PAL.ivory);
        sGrad.addColorStop(0.52, '#f2e0c4');
        sGrad.addColorStop(1, '#9d8cb5');
        g.fillStyle = sGrad;
        g.fill(sail);

        // Bold vertical / arched crimson pirate stripes following sail curvature
        if (stripe) {
          g.fillStyle = PAL.crimson;
          const stripeCount = 3;
          for (let s = 0; s < stripeCount; s++) {
            const su = -0.62 + s * 0.62;
            const sx = cx + su * halfW;
            const sw = halfW * 0.28;
            g.beginPath();
            g.moveTo(sx - sw * 0.5, topY - 4);
            g.quadraticCurveTo(sx - sw * 0.5 - bulge * 0.62, topY + h * 0.52, sx - sw * 0.5 - bulge * 0.18, botY + 8);
            g.lineTo(sx + sw * 0.5 - bulge * 0.18, botY + 8);
            g.quadraticCurveTo(sx + sw * 0.5 - bulge * 0.62, topY + h * 0.52, sx + sw * 0.5, topY - 4);
            g.closePath();
            g.fill();
          }
        }

        // Cel-shaded shadow fold along lower-right belly & spectral rim along leading wind edge
        g.fillStyle = 'rgba(29, 26, 74, 0.28)';
        g.beginPath();
        g.moveTo(cx + halfW * 0.25, topY - 6);
        g.quadraticCurveTo(cx + halfW * 0.05, topY + h * 0.55, cx - halfW * 0.1, botY + 10);
        g.lineTo(cx + halfW + 20, botY + 10);
        g.lineTo(cx + halfW + 20, topY - 6);
        g.closePath();
        g.fill();

        // Moonlight cyan rim highlight catching leading curved belly
        g.strokeStyle = PAL.ghostTeal;
        g.lineWidth = 2.6;
        g.globalAlpha = 0.65;
        g.beginPath();
        g.moveTo(cx - halfW + 2, topY + 2);
        g.bezierCurveTo(
          cx - halfW - bulge * 0.65 + flutter * 0.6, topY + h * 0.3,
          cx - halfW - bulge * 0.88 + flutter, topY + h * 0.7,
          cx - halfW * 0.98, botY - 4
        );
        g.stroke();
        g.globalAlpha = 1;

        // Painted Jolly-Neko Pirate Captain Emblem right on the towering mainsail!
        if (crest) {
          drawJollyNekoCrest(g, cx - bulge * 0.34, topY + h * 0.46, 13.5, {
            skullFill: PAL.ivory,
            skullShade: '#d4c3b4',
            ink: PAL.ink,
            lw: 1.8,
            showBones: true,
          });
        }

        g.restore();

        // Horizontal wooden spar / yardarm with gilded end-caps
        g.strokeStyle = PAL.ink;
        g.lineWidth = 4.2;
        g.beginPath();
        g.moveTo(cx - halfW - 6, topY);
        g.lineTo(cx + halfW + 6, topY);
        g.stroke();
        g.strokeStyle = PAL.woodLight;
        g.lineWidth = 1.8;
        g.stroke();
      };

      // Curved Bowsprit Jib Sail billowing beneath the bowsprit
      const jib = new Path2D();
      jib.moveTo(-152, -44);
      jib.quadraticCurveTo(-132, -74, -84, -88);
      jib.quadraticCurveTo(-108, -56, -104, -34);
      jib.quadraticCurveTo(-130, -34, -152, -44);
      jib.closePath();
      drawInkShape(g, jib, {
        fill: PAL.ivory,
        shade: '#b59db8',
        outline: PAL.ink,
        lw: 2.0,
        offset: 3.0,
        rim: PAL.ghostTeal,
      });

      // Foremast Tiered Sails (2 tiers)
      drawBillowingSail(-56, -86, -34, 24, { bulge: 21, stripe: true, seed: 11, phase: 0.5 });
      drawBillowingSail(-56, -124, -90, 17, { bulge: 15, stripe: false, seed: 12, phase: 1.2 });

      // Mainmast Towering Tiered Sails (3 tiers — huge Jolly-Neko Mainsail!)
      drawBillowingSail(-4, -96, -30, 34, { bulge: 30, stripe: true, crest: true, seed: 21, phase: 0 });
      drawBillowingSail(-4, -138, -100, 25, { bulge: 22, stripe: true, seed: 22, phase: 0.8 });
      drawBillowingSail(-4, -166, -142, 16, { bulge: 14, stripe: false, seed: 23, phase: 1.6 });

      // Mizzenmast Aft Sails (2 tiers)
      drawBillowingSail(58, -94, -46, 22, { bulge: 18, stripe: true, seed: 31, phase: 2.0 });
      drawBillowingSail(58, -124, -98, 15, { bulge: 13, stripe: false, seed: 32, phase: 2.6 });

      // Crow's Nest Platforms on Fore & Main Masts
      for (const [nx, ny, nw] of [[-56, -126, 9], [-4, -167, 11], [58, -125, 8]]) {
        const nest = new Path2D();
        nest.moveTo(nx - nw, ny - 5);
        nest.lineTo(nx + nw, ny - 5);
        nest.lineTo(nx + nw * 0.72, ny + 3);
        nest.lineTo(nx - nw * 0.72, ny + 3);
        nest.closePath();
        drawInkShape(g, nest, {
          fill: PAL.wood,
          shade: PAL.hullShade,
          outline: PAL.ink,
          lw: 1.6,
          offset: 1.5,
        });
      }

      // Whipping Crimson & Gold Jolly-Neko Pennant Flag atop Mainmast!
      const flag = new Path2D();
      flag.moveTo(-4, -176);
      flag.bezierCurveTo(
        -22, -182 + windWave * 4.5,
        -42, -174 - windWave2 * 5,
        -60, -180 + windWave * 6
      );
      flag.lineTo(-48, -172 + windWave2 * 4);
      flag.lineTo(-56, -165 + windWave * 5);
      flag.bezierCurveTo(
        -38, -166 - windWave2 * 4,
        -20, -168 + windWave * 3.5,
        -4, -166
      );
      flag.closePath();
      drawInkShape(g, flag, {
        fill: PAL.crimson,
        shade: PAL.crimsonShade,
        outline: PAL.ink,
        lw: 1.7,
        offset: 2.0,
        rim: PAL.gold,
      });

      // ── 3D. Curved Bowsprit Timber & Sculpted Gilded Feline Figurehead ──
      const sprit = new Path2D();
      sprit.moveTo(-98, -22);
      sprit.lineTo(-168, -48);
      sprit.lineTo(-166, -42);
      sprit.lineTo(-94, -14);
      sprit.closePath();
      drawInkShape(g, sprit, {
        fill: PAL.wood,
        shade: PAL.hullShade,
        outline: PAL.ink,
        lw: 1.9,
        offset: 1.8,
      });

      // Sculpted Gilded Feline (Koma-Neko) Figurehead leaping proudly off the prow!
      const fig = new Path2D();
      fig.moveTo(-96, -24);
      fig.quadraticCurveTo(-114, -30, -124, -40); // chest & leaping chin
      fig.lineTo(-121, -47);                      // left cat ear
      fig.lineTo(-116, -42);                      // ear valley
      fig.lineTo(-112, -48);                      // right cat ear
      fig.quadraticCurveTo(-108, -36, -98, -30);  // arched feline neck
      fig.quadraticCurveTo(-92, -26, -96, -24);
      fig.closePath();
      drawInkShape(g, fig, {
        fill: PAL.gold,
        shade: PAL.goldDeep,
        outline: PAL.ink,
        lw: 1.6,
        offset: 1.6,
        rim: PAL.goldLight,
      });

      // ── 3E. Curved Multi-Deck Timber Hull & Ornate Lantern Stern Castle ──
      const hull = new Path2D();
      // Start at curved prow cutwater stemhead
      hull.moveTo(-104, -27);
      // Graceful dipping sheer line along forecastle -> waist gun-deck -> rising quarterdeck -> towering stern poop castle!
      hull.bezierCurveTo(-76, -18, -32, -16, 18, -21);
      hull.bezierCurveTo(46, -24, 68, -35, 86, -46);
      // Ornate curved poop deck taffrail crown
      hull.lineTo(112, -52);
      hull.quadraticCurveTo(118, -38, 112, -20);
      // Tiered stern gallery curve sweeping down to waterline sternpost
      hull.bezierCurveTo(116, -12, 108, 4, 96, 14);
      // Keel waterline curve sweeping smoothly forward to curved cutwater bow
      hull.bezierCurveTo(42, 20, -45, 20, -88, 12);
      hull.bezierCurveTo(-100, 4, -108, -12, -104, -27);
      hull.closePath();

      // Exterior crisp anime ink contour
      g.strokeStyle = PAL.ink;
      g.lineWidth = 4.6;
      g.stroke(hull);

      g.save();
      g.clip(hull);

      // Deep spectral galleon cel-shaded hull gradient
      const hGrad = g.createLinearGradient(0, -52, 0, 22);
      hGrad.addColorStop(0, PAL.hullLit);
      hGrad.addColorStop(0.54, '#1e1f4a');
      hGrad.addColorStop(1, PAL.hullShade);
      g.fillStyle = hGrad;
      g.fill(hull);

      // Horizontal curved timber strakes & gilded decorative hull wales!
      g.strokeStyle = PAL.goldMid;
      g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(-106, -16);
      g.bezierCurveTo(-50, -7, 25, -8, 114, -28);
      g.stroke();

      g.strokeStyle = PAL.gold;
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(-104, -24);
      g.bezierCurveTo(-50, -15, 24, -17, 113, -44);
      g.stroke();

      // Subtle dark horizontal plank seams
      g.strokeStyle = 'rgba(12, 10, 32, 0.55)';
      g.lineWidth = 1.2;
      for (const dy of [-1, 6]) {
        g.beginPath();
        g.moveTo(-102, dy);
        g.bezierCurveTo(-40, dy + 5, 35, dy + 4, 108, dy - 8);
        g.stroke();
      }

      // Eerie cyan moonlight top rim along hull rail
      g.strokeStyle = PAL.ghostTeal;
      g.lineWidth = 2.2;
      g.globalAlpha = 0.65;
      g.beginPath();
      g.moveTo(-104, -26);
      g.bezierCurveTo(-76, -17, -32, -15, 18, -20);
      g.bezierCurveTo(46, -23, 68, -34, 86, -45);
      g.lineTo(111, -51);
      g.stroke();
      g.globalAlpha = 1;

      g.restore();

      // Ornate Quarterdeck Balustrade Railings
      g.strokeStyle = PAL.gold;
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(64, -36); g.lineTo(111, -55);
      for (let i = 0; i <= 5; i++) {
        const u = i / 5;
        const rx = lerp(66, 109, u);
        const ry = lerp(-34, -52, u);
        g.moveTo(rx, ry);
        g.lineTo(rx, ry - 4.5);
      }
      g.stroke();

      // ── 3F. Glowing Golden Lantern Stern Castle Windows & Hanging Poop Lanterns ──
      const flicker = 0.86 + 0.14 * Math.sin(t * 22);
      // Warm additive cabin glow halo
      g.save();
      g.globalCompositeOperation = 'lighter';
      const cg = g.createRadialGradient(95, -31, 2, 95, -31, 34);
      cg.addColorStop(0, `rgba(255, 224, 112, ${0.72 * flicker})`);
      cg.addColorStop(0.5, `rgba(255, 160, 42, ${0.32 * flicker})`);
      cg.addColorStop(1, 'rgba(255, 120, 20, 0)');
      g.fillStyle = cg;
      g.beginPath();
      g.arc(95, -31, 34, 0, TAU);
      g.fill();
      g.restore();

      // Arched mullioned stern windows (2 glowing tiers!)
      for (const [wx, wy, ww, wh] of [
        [77, -34, 6.5, 8.5],
        [86, -37, 7.0, 9.2],
        [96, -40, 7.5, 9.8],
        [105, -42, 6.0, 8.8],
        [84, -22, 6.2, 6.8],
        [94, -24, 6.8, 7.2],
      ]) {
        g.fillStyle = PAL.goldLight;
        g.strokeStyle = PAL.goldMid;
        g.lineWidth = 1.3;
        g.beginPath();
        g.roundRect(wx - ww * 0.5, wy - wh * 0.5, ww, wh, [3, 3, 1, 1]);
        g.fill();
        g.stroke();
        // Delicate dark window mullion cross
        g.strokeStyle = PAL.ink;
        g.lineWidth = 0.75;
        g.beginPath();
        g.moveTo(wx, wy - wh * 0.5);
        g.lineTo(wx, wy + wh * 0.5);
        g.stroke();
      }

      // Two Swaying Hanging Golden Stern Poop Lanterns atop the Stern Crest!
      for (const [lx, ly, ph] of [[113, -55, 0], [100, -53, 1.4]]) {
        const sway = Math.sin(t * 4.5 + ph) * 2.2;
        g.strokeStyle = PAL.gold;
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(lx - 3, ly + 4);
        g.quadraticCurveTo(lx + 1, ly - 5, lx + sway, ly - 6);
        g.stroke();

        // Additive lantern glow orb
        g.save();
        g.globalCompositeOperation = 'lighter';
        const lg = g.createRadialGradient(lx + sway, ly - 2, 1, lx + sway, ly - 2, 16);
        lg.addColorStop(0, '#ffffff');
        lg.addColorStop(0.35, `rgba(255, 210, 75, ${0.85 * flicker})`);
        lg.addColorStop(1, 'rgba(255, 140, 20, 0)');
        g.fillStyle = lg;
        g.beginPath();
        g.arc(lx + sway, ly - 2, 16, 0, TAU);
        g.fill();
        g.restore();

        // Lantern hex cage
        g.fillStyle = PAL.goldLight;
        g.strokeStyle = PAL.ink;
        g.lineWidth = 1.3;
        g.beginPath();
        g.roundRect(lx + sway - 3.2, ly - 5.5, 6.4, 7.8, 2);
        g.fill();
        g.stroke();
      }

      // ── 3G. Staggered Flashing Broadside Gunports! ──
      for (let i = 0; i < GALLEON_GUNPORTS.length; i++) {
        const port = GALLEON_GUNPORTS[i];
        const flashAmt = b.portFlash[i] || 0;

        // Raised open wooden gunport lid above port
        g.fillStyle = PAL.wood;
        g.strokeStyle = PAL.ink;
        g.lineWidth = 1.15;
        g.beginPath();
        g.rect(port.lx - 4.2, port.ly - 7.8, 8.4, 3.2);
        g.fill();
        g.stroke();

        // Recessed gunport frame (flares molten orange-gold when firing!)
        g.fillStyle = flashAmt > 0.08 ? PAL.fireMid : '#0e0c26';
        g.strokeStyle = PAL.goldMid;
        g.lineWidth = 1.4;
        g.beginPath();
        g.rect(port.lx - 4.0, port.ly - 4.2, 8.0, 7.6);
        g.fill();
        g.stroke();

        // Protruding mini bronze cannon barrel mouth
        g.fillStyle = PAL.bronze;
        g.strokeStyle = PAL.ink;
        g.lineWidth = 1.1;
        g.beginPath();
        g.arc(port.lx, port.ly - 0.2, 2.5, 0, TAU);
        g.fill();
        g.stroke();

        // Explosive broadside muzzle starburst flash right on the firing port!
        if (flashAmt > 0.04) {
          drawStarburst(g, port.lx, port.ly + 2, {
            radius: 18 + flashAmt * 14,
            spikes: 11,
            rot: i * 0.7 + t * 4,
            progress: clamp(1 - flashAmt, 0.04, 0.96),
            coreColor: '#ffffff',
            shadeColor: PAL.gold,
            accentColor: PAL.fireOuter,
            inkColor: PAL.ink,
          });
        }
      }

      // ── 3H. Frothy Spectral Bow Wave & Waterline Wake Cushion ──
      g.fillStyle = PAL.ghostMist;
      g.strokeStyle = PAL.ink;
      g.lineWidth = 1.8;
      g.globalAlpha = 0.85 * tr.alpha;
      g.beginPath();
      g.moveTo(-104, 14);
      g.quadraticCurveTo(-84, 3 + Math.sin(t * 8) * 2.5, -62, 12);
      g.quadraticCurveTo(-24, 8 + Math.cos(t * 7) * 2, 14, 14);
      g.quadraticCurveTo(56, 9 + Math.sin(t * 6) * 2, 102, 13);
      g.quadraticCurveTo(20, 22, -104, 14);
      g.closePath();
      g.fill();
      g.stroke();

      g.restore(); // end galleon transform
    }

    // 4. Foreground Wispy Sea-Fog Bank sweeping across keel so galleon sits IN the ocean mist!
    if (tr.fogAlpha > 0.01) {
      for (let i = 0; i < 5; i++) {
        const fx = W * (0.28 + i * 0.16) + Math.sin(t * 0.8 + i) * 18 - b.t * 10;
        const fy = waterY + 14 + (i % 2) * 8;
        const fr = (26 + hash2(i * 3.1, 2.7) * 18) * tr.scale;
        drawCelCloud(g, fx, fy, fr, {
          fill: '#e6fffb',
          shade: '#7bc7d4',
          rim: '#ffffff',
          outline: PAL.ghostDeep,
          lw: 1.3,
          lobes: 4,
          seed: 90 + i,
          alpha: 0.38 * tr.fogAlpha,
        });
      }
    }

    g.restore();
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  CONTRACT METHODS
  // ═════════════════════════════════════════════════════════════════════════

  return {
    id: 'set03_pirate',

    update(rawDt, ctx) {
      const dt = clamp(Number(rawDt) || 0, 0, 0.05);
      syncLayout(ctx);
      timeNow += dt;
      const vfx = ctx?.vfx;

      // 1. Dock Cannon spring recoil physics & smooth target aim tracking
      const subSteps = Math.max(1, Math.ceil(dt / 0.008));
      const h = dt / subSteps;
      for (let s = 0; s < subSteps; s++) {
        // Horizontal recoil spring
        cannon.recoilV += (-220 * cannon.recoilX - 16 * cannon.recoilV) * h;
        cannon.recoilX += cannon.recoilV * h;
        // Upward pitch kick spring
        cannon.pitchV += (-260 * cannon.pitchKick - 17 * cannon.pitchV) * h;
        cannon.pitchKick += cannon.pitchV * h;
      }
      if (Math.abs(cannon.recoilX) < 0.01 && Math.abs(cannon.recoilV) < 0.05) {
        cannon.recoilX = 0;
        cannon.recoilV = 0;
      }
      cannon.wheelAngle = -cannon.recoilX / 8.5;
      cannon.heat = Math.max(0, cannon.heat - dt * 0.85);
      cannon.fuseFlare = Math.max(0, cannon.fuseFlare - dt * 2.2);
      if (cannon.muzzleFlashT > 0) cannon.muzzleFlashT = Math.max(0, cannon.muzzleFlashT - dt);

      // Gently track primary fishing line bobber with barrel elevation
      const line0 = ctx?.lines?.[0];
      let targetAim = -0.28 + Math.sin(timeNow * 1.4) * 0.025;
      if (line0 && line0.phase !== 'idle') {
        const bx = resolvePx(line0.xNorm, stageW, 0.62);
        const by = resolvePx(line0.yNorm, stageH, 0.72);
        const { cx, cy } = getCannonBase();
        const rawAng = Math.atan2(by - cy - 55, Math.max(80, bx - cx));
        targetAim = clamp(rawAng - 0.28, -0.44, -0.14);
      }
      cannon.aimAngle = lerp(cannon.aimAngle, targetAim, clamp(dt * 4, 0, 1));

      // Occasional ambient dock cannon fuse/muzzle smoke curl when 2pc+ equipped
      if ((ctx?.tierCount || 0) >= 2) {
        cannon.idlePuffTimer -= dt;
        if (cannon.idlePuffTimer <= 0) {
          cannon.idlePuffTimer = cannon.heat > 0.1 ? 0.16 : 1.35 + Math.random() * 1.2;
          const muz = getCannonMuzzle();
          pushBounded(smokePuffs, {
            x: muz.x,
            y: muz.y - 2,
            vx: 8 + Math.random() * 14,
            vy: -18 - Math.random() * 14,
            size: (cannon.heat > 0.1 ? 7.5 : 4.2) * stageScale,
            t: 0,
            dur: cannon.heat > 0.1 ? 0.72 : 0.95,
            seed: nextSeed(),
            warm: cannon.heat > 0.1 ? 0.6 : 0.1,
            layer: 'back',
          }, MAX_SMOKE);
        }

        // Occasional physical ember spitting off dock cannon fuse
        if (Math.random() < dt * (cannon.fuseFlare > 0.2 ? 22 : 6)) {
          const { cx, cy, sc } = getCannonBase();
          const ang = -Math.PI * 0.62 + (Math.random() - 0.5) * 1.2;
          const spd = (35 + Math.random() * 55) * sc;
          pushBounded(fuseEmbers, {
            x: cx - (cannon.recoilX + 12) * sc,
            y: cy - 34 * sc,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            t: 0,
            life: 0.32 + Math.random() * 0.28,
            size: (1.5 + Math.random() * 1.6) * sc,
          }, MAX_FUSE_EMBERS);
        }
      }

      // 2. Step 7pc ULTIMATE 【幽灵舰队齐射】 3.2s Cinematic Choreography
      if (barrage) {
        barrage.t += dt;

        // Decay gunport muzzle flash glow timers
        for (let i = 0; i < barrage.portFlash.length; i++) {
          if (barrage.portFlash[i] > 0) {
            barrage.portFlash[i] = Math.max(0, barrage.portFlash[i] - dt * 3.4);
          }
        }

        // Fire the 6 staggered broadside flaming cannonballs from exact moving gunports!
        const tr = getGalleonTransform(barrage, stageW, stageH, stageWaterY);
        for (let i = 0; i < BARRAGE_SHOTS.length; i++) {
          const shot = BARRAGE_SHOTS[i];
          if (!barrage.fired[i] && barrage.t >= shot.fireAt) {
            barrage.fired[i] = true;
            barrage.portFlash[shot.portIdx] = 1.0;

            const origin = getGalleonPortWorld(tr, shot.portIdx);
            const tx = stageW * shot.targetX;
            const ty = clamp(stageWaterY + stageH * shot.targetYOff, stageWaterY + 18, stageH - 28);

            // Billowing broadside gunpowder cloud rolling off the Galleon hull
            spawnGunpowderCloud(origin.x, origin.y, -26, -18, 3, 15 * tr.scale, 'back');
            vfx?.addCameraShake?.(4.5);

            // Launch perspective-scaling flaming iron cannonball from horizon into foreground water!
            pushBounded(blasts, {
              sx: origin.x,
              sy: origin.y,
              tx,
              ty,
              arcH: (78 + (i % 3) * 18) * stageScale,
              t: 0,
              dur: shot.flight,
              rStart: 4.8 * tr.scale,
              rEnd: 11.2 * stageScale,
              trail: [{ x: origin.x, y: origin.y }],
              impacted: false,
              isBarrage: true,
              geyserH: shot.geyserH,
              seed: nextSeed(),
            }, MAX_BLASTS);
          }
        }

        // Peak Climax Beat (t >= 1.56s): Impact Frame + Crimson-Gold ドン! Calligraphy Stamp!
        if (!barrage.stampTriggered && barrage.t >= 1.56) {
          barrage.stampTriggered = true;
          barrage.stampActive = true;
          barrage.stampT = 0;
          barrage.stampScale = 2.35;
          barrage.stampVel = -14;
          vfx?.triggerImpactFrame?.(0.14, 'crimson', 0.045);
          vfx?.addCameraShake?.(16);
        }

        // Spring overshoot physics for the bold crimson-gold ドン! calligraphy stamp
        if (barrage.stampActive) {
          barrage.stampT += dt;
          for (let s = 0; s < subSteps; s++) {
            barrage.stampVel += (-480 * (barrage.stampScale - 1) - 18 * barrage.stampVel) * h;
            barrage.stampScale += barrage.stampVel * h;
          }
        }

        // Celebratory glittering gold doubloon aftermath rain (t = 1.9s .. 2.75s)
        if (barrage.t > 1.85 && barrage.t < 2.75 && Math.random() < dt * 16) {
          pushBounded(splinters, {
            kind: 'doubloon',
            x: stageW * (0.34 + Math.random() * 0.56),
            y: stageWaterY - 95 - Math.random() * 65,
            vx: (Math.random() - 0.5) * 48,
            vy: 45 + Math.random() * 65,
            grav: 240,
            size: (4.6 + Math.random() * 2.5) * stageScale,
            rot: Math.random() * TAU,
            vrot: (Math.random() - 0.5) * 7,
            spinSpeed: 10 + Math.random() * 6,
            ph: Math.random() * TAU,
            t: 0,
            life: 0.95 + Math.random() * 0.4,
            seed: nextSeed(),
          }, MAX_SPLINTERS);
        }

        if (barrage.t >= barrage.dur) {
          barrage = null;
        }
      }

      // 3. Step flying cannonballs & trigger explosive water geysers on impact
      let w = 0;
      for (let i = 0; i < blasts.length; i++) {
        const bl = blasts[i];
        bl.t += dt;
        const k = clamp(bl.t / bl.dur, 0, 1);
        const px = lerp(bl.sx, bl.tx, k);
        const py = lerp(bl.sy, bl.ty, k) - Math.sin(k * Math.PI) * bl.arcH;

        bl.trail.push({ x: px, y: py });
        if (bl.trail.length > 14) bl.trail.shift();

        // Occasional detaching smoke puff along flight arc
        if (Math.random() < dt * 22 && k < 0.92) {
          pushBounded(smokePuffs, {
            x: px,
            y: py,
            vx: (Math.random() - 0.5) * 18,
            vy: -14 - Math.random() * 18,
            size: lerp(bl.rStart, bl.rEnd, k) * 0.95,
            t: 0,
            dur: 0.52,
            seed: nextSeed(),
            warm: 0.55,
            layer: 'front',
          }, MAX_SMOKE);
        }

        if (k >= 1 && !bl.impacted) {
          bl.impacted = true;
          triggerCannonImpact(bl, vfx);
        } else if (!bl.impacted) {
          blasts[w++] = bl;
        }
      }
      blasts.length = w;

      // 4. Step towering water geyser columns
      w = 0;
      for (let i = 0; i < geysers.length; i++) {
        const gy = geysers[i];
        gy.t += dt;
        if (gy.t < gy.dur) geysers[w++] = gy;
      }
      geysers.length = w;

      // 5. Step wood splinters & spinning gold doubloons
      w = 0;
      for (let i = 0; i < splinters.length; i++) {
        const sp = splinters[i];
        sp.t += dt;
        if (sp.t >= sp.life) continue;
        sp.vy += sp.grav * dt;
        sp.vx *= Math.pow(0.985, dt * 60);
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.rot += sp.vrot * dt;
        splinters[w++] = sp;
      }
      splinters.length = w;

      // 6. Step cel-shaded gunpowder smoke clouds
      w = 0;
      for (let i = 0; i < smokePuffs.length; i++) {
        const sm = smokePuffs[i];
        sm.t += dt;
        if (sm.t < sm.dur) smokePuffs[w++] = sm;
      }
      smokePuffs.length = w;

      // 7. Step dock cannon fuse embers
      w = 0;
      for (let i = 0; i < fuseEmbers.length; i++) {
        const em = fuseEmbers[i];
        em.t += dt;
        if (em.t >= em.life) continue;
        em.vy += 170 * dt;
        em.x += em.vx * dt;
        em.y += em.vy * dt;
        fuseEmbers[w++] = em;
      }
      fuseEmbers.length = w;
    },

    /**
     * Braided golden-hemp nautical rope transitioning via a gleaming brass swivel shackle
     * into 3D interlocking gilded anchor-chain stud links with crisp #1d1a4a anime ink outlines!
     */
    drawLine(g, x0, y0, x1, y1, opts = {}) {
      const {
        t = timeNow,
        tension = 0.2,
        phase = 'waiting',
        slot = 0,
        castFrac = 1,
      } = opts;

      const dist = Math.hypot(x1 - x0, y1 - y0);
      if (dist < 2) return;

      const tens = clamp(Number(tension) || 0, 0, 1);
      const isBiting = phase === 'biting';
      const isCasting = phase === 'casting';

      // Weighted nautical catenary sag reacting cleanly to cast / wait / bite tension
      let sag;
      if (isCasting) {
        sag = lerp(18, -36, Math.sin(clamp(castFrac, 0, 1) * Math.PI));
      } else if (isBiting) {
        sag = lerp(7, 1.5, tens);
      } else {
        sag = lerp(28, 7, tens) + Math.sin(t * 2.7 + slot * 1.9) * 3.0;
      }

      const cx = (x0 + x1) * 0.5;
      const cy = (y0 + y1) * 0.5 + sag;

      // Sample curve points & cumulative arc length
      const segs = clamp(Math.round(dist / 9), 14, 40);
      const pts = [];
      let totalLen = 0;

      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const inv = 1 - u;
        let px = inv * inv * x0 + 2 * inv * u * cx + u * u * x1;
        let py = inv * inv * y0 + 2 * inv * u * cy + u * u * y1;

        // Taut snapping micro-vibration during biting tension!
        if ((isBiting || tens > 0.65) && i > 0 && i < segs) {
          const dx = 2 * inv * (cx - x0) + 2 * u * (x1 - cx);
          const dy = 2 * inv * (cy - y0) + 2 * u * (y1 - cy);
          const dl = Math.hypot(dx, dy) || 1;
          const vibAmp = (isBiting ? 2.4 : 1.1) * Math.sin(u * Math.PI) * (0.5 + tens * 0.7);
          const vib = Math.sin(t * 58 + u * 20 + slot * 3) * vibAmp;
          px += (-dy / dl) * vib;
          py += (dx / dl) * vib;
        }

        if (i > 0) {
          totalLen += Math.hypot(px - pts[i - 1].x, py - pts[i - 1].y);
        }
        pts.push({ x: px, y: py, s: totalLen });
      }
      if (totalLen < 2) return;

      // Interpolate exact point & unit tangent at arc-length distance `sTarget`
      const sampleAtDist = (sTarget) => {
        const sClamped = clamp(sTarget, 0, totalLen);
        let lo = 0;
        let hi = pts.length - 1;
        while (lo < hi - 1) {
          const mid = (lo + hi) >> 1;
          if (pts[mid].s <= sClamped) lo = mid;
          else hi = mid;
        }
        const a = pts[lo];
        const b = pts[hi];
        const span = Math.max(0.0001, b.s - a.s);
        const f = (sClamped - a.s) / span;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dl = Math.hypot(dx, dy) || 1;
        return {
          x: a.x + dx * f,
          y: a.y + dy * f,
          tx: dx / dl,
          ty: dy / dl,
          ang: Math.atan2(dy, dx),
        };
      };

      // Upper 58% = Braided Golden-Hemp Hawser; Lower 42% = Interlocking Gilded Anchor-Chain
      const splitLen = totalLen > 48 ? totalLen * 0.56 : totalLen;

      g.save();
      g.lineCap = 'round';
      g.lineJoin = 'round';

      // ── 1. Braided Golden-Hemp Nautical Rope (0 .. splitLen) ──
      const ropePath = new Path2D();
      const ropeLitPath = new Path2D();
      let started = false;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (p.s <= splitLen) {
          if (!started) {
            ropePath.moveTo(p.x, p.y);
            ropeLitPath.moveTo(p.x - 0.5, p.y - 0.8);
            started = true;
          } else {
            ropePath.lineTo(p.x, p.y);
            ropeLitPath.lineTo(p.x - 0.5, p.y - 0.8);
          }
        } else {
          const endP = sampleAtDist(splitLen);
          ropePath.lineTo(endP.x, endP.y);
          ropeLitPath.lineTo(endP.x - 0.5, endP.y - 0.8);
          break;
        }
      }

      // Crisp #1d1a4a anime ink exterior contour
      g.strokeStyle = PAL.ink;
      g.lineWidth = 6.2;
      g.stroke(ropePath);

      // Warm shaded hemp underside
      g.strokeStyle = PAL.hempShade;
      g.lineWidth = 3.8;
      g.stroke(ropePath);

      // Sunlit golden-hemp main rope body
      g.strokeStyle = PAL.hemp;
      g.lineWidth = 2.6;
      g.stroke(ropeLitPath);

      // Diagonal twisted rope plies (braided hawser relief texture!)
      const plyStep = 6.8;
      for (let s = 4; s < splitLen - 4; s += plyStep) {
        const p = sampleAtDist(s);
        const nx = -p.ty;
        const ny = p.tx;
        // Diagonal recess groove in deep amber-ink
        g.strokeStyle = '#6b3b0f';
        g.lineWidth = 1.15;
        g.beginPath();
        g.moveTo(p.x - p.tx * 1.4 - nx * 1.65, p.y - p.ty * 1.4 - ny * 1.65);
        g.lineTo(p.x + p.tx * 1.4 + nx * 1.65, p.y + p.ty * 1.4 + ny * 1.65);
        g.stroke();

        // Catching golden highlight crest between grooves
        g.strokeStyle = PAL.hempLight;
        g.lineWidth = 1.05;
        g.beginPath();
        g.moveTo(p.x + p.tx * 1.6 - nx * 1.0, p.y + p.ty * 1.6 - ny * 1.0);
        g.lineTo(p.x + p.tx * 3.6 + nx * 0.4, p.y + p.ty * 3.6 + ny * 0.4);
        g.stroke();
      }

      // ── 2. Interlocking 3D Gilded Anchor-Chain Links (splitLen .. totalLen) ──
      if (splitLen < totalLen - 6) {
        const chainSpan = totalLen - splitLen;
        const linkStep = 9.0;
        const linkCount = Math.max(2, Math.floor(chainSpan / linkStep));
        const actualStep = chainSpan / linkCount;

        // Pass A: Face-on studded oval anchor links (even indices)
        for (let i = 0; i < linkCount; i += 2) {
          const p = sampleAtDist(splitLen + (i + 0.5) * actualStep);
          g.save();
          g.translate(p.x, p.y);
          g.rotate(p.ang);

          // Outer anime ink silhouette
          g.strokeStyle = PAL.ink;
          g.lineWidth = 4.2;
          g.beginPath();
          g.ellipse(0, 0, 5.8, 3.2, 0, 0, TAU);
          g.stroke();

          // Shaded lower gold ring
          g.strokeStyle = PAL.goldDeep;
          g.lineWidth = 2.3;
          g.stroke();

          // Bright upper metallic gold sheen
          g.strokeStyle = PAL.gold;
          g.lineWidth = 1.75;
          g.beginPath();
          g.ellipse(0, -0.35, 5.6, 2.9, 0, Math.PI * 0.9, TAU + 0.25);
          g.stroke();

          // Central naval anchor stud-bar across link waist
          g.strokeStyle = PAL.ink;
          g.lineWidth = 2.4;
          g.beginPath();
          g.moveTo(0, -2.8);
          g.lineTo(0, 2.8);
          g.stroke();
          g.strokeStyle = PAL.goldMid;
          g.lineWidth = 1.2;
          g.stroke();

          // Pinpoint specular metallic glint on top arc
          g.fillStyle = PAL.goldLight;
          g.beginPath();
          g.ellipse(-1.4, -2.9, 1.8, 0.65, 0, 0, TAU);
          g.fill();

          g.restore();
        }

        // Pass B: Edge-on interlocking connector links (odd indices) overlapping cleanly!
        for (let i = 1; i < linkCount; i += 2) {
          const p = sampleAtDist(splitLen + (i + 0.5) * actualStep);
          g.save();
          g.translate(p.x, p.y);
          g.rotate(p.ang);

          g.strokeStyle = PAL.ink;
          g.lineWidth = 4.4;
          g.beginPath();
          g.moveTo(-4.8, 0);
          g.lineTo(4.8, 0);
          g.stroke();

          g.strokeStyle = PAL.goldMid;
          g.lineWidth = 2.4;
          g.stroke();

          g.strokeStyle = PAL.goldLight;
          g.lineWidth = 1.1;
          g.beginPath();
          g.moveTo(-3.6, -0.55);
          g.lineTo(3.6, -0.55);
          g.stroke();

          g.restore();
        }

        // Gleaming Brass Swivel Shackle Coupler joining braided rope to anchor chain!
        const sw = sampleAtDist(splitLen);
        g.save();
        g.translate(sw.x, sw.y);
        g.rotate(sw.ang);
        const ferrule = new Path2D();
        ferrule.roundRect(-5.2, -3.8, 10.4, 7.6, 2.6);
        drawInkShape(g, ferrule, {
          fill: PAL.gold,
          shade: PAL.goldDeep,
          outline: PAL.ink,
          lw: 1.6,
          offset: 1.5,
          rim: PAL.goldLight,
        });
        g.restore();
      }

      // ── 3. Golden Metallic Tension Pulses racing along line during Bite / Heavy Strain! ──
      if (isBiting || tens > 0.55) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        for (let pIdx = 0; pIdx < 2; pIdx++) {
          const u = ((t * 2.1 + pIdx * 0.5) % 1);
          const sCenter = totalLen * (1 - u);
          const p = sampleAtDist(sCenter);
          const gr = isBiting ? 9 : 6;
          const rg = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, gr);
          rg.addColorStop(0, '#ffffff');
          rg.addColorStop(0.45, PAL.gold);
          rg.addColorStop(1, 'rgba(255, 190, 40, 0)');
          g.fillStyle = rg;
          g.beginPath();
          g.arc(p.x, p.y, gr, 0, TAU);
          g.fill();
        }
        g.restore();
      }

      g.restore();
    },

    /**
     * Sizzling animated fuse spark fountain shooting orange-gold embers off the top
     * of the cannonball bobber + churning wake ripples at the waterline.
     * Returns false so the cannonball bobber sprite renders cleanly!
     */
    drawBobber(g, x, y, opts = {}) {
      const {
        t = timeNow,
        phase = 'waiting',
        waitProgress = 0,
        slot = 0,
      } = opts;

      if (phase === 'idle' || phase === 'casting') return;
      const isBiting = phase === 'biting';
      const wp = clamp(Number(waitProgress) || 0, 0, 1);

      g.save();

      // 1. Churning Anime Wake Ripples hugging the cannonball waterline (y + 7.5)
      const wakeCycleA = (t * (isBiting ? 2.4 : 0.95) + slot * 0.37) % 1;
      const wakeCycleB = (wakeCycleA + 0.5) % 1;
      const wakeRx = isBiting ? 36 : (22 + wp * 8);
      const wakeRy = wakeRx * 0.32;

      drawAnimeRipple(g, x, y + 8, wakeRx, wakeRy, wakeCycleA, {
        color: '#ffffff',
        accent: isBiting ? PAL.gold : PAL.waterMid,
        lw: isBiting ? 2.8 : 2.1,
        doubleRing: isBiting,
      });
      drawAnimeRipple(g, x, y + 8, wakeRx * 0.82, wakeRy * 0.82, wakeCycleB, {
        color: isBiting ? PAL.goldLight : '#e6fbff',
        accent: isBiting ? PAL.fireOuter : PAL.waterMid,
        lw: 1.7,
        doubleRing: false,
      });

      // Frothy curved anime wavelets churning right around cannonball belly
      const churnCount = isBiting ? 5 : 3;
      g.fillStyle = '#ffffff';
      g.strokeStyle = PAL.ink;
      g.lineWidth = 1.25;
      for (let i = 0; i < churnCount; i++) {
        const a = (i / churnCount) * Math.PI + Math.sin(t * (isBiting ? 14 : 4.5) + i * 2.1) * 0.28;
        const radX = (13.5 + Math.sin(t * 7 + i) * 2.5) * (isBiting ? 1.28 : 1);
        const fx = x + Math.cos(a) * radX;
        const fy = y + 7.5 + Math.sin(a) * 4.8;
        const blobR = (isBiting ? 3.2 : 2.1) + (i % 2) * 0.9;
        g.beginPath();
        g.ellipse(fx, fy, blobR * 1.45, blobR * 0.72, 0, 0, TAU);
        g.fill();
        g.stroke();
      }

      // Warm amber fuse reflection shimmer dancing on the water beneath the cannonball
      g.save();
      g.globalCompositeOperation = 'lighter';
      const refAlpha = (0.34 + 0.16 * Math.sin(t * 28 + slot)) * (isBiting ? 1.4 : 1);
      const refG = g.createRadialGradient(x + 5, y + 10, 1, x + 5, y + 10, 18);
      refG.addColorStop(0, `rgba(255, 220, 110, ${refAlpha})`);
      refG.addColorStop(0.55, `rgba(255, 128, 36, ${refAlpha * 0.5})`);
      refG.addColorStop(1, 'rgba(255, 90, 20, 0)');
      g.fillStyle = refG;
      g.beginPath();
      g.ellipse(x + 5, y + 10, 18, 6.5, 0, 0, TAU);
      g.fill();
      g.restore();

      // 2. Sizzling Animated Fuse Spark Fountain off top-right of cannonball bobber!
      //    (Aligned precisely to bobber.webp's curved braided fuse tip at +6.5, -15.5)
      const fuseX = x + 6.5 + Math.sin(t * 16 + slot) * 0.6;
      const fuseY = y - 15.5 + Math.cos(t * 14 + slot) * 0.5;
      drawFuseSparkFountain(g, fuseX, fuseY, t, {
        scale: isBiting ? 1.18 : (0.86 + wp * 0.24),
        intensity: isBiting ? 1.85 : (0.72 + wp * 0.68),
        seed: 19 + slot * 13,
        sparkCount: isBiting ? 11 : 8,
        danger: isBiting || wp > 0.82,
      });

      g.restore();

      // Return false so stageCanvas draws bobber.webp cleanly!
      return false;
    },

    drawBack(g, W, H, ctx) {
      syncLayout(ctx, W, H);
      const t = ctx?.t ?? timeNow;
      const tierCount = ctx?.tierCount ?? 0;

      // 1. 7pc ULTIMATE Backdrop: Towering Cel-Shaded Spectral Pirate Galleon & Sea-Fog!
      if (barrage) {
        drawSpectralGalleonBackdrop(g, stageW, stageH, stageWaterY, barrage, t);
      }

      // 2. Back-layer cel-shaded gunpowder smoke clouds (rolling off galleon hull & warm cannon)
      for (let i = 0; i < smokePuffs.length; i++) {
        const sm = smokePuffs[i];
        if (sm.layer !== 'back') continue;
        const k = clamp(sm.t / sm.dur, 0, 1);
        const grow = easeOutBack(clamp(k / 0.22, 0, 1));
        const die = 1 - easeInCubic(clamp((k - 0.5) / 0.5, 0, 1));
        const r = sm.size * grow * (0.65 + 0.55 * k);
        if (r > 1 && die > 0.02) {
          const move = easeOutCubic(k);
          drawCelCloud(g, sm.x + sm.vx * move * sm.dur, sm.y + sm.vy * move * sm.dur, r, {
            fill: sm.warm > 0.45 && k < 0.3 ? '#fff3d6' : '#f4f2fc',
            shade: sm.warm > 0.45 && k < 0.35 ? '#c79c92' : '#9c97c4',
            rim: '#ffffff',
            outline: PAL.ink,
            lw: Math.max(1.1, 1.9 * die),
            lobes: 5,
            seed: sm.seed,
            alpha: 0.84 * die,
          });
        }
      }

      // 3. 2pc+ Ornate Bronze Naval Deck Cannon mounted beside Koma on the dock!
      if (tierCount >= 2 || ctx?.stats?.visualTags?.has?.('dock_cannon')) {
        const { cx, cy, sc } = getCannonBase();
        drawOrnateDockCannon(g, cx, cy, sc, t);

        // Live physical ember sparks drifting off the dock cannon fuse
        g.save();
        for (let i = 0; i < fuseEmbers.length; i++) {
          const em = fuseEmbers[i];
          const k = clamp(em.t / em.life, 0, 1);
          const fade = 1 - k;
          g.globalAlpha = fade;
          g.fillStyle = k < 0.4 ? PAL.fireCore : (k < 0.75 ? PAL.fireMid : PAL.fireOuter);
          g.beginPath();
          g.arc(em.x, em.y, em.size * (1 - k * 0.5), 0, TAU);
          g.fill();
        }
        g.restore();
      }
    },

    drawFront(g, W, H, ctx) {
      syncLayout(ctx, W, H);
      const t = ctx?.t ?? timeNow;

      // 1. Towering Cel-Shaded Water Geyser Columns (4pc & 7pc impacts!)
      for (let i = 0; i < geysers.length; i++) {
        const gy = geysers[i];
        const k = clamp(gy.t / gy.dur, 0, 1);
        drawAnimeWaterGeyser(g, gy.x, gy.y, k, gy.height, gy.width, gy.seed);
      }

      // 2. Front-layer Billowing Anime Gunpowder Smoke Clouds
      for (let i = 0; i < smokePuffs.length; i++) {
        const sm = smokePuffs[i];
        if (sm.layer !== 'front') continue;
        const k = clamp(sm.t / sm.dur, 0, 1);
        const grow = easeOutBack(clamp(k / 0.2, 0, 1));
        const die = 1 - easeInCubic(clamp((k - 0.48) / 0.52, 0, 1));
        const r = sm.size * grow * (0.7 + 0.5 * k);
        if (r > 1 && die > 0.02) {
          const move = easeOutCubic(k);
          drawCelCloud(g, sm.x + sm.vx * move * sm.dur, sm.y + sm.vy * move * sm.dur, r, {
            fill: sm.warm > 0.5 && k < 0.28 ? '#fff3d4' : '#f7f5ff',
            shade: sm.warm > 0.5 && k < 0.35 ? '#cf9e8a' : '#a09bc7',
            rim: '#ffffff',
            outline: PAL.ink,
            lw: Math.max(1.2, 2.1 * die),
            lobes: 5,
            seed: sm.seed,
            alpha: 0.9 * die,
          });
        }
      }

      // 3. Sizzling Flaming Iron Cannonballs with Dark Smoke Ribbon Trails!
      for (let i = 0; i < blasts.length; i++) {
        const bl = blasts[i];
        const k = clamp(bl.t / bl.dur, 0, 1);
        const px = lerp(bl.sx, bl.tx, k);
        const py = lerp(bl.sy, bl.ty, k) - Math.sin(k * Math.PI) * bl.arcH;
        // Exact analytical tangent velocity along parabolic arc
        const vx = (bl.tx - bl.sx) / bl.dur;
        const vy = ((bl.ty - bl.sy) - Math.cos(k * Math.PI) * Math.PI * bl.arcH) / bl.dur;
        const r = lerp(bl.rStart, bl.rEnd, easeOutCubic(k));
        drawFlamingCannonball(g, px, py, vx, vy, r, bl.trail, t, bl.seed);
      }

      // 4. Flying Cel-Shaded Wood Splinters & Spinning Pirate Gold Doubloons
      g.save();
      g.lineJoin = 'round';
      g.lineCap = 'round';
      for (let i = 0; i < splinters.length; i++) {
        const sp = splinters[i];
        const k = clamp(sp.t / sp.life, 0, 1);
        const fade = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
        if (fade <= 0.02) continue;

        g.save();
        g.globalAlpha = fade;
        g.translate(sp.x, sp.y);

        if (sp.kind === 'wood') {
          g.rotate(sp.rot);
          const hl = sp.len * 0.5;
          const ht = sp.thick * 0.5;
          // Jagged splintered timber shard with two-tone wood cel shading
          g.beginPath();
          g.moveTo(-hl, -ht * 0.6);
          g.lineTo(hl * 0.85, -ht);
          g.lineTo(hl * 1.15, 0);
          g.lineTo(hl * 0.7, ht);
          g.lineTo(-hl * 0.9, ht * 0.75);
          g.closePath();
          g.fillStyle = PAL.wood;
          g.fill();
          g.fillStyle = PAL.woodLight;
          g.fillRect(-hl * 0.7, -ht * 0.75, sp.len * 0.72, ht * 0.7);
          g.strokeStyle = PAL.ink;
          g.lineWidth = 1.4;
          g.stroke();
        } else {
          // 3D foreshortened spinning pirate gold doubloon!
          const spinCos = Math.cos(sp.t * sp.spinSpeed + sp.ph);
          const sx = Math.max(0.2, Math.abs(spinCos));
          const sz = sp.size;
          g.rotate(sp.rot * 0.25);

          // Rim edge thickness
          const rimOff = (spinCos >= 0 ? -1 : 1) * sz * 0.26;
          g.fillStyle = PAL.goldDeep;
          g.strokeStyle = PAL.ink;
          g.lineWidth = 1.4;
          g.beginPath();
          g.ellipse(rimOff, 0, sz * sx, sz, 0, 0, TAU);
          g.fill();
          g.stroke();

          // Gleaming gold face
          g.fillStyle = PAL.gold;
          g.beginPath();
          g.ellipse(0, 0, sz * sx, sz, 0, 0, TAU);
          g.fill();
          g.stroke();

          // Inner pirate emblem crescent glint
          if (sx > 0.4) {
            g.strokeStyle = PAL.goldLight;
            g.lineWidth = 1.15;
            g.beginPath();
            g.ellipse(-sz * 0.1 * sx, -sz * 0.1, sz * 0.55 * sx, sz * 0.55, 0, -2.5, -0.5);
            g.stroke();
          }
        }
        g.restore();
      }
      g.restore();

      // 5. 7pc ULTIMATE Climax Speed-Lines & Bold Crimson-Gold ドン! Calligraphy Impact Stamp!
      if (barrage) {
        const bk = clamp(barrage.t / barrage.dur, 0, 1);

        // Framing high-energy crimson-gold manga concentration lines during broadside climax
        if (bk > 0.2 && bk < 0.82) {
          const lineEnv = Math.sin(clamp((bk - 0.2) / 0.62, 0, 1) * Math.PI);
          drawSpeedLines(g, stageW, stageH, {
            cx: stageW * 0.6,
            cy: stageH * 0.54,
            innerR: Math.min(stageW, stageH) * 0.36,
            count: 34,
            color: bk > 0.48 && bk < 0.66 ? PAL.crimson : PAL.ink,
            alpha: (bk > 0.48 && bk < 0.66 ? 0.32 : 0.16) * lineEnv,
            time: t,
            thickness: 3.6,
          });
        }

        // Bold Crimson-Gold ドン! Calligraphy Stamp slamming in on peak broadside impact!
        if (barrage.stampActive && barrage.stampT < 1.15) {
          const sk = clamp(barrage.stampT / 1.15, 0, 1);
          const snapOut = sk > 0.78 ? 1 - easeInCubic((sk - 0.78) / 0.22) : 1;
          const sx = stageW * 0.62;
          const sy = stageH * 0.34;
          const vib = (1 - sk * 0.75) * 2.2;
          const jx = Math.sin(barrage.stampT * 48) * vib;
          const jy = Math.cos(barrage.stampT * 41) * vib;
          const scStamp = clamp(stageW / 900, 0.72, 1.3) * 1.24 * Math.max(0.05, barrage.stampScale) * snapOut;

          // Dramatic golden starburst flash behind the ドン! stamp on initial slam
          if (sk < 0.38) {
            drawStarburst(g, sx, sy, {
              radius: 92 * clamp(stageW / 900, 0.75, 1.25),
              spikes: 15,
              rot: -0.2 + sk * 0.6,
              progress: sk / 0.38,
              coreColor: PAL.goldLight,
              shadeColor: PAL.gold,
              accentColor: PAL.crimson,
              inkColor: PAL.ink,
            });
          }

          drawKanjiStamp(g, 'don', sx + jx, sy + jy, {
            scale: scStamp,
            rot: -0.14 + Math.sin(barrage.stampT * 9) * 0.025,
            fill: '#ffe354',
            fillEnd: '#db1a3f',
            outline: '#fff7d6',
            outerOutline: PAL.ink,
            halftone: true,
            alpha: snapOut,
          });
        }
      }
    },

    onEvent(eventType, payload = {}, ctx = {}) {
      syncLayout(ctx);
      const vfx = ctx?.vfx;

      switch (eventType) {
        case 'pirate-cannon': {
          fireDeckCannon(payload?.xNorm ?? 0.64, payload?.yNorm ?? 0.72, ctx);
          break;
        }

        case 'pirate-barrage': {
          // Initialize full 3.2s cinematic 【幽灵舰队齐射】 sequence!
          barrage = {
            t: 0,
            dur: 3.2,
            fired: BARRAGE_SHOTS.map(() => false),
            portFlash: GALLEON_GUNPORTS.map(() => 0),
            stampTriggered: false,
            stampActive: false,
            stampT: 0,
            stampScale: 2.35,
            stampVel: 0,
          };
          // Kick off opening sea rumble & cheerful salute recoil from the dock cannon
          vfx?.addCameraShake?.(6.5);
          fireDeckCannon(0.62, 0.7, ctx, { salute: true });
          break;
        }

        case 'catch': {
          const tier = payload?.catchObj?.species?.tier ?? payload?.tier ?? 1;
          const cx = resolvePx(payload?.xNorm, stageW, 0.62);
          const cy = resolvePx(payload?.yNorm, stageH, 0.7);
          cannon.fuseFlare = Math.max(cannon.fuseFlare, tier >= 3 ? 0.85 : 0.4);
          if (tier >= 3) {
            spawnImpactDebris(cx, cy, 0.65, vfx, 2);
          } else if (vfx && tier >= 2) {
            vfx.spawnParticles?.(cx, cy - 8, {
              count: 4,
              kind: 'coin',
              color: PAL.gold,
              accent: PAL.goldDeep,
              speed: 140,
              spread: 1.2,
              dir: -Math.PI * 0.5,
              grav: 380,
              size: 4.5,
              life: 0.65,
            });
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
