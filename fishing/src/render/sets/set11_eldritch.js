// Set 11: 【古神契约】 (Eldritch Pact) — Studio-Grade Sakuga VFX Renderer
// Aesthetic: Dark Fantasy Anime (Berserk Eclipse / Bloodborne / Studio Trigger)
// Deep abyssal obsidian-plum, royal amethyst, glowing eldritch amber-gold,
// crimson rift rim, razor #1d1a4a ink contours, and comic hatching/halftone craft.
// Strictly confined to the stage Canvas 2D context — zero global SakugaFX usage.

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
  abyss: '#140826',
  abyssMid: '#261047',
  abyssLite: '#471d7a',
  amethystDark: '#631bb5',
  amethyst: '#9c27ff',
  amethystBright: '#b53dff',
  lavender: '#df9cff',
  goldDeep: '#b86d10',
  gold: '#ffd452',
  goldCore: '#fff7c8',
  crimsonDark: '#9e1246',
  crimson: '#ff3878',
  crimsonHot: '#ff9ec2',
  inkVoid: '#0c0618',
};

const MAX_GRABS = 3;
const MAX_MUTATES = 3;
const MAX_CAST_RIFTS = 4;
const MAX_CATCH_MARKS = 6;

const GRAB_DUR = 1.55;
const MUTATE_DUR = 1.15;
const CAST_RIFT_DUR = 0.48;
const CATCH_MARK_DUR = 0.62;

const GLYPH_COUNT = 14;
const MOTE_COUNT = 12;

// Cached comic Ben-Day halftone dot pattern for dark-fantasy shadow depth
let _halftonePattern = null;
let _halftoneChecked = false;

function getHalftonePattern(g) {
  if (_halftoneChecked) return _halftonePattern;
  _halftoneChecked = true;
  if (typeof document === 'undefined' || !g?.createPattern) return null;
  try {
    const tile = document.createElement('canvas');
    tile.width = 12;
    tile.height = 12;
    const tg = tile.getContext('2d');
    if (!tg) return null;
    tg.fillStyle = 'rgba(12, 6, 24, 0.34)';
    tg.beginPath();
    tg.arc(3, 3, 1.85, 0, TAU);
    tg.arc(9, 9, 1.85, 0, TAU);
    tg.fill();
    _halftonePattern = g.createPattern(tile, 'repeat');
  } catch {
    _halftonePattern = null;
  }
  return _halftonePattern;
}

function pushBounded(arr, item, maxLen) {
  if (arr.length >= maxLen) arr.shift();
  arr.push(item);
}

// ═══════════════════════════════════════════════════════════════════════════
//  CRAFTED GEOMETRY & DARK FANTASY ANIME DRAWING PRIMITIVES
// ═══════════════════════════════════════════════════════════════════════════

/** Evaluate quadratic Bezier point at u in [0, 1]. */
function quadPt(x0, y0, cx, cy, x1, y1, u) {
  const m = 1 - u;
  return {
    x: m * m * x0 + 2 * m * u * cx + u * u * x1,
    y: m * m * y0 + 2 * m * u * cy + u * u * y1,
  };
}

/** Evaluate cubic Bezier point at u in [0, 1]. */
function cubicPt(x0, y0, c1x, c1y, c2x, c2y, x1, y1, u) {
  const m = 1 - u;
  const m2 = m * m;
  const u2 = u * u;
  return {
    x: m2 * m * x0 + 3 * m2 * u * c1x + 3 * m * u2 * c2x + u2 * u * x1,
    y: m2 * m * y0 + 3 * m2 * u * c1y + 3 * m * u2 * c2y + u2 * u * y1,
  };
}

/** Build unit normals and arc lengths for an ordered polyline spine. */
function analyzeSpine(pts) {
  const n = pts.length;
  const normals = new Array(n);
  const tangents = new Array(n);
  for (let i = 0; i < n; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(n - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    tangents[i] = { x: dx / len, y: dy / len };
    normals[i] = { x: -dy / len, y: dx / len };
  }
  return { tangents, normals };
}

/** Trace a closed tapered ribbon path from spine points & per-point radii. */
function traceRibbonPath(g, pts, normals, radii, offsetNormal = null) {
  const n = pts.length;
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const r = radii[i];
    const off = offsetNormal ? offsetNormal(i, i / (n - 1), r) : 0;
    const px = pts[i].x + normals[i].x * (r + off);
    const py = pts[i].y + normals[i].y * (r + off);
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  // Smooth rounded tip cap
  const last = pts[n - 1];
  const tipR = Math.max(0.9, radii[n - 1]);
  const prev = pts[Math.max(0, n - 2)];
  const tAng = Math.atan2(last.y - prev.y, last.x - prev.x);
  const tipX = last.x + Math.cos(tAng) * tipR * 1.45;
  const tipY = last.y + Math.sin(tAng) * tipR * 1.45;
  g.quadraticCurveTo(tipX, tipY, last.x - normals[n - 1].x * tipR, last.y - normals[n - 1].y * tipR);

  for (let i = n - 2; i >= 0; i--) {
    const r = radii[i];
    const off = offsetNormal ? offsetNormal(i, i / (n - 1), r) : 0;
    const px = pts[i].x - normals[i].x * (r - off);
    const py = pts[i].y - normals[i].y * (r - off);
    g.lineTo(px, py);
  }
  g.closePath();
}

/**
 * Draw a cel-shaded, comic-hatched, inked abyssal tentacle with pulsing crimson veins,
 * glowing occult nodes, lit lavender rim, and scalloped violet suction cups.
 */
function drawStylizedTentacle(g, pts, baseR, tipR, opts = {}) {
  const n = pts.length;
  if (n < 3) return;
  const {
    t = 0,
    cupSide = 1,          // +1 or -1 normal side for suction cups
    cupStep = 2,          // spacing index for suction cups
    cupScale = 0.88,
    lw = 2.6,
    veinColor = PAL.crimson,
    veinHot = PAL.gold,
    pulseSpeed = 3.2,
    pulsePhase = 0,
    showRunes = true,
    showHatch = true,
    litSign = -1,         // which normal side faces the key rim light
    alpha = 1,
    swirlHighlight = 0,   // extra crimson alert glow on grab/bite
  } = opts;

  if (alpha <= 0.01) return;
  const { tangents, normals } = analyzeSpine(pts);

  // Taper profile: sturdy muscular base -> graceful whip -> slight organic bulge -> crisp tip
  const radii = new Array(n);
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const baseTaper = lerp(baseR, tipR, Math.pow(u, 0.78));
    const swell = Math.sin(u * Math.PI * 1.15) * baseR * 0.09;
    const ripple = Math.sin(u * 13 - t * 5.2 + pulsePhase) * baseR * 0.03 * (1 - u * 0.5);
    radii[i] = Math.max(0.8, baseTaper + swell + ripple);
  }

  const baseAlpha = g.globalAlpha * clamp(alpha, 0, 1);
  g.save();
  g.globalAlpha = baseAlpha;
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // 1. Exterior bold anime ink contour (2x width BEFORE clip -> razor crisp outer lineart)
  traceRibbonPath(g, pts, normals, radii);
  g.lineWidth = lw * 2.05;
  g.strokeStyle = INK;
  g.stroke();

  // 2. Clipped interior cel shading, comic halftone/hatching & occult vein
  g.save();
  traceRibbonPath(g, pts, normals, radii);
  g.clip();

  // Deep obsidian-plum shadow body
  g.fillStyle = PAL.abyss;
  g.fill();

  // Midtone amethyst band shifted toward lit side
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const r = radii[i];
    const px = pts[i].x + normals[i].x * litSign * r * 1.05;
    const py = pts[i].y + normals[i].y * litSign * r * 1.05;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  for (let i = n - 1; i >= 0; i--) {
    const r = radii[i];
    const px = pts[i].x - normals[i].x * litSign * r * 0.14;
    const py = pts[i].y - normals[i].y * litSign * r * 0.14;
    g.lineTo(px, py);
  }
  g.closePath();
  g.fillStyle = PAL.amethystDark;
  g.fill();

  // Bright royal amethyst upper cel strip
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const r = radii[i];
    const px = pts[i].x + normals[i].x * litSign * r * 1.02;
    const py = pts[i].y + normals[i].y * litSign * r * 1.02;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  for (let i = n - 1; i >= 0; i--) {
    const r = radii[i];
    const px = pts[i].x + normals[i].x * litSign * r * 0.28;
    const py = pts[i].y + normals[i].y * litSign * r * 0.28;
    g.lineTo(px, py);
  }
  g.closePath();
  g.fillStyle = swirlHighlight > 0.1 ? PAL.amethystBright : PAL.amethyst;
  g.fill();

  // Subtle Ben-Day halftone pattern on shadow half (if DOM canvas available)
  const pat = getHalftonePattern(g);
  if (pat && baseR >= 7) {
    g.save();
    g.fillStyle = pat;
    g.globalAlpha = baseAlpha * 0.65;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const r = radii[i];
      const px = pts[i].x + normals[i].x * (-litSign) * r * 1.05;
      const py = pts[i].y + normals[i].y * (-litSign) * r * 1.05;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    for (let i = n - 1; i >= 0; i--) {
      const r = radii[i];
      const px = pts[i].x + normals[i].x * litSign * r * 0.08;
      const py = pts[i].y + normals[i].y * litSign * r * 0.08;
      g.lineTo(px, py);
    }
    g.closePath();
    g.fill();
    g.restore();
  }

  // Sharp Berserk/manga ink cross-hatching ticks along shadow edge
  if (showHatch && baseR >= 5) {
    g.strokeStyle = PAL.inkVoid;
    g.lineWidth = Math.max(0.85, Math.min(1.6, baseR * 0.095));
    g.globalAlpha = baseAlpha * 0.72;
    g.beginPath();
    for (let i = 1; i < n - 2; i++) {
      const r = radii[i];
      if (r < 3.2) continue;
      const nx = normals[i].x * (-litSign);
      const ny = normals[i].y * (-litSign);
      const tx = tangents[i].x;
      const ty = tangents[i].y;
      const sx = pts[i].x + nx * r * 0.92;
      const sy = pts[i].y + ny * r * 0.92;
      const ex = pts[i].x + nx * r * 0.05 + tx * r * 0.55;
      const ey = pts[i].y + ny * r * 0.05 + ty * r * 0.55;
      g.moveTo(sx, sy);
      g.lineTo(ex, ey);
    }
    g.stroke();
    g.globalAlpha = baseAlpha;
  }

  // Pulsing crimson-magenta occult vein running along the spine
  const veinW = Math.max(1.0, baseR * 0.16);
  g.beginPath();
  for (let i = 0; i < n - 1; i++) {
    const u = i / (n - 1);
    const sway = Math.sin(u * 14 - t * pulseSpeed + pulsePhase) * radii[i] * 0.16;
    const vx = pts[i].x + normals[i].x * (litSign * radii[i] * 0.1 + sway);
    const vy = pts[i].y + normals[i].y * (litSign * radii[i] * 0.1 + sway);
    if (i === 0) g.moveTo(vx, vy);
    else g.lineTo(vx, vy);
  }
  g.strokeStyle = veinColor;
  g.lineWidth = veinW * (1 + swirlHighlight * 0.45);
  g.globalAlpha = baseAlpha * (0.68 + 0.25 * Math.sin(t * 4.5 + pulsePhase));
  g.stroke();

  // Traveling amber-gold pulse dash racing along the vein
  const pulsePos = (t * 0.65 + pulsePhase * 0.3) % 1;
  g.beginPath();
  let started = false;
  for (let i = 0; i < n - 1; i++) {
    const u = i / (n - 1);
    const d = Math.abs(u - pulsePos);
    if (d < 0.16) {
      const sway = Math.sin(u * 14 - t * pulseSpeed + pulsePhase) * radii[i] * 0.16;
      const vx = pts[i].x + normals[i].x * (litSign * radii[i] * 0.1 + sway);
      const vy = pts[i].y + normals[i].y * (litSign * radii[i] * 0.1 + sway);
      if (!started) {
        g.moveTo(vx, vy);
        started = true;
      } else {
        g.lineTo(vx, vy);
      }
    }
  }
  if (started) {
    g.strokeStyle = veinHot;
    g.lineWidth = Math.max(0.9, veinW * 0.65);
    g.globalAlpha = baseAlpha * 0.92;
    g.stroke();
  }

  // Luminous lavender anime rim highlight along lit edge
  g.beginPath();
  for (let i = 0; i < n - 1; i++) {
    const r = radii[i];
    const rx = pts[i].x + normals[i].x * litSign * r * 0.72;
    const ry = pts[i].y + normals[i].y * litSign * r * 0.72;
    if (i === 0) g.moveTo(rx, ry);
    else g.lineTo(rx, ry);
  }
  g.strokeStyle = PAL.lavender;
  g.lineWidth = Math.max(0.9, Math.min(2.8, baseR * 0.14));
  g.globalAlpha = baseAlpha * 0.85;
  g.stroke();

  // Optional tiny glowing rune bands/diamonds stamped along thicker lower segments
  if (showRunes && baseR >= 10) {
    g.globalAlpha = baseAlpha * (0.78 + 0.22 * Math.sin(t * 3.8 + pulsePhase));
    for (let i = 3; i < n - 4; i += 4) {
      const r = radii[i];
      if (r < 5.5) continue;
      const tx = tangents[i].x;
      const ty = tangents[i].y;
      const nx = normals[i].x * litSign;
      const ny = normals[i].y * litSign;
      const cx = pts[i].x + nx * r * 0.26;
      const cy = pts[i].y + ny * r * 0.26;
      const ds = r * 0.28;
      g.beginPath();
      g.moveTo(cx + tx * ds * 1.35, cy + ty * ds * 1.35);
      g.lineTo(cx + nx * ds * 0.7, cy + ny * ds * 0.7);
      g.lineTo(cx - tx * ds * 1.35, cy - ty * ds * 1.35);
      g.lineTo(cx - nx * ds * 0.7, cy - ny * ds * 0.7);
      g.closePath();
      g.fillStyle = swirlHighlight > 0.25 ? PAL.crimsonHot : PAL.gold;
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 1.0;
      g.stroke();
    }
  }

  g.restore(); // end clip

  // 3. Crisp outer ink contour along the suction edge & tip accent
  g.strokeStyle = PAL.abyssLite;
  g.lineWidth = Math.max(0.7, lw * 0.35);
  g.globalAlpha = baseAlpha * 0.45;
  traceRibbonPath(g, pts, normals, radii);
  g.stroke();
  g.globalAlpha = baseAlpha;

  // 4. Scalloped violet suction cups hugging the inner/cup edge (overlapping silhouette!)
  const startIdx = Math.max(1, Math.floor(cupStep * 0.6));
  for (let i = startIdx; i < n - 1; i += cupStep) {
    const r = radii[i];
    if (r < 1.9) continue;
    const cupR = r * 0.44 * cupScale;
    const nx = normals[i].x * cupSide;
    const ny = normals[i].y * cupSide;
    const ang = Math.atan2(tangents[i].y, tangents[i].x);
    const cx = pts[i].x + nx * (r * 0.92);
    const cy = pts[i].y + ny * (r * 0.92);

    g.save();
    g.translate(cx, cy);
    g.rotate(ang);

    // Outer inked scalloped suction rim
    g.beginPath();
    g.ellipse(0, 0, cupR * 1.25, cupR * 0.78, 0, 0, TAU);
    g.fillStyle = PAL.amethystBright;
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = Math.max(1.0, lw * 0.56);
    g.stroke();

    // Inner recessed dark plum suction well
    g.beginPath();
    g.ellipse(0, cupSide * cupR * 0.08, cupR * 0.72, cupR * 0.42, 0, 0, TAU);
    g.fillStyle = PAL.abyss;
    g.fill();

    // Pale lavender rim crescent glint (crimson-hot when surging)
    g.beginPath();
    g.ellipse(0, -cupSide * cupR * 0.25, cupR * 0.64, cupR * 0.16, 0, 0, TAU);
    g.fillStyle = swirlHighlight > 0.3 ? PAL.crimsonHot : PAL.lavender;
    g.fill();

    g.restore();
  }

  g.restore();
}

/**
 * Draw a crisp inked geometric eldritch glyph diamond (rotating occult sigil).
 */
function drawOccultGlyph(g, x, y, size, rot, variant, alpha, alertBoost = 0) {
  if (alpha <= 0.01 || size <= 1.2) return;
  g.save();
  g.globalAlpha *= clamp(alpha, 0, 1);
  g.translate(x, y);
  g.rotate(rot);
  g.lineJoin = 'round';
  g.lineCap = 'round';

  const r = size;
  const col = alertBoost > 0.25 ? PAL.crimson : (variant % 2 === 0 ? PAL.amethystBright : PAL.gold);
  const innerCol = alertBoost > 0.25 ? PAL.goldCore : (variant % 2 === 0 ? PAL.lavender : PAL.goldCore);

  // Outer diamond frame with crisp ink backing
  g.beginPath();
  g.moveTo(0, -r * 1.28);
  g.lineTo(r * 0.88, 0);
  g.lineTo(0, r * 1.28);
  g.lineTo(-r * 0.88, 0);
  g.closePath();
  g.fillStyle = 'rgba(20, 8, 38, 0.56)';
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1.8, r * 0.24);
  g.stroke();
  g.strokeStyle = col;
  g.lineWidth = Math.max(1.0, r * 0.12);
  g.stroke();

  // Internal sigil variation
  const kind = variant % 3;
  if (kind === 0) {
    // Mini vertical slit-eye glyph
    g.beginPath();
    g.moveTo(-r * 0.56, 0);
    g.quadraticCurveTo(0, -r * 0.52, r * 0.56, 0);
    g.quadraticCurveTo(0, r * 0.52, -r * 0.56, 0);
    g.closePath();
    g.fillStyle = PAL.gold;
    g.fill();
    g.beginPath();
    g.moveTo(0, -r * 0.36);
    g.quadraticCurveTo(r * 0.13, 0, 0, r * 0.36);
    g.quadraticCurveTo(-r * 0.13, 0, 0, -r * 0.36);
    g.closePath();
    g.fillStyle = PAL.inkVoid;
    g.fill();
  } else if (kind === 1) {
    // Inscribed occult cross-star
    g.beginPath();
    g.moveTo(0, -r * 0.78);
    g.lineTo(0, r * 0.78);
    g.moveTo(-r * 0.52, 0);
    g.lineTo(r * 0.52, 0);
    g.strokeStyle = innerCol;
    g.lineWidth = Math.max(0.9, r * 0.1);
    g.stroke();
    g.beginPath();
    g.arc(0, 0, r * 0.24, 0, TAU);
    g.fillStyle = col;
    g.fill();
  } else {
    // Inverted triangle seal with glowing eye dot
    g.beginPath();
    g.moveTo(-r * 0.44, -r * 0.32);
    g.lineTo(r * 0.44, -r * 0.32);
    g.lineTo(0, r * 0.62);
    g.closePath();
    g.strokeStyle = innerCol;
    g.lineWidth = Math.max(0.9, r * 0.1);
    g.stroke();
    g.beginPath();
    g.arc(0, -r * 0.02, r * 0.16, 0, TAU);
    g.fillStyle = PAL.crimson;
    g.fill();
  }

  // Top & bottom spike ticks
  g.beginPath();
  g.moveTo(0, -r * 1.62);
  g.lineTo(0, -r * 1.28);
  g.moveTo(0, r * 1.28);
  g.lineTo(0, r * 1.62);
  g.strokeStyle = innerCol;
  g.lineWidth = Math.max(0.8, r * 0.09);
  g.stroke();

  g.restore();
}

/**
 * Draw a jagged crimson-violet dimensional water rift where tentacles erupt.
 */
function drawAbyssalRift(g, x, y, rx, ry, openFrac, t, seed) {
  const k = clamp(openFrac, 0, 1);
  if (k <= 0.01 || rx <= 2) return;
  const curRx = rx * k;
  const curRy = ry * (0.35 + 0.65 * k);
  const segs = 14;

  const traceJagged = (sx, sy) => {
    g.beginPath();
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * TAU;
      const jag = 0.8 + hash2(seed * 7.3 + i, Math.floor(t * 10) * 0.17) * 0.42;
      const px = x + Math.cos(a) * sx * jag;
      const py = y + Math.sin(a) * sy * (0.72 + jag * 0.45);
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
  };

  g.save();
  g.globalAlpha *= clamp(k * 1.6, 0, 1);
  g.lineJoin = 'miter';

  // Soft additive crimson-violet halo beneath rift
  g.save();
  g.globalCompositeOperation = 'lighter';
  const rg = g.createRadialGradient(x, y, 2, x, y, curRx * 1.55);
  rg.addColorStop(0, PAL.crimson);
  rg.addColorStop(0.42, 'rgba(156, 39, 255, 0.55)');
  rg.addColorStop(1, 'rgba(20, 8, 38, 0)');
  g.fillStyle = rg;
  g.globalAlpha *= 0.65;
  g.beginPath();
  g.ellipse(x, y, curRx * 1.55, curRy * 2.1, 0, 0, TAU);
  g.fill();
  g.restore();

  // Outer inked jagged rim
  traceJagged(curRx * 1.18, curRy * 1.24);
  g.fillStyle = PAL.crimson;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 3.0;
  g.stroke();

  // Inner royal amethyst tear band
  traceJagged(curRx * 0.94, curRy * 0.95);
  g.fillStyle = PAL.amethyst;
  g.fill();

  // Void obsidian-black abyss center
  traceJagged(curRx * 0.72, curRy * 0.68);
  g.fillStyle = PAL.inkVoid;
  g.fill();

  // Razor-sharp crimson lightning cracks radiating off rift corners
  g.strokeStyle = PAL.crimsonHot;
  g.lineWidth = 1.6;
  g.beginPath();
  for (let side of [-1, 1]) {
    const sx = x + side * curRx * 0.92;
    g.moveTo(sx, y);
    g.lineTo(sx + side * curRx * 0.34, y - curRy * 0.55);
    g.lineTo(sx + side * curRx * 0.52, y - curRy * 0.12);
    g.lineTo(sx + side * curRx * 0.8, y - curRy * 0.44);
  }
  g.stroke();

  g.restore();
}

/**
 * Draw the colossal underwater slowly-blinking golden eldritch eye (2pc+).
 */
function drawColossalEye(g, ex, ey, rx, ry, t, state, waterTop, sc) {
  const open = clamp(state.blinkOpen, 0, 1);
  const alert = clamp(state.alert, 0, 1);
  const sigilRot = t * 0.24;

  g.save();
  // Clip softly to underwater domain so the giant eye lurks eerily beneath the waves
  g.beginPath();
  g.rect(0, waterTop + 1, 4000, 4000);
  g.clip();

  // 1. Deep abyssal water shadow pool framing the lurking horror
  const poolR = rx * 1.95;
  g.save();
  g.translate(ex, ey);
  g.scale(1, 0.58);
  const pool = g.createRadialGradient(0, 0, rx * 0.15, 0, 0, poolR);
  pool.addColorStop(0, 'rgba(12, 6, 24, 0.78)');
  pool.addColorStop(0.5, 'rgba(20, 8, 38, 0.46)');
  pool.addColorStop(1, 'rgba(20, 8, 38, 0)');
  g.fillStyle = pool;
  g.beginPath();
  g.arc(0, 0, poolR, 0, TAU);
  g.fill();
  g.restore();

  // 2. Shimmering foreshortened occult sigil ring rotating slowly around the eye
  g.save();
  g.translate(ex, ey);
  g.scale(1, 0.62);

  // Outer inked amethyst circle
  const sigR1 = rx * 1.44;
  const sigR2 = rx * 1.22;
  g.globalAlpha = 0.54 + 0.18 * Math.sin(t * 2.1) + alert * 0.26;
  g.strokeStyle = INK;
  g.lineWidth = 4.2 * Math.min(1.3, sc);
  g.beginPath();
  g.arc(0, 0, sigR1, 0, TAU);
  g.stroke();
  g.strokeStyle = alert > 0.25 ? PAL.crimson : PAL.amethystBright;
  g.lineWidth = 2.0 * Math.min(1.3, sc);
  g.stroke();

  // Inner golden rune ring (counter-rotating broken arcs)
  g.strokeStyle = PAL.gold;
  g.lineWidth = 1.6 * Math.min(1.3, sc);
  g.globalAlpha = 0.46 + 0.22 * Math.cos(t * 1.7) + alert * 0.3;
  for (let i = 0; i < 4; i++) {
    const a0 = -sigilRot * 1.3 + i * (TAU / 4) + 0.18;
    const a1 = a0 + 1.15;
    g.beginPath();
    g.arc(0, 0, sigR2, a0, a1);
    g.stroke();
  }

  // 8 radial occult ticks & 4 rotating rune diamonds
  g.strokeStyle = PAL.lavender;
  g.lineWidth = 1.5;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = sigilRot + (i / 8) * TAU;
    const inner = i % 2 === 0 ? sigR2 * 0.96 : sigR2 * 1.04;
    g.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    g.lineTo(Math.cos(a) * sigR1 * 0.99, Math.sin(a) * sigR1 * 0.99);
  }
  g.stroke();

  for (let i = 0; i < 4; i++) {
    const a = sigilRot * 0.75 + (i / 4) * TAU;
    drawOccultGlyph(
      g,
      Math.cos(a) * (sigR1 + sigR2) * 0.5,
      Math.sin(a) * (sigR1 + sigR2) * 0.5,
      8.5 * sc,
      a + Math.PI * 0.5,
      i,
      0.72 + alert * 0.28,
      alert
    );
  }
  g.restore();

  // 3. Soft golden underwater sclera luminescence halo
  if (open > 0.04) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.translate(ex, ey);
    g.scale(1, Math.max(0.24, (ry * open) / rx));
    const glow = g.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx * 1.25);
    glow.addColorStop(0, `rgba(255, 212, 82, ${0.34 * open})`);
    glow.addColorStop(0.55, alert > 0.2 ? `rgba(255, 56, 120, ${0.28 * open})` : `rgba(181, 61, 255, ${0.22 * open})`);
    glow.addColorStop(1, 'rgba(20, 8, 38, 0)');
    g.fillStyle = glow;
    g.beginPath();
    g.arc(0, 0, rx * 1.25, 0, TAU);
    g.fill();
    g.restore();
  }

  // 4. Colossal almond-shaped eye anatomy (with animated blink!)
  const curRy = Math.max(1.5, ry * open);
  const traceEyeAlmond = () => {
    g.beginPath();
    g.moveTo(ex - rx, ey);
    g.bezierCurveTo(ex - rx * 0.52, ey - curRy * 1.38, ex + rx * 0.52, ey - curRy * 1.38, ex + rx, ey);
    g.bezierCurveTo(ex + rx * 0.52, ey + curRy * 1.32, ex - rx * 0.52, ey + curRy * 1.32, ex - rx, ey);
    g.closePath();
  };

  if (open > 0.06) {
    // Base sclera fill + thick outer ink contour
    traceEyeAlmond();
    g.strokeStyle = INK;
    g.lineWidth = 6.0 * Math.min(1.3, sc);
    g.stroke();

    g.save();
    traceEyeAlmond();
    g.clip();

    // Glowing eldritch amber-gold sclera & iris wash
    const scleraGrad = g.createRadialGradient(
      ex + state.lookX * rx * 0.34,
      ey + state.lookY * ry * 0.26,
      rx * 0.06,
      ex,
      ey,
      rx * 1.08
    );
    scleraGrad.addColorStop(0, PAL.goldCore);
    scleraGrad.addColorStop(0.32, PAL.gold);
    scleraGrad.addColorStop(0.68, alert > 0.3 ? PAL.crimson : PAL.goldDeep);
    scleraGrad.addColorStop(1, PAL.abyss);
    g.fillStyle = scleraGrad;
    g.fillRect(ex - rx * 1.15, ey - ry * 1.5, rx * 2.3, ry * 3.0);

    // Subtle crimson occult veins creeping in from both eye corners
    g.strokeStyle = PAL.crimsonDark;
    g.lineWidth = 1.8 * sc;
    g.globalAlpha = 0.55 + alert * 0.35;
    for (const side of [-1, 1]) {
      for (let v = -1; v <= 1; v++) {
        g.beginPath();
        const sx = ex + side * rx * 0.96;
        const sy = ey + v * ry * 0.22;
        g.moveTo(sx, sy);
        g.quadraticCurveTo(
          ex + side * rx * 0.68,
          ey + v * ry * 0.34 + Math.sin(t * 2.5 + v + side) * 2.5,
          ex + side * rx * 0.48,
          ey + v * ry * 0.14
        );
        g.stroke();
      }
    }
    g.globalAlpha = 1;

    // Inner tracking iris disc
    const ix = ex + state.lookX * rx * 0.38;
    const iy = ey + state.lookY * ry * 0.24 * open;
    const irisR = Math.min(rx * 0.46, ry * 0.96);

    g.beginPath();
    g.ellipse(ix, iy, irisR * 0.88, irisR * 0.92, 0, 0, TAU);
    g.strokeStyle = PAL.crimsonDark;
    g.lineWidth = 3.2 * sc;
    g.stroke();
    g.strokeStyle = PAL.gold;
    g.lineWidth = 1.5 * sc;
    g.stroke();

    // Vertical razor-sharp ink slit-pupil (narrows dramatically when alert / biting!)
    const slitW = irisR * lerp(0.24, 0.085, alert) * (0.94 + 0.06 * Math.sin(t * 5.2));
    const slitH = curRy * 1.18;
    g.beginPath();
    g.moveTo(ix, iy - slitH);
    g.bezierCurveTo(ix + slitW * 1.9, iy - slitH * 0.28, ix + slitW * 1.9, iy + slitH * 0.28, ix, iy + slitH);
    g.bezierCurveTo(ix - slitW * 1.9, iy + slitH * 0.28, ix - slitW * 1.9, iy - slitH * 0.28, ix, iy - slitH);
    g.closePath();
    g.fillStyle = PAL.inkVoid;
    g.fill();
    g.strokeStyle = alert > 0.2 ? PAL.crimson : PAL.gold;
    g.lineWidth = Math.max(1.2, 2.0 * sc);
    g.stroke();

    // Crisp incandescent white-gold cel specular glints
    g.fillStyle = PAL.goldCore;
    g.beginPath();
    g.ellipse(ix - irisR * 0.34, iy - curRy * 0.36, Math.max(3, rx * 0.085), Math.max(2, curRy * 0.16), -0.32, 0, TAU);
    g.fill();
    g.beginPath();
    g.arc(ix + irisR * 0.26, iy + curRy * 0.26, Math.max(1.8, rx * 0.03), 0, TAU);
    g.fill();

    // Upper cel-shaded eyelid shadow crescent across top of eye
    g.fillStyle = 'rgba(20, 8, 38, 0.44)';
    g.beginPath();
    g.moveTo(ex - rx * 1.1, ey - curRy * 1.4);
    g.lineTo(ex + rx * 1.1, ey - curRy * 1.4);
    g.lineTo(ex + rx * 1.05, ey - curRy * 0.18);
    g.quadraticCurveTo(ex, ey - curRy * 0.62, ex - rx * 1.05, ey - curRy * 0.18);
    g.closePath();
    g.fill();

    // Subtle comic hatching under top eyelid shadow
    g.strokeStyle = PAL.inkVoid;
    g.lineWidth = 1.1;
    g.globalAlpha = 0.55;
    g.beginPath();
    for (let i = -5; i <= 5; i++) {
      const hx = ex + i * rx * 0.15;
      g.moveTo(hx - 4 * sc, ey - curRy * 0.88);
      g.lineTo(hx + 4 * sc, ey - curRy * 0.38);
    }
    g.stroke();
    g.globalAlpha = 1;

    g.restore(); // end eye clip
  }

  // 5. Bold dark-fantasy inked eyelid contours & Berserk-style corner sigil marks
  g.lineCap = 'round';
  g.lineJoin = 'round';

  // Upper eyelid curve
  g.beginPath();
  g.moveTo(ex - rx * 1.08, ey + 1);
  g.bezierCurveTo(
    ex - rx * 0.52, ey - curRy * 1.42,
    ex + rx * 0.52, ey - curRy * 1.42,
    ex + rx * 1.08, ey + 1
  );
  g.strokeStyle = INK;
  g.lineWidth = 4.6 * Math.min(1.3, sc);
  g.stroke();
  g.strokeStyle = PAL.amethystBright;
  g.lineWidth = 1.6 * Math.min(1.3, sc);
  g.stroke();

  // Lower eyelid curve
  g.beginPath();
  g.moveTo(ex - rx * 1.06, ey + 1);
  g.bezierCurveTo(
    ex - rx * 0.52, ey + curRy * 1.36,
    ex + rx * 0.52, ey + curRy * 1.36,
    ex + rx * 1.06, ey + 1
  );
  g.strokeStyle = INK;
  g.lineWidth = 3.8 * Math.min(1.3, sc);
  g.stroke();

  // Faint golden light leaking through slit when nearly closed
  if (open <= 0.12) {
    g.strokeStyle = PAL.gold;
    g.lineWidth = 1.8 * sc;
    g.globalAlpha = 0.5 + 0.5 * Math.sin(t * 6);
    g.beginPath();
    g.moveTo(ex - rx * 0.72, ey + 1);
    g.quadraticCurveTo(ex, ey + 3.5 * sc, ex + rx * 0.72, ey + 1);
    g.stroke();
    g.globalAlpha = 1;
  }

  // Stylized dark-fantasy corner lashes / arcane brow fins
  g.strokeStyle = INK;
  g.lineWidth = 2.6 * Math.min(1.3, sc);
  g.beginPath();
  for (const side of [-1, 1]) {
    const cx = ex + side * rx * 1.02;
    g.moveTo(cx, ey);
    g.quadraticCurveTo(cx + side * rx * 0.18, ey - 8 * sc, cx + side * rx * 0.28, ey - 4 * sc);
    g.moveTo(cx * 0.99 + ex * 0.01, ey + 2);
    g.lineTo(cx + side * rx * 0.16, ey + 12 * sc);
  }
  g.stroke();

  g.restore();
}

/**
 * Draw a razor-sharp crimson-gold slit-eye flash slash (used on bite / catch / mutate).
 */
function drawCrimsonSlitFlash(g, x, y, len, thick, angle, progress) {
  const k = clamp(progress, 0, 1);
  if (k <= 0.004 || k >= 0.996) return;
  const stretch = k < 0.22 ? easeOutCubic(k / 0.22) : 1 + (k - 0.22) * 0.18;
  const pinch = k < 0.25 ? 1 : 1 - easeInCubic((k - 0.25) / 0.75);
  const L = len * stretch;
  const T = Math.max(0.8, thick * pinch);
  const alpha = k > 0.72 ? 1 - (k - 0.72) / 0.28 : 1;

  g.save();
  g.globalAlpha *= alpha;
  g.translate(x, y);
  g.rotate(angle);

  // Additive crimson bloom
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = PAL.crimson;
  g.globalAlpha *= 0.55;
  g.beginPath();
  g.moveTo(-L * 1.15, 0);
  g.quadraticCurveTo(0, -T * 2.2, L * 1.15, 0);
  g.quadraticCurveTo(0, T * 2.2, -L * 1.15, 0);
  g.closePath();
  g.fill();
  g.restore();

  // Sharp inked crimson blade diamond
  g.beginPath();
  g.moveTo(-L, 0);
  g.quadraticCurveTo(0, -T * 1.25, L, 0);
  g.quadraticCurveTo(0, T * 1.25, -L, 0);
  g.closePath();
  g.fillStyle = PAL.crimson;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 2.0;
  g.stroke();

  // Incandescent amber-gold core slit
  g.beginPath();
  g.moveTo(-L * 0.78, 0);
  g.quadraticCurveTo(0, -T * 0.52, L * 0.78, 0);
  g.quadraticCurveTo(0, T * 0.52, -L * 0.78, 0);
  g.closePath();
  g.fillStyle = PAL.goldCore;
  g.fill();

  // Vertical abyssal mini-slit center iris on peak flash
  if (pinch > 0.35) {
    g.beginPath();
    g.moveTo(0, -T * 1.65);
    g.quadraticCurveTo(T * 0.45, 0, 0, T * 1.65);
    g.quadraticCurveTo(-T * 0.45, 0, 0, -T * 1.65);
    g.closePath();
    g.fillStyle = PAL.inkVoid;
    g.fill();
    g.strokeStyle = PAL.gold;
    g.lineWidth = 1.2;
    g.stroke();
  }

  g.restore();
}

// ═══════════════════════════════════════════════════════════════════════════
//  SET RENDERER FACTORY
// ═══════════════════════════════════════════════════════════════════════════

export function createSetRenderer() {
  let time = 0;
  let seedSeq = 1;
  let lastTier = 0;

  // Ambient drifting occult glyphs (7pc) & abyssal eye motes (2pc+)
  const glyphs = Array.from({ length: GLYPH_COUNT }, (_, i) => ({
    xNorm: 0.06 + hash2(i * 4.3, 1.7) * 0.88,
    yNorm: 0.08 + hash2(i * 7.9, 3.1) * 0.78,
    speedY: -0.012 - hash2(i, 9.2) * 0.016,
    driftAmp: 0.012 + hash2(i * 2.1, 11.4) * 0.018,
    driftFreq: 0.7 + hash2(i * 5.7, 2.8) * 0.9,
    rot: hash2(i * 1.9, 8.3) * TAU,
    vrot: (hash2(i * 3.7, 6.1) - 0.5) * 0.85,
    size: 7.5 + hash2(i * 6.3, 4.5) * 7.5,
    variant: i,
    phase: hash2(i * 11.1, 5.3) * TAU,
  }));

  const motes = Array.from({ length: MOTE_COUNT }, (_, i) => ({
    angle: (i / MOTE_COUNT) * TAU,
    dist: 0.65 + hash2(i * 3.1, 7.7) * 0.95,
    speed: 0.32 + hash2(i * 6.7, 2.2) * 0.38,
    size: 2.0 + hash2(i * 2.7, 9.4) * 2.8,
    phase: hash2(i * 8.1, 1.3) * TAU,
    gold: i % 3 === 0,
  }));

  // Bounded transient animation pools
  const grabs = [];
  const mutates = [];
  const castRifts = [];
  const catchMarks = [];

  // Giant lurking eye tracking & organic blink state
  const eyeState = {
    lookX: 0,
    lookY: 0,
    blinkTimer: 2.8,
    blinkPhase: 0,     // 0 = idle open, >0 = closing/opening progress
    blinkOpen: 1,
    doubleBlinkPending: false,
    alert: 0,
  };

  // Decaying flashes driving 7pc concentration lines & crimson slit flashes
  const auraFlash = {
    bite: 0,
    catch: 0,
    mutate: 0,
  };

  function nextSeed() {
    seedSeq = (seedSeq + 1) % 10000;
    return seedSeq;
  }

  // ─── UPDATE ──────────────────────────────────────────────────────────────

  function update(dt, ctx) {
    const d = clamp(Number(dt) || 0, 0, 0.05);
    time += d;

    const W = ctx?.W || 960;
    const H = ctx?.H || 540;
    const sc = ctx?.actorScale ?? 1;
    const waterTop = ctx?.waterY != null ? (ctx.waterY > 1.5 ? ctx.waterY : ctx.waterY * H) : H * 0.62;
    const tc = ctx?.tierCount ?? lastTier;
    lastTier = tc;

    // 1. Decay flash intensities
    auraFlash.bite = Math.max(0, auraFlash.bite - d * 1.45);
    auraFlash.catch = Math.max(0, auraFlash.catch - d * 1.65);
    auraFlash.mutate = Math.max(0, auraFlash.mutate - d * 0.92);
    eyeState.alert = Math.max(0, eyeState.alert - d * 0.72);

    // 2. Smooth eye tracking toward active bobber or pointer (or idle eerie drift)
    const eyeX = W * 0.68;
    const eyeY = clamp(waterTop + (H - waterTop) * 0.48, waterTop + 42 * sc, H - 36 * sc);
    let targetX = eyeX + Math.sin(time * 0.45) * 90 * sc;
    let targetY = waterTop + Math.cos(time * 0.6) * 28 * sc;

    const activeLine = ctx?.lines?.[0];
    if (activeLine && typeof activeLine.xNorm === 'number') {
      targetX = activeLine.xNorm * W;
      targetY = activeLine.yNorm != null ? activeLine.yNorm * H : waterTop;
    } else if (ctx?.pointer && typeof ctx.pointer.x === 'number') {
      targetX = ctx.pointer.x * W;
      targetY = (ctx.pointer.y ?? 0.5) * H;
    }

    const dx = targetX - eyeX;
    const dy = targetY - eyeY;
    const desiredLX = clamp(dx / Math.max(120, W * 0.3), -1, 1);
    const desiredLY = clamp(dy / Math.max(90, H * 0.25), -1, 1);
    const trackRate = 1 - Math.exp(-d * 4.5);
    eyeState.lookX = lerp(eyeState.lookX, desiredLX, trackRate);
    eyeState.lookY = lerp(eyeState.lookY, desiredLY, trackRate);

    // 3. Slow eerie blink cycle (double-blink occasionally, snap wide open on alert)
    if (eyeState.alert > 0.45) {
      eyeState.blinkPhase = 0;
      eyeState.blinkOpen = lerp(eyeState.blinkOpen, 1.0, 1 - Math.exp(-d * 18));
    } else if (eyeState.blinkPhase > 0) {
      eyeState.blinkPhase += d / 0.38;
      if (eyeState.blinkPhase >= 1) {
        eyeState.blinkPhase = 0;
        eyeState.blinkOpen = 1;
        if (eyeState.doubleBlinkPending) {
          eyeState.doubleBlinkPending = false;
          eyeState.blinkTimer = 0.16;
        } else {
          eyeState.blinkTimer = 3.2 + hash2(time * 3.1, seedSeq) * 2.8;
        }
      } else {
        // Fast sinister lid shut, heavy slow open
        const bp = eyeState.blinkPhase;
        eyeState.blinkOpen = bp < 0.34
          ? 1 - easeInCubic(bp / 0.34)
          : easeOutCubic((bp - 0.34) / 0.66);
      }
    } else {
      eyeState.blinkOpen = 1;
      eyeState.blinkTimer -= d;
      if (eyeState.blinkTimer <= 0) {
        eyeState.blinkPhase = 0.001;
        if (hash2(time * 5.7, 9.1) > 0.72) eyeState.doubleBlinkPending = true;
      }
    }

    // 4. Advance ambient occult glyphs (7pc) & abyssal motes (2pc+)
    for (let i = 0; i < glyphs.length; i++) {
      const gl = glyphs[i];
      gl.yNorm += gl.speedY * d;
      gl.rot += gl.vrot * d;
      if (gl.yNorm < -0.06) {
        gl.yNorm = 1.05;
        gl.xNorm = 0.05 + hash2(gl.variant * 4.7 + time, 3.3) * 0.90;
      }
    }
    for (let i = 0; i < motes.length; i++) {
      motes[i].angle += motes[i].speed * d;
    }

    // 5. Step dramatic 'tentacle-grab' breaches (4pc+)
    const dockX = ctx?.dockX ?? W * 0.22;
    const dockY = ctx?.dockY ?? H * 0.58;
    const vfx = ctx?.vfx;

    let wIdx = 0;
    for (let i = 0; i < grabs.length; i++) {
      const gr = grabs[i];
      gr.t += d;
      const k = gr.t / gr.dur;
      const gx = gr.xNorm * W;
      const gy = waterTop + 6 * sc;

      // Beat 2 peak whip snatch splash & ink spray
      if (!gr.peakFired && k >= 0.36) {
        gr.peakFired = true;
        const tipX = lerp(gx, dockX + 26 * sc, 0.72);
        const tipY = Math.min(waterTop, dockY) - 44 * sc;
        vfx?.spawnKira?.(tipX, tipY, {
          count: 4,
          radius: 11 * sc,
          color: PAL.goldCore,
          accent: PAL.crimson,
          spread: 28 * sc,
          life: 0.48,
        });
        vfx?.spawnParticles?.(tipX, tipY, {
          count: 8,
          kind: 'droplet',
          color: PAL.amethystBright,
          accent: PAL.abyss,
          speed: 195,
          spread: Math.PI * 1.4,
          dir: -Math.PI * 0.75,
          grav: 380,
          size: 4.5,
          life: 0.62,
        });
        vfx?.addCameraShake?.(4.5);
      }

      // Beat 3 slam-back splash into the abyssal rift
      if (!gr.slamFired && k >= 0.78) {
        gr.slamFired = true;
        vfx?.spawnWaterSplash?.(gx, gy, {
          scale: 0.95 * sc,
          tier: 2,
          color: PAL.amethyst,
          foamColor: PAL.lavender,
          droplets: 10,
          mist: true,
        });
        vfx?.spawnParticles?.(gx, gy - 8 * sc, {
          count: 6,
          kind: 'ink',
          color: PAL.abyss,
          accent: PAL.crimson,
          speed: 170,
          spread: Math.PI * 1.1,
          dir: -Math.PI * 0.5,
          grav: 360,
          size: 4.6,
          life: 0.52,
        });
      }

      if (gr.t < gr.dur) grabs[wIdx++] = gr;
    }
    grabs.length = wIdx;

    // 6. Step 'eldritch-mutate' bursts
    wIdx = 0;
    for (let i = 0; i < mutates.length; i++) {
      const m = mutates[i];
      m.t += d;
      if (m.t < m.dur) mutates[wIdx++] = m;
    }
    mutates.length = wIdx;

    // 7. Step cast rifts & catch marks
    wIdx = 0;
    for (let i = 0; i < castRifts.length; i++) {
      const c = castRifts[i];
      c.t += d;
      if (c.t < c.dur) castRifts[wIdx++] = c;
    }
    castRifts.length = wIdx;

    wIdx = 0;
    for (let i = 0; i < catchMarks.length; i++) {
      const c = catchMarks[i];
      c.t += d;
      if (c.t < c.dur) catchMarks[wIdx++] = c;
    }
    catchMarks.length = wIdx;
  }

  // ─── DRAW LINE (writhing inked abyssal tentacle-cord) ───────────────────

  function drawLine(g, x0, y0, x1, y1, opts = {}) {
    const {
      t = time,
      tension = 0,
      phase = 'wait',
      castFrac = 1,
    } = opts;

    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    if (dist < 2) return;

    const isBite = phase === 'bite' || phase === 'biting';
    const isReel = phase === 'reel' || phase === 'reeling';
    const ten = clamp(Number(tension) || (isBite ? 0.85 : isReel ? 0.65 : 0.12), 0, 1);

    const N = 22;
    const ux = dx / dist;
    const uy = dy / dist;
    const nx = -uy;
    const ny = ux;

    // Sag softens when casting / reeling / biting
    const slack = clamp(1 - ten * 0.88, 0.08, 1) * clamp(castFrac, 0.15, 1);
    const sag = Math.min(82, dist * 0.24) * slack;
    const mx = (x0 + x1) * 0.5;
    const my = (y0 + y1) * 0.5 + sag;

    // Organic writhing wave envelope (0 at exact anchors rod tip & bobber)
    const writheFreq = isBite ? 18 : isReel ? 14 : 9.5;
    const writheSpd = isBite ? 14.5 : isReel ? 10.5 : 4.2;
    const writheAmp = (isBite ? 8.5 : isReel ? 5.2 : 3.8 + slack * 3.2) * clamp(dist / 220, 0.45, 1.35);

    const pts = new Array(N);
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1);
      const base = quadPt(x0, y0, mx, my, x1, y1, u);
      const env = Math.sin(u * Math.PI);
      const wave =
        Math.sin(u * writheFreq - t * writheSpd) * writheAmp * env +
        Math.sin(u * writheFreq * 0.48 + t * (writheSpd * 0.55)) * writheAmp * 0.42 * env;
      pts[i] = { x: base.x + nx * wave, y: base.y + ny * wave };
    }

    // Soft additive violet aura behind cord when biting/reeling
    if (isBite || ten > 0.4) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = isBite ? PAL.crimson : PAL.amethyst;
      g.lineWidth = isBite ? 10 : 7;
      g.lineCap = 'round';
      g.globalAlpha = isBite ? 0.34 : 0.2 * ten;
      g.beginPath();
      for (let i = 0; i < N; i++) {
        if (i === 0) g.moveTo(pts[i].x, pts[i].y);
        else g.lineTo(pts[i].x, pts[i].y);
      }
      g.stroke();
      g.restore();
    }

    // Main inked abyssal tentacle-cord body tapering smoothly from rod tip to bobber
    drawStylizedTentacle(g, pts, 5.4, 1.85, {
      t,
      cupSide: uy >= 0 ? 1 : -1,
      cupStep: 2,
      cupScale: 0.92,
      lw: 1.9,
      veinColor: isBite ? PAL.crimsonHot : PAL.crimson,
      veinHot: PAL.gold,
      pulseSpeed: isBite ? 9.5 : 4.2,
      pulsePhase: 0.4,
      showRunes: false,
      showHatch: true,
      litSign: -1,
      swirlHighlight: isBite ? 0.95 : ten * 0.55,
    });

    // Tightening whip-coil occult tendril wrapping the line on bite / high tension!
    if (isBite || ten > 0.52) {
      const coilStrength = isBite ? 1 : clamp((ten - 0.52) / 0.48, 0, 1);
      g.save();
      g.globalAlpha *= 0.85 * coilStrength;
      g.lineCap = 'round';
      const coilPts = [];
      for (let i = 0; i < N; i++) {
        const u = i / (N - 1);
        const env = Math.sin(u * Math.PI);
        const coilOff = Math.sin(u * 26 - t * 18) * (4.5 + coilStrength * 4.8) * env;
        coilPts.push({ x: pts[i].x + nx * coilOff, y: pts[i].y + ny * coilOff });
      }
      // Crisp inked outline under whip-coil
      g.beginPath();
      for (let i = 0; i < coilPts.length; i++) {
        if (i === 0) g.moveTo(coilPts[i].x, coilPts[i].y);
        else g.lineTo(coilPts[i].x, coilPts[i].y);
      }
      g.strokeStyle = INK;
      g.lineWidth = 4.2;
      g.stroke();
      g.strokeStyle = isBite ? PAL.crimson : PAL.amethystBright;
      g.lineWidth = 2.0;
      g.stroke();

      // Inner incandescent amber spark-coil glint
      g.strokeStyle = PAL.goldCore;
      g.lineWidth = 0.9;
      g.globalAlpha *= 0.82;
      g.stroke();
      g.restore();
    }
  }

  // ─── DRAW BOBBER (occult runic halo + tiny blinking golden slit-eye aura) ─

  function drawBobber(g, x, y, opts = {}) {
    const {
      t = time,
      phase = 'wait',
      waitProgress = 0,
    } = opts;

    const isBite = phase === 'bite' || phase === 'biting';
    const wp = clamp(Number(waitProgress) || 0, 0, 1);
    const pulse = 0.5 + 0.5 * Math.sin(t * (isBite ? 12 : 3.4));
    const haloR = (21 + wp * 6 + (isBite ? 7 : 0)) + pulse * 2.5;
    const accent = isBite ? PAL.crimson : PAL.amethystBright;

    g.save();

    // 1. Foreshortened occult water-surface ripple halo directly beneath bobber
    g.save();
    g.translate(x, y + 10);
    const waterAlpha = 0.48 + wp * 0.24 + (isBite ? 0.24 : 0);
    g.globalAlpha = waterAlpha;
    g.strokeStyle = INK;
    g.lineWidth = 3.2;
    g.beginPath();
    g.ellipse(0, 0, haloR * 1.18, haloR * 0.42, 0, 0, TAU);
    g.stroke();
    g.strokeStyle = accent;
    g.lineWidth = 1.6;
    g.stroke();

    // Secondary rotating broken gold inner sigil ring on water plane
    g.strokeStyle = PAL.gold;
    g.lineWidth = 1.25;
    for (let i = 0; i < 4; i++) {
      const a0 = t * (isBite ? 2.6 : 0.9) + i * (TAU / 4);
      g.beginPath();
      g.ellipse(0, 0, haloR * 0.82, haloR * 0.29, 0, a0, a0 + 0.95);
      g.stroke();
    }
    g.restore();

    // 2. Soft vertical additive occult aura behind bobber sprite
    g.save();
    g.globalCompositeOperation = 'lighter';
    const rg = g.createRadialGradient(x, y, 2, x, y, haloR * 1.35);
    rg.addColorStop(0, isBite ? 'rgba(255, 56, 120, 0.48)' : 'rgba(255, 212, 82, 0.30)');
    rg.addColorStop(0.55, 'rgba(156, 39, 255, 0.26)');
    rg.addColorStop(1, 'rgba(20, 8, 38, 0)');
    g.fillStyle = rg;
    g.beginPath();
    g.arc(x, y, haloR * 1.35, 0, TAU);
    g.fill();
    g.restore();

    // 3. Rotating vertical runic seal circle framing bobber
    g.save();
    g.translate(x, y);
    g.rotate(-t * (isBite ? 2.2 : 0.7));
    g.globalAlpha = 0.65 + pulse * 0.25;
    g.strokeStyle = isBite ? PAL.crimson : PAL.lavender;
    g.lineWidth = 1.25;
    g.beginPath();
    g.arc(0, 0, haloR * 0.88, 0, TAU);
    g.stroke();

    // 6 crisp inked occult tick diamonds orbiting the halo
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const px = Math.cos(a) * haloR * 0.88;
      const py = Math.sin(a) * haloR * 0.88;
      g.save();
      g.translate(px, py);
      g.rotate(a + Math.PI * 0.5);
      g.beginPath();
      g.moveTo(0, -3.2);
      g.lineTo(2.1, 0);
      g.lineTo(0, 3.2);
      g.lineTo(-2.1, 0);
      g.closePath();
      g.fillStyle = i % 2 === 0 ? PAL.gold : accent;
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 0.9;
      g.stroke();
      g.restore();
    }
    g.restore();

    // 4. Tiny blinking golden slit-eye aura peeking above the bobber crown!
    const drawMiniEye = (ex, ey, erx, ery, blinkOffset) => {
      const cycle = (t * 0.42 + blinkOffset) % 1;
      const rawOpen = (!isBite && cycle > 0.92)
        ? Math.abs((cycle - 0.96) / 0.04)
        : 1;
      const open = clamp(rawOpen, 0.08, 1);
      const ry = ery * open;

      g.save();
      g.translate(ex, ey);
      g.beginPath();
      g.moveTo(-erx, 0);
      g.quadraticCurveTo(0, -ry * 1.45, erx, 0);
      g.quadraticCurveTo(0, ry * 1.45, -erx, 0);
      g.closePath();
      g.fillStyle = isBite ? PAL.crimsonHot : PAL.gold;
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 1.6;
      g.stroke();

      if (open > 0.25) {
        const sw = erx * (isBite ? 0.14 : 0.22);
        g.beginPath();
        g.moveTo(0, -ry * 0.88);
        g.quadraticCurveTo(sw * 1.4, 0, 0, ry * 0.88);
        g.quadraticCurveTo(-sw * 1.4, 0, 0, -ry * 0.88);
        g.closePath();
        g.fillStyle = PAL.inkVoid;
        g.fill();

        g.fillStyle = PAL.goldCore;
        g.beginPath();
        g.arc(-erx * 0.22, -ry * 0.22, 1.05, 0, TAU);
        g.fill();
      }
      g.restore();
    };

    const crownY = y - 22 - Math.sin(t * 2.8) * 1.6;
    drawMiniEye(x, crownY, isBite ? 8.2 : 6.4, isBite ? 4.4 : 3.4, 0.12);

    // Extra flanking occult eyes awaken as bite approaches!
    if (wp > 0.45 || isBite) {
      const fAlpha = isBite ? 0.95 : clamp((wp - 0.45) / 0.4, 0, 1) * 0.85;
      g.globalAlpha = fAlpha;
      drawMiniEye(x - 19, y - 9 + Math.sin(t * 3.1) * 2, 4.4, 2.5, 0.47);
      drawMiniEye(x + 19, y - 10 + Math.cos(t * 3.1) * 2, 4.4, 2.5, 0.79);
    }

    g.restore();
    return false; // Render the actual bobber sprite cleanly inside the occult aura!
  }

  // ─── DRAW BACK (2pc+ Colossal Underwater Eye, 4pc+ 2 Flanking Tentacles) ─

  function drawBack(g, W, H, ctx) {
    const tc = ctx?.tierCount ?? lastTier;
    if (tc < 2) return;

    const t = ctx?.t ?? time;
    const sc = ctx?.actorScale ?? 1;
    const waterTop = ctx?.waterY != null ? (ctx.waterY > 1.5 ? ctx.waterY : ctx.waterY * H) : H * 0.62;

    // ── 2pc+: Colossal slowly-blinking golden eldritch eye lurking underwater ──
    const eyeX = W * 0.68;
    const bobY = Math.sin(t * 0.78) * 4.5 * sc;
    const eyeY = clamp(waterTop + (H - waterTop) * 0.48, waterTop + 44 * sc, H - 36 * sc) + bobY;
    const eyeRx = clamp(W * 0.088, 62, 118) * Math.min(1.2, sc * 0.95 + 0.12);
    const eyeRy = eyeRx * 0.41;

    drawColossalEye(g, eyeX, eyeY, eyeRx, eyeRy, t, eyeState, waterTop, sc);

    // Subtle rising abyssal motes drifting around the underwater eye
    g.save();
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      const mx = eyeX + Math.cos(m.angle) * eyeRx * m.dist;
      const my = eyeY + Math.sin(m.angle) * eyeRx * m.dist * 0.48 + Math.sin(t * 1.9 + m.phase) * 5 * sc;
      if (my < waterTop + 4) continue;
      const a = (0.3 + 0.45 * Math.sin(t * 2.8 + m.phase)) * clamp((my - waterTop) / 28, 0, 1);
      g.globalAlpha = a;
      g.fillStyle = m.gold ? PAL.gold : PAL.lavender;
      g.beginPath();
      g.arc(mx, my, m.size * Math.min(1.2, sc), 0, TAU);
      g.fill();
    }
    g.restore();

    // ── 4pc+: 2 autonomous swaying abyssal tentacles flanking the fishing zone ──
    if (tc >= 4) {
      const activeGrabX = grabs.length > 0 ? grabs[grabs.length - 1].xNorm * W : null;
      const drawFlankTentacle = (rootX, rootY, height, leanDir, baseR, speed, phase, litSign, cupSide) => {
        const N = 18;
        const alertPull = activeGrabX !== null ? clamp(1 - Math.abs(rootX - activeGrabX) / (W * 0.45), 0, 1) : 0;
        const pts = new Array(N);
        const sway1 = Math.sin(t * speed + phase);
        const sway2 = Math.cos(t * speed * 1.35 + phase * 1.7);

        const c1x = rootX + leanDir * (22 + sway1 * 18) * sc;
        const c1y = rootY - height * 0.42;
        const c2x = rootX + leanDir * (-16 + sway2 * 28 + alertPull * 24) * sc;
        const c2y = rootY - height * 0.84;
        const tipBaseX = rootX + leanDir * (28 + sway1 * 24 + alertPull * 18) * sc;
        const tipBaseY = rootY - height * (0.94 + Math.sin(t * speed * 0.8 + phase) * 0.08);

        for (let i = 0; i < N; i++) {
          const u = i / (N - 1);
          const p = cubicPt(rootX, rootY, c1x, c1y, c2x, c2y, tipBaseX, tipBaseY, u);
          // Graceful spiral hook curl at the very tip
          if (u > 0.72) {
            const cu = (u - 0.72) / 0.28;
            const curlAng = leanDir * cu * 2.15 + sway2 * 0.35;
            const curlR = cu * cu * 18 * sc;
            p.x += Math.sin(curlAng) * curlR;
            p.y += (1 - Math.cos(curlAng)) * curlR * 0.85;
          }
          pts[i] = p;
        }

        // Foreshortened water wake ripple collar anchoring tentacle emergence
        drawAnimeRipple(g, rootX, waterTop + 5 * sc, baseR * 2.7, baseR * 0.72, (t * 0.55 + phase * 0.2) % 1, {
          color: PAL.lavender,
          accent: PAL.amethyst,
          lw: 1.9,
          doubleRing: true,
        });

        drawStylizedTentacle(g, pts, baseR, 2.4 * sc, {
          t,
          cupSide,
          cupStep: 2,
          cupScale: 0.94,
          lw: 2.5 * Math.min(1.25, sc),
          veinColor: PAL.crimson,
          veinHot: PAL.gold,
          pulseSpeed: 2.8,
          pulsePhase: phase,
          showRunes: true,
          showHatch: true,
          litSign,
          swirlHighlight: alertPull * 0.65 + eyeState.alert * 0.4,
        });
      };

      // Left flanking deep-water tentacle (shorter, curled gracefully inward)
      drawFlankTentacle(
        W * 0.44,
        waterTop + 26 * sc,
        clamp(H * 0.22, 82, 138) * Math.min(1.15, sc),
        1,
        15.5 * sc,
        1.15,
        0.3,
        -1,
        1
      );

      // Right flanking colossal tentacle (taller, sweeping majestically toward center)
      drawFlankTentacle(
        W * 0.88,
        waterTop + 32 * sc,
        clamp(H * 0.30, 110, 185) * Math.min(1.18, sc),
        -1,
        20.5 * sc,
        0.92,
        2.1,
        1,
        -1
      );
    }
  }

  // ─── DRAW FRONT (4pc+ Tentacle-Grab Breach, Mutate, 7pc Concentration Lines)

  function drawFront(g, W, H, ctx) {
    const t = ctx?.t ?? time;
    const sc = ctx?.actorScale ?? 1;
    const tc = ctx?.tierCount ?? lastTier;
    const dockX = ctx?.dockX ?? W * 0.22;
    const dockY = ctx?.dockY ?? H * 0.58;
    const waterTop = ctx?.waterY != null ? (ctx.waterY > 1.5 ? ctx.waterY : ctx.waterY * H) : H * 0.62;

    // ── 1. Brief cast rift sparks ──
    for (let i = 0; i < castRifts.length; i++) {
      const cr = castRifts[i];
      const k = clamp(cr.t / cr.dur, 0, 1);
      const cx = cr.xNorm * W;
      const cy = cr.yNorm * H;
      drawCrimsonSlitFlash(g, cx, cy, 32 * sc, 5.2 * sc, -0.25, k);
      drawOccultGlyph(g, cx, cy - 12 * sc * easeOutCubic(k), 7 * sc, t * 3 + cr.seed, i, 1 - k, 0.4);
    }

    // ── 2. Catch occult marks & golden slit flashes ──
    for (let i = 0; i < catchMarks.length; i++) {
      const cm = catchMarks[i];
      const k = clamp(cm.t / cm.dur, 0, 1);
      const cx = cm.xNorm * W;
      const cy = cm.yNorm * H;
      drawCrimsonSlitFlash(g, cx, cy - 14 * sc, 52 * sc, 7.5 * sc, -0.18 + (cm.seed % 3) * 0.14, k);
      drawStarburst(g, cx, cy - 10 * sc, {
        radius: 26 * sc,
        spikes: 9,
        rot: cm.seed * 0.9 + k * 0.35,
        progress: k,
        coreColor: PAL.goldCore,
        shadeColor: PAL.amethyst,
        accentColor: PAL.crimson,
        inkColor: INK,
      });
    }

    // ── 3. 4pc+ Dramatic 'tentacle-grab' whipping breach! ──
    for (let i = 0; i < grabs.length; i++) {
      const gr = grabs[i];
      const k = clamp(gr.t / gr.dur, 0, 1);
      const gx = gr.xNorm * W;
      const gy = waterTop + 8 * sc;

      // Rift portal opening & closing envelope
      let riftOpen;
      if (k < 0.14) riftOpen = easeOutBack(k / 0.14);
      else if (k < 0.80) riftOpen = 1 + Math.sin(t * 18 + gr.seed) * 0.05;
      else riftOpen = 1 - easeInCubic((k - 0.80) / 0.20);

      drawAbyssalRift(g, gx, gy, 56 * sc, 16 * sc, clamp(riftOpen, 0, 1.15), t, gr.seed);

      // Erupting violet-crimson anime splash crown
      if (k < 0.56) {
        drawAnimeSplashCrown(g, gx, gy - 2 * sc, clamp(k / 0.56, 0, 1), {
          width: 96 * sc,
          height: 68 * sc,
          fill: PAL.lavender,
          mid: PAL.amethystBright,
          shade: PAL.abyssMid,
          outline: INK,
          seed: gr.seed,
        });
      } else if (k > 0.72) {
        drawAnimeSplashCrown(g, gx, gy - 2 * sc, clamp((k - 0.72) / 0.28, 0, 1), {
          width: 82 * sc,
          height: 52 * sc,
          fill: PAL.crimsonHot,
          mid: PAL.amethyst,
          shade: PAL.abyss,
          outline: INK,
          seed: gr.seed + 5,
        });
      }

      // Massive whipping tentacle arc snatching toward the dock!
      let extend;
      let whipLean;
      if (k < 0.16) {
        // Beat 1: coiling anticipation breach
        const p = easeOutCubic(k / 0.16);
        extend = 0.28 * p;
        whipLean = 0.25 * p;
      } else if (k < 0.44) {
        // Beat 2: explosive high arc whipping toward dock!
        const p = easeOutBack((k - 0.16) / 0.28);
        extend = lerp(0.28, 1.0, p);
        whipLean = lerp(0.25, -1.0, easeOutCubic((k - 0.16) / 0.28));
      } else if (k < 0.68) {
        // Beat 3: fierce snatch recoil & coil hold
        const p = (k - 0.44) / 0.24;
        extend = 1.0 - Math.sin(p * Math.PI) * 0.12;
        whipLean = -1.0 + Math.sin(p * Math.PI * 2) * 0.16;
      } else {
        // Beat 4: slam whip back beneath the waves!
        const p = easeInCubic((k - 0.68) / 0.32);
        extend = Math.max(0, 1.0 - p * 1.15);
        whipLean = lerp(-1.0, 0.35, p);
      }

      if (extend > 0.04) {
        const reachX = lerp(gx + 34 * sc, dockX + 26 * sc, clamp(-whipLean, 0, 1));
        const targetX = lerp(gx, reachX, clamp(extend, 0, 1.05));
        const peakY = Math.min(waterTop, dockY) - clamp(H * 0.34, 128, 225) * Math.min(1.18, sc);
        const targetY = lerp(gy - 18 * sc, dockY - 30 * sc, clamp(-whipLean, 0, 1) * clamp(extend, 0, 1));

        const c1x = gx + (whipLean > 0 ? 48 : 34) * sc;
        const c1y = lerp(gy, peakY - 40 * sc, clamp(extend, 0, 1));
        const c2x = lerp(gx, targetX, 0.48) + Math.sin(t * 20 + gr.seed) * 14 * sc;
        const c2y = peakY + (whipLean < -0.5 ? -16 : 18) * sc;

        const N = 22;
        const pts = new Array(N);
        for (let s = 0; s < N; s++) {
          const u = s / (N - 1);
          const p = cubicPt(gx, gy + 10 * sc, c1x, c1y, c2x, c2y, targetX, lerp(gy, targetY, clamp(extend, 0, 1.05)), u);
          // Fierce whip curl at the snatching tip
          if (u > 0.78) {
            const cu = (u - 0.78) / 0.22;
            const cAng = cu * 2.35 * (whipLean < 0 ? -1 : 1);
            p.x += Math.sin(cAng) * cu * 20 * sc;
            p.y += (1 - Math.cos(cAng)) * cu * 18 * sc;
          }
          pts[s] = p;
        }

        // Trigger-style motion smear arc trailing the fast whip during eruption
        if (k > 0.16 && k < 0.56) {
          const smearA = Math.sin(clamp((k - 0.16) / 0.40, 0, 1) * Math.PI);
          g.save();
          g.globalAlpha = 0.62 * smearA;
          g.strokeStyle = PAL.crimson;
          g.lineWidth = 6.5 * sc;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(gx + 22 * sc, peakY + 46 * sc);
          g.quadraticCurveTo(c2x + 12 * sc, peakY - 34 * sc, targetX, lerp(gy, targetY, clamp(extend, 0, 1)) - 12 * sc);
          g.stroke();
          g.strokeStyle = PAL.lavender;
          g.lineWidth = 2.6 * sc;
          g.stroke();
          g.restore();
        }

        // Hero-scale inked breaching tentacle!
        drawStylizedTentacle(g, pts, 25 * sc * clamp(0.6 + extend * 0.4, 0.4, 1.05), 3.4 * sc, {
          t,
          cupSide: -1,
          cupStep: 2,
          cupScale: 1.05,
          lw: 3.0 * Math.min(1.25, sc),
          veinColor: PAL.crimson,
          veinHot: PAL.goldCore,
          pulseSpeed: 8.5,
          pulsePhase: gr.seed,
          showRunes: true,
          showHatch: true,
          litSign: 1,
          swirlHighlight: 0.92,
        });

        // Dramatic gold-crimson snatch flare on tip at peak reach
        if (k > 0.30 && k < 0.64) {
          const fk = (k - 0.30) / 0.34;
          const tip = pts[pts.length - 1];
          drawCrimsonSlitFlash(g, tip.x, tip.y, 44 * sc, 6.8 * sc, -0.35, fk);
        }
      }

      // Front lip foam collar anchoring tentacle into water portal
      if (riftOpen > 0.2) {
        g.save();
        g.globalAlpha = 0.72 * clamp(riftOpen, 0, 1);
        g.fillStyle = PAL.lavender;
        g.strokeStyle = INK;
        g.lineWidth = 1.6;
        g.beginPath();
        g.ellipse(gx, gy + 5 * sc, 42 * sc * riftOpen, 8.5 * sc * riftOpen, 0, 0.15, Math.PI - 0.15);
        g.fill();
        g.stroke();
        g.restore();
      }
    }

    // ── 4. 'eldritch-mutate' reality-tear burst ──
    for (let i = 0; i < mutates.length; i++) {
      const m = mutates[i];
      const k = clamp(m.t / m.dur, 0, 1);
      const mx = m.xNorm * W;
      const my = m.yNorm * H;
      const pop = k < 0.18 ? easeOutBack(k / 0.18) : 1 + (k - 0.18) * 0.25;
      const fade = k > 0.68 ? 1 - easeInCubic((k - 0.68) / 0.32) : 1;

      g.save();
      g.globalAlpha = fade;

      // Rotating broken double occult seal ring
      g.save();
      g.translate(mx, my);
      g.rotate(t * 1.8 + m.seed);
      const rRing = 56 * sc * pop;
      g.strokeStyle = INK;
      g.lineWidth = 5.0;
      g.beginPath();
      g.arc(0, 0, rRing, 0, TAU);
      g.stroke();
      g.strokeStyle = PAL.crimson;
      g.lineWidth = 2.4;
      g.stroke();
      g.strokeStyle = PAL.gold;
      g.lineWidth = 1.8;
      for (let q = 0; q < 3; q++) {
        const a0 = -t * 2.4 + q * (TAU / 3);
        g.beginPath();
        g.arc(0, 0, rRing * 0.72, a0, a0 + 1.25);
        g.stroke();
      }
      g.restore();

      // Piercing crimson-gold slit-eye flash slicing across mutation point
      drawCrimsonSlitFlash(g, mx, my, 125 * sc, 16 * sc, -0.14, k);

      // Dramatic dark-fantasy Japanese SFX kanji stamp ('gogo' — menacing rumble!)
      if (k < 0.88) {
        const ks = k < 0.16 ? easeOutBack(k / 0.16) : 1;
        drawKanjiStamp(g, 'gogo', mx + 32 * sc, my - 48 * sc, {
          scale: 0.74 * sc * ks,
          rot: -0.12 + Math.sin(t * 24) * 0.025,
          fill: PAL.amethyst,
          fillEnd: PAL.crimson,
          outline: PAL.gold,
          outerOutline: INK,
          halftone: true,
          alpha: fade,
        });
      }

      g.restore();
    }

    // ── 5. 7pc: Subtle dark-violet manga concentration lines + floating occult glyphs ──
    if (tc >= 7) {
      const flashBoost = Math.max(auraFlash.bite * 0.65, auraFlash.catch * 0.82, auraFlash.mutate);

      // Corner dark abyssal panel vignette
      g.save();
      const vig = g.createRadialGradient(
        W * 0.56, H * 0.54, Math.min(W, H) * 0.34,
        W * 0.56, H * 0.54, Math.hypot(W, H) * 0.62
      );
      vig.addColorStop(0, 'rgba(20, 8, 38, 0)');
      vig.addColorStop(0.75, `rgba(20, 8, 38, ${0.14 + flashBoost * 0.16})`);
      vig.addColorStop(1, `rgba(12, 6, 24, ${0.38 + flashBoost * 0.28})`);
      g.fillStyle = vig;
      g.fillRect(0, 0, W, H);
      g.restore();

      // Primary hand-inked dark-violet manga concentration lines framing outer corners
      drawSpeedLines(g, W, H, {
        cx: W * 0.58,
        cy: H * 0.56,
        innerR: Math.min(W, H) * lerp(0.54, 0.36, flashBoost),
        count: 34,
        color: PAL.abyssMid,
        alpha: 0.14 + flashBoost * 0.24,
        time: t,
        thickness: 3.4 + flashBoost * 2.2,
      });

      // Secondary razor-thin amethyst / crimson needles pulsing on flash!
      if (flashBoost > 0.04) {
        drawSpeedLines(g, W, H, {
          cx: W * 0.58,
          cy: H * 0.56,
          innerR: Math.min(W, H) * lerp(0.60, 0.40, flashBoost),
          count: 20,
          color: auraFlash.mutate > 0.2 ? PAL.crimson : PAL.amethystBright,
          alpha: flashBoost * 0.28,
          time: t * 1.4 + 1.3,
          thickness: 2.0 + flashBoost * 1.8,
        });

        // Brief razor crimson slit-flash across upper-right corner framing
        drawCrimsonSlitFlash(
          g,
          W * 0.68,
          H * 0.28,
          (85 + flashBoost * 95) * sc,
          (4.5 + flashBoost * 9.5) * sc,
          -0.22,
          clamp(1 - flashBoost * 0.65, 0.08, 0.92)
        );
      }

      // Drifting floating occult geometric rune diamonds (staying clear of center readability)
      for (let i = 0; i < glyphs.length; i++) {
        const gl = glyphs[i];
        const gx = (gl.xNorm + Math.sin(t * gl.driftFreq + gl.phase) * gl.driftAmp) * W;
        const gy = gl.yNorm * H;
        // Softly attenuate glyphs crossing dead-center of the stage
        const distCenter = Math.hypot((gx / W - 0.52) * 1.25, gy / H - 0.52);
        const edgeMask = clamp((distCenter - 0.20) / 0.26, 0.18, 1);
        const pulseA = 0.28 + 0.18 * Math.sin(t * 2.2 + gl.phase) + flashBoost * 0.32;
        drawOccultGlyph(
          g,
          gx,
          gy,
          gl.size * Math.min(1.2, sc * 0.9 + 0.18) * (1 + flashBoost * 0.24),
          gl.rot,
          gl.variant,
          pulseA * edgeMask,
          flashBoost
        );
      }
    }
  }

  // ─── EVENT HANDLER ───────────────────────────────────────────────────────

  function onEvent(eventType, payload, ctx) {
    const W = ctx?.W || 960;
    const H = ctx?.H || 540;
    const sc = ctx?.actorScale ?? 1;
    const waterTop = ctx?.waterY != null ? (ctx.waterY > 1.5 ? ctx.waterY : ctx.waterY * H) : H * 0.62;
    const waterNorm = waterTop / Math.max(1, H);
    const vfx = ctx?.vfx;

    if (eventType === 'tentacle-grab') {
      const xNorm = clamp(payload?.xNorm ?? payload?.line?.xNorm ?? 0.62, 0.32, 0.90);
      const yNorm = clamp(payload?.yNorm ?? waterNorm, 0.35, 0.92);
      const gx = xNorm * W;
      const gy = waterTop + 6 * sc;

      pushBounded(grabs, {
        xNorm,
        yNorm,
        t: 0,
        dur: GRAB_DUR,
        seed: nextSeed(),
        peakFired: false,
        slamFired: false,
      }, MAX_GRABS);

      eyeState.alert = 1.0;
      eyeState.blinkPhase = 0;
      eyeState.blinkOpen = 1.0;
      auraFlash.bite = Math.max(auraFlash.bite, 0.62);

      vfx?.spawnWaterSplash?.(gx, gy, {
        scale: 1.15 * sc,
        tier: 2,
        color: PAL.amethystBright,
        foamColor: PAL.lavender,
        droplets: 12,
        mist: true,
      });
      vfx?.spawnParticles?.(gx, gy - 8 * sc, {
        count: 9,
        kind: 'droplet',
        color: PAL.amethyst,
        accent: PAL.abyss,
        speed: 225,
        spread: Math.PI * 1.15,
        dir: -Math.PI * 0.5,
        grav: 420,
        size: 4.8,
        life: 0.68,
      });
      vfx?.spawnParticles?.(gx, gy - 14 * sc, {
        count: 5,
        kind: 'rune',
        color: PAL.gold,
        accent: PAL.crimson,
        speed: 135,
        spread: Math.PI * 1.2,
        dir: -Math.PI * 0.5,
        grav: -60,
        size: 5.5,
        life: 0.85,
      });
      vfx?.addCameraShake?.(5.5);
      return;
    }

    if (eventType === 'eldritch-mutate') {
      const xNorm = clamp(payload?.xNorm ?? payload?.line?.xNorm ?? 0.62, 0.16, 0.90);
      const yNorm = clamp(payload?.yNorm ?? payload?.line?.yNorm ?? 0.54, 0.18, 0.86);
      const mx = xNorm * W;
      const my = yNorm * H;

      pushBounded(mutates, {
        xNorm,
        yNorm,
        t: 0,
        dur: MUTATE_DUR,
        seed: nextSeed(),
      }, MAX_MUTATES);

      eyeState.alert = 1.0;
      eyeState.blinkPhase = 0;
      eyeState.blinkOpen = 1.0;
      auraFlash.mutate = 1.0;

      vfx?.triggerImpactFrame?.(0.10, 'noir', 0.04);
      vfx?.spawnImpactBurst?.(mx, my, {
        scale: 1.2 * sc,
        color: PAL.goldCore,
        shade: PAL.amethyst,
        accent: PAL.crimson,
        shards: 14,
        rings: 3,
        kanji: null,
        shake: 7.5,
      });
      vfx?.spawnParticles?.(mx, my, {
        count: 8,
        kind: 'rune',
        color: PAL.gold,
        accent: PAL.amethystBright,
        speed: 190,
        spread: TAU,
        dir: -Math.PI * 0.5,
        grav: -55,
        size: 6.2,
        life: 0.95,
      });
      vfx?.spawnParticles?.(mx, my, {
        count: 7,
        kind: 'ink',
        color: PAL.abyss,
        accent: PAL.crimson,
        speed: 210,
        spread: TAU,
        dir: -Math.PI * 0.5,
        grav: 280,
        size: 4.5,
        life: 0.56,
      });
      return;
    }

    if (eventType === 'cast') {
      const tip = ctx?.mainTip || { x: (ctx?.dockX ?? W * 0.22) + 42 * sc, y: (ctx?.dockY ?? H * 0.58) - 44 * sc };
      const xNorm = clamp(payload?.xNorm ?? tip.x / W, 0.05, 0.95);
      const yNorm = clamp(payload?.yNorm ?? tip.y / H, 0.05, 0.95);

      pushBounded(castRifts, {
        xNorm,
        yNorm,
        t: 0,
        dur: CAST_RIFT_DUR,
        seed: nextSeed(),
      }, MAX_CAST_RIFTS);

      vfx?.spawnParticles?.(xNorm * W, yNorm * H, {
        count: 5,
        kind: 'rune',
        color: PAL.lavender,
        accent: PAL.amethyst,
        speed: 115,
        spread: 1.2,
        dir: -0.25,
        grav: -35,
        size: 4.5,
        life: 0.65,
      });
      return;
    }

    if (eventType === 'bite') {
      const xNorm = clamp(payload?.xNorm ?? payload?.line?.xNorm ?? 0.62, 0.12, 0.94);
      const yNorm = clamp(payload?.yNorm ?? payload?.line?.yNorm ?? waterNorm, 0.25, 0.94);
      const bx = xNorm * W;
      const by = yNorm * H;

      eyeState.alert = Math.max(eyeState.alert, 0.85);
      eyeState.blinkPhase = 0;
      eyeState.blinkOpen = 1.0;
      auraFlash.bite = Math.max(auraFlash.bite, 0.88);

      vfx?.spawnRipple?.(bx, by + 6 * sc, {
        rx: 48 * sc,
        ry: 16 * sc,
        dur: 0.68,
        color: PAL.crimsonHot,
        accent: PAL.amethyst,
        lw: 2.6,
        doubleRing: true,
      });
      vfx?.spawnKira?.(bx, by - 14 * sc, {
        count: 3,
        radius: 9 * sc,
        color: PAL.goldCore,
        accent: PAL.crimson,
        spread: 22 * sc,
        life: 0.45,
      });
      return;
    }

    if (eventType === 'catch') {
      const xNorm = clamp(payload?.xNorm ?? payload?.line?.xNorm ?? 0.62, 0.10, 0.95);
      const yNorm = clamp(payload?.yNorm ?? payload?.line?.yNorm ?? waterNorm, 0.15, 0.95);
      const cx = xNorm * W;
      const cy = yNorm * H;

      pushBounded(catchMarks, {
        xNorm,
        yNorm,
        t: 0,
        dur: CATCH_MARK_DUR,
        seed: nextSeed(),
      }, MAX_CATCH_MARKS);

      eyeState.alert = Math.max(eyeState.alert, 0.72);
      auraFlash.catch = Math.max(auraFlash.catch, 0.95);

      vfx?.spawnKira?.(cx, cy - 16 * sc, {
        count: 4,
        radius: 10 * sc,
        color: PAL.goldCore,
        accent: PAL.amethystBright,
        spread: 26 * sc,
        life: 0.52,
      });
      vfx?.spawnParticles?.(cx, cy - 8 * sc, {
        count: 6,
        kind: 'droplet',
        color: PAL.amethystBright,
        accent: PAL.abyss,
        speed: 155,
        spread: Math.PI * 1.25,
        dir: -Math.PI * 0.5,
        grav: 320,
        size: 3.8,
        life: 0.52,
      });
      vfx?.spawnParticles?.(cx, cy - 12 * sc, {
        count: 4,
        kind: 'rune',
        color: PAL.gold,
        accent: PAL.crimson,
        speed: 110,
        spread: Math.PI * 1.4,
        dir: -Math.PI * 0.5,
        grav: -50,
        size: 4.8,
        life: 0.74,
      });
    }
  }

  return {
    id: 'set11_eldritch',
    update,
    drawLine,
    drawBobber,
    drawBack,
    drawFront,
    onEvent,
  };
}

export default createSetRenderer;
