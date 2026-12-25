// Chest Inventory & Explosive Sakuga Chest Opening Stage!

import { CHESTS, RARITY_META, SPOT_MAP } from '../data/spots.js';
import { SET_MAP, GEAR_SLOT_MAP, gearAssetPath } from '../data/sets.js';
import { openChests, autoEquipBestSet } from '../systems/chestSystem.js';
import { calcGearEffectivePower } from '../core/economy.js';
import { fmtNum, esc } from '../core/format.js';
import { sfxAudio } from '../core/audio.js';

export function renderChestPanel(container, store, ui) {
  const state = store.state;
  const totalChests = Object.values(state.chests).reduce((a, b) => a + (b || 0), 0);

  container.innerHTML = `
    <div class="sec-head">
      <h2>📦 异界宝箱台（共 ${totalChests} 个）</h2>
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
        <button id="btn-chest-odds" class="sk-btn xs pri" type="button">🎲 爆率表</button>
        <label style="font-size:12px;display:flex;align-items:center;gap:5px;cursor:pointer">
          <input id="chk-auto-open" type="checkbox" ${state.autoOpenChests ? 'checked' : ''} style="accent-color:#ff5fa8">
          挂机自动开箱
        </label>
      </div>
    </div>

    <div class="muted-hint">
      不同钓点掉落对应阶梯宝箱。开箱内置<strong>防 6 缺 1 智能加权</strong>（未拥有部位权重 ×1.35），也可在工坊用星鳞粉尘定向锻造缺失部位！
    </div>

    <div class="chest-grid">
      ${CHESTS.map((c) => {
        const cnt = state.chests[c.id] || 0;
        const spot = SPOT_MAP[c.spotId];
        const setNames = c.sets.map((sid) => SET_MAP[sid]?.name).join(' / ');
        return `
          <div class="chest-card">
            <img src="${c.closedImg}" alt="${esc(c.name)}">
            <strong>${esc(c.name)}</strong>
            <div style="font-size:11px;color:var(--dim)">${esc(spot?.name)} · ${esc(setNames)}</div>
            <div class="chest-count">库存 ×${cnt}</div>
            <div class="chest-btns">
              <button class="sk-btn xs hot" data-open-id="${c.id}" data-open-n="1" ${cnt < 1 ? 'disabled' : ''}>开 1 个</button>
              <button class="sk-btn xs pri" data-open-id="${c.id}" data-open-n="10" ${cnt < 2 ? 'disabled' : ''}>连开 ×${Math.min(10, Math.max(2, cnt))}</button>
              <button class="sk-btn xs gold" data-open-id="${c.id}" data-open-n="${cnt}" ${cnt < 2 ? 'disabled' : ''}>全开</button>
            </div>
          </div>`;
      }).join('')}
    </div>
  `;

  container.querySelector('#btn-chest-odds')?.addEventListener('click', () => {
    sfxAudio.uiClick();
    ui.openAnalytics?.('prob', { chestId: `chest_${Math.max(1, store.state.unlockedSpots.length)}` });
  });

  container.querySelector('#chk-auto-open')?.addEventListener('change', (e) => {
    store.state.autoOpenChests = e.target.checked;
    store.touch('setting', true);
  });

  container.querySelectorAll('[data-open-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.openId;
      const n = Number(btn.dataset.openN) || 1;
      const rect = btn.getBoundingClientRect();
      const fxX = rect.width > 0 ? rect.left + scrollX + rect.width / 2 : scrollX + innerWidth / 2;
      const fxY = rect.height > 0 ? rect.top + scrollY : scrollY + innerHeight / 2;
      const res = openChests(store, id, n);
      if (res.opened > 0) {
        const hasHigh = res.drops.some((d) => ['epic', 'legendary', 'mythic'].includes(d.item.rarity));
        sfxAudio.chestOpen(hasHigh);
        showChestResultModal(res, store, ui);
        ui.refresh();
      }
    });
  });
}

function showChestResultModal(res, store, ui) {
  const { chestDef, opened, drops, upgradedCount, autoDust } = res;
  const shown = drops.slice(0, 24);
  const hiddenCount = Math.max(0, drops.length - shown.length);

  ui.openModal(`
    <div style="text-align:center">
      <img src="${chestDef.openImg}" style="width:96px;height:96px;object-fit:contain" alt="">
      <h2 style="margin:4px 0">💥 开启了 ${opened} 个【${esc(chestDef.name)}】！</h2>
      <div style="font-size:12.5px;color:var(--dim)">
        共获得 <strong>${drops.length}</strong> 件战利品
        ${upgradedCount ? ` · <span style="color:#ff3377;font-weight:900">⬆️ ${upgradedCount} 个宝箱现场升阶变身！</span>` : ''}
        ${autoDust ? ` · 自动分解转化 ✨${fmtNum(autoDust)} 粉尘` : ''}
      </div>
    </div>

    <div class="loot-grid">
      ${shown.map((d) => {
        const it = d.item;
        const rMeta = RARITY_META[it.rarity];
        const setDef = SET_MAP[it.setId];
        return `
          <div class="loot-card r-${it.rarity}" style="${d.dismantledDust ? 'opacity:0.6' : ''}">
            <div style="display:flex;gap:3px;flex-wrap:wrap;justify-content:center">
              <span class="pill-tag" style="background:${rMeta.color};color:#fff">${rMeta.label}</span>
              ${d.isNewSlot ? `<span class="pill-tag" style="background:#ff5fa8;color:#fff">NEW!</span>` : ''}
              ${d.upgraded ? `<span class="pill-tag" style="background:#ffd152">升阶</span>` : ''}
              ${d.quantumBonus ? `<span class="pill-tag" style="background:#2be3ff">量子</span>` : ''}
            </div>
            <img src="${gearAssetPath(it.setId, it.slot)}" alt="">
            <strong style="font-size:12px">${esc(it.name)}</strong>
            <div style="font-size:10.5px;color:var(--dim)">${esc(setDef.name)} · ${GEAR_SLOT_MAP[it.slot].name}</div>
            <div style="font-size:11px;font-weight:900;color:#5a4fd8">
              ${d.dismantledDust ? `♻️ +✨${d.dismantledDust}` : `⚡ ${fmtNum(calcGearEffectivePower(it))}`}
            </div>
          </div>`;
      }).join('')}
    </div>
    ${hiddenCount ? `<div class="muted-hint" style="text-align:center">...其余 ${hiddenCount} 件已全部存入背包！</div>` : ''}

    <div style="display:flex;gap:10px;justify-content:center;margin-top:14px">
      <button id="m-loot-equip" class="sk-btn hot" type="button">⚡ 一键穿戴更强装备</button>
      <button id="m-loot-close" class="sk-btn" type="button">收下战利品</button>
    </div>
  `, (box) => {
    box.querySelector('#m-loot-equip')?.addEventListener('click', () => {
      autoEquipBestSet(store);
      sfxAudio.upgrade();
      ui.closeModal();
      ui.refresh();
    });
    box.querySelector('#m-loot-close')?.addEventListener('click', () => ui.closeModal());
  });
}
