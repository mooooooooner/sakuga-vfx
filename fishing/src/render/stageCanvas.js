// High-DPI Sakuga Fishing Stage Canvas Renderer:
// Renders parallax scene, dynamic animated water, ambient particles, ALL 12 Set Visual Mechanics,
// Koma + Clones + Mecha Sidekick + 3 Active Spirits, custom fishing lines & bobbers,
// leaping catches (with variant shaders), QTE Impact Flash, and 4-Panel Manga Split!

import { SPOT_MAP, RARITY_META, CHEST_MAP, BAIT_MAP } from '../data/spots.js';
import { SET_MAP, gearAssetPath } from '../data/sets.js';
import { imageBank } from './imageBank.js';
import { KomaActor } from './komaActor.js';
import { fmtNum, fmtWeight } from '../core/format.js';
import { sfxAudio } from '../core/audio.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class StageCanvas {
  constructor(canvasEl, store, loop, spiritCtrl) {
    this.canvas = canvasEl;
    this.g = canvasEl.getContext('2d');
    this.store = store;
    this.loop = loop;
    this.spiritCtrl = spiritCtrl;
    this.koma = new KomaActor();

    this.W = 960;
    this.H = 540;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.t = 0;
    this.shake = 0;
    this.impactFlashT = 0;
    this.pointer = null;

    // Animated stage entities
    this.ambientParts = [];
    this.leapers = [];      // Leaping caught fish/UFO/Leviathan sprites
    this.popups = [];       // Floating manga value / loot popups
    this.fxOverlays = [];   // Active dramatic set skill visuals (orbital beam, pirate ship, torii, whitehole, etc.)
    this.waterRipples = []; // Concentric water rings
    this.cannonRecoil = 0;

    this._bindStoreEvents();
    this._bindPointerEvents();
    this._initAmbient();
  }

  _initAmbient() {
    this.ambientParts = Array.from({ length: 28 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.35) * 0.03,
      vy: (Math.random() - 0.5) * 0.025,
      size: 2.5 + Math.random() * 4.5,
      ph: Math.random() * TAU,
    }));
  }

  _pageCoord(nx, ny) {
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + scrollX + nx * r.width, y: r.top + scrollY + ny * r.height };
  }

  _bindStoreEvents() {
    const fx = window.SakugaFX;

    this.store.on('catch', (res) => {
      const { catchObj, value, isNewSpecies, perfectFlash, xNorm, yNorm, chestDroppedId, eggDropped } = res;
      const tier = catchObj.species.tier;
      this.koma.bounceCreel();

      // Launch dramatic leaping fish sprite from water toward dock!
      this.leapers.push({
        imgSrc: catchObj.species.img,
        x0: xNorm,
        y0: yNorm,
        x1: 0.24 + Math.random() * 0.14,
        y1: 0.44 - Math.min(0.18, (tier - 1) * 0.04),
        t: 0,
        dur: tier >= 4 ? 1.75 : tier >= 3 ? 1.35 : 0.95,
        scale: (catchObj.species.scale || 1) * (catchObj.isCrown ? 1.28 : 1),
        rarity: catchObj.species.rarity,
        variantId: catchObj.variant.id,
        gilded: catchObj.gilded,
        overcharged: catchObj.overcharged,
        tier,
        name: catchObj.species.name,
      });

      // Manga coin & title popup
      const badge = `${catchObj.variant.badge}${catchObj.isCrown ? '👑' : ''}${isNewSpecies ? 'NEW! ' : ''}`;
      this.popups.push({
        x: xNorm,
        y: yNorm - 0.06,
        text: `${badge}${catchObj.species.name}`,
        sub: `+${fmtNum(value)} 🪙${chestDroppedId ? ' +📦' : ''}${eggDropped ? ' +🥚' : ''}`,
        color: RARITY_META[catchObj.species.rarity]?.color || '#1d1a4a',
        big: tier >= 3 || isNewSpecies || perfectFlash,
        t: 0,
        dur: tier >= 3 ? 2.1 : 1.45,
      });

      // Koma reacts verbally to rare+ or brand new species!
      if (tier >= 3 || isNewSpecies || catchObj.variant.id !== 'normal') {
        this.koma.say(catchObj.species.quip || `${catchObj.species.name}到手！★`, 2.6);
        this.koma.setMood(tier >= 4 ? 'starry' : 'happy', 2.0);
      }

      // SakugaFX global anime bursts!
      if (fx) {
        const p = this._pageCoord(xNorm, yNorm);
        fx.splash(p.x, p.y, { w: 28 + tier * 14, h: 20 + tier * 12 });
        if (tier >= 2) fx.kira(p.x, p.y - 24, { r: 10 + tier * 3 });
        if (tier >= 3) {
          this.shake = Math.max(this.shake, tier >= 4 ? 14 : 7);
          fx.burst(p.x, p.y - 20, { r: 44 + tier * 12 });
          fx.shards(p.x, p.y - 14, { n: 8 + tier * 2, speed: 240 });
          fx.sfx(tier >= 4 ? 'don' : 'pon', p.x, p.y - 54, { size: tier >= 4 ? 54 : 36, ...fx.hollow() });
        } else if (Math.random() < 0.35) {
          fx.ticks(p.x, p.y - 12, { n: 3, len: 10 });
        }
      }
      if (tier >= 4) this.impactFlashT = 0.14;
    });

    this.store.on('stage-fx', (ev) => {
      const fx = window.SakugaFX;
      switch (ev.type) {
        case 'cast':
          this.koma.sqY.x = 1.18;
          if (fx) {
            const kp = this._pageCoord(0.22, 0.48);
            fx.lines(kp.x + 22, kp.y, { n: 5, dir: -0.2, len: 42 });
          }
          break;
        case 'bobber-land':
          this.waterRipples.push({ x: ev.xNorm, y: ev.yNorm, t: 0, dur: 0.9, col: '#ffffff', maxR: 38 });
          if (fx) {
            const p = this._pageCoord(ev.xNorm, ev.yNorm);
            fx.splash(p.x, p.y, { w: 22, h: 14, life: 0.45 });
          }
          break;
        case 'bite':
          this.waterRipples.push({ x: ev.line.xNorm, y: ev.line.yNorm, t: 0, dur: 0.8, col: '#ff5fa8', maxR: 54 });
          if (ev.catchObj?.species?.tier >= 3) {
            this.shake = Math.max(this.shake, 5);
            if (fx) {
              const p = this._pageCoord(ev.line.xNorm, ev.line.yNorm);
              fx.sfx('gogo', p.x, p.y - 45, { size: 32, ...fx.dotted() });
            }
          }
          break;
        case 'impact-flash':
          this.impactFlashT = 0.16;
          this.shake = Math.max(this.shake, 11);
          if (fx) {
            const p = this._pageCoord(0.55, 0.45);
            fx.burst(p.x, p.y, { r: 72 });
            fx.sfx('don', p.x, p.y - 20, { size: 62 });
          }
          break;
        case 'fever-start':
          this.shake = 9;
          this.koma.setMood('starry', 3.0);
          this.koma.say('FEVER 狂热爆发!! ★', 2.4);
          if (fx) {
            const p = this._pageCoord(0.2, 0.45);
            fx.burst(p.x, p.y, { r: 68 });
            fx.shards(p.x, p.y, { n: 12, speed: 280 });
            fx.sfx('don', p.x + 60, p.y - 40, { size: 54 });
          }
          break;
        case 'iaido-slash':
          this.fxOverlays.push({ kind: 'iaido', x: ev.xNorm, y: ev.yNorm, t: 0, dur: 0.55 });
          if (fx) {
            const p = this._pageCoord(ev.xNorm, ev.yNorm);
            fx.slash(p.x, p.y - 16, { len: 135, ang: -0.35, thick: 18 });
            fx.sfx('shu', p.x, p.y - 54, { size: 34 });
          }
          break;
        case 'koi-patrol':
          this.fxOverlays.push({ kind: 'koi-patrol', t: 0, dur: 1.6 });
          break;
        case 'torii-rain':
          this.fxOverlays.push({ kind: 'torii-rain', t: 0, dur: 2.8 });
          this.shake = 7;
          if (fx) {
            const p = this._pageCoord(0.65, 0.5);
            fx.burst(p.x, p.y, { r: 66 });
            fx.sfx('don', p.x, p.y - 50, { size: 48, ...fx.hollow() });
          }
          break;
        case 'pirate-cannon':
          this.cannonRecoil = 1;
          this.shake = 6;
          this.fxOverlays.push({ kind: 'cannonball', x1: ev.xNorm, y1: ev.yNorm, t: 0, dur: 0.42 });
          if (fx) {
            const p = this._pageCoord(ev.xNorm, ev.yNorm);
            fx.burst(p.x, p.y, { r: 42 });
            fx.puff(p.x, p.y - 10, { size: 14, n: 6 });
          }
          break;
        case 'pirate-barrage':
          this.shake = 13;
          this.fxOverlays.push({ kind: 'pirate-ship', t: 0, dur: 3.1 });
          if (fx) {
            for (let i = 0; i < 4; i++) {
              fx.later(i * 140, () => {
                const p = this._pageCoord(0.42 + i * 0.14, 0.72);
                fx.burst(p.x, p.y, { r: 52 });
                fx.splash(p.x, p.y, { w: 48, h: 36 });
              });
            }
            const c = this._pageCoord(0.62, 0.4);
            fx.sfx('don', c.x, c.y, { size: 58 });
          }
          break;
        case 'chain-lightning':
          this.fxOverlays.push({ kind: 'lightning', x: ev.xNorm, y: ev.yNorm, jumps: ev.jumps || 2, t: 0, dur: 0.65 });
          break;
        case 'orbital-beam':
          this.shake = 14;
          this.impactFlashT = 0.12;
          this.fxOverlays.push({ kind: 'orbital-beam', x: ev.xNorm, t: 0, dur: 2.0 });
          if (fx) {
            const p = this._pageCoord(ev.xNorm, 0.72);
            fx.burst(p.x, p.y, { r: 78 });
            fx.sfx('don', p.x, p.y - 80, { size: 56 });
          }
          break;
        case 'whitehole-burst':
          this.shake = 15;
          this.impactFlashT = 0.18;
          this.fxOverlays.push({ kind: 'whitehole', x: ev.xNorm, y: ev.yNorm, t: 0, dur: 1.8 });
          if (fx) {
            const p = this._pageCoord(ev.xNorm, ev.yNorm);
            fx.burst(p.x, p.y, { r: 90, spikes: 17 });
            fx.shards(p.x, p.y, { n: 16, speed: 320 });
            fx.sfx('don', p.x, p.y - 60, { size: 62 });
          }
          break;
        case 'tentacle-grab':
          this.fxOverlays.push({ kind: 'tentacle-grab', x: ev.xNorm, t: 0, dur: 1.2 });
          break;
        case 'spirit-bubble':
          this.fxOverlays.push({ kind: 'spirit-bubbles', t: 0, dur: 0.9 });
          break;
        case 'spirit-radar':
          this.fxOverlays.push({ kind: 'spirit-radar', t: 0, dur: 1.2 });
          break;
        case 'spirit-volt-dive':
          this.fxOverlays.push({ kind: 'lightning', x: 0.65, y: 0.72, jumps: 1, t: 0, dur: 0.55 });
          break;
        case 'spirit-bottle':
          this.popups.push({
            x: 0.28, y: 0.42,
            text: `发条雀采集 +${ev.dustGain} 粉尘`,
            sub: `+${fmtNum(ev.coinGain)} 🪙`,
            color: '#d49d43', big: false, t: 0, dur: 1.5,
          });
          break;
      }
    });
  }

  _bindPointerEvents() {
    this.canvas.addEventListener('pointermove', (e) => {
      const r = this.canvas.getBoundingClientRect();
      this.pointer = {
        x: clamp((e.clientX - r.left) / r.width, 0, 1),
        y: clamp((e.clientY - r.top) / r.height, 0, 1),
      };
    });
    this.canvas.addEventListener('pointerleave', () => { this.pointer = null; });

    this.canvas.addEventListener('pointerdown', (e) => {
      const r = this.canvas.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width;
      const ny = (e.clientY - r.top) / r.height;

      // 1. Check QTE ring click first!
      if (this.loop.qte && !this.loop.qte.resolved) {
        this.loop.triggerQTEClick();
        return;
      }

      // 2. Clicking on Koma (left dock area) = HEADPAT!
      const spot = SPOT_MAP[this.store.state.currentSpotId] || SPOT_MAP.spot1;
      const distKoma = Math.hypot((nx - spot.dockX) * 1.6, ny - (spot.dockY - 0.08));
      if (distKoma < 0.22) {
        const { combo, triggeredFever } = this.koma.pat();
        this.store.state.stats.totalPats += 1;
        sfxAudio.pat(combo);
        this.loop.onUserPetInteraction();
        if (triggeredFever) this.loop.triggerFever();
        const fx = window.SakugaFX;
        if (fx) {
          const p = this._pageCoord(spot.dockX, spot.dockY - 0.12);
          fx.kira(p.x + (Math.random() - 0.5) * 30, p.y - 16, { r: 12 });
          fx.sfx('pon', p.x, p.y - 34, { size: 26, ...fx.hollow() });
        }
        return;
      }

      // 3. Clicking on the water = start fishing immediately OR boost current wait slightly!
      if (nx > 0.30 && ny > 0.45) {
        if (this.loop.lines[0].phase === 'idle') {
          this.loop.startFishingNow();
          this.koma.say('收到！立刻甩竿喵！★', 1.6);
        } else {
          this.loop.boostPrimaryWait(0.18);
          this.waterRipples.push({ x: nx, y: ny, t: 0, dur: 0.7, col: '#ff5fa8', maxR: 32 });
          sfxAudio.uiClick();
        }
      }
    });
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(r.width * this.dpr);
    const h = Math.round(r.height * this.dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.W = r.width;
    this.H = r.height;
  }

  stepAndDraw(dt) {
    this.resize();
    this.t += dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 28);
    if (this.impactFlashT > 0) this.impactFlashT = Math.max(0, this.impactFlashT - dt);
    if (this.cannonRecoil > 0) this.cannonRecoil = Math.max(0, this.cannonRecoil - dt * 4);

    const state = this.store.state;
    const rt = this.store.runtime;
    const stats = this.store.stats;
    const spot = SPOT_MAP[state.currentSpotId] || SPOT_MAP.spot1;

    this.koma.step(dt, this.loop.lines[0]?.phase || 'idle', rt.feverActive, this.pointer, rt.overclockStacks);

    // Step particles & overlays
    for (const p of this.ambientParts) {
      p.x = (p.x + p.vx * dt + 1) % 1;
      p.y = (p.y + p.vy * dt + 1) % 1;
    }
    for (const l of this.leapers) l.t += dt;
    this.leapers = this.leapers.filter((l) => l.t < l.dur);
    for (const pop of this.popups) pop.t += dt;
    this.popups = this.popups.filter((pop) => pop.t < pop.dur);
    for (const o of this.fxOverlays) o.t += dt;
    this.fxOverlays = this.fxOverlays.filter((o) => o.t < o.dur);
    for (const r of this.waterRipples) r.t += dt;
    this.waterRipples = this.waterRipples.filter((r) => r.t < r.dur);

    const g = this.g;
    g.save();
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Screen shake offset
    if (this.shake > 0.2) {
      g.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }

    // 1. Background Scene (cover fit preserving aspect ratio cleanly)
    this._drawBackground(g, spot);

    // 2. Dynamic Water Shimmer, Bait Aura & Spot Environmental FX
    this._drawWaterAndWorld(g, spot, stats, rt);

    // 3. Persistent Set Visuals behind actors (Pirate ship, Tornado, Torii, Sonar, Eldritch Eye, Chrono Clock)
    this._drawPersistentSetWorld(g, stats, rt);

    // 4. Dock Actors: Koma-Mecha Helper, Ghost Cat Clones, Dock Cannon, Main Koma
    const dockX = this.W * spot.dockX;
    const dockY = this.H * spot.dockY;
    const actorScale = clamp(this.W / 760, 0.78, 1.26);

    // Pirate 2pc+ Dock Cannon
    if (stats.visualTags.has('dock_cannon')) {
      this._drawDockCannon(g, dockX + 46 * actorScale, dockY + 2 * actorScale, actorScale);
    }

    // Autonomous Helpers (Mecha Sidekick & Levitating Spectral Ghost Cat Clones)
    for (const h of this.loop.helpers) {
      const hx = dockX + h.xOffset * this.W;
      const isGhost = h.kind === 'ghost';
      const hy = dockY + (isGhost ? -18 - Math.sin(this.t * 3.5 + h.waterX * 10) * 6 : 4);
      if (isGhost) {
        // Luminous spectral wisp halo underneath levitating ghost sailor cat
        g.save();
        g.fillStyle = 'rgba(126, 249, 255, 0.28)';
        g.strokeStyle = 'rgba(126, 249, 255, 0.72)';
        g.lineWidth = 1.8;
        g.beginPath();
        g.ellipse(hx, hy + 4, 22 * actorScale, 7 * actorScale, 0, 0, TAU);
        g.fill(); g.stroke();
        g.restore();
      }
      const tip = this.koma.draw(g, hx, hy, actorScale * 0.72, {
        character: h.kind === 'mecha' ? 'mecha' : 'neko',
        equipped: isGhost ? { hat: state.equipped.hat } : {},
        fishingPhase: h.bobberDip > 0.2 ? 'biting' : 'waiting',
        ghostAlpha: isGhost ? 0.68 : 0.96,
        ghostTint: isGhost,
        showCreel: false,
        overrideRodBend: h.bobberDip * 0.9,
      });
      this._drawHelperLineAndBobber(g, tip, h);
    }

    // Main Koma Actor!
    const mainTip = this.koma.draw(g, dockX, dockY, actorScale, {
      character: state.character,
      equipped: state.equipped,
      stats,
      fishingPhase: this.loop.lines[0]?.phase || 'idle',
      feverActive: rt.feverActive,
      showCreel: true,
      showRod: true,
    });

    // 5. Primary Fishing Lines & Custom Bobbers
    const domSet = state.equipped.line ? SET_MAP[state.equipped.line.setId] : (stats.dominantSetId ? SET_MAP[stats.dominantSetId] : null);
    for (const line of this.loop.lines) {
      if (line.phase !== 'idle') {
        this._drawPrimaryLineAndBobber(g, mainTip, line, state.equipped.bobber, domSet, stats);
      }
    }

    // 6. Active Visual Fishing Spirits (up to 3 dancing/working entities!)
    this._drawSpirits(g, dockX, dockY, mainTip, actorScale);

    // 7. Transient Dramatic Set FX Overlays (Iaido, Orbital Beam, Lightning, Whitehole, Tentacles, Cannonball)
    this._drawTransientOverlays(g, dockX, dockY);

    // 8. Leaping Catches (with Variant Shaders!)
    this._drawLeapers(g);

    // 9. QTE Perfect Flash Ring
    if (this.loop.qte && !this.loop.qte.resolved) {
      this._drawQTERing(g);
    }

    // 10. Koma Speech Bubble + Idle Countdown Pill
    this._drawSpeechAndStatus(g, dockX, dockY, actorScale, rt);

    // 11. Floating Manga Popups
    this._drawPopups(g);

    // 12. Sakuga 7pc 4-Panel Manga Split Overlay!
    if (rt.mangaPanelActive) {
      this._drawManga4Panel(g, rt.mangaPanelTimer);
    }

    // 13. High-Contrast Sakuga Impact Frame!
    if (this.impactFlashT > 0) {
      g.save();
      g.globalCompositeOperation = 'difference';
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, this.W, this.H);
      g.restore();
    }

    g.restore();
  }

  _drawBackground(g, spot) {
    const img = imageBank.get(spot.scene);
    if (img) {
      const iw = img.naturalWidth || 1280;
      const ih = img.naturalHeight || 853;
      const sc = Math.max(this.W / iw, this.H / ih);
      const dw = iw * sc;
      const dh = ih * sc;
      const dx = (this.W - dw) * 0.5;
      const dy = (this.H - dh) * 0.5;
      g.drawImage(img, dx, dy, dw, dh);
    } else {
      const grad = g.createLinearGradient(0, 0, 0, this.H);
      grad.addColorStop(0, spot.theme.ambientBg);
      grad.addColorStop(0.58, '#ffffff');
      grad.addColorStop(0.6, '#7bd5e8');
      grad.addColorStop(1, '#316ea8');
      g.fillStyle = grad;
      g.fillRect(0, 0, this.W, this.H);
    }
  }

  _drawWaterAndWorld(g, spot, stats, rt) {
    const waterTop = this.H * spot.waterY;
    const W = this.W;
    const H = this.H;

    // Subtle animated water shimmer bands
    g.save();
    g.fillStyle = spot.theme.waterTint;
    g.fillRect(W * 0.25, waterTop, W * 0.75, H - waterTop);

    // Active Bait water hue shimmer
    for (const bid of (this.store.state.activeBaits || [])) {
      if ((this.store.state.baits[bid] || 0) > 0 && BAIT_MAP[bid]) {
        g.fillStyle = BAIT_MAP[bid].tint;
        g.fillRect(W * 0.3, waterTop, W * 0.7, H - waterTop);
      }
    }

    // Cel-shaded moving wave glint lines
    g.strokeStyle = spot.theme.waveColor;
    g.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const ry = waterTop + 14 + ((i * 29) % Math.max(40, H - waterTop - 20));
      const rx = W * 0.3 + (((i * 173 + this.t * (18 + (i % 3) * 9)) % (W * 0.72)));
      const rw = 24 + (i % 4) * 14;
      g.lineWidth = 2.0;
      g.globalAlpha = 0.35 + Math.sin(this.t * 3 + i) * 0.2;
      g.beginPath();
      g.moveTo(rx, ry);
      g.lineTo(rx + rw, ry);
      g.stroke();
    }
    g.globalAlpha = 1;

    // Concentric Ripples
    for (const r of this.waterRipples) {
      const k = r.t / r.dur;
      const rx = r.x * W;
      const ry = r.y * H;
      const rad = 8 + k * r.maxR;
      g.strokeStyle = r.col;
      g.lineWidth = Math.max(0.5, 2.8 * (1 - k));
      g.globalAlpha = 1 - k;
      g.beginPath();
      g.ellipse(rx, ry, rad, rad * 0.34, 0, 0, TAU);
      g.stroke();
    }
    g.globalAlpha = 1;

    // Ambient themed particles
    const kind = spot.theme.particle;
    for (const p of this.ambientParts) {
      const px = p.x * W;
      const py = kind === 'bubble' ? waterTop + p.y * (H - waterTop) : p.y * H * 0.85;
      g.save();
      g.translate(px, py);
      if (kind === 'petal') {
        g.rotate(this.t * 1.5 + p.ph);
        g.fillStyle = 'rgba(255, 165, 205, 0.78)';
        g.beginPath(); g.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, TAU); g.fill();
      } else if (kind === 'bubble') {
        g.strokeStyle = 'rgba(150, 250, 255, 0.7)';
        g.lineWidth = 1.4;
        g.beginPath(); g.arc(0, 0, p.size * 0.7, 0, TAU); g.stroke();
      } else if (kind === 'stardust' || kind === 'neon') {
        g.fillStyle = kind === 'neon' ? (p.ph > 3 ? '#ff5fa8' : '#40f5ff') : '#fff3b0';
        g.globalAlpha = 0.45 + 0.45 * Math.sin(this.t * 4 + p.ph);
        g.beginPath(); g.arc(0, 0, p.size * 0.55, 0, TAU); g.fill();
      } else if (kind === 'rune') {
        g.strokeStyle = 'rgba(225, 120, 255, 0.65)';
        g.lineWidth = 1.6;
        g.rotate(this.t + p.ph);
        g.strokeRect(-p.size * 0.6, -p.size * 0.6, p.size * 1.2, p.size * 1.2);
      } else {
        g.fillStyle = 'rgba(255,255,255,0.6)';
        g.beginPath(); g.arc(0, 0, p.size * 0.45, 0, TAU); g.fill();
      }
      g.restore();
    }

    // Chest Frenzy floating bobbing chests!
    if (rt.frenzyActive) {
      const chestDef = CHEST_MAP[spot.chestId];
      const cImg = chestDef ? imageBank.get(chestDef.closedImg) : null;
      for (let i = 0; i < 5; i++) {
        const cx = W * (0.42 + i * 0.12) + Math.sin(this.t * 2 + i) * 14;
        const cy = waterTop + 26 + (i % 2) * 34 + Math.sin(this.t * 4 + i * 1.3) * 5;
        if (cImg) g.drawImage(cImg, cx - 22, cy - 22, 44, 44);
      }
    }

    // Cross-Dimensional Purple Rift!
    if (rt.riftActive) {
      const rx = W * 0.72;
      const ry = H * 0.48;
      g.save();
      g.translate(rx, ry);
      g.rotate(this.t * 1.4);
      const rg = g.createRadialGradient(0, 0, 4, 0, 0, 56);
      rg.addColorStop(0, '#ffffff');
      rg.addColorStop(0.35, '#c94cff');
      rg.addColorStop(0.75, 'rgba(90, 20, 180, 0.45)');
      rg.addColorStop(1, 'rgba(90, 20, 180, 0)');
      g.fillStyle = rg;
      g.beginPath(); g.ellipse(0, 0, 56, 30, 0, 0, TAU); g.fill();
      g.strokeStyle = '#ff5fa8';
      g.lineWidth = 2.4;
      g.beginPath(); g.ellipse(0, 0, 42, 18, 0.3, 0, TAU); g.stroke();
      g.restore();
    }

    g.restore();
  }

  _drawPersistentSetWorld(g, stats, rt) {
    const W = this.W;
    const H = this.H;
    const vt = stats.visualTags;

    // 1. Chrono Moth Golden Magic Clock in sky!
    if (rt.chronoActive) {
      g.save();
      g.translate(W * 0.56, H * 0.28);
      g.strokeStyle = 'rgba(255, 224, 102, 0.72)';
      g.lineWidth = 3;
      g.beginPath(); g.arc(0, 0, 68, 0, TAU); g.stroke();
      g.lineWidth = 1.6;
      g.beginPath(); g.arc(0, 0, 56, 0, TAU); g.stroke();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + this.t * 0.3;
        g.beginPath();
        g.moveTo(Math.cos(a) * 56, Math.sin(a) * 56);
        g.lineTo(Math.cos(a) * 66, Math.sin(a) * 66);
        g.stroke();
      }
      // Fast spinning clock hands
      g.lineWidth = 3.2;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(this.t * 6) * 44, Math.sin(this.t * 6) * 44); g.stroke();
      g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(this.t * 1.5) * 30, Math.sin(this.t * 1.5) * 30); g.stroke();
      g.restore();
    }

    // 2. Koi 2pc/4pc Underwater Golden Koi Glow Silhouette
    if (vt.has('koi_aura') || vt.has('koi_patrol')) {
      const kx = W * (0.38 + ((this.t * 0.08) % 0.56));
      const ky = H * (0.76 + Math.sin(this.t * 2.2) * 0.04);
      g.save();
      g.translate(kx, ky);
      g.fillStyle = 'rgba(255, 200, 70, 0.42)';
      g.beginPath(); g.ellipse(0, 0, 26, 9, 0, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(-24, 0); g.lineTo(-36, -9); g.lineTo(-36, 9); g.closePath(); g.fill();
      g.restore();
    }

    // 3. Submarine 2pc/4pc Emerald Sonar Radar Rings
    if (vt.has('sonar_ping') || vt.has('sonar_lock')) {
      const line0 = this.loop.lines[0];
      if (line0 && line0.phase !== 'idle') {
        const sx = line0.xNorm * W;
        const sy = line0.yNorm * H;
        const prog = (this.t * 0.7) % 1;
        g.save();
        g.strokeStyle = `rgba(66, 245, 180, ${0.85 * (1 - prog)})`;
        g.lineWidth = 2.6;
        g.beginPath(); g.ellipse(sx, sy, 14 + prog * 110, (14 + prog * 110) * 0.38, 0, 0, TAU); g.stroke();
        if (vt.has('sonar_lock')) {
          // Crosshair lock reticle underwater
          g.strokeStyle = 'rgba(66, 245, 180, 0.72)';
          g.lineWidth = 1.8;
          g.strokeRect(sx - 24, sy - 14, 48, 28);
        }
        g.restore();
      }
    }

    // 4. Wind 7pc Continuous Spinning Manga Fish Tornado!
    if (vt.has('tornado_vortex')) {
      const tx = W * 0.74;
      const ty = H * 0.68;
      g.save();
      for (let i = 0; i < 8; i++) {
        const frac = i / 7;
        const r = 14 + frac * 54;
        const y = ty - frac * 175;
        const xOff = Math.sin(this.t * 7 + i * 0.9) * (6 + frac * 14);
        g.strokeStyle = i % 2 ? 'rgba(138, 247, 239, 0.75)' : 'rgba(255, 255, 255, 0.85)';
        g.lineWidth = 3.2;
        g.beginPath();
        g.ellipse(tx + xOff, y, r, r * 0.26, 0, 0, TAU);
        g.stroke();
      }
      g.restore();
    }

    // 5. Cyber 2pc+ Neon HUD Brackets on Water
    if (vt.has('cyber_hud') || vt.has('cyber_overclock')) {
      const line0 = this.loop.lines[0];
      if (line0 && line0.phase !== 'idle') {
        const cx = line0.xNorm * W;
        const cy = line0.yNorm * H;
        g.save();
        g.strokeStyle = '#ff42a1';
        g.lineWidth = 2.2;
        const s = 26 + Math.sin(this.t * 8) * 3;
        for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          g.beginPath();
          g.moveTo(cx + dx * s, cy + dy * (s * 0.55 - 8));
          g.lineTo(cx + dx * s, cy + dy * s * 0.55);
          g.lineTo(cx + dx * (s - 10), cy + dy * s * 0.55);
          g.stroke();
        }
        g.restore();
      }
    }

    // 6. Eldritch 2pc+ Giant Golden Underwater Mystic Eye & 4pc Swaying Tentacles
    if (vt.has('eldritch_eye') || vt.has('abyss_tentacles')) {
      const ex = W * 0.64;
      const ey = H * 0.80;
      const open = 0.5 + 0.5 * Math.sin(this.t * 1.4);
      g.save();
      g.translate(ex, ey);
      g.fillStyle = 'rgba(255, 206, 70, 0.35)';
      g.strokeStyle = 'rgba(181, 61, 255, 0.75)';
      g.lineWidth = 2.5;
      g.beginPath();
      g.ellipse(0, 0, 38, Math.max(2, 16 * open), 0, 0, TAU);
      g.fill(); g.stroke();
      if (open > 0.25) {
        g.fillStyle = '#1d1a4a';
        g.beginPath(); g.ellipse(0, 0, 5, 13 * open, 0, 0, TAU); g.fill();
      }
      g.restore();
    }

    // 7. Eldritch 7pc / Fever Manga Edge Speed Lines!
    if (vt.has('eldritch_mutate') || rt.feverActive) {
      g.save();
      g.strokeStyle = rt.feverActive ? 'rgba(255, 95, 168, 0.22)' : 'rgba(140, 40, 220, 0.22)';
      g.lineWidth = 2;
      const cx = W * 0.5, cy = H * 0.5;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * TAU + Math.sin(this.t * 6 + i) * 0.04;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * W * 0.42, cy + Math.sin(a) * H * 0.42);
        g.lineTo(cx + Math.cos(a) * W * 0.65, cy + Math.sin(a) * H * 0.65);
        g.stroke();
      }
      g.restore();
    }
  }

  _drawDockCannon(g, x, y, sc) {
    g.save();
    g.translate(x - this.cannonRecoil * 10, y);
    g.scale(sc, sc);
    // Wooden carriage
    g.fillStyle = '#8b4c24'; g.strokeStyle = '#1d1a4a'; g.lineWidth = 2.4;
    g.beginPath(); g.roundRect(-14, -10, 26, 12, 4); g.fill(); g.stroke();
    // Brass barrel
    g.save();
    g.rotate(-0.28);
    g.fillStyle = '#3b3c58';
    g.beginPath(); g.roundRect(-12, -22, 32, 13, [4, 6, 6, 4]); g.fill(); g.stroke();
    g.fillStyle = '#f2b824';
    g.fillRect(14, -23, 5, 15);
    g.restore();
    // Wheel
    g.fillStyle = '#d49a47';
    g.beginPath(); g.arc(-2, -2, 8, 0, TAU); g.fill(); g.stroke();
    g.restore();
  }

  _drawPrimaryLineAndBobber(g, tip, line, bobberGear, setDef, stats) {
    const bx = line.xNorm * this.W;
    const by = line.yNorm * this.H;
    const castFrac = line.phase === 'casting' ? clamp(line.phaseT / 0.35, 0, 1) : 1;
    const curX = tip.tipX + (bx - tip.tipX) * castFrac;
    const bob = line.phase === 'biting'
      ? Math.sin(this.t * 42) * 8 + 7
      : Math.sin(this.t * 3.8 + line.slot * 2) * 3.5;
    const curY = line.phase === 'casting'
      ? tip.tipY + (by - tip.tipY) * castFrac - Math.sin(castFrac * Math.PI) * 95
      : by + bob;

    const ls = setDef?.lineStyle || { color: '#1d1a4a', glow: '#b8b3ff', kind: 'silk', width: 2.2 };

    // Draw Styled Fishing Line
    g.save();
    g.lineCap = 'round';
    if (ls.kind === 'lightning' || ls.kind === 'quantum' || ls.kind === 'tentacle') {
      g.strokeStyle = ls.glow;
      g.lineWidth = ls.width + 3;
      g.globalAlpha = 0.4;
      this._traceSpecialLine(g, tip.tipX, tip.tipY, curX, curY, ls.kind);
      g.stroke();
      g.globalAlpha = 1;
      g.strokeStyle = ls.color;
      g.lineWidth = ls.width;
      this._traceSpecialLine(g, tip.tipX, tip.tipY, curX, curY, ls.kind);
      g.stroke();
    } else {
      const sag = line.phase === 'biting' ? 4 : 26;
      const mx = (tip.tipX + curX) * 0.5;
      const my = Math.max(tip.tipY, curY) * 0.5 + (tip.tipY + curY) * 0.25 + sag;
      if (ls.kind === 'laser' || ls.kind === 'sakuga' || ls.kind === 'ghost') {
        g.strokeStyle = ls.glow;
        g.lineWidth = ls.width + 4;
        g.globalAlpha = 0.4;
        g.beginPath(); g.moveTo(tip.tipX, tip.tipY); g.quadraticCurveTo(mx, my, curX, curY); g.stroke();
        g.globalAlpha = 1;
      }
      g.strokeStyle = ls.color;
      g.lineWidth = ls.width;
      g.beginPath(); g.moveTo(tip.tipX, tip.tipY); g.quadraticCurveTo(mx, my, curX, curY); g.stroke();
    }
    g.restore();

    // Draw Bobber (Singularity Black Hole OR Equipped Bobber Sprite OR Classic Manga Bobber)
    g.save();
    g.translate(curX, curY);

    if (stats.visualTags.has('blackhole_bobber') && line.slot === 0) {
      const r = 13 + this.loop.blackholeCharge * 2.2;
      g.rotate(this.t * 4.5);
      g.strokeStyle = '#ff9d42';
      g.lineWidth = 3.5;
      g.beginPath(); g.ellipse(0, 0, r * 1.7, r * 0.6, 0.25, 0, TAU); g.stroke();
      g.fillStyle = '#120a24';
      g.strokeStyle = '#b78cff';
      g.lineWidth = 2.5;
      g.beginPath(); g.arc(0, 0, r * 0.72, 0, TAU); g.fill(); g.stroke();
    } else {
      const bobImg = bobberGear ? imageBank.get(gearAssetPath(bobberGear.setId, 'bobber')) : null;
      if (bobImg) {
        g.drawImage(bobImg, -19, -22, 38, 38);
      } else {
        g.fillStyle = '#ff5fa8'; g.strokeStyle = '#1d1a4a'; g.lineWidth = 2.2;
        g.beginPath(); g.arc(0, -4, 9, Math.PI, TAU); g.fill(); g.stroke();
        g.fillStyle = '#ffffff';
        g.beginPath(); g.arc(0, -4, 9, 0, Math.PI); g.fill(); g.stroke();
      }
    }

    // Bite Progress Ring under Bobber (clean, readable!)
    if (line.phase === 'waiting') {
      const prog = clamp(line.waitProgress, 0, 1);
      g.strokeStyle = 'rgba(255,255,255,0.45)';
      g.lineWidth = 3;
      g.beginPath(); g.ellipse(0, 6, 20, 7, 0, 0, TAU); g.stroke();
      g.strokeStyle = '#ff5fa8';
      g.lineWidth = 3.2;
      g.beginPath(); g.ellipse(0, 6, 20, 7, 0, -Math.PI * 0.5, -Math.PI * 0.5 + prog * TAU); g.stroke();
    } else if (line.phase === 'biting') {
      // Comic exclamation mark!
      g.font = 'italic 900 26px "Avenir Next", "Segoe UI", sans-serif';
      g.textAlign = 'center';
      g.strokeStyle = '#1d1a4a'; g.lineWidth = 5;
      g.strokeText('!', 0, -24);
      g.fillStyle = '#ff5fa8';
      g.fillText('!', 0, -24);
    }
    g.restore();
  }

  _traceSpecialLine(g, x0, y0, x1, y1, kind) {
    const steps = 14;
    g.beginPath();
    g.moveTo(x0, y0);
    for (let i = 1; i <= steps; i++) {
      const u = i / steps;
      const bx = x0 + (x1 - x0) * u;
      const by = y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * 18;
      let ox = 0, oy = 0;
      if (i < steps) {
        if (kind === 'lightning') {
          ox = (Math.random() - 0.5) * 14;
          oy = (Math.random() - 0.5) * 14;
        } else if (kind === 'quantum') {
          oy = Math.sin(u * 22 - this.t * 14) * 9;
        } else if (kind === 'tentacle') {
          ox = Math.sin(u * 10 - this.t * 6) * 10;
          oy = Math.cos(u * 8 - this.t * 5) * 8;
        }
      }
      g.lineTo(bx + ox, by + oy);
    }
  }

  _drawHelperLineAndBobber(g, tip, h) {
    const bx = h.waterX * this.W;
    const by = h.waterY * this.H + Math.sin(this.t * 4 + h.waterX * 9) * 3 + h.bobberDip * 8;
    g.save();
    g.strokeStyle = h.kind === 'ghost' ? 'rgba(126, 249, 255, 0.72)' : 'rgba(255, 95, 168, 0.78)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(tip.tipX, tip.tipY);
    g.quadraticCurveTo((tip.tipX + bx) * 0.5, (tip.tipY + by) * 0.5 + 16, bx, by);
    g.stroke();
    g.fillStyle = h.kind === 'ghost' ? '#7ef9ff' : '#ff5fa8';
    g.strokeStyle = '#1d1a4a';
    g.lineWidth = 1.8;
    g.beginPath(); g.arc(bx, by, 6, 0, TAU); g.fill(); g.stroke();
    g.restore();
  }

  _drawSpirits(g, dockX, dockY, tip, sc) {
    for (const ent of this.spiritCtrl.entities) {
      const { def, t, actT, slotIdx } = ent;
      let sx, sy;
      if (def.anchor === 'water') {
        sx = this.W * 0.42 + Math.sin(t * 1.4) * 38;
        sy = this.H * 0.77 - Math.abs(Math.sin(t * 4.2)) * 18;
      } else if (def.anchor === 'dock') {
        sx = dockX + 54 * sc + Math.sin(t * 2.1) * 16;
        sy = dockY - 14 * sc;
      } else if (def.anchor === 'rod_tip') {
        sx = tip.tipX;
        sy = tip.tipY - 18 + Math.sin(t * 5) * 4;
      } else if (def.anchor === 'air_creel') {
        sx = dockX - 44 * sc + Math.cos(t * 2.5) * 14;
        sy = dockY - 62 * sc + Math.sin(t * 3.8) * 8;
      } else if (def.anchor === 'air_koma') {
        sx = dockX + Math.cos(t * 2.2) * 44 * sc;
        sy = dockY - 68 * sc + Math.sin(t * 3.1) * 10;
      } else if (def.anchor === 'sky' || def.anchor === 'sky_right') {
        sx = this.W * (def.anchor === 'sky' ? 0.45 : 0.72) + Math.sin(t * 1.3 + slotIdx) * 32;
        sy = this.H * 0.25 + Math.cos(t * 2.4 + slotIdx) * 14;
      } else {
        sx = this.W * 0.84 + Math.sin(t * 1.8) * 20;
        sy = this.H * 0.46 + Math.cos(t * 2.6) * 16;
      }

      const img = imageBank.get(def.img);
      const size = (actT > 0 ? 58 : 48) * clamp(sc, 0.85, 1.15);
      g.save();
      g.translate(sx, sy);

      // Soft aura & cooldown ring
      const cdRatio = 1 - clamp(ent.cd / ent.maxCd, 0, 1);
      g.strokeStyle = def.color;
      g.lineWidth = 2.4;
      g.globalAlpha = 0.7;
      g.beginPath();
      g.arc(0, 0, size * 0.56, -Math.PI / 2, -Math.PI / 2 + cdRatio * TAU);
      g.stroke();
      g.globalAlpha = 1;

      if (actT > 0) {
        const pulse = 1 + Math.sin(actT * 18) * 0.14;
        g.scale(pulse, pulse);
      }

      if (img) {
        g.drawImage(img, -size / 2, -size / 2, size, size);
      } else {
        g.fillStyle = def.color;
        g.beginPath(); g.arc(0, 0, 16, 0, TAU); g.fill();
      }
      g.restore();
    }
  }

  _drawTransientOverlays(g, dockX, dockY) {
    const W = this.W;
    const H = this.H;
    for (const o of this.fxOverlays) {
      const k = o.t / o.dur;
      g.save();
      if (o.kind === 'orbital-beam') {
        const bx = o.x * W;
        if (k < 0.22) {
          // Red lock-on reticle
          g.strokeStyle = '#ff3377';
          g.lineWidth = 3;
          const r = 80 * (1 - k / 0.22) + 18;
          g.beginPath(); g.arc(bx, H * 0.72, r, 0, TAU); g.stroke();
        } else {
          const beamK = (k - 0.22) / 0.78;
          const bw = Math.sin(beamK * Math.PI) * 92;
          g.fillStyle = 'rgba(255, 51, 119, 0.35)';
          g.fillRect(bx - bw * 0.8, 0, bw * 1.6, H * 0.75);
          g.fillStyle = 'rgba(64, 245, 255, 0.85)';
          g.fillRect(bx - bw * 0.4, 0, bw * 0.8, H * 0.75);
          g.fillStyle = '#ffffff';
          g.fillRect(bx - bw * 0.18, 0, bw * 0.36, H * 0.75);
        }
      } else if (o.kind === 'pirate-ship') {
        // Giant stylized anime ghost galleon crossing horizon!
        const sx = W * (1.1 - k * 0.9);
        const sy = H * 0.56;
        g.globalAlpha = Math.sin(k * Math.PI);
        g.translate(sx, sy);
        g.fillStyle = '#1d1a4a'; g.strokeStyle = '#ffd566'; g.lineWidth = 3;
        g.beginPath();
        g.moveTo(-95, 0); g.lineTo(95, 0); g.lineTo(72, 34); g.lineTo(-76, 34); g.closePath();
        g.fill(); g.stroke();
        // Sails
        g.fillStyle = 'rgba(255, 255, 255, 0.88)';
        for (const mx of [-32, 22]) {
          g.beginPath();
          g.moveTo(mx, -92); g.quadraticCurveTo(mx + 34, -48, mx, -4); g.lineTo(mx - 22, -4); g.closePath();
          g.fill(); g.stroke();
        }
      } else if (o.kind === 'torii-rain') {
        const tx = W * 0.65;
        const ty = H * 0.62;
        const rise = Math.sin(Math.min(1, k * 1.3) * Math.PI * 0.5);
        g.globalAlpha = k > 0.75 ? (1 - k) / 0.25 : 1;
        g.translate(tx, ty + (1 - rise) * 60);
        g.fillStyle = '#ff4b4b'; g.strokeStyle = '#ffd54f'; g.lineWidth = 3.2;
        // Golden Shinto Torii Gate!
        g.fillRect(-52, -96, 12, 96); g.strokeRect(-52, -96, 12, 96);
        g.fillRect(40, -96, 12, 96); g.strokeRect(40, -96, 12, 96);
        g.fillRect(-68, -104, 136, 14); g.strokeRect(-68, -104, 136, 14);
        g.fillRect(-56, -78, 112, 10); g.strokeRect(-56, -78, 112, 10);
      } else if (o.kind === 'lightning') {
        const x0 = o.x * W;
        const y0 = o.y * H;
        g.strokeStyle = '#42f5ff'; g.lineWidth = 7 * (1 - k);
        g.beginPath();
        g.moveTo(x0 + 20, 0);
        g.lineTo(x0 - 16, y0 * 0.35);
        g.lineTo(x0 + 18, y0 * 0.65);
        g.lineTo(x0, y0);
        for (let j = 1; j <= (o.jumps || 1); j++) {
          g.lineTo(x0 + j * 55, y0 - 16);
          g.lineTo(x0 + j * 85, y0 + 8);
        }
        g.stroke();
        g.strokeStyle = '#ffffff'; g.lineWidth = 3 * (1 - k);
        g.stroke();
      } else if (o.kind === 'whitehole') {
        const cx = o.x * W;
        const cy = o.y * H;
        const r = 20 + k * 240;
        const grad = g.createRadialGradient(cx, cy, 4, cx, cy, r);
        grad.addColorStop(0, `rgba(255, 255, 255, ${1 - k})`);
        grad.addColorStop(0.5, `rgba(184, 140, 255, ${(1 - k) * 0.7})`);
        grad.addColorStop(1, 'rgba(255, 95, 168, 0)');
        g.fillStyle = grad;
        g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
      } else if (o.kind === 'tentacle-grab') {
        const tx = o.x * W;
        const rise = Math.sin(k * Math.PI);
        g.strokeStyle = '#7a22cc'; g.lineWidth = 14; g.lineCap = 'round';
        g.beginPath();
        g.moveTo(tx, H * 0.85);
        g.quadraticCurveTo(tx + 35 * rise, H * 0.62, tx - 18 * rise, H * 0.72 - rise * 120);
        g.stroke();
        g.strokeStyle = '#ff5fa8'; g.lineWidth = 4;
        g.stroke();
      } else if (o.kind === 'cannonball') {
        const sx = dockX + 52;
        const sy = dockY - 12;
        const ex = o.x1 * W;
        const ey = o.y1 * H;
        const px = sx + (ex - sx) * k;
        const py = sy + (ey - sy) * k - Math.sin(k * Math.PI) * 90;
        g.fillStyle = '#1d1a4a'; g.strokeStyle = '#ff9b54'; g.lineWidth = 2.5;
        g.beginPath(); g.arc(px, py, 9, 0, TAU); g.fill(); g.stroke();
      } else if (o.kind === 'koi-patrol') {
        const kx = W * (0.95 - k * 0.55);
        const ky = H * 0.74 + Math.sin(k * 9) * 14;
        g.fillStyle = '#ffd54f'; g.strokeStyle = '#ff4b4b'; g.lineWidth = 2.6;
        g.beginPath(); g.ellipse(kx, ky, 30, 12, 0, 0, TAU); g.fill(); g.stroke();
      } else if (o.kind === 'spirit-bubbles') {
        const line0 = this.loop.lines[0];
        const tx = (line0?.xNorm || 0.6) * W;
        const ty = (line0?.yNorm || 0.72) * H;
        for (let i = 0; i < 4; i++) {
          const bx = W * 0.42 + (tx - W * 0.42) * k + i * 10;
          const by = H * 0.75 + (ty - H * 0.75) * k - Math.sin(k * Math.PI) * (28 + i * 10);
          g.fillStyle = 'rgba(130, 245, 255, 0.75)';
          g.strokeStyle = '#ffffff'; g.lineWidth = 2;
          g.beginPath(); g.arc(bx, by, 7 + i * 1.5, 0, TAU); g.fill(); g.stroke();
        }
      } else if (o.kind === 'spirit-radar') {
        const r = 18 + k * 140;
        g.strokeStyle = `rgba(255, 200, 60, ${1 - k})`;
        g.lineWidth = 3.5;
        g.beginPath(); g.arc(dockX + 50, dockY - 18, r, 0, TAU); g.stroke();
      }
      g.restore();
    }
  }

  _drawLeapers(g) {
    for (const l of this.leapers) {
      const k = l.t / l.dur;
      // Ease out arc jumping out of water and hanging heroically in midair before zipping into creel!
      const arcU = Math.min(1, k * 1.45);
      const px = (l.x0 + (l.x1 - l.x0) * arcU) * this.W;
      const py = (l.y0 + (l.y1 - l.y0) * arcU) * this.H - Math.sin(arcU * Math.PI) * (95 + l.tier * 22);
      const shrink = k > 0.78 ? 1 - (k - 0.78) / 0.22 : Math.min(1, k * 6);
      const size = clamp(82 * l.scale * (this.W / 920), 54, 220) * shrink;
      const img = imageBank.get(l.imgSrc);

      g.save();
      g.translate(px, py);
      g.rotate(Math.sin(k * Math.PI * 2) * 0.14);

      // Variant / Rarity glowing aura behind leaping catch!
      if (l.tier >= 3 || l.variantId !== 'normal' || l.gilded) {
        const auraCol = l.variantId === 'sakuga' ? '#ff3377'
          : l.variantId === 'eldritch' ? '#b53dff'
          : l.variantId === 'glitch' ? '#00e5ff'
          : (l.gilded || l.variantId === 'shiny') ? '#ffd84d'
          : RARITY_META[l.rarity]?.color || '#ff5fa8';
        const rad = size * 0.68;
        const grad = g.createRadialGradient(0, 0, 4, 0, 0, rad);
        grad.addColorStop(0, auraCol);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        g.globalAlpha = 0.62;
        g.fillStyle = grad;
        g.beginPath(); g.arc(0, 0, rad, 0, TAU); g.fill();
        g.globalAlpha = 1;
      }

      if (img) {
        // Glitch chromatic ghost copy
        if (l.variantId === 'glitch') {
          g.save();
          g.globalAlpha = 0.55;
          g.drawImage(img, -size / 2 - 6, -size / 2, size, size);
          g.drawImage(img, -size / 2 + 6, -size / 2 + 2, size, size);
          g.restore();
        }
        g.drawImage(img, -size / 2, -size / 2, size, size);
        // Sakuga Keyframe bright border frame
        if (l.variantId === 'sakuga') {
          g.strokeStyle = '#ff3377';
          g.lineWidth = 3;
          g.strokeRect(-size * 0.48, -size * 0.48, size * 0.96, size * 0.96);
        }
      }
      g.restore();
    }
  }

  _drawQTERing(g) {
    const q = this.loop.qte;
    const line = this.loop.lines[q.lineIdx] || this.loop.lines[0];
    const cx = (line?.xNorm || 0.6) * this.W;
    const cy = (line?.yNorm || 0.72) * this.H - 18;
    const prog = clamp(q.t / q.duration, 0, 1);
    const outerR = 68 * (1 - prog * 0.75);
    const targetR = 68 * (1 - ((q.sweetStart + q.sweetEnd) * 0.5 / q.duration) * 0.75);

    g.save();
    g.strokeStyle = '#ffd84d';
    g.lineWidth = 5;
    g.beginPath(); g.arc(cx, cy, targetR, 0, TAU); g.stroke();

    g.strokeStyle = '#ff3377';
    g.lineWidth = 3.5;
    g.beginPath(); g.arc(cx, cy, outerR, 0, TAU); g.stroke();

    g.font = 'italic 900 14px "Avenir Next", "Segoe UI", sans-serif';
    g.textAlign = 'center';
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#1d1a4a'; g.lineWidth = 4;
    g.strokeText('点击一闪!', cx, cy - targetR - 10);
    g.fillText('点击一闪!', cx, cy - targetR - 10);
    g.restore();
  }

  _drawSpeechAndStatus(g, dockX, dockY, sc, rt) {
    // Speech bubble above Koma
    if (this.koma.speech && this.koma.speechT > 0) {
      const text = this.koma.speech;
      g.save();
      g.font = '700 13px "Segoe UI", system-ui, sans-serif';
      const tw = Math.min(220, g.measureText(text).width + 22);
      const bx = clamp(dockX - tw * 0.35, 10, this.W - tw - 10);
      const by = Math.max(12, dockY - 122 * sc);

      g.fillStyle = '#ffffff';
      g.strokeStyle = '#1d1a4a';
      g.lineWidth = 2.6;
      g.beginPath(); g.roundRect(bx, by, tw, 30, 12); g.fill(); g.stroke();
      g.fillStyle = '#1d1a4a';
      g.fillText(text, bx + 11, by + 20, tw - 16);
      g.restore();
    }

    // Idle auto-cast countdown pill when Koma hasn't cast yet
    const line0 = this.loop.lines[0];
    if (line0 && line0.phase === 'idle') {
      const rem = Math.max(0, (this.store.state.idleDelaySec ?? 5) - this.loop.idleTimer);
      const msg = this.loop.pausedFishing
        ? '休整中 · 点击水面或按钮开始钓鱼'
        : `挂机 ${rem.toFixed(1)}s 后自动甩竿（点击水面立即抛竿）`;
      g.save();
      g.font = '700 13px "Segoe UI", system-ui, sans-serif';
      const w = g.measureText(msg).width + 26;
      const x = (this.W - w) * 0.5;
      const y = 14;
      g.fillStyle = 'rgba(255,255,255,0.94)';
      g.strokeStyle = '#1d1a4a'; g.lineWidth = 2.4;
      g.beginPath(); g.roundRect(x, y, w, 30, 999); g.fill(); g.stroke();
      g.fillStyle = '#1d1a4a';
      g.fillText(msg, x + 13, y + 20);
      g.restore();
    }

    // Active global status banner chips (Fever / Chrono / Chest Frenzy / Rift / Overclock)
    const chips = [];
    if (rt.feverActive) chips.push({ text: `🔥 FEVER ${rt.feverTimer.toFixed(1)}s`, bg: '#ff5fa8' });
    if (rt.chronoActive) chips.push({ text: `⏳ 时停加速 ${rt.chronoTimer.toFixed(1)}s`, bg: '#8a4fff' });
    if (rt.frenzyActive) chips.push({ text: `💎 宝箱狂潮 ${rt.frenzyTimer.toFixed(1)}s`, bg: '#f2a429' });
    if (rt.riftActive) chips.push({ text: `🌀 跨维裂隙 ${rt.riftTimer.toFixed(1)}s`, bg: '#7b2cff' });
    if (rt.overclockStacks > 0) chips.push({ text: `⚡ 超频 ×${rt.overclockStacks}`, bg: '#00a8e8' });

    if (chips.length) {
      let x = 14;
      const y = 14;
      g.save();
      g.font = '800 12px "Segoe UI", system-ui, sans-serif';
      for (const ch of chips) {
        const w = g.measureText(ch.text).width + 18;
        g.fillStyle = ch.bg;
        g.strokeStyle = '#1d1a4a'; g.lineWidth = 2.2;
        g.beginPath(); g.roundRect(x, y, w, 24, 999); g.fill(); g.stroke();
        g.fillStyle = '#ffffff';
        g.fillText(ch.text, x + 9, y + 16);
        x += w + 8;
      }
      g.restore();
    }
  }

  _drawPopups(g) {
    for (const p of this.popups) {
      const k = p.t / p.dur;
      const px = clamp(p.x * this.W, 80, this.W - 80);
      const py = p.y * this.H - k * 54;
      const alpha = k > 0.72 ? (1 - k) / 0.28 : 1;
      g.save();
      g.globalAlpha = alpha;
      g.textAlign = 'center';
      g.font = p.big ? 'italic 900 17px "Segoe UI", sans-serif' : '800 14px "Segoe UI", sans-serif';
      g.strokeStyle = '#ffffff'; g.lineWidth = 4.5;
      g.strokeText(p.text, px, py);
      g.fillStyle = p.color;
      g.fillText(p.text, px, py);
      if (p.sub) {
        g.font = '800 13px "Segoe UI", sans-serif';
        g.strokeStyle = '#1d1a4a'; g.lineWidth = 3.5;
        g.strokeText(p.sub, px, py + 17);
        g.fillStyle = '#ffe066';
        g.fillText(p.sub, px, py + 17);
      }
      g.restore();
    }
  }

  _drawManga4Panel(g, timer) {
    const W = this.W, H = this.H;
    g.save();
    // Crisp white manga gutter cross dividing the screen into 4 dynamic comic frames!
    g.strokeStyle = '#1d1a4a'; g.lineWidth = 10;
    g.beginPath();
    g.moveTo(W * 0.5, 0); g.lineTo(W * 0.5, H);
    g.moveTo(0, H * 0.5); g.lineTo(W, H * 0.5);
    g.stroke();
    g.strokeStyle = '#ffffff'; g.lineWidth = 5;
    g.stroke();

    const labels = ['FRAME 01 · 苇塘', 'FRAME 02 · 深海', 'FRAME 03 · 宇宙', 'FRAME 04 · 裂隙'];
    g.font = 'italic 900 14px "Avenir Next", sans-serif';
    for (let i = 0; i < 4; i++) {
      const qx = (i % 2) * W * 0.5 + 16;
      const qy = Math.floor(i / 2) * H * 0.5 + 24;
      g.fillStyle = '#ff3377';
      g.strokeStyle = '#ffffff'; g.lineWidth = 4;
      g.strokeText(labels[i], qx, qy);
      g.fillText(labels[i], qx, qy);
    }
    g.restore();
  }
}
