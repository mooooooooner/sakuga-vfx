// Set 12: 【创世作画师】 (Genesis Sakuga Animator) — Legendary Meta-Ultimate VFX Renderer
// Aesthetic: Studio Trigger / Yutaka Nakamura / Mob Psycho / Into the Spider-Verse Sakuga craft
// Animation genga peg-bar holes, red/blue pencil registration guides, sumi ink splatters,
// Yutapon beveled impact cubes, Ben-Day halftone manga gutters & 4-panel comic page explosion!
// Strictly confined to stage Canvas 2D — zero global DOM / window.SakugaFX usage.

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
  drawAnimeSlash,
  drawStarburst,
  drawSpeedLines,
  drawKanjiStamp,
  drawCelCloud,
} from '../vfxEngine.js';

// ═══════════════════════════════════════════════════════════════════════════
//  PALETTE & CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════

const PAL = {
  ink: INK,               // #1d1a4a
  paper: '#fffdf4',       // warm Japanese genga cream sheet
  paperShade: '#f2e6c8',  // subtle dog-ear / margin tint
  magenta: '#ff3377',     // electric Trigger magenta
  magentaSoft: '#ff8fb8',
  magentaDeep: '#b81754',
  indigo: '#5a4fd8',      // indigo-violet
  indigoSoft: '#9d95ff',
  indigoDeep: '#2e2778',
  cyan: '#00c8ff',        // animator blue-pencil cyan
  cyanSoft: '#9ceeff',
  cyanDeep: '#0077b3',
  gold: '#ffd84d',        // golden keyframe highlight
  goldCore: '#fff9d6',
  goldAmber: '#f29e1f',
  redPencil: '#f03e5e',   // genga correction red pencil
  // 4-panel manga quadrant themes
  q1Base: '#2bb673', q1Light: '#a9ffd1', q1Tag: '01·苇塘',
  q2Base: '#00b7e6', q2Light: '#9bf2ff', q2Tag: '02·深海',
  q3Base: '#7c4dff', q3Light: '#d6c2ff', q3Tag: '03·星轨',
  q4Base: '#e62e5c', q4Light: '#ffd84d', q4Tag: '04·旧日',
};

const MOTE_COLORS = [PAL.magenta, PAL.indigo, PAL.cyan, PAL.gold, PAL.redPencil];

const MAX_AMBIENT_MOTES = 20;
const MAX_CAST_BURSTS = 4;
const MAX_BITE_BURSTS = 4;
const MAX_CATCH_BURSTS = 5;
const MAX_MANGA_CUTS = 2;
const MAX_CUBES = 28;
const MAX_SPLATTERS = 14;
const MANGA_DUR = 4.2;

// Helper to keep all arrays strictly bounded
function pushBounded(arr, item, maxLen) {
  if (arr.length >= maxLen) arr.shift();
  arr.push(item);
}

// Quadratic bezier evaluation helper
function quadPt(x0, y0, cx, cy, x1, y1, u) {
  const m = 1 - u;
  return [
    m * m * x0 + 2 * m * u * cx + u * u * x1,
    m * m * y0 + 2 * m * u * cy + u * u * y1,
  ];
}

function quadTan(x0, y0, cx, cy, x1, y1, u) {
  const dx = 2 * (1 - u) * (cx - x0) + 2 * u * (x1 - cx);
  const dy = 2 * (1 - u) * (cy - y0) + 2 * u * (y1 - cy);
  const len = Math.hypot(dx, dy) || 1;
  return [dx / len, dy / len];
}

// Polygon intersection utility for angled 4-panel gutter corners
function lineIntersect(x1, y1, x2, y2, x3, y3, x4, y4) {
  const denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
  if (Math.abs(denom) < 1e-4) return [(x2 + x3) * 0.5, (y2 + y3) * 0.5];
  const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denom;
  return [x1 + t * (x2 - x1), y1 + t * (y2 - y1)];
}

// Offset polygon inward toward its centroid (or by simple vertex lerp) for crisp comic gutters
function insetQuad(pts, pxInset) {
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < pts.length; i++) {
    cx += pts[i][0];
    cy += pts[i][1];
  }
  cx /= pts.length;
  cy /= pts.length;
  return pts.map(([px, py]) => {
    const dx = cx - px;
    const dy = cy - py;
    const d = Math.hypot(dx, dy) || 1;
    const k = Math.min(0.32, pxInset / d);
    return [px + dx * k, py + dy * k];
  });
}

function tracePoly(g, pts) {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
}

// ═══════════════════════════════════════════════════════════════════════════
//  CRAFTED SAKUGA & MANGA DRAWING HELPERS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Authentic Japanese animation genga 3-hole peg-bar (タップ穴 / pegbar holes):
 * two oblong side registration slots + central round anchor hole.
 */
function drawPegBarHoles(g, cx, cy, span = 120, scale = 1, alpha = 1, darkFrame = true) {
  if (alpha <= 0.01 || scale <= 0.05) return;
  g.save();
  g.globalAlpha *= clamp(alpha, 0, 1);
  g.translate(cx, cy);
  g.scale(scale, scale);

  const holeR = 4.6;
  const slotW = 19;
  const slotH = 7.4;
  const half = span * 0.5;

  // Optional cream genga header tape bar
  if (darkFrame) {
    const barW = span + 42;
    const barH = 18;
    g.fillStyle = PAL.paper;
    g.strokeStyle = PAL.ink;
    g.lineWidth = 1.6;
    g.beginPath();
    g.rect(-barW * 0.5, -barH * 0.5, barW, barH);
    g.fill();
    g.stroke();

    // Subtle red registration center tick
    g.strokeStyle = PAL.redPencil;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, -barH * 0.5 - 3);
    g.lineTo(0, -barH * 0.5 + 2.5);
    g.moveTo(0, barH * 0.5 - 2.5);
    g.lineTo(0, barH * 0.5 + 3);
    g.stroke();
  }

  // Center circular peg hole
  g.fillStyle = PAL.ink;
  g.beginPath();
  g.arc(0, 0, holeR, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(255, 253, 244, 0.25)';
  g.beginPath();
  g.arc(0, 0.9, holeR * 0.62, 0.2, Math.PI - 0.2);
  g.fill();

  // Left & right oblong peg-bar slots
  const basePegA = g.globalAlpha;
  for (const dir of [-1, 1]) {
    const sx = dir * half;
    const r = slotH * 0.5;
    g.fillStyle = PAL.ink;
    g.beginPath();
    g.moveTo(sx - slotW * 0.5 + r, -r);
    g.lineTo(sx + slotW * 0.5 - r, -r);
    g.arc(sx + slotW * 0.5 - r, 0, r, -Math.PI * 0.5, Math.PI * 0.5);
    g.lineTo(sx - slotW * 0.5 + r, r);
    g.arc(sx - slotW * 0.5 + r, 0, r, Math.PI * 0.5, -Math.PI * 0.5);
    g.closePath();
    g.fill();

    // Inner bright bevel rim line for crisp anime graphic depth
    g.strokeStyle = PAL.cyanSoft;
    g.lineWidth = 0.85;
    g.globalAlpha = basePegA * 0.65;
    g.stroke();
    g.globalAlpha = basePegA;
  }

  g.restore();
}

/**
 * Animator's crosshair registration mark (`+` with optional outer lens circle).
 */
function drawRegMark(g, x, y, size, color, rot = 0, alpha = 1, withCircle = false) {
  if (alpha <= 0.01 || size <= 0.8) return;
  g.save();
  g.globalAlpha *= clamp(alpha, 0, 1);
  g.translate(x, y);
  g.rotate(rot);
  g.strokeStyle = color;
  g.lineWidth = Math.max(1.0, size * 0.14);
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-size, 0);
  g.lineTo(size, 0);
  g.moveTo(0, -size);
  g.lineTo(0, size);
  g.stroke();

  if (withCircle) {
    g.lineWidth = Math.max(0.8, size * 0.1);
    g.beginPath();
    g.arc(0, 0, size * 0.54, 0, TAU);
    g.stroke();
  }
  g.restore();
}

/**
 * Sharp camera viewfinder / genga crop corner (`┌`, `┐`, `└`, `┘`).
 */
function drawCropCorner(g, x, y, len, dx, dy, color, lw = 2, alpha = 1) {
  if (alpha <= 0.01 || len <= 1) return;
  g.save();
  g.globalAlpha *= clamp(alpha, 0, 1);
  g.strokeStyle = color;
  g.lineWidth = lw;
  g.lineCap = 'square';
  g.lineJoin = 'miter';
  g.beginPath();
  g.moveTo(x + dx * len, y);
  g.lineTo(x, y);
  g.lineTo(x, y + dy * len);
  g.stroke();
  g.restore();
}

/**
 * Iconic keyframe timeline diamond (`◆`) with crisp outline & inner flash specular.
 */
function drawKeyframeDiamond(g, x, y, r, fill, outline = PAL.ink, rot = 0, alpha = 1) {
  if (alpha <= 0.01 || r <= 0.6) return;
  g.save();
  g.globalAlpha *= clamp(alpha, 0, 1);
  g.translate(x, y);
  g.rotate(rot);

  g.beginPath();
  g.moveTo(0, -r * 1.18);
  g.lineTo(r * 0.92, 0);
  g.lineTo(0, r * 1.18);
  g.lineTo(-r * 0.92, 0);
  g.closePath();

  g.fillStyle = fill;
  g.fill();
  if (outline) {
    g.strokeStyle = outline;
    g.lineWidth = Math.max(1.0, r * 0.24);
    g.lineJoin = 'round';
    g.stroke();
  }

  // Upper-left bright cel facet glint
  g.fillStyle = '#ffffff';
  g.globalAlpha *= 0.85;
  g.beginPath();
  g.moveTo(0, -r * 0.72);
  g.lineTo(r * 0.36, 0);
  g.lineTo(0, -r * 0.14);
  g.lineTo(-r * 0.36, 0);
  g.closePath();
  g.fill();

  g.restore();
}

/**
 * Bouncy 5-point cel-shaded manga corner star (`★`).
 */
function drawComicStar(g, x, y, r, fill = PAL.gold, outline = PAL.ink, rot = 0, alpha = 1) {
  if (alpha <= 0.01 || r <= 0.8) return;
  g.save();
  g.globalAlpha *= clamp(alpha, 0, 1);
  g.translate(x, y);
  g.rotate(rot);

  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI * 0.5 + (i / 10) * TAU;
    const rr = i % 2 === 0 ? r : r * 0.44;
    const px = Math.cos(a) * rr;
    const py = Math.sin(a) * rr;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();

  g.fillStyle = fill;
  g.fill();
  if (outline) {
    g.strokeStyle = outline;
    g.lineWidth = Math.max(1.2, r * 0.18);
    g.lineJoin = 'round';
    g.stroke();
  }

  // Crisp inner white dot highlight
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(-r * 0.18, -r * 0.22, r * 0.16, 0, TAU);
  g.fill();

  g.restore();
}

/**
 * Manga Ben-Day halftone gradient strip clipped cleanly to the current canvas region.
 * Renders crisp tapering comic dots along an edge without per-frame offscreen thrashing.
 */
function drawHalftoneGradient(g, x, y, w, h, color, spacing = 10, maxR = 3.2, dir = 'down', alpha = 0.35) {
  if (alpha <= 0.01 || w <= 2 || h <= 2 || spacing < 4) return;
  const cols = Math.max(1, Math.min(28, Math.ceil(w / spacing)));
  const rows = Math.max(1, Math.min(18, Math.ceil(h / spacing)));
  const stepX = w / cols;
  const stepY = h / rows;

  g.save();
  g.globalAlpha *= clamp(alpha, 0, 1);
  g.fillStyle = color;
  g.beginPath();

  for (let r = 0; r < rows; r++) {
    const v = rows > 1 ? r / (rows - 1) : 0;
    for (let c = 0; c < cols; c++) {
      const u = cols > 1 ? c / (cols - 1) : 0;
      let strength = 1;
      if (dir === 'down') strength = 1 - v;
      else if (dir === 'up') strength = v;
      else if (dir === 'right') strength = 1 - u;
      else if (dir === 'left') strength = u;
      else if (dir === 'radial') {
        const dist = Math.hypot(u - 0.5, v - 0.5) * 1.65;
        strength = clamp(dist, 0, 1);
      }
      const rad = maxR * strength;
      if (rad < 0.65) continue;
      const stagger = (r % 2) * stepX * 0.5;
      const px = x + c * stepX + stagger;
      const py = y + r * stepY;
      if (px > x + w) continue;
      g.moveTo(px + rad, py);
      g.arc(px, py, rad, 0, TAU);
    }
  }
  g.fill();
  g.restore();
}

/**
 * Yutaka Nakamura "Yutapon cube" — faux-3D beveled cel-shaded spinning impact block!
 */
function drawYutaponCube(g, x, y, size, rot, colTop, colLeft, colRight, alpha = 1) {
  if (alpha <= 0.01 || size <= 1) return;
  const s = size;
  const h = s * 0.56;
  const w = s * 0.92;
  const skew = Math.sin(rot * 1.7) * s * 0.2;

  g.save();
  g.globalAlpha *= clamp(alpha, 0, 1);
  g.translate(x, y);
  g.rotate(rot);
  g.lineJoin = 'round';
  g.lineWidth = Math.max(1.2, s * 0.14);
  g.strokeStyle = PAL.ink;

  // Top lit face
  g.beginPath();
  g.moveTo(skew, -s);
  g.lineTo(w, -h * 0.45);
  g.lineTo(skew * 0.2, h * 0.15);
  g.lineTo(-w, -h * 0.45);
  g.closePath();
  g.fillStyle = colTop;
  g.fill();
  g.stroke();

  // Left mid face
  g.beginPath();
  g.moveTo(-w, -h * 0.45);
  g.lineTo(skew * 0.2, h * 0.15);
  g.lineTo(0, s * 0.95);
  g.lineTo(-w * 0.88, h * 0.52);
  g.closePath();
  g.fillStyle = colLeft;
  g.fill();
  g.stroke();

  // Right shadow face
  g.beginPath();
  g.moveTo(w, -h * 0.45);
  g.lineTo(w * 0.88, h * 0.52);
  g.lineTo(0, s * 0.95);
  g.lineTo(skew * 0.2, h * 0.15);
  g.closePath();
  g.fillStyle = colRight;
  g.fill();
  g.stroke();

  // Crisp white anime edge bevel glint
  g.strokeStyle = '#ffffff';
  g.lineWidth = Math.max(0.8, s * 0.08);
  g.beginPath();
  g.moveTo(-w * 0.65, -h * 0.35);
  g.lineTo(skew * 0.2, h * 0.04);
  g.lineTo(w * 0.52, -h * 0.28);
  g.stroke();

  g.restore();
}

/**
 * Hand-inked sumi splatter cluster (crisp opaque blob + satellite flecks).
 */
function drawInkSplatter(g, x, y, radius, color, seed, alpha = 1) {
  if (alpha <= 0.01 || radius <= 1) return;
  g.save();
  g.globalAlpha *= clamp(alpha, 0, 1);
  g.translate(x, y);
  g.fillStyle = color;

  const lobes = 7;
  g.beginPath();
  for (let i = 0; i <= lobes * 2; i++) {
    const a = (i / (lobes * 2)) * TAU;
    const isSpike = i % 2 === 0;
    const h = hash2(seed * 7.3 + i, 3.1);
    const rr = radius * (isSpike ? 0.8 + h * 0.72 : 0.36 + h * 0.24);
    const px = Math.cos(a) * rr;
    const py = Math.sin(a) * rr;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
  g.fill();

  // Detached ink droplets shooting radially outward
  for (let i = 0; i < 5; i++) {
    const a = hash2(seed + i * 4.1, 9.7) * TAU;
    const dist = radius * (1.28 + hash2(i, seed * 2.9) * 1.15);
    const dr = radius * (0.14 + hash2(seed * 5.1, i * 3.3) * 0.16);
    g.beginPath();
    g.arc(Math.cos(a) * dist, Math.sin(a) * dist, Math.max(0.8, dr), 0, TAU);
    g.fill();
  }

  g.restore();
}

/**
 * Translucent cream animation-paper corner overlay with dog-ear fold & faint pencil guides.
 */
function drawGengaCornerSheet(g, x, y, w, h, flipX, flipY, accent, label, t, alpha) {
  if (alpha <= 0.01 || w <= 8 || h <= 8) return;
  g.save();
  g.globalAlpha *= clamp(alpha, 0, 1);
  g.translate(x, y);
  g.scale(flipX, flipY);

  const fold = Math.min(w, h) * 0.22;

  // Main translucent cream genga corner triangle/sheet
  const baseSheetA = g.globalAlpha;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(w, 0);
  g.lineTo(w - fold * 0.65, h * 0.26);
  g.lineTo(w * 0.28, h - fold * 0.55);
  g.lineTo(0, h);
  g.closePath();

  g.fillStyle = PAL.paper;
  g.globalAlpha = baseSheetA * 0.42;
  g.fill();
  g.globalAlpha = baseSheetA;

  g.strokeStyle = accent;
  g.lineWidth = 1.6;
  g.stroke();

  // Faint animator blue/red pencil layout diagonals
  g.strokeStyle = PAL.cyan;
  g.lineWidth = 1.0;
  g.globalAlpha = baseSheetA * 0.55;
  g.beginPath();
  g.moveTo(8, 22);
  g.lineTo(w * 0.72, 22);
  g.moveTo(18, 6);
  g.lineTo(18, h * 0.68);
  g.stroke();
  g.globalAlpha = baseSheetA;

  // Tiny registration `+`
  drawRegMark(g, 18, 22, 6, PAL.redPencil, t * 0.15, 0.8, true);

  // Subtle peg-bar punch dots
  g.fillStyle = PAL.ink;
  g.globalAlpha = baseSheetA * 0.55;
  g.beginPath();
  g.arc(38, 12, 2.4, 0, TAU);
  g.arc(54, 12, 2.4, 0, TAU);
  g.fill();
  g.globalAlpha = baseSheetA;

  // Un-flipped micro cut label
  if (label) {
    g.save();
    g.translate(30, 36);
    g.scale(flipX, flipY);
    g.font = 'bold 10px monospace';
    g.fillStyle = PAL.ink;
    g.globalAlpha *= 0.7;
    g.fillText(label, flipX < 0 ? -36 : 0, 0);
    g.restore();
  }

  g.restore();
}

/**
 * Hand-drawn anime timing-chart arc with perpendicular spacing ticks & keyframe circles.
 */
function drawTimingChart(g, x0, y0, cx, cy, x1, y1, color, activeFrac, alpha) {
  if (alpha <= 0.01) return;
  g.save();
  g.globalAlpha *= clamp(alpha, 0, 1);

  // Dashed rough blue/red pencil guide curve
  g.strokeStyle = color;
  g.lineWidth = 1.5;
  g.setLineDash([5, 5]);
  g.beginPath();
  g.moveTo(x0, y0);
  g.quadraticCurveTo(cx, cy, x1, y1);
  g.stroke();
  g.setLineDash([]);

  // Perpendicular spacing ticks (tighter near keyframes = authentic ease-in/out!)
  const stops = [0.0, 0.09, 0.21, 0.36, 0.5, 0.64, 0.79, 0.91, 1.0];
  for (let i = 0; i < stops.length; i++) {
    const u = stops[i];
    const [px, py] = quadPt(x0, y0, cx, cy, x1, y1, u);
    const [tx, ty] = quadTan(x0, y0, cx, cy, x1, y1, u);
    const nx = -ty;
    const ny = tx;
    const isKey = i === 0 || i === stops.length - 1;
    const isMid = i === 4;
    const tickLen = isKey ? 11 : isMid ? 8.5 : 5;
    const isLit = Math.abs(u - activeFrac) < 0.09;

    g.strokeStyle = isLit ? PAL.gold : isKey ? PAL.magenta : color;
    g.lineWidth = isLit || isKey ? 2.4 : 1.3;
    g.beginPath();
    g.moveTo(px - nx * tickLen, py - ny * tickLen);
    g.lineTo(px + nx * tickLen, py + ny * tickLen);
    g.stroke();

    if (isKey || isMid) {
      g.fillStyle = isLit ? PAL.gold : PAL.paper;
      g.strokeStyle = PAL.ink;
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(px, py, isKey ? 4.2 : 3.2, 0, TAU);
      g.fill();
      g.stroke();
    }
  }

  g.restore();
}

/**
 * Energetic stylized mini-Koma action pose silhouette stamped into each quadrant
 * of the 4-panel manga explosion! (4 Komas fishing across 4 dimensions!)
 */
function drawMiniKomaAction(g, x, y, scale, primaryCol, accentCol, pose, t) {
  if (scale <= 0.05) return;
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);

  const bob = Math.sin(t * 14 + pose * 1.7) * 2.5;
  const lean = pose === 0 ? 0.14 : pose === 1 ? -0.1 : pose === 2 ? 0.08 : -0.16;
  g.translate(0, bob);
  g.rotate(lean);

  // Action speed smear backing arc
  const baseKomaA = g.globalAlpha;
  g.strokeStyle = accentCol;
  g.lineWidth = 3.2;
  g.lineCap = 'round';
  g.globalAlpha = baseKomaA * 0.72;
  g.beginPath();
  g.arc(0, -10, 26, -0.7 + pose * 0.35, 0.9 + pose * 0.35);
  g.stroke();
  g.globalAlpha = baseKomaA;

  // Dynamic billowing scarf
  g.fillStyle = accentCol;
  g.strokeStyle = PAL.ink;
  g.lineWidth = 2.1;
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(-4, -14);
  g.quadraticCurveTo(-22, -18 + Math.sin(t * 18 + pose) * 5, -34, -8);
  g.quadraticCurveTo(-20, -4, -4, -8);
  g.closePath();
  g.fill();
  g.stroke();

  // Chibi Koma head + cat ears silhouette
  g.fillStyle = PAL.paper;
  g.beginPath();
  g.arc(0, -22, 13, 0, TAU);
  g.fill();
  g.stroke();

  // Cat ears
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(s * 5, -31);
    g.lineTo(s * 12, -42);
    g.lineTo(s * 13, -27);
    g.closePath();
    g.fillStyle = PAL.paper;
    g.fill();
    g.stroke();
    g.fillStyle = primaryCol;
    g.beginPath();
    g.moveTo(s * 7, -30);
    g.lineTo(s * 10.5, -37.5);
    g.lineTo(s * 11, -28);
    g.closePath();
    g.fill();
  }

  // Heroic beret / animator headband hint
  g.fillStyle = primaryCol;
  g.beginPath();
  g.ellipse(-2, -33, 12, 4.8, -0.22, 0, TAU);
  g.fill();
  g.stroke();

  // Determined anime eye flashes
  g.fillStyle = PAL.ink;
  g.beginPath();
  g.ellipse(-3, -21, 2.2, 3.0, 0, 0, TAU);
  g.ellipse(5, -21, 2.2, 3.0, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(-3.6, -22.2, 0.9, 0, TAU);
  g.arc(4.4, -22.2, 0.9, 0, TAU);
  g.fill();

  // Body cloak
  g.fillStyle = primaryCol;
  g.beginPath();
  g.moveTo(-10, -10);
  g.lineTo(10, -10);
  g.lineTo(13, 6);
  g.lineTo(-13, 6);
  g.closePath();
  g.fill();
  g.stroke();

  // Dynamic swinging rod + energy tip glint
  const rodAng = -0.65 + pose * 0.22 + Math.sin(t * 16 + pose) * 0.14;
  const rx = 8 + Math.cos(rodAng) * 34;
  const ry = -6 + Math.sin(rodAng) * 34;
  g.strokeStyle = PAL.ink;
  g.lineWidth = 3.6;
  g.beginPath();
  g.moveTo(6, -2);
  g.lineTo(rx, ry);
  g.stroke();
  g.strokeStyle = PAL.gold;
  g.lineWidth = 1.6;
  g.stroke();

  drawKeyframeDiamond(g, rx, ry, 5.2, PAL.gold, PAL.ink, t * 5 + pose, 1);

  g.restore();
}

/**
 * Skewed, thick-inked manga panel caption badge (`01·苇塘`, `02·深海`, `03·星轨`, `04·旧日`).
 */
function drawPanelCaptionBadge(g, x, y, text, color, lightCol, rot = -0.04, scale = 1) {
  if (scale <= 0.05) return;
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(scale, scale);

  const w = 88;
  const h = 26;

  // Punchy manga offset shadow
  g.fillStyle = PAL.ink;
  g.beginPath();
  g.moveTo(-w * 0.5 + 4, -h * 0.5 + 4);
  g.lineTo(w * 0.5 + 8, -h * 0.5 + 4);
  g.lineTo(w * 0.5 + 2, h * 0.5 + 4);
  g.lineTo(-w * 0.5 - 2, h * 0.5 + 4);
  g.closePath();
  g.fill();

  // Skewed cream paper plaque
  g.beginPath();
  g.moveTo(-w * 0.5, -h * 0.5);
  g.lineTo(w * 0.5 + 4, -h * 0.5);
  g.lineTo(w * 0.5 - 2, h * 0.5);
  g.lineTo(-w * 0.5 - 6, h * 0.5);
  g.closePath();
  g.fillStyle = PAL.paper;
  g.fill();
  g.strokeStyle = PAL.ink;
  g.lineWidth = 2.4;
  g.lineJoin = 'round';
  g.stroke();

  // Bold left color bar strip
  g.beginPath();
  g.moveTo(-w * 0.5, -h * 0.5);
  g.lineTo(-w * 0.5 + 11, -h * 0.5);
  g.lineTo(-w * 0.5 + 5, h * 0.5);
  g.lineTo(-w * 0.5 - 6, h * 0.5);
  g.closePath();
  g.fillStyle = color;
  g.fill();

  // Subtle corner accent dot
  g.fillStyle = lightCol;
  g.beginPath();
  g.arc(w * 0.5 - 7, -h * 0.5 + 7, 3, 0, TAU);
  g.fill();

  // Crisp Japanese/Chinese caption text
  g.font = '900 13px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = PAL.ink;
  g.fillText(text, 3, 1);

  g.restore();
}

// ═══════════════════════════════════════════════════════════════════════════
//  4-PANEL MANGA EXPLOSION RENDERER (7pc ULTIMATE)
// ═══════════════════════════════════════════════════════════════════════════

function drawManga4PanelExplosion(g, W, H, progress, t, cutSeed, labelTime) {
  // Smooth entrance slam & snappy exit wipe
  const enterT = clamp(progress / 0.14, 0, 1);
  const exitT = clamp((progress - 0.86) / 0.14, 0, 1);
  const enterEase = easeOutBack(enterT);
  const exitEase = easeInCubic(exitT);
  const env = clamp(Math.min(1, enterT * 1.4) * (1 - exitEase), 0, 1);
  if (env <= 0.01) return;

  // Quantize kinetic micro-jitter to ~12fps ("on-twos" anime impact shake!)
  const fStep = Math.floor(t * 12);
  const jx = (hash2(fStep, cutSeed) - 0.5) * 3.5 * env;
  const jy = (hash2(cutSeed, fStep + 17) - 0.5) * 2.5 * env;

  const pad = 10 + (1 - enterEase) * 24 + exitEase * 44;
  const gutter = 9 + (1 - clamp(enterT, 0, 1)) * 18;
  const topMargin = 26; // Room for top anime peg-bar header!

  // Dynamic angled cross-gutter center
  const cx = W * 0.51 + jx;
  const cy = topMargin + (H - topMargin - pad) * 0.49 + jy;

  // Slanted vertical divider line & slanted horizontal divider line
  const vTilt = -W * 0.055;
  const hTilt = H * 0.035;

  const vxTop = cx - vTilt;
  const vxBot = cx + vTilt;
  const hyLeft = cy - hTilt;
  const hyRight = cy + hTilt;

  const left = pad;
  const right = W - pad;
  const top = topMargin + pad * 0.35;
  const bottom = H - pad;

  const midCross = lineIntersect(vxTop, top, vxBot, bottom, left, hyLeft, right, hyRight);
  const midTop = [vxTop, top];
  const midBot = [vxBot, bottom];
  const midLeft = [left, hyLeft];
  const midRight = [right, hyRight];

  const rawQuads = [
    [[left, top], midTop, midCross, midLeft],       // 0: Top-Left (01·苇塘)
    [midTop, [right, top], midRight, midCross],     // 1: Top-Right (02·深海)
    [midLeft, midCross, midBot, [left, bottom]],    // 2: Bottom-Left (03·星轨)
    [midCross, midRight, [right, bottom], midBot],  // 3: Bottom-Right (04·旧日)
  ];

  const themes = [
    {
      base: PAL.q1Base, light: PAL.q1Light, accent: PAL.gold, tag: PAL.q1Tag,
      washA: 'rgba(43, 182, 115, 0.28)', washB: 'rgba(169, 255, 209, 0.16)',
      speedCol: '#125c39', starFill: PAL.gold, htDir: 'down', pose: 0,
      badgeOff: [0.22, 0.22], catOff: [0.68, 0.62],
    },
    {
      base: PAL.q2Base, light: PAL.q2Light, accent: PAL.cyan, tag: PAL.q2Tag,
      washA: 'rgba(0, 183, 230, 0.28)', washB: 'rgba(155, 242, 255, 0.16)',
      speedCol: '#00517a', starFill: PAL.cyanSoft, htDir: 'left', pose: 1,
      badgeOff: [0.78, 0.22], catOff: [0.32, 0.62],
    },
    {
      base: PAL.q3Base, light: PAL.q3Light, accent: PAL.magenta, tag: PAL.q3Tag,
      washA: 'rgba(124, 77, 255, 0.30)', washB: 'rgba(214, 194, 255, 0.16)',
      speedCol: '#311a8a', starFill: PAL.magentaSoft, htDir: 'right', pose: 2,
      badgeOff: [0.22, 0.78], catOff: [0.68, 0.42],
    },
    {
      base: PAL.q4Base, light: PAL.q4Light, accent: PAL.gold, tag: PAL.q4Tag,
      washA: 'rgba(230, 46, 92, 0.30)', washB: 'rgba(255, 216, 77, 0.18)',
      speedCol: '#700f2c', starFill: PAL.gold, htDir: 'up', pose: 3,
      badgeOff: [0.78, 0.78], catOff: [0.32, 0.42],
    },
  ];

  // Slam-in offset directions pushing each panel from off-screen outward edges
  const slamDirs = [[-1, -1], [1, -1], [-1, 1], [1, 1]];

  g.save();

  // 1. Crisp comic-book white gutter backdrop framing the entire page
  g.globalAlpha = env * 0.88;
  g.fillStyle = PAL.paper;
  g.fillRect(0, 0, W, topMargin + 2);
  g.strokeStyle = PAL.ink;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, topMargin + 2);
  g.lineTo(W, topMargin + 2);
  g.stroke();

  // Top Japanese anime peg-bar margin strip!
  g.globalAlpha = env;
  drawPegBarHoles(g, W * 0.5, topMargin * 0.5, Math.min(200, W * 0.24), 0.92, env, false);

  g.font = 'bold 11px monospace';
  g.textBaseline = 'middle';
  g.fillStyle = PAL.redPencil;
  g.textAlign = 'left';
  g.fillText(`CUT #012 · 作画崩坏`, 16, topMargin * 0.5 + 1);
  g.fillStyle = PAL.indigoDeep;
  g.textAlign = 'right';
  const frameNum = String(Math.floor(labelTime * 24) % 999).padStart(3, '0');
  g.fillText(`KEY·24fps  F:${frameNum}`, W - 16, topMargin * 0.5 + 1);

  // Subtle magenta/cyan page-border framing lines
  g.strokeStyle = PAL.ink;
  g.lineWidth = 4;
  g.strokeRect(2, 2, W - 4, H - 4);

  // 2. Render each of the 4 angled comic panels!
  for (let i = 0; i < 4; i++) {
    const th = themes[i];
    const quad = insetQuad(rawQuads[i], gutter * 0.85);
    const slamLag = clamp((progress - i * 0.025) / 0.14, 0, 1);
    const slamSlide = (1 - easeOutBack(slamLag)) * 54 + exitEase * 68;
    const ox = slamDirs[i][0] * slamSlide;
    const oy = slamDirs[i][1] * slamSlide;

    // Bounding box of panel for gradients & halftones
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [px, py] of quad) {
      if (px < minX) minX = px;
      if (py < minY) minY = py;
      if (px > maxX) maxX = px;
      if (py > maxY) maxY = py;
    }
    const qw = maxX - minX;
    const qh = maxY - minY;
    const qcx = (minX + maxX) * 0.5;
    const qcy = (minY + maxY) * 0.5;

    g.save();
    g.translate(ox, oy);
    g.globalAlpha = env;

    // Thick white comic paper gutter rim behind panel stroke
    tracePoly(g, quad);
    g.strokeStyle = PAL.paper;
    g.lineWidth = gutter * 1.45;
    g.lineJoin = 'miter';
    g.stroke();

    // Clip cleanly inside the angled quadrant
    g.save();
    tracePoly(g, quad);
    g.clip();

    // Translucent vibrant themed color wash (lets live Koma & water shine right through!)
    const grad = g.createLinearGradient(minX, minY, maxX, maxY);
    grad.addColorStop(0, th.washA);
    grad.addColorStop(0.55, th.washB);
    grad.addColorStop(1, th.washA);
    g.fillStyle = grad;
    g.fillRect(minX - 6, minY - 6, qw + 12, qh + 12);

    // Subtle Ben-Day halftone edge shading strip
    drawHalftoneGradient(
      g,
      minX,
      i >= 2 ? maxY - qh * 0.45 : minY,
      qw,
      qh * 0.45,
      th.speedCol,
      11,
      3.1,
      th.htDir,
      0.34
    );

    // Diagonal radial manga speedlines inside each panel!
    const focusX = lerp(minX, maxX, th.catOff[0]);
    const focusY = lerp(minY, maxY, th.catOff[1]);
    g.save();
    g.translate(minX, minY);
    drawSpeedLines(g, qw, qh, {
      cx: focusX - minX,
      cy: focusY - minY,
      innerR: Math.min(qw, qh) * 0.24,
      count: 26,
      color: th.speedCol,
      alpha: 0.34,
      time: t + i * 0.37,
      thickness: 3.1,
    });
    g.restore();

    // Distinct micro motif per quadrant
    g.save();
    if (i === 0) {
      // 01·苇塘 — sweeping emerald katana arc
      drawAnimeSlash(g, focusX, focusY + 12, {
        radius: Math.min(qw, qh) * 0.32,
        angle: -0.45,
        sweep: 1.5,
        thickness: 12,
        progress: (t * 1.4) % 1,
        coreColor: PAL.paper,
        midColor: th.light,
        edgeColor: th.base,
        inkColor: PAL.ink,
      });
    } else if (i === 1) {
      // 02·深海 — pulsing sonar rings
      drawAnimeRipple(g, focusX, focusY + 14, qw * 0.28, qh * 0.14, (t * 0.9) % 1, {
        color: PAL.paper,
        accent: th.base,
        lw: 2.2,
      });
    } else if (i === 2) {
      // 03·星轨 — tilted orbital ellipse & keyframe diamonds
      g.strokeStyle = th.light;
      g.lineWidth = 2.0;
      g.globalAlpha = 0.72 * env;
      g.beginPath();
      g.ellipse(focusX, focusY, qw * 0.3, qh * 0.16, -0.25 + t * 0.2, 0, TAU);
      g.stroke();
      const ox2 = focusX + Math.cos(t * 2.5) * qw * 0.3;
      const oy2 = focusY + Math.sin(t * 2.5) * qh * 0.16;
      drawKeyframeDiamond(g, ox2, oy2, 6, PAL.gold, PAL.ink, t * 4, env);
    } else {
      // 04·旧日 — eldritch crimson-gold diamond eye sigil
      g.strokeStyle = PAL.gold;
      g.lineWidth = 2.0;
      g.globalAlpha = 0.72 * env;
      g.beginPath();
      g.ellipse(focusX, focusY - 8, 30, 13, 0, 0, TAU);
      g.stroke();
      drawKeyframeDiamond(g, focusX, focusY - 8, 9, PAL.gold, PAL.ink, 0, 0.85 * env);
    }
    g.restore();

    // Stylized chibi Koma action silhouette fishing inside each quadrant!
    const miniScale = clamp(Math.min(qw, qh) / 185, 0.62, 1.05);
    drawMiniKomaAction(g, focusX, focusY + 10, miniScale, th.base, th.accent, th.pose, t);

    // Snappy diagonal action ticks hugging panel corners
    g.strokeStyle = PAL.paper;
    g.lineWidth = 2.4;
    g.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      const tx = qcx + (i % 2 === 0 ? -1 : 1) * (qw * 0.34 - k * 14);
      const ty = qcy + (i < 2 ? 1 : -1) * (qh * 0.28 + k * 5);
      g.beginPath();
      g.moveTo(tx - 6, ty - 8);
      g.lineTo(tx + 6, ty + 8);
      g.stroke();
    }

    g.restore(); // end quadrant clip

    // Crisp outer `#1d1a4a` manga panel ink outline
    tracePoly(g, quad);
    g.strokeStyle = PAL.ink;
    g.lineWidth = 4.2;
    g.lineJoin = 'miter';
    g.stroke();

    // Bouncing comic corner star (`★`) perched on each panel edge!
    const starBounce = 0.88 + 0.18 * Math.sin(t * 11 + i * 1.4);
    const sx = i % 2 === 0 ? minX + 18 : maxX - 18;
    const sy = i < 2 ? maxY - 18 : minY + 18;
    drawComicStar(g, sx, sy, 13 * starBounce, th.starFill, PAL.ink, t * 2.2 + i, env);

    // Stylized panel caption tag (`01·苇塘`, `02·深海`, `03·星轨`, `04·旧日`)
    const bx = lerp(minX, maxX, th.badgeOff[0]);
    const by = lerp(minY, maxY, th.badgeOff[1]);
    const badgePop = easeOutBack(clamp((progress - 0.04 - i * 0.03) / 0.16, 0, 1));
    drawPanelCaptionBadge(g, bx, by, th.tag, th.base, th.light, (i % 2 === 0 ? -0.05 : 0.05), badgePop);

    g.restore();
  }

  // 3. Center cross-gutter explosion starburst + chromatic genga registration flash!
  const centerPulse = 0.88 + 0.16 * Math.sin(t * 18);
  const crossR = Math.min(W, H) * 0.13 * centerPulse * enterEase;
  drawStarburst(g, midCross[0], midCross[1], {
    radius: crossR,
    spikes: 14,
    rot: t * 1.9,
    progress: progress < 0.25 ? clamp(progress / 0.25, 0.05, 0.55) : 0.36 + Math.sin(t * 14) * 0.14,
    coreColor: PAL.paper,
    shadeColor: PAL.cyan,
    accentColor: PAL.magenta,
    inkColor: PAL.ink,
  });

  // Rotating animator crosshair + center diamond right on the intersection
  drawRegMark(g, midCross[0], midCross[1], 24 * centerPulse, PAL.redPencil, -t * 1.6, env, true);
  drawKeyframeDiamond(g, midCross[0], midCross[1], 11 * centerPulse, PAL.gold, PAL.ink, t * 3.1, env);

  // Staggered punchy calligraphy SFX stamp popping right above center intersection!
  const sScale = easeOutBack(clamp(progress / 0.16, 0, 1)) * (1 - exitEase) * 1.08;
  const sKey = progress < 0.34 ? 'don' : progress < 0.67 ? 'shu' : 'pon';
  drawKanjiStamp(g, sKey, midCross[0] + jx * 1.6, midCross[1] - 46 + jy * 1.6, {
    scale: Math.max(0.05, sScale * (0.94 + 0.06 * Math.sin(t * 22))),
    rot: (sKey === 'don' ? -0.14 : sKey === 'shu' ? 0.11 : -0.09) + Math.sin(t * 9) * 0.03,
    fill: sKey === 'don' ? PAL.magenta : sKey === 'shu' ? PAL.cyan : PAL.gold,
    fillEnd: sKey === 'don' ? PAL.gold : sKey === 'shu' ? PAL.indigo : PAL.magenta,
    outline: PAL.paper,
    outerOutline: PAL.ink,
    halftone: true,
    alpha: env,
  });

  // Brief high-energy white diagonal flash on initial OP panel slam (strictly stage-confined)
  if (progress < 0.11) {
    const fl = (1 - progress / 0.11) * 0.4;
    g.fillStyle = PAL.paper;
    g.globalAlpha = fl;
    g.fillRect(0, 0, W, H);
  }

  g.restore();
}

// ═══════════════════════════════════════════════════════════════════════════
//  FACTORY & SET VFX RENDERER CONTRACT
// ═══════════════════════════════════════════════════════════════════════════

export function createSetRenderer() {
  let seedCounter = 1200;
  const nextSeed = () => {
    seedCounter += 1.37;
    return seedCounter;
  };

  // Bounded pools
  const motes = [];
  const castBursts = [];
  const biteBursts = [];
  const catchBursts = [];
  const mangaCuts = [];
  const cubes = [];
  const splatters = [];

  // Smooth envelope if driven directly via ctx.rt.mangaPanelActive
  let rtPanelEnv = 0;
  let rtPanelClock = 0;
  let motesInitialized = false;

  function initMotes() {
    if (motesInitialized) return;
    motesInitialized = true;
    for (let i = 0; i < MAX_AMBIENT_MOTES; i++) {
      motes.push({
        xNorm: hash2(i * 4.3, 1.9),
        yNorm: 0.08 + hash2(i * 7.1, 3.7) * 0.82,
        vx: (hash2(i * 2.9, 9.1) - 0.5) * 0.024,
        vy: -0.008 - hash2(i * 5.7, 4.3) * 0.018,
        size: 3.5 + hash2(i * 8.3, 2.1) * 5.0,
        kind: i % 4 === 0 ? 'reg' : i % 4 === 1 ? 'diamond' : i % 4 === 2 ? 'dot' : 'corner',
        col: MOTE_COLORS[i % MOTE_COLORS.length],
        ph: hash2(i * 3.1, 6.7) * TAU,
        rot: hash2(i * 9.7, 1.3) * TAU,
        vrot: (hash2(i, 11.3) - 0.5) * 1.4,
      });
    }
  }

  function spawnCubes(x, y, count, speed = 220, sizeBase = 7.5) {
    const n = Math.min(12, Math.max(1, count));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + (Math.random() - 0.5) * 0.5;
      const spd = speed * (0.55 + Math.random() * 0.75);
      const scheme = i % 3;
      pushBounded(cubes, {
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 70,
        grav: 420,
        size: sizeBase * (0.72 + Math.random() * 0.65),
        rot: Math.random() * TAU,
        vrot: (Math.random() - 0.5) * 12,
        top: scheme === 0 ? PAL.paper : scheme === 1 ? PAL.gold : PAL.cyanSoft,
        left: scheme === 0 ? PAL.cyan : scheme === 1 ? PAL.magenta : PAL.indigoSoft,
        right: scheme === 0 ? PAL.indigoDeep : scheme === 1 ? PAL.indigoDeep : PAL.magentaDeep,
        t: 0,
        life: 0.62 + Math.random() * 0.34,
      }, MAX_CUBES);
    }
  }

  function spawnSplatter(x, y, radius, color) {
    pushBounded(splatters, {
      x, y,
      radius,
      color,
      seed: nextSeed(),
      t: 0,
      life: 0.55 + Math.random() * 0.2,
    }, MAX_SPLATTERS);
  }

  // ─── update ──────────────────────────────────────────────────────────────
  function update(dt, ctx) {
    const d = Math.min(0.05, Math.max(0, Number(dt) || 0));
    initMotes();

    // Advance ambient rainbow ink motes & registration marks
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      m.xNorm += m.vx * d;
      m.yNorm += m.vy * d;
      m.rot += m.vrot * d;
      if (m.xNorm < -0.05) m.xNorm = 1.05;
      if (m.xNorm > 1.05) m.xNorm = -0.05;
      if (m.yNorm < -0.06) {
        m.yNorm = 0.96;
        m.xNorm = hash2(m.ph + d * 100, i * 3.7);
      }
    }

    // Advance burst pools
    for (const pool of [castBursts, biteBursts, catchBursts, mangaCuts, splatters]) {
      for (let i = pool.length - 1; i >= 0; i--) {
        pool[i].t += d;
        const limit = pool[i].dur ?? pool[i].life ?? 0.5;
        if (pool[i].t >= limit) pool.splice(i, 1);
      }
    }

    // Advance Yutapon cubes
    for (let i = cubes.length - 1; i >= 0; i--) {
      const c = cubes[i];
      c.t += d;
      if (c.t >= c.life) {
        cubes.splice(i, 1);
        continue;
      }
      c.vy += c.grav * d;
      c.vx *= 0.985;
      c.x += c.vx * d;
      c.y += c.vy * d;
      c.rot += c.vrot * d;
    }

    // Smooth tracking envelope when driven via ctx.rt.mangaPanelActive
    const activeRt = !!ctx?.rt?.mangaPanelActive;
    if (activeRt) {
      rtPanelEnv = Math.min(1, rtPanelEnv + d * 5.2);
      rtPanelClock += d;
    } else if (rtPanelEnv > 0) {
      rtPanelEnv = Math.max(0, rtPanelEnv - d * 3.6);
      rtPanelClock += d;
      if (rtPanelEnv === 0) rtPanelClock = 0;
    }
  }

  // ─── drawLine ────────────────────────────────────────────────────────────
  function drawLine(g, x0, y0, x1, y1, opts = {}) {
    const { t = 0, tension = 0, phase = 'idle', castFrac = 1 } = opts;
    const dist = Math.hypot(x1 - x0, y1 - y0);
    if (dist < 1) return;

    const isBite = phase === 'bite' || phase === 'biting';
    const ten = clamp(tension, 0, 1);
    const sagFactor = (phase === 'flying' || phase === 'casting' ? 0.08 * (1 - castFrac) : 0.16) * (1 - ten * 0.88);
    // Subtle anime "on-twos" vibration tremor when taut or biting
    const step = Math.floor(t * 14);
    const vibAmp = (isBite ? 5.5 : 0) + ten * 3.8;
    const vibX = (hash2(step, 3.1) - 0.5) * vibAmp;
    const vibY = (hash2(7.7, step) - 0.5) * vibAmp;

    const mx = (x0 + x1) * 0.5 + vibX;
    const my = (y0 + y1) * 0.5 + Math.min(92, dist * sagFactor) + vibY;

    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';

    // 1. Offset red & cyan genga pencil registration double-lines (Spider-Verse feel!)
    const perpX = -(y1 - y0) / dist;
    const perpY = (x1 - x0) / dist;
    const split = 2.0 + ten * 2.4 + (isBite ? 1.8 : 0);

    g.globalAlpha = 0.52;
    g.strokeStyle = PAL.cyan;
    g.lineWidth = 1.35;
    g.beginPath();
    g.moveTo(x0 + perpX * split, y0 + perpY * split);
    g.quadraticCurveTo(mx + perpX * split, my + perpY * split, x1 + perpX * split * 0.5, y1 + perpY * split * 0.5);
    g.stroke();

    g.strokeStyle = PAL.redPencil;
    g.beginPath();
    g.moveTo(x0 - perpX * split, y0 - perpY * split);
    g.quadraticCurveTo(mx - perpX * split, my - perpY * split, x1 - perpX * split * 0.5, y1 - perpY * split * 0.5);
    g.stroke();

    // 2. Bold outer sumi-ink hand-inked line contour
    g.globalAlpha = 1;
    g.strokeStyle = PAL.ink;
    g.lineWidth = 4.8 + ten * 1.4;
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo(mx, my, x1, y1);
    g.stroke();

    // 3. Vibrant chromatic animator brush gradient core (magenta -> indigo -> cyan -> gold)
    const grad = g.createLinearGradient(x0, y0, x1, y1);
    const shift = (t * 0.45) % 1;
    grad.addColorStop(0, PAL.magenta);
    grad.addColorStop(clamp(0.28 + Math.sin(shift * TAU) * 0.12, 0.1, 0.5), PAL.indigo);
    grad.addColorStop(clamp(0.68 + Math.cos(shift * TAU) * 0.12, 0.5, 0.88), PAL.cyan);
    grad.addColorStop(1, PAL.gold);

    g.strokeStyle = grad;
    g.lineWidth = 2.6 + ten * 0.9;
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo(mx, my, x1, y1);
    g.stroke();

    // 4. Thin incandescent golden highlight fleck core on tension/bite
    if (ten > 0.25 || isBite) {
      g.strokeStyle = PAL.goldCore;
      g.lineWidth = 1.0 + ten * 0.6;
      g.globalAlpha = 0.65 + 0.35 * Math.sin(t * 28);
      g.setLineDash([12, 16]);
      g.lineDashOffset = -t * 140;
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo(mx, my, x1, y1);
      g.stroke();
      g.setLineDash([]);
      g.globalAlpha = 1;
    }

    // 5. Drifting animation-pencil timing dots & miniature keyframe diamonds sliding to bobber!
    const beadCount = 5;
    for (let i = 0; i < beadCount; i++) {
      const u = (i / beadCount + t * (isBite ? 1.1 : 0.42)) % 1;
      const [bx, by] = quadPt(x0, y0, mx, my, x1, y1, u);
      const env = Math.sin(u * Math.PI);
      if (i % 2 === 0) {
        drawKeyframeDiamond(
          g,
          bx,
          by,
          (3.2 + ten * 1.4) * (0.65 + env * 0.45),
          i === 0 ? PAL.gold : PAL.cyanSoft,
          PAL.ink,
          t * 3.8 + i,
          0.92 * env + 0.08
        );
      } else {
        g.fillStyle = i === 1 ? PAL.magenta : PAL.paper;
        g.strokeStyle = PAL.ink;
        g.lineWidth = 1.1;
        g.globalAlpha = 0.88 * env + 0.1;
        g.beginPath();
        g.arc(bx, by, 2.3 + ten * 0.8, 0, TAU);
        g.fill();
        g.stroke();
        g.globalAlpha = 1;
      }
    }

    g.restore();
  }

  // ─── drawBobber ──────────────────────────────────────────────────────────
  function drawBobber(g, x, y, opts = {}) {
    const { t = 0, phase = 'wait', waitProgress = 0 } = opts;
    const isBite = phase === 'bite' || phase === 'biting';
    const wp = clamp(waitProgress, 0, 1);
    const pulse = 1 + Math.sin(t * (isBite ? 22 : 5.2)) * (isBite ? 0.18 : 0.06);
    const baseR = (22 + (isBite ? 5 : 0)) * pulse;

    g.save();
    g.translate(x, y);

    // 1. Soft translucent additive aura halo behind bobber sprite
    g.save();
    g.globalCompositeOperation = 'lighter';
    const aura = g.createRadialGradient(0, 0, 2, 0, 0, baseR * 1.45);
    aura.addColorStop(0, isBite ? PAL.gold : PAL.cyanSoft);
    aura.addColorStop(0.5, isBite ? 'rgba(255, 51, 119, 0.35)' : 'rgba(90, 79, 216, 0.25)');
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = aura;
    g.beginPath();
    g.arc(0, 0, baseR * 1.45, 0, TAU);
    g.fill();
    g.restore();

    // 2. Rotating star-bursting genga diamond frame
    g.save();
    g.rotate(t * (isBite ? 2.6 : 0.65));
    const dR = baseR * 1.12;
    // Slight chromatic cyan/magenta ghost diamond offset
    for (const [ox, oy, col, lw, a] of [
      [-1.8, -1.2, PAL.cyan, 1.4, 0.65],
      [1.8, 1.2, PAL.magenta, 1.4, 0.65],
      [0, 0, PAL.ink, 2.2, 0.9],
    ]) {
      g.globalAlpha = a;
      g.strokeStyle = col;
      g.lineWidth = lw;
      g.beginPath();
      g.moveTo(ox, -dR + oy);
      g.lineTo(dR + ox, oy);
      g.lineTo(ox, dR + oy);
      g.lineTo(-dR + ox, oy);
      g.closePath();
      g.stroke();
    }
    // 4 tiny golden diamond anchor studs at corners
    g.globalAlpha = 1;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI * 0.5;
      drawKeyframeDiamond(
        g,
        Math.cos(a) * dR,
        Math.sin(a) * dR,
        isBite ? 4.4 : 3.1,
        i % 2 === 0 ? PAL.gold : PAL.magenta,
        PAL.ink,
        a,
        1
      );
    }
    g.restore();

    // 3. Counter-rotating animation peg-bar reticle ring + cyan/magenta timing ticks
    g.save();
    g.rotate(-t * (isBite ? 2.1 : 0.45));
    g.strokeStyle = PAL.ink;
    g.lineWidth = 2.0;
    g.setLineDash([7, 5]);
    g.beginPath();
    g.arc(0, 0, baseR, 0, TAU);
    g.stroke();
    g.setLineDash([]);

    // 8 radial timing ticks (alternating cyan / magenta / gold!)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const inner = baseR - (i % 2 === 0 ? 4.5 : 2.5);
      const outer = baseR + (i % 2 === 0 ? 5.5 : 3.2);
      g.strokeStyle = i % 2 === 0 ? PAL.cyan : PAL.magenta;
      g.lineWidth = i % 2 === 0 ? 2.2 : 1.5;
      g.beginPath();
      g.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
      g.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
      g.stroke();
    }

    // Miniature oblong peg-bar tabs gripping left/right edges of reticle!
    for (const s of [-1, 1]) {
      g.fillStyle = PAL.paper;
      g.strokeStyle = PAL.ink;
      g.lineWidth = 1.4;
      g.beginPath();
      g.rect(s * (baseR + 1) - (s < 0 ? 6 : 0), -2.8, 6, 5.6);
      g.fill();
      g.stroke();
    }
    g.restore();

    // 4. Waiting exposure progress arc in golden keyframe tint
    if (wp > 0.01 && !isBite) {
      g.strokeStyle = PAL.gold;
      g.lineWidth = 2.8;
      g.lineCap = 'round';
      g.beginPath();
      g.arc(0, 0, baseR - 5, -Math.PI * 0.5, -Math.PI * 0.5 + TAU * wp);
      g.stroke();
    }

    // 5. Bite ignition micro-starburst behind the bobber sprite!
    if (isBite) {
      drawStarburst(g, 0, 0, {
        radius: baseR * 1.18,
        spikes: 10,
        rot: t * 3.8,
        progress: 0.25 + 0.2 * Math.sin(t * 24),
        coreColor: PAL.paper,
        shadeColor: PAL.gold,
        accentColor: PAL.magenta,
        inkColor: PAL.ink,
      });
    }

    g.restore();
    // Return false so the bobber sprite itself renders cleanly inside our frame!
    return false;
  }

  // ─── drawBack ────────────────────────────────────────────────────────────
  function drawBack(g, W, H, ctx = {}) {
    const t = ctx.t ?? 0;
    const tierCount = ctx.tierCount ?? 0;
    const dockX = ctx.dockX ?? W * 0.24;
    const dockY = ctx.dockY ?? H * 0.62;
    const waterY = ctx.waterY ?? H * 0.68;
    const sc = ctx.actorScale ?? 1;

    if (tierCount < 2) return;

    g.save();

    // ── 2pc+: Pastel genga sheet corners, registration marks, ink motes & pencil wind arcs ──
    drawGengaCornerSheet(g, 0, 0, 128, 92, 1, 1, PAL.redPencil, 'G-01', t, 0.85);
    drawGengaCornerSheet(g, W, H, 134, 96, -1, -1, PAL.cyan, 'CUT·12', t, 0.85);

    // Subtle swirling cel-shaded ink-pastel cloud puffs tucked behind Koma
    for (let i = 0; i < 3; i++) {
      const sway = Math.sin(t * 0.9 + i * 2.1) * 10;
      drawCelCloud(g, dockX - 24 * sc + i * 28 * sc + sway, dockY - 4 * sc - i * 8 * sc, (18 + i * 4) * sc, {
        fill: PAL.paper,
        shade: i === 1 ? '#e2dcff' : '#ffe3ee',
        rim: '#ffffff',
        outline: PAL.ink,
        lw: 1.4,
        lobes: 4,
        seed: 120 + i * 3,
        alpha: 0.36,
      });
    }

    // Pencil-sketch red & cyan wind arcs swirling gracefully behind Koma
    g.save();
    g.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const col = i === 0 ? PAL.magenta : i === 1 ? PAL.cyan : PAL.indigo;
      const rArc = (46 + i * 19) * sc;
      const a0 = -2.2 + Math.sin(t * (1.2 + i * 0.3) + i) * 0.4;
      const a1 = a0 + 1.45 + Math.cos(t * 0.8 + i) * 0.25;
      g.strokeStyle = col;
      g.lineWidth = (i === 0 ? 2.2 : 1.5);
      g.globalAlpha = 0.34 + 0.14 * Math.sin(t * 2.4 + i);
      g.beginPath();
      g.arc(dockX, dockY - 30 * sc, rArc, a0, a1);
      g.stroke();
    }
    g.restore();

    // Drifting rainbow ink motes & mini animator registration marks
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      const mx = m.xNorm * W;
      const my = m.yNorm * H;
      const twinkle = 0.36 + 0.34 * Math.sin(t * 2.8 + m.ph);

      if (m.kind === 'reg') {
        drawRegMark(g, mx, my, m.size, m.col, m.rot, twinkle, i % 8 === 0);
      } else if (m.kind === 'diamond') {
        drawKeyframeDiamond(g, mx, my, m.size * 0.7, m.col, PAL.ink, m.rot, twinkle * 0.85);
      } else if (m.kind === 'corner') {
        drawCropCorner(g, mx, my, m.size * 1.4, i % 2 === 0 ? 1 : -1, i % 3 === 0 ? 1 : -1, m.col, 1.5, twinkle);
      } else {
        g.save();
        g.globalAlpha = twinkle * 0.85;
        g.fillStyle = m.col;
        g.beginPath();
        g.arc(mx, my, m.size * 0.48, 0, TAU);
        g.fill();
        g.restore();
      }
    }

    // ── 4pc+: On-twos keyframe motion smear ghosts, timing-sheet ticks & 'genga' highlights ──
    if (tierCount >= 4) {
      const tipX = ctx.mainTip?.x ?? dockX + 56 * sc;
      const tipY = ctx.mainTip?.y ?? dockY - 58 * sc;
      const activeLine = Array.isArray(ctx.lines) && ctx.lines.length > 0 ? ctx.lines[0] : null;
      const bobX = activeLine?.x ?? (activeLine?.xNorm != null ? activeLine.xNorm * W : W * 0.64);
      const bobY = activeLine?.y ?? (activeLine?.yNorm != null ? activeLine.yNorm * H : waterY + 18);

      const arcCx = (tipX + bobX) * 0.5;
      const arcCy = Math.min(tipY, bobY) - 64 * sc;

      // On-twos stepped keyframe tracer frac
      const onTwos = Math.floor(t * 10) / 10;
      const activeFrac = (onTwos * 0.55) % 1;

      // Full animator timing chart across the casting arc!
      drawTimingChart(g, tipX, tipY, arcCx, arcCy, bobX, bobY, PAL.indigo, activeFrac, 0.48);

      // 3 translucent on-twos motion smear ghost arcs trailing along the cast trajectory
      for (let s = 0; s < 3; s++) {
        const lag = (activeFrac - s * 0.08 + 1) % 1;
        const [gx, gy] = quadPt(tipX, tipY, arcCx, arcCy, bobX, bobY, lag);
        const smearA = (0.34 - s * 0.1);
        g.save();
        g.globalAlpha = smearA;
        g.fillStyle = s === 0 ? PAL.gold : s === 1 ? PAL.magenta : PAL.cyan;
        g.strokeStyle = PAL.ink;
        g.lineWidth = 1.1;
        g.beginPath();
        g.ellipse(gx, gy, (16 - s * 3) * sc, (6 - s * 1) * sc, -0.35 + lag * 0.7, 0, TAU);
        g.fill();
        g.stroke();
        g.restore();
      }

      // Sparkling 'genga' pencil registration highlight frame floating near fishing zone!
      const fx = W * 0.62 + Math.sin(t * 0.7) * 26;
      const fy = waterY - 22 * sc + Math.cos(t * 1.1) * 8;
      const fw = 92 * sc;
      const fh = 52 * sc;
      const fAlpha = 0.44 + 0.22 * Math.sin(t * 3.1);

      drawCropCorner(g, fx - fw * 0.5, fy - fh * 0.5, 14 * sc, 1, 1, PAL.magenta, 2, fAlpha);
      drawCropCorner(g, fx + fw * 0.5, fy - fh * 0.5, 14 * sc, -1, 1, PAL.cyan, 2, fAlpha);
      drawCropCorner(g, fx - fw * 0.5, fy + fh * 0.5, 14 * sc, 1, -1, PAL.cyan, 2, fAlpha);
      drawCropCorner(g, fx + fw * 0.5, fy + fh * 0.5, 14 * sc, -1, -1, PAL.magenta, 2, fAlpha);

      g.save();
      g.globalAlpha = fAlpha * 0.9;
      g.font = `bold ${Math.max(9, Math.round(10 * sc))}px monospace`;
      g.fillStyle = PAL.redPencil;
      g.textAlign = 'left';
      g.fillText('GENGA ★', fx - fw * 0.5 + 4, fy - fh * 0.5 - 5);
      g.restore();
    }

    g.restore();
  }

  // ─── drawFront ───────────────────────────────────────────────────────────
  function drawFront(g, W, H, ctx = {}) {
    const t = ctx.t ?? 0;
    const sc = ctx.actorScale ?? 1;

    g.save();

    // 1. Sumi-ink splatters
    for (let i = 0; i < splatters.length; i++) {
      const s = splatters[i];
      const k = clamp(s.t / s.life, 0, 1);
      const pop = k < 0.16 ? easeOutBack(k / 0.16) : 1 + k * 0.18;
      const fade = 1 - easeInCubic(clamp((k - 0.55) / 0.45, 0, 1));
      drawInkSplatter(g, s.x, s.y, s.radius * pop, s.color, s.seed, fade * 0.85);
    }

    // 2. Cast bursts ('shu' + pencil slash + halftone puff)
    for (let i = 0; i < castBursts.length; i++) {
      const b = castBursts[i];
      const k = clamp(b.t / b.dur, 0, 1);
      const x = b.xNorm * W;
      const y = b.yNorm * H;
      const fade = 1 - easeInCubic(clamp((k - 0.65) / 0.35, 0, 1));

      drawAnimeSlash(g, x, y, {
        radius: 56 * sc,
        angle: -0.52,
        sweep: 1.55,
        thickness: 15 * sc,
        progress: k,
        coreColor: PAL.paper,
        midColor: PAL.cyan,
        edgeColor: PAL.magenta,
        inkColor: PAL.ink,
      });

      drawHalftoneGradient(g, x - 34 * sc, y - 24 * sc, 68 * sc, 48 * sc, PAL.indigo, 10, 2.7, 'radial', fade * 0.38);

      const sScale = easeOutBack(clamp(k / 0.22, 0, 1)) * fade * 0.68 * sc;
      drawKanjiStamp(g, 'shu', x + 22 * sc, y - 34 * sc, {
        scale: Math.max(0.01, sScale),
        rot: 0.12,
        fill: PAL.cyan,
        fillEnd: PAL.indigo,
        outline: PAL.paper,
        outerOutline: PAL.ink,
        halftone: true,
        alpha: fade,
      });
    }

    // 3. Bite bursts ('pon' + peg-bar target snap + starburst)
    for (let i = 0; i < biteBursts.length; i++) {
      const b = biteBursts[i];
      const k = clamp(b.t / b.dur, 0, 1);
      const x = b.xNorm * W;
      const y = b.yNorm * H;
      const fade = 1 - easeInCubic(clamp((k - 0.62) / 0.38, 0, 1));

      drawStarburst(g, x, y, {
        radius: 42 * sc,
        spikes: 11,
        rot: b.seed,
        progress: k,
        coreColor: PAL.paper,
        shadeColor: PAL.gold,
        accentColor: PAL.magenta,
        inkColor: PAL.ink,
      });

      drawAnimeRipple(g, x, y + 6, 48 * sc, 15 * sc, k, {
        color: PAL.paper,
        accent: PAL.magenta,
        lw: 2.6,
      });

      const sScale = easeOutBack(clamp(k / 0.2, 0, 1)) * fade * 0.72 * sc;
      drawKanjiStamp(g, 'pon', x, y - 38 * sc, {
        scale: Math.max(0.01, sScale),
        rot: -0.1,
        fill: PAL.gold,
        fillEnd: PAL.magenta,
        outline: PAL.paper,
        outerOutline: PAL.ink,
        halftone: true,
        alpha: fade,
      });
    }

    // 4. Catch bursts ('don' + mega genga ink-slash starburst + halftone + splash crown)
    for (let i = 0; i < catchBursts.length; i++) {
      const b = catchBursts[i];
      const k = clamp(b.t / b.dur, 0, 1);
      const x = b.xNorm * W;
      const y = b.yNorm * H;
      const fade = 1 - easeInCubic(clamp((k - 0.72) / 0.28, 0, 1));

      drawAnimeSplashCrown(g, x, y + 4 * sc, k, {
        width: 72 * sc,
        height: 46 * sc,
        fill: PAL.paper,
        mid: PAL.cyan,
        shade: PAL.indigo,
        outline: PAL.ink,
        seed: b.seed,
      });

      drawAnimeSlash(g, x, y - 8 * sc, {
        radius: 74 * sc,
        angle: b.angle,
        sweep: 1.9,
        thickness: 19 * sc,
        progress: k,
        coreColor: PAL.goldCore,
        midColor: PAL.magenta,
        edgeColor: PAL.indigo,
        inkColor: PAL.ink,
      });

      drawStarburst(g, x, y - 10 * sc, {
        radius: 58 * sc,
        spikes: 15,
        rot: b.seed + k * 0.4,
        progress: k,
        coreColor: PAL.paper,
        shadeColor: PAL.cyanSoft,
        accentColor: PAL.magenta,
        inkColor: PAL.ink,
      });

      drawHalftoneGradient(g, x - 48 * sc, y - 40 * sc, 96 * sc, 72 * sc, PAL.magenta, 11, 3.0, 'radial', fade * 0.34);

      const sScale = easeOutBack(clamp(k / 0.18, 0, 1)) * fade * 0.96 * sc;
      drawKanjiStamp(g, 'don', x, y - 44 * sc, {
        scale: Math.max(0.01, sScale),
        rot: -0.14 + Math.sin(k * 10) * 0.03,
        fill: PAL.magenta,
        fillEnd: PAL.gold,
        outline: PAL.paper,
        outerOutline: PAL.ink,
        halftone: true,
        alpha: fade,
      });
    }

    // 5. Spinning Yutaka Nakamura beveled impact cubes!
    for (let i = 0; i < cubes.length; i++) {
      const c = cubes[i];
      const k = clamp(c.t / c.life, 0, 1);
      const shrink = k > 0.65 ? 1 - easeInCubic((k - 0.65) / 0.35) : 1;
      drawYutaponCube(g, c.x, c.y, c.size * shrink, c.rot, c.top, c.left, c.right, shrink);
    }

    // 6. 7pc ULTIMATE — 【作画崩坏·四格无限分镜】
    if (mangaCuts.length > 0) {
      const latest = mangaCuts[mangaCuts.length - 1];
      drawManga4PanelExplosion(g, W, H, clamp(latest.t / latest.dur, 0, 1), t, latest.seed, latest.t);
    } else if (rtPanelEnv > 0.01) {
      // Smooth continuous drive from ctx.rt.mangaPanelActive (keeps slam-in + living cycle + exit wipe)
      const p = ctx.rt?.mangaPanelActive
        ? (rtPanelClock < 0.48
          ? clamp((rtPanelClock / 0.48) * 0.16, 0.02, 0.16)
          : 0.16 + (((rtPanelClock - 0.48) * 0.34) % 0.68))
        : lerp(1.0, 0.86, rtPanelEnv);
      drawManga4PanelExplosion(g, W, H, p, t, 777, rtPanelClock);
    }

    g.restore();
  }

  // ─── onEvent ─────────────────────────────────────────────────────────────
  function onEvent(eventType, payload = {}, ctx = {}) {
    const W = ctx.W ?? 1280;
    const H = ctx.H ?? 720;
    const sc = ctx.actorScale ?? 1;
    const dockX = ctx.dockX ?? W * 0.24;
    const dockY = ctx.dockY ?? H * 0.62;
    const vfx = ctx.vfx;

    const xNorm = clamp(payload?.xNorm ?? payload?.line?.xNorm ?? 0.62, 0.12, 0.94);
    const yNorm = clamp(payload?.yNorm ?? payload?.line?.yNorm ?? 0.68, 0.2, 0.92);
    const px = xNorm * W;
    const py = yNorm * H;

    if (eventType === 'cast') {
      pushBounded(castBursts, {
        xNorm: clamp(payload?.xNorm ?? (dockX + 54 * sc) / W, 0.1, 0.92),
        yNorm: clamp(payload?.yNorm ?? (dockY - 26 * sc) / H, 0.12, 0.9),
        t: 0,
        dur: 0.52,
        seed: nextSeed(),
      }, MAX_CAST_BURSTS);
      spawnSplatter(dockX + 42 * sc, dockY - 30 * sc, 11 * sc, PAL.ink);
      spawnCubes(dockX + 46 * sc, dockY - 28 * sc, 4, 175, 6.2 * sc);

      vfx?.spawnKira?.(dockX + 52 * sc, dockY - 34 * sc, {
        count: 3, radius: 9 * sc, color: PAL.goldCore, accent: PAL.cyan, spread: 24 * sc, life: 0.48,
      });
      vfx?.spawnParticles?.(dockX + 48 * sc, dockY - 26 * sc, {
        count: 6, kind: 'ink', color: PAL.ink, accent: PAL.magenta, speed: 165, spread: 1.2, dir: -0.35, size: 3.8, life: 0.45,
      });
      return;
    }

    if (eventType === 'bite') {
      pushBounded(biteBursts, {
        xNorm, yNorm,
        t: 0,
        dur: 0.48,
        seed: nextSeed(),
      }, MAX_BITE_BURSTS);
      spawnSplatter(px, py - 4 * sc, 12 * sc, PAL.magenta);
      spawnCubes(px, py - 6 * sc, 5, 210, 6.8 * sc);

      vfx?.addCameraShake?.(3.2);
      vfx?.spawnKira?.(px, py - 10 * sc, {
        count: 4, radius: 10 * sc, color: PAL.paper, accent: PAL.gold, spread: 28 * sc, life: 0.45,
      });
      return;
    }

    if (eventType === 'catch') {
      pushBounded(catchBursts, {
        xNorm, yNorm,
        t: 0,
        dur: 0.72,
        angle: -0.6 + (Math.random() - 0.5) * 0.65,
        seed: nextSeed(),
      }, MAX_CATCH_BURSTS);
      spawnSplatter(px, py - 6 * sc, 17 * sc, PAL.ink);
      spawnSplatter(px + 18 * sc, py - 16 * sc, 10 * sc, PAL.cyan);
      spawnCubes(px, py - 12 * sc, 8, 255, 8.2 * sc);

      vfx?.addCameraShake?.(4.5);
      vfx?.spawnParticles?.(px, py - 10 * sc, {
        count: 8, kind: 'spark', color: PAL.goldCore, accent: PAL.magenta, speed: 245, spread: TAU, grav: 160, size: 4.5, life: 0.52,
      });
      vfx?.spawnKira?.(px, py - 16 * sc, {
        count: 5, radius: 11.5 * sc, color: PAL.paper, accent: PAL.cyan, spread: 34 * sc, life: 0.6,
      });
      return;
    }

    if (eventType === 'manga-4panel') {
      const dur = Math.max(1.2, Number(payload?.duration) || MANGA_DUR);
      pushBounded(mangaCuts, {
        t: 0,
        dur,
        seed: nextSeed(),
      }, MAX_MANGA_CUTS);

      // Dramatic central explosion of Yutapon impact cubes & ink splatters!
      const cx = W * 0.51;
      const cy = H * 0.49;
      spawnCubes(cx, cy, 12, 340, 10.5 * sc);
      spawnSplatter(cx - 28 * sc, cy - 16 * sc, 20 * sc, PAL.ink);
      spawnSplatter(cx + 32 * sc, cy + 14 * sc, 16 * sc, PAL.magenta);
      spawnSplatter(cx, cy - 30 * sc, 14 * sc, PAL.cyan);

      vfx?.addCameraShake?.(9.5);
      vfx?.triggerImpactFrame?.(0.11, 'noir', 0.035);
      vfx?.spawnKira?.(cx, cy, {
        count: 8, radius: 15 * sc, color: PAL.goldCore, accent: PAL.magenta, spread: 88 * sc, life: 0.72,
      });
      vfx?.spawnParticles?.(cx, cy, {
        count: 14, kind: 'spark', color: PAL.paper, accent: PAL.cyan, speed: 340, spread: TAU, grav: 120, size: 5.2, life: 0.62,
      });
    }
  }

  return {
    id: 'set12_sakuga',
    update,
    drawLine,
    drawBobber,
    drawBack,
    drawFront,
    onEvent,
  };
}

export default createSetRenderer;
