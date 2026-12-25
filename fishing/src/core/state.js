// Reactive Game State Store with IndexedDB/localStorage auto-save and clean event bus.

import { loadGameState, saveGameState, clearGameState } from './storage.js';
import { computeStats } from './economy.js';

export const SCHEMA_VERSION = 1;

export function createInitialState() {
  const now = Date.now();
  return {
    schemaVersion: SCHEMA_VERSION,
    createdAt: now,
    lastSavedAt: now,

    // Resources
    coins: 0,
    totalCoinsEarned: 0,
    dust: 0,
    crystals: 0,
    spiritEggs: 0,

    // World & Settings
    currentSpotId: 'spot1',
    unlockedSpots: ['spot1'],
    endlessDepth: 0,
    character: 'neko', // 'neko' | 'mecha'
    idleDelaySec: 5,
    autoOpenChests: false,
    autoDismantleBelow: 'none', // 'none' | 'uncommon' | 'rare' | 'epic'
    muted: false,
    zenMode: false,

    // Gear & Inventory
    equipped: {
      rod: null,
      reel: null,
      line: null,
      bobber: null,
      hook: null,
      hat: null,
      creel: null,
    },
    inventory: [],

    // Chests (1 starter Bamboo Chest so every new/reset journey gets an instant first unboxing!)
    chests: {
      chest_1: 1,
      chest_2: 0,
      chest_3: 0,
      chest_4: 0,
      chest_5: 0,
      chest_6: 0,
    },

    // Baits
    baits: {
      bait_giant: 0,
      bait_chest: 0,
      bait_mutant: 0,
      bait_turbo: 0,
    },
    activeBaits: [],

    // Spirits
    spirits: {}, // spiritId -> { stars: 1..5, shards: 0 }
    activeSpirits: [], // max 3 spiritIds

    // Talents
    talents: {}, // talentId -> rank

    // Codex
    codex: {}, // fishId -> { count, maxWeight, crown, variants: {}, firstAt }

    // Pity & Counters
    counters: {
      catchesSinceTorii: 0,
      catchesSinceIaido: 0,
      catchesSincePirate: 0,
      catchesSinceWhitehole: 0,
      catchesSinceFrenzy: 0,
      catchesSinceEgg: 0,
    },

    // Lifetime Stats
    stats: {
      totalCatches: 0,
      totalChestsOpened: 0,
      totalPats: 0,
      totalFevers: 0,
      totalPlaySec: 0,
    },
  };
}

function mergeWithDefaults(saved) {
  const base = createInitialState();
  if (!saved || typeof saved !== 'object') return base;
  return {
    ...base,
    ...saved,
    equipped: { ...base.equipped, ...(saved.equipped || {}) },
    chests: { ...base.chests, ...(saved.chests || {}) },
    baits: { ...base.baits, ...(saved.baits || {}) },
    spirits: { ...(saved.spirits || {}) },
    activeSpirits: Array.isArray(saved.activeSpirits) ? saved.activeSpirits.slice(0, 3) : [],
    talents: { ...(saved.talents || {}) },
    codex: { ...(saved.codex || {}) },
    counters: { ...base.counters, ...(saved.counters || {}) },
    stats: { ...base.stats, ...(saved.stats || {}) },
    unlockedSpots: Array.isArray(saved.unlockedSpots) && saved.unlockedSpots.length ? saved.unlockedSpots : ['spot1'],
    inventory: Array.isArray(saved.inventory) ? saved.inventory : [],
    activeBaits: Array.isArray(saved.activeBaits) ? saved.activeBaits : [],
  };
}

export class GameStore {
  constructor() {
    this.state = createInitialState();
    this.runtime = {
      feverEnergy: 0, // 0..100
      feverActive: false,
      feverTimer: 0,
      chronoActive: false,
      chronoTimer: 0,
      frenzyActive: false,
      frenzyTimer: 0,
      riftActive: false,
      riftTimer: 0,
      radarBuffCasts: 0,
      quantumScanCasts: 0,
      gildReady: false,
      overclockStacks: 0,
      overclockDecay: 0,
      mangaPanelActive: false,
      mangaPanelTimer: 0,
      recentLog: [],
    };
    this._listeners = new Map();
    this._saveTimer = null;
    this._immediateSaveTimer = null;
    this._saveInFlight = false;
    this._saveQueued = false;
    this._dirty = false;
    this._cachedStats = null;
  }

  get stats() {
    if (!this._cachedStats) this._cachedStats = computeStats(this.state, this.runtime);
    return this._cachedStats;
  }

  invalidateStats() {
    this._cachedStats = null;
  }

  on(evt, fn) {
    if (!this._listeners.has(evt)) this._listeners.set(evt, new Set());
    this._listeners.get(evt).add(fn);
    return () => this._listeners.get(evt)?.delete(fn);
  }

  emit(evt, detail) {
    const set = this._listeners.get(evt);
    if (set) for (const fn of set) fn(detail);
  }

  touch(reason = 'update', immediateSave = false) {
    this.invalidateStats();
    this._dirty = true;
    this.emit('change', { reason });
    if (immediateSave) this._scheduleSave();
  }

  _scheduleSave() {
    if (this._immediateSaveTimer) return;
    this._immediateSaveTimer = setTimeout(() => {
      this._immediateSaveTimer = null;
      if (this._dirty) this.saveNow();
    }, 300);
  }

  pushLog(entry) {
    this.runtime.recentLog.unshift({ ...entry, ts: Date.now() });
    if (this.runtime.recentLog.length > 40) this.runtime.recentLog.length = 40;
    this.emit('log', entry);
  }

  async init() {
    const loaded = await loadGameState();
    const hadSave = !!loaded;
    const prevSavedAt = loaded?.lastSavedAt || Date.now();
    this.state = mergeWithDefaults(loaded);
    this.invalidateStats();

    // Auto-save loop every 12 seconds
    this._saveTimer = setInterval(() => {
      if (this._dirty) this.saveNow();
    }, 12000);

    const flush = () => {
      this.saveNow();
    };
    window.addEventListener('beforeunload', flush);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flush();
    });

    return { hadSave, prevSavedAt };
  }

  async saveNow() {
    if (this._immediateSaveTimer) {
      clearTimeout(this._immediateSaveTimer);
      this._immediateSaveTimer = null;
    }
    if (this._saveInFlight) {
      this._saveQueued = true;
      return;
    }
    this._saveInFlight = true;
    this._dirty = false;
    try {
      const ts = await saveGameState(this.state);
      this.state.lastSavedAt = ts;
      this.emit('saved', { ts });
    } finally {
      this._saveInFlight = false;
      if (this._saveQueued) {
        this._saveQueued = false;
        this.saveNow();
      }
    }
  }

  async importState(rawObj) {
    this.state = mergeWithDefaults(rawObj);
    this.invalidateStats();
    await this.saveNow();
    this.emit('change', { reason: 'import' });
  }

  async hardReset() {
    await clearGameState();
    this.state = createInitialState();
    this.runtime.recentLog = [];
    this.runtime.feverEnergy = 0;
    this.runtime.feverActive = false;
    this.invalidateStats();
    await this.saveNow();
    this.emit('change', { reason: 'reset' });
  }
}
