// 7 equipment slots x 12 thematic fishing sets (84 gear pieces + 12 set emblems).
// Every set unlocks distinct VISUAL & MECHANIC transformations at 2 / 4 / 7 pieces!

export const GEAR_SLOTS = [
  { id: 'rod',    name: '钓竿', short: '竿', primaryStat: 'power',     visual: 'Koma 手持钓竿与挥竿光轨' },
  { id: 'reel',   name: '渔轮', short: '轮', primaryStat: 'speed',     visual: '收线速度与拉扯过载火花' },
  { id: 'line',   name: '鱼线', short: '线', primaryStat: 'multi',     visual: '水面鱼线材质（丝/电/光束/触手）' },
  { id: 'bobber', name: '浮漂', short: '漂', primaryStat: 'luck',      visual: '水面悬浮的实体浮漂外观' },
  { id: 'hook',   name: '鱼钩', short: '钩', primaryStat: 'crit',      visual: '咬钩穿刺与暴击斩击特效' },
  { id: 'hat',    name: '钓帽', short: '帽', primaryStat: 'value',     visual: '直接穿戴在 Koma 头顶！' },
  { id: 'creel',  name: '鱼篓', short: '篓', primaryStat: 'chestRate', visual: '摆放在小猫身旁岸边！' },
];

export const GEAR_SLOT_MAP = Object.fromEntries(GEAR_SLOTS.map((s) => [s.id, s]));

export const AFFIX_POOL = [
  { id: 'valuePct',   label: '渔获售价', unit: '%', min: 4,  max: 12 },
  { id: 'speedPct',   label: '甩竿提速', unit: '%', min: 3,  max: 10 },
  { id: 'luckPct',    label: '稀有权重', unit: '%', min: 5,  max: 16 },
  { id: 'chestPct',   label: '宝箱掉率', unit: '%', min: 4,  max: 12 },
  { id: 'multiPct',   label: '双倍上钩', unit: '%', min: 2,  max: 8 },
  { id: 'variantPct', label: '变异增幅', unit: '%', min: 6,  max: 20 },
  { id: 'crownPct',   label: '皇冠巨物', unit: '%', min: 4,  max: 14 },
  { id: 'feverPct',   label: '狂热充能', unit: '%', min: 6,  max: 18 },
];

export const AFFIX_MAP = Object.fromEntries(AFFIX_POOL.map((a) => [a.id, a]));

export const SETS = [
  // ─── SPOT 1 ───
  {
    id: 'set01_bamboo',
    spotId: 'spot1',
    tier: 1,
    name: '竹影居合',
    tag: '双浮漂 · 居合斩',
    color: '#2bb673',
    lineStyle: { color: '#2bb673', glow: '#98f5c4', kind: 'silk', width: 2.4 },
    rodColor: '#3aa86b',
    pieces: {
      rod: '竹影居合竿', reel: '樱雕竹木轮', line: '青叶素丝线',
      bobber: '朱漆竹漂', hook: '斩水樱刃钩', hat: '浪客竹编斗笠', creel: '青竹编织鱼篓',
    },
    bonuses: {
      2: {
        title: '竹风轻舞',
        desc: '挥竿飘散翠竹叶与粉色风痕，甩竿与咬钩速度 +15%。',
        visualTag: 'bamboo_leaves',
        mods: { speedMult: 1.15 },
      },
      4: {
        title: '双影分漂',
        desc: '【可视质变】水面同时抛出 2 个独立浮漂并行垂钓，双线同时上钩！',
        visualTag: 'dual_bobber',
        mods: { extraBobbers: 1 },
      },
      7: {
        title: '居合·水切斩',
        desc: '【大招质变】每次起竿 Koma 化残影斩出粉色新月斩击，渔获价值 ×1.38，每 180 刀劈开河底暗箱必掉 1 个宝箱！',
        visualTag: 'iaido_slash',
        mods: { valueMult: 1.38, iaidoEvery: 180 },
      },
    },
  },
  {
    id: 'set02_koi',
    spotId: 'spot1',
    tier: 1,
    name: '锦鲤福神',
    tag: '福鲤巡游 · 聚宝阵',
    color: '#f05a4f',
    lineStyle: { color: '#f2a429', glow: '#ffe182', kind: 'gold', width: 2.6 },
    rodColor: '#e24a42',
    pieces: {
      rod: '朱红御币神竿', reel: '螺钿锦鲤轮', line: '招财金缕线',
      bobber: '达摩锦鲤漂', hook: '金铃祈福钩', hat: '祭典锦鲤狐面', creel: '聚宝瓷鲤坛',
    },
    bonuses: {
      2: {
        title: '锦鲤护佑',
        desc: '水面隐现游弋金鲤影，渔获价值 +16%，稀有度权重 +14%。',
        visualTag: 'koi_aura',
        mods: { valueMult: 1.16, luckAdd: 0.14 },
      },
      4: {
        title: '福鲤巡游环',
        desc: '【可视质变】每 12 秒一条发光大锦鲤游过浮漂，触碰瞬间立即强制咬钩且必出精良及以上！',
        visualTag: 'koi_patrol',
        mods: { koiPatrolSec: 12 },
      },
      7: {
        title: '百福聚宝阵',
        desc: '【大招质变】每钓满 200 竿，水面升起金色神祠鸟居并天降 1 个福运宝箱 + 全屏金币喷泉，宝箱掉率 +22%！',
        visualTag: 'torii_rain',
        mods: { toriiEvery: 200, valueMult: 1.35, chestRateMult: 1.22 },
      },
    },
  },

  // ─── SPOT 2 ───
  {
    id: 'set03_pirate',
    spotId: 'spot2',
    tier: 2,
    name: '海盗舰长',
    tag: '岸炮轰击 · 幽灵舰队齐射',
    color: '#d97b29',
    lineStyle: { color: '#d49a47', glow: '#ffe0a3', kind: 'rope', width: 3.0 },
    rodColor: '#8d5027',
    pieces: {
      rod: '弯刀舰长重竿', reel: '船舵黄铜轮', line: '金丝锚链缆',
      bobber: '引信炮弹漂', hook: '黄金双爪锚钩', hat: '黑珍珠猫骷髅船长帽', creel: '黄铜海盗宝箱篓',
    },
    bonuses: {
      2: {
        title: '甲板火炮手',
        desc: '岸边部署一门可视化青铜加农炮，渔获价值 +18%，皇冠巨物率 +10%。',
        visualTag: 'dock_cannon',
        mods: { valueMult: 1.18, crownAdd: 0.10 },
      },
      4: {
        title: '舰炮支援轰击',
        desc: '【可视质变】出现稀有及以上目标时加农炮自动开火秒杀挣扎，额外震起 1 条伴生鱼且速度 +12%！',
        visualTag: 'cannon_support',
        mods: { cannonBonusFish: 1, speedMult: 1.12 },
      },
      7: {
        title: '幽灵舰队齐射',
        desc: '【大招质变】每钓满 180 竿，海面浮现巨型漫画海盗船剪影万炮齐发，轰出 4~6 条鱼与 1 个宝箱，渔获价值 ×1.45！',
        visualTag: 'pirate_barrage',
        mods: { pirateEvery: 180, valueMult: 1.45 },
      },
    },
  },
  {
    id: 'set04_volt',
    spotId: 'spot2',
    tier: 2,
    name: '潮汐雷鳗',
    tag: '电弧鱼线 · 雷暴连锁',
    color: '#1da1f2',
    lineStyle: { color: '#42dcff', glow: '#fff066', kind: 'lightning', width: 2.8 },
    rodColor: '#2596e8',
    pieces: {
      rod: '特斯拉电磁竿', reel: '涡轮电弧轮', line: '高压等离子线',
      bobber: '避雷光球漂', hook: '双叉雷霆钩', hat: '雷鸣猫耳护目盔', creel: '高压冷链电池箱',
    },
    bonuses: {
      2: {
        title: '高压鱼线',
        desc: '鱼线化作跳动蓝白电弧，咬钩速度 +18%，每次起竿迸发电火花。',
        visualTag: 'volt_line',
        mods: { speedMult: 1.18 },
      },
      4: {
        title: '连锁电导弹射',
        desc: '【可视质变】起竿时高压闪电在水面呈折线弹射，额外电晕弹起 1 条过载伴生鱼！',
        visualTag: 'chain_lightning',
        mods: { chainMin: 1, chainMax: 1 },
      },
      7: {
        title: '雷暴狂潮领域',
        desc: '【大招质变】天空持续劈下自动落雷，所有钓物获得可视「⚡过载金边」售价 ×1.50，且 10% 概率直接升阶！',
        visualTag: 'thunderstorm',
        mods: { valueMult: 1.50, upgradeChance: 0.10 },
      },
    },
  },

  // ─── SPOT 3 ───
  {
    id: 'set05_sub',
    spotId: 'spot3',
    tier: 3,
    name: '泰坦潜艇',
    tag: '深海声呐 · 泰坦鱼叉机甲',
    color: '#e6b800',
    lineStyle: { color: '#58f2b8', glow: '#a9ffde', kind: 'cable', width: 3.1 },
    rodColor: '#e5a812',
    pieces: {
      rod: '液压泰坦鱼叉竿', reel: '深海声呐绞盘', line: '钛合金牵引缆',
      bobber: '深海声呐浮标', hook: '三爪钛金抓钩', hat: '黄铜复古潜水盔', creel: '深潜加压观测舱',
    },
    bonuses: {
      2: {
        title: '声呐扫描环',
        desc: '浮漂周期发出翠绿声呐波纹，稀有以上权重 +25%，宝箱率 +16%。',
        visualTag: 'sonar_ping',
        mods: { luckAdd: 0.25, chestRateMult: 1.16 },
      },
      4: {
        title: '水下透视锁敌',
        desc: '【可视质变】声呐直接显形水下巨物与宝箱剪影并发射锁定线，稀有权重 +38%，皇冠率 +16%！',
        visualTag: 'sonar_lock',
        mods: { luckAdd: 0.38, crownAdd: 0.16 },
      },
      7: {
        title: '泰坦鱼叉外骨骼',
        desc: '【大招质变】Koma 背后展开大型液压机械钓臂，35% 概率强制拉出「皇冠巨物」，渔获价值 ×1.58！',
        visualTag: 'titan_mech_arm',
        mods: { valueMult: 1.58, forcedCrownChance: 0.35 },
      },
    },
  },
  {
    id: 'set06_ghost',
    spotId: 'spot3',
    tier: 3,
    name: '幽冥船灵',
    tag: '幽灵猫分身 · 四猫齐钓',
    color: '#46d8d2',
    lineStyle: { color: '#7ef9ff', glow: '#b8b3ff', kind: 'ghost', width: 2.6 },
    rodColor: '#48c9c4',
    pieces: {
      rod: '鬼火漂木魂竿', reel: '幽灵罗盘魂轮', line: '灵质光丝线',
      bobber: '鬼火船灯漂', hook: '幽冥月镰钩', hat: '幽灵船长双角帽', creel: '灵火封印提灯篓',
    },
    bonuses: {
      2: {
        title: '灵魂灯塔',
        desc: '岸边飘浮幽蓝鬼火，离线挂机收益 +15%，渔获价值 +18%。',
        visualTag: 'ghost_lantern',
        mods: { offlineMult: 1.15, valueMult: 1.18 },
      },
      4: {
        title: '幽灵猫助手',
        desc: '【可视质变】岸边常驻召唤 1 只半透明青紫幽灵小猫，独立持竿同步甩竿起鱼！',
        visualTag: 'ghost_clone_1',
        mods: { ghostClones: 1 },
      },
      7: {
        title: '幽灵水手舰队',
        desc: '【大招质变】同屏召唤 3 只幽灵小猫一字排开，4 猫 4 竿协同收网，垂钓速度 +14%，价值 ×1.38！',
        visualTag: 'ghost_clone_3',
        mods: { ghostClones: 3, speedMult: 1.14, valueMult: 1.38 },
      },
    },
  },

  // ─── SPOT 4 ───
  {
    id: 'set07_cyber',
    spotId: 'spot4',
    tier: 4,
    name: '赛博超频',
    tag: '光剑残影 · 卫星轨道炮',
    color: '#ff42a1',
    lineStyle: { color: '#ff42a1', glow: '#40f5ff', kind: 'laser', width: 2.6 },
    rodColor: '#ff42a1',
    pieces: {
      rod: '霓虹光剑钓竿', reel: '全息陀螺轮', line: '品红光纤激光线',
      bobber: '全息金字塔浮标', hook: '故障等离子钩', hat: '赛博猫耳霓虹目镜', creel: '低温数据冷藏舱',
    },
    bonuses: {
      2: {
        title: '全息准星瞄准',
        desc: '鱼线变为激光束，水面叠加霓虹扫描框，甩竿速度 +20%，变异率 ×1.28。',
        visualTag: 'cyber_hud',
        mods: { speedMult: 1.20, variantMult: 1.28 },
      },
      4: {
        title: '神经超频残影',
        desc: '【可视质变】连续起鱼叠加超频层数（最高 5 层，每层速度与价值 +5%），Koma 拉出粉青残影！',
        visualTag: 'cyber_overclock',
        mods: { overclockMax: 5 },
      },
      7: {
        title: '轨道卫星光束',
        desc: '【大招质变】每 90 秒天降红色全息锁定框，轨道光炮轰入水中传送 4~6 件奇物并概率空投数据舱，价值 ×1.62！',
        visualTag: 'orbital_beam',
        mods: { orbitalSec: 90, valueMult: 1.62 },
      },
    },
  },
  {
    id: 'set08_wind',
    spotId: 'spot4',
    tier: 4,
    name: '风神翼猫',
    tag: '空中二段甩 · 吸鱼龙卷',
    color: '#34d2c6',
    lineStyle: { color: '#8af7ef', glow: '#ffffff', kind: 'wind', width: 2.5 },
    rodColor: '#36c7bc',
    pieces: {
      rod: '羽翼疾风长竿', reel: '涡扇风轮', line: '天青疾风丝带',
      bobber: '飞翼螺旋云漂', hook: '银羽鹰爪钩', hat: '天使翼飞行护目帽', creel: '飞翼迷你空艇篓',
    },
    bonuses: {
      2: {
        title: '疾风顺流',
        desc: 'Koma 围巾化作疾风气旋，抛竿后摇大幅缩减，垂钓速度 +24%。',
        visualTag: 'wind_trail',
        mods: { speedMult: 1.24 },
      },
      4: {
        title: '凌空二段抛投',
        desc: '【可视质变】每次起鱼瞬间自动反手再甩一竿形成连击，24% 概率瞬间双连收！',
        visualTag: 'air_double_cast',
        mods: { doubleCastChance: 0.24 },
      },
      7: {
        title: '苍穹吸鱼龙卷',
        desc: '【大招质变】场景中央卷起旋转的漫画风龙卷漩涡，每 6.5 秒自动将云海鱼群吸入鱼篓，渔获价值 ×1.55！',
        visualTag: 'tornado_vortex',
        mods: { tornadoSec: 6.5, valueMult: 1.55 },
      },
    },
  },

  // ─── SPOT 5 ───
  {
    id: 'set09_singularity',
    spotId: 'spot5',
    tier: 5,
    name: '星际奇点',
    tag: '黑洞浮漂 · 白洞超新星喷发',
    color: '#8e5cff',
    lineStyle: { color: '#b78cff', glow: '#ff9d42', kind: 'gravity', width: 3.0 },
    rodColor: '#7b48f5',
    pieces: {
      rod: '星轨引力权杖竿', reel: '行星光环陀螺轮', line: '暗物质引力弦',
      bobber: '微型黑洞奇点漂', hook: '新月引力爪钩', hat: '星环巫师王冠', creel: '黑洞收纳反应背囊',
    },
    bonuses: {
      2: {
        title: '吸积盘扭曲',
        desc: '浮漂化作发光橙紫吸积盘黑洞，吸引周围星尘，渔获价值 +22%，稀有度权重 +35%。',
        visualTag: 'blackhole_bobber',
        mods: { valueMult: 1.22, luckAdd: 0.35 },
      },
      4: {
        title: '引力视界吞噬',
        desc: '【可视质变】黑洞吞噬星尘逐渐膨胀，32% 概率把附近星海鱼群同步吸入并额外提供 +1 收获！',
        visualTag: 'gravity_pull',
        mods: { extraFishChance: 0.32 },
      },
      7: {
        title: '白洞超新星喷发',
        desc: '【大招质变】吞满 160 次后奇点反转炸裂为眩目白洞，喷涌 6~8 件宇宙奇物与 1 个奇点匣，价值 ×1.72！',
        visualTag: 'whitehole_burst',
        mods: { whiteholeEvery: 160, valueMult: 1.72 },
      },
    },
  },
  {
    id: 'set10_quantum',
    spotId: 'spot5',
    tier: 5,
    name: '量子观测',
    tag: '叠加态分裂 · 薛定谔跃迁',
    color: '#00c4e8',
    lineStyle: { color: '#00e5ff', glow: '#ff5fa8', kind: 'quantum', width: 2.6 },
    rodColor: '#00b4d8',
    pieces: {
      rod: '棱镜折射量子竿', reel: '原子轨环轮', line: '波函数概率弦',
      bobber: '薛定谔晶棱漂', hook: '双态相位叠钩', hat: '量子学者棱镜贝雷帽', creel: '薛定谔叠加盲盒篓',
    },
    bonuses: {
      2: {
        title: '波函数鱼线',
        desc: '鱼线化为动态正弦波函数，变异概率 ×1.45，宝箱掉率 +22%。',
        visualTag: 'quantum_wave',
        mods: { variantMult: 1.45, chestRateMult: 1.22 },
      },
      4: {
        title: '观测叠加分裂',
        desc: '【可视质变】每条钓上的鱼落地时呈现青粉双影，100% 坍缩分裂为 2 条独立结算的鱼！',
        visualTag: 'quantum_split',
        mods: { splitMultiplier: 2 },
      },
      7: {
        title: '薛定谔的奇迹',
        desc: '【大招质变】开箱触发「量子双生」额外多掉 1 件装备；14% 概率使钓物量子跃迁晋升 2 个稀有度，价值 ×1.48！',
        visualTag: 'schrodinger_leap',
        mods: { chestDoubleLoot: true, leapChance: 0.14, valueMult: 1.48 },
      },
    },
  },

  // ─── SPOT 6 ───
  {
    id: 'set11_eldritch',
    spotId: 'spot6',
    tier: 6,
    name: '古神契约',
    tag: '深渊触手 · 旧日畸变',
    color: '#b53dff',
    lineStyle: { color: '#9c27ff', glow: '#ff3878', kind: 'tentacle', width: 3.4 },
    rodColor: '#7a22cc',
    pieces: {
      rod: '曜石秘眼古神竿', reel: '星象符文秘轮', line: '深渊触手魔索',
      bobber: '古神凝视金眼漂', hook: '绯红符文獠牙钩', hat: '旧日第三眼王冠', creel: '深渊符文封印提灯',
    },
    bonuses: {
      2: {
        title: '深渊回望',
        desc: '鱼线化作蠕动紫黑触手，水下睁开金色巨瞳，渔获价值 +25%，深渊结晶掉落 +45%。',
        visualTag: 'eldritch_eye',
        mods: { valueMult: 1.25, crystalMult: 1.45 },
      },
      4: {
        title: '深渊触手协同捕捞',
        desc: '【可视质变】水下常驻伸出 2 条自主触手，每 7.5 秒直接把深渊奇物甩上岸边！',
        visualTag: 'abyss_tentacles',
        mods: { tentacleSec: 7.5 },
      },
      7: {
        title: '旧日低语·万物畸变',
        desc: '【大招质变】裂隙开启全屏漫画暗紫集中线，22% 概率将钓物畸变为「👁️深渊畸变」形态，渔获价值 ×1.78！',
        visualTag: 'eldritch_mutate',
        mods: { eldritchMutateChance: 0.22, valueMult: 1.78 },
      },
    },
  },
  {
    id: 'set12_sakuga',
    spotId: 'spot6',
    tier: 6,
    name: '创世作画师',
    tag: '原画彩墨 · 四格无限分镜',
    color: '#ff3377',
    lineStyle: { color: '#ff3377', glow: '#5a4fd8', kind: 'sakuga', width: 3.2 },
    rodColor: '#ff3377',
    pieces: {
      rod: '创世原画金笔竿', reel: '定位尺胶片轮', line: '彩虹集中线墨丝',
      bobber: '爆裂冲击星浮漂', hook: '作画钢笔尖钩', hat: '原画宗师粉星贝雷帽', creel: '无限分镜原画夹',
    },
    bonuses: {
      2: {
        title: '一拍一作画魂',
        desc: '所有特效升级为高燃彩墨与特大漫画拟声词，速度 +28%，渔获价值 +25%。',
        visualTag: 'sakuga_ink',
        mods: { speedMult: 1.28, valueMult: 1.25 },
      },
      4: {
        title: '关键帧跳跃',
        desc: '【可视质变】任意钓物 10% 概率直接转化为珍稀「✏️原画线稿」形态，且所有技能冷却缩短 20%！',
        visualTag: 'keyframe_skip',
        mods: { sakugaVariantChance: 0.10, cdMult: 0.80 },
      },
      7: {
        title: '作画崩坏·四格无限分镜',
        desc: '【终极质变】每 85 秒舞台切分为 4 格热血漫画分镜，4 只 Koma 跨维度同步狂收并概率掉宝箱，价值 ×1.85、宝箱率 +28%！',
        visualTag: 'manga_4panel',
        mods: { mangaPanelSec: 85, valueMult: 1.85, chestRateMult: 1.28 },
      },
    },
  },
];

export const SET_MAP = Object.fromEntries(SETS.map((s) => [s.id, s]));

export function gearAssetPath(setId, slotId) {
  return `assets/gear/${setId}/${slotId}.webp`;
}

export function setEmblemPath(setId) {
  return `assets/gear/${setId}/emblem.webp`;
}
