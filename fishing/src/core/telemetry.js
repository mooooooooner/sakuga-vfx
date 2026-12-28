// Lightweight Live Session Telemetry Collector (zero persistence, pure runtime analytics).
// Captures rolling 10-second trend buckets, empirical rarity/variant/crown distributions,
// top catches, and filterable recent events while the game loops smoothly at 60fps.

import { RARITY_ORDER } from '../data/spots.js';
import { VARIANTS, FISH_BY_SPOT } from '../data/fish.js';

const BUCKET_SEC = 10;
const MAX_BUCKETS = 24;
const MAX_TOP_CATCHES = 10;
const MAX_EVENTS = 60;

export class SessionTelemetry {
  constructor(store) {
    this.store = store;
    this.reset();
  }

  reset() {
    this.startedAt = Date.now();
    this.activeSec = 0;
    this.totalCatches = 0;
    this.totalCoins = 0;
    this.totalChests = 0;
    this.totalCrystals = 0;
    this.totalEggs = 0;
    this.crownCount = 0;
    this.naturalCatches = 0;
    this.expectedEpicPlus = 0;
    this.expectedRarePlus = 0;
    this.expectedCrown = 0;
    this.expectedVariant = 0;

    this.rarityCounts = Object.fromEntries(RARITY_ORDER.map((r) => [r, 0]));
    this.variantCounts = Object.fromEntries(VARIANTS.map((v) => [v.id, 0]));
    this.speciesCounts = {};

    this.buckets = []; // { idx, label, catches, coins, chests, crystals }
    this.topCatches = [];
    this.events = [];

    this._lastBucketIdx = -1;
    this._ensureBucket(0);
  }

  recordActiveDt(dt) {
    if (dt > 0 && Number.isFinite(dt)) this.activeSec += dt;
  }

  recordBonusCoins(ev) {
    const amount = Number(ev?.amount) || 0;
    if (amount <= 0) return;
    const b = this._ensureBucket(this._bucketIndex());
    this.totalCoins += amount;
    b.coins += amount;
  }

  _bucketIndex() {
    return Math.floor((Date.now() - this.startedAt) / (BUCKET_SEC * 1000));
  }

  _formatLabel(idx) {
    const sec = idx * BUCKET_SEC;
    if (sec < 60) return `${sec}s`;
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return s === 0 ? `${m}m` : `${m}:${String(s).padStart(2, '0')}`;
  }

  _ensureBucket(idx) {
    if (idx <= this._lastBucketIdx && this.buckets.length) {
      return this.buckets[this.buckets.length - 1];
    }
    const startIdx = this._lastBucketIdx < 0 ? idx : this._lastBucketIdx + 1;
    const actualStart = Math.max(startIdx, idx - MAX_BUCKETS + 1);
    for (let i = actualStart; i <= idx; i++) {
      this.buckets.push({
        idx: i,
        label: this._formatLabel(i),
        catches: 0,
        coins: 0,
        chests: 0,
        crystals: 0,
      });
    }
    if (this.buckets.length > MAX_BUCKETS) {
      this.buckets.splice(0, this.buckets.length - MAX_BUCKETS);
    }
    this._lastBucketIdx = idx;
    return this.buckets[this.buckets.length - 1];
  }

  tick() {
    this._ensureBucket(this._bucketIndex());
  }

  _accumulateExpected(spotId) {
    const stats = this.store.stats;
    const pool = FISH_BY_SPOT[spotId];
    if (!pool || !pool.length) return;
    const luck = Math.min(3.5, Math.max(0, stats.luckAdd || 0));
    let sumW = 0, wRare = 0, wEpic = 0;
    for (const f of pool) {
      const rIdx = RARITY_ORDER.indexOf(f.rarity);
      const w = f.dropWeight * (rIdx >= 2 ? 1 + luck * 0.35 * (rIdx - 1) : 1);
      sumW += w;
      if (rIdx >= 2) wRare += w;
      if (rIdx >= 3) wEpic += w;
    }
    if (sumW > 0) {
      this.expectedRarePlus += wRare / sumW;
      this.expectedEpicPlus += wEpic / sumW;
    }
    const crownBonus = Math.min(0.75, Math.max(0, stats.crownAdd || 0));
    const exp = 1.55 - crownBonus * 0.35;
    const thresh = Math.max(0.88, 0.982 - crownBonus * 0.12);
    const natC = Math.max(0, Math.min(1, 1 - Math.pow(thresh, 1 / exp)));
    const forcedC = Math.max(0, Math.min(1, stats.forcedCrownChance || 0));
    this.expectedCrown += 1 - (1 - natC) * (1 - forcedC);

    const varMult = Math.max(1, stats.variantMult || 1);
    const unlockAll = !!stats.unlockAllVariants;
    let wNorm = 0, wVar = 0;
    for (const v of VARIANTS) {
      if (v.id === 'normal') wNorm += v.weight;
      else if (!v.unlockTalent || unlockAll) wVar += v.weight * varMult;
    }
    const vTot = wNorm + wVar || 1;
    const pNorm = wNorm / vTot;
    const pOvr = 1 - (1 - (stats.sakugaVariantChance || 0)) * (1 - (stats.eldritchMutateChance || 0));
    this.expectedVariant += (1 - pNorm) + pNorm * pOvr;
    this.naturalCatches += 1;
  }

  recordCatch(res) {
    const { catchObj, value = 0, crystals = 0, eggDropped = false, isNewSpecies = false, perfectFlash = false, source = null } = res || {};
    if (!catchObj?.species) return;
    const sp = catchObj.species;
    const b = this._ensureBucket(this._bucketIndex());

    this.totalCatches += 1;
    this.totalCoins += value;
    this.totalCrystals += crystals;
    if (eggDropped) this.totalEggs += 1;
    if (catchObj.isCrown) this.crownCount += 1;
    this._accumulateExpected(catchObj.spotId || this.store.state.currentSpotId);

    this.rarityCounts[sp.rarity] = (this.rarityCounts[sp.rarity] || 0) + 1;
    const vid = catchObj.variant?.id || 'normal';
    this.variantCounts[vid] = (this.variantCounts[vid] || 0) + 1;
    this.speciesCounts[sp.id] = (this.speciesCounts[sp.id] || 0) + 1;

    b.catches += 1;
    b.coins += value;
    b.crystals += crystals;

    const entry = {
      ts: Date.now(),
      species: sp,
      weight: catchObj.weight,
      isCrown: !!catchObj.isCrown,
      variant: catchObj.variant || VARIANTS[0],
      value,
      crystals,
      perfectFlash: !!perfectFlash,
      isNewSpecies: !!isNewSpecies,
      source,
    };
    this.topCatches.push(entry);
    this.topCatches.sort((a, b) => b.value - a.value);
    if (this.topCatches.length > MAX_TOP_CATCHES) this.topCatches.length = MAX_TOP_CATCHES;

    const isHighlight = isNewSpecies || catchObj.isCrown || vid !== 'normal' || ['epic', 'legendary', 'mythic'].includes(sp.rarity) || eggDropped;
    this.events.unshift({
      kind: eggDropped ? 'egg' : isHighlight ? 'highlight' : 'catch',
      ts: entry.ts,
      species: sp,
      rarity: sp.rarity,
      variant: entry.variant,
      isCrown: entry.isCrown,
      isNewSpecies: entry.isNewSpecies,
      perfectFlash: entry.perfectFlash,
      source,
      value,
      crystals,
    });
    if (this.events.length > MAX_EVENTS) this.events.length = MAX_EVENTS;
  }

  recordChestDrop(ev) {
    const count = ev?.count || 1;
    const b = this._ensureBucket(this._bucketIndex());
    this.totalChests += count;
    b.chests += count;
    this.events.unshift({
      kind: 'chest',
      ts: Date.now(),
      chestId: ev?.chestId,
      count,
      source: ev?.sourceLabel || null,
    });
    if (this.events.length > MAX_EVENTS) this.events.length = MAX_EVENTS;
  }

  getElapsedSec() {
    return Math.max(1, this.activeSec > 0.5 ? this.activeSec : (Date.now() - this.startedAt) / 1000);
  }

  getSessionCPM() {
    return (this.totalCoins / this.getElapsedSec()) * 60;
  }

  getSessionCatchesPerMin() {
    return (this.totalCatches / this.getElapsedSec()) * 60;
  }
}
