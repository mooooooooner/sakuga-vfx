// Page 4: 战绩与图鉴档案 — Live Session Telemetry, Empirical Luck Check & Lifetime Records
// Mounts smoothly inside AnalyticsHub with diff-based updates and zero chart thrashing.

import { computeLifetimeSummary, computeSpotProbabilities } from '../../core/analytics.js';
import { RARITY_ORDER, RARITY_META, SPOT_MAP, CHEST_MAP } from '../../data/spots.js';
import { VARIANTS } from '../../data/fish.js';
import { getFishVisualProfile } from '../../data/visualProfiles.js';
import { fmtNum, fmtWeight, fmtDuration, esc } from '../../core/format.js';
import { sfxAudio } from '../../core/audio.js';

const VARIANT_BY_ID = Object.fromEntries(VARIANTS.map((v) => [v.id, v]));
const MIN_LUCK_SAMPLE = 15;
const MAX_FEED_ROWS = 40;
const LINE_REFRESH_MS = 1800;

function fmtTime(ts) {
  const d = new Date(ts || Date.now());
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function fmtPctPrecise(prob) {
  const pct = Math.max(0, (prob || 0) * 100);
  if (pct === 0) return '0%';
  if (pct < 0.1) return `${pct.toFixed(3)}%`;
  if (pct < 1) return `${pct.toFixed(2)}%`;
  if (pct < 10) return `${pct.toFixed(2)}%`;
  return `${pct.toFixed(1)}%`;
}

function fmtDeltaPctPoints(diffPoints) {
  const abs = Math.abs(diffPoints);
  if (abs < 0.1) return `${abs.toFixed(2)}%`;
  if (abs < 10) return `${abs.toFixed(1)}%`;
  return `${Math.round(abs)}%`;
}

function setStat(el, { value, sub, delta, tone }) {
  if (!el) return;
  if (value !== undefined && el.getAttribute('value') !== String(value)) {
    el.setAttribute('value', String(value));
  }
  if (sub !== undefined && el.getAttribute('sub') !== String(sub)) {
    el.setAttribute('sub', String(sub));
  }
  if (delta !== undefined) {
    if (delta === '' || delta === null) {
      if (el.hasAttribute('delta')) el.removeAttribute('delta');
    } else if (el.getAttribute('delta') !== String(delta)) {
      el.setAttribute('delta', String(delta));
    }
  }
  if (tone !== undefined && el.getAttribute('tone') !== String(tone)) {
    el.setAttribute('tone', String(tone));
  }
}

function resolveVariant(v) {
  if (!v) return VARIANT_BY_ID.normal;
  if (typeof v === 'string') return VARIANT_BY_ID[v] || VARIANT_BY_ID.normal;
  return v;
}

function rankCls(rankIdx) {
  if (rankIdx === 0) return { card: 'rank-1', badge: 'is-gold' };
  if (rankIdx === 1) return { card: 'rank-2', badge: 'is-silver' };
  if (rankIdx === 2) return { card: 'rank-3', badge: 'is-bronze' };
  return { card: '', badge: '' };
}

export function createRecordsPage({ store, loop, telemetry, ui, hub, opts }) {
  let root = null;
  let refs = null;
  let ac = null;

  let trendMode = opts?.trendMode || 'coins';   // 'coins' | 'catches' | 'loot'
  let donutMode = opts?.donutMode || 'session'; // 'session' | 'lifetime' | 'species'
  let feedFilter = opts?.feedFilter || 'all';   // 'all' | 'highlight' | 'loot'

  let lastLineSig = '';
  let lastLineVisible = false;
  let lastLineAt = 0;
  let lastDonutSig = '';
  let lastLuckSig = '';
  let lastTopSig = '';
  let lastHeavySig = '';
  let lastLedgerSig = '';
  let lastFeedSig = '';
  let replayTimers = [];

  function buildSkeleton() {
    root.innerHTML = `
      <div class="rc-root">
        <!-- 1. 6-Card Telemetry KPI Row -->
        <section class="an-grid-6 rc-kpi-row" aria-label="核心战绩指标">
          <sakuga-stat data-k="sess-catches" label="🎣 本次钓获" value="0" sub="会话时长 0秒" tone="pri"></sakuga-stat>
          <sakuga-stat data-k="sess-coins" label="🪙 本次收益" value="0" sub="均价 0/条" tone="amber"></sakuga-stat>
          <sakuga-stat data-k="sess-cpm" label="⚡ 实测时速" value="0/分" sub="vs 理论 0/分" tone="green"></sakuga-stat>
          <sakuga-stat data-k="sess-chests" label="📦 本次宝箱" value="0" sub="蛋 +0 · 晶 +0" tone="purple"></sakuga-stat>
          <sakuga-stat data-k="life-catches" label="🏆 累计总钓获" value="0" sub="图鉴 0/0 种" tone="pri"></sakuga-stat>
          <sakuga-stat data-k="life-coins" label="👑 累计总财富" value="0" sub="图鉴加成 ×1.00" tone="acc"></sakuga-stat>
        </section>

        <!-- 2. Dual Live Chart Deck -->
        <section class="an-grid-12">
          <article class="an-col-7 an-panel halftone rc-chart-panel">
            <div class="an-panel-head">
              <div>
                <h3 class="an-panel-title">实时会话走势</h3>
                <div class="an-sub-note">每 10 秒区间滚动记录，最多保留近 24 组样本</div>
              </div>
              <div class="rc-pills" data-group="trend" role="group" aria-label="走势指标切换">
                <button class="rc-pill is-on" data-trend="coins" type="button">🪙 鱼币收益</button>
                <button class="rc-pill" data-trend="catches" type="button">🎣 钓获条数</button>
                <button class="rc-pill" data-trend="loot" type="button">📦 宝箱与结晶</button>
              </div>
            </div>
            <div class="rc-chart-meta" data-el="line-meta"></div>
            <div class="rc-chart-stage">
              <sakuga-line-chart data-el="line-chart" area smooth height="236" label="每 10 秒鱼币收益" unit=" 币" tone="amber" empty-text="暂无走势样本" hidden></sakuga-line-chart>
              <div class="rc-chart-empty" data-el="line-empty">
                <div class="rc-empty-bobber" aria-hidden="true">🎣</div>
                <p class="rc-empty-title">等待首轮渔获记录... 挂机中每 10 秒自动绘制趋势！</p>
                <p class="rc-empty-sub" data-el="line-empty-sub">已采样 1 / 2 区间 · 回舞台摸摸 Koma 可以加速咬钩喵~</p>
                <div class="rc-empty-chips">
                  <span class="an-stamp gold"><span>REC · 10s</span></span>
                  <span class="an-stamp"><span>实时自动刷新</span></span>
                </div>
              </div>
            </div>
          </article>

          <article class="an-col-5 an-panel rc-donut-panel">
            <div class="an-panel-head">
              <div>
                <h3 class="an-panel-title">稀有度实获分布</h3>
                <div class="an-sub-note" data-el="donut-note">实时统计本次钓获各稀有度占比</div>
              </div>
              <div class="rc-pills" data-group="donut" role="group" aria-label="分布维度切换">
                <button class="rc-pill is-on" data-donut="session" type="button">本次会话</button>
                <button class="rc-pill" data-donut="lifetime" type="button">历史总钓获</button>
                <button class="rc-pill" data-donut="species" type="button">已解锁物种</button>
              </div>
            </div>
            <div class="rc-donut-wrap">
              <sakuga-donut-chart data-el="donut-chart" size="md" legend="bottom" label="本次钓获" unit=" 条" empty-text="暂无钓获样本"></sakuga-donut-chart>
            </div>
            <div class="rc-donut-foot" data-el="donut-foot"></div>
          </article>
        </section>

        <!-- 3. Empirical vs Theoretical Luck Check -->
        <section class="an-panel pink-tint rc-luck-panel">
          <div class="an-panel-head">
            <div>
              <h3 class="an-panel-title">欧气实测检定：实测 vs 理论掉率</h3>
              <div class="an-sub-note" data-el="luck-sub">与当前钓点实时概率模型逐档对照</div>
            </div>
            <div class="rc-verdict-row" data-el="luck-verdict"></div>
          </div>
          <div class="rc-luck-list" data-el="luck-list"></div>
        </section>

        <!-- 4. Dual Showcase Row -->
        <section class="an-grid-2 rc-showcase-row">
          <article class="an-panel rc-top-panel">
            <div class="an-panel-head">
              <div>
                <h3 class="an-panel-title">本次会话高光榜 TOP 6</h3>
                <div class="an-sub-note">按单条收益排序，记录本轮最强出货</div>
              </div>
              <span class="an-stamp acc"><span data-el="top-stamp">0 条上榜</span></span>
            </div>
            <div class="rc-rank-list" data-el="top-list"></div>
          </article>

          <article class="an-panel rc-record-panel">
            <div class="an-panel-head">
              <div>
                <h3 class="an-panel-title">历史巨物重量纪录榜 TOP 8</h3>
                <div class="an-sub-note">图鉴史上最沉重的传奇巨物档案</div>
              </div>
              <span class="an-stamp dark"><span data-el="heavy-stamp">0 项纪录</span></span>
            </div>
            <div class="rc-rank-list" data-el="heavy-list"></div>
          </article>
        </section>

        <!-- 5. Lifetime Telemetry Ledger -->
        <section class="an-panel gold-tint rc-life-panel">
          <div class="an-panel-head">
            <div>
              <h3 class="an-panel-title">生涯数据总览卡组</h3>
              <div class="an-sub-note">从第一根竹竿至今的完整异界垂钓档案</div>
            </div>
            <span class="an-stamp gold"><span>LIFETIME DIARY</span></span>
          </div>
          <div class="an-grid-4 rc-ledger-grid" data-el="ledger-grid"></div>
        </section>

        <!-- 6. Recent Detailed Feed Log -->
        <section class="an-panel rc-feed-panel">
          <div class="an-panel-head">
            <div>
              <h3 class="an-panel-title">近期详细流水日志</h3>
              <div class="an-sub-note">实时捕捉渔获、高光异变、宝箱与精灵蛋掉落（最多展示 ${MAX_FEED_ROWS} 条）</div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span class="an-stamp"><span data-el="feed-count">0 条</span></span>
              <div class="rc-pills" data-group="feed" role="group" aria-label="日志筛选">
                <button class="rc-pill is-on" data-feed="all" type="button">全部</button>
                <button class="rc-pill" data-feed="highlight" type="button">✨ 高光与奇物</button>
                <button class="rc-pill" data-feed="loot" type="button">📦 宝箱与精灵蛋</button>
              </div>
            </div>
          </div>
          <div class="an-table-wrap rc-feed-wrap">
            <table class="an-table rc-feed-table">
              <thead>
                <tr>
                  <th style="width:82px;">时间</th>
                  <th style="width:126px;">类型 / 来源</th>
                  <th>内容与标签</th>
                  <th class="num" style="width:118px;">收益</th>
                </tr>
              </thead>
              <tbody data-el="feed-body"></tbody>
            </table>
          </div>
        </section>
      </div>
    `;

    const q = (sel) => root.querySelector(sel);
    refs = {
      stats: {
        sessCatches: q('[data-k="sess-catches"]'),
        sessCoins: q('[data-k="sess-coins"]'),
        sessCpm: q('[data-k="sess-cpm"]'),
        sessChests: q('[data-k="sess-chests"]'),
        lifeCatches: q('[data-k="life-catches"]'),
        lifeCoins: q('[data-k="life-coins"]'),
      },
      lineMeta: q('[data-el="line-meta"]'),
      lineChart: q('[data-el="line-chart"]'),
      lineEmpty: q('[data-el="line-empty"]'),
      lineEmptySub: q('[data-el="line-empty-sub"]'),
      donutChart: q('[data-el="donut-chart"]'),
      donutNote: q('[data-el="donut-note"]'),
      donutFoot: q('[data-el="donut-foot"]'),
      luckSub: q('[data-el="luck-sub"]'),
      luckVerdict: q('[data-el="luck-verdict"]'),
      luckList: q('[data-el="luck-list"]'),
      topStamp: q('[data-el="top-stamp"]'),
      topList: q('[data-el="top-list"]'),
      heavyStamp: q('[data-el="heavy-stamp"]'),
      heavyList: q('[data-el="heavy-list"]'),
      ledgerGrid: q('[data-el="ledger-grid"]'),
      feedCount: q('[data-el="feed-count"]'),
      feedBody: q('[data-el="feed-body"]'),
    };
  }

  function syncPillStates() {
    if (!root) return;
    root.querySelectorAll('[data-trend]').forEach((b) => b.classList.toggle('is-on', b.dataset.trend === trendMode));
    root.querySelectorAll('[data-donut]').forEach((b) => b.classList.toggle('is-on', b.dataset.donut === donutMode));
    root.querySelectorAll('[data-feed]').forEach((b) => b.classList.toggle('is-on', b.dataset.feed === feedFilter));
  }

  function bindEvents() {
    ac?.abort();
    ac = new AbortController();
    const { signal } = ac;
    root.addEventListener('click', (e) => {
      if (!root || !refs) return;
      const tBtn = e.target.closest('[data-trend]');
      if (tBtn) {
        const next = tBtn.dataset.trend;
        if (next && next !== trendMode) {
          sfxAudio.uiClick();
          trendMode = next;
          syncPillStates();
          renderLineChart(true);
        }
        return;
      }
      const dBtn = e.target.closest('[data-donut]');
      if (dBtn) {
        const next = dBtn.dataset.donut;
        if (next && next !== donutMode) {
          sfxAudio.uiClick();
          donutMode = next;
          syncPillStates();
          const life = computeLifetimeSummary(store.state, store.stats);
          renderDonutChart(life, true);
        }
        return;
      }
      const fBtn = e.target.closest('[data-feed]');
      if (fBtn) {
        const next = fBtn.dataset.feed;
        if (next && next !== feedFilter) {
          sfxAudio.uiClick();
          feedFilter = next;
          syncPillStates();
          renderFeed(true);
        }
        return;
      }
      if (e.target.closest('[data-rc-close]')) {
        sfxAudio.uiClick();
        if (ui?.closeAnalytics) ui.closeAnalytics();
        else hub?.onClose?.();
      }
    }, { signal });
  }

  function renderKPIs(life, spotProbs) {
    const elapsed = telemetry.getElapsedSec();
    const sessCoins = telemetry.totalCoins;
    const sessCatches = telemetry.totalCatches;
    const sessCPM = telemetry.getSessionCPM();
    const sessFPM = telemetry.getSessionCatchesPerMin();
    const avgPerFish = sessCatches > 0 ? sessCoins / sessCatches : 0;
    const theoCPM = spotProbs.epm?.coinsPerMin || 0;

    let cpmDelta = '';
    let cpmTone = 'green';
    if (sessCatches >= 5 && theoCPM > 0) {
      const diffPct = ((sessCPM - theoCPM) / theoCPM) * 100;
      cpmDelta = `${diffPct >= 0 ? '+' : ''}${Math.round(diffPct)}%`;
      cpmTone = diffPct >= 15 ? 'acc' : diffPct >= -15 ? 'green' : 'amber';
    }

    setStat(refs.stats.sessCatches, {
      value: fmtNum(sessCatches),
      sub: `会话时长 ${fmtDuration(elapsed)}`,
      delta: sessCatches > 0 ? `${sessFPM >= 10 ? Math.round(sessFPM) : sessFPM.toFixed(1)}/分` : '',
      tone: 'pri',
    });
    setStat(refs.stats.sessCoins, {
      value: fmtNum(sessCoins),
      sub: sessCatches > 0 ? `均价 ${fmtNum(avgPerFish)}/条` : '等待首条渔获',
      delta: '',
      tone: 'amber',
    });
    setStat(refs.stats.sessCpm, {
      value: `${fmtNum(sessCPM)}/分`,
      sub: `vs 理论 ${fmtNum(theoCPM)}/分`,
      delta: cpmDelta,
      tone: cpmTone,
    });
    setStat(refs.stats.sessChests, {
      value: fmtNum(telemetry.totalChests),
      sub: `蛋 +${telemetry.totalEggs} · 晶 +${fmtNum(telemetry.totalCrystals)}`,
      delta: telemetry.totalEggs > 0 ? `🥚+${telemetry.totalEggs}` : '',
      tone: 'purple',
    });
    setStat(refs.stats.lifeCatches, {
      value: fmtNum(life.totalCatches),
      sub: `图鉴 ${life.uniqueSpecies}/${life.totalSpecies} 种`,
      delta: '',
      tone: 'pri',
    });
    setStat(refs.stats.lifeCoins, {
      value: fmtNum(life.totalCoinsEarned),
      sub: `图鉴加成 ×${life.codexValueBonus.toFixed(2)}`,
      delta: '',
      tone: 'acc',
    });
  }

  function renderLineChart(force = false) {
    const buckets = telemetry.buckets || [];
    let metricTotal = 0;
    let peakText = '—';
    let label = '每 10 秒鱼币收益';
    let unit = ' 币';
    let tone = 'amber';
    let dataSig = '';

    if (trendMode === 'coins') {
      metricTotal = buckets.reduce((a, b) => a + (b.coins || 0), 0);
      const peak = buckets.reduce((best, b) => (!best || b.coins > best.coins ? b : best), null);
      if (peak && peak.coins > 0) peakText = `${peak.label} · 🪙${fmtNum(peak.coins)}`;
      dataSig = buckets.map((b) => `${b.idx}:${Math.round(b.coins)}:${b.catches}`).join('|');
    } else if (trendMode === 'catches') {
      label = '每 10 秒钓获条数';
      unit = ' 条';
      tone = 'pri';
      metricTotal = buckets.reduce((a, b) => a + (b.catches || 0), 0);
      const peak = buckets.reduce((best, b) => (!best || b.catches > best.catches ? b : best), null);
      if (peak && peak.catches > 0) peakText = `${peak.label} · ${fmtNum(peak.catches)} 条`;
      dataSig = buckets.map((b) => `${b.idx}:${b.catches}:${Math.round(b.coins)}`).join('|');
    } else {
      label = '每 10 秒宝箱与结晶';
      unit = ' 个';
      tone = 'acc';
      const chests = buckets.reduce((a, b) => a + (b.chests || 0), 0);
      const crystals = buckets.reduce((a, b) => a + (b.crystals || 0), 0);
      metricTotal = chests + crystals;
      const peak = buckets.reduce((best, b) => {
        const s = (b.chests || 0) + (b.crystals || 0);
        const bs = best ? (best.chests || 0) + (best.crystals || 0) : -1;
        return s > bs ? b : best;
      }, null);
      if (peak && (peak.chests + peak.crystals) > 0) {
        peakText = `${peak.label} · 📦${peak.chests} / 💎${fmtNum(peak.crystals)}`;
      }
      dataSig = buckets.map((b) => `${b.idx}:${b.chests}:${b.crystals}`).join('|');
    }

    const totalText = trendMode === 'coins'
      ? `🪙 ${fmtNum(metricTotal)}`
      : trendMode === 'catches'
        ? `${fmtNum(metricTotal)} 条`
        : `📦 ${fmtNum(telemetry.totalChests)} · 💎 ${fmtNum(telemetry.totalCrystals)}`;

    const metaHtml = `
      <span>区间样本：<b>${buckets.length}</b> 组（近 ${buckets.length * 10}s）</span>
      <span>窗口累计：<b>${esc(totalText)}</b></span>
      <span>峰值区间：<b>${esc(peakText)}</b></span>
    `;
    if (refs.lineMeta.dataset.sig !== metaHtml) {
      refs.lineMeta.innerHTML = metaHtml;
      refs.lineMeta.dataset.sig = metaHtml;
    }

    const canShow = buckets.length >= 2 && metricTotal > 0;
    const el = refs.lineChart;
    if (!canShow) {
      el.hidden = true;
      refs.lineEmpty.hidden = false;
      const sec = Math.floor(telemetry.getElapsedSec());
      const hint = metricTotal === 0 && buckets.length >= 2
        ? trendMode === 'loot'
          ? `当前会话尚未掉落宝箱或结晶 · 已运行 ${fmtDuration(sec)}`
          : `已采样 ${buckets.length} 组区间，等待首尾渔获进账 · 已运行 ${fmtDuration(sec)}`
        : `已采样 ${buckets.length} / 2 区间 · 已运行 ${fmtDuration(sec)} · 摸摸 Koma 加速咬钩喵~`;
      if (refs.lineEmptySub.textContent !== hint) refs.lineEmptySub.textContent = hint;
      lastLineVisible = false;
      lastLineSig = `${trendMode}|empty`;
      return;
    }

    el.hidden = false;
    refs.lineEmpty.hidden = true;

    const fullSig = `${trendMode}|${dataSig}`;
    const now = performance.now();
    const shouldPush = force || !lastLineVisible || (fullSig !== lastLineSig && now - lastLineAt >= LINE_REFRESH_MS);

    if (shouldPush) {
      lastLineSig = fullSig;
      lastLineVisible = true;
      lastLineAt = now;

      el.setAttribute('label', label);
      el.setAttribute('unit', unit);
      el.setAttribute('tone', tone);

      if (trendMode === 'coins') {
        el.items = buckets.map((b) => ({
          label: b.label,
          value: Math.round(b.coins || 0),
          sub: `${b.catches || 0} 条`,
        }));
      } else if (trendMode === 'catches') {
        el.items = buckets.map((b) => ({
          label: b.label,
          value: b.catches || 0,
          sub: `收益 ${fmtNum(b.coins || 0)}`,
        }));
      } else {
        el.labels = buckets.map((b) => b.label);
        el.series = [
          { name: '宝箱', tone: 'acc', data: buckets.map((b) => b.chests || 0) },
          { name: '结晶', tone: 'purple', data: buckets.map((b) => b.crystals || 0) },
        ];
      }
    }
  }

  function renderDonutChart(life, force = false) {
    let counts;
    let unit;
    let title;
    let note;

    if (donutMode === 'session') {
      counts = telemetry.rarityCounts || {};
      unit = ' 条';
      title = '本次钓获';
      note = '实时统计本次会话各稀有度钓获占比';
    } else if (donutMode === 'lifetime') {
      counts = life.totalCaughtByRarity || {};
      unit = ' 条';
      title = '历史总钓获';
      note = '基于存档图鉴累计各稀有度总条数';
    } else {
      counts = life.speciesByRarity || {};
      unit = ' 种';
      title = '已解锁物种';
      note = `共发现 ${life.uniqueSpecies} / ${life.totalSpecies} 种图鉴生物`;
    }

    const total = RARITY_ORDER.reduce((acc, r) => acc + (counts[r] || 0), 0);
    const sig = `${donutMode}|${total}|${RARITY_ORDER.map((r) => counts[r] || 0).join(',')}`;
    if (!force && sig === lastDonutSig) return;
    lastDonutSig = sig;

    if (refs.donutNote.textContent !== note) refs.donutNote.textContent = note;

    const el = refs.donutChart;
    el.setAttribute('label', title);
    el.setAttribute('unit', unit);

    if (total <= 0) {
      el.items = [];
      refs.donutFoot.innerHTML = `<span>当前维度暂无样本数据</span><span>${donutMode === 'species' ? '钓起任意生物即可点亮' : '等待首竿起鱼喵~'}</span>`;
      return;
    }

    const items = [];
    for (const r of RARITY_ORDER) {
      const val = counts[r] || 0;
      if (val <= 0) continue;
      const meta = RARITY_META[r];
      const pct = (val / total) * 100;
      items.push({
        label: meta.label,
        value: val,
        tone: meta.color,
        sub: `${pct >= 10 ? pct.toFixed(1) : pct.toFixed(2)}%`,
        valueText: `${fmtNum(val)}${unit}`,
      });
    }
    el.items = items;

    const highCount = (counts.epic || 0) + (counts.legendary || 0) + (counts.mythic || 0);
    const highPct = (highCount / total) * 100;
    refs.donutFoot.innerHTML = `
      <span>合计 <b>${fmtNum(total)}</b>${esc(unit)}</span>
      <span>史诗及以上：<b>${fmtNum(highCount)}</b>${esc(unit)}（${highPct >= 1 ? highPct.toFixed(1) : highPct.toFixed(2)}%）</span>
    `;
  }

  function renderLuckCheck(spotProbs, force = false) {
    const total = telemetry.totalCatches || 0;
    const spot = spotProbs.spot;
    const rCounts = telemetry.rarityCounts || {};
    const vCounts = telemetry.variantCounts || {};
    const empVariantTotal = Object.entries(vCounts)
      .reduce((acc, [id, c]) => (id === 'normal' ? acc : acc + (c || 0)), 0);

    const theoCrownProb = spotProbs.crown?.totalProb || 0;
    const theoVarProb = spotProbs.variants?.anyVariantProb || 0;
    const hasAcc = (telemetry.naturalCatches || 0) > 0;
    const expCrown = hasAcc ? (telemetry.expectedCrown || 0) : total * theoCrownProb;
    const expVariant = hasAcc ? (telemetry.expectedVariant || 0) : total * theoVarProb;
    const expRarePlus = hasAcc ? (telemetry.expectedRarePlus || 0) : total * RARITY_ORDER.slice(2).reduce((a, r) => a + (spotProbs.rarityProbs[r] || 0), 0);
    const expEpicPlus = hasAcc ? (telemetry.expectedEpicPlus || 0) : total * RARITY_ORDER.slice(3).reduce((a, r) => a + (spotProbs.rarityProbs[r] || 0), 0);

    const sig = `${spot.id}|${total}|${telemetry.crownCount}|${empVariantTotal}|${expCrown.toFixed(3)}|${expVariant.toFixed(3)}|${expRarePlus.toFixed(3)}|${expEpicPlus.toFixed(3)}|${theoCrownProb.toFixed(4)}|${theoVarProb.toFixed(4)}|` +
      RARITY_ORDER.map((r) => `${rCounts[r] || 0}:${(spotProbs.rarityProbs[r] || 0).toFixed(5)}`).join(',');
    if (!force && sig === lastLuckSig) return;
    lastLuckSig = sig;

    refs.luckSub.textContent = hasAcc
      ? `累计按每竿实际钓点与加成累加期望（当前钓点：${spot.name} · 样本 ${fmtNum(total)} 竿）`
      : `当前钓点：${spot.name} · 实时对比本次会话 ${fmtNum(total)} 竿采样（理论含幸运/套装/鱼饵加成）`;

    // Weighted luck index for overall stamp
    let overallBadge = `<span class="an-stamp"><span>⏳ 样本采集中 (${total}/${MIN_LUCK_SAMPLE})</span></span>`;
    if (total >= MIN_LUCK_SAMPLE) {
      const theoEVMult = RARITY_ORDER.reduce((a, r) => a + (spotProbs.rarityProbs[r] || 0) * RARITY_META[r].mult, 0) || 1;
      const empEVMult = RARITY_ORDER.reduce((a, r) => a + ((rCounts[r] || 0) / total) * RARITY_META[r].mult, 0);
      const luckRatio = empEVMult / theoEVMult;
      if (luckRatio >= 1.35) overallBadge = `<span class="an-stamp acc"><span>👑 欧皇附体 ×${luckRatio.toFixed(2)}</span></span>`;
      else if (luckRatio >= 1.08) overallBadge = `<span class="an-stamp gold"><span>✨ 手气在线 ×${luckRatio.toFixed(2)}</span></span>`;
      else if (luckRatio >= 0.85) overallBadge = `<span class="an-stamp green"><span>⚖️ 概率平稳 ×${luckRatio.toFixed(2)}</span></span>`;
      else overallBadge = `<span class="an-stamp dark"><span>🌀 蓄力待爆 ×${luckRatio.toFixed(2)}</span></span>`;
    }

    const empRarePlus = RARITY_ORDER.slice(2).reduce((a, r) => a + (rCounts[r] || 0), 0);
    const empEpicPlus = RARITY_ORDER.slice(3).reduce((a, r) => a + (rCounts[r] || 0), 0);
    refs.luckVerdict.innerHTML = `
      <span class="rc-verdict-chip">💠 稀有+: <strong>${empRarePlus}</strong> / 期望 ${expRarePlus.toFixed(1)}</span>
      <span class="rc-verdict-chip">🌟 史诗+: <strong>${empEpicPlus}</strong> / 期望 ${expEpicPlus.toFixed(2)}</span>
      <span class="rc-verdict-chip">✨ 皇冠：<strong>${telemetry.crownCount}</strong> / 期望 ${expCrown.toFixed(2)}</span>
      <span class="rc-verdict-chip">🌈 变异：<strong>${empVariantTotal}</strong> / 期望 ${expVariant.toFixed(2)}</span>
      ${overallBadge}
    `;

    // Shared bar max across all 6 rarities so proportions stay honest & crisp
    const theoPcts = RARITY_ORDER.map((r) => (spotProbs.rarityProbs[r] || 0) * 100);
    const empPcts = RARITY_ORDER.map((r) => (total > 0 ? ((rCounts[r] || 0) / total) * 100 : 0));
    const maxPct = Math.max(10, ...theoPcts, ...empPcts);

    refs.luckList.innerHTML = RARITY_ORDER.map((r, rIdx) => {
      const meta = RARITY_META[r];
      const count = rCounts[r] || 0;
      const theoProb = spotProbs.rarityProbs[r] || 0;
      const empProb = total > 0 ? count / total : 0;
      const theoPct = theoProb * 100;
      const empPct = empProb * 100;
      const theoW = Math.min(100, (theoPct / maxPct) * 100);
      const empW = Math.min(100, (empPct / maxPct) * 100);
      const expCount = total * theoProb;
      const diffPts = empPct - theoPct;
      const ratio = theoProb > 0 ? empProb / theoProb : (empProb > 0 ? 99 : 1);

      let stampCls = 'is-wait';
      let stampTxt = `样本采集中 (${total}/${MIN_LUCK_SAMPLE})`;
      if (total >= MIN_LUCK_SAMPLE) {
        if (rIdx >= 2) {
          if (count > 0 && (ratio >= 1.35 || diffPts >= 2.5)) {
            stampCls = 'is-lucky';
            stampTxt = `欧皇 +${fmtDeltaPctPoints(diffPts)}`;
          } else if (diffPts <= -3.0 || (expCount >= 2.2 && count === 0)) {
            stampCls = 'is-low';
            stampTxt = '蓄力待爆';
          } else {
            stampCls = 'is-even';
            stampTxt = '平稳';
          }
        } else {
          if (diffPts <= -5) {
            stampCls = 'is-super';
            stampTxt = `欧气溢出 -${fmtDeltaPctPoints(diffPts)}`;
          } else if (diffPts >= 5) {
            stampCls = 'is-high-common';
            stampTxt = `偏多 +${fmtDeltaPctPoints(diffPts)}`;
          } else {
            stampCls = 'is-even';
            stampTxt = '平稳';
          }
        }
      }

      const oneIn = theoProb > 0 ? `约 1/${fmtNum(Math.round(1 / theoProb))}` : '不可掉落';
      return `
        <div class="rc-luck-row" style="--rc-c:${esc(meta.color)};">
          <div>
            <span class="rc-rarity-tag r-${r}">
              <span>
                <i class="rc-rarity-dot" style="background:${esc(meta.color)};"></i>
                ${esc(meta.label)}
              </span>
            </span>
          </div>
          <div class="rc-dual-bars" title="${esc(meta.label)}：理论 ${fmtPctPrecise(theoProb)}（${oneIn}），实测 ${fmtPctPrecise(empProb)}（${count}/${total}）">
            <div class="rc-bar-line">
              <span class="rc-bar-cap">理论</span>
              <div class="rc-thin-track is-theo">
                <div class="rc-bar-theo${theoPct > 0 ? ' is-nz' : ''}" style="width:${theoW.toFixed(2)}%;"></div>
              </div>
            </div>
            <div class="rc-bar-line">
              <span class="rc-bar-cap is-emp">实测</span>
              <div class="rc-thin-track">
                <div class="rc-bar-emp${empPct > 0 ? ' is-nz' : ''}" style="width:${empW.toFixed(2)}%;"></div>
              </div>
            </div>
          </div>
          <div class="rc-luck-nums">
            <span class="rc-num-theo">理论 ${fmtPctPrecise(theoProb)} · 期望 ${expCount.toFixed(1)}</span>
            <span class="rc-num-emp">实测 ${fmtPctPrecise(empProb)}（${fmtNum(count)} 条）</span>
          </div>
          <div class="rc-luck-stamp-cell">
            <span class="rc-luck-stamp ${stampCls}"><span>${esc(stampTxt)}</span></span>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderTopCatches(force = false) {
    const list = (telemetry.topCatches || []).slice(0, 6);
    const sig = list.map((e) => `${e.ts}:${e.species?.id}:${e.value}:${e.isCrown ? 1 : 0}:${e.variant?.id || 'normal'}`).join('|');
    if (!force && sig === lastTopSig) return;
    lastTopSig = sig;

    refs.topStamp.textContent = `${list.length} 条上榜`;

    if (!list.length) {
      refs.topList.innerHTML = `
        <div class="rc-list-empty">
          <div style="font-size:28px;">✨</div>
          <div>还没有本次会话的高光渔获喵~</div>
          <div style="font-size:11.5px;font-weight:700;">稍候挂机起竿，或回舞台摸摸 Koma 加速出货！</div>
          <button class="sk-btn sm pri" type="button" data-rc-close="1">🎣 返回舞台摸猫</button>
        </div>
      `;
      return;
    }

    refs.topList.innerHTML = list.map((e, idx) => {
      const sp = e.species;
      const rMeta = RARITY_META[sp.rarity] || RARITY_META.common;
      const prof = getFishVisualProfile(sp);
      const variant = resolveVariant(e.variant);
      const rk = rankCls(idx);
      const badges = [
        e.isCrown ? `<span class="rc-mini-badge is-crown">👑 皇冠</span>` : '',
        variant.id !== 'normal' ? `<span class="rc-mini-badge is-var">${esc(variant.badge || '✦')} ${esc(variant.label)}</span>` : '',
        e.isNewSpecies ? `<span class="rc-mini-badge is-new">🆕 新图鉴</span>` : '',
        e.perfectFlash ? `<span class="rc-mini-badge is-flash">⚡ 一闪</span>` : '',
        e.source ? `<span class="rc-mini-badge is-src">${esc(e.source)}</span>` : '',
      ].filter(Boolean).join('');

      return `
        <div class="rc-rank-card ${rk.card}">
          <div class="rc-rank-no ${rk.badge}"><span>#${idx + 1}</span></div>
          <div class="rc-fish-thumb r-${esc(sp.rarity)}">
            <img src="${esc(sp.img)}" alt="${esc(sp.name)}" loading="lazy" />
          </div>
          <div class="rc-rank-info">
            <div class="rc-rank-name-row">
              <span class="rc-rank-name" title="${esc(sp.name)}">${esc(sp.name)}</span>
              <span class="pill-tag r-${esc(sp.rarity)}" style="font-size:9.5px;padding:0 5px;">${esc(rMeta.label)}</span>
              <span class="size-badge ${esc(prof.cls)}">${esc(prof.label)}</span>
            </div>
            <div class="rc-rank-meta">
              <span>⚖️ ${esc(fmtWeight(e.weight || 0))}</span>
              <span>🕒 ${esc(fmtTime(e.ts))}</span>
              ${badges}
            </div>
          </div>
          <div class="rc-rank-val">
            <span class="rc-coin-big">🪙 ${fmtNum(e.value || 0)}</span>
            ${e.crystals > 0 ? `<span class="rc-rank-sub-val">+${fmtNum(e.crystals)} 结晶</span>` : `<span class="rc-rank-sub-val">第 ${idx + 1} 名</span>`}
          </div>
        </div>
      `;
    }).join('');
  }

  function renderHeaviest(life, force = false) {
    const list = life.heaviestRecords || [];
    const sig = list.map((e) => `${e.fish?.id}:${(e.weight || 0).toFixed(2)}:${e.rec?.crown ? 1 : 0}:${e.rec?.count || 0}`).join('|');
    if (!force && sig === lastHeavySig) return;
    lastHeavySig = sig;

    refs.heavyStamp.textContent = `${list.length} 项纪录`;

    if (!list.length) {
      refs.heavyList.innerHTML = `
        <div class="rc-list-empty">
          <div style="font-size:28px;">⚖️</div>
          <div>历史巨物重量纪录榜还是空的！</div>
          <div style="font-size:11.5px;font-weight:700;">快去钓起你的第一尾大鱼，刷新图鉴最重传说吧~</div>
        </div>
      `;
      return;
    }

    refs.heavyList.innerHTML = list.map((e, idx) => {
      const sp = e.fish;
      const rec = e.rec || {};
      const rMeta = RARITY_META[sp.rarity] || RARITY_META.common;
      const prof = getFishVisualProfile(sp);
      const rk = rankCls(idx);
      const varCount = Object.keys(rec.variants || {}).length;

      return `
        <div class="rc-rank-card ${rk.card}">
          <div class="rc-rank-no ${rk.badge}"><span>#${idx + 1}</span></div>
          <div class="rc-fish-thumb r-${esc(sp.rarity)}">
            <img src="${esc(sp.img)}" alt="${esc(sp.name)}" loading="lazy" />
          </div>
          <div class="rc-rank-info">
            <div class="rc-rank-name-row">
              <span class="rc-rank-name" title="${esc(sp.name)}">${esc(sp.name)}</span>
              <span class="pill-tag r-${esc(sp.rarity)}" style="font-size:9.5px;padding:0 5px;">${esc(rMeta.label)}</span>
              <span class="size-badge ${esc(prof.cls)}">${esc(prof.label)}</span>
              ${rec.crown ? `<span class="rc-mini-badge is-crown">👑 皇冠</span>` : ''}
            </div>
            <div class="rc-rank-meta">
              <span>累计 <b>${fmtNum(rec.count || 0)}</b> 条</span>
              ${varCount > 0 ? `<span class="rc-mini-badge is-var">变异 ${varCount} 种</span>` : ''}
            </div>
          </div>
          <div class="rc-rank-val">
            <span class="rc-weight-big">${esc(fmtWeight(e.weight || 0))}</span>
            <span class="rc-rank-sub-val">${prof.sizeTier === 'titan' ? '泰坦级巨物!' : prof.sizeTier === 'colossal' ? '巨兽纪录' : '最高重量'}</span>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderLedger(life, force = false) {
    const cards = [
      { ico: '⏱️', lbl: '累计游玩时长', val: fmtDuration(life.totalPlaySec), sub: '全存档挂机与互动总计' },
      { ico: '🎁', lbl: '累计开箱总数', val: fmtNum(life.totalChestsOpened), sub: '已开启的全部阶位宝箱' },
      { ico: '🐾', lbl: '累计摸头次数', val: fmtNum(life.totalPats), sub: 'Koma 亲密度互动记录' },
      { ico: '🔥', lbl: '累计引爆 FEVER', val: fmtNum(life.totalFevers), sub: '狂热时间爆肝次数' },
      {
        ico: '🗺️', lbl: '已解锁钓点',
        val: `${life.unlockedSpots} / ${life.totalSpots}`,
        pct: life.totalSpots ? (life.unlockedSpots / life.totalSpots) * 100 : 0,
        tone: 'cyan',
      },
      {
        ico: '🧚', lbl: '已孵化精灵',
        val: `${life.ownedSpirits} / ${life.totalSpirits}`,
        pct: life.totalSpirits ? (life.ownedSpirits / life.totalSpirits) * 100 : 0,
        tone: 'green',
      },
      {
        ico: '📖', lbl: '图鉴发现物种',
        val: `${life.uniqueSpecies} / ${life.totalSpecies}`,
        pct: life.totalSpecies ? (life.uniqueSpecies / life.totalSpecies) * 100 : 0,
        tone: 'pri',
      },
      { ico: '👑', lbl: '皇冠巨物图鉴', val: `${life.crownSpecies} 冠`, sub: `占已发现 ${life.uniqueSpecies ? Math.round((life.crownSpecies / life.uniqueSpecies) * 100) : 0}%` },
      { ico: '🌈', lbl: '已解锁变异', val: `${life.variantTotal} 种`, sub: '闪光/故障/畸变/原画累计' },
      { ico: '⚔️', lbl: '拥有装备件数', val: `${fmtNum(life.ownedGearCount)} 件`, sub: '含身上穿戴与背包库存' },
      { ico: '📦', lbl: '当前库存宝箱', val: `${fmtNum(life.totalChestsOwned)} 个`, sub: '待开启的各阶秘匣' },
      { ico: '✨', lbl: '图鉴永久加成', val: `×${life.codexValueBonus.toFixed(2)}`, sub: '对全部钓获永久生效' },
    ];

    const sig = cards.map((c) => `${c.val}|${c.sub || ''}|${c.pct !== undefined ? c.pct.toFixed(1) : ''}`).join('||');
    if (!force && sig === lastLedgerSig) return;
    lastLedgerSig = sig;

    refs.ledgerGrid.innerHTML = cards.map((c) => `
      <div class="rc-ledger-cell">
        <div class="rc-ledger-top">
          <span class="rc-ledger-lbl">${esc(c.lbl)}</span>
          <span class="rc-ledger-ico" aria-hidden="true">${c.ico}</span>
        </div>
        <div class="rc-ledger-val">${esc(c.val)}</div>
        ${c.pct !== undefined
          ? `<div class="an-bar-track rc-ledger-bar"><div class="an-bar-fill ${c.tone || 'pri'}" style="width:${Math.min(100, Math.max(0, c.pct)).toFixed(1)}%;"></div></div>`
          : `<div class="rc-ledger-sub">${esc(c.sub || '')}</div>`
        }
      </div>
    `).join('');
  }

  function matchesFeedFilter(ev) {
    if (feedFilter === 'all') return true;
    if (feedFilter === 'highlight') {
      if (ev.kind === 'highlight' || ev.kind === 'egg') return true;
      if (ev.kind === 'catch') {
        const vid = resolveVariant(ev.variant).id;
        return !!(ev.isCrown || ev.isNewSpecies || vid !== 'normal' || ['epic', 'legendary', 'mythic'].includes(ev.rarity));
      }
      return false;
    }
    if (feedFilter === 'loot') {
      return ev.kind === 'chest' || ev.kind === 'egg';
    }
    return true;
  }

  function renderFeed(force = false) {
    const allEvents = telemetry.events || [];
    const filtered = allEvents.filter(matchesFeedFilter).slice(0, MAX_FEED_ROWS);
    const totalMatches = feedFilter === 'all' ? allEvents.length : allEvents.filter(matchesFeedFilter).length;

    const sig = `${feedFilter}|${allEvents.length}|${totalMatches}|` +
      filtered.map((ev) => `${ev.kind}:${ev.ts}:${ev.species?.id || ev.chestId || ''}:${ev.value || ev.count || 0}`).join('|');
    if (!force && sig === lastFeedSig) return;
    lastFeedSig = sig;

    refs.feedCount.textContent = feedFilter === 'all'
      ? `显示 ${filtered.length} / ${allEvents.length} 条`
      : `筛选 ${filtered.length} / ${allEvents.length} 条`;

    if (!filtered.length) {
      const msg = allEvents.length === 0
        ? '流水日志暂无记录，起竿钓起第一尾鱼或掉落宝箱后会实时出现在这里喵~'
        : '当前筛选条件下还没有符合的记录，试试切换到「全部」或继续挂机！';
      refs.feedBody.innerHTML = `<tr class="rc-feed-empty-row"><td colspan="4">${esc(msg)}</td></tr>`;
      return;
    }

    refs.feedBody.innerHTML = filtered.map((ev) => {
      const timeStr = fmtTime(ev.ts);

      if (ev.kind === 'chest') {
        const cDef = CHEST_MAP[ev.chestId];
        const cName = cDef?.name || '神秘宝箱';
        const srcHtml = ev.source ? `<span class="rc-mini-badge is-src">${esc(ev.source)}</span>` : '';
        return `
          <tr>
            <td class="rc-feed-time">${esc(timeStr)}</td>
            <td>
              <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
                <span class="rc-kind-pill is-chest">📦 宝箱</span>
                ${srcHtml}
              </div>
            </td>
            <td>
              <div class="rc-feed-content">
                ${cDef?.closedImg ? `<img class="rc-feed-thumb" src="${esc(cDef.closedImg)}" alt="${esc(cName)}" loading="lazy" />` : ''}
                <span class="rc-feed-name">${esc(cName)}</span>
                <span class="rc-mini-badge is-crown">×${fmtNum(ev.count || 1)}</span>
              </div>
            </td>
            <td class="num">
              <span class="rc-feed-val">🎁 ×${fmtNum(ev.count || 1)}</span>
            </td>
          </tr>
        `;
      }

      const sp = ev.species;
      const rKey = ev.rarity || sp?.rarity || 'common';
      const rMeta = RARITY_META[rKey] || RARITY_META.common;
      const variant = resolveVariant(ev.variant);
      const isEgg = ev.kind === 'egg';
      const isHi = ev.kind === 'highlight';

      const kindPill = isEgg
        ? `<span class="rc-kind-pill is-egg">🥚 精灵蛋</span>`
        : isHi
          ? `<span class="rc-kind-pill is-highlight">✨ 高光</span>`
          : `<span class="rc-kind-pill is-catch">🎣 垂钓</span>`;

      const srcHtml = ev.source ? `<span class="rc-mini-badge is-src">${esc(ev.source)}</span>` : '';
      const badges = [
        `<span class="pill-tag r-${esc(rKey)}" style="font-size:9.5px;padding:0 5px;">${esc(rMeta.label)}</span>`,
        ev.isCrown ? `<span class="rc-mini-badge is-crown">👑</span>` : '',
        variant.id !== 'normal' ? `<span class="rc-mini-badge is-var">${esc(variant.badge || '✦')}${esc(variant.label)}</span>` : '',
        ev.isNewSpecies ? `<span class="rc-mini-badge is-new">🆕 新</span>` : '',
        ev.perfectFlash ? `<span class="rc-mini-badge is-flash">⚡一闪</span>` : '',
        isEgg ? `<span class="rc-mini-badge is-egg">🥚 +1</span>` : '',
      ].filter(Boolean).join('');

      return `
        <tr>
          <td class="rc-feed-time">${esc(timeStr)}</td>
          <td>
            <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
              ${kindPill}
              ${srcHtml}
            </div>
          </td>
          <td>
            <div class="rc-feed-content">
              ${sp?.img ? `<img class="rc-feed-thumb r-${esc(rKey)}" src="${esc(sp.img)}" alt="${esc(sp.name || '')}" loading="lazy" />` : ''}
              <span class="rc-feed-name">${esc(sp?.name || '未知钓物')}</span>
              ${badges}
            </div>
          </td>
          <td class="num">
            <span class="rc-feed-val">🪙 +${fmtNum(ev.value || 0)}</span>
            ${ev.crystals > 0 ? `<span class="rc-feed-cry">💎 +${fmtNum(ev.crystals)}</span>` : ''}
          </td>
        </tr>
      `;
    }).join('');
  }

  function update(force = false) {
    if (!root || !refs) return;
    const state = store.state;
    const stats = store.stats;
    const runtime = store.runtime;

    const life = computeLifetimeSummary(state, stats);
    const spotProbs = computeSpotProbabilities(state.currentSpotId, state, stats, runtime);

    renderKPIs(life, spotProbs);
    renderLineChart(force);
    renderDonutChart(life, force);
    renderLuckCheck(spotProbs, force);
    renderTopCatches(force);
    renderHeaviest(life, force);
    renderLedger(life, force);
    renderFeed(force);
  }

  return {
    mount(container) {
      root = container;
      buildSkeleton();
      syncPillStates();
      bindEvents();
      lastLineSig = '';
      lastLineVisible = false;
      lastLineAt = 0;
      lastDonutSig = '';
      lastLuckSig = '';
      lastTopSig = '';
      lastHeavySig = '';
      lastLedgerSig = '';
      lastFeedSig = '';
      update(true);
    },
    update() {
      update(false);
    },
    replay() {
      if (!refs) return;
      replayTimers.forEach((id) => clearTimeout(id));
      replayTimers = [];
      Object.values(refs.stats).forEach((el, idx) => {
        const tid = setTimeout(() => {
          if (el?.isConnected) el.hit?.(idx % 3 === 0 ? 'big' : 'normal');
        }, idx * 45);
        replayTimers.push(tid);
      });
      if (!refs.lineChart.hidden) refs.lineChart.replay?.();
      refs.donutChart.replay?.();
    },
    applyOptions(nextOpts = {}) {
      let changed = false;
      if (nextOpts.trendMode && nextOpts.trendMode !== trendMode) {
        trendMode = nextOpts.trendMode;
        changed = true;
      }
      if (nextOpts.donutMode && nextOpts.donutMode !== donutMode) {
        donutMode = nextOpts.donutMode;
        changed = true;
      }
      if (nextOpts.feedFilter && nextOpts.feedFilter !== feedFilter) {
        feedFilter = nextOpts.feedFilter;
        changed = true;
      }
      if (changed && root) {
        syncPillStates();
        update(true);
      }
    },
    destroy() {
      replayTimers.forEach((id) => clearTimeout(id));
      replayTimers = [];
      ac?.abort();
      ac = null;
      root = null;
      refs = null;
    },
  };
}
