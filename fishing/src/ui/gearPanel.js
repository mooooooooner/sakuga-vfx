// Gear Paper-Doll, Inventory, Upgrade/Dismantle Modal & 12-Set Deterministic Forge Workshop.

import { RARITY_META, SPOT_MAP } from '../data/spots.js';
import { GEAR_SLOTS, GEAR_SLOT_MAP, SETS, SET_MAP, AFFIX_MAP, gearAssetPath, setEmblemPath } from '../data/sets.js';
import {
  calcGearEffectivePower, calcUpgradeCost, calcDismantleDust, calcForgeCost, MAX_GEAR_LEVEL,
} from '../core/economy.js';
import {
  equipGear, unequipGear, upgradeGear, toggleGearLock, dismantleGear, dismantleDuplicates,
  forgeSetPiece, autoEquipBestSet, findGear,
} from '../systems/chestSystem.js';
import { fmtNum, esc } from '../core/format.js';
import { sfxAudio } from '../core/audio.js';

let subTab = 'equip'; // 'equip' | 'sets'
let slotFilter = 'all';

export function renderGearPanel(container, store, ui) {
  const state = store.state;
  const stats = store.stats;

  container.innerHTML = `
    <div class="sec-head">
      <h2>⚔️ 7部位装备与套装</h2>
      <div class="subtabs">
        <button class="subtab ${subTab === 'equip' ? 'is-on' : ''}" data-sub="equip" type="button">穿戴与背包 (${state.inventory.length})</button>
        <button class="subtab ${subTab === 'sets' ? 'is-on' : ''}" data-sub="sets" type="button">12套装图鉴 / 锻造</button>
      </div>
    </div>
    ${subTab === 'equip' ? renderEquipView(state, stats) : renderSetsView(state, stats)}
  `;

  container.querySelectorAll('[data-sub]').forEach((b) => {
    b.addEventListener('click', () => {
      subTab = b.dataset.sub;
      sfxAudio.uiClick();
      renderGearPanel(container, store, ui);
    });
  });

  if (subTab === 'equip') {
    container.querySelector('#btn-auto-best')?.addEventListener('click', () => {
      autoEquipBestSet(store);
      sfxAudio.upgrade();
      ui.refresh();
    });
    container.querySelector('#btn-dust-dupes')?.addEventListener('click', () => {
      const res = dismantleDuplicates(store, 'rare');
      if (res.count > 0) {
        sfxAudio.upgrade();
        store.pushLog({ kind: 'special', text: `♻️ 分解 ${res.count} 件冗余低阶装备，获得 ✨${res.totalDust} 星鳞粉尘！` });
      }
      ui.refresh();
    });
    container.querySelector('#sel-auto-dust')?.addEventListener('change', (e) => {
      store.state.autoDismantleBelow = e.target.value;
      store.touch('setting', true);
    });
    container.querySelectorAll('[data-slot-filter]').forEach((b) => {
      b.addEventListener('click', () => {
        slotFilter = b.dataset.slotFilter;
        renderGearPanel(container, store, ui);
      });
    });
    container.querySelectorAll('[data-gear-uid]').forEach((card) => {
      card.addEventListener('click', () => openGearDetailModal(card.dataset.gearUid, store, ui));
    });
  } else {
    container.querySelectorAll('[data-equip-set]').forEach((b) => {
      b.addEventListener('click', () => {
        autoEquipBestSet(store, b.dataset.equipSet);
        sfxAudio.upgrade();
        ui.refresh();
      });
    });
    container.querySelectorAll('[data-forge-set]').forEach((cell) => {
      cell.addEventListener('click', () => {
        const setId = cell.dataset.forgeSet;
        const slot = cell.dataset.forgeSlot;
        const res = forgeSetPiece(store, setId, slot);
        if (res.ok) {
          sfxAudio.chestOpen(true);
          store.pushLog({ kind: 'special', text: `🔨 工坊定向锻造成功！【${RARITY_META[res.item.rarity].label}】${res.item.name}！` });
          openGearDetailModal(res.item.uid, store, ui);
          ui.refresh();
        } else {
          store.pushLog({ kind: 'info', text: res.reason === 'dust' ? '星鳞粉尘不足，分解多余装备可获取粉尘！' : '深渊结晶不足，钓取史诗以上奇物可掉落！' });
        }
      });
    });
  }
}

function renderEquipView(state, stats) {
  const dollHtml = GEAR_SLOTS.map((s) => {
    const it = state.equipped[s.id];
    if (!it) {
      return `
        <div class="slot-card empty" title="${esc(s.visual)}">
          <span class="slot-tag">${s.name}</span>
          <div style="height:52px;margin-top:8px;display:grid;place-items:center;font-size:20px;opacity:0.35">＋</div>
          <div class="slot-name">未穿戴</div>
          <div class="slot-set">${s.short}槽位</div>
        </div>`;
    }
    const setDef = SET_MAP[it.setId];
    return `
      <div class="slot-card r-${it.rarity}" data-gear-uid="${it.uid}" title="点击升级/查看详情">
        <span class="slot-tag">${s.name}</span>
        <span class="slot-lv">+${it.level}</span>
        <img src="${gearAssetPath(it.setId, it.slot)}" alt="${esc(it.name)}">
        <div class="slot-name">${esc(it.name)}</div>
        <div class="slot-set">${esc(setDef?.name || '')} · ⚡${fmtNum(calcGearEffectivePower(it))}</div>
      </div>`;
  }).join('');

  // 8th tile in 4x2 grid: summary card!
  const summaryTile = `
    <div class="slot-card" style="background:#f1efff;cursor:default">
      <span class="slot-tag">总战力</span>
      <div style="margin-top:14px;font-size:20px;font-weight:900;color:#5a4fd8">${fmtNum(stats.totalPower)}</div>
      <div class="slot-name">价值 ×${stats.valueMult.toFixed(1)}</div>
      <div class="slot-set">速度 ×${stats.effectiveSpeed.toFixed(2)}</div>
    </div>`;

  const invFiltered = state.inventory
    .filter((it) => slotFilter === 'all' || it.slot === slotFilter)
    .sort((a, b) => calcGearEffectivePower(b) - calcGearEffectivePower(a));

  const invHtml = invFiltered.length
    ? invFiltered.map((it) => {
      const setDef = SET_MAP[it.setId];
      const slotMeta = GEAR_SLOT_MAP[it.slot];
      return `
        <div class="slot-card r-${it.rarity}" data-gear-uid="${it.uid}">
          <span class="slot-tag">${slotMeta?.short || ''}${it.locked ? '🔒' : ''}</span>
          <span class="slot-lv">+${it.level}</span>
          <img src="${gearAssetPath(it.setId, it.slot)}" alt="${esc(it.name)}">
          <div class="slot-name">${esc(it.name)}</div>
          <div class="slot-set">${esc(setDef?.name || '')} · ⚡${fmtNum(calcGearEffectivePower(it))}</div>
        </div>`;
    }).join('')
    : `<div class="muted-hint" style="grid-column:1/-1;padding:18px;text-align:center">背包空空如也，挂机钓起宝箱开装备吧！📦</div>`;

  return `
    <div class="doll-grid">${dollHtml}${summaryTile}</div>

    <div class="sec-head" style="margin-top:4px">
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button id="btn-auto-best" class="sk-btn pri xs" type="button">⚡ 一键穿最强</button>
        <button id="btn-dust-dupes" class="sk-btn xs" type="button">♻️ 分解冗余低阶</button>
      </div>
      <label style="font-size:11.5px;display:flex;align-items:center;gap:4px">
        开箱自动分解:
        <select id="sel-auto-dust" style="border:2px solid var(--ink);border-radius:8px;padding:2px 5px;background:#fff">
          <option value="none" ${state.autoDismantleBelow === 'none' ? 'selected' : ''}>关闭</option>
          <option value="uncommon" ${state.autoDismantleBelow === 'uncommon' ? 'selected' : ''}>普通</option>
          <option value="rare" ${state.autoDismantleBelow === 'rare' ? 'selected' : ''}>精良以下</option>
          <option value="epic" ${state.autoDismantleBelow === 'epic' ? 'selected' : ''}>稀有以下</option>
        </select>
      </label>
    </div>

    <div class="subtabs">
      <button class="subtab ${slotFilter === 'all' ? 'is-on' : ''}" data-slot-filter="all" type="button">全部</button>
      ${GEAR_SLOTS.map((s) => `<button class="subtab ${slotFilter === s.id ? 'is-on' : ''}" data-slot-filter="${s.id}" type="button">${s.name}</button>`).join('')}
    </div>

    <div class="inv-grid">${invHtml}</div>
  `;
}

function renderSetsView(state, stats) {
  const ownedKey = new Set();
  for (const it of [...state.inventory, ...Object.values(state.equipped)]) {
    if (it) ownedKey.add(`${it.setId}:${it.slot}`);
  }

  return `
    <div class="muted-hint">
      每个钓点产出 2 套专属质变套装。点击下方任意部位格子可消耗 <strong>星鳞粉尘</strong>（高阶加结晶）定向锻造缺失部位，告别 6 缺 1！
    </div>
    <div class="set-list">
      ${SETS.map((s) => {
        const eqCount = stats.setCounts[s.id] || 0;
        const spot = SPOT_MAP[s.spotId];
        const forge = calcForgeCost(s, stats);
        return `
          <div class="set-box">
            <div class="set-box-head">
              <img src="${setEmblemPath(s.id)}" alt="${esc(s.name)}">
              <div style="flex:1;min-width:0">
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                  <strong style="font-size:14px">${esc(s.name)}</strong>
                  <span class="pill-tag" style="background:${s.color};color:#fff">${esc(s.tag)}</span>
                  <span class="pill-tag">${esc(spot?.name || '')}</span>
                </div>
                <div style="font-size:11.5px;color:var(--dim);margin-top:2px">
                  已穿戴 <strong>${eqCount}/7</strong> · 定向锻造: ✨${fmtNum(forge.dust)}${forge.crystals ? ` + 🔮${forge.crystals}` : ''}
                </div>
              </div>
              <button class="sk-btn xs pri" data-equip-set="${s.id}" type="button">一键穿本套</button>
            </div>
            <div class="set-bonuses">
              ${[2, 4, 7].map((req) => {
                const b = s.bonuses[req];
                const active = eqCount >= req;
                return `<div class="set-b-row ${active ? 'is-active' : ''}">
                  <strong>[${req}件] ${esc(b.title)}：</strong>${esc(b.desc)}
                </div>`;
              }).join('')}
            </div>
            <div class="set-slots-mini">
              ${GEAR_SLOTS.map((sl) => {
                const has = ownedKey.has(`${s.id}:${sl.id}`);
                return `
                  <button class="forge-cell ${has ? 'owned' : ''}" data-forge-set="${s.id}" data-forge-slot="${sl.id}" type="button" title="点击定向锻造：${esc(s.pieces[sl.id])}">
                    <img src="${gearAssetPath(s.id, sl.id)}" alt="${esc(sl.name)}">
                    <span>${sl.short}${has ? '✓' : '+'}</span>
                  </button>`;
              }).join('')}
            </div>
          </div>`;
      }).join('')}
    </div>
  `;
}

export function openGearDetailModal(uid, store, ui) {
  const found = findGear(store, uid);
  if (!found) return;
  const { item, equipped } = found;
  const setDef = SET_MAP[item.setId];
  const rMeta = RARITY_META[item.rarity];
  const slotMeta = GEAR_SLOT_MAP[item.slot];
  const stats = store.stats;
  const cost1 = calcUpgradeCost(item, stats);
  const dustBack = calcDismantleDust(item, stats);
  const isMax = (item.level || 1) >= MAX_GEAR_LEVEL;
  const eqCount = stats.setCounts[item.setId] || 0;
  let affordSteps = 0;
  let simCoins = store.state.coins;
  for (let s = 0; s < 5 && (item.level || 1) + s < MAX_GEAR_LEVEL; s++) {
    const c = calcUpgradeCost({ ...item, level: (item.level || 1) + s }, stats);
    if (simCoins >= c) { simCoins -= c; affordSteps++; } else break;
  }

  ui.openModal(`
    <div style="display:flex;align-items:center;gap:14px">
      <div class="slot-card r-${item.rarity}" style="width:94px;flex-shrink:0;cursor:default">
        <span class="slot-lv">+${item.level}</span>
        <img src="${gearAssetPath(item.setId, item.slot)}" style="width:68px;height:68px" alt="">
      </div>
      <div style="flex:1">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          <span class="pill-tag" style="background:${rMeta.color};color:#fff">${rMeta.label}</span>
          <span class="pill-tag">${slotMeta.name}</span>
          <span class="pill-tag">${esc(setDef.name)} (${eqCount}/7)</span>
        </div>
        <h2 style="margin:6px 0 4px;font-size:19px">${esc(item.name)}</h2>
        <div style="font-size:12.5px;color:var(--dim)">${esc(slotMeta.visual)}</div>
        <div style="margin-top:6px;font-weight:900;color:#5a4fd8">有效战力：⚡ ${fmtNum(calcGearEffectivePower(item))} <span style="color:var(--dim);font-weight:600">（上限 +${MAX_GEAR_LEVEL}）</span></div>
      </div>
    </div>

    <div style="margin:12px 0;padding:10px 12px;border:2px solid var(--ink);border-radius:12px;background:#faf9ff">
      <div style="font-weight:900;font-size:13px;margin-bottom:4px">装备词缀（每 +5 级词缀大幅增强）</div>
      ${(item.affixes || []).map((af) => {
        const def = AFFIX_MAP[af.id];
        const scaled = Math.round(af.value * (1 + Math.floor(((item.level || 1) - 1) / 5) * 0.12));
        return `<div class="stat-row"><span>✦ ${esc(def?.label || af.id)}</span><strong>+${scaled}${def?.unit || ''}</strong></div>`;
      }).join('')}
    </div>

    <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;margin-top:14px">
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button id="m-upg1" class="sk-btn gold" type="button" ${isMax || store.state.coins < cost1 ? 'disabled' : ''}>
          ${isMax ? '已满级' : `⬆️ 强化 +1 (🪙 ${fmtNum(cost1)})`}
        </button>
        <button id="m-upg5" class="sk-btn pri" type="button" ${isMax || affordSteps < 2 ? 'disabled' : ''}>
          ${isMax ? '已满级' : affordSteps >= 5 ? '⬆️ 连续强化 ×5' : affordSteps >= 2 ? `⬆️ 连续强化 ×${affordSteps}` : '⬆️ 连续强化 ×5'}
        </button>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button id="m-eq" class="sk-btn ${equipped ? '' : 'hot'}" type="button">${equipped ? '卸下' : '⚔️ 立即穿戴'}</button>
        <button id="m-lock" class="sk-btn" type="button">${item.locked ? '🔓 解锁' : '🔒 锁定'}</button>
        ${!equipped ? `<button id="m-dust" class="sk-btn" type="button" ${item.locked ? 'disabled' : ''}>♻️ 分解 (+✨${dustBack})</button>` : ''}
        <button id="m-close" class="sk-btn" type="button">关闭</button>
      </div>
    </div>
  `, (box) => {
    box.querySelector('#m-upg1')?.addEventListener('click', () => {
      const r = upgradeGear(store, uid, 1);
      if (r.ok) {
        sfxAudio.upgrade();
        ui.refresh();
        openGearDetailModal(uid, store, ui);
      }
    });
    box.querySelector('#m-upg5')?.addEventListener('click', () => {
      const r = upgradeGear(store, uid, 5);
      if (r.ok) {
        sfxAudio.upgrade();
        ui.refresh();
        openGearDetailModal(uid, store, ui);
      }
    });
    box.querySelector('#m-eq')?.addEventListener('click', () => {
      if (equipped) {
        unequipGear(store, item.slot);
      } else {
        equipGear(store, uid);
        store.emit('stage-fx', { type: 'gear-swap', slot: item.slot, setId: item.setId });
      }
      sfxAudio.uiClick();
      ui.closeModal();
      ui.refresh();
    });
    box.querySelector('#m-lock')?.addEventListener('click', () => {
      toggleGearLock(store, uid);
      openGearDetailModal(uid, store, ui);
      ui.refresh();
    });
    box.querySelector('#m-dust')?.addEventListener('click', () => {
      dismantleGear(store, uid);
      sfxAudio.uiClick();
      ui.closeModal();
      ui.refresh();
    });
    box.querySelector('#m-close')?.addEventListener('click', () => ui.closeModal());
  });
}
