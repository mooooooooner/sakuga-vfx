// Interactive Draggable SVG Constellation Talent Star Map (4 Branches + 12 Game-Changing Keystones!)

import { TALENTS, TALENT_MAP, TALENT_BRANCHES } from '../data/talents.js';
import { calcTotalTalentPoints, calcSpentTalentPoints } from '../core/economy.js';
import { esc } from '../core/format.js';
import { sfxAudio } from '../core/audio.js';

let selectedId = 'origin';
let viewX = 0;
let viewY = 0;
let zoom = 1;

function canInvest(state, node, avail) {
  const rank = state.talents[node.id] || 0;
  if (rank >= node.maxRank) return { ok: false, reason: '已满级' };
  if (avail < node.cost) return { ok: false, reason: `星点不足（需 ${node.cost} 点）` };
  for (const reqId of node.requires || []) {
    if ((state.talents[reqId] || 0) <= 0) {
      return { ok: false, reason: `需先点亮【${TALENT_MAP[reqId]?.name || reqId}】` };
    }
  }
  return { ok: true };
}

export function renderTalentPanel(container, store, ui) {
  const state = store.state;
  const totalPts = calcTotalTalentPoints(state);
  const spentPts = calcSpentTalentPoints(state);
  const avail = Math.max(0, totalPts - spentPts);
  const sel = TALENT_MAP[selectedId] || TALENTS[0];
  const selRank = state.talents[sel.id] || 0;
  const check = canInvest(state, sel, avail);
  const branchMeta = TALENT_BRANCHES[sel.branch];

  const vbW = 840 / zoom;
  const vbH = 520 / zoom;
  const vbX = viewX - vbW / 2;
  const vbY = viewY - vbH / 2;

  // Build SVG constellation edges
  const edgesSvg = TALENTS.flatMap((n) => (n.requires || []).map((reqId) => {
    const p = TALENT_MAP[reqId];
    if (!p) return '';
    const lit = (state.talents[n.id] || 0) > 0 && (state.talents[reqId] || 0) > 0;
    const ready = (state.talents[reqId] || 0) > 0;
    const col = lit ? TALENT_BRANCHES[n.branch].color : ready ? 'rgba(255,255,255,0.45)' : 'rgba(180,175,230,0.18)';
    return `<line x1="${p.x}" y1="${p.y}" x2="${n.x}" y2="${n.y}" stroke="${col}" stroke-width="${lit ? 4 : 2.2}" stroke-dasharray="${lit ? '' : '6 4'}" />`;
  })).join('');

  // Build SVG nodes
  const nodesSvg = TALENTS.map((n) => {
    const rank = state.talents[n.id] || 0;
    const col = TALENT_BRANCHES[n.branch].color;
    const unlocked = rank > 0;
    const availNow = canInvest(state, n, avail).ok;
    const isSel = n.id === sel.id;
    const r = n.keystone ? 21 : 15;

    const shape = n.keystone
      ? `<polygon points="${n.x},${n.y - r} ${n.x + r},${n.y} ${n.x},${n.y + r} ${n.x - r},${n.y}" fill="${unlocked ? col : '#1f1a4d'}" stroke="${isSel ? '#ffd84d' : unlocked ? '#ffffff' : availNow ? col : '#56508a'}" stroke-width="${isSel ? 4 : 2.6}" />`
      : `<circle cx="${n.x}" cy="${n.y}" r="${r}" fill="${unlocked ? col : '#1f1a4d'}" stroke="${isSel ? '#ffd84d' : unlocked ? '#ffffff' : availNow ? col : '#56508a'}" stroke-width="${isSel ? 4 : 2.4}" />`;

    return `
      <g class="t-node" data-tid="${n.id}" style="cursor:pointer">
        ${availNow && !unlocked ? `<circle cx="${n.x}" cy="${n.y}" r="${r + 7}" fill="none" stroke="${col}" stroke-width="1.8" opacity="0.65" />` : ''}
        ${shape}
        <text x="${n.x}" y="${n.y + 4}" text-anchor="middle" fill="#ffffff" font-size="${n.keystone ? 11 : 10}" font-weight="900">${rank}/${n.maxRank}</text>
        <text x="${n.x}" y="${n.y + r + 14}" text-anchor="middle" fill="${unlocked || isSel ? '#ffffff' : '#b7b2e8'}" font-size="11" font-weight="800">${esc(n.name.replace('基石：', '★'))}</text>
      </g>`;
  }).join('');

  container.innerHTML = `
    <div class="sec-head">
      <h2>🌌 天赋星图（可用星点: <span style="color:var(--acc)">${avail}</span> / ${totalPts}）</h2>
      <div style="display:flex;gap:6px">
        <button id="btn-t-center" class="sk-btn xs" type="button">🎯 居中</button>
        <button id="btn-t-respec" class="sk-btn xs" type="button" ${spentPts <= 0 ? 'disabled' : ''}>🔄 免费洗点</button>
      </div>
    </div>

    <div class="muted-hint">
      提升垂钓等级、收集新物种/皇冠/变异图鉴、解锁新钓点均可获得天赋星点！拖拽星图查看四大分支 12 个质变基石。
    </div>

    <div class="talent-wrap" id="talent-wrap">
      <svg class="talent-svg" id="talent-svg" viewBox="${vbX} ${vbY} ${vbW} ${vbH}">
        <!-- Branch Region Labels -->
        <text x="-250" y="-225" fill="#ff7c86" font-size="14" font-weight="900">🔥 狂澜钓艺</text>
        <text x="165" y="-225" fill="#ffd166" font-size="14" font-weight="900">💎 宝藏猎手</text>
        <text x="-260" y="232" fill="#5cd3ff" font-size="14" font-weight="900">🤖 异界自动</text>
        <text x="165" y="232" fill="#c988ff" font-size="14" font-weight="900">👁️ 旧日之眼</text>
        ${edgesSvg}
        ${nodesSvg}
      </svg>
    </div>

    <div class="talent-info-card">
      <div class="sec-head">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          <span class="pill-tag" style="background:${branchMeta.color};color:#fff">${branchMeta.name}</span>
          ${sel.keystone ? `<span class="pill-tag" style="background:#ffd152">★ 机制质变基石</span>` : ''}
          <strong style="font-size:15px">${esc(sel.name)}</strong>
          <span class="pill-tag">等级 ${selRank} / ${sel.maxRank}</span>
        </div>
        <button id="btn-t-buy" class="sk-btn sm hot" type="button" ${check.ok ? '' : 'disabled'}>
          ${selRank >= sel.maxRank ? '✓ 已满级' : `✨ 点亮 (消耗 ${sel.cost} 点)`}
        </button>
      </div>
      <div style="margin-top:6px;font-size:12.5px;line-height:1.5">${esc(sel.desc)}</div>
      ${!check.ok && selRank < sel.maxRank ? `<div style="margin-top:4px;font-size:11.5px;color:#d6325c;font-weight:800">条件：${esc(check.reason)}</div>` : ''}
    </div>
  `;

  // Node click
  container.querySelectorAll('.t-node').forEach((gEl) => {
    gEl.addEventListener('click', (e) => {
      e.stopPropagation();
      selectedId = gEl.dataset.tid;
      sfxAudio.uiClick();
      renderTalentPanel(container, store, ui);
    });
  });

  // Panning drag & wheel zoom
  const wrap = container.querySelector('#talent-wrap');
  const svg = container.querySelector('#talent-svg');
  let dragging = false;
  let lastX = 0, lastY = 0;

  wrap.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.t-node')) return;
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    wrap.setPointerCapture(e.pointerId);
  });
  wrap.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    viewX = Math.max(-220, Math.min(220, viewX - dx * (1.2 / zoom)));
    viewY = Math.max(-160, Math.min(160, viewY - dy * (1.2 / zoom)));
    const nw = 840 / zoom, nh = 520 / zoom;
    svg.setAttribute('viewBox', `${viewX - nw / 2} ${viewY - nh / 2} ${nw} ${nh}`);
  });
  wrap.addEventListener('pointerup', () => { dragging = false; });
  wrap.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoom = Math.max(0.72, Math.min(1.55, zoom + (e.deltaY < 0 ? 0.1 : -0.1)));
    const nw = 840 / zoom, nh = 520 / zoom;
    svg.setAttribute('viewBox', `${viewX - nw / 2} ${viewY - nh / 2} ${nw} ${nh}`);
  }, { passive: false });

  container.querySelector('#btn-t-center')?.addEventListener('click', () => {
    viewX = 0; viewY = 0; zoom = 1;
    renderTalentPanel(container, store, ui);
  });

  container.querySelector('#btn-t-respec')?.addEventListener('click', () => {
    store.state.talents = {};
    sfxAudio.uiClick();
    store.touch('talent-respec', true);
    ui.refresh();
  });

  container.querySelector('#btn-t-buy')?.addEventListener('click', () => {
    if (!canInvest(store.state, sel, avail).ok) return;
    store.state.talents[sel.id] = (store.state.talents[sel.id] || 0) + 1;
    sfxAudio.fever();
    const fx = window.SakugaFX;
    if (fx) {
      const r = container.querySelector('#btn-t-buy').getBoundingClientRect();
      fx.burst(r.left + scrollX + r.width / 2, r.top + scrollY, { r: sel.keystone ? 60 : 36 });
      if (sel.keystone) fx.sfx('don', r.left + scrollX, r.top + scrollY - 30, { size: 44, ...fx.hollow() });
    }
    store.pushLog({ kind: 'special', text: `🌌 点亮星图节点：【${sel.name}】 Lv.${store.state.talents[sel.id]}！` });
    store.touch('talent-buy', true);
    ui.refresh();
  });
}
