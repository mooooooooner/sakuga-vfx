// Constellation Talent Star Map: 1 Center Origin + 4 Branches x (5 stat nodes + 3 game-changing Keystones) = 33 nodes!
// Coordinates are normalized in a [-360..360, -260..260] draggable star-map canvas.

export const TALENT_BRANCHES = {
  core:   { name: '原初猫星', color: '#ff5fa8' },
  surge:  { name: '狂澜钓艺', color: '#ff5964' }, // Top-Left: Fever, Chain Hook, Impact Flash
  loot:   { name: '宝藏猎手', color: '#f2a429' }, // Top-Right: Chest Upgrade, Chest Frenzy, Forge Master
  auto:   { name: '异界自动', color: '#2eb5ff' }, // Bottom-Left: Mecha Sidekick, Dual Bait, 48h Offline
  eye:    { name: '旧日之眼', color: '#9f4dff' }, // Bottom-Right: Variants, Cross-Dim Rift, Endless Depth
};

export const TALENTS = [
  // ─── CENTER ORIGIN ───
  {
    id: 'origin',
    branch: 'core',
    name: '猫猫垂钓觉醒',
    keystone: true,
    maxRank: 1,
    cost: 1,
    x: 0, y: 0,
    requires: [],
    desc: '开启天赋星图！全局渔获价值 +10%，垂钓速度 +8%，解锁四大星轨分支。',
    effect: (r) => ({ valueMult: 1 + 0.10 * r, speedMult: 1 + 0.08 * r }),
  },

  // ─── BRANCH 1: 狂澜钓艺 (Top-Left) ───
  {
    id: 'surge_speed',
    branch: 'surge', name: '迅捷挥竿', maxRank: 5, cost: 1,
    x: -95, y: -55, requires: ['origin'],
    desc: '每级提升甩竿与咬钩速度 +5%。',
    effect: (r) => ({ speedMult: 1 + 0.05 * r }),
  },
  {
    id: 'surge_fever_gain',
    branch: 'surge', name: '呼噜共振', maxRank: 5, cost: 1,
    x: -175, y: -35, requires: ['surge_speed'],
    desc: '每级使每次起竿与摸头获取的 Fever 能量 +14%。',
    effect: (r) => ({ feverGainMult: 1 + 0.14 * r }),
  },
  {
    id: 'surge_auto_fever',
    branch: 'surge', name: '基石：狂热永动', keystone: true, maxRank: 1, cost: 2,
    x: -175, y: -125, requires: ['surge_speed'],
    desc: '【可视质变】挂机时能量攒满自动引爆粉紫电光 Fever（速度×1.65 + 价值×1.35 + 持续延长 3 秒）！',
    effect: (r) => (r ? { autoFever: true, feverDurationAdd: 3 } : {}),
  },
  {
    id: 'surge_value',
    branch: 'surge', name: '热血加码', maxRank: 5, cost: 1,
    x: -260, y: -95, requires: ['surge_auto_fever'],
    desc: '每级提升全局渔获价值 +6%。',
    effect: (r) => ({ valueMult: 1 + 0.06 * r }),
  },
  {
    id: 'surge_chain',
    branch: 'surge', name: '基石：连环糖葫芦', keystone: true, maxRank: 1, cost: 3,
    x: -270, y: -185, requires: ['surge_auto_fever'],
    desc: '【可视质变】每次起竿 14% 概率鱼尾咬鱼嘴，像糖葫芦一样一次串出 2~3 条鱼连飞入篓！',
    effect: (r) => (r ? { chainHookChance: 0.14 } : {}),
  },
  {
    id: 'surge_flash',
    branch: 'surge', name: '基石：原画一闪', keystone: true, maxRank: 1, cost: 4,
    x: -345, y: -155, requires: ['surge_chain', 'surge_value'],
    desc: '【终极演出】钓起稀有及以上时触发黑白高反差作画冲击帧（挂机 65% 触发，手点 100%），收益直接 ×1.85！',
    effect: (r) => (r ? { sakugaFlash: true } : {}),
  },

  // ─── BRANCH 2: 宝藏猎手 (Top-Right) ───
  {
    id: 'loot_chest_rate',
    branch: 'loot', name: '磁力寻箱', maxRank: 5, cost: 1,
    x: 95, y: -55, requires: ['origin'],
    desc: '每级提升宝箱掉率 +7%。',
    effect: (r) => ({ chestRateMult: 1 + 0.07 * r }),
  },
  {
    id: 'loot_discount',
    branch: 'loot', name: '精工锻打', maxRank: 5, cost: 1,
    x: 175, y: -35, requires: ['loot_chest_rate'],
    desc: '每级降低装备金币强化费用 5%，拆解粉尘 +10%。',
    effect: (r) => ({ upgradeDiscount: 0.05 * r, dustMult: 1 + 0.10 * r }),
  },
  {
    id: 'loot_chest_upgrade',
    branch: 'loot', name: '基石：幸运升阶箱', keystone: true, maxRank: 1, cost: 2,
    x: 175, y: -125, requires: ['loot_chest_rate'],
    desc: '【可视质变】开箱瞬间 12% 概率触发「ドン!」金光变身，宝箱品质原地跃升一阶！',
    effect: (r) => (r ? { chestUpgradeChance: 0.12 } : {}),
  },
  {
    id: 'loot_luck',
    branch: 'loot', name: '欧皇直觉', maxRank: 5, cost: 1,
    x: 260, y: -95, requires: ['loot_chest_upgrade'],
    desc: '每级提升史诗/传说/神话装备与鱼类权重 +10%。',
    effect: (r) => ({ luckAdd: 0.10 * r }),
  },
  {
    id: 'loot_frenzy',
    branch: 'loot', name: '基石：宝箱狂潮', keystone: true, maxRank: 1, cost: 3,
    x: 270, y: -185, requires: ['loot_chest_upgrade'],
    desc: '【可视质变】每累计钓满 300 竿触发 8 秒「宝箱狂潮」，水面漂满浮箱，大幅爆出宝箱！',
    effect: (r) => (r ? { chestFrenzyEvery: 300 } : {}),
  },
  {
    id: 'loot_master_forge',
    branch: 'loot', name: '基石：神话工坊', keystone: true, maxRank: 1, cost: 4,
    x: 345, y: -155, requires: ['loot_frenzy', 'loot_luck'],
    desc: '【终极刷宝】套装定向锻造消耗降低 35%，且锻造与开箱装备必定附带 +1 条额外极品词缀！',
    effect: (r) => (r ? { extraAffix: 1, forgeDiscount: 0.35 } : {}),
  },

  // ─── BRANCH 3: 异界自动化 (Bottom-Left) ───
  {
    id: 'auto_offline',
    branch: 'auto', name: '深海自动导航', maxRank: 5, cost: 1,
    x: -95, y: 55, requires: ['origin'],
    desc: '每级提升离线挂机效率 +5%（基础 62% 起）与离线收益时长 +2.4 小时。',
    effect: (r) => ({ offlineMult: 1 + 0.05 * r, offlineHoursAdd: 2.4 * r }),
  },
  {
    id: 'auto_spirit_cd',
    branch: 'auto', name: '精灵协奏', maxRank: 5, cost: 1,
    x: -175, y: 35, requires: ['auto_offline'],
    desc: '每级缩短全部出战精灵技能冷却 5%，并提高精灵蛋掉率 +8%。',
    effect: (r) => ({ spiritCdMult: Math.max(0.70, 1 - 0.05 * r), eggRateMult: 1 + 0.08 * r }),
  },
  {
    id: 'auto_mecha',
    branch: 'auto', name: '基石：Koma-Mecha 副手', keystone: true, maxRank: 1, cost: 2,
    x: -175, y: 125, requires: ['auto_offline'],
    desc: '【可视质变】岸边永久部署一台自律型 Koma-Mecha 机甲猫副手，与你同步甩竿自动挂机！',
    effect: (r) => (r ? { mechaHelper: true } : {}),
  },
  {
    id: 'auto_value',
    branch: 'auto', name: '全自动冷链', maxRank: 5, cost: 1,
    x: -260, y: 95, requires: ['auto_mecha'],
    desc: '每级使所有副手与分身收益提升 +10%，离线效率 +3%。',
    effect: (r) => ({ helperValueMult: 1 + 0.10 * r, offlineMult: 1 + 0.03 * r }),
  },
  {
    id: 'auto_dual_bait',
    branch: 'auto', name: '基石：双饵共鸣', keystone: true, maxRank: 1, cost: 3,
    x: -270, y: 185, requires: ['auto_mecha'],
    desc: '【机制质变】允许同时装备 2 种功能鱼饵并叠加生效，同时 35% 概率不消耗鱼饵！',
    effect: (r) => (r ? { dualBait: true, baitSaveChance: 0.35 } : {}),
  },
  {
    id: 'auto_voyage',
    branch: 'auto', name: '基石：36h 星海远航', keystone: true, maxRank: 1, cost: 4,
    x: -345, y: 155, requires: ['auto_dual_bait', 'auto_value'],
    desc: '【超长线挂机核心】离线挂机上限暴增至 36 小时（效率最高 100%），并大幅提升离线宝箱与精灵蛋打捞率！',
    effect: (r) => (r ? { offlineHoursAdd: 12, offlineMult: 1.15, offlineBonusChest: true } : {}),
  },

  // ─── BRANCH 4: 不可名状之眼 (Bottom-Right) ───
  {
    id: 'eye_crown',
    branch: 'eye', name: '巨物引潮', maxRank: 5, cost: 1,
    x: 95, y: 55, requires: ['origin'],
    desc: '每级提升皇冠巨物概率 +4%，巨物价值系数额外提升 +8%。',
    effect: (r) => ({ crownAdd: 0.04 * r, crownValueAdd: 0.08 * r }),
  },
  {
    id: 'eye_crystal',
    branch: 'eye', name: '星尘共鸣', maxRank: 5, cost: 1,
    x: 175, y: 35, requires: ['eye_crown'],
    desc: '每级提升史诗以上钓物掉落深渊结晶数量 +14%。',
    effect: (r) => ({ crystalMult: 1 + 0.14 * r }),
  },
  {
    id: 'eye_variant',
    branch: 'eye', name: '基石：异色观测者', keystone: true, maxRank: 1, cost: 2,
    x: 175, y: 125, requires: ['eye_crown'],
    desc: '【可视质变】解锁 ⚡赛博故障 / 👁️深渊畸变 / ✏️原画手稿 3 种华丽变异鱼形态（最高 11 倍价值）！',
    effect: (r) => (r ? { unlockAllVariants: true, variantMult: 1.35 } : {}),
  },
  {
    id: 'eye_mutant_boost',
    branch: 'eye', name: '不可名状增幅', maxRank: 5, cost: 1,
    x: 260, y: 95, requires: ['eye_variant'],
    desc: '每级提升所有特殊变异触发率 +16%。',
    effect: (r) => ({ variantMult: 1 + 0.16 * r }),
  },
  {
    id: 'eye_rift',
    branch: 'eye', name: '基石：跨维时空裂隙', keystone: true, maxRank: 1, cost: 3,
    x: 270, y: 185, requires: ['eye_variant'],
    desc: '【可视质变】水面每 55 秒开启紫色次元裂隙，期间抛竿有 25% 概率跨级偷钓更高钓点的奇物与宝箱！',
    effect: (r) => (r ? { crossDimRift: true } : {}),
  },
  {
    id: 'eye_endless',
    branch: 'eye', name: '基石：无尽深渊潜航', keystone: true, maxRank: 1, cost: 4,
    x: 345, y: 155, requires: ['eye_rift', 'eye_mutant_boost'],
    desc: '【终局挑战】开启「无尽裂隙深度 Depth 1→∞」滑块！每提升 1 层，价值 +18%、异色率 +8%，挑战极限刷宝！',
    effect: (r) => (r ? { unlockEndless: true } : {}),
  },
];

export const TALENT_MAP = Object.fromEntries(TALENTS.map((t) => [t.id, t]));
