// Page 1 of the Visual Analytics Hub: 等级与成长进度 (Level, XP & Progression)
// Cel-shaded manga/anime Angler License, storm-cloud XP bar, growth curve, TP breakdown,
// upcoming milestones, next spot unlock tracker, pity monitors, and codex completion bars.

import {
  getAnglerLevelInfo,
  getTalentPointBreakdown,
  computeActivePityTrackers,
  computeCodexSpotSummary,
  ANGLER_TITLES,
} from '../../core/analytics.js';
import {
  calcExpectedEPM,
  canUnlockSpot,
  catchesForAnglerLevel,
} from '../../core/economy.js';
import { fmtNum, fmtDuration, fmtPct, esc } from '../../core/format.js';
import { SPOTS, SPOT_MAP } from '../../data/spots.js';
import { SET_MAP, setEmblemPath } from '../../data/sets.js';
import { sfxAudio } from '../../core/audio.js';

const SHORT_SPOT_LABELS = ['1.静谧', '2.珊瑚', '3.深海', '4.云海', '5.星轨', '6.旧日'];

const TP_TONE_BAR_CLASS = {
  soft: 'pri',
  pri: 'pri',
  green: 'green',
  amber: 'amber',
  acc: 'acc',
  cyan: 'cyan',
};

const PITY_TONE_BAR_CLASS = {
  acc: 'acc',
  green: 'green',
  amber: 'amber',
  pri: 'pri',
  cyan: 'cyan',
  purple: 'purple',
};

// Crisp bespoke inline SVG avatars matching Koma-Neko & Koma-Mecha aesthetics
function getCharacterAvatarSvg(charId) {
  if (charId === 'mecha') {
    return `
      <svg viewBox="0 0 96 96" aria-hidden="true">
        <defs>
          <linearGradient id="lvMechaHelm" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#f4f8ff"/>
            <stop offset="100%" stop-color="#c9d6ff"/>
          </linearGradient>
          <linearGradient id="lvMechaVisor" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#22d3ee"/>
            <stop offset="55%" stop-color="#7c78f5"/>
            <stop offset="100%" stop-color="#ff5fa8"/>
          </linearGradient>
        </defs>
        <line x1="48" y1="14" x2="48" y2="4" stroke="#1d1a4a" stroke-width="3.5" stroke-linecap="round"/>
        <circle cx="48" cy="5" r="4.5" fill="#ff5fa8" stroke="#1d1a4a" stroke-width="2.6"/>
        <polygon points="18,38 22,12 40,28" fill="url(#lvMechaHelm)" stroke="#1d1a4a" stroke-width="3.4" stroke-linejoin="round"/>
        <polygon points="24,31 26,19 35,28" fill="#22d3ee"/>
        <polygon points="78,38 74,12 56,28" fill="url(#lvMechaHelm)" stroke="#1d1a4a" stroke-width="3.4" stroke-linejoin="round"/>
        <polygon points="72,31 70,19 61,28" fill="#ff5fa8"/>
        <path d="M16 54 C16 32, 30 24, 48 24 C66 24, 80 32, 80 54 L76 74 C70 84, 26 84, 20 74 Z" fill="url(#lvMechaHelm)" stroke="#1d1a4a" stroke-width="3.6" stroke-linejoin="round"/>
        <path d="M24 46 C34 40, 62 40, 72 46 L70 61 C58 67, 38 67, 26 61 Z" fill="#1d1a4a" stroke="#1d1a4a" stroke-width="2"/>
        <path d="M27 49 C36 44, 60 44, 69 49 L68 58 C57 63, 39 63, 28 58 Z" fill="url(#lvMechaVisor)"/>
        <path d="M31 53 L42 53 M54 53 L65 53" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
        <path d="M30 47 L40 45" stroke="rgba(255,255,255,0.75)" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M40 72 L48 75 L56 72" fill="none" stroke="#1d1a4a" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
        <rect x="11" y="48" width="8" height="16" rx="4" fill="#7c78f5" stroke="#1d1a4a" stroke-width="2.8"/>
        <rect x="77" y="48" width="8" height="16" rx="4" fill="#ff5fa8" stroke="#1d1a4a" stroke-width="2.8"/>
      </svg>`;
  }
  return `
    <svg viewBox="0 0 96 96" aria-hidden="true">
      <polygon points="18,40 20,12 41,28" fill="#ffffff" stroke="#1d1a4a" stroke-width="3.5" stroke-linejoin="round"/>
      <polygon points="24,33 25,20 36,28" fill="#ff9ac8"/>
      <polygon points="78,40 76,12 55,28" fill="#ffffff" stroke="#1d1a4a" stroke-width="3.5" stroke-linejoin="round"/>
      <polygon points="72,33 71,20 60,28" fill="#ff9ac8"/>
      <ellipse cx="48" cy="56" rx="33" ry="27" fill="#ffffff" stroke="#1d1a4a" stroke-width="3.6"/>
      <path d="M22 41 C34 31, 62 31, 74 41 C66 39, 30 39, 22 41 Z" fill="#c2bdff" opacity="0.55"/>
      <path d="M17 44 Q48 33 79 44" fill="none" stroke="#ff5fa8" stroke-width="6.5" stroke-linecap="round"/>
      <path d="M17 44 Q48 33 79 44" fill="none" stroke="#1d1a4a" stroke-width="2.2" stroke-linecap="round"/>
      <ellipse cx="34" cy="56" rx="5.2" ry="6.2" fill="#1d1a4a"/>
      <circle cx="32.4" cy="53.5" r="2.2" fill="#fff"/>
      <ellipse cx="62" cy="56" rx="5.2" ry="6.2" fill="#1d1a4a"/>
      <circle cx="60.4" cy="53.5" r="2.2" fill="#fff"/>
      <ellipse cx="25" cy="64" rx="6.2" ry="3.4" fill="#ff9ac8" opacity="0.72"/>
      <ellipse cx="71" cy="64" rx="6.2" ry="3.4" fill="#ff9ac8" opacity="0.72"/>
      <polygon points="48,60 44.5,64 51.5,64" fill="#ff5fa8"/>
      <path d="M40 68 Q44 73 48 68 Q52 73 56 68" fill="none" stroke="#1d1a4a" stroke-width="2.8" stroke-linecap="round"/>
      <line x1="11" y1="58" x2="21" y2="60" stroke="#1d1a4a" stroke-width="2.3" stroke-linecap="round"/>
      <line x1="11" y1="65" x2="21" y2="64" stroke="#1d1a4a" stroke-width="2.3" stroke-linecap="round"/>
      <line x1="85" y1="58" x2="75" y2="60" stroke="#1d1a4a" stroke-width="2.3" stroke-linecap="round"/>
      <line x1="85" y1="65" x2="75" y2="64" stroke="#1d1a4a" stroke-width="2.3" stroke-linecap="round"/>
      <path d="M77 20 L79.5 26 L86 28 L79.5 30 L77 36 L74.5 30 L68 28 L74.5 26 Z" fill="#ffd152" stroke="#1d1a4a" stroke-width="1.9" stroke-linejoin="round"/>
    </svg>`;
}

function kpiIcon(kind) {
  const icons = {
    lv: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><polygon points="8,1.5 10,5.8 14.7,6.3 11.2,9.4 12.2,14 8,11.6 3.8,14 4.8,9.4 1.3,6.3 6,5.8" fill="currentColor" stroke-linejoin="round"/></svg>`,
    xp: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="2,12 6,7.5 9,10 14,3.5"/><polyline points="10,3.5 14,3.5 14,7.5"/></svg>`,
    eta: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="8" cy="8.5" r="5.5"/><path d="M8 5.5v3l2.2 1.3M6 1.8h4"/></svg>`,
    tp: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M8 1.5L9.8 6.2L14.5 8L9.8 9.8L8 14.5L6.2 9.8L1.5 8L6.2 6.2Z" fill="currentColor" stroke-linejoin="round"/></svg>`,
  };
  return icons[kind] || '';
}

function setStatAttrDiff(el, attr, nextVal, cache, cacheKey) {
  const s = String(nextVal ?? '');
  if (cache[cacheKey] === s) return;
  cache[cacheKey] = s;
  el.setAttribute(attr, s);
}

function navigateToDeckTab(tab, hub, ui) {
  sfxAudio.uiClick();
  if (ui?.closeAnalytics) {
    ui.closeAnalytics();
  } else {
    hub?.close?.();
    document.getElementById('app')?.classList.remove('is-analytics');
  }
  ui?.switchTab?.(tab);
}

export function createLevelPage({ store, loop, telemetry, ui, hub }) {
  let root = null;
  let refs = {};
  let listeners = [];
  let mounted = false;
  let rafId = 0;

  // Diff caches so 600ms live updates never flicker or needlessly re-animate charts
  let prev = {
    level: null,
    char: null,
    progress: -1,
    curveSig: '',
    donutSig: '',
    tpListSig: '',
    ladderSig: '',
    milestonesSig: '',
    nextSpotId: null,
    nextSpotReady: null,
    pityKeySig: '',
    codexChartSig: '',
    codexChipsSig: '',
    stat: {},
    setChipSig: '',
    rankTone: '',
  };

  let curCurveData = [];
  let curTpLevelIdx = -1;
  let curLvIdx = -1;
  let nextLvIdx = -1;
  let pityRowsMap = new Map();
  let reqRowsMap = new Map();

  function addListener(el, type, fn) {
    if (!el) return;
    el.addEventListener(type, fn);
    listeners.push([el, type, fn]);
  }

  function snapshot() {
    const state = store.state;
    const runtime = store.runtime;
    const stats = store.stats;
    const totalCatches = Math.max(0, Math.floor(state.stats?.totalCatches || 0));
    const epm = calcExpectedEPM(state, stats);
    const paused = !!loop?.pausedFishing;
    const effCpm = paused ? 0 : Math.max(0, epm.catchesPerMin || 0);
    const lvInfo = getAnglerLevelInfo(totalCatches, effCpm);
    const tp = getTalentPointBreakdown(state);
    const pity = computeActivePityTrackers(state, runtime, stats, loop);
    const codexSpots = computeCodexSpotSummary(state);
    const activeSpot = SPOT_MAP[state.currentSpotId] || SPOTS[0];
    const nextLockedSpot = SPOTS.find((sp) => !state.unlockedSpots?.includes(sp.id)) || null;
    const nextSpotCheck = nextLockedSpot ? canUnlockSpot(state, nextLockedSpot) : null;
    const dominantSet = stats.dominantSetId ? SET_MAP[stats.dominantSetId] : null;
    const dominantCount = stats.dominantSetId ? (stats.setCounts?.[stats.dominantSetId] || 0) : 0;

    return {
      state,
      runtime,
      stats,
      epm,
      paused,
      effCpm,
      lvInfo,
      tp,
      pity,
      codexSpots,
      activeSpot,
      nextLockedSpot,
      nextSpotCheck,
      dominantSet,
      dominantCount,
    };
  }

  function replayStormBar(ratio) {
    const prog = refs.xpProg;
    if (!prog) return;
    if (typeof prog.reset === 'function') prog.reset();
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      if (!mounted || !refs.xpProg) return;
      refs.xpProg.set?.(Math.min(0.9999, Math.max(0, ratio)));
    });
  }

  function replayAll() {
    const snap = snapshot();
    replayStormBar(snap.lvInfo.progress);
    refs.lineChart?.replay?.();
    refs.donutChart?.replay?.();
    if (typeof refs.codexChart?.replay === 'function') {
      refs.codexChart.replay();
    } else {
      refs.codexChart?.rebuild?.(true);
    }
    refs.statLv?.hit?.('normal');
    refs.statXp?.hit?.('normal');
    refs.statEta?.hit?.('normal');
    refs.statTp?.hit?.('normal');
  }

  function buildSkeleton() {
    root.innerHTML = `
      <div class="lv-page">
        <!-- 1. Hero Angler License & Storm-Cloud XP Bar -->
        <section class="an-panel dark-hero lv-hero" aria-label="垂钓者执照与升级进度">
          <div class="lv-hero-bg" aria-hidden="true"></div>
          <div class="lv-hero-topbar">
            <div class="lv-hero-id">
              <span class="an-stamp gold"><span>🎫 异界垂钓者执照</span></span>
              <span class="an-stamp dark"><span>ANGLER LICENSE</span></span>
            </div>
            <div class="lv-hero-meta">
              <span class="lv-meta-pill">⏱️ 累计时长 <strong id="lv-playtime">0秒</strong></span>
              <span class="lv-meta-pill">🎣 生涯钓获 <strong id="lv-total-catches">0</strong> 竿</span>
              <span class="lv-meta-pill">📖 图鉴收录 <strong id="lv-total-codex">0/60</strong></span>
            </div>
          </div>

          <div class="lv-hero-grid">
            <!-- Left: License Identity Card -->
            <div class="lv-license-card">
              <div class="lv-license-main">
                <div class="lv-avatar-wrap">
                  <div class="lv-avatar-frame" id="lv-avatar-frame"></div>
                  <div class="lv-tier-badge" id="lv-tier-badge"><span id="lv-tier-txt">I</span></div>
                </div>
                <div class="lv-identity">
                  <div class="lv-title-row">
                    <h2 class="lv-rank-title" id="lv-rank-title">垂钓见习猫</h2>
                    <span class="lv-char-tag" id="lv-char-tag">Koma-Neko</span>
                  </div>
                  <div class="lv-big-row">
                    <span class="lv-numeral" id="lv-numeral">Lv.1</span>
                    <span class="lv-next-caption" id="lv-next-rank-note"></span>
                  </div>
                  <div class="lv-identity-chips">
                    <span class="lv-id-chip spot" id="lv-chip-spot">📍 静谧苇塘</span>
                    <span class="lv-id-chip set" id="lv-chip-set">🧩 未激活套装</span>
                    <span class="lv-id-chip power" id="lv-chip-power">⚡ 战力 0</span>
                  </div>
                </div>
              </div>

              <div class="lv-ladder-box">
                <div class="lv-ladder-head">
                  <span>🏅 垂钓段位晋升阶梯</span>
                  <strong id="lv-ladder-summary"></strong>
                </div>
                <div class="lv-rank-ladder" id="lv-rank-ladder"></div>
              </div>
            </div>

            <!-- Right: Crisp White Paper Stage for <sakuga-progress> Storm Cloud -->
            <div class="lv-xp-stage">
              <div class="lv-xp-head">
                <div class="lv-xp-title-group">
                  <h3 class="lv-xp-title">⛈️ 本级经验冲刺槽</h3>
                  <span class="an-stamp pri"><span id="lv-xp-span-stamp">Lv.1 → Lv.2</span></span>
                </div>
                <button id="lv-btn-replay-bar" class="sk-btn xs hot" type="button">▶ 重播冲刺</button>
              </div>

              <div class="lv-progress-zone">
                <sakuga-progress id="lv-xp-prog" label="当前等级经验进度" value="0"></sakuga-progress>
              </div>

              <div class="lv-xp-telemetry">
                <div class="lv-xp-pill">
                  <span class="lv-xp-pill-lbl">当前级内进度</span>
                  <span class="lv-xp-pill-val" id="lv-xp-inlevel">0 / 25 竿</span>
                </div>
                <div class="lv-xp-pill hot">
                  <span class="lv-xp-pill-lbl" id="lv-xp-rem-lbl">距 Lv.2 还需</span>
                  <span class="lv-xp-pill-val" id="lv-xp-rem-val">25 竿</span>
                </div>
                <div class="lv-xp-pill mint">
                  <span class="lv-xp-pill-lbl">预计升级耗时</span>
                  <span class="lv-xp-pill-val" id="lv-xp-eta-val">—</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- 2. 4-Card <sakuga-stat> KPI Strip -->
        <section class="an-grid-4 lv-kpi-grid" aria-label="核心成长指标">
          <sakuga-stat id="lv-stat-lv" label="当前垂钓等级" value="Lv.1" sub="垂钓见习猫" delta="段位 I" tone="pri">
            <span slot="icon">${kpiIcon('lv')}</span>
          </sakuga-stat>
          <sakuga-stat id="lv-stat-xp" label="本级经验进度" value="0.0%" sub="0 / 25 竿" delta="余 25 竿" tone="acc">
            <span slot="icon">${kpiIcon('xp')}</span>
          </sakuga-stat>
          <sakuga-stat id="lv-stat-eta" label="预计升级耗时" value="待钓" sub="基于期望钓速" delta="0 竿/分" tone="green">
            <span slot="icon">${kpiIcon('eta')}</span>
          </sakuga-stat>
          <button id="lv-btn-goto-tp" class="lv-kpi-btn" type="button" title="点击关闭面板并前往天赋星图">
            <sakuga-stat id="lv-stat-tp" label="天赋星辰余额" value="1 / 1 点" sub="点击前往天赋星图 →" delta="可点亮!" tone="amber">
              <span slot="icon">${kpiIcon('tp')}</span>
            </sakuga-stat>
          </button>
        </section>

        <!-- 3. Dual Analytics Showcase: Growth Curve (7) + TP Source Donut (5) -->
        <section class="an-grid-12" aria-label="等级成长曲线与天赋星点来源">
          <div class="an-panel halftone an-col-7">
            <div class="an-panel-head">
              <h3 class="an-panel-title">等级经验成长曲线</h3>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                <span class="an-stamp pri"><span id="lv-curve-range">Lv.1 → Lv.20</span></span>
                <span class="an-sub-note">点击曲线或下方节点查看门槛</span>
              </div>
            </div>
            <sakuga-line-chart id="lv-line-chart" class="lv-line-chart" area smooth height="236" unit=" 竿" empty-text="暂无成长曲线数据"></sakuga-line-chart>
            <div class="lv-curve-highlights">
              <button type="button" class="lv-hl-card is-cur" id="lv-hl-cur">
                <span class="lv-hl-tag"><span>当前等级</span><span>📍</span></span>
                <span class="lv-hl-lv" id="lv-hl-cur-lv">Lv.1</span>
                <span class="lv-hl-sub" id="lv-hl-cur-sub">门槛 0 竿</span>
              </button>
              <button type="button" class="lv-hl-card is-next" id="lv-hl-next">
                <span class="lv-hl-tag"><span>下一等级</span><span>⏭</span></span>
                <span class="lv-hl-lv" id="lv-hl-next-lv">Lv.2</span>
                <span class="lv-hl-sub" id="lv-hl-next-sub">门槛 25 竿</span>
              </button>
              <button type="button" class="lv-hl-card is-tp" id="lv-hl-tp">
                <span class="lv-hl-tag"><span>下个星点等级</span><span>✨</span></span>
                <span class="lv-hl-lv" id="lv-hl-tp-lv">Lv.4</span>
                <span class="lv-hl-sub" id="lv-hl-tp-sub">门槛 0 竿</span>
              </button>
            </div>
          </div>

          <div class="an-panel pink-tint an-col-5">
            <div class="an-panel-head">
              <h3 class="an-panel-title">天赋星点来源构成</h3>
              <span class="an-stamp gold"><span id="lv-tp-total-stamp">总计 1 点 · 可用 1 点</span></span>
            </div>
            <div class="lv-donut-wrap">
              <sakuga-donut-chart id="lv-donut-chart" size="sm" legend="bottom" label="总星点" unit=" 点"></sakuga-donut-chart>
            </div>
            <div class="lv-tp-sources" id="lv-tp-sources"></div>
          </div>
        </section>

        <!-- 4. Upcoming Milestones Roadmap & Next Dimensional Spot Unlock -->
        <section class="an-panel gold-tint" aria-label="下一阶段里程碑与钓点解锁">
          <div class="an-panel-head">
            <h3 class="an-panel-title">下一阶段里程碑路线图</h3>
            <span class="an-stamp acc"><span>冲刺 +1 天赋星点</span></span>
          </div>
          <div class="an-grid-4 lv-milestones" id="lv-milestones"></div>
          <div id="lv-next-spot-host"></div>
        </section>

        <!-- 5. Dual Bottom Row: Active Pity Monitors + Six-Spot Codex Progress -->
        <section class="an-grid-2" aria-label="保底充能监控与六大钓点图鉴">
          <div class="an-panel halftone">
            <div class="an-panel-head">
              <h3 class="an-panel-title">保底与大招充能监控</h3>
              <span class="an-stamp pri"><span id="lv-pity-count">2 项监控</span></span>
            </div>
            <div class="lv-pity-list" id="lv-pity-list"></div>
          </div>

          <div class="an-panel halftone">
            <div class="an-panel-head">
              <h3 class="an-panel-title">六大钓点图鉴收集进度</h3>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                <span class="an-stamp green"><span id="lv-codex-summary-stamp">0 / 60 种</span></span>
                <span class="an-sub-note">点击跳转图鉴</span>
              </div>
            </div>
            <sakuga-chart id="lv-codex-chart" class="lv-codex-chart" mode="vertical" tone="pri" unit=" 种" empty-text="暂无图鉴数据"></sakuga-chart>
            <div class="lv-codex-chips" id="lv-codex-chips"></div>
          </div>
        </section>
      </div>
    `;

    refs = {
      playtime: root.querySelector('#lv-playtime'),
      totalCatches: root.querySelector('#lv-total-catches'),
      totalCodex: root.querySelector('#lv-total-codex'),
      avatarFrame: root.querySelector('#lv-avatar-frame'),
      tierBadge: root.querySelector('#lv-tier-badge'),
      tierTxt: root.querySelector('#lv-tier-txt'),
      rankTitle: root.querySelector('#lv-rank-title'),
      charTag: root.querySelector('#lv-char-tag'),
      numeral: root.querySelector('#lv-numeral'),
      nextRankNote: root.querySelector('#lv-next-rank-note'),
      chipSpot: root.querySelector('#lv-chip-spot'),
      chipSet: root.querySelector('#lv-chip-set'),
      chipPower: root.querySelector('#lv-chip-power'),
      ladderSummary: root.querySelector('#lv-ladder-summary'),
      rankLadder: root.querySelector('#lv-rank-ladder'),
      xpSpanStamp: root.querySelector('#lv-xp-span-stamp'),
      xpProg: root.querySelector('#lv-xp-prog'),
      btnReplayBar: root.querySelector('#lv-btn-replay-bar'),
      xpInLevel: root.querySelector('#lv-xp-inlevel'),
      xpRemLbl: root.querySelector('#lv-xp-rem-lbl'),
      xpRemVal: root.querySelector('#lv-xp-rem-val'),
      xpEtaVal: root.querySelector('#lv-xp-eta-val'),
      statLv: root.querySelector('#lv-stat-lv'),
      statXp: root.querySelector('#lv-stat-xp'),
      statEta: root.querySelector('#lv-stat-eta'),
      statTp: root.querySelector('#lv-stat-tp'),
      btnGotoTp: root.querySelector('#lv-btn-goto-tp'),
      curveRange: root.querySelector('#lv-curve-range'),
      lineChart: root.querySelector('#lv-line-chart'),
      hlCur: root.querySelector('#lv-hl-cur'),
      hlCurLv: root.querySelector('#lv-hl-cur-lv'),
      hlCurSub: root.querySelector('#lv-hl-cur-sub'),
      hlNext: root.querySelector('#lv-hl-next'),
      hlNextLv: root.querySelector('#lv-hl-next-lv'),
      hlNextSub: root.querySelector('#lv-hl-next-sub'),
      hlTp: root.querySelector('#lv-hl-tp'),
      hlTpLv: root.querySelector('#lv-hl-tp-lv'),
      hlTpSub: root.querySelector('#lv-hl-tp-sub'),
      tpTotalStamp: root.querySelector('#lv-tp-total-stamp'),
      donutChart: root.querySelector('#lv-donut-chart'),
      tpSources: root.querySelector('#lv-tp-sources'),
      milestones: root.querySelector('#lv-milestones'),
      nextSpotHost: root.querySelector('#lv-next-spot-host'),
      pityCount: root.querySelector('#lv-pity-count'),
      pityList: root.querySelector('#lv-pity-list'),
      codexSummaryStamp: root.querySelector('#lv-codex-summary-stamp'),
      codexChart: root.querySelector('#lv-codex-chart'),
      codexChips: root.querySelector('#lv-codex-chips'),
    };

    // Interactive listeners
    addListener(refs.btnReplayBar, 'click', () => {
      sfxAudio.uiClick();
      const s = snapshot();
      replayStormBar(s.lvInfo.progress);
    });

    addListener(refs.btnGotoTp, 'click', () => {
      navigateToDeckTab('talents', hub, ui);
    });

    addListener(refs.hlCur, 'click', () => {
      if (curLvIdx >= 0) {
        sfxAudio.uiClick();
        refs.lineChart?.select?.(curLvIdx);
      }
    });
    addListener(refs.hlNext, 'click', () => {
      if (nextLvIdx >= 0) {
        sfxAudio.uiClick();
        refs.lineChart?.select?.(nextLvIdx);
      }
    });
    addListener(refs.hlTp, 'click', () => {
      if (curTpLevelIdx >= 0) {
        sfxAudio.uiClick();
        refs.lineChart?.select?.(curTpLevelIdx);
      }
    });

    addListener(refs.codexChart, 'select', () => {
      navigateToDeckTab('codex', hub, ui);
    });

    addListener(refs.codexChips, 'click', (e) => {
      const btn = e.target.closest('[data-codex-chip]');
      if (!btn) return;
      navigateToDeckTab('codex', hub, ui);
    });

    addListener(refs.nextSpotHost, 'click', (e) => {
      const btn = e.target.closest('[data-goto-spots]');
      if (!btn) return;
      navigateToDeckTab('spots', hub, ui);
    });
  }

  function renderHero(snap, isInitial) {
    const { state, stats, lvInfo, paused, effCpm, activeSpot, dominantSet, dominantCount, codexSpots } = snap;
    const totalDisc = codexSpots.reduce((a, x) => a + x.discovered, 0);
    const totalSpecies = codexSpots.reduce((a, x) => a + x.total, 0) || 60;

    refs.playtime.textContent = fmtDuration(state.stats?.totalPlaySec || 0);
    refs.totalCatches.textContent = fmtNum(lvInfo.catches);
    refs.totalCodex.textContent = `${totalDisc}/${totalSpecies}`;

    // Avatar reacts cleanly to state.character ('neko' | 'mecha')
    const charId = state.character === 'mecha' ? 'mecha' : 'neko';
    if (prev.char !== charId) {
      prev.char = charId;
      refs.avatarFrame.innerHTML = getCharacterAvatarSvg(charId);
      refs.charTag.textContent = charId === 'mecha' ? 'Koma-Mecha' : 'Koma-Neko';
    }

    const rank = lvInfo.rank;
    if (prev.rankTone !== rank.tone) {
      prev.rankTone = rank.tone;
      refs.tierBadge.style.setProperty('--tier-col', rank.tone);
    }
    refs.tierTxt.textContent = rank.tier;
    refs.rankTitle.textContent = `${rank.badge} ${rank.title}`;
    refs.numeral.textContent = `Lv.${lvInfo.level}`;

    if (rank.next) {
      const needLv = Math.max(1, rank.next.minLv - lvInfo.level);
      refs.nextRankNote.innerHTML = `再升 <strong>${needLv}</strong> 级晋升【${esc(rank.next.title)}】`;
      refs.ladderSummary.textContent = `下一阶：${rank.next.tier}（Lv.${rank.next.minLv}）`;
    } else {
      refs.nextRankNote.innerHTML = `👑 已登顶<strong>次元作画至尊</strong>段位`;
      refs.ladderSummary.textContent = 'MAX RANK';
    }

    refs.chipSpot.textContent = `📍 ${activeSpot.name}`;
    const setChipSig = dominantSet ? `${dominantSet.id}:${dominantCount}` : 'none';
    if (prev.setChipSig !== setChipSig) {
      prev.setChipSig = setChipSig;
      if (dominantSet) {
        refs.chipSet.innerHTML = `<img src="${esc(setEmblemPath(dominantSet.id))}" alt="" onerror="this.style.display='none'"><span>${esc(dominantSet.name)} ${dominantCount}/7</span>`;
      } else {
        refs.chipSet.textContent = '🧩 未激活套装';
      }
    }
    refs.chipPower.textContent = `⚡ 战力 ${fmtNum(stats.totalPower || 0)}`;

    // Rank tier ladder (rebuild only when tier index/level crosses threshold)
    const ladderSig = ANGLER_TITLES.map((t) => (lvInfo.level >= t.minLv ? '1' : '0')).join('') + ':' + rank.tier;
    if (prev.ladderSig !== ladderSig) {
      prev.ladderSig = ladderSig;
      refs.rankLadder.innerHTML = ANGLER_TITLES.map((t) => {
        const isCurrent = t.tier === rank.tier;
        const isDone = lvInfo.level >= t.minLv && !isCurrent;
        const cls = isCurrent ? 'is-current' : isDone ? 'is-done' : '';
        return `
          <div class="lv-ladder-step ${cls}" title="${esc(`${t.tier} · ${t.title}（Lv.${t.minLv} 解锁）`)}">
            <div class="lv-ladder-node"><span>${esc(t.tier)}</span></div>
            <span class="lv-ladder-lv">Lv.${t.minLv}</span>
          </div>`;
      }).join('');
    }

    // Storm-cloud progress bar
    refs.xpSpanStamp.textContent = `Lv.${lvInfo.level} → Lv.${lvInfo.level + 1}`;
    refs.xpInLevel.textContent = `${fmtNum(lvInfo.inLevel)} / ${fmtNum(lvInfo.span)} 竿`;
    refs.xpRemLbl.textContent = `距 Lv.${lvInfo.level + 1} 还需`;
    refs.xpRemVal.textContent = `${fmtNum(lvInfo.remaining)} 竿`;

    const etaStr = paused
      ? '暂停中'
      : lvInfo.etaSec !== null && Number.isFinite(lvInfo.etaSec)
        ? fmtDuration(lvInfo.etaSec)
        : '待起竿';
    refs.xpEtaVal.textContent = paused
      ? '暂停中'
      : effCpm > 0
        ? `${etaStr} (${effCpm.toFixed(1)}竿/分)`
        : '待起竿';

    const clampedProg = Math.min(0.9999, Math.max(0, lvInfo.progress));
    const leveledUp = prev.level !== null && lvInfo.level > prev.level;
    if (isInitial || leveledUp) {
      replayStormBar(clampedProg);
    } else if (Math.abs(clampedProg - prev.progress) > 0.0004) {
      refs.xpProg?.set?.(clampedProg);
    }
    prev.progress = clampedProg;
  }

  function renderKpis(snap, isInitial) {
    const { lvInfo, tp, paused, effCpm } = snap;
    const leveledUp = prev.level !== null && lvInfo.level > prev.level;

    setStatAttrDiff(refs.statLv, 'value', `Lv.${lvInfo.level}`, prev.stat, 'lvVal');
    setStatAttrDiff(refs.statLv, 'sub', lvInfo.rank.title, prev.stat, 'lvSub');
    setStatAttrDiff(refs.statLv, 'delta', `段位 ${lvInfo.rank.tier}`, prev.stat, 'lvDelta');
    if (leveledUp && !isInitial) refs.statLv?.hit?.('big');

    const pctStr = `${(lvInfo.progress * 100).toFixed(1)}%`;
    setStatAttrDiff(refs.statXp, 'value', pctStr, prev.stat, 'xpVal');
    setStatAttrDiff(refs.statXp, 'sub', `${fmtNum(lvInfo.inLevel)} / ${fmtNum(lvInfo.span)} 竿`, prev.stat, 'xpSub');
    setStatAttrDiff(refs.statXp, 'delta', `余 ${fmtNum(lvInfo.remaining)} 竿`, prev.stat, 'xpDelta');

    const etaDisplay = paused
      ? '已暂停'
      : lvInfo.etaSec !== null && Number.isFinite(lvInfo.etaSec)
        ? fmtDuration(lvInfo.etaSec)
        : '待起竿';
    setStatAttrDiff(refs.statEta, 'value', etaDisplay, prev.stat, 'etaVal');
    setStatAttrDiff(refs.statEta, 'sub', paused ? '恢复挂机后继续测算' : '基于当前期望钓速', prev.stat, 'etaSub');
    setStatAttrDiff(refs.statEta, 'delta', paused ? 'PAUSED' : `${effCpm.toFixed(1)} 竿/分`, prev.stat, 'etaDelta');

    setStatAttrDiff(refs.statTp, 'value', `${tp.available} / ${tp.total} 点`, prev.stat, 'tpVal');
    setStatAttrDiff(refs.statTp, 'delta', tp.available > 0 ? `可点亮 ${tp.available} 点!` : '已全部投入', prev.stat, 'tpDelta');
  }

  function renderCurve(snap) {
    const { lvInfo, tp } = snap;
    const curve = lvInfo.curve || [];
    const ms = tp.milestones;
    const maxLv = curve.length ? curve[curve.length - 1].level : 20;
    refs.curveRange.textContent = `Lv.1 → Lv.${maxLv}`;

    // Build curve signature so line chart only re-renders when thresholds or level actually change
    const curveSig = `${lvInfo.level}:${curve.length}:${curve[curve.length - 1]?.level}:${curve[curve.length - 1]?.catches}`;
    if (prev.curveSig !== curveSig) {
      prev.curveSig = curveSig;
      curCurveData = curve.map((pt) => {
        let sub = `累计门槛 ${fmtNum(pt.catches)} 竿 · LvTP ${pt.tpEarned}`;
        if (pt.isCurrent) sub = `📍 当前等级 · 累计TP ${pt.tpEarned}`;
        else if (pt.isNext) sub = `⏭ 下一等级 · 累计TP ${pt.tpEarned}`;
        else if (pt.level === ms.nextTpLevel) sub = `✨ 下个星点等级 · +1 TP`;
        return {
          label: `Lv.${pt.level}`,
          value: pt.catches,
          sub,
        };
      });
      curLvIdx = curve.findIndex((pt) => pt.isCurrent);
      nextLvIdx = curve.findIndex((pt) => pt.isNext);
      curTpLevelIdx = curve.findIndex((pt) => pt.level === ms.nextTpLevel);
      if (refs.lineChart) {
        refs.lineChart.items = curCurveData;
      }
    }

    refs.hlCurLv.textContent = `Lv.${lvInfo.level}`;
    const curTpEarned = 1 + Math.floor((lvInfo.level - 1) * 0.45);
    refs.hlCurSub.textContent = `门槛 ${fmtNum(lvInfo.curLvReq)} 竿 · 累计 ${curTpEarned}TP`;

    refs.hlNextLv.textContent = `Lv.${lvInfo.level + 1}`;
    refs.hlNextSub.textContent = `门槛 ${fmtNum(lvInfo.nextLvReq)} 竿 · 跨度 ${fmtNum(lvInfo.span)}`;

    refs.hlTpLv.textContent = `Lv.${ms.nextTpLevel}`;
    const remTpCatches = Math.max(0, ms.nextTpLevelCatches - lvInfo.catches);
    refs.hlTpSub.textContent = `门槛 ${fmtNum(ms.nextTpLevelCatches)} 竿 · 还需 ${fmtNum(remTpCatches)}`;
  }

  function renderTpBreakdown(snap) {
    const { tp } = snap;
    refs.tpTotalStamp.textContent = `总计 ${tp.total} 点 · 可用 ${tp.available} 点`;

    const nonZero = tp.sources.filter((s) => s.value > 0);
    const donutSig = nonZero.map((s) => `${s.id}:${s.value}`).join('|') + `|tot:${tp.total}`;
    if (prev.donutSig !== donutSig) {
      prev.donutSig = donutSig;
      if (refs.donutChart) {
        refs.donutChart.setAttribute('center-value', `${tp.total}点`);
        refs.donutChart.items = nonZero.map((s) => ({
          label: s.label,
          value: s.value,
          tone: s.tone,
          sub: s.sub,
        }));
      }
    }

    const tpListSig = tp.sources.map((s) => `${s.id}:${s.value}:${s.sub}`).join('|') + `|t:${tp.total}`;
    if (prev.tpListSig !== tpListSig) {
      prev.tpListSig = tpListSig;
      const denom = Math.max(1, tp.total);
      refs.tpSources.innerHTML = tp.sources.map((s) => {
        const pct = Math.min(100, (s.value / denom) * 100);
        const barCls = TP_TONE_BAR_CLASS[s.tone] || 'pri';
        return `
          <div class="lv-tp-row ${s.value <= 0 ? 'is-zero' : ''}">
            <span class="lv-tp-dot ${esc(s.tone)}"></span>
            <div class="lv-tp-info">
              <div class="lv-tp-name-line">
                <span class="lv-tp-name">${esc(s.label)}</span>
                <span class="lv-tp-desc">${esc(s.sub)}</span>
              </div>
              <div class="lv-tp-mini-bar">
                <div class="lv-tp-mini-fill ${esc(barCls)}" style="width:${pct.toFixed(1)}%"></div>
              </div>
            </div>
            <span class="lv-tp-val">${s.value > 0 ? `+${s.value}` : '0'} 点</span>
          </div>`;
      }).join('');
    }
  }

  function renderMilestonesAndNextSpot(snap) {
    const { state, lvInfo, tp, nextLockedSpot, nextSpotCheck } = snap;
    const ms = tp.milestones;

    // Exact start catches of current TP-level bracket for honest cycle progress
    const curFromLv = Math.floor((lvInfo.level - 1) * 0.45);
    let bracketStartLv = lvInfo.level;
    while (bracketStartLv > 1 && Math.floor((bracketStartLv - 2) * 0.45) === curFromLv) {
      bracketStartLv--;
    }
    const bracketStartCatches = catchesForAnglerLevel(bracketStartLv);
    const tpLvSpan = Math.max(1, ms.nextTpLevelCatches - bracketStartCatches);
    const tpLvPct = Math.max(0, Math.min(1, (lvInfo.catches - bracketStartCatches) / tpLvSpan));
    const tpLvRemCatches = Math.max(0, ms.nextTpLevelCatches - lvInfo.catches);

    const speciesPct = Math.max(0, Math.min(1, (ms.uniqueSpecies % 3) / 3));
    const crownPct = Math.max(0, Math.min(1, (ms.crownSpecies % 4) / 4));
    const variantPct = Math.max(0, Math.min(1, (ms.variantCount % 8) / 8));

    const cards = [
      {
        icon: '📈',
        title: `下一等级星点`,
        reward: '+1 TP',
        tone: 'pri',
        cur: `Lv.${lvInfo.level} → Lv.${ms.nextTpLevel}`,
        rem: `还需 ${fmtNum(tpLvRemCatches)} 竿`,
        pct: tpLvPct,
        foot: `${fmtNum(lvInfo.catches)} / ${fmtNum(ms.nextTpLevelCatches)} 竿`,
      },
      {
        icon: '📖',
        title: '图鉴物种奖励',
        reward: '+1 TP',
        tone: 'green',
        cur: `${ms.uniqueSpecies} / ${ms.nextSpeciesTarget} 种`,
        rem: `还需 ${ms.speciesRem} 种`,
        pct: speciesPct,
        foot: `本档周期 ${ms.uniqueSpecies % 3} / 3`,
      },
      {
        icon: '👑',
        title: '皇冠巨物奖励',
        reward: '+1 TP',
        tone: 'amber',
        cur: `${ms.crownSpecies} / ${ms.nextCrownTarget} 冠`,
        rem: `还需 ${ms.crownRem} 冠`,
        pct: crownPct,
        foot: `本档周期 ${ms.crownSpecies % 4} / 4`,
      },
      {
        icon: '✨',
        title: '异色变异奖励',
        reward: '+1 TP',
        tone: 'acc',
        cur: `${ms.variantCount} / ${ms.nextVariantTarget} 种`,
        rem: `还需 ${ms.variantRem} 种`,
        pct: variantPct,
        foot: `本档周期 ${ms.variantCount % 8} / 8`,
      },
    ];

    const msSig = cards.map((c) => `${c.cur}:${c.rem}:${(c.pct * 100).toFixed(1)}`).join('|');
    if (prev.milestonesSig !== msSig) {
      prev.milestonesSig = msSig;
      refs.milestones.innerHTML = cards.map((c) => `
        <div class="lv-ms-card tone-${c.tone}">
          <div class="lv-ms-top">
            <div class="lv-ms-title-wrap">
              <span class="lv-ms-icon">${c.icon}</span>
              <span class="lv-ms-title">${esc(c.title)}</span>
            </div>
            <span class="lv-ms-reward">${esc(c.reward)}</span>
          </div>
          <div class="lv-ms-nums">
            <span class="lv-ms-cur">${esc(c.cur)}</span>
            <span class="lv-ms-rem">${esc(c.rem)}</span>
          </div>
          <div class="an-bar-track">
            <div class="an-bar-fill ${c.tone}" style="width:${(c.pct * 100).toFixed(1)}%"></div>
          </div>
          <div class="lv-pity-foot">
            <span>${esc(c.foot)}</span>
            <span>${fmtPct(c.pct)}</span>
          </div>
        </div>
      `).join('');
    }

    // Next locked spot card (rebuild skeleton only when target spot or ready state changes)
    const targetId = nextLockedSpot ? nextLockedSpot.id : 'ALL_DONE';
    const isReady = !!nextSpotCheck?.ok;
    if (prev.nextSpotId !== targetId || prev.nextSpotReady !== isReady) {
      prev.nextSpotId = targetId;
      prev.nextSpotReady = isReady;
      reqRowsMap.clear();

      if (!nextLockedSpot) {
        refs.nextSpotHost.innerHTML = `
          <div class="lv-next-spot is-all-done">
            <div class="lv-all-done-left">
              <span class="lv-all-done-ico">🏆</span>
              <div>
                <h4 class="lv-spot-name" style="margin:0">全部六大维度钓点已解锁！</h4>
                <p class="lv-spot-sub">恭喜制霸全次元海域（6/6），累计收获 +10 天赋星辰奖励，向无尽深渊进发！</p>
              </div>
            </div>
            <button type="button" class="sk-btn sm gold" data-goto-spots="1">🗺️ 前往钓点切换</button>
          </div>`;
      } else {
        const reqDefs = [
          { id: 'coins', icon: '🪙', label: '鱼币' },
          { id: 'catches', icon: '🎣', label: '钓获' },
          { id: 'species', icon: '📖', label: '图鉴' },
          { id: 'power', icon: '⚡', label: '战力' },
        ];
        refs.nextSpotHost.innerHTML = `
          <div class="lv-next-spot ${isReady ? 'is-ready' : ''}">
            <div class="lv-spot-thumb">
              <img src="${esc(nextLockedSpot.scene)}" alt="${esc(nextLockedSpot.name)}" loading="lazy">
              <span class="lv-spot-thumb-badge">STAGE ${nextLockedSpot.index}</span>
              <span class="lv-spot-thumb-state ${isReady ? 'ok' : ''}">${isReady ? '✅ 可解锁!' : '🔒 待解锁'}</span>
            </div>
            <div class="lv-spot-body">
              <div class="lv-spot-head">
                <div>
                  <h4 class="lv-spot-name">
                    <span>下一维度：${esc(nextLockedSpot.name)}</span>
                    <span class="lv-spot-en">${esc(nextLockedSpot.en)}</span>
                  </h4>
                  <p class="lv-spot-sub">${esc(nextLockedSpot.subtitle)} · <strong style="color:#b51b68">解锁即送 +2 天赋星点</strong></p>
                </div>
                <button type="button" class="sk-btn sm ${isReady ? 'green' : 'hot'}" data-goto-spots="1">
                  ${isReady ? '✨ 立即前往解锁' : '🗺️ 前往钓点'}
                </button>
              </div>
              <div class="lv-req-grid">
                ${reqDefs.map((r) => `
                  <div class="lv-req-item" data-req-id="${r.id}">
                    <div class="lv-req-line">
                      <span class="lv-req-label">${r.icon} ${r.label}</span>
                      <span class="lv-req-nums" data-req-nums>0 / 0</span>
                    </div>
                    <div class="an-bar-track">
                      <div class="an-bar-fill pri" data-req-fill style="width:0%"></div>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          </div>`;

        reqDefs.forEach((r) => {
          const itemEl = refs.nextSpotHost.querySelector(`[data-req-id="${r.id}"]`);
          if (itemEl) {
            reqRowsMap.set(r.id, {
              wrap: itemEl,
              nums: itemEl.querySelector('[data-req-nums]'),
              fill: itemEl.querySelector('[data-req-fill]'),
            });
          }
        });
      }
    }

    // Update the 4 requirement progress bars smoothly without rebuilding DOM
    if (nextLockedSpot && nextSpotCheck) {
      const vals = [
        {
          id: 'coins',
          cur: Math.max(0, state.coins || 0),
          req: Math.max(1, nextLockedSpot.unlock.coins || 1),
          met: !!nextSpotCheck.hasCoins,
          fillCls: 'amber',
        },
        {
          id: 'catches',
          cur: Math.max(0, nextSpotCheck.catches || 0),
          req: Math.max(1, nextLockedSpot.unlock.catches || 1),
          met: !!nextSpotCheck.hasCatches,
          fillCls: 'acc',
        },
        {
          id: 'species',
          cur: Math.max(0, nextSpotCheck.uniqueSpecies || 0),
          req: Math.max(1, nextLockedSpot.unlock.species || 1),
          met: !!nextSpotCheck.hasSpecies,
          fillCls: 'pri',
        },
        {
          id: 'power',
          cur: Math.max(0, nextSpotCheck.power || 0),
          req: Math.max(1, nextSpotCheck.reqPower || 1),
          met: !!nextSpotCheck.hasPower,
          fillCls: 'cyan',
        },
      ];

      for (const v of vals) {
        const row = reqRowsMap.get(v.id);
        if (!row) continue;
        const pct = Math.max(0, Math.min(100, (v.cur / v.req) * 100));
        row.wrap.classList.toggle('is-met', v.met);
        row.nums.textContent = v.met
          ? `✅ ${fmtNum(v.cur)} / ${fmtNum(v.req)}`
          : `${fmtNum(v.cur)} / ${fmtNum(v.req)} (${Math.floor(pct)}%)`;
        row.fill.className = `an-bar-fill ${v.met ? 'green' : v.fillCls}`;
        row.fill.style.width = `${pct.toFixed(1)}%`;
      }
    }
  }

  function renderPityTrackers(snap) {
    const { pity } = snap;
    refs.pityCount.textContent = `${pity.length} 项监控`;

    const keySig = pity.map((p) => `${p.id}:${p.tone}`).join('|');
    if (prev.pityKeySig !== keySig) {
      prev.pityKeySig = keySig;
      pityRowsMap.clear();
      refs.pityList.innerHTML = pity.map((p) => {
        const barCls = PITY_TONE_BAR_CLASS[p.tone] || 'pri';
        return `
          <div class="lv-pity-card" data-pity-id="${esc(p.id)}">
            <div class="lv-pity-head">
              <div class="lv-pity-title-wrap">
                <span class="lv-pity-ico">${esc(p.icon)}</span>
                <span class="lv-pity-label" data-pity-label>${esc(p.label)}</span>
              </div>
              <span class="lv-pity-status" data-pity-status>0%</span>
            </div>
            <div class="an-bar-track">
              <div class="an-bar-fill ${barCls}" data-pity-fill style="width:0%"></div>
            </div>
            <div class="lv-pity-foot">
              <span data-pity-hint>${esc(p.hint)}</span>
              <span class="lv-pity-nums" data-pity-nums>0 / 0</span>
            </div>
          </div>`;
      }).join('');

      pity.forEach((p) => {
        const card = refs.pityList.querySelector(`[data-pity-id="${p.id}"]`);
        if (card) {
          pityRowsMap.set(p.id, {
            card,
            label: card.querySelector('[data-pity-label]'),
            status: card.querySelector('[data-pity-status]'),
            fill: card.querySelector('[data-pity-fill]'),
            hint: card.querySelector('[data-pity-hint]'),
            nums: card.querySelector('[data-pity-nums]'),
          });
        }
      });
    }

    // Smooth in-place updates for live fever/charge/pity gauges
    for (const p of pity) {
      const r = pityRowsMap.get(p.id);
      if (!r) continue;
      const denom = Math.max(1, p.max || 1);
      const pct = Math.max(0, Math.min(100, (Math.max(0, p.current || 0) / denom) * 100));
      r.card.classList.toggle('is-active', !!p.active);
      r.label.textContent = p.label;
      r.hint.textContent = p.hint;
      r.nums.textContent = `${fmtNum(p.current)} / ${fmtNum(p.max)}`;
      r.fill.style.width = `${pct.toFixed(1)}%`;

      let badgeText = `${Math.floor(pct)}%`;
      if (p.active) {
        badgeText = p.id === 'egg_pity' ? '已触发保底!' : '进行中!';
      }
      r.status.classList.toggle('is-active', !!p.active);
      r.status.textContent = badgeText;
    }
  }

  function renderCodexSpots(snap) {
    const { codexSpots } = snap;
    const totalDisc = codexSpots.reduce((a, x) => a + x.discovered, 0);
    const totalAll = codexSpots.reduce((a, x) => a + x.total, 0) || 60;
    refs.codexSummaryStamp.textContent = `${totalDisc} / ${totalAll} 种`;

    const chartSig = codexSpots.map((s) => `${s.spot.id}:${s.discovered}/${s.total}:${s.unlocked ? 1 : 0}`).join('|');
    if (prev.codexChartSig !== chartSig) {
      prev.codexChartSig = chartSig;
      if (refs.codexChart) {
        refs.codexChart.items = codexSpots.map((s, i) => ({
          label: SHORT_SPOT_LABELS[i] || `${s.spot.index}.${s.spot.name.slice(0, 2)}`,
          value: s.discovered,
          max: s.total || 10,
          tone: s.unlocked ? (s.spot.theme?.accent || 'pri') : '#c9cbe0',
          valueText: `${s.discovered}/${s.total}`,
          sub: s.unlocked ? `${Math.round(s.pct * 100)}%` : '未解锁',
        }));
      }
    }

    const chipsSig = codexSpots.map((s) => `${s.spot.id}:${s.unlocked ? 1 : 0}:${s.discovered}:${s.crowns}:${s.variants}:${s.totalCaught}`).join('|');
    if (prev.codexChipsSig !== chipsSig) {
      prev.codexChipsSig = chipsSig;
      refs.codexChips.innerHTML = codexSpots.map((s) => `
        <button type="button" class="lv-codex-chip ${s.unlocked ? '' : 'is-locked'}" data-codex-chip="${esc(s.spot.id)}" title="${esc(`${s.spot.name} · 点击前往图鉴`)}">
          <div class="lv-codex-chip-top">
            <span class="lv-codex-chip-name">${s.spot.index}. ${esc(s.spot.name.slice(0, 4))}</span>
            <span class="lv-codex-dot" style="background:${s.unlocked ? esc(s.spot.theme?.accent || '#7c78f5') : '#c9cbe0'}"></span>
          </div>
          <div class="lv-codex-chip-meta">
            <span>👑 <strong>${s.crowns}</strong></span>
            <span>✨ <strong>${s.variants}</strong></span>
            <span>${s.unlocked ? `${fmtNum(s.totalCaught)}竿` : '🔒'}</span>
          </div>
        </button>
      `).join('');
    }
  }

  function refresh(isInitial = false) {
    if (!mounted || !root) return;
    const snap = snapshot();
    renderHero(snap, isInitial);
    renderKpis(snap, isInitial);
    renderCurve(snap);
    renderTpBreakdown(snap);
    renderMilestonesAndNextSpot(snap);
    renderPityTrackers(snap);
    renderCodexSpots(snap);
    prev.level = snap.lvInfo.level;
  }

  return {
    mount(container) {
      root = container;
      mounted = true;
      prev = {
        level: null,
        char: null,
        progress: -1,
        curveSig: '',
        donutSig: '',
        tpListSig: '',
        ladderSig: '',
        milestonesSig: '',
        nextSpotId: null,
        nextSpotReady: null,
        pityKeySig: '',
        codexChartSig: '',
        codexChipsSig: '',
        stat: {},
        setChipSig: '',
        rankTone: '',
      };
      pityRowsMap.clear();
      reqRowsMap.clear();
      buildSkeleton();
      refresh(true);
    },

    update() {
      refresh(false);
    },

    replay() {
      if (!mounted) return;
      replayAll();
    },

    applyOptions() {
      if (!mounted) return;
      refresh(false);
    },

    destroy() {
      mounted = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      for (const [el, type, fn] of listeners) {
        el.removeEventListener(type, fn);
      }
      listeners = [];
      pityRowsMap.clear();
      reqRowsMap.clear();
      refs = {};
      root = null;
    },
  };
}
