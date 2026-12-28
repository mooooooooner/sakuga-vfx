// Sakuga Month Cards: cel-shaded manga period / monthly telemetry card deck.
// Plain crisp ink-bordered cards at rest with 4-level intensity accents (lv0..lv3), halftone peak corner screentone,
// framed italic month stamp, slanted delta / PEAK stamp, hero KPI readout, optional high-DPI cel-shaded daily rhythm
// sparkline canvas, stacked cel composition meter with optional target-cap notch, and a matching 4-level bottom legend.
// On data load or replay(), cards pop in a brisk staggered spring wave while sparkline bars sweep upward and stacked
// meters shoot left-to-right, finishing with speed lines, pink ticks, and a kira glint on the #1 peak month.
// Hovering or focusing lifts a card and springs open an auto-flipping manga speech-bubble breakdown callout;
// pressing squashes with volume preservation; clicking pins with dust puffs, pink ticks, and hollow カチッ
// (or a back-layer impact burst, shards, twin kira glints, and hollow ポン on the #1 peak card).
//
// Usage:
//   <sakuga-month-cards unit="h" peak-label="PEAK"></sakuga-month-cards>
//   el.items = [{ month: '2026-04', value: 24.5, sub: '9 days', delta: '+4.2h', segments: [...], spark: [...] }];
//   Fires `select`, `change`, and `hover`.
(() => {
'use strict';

function component(fx) {
  const { clamp, Spring, later, at, esc, burst, puff, shards, lines, ticks, wob, kira, sfx, hollow } = fx;

  const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const TONE_MAP = {
    pri:    'var(--sk-pri, #8f8df7)',
    acc:    'var(--sk-acc, #ff5fa8)',
    soft:   'var(--sk-soft, #b8b3ff)',
    blue:   'var(--sk-blue, #3b7be8)',
    purple: 'var(--sk-purple, #7c58e6)',
    green:  'var(--sk-green, #248a53)',
    orange: 'var(--sk-amber, #eb7338)',
    amber:  'var(--sk-amber, #eb7338)',
    cyan:   'var(--sk-cyan, #2ea8a0)',
    red:    'var(--sk-red, #d9385a)',
    ink:    'var(--sk-ink, #1d1a4a)',
  };

  const TONE_FALLBACK_HEX = {
    pri:    '#8f8df7',
    acc:    '#ff5fa8',
    soft:   '#b8b3ff',
    blue:   '#3b7be8',
    purple: '#7c58e6',
    green:  '#248a53',
    orange: '#eb7338',
    amber:  '#eb7338',
    cyan:   '#2ea8a0',
    red:    '#d9385a',
    ink:    '#1d1a4a',
  };

  function resolveToneCss(tone, fallback = 'pri') {
    const key = String(tone || '').trim().toLowerCase();
    if (!key) return TONE_MAP[fallback] || TONE_MAP.pri;
    if (TONE_MAP[key]) return TONE_MAP[key];
    if (/^(#|rgb|hsl|var\()/i.test(key)) return String(tone).trim();
    return TONE_MAP[fallback] || TONE_MAP.pri;
  }

  function fmtNum(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return '0';
    if (Math.abs(n - Math.round(n)) < 1e-6) return String(Math.round(n));
    const r1 = Math.round(n * 10) / 10;
    if (Math.abs(n - r1) < 0.004) return r1.toFixed(1);
    return n.toFixed(2);
  }

  function fmtValCompact(v) {
    const n = Number(v) || 0;
    if (Math.abs(n - Math.round(n)) < 1e-6) return String(Math.round(n));
    return n.toFixed(1);
  }

  function parsePeriod(item, idx) {
    const rawMonth = String(item.month || '').trim();
    const m = /^(\d{4})-(\d{1,2})$/.exec(rawMonth);
    let badge = item.badge != null && item.badge !== '' ? String(item.badge) : '';
    let year = item.year != null && item.year !== '' ? String(item.year) : '';
    let label = item.label != null && item.label !== '' ? String(item.label) : '';

    if (m) {
      const yStr = m[1];
      const mo = clamp(Number(m[2]) || 1, 1, 12);
      if (!badge) badge = String(mo).padStart(2, '0');
      if (!year) year = yStr;
      if (!label) label = SHORT_MONTHS[mo - 1] || `${mo}`;
    } else {
      if (!label) label = rawMonth || `#${idx + 1}`;
      if (!badge) badge = label.slice(0, 3).toUpperCase();
    }
    return { badge, year, label };
  }

  function levelOf(val, scaleMax, isSingle) {
    const v = Number(val) || 0;
    if (!(v > 0)) return 0;
    const ratio = scaleMax > 0 ? v / scaleMax : 0;
    if (isSingle && ratio >= 0.999) return 2;
    if (ratio > 0.66) return 3;
    if (ratio > 0.33) return 2;
    return 1;
  }

  function resolveDeltaTone(delta, explicit) {
    if (explicit === 'up' || explicit === 'down' || explicit === 'flat') return explicit;
    const s = String(delta || '').trim();
    if (s.startsWith('+') || s.startsWith('▲') || s.startsWith('↑')) return 'up';
    if (s.startsWith('-') || s.startsWith('−') || s.startsWith('▼') || s.startsWith('↓')) return 'down';
    return 'flat';
  }

  function normalizeSpark(raw) {
    if (!Array.isArray(raw) || !raw.length) return [];
    const pts = [];
    for (const entry of raw) {
      if (typeof entry === 'number') {
        pts.push({ value: Math.max(0, Number(entry) || 0), tone: '', peak: false, rest: false });
      } else if (entry && typeof entry === 'object') {
        pts.push({
          value: Math.max(0, Number(entry.value) || 0),
          tone: entry.tone ? String(entry.tone) : '',
          peak: !!entry.peak,
          rest: !!entry.rest,
        });
      }
    }
    return pts;
  }

  function normalizeSegments(raw) {
    if (!Array.isArray(raw) || !raw.length) return [];
    const out = [];
    const cycle = ['blue', 'purple', 'orange', 'green', 'pri', 'acc'];
    raw.forEach((seg, idx) => {
      if (!seg || typeof seg !== 'object') return;
      const val = Math.max(0, Number(seg.value) || 0);
      const label = String(seg.label ?? '').trim();
      if (!label) return;
      const tone = seg.tone ? String(seg.tone) : cycle[idx % cycle.length];
      out.push({ label, value: val, tone, css: resolveToneCss(tone, 'pri') });
    });
    return out;
  }

  // Halftone dot corner pattern (flat SVG mask, pure two-tone, zero gradients/blur)
  const HALFTONE_SVG = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='68' height='46' viewBox='0 0 68 46'%3E%3Cg fill='%23000'%3E%3Ccircle cx='62' cy='6' r='1.75'/%3E%3Ccircle cx='53' cy='6' r='1.5'/%3E%3Ccircle cx='44' cy='6' r='1.2'/%3E%3Ccircle cx='35' cy='6' r='0.95'/%3E%3Ccircle cx='26' cy='6' r='0.7'/%3E%3Ccircle cx='62' cy='15' r='1.5'/%3E%3Ccircle cx='53' cy='15' r='1.25'/%3E%3Ccircle cx='44' cy='15' r='0.95'/%3E%3Ccircle cx='35' cy='15' r='0.7'/%3E%3Ccircle cx='62' cy='24' r='1.2'/%3E%3Ccircle cx='53' cy='24' r='0.95'/%3E%3Ccircle cx='44' cy='24' r='0.7'/%3E%3Ccircle cx='62' cy='33' r='0.95'/%3E%3Ccircle cx='53' cy='33' r='0.7'/%3E%3Ccircle cx='62' cy='41' r='0.65'/%3E%3C/g%3E%3C/svg%3E")`;
  const HATCH_SVG = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='8'%3E%3Cpath d='M-1,7 L7,-1 M1,9 L9,1' stroke='%23000' stroke-width='1.15'/%3E%3C/svg%3E")`;

  class SakugaMonthCards extends fx.Base {
    static observedAttributes = [
      'unit', 'scale', 'target', 'target-label', 'peak-label', 'empty-text',
      'legend-hint', 'zero-text', 'share-label', 'selected', 'compact', 'show-legend', 'data',
    ];

    static css = `
      :host {
        display: block;
        width: 100%;
        max-width: 100%;
        position: relative;
        isolation: isolate;
        --sk-blue: var(--blue, #3b7be8);
        --sk-purple: var(--purple, #7c58e6);
        --sk-amber: var(--orange, #eb7338);
        --sk-green: var(--green, #248a53);
        --sk-red: var(--red, #d9385a);
        --sk-cyan: #2ea8a0;
      }

      .wrap {
        position: relative;
        width: 100%;
        container-type: inline-size;
      }

      .empty {
        display: flex;
        align-items: center;
        justify-content: center;
        min-height: 112px;
        padding: 24px 16px;
        border: 2.2px dashed var(--sk-track);
        border-radius: var(--sk-r, 14px);
        background: var(--sk-card);
        color: var(--sk-dim);
        font-size: 13px;
        font-weight: 700;
        text-align: center;
      }

      /* ─── Card Deck Layout ─── */
      .deck {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        align-items: stretch;
        gap: 14px;
      }
      :host([compact]) .deck {
        gap: 11px;
      }

      .card {
        position: relative;
        flex: 1 1 228px;
        max-width: min(100%, 306px);
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 9px;
        padding: 15px 13px 12px;
        margin: 0;
        border: var(--sk-bw-sm, 2.4px) solid var(--sk-ink);
        border-radius: var(--sk-r, 14px);
        background: var(--sk-card);
        color: var(--sk-ink);
        box-shadow: 4px 5px 0 var(--sk-soft);
        text-align: left;
        cursor: pointer;
        user-select: none;
        -webkit-user-select: none;
        touch-action: manipulation;
        will-change: transform;
        transform-origin: 50% 62%;
        transition: box-shadow 0.14s ease, border-color 0.14s ease;
      }
      :host([compact]) .card {
        flex: 1 1 196px;
        max-width: min(100%, 268px);
        padding: 13px 11px 10px;
        gap: 7px;
      }
      .card:focus-visible {
        outline: 2.6px solid var(--sk-acc);
        outline-offset: 3px;
        z-index: 6;
      }
      .card.is-peak {
        box-shadow: 4px 5px 0 var(--sk-acc);
      }
      .card.is-active {
        z-index: 5;
        box-shadow: 6px 7px 0 var(--sk-soft);
      }
      .card.is-peak.is-active,
      .card.is-selected {
        z-index: 5;
        box-shadow: 6px 7px 0 var(--sk-acc);
      }
      .card.is-selected {
        outline: 2.2px solid var(--sk-ink);
        outline-offset: 2px;
      }
      .card.is-down {
        box-shadow: 2px 2px 0 var(--sk-soft);
      }
      .card.is-peak.is-down,
      .card.is-selected.is-down {
        box-shadow: 2px 2px 0 var(--sk-acc);
      }
      .card.is-zero {
        border-style: dashed;
        border-color: var(--sk-dim);
        box-shadow: 3px 4px 0 var(--sk-track);
      }
      .card.is-zero.is-active,
      .card.is-zero.is-selected {
        border-style: solid;
        border-color: var(--sk-ink);
        box-shadow: 4px 5px 0 var(--sk-soft);
      }

      /* 1-frame cel impact invert flash on peak hit */
      .card.is-flash {
        background: var(--sk-ink);
        color: var(--sk-card);
      }
      .card.is-flash .p-title,
      .card.is-flash .p-year,
      .card.is-flash .val-num,
      .card.is-flash .val-unit,
      .card.is-flash .meta-txt,
      .card.is-flash .seg-item,
      .card.is-flash .seg-item b {
        color: var(--sk-card) !important;
      }
      .card.is-flash .sub-pill {
        background: var(--sk-card);
        color: var(--sk-ink);
      }

      /* ─── Decorative Clipped Background Layer (top bar + halftone screentone) ─── */
      .bg-layer {
        position: absolute;
        inset: 0;
        border-radius: calc(var(--sk-r, 14px) - 2.4px);
        overflow: hidden;
        pointer-events: none;
        z-index: 0;
      }
      .top-bar {
        position: absolute;
        left: 10px;
        right: 10px;
        top: 0;
        height: 5px;
        border: 1.8px solid var(--sk-ink);
        border-top: 0;
        border-radius: 0 0 5px 5px;
        background: var(--sk-track);
      }
      .card.lv0 .top-bar { background: var(--sk-track); border-color: var(--sk-dim); }
      .card.lv1 .top-bar { background: var(--sk-soft); }
      .card.lv2 .top-bar { background: var(--sk-pri); }
      .card.lv3 .top-bar,
      .card.is-peak .top-bar { background: var(--sk-acc); }

      .tone-dots {
        display: none;
        position: absolute;
        top: 5px;
        right: 3px;
        width: 68px;
        height: 46px;
        background-color: var(--sk-soft);
        -webkit-mask: ${HALFTONE_SVG} no-repeat right top / 68px 46px;
        mask: ${HALFTONE_SVG} no-repeat right top / 68px 46px;
      }
      .card.lv3 .tone-dots { display: block; }
      .card.is-peak .tone-dots { display: block; background-color: var(--sk-acc); }

      /* Ensure foreground rows sit cleanly above bg-layer */
      .head, .hero, .spark-box, .meter-wrap {
        position: relative;
        z-index: 1;
      }

      /* ─── Row 1: Header (Month Stamp + Title + Peak / Delta Stamp) ─── */
      .head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding-bottom: 8px;
        border-bottom: 1.8px solid var(--sk-track);
      }
      .card.is-peak .head,
      .card.is-selected .head {
        border-bottom-color: var(--sk-ink);
      }

      .period {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
      }
      .stamp {
        flex: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 34px;
        height: 27px;
        padding: 0 7px;
        border: 2px solid var(--sk-ink);
        border-radius: 8px;
        background: var(--sk-card);
        color: var(--sk-ink);
        box-shadow: 2px 2px 0 var(--sk-soft);
        font: italic 900 13px/1 "Avenir Next", "Nunito", -apple-system, "Segoe UI", system-ui, sans-serif;
        font-variant-numeric: tabular-nums;
        letter-spacing: -0.02em;
      }
      .card.lv0 .stamp {
        background: var(--sk-card);
        border-color: var(--sk-dim);
        color: var(--sk-dim);
        box-shadow: none;
      }
      .card.lv1 .stamp {
        background: var(--sk-soft);
        color: var(--sk-pri-ink, var(--sk-ink));
      }
      .card.lv2 .stamp {
        background: var(--sk-pri);
        color: var(--sk-on-pri, #ffffff);
      }
      .card.lv3 .stamp,
      .card.is-peak .stamp {
        background: var(--sk-acc);
        color: var(--sk-on-pri, #ffffff);
        box-shadow: 2px 2px 0 var(--sk-ink);
      }

      .period-txt {
        display: flex;
        flex-direction: column;
        min-width: 0;
        gap: 1px;
      }
      .p-title {
        font: 800 13.5px/1.15 "Avenir Next", "Nunito", -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
        color: var(--sk-ink);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .p-year {
        font-size: 10.5px;
        font-weight: 700;
        line-height: 1.1;
        color: var(--sk-dim);
        font-variant-numeric: tabular-nums;
      }

      .tag {
        flex: none;
        display: inline-flex;
        align-items: center;
        gap: 3px;
        padding: 2.5px 8px 3px;
        border: 2px solid var(--sk-ink);
        border-radius: 6px;
        background: var(--sk-card);
        color: var(--sk-ink);
        box-shadow: 2.5px 2.5px 0 var(--sk-soft);
        font: italic 900 11px/1.1 "Avenir Next", "Nunito", -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
        font-variant-numeric: tabular-nums;
        letter-spacing: 0.01em;
        white-space: nowrap;
        transform: skewX(-10deg);
        transform-origin: 85% 50%;
        will-change: transform;
      }
      .tag-peak {
        background: var(--sk-acc);
        color: var(--sk-on-pri, #ffffff);
        box-shadow: 2.5px 2.5px 0 var(--sk-ink);
      }
      .tag-delta.up { box-shadow: 2.5px 2.5px 0 var(--sk-acc); }
      .tag-delta.down { box-shadow: 2.5px 2.5px 0 var(--sk-green); }
      .tag-delta.flat { box-shadow: 2.5px 2.5px 0 var(--sk-soft); color: var(--sk-dim); }
      .tag-over {
        background: var(--sk-ink);
        color: var(--sk-card);
        box-shadow: 2.5px 2.5px 0 var(--sk-acc);
      }

      /* ─── Row 2: Hero Metric + Sub Pill ─── */
      .hero {
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 8px;
        min-height: 30px;
      }
      .val-wrap {
        display: inline-flex;
        align-items: baseline;
        gap: 3px;
        min-width: 0;
        transform-origin: 14% 70%;
        will-change: transform;
      }
      .val-num {
        font: italic 900 24px/1.02 "Avenir Next", "Nunito", -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
        font-variant-numeric: tabular-nums;
        letter-spacing: -0.025em;
        color: var(--sk-ink);
        white-space: nowrap;
      }
      :host([compact]) .val-num { font-size: 21px; }
      .card.is-peak .val-num { color: var(--sk-acc); }
      .card.lv0 .val-num { color: var(--sk-dim); }
      .val-unit {
        font: italic 800 12.5px/1 "Avenir Next", "Nunito", -apple-system, "Segoe UI", sans-serif;
        color: var(--sk-dim);
        white-space: nowrap;
      }

      .hero-right {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 3px;
        min-width: 0;
      }
      .sub-pill {
        display: inline-flex;
        align-items: center;
        padding: 2px 8px;
        border: 1.8px solid var(--sk-ink);
        border-radius: 999px;
        background: var(--sk-surface, var(--sk-card));
        color: var(--sk-ink);
        box-shadow: 2px 2px 0 var(--sk-soft);
        font-size: 11px;
        font-weight: 800;
        line-height: 1.25;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
      .card.lv0 .sub-pill {
        border-color: var(--sk-track);
        color: var(--sk-dim);
        box-shadow: none;
      }
      .card.lv1 .sub-pill { background: var(--sk-surface, #f4f3ff); }
      .card.is-peak .sub-pill { box-shadow: 2px 2px 0 var(--sk-acc); }

      .meta-txt {
        font-size: 10.5px;
        font-weight: 700;
        line-height: 1.15;
        color: var(--sk-dim);
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .meta-delta {
        display: inline-block;
        margin-left: 4px;
        font-weight: 800;
        color: var(--sk-ink);
      }
      .meta-delta.up { color: var(--sk-acc); }
      .meta-delta.down { color: var(--sk-green); }

      /* ─── Row 3: High-DPI Cel-Shaded Mini Rhythm / Sparkline Canvas ─── */
      .spark-box {
        position: relative;
        width: 100%;
        height: 36px;
        border-radius: 8px;
        padding: 2px 0 0;
      }
      canvas.spark-cv {
        display: block;
        width: 100%;
        height: 100%;
        pointer-events: none;
      }

      /* ─── Row 4: Stacked Cel Composition Meter + Micro Breakdown ─── */
      .meter-wrap {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin-top: auto;
      }
      .meter-track {
        position: relative;
        width: 100%;
        height: 12px;
        border: 2px solid var(--sk-ink);
        border-radius: 999px;
        background: var(--sk-card);
        box-shadow: 2px 2.5px 0 var(--sk-soft);
        overflow: hidden;
        will-change: transform;
        transform-origin: 50% 50%;
      }
      .card.lv0 .meter-track {
        border-color: var(--sk-track);
        box-shadow: none;
      }
      .card.lv0 .meter-track::before {
        content: "";
        position: absolute;
        inset: 1px;
        border-radius: 999px;
        background-color: var(--sk-track);
        -webkit-mask: ${HATCH_SVG} repeat;
        mask: ${HATCH_SVG} repeat;
      }
      .card.is-active .meter-track,
      .card.is-selected .meter-track {
        box-shadow: 2px 2.5px 0 var(--sk-acc);
      }

      .meter-fill {
        position: relative;
        display: flex;
        align-items: stretch;
        height: 100%;
        width: 0%;
        border-radius: 999px;
        overflow: hidden;
        will-change: width;
      }
      .meter-fill.has-edge {
        border-right: 2px solid var(--sk-ink);
        border-radius: 999px 3px 3px 999px;
      }
      .meter-fill::before,
      .meter-fill::after {
        content: "";
        position: absolute;
        top: 1.5px;
        left: 8px;
        width: 8px;
        height: 3.5px;
        border-radius: 2px;
        background: #ffffff;
        transform: skewX(-28deg);
        pointer-events: none;
        z-index: 2;
      }
      .meter-fill::after {
        left: 20px;
        width: 4.5px;
      }
      .meter-fill.is-tiny::before,
      .meter-fill.is-tiny::after {
        display: none;
      }

      .meter-seg {
        display: block;
        height: 100%;
        min-width: 3px;
        background: var(--seg-col, var(--sk-pri));
      }
      .meter-seg + .meter-seg {
        border-left: 1.8px solid var(--sk-ink);
      }

      .target-mark {
        position: absolute;
        top: -1px;
        bottom: -1px;
        width: 2.2px;
        margin-left: -1.1px;
        background: var(--sk-ink);
        box-shadow: 0 0 0 1px var(--sk-card);
        z-index: 3;
        pointer-events: none;
      }
      .card.is-over .target-mark {
        background: var(--sk-acc);
      }

      .seg-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 3px 7px;
        min-height: 15px;
      }
      .seg-item {
        display: inline-flex;
        align-items: center;
        gap: 3.5px;
        font-size: 10.5px;
        font-weight: 800;
        line-height: 1.2;
        color: var(--sk-dim);
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
      .seg-item b {
        color: var(--sk-ink);
        font-weight: 800;
      }
      .seg-dot {
        flex: none;
        width: 8px;
        height: 8px;
        border: 1.5px solid var(--sk-ink);
        border-radius: 2.5px;
        background: var(--seg-col, var(--sk-pri));
      }

      /* ─── Bottom Legend Strip (matches <sakuga-heatmap>) ─── */
      .footer {
        display: flex;
        align-items: center;
        justify-content: center;
        flex-wrap: wrap;
        gap: 8px 16px;
        margin-top: 13px;
        padding-top: 2px;
      }
      .footer[hidden] { display: none; }
      .leg-left {
        display: inline-flex;
        align-items: center;
        flex-wrap: wrap;
        justify-content: center;
        gap: 6px 12px;
        font-size: 11.5px;
        font-weight: 700;
        color: var(--sk-dim);
      }
      .leg-seg {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: 11.5px;
        font-weight: 800;
        color: var(--sk-ink);
      }
      .leg-target {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: 11px;
        font-weight: 800;
        color: var(--sk-dim);
      }
      .leg-target-bar {
        display: inline-block;
        width: 2.4px;
        height: 12px;
        border-radius: 1px;
        background: var(--sk-acc);
      }

      .legend {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: 11.5px;
        font-weight: 800;
        color: var(--sk-ink);
        font-variant-numeric: tabular-nums;
      }
      .swatch {
        position: relative;
        display: inline-block;
        width: 14px;
        height: 14px;
        border-radius: 4px;
        vertical-align: middle;
      }
      .swatch.lv0 { background: var(--sk-card); border: 1.8px solid var(--sk-track); }
      .swatch.lv1 { background: var(--sk-soft); border: 1.8px solid var(--sk-ink); }
      .swatch.lv2 { background: var(--sk-pri); border: 1.8px solid var(--sk-ink); }
      .swatch.lv3 { background: var(--sk-acc); border: 1.8px solid var(--sk-ink); box-shadow: 1.5px 1.5px 0 var(--sk-ink); }
      .legend-range { margin-left: 3px; color: var(--sk-ink); font-weight: 800; }

      /* ─── Manga Speech-Bubble Inspector Callout ─── */
      .callout {
        position: absolute;
        top: 0;
        left: 0;
        z-index: 22;
        min-width: 168px;
        max-width: min(268px, calc(100% - 12px));
        padding: 7px 11px;
        border: 2.5px solid var(--sk-ink);
        border-radius: 11px;
        background: var(--sk-card);
        color: var(--sk-ink);
        box-shadow: 4px 5px 0 var(--sk-soft);
        font-size: 11.5px;
        font-weight: 700;
        line-height: 1.25;
        font-variant-numeric: tabular-nums;
        pointer-events: none;
        will-change: transform;
        transform-origin: var(--tail-x, 50%) 115%;
        transform: scale(0);
      }
      .callout.is-pinned {
        box-shadow: 4px 5px 0 var(--sk-acc);
      }
      .callout::after {
        content: "";
        position: absolute;
        left: var(--tail-x, 50%);
        top: 100%;
        margin-left: -7px;
        border: 7px solid transparent;
        border-top: 9px solid var(--sk-ink);
      }
      .callout::before {
        content: "";
        position: absolute;
        left: var(--tail-x, 50%);
        top: calc(100% - 3.5px);
        margin-left: -4.5px;
        border: 4.5px solid transparent;
        border-top: 6.5px solid var(--sk-card);
        z-index: 1;
      }
      .callout.below {
        transform-origin: var(--tail-x, 50%) -15%;
      }
      .callout.below::after {
        top: auto;
        bottom: 100%;
        border-top-color: transparent;
        border-bottom: 9px solid var(--sk-ink);
      }
      .callout.below::before {
        top: auto;
        bottom: calc(100% - 3.5px);
        border-top-color: transparent;
        border-bottom: 6.5px solid var(--sk-card);
      }

      .c-head {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 10px;
      }
      .c-title {
        font-weight: 900;
        color: var(--sk-ink);
        white-space: nowrap;
      }
      .c-val {
        font: italic 900 14.5px/1.05 "Avenir Next", "Nunito", -apple-system, "Segoe UI", sans-serif;
        color: var(--sk-pri);
        white-space: nowrap;
      }
      .c-val.is-peak { color: var(--sk-acc); }
      .c-sub {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 5px;
        margin-top: 4px;
        font-size: 11px;
        font-weight: 700;
        color: var(--sk-dim);
      }
      .c-chip {
        display: inline-flex;
        align-items: center;
        padding: 1px 6px;
        border: 1.6px solid var(--sk-ink);
        border-radius: 999px;
        background: var(--sk-surface, var(--sk-card));
        color: var(--sk-ink);
        font-size: 10.5px;
        font-weight: 800;
      }
      .c-chip.is-acc {
        background: var(--sk-acc);
        color: var(--sk-on-pri, #ffffff);
      }
      .c-rows {
        display: flex;
        flex-direction: column;
        gap: 2px;
        margin-top: 5px;
        padding-top: 5px;
        border-top: 1.6px solid var(--sk-track);
      }
      .c-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        font-size: 11px;
      }
      .c-lbl {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        color: var(--sk-dim);
        font-weight: 700;
        white-space: nowrap;
      }
      .c-rv {
        font-weight: 800;
        color: var(--sk-ink);
        white-space: nowrap;
      }
      .c-pct {
        color: var(--sk-dim);
        font-weight: 700;
        margin-left: 4px;
        font-size: 10.5px;
      }

      @container (max-width: 460px) {
        .deck { gap: 11px; }
        .card { flex: 1 1 100%; max-width: 100%; }
      }
      @media (max-width: 440px) {
        .deck { gap: 11px; }
        .card { flex: 1 1 100%; max-width: 100%; padding: 14px 12px 11px; }
        .callout { font-size: 11.5px; padding: 7px 10px; }
      }
    `;

    constructor() {
      super();
      this._items = null;
      this.seq = 0;
      this.cards = [];
      this.pinnedIdx = -1;
      this.activeIdx = -1;
      this.peakIdx = -1;
      this.totalSum = 0;
      this.maxVal = 0;
      this.scaleMax = 1;
      this.globalSparkMax = 1;
      this._pal = null;
      this._palSig = '';
      this._ro = null;
      this._mo = null;
      this._needsSparkDraw = false;
    }

    get unit() { return this.getAttribute('unit') ?? ''; }
    set unit(v) { this._setAttr('unit', v); }

    get scale() { return this.getAttribute('scale') === 'share' ? 'share' : 'max'; }
    set scale(v) { this._setAttr('scale', v === 'share' ? 'share' : 'max'); }

    get target() {
      const n = Number(this.getAttribute('target'));
      return Number.isFinite(n) && n > 0 ? n : 0;
    }
    set target(v) {
      const n = Number(v);
      this._setAttr('target', Number.isFinite(n) && n > 0 ? String(n) : null);
    }

    get targetLabel() { return this.getAttribute('target-label') || ''; }
    set targetLabel(v) { this._setAttr('target-label', v); }

    get peakLabel() { return this.getAttribute('peak-label') || 'PEAK'; }
    set peakLabel(v) { this._setAttr('peak-label', v); }

    get emptyText() { return this.getAttribute('empty-text') || 'No monthly data yet'; }
    set emptyText(v) { this._setAttr('empty-text', v); }

    get legendHint() { return this.getAttribute('legend-hint') || ''; }
    set legendHint(v) { this._setAttr('legend-hint', v); }

    get zeroText() { return this.getAttribute('zero-text') || '0'; }
    set zeroText(v) { this._setAttr('zero-text', v); }

    get shareLabel() { return this.getAttribute('share-label') || 'share'; }
    set shareLabel(v) { this._setAttr('share-label', v); }

    get compact() { return this.hasAttribute('compact'); }
    set compact(v) { this.toggleAttribute('compact', !!v); }

    get showLegend() { return this.getAttribute('show-legend') !== 'false'; }
    set showLegend(v) { this.setAttribute('show-legend', v ? 'true' : 'false'); }

    get selected() { return this.pinnedIdx; }
    set selected(v) {
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0) {
        if (this.ready) this.clearSelection();
        else this.removeAttribute('selected');
        return;
      }
      const idx = Math.trunc(n);
      if (this.ready) this.select(idx);
      else this.setAttribute('selected', String(idx));
    }

    get items() { return this._items || []; }
    set items(list) {
      this._items = Array.isArray(list) ? list.slice() : [];
      if (this.ready) this.rebuild(true);
    }

    _setAttr(name, v) {
      if (v === null || v === undefined || v === '') this.removeAttribute(name);
      else this.setAttribute(name, String(v));
    }

    attributeChangedCallback(name, oldV, newV) {
      if (oldV === newV) return;
      if (name === 'data') {
        try {
          const parsed = newV ? JSON.parse(newV) : [];
          this._items = Array.isArray(parsed) ? parsed : [];
        } catch {
          this._items = [];
        }
        if (this.ready) this.rebuild(true);
        return;
      }
      if (name === 'selected' && this.ready) {
        const n = newV === null || newV === '' ? -1 : Math.trunc(Number(newV));
        if (!Number.isFinite(n) || n < 0) {
          if (this.pinnedIdx >= 0) this.clearSelection(true);
        } else if (n !== this.pinnedIdx && n < this.cards.length) {
          this.select(n, { silent: true });
        }
        return;
      }
      if (name === 'compact') {
        if (this.ready) this._scheduleSparkRedraw();
        return;
      }
      if (this.ready) this.rebuild(false);
    }

    render() {
      return `<div class="wrap" part="container"></div>`;
    }

    setup() {
      this.wrap = this.$('.wrap');
      this.back = this.backLayer();
      this.tipEl = null;
      this.tipS = new Spring(0, 480, 15);
      this.tipBelow = false;

      this._onDocDown = (e) => {
        if (this.pinnedIdx < 0) return;
        if (!e.composedPath().includes(this)) this.clearSelection();
      };
      document.addEventListener('pointerdown', this._onDocDown);

      if (typeof ResizeObserver !== 'undefined') {
        this._ro = new ResizeObserver(() => {
          this._needsSparkDraw = true;
          if (this.activeIdx >= 0) this._positionCallout(this.activeIdx);
        });
        this._ro.observe(this.wrap);
      }

      if (typeof MutationObserver !== 'undefined') {
        this._mo = new MutationObserver(() => {
          this._palSig = '';
          this._needsSparkDraw = true;
        });
        this._mo.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['data-theme', 'class', 'style'],
        });
      }

      if (this._items === null) {
        const raw = this.getAttribute('data');
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            this._items = Array.isArray(parsed) ? parsed : [];
          } catch {
            this._items = [];
          }
        } else {
          this._items = [];
        }
      }
      this.rebuild(true);
    }

    disconnectedCallback() {
      super.disconnectedCallback();
      this.seq++;
      if (this._onDocDown) document.removeEventListener('pointerdown', this._onDocDown);
      if (this._ro) { this._ro.disconnect(); this._ro = null; }
      if (this._mo) { this._mo.disconnect(); this._mo = null; }
    }

    _readPalette() {
      const cs = getComputedStyle(this);
      const get = (v, fb) => (cs.getPropertyValue(v) || '').trim() || fb;
      const pal = {
        card:   get('--sk-card', '#ffffff'),
        ink:    get('--sk-ink', '#1d1a4a'),
        dim:    get('--sk-dim', '#8580b0'),
        soft:   get('--sk-soft', '#b8b3ff'),
        pri:    get('--sk-pri', '#8f8df7'),
        acc:    get('--sk-acc', '#ff5fa8'),
        track:  get('--sk-track', '#c9cbe0'),
        blue:   get('--sk-blue', TONE_FALLBACK_HEX.blue),
        purple: get('--sk-purple', TONE_FALLBACK_HEX.purple),
        orange: get('--sk-amber', TONE_FALLBACK_HEX.orange),
        amber:  get('--sk-amber', TONE_FALLBACK_HEX.amber),
        green:  get('--sk-green', TONE_FALLBACK_HEX.green),
        cyan:   get('--sk-cyan', TONE_FALLBACK_HEX.cyan),
        red:    get('--sk-red', TONE_FALLBACK_HEX.red),
      };
      const sig = `${pal.card}|${pal.ink}|${pal.pri}|${pal.acc}|${pal.track}|${pal.blue}`;
      const changed = sig !== this._palSig;
      this._pal = pal;
      this._palSig = sig;
      return changed;
    }

    _resolveCanvasTone(tone, fallbackKey = 'pri') {
      const p = this._pal || (this._readPalette(), this._pal);
      const key = String(tone || '').trim().toLowerCase();
      if (!key) return p[fallbackKey] || p.pri;
      if (p[key]) return p[key];
      if (/^(#|rgb|hsl)/i.test(key)) return String(tone).trim();
      return p[fallbackKey] || p.pri;
    }

    _scheduleSparkRedraw() {
      this._needsSparkDraw = true;
    }

    formatValue(item) {
      if (item.valueText != null && item.valueText !== '') {
        return { text: String(item.valueText), unit: '' };
      }
      const v = Number(item.value) || 0;
      if (!(v > 0) && this.hasAttribute('zero-text')) {
        return { text: this.zeroText, unit: '' };
      }
      return { text: fmtNum(v), unit: this.unit };
    }

    formatFullValue(item) {
      const f = this.formatValue(item);
      return f.unit ? `${f.text}${f.unit.startsWith(' ') ? f.unit : ' ' + f.unit}` : f.text;
    }

    // ─── Public API ───
    replay() {
      if (!this.ready || !this.cards.length) return;
      this.rebuild(true);
    }

    select(index, opts = {}) {
      if (!this.ready || !this.cards.length) return;
      const i = clamp(Math.trunc(Number(index)), 0, this.cards.length - 1);
      if (!Number.isFinite(i)) return;
      this._activatePin(i, !opts.silent);
    }

    clearSelection(silent = false) {
      const hadPin = this.pinnedIdx >= 0;
      if (hadPin && this.cards[this.pinnedIdx]) {
        const prev = this.cards[this.pinnedIdx];
        prev.btn.classList.remove('is-selected');
        prev.btn.setAttribute('aria-pressed', 'false');
      }
      this.pinnedIdx = -1;
      if (this.hasAttribute('selected')) this.removeAttribute('selected');
      this._clearCallout();
      if (hadPin && !silent) {
        const detail = { index: -1, item: null, ratio: 0, share: 0, isPeak: false, pinned: false };
        this.emit('select', detail);
        this.emit('change', detail);
      }
    }

    impact(index) {
      if (!this.ready || !this.cards.length) return;
      const targetIdx = index !== undefined
        ? clamp(Math.trunc(Number(index)), 0, this.cards.length - 1)
        : (this.pinnedIdx >= 0 ? this.pinnedIdx : (this.peakIdx >= 0 ? this.peakIdx : 0));
      const c = this.cards[targetIdx];
      if (!c) return;
      this._firePeakImpact(c, true);
    }

    // ─── Build DOM & Springs ───
    rebuild(animate) {
      const seq = ++this.seq;
      const list = this._items || [];
      this.cards = [];
      this.tipEl = null;
      this.tipS.x = 0; this.tipS.v = 0; this.tipS.to = 0;
      this.tipBelow = false;
      this.activeIdx = -1;
      this.pinnedIdx = -1;
      this.peakIdx = -1;

      if (!list.length) {
        this.wrap.innerHTML = `<div class="empty" part="empty">${esc(this.emptyText)}</div>`;
        return;
      }

      const target = this.target;
      const isSingle = list.length === 1;
      let maxVal = 0;
      let peakIdx = -1;
      let totalSum = 0;
      let globalSparkMax = 0;
      let anySpark = false;
      const uniqueSegments = new Map();

      const prepared = list.map((raw, i) => {
        const item = raw && typeof raw === 'object' ? raw : { value: 0 };
        const value = Math.max(0, Number(item.value) || 0);
        totalSum += value;
        if (value > maxVal) { maxVal = value; peakIdx = i; }
        const period = parsePeriod(item, i);
        const segments = normalizeSegments(item.segments);
        for (const sg of segments) {
          if (!uniqueSegments.has(sg.label)) uniqueSegments.set(sg.label, sg.css);
        }
        const spark = normalizeSpark(item.spark);
        if (spark.length) {
          anySpark = true;
          for (const pt of spark) {
            if (pt.value > globalSparkMax) globalSparkMax = pt.value;
          }
        }
        return { raw: item, value, period, segments, spark };
      });

      // Only crown #1 PEAK automatically when comparing 2+ periods (or if item.peak === true)
      const explicitPeakIdx = prepared.findIndex((p) => p.raw.peak === true);
      if (explicitPeakIdx >= 0) {
        peakIdx = explicitPeakIdx;
      } else if (isSingle || !(maxVal > 0)) {
        peakIdx = -1;
      }

      this.peakIdx = peakIdx;
      this.maxVal = maxVal;
      this.totalSum = totalSum;
      const scaleMax = Math.max(1e-6, target > 0 ? Math.max(maxVal, target) : (maxVal > 0 ? maxVal : 1));
      this.scaleMax = scaleMax;
      this.globalSparkMax = Math.max(1e-6, globalSparkMax);

      const scaleMode = this.scale;
      const unitTrim = this.unit.trim();
      const targetMarkPct = target > 0 ? clamp((target / scaleMax) * 100, 8, 96) : 0;

      const cardsHtml = prepared.map((p, i) => {
        const item = p.raw;
        const denom = item.max != null && Number(item.max) > 0 ? Number(item.max) : scaleMax;
        const ratio = clamp(p.value / denom, 0, 1);
        const share = totalSum > 0 ? (p.value / totalSum) * 100 : 0;
        const isPeak = i === peakIdx;
        const isZero = !(p.value > 0);
        const isOver = target > 0 && p.value >= target;
        const lv = isPeak ? 3 : levelOf(p.value, scaleMax, isSingle && target <= 0);
        const fillTarget = isZero
          ? 0
          : (scaleMode === 'share' ? 1 : clamp(Math.max(0.11, ratio), 0, 1));

        const fv = this.formatValue(item);
        const deltaStr = item.delta != null && item.delta !== '' ? String(item.delta) : '';
        const deltaTone = resolveDeltaTone(deltaStr, item.deltaTone);

        // Header right stamp: PEAK takes priority; otherwise delta stamp
        let tagHtml = '';
        let inlineDeltaHtml = '';
        if (isPeak) {
          tagHtml = `<span class="tag tag-peak" part="peak-badge">★ ${esc(this.peakLabel)}</span>`;
          if (deltaStr) {
            inlineDeltaHtml = `<span class="meta-delta ${esc(deltaTone)}">${esc(deltaStr)}</span>`;
          }
        } else if (deltaStr) {
          tagHtml = `<span class="tag tag-delta ${esc(deltaTone)}" part="delta">${esc(deltaStr)}</span>`;
        }

        // Stacked meter inner HTML
        let meterInner = '';
        if (p.segments.length && !isZero) {
          const nonZeroSegs = p.segments.filter((sg) => sg.value > 0);
          const segSum = nonZeroSegs.reduce((s, sg) => s + sg.value, 0) || p.value;
          meterInner = nonZeroSegs.map((sg) => {
            const pct = (sg.value / segSum) * 100;
            return `<i class="meter-seg" style="flex:${pct.toFixed(3)} 0 0;--seg-col:${esc(sg.css)}"></i>`;
          }).join('');
        } else if (!isZero) {
          const singleCol = item.tone
            ? resolveToneCss(item.tone, 'pri')
            : (lv === 3 ? 'var(--sk-acc)' : lv === 2 ? 'var(--sk-pri)' : 'var(--sk-soft)');
          meterInner = `<i class="meter-seg" style="flex:1 0 0;--seg-col:${esc(singleCol)}"></i>`;
        }

        const targetMarkHtml = target > 0 && scaleMode === 'max'
          ? `<span class="target-mark" style="left:${targetMarkPct.toFixed(2)}%" aria-hidden="true"></span>`
          : '';

        // Micro segment chips under the bar (keep clean & uncluttered: only non-zero segments)
        let segRowHtml = '';
        if (p.segments.length) {
          const nonZero = p.segments.filter((sg) => sg.value > 0);
          if (nonZero.length) {
            segRowHtml = `<div class="seg-row">${nonZero.map((sg) =>
              `<span class="seg-item"><i class="seg-dot" style="--seg-col:${esc(sg.css)}"></i>${esc(sg.label)} <b>${esc(fmtValCompact(sg.value))}${esc(unitTrim)}</b></span>`
            ).join('')}</div>`;
          } else {
            segRowHtml = `<div class="seg-row"><span class="seg-item">${esc(item.sub ? '—' : '0' + unitTrim)}</span></div>`;
          }
        } else if (totalSum > 0 && !isSingle) {
          segRowHtml = `<div class="seg-row"><span class="seg-item">${esc(this.shareLabel)} <b>${Math.round(share)}%</b></span></div>`;
        }

        const metaStr = item.meta != null && item.meta !== '' ? String(item.meta) : '';
        const metaRowHtml = (metaStr || inlineDeltaHtml)
          ? `<span class="meta-txt">${esc(metaStr)}${inlineDeltaHtml}</span>`
          : '';

        const sparkHtml = anySpark
          ? `<div class="spark-box" part="spark"><canvas class="spark-cv" aria-hidden="true"></canvas></div>`
          : '';

        const ariaParts = [
          p.period.year && !p.period.label.includes(p.period.year) ? `${p.period.year} ${p.period.label}` : p.period.label,
          this.formatFullValue(item),
          item.sub || '',
          isPeak ? this.peakLabel : '',
        ].filter(Boolean);

        const cls = [
          'card',
          `lv${lv}`,
          isPeak ? 'is-peak' : '',
          isZero ? 'is-zero' : '',
          isOver ? 'is-over' : '',
        ].filter(Boolean).join(' ');

        return `<button type="button" class="${cls}" part="card" data-idx="${i}" aria-label="${esc(ariaParts.join(' · '))}" aria-pressed="false">`
          + `<span class="bg-layer" aria-hidden="true"><span class="top-bar"></span><span class="tone-dots"></span></span>`
          + `<span class="head" part="head">`
          + `<span class="period">`
          + `<span class="stamp" part="stamp">${esc(p.period.badge)}</span>`
          + `<span class="period-txt">`
          + `<span class="p-title">${esc(p.period.label)}</span>`
          + (p.period.year ? `<span class="p-year">${esc(p.period.year)}</span>` : '')
          + `</span></span>`
          + tagHtml
          + `</span>`
          + `<span class="hero">`
          + `<span class="val-wrap" part="value"><span class="val-num">${esc(fv.text)}</span>${fv.unit ? `<span class="val-unit">${esc(fv.unit)}</span>` : ''}</span>`
          + `<span class="hero-right">`
          + (item.sub ? `<span class="sub-pill" part="sub">${esc(item.sub)}</span>` : '')
          + metaRowHtml
          + `</span></span>`
          + sparkHtml
          + `<span class="meter-wrap">`
          + `<span class="meter-track" part="track">`
          + `<span class="meter-fill" part="fill">${meterInner}</span>`
          + targetMarkHtml
          + `</span>`
          + segRowHtml
          + `</span>`
          + `</button>`;
      }).join('');

      // Bottom legend strip (auto segment keys + 4-level intensity swatches matching <sakuga-heatmap>)
      const segKeys = [...uniqueSegments.entries()].map(([lbl, css]) =>
        `<span class="leg-seg"><i class="seg-dot" style="--seg-col:${esc(css)}"></i>${esc(lbl)}</span>`
      ).join('');
      const targetKey = target > 0 && scaleMode === 'max'
        ? `<span class="leg-target"><i class="leg-target-bar" aria-hidden="true"></i>${esc(this.targetLabel || `${fmtNum(target)}${unitTrim}`)}</span>`
        : '';
      const hintTxt = !segKeys && this.legendHint ? `<span>${esc(this.legendHint)}</span>` : '';
      const maxLabel = maxVal > 0 ? fmtValCompact(maxVal) : '0';
      const unitGap = unitTrim ? ` ${unitTrim}` : '';

      const footerHtml = `<div class="footer" part="legend"${this.showLegend ? '' : ' hidden'}>`
        + (segKeys || targetKey || hintTxt ? `<div class="leg-left">${segKeys}${targetKey}${hintTxt}</div>` : '')
        + `<div class="legend" aria-label="Intensity scale 0 to ${esc(maxLabel)}${esc(unitGap)}">`
        + `<span class="swatch lv0" aria-hidden="true"></span>`
        + `<span class="swatch lv1" aria-hidden="true"></span>`
        + `<span class="swatch lv2" aria-hidden="true"></span>`
        + `<span class="swatch lv3" aria-hidden="true"></span>`
        + `<span class="legend-range">0 → ${esc(maxLabel)}${esc(unitGap)}</span>`
        + `</div></div>`;

      this.wrap.innerHTML = `<div class="callout" role="tooltip" part="callout" aria-hidden="true"></div>`
        + `<div class="deck" role="list">${cardsHtml}</div>`
        + footerHtml;

      this.tipEl = this.$('.callout');
      const btns = this.$$('.card');
      const calm = fx.calm || !animate;

      this.cards = btns.map((btn, i) => {
        const p = prepared[i];
        const denom = p.raw.max != null && Number(p.raw.max) > 0 ? Number(p.raw.max) : scaleMax;
        const ratio = clamp(p.value / denom, 0, 1);
        const share = totalSum > 0 ? (p.value / totalSum) * 100 : 0;
        const isPeak = i === peakIdx;
        const isZero = !(p.value > 0);
        const lv = isPeak ? 3 : levelOf(p.value, scaleMax, isSingle && target <= 0);
        const fillTarget = isZero
          ? 0
          : (scaleMode === 'share' ? 1 : clamp(Math.max(0.11, ratio), 0, 1));

        const entryS = new Spring(calm ? 1 : 0.86, 480, 19);
        entryS.to = calm ? 1 : 0.86;
        const liftS = new Spring(calm ? 0 : 10, 400, 18);
        liftS.to = calm ? 0 : 10;
        const tiltS = new Spring(0, 340, 15);
        const pressS = new Spring(1, 520, 15);
        const valS = new Spring(1, 460, 14);
        const tagS = new Spring(1, 460, 13);
        const barS = new Spring(calm ? fillTarget : 0, 300, 16);
        barS.to = calm ? fillTarget : 0;
        const trackPopS = new Spring(1, 480, 14);
        const sparkS = new Spring(calm ? 1 : 0, 260, 15);
        sparkS.to = calm ? 1 : 0;

        return {
          idx: i,
          btn,
          valWrap: btn.querySelector('.val-wrap'),
          tagEl: btn.querySelector('.tag'),
          trackEl: btn.querySelector('.meter-track'),
          fillEl: btn.querySelector('.meter-fill'),
          cv: btn.querySelector('canvas.spark-cv'),
          item: p.raw,
          period: p.period,
          value: p.value,
          ratio,
          share,
          lv,
          isPeak,
          isZero,
          fillTarget,
          segments: p.segments,
          spark: p.spark,
          entryS,
          liftS,
          tiltS,
          pressS,
          valS,
          tagS,
          barS,
          trackPopS,
          sparkS,
          lastSparkP: -1,
        };
      });

      this._readPalette();
      this._bindEvents();
      this._syncVisuals(0);
      this._drawAllSparks(true);

      // Apply initial `selected` attribute if present
      const initSelRaw = this.getAttribute('selected');
      if (initSelRaw !== null && initSelRaw !== '') {
        const initIdx = Math.trunc(Number(initSelRaw));
        if (Number.isFinite(initIdx) && initIdx >= 0 && initIdx < this.cards.length) {
          this.pinnedIdx = initIdx;
          this.activeIdx = initIdx;
          this.cards[initIdx].btn.classList.add('is-selected', 'is-active');
          this.cards[initIdx].btn.setAttribute('aria-pressed', 'true');
        }
      }

      if (calm) return;

      // Staggered spring entrance wave via shared SakugaFX clock (capped so 12 cards stay snappy)
      const stepMs = list.length > 1 ? Math.min(55, Math.round(320 / (list.length - 1))) : 0;
      this.cards.forEach((c, i) => {
        later(i * stepMs, () => {
          if (seq !== this.seq || !this.isConnected) return;
          c.entryS.to = 1;
          c.entryS.v = 1.9;
          c.liftS.to = this.activeIdx === i ? -4 : 0;
          c.tiltS.x = (i % 2 === 0 ? -1.15 : 1.15);
          c.tiltS.to = 0;
          c.barS.to = c.fillTarget;
          c.sparkS.to = 1;
          if (!c.isZero) c.sparkS.v = 1.6;

          if (c.lv >= 2) {
            later(95, () => {
              if (seq !== this.seq || !this.isConnected) return;
              const b = at(c.btn, 0.5, 1);
              if (b.w <= 0) return;
              const side = i % 2 === 0 ? -1 : 1;
              puff(b.x + side * (b.w * 0.36), b.y - 2, {
                size: 5.5, n: 3, vx: side * 14, vy: -8, life: 0.44,
              });
            });
          }

          if (c.isPeak) {
            later(115, () => {
              if (seq !== this.seq || !this.isConnected) return;
              const corner = at(c.btn, 1, 0);
              if (corner.w <= 0 || corner.h <= 0) return;
              lines(corner.x - 16, corner.y + 8, { n: 5, dir: -Math.PI / 2, len: 28, spread: 18, life: 0.3 });
              ticks(corner.x + 2, corner.y + 4, { dir: -0.62, n: 3, r: 6, len: 13, fan: 0.42, life: 0.42 });
              later(55, () => {
                if (seq !== this.seq || !this.isConnected) return;
                const q = at(c.btn, 1, 0);
                if (q.w > 0) kira(q.x - 14, q.y - 10, { r: 11, life: 0.58 });
              });
            });
          }
        });
      });
    }

    _bindEvents() {
      this.cards.forEach((c, i) => {
        const btn = c.btn;
        btn.addEventListener('pointerdown', (e) => {
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          btn.classList.add('is-down');
          if (!fx.calm) {
            c.pressS.to = 0.91;
            c.liftS.to = 2;
          }
        });
        const releasePress = () => {
          btn.classList.remove('is-down');
          c.pressS.to = 1;
          c.liftS.to = (this.activeIdx === i || this.pinnedIdx === i) ? -4 : 0;
        };
        for (const ev of ['pointerup', 'pointercancel']) {
          btn.addEventListener(ev, releasePress);
        }
        btn.addEventListener('pointerenter', (e) => {
          if (e.pointerType !== 'mouse') return;
          this._focusCard(i, false);
        });
        btn.addEventListener('pointerleave', (e) => {
          if (e.pointerType !== 'mouse') return;
          releasePress();
          this._leaveCard(i);
        });
        btn.addEventListener('focus', () => this._focusCard(i, true));
        btn.addEventListener('blur', () => {
          releasePress();
          this._leaveCard(i);
        });
        btn.addEventListener('click', () => this._clickCard(i));
        btn.addEventListener('keydown', (e) => {
          if (e.key === 'Escape') {
            this.clearSelection();
            return;
          }
          if (e.key === 'Home') {
            e.preventDefault();
            this.cards[0]?.btn.focus();
            return;
          }
          if (e.key === 'End') {
            e.preventDefault();
            this.cards[this.cards.length - 1]?.btn.focus();
            return;
          }
          const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1 }[e.key];
          if (!step) return;
          e.preventDefault();
          const next = (i + step + this.cards.length) % this.cards.length;
          this.cards[next].btn.focus();
        });
      });
    }

    _focusCard(i, quietFx) {
      const prev = this.activeIdx;
      if (prev >= 0 && prev !== i && this.cards[prev]) {
        this.cards[prev].btn.classList.remove('is-active');
        if (this.pinnedIdx !== prev) this.cards[prev].liftS.to = 0;
      }
      this.activeIdx = i;
      const c = this.cards[i];
      if (!c) return;
      c.btn.classList.add('is-active');
      if (fx.calm) {
        c.liftS.x = -3; c.liftS.to = -3; c.liftS.v = 0;
      } else {
        c.liftS.to = -4;
        if (prev !== i) {
          c.pressS.x = Math.min(c.pressS.x, 0.97);
          c.pressS.v = Math.max(c.pressS.v, 2.2);
          if (!quietFx && c.lv >= 2) {
            const q = at(c.btn, 1, 0);
            if (q.w > 0) {
              ticks(q.x + 2, q.y + 4, { dir: -0.62, n: 2, r: 5, len: 10, fan: 0.38, life: 0.34 });
            }
          }
        }
      }
      this._showCallout(i, false);
      if (prev !== i) this.emit('hover', { index: i, item: c.item });
    }

    _leaveCard(i) {
      if (this.pinnedIdx >= 0) {
        if (this.activeIdx !== this.pinnedIdx) {
          this._focusCard(this.pinnedIdx, true);
        }
        return;
      }
      if (this.activeIdx === i) {
        this._clearCallout();
        this.emit('hover', { index: -1, item: null });
      }
    }

    _clickCard(i) {
      // Clicking the already-pinned card toggles it off cleanly
      if (this.pinnedIdx === i) {
        this.clearSelection();
        return;
      }
      this._activatePin(i, true);
    }

    _activatePin(i, emitEvents) {
      const c = this.cards[i];
      if (!c) return;
      if (this.pinnedIdx >= 0 && this.cards[this.pinnedIdx]) {
        const prev = this.cards[this.pinnedIdx];
        prev.btn.classList.remove('is-selected', 'is-active');
        prev.btn.setAttribute('aria-pressed', 'false');
        prev.liftS.to = 0;
      }
      this.pinnedIdx = i;
      this.activeIdx = i;
      c.btn.classList.add('is-selected', 'is-active');
      c.btn.setAttribute('aria-pressed', 'true');
      c.liftS.to = -4;
      if (this.getAttribute('selected') !== String(i)) {
        this.setAttribute('selected', String(i));
      }

      this._showCallout(i, true);

      if (!fx.calm) {
        if (c.isZero) {
          c.pressS.x = 0.92;
          c.pressS.v = 3.2;
          c.tiltS.x = -1.2;
          const edge = at(c.btn, 1, 0.5);
          if (edge.w > 0) wob(edge.x + 8, edge.y, { dir: 1, r: 10, life: 0.36 });
        } else if (c.isPeak) {
          this._firePeakImpact(c, false);
        } else {
          this._fireNormalHit(c);
        }
      }

      if (emitEvents) {
        const detail = {
          index: i,
          item: c.item,
          ratio: c.ratio,
          share: Math.round(c.share),
          isPeak: c.isPeak,
          pinned: true,
        };
        this.emit('select', detail);
        this.emit('change', detail);
      }
    }

    _sfxAnchor(c) {
      const box = at(c.btn, 0.5, 0);
      const wrapPos = at(this.wrap, 0, 0);
      const tb = this._tipBox;
      const ox = Math.min(42, box.w * 0.2);
      if (this.tipBelow || !tb) {
        return {
          x: box.x + ox,
          y: Math.max(scrollY + 30, box.y - 26),
        };
      }
      const tipPageTop = wrapPos.y + tb.top;
      return {
        x: box.x + ox,
        y: Math.max(scrollY + 30, tipPageTop - 38),
      };
    }

    _fireNormalHit(c) {
      c.pressS.x = 0.85;
      c.pressS.v = 5.4;
      c.pressS.to = 1;
      c.tiltS.x = -1.6;
      c.valS.x = 0.72;
      c.valS.v = 4.2;
      c.trackPopS.x = 0.84;
      c.trackPopS.v = 4.6;
      if (c.tagEl) {
        c.tagS.x = 0.54;
        c.tagS.v = 5.2;
      }

      const topR = at(c.btn, 1, 0);
      const botL = at(c.btn, 0.08, 1);
      const botR = at(c.btn, 0.92, 1);
      if (topR.w > 0) {
        ticks(topR.x + 2, topR.y + 6, { dir: -0.58, n: 3, r: 6, len: 13, fan: 0.42, life: 0.42 });
        puff(botL.x, botL.y - 2, { size: 6, n: 3, vx: -18, vy: -8, life: 0.48 });
        puff(botR.x, botR.y - 2, { size: 6, n: 3, vx: 18, vy: -8, life: 0.48 });
        const pt = this._sfxAnchor(c);
        sfx('kachi', pt.x, pt.y, { size: 70, rot: -0.09, life: 0.58, ...hollow() });
      }
    }

    _firePeakImpact(c, standalone) {
      const seq = this.seq;
      c.pressS.x = 0.80;
      c.pressS.v = 6.6;
      c.pressS.to = 1;
      c.tiltS.x = -2.4;
      c.valS.x = 0.64;
      c.valS.v = 5.4;
      c.trackPopS.x = 0.78;
      c.trackPopS.v = 5.6;
      if (c.tagEl) {
        c.tagS.x = 0.42;
        c.tagS.v = 6.4;
      }

      // 1-frame cel invert flash on peak hit
      c.btn.classList.add('is-flash');
      later(55, () => {
        if (this.isConnected) c.btn.classList.remove('is-flash');
      });

      const ctr = at(c.btn, 0.5, 0.5);
      const topR = at(c.btn, 1, 0);
      const topL = at(c.btn, 0, 0);
      const botL = at(c.btn, 0.06, 1);
      const botR = at(c.btn, 0.94, 1);
      if (ctr.w > 0 && ctr.h > 0) {
        burst(ctr.x, ctr.y, {
          r: Math.max(76, Math.min(138, Math.max(ctr.w, ctr.h) * 0.56)),
          spikes: 14,
          life: 0.38,
          layer: this.back,
        });
        ticks(topR.x + 2, topR.y + 4, { dir: -0.55, n: 4, r: 8, len: 16, fan: 0.44, life: 0.46 });
        ticks(topL.x - 2, topL.y + 6, { dir: -Math.PI + 0.55, n: 3, r: 7, len: 13, fan: 0.42, life: 0.42 });
        puff(botL.x, botL.y - 2, { size: 7.5, n: 4, vx: -24, vy: -10, life: 0.56 });
        puff(botR.x, botR.y - 2, { size: 7.5, n: 4, vx: 24, vy: -10, life: 0.56 });
        shards(topR.x - 8, topR.y + 6, { n: 5, speed: 165, size: 5, life: 0.62, dir: -0.85, arc: 1.4, grav: 360 });
        const pt = standalone
          ? { x: ctr.x + 14, y: Math.max(scrollY + 34, topR.y - 30) }
          : this._sfxAnchor(c);
        sfx('pon', pt.x, pt.y, { size: 78, rot: 0.08, life: 0.66, ...hollow() });
      }

      later(65, () => {
        if (seq !== this.seq || !this.isConnected) return;
        const qR = at(c.btn, 1, 0);
        const qL = at(c.btn, 0, 1);
        if (qR.w > 0) {
          kira(qR.x - 12, qR.y - 12, { r: 12.5, life: 0.6 });
          kira(qL.x + 10, qL.y + 4, { r: 8.5, life: 0.52 });
        }
      });
    }

    // ─── Manga Speech-Bubble Callout ───
    _showCallout(i, punch) {
      const tip = this.tipEl;
      const c = this.cards[i];
      if (!tip || !c) return;

      const item = c.item;
      const fullTitle = c.period.year && !c.period.label.includes(c.period.year)
        ? `${c.period.year} · ${c.period.label}`
        : c.period.label;
      const valStr = this.formatFullValue(item);
      const sharePct = Math.round(c.share);
      const unitTrim = this.unit.trim();

      const chips = [];
      if (item.sub) chips.push(`<span class="c-chip">${esc(item.sub)}</span>`);
      if (this.cards.length > 1 && this.totalSum > 0) {
        chips.push(`<span class="c-chip${c.isPeak ? ' is-acc' : ''}">${esc(this.shareLabel)} ${sharePct}%</span>`);
      }
      if (item.delta) {
        chips.push(`<span class="c-chip">${esc(item.delta)}</span>`);
      }

      const rows = [];
      if (c.segments.length) {
        const segList = c.value > 0 ? c.segments.filter((sg) => sg.value > 0) : c.segments;
        const segSum = segList.reduce((s, sg) => s + sg.value, 0) || c.value || 1;
        for (const sg of segList) {
          const sp = c.value > 0 ? Math.round((sg.value / segSum) * 100) : 0;
          rows.push(
            `<div class="c-row">`
            + `<span class="c-lbl"><i class="seg-dot" style="--seg-col:${esc(sg.css)}"></i>${esc(sg.label)}</span>`
            + `<span class="c-rv">${esc(fmtNum(sg.value))}${esc(unitTrim ? ' ' + unitTrim : '')}<span class="c-pct">${sp}%</span></span>`
            + `</div>`
          );
        }
      }
      if (Array.isArray(item.details)) {
        for (const d of item.details) {
          if (!d || !d.label) continue;
          const dot = d.tone ? `<i class="seg-dot" style="--seg-col:${esc(resolveToneCss(d.tone, 'pri'))}"></i>` : '';
          rows.push(
            `<div class="c-row">`
            + `<span class="c-lbl">${dot}${esc(d.label)}</span>`
            + `<span class="c-rv">${esc(d.value ?? '')}</span>`
            + `</div>`
          );
        }
      }

      tip.innerHTML = `<div class="c-head">`
        + `<span class="c-title">${esc(fullTitle)}</span>`
        + `<span class="c-val${c.isPeak ? ' is-peak' : ''}">${esc(valStr)}</span>`
        + `</div>`
        + (chips.length ? `<div class="c-sub">${chips.join('')}</div>` : '')
        + (rows.length ? `<div class="c-rows">${rows.join('')}</div>` : '');

      tip.classList.toggle('is-pinned', this.pinnedIdx === i);
      tip.setAttribute('aria-hidden', 'false');
      this._positionCallout(i);

      this.tipS.d = 19;
      this.tipS.to = 1;
      if (fx.calm) {
        this.tipS.x = 1; this.tipS.v = 0;
      } else if (punch) {
        this.tipS.x = Math.min(this.tipS.x, 0.55);
        this.tipS.v = 3.2;
      }
    }

    _positionCallout(i) {
      const tip = this.tipEl;
      const c = this.cards[i];
      if (!tip || !c) return;
      const wrapW = this.wrap.clientWidth || 320;
      const tipW = tip.offsetWidth || 180;
      const tipH = tip.offsetHeight || 60;

      // Use layout offsets (immune to spring transform bounce!) for stable anchor
      const cx = c.btn.offsetLeft + c.btn.offsetWidth / 2;
      const clampedLeft = clamp(cx - tipW / 2, 4, Math.max(4, wrapW - tipW - 4));
      const tailX = clamp(cx - clampedLeft, 16, Math.max(16, tipW - 16));

      // Always pop callout upward above the card so later sibling cards/panels below never occlude it
      const below = false;
      this.tipBelow = below;
      tip.classList.toggle('below', below);

      const topPos = c.btn.offsetTop - tipH - 13;

      this._tipBox = { left: clampedLeft, top: topPos, w: tipW, h: tipH };
      tip.style.left = `${clampedLeft.toFixed(1)}px`;
      tip.style.top = `${topPos.toFixed(1)}px`;
      tip.style.setProperty('--tail-x', `${tailX.toFixed(1)}px`);
    }

    _clearCallout() {
      if (this.activeIdx >= 0 && this.cards[this.activeIdx]) {
        this.cards[this.activeIdx].btn.classList.remove('is-active');
        this.cards[this.activeIdx].liftS.to = 0;
        if (fx.calm) {
          this.cards[this.activeIdx].liftS.x = 0;
          this.cards[this.activeIdx].liftS.v = 0;
        }
      }
      this.activeIdx = -1;
      this.tipS.d = 30;
      this.tipS.to = 0;
      if (fx.calm) { this.tipS.x = 0; this.tipS.v = 0; }
      if (this.tipEl) {
        this.tipEl.classList.remove('is-pinned');
        this.tipEl.setAttribute('aria-hidden', 'true');
      }
    }

    // ─── High-DPI Cel-Shaded Mini Rhythm / Sparkline Canvas ───
    _drawSpark(c, progress) {
      const cv = c.cv;
      if (!cv) return;
      const w = Math.round(cv.clientWidth);
      const h = Math.round(cv.clientHeight);
      if (w < 8 || h < 8) return;

      const dpr = Math.min(2.5, window.devicePixelRatio || 1);
      const bw = Math.round(w * dpr);
      const bh = Math.round(h * dpr);
      if (cv.width !== bw) cv.width = bw;
      if (cv.height !== bh) cv.height = bh;

      const ctx = cv.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const p = this._pal || (this._readPalette(), this._pal);
      const baseY = h - 5.5;
      const topPad = 6;
      const usableH = Math.max(6, baseY - topPad);

      // Subtle dashed mid guide
      const midY = Math.round(topPad + usableH * 0.5) + 0.5;
      ctx.save();
      ctx.strokeStyle = p.track;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(2, midY);
      ctx.lineTo(w - 2, midY);
      ctx.stroke();
      ctx.restore();

      const pts = c.spark;
      const n = pts.length;
      if (n > 0) {
        const padX = 4;
        const availW = Math.max(12, w - padX * 2);
        const gap = n > 22 ? 1.5 : n > 12 ? 2.2 : 3.5;
        const maxBarW = 15;
        const rawSlot = (availW - gap * (n - 1)) / n;
        const barW = Math.max(2, Math.min(maxBarW, rawSlot));
        const totalW = barW * n + gap * (n - 1);
        const startX = padX + (availW - totalW) * 0.5;
        const denom = this.globalSparkMax;

        for (let j = 0; j < n; j++) {
          const pt = pts[j];
          const x = startX + j * (barW + gap);
          const frac = n > 1 ? j / (n - 1) : 0;
          const u = clamp(progress * 1.42 - frac * 0.42, 0, 1.18);

          if (!(pt.value > 0)) {
            // Flat ground tick for zero days (distinct tint for rest days)
            ctx.fillStyle = pt.rest ? p.dim : p.track;
            ctx.fillRect(x, baseY - 2, barW, 2);
            continue;
          }

          const rawH = Math.max(4, (pt.value / denom) * usableH);
          const curH = Math.max(2, Math.min(usableH + 2, rawH * u));
          const y = baseY - curH;
          const r = Math.min(2.6, barW * 0.36, curH * 0.4);

          const col = pt.peak
            ? p.acc
            : (pt.tone ? this._resolveCanvasTone(pt.tone, 'pri') : (pt.rest ? p.purple : p.pri));

          ctx.beginPath();
          ctx.moveTo(x, baseY);
          ctx.lineTo(x, y + r);
          ctx.quadraticCurveTo(x, y, x + r, y);
          ctx.lineTo(x + barW - r, y);
          ctx.quadraticCurveTo(x + barW, y, x + barW, y + r);
          ctx.lineTo(x + barW, baseY);
          ctx.closePath();

          ctx.fillStyle = col;
          ctx.fill();

          ctx.strokeStyle = p.ink;
          ctx.lineWidth = barW >= 4.5 ? 1.3 : 1;
          ctx.stroke();

          // Flat cel specular highlight notch on wider taller bars
          if (barW >= 5 && curH >= 10) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(x + 1.8, y + 2.2, Math.min(2.4, barW * 0.3), Math.min(4.2, curH * 0.28));
          }

          // Mini 4-point peak diamond cleanly above the month's peak day bar
          if (pt.peak && u >= 0.85) {
            const sx = x + barW * 0.5;
            const sy = Math.max(3, y - 3.2);
            const sr = 2.6;
            ctx.beginPath();
            ctx.moveTo(sx, sy - sr);
            ctx.lineTo(sx + sr * 0.78, sy);
            ctx.lineTo(sx, sy + sr);
            ctx.lineTo(sx - sr * 0.78, sy);
            ctx.closePath();
            ctx.fillStyle = p.acc;
            ctx.fill();
            ctx.strokeStyle = p.ink;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }

      // Hand-inked ground baseline + slanted manga ground hashes (echoes <sakuga-chart>)
      ctx.save();
      ctx.strokeStyle = p.ink;
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(2, baseY);
      ctx.lineTo(w - 2, baseY);
      ctx.stroke();

      for (let gx = 10; gx < w - 10; gx += 26) {
        ctx.strokeStyle = p.ink;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(gx, baseY + 0.5);
        ctx.lineTo(gx - 2, baseY + 4);
        ctx.stroke();
        ctx.strokeStyle = p.dim;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(gx + 4.5, baseY + 0.5);
        ctx.lineTo(gx + 3.2, baseY + 3);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawAllSparks(force) {
      for (const c of this.cards) {
        if (!c.cv) continue;
        const p = clamp(c.sparkS.x, 0, 1.25);
        if (force || Math.abs(p - c.lastSparkP) > 0.002) {
          c.lastSparkP = p;
          this._drawSpark(c, p);
        }
      }
    }

    // ─── Shared-Clock Frame Step ───
    _syncVisuals(dt) {
      let anySparkDirty = this._needsSparkDraw;
      if (this._needsSparkDraw) {
        this._readPalette();
        this._needsSparkDraw = false;
      }

      for (let i = 0; i < this.cards.length; i++) {
        const c = this.cards[i];
        const e = Math.max(0.1, c.entryS.step(dt));
        const ly = c.liftS.step(dt);
        const rot = c.tiltS.step(dt);
        const pr = Math.max(0.5, c.pressS.step(dt));

        // Squash keeps volume: compressing Y widens X; stretching Y narrows X
        const sy = e * pr;
        const sx = e * (pr < 1 ? 1 + (1 - pr) * 0.44 : 1 / Math.sqrt(pr));

        const cardStill = Math.abs(sx - 1) < 0.0008 && Math.abs(sy - 1) < 0.0008
          && Math.abs(ly) < 0.04 && Math.abs(rot) < 0.02
          && Math.abs(c.entryS.v) < 0.01 && Math.abs(c.pressS.v) < 0.01
          && Math.abs(c.liftS.v) < 0.05 && Math.abs(c.tiltS.v) < 0.05;
        if (cardStill) {
          if (c.btn.style.transform) c.btn.style.transform = '';
        } else {
          c.btn.style.transform = `translateY(${ly.toFixed(2)}px) rotate(${rot.toFixed(2)}deg) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
        }

        // Value readout independent pop spring
        const v = c.valS.step(dt);
        const valStill = Math.abs(v - 1) < 0.0008 && Math.abs(c.valS.v) < 0.008;
        if (valStill) {
          if (c.valWrap.style.transform) c.valWrap.style.transform = '';
        } else {
          const vx = Math.max(0.68, 1 + (1 - v) * 0.3 + (v - 1) * 0.6);
          c.valWrap.style.transform = `scale(${vx.toFixed(4)}, ${Math.max(0.58, v).toFixed(4)})`;
        }

        // Peak / delta slanted tag stamp spring
        if (c.tagEl) {
          const tg = c.tagS.step(dt);
          const tgStill = Math.abs(tg - 1) < 0.0008 && Math.abs(c.tagS.v) < 0.008;
          if (tgStill) {
            if (c.tagEl.style.transform) c.tagEl.style.transform = '';
          } else {
            const tr = (1 - tg) * -9;
            c.tagEl.style.transform = `skewX(-10deg) rotate(${tr.toFixed(2)}deg) scale(${Math.max(0.1, tg).toFixed(4)})`;
          }
        }

        // Stacked composition meter fill + track pop
        const w = clamp(c.barS.step(dt), 0, 1);
        const pct = w * 100;
        c.fillEl.style.width = `${pct.toFixed(2)}%`;
        c.fillEl.classList.toggle('has-edge', w > 0.02 && w < 0.96);
        c.fillEl.classList.toggle('is-tiny', pct < 18);

        const tp = c.trackPopS.step(dt);
        const tpStill = Math.abs(tp - 1) < 0.0008 && Math.abs(c.trackPopS.v) < 0.008;
        if (tpStill) {
          if (c.trackEl.style.transform) c.trackEl.style.transform = '';
        } else {
          const tsx = tp < 1 ? 1 + (1 - tp) * 0.04 : 1 / Math.sqrt(Math.max(0.6, 1 + (tp - 1) * 0.14));
          const tsy = 1 + (tp - 1) * 0.5;
          c.trackEl.style.transform = `scale(${tsx.toFixed(4)}, ${tsy.toFixed(4)})`;
        }

        // Mini sparkline sweep spring
        if (c.cv) {
          const sp = c.sparkS.step(dt);
          if (anySparkDirty || Math.abs(sp - c.lastSparkP) > 0.002) {
            c.lastSparkP = clamp(sp, 0, 1.25);
            this._drawSpark(c, c.lastSparkP);
          }
        }
      }

      // Speech-bubble callout spring
      if (this.tipEl) {
        const y = Math.max(0, this.tipS.step(dt));
        if (y < 0.005) {
          this.tipEl.style.transform = 'scale(0)';
        } else {
          const tilt = (1 - y) * (this.tipBelow ? 7 : -7);
          this.tipEl.style.transform = `scale(${y.toFixed(4)}) rotate(${tilt.toFixed(2)}deg)`;
        }
      }
    }

    frame(dt) {
      if (!this.cards.length) return;
      this._syncVisuals(dt);
    }
  }

  fx.define('sakuga-month-cards', SakugaMonthCards);
}

// >>> sakuga core
// Sakuga VFX core: springs, the effects layer and the lettering, shared by every component.
// Each component file carries a copy of this between its core markers, so any one file works on its own. The first one loaded
// sets window.SakugaFX and the others use it. Edit this file, then run `node tools/build.mjs` to stamp it into the components.
(() => {
'use strict';
if (window.SakugaFX) return;
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const out = (t) => 1 - (1 - t) ** 3, inn = (t) => t * t * t, back = (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;

// A spring: the thing that makes a control overshoot and settle instead of stopping dead.
class Spring {
  constructor(x = 0, k = 300, d = 20) { this.x = x; this.v = 0; this.to = x; this.k = k; this.d = d; }
  step(dt) { if (!(dt > 0)) return this.x; for (let n = Math.ceil(dt / 0.008), h = dt / n; n--;) { this.v += (-this.k * (this.x - this.to) - this.d * this.v) * h; this.x += this.v * h; } return this.x; }
}

// ───────── the palette ─────────
// P is for the effects; the CSS variables below are for the controls.
const P = { fill: '#ffffff', shade: '#b8b3ff', line: '#5a4fd8', accent: '#ff5fa8', ink: '#1d1a4a', sfx: ['#1d1a4a', '#ffffff'] };
const VARS = '--sk-card:#fff;--sk-ink:#1d1a4a;--sk-dim:#8580b0;--sk-soft:#b8b3ff;--sk-pri:#8f8df7;--sk-pri-ink:#1d1a4a;--sk-acc:#ff5fa8;--sk-track:#c9cbe0;--sk-r:15px;--sk-bw:3.2px;--sk-sh:6px 7px 0 var(--sk-soft);--sk-btn-sh:var(--sk-sh);--sk-btn-line:var(--sk-ink);--sk-alt-sh:var(--sk-sh);--sk-alt-line:var(--sk-ink);--sk-tick:var(--sk-ink);--sk-fill:var(--sk-acc);--sk-on-pri:#fff;';
// :where() keeps these at no specificity, so a page's own :root { --sk-acc: ... } wins.
const pageCss = `:where(:root){${VARS}}
canvas.sakuga-fx{position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483000}`;
document.head.append(Object.assign(document.createElement('style'), { textContent: pageCss }));

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let calm = reduce.matches; reduce.addEventListener?.('change', (e) => { calm = e.matches; });

// ───────── layers ─────────
// The front layer is one fixed canvas over the whole page. A component can also have a back layer: a canvas inside it, behind the control.
// Effects are placed in page coordinates, so they scroll with their control.
let g = null, dpr = 1;
const front = { c: null, g: null, live: [], dirty: false }, layers = [front];
function ensureFront() {
  if (front.c || !document.body) return;
  front.c = Object.assign(document.createElement('canvas'), { className: 'sakuga-fx' }); front.c.setAttribute('aria-hidden', 'true');
  document.body.append(front.c); front.g = front.c.getContext('2d'); size();
}
function size() { dpr = Math.min(2.5, devicePixelRatio || 1); if (front.c) { front.c.width = innerWidth * dpr; front.c.height = innerHeight * dpr; } }
addEventListener('resize', size);
function backLayer(canvas) { const L = { c: canvas, g: canvas.getContext('2d'), live: [], dirty: false }; layers.push(L); return L; }
const add = (life, draw, L) => { const p = { t: 0, life, draw }; if (!calm) { L = L || front; if (L === front) ensureFront(); L.live.push(p); start(); } return p; };
// an effect with no end: it draws every frame until its handle is marked dead. layer puts it on a component's back layer.
const persist = (draw, layer) => add(Infinity, draw, layer);
function tick(dt) {
  for (let i = layers.length - 1; i >= 0; i--) {
    const L = layers[i];
    if (L !== front && (!L.c || !L.c.isConnected)) {
      L.live.length = 0;
      L.dirty = false;
      layers.splice(i, 1);
      continue;
    }
    if (!L.c || (!L.live.length && !L.dirty)) continue;
    let ox = scrollX, oy = scrollY;
    if (L !== front) {   // a back layer: keep its pixels matched to where it sits
      const r = L.c.getBoundingClientRect(), w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
      if (L.c.width !== w) L.c.width = w; if (L.c.height !== h) L.c.height = h; ox += r.left; oy += r.top;
    }
    g = L.g; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, L.c.width / dpr, L.c.height / dpr);
    g.translate(-ox, -oy); g.lineJoin = g.lineCap = 'round';
    L.live = L.live.filter((p) => !p.dead && (p.t += dt) < p.life);
    for (const p of L.live) { g.save(); p.draw(p.t / p.life, p.t, dt); g.restore(); }
    L.dirty = L.live.length > 0;
  }
}

// ───────── the clock ─────────
// One loop for every component. later() runs on this clock, not on setTimeout, so a film can step it a frame at a time.
let now = 0, last = 0, running = false;
const frames = new Set(), timers = [];
const later = (ms, f) => { timers.push({ at: now + ms / 1000, f }); start(); };
function advance(dt) {
  now += dt;
  const due = timers.filter((q) => q.at <= now).sort((a, b) => a.at - b.at); if (due.length) for (const q of due) timers.splice(timers.indexOf(q), 1);
  for (const q of due) q.f();
  for (const f of frames) f(dt);
  tick(dt);
}
function loop(ms) {
  if (!running) return;
  const dt = clamp((ms - last) / 1000, 0, 0.034); last = ms;   // a frame's timestamp can be earlier than the moment the loop started
  if (!api.paused) advance(dt);
  if (!frames.size && !timers.length && layers.every((L) => !L.live.length && !L.dirty)) { running = false; return; }
  requestAnimationFrame(loop);
}
function start() { if (running) return; running = true; last = performance.now(); requestAnimationFrame(loop); }

// ───────── the effects ─────────
// circles drawn as one shape: outline, shadow tone, then the light side slid up and to the left
function blob(cs, lw = 1.5, _, { lx = -1, arcs = false, deep = 1 } = {}) {
  const u = new Path2D(); for (const [x, y, r] of cs) if (r > 0.3) { u.moveTo(x + r, y); u.arc(x, y, r, 0, TAU); }
  g.save(); g.lineWidth = lw * 2; g.strokeStyle = P.line; g.stroke(u); g.restore();
  g.save(); g.clip(u); g.fillStyle = P.shade; g.fillRect(-1e4, -1e4, 2e4, 2e4); const r = cs[0] ? cs[0][2] : 8;
  g.save(); g.translate(lx * r * 0.2 * deep, -r * 0.26 * deep); g.fillStyle = P.fill; g.fill(u); g.restore();
  if (arcs) { g.strokeStyle = P.line; g.lineWidth = lw * 0.75; g.beginPath(); for (const [x, y, rr] of cs) if (rr > 3) { g.moveTo(x + Math.cos(-2.7) * rr, y + Math.sin(-2.7) * rr); g.arc(x, y, rr, -2.7, -0.5); } g.stroke(); }   // the cumulus lines inside the cloud
  g.restore();
}
function shape(path, lw = 1.5, off = 3, fill = P.fill) {
  g.save(); g.lineWidth = lw * 2; g.strokeStyle = P.line; g.stroke(path); g.restore();
  g.save(); g.clip(path); g.fillStyle = P.shade; g.fillRect(-1e4, -1e4, 2e4, 2e4); g.translate(-off * 0.7, -off); g.fillStyle = fill; g.fill(path); g.restore();
}
// a puff of smoke: lobes swell out with a little overshoot, roll, and shrink away
function puff(x, y, { n = 5, size = 13, vx = 0, vy = -18, life = 0.8, spread = 1 } = {}) {
  const lobes = Array.from({ length: n }, (_, i) => ({ a: (i / n) * TAU + rnd(0.6), d: rnd(0.25, 0.9) * size * spread, r: rnd(0.55, 1) * size, ph: rnd(TAU), sp: rnd(0.6, 1.3) }));
  lobes.unshift({ a: 0, d: 0, r: size, ph: 0, sp: 1 });
  add(life, (k, t) => {
    const grow = back(clamp(t / 0.22)), die = 1 - inn(clamp((k - 0.55) / 0.45)), px = x + vx * out(k) * life, py = y + vy * out(k) * life;
    blob(lobes.map((l) => [px + Math.cos(l.a + t * 0.9 * l.sp) * l.d * (0.5 + out(k) * 0.9), py + Math.sin(l.a + t * 0.9 * l.sp) * l.d * (0.5 + out(k) * 0.9) - out(k) * 5 * l.sp, l.r * grow * die * (1 + Math.sin(t * 9 + l.ph) * 0.05)]), 1.5, true, { lx: 0.5, arcs: size > 6.5, deep: 1.5 });
  });
}
// the impact: pink needles, a star in the shadow tone, and a white star on top; it leaves by its points thinning to nothing
function burst(x, y, { r = 44, spikes = 13, life = 0.34, layer } = {}) {
  const j = Array.from({ length: spikes * 2 }, (_, i) => (i % 2 ? rnd(0.34, 0.5) : rnd(0.75, 1.15))), rot = rnd(TAU), pins = Array.from({ length: 8 }, (_, i) => ({ a: i / 8 * TAU + rnd(0.5), l: rnd(1.25, 1.75), w: rnd(0.03, 0.055) }));
  const star = (R, turn, inner = 1) => { const p = new Path2D(); j.forEach((m, i) => { const a = rot + turn + (i / j.length) * TAU, rr = R * (i % 2 ? m * inner : m); p[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr); }); p.closePath(); return p; };
  add(life, (k) => {
    const R = r * out(clamp(k / 0.3)), hollow = 1 + inn(clamp((k - 0.35) / 0.65)) * 1.3, r0 = R * 0.6 * Math.min(1.9, hollow);
    g.save(); g.fillStyle = P.accent; g.beginPath(); for (const n of pins) { const l = R * n.l; if (l <= r0) continue; g.moveTo(x + Math.cos(n.a - n.w) * r0, y + Math.sin(n.a - n.w) * r0); g.lineTo(x + Math.cos(n.a) * l, y + Math.sin(n.a) * l); g.lineTo(x + Math.cos(n.a + n.w) * r0, y + Math.sin(n.a + n.w) * r0); } g.fill(); g.restore();
    const big = star(R * 1.16, 0.19, hollow); g.save(); g.fillStyle = P.shade; g.fill(big); g.strokeStyle = P.line; g.lineWidth = 1.2; g.stroke(big); g.restore();
    shape(star(R * 0.84, 0, hollow), 1.4, 3);
  }, layer);
}
// chips of crystal: long facets with one edge line, tumbling and falling
function shards(x, y, { n = 7, speed = 190, size = 5, life = 0.75, dir = -Math.PI / 2, arc = Math.PI, grav = 420 } = {}) {
  for (let i = 0; i < n; i++) {
    const a = dir + rnd(-arc, arc) / 2, v = speed * rnd(0.5, 1.15), s = size * rnd(0.6, 1.4), spin = rnd(-7, 7), pts = [[-1.4, 0.1], [-0.6, -0.7], [1.2, -0.45], [1.5, 0.15], [0.4, 0.75]].map(([px, py]) => [px * rnd(0.8, 1.2), py * rnd(0.8, 1.2)]);
    add(life * rnd(0.7, 1), (k, t) => {
      const px = x + Math.cos(a) * v * t, py = y + Math.sin(a) * v * t + grav * t * t, sc = s * (1 - inn(clamp((k - 0.6) / 0.4)));
      g.translate(px, py); g.rotate(spin * t + a); const p = new Path2D(); pts.forEach(([u, w], q) => p[q ? 'lineTo' : 'moveTo'](u * sc, w * sc)); p.closePath(); shape(p, 1.1, sc * 0.45, P.fill);
      if (sc > 2.5) { g.strokeStyle = P.line; g.lineWidth = 0.9; g.beginPath(); g.moveTo(pts[1][0] * sc, pts[1][1] * sc); g.lineTo(pts[4][0] * sc, pts[4][1] * sc); g.stroke(); }
    });
  }
}
function ring(x, y, { rx = 40, ry = 12, life = 0.5, w = 5 } = {}) {
  add(life, (k) => { const s = out(k), lw = w * (1 - k); g.beginPath(); g.ellipse(x, y, rx * (0.3 + s), ry * (0.3 + s), 0, 0, TAU); g.strokeStyle = P.line; g.lineWidth = lw + 2.4; g.stroke(); g.strokeStyle = P.fill; g.lineWidth = lw; if (lw > 0.3) g.stroke(); });
}
// a splash crown: tongues of water rise out of a line and fall back with foam on their tips, drops fly
function splash(x, y, { w = 34, h = 26, life = 0.7 } = {}) {
  const n = 7, ts = Array.from({ length: n }, (_, i) => ({ u: i / (n - 1) - 0.5, h: h * rnd(0.55, 1.1) * (1 - Math.abs(i / (n - 1) - 0.5) * 0.7), lean: rnd(-0.4, 0.4), d: rnd(0, 0.14) }));
  add(life, (k) => {
    const p = new Path2D(), tips = []; p.moveTo(x - w * 0.62, y);
    ts.forEach((s) => { const kk = clamp((k - s.d) / 0.8), up = Math.sin(kk * Math.PI) * s.h * (1 - kk * 0.25), bx = x + s.u * w, half = w / n * 0.62, tx = bx + (s.u * 1.6 + s.lean) * up * 0.5; tips.push([tx, y - up, up]); p.quadraticCurveTo(bx - half, y - up * 0.25, tx, y - up); p.quadraticCurveTo(bx + half * 0.5, y - up * 0.3, bx + half, y); });
    p.lineTo(x + w * 0.62, y); p.closePath();
    g.save(); g.lineWidth = 2.8; g.strokeStyle = P.line; g.stroke(p); g.restore(); g.fillStyle = P.shade; g.fill(p);
    g.save(); g.clip(p); g.fillStyle = P.fill; for (const [tx, ty, up] of tips) if (up > 4) { g.beginPath(); g.ellipse(tx, ty + up * 0.2, up * 0.2 + 1.4, up * 0.34, 0, 0, TAU); g.fill(); } g.restore();
  });
  for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + rnd(-1.1, 1.1), v = rnd(100, 210), r0 = rnd(2, 4);   // drops are teardrops, pointed the way they came from
    add(life * rnd(0.8, 1.15), (k, t) => { const px = x + Math.cos(a) * v * t, py = y - 6 + Math.sin(a) * v * t + 520 * t * t, r = r0 * (1 - inn(clamp((k - 0.6) / 0.4))), ang = Math.atan2(Math.sin(a) * v + 1040 * t, Math.cos(a) * v), d = new Path2D();
      g.translate(px, py); g.rotate(ang); d.moveTo(-r * 2.6, 0); d.quadraticCurveTo(-r * 0.6, -r * 1.05, r * 0.5, -r * 0.9); d.arc(r * 0.4, 0, r * 0.95, -1.4, 1.4); d.quadraticCurveTo(-r * 0.6, r * 1.05, -r * 2.6, 0); if (r > 0.5) shape(d, 1, r * 0.5); }); }
}
// a slash: a crescent whose head races ahead and whose tail catches up
function slash(x, y, { len = 110, ang = -0.5, life = 0.42, thick = 15, col } = {}) {
  const R = len * 0.9, cx = x - Math.cos(ang - Math.PI / 2) * R * 0.86, cy = y - Math.sin(ang - Math.PI / 2) * R * 0.86, a0 = ang - Math.PI / 2 - 0.62, sweep = 1.24, c = col || P.accent;
  add(life, (k) => {
    const head = out(clamp(k / 0.42)), tail = inn(clamp((k - 0.22) / 0.78)); if (head - tail < 0.01) return;
    const cres = (T) => { const p = new Path2D(), N = 26; for (let i = 0; i <= N; i++) { const u = lerp(tail, head, i / N), a = a0 + sweep * u; p[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * R, cy + Math.sin(a) * R); } for (let i = N; i >= 0; i--) { const q = i / N, u = lerp(tail, head, q), a = a0 + sweep * u, rr = R - T * Math.sin(q * Math.PI) ** 0.7; p.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } p.closePath(); return p; };
    g.save(); g.fillStyle = c; g.fill(cres(thick)); g.restore(); g.fillStyle = P.fill; g.fill(cres(thick * 0.42));
    g.strokeStyle = P.line; g.lineWidth = 1.3; g.stroke(cres(thick));
  });
}
// speed lines: strokes that shoot out one way and thin away
function lines(x, y, { n = 7, dir = Math.PI, len = 46, spread = 26, life = 0.3 } = {}) {
  for (let i = 0; i < n; i++) { const o = rnd(-spread, spread), l = len * rnd(0.5, 1.3), d = rnd(0, 0.25), w = rnd(1, 2.6); add(life, (k) => { const kk = clamp((k - d) / (1 - d)), a = out(kk), b = inn(kk), px = x - Math.sin(dir) * o, py = y + Math.cos(dir) * o; g.strokeStyle = P.line; g.lineWidth = w * (1 - b); g.beginPath(); g.moveTo(px + Math.cos(dir) * l * b * 1.4, py + Math.sin(dir) * l * b * 1.4); g.lineTo(px + Math.cos(dir) * l * (0.2 + a * 1.2), py + Math.sin(dir) * l * (0.2 + a * 1.2)); if (kk > 0) g.stroke(); }); }
}
// accent ticks: little wedges that point at something and fly off it
function ticks(x, y, { n = 3, r = 16, len = 9, dir = -0.9, life = 0.4, fan = 0.42 } = {}) {
  add(life, (k) => { const a = out(clamp(k / 0.5)), b = inn(clamp((k - 0.4) / 0.6)); g.save(); g.fillStyle = P.accent; g.beginPath();
    for (let i = 0; i < n; i++) { const an = dir + (i - (n - 1) / 2) * fan, r0 = r + len * b * 1.25, r1 = r + len * a * 1.25, hw = 0.07 + 2.2 / (r1 + 8); if (r1 - r0 < 0.6) continue; g.moveTo(x + Math.cos(an) * r0, y + Math.sin(an) * r0); g.lineTo(x + Math.cos(an - hw) * r1, y + Math.sin(an - hw) * r1); g.lineTo(x + Math.cos(an + hw) * r1, y + Math.sin(an + hw) * r1); g.closePath(); }
    g.fill(); g.restore(); });
}
// a smoke ring: a lumpy hoop that drifts off and shrinks
function donut(x, y, { r = 20, vx = 30, vy = -50, life = 1, tilt = -0.25 } = {}) {
  const ph = rnd(TAU);
  add(life, (k, t) => { const s = back(clamp(t / 0.22)) * (1 - inn(clamp((k - 0.6) / 0.4))), px = x + vx * out(k) * life, py = y + vy * out(k) * life, hole = 0.42 + 0.22 * k, p = new Path2D(); if (s < 0.03) return;
    for (const [m, bump] of [[1, 0.09], [hole, 0.05]]) for (let i = 0; i <= 48; i++) { const a = i / 48 * TAU, rr = r * s * m * (1 + bump * Math.sin(a * 9 + ph + t * 2)), ex = Math.cos(a) * rr, ey = Math.sin(a) * rr * 0.52; p[i ? 'lineTo' : 'moveTo'](px + ex * Math.cos(tilt) - ey * Math.sin(tilt), py + ex * Math.sin(tilt) + ey * Math.cos(tilt)); }
    g.save(); g.lineWidth = 3; g.strokeStyle = P.line; g.stroke(p); g.restore(); g.save(); g.clip(p, 'evenodd'); g.fillStyle = P.shade; g.fillRect(-1e4, -1e4, 2e4, 2e4); g.translate(r * 0.06, -r * 0.2); g.fillStyle = P.fill; g.fill(p, 'evenodd'); g.restore(); });
}
// wobble marks: the two little arcs beside something that has just stopped
function wob(x, y, { dir = 1, r = 16, life = 0.45 } = {}) {
  add(life, (k) => { g.strokeStyle = P.line; g.lineWidth = 2.2 * (1 - k); if (g.lineWidth < 0.2) return; g.beginPath(); for (const d of [0, 7]) { const rr = r + d + out(k) * 8, c = dir > 0 ? 0 : Math.PI; g.moveTo(x - dir * r + Math.cos(c - 0.45) * rr, y + Math.sin(c - 0.45) * rr); g.arc(x - dir * r, y, rr, c - 0.45, c + 0.45); } g.stroke(); });
}
// a glint: a four-pointed sparkle that opens and closes
function kira(x, y, { r = 9, life = 0.6, col } = {}) {
  add(life, (k, t) => { const s = r * Math.sin(k * Math.PI) ** 0.6, q = s * 0.16, p = new Path2D(); g.translate(x, y); g.rotate(Math.sin(t * 3) * 0.2); p.moveTo(0, -s); p.quadraticCurveTo(q, -q, s * 0.7, 0); p.quadraticCurveTo(q, q, 0, s); p.quadraticCurveTo(-q, q, -s * 0.7, 0); p.quadraticCurveTo(-q, -q, 0, -s);
    g.save(); g.fillStyle = col || P.fill; g.fill(p); g.restore(); g.strokeStyle = P.accent; g.lineWidth = 2; g.stroke(p); });
}

// ───────── the lettering ─────────
// Six sound-effect words, painted with GPT Image and traced into paths by tools/trace.py: [width, height, path].
// >>> words (written by tools/trace.py)
const WORDS = {"don":[520,297,"M3 290C4 287 6 283 7 281C9 277 18 252 19 248C20 246 19 246 15 250C13 253 11 255 11 254C12 253 15 242 19 230C24 218 30 195 34 180C38 165 43 144 46 133C49 122 51 113 51 113C50 113 50 110 51 107C52 104 52 98 52 94C53 86 57 69 63 54C69 41 69 40 70 41C71 42 72 42 74 40L76 38L75 40C75 43 76 42 85 34C90 28 94 24 95 24C95 24 94 27 92 30C87 40 88 40 100 28C106 22 111 18 111 18C111 18 110 20 109 22C107 28 108 28 114 23C123 15 124 15 122 19C120 21 120 22 121 21C124 20 132 14 136 10C141 5 141 5 136 14C132 23 132 23 135 23C136 22 136 22 135 24C133 29 131 36 132 36C132 36 133 35 135 34C136 32 138 31 138 31C138 31 136 39 132 48C123 71 97 147 98 148C98 148 101 147 105 145C108 144 116 141 122 138C128 136 141 131 150 128C179 117 232 98 234 98C235 98 233 101 229 104C226 108 223 111 223 111C224 111 222 114 219 117C213 124 213 124 216 123C218 123 218 124 214 128C209 133 205 139 204 142C203 143 203 143 205 142C208 140 208 141 204 147C201 150 200 152 201 152C204 151 203 152 197 159C193 163 192 166 194 166C196 166 192 169 182 173C176 175 172 177 170 176C169 176 166 177 163 178C157 180 144 185 143 185C143 185 143 184 144 184C144 183 144 183 143 183C142 183 137 185 132 186C122 189 99 198 90 201L85 204L80 216C73 232 61 258 59 261C57 263 57 263 58 258L58 252L55 255C54 256 52 259 51 260C50 261 49 262 50 261C51 258 48 261 43 267C37 274 36 274 39 268C40 265 41 262 41 262C41 261 36 266 29 273C23 280 18 285 17 285C17 284 18 282 19 279C23 271 22 272 14 281C10 286 5 291 4 292L1 296L3 290ZM223 274C222 274 221 273 220 273C219 273 218 272 218 271C218 266 214 260 212 260C211 261 210 260 210 258C208 251 208 247 208 247C208 246 208 246 207 246C207 246 206 243 207 239C207 234 207 232 206 232C205 233 205 232 206 227C207 225 210 222 214 218C222 213 223 212 220 217C218 221 220 220 233 211C244 203 247 201 243 205C242 207 241 208 241 208C242 210 296 172 333 144C343 137 352 131 353 130C356 129 382 110 397 98C403 94 408 90 408 90C408 91 403 99 397 107C393 112 393 116 396 111C397 111 398 110 398 110C398 111 394 116 390 122C379 135 379 136 382 134C384 133 384 133 383 134C379 140 373 148 372 149C371 151 371 151 381 143C385 140 388 138 389 138C389 138 386 142 382 147C378 151 375 155 375 156C377 158 353 182 344 189C342 191 332 199 323 206C304 222 280 241 277 242C276 242 273 244 269 247C259 255 226 276 225 276C225 276 224 275 223 274ZM373 264C372 264 372 263 372 262C372 261 371 259 370 259C369 257 369 257 370 252C373 244 372 243 370 246C366 249 366 248 369 243C373 237 378 226 378 225C378 222 386 217 398 211C411 204 415 202 413 204C412 205 412 206 412 207C413 207 429 203 432 202C434 201 435 200 429 212C425 222 425 222 432 217C436 214 436 214 428 226C424 231 420 238 418 242L414 249L403 255C397 258 391 261 389 263C384 266 384 266 385 263C385 261 383 261 378 264C375 265 374 265 373 264ZM392 199C392 196 438 54 441 46C444 41 453 28 458 23C463 18 463 18 462 21C461 23 460 25 459 27L458 29L461 27C462 26 467 22 470 19C477 13 477 13 473 21C471 24 470 27 470 27C471 27 476 24 483 20C496 12 497 11 495 14C491 17 494 16 505 9C512 5 517 2 517 2C518 2 515 6 512 10C507 17 500 29 502 29C502 29 504 28 506 26C509 25 511 23 512 23C514 22 514 21 507 32C499 44 497 49 502 44C505 41 504 44 498 55C488 70 483 79 477 92C473 98 470 103 470 104C467 107 455 132 456 131C460 128 459 131 450 145C446 153 438 166 434 174C425 190 425 191 426 184L426 179L420 184C416 188 412 191 411 193C409 196 408 194 410 189C411 185 410 185 405 191C403 193 401 195 401 194C402 191 401 192 396 196C394 199 392 200 392 199ZM226 147C228 140 228 140 226 141C225 141 225 140 227 136C232 128 235 122 234 121C234 120 235 118 237 115C245 103 245 103 242 104C241 105 241 104 244 102C250 96 260 88 264 87C268 86 282 87 281 88C281 89 283 89 285 89C287 89 289 90 289 90C289 91 294 92 299 94C304 95 309 96 309 97C310 98 319 102 325 102C331 103 331 103 326 108C325 110 323 113 323 113C323 114 320 118 316 121C312 125 309 129 309 129C310 129 307 132 304 136L299 142L290 142C279 141 265 142 245 148C235 150 226 152 225 153L223 153L226 147ZM133 121C133 103 157 28 160 39C160 41 161 41 166 35C173 28 174 28 173 32C171 36 172 36 180 32C184 30 188 28 188 29C189 29 192 28 195 26C201 22 202 22 199 29C197 31 196 36 195 39C192 46 167 99 165 101C164 102 164 102 164 100C164 99 163 100 158 104C153 109 153 109 153 107L153 104L149 107C147 108 143 112 139 116C136 120 133 122 133 121ZM180 104C180 97 192 64 203 43C210 29 220 16 218 22L218 25L225 21C231 16 233 15 231 18C226 25 230 23 245 13C251 10 255 7 255 8C255 8 253 12 251 15C246 22 245 25 248 22C251 20 250 22 246 30C241 38 240 39 243 38C245 37 245 36 228 62C212 85 208 91 209 87C209 85 208 84 207 86C206 86 204 88 202 90L198 93L199 90C200 87 198 88 188 98C184 102 180 105 180 104Z"],"gogo":[520,288,"M1 284C1 281 1 274 1 268L2 257L15 253C22 250 32 247 37 246C42 245 46 244 46 243C47 243 50 217 49 216C48 215 31 222 19 228C4 235 6 235 6 231C7 229 7 229 6 229C4 230 4 231 6 220C8 215 9 208 10 206C10 202 10 201 13 201C15 200 24 197 34 194C43 190 51 187 52 187C52 187 52 189 52 192C52 198 53 199 60 196C66 193 79 190 80 190C80 191 79 198 77 207C73 225 70 242 70 254C69 263 72 261 44 270C28 275 18 279 1 288C0 288 0 286 1 284ZM84 281C84 280 85 273 87 263C88 254 89 245 89 243L88 239L102 234C109 232 122 228 129 226C136 224 143 222 143 222C143 221 149 189 149 187C149 185 148 186 133 192C119 197 105 204 97 209L93 211L93 207C94 203 94 202 93 203C91 203 91 202 93 198C98 186 102 173 102 169C102 167 103 166 103 166C109 164 125 159 137 154C145 151 151 149 152 149C152 149 153 152 154 156C154 160 154 163 155 163C155 163 159 161 164 159C171 156 190 152 191 153C191 153 189 164 185 178C179 205 174 231 174 240L174 245L163 248C157 250 148 253 142 255C131 258 101 271 90 278C85 281 84 281 84 281ZM191 269C191 268 192 260 193 251C195 241 196 230 196 225L196 217L200 216C203 215 217 211 233 206C249 200 263 196 265 196C267 195 268 194 269 194C269 193 276 149 276 148C275 147 241 160 230 166C226 168 219 172 214 175C201 182 202 183 205 165C206 159 208 147 209 140L211 126L215 125C217 125 231 121 247 116C263 110 276 106 278 106C280 105 280 105 281 114C281 122 281 123 283 123C284 122 289 120 294 118C307 113 327 109 327 112C327 113 324 125 321 139C312 173 305 212 307 219L307 223L298 226C293 228 283 231 276 232C259 237 209 259 196 267C192 269 192 269 191 269ZM321 255C321 253 333 202 333 201C334 201 333 199 332 197C330 192 331 191 338 191C342 190 357 187 372 184C387 180 404 176 410 175C415 174 420 173 420 172C421 172 433 117 433 115C433 113 430 114 418 118C396 124 369 136 353 146C348 150 344 152 343 152C343 151 343 148 344 144C346 137 346 136 343 138C340 139 340 139 344 124C349 108 352 94 352 88C352 83 353 81 356 81C359 81 381 75 402 69C421 63 436 59 437 59C437 60 437 65 438 70C438 76 439 81 439 82C440 82 446 80 454 77C466 72 469 72 481 70C500 68 498 68 496 73C496 76 493 84 491 92C489 99 485 112 483 119C478 132 470 167 469 178C468 182 467 187 466 191C465 195 465 200 465 203L464 209L455 211C450 212 441 215 435 216C429 218 420 221 415 223C395 228 372 237 353 246C332 257 332 257 332 254C333 251 331 251 326 254C322 257 321 258 321 255ZM55 179L56 164L64 160C69 158 74 156 74 157C74 157 73 164 71 173L67 188L62 191C59 193 56 194 56 194C55 194 55 187 55 179ZM72 188C72 186 78 162 79 161C80 160 93 155 94 155C95 155 93 162 89 173L85 184L79 186C73 188 72 188 72 188ZM157 140C157 130 157 121 156 119C156 116 156 115 159 115C160 114 166 112 171 109C176 107 181 105 181 106C182 106 181 111 179 116C178 122 176 132 175 138C174 145 173 151 173 151C172 151 158 158 158 158C157 158 157 150 157 140ZM178 149C178 146 185 115 186 114C187 113 202 107 204 107C206 107 205 113 199 131L195 146L188 148C184 149 180 150 179 150C179 150 178 150 178 149ZM285 103C285 95 285 84 285 78C285 67 285 67 288 66C293 65 300 63 308 59C320 54 319 54 315 69C311 81 308 93 306 102C305 108 305 109 302 109C301 110 296 112 292 114C288 115 285 117 285 117C284 117 284 111 285 103ZM311 106C311 105 313 97 316 87C318 77 320 68 321 67C321 66 322 65 323 64C325 63 345 56 346 56C348 56 347 62 341 78C332 104 334 102 323 105C318 106 313 107 312 108C312 108 311 107 311 106ZM443 74C442 73 442 15 442 14C443 14 445 13 447 13C450 13 458 10 466 6C474 3 481 0 481 1C482 1 480 10 478 20C475 30 472 45 470 52C469 60 467 66 467 66C466 66 461 68 455 71C442 76 443 75 443 74ZM475 64C475 64 478 52 481 37L487 11L503 5C512 2 519 0 519 1C521 2 505 55 502 59C502 59 497 61 490 62C484 63 478 64 477 65C476 65 475 65 475 64Z"],"kachi":[520,295,"M28 292C28 290 53 225 68 186C72 175 75 167 75 167C73 167 30 186 15 193C8 196 2 199 1 199C1 198 25 138 26 137C26 136 41 132 59 127C76 122 91 118 92 118C92 117 97 103 102 85C108 68 113 53 114 53C114 52 118 51 122 51C126 50 138 48 147 46C157 45 166 43 166 44C168 45 167 49 156 74C149 89 144 101 144 102C144 103 171 94 195 86C218 78 216 78 220 84C221 87 224 92 227 96L231 102L221 122C208 150 203 160 188 196C163 260 160 265 148 265C143 265 139 262 125 247C114 235 111 231 102 228C97 226 97 226 111 223C117 223 125 221 130 220L139 218L141 213C143 208 168 136 168 135C167 135 157 138 145 142L124 149L108 180C90 219 84 232 82 236C80 241 79 243 73 246C70 248 60 259 49 270C26 295 28 294 28 292ZM258 263C258 261 271 217 281 187C287 168 292 152 292 151C291 151 235 175 220 183C214 186 210 188 209 188C209 187 217 151 219 145C220 142 221 142 262 126C285 117 304 110 304 110C304 109 310 81 310 80C309 80 289 89 263 101C252 106 244 110 243 110C243 109 245 106 247 102C252 92 252 92 245 92C242 92 239 92 239 92C240 88 378 1 383 1C384 1 383 3 382 5C379 10 379 11 384 15C387 17 387 18 387 20C386 25 388 28 395 35L402 42L399 43C396 44 358 60 357 60C357 61 347 94 347 95C347 96 359 92 373 87C403 77 428 69 429 69C429 69 425 75 419 82C413 89 406 98 403 101C398 109 401 108 362 124C348 129 336 134 336 134C336 135 333 141 330 150C307 205 308 203 301 210C297 214 292 221 288 226C273 245 258 264 258 263ZM427 204C427 199 485 90 490 84C491 84 494 84 500 85C505 86 512 87 514 87C517 88 519 89 520 90C520 90 510 105 497 124L475 156L451 180C438 194 427 204 427 204ZM406 136C407 124 408 114 408 113C409 112 433 98 435 98C436 98 437 96 432 121L427 143L417 150C412 155 407 158 406 158C406 158 406 148 406 136ZM439 135C440 124 445 90 445 89C447 88 469 80 470 81C470 81 468 91 465 103L460 124L450 134C445 139 440 143 440 143C439 143 439 140 439 135Z"],"pon":[520,297,"M323 296C302 290 292 271 300 254C305 244 313 239 330 234C383 222 420 197 456 149C473 126 477 123 490 123C502 123 515 131 518 142C527 165 495 216 452 248C410 280 348 303 323 296ZM154 295C141 292 137 288 134 273C132 265 125 222 120 190C116 160 116 163 113 164C112 164 99 168 85 172C41 186 32 187 19 183C4 179-3 162 2 147C10 127 29 118 84 107C96 104 107 102 107 101C107 101 106 98 105 94C99 74 97 61 101 53C107 40 128 29 147 29C169 29 177 40 177 73C177 83 177 88 178 88C179 88 185 86 193 84L207 81L204 76C191 56 197 29 217 14C242-4 271-4 289 15C314 42 302 84 266 96L260 98L260 105C259 125 245 133 191 145C180 148 180 147 182 159C186 175 192 223 194 242C197 276 193 286 175 293C169 295 157 296 154 295ZM42 292C26 286 21 269 27 246C35 221 50 196 62 189C69 185 86 185 93 189C109 197 110 213 97 249C85 281 74 292 55 293C48 293 44 293 42 292ZM240 251C227 246 218 234 203 204C192 183 192 175 203 165C220 149 242 154 266 178C284 196 288 209 282 227C276 243 253 256 240 251ZM366 172C350 167 309 151 303 147C289 136 289 116 303 100C316 85 333 83 360 94C389 106 404 122 404 138C404 160 386 177 366 172ZM256 63C268 57 270 40 258 34C244 26 226 43 234 56C238 64 248 67 256 63Z"],"shu":[520,266,"M8 258C11 255 14 252 14 251C14 251 15 250 16 249C17 248 19 244 19 242C19 242 20 241 20 240C22 237 22 236 19 238C16 239 16 238 21 234C25 231 26 229 26 227C26 226 27 225 27 224C28 223 29 222 28 222C28 221 60 197 61 198C62 198 86 181 120 157C144 140 146 138 171 118C216 81 246 58 270 42C277 37 277 37 256 58C235 78 217 98 182 138C139 187 131 194 76 230C56 242 57 242 63 236C66 233 68 230 68 230C67 230 67 230 51 240C45 244 38 249 36 250L32 252L36 247L42 242L37 245C35 246 31 249 28 250C24 253 22 254 24 252C24 251 24 251 23 252C22 252 17 255 12 258L2 264L8 258ZM24 221C28 216 42 207 40 209C38 212 30 218 24 221L20 223L24 221ZM192 189C192 188 194 187 197 185C202 182 203 180 200 181C199 182 202 179 206 175C210 171 213 168 212 168C211 168 211 168 212 166C216 161 216 160 213 161C211 162 209 162 209 162C209 161 217 156 218 156C218 156 220 155 222 153C227 149 250 140 277 132C287 129 290 128 291 127C291 125 294 118 298 109C301 101 304 94 304 93C304 93 291 99 276 106C261 113 247 119 244 120L240 122L242 120C243 118 244 117 244 116C244 116 245 115 246 114C246 113 247 112 247 111C246 111 247 109 247 108C249 106 248 103 246 103C245 104 246 102 248 100C253 94 253 94 249 94C247 95 245 95 245 95C245 94 257 88 258 88C258 89 262 87 266 86C282 78 340 57 341 58C341 59 340 60 338 62C335 67 336 67 344 64C347 63 349 62 350 62C350 62 346 68 342 74C333 88 313 122 314 123C314 123 325 121 336 118C361 111 367 110 366 111C366 112 365 112 364 112C363 112 363 112 364 113C365 114 366 115 365 115C365 116 368 116 373 116L380 115L376 117C373 118 360 123 348 127C336 132 323 136 321 138C319 139 300 146 280 154C259 162 233 172 222 177C192 189 192 189 192 189ZM38 158C43 153 46 150 46 150C45 150 46 148 46 146C47 145 47 143 47 143C46 143 46 142 47 141C48 139 48 139 47 139C45 140 45 139 47 137L49 133L44 136L40 138L46 132C54 124 55 120 48 124C43 127 42 127 46 122C53 115 77 103 108 91C123 85 138 79 150 73C156 71 163 68 166 68C168 67 172 66 174 65C180 62 180 63 172 69C164 76 160 80 164 79C165 78 164 79 162 81C161 82 160 84 160 84C159 85 155 89 149 93C138 100 132 105 135 103C145 98 108 124 82 139C63 150 61 151 66 147C71 143 68 144 56 151C50 155 45 158 44 158C43 158 40 159 36 161L30 165L38 158ZM379 158C380 157 386 149 392 141C411 116 432 84 453 48C463 32 471 22 472 22C472 23 475 22 477 20C480 18 482 17 483 17C483 17 487 15 492 13C497 11 501 9 502 9C503 10 513 5 516 3C526-6 468 68 451 84C441 95 413 124 392 146C384 154 378 160 379 158ZM380 93C380 90 380 81 380 73C381 55 384 41 386 45C386 46 388 45 390 43C392 41 393 40 393 41C393 41 394 41 395 40C396 39 398 38 399 37C400 37 403 36 405 34C407 33 409 32 410 32C410 32 412 30 415 28C417 26 419 25 419 25C419 29 398 75 395 78C394 79 392 82 390 84C388 86 386 89 385 90C384 91 383 93 382 95C379 99 379 99 380 93ZM46 88C57 78 59 76 62 73C63 71 66 69 67 68C69 66 69 66 66 68C62 69 61 69 64 67C66 65 67 62 65 63C63 65 64 62 67 58L70 53L67 54C65 54 62 55 61 55C60 56 61 54 65 52C69 50 72 47 74 46C80 40 154 13 159 15C160 15 160 15 160 14C159 13 159 13 160 14C161 14 167 12 174 9C186 5 189 4 184 7C174 14 168 21 172 21C173 21 171 24 167 28C164 32 162 34 164 34C168 32 160 38 147 45C140 49 132 54 128 57C124 59 115 64 107 69C99 73 90 78 86 80C82 82 80 82 81 82C81 81 82 80 82 80C82 80 83 79 84 78C85 76 82 77 73 82C66 86 60 89 60 89C59 89 60 88 64 81C65 79 64 80 58 82C55 85 49 87 47 89L42 91L46 88ZM412 83C412 82 416 59 418 50C420 41 425 30 426 31C426 32 432 28 433 26C434 25 439 23 451 17C453 16 456 14 457 13C461 10 461 10 448 35C434 60 433 61 425 69C421 73 416 78 415 80C413 84 412 85 412 83Z"],"zuza":[520,287,"M3 282C6 279 27 251 63 203C78 183 99 155 109 141C119 128 128 115 129 113C130 111 131 110 131 110C130 108 61 142 35 157C28 161 22 164 22 164C22 163 23 161 25 158C31 146 40 118 40 112C40 111 39 109 38 108C38 107 37 106 37 106C37 105 48 101 67 94C82 89 92 85 155 61C177 53 195 46 195 46C195 46 195 52 193 60C192 67 190 79 189 85L188 97L166 126C153 142 143 155 143 156C143 156 148 159 154 162C172 171 213 194 215 196C215 197 213 199 211 202C203 210 189 236 189 241C189 242 189 243 188 243C188 243 152 217 132 201L119 191L101 207C79 226 53 248 52 248C52 248 52 247 53 247C53 246 54 245 54 245C54 244 52 245 26 266C16 275 6 282 4 283L2 285L3 282ZM287 256C297 230 308 203 314 189C326 161 340 127 340 126C339 126 307 137 306 138C306 138 303 147 299 158L293 176L285 183C281 187 274 193 271 197C268 201 266 204 265 204C265 204 270 173 273 154C273 151 273 148 273 148C270 148 223 167 211 173C203 177 202 177 205 171C207 167 217 136 217 134C217 133 216 131 216 130C214 128 214 128 247 119C265 114 280 110 280 110C280 109 281 102 283 93C290 64 289 66 295 63C303 59 336 45 336 45C337 45 334 52 330 61C322 81 316 99 316 100C317 100 325 98 334 95L351 90L356 77C363 57 368 44 370 42C372 39 412 20 413 21C413 22 411 28 408 35C400 52 391 78 391 79C391 80 395 80 407 77C416 75 428 72 434 71L445 68L443 71C417 103 415 105 410 106C407 107 399 109 393 111L381 114L372 136C354 181 351 186 344 194C340 197 333 205 328 212C323 218 311 231 302 242C293 252 286 261 285 261C285 261 286 259 287 256ZM424 202C426 200 436 184 447 166C459 147 472 126 477 119L486 105L493 103C502 100 517 97 518 97C519 97 516 102 512 107C508 112 498 126 489 138C474 159 473 160 458 173C450 180 439 190 435 194C431 197 426 201 425 203L423 204L424 202ZM411 154C411 146 412 136 412 131L412 123L426 115C442 107 443 107 442 110C438 130 431 152 428 153C427 155 422 158 418 162L410 168L411 154ZM442 145C449 108 449 108 454 104C459 101 478 91 479 91C479 91 468 117 462 132C461 134 457 137 452 141C441 149 442 149 442 145ZM193 104C193 103 195 89 198 74C204 36 204 33 207 31C211 28 241 11 242 11C243 11 242 14 240 19C239 23 234 37 229 49C223 68 221 72 218 76C208 88 196 102 194 104L192 106L193 104ZM223 87C223 85 243 31 246 24C247 21 250 19 256 15C270 7 282 1 282 2C281 3 278 11 274 20C270 29 264 42 261 50L256 62L248 68C244 71 237 76 232 81C227 85 223 88 223 87ZM408 70C408 66 425 22 429 18C431 15 457 1 458 2C458 3 453 13 446 26C435 48 434 50 429 54C426 56 420 61 416 65C411 68 408 71 408 70ZM437 63C444 43 455 20 458 18C462 14 488 0 489 1C489 2 470 37 465 44C464 45 458 50 451 54C436 66 436 66 437 63Z"]};
// <<< words
const shapes = {}, baked = new Map();
const word = (name) => shapes[name] || (WORDS[name] && (shapes[name] = { w: WORDS[name][0], h: WORDS[name][1], p: new Path2D(WORDS[name][2]) }));
// The outline and fill are painted once per word and colour, so a word on screen costs one drawImage a frame.
function bake(name, fc, oc, dots) {
  const key = name + fc + oc + dots; let c = baked.get(key); if (c) return c;
  const s = word(name), pad = 24, e = s.w * 0.035;
  c = document.createElement('canvas'); c.width = s.w + pad * 2; c.height = s.h + pad * 2;
  const x = c.getContext('2d'); x.translate(pad, pad); x.lineJoin = 'round';
  x.strokeStyle = x.fillStyle = oc; x.lineWidth = e * 2; x.stroke(s.p); x.fill(s.p);
  if (dots) {   // screentone letters: dots in the outline colour on white
    const t = document.createElement('canvas'); t.width = 22; t.height = 44; const y = t.getContext('2d'); y.fillStyle = '#fff'; y.fillRect(0, 0, 22, 44); y.fillStyle = oc; y.beginPath();
    for (const [px, py] of [[0, 0], [22, 0], [0, 44], [22, 44], [11, 22]]) { y.moveTo(px + 5.2, py); y.arc(px, py, 5.2, 0, TAU); } y.fill(); x.fillStyle = x.createPattern(t, 'repeat');
  } else x.fillStyle = fc;
  x.fill(s.p); baked.set(key, c); return c;
}
// A word lands a size too big and wobbles while it stays. col: fill colour. edge: outline colour. dots: screentone letters.
function sfx(name, x, y, { size = 64, rot = -0.14, life = 0.95, col, edge, dots } = {}) {
  if (!word(name)) return; const s = new Spring(0.2, 520, 17); s.to = 1; let lastT = 0;
  const c = bake(name, col || P.sfx[0], edge || P.sfx[1], !!dots), k0 = size / WORDS[name][0];
  add(life, (k, t) => {
    const sc = s.step(t - lastT) * (1 - inn(clamp((k - 0.86) / 0.14))) * k0; lastT = t;
    g.translate(x + Math.sin(t * 31) * 0.8, y + Math.cos(t * 27) * 0.8); g.rotate(rot + Math.sin(t * 6) * 0.03);
    g.drawImage(c, -c.width / 2 * sc, -c.height / 2 * sc, c.width * sc, c.height * sc);
  });
}
// two lettering styles: hollow (white with an ink edge) and dotted (screentone letters)
const hollow = () => ({ col: '#ffffff', edge: '#1d1a4a' }), dotted = () => ({ dots: true, edge: '#1d1a4a' });

// ───────── for components ─────────
const at = (el, fx = 0.5, fy = 0.5) => { const b = el.getBoundingClientRect(); return { x: b.left + scrollX + b.width * fx, y: b.top + scrollY + b.height * fy, w: b.width, h: b.height }; };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// a press: squash flat while held, overshoot on release. Call step(dt) every frame.
function squashy(el, { low = 0.82, k = 520, d = 15, wide = 0.55 } = {}) {
  const s = new Spring(1, k, d), pop = new Spring(1, 300, 12), tilt = new Spring(0, 260, 10);
  el.addEventListener('pointerdown', () => { if (!el.disabled) s.to = low; });
  for (const e of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) el.addEventListener(e, () => { s.to = 1; });
  return { s, pop, tilt, step(dt) { const y = s.step(dt), p = pop.step(dt), r = tilt.step(dt), still = Math.abs(y - 1) < 0.001 && Math.abs(s.v) < 0.01 && Math.abs(p - 1) < 0.001 && Math.abs(r) < 0.02;
    el.style.transform = still ? '' : `rotate(${r}deg) scale(${(1 + (1 - y) * wide) * p}, ${y * p})`; } };
}
const BASE_CSS = `:host{display:inline-block;position:relative;isolation:isolate;vertical-align:middle;color:var(--sk-ink);font:500 15px/1.4 -apple-system,BlinkMacSystemFont,"Inter","Segoe UI",system-ui,sans-serif;-webkit-tap-highlight-color:transparent}
:host([hidden]){display:none}*{box-sizing:border-box}button,input{font:inherit;color:inherit;-webkit-tap-highlight-color:transparent}
:focus-visible{outline:2.5px solid var(--sk-acc);outline-offset:3px}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
canvas.back{position:absolute;left:-160px;top:-160px;width:calc(100% + 320px);height:calc(100% + 320px);pointer-events:none;z-index:-1}`;
// The base for every component: a shadow root built on first connect, one frame callback on the shared clock while it is on the page.
class Base extends HTMLElement {
  constructor() { super(); this.root = this.attachShadow({ mode: 'open', delegatesFocus: !!this.constructor.delegates }); if (this.constructor.formAssociated) this.internals = this.attachInternals(); }
  get petSurface() {
    const value = this.getAttribute('pet-surface')?.trim().toLowerCase();
    return value !== undefined && value !== 'false' && value !== '0';
  }
  set petSurface(enabled) {
    if (enabled) this.setAttribute('pet-surface', '');
    else this.removeAttribute('pet-surface');
  }
  get petSurfaceElement() { return this; }
  connectedCallback() {
    if (Object.hasOwn(this, 'petSurface')) {
      const enabled = this.petSurface;
      delete this.petSurface;
      this.petSurface = enabled;
    }
    // a component built from its <option>s waits until the parser has read them
    if (!this.ready && this.constructor.fromChildren && document.readyState === 'loading') { if (!this.waiting) { this.waiting = true; document.addEventListener('DOMContentLoaded', () => { this.waiting = false; if (this.isConnected) this.connectedCallback(); }, { once: true }); } return; }
    if (!this.ready) { this.ready = true; this.root.innerHTML = `<style>${BASE_CSS}${this.constructor.css || ''}</style>${this.render()}`; this.setup(); }
    this.tickFn ||= (dt) => this.frame(dt); frames.add(this.tickFn); start();
  }
  disconnectedCallback() { frames.delete(this.tickFn); }
  $(s) { return this.root.querySelector(s); }
  $$(s) { return [...this.root.querySelectorAll(s)]; }
  render() { return ''; } setup() {} frame() {}
  backLayer() { const c = document.createElement('canvas'); c.className = 'back'; c.setAttribute('aria-hidden', 'true'); this.root.prepend(c); return backLayer(c); }
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { bubbles: true, composed: true, detail })); }
}
const define = (tag, cls) => { if (!customElements.get(tag)) customElements.define(tag, cls); };

const api = window.SakugaFX = {
  version: 1, paused: false,
  get P() { return P; }, get calm() { return calm; }, get now() { return now; },
  TAU, clamp, lerp, rnd, Spring,
  advance, later, persist, blob, shape, get g() { return g; },
  puff, burst, shards, ring, splash, slash, lines, ticks, donut, wob, kira, sfx, hollow, dotted,
  at, esc, squashy, Base, define,
};
})();
// <<< sakuga core
component(window.SakugaFX);
})();
