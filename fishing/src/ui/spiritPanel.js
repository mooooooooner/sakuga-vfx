// Fishing Spirit Hatchery, 3-Slot Active Squad & 8 Animated Familiars Panel.

import { SPIRITS, SPIRIT_MAP, SPIRIT_SHARDS_PER_STAR } from '../data/spirits.js';
import { RARITY_META } from '../data/spots.js';
import { hatchSpiritEgg, toggleDeploySpirit } from '../systems/spiritAI.js';
import { esc } from '../core/format.js';
import { sfxAudio } from '../core/audio.js';

export function renderSpiritPanel(container, store, ui) {
  const state = store.state;
  const eggs = state.spiritEggs || 0;
  const active = state.activeSpirits || [];

  container.innerHTML = `
    <div class="sec-head">
      <h2>✨ 钓鱼宠物精灵（上阵 ${active.length} / 3）</h2>
      <button id="btn-hatch-egg" class="sk-btn gold sm" type="button" ${eggs <= 0 ? 'disabled' : ''}>
        🥚 孵化精灵蛋 (${eggs})
      </button>
    </div>

    <div class="set-box" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;background:#f2fbff">
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
        <strong style="font-size:12.5px">当前舞台出战：</strong>
        ${[0, 1, 2].map((i) => {
          const spId = active[i];
          const def = spId ? SPIRIT_MAP[spId] : null;
          if (!def) return `<span class="pill-tag" style="opacity:0.55">空位 ${i + 1}</span>`;
          const st = state.spirits[spId]?.stars || 1;
          return `<span class="set-chip" style="background:#fff">
            <img src="${def.img}" alt=""> ${esc(def.name)} ${'★'.repeat(st)}
          </span>`;
        }).join('')}
      </div>
      <div class="muted-hint">出战精灵会真实出现在垂钓场景里协同工作！</div>
    </div>

    <div class="spirit-grid">
      ${SPIRITS.map((sp) => {
        const rec = state.spirits[sp.id];
        const owned = !!rec;
        const deployed = active.includes(sp.id);
        const rMeta = RARITY_META[sp.rarity];
        const stars = rec?.stars || 0;
        const needNext = stars < 5 ? SPIRIT_SHARDS_PER_STAR[stars + 1] : 0;
        return `
          <div class="spirit-card ${deployed ? 'deployed' : ''} ${owned ? '' : 'unowned'}">
            <div class="spirit-top">
              <img src="${sp.img}" alt="${esc(sp.name)}">
              <div style="flex:1;min-width:0">
                <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap">
                  <strong>${esc(sp.name)}</strong>
                  <span class="pill-tag" style="background:${rMeta.color};color:#fff">${rMeta.label}</span>
                </div>
                <div style="font-size:12px;color:#e08a00;font-weight:900;margin-top:2px">
                  ${owned ? `${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}` : '未孵化'}
                  ${owned && needNext ? `<span style="color:var(--dim);font-weight:600;font-size:11px"> (${rec.shards}/${needNext})</span>` : owned ? ' MAX!' : ''}
                </div>
                <div style="font-size:11px;color:var(--dim)">${esc(sp.role)} · 冷却 ${sp.cooldownSec}s</div>
              </div>
            </div>
            <div style="font-size:11.5px;line-height:1.4">${esc(sp.desc)}</div>
            <div style="font-size:11px;color:var(--dim)">${esc(sp.starBonusDesc)}</div>
            <div style="margin-top:auto">
              <button class="sk-btn xs ${deployed ? 'hot' : 'pri'}" data-deploy-sp="${sp.id}" ${owned ? '' : 'disabled'}>
                ${!owned ? '等待孵化' : deployed ? '✓ 出战中（点击收回）' : '✨ 派遣上阵'}
              </button>
            </div>
          </div>`;
      }).join('')}
    </div>
  `;

  container.querySelector('#btn-hatch-egg')?.addEventListener('click', () => {
    const res = hatchSpiritEgg(store);
    if (!res.ok) return;
    sfxAudio.chestOpen(true);
    const fx = window.SakugaFX;
    if (fx) {
      const r = container.querySelector('#btn-hatch-egg').getBoundingClientRect();
      fx.burst(r.left + scrollX, r.top + scrollY, { r: 64 });
      fx.sfx('don', r.left + scrollX, r.top + scrollY - 30, { size: 46, ...fx.hollow() });
    }
    const sp = res.spiritDef;
    const rMeta = RARITY_META[sp.rarity];
    ui.openModal(`
      <div style="text-align:center">
        <span class="pill-tag" style="background:${rMeta.color};color:#fff">${rMeta.label}精灵</span>
        <div style="margin:10px 0">
          <img src="${sp.img}" style="width:128px;height:128px;object-fit:contain" alt="">
        </div>
        <h2 style="margin:4px 0">
          ${res.isNew ? '🎉 孵化出全新精灵：' : res.starredUp ? '⭐ 精灵升星突破：' : '✨ 获得精灵碎片：'}${esc(sp.name)}！
        </h2>
        <div style="font-size:16px;color:#e08a00;font-weight:900">${'★'.repeat(res.record.stars)}${'☆'.repeat(5 - res.record.stars)}</div>
        <p style="font-size:13px;color:var(--dim);max-width:420px;margin:10px auto">${esc(sp.desc)}</p>
        <button id="m-sp-ok" class="sk-btn hot" type="button">太棒了喵！★</button>
      </div>
    `, (box) => {
      box.querySelector('#m-sp-ok')?.addEventListener('click', () => ui.closeModal());
    });
    ui.refresh();
  });

  container.querySelectorAll('[data-deploy-sp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      toggleDeploySpirit(store, btn.dataset.deploySp);
      sfxAudio.uiClick();
      ui.refresh();
    });
  });
}
