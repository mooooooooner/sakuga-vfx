// Set 10: 【量子观测】 (Quantum Observation) — Studio-Grade Sakuga VFX Renderer
// Aesthetic: Science-Fantasy Anime (Steins;Gate × Mob Psycho 100 × Studio Trigger)
// Crisp #1d1a4a ink contours, razor electric cyan #00e5ff, phase-shifted sakura magenta #ff5fa8,
// crystal prism ivory #f4ffff, hard-edged geometric probability arcs & chromatic superposition ghosts.
// Strictly stage-canvas confined — zero window.SakugaFX or global DOM overlays.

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
  drawFractalLightning,
} from '../vfxEngine.js';

// ═══════════════════════════════════════════════════════════════════════════
//  PALETTE & BOUNDED POOL CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════

const PAL = {
  cyan: '#00e5ff',
  cyanDeep: '#008eb3',
  cyanPale: '#b8fbff',
  magenta: '#ff5fa8',
  magentaDeep: '#bd2670',
  magentaPale: '#ffc7e2',
  ivory: '#f4ffff',
  violet: '#5a4fd8',
  goldCore: '#fff9d6',
  gold: '#ffd84d',
  inkSoft: 'rgba(29, 26, 74, 0.34)',
  inkMid: 'rgba(29, 26, 74, 0.58)',
};

const MAX_COLLAPSE = 6;
const MAX_CAST_PULSES = 4;
const MAX_BITE_FLARES = 4;
const MAX_LEAPS = 3;
const SPARKLE_COUNT = 22;
const DOT_COUNT = 26;

const COLLAPSE_DUR = 0.78;
const SNAP_FRAC = 0.24; // |0⟩ & |1⟩ rings snap together into measurement flash at 24%
const CAST_DUR = 0.44;
const BITE_DUR = 0.56;
const LEAP_DUR = 0.96;

// ═══════════════════════════════════════════════════════════════════════════
//  PURE GEOMETRIC & CEL-SHADED ANIME DRAWING HELPERS (ZERO GC / NO Path2D)
// ═══════════════════════════════════════════════════════════════════════════

/** Crisp four-point cel-shaded diamond flash with optional chromatic split offset. */
function drawDiamondFlash(g, x, y, rx, ry, rot = 0, fill = PAL.ivory, outline = INK, lw = 2.0, alpha = 1) {
  if (alpha <= 0.01 || rx <= 0.5 || ry <= 0.5) return;
  g.save();
  g.globalAlpha *= clamp(alpha, 0, 1);
  g.translate(x, y);
  g.rotate(rot);
  g.beginPath();
  g.moveTo(0, -ry);
  g.quadraticCurveTo(rx * 0.16, -ry * 0.16, rx, 0);
  g.quadraticCurveTo(rx * 0.16, ry * 0.16, 0, ry);
  g.quadraticCurveTo(-rx * 0.16, ry * 0.16, -rx, 0);
  g.quadraticCurveTo(-rx * 0.16, -ry * 0.16, 0, -ry);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (outline && lw > 0) {
    g.strokeStyle = outline;
    g.lineWidth = lw;
    g.lineJoin = 'round';
    g.stroke();
  }
  g.restore();
}

/** Faceted cel-shaded crystal prism shard with two-tone refraction & ink contour. */
function drawPrismShard(g, x, y, len, wid, rot, litColor, shadeColor, alpha = 1) {
  if (alpha <= 0.01 || len <= 1) return;
  g.save();
  g.globalAlpha *= clamp(alpha, 0, 1);
  g.translate(x, y);
  g.rotate(rot);

  // Shaded lower facet
  g.beginPath();
  g.moveTo(len * 0.65, 0);
  g.lineTo(-len * 0.1, wid * 0.55);
  g.lineTo(-len * 0.6, 0);
  g.lineTo(-len * 0.1, -wid * 0.55);
  g.closePath();
  g.fillStyle = shadeColor;
  g.fill();

  // Lit upper facet
  g.beginPath();
  g.moveTo(len * 0.65, 0);
  g.lineTo(-len * 0.1, -wid * 0.55);
  g.lineTo(-len * 0.6, 0);
  g.lineTo(-len * 0.06, -wid * 0.06);
  g.closePath();
  g.fillStyle = litColor;
  g.fill();

  // Crisp ivory refraction ridge
  g.strokeStyle = PAL.ivory;
  g.lineWidth = Math.max(0.8, wid * 0.16);
  g.beginPath();
  g.moveTo(-len * 0.42, 0);
  g.lineTo(len * 0.48, -wid * 0.04);
  g.stroke();

  // Hard indigo ink contour
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1.0, wid * 0.22);
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(len * 0.65, 0);
  g.lineTo(-len * 0.1, wid * 0.55);
  g.lineTo(-len * 0.6, 0);
  g.lineTo(-len * 0.1, -wid * 0.55);
  g.closePath();
  g.stroke();

  g.restore();
}

/** Crisp rotating probability-dial ticks radiating around an ellipse or circle. */
function drawProbabilityTicks(g, x, y, rx, ry, rot, count, innerOff, majorLen, minorLen, colorA, colorB, phase = 0, lw = 1.6, alpha = 1) {
  if (alpha <= 0.01 || count <= 0 || rx <= 2) return;
  g.save();
  g.globalAlpha *= clamp(alpha, 0, 1);
  g.translate(x, y);
  g.rotate(rot);
  g.lineCap = 'round';

  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + phase;
    const isMajor = i % 4 === 0;
    const tLen = isMajor ? majorLen : minorLen;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const r0x = rx + innerOff;
    const r0y = ry + innerOff * (ry / Math.max(1, rx));
    const r1x = rx + innerOff + tLen;
    const r1y = ry + innerOff * (ry / Math.max(1, rx)) + tLen * (ry / Math.max(1, rx));

    g.strokeStyle = INK;
    g.lineWidth = (isMajor ? lw * 1.3 : lw * 0.9) + 1.4;
    g.beginPath();
    g.moveTo(ca * r0x, sa * r0y);
    g.lineTo(ca * r1x, sa * r1y);
    g.stroke();

    g.strokeStyle = isMajor ? PAL.ivory : (i % 2 === 0 ? colorA : colorB);
    g.lineWidth = isMajor ? lw * 1.15 : lw * 0.8;
    g.beginPath();
    g.moveTo(ca * r0x, sa * r0y);
    g.lineTo(ca * r1x, sa * r1y);
    g.stroke();
  }
  g.restore();
}

/** Hard-edged crisp ket label (`|0⟩`, `|1⟩`, `|ψ⟩`) rendered cleanly in anime HUD style. */
function drawKetBadge(g, label, x, y, size, fillColor, alpha = 1) {
  if (alpha <= 0.01 || size <= 4) return;
  g.save();
  g.globalAlpha *= clamp(alpha, 0, 1);
  g.translate(x, y);
  g.font = `900 ${Math.round(size)}px ui-monospace, "Cascadia Mono", Consolas, monospace`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.strokeStyle = INK;
  g.lineWidth = Math.max(2.2, size * 0.28);
  g.strokeText(label, 0, 0);
  g.fillStyle = fillColor;
  g.fillText(label, 0, 0);
  g.restore();
}

/**
 * Draws a single 3D-projected isometric Schrödinger crystal octahedron wireframe +
 * subtle cel-shaded front/back facets flanking the center (leaving bobber sprite crisp).
 */
function drawIsometricCrystalShell(g, x, y, radius, spinY, tiltX, alpha, highlightPhase) {
  if (alpha <= 0.01 || radius <= 2) return;

  // Octahedron vertices in local coordinates: top, bottom, 4 equatorial corners
  const cosY = Math.cos(spinY);
  const sinY = Math.sin(spinY);
  const cosX = Math.cos(tiltX);
  const sinX = Math.sin(tiltX);

  const proj = (vx, vy, vz) => {
    // Rotate around Y then X
    const x1 = vx * cosY - vz * sinY;
    const z1 = vx * sinY + vz * cosY;
    const y2 = vy * cosX - z1 * sinX;
    const z2 = vy * sinX + z1 * cosX;
    return [x + x1 * radius, y + y2 * radius, z2];
  };

  const eq = 0.94;
  const top = proj(0, -1.24, 0);
  const bot = proj(0, 1.18, 0);
  const ring = [
    proj(eq, 0, 0),
    proj(0, 0, eq),
    proj(-eq, 0, 0),
    proj(0, 0, -eq),
  ];

  const baseAlpha = g.globalAlpha * clamp(alpha, 0, 1);
  g.save();
  g.globalAlpha = baseAlpha;
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // Soft cel facet triangles on side wings only (high alpha edges, sheer center so sprite pops)
  for (let i = 0; i < 4; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % 4];
    const zMid = (a[2] + b[2]) * 0.5;
    const isFront = zMid >= 0;
    const col = i % 2 === 0 ? PAL.cyan : PAL.magenta;

    // Upper wing facet tint
    g.fillStyle = col;
    g.globalAlpha = baseAlpha * (isFront ? 0.14 : 0.08);
    g.beginPath();
    g.moveTo(top[0], top[1]);
    g.lineTo(a[0], a[1]);
    g.lineTo(b[0], b[1]);
    g.closePath();
    g.fill();

    // Lower wing facet tint
    g.globalAlpha = baseAlpha * (isFront ? 0.11 : 0.06);
    g.beginPath();
    g.moveTo(bot[0], bot[1]);
    g.lineTo(a[0], a[1]);
    g.lineTo(b[0], b[1]);
    g.closePath();
    g.fill();
  }

  // Crisp ink + neon wireframe edges (back edges thinner/dimmer, front edges razor sharp)
  const drawEdge = (p0, p1, col, isFront) => {
    const w = isFront ? 2.1 : 1.25;
    g.globalAlpha = baseAlpha * (isFront ? 0.92 : 0.45);
    g.strokeStyle = INK;
    g.lineWidth = w + 1.8;
    g.beginPath();
    g.moveTo(p0[0], p0[1]);
    g.lineTo(p1[0], p1[1]);
    g.stroke();

    g.strokeStyle = col;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(p0[0], p0[1]);
    g.lineTo(p1[0], p1[1]);
    g.stroke();
  };

  for (let i = 0; i < 4; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % 4];
    const edgeFront = (a[2] + b[2]) >= 0;
    const eqCol = i % 2 === 0 ? PAL.cyan : PAL.magenta;
    drawEdge(a, b, eqCol, edgeFront);
    drawEdge(top, a, a[2] >= 0 ? PAL.ivory : eqCol, a[2] >= 0);
    drawEdge(bot, a, a[2] >= 0 ? (i % 2 === 0 ? PAL.cyanPale : PAL.magentaPale) : eqCol, a[2] >= 0);
  }

  // Specular crystal vertex nodes on top, bottom & alternating equatorial tips
  const pulse = 0.72 + 0.28 * Math.sin(highlightPhase * 5.2);
  const verts = [
    [top, PAL.ivory, 3.0 * pulse],
    [bot, PAL.cyanPale, 2.5 * pulse],
    [ring[0], PAL.cyan, 2.4],
    [ring[2], PAL.magenta, 2.4],
  ];
  for (let i = 0; i < verts.length; i++) {
    const [pt, col, r] = verts[i];
    g.globalAlpha = baseAlpha * (pt[2] >= -0.15 ? 0.96 : 0.5);
    drawDiamondFlash(g, pt[0], pt[1], r * 1.45, r * 1.45, spinY * 0.4, col, INK, 1.0, 1);
  }

  g.restore();
}

/**
 * Draws a tilted atomic Bohr orbital ring split into crisp front/back arcs with
 * an orbiting electron bead and tapered phase ribbon.
 */
function drawBohrOrbital(g, x, y, rx, ry, rot, orbAngle, color, coreColor, lw, alpha, backHalfOnly = false, frontHalfOnly = false) {
  if (alpha <= 0.01 || rx <= 2) return;
  const startA = frontHalfOnly ? 0 : backHalfOnly ? Math.PI : 0;
  const endA = frontHalfOnly ? Math.PI : backHalfOnly ? TAU : TAU;

  const baseAlpha = g.globalAlpha * clamp(alpha, 0, 1);
  g.save();
  g.globalAlpha = baseAlpha;
  g.translate(x, y);
  g.rotate(rot);
  g.lineCap = 'round';

  // Crisp #1d1a4a ink shadow track
  g.strokeStyle = INK;
  g.lineWidth = lw + 1.8;
  g.globalAlpha = baseAlpha * (backHalfOnly ? 0.42 : 0.75);
  g.beginPath();
  g.ellipse(0, 0, rx, ry, 0, startA, endA);
  g.stroke();

  // Electric colored orbital shell
  g.strokeStyle = color;
  g.lineWidth = lw;
  g.globalAlpha = baseAlpha * (backHalfOnly ? 0.62 : 0.95);
  g.beginPath();
  g.ellipse(0, 0, rx, ry, 0, startA, endA);
  g.stroke();

  // Subtle dashed inner interference highlight along shell
  g.strokeStyle = coreColor;
  g.lineWidth = Math.max(0.7, lw * 0.42);
  g.setLineDash([7, 9]);
  g.beginPath();
  g.ellipse(0, 0, rx * 0.96, ry * 0.96, 0, startA, endA);
  g.stroke();
  g.setLineDash([]);

  // Orbiting electron bead + tapered trailing arc
  const ex = Math.cos(orbAngle) * rx;
  const ey = Math.sin(orbAngle) * ry;
  const eFront = Math.sin(orbAngle) >= 0;
  const drawElectron = (!backHalfOnly && !frontHalfOnly)
    || (frontHalfOnly && eFront)
    || (backHalfOnly && !eFront);

  if (drawElectron) {
    // Trail ribbon
    g.strokeStyle = color;
    g.lineWidth = lw * 1.35;
    g.globalAlpha = baseAlpha * 0.55;
    g.beginPath();
    g.ellipse(0, 0, rx, ry, 0, orbAngle - 0.62, orbAngle);
    g.stroke();

    // Glowing electron core
    g.save();
    g.globalCompositeOperation = 'lighter';
    const gr = lw * 3.8;
    const rg = g.createRadialGradient(ex, ey, 0, ex, ey, gr);
    rg.addColorStop(0, coreColor);
    rg.addColorStop(0.45, color);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg;
    g.globalAlpha = baseAlpha * 0.85;
    g.beginPath();
    g.arc(ex, ey, gr, 0, TAU);
    g.fill();
    g.restore();

    g.globalAlpha = baseAlpha;
    g.fillStyle = coreColor;
    g.strokeStyle = INK;
    g.lineWidth = 1.4;
    g.beginPath();
    g.arc(ex, ey, Math.max(2.6, lw * 1.5), 0, TAU);
    g.fill();
    g.stroke();
  }

  g.restore();
}

/**
 * Draws a subtle cel-shaded Koma phase-echo silhouette (chibi cat + prism beret + rod arc)
 * in pure offset superposition tones (`|0⟩` cyan or `|1⟩` magenta) behind Koma.
 */
function drawKomaPhaseEcho(g, x, y, sc, fillCol, rimCol, alpha, t, phaseOffset) {
  if (alpha <= 0.01) return;
  const bob = Math.sin(t * 2.8 + phaseOffset) * 2.6 * sc;
  const baseAlpha = g.globalAlpha * clamp(alpha, 0, 1);
  g.save();
  g.globalAlpha = baseAlpha;
  g.translate(x, y + bob);
  g.scale(sc, sc);
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // Curved cat tail
  g.beginPath();
  g.moveTo(-15, -18);
  g.quadraticCurveTo(-36, -24, -40, -40);
  g.quadraticCurveTo(-29, -32, -14, -26);
  g.closePath();

  // Seated chibi body + round head silhouette
  g.moveTo(-16, -2);
  g.bezierCurveTo(-20, -14, -18, -28, -11, -34);
  g.bezierCurveTo(-20, -42, -20, -58, -4, -63);
  g.bezierCurveTo(10, -64, 22, -52, 18, -36);
  g.bezierCurveTo(22, -26, 20, -10, 14, -2);
  g.closePath();

  g.fillStyle = fillCol;
  g.fill();
  g.strokeStyle = rimCol;
  g.lineWidth = 1.9;
  g.stroke();

  // Scholar's tilted prism beret crown silhouette
  g.beginPath();
  g.ellipse(-2, -60, 20, 7.5, -0.18, 0, TAU);
  g.fillStyle = fillCol;
  g.fill();
  g.strokeStyle = rimCol;
  g.lineWidth = 1.6;
  g.stroke();

  // Tiny floating prism diamond charm at beret tip
  drawDiamondFlash(g, -18, -68, 4.5, 6.2, -0.22 + phaseOffset * 0.2, PAL.ivory, rimCol, 1.0, 0.9);

  // Subtle horizontal scanline cut bars across ghost echo (Trigger superposition glitch vibe)
  g.strokeStyle = PAL.ivory;
  g.lineWidth = 1.1;
  g.globalAlpha *= 0.55;
  for (let i = 0; i < 3; i++) {
    const sy = -14 - i * 16 + Math.sin(t * 7 + i * 2 + phaseOffset) * 2;
    g.beginPath();
    g.moveTo(-21, sy);
    g.lineTo(20, sy);
    g.stroke();
  }

  // Minimal glowing eye-slit silhouette
  g.globalAlpha = clamp(baseAlpha * 1.15, 0, 1);
  g.fillStyle = PAL.ivory;
  g.beginPath();
  g.ellipse(7, -46, 3.2, 1.6, -0.1, 0, TAU);
  g.fill();

  g.restore();
}

/**
 * Draws an angular Heisenberg measurement lock-on bracket pair flanking (x, y).
 */
function drawLockBrackets(g, x, y, halfW, halfH, cornerLen, rot, colorA, colorB, lw, alpha) {
  if (alpha <= 0.01 || halfW <= 2) return;
  g.save();
  g.globalAlpha *= clamp(alpha, 0, 1);
  g.translate(x, y);
  g.rotate(rot);
  g.lineCap = 'square';
  g.lineJoin = 'miter';

  const corners = [
    [-1, -1, colorA],
    [1, -1, colorB],
    [1, 1, colorA],
    [-1, 1, colorB],
  ];
  for (let i = 0; i < 4; i++) {
    const [sx, sy, col] = corners[i];
    const cx = sx * halfW;
    const cy = sy * halfH;

    g.strokeStyle = INK;
    g.lineWidth = lw + 2.0;
    g.beginPath();
    g.moveTo(cx - sx * cornerLen, cy);
    g.lineTo(cx, cy);
    g.lineTo(cx, cy - sy * cornerLen);
    g.stroke();

    g.strokeStyle = col;
    g.lineWidth = lw;
    g.beginPath();
    g.moveTo(cx - sx * cornerLen, cy);
    g.lineTo(cx, cy);
    g.lineTo(cx, cy - sy * cornerLen);
    g.stroke();
  }
  g.restore();
}

/**
 * Ambient iridescent Schrödinger probability sparkle (blinks smoothly in & out of superposition).
 */
function drawQuantumSparkle(g, x, y, size, rot, phase, t, alpha) {
  if (alpha <= 0.02 || size <= 0.8) return;
  const blink = Math.max(0, Math.sin(t * 2.9 + phase));
  const env = blink * blink;
  if (env <= 0.04) return;

  const colCycle = Math.sin(t * 1.9 + phase * 1.7);
  const mainCol = colCycle > 0.35 ? PAL.cyan : colCycle < -0.35 ? PAL.magenta : PAL.ivory;
  const ghostCol = colCycle >= 0 ? PAL.magenta : PAL.cyan;
  const a = alpha * env;
  const ghostShift = (1 - env) * 4.2 + 1.4;

  // Phase-ghost echo
  drawDiamondFlash(g, x + ghostShift, y - ghostShift * 0.3, size * 0.72, size * 0.95, rot, ghostCol, null, 0, a * 0.5);
  // Crisp primary iridescent diamond
  drawDiamondFlash(g, x, y, size * (0.7 + env * 0.45), size * (1.05 + env * 0.55), rot, mainCol, INK, Math.max(0.8, size * 0.16), a);
  // Center white hot glint
  if (env > 0.55) {
    drawDiamondFlash(g, x, y, size * 0.38, size * 0.38, rot + Math.PI * 0.25, '#ffffff', null, 0, a);
  }
}

// ═══════════════════════════════════════════════════════════════════════════
//  SET 10 RENDERER FACTORY
// ═══════════════════════════════════════════════════════════════════════════

export function createSetRenderer() {
  let time = 0;
  let seedSeq = 1;

  // Bounded ambient iridescent sparkle pool (7pc+) — recycled in-place
  const sparkles = Array.from({ length: SPARKLE_COUNT }, (_, i) => ({
    x: 0.08 + hash2(i * 11.7, 2.3) * 0.84,
    y: 0.12 + hash2(i * 5.3, 9.1) * 0.76,
    vy: -0.012 - hash2(i * 3.1, 4.7) * 0.018,
    drift: (hash2(i * 7.9, 1.3) - 0.5) * 0.025,
    size: 4.5 + hash2(i * 13.3, 6.1) * 4.2,
    rot: hash2(i * 2.7, 15.9) * Math.PI,
    phase: hash2(i * 8.1, 3.7) * TAU,
  }));

  // Transient event pools (strictly bounded)
  const collapses = [];
  const castPulses = [];
  const biteFlares = [];
  const leaps = [];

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
      x: mt?.tipX ?? mt?.x ?? (dockX + 68 * sc),
      y: mt?.tipY ?? mt?.y ?? (dockY - 58 * sc),
    };
  }

  function getLineBobberPos(line, W, H, t) {
    const x = line?.curX ?? line?.x ?? ((line?.xNorm ?? 0.62) * W);
    const bob = line?.phase === 'biting'
      ? Math.sin(t * 42) * 8 + 7
      : Math.sin(t * 3.8 + (line?.slot || 0) * 2) * 3.5;
    const y = line?.curY ?? line?.y ?? ((line?.yNorm ?? 0.72) * H + bob);
    return { x, y };
  }

  function getTargetZone(lines, W, H, waterY, t) {
    if (lines && lines.length > 0 && lines[0]) {
      return getLineBobberPos(lines[0], W, H, t);
    }
    return { x: W * 0.62, y: Math.max(waterY + 42, H * 0.72) };
  }

  // ─── 1. UPDATE ───────────────────────────────────────────────────────────

  function update(dt, ctx = {}) {
    const safeDt = clamp(Number(dt) || 0, 0, 0.05);
    time = ctx.t ?? (time + safeDt);

    const W = ctx.W || 960;
    const H = ctx.H || 540;
    const sc = ctx.actorScale || 1;
    const tierCount = ctx.tierCount || 0;
    const vfx = ctx.vfx || null;
    const feverMul = ctx.rt?.feverActive ? 1.7 : 1.0;

    // Step ambient 7pc Schrödinger probability sparkles
    if (tierCount >= 7) {
      for (let i = 0; i < sparkles.length; i++) {
        const s = sparkles[i];
        s.y += s.vy * feverMul * safeDt;
        s.x += (Math.sin(time * 1.4 + s.phase) * 0.012 + s.drift * 0.25) * safeDt;
        if (s.y < 0.06) {
          s.y = 0.88 + hash2(time + i, s.phase) * 0.06;
          s.x = 0.08 + hash2(s.phase, time + i * 3.1) * 0.84;
        }
        if (s.x < 0.03) s.x = 0.96;
        if (s.x > 0.97) s.x = 0.04;
      }
    }

    // Step Wave-Function Collapse bursts
    let w = 0;
    for (let i = 0; i < collapses.length; i++) {
      const c = collapses[i];
      c.t += safeDt;
      if (!c.snapFired && c.t / c.dur >= SNAP_FRAC) {
        c.snapFired = true;
        const cx = c.xNorm * W;
        const cy = c.yNorm * H;
        vfx?.spawnKira?.(cx, cy - 8 * sc, {
          count: c.tier >= 3 ? 5 : 3,
          radius: (8.5 + Math.min(6, c.tier * 1.4)) * sc,
          color: PAL.ivory,
          accent: c.tier >= 3 ? PAL.magenta : PAL.cyan,
          spread: 26 * sc,
          life: 0.48,
        });
        if (c.tier >= 3) {
          vfx?.addCameraShake?.(Math.min(7, 2.5 + c.tier * 0.8));
        }
      }
      if (c.t < c.dur) collapses[w++] = c;
    }
    collapses.length = w;

    // Step cast pulses
    w = 0;
    for (let i = 0; i < castPulses.length; i++) {
      const p = castPulses[i];
      p.t += safeDt;
      if (p.t < p.dur) castPulses[w++] = p;
    }
    castPulses.length = w;

    // Step bite flares
    w = 0;
    for (let i = 0; i < biteFlares.length; i++) {
      const b = biteFlares[i];
      b.t += safeDt;
      if (b.t < b.dur) biteFlares[w++] = b;
    }
    biteFlares.length = w;

    // Step 7pc Quantum Leap sequences
    w = 0;
    for (let i = 0; i < leaps.length; i++) {
      const lp = leaps[i];
      lp.t += safeDt;
      if (!lp.peakFired && lp.t / lp.dur >= 0.2) {
        lp.peakFired = true;
        const lx = lp.xNorm * W;
        const ly = lp.yNorm * H;
        vfx?.addCameraShake?.(8.5);
        vfx?.spawnKira?.(lx, ly - 24 * sc, {
          count: 7,
          radius: 12 * sc,
          color: PAL.goldCore,
          accent: PAL.cyan,
          spread: 44 * sc,
          life: 0.65,
        });
        vfx?.spawnParticles?.(lx, ly - 10 * sc, {
          count: 10,
          kind: 'shard',
          color: PAL.cyan,
          accent: PAL.magenta,
          speed: 230,
          spread: TAU,
          dir: -Math.PI * 0.5,
          grav: 290,
          size: 5.0 * sc,
          life: 0.62,
        });
      }
      if (lp.t < lp.dur) leaps[w++] = lp;
    }
    leaps.length = w;
  }

  // ─── 2. DRAW LINE (DUAL OUT-OF-PHASE QUANTUM WAVE-FUNCTION INTERFERENCE) ─

  function drawLine(g, x0, y0, x1, y1, opts = {}) {
    const t = opts.t ?? time;
    const tension = clamp(opts.tension ?? 0.35, 0, 1);
    const phase = opts.phase || 'waiting';
    const slot = opts.slot || 0;
    const castFrac = clamp(opts.castFrac ?? 1, 0, 1);

    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    if (dist < 2) return;

    const ux = dx / dist;
    const uy = dy / dist;
    const nx = -uy;
    const ny = ux;

    const isBiting = phase === 'biting' || tension >= 0.78;
    const isCasting = phase === 'casting' || castFrac < 0.99;

    // Slight natural sag relaxes tight into razor standing-wave axis under tension
    const sagMax = (1 - tension) * (isCasting ? 10 : 28) * clamp(dist / 280, 0.35, 1.15);

    // Standing-wave harmonics sharpen under biting tension
    const mode = isBiting ? 7.0 : isCasting ? 5.0 : 4.0;
    const omega = isBiting ? 22.0 : 7.2;
    const ampBase = isBiting
      ? 10.5 + Math.sin(t * 36) * 2.2
      : 6.2 + (1 - tension) * 2.8;
    const amp = ampBase * clamp(dist / 240, 0.45, 1.2);
    const segs = 40;
    const phaseBase = t * omega + slot * 1.3;
    // Exact π phase offset during biting locks constructive nodes cleanly onto standing-wave crossings
    const phaseDiff = isBiting ? Math.PI : Math.PI * 0.92 + Math.sin(t * 2.1 + slot) * 0.22;

    const spineAt = (u) => {
      const sag = Math.sin(u * Math.PI) * sagMax;
      return [x0 + dx * u + nx * sag * 0.08, y0 + dy * u + sag];
    };

    const waveOffset = (u, ph) => {
      // Envelope pins waves cleanly at tip & bobber, sharpens peaks under bite tension
      const env = Math.pow(Math.sin(u * Math.PI), isBiting ? 0.55 : 0.85);
      const spatial = u * mode * TAU;
      if (isBiting) {
        // Crisp harmonic standing wave: sin(kx) * cos(ωt)
        return Math.sin(spatial) * Math.cos(ph * 0.55) * amp * env;
      }
      // Travelling probability wave sliding toward bobber
      return Math.sin(spatial - ph) * amp * env;
    };

    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';

    // 1. Subtle central ivory probability axis when taut / biting
    if (isBiting || tension > 0.55) {
      g.strokeStyle = PAL.ivory;
      g.lineWidth = isBiting ? 1.5 : 1.0;
      g.globalAlpha = isBiting ? 0.65 : 0.28;
      g.setLineDash([6, 6]);
      g.beginPath();
      for (let i = 0; i <= 16; i++) {
        const [sx, sy] = spineAt(i / 16);
        if (i === 0) g.moveTo(sx, sy);
        else g.lineTo(sx, sy);
      }
      g.stroke();
      g.setLineDash([]);
    }

    // Helper to stroke one wave-function strand (`ψ₁` cyan or `ψ₂` magenta)
    const strokePsi = (color, paleColor, phaseShift, lw) => {
      // Outer soft additive luminescence
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = color;
      g.lineWidth = lw * 2.4;
      g.globalAlpha = isBiting ? 0.36 : 0.22;
      g.beginPath();
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const [sx, sy] = spineAt(u);
        const off = waveOffset(u, phaseBase + phaseShift);
        const px = sx + nx * off;
        const py = sy + ny * off;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.stroke();
      g.restore();

      // Graphic anime #1d1a4a ink framing contour
      g.strokeStyle = INK;
      g.lineWidth = lw + 1.8;
      g.globalAlpha = 0.66;
      g.beginPath();
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const [sx, sy] = spineAt(u);
        const off = waveOffset(u, phaseBase + phaseShift);
        const px = sx + nx * off;
        const py = sy + ny * off;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.stroke();

      // Saturated primary wave strand
      g.strokeStyle = color;
      g.lineWidth = lw;
      g.globalAlpha = 0.96;
      g.stroke();

      // Crisp pale specular filament core
      g.strokeStyle = paleColor;
      g.lineWidth = Math.max(0.7, lw * 0.36);
      g.globalAlpha = isBiting ? 0.95 : 0.72;
      g.stroke();
    };

    const baseLw = isBiting ? 2.5 : 2.1;
    // Draw ψ₂ (magenta) behind, then ψ₁ (cyan) in front
    strokePsi(PAL.magenta, PAL.magentaPale, phaseDiff, baseLw);
    strokePsi(PAL.cyan, PAL.cyanPale, 0, baseLw);

    // 2. Bite-tension perpendicular harmonic tick bars bridging ψ₁ & ψ₂
    if (isBiting && dist > 30) {
      const tickN = 10;
      g.strokeStyle = PAL.ivory;
      g.lineWidth = 1.25;
      g.globalAlpha = 0.55;
      g.beginPath();
      for (let i = 1; i < tickN; i++) {
        const u = i / tickN;
        const [sx, sy] = spineAt(u);
        const o1 = waveOffset(u, phaseBase);
        const o2 = waveOffset(u, phaseBase + phaseDiff);
        if (Math.abs(o1 - o2) > 4.5) {
          g.moveTo(sx + nx * o1, sy + ny * o1);
          g.lineTo(sx + nx * o2, sy + ny * o2);
        }
      }
      g.stroke();

      // Subtle Trigger quantum fractal discharge along line when biting hard!
      const snapSeed = 41 + Math.floor(t * 16) * 19 + slot * 7;
      drawFractalLightning(g, x0, y0, x1, y1, {
        seed: snapSeed,
        depth: 2,
        jagged: 0.085,
        branches: 0,
        coreColor: PAL.ivory,
        glowColor: Math.sin(t * 32) >= 0 ? PAL.cyan : PAL.magenta,
        width: 1.5,
        alpha: 0.52,
      });
    }

    // 3. Glowing white constructive-interference nodes sliding toward bobber
    const nodeCount = isBiting ? 6 : 4;
    const nodeFlow = isBiting ? 1.8 : 0.72;
    for (let i = 0; i < nodeCount; i++) {
      const u = ((i / nodeCount) + t * nodeFlow + slot * 0.27) % 1;
      if (u < 0.06 || u > 0.96) continue;
      const [sx, sy] = spineAt(u);
      const o1 = waveOffset(u, phaseBase);
      const o2 = waveOffset(u, phaseBase + phaseDiff);
      const midOff = (o1 + o2) * 0.5;
      const px = sx + nx * midOff;
      const py = sy + ny * midOff;
      const coherence = clamp(1 - Math.abs(o1 - o2) / Math.max(8, amp * 1.4), 0.3, 1);
      const nSize = (isBiting ? 5.2 : 3.8) * (0.65 + coherence * 0.55);

      // Additive cyan/magenta interference glow halo
      g.save();
      g.globalCompositeOperation = 'lighter';
      const gr = nSize * 2.5;
      const rg = g.createRadialGradient(px, py, 0, px, py, gr);
      rg.addColorStop(0, PAL.ivory);
      rg.addColorStop(0.45, i % 2 === 0 ? PAL.cyan : PAL.magenta);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg;
      g.globalAlpha = 0.7 * coherence;
      g.beginPath();
      g.arc(px, py, gr, 0, TAU);
      g.fill();
      g.restore();

      // Razor diamond node
      drawDiamondFlash(
        g,
        px,
        py,
        nSize * 1.35,
        nSize * 0.95,
        Math.atan2(dy, dx),
        PAL.ivory,
        INK,
        1.15,
        0.95
      );
    }

    // 4. Rod-tip phase emitter pip anchoring ψ₁/ψ₂
    drawDiamondFlash(g, x0, y0, 4.8, 4.8, t * 2.5, PAL.ivory, INK, 1.4, 0.92);

    g.restore();
  }

  // ─── 3. DRAW BOBBER (ISOMETRIC SCHRÖDINGER CRYSTAL PRISM & ORBITALS) ───

  function drawBobber(g, x, y, opts = {}) {
    const t = opts.t ?? time;
    const phase = opts.phase || 'waiting';
    const waitProgress = clamp(opts.waitProgress ?? 0, 0, 1);
    const slot = opts.slot || 0;
    const isBiting = phase === 'biting';
    const isCasting = phase === 'casting';

    const spinRate = isBiting ? 5.2 : isCasting ? 3.4 : 1.35 + waitProgress * 0.9;
    const spinY = t * spinRate + slot * 1.1;
    const tiltX = 0.42 + Math.sin(t * 2.1 + slot) * 0.14;
    const prismR = isBiting ? 30 + Math.sin(t * 34) * 2.8 : 26;
    const orbRx = isBiting ? 33 : 29 + waitProgress * 3;
    const orbRy = isBiting ? 13 : 11.5;

    // Subtle chromatic superposition ghost echoes flanking the bobber sprite
    const ghostGap = isBiting
      ? 9.5 + Math.sin(t * 44) * 3.5
      : 4.5 + Math.sin(t * 2.6 + slot) * 2.2;

    g.save();

    // 1. Back half of dual tilted atomic orbital shells (cyan & magenta)
    const rotA = -0.52 + Math.sin(t * 0.9 + slot) * 0.12;
    const rotB = 0.52 + Math.cos(t * 1.1 + slot) * 0.12;
    const orbAngA = t * (isBiting ? 7.8 : 2.9) + slot;
    const orbAngB = -t * (isBiting ? 8.6 : 3.4) + slot + Math.PI * 0.65;

    drawBohrOrbital(g, x, y - 3, orbRx, orbRy, rotA, orbAngA, PAL.cyan, PAL.ivory, isBiting ? 2.1 : 1.65, 0.88, true, false);
    drawBohrOrbital(g, x, y - 3, orbRx * 0.94, orbRy * 1.06, rotB, orbAngB, PAL.magenta, PAL.ivory, isBiting ? 2.1 : 1.65, 0.88, true, false);

    // 2. Superposition phase-ghost echo diamonds (`|0⟩` left cyan, `|1⟩` right magenta)
    drawDiamondFlash(
      g,
      x - ghostGap,
      y - 3,
      15.5,
      18.5,
      -0.08,
      'rgba(0, 229, 255, 0.22)',
      PAL.cyan,
      1.25,
      isBiting ? 0.85 : 0.48
    );
    drawDiamondFlash(
      g,
      x + ghostGap,
      y - 3,
      15.5,
      18.5,
      0.08,
      'rgba(255, 95, 168, 0.22)',
      PAL.magenta,
      1.25,
      isBiting ? 0.85 : 0.48
    );

    // 3. Rotating isometric Schrödinger crystal prism cradling the sprite
    drawIsometricCrystalShell(g, x, y - 3, prismR, spinY, tiltX, isBiting ? 0.95 : 0.78, t + slot);

    // 4. Front half of dual atomic orbital shells wrapping cleanly over flanks
    drawBohrOrbital(g, x, y - 3, orbRx, orbRy, rotA, orbAngA, PAL.cyan, PAL.ivory, isBiting ? 2.3 : 1.8, 0.94, false, true);
    drawBohrOrbital(g, x, y - 3, orbRx * 0.94, orbRy * 1.06, rotB, orbAngB, PAL.magenta, PAL.ivory, isBiting ? 2.3 : 1.8, 0.94, false, true);

    // 5. Crisp faint measurement probability arc tracking waitProgress outside the prism
    if (phase === 'waiting' && waitProgress > 0.02) {
      g.save();
      g.translate(x, y - 3);
      g.strokeStyle = PAL.ivory;
      g.lineWidth = 1.3;
      g.globalAlpha = 0.35;
      g.setLineDash([4, 5]);
      g.beginPath();
      g.arc(0, 0, prismR + 7, -Math.PI * 0.5, -Math.PI * 0.5 + TAU * waitProgress);
      g.stroke();
      g.setLineDash([]);
      g.restore();
    }

    // 6. Biting measurement reticle flash around prism
    if (isBiting) {
      const snap = 1 + Math.sin(t * 36) * 0.1;
      drawLockBrackets(
        g,
        x,
        y - 3,
        34 * snap,
        30 * snap,
        9,
        Math.sin(t * 14) * 0.08,
        PAL.cyan,
        PAL.magenta,
        2.1,
        0.92
      );
    }

    g.restore();

    // Always return false so stageCanvas.js draws the crisp bobber sprite inside!
    return false;
  }

  // ─── 4. DRAW BACK (2pc+ ORBITS & INTERFERENCE / 4pc+ GHOSTS & ECHOES) ────

  function drawBack(g, W, H, ctx = {}) {
    const t = ctx.t ?? time;
    const sc = ctx.actorScale || 1;
    const dockX = ctx.dockX ?? W * 0.2;
    const dockY = ctx.dockY ?? H * 0.56;
    const waterY = ctx.waterY ?? H * 0.62;
    const tierCount = ctx.tierCount || 0;
    const lines = ctx.lines || [];

    const has2 = tierCount >= 2;
    const has4 = tierCount >= 4;

    // ── 2pc+: Bohr probability-orbit ellipses & drifting interference dot wave ──
    if (has2) {
      g.save();

      // A. Rotating Bohr probability-orbit halo behind Koma
      const kx = dockX;
      const ky = dockY - 34 * sc;
      const haloR = 66 * sc;

      // Subtle translucent probability cloud core
      g.save();
      g.globalCompositeOperation = 'lighter';
      const cloud = g.createRadialGradient(kx, ky, 4 * sc, kx, ky, haloR * 1.18);
      cloud.addColorStop(0, 'rgba(0, 229, 255, 0.14)');
      cloud.addColorStop(0.55, 'rgba(255, 95, 168, 0.08)');
      cloud.addColorStop(1, 'rgba(0, 0, 0, 0)');
      g.fillStyle = cloud;
      g.beginPath();
      g.arc(kx, ky, haloR * 1.18, 0, TAU);
      g.fill();
      g.restore();

      // Outer graduated probability-ring dial
      drawProbabilityTicks(
        g,
        kx,
        ky,
        haloR * 0.96,
        haloR * 0.96,
        0,
        24,
        0,
        6.5 * sc,
        3.2 * sc,
        PAL.cyan,
        PAL.magenta,
        t * 0.18,
        1.1 * sc,
        0.48
      );

      // Three inclined Bohr electron shells rotating smoothly behind Koma
      drawBohrOrbital(g, kx, ky, haloR * 1.05, haloR * 0.34, -0.45 + Math.sin(t * 0.35) * 0.06, t * 1.15, PAL.cyan, PAL.ivory, 1.75 * sc, 0.68, false, false);
      drawBohrOrbital(g, kx, ky, haloR * 0.98, haloR * 0.32, 0.56 + Math.cos(t * 0.3) * 0.06, -t * 1.38 + 1.8, PAL.magenta, PAL.ivory, 1.75 * sc, 0.64, false, false);
      drawBohrOrbital(g, kx, ky, haloR * 0.72, haloR * 0.25, 1.48 + Math.sin(t * 0.42) * 0.05, t * 1.9 + 3.2, PAL.ivory, PAL.cyan, 1.2 * sc, 0.44, false, false);

      // B. Target water-zone foreshortened probability orbit ellipses
      const tgt = getTargetZone(lines, W, H, waterY, t);
      const zoneRx = 92 * sc;
      const zoneRy = 26 * sc;

      // Subtle dashed base horizon orbit ring
      g.save();
      g.translate(tgt.x, tgt.y + 4 * sc);
      g.strokeStyle = INK;
      g.lineWidth = 2.6;
      g.globalAlpha = 0.28;
      g.setLineDash([12, 10]);
      g.lineDashOffset = -t * 18;
      g.beginPath();
      g.ellipse(0, 0, zoneRx, zoneRy, 0, 0, TAU);
      g.stroke();

      g.strokeStyle = PAL.cyan;
      g.lineWidth = 1.5;
      g.globalAlpha = 0.52;
      g.stroke();

      // Inner counter-rotating magenta ellipse
      g.strokeStyle = PAL.magenta;
      g.lineWidth = 1.3;
      g.globalAlpha = 0.45;
      g.setLineDash([8, 12]);
      g.lineDashOffset = t * 22;
      g.beginPath();
      g.ellipse(0, 0, zoneRx * 0.68, zoneRy * 0.68, 0, 0, TAU);
      g.stroke();
      g.setLineDash([]);
      g.restore();

      // C. Drifting two-source interference dot wave across the target water zone
      const dotSpan = W * 0.44;
      const dotStart = clamp(tgt.x - dotSpan * 0.5, W * 0.24, W * 0.55);
      for (let i = 0; i < DOT_COUNT; i++) {
        const u = i / (DOT_COUNT - 1);
        const drift = (t * 0.045) % 1;
        const du = (u + drift) % 1;
        const px = dotStart + du * dotSpan;
        const w1 = Math.sin(du * Math.PI * 6 - t * 3.4);
        const w2 = Math.sin((1 - du) * Math.PI * 5 - t * 2.7 + 1.1);
        const amp = (w1 + w2) * 0.5;
        const edgeFade = Math.sin(du * Math.PI);
        const py = tgt.y + 8 * sc + amp * 13 * sc + Math.sin(i * 1.9) * 8 * sc;
        const r = (1.6 + Math.abs(amp) * 2.2) * sc;
        const col = amp > 0.35 ? PAL.ivory : amp > -0.1 ? PAL.cyan : PAL.magenta;

        g.globalAlpha = clamp(edgeFade * (0.34 + Math.abs(amp) * 0.46), 0, 0.85);
        g.fillStyle = INK;
        g.beginPath();
        g.arc(px, py, r + 1.0, 0, TAU);
        g.fill();
        g.fillStyle = col;
        g.beginPath();
        g.arc(px, py, r, 0, TAU);
        g.fill();
      }

      g.restore();
    }

    // ── 4pc+: Dual superposition ghost-rings (|0⟩/|1⟩) & Koma phase-echo silhouettes ──
    if (has4) {
      g.save();

      // A. Subtle offset Koma phase-echo silhouettes (`|0⟩` cyan left, `|1⟩` magenta right)
      const isActive = ctx.rt?.feverActive || lines.some((l) => l?.phase === 'biting' || l?.phase === 'casting');
      const echoSpread = (isActive ? 26 : 19) * sc + Math.sin(t * 2.2) * 4.5 * sc;
      const echoAlpha = isActive ? 0.34 : 0.22;

      drawKomaPhaseEcho(
        g,
        dockX - echoSpread,
        dockY + 2 * sc,
        sc * 0.96,
        'rgba(0, 229, 255, 0.22)',
        PAL.cyan,
        echoAlpha,
        t,
        0
      );
      drawKomaPhaseEcho(
        g,
        dockX + echoSpread,
        dockY - 2 * sc,
        sc * 0.96,
        'rgba(255, 95, 168, 0.22)',
        PAL.magenta,
        echoAlpha,
        t,
        Math.PI * 0.85
      );

      // Tiny ket markers gently floating above phase echoes
      drawKetBadge(g, '|0⟩', dockX - echoSpread - 18 * sc, dockY - 78 * sc + Math.sin(t * 2.6) * 3, 10.5 * sc, PAL.cyan, echoAlpha * 1.45);
      drawKetBadge(g, '|1⟩', dockX + echoSpread + 18 * sc, dockY - 82 * sc + Math.cos(t * 2.6) * 3, 10.5 * sc, PAL.magenta, echoAlpha * 1.45);

      // B. Dual shimmering superposition ghost-rings around every active bobber
      const bobberList = lines.length > 0 ? lines : [{ xNorm: 0.62, yNorm: clamp(waterY / H + 0.1, 0.55, 0.82), slot: 0, phase: 'waiting' }];
      for (let i = 0; i < bobberList.length; i++) {
        const line = bobberList[i];
        const bp = getLineBobberPos(line, W, H, t);
        const biting = line?.phase === 'biting';
        const sep = (biting ? 18 : 24) * sc + Math.sin(t * (biting ? 14 : 2.9) + i * 1.7) * (biting ? 7 : 6) * sc;
        const ringRx = (biting ? 34 : 42) * sc;
        const ringRy = (biting ? 12 : 14) * sc;

        // |0⟩ Cyan water-plane ghost ring
        g.save();
        g.translate(bp.x - sep, bp.y + 5 * sc);
        g.strokeStyle = INK;
        g.lineWidth = 3.2;
        g.globalAlpha = 0.34;
        g.beginPath();
        g.ellipse(0, 0, ringRx, ringRy, 0, 0, TAU);
        g.stroke();

        g.strokeStyle = PAL.cyan;
        g.lineWidth = 2.0;
        g.globalAlpha = biting ? 0.86 : 0.66;
        g.setLineDash([10, 6]);
        g.lineDashOffset = -t * 28;
        g.beginPath();
        g.ellipse(0, 0, ringRx, ringRy, 0, 0, TAU);
        g.stroke();
        g.setLineDash([]);
        g.restore();

        // |1⟩ Magenta water-plane ghost ring
        g.save();
        g.translate(bp.x + sep, bp.y + 5 * sc);
        g.strokeStyle = INK;
        g.lineWidth = 3.2;
        g.globalAlpha = 0.34;
        g.beginPath();
        g.ellipse(0, 0, ringRx, ringRy, 0, 0, TAU);
        g.stroke();

        g.strokeStyle = PAL.magenta;
        g.lineWidth = 2.0;
        g.globalAlpha = biting ? 0.86 : 0.66;
        g.setLineDash([10, 6]);
        g.lineDashOffset = t * 28;
        g.beginPath();
        g.ellipse(0, 0, ringRx, ringRy, 0, 0, TAU);
        g.stroke();
        g.setLineDash([]);
        g.restore();

        // Ket tags riding outer edges of ghost rings
        drawKetBadge(g, '|0⟩', bp.x - sep - ringRx * 0.72, bp.y + 18 * sc, 9.5 * sc, PAL.cyan, biting ? 0.92 : 0.68);
        drawKetBadge(g, '|1⟩', bp.x + sep + ringRx * 0.72, bp.y + 18 * sc, 9.5 * sc, PAL.magenta, biting ? 0.92 : 0.68);
      }

      g.restore();
    }

    // ── Back-layer ripples from active Wave-Function Collapse bursts ──
    for (let i = 0; i < collapses.length; i++) {
      const c = collapses[i];
      const k = clamp(c.t / c.dur, 0, 1);
      if (k < SNAP_FRAC * 0.85) continue;
      const rk = clamp((k - SNAP_FRAC * 0.85) / (1 - SNAP_FRAC * 0.85), 0, 1);
      const cx = c.xNorm * W;
      const cy = c.yNorm * H;
      drawAnimeRipple(g, cx, cy + 4 * sc, (54 + c.tier * 9) * sc, (18 + c.tier * 3) * sc, rk, {
        color: PAL.ivory,
        accent: c.tier >= 3 ? PAL.magenta : PAL.cyan,
        lw: (2.2 + Math.min(1.6, c.tier * 0.3)) * sc,
        doubleRing: true,
      });
    }
  }

  // ─── 5. DRAW FRONT (COLLAPSE BURST, CAST, BITE & 7pc LEAP SHIMMER) ───────

  function drawFront(g, W, H, ctx = {}) {
    const t = ctx.t ?? time;
    const sc = ctx.actorScale || 1;
    const tierCount = ctx.tierCount || 0;

    // ── A. Ambient 7pc Iridescent Schrödinger Probability Sparkles ──
    if (tierCount >= 7) {
      g.save();
      for (let i = 0; i < sparkles.length; i++) {
        const s = sparkles[i];
        drawQuantumSparkle(g, s.x * W, s.y * H, s.size * sc, s.rot + t * 0.6, s.phase, t, 0.82);
      }
      g.restore();
    }

    // ── B. Cast Phase-Emission Pulses ──
    for (let i = 0; i < castPulses.length; i++) {
      const p = castPulses[i];
      const k = clamp(p.t / p.dur, 0, 1);
      const px = p.xNorm * W;
      const py = p.yNorm * H;
      const fade = 1 - easeInCubic(k);
      const exp = easeOutCubic(k);

      g.save();
      drawDiamondFlash(g, px, py, (10 + exp * 26) * sc, (10 + exp * 26) * sc, Math.PI * 0.25 + k * 0.8, 'rgba(0,229,255,0.12)', PAL.cyan, 2.0 * fade, fade);
      drawDiamondFlash(g, px + (1 - k) * 4 * sc, py, (8 + exp * 22) * sc, (8 + exp * 22) * sc, k * 0.8, 'rgba(255,95,168,0.1)', PAL.magenta, 1.8 * fade, fade * 0.9);
      g.restore();
    }

    // ── C. Bite Heisenberg Lock-On Reticle Flares ──
    for (let i = 0; i < biteFlares.length; i++) {
      const b = biteFlares[i];
      const k = clamp(b.t / b.dur, 0, 1);
      const bx = b.xNorm * W;
      const by = b.yNorm * H;
      const snap = easeOutBack(clamp(k / 0.22, 0, 1));
      const fade = k > 0.68 ? 1 - easeInCubic((k - 0.68) / 0.32) : 1;
      const half = lerp(58, 28, clamp(snap, 0, 1.2)) * sc;

      g.save();
      // Diagonal chromatic measurement crosshairs flashing briefly on bite
      if (k < 0.45) {
        const ck = 1 - k / 0.45;
        const arm = (42 + easeOutCubic(k / 0.45) * 32) * sc;
        g.strokeStyle = PAL.cyan;
        g.lineWidth = 2.0 * ck;
        g.globalAlpha = 0.78 * ck;
        g.beginPath();
        g.moveTo(bx - arm, by - 4 * sc);
        g.lineTo(bx + arm, by - 4 * sc);
        g.stroke();

        g.strokeStyle = PAL.magenta;
        g.lineWidth = 1.8 * ck;
        g.beginPath();
        g.moveTo(bx, by - arm * 0.65);
        g.lineTo(bx, by + arm * 0.55);
        g.stroke();
      }

      drawLockBrackets(g, bx, by - 4 * sc, half, half * 0.82, 11 * sc, (1 - snap) * 0.35, PAL.cyan, PAL.magenta, 2.5 * sc, fade);

      if (b.tier >= 3 && k < 0.58) {
        drawDiamondFlash(g, bx, by - 4 * sc, (14 + k * 24) * sc, (6 + (1 - k) * 14) * sc, 0, PAL.ivory, INK, 1.5, fade * 0.9);
      }
      g.restore();
    }

    // ── D. Wave-Function Collapse Prism Burst (Catch Event) ──
    for (let i = 0; i < collapses.length; i++) {
      const c = collapses[i];
      const k = clamp(c.t / c.dur, 0, 1);
      const cx = c.xNorm * W;
      const cy = c.yNorm * H - 6 * sc;
      const highTier = c.tier >= 3;
      const sizeMul = (0.9 + Math.min(0.65, (c.tier - 1) * 0.14) + (c.isQuantumLeap ? 0.25 : 0)) * sc;

      // Phase 1 (0 .. SNAP_FRAC): Twin chromatic |0⟩ cyan & |1⟩ magenta ghost rings snap together!
      if (k < SNAP_FRAC) {
        const pk = k / SNAP_FRAC;
        const converge = easeInCubic(pk);
        const offset = (1 - converge) * 54 * sizeMul;
        const rShrink = lerp(42, 24, converge) * sizeMul;
        const alpha = 0.5 + pk * 0.5;

        g.save();
        // Cyan |0⟩ ghost ring rushing right toward center
        g.strokeStyle = INK;
        g.lineWidth = 5.2 * sc;
        g.globalAlpha = 0.6 * alpha;
        g.beginPath();
        g.ellipse(cx - offset, cy, rShrink, rShrink * 0.82, 0, 0, TAU);
        g.stroke();
        g.strokeStyle = PAL.cyan;
        g.lineWidth = 3.0 * sc;
        g.globalAlpha = alpha;
        g.stroke();

        // Magenta |1⟩ ghost ring rushing left toward center
        g.strokeStyle = INK;
        g.lineWidth = 5.2 * sc;
        g.globalAlpha = 0.6 * alpha;
        g.beginPath();
        g.ellipse(cx + offset, cy, rShrink, rShrink * 0.82, 0, 0, TAU);
        g.stroke();
        g.strokeStyle = PAL.magenta;
        g.lineWidth = 3.0 * sc;
        g.globalAlpha = alpha;
        g.stroke();

        drawKetBadge(g, '|0⟩', cx - offset - rShrink * 0.72, cy - rShrink * 0.68, 12 * sizeMul, PAL.cyan, alpha);
        drawKetBadge(g, '|1⟩', cx + offset + rShrink * 0.72, cy - rShrink * 0.68, 12 * sizeMul, PAL.magenta, alpha);

        // Converging horizontal tension flash beam linking ghost centers
        g.strokeStyle = PAL.ivory;
        g.lineWidth = (1.5 + converge * 2.5) * sc;
        g.globalAlpha = converge * 0.88;
        g.beginPath();
        g.moveTo(cx - offset, cy);
        g.lineTo(cx + offset, cy);
        g.stroke();
        g.restore();
      } else {
        // Phase 2 (SNAP_FRAC .. 1.0): White Diamond Measurement Flash + Ticks + Prism Shards!
        const fk = clamp((k - SNAP_FRAC) / (1 - SNAP_FRAC), 0, 1);
        const exp = easeOutCubic(fk);
        const fade = 1 - easeInCubic(clamp((fk - 0.18) / 0.82, 0, 1));

        // 1. Crisp cyan/magenta stylized anime water splash crown anchoring the catch
        if (fk < 0.78) {
          drawAnimeSplashCrown(g, cx, cy + 12 * sc, fk / 0.78, {
            width: 56 * sizeMul,
            height: (highTier ? 52 : 36) * sizeMul,
            fill: PAL.ivory,
            mid: highTier ? PAL.magentaPale : PAL.cyan,
            shade: highTier ? PAL.violet : PAL.cyanDeep,
            outline: INK,
            seed: c.seed,
          });
        }

        // 2. Collapsing/expanding unified measurement ring with chromatic rim flicker
        const ringR = (20 + exp * 68) * sizeMul;
        g.save();
        g.globalAlpha = fade;
        g.strokeStyle = INK;
        g.lineWidth = Math.max(1.2, (5.2 - fk * 3.4) * sc);
        g.beginPath();
        g.arc(cx, cy, ringR, 0, TAU);
        g.stroke();
        g.strokeStyle = fk < 0.25 ? PAL.ivory : (fk < 0.55 ? PAL.cyan : PAL.magenta);
        g.lineWidth = Math.max(0.8, (3.2 - fk * 2.2) * sc);
        g.stroke();
        g.restore();

        // 3. Radiating probability ticks snapping outward from measurement center
        drawProbabilityTicks(
          g,
          cx,
          cy,
          ringR * 0.88,
          ringR * 0.88,
          c.seed * 0.2 + fk * 0.15,
          highTier ? 24 : 16,
          2 * sc,
          (14 + (1 - fk) * 8) * sizeMul,
          (7 + (1 - fk) * 4) * sizeMul,
          PAL.cyan,
          PAL.magenta,
          0,
          1.8 * sc,
          fade
        );

        // 4. White Diamond Measurement Flash + Starburst punch
        if (fk < 0.56) {
          const dk = fk / 0.56;
          const dEnv = Math.sin(clamp(dk * 1.15, 0, 1) * Math.PI);
          // Additive prism bloom
          g.save();
          g.globalCompositeOperation = 'lighter';
          const bgR = 64 * sizeMul;
          const bg = g.createRadialGradient(cx, cy, 0, cx, cy, bgR);
          bg.addColorStop(0, PAL.ivory);
          bg.addColorStop(0.36, PAL.cyan);
          bg.addColorStop(0.7, PAL.magenta);
          bg.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = bg;
          g.globalAlpha = 0.65 * (1 - dk);
          g.beginPath();
          g.arc(cx, cy, bgR, 0, TAU);
          g.fill();
          g.restore();

          // Sharp chromatic twin flashes flanking central white diamond
          const fSz = (38 + easeOutCubic(dk) * 28) * sizeMul;
          drawDiamondFlash(g, cx - 5 * (1 - dk) * sc, cy, fSz * 0.9, fSz * 1.18, 0, PAL.cyan, null, 0, (1 - dk) * 0.72);
          drawDiamondFlash(g, cx + 5 * (1 - dk) * sc, cy, fSz * 0.9, fSz * 1.18, 0, PAL.magenta, null, 0, (1 - dk) * 0.72);
          drawDiamondFlash(g, cx, cy, fSz, fSz * 1.32, 0, PAL.ivory, INK, 2.2 * sc, clamp(dEnv * 1.25, 0, 1));

          // Compact Sakuga starburst accent on high-tier catches
          if (highTier) {
            drawStarburst(g, cx, cy, {
              radius: 56 * sizeMul,
              spikes: 12,
              rot: c.seed * 0.45,
              progress: dk,
              coreColor: PAL.ivory,
              shadeColor: PAL.cyan,
              accentColor: PAL.magenta,
              inkColor: INK,
            });
          }
        }

        // 5. Collapsed state glyph |ψ⟩ popping softly overhead
        if (fk < 0.72) {
          const gk = fk / 0.72;
          const gFade = 1 - easeInCubic(gk);
          drawKetBadge(g, '|ψ⟩', cx, cy - (26 + exp * 28) * sizeMul, 14 * sizeMul, PAL.ivory, gFade);
        }

        // 6. Faceted tumbling crystal prism shards
        const shardN = highTier ? 12 : 8;
        for (let si = 0; si < shardN; si++) {
          const h0 = hash2(c.seed + si * 7.3, 1.9);
          const h1 = hash2(c.seed + si * 3.1, 6.7);
          const ang = (si / shardN) * TAU + (h0 - 0.5) * 0.45;
          const dist = (14 + easeOutCubic(fk) * (62 + h1 * 56)) * sizeMul;
          const gravY = fk * fk * 34 * sizeMul;
          const sx = cx + Math.cos(ang) * dist;
          const sy = cy + Math.sin(ang) * dist * 0.76 + gravY;
          const isCyan = si % 2 === 0;
          drawPrismShard(
            g,
            sx,
            sy,
            (11 + h1 * 8) * sizeMul * (1 - fk * 0.35),
            (5.5 + h0 * 3.5) * sizeMul * (1 - fk * 0.3),
            ang + fk * (si % 2 ? 3.2 : -3.2),
            isCyan ? PAL.cyanPale : PAL.magentaPale,
            isCyan ? PAL.cyan : PAL.magenta,
            fade
          );
        }

        // 7. Crisp Japanese SFX stamp ('pon' on tier 3-4, 'don' on tier 5+!)
        if (c.kanjiWord && fk < 0.92) {
          const kk = fk / 0.92;
          const kPop = kk < 0.2 ? easeOutBack(kk / 0.2) : 1.0;
          const kFade = kk > 0.72 ? 1 - easeInCubic((kk - 0.72) / 0.28) : 1.0;
          const sx = clamp(cx + (c.kanjiWord === 'don' ? -8 : 26) * sc, 94, W - 94);
          const sy = clamp(cy - 68 * sc, 56, H - 56);
          drawKanjiStamp(g, c.kanjiWord, sx, sy, {
            scale: (c.kanjiWord === 'don' ? 1.02 : 0.82) * sc * Math.max(0.05, kPop),
            rot: (c.kanjiWord === 'don' ? -0.11 : -0.17) + Math.sin(kk * 16) * 0.02,
            fill: c.kanjiWord === 'don' ? PAL.cyan : PAL.ivory,
            fillEnd: PAL.magenta,
            outline: PAL.ivory,
            outerOutline: INK,
            halftone: true,
            alpha: clamp(kFade, 0, 1),
          });
        }
      }
    }

    // ── E. 7pc Dramatic Schrödinger Quantum Leap Upgrade Shimmer ──
    for (let i = 0; i < leaps.length; i++) {
      const lp = leaps[i];
      const k = clamp(lp.t / lp.dur, 0, 1);
      const lx = lp.xNorm * W;
      const ly = lp.yNorm * H - 14 * sc;
      const env = k < 0.16 ? easeOutBack(k / 0.16) : 1;
      const fade = k > 0.72 ? 1 - easeInCubic((k - 0.72) / 0.28) : 1;

      g.save();

      // 1. Brief stage-confined Trigger speed lines converging on leap point
      if (k < 0.56) {
        const slAlpha = Math.sin(clamp(k / 0.56, 0, 1) * Math.PI) * 0.34;
        drawSpeedLines(g, W, H, {
          cx: lx,
          cy: ly,
          innerR: Math.min(W, H) * 0.24,
          count: 34,
          color: Math.floor(t * 20) % 2 === 0 ? PAL.cyan : PAL.magenta,
          alpha: slAlpha,
          time: t,
          thickness: 3.0,
        });
      }

      // 2. Vertical iridescent quantum-tunnel ascension shimmer pillar
      const beamW = (44 * Math.sin(clamp(k * 1.15, 0, 1) * Math.PI) + 8) * sc;
      if (fade > 0.02) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        const grad = g.createLinearGradient(lx - beamW, 0, lx + beamW, 0);
        grad.addColorStop(0, 'rgba(0,229,255,0)');
        grad.addColorStop(0.28, PAL.cyan);
        grad.addColorStop(0.5, PAL.ivory);
        grad.addColorStop(0.72, PAL.magenta);
        grad.addColorStop(1, 'rgba(255,95,168,0)');
        g.fillStyle = grad;
        g.globalAlpha = 0.42 * fade;
        g.fillRect(lx - beamW, 0, beamW * 2, ly + 36 * sc);
        g.restore();
      }

      // 3. Expanding rotating isometric crystal cage around leap point
      drawIsometricCrystalShell(
        g,
        lx,
        ly - 10 * sc * easeOutCubic(k),
        (36 + easeOutCubic(k) * 58) * sc * Math.max(0.1, env),
        t * 5.2 + lp.seed,
        0.48 + k * 0.5,
        fade * 0.92,
        t * 1.5
      );

      // 4. Twin angled fractal quantum-leap arcs leaping across center
      if (k > 0.08 && k < 0.68) {
        const lk = (k - 0.08) / 0.6;
        const arcA = Math.sin(lk * Math.PI);
        drawFractalLightning(
          g,
          lx - 72 * sc,
          ly + 14 * sc,
          lx + 72 * sc,
          ly - 58 * sc,
          {
            seed: lp.seed + Math.floor(t * 18) * 23,
            depth: 3,
            jagged: 0.22,
            branches: 2,
            coreColor: PAL.ivory,
            glowColor: PAL.cyan,
            width: 3.0 * sc,
            alpha: arcA * 0.85,
          }
        );
        drawFractalLightning(
          g,
          lx + 68 * sc,
          ly + 20 * sc,
          lx - 66 * sc,
          ly - 64 * sc,
          {
            seed: lp.seed + 77 + Math.floor(t * 18) * 17,
            depth: 3,
            jagged: 0.22,
            branches: 1,
            coreColor: PAL.ivory,
            glowColor: PAL.magenta,
            width: 2.6 * sc,
            alpha: arcA * 0.78,
          }
        );
      }

      // 5. Starburst flash + bold 'don' kanji stamp celebrating leap upgrade
      if (k < 0.65) {
        drawStarburst(g, lx, ly, {
          radius: 78 * sc,
          spikes: 16,
          rot: lp.seed * 0.31 + k * 0.22,
          progress: k / 0.65,
          coreColor: PAL.goldCore,
          shadeColor: PAL.cyan,
          accentColor: PAL.magenta,
          inkColor: INK,
        });
      }

      const donPop = k < 0.18 ? easeOutBack(k / 0.18) : 1.0;
      const sx = clamp(lx, 100, W - 100);
      const sy = clamp(ly - 84 * sc, 58, H - 56);
      drawKanjiStamp(g, 'don', sx, sy, {
        scale: 1.08 * sc * Math.max(0.05, donPop),
        rot: -0.09 + Math.sin(k * 18) * 0.024,
        fill: PAL.gold,
        fillEnd: PAL.magenta,
        outline: PAL.ivory,
        outerOutline: INK,
        halftone: true,
        alpha: fade,
      });

      g.restore();
    }
  }

  // ─── 6. EVENT DISPATCHER ─────────────────────────────────────────────────

  function onEvent(eventType, payload = {}, ctx = {}) {
    const W = ctx.W || 960;
    const H = ctx.H || 540;
    const sc = ctx.actorScale || 1;
    const tierCount = ctx.tierCount || 0;
    const vfx = ctx.vfx || null;

    if (eventType === 'cast') {
      const tip = getTipPos(ctx);
      pushBounded(castPulses, {
        xNorm: clamp(tip.x / W, 0.05, 0.95),
        yNorm: clamp(tip.y / H, 0.05, 0.95),
        t: 0,
        dur: CAST_DUR,
        seed: nextSeed(),
      }, MAX_CAST_PULSES);

      vfx?.spawnParticles?.(tip.x, tip.y, {
        count: 6,
        kind: 'spark',
        color: PAL.cyan,
        accent: PAL.magenta,
        speed: 155,
        spread: 1.0,
        dir: -0.2,
        grav: 85,
        size: 3.6,
        life: 0.42,
      });
      return;
    }

    if (eventType === 'bite') {
      const line = payload?.line;
      const xNorm = clamp(payload?.xNorm ?? line?.xNorm ?? 0.62, 0.1, 0.95);
      const yNorm = clamp(payload?.yNorm ?? line?.yNorm ?? 0.72, 0.1, 0.95);
      const tier = payload?.catchObj?.species?.tier ?? payload?.tier ?? 1;
      const bx = xNorm * W;
      const by = yNorm * H;

      pushBounded(biteFlares, {
        xNorm,
        yNorm,
        tier,
        t: 0,
        dur: BITE_DUR,
        seed: nextSeed(),
      }, MAX_BITE_FLARES);

      vfx?.spawnKira?.(bx, by - 10 * sc, {
        count: tier >= 3 ? 4 : 2,
        radius: 9.5 * sc,
        color: PAL.ivory,
        accent: PAL.cyan,
        spread: 24 * sc,
        life: 0.42,
      });
      vfx?.spawnRipple?.(bx, by + 4 * sc, {
        rx: 46 * sc,
        ry: 15 * sc,
        dur: 0.64,
        color: PAL.cyan,
        accent: PAL.magenta,
        lw: 2.2 * sc,
        doubleRing: true,
      });
      return;
    }

    if (eventType === 'catch') {
      const xNorm = clamp(payload?.xNorm ?? payload?.catchObj?.xNorm ?? 0.62, 0.1, 0.95);
      const yNorm = clamp(payload?.yNorm ?? payload?.catchObj?.yNorm ?? 0.72, 0.1, 0.95);
      const tier = payload?.tier ?? payload?.catchObj?.species?.tier ?? 1;
      const isQuantumLeap = !!(payload?.leaped || payload?.isQuantumLeap || payload?.quantumLeap || payload?.catchObj?.leaped || payload?.catchObj?.quantumLeaped);
      const cx = xNorm * W;
      const cy = yNorm * H;

      // Only trigger dramatic leap shimmer when actually leaping (quantum-leap event owns full leap burst!)
      const willLeap = false;

      // Crisp 'pon' / 'don' kanji stamp on tier 3+ catches (leap owns the headline 'don' when triggered)
      let kanjiWord = null;
      if (!willLeap) {
        if (tier >= 5 || isQuantumLeap) kanjiWord = 'don';
        else if (tier >= 3) kanjiWord = 'pon';
      }

      pushBounded(collapses, {
        xNorm,
        yNorm,
        tier,
        isQuantumLeap,
        kanjiWord,
        t: 0,
        dur: COLLAPSE_DUR + (tier >= 3 ? 0.12 : 0),
        seed: nextSeed(),
        snapFired: false,
      }, MAX_COLLAPSE);

      vfx?.spawnParticles?.(cx, cy - 8 * sc, {
        count: tier >= 3 ? 10 : 6,
        kind: 'shard',
        color: PAL.cyan,
        accent: PAL.magenta,
        speed: 195 + Math.min(80, tier * 14),
        spread: Math.PI * 1.45,
        dir: -Math.PI * 0.5,
        grav: 300,
        size: 4.5 * sc,
        life: 0.56,
      });

      if (willLeap) {
        pushBounded(leaps, {
          xNorm,
          yNorm,
          t: 0,
          dur: LEAP_DUR,
          seed: nextSeed(),
          peakFired: false,
        }, MAX_LEAPS);
      }
      return;
    }

    if (eventType === 'quantum-leap') {
      const xNorm = clamp(payload?.xNorm ?? payload?.line?.xNorm ?? 0.62, 0.16, 0.9);
      const yNorm = clamp(payload?.yNorm ?? payload?.line?.yNorm ?? 0.68, 0.25, 0.88);
      const lx = xNorm * W;
      const ly = yNorm * H;

      pushBounded(leaps, {
        xNorm,
        yNorm,
        t: 0,
        dur: LEAP_DUR,
        seed: nextSeed(),
        peakFired: false,
      }, MAX_LEAPS);

      // Also spawn a synchronized collapse prism burst at the leap origin
      pushBounded(collapses, {
        xNorm,
        yNorm,
        tier: Math.max(4, payload?.tier ?? 5),
        isQuantumLeap: true,
        kanjiWord: null, // leap animation renders the headline 'don' stamp
        t: 0,
        dur: COLLAPSE_DUR + 0.1,
        seed: nextSeed(),
        snapFired: false,
      }, MAX_COLLAPSE);

      vfx?.spawnImpactBurst?.(lx, ly - 10 * sc, {
        scale: 1.15 * sc,
        color: PAL.ivory,
        shade: PAL.cyan,
        accent: PAL.magenta,
        shards: 10,
        rings: 2,
        kanji: null,
        shake: 8,
        impactFrame: { duration: 0.11, style: 'noir', hitStop: 0.035 },
      });
    }
  }

  return {
    id: 'set10_quantum',
    update,
    drawLine,
    drawBobber,
    drawBack,
    drawFront,
    onEvent,
  };
}

export default createSetRenderer;
