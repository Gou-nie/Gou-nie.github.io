/**
 * 输入层：键盘 + 触屏摇杆 + 按键，以及方向指令（搓招）识别。
 *
 * 设计要点：
 * - 方向指令按「相对朝向」的 1-9 方位记录，面向左侧时自动镜像。
 * - 判定宽松：允许省略斜方向，例如 ↓→ 也算波动拳。
 * - presses 是边沿队列，每次 read() 只消费一次，长按不连发。
 */

/** 相对方位：1 左下，2 下，3 右下，4 左(后)，5 中立，6 右(前)，7 左上，8 上，9 右上 */
export const MOTIONS = {
  hadouken: [[2, 3, 6], [2, 6], [2, 3]],
  shoryu: [[6, 2, 3], [6, 3], [3, 2, 3]],
  tatsu: [[2, 1, 4], [2, 4], [2, 1]],
};

const MOTION_WINDOW = 36; // ticks，约 0.6 秒（触屏搓招需要比键盘更宽）

export class MotionTracker {
  constructor() {
    this.entries = [];
  }

  feed(num, tick) {
    const last = this.entries[this.entries.length - 1];
    if (!last || last.n !== num) {
      this.entries.push({ n: num, t: tick });
      if (this.entries.length > 40) this.entries.shift();
    }
  }

  match(type, tick) {
    const cutoff = tick - MOTION_WINDOW;
    const seq = [];
    for (let i = this.entries.length - 1; i >= 0; i--) {
      const e = this.entries[i];
      if (e.t < cutoff) break;
      seq.unshift(e.n);
    }

    // 手机常见操作是「滑完方向后松手回中，再点攻击键」，
    // 所以忽略末尾的中立(5)；但最后一个非中立方向仍必须是招式的收尾方向，
    // 避免走位（如后退）时误触发。
    let end = seq.length - 1;
    while (end >= 0 && seq[end] === 5) end--;
    if (end < 0) return false;

    const patterns = MOTIONS[type] || [];
    for (const pat of patterns) {
      if (seq[end] !== pat[pat.length - 1]) continue;
      let j = 0;
      for (let i = 0; i <= end; i++) {
        if (seq[i] === pat[j]) j++;
        if (j === pat.length) break;
      }
      if (j === pat.length) {
        this.clear();
        return true;
      }
    }
    return false;
  }

  clear() {
    this.entries.length = 0;
  }
}

const KEYMAP = {
  ArrowLeft: "left", KeyA: "left",
  ArrowRight: "right", KeyD: "right",
  ArrowUp: "up", KeyW: "up",
  ArrowDown: "down", KeyS: "down",
  KeyJ: "lp", KeyK: "mp", KeyL: "hp",
  KeyU: "lk", KeyI: "mk", KeyO: "hk",
  KeyZ: "lp", KeyX: "mp", KeyC: "hp",
  KeyV: "lk", KeyB: "mk", KeyN: "hk",
};

const BUTTONS = {
  lp: ["punch", "L"],
  mp: ["punch", "M"],
  hp: ["punch", "H"],
  lk: ["kick", "L"],
  mk: ["kick", "M"],
  hk: ["kick", "H"],
};

const emptyIntent = () => ({
  dir: 0, down: false, up: false, jump: false, dirTap: 0, presses: [],
});

export class FightInput {
  constructor() {
    this.keys = { left: false, right: false, up: false, down: false };
    this.stick = { x: 0, y: 0 };
    this.presses = [];
    this.jumpQueued = false;
    this.dirTap = 0;
    this.enabled = false;
    this.attached = false;

    this._onKeyDown = (e) => {
      const act = KEYMAP[e.code];
      if (!act) return;
      e.preventDefault();
      if (e.repeat || !this.enabled) return;
      this._handleKey(act, true);
    };
    this._onKeyUp = (e) => {
      const act = KEYMAP[e.code];
      if (!act) return;
      e.preventDefault();
      this._handleKey(act, false);
    };
    this._onBlur = () => this.clear();
  }

  attach() {
    if (this.attached || typeof window === "undefined") return;
    this.attached = true;
    window.addEventListener("keydown", this._onKeyDown, { passive: false });
    window.addEventListener("keyup", this._onKeyUp, { passive: false });
    window.addEventListener("blur", this._onBlur);
  }

  detach() {
    if (!this.attached || typeof window === "undefined") return;
    this.attached = false;
    window.removeEventListener("keydown", this._onKeyDown);
    window.removeEventListener("keyup", this._onKeyUp);
    window.removeEventListener("blur", this._onBlur);
  }

  setEnabled(v) {
    this.enabled = !!v;
    if (!v) this.clear();
  }

  clear() {
    this.keys.left = this.keys.right = this.keys.up = this.keys.down = false;
    this.stick = { x: 0, y: 0 };
    this.presses.length = 0;
    this.jumpQueued = false;
    this.dirTap = 0;
  }

  _dirFromKeys() {
    if (this.keys.right && !this.keys.left) return 1;
    if (this.keys.left && !this.keys.right) return -1;
    return 0;
  }

  _handleKey(act, down) {
    if (act === "left" || act === "right" || act === "up" || act === "down") {
      if (down) {
        const before = this._dirFromKeys();
        this.keys[act] = true;
        if (act === "up") this.jumpQueued = true;
        const after = this._dirFromKeys();
        if (after !== 0 && after !== before) this.dirTap = after;
      } else {
        this.keys[act] = false;
      }
      return;
    }
    if (down) {
      const info = BUTTONS[act];
      if (info) this.presses.push({ kind: info[0], strength: info[1] });
    }
  }

  /** 触屏摇杆：传入 -1..1 的归一化坐标 */
  setStick(x, y) {
    const prevZone = Math.abs(this.stick.x) > 0.35 ? Math.sign(this.stick.x) : 0;
    const wasUp = this.stick.y < -0.5;
    this.stick = { x, y };
    if (!this.enabled) return;
    const zone = Math.abs(x) > 0.35 ? Math.sign(x) : 0;
    if (zone !== 0 && zone !== prevZone) this.dirTap = zone;
    if (y < -0.5 && !wasUp) this.jumpQueued = true;
  }

  pressButton(id) {
    if (!this.enabled) return;
    const info = BUTTONS[id];
    if (info) this.presses.push({ kind: info[0], strength: info[1] });
  }

  read() {
    if (!this.enabled) return emptyIntent();
    let dir = this._dirFromKeys();
    if (Math.abs(this.stick.x) > 0.35) dir = Math.sign(this.stick.x);
    const down = this.keys.down || this.stick.y > 0.45;
    const up = this.keys.up || this.stick.y < -0.5;
    const out = {
      dir,
      down,
      up,
      jump: this.jumpQueued,
      dirTap: this.dirTap,
      presses: this.presses.slice(),
    };
    this.jumpQueued = false;
    this.dirTap = 0;
    this.presses.length = 0;
    return out;
  }
}
