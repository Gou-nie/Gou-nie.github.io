/**
 * 隆 —— 角色定义。
 *
 * 只放这个角色自己的数据；通用姿势 / 招式 / 体型仍来自 ../data.js。
 * 需要角色专属动作时，从 ../data.js 引入通用表再覆盖，例如：
 *   import { POSES, MOVES } from "../data.js";
 *   poses: { ...POSES, punch: {...} },   // 按名字覆盖
 *   moves: { hadouken: {...} },          // 按招式 id 覆盖/新增
 * 未配置的字段会自动回落通用数据。
 *
 * 动作关键帧：招式可加
 *   keyframes: [{ frame, pose, ease }]
 * 让 startup/active/recovery 三段之间有多段姿势变化（见 render.js 的 keyframePose）。
 * frame 以招式内 tick 计，ease 取 linear/in/out/inOut/smooth。
 * 帧数、判定盒完全不改，只改表现。
 */

import { POSES } from "../data.js";

/** 关键帧姿势：以通用站立姿为底，只写要变化的字段 */
const pose = (over = {}) => ({ ...POSES.idle, ...over });

const NORMALS = {
  lp: {
    id: "lp", label: "轻拳", kind: "normal", pose: "punch",
    startup: 4, active: 3, recovery: 7,
    damage: 30, hitstun: 14, blockstun: 9, hitstop: 4, push: 3.2,
    height: "mid", box: { x: 16, y: 120, w: 58, h: 24 },
    // 5LP：远侧手（后手）直线快出、近侧手护在脸前 → 接触保持 → 快速收拳回护架。
    // 参考 GIF：出拳时胸口仍朝镜头，只有肩线小幅拧转（远肩前送）。
    keyframes: [
      { frame: 2, pose: "lpWind", ease: "out" },
      { frame: 4, pose: "lpHit", ease: "in" },
      { frame: 6, pose: "lpFollow", ease: "out" },
      { frame: 8, pose: "lpSnap", ease: "in" },
      { frame: 11, pose: "lpGuard", ease: "out" },
    ],
  },
  mp: {
    id: "mp", label: "中拳", kind: "normal", pose: "punchMedium",
    startup: 6, active: 4, recovery: 11,
    damage: 60, hitstun: 22, blockstun: 14, hitstop: 5, push: 3.8,
    height: "mid", box: { x: 18, y: 118, w: 68, h: 26 },
    // 5MP：前手收在头侧蓄力（肘抬起）→ 身体保持正面朝镜头，前手向前下方
    // 勾拳打到中段（比自己肩低）→ 收拳回护架（参考 GIF f_002…f_004 → f_005…f_009 → f_010…f_019）。
    keyframes: [
      { frame: 3, pose: "mpWind", ease: "out" },
      { frame: 6, pose: "mpHit", ease: "in" },
      { frame: 9, pose: "mpFollow", ease: "out" },
      { frame: 13, pose: "mpSnap", ease: "in" },
      { frame: 17, pose: "mpFlourish", ease: "out" },
      { frame: 20, pose: "mpGuard", ease: "smooth" },
    ],
  },
  hp: {
    id: "hp", label: "重拳", kind: "normal", pose: "punchHeavy",
    startup: 10, active: 5, recovery: 18,
    damage: 80, hitstun: 27, blockstun: 21, hitstop: 7, push: 5,
    height: "mid", box: { x: 22, y: 122, w: 78, h: 28 },
    // 5HP：前脚上步（重心不下蹲、胸口转向侧面）→ 弓步前送、胸口继续拧到背对镜头
    // → 保持伸展 → 长收招。参考 GIF：接触帧能看到 GI 背面，头仍朝对手。
    keyframes: [
      { frame: 4, pose: "hpWind", ease: "out" },
      { frame: 8, pose: "hpCoil", ease: "out" },
      { frame: 10, pose: "hpHit", ease: "smooth" },
      { frame: 14, pose: "hpExtend", ease: "out" },
      { frame: 19, pose: "hpHold", ease: "linear" },
      { frame: 24, pose: "hpRetract", ease: "inOut" },
      { frame: 29, pose: "hpGather", ease: "smooth" },
      { frame: 32, pose: "hpGuard", ease: "out" },
    ],
  },
  lk: {
    id: "lk", label: "轻脚", kind: "normal", pose: "whipKick",
    startup: 5, active: 3, recovery: 11,
    damage: 30, hitstun: 16, blockstun: 10, hitstop: 4, push: 3.4,
    height: "mid", box: { x: 18, y: 36, w: 62, h: 28 },
    // 5LK：后腿低位扫——身体绕支撑脚转半圈（背对镜头），骨盆保持站立九成
    // （只微屈，不深蹲），后腿从身后绕过支撑脚前方扫向对手小腿高度；
    // 接触/保持段踢腿接近伸直（膝盖不勾），扫过后才折膝收回、转回。
    // 躯干朝对手前压；屏幕上的前压在 spin≈π 下写成 torso 负值。
    // 依据 ryu_ref/descriptions/5LK_v1.md。
    keyframes: [
      { frame: 2, pose: "lkWind", ease: "out" },
      { frame: 5, pose: "lkKick", ease: "smooth" },
      { frame: 7, pose: "lkHold", ease: "linear" },
      { frame: 10, pose: "lkSweep", ease: "inOut" },
      { frame: 14, pose: "lkStep", ease: "out" },
      { frame: 18, pose: "lkGuard", ease: "smooth" },
    ],
  },
  mk: {
    id: "mk", label: "中脚", kind: "normal", pose: "kickMedium",
    startup: 9, active: 3, recovery: 18,
    damage: 70, hitstun: 25, blockstun: 17, hitstop: 6, push: 4.6,
    height: "mid", box: { x: 18, y: 96, w: 76, h: 30 },
    // 5MK：后脚全程单脚支撑、前脚中段前踢——前脚起手即离地（mkShift），
    // 抬膝到胸口（mkCoil）、向前（对手方向）蹬直到胸口高度；后脚不换步。
    // 抬膝段上身大幅前俯、含胸低头，踢出段后仰平衡；近侧手护脸，
    // 远侧手臂在踢出/保持段向对手平伸到肩高。不转身（twist 保持 0）。
    // 依据 ryu_ref/descriptions/5MK_v2.md
    // （GIF f_001~f_003 前脚离地 → f_004~f_006 抬膝 → f_008~f_015 踢出/保持 → f_016~f_019 收腿）。
    keyframes: [
      { frame: 2, pose: "mkShift", ease: "out" },
      { frame: 4, pose: "mkWind", ease: "out" },
      { frame: 7, pose: "mkCoil", ease: "out" },
      { frame: 9, pose: "mkHit", ease: "smooth" },
      { frame: 12, pose: "mkExtend", ease: "out" },
      { frame: 16, pose: "mkHold", ease: "linear" },
      { frame: 22, pose: "mkRetract", ease: "inOut" },
      { frame: 27, pose: "mkGather", ease: "smooth" },
      { frame: 29, pose: "mkGuard", ease: "out" },
    ],
  },
  hk: {
    id: "hk", label: "重脚", kind: "normal", pose: "kickHeavy",
    startup: 12, active: 4, recovery: 20,
    damage: 90, hitstun: 33, blockstun: 25, hitstop: 8, push: 6.5,
    height: "mid", box: { x: 14, y: 124, w: 86, h: 36 },
    // 5HK：站立背转半圈的高位回旋踢——下蹲蓄力→以支撑脚（前脚）为轴碾转→
    // 转到位后后脚甩到头部高度→收腿落步、转回正面。全程不起跳
    // （依据 ryu_ref/descriptions/5HK_v3.md）。
    keyframes: [
      { frame: 5, pose: "hkWind", ease: "out" },
      { frame: 8, pose: "hkCoil", ease: "out" },
      { frame: 10, pose: "hkSpin", ease: "out" },
      { frame: 12, pose: "hkHit", ease: "smooth" },
      { frame: 15, pose: "hkExtend", ease: "out" },
      { frame: 19, pose: "hkHold", ease: "linear" },
      { frame: 23, pose: "hkSink", ease: "in" },
      { frame: 28, pose: "hkRecover", ease: "out" },
      { frame: 32, pose: "hkGather", ease: "smooth" },
      { frame: 35, pose: "hkGuard", ease: "out" },
    ],
  },
};

/**
 * 5LP / 5HP 关键帧姿势。
 * 参照 ryu_ref 下的 SF6 训练模式逐帧截图整理：
 * 5LP 是前手直线快拳，身体只做小幅拧转；
 * 5HP 是上步重直拳，前脚先向前迈一步（重心保持站立高度），再拧身弓步送肩。
 */
const RYU_POSES = {
  // —— 5LP（远侧手直拳，近侧手始终护在脸前）——
  // 参考 GIF：出拳时胸口小幅朝对手方向转（近肩后收、远肩前送），躯干前倾。
  // twist 取负 = 胸口转向对手，衣襟和腰带结随之偏向对手一侧。
  lpWind: pose({
    torso: 0.03, head: 0.01, twist: -0.16,
    armF: [0.85, 2.62], armB: [0.45, 2.48],
    legF: [0.42, -0.04], legB: [-0.4, 0.12],
  }),
  lpHit: pose({
    torso: 0.15, head: -0.03, twist: -0.32,
    armF: [0.85, 2.62], armB: [1.7, 1.74],
    legF: [0.52, 0], legB: [-0.5, 0.2],
  }),
  lpFollow: pose({
    torso: 0.17, head: -0.04, twist: -0.24,
    armF: [0.85, 2.6], armB: [1.66, 1.9],
    legF: [0.5, -0.01], legB: [-0.48, 0.18],
  }),
  lpSnap: pose({
    torso: 0.05, head: -0.01, twist: -0.08,
    armF: [0.7, 2.5], armB: [0.62, 2.4],
    legF: [0.34, -0.02], legB: [-0.34, 0.12],
  }),
  lpGuard: pose({
    torso: 0.05, head: 0, twist: -0.02,
    armF: [0.55, 2.36], armB: [0.35, 2.3],
    legF: [0.24, 0], legB: [-0.24, 0.1],
  }),

  // —— 5MP（前手向前下方的勾拳，身体保持正面朝镜头）——
  // 参考 GIF：蓄力时前手抬到头侧（肘朝上、拳在耳边），身体不转；
  // 出拳时前手向前下方斜着勾出，拳落在自己胸腹之间的高度；
  // 收拳回到护架。twist 保持 0（胸口一直朝镜头），只有躯干前倾。
  mpWind: pose({
    torso: 0.1, head: 0.02, twist: 0,
    armF: [2.7, 0.6], armB: [0.5, 2.25],
    legF: [0.4, 0.02], legB: [-0.4, 0.12],
  }),
  mpHit: pose({
    torso: 0.26, head: -0.06, twist: 0,
    armF: [1.1, 1.3], armB: [0.45, 2.25],
    legF: [0.46, 0], legB: [-0.46, 0.16],
  }),
  mpFollow: pose({
    torso: 0.22, head: -0.05, twist: 0,
    armF: [1.0, 1.22], armB: [0.48, 2.27],
    legF: [0.44, 0], legB: [-0.44, 0.15],
  }),
  mpSnap: pose({
    torso: 0.12, head: -0.01, twist: 0,
    armF: [0.6, 2.0], armB: [0.45, 2.28],
    legF: [0.36, 0], legB: [-0.36, 0.12],
  }),
  mpFlourish: pose({
    torso: 0.04, head: 0.01, twist: 0,
    armF: [0.55, 2.35], armB: [0.42, 2.27],
    legF: [0.28, 0], legB: [-0.3, 0.1],
  }),
  mpGuard: pose({
    torso: 0.02, head: 0, twist: 0,
    armF: [0.6, 2.4], armB: [0.4, 2.3],
    legF: [0.24, 0], legB: [-0.26, 0.1],
  }),

  // —— 5LK（后腿低位扫，整身绕支撑脚转半圈、背对镜头）——
  // 依据 ryu_ref/descriptions/5LK_v1.md：
  // 前脚全掌贴地、原地碾转，全程支撑不换脚；后脚从身后低位绕过支撑脚
  // 前方，扫到对手小腿高度（低位判定盒中下部），接触/保持段踢腿接近伸直。
  // 骨盆保持站立高度约九成，只微屈，不是深蹲；躯干朝对手前压。
  // spin≈π 时渲染是镜像的：屏幕上的“向对手前压 / 低头看对手”在姿势空间
  // 写成 torso/head 负值（与 5HK 的后仰取正值同理）。
  // spin 由渲染器按横轴缩放模拟转身（以支撑脚为轴），踢腿画在最前面。
  lkWind: pose({
    torso: 0.15, head: -0.02, twist: -0.3, spin: 0.5,
    armF: [0.6, 2.5], armB: [-0.35, 0.25],
    legF: [0.35, -0.15], legB: [-0.35, -0.85],
  }),
  lkKick: pose({
    torso: -0.5, head: -0.2, twist: -0.2, spin: 2.9,
    armF: [0.9, 2.6], armB: [-0.9, -0.5],
    legF: [0.3, -0.3], legB: [1.0, 1.02],
  }),
  lkHold: pose({
    torso: -0.44, head: -0.18, twist: -0.2, spin: 2.95,
    armF: [0.85, 2.6], armB: [-1.0, -0.55],
    legF: [0.32, -0.32], legB: [1.05, 1.06],
  }),
  lkSweep: pose({
    torso: -0.25, head: -0.1, twist: -0.15, spin: 2.6,
    armF: [0.8, 2.4], armB: [-0.5, 0.1],
    legF: [0.33, -0.33], legB: [1.2, -0.1],
  }),
  lkStep: pose({
    torso: 0.12, head: 0, twist: -0.1, spin: 0.6,
    armF: [0.6, 2.35], armB: [0.1, 1.9],
    legF: [0.3, -0.05], legB: [-0.35, -0.15],
  }),
  lkGuard: pose({
    torso: 0.02, head: 0, twist: -0.02, spin: 0.02,
    armF: [0.55, 2.36], armB: [0.35, 2.3],
    legF: [0.22, 0.01], legB: [-0.24, 0.1],
  }),

  // —— 5MK（后脚单脚支撑、前脚中段前踢，不转身）——
  // 依据 ryu_ref/descriptions/5MK_v2.md：
  // 前脚 f_001 脚跟离地、f_002~f_003 完全离地并收向身体，后脚全程单脚支撑；
  // 前腿抬膝到胸口（mkCoil）后再向前（对手方向）蹬直到胸口高度，收腿后落地。
  // 抬膝段上身大幅前俯、含胸低头，踢出段后仰平衡；近侧手护脸，
  // 远侧手臂在踢出/保持段向对手平伸到肩高。
  // 不转身：twist 保持 0；踢腿是前脚（legF，画面上近侧的亮腿）。
  mkShift: pose({
    torso: 0.12, head: 0.02, twist: 0,
    armF: [1.0, 2.55], armB: [0.4, 2.3],
    legF: [0.75, -0.55], legB: [-0.3, -0.05],
  }),
  mkWind: pose({
    torso: 0.32, head: 0.12, twist: 0,
    armF: [1.15, 2.65], armB: [0.5, 2.4],
    legF: [1.5, 0.0], legB: [-0.2, 0.05],
  }),
  // 抬膝：前腿膝盖抬到胸口高度、小腿垂着，上身前俯含胸，双手护脸
  mkCoil: pose({
    torso: 0.45, head: 0.18, twist: 0,
    armF: [1.0, 2.55], armB: [0.55, 2.55],
    legF: [2.55, 0.1], legB: [-0.1, 0.1],
  }),
  // 接触：前腿蹬直到胸口高度；上身后仰 20~30°；远侧手平伸到肩高，近侧手护脸
  mkHit: pose({
    torso: -0.38, head: 0.4, twist: 0,
    armF: [1.0, 2.6], armB: [1.5, 1.55],
    legF: [1.7, 1.85], legB: [-0.1, 0.1],
  }),
  mkExtend: pose({
    torso: -0.4, head: 0.42, twist: 0,
    armF: [0.98, 2.6], armB: [1.52, 1.57],
    legF: [1.72, 1.87], legB: [-0.1, 0.1],
  }),
  mkHold: pose({
    torso: -0.36, head: 0.38, twist: 0,
    armF: [0.98, 2.6], armB: [1.5, 1.55],
    legF: [1.68, 1.83], legB: [-0.1, 0.1],
  }),
  // 收腿：膝盖仍抬在身前，脚落到腰高；远侧手仍平伸
  mkRetract: pose({
    torso: -0.05, head: 0.12, twist: 0,
    armF: [0.9, 2.5], armB: [1.45, 1.5],
    legF: [2.2, 0.8], legB: [-0.1, 0.1],
  }),
  mkGather: pose({
    torso: 0.02, head: 0.02, twist: 0,
    armF: [0.6, 2.35], armB: [0.5, 2.3],
    legF: [0.28, 0.0], legB: [-0.2, -0.1],
  }),
  mkGuard: pose({
    torso: 0.02, head: 0, twist: 0,
    armF: [0.55, 2.36], armB: [0.35, 2.3],
    legF: [0.22, 0.01], legB: [-0.24, 0.1],
  }),

  // —— 5HK（站立背转半圈的高位回旋踢）——
  // 按 ryu_ref/descriptions/5HK_v5.md：下蹲蓄力 → 以支撑脚逆向（从上往下看
  // 顺时针＝向右）碾转 → 转体带动后脚从身后低位摆起 → spin 到位后躯干
  // 强烈后倒（近水平、头低髋高）、后脚甩到与头同高略低 → 收腿、躯干
  // 转回直立 → 后脚落步、转回正面。全程不起跳：支撑脚（前脚）一直贴地。
  // 转向靠转体段两臂的屏幕轨迹表达：近侧臂（armF）先伸向对手（画面右）、
  // 随转体从身体上方扫过去，接触时甩到画面左上（拳在头旁）；远侧臂
  // 始终收在身侧。spin 本身只是镜像压缩、单看读不出左右。
  // 镜像与扫臂方向的关键：spinK 连续过零，渲染出的手臂 x 也连续过零，
  // 手臂是“从上扫过”还是“从下扫过”取决于过零瞬间手臂在姿势空间里的
  // 仰角——a>π/2（cos<0，朝上）就从上方扫过（= 源视频的方向）；
  // 所以 spin 翻面（π/2）必须等 hkSpin 时手臂已经抬过水平之后才发生，
  // 否则手臂会在水平位置平移过去，看起来从下方/胸前扫过，方向读反。
  // 因此 hkSpin 的 spin 压到 1.5（尚未翻面）、次关键帧才到 π；不要
  // 提前把 spin 给到 2.x，也别在翻面附近把手臂写成负角度（会贴身高位
  // 藏到躯干后面）。
  // 踢腿选择：不写 spinKick —— 前脚支撑、后脚踢（spinKick:"F" 是反的）。
  // 支撑脚放在骨盆下方附近（脚 x ≈ -2~+2），当整身缩放的旋转锚点。
  // 转体段两条腿都收紧（收得越紧越不显"脚没跟着转"）；
  // spin 到 π 时“上身后仰 / 头看目标”在姿势空间里取反：
  // 后仰写成 torso 正值，头看目标写成 head 负值。
  hkWind: pose({
    torso: -0.02, head: 0.02, spin: 0.3,
    armF: [1.1, 2.65], armB: [-0.2, 0.5],
    legF: [0.3, -0.25], legB: [-0.4, -0.3],
  }),
  // 下蹲蓄力：重心压到前脚开始碾转，后脚收向支撑脚；
  // 躯干前压、近侧臂向前（画面右）甩出近水平、远侧臂收身后
  hkCoil: pose({
    torso: 0.3, head: 0.1, spin: 1.2,
    armF: [1.5, 1.6], armB: [-0.6, -0.1],
    legF: [0.35, -0.4], legB: [-0.65, -0.3],
  }),
  // 摆腿起：后脚离地抬膝、小腿折起；身体还没翻面（spin 1.5 < π/2），
  // 近侧臂先抬到水平以上（朝上偏右），为翻面瞬间的“从上方扫过”做准备
  hkSpin: pose({
    torso: 0.5, head: -0.2, spin: 1.5,
    armF: [2.2, 2.3], armB: [-0.75, -0.25],
    legF: [0.35, -0.4], legB: [1.5, -0.7],
  }),
  // 接触：spin 翻面到背对，近侧臂随翻面从上方扫到画面左上（上臂外展、
  // 前臂折起，拳落在头旁）；躯干后倒近水平（头低、髋高），后脚与头
  // 同高略低进判定盒，前脚支撑屈膝
  hkHit: pose({
    torso: 1.1, head: -0.55, spin: 2.95,
    armF: [1.0, 2.9], armB: [-0.9, -0.55],
    legF: [0.35, -0.4], legB: [2.2, 2.45],
  }),
  // 保持：踢腿角度略再抬，脚仍在判定盒内；拳保持头旁
  hkExtend: pose({
    torso: 1.16, head: -0.55, spin: 3.0,
    armF: [1.0, 2.95], armB: [-1.0, -0.6],
    legF: [0.35, -0.4], legB: [2.25, 2.5],
  }),
  // 收腿：后脚折回，躯干从水平转回直立，前脚始终贴地
  hkHold: pose({
    torso: 0.6, head: -0.4, spin: 2.95,
    armF: [0.9, 2.75], armB: [-0.85, -0.45],
    legF: [0.4, -0.35], legB: [1.5, -0.3],
  }),
  // 落步：后脚落回地面，重心下沉缓冲
  hkSink: pose({
    torso: 0, head: 0.02, spin: 1.4,
    armF: [1.0, 2.5], armB: [-0.4, 0.3],
    legF: [0.5, -0.3], legB: [-0.5, -0.35],
  }),
  hkRecover: pose({
    torso: 0.02, head: 0.01, spin: 0.6,
    armF: [0.65, 2.4], armB: [0.15, 1.9],
    legF: [0.45, -0.2], legB: [-0.5, -0.1],
  }),
  hkGather: pose({
    torso: 0.02, head: 0.01, spin: 0.2,
    armF: [0.6, 2.35], armB: [0.2, 2.0],
    legF: [0.3, -0.05], legB: [-0.3, -0.06],
  }),
  hkGuard: pose({
    torso: 0.02, head: 0, spin: 0.03,
    armF: [0.55, 2.36], armB: [0.35, 2.3],
    legF: [0.18, 0.02], legB: [-0.18, 0.08],
  }),

  // —— 5HP（近侧手蓄力重直拳，胸口从正面一路拧到背对镜头）——
  // 出拳手画在躯干前面（armF），接触时整条手臂完整可见；
  // 护架手（armB，画在躯干后面）出拳时收到身后被躯干整个挡住，
  // 剪影和参考 GIF 一样只剩一条出拳臂。
  // twist 取负 = 胸口转向对手/侧背：肩线倾斜、衣襟淡出、背部压暗。
  // 蓄力段前脚直接向前上步、重心不下蹲（参考 GIF f_003…f_007），
  // 出拳段躯干前压送出，但髋部保持约站立高度的九成（不蹲），
  // 后脚只收到髋后不远处、后腿不用甩直，头保持看向对手。
  hpWind: pose({
    torso: 0.1, head: 0.02, twist: -0.32,
    armF: [0.7, 2.5], armB: [0.95, 1.25],
    legF: [0.5, -0.1], legB: [-0.3, -0.02],
  }),
  // 上步：前脚向前迈出落地（后腿保持接近伸直，重心不往下蹲），
  // 落步的同时胸口开始拧离镜头，探出的手收回、出拳手收在胸前蓄势。
  hpCoil: pose({
    torso: 0.16, head: 0.02, twist: -0.82,
    armF: [0.6, 2.6], armB: [1.05, 1.4],
    legF: [0.38, 0.18], legB: [-0.5, -0.1],
  }),
  // 接触：胸口拧到侧背对镜头，出拳手整条送出、肩线斜挑，
  // 前腿微屈（膝盖只略探出脚踝）、后脚收在髋后方不远处，重心保持高位，
  // 躯干前压、剪影只剩一条出拳臂（髋部高度约站立的 9 成，别蹲下去）
  hpHit: pose({
    torso: 0.5, head: -0.38, twist: -1.18,
    armF: [1.55, 1.65], armB: [-0.2, -0.5],
    legF: [0.62, -0.08], legB: [-0.68, -0.2],
    legFDepth: 0.05, legBDepth: 0.1,
  }),
  hpExtend: pose({
    torso: 0.6, head: -0.45, twist: -1.4,
    armF: [1.58, 1.66], armB: [-0.2, -0.5],
    legF: [0.68, -0.12], legB: [-0.75, -0.25],
    legFDepth: 0.05, legBDepth: 0.1,
  }),
  hpHold: pose({
    torso: 0.55, head: -0.42, twist: -1.32,
    armF: [1.55, 1.65], armB: [-0.2, -0.5],
    legF: [0.65, -0.1], legB: [-0.72, -0.23],
    legFDepth: 0.05, legBDepth: 0.1,
  }),
  hpRetract: pose({
    torso: 0.28, head: -0.16, twist: -0.68,
    armF: [1.05, 2.05], armB: [0.3, 2.5],
    legF: [0.7, -0.25], legB: [-0.7, -0.2],
  }),
  hpGather: pose({
    torso: 0.1, head: -0.02, twist: -0.22,
    armF: [0.55, 2.35], armB: [0.5, 2.4],
    legF: [0.42, 0.02], legB: [-0.4, 0.1],
  }),
  hpGuard: pose({
    torso: 0.04, head: 0, twist: -0.02,
    armF: [0.45, 2.3], armB: [0.35, 2.25],
    legF: [0.24, 0.01], legB: [-0.24, 0.1],
  }),
};

export const RYU = {
  id: "ryu",
  name: "RYU",
  cn: "隆",
  normals: NORMALS,
  poses: RYU_POSES,
  art: { hair: "short", headband: true },
  palette: {
    gi: "#efe9da",
    giShade: "#cec6b2",
    giBack: "#8f7256",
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
};
