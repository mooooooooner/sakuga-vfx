// Dedicated Fish Catch Choreography, Approach Shadow Telegraph, Variant Shaders,
// Chain-Hook Energy Skewer, Quantum Split Tether, Cross-Dim Rift Portal & Creel Arrival FX!
// Keeps all 22 behavior profiles & all 5 variants + overcharged/gilded/crown/new flags unmistakably distinct
// while ensuring the caught fish silhouette stays CRYSTAL CLEAR above splash crowns & calligraphies.

import { RARITY_META } from '../data/spots.js';
import { getFishVisualProfile } from '../data/visualProfiles.js';
import { imageBank } from './imageBank.js';
import { INK, TAU, clamp, easeOutCubic, easeOutBack, hash2 } from './vfxEngine.js';

function hexToRgba(hex, alpha = 0.36) {
  if (!hex || typeof hex !== 'string') return `rgba(255, 95, 168, ${alpha})`;
  if (hex.startsWith('rgb')) return hex;
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (full.length !== 6) return `rgba(255, 95, 168, ${alpha})`;
  const n = parseInt(full, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

const PREFERS_REDUCED = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export class CatchFX {
  constructor() {
    this.t = 0;
    this.portals = [];     // Open purple cross-dim portals at splash origin
    this.tethers = [];     // Cyan/magenta Quantum split beams & pink Chain-Hook skewer strings
    this.stickers = [];    // Corner starburst badges ("NEW!", "新皇冠!", "新异色!", "飞升!")
  }

  update(dt) {
    this.t += dt;
    for (const p of this.portals) p.t += dt;
    this.portals = this.portals.filter((p) => p.t < p.dur);

    for (const th of this.tethers) th.t += dt;
    this.tethers = this.tethers.filter((th) => th.t < th.dur);

    for (const st of this.stickers) st.t += dt;
    this.stickers = this.stickers.filter((st) => st.t < st.dur);
  }

  onCatchEvent(ev, W, H, leaperRef = null) {
    const px = (ev.xNorm ?? 0.62) * W;
    const py = (ev.yNorm ?? 0.72) * H;
    const c = ev.catchObj;

    // Cross-Dimensional Rift portal stays open right at splash point!
    if (c?.crossDim) {
      if (this.portals.length >= 8) this.portals.shift();
      this.portals.push({ x: px, y: py, t: 0, dur: 1.55, kind: 'rift', color: '#c94cff', accent: '#ff5fa8' });
    }

    // Quantum Split energy tether connecting twin spawns (tracks live leaper when provided!)
    if (ev.quantumSplit) {
      if (this.tethers.length >= 10) this.tethers.shift();
      this.tethers.push({
        x0: px - 26, y0: py - 10, x1: px + 26, y1: py - 30,
        leaperA: ev._parentLeaper || null,
        leaperB: leaperRef,
        t: 0, dur: 0.86, color: '#00e5ff', accent: '#ff5fa8', kind: 'quantum',
      });
    }

    // Non-suppressing corner stickers — stack cleanly when multiple flags hit at once!
    const topRight = [];
    if (ev.isNewSpecies) topRight.push(['NEW!', '#ff3377', '#ffd84d']);
    if (ev.isNewVariant) topRight.push(['新异色!', '#b53dff', '#00e5ff']);
    if (ev.isNewCrown) topRight.push(['新皇冠!', '#f2a429', '#fff7bd']);
    topRight.slice(0, 2).forEach(([text, fill, accent], idx) => {
      this._pushSticker(px + 28, py - 48 - idx * 28, text, fill, accent);
    });

    const topLeft = [];
    if (ev.leaped) topLeft.push(['量子跃迁!', '#00c8ff', '#ff5fa8']);
    if (ev.upgraded) topLeft.push(['雷霆升阶!', '#ffd84d', '#1da1f2']);
    topLeft.slice(0, 2).forEach(([text, fill, accent], idx) => {
      this._pushSticker(px - 34, py - 52 - idx * 28, text, fill, accent);
    });
  }

  spawnChainHookTether(xNorm, yNorm, count, W, H, linkedLeapers = null) {
    const px = xNorm * W;
    const py = yNorm * H;
    if (this.tethers.length >= 10) this.tethers.shift();
    const topY = Math.max(46, py - count * 38);
    this.tethers.push({
      x0: px, y0: Math.min(H - 18, py + 12), x1: px, y1: topY,
      leapers: linkedLeapers,
      t: 0, dur: 0.96, color: '#ff5fa8', accent: '#ffd84d', kind: 'chain',
    });
  }

  _pushSticker(x, y, text, fill, accent) {
    let sy = y;
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (const prev of this.stickers) {
        if (Math.hypot(prev.x - x, prev.y - sy) < 42) {
          sy = prev.y - 28;
          moved = true;
        }
      }
      if (!moved) break;
    }
    if (this.stickers.length >= 8) this.stickers.shift();
    this.stickers.push({ x, y: Math.max(48, sy), text, fill, accent, t: 0, dur: 1.45 });
  }

  /** Draws subtle approaching fish silhouette during late waiting & dramatic struggle shadow during biting! */
  drawApproachShadow(g, line, W, H) {
    if (line.phase !== 'waiting' && line.phase !== 'biting') return;
    const bx = line.xNorm * W;
    const by = line.yNorm * H + 8;

    if (line.phase === 'waiting' && line.waitProgress > 0.56) {
      const k = clamp((line.waitProgress - 0.56) / 0.44, 0, 1);
      const dist = (1 - easeOutCubic(k)) * 78;
      const sx = bx + dist + Math.sin(this.t * 5 + line.slot) * 4;
      const sy = by + 6 + Math.cos(this.t * 3.5) * 4;
      const sc = 0.65 + k * 0.45;
      g.save();
      g.translate(sx, sy);
      g.scale(sc, sc);
      g.globalAlpha = 0.14 + k * 0.24;
      g.fillStyle = '#0d1a3a';
      g.beginPath(); g.ellipse(0, 0, 20, 6.5, 0, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(16, 0); g.lineTo(28, -7); g.lineTo(28, 7); g.closePath(); g.fill();
      g.restore();
      return;
    }

    if (line.phase === 'biting' && line.pendingCatch) {
      const prof = getFishVisualProfile(line.pendingCatch.species);
      const sizeMul = prof.sizeTier === 'titan' ? 2.55
        : prof.sizeTier === 'colossal' ? 1.95
        : prof.sizeTier === 'large' ? 1.48
        : prof.sizeTier === 'medium' ? 1.08 : 0.72;
      const thrash = Math.sin(this.t * 24 + line.slot) * 9;
      g.save();
      g.translate(bx + thrash, by + 10);
      g.rotate(Math.sin(this.t * 16) * 0.16);
      g.globalAlpha = 0.34;
      g.fillStyle = '#0b1230';
      g.beginPath(); g.ellipse(0, 0, 28 * sizeMul, 9 * sizeMul, 0, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(22 * sizeMul, 0); g.lineTo(36 * sizeMul, -11 * sizeMul); g.lineTo(36 * sizeMul, 11 * sizeMul); g.closePath(); g.fill();
      g.globalAlpha = 0.72;
      g.strokeStyle = '#ffffff';
      g.lineWidth = prof.sizeTier === 'titan' ? 3.5 : 2.2;
      const arcR = 26 * sizeMul;
      g.beginPath(); g.ellipse(0, 0, arcR, arcR * 0.36, 0, this.t * 4, this.t * 4 + 2.1); g.stroke();
      g.beginPath(); g.ellipse(0, 0, arcR * 0.85, arcR * 0.3, 0, this.t * 4 + Math.PI, this.t * 4 + Math.PI + 1.8); g.stroke();
      g.restore();
    }
  }

  /** Draws open Cross-Dim portals behind leaping catches. */
  drawPortals(g) {
    for (const p of this.portals) {
      const k = clamp(p.t / p.dur, 0, 1);
      const open = k < 0.18 ? easeOutBack(k / 0.18) : (k > 0.72 ? 1 - (k - 0.72) / 0.28 : 1);
      if (open < 0.05) continue;
      g.save();
      g.translate(p.x, p.y - 12);
      g.rotate(Math.sin(this.t * 3) * 0.08);
      g.scale(open, open);
      g.fillStyle = '#180533';
      g.strokeStyle = p.color;
      g.lineWidth = 4.2;
      g.beginPath(); g.ellipse(0, 0, 44, 24, -0.2, 0, TAU); g.fill(); g.stroke();
      g.strokeStyle = p.accent;
      g.lineWidth = 2.0;
      g.beginPath(); g.ellipse(0, 0, 30, 15, 0.25, this.t * 2, this.t * 2 + Math.PI * 1.4); g.stroke();
      g.restore();
    }
  }

  /** Draws Quantum Split beams and Chain-Hook skewer strings (follows live leaper coordinates!). */
  drawTethers(g, W, H) {
    for (const th of this.tethers) {
      const k = clamp(th.t / th.dur, 0, 1);
      const alpha = 1 - k * k;
      g.save();
      g.globalAlpha = alpha;
      g.lineCap = 'round';
      if (th.kind === 'quantum') {
        const ax = th.leaperA?.px ?? th.x0;
        const ay = th.leaperA?.py ?? th.y0;
        const bx = th.leaperB?.px ?? th.x1;
        const by = th.leaperB?.py ?? th.y1;
        const mx = (ax + bx) * 0.5;
        const my = Math.max(36, (ay + by) * 0.5 + Math.sin(this.t * 28) * 16);
        g.strokeStyle = th.color;
        g.lineWidth = (1 - k) * 9 + 2;
        g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo(mx, my, bx, by); g.stroke();
        g.strokeStyle = '#ffffff';
        g.lineWidth = (1 - k) * 3.5 + 1;
        g.stroke();
      } else {
        const pts = Array.isArray(th.leapers) && th.leapers.length >= 2
          ? th.leapers.map((l) => ({ x: l.px, y: l.py }))
          : [{ x: th.x0, y: clamp(th.y0, 32, (H || 600) - 16) }, { x: th.x1, y: clamp(th.y1, 44, (H || 600) - 24) }];
        g.strokeStyle = th.color;
        g.lineWidth = (1 - k) * 8 + 2;
        g.beginPath();
        pts.forEach((p, idx) => (idx === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
        g.stroke();
        g.strokeStyle = '#ffffff';
        g.lineWidth = (1 - k) * 3.2 + 1;
        g.stroke();
      }
      g.restore();
    }
  }

  /**
   * Computes position, transform, backdrop VFX, variant/status shader, crown & front FX
   * for a single leaping fish. Drawn cleanly so splash crowns stay BEHIND the fish silhouette!
   */
  drawLeaper(g, l, W, H) {
    const k = clamp(l.t / l.dur, 0, 1);
    const reduced = PREFERS_REDUCED();
    // Smooth full-duration flight straight into Koma's creel with zero dead freeze at the end!
    const arcU = easeOutCubic(Math.min(1, k * 1.04));
    const horizU = (l.behavior === 'heavy' || l.behavior === 'breach') ? easeOutCubic(k) : k;
    let px = (l.x0 + (l.x1 - l.x0) * horizU) * W;
    let py = (l.y0 + (l.y1 - l.y0) * arcU) * H - Math.sin(clamp(k, 0, 1) * Math.PI) * l.arcH;

    // ─── ALL 22 Species Choreography Profiles ─────────────────────────────
    let rot = Math.sin(k * Math.PI * 2) * 0.14;
    let sx = 1;
    let sy = 1;
    let skipDraw = false;

    switch (l.behavior) {
      case 'splash': {
        // Energetic curving skip-arc bounce on exit!
        const hop = Math.abs(Math.sin(k * Math.PI * 2.5));
        py -= hop * 14 * (1 - k * 0.5);
        rot = Math.cos(k * Math.PI * 2.5) * 0.24 - 0.14;
        break;
      }
      case 'flip':
        rot = k * Math.PI * 4;
        break;
      case 'spin':
        rot = k * Math.PI * 6;
        break;
      case 'puff': {
        const bloat = 1 + Math.sin(k * Math.PI) * 0.52;
        sx = bloat;
        sy = bloat * (1 + Math.sin(k * 26) * 0.05);
        break;
      }
      case 'zap':
        if (!reduced) {
          px += Math.sin(k * 90) * 5.5;
          py += Math.cos(k * 80) * 3.5;
        }
        rot = Math.sin(k * 42) * 0.16;
        break;
      case 'serpent':
        px += Math.sin(k * 16) * 18;
        rot = Math.cos(k * 16) * 0.25;
        sx = 1 + Math.sin(k * 18) * 0.07;
        sy = 1 - Math.sin(k * 18) * 0.07;
        break;
      case 'ufo_beam':
        if (k > 0.20 && k < 0.68) py -= Math.sin(((k - 0.20) / 0.48) * Math.PI) * 34;
        rot = Math.sin(k * 18) * 0.08;
        break;
      case 'blink':
        if (!reduced && ((k > 0.28 && k < 0.34) || (k > 0.56 && k < 0.60))) skipDraw = true;
        break;
      case 'heavy': {
        rot = Math.sin(k * Math.PI * 1.4) * 0.12 - 0.08;
        // Smooth apex squash instead of discontinuous jump!
        const apex = Math.max(0, 1 - Math.abs(k - 0.46) / 0.16);
        const sq = apex * apex * 0.11;
        sy = 1 - sq;
        sx = 1 + sq * 1.08;
        break;
      }
      case 'breach':
        rot = (0.5 - k) * 1.12;
        break;
      case 'glide':
        py -= Math.sin(k * Math.PI) * 18;
        rot = Math.sin(k * Math.PI * 2) * 0.12 - 0.18;
        sx = 1.08 + Math.sin(k * 14) * 0.08;
        sy = 0.96 - Math.sin(k * 14) * 0.06;
        break;
      case 'pinch':
        rot = Math.sin(k * 28) * 0.22;
        break;
      case 'thrash':
        px += Math.sin(k * 36) * 8;
        rot = Math.sin(k * 30) * 0.34;
        break;
      case 'float':
        py -= Math.sin(k * 10) * 14;
        rot = Math.sin(k * 6) * 0.14;
        break;
      case 'hover':
        if (k > 0.24 && k < 0.66) py -= Math.sin(((k - 0.24) / 0.42) * Math.PI) * 22;
        rot = -0.06;
        break;
      case 'graceful':
        py -= Math.sin(k * 9) * 10;
        rot = Math.cos(k * Math.PI * 2) * 0.20;
        break;
      case 'tentacle':
        px += Math.sin(k * 20) * 9;
        rot = Math.sin(k * 15) * 0.22;
        sx = 1 + Math.sin(k * 22) * 0.06;
        break;
      case 'golden':
        py -= Math.sin(k * Math.PI) * 22;
        rot = Math.sin(k * Math.PI * 2) * 0.10;
        break;
      case 'eldritch':
        px += Math.sin(k * 13) * 10;
        py -= Math.sin(k * Math.PI * 3) * 8;
        rot = Math.sin(k * 11) * 0.18 - 0.06;
        sx = 1 + Math.sin(k * 9) * 0.06;
        sy = 1 - Math.sin(k * 9) * 0.05;
        break;
      case 'glow':
        py -= Math.sin(k * Math.PI) * 16 + Math.sin(k * 14) * 5;
        rot = Math.sin(k * 8) * 0.11;
        break;
      case 'gravity':
        py -= Math.sin(k * Math.PI) * 26;
        rot = Math.sin(k * Math.PI * 2) * 0.09;
        sx = 1 + Math.sin(k * 12) * 0.05;
        sy = 1 + Math.cos(k * 12) * 0.05;
        break;
      case 'keyframe':
        rot = Math.sin(Math.floor(k * 12) * 1.1) * 0.09;
        break;
      default:
        break;
    }

    const popIn = easeOutBack(Math.min(1, k * 6.8));
    // Smooth entry into creel during final 22% of flight
    const shrinkOut = k > 0.78 ? 1 - (k - 0.78) / 0.22 * 0.88 : 1;
    const size = Math.max(12, l.displayPx * popIn * shrinkOut);
    l.px = px;
    l.py = py;
    if (skipDraw) return;

    const img = imageBank.get(l.imgSrc);
    g.save();
    g.translate(px, py);

    // Mini cross-dim rift trail ring behind cross-dimensional catches
    if (l.crossDim && k < 0.72) {
      g.save();
      g.globalAlpha = (1 - k / 0.72) * 0.65;
      g.strokeStyle = '#c94cff';
      g.lineWidth = 2.6;
      g.beginPath(); g.ellipse(size * 0.18, size * 0.08, size * 0.42, size * 0.22, -0.3, 0, TAU); g.stroke();
      g.restore();
    }

    // ─── 1. Backdrop VFX Behind Fish (behavior + variant ALWAYS stack cleanly!) ───
    this._drawBehaviorBackdrop(g, l, size, k);
    this._drawVariantBackdrop(g, l, size, k);

    // ─── 2. Fish Sprite + Variant/Status Shader ───────────────────────────
    g.save();
    g.rotate(rot);
    g.scale(sx, sy);

    if (l.behavior === 'blink') {
      if (img) {
        g.save();
        g.globalAlpha = 0.34;
        g.drawImage(img, -size * 0.5 - 12, -size * 0.5 + 4, size, size);
        g.drawImage(img, -size * 0.5 + 12, -size * 0.5 - 4, size, size);
        g.restore();
      }
    }

    if (img) {
      if (l.variantId === 'glitch') {
        const frame = Math.floor(this.t * (reduced ? 3 : 15));
        const jx = reduced ? 0 : (hash2(frame, Math.floor(l.t * 4)) - 0.5) * 14;
        g.save();
        g.globalAlpha = 0.52;
        g.drawImage(img, -size * 0.5 - 7 + jx * 0.4, -size * 0.5 - 1, size, size);
        g.drawImage(img, -size * 0.5 + 7 - jx * 0.4, -size * 0.5 + 2, size, size);
        g.restore();
        g.drawImage(img, -size * 0.5, -size * 0.5, size, size);
        // Subtle cyan/magenta horizontal tint bands (clipped cleanly to sprite rect)
        g.fillStyle = 'rgba(0, 229, 255, 0.46)';
        g.fillRect(-size * 0.50, Math.sin(frame * 1.9) * size * 0.24, size, Math.max(2, size * 0.036));
        g.fillStyle = 'rgba(255, 51, 119, 0.42)';
        g.fillRect(-size * 0.46, Math.cos(frame * 1.5) * size * 0.28, size * 0.92, Math.max(2, size * 0.030));
      } else {
        g.drawImage(img, -size * 0.5, -size * 0.5, size, size);
      }

      // Clipped diagonal gleaming sheen sweep for Shiny / Gilded / Golden fish!
      if (l.variantId === 'shiny' || l.gilded || l.behavior === 'golden') {
        const sweep = ((k * 2.2) % 1.4) - 0.2;
        if (sweep >= 0 && sweep <= 1) {
          g.save();
          g.beginPath();
          g.rect(-size * 0.48, -size * 0.48, size * 0.96, size * 0.96);
          g.clip();
          const sx0 = -size * 0.6 + sweep * size * 1.2;
          g.strokeStyle = 'rgba(255, 252, 210, 0.78)';
          g.lineWidth = Math.max(4, size * 0.11);
          g.beginPath();
          g.moveTo(sx0 - size * 0.22, size * 0.46);
          g.lineTo(sx0 + size * 0.22, -size * 0.46);
          g.stroke();
          g.restore();
        }
      }
    } else {
      // Crisp cel-shaded silhouette fallback if fish image hasn't finished decoding
      const col = RARITY_META[l.rarity]?.color || '#72e6ff';
      g.fillStyle = col;
      g.strokeStyle = INK;
      g.lineWidth = Math.max(2, size * 0.045);
      g.beginPath(); g.ellipse(0, 0, size * 0.40, size * 0.22, 0, 0, TAU); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(size * 0.34, 0); g.lineTo(size * 0.52, -size * 0.20); g.lineTo(size * 0.52, size * 0.20); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(-size * 0.18, -size * 0.05, Math.max(2, size * 0.05), 0, TAU); g.fill();
    }

    // Authentic Anime Genga (原画) Frame for `sakuga` variant & `sakuga_keyframe`!
    if (l.variantId === 'sakuga' || l.behavior === 'keyframe') {
      this._drawGengaFrame(g, size, l);
    }
    g.restore();

    // ─── 3. Front Crisp Accents (non-suppressing: anger mark + shiny + eldritch can all show!) ──
    if (l.overcharged) {
      this._drawOverchargedArcs(g, size);
    }
    if (l.isCrown) {
      this._drawCrownSticker(g, size, k);
    }
    if (l.behavior === 'pinch') {
      this._drawAngerMark(g, size * 0.38, -size * 0.34, Math.max(7, size * 0.13));
    }
    if (l.variantId === 'shiny' || l.gilded) {
      for (let i = 0; i < 3; i++) {
        const a = this.t * 3.8 + (i / 3) * TAU;
        const gx = Math.cos(a) * size * 0.56;
        const gy = Math.sin(a) * size * 0.42;
        this._drawFourStar(g, gx, gy, Math.max(4, size * 0.085), '#fff9c4', '#d98a00');
      }
    }
    if (l.variantId === 'eldritch') {
      for (let i = 0; i < 2; i++) {
        const a = this.t * 2.2 + i * Math.PI;
        const ex = Math.cos(a) * size * 0.54;
        const ey = Math.sin(a) * size * 0.38;
        const er = Math.max(5, size * 0.08);
        g.fillStyle = '#ffd84d'; g.strokeStyle = INK; g.lineWidth = 1.6;
        g.beginPath(); g.ellipse(ex, ey, er * 1.35, er * 0.72, 0, 0, TAU); g.fill(); g.stroke();
        g.fillStyle = INK;
        g.beginPath(); g.ellipse(ex, ey, er * 0.32, er * 0.62, 0, 0, TAU); g.fill();
      }
    }

    g.restore();
  }

  _drawBehaviorBackdrop(g, l, size, k) {
    const b = l.behavior;
    if (b === 'splash') {
      // Crisp cel-shaded water burst chevron fan behind splashing starter fish!
      g.save();
      g.strokeStyle = 'rgba(200, 248, 255, 0.85)';
      g.lineWidth = Math.max(2.2, size * 0.04);
      g.lineCap = 'round';
      for (let i = -1; i <= 1; i++) {
        const ang = i * 0.52 + Math.PI * 0.5;
        g.beginPath();
        g.moveTo(Math.cos(ang) * size * 0.34, Math.sin(ang) * size * 0.24);
        g.lineTo(Math.cos(ang) * size * 0.58, Math.sin(ang) * size * 0.44);
        g.stroke();
      }
      g.restore();
    } else if (b === 'ufo_beam' && k < 0.78) {
      const beamH = size * 1.15;
      const bg = g.createLinearGradient(0, 0, 0, beamH);
      bg.addColorStop(0, 'rgba(80, 255, 220, 0.55)');
      bg.addColorStop(1, 'rgba(80, 255, 220, 0)');
      g.fillStyle = bg;
      g.beginPath();
      g.moveTo(-size * 0.14, 0); g.lineTo(size * 0.14, 0);
      g.lineTo(size * 0.48, beamH); g.lineTo(-size * 0.48, beamH);
      g.closePath(); g.fill();
      g.strokeStyle = 'rgba(180, 255, 240, 0.78)';
      g.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const rp = (this.t * 2 + i * 0.33) % 1;
        g.beginPath();
        g.ellipse(0, beamH * (1 - rp), size * (0.18 + (1 - rp) * 0.26), 6, 0, 0, TAU);
        g.stroke();
      }
    } else if (b === 'eldritch') {
      g.save();
      g.rotate(-0.18 + k * 0.6);
      g.fillStyle = 'rgba(26, 8, 52, 0.52)';
      g.strokeStyle = '#c94cff';
      g.lineWidth = 3.2;
      g.beginPath(); g.ellipse(0, 0, size * 0.58, size * 0.36, 0, 0, TAU); g.fill(); g.stroke();
      g.strokeStyle = '#ff3878';
      g.lineWidth = 1.6;
      g.setLineDash([10, 7]);
      g.beginPath(); g.ellipse(0, 0, size * 0.64, size * 0.42, 0, this.t * 1.5, this.t * 1.5 + TAU); g.stroke();
      g.setLineDash([]);
      g.restore();
    } else if (b === 'gravity') {
      g.save();
      g.rotate(this.t * 3.8);
      g.strokeStyle = '#ff9d42'; g.lineWidth = 4.5;
      g.beginPath(); g.ellipse(0, 0, size * 0.62, size * 0.22, 0.2, 0, TAU); g.stroke();
      g.strokeStyle = '#b53dff'; g.lineWidth = 2.4;
      g.beginPath(); g.ellipse(0, 0, size * 0.70, size * 0.26, -0.15, 0, TAU); g.stroke();
      g.restore();
    } else if (b === 'golden') {
      g.save();
      g.rotate(this.t * 0.9);
      const rays = 10;
      g.fillStyle = 'rgba(255, 224, 96, 0.36)';
      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * TAU;
        g.beginPath();
        g.moveTo(0, 0);
        g.arc(0, 0, size * 0.72, a, a + 0.24);
        g.closePath();
        g.fill();
      }
      g.restore();
    } else if (b === 'breach') {
      g.save();
      g.strokeStyle = '#ffffff';
      g.lineWidth = Math.max(3, size * 0.04);
      g.lineCap = 'round';
      for (const dir of [-1, 1]) {
        g.beginPath();
        g.moveTo(dir * size * 0.14, size * 0.22);
        g.quadraticCurveTo(dir * size * 0.44, -size * 0.02, dir * size * 0.62, size * 0.30);
        g.stroke();
      }
      g.restore();
    } else if (b === 'glide' || b === 'serpent' || b === 'graceful') {
      g.save();
      g.strokeStyle = b === 'graceful' ? 'rgba(255, 162, 212, 0.72)' : 'rgba(130, 244, 255, 0.68)';
      g.lineWidth = Math.max(2.5, size * 0.035);
      g.lineCap = 'round';
      g.beginPath();
      g.arc(-size * 0.14, size * 0.06, size * 0.48, 0.4, 2.4);
      g.stroke();
      g.restore();
    } else if (b === 'hover') {
      const flick = 0.8 + Math.sin(this.t * 42) * 0.25;
      for (const ox of [-size * 0.24, size * 0.24]) {
        g.fillStyle = '#00e5ff';
        g.beginPath();
        g.moveTo(ox - size * 0.06, size * 0.24);
        g.lineTo(ox + size * 0.06, size * 0.24);
        g.lineTo(ox, size * (0.24 + 0.34 * flick));
        g.closePath();
        g.fill();
      }
    } else if (b === 'glow') {
      const grad = g.createRadialGradient(0, 0, 4, 0, 0, size * 0.66);
      grad.addColorStop(0, 'rgba(130, 255, 224, 0.56)');
      grad.addColorStop(1, 'rgba(130, 255, 224, 0)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(0, 0, size * 0.66, 0, TAU); g.fill();
    } else if (b === 'zap') {
      g.save();
      g.strokeStyle = '#ffd84d';
      g.lineWidth = 2.4;
      for (let i = 0; i < 3; i++) {
        const a = this.t * 8 + i * 2.1;
        g.beginPath();
        g.moveTo(Math.cos(a) * size * 0.3, Math.sin(a) * size * 0.25);
        g.lineTo(Math.cos(a + 0.3) * size * 0.52, Math.sin(a + 0.3) * size * 0.44);
        g.lineTo(Math.cos(a) * size * 0.62, Math.sin(a) * size * 0.52);
        g.stroke();
      }
      g.restore();
    } else if (b === 'tentacle') {
      g.save();
      g.strokeStyle = '#8b24c9';
      g.lineWidth = Math.max(3, size * 0.036);
      g.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const off = (i - 1) * size * 0.16;
        g.beginPath();
        g.moveTo(off, size * 0.15);
        g.quadraticCurveTo(off + Math.sin(this.t * 10 + i) * 20, size * 0.42, off - Math.cos(this.t * 8 + i) * 14, size * 0.60);
        g.stroke();
      }
      g.restore();
    } else if (b === 'thrash') {
      g.save();
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2.8;
      g.beginPath();
      g.arc(0, 0, size * 0.54, -0.8, 0.7);
      g.stroke();
      g.beginPath();
      g.arc(0, 0, size * 0.54, Math.PI - 0.8, Math.PI + 0.7);
      g.stroke();
      g.restore();
    }
  }

  _drawVariantBackdrop(g, l, size) {
    const hasVariant = l.variantId !== 'normal' || l.gilded || l.isCrown;
    const isBossBeh = l.behavior === 'eldritch' || l.behavior === 'gravity' || l.behavior === 'golden';
    if (l.tier >= 3 || hasVariant) {
      const auraCol = l.variantId === 'sakuga' ? 'rgba(255, 51, 119, 0.34)'
        : l.variantId === 'eldritch' ? 'rgba(181, 61, 255, 0.42)'
        : l.variantId === 'glitch' ? 'rgba(0, 229, 255, 0.38)'
        : (l.gilded || l.variantId === 'shiny' || l.isCrown) ? 'rgba(255, 216, 77, 0.40)'
        : hexToRgba(RARITY_META[l.rarity]?.color, 0.36);
      // Soft outer halo ring even on boss behaviors when they roll a special variant!
      if (isBossBeh && !hasVariant) return;
      const rad = size * (isBossBeh ? 0.78 : 0.66);
      const grad = g.createRadialGradient(0, 0, 4, 0, 0, rad);
      grad.addColorStop(0, auraCol);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(0, 0, rad, 0, TAU); g.fill();
    }
  }

  /** Authentic Japanese Animation Genga (原画) peg-bar + corner ticks + cut label, scaled with sprite size! */
  _drawGengaFrame(g, size) {
    const hw = size * 0.56;
    const hh = size * 0.50;
    const tk = Math.max(8, size * 0.14);
    const sc = clamp(size / 96, 0.55, 1.5);
    g.save();
    g.fillStyle = 'rgba(255, 250, 236, 0.16)';
    g.fillRect(-hw, -hh, hw * 2, hh * 2);

    g.lineCap = 'square';
    g.strokeStyle = '#ff3377';
    g.lineWidth = 2.4 * Math.min(1.2, sc);
    for (const [cx, cy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      g.beginPath();
      g.moveTo(cx * hw, cy * (hh - tk));
      g.lineTo(cx * hw, cy * hh);
      g.lineTo(cx * (hw - tk), cy * hh);
      g.stroke();
    }
    g.strokeStyle = '#00c8ff';
    g.lineWidth = 1.5 * Math.min(1.2, sc);
    g.beginPath();
    g.moveTo(-hw - 3, -hh - 3 + tk * 0.7); g.lineTo(-hw - 3, -hh - 3); g.lineTo(-hw - 3 + tk * 0.7, -hh - 3);
    g.moveTo(hw + 3, hh + 3 - tk * 0.7); g.lineTo(hw + 3, hh + 3); g.lineTo(hw + 3 - tk * 0.7, hh + 3);
    g.stroke();

    const py = -hh - 6 * sc;
    g.fillStyle = '#ffffff';
    g.strokeStyle = INK;
    g.lineWidth = 1.3;
    g.beginPath(); g.arc(0, py, 3.0 * sc, 0, TAU); g.fill(); g.stroke();
    g.beginPath(); g.roundRect(-22 * sc, py - 2.1 * sc, 10 * sc, 4.2 * sc, 2 * sc); g.fill(); g.stroke();
    g.beginPath(); g.roundRect(12 * sc, py - 2.1 * sc, 10 * sc, 4.2 * sc, 2 * sc); g.fill(); g.stroke();

    g.font = `900 ${Math.round(clamp(9 * sc, 7, 13))}px monospace`;
    g.fillStyle = '#ff3377';
    g.textAlign = 'right';
    g.fillText('CUT-01', hw - 3 * sc, hh - 4 * sc);
    g.restore();
  }

  _drawOverchargedArcs(g, size) {
    g.save();
    const r = size * 0.48;
    for (let i = 0; i < 4; i++) {
      const a0 = this.t * 9 + (i / 4) * TAU;
      const x0 = Math.cos(a0) * r * 0.85;
      const y0 = Math.sin(a0) * r * 0.65;
      const x1 = Math.cos(a0 + 0.65) * r * 1.05;
      const y1 = Math.sin(a0 + 0.65) * r * 0.85;
      const mx = (x0 + x1) * 0.5 + Math.sin(this.t * 50 + i) * 6;
      const my = (y0 + y1) * 0.5 + Math.cos(this.t * 44 + i) * 6;
      g.strokeStyle = i % 2 === 0 ? '#ffd84d' : '#42f2ff';
      g.lineWidth = 2.6;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(mx, my); g.lineTo(x1, y1); g.stroke();
    }
    g.restore();
  }

  _drawCrownSticker(g, size, k) {
    const bob = Math.sin(k * 12) * 3;
    const cw = clamp(size * 0.24, 14, 28);
    const cy = -size * 0.46 + bob;
    g.save();
    g.translate(0, cy);
    g.rotate(Math.sin(k * 8) * 0.10);
    g.fillStyle = '#ffd84d';
    g.strokeStyle = INK;
    g.lineWidth = 2.0;
    g.beginPath();
    g.moveTo(-cw * 0.5, cw * 0.35);
    g.lineTo(-cw * 0.6, -cw * 0.25);
    g.lineTo(-cw * 0.18, cw * 0.02);
    g.lineTo(0, -cw * 0.45);
    g.lineTo(cw * 0.18, cw * 0.02);
    g.lineTo(cw * 0.6, -cw * 0.25);
    g.lineTo(cw * 0.5, cw * 0.35);
    g.closePath();
    g.fill(); g.stroke();
    g.fillStyle = '#ff3377';
    g.beginPath(); g.arc(0, cw * 0.12, cw * 0.11, 0, TAU); g.fill();
    g.restore();
  }

  _drawAngerMark(g, x, y, s) {
    g.save();
    g.translate(x, y);
    g.strokeStyle = '#ff3366';
    g.lineWidth = 2.6;
    g.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      g.save();
      g.rotate((i / 4) * TAU + Math.PI * 0.25);
      g.beginPath();
      g.moveTo(s * 0.22, s * 0.72);
      g.quadraticCurveTo(s * 0.22, s * 0.22, s * 0.72, s * 0.22);
      g.stroke();
      g.restore();
    }
    g.restore();
  }

  _drawFourStar(g, x, y, r, fill, stroke) {
    g.fillStyle = fill; g.strokeStyle = stroke; g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(x, y - r * 1.45); g.lineTo(x + r * 0.45, y - r * 0.4);
    g.lineTo(x + r * 1.45, y); g.lineTo(x + r * 0.45, y + r * 0.4);
    g.lineTo(x, y + r * 1.45); g.lineTo(x - r * 0.45, y + r * 0.4);
    g.lineTo(x - r * 1.45, y); g.lineTo(x - r * 0.45, y - r * 0.4);
    g.closePath();
    g.fill(); g.stroke();
  }

  drawStickers(g, W, H) {
    for (const st of this.stickers) {
      const k = clamp(st.t / st.dur, 0, 1);
      const sc = easeOutBack(clamp(k / 0.22, 0, 1)) * (k > 0.72 ? 1 - (k - 0.72) / 0.28 : 1);
      if (sc < 0.05) continue;
      const sx = clamp(st.x, 56, W - 56);
      const sy = clamp(st.y - easeOutCubic(k) * 28, 34, H - 40);
      g.save();
      g.translate(sx, sy);
      g.rotate(0.08);
      g.scale(sc, sc);
      g.font = 'italic 900 12px "Avenir Next", "PingFang SC", sans-serif';
      const w = g.measureText(st.text).width + 18;
      g.fillStyle = st.fill;
      g.strokeStyle = INK;
      g.lineWidth = 2.4;
      g.beginPath(); g.roundRect(-w * 0.5, -12, w, 24, 999); g.fill(); g.stroke();
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.fillText(st.text, 0, 4);
      g.restore();
    }
  }
}
