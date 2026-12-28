// Set 02: 【锦鲤福神】 (Fortune Koi Shrine) — Sakuga Anime Equipment VFX Renderer
// High-craft cel-shaded Japanese shrine artistry:
//   - Line:   Braided shrine-gold & vermilion shimenawa silk cord + fortune beads + fluttering shide talismans
//   - Bobber: Rotating golden lotus-petal water halo & lucky-coin specular ripples
//   - 2pc+:   Two richly articulated multi-segment Kohaku & Yamabuki Koi spirits gliding on figure-8 paths
//   - 4pc+:   Heroic giant luminous Festival Golden Koi weaving & breaching over the bobber with ribbon wake
//   - 7pc:    【百福聚宝阵】 Grand cel-shaded vermilion Myojin Torii rising from golden mist + koban fountain + ドン!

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
  drawAnimeRipple,
  drawStarburst,
  drawGodRays,
} from '../vfxEngine.js';

// ─── Palette (Kyoto Shrine Vermilion, Imperial Gold & Kohaku Porcelain) ────
const PAL = {
  vermilion: '#ef3d32',
  vermilionDeep: '#b41b24',
  vermilionLit: '#ff8261',
  gold: '#ffd64f',
  goldMid: '#f0a21c',
  goldDeep: '#9e560e',
  goldPale: '#fff9d6',
  ivory: '#fffaf0',
  ivoryShade: '#e8d9c4',
  roofDark: '#1c183d',
  roofMid: '#2f2b5e',
  roofRim: '#7b86cc',
  stoneLit: '#8f92ab',
  stoneShade: '#4f526e',
  lotusPink: '#ff96bc',
  lotusPale: '#ffe6f0',
  shideWhite: '#fffdf7',
  shideShade: '#dfd9ee',
};

// Anatomical koi half-width profile across 11 spine stations (snout -> shoulders -> peduncle)
const KOI_WIDTH_PROFILE = [
  0.26, 0.76, 1.00, 0.94, 0.80, 0.64, 0.48, 0.34, 0.22, 0.14, 0.10,
];

// ─── Coordinate & Math Helpers ─────────────────────────────────────────────

function _resolveWaterY(ctx) {
  const H = ctx?.H || 540;
  const wy = ctx?.waterY;
  if (typeof wy !== 'number' || Number.isNaN(wy)) return H * 0.62;
  return wy <= 1.5 ? wy * H : wy;
}

function _resolveLinePos(line, W, H, waterTop) {
  if (!line) return { x: W * 0.62, y: Math.min(H - 42, waterTop + 54) };
  const x = typeof line.x === 'number'
    ? line.x
    : (typeof line.xNorm === 'number' ? line.xNorm * W : W * 0.62);
  const y = typeof line.y === 'number'
    ? line.y
    : (typeof line.yNorm === 'number' ? line.yNorm * H : Math.min(H - 42, waterTop + 54));
  return { x, y };
}

function _catmullRom(pts, u) {
  const n = pts.length;
  if (n < 2) return pts[0] || { x: 0, y: 0 };
  if (u < 0) {
    // Smooth linear extrapolation behind entry waypoint so koi enters nose-first without bunching
    const dx = pts[1].x - pts[0].x;
    const dy = pts[1].y - pts[0].y;
    const step = u * (n - 1);
    return { x: pts[0].x + dx * step, y: pts[0].y + dy * step };
  }
  if (u > 1) {
    const dx = pts[n - 1].x - pts[n - 2].x;
    const dy = pts[n - 1].y - pts[n - 2].y;
    const step = (u - 1) * (n - 1);
    return { x: pts[n - 1].x + dx * step, y: pts[n - 1].y + dy * step };
  }
  const scaled = u * (n - 1);
  const i = Math.min(n - 2, Math.floor(scaled));
  const f = scaled - i;
  const p0 = pts[Math.max(0, i - 1)];
  const p1 = pts[i];
  const p2 = pts[Math.min(n - 1, i + 1)];
  const p3 = pts[Math.min(n - 1, i + 2)];
  const f2 = f * f;
  const f3 = f2 * f;
  return {
    x: 0.5 * (
      (2 * p1.x) +
      (-p0.x + p2.x) * f +
      (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * f2 +
      (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * f3
    ),
    y: 0.5 * (
      (2 * p1.y) +
      (-p0.y + p2.y) * f +
      (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * f2 +
      (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * f3
    ),
  };
}

/**
 * Samples N points backward along a parametric curve at constant pixel arc-length spacing
 * so articulated koi keep a consistent anatomical silhouette at any aspect ratio or loop speed.
 */
function _sampleConstantArc(curveFn, headParam, count, segLenPx, eps = 0.004) {
  const pts = [];
  let s = headParam;
  pts.push(curveFn(s));
  for (let i = 1; i < count; i++) {
    const pCur = pts[i - 1];
    const pBack = curveFn(s - eps);
    const speed = Math.hypot(pCur.x - pBack.x, pCur.y - pBack.y) / eps;
    const ds = speed > 1e-3 ? clamp(segLenPx / speed, eps * 0.25, 0.45) : 0.03;
    s -= ds;
    pts.push(curveFn(s));
  }
  return pts;
}

function _buildSpineFromSampler(sampleFn, count, swimPhase, waveAmp) {
  const raw = [];
  for (let i = 0; i < count; i++) {
    raw.push(sampleFn(i));
  }

  // First pass: smooth tangents & normals along curve
  const base = [];
  for (let i = 0; i < count; i++) {
    const prev = raw[Math.max(0, i - 1)];
    const next = raw[Math.min(count - 1, i + 1)];
    // Forward direction points from tail toward head (prev - next)
    let dx = prev.x - next.x;
    let dy = prev.y - next.y;
    if (i === 0 && count > 1) {
      dx = raw[0].x - raw[1].x;
      dy = raw[0].y - raw[1].y;
    } else if (i === count - 1 && count > 1) {
      dx = raw[count - 2].x - raw[count - 1].x;
      dy = raw[count - 2].y - raw[count - 1].y;
    }
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;
    const nx = -ty;
    const ny = tx;
    const frac = i / Math.max(1, count - 1);
    const wave = Math.sin(swimPhase - i * 0.68) * waveAmp * Math.pow(frac, 1.35);
    base.push({
      x: raw[i].x + nx * wave,
      y: raw[i].y + ny * wave,
      tx, ty, nx, ny, frac,
    });
  }

  // Second pass: recompute exact normals on wave-displaced spine
  for (let i = 0; i < count; i++) {
    const prev = base[Math.max(0, i - 1)];
    const next = base[Math.min(count - 1, i + 1)];
    let dx = prev.x - next.x;
    let dy = prev.y - next.y;
    if (i === 0 && count > 1) {
      dx = base[0].x - base[1].x;
      dy = base[0].y - base[1].y;
    } else if (i === count - 1 && count > 1) {
      dx = base[count - 2].x - base[count - 1].x;
      dy = base[count - 2].y - base[count - 1].y;
    }
    const len = Math.hypot(dx, dy) || 1;
    base[i].tx = dx / len;
    base[i].ty = dy / len;
    base[i].nx = -base[i].ty;
    base[i].ny = base[i].tx;
  }
  return base;
}

// ─── Bespoke Japanese Shrine Motifs ────────────────────────────────────────

/**
 * Hand-folded Japanese Shinto zigzag paper talisman (紙垂 / shide) fluttering on a vermilion tie.
 */
function _drawShide(g, x, y, scale, swayAngle, alpha = 1) {
  if (scale <= 0.1 || alpha <= 0.01) return;
  const s = scale;
  g.save();
  g.globalAlpha *= alpha;
  g.translate(x, y);
  g.rotate(swayAngle);
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // Upper vermilion silk knot
  g.fillStyle = PAL.vermilion;
  g.strokeStyle = INK;
  g.lineWidth = Math.max(0.8, s * 0.12);
  g.beginPath();
  g.ellipse(0, 0, s * 0.24, s * 0.18, 0, 0, TAU);
  g.fill();
  g.stroke();

  // Four-step crisp origami zigzag paper ribbon
  const f1 = Math.sin(swayAngle * 1.6) * s * 0.12;
  const p = new Path2D();
  p.moveTo(-s * 0.16, s * 0.12);
  p.lineTo(s * 0.18, s * 0.12);
  p.lineTo(s * 0.34 + f1 * 0.3, s * 0.62);
  p.lineTo(s * 0.02 + f1 * 0.5, s * 0.74);
  p.lineTo(s * 0.38 + f1 * 0.8, s * 1.24);
  p.lineTo(s * 0.04 + f1, s * 1.48);
  p.lineTo(s * 0.30 + f1 * 1.2, s * 1.96);
  p.lineTo(-s * 0.16 + f1 * 1.15, s * 1.88);
  p.lineTo(-s * 0.34 + f1 * 0.85, s * 1.36);
  p.lineTo(-s * 0.02 + f1 * 0.6, s * 1.22);
  p.lineTo(-s * 0.36 + f1 * 0.35, s * 0.72);
  p.lineTo(-s * 0.06 + f1 * 0.15, s * 0.56);
  p.closePath();

  g.fillStyle = PAL.shideWhite;
  g.fill(p);

  // Subtle folded paper cel shadows on alternating facets
  g.save();
  g.clip(p);
  g.fillStyle = PAL.shideShade;
  g.beginPath();
  g.moveTo(-s * 0.5, s * 0.62);
  g.lineTo(s * 0.5, s * 0.74);
  g.lineTo(s * 0.5, s * 1.24);
  g.lineTo(-s * 0.5, s * 1.16);
  g.closePath();
  g.fill();

  g.beginPath();
  g.moveTo(-s * 0.5, s * 1.66);
  g.lineTo(s * 0.5, s * 1.72);
  g.lineTo(s * 0.5, s * 2.15);
  g.lineTo(-s * 0.5, s * 2.15);
  g.closePath();
  g.fill();
  g.restore();

  g.strokeStyle = INK;
  g.lineWidth = Math.max(0.95, s * 0.13);
  g.stroke(p);
  g.restore();
}

/**
 * Curved cel-shaded anime lotus petal (for bobber halo, patrol sparkles & torii petals).
 */
function _drawLotusPetal(g, x, y, len, wid, angle, fill = PAL.lotusPale, shade = PAL.lotusPink, alpha = 1) {
  if (len <= 0.5 || alpha <= 0.01) return;
  g.save();
  g.globalAlpha *= alpha;
  g.translate(x, y);
  g.rotate(angle);

  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(len * 0.28, -wid, len * 0.74, -wid * 0.85, len, 0);
  g.bezierCurveTo(len * 0.74, wid * 0.85, len * 0.28, wid, 0, 0);
  g.closePath();

  const grad = g.createLinearGradient(0, 0, len, 0);
  grad.addColorStop(0, fill);
  grad.addColorStop(0.65, fill);
  grad.addColorStop(1, shade);
  g.fillStyle = grad;
  g.fill();

  g.strokeStyle = 'rgba(180, 62, 102, 0.52)';
  g.lineWidth = Math.max(0.75, len * 0.075);
  g.stroke();

  // Delicate center vein
  g.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  g.lineWidth = Math.max(0.65, len * 0.05);
  g.beginPath();
  g.moveTo(len * 0.12, 0);
  g.lineTo(len * 0.82, 0);
  g.stroke();

  g.restore();
}

/**
 * Tumbling cel-shaded Edo Koban oval gold coin (小判) with rim bevel, goza-me striations & glint.
 */
function _drawKobanCoin(g, x, y, radius, rot, flipAngle, alpha = 1) {
  if (radius <= 0.6 || alpha <= 0.01) return;
  const spinCos = Math.cos(flipAngle);
  const wScale = Math.max(0.22, Math.abs(spinCos));
  const rx = radius * 0.72 * wScale;
  const ry = radius * 1.24;
  const rimOff = (spinCos >= 0 ? -1 : 1) * radius * 0.22;

  g.save();
  g.globalAlpha *= alpha;
  g.translate(x, y);
  g.rotate(rot);
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // 3D beveled edge thickness
  g.fillStyle = PAL.goldDeep;
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1.25, radius * 0.19);
  g.beginPath();
  g.ellipse(rimOff, 0, rx, ry, 0, 0, TAU);
  g.fill();
  g.stroke();

  // Main oval gold Koban face
  const grad = g.createLinearGradient(-rx, -ry, rx, ry);
  grad.addColorStop(0, PAL.goldPale);
  grad.addColorStop(0.32, PAL.gold);
  grad.addColorStop(0.78, PAL.goldMid);
  grad.addColorStop(1, '#c87314');
  g.fillStyle = grad;
  g.beginPath();
  g.ellipse(0, 0, rx, ry, 0, 0, TAU);
  g.fill();
  g.stroke();

  // Engraved horizontal goza-me striations & crest marks when coin faces viewer
  if (wScale > 0.36) {
    g.strokeStyle = 'rgba(158, 86, 14, 0.58)';
    g.lineWidth = Math.max(0.7, radius * 0.09);
    for (let i = -2; i <= 2; i++) {
      const sy = i * ry * 0.28;
      const halfSpan = rx * Math.sqrt(Math.max(0.05, 1 - (sy / ry) * (sy / ry))) * 0.76;
      g.beginPath();
      g.moveTo(-halfSpan, sy);
      g.lineTo(halfSpan, sy);
      g.stroke();
    }
    // Top & bottom kiri-mon gold seal stamps
    g.fillStyle = '#c45a14';
    const stampR = Math.max(0.9, radius * 0.16);
    g.beginPath();
    g.ellipse(0, -ry * 0.56, stampR * wScale, stampR, 0, 0, TAU);
    g.ellipse(0, ry * 0.56, stampR * wScale, stampR, 0, 0, TAU);
    g.fill();

    // Diagonal crisp anime specular sheen
    g.strokeStyle = '#ffffff';
    g.lineWidth = Math.max(1.1, radius * 0.17);
    g.globalAlpha *= 0.85;
    g.beginPath();
    g.moveTo(-rx * 0.52, -ry * 0.55);
    g.lineTo(rx * 0.25, -ry * 0.82);
    g.stroke();
  }

  g.restore();
}

/**
 * Tiny four-point diamond shrine sparkle glint.
 */
function _drawDiamondGlint(g, x, y, r, color = PAL.goldPale, stroke = PAL.goldMid, alpha = 1) {
  if (r <= 0.4 || alpha <= 0.01) return;
  const q = r * 0.2;
  g.save();
  g.globalAlpha *= alpha;
  g.translate(x, y);
  g.beginPath();
  g.moveTo(0, -r * 1.25);
  g.quadraticCurveTo(q, -q, r * 0.88, 0);
  g.quadraticCurveTo(q, q, 0, r * 1.25);
  g.quadraticCurveTo(-q, q, -r * 0.88, 0);
  g.quadraticCurveTo(-q, -q, 0, -r * 1.25);
  g.closePath();
  g.fillStyle = color;
  g.fill();
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = Math.max(0.8, r * 0.14);
    g.stroke();
  }
  g.restore();
}

// ─── Articulated Multi-Segment Cel-Shaded Koi Renderer ─────────────────────

/**
 * Draws a richly articulated Nishikigoi along an N-point spine with flowing pectoral/pelvic fins,
 * undulating butterfly ribbon veil tail, curved body contour, calico/gold markings, scales,
 * dorsal crest ribbon, whiskers, and wake luminescence.
 */
function _drawArticulatedKoi(g, spine, opts = {}) {
  if (!spine || spine.length < 6) return;
  const {
    maxHalfW = 14,
    variant = 'kohaku', // 'kohaku' | 'gold' | 'festival'
    swimPhase = 0,
    alpha = 1,
    airborne = 0,       // 0 = underwater spirit, 1 = crisp breaching airborne cel koi
    glow = 0.55,
  } = opts;

  if (alpha <= 0.01) return;
  const N = spine.length;
  const pHead = spine[0];
  const pNeck = spine[1];
  const pShoulder = spine[2];
  const pPelvic = spine[Math.min(N - 2, 5)];
  const pTail = spine[N - 1];

  const halfWidths = [];
  for (let i = 0; i < N; i++) {
    const idxF = (i / (N - 1)) * (KOI_WIDTH_PROFILE.length - 1);
    const lo = Math.floor(idxF);
    const hi = Math.min(KOI_WIDTH_PROFILE.length - 1, lo + 1);
    const frac = idxF - lo;
    halfWidths.push(maxHalfW * lerp(KOI_WIDTH_PROFILE[lo], KOI_WIDTH_PROFILE[hi], frac));
  }

  const baseAlpha = g.globalAlpha * alpha;
  g.save();
  g.globalAlpha = baseAlpha;
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // 1. Soft luminous underwater aura & depth shadow
  if (glow > 0.05) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    const mid = spine[Math.floor(N * 0.35)];
    const auraR = maxHalfW * (variant === 'festival' ? 4.4 : 3.2);
    const rg = g.createRadialGradient(mid.x, mid.y, maxHalfW * 0.3, mid.x, mid.y, auraR);
    if (variant === 'festival') {
      rg.addColorStop(0, 'rgba(255, 245, 185, 0.72)');
      rg.addColorStop(0.42, 'rgba(255, 196, 62, 0.36)');
      rg.addColorStop(0.75, 'rgba(239, 61, 50, 0.16)');
      rg.addColorStop(1, 'rgba(255, 196, 62, 0)');
    } else if (variant === 'gold') {
      rg.addColorStop(0, 'rgba(255, 232, 130, 0.52)');
      rg.addColorStop(0.55, 'rgba(240, 162, 28, 0.22)');
      rg.addColorStop(1, 'rgba(240, 162, 28, 0)');
    } else {
      rg.addColorStop(0, 'rgba(255, 224, 175, 0.44)');
      rg.addColorStop(0.55, 'rgba(239, 90, 79, 0.18)');
      rg.addColorStop(1, 'rgba(239, 90, 79, 0)');
    }
    g.globalAlpha = baseAlpha * glow;
    g.fillStyle = rg;
    g.beginPath();
    g.arc(mid.x, mid.y, auraR, 0, TAU);
    g.fill();
    g.restore();
  }

  // Depth cast shadow when underwater
  if (airborne < 0.85) {
    g.save();
    g.translate(4, 9);
    g.globalAlpha = baseAlpha * (1 - airborne) * 0.16;
    g.fillStyle = '#181442';
    g.beginPath();
    for (let i = 0; i < N; i++) {
      const p = spine[i];
      const hw = halfWidths[i] * 0.92;
      if (i === 0) g.moveTo(p.x + p.nx * hw, p.y + p.ny * hw);
      else g.lineTo(p.x + p.nx * hw, p.y + p.ny * hw);
    }
    for (let i = N - 1; i >= 0; i--) {
      const p = spine[i];
      const hw = halfWidths[i] * 0.92;
      g.lineTo(p.x - p.nx * hw, p.y - p.ny * hw);
    }
    g.closePath();
    g.fill();
    g.restore();
  }

  // Helper to draw paired silky fan fins (pectorals / pelvics)
  const drawFinPair = (anchor, hw, finLen, finSpread, sweepRow, finColor, tipColor) => {
    for (const side of [-1, 1]) {
      const row = Math.sin(swimPhase - sweepRow + (side > 0 ? 0.25 : 0)) * 0.24;
      const bx = anchor.x + anchor.nx * side * hw * 0.72;
      const by = anchor.y + anchor.ny * side * hw * 0.72;
      const outX = anchor.nx * side * Math.cos(row) - anchor.tx * Math.sin(row) * 0.45;
      const outY = anchor.ny * side * Math.cos(row) - anchor.ty * Math.sin(row) * 0.45;
      const backX = -anchor.tx;
      const backY = -anchor.ty;

      const tipX = bx + (outX * finSpread + backX * 0.88) * finLen;
      const tipY = by + (outY * finSpread + backY * 0.88) * finLen;
      const c1x = bx + (outX * finSpread * 1.12 + anchor.tx * 0.18) * finLen * 0.65;
      const c1y = by + (outY * finSpread * 1.12 + anchor.ty * 0.18) * finLen * 0.65;
      const c2x = bx + (outX * finSpread * 0.42 + backX * 1.18) * finLen * 0.72;
      const c2y = by + (outY * finSpread * 0.42 + backY * 1.18) * finLen * 0.72;
      const root2x = bx + backX * finLen * 0.44;
      const root2y = by + backY * finLen * 0.44;

      const finGrad = g.createLinearGradient(bx, by, tipX, tipY);
      finGrad.addColorStop(0, finColor);
      finGrad.addColorStop(1, tipColor);

      g.beginPath();
      g.moveTo(bx, by);
      g.quadraticCurveTo(c1x, c1y, tipX, tipY);
      g.quadraticCurveTo(c2x, c2y, root2x, root2y);
      g.closePath();

      g.fillStyle = finGrad;
      g.globalAlpha = baseAlpha * (0.76 + airborne * 0.18);
      g.fill();

      g.strokeStyle = airborne > 0.4 ? INK : 'rgba(29, 26, 74, 0.46)';
      g.lineWidth = Math.max(0.95, maxHalfW * 0.11);
      g.stroke();

      // Delicate silk fin rays
      g.strokeStyle = 'rgba(255, 250, 224, 0.72)';
      g.lineWidth = Math.max(0.65, maxHalfW * 0.055);
      for (const rf of [0.35, 0.62]) {
        g.beginPath();
        g.moveTo(bx, by);
        g.lineTo(lerp(c1x, tipX, rf), lerp(c1y, tipY, rf));
        g.stroke();
      }
    }
  };

  const finBase = variant === 'kohaku' ? 'rgba(255, 248, 232, 0.9)' : 'rgba(255, 236, 152, 0.92)';
  const finEdge = variant === 'festival'
    ? 'rgba(255, 118, 82, 0.78)'
    : variant === 'gold'
      ? 'rgba(248, 174, 48, 0.68)'
      : 'rgba(255, 168, 138, 0.62)';

  // 2. Flowing pectoral & pelvic fins (drawn beneath body)
  drawFinPair(pShoulder, halfWidths[2], maxHalfW * (variant === 'festival' ? 2.15 : 1.75), 1.05, 0.85, finBase, finEdge);
  drawFinPair(pPelvic, halfWidths[5], maxHalfW * 1.05, 0.82, 1.55, finBase, finEdge);

  // 3. Undulating Translucent Butterfly Veil Tail (bi-lobed silk ribbon tail)
  const tailLen = maxHalfW * (variant === 'festival' ? 3.2 : 2.45);
  const tailSpread = maxHalfW * (variant === 'festival' ? 1.55 : 1.18);
  const tailWave1 = Math.sin(swimPhase - 2.35) * maxHalfW * 0.78;
  const tailWave2 = Math.sin(swimPhase - 3.35) * maxHalfW * 1.12;
  const bx = -pTail.tx;
  const by = -pTail.ty;
  const nx = pTail.nx;
  const ny = pTail.ny;

  const tMidX = pTail.x + bx * tailLen * 0.56 + nx * tailWave1;
  const tMidY = pTail.y + by * tailLen * 0.56 + ny * tailWave1;
  const notchX = pTail.x + bx * tailLen * 0.66 + nx * tailWave2 * 0.65;
  const notchY = pTail.y + by * tailLen * 0.66 + ny * tailWave2 * 0.65;
  const topTipX = pTail.x + bx * tailLen + nx * (tailSpread + tailWave2);
  const topTipY = pTail.y + by * tailLen + ny * (tailSpread + tailWave2);
  const botTipX = pTail.x + bx * tailLen + nx * (-tailSpread + tailWave2);
  const botTipY = pTail.y + by * tailLen + ny * (-tailSpread + tailWave2);

  const tailPath = new Path2D();
  tailPath.moveTo(pTail.x + nx * halfWidths[N - 1], pTail.y + ny * halfWidths[N - 1]);
  tailPath.bezierCurveTo(
    tMidX + nx * tailSpread * 0.82, tMidY + ny * tailSpread * 0.82,
    topTipX - bx * tailLen * 0.16, topTipY - by * tailLen * 0.16,
    topTipX, topTipY
  );
  tailPath.quadraticCurveTo(
    notchX + nx * tailSpread * 0.28, notchY + ny * tailSpread * 0.28,
    notchX, notchY
  );
  tailPath.quadraticCurveTo(
    notchX - nx * tailSpread * 0.28, notchY - ny * tailSpread * 0.28,
    botTipX, botTipY
  );
  tailPath.bezierCurveTo(
    botTipX - bx * tailLen * 0.16, botTipY - by * tailLen * 0.16,
    tMidX - nx * tailSpread * 0.82, tMidY - ny * tailSpread * 0.82,
    pTail.x - nx * halfWidths[N - 1], pTail.y - ny * halfWidths[N - 1]
  );
  tailPath.closePath();

  const tailGrad = g.createLinearGradient(pTail.x, pTail.y, pTail.x + bx * tailLen, pTail.y + by * tailLen);
  if (variant === 'festival') {
    tailGrad.addColorStop(0, PAL.gold);
    tailGrad.addColorStop(0.55, 'rgba(255, 224, 128, 0.88)');
    tailGrad.addColorStop(1, 'rgba(239, 61, 50, 0.72)');
  } else if (variant === 'gold') {
    tailGrad.addColorStop(0, PAL.gold);
    tailGrad.addColorStop(0.65, 'rgba(255, 236, 156, 0.82)');
    tailGrad.addColorStop(1, 'rgba(255, 250, 220, 0.45)');
  } else {
    tailGrad.addColorStop(0, PAL.ivory);
    tailGrad.addColorStop(0.55, 'rgba(255, 232, 212, 0.82)');
    tailGrad.addColorStop(1, 'rgba(239, 90, 79, 0.55)');
  }

  g.globalAlpha = baseAlpha * (0.84 + airborne * 0.14);
  g.fillStyle = tailGrad;
  g.fill(tailPath);
  g.strokeStyle = airborne > 0.4 ? INK : 'rgba(29, 26, 74, 0.48)';
  g.lineWidth = Math.max(1.0, maxHalfW * 0.12);
  g.stroke(tailPath);

  // Flowing iridescent tail veins
  g.strokeStyle = 'rgba(255, 253, 232, 0.78)';
  g.lineWidth = Math.max(0.7, maxHalfW * 0.065);
  for (const sFrac of [-0.72, -0.35, 0.35, 0.72]) {
    const endX = pTail.x + bx * tailLen * (0.82 + Math.abs(sFrac) * 0.12) + nx * (tailSpread * sFrac + tailWave2 * 0.9);
    const endY = pTail.y + by * tailLen * (0.82 + Math.abs(sFrac) * 0.12) + ny * (tailSpread * sFrac + tailWave2 * 0.9);
    g.beginPath();
    g.moveTo(pTail.x, pTail.y);
    g.quadraticCurveTo(tMidX + nx * tailSpread * sFrac * 0.5, tMidY + ny * tailSpread * sFrac * 0.5, endX, endY);
    g.stroke();
  }

  // 4. Curved Multi-Segment Koi Body Silhouette
  const leftPts = [];
  const rightPts = [];
  for (let i = 0; i < N; i++) {
    const p = spine[i];
    const hw = halfWidths[i];
    leftPts.push({ x: p.x + p.nx * hw, y: p.y + p.ny * hw });
    rightPts.push({ x: p.x - p.nx * hw, y: p.y - p.ny * hw });
  }

  const snoutX = pHead.x + pHead.tx * maxHalfW * 0.52;
  const snoutY = pHead.y + pHead.ty * maxHalfW * 0.52;

  const bodyPath = new Path2D();
  bodyPath.moveTo(snoutX, snoutY);
  bodyPath.quadraticCurveTo(
    pHead.x + pHead.tx * maxHalfW * 0.38 + pHead.nx * maxHalfW * 0.58,
    pHead.y + pHead.ty * maxHalfW * 0.38 + pHead.ny * maxHalfW * 0.58,
    leftPts[1].x, leftPts[1].y
  );
  for (let i = 1; i < N - 1; i++) {
    const mx = (leftPts[i].x + leftPts[i + 1].x) * 0.5;
    const my = (leftPts[i].y + leftPts[i + 1].y) * 0.5;
    bodyPath.quadraticCurveTo(leftPts[i].x, leftPts[i].y, mx, my);
  }
  bodyPath.lineTo(leftPts[N - 1].x, leftPts[N - 1].y);
  bodyPath.lineTo(rightPts[N - 1].x, rightPts[N - 1].y);
  for (let i = N - 1; i > 1; i--) {
    const mx = (rightPts[i].x + rightPts[i - 1].x) * 0.5;
    const my = (rightPts[i].y + rightPts[i - 1].y) * 0.5;
    bodyPath.quadraticCurveTo(rightPts[i].x, rightPts[i].y, mx, my);
  }
  bodyPath.quadraticCurveTo(
    pHead.x + pHead.tx * maxHalfW * 0.38 - pHead.nx * maxHalfW * 0.58,
    pHead.y + pHead.ty * maxHalfW * 0.38 - pHead.ny * maxHalfW * 0.58,
    snoutX, snoutY
  );
  bodyPath.closePath();

  // Base body cel fill & markings clipped strictly to the articulated silhouette
  g.globalAlpha = baseAlpha;
  g.save();
  g.clip(bodyPath);

  const bodyGrad = g.createLinearGradient(pHead.x, pHead.y, pTail.x, pTail.y);
  if (variant === 'festival') {
    bodyGrad.addColorStop(0, PAL.goldPale);
    bodyGrad.addColorStop(0.28, PAL.gold);
    bodyGrad.addColorStop(0.75, PAL.goldMid);
    bodyGrad.addColorStop(1, '#d97a12');
  } else if (variant === 'gold') {
    bodyGrad.addColorStop(0, '#fff2a6');
    bodyGrad.addColorStop(0.35, PAL.gold);
    bodyGrad.addColorStop(0.85, PAL.goldMid);
    bodyGrad.addColorStop(1, '#cf7d16');
  } else {
    bodyGrad.addColorStop(0, '#ffffff');
    bodyGrad.addColorStop(0.45, PAL.ivory);
    bodyGrad.addColorStop(1, PAL.ivoryShade);
  }
  g.fillStyle = bodyGrad;
  g.fill(bodyPath);

  // Articulated Kohaku / Festival vermilion calico saddle markings moving WITH the spine!
  if (variant === 'kohaku' || variant === 'festival') {
    const patches = variant === 'festival'
      ? [
          { idx: 1, offN: 0.0, rLen: 1.05, rWid: 0.72, col: PAL.vermilion },
          { idx: 3, offN: 0.32, rLen: 1.55, rWid: 0.88, col: PAL.vermilion },
          { idx: 5, offN: -0.24, rLen: 1.35, rWid: 0.78, col: '#ff5c3a' },
          { idx: 7, offN: 0.14, rLen: 1.05, rWid: 0.65, col: PAL.vermilion },
        ]
      : [
          { idx: 1, offN: 0.08, rLen: 0.92, rWid: 0.66, col: PAL.vermilion },
          { idx: 3, offN: -0.18, rLen: 1.65, rWid: 0.96, col: PAL.vermilion },
          { idx: 6, offN: 0.22, rLen: 1.35, rWid: 0.86, col: '#f24b3d' },
        ];
    for (const pt of patches) {
      const sp = spine[Math.min(N - 1, pt.idx)];
      const hw = halfWidths[Math.min(N - 1, pt.idx)];
      const ang = Math.atan2(sp.ty, sp.tx);
      g.save();
      g.translate(sp.x + sp.nx * hw * pt.offN, sp.y + sp.ny * hw * pt.offN);
      g.rotate(ang);
      g.fillStyle = pt.col;
      g.beginPath();
      g.ellipse(0, 0, hw * pt.rLen, hw * pt.rWid, 0, 0, TAU);
      g.fill();
      g.restore();
    }
  }

  // Soft cel belly/side shading along one flank for round 3D volume
  g.beginPath();
  for (let i = 0; i < N; i++) {
    const p = spine[i];
    const hw = halfWidths[i];
    if (i === 0) g.moveTo(p.x - p.nx * hw * 0.2, p.y - p.ny * hw * 0.2);
    else g.lineTo(p.x - p.nx * hw * 0.2, p.y - p.ny * hw * 0.2);
  }
  for (let i = N - 1; i >= 0; i--) {
    const p = spine[i];
    const hw = halfWidths[i] * 1.15;
    g.lineTo(p.x - p.nx * hw, p.y - p.ny * hw);
  }
  g.closePath();
  g.fillStyle = variant === 'kohaku' ? 'rgba(128, 72, 92, 0.16)' : 'rgba(148, 74, 14, 0.24)';
  g.fill();

  // Glistening curved anime scale highlight arcs along lit shoulder/mid flank
  g.strokeStyle = variant === 'kohaku' ? 'rgba(255, 255, 255, 0.65)' : 'rgba(255, 253, 218, 0.72)';
  g.lineWidth = Math.max(0.85, maxHalfW * 0.085);
  for (let i = 2; i <= Math.min(N - 3, 6); i++) {
    const p = spine[i];
    const hw = halfWidths[i];
    const ang = Math.atan2(p.ty, p.tx);
    for (const row of [-0.36, 0.18]) {
      const sx = p.x + p.nx * hw * row;
      const sy = p.y + p.ny * hw * row;
      g.beginPath();
      g.arc(sx, sy, Math.max(2, hw * 0.32), ang + Math.PI * 0.65, ang + Math.PI * 1.35);
      g.stroke();
    }
  }

  // Crisp upper specular highlight ribbon along lit flank
  g.strokeStyle = 'rgba(255, 255, 245, 0.78)';
  g.lineWidth = Math.max(1.2, maxHalfW * 0.16);
  g.beginPath();
  for (let i = 1; i <= Math.min(N - 3, 6); i++) {
    const p = spine[i];
    const hw = halfWidths[i];
    const hx = p.x + p.nx * hw * 0.42;
    const hy = p.y + p.ny * hw * 0.42;
    if (i === 1) g.moveTo(hx, hy);
    else g.lineTo(hx, hy);
  }
  g.stroke();

  g.restore(); // end body clip

  // Body anime ink outline (bolder when breaching airborne, softly integrated when underwater)
  g.strokeStyle = airborne > 0.35
    ? INK
    : (variant === 'festival' ? 'rgba(130, 52, 22, 0.78)' : 'rgba(42, 34, 88, 0.56)');
  g.lineWidth = Math.max(1.3, maxHalfW * (0.14 + airborne * 0.06));
  g.stroke(bodyPath);

  // 5. Undulating Dorsal Fin Ribbon riding along the spine ridge
  g.beginPath();
  for (let i = 2; i <= Math.min(N - 3, 7); i++) {
    const p = spine[i];
    const sway = Math.sin(swimPhase - i * 0.55) * maxHalfW * 0.34;
    const dx = p.x + p.nx * sway;
    const dy = p.y + p.ny * sway;
    if (i === 2) g.moveTo(dx, dy);
    else g.lineTo(dx, dy);
  }
  g.strokeStyle = variant === 'festival' ? PAL.goldPale : 'rgba(255, 248, 226, 0.88)';
  g.lineWidth = Math.max(1.8, maxHalfW * 0.24);
  g.stroke();
  g.strokeStyle = variant === 'kohaku' ? 'rgba(239, 61, 50, 0.7)' : 'rgba(220, 128, 24, 0.78)';
  g.lineWidth = Math.max(0.9, maxHalfW * 0.1);
  g.stroke();

  // 6. Expressive Head: Delicate Barbels (Whiskers), Glistening Eyes & Shrine Forehead Crest
  // Whiskers
  g.strokeStyle = variant === 'kohaku' ? '#f5c76e' : PAL.goldPale;
  g.lineWidth = Math.max(1.0, maxHalfW * 0.1);
  for (const side of [-1, 1]) {
    const wx0 = pHead.x + pHead.tx * maxHalfW * 0.25 + pHead.nx * side * maxHalfW * 0.26;
    const wy0 = pHead.y + pHead.ty * maxHalfW * 0.25 + pHead.ny * side * maxHalfW * 0.26;
    const curl = Math.sin(swimPhase * 1.4 + side) * maxHalfW * 0.22;
    const wcx = wx0 + (pHead.nx * side * 0.85 + pHead.tx * 0.3) * maxHalfW * 0.75;
    const wcy = wy0 + (pHead.ny * side * 0.85 + pHead.ty * 0.3) * maxHalfW * 0.75;
    const wx1 = wx0 + (pHead.nx * side * 1.05 - pHead.tx * 0.42) * maxHalfW * 0.95 + pHead.nx * curl * 0.4;
    const wy1 = wy0 + (pHead.ny * side * 1.05 - pHead.ty * 0.42) * maxHalfW * 0.95 + pHead.ny * curl * 0.4;
    g.beginPath();
    g.moveTo(wx0, wy0);
    g.quadraticCurveTo(wcx, wcy, wx1, wy1);
    g.stroke();
  }

  // Glistening eyes
  const eyeR = Math.max(1.4, maxHalfW * 0.17);
  for (const side of [-1, 1]) {
    const ex = pNeck.x + pNeck.tx * maxHalfW * 0.12 + pNeck.nx * side * halfWidths[1] * 0.68;
    const ey = pNeck.y + pNeck.ty * maxHalfW * 0.12 + pNeck.ny * side * halfWidths[1] * 0.68;
    g.fillStyle = INK;
    g.beginPath();
    g.arc(ex, ey, eyeR, 0, TAU);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(ex - eyeR * 0.3, ey - eyeR * 0.3, eyeR * 0.42, 0, TAU);
    g.fill();
  }

  // Festival Koi luminous forehead star-crest / Kohaku Tancho dot
  if (variant === 'festival') {
    const cx = pNeck.x + pNeck.tx * maxHalfW * 0.18;
    const cy = pNeck.y + pNeck.ty * maxHalfW * 0.18;
    _drawDiamondGlint(g, cx, cy, maxHalfW * 0.44, '#ffffff', PAL.vermilion, 0.96);
  } else if (variant === 'kohaku') {
    const cx = pNeck.x + pNeck.tx * maxHalfW * 0.15;
    const cy = pNeck.y + pNeck.ty * maxHalfW * 0.15;
    g.fillStyle = PAL.vermilion;
    g.beginPath();
    g.arc(cx, cy, maxHalfW * 0.24, 0, TAU);
    g.fill();
  }

  g.restore();
}

/**
 * Glowing tapered golden water-ribbon wake behind swimming & leaping koi.
 */
function _drawWakeRibbon(g, pts, opts = {}) {
  if (!pts || pts.length < 3) return;
  const {
    maxWidth = 14,
    coreColor = 'rgba(255, 250, 212, 0.78)',
    edgeColor = 'rgba(255, 192, 62, 0.42)',
    accentColor = 'rgba(239, 78, 62, 0.28)',
    alpha = 1,
  } = opts;
  if (alpha <= 0.01) return;

  const buildStrip = (wMul, lateralShift = 0) => {
    const n = pts.length;
    const left = [];
    const right = [];
    for (let i = 0; i < n; i++) {
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(n - 1, i + 1)];
      const dx = prev.x - next.x;
      const dy = prev.y - next.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const u = i / (n - 1); // 0 = head/newest, 1 = tail/oldest
      const taper = Math.pow(1 - u, 1.35) * Math.sin(Math.min(1, u * 5) * Math.PI * 0.5);
      const w = maxWidth * wMul * taper;
      const ox = nx * lateralShift * (1 - u);
      const oy = ny * lateralShift * (1 - u);
      left.push({ x: pts[i].x + ox + nx * w, y: pts[i].y + oy + ny * w });
      right.push({ x: pts[i].x + ox - nx * w, y: pts[i].y + oy - ny * w });
    }
    const p = new Path2D();
    p.moveTo(left[0].x, left[0].y);
    for (let i = 1; i < n; i++) p.lineTo(left[i].x, left[i].y);
    for (let i = n - 1; i >= 0; i--) p.lineTo(right[i].x, right[i].y);
    p.closePath();
    return p;
  };

  g.save();
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha *= alpha;
  g.fillStyle = accentColor;
  g.fill(buildStrip(1.35, 0));
  g.fillStyle = edgeColor;
  g.fill(buildStrip(0.85, 0));
  g.fillStyle = coreColor;
  g.fill(buildStrip(0.38, 0));
  g.restore();
}

// ─── 7-Piece Grand Cel-Shaded Vermilion Myojin Torii Gate ──────────────────

/**
 * Draws an extraordinary hand-crafted cel-shaded Japanese Grand Vermilion Myojin Torii
 * with curved upturned kasagi/shimaki eaves, ornate central gold gakuzuka plaque,
 * tapered pillars with stone kamebara bases, braided golden shimenawa rope,
 * swaying white zigzag shide streamers, sunrise halo, and water reflections.
 */
function _drawGrandMyojinTorii(g, tx, ty, sc, t, riseProgress, alpha) {
  if (alpha <= 0.01 || sc <= 0.1) return;

  const baseAlpha = g.globalAlpha * alpha;
  g.save();
  g.globalAlpha = baseAlpha;
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // Gate proportions (anchored at ground/waterline y = 0, extending upward to y = -182)
  const colSpan = 56;     // half-span between pillar centers at base
  const colTopSpan = 51;  // authentic inward korobi slant
  const colH = 148;
  const nukiY = -114;
  const kasagiBaseY = -148;

  // 1. Radiant Sunrise Halo & Stylized Rotating Sunburst Rays behind the gate
  const haloY = ty - 92 * sc;
  const haloR = 128 * sc * (0.7 + 0.3 * riseProgress);
  g.save();
  g.globalCompositeOperation = 'lighter';
  const sunGrad = g.createRadialGradient(tx, haloY, 8 * sc, tx, haloY, haloR);
  sunGrad.addColorStop(0, `rgba(255, 252, 224, ${0.88 * alpha})`);
  sunGrad.addColorStop(0.32, `rgba(255, 214, 79, ${0.58 * alpha})`);
  sunGrad.addColorStop(0.68, `rgba(239, 98, 56, ${0.24 * alpha})`);
  sunGrad.addColorStop(1, 'rgba(239, 61, 50, 0)');
  g.fillStyle = sunGrad;
  g.beginPath();
  g.arc(tx, haloY, haloR, 0, TAU);
  g.fill();

  // Rotating sacred shrine sunburst spokes behind Torii
  const rayCount = 16;
  for (let i = 0; i < rayCount; i++) {
    const a = (i / rayCount) * TAU + t * 0.22;
    const rIn = 22 * sc;
    const rOut = (118 + (i % 2) * 32) * sc * riseProgress;
    const hw = 0.055;
    g.fillStyle = i % 2 === 0 ? 'rgba(255, 240, 165, 0.26)' : 'rgba(255, 196, 84, 0.16)';
    g.beginPath();
    g.moveTo(tx + Math.cos(a - hw * 0.4) * rIn, haloY + Math.sin(a - hw * 0.4) * rIn);
    g.lineTo(tx + Math.cos(a - hw) * rOut, haloY + Math.sin(a - hw) * rOut);
    g.lineTo(tx + Math.cos(a + hw) * rOut, haloY + Math.sin(a + hw) * rOut);
    g.lineTo(tx + Math.cos(a + hw * 0.4) * rIn, haloY + Math.sin(a + hw * 0.4) * rIn);
    g.closePath();
    g.fill();
  }
  g.restore();

  // 2. Shimmering Water Reflection of the Torii pillars & lintel beneath waterline
  g.save();
  g.translate(tx, ty + 4 * sc);
  g.scale(sc, sc * 0.42);
  g.globalAlpha = baseAlpha * 0.34 * riseProgress;
  for (let r = 0; r < 6; r++) {
    const ry = 8 + r * 14;
    const wave = Math.sin(t * 4.5 + r * 1.4) * (4 + r * 1.2);
    g.fillStyle = r < 4 ? PAL.vermilion : PAL.gold;
    g.beginPath();
    g.ellipse(-colSpan + wave, ry, 10 + r * 0.8, 3.2, 0, 0, TAU);
    g.ellipse(colSpan - wave, ry, 10 + r * 0.8, 3.2, 0, 0, TAU);
    g.fill();
  }
  g.fillStyle = 'rgba(255, 214, 79, 0.55)';
  g.beginPath();
  g.ellipse(Math.sin(t * 3.8) * 6, 46, 54, 7, 0, 0, TAU);
  g.fill();
  g.restore();

  // 3. Back Layer Golden Mist Clouds hugging the base
  const mistLift = (1 - riseProgress) * 18 * sc;
  for (const [mx, my, mr, seed] of [
    [-72, 2, 24, 11],
    [72, 2, 24, 19],
    [0, 6, 28, 27],
  ]) {
    drawCelCloud(g, tx + mx * sc, ty + my * sc + mistLift * 0.3, mr * sc, {
      fill: PAL.goldPale,
      shade: '#f5cb78',
      rim: '#ffffff',
      outline: 'rgba(138, 72, 26, 0.55)',
      lw: 1.5,
      lobes: 5,
      seed,
      alpha: alpha * 0.72,
    });
  }

  // 4. Main Architectural Grand Myojin Torii (clipped cleanly to rise out of waterline!)
  g.save();
  g.beginPath();
  g.rect(tx - 180 * sc, ty - 260 * sc, 360 * sc, 270 * sc);
  g.clip();

  const riseOffset = (1 - riseProgress) * 175 * sc;
  g.translate(tx, ty + riseOffset);
  g.scale(sc, sc);

  // 4a. Tapered Vermilion Pillars (Hashira) with Stone Kamebara Bases & Daiwa Capitals
  for (const side of [-1, 1]) {
    const bx = side * colSpan;
    const txP = side * colTopSpan;
    const wBot = 10.5;
    const wTop = 8.4;

    // Pillar shaft path
    const pillarPath = new Path2D();
    pillarPath.moveTo(bx - wBot, -8);
    pillarPath.quadraticCurveTo(lerp(bx, txP, 0.5) - lerp(wBot, wTop, 0.48), -colH * 0.5, txP - wTop, -colH);
    pillarPath.lineTo(txP + wTop, -colH);
    pillarPath.quadraticCurveTo(lerp(bx, txP, 0.5) + lerp(wBot, wTop, 0.48), -colH * 0.5, bx + wBot, -8);
    pillarPath.closePath();

    drawInkShape(g, pillarPath, {
      fill: PAL.vermilion,
      shade: PAL.vermilionDeep,
      outline: INK,
      lw: 2.3,
      lightX: -0.78,
      lightY: -0.2,
      offset: 5.5,
      rim: PAL.vermilionLit,
    });

    // Cylindrical specular highlight stripe on left lit side of pillar
    g.strokeStyle = 'rgba(255, 190, 152, 0.65)';
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(bx - wBot * 0.45, -18);
    g.lineTo(txP - wTop * 0.45, -colH + 14);
    g.stroke();

    // Black-lacquer lower collar (nemaki) with gold accent band
    const nemakiPath = new Path2D();
    nemakiPath.moveTo(bx - wBot - 2.2, -2);
    nemakiPath.lineTo(bx - wBot - 1.2, -22);
    nemakiPath.lineTo(bx + wBot + 1.2, -22);
    nemakiPath.lineTo(bx + wBot + 2.2, -2);
    nemakiPath.closePath();
    drawInkShape(g, nemakiPath, {
      fill: PAL.roofMid,
      shade: PAL.roofDark,
      outline: INK,
      lw: 2.0,
      lightX: -0.7,
      lightY: -0.3,
      offset: 4,
      rim: PAL.roofRim,
    });

    // Gold decorative collar ring atop nemaki
    g.fillStyle = PAL.gold;
    g.strokeStyle = INK;
    g.lineWidth = 1.6;
    g.beginPath();
    g.roundRect(bx - wBot - 2.4, -25.5, (wBot + 2.4) * 2, 4.5, 2);
    g.fill();
    g.stroke();

    // Stone pedestal base (Kamebara / Daiishi) — beveled curved dome stone
    const stonePath = new Path2D();
    stonePath.moveTo(bx - wBot - 8, 4);
    stonePath.quadraticCurveTo(bx - wBot - 6, -9, bx - wBot - 1, -10);
    stonePath.lineTo(bx + wBot + 1, -10);
    stonePath.quadraticCurveTo(bx + wBot + 6, -9, bx + wBot + 8, 4);
    stonePath.closePath();
    drawInkShape(g, stonePath, {
      fill: PAL.stoneLit,
      shade: PAL.stoneShade,
      outline: INK,
      lw: 2.1,
      lightX: -0.6,
      lightY: -0.7,
      offset: 3.5,
      rim: '#cdd2e8',
    });

    // Dark-lacquer & gold capital ring (Daiwa) right under the upper lintel
    g.fillStyle = PAL.roofDark;
    g.strokeStyle = INK;
    g.lineWidth = 2.0;
    g.beginPath();
    g.roundRect(txP - wTop - 3, -colH - 1, (wTop + 3) * 2, 8.5, 3);
    g.fill();
    g.stroke();
    g.fillStyle = PAL.gold;
    g.fillRect(txP - wTop - 1.5, -colH + 4.5, (wTop + 1.5) * 2, 2.2);
  }

  // 4b. Lower Cross Tie-Beam (Nuki 貫) with gentle upward arch & beveled projections
  const nukiPath = new Path2D();
  nukiPath.moveTo(-78, nukiY - 2);
  nukiPath.quadraticCurveTo(0, nukiY + 5, 78, nukiY - 2);
  nukiPath.lineTo(75, nukiY + 12);
  nukiPath.quadraticCurveTo(0, nukiY + 18, -75, nukiY + 12);
  nukiPath.closePath();

  drawInkShape(g, nukiPath, {
    fill: PAL.vermilion,
    shade: PAL.vermilionDeep,
    outline: INK,
    lw: 2.3,
    lightX: -0.25,
    lightY: -0.9,
    offset: 4.5,
    rim: PAL.vermilionLit,
  });

  // Ornate gold end caps on Nuki beam tips
  for (const side of [-1, 1]) {
    g.fillStyle = PAL.gold;
    g.strokeStyle = INK;
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(side * 71, nukiY - 1.2);
    g.lineTo(side * 78.5, nukiY - 2.2);
    g.lineTo(side * 75.5, nukiY + 12);
    g.lineTo(side * 68.5, nukiY + 12.6);
    g.closePath();
    g.fill();
    g.stroke();

    // Black-lacquer joinery wedges (Kusabi 楔) locking Nuki onto each pillar
    const px = side * lerp(colSpan, colTopSpan, Math.abs(nukiY) / colH);
    g.fillStyle = PAL.roofMid;
    g.strokeStyle = INK;
    g.lineWidth = 1.8;
    g.beginPath();
    g.roundRect(px - 12.5, nukiY - 4.5, 25, 5.5, 2);
    g.fill();
    g.stroke();
    g.fillStyle = PAL.gold;
    g.fillRect(px - 10, nukiY - 3, 20, 1.8);
  }

  // 4c. Soaring Curved Upturned Myojin Upper Lintel: Shimaki (vermilion) + Kasagi (indigo-black roof)
  // Lower curved vermilion Shimaki beam
  const shimakiPath = new Path2D();
  shimakiPath.moveTo(-90, kasagiBaseY - 10);
  shimakiPath.quadraticCurveTo(0, kasagiBaseY + 8, 90, kasagiBaseY - 10);
  shimakiPath.lineTo(84, kasagiBaseY + 1);
  shimakiPath.quadraticCurveTo(0, kasagiBaseY + 17, -84, kasagiBaseY + 1);
  shimakiPath.closePath();

  drawInkShape(g, shimakiPath, {
    fill: PAL.vermilion,
    shade: PAL.vermilionDeep,
    outline: INK,
    lw: 2.3,
    lightX: -0.2,
    lightY: -0.9,
    offset: 4,
    rim: PAL.vermilionLit,
  });

  // Upper soaring upturned black-indigo Kasagi roof cap (signature Myojin curve!)
  const kasagiPath = new Path2D();
  kasagiPath.moveTo(-102, kasagiBaseY - 26);
  kasagiPath.bezierCurveTo(-52, kasagiBaseY - 8, 52, kasagiBaseY - 8, 102, kasagiBaseY - 26);
  kasagiPath.lineTo(92, kasagiBaseY - 9);
  kasagiPath.bezierCurveTo(46, kasagiBaseY + 6, -46, kasagiBaseY + 6, -92, kasagiBaseY - 9);
  kasagiPath.closePath();

  drawInkShape(g, kasagiPath, {
    fill: PAL.roofMid,
    shade: PAL.roofDark,
    outline: INK,
    lw: 2.5,
    lightX: -0.15,
    lightY: -0.95,
    offset: 4.5,
    rim: PAL.roofRim,
  });

  // Crisp glossy sky-blue cel highlight ridge along top of curved Kasagi roof
  g.strokeStyle = 'rgba(180, 194, 255, 0.72)';
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(-92, kasagiBaseY - 21);
  g.bezierCurveTo(-46, kasagiBaseY - 6, 46, kasagiBaseY - 6, 92, kasagiBaseY - 21);
  g.stroke();

  // Golden ornamental shrine trim along Kasagi eaves & upturned wingtips (Kuchi-kanagu)
  g.strokeStyle = PAL.gold;
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(-91, kasagiBaseY - 9.5);
  g.bezierCurveTo(-46, kasagiBaseY + 5, 46, kasagiBaseY + 5, 91, kasagiBaseY - 9.5);
  g.stroke();

  for (const side of [-1, 1]) {
    g.fillStyle = PAL.gold;
    g.strokeStyle = INK;
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(side * 91, kasagiBaseY - 23);
    g.lineTo(side * 104, kasagiBaseY - 27.5);
    g.lineTo(side * 95, kasagiBaseY - 9);
    g.lineTo(side * 86, kasagiBaseY - 10.5);
    g.closePath();
    g.fill();
    g.stroke();
  }

  // Central golden ridge finial ornament crowning the roof
  g.fillStyle = PAL.gold;
  g.strokeStyle = INK;
  g.lineWidth = 1.8;
  g.beginPath();
  g.moveTo(-10, kasagiBaseY - 12);
  g.quadraticCurveTo(0, kasagiBaseY - 22, 10, kasagiBaseY - 12);
  g.closePath();
  g.fill();
  g.stroke();

  // 4d. Central Ornate Gold Name Plaque (Gakuzuka 額束 / Hengaku 扁額) mounted proudly on front!
  const plaquePath = new Path2D();
  plaquePath.moveTo(-14.5, kasagiBaseY + 6);
  plaquePath.lineTo(14.5, kasagiBaseY + 6);
  plaquePath.lineTo(12.2, nukiY + 4);
  plaquePath.lineTo(-12.2, nukiY + 4);
  plaquePath.closePath();

  drawInkShape(g, plaquePath, {
    fill: PAL.gold,
    shade: PAL.goldMid,
    outline: INK,
    lw: 2.2,
    lightX: -0.5,
    lightY: -0.7,
    offset: 3,
    rim: PAL.goldPale,
  });

  // Inner black-indigo lacquer tablet face
  const tabletPath = new Path2D();
  tabletPath.moveTo(-10.2, kasagiBaseY + 10);
  tabletPath.lineTo(10.2, kasagiBaseY + 10);
  tabletPath.lineTo(8.5, nukiY + 0.5);
  tabletPath.lineTo(-8.5, nukiY + 0.5);
  tabletPath.closePath();
  g.fillStyle = PAL.roofDark;
  g.fill(tabletPath);
  g.strokeStyle = PAL.goldDeep;
  g.lineWidth = 1.2;
  g.stroke(tabletPath);

  // Decorative gold corner rivets on the Hengaku frame
  g.fillStyle = PAL.goldPale;
  for (const [rx, ry] of [[-11.8, kasagiBaseY + 8.2], [11.8, kasagiBaseY + 8.2], [-10, nukiY + 2], [10, nukiY + 2]]) {
    g.beginPath();
    g.arc(rx, ry, 1.3, 0, TAU);
    g.fill();
  }

  // Stylized glowing golden shrine seal emblem (auspicious 福 crest) inside tablet
  const cyP = (kasagiBaseY + 10 + nukiY + 0.5) * 0.5;
  g.save();
  g.strokeStyle = PAL.goldPale;
  g.lineWidth = 1.9;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  // Left radical (礻)
  g.moveTo(-4.8, cyP - 8.2); g.lineTo(-4.0, cyP - 6.6);
  g.moveTo(-6.6, cyP - 4.0); g.lineTo(-2.6, cyP - 4.6);
  g.lineTo(-6.2, cyP + 1.6);
  g.moveTo(-4.4, cyP - 2.0); g.lineTo(-4.4, cyP + 8.0);
  g.moveTo(-4.2, cyP - 0.5); g.lineTo(-2.2, cyP + 2.0);
  // Right radical (一 + 口 + 田)
  g.moveTo(0.2, cyP - 7.4); g.lineTo(6.0, cyP - 7.4);
  g.rect(1.0, cyP - 4.5, 4.4, 3.1);
  g.rect(0.4, cyP + 0.8, 5.6, 6.6);
  g.moveTo(3.2, cyP + 0.8); g.lineTo(3.2, cyP + 7.4);
  g.moveTo(0.4, cyP + 4.1); g.lineTo(6.0, cyP + 4.1);
  g.stroke();
  g.restore();

  // 4e. Braided Golden Shimenawa Rope (注連縄) & 5 Swaying White Zigzag Shide Streamers!
  const ropeSpanX = 48;
  const ropeAnchorY = nukiY + 12;
  const ropeSagY = nukiY + 32;

  // Tapered sacred straw rope body (thickest at center, tapering cleanly toward pillar ties)
  const ropePath = new Path2D();
  const ropeSteps = 20;
  const ropeUpper = [];
  const ropeLower = [];
  for (let i = 0; i <= ropeSteps; i++) {
    const u = i / ropeSteps;
    const x = lerp(-ropeSpanX, ropeSpanX, u);
    const windLift = Math.sin(t * 2.8 + u * Math.PI) * 1.6 * Math.sin(u * Math.PI);
    const y = lerp(ropeAnchorY, ropeAnchorY, u) + Math.sin(u * Math.PI) * (ropeSagY - ropeAnchorY) + windLift;
    const thick = 2.6 + Math.pow(Math.sin(u * Math.PI), 0.78) * 6.8;
    ropeUpper.push({ x, y: y - thick * 0.55 });
    ropeLower.push({ x, y: y + thick * 0.55 });
  }
  ropePath.moveTo(ropeUpper[0].x, ropeUpper[0].y);
  for (let i = 1; i <= ropeSteps; i++) ropePath.lineTo(ropeUpper[i].x, ropeUpper[i].y);
  for (let i = ropeSteps; i >= 0; i--) ropePath.lineTo(ropeLower[i].x, ropeLower[i].y);
  ropePath.closePath();

  drawInkShape(g, ropePath, {
    fill: '#f5cc66',
    shade: '#c98620',
    outline: INK,
    lw: 1.9,
    lightX: -0.2,
    lightY: -0.85,
    offset: 3.0,
    rim: PAL.goldPale,
  });

  // Diagonal braided rope twist striations along the shimenawa
  g.strokeStyle = 'rgba(128, 68, 12, 0.72)';
  g.lineWidth = 1.4;
  for (let i = 2; i <= ropeSteps - 2; i += 2) {
    const u0 = ropeUpper[i];
    const l1 = ropeLower[Math.min(ropeSteps, i + 1)];
    g.beginPath();
    g.moveTo(u0.x, u0.y + 1);
    g.lineTo(l1.x, l1.y - 1);
    g.stroke();
  }

  // Twin vermilion silk tying ribbons fastening the shimenawa to each pillar
  for (const side of [-1, 1]) {
    g.fillStyle = PAL.vermilion;
    g.strokeStyle = INK;
    g.lineWidth = 1.5;
    g.beginPath();
    g.roundRect(side * ropeSpanX - 3.5, ropeAnchorY - 4.5, 7, 9, 2.5);
    g.fill();
    g.stroke();
  }

  // Five hanging white zigzag Shide paper streamers swaying naturally in the divine shrine wind!
  const shideStations = [0.16, 0.33, 0.50, 0.67, 0.84];
  for (let i = 0; i < shideStations.length; i++) {
    const u = shideStations[i];
    const idx = Math.round(u * ropeSteps);
    const sx = ropeLower[idx].x;
    const sy = ropeLower[idx].y - 1;
    const isCenter = i === 2;
    const windSway = Math.sin(t * 4.4 + i * 0.92) * 0.24 + Math.cos(t * 2.1 + i) * 0.08 + 0.09;
    _drawShide(g, sx, sy, isCenter ? 13.5 : 10.8, windSway, 1);
  }

  // Two golden straw tassels (Fusa) hanging between the shide
  for (const u of [0.245, 0.755]) {
    const idx = Math.round(u * ropeSteps);
    const fx = ropeLower[idx].x;
    const fy = ropeLower[idx].y;
    const sway = Math.sin(t * 3.8 + u * 8) * 0.16 + 0.05;
    g.save();
    g.translate(fx, fy);
    g.rotate(sway);
    g.fillStyle = '#f2c04e';
    g.strokeStyle = INK;
    g.lineWidth = 1.3;
    g.beginPath();
    g.moveTo(-2.5, 0);
    g.lineTo(2.5, 0);
    g.lineTo(5.5, 16);
    g.quadraticCurveTo(0, 19, -5.5, 16);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  }

  g.restore(); // end Torii waterline clip

  // 5. Foreground Luminous Golden Water Mist & Twin Water-Line Glow Collar
  for (const [mx, my, mr, seed] of [
    [-58, 7, 19, 41],
    [58, 7, 19, 53],
    [-22, 10, 15, 67],
    [24, 9, 16, 73],
  ]) {
    drawCelCloud(g, tx + mx * sc, ty + my * sc, mr * sc, {
      fill: '#ffffff',
      shade: '#ffe599',
      rim: '#ffffff',
      outline: 'rgba(164, 96, 32, 0.45)',
      lw: 1.4,
      lobes: 4,
      seed,
      alpha: alpha * 0.86,
    });
  }

  // Golden water-surface specular ripples radiating from both pillar bases
  const rProg1 = (t * 0.65) % 1;
  const rProg2 = (t * 0.65 + 0.5) % 1;
  drawAnimeRipple(g, tx - colSpan * sc, ty + 3 * sc, 42 * sc, 12 * sc, rProg1, {
    color: PAL.goldPale,
    accent: PAL.gold,
    lw: 2.2,
    doubleRing: false,
  });
  drawAnimeRipple(g, tx + colSpan * sc, ty + 3 * sc, 42 * sc, 12 * sc, rProg2, {
    color: PAL.goldPale,
    accent: PAL.gold,
    lw: 2.2,
    doubleRing: false,
  });

  g.restore();
}

// ═══════════════════════════════════════════════════════════════════════════
//  SET 02 RENDERER FACTORY
// ═══════════════════════════════════════════════════════════════════════════

export function createSetRenderer() {
  // Persistent state for articulated swimming spirits, 4pc patrol & 7pc ultimate
  const state = {
    t: 0,
    ambientRippleCd: 0.4,
    standbyKoiPhase: 0,

    // Ambient floating shrine fortune pollen/petals (bounded pool <= 22)
    motes: Array.from({ length: 18 }, (_, i) => ({
      x: hash2(i * 5.1, 2.3),
      y: hash2(i * 9.7, 7.1),
      vx: -0.014 - hash2(i, 13.7) * 0.018,
      vy: 0.008 + hash2(i, 21.3) * 0.014,
      size: 3.2 + hash2(i * 3.3, 4.1) * 3.6,
      ph: hash2(i, 31.1) * TAU,
      isPetal: i % 3 === 0,
    })),

    // Active 4pc heroic Festival Golden Koi patrol instances (bounded <= 2)
    patrols: [],

    // Active 7pc 【百福聚宝阵】 Torii Shrine Gate sequences (bounded <= 2)
    toriis: [],

    // Tumbling cel-shaded Koban gold coins poured from Torii & epic catches (bounded <= 48)
    kobans: [],

    // Graceful floating lotus petals spawned by Torii & Patrol (bounded <= 32)
    petals: [],
  };

  function _spawnKobans(cx, cy, count, spreadX, upMin, upMax, sc = 1) {
    const n = Math.min(28, count);
    for (let i = 0; i < n; i++) {
      if (state.kobans.length >= 48) state.kobans.shift();
      const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.45;
      const spd = lerp(upMin, upMax, Math.random()) * sc;
      state.kobans.push({
        x: cx + (Math.random() - 0.5) * spreadX * sc,
        y: cy + (Math.random() - 0.5) * 18 * sc,
        vx: Math.cos(ang) * spd * 1.15,
        vy: Math.sin(ang) * spd,
        grav: 440 * sc,
        r: lerp(6.0, 9.4, Math.random()) * clamp(sc, 0.8, 1.25),
        rot: (Math.random() - 0.5) * 1.2,
        vrot: (Math.random() - 0.5) * 6.5,
        flip: Math.random() * TAU,
        vflip: (Math.random() > 0.5 ? 1 : -1) * lerp(9, 15, Math.random()),
        bounced: false,
        t: 0,
        life: lerp(1.15, 1.75, Math.random()),
      });
    }
  }

  function _spawnPetals(cx, cy, count, radiusX, sc = 1) {
    const n = Math.min(18, count);
    for (let i = 0; i < n; i++) {
      if (state.petals.length >= 32) state.petals.shift();
      state.petals.push({
        x: cx + (Math.random() - 0.5) * radiusX * sc,
        y: cy + (Math.random() - 0.5) * 40 * sc,
        vx: lerp(-65, 55, Math.random()) * sc,
        vy: lerp(-75, -18, Math.random()) * sc,
        len: lerp(9, 15, Math.random()) * clamp(sc, 0.78, 1.22),
        wid: lerp(4.2, 6.8, Math.random()) * clamp(sc, 0.78, 1.22),
        rot: Math.random() * TAU,
        vrot: lerp(-3.5, 3.5, Math.random()),
        ph: Math.random() * TAU,
        goldTint: i % 3 === 0,
        t: 0,
        life: lerp(1.2, 2.2, Math.random()),
      });
    }
  }

  /**
   * Builds the 8-waypoint C1-smooth Catmull-Rom spline for the 4pc Heroic Festival Koi patrol
   * (approaches underwater -> coils -> breaches gracefully OVER the bobber -> dives in a golden swirl).
   */
  function _buildPatrolWaypoints(W, H, waterTop, tx, ty, sc) {
    const safeDeepY = clamp(ty + 36 * sc, waterTop + 28, H - 24);
    const leapPeakY = Math.max(waterTop - 74 * sc, ty - 92 * sc);
    return [
      { x: W + 95 * sc, y: safeDeepY + 14 * sc },                      // P0: off-right underwater entry
      { x: lerp(W, tx, 0.45), y: clamp(ty + 52 * sc, waterTop + 30, H - 20) }, // P1: sweeping deep curve
      { x: tx + 86 * sc, y: clamp(ty + 34 * sc, waterTop + 24, H - 22) },      // P2: curving inward
      { x: tx + 44 * sc, y: ty + 6 * sc },                             // P3: breach point right of bobber
      { x: tx - 4 * sc, y: leapPeakY },                                // P4: heroic airborne apex over bobber!
      { x: tx - 56 * sc, y: ty + 8 * sc },                             // P5: blessed re-entry splash left of bobber
      { x: tx - 135 * sc, y: clamp(ty + 46 * sc, waterTop + 28, H - 22) },     // P6: underwater swirl exit
      { x: Math.max(W * 0.24, tx - 230 * sc), y: clamp(ty + 22 * sc, waterTop + 26, H - 26) }, // P7: dissolve into golden depths
    ];
  }

  return {
    id: 'set02_koi',

    // ─── Update Simulation ─────────────────────────────────────────────────
    update(dt, ctx) {
      const simDt = clamp(Number(dt) || 0, 0, 0.05);
      state.t += simDt;
      state.standbyKoiPhase += simDt;

      const W = ctx?.W || 960;
      const H = ctx?.H || 540;
      const waterTop = _resolveWaterY(ctx);
      const sc = clamp(W / 860, 0.68, 1.32);
      const vfx = ctx?.vfx;
      const tierCount = ctx?.tierCount || 0;

      // Ambient golden shrine motes drift when 2pc+
      if (tierCount >= 2) {
        for (const m of state.motes) {
          m.x = (m.x + m.vx * simDt + 1) % 1;
          m.y = (m.y + m.vy * simDt + 1) % 1;
        }
        state.ambientRippleCd -= simDt;
        if (state.ambientRippleCd <= 0 && vfx) {
          state.ambientRippleCd = tierCount >= 4 ? 1.15 : 1.75;
          const phase = state.t * 0.42;
          const kx = W * (0.62 + 0.24 * Math.sin(phase));
          const ky = lerp(waterTop + 24, H - 30, 0.34 + 0.22 * Math.sin(phase * 2));
          vfx.spawnRipple(kx, ky, {
            rx: 28 * sc,
            ry: 9 * sc,
            dur: 0.95,
            color: PAL.goldPale,
            accent: PAL.gold,
            lw: 1.8,
            doubleRing: false,
          });
        }
      }

      // Step 4pc Heroic Festival Koi Patrols
      for (let i = state.patrols.length - 1; i >= 0; i--) {
        const p = state.patrols[i];
        p.t += simDt;
        const u = clamp(p.t / p.dur, 0, 1);

        // Gently track active bobber during early approach before breach
        if (u < 0.36 && ctx?.lines?.[0] && ctx.lines[0].phase !== 'idle') {
          const lp = _resolveLinePos(ctx.lines[0], W, H, waterTop);
          p.tx = lerp(p.tx, lp.x, clamp(simDt * 5, 0, 1));
          p.ty = lerp(p.ty, lp.y, clamp(simDt * 5, 0, 1));
        }

        const wpts = _buildPatrolWaypoints(W, H, waterTop, p.tx, p.ty, sc);
        const headPos = _catmullRom(wpts, u);

        // Record ribbon trail history
        p.trail.unshift({ x: headPos.x, y: headPos.y, u });
        if (p.trail.length > 26) p.trail.length = 26;

        // Beat 1: Breach water surface into airborne leap!
        if (!p.breached && u >= 0.42) {
          p.breached = true;
          if (vfx) {
            vfx.spawnWaterSplash(p.tx + 42 * sc, p.ty + 4 * sc, {
              scale: 1.05 * sc,
              tier: 2,
              color: PAL.gold,
              foamColor: PAL.goldPale,
              droplets: 12,
              mist: true,
            });
            vfx.spawnRipple(p.tx, p.ty + 2, {
              rx: 64 * sc,
              ry: 21 * sc,
              dur: 0.95,
              color: PAL.goldPale,
              accent: PAL.vermilion,
              lw: 2.8,
              doubleRing: true,
            });
          }
          _spawnPetals(p.tx + 20 * sc, p.ty - 14 * sc, 7, 50, sc);
        }

        // Beat 2: Leap Apex sparkle flourish right above bobber!
        if (!p.apexFired && u >= 0.58) {
          p.apexFired = true;
          if (vfx) {
            vfx.spawnKira(p.tx, headPos.y, {
              count: 5,
              radius: 13 * sc,
              color: PAL.goldPale,
              accent: PAL.vermilion,
              spread: 42 * sc,
              life: 0.68,
            });
            vfx.spawnParticles(p.tx, headPos.y, {
              count: 12,
              kind: 'spark',
              color: PAL.goldPale,
              accent: PAL.gold,
              speed: 175 * sc,
              spread: TAU,
              grav: 140,
              size: 4.5,
              life: 0.55,
            });
          }
          _spawnPetals(p.tx, headPos.y, 6, 48, sc);
        }

        // Beat 3: Blessed Dive Splash & Forced Bite impact!
        if (!p.dived && u >= 0.72) {
          p.dived = true;
          if (vfx) {
            vfx.spawnWaterSplash(p.tx - 54 * sc, p.ty + 6 * sc, {
              scale: 0.98 * sc,
              tier: 2,
              color: PAL.goldMid,
              foamColor: PAL.goldPale,
              droplets: 10,
              mist: true,
            });
            vfx.spawnRipple(p.tx, p.ty + 3, {
              rx: 76 * sc,
              ry: 24 * sc,
              dur: 1.05,
              color: '#ffffff',
              accent: PAL.gold,
              lw: 3.0,
              doubleRing: true,
            });
          }
        }

        if (p.t >= p.dur) {
          state.patrols.splice(i, 1);
        }
      }

      // Step 7pc 【百福聚宝阵】 Torii Shrine Ultimates
      for (let i = state.toriis.length - 1; i >= 0; i--) {
        const tr = state.toriis[i];
        tr.t += simDt;
        const tx = tr.xNorm * W;
        const ty = Math.min(H - 54, waterTop + 34 * sc);
        const gateSc = clamp(Math.min(sc * 1.05, (ty - 42) / 188), 0.58, 1.24);

        // Beat 1: Initial water mist summon ripples
        if (!tr.summonRipple) {
          tr.summonRipple = true;
          if (vfx) {
            vfx.spawnRipple(tx, ty + 4, {
              rx: 125 * gateSc,
              ry: 34 * gateSc,
              dur: 1.15,
              color: PAL.goldPale,
              accent: PAL.gold,
              lw: 3.4,
              doubleRing: true,
            });
          }
        }

        // Beat 2: Climax Lock-In Impact Frame + Calligraphy ドン! + Pillar Splashes
        if (!tr.climaxFired && tr.t >= 0.54) {
          tr.climaxFired = true;
          if (vfx) {
            vfx.triggerImpactFrame(0.11, 'gold', 0.036);
            vfx.addCameraShake(9.5);
            vfx.spawnKanji('don', clamp(tx + 96 * gateSc, 110, W - 92), Math.max(58, ty - 148 * gateSc), {
              scale: 1.04 * gateSc,
              rot: -0.11,
              fill: '#fff5a6',
              fillEnd: PAL.vermilion,
              outline: '#ffffff',
              outerOutline: INK,
              halftone: true,
              life: 1.38,
            });
            for (const side of [-1, 1]) {
              vfx.spawnWaterSplash(tx + side * 56 * gateSc, ty + 4 * gateSc, {
                scale: 1.05 * gateSc,
                tier: 2,
                color: PAL.gold,
                foamColor: PAL.goldPale,
                droplets: 10,
                mist: true,
              });
            }
            vfx.spawnKira(tx, ty - 132 * gateSc, {
              count: 6,
              radius: 15 * gateSc,
              color: PAL.goldPale,
              accent: PAL.vermilion,
              spread: 86 * gateSc,
              life: 0.85,
            });
          }
          _spawnKobans(tx, ty - 72 * gateSc, 16, 62, 210, 340, gateSc);
          _spawnPetals(tx, ty - 110 * gateSc, 14, 150, gateSc);
        }

        // Beat 3: Continuous Koban Coin Fountain & Petal Cascade pouring through archway
        if (tr.t >= 0.62 && tr.t <= 2.15) {
          tr.fountainCd -= simDt;
          if (tr.fountainCd <= 0) {
            tr.fountainCd = 0.22;
            _spawnKobans(tx, ty - 78 * gateSc, 5, 58, 175, 315, gateSc);
            if (vfx) {
              vfx.spawnParticles(tx + (Math.random() - 0.5) * 60 * gateSc, ty - 85 * gateSc, {
                count: 5,
                kind: 'spark',
                color: PAL.goldPale,
                accent: PAL.gold,
                speed: 190 * gateSc,
                spread: 1.8,
                dir: -Math.PI * 0.5,
                grav: 240,
                size: 4.5,
                life: 0.62,
              });
            }
          }
          tr.petalCd -= simDt;
          if (tr.petalCd <= 0) {
            tr.petalCd = 0.28;
            _spawnPetals(tx, ty - 105 * gateSc, 4, 160, gateSc);
          }
        }

        if (tr.t >= tr.dur) {
          state.toriis.splice(i, 1);
        }
      }

      // Step Tumbling Cel-Shaded Koban Gold Coins (with playful water surface bounce!)
      for (let i = state.kobans.length - 1; i >= 0; i--) {
        const c = state.kobans[i];
        c.t += simDt;
        c.vy += c.grav * simDt;
        c.x += c.vx * simDt;
        c.y += c.vy * simDt;
        c.rot += c.vrot * simDt;
        c.flip += c.vflip * simDt;

        // Playful water-surface bounce with golden ripple!
        const surfaceY = waterTop + 28 * sc + (i % 5) * 10;
        if (!c.bounced && c.vy > 0 && c.y >= surfaceY) {
          c.bounced = true;
          c.y = surfaceY;
          c.vy = -c.vy * 0.44;
          c.vx *= 0.78;
          if (vfx && i % 3 === 0) {
            vfx.spawnRipple(c.x, surfaceY, {
              rx: 22 * sc,
              ry: 7 * sc,
              dur: 0.55,
              color: PAL.goldPale,
              accent: PAL.gold,
              lw: 1.6,
              doubleRing: false,
            });
          }
        }

        if (c.t >= c.life) {
          state.kobans.splice(i, 1);
        }
      }

      // Step Drifting Lotus Petals
      for (let i = state.petals.length - 1; i >= 0; i--) {
        const pt = state.petals[i];
        pt.t += simDt;
        pt.vx *= Math.pow(0.972, simDt * 60);
        pt.vy = pt.vy * Math.pow(0.96, simDt * 60) + 34 * simDt;
        pt.x += (pt.vx + Math.sin(pt.t * 4.6 + pt.ph) * 28) * simDt;
        pt.y += pt.vy * simDt;
        pt.rot += pt.vrot * simDt;
        if (pt.t >= pt.life) {
          state.petals.splice(i, 1);
        }
      }
    },

    // ─── Custom Fishing Line Shader (Shimenawa Silk Cord + Beads + Shide) ──
    drawLine(g, x0, y0, x1, y1, opts = {}) {
      const {
        t = state.t,
        tension: rawTension,
        phase = 'waiting',
        slot = 0,
        castFrac = 1,
      } = opts;

      const tension = typeof rawTension === 'number'
        ? clamp(rawTension, 0, 1)
        : (phase === 'biting' ? 0.92 : phase === 'casting' ? 0.42 : 0.16);

      const dist = Math.hypot(x1 - x0, y1 - y0);
      if (dist < 2) return;

      // Quadratic catenary spline control point (taut & vibrating on bite, airy whip on cast)
      const whip = phase === 'casting' ? -Math.sin(clamp(castFrac, 0, 1) * Math.PI) * 34 : 0;
      const sag = lerp(28, 3.5, tension) + whip;
      const windSway = Math.sin(t * 2.6 + slot * 1.7) * lerp(5.5, 0.8, tension);
      const cx = (x0 + x1) * 0.5 + windSway;
      const cy = Math.max(y0, y1) * 0.32 + (y0 + y1) * 0.34 + sag;

      const evalCurve = (u) => {
        const inv = 1 - u;
        let px = inv * inv * x0 + 2 * inv * u * cx + u * u * x1;
        let py = inv * inv * y0 + 2 * inv * u * cy + u * u * y1;
        // High-frequency sacred tension tremor during bite struggle
        if (tension > 0.55) {
          const vib = Math.sin(t * 58 + u * 22) * 2.1 * (tension - 0.4) * Math.sin(u * Math.PI);
          py += vib;
        }
        return { x: px, y: py };
      };

      // Pre-sample spine points + normals for braided silk-cord helix
      const SEGS = 28;
      const pts = [];
      for (let i = 0; i <= SEGS; i++) {
        pts.push(evalCurve(i / SEGS));
      }

      const normals = [];
      for (let i = 0; i <= SEGS; i++) {
        const pPrev = pts[Math.max(0, i - 1)];
        const pNext = pts[Math.min(SEGS, i + 1)];
        const dx = pNext.x - pPrev.x;
        const dy = pNext.y - pPrev.y;
        const l = Math.hypot(dx, dy) || 1;
        normals.push({ nx: -dy / l, ny: dx / l });
      }

      g.save();
      g.lineCap = 'round';
      g.lineJoin = 'round';

      // 1. Soft additive sacred shrine-gold atmospheric halo along the cord
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = phase === 'biting' ? PAL.vermilionLit : PAL.gold;
      g.globalAlpha = 0.28 + tension * 0.22;
      g.lineWidth = 6.8 + tension * 2.4;
      g.beginPath();
      g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i <= SEGS; i++) g.lineTo(pts[i].x, pts[i].y);
      g.stroke();
      g.restore();

      // 2. Braided Dual-Strand Shimenawa Silk Cord (Gold & Shrine Vermilion intertwined!)
      const braidFreq = Math.max(12, dist * 0.12);
      const braidAmp = lerp(2.2, 1.35, tension);
      const scroll = t * (phase === 'biting' ? 14 : 3.4);

      const strandA = [];
      const strandB = [];
      for (let i = 0; i <= SEGS; i++) {
        const u = i / SEGS;
        const env = Math.sin(u * Math.PI);
        const wave = Math.sin(u * braidFreq - scroll) * braidAmp * (0.35 + 0.65 * env);
        const n = normals[i];
        strandA.push({ x: pts[i].x + n.nx * wave, y: pts[i].y + n.ny * wave });
        strandB.push({ x: pts[i].x - n.nx * wave, y: pts[i].y - n.ny * wave });
      }

      // Dark anime ink silhouette backing so cord reads crisply against any sky or water
      g.strokeStyle = 'rgba(29, 26, 74, 0.72)';
      g.lineWidth = 4.6;
      g.beginPath();
      g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i <= SEGS; i++) g.lineTo(pts[i].x, pts[i].y);
      g.stroke();

      // True over-under Kumihimo braided weave: gold & vermilion strands alternate depth per half-twist!
      for (let i = 0; i < SEGS; i++) {
        const uMid = (i + 0.5) / SEGS;
        const goldOnTop = Math.cos(uMid * braidFreq - scroll) >= 0;
        const backArr = goldOnTop ? strandB : strandA;
        const frontArr = goldOnTop ? strandA : strandB;
        const backCol = goldOnTop ? PAL.vermilion : PAL.gold;
        const frontCol = goldOnTop ? PAL.gold : PAL.vermilion;

        // Under-strand
        g.strokeStyle = backCol;
        g.lineWidth = goldOnTop ? 2.1 : 2.3;
        g.beginPath();
        g.moveTo(backArr[i].x, backArr[i].y);
        g.lineTo(backArr[i + 1].x, backArr[i + 1].y);
        g.stroke();

        // Over-strand
        g.strokeStyle = frontCol;
        g.lineWidth = goldOnTop ? 2.4 : 2.2;
        g.beginPath();
        g.moveTo(frontArr[i].x, frontArr[i].y);
        g.lineTo(frontArr[i + 1].x, frontArr[i + 1].y);
        g.stroke();

        // Luminous top specular thread glinting along the front crest
        if (goldOnTop) {
          g.strokeStyle = PAL.goldPale;
          g.lineWidth = 1.0;
          g.beginPath();
          g.moveTo(frontArr[i].x, frontArr[i].y - 0.5);
          g.lineTo(frontArr[i + 1].x, frontArr[i + 1].y - 0.5);
          g.stroke();
        }
      }

      // 3. Twinkling Golden Fortune Sparkle Beads sliding gently along the cord
      const beadCount = 5;
      const beadSpeed = phase === 'biting' ? 0.85 : 0.14;
      for (let b = 0; b < beadCount; b++) {
        const u = ((b / beadCount) + t * beadSpeed + slot * 0.23) % 1;
        if (u < 0.08 || u > 0.94) continue;
        const bp = evalCurve(u);
        const twinkle = 0.55 + 0.45 * Math.sin(t * 7.5 + b * 2.4);
        const br = 2.5 + twinkle * 1.4;

        // Cel golden pearl bead
        g.fillStyle = PAL.gold;
        g.strokeStyle = INK;
        g.lineWidth = 1.1;
        g.beginPath();
        g.arc(bp.x, bp.y, br, 0, TAU);
        g.fill();
        g.stroke();

        g.fillStyle = '#ffffff';
        g.beginPath();
        g.arc(bp.x - br * 0.3, bp.y - br * 0.3, br * 0.35, 0, TAU);
        g.fill();

        // Occasional twinkling four-point diamond flare on bead crest
        if (twinkle > 0.72 || phase === 'biting') {
          _drawDiamondGlint(g, bp.x, bp.y, 4.5 + twinkle * 4.5, '#ffffff', PAL.gold, 0.9);
        }
      }

      // 4. Tiny Floating Paper Shide (紙垂) Zigzag Talismans fluttering gently near the rod tip!
      if (castFrac > 0.35 && dist > 45) {
        const shideSpots = [
          { u: 0.13, size: 7.4, ph: 0.4 },
          { u: 0.25, size: 6.2, ph: 2.1 },
        ];
        for (const sh of shideSpots) {
          const sp = evalCurve(sh.u);
          const sway = Math.sin(t * 5.2 + sh.ph + slot) * 0.32 + (phase === 'biting' ? Math.sin(t * 28 + sh.ph) * 0.28 : 0.12);
          _drawShide(g, sp.x, sp.y + 1, sh.size, sway, clamp((castFrac - 0.35) / 0.3, 0, 1));
        }
      }

      g.restore();
    },

    // ─── Custom Bobber Water Halo (Lotus Petals + Lucky Coin Ripples) ──────
    drawBobber(g, x, y, opts = {}) {
      const {
        t = state.t,
        phase = 'waiting',
        waitProgress = 0,
        slot = 0,
      } = opts;

      if (phase === 'idle' || phase === 'casting') return;
      const isBiting = phase === 'biting';
      const pulse = 1 + (isBiting ? Math.sin(t * 26) * 0.16 : Math.sin(t * 3.4 + slot) * 0.06);
      const wy = y + 6; // water surface plane directly underneath bobber sprite

      g.save();

      // 1. Soft Golden Water Reflection Pool beneath the bobber
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.translate(x, wy);
      g.scale(1, 0.38);
      const glowR = (30 + waitProgress * 8 + (isBiting ? 10 : 0)) * pulse;
      const rg = g.createRadialGradient(0, 0, 2, 0, 0, glowR);
      rg.addColorStop(0, isBiting ? 'rgba(255, 245, 196, 0.72)' : 'rgba(255, 240, 175, 0.52)');
      rg.addColorStop(0.45, isBiting ? 'rgba(239, 98, 62, 0.42)' : 'rgba(255, 200, 74, 0.28)');
      rg.addColorStop(1, 'rgba(255, 200, 74, 0)');
      g.fillStyle = rg;
      g.beginPath();
      g.arc(0, 0, glowR, 0, TAU);
      g.fill();
      g.restore();

      // 2. Shimmering Lucky Coin Ripples (2 staggered foreshortened auspicious rings)
      for (let r = 0; r < 2; r++) {
        const prog = (t * (isBiting ? 1.05 : 0.52) + r * 0.5 + slot * 0.27) % 1;
        const maxRx = (isBiting ? 46 : 36) + waitProgress * 8;
        const maxRy = maxRx * 0.34;
        drawAnimeRipple(g, x, wy, maxRx, maxRy, prog, {
          color: PAL.goldPale,
          accent: isBiting ? PAL.vermilionLit : PAL.gold,
          lw: isBiting ? 2.5 : 1.9,
          doubleRing: false,
        });

        // Tiny shimmering lucky-coin glints (round coin with square hole) drifting on ring edge
        const coinAlpha = Math.sin(prog * Math.PI) * 0.78;
        if (coinAlpha > 0.12) {
          const curRx = maxRx * (0.24 + easeOutCubic(prog) * 0.86);
          const curRy = maxRy * (0.24 + easeOutCubic(prog) * 0.86);
          for (let c = 0; c < 2; c++) {
            const ang = (c * Math.PI) + t * 0.8 + r * 1.4;
            const cx = x + Math.cos(ang) * curRx;
            const cy = wy + Math.sin(ang) * curRy;
            g.save();
            g.globalAlpha = coinAlpha;
            g.translate(cx, cy);
            g.scale(1, 0.52);
            g.fillStyle = PAL.gold;
            g.strokeStyle = PAL.goldDeep;
            g.lineWidth = 1.0;
            g.beginPath();
            g.arc(0, 0, 3.6, 0, TAU);
            g.fill();
            g.stroke();
            // Square center hole of traditional Japanese lucky coin (五円 / 古銭)
            g.fillStyle = '#fff9d6';
            g.fillRect(-1.2, -1.2, 2.4, 2.4);
            g.restore();
          }
        }
      }

      // 3. Rotating Cel-Shaded Golden Lotus-Petal Water Halo (8 curved petals in water perspective!)
      const petalCount = 8;
      const rotBase = t * (isBiting ? 1.85 : 0.62) + slot * 0.8;
      const haloRx = (18 + waitProgress * 4 + (isBiting ? 5 : 0)) * pulse;
      const petalLen = (10.5 + waitProgress * 2.5 + (isBiting ? 2.5 : 0)) * pulse;
      const petalWid = 4.6 * pulse;

      g.save();
      g.translate(x, wy);
      g.scale(1, 0.37); // authentic water-plane perspective foreshortening
      for (let i = 0; i < petalCount; i++) {
        const a = rotBase + (i / petalCount) * TAU;
        const px = Math.cos(a) * haloRx * 0.52;
        const py = Math.sin(a) * haloRx * 0.52;
        const isGold = i % 2 === 0;
        _drawLotusPetal(
          g,
          px, py,
          petalLen,
          petalWid,
          a,
          isGold ? PAL.goldPale : PAL.lotusPale,
          isGold ? PAL.gold : (isBiting ? PAL.vermilion : PAL.lotusPink),
          0.78 + waitProgress * 0.16
        );
      }
      g.restore();

      // 4. Delicate Orbiting Golden Fortune Glints rising softly around the bobber
      const glintN = isBiting ? 5 : 3;
      for (let i = 0; i < glintN; i++) {
        const gu = (t * (isBiting ? 1.4 : 0.65) + i / glintN) % 1;
        const ang = t * 1.9 + i * (TAU / glintN);
        const gx = x + Math.cos(ang) * (15 + gu * 8);
        const gy = wy - gu * 26 + Math.sin(ang) * 4;
        const ga = Math.sin(gu * Math.PI) * 0.92;
        _drawDiamondGlint(
          g,
          gx, gy,
          (3.2 + (isBiting ? 2.0 : 0.8)) * Math.sin(gu * Math.PI),
          '#ffffff',
          i % 2 === 0 ? PAL.gold : PAL.vermilionLit,
          ga
        );
      }

      g.restore();

      // Return false so stageCanvas draws the equipped Daruma Koi bobber sprite cleanly on top!
      return false;
    },

    // ─── Back Layer (2pc Swimming Koi Spirits + 4pc Underwater Patrol & Wake) ──
    drawBack(g, W, H, ctx) {
      const tierCount = ctx?.tierCount || 0;
      const t = ctx?.t ?? state.t;
      const waterTop = _resolveWaterY(ctx);
      const waterH = Math.max(80, H - waterTop);
      const sc = clamp(W / 860, 0.68, 1.32);

      // ─── 2pc+: Two Richly Articulated Underwater Koi Spirits + Shrine Ambience ───
      if (tierCount >= 2) {
        g.save();
        // Confine underwater swimming spirits cleanly to the water plane
        g.beginPath();
        g.rect(0, waterTop - 6, W, waterH + 12);
        g.clip();

        // Subtle warm golden shrine caustic shimmer pool in the water
        g.save();
        g.globalCompositeOperation = 'lighter';
        const poolGrad = g.createRadialGradient(W * 0.62, waterTop + waterH * 0.45, 16, W * 0.62, waterTop + waterH * 0.45, W * 0.36);
        poolGrad.addColorStop(0, 'rgba(255, 224, 120, 0.13)');
        poolGrad.addColorStop(0.55, 'rgba(255, 178, 72, 0.06)');
        poolGrad.addColorStop(1, 'rgba(255, 178, 72, 0)');
        g.fillStyle = poolGrad;
        g.fillRect(W * 0.22, waterTop, W * 0.78, waterH);
        g.restore();

        // Helper for figure-8 Lissajous swimming Koi Spirit
        const drawSpiritFigure8 = (cfg) => {
          const samplePath = (s) => ({
            x: W * cfg.cx + W * cfg.rx * Math.sin(s),
            y: waterTop + waterH * cfg.cy + waterH * cfg.ry * Math.sin(s * 2 + cfg.yPhase),
          });

          const headS = t * cfg.speed + cfg.phase;
          const spineCount = 11;
          const wakeCount = 14;
          const segLenPx = cfg.halfW * 0.52 * sc;

          // Constant arc-length sampling keeps koi proportions anatomically true around tight figure-8 turns!
          const arcPts = _sampleConstantArc(samplePath, headS, spineCount + wakeCount, segLenPx);

          // Build articulated spine bending truly along the figure-8 curve + sinusoidal tail swim
          const spine = _buildSpineFromSampler(
            (i) => arcPts[i],
            spineCount,
            t * cfg.swimFreq + cfg.phase,
            cfg.waveAmp * sc
          );

          // Luminous golden underwater wake ribbon trailing behind tail
          const wakePts = arcPts.slice(spineCount - 2);
          _drawWakeRibbon(g, wakePts, {
            maxWidth: cfg.halfW * 1.15 * sc,
            coreColor: 'rgba(255, 250, 214, 0.58)',
            edgeColor: cfg.variant === 'kohaku' ? 'rgba(255, 180, 120, 0.34)' : 'rgba(255, 214, 79, 0.38)',
            accentColor: 'rgba(239, 90, 72, 0.18)',
            alpha: 0.76,
          });

          // Gentle curved V-wake specular surface lines trailing off shoulders
          const pSh = spine[2];
          g.save();
          g.strokeStyle = 'rgba(255, 248, 212, 0.42)';
          g.lineWidth = 1.6 * sc;
          g.lineCap = 'round';
          for (const side of [-1, 1]) {
            const sx0 = pSh.x + pSh.nx * side * cfg.halfW * sc * 0.9;
            const sy0 = pSh.y + pSh.ny * side * cfg.halfW * sc * 0.9;
            const sx1 = sx0 + (-pSh.tx * 28 + pSh.nx * side * 14) * sc;
            const sy1 = sy0 + (-pSh.ty * 28 + pSh.ny * side * 14) * sc;
            g.beginPath();
            g.moveTo(sx0, sy0);
            g.quadraticCurveTo(
              (sx0 + sx1) * 0.5 + pSh.nx * side * 4 * sc,
              (sy0 + sy1) * 0.5 + pSh.ny * side * 4 * sc,
              sx1, sy1
            );
            g.stroke();
          }
          g.restore();

          _drawArticulatedKoi(g, spine, {
            maxHalfW: cfg.halfW * sc,
            variant: cfg.variant,
            swimPhase: t * cfg.swimFreq + cfg.phase,
            alpha: cfg.alpha,
            airborne: 0,
            glow: cfg.glow,
          });
        };

        // Spirit 1: Regal Kohaku (Red & Porcelain White) Koi gliding gracefully in upper-mid pond
        drawSpiritFigure8({
          cx: 0.62,
          cy: 0.36,
          rx: 0.25,
          ry: 0.22,
          yPhase: 0.35,
          speed: 0.38,
          phase: 0.4,
          segArc: 0.036,
          swimFreq: 6.4,
          waveAmp: 4.8,
          halfW: 11.2,
          variant: 'kohaku',
          alpha: 0.78,
          glow: 0.48,
        });

        // Spirit 2: Radiant Yamabuki Ogon (Imperial Golden) Koi weaving counter-phase deeper down
        drawSpiritFigure8({
          cx: 0.65,
          cy: 0.64,
          rx: 0.27,
          ry: 0.21,
          yPhase: 2.25,
          speed: 0.32,
          phase: 3.65,
          segArc: 0.038,
          swimFreq: 5.8,
          waveAmp: 5.4,
          halfW: 12.2,
          variant: 'gold',
          alpha: 0.82,
          glow: 0.56,
        });

        // ─── 4pc+: Standby Festival Koi Deep Patrol Aura (when no active breach is running) ───
        if (tierCount >= 4 && state.patrols.length === 0) {
          const line0 = ctx?.lines?.[0];
          const lp = _resolveLinePos(line0, W, H, waterTop);
          const orbitS = state.standbyKoiPhase * 0.72;
          const orbRx = 96 * sc;
          const orbRy = Math.min(waterH * 0.26, 38 * sc);
          const orbCy = clamp(lp.y + 18 * sc, waterTop + orbRy + 12, H - orbRy - 12);

          // Soft sacred golden swirl current hinting at the Guardian Festival Koi below
          g.save();
          g.strokeStyle = 'rgba(255, 226, 118, 0.28)';
          g.lineWidth = 2.0 * sc;
          g.setLineDash([14 * sc, 10 * sc]);
          g.lineDashOffset = -t * 28;
          g.beginPath();
          g.ellipse(lp.x, orbCy, orbRx, orbRy, 0, 0, TAU);
          g.stroke();
          g.setLineDash([]);
          g.restore();

          const sampleOrbit = (s) => ({
            x: lp.x + Math.cos(s) * orbRx,
            y: orbCy + Math.sin(s) * orbRy,
          });
          const fArc = _sampleConstantArc(sampleOrbit, orbitS, 25, 15.2 * 0.52 * sc);
          const fSpine = _buildSpineFromSampler(
            (i) => fArc[i],
            11,
            t * 7.2,
            5.8 * sc
          );
          const fWake = fArc.slice(9);
          _drawWakeRibbon(g, fWake, {
            maxWidth: 16 * sc,
            coreColor: 'rgba(255, 250, 204, 0.72)',
            edgeColor: 'rgba(255, 198, 62, 0.45)',
            accentColor: 'rgba(239, 61, 50, 0.24)',
            alpha: 0.75,
          });
          _drawArticulatedKoi(g, fSpine, {
            maxHalfW: 15.2 * sc,
            variant: 'festival',
            swimPhase: t * 7.2,
            alpha: 0.74,
            airborne: 0,
            glow: 0.68,
          });
        }

        // ─── 4pc Active 'koi-patrol' Underwater Approach & Submerged Dive Pass ───
        for (const p of state.patrols) {
          const u = clamp(p.t / p.dur, 0, 1);
          const wpts = _buildPatrolWaypoints(W, H, waterTop, p.tx, p.ty, sc);

          // Glowing swirling golden vortex ring under the bobber throughout patrol!
          const swirlEnv = Math.sin(u * Math.PI);
          g.save();
          g.globalCompositeOperation = 'lighter';
          g.strokeStyle = PAL.gold;
          g.lineWidth = 3.2 * sc;
          g.globalAlpha = 0.65 * swirlEnv;
          g.beginPath();
          g.ellipse(p.tx, p.ty + 4, (36 + u * 26) * sc, (12 + u * 8) * sc, 0, t * 4, t * 4 + Math.PI * 1.45);
          g.stroke();
          g.strokeStyle = PAL.vermilionLit;
          g.lineWidth = 2.0 * sc;
          g.beginPath();
          g.ellipse(p.tx, p.ty + 4, (24 + u * 18) * sc, (8 + u * 6) * sc, 0, -t * 5, -t * 5 + Math.PI * 1.3);
          g.stroke();
          g.restore();

          // Underwater golden water-ribbon wake
          if (p.trail.length >= 3) {
            _drawWakeRibbon(g, p.trail, {
              maxWidth: 21 * sc,
              coreColor: 'rgba(255, 252, 222, 0.88)',
              edgeColor: 'rgba(255, 206, 68, 0.56)',
              accentColor: 'rgba(239, 61, 50, 0.34)',
              alpha: swirlEnv,
            });
          }

          // Render the giant Festival Koi in back layer while underwater (before breach & after dive)
          const isAirborne = u >= 0.42 && u <= 0.74;
          if (!isAirborne) {
            const fadeOut = u > 0.84 ? 1 - (u - 0.84) / 0.16 : 1;
            const pArc = _sampleConstantArc((s) => _catmullRom(wpts, s), u, 11, 10.5 * sc, 0.003);
            const pSpine = _buildSpineFromSampler(
              (i) => pArc[i],
              11,
              p.t * 11.2,
              7.6 * sc
            );
            _drawArticulatedKoi(g, pSpine, {
              maxHalfW: 20.5 * sc,
              variant: 'festival',
              swimPhase: p.t * 11.2,
              alpha: 0.94 * fadeOut,
              airborne: 0.25,
              glow: 0.86,
            });
          }
        }

        g.restore(); // end water clip

        // Subtle floating shrine golden pollen & petals drifting gently over the stage (2pc+ ambiance)
        g.save();
        for (const m of state.motes) {
          const mx = m.x * W;
          const my = m.y * H * 0.88;
          const tw = 0.45 + 0.55 * Math.sin(t * 2.8 + m.ph);
          if (m.isPetal) {
            _drawLotusPetal(
              g,
              mx, my,
              m.size * 2.1 * sc,
              m.size * 0.95 * sc,
              t * 0.9 + m.ph,
              PAL.lotusPale,
              PAL.lotusPink,
              0.52 * tw
            );
          } else {
            _drawDiamondGlint(g, mx, my, m.size * 0.9 * sc, PAL.goldPale, PAL.gold, 0.48 * tw);
          }
        }
        g.restore();
      }
    },

    // ─── Front Layer (Airborne 4pc Patrol Leap + 7pc Grand Myojin Torii + Kobans) ──
    drawFront(g, W, H, ctx) {
      const t = ctx?.t ?? state.t;
      const waterTop = _resolveWaterY(ctx);
      const sc = clamp(W / 860, 0.68, 1.32);

      // 1. 4pc Heroic Festival Golden Koi Airborne Breach Leap OVER the Bobber!
      for (const p of state.patrols) {
        const u = clamp(p.t / p.dur, 0, 1);
        if (u >= 0.42 && u <= 0.74) {
          const wpts = _buildPatrolWaypoints(W, H, waterTop, p.tx, p.ty, sc);
          const leapFrac = clamp((u - 0.42) / 0.32, 0, 1);
          const airBlend = Math.sin(leapFrac * Math.PI);

          // Glowing golden airborne water-ribbon arc trailing behind the leaping koi
          if (p.trail.length >= 3) {
            _drawWakeRibbon(g, p.trail.slice(0, 16), {
              maxWidth: 18 * sc,
              coreColor: 'rgba(255, 255, 232, 0.92)',
              edgeColor: 'rgba(255, 214, 79, 0.68)',
              accentColor: 'rgba(239, 61, 50, 0.42)',
              alpha: 0.85 * airBlend,
            });
          }

          const pArc = _sampleConstantArc((s) => _catmullRom(wpts, s), u, 11, 10.5 * sc, 0.003);
          const pSpine = _buildSpineFromSampler(
            (i) => pArc[i],
            11,
            p.t * 11.2,
            7.6 * sc + airBlend * 1.4 * sc
          );

          _drawArticulatedKoi(g, pSpine, {
            maxHalfW: 20.5 * sc * (1 + airBlend * 0.14),
            variant: 'festival',
            swimPhase: p.t * 11.2,
            alpha: 1,
            airborne: clamp(0.25 + airBlend * 0.75, 0, 1),
            glow: 0.96,
          });

          // Sparkling water sheen star glints flashing off the giant koi's back mid-leap
          if (airBlend > 0.35) {
            const pSh = pSpine[2];
            _drawDiamondGlint(
              g,
              pSh.x + pSh.nx * 10 * sc,
              pSh.y - 8 * sc,
              12 * sc * airBlend,
              '#ffffff',
              PAL.gold,
              0.92
            );
          }
        }
      }

      // 2. 7pc ULTIMATE — 【百福聚宝阵】 Grand Vermilion Myojin Torii Shrine Gate!
      for (const tr of state.toriis) {
        const k = clamp(tr.t / tr.dur, 0, 1);
        const tx = tr.xNorm * W;
        const ty = Math.min(H - 54, waterTop + 34 * sc);
        const gateSc = clamp(Math.min(sc * 1.05, (ty - 42) / 188), 0.58, 1.24);

        // Soft golden heavenly god rays descending over the shrine zone
        const rayAlpha = k < 0.14
          ? easeOutCubic(k / 0.14)
          : k > 0.78
            ? 1 - easeInCubic((k - 0.78) / 0.22)
            : 1;

        g.save();
        g.globalAlpha = 0.75 * rayAlpha;
        drawGodRays(g, W, H, {
          count: 5,
          angle: 0.18,
          color: 'rgba(255, 232, 138, 0.22)',
          time: t,
          originY: -30,
          maxWidth: 105 * gateSc,
        });
        g.restore();

        // Gate rise envelope: anticipation (0..0.08) -> majestic easeOutBack surge (0.08..0.28) -> steady -> dissolve (0.80..1.0)
        const riseProg = k < 0.06
          ? 0.04
          : k < 0.27
            ? easeOutBack((k - 0.06) / 0.21)
            : 1.0;
        const fadeAlpha = k < 0.06
          ? k / 0.06
          : k > 0.80
            ? 1 - easeInCubic((k - 0.80) / 0.20)
            : 1;

        // Draw the Grand Cel-Shaded Myojin Torii!
        _drawGrandMyojinTorii(g, tx, ty, gateSc, t, clamp(riseProg, 0, 1.05), fadeAlpha);

        // Climax radial starburst flash erupting behind the center Gakuzuka plaque
        if (tr.t >= 0.50 && tr.t <= 1.05) {
          const burstK = clamp((tr.t - 0.50) / 0.55, 0, 1);
          drawStarburst(g, tx, ty - 126 * gateSc, {
            radius: 78 * gateSc,
            spikes: 15,
            rot: tr.t * 0.9,
            progress: burstK,
            coreColor: '#ffffff',
            shadeColor: PAL.gold,
            accentColor: PAL.vermilion,
            inkColor: INK,
          });
        }

        // Luminous divine golden blessing veil shimmering inside the Torii archway during treasure cascade
        if (tr.t >= 0.56 && tr.t <= 2.35) {
          const veilEnv = Math.sin(clamp((tr.t - 0.56) / 1.79, 0, 1) * Math.PI);
          g.save();
          g.globalCompositeOperation = 'lighter';
          const vGrad = g.createLinearGradient(tx, ty - 110 * gateSc, tx, ty + 6 * gateSc);
          vGrad.addColorStop(0, `rgba(255, 250, 210, ${0.42 * veilEnv})`);
          vGrad.addColorStop(0.55, `rgba(255, 208, 72, ${0.28 * veilEnv})`);
          vGrad.addColorStop(1, 'rgba(255, 190, 50, 0)');
          g.fillStyle = vGrad;
          g.beginPath();
          g.moveTo(tx - 44 * gateSc, ty - 104 * gateSc);
          g.lineTo(tx + 44 * gateSc, ty - 104 * gateSc);
          g.lineTo(tx + 52 * gateSc, ty + 4 * gateSc);
          g.lineTo(tx - 52 * gateSc, ty + 4 * gateSc);
          g.closePath();
          g.fill();
          g.restore();
        }

        // Aftermath golden ascension ribbons when Torii dissolves gracefully upward
        if (k > 0.78) {
          const ascK = (k - 0.78) / 0.22;
          g.save();
          g.globalCompositeOperation = 'lighter';
          for (let r = 0; r < 6; r++) {
            const rx = tx + (r - 2.5) * 34 * gateSc;
            const ry = ty - (20 + ascK * 155 + (r % 2) * 28) * gateSc;
            _drawDiamondGlint(g, rx, ry, (10 - ascK * 7) * gateSc, '#ffffff', PAL.gold, (1 - ascK) * 0.9);
          }
          g.restore();
        }
      }

      // 3. Tumbling Cel-Shaded Edo Koban Gold Coins (Treasure Fountain!)
      for (let i = 0; i < state.kobans.length; i++) {
        const c = state.kobans[i];
        const k = clamp(c.t / c.life, 0, 1);
        const alpha = k > 0.75 ? 1 - (k - 0.75) / 0.25 : clamp(k * 10, 0, 1);
        _drawKobanCoin(g, c.x, c.y, c.r, c.rot, c.flip, alpha);
      }

      // 4. Floating Cel-Shaded Lotus Petals
      for (let i = 0; i < state.petals.length; i++) {
        const pt = state.petals[i];
        const k = clamp(pt.t / pt.life, 0, 1);
        const alpha = k > 0.72 ? 1 - (k - 0.72) / 0.28 : clamp(k * 8, 0, 1);
        const tumble = 0.46 + 0.54 * Math.abs(Math.cos(pt.t * 4.5 + pt.ph));
        _drawLotusPetal(
          g,
          pt.x, pt.y,
          pt.len,
          pt.wid * tumble,
          pt.rot,
          pt.goldTint ? PAL.goldPale : PAL.lotusPale,
          pt.goldTint ? PAL.gold : PAL.lotusPink,
          alpha * 0.92
        );
      }
    },

    // ─── Event Handler ('koi-patrol', 'torii-rain', 'catch') ───────────────
    onEvent(eventType, payload, ctx) {
      const W = ctx?.W || 960;
      const H = ctx?.H || 540;
      const waterTop = _resolveWaterY(ctx);
      const sc = clamp(W / 860, 0.68, 1.32);
      const vfx = ctx?.vfx;

      if (eventType === 'koi-patrol') {
        const line0 = ctx?.lines?.[0];
        const lp = _resolveLinePos(line0, W, H, waterTop);
        const tx = typeof payload?.xNorm === 'number' ? payload.xNorm * W : lp.x;
        const ty = typeof payload?.yNorm === 'number' ? payload.yNorm * H : lp.y;

        if (state.patrols.length >= 2) state.patrols.shift();
        state.patrols.push({
          t: 0,
          dur: 1.95,
          tx,
          ty,
          trail: [],
          breached: false,
          apexFired: false,
          dived: false,
        });

        if (vfx) {
          vfx.spawnRipple(tx, ty + 2, {
            rx: 56 * sc,
            ry: 18 * sc,
            dur: 0.85,
            color: PAL.goldPale,
            accent: PAL.gold,
            lw: 2.4,
            doubleRing: true,
          });
        }
        return;
      }

      if (eventType === 'torii-rain') {
        if (state.toriis.length >= 2) state.toriis.shift();
        state.toriis.push({
          t: 0,
          dur: 2.8,
          xNorm: typeof payload?.xNorm === 'number' ? clamp(payload.xNorm, 0.42, 0.78) : 0.64,
          summonRipple: false,
          climaxFired: false,
          fountainCd: 0.1,
          petalCd: 0.12,
        });
        return;
      }

      if (eventType === 'catch') {
        const cx = typeof payload?.xNorm === 'number' ? payload.xNorm * W : W * 0.62;
        const cy = typeof payload?.yNorm === 'number' ? payload.yNorm * H : waterTop + 42;
        const tier = payload?.catchObj?.species?.tier ?? payload?.tier ?? 1;

        _spawnPetals(cx, cy - 10, tier >= 3 ? 8 : 4, 48, sc);
        if (tier >= 2) {
          _spawnKobans(cx, cy - 8, tier >= 4 ? 10 : 5, 36, 155, 255, sc);
        }
        if (vfx) {
          vfx.spawnRipple(cx, cy + 2, {
            rx: (38 + tier * 10) * sc,
            ry: (12 + tier * 3.5) * sc,
            dur: 0.82,
            color: PAL.goldPale,
            accent: tier >= 3 ? PAL.vermilion : PAL.gold,
            lw: 2.2,
            doubleRing: tier >= 3,
          });
          vfx.spawnKira(cx, cy - 16, {
            count: tier >= 3 ? 5 : 3,
            radius: (9 + tier * 1.8) * sc,
            color: PAL.goldPale,
            accent: PAL.vermilion,
            spread: 34 * sc,
            life: 0.6,
          });
        }
      }
    },
  };
}

export default createSetRenderer;
