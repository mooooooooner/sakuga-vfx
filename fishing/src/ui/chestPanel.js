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
    const curChest = CHESTS.find((c) => c.spotId === store.state.currentSpotId)?.id || 'chest_1';
    ui.openAnalytics?.('prob', { chestId: curChest });
  });

  container.querySelector('#chk-auto-open')?.addEventListener('change', (e) => {
    store.state.autoOpenChests = e.target.checked;
    store.touch('setting', true);
  });

  container.querySelectorAll('[data-open-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.openId;
      const n = Number(btn.dataset.openN) || 1;
      const res = openChests(store, id, n);
      if (res.opened > 0) {
        showChestResultModal(res, store, ui);
        ui.refresh();
      }
    });
  });
}

const RARITY_RANK = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4, mythic: 5 };

function showChestResultModal(res, store, ui) {
  const { chestDef, opened, drops, upgradedCount, autoDust } = res;
  // Sort highest rarity + newly unlocked slots FIRST so Mythic #25+ is never hidden!
  const sortedDrops = [...drops].sort((a, b) => {
    const rDiff = (RARITY_RANK[b.item.rarity] || 0) - (RARITY_RANK[a.item.rarity] || 0);
    if (rDiff !== 0) return rDiff;
    if (a.isNewSlot !== b.isNewSlot) return b.isNewSlot ? 1 : -1;
    return calcGearEffectivePower(b.item) - calcGearEffectivePower(a.item);
  });
  const shown = sortedDrops.slice(0, 24);
  const hiddenCount = Math.max(0, drops.length - shown.length);

  let bestRarity = 'common';
  for (const d of drops) {
    if ((RARITY_RANK[d.item.rarity] || 0) > (RARITY_RANK[bestRarity] || 0)) bestRarity = d.item.rarity;
  }
  const hasHigh = ['epic', 'legendary', 'mythic'].includes(bestRarity);
  const bestColor = RARITY_META[bestRarity]?.color || chestDef.color || '#ff5fa8';

  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let revealTimers = [];
  const clearRevealTimers = () => {
    revealTimers.forEach(clearTimeout);
    revealTimers = [];
  };

  ui.openModal(`
    <div class="chest-reveal-stage ${reduceMotion ? 'is-revealed' : 'is-shaking'}" id="chest-reveal-stage" style="--chest-glow:${bestColor}">
      <div class="chest-hero-wrap" id="chest-hero-wrap" title="点击跳过开箱动画" role="button" tabindex="0">
        <div class="chest-burst-rays"></div>
        <div class="chest-burst-flash"></div>
        <img class="chest-hero-closed" src="${chestDef.closedImg}" alt="${esc(chestDef.name)}">
        <img class="chest-hero-open" src="${chestDef.openImg}" alt="${esc(chestDef.name)}">
      </div>
      <h2 class="chest-reveal-title" id="chest-reveal-title">
        ${reduceMotion ? `💥 开启了 ${opened} 个【${esc(chestDef.name)}】！` : `✨ 蓄力开箱中…`}
      </h2>
      <div class="chest-reveal-sub" style="font-size:12.5px;color:var(--dim)">
        共获得 <strong>${drops.length}</strong> 件战利品
        ${upgradedCount ? ` · <span style="color:#d92678;font-weight:900">⬆️ ${upgradedCount} 个宝箱现场升阶变身！</span>` : ''}
        ${autoDust ? ` · 自动分解转化 ✨${fmtNum(autoDust)} 粉尘` : ''}
      </div>

      <div class="loot-grid">
        ${shown.map((d, idx) => {
          const it = d.item;
          const rMeta = RARITY_META[it.rarity];
          const setDef = SET_MAP[it.setId];
          const shine = it.rarity === 'mythic' || it.rarity === 'legendary' ? 'is-shiny-loot' : '';
          return `
            <div class="loot-card r-${it.rarity} ${shine}" style="--card-i:${Math.min(idx, 14)};${d.dismantledDust ? 'opacity:0.65' : ''}">
              <div style="display:flex;gap:3px;flex-wrap:wrap;justify-content:center">
                <span class="pill-tag" style="background:${rMeta.color};color:#fff">${rMeta.label}</span>
                ${d.isNewSlot ? `<span class="pill-tag" style="background:#d92678;color:#fff">NEW!</span>` : ''}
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
      ${hiddenCount ? `<div class="muted-hint chest-reveal-sub" style="text-align:center">...其余 ${hiddenCount} 件已全部存入背包（高稀有度已优先展示）！</div>` : ''}

      <div class="chest-reveal-actions" style="display:flex;gap:10px;justify-content:center;margin-top:14px">
        <button id="m-loot-equip" class="sk-btn hot" type="button">⚡ 一键穿戴更强装备</button>
        <button id="m-loot-close" class="sk-btn" type="button">收下战利品</button>
      </div>
    </div>
  `, (box) => {
    const stageEl = box.querySelector('#chest-reveal-stage');
    const titleEl = box.querySelector('#chest-reveal-title');
    let revealed = reduceMotion;

    const doReveal = () => {
      if (revealed) return;
      revealed = true;
      clearRevealTimers();
      stageEl?.classList.remove('is-shaking');
      stageEl?.classList.add('is-revealed');
      if (titleEl) titleEl.textContent = `💥 开启了 ${opened} 个【${chestDef.name}】！`;
      sfxAudio.chestOpen(hasHigh);
    };

    if (!reduceMotion) {
      sfxAudio.chestShake();
      revealTimers.push(setTimeout(() => sfxAudio.chestShake(), 140));
      revealTimers.push(setTimeout(() => sfxAudio.chestShake(), 270));
      revealTimers.push(setTimeout(doReveal, 420));
    } else {
      sfxAudio.chestOpen(hasHigh);
    }

    const hero = box.querySelector('#chest-hero-wrap');
    hero?.addEventListener('click', doReveal);
    hero?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); doReveal(); }
    });
    box.querySelector('#m-loot-equip')?.addEventListener('click', () => {
      clearRevealTimers();
      autoEquipBestSet(store);
      sfxAudio.upgrade();
      ui.closeModal();
      ui.refresh();
    });
    box.querySelector('#m-loot-close')?.addEventListener('click', () => {
      clearRevealTimers();
      ui.closeModal();
    });
  }, clearRevealTimers);
}
