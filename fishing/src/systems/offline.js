// Offline slow-burn idle voyage simulation & return report builder.

import { SPOT_MAP } from '../data/spots.js';
import { calcExpectedEPM, calcFishValue } from '../core/economy.js';
import { rollFish } from '../core/rng.js';

export function simulateOfflineVoyage(store, elapsedSec) {
  if (elapsedSec < 35) return null;
  const stats = store.stats;
  const maxHours = Math.min(36, 12 + (stats.offlineHoursAdd || 0));
  const cappedSec = Math.min(elapsedSec, maxHours * 3600);
  const eff = Math.min(1.0, stats.offlineMult || 0.62);
  const effectiveMin = (cappedSec / 60) * eff;

  const spot = SPOT_MAP[store.state.currentSpotId] || SPOT_MAP.spot1;
  const epm = calcExpectedEPM(store.state, stats);

  const totalCatches = Math.max(1, Math.round(epm.catchesPerMin * effectiveMin));
  const totalCoins = Math.max(10, Math.round(epm.coinsPerMin * effectiveMin));
  // Moderated offline chest salvage rate so offline is super helpful without skipping days of set hunting
  const offlineChestFactor = stats.offlineBonusChest ? 0.20 : 0.09;
  const rawChests = epm.chestsPerMin * effectiveMin * offlineChestFactor;
  const chestsFound = Math.floor(rawChests) + (Math.random() < (rawChests % 1) ? 1 : 0);

  // Sample up to 36 representative catches to authentically unlock codex entries / highlights!
  const sampleN = Math.min(36, totalCatches);
  const newSpecies = [];
  let bestCatch = null;
  let crystalsGained = 0;

  for (let i = 0; i < sampleN; i++) {
    const c = rollFish(spot.id, stats);
    const val = calcFishValue(c, stats, spot.id);
    if (!bestCatch || val > bestCatch.val) bestCatch = { ...c, val };

    const rec = store.state.codex[c.species.id];
    if (!rec) {
      store.state.codex[c.species.id] = {
        count: 1,
        maxWeight: c.weight,
        crown: c.isCrown,
        variants: c.variant.id !== 'normal' ? { [c.variant.id]: true } : {},
        firstAt: Date.now(),
      };
      newSpecies.push(c.species);
    } else {
      rec.count += 1;
      if (c.weight > rec.maxWeight) rec.maxWeight = c.weight;
      if (c.isCrown) rec.crown = true;
      if (c.variant.id !== 'normal') rec.variants[c.variant.id] = true;
    }

    if (['epic', 'legendary', 'mythic'].includes(c.species.rarity)) {
      crystalsGained += (c.species.rarity === 'mythic' ? 5 : c.species.rarity === 'legendary' ? 2 : 1);
    }
  }

  // Scale crystal & spirit egg rewards smoothly for multi-week progression
  const scaleFactor = Math.max(1, totalCatches / Math.max(1, sampleN));
  crystalsGained = Math.round(crystalsGained * Math.sqrt(scaleFactor) * (stats.crystalMult || 1));
  const eggsExpected = (totalCatches / 12000) * (stats.eggRateMult || 1) * (stats.offlineBonusChest ? 1.25 : 0.85);
  const eggsFound = Math.floor(eggsExpected) + (Math.random() < (eggsExpected % 1) ? 1 : 0);

  // Apply to state
  store.state.coins += totalCoins;
  store.state.totalCoinsEarned += totalCoins;
  store.state.stats.totalCatches += totalCatches;
  if (chestsFound > 0) {
    store.state.chests[spot.chestId] = (store.state.chests[spot.chestId] || 0) + chestsFound;
  }
  if (crystalsGained > 0) store.state.crystals += crystalsGained;
  if (eggsFound > 0) store.state.spiritEggs += eggsFound;
  store.touch('offline', true);

  return {
    elapsedSec,
    cappedSec,
    maxHours,
    spot,
    totalCatches,
    totalCoins,
    chestsFound,
    chestId: spot.chestId,
    crystalsGained,
    eggsFound,
    newSpecies,
    bestCatch,
  };
}
