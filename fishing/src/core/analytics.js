// Pure, zero-DOM Analytics & Probability Engine for 《Koma 异界垂钓录》.
// Mirrors the exact runtime math in economy.js, rng.js, and fishingLoop.js.

import { RARITY_ORDER, RARITY_META, SPOTS, SPOT_MAP, CHESTS, CHEST_MAP, BAIT_MAP } from '../data/spots.js';
import { FISH_LIST, FISH_MAP, FISH_BY_SPOT, VARIANTS } from '../data/fish.js';
import { SETS, SET_MAP, GEAR_SLOTS } from '../data/sets.js';
import { SPIRITS, SPIRIT_MAP } from '../data/spirits.js';
import { TALENTS } from '../data/talents.js';
import {
  calcAnglerLevel, catchesForAnglerLevel,
  calcTotalTalentPoints, calcSpentTalentPoints,
  calcGearEffectivePower, computeStats, calcExpectedEPM,
} from './economy.js';
import { clamp } from './format.js';

export const ANGLER_TITLES = [
  { minLv: 1,  title: '垂钓见习猫', tier: 'I',   tone: '#6b7294', badge: '🐾' },
  { minLv: 4,  title: '苇塘挥竿手', tier: 'II',  tone: '#24a673', badge: '🎋' },
  { minLv: 8,  title: '碧湾逐浪客', tier: 'III', tone: '#2f8df6', badge: '🌊' },
  { minLv: 13, title: '深渊寻宝猫', tier: 'IV',  tone: '#42b8c9', badge: '⚓' },
  { minLv: 19, title: '云港霓虹钓师', tier: 'V', tone: '#8a4fff', badge: '⚡' },
  { minLv: 26, title: '星轨观测宗师', tier: 'VI', tone: '#eb8c1a', badge: '✨' },
  { minLv: 34, title: '旧日垂钓圣猫', tier: 'VII', tone: '#ff3377', badge: '👁️' },
  { minLv: 44, title: '次元作画至尊', tier: 'S+', tone: '#1d1a4a', badge: '👑' },
];

export function getAnglerRank(level) {
  let cur = ANGLER_TITLES[0];
  let next = null;
  for (let i = 0; i < ANGLER_TITLES.length; i++) {
    if (level >= ANGLER_TITLES[i].minLv) {
      cur = ANGLER_TITLES[i];
      next = ANGLER_TITLES[i + 1] || null;
    }
  }
  return { ...cur, next };
}

export function getAnglerLevelInfo(totalCatches, catchesPerMin = 0) {
  const catches = Math.max(0, Math.floor(totalCatches || 0));
  const level = calcAnglerLevel(catches);
  const curLvReq = catchesForAnglerLevel(level);
  const nextLvReq = catchesForAnglerLevel(level + 1);
  const span = Math.max(1, nextLvReq - curLvReq);
  const inLevel = Math.max(0, catches - curLvReq);
  const remaining = Math.max(0, nextLvReq - catches);
  const progress = clamp(inLevel / span, 0, 1);
  const etaSec = catchesPerMin > 0 ? (remaining / catchesPerMin) * 60 : null;
  const rank = getAnglerRank(level);

  // Build level progression curve from Lv.1 to max(20, level + 8)
  const maxCurveLv = Math.max(20, level + 8);
  const curve = [];
  for (let lv = 1; lv <= maxCurveLv; lv++) {
    // Sample compactly when level grows very high
    if (maxCurveLv > 28 && lv > 1 && lv < maxCurveLv && lv !== level && lv !== level + 1 && lv % 2 !== 0) {
      continue;
    }
    curve.push({
      level: lv,
      catches: catchesForAnglerLevel(lv),
      isCurrent: lv === level,
      isNext: lv === level + 1,
      tpEarned: 1 + Math.floor((lv - 1) * 0.45),
    });
  }

  return {
    level,
    catches,
    curLvReq,
    nextLvReq,
    span,
    inLevel,
    remaining,
    progress,
    etaSec,
    rank,
    curve,
  };
}

export function getTalentPointBreakdown(state) {
  const totalCatches = state.stats?.totalCatches || 0;
  const lv = calcAnglerLevel(totalCatches);
  const codexVals = Object.values(state.codex || {});
  const uniqueSpecies = codexVals.length;
  const crownSpecies = codexVals.filter((c) => c.crown).length;
  const variantCount = codexVals.reduce((acc, c) => acc + Object.keys(c.variants || {}).length, 0);
  const unlockedSpots = state.unlockedSpots?.length || 1;

  const base = 1;
  const fromLevel = Math.floor((lv - 1) * 0.45);
  const fromSpecies = Math.floor(uniqueSpecies / 3);
  const fromCrowns = Math.floor(crownSpecies / 4);
  const fromVariants = Math.floor(variantCount / 8);
  const fromSpots = Math.max(0, unlockedSpots - 1) * 2;
  const total = calcTotalTalentPoints(state);
  const spent = calcSpentTalentPoints(state);
  const available = Math.max(0, total - spent);

  // Next level that grants +1 TP
  let nextTpLv = lv + 1;
  while (Math.floor((nextTpLv - 1) * 0.45) <= fromLevel && nextTpLv < lv + 10) nextTpLv++;

  const nextSpeciesTarget = (fromSpecies + 1) * 3;
  const nextCrownTarget = (fromCrowns + 1) * 4;
  const nextVariantTarget = (fromVariants + 1) * 8;

  return {
    total,
    spent,
    available,
    sources: [
      { id: 'base',     label: '启程初始', value: base,         tone: 'soft',  sub: '建档赠送 1 点' },
      { id: 'level',    label: '垂钓等级', value: fromLevel,    tone: 'pri',   sub: `Lv.${lv}（每级 +0.45 点）` },
      { id: 'species',  label: '图鉴物种', value: fromSpecies,  tone: 'green', sub: `${uniqueSpecies} 种（每 3 种 +1 点）` },
      { id: 'crowns',   label: '皇冠巨物', value: fromCrowns,   tone: 'amber', sub: `${crownSpecies} 冠（每 4 冠 +1 点）` },
      { id: 'variants', label: '异色变异', value: fromVariants, tone: 'acc',   sub: `${variantCount} 种变异（每 8 种 +1 点）` },
      { id: 'spots',    label: '钓点解锁', value: fromSpots,    tone: 'cyan',  sub: `${unlockedSpots} 处（每解锁新钓点 +2 点）` },
    ],
    milestones: {
      nextTpLevel: nextTpLv,
      nextTpLevelCatches: catchesForAnglerLevel(nextTpLv),
      uniqueSpecies,
      nextSpeciesTarget,
      speciesRem: Math.max(0, nextSpeciesTarget - uniqueSpecies),
      crownSpecies,
      nextCrownTarget,
      crownRem: Math.max(0, nextCrownTarget - crownSpecies),
      variantCount,
      nextVariantTarget,
      variantRem: Math.max(0, nextVariantTarget - variantCount),
    },
  };
}

/**
 * Non-destructive What-If simulator: returns { stats, runtime, isSimulated, activeLabels }
 */
export function computeSimulatedStats(state, runtime = {}, sim = {}) {
  const mode = sim.mode || 'live'; // 'live' | 'bare'
  const activeLabels = [];
  let simState = state;
  let simRt = { ...runtime };

  if (mode === 'bare') {
    simState = {
      ...state,
      equipped: { rod: null, reel: null, line: null, bobber: null, hook: null, hat: null, creel: null },
      activeSpirits: [],
      talents: {},
      activeBaits: [],
      codex: {},
      endlessDepth: 0,
    };
    simRt = { ...runtime, feverActive: false, chronoActive: false, frenzyActive: false, overclockStacks: 0, radarBuffCasts: 0, quantumScanCasts: 0 };
    activeLabels.push('基础裸装零加成');
  }

  // Clone mutable sub-fields only if toggling simulated extras
  const extraBaits = [];
  if (sim.baitGiant)  { extraBaits.push('bait_giant'); activeLabels.push('巨物王饵'); }
  if (sim.baitChest)  { extraBaits.push('bait_chest'); activeLabels.push('寻宝磁饵'); }
  if (sim.baitMutant) { extraBaits.push('bait_mutant'); activeLabels.push('星界异变饵'); }
  if (sim.baitTurbo)  { extraBaits.push('bait_turbo'); activeLabels.push('超频火箭饵'); }

  if (extraBaits.length || sim.unlockVariants) {
    const nextBaits = { ...(simState.baits || {}) };
    for (const bid of extraBaits) nextBaits[bid] = Math.max(1, nextBaits[bid] || 0);
    const mergedActiveBaits = [...new Set([...(simState.activeBaits || []), ...extraBaits])];
    const nextTalents = { ...(simState.talents || {}) };
    if (sim.unlockVariants) {
      nextTalents.eye_variant = 1;
      activeLabels.push('异色观测者');
    }
    simState = {
      ...simState,
      baits: nextBaits,
      activeBaits: mergedActiveBaits,
      talents: nextTalents,
    };
  }

  if (sim.fever) { simRt.feverActive = true; activeLabels.push('FEVER狂热'); }
  if (sim.radarBuff) { simRt.radarBuffCasts = Math.max(1, simRt.radarBuffCasts || 0); activeLabels.push('声呐雷达波'); }
  if (sim.quantumScan) { simRt.quantumScanCasts = Math.max(1, simRt.quantumScanCasts || 0); activeLabels.push('量子扫描×5'); }
  if (sim.frenzy) { simRt.frenzyActive = true; activeLabels.push('宝箱狂潮'); }

  let stats = computeStats(simState, simRt);

  // If extra baits exceed normal slot cap in simulator, re-run cleanly via additive speed/luck/variant buckets!
  if (extraBaits.length > 0 && !stats.dualBait) {
    if (extraBaits.length <= 2) {
      const altState = { ...simState, talents: { ...(simState.talents || {}), auto_dual_bait: 1 } };
      stats = computeStats(altState, simRt);
    } else {
      const baseActive = new Set((simState.activeBaits || []).slice(0, 1));
      const clone = { ...stats };
      let extraSpeedPct = 0;
      let extraVariantPct = 0;
      for (const bid of extraBaits) {
        if (baseActive.has(bid)) continue;
        const m = BAIT_MAP[bid]?.mods || {};
        if (m.luckAdd) clone.luckAdd += m.luckAdd;
        if (m.crownAdd) clone.crownAdd += m.crownAdd;
        if (m.chestRateMult) clone.chestRateMult *= m.chestRateMult;
        if (m.variantMult) extraVariantPct += (m.variantMult - 1);
        if (m.valueMult) clone.valueMult *= m.valueMult;
        if (m.speedMult) extraSpeedPct += (m.speedMult - 1);
        if (m.feverMult) clone.feverGainMult *= m.feverMult;
      }
      if (extraVariantPct > 0) clone.variantMult += extraVariantPct;
      if (extraSpeedPct > 0) {
        clone.speedMult *= 1 + extraSpeedPct;
        const rawSpd = Math.max(0.5, clone.speedMult);
        clone.effectiveSpeed = rawSpd <= 2.2
          ? rawSpd
          : 2.2 + 2.3 * (1 - Math.exp(-(rawSpd - 2.2) / 2.2));
      }
      stats = clone;
    }
  }

  if (sim.quantumScan) {
    stats = { ...stats, variantMult: stats.variantMult * 5, _quantumScanApplied: true };
  }

  return {
    stats,
    state: simState,
    runtime: simRt,
    isSimulated: mode === 'bare' || activeLabels.length > 0,
    activeLabels,
  };
}

/**
 * Exact crown giant probability matching rng.js lines 46-55.
 */
export function calcExactCrownProb(stats) {
  const crownBonus = clamp(stats.crownAdd || 0, 0, 0.75);
  const exp = 1.55 - crownBonus * 0.35;
  const thresh = Math.max(0.88, 0.982 - crownBonus * 0.12);
  const naturalProb = clamp(1 - Math.pow(thresh, 1 / exp), 0, 1);
  const forced = clamp(stats.forcedCrownChance || 0, 0, 1);
  const totalProb = 1 - (1 - naturalProb) * (1 - forced);
  return { naturalProb, forcedProb: forced, totalProb, thresh, exp };
}

/**
 * Exact variant probabilities matching rng.js lines 58-76.
 */
export function calcExactVariantProbs(stats) {
  const varMult = Math.max(1, stats.variantMult || 1);
  const unlockAll = !!stats.unlockAllVariants;
  const weights = VARIANTS.map((v) => {
    if (v.id === 'normal') return v.weight;
    if (v.unlockTalent && !unlockAll) return 0;
    return v.weight * varMult;
  });
  const totalW = weights.reduce((a, b) => a + b, 0) || 1;
  const probs = {};
  VARIANTS.forEach((v, i) => {
    probs[v.id] = weights[i] / totalW;
  });

  const pNorm = probs.normal;
  const pSakugaOvr = clamp(stats.sakugaVariantChance || 0, 0, 1);
  const pEldritchOvr = clamp(stats.eldritchMutateChance || 0, 0, 1);
  const addSakuga = pNorm * pSakugaOvr;
  const addEldritch = pNorm * (1 - pSakugaOvr) * pEldritchOvr;
  probs.sakuga += addSakuga;
  probs.eldritch += addEldritch;
  probs.normal = Math.max(0, pNorm - addSakuga - addEldritch);

  const list = VARIANTS.map((v) => ({
    ...v,
    unlocked: !v.unlockTalent || unlockAll || (v.id === 'sakuga' && pSakugaOvr > 0) || (v.id === 'eldritch' && pEldritchOvr > 0),
    prob: probs[v.id],
    oneIn: probs[v.id] > 0 ? 1 / probs[v.id] : Infinity,
  }));

  const avgVariantMult = list.reduce((acc, v) => acc + v.prob * v.mult, 0);
  const anyVariantProb = Math.max(0, 1 - probs.normal);
  return { list, map: probs, avgVariantMult, anyVariantProb, unlockAll };
}

/**
 * Exact spot fish, rarity, chest, egg, crystal & EV probabilities.
 */
export function computeSpotProbabilities(spotId, state, stats, runtime = {}, opts = {}) {
  const spot = SPOT_MAP[spotId] || SPOT_MAP.spot1;
  const pool = FISH_BY_SPOT[spot.id] || [];
  const luck = Math.min(3.5, Math.max(0, stats.luckAdd || 0));
  const effStats = (runtime.quantumScanCasts || 0) > 0 && !stats._quantumScanApplied
    ? { ...stats, variantMult: stats.variantMult * 5, _quantumScanApplied: true }
    : stats;

  const rawWeights = pool.map((f) => {
    const rIdx = RARITY_ORDER.indexOf(f.rarity);
    const luckBoost = rIdx >= 2 ? 1 + luck * 0.35 * (rIdx - 1) : 1;
    return f.dropWeight * luckBoost;
  });
  const totalW = rawWeights.reduce((a, b) => a + b, 0) || 1;
  const baseProbs = rawWeights.map((w) => w / totalW);

  const pLeap = clamp(effStats.leapChance || 0, 0, 1);
  const pUpg = (1 - pLeap) * clamp(effStats.upgradeChance || 0, 0, 1);
  const pStay = 1 - pLeap - pUpg;

  const finalProbs = new Array(pool.length).fill(0);
  const applyShift = (srcIdx, mass, deltaTier) => {
    if (mass <= 0) return;
    if (deltaTier === 0) {
      finalProbs[srcIdx] += mass;
      return;
    }
    const curIdx = RARITY_ORDER.indexOf(pool[srcIdx].rarity);
    const targetIdx = Math.min(RARITY_ORDER.length - 1, curIdx + deltaTier);
    const betterIdxs = [];
    for (let j = 0; j < pool.length; j++) {
      if (RARITY_ORDER.indexOf(pool[j].rarity) >= targetIdx) betterIdxs.push(j);
    }
    if (!betterIdxs.length) {
      finalProbs[srcIdx] += mass;
      return;
    }
    const share = mass / betterIdxs.length;
    for (const j of betterIdxs) finalProbs[j] += share;
  };

  for (let i = 0; i < pool.length; i++) {
    applyShift(i, baseProbs[i] * pStay, 0);
    applyShift(i, baseProbs[i] * pUpg, 1);
    applyShift(i, baseProbs[i] * pLeap, 2);
  }

  // Exact Crown, Variant & Weight*Crown covariance expectation!
  const crown = calcExactCrownProb(effStats);
  const variants = calcExactVariantProbs(effStats);
  const crownValMul = 1.55 + (effStats.crownValueAdd || 0);
  // Natural non-crown mean U^exp on [0, thresh] and crown mean on [thresh, 1]
  const uNat = 1 / (1 + crown.exp);
  const pForced = crown.forcedProb;
  const pNatC = (1 - pForced) * crown.naturalProb;
  const pNonC = Math.max(0, 1 - crown.totalProb);
  const wForced = 0.85 + 0.45 * 0.97;
  const wNatC = 0.85 + 0.45 * (0.5 * (crown.thresh + 1));
  const wNonC = 0.85 + 0.45 * Math.max(0, Math.min(crown.thresh * 0.9, (uNat - crown.naturalProb * (0.5 * (crown.thresh + 1))) / Math.max(0.01, 1 - crown.naturalProb)));
  const avgWeightCrownMult = pNonC * wNonC + (pNatC * wNatC + pForced * wForced) * crownValMul;
  const overchargeMult = effStats.visualTags?.has('thunderstorm') ? 1.22 : 1.0;

  const rarityProbs = Object.fromEntries(RARITY_ORDER.map((r) => [r, 0]));
  const fishRows = pool.map((f, i) => {
    const p = finalProbs[i];
    rarityProbs[f.rarity] += p;
    const rMeta = RARITY_META[f.rarity];
    const baseSingleVal = spot.baseValue * f.valueMult * rMeta.mult * wNonC * overchargeMult * effStats.valueMult;
    const avgSingleVal = spot.baseValue * f.valueMult * rMeta.mult * avgWeightCrownMult * overchargeMult * effStats.valueMult * variants.avgVariantMult;
    const evPerCatch = p * avgSingleVal;
    const crystalBase = f.rarity === 'mythic' ? 8 : f.rarity === 'legendary' ? 3 : f.rarity === 'epic' ? 1 : 0;
    const expectedCrystal = crystalBase > 0 ? Math.max(1, Math.round(crystalBase * (effStats.crystalMult || 1))) : 0;
    return {
      fish: f,
      rarityMeta: rMeta,
      baseProb: baseProbs[i],
      prob: p,
      oneIn: p > 0 ? 1 / p : Infinity,
      baseSingleVal,
      avgSingleVal,
      evPerCatch,
      expectedCrystal,
      evCrystal: p * expectedCrystal,
      discovered: !!state.codex?.[f.id],
      codexRec: state.codex?.[f.id] || null,
    };
  });

  const totalEvPerCatch = fishRows.reduce((a, r) => a + r.evPerCatch, 0) || 1;
  const totalEvCrystalPerCatch = fishRows.reduce((a, r) => a + r.evCrystal, 0);
  for (const r of fishRows) {
    r.evShare = r.evPerCatch / totalEvPerCatch;
  }

  const radarMult = (runtime.radarBuffCasts || 0) > 0 ? 1.85 : 1.0;
  const chestChance = runtime.frenzyActive
    ? 0.25
    : Math.min(0.18, spot.chestDropRate * effStats.chestRateMult * radarMult);
  const chestOneIn = chestChance > 0 ? 1 / chestChance : Infinity;

  // Spirit egg drop rate per catch (respects maxBaits slot cap and increments catchesSinceEgg before roll!)
  const catchesSinceEgg = state.counters?.catchesSinceEgg || 0;
  const maxBaits = effStats.dualBait ? 2 : 1;
  const activeBaits = (state.activeBaits || []).filter((bid) => (state.baits?.[bid] || 0) > 0).slice(0, maxBaits);
  const baitEggAdd = activeBaits.includes('bait_chest')
    ? (BAIT_MAP.bait_chest.mods.eggAdd || 0) * 0.12
    : 0;
  const pityActive = catchesSinceEgg + 1 >= 6500;
  const baseEggChance = (0.00018 + baitEggAdd) * (effStats.eggRateMult || 1);
  const eggChance = clamp(baseEggChance + (pityActive ? 0.015 : 0), 0, 1);

  const epm = calcExpectedEPM({ ...state, currentSpotId: spot.id }, effStats, runtime);
  const chestsPerMin = epm.catchesPerMin * chestChance;
  const eggsPerHour = epm.catchesPerMin * 60 * eggChance;

  return {
    spot,
    luck,
    fishRows,
    rarityProbs,
    crown,
    variants,
    totalEvPerCatch,
    totalEvCrystalPerCatch,
    chestChance,
    chestOneIn,
    chestsPerMin,
    radarActive: radarMult > 1,
    frenzyActive: !!runtime.frenzyActive,
    baseEggChance,
    eggChance,
    eggOneIn: eggChance > 0 ? 1 / eggChance : Infinity,
    eggPityActive: pityActive,
    catchesSinceEgg,
    eggsPerHour,
    epm,
    hasQuantumLeap: pLeap > 0,
    hasVoltUpgrade: pUpg > 0,
  };
}

/**
 * Exact chest gear drop rarity odds (matching rng.js + chestSystem.js).
 */
export function computeChestProbabilities(chestId, state, stats) {
  const chest = CHEST_MAP[chestId] || CHESTS[0];
  const luck = Math.min(2.5, Math.max(0, stats.luckAdd || 0));

  const calcTierDist = (cDef) => {
    const rawW = RARITY_ORDER.map((r, idx) => {
      const base = cDef.rarityWeights[r] || 0;
      if (base <= 0) return 0;
      return idx >= 3 ? base * (1 + luck * 0.22 * (idx - 2)) : base;
    });
    const baseSum = RARITY_ORDER.reduce((a, r) => a + (cDef.rarityWeights[r] || 0), 0) || 1;
    const sum = rawW.reduce((a, b) => a + b, 0) || 1;
    const baseMap = {};
    const effMap = {};
    RARITY_ORDER.forEach((r, idx) => {
      baseMap[r] = (cDef.rarityWeights[r] || 0) / baseSum;
      effMap[r] = rawW[idx] / sum;
    });
    return { baseMap, effMap };
  };

  const ownDist = calcTierDist(chest);
  const upgChance = chest.tier < 6 ? clamp(stats.chestUpgradeChance || 0, 0, 1) : 0;
  const nextChest = chest.tier < 6 ? CHEST_MAP[`chest_${chest.tier + 1}`] : null;
  const nextDist = nextChest ? calcTierDist(nextChest) : ownDist;

  const finalMap = {};
  RARITY_ORDER.forEach((r) => {
    finalMap[r] = ownDist.effMap[r] * (1 - upgChance) + nextDist.effMap[r] * upgChance;
  });

  // Anti-duplicate slot probabilities for the chest's sets
  const setsBreakdown = chest.sets.map((sid) => {
    const sDef = SET_MAP[sid];
    const ownedSlots = new Set();
    for (const it of state.inventory || []) if (it.setId === sid) ownedSlots.add(it.slot);
    for (const it of Object.values(state.equipped || {})) if (it && it.setId === sid) ownedSlots.add(it.slot);
    const slotWeights = GEAR_SLOTS.map((sl) => ({
      slot: sl,
      owned: ownedSlots.has(sl.id),
      w: ownedSlots.has(sl.id) ? 1.0 : 1.35,
    }));
    const wSum = slotWeights.reduce((a, s) => a + s.w, 0) || 1;
    const missingCount = slotWeights.filter((s) => !s.owned).length;
    return {
      setDef: sDef,
      setChance: 1 / chest.sets.length,
      ownedCount: GEAR_SLOTS.length - missingCount,
      missingCount,
      slots: slotWeights.map((s) => ({
        ...s,
        probWithinSet: s.w / wSum,
        overallProb: (s.w / wSum) / chest.sets.length,
      })),
    };
  });

  const rollsPerChest = stats.chestDoubleLoot ? 2 : 1;

  return {
    chest,
    nextChest,
    luck,
    upgChance,
    rollsPerChest,
    baseMap: ownDist.baseMap,
    effMap: finalMap,
    rows: RARITY_ORDER.map((r) => ({
      rarity: r,
      meta: RARITY_META[r],
      baseProb: ownDist.baseMap[r],
      prob: finalMap[r],
      delta: finalMap[r] - ownDist.baseMap[r],
    })),
    setsBreakdown,
  };
}

/**
 * Exact spirit egg hatch odds (matching rng.js rollSpiritFromEgg).
 */
export function computeEggProbabilities(state) {
  const maxSpotIdx = Math.max(
    1,
    ...(state.unlockedSpots || ['spot1']).map((sid) => SPOT_MAP[sid]?.index || 1),
  );
  const wMap = { common: 34, uncommon: 26, rare: 18, epic: 12, legendary: 6.5, mythic: 3.5 };
  const weights = SPIRITS.map((sp) => {
    let w = wMap[sp.rarity] || 10;
    if (sp.rarity === 'mythic' && maxSpotIdx >= 4) w *= 1.8;
    if (sp.rarity === 'legendary' && maxSpotIdx >= 3) w *= 1.5;
    return w;
  });
  const totalW = weights.reduce((a, b) => a + b, 0) || 1;
  const rows = SPIRITS.map((sp, i) => ({
    spirit: sp,
    rarityMeta: RARITY_META[sp.rarity],
    owned: !!state.spirits?.[sp.id],
    stars: state.spirits?.[sp.id]?.stars || 0,
    prob: weights[i] / totalW,
    oneIn: totalW / weights[i],
  }));
  const rarityTotals = {};
  for (const r of RARITY_ORDER) rarityTotals[r] = 0;
  for (const row of rows) rarityTotals[row.spirit.rarity] += row.prob;

  return {
    maxSpotIdx,
    legendaryBoosted: maxSpotIdx >= 3,
    mythicBoosted: maxSpotIdx >= 4,
    rows,
    rarityTotals,
  };
}

/**
 * Calibrated 0..100 6-axis Power Radar scores for <sakuga-radar>.
 */
export function computeStatRadarScores(stats) {
  const crownProb = calcExactCrownProb(stats).totalProb;
  const valLog = Math.log10(Math.max(1, stats.valueMult));
  const scores = [
    { key: 'value',   label: '收益', value: Math.round(clamp((valLog / 2.6) * 100, 4, 100)), raw: `×${stats.valueMult.toFixed(2)}` },
    { key: 'speed',   label: '速度', value: Math.round(clamp(((stats.effectiveSpeed - 0.5) / 4.0) * 100, 5, 100)), raw: `×${stats.effectiveSpeed.toFixed(2)}` },
    { key: 'luck',    label: '幸运', value: Math.round(clamp(((stats.luckAdd || 0) / 3.0) * 100, 4, 100)), raw: `+${Math.round((stats.luckAdd || 0) * 100)}%` },
    { key: 'chest',   label: '寻宝', value: Math.round(clamp(((stats.chestRateMult - 0.5) / 2.8) * 100, 4, 100)), raw: `×${stats.chestRateMult.toFixed(2)}` },
    { key: 'variant', label: '变异', value: Math.round(clamp((Math.log2(Math.max(1, stats.variantMult)) / 2.8) * 100, 4, 100)), raw: `×${stats.variantMult.toFixed(2)}` },
    { key: 'crown',   label: '皇冠', value: Math.round(clamp((crownProb / 0.14) * 100, 4, 100)), raw: `${(crownProb * 100).toFixed(2)}%` },
  ];
  return scores;
}

/**
 * Computes exact source attribution & value multiplier breakdown matching economy.js.
 */
export function computeValueBreakdown(state, runtime = {}) {
  const baseStats = computeStats(state, { ...runtime, feverActive: false, chronoActive: false, overclockStacks: 0 });
  const liveStats = computeStats(state, runtime);

  // Per-source additive buckets
  const sources = {
    gear:    { label: '7部位装备', valuePct: 0, speedPct: 0, luckAdd: 0, chestPct: 0, crownPct: 0, variantPct: 0, multVal: 1 },
    sets:    { label: '套装羁绊',  valuePct: 0, speedPct: 0, luckAdd: 0, chestPct: 0, crownPct: 0, variantPct: 0, multVal: 1 },
    spirits: { label: '出战精灵',  valuePct: 0, speedPct: 0, luckAdd: 0, chestPct: 0, crownPct: 0, variantPct: 0, multVal: 1 },
    talents: { label: '天赋星图',  valuePct: 0, speedPct: 0, luckAdd: 0, chestPct: 0, crownPct: 0, variantPct: 0, multVal: 1 },
    baits:   { label: '挂载鱼饵',  valuePct: 0, speedPct: 0, luckAdd: 0, chestPct: 0, crownPct: 0, variantPct: 0, multVal: 1 },
    codex:   { label: '图鉴收藏',  valuePct: 0, speedPct: 0, luckAdd: 0, chestPct: 0, crownPct: 0, variantPct: 0, multVal: 1 },
    depth:   { label: '无尽深渊',  valuePct: 0, speedPct: 0, luckAdd: 0, chestPct: 0, crownPct: 0, variantPct: 0, multVal: 1 },
    runtime: { label: '实时Buff',  valuePct: 0, speedPct: 0, luckAdd: 0, chestPct: 0, crownPct: 0, variantPct: 0, multVal: 1 },
  };

  // Gear
  let totalPower = 0;
  for (const item of Object.values(state.equipped || {})) {
    if (!item) continue;
    totalPower += calcGearEffectivePower(item);
    const lv = item.level || 1;
    if (item.slot === 'rod') sources.gear.valuePct += 0.04 + (lv - 1) * 0.008 + (item.tier - 1) * 0.03;
    if (item.slot === 'reel') sources.gear.speedPct += 0.04 + (lv - 1) * 0.006 + (item.tier - 1) * 0.02;
    if (item.slot === 'bobber') sources.gear.luckAdd += 0.06 + (lv - 1) * 0.010 + (item.tier - 1) * 0.04;
    if (item.slot === 'hook') sources.gear.valuePct += 0.03 + (lv - 1) * 0.006 + (item.tier - 1) * 0.02;
    if (item.slot === 'hat') sources.gear.valuePct += 0.05 + (lv - 1) * 0.009 + (item.tier - 1) * 0.035;
    if (item.slot === 'creel') sources.gear.chestPct += 0.04 + (lv - 1) * 0.008 + (item.tier - 1) * 0.03;
    for (const af of item.affixes || []) {
      const v = (af.value / 100) * (1 + Math.floor((lv - 1) / 5) * 0.12);
      if (af.id === 'valuePct') sources.gear.valuePct += v;
      if (af.id === 'speedPct') sources.gear.speedPct += v;
      if (af.id === 'luckPct') sources.gear.luckAdd += v;
      if (af.id === 'chestPct') sources.gear.chestPct += v;
      if (af.id === 'variantPct') sources.gear.variantPct += v;
      if (af.id === 'crownPct') sources.gear.crownPct += v;
    }
  }
  const powerMult = 1 + Math.pow(totalPower, 0.44) * 0.022;
  sources.gear.multVal = powerMult;

  // Sets
  let setValueMult = 1;
  let setSpeedMult = 1;
  let setChestMult = 1;
  for (const entry of liveStats.activeSetBonuses) {
    const m = entry.bonus.mods || {};
    if (m.valueMult) setValueMult *= m.valueMult;
    if (m.speedMult) setSpeedMult *= m.speedMult;
    if (m.chestRateMult) setChestMult *= m.chestRateMult;
    if (m.luckAdd) sources.sets.luckAdd += m.luckAdd;
    if (m.crownAdd) sources.sets.crownPct += m.crownAdd;
    if (m.variantMult) sources.sets.variantPct += m.variantMult - 1;
  }
  sources.sets.multVal = setValueMult;
  sources.sets.valuePct = setValueMult - 1;
  sources.sets.speedPct = setSpeedMult - 1;
  sources.sets.chestPct = setChestMult - 1;

  // Spirits
  for (const spId of state.activeSpirits || []) {
    const def = SPIRIT_MAP[spId];
    const owned = state.spirits?.[spId];
    if (!def || !owned) continue;
    const p = def.passive(owned.stars || 1);
    if (p.speedMult) sources.spirits.speedPct += p.speedMult - 1;
    if (p.chestRateMult) sources.spirits.chestPct += p.chestRateMult - 1;
    if (p.valueMult) sources.spirits.valuePct += p.valueMult - 1;
    if (p.luckAdd) sources.spirits.luckAdd += p.luckAdd;
    if (p.variantMult) sources.spirits.variantPct += p.variantMult - 1;
  }

  // Talents
  for (const tDef of TALENTS) {
    const rank = state.talents?.[tDef.id] || 0;
    if (rank <= 0) continue;
    const eff = tDef.effect(rank);
    if (eff.valueMult) sources.talents.valuePct += eff.valueMult - 1;
    if (eff.speedMult) sources.talents.speedPct += eff.speedMult - 1;
    if (eff.chestRateMult) sources.talents.chestPct += eff.chestRateMult - 1;
    if (eff.luckAdd) sources.talents.luckAdd += eff.luckAdd;
    if (eff.crownAdd) sources.talents.crownPct += eff.crownAdd;
    if (eff.variantMult) sources.talents.variantPct += eff.variantMult - 1;
  }

  // Baits
  const maxBaits = liveStats.dualBait ? 2 : 1;
  let baitChestMult = 1;
  for (const bid of (state.activeBaits || []).slice(0, maxBaits)) {
    if ((state.baits?.[bid] || 0) <= 0) continue;
    const b = BAIT_MAP[bid];
    if (!b) continue;
    const m = b.mods;
    if (m.luckAdd) sources.baits.luckAdd += m.luckAdd;
    if (m.crownAdd) sources.baits.crownPct += m.crownAdd;
    if (m.chestRateMult) baitChestMult *= m.chestRateMult;
    if (m.variantMult) sources.baits.variantPct += m.variantMult - 1;
    if (m.valueMult) sources.baits.valuePct += m.valueMult - 1;
    if (m.speedMult) sources.baits.speedPct += m.speedMult - 1;
  }
  sources.baits.chestPct = baitChestMult - 1;

  // Codex
  const codexVal = liveStats.codexValueBonus || 1;
  sources.codex.multVal = codexVal;
  sources.codex.valuePct = codexVal - 1;

  // Depth
  const depth = liveStats.unlockEndless ? Math.max(0, state.endlessDepth || 0) : 0;
  const depthMult = 1 + depth * 0.18;
  sources.depth.multVal = depthMult;
  sources.depth.valuePct = depth * 0.18;
  sources.depth.variantPct = depth * 0.08;
  sources.depth.luckAdd = depth * 0.05;
  sources.depth.speedPct = depth > 0 ? Math.max(0.55, 1 - depth * 0.012) - 1 : 0;

  // Live Runtime Buffs
  let rtValMult = 1;
  let rtSpdMult = 1;
  if (runtime.feverActive) { rtValMult *= 1.35; rtSpdMult *= 1.65; }
  if (runtime.chronoActive) { rtSpdMult *= 1.60; }
  if (runtime.overclockStacks > 0 && liveStats.overclockMax > 0) {
    const s = Math.min(runtime.overclockStacks, liveStats.overclockMax);
    rtValMult *= 1 + s * 0.05;
    rtSpdMult *= 1 + s * 0.05;
  }
  sources.runtime.multVal = rtValMult;
  sources.runtime.valuePct = rtValMult - 1;
  sources.runtime.speedPct = rtSpdMult - 1;

  const metaBucket = 1 + sources.gear.valuePct + sources.spirits.valuePct + sources.talents.valuePct + sources.baits.valuePct;

  const channels = [
    { key: 'power',  label: '战力凹函数',    mult: powerMult,  tone: 'pri',   note: `总战力 ${Math.round(totalPower)} → 1 + P^0.44×0.022` },
    { key: 'bucket', label: '装备/天赋/精灵/饵', mult: metaBucket, tone: 'amber', note: `加算桶 +${Math.round((metaBucket - 1) * 100)}%` },
    { key: 'sets',   label: '套装羁绊乘区',  mult: setValueMult, tone: 'acc',   note: `${liveStats.activeSetBonuses.length} 条激活词条` },
    { key: 'codex',  label: '图鉴永久收藏',  mult: codexVal,   tone: 'green', note: `物种/皇冠/变异累计` },
    { key: 'depth',  label: '无尽深渊加成',  mult: depthMult,  tone: 'purple', note: `Depth ${depth}` },
    { key: 'buff',   label: '实时狂热/超频', mult: rtValMult,  tone: 'red',   note: `${runtime.feverActive ? 'FEVER中 ' : ''}${runtime.overclockStacks > 0 ? `超频×${runtime.overclockStacks}` : ''}`.trim() || '未激活' },
  ];

  return {
    baseStats,
    liveStats,
    baseRadar: computeStatRadarScores(baseStats),
    liveRadar: computeStatRadarScores(liveStats),
    channels,
    sources: Object.values(sources),
    rawSpeed: Math.max(0.5, liveStats.speedMult),
    effectiveSpeed: liveStats.effectiveSpeed,
    softCapLossPct: liveStats.speedMult > 2.2
      ? clamp((1 - liveStats.effectiveSpeed / liveStats.speedMult) * 100, 0, 99)
      : 0,
  };
}

/**
 * Generates curve data showing effectiveSpeed vs rawSpeed soft-cap (economy.js lines 371-375).
 */
export function computeSpeedCurve(currentRaw = 1) {
  const maxRaw = Math.max(5.5, Math.ceil(currentRaw + 1));
  const points = [];
  for (let x = 0.5; x <= maxRaw + 0.01; x += 0.5) {
    const eff = x <= 2.2 ? x : 2.2 + 2.3 * (1 - Math.exp(-(x - 2.2) / 2.2));
    points.push({
      raw: x,
      label: `${x.toFixed(1)}×`,
      effective: Number(eff.toFixed(2)),
      linear: Number(Math.min(4.5, x).toFixed(2)),
    });
  }
  return points;
}

/**
 * All active pity & ultimate charge trackers for Level/Progress dashboard.
 */
export function computeActivePityTrackers(state, runtime, stats, loop) {
  const c = state.counters || {};
  const list = [
    {
      id: 'fever',
      icon: '🔥',
      label: runtime.feverActive ? `FEVER 狂热进行中 (${runtime.feverTimer.toFixed(1)}s)` : 'FEVER 狂热能量',
      current: Math.round(runtime.feverEnergy || 0),
      max: 100,
      tone: 'acc',
      hint: runtime.feverActive ? '速度 ×1.65 · 售价 ×1.35' : '摸头 +22% · 起竿 +7.5%',
      active: !!runtime.feverActive,
    },
    {
      id: 'egg_pity',
      icon: '🥚',
      label: '精灵蛋软保底',
      current: Math.min(6500, c.catchesSinceEgg || 0),
      max: 6500,
      tone: 'green',
      hint: (c.catchesSinceEgg || 0) >= 6500 ? '✨ 已触发保底！单竿掉率 +1.5%' : '满 6,500 竿未出蛋时单竿掉率骤升',
      active: (c.catchesSinceEgg || 0) >= 6500,
    },
  ];

  if (stats.chestFrenzyEvery > 0) {
    list.push({
      id: 'frenzy',
      icon: '💎',
      label: runtime.frenzyActive ? `宝箱狂潮进行中 (${runtime.frenzyTimer.toFixed(1)}s)` : '宝箱狂潮充能',
      current: runtime.frenzyActive ? stats.chestFrenzyEvery : Math.min(stats.chestFrenzyEvery, c.catchesSinceFrenzy || 0),
      max: stats.chestFrenzyEvery,
      tone: 'amber',
      hint: '触发 12s 狂潮，单竿宝箱率升至 25%!',
      active: !!runtime.frenzyActive,
    });
  }
  if (stats.iaidoEvery > 0) {
    list.push({
      id: 'iaido',
      icon: '🗡️',
      label: '竹影居合·劈箱',
      current: Math.min(stats.iaidoEvery, c.catchesSinceIaido || 0),
      max: stats.iaidoEvery,
      tone: 'green',
      hint: '斩满后劈开河底暗箱必掉 1 宝箱',
      active: false,
    });
  }
  if (stats.toriiEvery > 0) {
    list.push({
      id: 'torii',
      icon: '⛩️',
      label: '锦鲤百福聚宝阵',
      current: Math.min(stats.toriiEvery, c.catchesSinceTorii || 0),
      max: stats.toriiEvery,
      tone: 'acc',
      hint: '满充能降下 1 宝箱 + 全屏金币雨',
      active: false,
    });
  }
  if (stats.pirateEvery > 0) {
    list.push({
      id: 'pirate',
      icon: '🏴‍☠️',
      label: '幽灵海盗舰队齐射',
      current: Math.min(stats.pirateEvery, c.catchesSincePirate || 0),
      max: stats.pirateEvery,
      tone: 'amber',
      hint: '万炮齐发轰出 4~6 奇物 + 1 宝箱',
      active: false,
    });
  }
  if (stats.whiteholeEvery > 0) {
    list.push({
      id: 'whitehole',
      icon: '🌌',
      label: '白洞超新星反转',
      current: Math.min(stats.whiteholeEvery, loop?.blackholeCharge || 0),
      max: stats.whiteholeEvery,
      tone: 'pri',
      hint: '吞满后喷涌 6~8 宇宙奇物 + 1 奇点匣',
      active: false,
    });
  }
  if (stats.overclockMax > 0) {
    list.push({
      id: 'overclock',
      icon: '⚡',
      label: '赛博神经超频叠层',
      current: Math.min(stats.overclockMax, runtime.overclockStacks || 0),
      max: stats.overclockMax,
      tone: 'acc',
      hint: '每层速度与价值 +5%',
      active: (runtime.overclockStacks || 0) > 0,
    });
  }

  return list;
}

/**
 * Per-spot codex discovery breakdown for vertical bar chart.
 */
export function computeCodexSpotSummary(state) {
  return SPOTS.map((sp) => {
    const pool = FISH_BY_SPOT[sp.id] || [];
    let discovered = 0;
    let crowns = 0;
    let variants = 0;
    let totalCaught = 0;
    for (const f of pool) {
      const rec = state.codex?.[f.id];
      if (!rec) continue;
      discovered++;
      if (rec.crown) crowns++;
      variants += Object.keys(rec.variants || {}).length;
      totalCaught += rec.count || 0;
    }
    return {
      spot: sp,
      discovered,
      total: pool.length,
      crowns,
      variants,
      totalCaught,
      unlocked: state.unlockedSpots?.includes(sp.id),
      pct: pool.length ? discovered / pool.length : 0,
    };
  });
}

/**
 * Complete empirical rarity & lifetime statistics.
 */
export function computeLifetimeSummary(state, stats) {
  const codexEntries = Object.entries(state.codex || {});
  const speciesByRarity = Object.fromEntries(RARITY_ORDER.map((r) => [r, 0]));
  const totalCaughtByRarity = Object.fromEntries(RARITY_ORDER.map((r) => [r, 0]));
  let crownSpecies = 0;
  let variantTotal = 0;
  let heaviestRecords = [];

  for (const [fid, rec] of codexEntries) {
    const f = FISH_MAP[fid];
    if (!f) continue;
    speciesByRarity[f.rarity] += 1;
    totalCaughtByRarity[f.rarity] += rec.count || 0;
    if (rec.crown) crownSpecies += 1;
    variantTotal += Object.keys(rec.variants || {}).length;
    heaviestRecords.push({ fish: f, rec, weight: rec.maxWeight || 0 });
  }
  heaviestRecords.sort((a, b) => b.weight - a.weight);

  const ownedGearCount = (state.inventory?.length || 0) + Object.values(state.equipped || {}).filter(Boolean).length;
  const totalChestsOwned = Object.values(state.chests || {}).reduce((a, b) => a + (b || 0), 0);

  return {
    totalPlaySec: state.stats?.totalPlaySec || 0,
    totalCatches: state.stats?.totalCatches || 0,
    totalCoinsEarned: state.totalCoinsEarned || 0,
    totalChestsOpened: state.stats?.totalChestsOpened || 0,
    totalPats: state.stats?.totalPats || 0,
    totalFevers: state.stats?.totalFevers || 0,
    unlockedSpots: state.unlockedSpots?.length || 1,
    totalSpots: SPOTS.length,
    ownedSpirits: Object.keys(state.spirits || {}).length,
    totalSpirits: SPIRITS.length,
    uniqueSpecies: codexEntries.length,
    totalSpecies: FISH_LIST.length,
    crownSpecies,
    variantTotal,
    ownedGearCount,
    totalChestsOwned,
    speciesByRarity,
    totalCaughtByRarity,
    heaviestRecords: heaviestRecords.slice(0, 8),
    codexValueBonus: stats.codexValueBonus || 1,
  };
}
