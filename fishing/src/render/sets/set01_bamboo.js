// Set 01: 【竹影居合】 (Bamboo Iaido) — Studio-Grade Sakuga VFX Renderer
// Aesthetic: Ufotable / CloverWorks Samurai Bamboo-Grove × Sakura Blade × Sumi-e Ink Wash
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
  drawAnimeSplashCrown,
  drawAnimeRipple,
  drawAnimeSlash,
  drawStarburst,
  drawSpeedLines,
  drawKanjiStamp,
} from '../vfxEngine.js';

// ═══════════════════════════════════════════════════════════════════════════
//  PALETTE & CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════

const PAL = {
  jadeDeep: '#156d47',
  bamboo: '#2bb673',
  celadon: '#5ce09b',
  celadonLight: '#a8f7cb',
  silkWhite: '#effff6',
  sakuraDeep: '#d4337e',
  sakura: '#ff5fa8',
  sakuraSoft: '#ffb7d8',
  sakuraPale: '#ffeaf3',
  lacquerRed: '#d9384a',
  goldCore: '#fff9d6',
  gold: '#ffd84d',
  goldAmber: '#f29f24',
  inkWash: 'rgba(29, 26, 74, 0.28)',
  waterLit: '#e6fbff',
  waterMid: '#7be6ff',
  waterShade: '#2694cc',
};

const IAIDO_DUR = 0.85;
const BEAT1_END = 0.14;
const BEAT2_END = 0.45;
const BREEZE_COUNT = 18;
const MAX_IAIDO = 3;
const MAX_CAST_GUSTS = 4;
const MAX_CATCH_SPARKS = 6;

// ═══════════════════════════════════════════════════════════════════════════
//  CRAFTED BOTANICAL & CALLIGRAPHY DRAWING HELPERS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Hand-crafted cel-shaded emerald bamboo leaf with central midrib vein,
 * two-tone split shading, crisp indigo ink contour, and optional trailing wind wisp.
 */
function drawBambooLeaf(g, x, y, len, wid, rot, scaleY = 1, alpha = 1, withWisp = false) {
  if (alpha <= 0.01 || len <= 0.8) return;
  g.save();
  g.globalAlpha *= clamp(alpha, 0, 1);
  const baseAlpha = g.globalAlpha;
  g.translate(x, y);
  g.rotate(rot);

  // Optional delicate celadon breeze trail behind the leaf
  if (withWisp) {
    g.strokeStyle = PAL.celadonLight;
    g.lineWidth = Math.max(0.8, wid * 0.28);
    g.lineCap = 'round';
    g.globalAlpha = baseAlpha * 0.65;
    g.beginPath();
    g.moveTo(-len * 0.65, 0);
    g.quadraticCurveTo(-len * 1.45, wid * 0.55, -len * 2.15, -wid * 0.25);
    g.stroke();
    g.globalAlpha = baseAlpha;
  }

  g.scale(1, clamp(scaleY, 0.26, 1));

  // Slender pointed bamboo leaf silhouette (asymmetric organic taper)
  g.beginPath();
  g.moveTo(-len * 0.55, 0);
  g.bezierCurveTo(-len * 0.18, -wid * 0.92, len * 0.28, -wid * 0.72, len * 0.68, 0);
  g.bezierCurveTo(len * 0.28, wid * 0.72, -len * 0.18, wid * 0.92, -len * 0.55, 0);
  g.closePath();

  // Base jade shadow half
  g.fillStyle = PAL.bamboo;
  g.fill();

  // Lit celadon upper blade half
  g.save();
  g.clip();
  g.fillStyle = PAL.celadon;
  g.beginPath();
  g.moveTo(-len * 0.6, 0);
  g.quadraticCurveTo(0, -wid * 0.15, len * 0.72, 0);
  g.lineTo(len * 0.72, -wid * 1.2);
  g.lineTo(-len * 0.6, -wid * 1.2);
  g.closePath();
  g.fill();

  // Sunlit rim gleam
  g.strokeStyle = PAL.silkWhite;
  g.lineWidth = Math.max(0.7, wid * 0.22);
  g.beginPath();
  g.moveTo(-len * 0.35, -wid * 0.28);
  g.quadraticCurveTo(len * 0.1, -wid * 0.52, len * 0.45, -wid * 0.12);
  g.stroke();
  g.restore();

  // Crisp sumi-e ink outline
  g.strokeStyle = INK;
  g.lineWidth = Math.max(0.85, wid * 0.24);
  g.lineJoin = 'round';
  g.stroke();

  // Delicate midrib spine vein
  g.strokeStyle = PAL.jadeDeep;
  g.lineWidth = Math.max(0.6, wid * 0.14);
  g.beginPath();
  g.moveTo(-len * 0.48, 0);
  g.quadraticCurveTo(len * 0.05, -wid * 0.08, len * 0.52, 0);
  g.stroke();

  g.restore();
}

/**
 * Hand-crafted Japanese cherry-blossom petal with iconic tip V-notch,
 * blush base gradient, and whisper-fine ink outline.
 */
function drawSakuraPetal(g, x, y, size, rot, tumbleY = 1, alpha = 1, goldenRim = false) {
  if (alpha <= 0.01 || size <= 0.8) return;
  g.save();
  g.globalAlpha *= clamp(alpha, 0, 1);
  g.translate(x, y);
  g.rotate(rot);
  g.scale(1, clamp(tumbleY, 0.3, 1));

  g.beginPath();
  g.moveTo(-size * 0.95, 0);
  g.bezierCurveTo(-size * 0.48, -size * 0.82, size * 0.48, -size * 0.86, size * 0.98, -size * 0.24);
  g.lineTo(size * 0.62, 0); // Signature cherry-blossom V-notch
  g.lineTo(size * 0.98, size * 0.24);
  g.bezierCurveTo(size * 0.48, size * 0.86, -size * 0.48, size * 0.82, -size * 0.95, 0);
  g.closePath();

  g.fillStyle = PAL.sakuraPale;
  g.fill();

  g.save();
  g.clip();
  g.fillStyle = PAL.sakuraSoft;
  g.beginPath();
  g.arc(-size * 0.55, 0, size * 0.86, 0, TAU);
  g.fill();
  g.fillStyle = PAL.sakura;
  g.globalAlpha *= 0.48;
  g.beginPath();
  g.arc(-size * 0.82, 0, size * 0.52, 0, TAU);
  g.fill();
  g.restore();

  g.strokeStyle = goldenRim ? PAL.gold : INK;
  g.lineWidth = Math.max(0.75, size * 0.16);
  g.lineJoin = 'round';
  g.stroke();

  g.restore();
}

/**
 * Tapered calligraphic wind ribbon (Kaze-no-maki) — zero flat uniform lines!
 * Traces a smooth S-curve whose thickness swells gracefully and tapers to razor-sharp tips.
 */
function drawTaperedWindRibbon(g, pts, maxThick, fill, highlight, inkCol, alpha = 1) {
  const n = pts.length;
  if (n < 3 || alpha <= 0.01) return;

  const upper = [];
  const lower = [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const pPrev = pts[Math.max(0, i - 1)];
    const pNext = pts[Math.min(n - 1, i + 1)];
    const dx = pNext[0] - pPrev[0];
    const dy = pNext[1] - pPrev[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    // Skewed anime smear taper: swift lead, lush belly, wispy tail
    const w = maxThick * Math.pow(Math.sin(u * Math.PI), 0.72) * (0.55 + 0.45 * u);
    upper.push([pts[i][0] + nx * w, pts[i][1] + ny * w]);
    lower.push([pts[i][0] - nx * w, pts[i][1] - ny * w]);
  }

  g.save();
  g.globalAlpha *= clamp(alpha, 0, 1);

  g.beginPath();
  g.moveTo(upper[0][0], upper[0][1]);
  for (let i = 1; i < n; i++) g.lineTo(upper[i][0], upper[i][1]);
  for (let i = n - 1; i >= 0; i--) g.lineTo(lower[i][0], lower[i][1]);
  g.closePath();

  g.fillStyle = fill;
  g.fill();

  if (inkCol) {
    g.strokeStyle = inkCol;
    g.lineWidth = Math.max(0.8, maxThick * 0.16);
    g.lineJoin = 'round';
    g.stroke();
  }

  // Crisp inner highlight streak hugging the lit edge
  if (highlight) {
    g.strokeStyle = highlight;
    g.lineWidth = Math.max(0.8, maxThick * 0.28);
    g.lineCap = 'round';
    g.beginPath();
    for (let i = 1; i < n - 1; i++) {
      const px = lerp(pts[i][0], upper[i][0], 0.48);
      const py = lerp(pts[i][1], upper[i][1], 0.48);
      if (i === 1) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.stroke();
  }

  g.restore();
}

/**
 * Razor-sharp 4-point anime katana flash glint star (一閃 / Issen).
 */
function drawKatanaGlint(g, x, y, radius, rot, coreCol, glowCol, alpha = 1) {
  if (alpha <= 0.01 || radius <= 0.8) return;
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.globalAlpha *= clamp(alpha, 0, 1);

  // Additive lens bloom
  g.save();
  g.globalCompositeOperation = 'lighter';
  const rg = g.createRadialGradient(0, 0, 0, 0, 0, radius * 0.85);
  rg.addColorStop(0, coreCol);
  rg.addColorStop(0.35, glowCol);
  rg.addColorStop(1, 'rgba(255, 95, 168, 0)');
  g.fillStyle = rg;
  g.beginPath();
  g.arc(0, 0, radius * 0.85, 0, TAU);
  g.fill();
  g.restore();

  // Asymmetric samurai glint blades (elongated primary horizon + crisp vertical needle)
  const hLen = radius * 1.48;
  const vLen = radius * 0.92;
  const q = radius * 0.085;

  const traceStar = (hl, vl, waist) => {
    g.beginPath();
    g.moveTo(0, -vl);
    g.quadraticCurveTo(waist, -waist, hl, 0);
    g.quadraticCurveTo(waist, waist, 0, vl);
    g.quadraticCurveTo(-waist, waist, -hl, 0);
    g.quadraticCurveTo(-waist, -waist, 0, -vl);
    g.closePath();
  };

  // Outer pink/gold halo star
  g.save();
  g.globalCompositeOperation = 'lighter';
  traceStar(hLen * 1.08, vLen * 1.08, q * 1.45);
  g.fillStyle = glowCol;
  g.globalAlpha *= 0.72;
  g.fill();
  g.restore();

  // Secondary tilted micro-cross
  g.save();
  g.rotate(Math.PI * 0.25);
  traceStar(radius * 0.56, radius * 0.56, q * 0.72);
  g.fillStyle = glowCol;
  g.globalAlpha *= 0.65;
  g.fill();
  g.restore();

  // Blinding incandescent white core
  traceStar(hLen, vLen, q);
  g.fillStyle = coreCol;
  g.fill();

  g.restore();
}

/**
 * Sumi-e Japanese dry-brush Zen ensō ellipse (variable-width calligraphic strokes).
 */
function drawSumiEnsoRipple(g, x, y, rx, ry, rotOffset, alpha, inkCol = INK, accentCol = PAL.celadon) {
  if (alpha <= 0.01 || rx <= 1 || ry <= 0.5) return;
  g.save();
  g.globalAlpha *= clamp(alpha, 0, 1);
  const baseAlpha = g.globalAlpha;
  g.lineCap = 'round';

  // Two calligraphic tapered arcs with dry-brush variation
  const segs = [
    [0.18 + rotOffset, 2.35 + rotOffset, 2.3],
    [2.78 + rotOffset, 4.32 + rotOffset, 1.45],
    [4.88 + rotOffset, 6.02 + rotOffset, 1.85],
  ];

  for (const [a0, a1, baseW] of segs) {
    // Soft celadon ink-bleed edge
    g.strokeStyle = accentCol;
    g.lineWidth = baseW * 1.65;
    g.globalAlpha = baseAlpha * 0.36;
    g.beginPath();
    g.ellipse(x, y + 1.0, rx * 1.02, ry * 1.04, 0, a0, a1);
    g.stroke();
    g.globalAlpha = baseAlpha;

    // Crisp tapered sumi-e ink brush stroke
    const steps = 10;
    for (let i = 0; i < steps; i++) {
      const u0 = i / steps;
      const u1 = (i + 1) / steps;
      const uMid = (u0 + u1) * 0.5;
      const taper = Math.sin(uMid * Math.PI);
      g.strokeStyle = inkCol;
      g.lineWidth = Math.max(0.45, baseW * taper);
      g.beginPath();
      g.ellipse(x, y, rx, ry, 0, lerp(a0, a1, u0), lerp(a0, a1, u1) + 0.02);
      g.stroke();
    }
  }

  g.restore();
}

/**
 * Samurai-hatted Koma ghost afterimage dash silhouette for Iaido Beat 1.
 * Expressive low-slung iaido lunge with bamboo kasa hat, flowing scarf, and katana thrust!
 */
function drawSamuraiDashGhost(g, x, y, scale, tilt, fillCol, rimCol, alpha) {
  if (alpha <= 0.01) return;
  g.save();
  g.globalAlpha *= clamp(alpha, 0, 1);
  const baseAlpha = g.globalAlpha;
  g.translate(x, y);
  g.rotate(tilt);
  // Dynamic Sakuga forward motion stretch
  g.scale(scale * 1.24, scale * 0.88);

  // Speed-rake horizontal smear trails behind silhouette
  g.strokeStyle = rimCol;
  g.lineCap = 'round';
  g.globalAlpha = baseAlpha * 0.85;
  for (let i = 0; i < 4; i++) {
    const sy = -42 + i * 13;
    const slen = 28 + (i % 2) * 20;
    g.lineWidth = 2.4 - i * 0.35;
    g.beginPath();
    g.moveTo(-16, sy);
    g.lineTo(-16 - slen, sy + 2);
    g.stroke();
  }
  g.globalAlpha = baseAlpha;

  // Flowing ninja/ronin scarf whipping backward
  const body = new Path2D();
  body.moveTo(-14, -22);
  body.quadraticCurveTo(-38, -28, -56, -18);
  body.quadraticCurveTo(-36, -13, -15, -14);
  // Crouched lunging body
  body.bezierCurveTo(-18, -5, -10, 0, 6, -1);
  body.bezierCurveTo(18, -2, 24, -12, 19, -24);
  // Chibi cat head
  body.bezierCurveTo(25, -34, 22, -48, 8, -52);
  body.bezierCurveTo(-8, -52, -19, -40, -14, -22);
  body.closePath();

  // Conical bamboo ronin kasa hat silhouette perched forward!
  const kasa = new Path2D();
  kasa.moveTo(-29, -43);
  kasa.quadraticCurveTo(3, -64, 34, -41);
  kasa.quadraticCurveTo(3, -37, -29, -43);
  kasa.closePath();

  // Forward gleaming katana blade thrust silhouette
  const blade = new Path2D();
  blade.moveTo(14, -18);
  blade.quadraticCurveTo(42, -24, 68, -20);
  blade.quadraticCurveTo(42, -16, 14, -14);
  blade.closePath();

  g.fillStyle = fillCol;
  g.fill(body);
  g.fill(kasa);

  // Additive rim aura on leading edge
  g.strokeStyle = rimCol;
  g.lineWidth = 2.2;
  g.lineJoin = 'round';
  g.stroke(body);
  g.stroke(kasa);

  // Gleaming blade silhouette
  g.fillStyle = '#ffffff';
  g.fill(blade);
  g.strokeStyle = rimCol;
  g.lineWidth = 1.6;
  g.stroke(blade);

  // Single glowing samurai eye-flash slit peeking under kasa brim!
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.ellipse(12, -37, 4.5, 1.5, -0.15, 0, TAU);
  g.fill();

  g.restore();
}

/**
 * Sculpted golden fish-scale sparkle (Beat 3 water-split shatter).
 */
function drawFishScaleSparkle(g, x, y, size, rot, shimmer, alpha) {
  if (alpha <= 0.01 || size <= 0.6) return;
  g.save();
  g.globalAlpha *= clamp(alpha, 0, 1);
  g.translate(x, y);
  g.rotate(rot);

  // Additive warm golden glint glow
  g.save();
  g.globalCompositeOperation = 'lighter';
  const rg = g.createRadialGradient(0, 0, 0, 0, 0, size * 1.9);
  rg.addColorStop(0, PAL.goldCore);
  rg.addColorStop(0.45, PAL.gold);
  rg.addColorStop(1, 'rgba(255, 216, 77, 0)');
  g.fillStyle = rg;
  g.globalAlpha *= 0.55 * shimmer;
  g.beginPath();
  g.arc(0, 0, size * 1.9, 0, TAU);
  g.fill();
  g.restore();

  // Curved Japanese fish-scale crest (fan-scallop shape)
  g.beginPath();
  g.moveTo(0, -size * 0.95);
  g.bezierCurveTo(size * 0.88, -size * 0.62, size * 0.92, size * 0.45, 0, size * 0.95);
  g.bezierCurveTo(-size * 0.92, size * 0.45, -size * 0.88, -size * 0.62, 0, -size * 0.95);
  g.closePath();

  const grad = g.createLinearGradient(-size, -size, size, size);
  grad.addColorStop(0, PAL.goldCore);
  grad.addColorStop(0.48, PAL.gold);
  grad.addColorStop(1, PAL.sakuraSoft);
  g.fillStyle = grad;
  g.fill();

  g.strokeStyle = INK;
  g.lineWidth = Math.max(0.8, size * 0.18);
  g.stroke();

  // Inner crescent gleam
  g.strokeStyle = '#ffffff';
  g.lineWidth = Math.max(0.7, size * 0.16);
  g.beginPath();
  g.arc(0, 0, size * 0.52, -2.35, -0.75);
  g.stroke();

  // Tiny 4-point specular glint when catching sunlight
  if (shimmer > 0.72) {
    const sr = size * 1.15 * ((shimmer - 0.72) / 0.28);
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(0, -sr);
    g.lineTo(sr * 0.18, -sr * 0.18);
    g.lineTo(sr, 0);
    g.lineTo(sr * 0.18, sr * 0.18);
    g.lineTo(0, sr);
    g.lineTo(-sr * 0.18, sr * 0.18);
    g.lineTo(-sr, 0);
    g.lineTo(-sr * 0.18, -sr * 0.18);
    g.closePath();
    g.fill();
  }

  g.restore();
}

// ═══════════════════════════════════════════════════════════════════════════
//  SET 01 RENDERER FACTORY
// ═══════════════════════════════════════════════════════════════════════════

export function createSetRenderer() {
  let time = 0;
  let seedSeq = 1;

  // Bounded ambient sword-breeze foliage pool (recycled in-place for zero GC)
  const breezePool = Array.from({ length: BREEZE_COUNT }, (_, i) => ({
    x: hash2(i * 7.3, 1.1),
    y: hash2(i * 3.9, 5.7) * 0.85,
    vx: 0.055 + hash2(i, 9.3) * 0.065,
    vy: -0.015 + (hash2(i * 2.1, 4.4) - 0.5) * 0.04,
    size: 5.5 + hash2(i * 11.1, 2.7) * 5.2,
    rot: hash2(i * 4.3, 8.9) * TAU,
    vrot: (hash2(i, 13.7) - 0.5) * 3.4,
    ph: hash2(i * 6.7, 3.1) * TAU,
    isPetal: i % 3 === 0,
  }));

  // Transient event animations (strictly bounded)
  const iaidoAnims = [];
  const castGusts = [];
  const catchSparks = [];

  function nextSeed() {
    seedSeq = (seedSeq % 9973) + 1;
    return seedSeq;
  }

  function pushBounded(arr, item, maxLen) {
    if (arr.length >= maxLen) arr.shift();
    arr.push(item);
  }

  /** Helper: resolve active tip position safely from ctx */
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

  /** Helper: resolve bobber canvas position from a line entry */
  function getLineBobberPos(line, W, H, t) {
    const baseX = line.curX ?? line.x ?? ((line.xNorm ?? 0.6) * W);
    const bob = line.phase === 'biting'
      ? Math.sin(t * 42) * 6 + 5
      : Math.sin(t * 3.8 + (line.slot || 0) * 2) * 3;
    const baseY = line.curY ?? line.y ?? ((line.yNorm ?? 0.72) * H + bob);
    return { x: baseX, y: baseY };
  }

  // ─── 1. UPDATE ───────────────────────────────────────────────────────────

  function update(dt, ctx = {}) {
    const safeDt = clamp(Number(dt) || 0, 0, 0.05);
    time = ctx.t ?? (time + safeDt);

    const W = ctx.W || 960;
    const H = ctx.H || 540;
    const sc = ctx.actorScale || 1;
    const dockX = ctx.dockX ?? W * 0.2;
    const dockY = ctx.dockY ?? H * 0.56;
    const tierCount = ctx.tierCount || 0;
    const lines = ctx.lines || [];
    const vfx = ctx.vfx || null;

    // Determine wind energy multiplier from active fishing phase / fever
    let windBoost = ctx.rt?.feverActive ? 1.85 : 1.0;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i]?.phase === 'biting') windBoost = Math.max(windBoost, 2.25);
      else if (lines[i]?.phase === 'casting') windBoost = Math.max(windBoost, 1.65);
    }

    // Step ambient bamboo-breeze foliage pool (active at 2pc+)
    if (tierCount >= 2) {
      for (let i = 0; i < breezePool.length; i++) {
        const p = breezePool[i];
        p.x += p.vx * windBoost * safeDt;
        p.y += (p.vy + Math.sin(time * 2.4 + p.ph) * 0.022) * safeDt;
        p.rot += p.vrot * (0.7 + windBoost * 0.35) * safeDt;
        if (p.x > 1.08) {
          p.x = -0.06;
          p.y = 0.14 + hash2(time + i, p.ph) * 0.68;
        }
        if (p.y < -0.08) p.y = 0.88;
        if (p.y > 0.94) p.y = 0.08;
      }
    }

    // Step active 7pc Iaido multi-beat sequences & fire synced beat VFX
    let wIdx = 0;
    for (let i = 0; i < iaidoAnims.length; i++) {
      const a = iaidoAnims[i];
      a.t += safeDt;

      const tx = a.xNorm * W;
      const ty = a.yNorm * H;
      const kx = dockX + 14 * sc;
      const ky = dockY - 22 * sc;

      // Beat 2 Trigger (0.14s): Giant Crescent Slash Release + Parted Water Sheet!
      if (!a.beat2Fired && a.t >= BEAT1_END) {
        a.beat2Fired = true;
        if (vfx) {
          vfx.addCameraShake(a.chestSlice ? 11 : 6);
          if (a.chestSlice) {
            vfx.triggerImpactFrame(0.085, 'gold', 0.028);
          }
          // Water ripple right beneath the katana cut
          vfx.spawnRipple(tx, ty + 4, {
            rx: 84 * sc,
            ry: 24 * sc,
            dur: 0.72,
            color: '#ffffff',
            accent: PAL.sakuraSoft,
            lw: 3.2,
            doubleRing: true,
          });
          // Bamboo leaves & sakura petals whipped violently into the air by the sword wind!
          vfx.spawnParticles(tx, ty - 14, {
            count: 11,
            kind: 'leaf',
            color: PAL.celadon,
            accent: PAL.jadeDeep,
            speed: 235,
            spread: 1.85,
            dir: -Math.PI * 0.42,
            grav: 95,
            size: 6.2,
            life: 0.95,
          });
          vfx.spawnParticles(tx, ty - 18, {
            count: 10,
            kind: 'petal',
            color: PAL.sakuraPale,
            accent: PAL.sakura,
            speed: 215,
            spread: 2.1,
            dir: -Math.PI * 0.48,
            grav: 70,
            size: 5.8,
            life: 1.05,
          });
          // Sunlit water spray droplets bursting skyward off the blade arc
          vfx.spawnParticles(tx, ty - 4, {
            count: 14,
            kind: 'droplet',
            color: PAL.waterMid,
            accent: PAL.waterShade,
            speed: 265,
            spread: 1.35,
            dir: -Math.PI * 0.5,
            grav: 520,
            size: 4.4,
            life: 0.68,
          });
        }
      }

      // Beat 3 Trigger (0.45s): Delayed Anime "Sheath-Click" Water Split & Golden Scale Shatter!
      if (!a.beat3Fired && a.t >= BEAT2_END) {
        a.beat3Fired = true;
        if (vfx) {
          // Crisp sheath-click glint right at Koma's hip scabbard
          vfx.spawnKira(kx, ky, {
            count: 2,
            radius: 13 * sc,
            color: '#ffffff',
            accent: PAL.gold,
            spread: 6,
            life: 0.3,
          });
          // Delayed water split ripples along the severed surface
          vfx.spawnRipple(tx - 44 * sc, ty + 8, {
            rx: 52 * sc,
            ry: 14 * sc,
            dur: 0.62,
            color: PAL.goldCore,
            accent: PAL.celadon,
            lw: 2.2,
            doubleRing: false,
          });
          vfx.spawnRipple(tx + 44 * sc, ty - 8, {
            rx: 56 * sc,
            ry: 15 * sc,
            dur: 0.66,
            color: '#ffffff',
            accent: PAL.sakuraSoft,
            lw: 2.4,
            doubleRing: false,
          });
          // Golden sparkle burst along the shattering seam
          vfx.spawnParticles(tx, ty - 4, {
            count: a.chestSlice ? 18 : 9,
            kind: 'spark',
            color: PAL.goldCore,
            accent: PAL.gold,
            speed: a.chestSlice ? 270 : 185,
            spread: TAU,
            dir: -Math.PI * 0.5,
            grav: 110,
            size: a.chestSlice ? 5.2 : 4.0,
            life: 0.52,
          });
          // Chest-Slice celebratory treasure shower!
          if (a.chestSlice) {
            vfx.addCameraShake(10);
            vfx.spawnParticles(tx, ty - 16, {
              count: 14,
              kind: 'petal',
              color: PAL.goldCore,
              accent: PAL.sakura,
              speed: 250,
              spread: TAU,
              dir: -Math.PI * 0.5,
              grav: 68,
              size: 6.4,
              life: 1.05,
            });
            vfx.spawnParticles(tx, ty - 10, {
              count: 10,
              kind: 'star',
              color: PAL.gold,
              accent: PAL.goldAmber,
              speed: 240,
              spread: Math.PI * 1.4,
              dir: -Math.PI * 0.5,
              grav: 240,
              size: 6.2,
              life: 0.78,
            });
          }
        }
      }

      if (a.t < a.dur) {
        iaidoAnims[wIdx++] = a;
      }
    }
    iaidoAnims.length = wIdx;

    // Step cast wind gusts
    wIdx = 0;
    for (let i = 0; i < castGusts.length; i++) {
      const c = castGusts[i];
      c.t += safeDt;
      if (c.t < c.dur) castGusts[wIdx++] = c;
    }
    castGusts.length = wIdx;

    // Step catch ink-sparkle bursts
    wIdx = 0;
    for (let i = 0; i < catchSparks.length; i++) {
      const s = catchSparks[i];
      s.t += safeDt;
      if (s.t < s.dur) catchSparks[wIdx++] = s;
    }
    catchSparks.length = wIdx;
  }

  // ─── 2. CUSTOM FISHING LINE SHADER ───────────────────────────────────────

  function drawLine(g, x0, y0, x1, y1, opts = {}) {
    const t = opts.t ?? time;
    const phase = opts.phase || 'waiting';
    const slot = opts.slot || 0;
    const castFrac = clamp(opts.castFrac ?? 1, 0, 1);

    const rawTension = clamp(opts.tension ?? (phase === 'biting' ? 0.92 : phase === 'casting' ? 0.55 : 0.18), 0, 1);
    const isBiting = phase === 'biting';
    const isCasting = phase === 'casting';
    const taut = clamp(isBiting ? Math.max(0.86, rawTension) : rawTension, 0, 1);

    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    if (dist < 2) return;

    // Compute dynamic catenary / whip-arc control point
    const windSway = Math.sin(t * 2.8 + slot * 2.1) * (4.2 * (1 - taut * 0.75));
    let sag;
    if (isCasting) {
      // Graceful katana-ribbon whip trailing slightly upward/behind during cast flight
      sag = lerp(-24, 18, easeOutCubic(castFrac));
    } else if (isBiting) {
      sag = 4.5 + Math.sin(t * 48 + slot) * 2.4;
    } else {
      sag = lerp(30, 6, taut) + Math.cos(t * 2.1 + slot) * 2.8;
    }

    const ctrlX = (x0 + x1) * 0.5 + windSway * 0.65;
    const ctrlY = (y0 + y1) * 0.5 + sag + windSway * 0.25;

    // Sample 22 smooth points + unit normals along the quadratic curve
    const N = 22;
    const pts = new Array(N + 1);
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const iu = 1 - u;
      let px = iu * iu * x0 + 2 * iu * u * ctrlX + u * u * x1;
      let py = iu * iu * y0 + 2 * iu * u * ctrlY + u * u * y1;

      // Subtle sword-string resonant twang when taut/biting
      if (taut > 0.45 && i > 0 && i < N) {
        const env = Math.sin(u * Math.PI);
        const twang = Math.sin(u * Math.PI * 3 - t * 52 + slot * 1.7) * (taut - 0.45) * 4.2 * env;
        const txv = 2 * iu * (ctrlX - x0) + 2 * u * (x1 - ctrlX);
        const tyv = 2 * iu * (ctrlY - y0) + 2 * u * (y1 - ctrlY);
        const tLen = Math.hypot(txv, tyv) || 1;
        px += (-tyv / tLen) * twang;
        py += (txv / tLen) * twang;
      }
      pts[i] = [px, py];
    }

    const traceMain = () => {
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i <= N; i++) g.lineTo(pts[i][0], pts[i][1]);
    };

    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';

    // Layer 1: Soft celadon wind-ribbon atmospheric glow (additive)
    g.save();
    g.globalCompositeOperation = 'lighter';
    const haloGrad = g.createLinearGradient(x0, y0, x1, y1);
    haloGrad.addColorStop(0, 'rgba(168, 247, 203, 0.42)');
    haloGrad.addColorStop(0.5, isBiting ? 'rgba(255, 130, 190, 0.48)' : 'rgba(92, 224, 155, 0.34)');
    haloGrad.addColorStop(1, 'rgba(43, 182, 115, 0.24)');
    g.strokeStyle = haloGrad;
    g.lineWidth = 6.2 + taut * 2.2;
    traceMain();
    g.stroke();
    g.restore();

    // Layer 2: Crisp sumi-e katana-cord outline for cel-shaded contrast against water & sky
    g.strokeStyle = INK;
    g.globalAlpha = 0.72;
    g.lineWidth = 3.8;
    traceMain();
    g.stroke();
    g.globalAlpha = 1;

    // Layer 3: Silken celadon-emerald katana-cord body gradient
    const cordGrad = g.createLinearGradient(x0, y0, x1, y1);
    cordGrad.addColorStop(0, PAL.silkWhite);
    cordGrad.addColorStop(0.28, PAL.celadon);
    cordGrad.addColorStop(0.72, slot === 1 ? '#36c985' : PAL.bamboo);
    cordGrad.addColorStop(1, PAL.jadeDeep);
    g.strokeStyle = cordGrad;
    g.lineWidth = 2.35;
    traceMain();
    g.stroke();

    // Layer 4: Traveling wind-ribbon specular glint gliding along the silken cord!
    const glintU = (t * (0.58 + taut * 0.55) + slot * 0.43) % 1;
    const glintSpan = 0.22;
    const iStart = Math.max(0, Math.floor((glintU - glintSpan * 0.5) * N));
    const iEnd = Math.min(N, Math.ceil((glintU + glintSpan * 0.5) * N));
    if (iEnd > iStart) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = '#ffffff';
      g.lineWidth = 1.65;
      g.globalAlpha = 0.85 * Math.sin(clamp(glintU, 0.02, 0.98) * Math.PI);
      g.beginPath();
      g.moveTo(pts[iStart][0], pts[iStart][1]);
      for (let i = iStart + 1; i <= iEnd; i++) g.lineTo(pts[i][0], pts[i][1]);
      g.stroke();
      g.restore();
    }

    // Layer 5: Braided sageo katana-cord subtle diagonal sheen nodes
    g.strokeStyle = PAL.celadonLight;
    g.lineWidth = 1.0;
    g.globalAlpha = 0.5;
    for (let i = 2; i < N - 1; i += 3) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const vx = p1[0] - p0[0];
      const vy = p1[1] - p0[1];
      const vl = Math.hypot(vx, vy) || 1;
      const nx = -vy / vl;
      const ny = vx / vl;
      g.beginPath();
      g.moveTo(p0[0] - nx * 1.4, p0[1] - ny * 1.4);
      g.lineTo(p0[0] + vx * 0.35 + nx * 1.4, p0[1] + vy * 0.35 + ny * 1.4);
      g.stroke();
    }
    g.globalAlpha = 1;

    // Layer 6: Dual-strand cherry-blossom shimmer when taut or biting!
    const blossomStrength = isBiting ? 1.0 : clamp((taut - 0.38) / 0.52, 0, 1);
    if (blossomStrength > 0.04) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let strand = 0; strand < 2; strand++) {
        const phaseOff = strand * Math.PI;
        const amp = (4.2 + blossomStrength * 4.8) * (strand === 0 ? 1 : 0.78);
        g.strokeStyle = strand === 0 ? PAL.sakura : PAL.sakuraPale;
        g.lineWidth = (strand === 0 ? 2.1 : 1.35) * (0.5 + 0.5 * blossomStrength);
        g.globalAlpha = (strand === 0 ? 0.82 : 0.92) * blossomStrength;
        g.beginPath();
        for (let i = 0; i <= N; i++) {
          const u = i / N;
          const p = pts[i];
          const pA = pts[Math.max(0, i - 1)];
          const pB = pts[Math.min(N, i + 1)];
          const txv = pB[0] - pA[0];
          const tyv = pB[1] - pA[1];
          const tl = Math.hypot(txv, tyv) || 1;
          const nx = -tyv / tl;
          const ny = txv / tl;
          const env = Math.sin(u * Math.PI);
          const wave = Math.sin(u * TAU * 2.6 - t * (14 + blossomStrength * 10) + phaseOff + slot) * amp * env;
          const sx = p[0] + nx * wave;
          const sy = p[1] + ny * wave;
          if (i === 0) g.moveTo(sx, sy);
          else g.lineTo(sx, sy);
        }
        g.stroke();
      }

      // Pinpoint cherry-blossom tension sparks glittering along the taut line when biting
      if (isBiting) {
        for (let k = 0; k < 3; k++) {
          const su = (t * 1.45 + k * 0.33 + slot * 0.2) % 1;
          const idx = clamp(Math.floor(su * N), 1, N - 1);
          const [sx, sy] = pts[idx];
          const sr = 5.5 * Math.sin(su * Math.PI);
          drawKatanaGlint(g, sx, sy, sr, t * 4 + k, '#ffffff', PAL.sakura, 0.85);
        }
      }
      g.restore();
    }

    // Layer 7: Tiny floating emerald bamboo-leaf wisps sliding gracefully along the curve!
    const leafCount = isBiting ? 3 : 2;
    for (let li = 0; li < leafCount; li++) {
      const lu = (t * (0.24 + taut * 0.36) + li / leafCount + slot * 0.27) % 1;
      const edgeFade = Math.sin(lu * Math.PI);
      if (edgeFade < 0.08) continue;

      const fIdx = lu * N;
      const i0 = Math.min(N - 1, Math.floor(fIdx));
      const frac = fIdx - i0;
      const lx = lerp(pts[i0][0], pts[i0 + 1][0], frac);
      const ly = lerp(pts[i0][1], pts[i0 + 1][1], frac);
      const segDx = pts[i0 + 1][0] - pts[i0][0];
      const segDy = pts[i0 + 1][1] - pts[i0][1];
      const segAng = Math.atan2(segDy, segDx);
      const segLen = Math.hypot(segDx, segDy) || 1;
      const nx = -segDy / segLen;
      const ny = segDx / segLen;

      // Gentle buoyant hovering offset perpendicular to the cord
      const orbitOff = Math.sin(t * 5.2 + li * 2.5 + lu * 8) * (4.5 + taut * 3.0);
      const wx = lx + nx * orbitOff;
      const wy = ly + ny * orbitOff;
      const flutter = Math.sin(t * 8.5 + li * 3.1) * 0.32;
      const leafSize = (7.4 + (li % 2) * 2.0) * (0.68 + edgeFade * 0.42);

      drawBambooLeaf(
        g,
        wx,
        wy,
        leafSize,
        leafSize * 0.38,
        segAng + flutter,
        0.58 + Math.abs(Math.cos(t * 4.5 + li * 1.9)) * 0.42,
        edgeFade * 0.92,
        true
      );
    }

    g.restore();
  }

  // ─── 3. CUSTOM BOBBER AURA / WATER INTERACTION ───────────────────────────

  function drawBobber(g, x, y, opts = {}) {
    const t = opts.t ?? time;
    const phase = opts.phase || 'waiting';
    const waitProgress = clamp(opts.waitProgress ?? 0, 0, 1);
    const slot = opts.slot || 0;

    if (phase === 'idle') return false;

    const isBiting = phase === 'biting';
    const isCasting = phase === 'casting';
    const waterBaseY = y + 6;

    g.save();

    // 1. Subtle wind-slip sakura sparkle halo while airborne during cast
    if (isCasting) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      const rg = g.createRadialGradient(x, y, 1, x, y, 22);
      rg.addColorStop(0, PAL.silkWhite);
      rg.addColorStop(0.5, 'rgba(92, 224, 155, 0.45)');
      rg.addColorStop(1, 'rgba(255, 95, 168, 0)');
      g.fillStyle = rg;
      g.beginPath();
      g.arc(x, y, 22, 0, TAU);
      g.fill();
      g.restore();
      g.restore();
      return false;
    }

    // 2. Soft sumi-e ink-wash water cushion grounding the red-lacquer bamboo bobber
    const inkGrad = g.createRadialGradient(x, waterBaseY, 2, x, waterBaseY, 34);
    inkGrad.addColorStop(0, 'rgba(29, 26, 74, 0.24)');
    inkGrad.addColorStop(0.55, isBiting ? 'rgba(255, 95, 168, 0.16)' : 'rgba(43, 182, 115, 0.14)');
    inkGrad.addColorStop(1, 'rgba(29, 26, 74, 0)');
    g.save();
    g.translate(x, waterBaseY);
    g.scale(1, 0.38);
    g.fillStyle = inkGrad;
    g.beginPath();
    g.arc(0, 0, 34, 0, TAU);
    g.fill();
    g.restore();

    // 3. Concentric Zen ink-wash & sunlit water ripples pulsing smoothly outward
    const pulseSpeed = isBiting ? 1.55 : (0.44 + waitProgress * 0.24);
    for (let i = 0; i < 2; i++) {
      const rp = (t * pulseSpeed + i * 0.5 + slot * 0.29) % 1;
      const maxRx = isBiting ? 46 : (34 + waitProgress * 8);
      const maxRy = maxRx * 0.35;

      // Translucent anime specular water ring
      drawAnimeRipple(g, x, waterBaseY, maxRx, maxRy, rp, {
        color: isBiting ? PAL.sakuraPale : '#ffffff',
        accent: isBiting ? PAL.sakura : PAL.celadon,
        lw: isBiting ? 2.6 : 1.9,
        doubleRing: false,
      });

      // Delicate calligraphic sumi-e Zen ensō ring gliding in harmony
      const ensoExp = 0.34 + easeOutCubic(rp) * 0.72;
      const ensoAlpha = Math.sin(rp * Math.PI) * (isBiting ? 0.58 : 0.38);
      drawSumiEnsoRipple(
        g,
        x,
        waterBaseY,
        maxRx * ensoExp * 0.88,
        maxRy * ensoExp * 0.88,
        t * (i === 0 ? 0.45 : -0.35) + i * 2.1 + slot,
        ensoAlpha,
        INK,
        isBiting ? PAL.sakura : PAL.celadon
      );
    }

    // 4. Rotating faint cherry-blossom petal ring orbiting the bobber in 3D foreshortening
    const petalCount = 5;
    const orbitSpeed = isBiting ? 3.8 : (0.95 + waitProgress * 0.55);
    const orbitRx = isBiting ? 28 + Math.sin(t * 24) * 3 : (22 + waitProgress * 2.5);
    const orbitRy = orbitRx * 0.38;

    for (let i = 0; i < petalCount; i++) {
      const ang = t * orbitSpeed + (i / petalCount) * TAU + slot * 1.1;
      const depth = Math.sin(ang); // -1 back .. +1 front
      const px = x + Math.cos(ang) * orbitRx;
      const py = waterBaseY - 2 + depth * orbitRy + Math.sin(t * 4 + i * 1.4) * 1.6;
      const pSize = (isBiting ? 4.4 : 3.7) * (0.82 + (depth + 1) * 0.14);
      const pAlpha = (isBiting ? 0.84 : 0.56) * (0.62 + (depth + 1) * 0.19);
      const tumble = 0.55 + 0.45 * Math.abs(Math.cos(t * 3.1 + i * 1.3));
      drawSakuraPetal(g, px, py, pSize, ang + Math.PI * 0.35, tumble, pAlpha, false);
    }

    // 5. Crisp vermilion-sakura resonance flare when bobber is biting!
    if (isBiting) {
      const flare = 0.6 + 0.4 * Math.sin(t * 34);
      drawKatanaGlint(g, x, y - 4, 15 * flare, t * 2.4, '#ffffff', PAL.sakura, 0.82);
    }

    g.restore();

    // Return false so the crisp red-lacquer bamboo bobber sprite renders cleanly inside our halo!
    return false;
  }

  // ─── 4. BACK LAYER (2pc+ WIND AURA & 4pc+ DUAL-SHADOW BRIDGE) ───────────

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

    // ═══ 2pc+: Flowing Emerald-Bamboo Wind Aura behind Koma + Sword-Breeze Leaves ═══
    const auraX = dockX;
    const auraY = dockY - 30 * sc;

    // 1. Soft atmospheric jade-celadon glow enveloping Koma's stance
    g.save();
    g.globalCompositeOperation = 'lighter';
    const auraR = 82 * sc * (1 + Math.sin(t * 2.2) * 0.05);
    const ag = g.createRadialGradient(auraX, auraY, 6 * sc, auraX, auraY, auraR);
    ag.addColorStop(0, 'rgba(168, 247, 203, 0.34)');
    ag.addColorStop(0.52, 'rgba(43, 182, 115, 0.18)');
    ag.addColorStop(1, 'rgba(43, 182, 115, 0)');
    g.fillStyle = ag;
    g.beginPath();
    g.ellipse(auraX, auraY, auraR * 1.12, auraR * 0.88, -0.1, 0, TAU);
    g.fill();
    g.restore();

    // 2. Subtle misty swaying bamboo-frond silhouette aura behind the dock stance
    g.save();
    g.translate(dockX - 24 * sc, dockY + 2 * sc);
    for (let s = 0; s < 3; s++) {
      const sway = Math.sin(t * (1.45 + s * 0.28) + s * 1.9) * 0.07;
      const sx = (-22 + s * 22) * sc;
      const sh = (64 + (s === 1 ? 24 : s * 8)) * sc;
      g.save();
      g.translate(sx, 0);
      g.rotate(-0.08 + s * 0.07 + sway);

      // Translucent celadon stalk with segmented bamboo nodes
      g.strokeStyle = s === 1 ? 'rgba(43, 182, 115, 0.26)' : 'rgba(92, 224, 155, 0.20)';
      g.lineWidth = (3.6 - s * 0.5) * sc;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(4 * sc, -sh * 0.5, 2 * sc, -sh);
      g.stroke();

      // Bamboo node knots + paired delicate leaves
      for (let k = 1; k <= 2; k++) {
        const ny = -sh * (k * 0.36);
        g.strokeStyle = 'rgba(21, 109, 71, 0.28)';
        g.lineWidth = 1.6 * sc;
        g.beginPath();
        g.moveTo(-2.5 * sc, ny);
        g.lineTo(5.5 * sc, ny);
        g.stroke();
        drawBambooLeaf(
          g,
          (k % 2 ? 10 : -8) * sc,
          ny - 3 * sc,
          13 * sc,
          4.2 * sc,
          (k % 2 ? -0.35 : -2.65) + sway * 2,
          0.9,
          0.32,
          false
        );
      }
      g.restore();
    }
    g.restore();

    // 3. Three layered tapered calligraphic emerald wind-scroll ribbons swirling around Koma!
    for (let r = 0; r < 3; r++) {
      const phase = t * (1.85 + r * 0.35) + r * 2.15;
      const pts = [];
      const segs = 12;
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const ang = phase * 0.5 + u * Math.PI * 1.45 + r * 1.2;
        const rx = (34 + r * 15 + u * 22) * sc;
        const ry = (16 + r * 8) * sc;
        const px = auraX + Math.cos(ang) * rx + u * 16 * sc;
        const py = dockY - 8 * sc - u * (54 + r * 12) * sc + Math.sin(ang) * ry;
        pts.push([px, py]);
      }
      const isPinkAccent = r === 2 && tierCount >= 4;
      drawTaperedWindRibbon(
        g,
        pts,
        (3.8 - r * 0.6) * sc,
        isPinkAccent ? 'rgba(255, 183, 216, 0.42)' : 'rgba(92, 224, 155, 0.42)',
        isPinkAccent ? 'rgba(255, 255, 255, 0.65)' : 'rgba(239, 255, 246, 0.72)',
        'rgba(29, 26, 74, 0.22)',
        0.58 + 0.24 * Math.sin(t * 2.4 + r * 1.7)
      );
    }

    // 4. Drifting celadon bamboo leaves & pale sakura petals caught in the sword-breeze
    for (let i = 0; i < breezePool.length; i++) {
      const p = breezePool[i];
      const px = p.x * W;
      const py = p.y * H;
      const tumble = 0.44 + 0.56 * Math.abs(Math.cos(t * 3.6 + p.ph));
      const edgeAlpha = clamp(Math.min(p.x * 7, (1.05 - p.x) * 7), 0, 1);
      if (edgeAlpha <= 0.02) continue;

      if (p.isPetal) {
        drawSakuraPetal(g, px, py, p.size * 0.72, p.rot, tumble, 0.72 * edgeAlpha, false);
      } else {
        drawBambooLeaf(g, px, py, p.size * 1.45, p.size * 0.48, p.rot, tumble, 0.76 * edgeAlpha, i % 4 === 0);
      }
    }

    // ═══ 4pc+: Synchronized Twin-Shadow Reflection Shimmer Linking Dual Bobbers ═══
    if (tierCount >= 4 && lines.length >= 2) {
      const l0 = lines[0];
      const l1 = lines[1];
      if (l0 && l1 && l0.phase !== 'idle' && l1.phase !== 'idle') {
        const p0 = getLineBobberPos(l0, W, H, t);
        const p1 = getLineBobberPos(l1, W, H, t);
        const bothActive = l0.phase !== 'casting' && l1.phase !== 'casting';
        const linkAlpha = bothActive ? 1.0 : 0.42;
        const eitherBiting = l0.phase === 'biting' || l1.phase === 'biting';

        const dx = p1.x - p0.x;
        const dy = p1.y - p0.y;
        const span = Math.hypot(dx, dy);

        if (span > 18) {
          const ux = dx / span;
          const uy = dy / span;
          const nx = -uy;
          const ny = ux;

          // A. Underwater twin-shadow brushed reflections descending beneath each bobber
          for (let b = 0; b < 2; b++) {
            const bp = b === 0 ? p0 : p1;
            const reflY = Math.max(waterY + 4, bp.y + 8);
            const depthH = 28 * sc;
            for (let k = 0; k < 5; k++) {
              const frac = k / 4;
              const ry = reflY + frac * depthH;
              const sway = Math.sin(t * 4.2 - frac * 3.5 + b * Math.PI) * (5 + frac * 7);
              const rw = (18 - frac * 11) * sc;
              g.strokeStyle = k === 0
                ? 'rgba(217, 56, 74, 0.34)'
                : (b === 0 ? 'rgba(43, 182, 115, 0.32)' : 'rgba(255, 145, 198, 0.34)');
              g.lineWidth = (3.4 - frac * 1.8) * sc;
              g.lineCap = 'round';
              g.globalAlpha = (1 - frac * 0.65) * linkAlpha;
              g.beginPath();
              g.moveTo(bp.x + sway - rw, ry);
              g.quadraticCurveTo(bp.x + sway, ry + 2.2, bp.x + sway + rw, ry);
              g.stroke();
            }
            g.globalAlpha = 1;

            // Synchronized twin sumi-e ink-wash ripples around both bobbers
            const syncProg = (t * (eitherBiting ? 1.1 : 0.55) + b * 0.08) % 1;
            const rRad = (24 + easeOutCubic(syncProg) * 34) * sc;
            drawSumiEnsoRipple(
              g,
              bp.x,
              bp.y + 7,
              rRad,
              rRad * 0.34,
              (b === 0 ? 1 : -1) * t * 0.7,
              Math.sin(syncProg * Math.PI) * 0.46 * linkAlpha,
              INK,
              b === 0 ? PAL.celadon : PAL.sakuraSoft
            );
          }

          // B. Interlocking twin-shadow water-shimmer ribbons linking both bobbers!
          for (let strand = 0; strand < 2; strand++) {
            const pts = [];
            const steps = 16;
            const sign = strand === 0 ? 1 : -1;
            for (let i = 0; i <= steps; i++) {
              const u = i / steps;
              const env = Math.sin(u * Math.PI);
              const wave = Math.sin(u * TAU * 1.5 - t * (eitherBiting ? 5.6 : 2.8) * sign) * (10 + (eitherBiting ? 5 : 0)) * env;
              // Compress normal vertically to respect water perspective plane
              const sx = lerp(p0.x, p1.x, u) + nx * wave * 0.65;
              const sy = lerp(p0.y + 7, p1.y + 7, u) + ny * wave * 0.38 + sign * 2.5 * env;
              pts.push([sx, sy]);
            }

            drawTaperedWindRibbon(
              g,
              pts,
              (strand === 0 ? 4.4 : 3.2) * sc,
              strand === 0 ? 'rgba(29, 26, 74, 0.24)' : 'rgba(168, 247, 203, 0.44)',
              strand === 0 ? 'rgba(255, 165, 208, 0.58)' : '#ffffff',
              strand === 0 ? 'rgba(29, 26, 74, 0.38)' : null,
              0.78 * linkAlpha
            );
          }

          // C. Gliding yin-yang resonance motes & delicate ink crescents traveling between bobbers
          for (let m = 0; m < 2; m++) {
            const mu = (t * (eitherBiting ? 0.92 : 0.46) + m * 0.5) % 1;
            const uPos = m === 0 ? mu : 1 - mu;
            const mx = lerp(p0.x, p1.x, uPos);
            const my = lerp(p0.y + 7, p1.y + 7, uPos) + Math.sin(uPos * Math.PI * 3 - t * 4) * 3.5;
            const mAlpha = Math.sin(mu * Math.PI) * 0.85 * linkAlpha;

            drawKatanaGlint(
              g,
              mx,
              my,
              (eitherBiting ? 10 : 7.5) * sc,
              Math.atan2(dy, dx),
              '#ffffff',
              m === 0 ? PAL.celadon : PAL.sakura,
              mAlpha
            );
          }
        }
      }
    }

    g.restore();
  }

  // ─── 5. FRONT LAYER (CAST GUSTS, CATCH INK, & 7pc IAIDO ULTIMATE) ───────

  function drawFront(g, W, H, ctx = {}) {
    const t = ctx.t ?? time;
    const sc = ctx.actorScale || 1;
    const dockX = ctx.dockX ?? W * 0.2;
    const dockY = ctx.dockY ?? H * 0.56;

    g.save();

    // 1. Delicate cast wind-gust & pink katana-flick arcs
    for (let i = 0; i < castGusts.length; i++) {
      const c = castGusts[i];
      const k = clamp(c.t / c.dur, 0, 1);
      const cx = c.xNorm * W;
      const cy = c.yNorm * H;

      drawAnimeSlash(g, cx, cy, {
        radius: 58 * sc,
        angle: -0.26,
        sweep: 1.35,
        thickness: 10.5 * sc,
        progress: k,
        coreColor: '#ffffff',
        midColor: PAL.sakuraSoft,
        edgeColor: PAL.celadon,
        inkColor: INK,
      });

      // Twin bamboo-breeze slipstream ribbons shooting out along cast direction
      const gustFade = Math.sin(k * Math.PI);
      for (let r = 0; r < 2; r++) {
        const pts = [];
        const reach = (28 + easeOutCubic(k) * 76) * sc;
        for (let s = 0; s <= 7; s++) {
          const u = s / 7;
          pts.push([
            cx + u * reach + r * 10 * sc,
            cy + (r === 0 ? -12 : 8) * sc + Math.sin(u * Math.PI * 1.4 - k * 5 + r) * 8 * sc,
          ]);
        }
        drawTaperedWindRibbon(
          g,
          pts,
          2.8 * sc,
          r === 0 ? 'rgba(168, 247, 203, 0.65)' : 'rgba(255, 183, 216, 0.58)',
          '#ffffff',
          null,
          gustFade * 0.85
        );
      }
    }

    // 2. Light sumi-e ink & jade-sakura catch sparkles
    for (let i = 0; i < catchSparks.length; i++) {
      const s = catchSparks[i];
      const k = clamp(s.t / s.dur, 0, 1);
      const sx = s.xNorm * W;
      const sy = s.yNorm * H;
      const inv = 1 - easeInCubic(k);

      // Crisp small calligraphic ink brush ring
      drawSumiEnsoRipple(
        g,
        sx,
        sy,
        (16 + easeOutCubic(k) * 38) * sc,
        (9 + easeOutCubic(k) * 18) * sc,
        s.seed + k * 0.9,
        inv * 0.68,
        INK,
        PAL.celadon
      );

      // Flying sumi-e ink droplets & tiny emerald-pink glints
      for (let d = 0; d < 6; d++) {
        const ang = (d / 6) * TAU + hash2(s.seed, d * 5.3) * 0.7;
        const dist = (10 + easeOutCubic(k) * (36 + hash2(d, s.seed) * 26)) * sc;
        const dx = sx + Math.cos(ang) * dist;
        const dy = sy + Math.sin(ang) * dist * 0.65 - Math.sin(k * Math.PI) * 12 * sc;
        if (d % 2 === 0) {
          // Tapered ink splash bead
          g.save();
          g.translate(dx, dy);
          g.rotate(ang);
          g.globalAlpha = inv * 0.85;
          g.fillStyle = INK;
          g.beginPath();
          g.ellipse(0, 0, (4.2 * inv + 0.8) * sc, (1.8 * inv + 0.4) * sc, 0, 0, TAU);
          g.fill();
          g.restore();
        } else {
          drawKatanaGlint(
            g,
            dx,
            dy,
            (8.5 * Math.sin(k * Math.PI)) * sc,
            ang,
            '#ffffff',
            d === 1 ? PAL.sakura : PAL.celadon,
            inv
          );
        }
      }
    }

    // 3. 7pc ULTIMATE — 【居合·水切斩】 (Multi-Beat Samurai Anime Iaido Sequence, 0.85s)
    for (let i = 0; i < iaidoAnims.length; i++) {
      drawIaidoSequence(g, W, H, dockX, dockY, sc, iaidoAnims[i], t);
    }

    g.restore();
  }

  /**
   * Renders all 3 orchestrated Sakuga beats of 【居合·水切斩】 (0.00–0.14s, 0.14–0.45s, 0.45–0.85s).
   */
  function drawIaidoSequence(g, W, H, dockX, dockY, sc, anim, t) {
    const elapsed = anim.t;
    const tx = anim.xNorm * W;
    const ty = anim.yNorm * H;
    const kx = dockX + 14 * sc;
    const ky = dockY - 22 * sc;
    const slashAngle = -0.38;
    const chestSlice = !!anim.chestSlice;

    // ─── BEAT 1 (0.00s – 0.14s): ANTICIPATION FLASH & GHOST DASH SILHOUETTE ───
    if (elapsed < BEAT1_END + 0.04) {
      const b1 = clamp(elapsed / BEAT1_END, 0, 1);
      const tailFade = elapsed > BEAT1_END ? 1 - (elapsed - BEAT1_END) / 0.04 : 1;

      // 1a. Brief manga ink concentration lines snapping inward toward the target
      drawSpeedLines(g, W, H, {
        cx: tx,
        cy: ty,
        innerR: Math.min(W, H) * (0.44 - easeOutCubic(b1) * 0.16),
        count: 42,
        color: INK,
        alpha: Math.sin(b1 * Math.PI) * 0.42 * tailFade,
        time: t * 3,
        thickness: 3.6,
      });

      // 1b. Gleaming white-pink katana glint star right at Koma's paw / scabbard hilt!
      const glintPop = b1 < 0.45 ? easeOutBack(b1 / 0.45) : 1 - (b1 - 0.45) * 0.55;
      drawKatanaGlint(
        g,
        kx,
        ky,
        (46 + (chestSlice ? 14 : 0)) * sc * Math.max(0.1, glintPop),
        -0.22 + b1 * 0.35,
        '#ffffff',
        chestSlice ? PAL.gold : PAL.sakura,
        clamp(glintPop, 0, 1) * tailFade
      );

      // Concentric hilt shock-ring snap
      if (b1 < 0.85) {
        const ringK = clamp(b1 / 0.85, 0, 1);
        g.save();
        g.strokeStyle = PAL.sakuraSoft;
        g.lineWidth = Math.max(1, (3.2 * (1 - ringK)) * sc);
        g.globalAlpha = (1 - ringK) * 0.85 * tailFade;
        g.beginPath();
        g.arc(kx, ky, (10 + easeOutCubic(ringK) * 34) * sc, 0, TAU);
        g.stroke();
        g.restore();
      }

      // 1c. Ghost afterimage samurai dash silhouettes lunging from Koma toward the catch!
      const dashEase = easeInCubic(b1);
      const endX = tx - 44 * sc;
      const endY = ty - 8 * sc;
      const dashAng = Math.atan2(endY - dockY, endX - dockX);

      for (let gi = 0; gi < 3; gi++) {
        const lag = clamp(dashEase - gi * 0.16, 0, 1);
        if (lag <= 0.02) continue;
        const gx = lerp(dockX, endX, lag);
        const gy = lerp(dockY, endY, lag) - Math.sin(lag * Math.PI) * 26 * sc;
        const gAlpha = (0.56 - gi * 0.14) * Math.sin(clamp(b1 * 1.15, 0, 1) * Math.PI) * tailFade;
        drawSamuraiDashGhost(
          g,
          gx,
          gy,
          sc * (0.94 - gi * 0.06),
          clamp(dashAng * 0.45, -0.3, 0.35),
          gi === 0 ? 'rgba(29, 26, 74, 0.68)' : (gi === 1 ? 'rgba(43, 182, 115, 0.46)' : 'rgba(255, 95, 168, 0.36)'),
          gi === 0 ? PAL.sakura : PAL.celadonLight,
          gAlpha
        );
      }

      // 1d. Razor anticipation sight-flash right before release (b1 > 0.68)
      if (b1 > 0.68) {
        const flashK = (b1 - 0.68) / 0.32;
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.strokeStyle = '#ffffff';
        g.lineWidth = (1.5 + flashK * 2.5) * sc;
        g.globalAlpha = flashK * 0.9 * tailFade;
        g.beginPath();
        g.moveTo(kx, ky);
        g.lineTo(tx + 36 * sc, ty - 14 * sc);
        g.stroke();
        g.restore();
      }
    }

    // ─── BEAT 2 (0.14s – 0.45s): GIANT CRESCENT SLASH + PARTED WATER WALL + シュッ! ───
    if (elapsed >= BEAT1_END && elapsed <= BEAT2_END + 0.10) {
      const b2 = clamp((elapsed - BEAT1_END) / (BEAT2_END - BEAT1_END), 0, 1);
      const postFade = elapsed > BEAT2_END ? 1 - (elapsed - BEAT2_END) / 0.10 : 1;

      const slashR = clamp(Math.min(W, H) * 0.31, 118, 210);

      // 2a. Localized high-contrast Sakuga blade flash behind the crescent on the ignition frame
      if (b2 < 0.22) {
        const ign = 1 - b2 / 0.22;
        g.save();
        g.globalCompositeOperation = 'lighter';
        const flashGrad = g.createRadialGradient(tx, ty - 14 * sc, 4, tx, ty - 14 * sc, slashR * 0.95);
        flashGrad.addColorStop(0, `rgba(255, 255, 255, ${0.78 * ign})`);
        flashGrad.addColorStop(0.45, `rgba(255, 130, 192, ${0.44 * ign})`);
        flashGrad.addColorStop(0.8, `rgba(92, 224, 155, ${0.24 * ign})`);
        flashGrad.addColorStop(1, 'rgba(92, 224, 155, 0)');
        g.fillStyle = flashGrad;
        g.beginPath();
        g.arc(tx, ty - 14 * sc, slashR * 0.95, 0, TAU);
        g.fill();
        g.restore();
      }

      // 2b. Towering vertical sheet of sunlit water parted cleanly by the katana cut!
      const wallProg = clamp(b2 * 1.08, 0, 1);
      const wallSurge = Math.sin(clamp(wallProg / 0.92, 0, 1) * Math.PI);
      const partGap = (12 + easeOutCubic(wallProg) * 44) * sc;
      const wallH = (86 + (chestSlice ? 26 : 0)) * sc;

      // Twin parted anime water crowns flanking left & right of the cut seam
      g.save();
      g.globalAlpha = postFade;
      drawAnimeSplashCrown(g, tx - partGap * 0.72, ty + 6 * sc, clamp(wallProg * 0.95, 0.01, 0.99), {
        width: 68 * sc,
        height: wallH * 0.88,
        fill: PAL.waterLit,
        mid: PAL.waterMid,
        shade: PAL.waterShade,
        outline: INK,
        seed: anim.seed + 3,
      });
      drawAnimeSplashCrown(g, tx + partGap * 0.72, ty - 4 * sc, clamp(wallProg * 0.92, 0.01, 0.99), {
        width: 72 * sc,
        height: wallH * 0.96,
        fill: PAL.waterLit,
        mid: PAL.waterMid,
        shade: PAL.waterShade,
        outline: INK,
        seed: anim.seed + 11,
      });

      // Towering sunlit vertical curtain plumes arcing dramatically away from the cut plane
      for (const side of [-1, 1]) {
        const lean = side * (22 + easeOutCubic(wallProg) * 34) * sc;
        const topY = ty - wallH * (0.45 + wallSurge * 0.78);
        const baseX = tx + side * partGap * 0.55;
        const p = new Path2D();
        p.moveTo(baseX - side * 8 * sc, ty + 4 * sc);
        p.bezierCurveTo(
          baseX + side * 6 * sc,
          ty - wallH * 0.42 * wallSurge,
          baseX + lean * 0.72,
          topY + 18 * sc,
          baseX + lean,
          topY
        );
        p.bezierCurveTo(
          baseX + lean * 1.18,
          topY + 26 * sc,
          baseX + side * 32 * sc,
          ty - wallH * 0.25 * wallSurge,
          baseX + side * 26 * sc,
          ty + 5 * sc
        );
        p.closePath();

        const wGrad = g.createLinearGradient(baseX, topY, baseX, ty + 5 * sc);
        wGrad.addColorStop(0, '#ffffff');
        wGrad.addColorStop(0.32, PAL.waterLit);
        wGrad.addColorStop(0.75, 'rgba(123, 230, 255, 0.82)');
        wGrad.addColorStop(1, 'rgba(38, 148, 204, 0.65)');
        g.fillStyle = wGrad;
        g.globalAlpha = 0.88 * wallSurge * postFade;
        g.fill(p);
        g.strokeStyle = INK;
        g.lineWidth = 2.0 * sc;
        g.stroke(p);
      }

      // Sunlit airborne droplets & sliced bamboo leaves spraying along the towering sheet
      for (let d = 0; d < 14; d++) {
        const h0 = hash2(anim.seed + d * 4.7, 1.3);
        const h1 = hash2(anim.seed + d * 8.1, 6.7);
        const side = d % 2 === 0 ? -1 : 1;
        const spreadX = side * (16 + h0 * 66) * sc * easeOutCubic(wallProg);
        const riseY = (24 + h1 * wallH * 1.18) * Math.sin(clamp(wallProg * 0.92, 0, 1) * Math.PI);
        const dx = tx + spreadX;
        const dy = ty - riseY;
        if (d % 3 === 0) {
          drawBambooLeaf(
            g,
            dx,
            dy,
            (10 + h0 * 6) * sc,
            (3.4 + h1 * 1.6) * sc,
            slashAngle + side * (0.4 + wallProg * 2.2),
            0.6 + 0.4 * Math.abs(Math.cos(wallProg * 6 + d)),
            wallSurge * postFade,
            true
          );
        } else {
          // Glistening sunlit water droplet with golden specular dot
          const dr = (2.4 + h1 * 2.8) * sc * (1 - wallProg * 0.35);
          g.save();
          g.translate(dx, dy);
          g.rotate(side * 0.45 - Math.PI * 0.5);
          g.globalAlpha = wallSurge * postFade;
          g.fillStyle = d % 4 === 1 ? PAL.goldCore : PAL.waterLit;
          g.strokeStyle = INK;
          g.lineWidth = 1.1;
          g.beginPath();
          g.moveTo(-dr * 2.1, 0);
          g.quadraticCurveTo(0, -dr, dr, 0);
          g.quadraticCurveTo(0, dr, -dr * 2.1, 0);
          g.closePath();
          g.fill();
          g.stroke();
          g.restore();
        }
      }
      g.restore();

      // 2c. Giant Sweeping Multi-Layered Pink / Emerald / White Anime Slash Crescent!
      if (b2 < 0.99) {
        // Outer Emerald Bamboo-Wind Crescent
        drawAnimeSlash(g, tx, ty - 14 * sc, {
          radius: slashR * 1.07,
          angle: slashAngle - 0.04,
          sweep: 2.12,
          thickness: 34 * sc,
          progress: clamp(b2 * 0.96, 0, 1),
          coreColor: PAL.silkWhite,
          midColor: PAL.bamboo,
          edgeColor: PAL.jadeDeep,
          inkColor: INK,
        });

        // Primary Sakura-Pink Katana Crescent
        drawAnimeSlash(g, tx, ty - 14 * sc, {
          radius: slashR,
          angle: slashAngle,
          sweep: 2.02,
          thickness: 27 * sc,
          progress: b2,
          coreColor: '#ffffff',
          midColor: PAL.sakura,
          edgeColor: PAL.sakuraDeep,
          inkColor: INK,
        });

        // Razor White-Gold Inner Cutting Edge
        drawAnimeSlash(g, tx, ty - 14 * sc, {
          radius: slashR * 0.95,
          angle: slashAngle + 0.03,
          sweep: 1.92,
          thickness: 12 * sc,
          progress: clamp(b2 * 1.06, 0, 1),
          coreColor: '#ffffff',
          midColor: PAL.goldCore,
          edgeColor: PAL.sakuraSoft,
          inkColor: null,
        });

        // Sumi-e calligraphy dry-brush ink whip arcs trailing outer slash edge
        const cx = tx + Math.cos(slashAngle + Math.PI * 0.5) * slashR;
        const cy = ty - 14 * sc + Math.sin(slashAngle + Math.PI * 0.5) * slashR;
        const apex = slashAngle - Math.PI * 0.5;
        const inkTail = easeInCubic(clamp((b2 - 0.18) / 0.82, 0, 1));
        const inkHead = easeOutCubic(clamp(b2 / 0.48, 0, 1));
        if (inkHead - inkTail > 0.05) {
          g.save();
          g.strokeStyle = INK;
          g.lineCap = 'round';
          g.lineWidth = 3.0 * sc * (1 - b2 * 0.5);
          g.globalAlpha = (1 - b2 * 0.65) * 0.82;
          g.beginPath();
          g.arc(
            cx,
            cy,
            slashR + 22 * sc,
            apex - 1.05 + 2.1 * inkTail,
            apex - 1.05 + 2.1 * inkHead
          );
          g.stroke();
          g.restore();
        }
      }

      // 2d. `シュッ!` Japanese Calligraphy SFX Stamp!
      const stampPop = b2 < 0.24 ? easeOutBack(b2 / 0.24) : 1.0;
      const stampAlpha = (b2 > 0.8 ? 1 - (b2 - 0.8) / 0.2 : 1) * postFade;
      const stampX = clamp(tx + 56 * sc, 96, W - 96);
      const stampY = clamp(ty - 78 * sc, 58, H - 56);
      drawKanjiStamp(g, 'shu', stampX, stampY, {
        scale: (0.86 + (chestSlice ? 0.1 : 0)) * sc * Math.max(0.05, stampPop),
        rot: -0.18 + Math.sin(b2 * 14) * 0.025,
        fill: INK,
        fillEnd: PAL.sakura,
        outline: '#ffffff',
        outerOutline: INK,
        halftone: true,
        alpha: clamp(stampAlpha, 0, 1),
      });
    }

    // ─── BEAT 3 (0.45s – 0.85s): SHEATH-CLICK WATER SPLIT & GOLDEN SCALE SHATTER ───
    if (elapsed >= BEAT2_END) {
      const b3 = clamp((elapsed - BEAT2_END) / (IAIDO_DUR - BEAT2_END), 0, 1);

      // 3a. Crisp samurai "sheath-click" glint right at Koma's hip scabbard!
      if (b3 < 0.42) {
        const clickK = b3 / 0.42;
        const clickEnv = Math.sin(clickK * Math.PI);
        drawKatanaGlint(
          g,
          kx,
          ky,
          32 * sc * clickEnv,
          0.12 + clickK * 0.4,
          '#ffffff',
          PAL.gold,
          clickEnv
        );
        // Tiny golden click ring
        g.save();
        g.strokeStyle = PAL.gold;
        g.lineWidth = Math.max(0.8, 2.4 * (1 - clickK) * sc);
        g.globalAlpha = (1 - clickK) * 0.9;
        g.beginPath();
        g.arc(kx, ky, (6 + easeOutCubic(clickK) * 24) * sc, 0, TAU);
        g.stroke();
        g.restore();
      }

      // 3b. Delayed Dramatic Glowing Water-Split Line Across the Sliced Surface
      const seamHalfLen = (112 + (chestSlice ? 34 : 0)) * sc;
      const seamAng = -0.17; // Foreshortened water-surface cut angle
      const sx0 = tx - Math.cos(seamAng) * seamHalfLen;
      const sy0 = ty - Math.sin(seamAng) * seamHalfLen;
      const sx1 = tx + Math.cos(seamAng) * seamHalfLen;
      const sy1 = ty + Math.sin(seamAng) * seamHalfLen;
      const snx = -Math.sin(seamAng);
      const sny = Math.cos(seamAng);

      // Seam flashes open sharply at b3 = 0..0.25, then shatters cleanly by b3 = 0.72
      const seamOpen = easeOutCubic(clamp(b3 / 0.18, 0, 1));
      const seamFade = b3 < 0.28 ? 1 : 1 - easeInCubic(clamp((b3 - 0.28) / 0.48, 0, 1));

      if (seamFade > 0.01) {
        const gapW = (6.5 + seamOpen * 10.5) * sc * seamFade;

        // Deep sumi-jade parted water cleft underneath
        g.save();
        g.globalAlpha = 0.62 * seamFade;
        g.fillStyle = INK;
        g.beginPath();
        g.moveTo(sx0, sy0);
        g.quadraticCurveTo(tx + snx * gapW, ty + sny * gapW, sx1, sy1);
        g.quadraticCurveTo(tx - snx * gapW, ty - sny * gapW, sx0, sy0);
        g.closePath();
        g.fill();

        // Peeling sunlit white foam lips along both severed water edges
        g.strokeStyle = PAL.waterLit;
        g.lineWidth = 2.6 * sc * seamFade;
        g.globalAlpha = 0.9 * seamFade;
        g.beginPath();
        g.moveTo(sx0, sy0);
        g.quadraticCurveTo(tx + snx * gapW * 1.08, ty + sny * gapW * 1.08, sx1, sy1);
        g.moveTo(sx0, sy0);
        g.quadraticCurveTo(tx - snx * gapW * 1.08, ty - sny * gapW * 1.08, sx1, sy1);
        g.stroke();

        // Blazing incandescent katana-split light beam running across the water seam!
        g.globalCompositeOperation = 'lighter';
        const seamGrad = g.createLinearGradient(sx0, sy0, sx1, sy1);
        seamGrad.addColorStop(0, 'rgba(255, 95, 168, 0)');
        seamGrad.addColorStop(0.22, PAL.sakura);
        seamGrad.addColorStop(0.5, PAL.goldCore);
        seamGrad.addColorStop(0.78, PAL.celadon);
        seamGrad.addColorStop(1, 'rgba(92, 224, 155, 0)');
        g.strokeStyle = seamGrad;
        g.lineWidth = (10.5 * seamFade) * sc;
        g.globalAlpha = 0.85 * seamFade;
        g.beginPath();
        g.moveTo(sx0, sy0);
        g.lineTo(sx1, sy1);
        g.stroke();

        // Razor white core cut line
        g.strokeStyle = '#ffffff';
        g.lineWidth = (3.4 * seamFade) * sc;
        g.globalAlpha = seamFade;
        g.beginPath();
        g.moveTo(sx0, sy0);
        g.lineTo(sx1, sy1);
        g.stroke();
        g.restore();

        // Central glint star right where the seam splits open!
        if (b3 < 0.35) {
          const midFlash = Math.sin((b3 / 0.35) * Math.PI);
          drawKatanaGlint(g, tx, ty, (38 + (chestSlice ? 18 : 0)) * sc * midFlash, seamAng, '#ffffff', PAL.gold, midFlash);
        }
      }

      // 3c. Shattering Into Shimmering Golden Fish-Scale Sparkles!
      const scaleCount = chestSlice ? 22 : 16;
      for (let si = 0; si < scaleCount; si++) {
        const h0 = hash2(anim.seed + si * 5.1, 2.9);
        const h1 = hash2(anim.seed + si * 9.3, 7.1);
        const h2 = hash2(anim.seed + si * 3.7, 11.4);

        const delay = h0 * 0.22;
        const sk = clamp((b3 - delay) / (1 - delay), 0, 1);
        if (sk <= 0.01 || sk >= 0.99) continue;

        // Distributed along the sliced water line, lifting & swirling away as scales!
        const uLine = (si + 0.5) / scaleCount;
        const bx = lerp(sx0, sx1, uLine);
        const by = lerp(sy0, sy1, uLine);
        const lift = easeOutCubic(sk) * (34 + h1 * 58) * sc;
        const driftX = (h2 - 0.5) * 44 * sc * sk + Math.sin(sk * 7 + si) * 8 * sc;
        const scaleAlpha = sk < 0.18 ? sk / 0.18 : 1 - easeInCubic((sk - 0.18) / 0.82);
        const shimmer = 0.55 + 0.45 * Math.sin(sk * 18 + si * 2.3);

        drawFishScaleSparkle(
          g,
          bx + driftX,
          by - lift,
          (4.6 + h1 * 3.8 + (chestSlice ? 1.4 : 0)) * sc * (0.75 + 0.25 * (1 - sk)),
          (h2 - 0.5) * 2.4 + sk * (si % 2 ? 2.2 : -2.2),
          shimmer,
          scaleAlpha
        );
      }

      // 3d. EXTRA CHEST-SLICE CLIMAX: Golden Sakura Starburst + `ドン!` Stamp!
      if (chestSlice && b3 >= 0.04) {
        const ck = clamp((b3 - 0.04) / 0.96, 0, 1);

        // Radiant Golden Sakura Starburst
        if (ck < 0.88) {
          drawStarburst(g, tx, ty - 22 * sc, {
            radius: 76 * sc,
            spikes: 15,
            rot: anim.seed * 0.37 + ck * 0.18,
            progress: clamp(ck / 0.88, 0, 1),
            coreColor: PAL.goldCore,
            shadeColor: PAL.gold,
            accentColor: PAL.sakura,
            inkColor: INK,
          });
        }

        // Orbiting ring of golden-rimmed sakura petals bursting from the sliced treasure chest!
        const petalBurstN = 10;
        const petalFade = 1 - easeInCubic(clamp((ck - 0.35) / 0.65, 0, 1));
        if (petalFade > 0.02) {
          for (let pi = 0; pi < petalBurstN; pi++) {
            const pAng = (pi / petalBurstN) * TAU + ck * 1.4 + anim.seed;
            const pRad = (22 + easeOutCubic(ck) * 84) * sc;
            const px = tx + Math.cos(pAng) * pRad;
            const py = ty - 22 * sc + Math.sin(pAng) * pRad * 0.62;
            drawSakuraPetal(
              g,
              px,
              py,
              (7.2 * (1 - ck * 0.35)) * sc,
              pAng + 0.5,
              0.55 + 0.45 * Math.abs(Math.cos(ck * 8 + pi)),
              petalFade,
              true
            );
          }
        }

        // Punchy `ドン!` (DON!) Golden-Sakura Calligraphy Stamp!
        const donPop = ck < 0.22 ? easeOutBack(ck / 0.22) : 1.0;
        const donFade = ck > 0.72 ? 1 - easeInCubic((ck - 0.72) / 0.28) : 1;
        const donX = clamp(tx - 18 * sc, 98, W - 98);
        const donY = clamp(ty - 84 * sc, 64, H - 56);
        drawKanjiStamp(g, 'don', donX, donY, {
          scale: 1.08 * sc * Math.max(0.05, donPop),
          rot: -0.11 + Math.sin(ck * 18) * 0.022,
          fill: PAL.gold,
          fillEnd: PAL.sakura,
          outline: '#ffffff',
          outerOutline: INK,
          halftone: true,
          alpha: clamp(donFade, 0, 1),
        });
      }
    }
  }

  // ─── 6. EVENT DISPATCHER ─────────────────────────────────────────────────

  function onEvent(eventType, payload = {}, ctx = {}) {
    const W = ctx.W || 960;
    const H = ctx.H || 540;
    const sc = ctx.actorScale || 1;
    const dockX = ctx.dockX ?? W * 0.2;
    const dockY = ctx.dockY ?? H * 0.56;
    const vfx = ctx.vfx || null;

    if (eventType === 'cast') {
      const tip = getTipPos(ctx);
      pushBounded(castGusts, {
        xNorm: clamp(tip.x / W, 0.05, 0.95),
        yNorm: clamp(tip.y / H, 0.05, 0.95),
        t: 0,
        dur: 0.42,
        seed: nextSeed(),
      }, MAX_CAST_GUSTS);

      if (vfx) {
        // Bamboo leaf wind gust + pale sakura petals trailing the cast flick
        vfx.spawnParticles(tip.x, tip.y, {
          count: 7,
          kind: 'leaf',
          color: PAL.celadon,
          accent: PAL.jadeDeep,
          speed: 175,
          spread: 0.95,
          dir: -0.22,
          grav: 65,
          size: 5.5,
          life: 0.85,
        });
        vfx.spawnParticles(tip.x + 8 * sc, tip.y, {
          count: 5,
          kind: 'petal',
          color: PAL.sakuraPale,
          accent: PAL.sakura,
          speed: 155,
          spread: 1.15,
          dir: -0.18,
          grav: 48,
          size: 5.0,
          life: 0.92,
        });
      }
      return;
    }

    if (eventType === 'catch') {
      const xNorm = clamp(payload?.xNorm ?? payload?.line?.xNorm ?? 0.62, 0.1, 0.95);
      const yNorm = clamp(payload?.yNorm ?? payload?.line?.yNorm ?? 0.72, 0.1, 0.95);
      const cx = xNorm * W;
      const cy = yNorm * H;

      pushBounded(catchSparks, {
        xNorm,
        yNorm,
        t: 0,
        dur: 0.52,
        seed: nextSeed(),
      }, MAX_CATCH_SPARKS);

      if (vfx) {
        vfx.spawnKira(cx, cy - 14 * sc, {
          count: 3,
          radius: 9.5 * sc,
          color: PAL.silkWhite,
          accent: PAL.sakura,
          spread: 24 * sc,
          life: 0.52,
        });
        vfx.spawnParticles(cx, cy - 6 * sc, {
          count: 5,
          kind: 'ink',
          color: INK,
          accent: PAL.jadeDeep,
          speed: 140,
          spread: Math.PI * 1.25,
          dir: -Math.PI * 0.5,
          grav: 260,
          size: 3.6,
          life: 0.45,
        });
        vfx.spawnParticles(cx, cy - 10 * sc, {
          count: 4,
          kind: 'petal',
          color: PAL.sakuraPale,
          accent: PAL.sakura,
          speed: 115,
          spread: Math.PI * 1.4,
          dir: -Math.PI * 0.5,
          grav: 46,
          size: 4.8,
          life: 0.75,
        });
      }
      return;
    }

    if (eventType === 'iaido-slash') {
      const xNorm = clamp(payload?.xNorm ?? payload?.line?.xNorm ?? 0.62, 0.25, 0.92);
      const yNorm = clamp(payload?.yNorm ?? payload?.line?.yNorm ?? 0.72, 0.35, 0.90);
      const chestSlice = !!payload?.chestSlice;

      pushBounded(iaidoAnims, {
        xNorm,
        yNorm,
        chestSlice,
        t: 0,
        dur: IAIDO_DUR,
        seed: nextSeed(),
        beat2Fired: false,
        beat3Fired: false,
      }, MAX_IAIDO);

      // Immediate Beat 1 anticipation wind flurry off Koma's dock stance
      if (vfx) {
        vfx.spawnParticles(dockX + 12 * sc, dockY - 22 * sc, {
          count: 8,
          kind: 'leaf',
          color: PAL.celadon,
          accent: PAL.jadeDeep,
          speed: 220,
          spread: 0.85,
          dir: 0.08,
          grav: 60,
          size: 5.8,
          life: 0.82,
        });
        vfx.spawnParticles(dockX + 16 * sc, dockY - 26 * sc, {
          count: 6,
          kind: 'petal',
          color: PAL.sakuraPale,
          accent: PAL.sakura,
          speed: 200,
          spread: 1.0,
          dir: 0.05,
          grav: 45,
          size: 5.2,
          life: 0.88,
        });
      }
    }
  }

  return {
    id: 'set01_bamboo',
    update,
    drawLine,
    drawBobber,
    drawBack,
    drawFront,
    onEvent,
  };
}

export default createSetRenderer;
