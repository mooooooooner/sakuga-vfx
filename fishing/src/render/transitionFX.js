// Dedicated Stage-Confined Transition & Anime Cut-In Director for 《Koma 异界垂钓录》
// Handles:
//   - 6 bespoke dimensional spot-switch wipes (Ink Brush, Tidal Wave, Sonar Iris, Glitch Shutter, Warp Gate, Rift Tear)
//   - Character transformation flashes around Koma (Neko sakura ribbon ↔ Mecha blueprint shutter)
//   - Endless Abyss depth dive sonar transitions
//   - Crisp non-blocking Sakuga manga cut-in banners (Fever, Spot Unlock, Set Tier 2/4/7 Awaken, Chest Frenzy, Rift Open, 4-Panel)
// Strictly respects prefers-reduced-motion and renders inside the stage canvas clip.

import { INK, TAU, clamp, lerp, easeOutCubic, easeInCubic, easeOutBack, hash2, drawSpeedLines } from './vfxEngine.js';

const REDUCED_MOTION = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const SPOT_TRANSITION_META = {
  spot1: { kind: 'ink_brush',  primary: '#2bb673', secondary: '#ff8ec6', dark: '#133a2c', label: 'SPOT 01 · 静谧苇塘', sub: 'TRANQUIL REED POND' },
  spot2: { kind: 'wave_wipe',  primary: '#2fb8ff', secondary: '#7ef9ff', dark: '#0d3f66', label: 'SPOT 02 · 珊瑚碧湾', sub: 'TURQUOISE CORAL BAY' },
  spot3: { kind: 'sonar_iris', primary: '#42f2d0', secondary: '#ffd84d', dark: '#091f38', label: 'SPOT 03 · 深海热泉', sub: 'ABYSSAL VENTS' },
  spot4: { kind: 'cyber_shut', primary: '#ff42a1', secondary: '#00f0ff', dark: '#1c0f38', label: 'SPOT 04 · 云海霓虹天港', sub: 'NEON CLOUD SKYPORT' },
  spot5: { kind: 'warp_gate',  primary: '#9d7bff', secondary: '#ffd84d', dark: '#120b2e', label: 'SPOT 05 · 星轨碎带', sub: 'ORBITAL STAR BELT' },
  spot6: { kind: 'rift_tear',  primary: '#c94cff', secondary: '#ff3377', dark: '#190524', label: 'SPOT 06 · 旧日裂隙', sub: 'ELDRITCH OLD ONES RIFT' },
};

export class TransitionFX {
  constructor() {
    this.t = 0;
    this.wipe = null;        // Active spot-switch full-stage wipe
    this.locationCard = null; // Post-swap floating manga title slam
    this.charFlash = null;   // Neko <-> Mecha localized transformation shutter
    this.depthPulse = null;  // Endless Abyss depth shift ripple
    this.banners = [];       // Queue of compact anime cut-in strips
  }

  get isWiping() {
    return !!this.wipe;
  }

  startSpotSwitch(toSpotId, spotDef, onSwap) {
    const meta = SPOT_TRANSITION_META[toSpotId] || SPOT_TRANSITION_META.spot1;
    const card = {
      title: spotDef ? `SPOT 0${spotDef.index} · ${spotDef.name}` : meta.label,
      sub: spotDef?.en ? spotDef.en.toUpperCase() : meta.sub,
      primary: meta.primary,
      secondary: meta.secondary,
      dark: meta.dark,
      t: 0,
      dur: 1.95,
    };

    if (REDUCED_MOTION()) {
      onSwap?.();
      this.locationCard = card;
      return;
    }

    this.wipe = {
      kind: meta.kind,
      primary: meta.primary,
      secondary: meta.secondary,
      dark: meta.dark,
      t: 0,
      dur: 0.78,
      swapAt: 0.36,
      swapped: false,
      onSwap,
      card,
      seed: Math.floor(Math.random() * 9999),
    };
  }

  triggerCharTransform(newChar, dockX, dockY, actorScale = 1) {
    if (REDUCED_MOTION()) return;
    this.charFlash = {
      char: newChar,
      x: dockX,
      y: dockY - 34 * actorScale,
      sc: actorScale,
      t: 0,
      dur: 0.56,
    };
  }

  triggerDepthDive(depth, delta) {
    if (REDUCED_MOTION()) return;
    this.depthPulse = {
      depth,
      delta,
      t: 0,
      dur: 0.85,
    };
  }

  pushBanner({ title, sub = '', color = '#ff5fa8', accent = '#ffd84d', bg = '#1d1a4a', dur = 1.65, kind = null }) {
    const resolvedKind = kind || (sub.includes('套装') || /\d\/7/.test(title || '') ? 'set' : 'general');
    if (resolvedKind === 'set') {
      this.banners = this.banners.filter((b) => b.kind !== 'set');
    } else if (this.banners.length >= 3) {
      this.banners.shift();
    }
    this.banners.push({
      kind: resolvedKind,
      title,
      sub,
      color,
      accent,
      bg,
      t: 0,
      dur: REDUCED_MOTION() ? Math.min(dur, 1.1) : dur,
    });
  }

  update(dt) {
    this.t += dt;

    if (this.wipe) {
      this.wipe.t += dt;
      if (!this.wipe.swapped && this.wipe.t >= this.wipe.swapAt) {
        this.wipe.swapped = true;
        try {
          this.wipe.onSwap?.();
        } catch (err) {
          console.warn('[TransitionFX] onSwap error:', err);
        }
        this.locationCard = this.wipe.card;
      }
      if (this.wipe.t >= this.wipe.dur) {
        this.wipe = null;
      }
    }

    if (this.locationCard) {
      this.locationCard.t += dt;
      const targetOff = this.banners.length > 0 ? 58 : 0;
      const prevOff = this.locationCard.yOff ?? targetOff;
      this.locationCard.yOff = prevOff + (targetOff - prevOff) * Math.min(1, dt * 12);
      if (this.locationCard.t >= this.locationCard.dur) this.locationCard = null;
    }

    if (this.charFlash) {
      this.charFlash.t += dt;
      if (this.charFlash.t >= this.charFlash.dur) this.charFlash = null;
    }

    if (this.depthPulse) {
      this.depthPulse.t += dt;
      if (this.depthPulse.t >= this.depthPulse.dur) this.depthPulse = null;
    }

    // Only age the front-most visible banner so queued banners get their full screen time!
    if (this.banners.length > 0) {
      this.banners[0].t += dt;
      if (this.banners[0].t >= this.banners[0].dur) {
        this.banners.shift();
      }
    }
  }

  draw(g, W, H) {
    if (this.depthPulse) this._drawDepthPulse(g, W, H, this.depthPulse);
    if (this.charFlash) this._drawCharTransform(g, W, H, this.charFlash);
    if (this.locationCard && !this.wipe) {
      this._drawLocationCard(g, W, H, this.locationCard, this.locationCard.yOff || 0);
    }
    if (this.banners.length) this._drawBanner(g, W, H, this.banners[0]);
    if (this.wipe) this._drawSpotWipe(g, W, H, this.wipe);
  }

  // ─── 1. Six Bespoke Spot-Switch Wipes ────────────────────────────────────
  _drawSpotWipe(g, W, H, w) {
    const p = clamp(w.t / w.dur, 0, 1);
    const inP = clamp(w.t / w.swapAt, 0, 1);
    const outP = clamp((w.t - w.swapAt) / Math.max(0.01, w.dur - w.swapAt), 0, 1);
    const closeK = w.swapped ? 1 - easeInCubic(outP) : easeOutCubic(inP);

    g.save();
    if (w.kind === 'ink_brush') {
      // Diagonal staggered bamboo-ink sumi brush strokes sweeping left->right, then revealing!
      const strips = 5;
      const sh = H / strips + 6;
      for (let i = 0; i < strips; i++) {
        const delay = i * 0.045;
        const lp = w.swapped
          ? clamp((outP - delay) / (1 - strips * 0.04), 0, 1)
          : clamp((inP - delay) / (1 - strips * 0.04), 0, 1);
        const startX = w.swapped ? easeInCubic(lp) * (W + 160) - 80 : -80;
        const endX = w.swapped ? W + 80 : easeOutCubic(lp) * (W + 160) - 80;
        const y = i * (H / strips) - 3;
        g.fillStyle = i % 2 === 0 ? w.dark : w.primary;
        g.beginPath();
        g.moveTo(startX, y);
        g.lineTo(endX + 42, y);
        g.lineTo(endX - 18, y + sh);
        g.lineTo(startX - 42, y + sh);
        g.closePath();
        g.fill();
        // Matching slanted sakura accent stripe riding the brush edge!
        g.fillStyle = i % 2 === 0 ? w.secondary : '#fff5fa';
        g.beginPath();
        if (w.swapped) {
          g.moveTo(startX, y);
          g.lineTo(startX + 16, y);
          g.lineTo(startX - 26, y + sh);
          g.lineTo(startX - 42, y + sh);
        } else {
          g.moveTo(endX + 26, y);
          g.lineTo(endX + 42, y);
          g.lineTo(endX - 18, y + sh);
          g.lineTo(endX - 34, y + sh);
        }
        g.closePath();
        g.fill();
      }
      // Drifting crisp cel sakura petals across wipe
      for (let i = 0; i < 14; i++) {
        const rx = hash2(w.seed + i, 1);
        const ry = hash2(w.seed + i, 2);
        const px = ((rx + p * 1.15) % 1.2 - 0.1) * W;
        const py = ry * H + Math.sin(p * 10 + i) * 18;
        const s = (7 + (i % 4) * 3) * closeK;
        if (s < 1) continue;
        g.save();
        g.translate(px, py);
        g.rotate(p * 7 + i);
        g.fillStyle = i % 3 === 0 ? '#ffffff' : '#ff9fd0';
        g.strokeStyle = INK;
        g.lineWidth = 1.6;
        g.beginPath();
        g.ellipse(0, 0, s, s * 0.52, 0, 0, TAU);
        g.fill();
        g.stroke();
        g.restore();
      }
    } else if (w.kind === 'wave_wipe') {
      // Surging cel-shaded ocean wave wall sweeping symmetrically up & receding with curved bands and foam beads!
      const waveY = w.swapped
        ? lerp(-64, H + 120, easeInCubic(outP))
        : lerp(H + 120, -64, easeOutCubic(inP));
      const segs = 24;
      const pts = [];
      for (let i = 0; i <= segs; i++) {
        const sx = (i / segs) * W;
        const crest = Math.sin(i * 0.65 + p * 16) * 24 * closeK + Math.cos(i * 1.3 - p * 10) * 9;
        pts.push([sx, waveY + crest]);
      }
      const traceWaveBody = (yOff) => {
        g.beginPath();
        g.moveTo(0, H + 30);
        for (let i = 0; i <= segs; i++) g.lineTo(pts[i][0], pts[i][1] + yOff);
        g.lineTo(W, H + 30);
        g.closePath();
      };
      // Deep sea base, curved turquoise mid band, and luminous cyan upper crest band
      traceWaveBody(0);
      g.fillStyle = w.secondary;
      g.fill();
      traceWaveBody(34);
      g.fillStyle = w.primary;
      g.fill();
      traceWaveBody(86);
      g.fillStyle = w.dark;
      g.fill();

      // Bold ink contour UNDER clean white foam crest (never bisecting the white foam!)
      g.beginPath();
      for (let i = 0; i <= segs; i++) {
        if (i === 0) g.moveTo(pts[i][0], pts[i][1]);
        else g.lineTo(pts[i][0], pts[i][1]);
      }
      g.lineJoin = 'round';
      g.lineCap = 'round';
      g.strokeStyle = INK;
      g.lineWidth = Math.max(4, 15 * closeK);
      g.stroke();
      g.strokeStyle = '#ffffff';
      g.lineWidth = Math.max(2.5, 9 * closeK);
      g.stroke();

      // Crisp cel-shaded sea foam beads arcing off wave crests
      for (let i = 1; i < segs; i += 2) {
        const beadR = (4.2 + (i % 3) * 1.8) * Math.max(0.2, closeK);
        const by = pts[i][1] - 12 - Math.abs(Math.sin(p * 12 + i)) * 18 * closeK;
        g.fillStyle = '#ffffff';
        g.strokeStyle = INK;
        g.lineWidth = 1.6;
        g.beginPath();
        g.arc(pts[i][0], by, beadR, 0, TAU);
        g.fill();
        g.stroke();
      }
    } else if (w.kind === 'sonar_iris') {
      // Submarine circular aperture closing in with emerald sonar rings & crosshairs!
      const cx = W * 0.5;
      const cy = H * 0.5;
      const maxR = Math.hypot(W, H) * 0.58;
      const holeR = Math.max(0, maxR * (1 - closeK));

      g.fillStyle = w.dark;
      g.beginPath();
      g.rect(0, 0, W, H);
      if (holeR > 2) {
        g.moveTo(cx + holeR, cy);
        g.arc(cx, cy, holeR, 0, TAU, true);
      }
      g.fill('evenodd');

      // Glowing sonar iris contour + rotating ticks
      if (holeR > 2 && holeR < maxR) {
        g.strokeStyle = w.primary;
        g.lineWidth = 6;
        g.beginPath();
        g.arc(cx, cy, holeR, 0, TAU);
        g.stroke();
        g.strokeStyle = w.secondary;
        g.lineWidth = 2.4;
        g.setLineDash([14, 10]);
        g.beginPath();
        g.arc(cx, cy, holeR + 14, p * 4, p * 4 + TAU);
        g.stroke();
        g.setLineDash([]);
      }
      if (closeK > 0.42) {
        const sk = clamp((closeK - 0.42) / 0.36, 0, 1);
        const sweep = p * Math.PI * 6;
        g.save();
        g.globalAlpha = sk;
        g.strokeStyle = w.primary;
        g.lineWidth = 3.2;
        g.beginPath();
        g.moveTo(cx, cy);
        g.lineTo(cx + Math.cos(sweep) * 150 * sk, cy + Math.sin(sweep) * 150 * sk);
        g.stroke();
        g.strokeStyle = w.secondary;
        g.lineWidth = 2.5;
        g.beginPath(); g.arc(cx, cy, 46 * sk, 0, TAU); g.stroke();
        g.beginPath(); g.arc(cx, cy, 108 * sk, 0, TAU); g.stroke();
        g.restore();
      }
    } else if (w.kind === 'cyber_shut') {
      // High-speed cyber shutters + smooth magenta/cyan glitch scanline tear!
      const slices = 7;
      for (let i = 0; i < slices; i++) {
        const sy = (i / slices) * H;
        const sh = H / slices + 2;
        const dir = i % 2 === 0 ? 1 : -1;
        const shift = (1 - closeK) * (W + 120) * dir * (w.swapped ? -1 : 1);
        g.save();
        g.translate(shift, 0);
        g.fillStyle = i % 3 === 0 ? w.dark : i % 3 === 1 ? '#2b1350' : '#0f2d4a';
        g.beginPath();
        g.moveTo(-60, sy);
        g.lineTo(W + 60, sy);
        g.lineTo(W + 44, sy + sh);
        g.lineTo(-76, sy + sh);
        g.closePath();
        g.fill();
        g.fillStyle = i % 2 === 0 ? w.primary : w.secondary;
        g.fillRect(-70, sy + sh - 7, W + 120, 5);
        g.restore();
      }
      if (closeK > 0.35) {
        const gk = clamp((closeK - 0.35) / 0.35, 0, 1);
        g.save();
        g.globalAlpha = gk;
        g.fillStyle = 'rgba(0, 240, 255, 0.28)';
        g.fillRect(0, H * 0.44, W, 14);
        g.fillStyle = 'rgba(255, 66, 161, 0.32)';
        g.fillRect(0, H * 0.53, W, 10);
        g.restore();
      }
    } else if (w.kind === 'warp_gate') {
      // Hyperspace starfield tunnel flash & expanding golden orbital ring!
      const cx = W * 0.5;
      const cy = H * 0.5;
      const maxR = Math.hypot(W, H) * 0.62;
      g.fillStyle = w.dark;
      g.globalAlpha = clamp(closeK * 1.15, 0, 1);
      g.fillRect(0, 0, W, H);
      g.globalAlpha = 1;
      drawSpeedLines(g, W, H, {
        count: 34,
        innerR: Math.max(12, maxR * 0.24 * (1 - closeK * 0.7)),
        color: w.secondary,
        alpha: 0.78 * closeK,
        time: p * 1.25,
      });
      drawSpeedLines(g, W, H, {
        count: 26,
        innerR: Math.max(20, maxR * 0.35 * (1 - closeK * 0.6)),
        color: '#ffffff',
        alpha: 0.88 * closeK,
        time: p * 1.7 + 0.45,
      });
      // Expand outward cleanly on exit instead of shrinking backward!
      const ringR = w.swapped
        ? (Math.min(W, H) * 0.46 + easeOutCubic(outP) * maxR * 0.75)
        : (30 + closeK * Math.min(W, H) * 0.46);
      const ringA = w.swapped ? 1 - easeInCubic(outP) : closeK;
      g.save();
      g.globalAlpha = clamp(ringA, 0, 1);
      g.strokeStyle = w.primary;
      g.lineWidth = Math.max(2, 10 * ringA);
      g.beginPath(); g.ellipse(cx, cy, ringR, ringR * 0.56, -0.18, 0, TAU); g.stroke();
      g.strokeStyle = '#ffffff';
      g.lineWidth = Math.max(1.5, 4 * ringA);
      g.beginPath(); g.ellipse(cx, cy, ringR * 0.78, ringR * 0.44, 0.22, 0, TAU); g.stroke();
      g.restore();
    } else {
      // spot6: Eldritch reality tear closing shut across midpoint then peeling open to reveal the new rift!
      const cx = W * 0.5;
      const cy = H * 0.5;
      const gap = (1 - closeK) * H * 0.78;
      const seamY = (i) => cy + (i - 5) * 14 + (hash2(w.seed + i, 5) - 0.5) * 40;

      g.fillStyle = w.dark;
      g.beginPath();
      g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W, seamY(10) - gap * 0.5);
      for (let i = 10; i >= 0; i--) {
        g.lineTo((i / 10) * W, seamY(i) - gap * 0.5);
      }
      g.closePath();
      g.fill();

      g.beginPath();
      g.moveTo(0, H); g.lineTo(W, H); g.lineTo(W, seamY(10) + gap * 0.5);
      for (let i = 10; i >= 0; i--) {
        g.lineTo((i / 10) * W, seamY(i) + gap * 0.5);
      }
      g.closePath();
      g.fill();

      // Violet/crimson lightning edges hugging both jaws of the closing/opening rift seam
      const traceJaw = (sign) => {
        g.beginPath();
        for (let i = 0; i <= 10; i++) {
          const sx = (i / 10) * W;
          const sy = seamY(i) + sign * gap * 0.5;
          if (i === 0) g.moveTo(sx, sy);
          else g.lineTo(sx, sy);
        }
      };
      g.strokeStyle = w.primary;
      g.lineWidth = Math.max(2, 9 * closeK);
      traceJaw(-1); g.stroke();
      traceJaw(1); g.stroke();
      g.strokeStyle = w.secondary;
      g.lineWidth = Math.max(1.2, 3.5 * closeK);
      traceJaw(-1); g.stroke();
      traceJaw(1); g.stroke();

      // Piercing golden void eye opens right when the darkness seals at midpoint!
      if (closeK > 0.62) {
        const ek = clamp((closeK - 0.62) / 0.38, 0, 1);
        g.save();
        g.translate(cx, cy);
        g.fillStyle = '#ffd84d';
        g.strokeStyle = INK;
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(-66 * ek, 0);
        g.quadraticCurveTo(0, -34 * ek, 66 * ek, 0);
        g.quadraticCurveTo(0, 34 * ek, -66 * ek, 0);
        g.closePath();
        g.fill(); g.stroke();
        g.fillStyle = INK;
        g.beginPath();
        g.ellipse(0, 0, 10 * ek, 26 * ek, 0, 0, TAU);
        g.fill();
        g.fillStyle = '#ffffff';
        g.beginPath(); g.arc(-3 * ek, -8 * ek, 4 * ek, 0, TAU); g.fill();
        g.restore();
      }
    }

    // Subtle crisp hit-frame flash right at midpoint (wide enough for 30fps, capped so wipes stay bold!)
    const flashDist = Math.abs(w.t - w.swapAt);
    if (flashDist < 0.042) {
      g.fillStyle = '#ffffff';
      g.globalAlpha = (1 - flashDist / 0.042) * 0.34;
      g.fillRect(0, 0, W, H);
    }
    g.restore();
  }

  // ─── 2. Post-Swap Location Title Slam Card ───────────────────────────────
  _drawLocationCard(g, W, H, c, yOffset = 0) {
    const p = clamp(c.t / c.dur, 0, 1);
    const inK = easeOutBack(clamp(p / 0.20, 0, 1));
    const outK = p > 0.78 ? 1 - easeInCubic((p - 0.78) / 0.22) : 1;
    const sc = inK * outK;
    if (sc < 0.05) return;

    g.save();
    g.translate(W * 0.5, Math.min(H * 0.22, 118) + yOffset);
    g.scale(sc, sc);
    g.rotate(-0.025);

    const maxW = Math.max(180, W - 32);
    g.font = `italic 900 ${W < 480 ? 16 : 22}px "Avenir Next", "PingFang SC", "Segoe UI", sans-serif`;
    const tw = Math.min(maxW, Math.max(200, g.measureText(c.title).width + 54));
    const bh = W < 480 ? 48 : 58;

    // Chunky drop shadow
    g.fillStyle = c.primary;
    g.beginPath();
    g.roundRect(-tw * 0.5 + 6, -bh * 0.5 + 7, tw, bh, 12);
    g.fill();

    // Dark manga card body
    g.fillStyle = c.dark;
    g.strokeStyle = '#ffffff';
    g.lineWidth = 4;
    g.beginPath();
    g.roundRect(-tw * 0.5, -bh * 0.5, tw, bh, 12);
    g.fill();
    g.stroke();

    g.strokeStyle = INK;
    g.lineWidth = 2.6;
    g.beginPath();
    g.roundRect(-tw * 0.5 - 2, -bh * 0.5 - 2, tw + 4, bh + 4, 14);
    g.stroke();

    // Accent corner slash bar
    g.fillStyle = c.secondary;
    g.fillRect(-tw * 0.5 + 10, -bh * 0.5 + 10, 7, bh - 20);

    // Titles
    g.textAlign = 'center';
    g.fillStyle = '#ffffff';
    g.fillText(c.title, 4, 2, tw - 34);
    g.font = `800 ${W < 480 ? 9.5 : 10.5}px "Avenir Next", sans-serif`;
    g.fillStyle = c.secondary;
    g.fillText(c.sub, 4, W < 480 ? 16 : 19, tw - 34);
    g.restore();
  }

  // ─── 3. Character Neko <-> Mecha Transform Shutter ───────────────────────
  _drawCharTransform(g, W, H, cf) {
    const k = clamp(cf.t / cf.dur, 0, 1);
    const isMecha = cf.char === 'mecha';
    const colA = isMecha ? '#00e5ff' : '#ff5fa8';
    const colB = isMecha ? '#ffd84d' : '#fff0f7';

    g.save();
    g.translate(cf.x, cf.y);
    const ringR = easeOutCubic(k) * 92 * cf.sc;
    g.strokeStyle = INK;
    g.lineWidth = (1 - k) * 9 + 2;
    g.beginPath(); g.arc(0, 0, ringR, 0, TAU); g.stroke();
    g.strokeStyle = colA;
    g.lineWidth = (1 - k) * 5 + 1;
    g.stroke();

    // Secondary rotating tech ring (Mecha) or petal star ring (Neko)
    g.save();
    g.rotate(k * (isMecha ? 4.5 : -3.2));
    const n = isMecha ? 6 : 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const dist = easeOutCubic(k) * 68 * cf.sc;
      const sz = (1 - k) * (isMecha ? 11 : 9) * cf.sc;
      if (sz < 1) continue;
      g.fillStyle = i % 2 === 0 ? colA : colB;
      g.strokeStyle = INK;
      g.lineWidth = 1.6;
      g.save();
      g.translate(Math.cos(a) * dist, Math.sin(a) * dist);
      g.rotate(a);
      if (isMecha) {
        g.fillRect(-sz, -sz * 0.4, sz * 2, sz * 0.8);
        g.strokeRect(-sz, -sz * 0.4, sz * 2, sz * 0.8);
      } else {
        g.beginPath();
        g.moveTo(0, -sz); g.lineTo(sz * 0.45, -sz * 0.45);
        g.lineTo(sz, 0); g.lineTo(sz * 0.45, sz * 0.45);
        g.lineTo(0, sz); g.lineTo(-sz * 0.45, sz * 0.45);
        g.lineTo(-sz, 0); g.lineTo(-sz * 0.45, -sz * 0.45);
        g.closePath();
        g.fill(); g.stroke();
      }
      g.restore();
    }
    g.restore();

    if (k < 0.28) {
      const fk = 1 - k / 0.28;
      g.fillStyle = '#ffffff';
      g.globalAlpha = fk * 0.88;
      g.beginPath(); g.arc(0, 0, 48 * cf.sc * (0.8 + k), 0, TAU); g.fill();
    }

    // Compact badge pop
    const bk = easeOutBack(clamp(k / 0.3, 0, 1)) * (k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1);
    if (bk > 0.05) {
      g.scale(bk, bk);
      const txt = isMecha ? 'MECHA-09 ONLINE!' : 'NEKO MODE!';
      g.font = 'italic 900 12px "Avenir Next", sans-serif';
      const w = g.measureText(txt).width + 18;
      g.fillStyle = isMecha ? '#13274a' : '#ff5fa8';
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2.6;
      g.beginPath(); g.roundRect(-w * 0.5, -56 * cf.sc, w, 22, 999); g.fill(); g.stroke();
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.fillText(txt, 0, -56 * cf.sc + 15);
    }
    g.restore();
  }

  // ─── 4. Endless Abyss Depth Dive Pulse ───────────────────────────────────
  _drawDepthPulse(g, W, H, dp) {
    const k = clamp(dp.t / dp.dur, 0, 1);
    const dir = dp.delta >= 0 ? 1 : -1;
    g.save();
    // Vertical scanning pressure band
    const bandY = dir > 0 ? lerp(-40, H + 40, easeOutCubic(k)) : lerp(H + 40, -40, easeOutCubic(k));
    g.fillStyle = dir > 0 ? 'rgba(130, 62, 255, 0.24)' : 'rgba(66, 242, 208, 0.22)';
    g.fillRect(0, bandY - 26, W, 52);
    g.strokeStyle = dir > 0 ? '#c94cff' : '#42f2d0';
    g.lineWidth = 4 * (1 - k * 0.6);
    g.beginPath(); g.moveTo(0, bandY); g.lineTo(W, bandY); g.stroke();

    // Pressure depth readout
    const sc = easeOutBack(clamp(k / 0.25, 0, 1)) * (k > 0.72 ? 1 - (k - 0.72) / 0.28 : 1);
    g.translate(W * 0.5, H * 0.34);
    g.scale(sc, sc);
    const label = `ABYSS DEPTH ${dp.depth} ${dir > 0 ? '▼' : '▲'}`;
    g.font = 'italic 900 20px "Avenir Next", sans-serif';
    const tw = g.measureText(label).width + 36;
    g.fillStyle = '#150e36';
    g.strokeStyle = dir > 0 ? '#c94cff' : '#42f2d0';
    g.lineWidth = 3.2;
    g.beginPath(); g.roundRect(-tw * 0.5, -22, tw, 44, 12); g.fill(); g.stroke();
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.fillText(label, 0, 7);
    g.restore();
  }

  // ─── 5. Crisp Diagonal Anime Cut-In Banners ──────────────────────────────
  _drawBanner(g, W, H, b) {
    const p = clamp(b.t / b.dur, 0, 1);
    let slideX = 0;
    if (p < 0.16) slideX = (1 - easeOutCubic(p / 0.16)) * (W * 0.85);
    else if (p > 0.78) slideX = -easeInCubic((p - 0.78) / 0.22) * (W * 0.85);
    const scaleY = p > 0.86 ? 1 - (p - 0.86) / 0.14 : 1;

    const narrow = W < 480;
    const skew = narrow ? -0.12 : -0.22;
    g.save();
    g.translate(W * 0.5 + slideX, narrow ? 58 : Math.min(H * 0.14, 72));
    g.rotate(narrow ? -0.012 : -0.022);
    g.scale(1, Math.max(0.05, scaleY));

    const maxW = Math.max(180, W - (narrow ? 28 : 44));
    g.font = `italic 900 ${narrow ? 12.5 : 18}px "Avenir Next", "PingFang SC", sans-serif`;
    const tw = Math.min(maxW, Math.max(188, g.measureText(b.title).width + (narrow ? 44 : 58)));
    const bh = b.sub ? (narrow ? 36 : 48) : 34;

    // Skewed manga strip shadow + frame
    g.transform(1, 0, skew, 1, 0, 0);
    g.fillStyle = b.accent;
    g.fillRect(-tw * 0.5 + 6, -bh * 0.5 + 6, tw, bh);

    g.fillStyle = b.bg;
    g.strokeStyle = INK;
    g.lineWidth = narrow ? 2.6 : 3.2;
    g.fillRect(-tw * 0.5, -bh * 0.5, tw, bh);
    g.strokeRect(-tw * 0.5, -bh * 0.5, tw, bh);

    // Side accent slash
    g.fillStyle = b.color;
    g.fillRect(-tw * 0.5, -bh * 0.5, narrow ? 10 : 14, bh);
    g.fillStyle = '#ffffff';
    g.fillRect(-tw * 0.5 + (narrow ? 13 : 18), -bh * 0.5, narrow ? 4 : 5, bh);

    // Text un-skewed slightly for maximum readability
    g.transform(1, 0, -skew, 1, 0, 0);
    g.textAlign = 'center';
    g.fillStyle = '#ffffff';
    g.fillText(b.title, narrow ? 6 : 8, b.sub ? -1 : 6, tw - (narrow ? 28 : 38));
    if (b.sub) {
      g.font = `800 ${W < 480 ? 9.5 : 11}px "PingFang SC", "Segoe UI", sans-serif`;
      g.fillStyle = b.accent;
      g.fillText(b.sub, 8, W < 480 ? 13 : 16, tw - 38);
    }
    g.restore();
  }
}
