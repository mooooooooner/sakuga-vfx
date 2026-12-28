// Main Bootstrap for 《Koma 异界垂钓录》 — Pure Frontend Idle Loot Fishing Game!

import { GameStore } from './core/state.js';
import { SPOT_MAP, SPOTS, CHEST_MAP, RARITY_META } from './data/spots.js';
import { SET_MAP, setEmblemPath } from './data/sets.js';
import {
  calcAnglerLevel, calcExpectedEPM, calcTotalTalentPoints, calcSpentTalentPoints,
} from './core/economy.js';
import { getAnglerLevelInfo } from './core/analytics.js';
import { SessionTelemetry } from './core/telemetry.js';
import { fmtNum, fmtDuration, esc } from './core/format.js';
import { encodeSaveCode, decodeSaveCode } from './core/storage.js';
import { sfxAudio } from './core/audio.js';

import { SpiritStageController } from './systems/spiritAI.js';
import { FishingLoop } from './systems/fishingLoop.js';
import { simulateOfflineVoyage } from './systems/offline.js';
import { openChests } from './systems/chestSystem.js';
import { createGearItem } from './core/rng.js';

import { StageCanvas } from './render/stageCanvas.js';
import { imageBank } from './render/imageBank.js';

import { renderGearPanel } from './ui/gearPanel.js';
import { renderChestPanel } from './ui/chestPanel.js';
import { renderSpotsPanel } from './ui/spotsPanel.js';
import { renderSpiritPanel } from './ui/spiritPanel.js';
import { renderTalentPanel } from './ui/talentPanel.js';
import { renderCodexPanel } from './ui/codexPanel.js';
import { AnalyticsHub } from './ui/analytics/analyticsHub.js';

const store = new GameStore();
const spiritCtrl = new SpiritStageController(store);
const loop = new FishingLoop(store, spiritCtrl);
const telemetry = new SessionTelemetry(store);

let activeTab = 'gear';
let stage = null;
let analyticsHub = null;
let lastPanelRender = 0;
let lastActiveSetsSig = '';
let lastTickerSig = '';
let lastPanelSig = '';
let _modalOnClose = null;

const $ = (sel) => document.querySelector(sel);

const PREFERS_REDUCED = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const ui = {
  openModal(html, onMount, onClose = null) {
    if (typeof _modalOnClose === 'function') {
      try { _modalOnClose(); } catch { /* ignore */ }
    }
    _modalOnClose = onClose;
    const backdrop = $('#modal-backdrop');
    const box = $('#modal-box');
    box.innerHTML = html;
    backdrop.hidden = false;
    document.body.classList.add('has-modal');
    onMount?.(box);
  },
  closeModal() {
    if (typeof _modalOnClose === 'function') {
      const fn = _modalOnClose;
      _modalOnClose = null;
      try { fn(); } catch { /* ignore */ }
    }
    $('#modal-backdrop').hidden = true;
    $('#modal-box').innerHTML = '';
    document.body.classList.remove('has-modal');
  },
  switchTab(tab) {
    activeTab = tab;
    document.querySelectorAll('.deck-tab').forEach((b) => {
      const on = b.dataset.tab === tab;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    const body = $('#deck-body');
    if (body) {
      body.classList.remove('panel-enter');
      void body.offsetWidth;
      body.classList.add('panel-enter');
    }
    renderActivePanel(true);
  },
  gotoSpot(spotId) {
    if (stage?.switchSpotWithTransition) {
      stage.switchSpotWithTransition(spotId, () => ui.refresh());
    } else {
      store.state.currentSpotId = spotId;
      store.touch('spot-change', true);
      ui.refresh();
    }
  },
  depthChange(depth, delta) {
    stage?.triggerDepthTransition?.(depth, delta);
  },
  openAnalytics(page = 'level', opts = {}) {
    if (!analyticsHub) return;
    analyticsHub.open(page, opts);
    $('#app').classList.add('is-analytics');
    renderHud();
    window.scrollTo({ top: 0, behavior: PREFERS_REDUCED() ? 'auto' : 'smooth' });
  },
  closeAnalytics() {
    if (!analyticsHub) return;
    analyticsHub.close();
    $('#app').classList.remove('is-analytics');
    renderHud();
    requestAnimationFrame(() => stage?.resize(true));
  },
  refresh() {
    renderHud();
    renderActivePanel(true);
    analyticsHub?.liveUpdate(false);
  },
};

function getPanelSignature() {
  const st = store.state;
  if (activeTab === 'chests') {
    return `${Object.values(st.chests).join(',')}|${st.autoOpenChests ? 1 : 0}`;
  }
  if (activeTab === 'spots') {
    return `${st.currentSpotId}|${st.unlockedSpots.join(',')}|${st.endlessDepth}|${st.activeBaits.join(',')}|${Object.values(st.baits).join(',')}|${Math.floor(st.coins / 500)}`;
  }
  if (activeTab === 'spirits') {
    return `${st.spiritEggs}|${st.activeSpirits.join(',')}|${Object.entries(st.spirits).map(([k, v]) => `${k}:${v.stars}:${v.shards}`).join(',')}`;
  }
  if (activeTab === 'codex') {
    return `${Object.keys(st.codex).length}|${Object.values(st.codex).reduce((a, c) => a + (c.crown ? 1 : 0) + Object.keys(c.variants || {}).length, 0)}`;
  }
  if (activeTab === 'gear') {
    const eqSig = Object.values(st.equipped).map((it) => (it ? `${it.uid}:${it.level}` : '')).join(',');
    return `${eqSig}|${st.inventory.length}|${Math.floor(st.coins / 200)}|${Math.floor(st.dust)}|${st.crystals}|${st.autoDismantleBelow}`;
  }
  return '';
}

function renderActivePanel(force = false) {
  const now = performance.now();
  const body = $('#deck-body');
  if (!body) return;
  if (!force) {
    if (now - lastPanelRender < 850) return;
    // Never destroy focused <select>/<input> or interrupt active user editing inside deck panel!
    const ae = document.activeElement;
    if (ae && body.contains(ae) && (ae.tagName === 'SELECT' || ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) {
      return;
    }
    const sig = getPanelSignature();
    if (sig && sig === lastPanelSig) return;
    lastPanelSig = sig;
  } else {
    lastPanelSig = getPanelSignature();
  }
  lastPanelRender = now;
  const prevScroll = body.scrollTop;
  if (activeTab === 'gear') renderGearPanel(body, store, ui);
  else if (activeTab === 'chests') renderChestPanel(body, store, ui);
  else if (activeTab === 'spots') renderSpotsPanel(body, store, ui);
  else if (activeTab === 'spirits') renderSpiritPanel(body, store, ui);
  else if (activeTab === 'talents') renderTalentPanel(body, store, ui);
  else if (activeTab === 'codex') renderCodexPanel(body, store, ui);
  if (!force && prevScroll > 0) body.scrollTop = prevScroll;
}

function renderHud() {
  const state = store.state;
  const rt = store.runtime;
  const stats = store.stats;
  const spot = SPOT_MAP[state.currentSpotId] || SPOT_MAP.spot1;
  const epm = calcExpectedEPM(state, stats, rt);
  const lvInfo = getAnglerLevelInfo(state.stats.totalCatches, epm.catchesPerMin);
  const lvPct = Math.round(lvInfo.progress * 100);

  $('#hud-spot-name').textContent = `${spot.index}. ${spot.name}${state.endlessDepth > 0 ? ` · 深渊D${state.endlessDepth}` : ''}`;
  $('#hud-angler-lv-text').textContent = `Lv.${lvInfo.level} ${lvInfo.rank.title}`;
  $('#hud-xp-fill').style.width = `${(lvInfo.progress * 100).toFixed(1)}%`;
  $('#hud-xp-pct').textContent = `${lvPct}%`;
  $('#hud-epm').textContent = `${fmtNum(epm.coinsPerMin)} 🪙/分`;

  $('#res-coins').textContent = fmtNum(state.coins);
  $('#res-dust').textContent = fmtNum(state.dust);
  $('#res-crystals').textContent = fmtNum(state.crystals);
  $('#res-eggs').textContent = fmtNum(state.spiritEggs);

  // Badges on tabs & buttons
  const totalChests = Object.values(state.chests).reduce((a, b) => a + (b || 0), 0);
  $('#badge-chest-total').textContent = totalChests;
  const dotC = $('#dot-chests');
  dotC.hidden = totalChests <= 0;
  dotC.textContent = totalChests > 99 ? '99+' : totalChests;

  const dotE = $('#dot-eggs');
  dotE.hidden = (state.spiritEggs || 0) <= 0;
  dotE.textContent = state.spiritEggs;

  const availTP = Math.max(0, calcTotalTalentPoints(state) - calcSpentTalentPoints(state));
  const dotT = $('#dot-tp');
  dotT.hidden = availTP <= 0;
  dotT.textContent = availTP;

  // Fever meter
  const fPct = Math.round(rt.feverEnergy);
  $('#fever-fill').style.width = `${fPct}%`;
  $('#fever-label').textContent = rt.feverActive
    ? `🔥 FEVER 狂热中 ${rt.feverTimer.toFixed(1)}s!`
    : fPct >= 100 ? '⚡ 点击引爆 FEVER!!' : `🔥 FEVER ${fPct}%`;

  // Top toggles
  const isAn = !!analyticsHub?.isOpen;
  const anBtn = $('#btn-analytics-toggle');
  if (anBtn) {
    anBtn.textContent = isAn ? '🎣 舞台' : '📊 图谱';
    anBtn.classList.toggle('hot', isAn);
    anBtn.classList.toggle('pri', !isAn);
  }
  $('#btn-char-toggle').textContent = state.character === 'mecha' ? '🤖 机甲猫' : '🐱 灵猫';
  $('#btn-zen-toggle').textContent = state.zenMode ? '📋 展开面板' : '📺 极简';
  $('#btn-mute-toggle').textContent = state.muted ? '🔇' : '🔊';
  $('#btn-cast-toggle').textContent = loop.pausedFishing ? '▶️ 开始挂机' : '🎣 挂机中';
  $('#app').classList.toggle('is-zen', !!state.zenMode && !isAn);
  $('#app').classList.toggle('is-analytics', isAn);

  // Active sets bar under stage (signature diff prevents 5Hz DOM thrashing!)
  const bar = $('#active-sets-bar');
  const setEntries = Object.entries(stats.setCounts).filter(([, c]) => c >= 2);
  const sig = setEntries.map(([sid, cnt]) => `${sid}:${cnt}`).join('|');
  if (sig !== lastActiveSetsSig) {
    lastActiveSetsSig = sig;
    if (!setEntries.length) {
      bar.innerHTML = `<span class="muted-hint">提示：摸头 5 次触发 FEVER！穿戴同套装 2 / 4 / 7 件解锁震撼可视与机制大质变！</span>`;
    } else {
      bar.innerHTML = setEntries.map(([sid, cnt]) => {
        const def = SET_MAP[sid];
        const tier = cnt >= 7 ? 7 : cnt >= 4 ? 4 : 2;
        return `
          <span class="set-chip ${cnt >= 7 ? 'full' : ''}" title="${esc(def.bonuses[tier].desc)}">
            <img src="${setEmblemPath(sid)}" alt="">
            ${esc(def.name)} <strong>${cnt}/7</strong> · ${esc(def.bonuses[tier].title)}
          </span>`;
      }).join('');
    }
  }
}

function renderTicker() {
  const box = $('#live-ticker');
  if (!box) return;
  const rows = store.runtime.recentLog.slice(0, 6);
  const sig = rows.map((r) => `${r.ts}:${r.text}`).join('|');
  if (sig === lastTickerSig) return;
  lastTickerSig = sig;
  if (!rows.length) {
    box.innerHTML = `<div class="muted-hint">等待 Koma 甩出第一竿...（也可以直接点击水面抛竿或摸猫头！）</div>`;
    return;
  }
  box.innerHTML = rows.map((r) => `
    <div class="tick-row ${r.kind === 'special' || r.kind === 'egg' ? 'special' : ''}">
      <span class="tick-msg">${esc(r.text)}</span>
      ${r.val ? `<span class="tick-val">+${fmtNum(r.val)} 🪙</span>` : ''}
    </div>
  `).join('');
}

function showOfflineReportModal(report) {
  const chestDef = CHEST_MAP[report.chestId];
  ui.openModal(`
    <div style="text-align:center">
      <div class="brand-badge" style="display:inline-block;margin-bottom:6px">OFFLINE VOYAGE REPORT</div>
      <h2 style="margin:4px 0">⛵ Koma 满载归航战报！</h2>
      <div style="font-size:12.5px;color:var(--dim)">
        离线挂机 <strong>${fmtDuration(report.cappedSec)}</strong>（在【${esc(report.spot.name)}】，上限 ${report.maxHours}h）
      </div>
    </div>

    <div style="margin:14px 0;padding:12px 14px;border:2.4px solid var(--ink);border-radius:14px;background:#faf9ff">
      <div class="stat-row"><span>🎣 挂机总钓获</span><strong>${fmtNum(report.totalCatches)} 条</strong></div>
      <div class="stat-row"><span>🪙 卖鱼总收入</span><strong style="color:#c97600">+${fmtNum(report.totalCoins)} 鱼币</strong></div>
      ${report.chestsFound > 0 ? `<div class="stat-row"><span>📦 打捞宝箱（${esc(chestDef?.name)}）</span><strong style="color:var(--acc)">+${report.chestsFound} 个</strong></div>` : ''}
      ${report.crystalsGained > 0 ? `<div class="stat-row"><span>🔮 深渊结晶</span><strong>+${fmtNum(report.crystalsGained)}</strong></div>` : ''}
      ${report.eggsFound > 0 ? `<div class="stat-row"><span>🥚 神秘精灵蛋</span><strong style="color:var(--green)">+${report.eggsFound} 颗</strong></div>` : ''}
      ${report.newSpecies.length > 0 ? `<div class="stat-row"><span>📖 解锁新图鉴</span><strong>${report.newSpecies.map((s) => esc(s.name)).join('、')}</strong></div>` : ''}
    </div>

    ${report.bestCatch ? `
      <div style="display:flex;align-items:center;gap:12px;padding:10px;border:2px solid var(--ink);border-radius:12px;background:#fff7e8">
        <img src="${report.bestCatch.species.img}" style="width:62px;height:62px;object-fit:contain" alt="">
        <div>
          <div style="font-size:11.5px;color:var(--dim)">本次离线最大高光渔获</div>
          <strong>${report.bestCatch.variant.badge}${report.bestCatch.isCrown ? '👑' : ''}${esc(report.bestCatch.species.name)}</strong>
          <div style="font-size:12px;color:#b56800;font-weight:900">单条价值 🪙 ${fmtNum(report.bestCatch.val)}</div>
        </div>
      </div>
    ` : ''}

    <div style="display:flex;gap:10px;justify-content:center;margin-top:16px">
      ${report.chestsFound > 0 ? `<button id="m-off-chest" class="sk-btn gold" type="button">📦 立刻去开箱！</button>` : ''}
      <button id="m-off-ok" class="sk-btn hot" type="button">全部收入鱼篓！★</button>
    </div>
  `, (box) => {
    box.querySelector('#m-off-chest')?.addEventListener('click', () => {
      ui.closeModal();
      ui.switchTab('chests');
    });
    box.querySelector('#m-off-ok')?.addEventListener('click', () => ui.closeModal());
  });
}

function resetAllSystems() {
  telemetry.reset();
  loop.reset();
  spiritCtrl.sync(true);
  stage?.resetTransients();
  lastActiveSetsSig = '';
  lastTickerSig = '';
  lastPanelSig = '';
}

function openSettingsModal() {
  const state = store.state;
  const code = encodeSaveCode(state);
  ui.openModal(`
    <h2 style="margin:0 0 10px">⚙️ 存档与挂机设置</h2>
    <div style="display:flex;flex-direction:column;gap:10px">
      <label class="stat-row" style="align-items:center">
        <span>静置多久后小猫自动开始钓鱼（秒）</span>
        <input id="set-idle-sec" type="number" min="1" max="30" value="${state.idleDelaySec}" style="width:72px;padding:4px 8px;border:2px solid var(--ink);border-radius:8px">
      </label>

      <div style="padding:10px;border:2px solid var(--ink);border-radius:12px;background:#faf9ff">
        <div style="font-weight:800;margin-bottom:6px">💾 浏览器存档备份（IndexedDB + localStorage 自动双写）</div>
        <textarea id="save-code-box" rows="3" style="width:100%;font-family:monospace;font-size:11px;padding:6px;border:2px solid var(--ink);border-radius:8px;resize:vertical">${esc(code)}</textarea>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
          <button id="btn-copy-save" class="sk-btn xs pri" type="button">📋 复制存档码</button>
          <button id="btn-dl-save" class="sk-btn xs" type="button">⬇️ 导出 JSON 文件</button>
          <button id="btn-import-save" class="sk-btn xs gold" type="button">📥 从上方文本框导入</button>
          <button id="btn-save-now" class="sk-btn xs green" type="button">✓ 立即存盘</button>
        </div>
        <div id="save-feedback" style="font-size:12px;color:var(--green);margin-top:6px;min-height:1.2em"></div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px">
        <button id="btn-hard-reset" class="sk-btn xs" style="color:#d6325c" type="button">🗑️ 清空存档重开</button>
        <button id="btn-set-close" class="sk-btn hot sm" type="button">保存并关闭</button>
      </div>
    </div>
  `, (box) => {
    const fb = box.querySelector('#save-feedback');
    box.querySelector('#set-idle-sec').addEventListener('change', (e) => {
      store.state.idleDelaySec = Math.max(1, Math.min(30, Number(e.target.value) || 5));
      store.touch('setting', true);
    });
    box.querySelector('#btn-copy-save').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(box.querySelector('#save-code-box').value);
        fb.textContent = '✓ 已复制存档码到剪贴板！';
      } catch {
        fb.textContent = '请手动全选文本框内容复制。';
      }
    });
    box.querySelector('#btn-dl-save').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(store.state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `koma-fishing-save-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      fb.textContent = '✓ 已导出存档 JSON 文件！';
    });
    box.querySelector('#btn-import-save').addEventListener('click', async () => {
      try {
        const parsed = decodeSaveCode(box.querySelector('#save-code-box').value);
        await store.importState(parsed);
        resetAllSystems();
        fb.style.color = 'var(--green)';
        fb.textContent = '✓ 导入成功！存档已生效！';
        ui.refresh();
      } catch (err) {
        fb.style.color = '#d6325c';
        fb.textContent = `导入失败：${err.message}`;
      }
    });
    box.querySelector('#btn-save-now').addEventListener('click', async () => {
      await store.saveNow();
      fb.style.color = 'var(--green)';
      fb.textContent = `✓ 已存盘 (${new Date().toLocaleTimeString()})`;
    });
    box.querySelector('#btn-hard-reset').addEventListener('click', async () => {
      if (confirm('确定清空全部游戏进度与图鉴重新开始吗？此操作不可撤销！')) {
        await store.hardReset();
        resetAllSystems();
        ui.closeModal();
        renderTicker();
        ui.refresh();
      }
    });
    box.querySelector('#btn-set-close').addEventListener('click', () => ui.closeModal());
  });
}

function wireUI() {
  // Delegated capture-phase image error fallback (avoids brittle inline onerror attributes!)
  document.addEventListener('error', (e) => {
    const t = e.target;
    if (t && t.tagName === 'IMG' && !t.dataset.imgErr) {
      t.dataset.imgErr = '1';
      t.classList.add('pb-img-miss');
    }
  }, true);

  // Deck Tabs
  document.querySelectorAll('.deck-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfxAudio.uiClick();
      ui.switchTab(btn.dataset.tab);
    });
  });

  // Top Controls
  $('#btn-analytics-toggle')?.addEventListener('click', () => {
    sfxAudio.uiClick();
    if (analyticsHub?.isOpen) ui.closeAnalytics();
    else ui.openAnalytics(analyticsHub?.activePageId || 'level');
  });

  $('#hud-angler-lv')?.addEventListener('click', () => {
    sfxAudio.uiClick();
    ui.openAnalytics('level');
  });

  $('#hud-epm')?.addEventListener('click', () => {
    sfxAudio.uiClick();
    ui.openAnalytics('stats');
  });

  $('#btn-char-toggle').addEventListener('click', () => {
    store.state.character = store.state.character === 'neko' ? 'mecha' : 'neko';
    stage.triggerCharTransform(store.state.character);
    stage.koma.say(store.state.character === 'mecha' ? 'MECHA-09 垂钓模式启动！★' : '灵猫 Koma 归位喵~ ♪', 2.0, 2);
    store.touch('char', true);
    renderHud();
  });

  $('#btn-zen-toggle').addEventListener('click', () => {
    store.state.zenMode = !store.state.zenMode;
    sfxAudio.uiClick();
    store.touch('zen', true);
    renderHud();
    requestAnimationFrame(() => stage.resize(true));
  });

  $('#btn-mute-toggle').addEventListener('click', () => {
    store.state.muted = !store.state.muted;
    sfxAudio.setMuted(store.state.muted);
    store.touch('mute', true);
    renderHud();
  });

  $('#btn-settings').addEventListener('click', () => {
    sfxAudio.uiClick();
    openSettingsModal();
  });

  $('#btn-quick-egg').addEventListener('click', () => ui.switchTab('spirits'));
  $('#btn-quick-chests').addEventListener('click', () => ui.switchTab('chests'));

  $('#btn-pat-koma').addEventListener('click', () => {
    const { combo, triggeredFever } = stage.koma.pat();
    store.state.stats.totalPats += 1;
    sfxAudio.pat(combo);
    loop.onUserPetInteraction();
    if (triggeredFever) loop.triggerFever();
    renderHud();
  });

  $('#btn-fever-trigger').addEventListener('click', () => {
    if (!store.runtime.feverActive && store.runtime.feverEnergy >= 100) {
      loop.triggerFever();
      renderHud();
    } else {
      stage.koma.say('摸头或钓起奇物就能充能 FEVER 喵！', 1.8);
    }
  });

  $('#btn-cast-toggle').addEventListener('click', () => {
    const paused = loop.togglePauseFishing();
    sfxAudio.uiClick();
    stage.koma.say(paused ? '稍事休整，摸摸头吧~' : '继续开钓！冲冲冲★', 1.8);
    renderHud();
  });

  // Close modal on backdrop click or Escape (always prioritizes top modal over analytics!)
  $('#modal-backdrop').addEventListener('click', (e) => {
    if (e.target === $('#modal-backdrop')) ui.closeModal();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!$('#modal-backdrop').hidden) {
        e.preventDefault();
        e.stopPropagation();
        ui.closeModal();
      } else if (analyticsHub?.isOpen) {
        ui.closeAnalytics();
      }
    }
  }, true);

  // Subscribe to Store Events
  store.on('catch', (res) => {
    telemetry.recordCatch(res);
    const { catchObj, value, isNewSpecies, perfectFlash, source } = res;
    const rMeta = RARITY_META[catchObj.species.rarity];
    const tag = `${isNewSpecies ? '🆕' : ''}${catchObj.variant.badge}${catchObj.isCrown ? '👑' : ''}${perfectFlash ? '⚡一闪 ' : ''}`;
    const src = source ? `[${source}] ` : '';
    store.pushLog({
      kind: catchObj.species.tier >= 3 || isNewSpecies ? 'special' : 'catch',
      text: `${src}${tag}[${rMeta.label}] ${catchObj.species.name}`,
      val: value,
    });
  });

  store.on('bonus-coins', (ev) => {
    telemetry.recordBonusCoins(ev);
  });

  store.on('chest-drop', (ev) => {
    telemetry.recordChestDrop(ev);
    const cDef = CHEST_MAP[ev.chestId];
    store.pushLog({
      kind: 'special',
      text: `📦 ${ev.sourceLabel ? `[${ev.sourceLabel}] ` : ''}钓起【${cDef?.name || '宝箱'}】×${ev.count}！`,
    });
    if (store.state.autoOpenChests) {
      const opened = openChests(store, ev.chestId, ev.count);
      if (opened.opened > 0) {
        const best = opened.drops.reduce((acc, d) => (!acc || d.item.tier > acc.item.tier ? d : acc), null);
        store.pushLog({
          kind: 'info',
          text: `⚡ 自动开箱【${cDef?.name || '宝箱'}】×${opened.opened} → ${opened.drops.length} 件装备${opened.autoDust ? ` · ♻️+${fmtNum(opened.autoDust)}粉尘` : ''}${best ? `（${best.item.name}）` : ''}`,
        });
      }
    }
  });

  store.on('log', renderTicker);
  store.on('change', () => {
    renderHud();
    if (activeTab !== 'talents' && !analyticsHub?.isOpen) renderActivePanel(false);
    analyticsHub?.liveUpdate(false);
  });
}

// Hidden developer helper strictly for testing & QA verification via DevTools console
function installDevHelper() {
  window.__KOMA_DEV__ = {
    store,
    loop,
    stage,
    grantStarterBoost() {
      store.state.coins += 50000;
      store.state.dust += 800;
      store.state.crystals += 40;
      store.state.spiritEggs += 4;
      store.state.chests.chest_1 += 8;
      store.touch('dev', true);
      ui.refresh();
    },
    unlockAllAndEquipSet(setId = 'set12_sakuga', spotId = 'spot6') {
      const prevSpot = store.state.currentSpotId;
      store.state.unlockedSpots = SPOTS.map((s) => s.id);
      store.state.currentSpotId = spotId;
      store.state.coins = Math.max(store.state.coins, 5e9);
      store.state.dust = Math.max(store.state.dust, 15000);
      store.state.crystals = Math.max(store.state.crystals, 500);
      store.state.spiritEggs = Math.max(store.state.spiritEggs, 5);
      for (const slot of ['rod', 'reel', 'line', 'bobber', 'hook', 'hat', 'creel']) {
        store.state.equipped[slot] = createGearItem(setId, slot, 'mythic', store.stats);
      }
      store.state.spirits = {
        bubble_slime: { stars: 3, shards: 0 },
        koi_spirit: { stars: 4, shards: 0 },
        mini_cthulhu: { stars: 5, shards: 0 },
      };
      store.state.activeSpirits = ['bubble_slime', 'koi_spirit', 'mini_cthulhu'];
      store.state.talents = {
        origin: 1,
        surge_speed: 3, surge_auto_fever: 1, surge_chain: 1, surge_flash: 1,
        loot_chest_rate: 3, loot_chest_upgrade: 1, loot_frenzy: 1,
        auto_offline: 3, auto_mecha: 1, auto_dual_bait: 1,
        eye_crown: 3, eye_variant: 1, eye_rift: 1, eye_endless: 1,
      };
      if (prevSpot !== spotId && stage) {
        stage.resetTransients();
        stage.preloadSpotAssets(spotId);
      }
      store.touch('dev-set', true);
      loop.startFishingNow();
      ui.refresh();
    },
    triggerOfflineTest(hours = 6) {
      const report = simulateOfflineVoyage(store, hours * 3600);
      if (report) showOfflineReportModal(report);
      ui.refresh();
    },
    previewFish(fishId = 'blue_whale', isCrown = false, variantId = 'normal', extra = {}) {
      import('./data/fish.js').then(({ FISH_MAP, VARIANTS }) => {
        const sp = FISH_MAP[fishId];
        if (!sp) return;
        const variant = VARIANTS.find((v) => v.id === variantId) || VARIANTS[0];
        const [minW, maxW] = sp.weightRange;
        const weight = isCrown ? maxW * 0.96 : (minW + maxW) * 0.5;
        store.emit('catch', {
          catchObj: {
            species: sp,
            weight,
            isCrown,
            variant,
            spotId: sp.spotId,
            gilded: !!extra.gilded,
            overcharged: !!extra.overcharged,
            crossDim: !!extra.crossDim,
            activeBaitsUsed: extra.activeBaitsUsed || null,
          },
          value: extra.value || 12345,
          crystals: extra.crystals || 0,
          chestDroppedId: extra.chestDroppedId || null,
          eggDropped: !!extra.eggDropped,
          isNewSpecies: !!extra.isNewSpecies,
          isNewCrown: !!extra.isNewCrown,
          isNewVariant: !!extra.isNewVariant,
          quantumSplit: !!extra.quantumSplit,
          upgraded: !!extra.upgraded,
          leaped: !!extra.leaped,
          perfectFlash: !!extra.perfectFlash,
          xNorm: extra.xNorm ?? 0.62,
          yNorm: extra.yNorm ?? 0.72,
        });
      });
    },
    equipHatOnly(setId = 'set01_bamboo') {
      store.state.equipped.hat = createGearItem(setId, 'hat', 'epic', store.stats);
      store.touch('dev-hat', true);
      ui.refresh();
    },
    clearHat() {
      store.state.equipped.hat = null;
      store.touch('dev-nohat', true);
      ui.refresh();
    },
    openAnalytics(page = 'level', opts = {}) {
      ui.openAnalytics(page, opts);
    },
    closeAnalytics() {
      ui.closeAnalytics();
    },
    telemetry,
  };
}

async function boot() {
  const { hadSave, prevSavedAt } = await store.init();
  sfxAudio.setMuted(store.state.muted);
  loop.blackholeCharge = store.state.counters?.catchesSinceWhitehole || 0;

  imageBank.preload([
    ...SPOTS.map((s) => s.scene),
    'assets/icons/coin_tuna.webp',
    'assets/icons/dust_star.webp',
    'assets/icons/crystal_abyss.webp',
    'assets/icons/spirit_egg.webp',
  ]);

  stage = new StageCanvas($('#stage-canvas'), store, loop, spiritCtrl);
  analyticsHub = new AnalyticsHub($('#analytics-shell'), {
    store,
    loop,
    telemetry,
    ui,
    onClose: () => ui.closeAnalytics(),
  });
  wireUI();
  installDevHelper();

  if (!hadSave) {
    store.touch('welcome', true);
    stage.koma.say('欢迎来到苇塘！静置 5 秒我就会自动甩竿喵~ ♪', 3.8);
    store.pushLog({ kind: 'special', text: '🎁 新手启程礼：赠送 1 个【青竹木箱】！点击右方「宝箱」即可开出首件装备！' });
  } else {
    const elapsedSec = (Date.now() - prevSavedAt) / 1000;
    const report = simulateOfflineVoyage(store, elapsedSec);
    if (report) {
      showOfflineReportModal(report);
    } else {
      stage.koma.say('欢迎回来！马上继续垂钓喵~ ★', 2.4);
    }
  }

  renderHud();
  renderTicker();
  renderActivePanel(true);

  let lastTs = performance.now();
  let hudAcc = 0;
  function frame(ts) {
    const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;

    loop.step(dt);
    if (!loop.pausedFishing && !document.hidden) {
      telemetry.recordActiveDt(dt);
    }
    // Skip expensive hidden DPR-2 canvas draw when Analytics Hub covers stage or tab is hidden!
    if (!analyticsHub?.isOpen && !document.hidden) {
      stage.stepAndDraw(dt);
    }

    hudAcc += dt;
    if (hudAcc >= 0.2) {
      hudAcc = 0;
      telemetry.tick();
      renderHud();
      analyticsHub?.liveUpdate(false);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

boot();
