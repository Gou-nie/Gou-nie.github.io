/**
 * 立回 · RYU vs KEN —— 静态数据
 *
 * 纯数据模块：不碰 window / document，SSR 阶段安全。
 * 坐标约定（渲染与判定共用）：
 * - 角色局部坐标原点在双脚中点，x 朝迎面方向为正，y 向上为负。
 * - 关节角度 a 以「竖直向下」为 0，向迎面方向（前方）为正，单位弧度。
 *   因此方向向量 = (sin(a), cos(a))。
 */

export const TICK_RATE = 60;
export const STEP = 1000 / TICK_RATE;

export const ROUND_SECONDS = 60;
export const ROUND_TICKS = ROUND_SECONDS * TICK_RATE;
export const WINS_NEEDED = 2;

export const STAGE_HALF = 560;
export const MIN_SEPARATION = 88;

export const HEALTH_MAX = 1000;

export const GRAVITY = 0.82;
/** 旋风腿旋转角速度（弧度/tick），渲染与残影共用 */
export const TATSU_SPIN = 0.68;
export const JUMP_VY = 13.2;
export const WALK_FWD = 2.3;
export const WALK_BACK = 1.75;
export const DASH_SPEED = 7.2;
export const BACKDASH_SPEED = 6;
export const DASH_TICKS = 12;

/** 骨骼长度（世界单位，角色站立约 165） */
export const LENGTHS = {
  pelvis: -86,
  torso: 52,
  neck: 14,
  headR: 13,
  upperArm: 27,
  foreArm: 25,
  thigh: 42,
  shin: 40,
};

/** 受击盒：w 宽度，h 高度，yc 中心离地高度 */
export const HURT = {
  stand: { w: 46, h: 166, yc: 83 },
  crouch: { w: 52, h: 112, yc: 56 },
  air: { w: 46, h: 140, yc: 70 },
};

/** 姿势。未写的字段走默认值（站立护架）。 */
const mk = (over = {}) => ({
  torso: 0.05,
  head: 0,
  armF: [0.5, 2.3],
  armB: [0.3, 2.2],
  legF: [0.18, 0.02],
  legB: [-0.18, 0.08],
  drop: 0,
  autoGround: true,
  ...over,
});

export const POSES = {
  idle: mk(),

  block: mk({
    torso: 0.02,
    armF: [0.95, 2.45],
    armB: [0.82, 2.32],
    legF: [0.22, 0.02],
    legB: [-0.24, 0.1],
  }),

  dash: mk({
    torso: 0.32,
    head: -0.1,
    armF: [-0.45, -0.15],
    armB: [-0.7, -0.35],
    legF: [0.62, 0.15],
    legB: [-0.62, 0.5],
  }),

  // 蹲姿基准：和蹲攻击共用同一套躯干/腿角度，保证蹲下与出招时高度一致
  crouch: mk({
    torso: 0.45,
    head: -0.14,
    armF: [0.8, 2.18],
    armB: [0.55, 2.0],
    legF: [1.52, -1.18],
    legB: [-1.52, 1.18],
    legFDepth: 0.65,
    legBDepth: 0.65,
  }),

  crouchBlock: mk({
    torso: 0.45,
    head: -0.14,
    armF: [0.95, 2.45],
    armB: [0.82, 2.32],
    legF: [1.52, -1.18],
    legB: [-1.52, 1.18],
    legFDepth: 0.65,
    legBDepth: 0.65,
  }),

  // 5LP：躯干/头挺直，左拳前伸，右手护胸，前后腿人字站
  punch: mk({
    torso: 0,
    head: 0,
    armF: [1.5, 1.5],
    armB: [0.32, 2.2],
    legF: [0.28, 0.02],
    legB: [-0.28, 0.08],
  }),

  punchMedium: mk({
    torso: 0.24,
    head: -0.04,
    armF: [1.5, 1.56],
    armB: [0.5, 2.12],
    legF: [0.44, 0.07],
    legB: [-0.46, 0.2],
  }),

  punchHeavy: mk({
    torso: 0.34,
    head: -0.06,
    armF: [0.7, 2.3],
    armB: [1.42, 1.56],
    legF: [0.54, 0.08],
    legB: [-0.56, 0.26],
  }),

  kick: mk({
    torso: -0.02,
    armF: [0.64, 2.28],
    armB: [0.32, 2.08],
    legF: [1.32, 1.4],
    legB: [-0.14, 0.06],
  }),

  kickMedium: mk({
    torso: -0.12,
    head: 0.04,
    armF: [0.74, 2.34],
    armB: [-0.18, 0.42],
    legF: [1.62, 1.68],
    legB: [-0.1, 0.04],
  }),

  kickHeavy: mk({
    torso: -0.22,
    head: 0.08,
    armF: [0.8, 2.4],
    armB: [-0.3, 0.6],
    legF: [1.92, 1.96],
    legB: [-0.08, 0.04],
  }),

  // 5LK 鞭腿起手：沿用半正对观众的站姿，右腿直膝收在身后
  whipStart: mk({
    torso: -0.05,
    head: 0.03,
    armF: [0.55, 2.2],
    armB: [0.35, 2.05],
    legF: [0.18, 0.02],
    legB: [-0.35, -0.35],
  }),

  // 5LK 鞭腿接触帧：身体绕左腿转约 90°（转到背对镜头一侧），
  // 右腿直膝从身后经观众近侧甩到身前，低踢。
  whipKick: mk({
    torso: -0.12,
    head: 0.1,
    armF: [0.9, 2.2],
    armB: [-0.5, 0.1],
    legF: [0.18, 0.02],
    legB: [0.9, 0.9],
    spin: 1.57,
  }),

  crouchPunch: mk({
    torso: 0.45,
    head: -0.14,
    armF: [1.32, 1.5],
    armB: [0.5, 2.15],
    legF: [1.52, -1.18],
    legB: [-1.52, 1.18],
    legFDepth: 0.65,
    legBDepth: 0.65,
  }),

  // 2LP：整体收缩的深蹲，左拳前伸，膝盖抬高贴近胸口
  crouchPunchLight: mk({
    torso: 0.45,
    head: -0.14,
    armF: [1.48, 1.52],
    armB: [0.5, 2.3],
    legF: [1.52, -1.18],
    legB: [-1.52, 1.18],
    legFDepth: 0.65,
    legBDepth: 0.65,
  }),

  crouchKick: mk({
    torso: 0.45,
    head: -0.14,
    armF: [0.6, 2.2],
    armB: [0.4, 2.05],
    legF: [2.44, 1.33],
    legB: [-1.52, 1.18],
    legBDepth: 0.65,
  }),

  sweep: mk({
    torso: 0.45,
    head: -0.14,
    armF: [1.05, 1.45],
    armB: [-0.55, 0.2],
    legF: [1.28, 2.08],
    legB: [-1.52, 1.18],
    legBDepth: 0.65,
  }),

  hadouken: mk({
    torso: 0.18,
    armF: [1.5, 1.54],
    armB: [1.36, 1.5],
    legF: [0.42, 0.1],
    legB: [-0.45, 0.2],
  }),

  shoryu: mk({
    torso: -0.16,
    head: 0.12,
    armF: [0.9, 2.0],
    armB: [2.45, 2.86],
    legF: [1.15, 0.35],
    legB: [-0.2, -0.05],
  }),

  tatsu: mk({
    torso: -0.12,
    head: 0.06,
    armF: [0.85, 1.25],
    armB: [-0.6, -0.15],
    legF: [0.38, -0.72],
    legB: [1.56, 1.62],
  }),

  // 跳起：轻微 O 型——两条腿都屈膝，大腿前探、小腿后收，膝盖始终是腿的
  // 最前点（>0 的方向才是向前），否则折叠加横向压缩后会读成反关节。
  // 前后腿折叠量不对称：前腿收得多、后腿收得少。
  jump: mk({
    torso: 0.08,
    armF: [0.75, 2.3],
    armB: [0.5, 2.1],
    legF: [0.55, -0.3],
    legB: [0.15, -0.5],
    legFDepth: 0.5,
    legBDepth: 0.35,
  }),

  airPunch: mk({
    torso: 0.24,
    armF: [1.55, 1.6],
    armB: [0.35, 2.1],
    legF: [0.55, -0.3],
    legB: [0.15, -0.5],
    legFDepth: 0.5,
    legBDepth: 0.35,
  }),

  airKick: mk({
    torso: -0.04,
    armF: [0.75, 2.35],
    armB: [-0.35, 0.5],
    legF: [1.5, 1.56],
    legB: [0.15, -0.5],
    legBDepth: 0.35,
  }),

  hit: mk({
    torso: -0.32,
    head: -0.22,
    armF: [-0.5, -0.15],
    armB: [-0.85, -0.35],
    legF: [0.38, 0.12],
    legB: [-0.34, 0.26],
  }),

  win: mk({
    torso: -0.06,
    armF: [0.6, 2.3],
    armB: [2.68, 2.92],
    legF: [0.24, 0.02],
    legB: [-0.24, 0.1],
  }),

  ko: mk({
    torso: 1.42,
    head: 0.1,
    armF: [1.2, 1.5],
    armB: [2.3, 2.7],
    legF: [1.36, 1.52],
    legB: [-1.05, 0.35],
    drop: 74,
    autoGround: false,
  }),
};

/**
 * 招式帧表（全部以 60Hz tick 计）。
 * box: 命中盒，x 为从身体中心向前的近端偏移，y 为离地中心高度，w/h 为尺寸。
 * height: low 只能蹲防，overhead 只能站防，mid 站蹲都能防。
 */
export const MOVES = {
  clp: {
    id: "clp", label: "蹲轻拳", kind: "normal", pose: "crouchPunchLight", crouch: true,
    startup: 4, active: 3, recovery: 8,
    damage: 26, hitstun: 14, blockstun: 9, hitstop: 4, push: 3,
    height: "mid", box: { x: 14, y: 70, w: 52, h: 22 },
  },
  chp: {
    id: "chp", label: "蹲重拳", kind: "normal", pose: "crouchPunch", crouch: true,
    startup: 7, active: 4, recovery: 14,
    damage: 58, hitstun: 20, blockstun: 12, hitstop: 6, push: 4.5,
    height: "mid", box: { x: 16, y: 72, w: 64, h: 26 },
  },
  clk: {
    id: "clk", label: "蹲轻脚", kind: "normal", pose: "crouchKick", crouch: true,
    startup: 5, active: 4, recovery: 10,
    damage: 34, hitstun: 15, blockstun: 10, hitstop: 4, push: 3.2,
    height: "low", box: { x: 14, y: 40, w: 58, h: 22 },
  },
  chk: {
    id: "chk", label: "扫堂腿", kind: "normal", pose: "sweep", crouch: true,
    startup: 9, active: 5, recovery: 22,
    damage: 62, hitstun: 34, blockstun: 14, hitstop: 7, push: 6,
    height: "low", box: { x: 14, y: 26, w: 84, h: 22 },
  },
  jp: {
    id: "jp", label: "跳拳", kind: "normal", pose: "airPunch", air: true,
    startup: 3, active: 6, recovery: 6,
    damage: 50, hitstun: 18, blockstun: 12, hitstop: 5, push: 4,
    height: "overhead", box: { x: 14, y: 96, w: 58, h: 44 },
  },
  jk: {
    id: "jk", label: "跳踢", kind: "normal", pose: "airKick", air: true,
    startup: 4, active: 7, recovery: 6,
    damage: 62, hitstun: 20, blockstun: 13, hitstop: 6, push: 5,
    height: "overhead", box: { x: 14, y: 66, w: 66, h: 48 },
  },
  hadouken: {
    id: "hadouken", label: "波动拳", kind: "projectile", pose: "hadouken",
    startup: 14, active: 1, recovery: 26,
    damage: 0, hitstun: 0, blockstun: 0, hitstop: 4, push: 0,
    height: "mid",
    proj: {
      damage: 65, chip: 8, hitstun: 26, blockstun: 14, hitstop: 6, push: 6,
      speed: 8.5,
    },
  },
  shoryu: {
    id: "shoryu", label: "升龙拳", kind: "shoryu", pose: "shoryu",
    startup: 4, active: 8, recovery: 26,
    damage: 95, hitstun: 34, blockstun: 16, hitstop: 9, push: 6,
    height: "mid", box: { x: 4, y: 150, w: 58, h: 104 },
    invulnEnd: 12,
  },
  tatsu: {
    id: "tatsu", label: "旋风腿", kind: "tatsu", pose: "tatsu",
    startup: 8, active: 18, recovery: 16,
    damage: 24, hitstun: 18, blockstun: 12, hitstop: 5, push: 4, chip: 4,
    height: "mid", box: { x: 0, y: 92, w: 72, h: 76 },
    move: 3.4,
  },
};

/**
 * 站立轻/中/重拳脚（街霸6 官方帧表，60Hz）。
 * 血量按 1000 计，SF6 的伤害数值整体除以 10。
 * 硬直由命中帧差反推：
 *   hitstun   = active + recovery + 命中帧差
 *   blockstun = active + recovery + 防御帧差
 * Ryu 与 Ken 的 5MP / 5MK / 5HK 等帧数不同，按角色分开配置。
 */
const RYU_NORMALS = {
  lp: {
    id: "lp", label: "轻拳", kind: "normal", pose: "punch",
    startup: 4, active: 3, recovery: 7,
    damage: 30, hitstun: 14, blockstun: 9, hitstop: 4, push: 3.2,
    height: "mid", box: { x: 16, y: 120, w: 58, h: 24 },
  },
  mp: {
    id: "mp", label: "中拳", kind: "normal", pose: "punchMedium",
    startup: 6, active: 4, recovery: 11,
    damage: 60, hitstun: 22, blockstun: 14, hitstop: 5, push: 3.8,
    height: "mid", box: { x: 18, y: 118, w: 68, h: 26 },
  },
  hp: {
    id: "hp", label: "重拳", kind: "normal", pose: "punchHeavy",
    startup: 10, active: 5, recovery: 18,
    damage: 80, hitstun: 27, blockstun: 21, hitstop: 7, push: 5,
    height: "mid", box: { x: 22, y: 122, w: 78, h: 28 },
  },
  lk: {
    id: "lk", label: "轻脚", kind: "normal", pose: "whipKick", swing: true,
    windup: "whipStart", recover: "whipStart",
    startup: 5, active: 3, recovery: 11,
    damage: 30, hitstun: 16, blockstun: 10, hitstop: 4, push: 3.4,
    height: "mid", box: { x: 18, y: 36, w: 62, h: 28 },
  },
  mk: {
    id: "mk", label: "中脚", kind: "normal", pose: "kickMedium",
    startup: 9, active: 3, recovery: 18,
    damage: 70, hitstun: 25, blockstun: 17, hitstop: 6, push: 4.6,
    height: "mid", box: { x: 18, y: 96, w: 76, h: 30 },
  },
  hk: {
    id: "hk", label: "重脚", kind: "normal", pose: "kickHeavy",
    startup: 12, active: 4, recovery: 20,
    damage: 90, hitstun: 33, blockstun: 25, hitstop: 8, push: 6.5,
    height: "mid", box: { x: 14, y: 124, w: 86, h: 36 },
  },
};

const KEN_NORMALS = {
  lp: {
    id: "lp", label: "轻拳", kind: "normal", pose: "punch",
    startup: 4, active: 3, recovery: 7,
    damage: 30, hitstun: 14, blockstun: 9, hitstop: 4, push: 3.2,
    height: "mid", box: { x: 16, y: 120, w: 58, h: 24 },
  },
  mp: {
    id: "mp", label: "中拳", kind: "normal", pose: "punchMedium",
    startup: 5, active: 4, recovery: 14,
    damage: 60, hitstun: 22, blockstun: 16, hitstop: 5, push: 3.8,
    height: "mid", box: { x: 18, y: 118, w: 68, h: 26 },
  },
  hp: {
    id: "hp", label: "重拳", kind: "normal", pose: "punchHeavy",
    startup: 10, active: 5, recovery: 17,
    damage: 80, hitstun: 25, blockstun: 20, hitstop: 7, push: 5,
    height: "mid", box: { x: 22, y: 122, w: 78, h: 28 },
  },
  lk: {
    id: "lk", label: "轻脚", kind: "normal", pose: "kick",
    startup: 5, active: 2, recovery: 12,
    damage: 30, hitstun: 14, blockstun: 12, hitstop: 4, push: 3.4,
    height: "mid", box: { x: 16, y: 82, w: 64, h: 26 },
  },
  mk: {
    id: "mk", label: "中脚", kind: "normal", pose: "kickMedium",
    startup: 8, active: 3, recovery: 20,
    damage: 60, hitstun: 26, blockstun: 18, hitstop: 6, push: 4.6,
    height: "mid", box: { x: 18, y: 96, w: 76, h: 30 },
  },
  hk: {
    id: "hk", label: "重脚", kind: "normal", pose: "kickHeavy",
    startup: 12, active: 2, recovery: 23,
    damage: 80, hitstun: 26, blockstun: 20, hitstop: 8, push: 6.5,
    height: "mid", box: { x: 14, y: 124, w: 86, h: 36 },
  },
};

/** 取招式数据：角色专属站立普攻优先，其余走通用 MOVES 表。 */
export const moveOf = (fighter, id) =>
  (fighter && fighter.def && fighter.def.normals && fighter.def.normals[id]) || MOVES[id];

/** 配色。palette 之外还带 name / cn。 */
export const FIGHTERS = {
  ryu: {
    id: "ryu",
    name: "RYU",
    cn: "隆",
    normals: RYU_NORMALS,
    palette: {
      gi: "#efe9da",
      giShade: "#cec6b2",
      pants: "#e7e0cd",
      pantsShade: "#c6bda8",
      skin: "#e8b487",
      skinShade: "#c99465",
      hair: "#3b2a1e",
      hairHi: "#5b4230",
      belt: "#23252c",
      beltShade: "#14161b",
      headband: "#d5372c",
      headbandTail: "#b52a22",
      trim: "#bdb4a1",
      eye: "#241d19",
      fire: "#8fd6ff",
      fire2: "#3f8cff",
    },
  },
  ken: {
    id: "ken",
    name: "KEN",
    cn: "肯",
    normals: KEN_NORMALS,
    palette: {
      gi: "#c9302c",
      giShade: "#96211f",
      pants: "#b52a26",
      pantsShade: "#871d1b",
      skin: "#f2c69a",
      skinShade: "#d3a371",
      hair: "#e5bd57",
      hairHi: "#f6d982",
      belt: "#1f2127",
      beltShade: "#111317",
      headband: null,
      headbandTail: null,
      trim: "#e8c9b8",
      eye: "#241d19",
      fire: "#ffb64d",
      fire2: "#ff6a2c",
    },
  },
};

/** CPU 三档难度。index 1..3 */
export const DIFFICULTY = [
  null,
  {
    name: "轻松", react: 16, block: 0.22, aggr: 0.32, special: 0.18, antiair: 0.12,
    closeMoves: ["lp", "lp", "mp", "lk", "clk"],
  },
  {
    name: "普通", react: 9, block: 0.5, aggr: 0.5, special: 0.32, antiair: 0.3,
    closeMoves: ["lp", "mp", "hp", "lk", "mk", "hk", "clk", "chk"],
  },
  {
    name: "硬核", react: 5, block: 0.74, aggr: 0.62, special: 0.42, antiair: 0.55,
    closeMoves: ["lp", "mp", "hp", "lk", "mk", "hk", "chk", "chp", "tatsu"],
  },
];
