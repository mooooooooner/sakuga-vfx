// Set 06: 【幽冥船灵】 (Spectral Ship Spirit) — Bespoke Sakuga Anime VFX Renderer
// Aesthetic: Studio Ghibli supernatural lantern-mist meets high-budget anime soul-fire artistry.
// Palette: Icy spectral turquoise (#7ef9ff / #46d8d2), ethereal periwinkle-violet (#b8b3ff / #7e74d9),
// incandescent aqua-white cores (#f2ffff), wrought-iron verdigris, and crisp deep indigo anime ink (#1d1a4a).

import {
  INK,
  TAU,
  clamp,
  lerp,
  easeOutCubic,
  easeInCubic,
  easeOutBack,
  hash2,
  drawAnimeRipple,
  drawAnimeSplashCrown,
  drawAnimeSlash,
  drawKanjiStamp,
} from '../vfxEngine.js';

// ═══════════════════════════════════════════════════════════════════════════
//  PALETTE & CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════

const PAL = {
  core: '#f4ffff',
  cyan: '#7ef9ff',
  teal: '#46d8d2',
  deepTeal: '#229ea8',
  lavender: '#b8b3ff',
  violet: '#7f72e8',
  deepViolet: '#3f3d96',
  ghostInk: '#253b78',
  ironLit: '#6c84b3',
  ironMid: '#2e3861',
  ironDark: '#171c38',
  verdigris: '#5ce6dd',
};

const MAX_SURGES = 3;
const MAX_HOMING_FLAMES = 14;
const MAX_CLONE_PULSES = 12;
const MAX_CAST_SWIRLS = 6;

// ═══════════════════════════════════════════════════════════════════════════
//  BESPOKE ANIME DRAWING PRIMITIVES (GHOST FLAMES, HITODAMA, LANTERNS, SEALS)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Multi-layered hand-drawn tear-shaped Japanese anime ghost-flame (NEVER a plain circle).
 * Features additive spirit bloom, curling periwinkle outer lick, cel-shaded turquoise body,
 * crisp indigo-blue contour, and flickering aqua-white inner heart.
 */
function drawGhostFlame(g, x, y, size, t, seed = 1, opts = {}) {
  if (!(size > 0.6)) return;
  const {
    outerColor = PAL.lavender,
    midColor = PAL.teal,
    brightColor = PAL.cyan,
    coreColor = PAL.core,
    inkColor = PAL.ghostInk,
    alpha = 1,
    swayAmp = 1,
    tall = 1.0,
    glowScale = 2.2,
  } = opts;

  if (alpha <= 0.01) return;

  const flick1 = Math.sin(t * 7.8 + seed * 4.3);
  const flick2 = Math.cos(t * 13.4 + seed * 9.1);
  const h = size * (1.75 + flick2 * 0.14) * tall;
  const w = size * (0.94 + flick1 * 0.06);
  const tipX = (flick1 * 0.34 + flick2 * 0.18) * size * swayAmp;
  const midSway = flick1 * 0.15 * size * swayAmp;

  const baseAlpha = g.globalAlpha * clamp(alpha, 0, 1);
  g.save();
  g.translate(x, y);
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // 1. Soft additive ghost-fire atmosphere bloom
  g.save();
  g.globalCompositeOperation = 'lighter';
  const bloomR = size * glowScale * (0.94 + flick2 * 0.08);
  const rg = g.createRadialGradient(0, -h * 0.22, size * 0.1, 0, -h * 0.22, bloomR);
  rg.addColorStop(0, coreColor);
  rg.addColorStop(0.32, brightColor);
  rg.addColorStop(0.68, outerColor);
  rg.addColorStop(1, 'rgba(126,249,255,0)');
  g.globalAlpha = 0.38 * baseAlpha;
  g.fillStyle = rg;
  g.beginPath();
  g.arc(0, -h * 0.22, bloomR, 0, TAU);
  g.fill();
  g.restore();

  // Helper to construct sinuous cel-shaded tear flame Path2D
  const makeTear = (sW, sH, sx, tiltMul = 1) => {
    const p = new Path2D();
    const tx = sx * tiltMul;
    const ms = midSway * tiltMul;
    p.moveTo(0, sW * 0.56);
    // Right belly sweeping smoothly upward into curling flame tip
    p.bezierCurveTo(
      sW * 0.88, sW * 0.44,
      sW * 0.86 + ms, -sH * 0.34,
      tx, -sH
    );
    // Left curling neck curving back into rounded flame base
    p.bezierCurveTo(
      -sW * 0.36 + ms * 0.65, -sH * 0.48,
      -sW * 0.88, sW * 0.26,
      0, sW * 0.56
    );
    p.closePath();
    return p;
  };

  // 2. Outer translucent periwinkle-violet spirit sheath
  const outerPath = makeTear(w * 1.16, h * 1.14, tipX * 1.25, 1.1);
  g.globalAlpha = 0.62 * baseAlpha;
  g.fillStyle = outerColor;
  g.fill(outerPath);

  // 3. Main cel-shaded luminous turquoise body
  const mainPath = makeTear(w, h, tipX, 1.0);
  const bodyGrad = g.createLinearGradient(0, w * 0.55, tipX, -h);
  bodyGrad.addColorStop(0, brightColor);
  bodyGrad.addColorStop(0.45, midColor);
  bodyGrad.addColorStop(0.88, outerColor);
  bodyGrad.addColorStop(1, coreColor);

  g.globalAlpha = 0.94 * baseAlpha;
  g.fillStyle = bodyGrad;
  g.fill(mainPath);

  if (inkColor) {
    g.strokeStyle = inkColor;
    g.lineWidth = Math.max(0.95, size * 0.14);
    g.globalAlpha = 0.72 * baseAlpha;
    g.stroke(mainPath);
  }

  // 4. Inner hot aqua-white teardrop heart
  const corePath = makeTear(w * 0.52, h * 0.54, tipX * 0.38, 0.7);
  g.globalAlpha = 0.98 * baseAlpha;
  g.fillStyle = coreColor;
  g.fill(corePath);

  // 5. Detached tiny licking spirit-ember bead rising above the flame tip
  if (size > 3.2) {
    const beadPhase = (t * 2.2 + seed * 1.7) % 1;
    const beadY = -h * (1.02 + beadPhase * 0.42);
    const beadX = tipX * (1.05 + beadPhase * 0.35) + Math.sin(beadPhase * Math.PI * 2 + seed) * size * 0.18;
    const beadR = size * 0.22 * (1 - beadPhase) * Math.sin(beadPhase * Math.PI);
    if (beadR > 0.45) {
      g.fillStyle = brightColor;
      g.globalAlpha = 0.86 * (1 - beadPhase) * baseAlpha;
      g.beginPath();
      g.ellipse(beadX, beadY, beadR * 0.7, beadR * 1.35, flick1 * 0.3, 0, TAU);
      g.fill();
    }
  }

  g.restore();
}

/**
 * Floating Japanese hitodama (ghost-fire wisp) with undulating ectoplasm comet tail
 * and multi-layered tear-shaped flame head.
 */
function drawHitodamaWisp(g, x, y, size, dirAngle, tailLen, t, seed = 1, opts = {}) {
  if (!(size > 0.6)) return;
  const {
    outerColor = PAL.lavender,
    midColor = PAL.teal,
    brightColor = PAL.cyan,
    coreColor = PAL.core,
    alpha = 1,
  } = opts;

  if (alpha <= 0.01) return;
  const baseAlpha = g.globalAlpha * clamp(alpha, 0, 1);

  g.save();
  g.translate(x, y);

  // Sinuous tapered comet tail streaming behind travel direction
  if (tailLen > 2) {
    const backAng = dirAngle + Math.PI;
    const bx = Math.cos(backAng);
    const by = Math.sin(backAng);
    const nx = -by;
    const ny = bx;
    const segs = 10;
    const upper = [];
    const lower = [];

    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const dist = u * tailLen;
      const wave = Math.sin(u * 5.2 - t * 9.5 + seed * 3.7) * size * (0.42 + u * 0.65);
      const px = bx * dist + nx * wave;
      const py = by * dist + ny * wave;
      const halfW = size * 0.68 * Math.pow(1 - u, 1.35);
      upper.push([px + nx * halfW, py + ny * halfW]);
      lower.push([px - nx * halfW, py - ny * halfW]);
    }

    const tailPath = new Path2D();
    tailPath.moveTo(upper[0][0], upper[0][1]);
    for (let i = 1; i <= segs; i++) tailPath.lineTo(upper[i][0], upper[i][1]);
    for (let i = segs; i >= 0; i--) tailPath.lineTo(lower[i][0], lower[i][1]);
    tailPath.closePath();

    const grad = g.createLinearGradient(0, 0, bx * tailLen, by * tailLen);
    grad.addColorStop(0, brightColor);
    grad.addColorStop(0.45, outerColor);
    grad.addColorStop(1, 'rgba(184,179,255,0)');

    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.56 * baseAlpha;
    g.fillStyle = grad;
    g.fill(tailPath);
    g.restore();

    // Inner slender aqua-white spine
    g.strokeStyle = coreColor;
    g.lineWidth = Math.max(0.75, size * 0.24);
    g.lineCap = 'round';
    g.globalAlpha = 0.58 * baseAlpha;
    g.beginPath();
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const dist = u * tailLen * 0.72;
      const wave = Math.sin(u * 5.2 - t * 9.5 + seed * 3.7) * size * (0.36 + u * 0.5);
      const px = bx * dist + nx * wave;
      const py = by * dist + ny * wave;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.stroke();
  }

  // Tear-shaped ghost-flame crown oriented gently upright with slight travel lean
  g.globalAlpha = baseAlpha;
  const lean = clamp(Math.cos(dirAngle) * 0.24, -0.35, 0.35);
  g.rotate(lean);
  drawGhostFlame(g, 0, size * 0.2, size, t, seed, {
    outerColor,
    midColor,
    brightColor,
    coreColor,
    inkColor: PAL.ghostInk,
    alpha: 1,
    swayAmp: 0.75,
    tall: 0.94,
    glowScale: 2.35,
  });

  g.restore();
}

/**
 * Crisp 4-point spectral anime sparkle glint.
 */
function drawSpectralGlint(g, x, y, radius, rot = 0, color = PAL.core, rim = PAL.cyan, alpha = 1) {
  if (!(radius > 0.6) || alpha <= 0.01) return;
  const q = radius * 0.16;
  const baseAlpha = g.globalAlpha * clamp(alpha, 0, 1);

  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.globalAlpha = baseAlpha;

  g.beginPath();
  g.moveTo(0, -radius * 1.15);
  g.quadraticCurveTo(q, -q, radius * 0.85, 0);
  g.quadraticCurveTo(q, q, 0, radius * 1.15);
  g.quadraticCurveTo(-q, q, -radius * 0.85, 0);
  g.quadraticCurveTo(-q, -q, 0, -radius * 1.15);
  g.closePath();

  g.fillStyle = color;
  g.fill();
  g.strokeStyle = rim;
  g.lineWidth = Math.max(0.8, radius * 0.14);
  g.stroke();
  g.restore();
}

/**
 * Ornate Studio Ghibli / Gothic-Nautical Floating Spectral Soul Lantern.
 * Cel-shaded wrought-iron filigree cage, curved pagoda-ship hood, verdigris finial & tassel,
 * glass reflections, and multi-layered flickering cyan-violet inner ghost-flame.
 */
function drawOrnateSoulLantern(g, x, y, scale, t, seed = 1, opts = {}) {
  const {
    chargeGlow = 0,
    swayOffset = 0,
    alpha = 1,
  } = opts;

  if (alpha <= 0.01 || scale <= 0.1) return;

  const sc = scale;
  const sway = Math.sin(t * 1.55 + seed * 2.3) * 0.068 + swayOffset;
  const pulse = 0.88 + 0.12 * Math.sin(t * 4.1 + seed * 3.1) + chargeGlow * 0.55;
  const baseAlpha = g.globalAlpha * clamp(alpha, 0, 1);

  g.save();
  g.translate(x, y);
  g.rotate(sway);
  g.scale(sc, sc);
  g.globalAlpha = baseAlpha;
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // 1. Soft downward ethereal spirit-light cone & radial aura
  g.save();
  g.globalCompositeOperation = 'lighter';
  const auraR = 46 * (1 + chargeGlow * 0.35);
  const auraGrad = g.createRadialGradient(0, 2, 3, 0, 2, auraR);
  auraGrad.addColorStop(0, `rgba(240, 255, 255, ${clamp(0.45 * pulse, 0, 0.88)})`);
  auraGrad.addColorStop(0.32, `rgba(126, 249, 255, ${clamp(0.34 * pulse, 0, 0.72)})`);
  auraGrad.addColorStop(0.66, `rgba(160, 146, 255, ${clamp(0.16 * pulse, 0, 0.45)})`);
  auraGrad.addColorStop(1, 'rgba(126, 249, 255, 0)');
  g.fillStyle = auraGrad;
  g.beginPath();
  g.arc(0, 2, auraR, 0, TAU);
  g.fill();

  // Gentle vertical light shaft spilling below the lantern into dock mist
  const coneGrad = g.createLinearGradient(0, 16, 0, 68);
  coneGrad.addColorStop(0, `rgba(126, 249, 255, ${0.18 * pulse})`);
  coneGrad.addColorStop(0.55, `rgba(184, 179, 255, ${0.08 * pulse})`);
  coneGrad.addColorStop(1, 'rgba(184, 179, 255, 0)');
  g.fillStyle = coneGrad;
  g.beginPath();
  g.moveTo(-10, 18);
  g.lineTo(10, 18);
  g.lineTo(28, 68);
  g.lineTo(-28, 68);
  g.closePath();
  g.fill();
  g.restore();

  // 2. Flowing ethereal spirit-ribbon tassel hanging below base finial
  const tasselSway = Math.sin(t * 3.1 + seed * 1.9 - 0.6) * 5.5 - sway * 30;
  g.save();
  const tasGrad = g.createLinearGradient(0, 24, tasselSway, 48);
  tasGrad.addColorStop(0, 'rgba(126, 249, 255, 0.75)');
  tasGrad.addColorStop(0.55, 'rgba(184, 179, 255, 0.45)');
  tasGrad.addColorStop(1, 'rgba(184, 179, 255, 0)');
  g.fillStyle = tasGrad;
  g.beginPath();
  g.moveTo(-2.6, 24);
  g.quadraticCurveTo(tasselSway * 0.45 + 3, 35, tasselSway, 49);
  g.quadraticCurveTo(tasselSway * 0.45 - 3, 35, 2.6, 24);
  g.closePath();
  g.fill();
  g.restore();

  // 3. Back wrought-iron frame silhouettes (for true 3D cage depth behind flame)
  g.strokeStyle = PAL.ironDark;
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(-6, -12);
  g.lineTo(-4.5, 13);
  g.moveTo(6, -12);
  g.lineTo(4.5, 13);
  g.stroke();

  // 4. Translucent Hexagonal/Arched Glass Chamber
  const glassPath = new Path2D();
  glassPath.moveTo(-13.5, -11.5);
  glassPath.lineTo(13.5, -11.5);
  glassPath.quadraticCurveTo(15.2, 0.5, 10.5, 13.5);
  glassPath.lineTo(-10.5, 13.5);
  glassPath.quadraticCurveTo(-15.2, 0.5, -13.5, -11.5);
  glassPath.closePath();

  const glassGrad = g.createRadialGradient(0, 2, 1.5, 0, 1, 17);
  glassGrad.addColorStop(0, `rgba(244, 255, 255, ${0.88 + chargeGlow * 0.12})`);
  glassGrad.addColorStop(0.42, 'rgba(126, 249, 255, 0.52)');
  glassGrad.addColorStop(0.82, 'rgba(138, 128, 232, 0.34)');
  glassGrad.addColorStop(1, 'rgba(42, 46, 102, 0.52)');
  g.fillStyle = glassGrad;
  g.fill(glassPath);

  // 5. Flickering Multi-Layered Tear-Shaped Ghost-Flame INSIDE the Lantern!
  g.save();
  g.clip(glassPath);
  drawGhostFlame(g, 0, 8.8, 6.2 + chargeGlow * 1.9, t, seed * 2.7, {
    outerColor: PAL.lavender,
    midColor: PAL.teal,
    brightColor: PAL.cyan,
    coreColor: PAL.core,
    inkColor: PAL.ghostInk,
    alpha: 0.98,
    swayAmp: 0.62,
    tall: 1.05 + chargeGlow * 0.18,
    glowScale: 2.0,
  });

  // Crisp anime diagonal glass specular reflections
  g.fillStyle = 'rgba(255, 255, 255, 0.34)';
  g.beginPath();
  g.moveTo(-11, -10);
  g.lineTo(-6.2, -10);
  g.lineTo(-9.4, 9);
  g.lineTo(-12.2, 9);
  g.closePath();
  g.fill();

  g.fillStyle = 'rgba(255, 255, 255, 0.18)';
  g.beginPath();
  g.moveTo(6.8, -9);
  g.lineTo(9.4, -9);
  g.lineTo(7.4, 7);
  g.lineTo(5.6, 7);
  g.closePath();
  g.fill();
  g.restore();

  // 6. Cel-Shaded Wrought-Iron Lower Collar & Hanging Finial
  const basePath = new Path2D();
  basePath.moveTo(-12.5, 13);
  basePath.lineTo(12.5, 13);
  basePath.quadraticCurveTo(10.5, 19, 4.5, 20.5);
  basePath.lineTo(0, 26.2);
  basePath.lineTo(-4.5, 20.5);
  basePath.quadraticCurveTo(-10.5, 19, -12.5, 13);
  basePath.closePath();

  g.fillStyle = PAL.ironDark;
  g.fill(basePath);
  g.save();
  g.clip(basePath);
  g.fillStyle = PAL.ironMid;
  g.fillRect(-14, 12, 16, 15);
  g.fillStyle = PAL.verdigris;
  g.globalAlpha = 0.65 * baseAlpha;
  g.fillRect(-13, 13.5, 26, 2.2);
  g.restore();
  g.strokeStyle = INK;
  g.lineWidth = 2.0;
  g.stroke(basePath);

  // 7. Front Wrought-Iron Cage Ribs (curved Gothic lantern mullions)
  g.strokeStyle = INK;
  g.lineWidth = 3.2;
  g.stroke(glassPath);
  g.strokeStyle = PAL.ironMid;
  g.lineWidth = 1.6;
  g.stroke(glassPath);

  // Ornate curved inner mullions
  for (const side of [-1, 1]) {
    g.strokeStyle = INK;
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(side * 6.5, -11.5);
    g.quadraticCurveTo(side * 7.6, 1, side * 5.2, 13);
    g.stroke();

    g.strokeStyle = side < 0 ? PAL.ironLit : PAL.ironMid;
    g.lineWidth = 1.05;
    g.stroke();
  }

  // Delicate Gothic arch filigree inside top of glass frame
  g.strokeStyle = INK;
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(-13, -6.5);
  g.quadraticCurveTo(-6.8, -11.5, 0, -6.2);
  g.quadraticCurveTo(6.8, -11.5, 13, -6.5);
  g.stroke();

  // 8. Ornate Pagoda-Ship Domed Wrought-Iron Hood & Crown
  const roofPath = new Path2D();
  roofPath.moveTo(-18.5, -11);
  roofPath.quadraticCurveTo(-12, -14.5, -8.2, -21);
  roofPath.quadraticCurveTo(0, -25.8, 8.2, -21);
  roofPath.quadraticCurveTo(12, -14.5, 18.5, -11);
  roofPath.quadraticCurveTo(13, -9.5, 12.5, -10.5);
  roofPath.lineTo(-12.5, -10.5);
  roofPath.quadraticCurveTo(-13, -9.5, -18.5, -11);
  roofPath.closePath();

  g.fillStyle = PAL.ironDark;
  g.fill(roofPath);
  g.save();
  g.clip(roofPath);
  // Left-lit cel highlight facet
  g.fillStyle = PAL.ironMid;
  g.beginPath();
  g.moveTo(-20, -9);
  g.lineTo(3, -9);
  g.lineTo(-1, -27);
  g.lineTo(-20, -27);
  g.closePath();
  g.fill();
  g.fillStyle = PAL.ironLit;
  g.beginPath();
  g.moveTo(-13.5, -12.5);
  g.quadraticCurveTo(-8.5, -15.5, -5.5, -20.5);
  g.lineTo(-2.5, -20.5);
  g.quadraticCurveTo(-5, -15, -9, -12);
  g.closePath();
  g.fill();
  g.restore();

  g.strokeStyle = INK;
  g.lineWidth = 2.1;
  g.stroke(roofPath);

  // Tiny glowing verdigris spirit-jewel on hood brow
  g.fillStyle = PAL.cyan;
  g.strokeStyle = INK;
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(0, -18.8);
  g.lineTo(2.8, -15.2);
  g.lineTo(0, -12.2);
  g.lineTo(-2.8, -15.2);
  g.closePath();
  g.fill();
  g.stroke();

  // 9. Wrought-Iron Suspension Ring & Scroll Finial at apex
  g.strokeStyle = INK;
  g.lineWidth = 2.2;
  g.beginPath();
  g.arc(0, -28.2, 4.4, 0, TAU);
  g.stroke();
  g.strokeStyle = PAL.ironLit;
  g.lineWidth = 1.0;
  g.beginPath();
  g.arc(0, -28.2, 4.4, -2.5, -0.7);
  g.stroke();

  // Curling side iron filigree hooks on roof eaves
  for (const side of [-1, 1]) {
    g.strokeStyle = INK;
    g.lineWidth = 1.7;
    g.beginPath();
    g.moveTo(side * 16.5, -11.2);
    g.quadraticCurveTo(side * 20.5, -13.2, side * 18.8, -16.2);
    g.stroke();
  }

  // Extra celebratory burst glint when absorbing soul-flames
  if (chargeGlow > 0.12) {
    drawSpectralGlint(
      g,
      0,
      -2,
      14 * chargeGlow,
      t * 1.4,
      PAL.core,
      PAL.cyan,
      chargeGlow * 0.9
    );
  }

  g.restore();
}

/**
 * Multi-layered translucent spectral ground mist curling across the dock edge & dark water.
 */
function drawSpectralGroundMist(g, dockX, dockY, waterY, W, H, sc, t, pointer) {
  const mistBaseY = dockY + 6 * sc;
  const spanLeft = Math.max(-40, dockX - 180 * sc);
  const spanRight = Math.min(W + 40, dockX + 260 * sc);
  const spanW = Math.max(220, spanRight - spanLeft);

  // Subtle pointer breeze interaction near dock
  const ptrInf = pointer
    ? clamp(1 - Math.hypot(pointer.x * W - dockX, pointer.y * H - dockY) / (210 * sc), 0, 1)
    : 0;

  const layers = [
    {
      yOff: 12 * sc,
      amp: 9 * sc,
      speed: 0.42,
      colorTop: 'rgba(130, 118, 232, 0.24)',
      colorBot: 'rgba(63, 61, 150, 0.0)',
      rim: 'rgba(184, 179, 255, 0.28)',
      thick: 36 * sc,
      seed: 1.3,
    },
    {
      yOff: 4 * sc,
      amp: 11 * sc,
      speed: 0.64,
      colorTop: 'rgba(70, 216, 210, 0.26)',
      colorBot: 'rgba(70, 216, 210, 0.0)',
      rim: 'rgba(126, 249, 255, 0.42)',
      thick: 30 * sc,
      seed: 4.7,
    },
    {
      yOff: -3 * sc,
      amp: 7.5 * sc,
      speed: 0.92,
      colorTop: 'rgba(196, 252, 255, 0.22)',
      colorBot: 'rgba(184, 179, 255, 0.0)',
      rim: 'rgba(244, 255, 255, 0.46)',
      thick: 20 * sc,
      seed: 9.1,
    },
  ];

  g.save();
  for (let l = 0; l < layers.length; l++) {
    const ly = layers[l];
    const baseY = mistBaseY + ly.yOff;
    const steps = 16;
    const p = new Path2D();
    const topPts = [];

    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const env = Math.sin(u * Math.PI); // Soft fade into zero thickness at left/right edges
      const px = spanLeft + u * spanW;
      const curl =
        Math.sin(u * 9.5 - t * ly.speed * 2.4 + ly.seed) * ly.amp * env +
        Math.cos(u * 15.0 + t * ly.speed * 1.6 + ly.seed * 2) * (ly.amp * 0.42) * env;
      // Gently cascades downward once past the dock lip toward the water surface
      const spill = u > 0.56 ? easeInCubic((u - 0.56) / 0.44) * Math.max(0, waterY - baseY) * 0.52 : 0;
      const lift = ptrInf * Math.sin(u * Math.PI * 3 - t * 4) * 7 * sc * env;
      const py = baseY + spill - Math.abs(curl) * 0.55 + curl * 0.45 + lift;
      topPts.push([px, py, env]);
    }

    p.moveTo(topPts[0][0], topPts[0][1] + 6 * sc);
    for (let i = 0; i < topPts.length - 1; i++) {
      const [x0, y0] = topPts[i];
      const [x1, y1] = topPts[i + 1];
      p.quadraticCurveTo(x0, y0, (x0 + x1) * 0.5, (y0 + y1) * 0.5);
    }
    const last = topPts[topPts.length - 1];
    p.lineTo(last[0], last[1] + 6 * sc);
    for (let i = topPts.length - 1; i >= 0; i--) {
      const [px, py, env] = topPts[i];
      p.lineTo(px, py + ly.thick * (0.35 + env * 0.85));
    }
    p.closePath();

    const grad = g.createLinearGradient(0, baseY - ly.amp, 0, baseY + ly.thick * 1.4);
    grad.addColorStop(0, ly.colorTop);
    grad.addColorStop(1, ly.colorBot);
    g.fillStyle = grad;
    g.fill(p);

    // Delicate luminous anime mist-crest curl line
    g.strokeStyle = ly.rim;
    g.lineWidth = Math.max(1.0, (1.8 - l * 0.25) * sc);
    g.lineCap = 'round';
    g.beginPath();
    for (let i = 1; i < topPts.length - 1; i++) {
      const [x0, y0] = topPts[i];
      const [x1, y1] = topPts[i + 1];
      if (i === 1) g.moveTo(x0, y0);
      else g.quadraticCurveTo(x0, y0, (x0 + x1) * 0.5, (y0 + y1) * 0.5);
    }
    g.stroke();
  }

  // 4 organic curling ectoplasm mist tendrils lifting gently off the dock lip
  for (let i = 0; i < 4; i++) {
    const phase = (t * (0.28 + i * 0.06) + hash2(i * 3.1, 7.2)) % 1;
    const env = Math.sin(phase * Math.PI);
    const tx = dockX + (-78 + i * 58) * sc + Math.sin(t * 0.9 + i * 2.1) * 14 * sc;
    const ty = mistBaseY + 2 * sc - phase * 38 * sc;
    const curlX = Math.sin(phase * Math.PI * 2.2 + i) * 14 * sc;

    g.strokeStyle = i % 2 === 0 ? 'rgba(126, 249, 255, 0.36)' : 'rgba(184, 179, 255, 0.34)';
    g.lineWidth = (2.6 - phase * 1.4) * sc;
    g.lineCap = 'round';
    g.globalAlpha = env * 0.85;
    g.beginPath();
    g.moveTo(tx, ty + 16 * sc);
    g.bezierCurveTo(
      tx + curlX * 0.7, ty + 6 * sc,
      tx - curlX * 0.8, ty - 4 * sc,
      tx + curlX * 0.5, ty - 14 * sc
    );
    g.stroke();
  }
  g.restore();
}

/**
 * Subtle phantom galleon mast & tattered spectral sails shimmering in deep background mist (7pc).
 */
function drawGhostFleetMistBackdrop(g, dockX, dockY, waterY, W, H, sc, t, fleetPulse) {
  const cx = dockX + 24 * sc + Math.sin(t * 0.45) * 8 * sc;
  const cy = Math.min(dockY, waterY) - 64 * sc + Math.cos(t * 0.62) * 4 * sc;
  const alpha = clamp(0.11 + Math.sin(t * 0.8) * 0.025 + fleetPulse * 0.16, 0.06, 0.32);

  g.save();
  g.translate(cx, cy);
  g.scale(sc, sc);
  g.globalAlpha = alpha;
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // Ethereal phantom mainmast & yardarms
  g.strokeStyle = PAL.cyan;
  g.lineWidth = 2.6;
  g.beginPath();
  g.moveTo(0, 62);
  g.lineTo(0, -86);
  g.moveTo(-54, -46);
  g.quadraticCurveTo(0, -52, 54, -46);
  g.moveTo(-40, -14);
  g.quadraticCurveTo(0, -18, 40, -14);
  g.stroke();

  // Billowing tattered spectral sails
  const billow = Math.sin(t * 1.7) * 8;
  const sailGrad = g.createLinearGradient(0, -52, 0, 26);
  sailGrad.addColorStop(0, 'rgba(126, 249, 255, 0.75)');
  sailGrad.addColorStop(0.55, 'rgba(184, 179, 255, 0.48)');
  sailGrad.addColorStop(1, 'rgba(126, 249, 255, 0)');
  g.fillStyle = sailGrad;
  g.beginPath();
  g.moveTo(-48, -46);
  g.quadraticCurveTo(0, -51, 48, -46);
  g.quadraticCurveTo(42 + billow, -16, 36 + billow * 0.7, 16);
  // Tattered pennant hem
  g.lineTo(18 + billow * 0.5, 4);
  g.lineTo(4 + billow * 0.4, 22);
  g.lineTo(-14 + billow * 0.3, 6);
  g.lineTo(-34 + billow * 0.4, 18);
  g.quadraticCurveTo(-40 + billow * 0.5, -16, -48, -46);
  g.closePath();
  g.fill();

  // Fluttering ghost ship crow's-nest pennant
  g.strokeStyle = PAL.lavender;
  g.lineWidth = 2.0;
  g.beginPath();
  g.moveTo(0, -84);
  g.bezierCurveTo(18, -88 + billow * 0.4, 34, -76 - billow * 0.5, 52, -82 + billow * 0.6);
  g.stroke();

  // Pale crow's-nest spirit beacon dot
  drawSpectralGlint(g, 0, -86, 8 + fleetPulse * 5, t * 0.9, PAL.core, PAL.cyan, 0.9);

  g.restore();
}

/**
 * Luminous foreshortened arcane nautical Spectral Summoning Seal hovering beneath each Ghost Cat.
 */
function drawSummoningSeal(g, cx, cy, radius, t, seed = 1, flare = 0) {
  if (!(radius > 2)) return;
  const r = radius * (1 + flare * 0.24);
  const pulse = 0.85 + 0.15 * Math.sin(t * 3.8 + seed * 2.5) + flare * 0.4;

  g.save();
  g.translate(cx, cy);
  g.scale(1, 0.34);

  // 1. Soft additive floor ectoplasm pool
  g.save();
  g.globalCompositeOperation = 'lighter';
  const rg = g.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.48);
  rg.addColorStop(0, `rgba(240, 255, 255, ${clamp(0.42 * pulse, 0, 0.85)})`);
  rg.addColorStop(0.42, `rgba(126, 249, 255, ${clamp(0.32 * pulse, 0, 0.65)})`);
  rg.addColorStop(0.76, `rgba(148, 134, 245, ${clamp(0.18 * pulse, 0, 0.42)})`);
  rg.addColorStop(1, 'rgba(126, 249, 255, 0)');
  g.fillStyle = rg;
  g.beginPath();
  g.arc(0, 0, r * 1.48, 0, TAU);
  g.fill();
  g.restore();

  // 2. Outer rotating nautical compass-ring
  const rotOuter = t * (0.62 + flare * 1.8) + seed;
  g.save();
  g.rotate(rotOuter);

  // Double hairline outer boundary
  g.strokeStyle = PAL.cyan;
  g.lineWidth = 2.0 + flare * 1.1;
  g.globalAlpha = clamp(0.76 + flare * 0.24, 0, 1);
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.stroke();

  g.strokeStyle = PAL.lavender;
  g.lineWidth = 1.25;
  g.globalAlpha = 0.65;
  g.beginPath();
  g.arc(0, 0, r * 0.84, 0, TAU);
  g.stroke();

  // Compass degree tick marks & 4 cardinal nautical chevrons
  g.strokeStyle = PAL.core;
  g.lineWidth = 1.4;
  g.globalAlpha = 0.78;
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    const isCard = i % 4 === 0;
    const r0 = r * (isCard ? 0.78 : 0.86);
    const r1 = r * (isCard ? 1.12 : 0.99);
    g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
  }
  g.stroke();

  // Cardinal nautical diamond pips
  g.fillStyle = PAL.core;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    const px = Math.cos(a) * r * 1.06;
    const py = Math.sin(a) * r * 1.06;
    g.beginPath();
    g.arc(px, py, 2.5 + flare * 1.2, 0, TAU);
    g.fill();
  }
  g.restore();

  // 3. Inner counter-rotating 8-point Nautical Compass-Star (Wind Rose)
  const rotInner = -t * (0.95 + flare * 2.2) - seed * 1.4;
  g.save();
  g.rotate(rotInner);

  // Secondary 4 diagonal lavender star rays
  g.fillStyle = 'rgba(184, 179, 255, 0.56)';
  g.strokeStyle = PAL.lavender;
  g.lineWidth = 1.2;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + Math.PI * 0.25;
    const rad = i % 2 === 0 ? r * 0.72 : r * 0.22;
    if (i === 0) g.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else g.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  g.closePath();
  g.fill();
  g.stroke();

  // Primary 4 sharp cyan-white compass-rose needles
  g.fillStyle = 'rgba(126, 249, 255, 0.78)';
  g.strokeStyle = PAL.core;
  g.lineWidth = 1.4;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const rad = i % 2 === 0 ? r * 0.88 : r * 0.2;
    if (i === 0) g.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else g.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  g.closePath();
  g.fill();
  g.stroke();

  // Luminous heart core
  g.fillStyle = PAL.core;
  g.beginPath();
  g.arc(0, 0, r * 0.14, 0, TAU);
  g.fill();
  g.restore();

  // 4. Flare expansion shock ring on clone cast/catch
  if (flare > 0.04) {
    const expR = r * (1.0 + (1 - flare) * 0.95);
    g.strokeStyle = PAL.core;
    g.lineWidth = 2.6 * flare;
    g.globalAlpha = flare * 0.9;
    g.beginPath();
    g.arc(0, 0, expR, 0, TAU);
    g.stroke();
  }

  g.restore();
}

/**
 * Curling turquoise ectoplasm trails streaming lazily downward from each levitating Ghost Cat's paws.
 */
function drawClonePawTrails(g, hx, hy, sc, t, seed = 1, flare = 0) {
  g.save();
  g.lineCap = 'round';

  const strands = [
    { ox: -11 * sc, oy: -4 * sc, len: 24 * sc, w: 3.4 * sc, ph: 0.0 },
    { ox: 0,        oy: -1 * sc, len: 30 * sc, w: 4.2 * sc, ph: 1.7 },
    { ox: 11 * sc,  oy: -4 * sc, len: 23 * sc, w: 3.2 * sc, ph: 3.4 },
  ];

  for (let s = 0; s < strands.length; s++) {
    const st = strands[s];
    const sx = hx + st.ox;
    const sy = hy + st.oy;
    const len = st.len * (1 + flare * 0.35);
    const wave1 = Math.sin(t * 4.4 + seed * 3 + st.ph) * 6.5 * sc;
    const wave2 = Math.cos(t * 3.6 + seed * 2 + st.ph) * 9.0 * sc;

    // Outer violet-turquoise mist veil
    const grad = g.createLinearGradient(sx, sy, sx + wave2, sy + len);
    grad.addColorStop(0, `rgba(126, 249, 255, ${0.65 + flare * 0.25})`);
    grad.addColorStop(0.55, `rgba(184, 179, 255, ${0.38 + flare * 0.2})`);
    grad.addColorStop(1, 'rgba(126, 249, 255, 0)');

    g.strokeStyle = grad;
    g.lineWidth = st.w * 1.9;
    g.beginPath();
    g.moveTo(sx, sy);
    g.bezierCurveTo(
      sx + wave1, sy + len * 0.36,
      sx - wave1 * 0.75, sy + len * 0.7,
      sx + wave2 * 0.65, sy + len
    );
    g.stroke();

    // Inner bright aqua silk core
    g.strokeStyle = `rgba(244, 255, 255, ${0.52 + flare * 0.35})`;
    g.lineWidth = Math.max(0.9, st.w * 0.45);
    g.stroke();
  }

  // Tiny rising detached ectoplasm beads floating up past the ghost cat's silhouette
  for (let i = 0; i < 4; i++) {
    const u = (t * (0.48 + i * 0.11) + hash2(seed * 7.3, i * 4.1)) % 1;
    const bx = hx + (hash2(i * 5.1, seed) - 0.5) * 32 * sc + Math.sin(u * Math.PI * 2.5 + seed + i) * 5 * sc;
    const by = hy + 4 * sc - u * 52 * sc;
    const br = (2.2 + (i % 2) * 1.1) * sc * Math.sin(u * Math.PI);
    if (br > 0.4) {
      g.fillStyle = i % 2 === 0 ? PAL.cyan : PAL.lavender;
      g.globalAlpha = Math.sin(u * Math.PI) * (0.68 + flare * 0.25);
      g.beginPath();
      g.ellipse(bx, by, br * 0.72, br * 1.3, 0, 0, TAU);
      g.fill();
    }
  }

  g.restore();
}

/**
 * Synchronized ethereal spirit-tether thread linking Koma's floating lantern to a Ghost Cat Sailor.
 */
function drawSpiritTether(g, x0, y0, x1, y1, t, seed = 1, pulse = 0) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return;

  const mx = (x0 + x1) * 0.5;
  const my = (y0 + y1) * 0.5 - Math.min(34, dist * 0.16) + Math.sin(t * 2.3 + seed * 2.1) * 7;

  const evalQuad = (u) => {
    const inv = 1 - u;
    return [
      inv * inv * x0 + 2 * inv * u * mx + u * u * x1,
      inv * inv * y0 + 2 * inv * u * my + u * u * y1,
    ];
  };

  g.save();
  g.lineCap = 'round';

  // 1. Wide translucent periwinkle-turquoise additive glow thread
  g.save();
  g.globalCompositeOperation = 'lighter';
  const grad = g.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, 'rgba(126, 249, 255, 0.46)');
  grad.addColorStop(0.5, 'rgba(184, 179, 255, 0.34)');
  grad.addColorStop(1, 'rgba(126, 249, 255, 0.46)');
  g.strokeStyle = grad;
  g.lineWidth = 4.6 + pulse * 3.8;
  g.globalAlpha = 0.42 + pulse * 0.4;
  g.beginPath();
  g.moveTo(x0, y0);
  g.quadraticCurveTo(mx, my, x1, y1);
  g.stroke();
  g.restore();

  // 2. Delicate harmonic braided spirit filament
  const segs = 18;
  g.strokeStyle = 'rgba(184, 179, 255, 0.54)';
  g.lineWidth = 1.15;
  g.beginPath();
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const [px, py] = evalQuad(u);
    const wave = Math.sin(u * Math.PI * 4 - t * 5.2 + seed * 3) * 3.2 * Math.sin(u * Math.PI);
    if (i === 0) g.moveTo(px, py + wave);
    else g.lineTo(px, py + wave);
  }
  g.stroke();

  // 3. Crisp bright spectral cyan core thread
  g.strokeStyle = PAL.cyan;
  g.lineWidth = 1.35 + pulse * 1.1;
  g.globalAlpha = 0.62 + pulse * 0.34;
  g.beginPath();
  g.moveTo(x0, y0);
  g.quadraticCurveTo(mx, my, x1, y1);
  g.stroke();

  // 4. Gliding soul-light beads streaming along the tether
  for (let i = 0; i < 2; i++) {
    const u = (t * (0.42 + pulse * 0.55) + i * 0.5 + seed * 0.19) % 1;
    const [bx, by] = evalQuad(u);
    const env = Math.sin(u * Math.PI);
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = i === 0 ? PAL.core : PAL.cyan;
    g.globalAlpha = env * (0.85 + pulse * 0.15);
    g.beginPath();
    g.arc(bx, by, (2.2 + pulse * 1.8) * (0.6 + env * 0.5), 0, TAU);
    g.fill();
    g.restore();
  }

  g.restore();
}

/**
 * Translucent stylized Phantom Spectral Anchor Emblem flashing inside the 7pc Spirit Surge splash!
 */
function drawPhantomAnchorGlyph(g, x, y, size, progress) {
  const k = clamp(progress, 0, 1);
  if (k <= 0.01 || k >= 0.99 || size <= 2) return;

  const rise = easeOutCubic(clamp(k / 0.55, 0, 1));
  const fade = k < 0.2 ? k / 0.2 : 1 - easeInCubic((k - 0.2) / 0.8);
  if (fade <= 0.01) return;

  const sc = size * (0.72 + rise * 0.42);
  const py = y - rise * size * 1.15;

  g.save();
  g.translate(x, py);
  g.scale(sc / 28, sc / 28);
  g.globalAlpha = fade * 0.82;
  g.lineCap = 'round';
  g.lineJoin = 'round';

  // Additive turquoise bloom silhouette
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = PAL.cyan;
  g.lineWidth = 7.5;
  g.globalAlpha = fade * 0.36;
  const traceAnchor = () => {
    g.beginPath();
    // Ring
    g.arc(0, -18, 4.6, 0, TAU);
    // Vertical shank
    g.moveTo(0, -13.4);
    g.lineTo(0, 14);
    // Cross stock
    g.moveTo(-11, -7.5);
    g.lineTo(11, -7.5);
    // Curved anchor fluke arms
    g.moveTo(-16, 4);
    g.quadraticCurveTo(-11, 16, 0, 15.5);
    g.quadraticCurveTo(11, 16, 16, 4);
    // Sharp barbed tips
    g.moveTo(-16, 4);
    g.lineTo(-11.5, 5.2);
    g.moveTo(-16, 4);
    g.lineTo(-17.8, 8.8);
    g.moveTo(16, 4);
    g.lineTo(11.5, 5.2);
    g.moveTo(16, 4);
    g.lineTo(17.8, 8.8);
  };
  traceAnchor();
  g.stroke();
  g.restore();

  // Crisp indigo-teal contour + luminous aqua-white core
  g.strokeStyle = PAL.ghostInk;
  g.lineWidth = 4.6;
  traceAnchor();
  g.stroke();

  g.strokeStyle = PAL.cyan;
  g.lineWidth = 2.6;
  traceAnchor();
  g.stroke();

  g.strokeStyle = PAL.core;
  g.lineWidth = 1.1;
  traceAnchor();
  g.stroke();

  g.restore();
}

// ═══════════════════════════════════════════════════════════════════════════
//  MAIN SET 06 RENDERER FACTORY
// ═══════════════════════════════════════════════════════════════════════════

export function createSetRenderer() {
  // Persistent internal runtime state (all pools strictly bounded for 60fps!)
  const state = {
    time: 0,
    lastW: 960,
    lastH: 540,
    lastDockX: 220,
    lastDockY: 322,
    lastWaterY: 360,
    lastScale: 1,
    lastTierCount: 0,
    lastMainTip: null,
    lastVfx: null,

    // Lantern vitality & absorption feedback
    lanternCharge: 0,
    lanternSwayVel: 0,
    lanternSwayOffset: 0,
    fleetPulse: 0,

    // Synced wave detection & deduplication
    lastGhostCatchAt: -10,
    lastEventStamp: -10,
    lastEventX: -1,
    kanjiToggle: 0,

    // Per-clone animation memory (up to 4 clones)
    cloneFlare: [0, 0, 0, 0],
    clonePrevDip: [0, 0, 0, 0],
    tetherPulse: [0, 0, 0, 0],

    // Fixed ambient orbiting hitodama spirit wisps around dock lanterns
    dockWisps: Array.from({ length: 7 }, (_, i) => ({
      lanternIdx: i % 3,
      orbitRx: 24 + (i % 3) * 14 + hash2(i, 2.3) * 10,
      orbitRy: 14 + (i % 2) * 9 + hash2(i, 7.1) * 7,
      speed: (i % 2 === 0 ? 1 : -1) * (0.85 + hash2(i, 5.7) * 0.75),
      phase: (i / 7) * TAU + hash2(i, 9.3),
      size: 2.8 + hash2(i, 4.1) * 2.4,
      tint: i % 2 === 0 ? 'cyan' : 'lavender',
      prevX: null,
      prevY: null,
      dir: -Math.PI * 0.5,
    })),

    // Bounded transient pools
    surges: [],        // 7pc Spectral Spirit Surges
    homingFlames: [],  // Floating cyan spirit-flames drifting into Koma's lantern
    clonePulses: [],   // Ethereal misty glow pulses around ghost clone rod casts
    castSwirls: [],    // Delicate spectral cast ripples at Koma's rod/lantern
  };

  function _resolveWaterY(waterY, H) {
    if (typeof waterY !== 'number' || Number.isNaN(waterY)) return H * 0.68;
    return waterY > 2 ? waterY : waterY * H;
  }

  function _resolveCoord(val, dim, fallbackNorm) {
    if (typeof val !== 'number' || Number.isNaN(val)) return dim * fallbackNorm;
    return val <= 1.25 ? val * dim : val;
  }

  function _getLanternPositions(dockX, dockY, sc, t) {
    return [
      {
        // Lantern 0: Koma's Hero Anchor Lantern (mid-left fore, prime absorption target)
        x: dockX - 54 * sc + Math.sin(t * 1.15 + 0.4) * 4.5 * sc,
        y: dockY - 76 * sc + Math.sin(t * 2.1 + 0.2) * 6.0 * sc,
        scale: 1.04 * sc,
        seed: 1.1,
      },
      {
        // Lantern 1: Forward Dock Beacon Lantern (upper-right, bridges Koma to ghost crew!)
        x: dockX + 34 * sc + Math.cos(t * 1.05 + 1.8) * 5.0 * sc,
        y: dockY - 108 * sc + Math.sin(t * 1.85 + 2.4) * 5.5 * sc,
        scale: 0.90 * sc,
        seed: 3.7,
      },
      {
        // Lantern 2: High Spectral Stern Lantern (atmospheric back depth)
        x: dockX - 102 * sc + Math.sin(t * 0.92 + 3.1) * 5.5 * sc,
        y: dockY - 116 * sc + Math.cos(t * 1.7 + 1.1) * 5.2 * sc,
        scale: 0.74 * sc,
        seed: 6.3,
      },
    ];
  }

  function _resolveGhostClones(ctx) {
    const W = ctx?.W || state.lastW;
    const dockX = ctx?.dockX ?? state.lastDockX;
    const dockY = ctx?.dockY ?? state.lastDockY;
    const t = ctx?.t ?? state.time;
    const tierCount = ctx?.tierCount ?? state.lastTierCount;

    const rawHelpers = Array.isArray(ctx?.helpers)
      ? ctx.helpers
      : Array.isArray(ctx?.rt?.helpers)
      ? ctx.rt.helpers
      : null;

    if (rawHelpers) {
      const ghosts = rawHelpers.filter((h) => h && h.kind === 'ghost');
      if (ghosts.length > 0) {
        return ghosts.map((h, i) => {
          const xOff = typeof h.xOffset === 'number' ? h.xOffset : 0.055 + i * 0.05;
          const wx = typeof h.waterX === 'number' ? h.waterX : 0.48 + i * 0.14;
          const wy = typeof h.waterY === 'number' ? h.waterY : 0.66 + (i % 2) * 0.09;
          const hx = dockX + xOff * W;
          const hy = dockY - 18 - Math.sin(t * 3.5 + wx * 10) * 6;
          return {
            idx: i,
            hx,
            hy,
            waterX: wx,
            waterY: wy,
            bobberDip: h.bobberDip || 0,
            progress: h.progress || 0,
          };
        });
      }
    }

    const count = ctx?.stats?.ghostClones ?? (tierCount >= 7 ? 3 : tierCount >= 4 ? 1 : 0);
    const out = [];
    for (let i = 0; i < count; i++) {
      const xOff = 0.055 + i * 0.05;
      const wx = 0.48 + i * 0.14;
      const wy = 0.66 + (i % 2) * 0.09;
      const hx = dockX + xOff * W;
      const hy = dockY - 18 - Math.sin(t * 3.5 + wx * 10) * 6;
      out.push({ idx: i, hx, hy, waterX: wx, waterY: wy, bobberDip: 0, progress: 0 });
    }
    return out;
  }

  function _pushBounded(arr, item, maxLen) {
    if (arr.length >= maxLen) arr.shift();
    arr.push(item);
  }

  function _spawnCloneCastPulse(cloneIdx, hx, hy, waterX, waterY, strong = false) {
    const idx = clamp(cloneIdx, 0, 3);
    state.cloneFlare[idx] = Math.max(state.cloneFlare[idx], strong ? 1.0 : 0.72);
    state.tetherPulse[idx] = Math.max(state.tetherPulse[idx], strong ? 1.0 : 0.68);
    _pushBounded(
      state.clonePulses,
      {
        idx,
        hx,
        hy,
        waterX,
        waterY,
        strong,
        t: 0,
        dur: strong ? 0.88 : 0.64,
        seed: state.time * 7.3 + idx * 3.1,
      },
      MAX_CLONE_PULSES
    );
  }

  function _spawnHomingFlame(sx, sy, targetLanternIdx, delay = 0, seed = 1) {
    const sc = state.lastScale;
    const archH = (58 + hash2(seed, 3.7) * 74) * sc;
    const lateral = (hash2(seed, 8.9) - 0.5) * 68 * sc;
    _pushBounded(
      state.homingFlames,
      {
        sx,
        sy,
        archH,
        lateral,
        targetIdx: targetLanternIdx,
        delay,
        t: 0,
        dur: 0.78 + hash2(seed, 5.1) * 0.34,
        size: (3.8 + hash2(seed, 2.1) * 2.4) * sc,
        seed,
        tint: hash2(seed, 11.7) > 0.32 ? 'cyan' : 'lavender',
        trail: [],
      },
      MAX_HOMING_FLAMES
    );
  }

  function _triggerSpectralSpiritSurge(payload, ctx, isFull7pc) {
    const W = ctx?.W || state.lastW;
    const H = ctx?.H || state.lastH;
    const sc = ctx?.actorScale || state.lastScale;
    const vfx = ctx?.vfx || state.lastVfx;
    const dockX = ctx?.dockX ?? state.lastDockX;
    const dockY = ctx?.dockY ?? state.lastDockY;

    const sx = _resolveCoord(payload?.xNorm, W, 0.56 + (Math.random() - 0.5) * 0.14);
    const sy = _resolveCoord(payload?.yNorm, H, 0.70);

    // Determine closest ghost clone to trigger synchronized cast/catch resonance
    const clones = _resolveGhostClones(ctx);
    let bestCloneIdx = typeof payload?.helperIdx === 'number' ? payload.helperIdx : 0;
    if (clones.length > 0 && typeof payload?.helperIdx !== 'number') {
      let bestDist = Infinity;
      for (const c of clones) {
        const d = Math.abs(c.waterX * W - sx);
        if (d < bestDist) {
          bestDist = d;
          bestCloneIdx = c.idx;
        }
      }
    }

    // Detect synced catch wave (multiple ghost catches or fleet chorus within 1.45s!)
    const synced = !!payload?.synced || (state.time - state.lastGhostCatchAt < 1.45);
    state.lastGhostCatchAt = state.time;

    // Pulse the triggering ghost clone (and ALL clones softly on synced wave or 7pc!)
    for (const c of clones) {
      if (c.idx === bestCloneIdx || (isFull7pc && synced)) {
        _spawnCloneCastPulse(c.idx, c.hx, c.hy, c.waterX * W, c.waterY * H, isFull7pc);
      } else if (isFull7pc) {
        state.cloneFlare[c.idx] = Math.max(state.cloneFlare[c.idx], 0.52);
        state.tetherPulse[c.idx] = Math.max(state.tetherPulse[c.idx], 0.55);
      }
    }

    // Soft spectral ripple for 4pc-6pc; full dazzling Spectral Spirit Surge for 7pc!
    if (!isFull7pc) {
      if (vfx) {
        vfx.spawnRipple(sx, sy, {
          rx: 46 * sc,
          ry: 15 * sc,
          dur: 0.78,
          color: PAL.core,
          accent: PAL.teal,
          lw: 2.4,
          doubleRing: true,
        });
        vfx.spawnParticles(sx, sy - 6 * sc, {
          count: 5,
          kind: 'ember',
          color: PAL.cyan,
          accent: PAL.lavender,
          speed: 90,
          spread: 1.5,
          dir: -Math.PI * 0.5,
          grav: -65,
          size: 4.0 * sc,
          life: 0.7,
        });
      }
      _spawnHomingFlame(sx, sy - 10 * sc, 0, 0.05, state.time * 5.1);
      return;
    }

    // ─── 7pc ULTIMATE: 幽灵水手舰队 Spectral Spirit Surge! ───
    state.fleetPulse = Math.min(1.2, state.fleetPulse + (synced ? 0.95 : 0.62));
    state.lanternCharge = Math.min(1.3, state.lanternCharge + 0.35);

    const kanjiWord = synced ? 'shu' : (state.kanjiToggle++ % 2 === 0 ? 'pon' : 'shu');
    const seed = Math.floor(state.time * 100) + state.surges.length * 19 + 7;

    // Spawn crisp spectral-cyan calligraphy stamp via vfxEngine if available; else self-drawn fallback
    let stampHandledByVfx = false;
    if (vfx && typeof vfx.spawnKanji === 'function') {
      const W = ctx?.W || 960;
      const H = ctx?.H || 540;
      const kx = clamp(sx + (synced ? 14 : -8) * sc, 82, Math.max(82, W - 82));
      const ky = clamp(sy - (94 + (synced ? 16 : 0)) * sc, 64, Math.max(64, H - 72));
      vfx.spawnKanji(kanjiWord, kx, ky, {
        scale: (synced ? 0.88 : 0.72) * sc,
        rot: synced ? -0.18 : -0.11,
        fill: PAL.cyan,
        fillEnd: PAL.teal,
        outline: '#ffffff',
        outerOutline: INK,
        halftone: false,
        life: 0.82,
      });
      stampHandledByVfx = true;
    }

    if (vfx) {
      vfx.spawnRipple(sx, sy + 2, {
        rx: (synced ? 84 : 66) * sc,
        ry: (synced ? 26 : 21) * sc,
        dur: 0.95,
        color: PAL.core,
        accent: PAL.cyan,
        lw: 3.0 * sc,
        doubleRing: true,
      });
      vfx.spawnKira(sx, sy - 42 * sc, {
        count: synced ? 6 : 4,
        radius: (synced ? 12 : 9.5) * sc,
        color: PAL.core,
        accent: PAL.cyan,
        spread: 44 * sc,
        life: 0.65,
      });
      vfx.spawnParticles(sx, sy - 12 * sc, {
        count: synced ? 10 : 7,
        kind: 'ember',
        color: PAL.cyan,
        accent: PAL.lavender,
        speed: 135,
        spread: 1.9,
        dir: -Math.PI * 0.5,
        grav: -80,
        size: 4.5 * sc,
        life: 0.82,
      });
      if (synced && typeof vfx.addCameraShake === 'function') {
        vfx.addCameraShake(4.2);
      }
    }

    _pushBounded(
      state.surges,
      {
        x: sx,
        y: sy,
        t: 0,
        dur: synced ? 1.38 : 1.18,
        synced,
        seed,
        kanjiWord,
        drawOwnKanji: !stampHandledByVfx,
        scale: sc * (synced ? 1.16 : 0.98),
      },
      MAX_SURGES
    );

    // Launch 4–6 glowing cyan spirit-flames drifting gracefully back into Koma's floating lanterns!
    const flameCount = synced ? 6 : 4;
    for (let i = 0; i < flameCount; i++) {
      const targetIdx = i % 3 === 0 ? 1 : 0; // Majority flow into Koma's Hero Lantern 0, some into Beacon Lantern 1
      _spawnHomingFlame(
        sx + (hash2(seed + i, 2.3) - 0.5) * 28 * sc,
        sy - (28 + i * 16) * sc,
        targetIdx,
        0.14 + i * 0.085,
        seed + i * 13.7
      );
    }

    // Subtle resonance swirl near Koma's dock lantern immediately acknowledging the crew's catch
    _pushBounded(
      state.castSwirls,
      {
        x: dockX - 54 * sc,
        y: dockY - 76 * sc,
        t: 0,
        dur: 0.55,
        maxR: 34 * sc,
        color: PAL.cyan,
      },
      MAX_CAST_SWIRLS
    );
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  PUBLIC SET VFX RENDERER CONTRACT
  // ═════════════════════════════════════════════════════════════════════════

  return {
    id: 'set06_ghost',

    update(dt, ctx = {}) {
      const stepDt = clamp(Number(dt) || 0, 0, 0.05);
      state.time = typeof ctx.t === 'number' ? ctx.t : state.time + stepDt;

      const W = ctx.W || state.lastW;
      const H = ctx.H || state.lastH;
      const sc = ctx.actorScale || clamp(W / 760, 0.78, 1.26);
      const dockX = ctx.dockX ?? W * 0.23;
      const dockY = ctx.dockY ?? H * 0.60;
      const waterY = _resolveWaterY(ctx.waterY, H);
      const tierCount = ctx.tierCount ?? state.lastTierCount;

      state.lastW = W;
      state.lastH = H;
      state.lastScale = sc;
      state.lastDockX = dockX;
      state.lastDockY = dockY;
      state.lastWaterY = waterY;
      state.lastTierCount = tierCount;
      state.lastMainTip = ctx.mainTip || state.lastMainTip;
      state.lastVfx = ctx.vfx || state.lastVfx;

      // 1. Decay lantern absorption glow & pendulum recoil spring
      if (state.lanternCharge > 0) {
        state.lanternCharge = Math.max(0, state.lanternCharge - stepDt * 1.45);
      }
      if (state.fleetPulse > 0) {
        state.fleetPulse = Math.max(0, state.fleetPulse - stepDt * 0.85);
      }
      // Spring damper for lantern gentle nudge
      const kSpring = 46;
      const kDamp = 6.5;
      state.lanternSwayVel += (-kSpring * state.lanternSwayOffset - kDamp * state.lanternSwayVel) * stepDt;
      state.lanternSwayOffset += state.lanternSwayVel * stepDt;

      // 2. Decay per-clone summoning flare & spirit-tether pulses
      for (let i = 0; i < 4; i++) {
        if (state.cloneFlare[i] > 0) state.cloneFlare[i] = Math.max(0, state.cloneFlare[i] - stepDt * 1.6);
        if (state.tetherPulse[i] > 0) state.tetherPulse[i] = Math.max(0, state.tetherPulse[i] - stepDt * 1.5);
      }

      // 3. Watch live helper bobberDip spikes if ctx.helpers is supplied (automatic sync backup!)
      if (tierCount >= 4 && Array.isArray(ctx.helpers)) {
        const clones = _resolveGhostClones(ctx);
        for (const c of clones) {
          const idx = clamp(c.idx, 0, 3);
          const prev = state.clonePrevDip[idx] || 0;
          if (c.bobberDip > 0.72 && prev <= 0.55) {
            // Only synthesize a pulse/surge if no explicit 'ghost-catch' just fired
            if (state.time - state.lastEventStamp > 0.14) {
              _triggerSpectralSpiritSurge(
                { xNorm: c.waterX, yNorm: c.waterY, helperIdx: c.idx },
                ctx,
                tierCount >= 7
              );
            }
          }
          state.clonePrevDip[idx] = c.bobberDip;
        }
      }

      // 4. Step orbiting dock hitodama spirit wisps around the ornate lanterns
      if (tierCount >= 2) {
        const lanterns = _getLanternPositions(dockX, dockY, sc, state.time);
        for (let i = 0; i < state.dockWisps.length; i++) {
          const w = state.dockWisps[i];
          w.phase += w.speed * stepDt;
          const anchor = lanterns[w.lanternIdx] || lanterns[0];
          const nx = anchor.x + Math.cos(w.phase) * w.orbitRx * sc;
          const ny = anchor.y + Math.sin(w.phase * 1.15) * w.orbitRy * sc - 4 * sc;
          if (w.prevX !== null) {
            const dx = nx - w.prevX;
            const dy = ny - w.prevY;
            if (dx * dx + dy * dy > 0.04) {
              w.dir = Math.atan2(dy, dx);
            }
          }
          w.prevX = nx;
          w.prevY = ny;
          w.x = nx;
          w.y = ny;
          w.depth = Math.sin(w.phase); // [-1..1] for subtle scale/alpha depth feel
        }
      }

      // 5. Compact & step 7pc Spectral Spirit Surges
      let wIdx = 0;
      for (let i = 0; i < state.surges.length; i++) {
        const s = state.surges[i];
        s.t += stepDt;
        if (s.t < s.dur) state.surges[wIdx++] = s;
      }
      state.surges.length = wIdx;

      // 6. Compact & step homing soul-flames gliding into Koma's floating lanterns
      const lanterns = _getLanternPositions(dockX, dockY, sc, state.time);
      wIdx = 0;
      for (let i = 0; i < state.homingFlames.length; i++) {
        const f = state.homingFlames[i];
        if (f.delay > 0) {
          f.delay -= stepDt;
          state.homingFlames[wIdx++] = f;
          continue;
        }
        f.t += stepDt;
        const k = clamp(f.t / f.dur, 0, 1);
        const target = lanterns[f.targetIdx] || lanterns[0];
        const e = easeInCubic(k * 0.45) * 0.35 + easeOutCubic(k) * 0.65;

        // Graceful arched Bézier flight curve with ethereal ghost-wobble
        const cx = (f.sx + target.x) * 0.5 + f.lateral;
        const cy = Math.min(f.sy, target.y) - f.archH;
        const inv = 1 - e;
        const px = inv * inv * f.sx + 2 * inv * e * cx + e * e * target.x;
        const py = inv * inv * f.sy + 2 * inv * e * cy + e * e * target.y;
        const wob = Math.sin(f.t * 11 + f.seed) * 7.5 * sc * Math.sin(k * Math.PI);

        const prevX = f.x ?? f.sx;
        const prevY = f.y ?? f.sy;
        f.x = px;
        f.y = py + wob;
        f.dir = Math.atan2(f.y - prevY, f.x - prevX);

        f.trail.push([f.x, f.y]);
        if (f.trail.length > 10) f.trail.shift();

        if (k >= 1) {
          // Soul-flame absorbed into Koma's floating soul lantern!
          state.lanternCharge = Math.min(1.35, state.lanternCharge + 0.34);
          state.lanternSwayVel += (f.sx > target.x ? -0.45 : 0.45);
          if (ctx.vfx && typeof ctx.vfx.spawnKira === 'function') {
            ctx.vfx.spawnKira(target.x, target.y - 2 * sc, {
              count: 2,
              radius: 8.5 * sc,
              color: PAL.core,
              accent: PAL.cyan,
              spread: 18 * sc,
              life: 0.48,
            });
          }
          continue;
        }
        state.homingFlames[wIdx++] = f;
      }
      state.homingFlames.length = wIdx;

      // 7. Compact & step ghost clone rod-cast misty glow pulses
      wIdx = 0;
      for (let i = 0; i < state.clonePulses.length; i++) {
        const cp = state.clonePulses[i];
        cp.t += stepDt;
        if (cp.t < cp.dur) state.clonePulses[wIdx++] = cp;
      }
      state.clonePulses.length = wIdx;

      // 8. Compact & step cast swirl rings
      wIdx = 0;
      for (let i = 0; i < state.castSwirls.length; i++) {
        const cs = state.castSwirls[i];
        cs.t += stepDt;
        if (cs.t < cs.dur) state.castSwirls[wIdx++] = cs;
      }
      state.castSwirls.length = wIdx;
    },

    /**
     * Custom Fishing Line Shader:
     * Ethereal translucent spectral ectoplasm silk ribbon glowing icy turquoise & periwinkle violet,
     * with braided phantom filament, gliding soul-light beads, and tiny drifting soul-fire embers
     * curling gently off the line into the mist!
     */
    drawLine(g, x0, y0, x1, y1, opts = {}) {
      const {
        t = state.time,
        phase = 'waiting',
        slot = 0,
        castFrac = 1,
      } = opts;

      const tension =
        typeof opts.tension === 'number'
          ? clamp(opts.tension, 0, 1)
          : phase === 'biting'
          ? 0.94
          : phase === 'reeling'
          ? 0.78
          : phase === 'casting'
          ? 0.52
          : 0.16;

      const dx = x1 - x0;
      const dy = y1 - y0;
      const dist = Math.hypot(dx, dy);
      if (dist < 2) return;

      const isBiting = phase === 'biting' || tension > 0.72;
      const isCasting = phase === 'casting' && castFrac < 0.99;

      // Catenary sag softens dynamically with tension; whip arch while casting
      const sag = isCasting
        ? lerp(34, 14, castFrac) * Math.sin(castFrac * Math.PI)
        : lerp(26, 3.5, clamp(tension, 0, 1));
      const mx = (x0 + x1) * 0.5;
      const my = (y0 + y1) * 0.5 + sag;

      const segs = 22;
      const spine = new Array(segs + 1);
      const normals = new Array(segs + 1);

      // Compute undulating spectral silk spine points
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const inv = 1 - u;
        const env = Math.sin(u * Math.PI);
        const bx = inv * inv * x0 + 2 * inv * u * mx + u * u * x1;
        const by = inv * inv * y0 + 2 * inv * u * my + u * u * y1;

        // Tangent for perpendicular wave displacement
        const tx = 2 * inv * (mx - x0) + 2 * u * (x1 - mx);
        const ty = 2 * inv * (my - y0) + 2 * u * (y1 - my);
        const tLen = Math.hypot(tx, ty) || 1;
        const nx = -ty / tLen;
        const ny = tx / tLen;

        // Ethereal slow silk drift when waiting; crisp resonant shimmer when biting!
        const slowWave = Math.sin(u * 7.5 - t * 3.4 + slot * 2.1) * (5.2 * (1 - tension * 0.65));
        const tautVib = isBiting
          ? Math.sin(u * 20 - t * 34 + slot) * (2.8 * tension)
          : Math.cos(u * 11 + t * 2.1 + slot) * 1.4;
        const disp = (slowWave + tautVib) * env;

        spine[i] = [bx + nx * disp, by + ny * disp];
        normals[i] = [nx, ny];
      }

      // Build tapered billowing ectoplasm ribbon Path2D
      const buildRibbon = (halfWidthBase, swellAmp, phaseShift) => {
        const p = new Path2D();
        for (let i = 0; i <= segs; i++) {
          const u = i / segs;
          const env = Math.pow(Math.sin(u * Math.PI), 0.72);
          const billow = 1 + Math.sin(u * 9 - t * 4.5 + phaseShift) * swellAmp;
          const hw = Math.max(0.45, halfWidthBase * (0.28 + env * 0.92) * billow);
          const [px, py] = spine[i];
          const [nx, ny] = normals[i];
          if (i === 0) p.moveTo(px + nx * hw, py + ny * hw);
          else p.lineTo(px + nx * hw, py + ny * hw);
        }
        for (let i = segs; i >= 0; i--) {
          const u = i / segs;
          const env = Math.pow(Math.sin(u * Math.PI), 0.72);
          const billow = 1 + Math.cos(u * 9 - t * 4.2 + phaseShift) * swellAmp;
          const hw = Math.max(0.45, halfWidthBase * (0.28 + env * 0.92) * billow);
          const [px, py] = spine[i];
          const [nx, ny] = normals[i];
          p.lineTo(px - nx * hw, py - ny * hw);
        }
        p.closePath();
        return p;
      };

      g.save();
      g.lineCap = 'round';
      g.lineJoin = 'round';

      // Layer 1: Wide ethereal periwinkle-turquoise ectoplasm silk veil (additive)
      g.save();
      g.globalCompositeOperation = 'lighter';
      const veilGrad = g.createLinearGradient(x0, y0, x1, y1);
      veilGrad.addColorStop(0, 'rgba(126, 249, 255, 0.34)');
      veilGrad.addColorStop(0.42, 'rgba(184, 179, 255, 0.38)');
      veilGrad.addColorStop(0.78, 'rgba(70, 216, 210, 0.36)');
      veilGrad.addColorStop(1, 'rgba(126, 249, 255, 0.44)');
      g.fillStyle = veilGrad;
      g.globalAlpha = 0.65 + tension * 0.25;
      g.fill(buildRibbon(5.4 + tension * 2.2, 0.28, slot));
      g.restore();

      // Layer 2: Secondary braided periwinkle-violet spirit filament helixing around silk
      g.strokeStyle = PAL.lavender;
      g.lineWidth = 1.45 + tension * 0.5;
      g.globalAlpha = 0.72;
      g.beginPath();
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const env = Math.sin(u * Math.PI);
        const helix = Math.sin(u * Math.PI * 6 - t * (isBiting ? 14 : 4.6) + slot) * (4.4 - tension * 1.4) * env;
        const [px, py] = spine[i];
        const [nx, ny] = normals[i];
        if (i === 0) g.moveTo(px + nx * helix, py + ny * helix);
        else g.lineTo(px + nx * helix, py + ny * helix);
      }
      g.stroke();

      // Layer 3: Tapered luminous icy-turquoise & lavender silk ribbon body
      const silkGrad = g.createLinearGradient(x0, y0, x1, y1);
      silkGrad.addColorStop(0, PAL.core);
      silkGrad.addColorStop(0.28, PAL.cyan);
      silkGrad.addColorStop(0.62, PAL.lavender);
      silkGrad.addColorStop(1, PAL.cyan);
      g.fillStyle = silkGrad;
      g.globalAlpha = 0.88;
      g.fill(buildRibbon(2.15 + tension * 0.65, 0.14, slot + 1.5));

      // Layer 4: Crisp incandescent aqua-white silk heart spine
      g.strokeStyle = PAL.core;
      g.lineWidth = 1.05 + tension * 0.6;
      g.globalAlpha = 0.85 + tension * 0.15;
      g.beginPath();
      g.moveTo(spine[0][0], spine[0][1]);
      for (let i = 1; i <= segs; i++) g.lineTo(spine[i][0], spine[i][1]);
      g.stroke();

      // Layer 5: Gliding soul-light pearls traveling down the silk
      const pearlCount = isBiting ? 4 : 3;
      const pearlSpeed = isBiting ? 1.45 : isCasting ? 1.9 : 0.46;
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let p = 0; p < pearlCount; p++) {
        const u = (t * pearlSpeed + p / pearlCount + slot * 0.27) % 1;
        const fIdx = u * segs;
        const i0 = Math.min(segs - 1, Math.floor(fIdx));
        const frac = fIdx - i0;
        const px = lerp(spine[i0][0], spine[i0 + 1][0], frac);
        const py = lerp(spine[i0][1], spine[i0 + 1][1], frac);
        const env = Math.sin(u * Math.PI);
        const pr = (2.4 + tension * 1.4) * (0.55 + env * 0.6);

        const pg = g.createRadialGradient(px, py, 0, px, py, pr * 2.5);
        pg.addColorStop(0, PAL.core);
        pg.addColorStop(0.45, PAL.cyan);
        pg.addColorStop(1, 'rgba(126,249,255,0)');
        g.fillStyle = pg;
        g.globalAlpha = env * 0.9;
        g.beginPath();
        g.arc(px, py, pr * 2.5, 0, TAU);
        g.fill();
      }
      g.restore();

      // Layer 6: Tiny drifting soul-fire embers curling gently off the silk into the mist!
      const emberCount = isBiting ? 9 : 7;
      for (let e = 0; e < emberCount; e++) {
        const seed = e * 5.7 + slot * 13.1;
        const lifeU = (t * (0.48 + hash2(seed, 1.3) * 0.38) + hash2(seed, 4.9)) % 1;
        const anchorU = clamp(0.12 + (e / emberCount) * 0.78 + (hash2(seed, 8.1) - 0.5) * 0.08, 0.08, 0.92);
        const fIdx = anchorU * segs;
        const i0 = Math.min(segs - 1, Math.floor(fIdx));
        const frac = fIdx - i0;
        const ax = lerp(spine[i0][0], spine[i0 + 1][0], frac);
        const ay = lerp(spine[i0][1], spine[i0 + 1][1], frac);

        // Gentle S-curve drift upward into the mist
        const riseY = lifeU * (22 + hash2(seed, 3.3) * 20);
        const curlX =
          Math.sin(lifeU * Math.PI * 2.2 + seed) * (6 + lifeU * 8) +
          (hash2(seed, 6.7) - 0.35) * lifeU * 14;
        const ex = ax + curlX;
        const ey = ay - riseY;
        const env = Math.sin(lifeU * Math.PI);
        const eSize = (1.9 + hash2(seed, 9.2) * 1.8 + tension * 0.9) * env;

        if (eSize > 0.55) {
          // Tiny wispy smoke-curl tail connecting ember back toward its drift trail
          g.strokeStyle = e % 2 === 0 ? 'rgba(126, 249, 255, 0.35)' : 'rgba(184, 179, 255, 0.35)';
          g.lineWidth = Math.max(0.65, eSize * 0.45);
          g.globalAlpha = env * 0.62;
          g.beginPath();
          g.moveTo(ex, ey + eSize * 0.6);
          g.quadraticCurveTo(
            ex - Math.cos(lifeU * 6 + seed) * 4,
            ey + 5.5,
            ex - curlX * 0.25,
            ey + 10
          );
          g.stroke();

          // Tear-shaped mini soul-fire ember
          drawGhostFlame(g, ex, ey, eSize, t, seed, {
            outerColor: e % 2 === 0 ? PAL.lavender : PAL.cyan,
            midColor: e % 2 === 0 ? PAL.teal : PAL.violet,
            brightColor: PAL.cyan,
            coreColor: PAL.core,
            inkColor: null,
            alpha: env * 0.92,
            swayAmp: 0.9,
            tall: 1.05,
            glowScale: 2.1,
          });
        }
      }

      // Layer 7: Delicate spirit-knot glint anchoring line at rod tip
      drawSpectralGlint(
        g,
        x0,
        y0,
        (5.5 + tension * 3.5) * (0.9 + 0.1 * Math.sin(t * 9)),
        t * 1.1,
        PAL.core,
        PAL.cyan,
        0.85
      );

      g.restore();
    },

    /**
     * Custom Bobber Aura / Water Interaction:
     * Hauntingly cute floating ghost-lantern aura:
     * - Shimmering misty cyan-lavender reflection pool dancing on dark water
     * - Flickering twin willow-wisp flames orbiting the bobber in 3D tilted orbits
     * Returns `false` so the host renders the bobber sprite cleanly on top!
     */
    drawBobber(g, x, y, opts = {}) {
      const {
        t = state.time,
        phase = 'waiting',
        waitProgress = 0,
        slot = 0,
      } = opts;

      if (phase === 'idle' || phase === 'casting') return;
      const isBiting = phase === 'biting';
      const wp = clamp(waitProgress, 0, 1);
      const pulse = 0.88 + 0.12 * Math.sin(t * (isBiting ? 14 : 3.6) + slot * 2);
      const poolY = y + 7;

      g.save();

      // 1. Misty Cyan-Lavender Reflection Pool shimmering on the dark water
      const poolRx = (30 + wp * 9 + (isBiting ? 10 : 0)) * pulse;
      const poolRy = poolRx * 0.34;

      g.save();
      g.translate(x, poolY);
      g.scale(1, 0.36);
      const poolGrad = g.createRadialGradient(0, 0, 2, 0, 0, poolRx * 1.35);
      poolGrad.addColorStop(0, `rgba(240, 255, 255, ${isBiting ? 0.56 : 0.36})`);
      poolGrad.addColorStop(0.32, `rgba(126, 249, 255, ${isBiting ? 0.48 : 0.34})`);
      poolGrad.addColorStop(0.68, `rgba(164, 150, 255, ${isBiting ? 0.34 : 0.24})`);
      poolGrad.addColorStop(1, 'rgba(90, 82, 196, 0)');
      g.fillStyle = poolGrad;
      g.beginPath();
      g.arc(0, 0, poolRx * 1.35, 0, TAU);
      g.fill();
      g.restore();

      // Shimmering broken water-caustic reflection bands under the ghost lantern bobber
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) {
        const ly = poolY + 1 + i * 4.2;
        const span = (22 - i * 3.8 + (isBiting ? 6 : 0)) * (0.85 + 0.15 * Math.sin(t * 4.8 + i * 1.7 + slot));
        const shift = Math.sin(t * 3.2 + i * 2.3 + slot) * 4.5;
        const thick = Math.max(1.0, 2.5 - i * 0.42);
        g.fillStyle = i % 2 === 0 ? 'rgba(126, 249, 255, 0.52)' : 'rgba(196, 188, 255, 0.46)';
        g.beginPath();
        g.moveTo(x + shift - span, ly);
        g.quadraticCurveTo(x + shift, ly - thick, x + shift + span, ly);
        g.quadraticCurveTo(x + shift, ly + thick, x + shift - span, ly);
        g.closePath();
        g.fill();
      }
      g.restore();

      // Gentle breathing ethereal ripple ring around bobber waterline
      const ripProg = (t * (isBiting ? 1.55 : 0.52) + slot * 0.37) % 1;
      drawAnimeRipple(g, x, poolY, poolRx * 1.25, poolRy * 1.25, ripProg, {
        color: PAL.core,
        accent: isBiting ? PAL.cyan : PAL.lavender,
        lw: isBiting ? 2.4 : 1.7,
        doubleRing: isBiting,
      });

      // Soft rising waterline spirit-mist curls embracing bobber base
      g.save();
      for (let m = 0; m < 2; m++) {
        const side = m === 0 ? -1 : 1;
        const curlWave = Math.sin(t * 2.8 + m * 3.1 + slot) * 3.5;
        g.strokeStyle = m === 0 ? 'rgba(126, 249, 255, 0.44)' : 'rgba(184, 179, 255, 0.44)';
        g.lineWidth = 2.0;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(x + side * 14, poolY + 1);
        g.quadraticCurveTo(x + side * (20 + curlWave), poolY - 6, x + side * (13 - curlWave * 0.4), poolY - 14);
        g.stroke();
      }
      g.restore();

      // 2. Flickering Twin Willow-Wisp Flames Orbiting the Bobber!
      // Compute both wisps and render back-to-front by z-depth for lovely 3D parallax around bobber sprite
      const orbitSpeed = isBiting ? 5.6 : 2.35 + wp * 0.75;
      const orbitRx = isBiting ? 27 : 22;
      const orbitRy = isBiting ? 10.5 : 8.5;
      const wisps = [0, 1].map((idx) => {
        const ang = t * orbitSpeed + idx * Math.PI + slot * 1.7;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const tilt = idx === 0 ? 0.16 : -0.14;
        const rx = cosA * orbitRx;
        const ry = sinA * orbitRy;
        const wx = x + rx * Math.cos(tilt) - ry * Math.sin(tilt);
        const wy = y - 6 + rx * Math.sin(tilt) + ry * Math.cos(tilt) - Math.sin(t * 4.5 + idx * 2) * 2.2;
        // Tangent travel angle for sinuous hitodama tail
        const vx = -sinA * orbitRx;
        const vy = cosA * orbitRy;
        const dir = Math.atan2(
          vx * Math.sin(tilt) + vy * Math.cos(tilt),
          vx * Math.cos(tilt) - vy * Math.sin(tilt)
        );
        return {
          idx,
          x: wx,
          y: wy,
          z: sinA, // -1 back .. +1 front
          dir,
          size: (isBiting ? 5.2 : 4.2) * (0.86 + (sinA + 1) * 0.14),
        };
      });

      wisps.sort((a, b) => a.z - b.z);

      for (const w of wisps) {
        const isCyan = w.idx === 0;
        drawHitodamaWisp(
          g,
          w.x,
          w.y,
          w.size,
          w.dir,
          isBiting ? 20 : 14,
          t,
          slot * 5.3 + w.idx * 7.1,
          {
            outerColor: isCyan ? PAL.lavender : PAL.cyan,
            midColor: isCyan ? PAL.teal : PAL.violet,
            brightColor: isCyan ? PAL.cyan : PAL.lavender,
            coreColor: PAL.core,
            alpha: 0.74 + (w.z + 1) * 0.13,
          }
        );
      }

      // Soft warm-cold ghost-lantern halo glow right behind the bobber sprite
      g.save();
      g.globalCompositeOperation = 'lighter';
      const haloR = (isBiting ? 28 : 21) * pulse;
      const hg = g.createRadialGradient(x, y - 5, 2, x, y - 5, haloR);
      hg.addColorStop(0, 'rgba(244, 255, 255, 0.42)');
      hg.addColorStop(0.48, 'rgba(126, 249, 255, 0.24)');
      hg.addColorStop(1, 'rgba(184, 179, 255, 0)');
      g.fillStyle = hg;
      g.beginPath();
      g.arc(x, y - 5, haloR, 0, TAU);
      g.fill();
      g.restore();

      g.restore();

      // Return false so the host cleanly draws the equipped bobber sprite on top!
      return false;
    },

    /**
     * Back-layer Set Visuals (behind actors & lines):
     * - 2pc+: Ornate Floating Spectral Soul Lanterns + Drifting Spectral Ground Mist + Orbiting Hitodama
     * - 4pc+ / 7pc: Luminous Arcane Spectral Summoning Seals beneath Ghost Cats,
     *               Curling Turquoise Ectoplasm Paw Trails, & Synchronized Spirit-Tether Threads!
     */
    drawBack(g, W, H, ctx = {}) {
      const tierCount = ctx.tierCount ?? state.lastTierCount;
      if (tierCount < 2) return;

      const t = ctx.t ?? state.time;
      const dockX = ctx.dockX ?? state.lastDockX;
      const dockY = ctx.dockY ?? state.lastDockY;
      const waterY = _resolveWaterY(ctx.waterY ?? state.lastWaterY, H);
      const sc = ctx.actorScale || clamp(W / 760, 0.78, 1.26);

      g.save();

      // 7pc subtle ghostly phantom-ship rigging shimmering deep in the dock mist
      if (tierCount >= 7) {
        drawGhostFleetMistBackdrop(g, dockX, dockY, waterY, W, H, sc, t, state.fleetPulse);
      }

      // 2pc+ Drifting translucent spectral ground mist curling across dock edge
      drawSpectralGroundMist(g, dockX, dockY, waterY, W, H, sc, t, ctx.pointer);

      const lanterns = _getLanternPositions(dockX, dockY, sc, t);

      // 4pc+ / 7pc Spectral Summoning Seals, Paw Ectoplasm Trails & Synchronized Spirit-Tether Threads
      if (tierCount >= 4) {
        const clones = _resolveGhostClones(ctx);
        if (clones.length > 0) {
          // Subtle spirit link connecting Koma's Hero Lantern 0 -> Forward Beacon Lantern 1
          drawSpiritTether(
            g,
            lanterns[0].x,
            lanterns[0].y + 2 * sc,
            lanterns[1].x,
            lanterns[1].y + 2 * sc,
            t,
            0.5,
            Math.min(1, state.lanternCharge * 0.65 + state.fleetPulse * 0.5)
          );

          for (const c of clones) {
            const cIdx = clamp(c.idx, 0, 3);
            const flare = state.cloneFlare[cIdx] || 0;
            const tetherP = state.tetherPulse[cIdx] || 0;
            const sealY = c.hy + 5 * sc;

            // Synchronized Spirit-Tether Thread linking Koma's Beacon Lantern to each spectral crew cat
            drawSpiritTether(
              g,
              lanterns[1].x,
              lanterns[1].y + 6 * sc,
              c.hx,
              c.hy - 18 * sc,
              t,
              2.3 + c.idx * 1.9,
              tetherP
            );

            // Luminous Arcane Nautical Spectral Summoning Seal beneath each levitating Ghost Cat
            drawSummoningSeal(g, c.hx, sealY, 27 * sc, t, 1.4 + c.idx * 2.3, flare);

            // Curling turquoise ectoplasm trails streaming down from their floating paws
            drawClonePawTrails(g, c.hx, c.hy, sc, t, 4.1 + c.idx * 3.1, flare);
          }
        }
      }

      // Back-half orbiting hitodama spirit wisps (behind lanterns for 3D orbit illusion)
      for (let i = 0; i < state.dockWisps.length; i++) {
        const w = state.dockWisps[i];
        if (w.x === undefined || w.depth >= 0) continue;
        const isCyan = w.tint === 'cyan';
        drawHitodamaWisp(g, w.x, w.y, w.size * sc * 0.85, w.dir, 13 * sc, t, i * 4.3, {
          outerColor: isCyan ? PAL.lavender : PAL.cyan,
          midColor: isCyan ? PAL.teal : PAL.violet,
          brightColor: isCyan ? PAL.cyan : PAL.lavender,
          coreColor: PAL.core,
          alpha: 0.66,
        });
      }

      // 2pc+ Ornate Floating Spectral Soul Lanterns (back depth -> hero foreground)
      // Draw Lantern 2 (distant atmospheric), Lantern 1 (forward beacon), Lantern 0 (Koma's hero lantern)
      const order = [2, 1, 0];
      for (const idx of order) {
        const ln = lanterns[idx];
        const charge = idx === 0 ? state.lanternCharge : idx === 1 ? state.lanternCharge * 0.72 : state.lanternCharge * 0.35;
        const swayOff = idx === 0 ? state.lanternSwayOffset : state.lanternSwayOffset * 0.55;
        drawOrnateSoulLantern(g, ln.x, ln.y, ln.scale, t, ln.seed, {
          chargeGlow: clamp(charge, 0, 1.15),
          swayOffset: swayOff,
          alpha: idx === 2 ? 0.84 : 0.98,
        });
      }

      // Front-half orbiting hitodama spirit wisps (gliding gracefully across the lanterns)
      for (let i = 0; i < state.dockWisps.length; i++) {
        const w = state.dockWisps[i];
        if (w.x === undefined || w.depth < 0) continue;
        const isCyan = w.tint === 'cyan';
        drawHitodamaWisp(g, w.x, w.y, w.size * sc * 1.05, w.dir, 16 * sc, t, i * 4.3, {
          outerColor: isCyan ? PAL.lavender : PAL.cyan,
          midColor: isCyan ? PAL.teal : PAL.violet,
          brightColor: isCyan ? PAL.cyan : PAL.lavender,
          coreColor: PAL.core,
          alpha: 0.92,
        });
      }

      g.restore();
    },

    /**
     * Front-layer Set Visuals (over actors & water):
     * - 4pc+ / 7pc: Ethereal misty glow pulses around Ghost Cat clones' synchronized rod casts
     * - 7pc: Dazzling Spectral Spirit Surge (swirling turquoise hitodama ribbon vortex,
     *        phantom anchor-splash ripples, homing cyan spirit-flames flowing into Koma's lantern,
     *        and crisp spectral-cyan ポン!/シュッ! calligraphy stamps)
     */
    drawFront(g, W, H, ctx = {}) {
      const tierCount = ctx.tierCount ?? state.lastTierCount;
      if (tierCount < 2) return;

      const t = ctx.t ?? state.time;
      const sc = ctx.actorScale || clamp(W / 760, 0.78, 1.26);

      g.save();

      // 1. Subtle spectral cast swirl rings at Koma's rod / lantern
      for (let i = 0; i < state.castSwirls.length; i++) {
        const cs = state.castSwirls[i];
        const k = clamp(cs.t / cs.dur, 0, 1);
        const r = cs.maxR * (0.3 + easeOutCubic(k) * 0.9);
        const fade = 1 - easeInCubic(k);
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.translate(cs.x, cs.y);
        g.rotate(k * 1.4);
        g.strokeStyle = cs.color;
        g.lineWidth = Math.max(0.8, 2.8 * fade);
        g.globalAlpha = fade * 0.65;
        g.beginPath();
        g.arc(0, 0, r, 0.2, Math.PI * 1.35);
        g.stroke();
        g.strokeStyle = PAL.lavender;
        g.beginPath();
        g.arc(0, 0, r * 0.72, Math.PI, Math.PI * 2.15);
        g.stroke();
        g.restore();
      }

      // 2. 4pc+ / 7pc Ethereal Misty Glow Pulses around Ghost Clones' Synchronized Rod Casts!
      if (tierCount >= 4 && state.clonePulses.length > 0) {
        const liveClones = _resolveGhostClones(ctx);
        for (let i = 0; i < state.clonePulses.length; i++) {
          const cp = state.clonePulses[i];
          const k = clamp(cp.t / cp.dur, 0, 1);
          const env = Math.sin(k * Math.PI);
          const fade = 1 - easeInCubic(clamp((k - 0.35) / 0.65, 0, 1));
          const live = liveClones[cp.idx];
          const hx = live ? live.hx : cp.hx;
          const hy = live ? live.hy : cp.hy;
          const rodTipX = hx + 44 * sc;
          const rodTipY = hy - 40 * sc;

          g.save();
          g.globalCompositeOperation = 'lighter';

          // Soft luminous ghost-aura mist puff wrapping around the clone silhouette
          const auraR = (28 + easeOutCubic(k) * (cp.strong ? 36 : 24)) * sc;
          const ag = g.createRadialGradient(hx, hy - 22 * sc, 2, hx, hy - 22 * sc, auraR);
          ag.addColorStop(0, `rgba(244, 255, 255, ${0.42 * fade})`);
          ag.addColorStop(0.42, `rgba(126, 249, 255, ${0.34 * fade})`);
          ag.addColorStop(0.78, `rgba(184, 179, 255, ${0.18 * fade})`);
          ag.addColorStop(1, 'rgba(184, 179, 255, 0)');
          g.fillStyle = ag;
          g.beginPath();
          g.arc(hx, hy - 22 * sc, auraR, 0, TAU);
          g.fill();

          // Sweeping misty crescent cast arc around the clone's rod tip
          const arcR = (18 + easeOutCubic(k) * 26) * sc;
          g.strokeStyle = PAL.cyan;
          g.lineWidth = Math.max(1.0, (cp.strong ? 3.4 : 2.4) * fade * sc);
          g.lineCap = 'round';
          g.globalAlpha = 0.78 * fade;
          g.beginPath();
          g.arc(rodTipX, rodTipY, arcR, -1.2 + k * 0.7, 0.65 + k * 0.5);
          g.stroke();

          g.strokeStyle = PAL.lavender;
          g.lineWidth = Math.max(0.8, 1.8 * fade * sc);
          g.globalAlpha = 0.62 * fade;
          g.beginPath();
          g.arc(rodTipX, rodTipY, arcR * 0.74, -0.7 + k * 0.9, 1.05 + k * 0.4);
          g.stroke();

          // Crisp spectral glint pulsing at the clone's rod tip
          drawSpectralGlint(
            g,
            rodTipX,
            rodTipY,
            (cp.strong ? 13 : 9) * env * sc,
            t * 2.2 + cp.idx,
            PAL.core,
            PAL.cyan,
            env * 0.95
          );

          // 3 tiny curling soul-embers fanning off the clone's rod cast
          for (let m = 0; m < 3; m++) {
            const ang = -0.75 + m * 0.55 + k * 0.3;
            const d = (10 + easeOutCubic(k) * 32 + m * 6) * sc;
            const ex = rodTipX + Math.cos(ang) * d;
            const ey = rodTipY + Math.sin(ang) * d - k * 14 * sc;
            const er = (2.2 + (m === 1 ? 0.9 : 0)) * sc * fade;
            if (er > 0.5) {
              g.fillStyle = m === 1 ? PAL.core : PAL.cyan;
              g.globalAlpha = fade * 0.85;
              g.beginPath();
              g.ellipse(ex, ey, er * 1.4, er * 0.7, ang, 0, TAU);
              g.fill();
            }
          }

          g.restore();
        }
      }

      // 3. 7pc ULTIMATE: Dazzling Spectral Spirit Surges!
      for (let i = 0; i < state.surges.length; i++) {
        const s = state.surges[i];
        const k = clamp(s.t / s.dur, 0, 1);
        const sx = s.x;
        const sy = s.y;
        const ssc = s.scale;

        // Beat 1 & 2A: Water surface spectral compass-flash + Phantom Anchor-Splash Ripples
        if (k < 0.72) {
          const splashK = clamp(k / 0.65, 0, 1);
          // Deep luminous underwater aqua-violet impact pool
          g.save();
          g.globalCompositeOperation = 'lighter';
          const flashEnv = Math.sin(splashK * Math.PI);
          const poolR = (64 + easeOutCubic(splashK) * 48) * ssc;
          g.translate(sx, sy + 2);
          g.scale(1, 0.34);
          const rg = g.createRadialGradient(0, 0, 4, 0, 0, poolR);
          rg.addColorStop(0, `rgba(244, 255, 255, ${0.72 * flashEnv})`);
          rg.addColorStop(0.38, `rgba(126, 249, 255, ${0.52 * flashEnv})`);
          rg.addColorStop(0.74, `rgba(148, 134, 245, ${0.28 * flashEnv})`);
          rg.addColorStop(1, 'rgba(126, 249, 255, 0)');
          g.fillStyle = rg;
          g.beginPath();
          g.arc(0, 0, poolR, 0, TAU);
          g.fill();
          g.restore();

          // Phantom anchor-splash concentric broken anime water ripples
          drawAnimeRipple(g, sx, sy + 2, 76 * ssc, 24 * ssc, splashK, {
            color: PAL.core,
            accent: PAL.cyan,
            lw: 3.2 * ssc,
            doubleRing: true,
          });
          if (k > 0.1) {
            drawAnimeRipple(g, sx, sy + 3, 98 * ssc, 30 * ssc, clamp((k - 0.1) / 0.62, 0, 1), {
              color: PAL.lavender,
              accent: PAL.teal,
              lw: 2.2 * ssc,
              doubleRing: false,
            });
          }

          // Translucent ghostly cel-shaded water splash crown
          g.save();
          g.globalAlpha = 0.88;
          drawAnimeSplashCrown(g, sx, sy + 1, splashK, {
            width: (s.synced ? 84 : 68) * ssc,
            height: (s.synced ? 62 : 50) * ssc,
            fill: PAL.core,
            mid: PAL.cyan,
            shade: PAL.violet,
            outline: PAL.ghostInk,
            seed: s.seed,
          });
          g.restore();

          // Rising luminous Phantom Spectral Anchor Glyph emerging through the spray!
          drawPhantomAnchorGlyph(g, sx, sy - 6 * ssc, (s.synced ? 36 : 28) * ssc, splashK);
        }

        // Beat 2B: Twin Swirling Ribbons of Glowing Turquoise Ectoplasm Spiraling Upward!
        const vortexK = clamp((k - 0.05) / 0.88, 0, 1);
        if (vortexK > 0.005 && vortexK < 0.995) {
          const vortexH = (s.synced ? 175 : 144) * ssc;
          const maxR = (s.synced ? 50 : 40) * ssc;
          const headU = easeOutCubic(clamp(vortexK / 0.52, 0, 1));
          const tailU = easeInCubic(clamp((vortexK - 0.24) / 0.76, 0, 1));
          const fadeV = vortexK > 0.76 ? 1 - (vortexK - 0.76) / 0.24 : 1;

          if (headU - tailU > 0.02) {
            // Draw 2 interlocking 3D helical ribbons spiraling skyward
            for (let strand = 0; strand < 2; strand++) {
              const phaseOff = strand * Math.PI + s.seed * 0.7;
              const segs = 22;
              const leftPts = [];
              const rightPts = [];

              for (let j = 0; j <= segs; j++) {
                const q = j / segs;
                const u = lerp(tailU, headU, q);
                const ang = u * Math.PI * 3.8 + phaseOff + s.t * 4.8;
                const funnelR = maxR * (0.32 + u * 0.78) * (1 - u * 0.18);
                const px = sx + Math.cos(ang) * funnelR;
                const py = sy - u * vortexH + Math.sin(ang) * funnelR * 0.26;

                // Ribbon tapers gracefully at both ends, thickest near the sweeping mid-crest
                const thick = (s.synced ? 10.5 : 8.4) * ssc * Math.pow(Math.sin(q * Math.PI), 0.65);
                leftPts.push([px, py - thick * 0.5]);
                rightPts.push([px, py + thick * 0.5]);
              }

              const ribPath = new Path2D();
              ribPath.moveTo(leftPts[0][0], leftPts[0][1]);
              for (let j = 1; j <= segs; j++) ribPath.lineTo(leftPts[j][0], leftPts[j][1]);
              for (let j = segs; j >= 0; j--) ribPath.lineTo(rightPts[j][0], rightPts[j][1]);
              ribPath.closePath();

              g.save();
              g.globalCompositeOperation = 'lighter';
              const ribGrad = g.createLinearGradient(sx, sy, sx, sy - vortexH);
              if (strand === 0) {
                ribGrad.addColorStop(0, 'rgba(70, 216, 210, 0.28)');
                ribGrad.addColorStop(0.5, 'rgba(126, 249, 255, 0.78)');
                ribGrad.addColorStop(1, 'rgba(244, 255, 255, 0.88)');
              } else {
                ribGrad.addColorStop(0, 'rgba(127, 114, 232, 0.24)');
                ribGrad.addColorStop(0.5, 'rgba(184, 179, 255, 0.68)');
                ribGrad.addColorStop(1, 'rgba(126, 249, 255, 0.82)');
              }
              g.globalAlpha = fadeV * 0.82;
              g.fillStyle = ribGrad;
              g.fill(ribPath);

              // Crisp bright ribbon crest edge line
              g.strokeStyle = PAL.core;
              g.lineWidth = Math.max(0.9, 1.5 * ssc);
              g.globalAlpha = fadeV * 0.76;
              g.beginPath();
              g.moveTo(leftPts[0][0], leftPts[0][1]);
              for (let j = 1; j <= segs; j++) g.lineTo(leftPts[j][0], leftPts[j][1]);
              g.stroke();
              g.restore();
            }

            // 8 Glowing Turquoise Hitodama Wisps spiraling upward out of the water vortex!
            const wispCount = s.synced ? 9 : 7;
            for (let w = 0; w < wispCount; w++) {
              const offset = w / wispCount;
              const wu = clamp(vortexK * 1.18 - offset * 0.28, 0, 1);
              if (wu <= 0.02 || wu >= 0.99) continue;
              const env = Math.sin(wu * Math.PI);
              const ang = wu * Math.PI * 4.4 + offset * TAU + s.seed;
              const r = maxR * (0.28 + wu * 0.86);
              const wx = sx + Math.cos(ang) * r;
              const wy = sy - easeOutCubic(wu) * vortexH * 1.06 + Math.sin(ang) * r * 0.25;
              // Tangent flight direction upward along helix
              const dir = Math.atan2(-vortexH * 0.65, -Math.sin(ang) * r * 3.5);
              const isCyan = w % 3 !== 2;

              drawHitodamaWisp(
                g,
                wx,
                wy,
                (3.6 + (w % 3) * 1.15) * ssc * (0.65 + env * 0.5),
                dir,
                (16 + (w % 2) * 8) * ssc,
                t,
                s.seed + w * 4.7,
                {
                  outerColor: isCyan ? PAL.lavender : PAL.cyan,
                  midColor: isCyan ? PAL.teal : PAL.violet,
                  brightColor: isCyan ? PAL.cyan : PAL.lavender,
                  coreColor: PAL.core,
                  alpha: env * fadeV * 0.96,
                }
              );
            }
          }
        }

        // Synced Fleet Chorus Bonus: Sweeping ethereal turquoise-violet anime wind crescent!
        if (s.synced && k > 0.08 && k < 0.62) {
          const slashK = (k - 0.08) / 0.54;
          drawAnimeSlash(g, sx, sy - 64 * ssc, {
            radius: 78 * ssc,
            angle: -0.42,
            sweep: 1.75,
            thickness: 16 * ssc,
            progress: slashK,
            coreColor: PAL.core,
            midColor: PAL.cyan,
            edgeColor: PAL.violet,
            inkColor: PAL.ghostInk,
          });
        }

        // Fallback crisp spectral-cyan ポン! / シュッ! calligraphy stamp when vfxEngine isn't supplied
        if (s.drawOwnKanji && k > 0.06 && k < 0.86) {
          const kk = (k - 0.06) / 0.8;
          const pop = kk < 0.24 ? easeOutBack(kk / 0.24) : 1;
          const snapOut = kk > 0.78 ? 1 - easeInCubic((kk - 0.78) / 0.22) : 1;
          drawKanjiStamp(g, s.kanjiWord, sx, sy - 96 * ssc, {
            scale: (s.synced ? 0.86 : 0.72) * ssc * pop * snapOut,
            rot: s.synced ? -0.18 : -0.11,
            fill: PAL.cyan,
            fillEnd: PAL.teal,
            outline: '#ffffff',
            outerOutline: INK,
            halftone: false,
            alpha: snapOut,
          });
        }
      }

      // 4. Beat 3 Aftermath: Floating Cyan Spirit-Flames Drifting Gracefully Into Koma's Lantern!
      for (let i = 0; i < state.homingFlames.length; i++) {
        const f = state.homingFlames[i];
        if (f.delay > 0 || f.x === undefined) continue;
        const k = clamp(f.t / f.dur, 0, 1);
        const env = clamp(k * 6, 0, 1) * (k > 0.86 ? 1 - (k - 0.86) / 0.14 : 1);

        // Luminous fading ectoplasm ribbon trail behind each drifting soul-flame
        if (f.trail.length >= 2) {
          g.save();
          g.globalCompositeOperation = 'lighter';
          g.lineCap = 'round';
          for (let j = 1; j < f.trail.length; j++) {
            const u = j / f.trail.length;
            const [xA, yA] = f.trail[j - 1];
            const [xB, yB] = f.trail[j];
            g.strokeStyle = f.tint === 'cyan' ? PAL.cyan : PAL.lavender;
            g.lineWidth = Math.max(0.8, f.size * 0.95 * u);
            g.globalAlpha = u * 0.45 * env;
            g.beginPath();
            g.moveTo(xA, yA);
            g.lineTo(xB, yB);
            g.stroke();
          }
          g.restore();
        }

        const isCyan = f.tint === 'cyan';
        drawHitodamaWisp(g, f.x, f.y, f.size * (0.78 + Math.sin(k * Math.PI) * 0.34), f.dir, f.size * 3.6, t, f.seed, {
          outerColor: isCyan ? PAL.lavender : PAL.cyan,
          midColor: isCyan ? PAL.teal : PAL.violet,
          brightColor: isCyan ? PAL.cyan : PAL.lavender,
          coreColor: PAL.core,
          alpha: env * 0.96,
        });
      }

      g.restore();
    },

    /**
     * Handles set-specific gameplay & stage events:
     * - 'ghost-catch': erupts 7pc Spectral Spirit Surge (or 4pc clone misty pulse + soul-flame)
     * - 'catch': subtle lantern joy & soul wisps; auto-detects ghost helper catches / fleet sync
     * - 'cast': lantern shimmer, tether wave, and synchronized ghost-clone misty glow pulses
     */
    onEvent(eventType, payload = {}, ctx = {}) {
      const tierCount = ctx?.tierCount ?? state.lastTierCount;
      const W = ctx?.W || state.lastW;
      const H = ctx?.H || state.lastH;
      const sc = ctx?.actorScale || state.lastScale;
      const dockX = ctx?.dockX ?? state.lastDockX;
      const dockY = ctx?.dockY ?? state.lastDockY;
      const vfx = ctx?.vfx || state.lastVfx;

      if (eventType === 'ghost-catch') {
        const cx = _resolveCoord(payload?.xNorm, W, 0.58);
        const isDup =
          state.time - state.lastEventStamp < 0.08 && Math.abs(state.lastEventX - cx) < 28;
        if (isDup) return;
        state.lastEventStamp = state.time;
        state.lastEventX = cx;
        _triggerSpectralSpiritSurge(payload, ctx, tierCount >= 7 || !!payload?.forceSurge);
        return;
      }

      if (eventType === 'catch') {
        const cx = _resolveCoord(payload?.xNorm, W, 0.62);
        const cy = _resolveCoord(payload?.yNorm, H, 0.72);

        // Ghost sailor catches are driven exclusively by 'ghost-catch' (deduped safety guard)
        if (payload?.source === '幽灵猫水手') {
          const isDup =
            state.time - state.lastEventStamp < 0.08 && Math.abs(state.lastEventX - cx) < 28;
          if (!isDup) {
            state.lastEventStamp = state.time;
            state.lastEventX = cx;
            _triggerSpectralSpiritSurge(payload, ctx, tierCount >= 7);
          }
          return;
        }

        if (tierCount < 2) return;

        // Koma's own catch gently feeds soul-light to her floating lanterns
        state.lanternCharge = Math.min(1.2, state.lanternCharge + 0.28);
        state.lanternSwayVel += -0.3;

        const dtGhost = state.time - state.lastGhostCatchAt;
        if (tierCount >= 7 && dtGhost > 0.08 && dtGhost < 1.35) {
          // Synced catch wave with Koma + Ghost Fleet!
          _triggerSpectralSpiritSurge({ ...payload, synced: true }, ctx, true);
        } else {
          // Delicate turquoise soul-flames drifting back to Koma's lantern
          const count = tierCount >= 4 ? 2 : 1;
          for (let i = 0; i < count; i++) {
            _spawnHomingFlame(cx + (i - 0.5) * 16 * sc, cy - 14 * sc, 0, i * 0.09, state.time * 9.3 + i * 5);
          }
          if (vfx) {
            vfx.spawnParticles(cx, cy - 8 * sc, {
              count: 4,
              kind: 'ember',
              color: PAL.cyan,
              accent: PAL.lavender,
              speed: 95,
              spread: 1.4,
              dir: -Math.PI * 0.5,
              grav: -70,
              size: 3.8 * sc,
              life: 0.65,
            });
          }
        }
        return;
      }

      if (eventType === 'cast') {
        if (tierCount < 2) return;

        state.lanternCharge = Math.min(1.0, state.lanternCharge + 0.18);
        state.lanternSwayVel += 0.28;

        const tip = ctx?.mainTip || state.lastMainTip;
        const swirlX = Number.isFinite(tip?.tipX) ? tip.tipX : Number.isFinite(tip?.x) ? tip.x : dockX + 54 * sc;
        const swirlY = Number.isFinite(tip?.tipY) ? tip.tipY : Number.isFinite(tip?.y) ? tip.y : dockY - 56 * sc;

        _pushBounded(
          state.castSwirls,
          {
            x: swirlX,
            y: swirlY,
            t: 0,
            dur: 0.48,
            maxR: 26 * sc,
            color: PAL.cyan,
          },
          MAX_CAST_SWIRLS
        );

        if (vfx) {
          vfx.spawnParticles(swirlX, swirlY, {
            count: 4,
            kind: 'ember',
            color: PAL.cyan,
            accent: PAL.lavender,
            speed: 85,
            spread: 1.2,
            dir: -0.35,
            grav: -45,
            size: 3.4 * sc,
            life: 0.55,
          });
        }

        // Synchronized ethereal misty glow pulses across the Ghost Cat crew on cast!
        if (tierCount >= 4) {
          const clones = _resolveGhostClones(ctx);
          for (const c of clones) {
            _spawnCloneCastPulse(c.idx, c.hx, c.hy, c.waterX * W, c.waterY * H, false);
          }
        }
        return;
      }

      if (eventType === 'bobber-land' && tierCount >= 2 && vfx) {
        const bx = _resolveCoord(payload?.xNorm, W, 0.6);
        const by = _resolveCoord(payload?.yNorm, H, 0.72);
        vfx.spawnRipple(bx, by, {
          rx: 40 * sc,
          ry: 13 * sc,
          dur: 0.72,
          color: PAL.core,
          accent: PAL.lavender,
          lw: 2.2,
          doubleRing: true,
        });
      }
    },
  };
}

export default createSetRenderer;
