// High-DPI Studio Sakuga Fishing Stage Canvas Renderer
// Integrates StageVFXEngine, all 6 tailored Spot Renderers, all 12 tailored Set Renderers,
// authentic Koma-Neko/Mecha with spring ears & hats, DRAMATIC fish & spirit physical size tiers,
// per-species leaping/struggle physics, and direct interactive clicking on Koma, spirits, catches & water!
// 100% stage-confined — ZERO global document.body overlays bleed over modals!

import { SPOT_MAP, RARITY_META, CHEST_MAP, BAIT_MAP } from '../data/spots.js';
import { FISH_BY_SPOT } from '../data/fish.js';
import { SET_MAP, gearAssetPath } from '../data/sets.js';
import { getFishVisualProfile, calcFishDisplayPx } from '../data/visualProfiles.js';
import { imageBank } from './imageBank.js';
import { KomaActor } from './komaActor.js';
import { StageVFXEngine, INK, TAU, clamp, easeOutCubic, easeOutBack, drawAnimeRipple, drawAnimeSlash, drawStarburst, drawSpeedLines, drawKanjiStamp } from './vfxEngine.js';
import { TransitionFX } from './transitionFX.js';
import { BaitFX } from './baitFX.js';
import { CatchFX } from './catchFX.js';
import { drawSetAuraOnKoma } from './setAuras.js';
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
    this.transitions = new TransitionFX();
    this.baitFx = new BaitFX();
    this.catchFx = new CatchFX();

    this.W = 960;
    this.H = 600;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.t = 0;
    this.pointer = null;
    this.hoveredSpirit = null;

    // Renderer caches (+ retry backoff so transient import failures don't lock null forever)
    this._spotCache = new Map();
    this._spotLoading = new Set();
    this._spotRetryAfter = new Map();
    this._setCache = new Map();
    this._setLoading = new Set();
    this._setRetryAfter = new Map();
    this._warnedErrors = new Set();
    this._lastCtx = null;
    this._sceneTf = null;
    this._prevSetTiers = new Map();
    this._popupLaneIdx = 0;
    this._lastPopupTs = 0;

    // Animated stage entities
    this.leapers = [];
    this.popups = [];
    this.waterRipples = [];
    this.cannonRecoil = 0;

    // Snapshot initial set tiers so initial load doesn't falsely spam unlock banners
    const initCounts = store.stats?.setCounts || {};
    for (const [sid, cnt] of Object.entries(initCounts)) {
      this._prevSetTiers.set(sid, cnt >= 7 ? 7 : cnt >= 4 ? 4 : cnt >= 2 ? 2 : 0);
    }

    // Track canvas size via ResizeObserver instead of forcing layout getBoundingClientRect() every frame!
    this._needsResize = true;
    this._onWinResize = () => { this._needsResize = true; };
    window.addEventListener('resize', this._onWinResize, { passive: true });
    if (typeof ResizeObserver === 'function') {
      this._resizeObserver = new ResizeObserver(() => { this._needsResize = true; });
      this._resizeObserver.observe(this.canvas);
    } else {
      this._resizeObserver = null;
    }

    // Kick off initial spot renderer + fish sprite preload so first catch is NEVER invisible
    const initSpot = store.state.currentSpotId || 'spot1';
    this._ensureSpotRenderer(initSpot);
    this.preloadSpotAssets(initSpot);

    this._bindStoreEvents();
    this._bindPointerEvents();
  }

  destroy() {
    this._resizeObserver?.disconnect?.();
    this._resizeObserver = null;
    window.removeEventListener('resize', this._onWinResize);
  }

  resetTransients() {
    this.leapers = [];
    this.popups = [];
    this.waterRipples = [];
    this.vfx.clear();
    this.baitFx.tosses = [];
    this.baitFx.surges = [];
    this.catchFx.portals = [];
    this.catchFx.tethers = [];
    this.catchFx.stickers = [];
    this.cannonRecoil = 0;
    for (const r of this._spotCache.values()) {
      try { r?.reset?.(); } catch { /* ignore */ }
    }
    for (const r of this._setCache.values()) {
      try { r?.reset?.(); } catch { /* ignore */ }
    }
  }

  preloadSpotAssets(spotId) {
    const spot = SPOT_MAP[spotId];
    if (spot?.scene) imageBank.preload([spot.scene]);
    const list = FISH_BY_SPOT[spotId] || [];
    imageBank.preload(list.map((f) => f.img));
  }

  switchSpotWithTransition(toSpotId, onAfterSwap) {
    const spot = SPOT_MAP[toSpotId];
    if (!spot) return;
    if (this.store.state.currentSpotId === toSpotId && !this.transitions.isWiping) return;
    // Allow immediate retry of any previously failed renderer on explicit switch
    this._spotRetryAfter.delete(toSpotId);
    this._ensureSpotRenderer(toSpotId);
    this.preloadSpotAssets(toSpotId);
    sfxAudio.spotTransition(spot.index);
    this.transitions.startSpotSwitch(toSpotId, spot, () => {
      this.store.state.currentSpotId = toSpotId;
      this.resetTransients();
      this.store.touch('spot-change', true);
      this.koma.say(`抵达【${spot.name}】！准备甩竿喵~ ★`, 2.6, 2);
      onAfterSwap?.();
    });
  }

  triggerCharTransform(newChar) {
    const spot = SPOT_MAP[this.store.state.currentSpotId] || SPOT_MAP.spot1;
    const sc = clamp(this.W / 760, 0.78, 1.26);
    const dockX = this.W * spot.dockX;
    const dockY = this.H * spot.dockY;
    this.koma.sqY.x = 0.72;
    this.koma.sqY.v = 4.2;
    this.transitions.triggerCharTransform(newChar, dockX, dockY, sc);
    sfxAudio.transform(newChar);
  }

  triggerDepthTransition(depth, delta) {
    this.transitions.triggerDepthDive(depth, delta);
    sfxAudio.spotTransition(delta > 0 ? 6 : 3);
  }

  _checkSetTierUps() {
    const counts = this.store.stats?.setCounts || {};
    for (const [sid, def] of Object.entries(SET_MAP)) {
      const cnt = counts[sid] || 0;
      const tier = cnt >= 7 ? 7 : cnt >= 4 ? 4 : cnt >= 2 ? 2 : 0;
      const prev = this._prevSetTiers.get(sid) || 0;
      if (tier > prev && tier >= 2) {
        const spot = SPOT_MAP[this.store.state.currentSpotId] || SPOT_MAP.spot1;
        const dockX = this.W * spot.dockX;
        const dockY = this.H * spot.dockY;
        const sc = clamp(this.W / 760, 0.78, 1.26);
        this.transitions.pushBanner({
          title: `${def.name} ${tier}/7 · ${def.bonuses[tier].title}!`,
          sub: tier === 7 ? '终极套装质变觉醒!!' : tier === 4 ? '核心可视质变已激活!' : '套装共鸣已开启!',
          color: def.color,
          accent: tier === 7 ? '#ffd84d' : '#ffffff',
          bg: '#1d1a4a',
          dur: tier === 7 ? 2.1 : 1.7,
        });
        this.vfx.spawnImpactBurst(dockX, dockY - 38 * sc, {
          scale: tier === 7 ? 1.2 : 0.85,
          color: '#ffffff',
          shade: def.lineStyle.glow || def.color,
          accent: def.color,
          shards: tier === 7 ? 12 : 7,
          rings: tier === 7 ? 2 : 1,
          shake: tier === 7 ? 6 : 3,
          kanji: tier === 7 ? 'don' : null,
          kanjiOffsetX: 70,
          kanjiOffsetY: -62,
          kanjiScale: 0.62,
        });
        sfxAudio.setTierUp();
      }
      this._prevSetTiers.set(sid, tier);
    }
  }

  _ensureSpotRenderer(spotId) {
    if (this._spotCache.has(spotId) || this._spotLoading.has(spotId) || !SPOT_LOADERS[spotId]) return;
    const retryAt = this._spotRetryAfter.get(spotId) || 0;
    if (performance.now() < retryAt) return;
    this._spotLoading.add(spotId);
    SPOT_LOADERS[spotId]()
      .then((mod) => {
        const factory = mod.createSpotRenderer || mod.default;
        if (typeof factory === 'function') {
          this._spotCache.set(spotId, factory());
          this._spotRetryAfter.delete(spotId);
        }
      })
      .catch((err) => {
        console.warn(`[StageCanvas] Spot renderer ${spotId} unavailable (will retry):`, err?.message || err);
        this._spotRetryAfter.set(spotId, performance.now() + 5000);
      })
      .finally(() => this._spotLoading.delete(spotId));
  }

  _ensureSetRenderer(setId) {
    if (!setId || this._setCache.has(setId) || this._setLoading.has(setId) || !SET_LOADERS[setId]) return;
    const retryAt = this._setRetryAfter.get(setId) || 0;
    if (performance.now() < retryAt) return;
    this._setLoading.add(setId);
    SET_LOADERS[setId]()
      .then((mod) => {
        const factory = mod.createSetRenderer || mod.default;
        if (typeof factory === 'function') {
          this._setCache.set(setId, factory());
          this._setRetryAfter.delete(setId);
        }
      })
      .catch((err) => {
        console.warn(`[StageCanvas] Set renderer ${setId} unavailable (will retry):`, err?.message || err);
        this._setRetryAfter.set(setId, performance.now() + 5000);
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
    // Also preload equipped line/bobber/rod set if it has 1 piece (subtle style continuity)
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
      helpers: this.loop.helpers,
      bobberSetId: this.store.state.equipped?.bobber?.setId || null,
      sceneTf: this._sceneTf,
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

  _pushPopup(opts) {
    const baseX = clamp(opts.x ?? 0.62, 0.24, 0.86);
    const minY = this.H < 440 ? 0.24 : 0.19;
    let baseY = clamp(opts.y ?? 0.62, minY, 0.82);
    // Real vertical collision separation against active nearby popups so multi-catches stay crisp!
    for (let pass = 0; pass < 4; pass++) {
      let collided = false;
      for (const prev of this.popups) {
        if (prev.t > prev.dur * 0.72) continue;
        const pyNow = prev.y - easeOutCubic(prev.t / prev.dur) * 0.085;
        if (Math.abs(prev.x - baseX) < 0.16 && Math.abs(pyNow - baseY) < 0.082) {
          baseY = pyNow - 0.088;
          collided = true;
        }
      }
      if (!collided) break;
    }
    if (this.popups.length >= 20) this.popups.shift();
    this.popups.push({
      ...opts,
      x: baseX,
      y: clamp(baseY, minY, 0.84),
      t: 0,
    });
  }

  _bindStoreEvents() {
    this.store.on('change', ({ reason } = {}) => {
      if (['equip', 'auto-equip', 'unequip', 'dev-set', 'import', 'reset'].includes(reason)) {
        if (reason === 'reset') {
          this._prevSetTiers.clear();
        } else {
          this._checkSetTierUps();
        }
      }
      if (reason === 'spot-change') {
        this.preloadSpotAssets(this.store.state.currentSpotId);
      }
    });

    this.store.on('catch', (res) => {
      const {
        catchObj, value, isNewSpecies, isNewCrown, isNewVariant,
        perfectFlash, quantumSplit, upgraded, leaped, forcedCrown,
        sakugaKeyframed, eldritchMutated, xNorm, yNorm, chestDroppedId, eggDropped,
      } = res;
      const sp = catchObj.species;
      const tier = sp.tier || 1;
      const prof = getFishVisualProfile(sp);
      const px = xNorm * this.W;
      const py = yNorm * this.H;

      // Dramatic true-scale display size factoring both width & height with soft titan differentiation
      const displayPx = calcFishDisplayPx(sp, catchObj.weight, catchObj.isCrown, this.W, this.H);

      // Launch leaping catch with species-specific struggle behavior & physics!
      if (this.leapers.length >= 32) this.leapers.shift();
      const leaperObj = {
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
        crossDim: !!catchObj.crossDim,
        quantumSplit: !!quantumSplit,
        isCrown: catchObj.isCrown,
        tier,
        name: sp.name,
        slapped: false,
        value,
        px,
        py,
        lineSlot: res.lineSlot ?? null,
      };
      this.leapers.push(leaperObj);

      // Track recent twin parent for live Quantum Split energy tether
      const prevLeaper = this.leapers.length >= 2 ? this.leapers[this.leapers.length - 2] : null;
      this.catchFx.onCatchEvent(
        { ...res, _parentLeaper: quantumSplit && prevLeaper && prevLeaper.t < 0.25 ? prevLeaper : null },
        this.W, this.H, leaperObj
      );

      // Active Bait catch reinforcement bursts (uses snapshot so depleted last charge still flashes!)
      const activeBaits = this.baitFx.getActiveBaits(this.store.state, this.store.stats, catchObj.activeBaitsUsed);
      if (activeBaits.length) {
        this.baitFx.onCatch(px, py, activeBaits, this.vfx);
      }

      // Manga coin & title popup with smart lane spacing
      const sizeTag = ['large', 'colossal', 'titan'].includes(prof.sizeTier) ? `[${prof.label}] ` : '';
      const badge = `${catchObj.variant.badge}${catchObj.isCrown ? '👑' : ''}${catchObj.crossDim ? '🌀' : ''}${isNewSpecies ? 'NEW! ' : ''}${sizeTag}`;
      this._pushPopup({
        x: xNorm,
        y: yNorm - 0.14,
        text: `${badge}${sp.name}`,
        sub: `+${fmtNum(value)} 🪙${chestDroppedId ? ' +📦' : ''}${eggDropped ? ' +🥚' : ''}`,
        color: RARITY_META[sp.rarity]?.color || INK,
        big: tier >= 3 || isNewSpecies || perfectFlash || prof.sizeTier === 'colossal' || prof.sizeTier === 'titan',
        dur: tier >= 3 || prof.sizeTier === 'titan' ? 2.2 : 1.55,
      });

      // Koma reacts verbally & physically proportional to catch size with priority guarding!
      if (prof.sizeTier === 'titan' || prof.sizeTier === 'colossal') {
        this.koma.sqY.x = 0.72;
        this.koma.rodBend.x = Math.max(this.koma.rodBend.x, prof.rodPull);
        this.koma.say(sp.quip || `好巨大的${sp.name}！！ドン!!`, 3.1, 3);
        this.koma.setMood('starry', 2.4);
      } else if (tier >= 3 || isNewSpecies || isNewCrown || isNewVariant || catchObj.variant.id !== 'normal') {
        this.koma.say(sp.quip || `${sp.name}到手！★`, 2.4, 2);
        this.koma.setMood(tier >= 4 ? 'starry' : 'happy', 1.9);
      }

      // Studio anime VFX strictly inside StageVFXEngine + spot tailored palette & splash hook!
      const spotId = this.store.state.currentSpotId;
      const spotRenderer = this._spotCache.get(spotId);
      const pal = spotRenderer?.splashPalette || {};
      if (spotRenderer && typeof spotRenderer.onCatch === 'function') {
        try { spotRenderer.onCatch(catchObj, px, py, this.vfx); } catch (err) { /* ignore */ }
      }
      if (spotRenderer && typeof spotRenderer.onSplash === 'function') {
        try { spotRenderer.onSplash(px, py, tier, this.vfx); } catch (err) { /* ignore */ }
      }

      this.vfx.spawnWaterSplash(px, py, {
        scale: prof.splash,
        tier,
        color: pal.color || (SPOT_MAP[spotId]?.theme?.accent === '#ff3878' ? '#c978ff' : '#72e6ff'),
        foamColor: pal.foamColor || '#ffffff',
        droplets: Math.min(20, Math.round(6 + prof.splash * 5)),
        mist: prof.splash >= 0.78,
      });

      // Offset calligraphy to upper-right so the fish hero silhouette shines crystal clear!
      const sideSign = xNorm > 0.68 ? -1 : 1;
      if (catchObj.isCrown || prof.sizeTier === 'colossal' || prof.sizeTier === 'titan') {
        this.vfx.spawnImpactBurst(px, py - 12, {
          scale: prof.sizeTier === 'titan' ? 1.25 : prof.sizeTier === 'colossal' ? 1.05 : 0.85,
          color: '#ffffff',
          shade: '#c2bdff',
          accent: RARITY_META[sp.rarity]?.color || '#ff5fa8',
          shards: prof.sizeTier === 'titan' ? 14 : 9,
          rings: 2,
          kanji: prof.sizeTier === 'titan' ? 'don' : (tier >= 3 ? 'pon' : null),
          kanjiOffsetX: sideSign * clamp(displayPx * 0.62, 68, 130),
          kanjiOffsetY: -66,
          kanjiScale: prof.sizeTier === 'titan' ? 0.72 : 0.66,
          shake: prof.shake,
          impactFrame: prof.sizeTier === 'titan' ? { duration: 0.12, style: 'noir', hitStop: 0.05 } : (tier >= 4 ? 'noir' : null),
        });
      } else if (tier >= 3) {
        this.vfx.spawnSlash(px, py - 22, {
          radius: 56, angle: -0.5, sweep: 2.3,
          coreColor: '#ffffff', midColor: RARITY_META[sp.rarity]?.color || '#ff5fa8',
        });
        this.vfx.spawnKira(px, py - 24, { count: 4, radius: 11, color: '#fff8d1', accent: RARITY_META[sp.rarity]?.color || '#ff5fa8' });
      } else if (tier >= 2 || catchObj.variant.id !== 'normal' || upgraded || leaped) {
        this.vfx.spawnKira(px, py - 24, { count: 3 + tier, radius: 9 + tier * 2, color: '#fff8d1', accent: RARITY_META[sp.rarity]?.color || '#ff5fa8' });
      }
      if (prof.shake > 0 && prof.sizeTier !== 'titan' && prof.sizeTier !== 'colossal') {
        this.vfx.addCameraShake(prof.shake);
      }

      this._dispatchSetEvent('catch', {
        catchObj, xNorm, yNorm, tier, px, py, prof, source: res.source,
        leaped: !!leaped,
        quantumSplit: !!quantumSplit,
        upgraded: !!upgraded,
        forcedCrown: !!forcedCrown,
        sakugaKeyframed: !!sakugaKeyframed,
        eldritchMutated: !!eldritchMutated,
      });
    });

    this.store.on('stage-fx', (ev) => {
      const spot = SPOT_MAP[this.store.state.currentSpotId] || SPOT_MAP.spot1;
      const spotRenderer = this._spotCache.get(spot.id);
      const pal = spotRenderer?.splashPalette || {};
      const dockX = this.W * spot.dockX;
      const dockY = this.H * spot.dockY;
      const actorScale = clamp(this.W / 760, 0.78, 1.26);
      const activeBaits = this.baitFx.getActiveBaits(this.store.state, this.store.stats, ev.catchObj?.activeBaitsUsed);

      switch (ev.type) {
        case 'cast':
          this.koma.sqY.x = 1.18;
          this.vfx.spawnParticles(dockX + 34 * actorScale, dockY - 38 * actorScale, {
            count: 6, kind: 'spark', color: '#ffffff', accent: '#c2bdff',
            speed: 140, spread: 0.7, dir: -0.35, grav: 120, size: 3.4, life: 0.35,
          });
          this._dispatchSetEvent('cast', ev);
          break;
        case 'bobber-land': {
          const lx = ev.xNorm * this.W;
          const ly = ev.yNorm * this.H;
          if (spotRenderer && typeof spotRenderer.onSplash === 'function') {
            try { spotRenderer.onSplash(lx, ly, 1, this.vfx); } catch (err) { /* ignore */ }
          } else {
            if (this.waterRipples.length >= 24) this.waterRipples.shift();
            this.waterRipples.push({ x: ev.xNorm, y: ev.yNorm, t: 0, dur: 0.9, col: pal.color || '#ffffff', maxR: 40 });
          }
          this.vfx.spawnWaterSplash(lx, ly, {
            scale: 0.52, tier: 1, droplets: 5, mist: false,
            color: pal.color || '#72e6ff', foamColor: pal.foamColor || '#ffffff',
          });
          if (activeBaits.length) this.baitFx.onBobberLand(lx, ly, activeBaits, this.vfx);
          this._dispatchSetEvent('bobber-land', ev);
          break;
        }
        case 'bite': {
          const px = ev.line.xNorm * this.W;
          const py = ev.line.yNorm * this.H;
          const prof = getFishVisualProfile(ev.catchObj?.species);
          if (this.waterRipples.length >= 24) this.waterRipples.shift();
          this.waterRipples.push({ x: ev.line.xNorm, y: ev.line.yNorm, t: 0, dur: 0.85, col: '#ff5fa8', maxR: 48 + prof.splash * 18 });
          this.koma.rodBend.x = Math.max(this.koma.rodBend.x, prof.rodPull);
          if (activeBaits.length) this.baitFx.onBite(px, py, activeBaits, this.vfx);
          if (prof.sizeTier === 'titan' || prof.sizeTier === 'colossal' || ev.catchObj?.species?.tier >= 3) {
            this.vfx.addCameraShake(Math.max(4, prof.shake * 0.4));
            this.vfx.spawnKanji('gogo', clamp(px + 48, 64, this.W - 64), clamp(py - 58, 48, this.H - 48), { scale: 0.66, fill: '#1d1a4a', fillEnd: '#ff5fa8' });
          }
          this._dispatchSetEvent('bite', ev);
          break;
        }
        case 'impact-flash':
          this.vfx.spawnImpactBurst(this.W * 0.55, this.H * 0.48, {
            scale: 1.3, color: '#ffffff', shade: '#c2bdff', accent: '#ff3377',
            shards: 14, rings: 2, kanji: 'don', kanjiOffsetX: 60, kanjiOffsetY: -60, kanjiScale: 0.72, shake: 11,
            impactFrame: { duration: 0.13, style: 'noir', hitStop: 0.045 },
          });
          break;
        case 'fever-start':
          this.koma.setMood('starry', 3.0);
          this.koma.say('FEVER 狂热爆发!! ★', 2.4, 3);
          this.transitions.pushBanner({
            title: 'FEVER TIME!! 狂热爆发',
            sub: '垂钓速度 ×1.65 · 渔获售价 ×1.35',
            color: '#ff3377',
            accent: '#ffd84d',
            bg: '#2b124c',
            dur: 1.65,
          });
          this.vfx.spawnImpactBurst(dockX, dockY - 34 * actorScale, {
            scale: 1.25, color: '#fff8d6', shade: '#ffafd2', accent: '#ff5fa8',
            shards: 12, rings: 2, kanji: 'don', kanjiOffsetX: 74, kanjiOffsetY: -62, kanjiScale: 0.64, shake: 9,
            impactFrame: { duration: 0.1, style: 'gold', hitStop: 0.03 },
          });
          break;
        case 'fever-end':
          this.koma.say('呼~ 狂热结束，继续悠闲垂钓喵♪', 1.8, 1);
          this.vfx.spawnParticles(dockX, dockY - 26 * actorScale, {
            count: 7, kind: 'spark', color: '#ffd84d', accent: '#c2bdff',
            speed: 95, spread: TAU, grav: -35, size: 3.6, life: 0.55,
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
        case 'spirit-gild': {
          const tx = (this.loop.lines[0]?.xNorm || 0.62) * this.W;
          const ty = (this.loop.lines[0]?.yNorm || 0.72) * this.H;
          this.vfx.spawnRipple(tx, ty, { rx: 72, ry: 25, dur: 0.95, color: '#ffe57f', accent: '#f2a429', lw: 3.0, doubleRing: true });
          this.vfx.spawnKira(tx, ty - 18, { count: 6, radius: 12, color: '#fff9d6', accent: '#f2a429', spread: 48 });
          this.vfx.spawnParticles(tx, ty - 6, { count: 8, kind: 'coin', color: '#ffd84d', accent: '#fff4b8', speed: 150, spread: 1.6, dir: -Math.PI * 0.5, grav: 240, size: 5, life: 0.72 });
          break;
        }
        case 'spirit-chrono':
          this.vfx.spawnRipple(this.W * 0.56, this.H * 0.27, { rx: 160, ry: 160, dur: 0.9, color: '#ffd84d', accent: '#b28cff', lw: 3.2 });
          this.vfx.spawnKira(this.W * 0.56, this.H * 0.27, { count: 6, radius: 13, color: '#fff9d6', accent: '#8a4fff', spread: 68 });
          break;
        case 'spirit-quantum': {
          const tx = (this.loop.lines[0]?.xNorm || 0.62) * this.W;
          const ty = (this.loop.lines[0]?.yNorm || 0.72) * this.H;
          this.vfx.spawnRipple(tx, ty, { rx: 86, ry: 30, dur: 0.85, color: '#00e5ff', accent: '#ff5fa8', lw: 2.8, doubleRing: true });
          this.vfx.spawnParticles(tx, ty - 10, { count: 10, kind: 'shard', color: '#00e5ff', accent: '#ff5fa8', speed: 170, spread: TAU, grav: 80, size: 4.5, life: 0.55 });
          break;
        }
        case 'spirit-volt-dive': {
          const tx = (this.loop.lines[0]?.xNorm || 0.62) * this.W;
          const ty = (this.loop.lines[0]?.yNorm || 0.72) * this.H;
          this.vfx.spawnLightning(ev.x || tx, ev.y || 20, tx, ty, { color: '#ffd84d', coreColor: '#ffffff', branches: 3, width: 3.8, dur: 0.46, splashAtEnd: true });
          break;
        }
        case 'spirit-bottle':
          this._pushPopup({
            x: 0.28, y: 0.42,
            text: `发条雀采集 +${ev.dustGain} 粉尘`,
            sub: `+${fmtNum(ev.coinGain)} 🪙`,
            color: '#d49d43', big: false, dur: 1.6,
          });
          break;
        case 'spirit-cthulhu-steal':
          this.vfx.spawnSmokePuff(this.W * 0.82, this.H * 0.44, { count: 5, size: 16, fill: '#4c1b7a', shade: '#1d1a4a', rim: '#ff5fa8', life: 0.85 });
          break;
        case 'spot-unlock': {
          const sp = SPOT_MAP[ev.spotId];
          this.transitions.pushBanner({
            title: `新钓点解锁 · ${sp?.name || '神秘水域'}!`,
            sub: '额外获得 2 点天赋星辰!',
            color: '#ffd84d',
            accent: '#ff5fa8',
            bg: '#1d1a4a',
            dur: 2.1,
          });
          this.vfx.spawnImpactBurst(this.W * 0.5, this.H * 0.45, { scale: 1.3, color: '#ffffff', accent: '#ffd84d', shards: 16, rings: 3, kanji: 'don', kanjiOffsetX: 80, kanjiOffsetY: -60, kanjiScale: 0.68, shake: 8 });
          break;
        }
        case 'chest-frenzy':
          this.transitions.pushBanner({
            title: '宝箱狂潮开启 · 12s!',
            sub: '水面浮满宝箱 · 爆率飙升至 25%!',
            color: '#f2a429',
            accent: '#fff5a8',
            bg: '#3d2200',
            dur: 1.85,
          });
          this.vfx.spawnParticles(this.W * 0.6, this.H * 0.55, { count: 16, kind: 'coin', color: '#ffd84d', accent: '#ff5fa8', speed: 240, spread: TAU, grav: 260, size: 5.5, life: 0.85 });
          break;
        case 'dim-rift-open':
          sfxAudio.riftOpen();
          this.transitions.pushBanner({
            title: '跨维时空裂隙开启!',
            sub: '有概率跨级偷钓更高维度奇物!',
            color: '#c94cff',
            accent: '#8ef8ff',
            bg: '#1a0636',
            dur: 1.85,
          });
          this.vfx.spawnImpactBurst(this.W * 0.72, this.H * 0.44, { scale: 1.05, color: '#ffffff', shade: '#b53dff', accent: '#ff5fa8', shards: 12, rings: 2, shake: 5 });
          break;
        case 'chain-hook': {
          sfxAudio.chainHook();
          const cx = ev.xNorm ?? 0.62;
          const cy = ev.yNorm ?? 0.72;
          const recentLeapers = this.leapers.slice(-Math.max(2, ev.count || 3));
          this.catchFx.spawnChainHookTether(cx, cy, ev.count || 3, this.W, this.H, recentLeapers);
          this.vfx.spawnKanji('pon', clamp(cx * this.W + 54, 64, this.W - 64), clamp(cy * this.H - 72, 48, this.H - 48), { scale: 0.64, fill: '#ff5fa8', fillEnd: '#ffd84d' });
          break;
        }
        case 'talent-unlock':
          this.vfx.spawnKira(dockX, dockY - 46 * actorScale, { count: ev.keystone ? 8 : 4, radius: ev.keystone ? 14 : 10, color: '#fff7c2', accent: '#8a4fff', spread: 64 });
          if (ev.keystone) this.vfx.spawnKanji('don', clamp(dockX + 68, 64, this.W - 64), clamp(dockY - 76 * actorScale, 48, this.H - 48), { scale: 0.72, fill: '#1d1a4a', fillEnd: '#8a4fff' });
          break;
        case 'bait-change': {
          const activeLine = this.loop.lines.find((l) => l.phase === 'waiting' || l.phase === 'biting') || this.loop.lines[0];
          const toX = (activeLine && activeLine.phase !== 'idle' ? activeLine.xNorm : 0.60) * this.W;
          const toY = (activeLine && activeLine.phase !== 'idle' ? activeLine.yNorm : 0.72) * this.H;
          const fromX = dockX + 26 * actorScale;
          const fromY = dockY - 34 * actorScale;
          this.baitFx.spawnEquipToss(ev.baitId, fromX, fromY, toX, toY, !!ev.mounted);
          sfxAudio.baitEquip(ev.baitId);
          if (ev.mounted) {
            this.koma.say(`已换上【${BAIT_MAP[ev.baitId]?.name || '新鱼饵'}】喵！♪`, 2.0, 2);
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
          this._checkSetTierUps();
          break;
        }
        default:
          // SINGLE clean dispatch to active set renderers
          this._dispatchSetEvent(ev.type, ev);
          break;
      }
    });
  }

  _hitTestLeaper(px, py) {
    for (let i = this.leapers.length - 1; i >= 0; i--) {
      const l = this.leapers[i];
      if (l.slapped || l.t < 0.08) continue;
      // Cap hit radius so giant Titans don't swallow clicks intended for Koma or spirits!
      const hitR = clamp(l.displayPx * 0.36, 24, 68);
      if (Math.hypot(px - l.px, py - l.py) <= hitR) return l;
    }
    return null;
  }

  _bindPointerEvents() {
    this.canvas.addEventListener('pointermove', (e) => {
      const r = this.canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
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
      if (!r.width || !r.height) return;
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

  resize(force = false) {
    if (!force && !this._needsResize) return;
    this._needsResize = false;
    const r = this.canvas.getBoundingClientRect();
    if (!r.width || !r.height) {
      this._needsResize = true;
      return;
    }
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

  _updateSceneTf(spot) {
    const img = imageBank.get(spot.scene);
    const iw = img?.naturalWidth || 1280;
    const ih = img?.naturalHeight || 853;
    const sc = Math.max(this.W / iw, this.H / ih);
    const dw = iw * sc;
    const dh = ih * sc;
    this._sceneTf = {
      iw, ih, dw, dh, scale: sc,
      ox: (this.W - dw) * 0.5,
      oy: (this.H - dh) * 0.5,
    };
    return img;
  }

  stepAndDraw(rawDt) {
    this.resize(false);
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
    const activeBaits = this.baitFx.getActiveBaits(state, stats);
    this._updateSceneTf(spot);

    // Compute dynamic rod pull based on active biting catch size!
    let extraBend = 0;
    const line0 = this.loop.lines[0];
    if (line0?.phase === 'biting' && line0.pendingCatch) {
      extraBend = getFishVisualProfile(line0.pendingCatch.species).rodPull - 0.85;
    }
    this.koma.step(simDt, line0?.phase || 'idle', rt.feverActive, this.pointer, rt.overclockStacks);
    if (extraBend > 0 && line0?.phase === 'biting') this.koma.rodBend.to += extraBend * 0.45;

    // Seed _lastMainTip before drawBack so set renderers don't lag 1 frame on spot swap
    if (!this._lastMainTip) {
      this._lastMainTip = {
        x: dockX + 68 * actorScale,
        y: dockY - 58 * actorScale,
        tipX: dockX + 68 * actorScale,
        tipY: dockY - 58 * actorScale,
      };
    }

    // Update Spot Renderer (with full live gameplay context!)
    const spotRenderer = this._spotCache.get(spot.id);
    const spotCtx = {
      W: this.W, H: this.H, t: this.t, dockX, dockY, waterY: this.H * spot.waterY,
      actorScale, lines: this.loop.lines, bobbers: this.loop.lines,
      activeBaits, feverActive: !!rt.feverActive,
      depth: state.endlessDepth || 0, sceneTf: this._sceneTf,
      pointer: this.pointer, rt, stats, vfx: this.vfx,
    };
    if (spotRenderer && typeof spotRenderer.update === 'function') {
      try { spotRenderer.update(simDt, spotCtx); } catch (err) { this._warnOnce(`spot:${spot.id}:upd`, err); }
    }

    // Update Active Set Renderers
    for (const sid of activeSetIds) {
      const sr = this._setCache.get(sid);
      if (sr && typeof sr.update === 'function') {
        try { sr.update(simDt, this._buildSetCtx(sid, stats)); } catch (err) { this._warnOnce(`set:${sid}:upd`, err); }
      }
    }

    // Update VFX Directors & animated entities
    this.transitions.update(rawDt);
    this.baitFx.update(simDt, this.vfx);
    this.catchFx.update(simDt);

    for (const l of this.leapers) {
      l.t += simDt;
      if (l.t >= l.dur && !l._landed && !l.slapped) {
        l._landed = true;
        this.koma.bounceCreel();
        const creelX = dockX - 46 * actorScale;
        const creelY = dockY - 18 * actorScale;
        this.vfx.spawnParticles(creelX, creelY, {
          count: l.tier >= 3 ? 6 : 3,
          kind: l.tier >= 3 ? 'coin' : 'spark',
          color: '#ffd84d', accent: '#ffffff',
          speed: 110, spread: 1.3, dir: -Math.PI * 0.5, grav: 240, size: 4.0, life: 0.45,
        });
      }
    }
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

    // 2. Spot Living Environment Back Layer (isolated save/restore prevents state leaks!)
    if (spotRenderer && typeof spotRenderer.drawBack === 'function') {
      g.save();
      try { spotRenderer.drawBack(g, this.W, this.H, spotCtx); } catch (err) { this._warnOnce(`spot:${spot.id}:back`, err); }
      finally { g.restore(); }
    } else {
      this._drawFallbackWater(g, spot);
    }

    // 3. Active Bait water auras + dual-bait synergy + Concentric ripples + approaching fish silhouettes!
    this._drawBaitAndRipples(g, spot, rt, activeBaits);
    for (const line of this.loop.lines) {
      this.catchFx.drawApproachShadow(g, line, this.W, this.H);
    }

    // 4. StageVFXEngine Back Layer (anime ripples & glow flares)
    this.vfx.drawBack(g, this.W, this.H);

    // 5. Active Set Back Layers
    for (const sid of activeSetIds) {
      const sr = this._setCache.get(sid);
      if (sr && typeof sr.drawBack === 'function') {
        g.save();
        try { sr.drawBack(g, this.W, this.H, this._buildSetCtx(sid, stats)); } catch (err) { this._warnOnce(`set:${sid}:back`, err); }
        finally { g.restore(); }
      }
    }

    // 6. World Chrono Clock & Cross-Dimensional Rift + Open catch portals
    this._drawWorldOverlays(g, rt);
    this.catchFx.drawPortals(g);

    // 7. Dock Props, Ambient Set Aura on Koma & Actors (Cannon, Helpers, Main Koma)
    if (stats.visualTags.has('dock_cannon') && !this._setCache.get('set03_pirate')) {
      this._drawDockCannon(g, dockX + 46 * actorScale, dockY + 2 * actorScale, actorScale);
    }
    const domSetId = stats.dominantSetId || activeSetIds[0];
    if (domSetId && (stats.setCounts?.[domSetId] || 0) >= 2) {
      drawSetAuraOnKoma(g, domSetId, stats.setCounts[domSetId], dockX, dockY, actorScale, this.t);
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

    const set05Loaded = activeSetIds.includes('set05_sub') && !!this._setCache.get('set05_sub');
    const mainTip = this.koma.draw(g, dockX, dockY, actorScale, {
      character: state.character,
      equipped: state.equipped,
      stats,
      fishingPhase: line0?.phase || 'idle',
      feverActive: rt.feverActive,
      showCreel: true,
      showRod: true,
      hideTitanArm: set05Loaded,
    });
    this._lastMainTip = { x: mainTip.tipX, y: mainTip.tipY, tipX: mainTip.tipX, tipY: mainTip.tipY };

    // 8. Primary Fishing Lines & Custom Bobbers (delegated to active Set Renderer + Bait Cast Trails!)
    const lineRenderer = primaryLineSetId ? this._setCache.get(primaryLineSetId) : null;
    for (const line of this.loop.lines) {
      if (line.phase !== 'idle') {
        this._drawPrimaryLineAndBobber(g, mainTip, line, state.equipped.bobber, primaryLineSetId, lineRenderer, activeBaits);
      }
    }

    // 9. Active Visual Fishing Spirits
    this._drawSpirits(g, dockX, dockY, mainTip, actorScale);

    // 10. Sculpted Splash Crowns & Cel Smoke Puffs (BEHIND leaping hero fish!)
    this.vfx.drawMid(g);
    this.baitFx.drawFront(g);
    this.catchFx.drawTethers(g, this.W, this.H);

    // 11. Leaping Catches (crystal clear IN FRONT of splashes!)
    this._drawLeapers(g);

    // 12. Active Set Front Layers
    for (const sid of activeSetIds) {
      const sr = this._setCache.get(sid);
      if (sr && typeof sr.drawFront === 'function') {
        g.save();
        try { sr.drawFront(g, this.W, this.H, this._buildSetCtx(sid, stats)); } catch (err) { this._warnOnce(`set:${sid}:front`, err); }
        finally { g.restore(); }
      }
    }

    // 13. Spot Living Environment Front Layer
    if (spotRenderer && typeof spotRenderer.drawFront === 'function') {
      g.save();
      try { spotRenderer.drawFront(g, this.W, this.H, spotCtx); } catch (err) { this._warnOnce(`spot:${spot.id}:front`, err); }
      finally { g.restore(); }
    }

    // 14. StageVFXEngine Top Pass
    this.vfx.drawFront(g, this.W, this.H, { skipMid: true });

    // 15. Corner Catch Stickers & QTE Flash Ring
    this.catchFx.drawStickers(g, this.W, this.H);
    if (this.loop.qte && !this.loop.qte.resolved) {
      this._drawQTERing(g);
    }

    // 16. Speech Bubble, Idle Status & Active Buff Chips
    this._drawSpeechAndStatus(g, dockX, dockY, actorScale, rt, activeBaits);

    // 17. Floating Manga Popups
    this._drawPopups(g);

    // 18. Fallback 4-Panel Manga Split frame (only when Set 12 isn't actively loaded!)
    if (rt.mangaPanelActive && (!activeSetIds.includes('set12_sakuga') || !this._setCache.get('set12_sakuga'))) {
      this._drawFallbackManga4Panel(g);
    }

    // 19. Dimensional Spot Wipes, Char Transform Flash, Depth Dive & Cut-In Banners
    this.transitions.draw(g, this.W, this.H);

    g.restore();
  }

  _warnOnce(label, err) {
    if (this._warnedErrors.has(label)) return;
    this._warnedErrors.add(label);
    console.warn(`[StageCanvas] ${label} error:`, err);
  }

  _drawBackground(g, spot) {
    const img = imageBank.get(spot.scene);
    if (img && this._sceneTf) {
      const { ox, oy, dw, dh } = this._sceneTf;
      g.drawImage(img, ox, oy, dw, dh);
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

  _drawBaitAndRipples(g, spot, rt, activeBaits) {
    const waterTop = this.H * spot.waterY;
    const W = this.W;
    const H = this.H;

    // Full-lifecycle bespoke bait water auras + Dual-Bait Synergy helix!
    if (activeBaits.length) {
      const anchors = this.loop.lines.filter((l) => l.phase === 'waiting' || l.phase === 'biting');
      for (const l of anchors) {
        this.baitFx.drawWaterAuras(g, l.xNorm * W, l.yNorm * H, activeBaits, l.waitProgress || 0);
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

    // Fever Edge Manga Speed Lines (animated smoothly via time!)
    if (rt.feverActive) {
      drawSpeedLines(g, W, H, {
        count: 22, innerR: Math.min(W, H) * 0.46, color: '#ff5fa8', alpha: 0.16, time: this.t,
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

  _drawPrimaryLineAndBobber(g, tip, line, bobberGear, lineSetId, lineRenderer, activeBaits = []) {
    const bx = line.xNorm * this.W;
    const by = line.yNorm * this.H;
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
      curX = dangleX + (bx - dangleX) * e;
      curY = dangleY + (by - dangleY) * e - Math.sin(castFrac * Math.PI) * 108;
      tension = 0.55 - castFrac * 0.15;
      if (activeBaits.length) {
        this.baitFx.drawCastTrail(g, dangleX, dangleY, bx, by, castFrac, activeBaits);
      }
    } else if (line.phase === 'waiting') {
      curX = bx + Math.sin(this.t * 1.4 + line.slot * 2) * 2.5;
      curY = by + Math.sin(this.t * 3.8 + line.slot * 2) * 3.5;
      tension = 0.26;
      showWaitingRing = true;
    } else if (line.phase === 'biting') {
      const fightP = Math.sin(this.t * 13 + line.slot);
      const dir = line.fightDir || 1;
      curX = bx + fightP * 20 * dir + Math.sin(this.t * 31) * 3.5;
      curY = by + Math.abs(Math.sin(this.t * 19)) * 7 + Math.sin(this.t * 42) * 4;
      tension = 0.96;
    } else if (line.phase === 'cooldown') {
      const cdDur = Math.max(0.28, line.cooldownDur || 0.62);
      const k = clamp(line.phaseT / cdDur, 0, 1);
      const startX = (line.reelStartX ?? line.xNorm) * this.W;
      const startY = (line.reelStartY ?? line.yNorm) * this.H;

      // Pick the MOST RECENT leaping fish for this slot (not a stale previous one!)
      let linkedLeaper = null;
      for (let i = this.leapers.length - 1; i >= 0; i--) {
        const l = this.leapers[i];
        if (l.lineSlot === line.slot && l.t / l.dur < 0.72) {
          linkedLeaper = l;
          break;
        }
      }
      if (k < 0.58) {
        const rk = easeOutCubic(k / 0.58);
        if (linkedLeaper) {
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
        visualPhase = 'biting';
      } else {
        const pk = (k - 0.58) / 0.42;
        const swing = Math.sin(pk * Math.PI * 2.2) * 14 * (1 - pk);
        curX = dangleX + swing;
        curY = dangleY - Math.cos(pk * Math.PI * 2.2) * 3 * (1 - pk);
        tension = 0.20;
        visualPhase = 'waiting';
      }
    }

    const setDef = lineSetId ? SET_MAP[lineSetId] : null;

    // 1. Line (isolated save/restore!)
    if (lineRenderer && typeof lineRenderer.drawLine === 'function') {
      g.save();
      try {
        lineRenderer.drawLine(g, tip.tipX, tip.tipY, curX, curY, {
          t: this.t, tension, phase: visualPhase, slot: line.slot, castFrac, vfx: this.vfx,
        });
      } catch (err) {
        g.restore();
        this._drawDefaultLine(g, tip.tipX, tip.tipY, curX, curY, visualPhase, setDef);
        g.save();
      } finally { g.restore(); }
    } else {
      this._drawDefaultLine(g, tip.tipX, tip.tipY, curX, curY, visualPhase, setDef);
    }

    // 2. Bobber
    const bobImg = bobberGear ? imageBank.get(gearAssetPath(bobberGear.setId, 'bobber')) : null;
    let replaced = false;
    if (lineRenderer && typeof lineRenderer.drawBobber === 'function') {
      g.save();
      try {
        replaced = !!lineRenderer.drawBobber(g, curX, curY, {
          t: this.t, phase: visualPhase, waitProgress: clamp(line.waitProgress, 0, 1),
          slot: line.slot, bobImg, bobberSetId: bobberGear?.setId || null, vfx: this.vfx,
        });
      } catch (err) { replaced = false; }
      finally { g.restore(); }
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
      } else {
        sx = this.W * 0.84 + Math.sin(t * 1.3) * 22;
        sy = this.H * 0.42 + Math.cos(t * 2.0) * 16;
        rot = Math.sin(t * 1.5) * 0.06;
      }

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

      if (motion === 'hop' || motion === 'patrol') {
        g.fillStyle = 'rgba(29,26,74,0.2)';
        g.beginPath();
        g.ellipse(0, size * 0.46, size * 0.36, size * 0.12, 0, 0, TAU);
        g.fill();
      }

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
      this.catchFx.drawLeaper(g, l, this.W, this.H);
    }
  }

  _drawQTERing(g) {
    const q = this.loop.qte;
    const line = this.loop.lines[q.lineIdx] || this.loop.lines[0];
    const cx = clamp((line?.xNorm || 0.6) * this.W, 76, this.W - 76);
    const cy = clamp((line?.yNorm || 0.72) * this.H - 18, 76, this.H - 76);
    const prog = clamp(q.t / q.duration, 0, 1);
    const outerR = 72 * (1 - prog * 0.76);
    const rStart = 72 * (1 - (q.sweetEnd / q.duration) * 0.76);
    const rEnd = 72 * (1 - (q.sweetStart / q.duration) * 0.76);
    const targetR = (rStart + rEnd) * 0.5;
    const bandW = Math.max(8, rEnd - rStart);
    const inSweet = q.t >= q.sweetStart && q.t <= q.sweetEnd;

    g.save();
    // Translucent golden sweet-spot timing band so players see the exact window clearly!
    g.strokeStyle = inSweet ? 'rgba(255, 228, 86, 0.55)' : 'rgba(255, 216, 77, 0.28)';
    g.lineWidth = bandW;
    g.beginPath(); g.arc(cx, cy, targetR, 0, TAU); g.stroke();

    g.strokeStyle = INK; g.lineWidth = 6.4;
    g.beginPath(); g.arc(cx, cy, targetR, 0, TAU); g.stroke();
    g.strokeStyle = inSweet ? '#fff9b0' : '#ffd84d'; g.lineWidth = 3.2;
    g.stroke();

    g.strokeStyle = inSweet ? '#00f0ff' : '#ff3377'; g.lineWidth = inSweet ? 4.8 : 3.6;
    g.beginPath(); g.arc(cx, cy, outerR, 0, TAU); g.stroke();

    g.font = 'italic 900 14px "Avenir Next", "Segoe UI", sans-serif';
    g.textAlign = 'center';
    g.strokeStyle = INK; g.lineWidth = 4.2;
    g.strokeText(inSweet ? '现在闪击!!' : '点击一闪!', cx, cy - rEnd - 12);
    g.fillStyle = inSweet ? '#ffd84d' : '#ffffff';
    g.fillText(inSweet ? '现在闪击!!' : '点击一闪!', cx, cy - rEnd - 12);
    g.restore();
  }

  _drawSpeechAndStatus(g, dockX, dockY, sc, rt, activeBaits = []) {
    if (this.koma.speech && this.koma.speechT > 0) {
      const text = this.koma.speech;
      g.save();
      g.font = '700 13px "Segoe UI", system-ui, sans-serif';
      const tw = Math.min(230, g.measureText(text).width + 22);
      const bx = clamp(dockX - tw * 0.35, 10, this.W - tw - 10);
      const by = Math.max(46, dockY - 134 * sc);
      g.fillStyle = '#ffffff'; g.strokeStyle = INK; g.lineWidth = 2.6;
      g.beginPath(); g.roundRect(bx, by, tw, 30, 12); g.fill(); g.stroke();
      g.fillStyle = INK;
      g.fillText(text, bx + 11, by + 20, tw - 16);
      g.restore();
    }

    const chips = [];
    if (rt.feverActive) chips.push({ text: `🔥 FEVER ${rt.feverTimer.toFixed(1)}s`, bg: '#d92678' });
    if (rt.chronoActive) chips.push({ text: `⏳ 时停 ${rt.chronoTimer.toFixed(1)}s`, bg: '#6c38d9' });
    if (rt.frenzyActive) chips.push({ text: `💎 狂潮 ${rt.frenzyTimer.toFixed(1)}s`, bg: '#c97b00' });
    if (rt.riftActive) chips.push({ text: `🌀 裂隙 ${rt.riftTimer.toFixed(1)}s`, bg: '#6c1fd6' });
    if (rt.overclockStacks > 0) chips.push({ text: `⚡ 超频 ×${rt.overclockStacks}`, bg: '#007cb8' });
    for (const bid of activeBaits) {
      const qty = this.store.state.baits[bid] || 0;
      const b = BAIT_MAP[bid];
      if (qty > 0 && b) {
        const bg = bid === 'bait_giant' ? '#c96f00' : bid === 'bait_chest' ? '#a87600' : bid === 'bait_mutant' ? '#6c38d9' : '#c9236d';
        chips.push({ text: `🪱 ${b.name} ×${qty}`, bg });
      }
    }

    let chipRowsBottom = 10;
    if (chips.length) {
      let x = 12;
      let y = 12;
      g.save();
      g.font = '800 11.5px "Segoe UI", system-ui, sans-serif';
      for (const ch of chips) {
        const w = g.measureText(ch.text).width + 16;
        if (x + w > this.W - 12 && x > 12) {
          x = 12;
          y += 28;
        }
        g.fillStyle = ch.bg; g.strokeStyle = INK; g.lineWidth = 2.0;
        g.beginPath(); g.roundRect(x, y, w, 23, 999); g.fill(); g.stroke();
        g.fillStyle = '#ffffff';
        g.fillText(ch.text, x + 8, y + 15.5);
        x += w + 6;
      }
      chipRowsBottom = y + 23 + 8;
      g.restore();
    }

    const line0 = this.loop.lines[0];
    if (line0 && line0.phase === 'idle') {
      const rem = Math.max(0, (this.store.state.idleDelaySec ?? 5) - this.loop.idleTimer);
      const msg = this.loop.pausedFishing
        ? '休整中 · 点击水面或按钮开始钓鱼'
        : `挂机 ${rem.toFixed(1)}s 后自动甩竿（点击水面立即抛竿）`;
      g.save();
      g.font = '700 12.5px "Segoe UI", system-ui, sans-serif';
      const w = Math.min(this.W - 24, g.measureText(msg).width + 26);
      const x = (this.W - w) * 0.5;
      // Stack neatly beneath active buff chips on desktop, or cleanly above stage-bar on mobile
      const y = this.W < 520
        ? Math.max(chipRowsBottom, this.H - 72)
        : Math.max(14, chips.length ? chipRowsBottom : 14);
      g.fillStyle = 'rgba(255,255,255,0.95)'; g.strokeStyle = INK; g.lineWidth = 2.2;
      g.beginPath(); g.roundRect(x, y, w, 28, 999); g.fill(); g.stroke();
      g.fillStyle = INK;
      g.textAlign = 'center';
      g.fillText(msg, x + w * 0.5, y + 18.5, w - 16);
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
