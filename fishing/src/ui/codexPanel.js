// 60 Weird Catches Encyclopedia with REAL relative size silhouettes, size-tier badges, and interaction info!

import { SPOTS, RARITY_META, SPOT_MAP } from '../data/spots.js';
import { FISH_LIST, VARIANTS } from '../data/fish.js';
import { getFishVisualProfile } from '../data/visualProfiles.js';
import { fmtWeight, esc } from '../core/format.js';
import { sfxAudio } from '../core/audio.js';

let codexSpotFilter = 'all';

const BEHAVIOR_LABELS = {
  flip: '轻巧翻跃',
  pinch: '横行夹钩',
  splash: '甩尾飞溅',
  thrash: '剧烈挣扎',
  heavy: '沉重拉坠',
  graceful: '优雅回旋',
  spin: '空中高速旋转',
  golden: '金光庆典',
  puff: '鼓胀弹跳',
  zap: '高压电弧闪烁',
  glide: '滑翔破风',
  breach: '巨浪破水',
  glow: '幽光浮现',
  serpent: '蜿蜒蛇跃',
  tentacle: '触手缠绕',
  float: '失重慢飘',
  hover: '反重力悬停',
  ufo_beam: '牵引光束对决',
  blink: '曲率瞬移',
  gravity: '引力扭曲',
  eldritch: '深渊裂隙破屏',
  keyframe: '原画冲击帧',
};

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
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
        <button id="btn-codex-records" class="sk-btn xs pri" type="button">📜 战绩档案</button>
        <span class="pill-tag" style="background:#fff4d2">永久收藏价值 ×${stats.codexValueBonus.toFixed(2)}</span>
      </div>
    </div>

    <div style="font-size:12px;color:var(--dim);display:flex;gap:12px;flex-wrap:wrap">
      <span>👑 皇冠巨物: <strong>${crownCount}</strong></span>
      <span>✨ 特殊变异形态: <strong>${variantCount}</strong></span>
      <span>图标已按真实体型比例缩放（袖珍 → 泰坦），每 3 种新奇物 +1 天赋星点！</span>
    </div>

    <div class="subtabs">
      <button class="subtab ${codexSpotFilter === 'all' ? 'is-on' : ''}" data-cspot="all" type="button">全部</button>
      ${SPOTS.map((s) => `<button class="subtab ${codexSpotFilter === s.id ? 'is-on' : ''}" data-cspot="${s.id}" type="button">${s.index}.${s.name.slice(0, 4)}</button>`).join('')}
    </div>

    <div class="codex-grid">
      ${list.map((f) => {
        const rec = state.codex[f.id];
        const rMeta = RARITY_META[f.rarity];
        const prof = getFishVisualProfile(f);
        if (!rec) {
          return `
            <div class="fish-card unknown" title="尚未发现（产地：${esc(SPOT_MAP[f.spotId]?.name)} · 体型：${prof.label}）">
              <div style="display:flex;gap:3px;flex-wrap:wrap;justify-content:center">
                <span class="pill-tag" style="background:${rMeta.color};color:#fff;font-size:9.5px">${rMeta.label}</span>
                <span class="size-badge ${prof.cls}">${prof.label}</span>
              </div>
              <div class="codex-img-wrap" style="--fish-px:${prof.codexPx}px">
                <img src="${f.img}" alt="???">
              </div>
              <strong style="font-size:11.5px;color:var(--dim)">？？？</strong>
              <div style="font-size:10px;color:var(--dim)">${esc(SPOT_MAP[f.spotId]?.name)}</div>
            </div>`;
        }
        const vars = Object.keys(rec.variants || {});
        return `
          <div class="fish-card r-${f.rarity}" data-fish-id="${f.id}" role="button" tabindex="0" style="cursor:pointer">
            <div style="display:flex;gap:3px;flex-wrap:wrap;justify-content:center">
              <span class="pill-tag" style="background:${rMeta.color};color:#fff;font-size:9.5px">${rMeta.label}</span>
              <span class="size-badge ${prof.cls}">${prof.label}</span>
            </div>
            <div class="codex-img-wrap" style="--fish-px:${prof.codexPx}px">
              <img src="${f.img}" alt="${esc(f.name)}">
            </div>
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

  container.querySelector('#btn-codex-records')?.addEventListener('click', () => {
    sfxAudio.uiClick();
    ui.openAnalytics?.('records');
  });

  container.querySelectorAll('[data-cspot]').forEach((b) => {
    b.addEventListener('click', () => {
      codexSpotFilter = b.dataset.cspot;
      sfxAudio.uiClick();
      renderCodexPanel(container, store, ui);
    });
  });

  const openFish = (fid) => {
    const f = FISH_LIST.find((x) => x.id === fid);
    if (!f) return;
    const rec = store.state.codex[f.id];
    if (!rec) return;
    const rMeta = RARITY_META[f.rarity];
    const prof = getFishVisualProfile(f);
    const previewPx = Math.round(78 + prof.baseScale * 36);
    ui.openModal(`
      <div style="text-align:center">
        <div style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap">
          <span class="pill-tag" style="background:${rMeta.color};color:#fff">${rMeta.label} · ${esc(SPOT_MAP[f.spotId]?.name)}</span>
          <span class="size-badge ${prof.cls}">体型：${prof.label}（${prof.baseScale.toFixed(2)}×）</span>
          <span class="pill-tag">特性：${BEHAVIOR_LABELS[prof.behavior] || prof.behavior}</span>
        </div>
        <div style="margin:12px 0;min-height:150px;display:grid;place-items:center">
          <img src="${f.img}" style="width:${Math.min(200, previewPx)}px;height:${Math.min(200, previewPx)}px;object-fit:contain" alt="${esc(f.name)}">
        </div>
        <h2 style="margin:4px 0">${esc(f.name)} ${rec.crown ? '👑' : ''}</h2>
        <p style="font-size:13px;color:var(--dim);max-width:440px;margin:6px auto">${esc(f.flavor)}</p>
        <div style="margin:10px auto;padding:8px 12px;border:2px solid var(--ink);border-radius:12px;background:#fff5fa;max-width:400px;font-style:italic">
          Koma：「${esc(f.quip)}」
        </div>
        <div style="max-width:360px;margin:10px auto;text-align:left">
          <div class="stat-row"><span>累计钓获</span><strong>${rec.count} 条</strong></div>
          <div class="stat-row"><span>历史最重纪录</span><strong>${fmtWeight(rec.maxWeight)}</strong></div>
          <div class="stat-row"><span>重量范围</span><strong>${fmtWeight(f.weightRange[0])} ~ ${fmtWeight(f.weightRange[1])}</strong></div>
          <div class="stat-row"><span>已解锁变异形态</span><strong>${Object.keys(rec.variants || {}).length ? Object.keys(rec.variants).map((vid) => VARIANTS.find((v) => v.id === vid)?.label).join('、') : '常规'}</strong></div>
        </div>
        <button id="m-f-ok" class="sk-btn pri" type="button">关闭</button>
      </div>
    `, (box) => {
      box.querySelector('#m-f-ok')?.addEventListener('click', () => ui.closeModal());
    });
  };

  container.querySelectorAll('[data-fish-id]').forEach((card) => {
    card.addEventListener('click', () => openFish(card.dataset.fishId));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openFish(card.dataset.fishId);
      }
    });
  });
}
