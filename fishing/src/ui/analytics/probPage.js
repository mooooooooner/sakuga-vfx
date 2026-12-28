// Page 2: Drop Probability Lab & Non-Destructive What-If Simulator (爆率与概率实验室)
// Zero mutations to store.state or store.runtime — all simulation runs on cloned snapshots.

import {
  computeSimulatedStats,
  computeSpotProbabilities,
  computeChestProbabilities,
  computeEggProbabilities,
} from '../../core/analytics.js';
import {
  SPOTS, SPOT_MAP, CHESTS, CHEST_MAP, RARITY_ORDER, RARITY_META,
} from '../../data/spots.js';
import { SET_MAP, GEAR_SLOT_MAP, gearAssetPath, setEmblemPath } from '../../data/sets.js';
import { getFishVisualProfile } from '../../data/visualProfiles.js';
import { fmtNum, fmtWeight, esc } from '../../core/format.js';
import { sfxAudio } from '../../core/audio.js';

const SIM_TOGGLES = [
  { key: 'fever',          icon: '🔥', label: 'FEVER' },
  { key: 'unlockVariants', icon: '👁️', label: '异色观测者' },
  { key: 'baitGiant',      icon: '🪱', label: '巨物王饵' },
  { key: 'baitChest',      icon: '🧲', label: '寻宝磁饵' },
  { key: 'baitMutant',     icon: '✨', label: '星界异变饵' },
  { key: 'radarBuff',      icon: '📡', label: '声呐雷达' },
  { key: 'quantumScan',    icon: '🔮', label: '量子扫描' },
  { key: 'frenzy',         icon: '💎', label: '宝箱狂潮' },
];

const SORT_OPTIONS = [
  { id: 'default',   label: '默认稀有度' },
  { id: 'prob_desc', label: '概率高→低' },
  { id: 'ev_desc',   label: '期望收益/竿' },
  { id: 'val_desc',  label: '单条均价' },
  { id: 'miss_first', label: '未解锁优先' },
];

const DEFAULT_SIM = {
  mode: 'live',
  fever: false,
  unlockVariants: false,
  baitGiant: false,
  baitChest: false,
  baitMutant: false,
  radarBuff: false,
  quantumScan: false,
  frenzy: false,
};

function fmtProb(p) {
  if (!Number.isFinite(p) || p <= 0) return '0%';
  const pct = p * 100;
  if (p >= 0.1) return pct.toFixed(2) + '%';
  if (p >= 0.01) return pct.toFixed(2) + '%';
  if (p >= 0.001) return pct.toFixed(3) + '%';
  return pct.toFixed(4) + '%';
}

function fmtOneIn(n) {
  if (!Number.isFinite(n) || n <= 0) return '—';
  return n < 10 ? `1/${n.toFixed(1)}` : `1/${fmtNum(Math.round(n))}`;
}

function fmtUplift(bareP, effP) {
  if (bareP <= 0 && effP > 0) return { text: 'NEW', cls: 'big' };
  if (bareP <= 0 && effP <= 0) return { text: '0%', cls: 'flat' };
  const ratio = effP / bareP;
  const pctDiff = (ratio - 1) * 100;
  if (Math.abs(pctDiff) < 0.4) return { text: '持平', cls: 'flat' };
  if (ratio >= 1.8) return { text: `×${ratio >= 10 ? ratio.toFixed(1) : ratio.toFixed(2)}`, cls: 'big' };
  if (pctDiff > 0) return { text: `+${Math.round(pctDiff)}%`, cls: 'up' };
  return { text: `↓${pctDiff.toFixed(pctDiff < -10 ? 0 : 1)}%`, cls: 'down' };
}

function fmtDeltaPp(delta) {
  const pp = delta * 100;
  if (Math.abs(pp) < 0.005) return '—';
  const sign = pp > 0 ? '+' : '';
  return `${sign}${Math.abs(pp) >= 1 ? pp.toFixed(2) : pp.toFixed(3)}%`;
}

function replayChartEl(el) {
  if (!el) return;
  if (typeof el.replay === 'function') {
    el.replay();
  } else if (typeof el.rebuild === 'function') {
    el.rebuild(true);
  }
}

export function createProbPage({ store, loop, telemetry, ui, hub, opts = {} }) {
  let root = null;
  let hostEl = null;
  let destroyed = false;

  let selectedSpotId = opts.spotId && SPOT_MAP[opts.spotId]
    ? opts.spotId
    : (store.state.currentSpotId || 'spot1');
  let selectedChestId = opts.chestId && CHEST_MAP[opts.chestId]
    ? opts.chestId
    : (SPOT_MAP[selectedSpotId]?.chestId || 'chest_1');

  let sim = { ...DEFAULT_SIM };
  let rarityFilter = 'all';
  let sortMode = 'default';

  let lastProbSig = '';
  let lastChestSetSig = '';
  let lastChestChartSig = '';
  let lastEggSig = '';
  let lastSpotProb = null;
  let lastBareSpotProb = null;
  let lastChestProb = null;
  let lastEggProb = null;
  let lastSimRes = null;
  let bindAC = null;

  // Cached DOM refs
  const refs = {};

  function hasSimOverrides() {
    return sim.mode !== 'live' || SIM_TOGGLES.some((t) => sim[t.key]);
  }

  function getRealProbSignature() {
    const st = store.state;
    const rt = store.runtime;
    const s = store.stats || computeSimulatedStats(st, rt, { mode: 'live' }).stats;
    return [
      selectedSpotId,
      selectedChestId,
      st.currentSpotId || '',
      JSON.stringify(sim),
      (st.unlockedSpots || []).join(','),
      (st.activeBaits || []).join(','),
      (st.counters?.catchesSinceEgg || 0) >= 6500 ? 'pity1' : 'pity0',
      s.luckAdd?.toFixed(4),
      s.valueMult?.toFixed(4),
      s.crownAdd?.toFixed(4),
      s.crownValueAdd?.toFixed(4),
      s.forcedCrownChance?.toFixed(4),
      s.variantMult?.toFixed(4),
      s.unlockAllVariants ? 1 : 0,
      s.sakugaVariantChance?.toFixed(4),
      s.eldritchMutateChance?.toFixed(4),
      s.chestRateMult?.toFixed(4),
      s.chestUpgradeChance?.toFixed(4),
      s.chestDoubleLoot ? 1 : 0,
      s.eggRateMult?.toFixed(4),
      s.leapChance?.toFixed(4),
      s.upgradeChance?.toFixed(4),
      s.crystalMult?.toFixed(4),
      s.effectiveSpeed?.toFixed(3),
      s.visualTags?.has('thunderstorm') ? 1 : 0,
      rt.feverActive ? 1 : 0,
      (rt.radarBuffCasts || 0) > 0 ? 1 : 0,
      (rt.quantumScanCasts || 0) > 0 ? 1 : 0,
      rt.frenzyActive ? 1 : 0,
    ].join('|');
  }

  function getChestSetSignature() {
    const st = store.state;
    const chest = CHEST_MAP[selectedChestId] || CHESTS[0];
    const parts = chest.sets.map((sid) => {
      const owned = new Set();
      for (const it of st.inventory || []) if (it.setId === sid) owned.add(it.slot);
      for (const it of Object.values(st.equipped || {})) if (it && it.setId === sid) owned.add(it.slot);
      return `${sid}:${[...owned].sort().join('.')}`;
    });
    return `${selectedChestId}|${parts.join(';')}`;
  }

  function getEggSignature() {
    const st = store.state;
    const spSig = Object.entries(st.spirits || {})
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([id, v]) => `${id}:${v.stars || 0}`)
      .join(',');
    return `${(st.unlockedSpots || []).join(',')}|${spSig}`;
  }

  function buildMarkup() {
    return `
      <div class="pb-root">
        <!-- 1. Interactive Control & What-If Simulator Bar -->
        <section class="an-panel halftone pb-ctrl-panel">
          <div class="pb-ctrl-top">
            <h2 class="an-panel-title">爆率与概率实验室 · What-If 模拟</h2>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <span class="pb-sim-banner" data-ref="simBanner" hidden></span>
              <span class="an-sub-note">非破坏性演算 · 绝不修改存档</span>
            </div>
          </div>

          <div class="pb-spot-strip" data-ref="spotStrip">
            ${SPOTS.map((sp) => `
              <button type="button" class="pb-spot-btn" data-spot-btn="${sp.id}" style="--spot-acc:${esc(sp.theme.accent)}">
                <span class="pb-spot-btn-top">
                  <span class="pb-spot-idx">${sp.index}. 钓域</span>
                  <span data-spot-badge="${sp.id}"></span>
                </span>
                <span class="pb-spot-name">${esc(sp.name)}</span>
              </button>
            `).join('')}
          </div>

          <div class="pb-sim-row">
            <div class="pb-mode-seg" role="group" aria-label="模拟基准模式">
              <button type="button" class="pb-mode-btn is-active" data-mode="live">当前实装</button>
              <button type="button" class="pb-mode-btn" data-mode="bare">基础裸装(零幸运)</button>
            </div>

            <div class="pb-chip-group">
              ${SIM_TOGGLES.map((t) => `
                <button type="button" class="pb-sim-chip" data-sim="${t.key}">
                  <span>${t.icon}</span><span>${esc(t.label)}</span>
                </button>
              `).join('')}
            </div>

            <button type="button" class="sk-btn xs pb-sim-reset" data-ref="btnReset">↩ 重置为真实状态</button>
          </div>

          <div class="pb-param-strip" data-ref="paramStrip"></div>
        </section>

        <!-- 2. Top Probability Trio -->
        <div class="an-grid-12">
          <!-- Left: Rarity Donut + Exact Chip Strip -->
          <section class="an-panel ink-shadow an-col-5 pb-donut-panel">
            <div class="an-panel-head">
              <h3 class="an-panel-title">鱼类稀有度概率分布</h3>
              <span class="an-stamp pri"><span data-ref="donutSpotStamp">静谧苇塘</span></span>
            </div>
            <div class="pb-donut-wrap">
              <sakuga-donut-chart
                data-ref="rarityDonut"
                size="md"
                legend="bottom"
                label="稀有度分布"
                unit="%"
                center-value="100%"
              ></sakuga-donut-chart>
              <div class="pb-exact-chips" data-ref="exactRarityChips"></div>
            </div>
            <div class="an-sub-note" style="text-align:center">点击圆环扇区或下方筹码可联动筛选 10 种鱼类表</div>
          </section>

          <!-- Middle: Bare vs Effective Comparison Bars -->
          <section class="an-panel an-col-4">
            <div class="an-panel-head">
              <h3 class="an-panel-title">幸运/套装加成对比</h3>
              <span class="an-stamp gold"><span>当前 vs 裸装</span></span>
            </div>
            <div class="an-sub-note">行内等比放大对比 · 避免神话低概率被视觉压扁</div>
            <div class="pb-cmp-list" data-ref="cmpList"></div>
            <div class="pb-cmp-notes" data-ref="cmpNotes"></div>
          </section>

          <!-- Right: 4 Compact Special Drop KPI Cards -->
          <div class="pb-col-3">
            <div class="pb-kpi-stack">
              <div class="pb-kpi-card">
                <sakuga-stat data-ref="kpiChest" label="📦 单竿宝箱掉率" value="0.00%" sub="约 — 竿" tone="amber"></sakuga-stat>
              </div>

              <div class="pb-kpi-card">
                <sakuga-stat data-ref="kpiEgg" label="🥚 单竿精灵蛋" value="0.000%" sub="约 — 竿" tone="green"></sakuga-stat>
                <div class="pb-kpi-dock">
                  <div class="pb-kpi-dock-row">
                    <span>软保底进度</span>
                    <strong data-ref="eggPityText">0 / 6,500</strong>
                  </div>
                  <div class="pb-mini-bar">
                    <div class="pb-mini-fill green" data-ref="eggPityFill" style="width:0%"></div>
                  </div>
                </div>
              </div>

              <div class="pb-kpi-card">
                <sakuga-stat data-ref="kpiCrystal" label="🔮 深渊结晶期望" value="0.000 /竿" sub="史诗1/传说3/神话8 × mult" tone="purple"></sakuga-stat>
              </div>

              <div class="pb-kpi-card">
                <sakuga-stat data-ref="kpiCrown" label="👑 皇冠巨物率" value="0.00%" sub="自然 — · 强制 —" tone="acc"></sakuga-stat>
                <div class="pb-kpi-dock">
                  <div class="pb-kpi-dock-row">
                    <span>自然 vs 强制</span>
                    <strong data-ref="crownSplitText">0% / 0%</strong>
                  </div>
                  <div class="pb-mini-bar">
                    <div class="pb-mini-fill amber" data-ref="crownNatFill" style="width:0%"></div>
                    <div class="pb-mini-fill acc" data-ref="crownFrcFill" style="width:0%"></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 3. Full 10-Species Exact Probability Table -->
        <section class="an-panel">
          <div class="an-panel-head">
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
              <h3 class="an-panel-title">全物种精确爆率与收益期望</h3>
              <span class="an-stamp dark"><span data-ref="evSpotStamp">期望 —/竿</span></span>
            </div>
            <span class="an-sub-note">点击任意行查看裸装→模拟概率、重量/形态价区间与结晶掉落</span>
          </div>

          <div class="pb-table-tools">
            <div class="pb-filter-chips" data-ref="rarityFilters">
              <button type="button" class="pb-fchip is-active" data-rfilter="all">全部 (10)</button>
              ${RARITY_ORDER.map((r) => `
                <button type="button" class="pb-fchip" data-rfilter="${r}" style="--f-col:${RARITY_META[r].color}">
                  ${esc(RARITY_META[r].label)}
                </button>
              `).join('')}
            </div>

            <label class="pb-sort-box">
              <span>排序</span>
              <select class="pb-sort-select" data-ref="sortSelect">
                ${SORT_OPTIONS.map((o) => `<option value="${o.id}">${esc(o.label)}</option>`).join('')}
              </select>
            </label>
          </div>

          <div class="an-table-wrap">
            <table class="an-table pb-fish-table">
              <thead>
                <tr>
                  <th>奇物</th>
                  <th class="ctr">稀有度</th>
                  <th class="num">单竿概率</th>
                  <th class="num">平均需竿</th>
                  <th class="num">均价 (🪙)</th>
                  <th class="num">收益期望/竿</th>
                  <th class="num">实获 vs 理论</th>
                </tr>
              </thead>
              <tbody data-ref="fishTbody"></tbody>
            </table>
          </div>
        </section>

        <!-- 4. Chest Equipment Drop Simulator -->
        <section class="an-panel gold-tint" data-ref="chestSection">
          <div class="an-panel-head">
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
              <h3 class="an-panel-title">宝箱装备爆率模拟器</h3>
              <span class="an-stamp gold"><span data-ref="chestTitleStamp">青竹木箱</span></span>
            </div>
            <div class="pb-chest-mods" data-ref="chestMods"></div>
          </div>

          <div class="pb-chest-selector" data-ref="chestSelector">
            ${CHESTS.map((c) => `
              <button type="button" class="pb-chest-btn" data-chest-btn="${c.id}" style="--c-col:${esc(c.color)}">
                <span class="pb-match-dot" data-chest-match="${c.id}" hidden>匹配钓点</span>
                <img src="${esc(c.closedImg)}" alt="${esc(c.name)}" onerror="this.classList.add('pb-img-miss')">
                <span class="pb-chest-btn-info">
                  <span class="pb-chest-btn-name">${esc(c.name)}</span>
                  <span class="pb-chest-btn-sub">
                    <span>T${c.tier}</span>
                    <span data-chest-owned="${c.id}">×0</span>
                  </span>
                </span>
              </button>
            `).join('')}
          </div>

          <div class="an-grid-12">
            <div class="an-col-6">
              <div class="pb-chest-chart-box">
                <sakuga-chart data-ref="chestChart" mode="vertical" tone="pri" unit="%"></sakuga-chart>
              </div>
            </div>
            <div class="an-col-6">
              <div class="an-table-wrap">
                <table class="an-table">
                  <thead>
                    <tr>
                      <th>稀有度</th>
                      <th class="num">基础权重率</th>
                      <th class="num">当前生效率</th>
                      <th class="num">净变动</th>
                      <th class="num">约需箱数</th>
                    </tr>
                  </thead>
                  <tbody data-ref="chestTbody"></tbody>
                </table>
              </div>
            </div>
          </div>

          <div class="an-panel-head" style="margin-top:2px">
            <span style="font-size:13px;font-weight:900">防 6 缺 1 部位概率矩阵（未拥有部位权重 ×1.35）</span>
            <span class="an-sub-note">每次开箱等概率从该宝箱 2 套装备中抽取 1 套</span>
          </div>
          <div class="pb-sets-matrix" data-ref="setsMatrix"></div>
        </section>

        <!-- 5. Variant Odds & Spirit Egg Hatch Lab -->
        <div class="an-grid-2">
          <!-- Variant Card -->
          <section class="an-panel pink-tint">
            <div class="an-panel-head">
              <h3 class="an-panel-title">异色变异形态概率</h3>
              <div style="display:flex;gap:5px;flex-wrap:wrap">
                <span class="an-stamp acc"><span data-ref="varTotalStamp">总率 —</span></span>
                <span class="an-stamp gold"><span data-ref="varMultStamp">期望 ×1.00</span></span>
              </div>
            </div>
            <div class="an-sub-note" data-ref="varSubNote">点亮天赋【异色观测者】可解锁赛博故障 / 深渊畸变 / 原画线稿</div>
            <div class="pb-variant-list" data-ref="variantList"></div>
          </section>

          <!-- Spirit Egg Card -->
          <section class="an-panel halftone">
            <div class="an-panel-head">
              <h3 class="an-panel-title">神秘精灵蛋孵化概率</h3>
              <span class="an-stamp green"><span data-ref="eggOwnedStamp">0/8 已收</span></span>
            </div>
            <div class="pb-egg-layout">
              <div class="pb-egg-donut-box">
                <sakuga-donut-chart
                  data-ref="eggDonut"
                  size="sm"
                  legend="bottom"
                  label="精灵稀有度"
                  unit="%"
                  center-value="8 精灵"
                ></sakuga-donut-chart>
                <div class="pb-egg-boosts" data-ref="eggBoosts"></div>
              </div>
              <div class="pb-spirit-list" data-ref="spiritList"></div>
            </div>
          </section>
        </div>
      </div>
    `;
  }

  function cacheRefs() {
    root.querySelectorAll('[data-ref]').forEach((el) => {
      refs[el.dataset.ref] = el;
    });
  }

  function bindEvents() {
    bindAC?.abort();
    bindAC = new AbortController();
    const { signal } = bindAC;

    // Spot selector
    root.querySelectorAll('[data-spot-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.spotBtn;
        if (!SPOT_MAP[sid] || sid === selectedSpotId) return;
        sfxAudio.uiClick();
        selectedSpotId = sid;
        selectedChestId = SPOT_MAP[sid].chestId;
        renderProbabilities(true);
      }, { signal });
    });

    // Mode switch
    root.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.mode;
        if (sim.mode === mode) return;
        sfxAudio.uiClick();
        sim = { ...sim, mode };
        renderProbabilities(true);
        popKpis();
      }, { signal });
    });

    // Sim toggle chips
    root.querySelectorAll('[data-sim]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.sim;
        sfxAudio.uiClick();
        sim = { ...sim, [key]: !sim[key] };
        renderProbabilities(true);
        popKpis();
      }, { signal });
    });

    // Reset button
    refs.btnReset?.addEventListener('click', () => {
      sfxAudio.uiClick();
      sim = { ...DEFAULT_SIM };
      selectedSpotId = store.state.currentSpotId || 'spot1';
      selectedChestId = SPOT_MAP[selectedSpotId]?.chestId || 'chest_1';
      rarityFilter = 'all';
      sortMode = 'default';
      if (refs.sortSelect) refs.sortSelect.value = 'default';
      renderProbabilities(true);
      popKpis();
    }, { signal });

    // Donut slice click cross-filter
    refs.rarityDonut?.addEventListener('select', (e) => {
      const idx = e?.detail?.index;
      if (idx == null || idx < 0) {
        rarityFilter = 'all';
      } else {
        const key = e?.detail?.item?._rarityKey || RARITY_ORDER[idx];
        rarityFilter = rarityFilter === key ? 'all' : (key || 'all');
      }
      renderRarityFilterState();
      renderFishTable();
    }, { signal });

    // Exact rarity chips click cross-filter
    refs.exactRarityChips?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-rchip]');
      if (!btn) return;
      sfxAudio.uiClick();
      const r = btn.dataset.rchip;
      rarityFilter = rarityFilter === r ? 'all' : r;
      renderRarityFilterState();
      renderFishTable();
    }, { signal });

    // Comparison bar click cross-filter
    refs.cmpList?.addEventListener('click', (e) => {
      const row = e.target.closest('[data-cmpr]');
      if (!row) return;
      sfxAudio.uiClick();
      const r = row.dataset.cmpr;
      rarityFilter = rarityFilter === r ? 'all' : r;
      renderRarityFilterState();
      renderFishTable();
    }, { signal });

    // Table rarity filter chips
    refs.rarityFilters?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-rfilter]');
      if (!btn) return;
      sfxAudio.uiClick();
      rarityFilter = btn.dataset.rfilter;
      renderRarityFilterState();
      renderFishTable();
    }, { signal });

    // Table sort select
    refs.sortSelect?.addEventListener('change', () => {
      sfxAudio.uiClick();
      sortMode = refs.sortSelect.value || 'default';
      renderFishTable();
    }, { signal });

    // Table row click -> Detail modal
    refs.fishTbody?.addEventListener('click', (e) => {
      const tr = e.target.closest('[data-fish-id]');
      if (!tr || !lastSpotProb) return;
      sfxAudio.uiClick();
      openFishDetailModal(tr.dataset.fishId);
    }, { signal });

    // Chest selector
    root.querySelectorAll('[data-chest-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = btn.dataset.chestBtn;
        if (!CHEST_MAP[cid] || cid === selectedChestId) return;
        sfxAudio.uiClick();
        selectedChestId = cid;
        renderChestSection(true);
      }, { signal });
    });
  }

  function popKpis() {
    [refs.kpiChest, refs.kpiEgg, refs.kpiCrystal, refs.kpiCrown].forEach((el) => {
      if (el && typeof el.hit === 'function') {
        try { el.hit('normal'); } catch {}
      }
    });
  }

  function renderControlsState() {
    const st = store.state;
    const unlockedSet = new Set(st.unlockedSpots || ['spot1']);

    root.querySelectorAll('[data-spot-btn]').forEach((btn) => {
      const sid = btn.dataset.spotBtn;
      const isActive = sid === selectedSpotId;
      const isCurrent = sid === st.currentSpotId;
      const isLocked = !unlockedSet.has(sid);
      btn.classList.toggle('is-active', isActive);
      btn.classList.toggle('is-locked', isLocked);
      const badgeEl = btn.querySelector(`[data-spot-badge="${sid}"]`);
      if (badgeEl) {
        if (isCurrent) {
          badgeEl.innerHTML = `<span class="pb-cur-dot">当前</span>`;
        } else if (isLocked) {
          badgeEl.innerHTML = `<span class="pb-lock-tag">🔒 预览</span>`;
        } else {
          badgeEl.innerHTML = '';
        }
      }
    });

    root.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.mode === sim.mode);
    });
    root.querySelectorAll('[data-sim]').forEach((btn) => {
      btn.classList.toggle('is-on', !!sim[btn.dataset.sim]);
    });

    if (refs.simBanner && lastSimRes) {
      if (lastSimRes.isSimulated) {
        refs.simBanner.hidden = false;
        refs.simBanner.classList.toggle('is-bare', sim.mode === 'bare');
        refs.simBanner.textContent = `🧪 模拟中：${lastSimRes.activeLabels.join(' · ')}`;
      } else {
        refs.simBanner.hidden = true;
      }
    }
  }

  function renderParamStrip() {
    if (!refs.paramStrip || !lastSimRes || !lastSpotProb || !lastBareSpotProb) return;
    const s = lastSimRes.stats;
    const sp = lastSpotProb;
    const bp = lastBareSpotProb;

    const luckPct = Math.round((s.luckAdd || 0) * 100);
    const items = [
      {
        k: '有效幸运',
        v: `+${luckPct}%`,
        d: s.luckAdd > 3.5 ? '鱼池封顶 +350%' : `裸装 +0%`,
        boosted: luckPct > 0,
      },
      {
        k: '皇冠综合率',
        v: fmtProb(sp.crown.totalProb),
        d: `裸装 ${fmtProb(bp.crown.totalProb)}`,
        boosted: sp.crown.totalProb > bp.crown.totalProb + 0.0005,
      },
      {
        k: '变异倍率',
        v: `×${(s.variantMult || 1).toFixed(2)}`,
        d: `总异色率 ${fmtProb(sp.variants.anyVariantProb)}`,
        boosted: (s.variantMult || 1) > 1.01,
      },
      {
        k: '单竿宝箱率',
        v: fmtProb(sp.chestChance),
        d: sp.frenzyActive ? '狂潮强制 25%' : `基础 ${fmtProb(sp.spot.chestDropRate)}`,
        boosted: sp.chestChance > sp.spot.chestDropRate + 0.00001,
      },
      {
        k: '单竿精灵蛋',
        v: fmtProb(sp.eggChance),
        d: sp.eggPityActive ? '✨ 保底已激活' : `${fmtOneIn(sp.eggOneIn)} 竿`,
        boosted: sp.eggChance > 0.000185,
      },
      {
        k: '价值总倍率',
        v: `×${(s.valueMult || 1).toFixed(2)}`,
        d: `期望 ${fmtNum(sp.totalEvPerCatch)} 🪙/竿`,
        boosted: (s.valueMult || 1) > 1.02,
      },
    ];

    refs.paramStrip.innerHTML = items.map((it) => `
      <div class="pb-param-pill ${it.boosted ? 'is-boosted' : ''}">
        <span class="pb-param-k">${esc(it.k)}</span>
        <span class="pb-param-v">${esc(it.v)}</span>
        <span class="pb-param-d">${esc(it.d)}</span>
      </div>
    `).join('');
  }

  function renderRarityDonut() {
    if (!refs.rarityDonut || !lastSpotProb) return;
    const sp = lastSpotProb;
    if (refs.donutSpotStamp) refs.donutSpotStamp.textContent = sp.spot.name;

    const donutItems = RARITY_ORDER.map((r) => {
      const meta = RARITY_META[r];
      const p = sp.rarityProbs[r] || 0;
      return {
        label: meta.label,
        value: Number((p * 100).toFixed(4)),
        tone: meta.color,
        sub: fmtOneIn(p > 0 ? 1 / p : Infinity),
        valueText: fmtProb(p),
        _rarityKey: r,
      };
    });

    refs.rarityDonut.setAttribute('center-value', sim.mode === 'bare' ? '裸装' : '当前');
    refs.rarityDonut.items = donutItems;

    if (refs.exactRarityChips) {
      refs.exactRarityChips.innerHTML = RARITY_ORDER.map((r) => {
        const meta = RARITY_META[r];
        const p = sp.rarityProbs[r] || 0;
        const sel = rarityFilter === r ? 'is-selected' : '';
        return `
          <button type="button" class="pb-exact-chip ${sel}" data-rchip="${r}"
            style="--r-col:${meta.color};--r-bg:${meta.bg}">
            <span class="pb-exact-lbl"><span class="pb-exact-dot"></span>${esc(meta.label)}</span>
            <span class="pb-exact-val">${fmtProb(p)}</span>
          </button>
        `;
      }).join('');
    }
  }

  function renderComparisonBars() {
    if (!refs.cmpList || !lastSpotProb || !lastBareSpotProb) return;
    const sp = lastSpotProb;
    const bp = lastBareSpotProb;

    refs.cmpList.innerHTML = RARITY_ORDER.map((r) => {
      const meta = RARITY_META[r];
      const bareP = bp.rarityProbs[r] || 0;
      const effP = sp.rarityProbs[r] || 0;
      const rowMax = Math.max(bareP, effP, 0.0001);
      const bareW = Math.max(bareP > 0 ? 2 : 0, (bareP / rowMax) * 94);
      const effW = Math.max(effP > 0 ? 2 : 0, (effP / rowMax) * 94);
      const up = fmtUplift(bareP, effP);
      const sel = rarityFilter === r ? 'is-selected' : '';

      return `
        <div class="pb-cmp-row ${sel}" data-cmpr="${r}" style="--r-col:${meta.color}">
          <div class="pb-cmp-head">
            <span class="pb-cmp-rname" style="color:${meta.color}">${esc(meta.label)}</span>
            <span class="pb-cmp-nums">
              <span class="pb-cmp-base">${fmtProb(bareP)}</span>
              <span class="pb-cmp-arrow">→</span>
              <span class="pb-cmp-eff">${fmtProb(effP)}</span>
              <span class="pb-uplift-pill ${up.cls}">${esc(up.text)}</span>
            </span>
          </div>
          <div class="pb-dual-tracks">
            <div class="pb-dual-track" title="裸装基础: ${fmtProb(bareP)}">
              <div class="pb-dual-fill bare" style="width:${bareW.toFixed(1)}%"></div>
            </div>
            <div class="pb-dual-track eff" title="当前/模拟: ${fmtProb(effP)}">
              <div class="pb-dual-fill eff" style="width:${effW.toFixed(1)}%"></div>
            </div>
          </div>
        </div>
      `;
    }).join('');

    if (refs.cmpNotes) {
      const tags = [];
      if (sp.hasQuantumLeap) {
        const leapPct = ((lastSimRes?.stats?.leapChance || 0) * 100).toFixed(0);
        tags.push(`<span class="pb-mech-tag quantum">⚛ 量子7件跃迁 +2阶 (${leapPct}%)</span>`);
      }
      if (sp.hasVoltUpgrade) {
        const upgPct = ((lastSimRes?.stats?.upgradeChance || 0) * 100).toFixed(0);
        tags.push(`<span class="pb-mech-tag volt">⚡ 雷鳗7件升阶 +1阶 (${upgPct}%)</span>`);
      }
      if (!tags.length) {
        tags.push(`<span class="an-sub-note">未激活量子跃迁 / 雷鳗升阶特效</span>`);
      }
      refs.cmpNotes.innerHTML = tags.join('');
    }
  }

  function renderKpiCards() {
    if (!lastSpotProb) return;
    const sp = lastSpotProb;
    const chestsPerHr = (sp.chestsPerMin || 0) * 60;
    const crystalMult = lastSimRes?.stats?.crystalMult || 1;

    if (refs.kpiChest) {
      refs.kpiChest.setAttribute('value', fmtProb(sp.chestChance));
      refs.kpiChest.setAttribute('sub', `${fmtOneIn(sp.chestOneIn)} 竿 · 约 ${chestsPerHr >= 10 ? chestsPerHr.toFixed(1) : chestsPerHr.toFixed(2)}/时`);
      const flags = [];
      if (sp.frenzyActive) flags.push('狂潮25%');
      else if (sp.radarActive) flags.push('雷达×1.85');
      refs.kpiChest.setAttribute('delta', flags.join(' ') || `基础 ${fmtProb(sp.spot.chestDropRate)}`);
    }

    if (refs.kpiEgg) {
      refs.kpiEgg.setAttribute('value', fmtProb(sp.eggChance));
      refs.kpiEgg.setAttribute('sub', `${fmtOneIn(sp.eggOneIn)} 竿 · 约 ${(sp.eggsPerHour || 0).toFixed(2)}/时`);
      refs.kpiEgg.setAttribute('delta', sp.eggPityActive ? '✨保底中' : `基础 0.018%`);
    }

    if (refs.kpiCrystal) {
      refs.kpiCrystal.setAttribute('value', `${(sp.totalEvCrystalPerCatch || 0).toFixed(3)} /竿`);
      refs.kpiCrystal.setAttribute('sub', `史诗1 / 传说3 / 神话8 × ${crystalMult.toFixed(2)}`);
      const cryPerHr = (sp.totalEvCrystalPerCatch || 0) * (sp.epm?.catchesPerMin || 0) * 60;
      refs.kpiCrystal.setAttribute('delta', `约 ${cryPerHr >= 10 ? fmtNum(cryPerHr) : cryPerHr.toFixed(2)}/时`);
    }

    if (refs.kpiCrown) {
      refs.kpiCrown.setAttribute('value', fmtProb(sp.crown.totalProb));
      refs.kpiCrown.setAttribute('sub', `约 ${fmtOneIn(sp.crown.totalProb > 0 ? 1 / sp.crown.totalProb : Infinity)} 竿`);
      refs.kpiCrown.setAttribute('delta', sp.crown.forcedProb > 0 ? `强制+${Math.round(sp.crown.forcedProb * 100)}%` : '纯自然 roll');
    }

    patchLivePityAndCrown();
  }

  function patchLivePityAndCrown() {
    const st = store.state;
    const catchesSinceEgg = st.counters?.catchesSinceEgg || 0;
    const pct = Math.min(100, (catchesSinceEgg / 6500) * 100);
    if (refs.eggPityText) {
      refs.eggPityText.textContent = catchesSinceEgg >= 6500
        ? `${fmtNum(catchesSinceEgg)} / 6,500 (已触发!)`
        : `${fmtNum(catchesSinceEgg)} / 6,500`;
    }
    if (refs.eggPityFill) {
      refs.eggPityFill.style.width = `${pct.toFixed(1)}%`;
    }

    if (lastSpotProb) {
      const nat = lastSpotProb.crown.naturalProb;
      const frc = lastSpotProb.crown.forcedProb;
      const total = Math.max(0.0001, nat + frc);
      if (refs.crownSplitText) {
        refs.crownSplitText.textContent = `${fmtProb(nat)} / ${fmtProb(frc)}`;
      }
      if (refs.crownNatFill) refs.crownNatFill.style.width = `${((nat / total) * 100).toFixed(1)}%`;
      if (refs.crownFrcFill) refs.crownFrcFill.style.width = `${((frc / total) * 100).toFixed(1)}%`;
    }
  }

  function renderRarityFilterState() {
    if (refs.rarityFilters) {
      refs.rarityFilters.querySelectorAll('[data-rfilter]').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.rfilter === rarityFilter);
      });
    }
    if (refs.exactRarityChips) {
      refs.exactRarityChips.querySelectorAll('[data-rchip]').forEach((btn) => {
        btn.classList.toggle('is-selected', btn.dataset.rchip === rarityFilter);
      });
    }
    if (refs.cmpList) {
      refs.cmpList.querySelectorAll('[data-cmpr]').forEach((row) => {
        row.classList.toggle('is-selected', row.dataset.cmpr === rarityFilter);
      });
    }
  }

  function computeEmpiricalCellHtml(row, spotLifetimeTotal, realCodexRec, sessCount) {
    const cnt = realCodexRec?.count || 0;
    const sessBadge = sessCount > 0
      ? `<span class="pb-emp-pill sess">本局 +${fmtNum(sessCount)}</span>`
      : '';

    if (spotLifetimeTotal <= 0) {
      return `<div class="pb-emp-cell"><span class="an-sub-note">暂无记录</span>${sessBadge}</div>`;
    }
    if (cnt <= 0) {
      const expCnt = spotLifetimeTotal * row.prob;
      const sub = expCnt >= 0.5 ? `理论应出 ${expCnt.toFixed(1)}` : '尚未出货';
      return `<div class="pb-emp-cell"><strong>0 条</strong><span class="an-sub-note">${sub}</span>${sessBadge}</div>`;
    }

    const actualShare = cnt / spotLifetimeTotal;
    const ratio = row.prob > 0 ? actualShare / row.prob : 1;
    const diffPct = Math.round((ratio - 1) * 100);
    let badge = '';
    if (spotLifetimeTotal >= 15) {
      if (Math.abs(diffPct) <= 12) {
        badge = `<span class="pb-emp-pill even">均衡 ${diffPct >= 0 ? '+' : ''}${diffPct}%</span>`;
      } else if (diffPct > 12) {
        const isRare = RARITY_ORDER.indexOf(row.fish.rarity) >= 3;
        const lbl = ratio >= 4 ? `×${ratio >= 100 ? ratio.toFixed(0) : ratio.toFixed(1)}` : `+${diffPct}%`;
        badge = `<span class="pb-emp-pill ${isRare ? 'lucky' : 'even'}">${isRare ? '欧皇' : '偏高'} ${lbl}</span>`;
      } else {
        badge = `<span class="pb-emp-pill cold">偏低 ${diffPct}%</span>`;
      }
    }
    return `
      <div class="pb-emp-cell">
        <span><strong>${fmtNum(cnt)}</strong> 条 <span class="an-sub-note">(${(actualShare * 100).toFixed(1)}%)</span></span>
        <div style="display:flex;gap:4px;align-items:center">${badge}${sessBadge}</div>
      </div>
    `;
  }

  function renderFishTable() {
    if (!refs.fishTbody || !lastSpotProb) return;
    const sp = lastSpotProb;
    const realCodex = store.state.codex || {};
    const sessCounts = telemetry?.speciesCounts || {};

    if (refs.evSpotStamp) {
      refs.evSpotStamp.textContent = `期望 ${fmtNum(sp.totalEvPerCatch)} 🪙/竿`;
    }

    // Update filter counts
    if (refs.rarityFilters) {
      const allBtn = refs.rarityFilters.querySelector('[data-rfilter="all"]');
      if (allBtn) allBtn.textContent = `全部 (${sp.fishRows.length})`;
      for (const r of RARITY_ORDER) {
        const b = refs.rarityFilters.querySelector(`[data-rfilter="${r}"]`);
        const n = sp.fishRows.filter((row) => row.fish.rarity === r).length;
        if (b) b.textContent = `${RARITY_META[r].label} (${n})`;
      }
    }

    const spotLifetimeTotal = sp.fishRows.reduce((sum, row) => sum + (realCodex[row.fish.id]?.count || 0), 0);
    const maxProb = Math.max(...sp.fishRows.map((r) => r.prob), 0.0001);

    let rows = sp.fishRows.filter((r) => rarityFilter === 'all' || r.fish.rarity === rarityFilter);

    rows = rows.slice().sort((a, b) => {
      if (sortMode === 'prob_desc') return b.prob - a.prob;
      if (sortMode === 'ev_desc') return b.evPerCatch - a.evPerCatch;
      if (sortMode === 'val_desc') return b.avgSingleVal - a.avgSingleVal;
      if (sortMode === 'miss_first') {
        const am = realCodex[a.fish.id] ? 1 : 0;
        const bm = realCodex[b.fish.id] ? 1 : 0;
        if (am !== bm) return am - bm;
        return RARITY_ORDER.indexOf(a.fish.rarity) - RARITY_ORDER.indexOf(b.fish.rarity);
      }
      // default: rarity order then dropWeight desc
      const ra = RARITY_ORDER.indexOf(a.fish.rarity);
      const rb = RARITY_ORDER.indexOf(b.fish.rarity);
      if (ra !== rb) return ra - rb;
      return b.fish.dropWeight - a.fish.dropWeight;
    });

    if (!rows.length) {
      refs.fishTbody.innerHTML = `<tr><td colspan="7" class="pb-table-empty">当前筛选下没有匹配的奇物</td></tr>`;
      return;
    }

    refs.fishTbody.innerHTML = rows.map((row) => {
      const f = row.fish;
      const meta = row.rarityMeta;
      const prof = getFishVisualProfile(f);
      const rec = realCodex[f.id] || null;
      const isDisc = !!rec;
      const barPct = Math.max(row.prob > 0 ? 4 : 0, Math.pow(row.prob / maxProb, 0.42) * 100);
      const [wMin, wMax] = f.weightRange || [1, 2];

      return `
        <tr class="pb-fish-row ${isDisc ? '' : 'is-undisc'}" data-fish-id="${esc(f.id)}"
          style="--r-col:${meta.color};--r-bg:${meta.bg}">
          <td>
            <div class="pb-fish-cell">
              <div class="pb-fish-thumb-box">
                <img class="pb-fish-thumb" src="${esc(f.img)}" alt="${esc(f.name)}" loading="lazy" onerror="this.classList.add('pb-img-miss')">
              </div>
              <div class="pb-fish-meta">
                <div class="pb-fish-title-row">
                  <span class="pb-fish-name">${esc(f.name)}</span>
                  <span class="size-badge ${esc(prof.cls)}">${esc(prof.label)}</span>
                  <span class="pb-disc-badge ${isDisc ? 'owned' : 'miss'}">${isDisc ? (rec.crown ? '👑已冠' : '已收') : '未收'}</span>
                </div>
                <div class="pb-fish-sub">
                  <span>${fmtWeight(wMin)} ~ ${fmtWeight(wMax)}</span>
                  ${row.expectedCrystal > 0 ? `<span>· 🔮+${row.expectedCrystal}</span>` : ''}
                </div>
              </div>
            </div>
          </td>
          <td class="ctr">
            <span class="pb-r-pill">${esc(meta.label)}</span>
          </td>
          <td class="num">
            <div class="pb-prob-cell">
              <span class="pb-prob-main">${fmtProb(row.prob)}</span>
              <div class="pb-prob-track">
                <div class="pb-prob-fill" style="width:${barPct.toFixed(1)}%"></div>
              </div>
            </div>
          </td>
          <td class="num"><strong>${fmtOneIn(row.oneIn)}</strong> <span class="an-sub-note">竿</span></td>
          <td class="num"><strong>${fmtNum(row.avgSingleVal)}</strong></td>
          <td class="num">
            <div class="pb-ev-cell">
              <span class="pb-ev-main">${fmtNum(row.evPerCatch)}</span>
              <span class="pb-ev-share">${(row.evShare * 100).toFixed(1)}% 贡献</span>
            </div>
          </td>
          <td class="num">${computeEmpiricalCellHtml(row, spotLifetimeTotal, rec, sessCounts[f.id] || 0)}</td>
        </tr>
      `;
    }).join('');
  }

  function openFishDetailModal(fishId) {
    if (!lastSpotProb || !lastBareSpotProb) return;
    const row = lastSpotProb.fishRows.find((r) => r.fish.id === fishId);
    const bareRow = lastBareSpotProb.fishRows.find((r) => r.fish.id === fishId);
    if (!row || !bareRow) return;

    const f = row.fish;
    const meta = row.rarityMeta;
    const prof = getFishVisualProfile(f);
    const rec = store.state.codex?.[f.id] || null;
    const up = fmtUplift(bareRow.prob, row.prob);

    const [wMin, wMax] = f.weightRange || [1, 2];
    const stats = lastSimRes?.stats || {};
    const overchargeMult = stats.visualTags?.has('thunderstorm') ? 1.22 : 1.0;
    const unitBase = lastSpotProb.spot.baseValue * f.valueMult * meta.mult * overchargeMult * (stats.valueMult || 1);
    const minVal = unitBase * 0.85;
    const maxNormalVal = unitBase * 1.30 * (1.55 + (stats.crownValueAdd || 0));
    const maxMythicVarVal = maxNormalVal * 11.0;

    const variantsUnlocked = rec ? Object.keys(rec.variants || {}) : [];

    ui.openModal(`
      <div class="pb-modal-head" style="--r-col:${meta.color};--r-bg:${meta.bg}">
        <div class="pb-modal-art">
          <img src="${esc(f.img)}" alt="${esc(f.name)}" onerror="this.classList.add('pb-img-miss')">
        </div>
        <div style="min-width:0;flex:1">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px">
            <span class="pb-r-pill">${esc(meta.label)}</span>
            <span class="size-badge ${esc(prof.cls)}">${esc(prof.label)}</span>
            <span class="pb-uplift-pill ${up.cls}">对比裸装 ${esc(up.text)}</span>
          </div>
          <h2 style="margin:0;font-size:20px">${esc(f.name)}</h2>
          <div class="an-sub-note">${esc(lastSpotProb.spot.name)} · 权重基数 ${f.dropWeight}</div>
        </div>
      </div>

      <div class="pb-modal-grid">
        <div class="pb-modal-stat">
          <div class="k">裸装概率 → 当前/模拟概率</div>
          <div class="v">${fmtProb(bareRow.prob)} → <span style="color:${meta.color}">${fmtProb(row.prob)}</span></div>
        </div>
        <div class="pb-modal-stat">
          <div class="k">平均期望需竿</div>
          <div class="v">${fmtOneIn(row.oneIn)} 竿</div>
        </div>
        <div class="pb-modal-stat">
          <div class="k">重量区间</div>
          <div class="v">${fmtWeight(wMin)} ~ ${fmtWeight(wMax)}</div>
        </div>
        <div class="pb-modal-stat">
          <div class="k">期望单价 / 贡献</div>
          <div class="v">🪙 ${fmtNum(row.avgSingleVal)} (${(row.evShare * 100).toFixed(1)}%)</div>
        </div>
        <div class="pb-modal-stat">
          <div class="k">常规 ~ 皇冠极限价</div>
          <div class="v">${fmtNum(minVal)} ~ ${fmtNum(maxNormalVal)}</div>
        </div>
        <div class="pb-modal-stat">
          <div class="k">皇冠 + 原画线稿极限价</div>
          <div class="v" style="color:#ff3377">🪙 ${fmtNum(maxMythicVarVal)}</div>
        </div>
        <div class="pb-modal-stat">
          <div class="k">深渊结晶掉落</div>
          <div class="v">${row.expectedCrystal > 0 ? `🔮 ${row.expectedCrystal} /条 (期望 ${row.evCrystal.toFixed(4)}/竿)` : '无结晶掉落'}</div>
        </div>
        <div class="pb-modal-stat">
          <div class="k">图鉴实获记录</div>
          <div class="v">${rec ? `${fmtNum(rec.count || 0)} 条 · 最大 ${fmtWeight(rec.maxWeight || 0)}${rec.crown ? ' 👑' : ''}` : '尚未捕获'}</div>
        </div>
      </div>

      <div class="pb-modal-quote">
        <div>${esc(f.flavor || '')}</div>
        ${f.quip ? `<div style="margin-top:5px;color:#b51b68">「${esc(f.quip)}」</div>` : ''}
        ${variantsUnlocked.length ? `<div style="margin-top:5px;color:var(--dim)">已收集形态：${esc(variantsUnlocked.join(' / '))}</div>` : ''}
      </div>

      <div style="text-align:right">
        <button type="button" class="sk-btn pri sm" id="pb-modal-close">关闭详情</button>
      </div>
    `, (box) => {
      box.querySelector('#pb-modal-close')?.addEventListener('click', () => {
        sfxAudio.uiClick();
        ui.closeModal();
      });
    });
  }

  function renderChestSection(forceChart = false) {
    if (!lastSimRes) return;
    const st = store.state;
    const stats = lastSimRes.stats;
    lastChestProb = computeChestProbabilities(selectedChestId, st, stats);
    const cp = lastChestProb;
    const spotChestId = SPOT_MAP[selectedSpotId]?.chestId;

    if (refs.chestTitleStamp) refs.chestTitleStamp.textContent = cp.chest.name;

    // Selector active states + owned counts
    root.querySelectorAll('[data-chest-btn]').forEach((btn) => {
      const cid = btn.dataset.chestBtn;
      btn.classList.toggle('is-active', cid === selectedChestId);
      const matchEl = btn.querySelector(`[data-chest-match="${cid}"]`);
      if (matchEl) matchEl.hidden = cid !== spotChestId;
      const ownedEl = btn.querySelector(`[data-chest-owned="${cid}"]`);
      if (ownedEl) ownedEl.textContent = `×${fmtNum(st.chests?.[cid] || 0)}`;
    });

    // Special modifier chips
    if (refs.chestMods) {
      const chips = [];
      chips.push(`<span class="pb-mech-tag">开箱幸运 ${(cp.luck * 100).toFixed(0)}% (上限250%)</span>`);
      if (cp.upgChance > 0 && cp.nextChest) {
        chips.push(`<span class="pb-mech-tag volt">⬆ 升阶至${esc(cp.nextChest.name)} ${(cp.upgChance * 100).toFixed(0)}%</span>`);
      }
      if (cp.rollsPerChest > 1) {
        chips.push(`<span class="pb-mech-tag quantum">⚛ 量子双生 ×2 件/箱</span>`);
      }
      refs.chestMods.innerHTML = chips.join('');
    }

    // Vertical Sakuga chart (only rebuild when chest probability distribution changes)
    const chartSig = `${selectedChestId}|${cp.rows.map((r) => r.prob.toFixed(6)).join(',')}`;
    if (refs.chestChart && (forceChart || chartSig !== lastChestChartSig)) {
      refs.chestChart.items = cp.rows.map((row) => ({
        label: row.meta.label,
        value: Number((row.prob * 100).toFixed(4)),
        tone: row.meta.color,
        sub: fmtOneIn(row.prob > 0 ? 1 / row.prob : Infinity),
        valueText: fmtProb(row.prob),
      }));
      lastChestChartSig = chartSig;
    }

    // Base -> Eff table
    if (refs.chestTbody) {
      refs.chestTbody.innerHTML = cp.rows.map((row) => {
        const dCls = row.delta > 0.0005 ? 'up' : row.delta < -0.0005 ? 'down' : 'flat';
        return `
          <tr>
            <td>
              <span class="pb-r-pill" style="--r-col:${row.meta.color};--r-bg:${row.meta.bg}">${esc(row.meta.label)}</span>
            </td>
            <td class="num">${fmtProb(row.baseProb)}</td>
            <td class="num"><strong>${fmtProb(row.prob)}</strong></td>
            <td class="num"><span class="pb-uplift-pill ${dCls}">${esc(fmtDeltaPp(row.delta))}</span></td>
            <td class="num">${fmtOneIn(row.prob > 0 ? 1 / row.prob : Infinity)}</td>
          </tr>
        `;
      }).join('');
    }

    // Anti-duplicate 6-missing-1 matrix
    if (refs.setsMatrix) {
      refs.setsMatrix.innerHTML = cp.setsBreakdown.map((sb) => {
        const sDef = sb.setDef || SET_MAP[sb.setId];
        if (!sDef) return '';
        return `
          <div class="pb-set-card">
            <div class="pb-set-head">
              <div class="pb-set-brand">
                <img class="pb-set-emblem" src="${esc(setEmblemPath(sDef.id))}" alt="${esc(sDef.name)}" onerror="this.classList.add('pb-img-miss')">
                <div>
                  <div class="pb-set-name" style="color:${esc(sDef.color)}">${esc(sDef.name)}</div>
                  <div class="pb-set-sub">套装命中 ${(sb.setChance * 100).toFixed(0)}% · 已收 ${sb.ownedCount}/7${sb.missingCount ? `（缺 ${sb.missingCount} 件）` : '（已齐套！）'}</div>
                </div>
              </div>
              <span class="an-stamp ${sb.missingCount ? 'gold' : 'green'}"><span>${sb.missingCount ? '防缺加权中' : '全收集'}</span></span>
            </div>
            <div class="pb-slot-grid">
              ${sb.slots.map((slObj) => {
                const slotId = slObj.slot.id;
                const slotLabel = GEAR_SLOT_MAP[slotId]?.name || slObj.slot.name;
                const missing = !slObj.owned;
                return `
                  <div class="pb-slot-cell ${missing ? 'is-missing' : 'is-owned'}" title="${esc(sDef.name)}·${esc(slotLabel)}：套内 ${(slObj.probWithinSet * 100).toFixed(1)}% / 单抽总计 ${(slObj.overallProb * 100).toFixed(2)}%">
                    <img src="${esc(gearAssetPath(sDef.id, slotId))}" alt="${esc(slotLabel)}" loading="lazy" onerror="this.classList.add('pb-img-miss')">
                    <span class="pb-slot-name">${esc(slotLabel)}</span>
                    <span class="pb-slot-pct">${(slObj.overallProb * 100).toFixed(1)}%</span>
                    <span class="pb-slot-flag ${missing ? '' : 'owned'}">${missing ? '×1.35' : '已拥'}</span>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        `;
      }).join('');
    }
    lastChestSetSig = getChestSetSignature();
  }

  function renderVariantsLab() {
    if (!refs.variantList || !lastSpotProb) return;
    const vData = lastSpotProb.variants;
    if (refs.varTotalStamp) refs.varTotalStamp.textContent = `总率 ${fmtProb(vData.anyVariantProb)}`;
    if (refs.varMultStamp) refs.varMultStamp.textContent = `期望 ×${vData.avgVariantMult.toFixed(3)}`;
    if (refs.varSubNote) {
      refs.varSubNote.textContent = vData.unlockAll
        ? '已解锁全部 5 种变异形态（当前异色倍率 ×' + ((lastSimRes?.stats?.variantMult || 1).toFixed(2)) + '）'
        : '点亮天赋【异色观测者】可解锁赛博故障 / 深渊畸变 / 原画线稿（可在顶部模拟开关预览！）';
    }

    const maxNonNormal = Math.max(
      ...vData.list.filter((v) => v.id !== 'normal').map((v) => v.prob),
      0.0005,
    );

    refs.variantList.innerHTML = vData.list.map((v) => {
      const isNormal = v.id === 'normal';
      const barPct = isNormal
        ? Math.max(4, v.prob * 100)
        : (v.prob > 0 ? Math.max(4, Math.pow(v.prob / maxNonNormal, 0.5) * 95) : 0);

      return `
        <div class="pb-var-row ${v.unlocked ? '' : 'is-locked'}">
          <div class="pb-var-top">
            <span class="pb-var-name" style="color:${esc(v.color)}">
              <span>${v.badge || '●'}</span>
              <span>${esc(v.label)}</span>
              <span class="pb-var-mult">×${v.mult.toFixed(1)}</span>
              ${!v.unlocked ? `<span class="pb-var-lock">🔒 需点亮【异色观测者】</span>` : ''}
            </span>
            <span class="pb-var-stats">
              <span>${fmtProb(v.prob)}</span>
              <span class="pb-var-onein">${v.prob > 0 ? fmtOneIn(v.oneIn) + ' 竿' : '锁定中'}</span>
            </span>
          </div>
          <div class="pb-mini-bar">
            <div class="pb-mini-fill" style="width:${barPct.toFixed(1)}%;background:${esc(v.color)}"></div>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderEggLab() {
    if (!refs.eggDonut || !refs.spiritList) return;
    lastEggProb = computeEggProbabilities(store.state);
    const ep = lastEggProb;

    const ownedCount = ep.rows.filter((r) => r.owned).length;
    if (refs.eggOwnedStamp) refs.eggOwnedStamp.textContent = `${ownedCount}/${ep.rows.length} 已收`;

    const donutItems = RARITY_ORDER
      .filter((r) => (ep.rarityTotals[r] || 0) > 0)
      .map((r) => {
        const meta = RARITY_META[r];
        const p = ep.rarityTotals[r];
        return {
          label: meta.label,
          value: Number((p * 100).toFixed(3)),
          tone: meta.color,
          sub: fmtOneIn(1 / p),
          valueText: fmtProb(p),
        };
      });
    refs.eggDonut.items = donutItems;

    if (refs.eggBoosts) {
      refs.eggBoosts.innerHTML = `
        <span class="pb-uplift-pill ${ep.legendaryBoosted ? 'up' : 'flat'}">
          ${ep.legendaryBoosted ? '✨ 传说 ×1.5 已激活' : '🔒 钓点3解锁传说×1.5'}
        </span>
        <span class="pb-uplift-pill ${ep.mythicBoosted ? 'big' : 'flat'}">
          ${ep.mythicBoosted ? '🔥 神话 ×1.8 已激活' : '🔒 钓点4解锁神话×1.8'}
        </span>
      `;
    }

    refs.spiritList.innerHTML = ep.rows.map((row) => {
      const sp = row.spirit;
      const meta = row.rarityMeta;
      return `
        <div class="pb-spirit-row">
          <img src="${esc(sp.img)}" alt="${esc(sp.name)}" loading="lazy" onerror="this.classList.add('pb-img-miss')">
          <div class="pb-spirit-info">
            <div class="pb-spirit-name-row">
              <span class="pb-spirit-name">${esc(sp.name)}</span>
              <span class="pb-r-pill" style="--r-col:${meta.color};--r-bg:${meta.bg};font-size:9.5px;padding:1px 6px">${esc(meta.label)}</span>
            </div>
            <div class="pb-spirit-meta">
              ${row.owned
                ? `<span class="pb-spirit-stars">★${row.stars} 已拥有</span>`
                : `<span>未拥有</span>`}
              <span>· ${esc(sp.role || '')}</span>
            </div>
          </div>
          <div class="pb-spirit-odds">
            <div class="pb-spirit-pct">${fmtProb(row.prob)}</div>
            <div class="pb-spirit-onein">${fmtOneIn(row.oneIn)}</div>
          </div>
        </div>
      `;
    }).join('');

    lastEggSig = getEggSignature();
  }

  function renderProbabilities(forceAll = false) {
    if (!root || destroyed) return;
    const st = store.state;
    const rt = store.runtime;

    lastSimRes = (!hasSimOverrides() && store.stats)
      ? { state: st, stats: store.stats, runtime: rt, isSimulated: false, activeLabels: [] }
      : computeSimulatedStats(st, rt, sim);
    const bareRes = computeSimulatedStats(st, rt, { mode: 'bare' });

    lastSpotProb = computeSpotProbabilities(selectedSpotId, lastSimRes.state, lastSimRes.stats, lastSimRes.runtime);
    lastBareSpotProb = computeSpotProbabilities(selectedSpotId, bareRes.state, bareRes.stats, bareRes.runtime);

    renderControlsState();
    renderParamStrip();
    renderRarityDonut();
    renderComparisonBars();
    renderKpiCards();
    renderRarityFilterState();
    renderFishTable();
    renderChestSection(forceAll);
    renderVariantsLab();

    const eggSig = getEggSignature();
    if (forceAll || eggSig !== lastEggSig) {
      renderEggLab();
    }

    lastProbSig = getRealProbSignature();
  }

  function patchLiveNumbers() {
    if (!root || destroyed) return;
    patchLivePityAndCrown();

    // Update chest owned counts lightly
    root.querySelectorAll('[data-chest-owned]').forEach((el) => {
      const cid = el.dataset.chestOwned;
      const nextText = `×${fmtNum(store.state.chests?.[cid] || 0)}`;
      if (el.textContent !== nextText) el.textContent = nextText;
    });

    // Update fish table empirical counts lightly when catches happen
    if (lastSpotProb && refs.fishTbody) {
      const realCodex = store.state.codex || {};
      const sessCounts = telemetry?.speciesCounts || {};
      const spotLifetimeTotal = lastSpotProb.fishRows.reduce((sum, r) => sum + (realCodex[r.fish.id]?.count || 0), 0);
      lastSpotProb.fishRows.forEach((row) => {
        const tr = refs.fishTbody.querySelector(`[data-fish-id="${CSS.escape(row.fish.id)}"]`);
        if (!tr) return;
        const empTd = tr.lastElementChild;
        if (empTd) {
          const nextHtml = computeEmpiricalCellHtml(row, spotLifetimeTotal, realCodex[row.fish.id] || null, sessCounts[row.fish.id] || 0);
          if (empTd.dataset.empHtml !== nextHtml) {
            empTd.dataset.empHtml = nextHtml;
            empTd.innerHTML = nextHtml;
          }
        }
        const discBadge = tr.querySelector('.pb-disc-badge');
        const rec = realCodex[row.fish.id];
        if (discBadge && rec) {
          const nextTxt = rec.crown ? '👑已冠' : '已收';
          if (discBadge.textContent !== nextTxt) {
            discBadge.className = 'pb-disc-badge owned';
            discBadge.textContent = nextTxt;
          }
          tr.classList.remove('is-undisc');
        }
      });
    }
  }

  return {
    mount(container) {
      destroyed = false;
      hostEl = container;
      hostEl.innerHTML = buildMarkup();
      root = hostEl.querySelector('.pb-root');
      cacheRefs();
      bindEvents();
      renderProbabilities(true);
    },

    update() {
      if (!root || destroyed) return;
      const sig = getRealProbSignature();
      const chestSetSig = getChestSetSignature();
      const eggSig = getEggSignature();

      if (sig !== lastProbSig) {
        renderProbabilities(false);
        return;
      }
      if (chestSetSig !== lastChestSetSig) {
        renderChestSection(false);
      }
      if (eggSig !== lastEggSig) {
        renderEggLab();
      }
      patchLiveNumbers();
    },

    replay() {
      replayChartEl(refs.rarityDonut);
      replayChartEl(refs.chestChart);
      replayChartEl(refs.eggDonut);
      popKpis();
    },

    applyOptions(nextOpts = {}) {
      let changed = false;
      if (nextOpts.spotId && SPOT_MAP[nextOpts.spotId]) {
        selectedSpotId = nextOpts.spotId;
        if (!nextOpts.chestId) {
          selectedChestId = SPOT_MAP[nextOpts.spotId].chestId;
        }
        changed = true;
      }
      if (nextOpts.chestId && CHEST_MAP[nextOpts.chestId]) {
        selectedChestId = nextOpts.chestId;
        changed = true;
      }
      if (changed && root) {
        renderProbabilities(true);
        if (nextOpts.chestId && !nextOpts.spotId) {
          refs.chestSection?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    },

    destroy() {
      destroyed = true;
      bindAC?.abort();
      bindAC = null;
      root = null;
      hostEl = null;
      Object.keys(refs).forEach((k) => delete refs[k]);
    },
  };
}
