// Chest opening (with live tier-upgrade & Quantum Double Loot), gear upgrading, auto-dismantle & deterministic Set Workshop forging.

import { RARITY_ORDER, CHEST_MAP } from '../data/spots.js';
import { SET_MAP } from '../data/sets.js';
import { rollGearFromChest, createGearItem, nextChestTier } from '../core/rng.js';
import { calcUpgradeCost, calcDismantleDust, calcForgeCost, MAX_GEAR_LEVEL, calcGearEffectivePower } from '../core/economy.js';

export function openChests(store, chestId, count = 1) {
  if (!Number.isFinite(count) || count <= 0) {
    return { opened: 0, drops: [], upgradedCount: 0, autoDust: 0 };
  }
  const avail = store.state.chests[chestId] || 0;
  const toOpen = Math.min(avail, Math.floor(count));
  if (toOpen <= 0) return { opened: 0, drops: [], upgradedCount: 0, autoDust: 0 };

  const stats = store.stats;
  store.state.chests[chestId] = avail - toOpen;
  store.state.stats.totalChestsOpened += toOpen;

  const drops = [];
  let upgradedCount = 0;
  let autoDust = 0;
  const autoRuleIdx = RARITY_ORDER.indexOf(store.state.autoDismantleBelow);

  // Build quick lookup of owned set slots so auto-dismantle NEVER destroys a missing set piece
  const ownedSetSlots = new Set();
  for (const it of [...store.state.inventory, ...Object.values(store.state.equipped)]) {
    if (it) ownedSetSlots.add(`${it.setId}:${it.slot}`);
  }

  for (let i = 0; i < toOpen; i++) {
    let actualChestId = chestId;
    let upgraded = false;
    if (stats.chestUpgradeChance && Math.random() < stats.chestUpgradeChance) {
      const next = nextChestTier(chestId);
      if (next !== chestId) {
        actualChestId = next;
        upgraded = true;
        upgradedCount++;
      }
    }

    const rollCount = stats.chestDoubleLoot ? 2 : 1;
    for (let r = 0; r < rollCount; r++) {
      const item = rollGearFromChest(actualChestId, store.state, stats);
      const key = `${item.setId}:${item.slot}`;
      const isNewSlot = !ownedSetSlots.has(key);
      const rIdx = RARITY_ORDER.indexOf(item.rarity);

      const shouldAutoDismantle = autoRuleIdx > 0 && rIdx < autoRuleIdx && !isNewSlot && !item.locked;
      if (shouldAutoDismantle) {
        const dust = calcDismantleDust(item, stats);
        store.state.dust += dust;
        autoDust += dust;
        drops.push({ item, upgraded, quantumBonus: r > 0, dismantledDust: dust, isNewSlot: false });
      } else {
        store.state.inventory.unshift(item);
        ownedSetSlots.add(key);
        drops.push({ item, upgraded, quantumBonus: r > 0, dismantledDust: 0, isNewSlot });
      }
    }
  }

  // Keep inventory tidy (cap at 180 by auto-dusting weakest UNLOCKED overflow — NEVER destroys locked gear!)
  if (store.state.inventory.length > 180) {
    const excess = store.state.inventory.length - 180;
    const candidates = store.state.inventory
      .map((it, idx) => ({ it, idx, rIdx: RARITY_ORDER.indexOf(it.rarity), pow: calcGearEffectivePower(it) }))
      .filter((c) => !c.it.locked)
      .sort((a, b) => (a.rIdx - b.rIdx) || (a.pow - b.pow));
    const dropSet = new Set();
    for (let i = 0; i < Math.min(excess, candidates.length); i++) {
      const c = candidates[i];
      dropSet.add(c.idx);
      const d = calcDismantleDust(c.it, stats);
      store.state.dust += d;
      autoDust += d;
    }
    if (dropSet.size > 0) {
      store.state.inventory = store.state.inventory.filter((_, idx) => !dropSet.has(idx));
    }
  }

  store.touch('chest-open', true);
  return { opened: toOpen, drops, upgradedCount, autoDust, chestDef: CHEST_MAP[chestId] };
}

export function equipGear(store, uid) {
  const idx = store.state.inventory.findIndex((i) => i.uid === uid);
  if (idx < 0) return false;
  const item = store.state.inventory.splice(idx, 1)[0];
  const prev = store.state.equipped[item.slot];
  store.state.equipped[item.slot] = item;
  if (prev) store.state.inventory.unshift(prev);
  store.touch('equip', true);
  return true;
}

export function unequipGear(store, slot) {
  const prev = store.state.equipped[slot];
  if (!prev) return false;
  store.state.equipped[slot] = null;
  store.state.inventory.unshift(prev);
  store.touch('unequip', true);
  return true;
}

export function findGear(store, uid) {
  for (const it of Object.values(store.state.equipped)) {
    if (it && it.uid === uid) return { item: it, equipped: true };
  }
  const idx = store.state.inventory.findIndex((i) => i.uid === uid);
  if (idx >= 0) return { item: store.state.inventory[idx], equipped: false, idx };
  return null;
}

export function upgradeGear(store, uid, steps = 1) {
  const found = findGear(store, uid);
  if (!found) return { ok: false, reason: 'not-found' };
  const item = found.item;
  let upgraded = 0;
  let totalSpent = 0;

  for (let i = 0; i < steps; i++) {
    if ((item.level || 1) >= MAX_GEAR_LEVEL) break;
    const cost = calcUpgradeCost(item, store.stats);
    if (store.state.coins < cost) break;
    store.state.coins -= cost;
    totalSpent += cost;
    item.level = (item.level || 1) + 1;
    upgraded++;
  }

  if (upgraded > 0) {
    store.touch('upgrade', true);
    return { ok: true, upgraded, totalSpent, newLevel: item.level, item };
  }
  return { ok: false, reason: (item.level || 1) >= MAX_GEAR_LEVEL ? 'max' : 'coins' };
}

export function toggleGearLock(store, uid) {
  const found = findGear(store, uid);
  if (!found) return false;
  found.item.locked = !found.item.locked;
  store.touch('lock', false);
  return found.item.locked;
}

export function dismantleGear(store, uid) {
  const idx = store.state.inventory.findIndex((i) => i.uid === uid);
  if (idx < 0) return { ok: false, dust: 0 };
  const item = store.state.inventory[idx];
  if (item.locked) return { ok: false, dust: 0, reason: 'locked' };
  store.state.inventory.splice(idx, 1);
  const dust = calcDismantleDust(item, store.stats);
  store.state.dust += dust;
  store.touch('dismantle', true);
  return { ok: true, dust };
}

export function dismantleDuplicates(store, maxRarity = 'rare') {
  const capIdx = RARITY_ORDER.indexOf(maxRarity);
  // Keep the highest-power piece per (setId, slot)
  const bestByKey = new Map();
  for (const it of Object.values(store.state.equipped)) {
    if (!it) continue;
    const key = `${it.setId}:${it.slot}`;
    bestByKey.set(key, calcGearEffectivePower(it));
  }
  for (const it of store.state.inventory) {
    const key = `${it.setId}:${it.slot}`;
    const p = calcGearEffectivePower(it);
    if (!bestByKey.has(key) || p > bestByKey.get(key)) bestByKey.set(key, p);
  }

  const kept = [];
  let count = 0;
  let totalDust = 0;
  const keptBest = new Set();

  for (const it of store.state.inventory) {
    const key = `${it.setId}:${it.slot}`;
    const rIdx = RARITY_ORDER.indexOf(it.rarity);
    const isBest = !keptBest.has(key) && calcGearEffectivePower(it) >= (bestByKey.get(key) || 0);
    if (it.locked || rIdx > capIdx || isBest) {
      if (isBest) keptBest.add(key);
      kept.push(it);
    } else {
      count++;
      totalDust += calcDismantleDust(it, store.stats);
    }
  }

  if (count > 0) {
    store.state.inventory = kept;
    store.state.dust += totalDust;
    store.touch('dismantle-batch', true);
  }
  return { count, totalDust };
}

export function forgeSetPiece(store, setId, slot) {
  const setDef = SET_MAP[setId];
  if (!setDef) return { ok: false, reason: 'bad-set' };
  const cost = calcForgeCost(setDef, store.stats);
  if (store.state.dust < cost.dust) return { ok: false, reason: 'dust' };
  if (store.state.crystals < cost.crystals) return { ok: false, reason: 'crystals' };

  store.state.dust -= cost.dust;
  store.state.crystals -= cost.crystals;

  // Deterministic pity forge guarantees a solid floor (Uncommon T1-2, Rare T3-4, Epic T5-6) with grounded Mythic odds
  const rRoll = Math.random();
  let rarity = setDef.tier >= 5 ? 'epic' : setDef.tier >= 3 ? 'rare' : 'uncommon';
  if (rRoll < 0.015 + setDef.tier * 0.008) rarity = 'mythic';
  else if (rRoll < 0.08 + setDef.tier * 0.025) rarity = 'legendary';
  else if (rRoll < 0.30 + setDef.tier * 0.05) rarity = 'epic';
  else if (setDef.tier <= 2 && rRoll < 0.70) rarity = 'rare';

  const item = createGearItem(setId, slot, rarity, store.stats);
  store.state.inventory.unshift(item);
  store.touch('forge', true);
  return { ok: true, item };
}

export function autoEquipBestSet(store, setId = null) {
  const all = [...store.state.inventory];
  for (const s of Object.keys(store.state.equipped)) {
    if (store.state.equipped[s]) all.push(store.state.equipped[s]);
  }
  const nextEq = { rod: null, reel: null, line: null, bobber: null, hook: null, hat: null, creel: null };
  const used = new Set();

  for (const slot of Object.keys(nextEq)) {
    const candidates = all.filter((it) => it.slot === slot);
    if (!candidates.length) continue;
    candidates.sort((a, b) => {
      if (setId) {
        const aMatch = a.setId === setId ? 1 : 0;
        const bMatch = b.setId === setId ? 1 : 0;
        if (aMatch !== bMatch) return bMatch - aMatch;
      }
      return calcGearEffectivePower(b) - calcGearEffectivePower(a);
    });
    nextEq[slot] = candidates[0];
    used.add(candidates[0].uid);
  }

  store.state.equipped = nextEq;
  store.state.inventory = all.filter((it) => !used.has(it.uid));
  store.touch('auto-equip', true);
}
