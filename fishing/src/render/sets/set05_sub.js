// Set 05: 【泰坦潜艇】 (Titan Submarine) — Sakuga Anime Set VFX & Equipment Renderer
// Visual Identity: Heavy weathered industrial brass-gold diving mecha, braided titanium steel
// winch cables, volumetric emerald-cyan deep-sea sonar optics, X-ray leviathan lock-on HUD,
// pressurized hydraulic steam plumes, and harpoon-anchor abyssal breach shockwaves.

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
  drawAnimeSplashCrown,
  drawAnimeRipple,
  drawStarburst,
  drawSpeedLines,
  drawKanjiStamp,
} from '../vfxEngine.js';

// ─── Palette harmonized with set05_sub assets & anime cel ink ────────────────
const PAL = {
  ink: INK,
  brassHi: '#ffe57a',
  brassMain: '#f2b824',
  brassShade: '#b87612',
  brassDeep: '#6c420c',
  steelHi: '#eef7ff',
  steelMain: '#97aec4',
  steelMid: '#5a6b84',
  steelDark: '#2c354f',
  sonarCore: '#e6fff7',
  sonarBright: '#42f5b4',
  sonarMid: '#15c98c',
  sonarDeep: '#0a7a7c',
  amberCore: '#fff7cc',
  amberBright: '#ffb224',
  amberAlert: '#ff4769',
  steamHi: '#ffffff',
  steamShade: '#c6e5f2',
};

// ─── Coordinate & Math Helpers ───────────────────────────────────────────────

function _px(v, dim, fallbackFrac) {
  if (typeof v !== 'number' || Number.isNaN(v)) return dim * fallbackFrac;
  return v > 1.05 ? v : v * dim;
}

function _buildQuadCurveSamples(x0, y0, cx, cy, x1, y1, steps, vibAmp, t, phaseOffset) {
  const pts = new Array(steps + 1);
  let arcLen = 0;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const inv = 1 - u;
    let x = inv * inv * x0 + 2 * inv * u * cx + u * u * x1;
    let y = inv * inv * y0 + 2 * inv * u * cy + u * u * y1;
    let dtx = 2 * inv * (cx - x0) + 2 * u * (x1 - cx);
    let dty = 2 * inv * (cy - y0) + 2 * u * (y1 - cy);
    const mag = Math.hypot(dtx, dty) || 1;
    const tx = dtx / mag;
    const ty = dty / mag;
    const nx = -ty;
    const ny = tx;

    if (vibAmp > 0.01 && i > 0 && i < steps) {
      const env = Math.sin(u * Math.PI);
      const vib = Math.sin(t * 58 + u * 18 + phaseOffset) * vibAmp * env;
      x += nx * vib;
      y += ny * vib;
    }

    if (i > 0) {
      arcLen += Math.hypot(x - pts[i - 1].x, y - pts[i - 1].y);
    }
    pts[i] = { x, y, u, tx, ty, nx, ny, s: arcLen };
  }
  return { pts, totalLen: arcLen };
}

function _buildChamferPoly(points) {
  const p = new Path2D();
  if (!points.length) return p;
  p.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    p.lineTo(points[i][0], points[i][1]);
  }
  p.closePath();
  return p;
}

function _drawRivets(g, coords, r = 1.65) {
  for (let i = 0; i < coords.length; i++) {
    const [rx, ry] = coords[i];
    g.fillStyle = PAL.brassDeep;
    g.beginPath();
    g.arc(rx + 0.45, ry + 0.55, r, 0, TAU);
    g.fill();
    g.fillStyle = PAL.brassHi;
    g.beginPath();
    g.arc(rx, ry, r * 0.88, 0, TAU);
    g.fill();
    g.strokeStyle = PAL.ink;
    g.lineWidth = 0.85;
    g.stroke();
  }
}

// ─── Underwater Silhouette Builders (4pc+ X-Ray Phosphor Targets) ────────────

function _buildLeviathanPath(len, t, ph) {
  const half = len * 0.5;
  const w1 = Math.sin(t * 2.1 + ph) * len * 0.055;
  const w2 = Math.sin(t * 2.1 + ph - 1.35) * len * 0.075;
  const w3 = Math.sin(t * 2.1 + ph - 2.6) * len * 0.11;

  const p = new Path2D();
  // Snout -> sweeping horned crown -> sinuous dorsal ridge -> split abyssal tail fluke
  p.moveTo(half * 0.98, w1 * 0.2);
  p.quadraticCurveTo(half * 0.72, -len * 0.16 + w1 * 0.4, half * 0.45, -len * 0.13 + w1 * 0.5);
  // Swept-back leviathan sensory horn
  p.lineTo(half * 0.28, -len * 0.25 + w1 * 0.5);
  p.quadraticCurveTo(half * 0.3, -len * 0.12 + w1 * 0.5, half * 0.12, -len * 0.14 + w2 * 0.4);
  // Undulating dorsal crest with crest ridge
  p.bezierCurveTo(-half * 0.14, -len * 0.21 + w2, -half * 0.48, -len * 0.05 + w2 * 1.1, -half * 0.82, -len * 0.04 + w3);
  // Upper crescent fluke
  p.quadraticCurveTo(-half * 0.98, -len * 0.2 + w3, -half * 1.12, -len * 0.18 + w3);
  p.quadraticCurveTo(-half * 0.95, -len * 0.02 + w3, -half * 0.92, w3);
  // Lower crescent fluke
  p.quadraticCurveTo(-half * 0.98, len * 0.17 + w3, -half * 1.1, len * 0.18 + w3);
  p.quadraticCurveTo(-half * 0.92, len * 0.08 + w3, -half * 0.8, len * 0.05 + w3);
  // Ventral curve + graceful pectoral fin
  p.bezierCurveTo(-half * 0.42, len * 0.12 + w2, -half * 0.05, len * 0.14 + w2 * 0.6, half * 0.24, len * 0.14 + w1 * 0.4);
  p.lineTo(half * 0.06, len * 0.26 + w1 * 0.5);
  p.quadraticCurveTo(half * 0.36, len * 0.18 + w1 * 0.4, half * 0.52, len * 0.12 + w1 * 0.3);
  // Jawline closing to snout
  p.quadraticCurveTo(half * 0.82, len * 0.11 + w1 * 0.2, half * 0.98, w1 * 0.2);
  p.closePath();
  return { path: p, w1, w2, w3 };
}

function _buildWhalePath(len, t, ph) {
  const half = len * 0.5;
  const tailY = Math.sin(t * 1.7 + ph) * len * 0.085;
  const p = new Path2D();
  // Majestic rounded baleen head -> arched back -> small dorsal fin -> sweeping fluke
  p.moveTo(half * 0.95, len * 0.03);
  p.bezierCurveTo(half * 0.96, -len * 0.19, half * 0.46, -len * 0.24, half * 0.02, -len * 0.18);
  // Small curved dorsal fin
  p.lineTo(-half * 0.16, -len * 0.25);
  p.quadraticCurveTo(-half * 0.22, -len * 0.16, -half * 0.32, -len * 0.13);
  p.quadraticCurveTo(-half * 0.62, -len * 0.08 + tailY * 0.6, -half * 0.86, -len * 0.03 + tailY);
  // Tail flukes
  p.quadraticCurveTo(-half * 1.04, -len * 0.19 + tailY, -half * 1.12, -len * 0.12 + tailY);
  p.quadraticCurveTo(-half * 0.97, tailY, -half * 0.94, tailY + len * 0.02);
  p.quadraticCurveTo(-half * 1.02, len * 0.17 + tailY, -half * 1.1, len * 0.14 + tailY);
  p.quadraticCurveTo(-half * 0.92, len * 0.08 + tailY, -half * 0.82, len * 0.06 + tailY);
  // Sweeping belly + long humpback pectoral fin
  p.quadraticCurveTo(-half * 0.4, len * 0.14 + tailY * 0.4, half * 0.08, len * 0.18);
  p.quadraticCurveTo(-half * 0.12, len * 0.32, -half * 0.2, len * 0.3);
  p.quadraticCurveTo(half * 0.16, len * 0.22, half * 0.34, len * 0.17);
  p.bezierCurveTo(half * 0.68, len * 0.18, half * 0.94, len * 0.14, half * 0.95, len * 0.03);
  p.closePath();
  return { path: p, tailY };
}

function _buildChestPath(size) {
  const hw = size * 0.56;
  const hh = size * 0.42;
  const p = new Path2D();
  // Domed antique sunken treasure chest silhouette (vaulted lid + tapered lower hull)
  p.moveTo(-hw, -hh * 0.15);
  p.bezierCurveTo(-hw, -hh * 1.05, hw, -hh * 1.05, hw, -hh * 0.15);
  p.lineTo(hw * 0.92, hh * 0.95);
  p.quadraticCurveTo(0, hh * 1.08, -hw * 0.92, hh * 0.95);
  p.closePath();
  return p;
}

// ─── Main Set Renderer Factory ───────────────────────────────────────────────

export function createSetRenderer() {
  // Persistent internal simulation state (strictly bounded pools for 60fps!)
  const state = {
    t: 0,
    sonarTimer: 0.4,
    sonarWaves: [],     // max 5 active volumetric underwater waves
    bubbles: [],        // 18 buoyant abyssal micro-bubbles
    bubblesInit: false,
    targets: [
      {
        id: 'leviathan',
        label: 'ABYSS LEVIATHAN',
        code: 'BIO-09',
        kind: 'leviathan',
        xNorm: 0.72,
        yFrac: 0.66, // fraction below waterY
        vx: -0.022,
        dir: -1,
        size: 118,
        reveal: 0.35,
        pulse: 0,
        ph: 0.4,
        priority: 3,
      },
      {
        id: 'whale',
        label: 'TITAN WHALE',
        code: 'BIO-04',
        kind: 'whale',
        xNorm: 0.50,
        yFrac: 0.42,
        vx: 0.017,
        dir: 1,
        size: 94,
        reveal: 0.25,
        pulse: 0,
        ph: 2.3,
        priority: 2,
      },
      {
        id: 'chest',
        label: 'RELIC VAULT',
        code: 'OBJ-77',
        kind: 'chest',
        xNorm: 0.63,
        yFrac: 0.80,
        vx: 0.004,
        dir: 1,
        size: 46,
        reveal: 0.2,
        pulse: 0,
        ph: 4.1,
        priority: 1,
      },
    ],
    hud: {
      targetId: 'leviathan',
      x: 620,
      y: 440,
      initialized: false,
      lockTight: 0,
      alertFlash: 0,
      rotOuter: 0,
      rotInner: 0,
      depthDisplay: 4200,
    },
    rig: {
      winchAngle: 0,
      flex: 0,
      flexV: 0,
      pistonExt: 0.25,
      pistonV: 0,
      pressure: 0.35,
      strain: 0,
      steamCooldown: 0.8,
      beaconPhase: 0,
      boomTipX: 250,
      boomTipY: 260,
      podUpperX: 240,
      podUpperY: 256,
      podLowerX: 224,
      podLowerY: 282,
    },
    steamPuffs: [],     // max 24 hydraulic cel clouds
    titanPulls: [],     // max 3 active 7pc dramatic multi-beat ultimate pulls
    seedSeq: 1,
  };

  function _nextSeed() {
    state.seedSeq = (state.seedSeq % 9973) + 1;
    return state.seedSeq;
  }

  function _initBubbles(W, H, waterPx) {
    state.bubbles.length = 0;
    const spanY = Math.max(60, H - waterPx);
    for (let i = 0; i < 18; i++) {
      state.bubbles.push({
        x: W * (0.32 + hash2(i * 5.1, 1.7) * 0.65),
        y: waterPx + hash2(i * 3.7, 9.3) * spanY,
        r: 1.8 + hash2(i * 11.3, 4.1) * 3.6,
        vy: 16 + hash2(i * 7.9, 2.5) * 26,
        wobble: 4 + hash2(i, 13.7) * 8,
        ph: hash2(i * 2.3, 6.1) * TAU,
        lit: 0,
      });
    }
    state.bubblesInit = true;
  }

  function _spawnSonarWave(x, y, maxR, intensity = 1, alert = false) {
    if (state.sonarWaves.length >= 5) state.sonarWaves.shift();
    state.sonarWaves.push({
      x,
      y,
      t: 0,
      dur: alert ? 1.55 : 2.25,
      maxR,
      intensity,
      alert,
      seed: _nextSeed(),
    });
  }

  function _spawnSteamPuff(x, y, vx, vy, size, life = 0.9, shade = PAL.steamShade) {
    if (state.steamPuffs.length >= 24) state.steamPuffs.shift();
    state.steamPuffs.push({
      x,
      y,
      vx,
      vy,
      size,
      t: 0,
      dur: life,
      shade,
      lobes: 4 + (state.seedSeq % 3),
      seed: _nextSeed(),
    });
  }

  function _ventRigSteam(count, power = 1, sc = 1) {
    const baseX = state.rig.podLowerX - 36 * sc;
    const baseY = state.rig.podLowerY - 22 * sc;
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const spreadX = (hash2(state.seedSeq + i, 4.7) - 0.5) * 24 * sc;
      const ang = -Math.PI * 0.68 + side * 0.24 + (hash2(i, state.seedSeq) - 0.5) * 0.35;
      const spd = (42 + hash2(i * 3.1, state.seedSeq) * 58) * power * sc;
      _spawnSteamPuff(
        baseX + side * 6 * sc + spreadX * 0.3,
        baseY - i * 2 * sc,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd,
        (8.5 + hash2(state.seedSeq, i * 7.1) * 7.5) * sc * Math.min(1.4, 0.8 + power * 0.35),
        0.65 + hash2(i, 12.1) * 0.45
      );
    }
  }

  function _triggerTitanPull(tx, ty, isUltimate, ctx) {
    const W = ctx?.W || 960;
    const H = ctx?.H || 540;
    const waterPx = _px(ctx?.waterY, H, 0.66);
    const sc = ctx?.actorScale || clamp(W / 760, 0.78, 1.26);
    const vfx = ctx?.vfx;

    const targetX = clamp(tx, W * 0.32, W * 0.94);
    const targetY = clamp(ty, waterPx - 6, H - 24);

    if (state.titanPulls.length >= 3) state.titanPulls.shift();
    state.titanPulls.push({
      x: targetX,
      y: targetY,
      waterY: waterPx,
      t: 0,
      dur: isUltimate ? 1.85 : 1.35,
      isUltimate,
      climaxFired: false,
      seed: _nextSeed(),
      sc,
    });

    // Immediate Beat 1 mechanical anticipation: hydraulic strain + massive steam vent + lock sonar!
    state.rig.strain = 1.0;
    state.rig.flexV = -4.2;
    state.rig.pistonV = 5.4;
    state.hud.alertFlash = 1.0;
    _ventRigSteam(isUltimate ? 9 : 5, isUltimate ? 1.55 : 1.15, sc);
    _spawnSonarWave(targetX, targetY, Math.min(W, H) * 0.48, 1.35, true);

    // Rumbling anticipation SFX calligraphy ('gogo') & dock steam burst through stage VFX
    if (vfx) {
      vfx.addCameraShake(isUltimate ? 7 : 4.5);
      vfx.spawnSmokePuff(state.rig.podLowerX - 32 * sc, state.rig.podLowerY - 24 * sc, {
        count: isUltimate ? 6 : 4,
        size: 14 * sc,
        vx: -28 * sc,
        vy: -56 * sc,
        spread: 18 * sc,
        fill: PAL.steamHi,
        shade: PAL.steamShade,
        life: 0.85,
      });
      if (isUltimate) {
        vfx.spawnKanji('gogo', clamp(targetX - 58 * sc, 90, W - 90), Math.max(68, targetY - 88 * sc), {
          scale: 0.78 * sc,
          rot: -0.18,
          fill: PAL.sonarBright,
          fillEnd: PAL.sonarDeep,
          outline: '#ffffff',
          outerOutline: PAL.ink,
          halftone: true,
          life: 0.72,
        });
      }
    }
  }

  function _getActiveLineAnchor(ctx, W, H, waterPx) {
    const lines = ctx?.lines;
    if (Array.isArray(lines) && lines.length > 0) {
      const primary = lines.find((l) => l && l.phase === 'biting') || lines.find((l) => l && l.phase !== 'idle');
      if (primary) {
        return {
          active: true,
          phase: primary.phase,
          x: _px(primary.xNorm, W, 0.62),
          y: _px(primary.yNorm, H, 0.74),
        };
      }
    }
    return {
      active: false,
      phase: 'idle',
      x: W * 0.62,
      y: waterPx + (H - waterPx) * 0.36,
    };
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  1. UPDATE LOOP (60fps Simulation)
  // ═════════════════════════════════════════════════════════════════════════
  function update(rawDt, ctx = {}) {
    const dt = clamp(Number(rawDt) || 0, 0, 0.05);
    state.t = typeof ctx.t === 'number' ? ctx.t : state.t + dt;

    const W = ctx.W || 960;
    const H = ctx.H || 540;
    const waterPx = _px(ctx.waterY, H, 0.66);
    const dockX = _px(ctx.dockX, W, 0.23);
    const dockY = _px(ctx.dockY, H, 0.60);
    const sc = ctx.actorScale || clamp(W / 760, 0.78, 1.26);
    const tierCount = ctx.tierCount ?? 0;
    const vfx = ctx.vfx;

    if (!state.bubblesInit) _initBubbles(W, H, waterPx);

    const anchor = _getActiveLineAnchor(ctx, W, H, waterPx);
    const isBiting = anchor.phase === 'biting';
    const isReeling = anchor.phase === 'reeling';
    const isCasting = anchor.phase === 'casting';

    // 1. Periodic volumetric sonar waves (2pc+)
    if (tierCount >= 2) {
      state.sonarTimer -= dt * (isBiting ? 1.85 : 1.0);
      if (state.sonarTimer <= 0) {
        state.sonarTimer = isBiting ? 1.15 : 2.35;
        const maxR = Math.max(W * 0.34, H * 0.42);
        _spawnSonarWave(anchor.x, Math.max(waterPx + 6, anchor.y), maxR, isBiting ? 1.25 : 0.95, isBiting);
      }
    }

    // Step sonar waves & illuminate silhouettes/bubbles as wave crests sweep past them!
    let wIdx = 0;
    for (let i = 0; i < state.sonarWaves.length; i++) {
      const sw = state.sonarWaves[i];
      const prevR = easeOutCubic(clamp(sw.t / sw.dur, 0, 1)) * sw.maxR;
      sw.t += dt;
      if (sw.t >= sw.dur) continue;
      const curR = easeOutCubic(clamp(sw.t / sw.dur, 0, 1)) * sw.maxR;

      // Sweep-check underwater targets (4pc+)
      if (tierCount >= 4) {
        const spanY = Math.max(50, H - waterPx);
        for (let k = 0; k < state.targets.length; k++) {
          const tg = state.targets[k];
          const tgx = tg.xNorm * W;
          const tgy = waterPx + tg.yFrac * spanY;
          // Elliptical sonar distance matching water perspective
          const d = Math.hypot(tgx - sw.x, (tgy - sw.y) * 1.9);
          if (d >= prevR - 18 && d <= curR + 24) {
            tg.reveal = Math.max(tg.reveal, 1.0);
            tg.pulse = 1.0;
          }
        }
      }

      // Sweep-check abyssal micro-bubbles
      for (let b = 0; b < state.bubbles.length; b++) {
        const bb = state.bubbles[b];
        const d = Math.hypot(bb.x - sw.x, (bb.y - sw.y) * 1.9);
        if (d >= prevR - 10 && d <= curR + 14) {
          bb.lit = 1.0;
        }
      }

      state.sonarWaves[wIdx++] = sw;
    }
    state.sonarWaves.length = wIdx;

    // 2. Step rising underwater micro-bubbles
    const waterSpan = Math.max(60, H - waterPx);
    for (let i = 0; i < state.bubbles.length; i++) {
      const b = state.bubbles[i];
      b.y -= b.vy * dt;
      b.lit = Math.max(0, b.lit - dt * 1.4);
      if (b.y < waterPx + 4) {
        b.y = H - 6 - hash2(state.t + i, 3.1) * 18;
        b.x = W * (0.33 + hash2(i * 4.3, state.t * 0.37) * 0.63);
      }
    }

    // 3. Step 4pc+ underwater silhouettes & tactical Lock-On HUD tracking
    if (tierCount >= 4) {
      let locked = state.targets[0];
      let bestScore = -1;
      for (let i = 0; i < state.targets.length; i++) {
        const tg = state.targets[i];
        tg.xNorm += tg.vx * dt;
        if (tg.xNorm < 0.38) {
          tg.xNorm = 0.38;
          tg.vx = Math.abs(tg.vx);
          tg.dir = 1;
        } else if (tg.xNorm > 0.89) {
          tg.xNorm = 0.89;
          tg.vx = -Math.abs(tg.vx);
          tg.dir = -1;
        }
        tg.dir = tg.vx >= 0 ? 1 : -1;
        tg.pulse = Math.max(0, tg.pulse - dt * 1.9);

        const isCurrentLock = tg.id === state.hud.targetId;
        const floorRev = isCurrentLock ? 0.68 : 0.08;
        tg.reveal = Math.max(floorRev, tg.reveal - dt * 0.36);

        // Favor the biggest silhouette (leviathan) or closer target when biting
        const tgx = tg.xNorm * W;
        const tgy = waterPx + tg.yFrac * waterSpan;
        const distScore = 1 - clamp(Math.hypot(tgx - anchor.x, tgy - anchor.y) / (W * 0.7), 0, 1);
        const score = tg.priority * 1.15 + distScore * (isBiting ? 2.2 : 0.7);
        if (score > bestScore) {
          bestScore = score;
          locked = tg;
        }
      }

      state.hud.targetId = locked.id;
      const desiredX = locked.xNorm * W;
      const desiredY = waterPx + locked.yFrac * waterSpan + Math.sin(state.t * 1.5 + locked.ph) * 5;
      if (!state.hud.initialized) {
        state.hud.x = desiredX;
        state.hud.y = desiredY;
        state.hud.initialized = true;
      } else {
        const follow = 1 - Math.exp(-dt * (isBiting ? 11 : 4.8));
        state.hud.x = lerp(state.hud.x, desiredX, follow);
        state.hud.y = lerp(state.hud.y, desiredY, follow);
      }

      const desiredTight = isBiting || state.hud.alertFlash > 0.1 ? 1.0 : 0.25 + 0.15 * Math.sin(state.t * 2.4);
      state.hud.lockTight = lerp(state.hud.lockTight, desiredTight, 1 - Math.exp(-dt * 9));
      state.hud.alertFlash = Math.max(0, state.hud.alertFlash - dt * 1.35);
      state.hud.rotOuter += dt * (isBiting ? 1.55 : 0.45);
      state.hud.rotInner -= dt * (isBiting ? 2.4 : 0.75);

      const targetDepth = Math.round(1800 + locked.yFrac * 3400 + Math.sin(state.t * 0.8) * 35);
      state.hud.depthDisplay = Math.round(lerp(state.hud.depthDisplay, targetDepth, 1 - Math.exp(-dt * 5)));
    }

    // 4. Step 7pc+ Heavy Hydraulic Mecha Winch Rig kinematics
    const rig = state.rig;
    rig.strain = Math.max(0, rig.strain - dt * 1.25);
    rig.beaconPhase += dt * (isBiting || rig.strain > 0.2 ? 9.5 : 3.6);

    const winchSpeed = isBiting || rig.strain > 0.2 ? -9.5 : isCasting ? 14.0 : isReeling ? -11.0 : 1.1;
    rig.winchAngle += dt * winchSpeed;

    // Spring-damped gantry flex & twin hydraulic piston extension
    const flexTarget = isBiting
      ? -0.22 - rig.strain * 0.12 + Math.sin(state.t * 34) * 0.035
      : isCasting
        ? 0.16
        : Math.sin(state.t * 2.1) * 0.032;
    const pistonTarget = isBiting || rig.strain > 0.2 ? 0.92 : isCasting ? 0.65 : 0.28 + Math.sin(state.t * 2.1) * 0.06;

    const flexAcc = -165 * (rig.flex - flexTarget) - 16 * rig.flexV;
    rig.flexV += flexAcc * dt;
    rig.flex += rig.flexV * dt;

    const pistAcc = -190 * (rig.pistonExt - pistonTarget) - 18 * rig.pistonV;
    rig.pistonV += pistAcc * dt;
    rig.pistonExt = clamp(rig.pistonExt + rig.pistonV * dt, 0.05, 1.15);

    const pressureTarget = isBiting ? 0.94 : rig.strain > 0.2 ? 0.98 : isCasting ? 0.66 : 0.34 + Math.sin(state.t * 3) * 0.05;
    rig.pressure = lerp(rig.pressure, pressureTarget, 1 - Math.exp(-dt * 8));

    // Cache world-space boom / harpoon pod anchor coords for drawFront harpoon lock cables
    const baseX = dockX - 24 * sc;
    const baseY = dockY - 4 * sc;
    const shoulderX = baseX + 4 * sc;
    const shoulderY = baseY - 56 * sc;
    const boomAng = -0.32 + rig.flex * 0.9;
    const boomLen = (54 + rig.pistonExt * 14) * sc;
    rig.boomTipX = shoulderX + Math.cos(boomAng) * boomLen;
    rig.boomTipY = shoulderY + Math.sin(boomAng) * boomLen;
    rig.podUpperX = shoulderX + Math.cos(boomAng - 0.14) * (boomLen * 0.86);
    rig.podUpperY = shoulderY + Math.sin(boomAng - 0.14) * (boomLen * 0.86);
    rig.podLowerX = shoulderX + Math.cos(boomAng + 0.12) * (boomLen * 0.72);
    rig.podLowerY = shoulderY + Math.sin(boomAng + 0.12) * (boomLen * 0.72);

    // Periodic hydraulic steam exhaust when 7pc+ equipped
    if (tierCount >= 7) {
      rig.steamCooldown -= dt * (isBiting ? 4.4 : isReeling ? 3.2 : 1.0);
      if (rig.steamCooldown <= 0) {
        rig.steamCooldown = isBiting ? 0.34 : 2.65;
        _ventRigSteam(isBiting ? 3 : 1, isBiting ? 1.15 : 0.62, sc);
      }
    }

    // Step hydraulic steam clouds
    wIdx = 0;
    for (let i = 0; i < state.steamPuffs.length; i++) {
      const sp = state.steamPuffs[i];
      sp.t += dt;
      if (sp.t >= sp.dur) continue;
      const drag = Math.pow(0.94, dt * 60);
      sp.vx *= drag;
      sp.vy = sp.vy * drag - 18 * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      state.steamPuffs[wIdx++] = sp;
    }
    state.steamPuffs.length = wIdx;

    // 5. Step active 7pc Titan Pull multi-beat Sakuga sequences
    wIdx = 0;
    for (let i = 0; i < state.titanPulls.length; i++) {
      const tp = state.titanPulls[i];
      tp.t += dt;

      // Beat 2 Climax trigger at t >= 0.21s!
      if (!tp.climaxFired && tp.t >= 0.21) {
        tp.climaxFired = true;
        if (vfx) {
          vfx.addCameraShake(tp.isUltimate ? 15 : 8.5);
          if (tp.isUltimate) {
            vfx.triggerImpactFrame(0.11, 'gold', 0.036);
          }
          vfx.spawnWaterSplash(tp.x, tp.y, {
            scale: (tp.isUltimate ? 1.75 : 1.25) * tp.sc,
            tier: tp.isUltimate ? 4 : 3,
            color: PAL.sonarBright,
            foamColor: '#ffffff',
            droplets: tp.isUltimate ? 22 : 13,
            mist: true,
          });
          vfx.spawnImpactBurst(tp.x, tp.y - 18 * tp.sc, {
            scale: (tp.isUltimate ? 1.35 : 0.92) * tp.sc,
            color: '#ffffff',
            shade: PAL.sonarBright,
            accent: PAL.brassMain,
            shards: tp.isUltimate ? 14 : 8,
            rings: 2,
          });
          vfx.spawnParticles(tp.x, tp.y - 12 * tp.sc, {
            count: tp.isUltimate ? 14 : 8,
            kind: 'spark',
            color: PAL.brassHi,
            accent: PAL.sonarBright,
            speed: 310,
            spread: Math.PI * 1.15,
            dir: -Math.PI * 0.5,
            grav: 240,
            size: 5.2,
            life: 0.58,
          });
          vfx.spawnKira(tp.x, tp.y - 38 * tp.sc, {
            count: tp.isUltimate ? 6 : 3,
            radius: 14 * tp.sc,
            color: PAL.amberCore,
            accent: PAL.sonarBright,
            spread: 54 * tp.sc,
            life: 0.72,
          });
          vfx.spawnKanji('don', clamp(tp.x + 28 * tp.sc, 100, W - 100), Math.max(72, tp.y - 72 * tp.sc), {
            scale: (tp.isUltimate ? 1.22 : 0.88) * tp.sc,
            rot: -0.11,
            fill: PAL.brassHi,
            fillEnd: PAL.amberAlert,
            outline: '#ffffff',
            outerOutline: PAL.ink,
            halftone: false,
            life: 1.02,
          });
        }
        _ventRigSteam(tp.isUltimate ? 7 : 4, 1.45, tp.sc);
      }

      if (tp.t < tp.dur) {
        state.titanPulls[wIdx++] = tp;
      }
    }
    state.titanPulls.length = wIdx;
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  2. CUSTOM FISHING LINE SHADER: Heavy Braided Titanium Steel Winch Cable
  // ═════════════════════════════════════════════════════════════════════════
  function drawLine(g, x0, y0, x1, y1, opts = {}) {
    const t = typeof opts.t === 'number' ? opts.t : state.t;
    const phase = opts.phase || 'waiting';
    const slot = opts.slot || 0;
    const tensionRaw = typeof opts.tension === 'number' ? opts.tension : null;
    const phaseTension = phase === 'biting' ? 0.94 : phase === 'reeling' ? 0.88 : phase === 'casting' ? 0.56 : 0.22;
    const tension = clamp(tensionRaw !== null ? Math.max(tensionRaw, phaseTension * 0.7) : phaseTension, 0, 1);

    const dist = Math.hypot(x1 - x0, y1 - y0);
    if (dist < 2) return;

    // Weighted steel catenary curve tightening dynamically under load
    const sway = Math.sin(t * 2.4 + slot * 1.7) * (1 - tension) * 5.5;
    const sag = lerp(Math.min(34, dist * 0.14), 3.2, easeOutCubic(tension));
    const cx = (x0 + x1) * 0.5 + sway;
    const cy = (y0 + y1) * 0.5 + sag;
    const vibAmp = tension > 0.6 ? (tension - 0.6) * 4.4 : 0;

    const { pts, totalLen } = _buildQuadCurveSamples(x0, y0, cx, cy, x1, y1, 28, vibAmp, t, slot * 2.1);

    const cablePath = new Path2D();
    cablePath.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) cablePath.lineTo(pts[i].x, pts[i].y);

    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';

    // 1. Subtle sonar-telemetry outer aura (stronger when tense/biting)
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = PAL.sonarBright;
    g.globalAlpha = 0.14 + tension * 0.26;
    g.lineWidth = 7.4 + tension * 2.4;
    g.stroke(cablePath);
    g.restore();

    // 2. Crisp dark-indigo anime outer contour
    g.strokeStyle = PAL.ink;
    g.lineWidth = 5.6;
    g.stroke(cablePath);

    // 3. Heavy gunmetal-titanium steel cable body
    g.strokeStyle = PAL.steelMid;
    g.lineWidth = 3.4;
    g.stroke(cablePath);

    // 4. Shifted top-lit metallic chrome ridge
    g.strokeStyle = PAL.steelHi;
    g.lineWidth = 1.25;
    g.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const hx = p.x - p.nx * 0.72;
      const hy = p.y - p.ny * 0.72;
      if (i === 0) g.moveTo(hx, hy);
      else g.lineTo(hx, hy);
    }
    g.stroke();

    // 5. Braided helical steel wire-rope cross-hatches along the span
    const braidPitch = 7.2;
    const braidCount = Math.floor(totalLen / braidPitch);
    let idx = 0;
    g.strokeStyle = PAL.steelDark;
    g.lineWidth = 1.15;
    g.beginPath();
    for (let b = 1; b < braidCount; b++) {
      const targetS = b * braidPitch;
      while (idx < pts.length - 2 && pts[idx + 1].s < targetS) idx++;
      const a = pts[idx];
      const bPt = pts[idx + 1];
      const segS = Math.max(0.001, bPt.s - a.s);
      const f = clamp((targetS - a.s) / segS, 0, 1);
      const u = lerp(a.u, bPt.u, f);
      // Skip the hazard sleeve zone near bobber swivel
      if (u > 0.82 && u < 0.96) continue;
      const px = lerp(a.x, bPt.x, f);
      const py = lerp(a.y, bPt.y, f);
      const nx = a.nx;
      const ny = a.ny;
      const tx = a.tx;
      const ty = a.ty;
      // Diagonal braided wire groove
      g.moveTo(px - nx * 1.5 - tx * 1.4, py - ny * 1.5 - ty * 1.4);
      g.lineTo(px + nx * 1.5 + tx * 1.4, py + ny * 1.5 + ty * 1.4);
    }
    g.stroke();

    // 6. Yellow-black hazard tension sleeve & brass swivel clasp near the bobber (u in 0.83..0.96)
    if (totalLen > 52) {
      const sStart = Math.floor(pts.length * 0.82);
      const sEnd = Math.min(pts.length - 1, Math.floor(pts.length * 0.94));
      if (sEnd > sStart) {
        const sleevePath = new Path2D();
        sleevePath.moveTo(pts[sStart].x, pts[sStart].y);
        for (let i = sStart + 1; i <= sEnd; i++) sleevePath.lineTo(pts[i].x, pts[i].y);

        // Dark ink casing of tension sleeve
        g.strokeStyle = PAL.ink;
        g.lineWidth = 8.4;
        g.stroke(sleevePath);

        // Bright industrial yellow base
        g.strokeStyle = PAL.brassMain;
        g.lineWidth = 5.4;
        g.stroke(sleevePath);

        // Crisp black hazard stripes clipped smoothly along sleeve tangent
        g.strokeStyle = PAL.ink;
        g.lineWidth = 2.0;
        g.beginPath();
        for (let i = sStart; i < sEnd; i++) {
          const p = pts[i];
          const midX = (p.x + pts[i + 1].x) * 0.5;
          const midY = (p.y + pts[i + 1].y) * 0.5;
          g.moveTo(midX - p.nx * 2.5 - p.tx * 1.6, midY - p.ny * 2.5 - p.ty * 1.6);
          g.lineTo(midX + p.nx * 2.5 + p.tx * 1.6, midY + p.ny * 2.5 + p.ty * 1.6);
        }
        g.stroke();

        // Brass compression ferrules at both ends of hazard collar
        for (const fIdx of [sStart, sEnd]) {
          const fp = pts[fIdx];
          g.save();
          g.translate(fp.x, fp.y);
          g.rotate(Math.atan2(fp.ty, fp.tx));
          g.fillStyle = PAL.brassHi;
          g.strokeStyle = PAL.ink;
          g.lineWidth = 1.5;
          g.beginPath();
          g.roundRect(-2.4, -4.1, 4.8, 8.2, 2);
          g.fill();
          g.stroke();
          g.restore();
        }

        // Brass swivel clasp ring right above bobber eye
        const swPt = pts[Math.min(pts.length - 1, sEnd + 1)];
        g.save();
        g.translate(swPt.x, swPt.y);
        g.rotate(Math.atan2(swPt.ty, swPt.tx));
        g.fillStyle = PAL.brassMain;
        g.strokeStyle = PAL.ink;
        g.lineWidth = 1.6;
        g.beginPath();
        g.ellipse(3.4, 0, 4.2, 2.7, 0, 0, TAU);
        g.fill();
        g.stroke();
        g.fillStyle = PAL.steelDark;
        g.beginPath();
        g.ellipse(3.4, 0, 1.8, 1.0, 0, 0, TAU);
        g.fill();
        g.restore();
      }
    }

    // 7. Subtle emerald sonar-telemetry pulses sliding down the cable toward the deep!
    const pulseSpeed = phase === 'biting' ? 1.55 : 0.58;
    const pulseCount = phase === 'biting' ? 3 : 2;
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < pulseCount; k++) {
      const headU = (t * pulseSpeed + k / pulseCount + slot * 0.31) % 1;
      const tailU = Math.max(0, headU - 0.14);
      const fade = Math.sin(headU * Math.PI);
      if (fade < 0.04) continue;

      const i0 = Math.floor(tailU * (pts.length - 1));
      const i1 = Math.min(pts.length - 1, Math.ceil(headU * (pts.length - 1)));
      if (i1 <= i0) continue;

      const pStart = pts[i0];
      const pEnd = pts[i1];
      const grad = g.createLinearGradient(pStart.x, pStart.y, pEnd.x, pEnd.y);
      grad.addColorStop(0, 'rgba(66, 245, 180, 0)');
      grad.addColorStop(0.65, PAL.sonarBright);
      grad.addColorStop(1, PAL.sonarCore);

      g.strokeStyle = grad;
      g.globalAlpha = 0.85 * fade;
      g.lineWidth = 4.6 + tension * 1.8;
      g.beginPath();
      g.moveTo(pts[i0].x, pts[i0].y);
      for (let i = i0 + 1; i <= i1; i++) g.lineTo(pts[i].x, pts[i].y);
      g.stroke();

      // Pinpoint telemetry packet core bead at leading tip
      g.fillStyle = PAL.sonarCore;
      g.globalAlpha = 0.95 * fade;
      g.beginPath();
      g.arc(pEnd.x, pEnd.y, 2.7 + tension * 1.2, 0, TAU);
      g.fill();
    }
    g.restore();

    g.restore();
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  3. CUSTOM BOBBER AURA: Glowing Brass & Emerald Deep-Sea Sonar Buoy Beacon
  // ═════════════════════════════════════════════════════════════════════════
  function drawBobber(g, x, y, opts = {}) {
    const t = typeof opts.t === 'number' ? opts.t : state.t;
    const phase = opts.phase || 'waiting';
    const waitProgress = clamp(opts.waitProgress ?? 0, 0, 1);
    const slot = opts.slot || 0;
    if (phase === 'idle' || phase === 'casting') return;
    const isBiting = phase === 'biting';

    g.save();

    const waterY = y + 6;
    const radarRx = isBiting ? 44 : 36 + waitProgress * 6;
    const radarRy = radarRx * 0.36;
    const sweepAng = t * (isBiting ? 5.2 : 2.35) + slot * 1.8;

    // 1. Soft underwater emerald-phosphor glow pool beneath the buoy
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.translate(x, waterY);
    g.scale(1, 0.36);
    const poolR = radarRx * 1.12;
    const rg = g.createRadialGradient(0, 0, 3, 0, 0, poolR);
    rg.addColorStop(0, isBiting ? 'rgba(255, 224, 120, 0.65)' : 'rgba(180, 255, 232, 0.52)');
    rg.addColorStop(0.45, 'rgba(66, 245, 180, 0.28)');
    rg.addColorStop(1, 'rgba(10, 122, 124, 0)');
    g.fillStyle = rg;
    g.beginPath();
    g.arc(0, 0, poolR, 0, TAU);
    g.fill();
    g.restore();

    // 2. Rotating Radar Sweep Wedge projected onto the water surface
    g.save();
    g.translate(x, waterY);
    g.scale(1, 0.36);

    // Subtle engraved sonar concentric calibration rings & compass ticks
    g.strokeStyle = 'rgba(66, 245, 180, 0.38)';
    g.lineWidth = 1.4;
    g.beginPath();
    g.arc(0, 0, radarRx * 0.56, 0, TAU);
    g.stroke();
    g.strokeStyle = 'rgba(66, 245, 180, 0.56)';
    g.lineWidth = 1.7;
    g.beginPath();
    g.arc(0, 0, radarRx, 0, TAU);
    g.stroke();

    // Compass tick dashes around outer radar bezel
    g.strokeStyle = 'rgba(220, 255, 242, 0.6)';
    g.lineWidth = 1.4;
    g.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const rIn = i % 3 === 0 ? radarRx * 0.84 : radarRx * 0.91;
      g.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
      g.lineTo(Math.cos(a) * radarRx, Math.sin(a) * radarRx);
    }
    g.stroke();

    // Layered volumetric rotating radar phosphor wedge (6 smooth trailing slices)
    g.save();
    g.globalCompositeOperation = 'lighter';
    const wedgeSpan = 1.18;
    const slices = 6;
    for (let s = 0; s < slices; s++) {
      const f0 = s / slices;
      const f1 = (s + 1) / slices;
      const a0 = sweepAng - wedgeSpan * f1;
      const a1 = sweepAng - wedgeSpan * f0;
      const alpha = (1 - f0) * (1 - f0) * (isBiting ? 0.58 : 0.42);
      g.fillStyle = s === 0 ? PAL.sonarCore : PAL.sonarBright;
      g.globalAlpha = alpha;
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, radarRx, a0, a1);
      g.closePath();
      g.fill();
    }

    // Crisp leading sweep beam ray + tip glint
    g.globalAlpha = 0.95;
    g.strokeStyle = PAL.sonarCore;
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(sweepAng) * radarRx, Math.sin(sweepAng) * radarRx);
    g.stroke();

    // Tiny sonar echo blips that flare when the rotating beam sweeps across them
    for (let b = 0; b < 2; b++) {
      const ba = 0.8 + b * 2.55 + slot * 1.1;
      const br = radarRx * (0.48 + b * 0.26);
      const diff = ((sweepAng - ba) % TAU + TAU) % TAU;
      if (diff < 1.55) {
        const blipA = 1 - diff / 1.55;
        g.fillStyle = isBiting ? PAL.amberCore : PAL.sonarCore;
        g.globalAlpha = blipA * 0.92;
        g.beginPath();
        g.arc(Math.cos(ba) * br, Math.sin(ba) * br, 3.2 * blipA + 1.2, 0, TAU);
        g.fill();
      }
    }
    g.restore();
    g.restore();

    // 3. Pulsing Concentric Emerald Ping Rings expanding across water surface
    const pingRate = isBiting ? 1.35 : 0.62;
    for (let i = 0; i < 2; i++) {
      const k = (t * pingRate + i * 0.5 + slot * 0.25) % 1;
      drawAnimeRipple(g, x, waterY, radarRx * 1.65, radarRy * 1.65, k, {
        color: isBiting ? PAL.amberCore : PAL.sonarCore,
        accent: isBiting ? PAL.amberBright : PAL.sonarBright,
        lw: isBiting ? 2.8 : 2.1,
        doubleRing: false,
      });
    }

    // 4. Waterline foam collar & brass stabilization rim anchoring buoy
    g.strokeStyle = 'rgba(230, 255, 247, 0.78)';
    g.lineWidth = 1.8;
    g.beginPath();
    g.ellipse(x, waterY + 1, 16, 5.4, 0, 0.15, Math.PI - 0.15);
    g.stroke();

    // 5. Tiny blinking amber warning strobe & brass antenna beacon atop the buoy!
    const strobeY = y - 24;
    const pulseWave = Math.sin(t * (isBiting ? 19.0 : 5.4) + slot * 2.1);
    const strobe = Math.pow(Math.max(0, pulseWave), isBiting ? 2.5 : 5.0);

    // Compact brass beacon spire protruding cleanly above bobber.webp top eye-ring
    g.strokeStyle = PAL.ink;
    g.lineWidth = 3.4;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x, y - 18);
    g.lineTo(x, strobeY);
    g.stroke();
    g.strokeStyle = PAL.brassMain;
    g.lineWidth = 1.6;
    g.stroke();

    // Glass strobe bulb
    const bulbCol = isBiting ? PAL.amberAlert : PAL.amberBright;
    g.fillStyle = strobe > 0.35 ? PAL.amberCore : bulbCol;
    g.strokeStyle = PAL.ink;
    g.lineWidth = 1.4;
    g.beginPath();
    g.arc(x, strobeY, 2.9, 0, TAU);
    g.fill();
    g.stroke();

    // Additive warning strobe flash + crisp 4-point anime star flare
    if (strobe > 0.08) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      const glowR = (10 + strobe * 14) * (isBiting ? 1.3 : 1);
      const sg = g.createRadialGradient(x, strobeY, 0, x, strobeY, glowR);
      sg.addColorStop(0, PAL.amberCore);
      sg.addColorStop(0.4, bulbCol);
      sg.addColorStop(1, 'rgba(255, 160, 20, 0)');
      g.globalAlpha = 0.85 * strobe;
      g.fillStyle = sg;
      g.beginPath();
      g.arc(x, strobeY, glowR, 0, TAU);
      g.fill();

      // Razor 4-point strobe star cross
      const arm = (7 + strobe * 10) * (isBiting ? 1.25 : 1);
      g.fillStyle = PAL.amberCore;
      g.globalAlpha = 0.92 * strobe;
      g.beginPath();
      g.moveTo(x, strobeY - arm);
      g.quadraticCurveTo(x + 1.2, strobeY - 1.2, x + arm * 0.85, strobeY);
      g.quadraticCurveTo(x + 1.2, strobeY + 1.2, x, strobeY + arm);
      g.quadraticCurveTo(x - 1.2, strobeY + 1.2, x - arm * 0.85, strobeY);
      g.quadraticCurveTo(x - 1.2, strobeY - 1.2, x, strobeY - arm);
      g.closePath();
      g.fill();
      g.restore();
    }

    g.restore();
    // Return false so host stageCanvas draws the bobber.webp sprite cleanly!
    return false;
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  4. BACK LAYER: 2pc Sonar Waves, 4pc X-Ray Silhouettes + Lock HUD, 7pc Rig
  // ═════════════════════════════════════════════════════════════════════════
  function drawBack(g, W, H, ctx = {}) {
    const tierCount = ctx.tierCount ?? 0;
    if (tierCount < 2) return;

    const t = typeof ctx.t === 'number' ? ctx.t : state.t;
    const waterPx = _px(ctx.waterY, H, 0.66);
    const dockX = _px(ctx.dockX, W, 0.23);
    const dockY = _px(ctx.dockY, H, 0.60);
    const sc = ctx.actorScale || clamp(W / 760, 0.78, 1.26);
    const anchor = _getActiveLineAnchor(ctx, W, H, waterPx);

    // ─── UNDERWATER SONAR & X-RAY LAYER (clipped strictly to water region) ──
    g.save();
    g.beginPath();
    g.rect(0, waterPx - 4, W, H - waterPx + 8);
    g.clip();

    // 2pc+: Volumetric Deep-Sea Sonar Sweep Waves + Depth Grid + Micro-Bubbles
    _drawUnderwaterSonar2pc(g, W, H, waterPx, t);

    // 4pc+: Illuminated Translucent Abyssal Silhouettes + Anime Tactical Lock-On HUD
    if (tierCount >= 4) {
      _drawUnderwaterTargets4pc(g, W, H, waterPx, t, anchor, sc);
    }

    g.restore();

    // 7pc+: Heavy Industrial Anime Hydraulic Mecha Winch Rig anchored behind Koma on dock!
    if (tierCount >= 7) {
      _drawTitanMechaWinchRig7pc(g, dockX, dockY, sc, t, anchor, ctx.mainTip);
    }
  }

  // ─── 2pc+: Volumetric Underwater Sonar Sweep Waves & Depth Grid ──────────
  function _drawUnderwaterSonar2pc(g, W, H, waterPx, t) {
    // 1. Subtle deep-sea acoustic sheen right below water meniscus
    g.save();
    const topWash = g.createLinearGradient(0, waterPx, 0, waterPx + 24);
    topWash.addColorStop(0, 'rgba(66, 245, 180, 0.22)');
    topWash.addColorStop(1, 'rgba(10, 122, 124, 0)');
    g.fillStyle = topWash;
    g.fillRect(W * 0.24, waterPx, W * 0.76, 24);
    g.restore();

    // 2. Volumetric Expanding Sonar Waves with revealed curved depth-grid graduations
    for (let i = 0; i < state.sonarWaves.length; i++) {
      const sw = state.sonarWaves[i];
      const k = clamp(sw.t / sw.dur, 0, 1);
      const exp = easeOutCubic(k);
      const rx = 18 + exp * sw.maxR;
      const ry = rx * 0.44;
      const fade = (1 - easeInCubic(clamp((k - 0.15) / 0.85, 0, 1))) * clamp(k * 9, 0, 1) * sw.intensity;
      if (fade <= 0.01) continue;

      const waveCol = sw.alert ? PAL.amberBright : PAL.sonarBright;
      const coreCol = sw.alert ? PAL.amberCore : PAL.sonarCore;

      g.save();
      g.translate(sw.x, sw.y);

      // Volumetric trailing emerald-cyan phosphor band (elliptical ring gradient via scaled radial)
      g.save();
      g.scale(1, 0.44);
      g.globalCompositeOperation = 'lighter';
      const innerStop = clamp(1 - 0.34 * (1 - k * 0.35), 0.25, 0.94);
      const rg = g.createRadialGradient(0, 0, rx * innerStop, 0, 0, rx);
      rg.addColorStop(0, 'rgba(21, 201, 140, 0)');
      rg.addColorStop(0.68, sw.alert ? `rgba(255, 178, 36, ${0.22 * fade})` : `rgba(66, 245, 180, ${0.24 * fade})`);
      rg.addColorStop(0.95, sw.alert ? `rgba(255, 247, 204, ${0.46 * fade})` : `rgba(184, 255, 234, ${0.44 * fade})`);
      rg.addColorStop(1, 'rgba(66, 245, 180, 0)');
      g.fillStyle = rg;
      g.beginPath();
      g.arc(0, 0, rx, 0, TAU);
      g.fill();

      // Depth-grid arc graduations illuminated strictly inside the wave sweep band!
      g.strokeStyle = coreCol;
      g.globalAlpha = 0.52 * fade;
      g.lineWidth = 1.5;
      const tickCount = 24;
      g.beginPath();
      for (let m = 0; m < tickCount; m++) {
        const a = (m / tickCount) * TAU;
        const major = m % 3 === 0;
        const rIn = rx * (major ? 0.86 : 0.92);
        g.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
        g.lineTo(Math.cos(a) * rx * 0.985, Math.sin(a) * rx * 0.985);
      }
      g.stroke();

      // Secondary inner calibration dashed arc trailing the crest
      g.setLineDash([7, 9]);
      g.strokeStyle = waveCol;
      g.globalAlpha = 0.42 * fade;
      g.lineWidth = 1.4;
      g.beginPath();
      g.arc(0, 0, rx * 0.82, 0, TAU);
      g.stroke();
      g.setLineDash([]);
      g.restore();

      // Razor-crisp bright phosphor leading crest
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = waveCol;
      g.globalAlpha = 0.65 * fade;
      g.lineWidth = 4.2 * (1 - k * 0.55);
      g.beginPath();
      g.ellipse(0, 0, rx, ry, 0, 0, TAU);
      g.stroke();

      g.strokeStyle = coreCol;
      g.globalAlpha = 0.92 * fade;
      g.lineWidth = 1.7 * (1 - k * 0.45);
      g.beginPath();
      g.ellipse(0, 0, rx, ry, 0, 0, TAU);
      g.stroke();
      g.restore();

      g.restore();
    }

    // 3. Subtle rising abyssal micro-bubbles catching sonar emerald rim-light
    for (let i = 0; i < state.bubbles.length; i++) {
      const b = state.bubbles[i];
      const bx = b.x + Math.sin(t * 2.6 + b.ph) * b.wobble;
      const by = b.y;
      const fadeTop = clamp((by - waterPx) / 28, 0, 1);
      if (fadeTop <= 0.02) continue;

      g.save();
      g.globalAlpha = (0.36 + b.lit * 0.58) * fadeTop;
      g.fillStyle = b.lit > 0.25 ? 'rgba(130, 255, 224, 0.34)' : 'rgba(180, 246, 255, 0.18)';
      g.strokeStyle = b.lit > 0.25 ? PAL.sonarCore : 'rgba(160, 245, 240, 0.72)';
      g.lineWidth = b.lit > 0.25 ? 1.5 : 1.05;
      g.beginPath();
      g.arc(bx, by, b.r, 0, TAU);
      g.fill();
      g.stroke();

      // Tiny anime highlight dot
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(bx - b.r * 0.32, by - b.r * 0.32, Math.max(0.6, b.r * 0.26), 0, TAU);
      g.fill();
      g.restore();
    }
  }

  // ─── 4pc+: X-Ray Phosphor Underwater Silhouettes & Tactical Lock-On HUD ──
  function _drawUnderwaterTargets4pc(g, W, H, waterPx, t, anchor, sc) {
    const waterSpan = Math.max(60, H - waterPx);

    // 1. Render all 3 giant underwater silhouettes when illuminated by sonar sweep
    for (let i = 0; i < state.targets.length; i++) {
      const tg = state.targets[i];
      if (tg.reveal <= 0.05) continue;

      const tgx = tg.xNorm * W;
      const tgy = waterPx + tg.yFrac * waterSpan + Math.sin(t * 1.5 + tg.ph) * 5;
      const isLocked = tg.id === state.hud.targetId;
      const rev = clamp(tg.reveal, 0, 1);
      const len = tg.size * clamp(W / 920, 0.75, 1.25);

      g.save();
      g.translate(tgx, tgy);
      if (tg.kind !== 'chest' && tg.dir < 0) {
        g.scale(-1, 1);
      } else if (tg.kind === 'chest') {
        g.rotate(Math.sin(t * 1.1 + tg.ph) * 0.08);
      }

      let silPath;
      if (tg.kind === 'leviathan') {
        silPath = _buildLeviathanPath(len, t, tg.ph).path;
      } else if (tg.kind === 'whale') {
        silPath = _buildWhalePath(len, t, tg.ph).path;
      } else {
        silPath = _buildChestPath(len);
      }

      // Layer A: Translucent deep-ocean shadow silhouette mass
      g.fillStyle = isLocked ? `rgba(6, 52, 58, ${0.46 * rev})` : `rgba(8, 42, 56, ${0.34 * rev})`;
      g.fill(silPath);

      // Layer B: Clipped internal radar-phosphor bathymetric wireframe scan ribs!
      g.save();
      g.clip(silPath);
      g.globalCompositeOperation = 'lighter';

      // Horizontal CRT sonar scanline sheen inside the silhouette
      const scanGrad = g.createLinearGradient(-len * 0.6, -len * 0.25, len * 0.6, len * 0.25);
      scanGrad.addColorStop(0, `rgba(21, 201, 140, ${0.14 * rev})`);
      scanGrad.addColorStop(0.5, `rgba(66, 245, 180, ${(0.28 + tg.pulse * 0.28) * rev})`);
      scanGrad.addColorStop(1, `rgba(21, 201, 140, ${0.12 * rev})`);
      g.fillStyle = scanGrad;
      g.fill(silPath);

      // Curved structural wireframe ribs / echo rings
      g.strokeStyle = PAL.sonarBright;
      g.globalAlpha = (0.42 + tg.pulse * 0.42) * rev;
      g.lineWidth = 1.15;
      g.beginPath();
      if (tg.kind === 'chest') {
        // Vaulted lid bands & central lock diamond
        g.moveTo(-len * 0.6, -len * 0.06);
        g.lineTo(len * 0.6, -len * 0.06);
        g.moveTo(-len * 0.26, -len * 0.45);
        g.lineTo(-len * 0.24, len * 0.48);
        g.moveTo(len * 0.26, -len * 0.45);
        g.lineTo(len * 0.24, len * 0.48);
      } else {
        // Organic curved spine + anatomical cross-section sonar ribs
        g.moveTo(-len * 0.46, 0);
        g.quadraticCurveTo(0, -len * 0.04, len * 0.44, 0);
        for (let r = -3; r <= 3; r++) {
          const rx = r * len * 0.11;
          const rySpan = len * (0.17 - Math.abs(r) * 0.025);
          g.moveTo(rx, -rySpan);
          g.quadraticCurveTo(rx + len * 0.04, 0, rx, rySpan);
        }
      }
      g.stroke();

      // Sweeping internal phosphor highlight pulse bar when pinged
      if (tg.pulse > 0.05) {
        const barX = lerp(-len * 0.7, len * 0.7, 1 - tg.pulse);
        g.fillStyle = PAL.sonarCore;
        g.globalAlpha = tg.pulse * 0.55;
        g.beginPath();
        g.moveTo(barX - 8, -len * 0.4);
        g.lineTo(barX + 6, -len * 0.4);
        g.lineTo(barX - 4, len * 0.4);
        g.lineTo(barX - 18, len * 0.4);
        g.closePath();
        g.fill();
      }
      g.restore();

      // Layer C: Glowing emerald phosphor outer wireframe contour
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = PAL.sonarBright;
      g.globalAlpha = (0.48 + tg.pulse * 0.45) * rev;
      g.lineWidth = 3.8;
      g.stroke(silPath);

      g.strokeStyle = PAL.sonarCore;
      g.globalAlpha = (0.78 + tg.pulse * 0.22) * rev;
      g.lineWidth = 1.4;
      g.stroke(silPath);

      // Glowing bioluminescent eye / keyhole core beacon inside target
      const eyeX = tg.kind === 'chest' ? 0 : len * 0.34;
      const eyeY = tg.kind === 'chest' ? -len * 0.04 : -len * 0.02;
      g.fillStyle = isLocked && state.hud.alertFlash > 0.2 ? PAL.amberCore : PAL.sonarCore;
      g.globalAlpha = (0.85 + Math.sin(t * 7 + tg.ph) * 0.15) * rev;
      g.beginPath();
      g.arc(eyeX, eyeY, tg.kind === 'chest' ? 3.2 : 2.6, 0, TAU);
      g.fill();
      g.restore();

      g.restore();
    }

    // 2. Anime Tactical Lock-On HUD snapping smoothly onto the largest underwater shadow!
    const lockedTarget = state.targets.find((tg) => tg.id === state.hud.targetId) || state.targets[0];
    const hx = state.hud.x;
    const hy = state.hud.y;
    const alert = anchor.phase === 'biting' || state.hud.alertFlash > 0.2;
    const hudMain = alert ? PAL.amberBright : PAL.sonarBright;
    const hudCore = alert ? PAL.amberCore : PAL.sonarCore;
    const hudAccent = alert ? PAL.amberAlert : PAL.sonarMid;
    const baseR = (lockedTarget.kind === 'chest' ? 28 : 38) * clamp(sc, 0.82, 1.18) * (1.14 - state.hud.lockTight * 0.18);

    // 2a. Target Vector Telemetry Beam connecting Bobber -> Locked Silhouette!
    if (anchor.active) {
      const bx = anchor.x;
      const by = Math.max(waterPx, anchor.y + 4);
      const dx = hx - bx;
      const dy = hy - by;
      const dist = Math.hypot(dx, dy);
      if (dist > 16) {
        const mx = (bx + hx) * 0.5;
        const my = (by + hy) * 0.5 + 14;
        g.save();
        g.globalCompositeOperation = 'lighter';

        // Outer soft telemetry beam
        g.strokeStyle = hudMain;
        g.globalAlpha = 0.28;
        g.lineWidth = 4.6;
        g.beginPath();
        g.moveTo(bx, by);
        g.quadraticCurveTo(mx, my, hx, hy);
        g.stroke();

        // Animated dashed tactical vector line
        g.setLineDash([8, 6]);
        g.lineDashOffset = -t * (alert ? 58 : 28);
        g.strokeStyle = hudCore;
        g.globalAlpha = 0.88;
        g.lineWidth = 1.65;
        g.beginPath();
        g.moveTo(bx, by);
        g.quadraticCurveTo(mx, my, hx, hy);
        g.stroke();
        g.setLineDash([]);

        // Sliding directional lock chevrons gliding down the vector beam
        for (let c = 0; c < 3; c++) {
          const u = (t * (alert ? 1.4 : 0.65) + c / 3) % 1;
          const inv = 1 - u;
          const cx = inv * inv * bx + 2 * inv * u * mx + u * u * hx;
          const cy = inv * inv * by + 2 * inv * u * my + u * u * hy;
          const tx = 2 * inv * (mx - bx) + 2 * u * (hx - mx);
          const ty = 2 * inv * (my - by) + 2 * u * (hy - my);
          const ang = Math.atan2(ty, tx);
          g.save();
          g.translate(cx, cy);
          g.rotate(ang);
          g.strokeStyle = hudCore;
          g.globalAlpha = Math.sin(u * Math.PI) * 0.92;
          g.lineWidth = 1.8;
          g.beginPath();
          g.moveTo(-4, -3.5);
          g.lineTo(2, 0);
          g.lineTo(-4, 3.5);
          g.stroke();
          g.restore();
        }
        g.restore();
      }
    }

    // 2b. Rotating Segmented Circular Rangefinder Rings & Chamfered Corner Brackets
    g.save();
    g.translate(hx, hy);
    g.globalCompositeOperation = 'lighter';

    // Outer segmented azimuth ring (rotating clockwise)
    g.save();
    g.rotate(state.hud.rotOuter);
    g.strokeStyle = hudMain;
    g.lineWidth = 2.0;
    g.globalAlpha = 0.82;
    for (let s = 0; s < 4; s++) {
      const a0 = (s * Math.PI) * 0.5 + 0.16;
      const a1 = (s * Math.PI) * 0.5 + Math.PI * 0.5 - 0.16;
      g.beginPath();
      g.arc(0, 0, baseR, a0, a1);
      g.stroke();

      // Precision degree ticks protruding outside each arc
      const am = (a0 + a1) * 0.5;
      g.beginPath();
      g.moveTo(Math.cos(am) * (baseR - 2), Math.sin(am) * (baseR - 2));
      g.lineTo(Math.cos(am) * (baseR + 6), Math.sin(am) * (baseR + 6));
      g.stroke();
    }
    g.restore();

    // Inner counter-rotating precision rangefinder arcs
    g.save();
    g.rotate(state.hud.rotInner);
    const innerR = baseR * 0.68;
    g.strokeStyle = hudCore;
    g.lineWidth = 1.5;
    g.globalAlpha = 0.88;
    for (let s = 0; s < 3; s++) {
      const a0 = (s / 3) * TAU + 0.25;
      const a1 = ((s + 1) / 3) * TAU - 0.52;
      g.beginPath();
      g.arc(0, 0, innerR, a0, a1);
      g.stroke();
    }

    // Center diamond lock pip + cardinal crosshairs
    const chGap = innerR * 0.34;
    const chLen = innerR * 0.72;
    g.strokeStyle = hudAccent;
    g.lineWidth = 1.3;
    g.beginPath();
    g.moveTo(-chLen, 0); g.lineTo(-chGap, 0);
    g.moveTo(chGap, 0); g.lineTo(chLen, 0);
    g.moveTo(0, -chLen); g.lineTo(0, -chGap);
    g.moveTo(0, chGap); g.lineTo(0, chLen);
    g.stroke();
    g.restore();

    // 4 Sleek Chamfered Aerospace Corner Brackets (custom beveled L-wings, ZERO strokeRect!)
    g.save();
    const brSpin = Math.sin(t * 1.6) * 0.08 + (alert ? Math.sin(t * 24) * 0.03 : 0);
    g.rotate(brSpin);
    const brDist = baseR * 1.12;
    const wing = baseR * 0.34;
    const chamfer = 4.5;
    for (let c = 0; c < 4; c++) {
      g.save();
      g.rotate(c * Math.PI * 0.5 + Math.PI * 0.25);
      // Outer glowing chamfered chevron bracket
      g.strokeStyle = hudCore;
      g.lineWidth = 2.4;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.globalAlpha = 0.94;
      g.beginPath();
      g.moveTo(brDist - wing * 0.6, -wing);
      g.lineTo(brDist - chamfer, -chamfer);
      g.lineTo(brDist, 0);
      g.lineTo(brDist - chamfer, chamfer);
      g.lineTo(brDist - wing * 0.6, wing);
      g.stroke();

      // Inner accent chevron pip
      g.fillStyle = hudMain;
      g.beginPath();
      g.moveTo(brDist + 4.5, 0);
      g.lineTo(brDist + 8.5, -2.8);
      g.lineTo(brDist + 8.5, 2.8);
      g.closePath();
      g.fill();
      g.restore();
    }
    g.restore();

    // Center diamond core lock reticle
    const cr = 4.2 + (alert ? Math.sin(t * 20) * 1.2 : 0);
    g.fillStyle = hudCore;
    g.globalAlpha = 0.9;
    g.beginPath();
    g.moveTo(0, -cr);
    g.lineTo(cr, 0);
    g.lineTo(0, cr);
    g.lineTo(-cr, 0);
    g.closePath();
    g.fill();
    g.restore();

    // 2c. Technical Chamfered Depth & Target Readout Plate (custom beveled polygon)
    const placeLeft = hx > W * 0.74;
    const dirX = placeLeft ? -1 : 1;
    const tagX = clamp(hx + dirX * (baseR + 24), 108, W - 116);
    const tagY = clamp(hy - baseR * 0.62, waterPx + 18, H - 36);

    g.save();
    // Angled technical leader line from reticle ring to readout plate
    g.strokeStyle = hudCore;
    g.lineWidth = 1.5;
    g.globalAlpha = 0.85;
    g.beginPath();
    g.moveTo(hx + dirX * (baseR * 0.82), hy - baseR * 0.42);
    g.lineTo(tagX - dirX * 44, tagY);
    g.lineTo(tagX - dirX * 36, tagY);
    g.stroke();

    // Chamfered dark sonar telemetry strip (custom polygon path, never a plain rect)
    const pw = 96;
    const ph = 28;
    const px0 = placeLeft ? tagX - pw + 36 : tagX - 36;
    const py0 = tagY - ph * 0.5;
    const cut = 6;
    const badgePath = _buildChamferPoly([
      [px0 + cut, py0],
      [px0 + pw, py0],
      [px0 + pw, py0 + ph - cut],
      [px0 + pw - cut, py0 + ph],
      [px0, py0 + ph],
      [px0, py0 + cut],
    ]);

    g.fillStyle = 'rgba(10, 26, 42, 0.76)';
    g.fill(badgePath);
    g.strokeStyle = hudMain;
    g.lineWidth = 1.4;
    g.stroke(badgePath);

    // Left vertical status accent bar inside chamfered strip
    g.fillStyle = alert ? PAL.amberAlert : PAL.sonarBright;
    g.beginPath();
    g.moveTo(px0 + 3, py0 + 5);
    g.lineTo(px0 + 6, py0 + 5);
    g.lineTo(px0 + 6, py0 + ph - 4);
    g.lineTo(px0 + 3, py0 + ph - 4);
    g.closePath();
    g.fill();

    // Crisp technical anime HUD typography
    g.font = '800 9px "Consolas", "SF Mono", "Segoe UI", monospace';
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.fillStyle = hudCore;
    g.fillText(alert ? 'LOCK // OVERDRIVE' : `LOCK // ${lockedTarget.code}`, px0 + 10, py0 + 4);

    g.font = '900 10px "Consolas", "SF Mono", "Segoe UI", monospace';
    g.fillStyle = alert ? PAL.amberCore : PAL.sonarBright;
    g.fillText(`DEPTH ${state.hud.depthDisplay}M`, px0 + 10, py0 + 14.5);

    // Mini animated signal strength bars on right side of strip
    for (let s = 0; s < 3; s++) {
      const barH = 4 + s * 3;
      const lit = alert || Math.sin(t * 6 - s * 0.9) > -0.3;
      g.fillStyle = lit ? hudCore : 'rgba(66, 245, 180, 0.25)';
      g.fillRect(px0 + pw - 16 + s * 4, py0 + ph - 5 - barH, 2.5, barH);
    }
    g.restore();
  }

  // ─── 7pc+: Heavy Industrial Anime Hydraulic Mecha Winch Rig on Dock ──────
  function _drawTitanMechaWinchRig7pc(g, dockX, dockY, sc, t, anchor, mainTip) {
    const rig = state.rig;
    const isBiting = anchor.phase === 'biting';
    const highLoad = isBiting || rig.strain > 0.2;

    // Subtle mechanical engine vibration tremor under high hydraulic pressure!
    const vibX = highLoad ? Math.sin(t * 72) * 1.15 * sc : 0;
    const vibY = highLoad ? Math.cos(t * 64) * 0.95 * sc : 0;

    // 1. Draw billowing white hydraulic cel-shaded steam plumes rising behind the rig
    for (let i = 0; i < state.steamPuffs.length; i++) {
      const sp = state.steamPuffs[i];
      const k = clamp(sp.t / sp.dur, 0, 1);
      const grow = easeOutBack(clamp(k / 0.22, 0, 1));
      const fade = 1 - easeInCubic(clamp((k - 0.5) / 0.5, 0, 1));
      const r = sp.size * grow * (0.75 + k * 0.55);
      if (r > 1 && fade > 0.02) {
        drawCelCloud(g, sp.x, sp.y, r, {
          fill: PAL.steamHi,
          shade: sp.shade,
          rim: '#ffffff',
          outline: PAL.ink,
          lw: Math.max(1.1, 1.9 * fade),
          lobes: sp.lobes,
          seed: sp.seed,
          alpha: 0.92 * fade,
        });
      }
    }

    g.save();
    g.translate(dockX - 24 * sc + vibX, dockY + 2 * sc + vibY);
    g.scale(sc, sc);
    g.lineJoin = 'round';
    g.lineCap = 'round';

    // ── A. Ground Contact Shadow & Heavy Deck Anchor Outrigger Plinth ──
    g.fillStyle = 'rgba(29, 26, 74, 0.28)';
    g.beginPath();
    g.ellipse(-2, 2, 34, 8, 0, 0, TAU);
    g.fill();

    // Rear angled hydraulic stabilizer claw bolted to dock deck
    const clawPath = _buildChamferPoly([
      [-34, 2],
      [-26, -11],
      [-10, -14],
      [18, -14],
      [28, -4],
      [28, 2],
    ]);
    drawInkShape(g, clawPath, {
      fill: PAL.steelMid,
      shade: PAL.steelDark,
      outline: PAL.ink,
      lw: 2.5,
      offset: 3.0,
      rim: PAL.steelHi,
    });

    // Yellow-gold armored deck clamp collar + bolts
    const clampPath = _buildChamferPoly([
      [-22, -10],
      [-14, -22],
      [12, -22],
      [20, -10],
    ]);
    drawInkShape(g, clampPath, {
      fill: PAL.brassMain,
      shade: PAL.brassShade,
      outline: PAL.ink,
      lw: 2.4,
      offset: 2.8,
      rim: PAL.brassHi,
    });
    _drawRivets(g, [[-26, -3], [-14, -3], [14, -3], [22, -3]], 1.5);

    // ── B. Rear Exhaust Manifold Stacks (Twin Industrial Steam Pipes) ──
    for (const [ex, ey, h] of [[-24, -54, 26], [-16, -60, 22]]) {
      g.save();
      g.translate(ex, ey);
      g.rotate(-0.32);
      const pipeP = new Path2D();
      pipeP.roundRect(-4.5, -h, 9, h, [3, 3, 2, 2]);
      drawInkShape(g, pipeP, {
        fill: PAL.steelMid,
        shade: PAL.steelDark,
        outline: PAL.ink,
        lw: 2.1,
        offset: 2.0,
        rim: PAL.steelHi,
      });
      // Brass heat-guard vent cap
      const capP = new Path2D();
      capP.roundRect(-5.8, -h - 3, 11.6, 5.5, 2);
      drawInkShape(g, capP, {
        fill: PAL.brassMain,
        shade: PAL.brassShade,
        outline: PAL.ink,
        lw: 1.9,
        offset: 1.6,
      });
      g.restore();
    }

    // ── C. Main Vertical Hydraulic Spine & Armored Shoulder Gantry ──
    const spineP = _buildChamferPoly([
      [-16, -18],
      [-20, -68],
      [-8, -82],
      [12, -80],
      [18, -56],
      [12, -18],
    ]);
    drawInkShape(g, spineP, {
      fill: PAL.brassMain,
      shade: PAL.brassShade,
      outline: PAL.ink,
      lw: 2.7,
      lightX: -0.7,
      lightY: -0.7,
      offset: 4.0,
      rim: PAL.brassHi,
    });

    // Clipped weathered hazard stripes & recessed gunmetal panel seams on shoulder armor
    g.save();
    g.clip(spineP);
    // Lower weathered diagonal hazard caution band
    g.fillStyle = PAL.ink;
    g.globalAlpha = 0.86;
    for (let s = -2; s <= 3; s++) {
      const sx = -24 + s * 11;
      g.beginPath();
      g.moveTo(sx, -20);
      g.lineTo(sx + 5.2, -20);
      g.lineTo(sx + 13.2, -33);
      g.lineTo(sx + 8, -33);
      g.closePath();
      g.fill();
    }
    g.globalAlpha = 1;
    // Recessed horizontal armor seam line
    g.strokeStyle = PAL.ink;
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(-22, -34);
    g.lineTo(20, -34);
    g.stroke();
    g.restore();

    // Brass rivets along shoulder armor flanges
    _drawRivets(g, [[-14, -70], [-6, -77], [8, -75], [-14, -40], [10, -40]], 1.45);

    // ── D. Articulated Overhead Hydraulic Crane Boom & Twin Chrome Pistons ──
    g.save();
    g.translate(4, -56);
    g.rotate(-0.32 + rig.flex * 0.9);

    const extPx = rig.pistonExt * 14;

    // D1. Lower Chrome Hydraulic Actuator Piston (telescoping chrome rod inside ribbed housing!)
    // Cylinder housing
    const cylLow = new Path2D();
    cylLow.roundRect(-2, 4, 24, 9.5, 3);
    drawInkShape(g, cylLow, {
      fill: PAL.steelMid,
      shade: PAL.steelDark,
      outline: PAL.ink,
      lw: 2.1,
      offset: 2.0,
      rim: PAL.steelHi,
    });
    // Gleaming chrome piston rod extending out of cylinder
    const rodLow = new Path2D();
    rodLow.roundRect(20, 6.2, 16 + extPx, 5.2, 2);
    drawInkShape(g, rodLow, {
      fill: PAL.steelHi,
      shade: PAL.steelMain,
      outline: PAL.ink,
      lw: 1.8,
      lightX: 0,
      lightY: -1,
      offset: 1.8,
    });
    // Brass seal collar ring on lower piston
    const sealLow = new Path2D();
    sealLow.roundRect(18, 2.8, 5, 12, 2);
    drawInkShape(g, sealLow, {
      fill: PAL.brassHi,
      shade: PAL.brassShade,
      outline: PAL.ink,
      lw: 1.7,
      offset: 1.5,
    });

    // D2. Upper Heavy Armored Hydraulic Boom Arm
    const boomP = _buildChamferPoly([
      [-10, -14],
      [44 + extPx * 0.45, -11],
      [54 + extPx, -4],
      [52 + extPx, 6],
      [38 + extPx * 0.45, 7],
      [-8, 6],
    ]);
    drawInkShape(g, boomP, {
      fill: PAL.brassMain,
      shade: PAL.brassShade,
      outline: PAL.ink,
      lw: 2.6,
      lightX: -0.4,
      lightY: -0.9,
      offset: 3.4,
      rim: PAL.brassHi,
    });

    // Upper twin chrome hydraulic stabilizer rod riding above the boom spine
    const cylUp = new Path2D();
    cylUp.roundRect(4, -20, 22, 7.2, 2.5);
    drawInkShape(g, cylUp, {
      fill: PAL.steelDark,
      shade: PAL.ink,
      outline: PAL.ink,
      lw: 1.9,
      offset: 1.5,
      rim: PAL.steelMain,
    });
    const rodUp = new Path2D();
    rodUp.roundRect(24, -18.5, 16 + extPx * 0.85, 4.2, 1.5);
    drawInkShape(g, rodUp, {
      fill: PAL.steelHi,
      shade: PAL.steelMain,
      outline: PAL.ink,
      lw: 1.6,
      offset: 1.4,
    });

    // Warning stripe chevron detail on boom mid-plate
    g.save();
    g.clip(boomP);
    g.fillStyle = PAL.ink;
    for (let k = 0; k < 3; k++) {
      const bx = 14 + k * 8.5;
      g.beginPath();
      g.moveTo(bx, -13);
      g.lineTo(bx + 4, -13);
      g.lineTo(bx + 0.5, 7);
      g.lineTo(bx - 3.5, 7);
      g.closePath();
      g.fill();
    }
    g.restore();

    // Boom-tip armored harpoon fairlead pulley wheel + triple-fluke guide tip!
    const tipX = 52 + extPx;
    const tipY = 0;

    // Harpoon spear guide head mounted on tip
    const harpoonTipP = _buildChamferPoly([
      [tipX - 2, -9],
      [tipX + 16, -2],
      [tipX + 6, 1],
      [tipX + 14, 7],
      [tipX - 2, 9],
    ]);
    drawInkShape(g, harpoonTipP, {
      fill: PAL.steelHi,
      shade: PAL.steelMid,
      outline: PAL.ink,
      lw: 2.1,
      offset: 2.0,
    });

    // Spinning fairlead pulley wheel at boom nose
    g.save();
    g.translate(tipX - 4, tipY);
    g.rotate(rig.winchAngle * 1.6);
    g.fillStyle = PAL.brassMain;
    g.strokeStyle = PAL.ink;
    g.lineWidth = 2.0;
    g.beginPath();
    g.arc(0, 0, 6.2, 0, TAU);
    g.fill();
    g.stroke();
    g.strokeStyle = PAL.brassDeep;
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(-4, 0); g.lineTo(4, 0);
    g.moveTo(0, -4); g.lineTo(0, 4);
    g.stroke();
    g.fillStyle = PAL.sonarBright;
    g.beginPath();
    g.arc(0, 0, 2.2, 0, TAU);
    g.fill();
    g.restore();

    g.restore(); // end articulated boom

    // ── E. Spinning Brass Cable Winch Drum (with coiled titanium steel cable) ──
    g.save();
    g.translate(-12, -45);
    // Steel cable coil visible slightly behind brass drum rim
    const spoolP = new Path2D();
    spoolP.roundRect(-14, -11, 20, 22, 4);
    drawInkShape(g, spoolP, {
      fill: PAL.steelMain,
      shade: PAL.steelDark,
      outline: PAL.ink,
      lw: 2.2,
      offset: 2.2,
    });
    // Coiled titanium wire-rope ridges
    g.strokeStyle = PAL.ink;
    g.lineWidth = 1.1;
    g.beginPath();
    for (let cy = -8; cy <= 8; cy += 3.2) {
      g.moveTo(-13, cy);
      g.lineTo(-4, cy + 1.2);
    }
    g.stroke();

    // Main rotating riveted brass winch wheel
    g.save();
    g.rotate(rig.winchAngle);
    const wheelP = new Path2D();
    wheelP.arc(0, 0, 14.5, 0, TAU);
    drawInkShape(g, wheelP, {
      fill: PAL.brassMain,
      shade: PAL.brassShade,
      outline: PAL.ink,
      lw: 2.4,
      offset: 2.4,
      rim: PAL.brassHi,
    });
    // 6 dark recessed drum spokes
    g.fillStyle = PAL.steelDark;
    g.strokeStyle = PAL.ink;
    g.lineWidth = 1.2;
    for (let s = 0; s < 6; s++) {
      const a = (s / 6) * TAU;
      g.beginPath();
      g.arc(Math.cos(a) * 8.2, Math.sin(a) * 8.2, 2.6, 0, TAU);
      g.fill();
      g.stroke();
    }
    // Center chrome hex axle nut
    g.fillStyle = PAL.steelHi;
    g.beginPath();
    g.arc(0, 0, 4.2, 0, TAU);
    g.fill();
    g.stroke();
    g.restore();
    g.restore();

    // ── F. Glowing Cyan-Emerald Pressure Gauge Reactor Core ──
    g.save();
    g.translate(4, -56);
    // Outer beveled brass pressure bezel
    const bezelP = new Path2D();
    bezelP.arc(0, 0, 11.2, 0, TAU);
    drawInkShape(g, bezelP, {
      fill: PAL.brassHi,
      shade: PAL.brassShade,
      outline: PAL.ink,
      lw: 2.3,
      offset: 2.0,
    });

    // Recessed glowing cyan-emerald pressure dial core
    const coreGrad = g.createRadialGradient(-2, -2, 1, 0, 0, 8.6);
    coreGrad.addColorStop(0, highLoad ? PAL.amberCore : PAL.sonarCore);
    coreGrad.addColorStop(0.55, highLoad ? PAL.amberBright : PAL.sonarBright);
    coreGrad.addColorStop(1, highLoad ? '#b01e3c' : PAL.sonarDeep);
    g.fillStyle = coreGrad;
    g.beginPath();
    g.arc(0, 0, 8.4, 0, TAU);
    g.fill();
    g.strokeStyle = PAL.ink;
    g.lineWidth = 1.5;
    g.stroke();

    // Subtle gauge tick marks + sweeping analog pressure needle
    g.strokeStyle = 'rgba(29, 26, 74, 0.72)';
    g.lineWidth = 1.0;
    g.beginPath();
    for (let tk = 0; tk < 7; tk++) {
      const a = -Math.PI * 1.15 + (tk / 6) * Math.PI * 1.3;
      g.moveTo(Math.cos(a) * 5.2, Math.sin(a) * 5.2);
      g.lineTo(Math.cos(a) * 7.6, Math.sin(a) * 7.6);
    }
    g.stroke();

    const needleAng = -Math.PI * 1.15 + clamp(rig.pressure, 0, 1.05) * Math.PI * 1.3;
    g.strokeStyle = PAL.ink;
    g.lineWidth = 2.0;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(needleAng) * 6.5, Math.sin(needleAng) * 6.5);
    g.stroke();
    g.fillStyle = PAL.amberAlert;
    g.beginPath();
    g.arc(0, 0, 2.0, 0, TAU);
    g.fill();

    // Curved glass specular highlight bean
    g.fillStyle = 'rgba(255, 255, 255, 0.72)';
    g.beginPath();
    g.ellipse(-3.2, -3.5, 3.0, 1.4, -0.7, 0, TAU);
    g.fill();

    // Additive pressure reactor outer bloom pulse
    g.save();
    g.globalCompositeOperation = 'lighter';
    const pulseR = 14 + Math.sin(t * (highLoad ? 18 : 4.2)) * 3;
    const pg = g.createRadialGradient(0, 0, 2, 0, 0, pulseR);
    pg.addColorStop(0, highLoad ? 'rgba(255, 178, 36, 0.55)' : 'rgba(66, 245, 180, 0.45)');
    pg.addColorStop(1, 'rgba(66, 245, 180, 0)');
    g.fillStyle = pg;
    g.beginPath();
    g.arc(0, 0, pulseR, 0, TAU);
    g.fill();
    g.restore();
    g.restore();

    // ── G. Rotating Amber Hazard Beacon atop Gantry Crown ──
    g.save();
    g.translate(-5, -83);

    // Base pedestal
    const bBase = new Path2D();
    bBase.roundRect(-7, -3, 14, 5, 2);
    drawInkShape(g, bBase, {
      fill: PAL.steelDark,
      shade: PAL.ink,
      outline: PAL.ink,
      lw: 1.8,
      offset: 1.2,
    });

    // Rotating 3D volumetric warning light cones sweeping left & right!
    const rotCos = Math.cos(rig.beaconPhase);
    const beamLen = (26 + Math.abs(rotCos) * 24) * (highLoad ? 1.35 : 0.9);
    const beamA = (0.28 + Math.abs(rotCos) * 0.42) * (highLoad ? 1.25 : 0.85);
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const side of [-1, 1]) {
      const dir = side * (rotCos >= 0 ? 1 : -1);
      const bx = dir * beamLen;
      const coneGrad = g.createLinearGradient(0, -8, bx, -11);
      coneGrad.addColorStop(0, highLoad ? 'rgba(255, 244, 184, 0.82)' : 'rgba(255, 215, 100, 0.65)');
      coneGrad.addColorStop(0.55, highLoad ? 'rgba(255, 71, 105, 0.34)' : 'rgba(255, 165, 28, 0.25)');
      coneGrad.addColorStop(1, 'rgba(255, 159, 28, 0)');
      g.fillStyle = coneGrad;
      g.globalAlpha = clamp(beamA, 0, 0.9);
      g.beginPath();
      g.moveTo(0, -8);
      g.lineTo(bx, -17);
      g.lineTo(bx, 1);
      g.closePath();
      g.fill();
    }
    g.restore();

    // Glowing amber glass dome
    const domeP = new Path2D();
    domeP.arc(0, -5, 5.4, Math.PI, TAU);
    domeP.lineTo(5.4, -3);
    domeP.lineTo(-5.4, -3);
    domeP.closePath();
    g.fillStyle = Math.abs(rotCos) > 0.65 ? PAL.amberCore : (highLoad ? PAL.amberAlert : PAL.amberBright);
    g.fill(domeP);
    g.strokeStyle = PAL.ink;
    g.lineWidth = 1.9;
    g.stroke(domeP);

    // Protective steel rib cage bars over hazard dome
    g.strokeStyle = PAL.ink;
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(-2.5, -10); g.lineTo(-2.5, -3);
    g.moveTo(2.5, -10); g.lineTo(2.5, -3);
    g.stroke();
    g.restore();

    g.restore(); // end rig dock transform

    // ── H. Auxiliary Hydraulic Tension Cable linking Rig Fairlead -> Koma's Rod Tip ──
    if (mainTip && typeof mainTip.tipX === 'number' && typeof mainTip.tipY === 'number') {
      const distTip = Math.hypot(mainTip.tipX - rig.boomTipX, mainTip.tipY - rig.boomTipY);
      if (distTip > 4 && distTip < 220 * sc) {
        g.save();
        g.lineCap = 'round';
        const sag = highLoad ? 2 : 9;
        const mx = (rig.boomTipX + mainTip.tipX) * 0.5;
        const my = (rig.boomTipY + mainTip.tipY) * 0.5 + sag;
        g.strokeStyle = PAL.ink;
        g.lineWidth = 3.8;
        g.beginPath();
        g.moveTo(rig.boomTipX, rig.boomTipY);
        g.quadraticCurveTo(mx, my, mainTip.tipX, mainTip.tipY);
        g.stroke();
        g.strokeStyle = highLoad ? PAL.sonarBright : PAL.steelHi;
        g.lineWidth = 1.6;
        g.stroke();
        g.restore();
      }
    }
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  5. FRONT LAYER: 7pc ULTIMATE / Big Pull Harpoon Cables & Breach Shockwave
  // ═════════════════════════════════════════════════════════════════════════
  function drawFront(g, W, H, ctx = {}) {
    if (!state.titanPulls.length) return;

    const t = typeof ctx.t === 'number' ? ctx.t : state.t;

    for (let i = 0; i < state.titanPulls.length; i++) {
      const tp = state.titanPulls[i];
      const k = clamp(tp.t / tp.dur, 0, 1);
      const sc = tp.sc;

      // ─── Beat 1 & 2: Heavy Glowing Harpoon-Anchor Lock Lines Snapping Taut ───
      if (tp.t < 0.88) {
        const snapFrac = easeOutCubic(clamp(tp.t / 0.16, 0, 1));
        const releaseFade = tp.t > 0.56 ? 1 - easeInCubic(clamp((tp.t - 0.56) / 0.32, 0, 1)) : 1;
        const tautness = clamp((tp.t - 0.14) / 0.12, 0, 1);
        const vib = tautness > 0.5 ? Math.sin(t * 78) * 3.2 * releaseFade : 0;

        // Twin harpoon anchor cables launching from mecha boom pods -> breach target
        const anchors = [
          [state.rig.podUpperX, state.rig.podUpperY, -14 * sc, -6 * sc],
          [state.rig.podLowerX, state.rig.podLowerY, 14 * sc, 5 * sc],
        ];

        for (let a = 0; a < anchors.length; a++) {
          const [ax0, ay0, offX, offY] = anchors[a];
          const tx = lerp(ax0, tp.x + offX, snapFrac);
          const ty = lerp(ay0, tp.y + offY, snapFrac);
          const sag = (1 - tautness) * 28 * (a === 0 ? -1 : 1) + vib * (a === 0 ? 1 : -1);
          const mx = (ax0 + tx) * 0.5;
          const my = (ay0 + ty) * 0.5 + sag;

          g.save();
          g.globalAlpha = releaseFade;
          g.lineCap = 'round';

          // Additive incandescent energy sheath along harpoon cable
          g.save();
          g.globalCompositeOperation = 'lighter';
          g.strokeStyle = tp.isUltimate ? PAL.brassMain : PAL.sonarBright;
          g.globalAlpha = 0.52 * releaseFade;
          g.lineWidth = 11 * sc;
          g.beginPath();
          g.moveTo(ax0, ay0);
          g.quadraticCurveTo(mx, my, tx, ty);
          g.stroke();
          g.restore();

          // Dark anime ink cable outline
          g.strokeStyle = PAL.ink;
          g.lineWidth = 6.2 * sc;
          g.beginPath();
          g.moveTo(ax0, ay0);
          g.quadraticCurveTo(mx, my, tx, ty);
          g.stroke();

          // Glowing golden-emerald core cable
          g.strokeStyle = a === 0 ? PAL.brassHi : PAL.sonarCore;
          g.lineWidth = 2.8 * sc;
          g.stroke();

          // Racing tension energy rings traveling up the harpoon cable toward the winch!
          if (tautness > 0.35) {
            for (let r = 0; r < 3; r++) {
              const ru = 1 - ((tp.t * 2.8 + r / 3 + a * 0.17) % 1);
              const inv = 1 - ru;
              const rx = inv * inv * ax0 + 2 * inv * ru * mx + ru * ru * tx;
              const ry = inv * inv * ay0 + 2 * inv * ru * my + ru * ru * ty;
              const ang = Math.atan2(ty - ay0, tx - ax0);
              g.save();
              g.translate(rx, ry);
              g.rotate(ang);
              g.globalCompositeOperation = 'lighter';
              g.strokeStyle = PAL.sonarCore;
              g.lineWidth = 2.0;
              g.globalAlpha = Math.sin(ru * Math.PI) * 0.9 * releaseFade;
              g.beginPath();
              g.ellipse(0, 0, 3.2 * sc, 7.5 * sc, 0, 0, TAU);
              g.stroke();
              g.restore();
            }
          }

          // Barbed Titanium Harpoon Anchor Head locked into the breach point!
          const hAng = Math.atan2(ty - my, tx - mx);
          g.save();
          g.translate(tx, ty);
          g.rotate(hAng);
          const spearP = _buildChamferPoly([
            [11 * sc, 0],
            [-6 * sc, -7.5 * sc],
            [-2 * sc, -2.4 * sc],
            [-10 * sc, -4.5 * sc],
            [-7 * sc, 0],
            [-10 * sc, 4.5 * sc],
            [-2 * sc, 2.4 * sc],
            [-6 * sc, 7.5 * sc],
          ]);
          drawInkShape(g, spearP, {
            fill: PAL.steelHi,
            shade: PAL.sonarBright,
            outline: PAL.ink,
            lw: 2.0,
            offset: 1.8,
          });
          g.restore();

          g.restore();
        }
      }

      // ─── Beat 1 & 2 Dramatic Speedlines Focused on Breach Epicenter ───
      if (tp.isUltimate && tp.t > 0.14 && tp.t < 0.72) {
        const slK = clamp((tp.t - 0.14) / 0.58, 0, 1);
        const slAlpha = Math.sin(slK * Math.PI) * 0.34;
        drawSpeedLines(g, W, H, {
          cx: tp.x,
          cy: tp.y - 24 * sc,
          innerR: Math.min(W, H) * 0.3,
          count: 42,
          color: slK < 0.38 ? PAL.brassHi : PAL.ink,
          alpha: slAlpha,
          time: t * 1.4,
          thickness: 4.4,
        });
      }

      // ─── Beat 2: Towering White-Foam Abyssal Breach Shockwave Crown! ───
      if (tp.t >= 0.19 && tp.t < 1.25) {
        const bk = clamp((tp.t - 0.19) / 1.06, 0, 1);

        // Secondary emerald-lit abyssal back-geyser column
        drawAnimeSplashCrown(g, tp.x, tp.y + 4 * sc, clamp(bk * 1.12, 0, 1), {
          width: (tp.isUltimate ? 168 : 118) * sc,
          height: (tp.isUltimate ? 132 : 90) * sc,
          fill: PAL.sonarCore,
          mid: PAL.sonarBright,
          shade: PAL.sonarDeep,
          outline: PAL.ink,
          seed: tp.seed + 17,
        });

        // Primary towering white-foam ocean breach crown!
        drawAnimeSplashCrown(g, tp.x, tp.y + 2 * sc, bk, {
          width: (tp.isUltimate ? 142 : 98) * sc,
          height: (tp.isUltimate ? 114 : 78) * sc,
          fill: '#ffffff',
          mid: '#b8f7ff',
          shade: '#2b9cd8',
          outline: PAL.ink,
          seed: tp.seed,
        });

        // Horizontal anime pressure breach shockwave ring expanding across surface
        if (bk < 0.75) {
          const rk = bk / 0.75;
          drawAnimeRipple(g, tp.x, tp.y + 4 * sc, (tp.isUltimate ? 165 : 112) * sc, (tp.isUltimate ? 48 : 34) * sc, rk, {
            color: '#ffffff',
            accent: PAL.sonarBright,
            lw: (tp.isUltimate ? 5.2 : 3.6) * sc,
            doubleRing: true,
          });
        }

        // Blazing starburst flash at breach ignition
        if (bk < 0.42) {
          drawStarburst(g, tp.x, tp.y - 14 * sc, {
            radius: (tp.isUltimate ? 74 : 48) * sc,
            spikes: 15,
            rot: tp.seed * 0.7,
            progress: bk / 0.42,
            coreColor: '#ffffff',
            shadeColor: PAL.sonarBright,
            accentColor: PAL.brassMain,
            inkColor: PAL.ink,
          });
        }
      }

      // ─── Beat 2.5 Fallback Calligraphy Stamp (when vfx engine is absent) ───
      if (!ctx.vfx && tp.t >= 0.21 && tp.t < 1.2) {
        const ck = clamp((tp.t - 0.21) / 0.99, 0, 1);
        const pop = ck < 0.18 ? easeOutBack(ck / 0.18) : 1;
        const out = ck > 0.8 ? 1 - easeInCubic((ck - 0.8) / 0.2) : 1;
        drawKanjiStamp(g, 'don', clamp(tp.x + 28 * sc, 96, W - 96), Math.max(70, tp.y - 72 * sc), {
          scale: (tp.isUltimate ? 1.18 : 0.85) * sc * pop,
          rot: -0.12,
          fill: PAL.brassHi,
          fillEnd: PAL.amberAlert,
          outline: '#ffffff',
          outerOutline: PAL.ink,
          alpha: out,
        });
      }

      // ─── Beat 3: Settling Ocean Mist & Hydraulic Spray Clouds ───
      if (k > 0.28 && k < 0.96) {
        const mk = (k - 0.28) / 0.68;
        const mFade = Math.sin(mk * Math.PI);
        for (let m = 0; m < 4; m++) {
          const dir = m % 2 === 0 ? -1 : 1;
          const tierOff = Math.floor(m / 2);
          const mx = tp.x + dir * (28 + tierOff * 34 + mk * 52) * sc;
          const my = tp.y - (8 + tierOff * 18 + mk * 24) * sc;
          const mr = (13 + (1 - tierOff * 0.25) * 8) * sc * (0.65 + mk * 0.55) * mFade;
          if (mr > 2) {
            drawCelCloud(g, mx, my, mr, {
              fill: '#ffffff',
              shade: '#c2effa',
              rim: '#ffffff',
              outline: PAL.ink,
              lw: 1.5,
              lobes: 4,
              seed: tp.seed + m * 13,
              alpha: 0.62 * mFade,
            });
          }
        }
      }
    }
  }

  // ═════════════════════════════════════════════════════════════════════════
  //  6. EVENT HANDLER: 'sonar-lock' | 'titan-pull' | 'catch' | 'bite'
  // ═════════════════════════════════════════════════════════════════════════
  function onEvent(eventType, payload = {}, ctx = {}) {
    const W = ctx.W || 960;
    const H = ctx.H || 540;
    const waterPx = _px(ctx.waterY, H, 0.66);
    const sc = ctx.actorScale || clamp(W / 760, 0.78, 1.26);
    const tierCount = ctx.tierCount ?? 0;
    const vfx = ctx.vfx;

    const px = payload?.x ?? (typeof payload?.xNorm === 'number' ? payload.xNorm * W : null);
    const py = payload?.y ?? (typeof payload?.yNorm === 'number' ? payload.yNorm * H : null);
    const anchor = _getActiveLineAnchor(ctx, W, H, waterPx);
    const ex = px ?? anchor.x;
    const ey = py ?? Math.max(waterPx + 10, anchor.y);

    switch (eventType) {
      case 'sonar-lock': {
        _spawnSonarWave(ex, ey, Math.max(W * 0.42, H * 0.48), 1.45, false);
        state.hud.alertFlash = 0.85;
        state.hud.lockTight = 1.0;
        // Immediately flash all silhouettes bright emerald on active sonar lock!
        for (let i = 0; i < state.targets.length; i++) {
          state.targets[i].reveal = 1.0;
          state.targets[i].pulse = 1.0;
        }
        if (vfx) {
          vfx.spawnRipple(ex, ey, {
            rx: 68 * sc,
            ry: 24 * sc,
            dur: 0.9,
            color: PAL.sonarCore,
            accent: PAL.sonarBright,
            lw: 2.8,
            doubleRing: true,
          });
          vfx.spawnKira(state.hud.x || ex, state.hud.y || ey, {
            count: 4,
            radius: 10 * sc,
            color: PAL.sonarCore,
            accent: PAL.sonarBright,
            spread: 24 * sc,
            life: 0.55,
          });
        }
        break;
      }

      case 'bite': {
        const line = payload?.line;
        const bx = line ? _px(line.xNorm, W, 0.62) : ex;
        const by = line ? _px(line.yNorm, H, 0.72) : ey;
        const biteTier = payload?.catchObj?.species?.tier ?? payload?.tier ?? 1;

        _spawnSonarWave(bx, Math.max(waterPx + 4, by), Math.min(W, H) * 0.44, 1.35, true);
        state.hud.alertFlash = 1.0;
        state.rig.strain = Math.max(state.rig.strain, 0.85);
        state.rig.flexV = -3.4;
        state.rig.pistonV = 4.2;

        if (tierCount >= 7) {
          _ventRigSteam(biteTier >= 3 ? 6 : 3, biteTier >= 3 ? 1.35 : 0.95, sc);
        }

        if (vfx && biteTier >= 3) {
          vfx.addCameraShake(5.5);
          vfx.spawnKanji('gogo', clamp(bx, 90, W - 90), Math.max(66, by - 58 * sc), {
            scale: 0.74 * sc,
            rot: -0.15,
            fill: PAL.sonarBright,
            fillEnd: PAL.ink,
            outline: '#ffffff',
            outerOutline: PAL.ink,
            halftone: true,
            life: 0.78,
          });
        }
        break;
      }

      case 'titan-pull': {
        const now = state.t ?? 0;
        if (now - (state._lastTitanPullAt || -9) < 0.12) break;
        state._lastTitanPullAt = now;
        _triggerTitanPull(ex, ey, tierCount >= 7, ctx);
        break;
      }

      case 'catch': {
        const tier = payload?.catchObj?.species?.tier ?? payload?.tier ?? 1;
        const isCrown = !!(payload?.catchObj?.isCrown ?? payload?.isCrown);
        const isBigPull = tier >= 3 || isCrown;

        if (isBigPull) {
          const now = state.t ?? 0;
          if (now - (state._lastTitanPullAt || -9) < 0.12) break;
          state._lastTitanPullAt = now;
          const isUltimate = tierCount >= 7;
          _triggerTitanPull(ex, ey, isUltimate, ctx);
        } else {
          // Crisp hydraulic recoil & emerald ping feedback even on everyday catches
          state.rig.strain = 0.45;
          state.rig.flexV = -1.8;
          if (tierCount >= 7) _ventRigSteam(2, 0.8, sc);
          if (tierCount >= 2) _spawnSonarWave(ex, Math.max(waterPx + 4, ey), W * 0.24, 0.75, false);
          if (vfx) {
            vfx.spawnRipple(ex, ey, {
              rx: 42 * sc,
              ry: 15 * sc,
              dur: 0.75,
              color: PAL.sonarCore,
              accent: PAL.sonarBright,
              lw: 2.2,
              doubleRing: true,
            });
          }
        }
        break;
      }

      default:
        break;
    }
  }

  return {
    id: 'set05_sub',
    update,
    drawLine,
    drawBobber,
    drawBack,
    drawFront,
    onEvent,
  };
}

export default createSetRenderer;
