// Spot 1: 静谧苇塘 (Tranquil Reed Pond)
// Makoto Shinkai / anime living environment renderer tailored pixel-accurately to spot1_reed.webp:
//   - Upper-left sunlit bamboo canopy & sakura tree (sun bloom ~ 0.20, 0.14; diagonal rays)
//   - Far treeline & cottage bank hugging waterline at waterY = 0.618 with feathered morning mist
//   - Perspective-foreshortened emerald-turquoise water caustics & sunlit cloud-reflection glints
//   - 5 translucent articulated underwater koi/carp shadows with splash scatter & bobber curiosity
//   - Gentle concentric breathing ripples anchored to the artwork's exact lily-pad clusters
//   - 3 iridescent hovering/darting/water-skimming dragonflies with gossamer wing-flutter
//   - Tumbling 3D-oscillating sakura petals & slender bamboo leaves + sunlit golden pollen motes
//   - Softly swaying bottom-left foreground reeds & whisper top-left bamboo shadow tips

import {
  drawGodRays,
  drawWaterCaustics,
  drawAnimeRipple,
  INK,
  TAU,
  clamp,
  lerp,
  easeOutCubic,
  easeInCubic,
  hash2,
} from '../vfxEngine.js';

const WATER_Y = 0.618;
const DOCK_X = 0.24;
const DOCK_Y = 0.612;

// Exact lily-pad positions sampled from spot1_reed.webp so breathing ripples hug the painted pads
const LILY_PADS = [
  { nx: 0.245, ny: 0.806, rx: 28, phase: 0.2, period: 5.4 },
  { nx: 0.422, ny: 0.808, rx: 26, phase: 2.1, period: 4.9 },
  { nx: 0.285, ny: 0.928, rx: 38, phase: 3.7, period: 5.8 },
  { nx: 0.392, ny: 0.872, rx: 34, phase: 1.4, period: 5.2 },
  { nx: 0.416, ny: 0.962, rx: 46, phase: 4.6, period: 6.2 },
  { nx: 0.512, ny: 0.946, rx: 44, phase: 0.9, period: 5.6 },
  { nx: 0.868, ny: 0.858, rx: 36, phase: 2.8, period: 5.1 },
  { nx: 0.916, ny: 0.896, rx: 40, phase: 4.1, period: 5.7 },
];

// Soft morning mist plumes drifting along the distant sakura treeline & horizon
const MIST_PLUMES = [
  { x0: 0.36, y: 0.606, rx: 0.17, ry: 0.044, speed: 0.0052, alpha: 0.16, tint: 'rgba(242, 255, 252, 1)' },
  { x0: 0.56, y: 0.614, rx: 0.21, ry: 0.048, speed: 0.0041, alpha: 0.14, tint: 'rgba(235, 252, 255, 1)' },
  { x0: 0.78, y: 0.602, rx: 0.19, ry: 0.042, speed: 0.0058, alpha: 0.15, tint: 'rgba(255, 248, 252, 1)' },
  { x0: 0.94, y: 0.616, rx: 0.18, ry: 0.045, speed: 0.0036, alpha: 0.13, tint: 'rgba(238, 254, 250, 1)' },
  { x0: 0.47, y: 0.588, rx: 0.15, ry: 0.036, speed: 0.0064, alpha: 0.11, tint: 'rgba(255, 252, 238, 1)' },
  { x0: 0.70, y: 0.594, rx: 0.16, ry: 0.038, speed: 0.0047, alpha: 0.11, tint: 'rgba(240, 252, 255, 1)' },
];

// Foreground bottom-left reed blades positioned strictly within nx < 0.17, ny > 0.72 (away from Koma)
const FOREGROUND_REEDS = [
  { baseX: -0.008, h: 0.26, lean: 0.075, width: 6.2, phase: 0.2, freq: 1.45, tone: 'deep' },
  { baseX: 0.015, h: 0.23, lean: 0.095, width: 5.4, phase: 1.1, freq: 1.62, tone: 'mid' },
  { baseX: 0.034, h: 0.28, lean: 0.068, width: 5.8, phase: 2.0, freq: 1.38, tone: 'lit' },
  { baseX: 0.058, h: 0.20, lean: 0.088, width: 4.8, phase: 2.9, freq: 1.78, tone: 'deep' },
  { baseX: 0.078, h: 0.24, lean: 0.072, width: 5.0, phase: 0.7, freq: 1.54, tone: 'lit' },
  { baseX: 0.104, h: 0.17, lean: 0.062, width: 4.2, phase: 3.6, freq: 1.86, tone: 'mid' },
  { baseX: 0.128, h: 0.135, lean: 0.055, width: 3.6, phase: 1.8, freq: 2.04, tone: 'lit' },
];

// Whisper bamboo leaf shadow tips gently swaying at the extreme top-left canopy corner
const TOP_BAMBOO_TIPS = [
  { x: 0.03, y: -0.01, len: 54, ang: 0.78, phase: 0.4, w: 6.2 },
  { x: 0.08, y: -0.015, len: 62, ang: 0.64, phase: 1.6, w: 6.6 },
  { x: 0.14, y: -0.012, len: 48, ang: 0.56, phase: 2.7, w: 5.4 },
];

const MAX_LOCAL_RIPPLES = 24;
const MAX_BURST_FOLIAGE = 36;

function _rnd(a = 1, b) {
  return b === undefined ? Math.random() * a : a + Math.random() * (b - a);
}

function _wrapAngleDiff(target, current) {
  let d = (target - current) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

/** Sunbeam intensity factor in [0, 1] along the diagonal morning light corridor from (0.18, 0.12). */
function _sunCorridorFactor(nx, ny) {
  const idealX = 0.16 + ny * 0.58;
  const dist = Math.abs(nx - idealX);
  const radialSun = Math.hypot((nx - 0.19) * 1.15, ny - 0.14);
  const beam = clamp(1 - dist / 0.34, 0, 1);
  const canopyGlow = clamp(1 - radialSun / 0.38, 0, 1);
  return clamp(Math.max(beam * 0.85, canopyGlow), 0, 1);
}

export function createSpotRenderer() {
  let time = 0;
  let lastW = 960;
  let lastH = 540;
  let breezeGust = 0;
  let catchSunBloom = 0;

  // ── 1. Underwater Koi / Carp Shadows (5 distinct lazy swimmers) ─────────
  const fishStyles = [
    { kind: 'carp', body: 'rgba(13, 66, 86, 0.28)', shadow: 'rgba(7, 42, 62, 0.16)', spot: null, size: 1.05 },
    { kind: 'koi-red', body: 'rgba(218, 108, 66, 0.22)', shadow: 'rgba(10, 52, 74, 0.16)', spot: 'rgba(255, 240, 224, 0.22)', size: 0.96 },
    { kind: 'carp', body: 'rgba(15, 76, 88, 0.25)', shadow: 'rgba(8, 45, 64, 0.14)', spot: null, size: 0.84 },
    { kind: 'koi-gold', body: 'rgba(244, 198, 82, 0.22)', shadow: 'rgba(12, 56, 76, 0.15)', spot: 'rgba(255, 250, 215, 0.24)', size: 0.92 },
    { kind: 'carp', body: 'rgba(12, 62, 82, 0.26)', shadow: 'rgba(7, 40, 60, 0.15)', spot: null, size: 1.12 },
  ];

  const fishes = fishStyles.map((st, idx) => {
    const startX = 0.36 + idx * 0.125 + _rnd(-0.03, 0.03);
    const startY = 0.70 + (idx % 3) * 0.075 + _rnd(-0.015, 0.015);
    const ang = idx % 2 === 0 ? _rnd(-0.4, 0.4) : Math.PI + _rnd(-0.4, 0.4);
    return {
      ...st,
      nx: clamp(startX, 0.28, 0.9),
      ny: clamp(startY, 0.68, 0.91),
      ang,
      targetAng: ang,
      baseSpeed: _rnd(0.016, 0.026),
      speed: _rnd(0.016, 0.026),
      swimPhase: _rnd(TAU),
      turnTimer: _rnd(1.5, 4.5),
      fleeTimer: 0,
      excitement: 0,
      swirlCooldown: 0,
    };
  });

  // ── 2. Iridescent Dragonflies (3 hovering / darting / water-skimming) ───
  const dragonflyPalettes = [
    { body: '#2fe3c4', thorax: '#62f5a6', shade: '#127c78', wing: 'rgba(224, 255, 250, 0.56)', scale: 1.04 },
    { body: '#3ad4ff', thorax: '#58f0d8', shade: '#196f9c', wing: 'rgba(230, 250, 255, 0.54)', scale: 0.94 },
    { body: '#5ae69a', thorax: '#b6f76d', shade: '#1d785a', wing: 'rgba(242, 255, 232, 0.52)', scale: 0.86 },
  ];

  const dragonflies = dragonflyPalettes.map((pal, i) => ({
    ...pal,
    nx: 0.44 + i * 0.18 + _rnd(-0.04, 0.04),
    ny: 0.46 + i * 0.11 + _rnd(-0.04, 0.04),
    vx: 0,
    vy: 0,
    tx: 0.52 + i * 0.15,
    ty: 0.55 + i * 0.08,
    heading: i % 2 === 0 ? 0.18 : Math.PI - 0.18,
    state: i === 0 ? 'hover' : 'dart',
    stateTimer: _rnd(1.2, 2.8),
    skimTouched: false,
    wingPhase: _rnd(TAU),
    bobPhase: _rnd(TAU),
  }));

  // ── 3. Drifting Sakura Petals & Slender Bamboo Leaves (ambient + burst) ─
  function _makeAmbientFoliage(initialScatter = false) {
    const isLeaf = Math.random() < 0.34;
    const fromCanopy = Math.random() < 0.62;
    let nx, ny;
    if (initialScatter) {
      nx = _rnd(0.02, 0.98);
      ny = _rnd(0.02, 0.92);
    } else if (fromCanopy) {
      nx = _rnd(-0.04, 0.34);
      ny = _rnd(-0.04, 0.36);
    } else {
      nx = _rnd(0.18, 0.94);
      ny = _rnd(-0.08, -0.02);
    }
    return {
      kind: isLeaf ? 'leaf' : 'petal',
      nx,
      ny,
      vx: _rnd(0.018, 0.042),
      vy: isLeaf ? _rnd(0.028, 0.052) : _rnd(0.022, 0.044),
      size: isLeaf ? _rnd(7.5, 11.5) : _rnd(4.6, 7.6),
      rot: _rnd(TAU),
      vrot: _rnd(-1.9, 1.9),
      flipPhase: _rnd(TAU),
      flipSpeed: _rnd(2.8, 5.4),
      swayPhase: _rnd(TAU),
      swayFreq: _rnd(1.6, 3.1),
      swayAmp: _rnd(0.012, 0.028),
      landY: _rnd(0.67, 0.97),
      floating: false,
      floatT: 0,
      floatDur: _rnd(1.8, 3.2),
      tintVariant: Math.random(),
    };
  }

  const ambientFoliage = Array.from({ length: 22 }, () => _makeAmbientFoliage(true));
  const burstFoliage = [];

  // ── 4. Warm Golden Sunlit Pollen Dust Motes ─────────────────────────────
  const pollenMotes = Array.from({ length: 28 }, (_, i) => ({
    nx: hash2(i * 7.3, 1.9),
    ny: 0.06 + hash2(i * 3.1, 8.7) * 0.84,
    vx: _rnd(0.004, 0.013),
    vy: _rnd(-0.009, 0.005),
    radius: _rnd(1.3, 3.1),
    phase: _rnd(TAU),
    twinkleFreq: _rnd(1.4, 3.2),
    warmth: Math.random(),
  }));

  // ── 5. Local Surface Ripples (from skimming dragonflies, falling petals, clicks)
  const localRipples = [];

  // ── Coordinate & Spawn Helpers ──────────────────────────────────────────
  function _toNorm(x, y) {
    if (x <= 1.05 && y <= 1.05 && lastW > 10 && lastH > 10) {
      return { nx: clamp(x, 0, 1), ny: clamp(y, 0, 1) };
    }
    return {
      nx: clamp(x / Math.max(1, lastW), 0, 1),
      ny: clamp(y / Math.max(1, lastH), 0, 1),
    };
  }

  function _toPx(x, y) {
    if (x <= 1.05 && y <= 1.05 && lastW > 10 && lastH > 10) {
      return { px: x * lastW, py: y * lastH };
    }
    return { px: x, py: y };
  }

  function _pushLocalRipple(nx, ny, rx = 30, dur = 1.05, alpha = 0.65, doubleRing = true) {
    if (ny < WATER_Y) return;
    if (localRipples.length >= MAX_LOCAL_RIPPLES) localRipples.shift();
    localRipples.push({
      nx,
      ny,
      rx,
      ry: rx * 0.3,
      t: 0,
      dur,
      alpha,
      doubleRing,
    });
  }

  function _spawnBurstFoliage(nx, ny, count = 3, power = 1, leafChance = 0.36) {
    const n = clamp(Math.round(count), 1, 16);
    for (let i = 0; i < n; i++) {
      if (burstFoliage.length >= MAX_BURST_FOLIAGE) burstFoliage.shift();
      const isLeaf = Math.random() < leafChance;
      const spreadAng = -Math.PI * 0.5 + _rnd(-1.05, 1.05);
      const spd = _rnd(0.08, 0.21) * power;
      burstFoliage.push({
        kind: isLeaf ? 'leaf' : 'petal',
        nx: clamp(nx + _rnd(-0.025, 0.025), 0.02, 0.98),
        ny: clamp(ny + _rnd(-0.02, 0.01), 0.05, 0.95),
        vx: Math.cos(spreadAng) * spd + _rnd(0.01, 0.04),
        vy: Math.sin(spreadAng) * spd * 1.15 - 0.05 * power,
        grav: isLeaf ? 0.14 : 0.11,
        size: isLeaf ? _rnd(7.5, 11.2) : _rnd(5.0, 8.2),
        rot: _rnd(TAU),
        vrot: _rnd(-5.5, 5.5),
        flipPhase: _rnd(TAU),
        flipSpeed: _rnd(4.5, 8.2),
        swayPhase: _rnd(TAU),
        swayFreq: _rnd(3.2, 5.4),
        t: 0,
        dur: _rnd(1.5, 2.7),
        tintVariant: Math.random(),
      });
    }
  }

  function _scatterFish(nx, ny, radius = 0.24, intensity = 1) {
    for (let i = 0; i < fishes.length; i++) {
      const f = fishes[i];
      const dx = f.nx - nx;
      const dy = (f.ny - ny) * 1.45; // compensate aspect foreshortening
      const d = Math.hypot(dx, dy);
      if (d < radius) {
        const proximity = clamp(1 - d / radius, 0.2, 1);
        const awayAng = d > 0.004 ? Math.atan2(dy * 0.65, dx) : _rnd(TAU);
        f.targetAng = awayAng + _rnd(-0.35, 0.35);
        f.fleeTimer = Math.max(f.fleeTimer, (0.9 + proximity * 1.1) * clamp(intensity, 0.7, 1.6));
        f.excitement = Math.max(f.excitement, clamp(proximity * intensity, 0.45, 1.3));
        f.speed = f.baseSpeed * (2.6 + proximity * 2.2);
        if (f.swirlCooldown <= 0) {
          _pushLocalRipple(f.nx, f.ny, 20 + proximity * 12, 0.72, 0.36, false);
          f.swirlCooldown = 0.55;
        }
      }
    }
  }

  function _pickDragonflyTarget(d, preferSkim = false) {
    // Keep away from Koma's upper-left dock silhouette (nx ~ 0.15..0.32, ny ~ 0.40..0.64)
    for (let tries = 0; tries < 6; tries++) {
      const tx = _rnd(0.34, 0.93);
      const ty = preferSkim ? _rnd(0.71, 0.88) : _rnd(0.32, 0.84);
      const distKoma = Math.hypot((tx - DOCK_X) * 1.4, ty - (DOCK_Y - 0.1));
      if (distKoma > 0.22) {
        d.tx = tx;
        d.ty = ty;
        return;
      }
    }
    d.tx = _rnd(0.45, 0.9);
    d.ty = preferSkim ? 0.78 : 0.52;
  }

  // ── Update Step ─────────────────────────────────────────────────────────
  function update(rawDt, ctx = {}) {
    const dt = clamp(Number(rawDt) || 0, 0, 0.05);
    if (ctx.W > 0) lastW = ctx.W;
    if (ctx.H > 0) lastH = ctx.H;
    time = typeof ctx.t === 'number' ? ctx.t : time + dt;

    breezeGust = Math.max(0, breezeGust - dt * 0.65);
    catchSunBloom = Math.max(0, catchSunBloom - dt * 0.85);

    const feverBoost = ctx.feverActive ? 1.28 : 1.0;
    const windX = (0.022 + Math.sin(time * 0.42) * 0.011 + Math.sin(time * 1.13) * 0.004 + breezeGust * 0.055) * feverBoost;
    const pointer = ctx.pointer || null;
    const bobbers = Array.isArray(ctx.bobbers) ? ctx.bobbers : null;

    // 1. Step underwater koi/carp shadows
    for (let i = 0; i < fishes.length; i++) {
      const f = fishes[i];
      if (f.swirlCooldown > 0) f.swirlCooldown = Math.max(0, f.swirlCooldown - dt);

      if (f.fleeTimer > 0) {
        f.fleeTimer = Math.max(0, f.fleeTimer - dt);
        f.excitement = lerp(f.excitement, 0.25, clamp(dt * 1.8, 0, 1));
        f.speed = lerp(f.speed, f.baseSpeed * 1.1, clamp(dt * 2.2, 0, 1));
      } else {
        f.excitement = lerp(f.excitement, 0, clamp(dt * 2.0, 0, 1));
        f.speed = lerp(f.speed, f.baseSpeed, clamp(dt * 1.6, 0, 1));
        f.turnTimer -= dt;
        if (f.turnTimer <= 0) {
          f.turnTimer = _rnd(2.2, 5.2);
          // Occasional gentle curiosity toward a waiting bobber
          if (i === 1 && bobbers && bobbers.length > 0 && Math.random() < 0.45) {
            const b = bobbers[0];
            const bx = b?.xNorm ?? (typeof b?.x === 'number' ? b.x / Math.max(1, lastW) : 0.6);
            const by = b?.yNorm ?? (typeof b?.y === 'number' ? b.y / Math.max(1, lastH) : 0.78);
            if (bx > 0.36 && by > WATER_Y + 0.05) {
              f.targetAng = Math.atan2((by - f.ny) * 0.75, bx - f.nx) + _rnd(-0.4, 0.4);
            } else {
              f.targetAng += _rnd(-0.9, 0.9);
            }
          } else {
            f.targetAng += _rnd(-1.05, 1.05);
          }
        }
      }

      // Soft boundary steering to stay cleanly inside sunlit open pond (avoiding dock pilings)
      let steerX = Math.cos(f.targetAng);
      let steerY = Math.sin(f.targetAng);
      if (f.nx < 0.31) steerX += (0.31 - f.nx) * 9;
      if (f.nx > 0.91) steerX -= (f.nx - 0.91) * 9;
      if (f.ny < 0.675) steerY += (0.675 - f.ny) * 14;
      if (f.ny > 0.925) steerY -= (f.ny - 0.925) * 14;
      // Gently skirt around dock shadow pilings (nx < 0.39, ny < 0.76)
      if (f.nx < 0.41 && f.ny < 0.765) {
        steerX += 1.4;
        steerY += 0.9;
      }

      const desiredAng = Math.atan2(steerY, steerX);
      const turnRate = f.fleeTimer > 0 ? 7.5 : 1.75;
      f.ang += _wrapAngleDiff(desiredAng, f.ang) * clamp(dt * turnRate, 0, 1);

      const curSpeed = f.speed * (0.88 + 0.16 * Math.sin(f.swimPhase * 0.5));
      f.nx = clamp(f.nx + Math.cos(f.ang) * curSpeed * dt, 0.24, 0.95);
      f.ny = clamp(f.ny + Math.sin(f.ang) * curSpeed * 0.56 * dt, 0.665, 0.94);
      f.swimPhase += dt * (4.8 + f.excitement * 9.5);
    }

    // 2. Step iridescent dragonflies
    for (let i = 0; i < dragonflies.length; i++) {
      const d = dragonflies[i];
      d.wingPhase += dt * (d.state === 'hover' ? 88 : 108);
      d.bobPhase += dt * 3.8;
      d.stateTimer -= dt;

      // Playful reaction if pointer nears a hovering dragonfly
      if (pointer && d.state === 'hover') {
        const pd = Math.hypot(pointer.x - d.nx, pointer.y - d.ny);
        if (pd < 0.085) {
          d.state = 'dart';
          d.stateTimer = 1.4;
          _pickDragonflyTarget(d, false);
        }
      }

      if (d.state === 'hover') {
        // Gentle figure-8 hover with crisp station-keeping
        d.vx *= Math.pow(0.84, dt * 60);
        d.vy *= Math.pow(0.84, dt * 60);
        d.nx += (d.vx + Math.sin(d.bobPhase * 0.7) * 0.005) * dt;
        d.ny += (d.vy + Math.cos(d.bobPhase * 1.15) * 0.007) * dt;
        if (d.stateTimer <= 0) {
          const doSkim = Math.random() < 0.38;
          d.state = doSkim ? 'skim' : 'dart';
          d.skimTouched = false;
          d.stateTimer = doSkim ? 2.4 : 2.1;
          _pickDragonflyTarget(d, doSkim);
        }
      } else {
        const dx = d.tx - d.nx;
        const dy = d.ty - d.ny;
        const dist = Math.hypot(dx, dy);
        const maxSpd = d.state === 'skim' ? 0.30 : 0.34;
        if (dist > 0.018 && d.stateTimer > 0) {
          const pull = clamp(dist * 5.2, 0.35, 1.45) * maxSpd;
          const aimX = (dx / dist) * pull;
          const aimY = (dy / dist) * pull;
          d.vx = lerp(d.vx, aimX, clamp(dt * 6.5, 0, 1));
          d.vy = lerp(d.vy, aimY, clamp(dt * 6.5, 0, 1));
          d.nx += d.vx * dt;
          d.ny += d.vy * dt;
          const velAng = Math.atan2(d.vy, d.vx);
          d.heading += _wrapAngleDiff(velAng, d.heading) * clamp(dt * 11, 0, 1);
        } else {
          if (d.state === 'skim' && !d.skimTouched && d.ny > WATER_Y + 0.04) {
            d.skimTouched = true;
            _pushLocalRipple(d.nx, d.ny + 0.01, 24, 0.95, 0.58, true);
            if (ctx.vfx && typeof ctx.vfx.spawnRipple === 'function') {
              ctx.vfx.spawnRipple(d.nx * lastW, (d.ny + 0.01) * lastH, {
                rx: 26,
                ry: 8.5,
                dur: 0.82,
                color: '#f7ffff',
                accent: '#6ee2df',
                lw: 1.7,
                doubleRing: false,
              });
            }
            // Swift upward rebound right after kissing the water surface
            d.state = 'dart';
            d.stateTimer = 1.6;
            d.tx = clamp(d.nx + _rnd(-0.18, 0.22), 0.36, 0.92);
            d.ty = _rnd(0.36, 0.58);
          } else {
            d.state = 'hover';
            d.stateTimer = _rnd(1.3, 3.1);
            // Settle into graceful slight tilt while hovering
            const restAng = Math.cos(d.heading) >= 0 ? _rnd(-0.22, 0.16) : Math.PI + _rnd(-0.16, 0.22);
            d.heading += _wrapAngleDiff(restAng, d.heading) * 0.35;
          }
        }
      }

      d.nx = clamp(d.nx, 0.26, 0.96);
      d.ny = clamp(d.ny, 0.18, 0.90);
    }

    // 3. Step ambient sakura petals & bamboo leaves
    for (let i = 0; i < ambientFoliage.length; i++) {
      const f = ambientFoliage[i];
      if (f.floating) {
        f.floatT += dt;
        f.nx += windX * 0.26 * dt;
        f.ny += Math.sin(time * 2.1 + f.swayPhase) * 0.002 * dt;
        f.rot += 0.18 * dt;
        if (f.floatT >= f.floatDur || f.nx > 1.04) {
          ambientFoliage[i] = _makeAmbientFoliage(false);
        }
        continue;
      }

      f.flipPhase += f.flipSpeed * dt;
      f.swayPhase += f.swayFreq * dt;
      const sway = Math.sin(f.swayPhase) * f.swayAmp;
      f.nx += (f.vx + windX + sway) * dt;
      f.ny += (f.vy + Math.cos(f.swayPhase * 0.8) * 0.009) * dt;
      f.rot += (f.vrot + Math.sin(f.swayPhase) * 0.9) * dt;

      if (f.ny >= f.landY && f.nx > 0.22 && f.nx < 0.96 && f.landY > WATER_Y + 0.04) {
        // Gentle touch-down onto pond surface with tiny whisper ripple
        f.floating = true;
        f.floatT = 0;
        if (Math.random() < 0.42) {
          _pushLocalRipple(f.nx, f.ny, 14 + f.size * 0.7, 0.85, 0.34, false);
        }
      } else if (f.nx > 1.06 || f.ny > 1.06) {
        ambientFoliage[i] = _makeAmbientFoliage(false);
      }
    }

    // 4. Step burst petals & leaves (kicked up by splashes or rare catches)
    let wBurst = 0;
    for (let i = 0; i < burstFoliage.length; i++) {
      const b = burstFoliage[i];
      b.t += dt;
      if (b.t >= b.dur) continue;
      const drag = Math.pow(0.955, dt * 60);
      b.vx = b.vx * drag + windX * 0.45 * dt;
      b.vy = b.vy * drag + b.grav * dt;
      b.flipPhase += b.flipSpeed * dt;
      b.swayPhase += b.swayFreq * dt;
      b.nx += (b.vx + Math.sin(b.swayPhase) * 0.025) * dt;
      b.ny += b.vy * dt;
      b.rot += b.vrot * dt;
      burstFoliage[wBurst++] = b;
    }
    burstFoliage.length = wBurst;

    // 5. Step warm golden pollen dust motes
    for (let i = 0; i < pollenMotes.length; i++) {
      const m = pollenMotes[i];
      m.nx += (m.vx + windX * 0.22 + Math.sin(time * 0.7 + m.phase) * 0.004) * dt;
      m.ny += (m.vy + Math.cos(time * 0.65 + m.phase) * 0.005) * dt;
      if (m.nx > 1.03) m.nx = -0.02;
      if (m.nx < -0.03) m.nx = 1.02;
      if (m.ny < 0.02) m.ny = 0.90;
      if (m.ny > 0.94) m.ny = 0.06;
    }

    // 6. Step local pond ripples
    let wRip = 0;
    for (let i = 0; i < localRipples.length; i++) {
      const r = localRipples[i];
      r.t += dt;
      if (r.t < r.dur) localRipples[wRip++] = r;
    }
    localRipples.length = wRip;
  }

  // ── Drawing Helpers ─────────────────────────────────────────────────────

  function _clipOpenWater(g, W, H, waterTop) {
    // Excludes the left wooden dock deck & pilings (nx < 0.386, ny < 0.718) so caustics,
    // fish shadows, and surface glints stay strictly on pond water — never over wood planks.
    const dockRight = W * 0.386;
    const underDockY = H * 0.718;
    g.beginPath();
    g.moveTo(dockRight, waterTop);
    g.lineTo(W, waterTop);
    g.lineTo(W, H);
    g.lineTo(W * 0.08, H);
    g.lineTo(W * 0.08, underDockY);
    g.lineTo(dockRight, underDockY);
    g.closePath();
    g.clip();
  }

  function _drawMorningMist(g, W, H, t, waterTop) {
    g.save();

    // 1. Ultra-soft feathered atmospheric mist hugging far treeline & shoreline (zero hard edge,
    //    horizontally feathered away from the dark foreground bamboo on the far left)
    const horizonMistPlumes = [
      { cx: 0.64, cy: 0.612, rx: 0.44, ry: 0.068, alpha: 0.145 },
      { cx: 0.84, cy: 0.606, rx: 0.32, ry: 0.056, alpha: 0.115 },
    ];
    for (let i = 0; i < horizonMistPlumes.length; i++) {
      const hm = horizonMistPlumes[i];
      const cx = hm.cx * W;
      const cy = hm.cy * H;
      const rx = hm.rx * W;
      const ry = hm.ry * H;
      g.save();
      g.translate(cx, cy);
      g.scale(1, Math.max(0.1, ry / Math.max(1, rx)));
      const rg = g.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
      rg.addColorStop(0, 'rgba(242, 255, 252, 1)');
      rg.addColorStop(0.55, 'rgba(234, 252, 250, 0.58)');
      rg.addColorStop(1, 'rgba(234, 252, 250, 0)');
      g.globalAlpha = hm.alpha;
      g.fillStyle = rg;
      g.beginPath();
      g.arc(0, 0, rx, 0, TAU);
      g.fill();
      g.restore();
    }

    // 2. Drifting feathered elliptical mist wisps along the far bank
    for (let i = 0; i < MIST_PLUMES.length; i++) {
      const m = MIST_PLUMES[i];
      const span = 0.86;
      const rawX = ((m.x0 - 0.24 + t * m.speed) % span + span) % span;
      const cx = (0.24 + rawX) * W;
      const cy = m.y * H + Math.sin(t * 0.48 + i * 1.9) * H * 0.005;
      const rx = m.rx * W;
      const ry = m.ry * H;
      const edgeFade = clamp(Math.min((rawX) / 0.14, (span - rawX) / 0.14), 0, 1);
      const pulse = 0.82 + 0.18 * Math.sin(t * 0.55 + i * 2.3);

      g.save();
      g.translate(cx, cy);
      g.scale(1, Math.max(0.12, ry / Math.max(1, rx)));
      const rg = g.createRadialGradient(0, 0, rx * 0.06, 0, 0, rx);
      rg.addColorStop(0, m.tint);
      rg.addColorStop(0.55, m.tint);
      rg.addColorStop(1, 'rgba(240, 255, 252, 0)');
      g.globalAlpha = m.alpha * edgeFade * pulse;
      g.fillStyle = rg;
      g.beginPath();
      g.arc(0, 0, rx, 0, TAU);
      g.fill();
      g.restore();
    }

    // 3. Soft warm morning light kiss right where sun hits the far waterline mist
    const kissX = W * 0.56;
    const kissY = waterTop + H * 0.005;
    const kissR = W * 0.26;
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.translate(kissX, kissY);
    g.scale(1, 0.2);
    const kg = g.createRadialGradient(0, 0, 0, 0, 0, kissR);
    kg.addColorStop(0, 'rgba(255, 252, 224, 0.16)');
    kg.addColorStop(0.55, 'rgba(182, 252, 240, 0.07)');
    kg.addColorStop(1, 'rgba(182, 252, 240, 0)');
    g.fillStyle = kg;
    g.beginPath();
    g.arc(0, 0, kissR, 0, TAU);
    g.fill();
    g.restore();

    g.restore();
  }

  function _drawUnderwaterFish(g, W, H, t, waterTop) {
    const scBase = clamp(W / 960, 0.72, 1.35);
    g.save();
    _clipOpenWater(g, W, H, waterTop);

    for (let i = 0; i < fishes.length; i++) {
      const f = fishes[i];
      const fx = f.nx * W;
      const fy = f.ny * H;
      const depth = clamp((f.ny - WATER_Y) / (1 - WATER_Y), 0, 1);
      const persp = (0.58 + depth * 0.62) * f.size * scBase;
      const len = 24 * persp;
      const wid = 5.4 * persp;

      // Subtle dorsal sunlight glint when swimming through sunlit pond corridor
      const sunHit = _sunCorridorFactor(f.nx, f.ny);
      const wag = Math.sin(f.swimPhase) * (0.24 + f.excitement * 0.22);
      const tailWag = Math.sin(f.swimPhase - 0.9) * (0.42 + f.excitement * 0.34);

      const drawSilhouette = (ox, oy, fillCol, withMarkings) => {
        g.save();
        g.translate(fx + ox, fy + oy);
        g.rotate(f.ang);
        g.scale(1, 0.76); // perspective foreshortening viewed through water surface

        // Articulated curved carp/koi body spine
        const tailX = -len * 0.78;
        const tailY = tailWag * len * 0.26;
        const midY = wag * len * 0.12;

        // Soft paired pectoral fins rowing gently
        const finRow = Math.sin(f.swimPhase * 0.5) * 0.22;
        g.fillStyle = fillCol;
        g.beginPath();
        g.ellipse(len * 0.12, -wid * 1.05, len * 0.22, wid * 0.42, -0.55 + finRow, 0, TAU);
        g.ellipse(len * 0.12, wid * 1.05, len * 0.22, wid * 0.42, 0.55 - finRow, 0, TAU);
        g.fill();

        // Main streamlined curved fish torso
        g.beginPath();
        g.moveTo(len * 0.62, 0); // snout
        g.bezierCurveTo(len * 0.38, -wid * 1.08 + midY * 0.3, -len * 0.18, -wid * 0.92 + midY, tailX, tailY - wid * 0.22);
        // Forked caudal tail fin
        g.lineTo(tailX - len * 0.42, tailY - wid * 1.15 - tailWag * len * 0.14);
        g.quadraticCurveTo(tailX - len * 0.2, tailY, tailX - len * 0.42, tailY + wid * 1.15 - tailWag * len * 0.14);
        g.lineTo(tailX, tailY + wid * 0.22);
        g.bezierCurveTo(-len * 0.18, wid * 0.92 + midY, len * 0.38, wid * 1.08 + midY * 0.3, len * 0.62, 0);
        g.closePath();
        g.fill();

        if (withMarkings) {
          // Soft mottled koi dorsal markings or subtle sunlight shimmer on back
          if (f.spot) {
            g.fillStyle = f.spot;
            g.beginPath();
            g.ellipse(len * 0.14, midY * 0.35, len * 0.24, wid * 0.56, 0.1, 0, TAU);
            g.ellipse(-len * 0.22, midY * 0.75, len * 0.16, wid * 0.4, -0.15, 0, TAU);
            g.fill();
          }
          if (sunHit > 0.25) {
            g.fillStyle = `rgba(215, 255, 245, ${0.14 * sunHit})`;
            g.beginPath();
            g.ellipse(len * 0.18, -wid * 0.18, len * 0.26, wid * 0.34, 0, 0, TAU);
            g.fill();
          }
        }

        g.restore();
      };

      // Deeper cast waterbed shadow slightly offset down-right from upper-left sun
      drawSilhouette(4.5 * persp, 6.2 * persp, f.shadow, false);
      // Translucent submerged carp/koi body
      drawSilhouette(0, 0, f.body, true);
    }

    g.restore();
  }

  function _drawWaterSurfaceAndCaustics(g, W, H, t, waterTop, ctx) {
    const waterH = H - waterTop;
    if (waterH <= 4) return;
    const sc = clamp(W / 960, 0.75, 1.35);
    const bloomEase = easeOutCubic(clamp(catchSunBloom, 0, 1));

    g.save();
    _clipOpenWater(g, W, H, waterTop);

    // 1. Soft feathered sunlit aquamarine pool radiance (zero flat rectangles!)
    const sunPoolX = W * 0.65;
    const sunPoolY = waterTop + waterH * 0.42;
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.translate(sunPoolX, sunPoolY);
    g.scale(1, 0.36);
    const poolR = W * 0.42;
    const poolGrad = g.createRadialGradient(0, 0, poolR * 0.04, 0, 0, poolR);
    const feverGlow = ctx.feverActive ? 0.13 : 0.085;
    poolGrad.addColorStop(0, `rgba(175, 255, 244, ${feverGlow + bloomEase * 0.08})`);
    poolGrad.addColorStop(0.48, `rgba(92, 238, 224, ${feverGlow * 0.55})`);
    poolGrad.addColorStop(1, 'rgba(60, 210, 200, 0)');
    g.fillStyle = poolGrad;
    g.beginPath();
    g.arc(0, 0, poolR, 0, TAU);
    g.fill();
    g.restore();

    // 2. Subtle feathered active-bait underwater aura (organic radial bloom, never a rect)
    const activeBaits = ctx.activeBaits;
    if (activeBaits && activeBaits.length > 0) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      const bx = W * 0.62;
      const by = waterTop + waterH * 0.44;
      g.translate(bx, by);
      g.scale(1, 0.32);
      const br = W * 0.30;
      const bg = g.createRadialGradient(0, 0, 0, 0, 0, br);
      bg.addColorStop(0, 'rgba(130, 252, 232, 0.11)');
      bg.addColorStop(0.55, 'rgba(255, 216, 155, 0.06)');
      bg.addColorStop(1, 'rgba(255, 216, 155, 0)');
      g.fillStyle = bg;
      g.beginPath();
      g.arc(0, 0, br, 0, TAU);
      g.fill();
      g.restore();
    }

    // 3. Perspective-foreshortened emerald-turquoise water caustics (via vfxEngine primitive)
    g.save();
    g.globalCompositeOperation = 'lighter';
    drawWaterCaustics(g, W * 0.18, waterTop + 3, W * 0.84, waterH - 4, {
      time: t * 0.72,
      color: 'rgba(104, 248, 232, 0.16)',
      scale: 1.02 * sc,
      rows: 7,
      shimmer: 0.92,
    });

    // Brighter warm-gold sunlit caustic ribbons concentrated across the sunlit open pond
    drawWaterCaustics(g, W * 0.35, waterTop + 5, W * 0.65, waterH - 6, {
      time: t * 0.88 + 1.9,
      color: `rgba(255, 252, 224, ${0.19 + bloomEase * 0.08})`,
      scale: 0.84 * sc,
      rows: 6,
      shimmer: 1.18,
    });
    g.restore();

    // 4. Organic curved specular wave ribbons & cloud/sakura reflection glints
    g.save();
    g.globalCompositeOperation = 'lighter';
    const pointer = ctx.pointer || null;
    for (let i = 0; i < 24; i++) {
      const h0 = hash2(i * 11.7, 3.3);
      const h1 = hash2(i * 5.3, 9.1);
      const h2 = hash2(i * 17.9, 2.1);

      // Perspective depth distribution: denser near horizon, wider toward bottom
      const u = (i + 0.35) / 24;
      const depth = u * u;
      const ry = waterTop + 5 + depth * (waterH - 12);
      const persp = 0.28 + depth * 1.05;

      // Keep clear of dark far-left corner beneath dock pilings unless deep enough
      const minNx = depth < 0.32 ? 0.37 : 0.22;
      const spanNx = 0.98 - minNx;
      const drift = (t * (0.008 + depth * 0.016) * (i % 2 === 0 ? 1 : -0.65) + h0) % 1;
      const nx = minNx + ((drift + 1) % 1) * spanNx;
      const cx = nx * W;

      // Stronger shimmer along the sunlit center-right cumulus reflection corridor (0.52..0.82)
      const cloudCorridor = clamp(1 - Math.abs(nx - 0.67) / 0.25, 0, 1);
      const sakuraZone =
        (nx > 0.22 && nx < 0.39 && depth > 0.35 && depth < 0.72) ||
        (nx > 0.74 && nx < 0.94 && depth < 0.36);

      // Gentle reactive sparkle boost near pointer over pond
      let hoverBoost = 0;
      if (pointer && pointer.y > WATER_Y) {
        const pd = Math.hypot(pointer.x - nx, (pointer.y - ry / H) * 1.8);
        hoverBoost = clamp(1 - pd / 0.16, 0, 1) * 0.35;
      }

      const twinkle = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * (2.1 + h1 * 2.4) + i * 2.7), 2);
      const alpha = clamp((0.10 + cloudCorridor * 0.24 + hoverBoost) * twinkle, 0, 0.52);
      if (alpha < 0.04) continue;

      const ribLen = (18 + h2 * 36) * persp * sc;
      const ribH = (1.1 + depth * 2.4) * sc;
      const arch = Math.sin(t * 1.9 + i * 1.3) * (1.2 + depth * 2.6);

      g.fillStyle = sakuraZone
        ? `rgba(255, 224, 240, ${alpha * 0.85})`
        : cloudCorridor > 0.35
          ? `rgba(255, 253, 232, ${alpha})`
          : `rgba(182, 255, 248, ${alpha * 0.88})`;

      // Organic lens-tapered curved wave glint (never a flat straight line)
      g.beginPath();
      g.moveTo(cx - ribLen * 0.5, ry);
      g.quadraticCurveTo(cx, ry - ribH + arch * 0.4, cx + ribLen * 0.5, ry + arch * 0.15);
      g.quadraticCurveTo(cx, ry + ribH + arch * 0.4, cx - ribLen * 0.5, ry);
      g.closePath();
      g.fill();

      // Occasional crisp anime diamond sun-sparkle on brightest sunlit wave crests
      if (cloudCorridor > 0.48 && twinkle > 0.86 && h1 > 0.45) {
        const sr = (2.6 + depth * 3.4) * sc * (twinkle - 0.8) * 5;
        g.fillStyle = `rgba(255, 255, 240, ${clamp(alpha * 1.6, 0, 0.85)})`;
        g.beginPath();
        g.moveTo(cx, ry - sr * 1.2);
        g.quadraticCurveTo(cx + sr * 0.18, ry - sr * 0.18, cx + sr * 1.15, ry);
        g.quadraticCurveTo(cx + sr * 0.18, ry + sr * 0.18, cx, ry + sr * 1.2);
        g.quadraticCurveTo(cx - sr * 0.18, ry + sr * 0.18, cx - sr * 1.15, ry);
        g.quadraticCurveTo(cx - sr * 0.18, ry - sr * 0.18, cx, ry - sr * 1.2);
        g.closePath();
        g.fill();
      }
    }
    g.restore();

    // 5. Gentle concentric breathing ripples anchored around the artwork's lily-pad clusters
    for (let i = 0; i < LILY_PADS.length; i++) {
      const pad = LILY_PADS[i];
      const cycle = ((t + pad.phase) % pad.period) / pad.period;
      const px = pad.nx * W;
      const py = pad.ny * H;
      const padRx = pad.rx * sc;
      const padRy = padRx * 0.28;

      // Subtle breathing water-meniscus highlight hugging the lily pad rim
      const breath = 0.5 + 0.5 * Math.sin(t * 1.55 + pad.phase * 1.7);
      g.save();
      g.strokeStyle = 'rgba(230, 255, 250, 0.30)';
      g.lineWidth = 1.25 * sc;
      g.lineCap = 'round';
      g.globalAlpha = 0.26 + breath * 0.2;
      g.beginPath();
      g.ellipse(px, py + 1.5 * sc, padRx * (0.98 + breath * 0.04), padRy * (1.0 + breath * 0.05), 0, 0.22, Math.PI - 0.22);
      g.stroke();
      g.restore();

      // Expanding delicate concentric breathing ripple during first 68% of cycle
      if (cycle < 0.68) {
        const k = cycle / 0.68;
        g.save();
        g.globalAlpha = 0.38;
        drawAnimeRipple(g, px, py + 1.5 * sc, padRx * 1.62, padRy * 1.62, k, {
          color: '#f2ffff',
          accent: '#6ee2df',
          lw: 1.55 * sc,
          doubleRing: false,
        });
        g.restore();
      }
    }

    // 6. Local ambient surface ripples (dragonfly skims, falling petals, fish swirls, pointer clicks)
    for (let i = 0; i < localRipples.length; i++) {
      const r = localRipples[i];
      const k = clamp(r.t / r.dur, 0, 1);
      g.save();
      g.globalAlpha = r.alpha;
      drawAnimeRipple(g, r.nx * W, r.ny * H, r.rx * sc, r.ry * sc, k, {
        color: '#f7ffff',
        accent: '#6ee2df',
        lw: 1.9 * sc,
        doubleRing: r.doubleRing,
      });
      g.restore();
    }

    g.restore();
  }

  function _drawSunAndGodRays(g, W, H, t, ctx) {
    const feverMul = ctx.feverActive ? 1.25 : 1.0;
    const bloomBoost = 1 + catchSunBloom * 0.45;

    g.save();

    // 1. Soft morning sun bloom peeking through upper-left bamboo canopy (0.20, 0.14)
    g.save();
    g.globalCompositeOperation = 'lighter';
    const sx = W * 0.20;
    const sy = H * 0.135;
    const pulse = 0.92 + 0.08 * Math.sin(t * 0.85);
    const sunR = W * 0.25 * pulse * (1 + catchSunBloom * 0.12);
    const sg = g.createRadialGradient(sx, sy, sunR * 0.02, sx, sy, sunR);
    sg.addColorStop(0, `rgba(255, 253, 232, ${clamp(0.28 * feverMul * bloomBoost, 0, 0.48)})`);
    sg.addColorStop(0.28, `rgba(255, 240, 178, ${clamp(0.14 * feverMul * bloomBoost, 0, 0.28)})`);
    sg.addColorStop(0.62, `rgba(195, 255, 214, ${0.055 * feverMul})`);
    sg.addColorStop(1, 'rgba(195, 255, 214, 0)');
    g.fillStyle = sg;
    g.beginPath();
    g.arc(sx, sy, sunR, 0, TAU);
    g.fill();
    g.restore();

    // 2. Diagonal golden-cream morning sun shafts slanting from upper-left bamboo canopy across pond
    g.save();
    g.translate(-W * 0.03, 0);
    drawGodRays(g, W * 0.62, H, {
      count: 4,
      angle: 0.49,
      color: `rgba(255, 249, 212, ${clamp(0.105 * feverMul * bloomBoost, 0, 0.2)})`,
      time: t * 0.65,
      originY: -36,
      maxWidth: W * 0.115,
    });
    g.restore();

    // 3. Subtler emerald-tinted foliage-dappled light shafts filtering straight through bamboo leaves
    g.save();
    g.translate(-W * 0.06, 0);
    drawGodRays(g, W * 0.44, H * 0.94, {
      count: 3,
      angle: 0.54,
      color: `rgba(186, 255, 216, ${0.072 * feverMul})`,
      time: t * 0.52 + 2.4,
      originY: -28,
      maxWidth: W * 0.088,
    });
    g.restore();

    g.restore();
  }

  function _drawDragonflies(g, W, H, t) {
    const scBase = clamp(W / 960, 0.76, 1.35);

    for (let i = 0; i < dragonflies.length; i++) {
      const d = dragonflies[i];
      const dx = d.nx * W;
      const dy = d.ny * H;
      const sc = d.scale * scBase;

      // Soft cast shadow on water surface when hovering/skimming over the pond
      if (d.ny > WATER_Y - 0.04) {
        const altitude = clamp((0.92 - d.ny) * 0.6, 0.04, 0.32);
        const shX = dx + altitude * 42 * sc;
        const shY = Math.max(H * (WATER_Y + 0.02), dy + altitude * 65 * sc);
        if (shY < H * 0.98) {
          g.save();
          g.fillStyle = `rgba(14, 62, 82, ${clamp(0.20 - altitude * 0.35, 0.05, 0.18)})`;
          g.beginPath();
          g.ellipse(shX, shY, 10 * sc, 2.8 * sc, 0, 0, TAU);
          g.fill();
          g.restore();
        }
      }

      const fl1 = Math.sin(d.wingPhase);
      const fl2 = Math.sin(d.wingPhase + 1.45);
      const bodyLen = 18.5 * sc;

      g.save();
      g.translate(dx, dy);
      g.rotate(d.heading);
      g.lineJoin = 'round';
      g.lineCap = 'round';

      // Helper to render one translucent gossamer wing pair with flutter blur
      const drawWingPair = (xAnchor, wLen, wWid, sweepAng, flutter) => {
        const yScale = 0.28 + Math.abs(flutter) * 0.82;
        const blurScale = 0.28 + Math.abs(Math.cos(d.wingPhase)) * 0.78;
        for (const side of [-1, 1]) {
          // Motion-blur ghost wing stroke
          g.save();
          g.translate(xAnchor, side * 1.1 * sc);
          g.rotate(side * (sweepAng + flutter * 0.26));
          g.fillStyle = d.wing;
          g.globalAlpha = 0.32;
          g.beginPath();
          g.ellipse(0, side * wLen * 0.52 * blurScale, wWid * 1.1, wLen * 0.54 * blurScale, 0, 0, TAU);
          g.fill();
          g.restore();

          // Primary sunlit gossamer wing
          g.save();
          g.translate(xAnchor, side * 1.0 * sc);
          g.rotate(side * (sweepAng - flutter * 0.18));
          g.fillStyle = d.wing;
          g.strokeStyle = 'rgba(255, 255, 255, 0.72)';
          g.lineWidth = Math.max(0.65, 0.85 * sc);
          g.globalAlpha = 0.82;
          g.beginPath();
          g.ellipse(0, side * wLen * 0.52 * yScale, wWid, wLen * 0.52 * yScale, 0, 0, TAU);
          g.fill();
          g.stroke();
          g.restore();
        }
      };

      // Hindwings + forewings
      drawWingPair(bodyLen * 0.08, 12.2 * sc, 2.3 * sc, 0.24, fl2);
      drawWingPair(bodyLen * 0.24, 13.8 * sc, 2.0 * sc, -0.06, fl1);

      // Elongated segmented emerald-cyan abdomen
      const tailSway = Math.sin(d.bobPhase * 1.4) * 1.4 * sc;
      g.strokeStyle = INK;
      g.lineWidth = 3.4 * sc;
      g.beginPath();
      g.moveTo(bodyLen * 0.22, 0);
      g.quadraticCurveTo(-bodyLen * 0.32, tailSway * 0.5, -bodyLen * 0.86, tailSway);
      g.stroke();

      g.strokeStyle = d.body;
      g.lineWidth = 1.9 * sc;
      g.stroke();

      // Delicate iridescent abdominal segment highlights
      g.strokeStyle = '#e8fffb';
      g.lineWidth = 0.85 * sc;
      g.beginPath();
      g.moveTo(bodyLen * 0.06, -0.35 * sc);
      g.lineTo(-bodyLen * 0.58, tailSway * 0.65 - 0.3 * sc);
      g.stroke();

      // Jewel-like thorax & head with subtle indigo ink contour
      g.fillStyle = d.thorax;
      g.strokeStyle = INK;
      g.lineWidth = 1.2 * sc;
      g.beginPath();
      g.ellipse(bodyLen * 0.24, 0, 3.6 * sc, 2.1 * sc, 0, 0, TAU);
      g.fill();
      g.stroke();

      // Compound eyes
      g.fillStyle = d.shade;
      g.beginPath();
      g.arc(bodyLen * 0.44, -0.95 * sc, 1.35 * sc, 0, TAU);
      g.arc(bodyLen * 0.44, 0.95 * sc, 1.35 * sc, 0, TAU);
      g.fill();

      // Tiny specular eye glint
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(bodyLen * 0.47, -1.15 * sc, 0.55 * sc, 0, TAU);
      g.fill();

      g.restore();
    }
  }

  function _drawPetalOrLeaf(g, px, py, item, sc, alphaMul = 1) {
    const sz = item.size * sc;
    const flipCos = Math.cos(item.flipPhase);
    const scaleY = 0.24 + Math.abs(flipCos) * 0.76;
    const sunHit = _sunCorridorFactor(item.nx, item.ny);

    g.save();
    g.translate(px, py);
    g.rotate(item.rot);
    g.scale(1, scaleY);
    g.globalAlpha = alphaMul;
    g.lineJoin = 'round';
    g.lineCap = 'round';

    if (item.kind === 'petal') {
      // Japanese sakura cherry blossom petal with signature V-notch & sunlit blush flip
      const isBackFace = flipCos < 0;
      const baseFill = isBackFace
        ? (item.tintVariant > 0.5 ? '#ffd4e6' : '#ffbed9')
        : (sunHit > 0.45 ? '#fff2f8' : '#ffe1ee');
      const blushFill = item.tintVariant > 0.5 ? '#ff8ec0' : '#f778b3';

      g.beginPath();
      g.moveTo(-sz * 1.15, 0);
      g.bezierCurveTo(-sz * 0.62, -sz * 0.88, sz * 0.55, -sz * 0.94, sz * 1.1, -sz * 0.26);
      g.lineTo(sz * 0.72, 0);
      g.lineTo(sz * 1.1, sz * 0.26);
      g.bezierCurveTo(sz * 0.55, sz * 0.94, -sz * 0.62, sz * 0.88, -sz * 1.15, 0);
      g.closePath();

      g.fillStyle = baseFill;
      g.fill();

      // Soft sakura base blush
      g.save();
      g.clip();
      g.fillStyle = blushFill;
      g.globalAlpha = alphaMul * 0.42;
      g.beginPath();
      g.arc(-sz * 0.82, 0, sz * 0.88, 0, TAU);
      g.fill();
      g.restore();

      // Crisp delicate anime edge line
      g.strokeStyle = 'rgba(54, 34, 82, 0.42)';
      g.lineWidth = Math.max(0.7, sz * 0.13);
      g.stroke();
    } else {
      // Slender lanceolate bamboo leaf with golden-chartreuse sunlit edge & central vein
      const isSunFace = flipCos >= 0;
      const grad = g.createLinearGradient(-sz * 1.7, 0, sz * 1.7, 0);
      if (isSunFace) {
        grad.addColorStop(0, '#3a9b4e');
        grad.addColorStop(0.62, sunHit > 0.4 ? '#b9eb58' : '#73c852');
        grad.addColorStop(1, '#d9f77c');
      } else {
        grad.addColorStop(0, '#237345');
        grad.addColorStop(0.7, '#4ca852');
        grad.addColorStop(1, '#8fd45a');
      }

      g.beginPath();
      g.moveTo(-sz * 1.75, 0);
      g.quadraticCurveTo(-sz * 0.2, -sz * 0.44, sz * 1.75, 0);
      g.quadraticCurveTo(-sz * 0.2, sz * 0.44, -sz * 1.75, 0);
      g.closePath();

      g.fillStyle = grad;
      g.fill();

      g.strokeStyle = 'rgba(24, 54, 48, 0.56)';
      g.lineWidth = Math.max(0.75, sz * 0.1);
      g.stroke();

      // Slender central leaf midrib
      g.strokeStyle = isSunFace ? 'rgba(235, 255, 175, 0.7)' : 'rgba(22, 68, 44, 0.45)';
      g.lineWidth = Math.max(0.55, sz * 0.07);
      g.beginPath();
      g.moveTo(-sz * 1.45, 0);
      g.quadraticCurveTo(0, -sz * 0.05, sz * 1.42, 0);
      g.stroke();
    }

    g.restore();
  }

  function _drawFoliage(g, W, H) {
    const sc = clamp(W / 960, 0.78, 1.32);

    for (let i = 0; i < ambientFoliage.length; i++) {
      const f = ambientFoliage[i];
      let alpha = 0.92;
      if (f.floating) {
        const k = clamp(f.floatT / f.floatDur, 0, 1);
        alpha = (1 - easeInCubic(k)) * 0.78;
      } else if (f.ny < 0.04) {
        alpha = clamp((f.ny + 0.04) / 0.08, 0, 1) * 0.92;
      }
      if (alpha <= 0.02) continue;
      _drawPetalOrLeaf(g, f.nx * W, f.ny * H, f, sc * (f.floating ? 0.86 : 1), alpha);
    }

    for (let i = 0; i < burstFoliage.length; i++) {
      const b = burstFoliage[i];
      const k = clamp(b.t / b.dur, 0, 1);
      const alpha = k > 0.72 ? 1 - easeInCubic((k - 0.72) / 0.28) : clamp(k * 10, 0, 1);
      if (alpha <= 0.02) continue;
      _drawPetalOrLeaf(g, b.nx * W, b.ny * H, b, sc, alpha * 0.96);
    }
  }

  function _drawPollenMotes(g, W, H, t, ctx) {
    const sc = clamp(W / 960, 0.78, 1.32);
    const feverMul = ctx.feverActive ? 1.3 : 1.0;

    g.save();
    g.globalCompositeOperation = 'lighter';

    for (let i = 0; i < pollenMotes.length; i++) {
      const m = pollenMotes[i];
      const sunFactor = _sunCorridorFactor(m.nx, m.ny);
      const twinkle = 0.45 + 0.55 * Math.sin(t * m.twinkleFreq + m.phase);
      const glow = (0.16 + sunFactor * 0.74 + catchSunBloom * 0.22) * twinkle * feverMul;
      if (glow < 0.08) continue;

      const mx = m.nx * W;
      const my = m.ny * H;
      const r = m.radius * sc * (0.82 + sunFactor * 0.42);

      // Soft warm golden pollen halo
      const haloR = r * (3.2 + sunFactor * 1.4);
      const rg = g.createRadialGradient(mx, my, 0, mx, my, haloR);
      rg.addColorStop(0, m.warmth > 0.28 ? 'rgba(255, 252, 212, 0.92)' : 'rgba(222, 255, 232, 0.88)');
      rg.addColorStop(0.38, m.warmth > 0.28 ? 'rgba(255, 224, 128, 0.42)' : 'rgba(155, 245, 212, 0.34)');
      rg.addColorStop(1, 'rgba(255, 220, 120, 0)');

      g.globalAlpha = clamp(glow * 0.72, 0, 0.9);
      g.fillStyle = rg;
      g.beginPath();
      g.arc(mx, my, haloR, 0, TAU);
      g.fill();

      // Tiny bright sunlit dust core
      g.globalAlpha = clamp(glow * 0.95, 0, 1);
      g.fillStyle = '#fffdf0';
      g.beginPath();
      g.arc(mx, my, r * 0.65, 0, TAU);
      g.fill();

      // Delicate anime micro-cross glint on the brightest motes inside sunbeams
      if (sunFactor > 0.58 && twinkle > 0.82 && r > 2.0 * sc) {
        const cr = r * 2.5 * (twinkle - 0.75) * 4;
        g.strokeStyle = 'rgba(255, 252, 220, 0.72)';
        g.lineWidth = 0.85 * sc;
        g.beginPath();
        g.moveTo(mx - cr, my);
        g.lineTo(mx + cr, my);
        g.moveTo(mx, my - cr);
        g.lineTo(mx, my + cr);
        g.stroke();
      }
    }

    g.restore();
  }

  function _drawForegroundFramingReeds(g, W, H, t) {
    const sc = clamp(W / 960, 0.75, 1.32);
    const gustWave = 1 + breezeGust * 0.85;

    g.save();

    // 1. Softly swaying foreground reed tips anchored at extreme bottom-left corner (nx < 0.17)
    for (let i = 0; i < FOREGROUND_REEDS.length; i++) {
      const r = FOREGROUND_REEDS[i];
      const sway = (Math.sin(t * r.freq + r.phase) * 0.015 + Math.sin(t * (r.freq * 0.47) + r.phase) * 0.008) * gustWave;
      const bx = r.baseX * W;
      const by = H + 10;
      const tipX = (r.baseX + r.lean + sway) * W;
      const tipY = H - r.h * H;
      const ctrlX = bx + (tipX - bx) * 0.42;
      const ctrlY = by - (by - tipY) * 0.62;
      const halfW = r.width * sc;

      const grad = g.createLinearGradient(bx, by, tipX, tipY);
      if (r.tone === 'deep') {
        grad.addColorStop(0, 'rgba(14, 60, 48, 0.78)');
        grad.addColorStop(0.65, 'rgba(30, 110, 66, 0.64)');
        grad.addColorStop(1, 'rgba(92, 178, 76, 0.48)');
      } else if (r.tone === 'mid') {
        grad.addColorStop(0, 'rgba(20, 78, 56, 0.72)');
        grad.addColorStop(0.6, 'rgba(48, 146, 72, 0.58)');
        grad.addColorStop(1, 'rgba(142, 212, 82, 0.46)');
      } else {
        grad.addColorStop(0, 'rgba(24, 92, 58, 0.66)');
        grad.addColorStop(0.55, 'rgba(72, 168, 76, 0.56)');
        grad.addColorStop(1, 'rgba(194, 240, 102, 0.52)');
      }

      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(bx - halfW, by);
      g.quadraticCurveTo(ctrlX - halfW * 0.45, ctrlY, tipX, tipY);
      g.quadraticCurveTo(ctrlX + halfW * 0.55, ctrlY + 2 * sc, bx + halfW, by);
      g.closePath();
      g.fill();

      // Subtle sunlit golden-green rim highlight on upper-right edge of lit blades
      if (r.tone === 'lit') {
        g.strokeStyle = 'rgba(220, 250, 138, 0.36)';
        g.lineWidth = 1.1 * sc;
        g.beginPath();
        g.moveTo(bx + halfW * 0.45, by - 20 * sc);
        g.quadraticCurveTo(ctrlX + halfW * 0.35, ctrlY, tipX, tipY);
        g.stroke();
      }
    }

    // 2. Whisper-soft swaying bamboo shadow leaf tips at extreme upper-left corner
    for (let i = 0; i < TOP_BAMBOO_TIPS.length; i++) {
      const tip = TOP_BAMBOO_TIPS[i];
      const swayAng = Math.sin(t * 1.35 + tip.phase) * 0.085 * gustWave;
      const sx = tip.x * W;
      const sy = tip.y * H;
      const len = tip.len * sc;
      const w = tip.w * sc;

      g.save();
      g.translate(sx, sy);
      g.rotate(tip.ang + swayAng);
      const lg = g.createLinearGradient(0, 0, len, 0);
      lg.addColorStop(0, 'rgba(26, 92, 54, 0.42)');
      lg.addColorStop(0.65, 'rgba(98, 178, 68, 0.36)');
      lg.addColorStop(1, 'rgba(202, 242, 114, 0.24)');
      g.fillStyle = lg;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(len * 0.45, -w, len, 0);
      g.quadraticCurveTo(len * 0.45, w, 0, 0);
      g.closePath();
      g.fill();
      g.restore();
    }

    g.restore();
  }

  // ── Public Spot Renderer Interface ──────────────────────────────────────
  return {
    id: 'spot1',
    dockX: DOCK_X,
    dockY: DOCK_Y,
    waterY: WATER_Y,
    splashPalette: { color: '#6ee2df', foamColor: '#f7ffff' },

    update(dt, ctx) {
      update(dt, ctx);
    },

    drawBack(g, W, H, ctx = {}) {
      if (!(W > 0 && H > 0)) return;
      lastW = W;
      lastH = H;
      const t = typeof ctx.t === 'number' ? ctx.t : time;
      const waterTop = H * WATER_Y;

      // 1. Far treeline & horizon feathered morning mist
      _drawMorningMist(g, W, H, t, waterTop);

      // 2. Translucent underwater koi/carp shadows (submerged beneath caustics & ripples)
      _drawUnderwaterFish(g, W, H, t, waterTop);

      // 3. Emerald-turquoise water caustics, sunlit specular wave glints & lily-pad breathing ripples
      _drawWaterSurfaceAndCaustics(g, W, H, t, waterTop, ctx);

      // 4. Diagonal golden-emerald morning sun god-rays & upper-left canopy sun bloom
      _drawSunAndGodRays(g, W, H, t, ctx);
    },

    drawFront(g, W, H, ctx = {}) {
      if (!(W > 0 && H > 0)) return;
      lastW = W;
      lastH = H;
      const t = typeof ctx.t === 'number' ? ctx.t : time;

      // 1. Warm golden floating pollen dust motes catching sunlight
      _drawPollenMotes(g, W, H, t, ctx);

      // 2. Iridescent hovering / darting / water-skimming dragonflies
      _drawDragonflies(g, W, H, t);

      // 3. Tumbling pink sakura petals & slender bamboo leaves (ambient + kicked-up bursts)
      _drawFoliage(g, W, H);

      // 4. Subtle animated swaying foreground reed & canopy bamboo framing tips
      _drawForegroundFramingReeds(g, W, H, t);
    },

    onSplash(x, y, tier = 1, vfx) {
      const { nx, ny } = _toNorm(x, y);
      const tVal = Math.max(1, Number(tier) || 1);

      // Scatter nearby underwater fish shadows away from the splash
      _scatterFish(nx, ny, 0.24 + tVal * 0.045, 0.9 + tVal * 0.22);

      // Kick up 2–3 (or more on big splashes) sakura petals & slender bamboo leaves
      const kickCount = clamp(Math.round(2 + Math.random() * 1.4 + (tVal - 1) * 0.8), 2, 5);
      _spawnBurstFoliage(nx, Math.min(ny, 0.86), kickCount, 0.95 + tVal * 0.14, 0.38);

      // Soft local surface echo ripple
      _pushLocalRipple(nx, Math.max(ny, WATER_Y + 0.015), 26 + tVal * 7, 0.95, 0.45, false);

      // Nudge nearby breeze gently on hefty splashes
      if (tVal >= 2) breezeGust = Math.max(breezeGust, 0.45);
    },

    onCatch(catchObj, x, y, vfx) {
      const tier = catchObj?.species?.tier ?? catchObj?.tier ?? 1;
      const { nx, ny } = _toNorm(x, y);
      const { px, py } = _toPx(x, y);

      if (tier >= 2) {
        // Rare+ celebratory flurry of sakura petals, bamboo leaves & golden sunlight sparkles
        const petalFlurry = clamp(4 + tier * 2, 6, 14);
        _spawnBurstFoliage(nx, clamp(ny - 0.04, 0.25, 0.82), petalFlurry, 1.12 + tier * 0.12, 0.26);
        breezeGust = Math.max(breezeGust, 0.65 + tier * 0.15);
        catchSunBloom = Math.max(catchSunBloom, clamp(0.6 + tier * 0.18, 0.6, 1.25));

        if (vfx) {
          if (typeof vfx.spawnParticles === 'function') {
            vfx.spawnParticles(px, py - 14, {
              count: clamp(5 + tier * 2, 6, 14),
              kind: 'petal',
              color: '#ffe0ee',
              accent: '#ff8ec2',
              speed: 135 + tier * 22,
              spread: Math.PI * 1.15,
              dir: -Math.PI * 0.5,
              grav: 42,
              size: 6.2,
              life: 1.35,
            });
            vfx.spawnParticles(px, py - 10, {
              count: clamp(3 + tier, 4, 9),
              kind: 'spark',
              color: '#fff9cf',
              accent: '#ffd460',
              speed: 165 + tier * 25,
              spread: Math.PI * 1.3,
              dir: -Math.PI * 0.5,
              grav: 65,
              size: 3.6,
              life: 0.72,
            });
          }
          if (typeof vfx.spawnKira === 'function') {
            vfx.spawnKira(px, py - 24, {
              count: clamp(2 + tier, 3, 7),
              radius: 9 + tier * 2.2,
              color: '#fffbe0',
              accent: '#ffd257',
              spread: 34 + tier * 8,
              life: 0.78,
            });
          }
        }
      }
    },

    onPointerClick(nx, ny, W, H, vfx) {
      if (W > 0) lastW = W;
      if (H > 0) lastH = H;

      if (ny > 0.62 && !(nx < 0.37 && ny < 0.68)) {
        const px = nx * lastW;
        const py = ny * lastH;

        // Crisp anime pond ripple + tiny splash sparkles
        _pushLocalRipple(nx, ny, 34, 0.92, 0.62, true);
        _scatterFish(nx, ny, 0.19, 0.78);

        if (vfx) {
          if (typeof vfx.spawnRipple === 'function') {
            vfx.spawnRipple(px, py, {
              rx: 42,
              ry: 13.5,
              dur: 0.85,
              color: '#f7ffff',
              accent: '#6ee2df',
              lw: 2.3,
              doubleRing: true,
            });
          }
          if (typeof vfx.spawnParticles === 'function') {
            vfx.spawnParticles(px, py - 2, {
              count: 5,
              kind: 'droplet',
              color: '#6ee2df',
              accent: '#2b9cd8',
              speed: 105,
              spread: 1.45,
              dir: -Math.PI * 0.5,
              grav: 440,
              size: 2.9,
              life: 0.46,
            });
          }
          if (typeof vfx.spawnKira === 'function') {
            vfx.spawnKira(px, py - 8, {
              count: 2,
              radius: 7.5,
              color: '#ffffff',
              accent: '#6ee2df',
              spread: 18,
              life: 0.45,
            });
          }
        }
      }
    },
  };
}

export default createSpotRenderer;
