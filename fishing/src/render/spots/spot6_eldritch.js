// Spot 6: 不可名状·旧日裂隙 (Eldritch Old Ones Rift)
// Dedicated Makoto Shinkai / Ufotable / Trigger Canvas 2D living environment renderer.
// Pixel-aligned to assets/scenes/spot6_eldritch.webp:
//   - Left carved-rune obsidian altar pier (dockX: 0.23, dockY: 0.590)
//   - Shattered cosmic stained-glass dome & golden-magenta rift pillar (x ≈ 0.636)
//   - Great luminous arcane sky-ribbon spanning left-to-right across floating monoliths
//   - Swirling mirror-violet abyssal rift sea below waterY = 0.635 with a tracking submerged Eldritch Gaze

import {
  INK,
  TAU,
  clamp,
  lerp,
  easeOutCubic,
  easeInCubic,
  hash2,
  drawWaterCaustics,
  drawFractalLightning,
} from '../vfxEngine.js';

// ── Scene Landmark Constants (pixel-calibrated to spot6_eldritch.webp) ────
const DOCK_X = 0.23;
const DOCK_Y = 0.590;
const WATER_Y = 0.635;

const DOME_CX = 0.638;
const DOME_CY = 0.118;
const PILLAR_X = 0.636;
const CITADEL_SPINE_X = 0.612;
const REFLECT_JEWEL_X = 0.654;
const REFLECT_JEWEL_Y = 0.902;

const VORTEX_CX = 0.565;
const VORTEX_CY = 0.858;

const EYE_CX = 0.605;
const EYE_CY = 0.812;

// Exact obsidian pier silhouette polygon (normalized coords) used to mask water FX cleanly
// behind/underneath the pier and to reject water clicks on solid masonry.
const PIER_POLY = [
  [0.0, 0.572],
  [0.364, 0.577],
  [0.364, 0.632],
  [0.330, 0.640],
  [0.298, 0.662],
  [0.295, 0.722],
  [0.0, 0.742],
];

// Great luminous sky-ribbon Catmull-Rom control points matching the painted arc
const RIBBON_PTS = [
  [-0.03, 0.004],
  [0.14, 0.168],
  [0.32, 0.264],
  [0.49, 0.298],
  [0.66, 0.354],
  [0.795, 0.298],
  [0.905, 0.184],
  [1.03, 0.062],
];

// Horizontal frieze rune glyph segments along left pier face (normalized x0..x1)
const FRIEZE_RUNES = [
  0.082, 0.106, 0.132, 0.158, 0.184, 0.210, 0.236, 0.262, 0.288, 0.314, 0.338,
];

const MAX_LOCAL_RIPPLES = 22;
const MAX_EYE_MIST = 26;

// ── Math & Geometry Helpers ───────────────────────────────────────────────

function _rnd(a = 1, b) {
  return b === undefined ? Math.random() * a : a + Math.random() * (b - a);
}

/** Smooth Catmull-Rom point & unit tangent evaluation along an open polyline. */
function _evalSpline(pts, u) {
  const segCount = pts.length - 1;
  const scaled = clamp(u, 0, 0.9999) * segCount;
  const i = Math.min(segCount - 1, Math.floor(scaled));
  const f = scaled - i;

  const p0 = pts[Math.max(0, i - 1)];
  const p1 = pts[i];
  const p2 = pts[Math.min(segCount, i + 1)];
  const p3 = pts[Math.min(segCount, i + 2)];

  const f2 = f * f;
  const f3 = f2 * f;

  const x = 0.5 * (
    (2 * p1[0]) +
    (-p0[0] + p2[0]) * f +
    (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * f2 +
    (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * f3
  );
  const y = 0.5 * (
    (2 * p1[1]) +
    (-p0[1] + p2[1]) * f +
    (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * f2 +
    (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * f3
  );

  // Derivative for tangent / normal
  const dx = 0.5 * (
    (-p0[0] + p2[0]) +
    2 * (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * f +
    3 * (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * f2
  );
  const dy = 0.5 * (
    (-p0[1] + p2[1]) +
    2 * (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * f +
    3 * (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * f2
  );
  const len = Math.hypot(dx, dy) || 1;
  return { x, y, tx: dx / len, ty: dy / len, nx: -dy / len, ny: dx / len };
}

/** Point-in-polygon check against the normalized pier silhouette. */
function _isInsidePier(nx, ny) {
  if (nx < 0 || nx > 0.368 || ny < 0.568 || ny > 0.745) return false;
  let inside = false;
  for (let i = 0, j = PIER_POLY.length - 1; i < PIER_POLY.length; j = i++) {
    const xi = PIER_POLY[i][0];
    const yi = PIER_POLY[i][1];
    const xj = PIER_POLY[j][0];
    const yj = PIER_POLY[j][1];
    const hit = ((yi > ny) !== (yj > ny)) && (nx < ((xj - xi) * (ny - yi)) / (yj - yi + 1e-6) + xi);
    if (hit) inside = !inside;
  }
  return inside;
}

/** Clips canvas to the water basin below WATER_Y while excluding the obsidian pier polygon. */
function _clipWaterExcludingPier(g, W, H, topPad = 4) {
  const wy = H * WATER_Y - topPad;
  g.beginPath();
  // Outer water rectangle (clockwise)
  g.moveTo(0, wy);
  g.lineTo(W, wy);
  g.lineTo(W, H + 4);
  g.lineTo(0, H + 4);
  g.closePath();

  // Inner pier cutout polygon (excluded via evenodd rule)
  g.moveTo(PIER_POLY[0][0] * W, PIER_POLY[0][1] * H);
  for (let i = 1; i < PIER_POLY.length; i++) {
    g.lineTo(PIER_POLY[i][0] * W, PIER_POLY[i][1] * H);
  }
  g.closePath();

  g.clip('evenodd');
}

/** Draws a crisp glowing diamond-cross arcane rune glyph centered at origin. */
function _drawArcaneDiamond(g, sz, variant = 0) {
  g.beginPath();
  g.moveTo(0, -sz * 1.32);
  g.lineTo(sz * 0.84, 0);
  g.lineTo(0, sz * 1.32);
  g.lineTo(-sz * 0.84, 0);
  g.closePath();

  if (variant === 0) {
    // Classic vertical axis & split crossbar
    g.moveTo(0, -sz * 0.92);
    g.lineTo(0, sz * 0.92);
    g.moveTo(-sz * 0.44, -sz * 0.14);
    g.lineTo(sz * 0.44, sz * 0.14);
  } else if (variant === 1) {
    // Nested inner chevron sigil
    g.moveTo(-sz * 0.46, -sz * 0.25);
    g.lineTo(0, -sz * 0.78);
    g.lineTo(sz * 0.46, -sz * 0.25);
    g.moveTo(-sz * 0.46, sz * 0.25);
    g.lineTo(0, sz * 0.78);
    g.lineTo(sz * 0.46, sz * 0.25);
  } else {
    // Eldritch eye-diamond sigil
    g.moveTo(-sz * 0.56, 0);
    g.quadraticCurveTo(0, -sz * 0.44, sz * 0.56, 0);
    g.quadraticCurveTo(0, sz * 0.44, -sz * 0.56, 0);
  }
  g.stroke();
}

// ── Spot 6 Renderer Factory ───────────────────────────────────────────────

export function createSpotRenderer() {
  let time = 0;
  let lastW = 960;
  let lastH = 540;

  // Reactive environmental intensities
  let pillarFlare = 0;         // 0..1 dramatic pillar & dome surge (epic+ catches, dome clicks)
  let altarPulseBoost = 0;     // 0..1 carved pier rune surge (splashes, catches, pier clicks)
  let feverBlend = 0;          // Smoothly damped 0..1 fever intensity
  let riftArcTimer = 0;        // Brief arcane lightning crackle on pillar apex when flaring
  let riftArcSeed = 11;

  // ── Submerged Eldritch Gaze State Machine ──
  const gaze = {
    state: 'sleeping',         // 'sleeping' | 'awakening' | 'gazing' | 'closing'
    timer: 0,
    sleepDur: _rnd(4.5, 7.5),  // First awakening arrives swiftly enough to reward exploration!
    gazeDur: 5.5,
    open: 0,                   // 0..1 eyelid aperture
    blinkT: 0,                 // >0 during brief organic mid-gaze blink
    nextBlinkIn: 2.6,
    lookX: 0,                  // Smoothly tracked normalized pupil offset (-1..1)
    lookY: 0,
    pupilDilate: 0,            // 0..1 vertical/width slit excitement
    overrideTimer: 0,          // Temporarily locks gaze to a splash/catch/click coordinate
    overrideX: EYE_CX,
    overrideY: EYE_CY,
    irisRot: 0,
    awakenIntensity: 0,        // Smooth underwater aura halo (0..1)
  };

  // ── Pre-allocated Deterministic Ambient Pools ──

  // 1. Sky-ribbon energy motes flowing along RIBBON_PTS
  const ribbonMotes = Array.from({ length: 36 }, (_, i) => ({
    u: (i / 36) + hash2(i * 3.1, 1.7) * 0.04,
    speed: 0.026 + hash2(i * 7.3, 4.1) * 0.032,
    perpAmp: 0.005 + hash2(i * 5.7, 9.3) * 0.014,
    perpFreq: 1.6 + hash2(i * 2.3, 6.7) * 2.1,
    phase: hash2(i * 11.1, 2.9) * TAU,
    size: 1.6 + hash2(i * 4.3, 8.1) * 2.6,
    hue: i % 3, // 0: celestial gold, 1: electric lilac, 2: pearlescent cyan
  }));

  // 2. Inverted-gravity obsidian fragments rising lazily from horizon clouds
  const obsidianShards = Array.from({ length: 16 }, (_, i) => {
    // Cluster naturally around monolith valleys, avoiding blocking Koma's face
    const band = i % 3;
    const xBase = band === 0
      ? lerp(0.06, 0.36, hash2(i * 6.1, 1.3))
      : band === 1
        ? lerp(0.37, 0.69, hash2(i * 8.7, 3.9))
        : lerp(0.71, 0.96, hash2(i * 4.9, 7.1));
    const vertCount = 4 + (i % 3);
    const verts = [];
    for (let v = 0; v < vertCount; v++) {
      const a = (v / vertCount) * TAU + (hash2(i * 13 + v, 2.1) - 0.5) * 0.45;
      const r = 0.55 + hash2(i * 5.3 + v, 8.7) * 0.62;
      verts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    return {
      x: xBase,
      y: lerp(0.08, 0.59, hash2(i * 9.1, 5.7)),
      vy: -(0.0085 + hash2(i * 3.7, 11.3) * 0.013), // Inverted gravity: UPWARD!
      swayAmp: 0.004 + hash2(i * 7.9, 4.3) * 0.009,
      swayFreq: 0.45 + hash2(i * 2.9, 6.1) * 0.65,
      rot: hash2(i * 4.1, 9.7) * TAU,
      vrot: (hash2(i * 12.3, 3.1) - 0.5) * 0.55,
      size: 4.2 + hash2(i * 6.7, 2.7) * 7.5,
      depth: 0.45 + hash2(i * 8.3, 1.9) * 0.55,
      phase: hash2(i * 15.1, 4.7) * TAU,
      verts,
      hasSatellite: hash2(i * 3.3, 19.1) > 0.48,
    };
  });

  // 3. Rising crimson, violet & gold embers drifting upward from peach-lit horizon clouds
  const risingEmbers = Array.from({ length: 36 }, (_, i) => {
    // Concentrate over left clouds (0.02..0.46) and right clouds (0.68..0.98) with a few near spire
    const zone = hash2(i * 5.1, 3.7);
    const x = zone < 0.48
      ? lerp(0.02, 0.46, hash2(i * 9.3, 1.9))
      : zone < 0.88
        ? lerp(0.68, 0.98, hash2(i * 7.1, 6.3))
        : lerp(0.46, 0.68, hash2(i * 11.7, 8.9));
    return {
      x,
      y: lerp(0.14, 0.62, hash2(i * 4.7, 2.3)),
      vy: -(0.016 + hash2(i * 8.9, 5.1) * 0.026),
      vx: (hash2(i * 3.1, 13.7) - 0.5) * 0.009,
      sway: 0.008 + hash2(i * 6.3, 7.9) * 0.014,
      freq: 0.9 + hash2(i * 2.7, 11.1) * 1.4,
      phase: hash2(i * 14.3, 4.1) * TAU,
      size: 1.4 + hash2(i * 7.7, 9.1) * 2.4,
      kind: i % 4, // 0: crimson, 1: electric amethyst, 2: molten gold, 3: rose-pink
    };
  });

  // 4. Foreground floating arcane diamond-runes
  const fgRunes = Array.from({ length: 18 }, (_, i) => ({
    x: lerp(0.03, 0.97, hash2(i * 7.3, 2.1)),
    y: lerp(0.06, 0.92, hash2(i * 11.9, 5.3)),
    vy: -(0.006 + hash2(i * 4.3, 8.7) * 0.012),
    vx: (hash2(i * 9.7, 3.3) - 0.5) * 0.007,
    rot: hash2(i * 5.9, 6.7) * TAU,
    vrot: (hash2(i * 2.1, 14.9) - 0.5) * 0.42,
    size: 4.5 + hash2(i * 8.1, 4.9) * 6.5,
    phase: hash2(i * 13.3, 1.7) * TAU,
    variant: i % 3,
    tint: i % 3, // 0: amethyst, 1: rose-magenta, 2: pale gold
    depth: 0.5 + hash2(i * 6.7, 9.9) * 0.5,
  }));

  // 5. Painterly violet sumi-e ink motes & reality whispers across foreground edges
  const fgInkMotes = Array.from({ length: 14 }, (_, i) => {
    const edgeBias = i % 2 === 0
      ? lerp(0.01, 0.28, hash2(i * 5.3, 7.1))
      : lerp(0.72, 0.99, hash2(i * 8.9, 3.7));
    return {
      x: i < 10 ? edgeBias : lerp(0.28, 0.72, hash2(i * 6.1, 12.3)),
      y: lerp(0.10, 0.96, hash2(i * 3.7, 9.1)),
      vx: (hash2(i * 4.9, 2.3) - 0.5) * 0.014,
      vy: -(0.008 + hash2(i * 7.7, 6.1) * 0.014),
      len: 10 + hash2(i * 11.3, 4.3) * 18,
      thick: 1.5 + hash2(i * 2.9, 8.3) * 2.4,
      phase: hash2(i * 9.1, 5.9) * TAU,
      curl: (hash2(i * 13.7, 1.9) - 0.5) * 0.9,
    };
  });

  // 6. Subtle non-Euclidean hairline reality glints (rare poetic micro-fractures near corners)
  const realityTears = Array.from({ length: 5 }, (_, i) => ({
    x: i % 2 === 0 ? lerp(0.06, 0.22, hash2(i * 4.1, 1.7)) : lerp(0.78, 0.94, hash2(i * 7.9, 3.3)),
    y: lerp(0.14, 0.48, hash2(i * 5.7, 9.1)),
    angle: (hash2(i * 3.3, 6.7) - 0.5) * 1.4,
    len: 18 + hash2(i * 8.3, 2.9) * 22,
    cycle: 7.5 + hash2(i * 6.7, 4.3) * 6.5,
    offset: hash2(i * 11.1, 8.7) * 12,
  }));

  // Bounded reactive local pools
  const localRipples = []; // Warped reality-fracture splash rings & arcane click rune-rings
  const eyeInkMist = [];   // Ink mist clouds unfurling when the Eldritch Gaze opens or closes

  // ── Local Pool Spawners ──────────────────────────────────────────────────

  function _pushLocalRipple(item) {
    if (localRipples.length >= MAX_LOCAL_RIPPLES) localRipples.shift();
    localRipples.push(item);
  }

  function _spawnEyeInkBurst(count, outwardSpeed = 1) {
    for (let i = 0; i < count; i++) {
      if (eyeInkMist.length >= MAX_EYE_MIST) eyeInkMist.shift();
      const ang = (i / Math.max(1, count)) * TAU + _rnd(-0.35, 0.35);
      const spd = _rnd(0.018, 0.048) * outwardSpeed;
      eyeInkMist.push({
        x: EYE_CX + Math.cos(ang) * _rnd(0.02, 0.065),
        y: EYE_CY + Math.sin(ang) * _rnd(0.01, 0.026),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.42,
        rx: _rnd(0.022, 0.052),
        ry: _rnd(0.008, 0.019),
        rot: _rnd(-0.3, 0.3),
        t: 0,
        dur: _rnd(1.4, 2.4),
        tint: i % 3 === 0 ? 'violet' : 'ink',
      });
    }
  }

  function _wakeEldritchGaze(duration = 4.8, targetNx = null, targetNy = null, excitement = 0.7) {
    if (targetNx !== null && targetNy !== null) {
      gaze.overrideX = clamp(targetNx, 0.05, 0.95);
      gaze.overrideY = clamp(targetNy, 0.08, 0.95);
      gaze.overrideTimer = Math.max(gaze.overrideTimer, duration * 0.85);
    }
    gaze.pupilDilate = Math.max(gaze.pupilDilate, excitement);

    if (gaze.state === 'sleeping' || gaze.state === 'closing') {
      gaze.state = 'awakening';
      gaze.timer = gaze.open * 1.4;
      gaze.gazeDur = Math.max(3.6, duration);
      _spawnEyeInkBurst(10, 1.0);
    } else if (gaze.state === 'gazing') {
      gaze.gazeDur = Math.max(gaze.gazeDur, gaze.timer + Math.min(3.5, duration * 0.65));
    }
  }

  function _resolveGazeTarget(ctx) {
    // Priority 1: Explicit recent event target (catch, big splash, or water click)
    if (gaze.overrideTimer > 0) {
      return { x: gaze.overrideX, y: gaze.overrideY, urgent: true };
    }

    // Priority 2: Active bobbers (prefer any biting bobber!)
    const bobbers = ctx?.bobbers;
    if (Array.isArray(bobbers) && bobbers.length > 0) {
      let chosen = null;
      for (let i = 0; i < bobbers.length; i++) {
        const b = bobbers[i];
        if (!b || b.phase === 'idle') continue;
        const isBiting = b.phase === 'biting' || b.biting;
        if (isBiting) {
          chosen = b;
          break;
        }
        if (!chosen) chosen = b;
      }
      if (chosen) {
        let bx = chosen.xNorm ?? chosen.x ?? EYE_CX;
        let by = chosen.yNorm ?? chosen.y ?? EYE_CY;
        if (bx > 1.5) bx /= Math.max(1, lastW);
        if (by > 1.5) by /= Math.max(1, lastH);
        return {
          x: clamp(bx, 0, 1),
          y: clamp(by, 0, 1),
          urgent: chosen.phase === 'biting' || !!chosen.biting,
        };
      }
    }

    // Priority 3: Player pointer
    const ptr = ctx?.pointer;
    if (ptr && typeof ptr.x === 'number' && typeof ptr.y === 'number') {
      const px = ptr.x > 1.5 ? ptr.x / Math.max(1, lastW) : ptr.x;
      const py = ptr.y > 1.5 ? ptr.y / Math.max(1, lastH) : ptr.y;
      return { x: clamp(px, 0, 1), y: clamp(py, 0, 1), urgent: false };
    }

    // Priority 4: Slow curious abyssal scan toward Koma's pier & open sea
    return {
      x: EYE_CX + Math.sin(time * 0.55) * 0.24 - 0.08,
      y: EYE_CY + Math.cos(time * 0.37) * 0.14 - 0.12,
      urgent: false,
    };
  }

  // ── Update Step ──────────────────────────────────────────────────────────

  function update(rawDt, ctx = {}) {
    const dt = clamp(Number(rawDt) || 0, 0, 0.05);
    if (ctx.W > 0) lastW = ctx.W;
    if (ctx.H > 0) lastH = ctx.H;

    time += dt;

    // Smooth reactive envelopes
    const feverTarget = ctx.feverActive ? 1 : 0;
    feverBlend += (feverTarget - feverBlend) * Math.min(1, dt * 3.5);
    pillarFlare = Math.max(0, pillarFlare - dt * 0.36);
    altarPulseBoost = Math.max(0, altarPulseBoost - dt * 0.72);
    if (riftArcTimer > 0) {
      riftArcTimer = Math.max(0, riftArcTimer - dt);
    } else if (pillarFlare > 0.32 || feverBlend > 0.5) {
      if (Math.random() < dt * (2.6 + pillarFlare * 4.5)) {
        riftArcTimer = _rnd(0.14, 0.28);
        riftArcSeed = Math.floor(Math.random() * 997) + 1;
      }
    }

    // Detect if a high-tier fish is biting right now to wake the Eldritch Gaze organically!
    const bobbers = ctx.bobbers;
    let highTierBiting = false;
    if (Array.isArray(bobbers)) {
      for (let i = 0; i < bobbers.length; i++) {
        const b = bobbers[i];
        if (!b) continue;
        const isBiting = b.phase === 'biting' || b.biting;
        const bTier = b.tier ?? b.pendingCatch?.species?.tier ?? b.catchObj?.species?.tier ?? 1;
        if (isBiting && bTier >= 3) {
          highTierBiting = true;
          let bx = b.xNorm ?? b.x ?? EYE_CX;
          let by = b.yNorm ?? b.y ?? EYE_CY;
          if (bx > 1.5) bx /= Math.max(1, lastW);
          if (by > 1.5) by /= Math.max(1, lastH);
          if (gaze.state === 'sleeping') {
            _wakeEldritchGaze(5.2, bx, by, 0.9);
          }
          break;
        }
      }
    }

    // Step sky-ribbon motes
    const ribbonBoost = 1 + pillarFlare * 1.4 + feverBlend * 0.75;
    for (let i = 0; i < ribbonMotes.length; i++) {
      const m = ribbonMotes[i];
      m.u += m.speed * ribbonBoost * dt;
      if (m.u >= 1) m.u -= 1;
    }

    // Step inverted-gravity obsidian fragments (drifting UPWARD)
    const riseMult = 1 + pillarFlare * 0.6 + feverBlend * 0.4;
    for (let i = 0; i < obsidianShards.length; i++) {
      const s = obsidianShards[i];
      s.y += s.vy * riseMult * dt;
      s.rot += s.vrot * dt;
      if (s.y < -0.04) {
        s.y = 0.615 + hash2(i * 3.7, time) * 0.03;
      }
    }

    // Step rising horizon embers
    for (let i = 0; i < risingEmbers.length; i++) {
      const e = risingEmbers[i];
      e.y += e.vy * riseMult * dt;
      e.x += (e.vx + Math.sin(time * e.freq + e.phase) * e.sway) * dt;
      if (e.y < 0.04) {
        e.y = 0.57 + hash2(i * 5.3, time) * 0.06;
        if (e.x < 0.01 || e.x > 0.99) e.x = clamp(e.x, 0.04, 0.96);
      }
    }

    // Step foreground arcane diamond-runes
    for (let i = 0; i < fgRunes.length; i++) {
      const r = fgRunes[i];
      r.y += r.vy * (1 + feverBlend * 0.45) * dt;
      r.x += r.vx * dt;
      r.rot += r.vrot * dt;
      if (r.y < -0.05) {
        r.y = 1.04;
        r.x = lerp(0.04, 0.96, hash2(i * 11.3, time * 0.7));
      }
      if (r.x < -0.04) r.x = 1.04;
      else if (r.x > 1.04) r.x = -0.04;
    }

    // Step foreground painterly ink motes
    for (let i = 0; i < fgInkMotes.length; i++) {
      const m = fgInkMotes[i];
      m.y += m.vy * (1 + feverBlend * 0.5) * dt;
      m.x += (m.vx + Math.sin(time * 0.9 + m.phase) * 0.006) * dt;
      if (m.y < -0.06) {
        m.y = 1.06;
      }
      if (m.x < -0.05) m.x = 1.05;
      else if (m.x > 1.05) m.x = -0.05;
    }

    // Step Submerged Eldritch Gaze state machine
    gaze.irisRot += dt * (0.22 + gaze.pupilDilate * 0.55 + feverBlend * 0.3);
    gaze.pupilDilate = Math.max(highTierBiting ? 0.65 : 0, gaze.pupilDilate - dt * 0.45);
    if (gaze.overrideTimer > 0) gaze.overrideTimer = Math.max(0, gaze.overrideTimer - dt);

    if (gaze.state === 'sleeping') {
      gaze.open = Math.max(0, gaze.open - dt * 2.5);
      gaze.awakenIntensity = Math.max(0, gaze.awakenIntensity - dt * 0.9);
      gaze.timer += dt * (1 + feverBlend * 0.7);
      if (gaze.timer >= gaze.sleepDur) {
        gaze.state = 'awakening';
        gaze.timer = 0;
        gaze.gazeDur = _rnd(4.6, 6.6);
        gaze.nextBlinkIn = _rnd(1.8, 3.2);
        _spawnEyeInkBurst(11, 1.0);
      }
    } else if (gaze.state === 'awakening') {
      gaze.timer += dt;
      const k = clamp(gaze.timer / 1.55, 0, 1);
      gaze.open = easeOutCubic(k);
      gaze.awakenIntensity = clamp(k * 1.15, 0, 1);
      if (k >= 1) {
        gaze.state = 'gazing';
        gaze.timer = 0;
      }
    } else if (gaze.state === 'gazing') {
      gaze.timer += dt;
      gaze.awakenIntensity = Math.min(1, gaze.awakenIntensity + dt * 1.5);

      // Subtle natural mid-gaze blink
      gaze.nextBlinkIn -= dt;
      if (gaze.nextBlinkIn <= 0 && gaze.blinkT <= 0 && gaze.timer < gaze.gazeDur - 0.8) {
        gaze.blinkT = 0.28;
        gaze.nextBlinkIn = _rnd(2.6, 4.4);
      }
      if (gaze.blinkT > 0) {
        gaze.blinkT = Math.max(0, gaze.blinkT - dt);
        const bk = 1 - gaze.blinkT / 0.28;
        // Fast close, smooth reopen
        const blinkDip = Math.sin(bk * Math.PI);
        gaze.open = clamp(1 - blinkDip * 0.92, 0.06, 1);
      } else {
        gaze.open = lerp(gaze.open, 1, Math.min(1, dt * 8));
      }

      if (gaze.timer >= gaze.gazeDur && !highTierBiting) {
        gaze.state = 'closing';
        gaze.timer = 0;
        _spawnEyeInkBurst(12, 1.25);
      }
    } else if (gaze.state === 'closing') {
      gaze.timer += dt;
      const k = clamp(gaze.timer / 1.25, 0, 1);
      gaze.open = Math.max(0, 1 - easeInCubic(k));
      gaze.awakenIntensity = Math.max(0, 1 - k);
      if (k >= 1) {
        gaze.state = 'sleeping';
        gaze.timer = 0;
        gaze.sleepDur = _rnd(9.0, 14.0);
      }
    }

    // Smoothly track gaze target whenever awake or waking
    if (gaze.open > 0.02 || gaze.awakenIntensity > 0.05) {
      const target = _resolveGazeTarget(ctx);
      const rawDx = clamp((target.x - EYE_CX) * 2.6, -1, 1);
      const rawDy = clamp((target.y - EYE_CY) * 2.4, -1, 1);
      const trackSpeed = target.urgent ? 6.2 : 3.2;
      gaze.lookX += (rawDx - gaze.lookX) * Math.min(1, dt * trackSpeed);
      gaze.lookY += (rawDy - gaze.lookY) * Math.min(1, dt * trackSpeed);
      if (target.urgent) {
        gaze.pupilDilate = Math.min(1, gaze.pupilDilate + dt * 1.4);
      }
    }

    // Compact local ripples
    let w = 0;
    for (let i = 0; i < localRipples.length; i++) {
      const r = localRipples[i];
      r.t += dt;
      if (r.t < r.dur) localRipples[w++] = r;
    }
    localRipples.length = w;

    // Compact submerged eye ink mist clouds
    w = 0;
    for (let i = 0; i < eyeInkMist.length; i++) {
      const m = eyeInkMist[i];
      m.t += dt;
      if (m.t < m.dur) {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.vx *= Math.pow(0.96, dt * 60);
        m.vy *= Math.pow(0.96, dt * 60);
        eyeInkMist[w++] = m;
      }
    }
    eyeInkMist.length = w;
  }

  // ── Back Layer Sub-Renderers ─────────────────────────────────────────────

  /** Shattered cosmic stained-glass dome aura, volumetric golden-magenta pillar & rotating arcane rings. */
  function _drawSkyDomeAndPillar(g, W, H, sc) {
    const cx = W * DOME_CX;
    const cy = H * DOME_CY;
    const px = W * PILLAR_X;
    const waterY = H * WATER_Y;

    const breath = 0.5 + 0.5 * Math.sin(time * 1.15);
    const flare = pillarFlare;
    const energy = 1 + flare * 0.95 + feverBlend * 0.45;

    g.save();
    g.globalCompositeOperation = 'lighter';

    // 1. Stained-glass dome breathing radial illumination
    const domeR = Math.max(W * 0.34, H * 0.42);
    const domeGrad = g.createRadialGradient(cx, cy * 0.85, 6, cx, cy, domeR);
    domeGrad.addColorStop(0, `rgba(255, 232, 165, ${(0.24 + breath * 0.08 + flare * 0.28).toFixed(3)})`);
    domeGrad.addColorStop(0.28, `rgba(255, 96, 184, ${(0.14 + breath * 0.05 + flare * 0.16).toFixed(3)})`);
    domeGrad.addColorStop(0.65, `rgba(146, 56, 224, ${(0.07 + flare * 0.08).toFixed(3)})`);
    domeGrad.addColorStop(1, 'rgba(90, 20, 160, 0)');
    g.fillStyle = domeGrad;
    g.beginPath();
    g.arc(cx, cy, domeR, 0, TAU);
    g.fill();

    // 2. Soft Shinkai volumetric light shafts fanning downward from the stained-glass dome
    for (let i = 0; i < 5; i++) {
      const fanOffset = (i - 2) * 0.24;
      const sway = Math.sin(time * (0.42 + i * 0.09) + i * 1.7) * 0.04;
      const rayAng = fanOffset + sway;
      const rayLen = H * (0.58 + (i % 2) * 0.14);
      const topW = W * (0.018 + (i === 2 ? 0.016 : 0.008));
      const botW = topW * (3.1 + Math.abs(i - 2) * 0.6);
      const ex = cx + Math.sin(rayAng) * rayLen;
      const ey = cy * 0.3 + Math.cos(rayAng) * rayLen;
      const rayAlpha = (0.055 + 0.03 * Math.sin(time * 0.9 + i * 2.1) + flare * 0.07) * (i === 2 ? 1.3 : 1);

      const rg = g.createLinearGradient(cx, 0, ex, ey);
      rg.addColorStop(0, `rgba(255, 226, 148, ${rayAlpha.toFixed(3)})`);
      rg.addColorStop(0.42, `rgba(255, 118, 198, ${(rayAlpha * 0.65).toFixed(3)})`);
      rg.addColorStop(1, 'rgba(155, 65, 240, 0)');
      g.fillStyle = rg;
      g.beginPath();
      g.moveTo(cx - topW * 0.5, 0);
      g.lineTo(cx + topW * 0.5, 0);
      g.lineTo(ex + botW * 0.5, ey);
      g.lineTo(ex - botW * 0.5, ey);
      g.closePath();
      g.fill();
    }

    // 3. Descending Volumetric Golden-Magenta Dimensional Pillar (x ≈ 0.636)
    const pillarBot = H * 0.57;
    const outerHalfW = W * (0.052 + breath * 0.006 + flare * 0.032);
    const coreHalfW = W * (0.012 + breath * 0.002 + flare * 0.011);

    // Feathered vertical mask via layered horizontal gradients clipped smoothly down toward citadel base
    const outerGrad = g.createLinearGradient(px - outerHalfW, 0, px + outerHalfW, 0);
    outerGrad.addColorStop(0, 'rgba(180, 60, 255, 0)');
    outerGrad.addColorStop(0.24, `rgba(225, 78, 210, ${(0.12 + flare * 0.16).toFixed(3)})`);
    outerGrad.addColorStop(0.5, `rgba(255, 215, 132, ${(0.28 + breath * 0.08 + flare * 0.30).toFixed(3)})`);
    outerGrad.addColorStop(0.76, `rgba(225, 78, 210, ${(0.12 + flare * 0.16).toFixed(3)})`);
    outerGrad.addColorStop(1, 'rgba(180, 60, 255, 0)');

    // Draw as a soft tapered volumetric column (widest in sky, gently narrowing into spire core)
    g.fillStyle = outerGrad;
    g.beginPath();
    g.moveTo(px - outerHalfW * 1.15, 0);
    g.lineTo(px + outerHalfW * 1.15, 0);
    g.quadraticCurveTo(px + outerHalfW * 0.72, pillarBot * 0.62, px + outerHalfW * 0.42, pillarBot);
    g.lineTo(px - outerHalfW * 0.42, pillarBot);
    g.quadraticCurveTo(px - outerHalfW * 0.72, pillarBot * 0.62, px - outerHalfW * 1.15, 0);
    g.closePath();
    g.fill();

    // Hot golden-white center filament descending into the citadel crown (y = 0 .. 0.27)
    const coreBot = H * (0.28 + flare * 0.12);
    const coreGrad = g.createLinearGradient(px, 0, px, coreBot);
    coreGrad.addColorStop(0, `rgba(255, 252, 232, ${(0.52 + breath * 0.14 + flare * 0.34).toFixed(3)})`);
    coreGrad.addColorStop(0.58, `rgba(255, 214, 120, ${(0.34 + flare * 0.26).toFixed(3)})`);
    coreGrad.addColorStop(1, 'rgba(255, 130, 210, 0)');
    g.fillStyle = coreGrad;
    g.beginPath();
    g.moveTo(px - coreHalfW, 0);
    g.lineTo(px + coreHalfW, 0);
    g.lineTo(px + coreHalfW * 0.35, coreBot);
    g.lineTo(px - coreHalfW * 0.35, coreBot);
    g.closePath();
    g.fill();

    // Rising/descending shimmering energy wisps along the golden beam shaft
    for (let i = 0; i < 6; i++) {
      const su = (time * (0.34 + (i % 3) * 0.14) * energy + i * 0.19) % 1;
      const sx = px + Math.sin(su * TAU * 1.5 + i * 2.3) * coreHalfW * (0.7 + (i % 2) * 0.55);
      const sy = su * H * 0.36;
      const sLen = (18 + (i % 3) * 14) * sc;
      const sAlpha = Math.sin(su * Math.PI) * (0.38 + flare * 0.35);
      const sg = g.createLinearGradient(sx, sy - sLen, sx, sy + sLen * 0.4);
      sg.addColorStop(0, 'rgba(255, 240, 180, 0)');
      sg.addColorStop(0.5, `rgba(255, 245, 200, ${sAlpha.toFixed(3)})`);
      sg.addColorStop(1, 'rgba(255, 130, 215, 0)');
      g.strokeStyle = sg;
      g.lineWidth = (1.3 + (i % 2) * 0.9) * sc;
      g.beginPath();
      g.moveTo(sx, Math.max(0, sy - sLen));
      g.lineTo(sx, sy + sLen * 0.35);
      g.stroke();
    }

    // 4. Slowly Rotating Concentric Arcane Geometric Glyph Rings around the Rift Apex
    g.save();
    g.translate(cx, cy);
    g.rotate(-0.035);

    const drawTiltedArcaneRing = (rx, ry, rotAngle, segments, colMain, colAccent, alphaBase, withGlyphs) => {
      // Soft ambient halo ring
      g.strokeStyle = colAccent;
      g.lineWidth = 4.2 * sc;
      g.globalAlpha = alphaBase * 0.28;
      g.beginPath();
      g.ellipse(0, 0, rx, ry, 0, 0, TAU);
      g.stroke();

      // Segmented rotating celestial arcs & calibration ticks (batched into one crisp path)
      g.strokeStyle = colMain;
      g.lineWidth = 1.35 * sc;
      g.globalAlpha = alphaBase * 0.78;
      const arcStep = TAU / segments;
      g.beginPath();
      for (let s = 0; s < segments; s++) {
        const a0 = rotAngle + s * arcStep + 0.08;
        const a1 = rotAngle + (s + 1) * arcStep - 0.14;
        g.moveTo(Math.cos(a0) * rx, Math.sin(a0) * ry);
        g.ellipse(0, 0, rx, ry, 0, a0, a1);

        // Radial calibration ticks protruding delicately outward
        const midA = (a0 + a1) * 0.5;
        const cosA = Math.cos(midA);
        const sinA = Math.sin(midA);
        g.moveTo(cosA * rx * 0.96, sinA * ry * 0.96);
        g.lineTo(cosA * rx * 1.045, sinA * ry * 1.045);
      }
      g.stroke();

      // Orbiting miniature diamond rune sigils on alternate nodes
      if (withGlyphs) {
        const rSz = (3.4 + flare * 1.8) * sc;
        g.fillStyle = '#fff5c8';
        for (let s = 0; s < segments; s += 2) {
          const a0 = rotAngle + s * arcStep + 0.04;
          const gx = Math.cos(a0) * rx;
          const gy = Math.sin(a0) * ry;
          g.globalAlpha = alphaBase * (0.65 + 0.35 * Math.sin(time * 2.4 + s));
          g.beginPath();
          g.moveTo(gx, gy - rSz);
          g.lineTo(gx + rSz * 0.65, gy);
          g.lineTo(gx, gy + rSz);
          g.lineTo(gx - rSz * 0.65, gy);
          g.closePath();
          g.fill();
        }
      }
    };

    const ringAlpha = clamp(0.42 + breath * 0.14 + flare * 0.42 + feverBlend * 0.2, 0, 1);

    // Outer astrolabe ring aligned with the dark outer halo in the stained-glass dome
    drawTiltedArcaneRing(
      W * 0.175, H * 0.102,
      -time * 0.12,
      12,
      '#ffe5a0',
      '#e25cff',
      ringAlpha * 0.82,
      true
    );

    // Inner sacred geometry ring aligned with the inner halo
    drawTiltedArcaneRing(
      W * 0.098, H * 0.057,
      time * 0.21,
      8,
      '#fff2c2',
      '#ff66b8',
      ringAlpha,
      true
    );

    // Sacred inscribed hexagram geometry rotating gently inside the inner ring
    g.strokeStyle = '#ffdf92';
    g.lineWidth = 1.05 * sc;
    g.globalAlpha = ringAlpha * 0.48;
    for (let tri = 0; tri < 2; tri++) {
      const baseA = time * 0.18 + tri * (Math.PI / 3);
      g.beginPath();
      for (let v = 0; v <= 3; v++) {
        const a = baseA + (v / 3) * TAU;
        const vx = Math.cos(a) * W * 0.094;
        const vy = Math.sin(a) * H * 0.054;
        if (v === 0) g.moveTo(vx, vy);
        else g.lineTo(vx, vy);
      }
      g.stroke();
    }

    // Innermost molten aperture halo hugging the golden beam entry
    drawTiltedArcaneRing(
      W * 0.044, H * 0.025,
      -time * 0.45,
      6,
      '#ffffff',
      '#ffcc66',
      ringAlpha * 0.95,
      false
    );

    g.restore(); // end dome ring transform

    // 5. Occasional arcane rift crackle near apex during pillar flare or Fever
    if (riftArcTimer > 0) {
      const a0 = hash2(riftArcSeed, 1.3) * TAU;
      const sx = cx + Math.cos(a0) * W * 0.04;
      const sy = cy + Math.sin(a0) * H * 0.022;
      const ex = cx + Math.cos(a0 + 0.5) * W * 0.165;
      const ey = cy + Math.sin(a0 + 0.5) * H * 0.095;
      drawFractalLightning(g, sx, sy, ex, ey, {
        seed: riftArcSeed + Math.floor(time * 16),
        depth: 3,
        jagged: 0.25,
        branches: 1,
        coreColor: '#fff9df',
        glowColor: '#e266ff',
        width: (1.8 + flare * 1.4) * sc,
        alpha: clamp(riftArcTimer * 4.5, 0, 0.85),
      });
    }

    // 6. Central Obsidian Citadel Vertical Rune Spine & Mist Base Resonance
    const spireX = W * CITADEL_SPINE_X;
    const spirePulse = 0.5 + 0.5 * Math.sin(time * 1.7 + 0.6);
    const spireGrad = g.createLinearGradient(spireX, H * 0.26, spireX, H * 0.59);
    spireGrad.addColorStop(0, 'rgba(198, 96, 255, 0)');
    spireGrad.addColorStop(0.28, `rgba(218, 120, 255, ${(0.20 + spirePulse * 0.14 + flare * 0.24).toFixed(3)})`);
    spireGrad.addColorStop(0.75, `rgba(255, 118, 214, ${(0.26 + spirePulse * 0.14 + flare * 0.22).toFixed(3)})`);
    spireGrad.addColorStop(1, 'rgba(180, 60, 255, 0)');
    g.strokeStyle = spireGrad;
    g.lineWidth = (2.6 + flare * 2.2) * sc;
    g.beginPath();
    g.moveTo(spireX, H * 0.27);
    g.lineTo(spireX, H * 0.57);
    g.stroke();

    // Base mist bloom beneath citadel
    const baseMistR = W * (0.11 + flare * 0.04);
    const baseGrad = g.createRadialGradient(spireX + W * 0.015, H * 0.575, 4, spireX + W * 0.015, H * 0.575, baseMistR);
    baseGrad.addColorStop(0, `rgba(230, 125, 255, ${(0.18 + spirePulse * 0.08 + flare * 0.18).toFixed(3)})`);
    baseGrad.addColorStop(0.55, `rgba(170, 68, 240, ${(0.07 + flare * 0.08).toFixed(3)})`);
    baseGrad.addColorStop(1, 'rgba(120, 40, 200, 0)');
    g.fillStyle = baseGrad;
    g.beginPath();
    g.ellipse(spireX + W * 0.015, Math.min(waterY - 4, H * 0.575), baseMistR, baseMistR * 0.42, 0, 0, TAU);
    g.fill();

    g.restore();
  }

  /** Luminous flowing waves & swirling golden-violet energy motes along the great sky-ribbon arc. */
  function _drawSkyRibbonEnergy(g, W, H, sc) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';

    const flare = pillarFlare;

    // 1. Two luminous silk-energy surge pulses gliding smoothly left-to-right along the sky ribbon
    for (let wave = 0; wave < 2; wave++) {
      const headU = ((time * (0.085 + wave * 0.032) * (1 + flare * 0.6)) + wave * 0.52) % 1.24 - 0.12;
      const span = 0.26;
      const segs = 18;

      for (let s = 0; s < segs; s++) {
        const q0 = s / segs;
        const q1 = (s + 1) / segs;
        const u0 = headU - (1 - q0) * span;
        const u1 = headU - (1 - q1) * span;
        if (u1 < 0 || u0 > 1) continue;

        const p0 = _evalSpline(RIBBON_PTS, clamp(u0, 0, 1));
        const p1 = _evalSpline(RIBBON_PTS, clamp(u1, 0, 1));
        const env = Math.sin(q0 * Math.PI);
        const alpha = env * (0.28 + flare * 0.26 + feverBlend * 0.14);
        if (alpha <= 0.01) continue;

        const wOff = Math.sin(u0 * 18 - time * 2.8 + wave * 3) * 2.5 * sc;
        g.strokeStyle = wave === 0
          ? `rgba(255, 240, 170, ${alpha.toFixed(3)})`
          : `rgba(182, 244, 255, ${(alpha * 0.82).toFixed(3)})`;
        g.lineWidth = (3.4 + env * 4.2 + flare * 2.5) * sc;
        g.beginPath();
        g.moveTo(p0.x * W + p0.nx * wOff, p0.y * H + p0.ny * wOff);
        g.lineTo(p1.x * W + p1.nx * wOff, p1.y * H + p1.ny * wOff);
        g.stroke();
      }
    }

    // 2. Delicate inner golden energy loop coiling around the central citadel spire
    const loopCx = W * 0.635;
    const loopCy = H * 0.258;
    const loopRx = W * 0.056;
    const loopRy = H * 0.022;
    const loopAng = (time * 0.9) % TAU;
    g.strokeStyle = `rgba(255, 232, 150, ${(0.34 + flare * 0.35).toFixed(3)})`;
    g.lineWidth = 1.8 * sc;
    g.beginPath();
    g.ellipse(loopCx, loopCy, loopRx, loopRy, 0.16, loopAng, loopAng + 1.9);
    g.stroke();

    // 3. Swirling golden-violet-cyan energy motes streaming along the sky ribbon
    for (let i = 0; i < ribbonMotes.length; i++) {
      const m = ribbonMotes[i];
      const sp = _evalSpline(RIBBON_PTS, m.u);
      const orbit = Math.sin(time * m.perpFreq + m.phase + m.u * 14) * m.perpAmp;
      const mx = (sp.x + sp.nx * orbit) * W;
      const my = (sp.y + sp.ny * orbit) * H;
      const twinkle = 0.48 + 0.52 * Math.sin(time * 4.2 + m.phase);
      const edgeFade = Math.sin(clamp(m.u, 0, 1) * Math.PI);
      const alpha = twinkle * clamp(edgeFade * 2.8, 0, 1) * (0.78 + flare * 0.22);
      if (alpha <= 0.03) continue;

      const r = m.size * sc * (0.85 + twinkle * 0.35);
      const colGlow = m.hue === 0
        ? 'rgba(255, 224, 128, 0.9)'
        : m.hue === 1
          ? 'rgba(218, 122, 255, 0.9)'
          : 'rgba(164, 245, 255, 0.9)';

      // Short comet trail hugging the spline tangent
      const tailLen = r * (3.6 + flare * 2.2);
      g.strokeStyle = colGlow;
      g.globalAlpha = alpha * 0.45;
      g.lineWidth = r * 0.72;
      g.beginPath();
      g.moveTo(mx, my);
      g.lineTo(mx - sp.tx * tailLen, my - sp.ty * tailLen);
      g.stroke();

      // Soft halo bloom
      const rg = g.createRadialGradient(mx, my, 0, mx, my, r * 2.6);
      rg.addColorStop(0, '#ffffff');
      rg.addColorStop(0.35, colGlow);
      rg.addColorStop(1, 'rgba(180, 90, 255, 0)');
      g.globalAlpha = alpha;
      g.fillStyle = rg;
      g.beginPath();
      g.arc(mx, my, r * 2.6, 0, TAU);
      g.fill();
    }

    g.restore();
  }

  /** Inverted-gravity obsidian fragments & sparkling crimson/violet embers drifting UPWARD from horizon clouds. */
  function _drawInvertedGravitySky(g, W, H, sc) {
    const pillarPx = W * PILLAR_X;
    const pillarPy = H * 0.22;

    // 1. Tumbling zero-gravity obsidian shards with rim light facing the rift pillar
    g.save();
    for (let i = 0; i < obsidianShards.length; i++) {
      const s = obsidianShards[i];
      const sx = (s.x + Math.sin(time * s.swayFreq + s.phase) * s.swayAmp) * W;
      const sy = s.y * H;
      // Soft fade-in from clouds at bottom & fade-out into stained glass at top
      const fadeBot = clamp((0.61 - s.y) / 0.10, 0, 1);
      const fadeTop = clamp((s.y + 0.02) / 0.14, 0, 1);
      const alpha = fadeBot * fadeTop * (0.58 + s.depth * 0.32);
      if (alpha <= 0.02) continue;

      const sz = s.size * sc * (0.7 + s.depth * 0.45);
      const toPillarAng = Math.atan2(pillarPy - sy, pillarPx - sx) - s.rot;
      const lx = Math.cos(toPillarAng);
      const ly = Math.sin(toPillarAng);

      g.save();
      g.translate(sx, sy);
      g.rotate(s.rot);
      g.globalAlpha = alpha;

      g.beginPath();
      g.moveTo(s.verts[0][0] * sz, s.verts[0][1] * sz);
      for (let v = 1; v < s.verts.length; v++) {
        g.lineTo(s.verts[v][0] * sz, s.verts[v][1] * sz);
      }
      g.closePath();

      // Deep obsidian cel base
      g.fillStyle = '#180f36';
      g.fill();

      // Lit violet-obsidian facet shifted toward the golden-magenta rift pillar
      g.save();
      g.clip();
      g.translate(lx * sz * 0.28, ly * sz * 0.28);
      g.fillStyle = '#3c216e';
      g.fill();
      g.restore();

      // Crisp dark anime ink silhouette on obsidian shard, then glowing magenta-gold rim facing the rift
      g.strokeStyle = INK;
      g.lineWidth = Math.max(1.1, 1.5 * sc);
      g.globalAlpha = alpha * 0.85;
      g.stroke();

      g.strokeStyle = pillarFlare > 0.25 ? '#ffd485' : '#d66eff';
      g.lineWidth = Math.max(0.8, 1.05 * sc);
      g.globalAlpha = alpha * (0.68 + pillarFlare * 0.3);
      g.stroke();

      // Tiny orbiting companion gravel chip
      if (s.hasSatellite) {
        const oa = time * 1.3 + s.phase;
        const ox = Math.cos(oa) * sz * 1.65;
        const oy = Math.sin(oa) * sz * 1.1;
        g.fillStyle = '#25154d';
        g.strokeStyle = '#ff7cc8';
        g.lineWidth = 0.7 * sc;
        g.beginPath();
        g.arc(ox, oy, Math.max(1.2, sz * 0.22), 0, TAU);
        g.fill();
        g.stroke();
      }

      g.restore();
    }
    g.restore();

    // 2. Sparkling crimson, violet & gold embers rising gently from horizon clouds
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < risingEmbers.length; i++) {
      const e = risingEmbers[i];
      const ex = e.x * W;
      const ey = e.y * H;
      const fadeBot = clamp((0.62 - e.y) / 0.08, 0, 1);
      const fadeTop = clamp((e.y - 0.04) / 0.16, 0, 1);
      const flick = 0.45 + 0.55 * Math.sin(time * 5.8 + e.phase);
      const alpha = fadeBot * fadeTop * flick * (0.76 + feverBlend * 0.24);
      if (alpha <= 0.02) continue;

      const r = e.size * sc;
      const outerCol = e.kind === 0
        ? 'rgba(255, 58, 128, 0.95)'
        : e.kind === 1
          ? 'rgba(198, 86, 255, 0.95)'
          : e.kind === 2
            ? 'rgba(255, 214, 112, 0.95)'
            : 'rgba(255, 135, 206, 0.95)';

      const rg = g.createRadialGradient(ex, ey, 0, ex, ey, r * 2.8);
      rg.addColorStop(0, '#fff7e8');
      rg.addColorStop(0.35, outerCol);
      rg.addColorStop(1, 'rgba(160, 40, 200, 0)');
      g.globalAlpha = alpha;
      g.fillStyle = rg;
      g.beginPath();
      g.arc(ex, ey, r * 2.8, 0, TAU);
      g.fill();

      // Tiny crisp upward diamond sparkle core
      if (flick > 0.72) {
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.moveTo(ex, ey - r * 1.4);
        g.lineTo(ex + r * 0.55, ey);
        g.lineTo(ex, ey + r * 1.4);
        g.lineTo(ex - r * 0.55, ey);
        g.closePath();
        g.fill();
      }
    }
    g.restore();
  }

  /** Perspective-foreshortened abyssal vortex currents, mirror pillar reflection & submerged Eldritch Gaze. */
  function _drawAbyssalMirrorSea(g, W, H, ctx, sc) {
    const waterTop = H * WATER_Y;
    const waterH = H - waterTop;
    if (waterH <= 4) return;

    g.save();
    _clipWaterExcludingPier(g, W, H, 6);

    // 1. Feathered horizon water-mist veil right along waterY (ZERO hard edges!)
    const seamGrad = g.createLinearGradient(0, waterTop - 8, 0, waterTop + 26 * sc);
    seamGrad.addColorStop(0, 'rgba(218, 128, 255, 0)');
    seamGrad.addColorStop(0.35, `rgba(218, 136, 255, ${(0.16 + pillarFlare * 0.14).toFixed(3)})`);
    seamGrad.addColorStop(1, 'rgba(92, 32, 168, 0)');
    g.fillStyle = seamGrad;
    g.fillRect(0, waterTop - 8, W, 36 * sc);

    // 2. Subtle organic bait aura shimmer if activeBaits are present (feathered radial glow, never a flat rect)
    const activeBaits = ctx?.activeBaits;
    if (Array.isArray(activeBaits) && activeBaits.length > 0) {
      const baitColors = {
        bait_giant: 'rgba(255, 174, 72, 0.13)',
        bait_chest: 'rgba(255, 224, 88, 0.13)',
        bait_mutant: 'rgba(196, 86, 255, 0.15)',
        bait_turbo: 'rgba(255, 92, 172, 0.14)',
      };
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < activeBaits.length; i++) {
        const col = baitColors[activeBaits[i]] || 'rgba(196, 86, 255, 0.11)';
        const bx = W * (0.56 + Math.sin(time * 0.6 + i * 2.1) * 0.08);
        const by = waterTop + waterH * 0.45;
        const br = W * 0.34;
        const bg = g.createRadialGradient(bx, by, 10, bx, by, br);
        bg.addColorStop(0, col);
        bg.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = bg;
        g.beginPath();
        g.ellipse(bx, by, br, waterH * 0.48, 0, 0, TAU);
        g.fill();
      }
      g.restore();
    }

    // 3. Swirling perspective-foreshortened abyssal vortex currents in glowing magenta/violet/gold
    _drawAbyssalVortexCurrents(g, W, H, waterTop, waterH, sc);

    // 4. Organic perspective-foreshortened caustics via vfxEngine
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.24 + pillarFlare * 0.14 + feverBlend * 0.08;
    drawWaterCaustics(g, W * 0.12, waterTop + 4, W * 0.88, waterH - 4, {
      time: time * 0.85,
      color: 'rgba(222, 138, 255, 0.38)',
      scale: sc * 1.05,
      rows: 7,
      shimmer: 1.15,
    });
    g.restore();

    // 5. THE SUBMERGED ELDRITCH GAZE (deep beneath the mirror ripples!)
    _drawSubmergedEldritchGaze(g, W, H, sc);

    // 6. Distorted Mirror Reflection of the Golden Sky Pillar (drawn over deep water & subtly glazing over the eye edge)
    _drawPillarWaterReflection(g, W, H, waterTop, waterH, sc);

    // 7. Reactive local reality-fracture splash rings & arcane click rune-rings
    _drawLocalWaterRipples(g, W, H, sc);

    g.restore();
  }

  /** Swirling perspective-foreshortened vortex spiral currents matching the painted violet-magenta sea. */
  function _drawAbyssalVortexCurrents(g, W, H, waterTop, waterH, sc) {
    const vcx = W * VORTEX_CX;
    const vcy = H * VORTEX_CY;
    const aspect = 0.245; // Perspective foreshortening of flat sea plane
    const spin = time * (0.20 + feverBlend * 0.14 + pillarFlare * 0.12);

    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';

    const armCount = 6;
    const steps = 18;

    for (let arm = 0; arm < armCount; arm++) {
      const baseAngle = (arm / armCount) * TAU + spin;
      const isGoldAccent = arm === 1 || arm === 4;
      const isMagenta = arm % 2 === 0;

      for (let s = 0; s < steps; s++) {
        const u0 = s / steps;
        const u1 = (s + 1) / steps;
        // Logarithmic-like outward spiral expanding from abyssal basin toward horizon & foreground
        const r0 = W * (0.045 + Math.pow(u0, 1.32) * 0.46);
        const r1 = W * (0.045 + Math.pow(u1, 1.32) * 0.46);
        const a0 = baseAngle + u0 * 3.15;
        const a1 = baseAngle + u1 * 3.15;

        // Organic liquid undulation so vortex ribbons shimmer like water, never stiff CAD spirals
        const wave0 = Math.sin(u0 * 11 - time * 2.1 + arm * 1.7) * 5.5 * sc * (0.4 + u0);
        const wave1 = Math.sin(u1 * 11 - time * 2.1 + arm * 1.7) * 5.5 * sc * (0.4 + u1);

        const x0 = vcx + Math.cos(a0) * r0;
        const y0 = vcy + Math.sin(a0) * r0 * aspect + wave0;
        const x1 = vcx + Math.cos(a1) * r1;
        const y1 = vcy + Math.sin(a1) * r1 * aspect + wave1;

        // Skip far above horizon
        if (y0 < waterTop - 10 && y1 < waterTop - 10) continue;

        // Perspective depth factor: thinner near horizon, richer toward foreground
        const depth = clamp((Math.max(y0, y1) - waterTop) / Math.max(1, waterH), 0, 1);
        const env = Math.sin(u0 * Math.PI);
        const shimmer = 0.55 + 0.45 * Math.sin(time * 2.4 + arm * 1.9 - u0 * 8);
        const alpha = env * shimmer * (0.14 + depth * 0.24 + pillarFlare * 0.12 + feverBlend * 0.08);
        if (alpha <= 0.015) continue;

        const width = (1.2 + depth * 3.8) * env * sc;

        g.strokeStyle = isGoldAccent
          ? `rgba(255, 212, 138, ${(alpha * 0.85).toFixed(3)})`
          : isMagenta
            ? `rgba(255, 102, 208, ${alpha.toFixed(3)})`
            : `rgba(176, 106, 255, ${alpha.toFixed(3)})`;
        g.lineWidth = width;
        g.beginPath();
        g.moveTo(x0, y0);
        g.lineTo(x1, y1);
        g.stroke();

        // Crisp luminous inner thread on front-sweeping crests
        if (depth > 0.32 && shimmer > 0.72) {
          g.strokeStyle = `rgba(255, 240, 255, ${(alpha * 0.65).toFixed(3)})`;
          g.lineWidth = Math.max(0.6, width * 0.34);
          g.beginPath();
          g.moveTo(x0, y0);
          g.lineTo(x1, y1);
          g.stroke();
        }
      }
    }

    g.restore();
  }

  /** Distorted shimmering water reflection of the golden sky pillar + jewel focal flare. */
  function _drawPillarWaterReflection(g, W, H, waterTop, waterH, sc) {
    const rxCenter = W * (PILLAR_X + 0.012);
    const flare = pillarFlare;
    const breath = 0.5 + 0.5 * Math.sin(time * 1.15);

    g.save();
    g.globalCompositeOperation = 'lighter';

    // 1. Soft vertical reflection wash broadening naturally with perspective toward foreground
    const refGrad = g.createLinearGradient(rxCenter, waterTop, rxCenter, H);
    refGrad.addColorStop(0, `rgba(255, 198, 138, ${(0.12 + flare * 0.18).toFixed(3)})`);
    refGrad.addColorStop(0.55, `rgba(255, 142, 202, ${(0.14 + breath * 0.05 + flare * 0.18).toFixed(3)})`);
    refGrad.addColorStop(0.84, `rgba(255, 226, 152, ${(0.20 + flare * 0.22).toFixed(3)})`);
    refGrad.addColorStop(1, 'rgba(180, 92, 245, 0.04)');

    g.fillStyle = refGrad;
    g.beginPath();
    g.moveTo(rxCenter - W * 0.032, waterTop);
    g.lineTo(rxCenter + W * 0.032, waterTop);
    g.lineTo(rxCenter + W * (0.095 + flare * 0.035), H);
    g.lineTo(rxCenter - W * (0.095 + flare * 0.035), H);
    g.closePath();
    g.fill();

    // 2. Broken horizontal liquid-mirror light bars undulating down the reflection path
    const slices = 14;
    for (let i = 0; i < slices; i++) {
      const tNorm = (i + 0.4) / slices;
      const depth = tNorm * tNorm; // Quadratic perspective foreshortening
      const sy = waterTop + 5 + depth * (waterH - 12);
      const sway = Math.sin(time * (2.6 + (i % 3) * 0.5) + i * 1.45) * (6 + depth * 18) * sc;
      const halfW = W * (0.014 + depth * 0.055 + hash2(i * 4.3, 2.7) * 0.018) * (1 + flare * 0.35);
      const thick = (1.3 + depth * 3.4) * sc;
      const pulse = 0.45 + 0.55 * Math.sin(time * 3.2 + i * 2.1);
      const alpha = pulse * (0.24 + depth * 0.28 + flare * 0.28);

      const sx = rxCenter + sway;
      const barGrad = g.createLinearGradient(sx - halfW, sy, sx + halfW, sy);
      barGrad.addColorStop(0, 'rgba(255, 145, 215, 0)');
      barGrad.addColorStop(0.32, `rgba(255, 185, 160, ${(alpha * 0.72).toFixed(3)})`);
      barGrad.addColorStop(0.5, `rgba(255, 244, 198, ${alpha.toFixed(3)})`);
      barGrad.addColorStop(0.68, `rgba(255, 185, 160, ${(alpha * 0.72).toFixed(3)})`);
      barGrad.addColorStop(1, 'rgba(255, 145, 215, 0)');

      g.fillStyle = barGrad;
      g.beginPath();
      g.moveTo(sx - halfW, sy);
      g.quadraticCurveTo(sx, sy - thick, sx + halfW, sy);
      g.quadraticCurveTo(sx, sy + thick, sx - halfW, sy);
      g.closePath();
      g.fill();
    }

    // 3. Signature shimmering golden reflection star-jewel near (0.654, 0.902) matching artwork!
    const jx = W * REFLECT_JEWEL_X + Math.sin(time * 1.9) * 4 * sc;
    const jy = H * REFLECT_JEWEL_Y + Math.cos(time * 2.3) * 1.5 * sc;
    const jPulse = 0.72 + 0.28 * Math.sin(time * 3.1) + flare * 0.65;
    const jRx = (32 + flare * 24) * sc * jPulse;
    const jRy = (11 + flare * 7) * sc * jPulse;

    const jg = g.createRadialGradient(jx, jy, 0, jx, jy, jRx);
    jg.addColorStop(0, `rgba(255, 253, 232, ${(0.72 + flare * 0.28).toFixed(3)})`);
    jg.addColorStop(0.32, `rgba(255, 212, 128, ${(0.42 + flare * 0.32).toFixed(3)})`);
    jg.addColorStop(0.7, `rgba(255, 118, 198, ${(0.18 + flare * 0.18).toFixed(3)})`);
    jg.addColorStop(1, 'rgba(180, 70, 240, 0)');
    g.fillStyle = jg;
    g.beginPath();
    g.ellipse(jx, jy, jRx, jRy, 0, 0, TAU);
    g.fill();

    // Crisp horizontal reflection cross-glint
    g.fillStyle = `rgba(255, 250, 224, ${(0.68 + flare * 0.3).toFixed(3)})`;
    g.beginPath();
    g.moveTo(jx - jRx * 1.15, jy);
    g.quadraticCurveTo(jx, jy - 2.2 * sc, jx + jRx * 1.15, jy);
    g.quadraticCurveTo(jx, jy + 2.2 * sc, jx - jRx * 1.15, jy);
    g.closePath();
    g.fill();

    g.restore();
  }

  /**
   * Hauntingly atmospheric Submerged Eldritch Gaze:
   * A colossal translucent golden slit-pupil eye with rotating arcane iris glyphs
   * slowly opening deep beneath the dark rippled surface, tracking Koma's bobber/pointer,
   * then blinking shut and dissolving into dark abyssal ink mist.
   */
  function _drawSubmergedEldritchGaze(g, W, H, sc) {
    // 1. Always render dissolving ink-mist tendrils even after the eye blinks closed
    if (eyeInkMist.length > 0) {
      g.save();
      for (let i = 0; i < eyeInkMist.length; i++) {
        const m = eyeInkMist[i];
        const k = clamp(m.t / m.dur, 0, 1);
        const env = Math.sin(k * Math.PI);
        const mx = m.x * W;
        const my = m.y * H;
        const mrx = m.rx * W * (0.7 + k * 0.85);
        const mry = m.ry * H * (0.7 + k * 0.85);

        const mg = g.createRadialGradient(mx, my, 1, mx, my, mrx);
        if (m.tint === 'violet') {
          mg.addColorStop(0, `rgba(128, 36, 204, ${(0.32 * env).toFixed(3)})`);
          mg.addColorStop(1, 'rgba(60, 16, 120, 0)');
        } else {
          mg.addColorStop(0, `rgba(12, 4, 28, ${(0.52 * env).toFixed(3)})`);
          mg.addColorStop(0.55, `rgba(28, 10, 58, ${(0.24 * env).toFixed(3)})`);
          mg.addColorStop(1, 'rgba(12, 4, 28, 0)');
        }
        g.save();
        g.translate(mx, my);
        g.rotate(m.rot);
        g.scale(1, Math.max(0.2, mry / Math.max(1, mrx)));
        g.fillStyle = mg;
        g.beginPath();
        g.arc(0, 0, mrx, 0, TAU);
        g.fill();
        g.restore();
      }
      g.restore();
    }

    if (gaze.open <= 0.01 && gaze.awakenIntensity <= 0.01) return;

    const ex = W * EYE_CX;
    const ey = H * EYE_CY;
    // Perspective-foreshortened giant submerged almond eye resting under the mirror sea
    const eyeRx = W * 0.098;
    const eyeRyMax = H * 0.049;
    const curRy = Math.max(1.5, eyeRyMax * gaze.open);
    const vis = clamp(gaze.awakenIntensity, 0, 1);

    g.save();
    g.translate(ex, ey);
    // Subtle organic underwater sway
    const swayX = Math.sin(time * 0.85) * 3 * sc;
    const swayY = Math.cos(time * 1.1) * 1.2 * sc;
    g.translate(swayX, swayY);

    // 2. Deep submerged abyssal shadow pool & golden-violet underwater glow beneath the eye
    const poolGrad = g.createRadialGradient(0, 0, eyeRx * 0.1, 0, 0, eyeRx * 1.75);
    poolGrad.addColorStop(0, `rgba(10, 3, 24, ${(0.58 * vis).toFixed(3)})`);
    poolGrad.addColorStop(0.58, `rgba(34, 10, 74, ${(0.34 * vis).toFixed(3)})`);
    poolGrad.addColorStop(1, 'rgba(18, 6, 44, 0)');
    g.save();
    g.scale(1, 0.46);
    g.fillStyle = poolGrad;
    g.beginPath();
    g.arc(0, 0, eyeRx * 1.75, 0, TAU);
    g.fill();
    g.restore();

    // Luminous underwater arcane halo igniting right as eye awakens
    g.save();
    g.globalCompositeOperation = 'lighter';
    const auraGrad = g.createRadialGradient(0, 0, 2, 0, 0, eyeRx * 1.38);
    auraGrad.addColorStop(0, `rgba(255, 206, 92, ${(0.24 * vis * gaze.open).toFixed(3)})`);
    auraGrad.addColorStop(0.45, `rgba(196, 72, 255, ${(0.18 * vis).toFixed(3)})`);
    auraGrad.addColorStop(1, 'rgba(120, 30, 210, 0)');
    g.scale(1, 0.48);
    g.fillStyle = auraGrad;
    g.beginPath();
    g.arc(0, 0, eyeRx * 1.38, 0, TAU);
    g.fill();
    g.restore();

    // Faint submerged arcane magic ring rotating beneath the eye socket
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = `rgba(255, 206, 112, ${(0.24 * vis).toFixed(3)})`;
    g.lineWidth = 1.25 * sc;
    for (let seg = 0; seg < 6; seg++) {
      const a0 = gaze.irisRot * 0.7 + (seg / 6) * TAU + 0.14;
      const a1 = a0 + 0.76;
      g.beginPath();
      g.ellipse(0, 0, eyeRx * 1.24, eyeRyMax * 1.28, 0, a0, a1);
      g.stroke();
    }
    // Hairline golden awakening seam glowing just before/as the eyelids part
    if (gaze.open < 0.38) {
      const seamAlpha = vis * (1 - gaze.open / 0.38) * 0.72;
      const seamGrad = g.createLinearGradient(-eyeRx, 0, eyeRx, 0);
      seamGrad.addColorStop(0, 'rgba(255, 198, 92, 0)');
      seamGrad.addColorStop(0.5, `rgba(255, 240, 175, ${seamAlpha.toFixed(3)})`);
      seamGrad.addColorStop(1, 'rgba(255, 198, 92, 0)');
      g.strokeStyle = seamGrad;
      g.lineWidth = 2.2 * sc;
      g.beginPath();
      g.moveTo(-eyeRx * 0.96, 0);
      g.lineTo(eyeRx * 0.96, 0);
      g.stroke();
    }
    g.restore();

    if (gaze.open > 0.025) {
      // Build pointed almond eyelid aperture path
      const eyePath = new Path2D();
      eyePath.moveTo(-eyeRx, 0);
      eyePath.bezierCurveTo(
        -eyeRx * 0.52, -curRy * 1.38,
        eyeRx * 0.52, -curRy * 1.38,
        eyeRx, 0
      );
      eyePath.bezierCurveTo(
        eyeRx * 0.52, curRy * 1.38,
        -eyeRx * 0.52, curRy * 1.38,
        -eyeRx, 0
      );
      eyePath.closePath();

      // 3. Clipped Eye Interior (Sclera, Fibrous Golden Iris, Arcane Markings, Slit Pupil)
      g.save();
      g.clip(eyePath);

      // Translucent deep violet-amber abyssal sclera
      const scleraGrad = g.createRadialGradient(0, 0, eyeRx * 0.18, 0, 0, eyeRx * 1.05);
      scleraGrad.addColorStop(0, `rgba(255, 218, 120, ${(0.44 * vis).toFixed(3)})`);
      scleraGrad.addColorStop(0.45, `rgba(176, 84, 218, ${(0.48 * vis).toFixed(3)})`);
      scleraGrad.addColorStop(0.82, `rgba(42, 14, 88, ${(0.68 * vis).toFixed(3)})`);
      scleraGrad.addColorStop(1, `rgba(16, 6, 38, ${(0.76 * vis).toFixed(3)})`);
      g.fillStyle = scleraGrad;
      g.fill(eyePath);

      // Tracked Iris & Pupil Position (gently biased within socket)
      const ix = gaze.lookX * eyeRx * 0.28;
      const iy = gaze.lookY * curRy * 0.22;
      const irisRx = eyeRx * 0.42;
      const irisRy = eyeRyMax * 0.86;

      // Golden translucent iris body
      g.save();
      g.translate(ix, iy);

      const irisGrad = g.createRadialGradient(0, 0, irisRx * 0.1, 0, 0, irisRx);
      irisGrad.addColorStop(0, `rgba(255, 252, 224, ${(0.88 * vis).toFixed(3)})`);
      irisGrad.addColorStop(0.32, `rgba(255, 208, 76, ${(0.80 * vis).toFixed(3)})`);
      irisGrad.addColorStop(0.68, `rgba(232, 118, 52, ${(0.68 * vis).toFixed(3)})`);
      irisGrad.addColorStop(0.92, `rgba(154, 40, 178, ${(0.72 * vis).toFixed(3)})`);
      irisGrad.addColorStop(1, `rgba(40, 12, 78, ${(0.45 * vis).toFixed(3)})`);
      g.fillStyle = irisGrad;
      g.beginPath();
      g.ellipse(0, 0, irisRx, irisRy, 0, 0, TAU);
      g.fill();

      // Delicate radial golden iris filaments (batched into two luminous layers for 60fps crispness)
      g.save();
      g.globalCompositeOperation = 'lighter';
      const fibCount = 22;
      g.lineWidth = 0.95 * sc;
      for (let parity = 0; parity < 2; parity++) {
        g.strokeStyle = parity === 0
          ? `rgba(255, 242, 176, ${(0.45 * vis).toFixed(3)})`
          : `rgba(255, 134, 214, ${(0.34 * vis).toFixed(3)})`;
        g.beginPath();
        for (let f = parity; f < fibCount; f += 2) {
          const a = (f / fibCount) * TAU + gaze.irisRot * 0.25;
          const innerF = 0.28 + hash2(f * 3.1, 1.7) * 0.14;
          const outerF = 0.78 + hash2(f * 5.7, 4.3) * 0.18;
          g.moveTo(Math.cos(a) * irisRx * innerF, Math.sin(a) * irisRy * innerF);
          g.lineTo(Math.cos(a + 0.04) * irisRx * outerF, Math.sin(a + 0.04) * irisRy * outerF);
        }
        g.stroke();
      }

      // Glowing rotating arcane geometric rune ring inscribed inside the iris!
      g.strokeStyle = `rgba(255, 248, 205, ${(0.72 * vis).toFixed(3)})`;
      g.lineWidth = 1.1 * sc;
      g.beginPath();
      g.ellipse(0, 0, irisRx * 0.72, irisRy * 0.72, 0, 0, TAU);
      g.stroke();

      // 8 tiny arcane star-notches orbiting inside the golden iris ring (batched path)
      g.fillStyle = `rgba(255, 252, 224, ${(0.75 * vis).toFixed(3)})`;
      const notchR = 1.45 * sc;
      g.beginPath();
      for (let n = 0; n < 8; n++) {
        const a = -gaze.irisRot * 0.85 + (n / 8) * TAU;
        const nx = Math.cos(a) * irisRx * 0.72;
        const ny = Math.sin(a) * irisRy * 0.72;
        g.moveTo(nx + notchR, ny);
        g.arc(nx, ny, notchR, 0, TAU);
      }
      g.fill();
      g.restore();

      // Outer dark anime limbal ring framing the iris
      g.strokeStyle = `rgba(29, 14, 68, ${(0.68 * vis).toFixed(3)})`;
      g.lineWidth = 2.0 * sc;
      g.beginPath();
      g.ellipse(0, 0, irisRx, irisRy, 0, 0, TAU);
      g.stroke();

      // Razor-sharp vertical Eldritch Slit Pupil (dilates subtly when fish bites or on catch!)
      const slitW = irisRx * (0.14 + gaze.pupilDilate * 0.14);
      const slitH = irisRy * (0.86 + gaze.pupilDilate * 0.08);

      // Incandescent golden-white corona outlining the slit pupil
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = `rgba(255, 248, 198, ${(0.78 * vis).toFixed(3)})`;
      g.lineWidth = 2.6 * sc;
      g.beginPath();
      g.moveTo(0, -slitH);
      g.quadraticCurveTo(slitW * 1.45, 0, 0, slitH);
      g.quadraticCurveTo(-slitW * 1.45, 0, 0, -slitH);
      g.closePath();
      g.stroke();
      g.restore();

      // Deep abyssal void slit core
      g.fillStyle = `rgba(11, 4, 28, ${(0.92 * vis).toFixed(3)})`;
      g.beginPath();
      g.moveTo(0, -slitH);
      g.quadraticCurveTo(slitW * 1.35, 0, 0, slitH);
      g.quadraticCurveTo(-slitW * 1.35, 0, 0, -slitH);
      g.closePath();
      g.fill();

      // Subtle glowing inner crimson-gold pinpoint glint inside slit
      g.fillStyle = `rgba(255, 245, 200, ${(0.82 * vis).toFixed(3)})`;
      g.beginPath();
      g.ellipse(-irisRx * 0.24, -irisRy * 0.28, 3.2 * sc, 1.8 * sc, -0.35, 0, TAU);
      g.fill();

      g.restore(); // end iris transform

      // Upper eyelid underwater shadow arc for 3D depth inside socket
      const lidShadow = g.createLinearGradient(0, -curRy, 0, curRy * 0.2);
      lidShadow.addColorStop(0, `rgba(15, 5, 36, ${(0.58 * vis).toFixed(3)})`);
      lidShadow.addColorStop(0.55, 'rgba(15, 5, 36, 0)');
      g.fillStyle = lidShadow;
      g.fill(eyePath);

      g.restore(); // end eyePath clip

      // 4. Crisp luminous anime eyelid contours & corner lash/seal flicks
      g.strokeStyle = `rgba(22, 8, 54, ${(0.72 * vis).toFixed(3)})`;
      g.lineWidth = 2.6 * sc;
      g.stroke(eyePath);

      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = `rgba(255, 198, 118, ${(0.52 * vis * gaze.open).toFixed(3)})`;
      g.lineWidth = 1.4 * sc;
      g.stroke(eyePath);

      // Subtle double arcane eyelid crease lines above/below the eye
      g.strokeStyle = `rgba(210, 110, 255, ${(0.34 * vis * gaze.open).toFixed(3)})`;
      g.lineWidth = 1.05 * sc;
      g.beginPath();
      g.moveTo(-eyeRx * 0.85, -curRy * 0.45);
      g.quadraticCurveTo(0, -curRy * 1.55, eyeRx * 0.85, -curRy * 0.45);
      g.moveTo(-eyeRx * 0.72, curRy * 0.55);
      g.quadraticCurveTo(0, curRy * 1.48, eyeRx * 0.72, curRy * 0.55);
      g.stroke();
      g.restore();

      // 5. Underwater surface ripple glaze drifting OVER the eye so it unmistakably rests beneath the mirror sea!
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let r = 0; r < 4; r++) {
        const ry = (r - 1.5) * curRy * 0.62 + Math.sin(time * 2.2 + r * 1.9) * 2.2 * sc;
        const rxOff = Math.sin(time * 1.6 + r * 2.4) * eyeRx * 0.25;
        const rLen = eyeRx * (0.55 + (r % 2) * 0.25);
        g.strokeStyle = `rgba(218, 160, 255, ${(0.18 * vis).toFixed(3)})`;
        g.lineWidth = (1.1 + (r % 2) * 0.7) * sc;
        g.beginPath();
        g.moveTo(rxOff - rLen, ry);
        g.quadraticCurveTo(rxOff, ry - 2.2 * sc, rxOff + rLen, ry);
        g.stroke();
      }
      g.restore();
    }

    g.restore();
  }

  /** Renders local warped crimson-violet reality-fracture splash ripples & click arcane rune-rings. */
  function _drawLocalWaterRipples(g, W, H, sc) {
    if (localRipples.length === 0) return;

    g.save();
    for (let i = 0; i < localRipples.length; i++) {
      const r = localRipples[i];
      const k = clamp(r.t / r.dur, 0, 1);
      const exp = 0.22 + easeOutCubic(k) * 0.88;
      const alpha = (1 - easeInCubic(clamp((k - 0.25) / 0.75, 0, 1))) * clamp(k * 10, 0, 1);
      if (alpha <= 0.01) continue;

      const cx = r.x * W;
      const cy = r.y * H;
      const rx = r.rx * sc * exp;
      const ry = r.ry * sc * exp;

      g.save();
      g.translate(cx, cy);
      g.globalCompositeOperation = 'lighter';

      if (r.kind === 'fracture') {
        // Warped crimson-violet reality-fracture splash ring with jagged angular distortion
        const segs = 28;
        g.beginPath();
        for (let s = 0; s <= segs; s++) {
          const a = (s / segs) * TAU;
          const warp = 1 + Math.sin(a * 5 + r.seed + k * 4) * 0.09 * (1 - k * 0.5)
            + (hash2(s * 3.1, r.seed) - 0.5) * 0.07 * (1 - k);
          const px = Math.cos(a) * rx * warp;
          const py = Math.sin(a) * ry * warp;
          if (s === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.closePath();

        // Outer crimson-magenta fracture glow
        g.strokeStyle = `rgba(255, 56, 128, ${(alpha * 0.55).toFixed(3)})`;
        g.lineWidth = (4.6 - k * 2.8) * sc;
        g.stroke();

        // Crisp electric-violet fracture contour
        g.strokeStyle = `rgba(222, 130, 255, ${(alpha * 0.92).toFixed(3)})`;
        g.lineWidth = Math.max(0.8, (2.0 - k * 1.1) * sc);
        g.stroke();

        // Inner pale-gold echo fracture
        g.strokeStyle = `rgba(255, 232, 168, ${(alpha * 0.72).toFixed(3)})`;
        g.lineWidth = Math.max(0.6, (1.2 - k * 0.7) * sc);
        g.beginPath();
        g.ellipse(0, 0, rx * 0.64, ry * 0.64, 0, 0.25 + k, 2.75 + k);
        g.moveTo(Math.cos(3.5 + k) * rx * 0.64, Math.sin(3.5 + k) * ry * 0.64);
        g.ellipse(0, 0, rx * 0.64, ry * 0.64, 0, 3.5 + k, 5.9 + k);
        g.stroke();
      } else {
        // Arcane concentric rune-ring ripple (for pointer clicks & epic catches)
        const rot = r.seed + k * 1.4;

        // Outer luminous ring
        g.strokeStyle = `rgba(196, 82, 255, ${(alpha * 0.52).toFixed(3)})`;
        g.lineWidth = (4.0 - k * 2.2) * sc;
        g.beginPath();
        g.ellipse(0, 0, rx, ry, 0, 0, TAU);
        g.stroke();

        g.strokeStyle = `rgba(255, 224, 152, ${(alpha * 0.92).toFixed(3)})`;
        g.lineWidth = Math.max(0.7, (1.6 - k * 0.8) * sc);
        g.beginPath();
        g.ellipse(0, 0, rx, ry, 0, 0, TAU);
        g.stroke();

        // Inner counter-rotating dashed rune ring
        const irx = rx * 0.68;
        const iry = ry * 0.68;
        g.strokeStyle = `rgba(255, 138, 222, ${(alpha * 0.82).toFixed(3)})`;
        g.lineWidth = Math.max(0.6, (1.3 - k * 0.6) * sc);
        const nodes = 6;
        for (let n = 0; n < nodes; n++) {
          const a0 = -rot + (n / nodes) * TAU + 0.14;
          const a1 = a0 + 0.68;
          g.beginPath();
          g.ellipse(0, 0, irx, iry, 0, a0, a1);
          g.stroke();

          // Tiny glowing diamond node on outer ring
          const na = rot + (n / nodes) * TAU;
          const nx = Math.cos(na) * rx;
          const ny = Math.sin(na) * ry;
          const dSz = (3.4 * (1 - k * 0.5)) * sc;
          g.fillStyle = `rgba(255, 246, 210, ${(alpha * 0.9).toFixed(3)})`;
          g.beginPath();
          g.moveTo(nx, ny - dSz * 0.55);
          g.lineTo(nx + dSz, ny);
          g.lineTo(nx, ny + dSz * 0.55);
          g.lineTo(nx - dSz, ny);
          g.closePath();
          g.fill();
        }
      }

      g.restore();
    }
    g.restore();
  }

  // ── Front Layer Sub-Renderers ────────────────────────────────────────────

  /** Breathing luminous amethyst glow pulsing rhythmically through the carved runes on the left obsidian pier. */
  function _drawAltarRunePulse(g, W, H, sc) {
    const breath = 0.5 + 0.5 * Math.sin(time * 1.9);
    const wavePos = (time * 0.24) % 1.35 - 0.15; // Sweeping energy wave from left to pier tip
    const boost = altarPulseBoost * 0.65 + pillarFlare * 0.4 + feverBlend * 0.3;

    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    g.lineJoin = 'round';

    // 1. Horizontal carved rune frieze glow band (x: 0.068..0.356, y: 0.600..0.619)
    const fy = H * 0.609;
    const fx0 = W * 0.068;
    const fx1 = W * 0.356;
    const fGrad = g.createLinearGradient(fx0, fy, fx1, fy);
    const waveCenter = clamp(wavePos, 0, 1);
    const baseA = clamp(0.16 + breath * 0.11 + boost * 0.22, 0, 0.72);
    const peakA = clamp(0.36 + breath * 0.18 + boost * 0.36, 0, 0.92);

    fGrad.addColorStop(0, `rgba(182, 72, 255, ${(baseA * 0.65).toFixed(3)})`);
    fGrad.addColorStop(clamp(waveCenter - 0.18, 0.01, 0.98), `rgba(196, 80, 255, ${baseA.toFixed(3)})`);
    fGrad.addColorStop(clamp(waveCenter, 0.02, 0.99), `rgba(255, 168, 255, ${peakA.toFixed(3)})`);
    fGrad.addColorStop(clamp(waveCenter + 0.18, 0.03, 0.995), `rgba(196, 80, 255, ${baseA.toFixed(3)})`);
    fGrad.addColorStop(1, `rgba(182, 72, 255, ${(baseA * 0.75).toFixed(3)})`);

    // Soft feathered amethyst band along the stone groove
    g.strokeStyle = fGrad;
    g.lineWidth = (11 + breath * 3 + boost * 4) * sc;
    g.beginPath();
    g.moveTo(fx0, fy);
    g.lineTo(fx1, fy);
    g.stroke();

    // Individual carved angular rune glyph accents illuminating sequentially along the frieze
    for (let i = 0; i < FRIEZE_RUNES.length; i++) {
      const rx = FRIEZE_RUNES[i] * W;
      const distWave = Math.abs((FRIEZE_RUNES[i] - 0.07) / 0.29 - wavePos);
      const localSurge = Math.exp(-distWave * distWave * 28);
      const gAlpha = clamp(0.22 + breath * 0.18 + localSurge * 0.56 + boost * 0.35, 0, 0.95);
      const rw = 8.5 * sc;
      const rh = 3.6 * sc;

      g.strokeStyle = localSurge > 0.45
        ? `rgba(255, 224, 255, ${gAlpha.toFixed(3)})`
        : `rgba(220, 124, 255, ${gAlpha.toFixed(3)})`;
      g.lineWidth = (1.35 + localSurge * 0.9) * sc;
      g.beginPath();
      if (i % 2 === 0) {
        g.moveTo(rx - rw, fy - rh * 0.6);
        g.lineTo(rx - rw * 0.25, fy + rh * 0.7);
        g.lineTo(rx + rw * 0.35, fy - rh * 0.7);
        g.lineTo(rx + rw, fy + rh * 0.5);
      } else {
        g.moveTo(rx - rw * 0.85, fy + rh * 0.6);
        g.lineTo(rx, fy - rh * 0.8);
        g.lineTo(rx + rw * 0.85, fy + rh * 0.6);
        g.moveTo(rx - rw * 0.35, fy + rh * 0.15);
        g.lineTo(rx + rw * 0.35, fy + rh * 0.15);
      }
      g.stroke();
    }

    // 2. Left Vertical Rune Column (x ≈ 0.044, y: 0.602..0.732) & Inner Support Column (x ≈ 0.254, y: 0.635..0.718)
    const drawVerticalRunePillar = (nx, nyTop, nyBot, phaseOff) => {
      const px = nx * W;
      const y0 = nyTop * H;
      const y1 = nyBot * H;
      const pPulse = 0.5 + 0.5 * Math.sin(time * 2.1 + phaseOff);
      const pA = clamp(0.18 + pPulse * 0.16 + boost * 0.28, 0, 0.85);

      // Soft vertical amethyst aura
      const vg = g.createLinearGradient(px, y0, px, y1);
      vg.addColorStop(0, `rgba(235, 145, 255, ${pA.toFixed(3)})`);
      vg.addColorStop(0.5, `rgba(196, 82, 255, ${(pA * 1.15).toFixed(3)})`);
      vg.addColorStop(1, `rgba(160, 56, 240, ${(pA * 0.45).toFixed(3)})`);
      g.strokeStyle = vg;
      g.lineWidth = (9.5 + pPulse * 3) * sc;
      g.beginPath();
      g.moveTo(px, y0);
      g.lineTo(px, y1);
      g.stroke();

      // Travelling bright energy bead descending along the carved pillar circuit
      const beadU = (time * 0.32 + phaseOff) % 1;
      const by = lerp(y0, y1, beadU);
      const bAlpha = Math.sin(beadU * Math.PI) * clamp(0.65 + boost * 0.35, 0, 1);
      g.strokeStyle = `rgba(255, 224, 255, ${bAlpha.toFixed(3)})`;
      g.lineWidth = 2.0 * sc;
      g.beginPath();
      g.moveTo(px, Math.max(y0, by - 12 * sc));
      g.lineTo(px, Math.min(y1, by + 12 * sc));
      g.stroke();

      // Subtle violet water-contact shimmer right where the pillar meets the sea
      const rg = g.createRadialGradient(px, y1 + 2 * sc, 1, px, y1 + 2 * sc, 24 * sc);
      rg.addColorStop(0, `rgba(218, 118, 255, ${(pA * 0.72).toFixed(3)})`);
      rg.addColorStop(1, 'rgba(150, 48, 230, 0)');
      g.fillStyle = rg;
      g.beginPath();
      g.ellipse(px, y1 + 2 * sc, 24 * sc, 6.5 * sc, 0, 0, TAU);
      g.fill();
    };

    drawVerticalRunePillar(0.044, 0.604, 0.732, 0.0);
    drawVerticalRunePillar(0.255, 0.636, 0.718, 1.45);

    // 3. Delicate amethyst rim light on pier nose overhang when pillar flares
    if (boost > 0.08) {
      g.strokeStyle = `rgba(255, 198, 255, ${clamp(boost * 0.55, 0, 0.65).toFixed(3)})`;
      g.lineWidth = 1.6 * sc;
      g.beginPath();
      g.moveTo(W * 0.25, H * 0.591);
      g.lineTo(W * 0.362, H * 0.592);
      g.lineTo(W * 0.362, H * 0.630);
      g.stroke();
    }

    g.restore();
  }

  /** Foreground floating arcane diamond-runes, painterly violet ink motes & subtle reality glints. */
  function _drawForegroundWhispers(g, W, H, ctx, sc) {
    // Gentle pointer parallax offset
    const ptr = ctx?.pointer;
    const parX = ptr ? (clamp(ptr.x > 1.5 ? ptr.x / W : ptr.x, 0, 1) - 0.5) * 14 * sc : 0;
    const parY = ptr ? (clamp(ptr.y > 1.5 ? ptr.y / H : ptr.y, 0, 1) - 0.5) * 8 * sc : 0;

    // 1. Painterly violet sumi-e ink motes & drifting curved calligraphy wisps
    g.save();
    g.lineCap = 'round';
    const gazeBoost = gaze.awakenIntensity * 0.22 + feverBlend * 0.25;
    for (let i = 0; i < fgInkMotes.length; i++) {
      const m = fgInkMotes[i];
      const mx = m.x * W - parX * 0.5;
      const my = m.y * H - parY * 0.5;
      const pulse = 0.5 + 0.5 * Math.sin(time * 1.4 + m.phase);
      const alpha = (0.24 + pulse * 0.20 + gazeBoost) * Math.sin(clamp(m.y, 0, 1) * Math.PI);
      if (alpha <= 0.02) continue;

      const len = m.len * sc;
      const sway = Math.sin(time * 1.8 + m.phase) * 0.4;

      g.save();
      g.translate(mx, my);
      g.rotate(sway + m.curl * 0.6);

      // Sumi-e tapered curved ink wisp
      g.strokeStyle = `rgba(34, 14, 72, ${(alpha * 0.85).toFixed(3)})`;
      g.lineWidth = m.thick * sc;
      g.beginPath();
      g.moveTo(-len * 0.5, 0);
      g.quadraticCurveTo(0, -len * 0.28 * m.curl, len * 0.5, len * 0.08);
      g.stroke();

      // Delicate glowing amethyst edge kiss on the ink brushstroke
      g.strokeStyle = `rgba(196, 98, 255, ${(alpha * 0.58).toFixed(3)})`;
      g.lineWidth = Math.max(0.7, m.thick * 0.42 * sc);
      g.beginPath();
      g.moveTo(-len * 0.38, -0.8 * sc);
      g.quadraticCurveTo(0, -len * 0.28 * m.curl - 0.8 * sc, len * 0.42, len * 0.05);
      g.stroke();

      // Tiny companion ink droplet bead
      g.fillStyle = `rgba(42, 16, 88, ${(alpha * 0.78).toFixed(3)})`;
      g.beginPath();
      g.arc(len * 0.68, len * 0.12, Math.max(1.0, m.thick * 0.45 * sc), 0, TAU);
      g.fill();

      g.restore();
    }
    g.restore();

    // 2. Floating arcane diamond-runes drifting gracefully across the foreground
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineJoin = 'round';
    g.lineCap = 'round';
    for (let i = 0; i < fgRunes.length; i++) {
      const r = fgRunes[i];
      const rx = r.x * W - parX * r.depth;
      const ry = r.y * H - parY * r.depth;
      const twinkle = 0.42 + 0.58 * Math.sin(time * 2.1 + r.phase);
      const edgeFade = Math.sin(clamp(r.y, 0, 1) * Math.PI);
      const alpha = twinkle * clamp(edgeFade * 2.5, 0, 1) * (0.48 + feverBlend * 0.24 + pillarFlare * 0.2);
      if (alpha <= 0.025) continue;

      const sz = r.size * sc * (0.75 + r.depth * 0.35);
      const col = r.tint === 0
        ? `rgba(218, 126, 255, ${alpha.toFixed(3)})`
        : r.tint === 1
          ? `rgba(255, 132, 212, ${alpha.toFixed(3)})`
          : `rgba(255, 228, 148, ${alpha.toFixed(3)})`;

      g.save();
      g.translate(rx, ry);
      g.rotate(r.rot);

      // Soft outer halo stroke
      g.strokeStyle = col;
      g.lineWidth = Math.max(1.8, sz * 0.36);
      g.globalAlpha = 0.28;
      _drawArcaneDiamond(g, sz, r.variant);

      // Crisp inner arcane glyph stroke
      g.globalAlpha = 0.92;
      g.lineWidth = Math.max(0.85, sz * 0.14);
      _drawArcaneDiamond(g, sz, r.variant);

      // Tiny incandescent center point
      g.fillStyle = `rgba(255, 250, 232, ${(alpha * 0.9).toFixed(3)})`;
      g.beginPath();
      g.arc(0, 0, Math.max(0.9, sz * 0.14), 0, TAU);
      g.fill();

      g.restore();
    }

    // 3. Rare delicate non-Euclidean hairline reality glints near far corners
    for (let i = 0; i < realityTears.length; i++) {
      const rt = realityTears[i];
      const phase = ((time + rt.offset) % rt.cycle) / rt.cycle;
      if (phase > 0.22) continue; // Only opens briefly ~22% of its cycle
      const env = Math.sin((phase / 0.22) * Math.PI);
      const tx = rt.x * W;
      const ty = rt.y * H;
      const halfL = rt.len * sc * (0.4 + env * 0.6);
      const openW = (2.8 + pillarFlare * 2.2) * sc * env;

      g.save();
      g.translate(tx, ty);
      g.rotate(rt.angle);

      // Magenta-violet fracture glow
      g.fillStyle = `rgba(255, 92, 188, ${(0.34 * env).toFixed(3)})`;
      g.beginPath();
      g.moveTo(-halfL, 0);
      g.quadraticCurveTo(0, -openW * 1.9, halfL, 0);
      g.quadraticCurveTo(0, openW * 1.9, -halfL, 0);
      g.closePath();
      g.fill();

      // White-gold hairline slit core
      g.fillStyle = `rgba(255, 244, 212, ${(0.68 * env).toFixed(3)})`;
      g.beginPath();
      g.moveTo(-halfL * 0.85, 0);
      g.quadraticCurveTo(0, -openW * 0.6, halfL * 0.85, 0);
      g.quadraticCurveTo(0, openW * 0.6, -halfL * 0.85, 0);
      g.closePath();
      g.fill();

      g.restore();
    }

    g.restore();
  }

  /** Ultra-refined, non-intrusive dark-violet cosmic vignette framing only the far corners. */
  function _drawCosmicVignette(g, W, H) {
    const cx = W * 0.5;
    const cy = H * 0.5;
    const innerR = Math.min(W, H) * 0.48;
    const outerR = Math.hypot(cx, cy) * 1.06;
    const intensity = 0.36 + gaze.awakenIntensity * 0.09 + feverBlend * 0.05;

    g.save();
    const vg = g.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
    vg.addColorStop(0, 'rgba(14, 4, 34, 0)');
    vg.addColorStop(0.62, 'rgba(18, 5, 42, 0.05)');
    vg.addColorStop(0.86, `rgba(18, 5, 44, ${(intensity * 0.58).toFixed(3)})`);
    vg.addColorStop(1, `rgba(11, 3, 28, ${intensity.toFixed(3)})`);
    g.fillStyle = vg;
    g.fillRect(0, 0, W, H);
    g.restore();
  }

  // ── Public Renderer Interface ────────────────────────────────────────────

  function drawBack(g, W, H, ctx = {}) {
    if (!(W > 0 && H > 0)) return;
    lastW = W;
    lastH = H;
    const sc = clamp(Math.min(W / 960, H / 540), 0.55, 1.8);

    _drawSkyDomeAndPillar(g, W, H, sc);
    _drawSkyRibbonEnergy(g, W, H, sc);
    _drawInvertedGravitySky(g, W, H, sc);
    _drawAbyssalMirrorSea(g, W, H, ctx, sc);
  }

  function drawFront(g, W, H, ctx = {}) {
    if (!(W > 0 && H > 0)) return;
    lastW = W;
    lastH = H;
    const sc = clamp(Math.min(W / 960, H / 540), 0.55, 1.8);

    _drawAltarRunePulse(g, W, H, sc);
    _drawForegroundWhispers(g, W, H, ctx, sc);
    _drawCosmicVignette(g, W, H);
  }

  function onSplash(x, y, tier = 1, vfx) {
    const t = Math.max(1, Number(tier) || 1);
    const nx = x > 1.5 ? x / Math.max(1, lastW) : x;
    const ny = y > 1.5 ? y / Math.max(1, lastH) : y;
    const px = nx * lastW;
    const py = ny * lastH;

    // 1. Local warped crimson-violet reality-fracture ripple on the mirror sea
    _pushLocalRipple({
      kind: 'fracture',
      x: nx,
      y: Math.max(WATER_Y + 0.01, ny),
      rx: 46 + t * 14,
      ry: 14 + t * 4.5,
      t: 0,
      dur: 0.92 + t * 0.1,
      seed: Math.random() * 100,
    });

    // Subtle resonance pulse on left obsidian pier runes
    altarPulseBoost = Math.min(1, altarPulseBoost + 0.22 + t * 0.08);

    // Subtle glance from the submerged Eldritch Eye (wakes early on big tier >= 3 splashes!)
    if (t >= 3) {
      _wakeEldritchGaze(4.4, nx, ny, 0.78);
    } else if (gaze.state === 'gazing' || gaze.state === 'awakening') {
      gaze.overrideX = nx;
      gaze.overrideY = ny;
      gaze.overrideTimer = Math.max(gaze.overrideTimer, 1.8);
    }

    // 2. StageVFXEngine anime splash ripples, rising arcane rune sparks & abyssal ink droplets
    if (vfx) {
      vfx.spawnRipple?.(px, py, {
        rx: 48 + t * 14,
        ry: 16 + t * 4.5,
        dur: 0.92 + t * 0.08,
        color: '#ff90c8',
        accent: '#c44dff',
        lw: 2.5 + t * 0.25,
        doubleRing: true,
      });

      vfx.spawnParticles?.(px, py - 4, {
        count: 5 + t * 3,
        kind: 'rune',
        color: '#e690ff',
        accent: '#ff4fa8',
        speed: 92 + t * 22,
        spread: Math.PI * 0.95,
        dir: -Math.PI * 0.5,
        grav: -68,
        size: 5.0 + t * 0.4,
        life: 0.95,
      });

      vfx.spawnParticles?.(px, py, {
        count: 5 + t * 2,
        kind: 'ink',
        color: '#210a44',
        accent: '#c44dff',
        speed: 148 + t * 24,
        spread: Math.PI * 1.15,
        dir: -Math.PI * 0.5,
        grav: 380,
        size: 4.5 + t * 0.35,
        life: 0.72,
      });

      vfx.spawnParticles?.(px, py - 2, {
        count: 4 + t * 2,
        kind: 'spark',
        color: '#ffeaad',
        accent: '#ff3878',
        speed: 180 + t * 20,
        spread: Math.PI * 1.05,
        dir: -Math.PI * 0.5,
        grav: 110,
        size: 3.6,
        life: 0.48,
      });
    }
  }

  function onCatch(catchObj, x, y, vfx) {
    const tier = catchObj?.species?.tier ?? catchObj?.tier ?? 1;
    const nx = x > 1.5 ? x / Math.max(1, lastW) : x;
    const ny = y > 1.5 ? y / Math.max(1, lastH) : y;
    const px = nx * lastW;
    const py = ny * lastH;

    // Altar pier runes always answer a catch with a luminous amethyst breath
    altarPulseBoost = Math.min(1, altarPulseBoost + 0.35 + tier * 0.14);

    // Epic+ catch (tier >= 3): flare the central golden-magenta rift pillar & wake the Eldritch Gaze!
    if (tier >= 3) {
      pillarFlare = Math.max(pillarFlare, tier >= 4 ? 1.0 : 0.76);
      riftArcTimer = Math.max(riftArcTimer, 0.36);
      riftArcSeed = Math.floor(Math.random() * 997) + 1;

      _wakeEldritchGaze(tier >= 4 ? 5.6 : 4.2, nx, ny, tier >= 4 ? 1.0 : 0.82);

      // Dramatic arcane seal ripple right at catch surface
      _pushLocalRipple({
        kind: 'runeRing',
        x: nx,
        y: Math.max(WATER_Y + 0.015, ny),
        rx: 76 + tier * 16,
        ry: 24 + tier * 5,
        t: 0,
        dur: 1.35,
        seed: Math.random() * TAU,
      });

      if (vfx) {
        vfx.spawnParticles?.(px, py - 10, {
          count: 8 + tier * 3,
          kind: 'rune',
          color: tier >= 4 ? '#ffe48f' : '#e694ff',
          accent: '#ff499e',
          speed: 135 + tier * 25,
          spread: Math.PI * 1.25,
          dir: -Math.PI * 0.5,
          grav: -78,
          size: 5.8 + tier * 0.4,
          life: 1.15,
        });

        vfx.spawnParticles?.(px, py, {
          count: 7 + tier * 2,
          kind: 'ink',
          color: '#1b073a',
          accent: '#c44dff',
          speed: 190 + tier * 22,
          spread: Math.PI * 1.3,
          dir: -Math.PI * 0.5,
          grav: 360,
          size: 5.4,
          life: 0.82,
        });

        vfx.spawnKira?.(px, py - 20, {
          count: 4 + tier,
          radius: 11 + tier * 1.5,
          color: '#fff4c2',
          accent: '#c44dff',
          spread: 44,
          life: 0.72,
        });

        // Legendary / Mythic catch: dimensional rift lightning arcs from the central pillar into the catch!
        if (tier >= 4) {
          vfx.spawnLightning?.(lastW * PILLAR_X, lastH * 0.14, px, py, {
            color: '#e266ff',
            coreColor: '#fff9de',
            branches: 2,
            width: 3.2,
            dur: 0.44,
            depth: 3,
            jagged: 0.22,
            splashAtEnd: false,
          });
        }
      }
    }
  }

  function onPointerClick(nx, ny, W, H, vfx) {
    if (W > 0) lastW = W;
    if (H > 0) lastH = H;
    const px = nx * lastW;
    const py = ny * lastH;

    // 1. Clicking the left obsidian rune altar pier sends a violet surge along its carved glyphs
    if (_isInsidePier(nx, ny)) {
      altarPulseBoost = 1.0;
      if (vfx) {
        vfx.spawnParticles?.(px, py, {
          count: 6,
          kind: 'rune',
          color: '#e496ff',
          accent: '#ff6ec8',
          speed: 62,
          spread: Math.PI * 0.9,
          dir: -Math.PI * 0.5,
          grav: -58,
          size: 4.4,
          life: 0.8,
        });
      }
      return;
    }

    // 2. Clicking the rift sea sends out an arcane concentric rune-ring ripple + swirling violet sparks
    if (ny >= WATER_Y - 0.015) {
      _pushLocalRipple({
        kind: 'runeRing',
        x: nx,
        y: Math.max(WATER_Y + 0.008, ny),
        rx: 64,
        ry: 20,
        t: 0,
        dur: 1.15,
        seed: Math.random() * TAU,
      });

      // Clicking near the submerged Eldritch Eye stirs it awake or snaps its slit pupil toward the click!
      const distEye = Math.hypot((nx - EYE_CX) * 1.4, (ny - EYE_CY) * 2.2);
      if (distEye < 0.26) {
        _wakeEldritchGaze(4.4, nx, ny, 0.85);
      } else if (gaze.state === 'gazing' || gaze.state === 'awakening') {
        gaze.overrideX = nx;
        gaze.overrideY = ny;
        gaze.overrideTimer = Math.max(gaze.overrideTimer, 2.4);
        gaze.pupilDilate = Math.max(gaze.pupilDilate, 0.55);
      }

      if (vfx) {
        vfx.spawnRipple?.(px, py, {
          rx: 58,
          ry: 19,
          dur: 1.02,
          color: '#ffe8ad',
          accent: '#c44dff',
          lw: 2.3,
          doubleRing: true,
        });

        vfx.spawnParticles?.(px, py, {
          count: 9,
          kind: 'spark',
          color: '#f2b0ff',
          accent: '#c44dff',
          speed: 142,
          spread: TAU,
          dir: -Math.PI * 0.5,
          grav: -36,
          size: 3.8,
          life: 0.62,
        });

        vfx.spawnParticles?.(px, py - 4, {
          count: 4,
          kind: 'rune',
          color: '#ffdf88',
          accent: '#c44dff',
          speed: 68,
          spread: Math.PI * 0.85,
          dir: -Math.PI * 0.5,
          grav: -55,
          size: 4.5,
          life: 0.88,
        });

        vfx.spawnKira?.(px, py - 6, {
          count: 2,
          radius: 9,
          color: '#fff5c8',
          accent: '#d866ff',
          spread: 20,
          life: 0.48,
        });
      }
      return;
    }

    // 3. Clicking near the stained-glass dome / golden sky pillar makes the rift shimmer responsively
    if (Math.hypot(nx - DOME_CX, ny - 0.18) < 0.20) {
      pillarFlare = Math.max(pillarFlare, 0.55);
      riftArcTimer = Math.max(riftArcTimer, 0.22);
      riftArcSeed = Math.floor(Math.random() * 997) + 1;
      if (vfx) {
        vfx.spawnKira?.(px, py, {
          count: 4,
          radius: 10,
          color: '#fff4c2',
          accent: '#ff66c4',
          spread: 28,
          life: 0.58,
        });
      }
    }
  }

  return {
    id: 'spot6',
    dockX: DOCK_X,
    dockY: DOCK_Y,
    waterY: WATER_Y,
    splashPalette: { color: '#c44dff', foamColor: '#ff90c8' },
    update,
    drawBack,
    drawFront,
    onSplash,
    onCatch,
    onPointerClick,
  };
}

export default createSpotRenderer;
