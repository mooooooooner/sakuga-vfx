// 60 Weird Catches Encyclopedia (Silhouettes, Crown Records, 4 Visual Variants & Permanent Value Bonus!)

import { SPOTS, RARITY_META, SPOT_MAP } from '../data/spots.js';
import { FISH_LIST, VARIANTS } from '../data/fish.js';
import { fmtWeight, esc } from '../core/format.js';
import { sfxAudio } from '../core/audio.js';

let codexSpotFilter = 'all';

export function renderCodexPanel(container, store, ui) {
  const state = store.state;
  const stats = store.stats;
  const discoveredCount = Object.keys(state.codex).length;
  const crownCount = Object.values(state.codex).filter((c) => c.crown).length;
  const variantCount = Object.values(state.codex).reduce((a, c) => a + Object.keys(c.variants || {}).length, 0);

  const list = FISH_LIST.filter((f) => codexSpotFilter === 'all' || f.spotId === codexSpotFilter);

  container.innerHTML = `
    <div class="sec-head">
      <h2>📖 异界奇物图鉴 (${discoveredCount} / ${FISH_LIST.length})</h2>
      <span class="pill-tag" style="background:#fff4d2">永久收藏价值 ×${stats.codexValueBonus.toFixed(2)}</span>
    </div>

    <div style="font-size:12px;color:var(--dim);display:flex;gap:12px;flex-wrap:wrap">
      <span>👑 皇冠巨物: <strong>${crownCount}</strong></span>
      <span>✨ 特殊变异形态: <strong>${variantCount}</strong></span>
      <span>每收集 3 种新奇物可获 1 点天赋星辰！</span>
    </div>

    <div class="subtabs">
      <button class="subtab ${codexSpotFilter === 'all' ? 'is-on' : ''}" data-cspot="all" type="button">全部</button>
      ${SPOTS.map((s) => `<button class="subtab ${codexSpotFilter === s.id ? 'is-on' : ''}" data-cspot="${s.id}" type="button">${s.index}.${s.name.slice(0, 4)}</button>`).join('')}
    </div>

    <div class="codex-grid">
      ${list.map((f) => {
        const rec = state.codex[f.id];
        const rMeta = RARITY_META[f.rarity];
        if (!rec) {
          return `
            <div class="fish-card unknown" title="尚未发现（产地：${esc(SPOT_MAP[f.spotId]?.name)}）">
              <span class="pill-tag" style="background:${rMeta.color};color:#fff;font-size:10px">${rMeta.label}</span>
              <img src="${f.img}" alt="???">
              <strong style="font-size:11.5px;color:var(--dim)">？？？</strong>
              <div style="font-size:10px;color:var(--dim)">${esc(SPOT_MAP[f.spotId]?.name)}</div>
            </div>`;
        }
        const vars = Object.keys(rec.variants || {});
        return `
          <div class="fish-card r-${f.rarity}" data-fish-id="${f.id}" style="cursor:pointer">
            <span class="pill-tag" style="background:${rMeta.color};color:#fff;font-size:10px">${rMeta.label}</span>
            <img src="${f.img}" alt="${esc(f.name)}">
            <strong style="font-size:11.5px">${esc(f.name)}</strong>
            <div style="font-size:10px;color:var(--dim)">最大 ${fmtWeight(rec.maxWeight)}</div>
            <div class="fish-badges">
              ${rec.crown ? '<span title="皇冠巨物">👑</span>' : ''}
              ${vars.map((vid) => {
                const v = VARIANTS.find((x) => x.id === vid);
                return v ? `<span title="${esc(v.label)}">${v.badge}</span>` : '';
              }).join('')}
              <span style="color:var(--dim)">×${rec.count}</span>
            </div>
          </div>`;
      }).join('')}
    </div>
  `;

  container.querySelectorAll('[data-cspot]').forEach((b) => {
    b.addEventListener('click', () => {
      codexSpotFilter = b.dataset.cspot;
      sfxAudio.uiClick();
      renderCodexPanel(container, store, ui);
    });
  });

  container.querySelectorAll('[data-fish-id]').forEach((card) => {
    card.addEventListener('click', () => {
      const f = FISH_LIST.find((x) => x.id === card.dataset.fishId);
      const rec = store.state.codex[f.id];
      if (!f || !rec) return;
      const rMeta = RARITY_META[f.rarity];
      ui.openModal(`
        <div style="text-align:center">
          <span class="pill-tag" style="background:${rMeta.color};color:#fff">${rMeta.label} · ${esc(SPOT_MAP[f.spotId]?.name)}</span>
          <div style="margin:10px 0">
            <img src="${f.img}" style="width:150px;height:150px;object-fit:contain" alt="${esc(f.name)}">
          </div>
          <h2 style="margin:4px 0">${esc(f.name)} ${rec.crown ? '👑' : ''}</h2>
          <p style="font-size:13px;color:var(--dim);max-width:440px;margin:6px auto">${esc(f.flavor)}</p>
          <div style="margin:10px auto;padding:8px 12px;border:2px solid var(--ink);border-radius:12px;background:#fff5fa;max-width:400px;font-style:italic">
            Koma：「${esc(f.quip)}」
          </div>
          <div style="max-width:360px;margin:10px auto;text-align:left">
            <div class="stat-row"><span>累计钓获</span><strong>${rec.count} 条</strong></div>
            <div class="stat-row"><span>历史最重纪录</span><strong>${fmtWeight(rec.maxWeight)}</strong></div>
            <div class="stat-row"><span>已解锁变异形态</span><strong>${Object.keys(rec.variants || {}).length ? Object.keys(rec.variants).map((vid) => VARIANTS.find((v) => v.id === vid)?.label).join('、') : '常规'}</strong></div>
          </div>
          <button id="m-f-ok" class="sk-btn pri" type="button">关闭</button>
        </div>
      `, (box) => {
        box.querySelector('#m-f-ok')?.addEventListener('click', () => ui.closeModal());
      });
    });
  });
}
