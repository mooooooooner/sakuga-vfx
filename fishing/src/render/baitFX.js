// Dedicated Full-Lifecycle Bait VFX Module for 《Koma 异界垂钓录》
// Covers ALL 4 specialty baits + Dual-Bait Synergy resonance:
//   - Physical equip toss arc (bait icon flies from Koma's paw to the bobber/water!)
//   - In-air casting ribbon trails & sparks
//   - Bespoke bobber landing plume & ripple
//   - Rich cel-shaded waiting water auras (golden giant silhouette, chest magnet arcs, mutant prism helix, turbo slipstreams)
//   - Dual-Bait intertwined DNA-helix resonance & synergy bursts when 2 baits are active
//   - Bite lure surge & subtle catch reinforcement

import { BAIT_MAP } from '../data/spots.js';
import { imageBank } from './imageBank.js';
import { INK, TAU, clamp, easeOutCubic, easeOutBack, drawAnimeRipple } from './vfxEngine.js';

export const BAIT_PALETTES = {
  bait_giant:  { c1: '#ffd84d', c2: '#ff8a1f', glow: 'rgba(255, 198, 72, 0.78)', particle: 'coin',    accent: '#fff4b8' },
  bait_chest:  { c1: '#ffe57f', c2: '#e89d10', glow: 'rgba(255, 214, 64, 0.82)', particle: 'star',    accent: '#ff5fa8' },
  bait_mutant: { c1: '#00e5ff', c2: '#b53dff', glow: 'rgba(181, 61, 255, 0.78)', particle: 'shard',   accent: '#ff5fa8' },
  bait_turbo:  { c1: '#ff5fa8', c2: '#ffffff', glow: 'rgba(255, 95, 168, 0.82)', particle: 'spark',   accent: '#7ef9ff' },
};

export class BaitFX {
  constructor() {
    this.t = 0;
    this.tosses = [];    // Flying bait icons thrown from Koma to bobber on equip
    this.surges = [];    // Bite / land bespoke burst rings
  }

  getActiveBaits(state, stats = null, overrideIds = null) {
    const src = Array.isArray(overrideIds) && overrideIds.length ? overrideIds : (state?.activeBaits || []);
    const cap = stats ? (stats.dualBait ? 2 : 1) : 2;
    const list = Array.isArray(overrideIds) && overrideIds.length
      ? src.filter((bid) => !!BAIT_MAP[bid])
      : src.filter((bid) => (state?.baits?.[bid] || 0) > 0 && !!BAIT_MAP[bid]);
    return list.slice(0, cap);
  }

  spawnEquipToss(baitId, fromX, fromY, toX, toY, mounted = true) {
    const def = BAIT_MAP[baitId];
    if (!def) return;
    if (this.tosses.length >= 6) this.tosses.shift();
    // On unmount, retract back toward Koma instead of throwing outward!
    this.tosses.push({
      baitId,
      imgSrc: def.img,
      x0: mounted ? fromX : toX,
      y0: mounted ? fromY : toY,
      x1: mounted ? toX : fromX,
      y1: mounted ? toY : fromY,
      t: 0,
      dur: mounted ? 0.56 : 0.36,
      mounted,
    });
  }

  onBobberLand(x, y, activeBaits, vfx) {
    if (!activeBaits.length) return;
    const isDual = activeBaits.length >= 2;
    for (const bid of activeBaits) {
      const p = BAIT_PALETTES[bid];
      if (!p) continue;
      if (this.surges.length >= 16) this.surges.shift();
      this.surges.push({ baitId: bid, kind: 'land', x, y, t: 0, dur: 0.72, isDual });
      if (vfx) {
        vfx.spawnParticles(x, y - 4, {
          count: isDual ? 5 : 6,
          kind: p.particle,
          color: p.c1,
          accent: p.c2,
          speed: bid === 'bait_turbo' ? 195 : 135,
          spread: 1.5,
          dir: -Math.PI * 0.5,
          grav: bid === 'bait_mutant' ? -40 : 180,
          size: bid === 'bait_giant' ? 5.6 : 4.4,
          life: 0.55,
        });
      }
    }
    if (isDual && vfx) {
      vfx.spawnKira(x, y - 14, { count: 4, radius: 11, color: '#ffffff', accent: '#ff5fa8', spread: 36 });
    }
  }

  onBite(x, y, activeBaits, vfx) {
    if (!activeBaits.length) return;
    for (const bid of activeBaits) {
      const p = BAIT_PALETTES[bid];
      if (!p) continue;
      if (this.surges.length >= 16) this.surges.shift();
      this.surges.push({ baitId: bid, kind: 'bite', x, y, t: 0, dur: 0.62, isDual: activeBaits.length >= 2 });
      if (vfx) {
        if (bid === 'bait_mutant') {
          vfx.spawnKira(x, y - 14, { count: 4, radius: 12, color: '#00e5ff', accent: '#b53dff', spread: 38 });
        } else if (bid === 'bait_chest') {
          vfx.spawnParticles(x, y - 6, { count: 6, kind: 'star', color: '#ffe57f', accent: '#ff5fa8', speed: 155, spread: TAU, grav: 110, size: 5, life: 0.52 });
        } else if (bid === 'bait_turbo') {
          vfx.spawnParticles(x, y - 4, { count: 7, kind: 'spark', color: '#ff5fa8', accent: '#ffffff', speed: 220, spread: TAU, grav: 40, size: 4.5, life: 0.36 });
        } else if (bid === 'bait_giant') {
          vfx.spawnRipple(x, y + 4, { rx: 68, ry: 24, dur: 0.78, color: '#ffd84d', accent: '#ff8a1f', lw: 3.2, doubleRing: true });
        }
      }
    }
  }

  onCatch(x, y, activeBaits, vfx) {
    if (!activeBaits.length || !vfx) return;
    for (const bid of activeBaits) {
      const p = BAIT_PALETTES[bid];
      if (!p) continue;
      vfx.spawnParticles(x, y - 10, {
        count: bid === 'bait_mutant' ? 6 : 5,
        kind: p.particle,
        color: p.c1,
        accent: p.c2,
        speed: 170,
        spread: 1.7,
        dir: -Math.PI * 0.5,
        grav: bid === 'bait_mutant' ? -30 : 190,
        size: 4.8,
        life: 0.58,
      });
    }
  }

  update(dt, vfx) {
    this.t += dt;
    for (const tr of this.tosses) {
      tr.t += dt;
      if (tr.t >= tr.dur && !tr._landed) {
        tr._landed = true;
        if (tr.mounted && vfx) {
          const p = BAIT_PALETTES[tr.baitId] || BAIT_PALETTES.bait_giant;
          vfx.spawnWaterSplash(tr.x1, tr.y1, { scale: 0.74, tier: 2, color: p.c1, foamColor: '#ffffff', droplets: 8, mist: true });
          vfx.spawnRipple(tr.x1, tr.y1, { rx: 62, ry: 21, dur: 0.9, color: p.c1, accent: p.c2, lw: 3.0, doubleRing: true });
          vfx.spawnKira(tr.x1, tr.y1 - 14, { count: 4, radius: 10, color: '#ffffff', accent: p.c1, spread: 34 });
        }
      }
    }
    this.tosses = this.tosses.filter((tr) => tr.t < tr.dur);

    for (const s of this.surges) s.t += dt;
    this.surges = this.surges.filter((s) => s.t < s.dur);
  }

  /** Draws rich cel-shaded in-air ribbon behind the flying bobber during `casting`! */
  drawCastTrail(g, x0, y0, x1, y1, castFrac, activeBaits) {
    if (!activeBaits.length) return;
    const isDual = activeBaits.length >= 2;
    g.save();
    for (let bIdx = 0; bIdx < activeBaits.length; bIdx++) {
      const bid = activeBaits[bIdx];
      const pal = BAIT_PALETTES[bid];
      if (!pal) continue;
      const steps = 10;
      for (let i = 1; i <= steps; i++) {
        const back = i / steps;
        const f = clamp(castFrac - back * 0.42, 0, 1);
        if (f <= 0) continue;
        const e = easeOutCubic(f);
        let px = x0 + (x1 - x0) * e;
        let py = y0 + (y1 - y0) * e - Math.sin(f * Math.PI) * 108;
        if (bid === 'bait_mutant' || isDual) {
          const wave = Math.sin(f * 26 + this.t * 14 + bIdx * Math.PI) * (isDual ? 9 : 6);
          const waveX = Math.cos(f * 26 + this.t * 14 + bIdx * Math.PI) * (isDual ? 4.5 : 3);
          px += waveX;
          py += wave;
        }
        const fade = 1 - back;
        const sz = fade * (bid === 'bait_giant' ? 6.4 : bid === 'bait_turbo' ? 5.2 : 4.8);
        if (sz < 0.8) continue;

        g.globalAlpha = clamp(fade * 0.92 + 0.08, 0, 1);
        if (bid === 'bait_turbo' && i % 2 === 0) {
          // True derivative tangent of the eased parabolic cast arc!
          const deDf = 3 * Math.pow(1 - f, 2);
          const dxDf = (x1 - x0) * deDf;
          const dyDf = (y1 - y0) * deDf - Math.cos(f * Math.PI) * 108 * Math.PI;
          const ang = Math.atan2(dyDf, dxDf);
          g.save();
          g.translate(px, py);
          g.rotate(ang);
          g.strokeStyle = i % 4 === 0 ? '#ffffff' : pal.c1;
          g.lineWidth = 2.4 * (1 - back * 0.5);
          g.beginPath();
          g.moveTo(-sz * 1.4, -sz * 1.2);
          g.lineTo(sz * 0.8, 0);
          g.lineTo(-sz * 1.4, sz * 1.2);
          g.stroke();
          g.restore();
        } else if (bid === 'bait_chest') {
          this._drawDiamond(g, px, py, sz * 1.25, pal.c1, '#b87400');
        } else if (bid === 'bait_mutant') {
          this._drawDiamond(g, px, py, sz * 1.15, i % 2 === 0 ? '#00e5ff' : '#b53dff', '#ffffff');
        } else {
          g.fillStyle = i % 2 === 0 ? pal.c1 : pal.accent;
          g.strokeStyle = INK;
          g.lineWidth = 1.2;
          g.beginPath();
          g.arc(px, py, sz, 0, TAU);
          g.fill();
          g.stroke();
        }
      }
    }
    g.restore();
  }

  /** Draws water auras under active bobbers, plus dual-bait DNA helix synergy! */
  drawWaterAuras(g, x, y, activeBaits, waitProgress = 0) {
    if (!activeBaits.length) return;
    const boost = 1 + clamp(waitProgress, 0, 1) * 0.28;
    const speedBoost = 1 + clamp(waitProgress, 0, 1) * 0.45;
    for (const bid of activeBaits) {
      this._drawSingleBaitAura(g, bid, x, y, boost, speedBoost);
    }
    if (activeBaits.length >= 2) {
      this._drawDualSynergy(g, x, y, activeBaits[0], activeBaits[1], boost);
    }
  }

  _drawSingleBaitAura(g, bid, x, y, boost, speedBoost) {
    g.save();
    if (bid === 'bait_giant') {
      for (let i = 0; i < 3; i++) {
        const p = (this.t * 0.56 * speedBoost + i * 0.33) % 1;
        g.strokeStyle = i % 2 === 0 ? '#ffd84d' : '#ff8a1f';
        g.globalAlpha = (1 - p) * 0.82;
        g.lineWidth = 2.6 * (1 - p * 0.5);
        g.beginPath();
        g.ellipse(x, y + 6, (18 + p * 54) * boost, (18 + p * 54) * 0.34 * boost, 0, 0, TAU);
        g.stroke();
      }
      g.globalAlpha = 1;
      const ang = this.t * 1.25 * speedBoost;
      const sx = x + Math.cos(ang) * 46 * Math.min(1.15, boost);
      const sy = y + 13 + Math.sin(ang) * 15 * Math.min(1.15, boost);
      g.save();
      g.translate(sx, sy);
      g.rotate(ang + Math.PI * 0.5);
      g.fillStyle = 'rgba(255, 194, 48, 0.30)';
      g.strokeStyle = 'rgba(255, 240, 150, 0.55)';
      g.lineWidth = 1.4;
      g.beginPath(); g.ellipse(0, 0, 20, 6.8, 0, 0, TAU); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(-17, 0); g.lineTo(-28, -7.5); g.lineTo(-28, 7.5); g.closePath(); g.fill();
      g.restore();
      for (let i = 0; i < 5; i++) {
        const ph = (this.t * 0.9 * speedBoost + i * 0.2) % 1;
        const r = (2.6 + (1 - ph) * 2.0);
        g.fillStyle = '#ffe57f';
        g.strokeStyle = '#c46a00';
        g.lineWidth = 1.1;
        g.beginPath();
        g.arc(x + Math.sin(this.t * 2.2 + i * 1.7) * 24, y + 6 - ph * 26 * boost, r, 0, TAU);
        g.fill(); g.stroke();
      }
    } else if (bid === 'bait_chest') {
      // Sunken glowing treasure chest silhouette shimmering beneath the waves!
      const bob = Math.sin(this.t * 2.4) * 2.5;
      g.save();
      g.translate(x + 6, y + 14 + bob);
      g.globalAlpha = 0.26 + (boost - 1) * 0.55;
      g.fillStyle = '#ffd84d';
      g.strokeStyle = '#a06000';
      g.lineWidth = 1.3;
      g.beginPath(); g.roundRect(-11, -7, 22, 13, 3); g.fill(); g.stroke();
      g.fillStyle = '#fff5bd';
      g.fillRect(-10, -2, 20, 2.5);
      g.restore();

      for (let i = 0; i < 2; i++) {
        const p = 1 - ((this.t * 0.72 * speedBoost + i * 0.5) % 1);
        g.strokeStyle = '#ffd84d';
        g.globalAlpha = 0.85 * (1 - p * 0.4);
        g.lineWidth = 2.4;
        g.setLineDash([9, 6]);
        g.beginPath();
        g.ellipse(x, y + 5, (16 + p * 50) * boost, (16 + p * 50) * 0.34 * boost, 0, 0, TAU);
        g.stroke();
      }
      g.setLineDash([]);
      g.globalAlpha = 1;
      for (let i = 0; i < 4; i++) {
        const a = this.t * 1.8 * speedBoost + (i / 4) * TAU;
        const rad = (28 + Math.sin(this.t * 3 + i) * 5) * boost;
        const gx = x + Math.cos(a) * rad;
        const gy = y + 3 + Math.sin(a) * rad * 0.34 - Math.abs(Math.sin(this.t * 2.4 + i)) * 8;
        this._drawFourStar(g, gx, gy, 4.4 + Math.sin(this.t * 6 + i) * 1.3, '#fff7bd', '#c97e00');
      }
    } else if (bid === 'bait_mutant') {
      const cols = ['#00e5ff', '#b53dff', '#ff5fa8'];
      for (let i = 0; i < 3; i++) {
        const rot = this.t * (1.5 + i * 0.4) * speedBoost + i * 2.1;
        g.strokeStyle = cols[i];
        g.globalAlpha = 0.78;
        g.lineWidth = 2.3;
        g.beginPath();
        g.ellipse(x, y + 4, (24 + i * 9) * boost, (9 + i * 3.4) * boost, Math.sin(rot * 0.5) * 0.25, rot, rot + Math.PI * 1.2);
        g.stroke();
      }
      g.globalAlpha = 1;
      for (let i = 0; i < 5; i++) {
        const ph = (this.t * 0.8 * speedBoost + i * 0.2) % 1;
        const dx = x + Math.cos(this.t * 2.4 + i * 1.3) * 28 * boost;
        const dy = y + 4 - ph * 34 * boost;
        g.save();
        g.translate(dx, dy);
        g.rotate(this.t * 3.6 + i);
        const s = 4.6 * (1 - ph * 0.45);
        this._drawDiamond(g, 0, 0, s, cols[i % 3], '#ffffff');
        g.restore();
      }
    } else if (bid === 'bait_turbo') {
      for (let i = 0; i < 3; i++) {
        const p = 1 - ((this.t * 2.15 * speedBoost + i * 0.33) % 1);
        g.strokeStyle = i % 2 === 0 ? '#ff5fa8' : '#ffffff';
        g.globalAlpha = 0.85 * (1 - p * 0.3);
        g.lineWidth = 2.2 + (1 - p) * 1.8;
        g.beginPath();
        g.ellipse(x, y + 5, (13 + p * 44) * boost, (13 + p * 44) * 0.34 * boost, 0, 0, TAU);
        g.stroke();
      }
      g.globalAlpha = 1;
      for (let i = 0; i < 4; i++) {
        const a = this.t * 6.5 * speedBoost + (i / 4) * TAU;
        const rx = x + Math.cos(a) * 26 * boost;
        const ry = y + 4 + Math.sin(a) * 9 * boost;
        g.strokeStyle = i % 2 === 0 ? '#ff5fa8' : '#7ef9ff';
        g.lineWidth = 2.2;
        g.beginPath();
        g.moveTo(rx, ry);
        g.lineTo(rx - Math.cos(a) * 10, ry - Math.sin(a) * 3.4);
        g.stroke();
      }
    }
    g.restore();
  }

  _drawDualSynergy(g, x, y, bidA, bidB, boost) {
    const pA = BAIT_PALETTES[bidA] || BAIT_PALETTES.bait_giant;
    const pB = BAIT_PALETTES[bidB] || BAIT_PALETTES.bait_mutant;
    g.save();
    // Rising intertwined DNA double-helix synergy ribbon!
    const rungs = 7;
    for (let i = 0; i < rungs; i++) {
      const k = i / (rungs - 1);
      const hy = y + 4 - k * 36 * boost;
      const ph = this.t * 3.8 + k * Math.PI * 2.2;
      const ox = Math.sin(ph) * 20 * (1 - k * 0.25);
      g.strokeStyle = 'rgba(255,255,255,0.42)';
      g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(x - ox, hy); g.lineTo(x + ox, hy); g.stroke();
      g.fillStyle = pA.c1;
      g.beginPath(); g.arc(x + ox, hy, 2.5, 0, TAU); g.fill();
      g.fillStyle = pB.c1;
      g.beginPath(); g.arc(x - ox, hy, 2.5, 0, TAU); g.fill();
    }

    const pulse = (this.t * 0.9) % 1;
    g.strokeStyle = '#ffffff';
    g.globalAlpha = (1 - pulse) * 0.65;
    g.lineWidth = 1.8;
    g.beginPath();
    g.ellipse(x, y + 5, (34 + pulse * 30) * boost, (12 + pulse * 10) * boost, 0, 0, TAU);
    g.stroke();
    g.globalAlpha = 1;

    for (let i = 0; i < 2; i++) {
      const a = this.t * 2.8 + i * Math.PI;
      const gx = x + Math.cos(a) * 36;
      const gy = y + 4 + Math.sin(a) * 12;
      const pal = i === 0 ? pA : pB;
      g.fillStyle = pal.c1;
      g.strokeStyle = INK;
      g.lineWidth = 1.8;
      g.beginPath(); g.arc(gx, gy, 4.6, 0, TAU); g.fill(); g.stroke();
    }
    g.restore();
  }

  /** Draws active equip tosses and land/bite surge rings on top of water. */
  drawFront(g) {
    for (const s of this.surges) {
      const k = clamp(s.t / s.dur, 0, 1);
      const pal = BAIT_PALETTES[s.baitId];
      if (!pal) continue;
      if (s.kind === 'bite' && s.baitId === 'bait_turbo') {
        const rx = 20 + easeOutCubic(k) * 86;
        g.save();
        g.strokeStyle = '#ffffff';
        g.lineWidth = (1 - k) * 7 + 1;
        g.beginPath(); g.ellipse(s.x, s.y - 6, rx, rx * 0.24, 0, 0, TAU); g.stroke();
        g.strokeStyle = '#ff5fa8';
        g.lineWidth = (1 - k) * 4;
        g.stroke();
        g.restore();
      } else {
        drawAnimeRipple(g, s.x, s.y + 4, s.isDual ? 74 : 58, 22, k, {
          color: pal.c1,
          accent: pal.c2,
          lw: s.kind === 'bite' ? 3.2 : 2.4,
          doubleRing: true,
        });
      }
    }

    for (const tr of this.tosses) {
      const k = clamp(tr.t / tr.dur, 0, 1);
      const e = easeOutCubic(k);
      const px = tr.x0 + (tr.x1 - tr.x0) * e;
      const py = tr.y0 + (tr.y1 - tr.y0) * e - Math.sin(k * Math.PI) * (tr.mounted ? 115 : 46);
      const img = imageBank.get(tr.imgSrc);
      const pal = BAIT_PALETTES[tr.baitId] || BAIT_PALETTES.bait_giant;
      const sc = tr.mounted ? (easeOutBack(clamp(k * 2.5, 0, 1)) * (k > 0.85 ? 1 - (k - 0.85) / 0.15 : 1)) : (1 - k * 0.85);

      g.save();
      g.translate(px, py);
      g.fillStyle = pal.c1;
      g.strokeStyle = INK;
      g.lineWidth = 2.2;
      g.beginPath(); g.arc(0, 0, 18 * sc, 0, TAU); g.fill(); g.stroke();
      g.rotate(k * Math.PI * (tr.mounted ? 3.2 : -2.2));
      if (img) {
        const s = 30 * sc;
        g.drawImage(img, -s * 0.5, -s * 0.5, s, s);
      }
      g.restore();
    }
  }

  _drawDiamond(g, x, y, r, fill, stroke) {
    g.fillStyle = fill;
    g.strokeStyle = stroke;
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(x, y - r); g.lineTo(x + r * 0.72, y); g.lineTo(x, y + r); g.lineTo(x - r * 0.72, y);
    g.closePath();
    g.fill(); g.stroke();
  }

  _drawFourStar(g, x, y, r, fill, stroke) {
    g.fillStyle = fill;
    g.strokeStyle = stroke;
    g.lineWidth = 1.0;
    g.beginPath();
    g.moveTo(x, y - r * 1.45); g.lineTo(x + r * 0.46, y - r * 0.4);
    g.lineTo(x + r * 1.45, y); g.lineTo(x + r * 0.46, y + r * 0.4);
    g.lineTo(x, y + r * 1.45); g.lineTo(x - r * 0.46, y + r * 0.4);
    g.lineTo(x - r * 1.45, y); g.lineTo(x - r * 0.46, y - r * 0.4);
    g.closePath();
    g.fill(); g.stroke();
  }
}
