// Spot 3: 深海热泉与沉船墓场 (Abyssal Vents & Shipwreck)
// Dedicated Makoto Shinkai / anime Canvas 2D living environment renderer.
// Pixel-aligned to assets/scenes/spot3_abyss.webp:
//   - Mossy wooden pier deck: y ≈ 0.596 (dockX: 0.23, dockY: 0.596)
//   - Glowing brass pier lantern: (0.115, 0.48)
//   - Hydrothermal vents & shipwreck silhouettes behind pier & mid-cavern
//   - Bioluminescent cyan coral/crystal clusters along rock shelf: y ≈ 0.62..0.70
//   - Abyssal turquoise cavern pool strictly below y = 0.715 (NEVER overlay water above 0.715)

import {
  TAU,
  clamp,
  lerp,
  easeOutCubic,
  easeInCubic,
  hash2,
  drawCelCloud,
  drawAnimeRipple,
  drawWaterCaustics,
} from '../vfxEngine.js';

const DOCK_X = 0.23;
const DOCK_Y = 0.596;
const WATER_Y = 0.715;

const LANTERN_X = 0.115;
const LANTERN_Y = 0.48;
const LANTERN_FLAME_Y = 0.466;

// Pixel-aligned hydrothermal vent fissures behind the pier & sunken galleon
const THERMAL_VENTS = [
  { x: 0.215, y: 0.415, driftX: 0.048, riseY: 0.39, baseR: 23, heat: 1.0, coolTop: false },
  { x: 0.340, y: 0.518, driftX: 0.018, riseY: 0.28, baseR: 16, heat: 0.86, coolTop: false },
  { x: 0.422, y: 0.582, driftX: -0.008, riseY: 0.15, baseR: 11, heat: 0.64, coolTop: false },
  { x: 0.906, y: 0.506, driftX: 0.010, riseY: 0.34, baseR: 15, heat: 0.62, coolTop: true },
];

// Pixel-aligned glowing bioluminescent cyan coral/crystal vents along mid-rock shelf
const CORAL_VENTS = [
  { x: 0.415, y: 0.678, r: 0.042, reflectX: 0.415, reflectStr: 0.46, phase: 0.4 },
  { x: 0.515, y: 0.642, r: 0.064, reflectX: 0.490, reflectStr: 0.96, phase: 1.7 },
  { x: 0.584, y: 0.666, r: 0.052, reflectX: 0.608, reflectStr: 0.78, phase: 3.1 },
  { x: 0.735, y: 0.628, r: 0.054, reflectX: 0.742, reflectStr: 0.86, phase: 4.5 },
  { x: 0.908, y: 0.692, r: 0.056, reflectX: 0.908, reflectStr: 0.92, phase: 5.6 },
];

// Volumetric cold-cyan skylight shafts descending from cavern roof across the sunken galleon
const SKYLIGHT_SHAFTS = [
  { topX: 0.495, angle: -0.13, topW: 0.052, botW: 0.115, str: 0.56, speed: 0.36, phase: 0.3 },
  { topX: 0.575, angle: -0.07, topW: 0.072, botW: 0.155, str: 0.88, speed: 0.28, phase: 1.8 },
  { topX: 0.655, angle: -0.02, topW: 0.064, botW: 0.140, str: 0.78, speed: 0.33, phase: 3.2 },
  { topX: 0.728, angle: 0.04, topW: 0.058, botW: 0.125, str: 0.68, speed: 0.41, phase: 4.6 },
  { topX: 0.792, angle: 0.09, topW: 0.045, botW: 0.095, str: 0.48, speed: 0.31, phase: 5.7 },
];

// Underwater fissure bubble origins strictly inside the abyssal pool (y > 0.715)
const POOL_VENT_X = [0.36, 0.488, 0.592, 0.725, 0.895];

const MAX_RIPPLES = 36;
const MAX_BLOOMS = 24;
const MAX_REACT_SPARKS = 64;
const MAX_REACT_BUBBLES = 48;

const rnd = (a, b) => a + Math.random() * (b - a);

function drawAnimeBubble(g, x, y, r, opts = {}) {
  if (!(r > 0.6)) return;
  const {
    alpha = 0.72,
    rimColor = '#7cf8f2',
    tintColor = 'rgba(130, 248, 245, 0.16)',
    bounceColor = 'rgba(195, 168, 255, 0.42)',
  } = opts;
  if (alpha <= 0.01) return;

  const baseAlpha = g.globalAlpha * alpha;
  g.save();
  g.globalAlpha = baseAlpha;

  // Translucent glassy body
  g.fillStyle = tintColor;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();

  // Subtle lower iridescent bounce crescent
  if (r >= 2.2) {
    g.strokeStyle = bounceColor;
    g.lineWidth = Math.max(0.7, r * 0.2);
    g.lineCap = 'round';
    g.beginPath();
    g.arc(x, y, r * 0.78, 0.28, 1.38);
    g.stroke();
  }

  // Luminous aqua outer rim
  g.strokeStyle = rimColor;
  g.lineWidth = Math.max(0.85, Math.min(1.8, r * 0.19));
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.stroke();

  // Iconic curved anime top-left white specular highlight bean + dot
  g.fillStyle = '#ffffff';
  g.globalAlpha = baseAlpha * 0.92;
  g.beginPath();
  g.ellipse(x - r * 0.34, y - r * 0.34, Math.max(0.55, r * 0.33), Math.max(0.35, r * 0.17), -0.78, 0, TAU);
  g.fill();

  if (r >= 2.8) {
    g.beginPath();
    g.arc(x - r * 0.08, y - r * 0.56, Math.max(0.4, r * 0.1), 0, TAU);
    g.fill();
  }

  g.restore();
}

function drawFourPointGlint(g, x, y, r, color, alpha = 0.85) {
  if (!(r > 0.6) || alpha <= 0.01) return;
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha *= alpha;
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x, y - r);
  g.quadraticCurveTo(x + r * 0.12, y - r * 0.12, x + r * 0.72, y);
  g.quadraticCurveTo(x + r * 0.12, y + r * 0.12, x, y + r);
  g.quadraticCurveTo(x - r * 0.12, y + r * 0.12, x - r * 0.72, y);
  g.quadraticCurveTo(x - r * 0.12, y - r * 0.12, x, y - r);
  g.closePath();
  g.fill();
  g.restore();
}

export function createSpotRenderer() {
  let time = 0;
  let lastW = 960;
  let lastH = 540;
  let feverBlend = 0;
  let ventFlare = 0;
  let lanternBoost = 0;
  let pointerHoverCd = 0;
  let lastPointer = null;

  // ── 1. Hydrothermal smoke puffs (pre-seeded smoothly across life) ──
  const smokePuffs = [];
  for (let vi = 0; vi < THERMAL_VENTS.length; vi++) {
    const count = vi === 0 ? 9 : vi === 1 ? 6 : vi === 3 ? 6 : 4;
    for (let i = 0; i < count; i++) {
      smokePuffs.push({
        ventIdx: vi,
        u: (i + Math.random() * 0.65) / count,
        speed: rnd(0.11, 0.17),
        swayAmp: rnd(0.008, 0.022),
        swayFreq: rnd(0.7, 1.35),
        phase: rnd(0, TAU),
        sizeMul: rnd(0.76, 1.24),
        lobes: 4 + (i % 3),
        seed: vi * 31 + i * 7.3 + 1.5,
      });
    }
  }

  // ── 2. Rising volcanic embers from thermal vents ──
  const thermalEmbers = Array.from({ length: 30 }, (_, i) => {
    const ventIdx = i < 12 ? 0 : i < 20 ? 1 : i < 25 ? 2 : 3;
    return {
      ventIdx,
      u: Math.random(),
      speed: rnd(0.16, 0.34),
      offsetX: rnd(-0.024, 0.024),
      swayAmp: rnd(0.008, 0.026),
      swayFreq: rnd(1.8, 3.8),
      phase: rnd(0, TAU),
      size: rnd(1.4, 3.3),
      hot: Math.random() > 0.38,
    };
  });

  // ── 3. Delicate translucent abyssal jellyfish (3 in deep blue cavern backdrop) ──
  const jellies = [
    {
      homeX: 0.465,
      homeY: 0.305,
      x: 0.465,
      y: 0.305,
      scale: 1.0,
      freq: 1.35,
      phase: 0.4,
      driftPhase: 0.9,
      rangeX: 0.045,
      rangeY: 0.055,
      bellHue: '#6ff6ff',
      rimHue: '#b9e8ff',
      coreHue: '#e2c4ff',
      tilt: -0.18,
    },
    {
      homeX: 0.785,
      homeY: 0.225,
      x: 0.785,
      y: 0.225,
      scale: 0.78,
      freq: 1.62,
      phase: 2.5,
      driftPhase: 2.7,
      rangeX: 0.050,
      rangeY: 0.048,
      bellHue: '#7efce8',
      rimHue: '#c8fff8',
      coreHue: '#ffc9ec',
      tilt: 0.14,
    },
    {
      homeX: 0.668,
      homeY: 0.395,
      x: 0.668,
      y: 0.395,
      scale: 0.66,
      freq: 1.85,
      phase: 4.3,
      driftPhase: 4.8,
      rangeX: 0.038,
      rangeY: 0.042,
      bellHue: '#5ce4ff',
      rimHue: '#b8f7ff',
      coreHue: '#9bf7ff',
      tilt: -0.10,
    },
  ];

  // ── 4. Mid-shelf coral vent bubbles (rising above glowing cyan coral clusters) ──
  const coralBubbles = Array.from({ length: 28 }, (_, i) => {
    const ci = i % CORAL_VENTS.length;
    const cv = CORAL_VENTS[ci];
    return {
      coralIdx: ci,
      x: cv.x + rnd(-0.022, 0.022),
      y: cv.y - rnd(0, 0.22),
      baseX: cv.x + rnd(-0.020, 0.020),
      vy: rnd(0.038, 0.082),
      r: rnd(1.5, 4.4),
      wobbleAmp: rnd(0.003, 0.009),
      wobbleFreq: rnd(2.2, 4.4),
      phase: rnd(0, TAU),
      maxRise: rnd(0.11, 0.24),
    };
  });

  // ── 5. Underwater pool vent bubble columns (breach & pop into drawAnimeRipple!) ──
  const poolBubbles = Array.from({ length: 24 }, (_, i) => {
    const vx = POOL_VENT_X[i % POOL_VENT_X.length];
    const targetY = rnd(WATER_Y + 0.022, 0.875);
    return {
      baseX: vx + rnd(-0.028, 0.028),
      x: vx,
      y: rnd(targetY, 1.02),
      targetY,
      vy: rnd(0.045, 0.095),
      r: rnd(1.6, 4.2),
      wobbleAmp: rnd(0.0025, 0.0075),
      wobbleFreq: rnd(2.6, 5.0),
      phase: rnd(0, TAU),
      ventIdx: i % POOL_VENT_X.length,
    };
  });

  // ── 6. Colossal shadowy abyssal silhouette (alternates whale / giant squid) ──
  const leviathan = {
    active: false,
    kind: 'whale', // 'whale' | 'squid'
    dir: 1,
    x: -0.25,
    y: 0.845,
    speed: 0.042,
    scale: 1.0,
    cooldown: 3.8, // first majestic sighting shortly after entering spot
    wakeCd: 0.5,
  };

  // ── 7. Lantern warm cozy dust motes (front layer around brass pier lantern) ──
  const lanternMotes = Array.from({ length: 24 }, () => {
    const ang = rnd(0, TAU);
    const dist = rnd(0.012, 0.145);
    return {
      x: LANTERN_X + Math.cos(ang) * dist,
      y: LANTERN_Y + Math.sin(ang) * dist * 1.15,
      vx: rnd(-0.008, 0.008),
      vy: rnd(-0.016, -0.003),
      size: rnd(1.1, 2.7),
      phase: rnd(0, TAU),
      twinkle: rnd(2.0, 4.5),
    };
  });

  // ── 8. Foreground slow-drifting bioluminescent marine snow & microscopic bubbles ──
  const marineSnow = Array.from({ length: 38 }, (_, i) => ({
    x: Math.random(),
    y: Math.random(),
    vx: rnd(-0.009, 0.012),
    vy: rnd(-0.010, 0.007),
    size: i < 8 ? rnd(2.4, 4.2) : rnd(0.9, 2.1),
    bokeh: i < 8,
    phase: rnd(0, TAU),
    twinkle: rnd(1.2, 3.0),
    tint: i % 3 === 0 ? '#b2fff9' : i % 3 === 1 ? '#5ef2ea' : '#9ed9ff',
  }));

  const fgMicroBubbles = Array.from({ length: 16 }, (_, i) => ({
    x: i < 5 ? rnd(0.76, 0.96) : rnd(0.18, 0.98),
    y: Math.random(),
    vy: rnd(0.022, 0.056),
    r: i < 4 ? rnd(3.2, 6.2) : rnd(1.3, 3.2),
    wobbleAmp: rnd(0.004, 0.011),
    wobbleFreq: rnd(1.4, 3.2),
    phase: rnd(0, TAU),
  }));

  // ── 9. Reactive pools (local ripples, underwater blooms, plankton sparks, splash bubbles) ──
  const ripples = [];
  const blooms = [];
  const reactSparks = [];
  const reactBubbles = [];

  function pushBounded(arr, item, max) {
    if (arr.length >= max) arr.shift();
    arr.push(item);
  }

  function toPx(x, y) {
    const px = x >= 0 && x <= 1 && y >= 0 && y <= 1 && lastW > 10 ? x * lastW : x;
    const py = x >= 0 && x <= 1 && y >= 0 && y <= 1 && lastH > 10 ? y * lastH : y;
    return [px, py];
  }

  function addRippleNorm(nx, ny, opts = {}) {
    const clampedY = clamp(ny, WATER_Y + 0.006, 0.985);
    pushBounded(
      ripples,
      {
        nx: clamp(nx, 0.21, 0.99),
        ny: clampedY,
        rx: opts.rx ?? 38,
        ry: opts.ry ?? 12,
        t: 0,
        dur: opts.dur ?? 1.05,
        color: opts.color ?? '#d9fffc',
        accent: opts.accent ?? '#39e6d4',
        lw: opts.lw ?? 2.0,
        doubleRing: opts.doubleRing ?? true,
      },
      MAX_RIPPLES
    );
  }

  function addBloomNorm(nx, ny, opts = {}) {
    pushBounded(
      blooms,
      {
        nx: clamp(nx, 0.21, 0.99),
        ny: clamp(ny, WATER_Y + 0.008, 0.985),
        r: opts.r ?? 46,
        t: 0,
        dur: opts.dur ?? 0.95,
        color: opts.color ?? '#40f5e6',
        alpha: opts.alpha ?? 0.52,
      },
      MAX_BLOOMS
    );
  }

  function spawnPlanktonBurstNorm(nx, ny, count = 12, speedMul = 1.0) {
    for (let i = 0; i < count; i++) {
      const ang = rnd(-Math.PI * 0.92, -Math.PI * 0.08);
      const spd = rnd(0.03, 0.115) * speedMul;
      pushBounded(
        reactSparks,
        {
          nx: nx + rnd(-0.018, 0.018),
          ny: ny + rnd(-0.008, 0.010),
          vx: Math.cos(ang) * spd * 0.85,
          vy: Math.sin(ang) * spd - rnd(0.012, 0.03),
          size: rnd(1.5, 3.6),
          t: 0,
          dur: rnd(0.75, 1.45),
          phase: rnd(0, TAU),
          color: i % 3 === 0 ? '#e3fffd' : i % 3 === 1 ? '#3ef5e3' : '#7ae8ff',
          warm: false,
        },
        MAX_REACT_SPARKS
      );
    }
  }

  function spawnWarmMoteSwirl(count = 10) {
    for (let i = 0; i < count; i++) {
      const ang = rnd(0, TAU);
      const spd = rnd(0.018, 0.055);
      pushBounded(
        reactSparks,
        {
          nx: LANTERN_X + rnd(-0.016, 0.016),
          ny: LANTERN_FLAME_Y + rnd(-0.016, 0.016),
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 0.018,
          size: rnd(1.6, 3.2),
          t: 0,
          dur: rnd(0.85, 1.5),
          phase: rnd(0, TAU),
          color: i % 2 === 0 ? '#fff2be' : '#ffba52',
          warm: true,
        },
        MAX_REACT_SPARKS
      );
    }
  }

  function spawnReactBubblesNorm(nx, ny, count = 10, spreadX = 0.025, speedMul = 1.0) {
    for (let i = 0; i < count; i++) {
      pushBounded(
        reactBubbles,
        {
          nx: nx + rnd(-spreadX, spreadX),
          ny: ny + rnd(-0.012, 0.012),
          vx: rnd(-0.026, 0.026) * speedMul,
          vy: -rnd(0.065, 0.165) * speedMul,
          r: rnd(2.0, 5.4),
          t: 0,
          dur: rnd(0.75, 1.55),
          phase: rnd(0, TAU),
          wobble: rnd(0.008, 0.022),
        },
        MAX_REACT_BUBBLES
      );
    }
  }

  function resetCoralBubble(b) {
    const cv = CORAL_VENTS[b.coralIdx];
    b.baseX = cv.x + rnd(-0.022, 0.022);
    b.x = b.baseX;
    b.y = cv.y + rnd(-0.010, 0.008);
    b.vy = rnd(0.038, 0.088);
    b.r = rnd(1.4, 4.3);
    b.maxRise = rnd(0.10, 0.24);
  }

  function resetPoolBubble(b) {
    const vx = POOL_VENT_X[b.ventIdx];
    b.baseX = vx + rnd(-0.032, 0.032);
    b.x = b.baseX;
    b.y = rnd(0.97, 1.04);
    b.targetY = rnd(WATER_Y + 0.020, 0.875);
    b.vy = rnd(0.044, 0.098);
    b.r = rnd(1.6, 4.2);
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  UPDATE LOOP
  // ═════════════════════════════════════════════════════════════════════════

  function update(dt, ctx = {}) {
    const step = clamp(dt || 0, 0, 0.05);
    if (ctx.W > 0) lastW = ctx.W;
    if (ctx.H > 0) lastH = ctx.H;
    time += step;

    const feverTarget = ctx.feverActive ? 1 : 0;
    feverBlend = lerp(feverBlend, feverTarget, clamp(step * 2.8, 0, 1));
    ventFlare = Math.max(0, ventFlare - step * 0.58);
    lanternBoost = Math.max(0, lanternBoost - step * 1.4);
    pointerHoverCd = Math.max(0, pointerHoverCd - step);

    // Subtle pointer interactions (water bioluminescent wake + lantern warmth)
    const ptr = ctx.pointer || null;
    if (ptr && Number.isFinite(ptr.x) && Number.isFinite(ptr.y)) {
      const moved = lastPointer
        ? Math.hypot(ptr.x - lastPointer.x, ptr.y - lastPointer.y)
        : 0;
      if (ptr.y >= WATER_Y + 0.01 && ptr.x >= 0.22 && moved > 0.008 && pointerHoverCd <= 0) {
        pointerHoverCd = 0.14;
        addBloomNorm(ptr.x, ptr.y, { r: 30, dur: 0.72, alpha: 0.34, color: '#45f5e8' });
        spawnPlanktonBurstNorm(ptr.x, ptr.y, 2, 0.55);
      }
      const distLantern = Math.hypot((ptr.x - LANTERN_X) * 1.35, ptr.y - LANTERN_Y);
      if (distLantern < 0.11) {
        lanternBoost = Math.max(lanternBoost, 0.42);
      }
      lastPointer = { x: ptr.x, y: ptr.y };
    } else {
      lastPointer = null;
    }

    const thermalBoost = 1 + ventFlare * 0.65 + feverBlend * 0.32;

    // 1. Step hydrothermal smoke plumes
    for (let i = 0; i < smokePuffs.length; i++) {
      const s = smokePuffs[i];
      s.u += s.speed * thermalBoost * step;
      if (s.u >= 1) {
        s.u -= 1;
        s.phase = rnd(0, TAU);
        s.sizeMul = rnd(0.76, 1.24);
      }
    }

    // 2. Step rising volcanic embers
    for (let i = 0; i < thermalEmbers.length; i++) {
      const e = thermalEmbers[i];
      e.u += e.speed * (1 + ventFlare * 0.95 + feverBlend * 0.35) * step;
      if (e.u >= 1) {
        e.u -= 1;
        e.offsetX = rnd(-0.025, 0.025);
        e.phase = rnd(0, TAU);
        e.size = rnd(1.4, 3.4);
      }
    }

    // 3. Step delicate abyssal jellyfish propulsion & graceful gliding
    for (let i = 0; i < jellies.length; i++) {
      const jf = jellies[i];
      const pulseCycle = time * jf.freq + jf.phase;
      // Asymmetric surge upward slightly during bell contraction
      const surge = Math.pow(0.5 + 0.5 * Math.sin(pulseCycle - 0.5), 2.0);
      jf.x = jf.homeX + Math.sin(time * 0.24 + jf.driftPhase) * jf.rangeX + Math.sin(pulseCycle) * 0.004;
      jf.y =
        jf.homeY +
        Math.cos(time * 0.19 + jf.driftPhase * 1.3) * jf.rangeY -
        surge * 0.011;
    }

    // 4. Step mid-shelf coral bubbles
    const bubbleBoost = 1 + ventFlare * 0.72 + feverBlend * 0.28;
    for (let i = 0; i < coralBubbles.length; i++) {
      const b = coralBubbles[i];
      const cv = CORAL_VENTS[b.coralIdx];
      b.y -= b.vy * bubbleBoost * step;
      b.x = b.baseX + Math.sin(time * b.wobbleFreq + b.phase) * b.wobbleAmp;
      if (cv.y - b.y > b.maxRise) {
        resetCoralBubble(b);
      }
    }

    // 5. Step underwater pool bubble columns (spawn drawAnimeRipple upon surface breach!)
    for (let i = 0; i < poolBubbles.length; i++) {
      const b = poolBubbles[i];
      b.y -= b.vy * bubbleBoost * step;
      b.x = b.baseX + Math.sin(time * b.wobbleFreq + b.phase) * b.wobbleAmp;
      if (b.y <= b.targetY) {
        const depthScale = 0.55 + ((b.targetY - WATER_Y) / (1 - WATER_Y)) * 0.85;
        addRippleNorm(b.x, b.targetY, {
          rx: (12 + b.r * 3.8) * depthScale,
          ry: (3.6 + b.r * 1.15) * depthScale,
          dur: rnd(0.75, 1.15),
          color: '#d6fffc',
          accent: '#30dfd4',
          lw: 1.5,
          doubleRing: b.r > 2.8,
        });
        resetPoolBubble(b);
      }
    }

    // 6. Step colossal abyssal silhouette cruising deep beneath the dark pool
    if (!leviathan.active) {
      leviathan.cooldown -= step;
      if (leviathan.cooldown <= 0) {
        leviathan.active = true;
        leviathan.kind = leviathan.kind === 'whale' ? 'squid' : 'whale';
        leviathan.dir = Math.random() > 0.5 ? 1 : -1;
        leviathan.x = leviathan.dir > 0 ? -0.24 : 1.24;
        leviathan.y = rnd(WATER_Y + 0.085, 0.915);
        leviathan.speed = leviathan.kind === 'whale' ? rnd(0.032, 0.044) : rnd(0.042, 0.056);
        leviathan.scale = rnd(0.88, 1.12);
        leviathan.wakeCd = 0.8;
      }
    } else {
      leviathan.x += leviathan.dir * leviathan.speed * step;
      leviathan.wakeCd -= step;
      if (leviathan.wakeCd <= 0 && leviathan.x > 0.28 && leviathan.x < 0.96) {
        leviathan.wakeCd = rnd(1.15, 1.85);
        addRippleNorm(leviathan.x - leviathan.dir * 0.06, leviathan.y - 0.015, {
          rx: rnd(30, 48),
          ry: rnd(8, 13),
          dur: 1.4,
          color: 'rgba(180, 255, 252, 0.48)',
          accent: 'rgba(38, 200, 210, 0.35)',
          lw: 1.35,
          doubleRing: false,
        });
      }
      if ((leviathan.dir > 0 && leviathan.x > 1.28) || (leviathan.dir < 0 && leviathan.x < -0.28)) {
        leviathan.active = false;
        leviathan.cooldown = rnd(12.5, 21.0);
      }
    }

    // 7. Step warm lantern cozy dust motes
    const moteSwirl = 1 + lanternBoost * 1.1;
    for (let i = 0; i < lanternMotes.length; i++) {
      const m = lanternMotes[i];
      m.x += (m.vx + Math.sin(time * 0.95 + m.phase) * 0.008) * moteSwirl * step;
      m.y += (m.vy + Math.cos(time * 0.8 + m.phase) * 0.005) * moteSwirl * step;
      const dx = m.x - LANTERN_X;
      const dy = (m.y - LANTERN_Y) * 0.85;
      if (dx * dx + dy * dy > 0.028 || m.y < 0.28) {
        const a = rnd(0, TAU);
        const r = rnd(0.012, 0.095);
        m.x = LANTERN_X + Math.cos(a) * r;
        m.y = LANTERN_Y + 0.03 + Math.sin(a) * r * 0.9;
      }
    }

    // 8. Step foreground marine snow & rising microscopic bubbles
    for (let i = 0; i < marineSnow.length; i++) {
      const p = marineSnow[i];
      p.x = (p.x + (p.vx + Math.sin(time * 0.5 + p.phase) * 0.004) * step + 1) % 1;
      p.y = (p.y + (p.vy + Math.cos(time * 0.42 + p.phase) * 0.003) * step + 1) % 1;
    }

    for (let i = 0; i < fgMicroBubbles.length; i++) {
      const b = fgMicroBubbles[i];
      b.y -= b.vy * step;
      if (b.y < -0.04) {
        b.y = rnd(0.98, 1.06);
        b.x = i < 5 ? rnd(0.76, 0.97) : rnd(0.16, 0.98);
      }
    }

    // 9. Compact reactive ripples, blooms, sparks & splash bubbles
    let w = 0;
    for (let i = 0; i < ripples.length; i++) {
      const r = ripples[i];
      r.t += step;
      if (r.t < r.dur) ripples[w++] = r;
    }
    ripples.length = w;

    w = 0;
    for (let i = 0; i < blooms.length; i++) {
      const bl = blooms[i];
      bl.t += step;
      if (bl.t < bl.dur) blooms[w++] = bl;
    }
    blooms.length = w;

    w = 0;
    for (let i = 0; i < reactSparks.length; i++) {
      const sp = reactSparks[i];
      sp.t += step;
      if (sp.t >= sp.dur) continue;
      sp.vx *= Math.pow(0.94, step * 60);
      sp.vy *= Math.pow(0.96, step * 60);
      sp.nx += (sp.vx + Math.sin(sp.t * 6.5 + sp.phase) * 0.008) * step;
      sp.ny += sp.vy * step;
      reactSparks[w++] = sp;
    }
    reactSparks.length = w;

    w = 0;
    for (let i = 0; i < reactBubbles.length; i++) {
      const rb = reactBubbles[i];
      rb.t += step;
      if (rb.t >= rb.dur) continue;
      rb.vx *= Math.pow(0.93, step * 60);
      rb.nx += (rb.vx + Math.sin(rb.t * 7.2 + rb.phase) * rb.wobble) * step;
      rb.ny += rb.vy * step;
      reactBubbles[w++] = rb;
    }
    reactBubbles.length = w;
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  BACK LAYER DRAWING HELPERS
  // ═════════════════════════════════════════════════════════════════════════

  function drawThermalVentsAndEmbers(g, W, H, t) {
    const scaleRef = Math.min(W / 960, H / 540);
    const flare = 1 + ventFlare * 0.85 + feverBlend * 0.28;

    // 1. Warm geothermal fissure under-glow pools
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (let vi = 0; vi < THERMAL_VENTS.length; vi++) {
      const v = THERMAL_VENTS[vi];
      const vx = v.x * W;
      const vy = v.y * H;
      const breathe = 0.84 + 0.16 * Math.sin(t * (2.3 + vi * 0.5) + vi * 2.1);
      const rad = v.baseR * 3.8 * scaleRef * (0.95 + ventFlare * 0.28);
      const rg = g.createRadialGradient(vx, vy, rad * 0.06, vx, vy, rad);
      rg.addColorStop(0, `rgba(255, 224, 145, ${clamp(0.32 * v.heat * flare * breathe, 0, 0.72)})`);
      rg.addColorStop(0.35, `rgba(255, 134, 42, ${clamp(0.24 * v.heat * flare * breathe, 0, 0.56)})`);
      rg.addColorStop(0.72, `rgba(218, 66, 22, ${clamp(0.10 * v.heat * flare * breathe, 0, 0.28)})`);
      rg.addColorStop(1, 'rgba(218, 66, 22, 0)');
      g.fillStyle = rg;
      g.beginPath();
      g.arc(vx, vy, rad, 0, TAU);
      g.fill();
    }
    g.restore();

    // 2. Animated rising cel-shaded hydrothermal smoke plumes with warm ember illumination
    for (let i = 0; i < smokePuffs.length; i++) {
      const s = smokePuffs[i];
      const v = THERMAL_VENTS[s.ventIdx];
      const u = s.u;
      const env = Math.sin(u * Math.PI);
      if (env <= 0.02) continue;

      const riseEase = Math.pow(u, 0.88);
      const sway = Math.sin(t * s.swayFreq + s.phase + u * 4.2) * s.swayAmp * (0.35 + u);
      const px = (v.x + v.driftX * riseEase + sway) * W;
      const py = (v.y - v.riseY * riseEase) * H;
      const radius = v.baseR * (0.58 + easeOutCubic(u) * 1.15) * s.sizeMul * scaleRef;

      // Transition color naturally from ember-lit amber at the fissure mouth to deep abyssal steam
      const heatMix = clamp(1 - u * (v.coolTop ? 2.6 : 1.75), 0, 1);
      const puffAlpha = (0.14 + 0.17 * env) * (0.85 + heatMix * 0.25) * clamp(1 + ventFlare * 0.22, 1, 1.4);

      let fill, shade, rim, outline;
      if (heatMix > 0.52) {
        fill = '#ffbf7a';
        shade = '#c95c2d';
        rim = '#ffe5b0';
        outline = 'rgba(72, 34, 44, 0.34)';
      } else if (heatMix > 0.18) {
        fill = '#d99e8a';
        shade = '#5d6b8e';
        rim = '#ffd7a6';
        outline = 'rgba(26, 46, 78, 0.28)';
      } else {
        fill = v.coolTop ? '#9ad3e6' : '#85b3d1';
        shade = '#335d85';
        rim = '#c4ecfa';
        outline = null;
      }

      // Soft translucent ember backlight behind the lowest rising plumes
      if (heatMix > 0.15) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        const glowR = radius * 1.65;
        const rg = g.createRadialGradient(px, py + radius * 0.18, 0, px, py + radius * 0.18, glowR);
        rg.addColorStop(0, `rgba(255, 166, 72, ${clamp(0.28 * heatMix * env * flare, 0, 0.65)})`);
        rg.addColorStop(0.55, `rgba(255, 92, 28, ${clamp(0.12 * heatMix * env * flare, 0, 0.36)})`);
        rg.addColorStop(1, 'rgba(255, 92, 28, 0)');
        g.fillStyle = rg;
        g.beginPath();
        g.arc(px, py + radius * 0.18, glowR, 0, TAU);
        g.fill();
        g.restore();
      }

      drawCelCloud(g, px, py, radius, {
        fill,
        shade,
        rim,
        outline,
        lw: 1.2 * scaleRef,
        lobes: s.lobes,
        seed: s.seed,
        alpha: puffAlpha,
      });
    }

    // 3. Rising hot glowing volcanic embers drifting upward from left & right vents
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < thermalEmbers.length; i++) {
      const e = thermalEmbers[i];
      const v = THERMAL_VENTS[e.ventIdx];
      const u = e.u;
      const env = Math.sin(u * Math.PI);
      if (env <= 0.04) continue;

      const sway = Math.sin(t * e.swayFreq + e.phase + u * 6.5) * e.swayAmp;
      const ex = (v.x + e.offsetX + v.driftX * u * 0.9 + sway) * W;
      const ey = (v.y - v.riseY * u * 1.15) * H;
      const flick = 0.65 + 0.35 * Math.sin(t * 14 + e.phase);
      const sz = e.size * scaleRef * (1 - u * 0.55) * (1 + ventFlare * 0.25);
      const alpha = env * flick * clamp(0.75 + ventFlare * 0.35, 0, 1);

      const haloR = sz * 3.1;
      const rg = g.createRadialGradient(ex, ey, 0, ex, ey, haloR);
      rg.addColorStop(0, '#fff7cf');
      rg.addColorStop(0.35, e.hot ? '#ff9d3b' : '#ff6a26');
      rg.addColorStop(1, 'rgba(255, 65, 16, 0)');
      g.globalAlpha = alpha * 0.82;
      g.fillStyle = rg;
      g.beginPath();
      g.arc(ex, ey, haloR, 0, TAU);
      g.fill();

      // Tiny elongated rising cinder spark core
      g.globalAlpha = alpha;
      g.fillStyle = '#fff5cc';
      g.beginPath();
      g.ellipse(ex, ey, sz * 0.48, sz * 0.95, sway * 8, 0, TAU);
      g.fill();
    }
    g.restore();
  }

  function drawAbyssalSkylightBeams(g, W, H, t, waterTop) {
    const intensity = 1 + feverBlend * 0.35 + ventFlare * 0.14;
    const beamBottom = waterTop + 4;

    g.save();
    // Clip cleanly above waterline so volumetric cavern shafts kiss the pool horizon
    g.beginPath();
    g.rect(0, 0, W, beamBottom);
    g.clip();
    g.globalCompositeOperation = 'lighter';

    const tiers = [
      [1.48, 0.36],
      [1.0, 0.68],
      [0.42, 0.56],
    ];

    for (let i = 0; i < SKYLIGHT_SHAFTS.length; i++) {
      const sh = SKYLIGHT_SHAFTS[i];
      const sway = Math.sin(t * sh.speed + sh.phase) * W * 0.018;
      const pulse = 0.72 + 0.28 * Math.sin(t * (sh.speed * 1.45) + sh.phase * 1.7);

      const topX = sh.topX * W + sway;
      const topY = -H * 0.04;
      const dy = beamBottom - topY;
      const botX = topX + Math.sin(sh.angle) * dy;
      const topHalf = sh.topW * W * 0.5;
      const botHalf = sh.botW * W * 0.5;
      const a = 0.095 * sh.str * pulse * intensity;

      // 3-tier feathered Tyndall scattering shaft (soft wide penumbra -> umbra -> shimmering core)
      for (let ti = 0; ti < tiers.length; ti++) {
        const [wMul, aMul] = tiers[ti];
        const tierShift = ti === 2 ? Math.sin(t * (sh.speed * 2.1) + i * 2.3) * botHalf * 0.22 : 0;
        const tA = a * aMul;
        const grad = g.createLinearGradient(topX + tierShift * 0.3, topY, botX + tierShift, beamBottom);
        grad.addColorStop(0, `rgba(${ti === 2 ? '205, 255, 255' : '145, 255, 255'}, ${tA * 1.3})`);
        grad.addColorStop(0.32, `rgba(${ti === 2 ? '115, 248, 252' : '74, 232, 245'}, ${tA})`);
        grad.addColorStop(0.74, `rgba(38, 194, 224, ${tA * 0.38})`);
        grad.addColorStop(1, 'rgba(38, 194, 224, 0)');

        g.fillStyle = grad;
        g.beginPath();
        g.moveTo(topX + tierShift * 0.3 - topHalf * wMul, topY);
        g.lineTo(topX + tierShift * 0.3 + topHalf * wMul, topY);
        g.lineTo(botX + tierShift + botHalf * wMul, beamBottom);
        g.lineTo(botX + tierShift - botHalf * wMul, beamBottom);
        g.closePath();
        g.fill();
      }
    }

    // Soft cold-cyan skylight opening halo at top center-right cavern roof
    const skyR = W * 0.24;
    const skyGrad = g.createRadialGradient(W * 0.62, H * 0.02, 4, W * 0.62, H * 0.04, skyR);
    skyGrad.addColorStop(0, `rgba(140, 255, 255, ${0.20 * intensity})`);
    skyGrad.addColorStop(0.45, `rgba(54, 212, 235, ${0.09 * intensity})`);
    skyGrad.addColorStop(1, 'rgba(20, 140, 185, 0)');
    g.fillStyle = skyGrad;
    g.beginPath();
    g.arc(W * 0.62, H * 0.04, skyR, 0, TAU);
    g.fill();

    g.restore();
  }

  function drawAbyssalJellyfish(g, W, H, t) {
    const baseSize = clamp(W * 0.0155, 10, 19);

    for (let i = 0; i < jellies.length; i++) {
      const jf = jellies[i];
      const x = jf.x * W;
      const y = jf.y * H;
      const r = baseSize * jf.scale;

      const cycle = t * jf.freq + jf.phase;
      const contract = Math.pow(0.5 + 0.5 * Math.sin(cycle), 1.8);
      const bw = r * (1.14 - contract * 0.28);
      const bh = r * (0.76 + contract * 0.26);
      const tilt = jf.tilt + Math.sin(t * 0.55 + jf.driftPhase) * 0.14;
      const pulseGlow = 0.72 + 0.28 * contract;

      g.save();
      g.translate(x, y);
      g.rotate(tilt);

      // 1. Soft bioluminescent aura halo
      g.save();
      g.globalCompositeOperation = 'lighter';
      const haloR = r * 2.55;
      const halo = g.createRadialGradient(0, 0, r * 0.15, 0, 0, haloR);
      halo.addColorStop(0, `rgba(120, 252, 255, ${0.24 * pulseGlow})`);
      halo.addColorStop(0.48, `rgba(48, 205, 232, ${0.10 * pulseGlow})`);
      halo.addColorStop(1, 'rgba(30, 150, 200, 0)');
      g.fillStyle = halo;
      g.beginPath();
      g.arc(0, 0, haloR, 0, TAU);
      g.fill();
      g.restore();

      // 2. Trailing translucent sinusoidal oral arms & gossamer tentacles
      const tentCount = 5;
      g.lineCap = 'round';
      for (let ti = 0; ti < tentCount; ti++) {
        const u = (ti / (tentCount - 1)) - 0.5;
        const isCenter = ti === 2;
        const tLen = r * (isCenter ? 3.2 : 2.3 + (1 - Math.abs(u) * 1.4) * 0.75);
        const sx = u * bw * 1.25;
        const sy = bh * 0.28;

        g.beginPath();
        g.moveTo(sx, sy);
        const segs = 7;
        let lastX = sx;
        let lastY = sy;
        for (let s = 1; s <= segs; s++) {
          const f = s / segs;
          const wave = Math.sin(t * 2.7 + jf.phase + ti * 1.15 - f * 4.4) * r * (0.28 + f * 0.42);
          const tx = sx * (1 - f * 0.25) + wave;
          const ty = sy + f * tLen;
          g.lineTo(tx, ty);
          lastX = tx;
          lastY = ty;
        }
        g.strokeStyle = isCenter ? jf.coreHue : jf.bellHue;
        g.globalAlpha = (isCenter ? 0.56 : 0.38) * pulseGlow;
        g.lineWidth = Math.max(0.7, r * (isCenter ? 0.11 : 0.07));
        g.stroke();

        // Delicate glowing bead at tentacle tip
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.fillStyle = '#d9fffc';
        g.globalAlpha = 0.55 * pulseGlow;
        g.beginPath();
        g.arc(lastX, lastY, Math.max(0.8, r * 0.085), 0, TAU);
        g.fill();
        g.restore();
      }

      // 3. Translucent scalloped anime umbrella bell
      const bell = new Path2D();
      bell.moveTo(-bw, bh * 0.24);
      bell.bezierCurveTo(-bw * 1.05, -bh * 0.88, -bw * 0.48, -bh * 1.16, 0, -bh * 1.16);
      bell.bezierCurveTo(bw * 0.48, -bh * 1.16, bw * 1.05, -bh * 0.88, bw, bh * 0.24);
      bell.quadraticCurveTo(bw * 0.56, bh * 0.50, bw * 0.26, bh * 0.26);
      bell.quadraticCurveTo(0, bh * 0.52, -bw * 0.26, bh * 0.26);
      bell.quadraticCurveTo(-bw * 0.56, bh * 0.50, -bw, bh * 0.24);
      bell.closePath();

      const bellGrad = g.createLinearGradient(0, -bh * 1.15, 0, bh * 0.45);
      bellGrad.addColorStop(0, 'rgba(218, 255, 255, 0.56)');
      bellGrad.addColorStop(0.55, 'rgba(84, 232, 245, 0.28)');
      bellGrad.addColorStop(1, 'rgba(176, 172, 255, 0.42)');
      g.globalAlpha = 0.92;
      g.fillStyle = bellGrad;
      g.fill(bell);

      // Luminous inner clover/radial organ glow inside bell
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = jf.coreHue;
      g.globalAlpha = 0.42 * pulseGlow;
      g.beginPath();
      g.ellipse(-bw * 0.2, -bh * 0.22, bw * 0.22, bh * 0.34, -0.25, 0, TAU);
      g.ellipse(bw * 0.2, -bh * 0.22, bw * 0.22, bh * 0.34, 0.25, 0, TAU);
      g.fill();
      g.restore();

      // Delicate glowing bell contour rim
      g.strokeStyle = jf.rimHue;
      g.globalAlpha = 0.78 * pulseGlow;
      g.lineWidth = Math.max(1.0, r * 0.09);
      g.stroke(bell);

      // Curved white glass-like top highlight crescent
      g.strokeStyle = '#ffffff';
      g.globalAlpha = 0.72;
      g.lineWidth = Math.max(0.9, r * 0.085);
      g.beginPath();
      g.arc(0, -bh * 0.12, bw * 0.76, -2.55, -1.72);
      g.stroke();

      g.restore();
    }
  }

  function drawCoralVentsAndBubbles(g, W, H, t, waterTop) {
    const scaleRef = Math.min(W / 960, H / 540);
    const boost = 1 + ventFlare * 0.55 + feverBlend * 0.32;

    // 1. Pulsing bioluminescent cyan auras hugging each glowing crystal cluster along y ≈ 0.62..0.70
    g.save();
    g.beginPath();
    g.rect(0, 0, W, waterTop + 2);
    g.clip();
    g.globalCompositeOperation = 'lighter';

    for (let i = 0; i < CORAL_VENTS.length; i++) {
      const cv = CORAL_VENTS[i];
      const cx = cv.x * W;
      const cy = cv.y * H;
      const pulse = 0.74 + 0.26 * Math.sin(t * (1.85 + i * 0.32) + cv.phase);
      const rad = cv.r * W * (0.94 + pulse * 0.16) * (1 + ventFlare * 0.18);

      const rg = g.createRadialGradient(cx, cy, rad * 0.08, cx, cy, rad);
      rg.addColorStop(0, `rgba(218, 255, 252, ${clamp(0.38 * pulse * boost, 0, 0.74)})`);
      rg.addColorStop(0.38, `rgba(48, 238, 224, ${clamp(0.24 * pulse * boost, 0, 0.55)})`);
      rg.addColorStop(0.75, `rgba(24, 152, 198, ${clamp(0.08 * pulse * boost, 0, 0.24)})`);
      rg.addColorStop(1, 'rgba(24, 152, 198, 0)');

      g.fillStyle = rg;
      g.beginPath();
      g.ellipse(cx, cy, rad, rad * 0.72, 0, 0, TAU);
      g.fill();

      // Occasional tiny bioluminescent spore twinkle right above the crystal crown
      const glintPulse = Math.max(0, Math.sin(t * (2.6 + i * 0.4) + cv.phase * 2.1));
      if (glintPulse > 0.65) {
        const gA = (glintPulse - 0.65) / 0.35;
        drawFourPointGlint(
          g,
          cx + Math.sin(t + i) * 6 * scaleRef,
          cy - rad * 0.28,
          (4.5 + (i % 2) * 2) * scaleRef * gA,
          '#d4fffd',
          gA * 0.75
        );
      }
    }
    g.restore();

    // 2. Continuous rising translucent bubble streams above each glowing coral cluster
    for (let i = 0; i < coralBubbles.length; i++) {
      const b = coralBubbles[i];
      const cv = CORAL_VENTS[b.coralIdx];
      const prog = clamp((cv.y - b.y) / b.maxRise, 0, 1);
      const env = Math.sin(prog * Math.PI);
      if (env <= 0.03) continue;

      drawAnimeBubble(g, b.x * W, b.y * H, b.r * scaleRef * (0.75 + prog * 0.35), {
        alpha: 0.68 * env,
        rimColor: '#8efbf4',
        tintColor: 'rgba(130, 252, 248, 0.18)',
      });
    }
  }

  function drawColossalLeviathan(g, W, H, t) {
    if (!leviathan.active) return;

    const cx = leviathan.x * W;
    const cy = leviathan.y * H;
    const depthFrac = clamp((leviathan.y - WATER_Y) / (1 - WATER_Y), 0, 1);
    const L = W * (0.28 + depthFrac * 0.11) * leviathan.scale;

    // Fade gently near left pier shadow & canvas edges so it emerges from abyssal darkness
    const edgeFade = clamp(Math.min((leviathan.x - 0.08) / 0.26, (1.14 - leviathan.x) / 0.28), 0, 1);
    if (edgeFade <= 0.01) return;

    g.save();
    g.translate(cx, cy);
    // Perspective foreshortening: creature swims horizontally deep beneath the water plane
    g.scale(leviathan.dir, 0.42 + depthFrac * 0.14);

    if (leviathan.kind === 'whale') {
      const swim = t * 1.45;
      const bodyW = L * 0.155;
      const tailWag = Math.sin(swim) * bodyW * 0.72;
      const midWag = Math.sin(swim + 1.1) * bodyW * 0.24;
      const finSweep = Math.sin(swim * 0.8 + 0.6) * bodyW * 0.18;

      const whalePath = new Path2D();
      // Broad rounded blue whale rostrum -> graceful streamlined back -> slender tail peduncle
      whalePath.moveTo(L * 0.44, 0);
      whalePath.bezierCurveTo(L * 0.44, -bodyW * 0.72, L * 0.24, -bodyW * 1.05, L * 0.04, -bodyW * 0.92 + midWag * 0.4);
      whalePath.bezierCurveTo(-L * 0.14, -bodyW * 0.78 + midWag, -L * 0.30, -bodyW * 0.30 + tailWag * 0.65, -L * 0.43, -bodyW * 0.14 + tailWag);
      // Colossal sweeping upper tail fluke
      whalePath.bezierCurveTo(-L * 0.48, -bodyW * 0.72 + tailWag * 1.15, -L * 0.56, -bodyW * 1.25 + tailWag * 1.2, -L * 0.59, -bodyW * 1.12 + tailWag * 1.15);
      whalePath.quadraticCurveTo(-L * 0.53, -bodyW * 0.45 + tailWag * 1.05, -L * 0.51, tailWag * 1.02);
      // Central fluke notch -> colossal lower tail fluke
      whalePath.quadraticCurveTo(-L * 0.53, bodyW * 0.45 + tailWag * 1.05, -L * 0.59, bodyW * 1.12 + tailWag * 1.15);
      whalePath.bezierCurveTo(-L * 0.56, bodyW * 1.25 + tailWag * 1.2, -L * 0.48, bodyW * 0.72 + tailWag * 1.15, -L * 0.43, bodyW * 0.14 + tailWag);
      // Ventral taper back toward head
      whalePath.bezierCurveTo(-L * 0.30, bodyW * 0.30 + tailWag * 0.65, -L * 0.14, bodyW * 0.78 + midWag, L * 0.04, bodyW * 0.92 + midWag * 0.4);
      whalePath.bezierCurveTo(L * 0.24, bodyW * 1.05, L * 0.44, bodyW * 0.72, L * 0.44, 0);
      whalePath.closePath();

      // Sweeping colossal pectoral flippers
      for (const sgn of [-1, 1]) {
        whalePath.moveTo(L * 0.21, sgn * bodyW * 0.72);
        whalePath.bezierCurveTo(
          L * 0.14,
          sgn * (bodyW * 1.72 + finSweep * sgn),
          L * 0.02,
          sgn * (bodyW * 2.15 + finSweep * sgn),
          -L * 0.05,
          sgn * (bodyW * 1.85 + finSweep * sgn)
        );
        whalePath.quadraticCurveTo(L * 0.04, sgn * bodyW * 1.18, L * 0.06, sgn * bodyW * 0.76);
        whalePath.closePath();
      }

      // Deep submerged diffusion shadow (feathered underwater scattering)
      g.save();
      g.scale(1.045, 1.09);
      g.fillStyle = `rgba(3, 19, 44, ${0.18 * edgeFade})`;
      g.fill(whalePath);
      g.restore();

      // Main abyssal whale silhouette
      g.fillStyle = `rgba(5, 25, 56, ${0.38 * edgeFade})`;
      g.fill(whalePath);

      // Subtle bioluminescent constellation speckles glimmering along the whale's back
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 8; i++) {
        const bx = lerp(L * 0.31, -L * 0.24, i / 7);
        const by = (hash2(i * 4.3, 9.1) - 0.5) * bodyW * 0.9 + midWag * (i / 7) * 0.6;
        const glow = 0.45 + 0.55 * Math.sin(t * 2.1 + i * 1.4);
        g.fillStyle = `rgba(110, 245, 240, ${0.22 * glow * edgeFade})`;
        g.beginPath();
        g.ellipse(bx, by, L * 0.012, bodyW * 0.12, 0, 0, TAU);
        g.fill();
      }
      g.restore();
    } else {
      // Colossal Abyssal Giant Squid gliding with sinuous trailing tentacles
      const swim = t * 1.9;
      const mW = L * 0.11;

      const mantle = new Path2D();
      mantle.moveTo(L * 0.44, 0);
      mantle.bezierCurveTo(L * 0.36, -mW * 1.35, L * 0.26, -mW * 1.45, L * 0.22, -mW * 0.62);
      mantle.bezierCurveTo(L * 0.14, -mW * 0.85, L * 0.04, -mW * 0.72, -L * 0.02, -mW * 0.52);
      mantle.lineTo(-L * 0.02, mW * 0.52);
      mantle.bezierCurveTo(L * 0.04, mW * 0.72, L * 0.14, mW * 0.85, L * 0.22, mW * 0.62);
      mantle.bezierCurveTo(L * 0.26, mW * 1.45, L * 0.36, mW * 1.35, L * 0.44, 0);
      mantle.closePath();

      const tentPaths = [];
      const photophores = [];
      const tentCount = 6;
      for (let ti = 0; ti < tentCount; ti++) {
        const u = (ti / (tentCount - 1)) - 0.5;
        const isWhip = ti === 1 || ti === 4;
        const tLen = L * (isWhip ? 0.62 : 0.44 + (1 - Math.abs(u)) * 0.10);
        const baseY = u * mW * 0.92;
        const baseThick = mW * (isWhip ? 0.16 : 0.20);
        const segs = 10;
        const pts = [];
        for (let s = 0; s <= segs; s++) {
          const f = s / segs;
          const wave = Math.sin(swim - f * 5.2 + ti * 0.95) * mW * (0.22 + f * 1.35);
          const px = -L * 0.01 - f * tLen;
          const py = baseY * (1 + f * 0.45) + wave;
          pts.push([px, py, baseThick * (1 - f * 0.88)]);
          if (s === 4 || s === 8) photophores.push([px, py, ti + s]);
        }
        const tp = new Path2D();
        tp.moveTo(pts[0][0], pts[0][1] - pts[0][2]);
        for (let s = 1; s <= segs; s++) tp.lineTo(pts[s][0], pts[s][1] - pts[s][2]);
        for (let s = segs; s >= 0; s--) tp.lineTo(pts[s][0], pts[s][1] + pts[s][2]);
        tp.closePath();
        tentPaths.push(tp);
      }

      // Feathered underwater silhouette shadow
      g.save();
      g.scale(1.04, 1.08);
      g.fillStyle = `rgba(3, 18, 44, ${0.17 * edgeFade})`;
      g.fill(mantle);
      for (let i = 0; i < tentPaths.length; i++) g.fill(tentPaths[i]);
      g.restore();

      g.fillStyle = `rgba(6, 24, 58, ${0.36 * edgeFade})`;
      g.fill(mantle);
      for (let i = 0; i < tentPaths.length; i++) g.fill(tentPaths[i]);

      // Subtle glowing bioluminescent photophores along mantle & tentacle tips
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < photophores.length; i++) {
        const [px, py, seed] = photophores[i];
        const gl = 0.4 + 0.6 * Math.sin(t * 2.8 + seed * 1.7);
        g.fillStyle = `rgba(88, 248, 242, ${0.24 * gl * edgeFade})`;
        g.beginPath();
        g.ellipse(px, py, L * 0.008, mW * 0.16, 0, 0, TAU);
        g.fill();
      }
      g.restore();
    }

    g.restore();
  }

  function drawWaterLightReflections(g, W, H, t, waterTop) {
    const waterH = Math.max(10, H - waterTop);
    const boost = 1 + ventFlare * 0.42 + feverBlend * 0.26;

    g.save();
    g.globalCompositeOperation = 'lighter';

    // 1. Shimmering vertical broken reflection columns under each glowing cyan coral cluster
    for (let ci = 0; ci < CORAL_VENTS.length; ci++) {
      const cv = CORAL_VENTS[ci];
      const rx = cv.reflectX * W;
      const pulse = 0.78 + 0.22 * Math.sin(t * (1.9 + ci * 0.35) + cv.phase);
      const bands = 11;
      const maxSpan = waterH * (0.58 + cv.reflectStr * 0.36);

      for (let b = 0; b < bands; b++) {
        const u = (b + 0.35) / bands;
        const depth = u * u;
        const y = waterTop + 3 + depth * maxSpan;
        const sway = Math.sin(t * (2.6 + ci * 0.25) + b * 1.55 + cv.phase) * (3 + depth * 12);
        const halfW = (6 + depth * 22) * (0.62 + cv.reflectStr * 0.5) * (0.75 + 0.25 * Math.sin(t * 3.1 + b * 2.1));
        const thick = 1.2 + depth * 2.4;
        const alpha = (1 - u * 0.84) * 0.32 * cv.reflectStr * pulse * boost;

        g.fillStyle = b < 3 ? '#d9fffc' : '#40f2e6';
        g.globalAlpha = clamp(alpha, 0, 0.55);
        g.beginPath();
        g.moveTo(rx + sway - halfW, y);
        g.quadraticCurveTo(rx + sway, y - thick, rx + sway + halfW, y);
        g.quadraticCurveTo(rx + sway, y + thick, rx + sway - halfW, y);
        g.closePath();
        g.fill();
      }
    }

    // 2. Subtle warm golden reflection dancing on the water near the mossy pier & brass lantern
    const warmFlick = 0.86 + 0.14 * Math.sin(t * 6.5) + lanternBoost * 0.24;
    const warmX = W * 0.315;
    for (let b = 0; b < 8; b++) {
      const u = (b + 0.4) / 8;
      const depth = u * u;
      const y = waterTop + 5 + depth * waterH * 0.62;
      const sway = Math.sin(t * 2.2 + b * 1.8) * (4 + depth * 10);
      const halfW = (7 + depth * 18) * (0.7 + 0.3 * Math.cos(t * 2.8 + b * 1.4));
      const thick = 1.1 + depth * 2.0;
      g.fillStyle = b < 2 ? '#ffe9a8' : '#ffb854';
      g.globalAlpha = clamp((1 - u * 0.82) * 0.18 * warmFlick, 0, 0.34);
      g.beginPath();
      g.moveTo(warmX + sway - halfW, y);
      g.quadraticCurveTo(warmX + sway, y - thick, warmX + sway + halfW, y);
      g.quadraticCurveTo(warmX + sway, y + thick, warmX + sway - halfW, y);
      g.closePath();
      g.fill();
    }

    // 3. Soft feathered skylight surface sheen where cavern roof light kisses the turquoise pool
    const sheenX = W * (0.745 + Math.sin(t * 0.35) * 0.014);
    const sheenY = waterTop + waterH * 0.22;
    const sheenR = W * 0.17;
    const sheenPulse = 0.8 + 0.2 * Math.sin(t * 1.15);
    const sg = g.createRadialGradient(sheenX, sheenY, 4, sheenX, sheenY, sheenR);
    sg.addColorStop(0, `rgba(145, 255, 252, ${clamp(0.15 * sheenPulse * boost, 0, 0.35)})`);
    sg.addColorStop(0.48, `rgba(48, 224, 224, ${clamp(0.07 * sheenPulse * boost, 0, 0.2)})`);
    sg.addColorStop(1, 'rgba(32, 178, 204, 0)');
    g.globalAlpha = 1;
    g.fillStyle = sg;
    g.beginPath();
    g.ellipse(sheenX, sheenY, sheenR, waterH * 0.34, 0, 0, TAU);
    g.fill();

    g.restore();
  }

  function drawAbyssalPool(g, W, H, t, ctx) {
    const waterTop = H * WATER_Y;
    const waterH = H - waterTop;
    if (waterH <= 2) return;

    const scaleRef = Math.min(W / 960, H / 540);
    // Open pool starts cleanly right of the mossy pier pilings (x ≈ 0.23)
    const causticLeft = W * 0.225;
    const causticW = W - causticLeft;

    g.save();
    // SACRED WATERLINE CLIP: strictly below y = H * 0.715 — ZERO water overlay above 0.715!
    g.beginPath();
    g.rect(0, waterTop, W, waterH);
    g.clip();

    // 1. Colossal shadowy abyssal silhouette cruising deep beneath the dark water
    drawColossalLeviathan(g, W, H, t);

    // 2. Active bait subtle feathered bioluminescent underwater swirl (no flat rectangle!)
    const activeBaits = ctx?.activeBaits;
    const hasBait = Array.isArray(activeBaits)
      ? activeBaits.length > 0
      : activeBaits && typeof activeBaits.size === 'number'
        ? activeBaits.size > 0
        : false;
    if (hasBait) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      const bx = W * (0.62 + Math.sin(t * 0.45) * 0.04);
      const by = waterTop + waterH * 0.46;
      const br = W * 0.24;
      const bg = g.createRadialGradient(bx, by, 6, bx, by, br);
      bg.addColorStop(0, 'rgba(95, 255, 232, 0.16)');
      bg.addColorStop(0.55, 'rgba(54, 210, 235, 0.07)');
      bg.addColorStop(1, 'rgba(54, 210, 235, 0)');
      g.fillStyle = bg;
      g.beginPath();
      g.ellipse(bx, by, br, waterH * 0.48, 0, 0, TAU);
      g.fill();
      g.restore();
    }

    // 3. Organic undulating bioluminescent teal water caustics (dual-layered, perspective-foreshortened)
    g.save();
    g.globalCompositeOperation = 'lighter';
    drawWaterCaustics(g, causticLeft, waterTop + 2, causticW, waterH - 2, {
      time: t * 0.88,
      color: `rgba(52, 234, 224, ${0.22 + feverBlend * 0.07})`,
      scale: 1.08 * scaleRef,
      rows: 7,
      shimmer: 0.92,
    });
    drawWaterCaustics(g, causticLeft + 12, waterTop + 4, causticW - 12, waterH - 4, {
      time: t * 1.24 + 5.7,
      color: `rgba(196, 255, 252, ${0.19 + feverBlend * 0.06})`,
      scale: 0.76 * scaleRef,
      rows: 6,
      shimmer: 1.28,
    });
    g.restore();

    // 4. Shimmering vertical reflections of cyan crystal vents, skylight & warm pier lantern
    drawWaterLightReflections(g, W, H, t, waterTop);

    // 5. Delicate undulating glowing waterline meniscus where pool meets rocky shore
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (let s = 0; s < 7; s++) {
      const segStart = W * (0.255 + s * 0.106);
      const segLen = W * (0.068 + (s % 3) * 0.015);
      const shimmer = 0.24 + 0.20 * Math.sin(t * (1.8 + s * 0.3) + s * 2.1);
      const yOff = 1.5 + Math.sin(t * 2.4 + s * 1.7) * 0.9;
      g.strokeStyle = `rgba(195, 255, 252, ${shimmer})`;
      g.lineWidth = 1.45 * scaleRef;
      g.beginPath();
      g.moveTo(segStart, waterTop + yOff);
      g.quadraticCurveTo(segStart + segLen * 0.5, waterTop + yOff + 1.4, segStart + segLen, waterTop + yOff);
      g.stroke();
    }
    g.restore();

    // 6. Submerged bobber bioluminescent plankton shimmer rings (if provided in ctx.bobbers)
    if (Array.isArray(ctx?.bobbers)) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < ctx.bobbers.length; i++) {
        const b = ctx.bobbers[i];
        if (!b) continue;
        const bx = b.xNorm !== undefined ? b.xNorm * W : b.x;
        const by = b.yNorm !== undefined ? b.yNorm * H : b.y;
        if (!(bx > W * 0.2 && by >= waterTop)) continue;
        const pulse = 0.65 + 0.35 * Math.sin(t * 4.2 + i * 1.7);
        const rad = 22 * scaleRef * pulse;
        const rg = g.createRadialGradient(bx, by, 2, bx, by, rad);
        rg.addColorStop(0, 'rgba(195, 255, 252, 0.28)');
        rg.addColorStop(0.5, 'rgba(57, 230, 212, 0.14)');
        rg.addColorStop(1, 'rgba(57, 230, 212, 0)');
        g.fillStyle = rg;
        g.beginPath();
        g.ellipse(bx, by, rad, rad * 0.38, 0, 0, TAU);
        g.fill();
      }
      g.restore();
    }

    // 7. Underwater rising vent bubble columns (strictly inside pool before breaching)
    for (let i = 0; i < poolBubbles.length; i++) {
      const b = poolBubbles[i];
      if (b.y < WATER_Y + 0.005 || b.y > 0.995) continue;
      const distToSurface = clamp((b.y - b.targetY) / 0.22, 0, 1);
      const a = 0.34 + (1 - distToSurface) * 0.42;
      drawAnimeBubble(g, b.x * W, b.y * H, b.r * scaleRef, {
        alpha: a,
        rimColor: '#6af7ec',
        tintColor: 'rgba(80, 238, 236, 0.14)',
      });
    }

    // 8. Reactive underwater bioluminescent bloom flashes (pointer click / splash / hover)
    if (blooms.length) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < blooms.length; i++) {
        const bl = blooms[i];
        const k = clamp(bl.t / bl.dur, 0, 1);
        const env = Math.sin(k * Math.PI);
        const rad = bl.r * scaleRef * (0.45 + easeOutCubic(k) * 0.85);
        const bx = bl.nx * W;
        const by = bl.ny * H;
        const rg = g.createRadialGradient(bx, by, 1, bx, by, rad);
        rg.addColorStop(0, '#e3fffd');
        rg.addColorStop(0.38, bl.color);
        rg.addColorStop(1, 'rgba(57, 230, 212, 0)');
        g.globalAlpha = bl.alpha * env;
        g.fillStyle = rg;
        g.beginPath();
        g.ellipse(bx, by, rad, rad * 0.36, 0, 0, TAU);
        g.fill();
      }
      g.restore();
    }

    // 9. Reactive anime water ripples (bubble pops, pointer clicks, splashes, leviathan wake)
    for (let i = 0; i < ripples.length; i++) {
      const r = ripples[i];
      const k = clamp(r.t / r.dur, 0, 1);
      drawAnimeRipple(g, r.nx * W, r.ny * H, r.rx * scaleRef, r.ry * scaleRef, k, {
        color: r.color,
        accent: r.accent,
        lw: r.lw * scaleRef,
        doubleRing: r.doubleRing,
      });
    }

    g.restore();
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  FRONT LAYER DRAWING HELPERS (Lantern warmth & Abyssal sea-snow)
  // ═════════════════════════════════════════════════════════════════════════

  function drawPierLanternWarmth(g, W, H, t) {
    const scaleRef = Math.min(W / 960, H / 540);
    const lx = LANTERN_X * W;
    const ly = LANTERN_Y * H;
    const fy = LANTERN_FLAME_Y * H;

    // Multi-frequency organic warm oil-lantern flame breathing
    const flick =
      0.90 +
      0.052 * Math.sin(t * 6.8 + 0.4) +
      0.030 * Math.sin(t * 14.3 + 1.9) +
      0.018 * Math.cos(t * 23.7) +
      lanternBoost * 0.24;

    g.save();
    g.globalCompositeOperation = 'lighter';

    // 1. Cozy wide warm radial spill contrasting against the cold abyssal cyan
    const auraR = Math.max(W * 0.26, H * 0.38) * flick;
    const auraGrad = g.createRadialGradient(lx + W * 0.012, ly, auraR * 0.04, lx + W * 0.018, ly + H * 0.02, auraR);
    auraGrad.addColorStop(0, `rgba(255, 224, 138, ${0.22 * flick})`);
    auraGrad.addColorStop(0.28, `rgba(255, 168, 66, ${0.135 * flick})`);
    auraGrad.addColorStop(0.62, `rgba(255, 118, 34, ${0.055 * flick})`);
    auraGrad.addColorStop(1, 'rgba(255, 96, 20, 0)');
    g.fillStyle = auraGrad;
    g.beginPath();
    g.arc(lx + W * 0.018, ly + H * 0.02, auraR, 0, TAU);
    g.fill();

    // 2. Soft feathered directional warm lantern light cone bathing the mossy pier planks & Koma's side
    g.save();
    g.translate(lx + W * 0.055, ly + H * 0.075);
    g.rotate(0.46);
    g.scale(1.42, 0.72);
    const spillR = Math.max(W * 0.145, H * 0.21) * flick;
    const spillGrad = g.createRadialGradient(-spillR * 0.28, -spillR * 0.12, spillR * 0.05, 0, 0, spillR);
    spillGrad.addColorStop(0, `rgba(255, 226, 136, ${0.19 * flick})`);
    spillGrad.addColorStop(0.42, `rgba(255, 166, 62, ${0.105 * flick})`);
    spillGrad.addColorStop(0.76, `rgba(255, 122, 34, ${0.04 * flick})`);
    spillGrad.addColorStop(1, 'rgba(255, 108, 24, 0)');
    g.fillStyle = spillGrad;
    g.beginPath();
    g.arc(0, 0, spillR, 0, TAU);
    g.fill();
    g.restore();

    // Subtle multi-tier feathered volumetric light rays drifting downward onto the pier boards
    const coneBotY = H * 0.71;
    for (const [spreadMul, rayAlpha] of [[1.35, 0.045], [0.82, 0.065]]) {
      const rayGrad = g.createLinearGradient(lx, fy, lx + W * 0.10, coneBotY);
      rayGrad.addColorStop(0, `rgba(255, 226, 138, ${rayAlpha * flick})`);
      rayGrad.addColorStop(0.5, `rgba(255, 164, 62, ${rayAlpha * 0.55 * flick})`);
      rayGrad.addColorStop(1, 'rgba(255, 128, 36, 0)');
      g.fillStyle = rayGrad;
      g.beginPath();
      g.moveTo(lx - W * 0.015 * spreadMul, fy);
      g.lineTo(lx + W * 0.020 * spreadMul, fy);
      g.lineTo(lx + W * 0.185 * spreadMul, coneBotY);
      g.lineTo(lx - W * 0.065 * spreadMul, coneBotY);
      g.closePath();
      g.fill();
    }

    // 3. Living incandescent flame core inside the brass lantern glass globe
    const coreR = clamp(W * 0.038, 22, 48) * flick;
    const coreGrad = g.createRadialGradient(lx, fy, 1, lx, fy, coreR);
    coreGrad.addColorStop(0, `rgba(255, 252, 226, ${0.46 * flick})`);
    coreGrad.addColorStop(0.36, `rgba(255, 205, 98, ${0.22 * flick})`);
    coreGrad.addColorStop(1, 'rgba(255, 145, 42, 0)');
    g.fillStyle = coreGrad;
    g.beginPath();
    g.arc(lx, fy, coreR, 0, TAU);
    g.fill();

    // Delicate breathing 4-point warm lantern star twinkle
    drawFourPointGlint(g, lx, fy, 11 * scaleRef * flick, '#fff5cc', 0.42 * flick);

    // 4. Cozy warm dust motes drifting lazily through the lantern's light cone
    for (let i = 0; i < lanternMotes.length; i++) {
      const m = lanternMotes[i];
      const mx = m.x * W;
      const my = m.y * H;
      const distNorm = Math.hypot((m.x - LANTERN_X) * 1.15, m.y - LANTERN_Y);
      const proximity = clamp(1 - distNorm / 0.175, 0, 1);
      if (proximity <= 0.02) continue;

      const tw = 0.52 + 0.48 * Math.sin(t * m.twinkle + m.phase);
      const r = m.size * scaleRef * (0.75 + proximity * 0.45);
      const a = proximity * proximity * tw * 0.78 * flick;

      const mg = g.createRadialGradient(mx, my, 0, mx, my, r * 2.4);
      mg.addColorStop(0, '#fff7d4');
      mg.addColorStop(0.45, '#ffc462');
      mg.addColorStop(1, 'rgba(255, 165, 58, 0)');
      g.globalAlpha = a;
      g.fillStyle = mg;
      g.beginPath();
      g.arc(mx, my, r * 2.4, 0, TAU);
      g.fill();
    }

    g.restore();
  }

  function drawAbyssalSeaSnowAndForeground(g, W, H, t) {
    const scaleRef = Math.min(W / 960, H / 540);
    const feverGlow = 1 + feverBlend * 0.38;

    // 1. Slow-drifting bioluminescent marine snow across the cavern foreground
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < marineSnow.length; i++) {
      const p = marineSnow[i];
      const px = p.x * W;
      const py = p.y * H;
      const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * p.twinkle + p.phase));
      const r = p.size * scaleRef;

      // Subtle warm tint if a snow mote drifts near the pier lantern!
      const nearLantern = clamp(1 - Math.hypot((p.x - LANTERN_X) * 1.2, p.y - LANTERN_Y) / 0.16, 0, 1);
      const col = nearLantern > 0.35 ? '#ffe8a8' : p.tint;

      if (p.bokeh) {
        const rg = g.createRadialGradient(px, py, 0, px, py, r * 2.4);
        rg.addColorStop(0, col);
        rg.addColorStop(0.45, nearLantern > 0.35 ? 'rgba(255, 198, 102, 0.25)' : 'rgba(62, 232, 224, 0.22)');
        rg.addColorStop(1, 'rgba(57, 230, 212, 0)');
        g.globalAlpha = 0.30 * tw * feverGlow;
        g.fillStyle = rg;
        g.beginPath();
        g.arc(px, py, r * 2.4, 0, TAU);
        g.fill();
      } else {
        g.globalAlpha = 0.48 * tw * feverGlow;
        g.fillStyle = col;
        g.beginPath();
        g.arc(px, py, r * 0.72, 0, TAU);
        g.fill();
      }
    }
    g.restore();

    // 2. Foreground rising microscopic translucent anime bubbles
    for (let i = 0; i < fgMicroBubbles.length; i++) {
      const b = fgMicroBubbles[i];
      const bx = (b.x + Math.sin(t * b.wobbleFreq + b.phase) * b.wobbleAmp) * W;
      const by = b.y * H;
      const edgeFade = clamp(Math.min((b.y + 0.02) / 0.14, (1.02 - b.y) / 0.12), 0, 1);
      drawAnimeBubble(g, bx, by, b.r * scaleRef, {
        alpha: 0.44 * edgeFade,
        rimColor: '#9cfcf6',
        tintColor: 'rgba(155, 250, 250, 0.13)',
      });
    }

    // 3. Reactive erupting glowing teal splash bubbles
    for (let i = 0; i < reactBubbles.length; i++) {
      const rb = reactBubbles[i];
      const k = clamp(rb.t / rb.dur, 0, 1);
      const env = k < 0.15 ? k / 0.15 : 1 - easeInCubic((k - 0.15) / 0.85);
      drawAnimeBubble(g, rb.nx * W, rb.ny * H, rb.r * scaleRef * (0.85 + k * 0.25), {
        alpha: 0.82 * env,
        rimColor: '#76fff5',
        tintColor: 'rgba(65, 245, 230, 0.24)',
        bounceColor: 'rgba(215, 255, 252, 0.55)',
      });
    }

    // 4. Reactive disturbed glowing plankton sparks & warm lantern swirls
    if (reactSparks.length) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < reactSparks.length; i++) {
        const sp = reactSparks[i];
        const k = clamp(sp.t / sp.dur, 0, 1);
        const env = k < 0.12 ? k / 0.12 : 1 - easeInCubic((k - 0.12) / 0.88);
        const tw = 0.65 + 0.35 * Math.sin(sp.t * 16 + sp.phase);
        const sx = sp.nx * W;
        const sy = sp.ny * H;
        const r = sp.size * scaleRef * (1 - k * 0.35);

        const rg = g.createRadialGradient(sx, sy, 0, sx, sy, r * 3.0);
        rg.addColorStop(0, '#ffffff');
        rg.addColorStop(0.38, sp.color);
        rg.addColorStop(1, sp.warm ? 'rgba(255, 165, 58, 0)' : 'rgba(57, 230, 212, 0)');
        g.globalAlpha = env * tw * 0.86;
        g.fillStyle = rg;
        g.beginPath();
        g.arc(sx, sy, r * 3.0, 0, TAU);
        g.fill();

        if (r > 2.0) {
          drawFourPointGlint(g, sx, sy, r * 2.1, sp.color, env * tw * 0.62);
        }
      }
      g.restore();
    }
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  PUBLIC RENDERER INTERFACE
  // ═════════════════════════════════════════════════════════════════════════

  return {
    id: 'spot3',
    dockX: DOCK_X,
    dockY: DOCK_Y,
    waterY: WATER_Y,
    splashPalette: { color: '#39e6d4', foamColor: '#d9fffc' },

    update,

    drawBack(g, W, H, ctx = {}) {
      if (!(W > 0 && H > 0)) return;
      lastW = W;
      lastH = H;
      const t = time === 0 && Number.isFinite(ctx.t) ? ctx.t : time;
      const waterTop = H * WATER_Y;

      // 1. Hydrothermal orange/amber smoke plumes & rising volcanic embers
      drawThermalVentsAndEmbers(g, W, H, t);

      // 2. Volumetric cold-cyan abyssal skylight beams descending over the sunken galleon
      drawAbyssalSkylightBeams(g, W, H, t, waterTop);

      // 3. Delicate pulsing translucent abyssal jellyfish drifting in the deep blue cavern
      drawAbyssalJellyfish(g, W, H, t);

      // 4. Pulsing bioluminescent cyan coral auras & mid-shelf rising bubble columns
      drawCoralVentsAndBubbles(g, W, H, t, waterTop);

      // 5. Deep-sea turquoise abyssal pool strictly below y = H * 0.715
      drawAbyssalPool(g, W, H, t, ctx);
    },

    drawFront(g, W, H, ctx = {}) {
      if (!(W > 0 && H > 0)) return;
      lastW = W;
      lastH = H;
      const t = time === 0 && Number.isFinite(ctx.t) ? ctx.t : time;

      // 1. Living warm flickering golden light cone & cozy dust motes from brass pier lantern
      drawPierLanternWarmth(g, W, H, t);

      // 2. Slow-drifting bioluminescent marine snow, microscopic bubbles & reactive plankton sparks
      drawAbyssalSeaSnowAndForeground(g, W, H, t);
    },

    onSplash(x, y, tier = 1, vfx = null) {
      const [px, py] = toPx(x, y);
      const nx = clamp(px / lastW, 0.22, 0.98);
      const ny = clamp(py / lastH, WATER_Y + 0.008, 0.97);
      const tLvl = Math.max(1, Number(tier) || 1);

      // Local glowing bioluminescent teal water bloom, double ripple, rising bubbles & plankton sparks
      addBloomNorm(nx, ny, {
        r: 44 + tLvl * 14,
        dur: 0.78 + tLvl * 0.1,
        color: '#39e6d4',
        alpha: 0.56,
      });
      addRippleNorm(nx, ny, {
        rx: 38 + tLvl * 12,
        ry: 12 + tLvl * 3.5,
        dur: 0.92 + tLvl * 0.1,
        color: '#d9fffc',
        accent: '#39e6d4',
        lw: 2.2 + tLvl * 0.3,
        doubleRing: true,
      });
      spawnReactBubblesNorm(nx, ny, 7 + tLvl * 3, 0.028, 0.9 + tLvl * 0.16);
      spawnPlanktonBurstNorm(nx, ny, 6 + tLvl * 3, 0.85 + tLvl * 0.18);

      if (vfx) {
        const safeY = Math.max(py, lastH * WATER_Y + 4);
        vfx.spawnParticles(px, safeY, {
          count: 8 + tLvl * 3,
          kind: 'bubble',
          color: '#39e6d4',
          accent: '#d9fffc',
          speed: 95 + tLvl * 24,
          spread: Math.PI * 1.15,
          dir: -Math.PI * 0.5,
          grav: -85,
          size: 4.5 + tLvl * 0.6,
          life: 0.95,
        });
        vfx.spawnParticles(px, safeY, {
          count: 6 + tLvl * 2,
          kind: 'spark',
          color: '#d9fffc',
          accent: '#39e6d4',
          speed: 145 + tLvl * 32,
          spread: Math.PI * 1.25,
          dir: -Math.PI * 0.5,
          grav: 160,
          size: 3.6,
          life: 0.52,
        });
      }
    },

    onCatch(catchObj, x, y, vfx = null) {
      const [px, py] = toPx(x, y);
      const nx = clamp(px / lastW, 0.22, 0.98);
      const ny = clamp(py / lastH, WATER_Y + 0.008, 0.97);
      const tier = catchObj?.species?.tier ?? catchObj?.tier ?? 1;

      // Bioluminescent abyssal shimmer at catch emergence
      addBloomNorm(nx, ny, {
        r: 48 + tier * 15,
        dur: 0.95 + tier * 0.12,
        color: tier >= 4 ? '#7efff5' : '#39e6d4',
        alpha: 0.55,
      });
      spawnReactBubblesNorm(nx, ny, 5 + tier * 3, 0.032, 1.0 + tier * 0.15);

      // Epic+ catch (tier >= 3): flare hydrothermal vents brightly & surge rising bubble streams!
      if (tier >= 3) {
        ventFlare = Math.min(1.65, ventFlare + 0.9 + (tier - 3) * 0.35);

        // Surge rising bubble streams from crystal vents & underwater pool fissures
        for (let i = 0; i < CORAL_VENTS.length; i++) {
          const cv = CORAL_VENTS[i];
          spawnReactBubblesNorm(cv.x, cv.y, 3 + Math.min(3, tier - 2), 0.02, 1.18);
        }
        for (let i = 0; i < POOL_VENT_X.length; i++) {
          addRippleNorm(POOL_VENT_X[i], rnd(WATER_Y + 0.03, 0.83), {
            rx: 26 + tier * 4,
            ry: 8 + tier * 1.2,
            dur: 1.05,
            color: '#d9fffc',
            accent: '#39e6d4',
            lw: 1.9,
            doubleRing: true,
          });
        }

        if (vfx) {
          // Burst hot volcanic embers from the primary left & mid hydrothermal vents
          for (let vi = 0; vi < 2; vi++) {
            const v = THERMAL_VENTS[vi];
            vfx.spawnParticles(v.x * lastW, v.y * lastH, {
              count: 8 + (tier - 3) * 4,
              kind: 'ember',
              color: '#ff8c2e',
              accent: '#fff0a6',
              speed: 115 + tier * 18,
              spread: 0.9,
              dir: -Math.PI * 0.46,
              grav: -65,
              size: 4.2,
              life: 1.15,
            });
          }
          // Glowing bioluminescent bubbles rising from the catch spot
          vfx.spawnParticles(px, Math.max(py, lastH * WATER_Y + 4), {
            count: 10 + tier * 2,
            kind: 'bubble',
            color: '#39e6d4',
            accent: '#d9fffc',
            speed: 120,
            spread: Math.PI * 0.9,
            dir: -Math.PI * 0.5,
            grav: -105,
            size: 5.2,
            life: 1.1,
          });
        }
      }
    },

    onPointerClick(nx, ny, W, H, vfx = null) {
      if (W > 0) lastW = W;
      if (H > 0) lastH = H;
      const px = nx * lastW;

      // 1. Clicking the cavern water: glowing bioluminescent ripples & disturbed glowing plankton sparks!
      if (ny >= WATER_Y - 0.008 && nx >= 0.20) {
        const wyNorm = Math.max(ny, WATER_Y + 0.010);
        const wyPx = wyNorm * lastH;

        addBloomNorm(nx, wyNorm, {
          r: 54,
          dur: 0.92,
          color: '#3ff5e6',
          alpha: 0.58,
        });
        addRippleNorm(nx, wyNorm, {
          rx: 46,
          ry: 15,
          dur: 1.05,
          color: '#e0fffd',
          accent: '#39e6d4',
          lw: 2.3,
          doubleRing: true,
        });
        spawnPlanktonBurstNorm(nx, wyNorm, 14, 1.0);
        spawnReactBubblesNorm(nx, wyNorm, 6, 0.022, 0.85);

        if (vfx) {
          const safeRippleY = Math.max(wyPx, lastH * WATER_Y + 18);
          vfx.spawnRipple(px, safeRippleY, {
            rx: 52,
            ry: 17,
            dur: 0.95,
            color: '#d9fffc',
            accent: '#39e6d4',
            lw: 2.4,
            doubleRing: true,
          });
          vfx.spawnParticles(px, wyPx, {
            count: 10,
            kind: 'spark',
            color: '#d9fffc',
            accent: '#39e6d4',
            speed: 115,
            spread: Math.PI * 1.15,
            dir: -Math.PI * 0.5,
            grav: 65,
            size: 3.4,
            life: 0.62,
          });
          vfx.spawnParticles(px, wyPx, {
            count: 6,
            kind: 'bubble',
            color: '#39e6d4',
            accent: '#d9fffc',
            speed: 78,
            spread: Math.PI * 0.85,
            dir: -Math.PI * 0.5,
            grav: -90,
            size: 4.0,
            life: 0.9,
          });
        }
        return;
      }

      // 2. Clicking the brass pier lantern: cozy golden flare & swirling warm dust motes
      if (Math.hypot((nx - LANTERN_X) * 1.25, ny - LANTERN_Y) < 0.09) {
        lanternBoost = 1.0;
        spawnWarmMoteSwirl(14);
        if (vfx) {
          vfx.spawnKira(LANTERN_X * lastW, LANTERN_FLAME_Y * lastH, {
            count: 4,
            radius: 10,
            color: '#fff4c2',
            accent: '#ffad42',
            spread: 24,
            life: 0.65,
          });
        }
        return;
      }

      // 3. Clicking glowing cyan coral clusters along the rock shelf: disturb extra bubble column
      for (let i = 0; i < CORAL_VENTS.length; i++) {
        const cv = CORAL_VENTS[i];
        if (Math.hypot(nx - cv.x, ny - cv.y) < cv.r * 1.25) {
          spawnReactBubblesNorm(cv.x, cv.y, 9, 0.022, 1.05);
          spawnPlanktonBurstNorm(cv.x, cv.y, 8, 0.8);
          if (vfx) {
            vfx.spawnParticles(cv.x * lastW, cv.y * lastH, {
              count: 8,
              kind: 'bubble',
              color: '#5cf7ec',
              accent: '#d9fffc',
              speed: 85,
              spread: 0.9,
              dir: -Math.PI * 0.5,
              grav: -95,
              size: 4.2,
              life: 1.0,
            });
          }
          break;
        }
      }
    },
  };
}

export default createSpotRenderer;
