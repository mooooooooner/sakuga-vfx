// Spot 4: 云海霓虹天港 (Neon Cloud Skyport)
// Dedicated Makoto Shinkai / Anime Twilight Cyber-Skyport Living Environment Renderer.
// Aligned pixel-accurately to assets/scenes/spot4_neon.webp:
//   - Sunset sun center: (0.21, 0.46)
//   - Left cyber-deck pier: dockX=0.24, dockY=0.592, glowing magenta fascia (0, 0.646) -> (0.378, 0.622)
//   - Distant floating spire megacity: x=0.32..0.94, grand cyan spire tip at (0.642, 0.042)
//   - Mirror pastel cloud sea below waterY=0.640

import {
  TAU,
  clamp,
  lerp,
  easeOutCubic,
  easeInCubic,
  hash2,
  drawAnimeRipple,
  drawWaterCaustics,
} from '../vfxEngine.js';

const DOCK_X = 0.24;
const DOCK_Y = 0.592;
const WATER_Y = 0.640;
const SUN_NX = 0.21;
const SUN_NY = 0.46;

const MAX_HOLO_RINGS = 14;
const MAX_WIND_STREAKS = 22;
const MAX_WINGED_FISH = 4;

// Pixel-aligned megacity spires in spot4_neon.webp for beacons & rising holographic scan-beams
const CITY_SPIRES = [
  { nx: 0.642, tipY: 0.044, baseY: 0.34, col: '#40f5ff', alt: '#c870ff', scale: 1.18, phase: 0.0, beamW: 0.028 },
  { nx: 0.581, tipY: 0.208, baseY: 0.44, col: '#ff5ec4', alt: '#40f5ff', scale: 0.82, phase: 1.35, beamW: 0.020 },
  { nx: 0.840, tipY: 0.222, baseY: 0.48, col: '#40f5ff', alt: '#ff66cc', scale: 0.88, phase: 2.65, beamW: 0.022 },
  { nx: 0.748, tipY: 0.244, baseY: 0.48, col: '#b875ff', alt: '#40f5ff', scale: 0.78, phase: 3.9, beamW: 0.019 },
  { nx: 0.448, tipY: 0.294, baseY: 0.47, col: '#ff70c8', alt: '#90f6ff', scale: 0.68, phase: 5.05, beamW: 0.017 },
  { nx: 0.335, tipY: 0.386, baseY: 0.49, col: '#ff96d8', alt: '#ffe4aa', scale: 0.54, phase: 0.85, beamW: 0.013 },
];

// Vertical neon skyscraper & sunset shimmer reflection columns aligned with spot4_neon.webp
const REFLECTION_COLS = [
  { nx: 0.476, width: 0.072, topRgb: [255, 198, 214], midRgb: [255, 128, 194], alpha: 0.24, speed: 1.35, phase: 0.4 },
  { nx: 0.578, width: 0.052, topRgb: [190, 210, 255], midRgb: [130, 185, 255], alpha: 0.16, speed: 1.1, phase: 1.9 },
  { nx: 0.668, width: 0.058, topRgb: [160, 252, 255], midRgb: [46, 224, 255], alpha: 0.30, speed: 1.55, phase: 3.1 },
  { nx: 0.788, width: 0.064, topRgb: [255, 170, 234], midRgb: [255, 76, 184], alpha: 0.27, speed: 1.42, phase: 4.5 },
  { nx: 0.888, width: 0.054, topRgb: [178, 216, 255], midRgb: [152, 118, 255], alpha: 0.18, speed: 1.22, phase: 5.4 },
];

// Distant megacity facade neon window twinkle nodes
const CITY_TWINKLES = Array.from({ length: 18 }, (_, i) => ({
  nx: 0.42 + hash2(i * 4.3, 1.7) * 0.52,
  ny: 0.36 + hash2(i * 7.1, 3.3) * 0.21,
  col: i % 3 === 0 ? '#5cf8ff' : i % 3 === 1 ? '#ff6fd0' : '#d2a8ff',
  freq: 1.4 + hash2(i, 9.2) * 2.4,
  ph: hash2(i * 2.9, 5.1) * TAU,
  sz: 1.4 + hash2(i * 6.1, 8.3) * 1.8,
}));

const BAIT_GLOW_COLORS = {
  bait_giant: [255, 174, 92],
  bait_chest: [255, 224, 96],
  bait_mutant: [196, 108, 255],
  bait_turbo: [255, 92, 178],
};

function _rgba(rgb, a) {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${clamp(a, 0, 1).toFixed(3)})`;
}

function _pushBounded(arr, item, maxLen) {
  if (arr.length >= maxLen) arr.shift();
  arr.push(item);
}

/** Draw a soft four-point anime star glint without expensive shadowBlur. */
function _drawStarGlint(g, x, y, r, color, coreColor, alpha) {
  if (alpha <= 0.01 || r <= 0.5) return;
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = clamp(alpha, 0, 1);

  const rg = g.createRadialGradient(x, y, 0, x, y, r * 2.2);
  rg.addColorStop(0, coreColor);
  rg.addColorStop(0.35, color);
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rg;
  g.beginPath();
  g.arc(x, y, r * 2.2, 0, TAU);
  g.fill();

  const q = r * 0.16;
  g.fillStyle = coreColor;
  g.beginPath();
  g.moveTo(x, y - r * 1.45);
  g.quadraticCurveTo(x + q, y - q, x + r * 1.15, y);
  g.quadraticCurveTo(x + q, y + q, x, y + r * 1.45);
  g.quadraticCurveTo(x - q, y + q, x - r * 1.15, y);
  g.quadraticCurveTo(x - q, y - q, x, y - r * 1.45);
  g.closePath();
  g.fill();
  g.restore();
}

export function createSpotRenderer() {
  let time = 0;
  let catchFlash = 0;
  let lastW = 960;
  let lastH = 540;

  // 1. Stylized anime hover-cruisers / drone skiffs cruising at 3 parallax depths
  const cruisers = [
    {
      // Far high-altitude sleek luxury airship cruiser (left -> right)
      kind: 'cruiser',
      x: 0.16,
      baseY: 0.138,
      vx: 0.0135,
      dir: 1,
      scale: 0.62,
      bobAmp: 0.0045,
      bobFreq: 0.85,
      ph: 0.6,
      trimCol: '#4df6ff',
      trailRgb: [105, 240, 255],
      trailLen: 0.145,
      navFreq: 2.2,
    },
    {
      // Mid-depth twin-fin cyber patrol skiff (right -> left)
      kind: 'skiff',
      x: 0.78,
      baseY: 0.258,
      vx: -0.024,
      dir: -1,
      scale: 0.80,
      bobAmp: 0.0055,
      bobFreq: 1.25,
      ph: 2.4,
      trimCol: '#ff5cc2',
      trailRgb: [255, 118, 210],
      trailLen: 0.125,
      navFreq: 3.4,
    },
    {
      // Closer nimble courier hover-drone cruising across mid-sky (left -> right)
      kind: 'drone',
      x: 0.44,
      baseY: 0.372,
      vx: 0.036,
      dir: 1,
      scale: 0.74,
      bobAmp: 0.007,
      bobFreq: 1.8,
      ph: 4.1,
      trimCol: '#5cfaff',
      trailRgb: [120, 248, 255],
      trailLen: 0.095,
      navFreq: 4.5,
    },
  ];

  // 2. Layered painterly pastel cloud-sea wisps (multi-lobe translucent vapour drifts)
  const cloudWisps = Array.from({ length: 14 }, (_, i) => {
    const depth = i < 6 ? 0 : 1; // 0 = horizon distant wisps, 1 = foreground cloud-sea billows
    const h0 = hash2(i * 5.7, 2.1);
    const h1 = hash2(i * 9.3, 6.4);
    const h2 = hash2(i * 3.1, 11.7);
    const paletteRoll = i % 4;
    const tintRgb =
      paletteRoll === 0 ? [252, 212, 238] :
      paletteRoll === 1 ? [210, 206, 255] :
      paletteRoll === 2 ? [176, 234, 255] :
                          [255, 224, 240];
    const shadeRgb =
      paletteRoll === 0 ? [184, 138, 216] :
      paletteRoll === 1 ? [132, 146, 228] :
      paletteRoll === 2 ? [116, 178, 236] :
                          [206, 142, 208];
    return {
      x: h0 * 1.24 - 0.12,
      y: depth === 0 ? WATER_Y + 0.015 + h1 * 0.085 : WATER_Y + 0.105 + h1 * 0.245,
      vx: (depth === 0 ? 0.007 : 0.0145) * (0.7 + h2 * 0.65),
      rx: (depth === 0 ? 0.085 : 0.115) + h2 * 0.065,
      ry: (depth === 0 ? 0.020 : 0.032) + h1 * 0.018,
      alpha: depth === 0 ? 0.26 + h2 * 0.14 : 0.30 + h0 * 0.16,
      lobes: 4 + (i % 3),
      seed: i * 17.3 + 3.1,
      ph: h0 * TAU,
      depth,
      tintRgb,
      shadeRgb,
    };
  });

  // 3. Occasional distant UFO darting briefly inside the clouds
  const ufo = {
    active: false,
    cooldown: 3.8, // Appears shortly after entering the spot for delight
    t: 0,
    dur: 5.4,
    dir: 1,
    startY: 0.42,
    ampY: 0.055,
    scanPhase: 0,
    trail: [],
  };

  // 4. Occasional glowing winged flying-fish silhouettes arcing over the cloud-sea
  const wingedFish = [];
  let fishTimer = 2.2;

  // 5. High-altitude translucent wind-stream ribbons
  const windRibbons = Array.from({ length: 4 }, (_, i) => ({
    x: hash2(i * 8.1, 2.3) * 1.3 - 0.2,
    y: 0.16 + i * 0.165 + hash2(i, 7.7) * 0.04,
    vx: 0.075 + hash2(i * 3.7, 5.1) * 0.055,
    len: 0.20 + hash2(i * 6.3, 1.9) * 0.14,
    amp: 0.014 + hash2(i, 12.1) * 0.012,
    freq: 3.8 + i * 0.7,
    ph: hash2(i * 2.1, 4.9) * TAU,
    cyan: i % 2 === 0,
  }));

  // 6. Runway tip rising holographic chevrons & telemetry motes
  const holoChevrons = Array.from({ length: 7 }, (_, i) => ({
    u: i / 7,
    lane: i % 3, // 0, 1, 2 staggered along runway tip
    speed: 0.28 + (i % 3) * 0.07,
    ph: hash2(i * 5.1, 3.7) * TAU,
    cyan: i % 2 === 0,
  }));

  // 7. Drifting neon-pink & electric-cyan atmospheric data-sparks
  const dataSparks = Array.from({ length: 28 }, (_, i) => {
    const h0 = hash2(i * 11.7, 1.3);
    const h1 = hash2(i * 6.3, 4.9);
    const h2 = hash2(i * 3.7, 9.1);
    return {
      x: h0,
      y: 0.06 + h1 * 0.88,
      vx: 0.012 + h2 * 0.026,
      vy: (h0 - 0.55) * 0.014,
      size: 1.8 + h2 * 3.1,
      ph: h1 * TAU,
      freq: 2.2 + h0 * 3.2,
      kind: i % 5 === 0 ? 'dash' : i % 3 === 0 ? 'diamond' : 'mote',
      color: i % 2 === 0 ? '#ff70c8' : '#40f5ff',
      core: i % 2 === 0 ? '#ffe0f5' : '#dffeff',
      ox: 0,
      oy: 0,
    };
  });

  // 8. Transient holographic cloud-sea rings (clicks, splashes, diving fish) & catch wind streaks
  const holoRings = [];
  const windStreaks = [];

  function _spawnWingedFish() {
    if (wingedFish.length >= MAX_WINGED_FISH) return;
    const dir = Math.random() > 0.35 ? 1 : -1;
    const startX = dir > 0 ? 0.40 + Math.random() * 0.28 : 0.66 + Math.random() * 0.26;
    const spanX = (0.16 + Math.random() * 0.14) * dir;
    const baseY = WATER_Y + 0.045 + Math.random() * 0.18;
    const arcH = 0.065 + Math.random() * 0.055;
    const isCyan = Math.random() > 0.42;
    wingedFish.push({
      t: 0,
      dur: 1.55 + Math.random() * 0.65,
      x0: startX,
      x1: clamp(startX + spanX, 0.38, 0.96),
      baseY,
      arcH,
      dir,
      scale: 0.62 + ((baseY - WATER_Y) / 0.28) * 0.52,
      wingFreq: 16 + Math.random() * 6,
      ph: Math.random() * TAU,
      col: isCyan ? '#6ef8ff' : '#ff82d2',
      accent: isCyan ? '#ff70c8' : '#7efaff',
      dived: false,
    });
  }

  function _spawnHoloRing(nx, ny, opts = {}) {
    _pushBounded(holoRings, {
      nx,
      ny,
      t: 0,
      dur: opts.dur ?? 1.05,
      maxRx: opts.maxRx ?? 56,
      maxRy: opts.maxRy ?? 18,
      color: opts.color ?? '#ff60c4',
      accent: opts.accent ?? '#40f5ff',
      skyPing: !!opts.skyPing,
      seed: hash2(nx * 91.3 + time, ny * 47.7),
    }, MAX_HOLO_RINGS);
  }

  function _spawnCatchStreaks(nx, ny, count, intense) {
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const isCyan = i % 2 === 0;
      _pushBounded(windStreaks, {
        nx: clamp(nx + (Math.random() - 0.5) * 0.26, 0.08, 0.92),
        ny: clamp(ny + (Math.random() - 0.5) * 0.24 - 0.05, 0.10, 0.86),
        vx: (0.45 + Math.random() * 0.42) * (intense ? 1.25 : 1) * (side > 0 ? 1 : 0.72),
        vy: -0.06 - Math.random() * 0.12,
        len: 0.11 + Math.random() * 0.14,
        thick: (intense ? 2.8 : 2.0) + Math.random() * 1.6,
        col: isCyan ? '#5cfaff' : '#ff5ec4',
        core: '#ffffff',
        t: 0,
        dur: 0.45 + Math.random() * 0.34,
        curve: (Math.random() - 0.5) * 26,
      }, MAX_WIND_STREAKS);
    }
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  UPDATE STEP
  // ═════════════════════════════════════════════════════════════════════════

  function update(rawDt, ctx = {}) {
    const dt = clamp(Number(rawDt) || 0, 0, 0.05);
    if (ctx.W > 0) lastW = ctx.W;
    if (ctx.H > 0) lastH = ctx.H;
    const fever = !!ctx.feverActive;
    const speedMul = fever ? 1.38 : 1.0;
    time += dt;
    if (catchFlash > 0) catchFlash = Math.max(0, catchFlash - dt * 1.15);

    // 1. Hover-cruisers & patrol skiffs
    for (let i = 0; i < cruisers.length; i++) {
      const c = cruisers[i];
      c.x += c.vx * dt * (fever ? 1.28 : 1.0);
      if (c.dir > 0 && c.x > 1.22) c.x = -0.22;
      else if (c.dir < 0 && c.x < -0.22) c.x = 1.22;
    }

    // 2. Layered cloud-sea vapour wisps
    for (let i = 0; i < cloudWisps.length; i++) {
      const w = cloudWisps[i];
      w.x += w.vx * dt * speedMul;
      if (w.x > 1.18) w.x = -0.18;
    }

    // 3. Occasional distant tiny UFO darting inside the clouds
    if (ufo.active) {
      ufo.t += dt;
      const k = clamp(ufo.t / ufo.dur, 0, 1);
      // Smooth cruise with cheeky brief hover deceleration near center-right sky
      const eased = k < 0.42
        ? easeOutCubic(k / 0.42) * 0.52
        : k < 0.58
          ? 0.52 + ((k - 0.42) / 0.16) * 0.06
          : 0.58 + easeInCubic((k - 0.58) / 0.42) * 0.42;
      const ux = ufo.dir > 0 ? lerp(0.18, 0.96, eased) : lerp(0.96, 0.18, eased);
      const uy = ufo.startY + Math.sin(k * Math.PI * 2.5) * ufo.ampY - Math.sin(k * Math.PI) * 0.04;
      ufo.x = ux;
      ufo.y = uy;
      ufo.hovering = k >= 0.40 && k <= 0.60;
      ufo.trail.push({ x: ux, y: uy, t: 0 });
      if (ufo.trail.length > 18) ufo.trail.shift();
      for (let i = 0; i < ufo.trail.length; i++) ufo.trail[i].t += dt;
      if (ufo.t >= ufo.dur) {
        ufo.active = false;
        ufo.trail.length = 0;
        ufo.cooldown = fever ? 6.5 + Math.random() * 4.5 : 10.5 + Math.random() * 6.5;
      }
    } else {
      ufo.cooldown -= dt;
      if (ufo.cooldown <= 0) {
        ufo.active = true;
        ufo.t = 0;
        ufo.dur = 4.6 + Math.random() * 2.0;
        ufo.dir = Math.random() > 0.5 ? 1 : -1;
        ufo.startY = 0.34 + Math.random() * 0.15;
        ufo.ampY = 0.032 + Math.random() * 0.032;
        ufo.trail.length = 0;
        ufo.x = ufo.dir > 0 ? 0.18 : 0.96;
        ufo.y = ufo.startY;
      }
    }

    // 4. Winged glowing flying-fish arcs across cloud-sea
    fishTimer -= dt * (fever ? 1.5 : 1.0);
    if (fishTimer <= 0) {
      _spawnWingedFish();
      fishTimer = 3.2 + Math.random() * 4.4;
    }
    let wIdx = 0;
    for (let i = 0; i < wingedFish.length; i++) {
      const f = wingedFish[i];
      f.t += dt;
      const k = f.t / f.dur;
      if (k >= 0.94 && !f.dived) {
        f.dived = true;
        _spawnHoloRing(f.x1, f.baseY, {
          dur: 0.72,
          maxRx: 26 * f.scale,
          maxRy: 8.5 * f.scale,
          color: f.col,
          accent: f.accent,
        });
      }
      if (f.t < f.dur) wingedFish[wIdx++] = f;
    }
    wingedFish.length = wIdx;

    // 5. High-altitude wind-stream ribbons
    for (let i = 0; i < windRibbons.length; i++) {
      const r = windRibbons[i];
      r.x += r.vx * dt * (fever ? 1.45 : 1.0);
      if (r.x > 1.25) {
        r.x = -r.len - 0.15;
        r.y = 0.12 + hash2(time + i * 7.1, i * 3.3) * 0.52;
      }
    }

    // 6. Runway tip rising holographic chevrons
    for (let i = 0; i < holoChevrons.length; i++) {
      const ch = holoChevrons[i];
      ch.u = (ch.u + ch.speed * dt * (fever ? 1.45 : 1.0)) % 1;
    }

    // 7. Drifting neon data-sparks with subtle pointer breeze deflection
    const ptr = ctx.pointer;
    for (let i = 0; i < dataSparks.length; i++) {
      const p = dataSparks[i];
      p.x += p.vx * dt * (fever ? 1.45 : 1.0);
      p.y += (p.vy + Math.sin(time * 1.4 + p.ph) * 0.009) * dt;
      if (p.x > 1.05) p.x = -0.05;
      if (p.y < 0.03) p.y = 0.93;
      else if (p.y > 0.96) p.y = 0.05;

      // Gentle pointer repulsion/shimmer
      if (ptr) {
        const dx = p.x - ptr.x;
        const dy = p.y - ptr.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 0.022 && d2 > 1e-5) {
          const d = Math.sqrt(d2);
          const push = (1 - d / 0.148) * 0.032;
          p.ox = lerp(p.ox, (dx / d) * push, clamp(dt * 8, 0, 1));
          p.oy = lerp(p.oy, (dy / d) * push, clamp(dt * 8, 0, 1));
        } else {
          p.ox *= Math.pow(0.88, dt * 60);
          p.oy *= Math.pow(0.88, dt * 60);
        }
      } else {
        p.ox *= Math.pow(0.9, dt * 60);
        p.oy *= Math.pow(0.9, dt * 60);
      }
    }

    // 8. Step holographic rings
    wIdx = 0;
    for (let i = 0; i < holoRings.length; i++) {
      const r = holoRings[i];
      r.t += dt;
      if (r.t < r.dur) holoRings[wIdx++] = r;
    }
    holoRings.length = wIdx;

    // 9. Step transient catch wind streaks
    wIdx = 0;
    for (let i = 0; i < windStreaks.length; i++) {
      const s = windStreaks[i];
      s.t += dt;
      s.nx += s.vx * dt;
      s.ny += s.vy * dt;
      if (s.t < s.dur) windStreaks[wIdx++] = s;
    }
    windStreaks.length = wIdx;
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  BACK LAYER DRAWING HELPERS (Skyport Traffic, Sunset, Spires & Cloud Sea)
  // ═════════════════════════════════════════════════════════════════════════

  function _drawSunsetBloom(g, W, H, t, fever, pointer) {
    const sx = W * SUN_NX;
    const sy = H * SUN_NY;
    const breath = 0.90 + 0.10 * Math.sin(t * 0.75);
    const boost = 1 + (fever ? 0.16 : 0) + catchFlash * 0.18;

    g.save();
    g.globalCompositeOperation = 'lighter';

    // 1. Wide warm golden-pink twilight solar bloom
    const outerR = Math.max(W, H) * 0.42 * breath;
    const outerGrad = g.createRadialGradient(sx, sy, 0, sx, sy, outerR);
    outerGrad.addColorStop(0, `rgba(255, 244, 212, ${(0.28 * boost).toFixed(3)})`);
    outerGrad.addColorStop(0.22, `rgba(255, 178, 168, ${(0.18 * boost).toFixed(3)})`);
    outerGrad.addColorStop(0.55, `rgba(248, 114, 188, ${(0.09 * boost).toFixed(3)})`);
    outerGrad.addColorStop(1, 'rgba(248, 114, 188, 0)');
    g.fillStyle = outerGrad;
    g.beginPath();
    g.arc(sx, sy, outerR, 0, TAU);
    g.fill();

    // 2. Incandescent solar core pulse
    const coreR = Math.min(W, H) * 0.11 * breath;
    const coreGrad = g.createRadialGradient(sx, sy, 0, sx, sy, coreR);
    coreGrad.addColorStop(0, `rgba(255, 254, 240, ${(0.42 * boost).toFixed(3)})`);
    coreGrad.addColorStop(0.45, `rgba(255, 206, 152, ${(0.20 * boost).toFixed(3)})`);
    coreGrad.addColorStop(1, 'rgba(255, 160, 180, 0)');
    g.fillStyle = coreGrad;
    g.beginPath();
    g.arc(sx, sy, coreR, 0, TAU);
    g.fill();

    // 3. Delicate Shinkai anamorphic twilight lens streak through sun horizon
    const flareW = W * 0.34 * breath;
    const anamGrad = g.createLinearGradient(sx - flareW, sy, sx + flareW, sy);
    anamGrad.addColorStop(0, 'rgba(255, 165, 205, 0)');
    anamGrad.addColorStop(0.32, `rgba(255, 188, 198, ${(0.14 * boost).toFixed(3)})`);
    anamGrad.addColorStop(0.5, `rgba(255, 248, 224, ${(0.30 * boost).toFixed(3)})`);
    anamGrad.addColorStop(0.68, `rgba(255, 188, 198, ${(0.14 * boost).toFixed(3)})`);
    anamGrad.addColorStop(1, 'rgba(255, 165, 205, 0)');
    g.fillStyle = anamGrad;
    g.beginPath();
    g.ellipse(sx, sy, flareW, 3.2 + Math.sin(t * 1.1) * 0.8, 0, 0, TAU);
    g.fill();

    // 4. Subtle diagonal volumetric sun-flare streaks fanning down-right across the clouds
    const rayAngles = [0.22, 0.48, 0.78, 1.08, -0.34];
    for (let i = 0; i < rayAngles.length; i++) {
      const sway = Math.sin(t * (0.34 + i * 0.08) + i * 1.9) * 0.025;
      const ang = rayAngles[i] + sway;
      const rayLen = W * (0.28 + (i % 3) * 0.11);
      const halfStart = 4 + (i % 2) * 3;
      const halfEnd = 24 + (i % 3) * 16;
      const pulse = (0.55 + 0.45 * Math.sin(t * (0.6 + i * 0.17) + i * 2.3)) * boost;

      const ex = sx + Math.cos(ang) * rayLen;
      const ey = sy + Math.sin(ang) * rayLen;
      const nx = -Math.sin(ang);
      const ny = Math.cos(ang);

      const rg = g.createLinearGradient(sx, sy, ex, ey);
      rg.addColorStop(0, 'rgba(255, 240, 210, 0)');
      rg.addColorStop(0.14, `rgba(255, 224, 196, ${(0.105 * pulse).toFixed(3)})`);
      rg.addColorStop(0.55, `rgba(255, 152, 206, ${(0.055 * pulse).toFixed(3)})`);
      rg.addColorStop(1, 'rgba(255, 140, 210, 0)');

      g.fillStyle = rg;
      g.beginPath();
      g.moveTo(sx + nx * halfStart, sy + ny * halfStart);
      g.lineTo(sx - nx * halfStart, sy - ny * halfStart);
      g.lineTo(ex - nx * halfEnd, ey - ny * halfEnd);
      g.lineTo(ex + nx * halfEnd, ey + ny * halfEnd);
      g.closePath();
      g.fill();
    }

    // 5. Subtle camera optics lens-flare orbs drifting gently along sun-to-center axis
    const pxOff = pointer ? (pointer.x - 0.5) * 18 : 0;
    const pyOff = pointer ? (pointer.y - 0.5) * 10 : 0;
    const orbSpecs = [
      { k: 0.34, r: 16, col: 'rgba(255, 185, 220, 0.085)' },
      { k: 0.62, r: 9, col: 'rgba(130, 244, 255, 0.095)' },
      { k: 0.88, r: 22, col: 'rgba(255, 210, 175, 0.065)' },
    ];
    for (let i = 0; i < orbSpecs.length; i++) {
      const o = orbSpecs[i];
      const ox = lerp(sx, W * 0.66, o.k) + pxOff * o.k;
      const oy = lerp(sy, H * 0.62, o.k) + pyOff * o.k;
      const og = g.createRadialGradient(ox, oy, 0, ox, oy, o.r);
      og.addColorStop(0, o.col);
      og.addColorStop(0.7, o.col);
      og.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = og;
      g.beginPath();
      g.arc(ox, oy, o.r, 0, TAU);
      g.fill();
    }

    g.restore();
  }

  function _drawMegacityHolograms(g, W, H, t, fever) {
    const energy = 1 + (fever ? 0.35 : 0) + catchFlash * 0.45;
    g.save();
    g.globalCompositeOperation = 'lighter';

    for (let i = 0; i < CITY_SPIRES.length; i++) {
      const sp = CITY_SPIRES[i];
      const sx = sp.nx * W;
      const tipY = sp.tipY * H;
      const baseY = sp.baseY * H;

      // 1. Slow vertical holographic scan-beam rising gently above spire into twilight sky
      const beamH = (0.14 + (i % 2) * 0.05) * H * sp.scale;
      const beamTopY = Math.max(0, tipY - beamH * 0.65);
      const bwBot = sp.beamW * W * 0.48;
      const bwTop = sp.beamW * W * 1.15;
      const beamPulse = (0.58 + 0.42 * Math.sin(t * 0.95 + sp.phase)) * energy;

      const beamGrad = g.createLinearGradient(sx, baseY, sx, beamTopY);
      beamGrad.addColorStop(0, 'rgba(0,0,0,0)');
      beamGrad.addColorStop(0.28, sp.col);
      beamGrad.addColorStop(0.68, sp.alt);
      beamGrad.addColorStop(1, 'rgba(0,0,0,0)');

      g.globalAlpha = clamp(0.115 * beamPulse, 0, 0.28);
      g.fillStyle = beamGrad;
      g.beginPath();
      g.moveTo(sx - bwBot, baseY);
      g.lineTo(sx + bwBot, baseY);
      g.lineTo(sx + bwTop, beamTopY);
      g.lineTo(sx - bwTop, beamTopY);
      g.closePath();
      g.fill();

      // Slow rising curved holographic scan-arc ascending along the beam
      const scanU = (t * (0.22 + (i % 3) * 0.04) + sp.phase * 0.17) % 1;
      const scanY = lerp(baseY - 12, beamTopY + 10, scanU);
      const scanW = lerp(bwBot, bwTop, scanU) * 0.85;
      const scanA = Math.sin(scanU * Math.PI) * 0.34 * energy;
      if (scanA > 0.02) {
        g.globalAlpha = clamp(scanA, 0, 0.55);
        g.strokeStyle = sp.col;
        g.lineWidth = 1.4;
        g.beginPath();
        g.ellipse(sx, scanY, scanW, Math.max(2.2, scanW * 0.22), 0, Math.PI, TAU);
        g.stroke();
      }

      // 2. Pulsing holographic tip beacon & periodic expanding ping halo
      const pingCycle = (t * 0.42 + sp.phase * 0.22) % 1;
      const beaconFlash = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(t * (2.1 + i * 0.3) + sp.phase), 2);
      _drawStarGlint(g, sx, tipY, (4.2 + sp.scale * 2.4) * (0.85 + beaconFlash * 0.35), sp.col, '#ffffff', 0.55 * beaconFlash * energy);

      if (pingCycle < 0.55) {
        const pk = pingCycle / 0.55;
        const pr = (4 + easeOutCubic(pk) * 18) * sp.scale;
        g.globalAlpha = clamp((1 - pk) * 0.45 * energy, 0, 0.7);
        g.strokeStyle = sp.col;
        g.lineWidth = 1.3 * (1 - pk * 0.5);
        g.beginPath();
        g.arc(sx, tipY, pr, 0, TAU);
        g.stroke();
      }
    }

    // 3. Distant city facade breathing window-light micro-glints
    for (let i = 0; i < CITY_TWINKLES.length; i++) {
      const tw = CITY_TWINKLES[i];
      const pulse = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * tw.freq + tw.ph), 2);
      const tx = tw.nx * W;
      const ty = tw.ny * H;
      g.globalAlpha = clamp(pulse * 0.42 * energy, 0, 0.75);
      g.fillStyle = tw.col;
      g.beginPath();
      g.ellipse(tx, ty, tw.sz * 0.65, tw.sz * 1.35, 0, 0, TAU);
      g.fill();
    }

    g.restore();
  }

  function _drawHoverCruisers(g, W, H, t, fever) {
    const scBase = clamp(W / 960, 0.72, 1.32);

    for (let i = 0; i < cruisers.length; i++) {
      const c = cruisers[i];
      const cx = c.x * W;
      const cy = (c.baseY + Math.sin(t * c.bobFreq + c.ph) * c.bobAmp) * H;
      const sc = c.scale * scBase;
      const dir = c.dir;

      g.save();

      // 1. Tapered luminous ion-engine contrail ribbon behind vessel
      const trailPx = c.trailLen * W * (fever ? 1.18 : 1.0);
      const tailX = cx - dir * 18 * sc;
      const tailEndX = tailX - dir * trailPx;
      const segs = 12;

      g.save();
      g.globalCompositeOperation = 'lighter';
      const trailGrad = g.createLinearGradient(tailX, cy, tailEndX, cy);
      trailGrad.addColorStop(0, _rgba(c.trailRgb, 0.58));
      trailGrad.addColorStop(0.28, _rgba(c.trailRgb, 0.26));
      trailGrad.addColorStop(1, _rgba(c.trailRgb, 0));

      g.fillStyle = trailGrad;
      g.beginPath();
      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        const px = lerp(tailX, tailEndX, u);
        const wave = Math.sin(t * 2.8 - u * 4.5 + c.ph) * (1.5 + u * 4.2) * sc;
        const halfW = (2.8 * (1 - u * 0.85) + u * 0.6) * sc;
        const py = cy + 1.5 * sc + wave - halfW;
        if (s === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      for (let s = segs; s >= 0; s--) {
        const u = s / segs;
        const px = lerp(tailX, tailEndX, u);
        const wave = Math.sin(t * 2.8 - u * 4.5 + c.ph) * (1.5 + u * 4.2) * sc;
        const halfW = (2.8 * (1 - u * 0.85) + u * 0.6) * sc;
        const py = cy + 1.5 * sc + wave + halfW;
        g.lineTo(px, py);
      }
      g.closePath();
      g.fill();

      // Crisp inner hot contrail filament
      g.strokeStyle = 'rgba(255, 255, 255, 0.52)';
      g.lineWidth = Math.max(0.8, 1.3 * sc);
      g.beginPath();
      for (let s = 0; s <= 8; s++) {
        const u = s / 8;
        const px = lerp(tailX, lerp(tailX, tailEndX, 0.58), u);
        const wave = Math.sin(t * 2.8 - u * 2.6 + c.ph) * (1.2 + u * 2.2) * sc;
        if (s === 0) g.moveTo(px, cy + 1.5 * sc + wave);
        else g.lineTo(px, cy + 1.5 * sc + wave);
      }
      g.stroke();
      g.restore();

      // 2. Stylized anime cel-shaded aero-vessel hull
      g.translate(cx, cy);
      g.scale(dir * sc, sc);

      if (c.kind === 'cruiser') {
        // Sleek streamlined luxury sky-airship matching the painted blimps
        // Dorsal & ventral stabilizer fins
        g.fillStyle = '#364682';
        g.beginPath();
        g.moveTo(-22, -4);
        g.lineTo(-33, -12);
        g.lineTo(-14, -6);
        g.closePath();
        g.fill();
        g.beginPath();
        g.moveTo(-20, 4);
        g.lineTo(-30, 10);
        g.lineTo(-12, 5);
        g.closePath();
        g.fill();

        const traceCruiserHull = () => {
          g.beginPath();
          g.moveTo(28, 0.5);
          g.bezierCurveTo(22, -9.5, -8, -11.5, -27, -2.5);
          g.lineTo(-29, 2);
          g.bezierCurveTo(-12, 9.5, 16, 9, 28, 0.5);
          g.closePath();
        };

        // Base twilight shadow body
        traceCruiserHull();
        g.fillStyle = '#3c4c8d';
        g.fill();

        // Sunlit top cel highlight clipped inside hull
        g.save();
        traceCruiserHull();
        g.clip();
        const topGrad = g.createLinearGradient(0, -11, 0, 4);
        topGrad.addColorStop(0, '#c8d6ff');
        topGrad.addColorStop(0.55, '#7a90d6');
        topGrad.addColorStop(1, 'rgba(60, 76, 141, 0)');
        g.fillStyle = topGrad;
        g.fillRect(-32, -13, 64, 14);
        // Warm sunset rim kiss on nose
        g.fillStyle = 'rgba(255, 198, 206, 0.5)';
        g.beginPath();
        g.ellipse(18, -2, 12, 5, 0.2, 0, TAU);
        g.fill();
        g.restore();

        // Crisp subtle anime ink contour
        traceCruiserHull();
        g.strokeStyle = 'rgba(29, 26, 74, 0.72)';
        g.lineWidth = 1.25;
        g.stroke();

        // Glowing neon flank energy strip
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.strokeStyle = c.trimCol;
        g.lineWidth = 2.4;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(-19, 1);
        g.quadraticCurveTo(2, 2.8, 19, 0.4);
        g.stroke();
        g.strokeStyle = '#ffffff';
        g.lineWidth = 1.0;
        g.stroke();
        g.restore();
      } else if (c.kind === 'skiff') {
        // Sleek swept-wing cyber patrol skiff
        const traceSkiffHull = () => {
          g.beginPath();
          g.moveTo(22, 1);
          g.quadraticCurveTo(8, -7.5, -18, -5.5);
          g.lineTo(-24, -1.5);
          g.lineTo(-19, 5);
          g.quadraticCurveTo(4, 7.5, 22, 1);
          g.closePath();
        };

        // Upper swept wing
        g.fillStyle = '#4c5ba0';
        g.beginPath();
        g.moveTo(-4, -3);
        g.lineTo(-22, -11);
        g.lineTo(-14, -2);
        g.closePath();
        g.fill();

        traceSkiffHull();
        g.fillStyle = '#333e7a';
        g.fill();
        g.save();
        traceSkiffHull();
        g.clip();
        g.fillStyle = '#9aaef0';
        g.fillRect(-24, -9, 48, 8);
        g.restore();

        traceSkiffHull();
        g.strokeStyle = 'rgba(29, 26, 74, 0.78)';
        g.lineWidth = 1.15;
        g.stroke();

        // Glowing cockpit canopy visor
        g.fillStyle = '#7bfaff';
        g.beginPath();
        g.ellipse(8, -1.6, 5.5, 2.0, 0.14, 0, TAU);
        g.fill();

        // Glowing neon magenta side trim
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.strokeStyle = c.trimCol;
        g.lineWidth = 2.1;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(-16, 2.2);
        g.lineTo(14, 1.4);
        g.stroke();
        // Belly anti-grav hover glow
        const ag = g.createRadialGradient(-2, 7, 0, -2, 7, 11);
        ag.addColorStop(0, 'rgba(90, 248, 255, 0.55)');
        ag.addColorStop(1, 'rgba(90, 248, 255, 0)');
        g.fillStyle = ag;
        g.beginPath();
        g.ellipse(-2, 7, 11, 3.6, 0, 0, TAU);
        g.fill();
        g.restore();
      } else {
        // Nimble courier hover-drone
        const traceDroneHull = () => {
          g.beginPath();
          g.moveTo(15, 0);
          g.quadraticCurveTo(6, -6.5, -13, -3.5);
          g.lineTo(-16, 1.5);
          g.quadraticCurveTo(2, 6.2, 15, 0);
          g.closePath();
        };

        traceDroneHull();
        g.fillStyle = '#3b4887';
        g.fill();
        g.save();
        traceDroneHull();
        g.clip();
        g.fillStyle = '#b4c8ff';
        g.fillRect(-16, -7, 34, 6.5);
        g.restore();
        traceDroneHull();
        g.strokeStyle = 'rgba(29, 26, 74, 0.75)';
        g.lineWidth = 1.1;
        g.stroke();

        g.save();
        g.globalCompositeOperation = 'lighter';
        g.strokeStyle = c.trimCol;
        g.lineWidth = 1.9;
        g.beginPath();
        g.moveTo(-11, 1);
        g.lineTo(10, 0.2);
        g.stroke();
        g.restore();
      }

      // 3. Thruster ion exhaust glow & periodic blinking nav light
      g.save();
      g.globalCompositeOperation = 'lighter';
      const engX = c.kind === 'cruiser' ? -27 : c.kind === 'skiff' ? -21 : -14;
      const engGrad = g.createRadialGradient(engX, 1, 0, engX, 1, 8.5);
      engGrad.addColorStop(0, '#ffffff');
      engGrad.addColorStop(0.4, c.trimCol);
      engGrad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = engGrad;
      g.beginPath();
      g.arc(engX, 1, 8.5, 0, TAU);
      g.fill();

      // Blinking strobe nav light on belly/wingtip
      const blink = Math.sin(t * c.navFreq + c.ph) > 0.62 ? 1 : 0.15;
      const navX = c.kind === 'cruiser' ? 16 : 8;
      const navY = c.kind === 'cruiser' ? 5.2 : 4.2;
      const navCol = i % 2 === 0 ? '#ff49b0' : '#40f5ff';
      const navGrad = g.createRadialGradient(navX, navY, 0, navX, navY, 6 * blink + 2);
      navGrad.addColorStop(0, '#ffffff');
      navGrad.addColorStop(0.45, navCol);
      navGrad.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = blink;
      g.fillStyle = navGrad;
      g.beginPath();
      g.arc(navX, navY, 6 * blink + 2, 0, TAU);
      g.fill();
      g.restore();

      g.restore();
    }
  }

  function _drawDistantUFO(g, W, H, t) {
    if (!ufo.active) return;
    const k = clamp(ufo.t / ufo.dur, 0, 1);
    const fade = clamp(k * 7, 0, 1) * clamp((1 - k) * 6, 0, 1);
    if (fade <= 0.01) return;

    const ux = ufo.x * W;
    const uy = ufo.y * H;
    const sc = clamp(W / 960, 0.75, 1.25) * 0.85;

    g.save();
    g.globalAlpha = fade;

    // 1. Shimmering curved neon stardust wake behind the darting UFO
    if (ufo.trail.length > 2) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let i = 1; i < ufo.trail.length; i++) {
        const a = ufo.trail[i - 1];
        const b = ufo.trail[i];
        const u = i / ufo.trail.length;
        g.strokeStyle = i % 2 === 0 ? 'rgba(92, 250, 255, 0.45)' : 'rgba(255, 112, 200, 0.42)';
        g.lineWidth = u * 3.0 * sc;
        g.lineCap = 'round';
        g.globalAlpha = fade * u * 0.55;
        g.beginPath();
        g.moveTo(a.x * W, a.y * H);
        g.lineTo(b.x * W, b.y * H);
        g.stroke();
      }
      g.restore();
    }

    // 2. Brief playful holographic scan beam when hovering in the clouds
    if (ufo.hovering) {
      const scanPulse = 0.5 + 0.5 * Math.sin(t * 14);
      g.save();
      g.globalCompositeOperation = 'lighter';
      const coneH = 44 * sc;
      const cg = g.createLinearGradient(ux, uy + 3 * sc, ux, uy + coneH);
      cg.addColorStop(0, `rgba(92, 250, 255, ${(0.34 * scanPulse).toFixed(3)})`);
      cg.addColorStop(1, 'rgba(92, 250, 255, 0)');
      g.fillStyle = cg;
      g.beginPath();
      g.moveTo(ux - 4 * sc, uy + 3 * sc);
      g.lineTo(ux + 4 * sc, uy + 3 * sc);
      g.lineTo(ux + 18 * sc, uy + coneH);
      g.lineTo(ux - 18 * sc, uy + coneH);
      g.closePath();
      g.fill();
      g.restore();
    }

    // 3. Cute sleek retro-cyber anime saucer silhouette
    g.translate(ux, uy);
    g.rotate(Math.sin(t * 4.5) * 0.12 + (ufo.hovering ? 0 : ufo.dir * 0.1));
    g.scale(sc, sc);

    // Metallic lower hull disc
    g.fillStyle = '#4c5998';
    g.strokeStyle = 'rgba(29, 26, 74, 0.8)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.ellipse(0, 1.5, 13.5, 4.2, 0, 0, TAU);
    g.fill();
    g.stroke();

    // Glowing cyan glass dome
    const domeGrad = g.createRadialGradient(-2, -3.5, 0.5, 0, -1, 7.5);
    domeGrad.addColorStop(0, '#ffffff');
    domeGrad.addColorStop(0.5, '#72f8ff');
    domeGrad.addColorStop(1, '#4c7cff');
    g.fillStyle = domeGrad;
    g.beginPath();
    g.ellipse(0, -1, 6.2, 4.4, 0, Math.PI, TAU);
    g.closePath();
    g.fill();
    g.stroke();

    // Spinning neon rim lights around saucer edge
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const ang = t * 5.2 + (i / 4) * TAU;
      const lx = Math.cos(ang) * 10.5;
      const ly = 1.5 + Math.sin(ang) * 2.1;
      if (Math.sin(ang) >= -0.3) {
        g.fillStyle = i % 2 === 0 ? '#ff60c4' : '#5cfaff';
        g.beginPath();
        g.arc(lx, ly, 1.9, 0, TAU);
        g.fill();
      }
    }
    g.restore();

    g.restore();
  }

  function _clipExcludingCyberPier(g, W, H, topY, height) {
    // Even-odd clip mask matching the cantilevered cyber-deck & underside strut in spot4_neon.webp
    // so drifting cloud-sea wisps, reflections, and caustics glide cleanly BEHIND the steel pier!
    g.beginPath();
    g.rect(0, topY, W, height);
    g.moveTo(0, H * 0.562);
    g.lineTo(W * 0.388, H * 0.608);
    g.lineTo(W * 0.386, H * 0.638);
    g.lineTo(W * 0.352, H * 0.654);
    g.lineTo(W * 0.270, H * 0.672);
    g.lineTo(W * 0.236, H * 0.730);
    g.lineTo(W * 0.088, H * 0.748);
    g.lineTo(0, H * 0.912);
    g.closePath();
    g.clip('evenodd');
  }

  function _drawCloudSeaMirror(g, W, H, t, fever, activeBaits, bobbers, pointer) {
    const waterTop = H * WATER_Y;
    const seaH = H - waterTop;
    if (seaH <= 4) return;
    const energy = 1 + (fever ? 0.34 : 0) + catchFlash * 0.4;

    g.save();

    // 1. Soft feathered horizon mist seam blending sky clouds seamlessly into mirror sea (masked behind pier)
    const seamH = Math.max(18, H * 0.065);
    g.save();
    _clipExcludingCyberPier(g, W, H, waterTop - seamH * 0.55, seamH * 1.4);
    const seamGrad = g.createLinearGradient(0, waterTop - seamH * 0.5, 0, waterTop + seamH * 0.75);
    seamGrad.addColorStop(0, 'rgba(255, 224, 246, 0)');
    seamGrad.addColorStop(0.45, `rgba(255, 220, 244, ${(0.18 * energy).toFixed(3)})`);
    seamGrad.addColorStop(0.72, `rgba(182, 232, 255, ${(0.12 * energy).toFixed(3)})`);
    seamGrad.addColorStop(1, 'rgba(182, 232, 255, 0)');
    g.fillStyle = seamGrad;
    g.fillRect(0, waterTop - seamH * 0.5, W, seamH * 1.25);
    g.restore();

    // Clip dynamic mirror reflections & drifting cloud wisps strictly below horizon & behind the pier
    g.save();
    _clipExcludingCyberPier(g, W, H, waterTop - 2, seaH + 4);

    // 2. Shimmering vertical pink/cyan neon skyscraper reflections rippling softly across mirror cloud-water
    g.save();
    g.globalCompositeOperation = 'lighter';

    for (let c = 0; c < REFLECTION_COLS.length; c++) {
      const col = REFLECTION_COLS[c];
      const cx = col.nx * W;
      const baseW = col.width * W;

      // Soft feathered vertical wash core (gradually widens and fades toward foreground)
      const colGrad = g.createLinearGradient(cx, waterTop, cx, H);
      colGrad.addColorStop(0, _rgba(col.topRgb, col.alpha * 0.75 * energy));
      colGrad.addColorStop(0.42, _rgba(col.midRgb, col.alpha * 0.55 * energy));
      colGrad.addColorStop(1, _rgba(col.midRgb, 0));
      g.fillStyle = colGrad;
      g.beginPath();
      g.moveTo(cx - baseW * 0.45, waterTop);
      g.lineTo(cx + baseW * 0.45, waterTop);
      g.lineTo(cx + baseW * 1.25, H);
      g.lineTo(cx - baseW * 1.25, H);
      g.closePath();
      g.fill();

      // Organic perspective-foreshortened curved water shimmer slices (Shinkai liquid light!)
      const slices = 11;
      for (let r = 0; r < slices; r++) {
        const u = (r + 0.35) / slices;
        const depth = u * u; // perspective foreshortening near horizon
        const ry = waterTop + 5 + depth * (seaH - 12);
        const swayX = Math.sin(t * col.speed + r * 1.45 + col.phase) * (5 + depth * 18);
        const halfLen = baseW * (0.34 + depth * 0.72) * (0.7 + 0.3 * Math.sin(t * 2.1 + r * 2.3 + col.phase));
        const thick = 1.4 + depth * 3.8;
        const arch = Math.cos(t * 1.8 + r * 1.7 + col.phase) * (1.2 + depth * 2.4);
        const shimmerA = (0.28 + 0.72 * Math.pow(0.5 + 0.5 * Math.sin(t * (col.speed * 1.5) + r * 2.1 + col.phase), 2))
          * col.alpha * 1.35 * (1 - depth * 0.35) * energy;

        const rx = cx + swayX;
        const sliceGrad = g.createLinearGradient(rx - halfLen, ry, rx + halfLen, ry);
        sliceGrad.addColorStop(0, _rgba(col.midRgb, 0));
        sliceGrad.addColorStop(0.28, _rgba(col.midRgb, shimmerA * 0.75));
        sliceGrad.addColorStop(0.5, _rgba(col.topRgb, shimmerA));
        sliceGrad.addColorStop(0.72, _rgba(col.midRgb, shimmerA * 0.75));
        sliceGrad.addColorStop(1, _rgba(col.midRgb, 0));

        g.fillStyle = sliceGrad;
        g.beginPath();
        g.moveTo(rx - halfLen, ry);
        g.quadraticCurveTo(rx, ry - thick + arch, rx + halfLen, ry);
        g.quadraticCurveTo(rx, ry + thick + arch, rx - halfLen, ry);
        g.closePath();
        g.fill();
      }
    }

    // Warm sunset horizon sheen shimmering softly across left-mid mirror water
    const sunRefX = W * 0.34;
    const sunRefW = W * 0.22;
    const sunRefGrad = g.createRadialGradient(sunRefX, waterTop + seaH * 0.22, 6, sunRefX, waterTop + seaH * 0.22, sunRefW);
    sunRefGrad.addColorStop(0, `rgba(255, 212, 188, ${(0.16 * energy).toFixed(3)})`);
    sunRefGrad.addColorStop(0.55, `rgba(255, 140, 200, ${(0.08 * energy).toFixed(3)})`);
    sunRefGrad.addColorStop(1, 'rgba(255, 140, 200, 0)');
    g.fillStyle = sunRefGrad;
    g.beginPath();
    g.ellipse(sunRefX, waterTop + seaH * 0.22, sunRefW, seaH * 0.38, 0, 0, TAU);
    g.fill();

    // Active Baits organic feathered shimmer pools (never flat rectangles!)
    if (Array.isArray(activeBaits) && activeBaits.length > 0) {
      for (let i = 0; i < activeBaits.length; i++) {
        const bid = activeBaits[i];
        const rgb = BAIT_GLOW_COLORS[bid];
        if (!rgb) continue;
        const bx = W * (0.48 + (i % 3) * 0.14) + Math.sin(t * 0.7 + i * 2.1) * 28;
        const by = waterTop + seaH * (0.36 + (i % 2) * 0.22);
        const br = W * 0.16;
        const pulse = 0.75 + 0.25 * Math.sin(t * 1.9 + i * 1.4);
        const bg = g.createRadialGradient(bx, by, 4, bx, by, br);
        bg.addColorStop(0, _rgba(rgb, 0.19 * pulse));
        bg.addColorStop(0.55, _rgba(rgb, 0.08 * pulse));
        bg.addColorStop(1, _rgba(rgb, 0));
        g.fillStyle = bg;
        g.beginPath();
        g.ellipse(bx, by, br, seaH * 0.30, 0, 0, TAU);
        g.fill();
      }
    }

    // Subtle pointer reflection shimmer on mirror cloud-sea
    if (pointer && pointer.y >= WATER_Y - 0.02) {
      const px = pointer.x * W;
      const py = pointer.y * H;
      const pr = 56;
      const pg = g.createRadialGradient(px, py, 2, px, py, pr);
      pg.addColorStop(0, 'rgba(255, 178, 236, 0.18)');
      pg.addColorStop(0.55, 'rgba(92, 248, 255, 0.09)');
      pg.addColorStop(1, 'rgba(92, 248, 255, 0)');
      g.fillStyle = pg;
      g.beginPath();
      g.ellipse(px, py, pr, pr * 0.34, 0, 0, TAU);
      g.fill();
    }

    // Soft glowing reflections beneath active bobbers in the cloud sea
    if (Array.isArray(bobbers)) {
      for (let i = 0; i < bobbers.length; i++) {
        const b = bobbers[i];
        if (!b) continue;
        const bx = (b.xNorm ?? b.x ?? 0.5) * W;
        const by = (b.yNorm ?? b.y ?? 0.75) * H;
        if (by < waterTop - 10) continue;
        const pulse = 0.7 + 0.3 * Math.sin(t * 4.2 + i * 1.8);
        const bg = g.createRadialGradient(bx, by + 3, 1, bx, by + 3, 30);
        bg.addColorStop(0, `rgba(130, 250, 255, ${(0.28 * pulse).toFixed(3)})`);
        bg.addColorStop(0.5, `rgba(255, 112, 200, ${(0.14 * pulse).toFixed(3)})`);
        bg.addColorStop(1, 'rgba(255, 112, 200, 0)');
        g.fillStyle = bg;
        g.beginPath();
        g.ellipse(bx, by + 3, 30, 11, 0, 0, TAU);
        g.fill();
      }
    }

    // 3. Delicate organic perspective-foreshortened caustic wave ribbons (via vfxEngine)
    drawWaterCaustics(g, W * 0.22, waterTop + 2, W * 0.78, seaH - 4, {
      time: t * 0.85,
      color: 'rgba(175, 248, 255, 0.16)',
      scale: clamp(W / 960, 0.75, 1.25),
      rows: 6,
      shimmer: fever ? 1.4 : 1.0,
    });
    drawWaterCaustics(g, W * 0.28, waterTop + 8, W * 0.72, seaH - 10, {
      time: t * 0.65 + 7.2,
      color: 'rgba(255, 156, 224, 0.12)',
      scale: clamp(W / 960, 0.75, 1.25) * 0.92,
      rows: 5,
      shimmer: fever ? 1.3 : 0.95,
    });

    g.restore(); // end additive mirror highlights

    // 4. Soft drifting layered pastel cloud-sea wisps (painterly multi-lobe translucent vapour drifts)
    for (let i = 0; i < cloudWisps.length; i++) {
      const w = cloudWisps[i];
      const wx = w.x * W;
      const wy = w.y * H + Math.sin(t * 0.6 + w.ph) * (w.depth === 0 ? 2.5 : 4.5);
      const rx = w.rx * W;
      const ry = w.ry * H;

      // Subtle cool violet-periwinkle soft underside volume
      const baseGrad = g.createRadialGradient(wx, wy + ry * 0.25, ry * 0.1, wx, wy + ry * 0.1, rx);
      baseGrad.addColorStop(0, _rgba(w.shadeRgb, w.alpha * 0.55));
      baseGrad.addColorStop(0.6, _rgba(w.shadeRgb, w.alpha * 0.22));
      baseGrad.addColorStop(1, _rgba(w.shadeRgb, 0));
      g.fillStyle = baseGrad;
      g.beginPath();
      g.ellipse(wx, wy + ry * 0.2, rx, ry * 0.95, 0, 0, TAU);
      g.fill();

      // Multi-lobe painterly pastel vapour billows
      for (let l = 0; l < w.lobes; l++) {
        const u = w.lobes > 1 ? l / (w.lobes - 1) - 0.5 : 0;
        const h0 = hash2(w.seed + l * 4.7, 1.9);
        const h1 = hash2(w.seed + l * 8.1, 5.3);
        const lx = wx + u * rx * 1.15 + (h0 - 0.5) * rx * 0.22;
        const ly = wy - (1 - Math.abs(u) * 1.5) * ry * 0.35 + (h1 - 0.5) * ry * 0.32;
        const lrx = rx * (0.38 + (1 - Math.abs(u)) * 0.24 + h0 * 0.12);
        const lry = ry * (0.58 + h1 * 0.36);

        const lobeGrad = g.createRadialGradient(lx - lrx * 0.15, ly - lry * 0.25, lry * 0.08, lx, ly, lrx);
        lobeGrad.addColorStop(0, _rgba(w.tintRgb, w.alpha * 0.72));
        lobeGrad.addColorStop(0.52, _rgba(w.tintRgb, w.alpha * 0.30));
        lobeGrad.addColorStop(1, _rgba(w.tintRgb, 0));
        g.fillStyle = lobeGrad;
        g.beginPath();
        g.ellipse(lx, ly, lrx, lry, 0, 0, TAU);
        g.fill();
      }
    }

    g.restore(); // end sea clip
    g.restore();
  }

  function _drawWingedFish(g, W, H, t) {
    if (!wingedFish.length) return;
    const scBase = clamp(W / 960, 0.75, 1.25);

    g.save();
    for (let i = 0; i < wingedFish.length; i++) {
      const f = wingedFish[i];
      const k = clamp(f.t / f.dur, 0, 1);
      const fade = clamp(k * 9, 0, 1) * clamp((1 - k) * 9, 0, 1);
      if (fade <= 0.01) continue;

      const fx = lerp(f.x0, f.x1, k) * W;
      const fy = (f.baseY - Math.sin(k * Math.PI) * f.arcH) * H;
      // Tangent angle along parabolic leap
      const dx = (f.x1 - f.x0) * W;
      const dy = -Math.cos(k * Math.PI) * Math.PI * f.arcH * H;
      const ang = Math.atan2(dy, dx);
      const sc = f.scale * scBase;
      const flap = Math.sin(t * f.wingFreq + f.ph);

      // Delicate glowing vapour arc ribbon behind flying fish
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let s = 1; s <= 5; s++) {
        const pk = clamp(k - s * 0.032, 0, 1);
        const tx = lerp(f.x0, f.x1, pk) * W;
        const ty = (f.baseY - Math.sin(pk * Math.PI) * f.arcH) * H;
        g.globalAlpha = fade * (1 - s / 6) * 0.45;
        g.fillStyle = s % 2 === 0 ? f.col : f.accent;
        g.beginPath();
        g.arc(tx, ty, (2.2 - s * 0.3) * sc, 0, TAU);
        g.fill();
      }

      // Luminous body glow aura
      g.translate(fx, fy);
      g.rotate(ang);
      if (f.dir < 0) g.scale(1, -1);

      const aura = g.createRadialGradient(0, 0, 1, 0, 0, 18 * sc);
      aura.addColorStop(0, f.col);
      aura.addColorStop(0.45, f.accent);
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = fade * 0.42;
      g.fillStyle = aura;
      g.beginPath();
      g.arc(0, 0, 18 * sc, 0, TAU);
      g.fill();

      // Translucent fluttering crystalline wing-fins
      g.globalAlpha = fade * 0.78;
      g.fillStyle = f.col;
      g.beginPath();
      g.moveTo(2 * sc, -1 * sc);
      g.quadraticCurveTo(-2 * sc, (-13 - flap * 4.5) * sc, -11 * sc, (-7 - flap * 3) * sc);
      g.quadraticCurveTo(-5 * sc, -3 * sc, -4 * sc, 0);
      g.closePath();
      g.fill();

      g.globalAlpha = fade * 0.55;
      g.fillStyle = f.accent;
      g.beginPath();
      g.moveTo(1 * sc, 1 * sc);
      g.quadraticCurveTo(-3 * sc, (10 - flap * 3.5) * sc, -9 * sc, (6 - flap * 2) * sc);
      g.quadraticCurveTo(-4 * sc, 2 * sc, -4 * sc, 0);
      g.closePath();
      g.fill();

      // Graceful glowing fish body silhouette & forked tail
      g.globalAlpha = fade * 0.92;
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.moveTo(11 * sc, 0);
      g.quadraticCurveTo(3 * sc, -3.6 * sc, -8 * sc, -1.2 * sc);
      g.lineTo(-14 * sc, -4.5 * sc);
      g.lineTo(-11.5 * sc, 0);
      g.lineTo(-14 * sc, 4.5 * sc);
      g.lineTo(-8 * sc, 1.2 * sc);
      g.quadraticCurveTo(3 * sc, 3.6 * sc, 11 * sc, 0);
      g.closePath();
      g.fill();
      g.restore();
    }
    g.restore();
  }

  function _drawHoloRings(g, W, H) {
    if (!holoRings.length) return;
    g.save();
    for (let i = 0; i < holoRings.length; i++) {
      const r = holoRings[i];
      const k = clamp(r.t / r.dur, 0, 1);
      const cx = r.nx * W;
      const cy = r.ny * H;
      const exp = 0.22 + easeOutCubic(k) * 0.88;
      const fade = (1 - easeInCubic(clamp((k - 0.25) / 0.75, 0, 1))) * clamp(k * 10, 0, 1);
      if (fade <= 0.01) continue;

      const rx = r.maxRx * exp;
      const ry = (r.skyPing ? r.maxRx : r.maxRy) * exp;

      // 1. Anime specular water ripple base (for cloud-sea rings)
      if (!r.skyPing) {
        drawAnimeRipple(g, cx, cy, r.maxRx * 0.92, r.maxRy * 0.92, k, {
          color: '#ffe6f7',
          accent: r.color,
          lw: 2.2,
          doubleRing: true,
        });
      }

      // 2. Holographic neon segmented cyber ring & additive bloom
      g.save();
      g.globalCompositeOperation = 'lighter';

      // Center holographic impact flare
      if (k < 0.45) {
        const fk = 1 - k / 0.45;
        const fg = g.createRadialGradient(cx, cy, 0, cx, cy, rx * 0.72);
        fg.addColorStop(0, '#ffffff');
        fg.addColorStop(0.38, r.color);
        fg.addColorStop(1, 'rgba(0,0,0,0)');
        g.globalAlpha = 0.34 * fk;
        g.fillStyle = fg;
        g.beginPath();
        g.ellipse(cx, cy, rx * 0.72, ry * 0.72, 0, 0, TAU);
        g.fill();
      }

      // Outer segmented holographic telemetry arcs
      const rotOff = r.t * 1.4 + r.seed * TAU;
      g.strokeStyle = r.color;
      g.lineWidth = Math.max(0.8, 2.2 * (1 - k * 0.6));
      g.globalAlpha = 0.78 * fade;
      for (let s = 0; s < 4; s++) {
        const a0 = rotOff + s * (Math.PI * 0.5) + 0.14;
        const a1 = a0 + Math.PI * 0.34;
        g.beginPath();
        g.ellipse(cx, cy, rx * 1.08, ry * 1.08, 0, a0, a1);
        g.stroke();
      }

      // Inner counter-rotating cyan highlight ring & tick pips
      g.strokeStyle = r.accent;
      g.lineWidth = Math.max(0.6, 1.5 * (1 - k * 0.55));
      g.globalAlpha = 0.65 * fade;
      for (let s = 0; s < 3; s++) {
        const a0 = -rotOff * 1.3 + s * (TAU / 3) + 0.18;
        const a1 = a0 + 1.15;
        g.beginPath();
        g.ellipse(cx, cy, rx * 0.72, ry * 0.72, 0, a0, a1);
        g.stroke();
      }

      // Crisp cyber reticle ticks at 4 cardinal points
      g.fillStyle = '#ffffff';
      g.globalAlpha = 0.8 * fade;
      for (let s = 0; s < 4; s++) {
        const a = rotOff + s * (Math.PI * 0.5);
        const tx = cx + Math.cos(a) * rx * 1.08;
        const ty = cy + Math.sin(a) * ry * 1.08;
        g.beginPath();
        g.arc(tx, ty, Math.max(0.8, 1.8 * (1 - k * 0.5)), 0, TAU);
        g.fill();
      }

      g.restore();
    }
    g.restore();
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  FRONT LAYER DRAWING HELPERS (Cyber Runway Polish, Wind Ribbons, Data Sparks)
  // ═════════════════════════════════════════════════════════════════════════

  function _drawCyberRunwayPolish(g, W, H, t, fever) {
    // Matches the exact painted magenta neon strip on the left cyber-platform in spot4_neon.webp:
    // Left edge (0.0, 0.646) rising gently in perspective to runway tip corner (0.378, 0.622)
    const x0 = 0;
    const y0 = H * 0.646;
    const x1 = W * 0.378;
    const y1 = H * 0.622;
    const tipEndX = W * 0.384;
    const tipEndY = H * 0.630;
    const energy = 1 + (fever ? 0.38 : 0) + catchFlash * 0.55;

    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    g.lineJoin = 'round';

    // 1. Subtle breathing ambient magenta-pink energy glow hugging the cyber edge strip
    const breath = (0.76 + 0.24 * Math.sin(t * 2.4)) * energy;
    g.strokeStyle = `rgba(255, 73, 176, ${(0.24 * breath).toFixed(3)})`;
    g.lineWidth = Math.max(5, H * 0.015);
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.lineTo(tipEndX, tipEndY);
    g.stroke();

    // 2. Animated luminous pulse packets racing along the cyber runway strip toward the tip
    const pulseSpeed = fever ? 0.58 : 0.34;
    for (let i = 0; i < 2; i++) {
      const u = (t * pulseSpeed + i * 0.52) % 1.18;
      if (u > 1.08) continue;
      const headU = clamp(u, 0, 1);
      const tailU = clamp(u - 0.16, 0, 1);
      if (headU - tailU < 0.01) continue;

      const hx = lerp(x0, x1, headU);
      const hy = lerp(y0, y1, headU);
      const tx = lerp(x0, x1, tailU);
      const ty = lerp(y0, y1, tailU);
      const isCyan = i === 1;
      const fade = clamp(headU * 6, 0, 1) * clamp((1.08 - u) * 8, 0, 1);

      const pg = g.createLinearGradient(tx, ty, hx, hy);
      pg.addColorStop(0, 'rgba(0,0,0,0)');
      pg.addColorStop(0.55, isCyan ? `rgba(64, 245, 255, ${(0.68 * fade * energy).toFixed(3)})` : `rgba(255, 96, 200, ${(0.72 * fade * energy).toFixed(3)})`);
      pg.addColorStop(1, `rgba(255, 255, 255, ${(0.92 * fade * energy).toFixed(3)})`);

      // Wide outer halo stroke
      g.strokeStyle = pg;
      g.lineWidth = Math.max(4.5, H * 0.012);
      g.beginPath();
      g.moveTo(tx, ty);
      g.lineTo(hx, hy);
      g.stroke();

      // Razor-sharp incandescent core filament
      g.lineWidth = Math.max(1.8, H * 0.0045);
      g.beginPath();
      g.moveTo(lerp(tx, hx, 0.35), lerp(ty, hy, 0.35));
      g.lineTo(hx, hy);
      g.stroke();

      // Tip burst glint as packet reaches the cantilevered nose
      if (headU > 0.92) {
        const tk = (headU - 0.92) / 0.08;
        _drawStarGlint(g, x1, y1, 6.5 * tk * energy, isCyan ? '#40f5ff' : '#ff60c4', '#ffffff', 0.72 * fade);
      }
    }

    // 3. Subtle pulsing electric cyan glow along lower-left structural strut energy conduit
    const strutPulse = (0.55 + 0.45 * Math.sin(t * 2.9 + 1.2)) * energy;
    const sx0 = W * 0.022;
    const sy0 = H * 0.758;
    const sx1 = W * 0.062;
    const sy1 = H * 0.692;
    g.strokeStyle = `rgba(64, 245, 255, ${(0.34 * strutPulse).toFixed(3)})`;
    g.lineWidth = Math.max(4, H * 0.011);
    g.beginPath();
    g.moveTo(sx0, sy0);
    g.lineTo(sx1, sy1);
    g.stroke();
    g.strokeStyle = `rgba(235, 254, 255, ${(0.55 * strutPulse).toFixed(3)})`;
    g.lineWidth = 1.6;
    g.stroke();

    // 4. Tiny rising holographic chevrons & telemetry motes hovering near the runway tip
    const sc = clamp(W / 960, 0.75, 1.25);
    for (let i = 0; i < holoChevrons.length; i++) {
      const ch = holoChevrons[i];
      const u = ch.u;
      const alpha = Math.sin(u * Math.PI) * (0.58 + (fever ? 0.22 : 0));
      if (alpha <= 0.02) continue;

      const baseX = W * (0.338 + ch.lane * 0.020) + Math.sin(t * 2.2 + ch.ph) * 2.4;
      const baseY = H * (0.618 - u * 0.068);
      const col = ch.cyan ? '#5efaff' : '#ff7ad2';

      g.globalAlpha = clamp(alpha, 0, 0.85);
      if (i % 2 === 0) {
        // Rising tiny holographic upward chevron (^)
        const cw = 4.2 * sc;
        const chH = 3.2 * sc;
        g.strokeStyle = col;
        g.lineWidth = 1.35 * sc;
        g.beginPath();
        g.moveTo(baseX - cw, baseY + chH);
        g.lineTo(baseX, baseY);
        g.lineTo(baseX + cw, baseY + chH);
        g.stroke();
      } else {
        // Tiny rising holographic telemetry pip & micro-bar
        g.fillStyle = col;
        g.beginPath();
        g.moveTo(baseX, baseY - 2.6 * sc);
        g.lineTo(baseX + 2.2 * sc, baseY);
        g.lineTo(baseX, baseY + 2.6 * sc);
        g.lineTo(baseX - 2.2 * sc, baseY);
        g.closePath();
        g.fill();
        g.fillStyle = '#ffffff';
        g.fillRect(baseX + 4.5 * sc, baseY - 0.6 * sc, 5 * sc * (1 - u * 0.4), 1.1 * sc);
      }
    }

    g.restore();
  }

  function _drawWindRibbons(g, W, H, t, fever) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';

    const boost = fever ? 1.4 : 1.0;

    // 1. Delicate high-altitude translucent breeze ribbons
    for (let i = 0; i < windRibbons.length; i++) {
      const r = windRibbons[i];
      const xStart = r.x * W;
      const xEnd = (r.x + r.len) * W;
      const yBase = r.y * H;
      const amp = r.amp * H;

      const grad = g.createLinearGradient(xStart, yBase, xEnd, yBase);
      const colRgb = r.cyan ? [155, 248, 255] : [255, 168, 232];
      grad.addColorStop(0, _rgba(colRgb, 0));
      grad.addColorStop(0.25, _rgba(colRgb, 0.14 * boost));
      grad.addColorStop(0.55, _rgba([255, 255, 255], 0.20 * boost));
      grad.addColorStop(0.82, _rgba(colRgb, 0.11 * boost));
      grad.addColorStop(1, _rgba(colRgb, 0));

      g.strokeStyle = grad;
      g.lineWidth = (1.35 + (i % 2) * 0.65) * clamp(W / 960, 0.78, 1.25);
      g.beginPath();
      const segs = 14;
      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        const px = lerp(xStart, xEnd, u);
        const py = yBase + Math.sin(u * Math.PI * 2 + t * r.freq + r.ph) * amp * Math.sin(u * Math.PI) - u * 10;
        if (s === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.stroke();
    }

    // 2. Reactive cyber-magenta / electric-cyan wind streak bursts on rare+ catches
    for (let i = 0; i < windStreaks.length; i++) {
      const s = windStreaks[i];
      const k = clamp(s.t / s.dur, 0, 1);
      const fade = Math.sin(k * Math.PI);
      if (fade <= 0.01) continue;

      const hx = s.nx * W;
      const hy = s.ny * H;
      const tx = hx - s.len * W * (0.65 + k * 0.55);
      const ty = hy - s.vy * H * 0.22;
      const mx = (hx + tx) * 0.5;
      const my = (hy + ty) * 0.5 + s.curve * (1 - k * 0.4);

      const sg = g.createLinearGradient(tx, ty, hx, hy);
      sg.addColorStop(0, 'rgba(0,0,0,0)');
      sg.addColorStop(0.55, s.col);
      sg.addColorStop(1, s.core);

      g.globalAlpha = fade * 0.85;
      g.strokeStyle = sg;
      g.lineWidth = s.thick * (1 - k * 0.35);
      g.beginPath();
      g.moveTo(tx, ty);
      g.quadraticCurveTo(mx, my, hx, hy);
      g.stroke();

      // Hot razor white highlight inside leading edge
      g.globalAlpha = fade * 0.9;
      g.strokeStyle = '#ffffff';
      g.lineWidth = Math.max(0.9, s.thick * 0.38);
      g.beginPath();
      g.moveTo(lerp(tx, mx, 0.55), lerp(ty, my, 0.55));
      g.quadraticCurveTo(mx, my, hx, hy);
      g.stroke();
    }

    g.restore();
  }

  function _drawDataSparks(g, W, H, t, fever) {
    const sc = clamp(W / 960, 0.78, 1.25);
    const boost = fever ? 1.28 : 1.0;

    g.save();
    g.globalCompositeOperation = 'lighter';

    for (let i = 0; i < dataSparks.length; i++) {
      const p = dataSparks[i];
      const px = (p.x + p.ox) * W;
      const py = (p.y + p.oy) * H;
      const twinkle = 0.28 + 0.72 * Math.pow(0.5 + 0.5 * Math.sin(t * p.freq + p.ph), 2);
      const alpha = clamp(twinkle * 0.72 * boost, 0, 0.95);
      const sz = p.size * sc;

      if (p.kind === 'diamond') {
        _drawStarGlint(g, px, py, sz * 1.35, p.color, p.core, alpha * 0.85);
      } else if (p.kind === 'dash') {
        // Tiny cyber telemetry wind-spark dash
        g.globalAlpha = alpha * 0.75;
        g.strokeStyle = p.color;
        g.lineWidth = Math.max(1.1, sz * 0.42);
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(px - sz * 2.1, py + sz * 0.35);
        g.lineTo(px + sz * 2.1, py - sz * 0.35);
        g.stroke();
        g.fillStyle = p.core;
        g.beginPath();
        g.arc(px + sz * 2.1, py - sz * 0.35, sz * 0.36, 0, TAU);
        g.fill();
      } else {
        // Soft glowing neon bokeh mote
        const rg = g.createRadialGradient(px, py, 0, px, py, sz * 2.3);
        rg.addColorStop(0, p.core);
        rg.addColorStop(0.42, p.color);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        g.globalAlpha = alpha * 0.78;
        g.fillStyle = rg;
        g.beginPath();
        g.arc(px, py, sz * 2.3, 0, TAU);
        g.fill();
      }
    }

    g.restore();
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  PUBLIC SPOT RENDERER INTERFACE
  // ═════════════════════════════════════════════════════════════════════════

  return {
    id: 'spot4',
    dockX: DOCK_X,
    dockY: DOCK_Y,
    waterY: WATER_Y,
    splashPalette: { color: '#ff70c8', foamColor: '#c8f8ff' },

    update(dt, ctx = {}) {
      update(dt, ctx);
    },

    drawBack(g, W, H, ctx = {}) {
      if (!(W > 0 && H > 0)) return;
      lastW = W;
      lastH = H;
      const t = Number.isFinite(ctx.t) ? ctx.t : time;
      const fever = !!ctx.feverActive;

      g.save();
      _drawSunsetBloom(g, W, H, t, fever, ctx.pointer);
      _drawMegacityHolograms(g, W, H, t, fever);
      _drawHoverCruisers(g, W, H, t, fever);
      _drawDistantUFO(g, W, H, t);
      _drawCloudSeaMirror(g, W, H, t, fever, ctx.activeBaits, ctx.bobbers, ctx.pointer);
      _drawHoloRings(g, W, H);
      _drawWingedFish(g, W, H, t);
      g.restore();
    },

    drawFront(g, W, H, ctx = {}) {
      if (!(W > 0 && H > 0)) return;
      lastW = W;
      lastH = H;
      const t = Number.isFinite(ctx.t) ? ctx.t : time;
      const fever = !!ctx.feverActive;

      g.save();
      _drawCyberRunwayPolish(g, W, H, t, fever);
      _drawWindRibbons(g, W, H, t, fever);
      _drawDataSparks(g, W, H, t, fever);
      g.restore();
    },

    onSplash(x, y, tier = 1, vfx) {
      const tVal = Math.max(1, Number(tier) || 1);
      const sc = 0.85 + Math.min(4, tVal) * 0.22;
      const nx = x > 1.5 ? clamp(x / lastW, 0.05, 0.96) : clamp(x, 0.05, 0.96);
      const ny = y > 1.5 ? clamp(y / lastH, WATER_Y - 0.03, 0.98) : clamp(y, WATER_Y - 0.03, 0.98);

      // Local glowing neon-pink/cyan holographic ring right on the cloud sea
      _spawnHoloRing(nx, ny, {
        dur: 0.92 + Math.min(3, tVal) * 0.08,
        maxRx: 50 * sc,
        maxRy: 16.5 * sc,
        color: '#ff70c8',
        accent: '#40f5ff',
        skyPing: false,
      });

      if (vfx) {
        // 1. Luminous neon-cyan & pastel-pink vapour cloud puffs bursting from the cloud sea
        vfx.spawnSmokePuff(x, y - 4, {
          count: Math.min(6, 2 + Math.ceil(tVal * 0.7)),
          size: 13 * sc,
          vx: 14,
          vy: -36 * sc,
          spread: 26 * sc,
          fill: '#ffe6f8',
          shade: '#ff70c8',
          rim: '#ffffff',
          life: 0.82,
        });
        vfx.spawnSmokePuff(x, y - 2, {
          count: Math.min(5, 2 + Math.floor(tVal * 0.6)),
          size: 11.5 * sc,
          vx: -12,
          vy: -42 * sc,
          spread: 22 * sc,
          fill: '#e4feff',
          shade: '#40f5ff',
          rim: '#ffffff',
          life: 0.76,
        });

        // 2. Electric plasma droplets & crackling neon sparks arcing out of the cloud sea
        vfx.spawnParticles(x, y - 4, {
          count: Math.min(18, 6 + tVal * 3),
          kind: 'droplet',
          color: '#8ffaff',
          accent: '#ff49b0',
          speed: 195 * Math.sqrt(sc),
          spread: 1.9,
          dir: -Math.PI * 0.5,
          grav: 520,
          size: 4.0 * Math.min(1.35, sc),
          life: 0.68,
        });
        vfx.spawnParticles(x, y - 6, {
          count: Math.min(16, 5 + tVal * 2),
          kind: 'spark',
          color: '#ffffff',
          accent: tVal >= 3 ? '#ff49b0' : '#40f5ff',
          speed: 230 * Math.sqrt(sc),
          spread: 2.3,
          dir: -Math.PI * 0.5,
          grav: 180,
          size: 3.8 * Math.min(1.3, sc),
          life: 0.52,
        });

        // 3. Luminous neon holographic sea ripple
        vfx.spawnRipple(x, y + 2, {
          rx: 46 * sc,
          ry: 15 * sc,
          dur: 0.88,
          color: '#c8f8ff',
          accent: '#ff70c8',
          lw: 2.4,
          doubleRing: true,
        });
      }
    },

    onCatch(catchObj, x, y, vfx) {
      const tier = catchObj?.species?.tier ?? catchObj?.tier ?? 1;
      if (tier < 2) return;

      const intense = tier >= 3;
      catchFlash = Math.min(1, catchFlash + (intense ? 0.85 : 0.48));

      const nx = x > 1.5 ? clamp(x / lastW, 0.1, 0.92) : clamp(x, 0.1, 0.92);
      const ny = y > 1.5 ? clamp(y / lastH, 0.15, 0.88) : clamp(y, 0.15, 0.88);

      // Flash subtle cyber-magenta & electric-cyan wind streaks sweeping across the skyport
      _spawnCatchStreaks(nx, ny, intense ? Math.min(9, 4 + tier) : 4, intense);

      if (intense) {
        _spawnHoloRing(nx, Math.max(WATER_Y + 0.03, ny), {
          dur: 1.1,
          maxRx: 68,
          maxRy: 22,
          color: '#40f5ff',
          accent: '#ff49b0',
          skyPing: false,
        });
      }

      if (vfx) {
        // Glowing skyport sparks (alternating neon-magenta and electric-cyan)
        vfx.spawnParticles(x, y - 10, {
          count: intense ? 14 : 8,
          kind: 'spark',
          color: '#ffe4f7',
          accent: '#ff49b0',
          speed: intense ? 260 : 195,
          spread: Math.PI * 1.4,
          dir: -Math.PI * 0.42,
          grav: 90,
          size: intense ? 4.4 : 3.6,
          life: intense ? 0.65 : 0.48,
        });
        vfx.spawnParticles(x, y - 12, {
          count: intense ? 12 : 6,
          kind: 'spark',
          color: '#e0feff',
          accent: '#40f5ff',
          speed: intense ? 245 : 180,
          spread: Math.PI * 1.3,
          dir: -Math.PI * 0.58,
          grav: 70,
          size: intense ? 4.0 : 3.3,
          life: intense ? 0.62 : 0.45,
        });
        vfx.spawnKira(x, y - 22, {
          count: intense ? 5 : 3,
          radius: intense ? 12 : 9,
          color: '#ffffff',
          accent: intense ? '#ff49b0' : '#40f5ff',
          spread: intense ? 42 : 28,
          life: 0.64,
        });
      }
    },

    onPointerClick(nx, ny, W, H, vfx) {
      if (!(W > 0 && H > 0)) return;
      lastW = W;
      lastH = H;
      const px = nx * W;
      const py = ny * H;

      if (ny >= WATER_Y - 0.04) {
        // Clicking the cloud-sea: glowing neon-pink holographic ripple ring + rising vapour sparks!
        _spawnHoloRing(nx, ny, {
          dur: 1.05,
          maxRx: 58 * clamp(W / 960, 0.8, 1.25),
          maxRy: 19 * clamp(W / 960, 0.8, 1.25),
          color: '#ff5ec4',
          accent: '#40f5ff',
          skyPing: false,
        });

        if (vfx) {
          vfx.spawnRipple(px, py, {
            rx: 48,
            ry: 16,
            dur: 0.92,
            color: '#ffd4f2',
            accent: '#ff49b0',
            lw: 2.4,
            doubleRing: true,
          });
          // Rising luminous neon-pink & cyan vapour sparks
          vfx.spawnParticles(px, py - 2, {
            count: 9,
            kind: 'spark',
            color: '#ffe2f6',
            accent: '#ff49b0',
            speed: 135,
            spread: 1.45,
            dir: -Math.PI * 0.5,
            grav: -68,
            size: 3.6,
            life: 0.68,
          });
          vfx.spawnParticles(px, py - 2, {
            count: 6,
            kind: 'spark',
            color: '#e4feff',
            accent: '#40f5ff',
            speed: 118,
            spread: 1.6,
            dir: -Math.PI * 0.5,
            grav: -52,
            size: 3.2,
            life: 0.62,
          });
          // Soft tiny luminous cloud-vapour puffs lifting from the click
          vfx.spawnSmokePuff(px, py - 4, {
            count: 2,
            size: 8.5,
            vx: 8,
            vy: -34,
            spread: 14,
            fill: '#ffe8f8',
            shade: '#ff8cd8',
            rim: '#ffffff',
            life: 0.62,
          });
        }
      } else if (nx > 0.34) {
        // Clicking open skyport sky: subtle holographic telemetry ping
        _spawnHoloRing(nx, ny, {
          dur: 0.68,
          maxRx: 24 * clamp(W / 960, 0.8, 1.25),
          maxRy: 24 * clamp(W / 960, 0.8, 1.25),
          color: '#40f5ff',
          accent: '#ff70c8',
          skyPing: true,
        });
        if (vfx) {
          vfx.spawnKira(px, py, {
            count: 2,
            radius: 7.5,
            color: '#e8feff',
            accent: '#40f5ff',
            spread: 14,
            life: 0.45,
          });
        }
      }
    },
  };
}

export default createSpotRenderer;
