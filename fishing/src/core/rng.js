// Weighted RNG, fish/variant/size/gear generation with smart anti-duplication pity.

import { RARITY_ORDER, RARITY_META, CHEST_MAP, SPOT_MAP } from '../data/spots.js';
import { FISH_BY_SPOT, VARIANTS } from '../data/fish.js';
import { GEAR_SLOTS, SETS, SET_MAP, AFFIX_POOL } from '../data/sets.js';
import { SPIRITS } from '../data/spirits.js';
import { uid, clamp } from './format.js';

export function pickWeighted(items, weightFn) {
  let total = 0;
  const weights = items.map((it) => {
    const w = Math.max(0, weightFn(it));
    total += w;
    return w;
  });
  if (total <= 0) return items[0];
  let r = Math.random() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

export function rollFish(spotId, stats, opts = {}) {
  const pool = FISH_BY_SPOT[spotId] || FISH_BY_SPOT.spot1;
  const luck = Math.max(0, stats.luckAdd || 0);
  const minRarityIdx = opts.minRarity ? RARITY_ORDER.indexOf(opts.minRarity) : 0;

  let species = pickWeighted(pool, (f) => {
    const rIdx = RARITY_ORDER.indexOf(f.rarity);
    if (rIdx < minRarityIdx) return 0;
    // Luck boosts rare/epic/legendary/mythic smoothly without erasing common/uncommon fish
    const luckBoost = rIdx >= 2 ? 1 + Math.min(3.5, luck) * (0.35 * (rIdx - 1)) : 1;
    return f.dropWeight * luckBoost;
  });

  // Quantum 7-piece leap or Volt 7-piece upgrade
  let upgraded = false;
  let leaped = false;
  if (opts.upgradeTiers > 0) {
    const curIdx = RARITY_ORDER.indexOf(species.rarity);
    const targetIdx = Math.min(RARITY_ORDER.length - 1, curIdx + opts.upgradeTiers);
    const better = pool.filter((f) => RARITY_ORDER.indexOf(f.rarity) >= targetIdx);
    if (better.length) {
      species = better[Math.floor(Math.random() * better.length)];
      if (opts.upgradeTiers >= 2) leaped = true;
      else upgraded = true;
    }
  }

  // Weight & Crown Giant roll (~1.1% base, scaling smoothly up to ~6-8% with crownAdd gear/talents/bait)
  const [minW, maxW] = species.weightRange;
  const crownBonus = clamp(stats.crownAdd || 0, 0, 0.75);
  let u = Math.pow(Math.random(), 1.55 - crownBonus * 0.35);
  const crownThresh = Math.max(0.88, 0.982 - crownBonus * 0.12);
  let isCrown = u >= crownThresh;
  let forcedCrown = false;
  if (opts.forceCrown || (stats.forcedCrownChance && Math.random() < stats.forcedCrownChance)) {
    isCrown = true;
    forcedCrown = true;
    u = Math.min(1.0, 0.94 + Math.random() * 0.06);
  }
  const weight = minW + (maxW - minW) * u;

  // Variant roll (Normal / Shiny / Glitch / Eldritch / Sakuga)
  let variant = VARIANTS[0];
  if (opts.forceVariant) {
    variant = VARIANTS.find((v) => v.id === opts.forceVariant) || VARIANTS[0];
  } else {
    const varMult = Math.max(1, stats.variantMult || 1);
    const unlockAll = !!stats.unlockAllVariants;
    variant = pickWeighted(VARIANTS, (v) => {
      if (v.id === 'normal') return v.weight;
      if (v.unlockTalent && !unlockAll) return 0;
      return v.weight * varMult;
    });
  }

  // Sakuga 4pc / Eldritch 7pc direct mutation overrides
  let sakugaKeyframed = false;
  let eldritchMutated = false;
  if (variant.id === 'normal' && stats.sakugaVariantChance && Math.random() < stats.sakugaVariantChance) {
    variant = VARIANTS.find((v) => v.id === 'sakuga');
    sakugaKeyframed = true;
  } else if (variant.id === 'normal' && stats.eldritchMutateChance && Math.random() < stats.eldritchMutateChance) {
    variant = VARIANTS.find((v) => v.id === 'eldritch');
    eldritchMutated = true;
  }

  return {
    species,
    weight,
    isCrown,
    variant,
    spotId,
    gilded: !!opts.gilded,
    overcharged: !!opts.overcharged,
    upgraded,
    leaped,
    forcedCrown,
    sakugaKeyframed,
    eldritchMutated,
  };
}

export function rollGearFromChest(chestId, state, stats, opts = {}) {
  const chest = CHEST_MAP[chestId] || CHEST_MAP.chest_1;
  const luck = Math.max(0, stats.luckAdd || 0);

  // Pick rarity (grounded early weights; luck boosts epic+ smoothly)
  const rarity = opts.forceRarity || pickWeighted(RARITY_ORDER, (r) => {
    const base = chest.rarityWeights[r] || 0;
    if (base <= 0) return 0;
    const idx = RARITY_ORDER.indexOf(r);
    return idx >= 3 ? base * (1 + Math.min(2.5, luck) * 0.22 * (idx - 2)) : base;
  });

  // Pick set from chest pool
  const setId = opts.forceSetId || chest.sets[Math.floor(Math.random() * chest.sets.length)];
  const setDef = SET_MAP[setId] || SETS[0];

  // Fair Anti-Duplicate Pity: weight missing set slots x1.35 (keeps 7/7 completion exciting across days!)
  const ownedSlots = new Set();
  for (const item of state.inventory) {
    if (item.setId === setId) ownedSlots.add(item.slot);
  }
  for (const item of Object.values(state.equipped)) {
    if (item && item.setId === setId) ownedSlots.add(item.slot);
  }

  const slot = opts.forceSlot || pickWeighted(GEAR_SLOTS, (s) => (ownedSlots.has(s.id) ? 1.0 : 1.35)).id;

  return createGearItem(setId, slot, rarity, stats);
}

export function createGearItem(setId, slot, rarity, stats = {}) {
  const setDef = SET_MAP[setId];
  const rIdx = RARITY_ORDER.indexOf(rarity);
  const affixCount = Math.min(4, Math.max(1, Math.floor((rIdx + 1) / 2)) + (stats.extraAffix || 0));

  const pool = [...AFFIX_POOL];
  const affixes = [];
  for (let i = 0; i < affixCount && pool.length; i++) {
    const pickIdx = Math.floor(Math.random() * pool.length);
    const def = pool.splice(pickIdx, 1)[0];
    const scale = 0.72 + rIdx * 0.16 + (setDef.tier - 1) * 0.08;
    const val = Math.round((def.min + Math.random() * (def.max - def.min)) * scale);
    affixes.push({ id: def.id, value: Math.max(def.min, val) });
  }

  // Primary power rating scales smoothly across 6 tiers & 6 rarities
  const tierBase = Math.pow(2.15, setDef.tier - 1) * 6.5;
  const power = Math.round(tierBase * RARITY_META[rarity].gearPower * (0.94 + Math.random() * 0.12));

  return {
    uid: uid('g'),
    setId,
    slot,
    name: setDef.pieces[slot],
    rarity,
    tier: setDef.tier,
    level: 1,
    power,
    affixes,
    locked: rarity === 'legendary' || rarity === 'mythic',
    createdAt: Date.now(),
  };
}

export function rollSpiritFromEgg(unlockedSpotMaxIdx = 1) {
  // Higher spots unlock higher spirit chances, yet every spirit has a real shot
  return pickWeighted(SPIRITS, (sp, ) => {
    const map = { common: 34, uncommon: 26, rare: 18, epic: 12, legendary: 6.5, mythic: 3.5 };
    let w = map[sp.rarity] || 10;
    if (sp.rarity === 'mythic' && unlockedSpotMaxIdx >= 4) w *= 1.8;
    if (sp.rarity === 'legendary' && unlockedSpotMaxIdx >= 3) w *= 1.5;
    return w;
  });
}

export function nextChestTier(chestId) {
  const cur = CHEST_MAP[chestId];
  if (!cur || cur.tier >= 6) return chestId;
  return `chest_${cur.tier + 1}`;
}

export function higherSpotId(spotId) {
  const cur = SPOT_MAP[spotId];
  if (!cur || cur.index >= 6) return spotId;
  return `spot${cur.index + 1}`;
}
