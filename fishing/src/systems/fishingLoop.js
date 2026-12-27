// Core Fishing Loop State Machine:
// Handles Koma's idle-to-fishing transition, dual bobbers, Ghost Cat Clones, Koma-Mecha sidekick,
// all 12 Set Visual/Mechanic Specials, QTE Impact Flash, Fever, Chest Frenzy, and Dimensional Rifts!

import { SPOT_MAP, BAIT_MAP } from '../data/spots.js';
import { rollFish, higherSpotId } from '../core/rng.js';
import { calcFishValue } from '../core/economy.js';
import { sfxAudio } from '../core/audio.js';

export class FishingLoop {
  constructor(store, spiritCtrl) {
    this.store = store;
    this.spiritCtrl = spiritCtrl;

    this.pausedFishing = false; // Player can pause fishing to just play with Koma!
    this.idleTimer = 0;

    // Primary bobber lanes (1 normally; 2 with Bamboo 4pc Dual Bobber!)
    this.lines = [this._makeLine(0)];

    // Autonomous helper lanes (Ghost Cat Clones & Koma-Mecha sidekick)
    this.helpers = [];

    // Periodic Set / World Mechanic timers
    this.timers = {
      koiPatrol: 4.5,
      orbital: 12,
      tornado: 2.4,
      tentacle: 3.5,
      mangaPanel: 11,
      riftCooldown: 24,
    };

    // Per-line active QTE flash windows (Dual Bobber line 1 no longer clobbers line 0!)
    this.qtes = new Map();

    // Black Hole charge counter synced with store.state.counters.catchesSinceWhitehole
    this.blackholeCharge = store.state.counters?.catchesSinceWhitehole || 0;
  }

  get qte() {
    for (const q of this.qtes.values()) {
      if (!q.resolved) return q;
    }
    return null;
  }

  set qte(val) {
    if (!val) this.qtes.clear();
    else this.qtes.set(val.lineIdx ?? 0, val);
  }

  reset() {
    this.pausedFishing = false;
    this.idleTimer = 0;
    this.lines = [this._makeLine(0)];
    this.helpers = [];
    this.qtes.clear();
    this.blackholeCharge = this.store.state.counters?.catchesSinceWhitehole || 0;
    this.timers = {
      koiPatrol: 4.5,
      orbital: 12,
      tornado: 2.4,
      tentacle: 3.5,
      mangaPanel: 11,
      riftCooldown: 24,
    };
  }

  _makeLine(slot) {
    const spot = SPOT_MAP[this.store.state.currentSpotId] || SPOT_MAP.spot1;
    const minY = Math.max(0.66, (spot.waterY || 0.62) + 0.025);
    const x = slot === 0 ? 0.58 : 0.78;
    const y = Math.min(0.86, slot === 0 ? minY + 0.08 : minY + 0.03);
    return {
      slot,
      phase: 'idle', // 'idle' | 'casting' | 'waiting' | 'biting' | 'reeling' | 'cooldown'
      phaseT: 0,
      castDur: 0.40,
      cooldownDur: 0.62,
      waitProgress: 0,
      waitDuration: 4.8,
      xNorm: x,
      yNorm: y,
      reelStartX: x,
      reelStartY: y,
      fightDir: 1,
      pendingCatch: null,
      reelDur: 0.55,
      koiBoost: false,
    };
  }

  _syncLinesAndHelpers(stats) {
    const wantedLines = 1 + (stats.extraBobbers || 0);
    while (this.lines.length < wantedLines) {
      const nl = this._makeLine(this.lines.length);
      if (this.lines[0].phase !== 'idle') {
        nl.phase = 'casting';
        nl.phaseT = 0;
      }
      this.lines.push(nl);
    }
    if (this.lines.length > wantedLines) {
      this.lines.length = wantedLines;
    }

    const spot = SPOT_MAP[this.store.state.currentSpotId] || SPOT_MAP.spot1;
    const waterMin = Math.max(0.66, (spot.waterY || 0.62) + 0.025);
    // Build autonomous helpers: Koma-Mecha sidekick + Ghost Cat Clones
    const desired = [];
    if (stats.mechaHelper) {
      desired.push({ id: 'mecha_helper', kind: 'mecha', xOffset: -0.075, waterX: 0.44, waterY: Math.min(0.86, waterMin + 0.08) });
    }
    const ghosts = stats.ghostClones || 0;
    for (let i = 0; i < ghosts; i++) {
      desired.push({
        id: `ghost_${i}`,
        kind: 'ghost',
        xOffset: 0.055 + i * 0.05,
        waterX: 0.48 + i * 0.14,
        waterY: Math.min(0.86, waterMin + (i % 2) * 0.08),
      });
    }

    const oldMap = new Map(this.helpers.map((h) => [h.id, h]));
    this.helpers = desired.map((d, idx) => {
      const prev = oldMap.get(d.id);
      return prev
        ? { ...prev, ...d }
        : { ...d, phase: 'waiting', progress: (idx * 0.31) % 0.8, timer: 0, bobberDip: 0 };
    });
  }

  startFishingNow() {
    this.pausedFishing = false;
    this.idleTimer = this.store.state.idleDelaySec + 1;
    for (const line of this.lines) {
      if (line.phase === 'idle') this._beginCast(line);
    }
  }

  togglePauseFishing() {
    this.pausedFishing = !this.pausedFishing;
    if (this.pausedFishing) {
      this.idleTimer = 0;
      for (const line of this.lines) {
        line.phase = 'idle';
        line.phaseT = 0;
        line.waitProgress = 0;
        line.pendingCatch = null;
      }
      this.qtes.clear();
    } else {
      this.startFishingNow();
    }
    return this.pausedFishing;
  }

  onUserPetInteraction() {
    this.addFeverEnergy(22);
  }

  addFeverEnergy(amount) {
    const rt = this.store.runtime;
    if (rt.feverActive) return;
    const gain = amount * (this.store.stats.feverGainMult || 1);
    rt.feverEnergy = Math.min(100, rt.feverEnergy + gain);
    if (rt.feverEnergy >= 100 && (this.store.stats.autoFever || amount >= 20)) {
      this.triggerFever();
    }
  }

  triggerFever() {
    const rt = this.store.runtime;
    rt.feverEnergy = 100;
    rt.feverActive = true;
    rt.feverTimer = 14 + (this.store.stats.feverDurationAdd || 0);
    this.store.state.stats.totalFevers += 1;
    this.store.invalidateStats();
    sfxAudio.fever();
    this.store.emit('stage-fx', { type: 'fever-start' });
    this.store.pushLog({ kind: 'special', text: '🔥 FEVER 狂热垂钓启动！速度 ×1.65、售价 ×1.35！' });
  }

  triggerQTEClick() {
    const q = this.qte;
    if (!q || q.resolved) return false;
    q.resolved = true;
    const hit = q.t >= q.sweetStart - 0.055 && q.t <= q.sweetEnd + 0.055;
    q.perfect = hit;
    if (hit) {
      this.store.emit('stage-fx', { type: 'impact-flash' });
      sfxAudio.slash();
    }
    return hit;
  }

  boostPrimaryWait(amount) {
    for (const line of this.lines) {
      if (line.phase === 'waiting') {
        line.waitProgress = Math.min(1, line.waitProgress + amount);
      }
    }
  }

  step(dt) {
    const state = this.store.state;
    const rt = this.store.runtime;
    const stats = this.store.stats;
    state.stats.totalPlaySec += dt;

    // 1. Step runtime buff timers
    let statsChanged = false;
    if (rt.feverActive) {
      rt.feverTimer -= dt;
      rt.feverEnergy = Math.max(0, (rt.feverTimer / (14 + (stats.feverDurationAdd || 0))) * 100);
      if (rt.feverTimer <= 0) {
        rt.feverActive = false;
        rt.feverEnergy = 0;
        statsChanged = true;
        this.store.emit('stage-fx', { type: 'fever-end' });
      }
    }
    if (rt.chronoActive) {
      rt.chronoTimer -= dt;
      if (rt.chronoTimer <= 0) { rt.chronoActive = false; statsChanged = true; }
    }
    if (rt.frenzyActive) {
      rt.frenzyTimer -= dt;
      if (rt.frenzyTimer <= 0) rt.frenzyActive = false;
    }
    if (rt.riftActive) {
      rt.riftTimer -= dt;
      if (rt.riftTimer <= 0) rt.riftActive = false;
    }
    if (rt.mangaPanelActive) {
      rt.mangaPanelTimer -= dt;
      if (rt.mangaPanelTimer <= 0) rt.mangaPanelActive = false;
    }
    if (rt.overclockStacks > 0) {
      if (stats.overclockMax <= 0) {
        rt.overclockStacks = 0;
        statsChanged = true;
      } else {
        rt.overclockDecay -= dt;
        if (rt.overclockDecay <= 0) {
          rt.overclockStacks = Math.max(0, rt.overclockStacks - 1);
          rt.overclockDecay = 4.5;
          statsChanged = true;
        }
      }
    }
    if (statsChanged) this.store.invalidateStats();

    this._syncLinesAndHelpers(stats);

    // 2. Idle -> Auto-Fishing trigger!
    if (this.pausedFishing) return;
    if (this.lines[0].phase === 'idle') {
      this.idleTimer += dt;
      if (this.idleTimer >= (state.idleDelaySec ?? 5)) {
        for (const line of this.lines) this._beginCast(line);
      }
      return;
    }

    // 3. Step Spirits AI
    this.spiritCtrl.step(dt, this);

    // 4. Step Primary Fishing Lines
    const speed = stats.effectiveSpeed || 1;
    for (const line of this.lines) {
      this._stepLine(line, dt, speed, stats);
    }

    // 5. Step Autonomous Helpers (Ghost Cat Clones & Koma-Mecha)
    this._stepHelpers(dt, speed, stats);

    // 6. Step Periodic Set Ultimate & World Visual Mechanics
    this._stepPeriodicMechanics(dt, stats);
  }

  _beginCast(line) {
    const spot = SPOT_MAP[this.store.state.currentSpotId] || SPOT_MAP.spot1;
    const stats = this.store.stats;
    const speed = stats.effectiveSpeed || 1;
    const minY = Math.max(0.66, (spot.waterY || 0.62) + 0.025);
    line.phase = 'casting';
    line.phaseT = 0;
    line.castDur = stats.visualTags.has('wind_trail') ? 0.24 : 0.40;
    line.waitProgress = 0;
    line.waitDuration = Math.max(0.75, spot.baseCastTime / speed) * (0.88 + Math.random() * 0.24);
    line.xNorm = line.slot === 0 ? 0.54 + Math.random() * 0.14 : 0.72 + Math.random() * 0.15;
    line.yNorm = Math.min(0.86, minY + Math.random() * 0.12);
    line.pendingCatch = null;
    line.koiBoost = false;
    if (line.slot === 0) sfxAudio.cast();
    this.store.emit('stage-fx', { type: 'cast', line });
  }

  _stepLine(line, dt, speed, stats) {
    line.phaseT += dt;
    const castDur = line.castDur || (stats.visualTags.has('wind_trail') ? 0.24 : 0.40);

    if (line.phase === 'casting') {
      if (line.phaseT >= castDur) {
        line.phase = 'waiting';
        line.phaseT = 0;
        if (line.slot === 0) sfxAudio.plop();
        this.store.emit('stage-fx', { type: 'bobber-land', xNorm: line.xNorm, yNorm: line.yNorm, slot: line.slot });
      }
      return;
    }

    if (line.phase === 'waiting') {
      const spot = SPOT_MAP[this.store.state.currentSpotId] || SPOT_MAP.spot1;
      const curDur = Math.max(0.65, spot.baseCastTime / speed);
      line.waitProgress += dt / curDur;
      if (line.waitProgress >= 1) {
        this._triggerBite(line, stats);
      }
      return;
    }

    if (line.phase === 'biting') {
      const q = this.qtes.get(line.slot);
      if (q) {
        q.t += dt;
        // Let manual clicks take priority throughout the sweet window; auto-flash only fires right at window tail!
        if (!q.resolved && stats.sakugaFlash && q.t >= q.sweetEnd) {
          q.resolved = true;
          q.perfect = Math.random() < 0.65;
          if (q.perfect) {
            this.store.emit('stage-fx', { type: 'impact-flash' });
            sfxAudio.slash();
          }
        }
      }

      if (line.phaseT >= line.reelDur) {
        const perfect = q ? q.perfect : false;
        this.qtes.delete(line.slot);
        this._completeCatch(line, stats, perfect);
      }
      return;
    }

    if (line.phase === 'cooldown') {
      const cd = line.cooldownDur || (stats.visualTags.has('wind_trail') ? 0.36 : Math.max(0.46, 0.72 / Math.sqrt(speed)));
      if (line.phaseT >= cd) {
        this._beginCast(line);
      }
    }
  }

  _triggerBite(line, stats) {
    const rt = this.store.runtime;
    let targetSpotId = this.store.state.currentSpotId;
    let crossDim = false;
    if (rt.riftActive && Math.random() < 0.35) {
      const higher = higherSpotId(targetSpotId);
      if (higher !== targetSpotId) {
        targetSpotId = higher;
        crossDim = true;
      }
    }

    // Snapshot baits used on THIS cast so depleted last charge still shows full bite/catch VFX!
    const usedBaits = this._consumeBait();

    const scanBonus = rt.quantumScanCasts > 0;
    if (scanBonus) rt.quantumScanCasts--;
    const gilded = rt.gildReady;
    if (gilded) rt.gildReady = false;

    const effStats = scanBonus ? { ...stats, variantMult: stats.variantMult * 5 } : stats;
    let upgradeTiers = 0;
    if (stats.leapChance && Math.random() < stats.leapChance) upgradeTiers = 2;
    else if (stats.upgradeChance && Math.random() < stats.upgradeChance) upgradeTiers = 1;

    const c = rollFish(targetSpotId, effStats, {
      minRarity: line.koiBoost ? 'uncommon' : null,
      upgradeTiers,
      gilded,
      overcharged: stats.visualTags.has('thunderstorm'),
    });
    c.crossDim = crossDim;
    c.activeBaitsUsed = usedBaits;
    c.quantumCopied = scanBonus && Math.random() < 0.55;
    line.pendingCatch = c;
    line.fightDir = Math.random() < 0.5 ? -1 : 1;
    line.phase = 'biting';
    line.phaseT = 0;

    const isRarePlus = ['rare', 'epic', 'legendary', 'mythic'].includes(c.species.rarity);
    if (isRarePlus && stats.cannonBonusFish > 0) {
      line.reelDur = 0.34;
      sfxAudio.cannon();
      this.store.emit('stage-fx', { type: 'pirate-cannon', xNorm: line.xNorm, yNorm: line.yNorm });
    } else if (c.species.tier >= 3 || (stats.sakugaFlash && isRarePlus)) {
      line.reelDur = c.species.tier >= 4 ? 1.15 : 0.85;
      this.qtes.set(line.slot, {
        lineIdx: line.slot,
        t: 0,
        duration: line.reelDur,
        sweetStart: line.reelDur * 0.42,
        sweetEnd: line.reelDur * 0.78,
        resolved: false,
        perfect: false,
      });
    } else {
      line.reelDur = 0.36;
    }

    sfxAudio.bite();
    this.store.emit('stage-fx', { type: 'bite', line, catchObj: c });
    if (stats.visualTags?.has('sonar_lock') && isRarePlus) {
      this.store.emit('stage-fx', { type: 'sonar-lock', xNorm: line.xNorm, yNorm: line.yNorm, catchObj: c });
    }
  }

  _consumeBait() {
    const state = this.store.state;
    const stats = this.store.stats;
    const maxBaits = stats.dualBait ? 2 : 1;
    const active = (state.activeBaits || []).filter((bid) => (state.baits[bid] || 0) > 0).slice(0, maxBaits);
    const depletedNames = [];
    for (const bid of active) {
      if ((state.baits[bid] || 0) > 0) {
        if (!stats.baitSaveChance || Math.random() >= stats.baitSaveChance) {
          state.baits[bid] -= 1;
          if (state.baits[bid] <= 0) {
            depletedNames.push(BAIT_MAP[bid]?.name || bid);
          }
        }
      }
    }
    if (depletedNames.length) {
      state.activeBaits = state.activeBaits.filter((bid) => (state.baits[bid] || 0) > 0);
      this.store.invalidateStats();
      this.store.pushLog({ kind: 'info', text: `🪱 鱼饵耗尽：${depletedNames.join('、')} 已自动卸下` });
    }
    return active;
  }

  _completeCatch(line, stats, perfectFlash) {
    const baseCatch = line.pendingCatch;
    line.pendingCatch = null;
    if (!baseCatch) {
      line.phase = 'cooldown';
      line.phaseT = 0;
      return;
    }

    const rt = this.store.runtime;
    const state = this.store.state;
    const xNorm = line.xNorm;
    const yNorm = line.yNorm;
    let shouldSave = false;

    // Cyber Overclock stacks
    if (stats.overclockMax > 0) {
      rt.overclockStacks = Math.min(stats.overclockMax, rt.overclockStacks + 1);
      rt.overclockDecay = 5.5;
      this.store.invalidateStats();
    }

    // Primary settlement (plus Quantum 4pc Split / Quantum Cube duplicate)
    const copies = (stats.splitMultiplier || 1) + (baseCatch.quantumCopied ? 1 : 0);
    for (let i = 0; i < copies; i++) {
      const c = i === 0
        ? baseCatch
        : rollFish(baseCatch.spotId, stats, { gilded: baseCatch.gilded, overcharged: baseCatch.overcharged });
      if (i > 0) c.activeBaitsUsed = baseCatch.activeBaitsUsed;
      const res = this._settleSingleCatch(c, stats, {
        perfectFlash,
        xNorm: xNorm + (i * 0.045 - (copies - 1) * 0.022),
        yNorm,
        quantumSplit: i > 0,
        isSplitCopy: i > 0,
        lineSlot: line.slot,
        skipTouch: true,
      });
      if (res.isNewSpecies || c.species.tier >= 3 || !!res.chestDroppedId) shouldSave = true;
    }

    // ─── Signature Mutation & Upgrade Set Events ───
    if (baseCatch.upgraded && stats.visualTags?.has('thunderstorm')) {
      this.store.emit('stage-fx', { type: 'thunder-strike', xNorm, yNorm, catchObj: baseCatch });
      sfxAudio.zap();
    }
    if (baseCatch.leaped && stats.visualTags?.has('schrodinger_leap')) {
      this.store.emit('stage-fx', { type: 'quantum-leap', xNorm, yNorm, tier: baseCatch.species.tier });
      sfxAudio.quantumLeap();
    }
    if (baseCatch.forcedCrown && stats.visualTags?.has('titan_mech_arm')) {
      this.store.emit('stage-fx', { type: 'titan-pull', xNorm, yNorm, catchObj: baseCatch });
    }
    if (baseCatch.eldritchMutated && stats.visualTags?.has('eldritch_mutate')) {
      this.store.emit('stage-fx', { type: 'eldritch-mutate', xNorm, yNorm, catchObj: baseCatch });
      sfxAudio.eldritchMutate();
    }

    // ─── Set & Keystone Bonus Multi-Catch Triggers ───
    if (stats.iaidoEvery > 0) {
      this.store.emit('stage-fx', { type: 'iaido-slash', xNorm, yNorm, chestSlice: ((state.counters.catchesSinceIaido || 0) + 1) >= stats.iaidoEvery });
      sfxAudio.slash();
      state.counters.catchesSinceIaido = (state.counters.catchesSinceIaido || 0) + 1;
      if (state.counters.catchesSinceIaido >= stats.iaidoEvery) {
        state.counters.catchesSinceIaido = 0;
        this._awardChest(state.currentSpotId, 1, '居合劈箱');
        shouldSave = true;
      }
    }

    if (stats.toriiEvery > 0) {
      state.counters.catchesSinceTorii = (state.counters.catchesSinceTorii || 0) + 1;
      if (state.counters.catchesSinceTorii >= stats.toriiEvery) {
        state.counters.catchesSinceTorii = 0;
        this.store.emit('stage-fx', { type: 'torii-rain' });
        this._awardChest(state.currentSpotId, 1, '百福聚宝阵');
        const spot = SPOT_MAP[state.currentSpotId] || SPOT_MAP.spot1;
        const bonusCoins = Math.round(spot.baseValue * 18 * stats.valueMult);
        state.coins += bonusCoins;
        state.totalCoinsEarned += bonusCoins;
        this.store.emit('bonus-coins', { amount: bonusCoins, source: 'torii_rain' });
        this.store.pushLog({ kind: 'special', text: `⛩️ 百福聚宝阵发动！天降 1 个宝箱 + 🪙${bonusCoins.toLocaleString()}！` });
        shouldSave = true;
      }
    }

    if (stats.cannonBonusFish > 0 && ['rare', 'epic', 'legendary', 'mythic'].includes(baseCatch.species.rarity)) {
      this.grantBonusCatch({ source: '舰炮震鱼', xNorm: xNorm + 0.06, yNorm, skipTouch: true });
    }
    if (stats.pirateEvery > 0) {
      state.counters.catchesSincePirate = (state.counters.catchesSincePirate || 0) + 1;
      if (state.counters.catchesSincePirate >= stats.pirateEvery) {
        state.counters.catchesSincePirate = 0;
        this.store.emit('stage-fx', { type: 'pirate-barrage' });
        sfxAudio.cannon();
        const n = 4 + Math.floor(Math.random() * 3);
        for (let k = 0; k < n; k++) {
          this.grantBonusCatch({ source: '幽灵舰队齐射', xNorm: 0.4 + Math.random() * 0.5, yNorm: Math.min(0.86, Math.max(0.66, yNorm + (Math.random() - 0.5) * 0.12)), silent: k > 0, skipTouch: true });
        }
        this._awardChest(state.currentSpotId, 1, '幽灵舰队齐射');
        this.store.pushLog({ kind: 'special', text: `🏴‍☠️ 幽灵海盗舰队万炮齐发！轰出 ${n} 条渔获 + 1 个宝箱！` });
        shouldSave = true;
      }
    }

    if (stats.chainMin > 0) {
      const cnt = stats.chainMin + Math.floor(Math.random() * (stats.chainMax - stats.chainMin + 1));
      this.store.emit('stage-fx', { type: 'chain-lightning', xNorm, yNorm, jumps: cnt });
      sfxAudio.zap();
      for (let k = 0; k < cnt; k++) {
        this.grantBonusCatch({ source: '连锁电弧', overcharged: true, xNorm: Math.min(0.92, xNorm + (k + 1) * 0.08), yNorm, silent: true, skipTouch: true });
      }
    }

    if (stats.extraFishChance && Math.random() < stats.extraFishChance) {
      this.store.emit('stage-fx', { type: 'gravity-pull', xNorm, yNorm });
      this.grantBonusCatch({ source: '奇点引力吞噬', xNorm, yNorm, silent: true, skipTouch: true });
    }
    if (stats.whiteholeEvery > 0) {
      this.blackholeCharge += 1;
      state.counters.catchesSinceWhitehole = this.blackholeCharge;
      if (this.blackholeCharge >= stats.whiteholeEvery) {
        this.blackholeCharge = 0;
        state.counters.catchesSinceWhitehole = 0;
        this.store.emit('stage-fx', { type: 'whitehole-burst', xNorm, yNorm });
        sfxAudio.catch(4);
        const n = 6 + Math.floor(Math.random() * 3);
        for (let k = 0; k < n; k++) {
          this.grantBonusCatch({ source: '白洞超新星', xNorm: 0.38 + Math.random() * 0.54, yNorm: Math.min(0.86, Math.max(0.66, yNorm + (Math.random() - 0.5) * 0.14)), silent: k > 0, skipTouch: true });
        }
        this._awardChest(state.currentSpotId, 1, '白洞超新星');
        this.store.pushLog({ kind: 'special', text: `🌌 白洞超新星反转喷发！涌出 ${n} 件宇宙奇物 + 1 个奇点匣！` });
        shouldSave = true;
      }
    }

    if (stats.multiChance && Math.random() < stats.multiChance) {
      this.grantBonusCatch({ source: '双倍上钩', xNorm: xNorm + 0.04, yNorm, silent: true, skipTouch: true });
    }
    if (stats.chainHookChance && Math.random() < stats.chainHookChance) {
      const n = 2 + Math.floor(Math.random() * 2);
      for (let k = 0; k < n; k++) {
        this.grantBonusCatch({ source: '连环糖葫芦', xNorm, yNorm: Math.max(0.60, yNorm - (k + 1) * 0.03), silent: true, skipTouch: true });
      }
      this.store.emit('stage-fx', { type: 'chain-hook', xNorm, yNorm, count: n + 1 });
    }

    if (stats.chestFrenzyEvery > 0 && !rt.frenzyActive) {
      state.counters.catchesSinceFrenzy = (state.counters.catchesSinceFrenzy || 0) + 1;
      if (state.counters.catchesSinceFrenzy >= stats.chestFrenzyEvery) {
        state.counters.catchesSinceFrenzy = 0;
        rt.frenzyActive = true;
        rt.frenzyTimer = 12;
        this.store.emit('stage-fx', { type: 'chest-frenzy' });
        this.store.pushLog({ kind: 'special', text: '💎 宝箱狂潮爆发（12秒）！水面浮满宝箱，宝箱爆率飙升至 25%！' });
      }
    }

    this.addFeverEnergy(7.5);
    // Batch single store.touch per complete burst instead of N redundant re-renders!
    this.store.touch('catch', shouldSave);

    if (stats.doubleCastChance && Math.random() < stats.doubleCastChance) {
      this.store.emit('stage-fx', { type: 'wind-double', xNorm, yNorm });
      this._beginCast(line);
      line.waitProgress = 0.55;
      return;
    }

    line.reelStartX = xNorm;
    line.reelStartY = yNorm;
    line.cooldownDur = stats.visualTags.has('wind_trail') ? 0.36 : Math.max(0.48, 0.74 / Math.sqrt(stats.effectiveSpeed || 1));
    line.phase = 'cooldown';
    line.phaseT = 0;
  }

  _settleSingleCatch(catchObj, stats, opts = {}) {
    const state = this.store.state;
    const rt = this.store.runtime;
    const spot = SPOT_MAP[catchObj.spotId] || SPOT_MAP.spot1;

    let value = calcFishValue(catchObj, stats, catchObj.spotId);
    if (opts.perfectFlash) value = Math.round(value * 2.6);
    if (opts.isHelper) value = Math.round(value * (stats.helperValueMult || 1));

    state.coins += value;
    state.totalCoinsEarned += value;
    state.stats.totalCatches += 1;

    let crystals = 0;
    if (['epic', 'legendary', 'mythic'].includes(catchObj.species.rarity)) {
      const baseC = catchObj.species.rarity === 'mythic' ? 8 : catchObj.species.rarity === 'legendary' ? 3 : 1;
      crystals = Math.max(1, Math.round(baseC * (stats.crystalMult || 1)));
      state.crystals += crystals;
    }

    const prev = state.codex[catchObj.species.id];
    const isNewSpecies = !prev;
    let isNewCrown = false;
    let isNewVariant = false;

    if (!prev) {
      state.codex[catchObj.species.id] = {
        count: 1,
        maxWeight: catchObj.weight,
        crown: catchObj.isCrown,
        variants: catchObj.variant.id !== 'normal' ? { [catchObj.variant.id]: true } : {},
        firstAt: Date.now(),
      };
      if (catchObj.isCrown) isNewCrown = true;
      if (catchObj.variant.id !== 'normal') isNewVariant = true;
    } else {
      prev.count += 1;
      if (catchObj.weight > prev.maxWeight) prev.maxWeight = catchObj.weight;
      if (catchObj.isCrown && !prev.crown) { prev.crown = true; isNewCrown = true; }
      if (catchObj.variant.id !== 'normal' && !prev.variants[catchObj.variant.id]) {
        prev.variants[catchObj.variant.id] = true;
        isNewVariant = true;
      }
    }

    // Chest Drop Roll (never burns extra radarBuffCasts on Quantum split copies or helpers)
    let chestDroppedId = null;
    const radarMult = rt.radarBuffCasts > 0 ? 1.85 : 1.0;
    if (rt.radarBuffCasts > 0 && !opts.isHelper && !opts.isSplitCopy) rt.radarBuffCasts--;
    const chestChance = rt.frenzyActive
      ? 0.25
      : Math.min(0.18, spot.chestDropRate * stats.chestRateMult * radarMult);
    if (Math.random() < chestChance) {
      chestDroppedId = spot.chestId;
      this._awardChest(spot.id, 1, null, opts.silent);
    }

    // Spirit Egg Roll (slice activeBaits by maxBaits so unequipped 2nd bait never leaks bonus!)
    let eggDropped = false;
    state.counters.catchesSinceEgg = (state.counters.catchesSinceEgg || 0) + 1;
    const maxBaits = stats.dualBait ? 2 : 1;
    const effBaits = (catchObj.activeBaitsUsed || (state.activeBaits || []).filter((bid) => (state.baits[bid] || 0) > 0)).slice(0, maxBaits);
    const baitEggAdd = effBaits.includes('bait_chest') ? (BAIT_MAP.bait_chest.mods.eggAdd || 0) * 0.12 : 0;
    const pityBoost = state.counters.catchesSinceEgg >= 6500 ? 0.015 : 0;
    const eggChance = (0.00018 + baitEggAdd) * (stats.eggRateMult || 1) + pityBoost;
    if (Math.random() < eggChance) {
      state.counters.catchesSinceEgg = 0;
      state.spiritEggs += 1;
      eggDropped = true;
      this.store.pushLog({ kind: 'egg', text: '🥚 钓到一颗神秘的【精灵蛋】！前往精灵面板孵化吧！' });
    }

    if (!opts.silent) {
      sfxAudio.catch(catchObj.species.tier);
    }

    const result = {
      catchObj,
      value,
      crystals,
      chestDroppedId,
      eggDropped,
      isNewSpecies,
      isNewCrown,
      isNewVariant,
      perfectFlash: !!opts.perfectFlash,
      quantumSplit: !!opts.quantumSplit,
      upgraded: !!catchObj.upgraded,
      leaped: !!catchObj.leaped,
      forcedCrown: !!catchObj.forcedCrown,
      sakugaKeyframed: !!catchObj.sakugaKeyframed,
      eldritchMutated: !!catchObj.eldritchMutated,
      source: opts.source || null,
      fxTag: opts.fxTag || null,
      xNorm: opts.xNorm ?? 0.62,
      yNorm: opts.yNorm ?? 0.72,
      lineSlot: opts.lineSlot ?? null,
    };

    this.store.emit('catch', result);
    if (!opts.skipTouch) {
      this.store.touch('catch', isNewSpecies || catchObj.species.tier >= 3 || !!chestDroppedId);
    }
    return result;
  }

  _awardChest(spotId, count = 1, sourceLabel = null, silent = false) {
    const spot = SPOT_MAP[spotId] || SPOT_MAP.spot1;
    const cid = spot.chestId;
    this.store.state.chests[cid] = (this.store.state.chests[cid] || 0) + count;
    if (!silent) sfxAudio.chestDrop();
    this.store.emit('chest-drop', { chestId: cid, count, sourceLabel });
  }

  grantBonusCatch(opts = {}) {
    const stats = this.store.stats;
    const spotId = opts.spotId || this.store.state.currentSpotId;
    const c = rollFish(spotId, stats, {
      minRarity: opts.minRarity || null,
      overcharged: !!opts.overcharged,
    });
    const res = this._settleSingleCatch(c, stats, {
      isHelper: !!opts.isHelper,
      source: opts.source || null,
      fxTag: opts.fxTag || null,
      xNorm: opts.xNorm ?? (0.48 + Math.random() * 0.38),
      yNorm: opts.yNorm ?? (0.66 + Math.random() * 0.16),
      silent: !!opts.silent,
      skipTouch: !!opts.skipTouch,
    });
    if (opts.bonusCrystal) {
      this.store.state.crystals += Math.max(1, Math.round(2 * (stats.crystalMult || 1)));
    }
    return res;
  }

  _stepHelpers(dt, speed, stats) {
    const spot = SPOT_MAP[this.store.state.currentSpotId] || SPOT_MAP.spot1;
    for (const h of this.helpers) {
      if (h.bobberDip > 0) h.bobberDip = Math.max(0, h.bobberDip - dt * 3);
      const dur = Math.max(1.2, (spot.baseCastTime * (h.kind === 'mecha' ? 1.25 : 1.15)) / Math.max(0.8, speed * 0.85));
      h.progress += dt / dur;
      if (h.progress >= 1) {
        h.progress = 0;
        h.bobberDip = 1;
        this.grantBonusCatch({
          isHelper: true,
          source: h.kind === 'mecha' ? 'Koma-Mecha副手' : '幽灵猫水手',
          xNorm: h.waterX,
          yNorm: h.waterY,
          silent: true,
        });
        if (h.kind === 'ghost') {
          this.store.emit('stage-fx', { type: 'ghost-catch', xNorm: h.waterX, yNorm: h.waterY, source: '幽灵猫水手' });
        }
      }
    }
  }

  _stepPeriodicMechanics(dt, stats) {
    const rt = this.store.runtime;
    const cdMul = stats.cdMult || 1;
    const spot = SPOT_MAP[this.store.state.currentSpotId] || SPOT_MAP.spot1;
    const waterMin = Math.max(0.66, (spot.waterY || 0.62) + 0.025);

    // 1. Koi 4pc Patrol (defer triggering until at least one line is actively waiting!)
    if (stats.koiPatrolSec > 0) {
      this.timers.koiPatrol -= dt / cdMul;
      if (this.timers.koiPatrol <= 0) {
        const waiting = this.lines.filter((l) => l.phase === 'waiting');
        if (waiting.length > 0) {
          this.timers.koiPatrol = stats.koiPatrolSec;
          this.store.emit('stage-fx', { type: 'koi-patrol' });
          for (const l of waiting) {
            l.koiBoost = true;
            l.waitProgress = 1.0;
          }
        } else {
          this.timers.koiPatrol = 0.25;
        }
      }
    }

    // 2. Cyber 7pc Orbital Satellite Laser Beam
    if (stats.orbitalSec > 0) {
      this.timers.orbital -= dt / cdMul;
      if (this.timers.orbital <= 0) {
        this.timers.orbital = stats.orbitalSec;
        const beamX = 0.55 + Math.random() * 0.28;
        this.store.emit('stage-fx', { type: 'orbital-beam', xNorm: beamX });
        sfxAudio.cannon();
        const n = 4 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) {
          this.grantBonusCatch({ source: '轨道卫星光束', xNorm: beamX + (Math.random() - 0.5) * 0.14, yNorm: waterMin + 0.04, silent: i > 0, skipTouch: true });
        }
        if (Math.random() < 0.35) this._awardChest(this.store.state.currentSpotId, 1, '轨道卫星空投');
        this.store.touch('catch', true);
        this.store.pushLog({ kind: 'special', text: `🛰️ 轨道卫星光束命中！直接传送 ${n} 件奇物！` });
      }
    }

    // 3. Wind 7pc Fish Tornado Vortex
    if (stats.tornadoSec > 0) {
      this.timers.tornado -= dt / cdMul;
      if (this.timers.tornado <= 0) {
        this.timers.tornado = stats.tornadoSec;
        this.store.emit('stage-fx', { type: 'tornado-suck' });
        this.grantBonusCatch({ source: '苍穹吸鱼龙卷', xNorm: 0.68, yNorm: waterMin + 0.01, silent: true });
      }
    }

    // 4. Eldritch 4pc Autonomous Abyssal Tentacles
    if (stats.tentacleSec > 0) {
      this.timers.tentacle -= dt / cdMul;
      if (this.timers.tentacle <= 0) {
        this.timers.tentacle = stats.tentacleSec;
        const tx = 0.48 + Math.random() * 0.36;
        this.store.emit('stage-fx', { type: 'tentacle-grab', xNorm: tx });
        this.grantBonusCatch({ source: '深渊触手捕捞', xNorm: tx, yNorm: waterMin + 0.03, silent: true });
      }
    }

    // 5. Sakuga 7pc 4-Panel Manga Split!
    if (stats.mangaPanelSec > 0) {
      this.timers.mangaPanel -= dt / cdMul;
      if (this.timers.mangaPanel <= 0) {
        this.timers.mangaPanel = stats.mangaPanelSec;
        rt.mangaPanelActive = true;
        rt.mangaPanelTimer = 4.2;
        this.store.emit('stage-fx', { type: 'manga-4panel' });
        sfxAudio.fever();
        const unlocked = this.store.state.unlockedSpots;
        for (let i = 0; i < 4; i++) {
          const sid = unlocked[i % unlocked.length];
          this.grantBonusCatch({ source: '四格无限分镜', spotId: sid, xNorm: 0.42 + i * 0.14, yNorm: waterMin + 0.03, silent: i > 0, skipTouch: true });
        }
        if (Math.random() < 0.40) this._awardChest(this.store.state.currentSpotId, 1, '四格分镜收割');
        this.store.touch('catch', true);
        this.store.pushLog({ kind: 'special', text: '🎬 作画崩坏·四格无限分镜！4 只 Koma 跨维度同步狂收！' });
      }
    }

    // 6. Talent Keystone: Cross-Dimensional Rift (scales with cdMul!)
    if (stats.crossDimRift && !rt.riftActive) {
      this.timers.riftCooldown -= dt / cdMul;
      if (this.timers.riftCooldown <= 0) {
        this.timers.riftCooldown = 35;
        rt.riftActive = true;
        rt.riftTimer = 14;
        this.store.emit('stage-fx', { type: 'dim-rift-open' });
        this.store.pushLog({ kind: 'special', text: '🌀 紫色跨维时空裂隙开启（14秒）！有概率跨级偷钓更高钓点奇物！' });
      }
    }
  }
}
