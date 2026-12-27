// Set 07: 【赛博超频】 (Cyber Overclock) — Studio-Grade Sakuga VFX Renderer
// Aesthetic: Studio Trigger / Cyberpunk: Edgerunners / Promare
// Crisp #1d1a4a ink contours, razor magenta #ff42a1, electric cyan #40f5ff, blinding white core,
// hard-edged chamfered geometric HUD reticles, Sandevistan chromatic split ghosts, and a
// 4-beat sky-piercing 【轨道卫星光束】 orbital cannon sequence.
// Strictly confined to the stage Canvas 2D context — zero global SakugaFX overlays.

import {
  INK,
  TAU,
  clamp,
  lerp,
  easeOutCubic,
  easeInCubic,
  easeOutBack,
  hash2,
  drawFractalLightning,
  drawVolumetricBeam,
  drawAnimeSplashCrown,
  drawAnimeRipple,
  drawStarburst,
  drawSpeedLines,
  drawKanjiStamp,
  drawCelCloud,
  drawWaterCaustics,
} from '../vfxEngine.js';

// ═══════════════════════════════════════════════════════════════════════════
//  PALETTE & TIMING CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════

const PAL = {
  ink: INK,
  inkVoid: '#120d36',
  inkMid: '#281e5c',
  magenta: '#ff42a1',
  magentaHot: '#ff7ec0',
  magentaDeep: '#bd166b',
  crimson: '#ff1654',
  crimsonDeep: '#9e0b3a',
  cyan: '#40f5ff',
  cyanLit: '#b5fdff',
  cyanDeep: '#0c8eb8',
  white: '#ffffff',
  ice: '#e8fcff',
  voltGold: '#fff066',
};

const ORBITAL_DUR = 2.20;
const BEAT1_END = 0.45; // Orbital lock-on
const BEAT2_END = 0.62; // Anticipation guide needle + flash
const BEAT3_END = 1.55; // Colossal volumetric orbital cannon discharge

const MAX_ORBITALS = 2;
const MAX_CAST_FX = 4;
const MAX_BITE_FX = 4;
const MAX_CATCH_FX = 6;
const GLYPH_STREAM_COUNT = 14;
const ORBITAL_DEBRIS_COUNT = 22;

// ═══════════════════════════════════════════════════════════════════════════
//  PURE GEOMETRIC HUD, CYBER-ANIME & CHROMATIC DRAWING HELPERS
// ═══════════════════════════════════════════════════════════════════════════

/** Trace a Trigger-style chamfered octagonal HUD rectangle. */
function traceChamferRect(g, x, y, w, h, cut) {
  const c = Math.max(0, Math.min(cut, Math.min(Math.abs(w), Math.abs(h)) * 0.45));
  g.beginPath();
  g.moveTo(x + c, y);
  g.lineTo(x + w - c, y);
  g.lineTo(x + w, y + c);
  g.lineTo(x + w, y + h - c);
  g.lineTo(x + w - c, y + h);
  g.lineTo(x + c, y + h);
  g.lineTo(x, y + h - c);
  g.lineTo(x, y + c);
  g.closePath();
}

/** Trace a crisp regular hexagon centered at (x, y). */
function traceHex(g, x, y, r, rot = 0) {
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = rot + (i / 6) * TAU;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
}

/** Draw a hard-edged chamfered HUD corner bracket with ink contour & micro telemetry ticks. */
function drawCyberCornerBracket(g, x, y, sx, sy, size, thick, color, accent, alpha = 1) {
  if (alpha <= 0.01 || size <= 2) return;
  const baseA = g.globalAlpha * clamp(alpha, 0, 1);
  const bev = size * 0.24;
  const leg = size;

  g.save();
  g.translate(x, y);
  g.scale(sx, sy);
  g.lineJoin = 'miter';
  g.lineCap = 'square';

  // Crisp #1d1a4a ink backing for anime readability over bright water
  g.globalAlpha = baseA * 0.85;
  g.strokeStyle = PAL.ink;
  g.lineWidth = thick + 2.6;
  g.beginPath();
  g.moveTo(leg, 0);
  g.lineTo(bev, 0);
  g.lineTo(0, bev);
  g.lineTo(0, leg);
  g.stroke();

  // Primary luminous neon bracket edge
  g.globalAlpha = baseA;
  g.strokeStyle = color;
  g.lineWidth = thick;
  g.stroke();

  // Offset inner parallel accent chevron
  g.globalAlpha = baseA * 0.88;
  g.strokeStyle = accent;
  g.lineWidth = Math.max(1.0, thick * 0.55);
  g.beginPath();
  g.moveTo(leg * 0.62, thick * 1.65);
  g.lineTo(bev + thick * 0.8, thick * 1.65);
  g.lineTo(thick * 1.65, bev + thick * 0.8);
  g.lineTo(thick * 1.65, leg * 0.62);
  g.stroke();

  // Corner lock pip diamond & outer micro tick bar
  g.fillStyle = PAL.white;
  g.beginPath();
  g.moveTo(0, -thick * 1.0);
  g.lineTo(thick * 1.0, 0);
  g.lineTo(0, thick * 1.0);
  g.lineTo(-thick * 1.0, 0);
  g.closePath();
  g.fill();

  g.strokeStyle = color;
  g.lineWidth = Math.max(1.0, thick * 0.65);
  g.beginPath();
  g.moveTo(leg * 0.72, -thick * 1.5);
  g.lineTo(leg * 1.05, -thick * 1.5);
  g.stroke();

  g.restore();
}

/** Tiny chamfered hex-node data packet racing along the laser fishing line. */
function drawHexPacket(g, x, y, r, rot, fill, edge, core, alpha = 1) {
  if (alpha <= 0.01 || r <= 0.8) return;
  const baseA = g.globalAlpha * clamp(alpha, 0, 1);
  g.save();
  g.translate(x, y);
  g.rotate(rot);

  // Additive neon halo ring (sharp hexagonal, never a mushy blob)
  g.save();
  g.globalCompositeOperation = 'lighter';
  traceHex(g, 0, 0, r * 1.55, 0);
  g.strokeStyle = edge;
  g.lineWidth = Math.max(1.2, r * 0.4);
  g.globalAlpha = baseA * 0.55;
  g.stroke();
  g.restore();

  // Crisp ink border + solid cel hex shell
  traceHex(g, 0, 0, r, 0);
  g.fillStyle = fill;
  g.globalAlpha = baseA;
  g.fill();
  g.strokeStyle = PAL.ink;
  g.lineWidth = Math.max(1.1, r * 0.28);
  g.stroke();

  // Internal bright diamond bit core
  const cr = r * 0.5;
  g.fillStyle = core;
  g.beginPath();
  g.moveTo(0, -cr);
  g.lineTo(cr * 1.15, 0);
  g.lineTo(0, cr);
  g.lineTo(-cr * 1.15, 0);
  g.closePath();
  g.fill();

  g.restore();
}

/**
 * 3D-projected rotating holographic pyramid targeting halo.
 * Split into 'back' and 'front' passes so the real bobber sprite sits crisply inside!
 */
function drawWireframePyramid(g, x, y, radius, height, rotY, tilt, color, accent, alpha, pass = 'both') {
  if (alpha <= 0.01 || radius <= 2) return;
  const baseA = g.globalAlpha * clamp(alpha, 0, 1);

  // Inverted + upright dual-beacon apexes framing bobber center cleanly
  const apexTop = [0, -height * 0.78, 0];
  const apexBot = [0, height * 0.54, 0];
  const baseVerts = [];
  for (let i = 0; i < 4; i++) {
    const a = rotY + (i / 4) * TAU;
    baseVerts.push([Math.cos(a) * radius, 0, Math.sin(a) * radius]);
  }

  const project = (vx, vy, vz) => ({
    px: x + vx,
    py: y + vy + vz * tilt,
    depth: vz,
  });

  const pTop = project(apexTop[0], apexTop[1], apexTop[2]);
  const pBot = project(apexBot[0], apexBot[1], apexBot[2]);
  const pBase = baseVerts.map((v) => project(v[0], v[1], v[2]));

  const edges = [];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    edges.push([pBase[i], pBase[j], (pBase[i].depth + pBase[j].depth) * 0.5, true]);
    edges.push([pTop, pBase[i], pBase[i].depth * 0.8, false]);
    edges.push([pBot, pBase[i], pBase[i].depth * 0.8, false]);
  }

  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';

  for (let i = 0; i < edges.length; i++) {
    const [a, b, depth, isBase] = edges[i];
    const isFront = depth >= 0;
    if (pass === 'back' && isFront) continue;
    if (pass === 'front' && !isFront) continue;

    // Front edges stand out sharply over back edges
    g.globalAlpha = baseA * (isFront ? 0.92 : 0.48);

    // Ink contour backing
    g.strokeStyle = PAL.ink;
    g.lineWidth = (isFront ? 3.4 : 2.2) + (isBase ? 0.5 : 0);
    g.beginPath();
    g.moveTo(a.px, a.py);
    g.lineTo(b.px, b.py);
    g.stroke();

    // Luminous neon wireframe edge
    g.strokeStyle = isFront ? color : accent;
    g.lineWidth = isFront ? (isBase ? 1.9 : 1.5) : 1.15;
    g.stroke();
  }

  // Subtle holographic facet planes behind bobber on 'back' pass
  if (pass === 'back' || pass === 'both') {
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const avgZ = (pBase[i].depth + pBase[j].depth) * 0.5;
      if (avgZ > 0.05) continue;
      g.fillStyle = i % 2 === 0 ? accent : color;
      g.globalAlpha = baseA * 0.14;
      g.beginPath();
      g.moveTo(pTop.px, pTop.py);
      g.lineTo(pBase[i].px, pBase[i].py);
      g.lineTo(pBase[j].px, pBase[j].py);
      g.closePath();
      g.fill();
    }
  }

  // Crisp glowing vertex diamond nodes
  const drawNode = (pt, col, sz, aMul) => {
    g.globalAlpha = baseA * aMul;
    g.fillStyle = PAL.ink;
    g.beginPath();
    g.moveTo(pt.px, pt.py - sz - 1.2);
    g.lineTo(pt.px + sz + 1.2, pt.py);
    g.lineTo(pt.px, pt.py + sz + 1.2);
    g.lineTo(pt.px - sz - 1.2, pt.py);
    g.closePath();
    g.fill();

    g.fillStyle = col;
    g.beginPath();
    g.moveTo(pt.px, pt.py - sz);
    g.lineTo(pt.px + sz, pt.py);
    g.lineTo(pt.px, pt.py + sz);
    g.lineTo(pt.px - sz, pt.py);
    g.closePath();
    g.fill();
  };

  if (pass === 'back' || pass === 'both') {
    drawNode(pTop, PAL.white, 3.0, 0.95);
    drawNode(pBot, accent, 2.5, 0.85);
    for (let i = 0; i < 4; i++) {
      if (pBase[i].depth < 0) drawNode(pBase[i], accent, 2.2, 0.72);
    }
  }
  if (pass === 'front' || pass === 'both') {
    for (let i = 0; i < 4; i++) {
      if (pBase[i].depth >= 0) drawNode(pBase[i], PAL.white, 2.4, 0.92);
    }
  }

  g.restore();
}

/**
 * Procedural geometric cyber glyph strip (hard-edged katakana/hex/binary strokes — zero font dependency).
 */
function drawCyberGlyph(g, x, y, size, seed, color, alpha = 1) {
  if (alpha <= 0.01 || size <= 1.2) return;
  const variant = Math.floor(hash2(seed * 7.3, 3.1) * 6);
  const w = size * 0.72;
  const h = size;
  const baseA = g.globalAlpha * clamp(alpha, 0, 1);

  g.save();
  g.translate(x, y);
  g.globalAlpha = baseA;
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = Math.max(1.1, size * 0.16);
  g.lineCap = 'square';
  g.lineJoin = 'miter';

  switch (variant) {
    case 0: // Angular cyber-katakana hook
      g.beginPath();
      g.moveTo(-w * 0.45, -h * 0.42);
      g.lineTo(w * 0.45, -h * 0.42);
      g.lineTo(w * 0.18, h * 0.42);
      g.moveTo(-w * 0.35, 0);
      g.lineTo(w * 0.32, 0);
      g.stroke();
      break;
    case 1: // Binary stacked bars + dot
      g.fillRect(-w * 0.45, -h * 0.42, w * 0.9, size * 0.18);
      g.fillRect(-w * 0.45, -h * 0.04, w * 0.32, size * 0.18);
      g.fillRect(w * 0.08, -h * 0.04, w * 0.37, size * 0.18);
      g.fillRect(-w * 0.15, h * 0.28, w * 0.6, size * 0.16);
      break;
    case 2: // Chamfered hex bracket glyph
      g.beginPath();
      g.moveTo(-w * 0.15, -h * 0.44);
      g.lineTo(w * 0.42, -h * 0.44);
      g.lineTo(w * 0.42, h * 0.44);
      g.lineTo(-w * 0.15, h * 0.44);
      g.moveTo(-w * 0.42, -h * 0.2);
      g.lineTo(-w * 0.42, h * 0.2);
      g.stroke();
      break;
    case 3: // Slash-cross hex rune
      g.beginPath();
      g.moveTo(-w * 0.42, h * 0.4);
      g.lineTo(w * 0.42, -h * 0.4);
      g.moveTo(-w * 0.42, -h * 0.4);
      g.lineTo(0, -h * 0.05);
      g.moveTo(0, h * 0.08);
      g.lineTo(w * 0.42, h * 0.4);
      g.stroke();
      break;
    case 4: // Diamond telemetry node
      g.beginPath();
      g.moveTo(0, -h * 0.44);
      g.lineTo(w * 0.44, 0);
      g.lineTo(0, h * 0.44);
      g.lineTo(-w * 0.44, 0);
      g.closePath();
      g.stroke();
      g.fillRect(-size * 0.12, -size * 0.12, size * 0.24, size * 0.24);
      break;
    default: // Digital chevron stack
      g.beginPath();
      g.moveTo(-w * 0.42, -h * 0.18);
      g.lineTo(0, -h * 0.44);
      g.lineTo(w * 0.42, -h * 0.18);
      g.moveTo(-w * 0.42, h * 0.28);
      g.lineTo(0, h * 0.02);
      g.lineTo(w * 0.42, h * 0.28);
      g.stroke();
      break;
  }
  g.restore();
}

/**
 * Sandevistan / Trigger-style chromatic cyber-Koma afterimage silhouette.
 * Features spiky cat ears, glowing cyber-visor goggles, angled tech-collar jacket, & flowing tails.
 */
function drawKomaCyberAfterimage(g, x, y, scale, tilt, fillCol, rimCol, visorCol, alpha, sliceSeed = 0) {
  if (alpha <= 0.01) return;
  const baseA = g.globalAlpha * clamp(alpha, 0, 1);

  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  g.scale(scale, scale);

  // Horizontal glitch slice shift (subtle Edgerunners silhouette chop)
  const body = new Path2D();
  // Flowing angled cyber-coat / scarf whipping back
  body.moveTo(-12, -26);
  body.lineTo(-42, -32);
  body.lineTo(-32, -22);
  body.lineTo(-50, -17);
  body.lineTo(-22, -13);
  // Boots / perched cat stance
  body.lineTo(-14, 0);
  body.lineTo(14, 0);
  body.lineTo(17, -14);
  // Forward tech jacket shoulder & arm
  body.lineTo(24, -22);
  body.lineTo(16, -28);
  // Cat head right cheek -> ear -> crown -> left ear -> cheek
  body.lineTo(20, -39);
  body.lineTo(22, -55); // Right pointed cyber cat ear
  body.lineTo(10, -47);
  body.lineTo(-2, -48);
  body.lineTo(-13, -57); // Left pointed cyber cat ear
  body.lineTo(-17, -40);
  body.lineTo(-14, -28);
  body.closePath();

  // Sharp neon Sandevistan speed-bars trailing horizontally behind silhouette
  g.globalAlpha = baseA * 0.72;
  g.fillStyle = rimCol;
  for (let i = 0; i < 4; i++) {
    const sy = -44 + i * 11 + (hash2(sliceSeed + i, 2.3) - 0.5) * 3;
    const sw = 18 + hash2(i * 4.1, sliceSeed + 1) * 32;
    g.fillRect(-16 - sw, sy, sw, 2.1);
  }

  // Translucent neon silhouette fill with crisp ink/rim double contour
  g.globalAlpha = baseA * 0.44;
  g.fillStyle = fillCol;
  g.fill(body);

  // Horizontal quantized scanline gaps sliced over silhouette via thin bright bars
  g.save();
  g.clip(body);
  g.globalAlpha = baseA * 0.28;
  g.fillStyle = PAL.white;
  for (let sy = -52; sy < -2; sy += 7) {
    if (hash2(sy, sliceSeed) > 0.45) g.fillRect(-52, sy, 80, 1.4);
  }
  g.restore();

  // Crisp exterior silhouette rim
  g.globalAlpha = baseA * 0.88;
  g.strokeStyle = rimCol;
  g.lineWidth = 1.9;
  g.lineJoin = 'miter';
  g.stroke(body);

  // Signature glowing cyber cat-ear visor slit + trailing light streak!
  g.fillStyle = visorCol;
  g.globalAlpha = baseA * 0.96;
  g.beginPath();
  g.moveTo(-2, -40);
  g.lineTo(20, -42);
  g.lineTo(22, -36);
  g.lineTo(-1, -35);
  g.closePath();
  g.fill();

  g.fillStyle = PAL.white;
  g.beginPath();
  g.moveTo(4, -39.2);
  g.lineTo(18, -40.4);
  g.lineTo(19, -38.0);
  g.lineTo(4.5, -37.6);
  g.closePath();
  g.fill();

  g.restore();
}

/** Faceted cel-shaded holographic data-shard debris (Beat 4 fallout & catches). */
function drawDataShard(g, x, y, size, rot, flip, colA, colB, alpha = 1) {
  if (alpha <= 0.01 || size <= 0.8) return;
  const baseA = g.globalAlpha * clamp(alpha, 0, 1);

  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(1, Math.max(0.28, flip));

  // Hard chromatic split ghost edge shifted slightly left/right
  g.globalAlpha = baseA * 0.45;
  g.fillStyle = colB;
  g.beginPath();
  g.moveTo(-size * 0.35 - 2.2, -size * 1.15);
  g.lineTo(size * 0.95 - 2.2, -size * 0.15);
  g.lineTo(size * 0.28 - 2.2, size * 1.12);
  g.lineTo(-size * 0.88 - 2.2, size * 0.22);
  g.closePath();
  g.fill();

  // Main faceted polygon with cel split
  g.beginPath();
  g.moveTo(-size * 0.35, -size * 1.15);
  g.lineTo(size * 0.95, -size * 0.15);
  g.lineTo(size * 0.28, size * 1.12);
  g.lineTo(-size * 0.88, size * 0.22);
  g.closePath();

  g.globalAlpha = baseA;
  g.fillStyle = colA;
  g.fill();

  // Lower cel shadow facet
  g.beginPath();
  g.moveTo(-size * 0.88, size * 0.22);
  g.lineTo(size * 0.95, -size * 0.15);
  g.lineTo(size * 0.28, size * 1.12);
  g.closePath();
  g.fillStyle = colB;
  g.globalAlpha = baseA * 0.72;
  g.fill();

  // Crisp #1d1a4a anime contour
  g.beginPath();
  g.moveTo(-size * 0.35, -size * 1.15);
  g.lineTo(size * 0.95, -size * 0.15);
  g.lineTo(size * 0.28, size * 1.12);
  g.lineTo(-size * 0.88, size * 0.22);
  g.closePath();
  g.globalAlpha = baseA;
  g.strokeStyle = PAL.ink;
  g.lineWidth = Math.max(1.1, size * 0.2);
  g.lineJoin = 'miter';
  g.stroke();

  // Razor white specular ridge + circuit crossbar
  g.strokeStyle = PAL.white;
  g.lineWidth = Math.max(0.8, size * 0.14);
  g.beginPath();
  g.moveTo(-size * 0.35, -size * 1.15);
  g.lineTo(size * 0.28, size * 1.12);
  g.moveTo(-size * 0.5, -size * 0.12);
  g.lineTo(size * 0.55, -size * 0.12);
  g.stroke();

  g.restore();
}

/** Foreshortened hexagonal blast / telemetry ring on the water plane. */
function drawOrbitalHexRing(g, x, y, rx, ry, rot, color, accent, lw, alpha = 1) {
  if (alpha <= 0.01 || rx <= 2 || ry <= 1) return;
  const baseA = g.globalAlpha * clamp(alpha, 0, 1);

  g.save();
  g.translate(x, y);
  g.lineJoin = 'miter';
  g.lineCap = 'square';

  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = rot + (i / 6) * TAU;
    pts.push([Math.cos(a) * rx, Math.sin(a) * ry]);
  }

  // Ink shadow ring for punchy Trigger separation
  g.globalAlpha = baseA * 0.78;
  g.strokeStyle = PAL.ink;
  g.lineWidth = lw + 2.8;
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < 6; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
  g.stroke();

  // Bright primary hex perimeter
  g.globalAlpha = baseA;
  g.strokeStyle = color;
  g.lineWidth = lw;
  g.stroke();

  // Segmented inner tick-edges & vertex diamond nodes
  g.strokeStyle = accent;
  g.lineWidth = Math.max(1.0, lw * 0.5);
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % 6];
    g.moveTo(lerp(a[0], b[0], 0.28) * 0.9, lerp(a[1], b[1], 0.28) * 0.9);
    g.lineTo(lerp(a[0], b[0], 0.72) * 0.9, lerp(a[1], b[1], 0.72) * 0.9);
  }
  g.stroke();

  g.fillStyle = PAL.white;
  for (let i = 0; i < 6; i++) {
    const [px, py] = pts[i];
    const sz = Math.max(2.0, lw * 0.95);
    g.beginPath();
    g.moveTo(px, py - sz);
    g.lineTo(px + sz * 1.1, py);
    g.lineTo(px, py + sz);
    g.lineTo(px - sz * 1.1, py);
    g.closePath();
    g.fill();
  }

  g.restore();
}

/**
 * Twin counter-wound helical plasma coils rising around the orbital cannon shaft.
 * Call with frontPass=false BEFORE drawVolumetricBeam and frontPass=true AFTER for 3D depth!
 */
function drawHelicalPlasmaCoils(g, x, yTop, yBot, radius, turns, time, frontPass, colOuter, colCore, lw, alpha) {
  if (alpha <= 0.01 || radius <= 2) return;
  const baseA = g.globalAlpha * clamp(alpha, 0, 1);
  const segs = 44;

  g.save();
  g.globalCompositeOperation = 'lighter';
  g.lineCap = 'round';
  g.lineJoin = 'round';

  for (let strand = 0; strand < 2; strand++) {
    const phaseOff = strand * Math.PI;
    const strandCol = strand === 0 ? colOuter : PAL.cyan;
    const dir = strand === 0 ? 1 : -1;

    let drawing = false;
    let curPath = new Path2D();
    const flush = () => {
      if (!drawing) return;
      g.strokeStyle = strandCol;
      g.lineWidth = lw * 2.2;
      g.globalAlpha = baseA * (frontPass ? 0.52 : 0.28);
      g.stroke(curPath);

      g.strokeStyle = frontPass ? colCore : strandCol;
      g.lineWidth = lw * (frontPass ? 0.85 : 0.65);
      g.globalAlpha = baseA * (frontPass ? 0.96 : 0.45);
      g.stroke(curPath);

      curPath = new Path2D();
      drawing = false;
    };

    for (let i = 0; i <= segs; i++) {
      const u = i / segs; // 0 = bottom impact, 1 = sky top
      const py = lerp(yBot, yTop, u);
      const flare = 1 + (1 - u) * 0.28 + Math.sin(u * Math.PI) * 0.14;
      const ang = u * turns * TAU * dir - time * 14.5 + phaseOff;
      const sinA = Math.sin(ang);
      const inFront = sinA >= 0;

      if (inFront === frontPass) {
        const px = x + Math.cos(ang) * radius * flare;
        const depthY = sinA * radius * 0.16;
        if (!drawing) {
          curPath.moveTo(px, py + depthY);
          drawing = true;
        } else {
          curPath.lineTo(px, py + depthY);
        }
      } else {
        flush();
      }
    }
    flush();
  }

  g.restore();
}

/** Anamorphic horizontal/vertical neon lens flare diamond cross. */
function drawAnamorphicCross(g, x, y, spanX, spanY, thick, colOuter, colCore, alpha) {
  if (alpha <= 0.01) return;
  const baseA = g.globalAlpha * clamp(alpha, 0, 1);

  g.save();
  g.globalCompositeOperation = 'lighter';
  g.translate(x, y);

  // Horizontal blade
  g.globalAlpha = baseA * 0.68;
  g.fillStyle = colOuter;
  g.beginPath();
  g.moveTo(-spanX, 0);
  g.lineTo(0, -thick * 1.35);
  g.lineTo(spanX, 0);
  g.lineTo(0, thick * 1.35);
  g.closePath();
  g.fill();

  g.globalAlpha = baseA;
  g.fillStyle = colCore;
  g.beginPath();
  g.moveTo(-spanX * 0.82, 0);
  g.lineTo(0, -thick * 0.55);
  g.lineTo(spanX * 0.82, 0);
  g.lineTo(0, thick * 0.55);
  g.closePath();
  g.fill();

  // Vertical blade
  if (spanY > 2) {
    g.globalAlpha = baseA * 0.58;
    g.fillStyle = colOuter;
    g.beginPath();
    g.moveTo(0, -spanY);
    g.lineTo(thick * 0.95, 0);
    g.lineTo(0, spanY);
    g.lineTo(-thick * 0.95, 0);
    g.closePath();
    g.fill();

    g.globalAlpha = baseA;
    g.fillStyle = colCore;
    g.beginPath();
    g.moveTo(0, -spanY * 0.78);
    g.lineTo(thick * 0.42, 0);
    g.lineTo(0, spanY * 0.78);
    g.lineTo(-thick * 0.42, 0);
    g.closePath();
    g.fill();
  }

  g.restore();
}

// ═══════════════════════════════════════════════════════════════════════════
//  SET 07 RENDERER FACTORY
// ═══════════════════════════════════════════════════════════════════════════

export function createSetRenderer() {
  let time = 0;
  let seedSeq = 1;

  // Bounded ambient rising data-glyph ribbons pool (recycled in-place for zero GC)
  const glyphPool = Array.from({ length: GLYPH_STREAM_COUNT }, (_, i) => ({
    xNorm: 0.28 + hash2(i * 5.7, 1.3) * 0.66,
    yOff: hash2(i * 3.1, 8.9),
    speed: 0.22 + hash2(i * 9.7, 4.1) * 0.24,
    size: 7.5 + hash2(i * 2.3, 11.7) * 4.5,
    count: 3 + (i % 3),
    isMagenta: i % 3 === 0,
    ph: hash2(i * 6.3, 5.5) * TAU,
    seed: i * 17 + 3,
  }));

  // Bounded transient event queues
  const orbitals = [];
  const castFx = [];
  const biteFx = [];
  const catchFx = [];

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

  // ─── 1. UPDATE ───────────────────────────────────────────────────────────

  function update(dt, ctx = {}) {
    const safeDt = clamp(Number(dt) || 0, 0, 0.05);
    time = ctx.t ?? (time + safeDt);

    const W = ctx.W || 960;
    const H = ctx.H || 540;
    const sc = ctx.actorScale || 1;
    const tierCount = ctx.tierCount || 0;
    const vfx = ctx.vfx || null;
    const stacks = clamp(Number(ctx.rt?.overclockStacks) || 0, 0, 5);
    const speedBoost = 1 + stacks * 0.16 + (ctx.rt?.feverActive ? 0.45 : 0);

    // Step ambient data-glyph streams (active at 2pc+)
    if (tierCount >= 2) {
      for (let i = 0; i < glyphPool.length; i++) {
        const st = glyphPool[i];
        st.yOff += st.speed * speedBoost * safeDt;
        if (st.yOff > 1.25) {
          st.yOff = -0.1;
          st.xNorm = 0.26 + hash2(time * 0.7 + i * 3.3, st.ph) * 0.68;
        }
      }
    }

    // Step active 7pc orbital cannon sequences & fire synchronized beat VFX
    let wIdx = 0;
    for (let i = 0; i < orbitals.length; i++) {
      const orb = orbitals[i];
      orb.t += safeDt;
      const bx = orb.xNorm * W;
      const by = orb.yNorm * H;

      // Beat 2 Trigger: Anticipation impact flash + tight shake!
      if (!orb.beat2Fired && orb.t >= BEAT1_END) {
        orb.beat2Fired = true;
        vfx?.triggerImpactFrame?.(0.11, 'cyber', 0.045);
        vfx?.addCameraShake?.(9.5);
        vfx?.spawnRipple?.(bx, by + 2, {
          rx: 88 * sc,
          ry: 24 * sc,
          dur: 0.48,
          color: PAL.white,
          accent: PAL.cyan,
          lw: 3.2,
          doubleRing: true,
        });
      }

      // Beat 3 Trigger: Colossal orbital beam slams the water!
      if (!orb.beat3Fired && orb.t >= BEAT2_END) {
        orb.beat3Fired = true;
        vfx?.triggerImpactFrame?.(0.16, 'cyber', 0.055);
        vfx?.addCameraShake?.(18.5);
        vfx?.spawnWaterSplash?.(bx, by, {
          scale: 1.55 * sc,
          tier: 4,
          color: PAL.cyan,
          foamColor: PAL.white,
          droplets: 22,
          mist: true,
        });
        vfx?.spawnImpactBurst?.(bx, by - 12 * sc, {
          scale: 1.35 * sc,
          color: PAL.white,
          shade: PAL.cyan,
          accent: PAL.magenta,
          shards: 16,
          rings: 3,
          shake: 12,
        });
        vfx?.spawnLightning?.(bx - 26 * sc, -18, bx - 6 * sc, by, {
          color: PAL.magenta,
          coreColor: PAL.white,
          branches: 3,
          width: 4.2,
          dur: 0.48,
          depth: 3,
          jagged: 0.25,
          splashAtEnd: false,
        });
        vfx?.spawnLightning?.(bx + 24 * sc, -18, bx + 10 * sc, by, {
          color: PAL.cyan,
          coreColor: PAL.white,
          branches: 2,
          width: 3.6,
          dur: 0.44,
          depth: 3,
          jagged: 0.24,
          splashAtEnd: false,
        });
        vfx?.spawnParticles?.(bx, by - 8 * sc, {
          count: 18,
          kind: 'spark',
          color: PAL.cyanLit,
          accent: PAL.magenta,
          speed: 320,
          spread: Math.PI * 1.15,
          dir: -Math.PI * 0.5,
          grav: 180,
          size: 5.2,
          life: 0.62,
        });
      }

      // Mid-burn secondary plasma shock ripple & rumble during Beat 3
      if (!orb.beat3MidFired && orb.t >= BEAT2_END + 0.36) {
        orb.beat3MidFired = true;
        vfx?.addCameraShake?.(8.0);
        vfx?.spawnRipple?.(bx, by + 3, {
          rx: 138 * sc,
          ry: 36 * sc,
          dur: 0.72,
          color: PAL.magentaHot,
          accent: PAL.cyan,
          lw: 3.0,
          doubleRing: true,
        });
      }

      // Beat 4 Trigger: Steam burst & lingering ionization sparks
      if (!orb.beat4Fired && orb.t >= BEAT3_END) {
        orb.beat4Fired = true;
        vfx?.spawnSmokePuff?.(bx, by - 6 * sc, {
          count: 4,
          size: 17 * sc,
          vx: 0,
          vy: -44,
          spread: 46 * sc,
          fill: PAL.ice,
          shade: PAL.cyan,
          rim: PAL.magentaHot,
          life: 0.78,
        });
        vfx?.spawnKira?.(bx, by - 22 * sc, {
          count: 6,
          radius: 11 * sc,
          color: PAL.white,
          accent: PAL.magenta,
          spread: 58 * sc,
          life: 0.62,
        });
      }

      if (orb.t < orb.dur) {
        orbitals[wIdx++] = orb;
      }
    }
    orbitals.length = wIdx;

    // Step compact transient FX queues
    for (const arr of [castFx, biteFx, catchFx]) {
      let k = 0;
      for (let i = 0; i < arr.length; i++) {
        arr[i].t += safeDt;
        if (arr[i].t < arr[i].dur) arr[k++] = arr[i];
      }
      arr.length = k;
    }
  }

  // ─── 2. DRAW LINE (Fiber-Optic Laser + Binary Pulses + Hex Packets) ─────

  function drawLine(g, x0, y0, x1, y1, opts = {}) {
    const t = opts.t ?? time;
    const tension = clamp(Number(opts.tension) || 0, 0, 1);
    const phase = opts.phase || 'waiting';
    const slot = opts.slot || 0;
    const isBiting = phase === 'biting';
    const isCasting = phase === 'casting';
    const isReeling = phase === 'reeling';
    const hot = isBiting || tension > 0.52;

    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    if (dist < 2) return;

    const ux = dx / dist;
    const uy = dy / dist;
    const nx = -uy;
    const ny = ux;

    // Natural sag when calm; snaps taut into a razor laser when biting/high tension
    const sagBase = isCasting ? -dist * 0.05 : isBiting ? 0 : (1 - tension) * Math.min(28, dist * 0.11);
    const sag = sagBase + (isBiting ? 0 : Math.sin(t * 3.1 + slot * 1.9) * 3.5);
    const cpx = (x0 + x1) * 0.5 + nx * (hot ? 0 : sag * 0.12);
    const cpy = (y0 + y1) * 0.5 + (isCasting ? sag : Math.max(0, sag));

    const evalPt = (u) => {
      const m = 1 - u;
      return {
        x: m * m * x0 + 2 * m * u * cpx + u * u * x1,
        y: m * m * y0 + 2 * m * u * cpy + u * u * y1,
      };
    };

    const evalTanAng = (u) => {
      const tx = 2 * (1 - u) * (cpx - x0) + 2 * u * (x1 - cpx);
      const ty = 2 * (1 - u) * (cpy - y0) + 2 * u * (y1 - cpy);
      return Math.atan2(ty, tx);
    };

    // Quantized on-twos glitch displacement when biting or high tension
    const glitchStep = Math.floor(t * 24);
    const buildLinePath = (offX = 0, offY = 0, jitterAmp = 0) => {
      const p = new Path2D();
      const segs = hot ? 14 : 10;
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const pt = evalPt(u);
        let j = 0;
        if (jitterAmp > 0 && i > 0 && i < segs) {
          const env = Math.sin(u * Math.PI);
          j = (hash2(glitchStep * 7.1 + i * 3.7, slot * 11.3 + 2.9) - 0.5) * 2 * jitterAmp * env;
        }
        const px = pt.x + offX + nx * j;
        const py = pt.y + offY + ny * j;
        if (i === 0) p.moveTo(px, py);
        else p.lineTo(px, py);
      }
      return p;
    };

    const jitterAmp = isBiting ? 7.2 + tension * 5.2 : hot ? (tension - 0.48) * 9.5 : 0;
    const mainPath = buildLinePath(0, 0, jitterAmp);

    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';

    // Chromatic split ghost laser echoes during high-tension glitch or biting!
    if (hot) {
      const split = (isBiting ? 3.8 : 2.2) + Math.sin(t * 46) * 1.1;
      const ghostM = buildLinePath(nx * split, ny * split, jitterAmp * 1.25);
      const ghostC = buildLinePath(-nx * split, -ny * split, jitterAmp * 1.25);
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = PAL.magenta;
      g.lineWidth = 2.0;
      g.globalAlpha = 0.72;
      g.stroke(ghostM);
      g.strokeStyle = PAL.cyan;
      g.stroke(ghostC);
      g.restore();
    }

    // Pass 1: Wide additive neon fiber sheath
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = isBiting ? PAL.crimson : PAL.magenta;
    g.lineWidth = isBiting ? 10.5 : 7.2;
    g.globalAlpha = isBiting ? 0.36 : 0.24;
    g.stroke(mainPath);
    g.restore();

    // Pass 2: Crisp #1d1a4a anime ink border so line cuts sharply over daylight skies/water
    g.strokeStyle = PAL.ink;
    g.lineWidth = isBiting ? 5.6 : 4.6;
    g.globalAlpha = 0.86;
    g.stroke(mainPath);

    // Pass 3: Razor magenta outer sheath
    g.strokeStyle = isBiting ? PAL.crimson : PAL.magenta;
    g.lineWidth = isBiting ? 3.6 : 2.8;
    g.globalAlpha = 0.98;
    g.stroke(mainPath);

    // Pass 4: Electric cyan inner strand
    g.strokeStyle = PAL.cyan;
    g.lineWidth = isBiting ? 2.1 : 1.75;
    g.globalAlpha = 0.96;
    g.stroke(mainPath);

    // Pass 5: Blinding white optic core spine
    g.strokeStyle = PAL.white;
    g.lineWidth = isBiting ? 1.25 : 0.95;
    g.globalAlpha = 0.96;
    g.stroke(mainPath);

    // Pass 6: Flowing binary light pulses racing rod -> bobber
    const pulseSpeed = isBiting ? 2.8 : isReeling ? 2.1 : 1.15;
    const pulseCount = Math.max(4, Math.min(9, Math.round(dist / 52)));
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < pulseCount; i++) {
      const bit = hash2(i * 4.3, slot * 7.1) > 0.46;
      const u = ((t * pulseSpeed) + i / pulseCount) % 1;
      const uTail = Math.max(0, u - (bit ? 0.055 : 0.022));
      const p0 = evalPt(uTail);
      const p1 = evalPt(u);
      const ang = evalTanAng(u);
      const fade = Math.sin(u * Math.PI);
      const col = (i + (isBiting ? glitchStep : 0)) % 2 === 0 ? PAL.cyanLit : PAL.magentaHot;

      g.strokeStyle = col;
      g.lineWidth = bit ? 3.4 : 2.6;
      g.globalAlpha = fade * (isBiting ? 0.95 : 0.82);
      g.beginPath();
      g.moveTo(p0.x, p0.y);
      g.lineTo(p1.x, p1.y);
      g.stroke();

      // Tiny perpendicular binary tick mark on "1" bits
      if (bit && fade > 0.3) {
        const px = p1.x + Math.cos(ang + Math.PI * 0.5) * 4.8;
        const py = p1.y + Math.sin(ang + Math.PI * 0.5) * 4.8;
        const qx = p1.x - Math.cos(ang + Math.PI * 0.5) * 4.8;
        const qy = p1.y - Math.sin(ang + Math.PI * 0.5) * 4.8;
        g.strokeStyle = PAL.white;
        g.lineWidth = 1.25;
        g.globalAlpha = fade * 0.78;
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(qx, qy);
        g.stroke();
      }
    }
    g.restore();

    // Pass 7: Hex-node data packets zipping rod -> bobber
    const pktCount = isBiting ? 3 : 2;
    const pktSpeed = isBiting ? 1.85 : isCasting ? 2.4 : 0.82;
    for (let i = 0; i < pktCount; i++) {
      const u = ((t * pktSpeed) + i / pktCount + slot * 0.31) % 1;
      const pt = evalPt(u);
      const ang = evalTanAng(u);
      const env = clamp(Math.sin(u * Math.PI) * 1.6, 0, 1);
      const isCyan = i % 2 === 0;
      drawHexPacket(
        g,
        pt.x,
        pt.y,
        (isBiting ? 5.0 : 4.2) * (0.75 + 0.25 * env),
        ang + t * 5.0,
        isCyan ? PAL.cyan : PAL.magenta,
        isCyan ? PAL.magenta : PAL.cyan,
        PAL.white,
        env
      );
    }

    // Pass 8: High-tension plasma crackle arc hugging the line when biting / strained
    if (hot && dist > 30) {
      const uA = 0.14 + (hash2(glitchStep, 1.3) * 0.25);
      const uB = Math.min(0.94, uA + 0.32 + hash2(glitchStep, 5.7) * 0.24);
      const pa = evalPt(uA);
      const pb = evalPt(uB);
      drawFractalLightning(g, pa.x, pa.y, pb.x, pb.y, {
        seed: glitchStep * 13 + slot * 29,
        depth: 2,
        jagged: isBiting ? 0.30 : 0.22,
        branches: isBiting ? 2 : 1,
        coreColor: PAL.white,
        glowColor: isBiting ? PAL.crimson : PAL.cyan,
        width: isBiting ? 2.4 : 1.7,
        alpha: isBiting ? 0.92 : 0.72,
      });
    }

    // Rod-tip optical emitter flare & casting spearhead
    drawAnamorphicCross(g, x0, y0, 12, 8, 1.6, PAL.magenta, PAL.white, hot ? 0.85 : 0.55);
    if (isCasting || isBiting) {
      drawAnamorphicCross(g, x1, y1, 18, 11, 2.0, isBiting ? PAL.crimson : PAL.cyan, PAL.white, 0.92);
    }

    g.restore();
  }

  // ─── 3. DRAW BOBBER (Holographic Pyramid Halo + Segmented HUD Ring) ──────

  function drawBobber(g, x, y, opts = {}) {
    const t = opts.t ?? time;
    const phase = opts.phase || 'waiting';
    const waitProgress = clamp(Number(opts.waitProgress) || 0, 0, 1);
    const slot = opts.slot || 0;
    const isBiting = phase === 'biting';
    const isWaiting = phase === 'waiting';

    const ringRx = isBiting ? 30 + Math.sin(t * 36) * 4 : 26;
    const ringRy = ringRx * 0.36;
    const bobHoverY = y - 10 + Math.sin(t * 3.8 + slot * 1.7) * 2.2;
    const primary = isBiting ? PAL.crimson : waitProgress > 0.75 ? PAL.magenta : PAL.cyan;
    const secondary = isBiting ? PAL.cyan : waitProgress > 0.75 ? PAL.cyan : PAL.magenta;

    g.save();

    // 1. Water-plane holographic target ellipse & subtle surface radar ticks
    g.save();
    g.globalCompositeOperation = 'lighter';
    const pulse = (t * 0.9 + slot * 0.45) % 1;
    g.strokeStyle = primary;
    g.lineWidth = 1.6;
    g.globalAlpha = (1 - pulse) * (isBiting ? 0.75 : 0.45);
    g.beginPath();
    g.ellipse(x, y + 3, ringRx * (0.65 + pulse * 1.05), ringRy * (0.65 + pulse * 1.05), 0, 0, TAU);
    g.stroke();
    g.restore();

    // Outer dashed hexagonal water reticle
    drawOrbitalHexRing(
      g,
      x,
      y + 3,
      ringRx * 1.06,
      ringRy * 1.08,
      t * (isBiting ? 3.2 : 0.85) + slot * 0.5,
      primary,
      secondary,
      isBiting ? 2.0 : 1.45,
      isBiting ? 0.95 : 0.72
    );

    // 2. Back half of rotating 3D holographic wireframe pyramid targeting halo
    drawWireframePyramid(
      g,
      x,
      bobHoverY,
      isBiting ? 22 : 19,
      isBiting ? 26 : 22,
      t * (isBiting ? 4.4 : 1.55) + slot * 1.2,
      0.32,
      primary,
      secondary,
      isBiting ? 0.95 : 0.78,
      'back'
    );

    // 3. Segmented circular HUD waitProgress ring framing the bobber sprite
    const hudR = isBiting ? 25 + Math.sin(t * 40) * 2.5 : 22;
    const segs = 12;
    const gap = 0.14;
    const filledCount = isBiting ? segs : Math.floor(waitProgress * segs + 0.001);
    const partialFrac = isBiting ? 1 : (waitProgress * segs) - filledCount;
    const baseRot = -Math.PI * 0.5 + (isBiting ? t * 3.8 : t * 0.42);

    g.save();
    g.translate(x, bobHoverY + 2);
    g.lineCap = 'butt';

    // Thin dark backing ring for contrast
    for (let i = 0; i < segs; i++) {
      const a0 = baseRot + (i / segs) * TAU + gap * 0.5;
      const a1 = baseRot + ((i + 1) / segs) * TAU - gap * 0.5;
      g.strokeStyle = PAL.ink;
      g.lineWidth = 4.6;
      g.globalAlpha = 0.52;
      g.beginPath();
      g.arc(0, 0, hudR, a0, a1);
      g.stroke();

      const active = i < filledCount || (isWaiting && i === filledCount && partialFrac > 0.08);
      if (active) {
        const segCol = isBiting
          ? (i % 2 === 0 ? PAL.crimson : PAL.white)
          : (i / segs > 0.72 ? PAL.magenta : PAL.cyan);
        const endA = (i < filledCount || isBiting) ? a1 : lerp(a0, a1, partialFrac);
        g.strokeStyle = segCol;
        g.lineWidth = isBiting ? 2.8 : 2.2;
        g.globalAlpha = isBiting ? 0.98 : 0.9;
        g.beginPath();
        g.arc(0, 0, hudR, a0, endA);
        g.stroke();
      } else {
        g.strokeStyle = 'rgba(64, 245, 255, 0.25)';
        g.lineWidth = 1.4;
        g.globalAlpha = 0.7;
        g.beginPath();
        g.arc(0, 0, hudR, a0, a1);
        g.stroke();
      }
    }

    // Four tightening corner lock-on brackets around the bobber sprite
    const tighten = isBiting ? 19 + Math.sin(t * 48) * 2.5 : lerp(29, 23, waitProgress);
    const bSize = isBiting ? 9 : 6.5;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      drawCyberCornerBracket(
        g,
        sx * tighten * 0.9,
        sy * tighten * 0.85,
        -sx,
        -sy,
        bSize,
        isBiting ? 2.0 : 1.5,
        isBiting ? PAL.crimson : primary,
        PAL.white,
        isBiting ? 0.96 : 0.72
      );
    }

    // Biting chromatic diamond overload spike
    if (isBiting) {
      g.globalAlpha = 0.9;
      drawAnamorphicCross(g, 0, 0, 34, 18, 2.2, PAL.crimson, PAL.white, 0.88);
    }

    g.restore();

    // 4. Subtle front pyramid edges (lower opacity so bobber sprite stays crystal clear inside)
    drawWireframePyramid(
      g,
      x,
      bobHoverY,
      isBiting ? 22 : 19,
      isBiting ? 26 : 22,
      t * (isBiting ? 4.4 : 1.55) + slot * 1.2,
      0.32,
      primary,
      secondary,
      isBiting ? 0.56 : 0.42,
      'front'
    );

    g.restore();
    return false; // Render the actual bobber sprite cleanly inside the holo pyramid!
  }

  // ─── 4. DRAW BACK (2pc+ Neon Scan Grid & HUD + 4pc+ Overclock Aura) ──────

  function drawBack(g, W, H, ctx = {}) {
    const t = ctx.t ?? time;
    const tierCount = ctx.tierCount || 0;
    if (tierCount < 2) return;

    const sc = ctx.actorScale || 1;
    const dockX = ctx.dockX ?? W * 0.2;
    const dockY = ctx.dockY ?? H * 0.56;
    const waterY = ctx.waterY ?? H * 0.62;
    const lines = ctx.lines || [];
    const stacks = clamp(Number(ctx.rt?.overclockStacks) || 0, 0, 5);
    const fever = !!ctx.rt?.feverActive;

    g.save();

    // ═══ 2pc+: Perspective-Projected Neon Scan Grid on Water Surface ═══
    const waterH = Math.max(40, H - waterY);
    const vpX = W * 0.54;
    const vpY = waterY - waterH * 0.42;

    g.save();
    g.beginPath();
    g.rect(0, waterY, W, waterH);
    g.clip();

    // Subtle deep-indigo horizon tint band right under horizon to pop neon lines
    const bandGrad = g.createLinearGradient(0, waterY, 0, H);
    bandGrad.addColorStop(0, 'rgba(18, 13, 54, 0.34)');
    bandGrad.addColorStop(0.45, 'rgba(18, 13, 54, 0.14)');
    bandGrad.addColorStop(1, 'rgba(18, 13, 54, 0.28)');
    g.fillStyle = bandGrad;
    g.fillRect(0, waterY, W, waterH);

    // Horizon laser datum line with magenta/cyan twin ticks
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = PAL.cyan;
    g.lineWidth = 2.0;
    g.globalAlpha = 0.55;
    g.beginPath();
    g.moveTo(0, waterY + 1);
    g.lineTo(W, waterY + 1);
    g.stroke();

    // Diagonal perspective grid rays fanning cleanly from horizon vanishing point
    const rayCount = 15;
    for (let i = 0; i < rayCount; i++) {
      const frac = i / (rayCount - 1) - 0.5;
      const botX = vpX + frac * W * 1.95;
      const topX = lerp(vpX, botX, (waterY - vpY) / (H - vpY));
      const isMajor = i % 3 === 1;
      g.strokeStyle = isMajor ? PAL.magenta : PAL.cyan;
      g.lineWidth = isMajor ? 1.55 : 1.05;
      g.globalAlpha = isMajor ? 0.36 : 0.22;
      g.beginPath();
      g.moveTo(topX, waterY);
      g.lineTo(botX, H + 4);
      g.stroke();
    }

    // Perspective-foreshortened scrolling horizontal depth bars (quadratic depth spacing)
    const hRows = 9;
    const scrollPhase = (t * (0.28 + stacks * 0.05)) % 1;
    for (let r = 0; r < hRows; r++) {
      const u = (r + scrollPhase) / hRows;
      const depth = u * u;
      const ry = waterY + depth * waterH;
      const isAccent = r % 3 === 0;
      g.strokeStyle = isAccent ? PAL.magentaHot : PAL.cyan;
      g.lineWidth = 0.9 + depth * 1.45;
      g.globalAlpha = (0.14 + depth * 0.36) * clamp(u * 3.5, 0, 1);
      g.beginPath();
      g.moveTo(0, ry);
      g.lineTo(W, ry);
      g.stroke();
    }

    // Sweeping horizontal cyber scanline bar gliding across the water grid
    const scanU = (t * 0.24) % 1;
    const scanY = waterY + (scanU * scanU) * waterH;
    const scanEnv = Math.sin(scanU * Math.PI);
    const wakeH = 22 + scanU * 26;
    const wakeGrad = g.createLinearGradient(0, scanY - wakeH, 0, scanY);
    wakeGrad.addColorStop(0, 'rgba(64, 245, 255, 0)');
    wakeGrad.addColorStop(1, 'rgba(64, 245, 255, 0.26)');
    g.fillStyle = wakeGrad;
    g.globalAlpha = 0.85 * scanEnv;
    g.fillRect(0, scanY - wakeH, W, wakeH);

    g.strokeStyle = PAL.white;
    g.lineWidth = 1.8;
    g.globalAlpha = 0.72 * scanEnv;
    g.beginPath();
    g.moveTo(0, scanY);
    g.lineTo(W, scanY);
    g.stroke();
    g.restore();

    g.restore(); // end water clip

    // ═══ 2pc+: Animated Holographic HUD Corner Brackets around Fishing Zone ═══
    let zoneLeft = W * 0.36;
    let zoneRight = W * 0.88;
    let zoneTop = waterY + 14;
    let zoneBot = Math.min(H - 16, waterY + waterH * 0.86);

    // Gently track active fishing lines when present
    if (lines.length > 0) {
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (let i = 0; i < lines.length; i++) {
        const ln = lines[i];
        const lx = ln.curX ?? ln.x ?? ((ln.xNorm ?? 0.6) * W);
        const ly = ln.curY ?? ln.y ?? ((ln.yNorm ?? 0.72) * H);
        if (lx < minX) minX = lx;
        if (lx > maxX) maxX = lx;
        if (ly < minY) minY = ly;
        if (ly > maxY) maxY = ly;
      }
      if (Number.isFinite(minX)) {
        const padX = Math.max(92 * sc, 72);
        const padY = Math.max(46 * sc, 36);
        zoneLeft = clamp(minX - padX, W * 0.26, W * 0.65);
        zoneRight = clamp(maxX + padX, zoneLeft + 150, W - 22);
        zoneTop = clamp(minY - padY, waterY + 8, H - 110);
        zoneBot = clamp(maxY + padY, zoneTop + 76, H - 14);
      }
    }

    const sway = Math.sin(t * 1.65) * 6;
    const bSize = (22 + Math.sin(t * 2.4) * 2.2) * Math.max(0.82, Math.min(1.2, sc));
    const hudCol = fever ? PAL.magenta : PAL.cyan;
    const hudAcc = fever ? PAL.cyan : PAL.magenta;
    drawCyberCornerBracket(g, zoneLeft + sway, zoneTop, 1, 1, bSize, 2.2, hudCol, hudAcc, 0.76);
    drawCyberCornerBracket(g, zoneRight - sway, zoneTop, -1, 1, bSize, 2.2, hudCol, hudAcc, 0.76);
    drawCyberCornerBracket(g, zoneLeft + sway, zoneBot, 1, -1, bSize, 2.2, hudCol, hudAcc, 0.66);
    drawCyberCornerBracket(g, zoneRight - sway, zoneBot, -1, -1, bSize, 2.2, hudCol, hudAcc, 0.66);

    // Subtle segmented horizontal HUD scale ticks flanking the fishing zone top edge
    g.save();
    g.strokeStyle = hudCol;
    g.fillStyle = hudAcc;
    g.lineWidth = 1.3;
    g.globalAlpha = 0.56;
    const tickY = zoneTop - 3;
    const barW = Math.min(54, (zoneRight - zoneLeft) * 0.25);
    g.beginPath();
    g.moveTo(zoneLeft + bSize + 6, tickY);
    g.lineTo(zoneLeft + bSize + 6 + barW, tickY);
    g.stroke();
    for (let k = 0; k < 5; k++) {
      const tx = zoneLeft + bSize + 8 + k * 9;
      const active = k < Math.max(1, stacks || (fever ? 5 : 2));
      g.fillStyle = active ? hudCol : 'rgba(64,245,255,0.22)';
      g.fillRect(tx, tickY - 5, 5, 3);
    }
    g.restore();

    // ═══ 2pc+: Rising Data-Glyph Ribbons off the Water Plane ═══
    for (let i = 0; i < glyphPool.length; i++) {
      const st = glyphPool[i];
      const gx = st.xNorm * W + Math.sin(t * 2.1 + st.ph) * 4;
      const baseY = waterY + (1 - st.yOff * 0.72) * (waterH * 0.65);
      const lifeEnv = Math.sin(clamp(st.yOff, 0, 1) * Math.PI);
      if (lifeEnv <= 0.04) continue;

      const col = st.isMagenta ? PAL.magenta : PAL.cyan;
      const ghost = st.isMagenta ? PAL.cyan : PAL.magenta;

      // Delicate vertical data thread spine
      g.save();
      g.strokeStyle = col;
      g.lineWidth = 1.0;
      g.globalAlpha = lifeEnv * 0.28;
      g.beginPath();
      g.moveTo(gx, baseY + st.size);
      g.lineTo(gx, baseY - st.count * st.size * 1.45);
      g.stroke();
      g.restore();

      for (let j = 0; j < st.count; j++) {
        const gy = baseY - j * st.size * 1.38;
        if (gy < waterY - 82 || gy > H - 10) continue;
        const stepSeed = st.seed + j * 13 + Math.floor(t * 4.5 + i);
        const fade = lifeEnv * (1 - j / (st.count + 0.6));
        // Subtle chromatic horizontal split offset
        drawCyberGlyph(g, gx + 1.6, gy, st.size, stepSeed, ghost, fade * 0.34);
        drawCyberGlyph(g, gx, gy, st.size, stepSeed, col, fade * 0.68);
      }
    }

    // ═══ 4pc+: Overclocked Neural Aura & Chromatic Sandevistan Afterimages ═══
    if (tierCount >= 4) {
      const auraX = dockX;
      const auraY = dockY - 30 * sc;
      const ocLevel = Math.max(0.25, stacks / 5); // Visible idling baseline at 0 stacks, full fury at 5!
      const isAction = fever || lines.some((ln) => ln?.phase === 'biting' || ln?.phase === 'casting');
      const surge = ocLevel + (isAction ? 0.28 : 0);

      // 1. Pulsing hexagonal neural telemetry ring behind Koma
      const hexR = (50 + stacks * 5.2 + Math.sin(t * (3.2 + stacks * 0.8)) * 3.0) * sc;
      const ringRot = t * (0.45 + stacks * 0.28) * (fever ? 1.5 : 1);

      // Hard-edged radial geometric aura backplate (indigo cut polygon, no mushy blob)
      g.save();
      g.translate(auraX, auraY);
      traceHex(g, 0, 0, hexR * 1.16, ringRot * 0.25);
      g.fillStyle = PAL.inkVoid;
      g.globalAlpha = 0.24 + ocLevel * 0.16;
      g.fill();

      // Additive neon rim aura
      g.globalCompositeOperation = 'lighter';
      traceHex(g, 0, 0, hexR * 1.04, -ringRot * 0.65);
      g.strokeStyle = PAL.magenta;
      g.lineWidth = (2.2 + stacks * 0.45) * sc;
      g.globalAlpha = 0.38 + ocLevel * 0.42;
      g.stroke();

      traceHex(g, 0, 0, hexR * 0.86, ringRot);
      g.strokeStyle = PAL.cyan;
      g.lineWidth = (1.8 + stacks * 0.35) * sc;
      g.globalAlpha = 0.45 + ocLevel * 0.45;
      g.stroke();

      // Segmented 5-stack overclock telemetry arc wrapping top/sides around Koma!
      g.globalCompositeOperation = 'source-over';
      const arcR = hexR * 1.24;
      for (let s = 0; s < 5; s++) {
        const a0 = -Math.PI * 0.86 + s * 0.32;
        const a1 = a0 + 0.25;
        const lit = s < stacks || (fever && Math.floor(t * 10 + s) % 2 === 0);
        g.strokeStyle = PAL.ink;
        g.lineWidth = 6.2 * sc;
        g.globalAlpha = 0.68;
        g.beginPath();
        g.arc(0, 0, arcR, a0, a1);
        g.stroke();

        g.strokeStyle = lit ? (s >= 3 ? PAL.magenta : PAL.cyan) : 'rgba(64, 245, 255, 0.24)';
        g.lineWidth = 3.2 * sc;
        g.globalAlpha = lit ? 0.96 : 0.6;
        g.stroke();

        if (lit) {
          g.strokeStyle = PAL.white;
          g.lineWidth = 1.2 * sc;
          g.globalAlpha = 0.88;
          g.stroke();
        }
      }

      // Crosshair spikes rotating on corners of the neural ring
      const spikes = 6;
      for (let k = 0; k < spikes; k++) {
        const a = ringRot + (k / spikes) * TAU;
        const r0 = hexR * 1.08;
        const r1 = hexR * (1.28 + (k % 2 ? 0.08 : 0.18) * surge);
        g.strokeStyle = k % 2 === 0 ? PAL.cyan : PAL.magenta;
        g.lineWidth = 1.8 * sc;
        g.globalAlpha = 0.52 + ocLevel * 0.35;
        g.beginPath();
        g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
        g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
        g.stroke();
      }
      g.restore();

      // 2. Trailing pink/cyan Sandevistan chromatic afterimage silhouettes behind Koma!
      const ghostCount = Math.min(5, 2 + Math.ceil(stacks * 0.6));
      const baseSpread = (11 + stacks * 4.2 + (isAction ? 6 : 0)) * sc;
      const gStep = Math.floor(t * 16);

      // Horizontal speed-rail bars linking afterimages into Koma's stance
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let r = 0; r < 3; r++) {
        const ry = dockY - (14 + r * 16) * sc;
        const railLen = baseSpread * ghostCount * 0.92;
        g.fillStyle = r % 2 === 0 ? PAL.magenta : PAL.cyan;
        g.globalAlpha = 0.18 + ocLevel * 0.16;
        g.fillRect(dockX - railLen, ry, railLen, 1.8 * sc);
      }
      g.restore();

      for (let gi = ghostCount; gi >= 1; gi--) {
        const frac = gi / ghostCount;
        const wobble = Math.sin(t * 9.5 + gi * 1.7) * (2.5 + stacks * 0.9) * sc;
        const gx = dockX - gi * baseSpread + wobble * 0.45;
        const gy = dockY - Math.sin(t * 6.2 + gi) * (1.8 + stacks * 0.4) * sc;
        const isCyan = gi % 2 === 1;
        const gAlpha = (1 - frac * 0.62) * (0.34 + ocLevel * 0.42);
        drawKomaCyberAfterimage(
          g,
          gx,
          gy,
          sc * (0.98 - gi * 0.025),
          -0.06 - gi * 0.028,
          isCyan ? PAL.cyan : PAL.magenta,
          isCyan ? PAL.cyanLit : PAL.magentaHot,
          isCyan ? PAL.magenta : PAL.cyan,
          gAlpha,
          gStep + gi * 11
        );
      }

      // 3. Overclock spark-arc filaments jumping along neural ring at high stacks (3+)
      if (stacks >= 3 || fever) {
        const arcCount = stacks >= 5 || fever ? 2 : 1;
        for (let ai = 0; ai < arcCount; ai++) {
          const a0 = ringRot + ai * Math.PI + hash2(gStep, ai * 7.3) * 0.6;
          const a1 = a0 + 1.15 + hash2(ai, gStep * 3.1) * 0.55;
          drawFractalLightning(
            g,
            auraX + Math.cos(a0) * hexR,
            auraY + Math.sin(a0) * hexR,
            auraX + Math.cos(a1) * hexR * 1.06,
            auraY + Math.sin(a1) * hexR * 1.06,
            {
              seed: gStep * 17 + ai * 41,
              depth: 2,
              jagged: 0.28,
              branches: 1,
              coreColor: PAL.white,
              glowColor: ai % 2 === 0 ? PAL.cyan : PAL.magenta,
              width: 2.0 * sc,
              alpha: 0.8,
            }
          );
        }
      }
    }

    g.restore();
  }

  // ─── 5. DRAW FRONT (Transient FX + 7pc 【轨道卫星光束】 4-Beat Ultimate) ──

  function drawFront(g, W, H, ctx = {}) {
    const sc = ctx.actorScale || 1;
    const waterY = ctx.waterY ?? H * 0.62;

    // 1. Cast laser emitter ring bursts
    for (let i = 0; i < castFx.length; i++) {
      const fx = castFx[i];
      const k = clamp(fx.t / fx.dur, 0, 1);
      const fade = 1 - easeInCubic(k);
      const r = (10 + easeOutCubic(k) * 34) * sc;
      const cx = fx.x;
      const cy = fx.y;

      g.save();
      drawOrbitalHexRing(g, cx, cy, r, r * 0.55, fx.ang, PAL.magenta, PAL.cyan, 2.2 * fade, fade * 0.9);
      if (k < 0.5) {
        drawAnamorphicCross(g, cx, cy, 42 * sc * (1 - k * 1.6), 18 * sc * (1 - k * 1.6), 2.4, PAL.cyan, PAL.white, fade);
      }
      g.restore();
    }

    // 2. Bite glitch lock-on diamond brackets
    for (let i = 0; i < biteFx.length; i++) {
      const fx = biteFx[i];
      const k = clamp(fx.t / fx.dur, 0, 1);
      const fade = 1 - easeInCubic(k);
      const bx = fx.xNorm * W;
      const by = fx.yNorm * H;
      const snap = lerp(48, 22, easeOutBack(clamp(k / 0.35, 0, 1))) * sc;

      g.save();
      // Horizontal chromatic glitch cut-bar
      if (k < 0.48) {
        const gStep = Math.floor(fx.t * 45);
        g.globalCompositeOperation = 'lighter';
        for (let b = 0; b < 3; b++) {
          const gy = by - 26 * sc + b * 18 * sc + (hash2(gStep, b) - 0.5) * 6;
          const gw = (52 + hash2(b, gStep) * 44) * sc;
          g.fillStyle = b % 2 === 0 ? PAL.crimson : PAL.cyan;
          g.globalAlpha = fade * 0.55;
          g.fillRect(bx - gw * 0.5, gy, gw, 2.6 * sc);
        }
      }
      g.globalCompositeOperation = 'source-over';
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        drawCyberCornerBracket(g, bx + sx * snap, by + sy * snap * 0.72, -sx, -sy, 11 * sc, 2.3, PAL.crimson, PAL.white, fade);
      }
      g.restore();
    }

    // 3. Catch holographic digitization bursts
    for (let i = 0; i < catchFx.length; i++) {
      const fx = catchFx[i];
      const k = clamp(fx.t / fx.dur, 0, 1);
      const fade = 1 - easeInCubic(k);
      const cx = fx.xNorm * W;
      const cy = fx.yNorm * H;

      g.save();
      // Rising chamfered holo scan-frame
      const fw = (38 + easeOutCubic(k) * 32) * sc;
      const fh = (24 + easeOutCubic(k) * 28) * sc;
      const fy = cy - easeOutCubic(k) * 48 * sc;
      traceChamferRect(g, cx - fw * 0.5, fy - fh * 0.5, fw, fh, 7 * sc);
      g.strokeStyle = PAL.ink;
      g.lineWidth = 3.2;
      g.globalAlpha = fade * 0.75;
      g.stroke();
      g.strokeStyle = i % 2 === 0 ? PAL.cyan : PAL.magenta;
      g.lineWidth = 1.6;
      g.globalAlpha = fade * 0.92;
      g.stroke();

      // Tiny ascending data shards
      for (let d = 0; d < 6; d++) {
        const ang = (d / 6) * TAU + fx.seed;
        const dr = (10 + easeOutCubic(k) * 44) * sc;
        const dx = cx + Math.cos(ang) * dr;
        const dy = cy - k * 34 * sc + Math.sin(ang) * dr * 0.45;
        drawDataShard(
          g,
          dx,
          dy,
          (4.6 * (1 - k * 0.45)) * sc,
          ang + k * 4,
          0.5 + 0.5 * Math.abs(Math.cos(k * 9 + d)),
          d % 2 === 0 ? PAL.cyanLit : PAL.magentaHot,
          d % 2 === 0 ? PAL.magenta : PAL.cyanDeep,
          fade
        );
      }
      g.restore();
    }

    // 4. ═══ 7pc ULTIMATE: 【轨道卫星光束】 (4-Beat Trigger Orbital Cannon) ═══
    for (let i = 0; i < orbitals.length; i++) {
      const orb = orbitals[i];
      const bx = orb.xNorm * W;
      const by = orb.yNorm * H;
      const ot = orb.t;

      // ─── BEAT 1 (0.00–0.45s): Descending Crimson-Magenta Lock-On ───
      if (ot < BEAT1_END) {
        const b1 = clamp(ot / BEAT1_END, 0, 1);
        const snap = easeOutBack(clamp(b1 / 0.78, 0, 1));
        const lockFade = clamp(b1 * 6, 0, 1);
        const skyY = lerp(-40, by * 0.25, easeOutCubic(b1));
        const retR = lerp(190, 56, clamp(snap, 0, 1.08)) * sc;

        g.save();
        // Diagonal caution hazard stripes sweeping into target zone
        const bandW = lerp(180, 96, easeOutCubic(b1)) * sc;
        const bandA = Math.sin(b1 * Math.PI) * 0.22;
        g.save();
        g.beginPath();
        g.rect(bx - bandW * 0.5, 0, bandW, by + 16);
        g.clip();
        g.fillStyle = PAL.crimson;
        g.globalAlpha = bandA;
        g.fillRect(bx - bandW * 0.5, 0, bandW, by + 16);
        g.strokeStyle = PAL.magentaHot;
        g.lineWidth = 4 * sc;
        g.globalAlpha = bandA * 1.4;
        const stripeStep = 28 * sc;
        for (let sy = -bandW + (ot * 120) % stripeStep; sy < by + bandW; sy += stripeStep) {
          g.beginPath();
          g.moveTo(bx - bandW * 0.6, sy);
          g.lineTo(bx + bandW * 0.6, sy + 44 * sc);
          g.stroke();
        }
        g.restore();

        // Four converging satellite laser sightlines descending from orbit
        const spreadTop = lerp(W * 0.42, 46 * sc, easeOutCubic(b1));
        for (let s = 0; s < 4; s++) {
          const frac = (s / 3 - 0.5) * 2; // -1, -0.33, +0.33, +1
          const sx = bx + frac * spreadTop;
          const sy = -12;
          g.strokeStyle = PAL.ink;
          g.lineWidth = 4.2;
          g.globalAlpha = lockFade * 0.55;
          g.beginPath();
          g.moveTo(sx, sy);
          g.lineTo(bx, by);
          g.stroke();

          g.strokeStyle = s % 2 === 0 ? PAL.crimson : PAL.magentaHot;
          g.lineWidth = 2.0;
          g.globalAlpha = lockFade * 0.92;
          g.stroke();

          // Racing acquisition light pip zooming down each sightline
          const pu = (b1 * 2.2 + s * 0.21) % 1;
          const px = lerp(sx, bx, pu);
          const py = lerp(sy, by, pu);
          drawHexPacket(g, px, py, 4.2 * sc, b1 * 8 + s, PAL.white, PAL.crimson, PAL.cyan, lockFade);
        }

        // Descending overhead orbital HUD telemetry aperture ring
        drawOrbitalHexRing(
          g,
          bx,
          skyY,
          retR * 1.12,
          retR * 0.26,
          ot * 3.8,
          PAL.crimson,
          PAL.magentaHot,
          2.6 * sc,
          lockFade * 0.72
        );

        // Water-surface rotating lock-on concentric telemetry rings
        drawOrbitalHexRing(
          g,
          bx,
          by + 2,
          retR * 1.18,
          retR * 0.34,
          -ot * 3.1,
          PAL.crimson,
          PAL.cyan,
          2.8 * sc,
          lockFade * 0.92
        );
        drawOrbitalHexRing(
          g,
          bx,
          by + 2,
          retR * 0.68,
          retR * 0.2,
          ot * 4.6,
          PAL.magentaHot,
          PAL.white,
          2.2 * sc,
          lockFade * 0.95
        );

        // Snap-in giant chamfered target brackets framing the impact crosshair
        const bOffX = lerp(165, 58, clamp(snap, 0, 1.06)) * sc;
        const bOffY = lerp(88, 36, clamp(snap, 0, 1.06)) * sc;
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          drawCyberCornerBracket(
            g,
            bx + sx * bOffX,
            by + sy * bOffY,
            -sx,
            -sy,
            24 * sc,
            3.2 * sc,
            PAL.crimson,
            PAL.white,
            lockFade * 0.95
          );
        }

        // Faint crimson-magenta warning kanji stamp with chromatic cyan ghost
        const warnX = clamp(bx + (bx > W * 0.5 ? -86 : 86) * sc, 92, W - 92);
        const warnY = clamp(by - 88 * sc, 64, H - 72);
        const warnScale = (0.72 + easeOutBack(clamp(b1 / 0.55, 0, 1)) * 0.14) * sc;
        const warnA = Math.sin(clamp(b1 / 0.92, 0, 1) * Math.PI) * 0.68;
        drawKanjiStamp(g, 'gogo', warnX - 4, warnY, {
          scale: warnScale,
          rot: -0.09,
          fill: PAL.cyan,
          fillEnd: PAL.cyanDeep,
          outline: PAL.white,
          outerOutline: PAL.ink,
          alpha: warnA * 0.45,
        });
        drawKanjiStamp(g, 'gogo', warnX, warnY, {
          scale: warnScale,
          rot: -0.09,
          fill: PAL.crimson,
          fillEnd: PAL.magenta,
          outline: PAL.white,
          outerOutline: PAL.ink,
          halftone: true,
          alpha: warnA,
        });

        g.restore();
        continue;
      }

      // ─── BEAT 2 (0.45–0.62s): Anticipation Guide-Beam Needle & Charge Rings ───
      if (ot < BEAT2_END) {
        const b2 = clamp((ot - BEAT1_END) / (BEAT2_END - BEAT1_END), 0, 1);
        const beamTop = -24;

        g.save();
        // Stark vertical sky-split anticipation flash curtain
        g.globalCompositeOperation = 'lighter';
        const curtainW = lerp(18, 92, easeInCubic(b2)) * sc;
        g.fillStyle = PAL.cyan;
        g.globalAlpha = 0.24 * (0.4 + b2 * 0.6);
        g.fillRect(bx - curtainW * 0.5, beamTop, curtainW, by - beamTop + 10);

        // Reverse-contracting charge rings pulling energy inward to the water target!
        for (let ri = 0; ri < 3; ri++) {
          const ru = clamp((b2 + ri * 0.28) % 1, 0, 1);
          const rx = lerp(175, 18, easeInCubic(ru)) * sc;
          const ry = rx * 0.28;
          g.strokeStyle = ri === 0 ? PAL.white : ri === 1 ? PAL.cyan : PAL.magenta;
          g.lineWidth = (3.4 - ru * 1.4) * sc;
          g.globalAlpha = Math.sin(ru * Math.PI) * 0.92;
          g.beginPath();
          g.ellipse(bx, by + 2, rx, ry, 0, 0, TAU);
          g.stroke();
        }

        // Blinding thin guide-beam needle stabbing sky -> water
        const needleW = (3.5 + b2 * 10.5) * sc;
        g.fillStyle = PAL.magenta;
        g.globalAlpha = 0.85;
        g.fillRect(bx - needleW * 1.35, beamTop, needleW * 2.7, by - beamTop + 4);
        g.fillStyle = PAL.cyan;
        g.globalAlpha = 0.98;
        g.fillRect(bx - needleW * 0.72, beamTop, needleW * 1.44, by - beamTop + 4);
        g.fillStyle = PAL.white;
        g.globalAlpha = 1;
        g.fillRect(bx - needleW * 0.34, beamTop, needleW * 0.68, by - beamTop + 4);

        // Crisp anamorphic cross-flare building on surface impact point
        drawAnamorphicCross(
          g,
          bx,
          by,
          lerp(90, 260, easeOutCubic(b2)) * sc,
          lerp(40, 110, easeOutCubic(b2)) * sc,
          (4.5 + b2 * 5.0) * sc,
          b2 > 0.6 ? PAL.magenta : PAL.cyan,
          PAL.white,
          0.98
        );

        g.restore();

        // Tight crimson-magenta aperture snap on last anticipation beat
        drawOrbitalHexRing(
          g,
          bx,
          by + 2,
          lerp(72, 34, b2) * sc,
          lerp(22, 10, b2) * sc,
          b2 * 5.2,
          PAL.white,
          PAL.crimson,
          2.6 * sc,
          0.95
        );
        continue;
      }

      // ─── BEAT 3 (0.62–1.55s): Colossal Sky-Piercing Orbital Cannon Discharge ───
      if (ot < BEAT3_END) {
        const b3 = clamp((ot - BEAT2_END) / (BEAT3_END - BEAT2_END), 0, 1);
        const beamW = (76 + Math.sin(ot * 52) * 5) * sc;
        const beamFade = b3 > 0.76 ? 1 - easeInCubic((b3 - 0.76) / 0.24) : 1;
        const beamTop = -36;
        const qStep = Math.floor(ot * 18);

        g.save();

        // 3a. Dramatic Trigger radial speed lines framing the stage around impact point
        drawSpeedLines(g, W, H, {
          cx: bx,
          cy: by - 48 * sc,
          innerR: Math.min(W, H) * (0.24 + b3 * 0.14),
          count: 46,
          color: b3 < 0.28 ? PAL.cyan : PAL.magenta,
          alpha: (0.62 - b3 * 0.42),
          time: ot * 2.2,
          thickness: 4.8 * (1 - b3 * 0.35),
        });

        // 3b. Hard-edged chromatic split side-sheath echo fins (Trigger/Edgerunners signature!)
        const splitShift = (14 + (1 - b3) * 16) * sc * (b3 < 0.18 ? 1.45 : 1);
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = beamFade * (b3 < 0.28 ? 0.56 : 0.28);
        g.fillStyle = PAL.magenta;
        g.fillRect(bx - beamW * 0.56 - splitShift, beamTop, beamW * 0.22, by - beamTop);
        g.fillStyle = PAL.cyan;
        g.fillRect(bx + beamW * 0.34 + splitShift, beamTop, beamW * 0.22, by - beamTop);
        g.restore();

        // 3c. Back half of twin rising helical plasma coils (behind the beam column!)
        drawHelicalPlasmaCoils(
          g,
          bx,
          beamTop,
          by,
          beamW * 0.96,
          3.2,
          ot,
          false,
          PAL.magenta,
          PAL.white,
          3.2 * sc,
          beamFade
        );

        // 3d. Colossal volumetric neon orbital cannon column
        drawVolumetricBeam(g, bx, beamTop, by + 6, {
          width: beamW,
          coreColor: PAL.white,
          midColor: PAL.cyan,
          outerColor: PAL.magenta,
          progress: b3,
          time: ot,
          rings: 6,
        });

        // 3e. Front gleaming half of twin rising helical plasma coils (wrapping in front!)
        drawHelicalPlasmaCoils(
          g,
          bx,
          beamTop,
          by,
          beamW * 0.96,
          3.2,
          ot,
          true,
          PAL.magenta,
          PAL.white,
          3.6 * sc,
          beamFade
        );

        // 3f. Jagged fractal plasma lightning crackling down the beam perimeter
        for (let li = 0; li < 3; li++) {
          const side = li === 0 ? -1 : li === 1 ? 1 : (qStep % 2 ? -1 : 1);
          const lx0 = bx + side * beamW * (0.42 + li * 0.14);
          const lx1 = bx + side * beamW * (0.82 + hash2(qStep + li, 3.7) * 0.45);
          drawFractalLightning(g, lx0, beamTop, lx1, by + 4, {
            seed: orb.seed + qStep * 29 + li * 17,
            depth: 3,
            jagged: 0.24,
            branches: li === 2 ? 2 : 1,
            coreColor: PAL.white,
            glowColor: li === 1 ? PAL.magenta : PAL.cyan,
            width: (3.2 - li * 0.5) * sc,
            alpha: beamFade * 0.9,
          });
        }

        // 3g. Expanding shockwave water rings + hexagonal blast rings on surface
        for (let ri = 0; ri < 3; ri++) {
          const rk = clamp((b3 - ri * 0.14) / 0.86, 0, 1);
          if (rk <= 0 || rk >= 1) continue;
          drawAnimeRipple(g, bx, by + 4, (145 + ri * 54) * sc, (38 + ri * 14) * sc, rk, {
            color: PAL.white,
            accent: ri % 2 === 0 ? PAL.cyan : PAL.magenta,
            lw: (4.4 - ri * 0.9) * sc,
            doubleRing: true,
          });
          drawOrbitalHexRing(
            g,
            bx,
            by + 3,
            (46 + easeOutCubic(rk) * (128 + ri * 48)) * sc,
            (13 + easeOutCubic(rk) * (36 + ri * 12)) * sc,
            ot * (ri % 2 ? -2.2 : 2.2) + ri,
            ri % 2 === 0 ? PAL.magenta : PAL.cyan,
            PAL.white,
            (3.0 - ri * 0.6) * sc,
            (1 - easeInCubic(rk)) * 0.9
          );
        }

        // 3h. Massive dual-layer anime splash crown erupting around the orbital beam base!
        const crownBackK = clamp((b3 - 0.08) / 0.92, 0, 1);
        if (crownBackK > 0) {
          drawAnimeSplashCrown(g, bx, by + 2, crownBackK, {
            width: 196 * sc,
            height: 122 * sc,
            fill: PAL.magentaHot,
            mid: PAL.magenta,
            shade: PAL.inkMid,
            outline: PAL.ink,
            seed: orb.seed + 19,
          });
        }
        drawAnimeSplashCrown(g, bx, by + 3, b3, {
          width: 168 * sc,
          height: 108 * sc,
          fill: PAL.white,
          mid: PAL.cyan,
          shade: PAL.cyanDeep,
          outline: PAL.ink,
          seed: orb.seed + 7,
        });

        // 3i. Base flare starburst + crisp anamorphic lens-cross on ignition
        if (b3 < 0.68) {
          const sk = clamp(b3 / 0.68, 0, 1);
          drawStarburst(g, bx, by - 14 * sc, {
            radius: 96 * sc,
            spikes: 16,
            rot: orb.seed * 0.4 + sk * 0.35,
            progress: sk,
            coreColor: PAL.white,
            shadeColor: PAL.cyan,
            accentColor: PAL.magenta,
            inkColor: PAL.ink,
          });
        }
        drawAnamorphicCross(
          g,
          bx,
          by,
          290 * sc * (0.75 + 0.25 * Math.sin(ot * 38)),
          104 * sc * beamFade,
          (7.2 * beamFade) * sc,
          PAL.magenta,
          PAL.white,
          beamFade * 0.95
        );

        // 3j. Punchy `ドン!` (DON!) chromatic split manga stamp!
        const donPop = b3 < 0.16 ? easeOutBack(b3 / 0.16) : 1.0;
        const donFade = b3 > 0.72 ? 1 - easeInCubic((b3 - 0.72) / 0.28) : 1;
        const donX = clamp(bx + (bx > W * 0.55 ? -108 : 108) * sc, 98, W - 98);
        const donY = clamp(by - 108 * sc, 66, H - 72);
        const donScale = 1.08 * sc * Math.max(0.05, donPop);
        const jitterX = (hash2(qStep, 9.1) - 0.5) * 4 * (1 - b3 * 0.6);
        drawKanjiStamp(g, 'don', donX + jitterX - 5, donY, {
          scale: donScale,
          rot: -0.13,
          fill: PAL.cyan,
          fillEnd: PAL.cyanDeep,
          outline: PAL.white,
          outerOutline: PAL.ink,
          alpha: donFade * 0.55,
        });
        drawKanjiStamp(g, 'don', donX + jitterX, donY, {
          scale: donScale,
          rot: -0.13,
          fill: PAL.magenta,
          fillEnd: PAL.crimson,
          outline: PAL.white,
          outerOutline: PAL.ink,
          halftone: true,
          alpha: donFade,
        });

        g.restore();
        continue;
      }

      // ─── BEAT 4 (1.55–2.20s): Ionization Veil, Data Debris, Steam & Caustics ───
      const b4 = clamp((ot - BEAT3_END) / (ORBITAL_DUR - BEAT3_END), 0, 1);
      const b4Fade = 1 - easeInCubic(b4);

      g.save();

      // 4a. Lingering electrified water caustics clipped softly over the heated impact zone
      const cRx = (158 + easeOutCubic(b4) * 52) * sc;
      const cRy = cRx * 0.25;
      const cTop = Math.max(waterY, by - cRy);
      g.save();
      g.beginPath();
      g.ellipse(bx, by + 4, cRx, cRy, 0, 0, TAU);
      g.clip();
      g.globalCompositeOperation = 'lighter';
      drawWaterCaustics(g, bx - cRx, cTop, cRx * 2, cRy * 2 + 8, {
        time: ot * 2.2,
        color: 'rgba(64, 245, 255, 0.52)',
        scale: 0.72 * sc,
        rows: 5,
        shimmer: 2.2,
      });
      drawWaterCaustics(g, bx - cRx, cTop, cRx * 2, cRy * 2 + 8, {
        time: ot * 2.6 + 1.4,
        color: 'rgba(255, 66, 161, 0.36)',
        scale: 0.62 * sc,
        rows: 4,
        shimmer: 2.6,
      });
      g.restore();

      // Cooling hexagonal crater telemetry ring fading across the water surface
      drawOrbitalHexRing(
        g,
        bx,
        by + 3,
        (96 + easeOutCubic(b4) * 90) * sc,
        (26 + easeOutCubic(b4) * 24) * sc,
        ot * 0.9,
        PAL.cyan,
        PAL.magenta,
        2.2 * sc * b4Fade,
        b4Fade * 0.72
      );

      // 4b. Dissipating shimmering ionization veil column + ascending scan cuts
      const veilW = (62 * (1 - b4 * 0.52)) * sc;
      g.save();
      g.globalCompositeOperation = 'lighter';
      const vGrad = g.createLinearGradient(bx - veilW, 0, bx + veilW, 0);
      vGrad.addColorStop(0, 'rgba(64,245,255,0)');
      vGrad.addColorStop(0.26, 'rgba(255,66,161,0.34)');
      vGrad.addColorStop(0.5, 'rgba(181,253,255,0.58)');
      vGrad.addColorStop(0.74, 'rgba(255,66,161,0.34)');
      vGrad.addColorStop(1, 'rgba(64,245,255,0)');
      g.globalAlpha = b4Fade * 0.68;
      g.fillStyle = vGrad;
      g.fillRect(bx - veilW, -20, veilW * 2, by + 24);

      // Rising ionization scan bars evaporating up the veil
      for (let sb = 0; sb < 7; sb++) {
        const su = (b4 * 1.35 + sb * 0.17) % 1;
        const sy = lerp(by, -12, su);
        const sw = veilW * (0.6 + hash2(sb, orb.seed) * 0.9);
        g.fillStyle = sb % 2 === 0 ? PAL.cyanLit : PAL.magentaHot;
        g.globalAlpha = b4Fade * Math.sin(su * Math.PI) * 0.62;
        g.fillRect(bx - sw * 0.5, sy, sw, (2.4 + hash2(orb.seed, sb) * 3.0) * sc);
      }
      g.restore();

      // 4c. Cel-shaded shimmering vapor/steam clouds drifting up from impact crater
      for (let ci = 0; ci < 5; ci++) {
        const h0 = hash2(orb.seed + ci * 4.3, 2.7);
        const h1 = hash2(orb.seed + ci * 9.1, 6.1);
        const side = (ci - 2) * 0.52 + (h0 - 0.5) * 0.25;
        const cx = bx + side * (58 + b4 * 62) * sc;
        const cy = by - (10 + easeOutCubic(b4) * (54 + h1 * 48)) * sc;
        const cr = (14 + h0 * 10) * sc * (0.85 + b4 * 0.35);
        drawCelCloud(g, cx, cy, cr, {
          fill: PAL.ice,
          shade: ci % 2 === 0 ? PAL.cyan : PAL.magentaHot,
          rim: PAL.white,
          outline: PAL.ink,
          lw: 1.5 * b4Fade,
          lobes: 4,
          seed: orb.seed + ci * 13,
          alpha: b4Fade * 0.56,
        });
      }

      // 4d. Tumbling floating holographic data-shard debris
      for (let di = 0; di < ORBITAL_DEBRIS_COUNT; di++) {
        const h0 = hash2(orb.seed + di * 5.7, 1.9);
        const h1 = hash2(orb.seed + di * 11.3, 4.3);
        const h2 = hash2(orb.seed + di * 3.1, 9.7);
        const delay = h0 * 0.16;
        const dk = clamp((b4 - delay) / (1 - delay), 0, 1);
        if (dk <= 0.01 || dk >= 0.99) continue;

        const spreadX = (h1 - 0.5) * 230 * sc;
        const px = bx + spreadX * (0.28 + easeOutCubic(dk) * 0.72) + Math.sin(ot * 6 + di) * 6 * sc;
        const py = by - (26 + easeOutCubic(dk) * (88 + h2 * 135)) * sc + dk * dk * 28 * sc;
        const sz = (5.0 + h0 * 5.2) * sc * (1 - dk * 0.25);
        const alpha = dk < 0.15 ? dk / 0.15 : 1 - easeInCubic((dk - 0.15) / 0.85);
        const flip = 0.4 + 0.6 * Math.abs(Math.cos(ot * (5.5 + h1 * 4) + di));
        const isCyan = di % 2 === 0;

        drawDataShard(
          g,
          px,
          py,
          sz,
          h2 * TAU + dk * (isCyan ? 4.2 : -4.2),
          flip,
          isCyan ? PAL.cyanLit : PAL.magentaHot,
          isCyan ? PAL.cyanDeep : PAL.magentaDeep,
          alpha
        );
      }

      g.restore();
    }
  }

  // ─── 6. EVENT DISPATCHER ─────────────────────────────────────────────────

  function onEvent(eventType, payload = {}, ctx = {}) {
    const W = ctx.W || 960;
    const H = ctx.H || 540;
    const sc = ctx.actorScale || 1;
    const vfx = ctx.vfx || null;

    if (eventType === 'orbital-beam') {
      const xNorm = clamp(payload?.xNorm ?? payload?.line?.xNorm ?? 0.62, 0.24, 0.90);
      const yNorm = clamp(payload?.yNorm ?? payload?.line?.yNorm ?? 0.74, 0.45, 0.90);
      const bx = xNorm * W;
      const by = yNorm * H;

      pushBounded(orbitals, {
        xNorm,
        yNorm,
        t: 0,
        dur: ORBITAL_DUR,
        seed: nextSeed(),
        beat2Fired: false,
        beat3Fired: false,
        beat3MidFired: false,
        beat4Fired: false,
      }, MAX_ORBITALS);

      // Immediate Beat 1 radar lock ping on water + warning sparks
      vfx?.spawnRipple?.(bx, by + 2, {
        rx: 120 * sc,
        ry: 32 * sc,
        dur: 0.46,
        color: PAL.crimson,
        accent: PAL.magentaHot,
        lw: 3.0,
        doubleRing: true,
      });
      vfx?.spawnKira?.(bx, by - 8 * sc, {
        count: 4,
        radius: 10 * sc,
        color: PAL.white,
        accent: PAL.crimson,
        spread: 40 * sc,
        life: 0.42,
      });
      vfx?.spawnParticles?.(bx, by - 6 * sc, {
        count: 8,
        kind: 'spark',
        color: PAL.magentaHot,
        accent: PAL.cyan,
        speed: 190,
        spread: TAU,
        dir: -Math.PI * 0.5,
        grav: 40,
        size: 4.0,
        life: 0.42,
      });
      return;
    }

    if (eventType === 'cast') {
      const tip = getTipPos(ctx);
      const ln = payload?.line;
      const tx = payload?.x ?? (payload?.xNorm != null ? payload.xNorm * W : (ln?.xNorm != null ? ln.xNorm * W : tip.x + 120 * sc));
      const ty = payload?.y ?? (payload?.yNorm != null ? payload.yNorm * H : (ln?.yNorm != null ? ln.yNorm * H : tip.y + 80 * sc));
      const ang = Math.atan2(ty - tip.y, tx - tip.x);

      pushBounded(castFx, {
        x: tip.x,
        y: tip.y,
        ang,
        t: 0,
        dur: 0.32,
      }, MAX_CAST_FX);

      vfx?.spawnParticles?.(tip.x, tip.y, {
        count: 7,
        kind: 'spark',
        color: PAL.cyanLit,
        accent: PAL.magenta,
        speed: 220,
        spread: 0.85,
        dir: ang,
        grav: 60,
        size: 3.8,
        life: 0.36,
      });
      if (payload?.xNorm != null && payload?.yNorm != null) {
        vfx?.spawnRipple?.(tx, ty + 2, {
          rx: 38 * sc,
          ry: 12 * sc,
          dur: 0.55,
          color: PAL.cyan,
          accent: PAL.magenta,
          lw: 2.0,
          doubleRing: false,
        });
      }
      return;
    }

    if (eventType === 'bite') {
      const xNorm = clamp(payload?.xNorm ?? payload?.line?.xNorm ?? 0.62, 0.22, 0.94);
      const yNorm = clamp(payload?.yNorm ?? payload?.line?.yNorm ?? 0.72, 0.38, 0.92);
      const bx = xNorm * W;
      const by = yNorm * H;

      pushBounded(biteFx, {
        xNorm,
        yNorm,
        t: 0,
        dur: 0.44,
      }, MAX_BITE_FX);

      vfx?.addCameraShake?.(3.4);
      vfx?.spawnRipple?.(bx, by + 2, {
        rx: 56 * sc,
        ry: 16 * sc,
        dur: 0.52,
        color: PAL.crimson,
        accent: PAL.cyan,
        lw: 2.6,
        doubleRing: true,
      });
      vfx?.spawnLightning?.(bx, by - 46 * sc, bx, by + 2, {
        color: PAL.magenta,
        coreColor: PAL.white,
        branches: 2,
        width: 2.6,
        dur: 0.26,
        depth: 2,
        jagged: 0.3,
        splashAtEnd: false,
      });
      vfx?.spawnParticles?.(bx, by - 4 * sc, {
        count: 9,
        kind: 'spark',
        color: PAL.white,
        accent: PAL.crimson,
        speed: 210,
        spread: Math.PI * 1.3,
        dir: -Math.PI * 0.5,
        grav: 160,
        size: 4.0,
        life: 0.38,
      });
      return;
    }

    if (eventType === 'catch') {
      const xNorm = clamp(payload?.xNorm ?? payload?.line?.xNorm ?? 0.62, 0.22, 0.94);
      const yNorm = clamp(payload?.yNorm ?? payload?.line?.yNorm ?? 0.72, 0.35, 0.92);
      const cx = xNorm * W;
      const cy = yNorm * H;

      pushBounded(catchFx, {
        xNorm,
        yNorm,
        t: 0,
        dur: 0.56,
        seed: nextSeed(),
      }, MAX_CATCH_FX);

      vfx?.spawnWaterSplash?.(cx, cy, {
        scale: 0.86 * sc,
        tier: 2,
        color: PAL.cyan,
        foamColor: PAL.white,
        droplets: 10,
        mist: false,
      });
      vfx?.spawnKira?.(cx, cy - 16 * sc, {
        count: 4,
        radius: 9.5 * sc,
        color: PAL.white,
        accent: PAL.magenta,
        spread: 26 * sc,
        life: 0.52,
      });
      vfx?.spawnParticles?.(cx, cy - 10 * sc, {
        count: 7,
        kind: 'shard',
        color: PAL.cyanLit,
        accent: PAL.magenta,
        speed: 175,
        spread: Math.PI * 1.35,
        dir: -Math.PI * 0.5,
        grav: 200,
        size: 4.6,
        life: 0.56,
      });
      vfx?.spawnParticles?.(cx, cy - 8 * sc, {
        count: 6,
        kind: 'spark',
        color: PAL.magentaHot,
        accent: PAL.cyan,
        speed: 200,
        spread: Math.PI * 1.25,
        dir: -Math.PI * 0.5,
        grav: 110,
        size: 3.8,
        life: 0.42,
      });
    }
  }

  return {
    id: 'set07_cyber',
    update,
    drawLine,
    drawBobber,
    drawBack,
    drawFront,
    onEvent,
  };
}

export default createSetRenderer;
