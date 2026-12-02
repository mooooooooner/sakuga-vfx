// Spot 2: 珊瑚碧湾 (Turquoise Coral Bay)
// High-craft Makoto Shinkai / tropical anime Canvas 2D living environment renderer.
// Anchored pixel-accurately to `assets/scenes/spot2_coral.webp` (1280x853 cover fit):
//   - Sunlit tropical god-rays & top-right high-key anime lens shimmer
//   - Soaring distant white seagulls wheeling across the cumulus sky above the palm island
//   - Organic horizon sun-glint band & twinkling 4-point diamond sea-sparkles
//   - Perspective-foreshortened turquoise water caustics & pulsing pink/cyan coral bioluminescence
//   - Two startle-reactive reef fish schools (clownfish-orange & electric-blue) weaving through the lagoon
//   - Rhythmic lapping white foam arcs washing softly around the left wooden pier pilings
//   - Warm golden breeze-swaying glint & halo on the hanging wooden pier lantern + drifting sea-spray motes

import {
  TAU,
  clamp,
  lerp,
  easeOutCubic,
  hash2,
  drawGodRays,
  drawWaterCaustics,
  drawAnimeRipple,
} from '../vfxEngine.js';

// Native dimensions of assets/scenes/spot2_coral.webp (matches StageCanvas cover-fit math)
const SCENE_W = 1280;
const SCENE_H = 853;

// Artwork-anchored normalized coordinates (in 1280x853 scene space)
const LANTERN_HOOK_SCENE = { x: 0.104, y: 0.316 };
const LANTERN_CORE_SCENE = { x: 0.104, y: 0.396 }; // Maps to canvas (0.104, 0.377) at 16:9

// Exact wooden pier pilings meeting the turquoise waterline (left -> right)
const PIER_PILINGS = [
  { x: 0.070, y: 0.876, rx: 0.044, phase: 0.0, scale: 1.28 },
  { x: 0.184, y: 0.806, rx: 0.032, phase: 1.65, scale: 1.00 },
  { x: 0.226, y: 0.752, rx: 0.022, phase: 3.25, scale: 0.76 },
  { x: 0.294, y: 0.768, rx: 0.028, phase: 4.70, scale: 0.90 },
];

// Single non-self-intersecting silhouette of pier deck + timber pilings (for clean evenodd water clip)
const PIER_MASK_POLY = [
  [0.000, 0.588],
  [0.359, 0.592],
  [0.359, 0.615],
  [0.336, 0.640],
  [0.312, 0.646],
  [0.310, 0.768],
  [0.278, 0.768],
  [0.278, 0.654],
  [0.238, 0.664],
  [0.237, 0.752],
  [0.214, 0.752],
  [0.214, 0.669],
  [0.203, 0.672],
  [0.202, 0.806],
  [0.160, 0.806],
  [0.160, 0.682],
  [0.102, 0.696],
  [0.101, 0.876],
  [0.036, 0.876],
  [0.036, 0.712],
  [0.000, 0.720],
];

// Submerged pastel-pink / violet / aqua coral clusters painted in spot2_coral.webp
const CORAL_BEDS = [
  { x: 0.295, y: 0.838, rx: 0.068, ry: 0.030, hue: 'pink', phase: 0.3 },
  { x: 0.404, y: 0.822, rx: 0.064, ry: 0.028, hue: 'pink', phase: 1.8 },
  { x: 0.478, y: 0.790, rx: 0.060, ry: 0.024, hue: 'cyan', phase: 3.1 },
  { x: 0.712, y: 0.858, rx: 0.110, ry: 0.044, hue: 'pink', phase: 0.9 },
  { x: 0.788, y: 0.800, rx: 0.070, ry: 0.026, hue: 'cyan', phase: 2.5 },
  { x: 0.935, y: 0.840, rx: 0.088, ry: 0.038, hue: 'pink', phase: 4.4 },
];

// Soft organic bait glow hues (used only as feathered underwater caustic blooms, never flat rects)
const BAIT_GLOW_MAP = {
  bait_giant: 'rgba(255, 196, 108, 0.14)',
  bait_chest: 'rgba(255, 228, 118, 0.15)',
  bait_mutant: 'rgba(222, 138, 255, 0.14)',
  bait_turbo: 'rgba(255, 138, 200, 0.14)',
};

const MAX_LOCAL_RIPPLES = 14;
const MAX_SPARK_BURSTS = 24;

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Maps normalized 1280x853 background artwork coords into stage canvas pixels (exact cover-fit match). */
function getSceneTransform(W, H) {
  const sc = Math.max(W / SCENE_W, H / SCENE_H);
  const dw = SCENE_W * sc;
  const dh = SCENE_H * sc;
  const dx = (W - dw) * 0.5;
  const dy = (H - dh) * 0.5;
  return { sc, dw, dh, dx, dy };
}

/** Draws a crisp Makoto Shinkai 4-point pinched diamond sparkle. */
function drawDiamondSparkle(g, x, y, r, rot, coreColor, haloColor, alpha) {
  if (r <= 0.4 || alpha <= 0.01) return;
  const q = r * 0.18;
  g.save();
  g.translate(x, y);
  g.rotate(rot);

  // Soft additive halo
  if (haloColor) {
    const rg = g.createRadialGradient(0, 0, 0, 0, 0, r * 1.45);
    rg.addColorStop(0, haloColor);
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.globalAlpha = alpha * 0.55;
    g.fillStyle = rg;
    g.beginPath();
    g.arc(0, 0, r * 1.45, 0, TAU);
    g.fill();
  }

  // Elongated horizontal-leaning anime sea diamond star
  g.globalAlpha = alpha;
  g.fillStyle = coreColor;
  g.beginPath();
  g.moveTo(0, -r * 0.92);
  g.quadraticCurveTo(q * 0.85, -q * 0.85, r * 1.25, 0);
  g.quadraticCurveTo(q * 0.85, q * 0.85, 0, r * 0.92);
  g.quadraticCurveTo(-q * 0.85, q * 0.85, -r * 1.25, 0);
  g.quadraticCurveTo(-q * 0.85, -q * 0.85, 0, -r * 0.92);
  g.closePath();
  g.fill();
  g.restore();
}

export function createSpotRenderer() {
  let time = 0;
  let lastW = 960;
  let lastH = 540;

  // Atmospheric reactive states
  let prismPulse = 0;        // Celebratory prism & bioluminescence surge on rare+ catch
  let lanternImpulse = 0;    // Breeze/click swing impulse on the hanging wooden pier lantern
  let lanternVel = 0;
  let lanternAngle = 0;

  // Bounded spot-local reactive pools
  const localRipples = [];
  const prismMotes = [];

  // ── 1. Distant Tropical Seagulls (4 graceful wheeling birds across sky & cumulus clouds) ──
  const seagulls = [
    { cx: 0.58, cy: 0.21, rx: 0.18, ry: 0.055, fx: 0.13, fy: 0.21, phase: 0.4, scale: 0.92, flapRate: 4.8, glideMod: 0.22 },
    { cx: 0.72, cy: 0.16, rx: 0.15, ry: 0.045, fx: 0.16, fy: 0.11, phase: 2.3, scale: 0.74, flapRate: 5.4, glideMod: 0.28 },
    { cx: 0.49, cy: 0.28, rx: 0.13, ry: 0.040, fx: 0.11, fy: 0.19, phase: 4.1, scale: 0.62, flapRate: 5.9, glideMod: 0.31 },
    { cx: 0.82, cy: 0.26, rx: 0.11, ry: 0.036, fx: 0.14, fy: 0.24, phase: 5.5, scale: 0.80, flapRate: 5.1, glideMod: 0.25 },
  ];

  // ── 2. Horizon Sun-Glint Sparkles & Wave Crests (pre-seeded deterministic arrays) ──
  const horizonSparkles = Array.from({ length: 34 }, (_, i) => {
    const h0 = hash2(i * 11.7, 3.1);
    const h1 = hash2(i * 5.3, 17.9);
    const h2 = hash2(i * 19.1, 7.3);
    // Concentrate sparkling diamonds across open sunlit bay (x: 0.36..0.97, y: 0.578..0.665)
    const bandT = h1 * h1; // denser right below horizon, sparser down into mid-bay
    return {
      x: 0.365 + h0 * 0.605,
      y: 0.579 + bandT * 0.115,
      size: 2.8 + (1 - bandT * 0.35) * (2.6 + h2 * 4.4),
      speed: 1.65 + h2 * 2.55,
      phase: h0 * TAU + h1 * 9.0,
      drift: (h2 - 0.3) * 0.008,
      warm: h2 > 0.38,
    };
  });

  const horizonCrests = Array.from({ length: 26 }, (_, i) => {
    const h0 = hash2(i * 7.9, 13.7);
    const h1 = hash2(i * 14.3, 2.9);
    const h2 = hash2(i * 3.1, 23.1);
    const bandT = Math.pow(h1, 1.35);
    return {
      x: 0.36 + h0 * 0.62,
      y: 0.578 + bandT * 0.072,
      len: (0.016 + h2 * 0.036) * (0.48 + bandT * 1.1),
      speed: (0.006 + bandT * 0.014) * (i % 2 === 0 ? 1 : -0.72),
      phase: h0 * TAU * 2,
      thick: 1.0 + bandT * 1.4,
    };
  });

  // ── 3. Two Animated Reef Fish Schools (Clownfish-orange & Electric-blue) ──
  function makeSchool(cfg) {
    const fish = Array.from({ length: cfg.count }, (_, i) => {
      const h0 = hash2(cfg.seed + i * 7.1, 4.3);
      const h1 = hash2(cfg.seed + i * 13.3, 9.7);
      const ox = (h0 - 0.5) * cfg.spreadX;
      const oy = (h1 - 0.5) * cfg.spreadY;
      return {
        x: cfg.cx + ox,
        y: cfg.cy + oy,
        vx: 0.02,
        vy: 0,
        ox,
        oy,
        svx: 0, // startle burst velocity X (normalized/sec)
        svy: 0, // startle burst velocity Y
        panic: 0,
        len: cfg.minLen + hash2(cfg.seed + i, 21.7) * (cfg.maxLen - cfg.minLen),
        phase: i * 1.37 + h0 * TAU,
        heading: 0,
      };
    });
    return { ...cfg, t: cfg.phaseOffset, fish };
  }

  const schools = [
    makeSchool({
      id: 'clownfish',
      seed: 101,
      count: 7,
      cx: 0.54,
      cy: 0.815,
      ampX: 0.165,
      ampY: 0.052,
      freqX: 0.34,
      freqY: 0.68,
      phaseOffset: 0.6,
      spreadX: 0.062,
      spreadY: 0.034,
      minLen: 6.2,
      maxLen: 9.2,
      bodyColor: '#ff7a29',
      accentColor: '#ff4219',
      highlightColor: '#fff5e0',
      hasStripe: true,
    }),
    makeSchool({
      id: 'blueDarts',
      seed: 211,
      count: 9,
      cx: 0.71,
      cy: 0.775,
      ampX: 0.185,
      ampY: 0.058,
      freqX: -0.29,
      freqY: 0.58,
      phaseOffset: 2.9,
      spreadX: 0.076,
      spreadY: 0.038,
      minLen: 5.4,
      maxLen: 8.4,
      bodyColor: '#1ad4ff',
      accentColor: '#1978ff',
      highlightColor: '#dcfcff',
      hasStripe: false,
    }),
  ];

  // ── 4. Wind-Carried Sunlit Sea-Spray Mist Motes (drawFront) ──
  const sprayMotes = Array.from({ length: 24 }, (_, i) => {
    const h0 = hash2(i * 8.3, 5.1);
    const h1 = hash2(i * 15.7, 12.3);
    const h2 = hash2(i * 4.9, 19.7);
    return {
      x: h0,
      y: 0.24 + h1 * 0.72,
      vx: 0.022 + h2 * 0.034,     // Gentle onshore trade breeze across bay
      vy: -(0.005 + h0 * 0.011),  // Buoyant sunlit salt-spray lift
      size: 1.8 + h2 * 3.8,
      phase: h1 * TAU * 3,
      twinkle: h2 > 0.52,
      warm: h0 > 0.65,
    };
  });

  // ── Helper: Safely resolve pixel & normalized coords whether caller sends px or [0..1] ──
  function resolveCoords(x, y, W = lastW, H = lastH) {
    const isNorm = x >= -0.05 && x <= 1.05 && y >= -0.05 && y <= 1.05;
    const px = isNorm ? x * W : x;
    const py = isNorm ? y * H : y;
    const nx = isNorm ? x : x / Math.max(1, W);
    const ny = isNorm ? y : y / Math.max(1, H);
    return { px, py, nx, ny };
  }

  function pushLocalRipple(nx, ny, maxRx, dur, accent = '#43d5ff') {
    if (localRipples.length >= MAX_LOCAL_RIPPLES) localRipples.shift();
    localRipples.push({ nx, ny, maxRx, dur, t: 0, accent });
  }

  function pushPrismMote(nx, ny, vx, vy, size, color, life) {
    if (prismMotes.length >= MAX_SPARK_BURSTS) prismMotes.shift();
    prismMotes.push({ nx, ny, vx, vy, size, color, t: 0, life, rot: Math.random() * TAU });
  }

  function startleFishAt(nx, ny, strength = 1.0, radius = 0.38) {
    for (let s = 0; s < schools.length; s++) {
      const sch = schools[s];
      for (let i = 0; i < sch.fish.length; i++) {
        const f = sch.fish[i];
        const dx = f.x - nx;
        const dy = (f.y - ny) * 1.45; // Perspective aspect adjustment
        const dist = Math.hypot(dx, dy);
        if (dist < radius) {
          const falloff = 1 - dist / radius;
          const inv = dist > 0.002 ? 1 / dist : 1;
          const jitter = (hash2(time * 17 + i, s * 11) - 0.5) * 0.45;
          const dirAng = Math.atan2(dy * inv, dx * inv) + jitter;
          const burst = (0.16 + falloff * 0.34) * strength;
          f.svx += Math.cos(dirAng) * burst;
          f.svy += Math.sin(dirAng) * burst * 0.58;
          f.panic = Math.max(f.panic, clamp(0.45 + falloff * 0.75 * strength, 0, 1));
        }
      }
    }
  }

  // ── Clip helper: Ocean surface region excluding wooden pier planks & pilings ──
  function clipOceanWater(g, W, H, tf) {
    const sx = (ix) => tf.dx + ix * tf.dw;
    const sy = (iy) => tf.dy + iy * tf.dh;

    g.beginPath();
    // Outer ocean polygon hugging the true horizon & distant palm-island beach shore
    g.moveTo(0, sy(0.564));
    g.lineTo(sx(0.562), sy(0.565));
    g.lineTo(sx(0.640), sy(0.574));
    g.lineTo(sx(0.915), sy(0.574));
    g.lineTo(W, sy(0.580));
    g.lineTo(W, H);
    g.lineTo(0, H);
    g.closePath();

    // Inner exclusion cutout: solid wooden pier deck + vertical pilings down to their waterlines
    g.moveTo(sx(PIER_MASK_POLY[0][0]), sy(PIER_MASK_POLY[0][1]));
    for (let i = 1; i < PIER_MASK_POLY.length; i++) {
      g.lineTo(sx(PIER_MASK_POLY[i][0]), sy(PIER_MASK_POLY[i][1]));
    }
    g.closePath();
    g.clip('evenodd');
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  DRAWING PASSES (Back Layer)
  // ═══════════════════════════════════════════════════════════════════════════

  function drawSunGodRays(g, W, H, feverBoost) {
    const rayAlpha = (0.072 + prismPulse * 0.032 + feverBoost * 0.028);

    // 1. Subtle studio god-ray pass from vfxEngine angling down-left from upper-right sky
    drawGodRays(g, W, H, {
      count: 5,
      angle: -0.34,
      color: `rgba(255, 251, 224, ${rayAlpha.toFixed(3)})`,
      time,
      originY: -H * 0.06,
      maxWidth: W * 0.115,
    });

    // 2. Three silky cross-feathered Makoto Shinkai volumetric sunlight beams (zero hard edges!)
    g.save();
    g.globalCompositeOperation = 'lighter';
    const rayConfigs = [
      { topX: 0.78, width: 0.17, rot: 0.34, alpha: 0.085, phase: 0.2 },
      { topX: 0.91, width: 0.21, rot: 0.39, alpha: 0.095, phase: 1.9 },
      { topX: 0.62, width: 0.13, rot: 0.29, alpha: 0.055, phase: 3.6 },
    ];
    const shaftLen = H * 1.18;

    for (let i = 0; i < rayConfigs.length; i++) {
      const rc = rayConfigs[i];
      const sway = Math.sin(time * 0.42 + rc.phase) * W * 0.018;
      const pulse = 0.76 + 0.24 * Math.sin(time * 0.68 + rc.phase * 1.3);
      const wHalf = W * rc.width * 0.5;
      const a = rc.alpha * pulse * (1 + prismPulse * 0.4 + feverBoost * 0.32);

      g.save();
      g.translate(W * rc.topX + sway, -H * 0.06);
      g.rotate(rc.rot);

      // Transverse soft-feathered beam profile so left/right edges dissolve smoothly into the sky
      const grad = g.createLinearGradient(-wHalf, 0, wHalf, 0);
      grad.addColorStop(0.0, 'rgba(255, 252, 232, 0)');
      grad.addColorStop(0.28, `rgba(255, 250, 222, ${(a * 0.55).toFixed(4)})`);
      grad.addColorStop(0.5, `rgba(255, 254, 240, ${a.toFixed(4)})`);
      grad.addColorStop(0.72, `rgba(220, 252, 255, ${(a * 0.52).toFixed(4)})`);
      grad.addColorStop(1.0, 'rgba(220, 252, 255, 0)');

      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(-wHalf * 0.55, 0);
      g.lineTo(wHalf * 0.55, 0);
      g.lineTo(wHalf * 1.38, shaftLen);
      g.lineTo(-wHalf * 1.38, shaftLen);
      g.closePath();
      g.fill();
      g.restore();
    }
    g.restore();
  }

  function drawSeagulls(g, W, H) {
    const scaleUnit = Math.min(W, H) / 540;
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';

    for (let i = 0; i < seagulls.length; i++) {
      const b = seagulls[i];
      const u = time + b.phase * 3.1;
      const bx = (b.cx + Math.sin(u * b.fx) * b.rx + Math.cos(u * b.fx * 0.52) * b.rx * 0.25) * W;
      const by = (b.cy + Math.sin(u * b.fy + 1.1) * b.ry) * H;

      // Velocity tangent for natural bank tilt
      const vx = Math.cos(u * b.fx) * b.fx * b.rx * W;
      const vy = Math.cos(u * b.fy + 1.1) * b.fy * b.ry * H;
      const bank = clamp(vy / (Math.abs(vx) + 40) * 0.45 + Math.sin(u * b.fx) * 0.14, -0.32, 0.32);

      // Authentic gull rhythm: 3–4 smooth wingbeats interspersed with outstretched thermal glides
      const glideCycle = Math.sin(time * b.glideMod * TAU + b.phase);
      const isGliding = glideCycle > 0.36;
      const flapAmp = isGliding ? 0.16 : 1.0;
      const flap = Math.sin(time * b.flapRate + b.phase * 2.2) * flapAmp;

      const s = b.scale * scaleUnit * 9.5;
      const span = s * (1.28 - Math.abs(flap) * 0.16);
      const elbowY = -s * (0.28 + flap * 0.38);
      const tipY = -s * (0.06 + flap * 0.72);
      const wingThick = Math.max(1.3, s * 0.22);

      g.save();
      g.translate(bx, by);
      g.rotate(bank);

      // Subtle cool sky-blue underwing shadow for crisp legibility over bright cumulus clouds
      g.strokeStyle = 'rgba(72, 128, 194, 0.78)';
      g.lineWidth = wingThick * 1.15;
      g.beginPath();
      g.moveTo(-span, tipY + 0.9);
      g.quadraticCurveTo(-span * 0.48, elbowY + 0.9, 0, 0.8);
      g.quadraticCurveTo(span * 0.48, elbowY + 0.9, span, tipY + 0.9);
      g.stroke();

      // Sunlit creamy-white anime seagull silhouette
      g.fillStyle = '#fffef8';
      g.beginPath();
      // Upper wing profile
      g.moveTo(-span, tipY);
      g.quadraticCurveTo(-span * 0.52, elbowY - wingThick * 0.55, 0, -wingThick * 0.42);
      g.quadraticCurveTo(span * 0.52, elbowY - wingThick * 0.55, span, tipY);
      // Lower tapered wing trailing edge
      g.quadraticCurveTo(span * 0.48, elbowY + wingThick * 0.55, 0, wingThick * 0.62);
      g.quadraticCurveTo(-span * 0.48, elbowY + wingThick * 0.55, -span, tipY);
      g.closePath();
      g.fill();

      // Tiny dark coastal gull primary wingtips
      g.strokeStyle = 'rgba(42, 78, 132, 0.68)';
      g.lineWidth = Math.max(0.8, wingThick * 0.52);
      g.beginPath();
      g.moveTo(-span * 0.82, lerp(elbowY, tipY, 0.65));
      g.lineTo(-span, tipY);
      g.moveTo(span * 0.82, lerp(elbowY, tipY, 0.65));
      g.lineTo(span, tipY);
      g.stroke();

      g.restore();
    }
    g.restore();
  }

  function drawHorizonSunGlint(g, W, H, tf, feverBoost) {
    const sy = (iy) => tf.dy + iy * tf.dh;
    const horizonY = sy(0.568);
    const bandH = Math.max(24, H * 0.075);

    g.save();
    g.globalCompositeOperation = 'lighter';

    // 1. Feathered elliptical ocean solar sheen across the open sunlit horizon (never a flat rect!)
    const sheenX = W * 0.69;
    const sheenY = horizonY + bandH * 0.34;
    const sheenRx = W * 0.36;
    const sheenRy = bandH * 0.82;
    g.save();
    g.translate(sheenX, sheenY);
    g.scale(1, sheenRy / Math.max(1, sheenRx));
    const sheenGrad = g.createRadialGradient(0, 0, sheenRx * 0.05, 0, 0, sheenRx);
    const sheenA = 0.14 + prismPulse * 0.06 + feverBoost * 0.05;
    sheenGrad.addColorStop(0, `rgba(255, 254, 232, ${sheenA.toFixed(3)})`);
    sheenGrad.addColorStop(0.45, `rgba(145, 244, 255, ${(sheenA * 0.55).toFixed(3)})`);
    sheenGrad.addColorStop(1, 'rgba(145, 244, 255, 0)');
    g.fillStyle = sheenGrad;
    g.beginPath();
    g.arc(0, 0, sheenRx, 0, TAU);
    g.fill();
    g.restore();

    // 2. Organic curved shimmering horizon wave crests (tapered anime lens ribbons)
    for (let i = 0; i < horizonCrests.length; i++) {
      const c = horizonCrests[i];
      const spanW = 0.64;
      const rawX = ((c.x - 0.36) + time * c.speed) % spanW;
      const cx = (0.36 + (rawX < 0 ? rawX + spanW : rawX)) * W;
      const cy = c.y * H + Math.sin(time * 2.3 + c.phase) * 1.4;
      const halfL = c.len * W * 0.5;
      const pulse = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(time * 2.8 + c.phase), 2);
      const edgeFade = smoothstep(0.36, 0.43, cx / W) * (1 - smoothstep(0.93, 0.99, cx / W));
      const a = pulse * edgeFade * (0.44 + feverBoost * 0.18 + prismPulse * 0.15);
      if (a <= 0.02) continue;

      g.fillStyle = i % 3 === 0 ? '#fffbe2' : '#d8fbff';
      g.globalAlpha = a;
      g.beginPath();
      g.moveTo(cx - halfL, cy);
      g.quadraticCurveTo(cx, cy - c.thick * 0.95, cx + halfL, cy);
      g.quadraticCurveTo(cx, cy + c.thick * 0.72, cx - halfL, cy);
      g.closePath();
      g.fill();
    }

    // 3. Twinkling 4-point diamond sea-sparkles dancing across the sunlit horizon waves
    g.globalAlpha = 1;
    const sparkleScale = clamp(W / 960, 0.72, 1.35);
    const glintSpan = 0.605;
    for (let i = 0; i < horizonSparkles.length; i++) {
      const sp = horizonSparkles[i];
      const rawNx = ((sp.x - 0.365) + time * sp.drift) % glintSpan;
      const nx = 0.365 + (rawNx < 0 ? rawNx + glintSpan : rawNx) + Math.sin(time * 1.4 + sp.phase) * 0.006;
      const edgeFade = smoothstep(0.365, 0.405, nx) * (1 - smoothstep(0.935, 0.975, nx));
      const sx = nx * W;
      const syPos = sp.y * H + Math.cos(time * 2.4 + sp.phase) * 1.5;

      // Sharp anime twinkle curve: brief dazzling flash followed by calm water
      const sVal = Math.sin(time * sp.speed * (1 + feverBoost * 0.28) + sp.phase);
      const twinkle = Math.pow(Math.max(0, sVal), 4.2);
      const boost = prismPulse * 0.22 * (0.5 + 0.5 * Math.sin(time * 8 + i));
      const intensity = clamp(twinkle + boost, 0, 1) * edgeFade;
      if (intensity < 0.06) continue;

      const r = sp.size * sparkleScale * (0.55 + intensity * 0.75);
      const core = sp.warm ? '#ffffff' : '#eaffff';
      const halo = sp.warm ? 'rgba(255, 246, 195, 0.78)' : 'rgba(90, 236, 255, 0.75)';
      drawDiamondSparkle(g, sx, syPos, r, Math.sin(time * 1.2 + i) * 0.15, core, halo, intensity * 0.92);
    }

    g.restore();
  }

  function drawLagoonCausticsAndCoral(g, W, H, tf, activeBaits, feverBoost) {
    const lagoonTop = H * 0.648;
    const lagoonH = Math.max(20, H - lagoonTop);

    // 1. Studio water caustics primitive layered gently over foreground coral beds
    g.save();
    g.globalCompositeOperation = 'lighter';
    drawWaterCaustics(g, 0, lagoonTop, W, lagoonH, {
      time: time * (1 + feverBoost * 0.15),
      color: `rgba(186, 254, 255, ${(0.20 + prismPulse * 0.06 + feverBoost * 0.04).toFixed(3)})`,
      scale: clamp(W / 960, 0.75, 1.3),
      rows: 7,
      shimmer: 1.05,
    });

    // 2. Custom perspective-foreshortened interconnected turquoise caustic net ripples
    //    Harmonizes organically with the bright aqua Voronoi floor caustics in spot2_coral.webp
    const netRows = 5;
    g.lineCap = 'round';
    for (let r = 0; r < netRows; r++) {
      const tNorm = (r + 0.5) / netRows;
      const depth = tNorm * tNorm;
      const ry = H * (0.68 + depth * 0.295);
      const cellW = W * (0.058 + depth * 0.088);
      const cellH = H * (0.011 + depth * 0.024);
      const cols = Math.ceil(W / cellW) + 2;
      const driftX = (time * (12 + depth * 18) * (r % 2 === 0 ? 1 : -0.75)) % cellW;
      const rowFade = smoothstep(0.66, 0.75, ry / H);

      g.strokeStyle = r % 2 === 0 ? '#b8ffff' : '#6af0ff';
      g.lineWidth = (1.1 + depth * 1.8) * clamp(W / 960, 0.8, 1.25);

      for (let c = -1; c < cols; c++) {
        const cx = c * cellW + driftX;
        const h0 = hash2(r * 17.3 + c * 5.9, 4.1);
        const pulse = 0.35 + 0.65 * Math.sin(time * (1.8 + h0 * 1.4) + r * 2.1 + c * 1.5);
        const a = rowFade * pulse * (0.14 + depth * 0.11 + prismPulse * 0.06);
        if (a <= 0.015) continue;

        const wobbleY = Math.sin(time * 1.9 + c * 1.7 + r) * cellH * 0.42;
        const arch = Math.cos(time * 1.5 + c * 2.3 - r) * cellH * 0.55;

        g.globalAlpha = a;
        g.beginPath();
        g.moveTo(cx - cellW * 0.52, ry + wobbleY);
        g.bezierCurveTo(
          cx - cellW * 0.18, ry - cellH + arch,
          cx + cellW * 0.18, ry + cellH - arch,
          cx + cellW * 0.52, ry + wobbleY * 0.6
        );
        g.stroke();
      }
    }

    // 3. Subtle pulsing pastel-pink & cyan coral bioluminescence highlights anchored to reef patches
    g.globalAlpha = 1;
    const sx = (ix) => tf.dx + ix * tf.dw;
    const sy = (iy) => tf.dy + iy * tf.dh;

    for (let i = 0; i < CORAL_BEDS.length; i++) {
      const bed = CORAL_BEDS[i];
      const bx = sx(bed.x);
      const by = sy(bed.y);
      const rx = bed.rx * tf.dw;
      const ry = bed.ry * tf.dh;
      if (by - ry > H + 20 || by + ry < lagoonTop - 20) continue;

      const breath = 0.5 + 0.5 * Math.sin(time * 1.35 + bed.phase);
      const glowA = (0.11 + breath * 0.11 + prismPulse * 0.14 + feverBoost * 0.08);

      g.save();
      g.translate(bx, by);
      g.scale(1, ry / Math.max(1, rx));
      const rg = g.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
      if (bed.hue === 'pink') {
        rg.addColorStop(0.0, `rgba(255, 186, 238, ${(glowA * 1.05).toFixed(3)})`);
        rg.addColorStop(0.5, `rgba(232, 146, 255, ${(glowA * 0.52).toFixed(3)})`);
        rg.addColorStop(1.0, 'rgba(232, 146, 255, 0)');
      } else {
        rg.addColorStop(0.0, `rgba(130, 255, 252, ${(glowA * 1.08).toFixed(3)})`);
        rg.addColorStop(0.5, `rgba(72, 224, 255, ${(glowA * 0.48).toFixed(3)})`);
        rg.addColorStop(1.0, 'rgba(72, 224, 255, 0)');
      }
      g.fillStyle = rg;
      g.beginPath();
      g.arc(0, 0, rx, 0, TAU);
      g.fill();
      g.restore();

      // Tiny bioluminescent coral polyp glints twinkling gently above each reef cluster
      for (let p = 0; p < 3; p++) {
        const h0 = hash2(i * 19.3 + p * 7.7, 3.3);
        const h1 = hash2(i * 6.1 + p * 13.1, 8.9);
        const px = bx + (h0 - 0.5) * rx * 1.3 + Math.sin(time * 1.6 + p + i) * 3;
        const py = by + (h1 - 0.5) * ry * 1.15 - Math.abs(Math.sin(time * 0.9 + p * 2 + i)) * 4;
        const tw = Math.pow(0.5 + 0.5 * Math.sin(time * (2.1 + h0 * 1.5) + i * 2.2 + p * 1.9), 3);
        const pa = tw * (0.45 + prismPulse * 0.35 + feverBoost * 0.22);
        if (pa < 0.08) continue;

        const r = (1.6 + h1 * 2.2) * clamp(W / 960, 0.8, 1.3);
        drawDiamondSparkle(
          g,
          px,
          py,
          r,
          time * 0.4 + p,
          '#ffffff',
          bed.hue === 'pink' ? 'rgba(255, 168, 232, 0.8)' : 'rgba(92, 250, 255, 0.8)',
          pa
        );
      }
    }

    // 4. Optional active-bait feathered underwater scent shimmer (pure radial caustics, zero rects!)
    g.globalAlpha = 1;
    if (Array.isArray(activeBaits) && activeBaits.length > 0) {
      for (let i = 0; i < Math.min(2, activeBaits.length); i++) {
        const raw = activeBaits[i];
        const bid = typeof raw === 'string' ? raw : raw?.id;
        const col = BAIT_GLOW_MAP[bid];
        if (!col) continue;
        const cx = W * (0.56 + i * 0.16) + Math.sin(time * 0.9 + i * 2.2) * W * 0.04;
        const cy = H * (0.76 + i * 0.05) + Math.cos(time * 1.1 + i) * H * 0.02;
        const rad = W * 0.16;
        g.save();
        g.translate(cx, cy);
        g.scale(1, 0.36);
        const bg = g.createRadialGradient(0, 0, rad * 0.05, 0, 0, rad);
        bg.addColorStop(0, col);
        bg.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = bg;
        g.beginPath();
        g.arc(0, 0, rad, 0, TAU);
        g.fill();
        g.restore();
      }
    }

    g.restore();
  }

  function drawReefFishSchools(g, W, H) {
    const scaleUnit = clamp(W / 960, 0.72, 1.35);

    g.save();
    for (let s = 0; s < schools.length; s++) {
      const sch = schools[s];
      for (let i = 0; i < sch.fish.length; i++) {
        const f = sch.fish[i];
        const px = f.x * W;
        const py = f.y * H;

        // Perspective foreshortening: slightly larger & clearer closer to foreground bottom
        const depth = clamp((f.y - 0.62) / 0.34, 0.15, 1.15);
        const len = f.len * scaleUnit * (0.68 + depth * 0.48);
        const halfW = len * 0.31;
        const tailFreq = 9.5 + f.panic * 18.0;
        const wag = Math.sin(time * tailFreq + f.phase) * (0.28 + f.panic * 0.38);

        // Submerged water translucency (blends convincingly beneath the crystal surface)
        const baseA = (0.52 + depth * 0.30) * (1 - f.panic * 0.1);

        // 1. Soft turquoise cast shadow on coral seabed directly below each darting fish
        g.save();
        g.translate(px + 2.5 * scaleUnit, py + (5.5 + depth * 4.5) * scaleUnit);
        g.rotate(f.heading);
        g.fillStyle = 'rgba(0, 86, 122, 0.22)';
        g.globalAlpha = baseA * 0.85;
        g.beginPath();
        g.ellipse(0, 0, len * 0.56, halfW * 0.52, 0, 0, TAU);
        g.fill();
        g.restore();

        // 2. Streamlined reef fish silhouette with animated flexing caudal tail fin
        g.save();
        g.translate(px, py);
        g.rotate(f.heading);
        g.globalAlpha = baseA;

        // Subtle sunlit underwater dart trail when startled
        if (f.panic > 0.25) {
          g.strokeStyle = 'rgba(215, 254, 255, 0.42)';
          g.lineWidth = Math.max(1, halfW * 0.45);
          g.beginPath();
          g.moveTo(-len * 0.75, 0);
          g.quadraticCurveTo(-len * 1.4, wag * len * 0.3, -len * 2.1, -wag * len * 0.2);
          g.stroke();
        }

        // Body & flexing forked tail
        const tailX = -len * 0.58;
        const tipX = -len * 1.06;
        const tipY = wag * len * 0.42;

        g.fillStyle = sch.bodyColor;
        g.beginPath();
        g.moveTo(len * 0.56, 0); // Nose
        g.quadraticCurveTo(len * 0.14, -halfW * 1.08, tailX, -halfW * 0.22);
        g.lineTo(tipX, tipY - halfW * 0.82);
        g.lineTo(tipX + len * 0.16, tipY); // Forked tail notch
        g.lineTo(tipX, tipY + halfW * 0.82);
        g.lineTo(tailX, halfW * 0.22);
        g.quadraticCurveTo(len * 0.14, halfW * 1.08, len * 0.56, 0);
        g.closePath();
        g.fill();

        // Dorsal shading accent
        g.fillStyle = sch.accentColor;
        g.globalAlpha = baseA * 0.62;
        g.beginPath();
        g.ellipse(-len * 0.04, -halfW * 0.24, len * 0.34, halfW * 0.34, 0, 0, TAU);
        g.fill();

        // Crisp clownfish white vertical saddle band OR electric-blue neon dorsal glint
        g.fillStyle = sch.highlightColor;
        if (sch.hasStripe) {
          g.globalAlpha = baseA * 0.88;
          g.beginPath();
          g.ellipse(len * 0.04, 0, len * 0.10, halfW * 0.74, 0.15, 0, TAU);
          g.fill();
          g.beginPath();
          g.ellipse(-len * 0.26, 0, len * 0.065, halfW * 0.50, 0.12, 0, TAU);
          g.fill();
        } else {
          g.globalAlpha = baseA * 0.82;
          g.beginPath();
          g.ellipse(len * 0.06, -halfW * 0.18, len * 0.30, halfW * 0.22, -0.08, 0, TAU);
          g.fill();
        }

        g.restore();
      }
    }
    g.restore();
  }

  function drawPierPilingFoam(g, W, H, tf) {
    const sx = (ix) => tf.dx + ix * tf.dw;
    const sy = (iy) => tf.dy + iy * tf.dh;
    const scaleUnit = clamp(W / 960, 0.72, 1.35);

    g.save();
    g.lineCap = 'round';

    // 1. Rhythmic lapping white foam arcs washing softly around each wooden pier piling
    for (let i = 0; i < PIER_PILINGS.length; i++) {
      const p = PIER_PILINGS[i];
      const cx = sx(p.x);
      const cy = sy(p.y);
      if (cy > H + 30) continue;

      const baseRx = p.rx * tf.dw;
      const baseRy = baseRx * 0.33;
      const tideBob = Math.sin(time * 2.1 + p.phase) * 1.8 * scaleUnit;

      // Subtle cool water-contact shadow ellipse grounding the wet piling base
      g.fillStyle = 'rgba(0, 74, 112, 0.24)';
      g.beginPath();
      g.ellipse(cx, cy + tideBob + 2.2 * scaleUnit, baseRx * 1.18, baseRy * 1.15, 0, 0.05, Math.PI - 0.05);
      g.fill();

      // Inner frothy white foam collar gently breathing up/down the submerged timber
      const collarPulse = 0.96 + 0.08 * Math.sin(time * 2.6 + p.phase);
      g.strokeStyle = 'rgba(255, 255, 255, 0.82)';
      g.lineWidth = (2.1 + p.scale * 0.9) * scaleUnit;
      g.beginPath();
      g.ellipse(cx, cy + tideBob, baseRx * collarPulse, baseRy * collarPulse, 0, 0.12, Math.PI - 0.12);
      g.stroke();

      // Frothy organic foam beads hugging the front rim of the piling
      g.fillStyle = 'rgba(255, 255, 255, 0.78)';
      for (let b = 0; b < 5; b++) {
        const ang = 0.28 + (b / 4) * (Math.PI - 0.56) + Math.sin(time * 1.8 + b + p.phase) * 0.06;
        const bx = cx + Math.cos(ang) * baseRx * (collarPulse + 0.04);
        const by = cy + tideBob + Math.sin(ang) * baseRy * (collarPulse + 0.04);
        const br = (1.6 + hash2(i * 5 + b, 3.7) * 1.9) * p.scale * scaleUnit;
        g.beginPath();
        g.ellipse(bx, by, br * 1.4, br * 0.62, 0, 0, TAU);
        g.fill();
      }

      // Two out-of-phase rhythmic expanding white lapping foam arcs
      for (let ring = 0; ring < 2; ring++) {
        const k = ((time * 0.34 + p.phase * 0.25 + ring * 0.5) % 1);
        const exp = 1.04 + easeOutCubic(k) * 0.92;
        const alpha = Math.sin(k * Math.PI) * (1 - k * 0.35) * 0.68;
        if (alpha <= 0.02) continue;

        const rX = baseRx * exp;
        const rY = baseRy * exp;
        const lw = Math.max(0.7, (2.2 * p.scale * scaleUnit) * (1 - k * 0.65));

        // Soft turquoise water crest beneath white foam arc
        g.strokeStyle = 'rgba(130, 245, 255, 0.55)';
        g.globalAlpha = alpha * 0.75;
        g.lineWidth = lw * 1.45;
        g.beginPath();
        g.ellipse(cx, cy + tideBob + 1.4, rX, rY, 0, 0.16, Math.PI * 0.44);
        g.stroke();
        g.beginPath();
        g.ellipse(cx, cy + tideBob + 1.4, rX, rY, 0, Math.PI * 0.56, Math.PI - 0.16);
        g.stroke();

        // Broken luminous white foam crest arcs
        g.strokeStyle = '#ffffff';
        g.globalAlpha = alpha;
        g.lineWidth = lw;
        g.beginPath();
        g.ellipse(cx, cy + tideBob, rX, rY, 0, 0.14, Math.PI * 0.46);
        g.stroke();
        g.beginPath();
        g.ellipse(cx, cy + tideBob, rX, rY, 0, Math.PI * 0.55, Math.PI - 0.14);
        g.stroke();
      }
      g.globalAlpha = 1;
    }

    // 2. Delicate distant surf wash glimmering softly along the palm island white sand shore
    const beachY = sy(0.576);
    for (let s = 0; s < 4; s++) {
      const k = (time * 0.28 + s * 0.25) % 1;
      const a = Math.sin(k * Math.PI) * 0.48;
      const x0 = sx(0.645 + s * 0.062);
      const x1 = x0 + tf.dw * (0.048 + hash2(s, 7.1) * 0.026);
      const yOff = (k - 0.5) * 2.8 * scaleUnit;
      g.strokeStyle = '#ffffff';
      g.globalAlpha = a;
      g.lineWidth = Math.max(1.0, 1.6 * scaleUnit * (1 - k * 0.4));
      g.beginPath();
      g.moveTo(x0, beachY + yOff);
      g.quadraticCurveTo((x0 + x1) * 0.5, beachY + yOff + 1.2, x1, beachY + yOff * 0.8);
      g.stroke();
    }

    g.restore();
  }

  function drawLocalRipples(g, W, H) {
    if (!localRipples.length) return;
    g.save();
    for (let i = 0; i < localRipples.length; i++) {
      const r = localRipples[i];
      const k = clamp(r.t / r.dur, 0, 1);
      const px = r.nx * W;
      const py = r.ny * H;
      const persp = clamp((r.ny - 0.56) / 0.44, 0.28, 1.1);
      const rx = r.maxRx * (0.62 + persp * 0.55);
      const ry = rx * (0.24 + persp * 0.10);
      drawAnimeRipple(g, px, py, rx, ry, k, {
        color: '#ffffff',
        accent: r.accent,
        lw: 2.2 * (0.7 + persp * 0.4),
        doubleRing: true,
      });
    }
    g.restore();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  DRAWING PASSES (Front Layer)
  // ═══════════════════════════════════════════════════════════════════════════

  function drawPierLanternGlow(g, W, H, tf, feverBoost) {
    const scaleUnit = clamp(W / 960, 0.72, 1.35);
    const hookX = tf.dx + LANTERN_HOOK_SCENE.x * tf.dw;
    const hookY = tf.dy + LANTERN_HOOK_SCENE.y * tf.dh;
    const coreY0 = tf.dy + LANTERN_CORE_SCENE.y * tf.dh;
    const armLen = Math.max(12, coreY0 - hookY);

    // Gentle coastal sea-breeze pendulum sway around the wooden hook
    const lx = hookX + Math.sin(lanternAngle) * armLen;
    const ly = hookY + Math.cos(lanternAngle) * armLen;

    const pulse = 0.88 + 0.12 * Math.sin(time * 2.9) + 0.05 * Math.sin(time * 7.3);
    const boost = 1 + prismPulse * 0.28 + feverBoost * 0.22;
    const outerR = 54 * scaleUnit * pulse * boost;
    const innerR = 20 * scaleUnit * pulse;

    g.save();
    g.globalCompositeOperation = 'lighter';

    // 1. Soft wide warm golden lantern halo kissing the wooden beam & morning sea air
    const halo = g.createRadialGradient(lx, ly, innerR * 0.15, lx, ly, outerR);
    halo.addColorStop(0.0, `rgba(255, 248, 212, ${(0.34 * pulse).toFixed(3)})`);
    halo.addColorStop(0.32, `rgba(255, 208, 108, ${(0.18 * pulse).toFixed(3)})`);
    halo.addColorStop(0.68, `rgba(255, 176, 86, ${(0.065 * pulse).toFixed(3)})`);
    halo.addColorStop(1.0, 'rgba(255, 176, 86, 0)');
    g.fillStyle = halo;
    g.beginPath();
    g.arc(lx, ly, outerR, 0, TAU);
    g.fill();

    // 2. Warm sunlit filament core inside the lantern glass
    const core = g.createRadialGradient(lx, ly, 0, lx, ly, innerR);
    core.addColorStop(0.0, 'rgba(255, 254, 238, 0.72)');
    core.addColorStop(0.5, 'rgba(255, 224, 132, 0.32)');
    core.addColorStop(1.0, 'rgba(255, 200, 96, 0)');
    g.fillStyle = core;
    g.beginPath();
    g.arc(lx, ly, innerR, 0, TAU);
    g.fill();

    // 3. Breeze-swaying 4-point warm golden glass specular glint on the lantern pane
    const glintX = lx + Math.sin(lanternAngle * 2.2) * 3.2 * scaleUnit + 2.5 * scaleUnit;
    const glintY = ly - 3.5 * scaleUnit;
    const glintA = 0.42 + 0.36 * Math.pow(0.5 + 0.5 * Math.sin(time * 2.1 + lanternAngle * 8), 2);
    drawDiamondSparkle(
      g,
      glintX,
      glintY,
      (6.5 + Math.abs(lanternAngle) * 28) * scaleUnit,
      lanternAngle * 0.8,
      '#fffdf0',
      'rgba(255, 214, 118, 0.75)',
      glintA
    );

    // 4. Four warm sunlit dust/ember motes drifting lazily downwind from the pier lantern
    for (let i = 0; i < 4; i++) {
      const k = (time * 0.24 + i * 0.25) % 1;
      const mx = lx + (8 + k * 42) * scaleUnit + Math.sin(time * 2.2 + i * 1.9) * 5 * scaleUnit;
      const my = ly + Math.sin(k * Math.PI * 1.6 + i) * 14 * scaleUnit - k * 14 * scaleUnit;
      const ma = Math.sin(k * Math.PI) * 0.52;
      if (ma <= 0.02) continue;
      const mr = (1.6 + (i % 2) * 0.9) * scaleUnit;
      const mg = g.createRadialGradient(mx, my, 0, mx, my, mr * 2.5);
      mg.addColorStop(0, `rgba(255, 248, 205, ${ma.toFixed(3)})`);
      mg.addColorStop(1, 'rgba(255, 205, 110, 0)');
      g.fillStyle = mg;
      g.beginPath();
      g.arc(mx, my, mr * 2.5, 0, TAU);
      g.fill();
    }

    g.restore();
  }

  function drawSeaSprayMotes(g, W, H, feverBoost) {
    const scaleUnit = clamp(W / 960, 0.72, 1.35);

    g.save();
    g.globalCompositeOperation = 'lighter';

    // 1. Gentle wind-carried sunlit sea-spray mist motes drifting across the bay
    for (let i = 0; i < sprayMotes.length; i++) {
      const m = sprayMotes[i];
      const px = m.x * W;
      const py = m.y * H + Math.sin(time * 1.9 + m.phase) * 7 * scaleUnit;
      const edgeA = smoothstep(0.0, 0.08, m.x) * (1 - smoothstep(0.92, 1.0, m.x)) * smoothstep(0.18, 0.30, m.y);
      const pulse = 0.42 + 0.58 * Math.sin(time * 2.3 + m.phase);
      const a = edgeA * pulse * (0.36 + feverBoost * 0.14 + prismPulse * 0.12);
      if (a <= 0.02) continue;

      const r = m.size * scaleUnit;
      if (m.twinkle && pulse > 0.72) {
        drawDiamondSparkle(
          g,
          px,
          py,
          r * 1.45,
          time * 0.6 + m.phase,
          '#ffffff',
          m.warm ? 'rgba(255, 246, 200, 0.68)' : 'rgba(130, 245, 255, 0.72)',
          a * 1.15
        );
      } else {
        // Feathered sunlit bokeh mist droplet (never a hard flat circle!)
        const rg = g.createRadialGradient(px, py, 0, px, py, r * 2.1);
        rg.addColorStop(0.0, m.warm ? `rgba(255, 252, 232, ${(a * 0.95).toFixed(3)})` : `rgba(235, 254, 255, ${(a * 0.95).toFixed(3)})`);
        rg.addColorStop(0.45, `rgba(138, 242, 255, ${(a * 0.38).toFixed(3)})`);
        rg.addColorStop(1.0, 'rgba(138, 242, 255, 0)');
        g.fillStyle = rg;
        g.beginPath();
        g.arc(px, py, r * 2.1, 0, TAU);
        g.fill();
      }
    }

    // 2. Celebratory ocean-prism motes spawned on rare+ catches & splashes
    for (let i = 0; i < prismMotes.length; i++) {
      const p = prismMotes[i];
      const k = clamp(p.t / p.life, 0, 1);
      const a = Math.sin(k * Math.PI) * (1 - k * 0.3);
      if (a <= 0.02) continue;
      drawDiamondSparkle(
        g,
        p.nx * W,
        p.ny * H,
        p.size * scaleUnit * (0.7 + Math.sin(k * Math.PI) * 0.6),
        p.rot + p.t * 1.4,
        '#ffffff',
        p.color,
        a * 0.9
      );
    }

    g.restore();
  }

  function drawTopRightLensShimmer(g, W, H, pointer, feverBoost) {
    const scaleUnit = clamp(W / 960, 0.72, 1.35);
    // Subtle parallax response to cursor movement across the tropical sky
    const pxOff = pointer ? (pointer.x - 0.5) * W * 0.022 : 0;
    const pyOff = pointer ? (pointer.y - 0.5) * H * 0.016 : 0;

    const sunX = W * 0.905 - pxOff * 0.4;
    const sunY = H * 0.062 - pyOff * 0.4;
    const shimmer = 0.88 + 0.12 * Math.sin(time * 1.4) + prismPulse * 0.28 + feverBoost * 0.18;

    g.save();
    g.globalCompositeOperation = 'lighter';

    // 1. High-key Makoto Shinkai solar sky veil near top-right corner
    const bloomR = Math.min(W, H) * 0.42;
    const bloom = g.createRadialGradient(sunX, sunY, bloomR * 0.04, sunX, sunY, bloomR);
    bloom.addColorStop(0.0, `rgba(255, 254, 240, ${(0.20 * shimmer).toFixed(3)})`);
    bloom.addColorStop(0.32, `rgba(218, 248, 255, ${(0.095 * shimmer).toFixed(3)})`);
    bloom.addColorStop(0.7, `rgba(130, 224, 255, ${(0.032 * shimmer).toFixed(3)})`);
    bloom.addColorStop(1.0, 'rgba(130, 224, 255, 0)');
    g.fillStyle = bloom;
    g.beginPath();
    g.arc(sunX, sunY, bloomR, 0, TAU);
    g.fill();

    // 2. Delicate slim anime anamorphic glint streak angling faintly from top-right sun
    g.save();
    g.translate(sunX - W * 0.03, sunY + H * 0.02);
    g.rotate(-0.22);
    const streakW = W * 0.19;
    const streakH = 10 * scaleUnit;
    const sGrad = g.createLinearGradient(-streakW, 0, streakW, 0);
    sGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0)');
    sGrad.addColorStop(0.5, `rgba(255, 252, 232, ${(0.11 * shimmer).toFixed(3)})`);
    sGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
    g.fillStyle = sGrad;
    g.beginPath();
    g.ellipse(0, 0, streakW, streakH, 0, 0, TAU);
    g.fill();
    g.restore();

    // 3. Three ultra-subtle translucent prism bokeh ghosts along the diagonal optical axis
    const axisTargetX = W * 0.46 + pxOff * 1.4;
    const axisTargetY = H * 0.42 + pyOff * 1.4;
    const ghosts = [
      { t: 0.24, r: 24, col: 'rgba(148, 244, 255, 0.068)', ring: 'rgba(210, 252, 255, 0.085)' },
      { t: 0.46, r: 15, col: 'rgba(255, 238, 175, 0.062)', ring: null },
      { t: 0.68, r: 30, col: 'rgba(255, 186, 234, 0.048)', ring: 'rgba(165, 245, 255, 0.065)' },
    ];

    for (let i = 0; i < ghosts.length; i++) {
      const gh = ghosts[i];
      const gx = lerp(sunX, axisTargetX, gh.t);
      const gy = lerp(sunY, axisTargetY, gh.t);
      const gr = gh.r * scaleUnit * (0.94 + 0.06 * Math.sin(time * 1.1 + i * 2));

      // Soft feathered hexagonal-feel optical bokeh disc
      const gg = g.createRadialGradient(gx, gy, gr * 0.2, gx, gy, gr);
      gg.addColorStop(0.0, gh.col);
      gg.addColorStop(0.75, gh.col);
      gg.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
      g.fillStyle = gg;
      g.beginPath();
      g.arc(gx, gy, gr, 0, TAU);
      g.fill();

      if (gh.ring) {
        g.strokeStyle = gh.ring;
        g.lineWidth = 1.2 * scaleUnit;
        g.beginPath();
        g.arc(gx, gy, gr * 0.92, 0, TAU);
        g.stroke();
      }
    }

    g.restore();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  PUBLIC SPOT RENDERER INTERFACE
  // ═══════════════════════════════════════════════════════════════════════════

  return {
    id: 'spot2',
    dockX: 0.22,
    dockY: 0.608,
    waterY: 0.575,
    splashPalette: { color: '#43d5ff', foamColor: '#ffffff' },

    update(dt, ctx) {
      const step = clamp(Number(dt) || 0, 0, 0.05);
      time += step;

      const c = ctx || {};
      if (c.W > 0) lastW = c.W;
      if (c.H > 0) lastH = c.H;

      // Decay celebratory prism pulse smoothly
      if (prismPulse > 0.001) {
        prismPulse = Math.max(0, prismPulse - step * 0.58);
      }

      // Spring-damped breeze sway physics for the hanging wooden pier lantern
      const breezeTarget = Math.sin(time * 1.42) * 0.048 + Math.sin(time * 2.85 + 0.9) * 0.022;
      lanternVel += ((breezeTarget - lanternAngle) * 14 - lanternVel * 2.6 + lanternImpulse) * step;
      lanternImpulse *= Math.exp(-step * 10);
      lanternAngle = clamp(lanternAngle + lanternVel * step, -0.26, 0.26);

      // Step drifting sunlit sea-spray mist motes
      for (let i = 0; i < sprayMotes.length; i++) {
        const m = sprayMotes[i];
        m.x += m.vx * step;
        m.y += m.vy * step;
        if (m.x > 1.04) {
          m.x = -0.03;
          m.y = 0.28 + hash2(time * 3.1 + i, 14.7) * 0.68;
        }
        if (m.y < 0.16) {
          m.y = 0.94;
          m.x = hash2(i * 5.7, time * 2.3) * 0.85;
        }
      }

      // Step local ripples (in-place compaction, zero allocation)
      let wIdx = 0;
      for (let i = 0; i < localRipples.length; i++) {
        const r = localRipples[i];
        r.t += step;
        if (r.t < r.dur) localRipples[wIdx++] = r;
      }
      localRipples.length = wIdx;

      // Step celebratory ocean-prism motes
      wIdx = 0;
      for (let i = 0; i < prismMotes.length; i++) {
        const p = prismMotes[i];
        p.t += step;
        if (p.t >= p.life) continue;
        p.nx += p.vx * step;
        p.ny += p.vy * step;
        p.vx *= Math.pow(0.95, step * 60);
        p.vy = p.vy * Math.pow(0.96, step * 60) - 0.015 * step;
        prismMotes[wIdx++] = p;
      }
      prismMotes.length = wIdx;

      // Step both animated reef fish schools with sinusoidal arcs + startle & bobber/pointer reactions
      const ptr = c.pointer || null;
      const bobbers = Array.isArray(c.bobbers) ? c.bobbers : null;

      for (let s = 0; s < schools.length; s++) {
        const sch = schools[s];
        sch.t += step;

        // Smooth figure-8 sinusoidal patrol target inside the shallow crystal coral lagoon
        const leadX = sch.cx + Math.sin(sch.t * sch.freqX) * sch.ampX
          + Math.sin(sch.t * sch.freqX * 2.1 + 0.8) * sch.ampX * 0.22;
        const leadY = sch.cy + Math.sin(sch.t * sch.freqY + 0.9) * sch.ampY
          + Math.cos(sch.t * sch.freqX * 1.4) * sch.ampY * 0.28;

        for (let i = 0; i < sch.fish.length; i++) {
          const f = sch.fish[i];

          // Gentle personal weave around the school formation
          const targetX = leadX + f.ox + Math.sin(time * 1.6 + f.phase) * 0.016;
          const targetY = leadY + f.oy + Math.cos(time * 1.9 + f.phase * 1.3) * 0.010;

          // Subtle shy drift away from active pointer hovering directly over the shallow lagoon
          if (ptr && ptr.y > 0.62) {
            const pdx = f.x - ptr.x;
            const pdy = (f.y - ptr.y) * 1.5;
            const pd = Math.hypot(pdx, pdy);
            if (pd > 0.002 && pd < 0.11) {
              const push = (1 - pd / 0.11) * 0.14 * step;
              f.svx += (pdx / pd) * push;
              f.svy += (pdy / pd) * push * 0.55;
            }
          }

          // Subtle startle if a bobber is actively biting right above the school
          if (bobbers) {
            for (let b = 0; b < bobbers.length; b++) {
              const bob = bobbers[b];
              if (!bob || bob.phase !== 'biting') continue;
              const bx = bob.xNorm ?? (bob.x != null ? bob.x / Math.max(1, lastW) : -1);
              const by = bob.yNorm ?? (bob.y != null ? bob.y / Math.max(1, lastH) : -1);
              if (bx < 0 || by < 0) continue;
              const bdx = f.x - bx;
              const bdy = (f.y - by) * 1.5;
              const bd = Math.hypot(bdx, bdy);
              if (bd > 0.002 && bd < 0.16) {
                const push = (1 - bd / 0.16) * 0.45 * step;
                f.svx += (bdx / bd) * push;
                f.svy += (bdy / bd) * push * 0.6;
                f.panic = Math.max(f.panic, 0.55);
              }
            }
          }

          // Smooth steering toward formation + damped startle burst velocity
          const steerGain = lerp(2.1, 0.85, f.panic);
          const desiredVx = (targetX - f.x) * steerGain + f.svx;
          const desiredVy = (targetY - f.y) * steerGain + f.svy;

          const blend = 1 - Math.exp(-step * (5.5 + f.panic * 6.0));
          f.vx = lerp(f.vx, desiredVx, blend);
          f.vy = lerp(f.vy, desiredVy, blend);

          f.x += f.vx * step;
          f.y += f.vy * step;

          // Keep fish gracefully inside the open shallow coral lagoon (away from pier pilings & horizon)
          if (f.x < 0.335) { f.x = 0.335; f.svx = Math.abs(f.svx) * 0.5 + 0.03; }
          if (f.x > 0.965) { f.x = 0.965; f.svx = -Math.abs(f.svx) * 0.5 - 0.03; }
          if (f.y < 0.672) { f.y = 0.672; f.svy = Math.abs(f.svy) * 0.5 + 0.02; }
          if (f.y > 0.955) { f.y = 0.955; f.svy = -Math.abs(f.svy) * 0.5 - 0.02; }

          // Exponential decay of startle impulse & panic state
          const damp = Math.exp(-step * 2.1);
          f.svx *= damp;
          f.svy *= damp;
          f.panic = Math.max(0, f.panic - step * 0.48);

          // Update swimming heading smoothly from actual travel vector
          const speedSq = f.vx * f.vx + f.vy * f.vy;
          if (speedSq > 1e-6) {
            const targetAng = Math.atan2(f.vy * lastH, f.vx * lastW);
            let diff = targetAng - f.heading;
            while (diff > Math.PI) diff -= TAU;
            while (diff < -Math.PI) diff += TAU;
            f.heading += diff * clamp(step * (8 + f.panic * 10), 0, 1);
          }
        }
      }
    },

    drawBack(g, W, H, ctx) {
      if (!(W > 0 && H > 0)) return;
      lastW = W;
      lastH = H;

      const c = ctx || {};
      const feverBoost = c.feverActive ? 1 : 0;
      const tf = getSceneTransform(W, H);

      g.save();

      // 1. Sweeping summer tropical god-rays angling down from sunlit sky into the bay
      drawSunGodRays(g, W, H, feverBoost);

      // 2. Distant white seagulls wheeling/soaring across cumulus clouds above the palm island
      drawSeagulls(g, W, H);

      // 3. Ocean-clipped surface & submerged coral lagoon layers (never bleed onto wooden pier!)
      g.save();
      clipOceanWater(g, W, H, tf);

      // 3a. Organic horizon sun-glint band & twinkling 4-point diamond sea-sparkles
      drawHorizonSunGlint(g, W, H, tf, feverBoost);

      // 3b. Perspective-foreshortened turquoise water caustics & coral bioluminescence
      drawLagoonCausticsAndCoral(g, W, H, tf, c.activeBaits, feverBoost);

      // 3c. Animated clownfish-orange & electric-blue reef fish schools weaving through the lagoon
      drawReefFishSchools(g, W, H);

      // 3d. Spot-local sunlit water ripples from splashes/clicks
      drawLocalRipples(g, W, H);

      g.restore();

      // 4. Rhythmic lapping white foam arcs washing softly around left pier pilings & island beach
      drawPierPilingFoam(g, W, H, tf);

      g.restore();
    },

    drawFront(g, W, H, ctx) {
      if (!(W > 0 && H > 0)) return;
      lastW = W;
      lastH = H;

      const c = ctx || {};
      const feverBoost = c.feverActive ? 1 : 0;
      const tf = getSceneTransform(W, H);

      g.save();

      // 1. Warm golden breeze-swaying glint & halo around the hanging wooden pier lantern
      drawPierLanternGlow(g, W, H, tf, feverBoost);

      // 2. Gentle wind-carried sunlit sea-spray mist motes & prism glints drifting across the bay
      drawSeaSprayMotes(g, W, H, feverBoost);

      // 3. Subtle high-key anime lens shimmer near top-right sky (clear of gameplay readability)
      drawTopRightLensShimmer(g, W, H, c.pointer || null, feverBoost);

      g.restore();
    },

    onSplash(x, y, tier = 1, vfx) {
      const { px, py, nx, ny } = resolveCoords(x, y);
      const tLvl = clamp(Number(tier) || 1, 1, 6);

      // Startle nearby reef fish schools away from the splash impact!
      startleFishAt(nx, ny, 0.85 + tLvl * 0.25, 0.34 + tLvl * 0.05);

      // Local sunlit disturbance ring
      pushLocalRipple(nx, ny, 38 + tLvl * 11, 0.82 + tLvl * 0.06, '#43d5ff');

      // Gentle breeze ripple nudge on pier lantern for big splashes
      if (tLvl >= 3) lanternImpulse += (Math.random() - 0.5) * 0.9;

      // Bright turquoise sea-spray sparks & buoyant foam droplets via StageVFXEngine
      if (vfx) {
        vfx.spawnParticles(px, py - 4, {
          count: 5 + tLvl * 2,
          kind: 'spark',
          color: '#fffef0',
          accent: '#43d5ff',
          speed: 145 + tLvl * 28,
          spread: Math.PI * 0.92,
          dir: -Math.PI * 0.5,
          grav: 240,
          size: 3.4 + tLvl * 0.35,
          life: 0.44 + tLvl * 0.04,
        });
        vfx.spawnParticles(px, py - 2, {
          count: 4 + tLvl * 2,
          kind: 'droplet',
          color: '#ffffff',
          accent: '#43d5ff',
          speed: 125 + tLvl * 24,
          spread: Math.PI * 0.85,
          dir: -Math.PI * 0.5,
          grav: 440,
          size: 2.8 + tLvl * 0.32,
          life: 0.54 + tLvl * 0.05,
        });
        vfx.spawnParticles(px, py + 2, {
          count: 3 + Math.min(4, tLvl),
          kind: 'bubble',
          color: '#9cf6ff',
          accent: '#ffffff',
          speed: 55 + tLvl * 10,
          spread: Math.PI * 1.1,
          dir: -Math.PI * 0.5,
          grav: -80,
          size: 3.2 + tLvl * 0.3,
          life: 0.72,
        });
      }
    },

    onCatch(catchObj, x, y, vfx) {
      const { px, py, nx, ny } = resolveCoords(x, y);
      const tier = Number(catchObj?.species?.tier ?? catchObj?.tier ?? 1) || 1;

      // Playfully scatter nearby reef fish on any catch haul
      startleFishAt(nx, ny, 0.7 + tier * 0.22, 0.32 + tier * 0.04);

      if (tier >= 2) {
        // Elevate coral bioluminescence & sunlit prism shimmer briefly
        prismPulse = clamp(prismPulse + 0.42 + (tier - 2) * 0.18, 0, 1.35);
        pushLocalRipple(nx, ny, 48 + tier * 14, 0.95, tier >= 4 ? '#ff8be0' : '#43d5ff');

        // Launch buoyant local ocean-prism diamond glints
        const moteCount = Math.min(10, 4 + tier * 2);
        const palette = [
          'rgba(105, 245, 255, 0.9)',
          'rgba(255, 246, 185, 0.9)',
          'rgba(255, 168, 232, 0.88)',
        ];
        for (let i = 0; i < moteCount; i++) {
          const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.65;
          const spd = 0.06 + Math.random() * 0.11;
          pushPrismMote(
            nx + (Math.random() - 0.5) * 0.04,
            ny - 0.02,
            Math.cos(ang) * spd,
            Math.sin(ang) * spd * 1.1,
            4.5 + Math.random() * 4.5 + tier * 0.5,
            palette[i % palette.length],
            0.75 + Math.random() * 0.55
          );
        }

        // Launch crisp anime prism light glints & sparkling foam spray via StageVFXEngine
        if (vfx) {
          vfx.spawnKira(px, py - 18, {
            count: Math.min(9, 2 + tier * 1.5),
            radius: 10 + tier * 2.2,
            color: '#fffef0',
            accent: '#43d5ff',
            spread: 28 + tier * 8,
            life: 0.68,
          });
          if (tier >= 3) {
            vfx.spawnKira(px, py - 28, {
              count: Math.min(6, tier),
              radius: 9 + tier * 1.6,
              color: '#ffffff',
              accent: '#ff82d6',
              spread: 42 + tier * 8,
              life: 0.78,
            });
          }
          vfx.spawnParticles(px, py - 6, {
            count: 7 + tier * 3,
            kind: 'droplet',
            color: '#ffffff',
            accent: '#43d5ff',
            speed: 175 + tier * 28,
            spread: Math.PI * 0.95,
            dir: -Math.PI * 0.5,
            grav: 420,
            size: 3.4 + tier * 0.35,
            life: 0.62,
          });
          vfx.spawnParticles(px, py - 10, {
            count: 6 + tier * 2,
            kind: 'spark',
            color: '#fff9d6',
            accent: '#43d5ff',
            speed: 195 + tier * 30,
            spread: Math.PI * 1.2,
            dir: -Math.PI * 0.5,
            grav: 140,
            size: 3.8 + tier * 0.35,
            life: 0.52,
          });
          vfx.spawnParticles(px, py, {
            count: 4 + tier,
            kind: 'bubble',
            color: '#aef8ff',
            accent: '#ff9ce4',
            speed: 70 + tier * 12,
            spread: Math.PI * 1.2,
            dir: -Math.PI * 0.5,
            grav: -95,
            size: 3.8 + tier * 0.4,
            life: 0.9,
          });
        }
      }
    },

    onPointerClick(nx, ny, W, H, vfx) {
      if (W > 0) lastW = W;
      if (H > 0) lastH = H;
      const px = nx * lastW;
      const py = ny * lastH;

      // Clicking ocean water triggers a lively sunlit water ripple, sea sparkle & gentle fish dart
      if (ny >= 0.575) {
        const persp = clamp((ny - 0.575) / 0.425, 0.25, 1.15);
        pushLocalRipple(nx, ny, 34 + persp * 22, 0.78, '#43d5ff');
        startleFishAt(nx, ny, 0.58, 0.22);

        // Two shimmering sunlit water-glint motes lifting off the click point
        for (let i = 0; i < 3; i++) {
          const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.2;
          pushPrismMote(
            nx + (Math.random() - 0.5) * 0.015,
            ny,
            Math.cos(ang) * 0.04,
            Math.sin(ang) * 0.055,
            3.6 + Math.random() * 2.6,
            i === 0 ? 'rgba(255, 248, 195, 0.92)' : 'rgba(92, 240, 255, 0.9)',
            0.55 + Math.random() * 0.25
          );
        }

        if (vfx) {
          vfx.spawnRipple(px, py, {
            rx: 28 + persp * 30,
            ry: (28 + persp * 30) * (0.26 + persp * 0.09),
            dur: 0.76,
            color: '#ffffff',
            accent: '#43d5ff',
            lw: 1.9 + persp * 0.9,
            doubleRing: true,
          });
          vfx.spawnKira(px, py - 4, {
            count: 2,
            radius: 7 + persp * 4,
            color: '#fffef2',
            accent: '#43d5ff',
            spread: 14,
            life: 0.5,
          });
          vfx.spawnParticles(px, py - 2, {
            count: 4,
            kind: 'droplet',
            color: '#ffffff',
            accent: '#43d5ff',
            speed: 95 + persp * 45,
            spread: Math.PI * 0.85,
            dir: -Math.PI * 0.5,
            grav: 390,
            size: 2.4 + persp * 1.1,
            life: 0.44,
          });
        }
        return;
      }

      // Bonus micro-delight: tapping the hanging wooden pier lantern nudges its breeze swing & warm glint
      const tf = getSceneTransform(lastW, lastH);
      const lx = (tf.dx + LANTERN_CORE_SCENE.x * tf.dw) / Math.max(1, lastW);
      const ly = (tf.dy + LANTERN_CORE_SCENE.y * tf.dh) / Math.max(1, lastH);
      if (Math.hypot((nx - lx) * 1.4, ny - ly) < 0.075) {
        lanternImpulse += (nx < lx ? 1 : -1) * 1.85;
        if (vfx) {
          vfx.spawnKira(lx * lastW, ly * lastH, {
            count: 3,
            radius: 9,
            color: '#fff9d2',
            accent: '#ffb94a',
            spread: 18,
            life: 0.55,
          });
        }
      }
    },
  };
}

export default createSpotRenderer;
