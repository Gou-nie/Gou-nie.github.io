/**
 * CPU 对手：一个带节奏的有限状态机。
 *
 * 不直接操纵输入队列，而是和玩家一样每 tick 产出一份 intent（方向/蹲/跳/招式），
 * 由 Fighter 统一剪枝。难度只调「反应间隔、防御率、进攻率、必杀率、对空率」。
 */

import { DIFFICULTY } from "./data.js";

const rand = Math.random;

export class CpuAi {
  constructor(level = 2) {
    this.mode = "wait";
    this.modeTicks = 0;
    this.blockLow = false;
    this.cool = 0;
    this.setLevel(level);
  }

  setLevel(level) {
    this.level = level;
    this.cfg = DIFFICULTY[level] || DIFFICULTY[2];
  }

  think(game, self, foe) {
    const intent = { dir: 0, down: false, up: false, jump: false, dirTap: 0, attackId: null };
    if (game.phase !== "fight" || self.state === "ko" || self.state === "win") return intent;

    const toward = foe.x >= self.x ? 1 : -1;
    const back = -toward;
    const dist = Math.abs(foe.x - self.x);
    const cfg = this.cfg;

    // 空中：下落时补一脚跳入
    if (self.airborne) {
      if (!self.airAttackUsed && self.state !== "attack" && self.state !== "hit" &&
          self.state !== "block" && self.y > 26 && dist < 200 && rand() < 0.2) {
        intent.attackId = rand() < 0.6 ? "jk" : "jp";
      }
      return intent;
    }

    if (self.state === "attack" || self.state === "dash" ||
        self.state === "hit" || self.state === "block" ||
        self.hitstun > 0 || self.blockstun > 0) {
      return intent;
    }

    // 对波：防御或跳过去
    const incoming = game.projectiles.find((p) =>
      p.owner !== self &&
      (self.x - p.x) * p.dir > 0 &&
      Math.abs(p.x - self.x) < 240
    );
    if (incoming) {
      const r = rand();
      if (r < cfg.block) {
        this.mode = "block";
        this.modeTicks = 18 + Math.floor(rand() * 12);
        this.blockLow = false;
        intent.dir = back;
        return intent;
      }
      if (r < cfg.block + 0.2 && dist > 150) {
        intent.jump = true;
        intent.dir = toward;
        this.mode = "wait";
        this.modeTicks = 16;
        return intent;
      }
    }

    // 对空
    if (foe.airborne && dist < 165 && rand() < cfg.antiair) {
      intent.attackId = "shoryu";
      this.mode = "wait";
      this.modeTicks = 10;
      return intent;
    }

    // 当前目的未完成
    if (this.modeTicks > 0) {
      this.modeTicks--;
      if (this.mode === "block") {
        intent.dir = back;
        intent.down = this.blockLow;
      } else if (this.mode === "back") {
        intent.dir = back;
      } else if (this.mode === "approach") {
        intent.dir = toward;
      }
      return intent;
    }

    if (this.cool > 0) {
      this.cool--;
      return intent;
    }
    this.cool = 2 + Math.floor(rand() * cfg.react);

    if (dist < 96) {
      // 近距离
      if (foe.state === "attack") {
        if (rand() < cfg.block) {
          this.mode = "block";
          this.modeTicks = 16 + Math.floor(rand() * 16);
          this.blockLow = rand() < 0.5;
          intent.dir = back;
          return intent;
        }
        this.mode = "back";
        this.modeTicks = 10 + Math.floor(rand() * 8);
        intent.dir = back;
        return intent;
      }

      const r = rand();
      if (r < cfg.aggr) {
        intent.attackId = cfg.closeMoves[Math.floor(rand() * cfg.closeMoves.length)];
        this.cool = 6;
      } else if (r < cfg.aggr + 0.2) {
        this.mode = "block";
        this.modeTicks = 12 + Math.floor(rand() * 14);
        this.blockLow = rand() < 0.5;
        intent.dir = back;
      } else if (r < cfg.aggr + 0.35) {
        this.mode = "back";
        this.modeTicks = 10 + Math.floor(rand() * 10);
        intent.dir = back;
      } else {
        this.mode = "approach";
        this.modeTicks = 6;
        intent.dir = toward;
      }
      return intent;
    }

    if (dist < 250) {
      // 中距离：立回
      const r = rand();
      if (r < cfg.special) {
        intent.attackId = "hadouken";
        this.cool = 14;
      } else if (r < cfg.special + 0.16) {
        intent.jump = true;
        intent.dir = toward;
        this.mode = "wait";
        this.modeTicks = 18;
      } else if (r < cfg.special + 0.26) {
        intent.dirTap = toward;
        this.mode = "approach";
        this.modeTicks = 12;
      } else {
        this.mode = "approach";
        this.modeTicks = 8 + Math.floor(rand() * 14);
        intent.dir = toward;
      }
      return intent;
    }

    // 远距离
    if (rand() < cfg.special * 0.8) {
      intent.attackId = "hadouken";
      this.cool = 18;
    } else {
      this.mode = "approach";
      this.modeTicks = 14 + Math.floor(rand() * 18);
      intent.dir = toward;
    }
    return intent;
  }
}
