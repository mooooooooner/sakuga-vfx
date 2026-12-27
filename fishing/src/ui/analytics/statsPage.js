// Page 3 of Visual Analytics Hub: 数值与构筑雷达 (Stats, Power Radar & Build Breakdown)
// Displays exact live telemetry from analytics.js & economy.js using Sakuga Web Components.

import {
  computeValueBreakdown,
  computeSpeedCurve,
  calcExactCrownProb,
  calcExactVariantProbs,
} from '../../core/analytics.js';
import { calcExpectedEPM, calcGearEffectivePower } from '../../core/economy.js';
import { SPOT_MAP, BAIT_MAP } from '../../data/spots.js';
import { SET_MAP, GEAR_SLOTS, setEmblemPath, gearAssetPath } from '../../data/sets.js';
import { SPIRIT_MAP } from '../../data/spirits.js';
import { fmtNum, fmtDuration, fmtPct, esc } from '../../core/format.js';
import { sfxAudio } from '../../core/audio.js';

const RADAR_AXES = ['收益', '速度', '幸运', '寻宝', '变异', '皇冠'];

const SOURCE_COLORS = [
  '#7c78f5', // 7部位装备
  '#ff5fa8', // 套装羁绊
  '#24b47e', // 出战精灵
  '#2eb5ff', // 天赋星图
  '#f2a429', // 挂载鱼饵
  '#36c7bc', // 图鉴收藏
  '#8a4fff', // 无尽深渊
  '#e2365d', // 实时Buff
];

const CHANNEL_COLOR_MAP = {
  pri: '#7c78f5',
  amber: '#e69014',
  acc: '#ff5fa8',
  green: '#24a673',
  purple: '#8a4fff',
  red: '#e2365d',
};

function safeNum(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function fmtMult(v, digits = 2) {
  const n = safeNum(v, 1);
  return `×${n.toFixed(digits)}`;
}

function fmtSignedPct(v, digits = 1) {
  const n = safeNum(v, 0) * 100;
  if (Math.abs(n) < 0.05) return '0%';
  const body = Number.isInteger(n) || Math.abs(n) >= 100 ? Math.round(n) : n.toFixed(digits).replace(/\.0$/, '');
  return `${n > 0 ? '+' : ''}${body}%`;
}

function rankForScore(score) {
  if (score >= 90) return 'S';
  if (score >= 75) return 'A';
  if (score >= 55) return 'B';
  if (score >= 35) return 'C';
  return 'D';
}

function eqArr(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function setStatAttrs(el, { value, sub, delta }) {
  if (!el) return;
  if (value !== undefined && el.getAttribute('value') !== value) el.setAttribute('value', value);
  if (sub !== undefined && el.getAttribute('sub') !== sub) el.setAttribute('sub', sub);
  if (delta !== undefined) {
    if (delta) {
      if (el.getAttribute('delta') !== delta) el.setAttribute('delta', delta);
    } else if (el.hasAttribute('delta')) {
      el.removeAttribute('delta');
    }
  }
}

function fmtTimer(sec) {
  const s = safeNum(sec, 0);
  return s >= 60 ? fmtDuration(s) : `${s.toFixed(1)}s`;
}

function getActiveBuffEntries(rt, liveStats) {
  const list = [];
  if (rt.feverActive) {
    list.push({
      id: 'fever',
      icon: '🔥',
      name: 'FEVER 狂热',
      timer: fmtTimer(rt.feverTimer),
      desc: '速度 ×1.65 · 售价 ×1.35',
      col: '#ff5fa8',
      bg: '#fff0f7',
    });
  }
  if (rt.chronoActive) {
    list.push({
      id: 'chrono',
      icon: '⏳',
      name: '时停加速',
      timer: fmtTimer(rt.chronoTimer),
      desc: '全局垂钓速度 ×1.60',
      col: '#8a4fff',
      bg: '#f5efff',
    });
  }
  if (rt.frenzyActive) {
    list.push({
      id: 'frenzy',
      icon: '💎',
      name: '宝箱狂潮',
      timer: fmtTimer(rt.frenzyTimer),
      desc: '单竿宝箱掉率飙升至 25%',
      col: '#f2a429',
      bg: '#fff7e6',
    });
  }
  if (rt.riftActive) {
    list.push({
      id: 'rift',
      icon: '🌀',
      name: '跨维裂隙',
      timer: fmtTimer(rt.riftTimer),
      desc: '35% 概率钓起高一阶钓点奇物',
      col: '#7c78f5',
      bg: '#f1efff',
    });
  }
  if (rt.mangaPanelActive) {
    list.push({
      id: 'manga',
      icon: '🎞️',
      name: '四格分镜',
      timer: fmtTimer(rt.mangaPanelTimer),
      desc: '4 只 Koma 跨维度同步狂收',
      col: '#ff3377',
      bg: '#ffeaf3',
    });
  }
  if ((rt.overclockStacks || 0) > 0) {
    const maxS = Math.max(rt.overclockStacks, liveStats.overclockMax || 0);
    const s = liveStats.overclockMax > 0 ? Math.min(rt.overclockStacks, liveStats.overclockMax) : rt.overclockStacks;
    const decay = safeNum(rt.overclockDecay);
    list.push({
      id: 'overclock',
      icon: '⚡',
      name: `神经超频 ×${s}`,
      timer: `${decay > 0 ? decay.toFixed(1) + 's · ' : ''}${s}/${maxS}`,
      desc: `当前层数提供速度与价值 +${s * 5}%`,
      col: '#2eb5ff',
      bg: '#eaf8ff',
    });
  }
  if ((rt.radarBuffCasts || 0) > 0) {
    list.push({
      id: 'radar',
      icon: '📡',
      name: '声呐雷达波',
      timer: `剩 ${Math.floor(rt.radarBuffCasts)} 竿`,
      desc: '起竿宝箱掉率 ×1.85',
      col: '#24b47e',
      bg: '#eafff5',
    });
  }
  if ((rt.quantumScanCasts || 0) > 0) {
    list.push({
      id: 'quantum',
      icon: '🧊',
      name: '量子扫描',
      timer: `剩 ${Math.floor(rt.quantumScanCasts)} 竿`,
      desc: '变异倍率 ×5，55% 概率双份复制',
      col: '#00b4d8',
      bg: '#e8fbff',
    });
  }
  if (rt.gildReady) {
    list.push({
      id: 'gild',
      icon: '✨',
      name: '金环镀金',
      timer: '下竿生效',
      desc: '下次起竿渔获售价直接 ×1.8',
      col: '#f2a429',
      bg: '#fff6da',
    });
  }
  return list;
}

function buildLedgerGroups(liveStats, crownInfo, variantInfo) {
  const spiritCd = safeNum(liveStats.spiritCdMult, 1);
  const setCd = safeNum(liveStats.cdMult, 1);
  const totalCd = spiritCd * setCd;
  const maxOfflineHrs = Math.min(36, 12 + safeNum(liveStats.offlineHoursAdd, 0));

  return [
    {
      title: '💰 核心收益',
      color: '#f2a429',
      rows: [
        { k: '最终收益总倍率', v: fmtMult(liveStats.valueMult), cls: 'is-gold' },
        { k: '装备部位与词条加成', v: fmtSignedPct(liveStats.gearValuePct), cls: liveStats.gearValuePct > 0 ? 'is-pos' : 'is-zero' },
        { k: '图鉴永久收藏倍率', v: fmtMult(liveStats.codexValueBonus), cls: liveStats.codexValueBonus > 1.001 ? 'is-pos' : 'is-zero' },
        { k: '皇冠巨物额外售价', v: fmtSignedPct(liveStats.crownValueAdd), cls: liveStats.crownValueAdd > 0 ? 'is-gold' : 'is-zero' },
        { k: '助手与分身收益倍率', v: fmtMult(liveStats.helperValueMult), cls: liveStats.helperValueMult > 1.001 ? 'is-pos' : 'is-zero' },
      ],
    },
    {
      title: '🎣 节奏与连发',
      color: '#ff5fa8',
      rows: [
        { k: '原始总航速', v: fmtMult(liveStats.speedMult), cls: liveStats.speedMult > 1.001 ? 'is-hot' : 'is-zero' },
        { k: '软上限有效航速', v: fmtMult(liveStats.effectiveSpeed), cls: 'is-hot' },
        { k: '双倍上钩概率', v: fmtPct(safeNum(liveStats.multiChance)), cls: liveStats.multiChance > 0 ? 'is-pos' : 'is-zero' },
        { k: '凌空二段抛投', v: fmtPct(safeNum(liveStats.doubleCastChance)), cls: liveStats.doubleCastChance > 0 ? 'is-pos' : 'is-zero' },
        { k: '量子观测分裂', v: fmtMult(liveStats.splitMultiplier, 0), cls: liveStats.splitMultiplier > 1 ? 'is-hot' : 'is-zero' },
        { k: '连锁连竿概率', v: fmtPct(safeNum(liveStats.chainHookChance)), cls: liveStats.chainHookChance > 0 ? 'is-pos' : 'is-zero' },
        { k: '额外并行浮漂', v: liveStats.extraBobbers > 0 ? `+${liveStats.extraBobbers} 漂` : '0 漂', cls: liveStats.extraBobbers > 0 ? 'is-pos' : 'is-zero' },
        { k: '幽灵猫分身', v: liveStats.ghostClones > 0 ? `${liveStats.ghostClones} 只` : '0 只', cls: liveStats.ghostClones > 0 ? 'is-pos' : 'is-zero' },
      ],
    },
    {
      title: '🎲 掉落与质变',
      color: '#7c78f5',
      rows: [
        { k: '稀有度幸运权重', v: fmtSignedPct(liveStats.luckAdd), cls: liveStats.luckAdd > 0 ? 'is-pos' : 'is-zero' },
        { k: '宝箱掉率倍率', v: fmtMult(liveStats.chestRateMult), cls: liveStats.chestRateMult > 1.001 ? 'is-gold' : 'is-zero' },
        { k: '皇冠权重加成', v: fmtSignedPct(liveStats.crownAdd), cls: liveStats.crownAdd > 0 ? 'is-gold' : 'is-zero' },
        { k: '强制皇冠 / 综合概率', v: `${(safeNum(liveStats.forcedCrownChance) * 100).toFixed(0)}% / ${(safeNum(crownInfo?.totalProb) * 100).toFixed(2)}%`, cls: 'is-gold' },
        { k: '变异触发倍率', v: `${fmtMult(liveStats.variantMult)} (${(safeNum(variantInfo?.anyVariantProb) * 100).toFixed(1)}%)`, cls: liveStats.variantMult > 1.001 ? 'is-hot' : 'is-zero' },
        { k: '雷暴升阶概率', v: fmtPct(safeNum(liveStats.upgradeChance)), cls: liveStats.upgradeChance > 0 ? 'is-pos' : 'is-zero' },
        { k: '量子跃迁(+2阶)', v: fmtPct(safeNum(liveStats.leapChance)), cls: liveStats.leapChance > 0 ? 'is-hot' : 'is-zero' },
        { k: '旧日畸变直转', v: fmtPct(safeNum(liveStats.eldritchMutateChance)), cls: liveStats.eldritchMutateChance > 0 ? 'is-hot' : 'is-zero' },
        { k: '原画线稿直转', v: fmtPct(safeNum(liveStats.sakugaVariantChance)), cls: liveStats.sakugaVariantChance > 0 ? 'is-hot' : 'is-zero' },
      ],
    },
    {
      title: '🔨 资源与工坊',
      color: '#24b47e',
      rows: [
        { k: '星鳞粉尘获取', v: fmtMult(liveStats.dustMult), cls: liveStats.dustMult > 1.001 ? 'is-pos' : 'is-zero' },
        { k: '深渊结晶获取', v: fmtMult(liveStats.crystalMult), cls: liveStats.crystalMult > 1.001 ? 'is-pos' : 'is-zero' },
        { k: '装备强化折扣', v: liveStats.upgradeDiscount > 0 ? `-${fmtPct(liveStats.upgradeDiscount)}` : '0%', cls: liveStats.upgradeDiscount > 0 ? 'is-pos' : 'is-zero' },
        { k: '工坊锻造折扣', v: liveStats.forgeDiscount > 0 ? `-${fmtPct(liveStats.forgeDiscount)}` : '0%', cls: liveStats.forgeDiscount > 0 ? 'is-pos' : 'is-zero' },
        { k: '额外词条槽位', v: liveStats.extraAffix > 0 ? `+${liveStats.extraAffix} 条` : '0 条', cls: liveStats.extraAffix > 0 ? 'is-gold' : 'is-zero' },
        { k: '精灵蛋掉率倍率', v: fmtMult(liveStats.eggRateMult), cls: liveStats.eggRateMult > 1.001 ? 'is-pos' : 'is-zero' },
        { k: '鱼饵不消耗概率', v: fmtPct(safeNum(liveStats.baitSaveChance)), cls: liveStats.baitSaveChance > 0 ? 'is-pos' : 'is-zero' },
      ],
    },
    {
      title: '🔥 狂热与离线',
      color: '#8a4fff',
      rows: [
        { k: 'FEVER 充能倍率', v: fmtMult(liveStats.feverGainMult), cls: liveStats.feverGainMult > 1.001 ? 'is-hot' : 'is-zero' },
        { k: 'FEVER 持续时长', v: `${(14 + safeNum(liveStats.feverDurationAdd)).toFixed(1)}s (+${safeNum(liveStats.feverDurationAdd)}s)`, cls: liveStats.feverDurationAdd > 0 ? 'is-hot' : 'is-zero' },
        { k: '离线挂机效率', v: `${Math.round(Math.min(1, safeNum(liveStats.offlineMult, 0.62)) * 100)}%`, cls: 'is-pos' },
        { k: '离线时长上限', v: `${maxOfflineHrs} 小时 (+${safeNum(liveStats.offlineHoursAdd)}h)`, cls: liveStats.offlineHoursAdd > 0 ? 'is-pos' : 'is-zero' },
        { k: '精灵技能冷却', v: fmtMult(spiritCd), cls: spiritCd < 0.999 ? 'is-pos' : 'is-zero' },
        { k: '套装冷却 / 综合', v: `${fmtMult(setCd)} / ${fmtMult(totalCd)}`, cls: totalCd < 0.999 ? 'is-pos' : 'is-zero' },
      ],
    },
  ];
}

export function createStatsPage({ store, loop, telemetry, ui, hub, opts }) {
  let root = null;
  let ac = null;

  // Element refs
  let kpiPower, kpiEpm, kpiCpm, kpiCycle, kpiChests, kpiOffline;
  let radarEl, radarAvgEl, axisGridEl;
  let gaugeEl, spdRawEl, spdEffEl, spdLossEl, spdLossChipEl, parallelCardEl, curveChartEl, curveNoteEl;
  let multBadgeEl, chainRowEl, multChartEl, multCompareEl;
  let ledgerGridEl;
  let sourceBodyEl, sourceFootEl;
  let buffZoneEl, setsGridEl, setCountNoteEl;

  // Diff cache so live updates animate cleanly without spamming springs
  let lastLiveRadar = null;
  let lastBaseRadar = null;
  let lastGaugeVal = null;
  let lastEffSpeed = 1;
  let lastCurveSig = '';
  let lastMultSig = '';
  let lastAxisSig = '';
  let lastParallelSig = '';
  let lastGearSig = '';
  let lastSourceSig = '';
  let lastSetSig = null;
  let lastBuffMode = '';

  function renderScaffold(container) {
    container.innerHTML = `
      <div class="st-page">
        <!-- 1. Hero 6-Card KPI Row -->
        <section class="an-grid-6 st-kpi-row" aria-label="核心战力与产出指标">
          <sakuga-stat id="st-kpi-power" label="⚡ 装备总战力" value="0" sub="7 部位综合有效战力" tone="pri"></sakuga-stat>
          <sakuga-stat id="st-kpi-epm" label="🪙 预期收益/分" value="0" sub="当前钓点期望产出" tone="amber"></sakuga-stat>
          <sakuga-stat id="st-kpi-cpm" label="🎣 预期钓获/分" value="0.0" sub="含并行钓线与分裂" tone="acc"></sakuga-stat>
          <sakuga-stat id="st-kpi-cycle" label="⏱️ 单竿周期" value="0.00s" sub="含挥竿与收线后摇" tone="blue"></sakuga-stat>
          <sakuga-stat id="st-kpi-chests" label="📦 预期宝箱/时" value="0.0" sub="当前宝箱掉率估算" tone="green"></sakuga-stat>
          <sakuga-stat id="st-kpi-offline" label="💤 离线挂机/时" value="0" sub="62% · 上限12h" tone="purple"></sakuga-stat>
        </section>

        <!-- 2. Centerpiece Dual Visual Deck (7 + 5) -->
        <section class="an-grid-12 st-center-deck">
          <!-- Left: Six-Axis Power Radar -->
          <div class="an-col-7 an-panel halftone st-radar-panel">
            <div class="an-panel-head">
              <div>
                <h2 class="an-panel-title">六维垂钓构筑雷达</h2>
                <div class="an-sub-note">点击任意维度胶囊或雷达顶点可查看精准评分与等级检定</div>
              </div>
              <div class="st-head-actions">
                <div class="st-legend-row" aria-hidden="true">
                  <span class="st-leg-chip"><span class="st-swatch st-swatch-dots"></span>实色网点 = 当前实时</span>
                  <span class="st-leg-chip"><span class="st-swatch st-swatch-hatch"></span>斜线 = 常驻基础</span>
                </div>
                <button id="st-btn-powerup" class="sk-btn sm hot" type="button">⚡ 爆发检定</button>
              </div>
            </div>

            <div class="st-radar-stage">
              <sakuga-radar id="st-radar" size="lg" max="100" show-ranks label="六维构筑雷达"></sakuga-radar>
            </div>

            <div class="st-radar-caption">
              <span>提示：S ≥ 90 · A ≥ 75 · B ≥ 55 · C ≥ 35 · D &lt; 35（实时对比常驻裸Buff基线）</span>
              <span class="st-power-avg" id="st-radar-avg">综合均值 --</span>
            </div>

            <div class="st-axis-grid" id="st-axis-grid"></div>
          </div>

          <!-- Right: Speed Tachometer & Soft-Cap Curve -->
          <div class="an-col-5 an-panel pink-tint st-speed-panel">
            <div class="an-panel-head">
              <div>
                <h2 class="an-panel-title">有效航速转速表</h2>
                <div class="an-sub-note">超过 2.2× 开始触发平滑软上限（极限 4.5×）</div>
              </div>
              <button id="st-btn-rev" class="sk-btn sm hot" type="button">🔥 试轰红线</button>
            </div>

            <div class="st-gauge-stage">
              <sakuga-gauge id="st-gauge" size="md" min="0" max="4.5" warn="2.8" overdrive="3.6" tone="pri" unit="×" label="有效航速"></sakuga-gauge>
            </div>

            <div class="st-speed-readouts">
              <div class="st-spd-chip">
                <span class="st-spd-k">原始总速</span>
                <span class="st-spd-v" id="st-spd-raw">×1.00</span>
              </div>
              <div class="st-spd-chip is-eff">
                <span class="st-spd-k">有效航速</span>
                <span class="st-spd-v" id="st-spd-eff">×1.00</span>
              </div>
              <div class="st-spd-chip is-clear" id="st-spd-loss-chip">
                <span class="st-spd-k">衰减损耗</span>
                <span class="st-spd-v" id="st-spd-loss">未触及软上限</span>
              </div>
            </div>

            <div class="st-parallel-card" id="st-parallel-card"></div>

            <div class="st-curve-wrap">
              <sakuga-line-chart id="st-speed-curve" smooth height="148" label="航速衰减曲线 (超过 2.2× 开始软上限)" unit="×"></sakuga-line-chart>
              <div class="st-curve-note" id="st-curve-note">
                <span>紫线 = 硬顶参考 4.5× · 粉线 = 实际有效航速</span>
                <span>实时坐标: —</span>
              </div>
            </div>
          </div>
        </section>

        <!-- 3. Multiplicative Value Channel Breakdown -->
        <section class="an-panel gold-tint st-mult-panel">
          <div class="an-panel-head">
            <div>
              <h2 class="an-panel-title">收益总倍率乘区分解</h2>
              <div class="an-sub-note">总倍率 = 战力 × 加算桶 × 套装 × 图鉴 × 深渊 × 实时Buff</div>
            </div>
            <div class="st-formula-badge" id="st-mult-badge"><span>总倍率 ×1.00</span></div>
          </div>

          <div class="st-chain-row" id="st-chain-row"></div>

          <div class="st-mult-chart-box">
            <sakuga-chart id="st-mult-chart" mode="horizontal" tone="amber" unit="×"></sakuga-chart>
          </div>

          <div class="st-mult-foot">
            <span>柱长按对数乘区占比绘制（log₁₀(M)）：乘法结构中对数长度即各乘区的真实贡献比例（×1.00 = 无额外增益）</span>
            <span class="st-buff-compare" id="st-mult-compare">常驻基础 ×1.00 → 实时 ×1.00</span>
          </div>
        </section>

        <!-- 4. Full Attribute Grouped Ledger (6 Cards) -->
        <section class="an-grid-3 st-ledger-grid" id="st-ledger-grid" aria-label="完整数值属性分组账本"></section>

        <!-- 5. System Source Attribution Matrix -->
        <section class="an-panel st-source-panel">
          <div class="an-panel-head">
            <div>
              <h2 class="an-panel-title">系统来源归因表</h2>
              <div class="an-sub-note">拆解 8 大构筑系统对六大核心维度的直接贡献（零值显示 —）</div>
            </div>
            <span class="an-stamp dark"><span>8 系统 · 6 维度</span></span>
          </div>

          <div class="an-table-wrap">
            <table class="an-table st-attr-table">
              <thead>
                <tr>
                  <th>来源系统</th>
                  <th class="num">价值加成</th>
                  <th class="num">速度加成</th>
                  <th class="num">幸运权重</th>
                  <th class="num">宝箱掉率</th>
                  <th class="num">皇冠加成</th>
                  <th class="num">变异增幅</th>
                </tr>
              </thead>
              <tbody id="st-source-body"></tbody>
              <tfoot id="st-source-foot"></tfoot>
            </table>
          </div>
          <div class="an-sub-note">注：装备/精灵/天赋/鱼饵在「价值」「速度」桶内加算，套装/图鉴/深渊/实时 Buff 为独立乘区；页脚展示实际结算后的实时总值。</div>
        </section>

        <!-- 6. Live Buffs & Active Set Bonus Status Wall -->
        <section class="an-panel st-status-panel">
          <div class="an-panel-head">
            <div>
              <h2 class="an-panel-title">当前激活 Buff 与套装机制状态墙</h2>
              <div class="an-sub-note">实时监控爆发倒计时、叠层与 2 / 4 / 7 件套装可视质变</div>
            </div>
            <span class="an-stamp pri" id="st-set-count-note"><span>0 条机制生效</span></span>
          </div>

          <div class="an-grid-12">
            <div class="an-col-5">
              <h3 class="st-subhead"><span>⏱️ 实时爆发 Buff</span></h3>
              <div id="st-buff-zone"></div>
            </div>
            <div class="an-col-7">
              <h3 class="st-subhead"><span>🧩 已激活套装机制</span></h3>
              <div class="st-sets-grid" id="st-sets-grid"></div>
            </div>
          </div>
        </section>
      </div>
    `;

    root = container.querySelector('.st-page');
    kpiPower = container.querySelector('#st-kpi-power');
    kpiEpm = container.querySelector('#st-kpi-epm');
    kpiCpm = container.querySelector('#st-kpi-cpm');
    kpiCycle = container.querySelector('#st-kpi-cycle');
    kpiChests = container.querySelector('#st-kpi-chests');
    kpiOffline = container.querySelector('#st-kpi-offline');

    radarEl = container.querySelector('#st-radar');
    radarAvgEl = container.querySelector('#st-radar-avg');
    axisGridEl = container.querySelector('#st-axis-grid');

    gaugeEl = container.querySelector('#st-gauge');
    spdRawEl = container.querySelector('#st-spd-raw');
    spdEffEl = container.querySelector('#st-spd-eff');
    spdLossEl = container.querySelector('#st-spd-loss');
    spdLossChipEl = container.querySelector('#st-spd-loss-chip');
    parallelCardEl = container.querySelector('#st-parallel-card');
    curveChartEl = container.querySelector('#st-speed-curve');
    curveNoteEl = container.querySelector('#st-curve-note');

    multBadgeEl = container.querySelector('#st-mult-badge');
    chainRowEl = container.querySelector('#st-chain-row');
    multChartEl = container.querySelector('#st-mult-chart');
    multCompareEl = container.querySelector('#st-mult-compare');

    ledgerGridEl = container.querySelector('#st-ledger-grid');
    sourceBodyEl = container.querySelector('#st-source-body');
    sourceFootEl = container.querySelector('#st-source-foot');

    buffZoneEl = container.querySelector('#st-buff-zone');
    setsGridEl = container.querySelector('#st-sets-grid');
    setCountNoteEl = container.querySelector('#st-set-count-note');

    // Initialize static radar axes once
    if (radarEl) {
      radarEl.axes = RADAR_AXES;
    }

    // Wire interactions with AbortController for clean teardown
    ac = new AbortController();
    const { signal } = ac;

    container.querySelector('#st-btn-powerup')?.addEventListener('click', () => {
      sfxAudio.slash();
      radarEl?.powerUp?.();
    }, { signal });

    container.querySelector('#st-btn-rev')?.addEventListener('click', () => {
      sfxAudio.zap?.();
      gaugeEl?.rev?.(Math.min(4.5, Math.max(3.8, lastEffSpeed)));
    }, { signal });

    axisGridEl?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-axis-idx]');
      if (!btn) return;
      const idx = Number(btn.dataset.axisIdx);
      if (Number.isInteger(idx)) {
        sfxAudio.uiClick();
        radarEl?.select?.(idx);
      }
    }, { signal });

    ledgerGridEl?.addEventListener('click', (e) => {
      if (e.target.closest('#st-btn-go-gear')) {
        sfxAudio.uiClick();
        ui?.closeAnalytics?.();
        ui?.switchTab?.('gear');
      }
    }, { signal });

    buffZoneEl?.addEventListener('click', (e) => {
      if (e.target.closest('#st-btn-calm-pat')) {
        sfxAudio.pat?.(Math.min(6, (store.state.stats?.totalPats || 0) % 6 + 1));
        if (store.state.stats) store.state.stats.totalPats = (store.state.stats.totalPats || 0) + 1;
        loop?.onUserPetInteraction?.();
        store.invalidateStats?.();
        store.touch?.('calm-pat', false);
        refreshAll(false);
        hub?.liveUpdate?.(true);
      }
    }, { signal });
  }

  function renderLoadoutCardHtml(state, liveStats) {
    const equipped = state.equipped || {};
    const gearItems = GEAR_SLOTS.map((slot) => {
      const item = equipped[slot.id] || null;
      if (!item) {
        return `
          <div class="st-gear-slot is-empty" title="${esc(slot.name)}：未穿戴">
            <span class="st-gear-slot-name">${esc(slot.short)}</span>
            <span class="st-gear-meta">空</span>
          </div>`;
      }
      const pwr = calcGearEffectivePower(item);
      const setDef = SET_MAP[item.setId];
      const name = setDef?.pieces?.[item.slot] || item.name || slot.name;
      return `
        <div class="st-gear-slot r-${esc(item.rarity || 'common')}" title="${esc(name)} · T${safeNum(item.tier, 1)} Lv.${safeNum(item.level, 1)} · 战力 ${fmtNum(pwr)}">
          <span class="st-gear-tier">T${safeNum(item.tier, 1)}</span>
          <img src="${esc(gearAssetPath(item.setId, item.slot))}" alt="${esc(slot.name)}">
          <span class="st-gear-meta">Lv.${safeNum(item.level, 1)}</span>
        </div>`;
    }).join('');

    const equippedCount = GEAR_SLOTS.filter((s) => !!equipped[s.id]).length;
    const spiritIds = (state.activeSpirits || []).filter((id) => SPIRIT_MAP[id] && state.spirits?.[id]);
    const maxBaits = liveStats.dualBait ? 2 : 1;
    const activeBaits = (state.activeBaits || []).slice(0, maxBaits).filter((bid) => BAIT_MAP[bid] && (state.baits?.[bid] || 0) > 0);
    const curSpot = SPOT_MAP[state.currentSpotId] || SPOT_MAP.spot1;

    const spiritHtml = spiritIds.length
      ? spiritIds.map((id) => {
          const sp = SPIRIT_MAP[id];
          const stars = state.spirits?.[id]?.stars || 1;
          return `<span class="st-loadout-pill" title="${esc(sp.name)} ${stars}★"><img src="${esc(sp.img)}" alt="">${esc(sp.name)} ${stars}★</span>`;
        }).join('')
      : `<span class="st-loadout-pill">无出战精灵</span>`;

    const baitHtml = activeBaits.length
      ? activeBaits.map((bid) => {
          const b = BAIT_MAP[bid];
          return `<span class="st-loadout-pill" title="${esc(b.name)} 剩余 ${fmtNum(state.baits?.[bid] || 0)}"><img src="${esc(b.img)}" alt="">${esc(b.name)} ×${fmtNum(state.baits?.[bid] || 0)}</span>`;
        }).join('')
      : `<span class="st-loadout-pill">未挂载鱼饵</span>`;

    return `
      <div class="st-ledger-card" data-ledger="loadout">
        <div class="st-ledger-head">
          <h3 class="st-ledger-title"><span class="st-ledger-tag" style="--lg-col:#2eb5ff"></span>⚔️ 穿戴与快照</h3>
          <button id="st-btn-go-gear" class="sk-btn xs pri" type="button">前往配装 →</button>
        </div>
        <div class="st-gear-strip">
          ${gearItems}
          <div class="st-gear-summary-cell" title="已穿戴 ${equippedCount}/7 件">
            <span>总战力</span>
            <strong>${fmtNum(safeNum(liveStats.totalPower))}</strong>
            <span>${equippedCount}/7 件</span>
          </div>
        </div>
        <div class="st-loadout-meta">
          <span class="st-loadout-pill">📍 ${esc(curSpot.name)}</span>
          ${spiritHtml}
          ${baitHtml}
        </div>
      </div>
    `;
  }

  function refreshAll(isInitial = false) {
    if (!root) return;
    const state = store.state;
    const rt = store.runtime;
    const bd = computeValueBreakdown(state, rt);
    const { liveStats, baseStats, liveRadar, baseRadar, channels, sources, rawSpeed, effectiveSpeed, softCapLossPct } = bd;
    const spot = SPOT_MAP[state.currentSpotId] || SPOT_MAP.spot1;
    const epm = calcExpectedEPM(state, liveStats);
    const crownInfo = calcExactCrownProb(liveStats);
    const variantInfo = calcExactVariantProbs(liveStats);

    const maxHours = Math.min(36, 12 + safeNum(liveStats.offlineHoursAdd, 0));
    const offlineMult = Math.min(1.0, safeNum(liveStats.offlineMult, 0.62));
    const offlineCoinsPerHr = safeNum(epm.coinsPerMin) * 60 * offlineMult;
    lastEffSpeed = safeNum(effectiveSpeed, 1);

    // ── 1. Hero 6-Card KPI Row ──
    const depthLabel = liveStats.unlockEndless && (state.endlessDepth || 0) > 0 ? ` · 深渊D${state.endlessDepth}` : '';
    setStatAttrs(kpiPower, {
      value: fmtNum(safeNum(liveStats.totalPower)),
      sub: `${GEAR_SLOTS.filter((s) => !!state.equipped?.[s.id]).length}/7 穿戴 · 战力×${(1 + Math.pow(Math.max(0, liveStats.totalPower || 0), 0.44) * 0.022).toFixed(2)}`,
      delta: liveStats.activeSetBonuses?.length ? `${liveStats.activeSetBonuses.length} 羁绊` : '',
    });
    setStatAttrs(kpiEpm, {
      value: fmtNum(safeNum(epm.coinsPerMin)),
      sub: `${spot.name}${depthLabel} · 倍率×${safeNum(liveStats.valueMult, 1).toFixed(2)}`,
      delta: rt.feverActive ? 'FEVER中' : (rt.overclockStacks > 0 ? `超频×${rt.overclockStacks}` : ''),
    });
    setStatAttrs(kpiCpm, {
      value: safeNum(epm.catchesPerMin).toFixed(1),
      sub: `速度 ×${safeNum(effectiveSpeed, 1).toFixed(2)} · 分裂 ×${safeNum(liveStats.splitMultiplier, 1)}`,
      delta: rt.chronoActive ? '时停×1.6' : '',
    });
    setStatAttrs(kpiCycle, {
      value: `${safeNum(epm.cycleSec).toFixed(2)}s`,
      sub: `基础 ${safeNum(spot.baseCastTime).toFixed(1)}s · 含收放后摇`,
      delta: softCapLossPct > 0.5 ? `软上限-${Math.round(softCapLossPct)}%` : '',
    });
    setStatAttrs(kpiChests, {
      value: (safeNum(epm.chestsPerMin) * 60).toFixed(1),
      sub: `宝箱率 ×${safeNum(liveStats.chestRateMult, 1).toFixed(2)}`,
      delta: rt.frenzyActive ? '狂潮25%' : (rt.radarBuffCasts > 0 ? '雷达×1.85' : ''),
    });
    setStatAttrs(kpiOffline, {
      value: fmtNum(offlineCoinsPerHr),
      sub: `${Math.round(offlineMult * 100)}% · 上限${maxHours}h`,
      delta: liveStats.offlineBonusChest ? '含离线箱' : '',
    });

    // ── 2. Power Radar (diff-based smooth update!) ──
    const liveVals = liveRadar.map((s) => safeNum(s.value, 4));
    const baseVals = baseRadar.map((s) => safeNum(s.value, 4));
    if (radarEl) {
      if (isInitial || !lastLiveRadar || !lastBaseRadar) {
        radarEl.axes = RADAR_AXES;
        radarEl.series = [
          { name: '当前实时', tone: 'pri', values: liveVals },
          { name: '常驻基础', tone: 'acc', values: baseVals },
        ];
        lastLiveRadar = liveVals.slice();
        lastBaseRadar = baseVals.slice();
      } else {
        if (!eqArr(liveVals, lastLiveRadar)) {
          radarEl.setValues?.(liveVals, 0);
          lastLiveRadar = liveVals.slice();
        }
        if (!eqArr(baseVals, lastBaseRadar)) {
          radarEl.setValues?.(baseVals, 1);
          lastBaseRadar = baseVals.slice();
        }
      }
    }

    const avgLive = liveVals.reduce((a, b) => a + b, 0) / Math.max(1, liveVals.length);
    const avgBase = baseVals.reduce((a, b) => a + b, 0) / Math.max(1, baseVals.length);
    const avgRank = rankForScore(avgLive);
    const avgText = `综合均值 ${Math.round(avgLive)} (${avgRank})${avgLive > avgBase + 0.4 ? ` · 基础 ${Math.round(avgBase)}` : ''}`;
    if (radarAvgEl && radarAvgEl.textContent !== avgText) radarAvgEl.textContent = avgText;

    const axisSig = liveRadar.map((s, i) => `${s.value}|${s.raw}|${baseRadar[i]?.value}`).join(';');
    if (axisGridEl && axisSig !== lastAxisSig) {
      lastAxisSig = axisSig;
      axisGridEl.innerHTML = liveRadar.map((s, i) => {
        const bScore = safeNum(baseRadar[i]?.value, 0);
        const lScore = safeNum(s.value, 0);
        const delta = Math.round(lScore - bScore);
        const rank = rankForScore(lScore);
        return `
          <button type="button" class="st-axis-pill${rank === 'S' ? ' is-srank' : ''}" data-axis-idx="${i}" title="点击聚焦雷达「${esc(s.label)}」维度">
            <div class="st-axis-top">
              <span class="st-axis-name">${esc(s.label)}</span>
              <span class="st-rank-stamp r-${rank}">${rank}</span>
            </div>
            <div class="st-axis-val-row">
              <span class="st-axis-raw">${esc(s.raw)}</span>
              ${delta > 0 ? `<span class="st-axis-delta">+${delta}</span>` : `<span class="st-axis-score">${Math.round(lScore)}/100</span>`}
            </div>
            <div class="st-axis-meter" aria-hidden="true">
              <span class="st-axis-base" style="width:${Math.min(100, Math.max(0, bScore))}%"></span>
              <span class="st-axis-live" style="width:${Math.min(100, Math.max(0, lScore))}%"></span>
            </div>
          </button>`;
      }).join('');
    }

    // ── 3. Speed Tachometer & Soft-Cap Curve ──
    const clampedGauge = Math.min(4.5, Math.max(0, lastEffSpeed));
    if (gaugeEl) {
      if (lastGaugeVal === null) {
        gaugeEl.set?.(clampedGauge, true);
        lastGaugeVal = clampedGauge;
      } else if (Math.abs(clampedGauge - lastGaugeVal) >= 0.02) {
        gaugeEl.set?.(clampedGauge, false);
        lastGaugeVal = clampedGauge;
      }
    }
    const rawTxt = fmtMult(rawSpeed);
    const effTxt = fmtMult(effectiveSpeed);
    if (spdRawEl && spdRawEl.textContent !== rawTxt) spdRawEl.textContent = rawTxt;
    if (spdEffEl && spdEffEl.textContent !== effTxt) spdEffEl.textContent = effTxt;
    if (spdLossEl && spdLossChipEl) {
      if (softCapLossPct >= 0.5) {
        const lossTxt = `-${softCapLossPct.toFixed(1)}%`;
        if (spdLossEl.textContent !== lossTxt) spdLossEl.textContent = lossTxt;
        spdLossChipEl.classList.add('is-loss');
        spdLossChipEl.classList.remove('is-clear');
      } else {
        if (spdLossEl.textContent !== '未触及软上限') spdLossEl.textContent = '未触及软上限';
        spdLossChipEl.classList.add('is-clear');
        spdLossChipEl.classList.remove('is-loss');
      }
    }

    // Parallel Fishing Lines Formula Mini-Card
    const extraBob = safeNum(liveStats.extraBobbers);
    const ghostN = safeNum(liveStats.ghostClones);
    const hasMecha = !!liveStats.mechaHelper;
    const multiP = safeNum(liveStats.multiChance);
    const splitM = Math.max(1, safeNum(liveStats.splitMultiplier, 1));
    const parallelBase = 1 + extraBob * 0.75 + ghostN * 0.25 + (hasMecha ? 0.35 : 0);
    const parallelEff = parallelBase * (1 + multiP * 0.75) * splitM;
    const parallelSig = `${extraBob}|${ghostN}|${hasMecha ? 1 : 0}|${multiP.toFixed(3)}|${splitM}`;
    if (parallelCardEl && parallelSig !== lastParallelSig) {
      lastParallelSig = parallelSig;
      parallelCardEl.innerHTML = `
        <div class="st-parallel-head">
          <span>🎣 并行钓线公式</span>
          <span class="st-parallel-total">等效 ${parallelEff.toFixed(2)} 条/周期</span>
        </div>
        <div class="st-parallel-eq">
          <span class="st-pf-chip">主浮漂 1</span>
          <span class="st-pf-op">+</span>
          <span class="st-pf-chip ${extraBob > 0 ? 'is-hot' : 'is-off'}">双浮漂 +${extraBob}</span>
          <span class="st-pf-op">+</span>
          <span class="st-pf-chip ${ghostN > 0 ? 'is-hot' : 'is-off'}">幽灵猫 +${ghostN}</span>
          <span class="st-pf-op">+</span>
          <span class="st-pf-chip ${hasMecha ? 'is-gold' : 'is-off'}">机甲副手${hasMecha ? ' ✓' : ' ✗'}</span>
          <span class="st-pf-op">×</span>
          <span class="st-pf-chip ${multiP > 0 ? 'is-gold' : 'is-off'}">双倍上钩 +${Math.round(multiP * 100)}%</span>
          <span class="st-pf-op">×</span>
          <span class="st-pf-chip ${splitM > 1 ? 'is-hot' : 'is-off'}">量子分裂 ×${splitM}</span>
        </div>
      `;
    }

    // Speed soft-cap curve
    const curve = computeSpeedCurve(rawSpeed);
    const curveSig = curve.map((p) => `${p.label}:${p.effective}`).join('|');
    if (curveChartEl && curveSig !== lastCurveSig) {
      lastCurveSig = curveSig;
      curveChartEl.labels = curve.map((p) => p.label);
      curveChartEl.series = [
        { name: '实际有效', tone: 'acc', data: curve.map((p) => p.effective) },
        { name: '硬顶参考 4.5×', tone: 'pri', data: curve.map((p) => p.linear) },
      ];
    }
    if (curveNoteEl) {
      const noteText = `实时坐标：原始 ${fmtMult(rawSpeed)} → 有效 ${fmtMult(effectiveSpeed)}`;
      const rightSpan = curveNoteEl.lastElementChild;
      if (rightSpan && rightSpan.textContent !== noteText) rightSpan.textContent = noteText;
    }

    // ── 4. Multiplicative Value Channel Breakdown ──
    const totalValMult = safeNum(liveStats.valueMult, 1);
    const baseValMult = safeNum(baseStats.valueMult, 1);
    const multSig = channels.map((c) => `${c.key}:${safeNum(c.mult, 1).toFixed(2)}:${c.note}`).join('|') + `|tot=${totalValMult.toFixed(2)}`;
    if (multSig !== lastMultSig) {
      lastMultSig = multSig;
      if (multBadgeEl) {
        multBadgeEl.innerHTML = `<span>总倍率 ${fmtMult(totalValMult)}</span>`;
      }
      if (chainRowEl) {
        const cardsHtml = channels.map((ch) => {
          const m = Math.max(1, safeNum(ch.mult, 1));
          const isAct = m > 1.005;
          const col = CHANNEL_COLOR_MAP[ch.tone] || '#7c78f5';
          return `
            <div class="st-chain-card ${isAct ? 'is-active' : 'is-muted'}" style="--ch-col:${col}" title="${esc(ch.note)}">
              <span class="st-chain-k">${esc(ch.label)}</span>
              <span class="st-chain-v">${fmtMult(m)}</span>
              <span class="st-chain-sub">${esc(ch.note || '未增益')}</span>
            </div>`;
        }).join('');
        chainRowEl.innerHTML = `
          <div class="st-chain-factors">${cardsHtml}</div>
          <div class="st-chain-card is-result">
            <span class="st-chain-k">最终价值总倍率</span>
            <span class="st-chain-v">= ${fmtMult(totalValMult)}</span>
            <span class="st-chain-sub">六大独立乘区连乘结果</span>
          </div>`;
      }
      if (multChartEl) {
        // Log-space lengths reflect exact additive contribution share inside a product chain!
        const logVals = channels.map((ch) => Math.max(0, Math.log10(Math.max(1, safeNum(ch.mult, 1)))));
        const maxLog = Math.max(0.25, ...logVals) * 1.12;
        const totalLog = logVals.reduce((a, b) => a + b, 0);
        multChartEl.items = channels.map((ch, i) => {
          const m = Math.max(1, safeNum(ch.mult, 1));
          const share = totalLog > 0.0001 ? Math.round((logVals[i] / totalLog) * 100) : 0;
          const valLabel = m > 1.005
            ? `${fmtMult(m)} (${share}%)`
            : '×1.00 (无增益)';
          return {
            label: ch.label,
            value: Number(logVals[i].toFixed(4)),
            max: Number(maxLog.toFixed(4)),
            tone: ch.tone,
            valueText: valLabel,
          };
        });
      }
    }
    if (multCompareEl) {
      const isBuffed = totalValMult > baseValMult * 1.005;
      const gainPct = baseValMult > 0 ? ((totalValMult / baseValMult - 1) * 100) : 0;
      const txt = isBuffed
        ? `常驻基础 ${fmtMult(baseValMult)} → 实时 ${fmtMult(totalValMult)} (+${Math.round(gainPct)}%)`
        : `常驻基础 ${fmtMult(baseValMult)}（当前无价值爆发 Buff）`;
      if (multCompareEl.textContent !== txt) multCompareEl.textContent = txt;
      multCompareEl.classList.toggle('is-buffed', isBuffed);
    }

    // ── 5. 6-Card Attribute Grouped Ledger ──
    const gearSig = JSON.stringify({
      spot: state.currentSpotId,
      eq: GEAR_SLOTS.map((s) => {
        const it = state.equipped?.[s.id];
        return it ? `${it.setId}:${it.rarity}:${it.tier}:${it.level}:${it.power}` : '';
      }),
      sp: (state.activeSpirits || []).map((id) => `${id}:${state.spirits?.[id]?.stars || 0}`),
      bt: (state.activeBaits || []).map((id) => `${id}:${state.baits?.[id] || 0}`),
      dual: !!liveStats.dualBait,
      pwr: Math.round(safeNum(liveStats.totalPower)),
    });
    const groups = buildLedgerGroups(liveStats, crownInfo, variantInfo);
    const ledgerStatSig = JSON.stringify(groups) + '|' + gearSig;
    if (ledgerGridEl && ledgerStatSig !== lastGearSig) {
      lastGearSig = ledgerStatSig;
      const cardsHtml = groups.map((g) => `
        <div class="st-ledger-card">
          <div class="st-ledger-head">
            <h3 class="st-ledger-title"><span class="st-ledger-tag" style="--lg-col:${g.color}"></span>${esc(g.title)}</h3>
          </div>
          <div class="st-ledger-list">
            ${g.rows.map((r) => `
              <div class="st-kv">
                <span class="st-kv-k">${esc(r.k)}</span>
                <span class="st-kv-v ${r.cls || ''}">${esc(r.v)}</span>
              </div>
            `).join('')}
          </div>
        </div>
      `).join('');
      ledgerGridEl.innerHTML = cardsHtml + renderLoadoutCardHtml(state, liveStats);
    }

    // ── 6. System Source Attribution Table (8 rows × 6 dims) ──
    const fmtAttrCell = (val) => {
      const n = safeNum(val, 0);
      if (Math.abs(n) < 0.0005) return `<span class="st-val-zero">—</span>`;
      const pct = n * 100;
      const label = `${pct > 0 ? '+' : ''}${Math.abs(pct) >= 100 || Number.isInteger(pct) ? Math.round(pct) : pct.toFixed(1).replace(/\.0$/, '')}%`;
      if (n < 0) return `<span class="st-val-pill is-neg">${esc(label)}</span>`;
      return `<span class="st-val-pill ${n >= 0.35 ? 'is-hi' : 'is-pos'}">${esc(label)}</span>`;
    };
    const sourceSig = sources.map((s) => `${s.valuePct.toFixed(3)},${s.speedPct.toFixed(3)},${s.luckAdd.toFixed(3)},${s.chestPct.toFixed(3)},${s.crownPct.toFixed(3)},${s.variantPct.toFixed(3)}`).join('|')
      + `|tot=${liveStats.valueMult.toFixed(2)},${liveStats.speedMult.toFixed(2)},${liveStats.luckAdd.toFixed(2)},${liveStats.chestRateMult.toFixed(2)},${liveStats.crownAdd.toFixed(2)},${liveStats.variantMult.toFixed(2)}`;
    if (sourceBodyEl && sourceFootEl && sourceSig !== lastSourceSig) {
      lastSourceSig = sourceSig;
      sourceBodyEl.innerHTML = sources.map((s, idx) => `
        <tr>
          <td class="st-src-name"><span class="st-src-dot" style="--src-col:${SOURCE_COLORS[idx] || '#7c78f5'}"></span>${esc(s.label)}</td>
          <td class="num">${fmtAttrCell(s.valuePct)}</td>
          <td class="num">${fmtAttrCell(s.speedPct)}</td>
          <td class="num">${fmtAttrCell(s.luckAdd)}</td>
          <td class="num">${fmtAttrCell(s.chestPct)}</td>
          <td class="num">${fmtAttrCell(s.crownPct)}</td>
          <td class="num">${fmtAttrCell(s.variantPct)}</td>
        </tr>
      `).join('');

      sourceFootEl.innerHTML = `
        <tr>
          <td>合计（实时结算）</td>
          <td class="num">${esc(fmtMult(liveStats.valueMult))}</td>
          <td class="num" title="原始总速 ${esc(fmtMult(liveStats.speedMult))}">${esc(fmtMult(liveStats.speedMult))}<span class="st-foot-sub">有效 ${esc(fmtMult(liveStats.effectiveSpeed))}</span></td>
          <td class="num">${esc(fmtSignedPct(liveStats.luckAdd))}</td>
          <td class="num">${esc(fmtMult(liveStats.chestRateMult))}</td>
          <td class="num">${esc(fmtSignedPct(liveStats.crownAdd))}</td>
          <td class="num">${esc(fmtMult(liveStats.variantMult))}</td>
        </tr>
      `;
    }

    // ── 7. Active Live Buffs & Set Bonus Status Wall ──
    const activeBuffs = getActiveBuffEntries(rt, liveStats);
    if (buffZoneEl) {
      if (!activeBuffs.length) {
        const fPct = Math.min(100, Math.max(0, Math.round(safeNum(rt.feverEnergy))));
        if (lastBuffMode !== `calm:${fPct}`) {
          lastBuffMode = `calm:${fPct}`;
          buffZoneEl.innerHTML = `
            <div class="st-calm-box">
              <div class="st-calm-icon">🐱💤</div>
              <div class="st-calm-title">当前无临时爆发 Buff，摸头 5 次即可引爆 FEVER！</div>
              <div class="st-calm-sub">当前狂热充能 ${fPct}% · 爆发期间速度 ×1.65、售价 ×1.35</div>
              <div class="st-calm-meter">
                <div class="an-bar-track"><div class="an-bar-fill acc" style="width:${fPct}%"></div></div>
              </div>
              <button id="st-btn-calm-pat" class="sk-btn sm hot" type="button">✋ 顺手摸头充能 +22%</button>
            </div>
          `;
        }
      } else {
        const buffSig = 'active:' + activeBuffs.map((b) => `${b.name}:${b.timer}:${b.desc}`).join('|');
        if (lastBuffMode !== buffSig) {
          lastBuffMode = buffSig;
          buffZoneEl.innerHTML = `
            <div class="st-buff-grid">
              ${activeBuffs.map((b) => `
                <div class="st-buff-card" style="--bf-col:${b.col};--bf-bg:${b.bg}">
                  <div class="st-buff-top">
                    <span class="st-buff-name">${b.icon} ${esc(b.name)}</span>
                    <span class="st-buff-timer">${esc(b.timer)}</span>
                  </div>
                  <div class="st-buff-desc">${esc(b.desc)}</div>
                </div>
              `).join('')}
            </div>
          `;
        }
      }
    }

    const bonuses = liveStats.activeSetBonuses || [];
    const setSig = bonuses.map((e) => `${e.setId}:${e.req}:${e.count}`).join('|');
    if (setsGridEl && setSig !== lastSetSig) {
      lastSetSig = setSig;
      if (setCountNoteEl) {
        setCountNoteEl.innerHTML = `<span>${bonuses.length} 条机制生效</span>`;
      }
      if (!bonuses.length) {
        setsGridEl.innerHTML = `
          <div class="st-calm-box" style="grid-column:1 / -1">
            <div class="st-calm-icon">🧩</div>
            <div class="st-calm-title">尚未激活任何套装羁绊</div>
            <div class="st-calm-sub">穿戴同一套装 2 / 4 / 7 件，解锁双浮漂、幽灵猫分身、雷达声呐、轨道炮与四格无限分镜等可视大质变！</div>
          </div>
        `;
      } else {
        setsGridEl.innerHTML = bonuses.map((entry) => {
          const def = entry.setDef || SET_MAP[entry.setId];
          const b = entry.bonus || {};
          const col = def?.color || '#7c78f5';
          const isFull = entry.req >= 7;
          return `
            <div class="st-set-card ${isFull ? 'is-full' : ''}" style="--set-col:${esc(col)}">
              <img class="st-set-emblem" src="${esc(setEmblemPath(entry.setId))}" alt="${esc(def?.name || '')}">
              <div class="st-set-body">
                <div class="st-set-head">
                  <span class="st-set-name">${esc(def?.name || entry.setId)}</span>
                  <span class="st-set-tier t-${entry.req}">${entry.req}件 · ${entry.count}/7</span>
                </div>
                <div class="st-set-title">${esc(b.title || '')}</div>
                <div class="st-set-desc">${esc(b.desc || '')}</div>
              </div>
            </div>
          `;
        }).join('');
      }
    }
  }

  return {
    mount(container) {
      lastLiveRadar = null;
      lastBaseRadar = null;
      lastGaugeVal = null;
      lastCurveSig = '';
      lastMultSig = '';
      lastAxisSig = '';
      lastParallelSig = '';
      lastGearSig = '';
      lastSourceSig = '';
      lastSetSig = null;
      lastBuffMode = '';

      renderScaffold(container);
      refreshAll(true);
    },

    update() {
      refreshAll(false);
    },

    replay() {
      if (!root) return;
      radarEl?.powerUp?.();
      gaugeEl?.rev?.(Math.min(4.5, Math.max(3.8, lastEffSpeed)));
      curveChartEl?.replay?.();
      if (multChartEl) {
        if (typeof multChartEl.rebuild === 'function') multChartEl.rebuild(true);
        else multChartEl.items = multChartEl.items;
      }
      [kpiPower, kpiEpm, kpiCpm, kpiCycle, kpiChests, kpiOffline].forEach((el) => el?.hit?.('normal'));
    },

    applyOptions() {
      refreshAll(false);
    },

    destroy() {
      ac?.abort();
      ac = null;
      root = null;
      kpiPower = kpiEpm = kpiCpm = kpiCycle = kpiChests = kpiOffline = null;
      radarEl = radarAvgEl = axisGridEl = null;
      gaugeEl = spdRawEl = spdEffEl = spdLossEl = spdLossChipEl = parallelCardEl = curveChartEl = curveNoteEl = null;
      multBadgeEl = chainRowEl = multChartEl = multCompareEl = null;
      ledgerGridEl = sourceBodyEl = sourceFootEl = null;
      buffZoneEl = setsGridEl = setCountNoteEl = null;
    },
  };
}
