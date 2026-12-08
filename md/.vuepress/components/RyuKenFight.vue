<template>
  <div class="rkf" @contextmenu.prevent>
    <canvas ref="canvas" class="rkf-canvas"></canvas>

    <!-- 顶部 HUD -->
    <div class="hud" v-if="screen !== 'title'">
      <div class="hud-side left">
        <div class="hud-name"><b>{{ hud.p1Name }}</b><span>{{ hud.p1Tag }}</span></div>
        <div class="hp-bar">
          <i class="hp-ghost" :style="{ width: hud.p1 + '%' }"></i>
          <i class="hp-fill" :style="{ width: hud.p1 + '%' }"></i>
        </div>
        <div v-if="!hud.practice" class="pips"><i v-for="n in 2" :key="n" :class="{ on: hud.p1Wins >= n }"></i></div>
      </div>

      <div class="hud-center">
        <div class="timer" :class="{ danger: !hud.practice && hud.seconds <= 10 }">{{ hud.practice ? '∞' : hud.seconds }}</div>
        <div class="round-tag">{{ hud.practice ? 'TRAINING' : 'ROUND ' + hud.round }}</div>
      </div>

      <div class="hud-side right">
        <div class="hud-name"><b>{{ hud.practice ? '木人' : hud.p2Name }}</b><span>{{ hud.practice ? 'DUMMY' : hud.p2Tag }}</span></div>
        <div class="hp-bar">
          <i class="hp-ghost" :style="{ width: hud.p2 + '%' }"></i>
          <i class="hp-fill" :style="{ width: hud.p2 + '%' }"></i>
        </div>
        <div v-if="!hud.practice" class="pips"><i v-for="n in 2" :key="n" :class="{ on: hud.p2Wins >= n }"></i></div>
      </div>
    </div>

    <!-- 连击 -->
    <div v-if="hud.combo1 > 1" :key="'c1-' + hud.combo1" class="combo left">
      <b>{{ hud.combo1 }}</b><span>HITS</span>
    </div>
    <div v-if="hud.combo2 > 1" :key="'c2-' + hud.combo2" class="combo right">
      <b>{{ hud.combo2 }}</b><span>HITS</span>
    </div>

    <!-- 回合播报 -->
    <div v-if="hud.announce" :key="hud.announceKey" class="announce" :class="'is-' + hud.announceKind">
      <strong>{{ hud.announce }}</strong>
      <small v-if="hud.announceSub">{{ hud.announceSub }}</small>
    </div>

    <!-- 触屏操作 -->
    <template v-if="screen === 'playing' && !paused">
      <div
        ref="stick"
        class="stick"
        @pointerdown.prevent="stickDown"
        @pointermove.prevent="stickMove"
        @pointerup.prevent="stickUp"
        @pointercancel.prevent="stickUp"
      >
        <div class="stick-base"></div>
        <i class="stick-knob" :style="knobStyle"></i>
      </div>

      <div class="pad">
        <button type="button" class="abtn punch" @pointerdown.prevent="btnDown('lp', $event)" @pointerup.prevent="btnUp('lp', $event)" @pointercancel.prevent="btnUp('lp', $event)">轻拳</button>
        <button type="button" class="abtn punch medium" @pointerdown.prevent="btnDown('mp', $event)" @pointerup.prevent="btnUp('mp', $event)" @pointercancel.prevent="btnUp('mp', $event)">中拳</button>
        <button type="button" class="abtn punch heavy" @pointerdown.prevent="btnDown('hp', $event)" @pointerup.prevent="btnUp('hp', $event)" @pointercancel.prevent="btnUp('hp', $event)">重拳</button>
        <button type="button" class="abtn kick" @pointerdown.prevent="btnDown('lk', $event)" @pointerup.prevent="btnUp('lk', $event)" @pointercancel.prevent="btnUp('lk', $event)">轻脚</button>
        <button type="button" class="abtn kick medium" @pointerdown.prevent="btnDown('mk', $event)" @pointerup.prevent="btnUp('mk', $event)" @pointercancel.prevent="btnUp('mk', $event)">中脚</button>
        <button type="button" class="abtn kick heavy" @pointerdown.prevent="btnDown('hk', $event)" @pointerup.prevent="btnUp('hk', $event)" @pointercancel.prevent="btnUp('hk', $event)">重脚</button>
      </div>

      <div v-if="isPortrait" class="rotate-tip">横屏体验更佳</div>
    </template>

    <!-- 角落按钮 -->
    <button class="corner back" type="button" aria-label="退出" title="退出" @click="exit">✕</button>
    <button v-if="screen === 'playing'" class="corner pause-btn" type="button" aria-label="暂停" title="暂停" @click="togglePause">{{ paused ? '▶' : '❚❚' }}</button>
    <button
      v-if="screen === 'playing' && hud.practice"
      class="box-toggle"
      :class="{ on: showBoxes }"
      type="button"
      :aria-pressed="showBoxes"
      @click="showBoxes = !showBoxes"
    >{{ showBoxes ? '判定框 ON' : '判定框' }}</button>

    <!-- 标题 -->
    <div class="overlay title" v-if="screen === 'title'">
      <div class="panel">
        <p class="eyebrow">MOBILE 2D FIGHTING · 立回</p>
        <h1 class="logo">立回<em>{{ p1Def.name }} <i>VS</i> {{ p2Def.name }}</em></h1>
        <p class="lead">黄昏天台上的立回对决。拉开距离，抓住破绽，三局两胜。</p>

        <div class="char-pick">
          <div class="char-row">
            <span class="char-label">你</span>
            <button
              v-for="c in fighters"
              :key="'p1-' + c.id"
              type="button"
              class="char-cell"
              :class="{ on: p1Char === c.id }"
              @click="pickChar('p1', c.id)"
            >{{ c.cn }}<em>{{ c.name }}</em></button>
          </div>
          <div class="char-row">
            <span class="char-label">对手</span>
            <button
              v-for="c in fighters"
              :key="'p2-' + c.id"
              type="button"
              class="char-cell"
              :class="{ on: p2Char === c.id }"
              @click="pickChar('p2', c.id)"
            >{{ c.cn }}<em>{{ c.name }}</em></button>
          </div>
        </div>

        <div class="menu-grid">
          <button
            v-for="(d, i) in difficulties"
            :key="d.name"
            type="button"
            class="menu-cell"
            :class="{ on: difficulty === i + 1 }"
            @click="difficulty = i + 1"
          >{{ d.name }}</button>
          <button type="button" class="menu-cell start" @click="startGame">开始对战</button>
          <button type="button" class="menu-cell practice" @click="startPractice">练习木人 · 自由测试招式</button>
        </div>

        <div class="move-list">
          <span><b>波动拳</b><em>↓↘→ + 拳</em></span>
          <span><b>升龙拳</b><em>→↓↘ + 拳</em></span>
          <span><b>旋风腿</b><em>↓↙← + 脚</em></span>
          <span><b>扫堂腿</b><em>蹲 + 重脚</em></span>
        </div>
        <p class="fine">
          按住「后」方向防御 · 双击前/后冲刺 · 下段需蹲防<br />
          桌面键盘：WASD / 方向键移动，J K L 拳，U I O 脚
        </p>
      </div>
    </div>

    <!-- 结算 -->
    <div class="overlay result" v-if="screen === 'over'">
      <div class="panel result-panel">
        <p class="eyebrow">MATCH OVER</p>
        <h2 class="verdict" :class="hud.matchWinner">{{ resultTitle }}</h2>
        <p class="score"><b>{{ hud.p1Name }}</b>{{ hud.p1Wins }}<i>:</i>{{ hud.p2Wins }}<b>{{ hud.p2Name }}</b></p>
        <div class="actions">
          <button type="button" class="cta" @click="rematch">再战</button>
          <button type="button" class="ghost" @click="backToTitle">回到标题</button>
        </div>
      </div>
    </div>

    <!-- 暂停 -->
    <div class="overlay pause" v-if="paused && screen === 'playing'">
      <div class="panel pause-panel">
        <p class="eyebrow">PAUSED</p>
        <h2 class="verdict small">暂停</h2>
        <div class="actions">
          <button type="button" class="cta" @click="togglePause">继续</button>
          <button type="button" class="ghost" @click="backToTitle">退出对战</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { Game } from "./RyuKenFight/engine.js";
import { Renderer } from "./RyuKenFight/render.js";
import { FightInput } from "./RyuKenFight/input.js";
import { DIFFICULTY, STEP } from "./RyuKenFight/data.js";
import { FIGHTERS } from "./RyuKenFight/characters/index.js";

const initialHud = () => ({
  phase: "title",
  practice: false,
  round: 1,
  seconds: 60,
  p1: 100,
  p2: 100,
  p1Name: FIGHTERS.ryu.cn,
  p1Tag: FIGHTERS.ryu.name,
  p2Name: FIGHTERS.ken.cn,
  p2Tag: FIGHTERS.ken.name,
  p1Wins: 0,
  p2Wins: 0,
  combo1: 0,
  combo2: 0,
  announce: "",
  announceSub: "",
  announceKind: "",
  announceKey: 0,
  matchWinner: null,
  difficulty: "",
});

export default {
  name: "RyuKenFight",

  data() {
    return {
      screen: "title",
      paused: false,
      difficulty: 2,
      p1Char: "ryu",
      p2Char: "ken",
      fighters: Object.values(FIGHTERS),
      showBoxes: false,
      hud: initialHud(),
      knob: { x: 0, y: 0 },
      isPortrait: false,
    };
  },

  computed: {
    difficulties() {
      return DIFFICULTY.slice(1);
    },
    p1Def() {
      return FIGHTERS[this.p1Char] || FIGHTERS.ryu;
    },
    p2Def() {
      return FIGHTERS[this.p2Char] || FIGHTERS.ken;
    },
    knobStyle() {
      return {
        transform: `translate(calc(-50% + ${this.knob.x}px), calc(-50% + ${this.knob.y}px))`,
      };
    },
    resultTitle() {
      if (this.hud.matchWinner === "p1") return "YOU WIN";
      if (this.hud.matchWinner === "p2") return "YOU LOSE";
      return "DRAW";
    },
  },

  created() {
    // 非响应式内部状态
    this.game = null;
    this.input = null;
    this.renderer = null;
    this.raf = 0;
    this.lastTs = 0;
    this.acc = 0;
    this.frame = 0;
    this.stickPointer = null;
    this.buttonPointers = {};

    this.loop = this.loop.bind(this);
    this.onResize = this.onResize.bind(this);
    this.onKey = this.onKey.bind(this);
    this.onVisibility = this.onVisibility.bind(this);
  },

  mounted() {
    this.game = new Game();
    this.input = new FightInput();
    this.input.attach();
    this.renderer = new Renderer(this.$refs.canvas);

    this.prevBodyOverflow = document.body.style.overflow;
    this.prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    this.onResize();
    window.addEventListener("resize", this.onResize);
    window.addEventListener("keydown", this.onKey);
    document.addEventListener("visibilitychange", this.onVisibility);

    this.raf = requestAnimationFrame(this.loop);
  },

  beforeUnmount() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("keydown", this.onKey);
    document.removeEventListener("visibilitychange", this.onVisibility);
    if (typeof document !== "undefined") {
      document.body.style.overflow = this.prevBodyOverflow || "";
      document.documentElement.style.overflow = this.prevHtmlOverflow || "";
    }
    if (this.input) this.input.detach();
  },

  methods: {
    loop(ts) {
      this.raf = requestAnimationFrame(this.loop);
      if (!this.lastTs) this.lastTs = ts;
      let dt = ts - this.lastTs;
      this.lastTs = ts;
      if (dt < 0) dt = 0;
      if (dt > 100) dt = 100;

      if (this.game && !this.paused) {
        this.acc += dt;
        let guard = 0;
        while (this.acc >= STEP && guard < 5) {
          this.game.update(this.screen === "playing" ? this.input : null);
          this.acc -= STEP;
          guard++;
        }
        if (guard >= 5) this.acc = 0;
      } else {
        this.acc = 0;
      }

      if (this.renderer && this.game) this.renderer.draw(this.game, this.showBoxes);

      this.frame++;
      if (this.frame % 2 === 0) this.sync();
    },

    sync() {
      if (!this.game) return;
      const h = this.game.hud();
      this.hud = h;
      if (this.screen === "playing" && h.phase === "matchover") {
        this.screen = "over";
        this.paused = false;
        this.input.setEnabled(false);
      }
    },

    onResize() {
      if (!this.renderer) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.renderer.resize(w, h, Math.min(window.devicePixelRatio || 1, 2));
      this.isPortrait = h > w;
    },

    onKey(e) {
      if (e.code === "Escape" && this.screen === "playing") {
        e.preventDefault();
        this.togglePause();
        return;
      }
      if (this.screen === "title" && (e.code === "Enter" || e.code === "Space")) {
        e.preventDefault();
        this.startGame();
      }
    },

    onVisibility() {
      if (document.hidden && this.screen === "playing" && !this.paused) {
        this.togglePause();
      }
    },

    pickChar(side, id) {
      if (side === "p1") this.p1Char = id;
      else this.p2Char = id;
      // 标题界面背景也即时换成新角色
      if (this.game && this.screen === "title") {
        this.game.setFighters(this.p1Char, this.p2Char);
        this.sync();
      }
    },

    startGame() {
      if (!this.game) return;
      this.game.setFighters(this.p1Char, this.p2Char);
      this.game.startMatch(this.difficulty);
      this.enterPlay();
    },

    startPractice() {
      if (!this.game) return;
      this.game.setFighters(this.p1Char, this.p2Char);
      this.game.startPractice();
      this.enterPlay();
    },

    enterPlay() {
      this.screen = "playing";
      this.paused = false;
      this.acc = 0;
      this.lastTs = 0;
      this.stickPointer = null;
      this.buttonPointers = {};
      this.knob = { x: 0, y: 0 };
      this.input.clear();
      this.input.setEnabled(true);
      this.sync();
    },

    rematch() {
      this.startGame();
    },

    backToTitle() {
      if (!this.game) return;
      this.game.toTitle();
      this.screen = "title";
      this.paused = false;
      this.input.setEnabled(false);
      this.stickPointer = null;
      this.buttonPointers = {};
      this.knob = { x: 0, y: 0 };
      this.sync();
    },

    togglePause() {
      if (this.screen !== "playing") return;
      this.paused = !this.paused;
      this.input.setEnabled(!this.paused);
      this.stickPointer = null;
      this.buttonPointers = {};
      this.knob = { x: 0, y: 0 };
      if (!this.paused) {
        this.input.clear();
        this.lastTs = 0;
        this.acc = 0;
      }
    },

    exit() {
      if (this.input) this.input.setEnabled(false);
      try {
        if (this.$router) {
          this.$router.back();
          return;
        }
      } catch (e) {
        // ignore
      }
      if (typeof window !== "undefined") window.location.href = "/";
    },

    // ————— 摇杆 —————
    stickDown(e) {
      if (this.stickPointer !== null) return;
      this.stickPointer = e.pointerId;
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      this.moveStick(e);
    },

    stickMove(e) {
      if (e.pointerId !== this.stickPointer) return;
      this.moveStick(e);
    },

    moveStick(e) {
      const el = this.$refs.stick;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const R = rect.width * 0.34;
      let dx = (e.clientX - cx) / R;
      let dy = (e.clientY - cy) / R;
      const mag = Math.hypot(dx, dy);
      if (mag > 1) {
        dx /= mag;
        dy /= mag;
      }
      this.knob = { x: dx * R, y: dy * R };
      const dead = 0.2;
      this.input.setStick(
        Math.abs(dx) < dead ? 0 : dx,
        Math.abs(dy) < dead ? 0 : dy
      );
    },

    stickUp(e) {
      if (e.pointerId !== this.stickPointer) return;
      this.stickPointer = null;
      this.knob = { x: 0, y: 0 };
      if (this.input) this.input.setStick(0, 0);
    },

    // ————— 攻击键 —————
    btnDown(id, e) {
      if (this.screen !== "playing" || this.paused) return;
      this.buttonPointers[id] = e.pointerId;
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      if (this.input) this.input.pressButton(id);
    },

    btnUp(id, e) {
      if (this.buttonPointers[id] !== e.pointerId) return;
      this.buttonPointers[id] = null;
    },
  },
};
</script>

<style scoped>
.rkf {
  position: fixed;
  inset: 0;
  z-index: 9999;
  overflow: hidden;
  background: #05040a;
  color: #fff;
  font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, -apple-system, sans-serif;
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
  touch-action: none;
}

.rkf-canvas {
  position: absolute;
  inset: 0;
  display: block;
}

/* ————— HUD ————— */
.hud {
  position: absolute;
  top: calc(46px + env(safe-area-inset-top));
  left: 0;
  right: 0;
  z-index: 5;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  gap: clamp(10px, 2.4vw, 34px);
  padding: 0 clamp(10px, 3vw, 34px);
  pointer-events: none;
}

.hud-side {
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.hud-side.right {
  align-items: flex-end;
  text-align: right;
}

.hud-name {
  display: flex;
  align-items: baseline;
  gap: 6px;
  font-size: clamp(10px, 1.8vmin, 14px);
  letter-spacing: 0.18em;
  color: #f6e6c8;
  text-shadow: 0 2px 8px #000;
}

.hud-name b {
  font-size: clamp(12px, 2.4vmin, 18px);
}

.hud-name span {
  opacity: 0.6;
}

.hud-side.right .hud-name {
  flex-direction: row-reverse;
}

.hp-bar {
  position: relative;
  width: 100%;
  height: clamp(10px, 2.1vmin, 18px);
  border-radius: 4px;
  border: 1px solid rgba(255, 214, 150, 0.35);
  background: rgba(10, 8, 14, 0.72);
  overflow: hidden;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.5);
}

.hp-bar i {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  display: block;
}

.hud-side.right .hp-bar i {
  left: auto;
  right: 0;
}

.hp-ghost {
  background: linear-gradient(90deg, #ff5c4d, #b3221c);
  transition: width 0.45s ease 0.15s;
}

.hp-fill {
  background: linear-gradient(180deg, #ffe89a, #ffc63d 45%, #ff9a25);
  box-shadow: inset 0 -3px 6px rgba(140, 60, 0, 0.45);
  transition: width 0.08s linear;
}

.pips {
  display: flex;
  gap: 6px;
}

.hud-side.right .pips {
  justify-content: flex-end;
}

.pips i {
  width: clamp(8px, 1.6vmin, 12px);
  height: clamp(8px, 1.6vmin, 12px);
  border-radius: 50%;
  border: 1px solid rgba(255, 220, 160, 0.5);
  background: rgba(0, 0, 0, 0.4);
}

.pips i.on {
  background: radial-gradient(circle, #ffe9a8, #ff9c30);
  box-shadow: 0 0 10px rgba(255, 180, 70, 0.8);
}

.hud-center {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}

.timer {
  font-family: Impact, "Arial Black", sans-serif;
  font-size: clamp(26px, 6vmin, 54px);
  line-height: 0.9;
  color: #fff4d2;
  text-shadow: 0 0 18px rgba(255, 140, 60, 0.65), 0 3px 0 #6b2a12;
}

.timer.danger {
  color: #ff6a5a;
  animation: rkf-pulse 0.6s infinite;
}

.round-tag {
  font-size: clamp(8px, 1.5vmin, 11px);
  letter-spacing: 0.25em;
  opacity: 0.7;
}

@keyframes rkf-pulse {
  50% { transform: scale(1.12); }
}

/* ————— 连击 ————— */
.combo {
  position: absolute;
  top: calc(118px + env(safe-area-inset-top));
  z-index: 5;
  display: flex;
  align-items: baseline;
  gap: 6px;
  pointer-events: none;
  animation: rkf-pop 0.16s ease-out;
}

.combo.left { left: clamp(18px, 4vw, 52px); }
.combo.right { right: clamp(18px, 4vw, 52px); }

.combo b {
  font-family: Impact, "Arial Black", sans-serif;
  font-size: clamp(26px, 5vmin, 44px);
  color: #ffd257;
  text-shadow: 0 0 14px rgba(255, 150, 40, 0.8), 0 3px 0 #74230d;
}

.combo span {
  font-size: clamp(9px, 1.6vmin, 12px);
  letter-spacing: 0.2em;
  color: #ffb27a;
}

@keyframes rkf-pop {
  from { transform: scale(1.5); opacity: 0.2; }
  to { transform: scale(1); opacity: 1; }
}

/* ————— 播报 ————— */
.announce {
  position: absolute;
  inset: 0;
  z-index: 8;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  pointer-events: none;
}

.announce strong {
  font-family: Impact, "Arial Black", sans-serif;
  font-size: clamp(44px, 11vmin, 120px);
  letter-spacing: 0.04em;
  color: #fff3d0;
  -webkit-text-stroke: clamp(1px, 0.35vmin, 3px) #7a2a0e;
  text-shadow: 0 0 30px rgba(255, 120, 40, 0.85), 0 8px 0 rgba(90, 24, 0, 0.6);
  animation: rkf-ann 0.32s cubic-bezier(0.2, 1.6, 0.4, 1) both;
}

.announce small {
  margin-top: 6px;
  color: #ffcf9a;
  font-size: clamp(12px, 2.4vmin, 20px);
  letter-spacing: 0.3em;
  text-shadow: 0 2px 10px #000;
}

.announce.is-ko strong {
  color: #ffcfc0;
  -webkit-text-stroke-color: #8e1408;
}

.announce.is-fight strong {
  color: #ffe08a;
}

@keyframes rkf-ann {
  from { transform: scale(1.6); opacity: 0; }
  to { transform: scale(1); opacity: 1; }
}

/* ————— 角落按钮 ————— */
.corner {
  position: absolute;
  z-index: 30;
  display: grid;
  place-items: center;
  width: clamp(30px, 6vmin, 42px);
  height: clamp(30px, 6vmin, 42px);
  padding: 0;
  border-radius: 50%;
  border: 1px solid rgba(255, 220, 170, 0.28);
  background: rgba(12, 8, 16, 0.5);
  color: #ffe7c2;
  font-size: clamp(12px, 2.4vmin, 16px);
  cursor: pointer;
  backdrop-filter: blur(4px);
}

.corner.back {
  top: calc(8px + env(safe-area-inset-top));
  left: calc(8px + env(safe-area-inset-left));
}

.corner.pause-btn {
  top: calc(8px + env(safe-area-inset-top));
  right: calc(8px + env(safe-area-inset-right));
}

.box-toggle {
  position: absolute;
  top: calc(8px + env(safe-area-inset-top));
  right: calc(62px + env(safe-area-inset-right));
  z-index: 30;
  height: clamp(30px, 6vmin, 42px);
  padding: 0 clamp(10px, 2vmin, 14px);
  border-radius: 999px;
  border: 1px solid rgba(120, 220, 255, 0.35);
  background: rgba(12, 8, 16, 0.55);
  color: #bfe8ff;
  font-size: clamp(10px, 1.8vmin, 13px);
  letter-spacing: 0.08em;
  cursor: pointer;
  backdrop-filter: blur(4px);
}

.box-toggle.on {
  border-color: rgba(255, 120, 100, 0.7);
  background: rgba(255, 90, 70, 0.22);
  color: #ffd6cc;
}

/* ————— 摇杆 / 按键 ————— */
.stick {
  position: absolute;
  left: calc(14px + env(safe-area-inset-left));
  bottom: calc(16px + env(safe-area-inset-bottom));
  z-index: 10;
  width: clamp(118px, 30vmin, 172px);
  height: clamp(118px, 30vmin, 172px);
  touch-action: none;
}

.stick-base {
  position: absolute;
  inset: 9%;
  border-radius: 50%;
  border: 1px solid rgba(255, 220, 170, 0.3);
  background: radial-gradient(circle at 50% 38%, rgba(255, 255, 255, 0.12), rgba(10, 8, 14, 0.4));
  box-shadow: inset 0 0 26px rgba(0, 0, 0, 0.6), 0 8px 24px rgba(0, 0, 0, 0.4);
  backdrop-filter: blur(3px);
}

.stick-knob {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 42%;
  height: 42%;
  border-radius: 50%;
  background: radial-gradient(circle at 38% 32%, #ffefc9, #ffb64f 55%, #c46a1f);
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.5), 0 0 18px rgba(255, 170, 70, 0.35);
  will-change: transform;
}

.pad {
  position: absolute;
  right: calc(14px + env(safe-area-inset-right));
  bottom: calc(16px + env(safe-area-inset-bottom));
  z-index: 10;
  display: grid;
  grid-template-columns: repeat(3, auto);
  gap: 10px;
}

.abtn {
  width: clamp(58px, 13vmin, 76px);
  height: clamp(58px, 13vmin, 76px);
  padding: 0;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.24);
  background: rgba(15, 11, 18, 0.7);
  color: #f6ebdb;
  font-size: clamp(11px, 1.9vmin, 14px);
  font-weight: 600;
  letter-spacing: 0.04em;
  display: flex;
  align-items: center;
  justify-content: center;
  touch-action: none;
  cursor: pointer;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
  backdrop-filter: blur(4px);
  transition: background 0.08s ease, border-color 0.08s ease;
}

.abtn:active {
  background: rgba(255, 175, 90, 0.24);
}

.abtn.punch { border-color: rgba(255, 140, 100, 0.6); }
.abtn.kick { border-color: rgba(110, 190, 255, 0.55); }

.abtn.medium {
  color: #fff0da;
  background: rgba(20, 13, 17, 0.76);
}

.abtn.heavy {
  color: #ffe9cd;
  background: rgba(24, 15, 16, 0.8);
}

.rotate-tip {
  position: absolute;
  top: calc(96px + env(safe-area-inset-top));
  left: 50%;
  z-index: 6;
  transform: translateX(-50%);
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.35);
  color: rgba(255, 225, 190, 0.6);
  font-size: 10px;
  letter-spacing: 0.14em;
  pointer-events: none;
}

/* ————— 面板 ————— */
.overlay {
  position: absolute;
  inset: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 22px;
  background: radial-gradient(ellipse at 50% 38%, rgba(20, 10, 20, 0.35), rgba(4, 3, 8, 0.84) 74%);
  backdrop-filter: blur(2px);
}

.panel {
  box-sizing: border-box;
  width: min(580px, 94vw);
  max-height: 92dvh;
  overflow: auto;
  overscroll-behavior: contain;
  padding: clamp(18px, 3.4vmin, 34px);
  border-radius: 22px;
  border: 1px solid rgba(255, 214, 150, 0.22);
  background: linear-gradient(160deg, rgba(40, 21, 31, 0.86), rgba(10, 7, 14, 0.92));
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  text-align: center;
  scrollbar-width: thin;
}

.eyebrow {
  margin: 0 0 8px;
  font-size: clamp(9px, 1.6vmin, 12px);
  letter-spacing: 0.34em;
  color: rgba(255, 200, 140, 0.7);
}

.logo {
  margin: 0;
  font-family: Impact, "Arial Black", "PingFang SC", sans-serif;
  font-size: clamp(46px, 12vmin, 92px);
  line-height: 1;
  letter-spacing: 0.06em;
  color: #ffeccb;
  text-shadow: 0 0 28px rgba(255, 120, 40, 0.55), 0 6px 0 rgba(90, 24, 0, 0.55);
}

.logo em {
  display: block;
  margin-top: 10px;
  font-style: normal;
  font-size: clamp(12px, 2.3vmin, 18px);
  letter-spacing: 0.42em;
  color: #ffbe7d;
  text-shadow: none;
}

.logo em i {
  font-style: normal;
  color: #ff6a4a;
  margin: 0 4px;
}

.lead {
  margin: 10px 0 0;
  font-size: clamp(11px, 2vmin, 14px);
  line-height: 1.7;
  color: rgba(255, 226, 195, 0.72);
}

.char-pick {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 14px 0 0;
}

.char-row {
  display: flex;
  align-items: stretch;
  gap: 6px;
}

.char-label {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  width: 2.6em;
  padding: 0 4px;
  font-size: clamp(10px, 1.8vmin, 13px);
  letter-spacing: 0.1em;
  color: rgba(255, 214, 160, 0.75);
}

.char-cell {
  flex: 1 1 0;
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 6px;
  min-height: 36px;
  padding: 7px 8px;
  border-radius: 8px;
  border: 1px solid rgba(255, 214, 150, 0.28);
  background: rgba(255, 255, 255, 0.04);
  color: #f0d6b0;
  font-size: clamp(12px, 2vmin, 14px);
  cursor: pointer;
  transition: background 0.08s ease, border-color 0.08s ease;
}

.char-cell em {
  font-style: normal;
  font-size: 0.8em;
  letter-spacing: 0.08em;
  opacity: 0.55;
}

.char-cell:hover {
  background: rgba(255, 255, 255, 0.08);
}

.char-cell.on {
  border-color: #ffd98f;
  background: rgba(255, 159, 44, 0.22);
  color: #ffe3b8;
  font-weight: 700;
}

.menu-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
  margin: 16px 0 0;
}

.menu-cell {
  min-height: 40px;
  padding: 9px 6px;
  border-radius: 2px;
  border: 1px solid rgba(255, 214, 150, 0.28);
  background: rgba(255, 255, 255, 0.04);
  color: #f0d6b0;
  font-size: clamp(12px, 2vmin, 14px);
  letter-spacing: 0.06em;
  cursor: pointer;
  transition: background 0.08s ease, border-color 0.08s ease;
}

.menu-cell:hover {
  background: rgba(255, 255, 255, 0.08);
}

.menu-cell.on {
  border-color: #ffd98f;
  background: rgba(255, 159, 44, 0.22);
  color: #ffe3b8;
  font-weight: 700;
}

.menu-cell.start {
  grid-column: 1 / -1;
  border-color: #ffb057;
  background: #ff9f2c;
  color: #3d1404;
  font-weight: 800;
  font-size: clamp(14px, 2.4vmin, 17px);
  letter-spacing: 0.14em;
}

.menu-cell.start:hover { background: #ffab45; }
.menu-cell.start:active { background: #f08a17; }

.menu-cell.practice {
  grid-column: 1 / -1;
  border-color: rgba(140, 200, 255, 0.35);
  background: rgba(90, 150, 220, 0.12);
  color: #cfe6ff;
  font-size: clamp(12px, 2.1vmin, 14px);
  letter-spacing: 0.08em;
}

.menu-cell.practice:hover { background: rgba(110, 170, 240, 0.2); }
.menu-cell.practice:active { background: rgba(130, 190, 255, 0.28); }

.cta {
  padding: clamp(11px, 2.2vmin, 15px) clamp(34px, 7vmin, 58px);
  border: none;
  border-radius: 999px;
  background: linear-gradient(180deg, #ffe08a, #ff9f2c 60%, #e7601f);
  color: #3d1404;
  font-weight: 800;
  font-size: clamp(15px, 2.6vmin, 19px);
  letter-spacing: 0.12em;
  cursor: pointer;
  box-shadow: 0 12px 30px rgba(255, 120, 30, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.6);
  transition: transform 0.12s ease;
}

.cta:hover { transform: translateY(-1px); }
.cta:active { transform: translateY(1px) scale(0.99); }

.move-list {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px 12px;
  margin-top: 16px;
  text-align: left;
}

.move-list span {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.035);
  font-size: clamp(10px, 1.8vmin, 13px);
  color: #e8d0ab;
}

.move-list b { color: #ffd591; font-weight: 600; }

.move-list em {
  font-style: normal;
  opacity: 0.8;
  font-family: ui-monospace, Menlo, monospace;
  white-space: nowrap;
}

.fine {
  margin: 14px 0 0;
  font-size: clamp(9px, 1.6vmin, 12px);
  line-height: 1.8;
  color: rgba(255, 228, 190, 0.55);
}

.verdict {
  margin: 6px 0 4px;
  padding: 0;
  border: 0;
  font-family: Impact, "Arial Black", sans-serif;
  font-size: clamp(40px, 9vmin, 76px);
  font-weight: 900;
  letter-spacing: 0.05em;
}

.verdict.p1 {
  color: #ffe08a;
  text-shadow: 0 0 28px rgba(255, 170, 60, 0.6), 0 6px 0 rgba(90, 24, 0, 0.55);
}

.verdict.p2 {
  color: #ff9a8a;
  text-shadow: 0 0 28px rgba(255, 70, 40, 0.55), 0 6px 0 rgba(70, 10, 0, 0.6);
}

.verdict.small {
  font-size: clamp(30px, 6vmin, 48px);
  color: #ffe0ae;
}

.score {
  margin: 14px 0 20px;
  font-size: clamp(18px, 3.4vmin, 26px);
  letter-spacing: 0.1em;
  color: #f2ddc0;
}

.score b {
  margin: 0 8px;
  color: #ffd18f;
  font-weight: 600;
}

.score i {
  font-style: normal;
  margin: 0 10px;
  opacity: 0.5;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
}

.ghost {
  padding: 11px 24px;
  border-radius: 999px;
  border: 1px solid rgba(255, 220, 170, 0.35);
  background: rgba(255, 255, 255, 0.04);
  color: #ffe6c4;
  font-size: clamp(12px, 2vmin, 15px);
  cursor: pointer;
}

.pause-panel {
  width: min(400px, 88vw);
}

@media (max-height: 520px) {
  .panel { padding: 16px 20px; }
  .logo { font-size: clamp(40px, 10vmin, 62px); }
  .lead { display: none; }
  .move-list { margin-top: 10px; }
  .fine { margin-top: 8px; }
  .menu-grid { margin: 10px 0 0; }
  .hud { top: calc(40px + env(safe-area-inset-top)); }
  .combo { top: calc(102px + env(safe-area-inset-top)); }
}

@media (max-height: 380px) {
  .panel { padding: 12px 14px; }
  .eyebrow { display: none; }
  .logo { font-size: 40px; }
  .logo em { margin-top: 4px; font-size: 11px; }
  .menu-grid { margin: 8px 0 0; }
  .menu-cell { min-height: 32px; padding: 6px 4px; }
  .menu-cell.start { font-size: 14px; }
  .cta { padding: 9px 34px; font-size: 15px; }
  .move-list { grid-template-columns: repeat(4, 1fr); gap: 4px; margin-top: 8px; }
  .move-list span { flex-direction: column; gap: 2px; padding: 4px 6px; font-size: 10px; }
  .move-list em { white-space: normal; }
  .fine { margin-top: 8px; font-size: 9px; line-height: 1.6; }
}
</style>
