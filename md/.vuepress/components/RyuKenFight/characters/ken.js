/**
 * 肯 —— 角色定义。
 *
 * 只放这个角色自己的数据；通用姿势 / 招式 / 体型仍来自 ../data.js。
 * 未配置的字段（poses / moves / lengths / hurt）会自动回落通用数据。
 */

const NORMALS = {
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

export const KEN = {
  id: "ken",
  name: "KEN",
  cn: "肯",
  normals: NORMALS,
  art: { hair: "spiky", headband: false },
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
};
