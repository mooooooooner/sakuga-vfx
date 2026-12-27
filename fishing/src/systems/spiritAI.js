// Visual Fishing Spirit Entities, Skill Scheduler & Direct Interactive Stage Petting!
// Supports distinct physical sizes, live stage coordinates for hit-testing, poke animations,
// speech quips, and per-spirit interactive bonuses when clicked on the canvas.

import { SPIRIT_MAP, SPIRIT_SHARDS_PER_STAR } from '../data/spirits.js';
import { getSpiritVisualProfile } from '../data/visualProfiles.js';
import { rollSpiritFromEgg } from '../core/rng.js';
import { SPOT_MAP } from '../data/spots.js';

export function hatchSpiritEgg(store) {
  if ((store.state.spiritEggs || 0) <= 0) return { ok: false, reason: 'no-egg' };
  store.state.spiritEggs -= 1;
  const maxSpotIdx = Math.max(
    1,
    ...store.state.unlockedSpots.map((id) => SPOT_MAP[id]?.index || 1),
  );
  const spiritDef = rollSpiritFromEgg(maxSpotIdx);
  const existing = store.state.spirits[spiritDef.id];
  let isNew = false;
  let starredUp = false;

  if (!existing) {
    store.state.spirits[spiritDef.id] = { stars: 1, shards: 0 };
    isNew = true;
    if (store.state.activeSpirits.length < 3) {
      store.state.activeSpirits.push(spiritDef.id);
    }
  } else {
    existing.shards = (existing.shards || 0) + 1;
    while (existing.stars < 5 && existing.shards >= SPIRIT_SHARDS_PER_STAR[existing.stars + 1]) {
      existing.shards -= SPIRIT_SHARDS_PER_STAR[existing.stars + 1];
      existing.stars += 1;
      starredUp = true;
    }
    if (existing.stars >= 5 && existing.shards > 0) {
      store.state.dust += existing.shards * 120;
      existing.shards = 0;
    }
  }

  store.touch('hatch-spirit', true);
  return {
    ok: true,
    spiritDef,
    isNew,
    starredUp,
    record: store.state.spirits[spiritDef.id],
  };
}

export function toggleDeploySpirit(store, spiritId) {
  if (!store.state.spirits[spiritId]) return false;
  const idx = store.state.activeSpirits.indexOf(spiritId);
  if (idx >= 0) {
    store.state.activeSpirits.splice(idx, 1);
  } else {
    if (store.state.activeSpirits.length >= 3) {
      store.state.activeSpirits.shift();
    }
    store.state.activeSpirits.push(spiritId);
  }
  store.touch('deploy-spirit', true);
  return true;
}

export class SpiritStageController {
  constructor(store) {
    this.store = store;
    this.entities = [];
    this._syncSig = '';
  }

  _buildSyncSig() {
    const activeIds = this.store.state.activeSpirits || [];
    return activeIds.map((id) => `${id}:${this.store.state.spirits[id]?.stars || 0}`).join('|');
  }

  sync(force = false) {
    const sig = this._buildSyncSig();
    if (!force && sig === this._syncSig) return;
    this._syncSig = sig;
    const activeIds = this.store.state.activeSpirits || [];
    const oldMap = new Map(this.entities.map((e) => [e.id, e]));
    this.entities = activeIds
      .filter((id) => SPIRIT_MAP[id] && this.store.state.spirits[id])
      .map((id, slotIdx) => {
        const prev = oldMap.get(id);
        const def = SPIRIT_MAP[id];
        const profile = getSpiritVisualProfile(id);
        const stars = this.store.state.spirits[id]?.stars || 1;
        const cdBase = Math.max(4.0, def.cooldownSec - (id === 'volt_chick' ? (stars - 1) * 0.8 : 0));
        return prev
          ? { ...prev, def, profile, stars, slotIdx, maxCd: cdBase }
          : {
            id, def, profile, stars, slotIdx,
            cd: cdBase * 0.45, maxCd: cdBase,
            t: slotIdx * 1.7,
            actT: 0,
            pokeT: 0,
            pokeCd: 0,
            spinAngle: 0,
            phaseFlip: 0,
            quip: '',
            quipT: 0,
            screenX: 0,
            screenY: 0,
            hitR: profile.basePx * 0.65,
          };
      });
  }

  step(dt, loop) {
    this.sync(false);
    const stats = this.store.stats;
    const cdFactor = (stats.spiritCdMult || 1) * (stats.cdMult || 1);

    for (const ent of this.entities) {
      ent.t += dt;
      if (ent.actT > 0) ent.actT = Math.max(0, ent.actT - dt);
      if (ent.pokeT > 0) ent.pokeT = Math.max(0, ent.pokeT - dt);
      if (ent.pokeCd > 0) ent.pokeCd = Math.max(0, ent.pokeCd - dt);
      if (ent.quipT > 0) ent.quipT = Math.max(0, ent.quipT - dt);
      if (ent.spinAngle > 0.01) ent.spinAngle *= Math.pow(0.08, dt);

      ent.cd -= dt / Math.max(0.35, cdFactor);
      if (ent.cd <= 0) {
        ent.cd = ent.maxCd;
        ent.actT = 1.15;
        this._triggerSkill(ent, loop);
      }
    }
  }

  interactAt(px, py, loop) {
    for (let i = this.entities.length - 1; i >= 0; i--) {
      const ent = this.entities[i];
      if (!ent.screenX && !ent.screenY) continue;
      const d = Math.hypot(px - ent.screenX, py - ent.screenY);
      if (d <= Math.max(24, ent.hitR)) {
        if (ent.pokeCd > 0) return { ent, cooled: true };
        const prof = ent.profile;
        ent.pokeT = 0.65;
        ent.pokeCd = prof.clickCooldown || 1.8;
        ent.quip = prof.quips[Math.floor(Math.random() * prof.quips.length)];
        ent.quipT = 1.7;

        let effect = 'spark';
        if (ent.id === 'bubble_slime') {
          loop.boostPrimaryWait(0.12);
          ent.cd = Math.max(0.3, ent.cd - 1.4);
          effect = 'bubble';
        } else if (ent.id === 'mimic_pup') {
          loop.addFeverEnergy(5);
          ent.cd = Math.max(0.3, ent.cd - 2.2);
          effect = 'radar';
        } else if (ent.id === 'koi_spirit') {
          ent.spinAngle = Math.PI * 2;
          ent.cd = Math.max(0.3, ent.cd - 2.5);
          effect = 'gild';
        } else if (ent.id === 'volt_chick') {
          ent.cd = Math.max(0.3, ent.cd - 2.5);
          effect = 'volt';
        } else if (ent.id === 'clockwork_finch') {
          ent.spinAngle = Math.PI * 4;
          ent.cd = Math.max(0.3, ent.cd - 2.5);
          const tinyDust = Math.max(1, Math.round(1 + ent.stars * 0.6));
          this.store.state.dust += tinyDust;
          this.store.touch('spirit-poke-dust');
          effect = 'gear';
        } else if (ent.id === 'chrono_moth') {
          ent.cd = Math.max(0.3, ent.cd - 3.5);
          effect = 'chrono';
        } else if (ent.id === 'quantum_cube') {
          ent.phaseFlip = (ent.phaseFlip + 1) % 4;
          ent.spinAngle = Math.PI;
          ent.cd = Math.max(0.3, ent.cd - 3.0);
          effect = 'quantum';
        } else if (ent.id === 'mini_cthulhu') {
          loop.addFeverEnergy(8);
          ent.cd = Math.max(0.3, ent.cd - 3.0);
          effect = 'ink';
        }

        this.store.emit('stage-fx', {
          type: 'spirit-poke',
          spiritId: ent.id,
          x: ent.screenX,
          y: ent.screenY,
          color: ent.def.color,
          effect,
        });
        return { ent, cooled: false, effect };
      }
    }
    return null;
  }

  _triggerSkill(ent, loop) {
    const { def, stars } = ent;
    const rt = this.store.runtime;
    const emitEvt = (type, extra = {}) => this.store.emit('stage-fx', {
      type,
      spiritId: def.id,
      color: def.color,
      x: ent.screenX,
      y: ent.screenY,
      ...extra,
    });

    switch (def.skillTag) {
      case 'bubble_push': {
        const push = 0.26 + (stars - 1) * 0.04;
        loop.boostPrimaryWait(push);
        emitEvt('spirit-bubble', { push });
        break;
      }
      case 'chest_radar': {
        rt.radarBuffCasts = Math.max(rt.radarBuffCasts, 1 + (stars - 1));
        emitEvt('spirit-radar');
        break;
      }
      case 'gild_catch': {
        rt.gildReady = true;
        emitEvt('spirit-gild');
        break;
      }
      case 'volt_dive': {
        emitEvt('spirit-volt-dive');
        loop.grantBonusCatch({ source: '迷你雷鸟落雷', overcharged: true, fxTag: 'volt' });
        break;
      }
      case 'collect_bottle': {
        const dustGain = Math.round((5 + stars * 3.5) * (this.store.stats.dustMult || 1));
        const spot = SPOT_MAP[this.store.state.currentSpotId] || SPOT_MAP.spot1;
        const coinGain = Math.round(spot.baseValue * (2.5 + stars * 1.4) * this.store.stats.valueMult * 0.35);
        this.store.state.dust += dustGain;
        this.store.state.coins += coinGain;
        this.store.state.totalCoinsEarned += coinGain;
        this.store.emit('bonus-coins', { amount: coinGain, source: 'clockwork_finch' });
        this.store.touch('spirit-bottle');
        emitEvt('spirit-bottle', { dustGain, coinGain });
        break;
      }
      case 'chrono_field': {
        rt.chronoActive = true;
        rt.chronoTimer = Math.max(rt.chronoTimer, 5 + (stars - 1) * 0.8);
        this.store.invalidateStats();
        emitEvt('spirit-chrono', { dur: rt.chronoTimer });
        break;
      }
      case 'quantum_scan': {
        rt.quantumScanCasts = Math.max(rt.quantumScanCasts, 1 + Math.floor(stars / 2));
        emitEvt('spirit-quantum');
        break;
      }
      case 'rift_steal': {
        emitEvt('spirit-cthulhu-steal');
        loop.grantBonusCatch({ source: '迷你克苏鲁偷渡', minRarity: 'rare', bonusCrystal: true, fxTag: 'eldritch' });
        loop.addFeverEnergy(8);
        break;
      }
    }
  }
}
