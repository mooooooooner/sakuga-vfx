// Unified stat aggregator, slow-burn economy curves, gear scoring, and EPM simulator.

import { RARITY_ORDER, RARITY_META, SPOT_MAP, BAIT_MAP } from '../data/spots.js';
import { SETS, SET_MAP } from '../data/sets.js';
import { SPIRIT_MAP } from '../data/spirits.js';
import { TALENTS, TALENT_MAP } from '../data/talents.js';
import { FISH_BY_SPOT } from '../data/fish.js';

export const MAX_GEAR_LEVEL = 30;

export function getActiveSetCounts(equipped) {
  const counts = {};
  for (const item of Object.values(equipped || {})) {
    if (!item) continue;
    counts[item.setId] = (counts[item.setId] || 0) + 1;
  }
  return counts;
}

export function getActiveSetBonuses(equipped) {
  const counts = getActiveSetCounts(equipped);
  const active = [];
  for (const [setId, count] of Object.entries(counts)) {
    const def = SET_MAP[setId];
    if (!def) continue;
    for (const req of [2, 4, 7]) {
      if (count >= req && def.bonuses[req]) {
        active.push({ setId, setDef: def, req, count, bonus: def.bonuses[req] });
      }
    }
  }
  return active;
}

export function calcGearEffectivePower(item) {
  if (!item) return 0;
  const lv = item.level || 1;
  return Math.round(item.power * (1 + (lv - 1) * 0.14));
}

export function calcUpgradeCost(item, stats = {}) {
  const lv = item.level || 1;
  const rIdx = RARITY_ORDER.indexOf(item.rarity);
  const base = Math.pow(6.2, (item.tier || 1) - 1) * 1150 * (1 + rIdx * 0.42);
  const raw = base * Math.pow(1.46, lv - 1);
  const disc = Math.min(0.45, stats.upgradeDiscount || 0);
  return Math.max(150, Math.round(raw * (1 - disc)));
}

export function calcDismantleDust(item, stats = {}) {
  const rMeta = RARITY_META[item.rarity] || RARITY_META.common;
  const tierMult = Math.pow(1.35, (item.tier || 1) - 1);
  const lvRefund = 1 + ((item.level || 1) - 1) * 0.08;
  return Math.max(2, Math.round(rMeta.dust * tierMult * lvRefund * (stats.dustMult || 1)));
}

export function calcForgeCost(setDef, stats = {}) {
  const disc = 1 - Math.min(0.45, stats.forgeDiscount || 0);
  const dust = Math.round(240 * Math.pow(2.35, setDef.tier - 1) * disc);
  const crystals = setDef.tier >= 2 ? Math.round(12 * Math.pow(2.4, setDef.tier - 2) * disc) : 0;
  return { dust, crystals };
}

export function calcAnglerLevel(totalCatches) {
  // Smooth 28-day progression: Lv1 at 0, Lv2 at 25, Lv7 at ~5k (D1), Lv17 at ~60k (D7), Lv33 at ~400k (D21)
  return 1 + Math.floor(Math.pow(Math.max(0, totalCatches) / 25, 0.36));
}

export function catchesForAnglerLevel(lv) {
  if (lv <= 1) return 0;
  return Math.ceil(Math.pow(lv - 1, 1 / 0.36) * 25);
}

export function calcTotalTalentPoints(state) {
  const lv = calcAnglerLevel(state.stats?.totalCatches || 0);
  const codexVals = Object.values(state.codex || {});
  const uniqueSpecies = codexVals.length;
  const crownSpecies = codexVals.filter((c) => c.crown).length;
  const variantCount = codexVals.reduce((acc, c) => acc + Object.keys(c.variants || {}).length, 0);
  const spotBonus = Math.max(0, (state.unlockedSpots?.length || 1) - 1) * 2;
  // Smoothly paced across 28+ days: 1 at start, 2 in 15m, ~18 by D7, ~32 by D14, ~60 by D28
  return 1
    + Math.floor((lv - 1) * 0.45)
    + Math.floor(uniqueSpecies / 3)
    + Math.floor(crownSpecies / 4)
    + Math.floor(variantCount / 8)
    + spotBonus;
}

export function calcSpentTalentPoints(state) {
  let spent = 0;
  for (const [id, rank] of Object.entries(state.talents || {})) {
    const def = TALENT_MAP[id];
    if (def && rank > 0) spent += def.cost * rank;
  }
  return spent;
}

export function computeStats(state, runtime = {}) {
  const stats = {
    // Multiplicative channels (kept cleanly separated to prevent runaway inflation)
    valueMult: 1,
    gearValuePct: 0,
    speedMult: 1,
    chestRateMult: 1,
    luckAdd: 0,
    crownAdd: 0,
    crownValueAdd: 0,
    variantMult: 1,
    multiChance: 0,
    feverGainMult: 1,
    feverDurationAdd: 0,
    dustMult: 1,
    crystalMult: 1,
    upgradeDiscount: 0,
    forgeDiscount: 0,
    offlineMult: 0.62,
    offlineHoursAdd: 0,
    spiritCdMult: 1,
    eggRateMult: 1,
    helperValueMult: 1,
    extraAffix: 0,
    extraBobbers: 0,
    ghostClones: 0,
    splitMultiplier: 1,
    cdMult: 1,

    // Visual & Mechanic Flags (unlocked by Sets & Keystones!)
    visualTags: new Set(),
    activeSetBonuses: [],
    setCounts: {},
    dominantSetId: null,
    totalPower: 0,

    // Specific mechanic parameters
    iaidoEvery: 0,
    koiPatrolSec: 0,
    toriiEvery: 0,
    cannonBonusFish: 0,
    pirateEvery: 0,
    chainMin: 0,
    chainMax: 0,
    upgradeChance: 0,
    forcedCrownChance: 0,
    overclockMax: 0,
    orbitalSec: 0,
    doubleCastChance: 0,
    tornadoSec: 0,
    extraFishChance: 0,
    whiteholeEvery: 0,
    chestDoubleLoot: false,
    leapChance: 0,
    tentacleSec: 0,
    eldritchMutateChance: 0,
    sakugaVariantChance: 0,
    mangaPanelSec: 0,

    // Talent Keystones
    autoFever: false,
    chainHookChance: 0,
    sakugaFlash: false,
    chestUpgradeChance: 0,
    chestFrenzyEvery: 0,
    mechaHelper: false,
    dualBait: false,
    baitSaveChance: 0,
    offlineBonusChest: false,
    unlockAllVariants: false,
    crossDimRift: false,
    unlockEndless: false,
  };

  // 1. Equipped Gear Stats & Affixes (disciplined additive buckets)
  let totalPower = 0;
  let speedPct = 0;
  let luckPct = 0;
  let chestPct = 0;
  let multiPct = 0;
  let variantPct = 0;
  let crownPct = 0;
  let feverPct = 0;
  let metaValuePct = 0;
  let setValueMult = 1;
  let setSpeedMult = 1;
  let setChestMult = 1;
  let baitChestMult = 1;

  for (const item of Object.values(state.equipped || {})) {
    if (!item) continue;
    const p = calcGearEffectivePower(item);
    totalPower += p;
    const lv = item.level || 1;
    // Slot primary contribution (smooth concave-friendly linear contributions)
    if (item.slot === 'rod') stats.gearValuePct += 0.04 + (lv - 1) * 0.008 + (item.tier - 1) * 0.03;
    if (item.slot === 'reel') speedPct += 0.04 + (lv - 1) * 0.006 + (item.tier - 1) * 0.02;
    if (item.slot === 'line') multiPct += 0.02 + (lv - 1) * 0.003 + (item.tier - 1) * 0.01;
    if (item.slot === 'bobber') luckPct += 0.06 + (lv - 1) * 0.010 + (item.tier - 1) * 0.04;
    if (item.slot === 'hook') stats.gearValuePct += 0.03 + (lv - 1) * 0.006 + (item.tier - 1) * 0.02;
    if (item.slot === 'hat') stats.gearValuePct += 0.05 + (lv - 1) * 0.009 + (item.tier - 1) * 0.035;
    if (item.slot === 'creel') chestPct += 0.04 + (lv - 1) * 0.008 + (item.tier - 1) * 0.03;

    for (const af of item.affixes || []) {
      const v = (af.value / 100) * (1 + Math.floor((lv - 1) / 5) * 0.12);
      if (af.id === 'valuePct') stats.gearValuePct += v;
      if (af.id === 'speedPct') speedPct += v;
      if (af.id === 'luckPct') luckPct += v;
      if (af.id === 'chestPct') chestPct += v;
      if (af.id === 'multiPct') multiPct += v;
      if (af.id === 'variantPct') variantPct += v;
      if (af.id === 'crownPct') crownPct += v;
      if (af.id === 'feverPct') feverPct += v;
    }
  }

  stats.totalPower = totalPower;
  // Smooth concave power scaling so every upgrade feels rewarding without exponential blowup
  const powerMult = 1 + Math.pow(totalPower, 0.44) * 0.022;
  stats.luckAdd += luckPct;
  stats.multiChance += Math.min(0.40, multiPct);
  stats.crownAdd += crownPct;
  stats.feverGainMult *= 1 + feverPct;

  // 2. Active Set Bonuses (2 / 4 / 7 pieces)
  stats.setCounts = getActiveSetCounts(state.equipped);
  stats.activeSetBonuses = getActiveSetBonuses(state.equipped);
  let bestCount = 0;
  for (const [sid, cnt] of Object.entries(stats.setCounts)) {
    if (cnt > bestCount) {
      bestCount = cnt;
      stats.dominantSetId = sid;
    }
  }

  for (const entry of stats.activeSetBonuses) {
    const b = entry.bonus;
    if (b.visualTag) stats.visualTags.add(b.visualTag);
    const m = b.mods || {};
    if (m.valueMult) setValueMult *= m.valueMult;
    if (m.speedMult) setSpeedMult *= m.speedMult;
    if (m.chestRateMult) setChestMult *= m.chestRateMult;
    if (m.luckAdd) stats.luckAdd += m.luckAdd;
    if (m.crownAdd) stats.crownAdd += m.crownAdd;
    if (m.variantMult) variantPct += (m.variantMult - 1);
    if (m.offlineMult) stats.offlineMult *= m.offlineMult;
    if (m.crystalMult) stats.crystalMult *= m.crystalMult;
    if (m.extraBobbers) stats.extraBobbers += m.extraBobbers;
    if (m.iaidoEvery) stats.iaidoEvery = m.iaidoEvery;
    if (m.koiPatrolSec) stats.koiPatrolSec = m.koiPatrolSec;
    if (m.toriiEvery) stats.toriiEvery = m.toriiEvery;
    if (m.cannonBonusFish) stats.cannonBonusFish += m.cannonBonusFish;
    if (m.pirateEvery) stats.pirateEvery = m.pirateEvery;
    if (m.chainMin) { stats.chainMin = m.chainMin; stats.chainMax = m.chainMax; }
    if (m.upgradeChance) stats.upgradeChance = Math.max(stats.upgradeChance, m.upgradeChance);
    if (m.forcedCrownChance) stats.forcedCrownChance = Math.max(stats.forcedCrownChance, m.forcedCrownChance);
    if (m.ghostClones) stats.ghostClones = Math.max(stats.ghostClones, m.ghostClones);
    if (m.overclockMax) stats.overclockMax = Math.max(stats.overclockMax, m.overclockMax);
    if (m.orbitalSec) stats.orbitalSec = m.orbitalSec;
    if (m.doubleCastChance) stats.doubleCastChance = Math.max(stats.doubleCastChance, m.doubleCastChance);
    if (m.tornadoSec) stats.tornadoSec = m.tornadoSec;
    if (m.extraFishChance) stats.extraFishChance = Math.max(stats.extraFishChance, m.extraFishChance);
    if (m.whiteholeEvery) stats.whiteholeEvery = m.whiteholeEvery;
    if (m.splitMultiplier) stats.splitMultiplier = Math.max(stats.splitMultiplier, m.splitMultiplier);
    if (m.chestDoubleLoot) stats.chestDoubleLoot = true;
    if (m.leapChance) stats.leapChance = Math.max(stats.leapChance, m.leapChance);
    if (m.tentacleSec) stats.tentacleSec = m.tentacleSec;
    if (m.eldritchMutateChance) stats.eldritchMutateChance = Math.max(stats.eldritchMutateChance, m.eldritchMutateChance);
    if (m.sakugaVariantChance) stats.sakugaVariantChance = Math.max(stats.sakugaVariantChance, m.sakugaVariantChance);
    if (m.cdMult) stats.cdMult *= m.cdMult;
    if (m.mangaPanelSec) stats.mangaPanelSec = m.mangaPanelSec;
  }

  // 3. Active Spirits Passives (up to 3 deployed, additive into stat buckets)
  for (const spId of state.activeSpirits || []) {
    const def = SPIRIT_MAP[spId];
    const owned = state.spirits?.[spId];
    if (!def || !owned) continue;
    const p = def.passive(owned.stars || 1);
    if (p.speedMult) speedPct += (p.speedMult - 1);
    if (p.chestRateMult) chestPct += (p.chestRateMult - 1);
    if (p.valueMult) metaValuePct += (p.valueMult - 1);
    if (p.luckAdd) stats.luckAdd += p.luckAdd;
    if (p.offlineMult) stats.offlineMult *= p.offlineMult;
    if (p.dustMult) stats.dustMult *= p.dustMult;
    if (p.variantMult) variantPct += (p.variantMult - 1);
    if (p.crystalMult) stats.crystalMult *= p.crystalMult;
  }

  // 4. Talent Tree Nodes & Keystones (additive into stat buckets)
  for (const tDef of TALENTS) {
    const rank = state.talents?.[tDef.id] || 0;
    if (rank <= 0) continue;
    const eff = tDef.effect(rank);
    if (eff.valueMult) metaValuePct += (eff.valueMult - 1);
    if (eff.speedMult) speedPct += (eff.speedMult - 1);
    if (eff.feverGainMult) stats.feverGainMult *= eff.feverGainMult;
    if (eff.feverDurationAdd) stats.feverDurationAdd += eff.feverDurationAdd;
    if (eff.chestRateMult) chestPct += (eff.chestRateMult - 1);
    if (eff.upgradeDiscount) stats.upgradeDiscount += eff.upgradeDiscount;
    if (eff.dustMult) stats.dustMult *= eff.dustMult;
    if (eff.luckAdd) stats.luckAdd += eff.luckAdd;
    if (eff.offlineMult) stats.offlineMult *= eff.offlineMult;
    if (eff.offlineHoursAdd) stats.offlineHoursAdd += eff.offlineHoursAdd;
    if (eff.spiritCdMult) stats.spiritCdMult *= eff.spiritCdMult;
    if (eff.eggRateMult) stats.eggRateMult *= eff.eggRateMult;
    if (eff.helperValueMult) stats.helperValueMult *= eff.helperValueMult;
    if (eff.crownAdd) stats.crownAdd += eff.crownAdd;
    if (eff.crownValueAdd) stats.crownValueAdd += eff.crownValueAdd;
    if (eff.crystalMult) stats.crystalMult *= eff.crystalMult;
    if (eff.variantMult) variantPct += (eff.variantMult - 1);
    if (eff.extraAffix) stats.extraAffix += eff.extraAffix;
    if (eff.forgeDiscount) stats.forgeDiscount += eff.forgeDiscount;
    if (eff.autoFever) stats.autoFever = true;
    if (eff.chainHookChance) stats.chainHookChance += eff.chainHookChance;
    if (eff.sakugaFlash) stats.sakugaFlash = true;
    if (eff.chestUpgradeChance) stats.chestUpgradeChance += eff.chestUpgradeChance;
    if (eff.chestFrenzyEvery) stats.chestFrenzyEvery = eff.chestFrenzyEvery;
    if (eff.mechaHelper) stats.mechaHelper = true;
    if (eff.dualBait) stats.dualBait = true;
    if (eff.baitSaveChance) stats.baitSaveChance += eff.baitSaveChance;
    if (eff.offlineBonusChest) stats.offlineBonusChest = true;
    if (eff.unlockAllVariants) stats.unlockAllVariants = true;
    if (eff.crossDimRift) stats.crossDimRift = true;
    if (eff.unlockEndless) stats.unlockEndless = true;
  }

  // 5. Active Baits
  const maxBaits = stats.dualBait ? 2 : 1;
  const activeBaits = (state.activeBaits || []).slice(0, maxBaits);
  for (const bid of activeBaits) {
    if ((state.baits?.[bid] || 0) <= 0) continue;
    const b = BAIT_MAP[bid];
    if (!b) continue;
    const m = b.mods;
    if (m.luckAdd) stats.luckAdd += m.luckAdd;
    if (m.crownAdd) stats.crownAdd += m.crownAdd;
    if (m.chestRateMult) baitChestMult *= m.chestRateMult;
    if (m.variantMult) variantPct += (m.variantMult - 1);
    if (m.valueMult) metaValuePct += (m.valueMult - 1);
    if (m.speedMult) speedPct += (m.speedMult - 1);
    if (m.feverMult) stats.feverGainMult *= m.feverMult;
  }

  // 6. Codex Permanent Collection Bonus (+1% species, +1.5% crown, +2% variant)
  const codexList = Object.values(state.codex || {});
  const codexValueBonus = 1
    + codexList.length * 0.01
    + codexList.filter((c) => c.crown).length * 0.015
    + codexList.reduce((a, c) => a + Object.keys(c.variants || {}).length, 0) * 0.02;
  stats.codexValueBonus = codexValueBonus;

  // Assemble clean disciplined multiplicative channels (no runaway inflation!)
  stats.valueMult = powerMult * (1 + stats.gearValuePct + metaValuePct) * setValueMult * codexValueBonus;
  stats.speedMult = (1 + speedPct) * setSpeedMult;
  stats.chestRateMult = (1 + chestPct) * setChestMult * baitChestMult;
  stats.variantMult = 1 + variantPct;
  stats.offlineMult = Math.min(1.0, stats.offlineMult);

  // 7. Endless Depth Bonus (Spot 6 Endgame)
  const depth = stats.unlockEndless ? Math.max(0, state.endlessDepth || 0) : 0;
  if (depth > 0) {
    stats.valueMult *= 1 + depth * 0.18;
    stats.variantMult *= 1 + depth * 0.08;
    stats.luckAdd += depth * 0.05;
    stats.speedMult *= Math.max(0.55, 1 - depth * 0.012); // Deeper water = heavier fight!
  }

  // 8. Live Runtime Buffs (Fever, Chrono Moth, Cyber Overclock)
  if (runtime.feverActive) {
    stats.speedMult *= 1.65;
    stats.valueMult *= 1.35;
  }
  if (runtime.chronoActive) {
    stats.speedMult *= 1.60;
  }
  if (runtime.overclockStacks > 0 && stats.overclockMax > 0) {
    const s = Math.min(runtime.overclockStacks, stats.overclockMax);
    stats.speedMult *= 1 + s * 0.05;
    stats.valueMult *= 1 + s * 0.05;
  }

  // Smooth soft-cap speed toward 4.5x ceiling so Sakuga animations stay dramatic & crisp
  const rawSpd = Math.max(0.5, stats.speedMult);
  stats.effectiveSpeed = rawSpd <= 2.2
    ? rawSpd
    : 2.2 + 2.3 * (1 - Math.exp(-(rawSpd - 2.2) / 2.2));

  return stats;
}

export function calcFishValue(catchObj, stats, spotId = null) {
  const sid = spotId || catchObj.spotId || 'spot1';
  const spot = SPOT_MAP[sid] || SPOT_MAP.spot1;
  const rMeta = RARITY_META[catchObj.species.rarity] || RARITY_META.common;
  const [minW, maxW] = catchObj.species.weightRange;
  const normW = maxW > minW ? (catchObj.weight - minW) / (maxW - minW) : 0.5;
  const weightMult = 0.85 + Math.max(0, normW) * 0.45;
  const crownMult = catchObj.isCrown ? 1.55 + (stats.crownValueAdd || 0) : 1.0;
  const variantMult = catchObj.variant?.mult || 1.0;
  const gildedMult = catchObj.gilded ? 1.8 : 1.0;
  const overchargeMult = catchObj.overcharged ? 1.22 : 1.0;

  const raw = spot.baseValue
    * catchObj.species.valueMult
    * rMeta.mult
    * weightMult
    * crownMult
    * variantMult
    * gildedMult
    * overchargeMult
    * stats.valueMult;

  return Math.max(1, Math.round(raw));
}

export function calcExpectedEPM(state, stats, runtime = {}) {
  const spot = SPOT_MAP[state.currentSpotId] || SPOT_MAP.spot1;
  const pool = FISH_BY_SPOT[spot.id] || [];
  const luck = Math.min(3.5, Math.max(0, stats.luckAdd || 0));
  const crownBonus = Math.min(0.75, Math.max(0, stats.crownAdd || 0));
  const exp = 1.55 - crownBonus * 0.35;
  const thresh = Math.max(0.88, 0.982 - crownBonus * 0.12);
  const natCrown = Math.max(0, Math.min(1, 1 - Math.pow(thresh, 1 / exp)));
  const forcedCrown = Math.max(0, Math.min(1, stats.forcedCrownChance || 0));
  const totalCrown = 1 - (1 - natCrown) * (1 - forcedCrown);
  const avgWeight = 0.85 + 0.45 * ((1 - forcedCrown) * (1 / (1 + exp)) + forcedCrown * 0.97);
  const avgCrownMult = 1 + totalCrown * (0.55 + (stats.crownValueAdd || 0));
  const overchargeMult = stats.visualTags?.has('thunderstorm') ? 1.22 : 1.0;

  let sumW = 0;
  let weightedVal = 0;
  for (const f of pool) {
    const rIdx = RARITY_ORDER.indexOf(f.rarity);
    const w = f.dropWeight * (rIdx >= 2 ? 1 + luck * 0.35 * (rIdx - 1) : 1);
    sumW += w;
    weightedVal += w * spot.baseValue * f.valueMult * RARITY_META[f.rarity].mult * avgWeight * avgCrownMult * overchargeMult * stats.valueMult;
  }
  const avgFishVal = sumW > 0 ? weightedVal / sumW : spot.baseValue;
  const effSpd = Math.max(0.6, stats.effectiveSpeed);
  const overheadSec = 1.35 / Math.sqrt(effSpd);
  const cycleSec = Math.max(1.45, spot.baseCastTime / effSpd + overheadSec);
  const parallelLines = 1
    + (stats.extraBobbers || 0) * 0.78
    + (stats.ghostClones || 0) * 0.25
    + (stats.mechaHelper ? 0.35 : 0);
  const procBonusPerCast = 1
    + (stats.multiChance || 0)
    + (stats.chainHookChance || 0) * 2.5
    + (stats.extraFishChance || 0)
    + (stats.chainMin > 0 ? (stats.chainMin + (stats.chainMax || stats.chainMin)) * 0.5 : 0)
    + (stats.cannonBonusFish > 0 ? 0.30 : 0)
    + (stats.doubleCastChance || 0) * 0.55;
  const periodicCpm = (stats.orbitalSec > 0 ? (60 / stats.orbitalSec) * 5 : 0)
    + (stats.tornadoSec > 0 ? 60 / stats.tornadoSec : 0)
    + (stats.tentacleSec > 0 ? 60 / stats.tentacleSec : 0)
    + (stats.mangaPanelSec > 0 ? (60 / stats.mangaPanelSec) * 4 : 0);
  const catchesPerMin = (60 / cycleSec) * parallelLines * procBonusPerCast * (stats.splitMultiplier || 1) + periodicCpm;
  const coinsPerMin = catchesPerMin * avgFishVal;
  const radarMult = (runtime.radarBuffCasts || 0) > 0 ? 1.85 : 1.0;
  const effChestChance = runtime.frenzyActive
    ? 0.25
    : Math.min(0.18, spot.chestDropRate * stats.chestRateMult * radarMult);
  const chestsPerMin = catchesPerMin * effChestChance;
  return { catchesPerMin, coinsPerMin, chestsPerMin, cycleSec };
}

export function canUnlockSpot(state, spot) {
  if (state.unlockedSpots.includes(spot.id)) return { ok: true, already: true };
  const uniqueSpecies = Object.keys(state.codex || {}).length;
  const catches = state.stats?.totalCatches || 0;
  let power = 0;
  for (const item of Object.values(state.equipped || {})) {
    if (item) power += calcGearEffectivePower(item);
  }
  const reqPower = spot.unlock.power || 0;
  const hasCoins = state.coins >= spot.unlock.coins;
  const hasCatches = catches >= spot.unlock.catches;
  const hasSpecies = uniqueSpecies >= spot.unlock.species;
  const hasPower = power >= reqPower;
  return {
    ok: hasCoins && hasCatches && hasSpecies && hasPower,
    already: false,
    hasCoins,
    hasCatches,
    hasSpecies,
    hasPower,
    uniqueSpecies,
    catches,
    power,
    reqPower,
  };
}
