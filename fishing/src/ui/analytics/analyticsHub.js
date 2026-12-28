// Analytics Hub Orchestrator — mounts & throttles live updates for the 4 visual telemetry pages:
//   1. level   -> 等级与成长进度 (levelPage.js)
//   2. prob    -> 爆率与概率实验室 (probPage.js)
//   3. stats   -> 数值与构筑雷达 (statsPage.js)
//   4. records -> 实时战绩与图鉴统计 (recordsPage.js)

import { sfxAudio } from '../../core/audio.js';
import { fmtNum } from '../../core/format.js';
import { SPOT_MAP } from '../../data/spots.js';
import { calcTotalTalentPoints, calcSpentTalentPoints } from '../../core/economy.js';
import { createLevelPage } from './levelPage.js';
import { createProbPage } from './probPage.js';
import { createStatsPage } from './statsPage.js';
import { createRecordsPage } from './recordsPage.js';

const PAGES = [
  { id: 'level',   icon: '🏆', label: '等级与进度', factory: createLevelPage },
  { id: 'prob',    icon: '🎲', label: '爆率与概率', factory: createProbPage },
  { id: 'stats',   icon: '⚡', label: '数值与雷达', factory: createStatsPage },
  { id: 'records', icon: '📜', label: '战绩与档案', factory: createRecordsPage },
];

export class AnalyticsHub {
  constructor(rootEl, { store, loop, telemetry, ui, onClose }) {
    this.rootEl = rootEl;
    this.store = store;
    this.loop = loop;
    this.telemetry = telemetry;
    this.ui = ui;
    this.onClose = onClose;

    this.activePageId = 'level';
    this.isOpen = false;
    this._currentController = null;
    this._lastLiveUpdate = 0;

    this._renderChrome();
  }

  _renderChrome() {
    this.rootEl.innerHTML = `
      <div class="an-topbar">
        <nav class="an-nav-tabs" role="tablist" aria-label="数据可视化页面">
          ${PAGES.map((p) => `
            <button class="an-tab" data-an-tab="${p.id}" type="button" role="tab">
              <span>${p.icon}</span>
              <span>${p.label}</span>
              <span class="an-tab-badge" data-an-badge="${p.id}" hidden></span>
            </button>
          `).join('')}
        </nav>
        <div class="an-live-status">
          <span class="an-live-pill" id="an-live-pill">
            <span class="an-live-dot"></span>
            <span id="an-live-text">后台实时垂钓中</span>
          </span>
          <button id="an-btn-refresh" class="sk-btn sm pri" type="button" title="重播图表动效">✨ 重播动效</button>
          <button id="an-btn-close" class="sk-btn sm hot" type="button">🎣 返回垂钓</button>
        </div>
      </div>
      <div class="an-page-host" id="an-page-host"></div>
    `;

    this.pageHost = this.rootEl.querySelector('#an-page-host');
    this.liveTextEl = this.rootEl.querySelector('#an-live-text');

    this.rootEl.querySelectorAll('[data-an-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfxAudio.uiClick();
        this.switchPage(btn.dataset.anTab);
      });
    });

    this.rootEl.querySelector('#an-btn-refresh')?.addEventListener('click', () => {
      sfxAudio.uiClick();
      this._currentController?.replay?.();
    });

    this.rootEl.querySelector('#an-btn-close')?.addEventListener('click', () => {
      sfxAudio.uiClick();
      this.onClose?.();
    });
  }

  open(pageId = this.activePageId, opts = {}) {
    this.isOpen = true;
    this.rootEl.hidden = false;
    this.switchPage(pageId || 'level', opts, true);
    this._updateLiveBar();
  }

  close() {
    this.isOpen = false;
    this.rootEl.hidden = true;
    this._unmountCurrent();
  }

  _unmountCurrent() {
    if (this._currentController?.destroy) {
      try { this._currentController.destroy(); } catch { /* ignore */ }
    }
    this._currentController = null;
    if (this.pageHost) this.pageHost.innerHTML = '';
    // Clean up any stray floating sakuga SFX overlays spawned by charts
    document.querySelectorAll('canvas.sakuga-fx, .an-sfx-float').forEach((el) => el.remove());
  }

  switchPage(pageId, opts = {}, force = false) {
    const def = PAGES.find((p) => p.id === pageId) || PAGES[0];
    if (!force && this.activePageId === def.id && this._currentController) {
      if (opts && Object.keys(opts).length) this._currentController.applyOptions?.(opts);
      return;
    }
    this.activePageId = def.id;
    this.rootEl.querySelectorAll('[data-an-tab]').forEach((b) => {
      const on = b.dataset.anTab === def.id;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });

    this._unmountCurrent();
    this._currentController = def.factory({
      store: this.store,
      loop: this.loop,
      telemetry: this.telemetry,
      ui: this.ui,
      hub: this,
      opts,
    });
    this._currentController.mount(this.pageHost);
    this._lastLiveUpdate = performance.now();
  }

  liveUpdate(force = false) {
    if (!this.isOpen) return;
    const now = performance.now();
    if (!force && now - this._lastLiveUpdate < 600) return;
    this._lastLiveUpdate = now;
    this._updateLiveBar();
    this._currentController?.update?.();
  }

  _updateLiveBar() {
    if (!this.liveTextEl) return;
    const state = this.store.state;
    const spot = SPOT_MAP[state.currentSpotId] || SPOT_MAP.spot1;
    const paused = !!this.loop.pausedFishing;
    const status = paused ? '已暂停挂机' : '后台垂钓中';
    const fever = this.store.runtime.feverActive ? ' · 🔥FEVER' : '';
    this.liveTextEl.textContent = `${spot.name} · ${status}${fever} · 🪙${fmtNum(state.coins)}`;
    this.rootEl.querySelector('#an-live-pill')?.classList.toggle('is-paused', paused);

    const lvBadge = this.rootEl.querySelector('[data-an-badge="level"]');
    if (lvBadge) {
      const availTP = Math.max(0, calcTotalTalentPoints(state) - calcSpentTalentPoints(state));
      lvBadge.hidden = availTP <= 0;
      lvBadge.textContent = availTP > 0 ? `${availTP}点` : '';
    }
    const recBadge = this.rootEl.querySelector('[data-an-badge="records"]');
    if (recBadge) {
      recBadge.hidden = this.telemetry.totalCatches <= 0;
      recBadge.textContent = `${fmtNum(this.telemetry.totalCatches)}`;
    }
  }
}
