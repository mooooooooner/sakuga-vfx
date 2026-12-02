// Spot 5: 星轨碎带·近地宇宙 (Orbital Star Belt)
// Studio Trigger / Makoto Shinkai Cosmic Anime Living Environment Renderer
// Pixel-aligned to assets/scenes/spot5_cosmos.webp:
//   - Orbital glass observation balcony on left (dockX = 0.23, dockY = 0.614)
//   - Jagged zero-G asteroid cliff & floating rocks along left edge
//   - Hero supernova star (0.432, 0.132), twin crescent moons, diagonal Milky Way
//   - Giant sweeping planetary rings arcing across upper-right sky
//   - Flowing S-curved luminous cosmic star-river sea below waterY = 0.668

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
  drawAnimeRipple,
} from '../vfxEngine.js';

const DOCK_X = 0.23;
const DOCK_Y = 0.614;
const WATER_Y = 0.668;

const HERO_STAR_X = 0.432;
const HERO_STAR_Y = 0.132;

const MAX_SHOOTING_STARS = 8;
const MAX_TRAIL_GLINTS = 72;
const MAX_GRAV_RINGS = 16;
const MAX_CRYSTALS = 52;
const MAX_SWIRL_DUST = 76;
const MAX_NEBULA_MIST = 18;

const BAIT_COSMIC_HUES = {
  bait_giant:  { inner: 'rgba(255, 227, 154, 0.36)', outer: 'rgba(255, 157, 66, 0.24)',  spine: '#ffe39a' },
  bait_chest:  { inner: 'rgba(255, 247, 186, 0.36)', outer: 'rgba(255, 210, 77, 0.24)',  spine: '#fff7ba' },
  bait_mutant: { inner: 'rgba(243, 184, 255, 0.36)', outer: 'rgba(192, 82, 255, 0.26)',  spine: '#f3b8ff' },
  bait_turbo:  { inner: 'rgba(255, 196, 228, 0.36)', outer: 'rgba(255, 79, 163, 0.25)',  spine: '#ffc4e4' },
};

const _rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));

function _pushBounded(arr, item, maxLen) {
  if (arr.length >= maxLen) arr.shift();
  arr.push(item);
}

function _resolveXY(x, y, W, H) {
  const nx = Number(x);
  const ny = Number(y);
  if (!Number.isFinite(nx) || !Number.isFinite(ny)) return { x: W * 0.6, y: H * 0.78 };
  if (nx >= 0 && nx <= 1.02 && ny >= 0 && ny <= 1.02 && W > 2 && H > 2) {
    return { x: nx * W, y: ny * H };
  }
  return { x: nx, y: ny };
}

function _resolvePointer(pointer, W, H) {
  if (!pointer) return null;
  const px = pointer.x ?? pointer.nx;
  const py = pointer.y ?? pointer.ny;
  if (!Number.isFinite(px) || !Number.isFinite(py)) return null;
  if (px >= 0 && px <= 1.05 && py >= 0 && py <= 1.05 && W > 2 && H > 2) {
    return { x: px * W, y: py * H };
  }
  return { x: px, y: py };
}

/** Draw a crisp concave 4-point Shinkai anime diamond sparkle star (never a flat circle). */
function _drawFourPointStar(g, x, y, rx, ry, rot = 0, pinch = 0.16) {
  const qx = rx * pinch;
  const qy = ry * pinch;
  g.save();
  g.translate(x, y);
  if (rot) g.rotate(rot);
  g.beginPath();
  g.moveTo(0, -ry);
  g.quadraticCurveTo(qx, -qy, rx, 0);
  g.quadraticCurveTo(qx, qy, 0, ry);
  g.quadraticCurveTo(-qx, qy, -rx, 0);
  g.quadraticCurveTo(-qx, -qy, 0, -ry);
  g.closePath();
  g.fill();
  g.restore();
}

/** Evaluate a point and unit normal along a quadratic Bezier curve. */
function _quadPoint(x0, y0, cx, cy, x1, y1, u) {
  const inv = 1 - u;
  const x = inv * inv * x0 + 2 * inv * u * cx + u * u * x1;
  const y = inv * inv * y0 + 2 * inv * u * cy + u * u * y1;
  const tx = 2 * inv * (cx - x0) + 2 * u * (x1 - cx);
  const ty = 2 * inv * (cy - y0) + 2 * u * (y1 - cy);
  const len = Math.hypot(tx, ty) || 1;
  return { x, y, nx: -ty / len, ny: tx / len, tx: tx / len, ty: ty / len };
}

/** Evaluate a point on a cubic Bezier curve. */
function _cubicPoint(p0x, p0y, p1x, p1y, p2x, p2y, p3x, p3y, u) {
  const m = 1 - u;
  const m2 = m * m;
  const u2 = u * u;
  const x = m2 * m * p0x + 3 * m2 * u * p1x + 3 * m * u2 * p2x + u2 * u * p3x;
  const y = m2 * m * p0y + 3 * m2 * u * p1y + 3 * m * u2 * p2y + u2 * u * p3y;
  const tx = 3 * m2 * (p1x - p0x) + 6 * m * u * (p2x - p1x) + 3 * u2 * (p3x - p2x);
  const ty = 3 * m2 * (p1y - p0y) + 6 * m * u * (p2y - p1y) + 3 * u2 * (p3y - p2y);
  const len = Math.hypot(tx, ty) || 1;
  return { x, y, nx: -ty / len, ny: tx / len };
}

/** Build a deterministic irregular jagged polygon path + facet ridge for a zero-G micro-asteroid. */
function _buildAsteroidData(seed, baseR) {
  const verts = 6 + Math.floor(hash2(seed, 3.1) * 3); // 6..8 facets
  const pts = [];
  for (let i = 0; i < verts; i++) {
    const a = (i / verts) * TAU + (hash2(seed * 4.3 + i, 1.7) - 0.5) * (TAU / verts) * 0.42;
    const rad = baseR * (0.64 + hash2(seed * 7.9 + i, 5.3) * 0.48);
    // Elongate slightly along an organic mineral axis
    const ex = Math.cos(a) * rad * 1.12;
    const ey = Math.sin(a) * rad * 0.86;
    pts.push([ex, ey]);
  }
  const path = typeof Path2D !== 'undefined' ? new Path2D() : null;
  if (path && pts.length) {
    path.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) path.lineTo(pts[i][0], pts[i][1]);
    path.closePath();
  }
  // Pick two internal vertices for crisp anime mineral facet crease
  const i0 = Math.floor(verts * 0.15);
  const i1 = Math.floor(verts * 0.55);
  const i2 = Math.floor(verts * 0.8);
  const cx = (pts[i0][0] + pts[i1][0] + pts[i2][0]) * 0.25;
  const cy = (pts[i0][1] + pts[i1][1] + pts[i2][1]) * 0.25;
  return { pts, path, ridge: [[pts[i0][0], pts[i0][1]], [cx, cy], [pts[i1][0], pts[i1][1]], [pts[i2][0], pts[i2][1]]] };
}

/**
 * Create Spot 5 ("星轨碎带·近地宇宙 / Orbital Star Belt") living cosmic anime renderer.
 */
export function createSpotRenderer() {
  let elapsed = 0;
  let lastW = 960;
  let lastH = 540;
  let feverBlend = 0;
  let heroFlarePulse = 0;
  let nextMeteorTimer = _rnd(2.4, 4.6);

  // ── 1. Multi-layer Sky Starfield & Milky Way Glints ─────────────────────
  const skyStars = [];
  const starPalette = ['#ffffff', '#d8f4ff', '#fff4c8', '#e2c4ff', '#b8e8ff'];
  for (let i = 0; i < 48; i++) {
    const x = 0.08 + hash2(i * 3.7, 1.3) * 0.9;
    const y = 0.02 + hash2(i * 5.1, 4.9) * 0.52;
    // Skip right over dense lower-right cumulus clouds so stars stay behind/above sky
    if (x > 0.54 && y > 0.37 && hash2(i, 12.1) > 0.35) continue;
    skyStars.push({
      x,
      y,
      size: 2.2 + hash2(i * 2.9, 8.7) * 4.4,
      speed: 1.4 + hash2(i * 6.3, 2.1) * 2.8,
      ph: hash2(i * 9.1, 3.3) * TAU,
      col: starPalette[i % starPalette.length],
      cross: hash2(i * 11.7, 6.1) > 0.62,
    });
  }

  // Milky Way diagonal corridor glints: (0.17, 0.50) -> (0.76, 0.02)
  const milkyGlints = [];
  for (let i = 0; i < 34; i++) {
    const u = hash2(i * 4.1, 9.7);
    const spread = (hash2(i * 8.3, 2.9) + hash2(i * 2.7, 7.1) - 1) * 0.075;
    const bx = lerp(0.17, 0.77, u) + spread * 0.85;
    const by = lerp(0.50, 0.02, u) + spread * 0.95;
    milkyGlints.push({
      x: clamp(bx, 0.1, 0.92),
      y: clamp(by, 0.02, 0.54),
      size: 2.0 + hash2(i * 6.1, 5.5) * 4.8,
      speed: 2.0 + hash2(i * 3.3, 1.9) * 3.2,
      ph: hash2(i * 5.7, 8.3) * TAU,
      col: i % 3 === 0 ? '#fff4c8' : i % 3 === 1 ? '#e9c4ff' : '#a8f2ff',
    });
  }

  // Painted bright companion stars from spot5_cosmos.webp for animated cross glints
  const accentStars = [
    { x: 0.952, y: 0.134, size: 12, col: '#dff7ff', speed: 1.9, ph: 0.4 },
    { x: 0.556, y: 0.318, size: 9,  col: '#fff4d4', speed: 2.4, ph: 1.7 },
    { x: 0.660, y: 0.258, size: 8,  col: '#d2ecff', speed: 2.1, ph: 3.1 },
    { x: 0.758, y: 0.112, size: 8,  col: '#f0d8ff', speed: 2.6, ph: 4.5 },
    { x: 0.340, y: 0.365, size: 7.5, col: '#cdeeff', speed: 2.3, ph: 2.2 },
    { x: 0.320, y: 0.105, size: 6.5, col: '#fff4c8', speed: 2.9, ph: 5.1 },
  ];

  // ── 2. Planetary Ring Ice-Sparkle Orbiters ──────────────────────────────
  const ringSparkles = Array.from({ length: 18 }, (_, i) => ({
    lane: i % 3,
    u: hash2(i * 5.3, 1.1),
    speed: 0.012 + hash2(i * 7.1, 3.9) * 0.014,
    offset: (hash2(i * 2.3, 8.7) - 0.5) * 14,
    size: 2.4 + hash2(i * 4.7, 6.3) * 3.4,
    ph: hash2(i * 9.3, 2.7) * TAU,
    col: i % 3 === 0 ? '#fff4c8' : i % 3 === 1 ? '#ffd0f4' : '#b8f3ff',
  }));

  // ── 3. Zero-G Faceted Micro-Asteroids ───────────────────────────────────
  const asteroidSeeds = [
    // Left cliff gap & mid-left zero-G belt
    { x: 0.118, y: 0.165, r: 9.5,  amp: 5.5, freq: 0.85, vrot: 0.22,  hasGem: false },
    { x: 0.195, y: 0.225, r: 7.0,  amp: 4.8, freq: 1.05, vrot: -0.34, hasGem: true  },
    { x: 0.112, y: 0.438, r: 8.2,  amp: 4.2, freq: 0.78, vrot: 0.19,  hasGem: false },
    { x: 0.226, y: 0.375, r: 6.2,  amp: 5.2, freq: 1.18, vrot: -0.41, hasGem: false },
    { x: 0.165, y: 0.482, r: 10.5, amp: 4.6, freq: 0.72, vrot: 0.15,  hasGem: true  },
    { x: 0.268, y: 0.448, r: 5.4,  amp: 4.0, freq: 1.32, vrot: 0.48,  hasGem: false },
    // Mid-ground distant orbital fragments near cliff/horizon air
    { x: 0.335, y: 0.478, r: 4.6,  amp: 3.4, freq: 1.12, vrot: -0.36, hasGem: false },
    { x: 0.412, y: 0.525, r: 4.0,  amp: 3.0, freq: 1.25, vrot: 0.42,  hasGem: false },
    // Lower-left cliff companion rock
    { x: 0.105, y: 0.865, r: 8.8,  amp: 4.4, freq: 0.82, vrot: -0.24, hasGem: true  },
  ];
  const asteroids = asteroidSeeds.map((a, idx) => ({
    ...a,
    seed: idx + 11,
    rot: hash2(idx * 3.7, 9.1) * TAU,
    ph: hash2(idx * 6.1, 2.3) * TAU,
    ox: 0,
    oy: 0,
    shape: _buildAsteroidData(idx + 11, a.r),
    fill: idx % 2 === 0 ? '#7c7ec4' : '#6c72ba',
    shade: idx % 2 === 0 ? '#383878' : '#2f326e',
    rim: idx % 3 === 0 ? '#e6f5ff' : '#f7e6ff',
  }));

  // ── 4. Star-River S-Curve Nebula Streams, Eddies & Submerged Constellations
  // Parametric S-curves matching the glowing cosmic rivers in spot5_cosmos.webp
  const riverStreams = [
    // Primary central orchid-gold-violet main river
    {
      p0: [0.66, 0.674], p1: [0.43, 0.742], p2: [0.54, 0.835], p3: [0.85, 1.03],
      width: 26, glowCol: 'rgba(178, 122, 255, 0.24)', coreCol: 'rgba(255, 224, 248, 0.34)',
      accentCol: '#fff4c8', speed: 0.13, packets: 5,
    },
    // Left turquoise-cyan luminous bend
    {
      p0: [0.55, 0.676], p1: [0.27, 0.758], p2: [0.35, 0.855], p3: [0.60, 1.03],
      width: 22, glowCol: 'rgba(72, 232, 255, 0.22)', coreCol: 'rgba(182, 250, 255, 0.32)',
      accentCol: '#7ef3ff', speed: 0.11, packets: 4,
    },
    // Inner champagne starlight filament hugging the central S-bend
    {
      p0: [0.63, 0.676], p1: [0.46, 0.748], p2: [0.58, 0.832], p3: [0.77, 1.02],
      width: 12, glowCol: 'rgba(255, 224, 152, 0.18)', coreCol: 'rgba(255, 248, 220, 0.34)',
      accentCol: '#fff4c8', speed: 0.16, packets: 5,
    },
    // Right royal-violet sweeping tributary
    {
      p0: [0.79, 0.676], p1: [0.65, 0.736], p2: [0.78, 0.822], p3: [1.03, 0.94],
      width: 20, glowCol: 'rgba(148, 108, 255, 0.20)', coreCol: 'rgba(218, 186, 255, 0.28)',
      accentCol: '#d9b5ff', speed: 0.10, packets: 4,
    },
    // Far-left gentle cobalt-cyan edge current (stays clear of rocky left cliff)
    {
      p0: [0.44, 0.680], p1: [0.22, 0.750], p2: [0.24, 0.865], p3: [0.39, 1.02],
      width: 15, glowCol: 'rgba(98, 185, 255, 0.16)', coreCol: 'rgba(176, 236, 255, 0.24)',
      accentCol: '#98e6ff', speed: 0.09, packets: 3,
    },
  ];

  // Swirling perspective-foreshortened stardust eddies
  const riverEddies = [
    { x: 0.358, y: 0.812, rx: 52, ry: 15, dir: 1,  speed: 0.62, col: '#6cf0ff', acc: '#c8b8ff', ph: 0.5 },
    { x: 0.545, y: 0.774, rx: 46, ry: 12, dir: -1, speed: 0.54, col: '#e2a6ff', acc: '#fff4c8', ph: 2.1 },
    { x: 0.735, y: 0.892, rx: 64, ry: 19, dir: 1,  speed: 0.48, col: '#b894ff', acc: '#7ef3ff', ph: 3.9 },
    { x: 0.855, y: 0.738, rx: 38, ry: 9,  dir: -1, speed: 0.68, col: '#8ee8ff', acc: '#ffd8f4', ph: 5.2 },
  ];

  // Submerged constellation reflections beneath the star-river
  const constellations = [
    {
      col: '#9ceeff',
      ph: 0.4,
      nodes: [
        [0.44, 0.885], [0.51, 0.852], [0.595, 0.935], [0.665, 0.875], [0.715, 0.922],
      ],
      edges: [[0, 1], [1, 2], [2, 3], [3, 4], [1, 3]],
    },
    {
      col: '#ffeab8',
      ph: 2.3,
      nodes: [
        [0.76, 0.755], [0.835, 0.778], [0.895, 0.742], [0.945, 0.805], [0.87, 0.835],
      ],
      edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 1]],
    },
    {
      col: '#d9b5ff',
      ph: 4.1,
      nodes: [
        [0.245, 0.795], [0.305, 0.848], [0.375, 0.822], [0.335, 0.915],
      ],
      edges: [[0, 1], [1, 2], [1, 3], [2, 3]],
    },
  ];

  // Submerged twinkling star-river reflections
  const riverStars = Array.from({ length: 28 }, (_, i) => {
    const depth = Math.pow(hash2(i * 4.7, 3.1), 0.78);
    return {
      x: 0.19 + hash2(i * 7.3, 1.9) * 0.79,
      y: lerp(WATER_Y + 0.02, 0.975, depth),
      depth,
      size: 2.2 + depth * 5.2 * (0.65 + hash2(i * 2.1, 6.7) * 0.65),
      speed: 1.8 + hash2(i * 5.9, 4.3) * 2.8,
      ph: hash2(i * 8.1, 2.7) * TAU,
      col: i % 4 === 0 ? '#fff4c8' : i % 4 === 1 ? '#86f2ff' : i % 4 === 2 ? '#e2b8ff' : '#ffffff',
    };
  });

  // ── 5. Foreground Interactive Zero-G Stardust Motes ─────────────────────
  const moteColors = [
    { core: '#fff7d6', halo: '#ffd875' }, // Champagne gold
    { core: '#ffffff', halo: '#b6a6ff' }, // Periwinkle starlight
    { core: '#e6f9ff', halo: '#7ceeff' }, // Orbital cyan
    { core: '#fff2fa', halo: '#d99eff' }, // Nebula orchid
  ];
  const zeroGMotes = Array.from({ length: 38 }, (_, i) => {
    const pal = moteColors[i % moteColors.length];
    return {
      x: hash2(i * 3.1, 5.7),
      y: hash2(i * 6.7, 2.3),
      vx: (hash2(i * 4.3, 8.9) - 0.35) * 0.022,
      vy: (hash2(i * 7.7, 1.7) - 0.5) * 0.016,
      baseVx: (hash2(i * 4.3, 8.9) - 0.35) * 0.022,
      baseVy: (hash2(i * 7.7, 1.7) - 0.5) * 0.016,
      size: 2.6 + hash2(i * 2.9, 9.3) * 3.8,
      spinDir: i % 2 === 0 ? 1 : -1,
      orbitR: 34 + hash2(i * 5.1, 4.1) * 48,
      ph: hash2(i * 8.9, 3.7) * TAU,
      twinkleSpd: 1.8 + hash2(i * 3.9, 6.5) * 2.8,
      core: pal.core,
      halo: pal.halo,
      orbitGlow: 0,
    };
  });

  // ── 6. Dynamic Bounded Pools ────────────────────────────────────────────
  const shootingStars = [];
  const trailGlints = [];
  const gravRings = [];
  const starCrystals = [];
  const swirlDust = [];
  const nebulaMist = [];

  // ── Pool Spawners ───────────────────────────────────────────────────────

  function spawnShootingStar(opts = {}) {
    const { celebratory = false, delay = 0, brightScale = 1 } = opts;
    // Choose a dramatic Shinkai diagonal sweep across upper cosmic sky
    const fromRight = celebratory ? Math.random() > 0.25 : Math.random() > 0.38;
    const x0 = fromRight ? _rnd(0.56, 0.96) : _rnd(0.14, 0.48);
    const y0 = _rnd(0.03, 0.20);
    const spanX = (fromRight ? -1 : 1) * _rnd(0.28, 0.52);
    const spanY = _rnd(0.16, 0.32);
    const x1 = clamp(x0 + spanX, 0.08, 0.96);
    const y1 = clamp(y0 + spanY, 0.18, 0.54);
    // Gentle orbital gravitational curve control point
    const cx = (x0 + x1) * 0.5 + (fromRight ? -0.04 : 0.04);
    const cy = (y0 + y1) * 0.5 - _rnd(0.03, 0.07);

    _pushBounded(shootingStars, {
      x0, y0, cx, cy, x1, y1,
      t: -delay,
      dur: celebratory ? _rnd(0.82, 1.15) : _rnd(0.68, 1.02),
      tailLen: celebratory ? 0.36 : _rnd(0.24, 0.33),
      width: (celebratory ? 3.8 : _rnd(2.4, 3.2)) * brightScale,
      headCol: '#fffdf2',
      midCol: celebratory ? '#ffe082' : '#d5b8ff',
      ionCol: celebratory ? '#a67bff' : '#6aefff',
      sparkTimer: 0,
      burstDone: false,
      celebratory,
    }, MAX_SHOOTING_STARS);
  }

  function spawnTrailGlint(nx, ny, col, size, life = 0.55) {
    _pushBounded(trailGlints, {
      x: nx,
      y: ny,
      vx: _rnd(-0.015, 0.015),
      vy: _rnd(-0.012, 0.018),
      size,
      col,
      t: 0,
      dur: life,
      rot: _rnd(TAU),
    }, MAX_TRAIL_GLINTS);
  }

  function spawnGravRing(x, y, opts = {}) {
    const {
      rx = 66,
      ry = 22,
      dur = 1.05,
      prismatic = true,
      primary = '#9d7bff',
      secondary = '#6cf0ff',
      gold = '#fff4c8',
      delay = 0,
    } = opts;
    _pushBounded(gravRings, {
      x, y, rx, ry,
      t: -delay,
      dur,
      prismatic,
      primary,
      secondary,
      gold,
      rot: _rnd(TAU),
      spin: (Math.random() > 0.5 ? 1 : -1) * _rnd(1.4, 2.4),
    }, MAX_GRAV_RINGS);
  }

  function spawnZeroGCrystals(x, y, count = 8, opts = {}) {
    const {
      speed = 95,
      upBias = -55,
      scale = 1,
      goldBias = false,
    } = opts;
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI * 0.5 + _rnd(-1.25, 1.25);
      const spd = speed * _rnd(0.45, 1.2);
      const isGold = goldBias ? i % 3 !== 0 : i % 3 === 0;
      const isCyan = !isGold && i % 2 === 0;
      _pushBounded(starCrystals, {
        x: x + _rnd(-14, 14),
        y: y + _rnd(-6, 6),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd + upBias * 0.35,
        rot: _rnd(TAU),
        vrot: _rnd(-4.2, 4.2),
        size: _rnd(3.8, 7.2) * scale,
        fill: isGold ? '#fff4c8' : isCyan ? '#9ef5ff' : '#d2b4ff',
        shade: isGold ? '#e8a842' : isCyan ? '#42a8e8' : '#7b52d6',
        t: 0,
        dur: _rnd(0.95, 1.55),
        ph: _rnd(TAU),
      }, MAX_CRYSTALS);
    }
  }

  function spawnSwirlBurst(x, y, count = 16, opts = {}) {
    const { radius = 58, colorA = '#fff4c8', colorB = '#9d7bff', colorC = '#6cf0ff', perspective = 0.42 } = opts;
    for (let i = 0; i < count; i++) {
      const a0 = (i / count) * TAU + _rnd(-0.25, 0.25);
      _pushBounded(swirlDust, {
        cx: x,
        cy: y,
        ang: a0,
        vAng: _rnd(2.8, 4.8) * (i % 2 === 0 ? 1 : 0.72),
        r0: _rnd(4, 14),
        r1: radius * _rnd(0.65, 1.35),
        lift: _rnd(-44, -8),
        persp: perspective,
        size: _rnd(2.4, 5.0),
        col: i % 3 === 0 ? colorA : i % 3 === 1 ? colorB : colorC,
        t: 0,
        dur: _rnd(0.75, 1.25),
      }, MAX_SWIRL_DUST);
    }
  }

  function spawnNebulaMist(x, y, count = 4, scale = 1) {
    const cols = ['#a882ff', '#62e4ff', '#ffdca8', '#e294ff'];
    for (let i = 0; i < count; i++) {
      _pushBounded(nebulaMist, {
        x: x + _rnd(-24, 24) * scale,
        y: y + _rnd(-8, 6) * scale,
        vx: _rnd(-24, 24) * scale,
        vy: _rnd(-32, -12) * scale,
        rx: _rnd(24, 44) * scale,
        ry: _rnd(12, 22) * scale,
        col: cols[i % cols.length],
        t: 0,
        dur: _rnd(0.85, 1.35),
      }, MAX_NEBULA_MIST);
    }
  }

  // ── Helper: Resolve Active Bait Palette Tint ────────────────────────────
  function _getActiveBaitTint(activeBaits) {
    if (!Array.isArray(activeBaits) || activeBaits.length === 0) return null;
    const last = activeBaits[activeBaits.length - 1];
    const id = typeof last === 'string' ? last : last?.id;
    return BAIT_COSMIC_HUES[id] || null;
  }

  // ── Draw Sub-Systems ────────────────────────────────────────────────────

  function _drawSkyAndHeroStars(g, W, H, t) {
    const fever = feverBlend;

    // 1. Subtle breathing Milky Way diagonal nebula luminescence
    g.save();
    g.globalCompositeOperation = 'lighter';
    const mwNodes = [
      { x: 0.29, y: 0.40, r: 0.14, col: 'rgba(130, 152, 255, 0.11)' },
      { x: 0.44, y: 0.27, r: 0.17, col: 'rgba(182, 126, 255, 0.13)' },
      { x: 0.58, y: 0.15, r: 0.15, col: 'rgba(226, 146, 255, 0.11)' },
    ];
    for (let i = 0; i < mwNodes.length; i++) {
      const n = mwNodes[i];
      const pulse = (0.72 + 0.28 * Math.sin(t * (0.7 + i * 0.23) + i * 2.1)) * (1 + fever * 0.45);
      const nx = n.x * W;
      const ny = n.y * H;
      const nr = n.r * Math.max(W, H);
      const rg = g.createRadialGradient(nx, ny, 0, nx, ny, nr);
      rg.addColorStop(0, n.col);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = pulse;
      g.fillStyle = rg;
      g.beginPath();
      g.arc(nx, ny, nr, 0, TAU);
      g.fill();
    }

    // 2. Twin crescent moon subtle celestial breathing aura
    const rightMoonX = W * 0.842;
    const rightMoonY = H * 0.148;
    const rmPulse = 0.14 + 0.05 * Math.sin(t * 0.9) + fever * 0.06;
    const rmR = Math.min(W, H) * 0.13;
    const rmg = g.createRadialGradient(rightMoonX, rightMoonY, rmR * 0.22, rightMoonX, rightMoonY, rmR);
    rmg.addColorStop(0, `rgba(255, 240, 198, ${rmPulse})`);
    rmg.addColorStop(0.55, `rgba(188, 174, 255, ${rmPulse * 0.45})`);
    rmg.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = 1;
    g.fillStyle = rmg;
    g.beginPath();
    g.arc(rightMoonX, rightMoonY, rmR, 0, TAU);
    g.fill();

    const leftMoonX = W * 0.217;
    const leftMoonY = H * 0.135;
    const lmR = Math.min(W, H) * 0.065;
    const lmg = g.createRadialGradient(leftMoonX, leftMoonY, lmR * 0.15, leftMoonX, leftMoonY, lmR);
    lmg.addColorStop(0, `rgba(220, 236, 255, ${0.12 + 0.04 * Math.sin(t * 1.1 + 1.4)})`);
    lmg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = lmg;
    g.beginPath();
    g.arc(leftMoonX, leftMoonY, lmR, 0, TAU);
    g.fill();

    // 3. Multi-layer twinkling deep-space diamond stars
    for (let i = 0; i < skyStars.length; i++) {
      const s = skyStars[i];
      const tw = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * s.speed + s.ph), 2.1);
      const sx = s.x * W;
      const sy = s.y * H;
      const r = s.size * (0.62 + tw * 0.52);
      g.globalAlpha = tw * (0.68 + fever * 0.22);
      g.fillStyle = s.col;
      _drawFourPointStar(g, sx, sy, r, r * (s.cross ? 1.35 : 1.0), 0, s.cross ? 0.14 : 0.22);
    }

    // 4. Delicate diamond glints sparkling along the Milky Way diagonal band
    for (let i = 0; i < milkyGlints.length; i++) {
      const m = milkyGlints[i];
      const tw = Math.pow(0.5 + 0.5 * Math.sin(t * m.speed + m.ph), 2.8);
      if (tw < 0.08) continue;
      const mx = m.x * W;
      const my = m.y * H;
      const r = m.size * (0.5 + tw * 0.72);
      g.globalAlpha = tw * (0.82 + fever * 0.18);
      g.fillStyle = m.col;
      _drawFourPointStar(g, mx, my, r * 0.9, r * 1.25, Math.sin(t * 0.5 + m.ph) * 0.12, 0.13);
    }

    // 5. Companion bright star 4-point Shinkai diffraction glints
    for (let i = 0; i < accentStars.length; i++) {
      const a = accentStars[i];
      const tw = 0.55 + 0.45 * Math.sin(t * a.speed + a.ph);
      const ax = a.x * W;
      const ay = a.y * H;
      const r = a.size * (0.8 + tw * 0.42) * (1 + fever * 0.2);
      g.globalAlpha = 0.78 * tw;
      g.fillStyle = a.col;
      _drawFourPointStar(g, ax, ay, r, r * 1.28, 0, 0.09);
      g.globalAlpha = 0.35 * tw;
      _drawFourPointStar(g, ax, ay, r * 0.52, r * 0.52, Math.PI * 0.25, 0.15);
    }

    // 6. Hero Supernova Star (0.432, 0.132): dramatic sparkling 4-point cross flare + iris ring
    const hx = HERO_STAR_X * W;
    const hy = HERO_STAR_Y * H;
    const pulse = 1 + 0.16 * Math.sin(t * 2.6) + 0.08 * Math.sin(t * 6.3) + fever * 0.28 + heroFlarePulse * 0.55;
    const baseLen = Math.min(W, H) * 0.092 * pulse;

    // Soft additive supernova corona
    const cg = g.createRadialGradient(hx, hy, 0, hx, hy, baseLen * 0.92);
    cg.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    cg.addColorStop(0.22, 'rgba(148, 232, 255, 0.55)');
    cg.addColorStop(0.58, 'rgba(138, 122, 255, 0.22)');
    cg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.globalAlpha = 0.86;
    g.fillStyle = cg;
    g.beginPath();
    g.arc(hx, hy, baseLen * 0.92, 0, TAU);
    g.fill();

    // Faint prismatic Shinkai lens-flare ring around supernova
    const ringR = baseLen * (0.42 + 0.04 * Math.sin(t * 1.9));
    g.strokeStyle = 'rgba(140, 236, 255, 0.24)';
    g.lineWidth = 1.4;
    g.beginPath();
    g.arc(hx, hy, ringR, 0, TAU);
    g.stroke();
    g.strokeStyle = 'rgba(218, 152, 255, 0.18)';
    g.lineWidth = 1.1;
    g.beginPath();
    g.arc(hx, hy, ringR * 1.28, -0.8 + t * 0.2, 1.3 + t * 0.2);
    g.stroke();

    // Diagonal secondary diffraction spikes
    g.fillStyle = '#c8f0ff';
    g.globalAlpha = 0.52;
    _drawFourPointStar(g, hx, hy, baseLen * 0.44, baseLen * 0.44, Math.PI * 0.25 + Math.sin(t * 0.8) * 0.03, 0.09);

    // Primary razor-sharp 4-point cross flare (outer cyan-violet bloom + incandescent white needle)
    g.fillStyle = '#8ceeff';
    g.globalAlpha = 0.62;
    _drawFourPointStar(g, hx, hy, baseLen * 0.88, baseLen * 1.12, 0, 0.065);

    g.fillStyle = '#ffffff';
    g.globalAlpha = 0.96;
    _drawFourPointStar(g, hx, hy, baseLen * 0.76, baseLen * 0.98, 0, 0.048);

    g.restore();
  }

  function _drawPlanetaryRingAuroras(g, W, H, t) {
    const fever = feverBlend;
    // Three sweeping quadratic arcs matching the giant planetary rings on the right of spot5_cosmos.webp
    const ringCurves = [
      {
        x0: 0.388 * W, y0: 0.486 * H, cx: 0.625 * W, cy: 0.292 * H, x1: 1.03 * W, y1: 0.192 * H,
        amp: 5.5, width: 10, speed: 1.25, phase: 0.0,
        c0: 'rgba(118, 236, 255, 0)', c1: 'rgba(128, 238, 255, 0.22)', c2: 'rgba(212, 156, 255, 0.26)', c3: 'rgba(255, 224, 186, 0.14)',
      },
      {
        x0: 0.415 * W, y0: 0.498 * H, cx: 0.665 * W, cy: 0.318 * H, x1: 1.03 * W, y1: 0.228 * H,
        amp: 6.5, width: 13, speed: 1.05, phase: 2.1,
        c0: 'rgba(180, 128, 255, 0)', c1: 'rgba(196, 146, 255, 0.20)', c2: 'rgba(255, 198, 238, 0.25)', c3: 'rgba(146, 240, 255, 0.16)',
      },
      {
        x0: 0.448 * W, y0: 0.506 * H, cx: 0.710 * W, cy: 0.344 * H, x1: 1.03 * W, y1: 0.262 * H,
        amp: 4.8, width: 8, speed: 1.48, phase: 4.0,
        c0: 'rgba(255, 230, 178, 0)', c1: 'rgba(255, 234, 194, 0.18)', c2: 'rgba(176, 138, 255, 0.22)', c3: 'rgba(255, 210, 245, 0.12)',
      },
    ];

    g.save();
    g.globalCompositeOperation = 'lighter';

    const segs = 26;
    for (let rIdx = 0; rIdx < ringCurves.length; rIdx++) {
      const rc = ringCurves[rIdx];
      const upperPts = [];
      const lowerPts = [];

      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const pt = _quadPoint(rc.x0, rc.y0, rc.cx, rc.cy, rc.x1, rc.y1, u);
        // Gentle travelling aurora undulation along the ring lane
        const wave = Math.sin(u * 10.5 - t * rc.speed + rc.phase) * rc.amp
                   + Math.cos(u * 5.2 + t * 0.65 + rc.phase) * (rc.amp * 0.45);
        // Taper width softly at both ends and subtly dip where the large foreground cloud rises near u=0.58..0.72
        const edgeFade = Math.sin(u * Math.PI);
        const cloudMask = rIdx === 2 ? (1 - 0.55 * Math.exp(-Math.pow((u - 0.64) / 0.14, 2))) : 1;
        const halfW = rc.width * (0.45 + 0.55 * edgeFade) * cloudMask * (1 + fever * 0.28);

        upperPts.push([pt.x + pt.nx * (wave - halfW), pt.y + pt.ny * (wave - halfW)]);
        lowerPts.push([pt.x + pt.nx * (wave + halfW), pt.y + pt.ny * (wave + halfW)]);
      }

      const grad = g.createLinearGradient(rc.x0, rc.y0, rc.x1, rc.y1);
      grad.addColorStop(0.0, rc.c0);
      grad.addColorStop(0.24, rc.c1);
      grad.addColorStop(0.58, rc.c2);
      grad.addColorStop(0.86, rc.c3);
      grad.addColorStop(1.0, rc.c0);

      g.fillStyle = grad;
      g.globalAlpha = (0.72 + 0.22 * Math.sin(t * 0.9 + rc.phase)) * (1 + fever * 0.35);
      g.beginPath();
      g.moveTo(upperPts[0][0], upperPts[0][1]);
      for (let i = 1; i <= segs; i++) g.lineTo(upperPts[i][0], upperPts[i][1]);
      for (let i = segs; i >= 0; i--) g.lineTo(lowerPts[i][0], lowerPts[i][1]);
      g.closePath();
      g.fill();

      // Delicate bright aurora spine filament tracing the upper luminous crest
      g.strokeStyle = grad;
      g.lineWidth = 1.4 + fever * 0.6;
      g.globalAlpha = 0.65 + fever * 0.25;
      g.beginPath();
      for (let i = 0; i <= segs; i++) {
        const mx = (upperPts[i][0] + lowerPts[i][0]) * 0.5;
        const my = (upperPts[i][1] + lowerPts[i][1]) * 0.5;
        if (i === 0) g.moveTo(mx, my);
        else g.lineTo(mx, my);
      }
      g.stroke();
    }

    // Orbiting ring-ice micro-sparkles gliding along the planetary rings
    for (let i = 0; i < ringSparkles.length; i++) {
      const sp = ringSparkles[i];
      const rc = ringCurves[sp.lane];
      const u = sp.u;
      const edgeEnv = Math.sin(u * Math.PI);
      if (edgeEnv < 0.08) continue;
      // Keep lower lane sparkles subtly masked behind the towering central cloud crest
      if (sp.lane === 2 && u > 0.52 && u < 0.74) continue;
      const pt = _quadPoint(rc.x0, rc.y0, rc.cx, rc.cy, rc.x1, rc.y1, u);
      const sx = pt.x + pt.nx * sp.offset;
      const sy = pt.y + pt.ny * sp.offset;
      const tw = 0.28 + 0.72 * Math.pow(0.5 + 0.5 * Math.sin(t * 3.4 + sp.ph), 2);
      const r = sp.size * (0.65 + tw * 0.55);
      g.globalAlpha = edgeEnv * tw * (0.78 + fever * 0.22);
      g.fillStyle = sp.col;
      _drawFourPointStar(g, sx, sy, r, r * 1.15, 0, 0.15);
    }

    g.restore();
  }

  function _drawShootingStars(g, W, H, t) {
    if (!shootingStars.length && !trailGlints.length) return;
    g.save();
    g.globalCompositeOperation = 'lighter';

    // Trailing diamond glints shed by shooting stars
    for (let i = 0; i < trailGlints.length; i++) {
      const gl = trailGlints[i];
      const k = clamp(gl.t / gl.dur, 0, 1);
      const env = Math.sin(k * Math.PI);
      const sz = gl.size * env;
      if (sz < 0.4) continue;
      g.globalAlpha = env * 0.9;
      g.fillStyle = gl.col;
      _drawFourPointStar(g, gl.x * W, gl.y * H, sz, sz * 1.2, gl.rot + gl.t * 2, 0.14);
    }

    // Active anime comets / shooting stars
    for (let i = 0; i < shootingStars.length; i++) {
      const m = shootingStars[i];
      if (m.t <= 0) continue;
      const k = clamp(m.t / m.dur, 0, 1);
      const headU = easeOutCubic(clamp(k / 0.86, 0, 1));
      const tailU = Math.max(0, headU - m.tailLen * (1 - k * 0.45));
      if (headU - tailU < 0.008) continue;

      const fade = k > 0.72 ? 1 - easeInCubic((k - 0.72) / 0.28) : clamp(k * 10, 0, 1);
      const x0 = m.x0 * W, y0 = m.y0 * H;
      const cx = m.cx * W, cy = m.cy * H;
      const x1 = m.x1 * W, y1 = m.y1 * H;

      const steps = 16;
      const leftOuter = [];
      const rightOuter = [];
      const leftCore = [];
      const rightCore = [];

      for (let s = 0; s <= steps; s++) {
        const q = s / steps; // 0 = tail tip, 1 = blazing head
        const u = lerp(tailU, headU, q);
        const pt = _quadPoint(x0, y0, cx, cy, x1, y1, u);
        // Tapered ion tail profile: needle tail -> swelling luminous wake -> rounded comet head
        const wOuter = m.width * Math.pow(q, 1.35) * (1.85 - q * 0.45);
        const wCore = m.width * Math.pow(q, 1.65) * 0.78;
        leftOuter.push([pt.x + pt.nx * wOuter, pt.y + pt.ny * wOuter]);
        rightOuter.push([pt.x - pt.nx * wOuter, pt.y - pt.ny * wOuter]);
        leftCore.push([pt.x + pt.nx * wCore, pt.y + pt.ny * wCore]);
        rightCore.push([pt.x - pt.nx * wCore, pt.y - pt.ny * wCore]);
      }

      const tailPt = _quadPoint(x0, y0, cx, cy, x1, y1, tailU);
      const headPt = _quadPoint(x0, y0, cx, cy, x1, y1, headU);

      // Outer violet-cyan ion plasma ribbon
      const ionGrad = g.createLinearGradient(tailPt.x, tailPt.y, headPt.x, headPt.y);
      ionGrad.addColorStop(0, 'rgba(106, 239, 255, 0)');
      ionGrad.addColorStop(0.45, m.ionCol);
      ionGrad.addColorStop(0.84, m.midCol);
      ionGrad.addColorStop(1, m.headCol);

      g.globalAlpha = fade * 0.62;
      g.fillStyle = ionGrad;
      g.beginPath();
      g.moveTo(leftOuter[0][0], leftOuter[0][1]);
      for (let s = 1; s <= steps; s++) g.lineTo(leftOuter[s][0], leftOuter[s][1]);
      for (let s = steps; s >= 0; s--) g.lineTo(rightOuter[s][0], rightOuter[s][1]);
      g.closePath();
      g.fill();

      // Hot white-gold inner core ribbon
      const coreGrad = g.createLinearGradient(tailPt.x, tailPt.y, headPt.x, headPt.y);
      coreGrad.addColorStop(0, 'rgba(255, 250, 224, 0)');
      coreGrad.addColorStop(0.55, m.midCol);
      coreGrad.addColorStop(1, '#ffffff');

      g.globalAlpha = fade * 0.96;
      g.fillStyle = coreGrad;
      g.beginPath();
      g.moveTo(leftCore[0][0], leftCore[0][1]);
      for (let s = 1; s <= steps; s++) g.lineTo(leftCore[s][0], leftCore[s][1]);
      for (let s = steps; s >= 0; s--) g.lineTo(rightCore[s][0], rightCore[s][1]);
      g.closePath();
      g.fill();

      // Incandescent head halo + crisp 4-point cross flare
      const hr = m.width * (m.celebratory ? 5.6 : 4.2);
      const hg = g.createRadialGradient(headPt.x, headPt.y, 0, headPt.x, headPt.y, hr);
      hg.addColorStop(0, '#ffffff');
      hg.addColorStop(0.32, m.midCol);
      hg.addColorStop(0.7, m.ionCol);
      hg.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = fade * 0.92;
      g.fillStyle = hg;
      g.beginPath();
      g.arc(headPt.x, headPt.y, hr, 0, TAU);
      g.fill();

      const flareR = m.width * (m.celebratory ? 6.2 : 4.6) * (0.85 + 0.25 * Math.sin(t * 28));
      g.fillStyle = '#ffffff';
      g.globalAlpha = fade;
      _drawFourPointStar(g, headPt.x, headPt.y, flareR, flareR * 1.15, Math.atan2(headPt.ty, headPt.tx), 0.08);
    }

    g.restore();
  }

  function _drawAsteroids(g, W, H, t) {
    const sc = clamp(W / 960, 0.72, 1.32);

    for (let i = 0; i < asteroids.length; i++) {
      const a = asteroids[i];
      const bobY = Math.sin(t * a.freq + a.ph) * a.amp * sc;
      const swayX = Math.cos(t * a.freq * 0.65 + a.ph) * (a.amp * 0.35) * sc;
      const ax = a.x * W + swayX + a.ox;
      const ay = a.y * H + bobY + a.oy;

      g.save();
      g.translate(ax, ay);
      g.rotate(a.rot);
      g.scale(sc, sc);

      if (a.shape.path) {
        // Cel-shaded anime faceted rock with crisp indigo outline and cosmic upper-right rim light
        drawInkShape(g, a.shape.path, {
          fill: a.fill,
          shade: a.shade,
          outline: INK,
          lw: 1.75,
          lightX: 0.72,
          lightY: -0.68,
          offset: Math.max(2.2, a.r * 0.34),
          rim: a.rim,
        });
      }

      // Crisp internal mineral facet ridge line
      const rdg = a.shape.ridge;
      g.strokeStyle = 'rgba(29, 26, 74, 0.58)';
      g.lineWidth = 1.1;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(rdg[0][0], rdg[0][1]);
      g.lineTo(rdg[1][0], rdg[1][1]);
      g.lineTo(rdg[2][0], rdg[2][1]);
      g.moveTo(rdg[1][0], rdg[1][1]);
      g.lineTo(rdg[3][0], rdg[3][1]);
      g.stroke();

      // Tiny embedded glowing star-crystal mineral glint on select hero asteroids
      if (a.hasGem) {
        const glTw = 0.55 + 0.45 * Math.sin(t * 3.1 + a.ph);
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.fillStyle = '#c8f6ff';
        g.globalAlpha = 0.85 * glTw;
        _drawFourPointStar(g, rdg[1][0] + 1.5, rdg[1][1] - 1.5, 3.6 * glTw, 4.4 * glTw, -a.rot, 0.16);
        g.restore();
      }

      g.restore();
    }
  }

  function _drawCosmicStarRiver(g, W, H, t, activeBaits, bobbers) {
    const waterTop = WATER_Y * H;
    const waterH = H - waterTop;
    if (waterH <= 4) return;
    const fever = feverBlend;
    const baitHue = _getActiveBaitTint(activeBaits);

    g.save();

    // 1. Feathered horizon nebula glow (soft vertical atmospheric bridge — NEVER a harsh rectangle)
    g.save();
    g.globalCompositeOperation = 'lighter';
    const horizGrad = g.createLinearGradient(0, waterTop - 16, 0, waterTop + waterH * 0.24);
    horizGrad.addColorStop(0, 'rgba(182, 146, 255, 0)');
    horizGrad.addColorStop(0.28, `rgba(255, 232, 204, ${0.13 + fever * 0.08})`);
    horizGrad.addColorStop(0.55, `rgba(166, 134, 255, ${0.11 + fever * 0.07})`);
    horizGrad.addColorStop(1, 'rgba(120, 90, 240, 0)');
    g.fillStyle = horizGrad;
    g.fillRect(W * 0.22, waterTop - 16, W * 0.78, waterH * 0.24 + 16);
    g.restore();

    // Clip strictly to star-river domain below horizon (preserving soft top fade)
    g.save();
    g.beginPath();
    g.rect(0, waterTop - 2, W, waterH + 4);
    g.clip();

    // 2. Graceful S-curved additive nebula river streams flowing in perspective
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    g.lineJoin = 'round';

    for (let sIdx = 0; sIdx < riverStreams.length; sIdx++) {
      const st = riverStreams[sIdx];
      const p0x = st.p0[0] * W, p0y = st.p0[1] * H;
      const p1x = st.p1[0] * W, p1y = st.p1[1] * H;
      const p2x = st.p2[0] * W, p2y = st.p2[1] * H;
      const p3x = st.p3[0] * W, p3y = st.p3[1] * H;

      // Flowing luminous silk packets gliding along the S-curve toward the foreground
      for (let k = 0; k < st.packets; k++) {
        const headU = ((t * st.speed + k / st.packets + sIdx * 0.19) % 1.18) - 0.06;
        const segLen = 0.24 + (k % 2) * 0.08;
        const uStart = clamp(headU - segLen, 0, 1);
        const uEnd = clamp(headU, 0, 1);
        if (uEnd - uStart < 0.025) continue;

        const subSteps = 12;
        const leftPts = [];
        const rightPts = [];
        const spinePts = [];

        for (let j = 0; j <= subSteps; j++) {
          const q = j / subSteps; // 0..1 along this flowing ribbon packet
          const u = lerp(uStart, uEnd, q);
          // Perspective compression near horizon, lush widening near viewer
          const persp = 0.26 + u * u * 1.18;
          const pt = _cubicPoint(p0x, p0y, p1x, p1y, p2x, p2y, p3x, p3y, u);
          const sway = Math.sin(u * 9.5 - t * 1.85 + sIdx * 1.7 + k) * (5 + u * 11);
          const sx = pt.x + pt.nx * sway;
          const sy = pt.y + pt.ny * sway * 0.32;
          const halfW = st.width * persp * Math.sin(q * Math.PI) * (0.72 + fever * 0.25);

          spinePts.push([sx, sy]);
          leftPts.push([sx + pt.nx * halfW, sy + pt.ny * halfW * 0.38]);
          rightPts.push([sx - pt.nx * halfW, sy - pt.ny * halfW * 0.38]);
        }

        const env = Math.sin(clamp((uStart + uEnd) * 0.5, 0, 1) * Math.PI);
        const grad = g.createLinearGradient(
          spinePts[0][0], spinePts[0][1],
          spinePts[subSteps][0], spinePts[subSteps][1]
        );
        const glowTint = baitHue && sIdx % 2 === 0 ? baitHue.outer : st.glowCol;
        const coreTint = baitHue && sIdx % 2 === 0 ? baitHue.inner : st.coreCol;
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(0.32, glowTint);
        grad.addColorStop(0.66, coreTint);
        grad.addColorStop(1, 'rgba(0,0,0,0)');

        // Wide translucent cosmic nebula stream body
        g.globalAlpha = env * 0.72 * (1 + fever * 0.34);
        g.fillStyle = grad;
        g.beginPath();
        g.moveTo(leftPts[0][0], leftPts[0][1]);
        for (let j = 1; j <= subSteps; j++) g.lineTo(leftPts[j][0], leftPts[j][1]);
        for (let j = subSteps; j >= 0; j--) g.lineTo(rightPts[j][0], rightPts[j][1]);
        g.closePath();
        g.fill();

        // Crisp luminous starlight thread gliding along the stream spine
        g.strokeStyle = baitHue && sIdx === 0 ? baitHue.spine : st.accentCol;
        g.lineWidth = Math.max(0.9, (1.1 + uEnd * 1.9) * (1 + fever * 0.25));
        g.globalAlpha = env * (0.42 + fever * 0.22);
        g.beginPath();
        for (let j = 0; j <= subSteps; j++) {
          if (j === 0) g.moveTo(spinePts[j][0], spinePts[j][1]);
          else g.lineTo(spinePts[j][0], spinePts[j][1]);
        }
        g.stroke();
      }
    }

    // 3. Swirling perspective-foreshortened stardust eddies
    const sc = clamp(W / 960, 0.7, 1.35);
    for (let i = 0; i < riverEddies.length; i++) {
      const ed = riverEddies[i];
      const ex = ed.x * W;
      const ey = ed.y * H;
      const rx = ed.rx * sc;
      const ry = ed.ry * sc;
      const rotBase = t * ed.speed * ed.dir + ed.ph;
      const pulse = 0.65 + 0.35 * Math.sin(t * 1.4 + ed.ph);

      // Soft central nebula swirl pool glow
      g.save();
      g.translate(ex, ey);
      g.scale(1, ry / Math.max(1, rx));
      const eg = g.createRadialGradient(0, 0, 0, 0, 0, rx);
      eg.addColorStop(0, ed.col);
      eg.addColorStop(0.55, ed.acc);
      eg.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = 0.16 * pulse * (1 + fever * 0.35);
      g.fillStyle = eg;
      g.beginPath();
      g.arc(0, 0, rx, 0, TAU);
      g.fill();
      g.restore();

      // 3 graceful logarithmic spiral stardust arms squashed into perspective
      for (let arm = 0; arm < 3; arm++) {
        const armAng = rotBase + (arm / 3) * TAU;
        g.strokeStyle = arm === 0 ? ed.col : ed.acc;
        g.lineWidth = (arm === 0 ? 1.8 : 1.25) * sc;
        g.globalAlpha = (arm === 0 ? 0.34 : 0.24) * pulse * (1 + fever * 0.3);
        g.beginPath();
        const pts = 18;
        for (let p = 0; p <= pts; p++) {
          const u = p / pts;
          const a = armAng + u * 2.55 * ed.dir;
          const rFrac = 0.14 + u * 0.92;
          const px = ex + Math.cos(a) * rx * rFrac;
          const py = ey + Math.sin(a) * ry * rFrac;
          if (p === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.stroke();

        // Orbiting diamond speck riding each spiral arm
        const speckU = (0.35 + ((t * 0.24 + arm * 0.33 + i * 0.17) % 0.65));
        const sa = armAng + speckU * 2.55 * ed.dir;
        const sx = ex + Math.cos(sa) * rx * (0.14 + speckU * 0.92);
        const sy = ey + Math.sin(sa) * ry * (0.14 + speckU * 0.92);
        const sSize = (2.1 + Math.sin(speckU * Math.PI) * 2.2) * sc;
        g.fillStyle = '#fff9e0';
        g.globalAlpha = 0.72 * Math.sin(speckU * Math.PI);
        _drawFourPointStar(g, sx, sy, sSize, sSize * 0.72, 0, 0.18);
      }
    }

    // 4. Twinkling submerged constellation reflections beneath the star-river
    for (let c = 0; c < constellations.length; c++) {
      const con = constellations[c];
      const breathe = 0.45 + 0.55 * Math.sin(t * 0.85 + con.ph);
      const pts = con.nodes.map(([nx, ny], idx) => {
        // Gentle horizontal cosmic-current refraction ripple
        const ripX = Math.sin(t * 1.7 + idx * 1.9 + ny * 18) * 3.8;
        const ripY = Math.cos(t * 1.3 + idx * 1.4) * 1.2;
        return [nx * W + ripX, ny * H + ripY];
      });

      // Delicate shimmering geometric constellation edges
      g.strokeStyle = con.col;
      g.lineWidth = 1.05;
      g.globalAlpha = (0.13 + 0.12 * breathe) * (1 + fever * 0.4);
      g.beginPath();
      for (let e = 0; e < con.edges.length; e++) {
        const [a, b] = con.edges[e];
        g.moveTo(pts[a][0], pts[a][1]);
        g.lineTo(pts[b][0], pts[b][1]);
      }
      g.stroke();

      // Twinkling constellation star nodes with faint vertical liquid-reflection shimmer
      for (let n = 0; n < pts.length; n++) {
        const [px, py] = pts[n];
        const tw = 0.4 + 0.6 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.5 + con.ph + n * 1.6), 2);
        const r = (3.4 + tw * 3.6) * sc;
        g.fillStyle = con.col;
        g.globalAlpha = (0.48 + 0.42 * tw) * (0.7 + breathe * 0.3);
        _drawFourPointStar(g, px, py, r * 1.15, r * 0.72, 0, 0.14);
        // Subtle elongated star-river shimmer tail
        g.globalAlpha = 0.24 * tw;
        g.beginPath();
        g.ellipse(px, py + 1.5, r * 2.2, Math.max(0.8, r * 0.22), 0, 0, TAU);
        g.fill();
      }
    }

    // 5. Scattered twinkling submerged star-river sparkles
    for (let i = 0; i < riverStars.length; i++) {
      const rs = riverStars[i];
      const tw = Math.pow(0.5 + 0.5 * Math.sin(t * rs.speed + rs.ph), 2.2);
      if (tw < 0.08) continue;
      const sx = rs.x * W + Math.sin(t * 1.4 + rs.ph) * (2 + rs.depth * 4);
      const sy = rs.y * H;
      const r = rs.size * (0.55 + tw * 0.65) * sc;
      g.fillStyle = rs.col;
      g.globalAlpha = tw * (0.68 + fever * 0.22);
      _drawFourPointStar(g, sx, sy, r * 1.25, r * 0.85, 0, 0.14);
    }

    // 6. Gentle gravitational halo under active bobbers resting in the star-river
    if (Array.isArray(bobbers) && bobbers.length > 0) {
      for (let i = 0; i < bobbers.length; i++) {
        const b = bobbers[i];
        if (!b || b.phase === 'idle') continue;
        const bx = b.xNorm != null ? b.xNorm * W : (b.x <= 1.05 ? b.x * W : b.x);
        const by = b.yNorm != null ? b.yNorm * H : (b.y <= 1.05 ? b.y * H : b.y);
        if (!Number.isFinite(bx) || !Number.isFinite(by) || by < waterTop - 10) continue;

        const bp = (t * 0.9 + i * 0.37) % 1;
        const brx = (16 + bp * 34) * sc;
        const bry = brx * 0.32;
        g.strokeStyle = b.phase === 'biting' ? '#ff9ee2' : '#9eeeff';
        g.lineWidth = Math.max(0.8, 1.8 * (1 - bp));
        g.globalAlpha = (1 - bp) * (b.phase === 'biting' ? 0.72 : 0.44);
        g.beginPath();
        g.ellipse(bx, by + 2, brx, bry, 0, 0, TAU);
        g.stroke();
      }
    }

    g.restore(); // end additive

    // 7. Custom Prismatic Gravitational Shockwave Rings (from onSplash & onPointerClick)
    _drawGravRings(g, t);

    g.restore(); // end star-river clip
    g.restore();
  }

  function _drawGravRings(g, t) {
    if (!gravRings.length) return;
    g.save();
    for (let i = 0; i < gravRings.length; i++) {
      const r = gravRings[i];
      if (r.t <= 0) continue;
      const k = clamp(r.t / r.dur, 0, 1);
      const exp = 0.22 + easeOutCubic(k) * 0.96;
      const fade = (1 - easeInCubic(clamp((k - 0.22) / 0.78, 0, 1))) * clamp(k * 10, 0, 1);
      if (fade <= 0.01) continue;

      const curRx = r.rx * exp;
      const curRy = r.ry * exp;
      const lw = Math.max(0.7, 3.0 * (1 - k * 0.65));

      // Impact center gravitational flash
      if (k < 0.32) {
        const cf = 1 - k / 0.32;
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.translate(r.x, r.y);
        g.scale(1, Math.max(0.22, curRy / Math.max(1, curRx)));
        const cg = g.createRadialGradient(0, 0, 0, 0, 0, curRx * 0.9);
        cg.addColorStop(0, '#ffffff');
        cg.addColorStop(0.35, r.primary);
        cg.addColorStop(0.75, r.secondary);
        cg.addColorStop(1, 'rgba(0,0,0,0)');
        g.globalAlpha = 0.55 * cf;
        g.fillStyle = cg;
        g.beginPath();
        g.arc(0, 0, curRx * 0.9, 0, TAU);
        g.fill();
        g.restore();
      }

      // Prismatic chromatic split ellipses (cyan outer, violet mid, gold inner lensing ring)
      g.save();
      g.globalCompositeOperation = 'lighter';
      if (r.prismatic) {
        g.strokeStyle = r.secondary;
        g.lineWidth = lw * 1.1;
        g.globalAlpha = fade * 0.68;
        g.beginPath();
        g.ellipse(r.x, r.y, curRx * 1.07, curRy * 1.07, 0, 0, TAU);
        g.stroke();
      }

      // Primary luminous nebula-violet gravitational ring
      g.strokeStyle = r.primary;
      g.lineWidth = lw * 1.45;
      g.globalAlpha = fade * 0.85;
      g.beginPath();
      g.ellipse(r.x, r.y, curRx, curRy, 0, 0, TAU);
      g.stroke();

      // Rotating opposing champagne-gold orbital light arcs along the shockwave rim
      const a0 = r.rot + r.spin * r.t;
      g.strokeStyle = r.gold;
      g.lineWidth = lw * 0.95;
      g.globalAlpha = fade * 0.95;
      g.beginPath();
      g.ellipse(r.x, r.y, curRx * 0.94, curRy * 0.94, 0, a0, a0 + 1.15);
      g.stroke();
      g.beginPath();
      g.ellipse(r.x, r.y, curRx * 0.94, curRy * 0.94, 0, a0 + Math.PI, a0 + Math.PI + 1.15);
      g.stroke();

      // Tiny orbital diamond glint chasing the leading arc tip
      const gx = r.x + Math.cos(a0 + 1.15) * curRx * 0.94;
      const gy = r.y + Math.sin(a0 + 1.15) * curRy * 0.94;
      g.fillStyle = '#ffffff';
      g.globalAlpha = fade * 0.92;
      _drawFourPointStar(g, gx, gy, 5.2 * (1 - k * 0.4), 5.2 * (1 - k * 0.4), t * 3, 0.14);

      g.restore();

      // Subtle anime broken-arc surface specular ripple using engine primitive
      drawAnimeRipple(g, r.x, r.y, r.rx * 0.78, r.ry * 0.78, k, {
        color: r.gold,
        accent: r.primary,
        lw: 1.8,
        doubleRing: false,
      });
    }
    g.restore();
  }

  function _drawBalconyGlow(g, W, H, t) {
    const fever = feverBlend;
    g.save();
    g.globalCompositeOperation = 'lighter';

    // 1. Subtle violet-cyan reflection sweeping along the orbital balcony's curved glass handrail
    // Exact glass panel coordinates on spot5_cosmos.webp:
    // Top rail: (0.0, 0.553) -> (0.194, 0.557) -> (0.354, 0.568)
    // Deck base: (0.0, 0.606) -> (0.194, 0.609) -> (0.356, 0.614)
    g.save();
    g.beginPath();
    g.moveTo(0, H * 0.553);
    g.quadraticCurveTo(W * 0.21, H * 0.556, W * 0.356, H * 0.568);
    g.lineTo(W * 0.358, H * 0.614);
    g.quadraticCurveTo(W * 0.21, H * 0.609, 0, H * 0.606);
    g.closePath();
    g.clip();

    // Sweeping silky diagonal energy sheen across glass panels
    const sweepU = ((t * 0.19) % 1.6) - 0.3;
    const sx = sweepU * W * 0.38;
    const glassGrad = g.createLinearGradient(sx - 55, H * 0.54, sx + 55, H * 0.62);
    glassGrad.addColorStop(0, 'rgba(130, 232, 255, 0)');
    glassGrad.addColorStop(0.38, `rgba(184, 152, 255, ${0.14 + fever * 0.08})`);
    glassGrad.addColorStop(0.55, `rgba(146, 242, 255, ${0.18 + fever * 0.10})`);
    glassGrad.addColorStop(1, 'rgba(130, 232, 255, 0)');
    g.fillStyle = glassGrad;
    g.fillRect(0, H * 0.54, W * 0.37, H * 0.085);

    // Soft lavender bottom glass-edge internal bounce reflection
    const baseEdgeGrad = g.createLinearGradient(0, H * 0.59, 0, H * 0.616);
    baseEdgeGrad.addColorStop(0, 'rgba(165, 130, 255, 0)');
    baseEdgeGrad.addColorStop(1, `rgba(182, 146, 255, ${0.16 + 0.06 * Math.sin(t * 2.1) + fever * 0.08})`);
    g.fillStyle = baseEdgeGrad;
    g.fillRect(0, H * 0.588, W * 0.365, H * 0.032);
    g.restore();

    // Delicate top handrail metallic specular highlight + travelling glint bead
    const railPulse = 0.22 + 0.10 * Math.sin(t * 1.8) + fever * 0.12;
    g.strokeStyle = `rgba(196, 238, 255, ${railPulse})`;
    g.lineWidth = 1.6;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(0, H * 0.554);
    g.quadraticCurveTo(W * 0.21, H * 0.557, W * 0.355, H * 0.569);
    g.stroke();

    const glintU = (t * 0.16) % 1;
    const gpt = _quadPoint(0, H * 0.554, W * 0.21, H * 0.557, W * 0.355, H * 0.569, glintU);
    const gEnv = Math.sin(glintU * Math.PI);
    g.fillStyle = '#e8fbff';
    g.globalAlpha = 0.78 * gEnv;
    _drawFourPointStar(g, gpt.x, gpt.y, 7.5 * gEnv, 3.8 * gEnv, 0.05, 0.16);

    // 2. Under-thrusters & glowing violet-cyan deck energy strips (strictly below deck y >= 0.642)
    const strips = [
      { x0: 0.012, x1: 0.128, y0: 0.654, y1: 0.651, ph: 0.0 },
      { x0: 0.165, x1: 0.214, y0: 0.650, y1: 0.649, ph: 1.2 },
      { x0: 0.242, x1: 0.285, y0: 0.648, y1: 0.647, ph: 2.4 },
      { x0: 0.302, x1: 0.340, y0: 0.646, y1: 0.645, ph: 3.6 },
    ];
    for (let i = 0; i < strips.length; i++) {
      const s = strips[i];
      const pulse = 0.62 + 0.38 * Math.sin(t * 2.8 + s.ph) + fever * 0.35;
      const sx0 = s.x0 * W, sy0 = s.y0 * H;
      const sx1 = s.x1 * W, sy1 = s.y1 * H;
      const mx = (sx0 + sx1) * 0.5;
      const my = (sy0 + sy1) * 0.5;
      const span = Math.hypot(sx1 - sx0, sy1 - sy0);

      // Soft downward-breathing anti-gravity thruster bloom beneath each energy slit
      g.save();
      g.translate(mx, my + 2);
      g.scale(1, 0.34);
      const tg = g.createRadialGradient(0, 0, 0, 0, 0, span * 0.72);
      tg.addColorStop(0, `rgba(176, 240, 255, ${0.42 * pulse})`);
      tg.addColorStop(0.42, `rgba(157, 123, 255, ${0.32 * pulse})`);
      tg.addColorStop(1, 'rgba(110, 65, 255, 0)');
      g.globalAlpha = 1;
      g.fillStyle = tg;
      g.beginPath();
      g.arc(0, 0, span * 0.72, 0, TAU);
      g.fill();
      g.restore();

      // Crisp incandescent core vent strip
      g.strokeStyle = '#d6f7ff';
      g.lineWidth = 2.0;
      g.globalAlpha = clamp(0.55 * pulse, 0, 0.95);
      g.beginPath();
      g.moveTo(sx0, sy0);
      g.lineTo(sx1, sy1);
      g.stroke();

      // Faint anti-gravity ion vapor drifting downward beneath balcony nose
      const wispU = (t * 0.45 + i * 0.27) % 1;
      const wy = my + 3 + wispU * 18;
      const wEnv = Math.sin(wispU * Math.PI);
      g.fillStyle = i % 2 === 0 ? '#a985ff' : '#7aefff';
      g.globalAlpha = 0.22 * wEnv * pulse;
      g.beginPath();
      g.ellipse(mx + Math.sin(t * 2 + i) * 3, wy, span * (0.28 + wispU * 0.16), 2.4, 0, 0, TAU);
      g.fill();
    }

    g.restore();
  }

  function _drawZeroGForegroundMotes(g, W, H, t) {
    const fever = feverBlend;
    const sc = clamp(W / 960, 0.75, 1.3);

    g.save();
    g.globalCompositeOperation = 'lighter';

    for (let i = 0; i < zeroGMotes.length; i++) {
      const m = zeroGMotes[i];
      const mx = m.x * W;
      const my = m.y * H;
      const tw = 0.42 + 0.58 * Math.sin(t * m.twinkleSpd + m.ph);
      const boost = 1 + m.orbitGlow * 0.75 + fever * 0.28;
      const sz = m.size * sc * (0.72 + tw * 0.4) * (1 + m.orbitGlow * 0.32);

      // Gossamer orbital motion streak when gently curving around cursor
      if (m.orbitGlow > 0.08) {
        const vxPx = m.vx * W;
        const vyPx = m.vy * H;
        const spd = Math.hypot(vxPx, vyPx);
        if (spd > 14) {
          const tailLen = Math.min(28, spd * 0.16) * m.orbitGlow;
          const tx = mx - (vxPx / spd) * tailLen;
          const ty = my - (vyPx / spd) * tailLen;
          const tg = g.createLinearGradient(tx, ty, mx, my);
          tg.addColorStop(0, 'rgba(0,0,0,0)');
          tg.addColorStop(1, m.halo);
          g.strokeStyle = tg;
          g.lineWidth = Math.max(1.1, sz * 0.42);
          g.lineCap = 'round';
          g.globalAlpha = 0.65 * m.orbitGlow;
          g.beginPath();
          g.moveTo(tx, ty);
          g.lineTo(mx, my);
          g.stroke();
        }
      }

      // Soft starlight halo
      const haloR = sz * 2.6;
      const rg = g.createRadialGradient(mx, my, 0, mx, my, haloR);
      rg.addColorStop(0, m.core);
      rg.addColorStop(0.4, m.halo);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = clamp(0.46 * tw * boost, 0, 0.92);
      g.fillStyle = rg;
      g.beginPath();
      g.arc(mx, my, haloR, 0, TAU);
      g.fill();

      // Crisp 4-point zero-G diamond star mote
      g.fillStyle = m.core;
      g.globalAlpha = clamp(0.84 * tw * boost, 0, 1);
      _drawFourPointStar(g, mx, my, sz, sz * 1.18, m.ph + t * 0.55 * m.spinDir, 0.18);
    }

    g.restore();
  }

  function _drawForegroundImpacts(g, t) {
    // 1. Luminous additive cosmic stardust mist puffs
    if (nebulaMist.length) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < nebulaMist.length; i++) {
        const m = nebulaMist[i];
        const k = clamp(m.t / m.dur, 0, 1);
        const env = Math.sin(k * Math.PI);
        const grow = 0.65 + easeOutCubic(k) * 0.85;
        const rx = m.rx * grow;
        const ry = m.ry * grow;
        g.save();
        g.translate(m.x, m.y);
        g.scale(1, Math.max(0.25, ry / Math.max(1, rx)));
        const mg = g.createRadialGradient(0, 0, 0, 0, 0, rx);
        mg.addColorStop(0, '#ffffff');
        mg.addColorStop(0.35, m.col);
        mg.addColorStop(1, 'rgba(0,0,0,0)');
        g.globalAlpha = 0.34 * env;
        g.fillStyle = mg;
        g.beginPath();
        g.arc(0, 0, rx, 0, TAU);
        g.fill();
        g.restore();
      }
      g.restore();
    }

    // 2. Swirling galaxy stardust bursts (on click & splash)
    if (swirlDust.length) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < swirlDust.length; i++) {
        const d = swirlDust[i];
        const k = clamp(d.t / d.dur, 0, 1);
        const env = Math.sin(k * Math.PI);
        const rad = lerp(d.r0, d.r1, easeOutCubic(k));
        const ang = d.ang + d.vAng * d.t * (1 - k * 0.35);
        const px = d.cx + Math.cos(ang) * rad;
        const py = d.cy + Math.sin(ang) * rad * d.persp + d.lift * easeOutCubic(k);
        const sz = d.size * (0.45 + env * 0.75);

        g.fillStyle = d.col;
        g.globalAlpha = env * 0.92;
        _drawFourPointStar(g, px, py, sz, sz * 1.15, ang, 0.16);
      }
      g.restore();
    }

    // 3. Spinning cel-shaded zero-G faceted star crystals (with crisp indigo ink outlines!)
    if (starCrystals.length) {
      g.save();
      g.lineJoin = 'round';
      for (let i = 0; i < starCrystals.length; i++) {
        const c = starCrystals[i];
        const k = clamp(c.t / c.dur, 0, 1);
        const pop = k < 0.15 ? easeOutBack(k / 0.15) : 1;
        const die = k > 0.68 ? 1 - easeInCubic((k - 0.68) / 0.32) : 1;
        const sz = c.size * pop * die;
        if (sz < 0.7) continue;

        const spinScaleX = 0.45 + 0.55 * Math.abs(Math.cos(c.t * 4.5 + c.ph));

        g.save();
        g.translate(c.x, c.y);
        g.rotate(c.rot);
        g.globalAlpha = die;

        // Soft outer crystal aura
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = die * 0.42;
        g.fillStyle = c.fill;
        _drawFourPointStar(g, 0, 0, sz * 1.9, sz * 1.9, 0, 0.2);
        g.restore();

        // Faceted cel-shaded octahedron diamond silhouette
        const w = sz * 0.85 * spinScaleX;
        const h = sz * 1.42;
        g.beginPath();
        g.moveTo(0, -h);
        g.lineTo(w, 0);
        g.lineTo(0, h);
        g.lineTo(-w, 0);
        g.closePath();

        // Shadow half
        g.fillStyle = c.shade;
        g.fill();

        // Lit left-upper crystal facet
        g.beginPath();
        g.moveTo(0, -h);
        g.lineTo(w * 0.18, 0);
        g.lineTo(0, h);
        g.lineTo(-w, 0);
        g.closePath();
        g.fillStyle = c.fill;
        g.fill();

        // Crisp indigo anime ink outline + internal ridge line
        g.beginPath();
        g.moveTo(0, -h);
        g.lineTo(w, 0);
        g.lineTo(0, h);
        g.lineTo(-w, 0);
        g.closePath();
        g.strokeStyle = INK;
        g.lineWidth = Math.max(1.0, sz * 0.22);
        g.stroke();

        g.beginPath();
        g.moveTo(0, -h);
        g.lineTo(w * 0.18, 0);
        g.lineTo(0, h);
        g.lineWidth = Math.max(0.7, sz * 0.12);
        g.stroke();

        // Specular glint on top crystal face
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.moveTo(-w * 0.28, -h * 0.36);
        g.lineTo(0, -h * 0.72);
        g.lineTo(w * 0.08, -h * 0.15);
        g.closePath();
        g.fill();

        g.restore();
      }
      g.restore();
    }
  }

  // ── Public Spot Renderer Interface ──────────────────────────────────────

  return {
    id: 'spot5',
    dockX: DOCK_X,
    dockY: DOCK_Y,
    waterY: WATER_Y,
    splashPalette: { color: '#9d7bff', foamColor: '#fff4c8' },

    update(rawDt, ctx = {}) {
      const dt = clamp(Number(rawDt) || 0, 0, 0.06);
      elapsed += dt;
      if (ctx.W > 0) lastW = ctx.W;
      if (ctx.H > 0) lastH = ctx.H;

      const targetFever = ctx.feverActive ? 1 : 0;
      feverBlend = lerp(feverBlend, targetFever, Math.min(1, dt * 3.5));
      if (heroFlarePulse > 0) heroFlarePulse = Math.max(0, heroFlarePulse - dt * 1.4);

      const ptr = _resolvePointer(ctx.pointer, lastW, lastH);

      // 1. Periodic dramatic anime shooting stars (every 4–7s, faster during Fever)
      nextMeteorTimer -= dt;
      if (nextMeteorTimer <= 0) {
        spawnShootingStar({ celebratory: false, brightScale: 1 + feverBlend * 0.18 });
        nextMeteorTimer = ctx.feverActive ? _rnd(2.2, 3.8) : _rnd(4.0, 7.0);
      }

      // 2. Step shooting stars & shed trailing sparkle glints
      let wIdx = 0;
      for (let i = 0; i < shootingStars.length; i++) {
        const m = shootingStars[i];
        m.t += dt;
        if (m.t > 0 && m.t < m.dur) {
          const k = clamp(m.t / m.dur, 0, 1);
          const headU = easeOutCubic(clamp(k / 0.86, 0, 1));
          m.sparkTimer -= dt;
          if (m.sparkTimer <= 0 && k < 0.84) {
            const pt = _quadPoint(m.x0, m.y0, m.cx, m.cy, m.x1, m.y1, headU);
            spawnTrailGlint(
              pt.x + _rnd(-0.006, 0.006),
              pt.y + _rnd(-0.006, 0.006),
              Math.random() > 0.45 ? '#fff6d4' : m.ionCol,
              _rnd(2.4, m.celebratory ? 5.6 : 4.2),
              _rnd(0.35, 0.68)
            );
            m.sparkTimer = m.celebratory ? 0.032 : 0.052;
          }
          // Miniature sparkle burst as comet disintegrates
          if (!m.burstDone && k >= 0.78) {
            m.burstDone = true;
            const endPt = _quadPoint(m.x0, m.y0, m.cx, m.cy, m.x1, m.y1, headU);
            const burstN = m.celebratory ? 8 : 4;
            for (let b = 0; b < burstN; b++) {
              spawnTrailGlint(
                endPt.x + _rnd(-0.014, 0.014),
                endPt.y + _rnd(-0.014, 0.014),
                b % 2 === 0 ? '#fff6cc' : '#d5b2ff',
                _rnd(3.0, 5.4),
                _rnd(0.38, 0.65)
              );
            }
          }
        }
        if (m.t < m.dur) shootingStars[wIdx++] = m;
      }
      shootingStars.length = wIdx;

      // 3. Step meteor trail glints
      wIdx = 0;
      for (let i = 0; i < trailGlints.length; i++) {
        const gl = trailGlints[i];
        gl.t += dt;
        gl.x += gl.vx * dt;
        gl.y += gl.vy * dt;
        if (gl.t < gl.dur) trailGlints[wIdx++] = gl;
      }
      trailGlints.length = wIdx;

      // 4. Advance planetary ring-ice sparkles
      for (let i = 0; i < ringSparkles.length; i++) {
        ringSparkles[i].u = (ringSparkles[i].u + ringSparkles[i].speed * (1 + feverBlend * 0.4) * dt) % 1;
      }

      // 5. Gently rotate & react micro-asteroids to nearby cursor
      for (let i = 0; i < asteroids.length; i++) {
        const a = asteroids[i];
        a.rot += a.vrot * dt;
        let targetOx = 0;
        let targetOy = 0;
        if (ptr) {
          const ax = a.x * lastW;
          const ay = a.y * lastH;
          const dx = ax - ptr.x;
          const dy = ay - ptr.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 1 && dist < 130) {
            const push = (1 - dist / 130) * 9;
            targetOx = (dx / dist) * push;
            targetOy = (dy / dist) * push;
          }
        }
        a.ox = lerp(a.ox, targetOx, Math.min(1, dt * 4));
        a.oy = lerp(a.oy, targetOy, Math.min(1, dt * 4));
      }

      // 6. Step interactive foreground zero-G stardust motes with smooth cursor gravitational orbits!
      const invW = 1 / Math.max(1, lastW);
      const invH = 1 / Math.max(1, lastH);
      for (let i = 0; i < zeroGMotes.length; i++) {
        const m = zeroGMotes[i];
        let orbitIntensity = 0;

        if (ptr) {
          const mx = m.x * lastW;
          const my = m.y * lastH;
          const dx = ptr.x - mx;
          const dy = ptr.y - my;
          const dist = Math.hypot(dx, dy);
          const influenceR = 195;
          if (dist > 1 && dist < influenceR) {
            const falloff = 1 - dist / influenceR;
            const smooth = falloff * falloff;
            orbitIntensity = clamp(smooth * 1.4, 0, 1);

            const ux = dx / dist;
            const uy = dy / dist;
            // Radial restoring force toward the mote's natural orbital ring radius (prevents clumping)
            const radialErr = (dist - m.orbitR) / influenceR;
            const radialAcc = radialErr * 155 * smooth;
            // Perpendicular tangential velocity curves motes gracefully into smooth orbits
            const tx = -uy * m.spinDir;
            const ty = ux * m.spinDir;
            const swirlAcc = 135 * smooth;

            m.vx += (ux * radialAcc + tx * swirlAcc) * invW * dt;
            m.vy += (uy * radialAcc + ty * swirlAcc) * invH * dt;
          }
        }

        // Gently relax velocity back toward serene ambient zero-G drift
        const relax = Math.min(1, dt * (orbitIntensity > 0.05 ? 1.1 : 1.9));
        m.vx = lerp(m.vx, m.baseVx + Math.sin(elapsed * 0.45 + m.ph) * 0.005, relax);
        m.vy = lerp(m.vy, m.baseVy + Math.cos(elapsed * 0.38 + m.ph) * 0.004, relax);
        m.orbitGlow = lerp(m.orbitGlow, orbitIntensity, Math.min(1, dt * 6));

        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.x < -0.02) m.x += 1.04;
        else if (m.x > 1.02) m.x -= 1.04;
        if (m.y < -0.02) m.y += 1.04;
        else if (m.y > 1.02) m.y -= 1.04;
      }

      // 7. Step gravitational shockwave rings
      wIdx = 0;
      for (let i = 0; i < gravRings.length; i++) {
        const r = gravRings[i];
        r.t += dt;
        if (r.t < r.dur) gravRings[wIdx++] = r;
      }
      gravRings.length = wIdx;

      // 8. Step zero-G spinning star crystals (gentle microgravity buoyancy!)
      wIdx = 0;
      for (let i = 0; i < starCrystals.length; i++) {
        const c = starCrystals[i];
        c.t += dt;
        const drag = Math.pow(0.955, dt * 60);
        c.vx *= drag;
        c.vy = c.vy * drag + 16 * dt; // ultra-light microgravity drift
        c.x += c.vx * dt;
        c.y += c.vy * dt + Math.sin(c.t * 4 + c.ph) * 8 * dt;
        c.rot += c.vrot * dt;
        if (c.t < c.dur) starCrystals[wIdx++] = c;
      }
      starCrystals.length = wIdx;

      // 9. Step swirling stardust burst particles
      wIdx = 0;
      for (let i = 0; i < swirlDust.length; i++) {
        const d = swirlDust[i];
        d.t += dt;
        if (d.t < d.dur) swirlDust[wIdx++] = d;
      }
      swirlDust.length = wIdx;

      // 10. Step luminous nebula mist plumes
      wIdx = 0;
      for (let i = 0; i < nebulaMist.length; i++) {
        const m = nebulaMist[i];
        m.t += dt;
        const drag = Math.pow(0.96, dt * 60);
        m.vx *= drag;
        m.vy *= drag;
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.t < m.dur) nebulaMist[wIdx++] = m;
      }
      nebulaMist.length = wIdx;
    },

    drawBack(g, W, H, ctx = {}) {
      if (!(W > 0 && H > 0)) return;
      lastW = W;
      lastH = H;
      const t = Number.isFinite(ctx.t) ? ctx.t : elapsed;

      g.save();
      _drawSkyAndHeroStars(g, W, H, t);
      _drawPlanetaryRingAuroras(g, W, H, t);
      _drawShootingStars(g, W, H, t);
      _drawAsteroids(g, W, H, t);
      _drawCosmicStarRiver(g, W, H, t, ctx.activeBaits, ctx.bobbers);
      g.restore();
    },

    drawFront(g, W, H, ctx = {}) {
      if (!(W > 0 && H > 0)) return;
      lastW = W;
      lastH = H;
      const t = Number.isFinite(ctx.t) ? ctx.t : elapsed;

      g.save();
      _drawBalconyGlow(g, W, H, t);
      _drawForegroundImpacts(g, t);
      _drawZeroGForegroundMotes(g, W, H, t);
      g.restore();
    },

    onSplash(x, y, tier = 1, vfx = null) {
      const pos = _resolveXY(x, y, lastW, lastH);
      const tLvl = clamp(Math.round(Number(tier) || 1), 1, 6);
      const sc = 0.88 + tLvl * 0.2;

      // Luminous nebula-violet gravitational shockwave ripple (layered on higher tiers)
      spawnGravRing(pos.x, pos.y + 2, {
        rx: 52 * sc,
        ry: 17 * sc,
        dur: 0.92 + tLvl * 0.08,
        prismatic: true,
        primary: '#9d7bff',
        secondary: '#6cf0ff',
        gold: '#fff4c8',
      });
      if (tLvl >= 2) {
        spawnGravRing(pos.x, pos.y + 2, {
          rx: 74 * sc,
          ry: 24 * sc,
          dur: 1.08 + tLvl * 0.08,
          prismatic: true,
          primary: '#e29eff',
          secondary: '#9d7bff',
          gold: '#fff4c8',
          delay: 0.1,
        });
      }

      // Spinning zero-G star crystals & luminous stardust mist
      spawnZeroGCrystals(pos.x, pos.y - 4, Math.min(16, 5 + tLvl * 2), {
        speed: 88 + tLvl * 16,
        upBias: -48,
        scale: 0.92 + tLvl * 0.1,
      });
      spawnSwirlBurst(pos.x, pos.y, Math.min(20, 8 + tLvl * 2), {
        radius: 44 * sc,
        perspective: 0.36,
      });
      spawnNebulaMist(pos.x, pos.y - 4, Math.min(6, 2 + tLvl), sc);

      if (vfx) {
        if (typeof vfx.spawnRipple === 'function') {
          vfx.spawnRipple(pos.x, pos.y + 2, {
            rx: 46 * sc,
            ry: 15 * sc,
            dur: 0.92,
            color: '#fff4c8',
            accent: '#9d7bff',
            lw: 2.5,
            doubleRing: true,
          });
        }
        if (typeof vfx.spawnKira === 'function') {
          vfx.spawnKira(pos.x, pos.y - 10, {
            count: Math.min(7, 2 + tLvl),
            radius: 9 + tLvl * 2,
            color: '#fff4c8',
            accent: '#9d7bff',
            spread: 24 * sc,
            life: 0.68,
          });
        }
        if (typeof vfx.spawnParticles === 'function') {
          vfx.spawnParticles(pos.x, pos.y - 6, {
            count: Math.min(14, 5 + tLvl * 2),
            kind: 'spark',
            color: '#fff4c8',
            accent: '#9d7bff',
            speed: 145 * Math.sqrt(sc),
            spread: Math.PI * 1.15,
            dir: -Math.PI * 0.5,
            grav: 24,
            drag: 0.955,
            size: 3.6,
            life: 0.68,
          });
        }
      }
    },

    onCatch(catchObj, x, y, vfx = null) {
      const pos = _resolveXY(x, y, lastW, lastH);
      const tier = catchObj?.species?.tier ?? catchObj?.tier ?? 1;

      if (tier >= 2) {
        // Celebratory shooting star(s) across the upper sky!
        const meteorCount = tier >= 5 ? 3 : tier >= 4 ? 2 : 1;
        for (let i = 0; i < meteorCount; i++) {
          spawnShootingStar({
            celebratory: true,
            delay: i * 0.22,
            brightScale: 1.12 + Math.min(0.45, (tier - 2) * 0.14),
          });
        }
        heroFlarePulse = Math.max(heroFlarePulse, tier >= 4 ? 1.0 : 0.65);

        // Scatter abundant golden star glints & zero-G golden star crystals
        spawnZeroGCrystals(pos.x, pos.y - 12, Math.min(18, 6 + tier * 2), {
          speed: 105 + tier * 16,
          upBias: -68,
          scale: 0.95 + tier * 0.1,
          goldBias: true,
        });
        spawnSwirlBurst(pos.x, pos.y - 8, Math.min(22, 10 + tier * 2), {
          radius: 56 + tier * 12,
          colorA: '#fff4c8',
          colorB: '#ffd866',
          colorC: '#c8a6ff',
          perspective: 0.55,
        });

        if (vfx) {
          if (typeof vfx.spawnKira === 'function') {
            vfx.spawnKira(pos.x, pos.y - 18, {
              count: Math.min(10, 4 + tier),
              radius: 11 + tier * 2,
              color: '#fff7d4',
              accent: '#ffd24d',
              spread: 34 + tier * 10,
              life: 0.8,
            });
          }
          if (typeof vfx.spawnParticles === 'function') {
            vfx.spawnParticles(pos.x, pos.y - 12, {
              count: Math.min(18, 6 + tier * 3),
              kind: 'star',
              color: '#fff4c8',
              accent: '#f5b842',
              speed: 140 + tier * 22,
              spread: Math.PI * 1.35,
              dir: -Math.PI * 0.5,
              grav: 42,
              drag: 0.96,
              size: 4.8 + tier * 0.4,
              life: 0.95,
            });
          }
        }
      } else {
        // Gentle golden micro-glint scatter on common catch
        spawnZeroGCrystals(pos.x, pos.y - 8, 3, { speed: 70, upBias: -35, scale: 0.8, goldBias: true });
        if (vfx && typeof vfx.spawnKira === 'function') {
          vfx.spawnKira(pos.x, pos.y - 12, {
            count: 2,
            radius: 8,
            color: '#fff4c8',
            accent: '#b69cff',
            spread: 20,
            life: 0.55,
          });
        }
      }
    },

    onPointerClick(nx, ny, W, H, vfx = null) {
      if (W > 0) lastW = W;
      if (H > 0) lastH = H;
      const px = clamp(Number(nx) || 0, 0, 1) * lastW;
      const py = clamp(Number(ny) || 0, 0, 1) * lastH;

      // Impart a gentle orbital swirl impulse to nearby zero-G stardust motes
      const invW = 1 / Math.max(1, lastW);
      const invH = 1 / Math.max(1, lastH);
      for (let i = 0; i < zeroGMotes.length; i++) {
        const m = zeroGMotes[i];
        const dx = m.x * lastW - px;
        const dy = m.y * lastH - py;
        const dist = Math.hypot(dx, dy);
        if (dist > 1 && dist < 170) {
          const f = (1 - dist / 170) * 95;
          const ux = dx / dist;
          const uy = dy / dist;
          m.vx += (ux * 0.55 - uy * 0.85 * m.spinDir) * f * invW;
          m.vy += (uy * 0.55 + ux * 0.85 * m.spinDir) * f * invH;
          m.orbitGlow = Math.max(m.orbitGlow, 0.85);
        }
      }

      if (ny >= WATER_Y - 0.03) {
        // Star-river click: expanding prismatic gravitational ring + swirling stardust burst!
        const ryRiver = Math.max(WATER_Y * lastH + 6, py);
        spawnGravRing(px, ryRiver, {
          rx: 70,
          ry: 22,
          dur: 1.05,
          prismatic: true,
          primary: '#9d7bff',
          secondary: '#62f2ff',
          gold: '#fff4c8',
        });
        spawnGravRing(px, ryRiver, {
          rx: 46,
          ry: 15,
          dur: 0.82,
          prismatic: true,
          primary: '#f0a6ff',
          secondary: '#fff4c8',
          gold: '#7ef3ff',
          delay: 0.07,
        });
        spawnSwirlBurst(px, ryRiver, 18, {
          radius: 62,
          colorA: '#fff4c8',
          colorB: '#b78aff',
          colorC: '#6cf0ff',
          perspective: 0.36,
        });
        spawnZeroGCrystals(px, ryRiver - 2, 5, { speed: 82, upBias: -42, scale: 0.88 });
        spawnNebulaMist(px, ryRiver, 3, 0.88);

        if (vfx) {
          if (typeof vfx.spawnRipple === 'function') {
            vfx.spawnRipple(px, ryRiver, {
              rx: 58,
              ry: 18,
              dur: 0.95,
              color: '#fff4c8',
              accent: '#7ceeff',
              lw: 2.4,
              doubleRing: true,
            });
          }
          if (typeof vfx.spawnKira === 'function') {
            vfx.spawnKira(px, ryRiver - 4, {
              count: 4,
              radius: 10,
              color: '#fff4c8',
              accent: '#b78aff',
              spread: 26,
              life: 0.62,
            });
          }
          if (typeof vfx.spawnParticles === 'function') {
            vfx.spawnParticles(px, ryRiver, {
              count: 10,
              kind: 'spark',
              color: '#fff4c8',
              accent: '#9d7bff',
              speed: 135,
              spread: TAU,
              dir: 0,
              grav: 10,
              drag: 0.94,
              size: 3.4,
              life: 0.62,
            });
          }
        }
      } else {
        // Sky click: delicate celestial starlight swirl (and clicking near the supernova fires a comet!)
        spawnSwirlBurst(px, py, 10, {
          radius: 38,
          colorA: '#fff4c8',
          colorB: '#c8a6ff',
          colorC: '#8ef2ff',
          perspective: 0.85,
        });
        if (Math.hypot(nx - HERO_STAR_X, ny - HERO_STAR_Y) < 0.095) {
          heroFlarePulse = 1.0;
          spawnShootingStar({ celebratory: true, brightScale: 1.15 });
        }
        if (vfx && typeof vfx.spawnKira === 'function') {
          vfx.spawnKira(px, py, {
            count: 3,
            radius: 9,
            color: '#fff4c8',
            accent: '#8ef2ff',
            spread: 20,
            life: 0.55,
          });
        }
      }
    },
  };
}

export default createSpotRenderer;
