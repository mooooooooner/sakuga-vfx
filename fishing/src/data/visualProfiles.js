// Visual Scale, Physical Size Tier, Struggle Behavior & Interactive Pet Profiles
// Keeps all economy/RNG data untouched while giving EVERY fish and EVERY pet dramatic
// real size differentiation (tiny minnow vs towering Leviathan!) and distinct tactile interactions.

export const SIZE_TIERS = {
  tiny:     { label: '袖珍', cls: 'sz-tiny',     codexPx: 36, leapMult: 0.56, arcH: 82,  dur: 0.78, shake: 0,    splash: 0.52, rodPull: 0.52 },
  small:    { label: '小型', cls: 'sz-small',    codexPx: 46, leapMult: 0.78, arcH: 98,  dur: 0.94, shake: 0,    splash: 0.78, rodPull: 0.72 },
  medium:   { label: '中型', cls: 'sz-medium',   codexPx: 58, leapMult: 1.08, arcH: 118, dur: 1.16, shake: 2.5,  splash: 1.08, rodPull: 0.92 },
  large:    { label: '大型', cls: 'sz-large',    codexPx: 68, leapMult: 1.52, arcH: 138, dur: 1.48, shake: 6.5,  splash: 1.48, rodPull: 1.15 },
  colossal: { label: '巨兽', cls: 'sz-colossal', codexPx: 76, leapMult: 2.15, arcH: 158, dur: 1.92, shake: 12.5, splash: 2.05, rodPull: 1.32 },
  titan:    { label: '泰坦', cls: 'sz-titan',    codexPx: 82, leapMult: 2.85, arcH: 176, dur: 2.40, shake: 20.0, splash: 2.75, rodPull: 1.48 },
};

// Map species id -> { sizeTier, behavior, customScale?, customQuip?, hoverHint? }
const SPECIES_OVERRIDES = {
  // Spot 1: 静谧苇塘
  crucian_carp:    { sizeTier: 'tiny',     behavior: 'flip',     customScale: 0.50 },
  river_crab:      { sizeTier: 'tiny',     behavior: 'pinch',    customScale: 0.52 },
  grass_carp:      { sizeTier: 'small',    behavior: 'splash',   customScale: 0.78 },
  silver_carp:     { sizeTier: 'small',    behavior: 'flip',     customScale: 0.84 },
  largemouth_bass: { sizeTier: 'medium',   behavior: 'thrash',   customScale: 1.00 },
  pond_turtle:     { sizeTier: 'medium',   behavior: 'heavy',    customScale: 1.06 },
  tricolor_koi:    { sizeTier: 'large',    behavior: 'graceful', customScale: 1.38 },
  giant_catfish:   { sizeTier: 'colossal', behavior: 'heavy',    customScale: 1.98 },
  kappa_hat:       { sizeTier: 'medium',   behavior: 'spin',     customScale: 1.08 },
  golden_koi_king: { sizeTier: 'colossal', behavior: 'golden',   customScale: 2.38 },

  // Spot 2: 珊瑚碧湾
  clownfish:       { sizeTier: 'tiny',     behavior: 'flip',     customScale: 0.44 },
  pufferfish:      { sizeTier: 'small',    behavior: 'puff',     customScale: 0.76 },
  sea_turtle:      { sizeTier: 'medium',   behavior: 'graceful', customScale: 1.18 },
  electric_eel:    { sizeTier: 'medium',   behavior: 'zap',      customScale: 1.24 },
  manta_ray:       { sizeTier: 'large',    behavior: 'glide',    customScale: 1.66 },
  pirate_compass:  { sizeTier: 'tiny',     behavior: 'spin',     customScale: 0.58 },
  hammerhead_shark:{ sizeTier: 'large',    behavior: 'thrash',   customScale: 1.78 },
  orca_whale:      { sizeTier: 'colossal', behavior: 'breach',   customScale: 2.35 },
  sunken_crown:    { sizeTier: 'medium',   behavior: 'golden',   customScale: 1.04 },
  ancient_mosasaur:{ sizeTier: 'titan',    behavior: 'breach',   customScale: 2.86 },

  // Spot 3: 深海热泉与沉船墓场
  nautilus:        { sizeTier: 'tiny',     behavior: 'spin',     customScale: 0.56 },
  anglerfish:      { sizeTier: 'small',    behavior: 'glow',     customScale: 0.86 },
  vampire_squid:   { sizeTier: 'small',    behavior: 'glide',    customScale: 0.90 },
  oarfish:         { sizeTier: 'large',    behavior: 'serpent',  customScale: 1.62 },
  thermal_crab:    { sizeTier: 'medium',   behavior: 'pinch',    customScale: 1.12 },
  atlantis_watch:  { sizeTier: 'tiny',     behavior: 'spin',     customScale: 0.54 },
  giant_squid:     { sizeTier: 'large',    behavior: 'tentacle', customScale: 1.82 },
  megalodon:       { sizeTier: 'colossal', behavior: 'thrash',   customScale: 2.48 },
  blue_whale:      { sizeTier: 'titan',    behavior: 'breach',   customScale: 3.12 },
  abyssal_kraken:  { sizeTier: 'titan',    behavior: 'tentacle', customScale: 3.05 },

  // Spot 4: 云海霓虹天港
  sky_flyingfish:  { sizeTier: 'small',    behavior: 'glide',    customScale: 0.82 },
  cloud_jelly:     { sizeTier: 'small',    behavior: 'puff',     customScale: 0.84 },
  weather_balloon: { sizeTier: 'medium',   behavior: 'float',    customScale: 1.16 },
  cyber_tuna:      { sizeTier: 'medium',   behavior: 'zap',      customScale: 1.18 },
  drone_koi:       { sizeTier: 'small',    behavior: 'hover',    customScale: 0.88 },
  lost_satellite:  { sizeTier: 'large',    behavior: 'spin',     customScale: 1.56 },
  sky_beluga:      { sizeTier: 'colossal', behavior: 'breach',   customScale: 2.18 },
  neon_ray:        { sizeTier: 'large',    behavior: 'glide',    customScale: 1.76 },
  classic_ufo:     { sizeTier: 'colossal', behavior: 'ufo_beam', customScale: 2.42 },
  sky_kunpeng:     { sizeTier: 'titan',    behavior: 'glide',    customScale: 3.08 },

  // Spot 5: 星轨碎带·近地宇宙
  photon_ray:      { sizeTier: 'small',    behavior: 'glide',    customScale: 0.92 },
  comet_jelly:     { sizeTier: 'small',    behavior: 'glow',     customScale: 0.90 },
  astro_helmet:    { sizeTier: 'tiny',     behavior: 'float',    customScale: 0.62 },
  meteor_crab:     { sizeTier: 'medium',   behavior: 'heavy',    customScale: 1.18 },
  dyson_shard:     { sizeTier: 'large',    behavior: 'golden',   customScale: 1.48 },
  warp_seahorse:   { sizeTier: 'medium',   behavior: 'blink',    customScale: 1.10 },
  nebula_dragon:   { sizeTier: 'colossal', behavior: 'serpent',  customScale: 2.14 },
  blackhole_whale: { sizeTier: 'titan',    behavior: 'gravity',  customScale: 2.84 },
  star_destroyer:  { sizeTier: 'titan',    behavior: 'hover',    customScale: 2.88 },
  supernova_phoenix:{ sizeTier: 'titan',   behavior: 'golden',   customScale: 2.98 },

  // Spot 6: 不可名状·旧日裂隙
  sanity_page:          { sizeTier: 'tiny',     behavior: 'float',    customScale: 0.56 },
  klein_bottle:         { sizeTier: 'tiny',     behavior: 'spin',     customScale: 0.62 },
  tentacle_eel:         { sizeTier: 'medium',   behavior: 'serpent',  customScale: 1.14 },
  void_eye_fish:        { sizeTier: 'medium',   behavior: 'glow',     customScale: 1.18 },
  deep_one_idol:        { sizeTier: 'medium',   behavior: 'heavy',    customScale: 1.06 },
  time_fossil:          { sizeTier: 'medium',   behavior: 'blink',    customScale: 1.16 },
  star_spawn:           { sizeTier: 'large',    behavior: 'tentacle', customScale: 1.80 },
  primordial_leviathan: { sizeTier: 'titan',    behavior: 'eldritch', customScale: 3.16 },
  old_one_cthulhu:      { sizeTier: 'titan',    behavior: 'eldritch', customScale: 3.35 },
  sakuga_keyframe:      { sizeTier: 'colossal', behavior: 'keyframe', customScale: 2.38 },
};

export function getFishVisualProfile(species) {
  if (!species) return { ...SIZE_TIERS.small, sizeTier: 'small', behavior: 'splash', baseScale: 0.8 };
  const ov = SPECIES_OVERRIDES[species.id];
  let tierKey = ov?.sizeTier;
  if (!tierKey) {
    const s = species.scale || 1;
    tierKey = s < 0.77 ? 'tiny' : s < 0.9 ? 'small' : s < 1.18 ? 'medium' : s < 1.55 ? 'large' : s < 1.9 ? 'colossal' : 'titan';
  }
  const tier = SIZE_TIERS[tierKey] || SIZE_TIERS.medium;
  return {
    ...tier,
    sizeTier: tierKey,
    behavior: ov?.behavior || 'splash',
    baseScale: ov?.customScale ?? tier.leapMult,
  };
}

/**
 * Computes the dramatic physical render size (in CSS px) for a leaping or swimming catch,
 * combining species size tier, actual rolled specimen weight within weightRange, and Crown bonus!
 */
export function calcFishDisplayPx(species, weight, isCrown, stageWidth, stageHeight) {
  const prof = getFishVisualProfile(species);
  const [minW, maxW] = species?.weightRange || [1, 2];
  const normW = maxW > minW ? Math.max(0, Math.min(1, (weight - minW) / (maxW - minW))) : 0.5;
  // Specimen weight gives a real visible range (~0.80× smallest -> ~1.25× biggest, plus Crown +22%!)
  const weightScale = 0.80 + normW * 0.45;
  const crownScale = isCrown ? 1.22 : 1.0;
  const wRef = stageWidth || 920;
  const hRef = stageHeight || Math.round(wRef * 0.625);
  const baseUnit = Math.max(42, Math.min(78, Math.min(wRef * 0.068, hRef * 0.118)));
  const raw = baseUnit * prof.baseScale * weightScale * crownScale;
  const softKnee = Math.min(wRef * 0.30, hRef * 0.46);
  const maxCap = Math.min(wRef * 0.40, hRef * 0.58);
  // Soft-compress past knee so Titans (Blue Whale, Kraken, Leviathan, Cthulhu) stay visibly differentiated!
  const shaped = raw <= softKnee ? raw : softKnee + (raw - softKnee) * 0.32;
  return Math.max(28, Math.min(maxCap, shaped));
}

// ─── Distinct Pet/Spirit Sizes, Silhouettes & Click-Interaction Behaviors ───
export const SPIRIT_PROFILES = {
  bubble_slime: {
    sizeLabel: '迷你软团',
    sizeCls: 'sz-tiny',
    stageScale: 0.68,
    basePx: 38,
    motion: 'hop',
    interactTip: '点击戳Q弹：立刻吐出气泡加速咬钩 +12%！',
    clickCooldown: 1.4,
    quips: ['波噜噜♪', '弹起来啦！', '泡泡推进！'],
  },
  volt_chick: {
    sizeLabel: '掌心雏鸟',
    sizeCls: 'sz-tiny',
    stageScale: 0.58,
    basePx: 32,
    motion: 'perch',
    interactTip: '点击摸毛蓄电：炸出电火花并缩短俯冲冷却 2.5s！',
    clickCooldown: 1.8,
    quips: ['啾电！⚡', '满格蓄能！', '噼里啪啦~'],
  },
  clockwork_finch: {
    sizeLabel: '袖珍发条',
    sizeCls: 'sz-small',
    stageScale: 0.78,
    basePx: 42,
    motion: 'flutter',
    interactTip: '点击上发条：齿轮狂转缩短采集冷却 2.5s + 掉粉尘！',
    clickCooldown: 2.2,
    quips: ['咔嗒咔嗒♪', '发条拉满！', '星尘回收中'],
  },
  koi_spirit: {
    sizeLabel: '灵动中鱼',
    sizeCls: 'sz-medium',
    stageScale: 0.96,
    basePx: 54,
    motion: 'figure8',
    interactTip: '点击唤福转圈：洒出金鳞星火并推进镀金冷却 2.5s！',
    clickCooldown: 2.0,
    quips: ['福运连连~', '游呀游♪', '金光闪闪！'],
  },
  mimic_pup: {
    sizeLabel: '岸边萌犬',
    sizeCls: 'sz-medium',
    stageScale: 1.08,
    basePx: 60,
    motion: 'patrol',
    interactTip: '点击摸狗头：兴奋汪叫！+5% FEVER 并推进寻宝雷达！',
    clickCooldown: 1.8,
    quips: ['汪呜！有宝箱！', '摇尾巴♪', '嗅到金光啦！'],
  },
  quantum_cube: {
    sizeLabel: '重型几何体',
    sizeCls: 'sz-large',
    stageScale: 1.18,
    basePx: 64,
    motion: 'orbit_poly',
    interactTip: '点击观测翻转：切换量子相位并缩短扫描冷却 3s！',
    clickCooldown: 2.2,
    quips: ['坍缩中…', '喵态叠加！', '相位跃迁★'],
  },
  chrono_moth: {
    sizeLabel: '大型天蛾',
    sizeCls: 'sz-large',
    stageScale: 1.38,
    basePx: 76,
    motion: 'glide_sky',
    interactTip: '点击拨动时轮：金色星钟共鸣，缩短时停冷却 3.5s！',
    clickCooldown: 2.5,
    quips: ['滴答…♪', '时间加速！', '星尘振翅~'],
  },
  mini_cthulhu: {
    sizeLabel: '巨型萌神',
    sizeCls: 'sz-colossal',
    stageScale: 1.66,
    basePx: 94,
    motion: 'loom_rift',
    interactTip: '点击逗弄触手：古神傲娇喷墨，+8% FEVER 并缩短偷渡冷却 3s！',
    clickCooldown: 2.2,
    quips: ['呼噜…ph’nglui~', '别扯触手喵！', '裂隙打开啦★'],
  },
};

export function getSpiritVisualProfile(spiritId) {
  return SPIRIT_PROFILES[spiritId] || {
    sizeLabel: '标准',
    sizeCls: 'sz-medium',
    stageScale: 1.0,
    basePx: 54,
    motion: 'figure8',
    interactTip: '点击精灵触发可爱互动加速！',
    clickCooldown: 2.0,
    quips: ['Nya~'],
  };
}
