// Formatting utilities for slow-burn big numbers, weights, durations, and HTML escaping.

const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc'];

export function fmtNum(n) {
  if (!Number.isFinite(n)) return '0';
  const sign = n < 0 ? '-' : '';
  let v = Math.abs(n);
  if (v < 1000) return sign + Math.floor(v).toLocaleString('en-US');
  let tier = 0;
  while (v >= 1000 && tier < SUFFIXES.length - 1) {
    v /= 1000;
    tier++;
  }
  const digits = v >= 100 ? 1 : v >= 10 ? 2 : 2;
  return sign + v.toFixed(digits).replace(/\.?0+$/, '') + SUFFIXES[tier];
}

export function fmtWeight(kg) {
  if (kg >= 1e6) return (kg / 1e6).toFixed(2) + ' 兆吨';
  if (kg >= 1000) return (kg / 1000).toFixed(2) + ' 吨';
  if (kg < 1) return Math.round(kg * 1000) + ' g';
  return kg.toFixed(2) + ' kg';
}

export function fmtDuration(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}小时 ${m}分`;
  if (m > 0) return `${m}分 ${s}秒`;
  return `${s}秒`;
}

export function fmtPct(v) {
  return `${Math.round(v * 100)}%`;
}

export function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
