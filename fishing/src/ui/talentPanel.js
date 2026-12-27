// Studio-Crafted Draggable Constellation Talent Star Map (4 Branches + 12 Keystones!)
// Features layered nebula glows, twinkle starfield, glowing bezier constellation links,
// animated ready-node rings, faceted diamond keystones, and clean zero-leak effects.

import { TALENTS, TALENT_MAP, TALENT_BRANCHES } from '../data/talents.js';
import { calcTotalTalentPoints, calcSpentTalentPoints } from '../core/economy.js';
import { esc } from '../core/format.js';
import { sfxAudio } from '../core/audio.js';

let selectedId = 'origin';
let viewX = 0;
let viewY = 0;
let zoom = 1;

// Deterministic background starfield so panning feels like exploring a deep anime galaxy
const BG_STARS = Array.from({ length: 72 }, (_, i) => {
  const s1 = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  const s2 = Math.sin(i * 269.5 + 183.3) * 43758.5453;
  const s3 = Math.sin(i * 419.2 + 71.1) * 43758.5453;
  const r1 = s1 - Math.floor(s1);
  const r2 = s2 - Math.floor(s2);
  const r3 = s3 - Math.floor(s3);
  return {
    x: (r1 - 0.5) * 1160,
    y: (r2 - 0.5) * 720,
    r: 0.7 + r3 * 1.9,
    a: 0.22 + (1 - r3) * 0.58,
    tint: i % 5 === 0 ? '#ffd88a' : i % 3 === 0 ? '#a8d8ff' : '#ffffff',
  };
});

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

  const BASE_VB_W = 940;
  const BASE_VB_H = 600;
  const vbW = BASE_VB_W / zoom;
  const vbH = BASE_VB_H / zoom;
  const vbX = viewX - vbW / 2;
  const vbY = viewY - vbH / 2;

  const starsSvg = BG_STARS.map((s) =>
    `<circle cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="${s.r.toFixed(1)}" fill="${s.tint}" opacity="${s.a.toFixed(2)}" />`
  ).join('');

  // Layered glowing constellation links (subtle outer halo + crisp core stroke)
  const edgesSvg = TALENTS.flatMap((n) => (n.requires || []).map((reqId) => {
    const p = TALENT_MAP[reqId];
    if (!p) return '';
    const lit = (state.talents[n.id] || 0) > 0 && (state.talents[reqId] || 0) > 0;
    const ready = (state.talents[reqId] || 0) > 0;
    const col = TALENT_BRANCHES[n.branch].color;
    const mx = (p.x + n.x) * 0.5 + (p.y - n.y) * 0.08;
    const my = (p.y + n.y) * 0.5 + (n.x - p.x) * 0.08;
    const d = `M ${p.x} ${p.y} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${n.x} ${n.y}`;
    if (lit) {
      return `
        <path d="${d}" fill="none" stroke="${col}" stroke-width="8" opacity="0.26" stroke-linecap="round" />
        <path d="${d}" fill="none" stroke="${col}" stroke-width="3.4" stroke-linecap="round" />
        <path d="${d}" fill="none" stroke="#ffffff" stroke-width="1.2" opacity="0.82" stroke-linecap="round" />`;
    }
    return `<path d="${d}" fill="none" stroke="${ready ? 'rgba(255,255,255,0.48)' : 'rgba(180,175,230,0.16)'}" stroke-width="${ready ? 2.2 : 1.6}" stroke-dasharray="${ready ? '6 4' : '4 5'}" stroke-linecap="round" />`;
  })).join('');

  // Faceted cel-shaded constellation nodes
  const nodesSvg = TALENTS.map((n) => {
    const rank = state.talents[n.id] || 0;
    const col = TALENT_BRANCHES[n.branch].color;
    const unlocked = rank > 0;
    const availNow = canInvest(state, n, avail).ok;
    const isSel = n.id === sel.id;
    const r = n.keystone ? 23 : 16;

    const halo = unlocked
      ? `<circle cx="${n.x}" cy="${n.y}" r="${r + 9}" fill="url(#glow-${n.branch})" opacity="0.72" />`
      : availNow
        ? `<circle class="talent-node-pulse" cx="${n.x}" cy="${n.y}" r="${r + 9}" fill="none" stroke="${col}" stroke-width="2.4" />`
        : '';

    const shape = n.keystone
      ? `
        <polygon points="${n.x},${n.y - r} ${n.x + r},${n.y} ${n.x},${n.y + r} ${n.x - r},${n.y}" fill="${unlocked ? col : '#1f1a4d'}" stroke="${isSel ? '#ffd84d' : unlocked ? '#ffffff' : availNow ? col : '#56508a'}" stroke-width="${isSel ? 4.2 : 2.8}" stroke-linejoin="round" />
        <polygon points="${n.x},${n.y - r + 5} ${n.x + r - 6},${n.y} ${n.x},${n.y - 1} ${n.x - r + 6},${n.y}" fill="rgba(255,255,255,${unlocked ? 0.28 : 0.08})" />
        <polygon points="${n.x},${n.y - r + 2} ${n.x + r - 2},${n.y} ${n.x},${n.y + r - 2} ${n.x - r + 2},${n.y}" fill="none" stroke="rgba(29,26,74,0.45)" stroke-width="1.2" />`
      : `
        <circle cx="${n.x}" cy="${n.y}" r="${r}" fill="${unlocked ? col : '#1f1a4d'}" stroke="${isSel ? '#ffd84d' : unlocked ? '#ffffff' : availNow ? col : '#56508a'}" stroke-width="${isSel ? 4 : 2.5}" />
        <path d="M ${n.x - r * 0.65} ${n.y - r * 0.25} A ${r * 0.72} ${r * 0.72} 0 0 1 ${n.x + r * 0.65} ${n.y - r * 0.25}" fill="none" stroke="rgba(255,255,255,${unlocked ? 0.5 : 0.16})" stroke-width="2" stroke-linecap="round" />`;

    const selRing = isSel
      ? `<circle cx="${n.x}" cy="${n.y}" r="${r + 6}" fill="none" stroke="#ffd84d" stroke-width="2.0" stroke-dasharray="5 3" />`
      : '';

    return `
      <g class="t-node" data-tid="${n.id}" role="button" tabindex="0" aria-label="${esc(n.name)} ${rank}/${n.maxRank}" style="cursor:pointer">
        ${halo}
        ${selRing}
        ${shape}
        <text x="${n.x}" y="${n.y + 4}" text-anchor="middle" fill="#ffffff" font-size="${n.keystone ? 11.5 : 10}" font-weight="900">${rank}/${n.maxRank}</text>
        <text x="${n.x}" y="${n.y + r + 17}" text-anchor="middle" fill="${unlocked || isSel ? '#ffffff' : '#c6c2f0'}" font-size="11" font-weight="800" paint-order="stroke" stroke="#0f0b2c" stroke-width="3.2">${esc(n.name.replace('基石：', '★'))}</text>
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
        <defs>
          ${Object.entries(TALENT_BRANCHES).map(([bk, bv]) => `
            <radialGradient id="glow-${bk}" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="${bv.color}" stop-opacity="0.72" />
              <stop offset="100%" stop-color="${bv.color}" stop-opacity="0" />
            </radialGradient>`).join('')}
        </defs>
        <!-- Branch nebula backdrops -->
        <circle cx="-210" cy="-120" r="190" fill="url(#glow-surge)" opacity="0.14" />
        <circle cx="210" cy="-120" r="190" fill="url(#glow-loot)" opacity="0.14" />
        <circle cx="-210" cy="120" r="190" fill="url(#glow-auto)" opacity="0.14" />
        <circle cx="210" cy="120" r="190" fill="url(#glow-eye)" opacity="0.14" />
        <!-- Crisp coordinate celestial rings -->
        <circle cx="0" cy="0" r="115" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1.2" stroke-dasharray="3 7" />
        <circle cx="0" cy="0" r="235" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="1.2" />
        ${starsSvg}
        <!-- Branch Region Labels -->
        <text x="-345" y="-250" fill="#ff949e" font-size="14" font-weight="900" paint-order="stroke" stroke="#0c0922" stroke-width="3">🔥 狂澜钓艺</text>
        <text x="230" y="-250" fill="#ffd97d" font-size="14" font-weight="900" paint-order="stroke" stroke="#0c0922" stroke-width="3">💎 宝藏猎手</text>
        <text x="-345" y="266" fill="#7be0ff" font-size="14" font-weight="900" paint-order="stroke" stroke="#0c0922" stroke-width="3">🤖 异界自动</text>
        <text x="230" y="266" fill="#d8a8ff" font-size="14" font-weight="900" paint-order="stroke" stroke="#0c0922" stroke-width="3">👁️ 旧日之眼</text>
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

  container.querySelectorAll('.t-node').forEach((gEl) => {
    const selectNode = (e) => {
      e.stopPropagation();
      selectedId = gEl.dataset.tid;
      sfxAudio.uiClick();
      renderTalentPanel(container, store, ui);
    };
    gEl.addEventListener('click', selectNode);
    gEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        selectNode(e);
      }
    });
  });

  const wrap = container.querySelector('#talent-wrap');
  const svg = container.querySelector('#talent-svg');
  let dragging = false;
  let lastX = 0, lastY = 0;

  const applyViewBox = () => {
    const nw = BASE_VB_W / zoom, nh = BASE_VB_H / zoom;
    svg.setAttribute('viewBox', `${viewX - nw / 2} ${viewY - nh / 2} ${nw} ${nh}`);
  };

  wrap.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.t-node')) return;
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    wrap.setPointerCapture?.(e.pointerId);
  });
  wrap.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    viewX = Math.max(-220, Math.min(220, viewX - dx * (1.2 / zoom)));
    viewY = Math.max(-160, Math.min(160, viewY - dy * (1.2 / zoom)));
    applyViewBox();
  });
  const endDrag = () => { dragging = false; };
  wrap.addEventListener('pointerup', endDrag);
  wrap.addEventListener('pointercancel', endDrag);
  wrap.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoom = Math.max(0.72, Math.min(1.55, zoom + (e.deltaY < 0 ? 0.1 : -0.1)));
    applyViewBox();
  }, { passive: false });

  container.querySelector('#btn-t-center')?.addEventListener('click', () => {
    viewX = 0; viewY = 0; zoom = 1;
    renderTalentPanel(container, store, ui);
  });

  container.querySelector('#btn-t-respec')?.addEventListener('click', () => {
    if (spentPts <= 0) return;
    if (typeof window.confirm === 'function' && !window.confirm(`确认免费洗点？将返还已投入的 ${spentPts} 点星点。`)) return;
    store.state.talents = {};
    sfxAudio.uiClick();
    store.touch('talent-respec', true);
    ui.refresh();
  });

  container.querySelector('#btn-t-buy')?.addEventListener('click', () => {
    if (!canInvest(store.state, sel, avail).ok) return;
    store.state.talents[sel.id] = (store.state.talents[sel.id] || 0) + 1;
    sfxAudio.fever();
    store.emit('stage-fx', { type: 'talent-unlock', keystone: !!sel.keystone });
    store.pushLog({ kind: 'special', text: `🌌 点亮星图节点：【${sel.name}】 Lv.${store.state.talents[sel.id]}！` });
    store.touch('talent-buy', true);
    ui.refresh();
  });
}
