/**
 * 立回 · RYU vs KEN —— 战斗引擎
 *
 * 固定 60Hz 逻辑步；渲染与逻辑分离，本模块不依赖 DOM。
 * 职责：角色状态机、招式帧表、命中/防御判定、飞行道具、回合与比赛规则、特效粒子。
 */

import {
  GRAVITY, JUMP_VY, ROUND_TICKS, ROUND_SECONDS,
  WINS_NEEDED, STAGE_HALF, MIN_SEPARATION, HEALTH_MAX, DIFFICULTY,
  TICK_RATE, DASH_SPEED, BACKDASH_SPEED, DASH_TICKS, WALK_FWD, WALK_BACK,
  TATSU_SPIN, moveOf, hurtOf,
} from "./data.js";
import { FIGHTERS } from "./characters/index.js";
import { CpuAi } from "./ai.js";
import { MotionTracker } from "./input.js";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const NEUTRAL = Object.freeze({ dir: 0, down: false, up: false, jump: false, dirTap: 0, attackId: null });

/** 按键强度沿用官方 L/M/H 记法；蹲中拳/蹲中脚暂未实现，先落回蹲轻。 */
const STRENGTH_MOVES = {
  punch: {
    stand: { L: "lp", M: "mp", H: "hp" },
    crouch: { L: "clp", M: "clp", H: "chp" },
  },
  kick: {
    stand: { L: "lk", M: "mk", H: "hk" },
    crouch: { L: "clk", M: "clk", H: "chk" },
  },
};

/** 场上角色 */
export class Fighter {
  constructor(id, x, facing) {
    this.id = id;
    this.def = FIGHTERS[id];
    this.reset(x, facing);
  }

  reset(x, facing) {
    this.x = x;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    this.health = HEALTH_MAX;
    this.state = "idle";
    this.actionId = null;
    this.actionFrame = 0;
    this.hitstun = 0;
    this.blockstun = 0;
    this.combo = 0;
    this.flash = 0;
    this.airborne = false;
    this.airAttackUsed = false;
    this.crouching = false;
    this.crouchingInput = false;
    this.crouchBlend = 0;
    this.holdingBack = false;
    this.lastHitFrame = -999;
    this.walkPhase = 0;
    this.lift = 0;
    this.koTick = 0;
    this.lastTapDir = 0;
    this.lastTapTick = -99;
    this.dashDir = 1;
    this.dashTicks = 0;
    this.dashSpeed = 0;
    this.spawned = false;
  }

  get canAct() {
    return !this.airborne &&
      (this.state === "idle" || this.state === "crouch" ||
       this.state === "walkF" || this.state === "walkB");
  }

  clampX() {
    this.x = clamp(this.x, -STAGE_HALF, STAGE_HALF);
  }

  hurtbox() {
    const action = this.actionId ? moveOf(this, this.actionId) : null;
    const crouched = this.crouching ||
      this.state === "crouch" ||
      !!(action && action.crouch);
    const H = hurtOf(this);
    const base = this.airborne ? H.air : crouched ? H.crouch : H.stand;
    const lift = this.y + this.lift;
    return { w: base.w, h: base.h, yc: base.yc + lift };
  }

  isInvulnerable() {
    if (!this.actionId || this.state !== "attack") return false;
    const m = moveOf(this, this.actionId);
    return !!(m && m.invulnEnd && this.actionFrame <= m.invulnEnd);
  }

  canBlock() {
    return this.holdingBack &&
      !this.airborne &&
      this.hitstun <= 0 &&
      this.state !== "attack" &&
      this.state !== "ko";
  }

  blockOk(height) {
    if (height === "low") return this.crouchingInput;
    if (height === "overhead") return !this.crouchingInput;
    return true;
  }

  startAttack(game, id) {
    const m = moveOf(this, id);
    if (!m) return false;
    if (this.airborne) {
      if (!m.air || this.airAttackUsed || this.state === "attack") return false;
    } else {
      if (m.air) return false;
      if (this.hitstun > 0 || this.blockstun > 0) return false;
      if (!this.canAct && this.state !== "dash") return false;
    }
    this.state = "attack";
    this.actionId = id;
    this.actionFrame = 0;
    this.lastHitFrame = -999;
    this.spawned = false;
    if (m.crouch) {
      this.crouching = true;
      this.crouchBlend = 1;
    }
    if (this.airborne) this.airAttackUsed = true;
    return true;
  }

  update(game, foe, intent) {
    if (this.flash > 0) this.flash--;

    const free = this.state !== "attack" && this.state !== "hit" &&
      this.state !== "block" && this.state !== "ko" && this.state !== "win";
    if (free && !this.airborne) this.facing = foe.x >= this.x ? 1 : -1;

    // —— KO / 胜利：只保留余量动画
    if (this.state === "ko") {
      this.koTick++;
      if (this.y > 0) {
        this.y += this.vy;
        this.vy -= GRAVITY;
        if (this.y <= 0) { this.y = 0; this.vy = 0; this.airborne = false; }
      }
      this.x += this.vx;
      this.vx *= 0.9;
      this.clampX();
      return;
    }
    if (this.state === "win") {
      this.walkPhase += 0.05;
      return;
    }

    // —— 硬直
    if (this.hitstun > 0) {
      this.hitstun--;
      this.state = "hit";
      this.x += this.vx;
      this.vx *= 0.85;
      this.clampX();
      if (this.hitstun === 0) { this.state = "idle"; this.vx = 0; }
      return;
    }
    if (this.blockstun > 0) {
      this.blockstun--;
      this.state = "block";
      this.x += this.vx * 0.6;
      this.vx *= 0.88;
      this.clampX();
      if (this.blockstun === 0) this.state = "idle";
      return;
    }

    // —— 空中
    if (this.airborne) {
      this.y += this.vy;
      this.vy -= GRAVITY;
      this.x += this.vx;
      this.vx *= 0.995;
      if (this.y <= 0) {
        this.y = 0;
        this.vy = 0;
        this.airborne = false;
        this.vx = 0;
        this.airAttackUsed = false;
        game.spawnDust(this.x, 0, 5);
        if (this.state === "attack") {
          this.state = "idle";
          this.actionId = null;
          this.lift = 0;
        }
      }
      if (this.state === "attack") this.updateAttack(game, foe);
      else if (intent.attackId) this.startAttack(game, intent.attackId);
      this.clampX();
      return;
    }

    // —— 冲刺
    if (this.state === "dash") {
      this.dashTicks--;
      this.x += this.dashDir * this.dashSpeed;
      this.dashSpeed *= 0.9;
      if (intent.attackId) this.startAttack(game, intent.attackId);
      if (this.state === "attack") { this.updateAttack(game, foe); this.clampX(); return; }
      if (this.dashTicks <= 0) this.state = "idle";
      this.clampX();
      return;
    }

    // —— 出招中
    if (this.state === "attack") {
      this.updateAttack(game, foe);
      this.clampX();
      return;
    }

    // —— 自由落地状态
    this.crouching = !!intent.down;

    if (intent.jump && !intent.down) {
      this.airborne = true;
      this.vy = JUMP_VY;
      this.vx = (intent.dir || 0) * 2.4;
      this.y = 0.001;
      this.state = "jump";
      this.airAttackUsed = false;
      this.lift = 0;
      game.spawnDust(this.x, 0, 4);
      return;
    }

    if (intent.attackId && this.startAttack(game, intent.attackId)) {
      this.updateAttack(game, foe);
      this.clampX();
      return;
    }

    // 双击前/后：冲刺 / 后撤
    if (intent.dirTap) {
      const same = intent.dirTap === this.lastTapDir && game.tick - this.lastTapTick <= 14;
      this.lastTapDir = intent.dirTap;
      this.lastTapTick = game.tick;
      if (same) {
        const fwd = intent.dirTap === this.facing;
        this.state = "dash";
        this.dashDir = intent.dirTap;
        this.dashTicks = DASH_TICKS;
        this.dashSpeed = fwd ? DASH_SPEED : BACKDASH_SPEED;
        this.crouching = false;
        game.spawnDust(this.x, 0, 6);
        return;
      }
    }

    // 蹲/站过渡：约 6 帧完成，避免深蹲姿势瞬间切换造成跳变
    const blendStep = 1 / 6;
    this.crouchBlend = clamp(
      this.crouchBlend + (this.crouching ? blendStep : -blendStep),
      0,
      1
    );

    if (this.crouching) {
      this.state = "crouch";
      this.vx = 0;
      return;
    }

    const dir = intent.dir;
    if (dir) {
      const fwd = dir === this.facing;
      this.x += dir * (fwd ? WALK_FWD : WALK_BACK);
      this.state = fwd ? "walkF" : "walkB";
      // 后退时步态反向播放，腿随身体往后退，避免像倒放的前进走
      this.walkPhase += fwd ? 0.32 : -0.24;
    } else {
      this.state = "idle";
      this.walkPhase += 0.1;
    }
    this.clampX();
  }

  updateAttack(game, foe) {
    const m = moveOf(this, this.actionId);
    if (!m) { this.state = "idle"; return; }
    this.actionFrame++;
    const f = this.actionFrame;
    const aStart = m.startup;
    const aEnd = m.startup + m.active;

    // 带位移的必杀
    if (m.kind === "tatsu" && f > aStart && f <= aEnd) {
      this.x += this.facing * m.move;
      // 旋转残影：沿腿扫过的圆周采样，形成一圈螺旋
      if (f === aStart + 1) game.spawnDust(this.x, 0, 5);
      const ph = (f - aStart) * TATSU_SPIN;
      game.addTrail(
        this.x + this.facing * Math.cos(ph) * 66,
        78 + Math.sin(ph) * 16,
        this.def.palette.fire, 7
      );
    }
    if (m.kind === "shoryu") {
      // 经典升龙：快速冲高 + 顶点滞空 + 火焰残影
      if (f === 1) game.spawnDust(this.x, 0, 6);
      if (f <= aEnd) this.lift = Math.min(118, this.lift + (f <= aStart ? 9 : 12));
      else if (f <= aEnd + 3) this.lift = 118;
      else this.lift = Math.max(0, this.lift - 12);
      if (f > aStart && f <= aEnd) this.x += this.facing * 1.3;
      if (f <= aEnd + 3) {
        game.addTrail(this.x + this.facing * 6, this.lift + 46, this.def.palette.fire, 9);
        if (f % 2 === 0) {
          game.addTrail(this.x - this.facing * 10, this.lift + 80, this.def.palette.fire2, 7);
        }
      }
    } else if (this.lift > 0) {
      this.lift = Math.max(0, this.lift - 10);
    }

    // 波动拳生成
    if (m.kind === "projectile" && !this.spawned && f >= aStart) {
      this.spawned = true;
      game.spawnProjectile(this);
    }

    // 命中判定
    if (m.kind !== "projectile" && f >= aStart && f < aEnd) {
      const gap = m.kind === "tatsu" ? 5 : 999;
      if (f - this.lastHitFrame >= gap && game.tryHit(this, foe, m)) {
        this.lastHitFrame = f;
      }
    }

    const total = aEnd + m.recovery;
    if (f >= total) {
      this.state = this.crouching ? "crouch" : "idle";
      this.actionId = null;
      this.lift = 0;
      this.spawned = false;
    }
  }
}

/** 整场比赛 */
export class Game {
  constructor() {
    this.p1 = new Fighter("ryu", -150, 1);
    this.p2 = new Fighter("ken", 150, -1);
    this.level = 2;
    this.ai = new CpuAi(this.level);
    this.motion = new MotionTracker();

    this.phase = "title";
    this.mode = "match"; // match | practice（练习木人）
    this.tick = 0;
    this.round = 1;
    this.p1Wins = 0;
    this.p2Wins = 0;
    this.timer = ROUND_TICKS;
    this.hitstop = 0;
    this.shake = 0;
    this.projectiles = [];
    this.effects = [];
    this.matchWinner = null;
    this.roundWinner = null;
    this.introTick = 0;
    this.koTick = 0;
    this.announce = null;
    this.announceKey = 0;
    this.announceTimer = 0;
  }

  // ————————————————————— 流程 —————————————————————

  /** 更换双方角色；传非法 id 时保持原角色。 */
  setFighters(p1Id, p2Id) {
    const id1 = FIGHTERS[p1Id] ? p1Id : this.p1.def.id;
    const id2 = FIGHTERS[p2Id] ? p2Id : this.p2.def.id;
    if (id1 === this.p1.def.id && id2 === this.p2.def.id) return;
    this.p1 = new Fighter(id1, -150, 1);
    this.p2 = new Fighter(id2, 150, -1);
    this.motion.clear();
  }

  startMatch(level = 2) {
    this.mode = "match";
    this.level = level;
    this.ai = new CpuAi(level);
    this.p1Wins = 0;
    this.p2Wins = 0;
    this.round = 0;
    this.matchWinner = null;
    this.startRound();
  }

  /** 练习木人：无时间限制、不会输赢，木人站着挨打并自动回血 */
  startPractice() {
    this.mode = "practice";
    this.level = 1;
    this.ai = new CpuAi(1);
    this.p1Wins = 0;
    this.p2Wins = 0;
    this.round = 1;
    this.matchWinner = null;
    this.roundWinner = null;
    this.p1.reset(-170, 1);
    this.p2.reset(130, -1);
    this.phase = "fight";
    this.introTick = 0;
    this.koTick = 0;
    this.timer = ROUND_TICKS;
    this.hitstop = 0;
    this.shake = 0;
    this.projectiles = [];
    this.effects = [];
    this.motion.clear();
    this.setAnnounce("练习模式", "自由测试招式", "fight", 56);
  }

  startRound() {
    this.round++;
    this.p1.reset(-150, 1);
    this.p2.reset(150, -1);
    this.phase = "intro";
    this.introTick = 0;
    this.koTick = 0;
    this.timer = ROUND_TICKS;
    this.hitstop = 0;
    this.shake = 0;
    this.projectiles = [];
    this.effects = [];
    this.roundWinner = null;
    this.motion.clear();
    this.setAnnounce(`ROUND ${this.round}`, "", "round", 46);
  }

  toTitle() {
    this.phase = "title";
    this.mode = "match";
    this.round = 1;
    this.p1Wins = 0;
    this.p2Wins = 0;
    this.matchWinner = null;
    this.roundWinner = null;
    this.timer = ROUND_TICKS;
    this.hitstop = 0;
    this.shake = 0;
    this.projectiles = [];
    this.effects = [];
    this.announce = null;
    this.announceTimer = 0;
    this.p1.reset(-150, 1);
    this.p2.reset(150, -1);
    this.motion.clear();
  }

  setAnnounce(text, sub, kind, ticks) {
    this.announce = { text, sub, kind };
    this.announceKey++;
    this.announceTimer = ticks || 0;
  }

  // ————————————————————— 主循环 —————————————————————

  update(input) {
    this.tick++;
    this.updateEffects();
    this.shake *= 0.88;
    if (this.announceTimer > 0) {
      this.announceTimer--;
      if (this.announceTimer === 0) this.announce = null;
    }

    if (this.phase === "title") {
      this.stepIdle();
      return;
    }
    if (this.hitstop > 0) {
      this.hitstop--;
      return;
    }
    if (this.phase === "intro") {
      this.introTick++;
      if (input) input.read(); // 丢弃开场期间的按键边沿
      if (this.introTick === 46) this.setAnnounce("FIGHT!", "", "fight", 40);
      if (this.introTick >= 82) this.phase = "fight";
      this.stepIdle();
      return;
    }
    if (this.phase === "ko") {
      this.koTick++;
      if (input) input.read();
      this.stepIdle();
      if (this.koTick >= 96) this.finishRound();
      return;
    }
    if (this.phase === "matchover") {
      this.stepIdle();
      return;
    }

    // —— fight
    if (this.mode === "practice") {
      // 木人：不计时；脱离硬直后自动回血
      const d = this.p2;
      if (d.health < HEALTH_MAX && d.state !== "hit" && d.hitstun <= 0 && d.blockstun <= 0) {
        d.health = Math.min(HEALTH_MAX, d.health + 6);
      }
    } else {
      this.timer--;
      if (this.timer <= 0) {
        this.timeUp();
        return;
      }
    }

    const playerIntent = input ? this.buildPlayerIntent(this.p1, input) : NEUTRAL;
    const aiIntent = this.mode === "practice" ? NEUTRAL : this.ai.think(this, this.p2, this.p1);

    for (const [self, intent] of [[this.p1, playerIntent], [this.p2, aiIntent]]) {
      self.crouchingInput = !!intent.down;
      self.holdingBack = !self.airborne && intent.dir !== 0 && intent.dir === -self.facing;
    }

    // 交替更新顺序，避免固定先后手偏差
    if (this.tick % 2 === 0) {
      this.p1.update(this, this.p2, playerIntent);
      this.p2.update(this, this.p1, aiIntent);
    } else {
      this.p2.update(this, this.p1, aiIntent);
      this.p1.update(this, this.p2, playerIntent);
    }

    this.separate();
    this.updateProjectiles();
    this.updateCombos();
  }

  stepIdle() {
    this.p1.update(this, this.p2, NEUTRAL);
    this.p2.update(this, this.p1, NEUTRAL);
    this.separate();
  }

  buildPlayerIntent(f, input) {
    const raw = input.read();
    const intent = {
      dir: raw.dir,
      down: raw.down,
      up: raw.up,
      jump: raw.jump,
      dirTap: raw.dirTap,
      attackId: null,
    };

    const horiz = raw.dir * f.facing;
    let num = 5;
    if (raw.down) num = horiz > 0 ? 3 : horiz < 0 ? 1 : 2;
    else if (raw.up) num = horiz > 0 ? 9 : horiz < 0 ? 7 : 8;
    else num = horiz > 0 ? 6 : horiz < 0 ? 4 : 5;
    this.motion.feed(num, this.tick);

    const press = raw.presses[0];
    if (press) {
      if (f.airborne) {
        intent.attackId = press.kind === "punch" ? "jp" : "jk";
      } else {
        const special = press.kind === "punch"
          ? (this.motion.match("shoryu", this.tick) ? "shoryu"
            : this.motion.match("hadouken", this.tick) ? "hadouken" : null)
          : (this.motion.match("tatsu", this.tick) ? "tatsu" : null);
        if (special) {
          intent.attackId = special;
        } else {
          const group = STRENGTH_MOVES[press.kind];
          const moves = raw.down ? group.crouch : group.stand;
          intent.attackId = moves[press.strength] || moves.L;
        }
      }
    }
    return intent;
  }

  separate() {
    if (this.p1.airborne || this.p2.airborne) return;
    const dx = this.p2.x - this.p1.x;
    const sep = Math.abs(dx);
    if (sep < 0.001) { this.p2.x += 1; return; }
    if (sep < MIN_SEPARATION) {
      const s = dx > 0 ? 1 : -1;
      const push = (MIN_SEPARATION - sep) / 2;
      this.p1.x -= s * push;
      this.p2.x += s * push;
      this.p1.clampX();
      this.p2.clampX();
    }
  }

  updateCombos() {
    if (this.p2.state !== "hit" && this.p2.hitstun <= 0 && this.p2.state !== "ko") this.p1.combo = 0;
    if (this.p1.state !== "hit" && this.p1.hitstun <= 0 && this.p1.state !== "ko") this.p2.combo = 0;
  }

  // ————————————————————— 判定 —————————————————————

  worldBox(f, box) {
    const y = f.y + f.lift;
    const x0 = f.x + (f.facing > 0 ? box.x : -box.x - box.w);
    return {
      l: x0,
      r: x0 + box.w,
      t: -(y + box.y + box.h / 2),
      b: -(y + box.y - box.h / 2),
    };
  }

  worldHurt(f) {
    const h = f.hurtbox();
    return {
      l: f.x - h.w / 2,
      r: f.x + h.w / 2,
      t: -(h.yc + h.h / 2),
      b: -(h.yc - h.h / 2),
    };
  }

  overlap(a, b) {
    return a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
  }

  tryHit(attacker, defender, m) {
    if (!m.box) return false;
    if (defender.state === "ko" || defender.isInvulnerable()) return false;
    const a = this.worldBox(attacker, m.box);
    const d = this.worldHurt(defender);
    if (!this.overlap(a, d)) return false;
    this.resolveHit(attacker, defender, {
      dir: attacker.facing,
      damage: m.damage,
      chip: m.chip || 0,
      hitstun: m.hitstun,
      blockstun: m.blockstun,
      hitstop: m.hitstop || 4,
      push: m.push || 4,
      height: m.height || "mid",
    }, a, d);
    return true;
  }

  resolveHit(attacker, defender, o, aBox, dBox) {
    const blocking = defender.canBlock() && defender.blockOk(o.height);
    const cx = (Math.max(aBox.l, dBox.l) + Math.min(aBox.r, dBox.r)) / 2;
    const cy = (Math.max(aBox.t, dBox.t) + Math.min(aBox.b, dBox.b)) / 2;
    const hitY = -cy;
    defender.flash = 2;

    if (blocking) {
      defender.blockstun = Math.max(defender.blockstun, o.blockstun);
      defender.state = "block";
      defender.vx = o.dir * o.push * 0.5;
      if (o.chip > 0) defender.health = Math.max(1, defender.health - o.chip);
      this.hitstop = Math.max(this.hitstop, Math.max(3, o.hitstop - 1));
      this.shake = Math.max(this.shake, 3.5);
      this.addEffect("block", cx, hitY);
      return;
    }

    if (o.damage <= 0) return;
    const wasStunned = defender.hitstun > 0;
    defender.hitstun = Math.max(defender.hitstun, o.hitstun);
    defender.state = "hit";
    defender.actionId = null;
    defender.lift = 0;
    defender.vx = o.dir * o.push;
    defender.health = Math.max(0, defender.health - o.damage);

    attacker.combo = (wasStunned || defender.airborne) ? attacker.combo + 1 : 1;
    this.hitstop = Math.max(this.hitstop, o.hitstop);
    this.shake = Math.max(this.shake, 6 + o.damage * 0.05);
    this.addEffect("hit", cx, hitY);

    if (defender.health <= 0 && this.mode !== "practice") this.ko(attacker, defender);
  }

  ko(winner, loser) {
    if (this.phase !== "fight") return;
    this.phase = "ko";
    this.koTick = 0;
    this.roundWinner = winner === this.p1 ? "p1" : "p2";
    this.projectiles = [];

    loser.state = "ko";
    loser.hitstun = 0;
    loser.blockstun = 0;
    loser.actionId = null;
    loser.lift = 0;
    loser.vx = (loser.x >= winner.x ? 1 : -1) * 5;

    winner.state = "win";
    winner.actionId = null;
    winner.lift = 0;
    winner.vx = 0;

    this.setAnnounce("K.O.", `${winner.def.name} WINS`, "ko", 0);
    this.shake = 14;
    this.addEffect("ko", loser.x, 90);
  }

  timeUp() {
    this.timer = 0;
    this.phase = "ko";
    this.koTick = 0;
    this.projectiles = [];
    if (this.p1.health > this.p2.health) this.roundWinner = "p1";
    else if (this.p2.health > this.p1.health) this.roundWinner = "p2";
    else this.roundWinner = null;

    if (this.roundWinner === "p1") this.p1.state = "win";
    if (this.roundWinner === "p2") this.p2.state = "win";
    const sub = this.roundWinner
      ? `${this.roundWinner === "p1" ? this.p1.def.name : this.p2.def.name} WINS`
      : "DRAW";
    this.setAnnounce("TIME UP", sub, "ko", 0);
  }

  finishRound() {
    if (this.roundWinner === "p1") this.p1Wins++;
    else if (this.roundWinner === "p2") this.p2Wins++;
    this.roundWinner = null;

    if (this.p1Wins >= WINS_NEEDED || this.p2Wins >= WINS_NEEDED) {
      this.phase = "matchover";
      this.matchWinner = this.p1Wins > this.p2Wins ? "p1" : "p2";
      this.announce = null;
      return;
    }
    this.startRound();
  }

  // ————————————————————— 飞行道具 —————————————————————

  spawnProjectile(f) {
    const m = moveOf(f, "hadouken");
    if (!m || !m.proj) return;
    this.projectiles.push({
      x: f.x + f.facing * 50,
      y: 96,
      dir: f.facing,
      owner: f,
      r: 20,
      speed: m.proj.speed,
      damage: m.proj.damage,
      chip: m.proj.chip,
      hitstun: m.proj.hitstun,
      blockstun: m.proj.blockstun,
      hitstop: m.proj.hitstop,
      push: m.proj.push,
      height: "mid",
      color: f.def.palette.fire,
      ttl: 200,
      t: 0,
      dead: false,
    });
    this.addEffect("cast", f.x + f.facing * 40, 96, f.def.palette.fire);
    this.shake = Math.max(this.shake, 2);
  }

  updateProjectiles() {
    for (const p of this.projectiles) {
      p.t++;
      p.ttl--;
      p.x += p.dir * p.speed;
      if (p.t % 2 === 0) this.addTrail(p.x, p.y, p.color);
      if (p.x < -STAGE_HALF - 220 || p.x > STAGE_HALF + 220 || p.ttl <= 0) p.dead = true;

      const defender = p.owner === this.p1 ? this.p2 : this.p1;
      if (p.dead || defender.state === "ko" || defender.isInvulnerable()) continue;
      const box = { l: p.x - p.r, r: p.x + p.r, t: -(p.y + p.r), b: -(p.y - p.r) };
      const dBox = this.worldHurt(defender);
      if (this.overlap(box, dBox)) {
        this.resolveHit(p.owner, defender, {
          dir: p.dir,
          damage: p.damage,
          chip: p.chip,
          hitstun: p.hitstun,
          blockstun: p.blockstun,
          hitstop: p.hitstop,
          push: p.push,
          height: "mid",
        }, box, dBox);
        p.dead = true;
        this.addEffect("cast", p.x, p.y, p.color);
      }
    }

    // 对波
    for (let i = 0; i < this.projectiles.length; i++) {
      for (let j = i + 1; j < this.projectiles.length; j++) {
        const a = this.projectiles[i];
        const b = this.projectiles[j];
        if (a.dead || b.dead || a.owner === b.owner) continue;
        if (Math.abs(a.x - b.x) < a.r + b.r) {
          a.dead = true;
          b.dead = true;
          this.addEffect("clash", (a.x + b.x) / 2, (a.y + b.y) / 2);
          this.shake = Math.max(this.shake, 5);
        }
      }
    }
    this.projectiles = this.projectiles.filter((p) => !p.dead);
  }

  // ————————————————————— 特效 —————————————————————

  spawnDust(x, y, n = 4) {
    for (let i = 0; i < n; i++) {
      this.effects.push({
        type: "dust",
        x: x + (Math.random() - 0.5) * 24,
        y: y + 2,
        vx: (Math.random() - 0.5) * 1.6,
        vy: Math.random() * 1.4 + 0.3,
        ttl: 18 + Math.random() * 10,
        max: 28,
        size: 3 + Math.random() * 5,
        color: "#c9b49a",
      });
    }
  }

  addTrail(x, y, color, size = 6) {
    this.effects.push({
      type: "trail", x, y,
      vx: (Math.random() - 0.5) * 0.6,
      vy: (Math.random() - 0.5) * 0.6 + 0.2,
      ttl: 12, max: 12, size: size + Math.random() * size, color,
    });
  }

  addEffect(type, x, y, color) {
    if (this.effects.length > 280) return;
    if (type === "hit" || type === "block" || type === "clash" || type === "ko") {
      const isHit = type === "hit" || type === "ko";
      const n = type === "ko" ? 18 : type === "hit" ? 10 : 7;
      const main = isHit ? "#ffe6b0" : "#bfe4ff";
      this.effects.push({
        type: "ring", x, y, vx: 0, vy: 0,
        ttl: type === "ko" ? 26 : 14, max: type === "ko" ? 26 : 14,
        r0: type === "ko" ? 10 : 6,
        r1: type === "ko" ? 120 : type === "hit" ? 46 : 34,
        color: main,
      });
      for (let i = 0; i < n; i++) {
        const ang = Math.random() * Math.PI * 2;
        const sp = 2 + Math.random() * (type === "ko" ? 9 : 6);
        this.effects.push({
          type: "spark",
          x, y,
          vx: Math.cos(ang) * sp,
          vy: Math.sin(ang) * sp,
          ttl: 10 + Math.random() * 12,
          max: 22,
          size: 2 + Math.random() * 3,
          color: i % 3 === 0 ? "#ffffff" : main,
          gravity: 0.35,
        });
      }
    } else if (type === "cast") {
      const c = color || "#9fd8ff";
      for (let i = 0; i < 8; i++) {
        const ang = Math.random() * Math.PI * 2;
        this.effects.push({
          type: "spark",
          x, y,
          vx: Math.cos(ang) * (1 + Math.random() * 3),
          vy: Math.sin(ang) * (1 + Math.random() * 3),
          ttl: 10 + Math.random() * 8,
          max: 18,
          size: 2 + Math.random() * 3,
          color: c,
          gravity: 0.1,
        });
      }
    }
  }

  updateEffects() {
    for (const e of this.effects) {
      e.x += e.vx || 0;
      e.y += e.vy || 0;
      if (e.gravity) e.vy -= e.gravity;
      e.ttl--;
    }
    if (this.effects.length > 300) this.effects.splice(0, this.effects.length - 300);
    this.effects = this.effects.filter((e) => e.ttl > 0);
  }

  // ————————————————————— HUD 快照 —————————————————————

  hud() {
    const sec = Math.max(0, Math.ceil(this.timer / TICK_RATE));
    return {
      phase: this.phase,
      practice: this.mode === "practice",
      round: this.round,
      seconds: this.phase === "title" ? ROUND_SECONDS : sec,
      p1: Math.round((this.p1.health / HEALTH_MAX) * 100),
      p2: Math.round((this.p2.health / HEALTH_MAX) * 100),
      p1Name: this.p1.def.cn,
      p1Tag: this.p1.def.name,
      p2Name: this.p2.def.cn,
      p2Tag: this.p2.def.name,
      p1Wins: this.p1Wins,
      p2Wins: this.p2Wins,
      combo1: this.p1.combo >= 2 ? this.p1.combo : 0,
      combo2: this.p2.combo >= 2 ? this.p2.combo : 0,
      announce: this.announce ? this.announce.text : "",
      announceSub: this.announce ? this.announce.sub : "",
      announceKind: this.announce ? this.announce.kind : "",
      announceKey: this.announceKey,
      matchWinner: this.matchWinner,
      difficulty: DIFFICULTY[this.level] ? DIFFICULTY[this.level].name : "",
    };
  }
}
