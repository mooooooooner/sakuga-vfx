// High-DPI Studio Sakuga Fishing Stage Canvas Renderer
// Integrates StageVFXEngine, all 6 tailored Spot Renderers, all 12 tailored Set Renderers,
// authentic Koma-Neko/Mecha with spring ears & hats, DRAMATIC fish & spirit physical size tiers,
// per-species leaping/struggle physics, and direct interactive clicking on Koma, spirits, catches & water!
// 100% stage-confined — ZERO global document.body overlays bleed over modals!

import { SPOT_MAP, RARITY_META, CHEST_MAP, BAIT_MAP } from '../data/spots.js';
import { SET_MAP, gearAssetPath } from '../data/sets.js';
import { getFishVisualProfile, calcFishDisplayPx } from '../data/visualProfiles.js';
import { imageBank } from './imageBank.js';
import { KomaActor } from './komaActor.js';
import { StageVFXEngine, INK, TAU, clamp, easeOutCubic, easeOutBack, drawAnimeRipple, drawAnimeSlash, drawStarburst, drawSpeedLines, drawKanjiStamp } from './vfxEngine.js';
import { fmtNum } from '../core/format.js';
import { sfxAudio } from '../core/audio.js';

// Dynamic renderer registries (loaded lazily & cached cleanly with graceful fallbacks)
const SPOT_LOADERS = {
  spot1: () => import('./spots/spot1_reed.js'),
  spot2: () => import('./spots/spot2_coral.js'),
  spot3: () => import('./spots/spot3_abyss.js'),
  spot4: () => import('./spots/spot4_neon.js'),
  spot5: () => import('./spots/spot5_cosmos.js'),
  spot6: () => import('./spots/spot6_eldritch.js'),
};

const SET_LOADERS = {
  set01_bamboo:      () => import('./sets/set01_bamboo.js'),
  set02_koi:         () => import('./sets/set02_koi.js'),
  set03_pirate:      () => import('./sets/set03_pirate.js'),
  set04_volt:        () => import('./sets/set04_volt.js'),
  set05_sub:         () => import('./sets/set05_sub.js'),
  set06_ghost:       () => import('./sets/set06_ghost.js'),
  set07_cyber:       () => import('./sets/set07_cyber.js'),
  set08_wind:        () => import('./sets/set08_wind.js'),
  set09_singularity: () => import('./sets/set09_singularity.js'),
  set10_quantum:     () => import('./sets/set10_quantum.js'),
  set11_eldritch:    () => import('./sets/set11_eldritch.js'),
  set12_sakuga:      () => import('./sets/set12_sakuga.js'),
};

export class StageCanvas {
  constructor(canvasEl, store, loop, spiritCtrl) {
    this.canvas = canvasEl;
    this.g = canvasEl.getContext('2d');
    this.store = store;
    this.loop = loop;
    this.spiritCtrl = spiritCtrl;
    this.koma = new KomaActor();
    this.vfx = new StageVFXEngine();

    this.W = 960;
    this.H = 600;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.t = 0;
    this.pointer = null;
    this.hoveredSpirit = null;

    // Renderer caches
    this._spotCache = new Map();
    this._spotLoading = new Set();
    this._setCache = new Map();
    this._setLoading = new Set();
    this._warnedErrors = new Set();
    this._lastCtx = null;

    // Animated stage entities
    this.leapers = [];
    this.popups = [];
    this.waterRipples = [];
    this.cannonRecoil = 0;

    // Kick off initial spot preload
    this._ensureSpotRenderer(store.state.currentSpotId || 'spot1');

    this._bindStoreEvents();
    this._bindPointerEvents();
  }

  _ensureSpotRenderer(spotId) {
    if (this._spotCache.has(spotId) || this._spotLoading.has(spotId) || !SPOT_LOADERS[spotId]) return;
    this._spotLoading.add(spotId);
    SPOT_LOADERS[spotId]()
      .then((mod) => {
        const factory = mod.createSpotRenderer || mod.default;
        if (typeof factory === 'function') this._spotCache.set(spotId, factory());
      })
      .catch((err) => {
        console.warn(`[StageCanvas] Spot renderer ${spotId} unavailable:`, err?.message || err);
        this._spotCache.set(spotId, null);
      })
      .finally(() => this._spotLoading.delete(spotId));
  }

  _ensureSetRenderer(setId) {
    if (!setId || this._setCache.has(setId) || this._setLoading.has(setId) || !SET_LOADERS[setId]) return;
    this._setLoading.add(setId);
    SET_LOADERS[setId]()
      .then((mod) => {
        const factory = mod.createSetRenderer || mod.default;
        if (typeof factory === 'function') this._setCache.set(setId, factory());
      })
      .catch((err) => {
        console.warn(`[StageCanvas] Set renderer ${setId} unavailable:`, err?.message || err);
        this._setCache.set(setId, null);
      })
      .finally(() => this._setLoading.delete(setId));
  }

  _getActiveSetIds(stats, equipped) {
    const ids = [];
    // Include any set with >= 2 pieces equipped (sorted highest count first)
    const entries = Object.entries(stats.setCounts || {})
      .filter(([, cnt]) => cnt >= 2)
      .sort((a, b) => b[1] - a[1]);
    for (const [sid] of entries) {
      this._ensureSetRenderer(sid);
      ids.push(sid);
    }
    // Also preload equipped line/bobber set if it has 1 piece (subtle style continuity)
    for (const slot of ['line', 'bobber', 'rod']) {
      const sid = equipped?.[slot]?.setId;
      if (sid && !ids.includes(sid)) this._ensureSetRenderer(sid);
    }
    return ids;
  }

  _getPrimaryLineSetId(stats, equipped) {
    if (equipped?.line?.setId && (stats.setCounts?.[equipped.line.setId] || 0) >= 2) return equipped.line.setId;
    if (stats.dominantSetId && (stats.setCounts?.[stats.dominantSetId] || 0) >= 2) return stats.dominantSetId;
    return equipped?.line?.setId || equipped?.rod?.setId || null;
  }

  _dispatchSetEvent(eventType, payload = {}) {
    const stats = this.store.stats;
    const activeIds = this._getActiveSetIds(stats, this.store.state.equipped);
    for (const sid of activeIds) {
      const r = this._setCache.get(sid);
      if (r && typeof r.onEvent === 'function') {
        try {
          r.onEvent(eventType, payload, this._buildSetCtx(sid, stats));
        } catch (err) {
          console.warn(`[SetRenderer:${sid}] onEvent(${eventType}) error:`, err);
        }
      }
    }
  }

  _buildSetCtx(setId, stats) {
    const spot = SPOT_MAP[this.store.state.currentSpotId] || SPOT_MAP.spot1;
    const actorScale = clamp(this.W / 760, 0.78, 1.26);
    const tierCount = stats.setCounts?.[setId] || (this.store.state.equipped?.line?.setId === setId ? 1 : 0);
    return {
      W: this.W,
      H: this.H,
      t: this.t,
      dockX: this.W * spot.dockX,
      dockY: this.H * spot.dockY,
      waterY: this.H * spot.waterY,
      actorScale,
      tierCount,
      lines: this.loop.lines,
      mainTip: this._lastMainTip || {
        x: this.W * spot.dockX + 68 * actorScale,
        y: this.H * spot.dockY - 58 * actorScale,
        tipX: this.W * spot.dockX + 68 * actorScale,
        tipY: this.H * spot.dockY - 58 * actorScale,
      },
      pointer: this.pointer,
      rt: this.store.runtime,
      stats,
      vfx: this.vfx,
      blackholeCharge: this.loop.blackholeCharge || 0,
      whiteholeEvery: stats.whiteholeEvery || 160,
    };
  }

  _bindStoreEvents() {
    this.store.on('catch', (res) => {
      const { catchObj, value, isNewSpecies, perfectFlash, xNorm, yNorm, chestDroppedId, eggDropped } = res;
      const sp = catchObj.species;
      const tier = sp.tier || 1;
      const prof = getFishVisualProfile(sp);
      const px = xNorm * this.W;
      const py = yNorm * this.H;
      this.koma.bounceCreel();

      // Dramatic true-scale display size (clownfish ~32px vs Blue Whale/Cthulhu ~280px!)
      const displayPx = calcFishDisplayPx(sp, catchObj.weight, catchObj.isCrown, this.W);

      // Launch leaping catch with species-specific struggle behavior & physics!
      if (this.leapers.length >= 32) this.leapers.shift();
      this.leapers.push({
        imgSrc: sp.img,
        x0: xNorm,
        y0: yNorm,
        x1: 0.22 + Math.random() * 0.14,
        y1: 0.44 - Math.min(0.18, (tier - 1) * 0.03),
        t: 0,
        dur: prof.dur + (catchObj.isCrown ? 0.24 : 0),
        arcH: prof.arcH * (this.H / 560),
        displayPx,
        sizeTier: prof.sizeTier,
        sizeLabel: prof.label,
        behavior: prof.behavior,
        rarity: sp.rarity,
        variantId: catchObj.variant.id,
        gilded: catchObj.gilded,
        overcharged: catchObj.overcharged,
        isCrown: catchObj.isCrown,
        tier,
        name: sp.name,
        slapped: false,
        value,
        px: px,
        py: py,
        lineSlot: res.lineSlot ?? null,
      });

      // Manga coin & title popup (shows size tier badge for Large+ or Crown!)
      const sizeTag = ['large', 'colossal', 'titan'].includes(prof.sizeTier) ? `[${prof.label}] ` : '';
      const badge = `${catchObj.variant.badge}${catchObj.isCrown ? '👑' : ''}${isNewSpecies ? 'NEW! ' : ''}${sizeTag}`;
      if (this.popups.length >= 24) this.popups.shift();
      this.popups.push({
        x: xNorm,
        y: yNorm - 0.07,
        text: `${badge}${sp.name}`,
        sub: `+${fmtNum(value)} 🪙${chestDroppedId ? ' +📦' : ''}${eggDropped ? ' +🥚' : ''}`,
        color: RARITY_META[sp.rarity]?.color || INK,
        big: tier >= 3 || isNewSpecies || perfectFlash || prof.sizeTier === 'colossal' || prof.sizeTier === 'titan',
        t: 0,
        dur: tier >= 3 || prof.sizeTier === 'titan' ? 2.25 : 1.55,
      });

      // Koma reacts verbally & physically proportional to catch size!
      if (prof.sizeTier === 'titan' || prof.sizeTier === 'colossal') {
        this.koma.sqY.x = 0.72;
        this.koma.rodBend.x = Math.max(this.koma.rodBend.x, prof.rodPull);
        this.koma.say(sp.quip || `好巨大的${sp.name}！！ドン!!`, 3.0);
        this.koma.setMood('starry', 2.4);
      } else if (tier >= 3 || isNewSpecies || catchObj.variant.id !== 'normal') {
        this.koma.say(sp.quip || `${sp.name}到手！★`, 2.4);
        this.koma.setMood(tier >= 4 ? 'starry' : 'happy', 1.9);
      }

      // Studio anime VFX strictly inside StageVFXEngine!
      const spotId = this.store.state.currentSpotId;
      const spotRenderer = this._spotCache.get(spotId);
      if (spotRenderer && typeof spotRenderer.onCatch === 'function') {
        try { spotRenderer.onCatch(catchObj, px, py, this.vfx); } catch (err) { /* ignore */ }
      }

      this.vfx.spawnWaterSplash(px, py, {
        scale: prof.splash,
        tier,
        color: SPOT_MAP[spotId]?.theme?.accent === '#ff3878' ? '#c978ff' : '#72e6ff',
        foamColor: '#ffffff',
        droplets: Math.min(22, Math.round(6 + prof.splash * 6)),
        mist: prof.splash >= 0.78,
      });

      if (catchObj.isCrown || prof.sizeTier === 'colossal' || prof.sizeTier === 'titan') {
        this.vfx.spawnImpactBurst(px, py - 18, {
          scale: prof.sizeTier === 'titan' ? 1.55 : prof.sizeTier === 'colossal' ? 1.2 : 0.9,
          color: '#ffffff',
          shade: '#c2bdff',
          accent: RARITY_META[sp.rarity]?.color || '#ff5fa8',
          shards: prof.sizeTier === 'titan' ? 14 : 9,
          rings: prof.sizeTier === 'titan' ? 3 : 2,
          kanji: prof.sizeTier === 'titan' ? 'don' : (tier >= 3 ? 'pon' : null),
          shake: prof.shake,
          impactFrame: prof.sizeTier === 'titan' ? { duration: 0.14, style: 'noir', hitStop: 0.055 } : (tier >= 4 ? 'noir' : null),
        });
      } else if (tier >= 2 || catchObj.variant.id !== 'normal') {
        this.vfx.spawnKira(px, py - 24, { count: 3 + tier, radius: 9 + tier * 2, color: '#fff8d1', accent: RARITY_META[sp.rarity]?.color || '#ff5fa8' });
      }
      if (prof.shake > 0 && prof.sizeTier !== 'titan' && prof.sizeTier !== 'colossal') {
        this.vfx.addCameraShake(prof.shake);
      }

      this._dispatchSetEvent('catch', { catchObj, xNorm, yNorm, tier, px, py, prof });
    });

    this.store.on('stage-fx', (ev) => {
      const spot = SPOT_MAP[this.store.state.currentSpotId] || SPOT_MAP.spot1;
      const dockX = this.W * spot.dockX;
      const dockY = this.H * spot.dockY;
      const actorScale = clamp(this.W / 760, 0.78, 1.26);

      switch (ev.type) {
        case 'cast':
          this.koma.sqY.x = 1.18;
          this.vfx.spawnParticles(dockX + 34 * actorScale, dockY - 38 * actorScale, {
            count: 6, kind: 'spark', color: '#ffffff', accent: '#c2bdff',
            speed: 140, spread: 0.7, dir: -0.35, grav: 120, size: 3.4, life: 0.35,
          });
          this._dispatchSetEvent('cast', ev);
          break;
        case 'bobber-land':
          if (this.waterRipples.length >= 24) this.waterRipples.shift();
          this.waterRipples.push({ x: ev.xNorm, y: ev.yNorm, t: 0, dur: 0.9, col: '#ffffff', maxR: 40 });
          this.vfx.spawnWaterSplash(ev.xNorm * this.W, ev.yNorm * this.H, { scale: 0.52, tier: 1, droplets: 5, mist: false });
          break;
        case 'bite': {
          const px = ev.line.xNorm * this.W;
          const py = ev.line.yNorm * this.H;
          const prof = getFishVisualProfile(ev.catchObj?.species);
          if (this.waterRipples.length >= 24) this.waterRipples.shift();
          this.waterRipples.push({ x: ev.line.xNorm, y: ev.line.yNorm, t: 0, dur: 0.85, col: '#ff5fa8', maxR: 48 + prof.splash * 20 });
          this.koma.rodBend.x = Math.max(this.koma.rodBend.x, prof.rodPull);
          if (prof.sizeTier === 'titan' || prof.sizeTier === 'colossal' || ev.catchObj?.species?.tier >= 3) {
            this.vfx.addCameraShake(Math.max(4, prof.shake * 0.45));
            this.vfx.spawnKanji('gogo', px, py - 46, { scale: 0.78, fill: '#1d1a4a', fillEnd: '#ff5fa8' });
          }
          this._dispatchSetEvent('bite', ev);
          break;
        }
        case 'impact-flash':
          this.vfx.spawnImpactBurst(this.W * 0.55, this.H * 0.48, {
            scale: 1.45, color: '#ffffff', shade: '#c2bdff', accent: '#ff3377',
            shards: 14, rings: 3, kanji: 'don', shake: 13,
            impactFrame: { duration: 0.14, style: 'noir', hitStop: 0.05 },
          });
          break;
        case 'fever-start':
          this.koma.setMood('starry', 3.0);
          this.koma.say('FEVER 狂热爆发!! ★', 2.4);
          this.vfx.spawnImpactBurst(dockX, dockY - 34 * actorScale, {
            scale: 1.35, color: '#fff8d6', shade: '#ffafd2', accent: '#ff5fa8',
            shards: 14, rings: 2, kanji: 'don', shake: 10, impactFrame: { duration: 0.1, style: 'flash', hitStop: 0.03 },
          });
          break;
        case 'pirate-cannon':
          this.cannonRecoil = 1;
          this.vfx.spawnSmokePuff(dockX + 68 * actorScale, dockY - 12 * actorScale, { count: 4, size: 12, vx: 45, vy: -20 });
          this._dispatchSetEvent('pirate-cannon', ev);
          break;
        case 'spirit-poke': {
          const sx = ev.x || this.W * 0.5;
          const sy = ev.y || this.H * 0.5;
          if (ev.effect === 'bubble') {
            this.vfx.spawnParticles(sx, sy, { count: 10, kind: 'bubble', color: '#8af7ff', accent: '#ffffff', speed: 120, spread: TAU, grav: -85, size: 6, life: 0.85 });
          } else if (ev.effect === 'volt') {
            this.vfx.spawnLightning(sx, sy - 24, sx + 12, sy + 16, { color: '#ffd84d', coreColor: '#ffffff', branches: 2, width: 2.8, dur: 0.34 });
          } else if (ev.effect === 'ink') {
            this.vfx.spawnSmokePuff(sx, sy, { count: 5, size: 14, fill: '#3d1c6e', shade: '#1d1a4a', rim: '#c94cff', life: 0.72 });
            this.vfx.spawnKira(sx, sy - 10, { count: 3, radius: 10, color: '#ffd84d', accent: '#c94cff' });
          } else if (ev.effect === 'gild' || ev.effect === 'chrono' || ev.effect === 'radar') {
            this.vfx.spawnKira(sx, sy, { count: 5, radius: 11, color: '#fff8c4', accent: ev.color || '#ffd84d', spread: 34 });
            this.vfx.spawnRipple(sx, sy + 8, { rx: 46, ry: 18, dur: 0.7, color: '#fff6c2', accent: ev.color || '#f2a429' });
          } else {
            this.vfx.spawnParticles(sx, sy, { count: 9, kind: 'spark', color: '#ffffff', accent: ev.color || '#40f5ff', speed: 145, spread: TAU, size: 4.5, life: 0.5 });
          }
          break;
        }
        case 'spirit-bubble':
          this.vfx.spawnParticles(ev.x || this.W * 0.42, ev.y || this.H * 0.76, {
            count: 9, kind: 'bubble', color: '#7be6ff', accent: '#ff94cb', speed: 140, spread: 0.9, dir: -0.25, grav: -70, size: 6.5, life: 1.0,
          });
          break;
        case 'spirit-radar':
          this.vfx.spawnRipple(dockX + 52 * actorScale, dockY - 12 * actorScale, { rx: 145, ry: 52, dur: 1.05, color: '#ffe57f', accent: '#f2a429', lw: 3.0 });
          break;
        case 'spirit-volt-dive': {
          const tx = (this.loop.lines[0]?.xNorm || 0.62) * this.W;
          const ty = (this.loop.lines[0]?.yNorm || 0.72) * this.H;
          this.vfx.spawnLightning(ev.x || tx, ev.y || 20, tx, ty, { color: '#ffd84d', coreColor: '#ffffff', branches: 3, width: 3.8, dur: 0.46, splashAtEnd: true });
          break;
        }
        case 'spirit-bottle':
          this.popups.push({
            x: 0.28, y: 0.42,
            text: `发条雀采集 +${ev.dustGain} 粉尘`,
            sub: `+${fmtNum(ev.coinGain)} 🪙`,
            color: '#d49d43', big: false, t: 0, dur: 1.6,
          });
          break;
        case 'spirit-cthulhu-steal':
          this.vfx.spawnSmokePuff(this.W * 0.82, this.H * 0.44, { count: 5, size: 18, fill: '#4c1b7a', shade: '#1d1a4a', rim: '#ff5fa8', life: 0.85 });
          break;
        case 'spot-unlock':
          this.vfx.spawnImpactBurst(this.W * 0.5, this.H * 0.45, { scale: 1.4, color: '#ffffff', accent: '#ffd84d', shards: 16, rings: 3, kanji: 'don', shake: 8 });
          break;
        case 'talent-unlock':
          this.vfx.spawnKira(dockX, dockY - 46 * actorScale, { count: ev.keystone ? 8 : 4, radius: ev.keystone ? 14 : 10, color: '#fff7c2', accent: '#8a4fff', spread: 64 });
          if (ev.keystone) this.vfx.spawnKanji('don', dockX + 60, dockY - 76 * actorScale, { scale: 0.78, fill: '#1d1a4a', fillEnd: '#8a4fff' });
          break;
        case 'bait-change': {
          const line0 = this.loop.lines[0];
          const bx = (line0?.xNorm || 0.62) * this.W;
          const by = (line0?.yNorm || 0.72) * this.H;
          const baitColors = {
            bait_giant:  ['#ffd84d', '#ff9d2e'],
            bait_chest:  ['#ffe782', '#f2a429'],
            bait_mutant: ['#00e5ff', '#b53dff'],
            bait_turbo:  ['#ff5fa8', '#ffffff'],
          };
          const [c1, c2] = baitColors[ev.baitId] || ['#7be6ff', '#ffffff'];
          if (ev.mounted) {
            this.vfx.spawnWaterSplash(bx, by, { scale: 0.72, tier: 2, color: c1, foamColor: '#ffffff', droplets: 8, mist: true });
            this.vfx.spawnRipple(bx, by, { rx: 64, ry: 22, dur: 0.95, color: c1, accent: c2, lw: 3.0 });
            this.vfx.spawnKira(bx, by - 16, { count: 4, radius: 10, color: '#ffffff', accent: c1, spread: 34 });
            this.koma.say(`已换上【${BAIT_MAP[ev.baitId]?.name || '新鱼饵'}】喵！♪`, 2.0);
          } else {
            this.vfx.spawnRipple(bx, by, { rx: 38, ry: 13, dur: 0.6, color: '#ffffff', accent: '#c2bdff', lw: 2.0 });
          }
          break;
        }
        case 'gear-swap': {
          const tip = this._lastMainTip || { x: dockX + 68 * actorScale, y: dockY - 58 * actorScale };
          const setCol = SET_MAP[ev.setId]?.color || '#ff5fa8';
          if (ev.slot === 'line' || ev.slot === 'rod' || ev.slot === 'bobber') {
            this.vfx.spawnKira(tip.x, tip.y, { count: 5, radius: 11, color: '#ffffff', accent: setCol, spread: 36 });
            const l0 = this.loop.lines[0];
            if (l0 && l0.phase !== 'idle') {
              const bx = l0.xNorm * this.W, by = l0.yNorm * this.H;
              this.vfx.spawnParticles(tip.x, tip.y, { count: 10, kind: 'spark', color: '#ffffff', accent: setCol, speed: 190, spread: 0.45, dir: Math.atan2(by - tip.y, bx - tip.x), grav: 90, size: 4.5, life: 0.55 });
              this.vfx.spawnRipple(bx, by, { rx: 46, ry: 16, dur: 0.75, color: setCol, accent: '#ffffff', lw: 2.6 });
            }
          } else {
            this.vfx.spawnKira(dockX, dockY - 46 * actorScale, { count: 4, radius: 10, color: '#fff8d6', accent: setCol, spread: 34 });
          }
          break;
        }
        default:
          // Forward ALL set-specific ultimates cleanly to active set renderers!
          this._dispatchSetEvent(ev.type, ev);
          break;
      }
      // Also forward shared dramatic events so sets can layer signature polish on them
      if (['iaido-slash', 'koi-patrol', 'torii-rain', 'pirate-barrage', 'chain-lightning', 'orbital-beam', 'wind-double', 'tornado-suck', 'gravity-pull', 'whitehole-burst', 'tentacle-grab', 'manga-4panel'].includes(ev.type)) {
        this._dispatchSetEvent(ev.type, ev);
      }
    });
  }

  _hitTestLeaper(px, py) {
    for (let i = this.leapers.length - 1; i >= 0; i--) {
      const l = this.leapers[i];
      if (l.slapped || l.t < 0.08) continue;
      if (Math.hypot(px - l.px, py - l.py) <= Math.max(24, l.displayPx * 0.48)) return l;
    }
    return null;
  }

  _bindPointerEvents() {
    this.canvas.addEventListener('pointermove', (e) => {
      const r = this.canvas.getBoundingClientRect();
      const nx = clamp((e.clientX - r.left) / r.width, 0, 1);
      const ny = clamp((e.clientY - r.top) / r.height, 0, 1);
      this.pointer = { x: nx, y: ny };

      // Dynamic interactive pointer cursor over spirits / leaping fish / Koma!
      const px = nx * this.W;
      const py = ny * this.H;
      let interactive = false;
      this.hoveredSpirit = null;
      for (const ent of this.spiritCtrl.entities) {
        if (Math.hypot(px - ent.screenX, py - ent.screenY) <= Math.max(24, ent.hitR)) {
          this.hoveredSpirit = ent;
          interactive = true;
          break;
        }
      }
      if (!interactive && this._hitTestLeaper(px, py)) interactive = true;
      const spot = SPOT_MAP[this.store.state.currentSpotId] || SPOT_MAP.spot1;
      if (!interactive && Math.hypot((nx - spot.dockX) * 1.6, ny - (spot.dockY - 0.08)) < 0.19) interactive = true;
      this.canvas.style.cursor = interactive ? 'pointer' : (nx > 0.28 && ny > 0.45 ? 'crosshair' : 'default');
    });
    this.canvas.addEventListener('pointerleave', () => {
      this.pointer = null;
      this.hoveredSpirit = null;
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      const r = this.canvas.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width;
      const ny = (e.clientY - r.top) / r.height;
      const px = nx * this.W;
      const py = ny * this.H;

      // 1. QTE Perfect Flash ring
      if (this.loop.qte && !this.loop.qte.resolved) {
        this.loop.triggerQTEClick();
        return;
      }

      // 2. Direct interactive click on a mid-air leaping catch -> playful bonus coin slap!
      const leap = this._hitTestLeaper(px, py);
      if (leap) {
        leap.slapped = true;
        const bonus = Math.max(1, Math.round(leap.value * 0.08));
        this.store.state.coins += bonus;
        this.store.state.totalCoinsEarned += bonus;
        sfxAudio.uiClick();
        this.vfx.spawnImpactBurst(px, py, { scale: 0.72, color: '#fff9d6', accent: '#ff5fa8', shards: 6, rings: 1, kanji: 'pon' });
        if (this.popups.length >= 24) this.popups.shift();
        this.popups.push({ x: nx, y: ny - 0.04, text: `凌空连拍！`, sub: `+${fmtNum(bonus)} 🪙`, color: '#ff3377', big: false, t: 0, dur: 1.0 });
        return;
      }

      // 3. Direct interactive click on a deployed Spirit/Pet!
      const poke = this.spiritCtrl.interactAt(px, py, this.loop);
      if (poke) {
        if (!poke.cooled) sfxAudio.pat(2);
        return;
      }

      // 4. Clicking Koma on the dock = HEADPAT!
      const spot = SPOT_MAP[this.store.state.currentSpotId] || SPOT_MAP.spot1;
      const distKoma = Math.hypot((nx - spot.dockX) * 1.6, ny - (spot.dockY - 0.08));
      if (distKoma < 0.19) {
        const { combo, triggeredFever } = this.koma.pat();
        this.store.state.stats.totalPats += 1;
        sfxAudio.pat(combo);
        this.loop.onUserPetInteraction();
        if (triggeredFever) this.loop.triggerFever();
        const kp = this.W * spot.dockX;
        const ky = this.H * spot.dockY - 56 * clamp(this.W / 760, 0.78, 1.26);
        this.vfx.spawnKira(kp + (Math.random() - 0.5) * 28, ky - 14, { count: 3, radius: 10, color: '#fff5fb', accent: '#ff5fa8' });
        this.vfx.spawnParticles(kp, ky, { count: 4, kind: 'heart', color: '#ff5fa8', accent: '#ffb7d8', speed: 85, spread: 1.2, dir: -Math.PI * 0.5, grav: -60, size: 6.5, life: 0.75 });
        return;
      }

      // 5. Clicking the scene / water -> spot interaction + cast / boost wait!
      const spotRenderer = this._spotCache.get(spot.id);
      if (spotRenderer && typeof spotRenderer.onPointerClick === 'function') {
        try { spotRenderer.onPointerClick(nx, ny, this.W, this.H, this.vfx); } catch (err) { /* ignore */ }
      }
      if (nx > 0.28 && ny > 0.45) {
        if (this.loop.lines[0].phase === 'idle') {
          this.loop.startFishingNow();
          this.koma.say('收到！立刻甩竿喵！★', 1.6);
        } else {
          this.loop.boostPrimaryWait(0.18);
          if (this.waterRipples.length >= 24) this.waterRipples.shift();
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

  stepAndDraw(rawDt) {
    this.resize();
    const simDt = this.vfx.update(rawDt);
    this.t += simDt;
    if (this.cannonRecoil > 0) this.cannonRecoil = Math.max(0, this.cannonRecoil - simDt * 4);

    const state = this.store.state;
    const rt = this.store.runtime;
    const stats = this.store.stats;
    const spot = SPOT_MAP[state.currentSpotId] || SPOT_MAP.spot1;

    this._ensureSpotRenderer(spot.id);
    const activeSetIds = this._getActiveSetIds(stats, state.equipped);
    const primaryLineSetId = this._getPrimaryLineSetId(stats, state.equipped);

    const dockX = this.W * spot.dockX;
    const dockY = this.H * spot.dockY;
    const actorScale = clamp(this.W / 760, 0.78, 1.26);

    // Compute dynamic rod pull based on active biting catch size!
    let extraBend = 0;
    const line0 = this.loop.lines[0];
    if (line0?.phase === 'biting' && line0.pendingCatch) {
      extraBend = getFishVisualProfile(line0.pendingCatch.species).rodPull - 0.85;
    }
    this.koma.step(simDt, line0?.phase || 'idle', rt.feverActive, this.pointer, rt.overclockStacks);
    if (extraBend > 0 && line0?.phase === 'biting') this.koma.rodBend.to += extraBend * 0.45;

    // Update Spot Renderer
    const spotRenderer = this._spotCache.get(spot.id);
    const spotCtx = {
      W: this.W, H: this.H, t: this.t, dockX, dockY, waterY: this.H * spot.waterY,
      actorScale, lines: this.loop.lines, pointer: this.pointer, rt, stats, vfx: this.vfx,
    };
    if (spotRenderer && typeof spotRenderer.update === 'function') {
      try { spotRenderer.update(simDt, spotCtx); } catch (err) { /* ignore */ }
    }

    // Update Active Set Renderers
    for (const sid of activeSetIds) {
      const sr = this._setCache.get(sid);
      if (sr && typeof sr.update === 'function') {
        try { sr.update(simDt, this._buildSetCtx(sid, stats)); } catch (err) { /* ignore */ }
      }
    }

    // Update animated entities
    for (const l of this.leapers) l.t += simDt;
    this.leapers = this.leapers.filter((l) => l.t < l.dur);
    for (const pop of this.popups) pop.t += simDt;
    this.popups = this.popups.filter((pop) => pop.t < pop.dur);
    for (const r of this.waterRipples) r.t += simDt;
    this.waterRipples = this.waterRipples.filter((r) => r.t < r.dur);

    const g = this.g;
    g.save();
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Strictly clip all drawing inside stage canvas bounds
    g.beginPath();
    g.rect(0, 0, this.W, this.H);
    g.clip();

    // Camera shake from StageVFXEngine
    if (this.vfx.shake > 0.15) {
      g.translate(this.vfx.shakeX, this.vfx.shakeY);
    }

    // 1. High-Res AI Background Scene
    this._drawBackground(g, spot);

    // 2. Spot Living Environment Back Layer (sunbeams, caustics, underwater shadows, mist, aurora, runes...)
    if (spotRenderer && typeof spotRenderer.drawBack === 'function') {
      try { spotRenderer.drawBack(g, this.W, this.H, spotCtx); } catch (err) { this._warnOnce(`spot:${spot.id}:back`, err); }
    } else {
      this._drawFallbackWater(g, spot);
    }

    // 3. Active Bait water hue shimmer + Concentric ripples
    this._drawBaitAndRipples(g, spot, rt);

    // 4. StageVFXEngine Back Layer (anime ripples & glow flares)
    this.vfx.drawBack(g, this.W, this.H);

    // 5. Active Set Back Layers (bamboo breeze, koi aura, pirate ship horizon, sonar rings, cyber HUD, ghost lanterns, blackhole warp...)
    for (const sid of activeSetIds) {
      const sr = this._setCache.get(sid);
      if (sr && typeof sr.drawBack === 'function') {
        try { sr.drawBack(g, this.W, this.H, this._buildSetCtx(sid, stats)); } catch (err) { this._warnOnce(`set:${sid}:back`, err); }
      }
    }

    // 6. World Chrono Clock & Cross-Dimensional Rift
    this._drawWorldOverlays(g, rt);

    // 7. Dock Props & Actors (Cannon, Helpers, Main Koma)
    if (stats.visualTags.has('dock_cannon') && !this._setCache.get('set03_pirate')) {
      this._drawDockCannon(g, dockX + 46 * actorScale, dockY + 2 * actorScale, actorScale);
    }
    for (const h of this.loop.helpers) {
      const hx = dockX + h.xOffset * this.W;
      const isGhost = h.kind === 'ghost';
      const hy = dockY + (isGhost ? -18 - Math.sin(this.t * 3.5 + h.waterX * 10) * 6 : 4);
      if (isGhost) {
        g.save();
        g.fillStyle = 'rgba(126, 249, 255, 0.24)';
        g.strokeStyle = 'rgba(126, 249, 255, 0.72)';
        g.lineWidth = 1.8;
        g.beginPath();
        g.ellipse(hx, hy + 4, 22 * actorScale, 7 * actorScale, 0, 0, TAU);
        g.fill(); g.stroke();
        g.restore();
      }
      const hTip = this.koma.draw(g, hx, hy, actorScale * 0.72, {
        character: h.kind === 'mecha' ? 'mecha' : 'neko',
        equipped: isGhost ? { hat: state.equipped.hat } : {},
        fishingPhase: h.bobberDip > 0.2 ? 'biting' : 'waiting',
        ghostAlpha: isGhost ? 0.7 : 0.96,
        ghostTint: isGhost,
        showCreel: false,
        overrideRodBend: h.bobberDip * 0.9,
      });
      this._drawHelperLineAndBobber(g, hTip, h);
    }

    const mainTip = this.koma.draw(g, dockX, dockY, actorScale, {
      character: state.character,
      equipped: state.equipped,
      stats,
      fishingPhase: line0?.phase || 'idle',
      feverActive: rt.feverActive,
      showCreel: true,
      showRod: true,
    });
    this._lastMainTip = { x: mainTip.tipX, y: mainTip.tipY, tipX: mainTip.tipX, tipY: mainTip.tipY };

    // 8. Primary Fishing Lines & Custom Bobbers (delegated to active Set Renderer when available!)
    const lineRenderer = primaryLineSetId ? this._setCache.get(primaryLineSetId) : null;
    for (const line of this.loop.lines) {
      if (line.phase !== 'idle') {
        this._drawPrimaryLineAndBobber(g, mainTip, line, state.equipped.bobber, primaryLineSetId, lineRenderer);
      }
    }

    // 9. Active Visual Fishing Spirits (dramatically distinct physical sizes + interactive motion & speech!)
    this._drawSpirits(g, dockX, dockY, mainTip, actorScale);

    // 10. Leaping Catches (REAL size tiers + per-species struggle behavior shaders!)
    this._drawLeapers(g);

    // 11. Active Set Front Layers (Iaido slashes, Torii rain, Pirate ship barrage, Lightning, Orbital beam, Fish tornado, Whitehole, Tentacles, 4-Panel!)
    for (const sid of activeSetIds) {
      const sr = this._setCache.get(sid);
      if (sr && typeof sr.drawFront === 'function') {
        try { sr.drawFront(g, this.W, this.H, this._buildSetCtx(sid, stats)); } catch (err) { this._warnOnce(`set:${sid}:front`, err); }
      }
    }

    // 12. Spot Living Environment Front Layer (swaying reeds, dragonflies, butterflies, sparks, foreground drifting runes...)
    if (spotRenderer && typeof spotRenderer.drawFront === 'function') {
      try { spotRenderer.drawFront(g, this.W, this.H, spotCtx); } catch (err) { this._warnOnce(`spot:${spot.id}:front`, err); }
    }

    // 13. Studio Sakuga StageVFXEngine Front Pass (splash crowns, smoke puffs, starbursts, slashes, lightning, kira, kanji, impact frames!)
    this.vfx.drawFront(g, this.W, this.H);

    // 14. QTE Perfect Flash Ring
    if (this.loop.qte && !this.loop.qte.resolved) {
      this._drawQTERing(g);
    }

    // 15. Speech Bubble, Idle Status & Active Buff Chips
    this._drawSpeechAndStatus(g, dockX, dockY, actorScale, rt);

    // 16. Floating Manga Popups
    this._drawPopups(g);

    // 17. Fallback 4-Panel Manga Split frame (if Set 12 hasn't finished loading yet)
    if (rt.mangaPanelActive && !this._setCache.get('set12_sakuga')) {
      this._drawFallbackManga4Panel(g);
    }

    g.restore();
  }

  _warnOnce(label, err) {
    if (this._warnedErrors.has(label)) return;
    this._warnedErrors.add(label);
    console.warn(`[StageCanvas] ${label} error:`, err);
  }

  _drawBackground(g, spot) {
    const img = imageBank.get(spot.scene);
    if (img) {
      const iw = img.naturalWidth || 1280;
      const ih = img.naturalHeight || 853;
      const sc = Math.max(this.W / iw, this.H / ih);
      const dw = iw * sc;
      const dh = ih * sc;
      g.drawImage(img, (this.W - dw) * 0.5, (this.H - dh) * 0.5, dw, dh);
    } else {
      const grad = g.createLinearGradient(0, 0, 0, this.H);
      grad.addColorStop(0, spot.theme.ambientBg);
      grad.addColorStop(0.58, '#ffffff');
      grad.addColorStop(0.62, '#7bd5e8');
      grad.addColorStop(1, '#316ea8');
      g.fillStyle = grad;
      g.fillRect(0, 0, this.W, this.H);
    }
  }

  _drawFallbackWater(g, spot) {
    const waterTop = this.H * spot.waterY;
    g.save();
    g.fillStyle = spot.theme.waterTint;
    g.fillRect(this.W * 0.24, waterTop, this.W * 0.76, this.H - waterTop);
    g.strokeStyle = spot.theme.waveColor;
    g.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const ry = waterTop + 14 + ((i * 29) % Math.max(40, this.H - waterTop - 20));
      const rx = this.W * 0.28 + (((i * 173 + this.t * (20 + (i % 3) * 8)) % (this.W * 0.72)));
      g.lineWidth = 2.0;
      g.globalAlpha = 0.35 + Math.sin(this.t * 3 + i) * 0.2;
      g.beginPath(); g.moveTo(rx, ry); g.lineTo(rx + 28 + (i % 3) * 14, ry); g.stroke();
    }
    g.restore();
  }

  _drawBaitAndRipples(g, spot, rt) {
    const waterTop = this.H * spot.waterY;
    const W = this.W;
    const H = this.H;
    const activeBaits = (this.store.state.activeBaits || []).filter(
      (bid) => (this.store.state.baits[bid] || 0) > 0 && BAIT_MAP[bid],
    );

    // Bespoke diegetic bait visuals centered around each live bobber (NO giant flat rectangle mask!)
    if (activeBaits.length) {
      const anchors = this.loop.lines.filter((l) => l.phase === 'waiting' || l.phase === 'biting');
      if (anchors.length) {
        const spotsToDraw = anchors.map((l) => ({ x: l.xNorm * W, y: l.yNorm * H }));
        for (const bid of activeBaits) {
          for (const a of spotsToDraw) {
            this._drawBaitWaterAura(g, bid, a.x, a.y);
          }
        }
      }
    }

    // Cel-shaded anime water ripples
    for (const r of this.waterRipples) {
      drawAnimeRipple(g, r.x * W, r.y * H, r.maxR, r.maxR * 0.34, r.t / r.dur, {
        color: r.col, accent: '#ffffff', lw: 2.2, doubleRing: true,
      });
    }

    // Chest Frenzy bobbing chests with ripples
    if (rt.frenzyActive) {
      const chestDef = CHEST_MAP[spot.chestId];
      const cImg = chestDef ? imageBank.get(chestDef.closedImg) : null;
      for (let i = 0; i < 4; i++) {
        const cx = W * (0.43 + i * 0.13) + Math.sin(this.t * 2 + i) * 12;
        const cy = waterTop + 28 + (i % 2) * 32 + Math.sin(this.t * 4 + i * 1.3) * 5;
        drawAnimeRipple(g, cx, cy + 16, 26, 9, (this.t * 0.8 + i * 0.27) % 1, { color: '#fff3a8', accent: '#ffd54f', lw: 1.8 });
        if (cImg) g.drawImage(cImg, cx - 22, cy - 22, 44, 44);
      }
    }
  }

  _drawBaitWaterAura(g, bid, x, y) {
    g.save();
    if (bid === 'bait_giant') {
      // Golden chum ripples radiating outward + rising amber scent bubbles + circling big-fish shadow!
      for (let i = 0; i < 2; i++) {
        const p = (this.t * 0.52 + i * 0.5) % 1;
        g.strokeStyle = i === 0 ? 'rgba(255, 198, 72, 0.72)' : 'rgba(255, 148, 46, 0.45)';
        g.lineWidth = 2.2 * (1 - p * 0.6);
        g.beginPath();
        g.ellipse(x, y + 6, 18 + p * 46, (18 + p * 46) * 0.34, 0, 0, TAU);
        g.stroke();
      }
      // Subtle circling giant-fish silhouette beneath golden bait
      const ang = this.t * 1.15;
      const sx = x + Math.cos(ang) * 44;
      const sy = y + 12 + Math.sin(ang) * 14;
      g.save();
      g.translate(sx, sy);
      g.rotate(ang + Math.PI * 0.5);
      g.fillStyle = 'rgba(255, 196, 62, 0.24)';
      g.beginPath(); g.ellipse(0, 0, 16, 5.5, 0, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(-14, 0); g.lineTo(-23, -6); g.lineTo(-23, 6); g.closePath(); g.fill();
      g.restore();
      for (let i = 0; i < 4; i++) {
        const ph = (this.t * 0.9 + i * 0.25) % 1;
        g.fillStyle = `rgba(255, 224, 118, ${(1 - ph) * 0.85})`;
        g.beginPath();
        g.arc(x + Math.sin(this.t * 2 + i * 1.9) * 22, y + 6 - ph * 22, 2.4 + (1 - ph) * 1.6, 0, TAU);
        g.fill();
      }
    } else if (bid === 'bait_chest') {
      // Magnetic gold pulse arcs drawing inward + shimmering treasure glints!
      for (let i = 0; i < 2; i++) {
        const p = 1 - ((this.t * 0.65 + i * 0.5) % 1);
        g.strokeStyle = `rgba(255, 214, 64, ${0.78 * (1 - p * 0.45)})`;
        g.lineWidth = 2.0;
        g.setLineDash([8, 6]);
        g.beginPath();
        g.ellipse(x, y + 5, 18 + p * 44, (18 + p * 44) * 0.34, 0, 0, TAU);
        g.stroke();
      }
      g.setLineDash([]);
      for (let i = 0; i < 5; i++) {
        const a = this.t * 1.5 + (i / 5) * TAU;
        const r = 24 + Math.sin(this.t * 3 + i) * 8;
        const gx = x + Math.cos(a) * r;
        const gy = y + 3 + Math.sin(a) * r * 0.34 - Math.abs(Math.sin(this.t * 2.5 + i)) * 9;
        const sr = 3.2 + Math.sin(this.t * 5 + i) * 1.4;
        g.fillStyle = '#fff5b0';
        g.strokeStyle = '#d98a00';
        g.lineWidth = 1.0;
        g.beginPath();
        g.moveTo(gx, gy - sr * 1.4); g.lineTo(gx + sr * 0.5, gy - sr * 0.4);
        g.lineTo(gx + sr * 1.4, gy); g.lineTo(gx + sr * 0.5, gy + sr * 0.4);
        g.lineTo(gx, gy + sr * 1.4); g.lineTo(gx - sr * 0.5, gy + sr * 0.4);
        g.lineTo(gx - sr * 1.4, gy); g.lineTo(gx - sr * 0.5, gy - sr * 0.4);
        g.closePath();
        g.fill(); g.stroke();
      }
    } else if (bid === 'bait_mutant') {
      // Iridescent cyan / violet / magenta orbital wisps + rising prism diamonds!
      const cols = ['#00e5ff', '#b53dff', '#ff5fa8'];
      for (let i = 0; i < 3; i++) {
        const rot = this.t * (1.2 + i * 0.35) + i * 2.1;
        g.strokeStyle = cols[i];
        g.globalAlpha = 0.62;
        g.lineWidth = 2.0;
        g.beginPath();
        g.ellipse(x, y + 4, 24 + i * 8, 9 + i * 3, Math.sin(rot * 0.4) * 0.2, rot, rot + Math.PI * 1.15);
        g.stroke();
      }
      g.globalAlpha = 1;
      for (let i = 0; i < 4; i++) {
        const ph = (this.t * 0.75 + i * 0.25) % 1;
        const dx = x + Math.cos(this.t * 2 + i * 1.6) * 26;
        const dy = y + 4 - ph * 28;
        g.save();
        g.translate(dx, dy);
        g.rotate(this.t * 3 + i);
        g.globalAlpha = 1 - ph;
        g.fillStyle = cols[i % 3];
        g.strokeStyle = '#ffffff';
        g.lineWidth = 1.0;
        const s = 3.8;
        g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.7, 0); g.lineTo(0, s); g.lineTo(-s * 0.7, 0); g.closePath();
        g.fill(); g.stroke();
        g.restore();
      }
    } else if (bid === 'bait_turbo') {
      // Fast pink/white converging slipstream rings + energetic fizzy wakes!
      for (let i = 0; i < 3; i++) {
        const p = 1 - ((this.t * 1.85 + i * 0.33) % 1);
        g.strokeStyle = i % 2 === 0 ? 'rgba(255, 95, 168, 0.72)' : 'rgba(255, 255, 255, 0.78)';
        g.lineWidth = 1.8 + (1 - p) * 1.2;
        g.beginPath();
        g.ellipse(x, y + 5, 14 + p * 38, (14 + p * 38) * 0.34, 0, 0, TAU);
        g.stroke();
      }
    }
    g.restore();
  }

  _drawWorldOverlays(g, rt) {
    const W = this.W;
    const H = this.H;

    // Chrono Moth Celestial Clockwork Halo
    if (rt.chronoActive) {
      g.save();
      g.translate(W * 0.56, H * 0.27);
      const rg = g.createRadialGradient(0, 0, 12, 0, 0, 82);
      rg.addColorStop(0, 'rgba(255, 232, 130, 0.28)');
      rg.addColorStop(0.7, 'rgba(178, 140, 255, 0.16)');
      rg.addColorStop(1, 'rgba(178, 140, 255, 0)');
      g.fillStyle = rg;
      g.beginPath(); g.arc(0, 0, 82, 0, TAU); g.fill();
      g.strokeStyle = INK; g.lineWidth = 4.6;
      g.beginPath(); g.arc(0, 0, 62, 0, TAU); g.stroke();
      g.strokeStyle = '#ffd84d'; g.lineWidth = 2.6;
      g.stroke();
      g.strokeStyle = 'rgba(255,248,196,0.75)'; g.lineWidth = 1.6;
      g.beginPath(); g.arc(0, 0, 50, 0, TAU); g.stroke();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + this.t * 0.28;
        g.beginPath();
        g.moveTo(Math.cos(a) * 48, Math.sin(a) * 48);
        g.lineTo(Math.cos(a) * 60, Math.sin(a) * 60);
        g.stroke();
      }
      // Clock hands with cel tips
      g.strokeStyle = INK; g.lineWidth = 5; g.lineCap = 'round';
      g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(this.t * 6) * 42, Math.sin(this.t * 6) * 42); g.stroke();
      g.strokeStyle = '#fff9d6'; g.lineWidth = 2.4;
      g.stroke();
      g.strokeStyle = '#ff5fa8'; g.lineWidth = 3.2;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(this.t * 1.4) * 28, Math.sin(this.t * 1.4) * 28); g.stroke();
      g.restore();
    }

    // Cross-Dimensional Purple Spacetime Rift
    if (rt.riftActive) {
      const rx = W * 0.72;
      const ry = H * 0.44;
      g.save();
      g.translate(rx, ry);
      g.rotate(this.t * 0.9);
      const rg = g.createRadialGradient(0, 0, 4, 0, 0, 62);
      rg.addColorStop(0, '#ffffff');
      rg.addColorStop(0.28, '#e07bff');
      rg.addColorStop(0.68, 'rgba(92, 18, 178, 0.56)');
      rg.addColorStop(1, 'rgba(92, 18, 178, 0)');
      g.fillStyle = rg;
      g.beginPath(); g.ellipse(0, 0, 62, 32, 0, 0, TAU); g.fill();
      g.strokeStyle = INK; g.lineWidth = 4.6;
      g.beginPath(); g.ellipse(0, 0, 48, 21, 0.25, 0, TAU); g.stroke();
      g.strokeStyle = '#ff5fa8'; g.lineWidth = 2.4;
      g.stroke();
      g.strokeStyle = '#8ef8ff'; g.lineWidth = 2.0;
      g.beginPath(); g.ellipse(0, 0, 34, 14, -0.35, 0, TAU); g.stroke();
      g.restore();
    }

    // Fever Edge Manga Speed Lines
    if (rt.feverActive) {
      drawSpeedLines(g, W, H, {
        count: 22, innerR: Math.min(W, H) * 0.46, color: '#ff5fa8', alpha: 0.16, seed: Math.floor(this.t * 10),
      });
    }
  }

  _drawDockCannon(g, x, y, sc) {
    g.save();
    g.translate(x - this.cannonRecoil * 10, y);
    g.scale(sc, sc);
    g.fillStyle = '#8b4c24'; g.strokeStyle = INK; g.lineWidth = 2.4;
    g.beginPath(); g.roundRect(-14, -10, 26, 12, 4); g.fill(); g.stroke();
    g.save();
    g.rotate(-0.28);
    g.fillStyle = '#3b3c58';
    g.beginPath(); g.roundRect(-12, -22, 32, 13, [4, 6, 6, 4]); g.fill(); g.stroke();
    g.fillStyle = '#f2b824';
    g.fillRect(14, -23, 5, 15);
    g.restore();
    g.fillStyle = '#d49a47';
    g.beginPath(); g.arc(-2, -2, 8, 0, TAU); g.fill(); g.stroke();
    g.restore();
  }

  _drawPrimaryLineAndBobber(g, tip, line, bobberGear, lineSetId, lineRenderer) {
    const bx = line.xNorm * this.W;
    const by = line.yNorm * this.H;
    // Natural pendulum dangle point directly beneath the rod tip (eliminates 0-length vanishing frame!)
    const sway = Math.sin(this.t * 3.2 + line.slot * 1.7) * 5;
    const dangleX = tip.tipX + sway;
    const dangleY = tip.tipY + 34;

    let curX = bx;
    let curY = by;
    let tension = 0.28;
    let castFrac = 1;
    let visualPhase = line.phase;
    let showWaitingRing = false;

    if (line.phase === 'casting') {
      const cDur = Math.max(0.14, line.castDur || 0.40);
      castFrac = clamp(line.phaseT / cDur, 0, 1);
      const e = easeOutCubic(castFrac);
      // Sweeping anime whip-cast starting from dangling pendulum bobber -> water landing spot!
      curX = dangleX + (bx - dangleX) * e;
      curY = dangleY + (by - dangleY) * e - Math.sin(castFrac * Math.PI) * 108;
      tension = 0.55 - castFrac * 0.15;
    } else if (line.phase === 'waiting') {
      curX = bx + Math.sin(this.t * 1.4 + line.slot * 2) * 2.5;
      curY = by + Math.sin(this.t * 3.8 + line.slot * 2) * 3.5;
      tension = 0.26;
      showWaitingRing = true;
    } else if (line.phase === 'biting') {
      // Lively hooked-fish struggle drag across the water with crisp tension!
      const fightP = Math.sin(this.t * 13 + line.slot);
      const dir = line.fightDir || 1;
      curX = bx + fightP * 20 * dir + Math.sin(this.t * 31) * 3.5;
      curY = by + Math.abs(Math.sin(this.t * 19)) * 7 + Math.sin(this.t * 42) * 4;
      tension = 0.96;
    } else if (line.phase === 'cooldown') {
      // Smooth whip-retract following the caught fish back to the rod tip, then natural pendulum hang!
      const cdDur = Math.max(0.28, line.cooldownDur || 0.62);
      const k = clamp(line.phaseT / cdDur, 0, 1);
      const startX = (line.reelStartX ?? line.xNorm) * this.W;
      const startY = (line.reelStartY ?? line.yNorm) * this.H;

      // Track matching leaping fish during first beat so line genuinely reels the fish back!
      const linkedLeaper = this.leapers.find((l) => l.lineSlot === line.slot && l.t < 0.72);
      if (k < 0.58) {
        const rk = easeOutCubic(k / 0.58);
        if (linkedLeaper) {
          // Pull smoothly toward the leaping fish as it flies back toward Koma, converging into dangle!
          const fishBlend = 1 - rk * 0.65;
          const fx = linkedLeaper.px;
          const fy = linkedLeaper.py + linkedLeaper.displayPx * 0.08;
          const targetX = startX + (dangleX - startX) * rk;
          const targetY = startY + (dangleY - startY) * rk - Math.sin(rk * Math.PI) * 52;
          curX = fx * fishBlend + targetX * (1 - fishBlend);
          curY = fy * fishBlend + targetY * (1 - fishBlend);
        } else {
          curX = startX + (dangleX - startX) * rk;
          curY = startY + (dangleY - startY) * rk - Math.sin(rk * Math.PI) * 42;
        }
        tension = 0.90 - rk * 0.25;
        visualPhase = 'biting'; // Keep taut energized line effect while hauling fish back!
      } else {
        // Settle softly into swaying rod-tip pendulum — ready for next cast with ZERO vanish!
        const pk = (k - 0.58) / 0.42;
        const swing = Math.sin(pk * Math.PI * 2.2) * 14 * (1 - pk);
        curX = dangleX + swing;
        curY = dangleY - Math.cos(pk * Math.PI * 2.2) * 3 * (1 - pk);
        tension = 0.20;
        visualPhase = 'waiting';
      }
    }

    const setDef = lineSetId ? SET_MAP[lineSetId] : null;

    // 1. Line (delegate to Studio Set Renderer when available!)
    if (lineRenderer && typeof lineRenderer.drawLine === 'function') {
      try {
        lineRenderer.drawLine(g, tip.tipX, tip.tipY, curX, curY, {
          t: this.t, tension, phase: visualPhase, slot: line.slot, castFrac, vfx: this.vfx,
        });
      } catch (err) {
        this._drawDefaultLine(g, tip.tipX, tip.tipY, curX, curY, visualPhase, setDef);
      }
    } else {
      this._drawDefaultLine(g, tip.tipX, tip.tipY, curX, curY, visualPhase, setDef);
    }

    // 2. Bobber (delegate halo / replacement to Set Renderer!)
    const bobImg = bobberGear ? imageBank.get(gearAssetPath(bobberGear.setId, 'bobber')) : null;
    let replaced = false;
    if (lineRenderer && typeof lineRenderer.drawBobber === 'function') {
      try {
        replaced = !!lineRenderer.drawBobber(g, curX, curY, {
          t: this.t, phase: visualPhase, waitProgress: clamp(line.waitProgress, 0, 1),
          slot: line.slot, bobImg, vfx: this.vfx,
        });
      } catch (err) { replaced = false; }
    }

    if (!replaced) {
      g.save();
      g.translate(curX, curY);
      if (bobImg) {
        g.drawImage(bobImg, -19, -22, 38, 38);
      } else {
        g.fillStyle = '#ff5fa8'; g.strokeStyle = INK; g.lineWidth = 2.4;
        g.beginPath(); g.arc(0, -4, 9, Math.PI, TAU); g.fill(); g.stroke();
        g.fillStyle = '#ffffff';
        g.beginPath(); g.arc(0, -4, 9, 0, Math.PI); g.fill(); g.stroke();
        g.fillStyle = '#fff5fa';
        g.beginPath(); g.arc(-3, -7, 2.3, 0, TAU); g.fill();
      }
      g.restore();
    }

    // Bite Progress Ring / Comic Exclamation
    g.save();
    g.translate(curX, curY);
    if (showWaitingRing) {
      const prog = clamp(line.waitProgress, 0, 1);
      g.strokeStyle = 'rgba(255,255,255,0.48)';
      g.lineWidth = 3;
      g.beginPath(); g.ellipse(0, 7, 20, 7, 0, 0, TAU); g.stroke();
      g.strokeStyle = '#ff5fa8';
      g.lineWidth = 3.2;
      g.beginPath(); g.ellipse(0, 7, 20, 7, 0, -Math.PI * 0.5, -Math.PI * 0.5 + prog * TAU); g.stroke();
    } else if (line.phase === 'biting') {
      const pop = 1 + Math.sin(this.t * 28) * 0.14;
      g.scale(pop, pop);
      g.font = 'italic 900 28px "Avenir Next", "Segoe UI", sans-serif';
      g.textAlign = 'center';
      g.strokeStyle = INK; g.lineWidth = 5.5;
      g.strokeText('!', 0, -26);
      g.fillStyle = '#ff5fa8';
      g.fillText('!', 0, -26);
    }
    g.restore();
  }

  _drawDefaultLine(g, x0, y0, x1, y1, phase, setDef) {
    const ls = setDef?.lineStyle || { color: INK, glow: '#c2bdff', width: 2.2 };
    const sag = phase === 'biting' ? 4 : 24;
    const mx = (x0 + x1) * 0.5;
    const my = Math.max(y0, y1) * 0.5 + (y0 + y1) * 0.25 + sag;
    g.save();
    g.lineCap = 'round';
    g.strokeStyle = ls.glow;
    g.lineWidth = ls.width + 2.6;
    g.globalAlpha = 0.36;
    g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my, x1, y1); g.stroke();
    g.globalAlpha = 1;
    g.strokeStyle = ls.color;
    g.lineWidth = ls.width;
    g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my, x1, y1); g.stroke();
    g.restore();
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
    g.strokeStyle = INK; g.lineWidth = 1.8;
    g.beginPath(); g.arc(bx, by, 5.5, 0, TAU); g.fill(); g.stroke();
    g.restore();
  }

  _drawSpirits(g, dockX, dockY, tip, sc) {
    const sizeScale = clamp(this.W / 860, 0.76, 1.18);
    for (const ent of this.spiritCtrl.entities) {
      const { def, profile, t, actT, pokeT, slotIdx, spinAngle } = ent;
      const motion = profile.motion;
      let sx, sy, rot = 0;

      if (motion === 'hop') {
        sx = this.W * 0.42 + Math.sin(t * 1.45) * 44;
        sy = this.H * 0.78 - Math.abs(Math.sin(t * 4.4)) * 22;
        rot = Math.cos(t * 4.4) * 0.1;
      } else if (motion === 'patrol') {
        sx = dockX + 52 * sc + Math.sin(t * 1.8) * 28;
        sy = dockY - 12 * sc - Math.abs(Math.sin(t * 7.2)) * 4;
      } else if (motion === 'perch') {
        sx = tip.tipX;
        sy = tip.tipY - 14 + Math.sin(t * 5.2) * 3;
      } else if (motion === 'flutter') {
        sx = dockX - 46 * sc + Math.cos(t * 2.6) * 22;
        sy = dockY - 64 * sc + Math.sin(t * 4.6) * 11;
        rot = Math.sin(t * 4.6) * 0.12;
      } else if (motion === 'figure8') {
        sx = dockX + Math.sin(t * 1.8) * 54 * sc;
        sy = dockY - 72 * sc + Math.sin(t * 3.6) * 16;
        rot = Math.cos(t * 1.8) * 0.16;
      } else if (motion === 'glide_sky') {
        sx = this.W * 0.47 + Math.sin(t * 0.95 + slotIdx) * 58;
        sy = this.H * 0.24 + Math.cos(t * 1.9 + slotIdx) * 18;
        rot = Math.cos(t * 0.95 + slotIdx) * 0.08;
      } else if (motion === 'orbit_poly') {
        sx = this.W * 0.70 + Math.sin(t * 1.2 + slotIdx) * 38;
        sy = this.H * 0.26 + Math.cos(t * 2.4 + slotIdx) * 15;
        rot = t * 0.45;
      } else { // loom_rift (Giant cute-eldritch mini_cthulhu!)
        sx = this.W * 0.84 + Math.sin(t * 1.3) * 22;
        sy = this.H * 0.42 + Math.cos(t * 2.0) * 16;
        rot = Math.sin(t * 1.5) * 0.06;
      }

      // DRAMATICALLY distinct physical size per spirit (32px tiny chick -> 94px giant mascot!)
      const size = profile.basePx * sizeScale;
      ent.screenX = sx;
      ent.screenY = sy;
      ent.hitR = Math.max(24, size * 0.56);

      const isHover = this.hoveredSpirit?.id === ent.id;
      const pokeBounce = pokeT > 0 ? 1 + Math.sin((pokeT / 0.65) * Math.PI * 3) * 0.24 * (pokeT / 0.65) : 1;
      const actPulse = actT > 0 ? 1 + Math.sin(actT * 18) * 0.15 : 1;

      const img = imageBank.get(def.img);
      g.save();
      g.translate(sx, sy);

      // Soft cel shadow beneath dock/water grounded pets
      if (motion === 'hop' || motion === 'patrol') {
        g.fillStyle = 'rgba(29,26,74,0.2)';
        g.beginPath();
        g.ellipse(0, size * 0.46, size * 0.36, size * 0.12, 0, 0, TAU);
        g.fill();
      }

      // Cooldown progress arc + hover affordance ring
      const cdRatio = 1 - clamp(ent.cd / ent.maxCd, 0, 1);
      g.strokeStyle = isHover ? '#ffd84d' : def.color;
      g.lineWidth = isHover ? 3.2 : 2.2;
      g.globalAlpha = isHover ? 0.95 : 0.68;
      g.beginPath();
      g.arc(0, 0, size * 0.58, -Math.PI / 2, -Math.PI / 2 + cdRatio * TAU);
      g.stroke();
      g.globalAlpha = 1;

      g.save();
      g.rotate(rot + spinAngle);
      const sxSquash = pokeT > 0 ? 1 / Math.sqrt(pokeBounce) : 1;
      g.scale(sxSquash * actPulse * (isHover ? 1.08 : 1), pokeBounce * actPulse * (isHover ? 1.08 : 1));
      if (img) {
        g.drawImage(img, -size / 2, -size / 2, size, size);
      } else {
        g.fillStyle = def.color; g.strokeStyle = INK; g.lineWidth = 2.4;
        g.beginPath(); g.arc(0, 0, size * 0.38, 0, TAU); g.fill(); g.stroke();
      }
      g.restore();

      // Hover size label or poke quip bubble!
      const msg = (ent.quipT > 0 && ent.quip) ? ent.quip : (isHover ? `${def.name} · ${profile.sizeLabel} (点击互动)` : null);
      if (msg) {
        g.font = '800 11px "Segoe UI", system-ui, sans-serif';
        const tw = g.measureText(msg).width + 14;
        const bx = clamp(-tw / 2, -sx + 8, this.W - sx - tw - 8);
        const by = -size * 0.62 - 22;
        g.fillStyle = '#ffffff'; g.strokeStyle = INK; g.lineWidth = 2.0;
        g.beginPath(); g.roundRect(bx, by, tw, 22, 8); g.fill(); g.stroke();
        g.fillStyle = INK;
        g.fillText(msg, bx + 7, by + 15);
      }
      g.restore();
    }
  }

  _drawLeapers(g) {
    for (const l of this.leapers) {
      const k = l.t / l.dur;
      const arcU = Math.min(1, k * 1.42);
      const easeU = l.behavior === 'heavy' || l.behavior === 'breach' ? easeOutCubic(arcU) : arcU;
      let px = (l.x0 + (l.x1 - l.x0) * easeU) * this.W;
      let py = (l.y0 + (l.y1 - l.y0) * easeU) * this.H - Math.sin(arcU * Math.PI) * l.arcH;

      // Species-specific mid-air motion choreography!
      let rot = Math.sin(k * Math.PI * 2) * 0.14;
      let sx = 1;
      let sy = 1;
      if (l.behavior === 'flip') {
        rot = k * Math.PI * 4;
      } else if (l.behavior === 'spin') {
        rot = k * Math.PI * 6;
      } else if (l.behavior === 'puff') {
        const bloat = 1 + Math.sin(arcU * Math.PI) * 0.52;
        sx = bloat; sy = bloat;
      } else if (l.behavior === 'zap') {
        px += Math.sin(k * 90) * 5;
        py += Math.cos(k * 80) * 3;
      } else if (l.behavior === 'serpent') {
        px += Math.sin(k * 16) * 18;
        rot = Math.cos(k * 16) * 0.25;
      } else if (l.behavior === 'ufo_beam') {
        // Brief dramatic hover before zipping in!
        if (k > 0.25 && k < 0.65) py -= Math.sin(((k - 0.25) / 0.4) * Math.PI) * 28;
        rot = Math.sin(k * 18) * 0.08;
      } else if (l.behavior === 'blink') {
        if (k > 0.35 && k < 0.42) continue;
      }

      const popIn = easeOutBack(Math.min(1, k * 6.5));
      const shrinkOut = k > 0.78 ? 1 - (k - 0.78) / 0.22 : 1;
      const size = Math.max(12, l.displayPx * popIn * shrinkOut);
      l.px = px;
      l.py = py;

      const img = imageBank.get(l.imgSrc);
      g.save();
      g.translate(px, py);

      // Species behavior backdrop VFX (UFO tractor beam / Eldritch rift / Gravity ring!)
      if (l.behavior === 'ufo_beam' && k < 0.75) {
        const beamH = size * 1.15;
        const bg = g.createLinearGradient(0, 0, 0, beamH);
        bg.addColorStop(0, 'rgba(80, 255, 220, 0.55)');
        bg.addColorStop(1, 'rgba(80, 255, 220, 0)');
        g.fillStyle = bg;
        g.beginPath();
        g.moveTo(-size * 0.14, 0); g.lineTo(size * 0.14, 0);
        g.lineTo(size * 0.46, beamH); g.lineTo(-size * 0.46, beamH);
        g.closePath(); g.fill();
      } else if (l.behavior === 'eldritch') {
        g.save();
        g.strokeStyle = '#c94cff'; g.lineWidth = 3;
        g.fillStyle = 'rgba(28, 8, 52, 0.55)';
        g.beginPath(); g.ellipse(0, 0, size * 0.58, size * 0.38, -0.2 + k * 0.8, 0, TAU);
        g.fill(); g.stroke();
        g.restore();
      } else if (l.behavior === 'gravity') {
        g.save();
        g.rotate(this.t * 4);
        g.strokeStyle = '#ff9d42'; g.lineWidth = 3;
        g.beginPath(); g.ellipse(0, 0, size * 0.62, size * 0.24, 0.2, 0, TAU); g.stroke();
        g.restore();
      } else if (l.tier >= 3 || l.variantId !== 'normal' || l.gilded || l.isCrown) {
        const auraCol = l.variantId === 'sakuga' ? '#ff3377'
          : l.variantId === 'eldritch' ? '#b53dff'
          : l.variantId === 'glitch' ? '#00e5ff'
          : (l.gilded || l.variantId === 'shiny' || l.isCrown) ? '#ffd84d'
          : RARITY_META[l.rarity]?.color || '#ff5fa8';
        const rad = size * 0.66;
        const grad = g.createRadialGradient(0, 0, 4, 0, 0, rad);
        grad.addColorStop(0, auraCol);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        g.globalAlpha = 0.55;
        g.fillStyle = grad;
        g.beginPath(); g.arc(0, 0, rad, 0, TAU); g.fill();
        g.globalAlpha = 1;
      }

      g.rotate(rot);
      g.scale(sx, sy);

      if (img) {
        if (l.variantId === 'glitch') {
          g.save();
          g.globalAlpha = 0.52;
          g.drawImage(img, -size / 2 - 6, -size / 2, size, size);
          g.drawImage(img, -size / 2 + 6, -size / 2 + 2, size, size);
          g.restore();
        }
        g.drawImage(img, -size / 2, -size / 2, size, size);
        if (l.variantId === 'sakuga' || l.behavior === 'keyframe') {
          g.strokeStyle = '#ff3377'; g.lineWidth = 3;
          g.strokeRect(-size * 0.48, -size * 0.48, size * 0.96, size * 0.96);
          g.strokeStyle = '#00c8ff'; g.lineWidth = 1.6;
          g.strokeRect(-size * 0.52, -size * 0.52, size * 1.04, size * 1.04);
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
    const outerR = 72 * (1 - prog * 0.76);
    const targetR = 72 * (1 - ((q.sweetStart + q.sweetEnd) * 0.5 / q.duration) * 0.76);

    g.save();
    g.strokeStyle = INK; g.lineWidth = 8;
    g.beginPath(); g.arc(cx, cy, targetR, 0, TAU); g.stroke();
    g.strokeStyle = '#ffd84d'; g.lineWidth = 4.2;
    g.stroke();

    g.strokeStyle = '#ff3377'; g.lineWidth = 3.6;
    g.beginPath(); g.arc(cx, cy, outerR, 0, TAU); g.stroke();

    g.font = 'italic 900 14px "Avenir Next", "Segoe UI", sans-serif';
    g.textAlign = 'center';
    g.strokeStyle = INK; g.lineWidth = 4.2;
    g.strokeText('点击一闪!', cx, cy - targetR - 12);
    g.fillStyle = '#ffffff';
    g.fillText('点击一闪!', cx, cy - targetR - 12);
    g.restore();
  }

  _drawSpeechAndStatus(g, dockX, dockY, sc, rt) {
    if (this.koma.speech && this.koma.speechT > 0) {
      const text = this.koma.speech;
      g.save();
      g.font = '700 13px "Segoe UI", system-ui, sans-serif';
      const tw = Math.min(230, g.measureText(text).width + 22);
      const bx = clamp(dockX - tw * 0.35, 10, this.W - tw - 10);
      const by = Math.max(12, dockY - 134 * sc);
      g.fillStyle = '#ffffff'; g.strokeStyle = INK; g.lineWidth = 2.6;
      g.beginPath(); g.roundRect(bx, by, tw, 30, 12); g.fill(); g.stroke();
      g.fillStyle = INK;
      g.fillText(text, bx + 11, by + 20, tw - 16);
      g.restore();
    }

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
      g.fillStyle = 'rgba(255,255,255,0.94)'; g.strokeStyle = INK; g.lineWidth = 2.4;
      g.beginPath(); g.roundRect(x, 14, w, 30, 999); g.fill(); g.stroke();
      g.fillStyle = INK;
      g.fillText(msg, x + 13, 34);
      g.restore();
    }

    const chips = [];
    if (rt.feverActive) chips.push({ text: `🔥 FEVER ${rt.feverTimer.toFixed(1)}s`, bg: '#ff5fa8' });
    if (rt.chronoActive) chips.push({ text: `⏳ 时停加速 ${rt.chronoTimer.toFixed(1)}s`, bg: '#8a4fff' });
    if (rt.frenzyActive) chips.push({ text: `💎 宝箱狂潮 ${rt.frenzyTimer.toFixed(1)}s`, bg: '#f2a429' });
    if (rt.riftActive) chips.push({ text: `🌀 跨维裂隙 ${rt.riftTimer.toFixed(1)}s`, bg: '#7b2cff' });
    if (rt.overclockStacks > 0) chips.push({ text: `⚡ 超频 ×${rt.overclockStacks}`, bg: '#00a8e8' });
    for (const bid of (this.store.state.activeBaits || [])) {
      const qty = this.store.state.baits[bid] || 0;
      const b = BAIT_MAP[bid];
      if (qty > 0 && b) {
        const bg = bid === 'bait_giant' ? '#e58a1c' : bid === 'bait_chest' ? '#c99300' : bid === 'bait_mutant' ? '#8a4fff' : '#ff499e';
        chips.push({ text: `🪱 ${b.name} ×${qty}`, bg });
      }
    }

    if (chips.length) {
      let x = 14;
      g.save();
      g.font = '800 12px "Segoe UI", system-ui, sans-serif';
      for (const ch of chips) {
        const w = g.measureText(ch.text).width + 18;
        g.fillStyle = ch.bg; g.strokeStyle = INK; g.lineWidth = 2.2;
        g.beginPath(); g.roundRect(x, 14, w, 24, 999); g.fill(); g.stroke();
        g.fillStyle = '#ffffff';
        g.fillText(ch.text, x + 9, 30);
        x += w + 8;
      }
      g.restore();
    }
  }

  _drawPopups(g) {
    for (const p of this.popups) {
      const k = p.t / p.dur;
      const px = clamp(p.x * this.W, 90, this.W - 90);
      const py = p.y * this.H - easeOutCubic(k) * 58;
      const alpha = k > 0.72 ? (1 - k) / 0.28 : 1;
      g.save();
      g.globalAlpha = alpha;
      g.textAlign = 'center';
      g.font = p.big ? 'italic 900 17px "Segoe UI", sans-serif' : '800 14px "Segoe UI", sans-serif';
      g.strokeStyle = '#ffffff'; g.lineWidth = 4.6;
      g.strokeText(p.text, px, py);
      g.fillStyle = p.color;
      g.fillText(p.text, px, py);
      if (p.sub) {
        g.font = '800 13px "Segoe UI", sans-serif';
        g.strokeStyle = INK; g.lineWidth = 3.6;
        g.strokeText(p.sub, px, py + 17);
        g.fillStyle = '#ffe066';
        g.fillText(p.sub, px, py + 17);
      }
      g.restore();
    }
  }

  _drawFallbackManga4Panel(g) {
    const W = this.W, H = this.H;
    g.save();
    g.strokeStyle = INK; g.lineWidth = 10;
    g.beginPath(); g.moveTo(W * 0.5, 0); g.lineTo(W * 0.5, H); g.moveTo(0, H * 0.5); g.lineTo(W, H * 0.5); g.stroke();
    g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.stroke();
    const labels = ['FRAME 01 · 苇塘', 'FRAME 02 · 深海', 'FRAME 03 · 宇宙', 'FRAME 04 · 裂隙'];
    g.font = 'italic 900 14px "Avenir Next", sans-serif';
    for (let i = 0; i < 4; i++) {
      const qx = (i % 2) * W * 0.5 + 16;
      const qy = Math.floor(i / 2) * H * 0.5 + 24;
      g.fillStyle = '#ff3377'; g.strokeStyle = '#ffffff'; g.lineWidth = 4;
      g.strokeText(labels[i], qx, qy); g.fillText(labels[i], qx, qy);
    }
    g.restore();
  }
}
