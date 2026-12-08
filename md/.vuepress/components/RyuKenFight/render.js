/**
 * 渲染层：黄昏屋顶舞台 + 程序化骨骼小人 + 投射物/粒子 + 相机。
 *
 * 只读 Game 状态，不产生副作用；所有角色美术都是 Canvas 基础图形拼出来的，
 * 不依赖任何图片资源。
 */

import { lengthsOf, poseOf, STAGE_HALF, TATSU_SPIN, moveOf } from "./data.js";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeIn = (t) => t * t * t;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const smoothStep = (t) => t * t * (3 - 2 * t);

/** 关键帧缓动表，按招式数据的 ease 字段取用 */
const EASES = {
  linear: (t) => t,
  in: easeIn,
  out: easeOut,
  inOut: easeInOut,
  smooth: smoothStep,
};

// 站姿上半身 yaw：约 46°，让默认站姿是半侧对观众而不是纯侧面。
// pose.twist 是在此基础上的额外拧转，负值把胸口拧回侧身（5LK 打击帧用）。
const STANCE_YAW = 0.8;
const upperYawOf = (p) => STANCE_YAW + (p.twist || 0);

/** 受击白闪时，把所有配色替换成白色 */
const WHITE = {
  gi: "#ffffff", giShade: "#e6e6e6", pants: "#ffffff", pantsShade: "#e0e0e0",
  skin: "#ffffff", skinShade: "#ececec", hair: "#ffffff", hairHi: "#ffffff",
  belt: "#ffffff", beltShade: "#eeeeee", headband: "#ffffff", headbandTail: "#ffffff",
  trim: "#ffffff", eye: "#dfe6ff", fire: "#ffffff", fire2: "#ffffff",
};

function mulberry32(seed) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ————————————————————— 姿势 —————————————————————

function lerpPose(a, b, t) {
  const arm = (x, y) => [lerp(x[0], y[0], t), lerp(x[1], y[1], t)];
  return {
    torso: lerp(a.torso, b.torso, t),
    head: lerp(a.head, b.head, t),
    armF: arm(a.armF, b.armF),
    armB: arm(a.armB, b.armB),
    legF: arm(a.legF, b.legF),
    legB: arm(a.legB, b.legB),
    legFDepth: lerp(a.legFDepth || 0, b.legFDepth || 0, t),
    legBDepth: lerp(a.legBDepth || 0, b.legBDepth || 0, t),
    turn: lerp(a.turn == null ? 1 : a.turn, b.turn == null ? 1 : b.turn, t),
    twist: lerp(a.twist || 0, b.twist || 0, t),
    spin: lerp(a.spin || 0, b.spin || 0, t),
    spinKick: a.spinKick || b.spinKick,
    drop: lerp(a.drop, b.drop, t),
    autoGround: t < 0.5 ? a.autoGround : b.autoGround,
  };
}

function walkPose(phase) {
  const s = Math.sin(phase);
  // 步幅收小，双腿交替前后摆
  const legF = 0.1 + 0.28 * s;
  const legB = -0.1 - 0.28 * s;
  // 屈膝只朝自然方向：小腿角 = 大腿角 - 屈量；后摆腿屈量最大（提脚跟），
  // 前摆腿几乎伸直。旧版后摆时小腿反向前伸，读成反关节。
  const flexF = 0.05 + 0.4 * Math.max(0, -s);
  const flexB = 0.05 + 0.4 * Math.max(0, s);
  return {
    torso: 0.09 + 0.03 * s,
    head: -0.02,
    armF: [0.5 - 0.18 * s, 2.25],
    armB: [0.28 + 0.18 * s, 2.15],
    legF: [legF, legF - flexF],
    legB: [legB, legB - flexB],
    drop: 0,
    autoGround: true,
  };
}

function idlePose(f, time) {
  const b = Math.sin(time * 2.2 + (f.id === "ryu" ? 0 : 1.7));
  return {
    torso: 0.05 + b * 0.015,
    head: -0.02 * b,
    armF: [0.5 + b * 0.03, 2.3 - b * 0.04],
    armB: [0.3 - b * 0.02, 2.2 + b * 0.03],
    legF: [0.18, 0.02],
    legB: [-0.18, 0.08],
    drop: 0,
    autoGround: true,
  };
}

/**
 * 多关键帧招式动作（可选）。
 *
 * move.keyframes = [{ frame, pose, ease }]
 * - frame：相对招式起始的 tick，范围 0 ~ startup+active+recovery
 * - pose：姿势名，走 poseOf（角色 poses 优先，回落通用 POSES）
 * - ease：本关键帧与上一关键帧之间这段的缓动（linear/in/out/inOut/smooth）
 *
 * 首帧之前、末帧之后到招式结束都由 base（站立/蹲防）自动补间，
 * 因此动作结束能无缝回到立回姿势。未配置 keyframes 的招式仍走旧三段式。
 */
function keyframePose(f, m, base) {
  const kfs = m.keyframes;
  const total = m.startup + m.active + m.recovery;
  const fr = clamp(f.actionFrame, 0, total);

  let prev = null;
  let next = null;
  for (let i = 0; i < kfs.length; i++) {
    if (kfs[i].frame <= fr) prev = kfs[i];
    else { next = kfs[i]; break; }
  }

  const poseA = prev ? (poseOf(f, prev.pose) || base) : base;
  if (!next) {
    if (!prev || prev.frame >= total) return poseA;
    // 最后一个关键帧到收招结束：缓慢回到 base
    const t = smoothStep(clamp((fr - prev.frame) / Math.max(1, total - prev.frame), 0, 1));
    return lerpPose(poseA, base, t);
  }

  const poseB = poseOf(f, next.pose) || base;
  const from = prev ? prev.frame : 0;
  const raw = clamp((fr - from) / Math.max(1, next.frame - from), 0, 1);
  const ease = EASES[next.ease] || EASES.smooth;
  return lerpPose(poseA, poseB, ease(raw));
}

function fighterPose(f, time) {
  if (f.state === "ko") return poseOf(f, "ko");
  if (f.state === "hit") return poseOf(f, "hit");
  if (f.state === "win") return poseOf(f, "win");
  if (f.state === "block") return f.crouchingInput ? poseOf(f, "crouchBlock") : poseOf(f, "block");

  const m = f.state === "attack" && f.actionId ? moveOf(f, f.actionId) : null;
  if (m) {
    // 蹲招从蹲姿出发、收回蹲姿，避免从站立姿态插值造成跳变
    const base = m.crouch && f.crouchingInput ? poseOf(f, "crouch") : poseOf(f, "idle");
    // 配了关键帧的招式走多段动作，不再用单一目标姿势
    if (m.keyframes && m.keyframes.length) return keyframePose(f, m, base);
    const target = poseOf(f, m.pose) || poseOf(f, "punch");
    // 起手姿势：从专属 windup 出发，收招仍回 base，避免收招结束瞬间跳回站姿
    const startBase = m.windup ? (poseOf(f, m.windup) || base) : base;
    const aStart = m.startup;
    const aEnd = m.startup + m.active;
    if (f.actionFrame < aStart) {
      const raw = clamp(f.actionFrame / Math.max(1, aStart), 0, 1);
      // 鞭腿类：从起手姿势完整甩出，不在第一帧就跳到 25%
      if (m.swing) return lerpPose(startBase, target, raw * raw * (3 - 2 * raw));
      const p = easeOut(raw);
      return lerpPose(startBase, target, 0.25 + 0.75 * p);
    }
    if (f.actionFrame < aEnd) return target;
    // 收招目标：5LK 先回到起手的直膝姿势，再交给 idle，避免收腿时弯膝
    const endBase = m.recover ? (poseOf(f, m.recover) || base) : base;
    const t = easeOut(clamp((f.actionFrame - aEnd) / Math.max(1, m.recovery), 0, 1));
    return lerpPose(target, endBase, t);
  }

  if (f.airborne) return poseOf(f, "jump");
  const crouchBlend = f.crouchBlend == null
    ? (f.crouching || f.state === "crouch" ? 1 : 0)
    : f.crouchBlend;
  if (f.crouching || f.state === "crouch") {
    const p = f.holdingBack ? poseOf(f, "crouchBlock") : poseOf(f, "crouch");
    return lerpPose(poseOf(f, "idle"), p, easeOut(crouchBlend));
  }
  if (f.state === "dash") return poseOf(f, "dash");
  if (f.state === "walkF" || f.state === "walkB") {
    let p = walkPose(f.walkPhase);
    if (f.state === "walkB" && f.holdingBack) p = lerpPose(p, poseOf(f, "block"), 0.65);
    if (crouchBlend > 0) p = lerpPose(poseOf(f, "crouch"), p, easeOut(1 - crouchBlend));
    return p;
  }

  let p = idlePose(f, time);
  if (f.holdingBack) p = lerpPose(p, poseOf(f, "block"), 0.9);
  if (crouchBlend > 0) p = lerpPose(poseOf(f, "crouch"), p, easeOut(1 - crouchBlend));
  return p;
}

/** 正向运动学：把角度解成局部关节坐标（+x 为面向，-y 向上） */
function solvePose(p, L) {
  const pelvis = { x: 0, y: L.pelvis + (p.drop || 0) };
  const lean = p.torso;
  const neck = {
    x: pelvis.x + Math.sin(lean) * L.torso,
    y: pelvis.y - Math.cos(lean) * L.torso,
  };
  const headCenter = {
    x: neck.x + Math.sin(lean + p.head) * L.neck,
    y: neck.y - Math.cos(lean + p.head) * L.neck,
  };
  // 上半身绕竖轴 yaw：正 yaw = 朝观众一侧转，此时近侧（角色右侧）的肩点
  // 在屏幕上往 -x 偏，远侧肩点往 +x 偏；腿和手臂仍按屏幕平面内的招式角度摆动，
  // 保证出招距离和判定仍然可读。
  const upperYaw = upperYawOf(p);
  const shoulderSpread = -Math.sin(upperYaw) * 10;
  const hipSpread = Math.sin(upperYaw) * 5;
  // 拧转时肩线倾斜：以默认站姿为基准，近侧肩随转体抬起，远侧下沉，
  // 3/4 转身的肩线才能读出角度（默认站姿下为 0，不影响既有动作）。
  const yawTilt = Math.sin(upperYaw - STANCE_YAW) * 7;
  const shF = { x: neck.x + 3 + shoulderSpread, y: neck.y + 5 + yawTilt };
  const shB = { x: neck.x - 2 - shoulderSpread, y: neck.y + 8 - yawTilt * 0.6 };
  const hipF = { x: pelvis.x + 4 + hipSpread, y: pelvis.y + 2 };
  const hipB = { x: pelvis.x - 4 - hipSpread, y: pelvis.y + 2 };

  const limb = (root, ang, l1, l2) => {
    const mid = {
      x: root.x + Math.sin(ang[0]) * l1,
      y: root.y + Math.cos(ang[0]) * l1,
    };
    const end = {
      x: mid.x + Math.sin(ang[1]) * l2,
      y: mid.y + Math.cos(ang[1]) * l2,
    };
    return { a: root, b: mid, c: end };
  };

  const armF = limb(shF, p.armF, L.upperArm, L.foreArm);
  const armB = limb(shB, p.armB, L.upperArm, L.foreArm);
  const legF = limb(hipF, p.legF, L.thigh, L.shin);
  const legB = limb(hipB, p.legB, L.thigh, L.shin);

  if (p.autoGround !== false) {
    const dy = -Math.max(legF.c.y, legB.c.y);
    const shift = (pt) => { pt.y += dy; };
    shift(pelvis); shift(neck); shift(headCenter);
    for (const limb of [armF, armB, legF, legB]) {
      shift(limb.a); shift(limb.b); shift(limb.c);
    }
  }

  // 伪 3D 折叠：把膝盖在屏幕上收向髋部，脚位不变。
  // 腿的屏幕长度因此被压缩，看起来像向镜头方向折过去，而不是向两侧撇开。
  const foldKnee = (limb, depth) => {
    if (depth > 0) limb.b.x = limb.a.x + (limb.b.x - limb.a.x) * (1 - depth);
  };
  foldKnee(legF, p.legFDepth || 0);
  foldKnee(legB, p.legBDepth || 0);

  // 伪 3D 转身：以左脚为轴做横向压缩，脚位不动，身体轻微侧向屏幕
  const turn = p.turn == null ? 1 : p.turn;
  if (turn !== 1) {
    const anchor = legF.c.x;
    const squash = (pt) => { pt.x = anchor + (pt.x - anchor) * turn; };
    for (const limb of [armF, armB, legF, legB]) {
      squash(limb.a); squash(limb.b); squash(limb.c);
    }
    squash(pelvis); squash(neck); squash(headCenter);
  }

  return { pelvis, neck, headCenter, armF, armB, legF, legB };
}

// ————————————————————— 小人绘制 —————————————————————

function drawShadow(ctx, f) {
  const air = f.y + f.lift;
  const k = Math.max(0.35, 1 - air / 340);
  ctx.save();
  ctx.fillStyle = `rgba(0,0,0,${0.34 * k})`;
  ctx.beginPath();
  ctx.ellipse(f.x, -3, 38 * k, 7.5 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * 旋风腿绕竖轴旋转：横轴缩放取 cos，负值就是背身镜像。
 * 压缩不会到 0（留 0.26 宽度），避免整帧消失。
 */
function tatsuSpin(f) {
  const m = moveOf(f, "tatsu");
  const aStart = m.startup;
  const aEnd = m.startup + m.active;
  const fr = f.actionFrame;
  const squash = (c) => (c < 0 ? -1 : 1) * Math.max(0.26, Math.abs(c));
  if (fr <= aStart) return 1;
  if (fr <= aEnd) return squash(Math.cos((fr - aStart) * TATSU_SPIN));
  const end = squash(Math.cos((aEnd - aStart) * TATSU_SPIN));
  const k = easeOut(clamp((fr - aEnd) / Math.max(1, m.recovery), 0, 1));
  return end + (1 - end) * k;
}

/** 旋风腿离地高度：起手后快速轻浮，收招落地 */
function tatsuHover(f) {
  const m = moveOf(f, "tatsu");
  const aStart = m.startup;
  const aEnd = m.startup + m.active;
  const fr = f.actionFrame;
  if (fr <= aStart) return 0;
  if (fr <= aEnd) return Math.min(10, (fr - aStart) * 6);
  const k = easeOut(clamp((fr - aEnd) / Math.max(1, m.recovery), 0, 1));
  return 10 * (1 - k);
}

function drawFighter(ctx, f, time) {
  const pose = fighterPose(f, time);
  const spinning = f.state === "attack" && f.actionId === "tatsu";
  const spin = spinning ? tatsuSpin(f) : 1;
  const hover = spinning ? tatsuHover(f) : 0;
  const L = lengthsOf(f);
  const j = solvePose(pose, L);
  const p = f.flash > 0 ? WHITE : f.def.palette;
  const art = f.def.art || {};

  drawShadow(ctx, f);

  ctx.save();
  ctx.translate(f.x, -(f.y + f.lift));
  ctx.scale(f.facing, 1);
  if (spinning) {
    if (hover) ctx.translate(0, -hover);
    ctx.scale(spin, 1);
  }

  // 5LK 整身绕左腿旋转：横轴缩放模拟转身，以左脚为轴，脚位保持不动。
  // 0.68 是宽度下限，转到 90° 时人不会缩成一条线；cos < 0 时镜像（>90° 用）。
  // 踢腿不参与这层缩放（见下面的 legNear 分支），否则横向压缩会吃掉踢击距离。
  const bodySpin = pose.spin || 0;
  const spinCos = Math.cos(bodySpin);
  const spinK = (spinCos < 0 ? -1 : 1) * Math.max(0.68, Math.abs(spinCos));
  // spinKick = "F"：前腿踢（5MK/5HK 的回旋踢），支撑腿换成后腿，
  // 缩放轴改绕后脚，踢腿换成前腿按原尺寸画在躯干之上。
  const kickF = pose.spinKick === "F";
  const bodyAnchor = kickF ? j.legB.c.x : j.legF.c.x;
  const backAlpha = clamp((bodySpin - 0.9) / 0.4, 0, 1);
  const faceAlpha = 1 - backAlpha;
  ctx.save();
  if (bodySpin) {
    ctx.translate(bodyAnchor, 0);
    ctx.scale(spinK, 1);
    ctx.translate(-bodyAnchor, 0);
  }

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const line = (a, b, width, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  };
  const circle = (x, y, r, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  const ellipse = (x, y, rx, ry, color, rot = 0) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  };

  // 整身 spin 的整个过程中，踢腿都走观众这一侧：亮色并叠在躯干前面。
  // 如果还画在躯干后面，观感就是“从屏幕里侧绕过去”，旋转方向会读反。
  const legNear = Math.abs(bodySpin) > 0.05;
  const drawBackLeg = () => {
    const bp = legNear && !kickF ? p.pants : p.pantsShade;
    const bs = legNear && !kickF ? p.skin : p.skinShade;
    line(j.legB.a, j.legB.b, 15, bp);
    line(j.legB.b, j.legB.c, 11.5, bp);
    ellipse(j.legB.c.x + 5, j.legB.c.y - 1, 9.5, 5, bs);
  };
  const drawFrontLeg = () => {
    line(j.legF.a, j.legF.b, 16, p.pants);
    line(j.legF.b, j.legF.c, 12.5, p.pants);
    ellipse(j.legF.c.x + 5, j.legF.c.y - 1, 10, 5.2, p.skin);
  };

  // 后腿、后手（前腿踢时后腿是支撑腿，照常在缩放的躯干后面画）
  if (!legNear || kickF) drawBackLeg();

  line(j.armB.a, j.armB.b, 12, p.giShade);
  line(j.armB.b, j.armB.c, 8.5, p.skinShade);
  circle(j.armB.c.x, j.armB.c.y, 5.5, p.skinShade);

  // 前腿（前腿踢+转身时跳过，最后按原尺寸重画在躯干之上）
  if (!(legNear && kickF)) drawFrontLeg();

  // 道服下摆
  const skirtSway = Math.sin(f.walkPhase) * 2;
  ctx.fillStyle = p.gi;
  ctx.beginPath();
  ctx.moveTo(j.pelvis.x - 15, j.pelvis.y + 2);
  ctx.lineTo(j.pelvis.x + 15, j.pelvis.y + 2);
  ctx.lineTo(j.pelvis.x + 20 + skirtSway, j.pelvis.y + 33);
  ctx.lineTo(j.pelvis.x - 20 + skirtSway, j.pelvis.y + 35);
  ctx.closePath();
  ctx.fill();

  // 躯干
  const ax = j.neck.x - j.pelvis.x;
  const ay = j.neck.y - j.pelvis.y;
  const alen = Math.hypot(ax, ay) || 1;
  const px = -ay / alen;
  const py = ax / alen;
  // 上半身 yaw 越大，胸口越正对观众，躯干在屏幕上变宽
  const uy = upperYawOf(pose);
  const yawW = Math.sin(Math.min(Math.PI / 2, Math.abs(uy)));
  const pelvisHalf = 13 + yawW * 4;
  const neckHalf = 16 + yawW * 8;
  // 胸口拧离镜头（uy 变小/转负）时，正面的衣襟和腰带结淡出、背缝浮现，
  // 让平涂骨骼也能读出“转身”而不是只有肩点位移。默认站姿 uy≈0.8，完全正面。
  const chestBack = clamp((0.35 - uy) / 0.6, 0, 1);
  // 整身 spin（鞭腿/回旋踢）时 faceAlpha 已随转身淡出，躯干的背身底色、后领口
  // 和暗面还要能单独由 backAlpha 触发，否则只剩一条平涂的正面躯干，
  // 看不出人已经背对镜头。
  const backTurn = Math.max(chestBack, backAlpha);
  const frontAlpha = faceAlpha * (1 - chestBack);
  // 胸口转向对手（uy 小于站姿）时，胸口中线、衣襟和腰带结在屏幕上整体往前方偏，
  // 平涂的正面也能读出「胸口在转」；默认站姿 uy≈0.8 时位移为 0，不影响既有姿势。
  const chestTurn = clamp(STANCE_YAW - uy, -0.5, 0.9);
  const chestShift = Math.sin(chestTurn) * neckHalf * 0.6;

  ctx.fillStyle = p.gi;
  ctx.strokeStyle = p.giShade;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(j.pelvis.x + px * pelvisHalf, j.pelvis.y + py * pelvisHalf);
  ctx.lineTo(j.neck.x + px * neckHalf, j.neck.y + py * neckHalf);
  ctx.lineTo(j.neck.x - px * neckHalf, j.neck.y - py * neckHalf);
  ctx.lineTo(j.pelvis.x - px * pelvisHalf, j.pelvis.y - py * pelvisHalf);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 背身底色：胸口拧离镜头（或整身 spin 转过背）时整块道服先压暗，
  // 读作“这面不是正面胸襟”。
  if (backTurn > 0.01) {
    ctx.save();
    ctx.globalAlpha = 0.6 * backTurn;
    ctx.fillStyle = p.giBack || p.giShade;
    ctx.beginPath();
    ctx.moveTo(j.pelvis.x + px * pelvisHalf, j.pelvis.y + py * pelvisHalf);
    ctx.lineTo(j.neck.x + px * neckHalf, j.neck.y + py * neckHalf);
    ctx.lineTo(j.neck.x - px * neckHalf, j.neck.y - py * neckHalf);
    ctx.lineTo(j.pelvis.x - px * pelvisHalf, j.pelvis.y - py * pelvisHalf);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 胸腔暗面：正面站姿时远侧（+px 一侧）压暗，配合肩点展开和脸部偏转，
  // 让 3/4 转身读得出来；胸口拧离镜头后暗面换到近侧并加重，
  // 平涂的道服因此读作“背身”而不是正面。
  // 整身转到背面时（bodySpin）要和脸一起淡出，否则胸还像正面、头已经背过去了。
  const shadeSide = uy < 0 ? -1 : 1;
  const shadeA = Math.max(0.38 * yawW * faceAlpha, 0.8 * backTurn);
  if (shadeA > 0.02) {
    ctx.save();
    ctx.globalAlpha = shadeA;
    ctx.fillStyle = p.giShade;
    ctx.beginPath();
    ctx.moveTo(j.pelvis.x, j.pelvis.y);
    ctx.lineTo(j.neck.x, j.neck.y);
    ctx.lineTo(j.neck.x + shadeSide * px * neckHalf, j.neck.y + shadeSide * py * neckHalf);
    ctx.lineTo(j.pelvis.x + shadeSide * px * pelvisHalf, j.pelvis.y + shadeSide * py * pelvisHalf);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 背身时的后领口：胸口转离镜头后，在肩线下方画一条横向后领，
  // 进一步区分“背面”与“正面胸襟”（正面是纵向衣襟）。正面朝向时完全不画。
  if (backTurn > 0.01) {
    ctx.save();
    ctx.globalAlpha = backTurn * 0.45;
    const cw = neckHalf * 0.72;
    ctx.strokeStyle = p.giShade;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(j.neck.x - cw, j.neck.y + 9);
    ctx.quadraticCurveTo(j.neck.x, j.neck.y + 14, j.neck.x + cw, j.neck.y + 9);
    ctx.stroke();
    ctx.restore();
  }

  // 背对镜头：后背中缝，前襟已经淡出，配合后脑勺读作转身
  const seamAlpha = Math.max(backAlpha, backTurn * 0.85);
  if (seamAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = seamAlpha * 0.5;
    line(
      { x: j.neck.x, y: j.neck.y + 4 },
      { x: j.pelvis.x, y: j.pelvis.y - 2 },
      1.6, p.giShade
    );
    ctx.restore();
  }

  // 衣襟（转到背面时淡出，避免背身还看到前襟）
  if (frontAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = frontAlpha;
    const trimHalf = neckHalf * 0.56;
    line(
      { x: j.neck.x + px * trimHalf, y: j.neck.y + py * trimHalf },
      { x: j.pelvis.x + 3 + chestShift, y: j.pelvis.y + 4 },
      2.2, p.trim
    );
    line(
      { x: j.neck.x - px * trimHalf, y: j.neck.y - py * trimHalf },
      { x: j.pelvis.x - 2 + chestShift, y: j.pelvis.y + 4 },
      2.2, p.trim
    );
    ctx.restore();
  }

  // 腰带
  line(
    { x: j.pelvis.x - px * pelvisHalf, y: j.pelvis.y - py * pelvisHalf },
    { x: j.pelvis.x + px * pelvisHalf, y: j.pelvis.y + py * pelvisHalf },
    8, p.belt
  );
  // 腰带结和飘带在身前，转到背面时和脸一起淡出
  if (frontAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = frontAlpha;
    const knotX = j.pelvis.x + chestShift;
    circle(knotX + px * 8, j.pelvis.y + py * 2, 4, p.belt);
    const tailWave = Math.sin(time * 3.4 + (f.id === "ken" ? 1.4 : 0)) * 2.4;
    line(
      { x: knotX + px * 8, y: j.pelvis.y + py * 2 },
      { x: knotX + px * 7 + tailWave, y: j.pelvis.y + py * 2 + 18 },
      3.6, p.beltShade
    );
    line(
      { x: knotX + px * 5, y: j.pelvis.y + py * 1 },
      { x: knotX + px * 5 - tailWave, y: j.pelvis.y + py * 1 + 14 },
      3, p.belt
    );
    ctx.restore();
  }

  // 头
  const hc = j.headCenter;
  circle(hc.x, hc.y, L.headR, p.skin);
  circle(hc.x - 11, hc.y + 1, 3.1, p.skinShade);

  if (art.hair === "spiky") {
    // 金色刺发
    const spikes = [
      [-12, 0], [-15, -8], [-10, -9], [-13, -16], [-5, -12], [-3, -20],
      [3, -13], [7, -19], [9, -11], [14, -13], [12, -3], [8, -5],
    ];
    ctx.fillStyle = p.hair;
    ctx.beginPath();
    ctx.moveTo(hc.x + spikes[0][0], hc.y + spikes[0][1]);
    for (let i = 1; i < spikes.length; i++) {
      ctx.lineTo(hc.x + spikes[i][0], hc.y + spikes[i][1]);
    }
    ctx.closePath();
    ctx.fill();
    line(
      { x: hc.x - 7, y: hc.y - 12 },
      { x: hc.x + 4, y: hc.y - 14 },
      1.6, p.hairHi
    );
  } else {
    // 隆：前发
    ctx.fillStyle = p.hair;
    ctx.beginPath();
    ctx.moveTo(hc.x - 13, hc.y + 2);
    ctx.quadraticCurveTo(hc.x - 17, hc.y - 14, hc.x + 1, hc.y - 15);
    ctx.quadraticCurveTo(hc.x + 14, hc.y - 13, hc.x + 12, hc.y - 3);
    ctx.quadraticCurveTo(hc.x + 6, hc.y - 8, hc.x - 2, hc.y - 7);
    ctx.quadraticCurveTo(hc.x - 9, hc.y - 6, hc.x - 13, hc.y + 2);
    ctx.fill();
  }

  // 五官：随上半身 yaw 一起转，3/4 视角下能看到远近两只眼。
  // 转体时不整体淡出，而是随后被后脑头发从左侧盖住，右侧留下一点脸颊。
  const eyeFwd = 5.5;
  const eyeZ = 5.0;
  const eyeNearX = eyeFwd * Math.cos(uy) - eyeZ * Math.sin(uy);
  const eyeFarX = eyeFwd * Math.cos(uy) + eyeZ * Math.sin(uy);
  const eyeSep = Math.abs(eyeNearX - eyeFarX);
  if (eyeSep < 2.2) {
    // 接近侧身：只画一只眼，沿用原来的长眉
    circle(hc.x + (eyeNearX + eyeFarX) / 2, hc.y + 1, 1.7, p.eye);
    line(
      { x: hc.x + 3, y: hc.y - 5 },
      { x: hc.x + 10.5, y: hc.y - 6.5 },
      1.5, p.hair
    );
  } else {
    // 3/4 脸：近眼大、远眼小，眉毛各自跟随
    circle(hc.x + eyeNearX, hc.y + 1, 1.9, p.eye);
    circle(hc.x + eyeFarX, hc.y + 1, 1.5, p.eye);
    line(
      { x: hc.x + eyeNearX - 1.6, y: hc.y - 5 },
      { x: hc.x + eyeNearX + 2.4, y: hc.y - 6 },
      1.5, p.hair
    );
    line(
      { x: hc.x + eyeFarX - 1.4, y: hc.y - 5.5 },
      { x: hc.x + eyeFarX + 2, y: hc.y - 6.2 },
      1.3, p.hair
    );
  }
  const mouthX = 6.5 * Math.cos(uy);
  line(
    { x: hc.x + mouthX, y: hc.y + 7 },
    { x: hc.x + mouthX + 4.5, y: hc.y + 6.5 },
    1.2, p.skinShade
  );

  // 后脑头发：从左侧盖过来，盖住近眼和嘴；右侧留一条脸颊和半只远眼。
  // 90° 转体不该一点脸都看不到，这里留出这个分寸。
  // 上半身拧离镜头时也按比例盖过来一部分，配合肩线倾斜读出“头随身体转”。
  const headBack = Math.max(backAlpha, chestBack * 0.7 * faceAlpha);
  if (headBack > 0.01) {
    ctx.save();
    ctx.globalAlpha = headBack;
    const backX = hc.x - 8.5 * headBack;
    circle(backX, hc.y + 0.5, L.headR + 1.4, p.hair);
    ctx.globalAlpha = headBack * 0.45;
    ctx.strokeStyle = p.hairHi;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(backX, hc.y + 1, L.headR - 3, -0.4, 1.1);
    ctx.stroke();
    ctx.restore();
  }

  // 红头带画在后脑头发之上，背面也看得到
  if (art.headband) {
    ctx.strokeStyle = p.headband;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(hc.x - 12, hc.y - 4.5);
    ctx.lineTo(hc.x + 12, hc.y - 6.5);
    ctx.stroke();
    circle(hc.x - 12, hc.y - 4, 3, p.headband);

    const w1 = Math.sin(time * 5 + 0.5) * 3;
    const w2 = Math.sin(time * 4.4 + 2.1) * 2.5;
    ctx.strokeStyle = p.headbandTail;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(hc.x - 12, hc.y - 4);
    ctx.quadraticCurveTo(hc.x - 22, hc.y + w1, hc.x - 31, hc.y + 9 + w1 * 0.8);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(hc.x - 12, hc.y - 3);
    ctx.quadraticCurveTo(hc.x - 20, hc.y + 5 + w2, hc.x - 26, hc.y + 13 + w2);
    ctx.stroke();
  }

  // 前手
  line(j.armF.a, j.armF.b, 13, p.gi);
  line(j.armF.b, j.armF.c, 9, p.skin);
  circle(j.armF.c.x, j.armF.c.y, 6, p.skin);
  circle(j.armF.c.x + 2, j.armF.c.y - 1, 1.4, p.skinShade);

  // 退出整身缩放，踢腿按原尺寸画在躯干之上（近侧）。
  // 髋点随身体缩放移动了，所以把腿平移回缩放后的髋位，保持连接。
  ctx.restore();
  if (legNear) {
    ctx.save();
    if (kickF) {
      ctx.translate((spinK - 1) * (j.legF.a.x - bodyAnchor), 0);
      drawFrontLeg();
    } else {
      ctx.translate((spinK - 1) * (j.legB.a.x - bodyAnchor), 0);
      drawBackLeg();
    }
    ctx.restore();
  }

  ctx.restore();
}

// ————————————————————— 场景 —————————————————————

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.w = 1;
    this.h = 1;
    this.dpr = 1;
    this.cam = { x: 0, scale: 0.9, gy: 300, init: false };
    this.time = 0;
    this.seedBuildings();

    // 背景图：加载完成前先用程序化天空兜底
    this.bg = null;
    if (typeof Image !== "undefined") {
      this.bg = new Image();
      this.bg.decoding = "async";
      this.bg.src = `${import.meta.env.BASE_URL || "/"}images/stbeijing.png`;
    }
  }

  seedBuildings() {
    const rnd = mulberry32(0x5eed);
    const make = (n, wmin, wmax, hmin, hmax) =>
      Array.from({ length: n }, () => ({
        x: rnd(),
        w: wmin + rnd() * (wmax - wmin),
        h: hmin + rnd() * (hmax - hmin),
        seed: rnd(),
      }));
    this.farBuildings = make(26, 0.02, 0.06, 0.05, 0.2);
    this.nearBuildings = make(18, 0.03, 0.075, 0.1, 0.34);
  }

  resize(w, h, dpr = 1) {
    this.w = Math.max(1, Math.floor(w));
    this.h = Math.max(1, Math.floor(h));
    this.dpr = dpr;
    this.canvas.width = Math.floor(this.w * dpr);
    this.canvas.height = Math.floor(this.h * dpr);
    this.canvas.style.width = `${this.w}px`;
    this.canvas.style.height = `${this.h}px`;
    this.cam.init = false;
  }

  draw(game, showBoxes = false) {
    const { ctx, w, h } = this;
    if (!ctx) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const portrait = h > w;
    const dist = Math.abs(game.p1.x - game.p2.x);
    const needW = Math.max(dist + 280, 520);
    const needH = portrait ? 400 : 370;
    let scale = Math.min(w / needW, h / needH);
    scale = clamp(scale, 0.3, 1.75);

    const mid = (game.p1.x + game.p2.x) / 2;
    const viewW = w / scale;
    const camMax = Math.max(0, STAGE_HALF + 90 - viewW / 2);
    const targetX = clamp(mid, -camMax, camMax);

    if (!this.cam.init) {
      this.cam.x = targetX;
      this.cam.scale = scale;
      this.cam.init = true;
    }
    this.cam.x += (targetX - this.cam.x) * 0.14;
    this.cam.scale += (scale - this.cam.scale) * 0.14;

    const gy = h * (portrait ? 0.63 : 0.78);
    this.cam.gy = gy;
    const time = game.tick / 60;
    this.time = time;

    const shake = game.shake || 0;
    const sx = (Math.random() - 0.5) * shake * 0.9;
    const sy = (Math.random() - 0.5) * shake * 0.9;

    this.drawBackdrop(ctx, w, h, gy, time);

    ctx.save();
    ctx.translate(w / 2 + sx, gy + sy);
    ctx.scale(this.cam.scale, this.cam.scale);
    ctx.translate(-this.cam.x, 0);

    this.drawFloor(ctx, w, h);

    for (const f of [game.p1, game.p2]) drawFighter(ctx, f, time);

    for (const p of game.projectiles) this.drawProjectile(ctx, p, time);

    this.drawEffects(ctx, game.effects);

    // 练习模式的判定框显示
    if (showBoxes && game.mode === "practice") this.drawBoxes(ctx, game);

    ctx.restore();

    this.drawVignette(ctx, w, h);
  }

  drawBackdrop(ctx, w, h, gy, time) {
    // 背景图：cover 铺满，压暗保证 HUD 可读
    const bg = this.bg;
    if (bg && bg.complete && bg.naturalWidth > 0) {
      const scale = Math.max(w / bg.naturalWidth, h / bg.naturalHeight);
      const dw = bg.naturalWidth * scale;
      const dh = bg.naturalHeight * scale;
      ctx.drawImage(bg, (w - dw) / 2, (h - dh) / 2, dw, dh);

      ctx.fillStyle = "rgba(9,6,16,0.3)";
      ctx.fillRect(0, 0, w, h);

      const top = ctx.createLinearGradient(0, 0, 0, h * 0.46);
      top.addColorStop(0, "rgba(4,3,9,0.72)");
      top.addColorStop(0.55, "rgba(4,3,9,0.4)");
      top.addColorStop(1, "rgba(4,3,9,0)");
      ctx.fillStyle = top;
      ctx.fillRect(0, 0, w, h * 0.46);

      const bottom = ctx.createLinearGradient(0, h * 0.68, 0, h);
      bottom.addColorStop(0, "rgba(4,3,9,0)");
      bottom.addColorStop(1, "rgba(4,3,9,0.6)");
      ctx.fillStyle = bottom;
      ctx.fillRect(0, h * 0.68, w, h * 0.32);
      return;
    }

    const cam = this.cam;
    const shiftX = cam.x * cam.scale;

    const sky = ctx.createLinearGradient(0, 0, 0, gy + 50);
    sky.addColorStop(0, "#171129");
    sky.addColorStop(0.38, "#382343");
    sky.addColorStop(0.66, "#8a3c3e");
    sky.addColorStop(0.85, "#d37343");
    sky.addColorStop(1, "#f0b066");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, gy + 50);

    // 落日
    const sunX = w * 0.72 - shiftX * 0.02;
    const sunY = gy * 0.44;
    const sunR = Math.min(w, h) * 0.06;
    const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 3.4);
    glow.addColorStop(0, "rgba(255,226,164,0.85)");
    glow.addColorStop(0.4, "rgba(255,165,90,0.28)");
    glow.addColorStop(1, "rgba(255,140,70,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - sunR * 3.6, sunY - sunR * 3.6, sunR * 7.2, sunR * 7.2);
    ctx.fillStyle = "#ffd89d";
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.fill();

    // 云
    ctx.save();
    ctx.fillStyle = "rgba(255,196,150,0.14)";
    for (let i = 0; i < 4; i++) {
      const span = w * 1.4;
      let cx = (w * 0.1 + i * w * 0.3 + time * (4 + i * 2) + shiftX * 0.04) % span;
      cx -= w * 0.15;
      const cy = gy * (0.14 + i * 0.075);
      ctx.beginPath();
      ctx.ellipse(cx, cy, w * (0.08 + i * 0.01), h * 0.014, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    this.drawCity(ctx, this.farBuildings, w, h, gy + 8, shiftX * 0.12 + time * 2.2,
      "rgba(45,31,63,0.92)", 0.05, 0.24, false);
    this.drawCity(ctx, this.nearBuildings, w, h, gy + 14, shiftX * 0.26 + time * 4.5,
      "rgba(20,14,28,0.98)", 0.1, 0.36, true);

    // 地平线暖光
    const haze = ctx.createLinearGradient(0, gy - 90, 0, gy + 10);
    haze.addColorStop(0, "rgba(255,150,80,0)");
    haze.addColorStop(1, "rgba(255,150,80,0.16)");
    ctx.fillStyle = haze;
    ctx.fillRect(0, gy - 90, w, 100);
  }

  drawCity(ctx, items, w, h, baseY, shift, color, hMin, hMax, windows) {
    const span = w * 1.8;
    for (const b of items) {
      let bx = (b.x * span - shift) % span;
      if (bx < 0) bx += span;
      bx -= w * 0.4;
      const bw = b.w * w + 10;
      const bh = (hMin + b.h * (hMax - hMin)) * h;
      ctx.fillStyle = color;
      ctx.fillRect(bx, baseY - bh, bw, bh);

      // 女儿墙 / 天台边
      ctx.fillRect(bx - 2, baseY - bh - 3, bw + 4, 3);

      if (windows) {
        const cols = Math.max(1, Math.floor(bw / 15));
        const rows = Math.max(1, Math.floor(bh / 24));
        const seed = Math.floor(b.seed * 100);
        ctx.fillStyle = "rgba(255,176,92,0.2)";
        for (let cx = 0; cx < cols; cx++) {
          for (let ry = 0; ry < rows; ry++) {
            if ((cx * 7 + ry * 13 + seed) % 6 === 0) {
              ctx.fillRect(bx + 6 + cx * 15, baseY - bh + 8 + ry * 24, 4, 7);
            }
          }
        }
      }
    }
  }

  drawFloor(ctx, w, h) {
    const half = Math.max(STAGE_HALF + 600, w / this.cam.scale);
    const floorH = h / this.cam.scale + 240;

    const g = ctx.createLinearGradient(0, 0, 0, floorH);
    g.addColorStop(0, "#2a1c22");
    g.addColorStop(0.25, "#1a1218");
    g.addColorStop(1, "#0b080d");
    ctx.fillStyle = g;
    ctx.fillRect(-half, 0, half * 2, floorH);

    // 天台边
    ctx.fillStyle = "rgba(255,150,90,0.28)";
    ctx.fillRect(-half, 0, half * 2, 3);
    ctx.fillStyle = "rgba(255,196,140,0.1)";
    ctx.fillRect(-half, 3, half * 2, 10);

    // 地砖 / 透视线
    ctx.strokeStyle = "rgba(255,255,255,0.045)";
    ctx.lineWidth = 1;
    for (let x = -half; x < half; x += 160) {
      ctx.beginPath();
      ctx.moveTo(x, 14);
      ctx.lineTo(x * 1.35, floorH);
      ctx.stroke();
    }
    for (const y of [34, 80, 150, 260]) {
      ctx.beginPath();
      ctx.moveTo(-half, y);
      ctx.lineTo(half, y);
      ctx.stroke();
    }
  }

  drawProjectile(ctx, p, time) {
    const wob = 1 + Math.sin(time * 26 + p.t * 1.7) * 0.07;
    ctx.save();
    ctx.translate(p.x, -p.y);

    // 尾焰
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.ellipse(-p.dir * p.r * 1.3, 0, p.r * 1.2, p.r * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, p.r * 2);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.32, p.color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, p.r * 2 * wob, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(0, 0, p.r * 0.5, p.r * 0.75, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = p.color;
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, p.r * 1.16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * 判定框：受击盒（青）与 active 帧命中盒（红）、飞行道具判定（橙）。
   * 坐标与主渲染同一套世界坐标，必须在舞台变换内调用。
   */
  drawBoxes(ctx, game) {
    const rect = (l, t, r, b, stroke, fill) => {
      if (r - l <= 0 || b - t <= 0) return;
      ctx.fillStyle = fill;
      ctx.fillRect(l, t, r - l, b - t);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.strokeRect(l, t, r - l, b - t);
    };

    for (const f of [game.p1, game.p2]) {
      // 受击盒：跟引擎 hurtbox() 完全同源
      const hb = game.worldHurt(f);
      rect(hb.l, hb.t, hb.r, hb.b, "rgba(90,220,255,0.95)", "rgba(90,220,255,0.16)");

      // 命中盒：只在 active 帧出现（与 updateAttack 的判定窗口一致）
      const m = f.state === "attack" && f.actionId ? moveOf(f, f.actionId) : null;
      if (m) {
        const aStart = m.startup;
        const aEnd = m.startup + m.active;
        if (m.box && f.actionFrame >= aStart && f.actionFrame < aEnd) {
          const mb = game.worldBox(f, m.box);
          rect(mb.l, mb.t, mb.r, mb.b, "rgba(255,80,80,0.98)", "rgba(255,80,80,0.22)");
        }
      }
    }

    for (const p of game.projectiles) {
      rect(
        p.x - p.r, -(p.y + p.r), p.x + p.r, -(p.y - p.r),
        "rgba(255,190,70,0.98)", "rgba(255,190,70,0.2)"
      );
    }
  }

  drawEffects(ctx, effects) {
    for (const e of effects) {
      const t = clamp(e.ttl / e.max, 0, 1);
      ctx.globalAlpha = t;
      if (e.type === "spark") {
        ctx.strokeStyle = e.color;
        ctx.lineWidth = Math.max(0.8, e.size * t);
        ctx.beginPath();
        ctx.moveTo(e.x, -e.y);
        ctx.lineTo(e.x - e.vx * 1.7, -e.y + e.vy * 1.7);
        ctx.stroke();
      } else if (e.type === "ring") {
        const r = e.r0 + (1 - t) * (e.r1 - e.r0);
        ctx.strokeStyle = e.color;
        ctx.lineWidth = 3 * t + 0.5;
        ctx.beginPath();
        ctx.arc(e.x, -e.y, r, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = e.color;
        ctx.beginPath();
        ctx.arc(e.x, -e.y, Math.max(0.5, e.size * (0.35 + t * 0.65)), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  drawVignette(ctx, w, h) {
    const g = ctx.createRadialGradient(
      w / 2, h * 0.55, Math.min(w, h) * 0.32,
      w / 2, h * 0.55, Math.max(w, h) * 0.78
    );
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.55)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
}
