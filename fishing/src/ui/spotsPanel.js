// Six Dimensional Fishing Spots Progression + Specialty Baits + Endless Abyss Depth Control.

import { SPOTS, BAITS } from '../data/spots.js';
import { SET_MAP } from '../data/sets.js';
import { canUnlockSpot } from '../core/economy.js';
import { fmtNum, esc } from '../core/format.js';
import { sfxAudio } from '../core/audio.js';

export function renderSpotsPanel(container, store, ui) {
  const state = store.state;
  const stats = store.stats;
  const maxBaits = stats.dualBait ? 2 : 1;

  container.innerHTML = `
    <div class="sec-head">
      <h2>🗺️ 六大维度钓点（超长线探索路线）</h2>
      <div style="display:flex;align-items:center;gap:6px">
        <button id="btn-spot-odds" class="sk-btn xs pri" type="button">🎲 查看爆率</button>
        <span class="pill-tag">已解锁 ${state.unlockedSpots.length} / ${SPOTS.length}</span>
      </div>
    </div>

    ${stats.unlockEndless ? `
      <div class="set-box" style="background:linear-gradient(90deg,#f5ecff,#ffeaf5)">
        <div class="sec-head">
          <strong>🌀 无尽深渊潜航（Depth ${state.endlessDepth}）</strong>
          <div style="display:flex;gap:6px">
            <button id="btn-depth-down" class="sk-btn xs" ${state.endlessDepth <= 0 ? 'disabled' : ''}>-1 层</button>
            <button id="btn-depth-up" class="sk-btn xs hot">+1 层</button>
          </div>
        </div>
        <div style="font-size:12px;color:var(--dim);margin-top:4px">
          当前增益：渔获价值 <strong>+${state.endlessDepth * 18}%</strong> · 异色变异率 <strong>+${state.endlessDepth * 8}%</strong> · 稀有权重 <strong>+${(state.endlessDepth * 5)}%</strong>（深度越高拉力越沉）
        </div>
      </div>
    ` : ''}

    <div style="display:flex;flex-direction:column;gap:10px">
      ${SPOTS.map((sp) => {
        const unlocked = state.unlockedSpots.includes(sp.id);
        const active = state.currentSpotId === sp.id;
        const check = canUnlockSpot(state, sp);
        const setNames = sp.sets.map((id) => SET_MAP[id]?.name).join(' / ');
        return `
          <div class="spot-card ${active ? 'active' : ''} ${unlocked ? '' : 'locked'}">
            <img class="spot-thumb" src="${sp.scene}" alt="${esc(sp.name)}">
            <div style="display:flex;flex-direction:column;justify-content:space-between;gap:5px">
              <div>
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                  <strong style="font-size:14.5px">${sp.index}. ${esc(sp.name)}</strong>
                  <span class="pill-tag">基准 🪙${fmtNum(sp.baseValue)}</span>
                  ${active ? `<span class="pill-tag" style="background:var(--acc);color:#fff">垂钓中</span>` : ''}
                </div>
                <div style="font-size:11.5px;color:var(--dim);margin-top:2px">${esc(sp.subtitle)}</div>
                <div style="font-size:11.5px;margin-top:3px">产出套装：<strong>${esc(setNames)}</strong></div>
              </div>
              ${unlocked ? `
                <div>
                  <button class="sk-btn xs ${active ? '' : 'pri'}" data-goto-spot="${sp.id}" ${active ? 'disabled' : ''}>
                    ${active ? '✓ 当前所在' : '⛵ 前往该钓点'}
                  </button>
                </div>
              ` : `
                <div style="font-size:11.5px;display:flex;flex-wrap:wrap;gap:6px;align-items:center">
                  <span style="color:${check.hasCoins ? 'var(--green)' : '#c93356'}">🪙 ${fmtNum(state.coins)}/${fmtNum(sp.unlock.coins)}</span>
                  <span style="color:${check.hasCatches ? 'var(--green)' : '#c93356'}">🎣 ${fmtNum(check.catches)}/${fmtNum(sp.unlock.catches)}</span>
                  <span style="color:${check.hasSpecies ? 'var(--green)' : '#c93356'}">📖 ${check.uniqueSpecies}/${sp.unlock.species}种</span>
                  ${check.reqPower > 0 ? `<span style="color:${check.hasPower ? 'var(--green)' : '#c93356'}">⚡ 战力 ${fmtNum(check.power)}/${fmtNum(check.reqPower)}</span>` : ''}
                  <button class="sk-btn xs gold" data-unlock-spot="${sp.id}" ${check.ok ? '' : 'disabled'}>🔓 解锁钓点</button>
                </div>
              `}
            </div>
          </div>`;
      }).join('')}
    </div>

    <div class="sec-head" style="margin-top:8px">
      <h2>🪱 特效功能鱼饵（可同时装 ${maxBaits} 种）</h2>
    </div>
    <div class="bait-grid">
      ${BAITS.map((b) => {
        const qty = state.baits[b.id] || 0;
        const on = state.activeBaits.includes(b.id) && qty > 0;
        const spotScale = Math.max(1, Math.pow(3.2, state.unlockedSpots.length - 1));
        const price = Math.round(b.costPerPack * Math.sqrt(spotScale));
        return `
          <div class="bait-card ${on ? 'is-on' : ''}">
            <div class="bait-head">
              <img src="${b.img}" alt="">
              <div>
                <strong>${esc(b.name)}</strong>
                <div style="font-size:11px;color:var(--dim)">库存 ×${qty}</div>
              </div>
            </div>
            <div style="font-size:11.5px;color:var(--dim)">${esc(b.desc)}</div>
            <div style="display:flex;gap:6px;margin-top:auto">
              <button class="sk-btn xs ${on ? 'hot' : 'pri'}" data-toggle-bait="${b.id}" ${qty <= 0 ? 'disabled' : ''}>
                ${on ? '✓ 挂载中' : '挂载'}
              </button>
              <button class="sk-btn xs gold" data-buy-bait="${b.id}" data-bait-price="${price}" ${state.coins < price ? 'disabled' : ''}>
                买 ${b.packCount} 份 (🪙${fmtNum(price)})
              </button>
            </div>
          </div>`;
      }).join('')}
    </div>
  `;

  container.querySelector('#btn-spot-odds')?.addEventListener('click', () => {
    sfxAudio.uiClick();
    ui.openAnalytics?.('prob', { spotId: state.currentSpotId });
  });

  container.querySelector('#btn-depth-down')?.addEventListener('click', () => {
    const prev = state.endlessDepth;
    state.endlessDepth = Math.max(0, state.endlessDepth - 1);
    if (state.endlessDepth !== prev) ui.depthChange?.(state.endlessDepth, -1);
    store.touch('depth', true);
    ui.refresh();
  });
  container.querySelector('#btn-depth-up')?.addEventListener('click', () => {
    state.endlessDepth += 1;
    ui.depthChange?.(state.endlessDepth, 1);
    store.touch('depth', true);
    ui.refresh();
  });

  container.querySelectorAll('[data-goto-spot]').forEach((b) => {
    b.addEventListener('click', () => {
      sfxAudio.uiClick();
      ui.gotoSpot?.(b.dataset.gotoSpot);
    });
  });

  container.querySelectorAll('[data-unlock-spot]').forEach((b) => {
    b.addEventListener('click', () => {
      const sp = SPOTS.find((s) => s.id === b.dataset.unlockSpot);
      if (!sp) return;
      const check = canUnlockSpot(state, sp);
      if (!check.ok) return;
      state.coins -= sp.unlock.coins;
      state.unlockedSpots.push(sp.id);
      sfxAudio.fever();
      store.pushLog({ kind: 'special', text: `⛵ 解锁全新维度钓点：【${sp.name}】！额外获得 2 点天赋星辰！` });
      store.touch('spot-unlock', true);
      if (ui.gotoSpot) {
        ui.gotoSpot(sp.id);
        setTimeout(() => {
          if (state.currentSpotId === sp.id) store.emit('stage-fx', { type: 'spot-unlock', spotId: sp.id });
        }, 420);
      } else {
        state.currentSpotId = sp.id;
        store.emit('stage-fx', { type: 'spot-unlock', spotId: sp.id });
        ui.refresh();
      }
    });
  });

  container.querySelectorAll('[data-buy-bait]').forEach((b) => {
    b.addEventListener('click', () => {
      const bid = b.dataset.buyBait;
      const price = Number(b.dataset.baitPrice);
      const baitDef = BAITS.find((x) => x.id === bid);
      if (!baitDef || state.coins < price) return;
      state.coins -= price;
      state.baits[bid] = (state.baits[bid] || 0) + baitDef.packCount;
      sfxAudio.upgrade();
      store.touch('bait-buy', true);
      ui.refresh();
    });
  });

  container.querySelectorAll('[data-toggle-bait]').forEach((b) => {
    b.addEventListener('click', () => {
      const bid = b.dataset.toggleBait;
      const idx = state.activeBaits.indexOf(bid);
      let mounted = false;
      if (idx >= 0) {
        state.activeBaits.splice(idx, 1);
        sfxAudio.uiClick();
      } else {
        while (state.activeBaits.length >= maxBaits) state.activeBaits.shift();
        state.activeBaits.push(bid);
        mounted = true;
        sfxAudio.baitEquip(bid);
      }
      store.emit('stage-fx', { type: 'bait-change', baitId: bid, mounted });
      store.touch('bait-toggle', true);
      ui.refresh();
    });
  });
}
