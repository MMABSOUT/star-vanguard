// Star Vanguard — Core 1981-style CRT vertical arcade space shooter engine.

import {
  GAME_WIDTH,
  GAME_HEIGHT,
  FIXED_DT,
  MAX_FRAME_DT,
  PALETTE,
  STATES,
  POWERUP_TYPES,
  PLAYER_CONFIG,
  POWERUP_CONFIG,
  COMBO_CONFIG,
  ENEMY_TYPES,
  ENEMY_CONFIGS,
  BOSS_CONFIG,
  FORMATION_LAYOUT,
  getWaveConfig,
} from './constants.js';
import { createSpriteBank, drawSprite } from './sprites.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function roundTenth(v, keepPositive = false) {
  if (v <= 0) return 0;
  const r = Math.round(v * 10) / 10;
  return keepPositive && r === 0 ? 0.1 : r;
}

function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return (
    Math.abs(ax - bx) * 2 < aw + bw &&
    Math.abs(ay - by) * 2 < ah + bh
  );
}

function cubicBezier(p0, p1, p2, p3, t) {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return (
    mt2 * mt * p0 +
    3 * mt2 * t * p1 +
    3 * mt * t2 * p2 +
    t2 * t * p3
  );
}

function isEditableTarget(el) {
  if (!el || !el.tagName) return false;
  const tag = el.tagName.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

export class StarVanguardGame {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    if (this.canvas) {
      this.canvas.width = GAME_WIDTH;
      this.canvas.height = GAME_HEIGHT;
    }
    if (this.ctx) {
      this.ctx.imageSmoothingEnabled = false;
    }

    const {
      audio = null,
      onStateChange = null,
      onHudUpdate = null,
      initialHighScore = 0,
    } = options;

    this.audio = audio;
    this.onStateChange = typeof onStateChange === 'function' ? onStateChange : null;
    this.onHudUpdate = typeof onHudUpdate === 'function' ? onHudUpdate : null;

    this.sprites = createSpriteBank();

    // State & loop
    this.state = STATES.TITLE;
    this.rafId = null;
    this.running = false;
    this.lastFrameTime = 0;
    this.accumulator = 0;
    this.elapsed = 0;
    this.animFrame = 0;
    this.animTimer = 0;

    // Input state
    this.keys = {
      left: false,
      right: false,
      fire: false,
    };
    this.touch = {
      left: false,
      right: false,
      fire: false,
    };
    this._heldCodes = new Set();

    // Game progression & scoring
    this.score = 0;
    this.highScore = Math.max(0, Math.floor(Number(initialHighScore) || 0));
    this.lives = PLAYER_CONFIG.startingLives;
    this.wave = 1;
    this.waveConfig = getWaveConfig(1);
    this.claimedExtraLives = new Set();

    // Combo
    this.combo = 1;
    this.comboStreak = 0;
    this.comboTimer = 0;

    // Player & power-ups
    this.player = this._createPlayer();
    this.shieldActive = false;
    this.rapidTimer = 0;
    this.spreadTimer = 0;

    // Entities
    this.enemies = [];
    this.boss = null;
    this.playerBullets = [];
    this.enemyBullets = [];
    this.powerups = [];
    this.particles = [];
    this.popups = [];
    this.stars = this._createStarfield();

    // Formation & pacing
    this.formationOffsetX = 0;
    this.formationOffsetY = 0;
    this.formationDir = 1;
    this.formationWidth = 0;
    this.formationAmplitude = 40;
    this.wavePhase = 'ATTRACT'; // ATTRACT | INTRO | FIGHTING | BOSS_WARNING | CLEAR | GAME_OVER_BEAT
    this.wavePhaseTimer = 0;
    this.enemyFireTimer = 1.2;
    this.diveTimer = 2.6;
    this.currentTempo = 104;
    this.starWarp = 1;

    // Juice / FX
    this.hitstopTimer = 0;
    this.shakeTimer = 0;
    this.shakeStrength = 0;
    this.screenFlashTimer = 0;
    this.screenFlashColor = PALETTE.white;

    // Attract-mode demo AI
    this.demoTargetX = GAME_WIDTH / 2;
    this.demoRetargetTimer = 0;
    this.demoFireTimer = 0.6;

    // HUD diff cache
    this._lastHudJson = '';

    // Bound listeners
    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onKeyUp = this._handleKeyUp.bind(this);
    this._onWindowBlur = this._handleWindowBlur.bind(this);
    this._loop = this._tickLoop.bind(this);
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  start() {
    if (this.running) return;
    this.running = true;

    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this._onKeyDown, { passive: false });
      window.addEventListener('keyup', this._onKeyUp);
      window.addEventListener('blur', this._onWindowBlur);
    }

    this._setupAttractMode();
    this._emitState(STATES.TITLE);
    this._emitHud(true);

    this.lastFrameTime = performance.now();
    this.accumulator = 0;
    this.rafId = requestAnimationFrame(this._loop);
  }

  destroy() {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this._onKeyDown);
      window.removeEventListener('keyup', this._onKeyUp);
      window.removeEventListener('blur', this._onWindowBlur);
    }
    this.audio?.stopBeat?.();
  }

  startNewGame() {
    this.audio?.unlock?.();
    this.audio?.playMenuTick?.();

    this.score = 0;
    this.lives = PLAYER_CONFIG.startingLives;
    this.wave = 1;
    this.claimedExtraLives.clear();

    this.combo = 1;
    this.comboStreak = 0;
    this.comboTimer = 0;

    this.shieldActive = false;
    this.rapidTimer = 0;
    this.spreadTimer = 0;

    this.player = this._createPlayer();
    this.player.invulnTimer = 1.2;

    this.playerBullets = [];
    this.enemyBullets = [];
    this.powerups = [];
    this.particles = [];
    this.popups = [];
    this.boss = null;
    this.enemies = [];

    this.hitstopTimer = 0;
    this.shakeTimer = 0;
    this.shakeStrength = 0;
    this.screenFlashTimer = 0;

    this.state = STATES.PLAYING;
    this._startWave(1);
    this._emitState(STATES.PLAYING);
    this._emitHud(false);
  }

  togglePause() {
    if (this.state === STATES.PLAYING) {
      this.state = STATES.PAUSED;
      this.audio?.stopBeat?.();
      this.audio?.playMenuTick?.();
      this._clearHeldInputs();
      this._emitState(STATES.PAUSED);
    } else if (this.state === STATES.PAUSED) {
      this.state = STATES.PLAYING;
      this.audio?.unlock?.();
      this.audio?.playMenuTick?.();
      if (this.wavePhase !== 'GAME_OVER_BEAT' && this.wavePhase !== 'BOSS_WARNING') {
        this.audio?.startBeat?.(this.currentTempo);
      }
      this.lastFrameTime = performance.now();
      this.accumulator = 0;
      this._emitState(STATES.PLAYING);
    }
  }

  returnToTitle() {
    this.audio?.stopBeat?.();
    this.audio?.playMenuTick?.();
    this._clearHeldInputs();
    this._setupAttractMode();
    this.state = STATES.TITLE;
    this._emitState(STATES.TITLE);
    this._emitHud(true);
  }

  setTouchInput({ left, right, fire } = {}) {
    if (typeof left === 'boolean') this.touch.left = left;
    if (typeof right === 'boolean') this.touch.right = right;
    if (typeof fire === 'boolean') {
      if (fire && !this.touch.fire && this.state === STATES.PLAYING) {
        this.audio?.unlock?.();
      }
      this.touch.fire = fire;
    }
  }

  getState() {
    return this.state;
  }

  setHighScore(n) {
    const clean = Math.max(0, Math.floor(Number(n) || 0));
    this.highScore = this.state === STATES.PLAYING ? Math.max(clean, this.score) : clean;
    this._emitHud(true);
  }

  // ---------------------------------------------------------------------------
  // Input handling
  // ---------------------------------------------------------------------------

  _handleKeyDown(e) {
    if (isEditableTarget(document.activeElement)) return;

    const code = e.code;
    const isArrowOrSpace =
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'Space';

    if (isArrowOrSpace) {
      e.preventDefault();
    }

    if (code === 'KeyP' || code === 'Escape') {
      if (!e.repeat && (this.state === STATES.PLAYING || this.state === STATES.PAUSED)) {
        e.preventDefault();
        this.togglePause();
      }
      return;
    }

    this._heldCodes.add(code);
    this._syncKeysFromCodes();

    if (this.state === STATES.PLAYING && this._isFireCode(code)) {
      this.audio?.unlock?.();
    }
  }

  _handleKeyUp(e) {
    this._heldCodes.delete(e.code);
    this._syncKeysFromCodes();
  }

  _handleWindowBlur() {
    this._clearHeldInputs();
  }

  _clearHeldInputs() {
    this._heldCodes.clear();
    this.keys.left = false;
    this.keys.right = false;
    this.keys.fire = false;
    this.touch.left = false;
    this.touch.right = false;
    this.touch.fire = false;
  }

  _isFireCode(code) {
    return (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'KeyW' ||
      code === 'KeyZ' ||
      code === 'Enter'
    );
  }

  _syncKeysFromCodes() {
    const h = this._heldCodes;
    this.keys.left = h.has('ArrowLeft') || h.has('KeyA');
    this.keys.right = h.has('ArrowRight') || h.has('KeyD');
    this.keys.fire =
      h.has('Space') ||
      h.has('ArrowUp') ||
      h.has('KeyW') ||
      h.has('KeyZ') ||
      h.has('Enter');
  }

  // ---------------------------------------------------------------------------
  // Loop & State Notifications
  // ---------------------------------------------------------------------------

  _tickLoop(now) {
    if (!this.running) return;

    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const frameDt = clamp(rawDt, 0, MAX_FRAME_DT);

    if (this.state !== STATES.PAUSED) {
      this.accumulator += frameDt;
      let steps = 0;
      while (this.accumulator >= FIXED_DT && steps < 5) {
        this._step(FIXED_DT);
        this.accumulator -= FIXED_DT;
        steps++;
      }
      if (steps >= 5) {
        this.accumulator = 0;
      }
    }

    this._render();
    this.rafId = requestAnimationFrame(this._loop);
  }

  _emitState(state, extra = {}) {
    if (!this.onStateChange) return;
    this.onStateChange(state, {
      score: this.score,
      wave: this.wave,
      highScore: this.highScore,
      ...extra,
    });
  }

  _emitHud(force = false) {
    if (!this.onHudUpdate) return;
    const bossHpRatio = this.boss && this.boss.alive
      ? roundTenth(this.boss.hp / this.boss.maxHp, true)
      : 0;

    const payload = {
      score: this.score,
      highScore: this.highScore,
      lives: this.lives,
      wave: this.wave,
      combo: this.combo,
      shieldActive: this.shieldActive,
      rapidTimer: roundTenth(this.rapidTimer, true),
      spreadTimer: roundTenth(this.spreadTimer, true),
      bossHpRatio,
    };

    const json = JSON.stringify(payload);
    if (!force && json === this._lastHudJson) return;
    this._lastHudJson = json;
    this.onHudUpdate(payload);
  }

  // ---------------------------------------------------------------------------
  // Setup helpers
  // ---------------------------------------------------------------------------

  _createPlayer() {
    return {
      x: GAME_WIDTH / 2,
      y: PLAYER_CONFIG.bottomY,
      vx: 0,
      alive: true,
      fireCooldown: 0,
      invulnTimer: 0,
      respawnTimer: 0,
      thrusterFrame: 0,
      thrusterTimer: 0,
      tilt: 0,
    };
  }

  _createStarfield() {
    const stars = [];
    const layers = [
      { count: 46, speed: 24, size: 1, colors: [PALETTE.slateDim, PALETTE.slate, PALETTE.creamDim], alphaMin: 0.25, alphaMax: 0.55 },
      { count: 28, speed: 58, size: 2, colors: [PALETTE.creamDim, PALETTE.cyanDim, PALETTE.amberDim, PALETTE.cream], alphaMin: 0.45, alphaMax: 0.8 },
      { count: 14, speed: 112, size: 2, colors: [PALETTE.cream, PALETTE.cyan, PALETTE.amber, PALETTE.white], alphaMin: 0.72, alphaMax: 1.0 },
    ];
    for (let li = 0; li < layers.length; li++) {
      const layer = layers[li];
      for (let i = 0; i < layer.count; i++) {
        stars.push({
          x: Math.random() * GAME_WIDTH,
          y: Math.random() * GAME_HEIGHT,
          speed: layer.speed * (0.85 + Math.random() * 0.35),
          size: layer.size,
          streak: li === 2 ? 3 + Math.floor(Math.random() * 4) : layer.size,
          color: layer.colors[Math.floor(Math.random() * layer.colors.length)],
          alpha: layer.alphaMin + Math.random() * (layer.alphaMax - layer.alphaMin),
          twinklePhase: Math.random() * Math.PI * 2,
          twinkleSpeed: 1.4 + Math.random() * 2.5,
        });
      }
    }
    return stars;
  }

  _setupAttractMode() {
    this.wave = 1;
    this.waveConfig = getWaveConfig(1);
    this.boss = null;
    this.playerBullets = [];
    this.enemyBullets = [];
    this.powerups = [];
    this.particles = [];
    this.popups = [];
    this.player = this._createPlayer();
    this.player.y = GAME_HEIGHT - 84;
    this.wavePhase = 'ATTRACT';
    this.wavePhaseTimer = 0;
    this.starWarp = 1;
    this.hitstopTimer = 0;
    this.shakeTimer = 0;
    this.screenFlashTimer = 0;
    this.formationOffsetX = 0;
    this.formationOffsetY = 0;
    this.formationDir = 1;
    this._spawnFormation(getWaveConfig(2), true);
    this.demoTargetX = GAME_WIDTH / 2;
    this.demoFireTimer = 0.55;
  }

  _startWave(waveNum) {
    this.wave = waveNum;
    this.waveConfig = getWaveConfig(waveNum);
    this.enemyBullets = [];
    this.enemies = [];
    this.boss = null;
    this.formationOffsetX = 0;
    this.formationOffsetY = 0;
    this.formationDir = 1;
    this.starWarp = 2.6;

    if (this.waveConfig.isBoss) {
      this.wavePhase = 'BOSS_WARNING';
      this.wavePhaseTimer = 1.95;
      this.audio?.stopBeat?.();
      this.audio?.playBossWarning?.();
      this.screenFlashTimer = 0.25;
      this.screenFlashColor = PALETTE.coral;
    } else {
      this._spawnFormation(this.waveConfig, false);
      this.wavePhase = 'INTRO';
      this.wavePhaseTimer = 1.65;
      this.enemyFireTimer = Math.max(0.8, this.waveConfig.enemyFireInterval);
      this.diveTimer = Math.max(1.8, this.waveConfig.diveInterval * 0.9);
      this.currentTempo = this.waveConfig.baseTempo;
      this.audio?.playWaveStart?.();
      this.audio?.startBeat?.(this.currentTempo);
    }
    this._emitHud(true);
  }

  _spawnFormation(cfg, immediate) {
    this.enemies = [];
    const { cols, rows } = cfg;
    const cellX = FORMATION_LAYOUT.cellX;
    const cellY = FORMATION_LAYOUT.cellY;
    const totalW = (cols - 1) * cellX;
    this.formationWidth = totalW;
    this.formationAmplitude = Math.max(
      14,
      Math.min(FORMATION_LAYOUT.maxAmplitude, (GAME_WIDTH - totalW) / 2 - FORMATION_LAYOUT.edgeMargin)
    );
    const startX = (GAME_WIDTH - totalW) / 2;
    const startY = FORMATION_LAYOUT.topY;

    let idx = 0;
    for (let r = 0; r < rows.length; r++) {
      const type = rows[r];
      const eCfg = ENEMY_CONFIGS[type];
      for (let c = 0; c < cols; c++) {
        const homeX = startX + c * cellX;
        const homeY = startY + r * cellY;
        const side = c < cols / 2 ? -1 : 1;
        const entryStartX = GAME_WIDTH / 2 + side * (GAME_WIDTH * 0.58 + (r * 24));
        const entryStartY = -40 - r * 26 - Math.abs(c - (cols - 1) / 2) * 14;
        const entryDelay = r * 0.08 + Math.abs(c - (cols - 1) / 2) * 0.055;

        this.enemies.push({
          id: idx++,
          type,
          row: r,
          col: c,
          homeX,
          homeY,
          x: immediate ? homeX : entryStartX,
          y: immediate ? homeY : entryStartY,
          hp: eCfg.hp,
          maxHp: eCfg.hp,
          alive: true,
          mode: immediate ? 'formation' : 'entering',
          entryDelay,
          entryT: immediate ? 1 : 0,
          entryDuration: 0.92,
          entryP0x: entryStartX,
          entryP0y: entryStartY,
          entryP1x: GAME_WIDTH / 2 - side * 140,
          entryP1y: 150 + r * 30,
          entryP2x: homeX + side * 65,
          entryP2y: homeY - 45,
          hitFlash: 0,
          telegraphTimer: 0,
          diveTimer: 0,
          diveDuration: 0,
          diveP0x: 0,
          diveP0y: 0,
          diveP1x: 0,
          diveP1y: 0,
          diveP2x: 0,
          diveP2y: 0,
          diveP3x: 0,
          diveP3y: 0,
          diveShotsLeft: 0,
          diveNextShotT: 0,
          diveAngle: 0,
          escort: false,
        });
      }
    }
  }

  _spawnBoss() {
    const cfg = this.waveConfig;
    const tier = cfg.tier + 1;
    const leftTurretHp = cfg.bossTurretHp;
    const rightTurretHp = cfg.bossTurretHp;
    const coreHp = cfg.bossCoreHp;
    const totalMaxHp = coreHp + leftTurretHp + rightTurretHp;

    this.boss = {
      alive: true,
      x: GAME_WIDTH / 2,
      y: -90,
      targetY: BOSS_CONFIG.targetY,
      dir: 1,
      tier,
      coreHp,
      maxCoreHp: coreHp,
      hp: totalMaxHp,
      maxHp: totalMaxHp,
      hitFlash: 0,
      entering: true,
      dying: false,
      dyingTimer: 0,
      explosionTick: 0,
      fireTimer: 1.1,
      fanTimer: 2.8,
      escortTimer: 6.0,
      turrets: [
        {
          id: 'left',
          offsetX: -BOSS_CONFIG.turretOffsetX,
          offsetY: BOSS_CONFIG.turretOffsetY,
          hp: leftTurretHp,
          maxHp: leftTurretHp,
          alive: true,
          hitFlash: 0,
          fireTimer: 0.9,
        },
        {
          id: 'right',
          offsetX: BOSS_CONFIG.turretOffsetX,
          offsetY: BOSS_CONFIG.turretOffsetY,
          hp: rightTurretHp,
          maxHp: rightTurretHp,
          alive: true,
          hitFlash: 0,
          fireTimer: 1.35,
        },
      ],
    };

    this.currentTempo = Math.min(200, 148 + cfg.tier * 12);
    this.audio?.startBeat?.(this.currentTempo);
    this._emitHud(true);
  }

  // ---------------------------------------------------------------------------
  // Fixed-timestep simulation
  // ---------------------------------------------------------------------------

  _step(dt) {
    this.elapsed += dt;

    // Global sprite animation frame toggle (~4.5 Hz classic arcade pulse)
    this.animTimer += dt;
    if (this.animTimer >= 0.22) {
      this.animTimer -= 0.22;
      this.animFrame = 1 - this.animFrame;
    }

    // Decay screen shake & flash even during hitstop
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }
    if (this.screenFlashTimer > 0) {
      this.screenFlashTimer = Math.max(0, this.screenFlashTimer - dt);
    }

    // Starfield always drifts smoothly (slightly slows during hitstop)
    this.starWarp += (1 - this.starWarp) * Math.min(1, dt * 2.5);
    this._updateStars(dt * (this.hitstopTimer > 0 ? 0.35 : 1));

    // Particles and popups always stay alive for tactile polish
    this._updateParticles(dt);
    this._updatePopups(dt);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    if (this.state === STATES.TITLE) {
      this._stepAttract(dt);
      return;
    }

    if (this.state === STATES.GAME_OVER) {
      this._updateBullets(dt, true);
      return;
    }

    // PLAYING state
    this._stepPlaying(dt);
  }

  _stepAttract(dt) {
    // Gentle formation sway
    this.formationOffsetX = Math.sin(this.elapsed * 0.72) * Math.min(34, this.formationAmplitude);
    this.formationOffsetY = Math.sin(this.elapsed * 1.6) * 4;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.x = e.homeX + this.formationOffsetX;
      e.y = e.homeY + this.formationOffsetY;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
    }

    // Demo ship weaves smoothly and fires crisp harmless bolts
    this.demoRetargetTimer -= dt;
    if (this.demoRetargetTimer <= 0) {
      this.demoRetargetTimer = 1.2 + Math.random() * 1.4;
      this.demoTargetX = 72 + Math.random() * (GAME_WIDTH - 144);
    }
    const dx = this.demoTargetX - this.player.x;
    const step = clamp(dx * 3, -150, 150);
    this.player.x = clamp(this.player.x + step * dt, 40, GAME_WIDTH - 40);
    this.player.tilt = clamp(step / 180, -1, 1);

    this.player.thrusterTimer += dt;
    if (this.player.thrusterTimer >= 0.08) {
      this.player.thrusterTimer = 0;
      this.player.thrusterFrame = (this.player.thrusterFrame + 1) % 3;
    }

    this.demoFireTimer -= dt;
    if (this.demoFireTimer <= 0) {
      this.demoFireTimer = 0.5 + Math.random() * 0.35;
      this.playerBullets.push({
        x: this.player.x,
        y: this.player.y - 16,
        vx: 0,
        vy: -440,
        damage: 0,
        spread: false,
        demo: true,
      });
    }

    // Demo bolts pop spark particles when hitting formation rows without killing
    for (let i = this.playerBullets.length - 1; i >= 0; i--) {
      const b = this.playerBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      let hit = false;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const cfg = ENEMY_CONFIGS[e.type];
        if (rectsOverlap(b.x, b.y, 6, 16, e.x, e.y, cfg.hitboxW, cfg.hitboxH)) {
          e.hitFlash = 0.08;
          this._spawnParticles(b.x, b.y, cfg.color, 5, 95);
          hit = true;
          break;
        }
      }
      if (hit || b.y < -20) {
        this.playerBullets.splice(i, 1);
      }
    }
  }

  _stepPlaying(dt) {
    // Power-up timers
    if (this.rapidTimer > 0) this.rapidTimer = Math.max(0, this.rapidTimer - dt);
    if (this.spreadTimer > 0) this.spreadTimer = Math.max(0, this.spreadTimer - dt);

    // Combo decay timer
    if (this.comboStreak > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.comboStreak = 0;
        this.combo = 1;
        this.comboTimer = 0;
      }
    }

    // Player update
    this._updatePlayer(dt);

    // Wave phase machine
    if (this.wavePhase === 'GAME_OVER_BEAT') {
      this.wavePhaseTimer -= dt;
      this._updateBullets(dt, true);
      if (this.wavePhaseTimer <= 0) {
        this.state = STATES.GAME_OVER;
        this.audio?.stopBeat?.();
        this.audio?.playGameOver?.();
        this._clearHeldInputs();
        this._emitState(STATES.GAME_OVER, { reason: 'lives' });
        this._emitHud(true);
      }
      return;
    }

    if (this.wavePhase === 'BOSS_WARNING') {
      this.wavePhaseTimer -= dt;
      if (this.wavePhaseTimer <= 0) {
        this._spawnBoss();
        this.wavePhase = 'FIGHTING';
      }
    } else if (this.wavePhase === 'CLEAR') {
      this.wavePhaseTimer -= dt;
      this._updatePowerups(dt);
      this._checkPowerupPickups();
      this._updateBullets(dt, false);
      if (this.wavePhaseTimer <= 0) {
        this._startWave(this.wave + 1);
      }
      this._emitHud(false);
      return;
    } else {
      // INTRO or FIGHTING
      if (this.wavePhase === 'INTRO') {
        this.wavePhaseTimer -= dt;
        const allSeated = this.enemies.every((e) => !e.alive || e.mode !== 'entering');
        if (this.wavePhaseTimer <= 0 && allSeated) {
          this.wavePhase = 'FIGHTING';
        }
      }

      this._updateEnemies(dt);
      this._updateBoss(dt);
    }

    this._updateBullets(dt, false);
    this._updatePowerups(dt);
    this._checkCollisions();
    this._checkWaveClear();
    this._emitHud(false);
  }

  _updateStars(dt) {
    for (const s of this.stars) {
      s.y += s.speed * this.starWarp * dt;
      s.twinklePhase += s.twinkleSpeed * dt;
      if (s.y > GAME_HEIGHT + 8) {
        s.y = -8;
        s.x = Math.random() * GAME_WIDTH;
      }
    }
  }

  _updatePlayer(dt) {
    const p = this.player;

    p.thrusterTimer += dt;
    if (p.thrusterTimer >= 0.065) {
      p.thrusterTimer = 0;
      p.thrusterFrame = (p.thrusterFrame + 1) % 3;
    }

    if (!p.alive) {
      if (this.wavePhase !== 'GAME_OVER_BEAT') {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          p.alive = true;
          p.x = GAME_WIDTH / 2;
          p.y = PLAYER_CONFIG.bottomY;
          p.invulnTimer = PLAYER_CONFIG.invulnDuration;
          p.fireCooldown = 0.12;
        }
      }
      return;
    }

    if (p.invulnTimer > 0) {
      p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    }

    const moveLeft = this.keys.left || this.touch.left;
    const moveRight = this.keys.right || this.touch.right;
    const moveDir = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);

    p.vx = moveDir * PLAYER_CONFIG.speed;
    p.x = clamp(
      p.x + p.vx * dt,
      PLAYER_CONFIG.sideMargin,
      GAME_WIDTH - PLAYER_CONFIG.sideMargin
    );
    p.tilt += (moveDir - p.tilt) * Math.min(1, dt * 14);

    if (p.fireCooldown > 0) {
      p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    }

    const firing = this.keys.fire || this.touch.fire;
    if (firing && p.fireCooldown <= 0 && this.wavePhase !== 'GAME_OVER_BEAT') {
      this._firePlayerWeapon();
    }
  }

  _firePlayerWeapon() {
    const p = this.player;
    const isRapid = this.rapidTimer > 0;
    const isSpread = this.spreadTimer > 0;
    p.fireCooldown = isRapid ? PLAYER_CONFIG.rapidFireCooldown : PLAYER_CONFIG.fireCooldown;

    const speed = PLAYER_CONFIG.bulletSpeed;
    const baseY = p.y - 17;

    if (isSpread) {
      const angles = [-PLAYER_CONFIG.spreadAngle, 0, PLAYER_CONFIG.spreadAngle];
      for (const a of angles) {
        this.playerBullets.push({
          x: p.x + Math.sin(a) * 10,
          y: baseY,
          vx: Math.sin(a) * speed,
          vy: -Math.cos(a) * speed,
          damage: 1,
          spread: a !== 0,
          demo: false,
        });
      }
    } else {
      this.playerBullets.push({
        x: p.x,
        y: baseY,
        vx: 0,
        vy: -speed,
        damage: 1,
        spread: false,
        demo: false,
      });
    }

    this.audio?.playShoot?.();
  }

  _updateEnemies(dt) {
    const living = this.enemies.filter((e) => e.alive);
    if (living.length === 0) return;

    const isBossEscortWave = this.waveConfig.isBoss;

    // March tempo & speed accelerate as formation shrinks
    if (!isBossEscortWave) {
      const totalInitial = Math.max(1, this.waveConfig.cols * this.waveConfig.rows.length);
      const ratioAlive = clamp(living.length / totalInitial, 0.08, 1);
      const speedMult = 1 + (1 - ratioAlive) * 1.45;
      const marchSpeed = this.waveConfig.marchSpeed * speedMult;

      this.formationOffsetX += this.formationDir * marchSpeed * dt;
      if (this.formationOffsetX >= this.formationAmplitude) {
        this.formationOffsetX = this.formationAmplitude;
        this.formationDir = -1;
      } else if (this.formationOffsetX <= -this.formationAmplitude) {
        this.formationOffsetX = -this.formationAmplitude;
        this.formationDir = 1;
      }
      this.formationOffsetY = Math.sin(this.elapsed * 2.2) * 3.5;

      const targetTempo = Math.round(
        this.waveConfig.baseTempo + (1 - ratioAlive) * (this.waveConfig.maxTempo - this.waveConfig.baseTempo)
      );
      if (Math.abs(targetTempo - this.currentTempo) >= 4) {
        this.currentTempo = targetTempo;
        this.audio?.setBeatTempo?.(targetTempo);
      }
    }

    let activeDivers = 0;

    for (const e of living) {
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

      if (e.mode === 'entering') {
        if (e.entryDelay > 0) {
          e.entryDelay -= dt;
          continue;
        }
        e.entryT = Math.min(1, e.entryT + dt / e.entryDuration);
        const ease = 1 - Math.pow(1 - e.entryT, 3);
        const targetX = e.homeX + this.formationOffsetX;
        const targetY = e.homeY + this.formationOffsetY;
        e.x = cubicBezier(e.entryP0x, e.entryP1x, e.entryP2x, targetX, ease);
        e.y = cubicBezier(e.entryP0y, e.entryP1y, e.entryP2y, targetY, ease);
        if (e.entryT >= 1) {
          e.mode = 'formation';
        }
      } else if (e.mode === 'formation') {
        e.x = e.homeX + this.formationOffsetX;
        e.y = e.homeY + this.formationOffsetY;
        e.diveAngle = 0;
      } else if (e.mode === 'telegraph') {
        activeDivers++;
        e.telegraphTimer -= dt;
        const jitter = Math.sin(this.elapsed * 75) * 3.2;
        e.x = e.homeX + this.formationOffsetX + jitter;
        e.y = e.homeY + this.formationOffsetY - 4;
        if (e.telegraphTimer <= 0) {
          this._launchDive(e);
        }
      } else if (e.mode === 'diving') {
        activeDivers++;
        e.diveTimer += dt;
        const t = e.diveTimer / e.diveDuration;
        if (t >= 1) {
          if (e.escort) {
            e.alive = false;
            continue;
          }
          // Re-enter cleanly from top into formation slot
          e.mode = 'returning';
          e.x = e.homeX + this.formationOffsetX;
          e.y = -32;
          e.diveAngle = 0;
          continue;
        }
        const prevX = e.x;
        const prevY = e.y;
        e.x = cubicBezier(e.diveP0x, e.diveP1x, e.diveP2x, e.diveP3x, t);
        e.y = cubicBezier(e.diveP0y, e.diveP1y, e.diveP2y, e.diveP3y, t);
        e.diveAngle = Math.atan2(e.y - prevY, e.x - prevX) - Math.PI / 2;

        if (e.diveShotsLeft > 0 && t >= e.diveNextShotT && e.y > 40 && e.y < GAME_HEIGHT - 160) {
          this._fireEnemyBullet(e.x, e.y + 10, true);
          e.diveShotsLeft--;
          e.diveNextShotT += 0.24;
        }
      } else if (e.mode === 'returning') {
        const targetX = e.homeX + this.formationOffsetX;
        const targetY = e.homeY + this.formationOffsetY;
        const dy = targetY - e.y;
        const dx = targetX - e.x;
        const dist = Math.hypot(dx, dy);
        const speed = 190;
        if (dist <= speed * dt) {
          e.x = targetX;
          e.y = targetY;
          e.mode = 'formation';
        } else {
          e.x += (dx / dist) * speed * dt;
          e.y += (dy / dist) * speed * dt;
        }
      }
    }

    // Periodic formation firing & dive-bomb launches during FIGHTING phase
    if (this.wavePhase === 'FIGHTING' && !isBossEscortWave) {
      this.enemyFireTimer -= dt;
      if (this.enemyFireTimer <= 0) {
        this.enemyFireTimer = this.waveConfig.enemyFireInterval * (0.75 + Math.random() * 0.55);
        this._fireFromFormation();
      }

      this.diveTimer -= dt;
      if (this.diveTimer <= 0 && activeDivers < this.waveConfig.maxSimultaneousDivers) {
        this.diveTimer = this.waveConfig.diveInterval * (0.8 + Math.random() * 0.45);
        const candidates = living.filter((e) => e.mode === 'formation');
        if (candidates.length > 0) {
          const lead = candidates[Math.floor(Math.random() * candidates.length)];
          this._startDiveTelegraph(lead);
          // Occasional pair dive!
          if (
            candidates.length > 2 &&
            activeDivers + 1 < this.waveConfig.maxSimultaneousDivers &&
            Math.random() < this.waveConfig.pairDiveChance
          ) {
            const partner = candidates.find(
              (c) => c.id !== lead.id && c.row === lead.row && Math.abs(c.col - lead.col) === 1
            );
            if (partner) {
              this._startDiveTelegraph(partner);
            }
          }
          this.audio?.playDive?.();
        }
      }
    }
  }

  _startDiveTelegraph(enemy) {
    enemy.mode = 'telegraph';
    enemy.telegraphTimer = 0.4;
  }

  _launchDive(enemy) {
    enemy.mode = 'diving';
    enemy.diveTimer = 0;
    const playerX = this.player.alive ? this.player.x : GAME_WIDTH / 2;
    const side = enemy.x < GAME_WIDTH / 2 ? 1 : -1;
    const endX = clamp(playerX + (Math.random() - 0.5) * 90, 48, GAME_WIDTH - 48);

    enemy.diveP0x = enemy.x;
    enemy.diveP0y = enemy.y;
    enemy.diveP1x = clamp(enemy.x + side * (110 + Math.random() * 70), 30, GAME_WIDTH - 30);
    enemy.diveP1y = enemy.y + 135;
    enemy.diveP2x = clamp(playerX - side * (80 + Math.random() * 55), 36, GAME_WIDTH - 36);
    enemy.diveP2y = GAME_HEIGHT * 0.62;
    enemy.diveP3x = endX;
    enemy.diveP3y = GAME_HEIGHT + 44;

    const pathEst = GAME_HEIGHT + 80;
    enemy.diveDuration = pathEst / this.waveConfig.diveSpeed;
    enemy.diveShotsLeft = enemy.type === ENEMY_TYPES.COMMANDER ? 2 : 1;
    enemy.diveNextShotT = 0.28 + Math.random() * 0.14;
  }

  _fireFromFormation() {
    // Classic rule: only bottom-most living alien in each column shoots
    const byCol = new Map();
    for (const e of this.enemies) {
      if (!e.alive || e.mode !== 'formation') continue;
      const cur = byCol.get(e.col);
      if (!cur || e.row > cur.row) {
        byCol.set(e.col, e);
      }
    }
    const shooters = Array.from(byCol.values());
    if (shooters.length === 0) return;
    const shooter = shooters[Math.floor(Math.random() * shooters.length)];
    this._fireEnemyBullet(shooter.x, shooter.y + 12, false);
  }

  _fireEnemyBullet(x, y, aimed = false, speedOverride = null, angleOffset = 0, isBoss = false) {
    const speed = speedOverride || this.waveConfig.enemyBulletSpeed;
    let vx = 0;
    let vy = speed;

    if (aimed && this.player.alive) {
      const dx = this.player.x - x;
      const dy = this.player.y - y;
      const baseAngle = Math.atan2(dy, dx);
      // Slight cap on horizontal angle so shots stay fair and dodgeable
      const clampedOffset = clamp(baseAngle - Math.PI / 2, -0.58, 0.58) + angleOffset;
      vx = Math.sin(clampedOffset) * speed;
      vy = Math.cos(clampedOffset) * speed;
    } else if (angleOffset !== 0) {
      vx = Math.sin(angleOffset) * speed;
      vy = Math.cos(angleOffset) * speed;
    }

    this.enemyBullets.push({
      x,
      y,
      vx,
      vy,
      boss: isBoss,
    });
  }

  _updateBoss(dt) {
    const boss = this.boss;
    if (!boss || !boss.alive) return;

    if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - dt);
    for (const t of boss.turrets) {
      if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - dt);
    }

    if (boss.dying) {
      boss.dyingTimer -= dt;
      boss.explosionTick -= dt;
      this.shakeTimer = Math.max(this.shakeTimer, 0.16);
      this.shakeStrength = 7;
      if (boss.explosionTick <= 0) {
        boss.explosionTick = 0.12;
        const ex = boss.x + (Math.random() - 0.5) * 116;
        const ey = boss.y + (Math.random() - 0.5) * 48;
        this._spawnExplosion(ex, ey, 'large');
        this.audio?.playExplosion?.('large');
      }
      if (boss.dyingTimer <= 0) {
        boss.alive = false;
        this._spawnExplosion(boss.x, boss.y, 'player');
        this.screenFlashTimer = 0.3;
        this.screenFlashColor = PALETTE.amber;
        this._spawnPopup(boss.x, boss.y, 'MOTHERSHIP DOWN!', PALETTE.mint, true);
        // Guaranteed generous drop on boss clear
        this._spawnPowerup(boss.x - 16, boss.y, this.lives < PLAYER_CONFIG.maxLives ? POWERUP_TYPES.LIFE : POWERUP_TYPES.SHIELD);
        this._spawnPowerup(boss.x + 16, boss.y, POWERUP_TYPES.SHIELD);
        this._emitHud(true);
      }
      return;
    }

    if (boss.entering) {
      boss.y += 72 * dt;
      if (boss.y >= boss.targetY) {
        boss.y = boss.targetY;
        boss.entering = false;
      }
      return;
    }

    // Determine phase by overall remaining HP ratio
    const hpRatio = boss.hp / boss.maxHp;
    const phase = hpRatio > 0.6 ? 1 : hpRatio > 0.3 ? 2 : 3;

    // Horizontal sweep accelerates in later phases
    const sweepMult = phase === 1 ? 1 : phase === 2 ? 1.32 : 1.65;
    boss.x += boss.dir * this.waveConfig.bossSweepSpeed * sweepMult * dt;
    const leftBound = BOSS_CONFIG.sweepMargin;
    const rightBound = GAME_WIDTH - BOSS_CONFIG.sweepMargin;
    if (boss.x <= leftBound) {
      boss.x = leftBound;
      boss.dir = 1;
    } else if (boss.x >= rightBound) {
      boss.x = rightBound;
      boss.dir = -1;
    }
    boss.y = boss.targetY + Math.sin(this.elapsed * (phase === 3 ? 2.8 : 1.5)) * 9;

    // Tempo spike in phase 3
    if (phase === 3 && this.currentTempo < 194) {
      this.currentTempo = 194;
      this.audio?.setBeatTempo?.(this.currentTempo);
    }

    // Turret independent aimed bursts
    for (const turret of boss.turrets) {
      if (!turret.alive) continue;
      turret.fireTimer -= dt;
      if (turret.fireTimer <= 0) {
        turret.fireTimer = phase === 1 ? 1.75 : phase === 2 ? 1.35 : 1.0;
        const tx = boss.x + turret.offsetX;
        const ty = boss.y + turret.offsetY + 12;
        this._fireEnemyBullet(tx, ty, true, this.waveConfig.bossBulletSpeed, 0, true);
        if (phase === 3) {
          this._fireEnemyBullet(tx, ty, true, this.waveConfig.bossBulletSpeed * 0.92, -0.18, true);
          this._fireEnemyBullet(tx, ty, true, this.waveConfig.bossBulletSpeed * 0.92, 0.18, true);
        }
      }
    }

    // Central core fan patterns
    boss.fanTimer -= dt;
    if (boss.fanTimer <= 0) {
      boss.fanTimer = phase === 1 ? 2.9 : phase === 2 ? 2.25 : 1.65;
      const count = phase === 1 ? 3 : 5;
      const spread = phase === 1 ? 0.24 : 0.2;
      const half = (count - 1) / 2;
      for (let i = 0; i < count; i++) {
        const angle = (i - half) * spread;
        this._fireEnemyBullet(
          boss.x,
          boss.y + 20,
          false,
          this.waveConfig.bossBulletSpeed * (phase === 3 ? 1.08 : 0.95),
          angle,
          true
        );
      }
    }

    // Phase 2 & 3 deploy agile diving scout escorts
    if (phase >= 2) {
      boss.escortTimer -= dt;
      const activeEscorts = this.enemies.filter((e) => e.alive && e.escort).length;
      if (boss.escortTimer <= 0 && activeEscorts < 2) {
        boss.escortTimer = phase === 3 ? 4.8 : 6.8;
        this._spawnBossEscorts(boss.x, boss.y);
      }
    }
  }

  _spawnBossEscorts(bx, by) {
    const cfg = ENEMY_CONFIGS[ENEMY_TYPES.SCOUT];
    for (const side of [-1, 1]) {
      const startX = clamp(bx + side * 66, 36, GAME_WIDTH - 36);
      const startY = by + 18;
      const playerX = this.player.alive ? this.player.x : GAME_WIDTH / 2;
      this.enemies.push({
        id: Math.random(),
        type: ENEMY_TYPES.SCOUT,
        row: 0,
        col: side < 0 ? 0 : 1,
        homeX: startX,
        homeY: startY,
        x: startX,
        y: startY,
        hp: cfg.hp,
        maxHp: cfg.hp,
        alive: true,
        mode: 'diving',
        entryDelay: 0,
        entryT: 1,
        hitFlash: 0,
        telegraphTimer: 0,
        diveTimer: 0,
        diveDuration: 2.35,
        diveP0x: startX,
        diveP0y: startY,
        diveP1x: clamp(startX + side * 95, 24, GAME_WIDTH - 24),
        diveP1y: startY + 120,
        diveP2x: clamp(playerX - side * 50, 36, GAME_WIDTH - 36),
        diveP2y: GAME_HEIGHT * 0.65,
        diveP3x: clamp(playerX + side * 40, 36, GAME_WIDTH - 36),
        diveP3y: GAME_HEIGHT + 44,
        diveShotsLeft: 1,
        diveNextShotT: 0.45,
        diveAngle: 0,
        escort: true,
      });
    }
    this.audio?.playDive?.();
  }

  _updateBullets(dt, onlyEnemyFade) {
    if (!onlyEnemyFade) {
      for (let i = this.playerBullets.length - 1; i >= 0; i--) {
        const b = this.playerBullets[i];
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.y < -24 || b.x < -24 || b.x > GAME_WIDTH + 24) {
          this.playerBullets.splice(i, 1);
        }
      }
    }

    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const b = this.enemyBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y > GAME_HEIGHT + 24 || b.y < -24 || b.x < -24 || b.x > GAME_WIDTH + 24) {
        this.enemyBullets.splice(i, 1);
      }
    }
  }

  _updatePowerups(dt) {
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const pu = this.powerups[i];
      pu.y += POWERUP_CONFIG.fallSpeed * dt;
      pu.bobPhase += dt * 5;
      if (pu.y > GAME_HEIGHT + 28) {
        this.powerups.splice(i, 1);
      }
    }
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.pow(0.28, dt);
      pt.vy *= Math.pow(0.28, dt);
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
      }
    }
  }

  _updatePopups(dt) {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pp = this.popups[i];
      pp.y += pp.vy * dt;
      pp.life -= dt;
      if (pp.life <= 0) {
        this.popups.splice(i, 1);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Collisions & scoring
  // ---------------------------------------------------------------------------

  _checkPowerupPickups() {
    if (!this.player.alive) return;
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const pu = this.powerups[i];
      if (
        rectsOverlap(
          this.player.x,
          this.player.y,
          PLAYER_CONFIG.width,
          PLAYER_CONFIG.height,
          pu.x,
          pu.y,
          POWERUP_CONFIG.width,
          POWERUP_CONFIG.height
        )
      ) {
        this._collectPowerup(pu);
        this.powerups.splice(i, 1);
      }
    }
  }

  _checkCollisions() {
    // 1. Player bullets vs enemies
    for (let bi = this.playerBullets.length - 1; bi >= 0; bi--) {
      const b = this.playerBullets[bi];
      let consumed = false;

      for (const e of this.enemies) {
        if (!e.alive) continue;
        const cfg = ENEMY_CONFIGS[e.type];
        if (rectsOverlap(b.x, b.y, 6, 16, e.x, e.y, cfg.hitboxW, cfg.hitboxH)) {
          consumed = true;
          this._damageEnemy(e, b.damage);
          break;
        }
      }

      // 2. Player bullets vs Boss turrets & core
      if (!consumed && this.boss && this.boss.alive && !this.boss.dying) {
        const boss = this.boss;
        // Check turrets first
        for (const t of boss.turrets) {
          if (!t.alive) continue;
          const tx = boss.x + t.offsetX;
          const ty = boss.y + t.offsetY;
          if (rectsOverlap(b.x, b.y, 6, 16, tx, ty, BOSS_CONFIG.turretHitboxW, BOSS_CONFIG.turretHitboxH)) {
            consumed = true;
            this._damageBossTurret(t, tx, ty, b.damage);
            break;
          }
        }
        // Then central core
        if (
          !consumed &&
          rectsOverlap(b.x, b.y, 6, 16, boss.x, boss.y + 4, BOSS_CONFIG.coreHitboxW, BOSS_CONFIG.coreHitboxH)
        ) {
          consumed = true;
          this._damageBossCore(b.damage);
        } else if (
          !consumed &&
          rectsOverlap(b.x, b.y, 6, 16, boss.x, boss.y - 2, BOSS_CONFIG.hitboxW, BOSS_CONFIG.hitboxH)
        ) {
          // Ricochet off heavy armor hull!
          consumed = true;
          this._spawnParticles(b.x, b.y, PALETTE.slate, 4, 80);
          this.audio?.playEnemyHit?.();
        }
      }

      if (consumed) {
        this.playerBullets.splice(bi, 1);
      }
    }

    // 3. Player vs power-ups
    this._checkPowerupPickups();

    // 4. Enemy bullets vs player
    if (this.player.alive && this.player.invulnTimer <= 0) {
      for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
        const b = this.enemyBullets[i];
        const bSize = b.boss ? 10 : 7;
        if (
          rectsOverlap(
            this.player.x,
            this.player.y,
            PLAYER_CONFIG.hitboxW,
            PLAYER_CONFIG.hitboxH,
            b.x,
            b.y,
            bSize,
            bSize
          )
        ) {
          this.enemyBullets.splice(i, 1);
          this._hitPlayer();
          break;
        }
      }
    }

    // 5. Diving enemies vs player
    if (this.player.alive && this.player.invulnTimer <= 0) {
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const cfg = ENEMY_CONFIGS[e.type];
        if (
          rectsOverlap(
            this.player.x,
            this.player.y,
            PLAYER_CONFIG.hitboxW,
            PLAYER_CONFIG.hitboxH,
            e.x,
            e.y,
            cfg.hitboxW - 2,
            cfg.hitboxH - 2
          )
        ) {
          this._damageEnemy(e, 99);
          this._hitPlayer();
          break;
        }
      }
    }
  }

  _damageEnemy(e, amount) {
    const cfg = ENEMY_CONFIGS[e.type];
    e.hp -= amount;
    e.hitFlash = 0.1;

    if (e.hp > 0) {
      this._spawnParticles(e.x, e.y, PALETTE.amber, 6, 120);
      this.audio?.playEnemyHit?.();
      return;
    }

    e.alive = false;
    const isDiving = e.mode === 'diving' || e.mode === 'telegraph';
    this._registerComboHit(e.x, e.y);
    const basePoints = isDiving ? cfg.diveScore : cfg.score;
    const earned = basePoints * this.combo;
    this._addScore(earned);

    this._spawnExplosion(e.x, e.y, cfg.explosionSize);
    this._spawnPopup(
      e.x,
      e.y - 6,
      `+${earned}`,
      isDiving ? PALETTE.amber : PALETTE.cream
    );
    this.audio?.playExplosion?.(cfg.explosionSize);

    if (cfg.explosionSize === 'large') {
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.032);
      this._triggerShake(3, 0.12);
    } else {
      this._triggerShake(1.6, 0.06);
    }

    // Power-up drop chance
    const dropChance =
      POWERUP_CONFIG.baseDropChance + (isDiving ? POWERUP_CONFIG.diveBonusDropChance : 0);
    if (!e.escort && Math.random() < dropChance) {
      this._spawnPowerup(e.x, e.y, this._pickRandomPowerup());
    }
  }

  _damageBossTurret(turret, tx, ty, amount) {
    const boss = this.boss;
    turret.hp -= amount;
    turret.hitFlash = 0.09;
    boss.hp = Math.max(0, boss.hp - amount);

    if (turret.hp > 0) {
      this._spawnParticles(tx, ty, PALETTE.amber, 5, 110);
      this.audio?.playEnemyHit?.();
      return;
    }

    turret.alive = false;
    this._registerComboHit(tx, ty);
    const earned = BOSS_CONFIG.turretScore * this.combo;
    this._addScore(earned);
    this._spawnExplosion(tx, ty, 'large');
    this._spawnPopup(tx, ty - 10, `TURRET +${earned}`, PALETTE.amber, true);
    this.hitstopTimer = 0.06;
    this._triggerShake(6, 0.24);
    this.screenFlashTimer = 0.08;
    this.screenFlashColor = PALETTE.amber;
    this.audio?.playExplosion?.('large');

    // Guaranteed power-up drop on turret kill!
    this._spawnPowerup(tx, ty, Math.random() < 0.5 ? POWERUP_TYPES.SPREAD : POWERUP_TYPES.RAPID);
    this._emitHud(true);
  }

  _damageBossCore(amount) {
    const boss = this.boss;
    boss.coreHp = Math.max(0, boss.coreHp - amount);
    boss.hp = Math.max(0, boss.hp - amount);
    boss.hitFlash = 0.08;

    this._spawnParticles(boss.x + (Math.random() - 0.5) * 28, boss.y + 8, PALETTE.mint, 5, 120);
    this.audio?.playEnemyHit?.();

    if (boss.coreHp <= 0) {
      // Destroying the core finishes the entire mothership!
      boss.hp = 0;
      boss.dying = true;
      boss.dyingTimer = 1.25;
      boss.explosionTick = 0;
      this.enemyBullets = [];
      for (const t of boss.turrets) t.alive = false;
      this._registerComboHit(boss.x, boss.y);
      const earned = BOSS_CONFIG.coreScore * boss.tier;
      this._addScore(earned);
      this._spawnPopup(boss.x, boss.y - 24, `+${earned}`, PALETTE.cream, true);
      this.hitstopTimer = 0.09;
      this._triggerShake(8, 0.45);
      this.audio?.playExplosion?.('player');
      this._emitHud(true);
    }
  }

  _hitPlayer() {
    if (this.shieldActive) {
      this.shieldActive = false;
      this.player.invulnTimer = PLAYER_CONFIG.shieldHitInvuln;
      this.hitstopTimer = 0.055;
      this._triggerShake(5, 0.18);
      this.screenFlashTimer = 0.12;
      this.screenFlashColor = PALETTE.mint;
      this._spawnParticles(this.player.x, this.player.y, PALETTE.mint, 20, 190);
      this._spawnPopup(this.player.x, this.player.y - 24, 'SHIELD BREAK!', PALETTE.mint, true);
      this.audio?.playExplosion?.('large');
      this._emitHud(true);
      return;
    }

    this.player.alive = false;
    this.lives = Math.max(0, this.lives - 1);
    this.comboStreak = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.hitstopTimer = 0.11;
    this._triggerShake(9, 0.36);
    this.screenFlashTimer = 0.18;
    this.screenFlashColor = PALETTE.coral;
    this._spawnExplosion(this.player.x, this.player.y, 'player');
    this.audio?.playExplosion?.('player');

    // Fair mercy clear of bullets near the respawn zone
    this.enemyBullets = this.enemyBullets.filter(
      (b) => Math.hypot(b.x - this.player.x, b.y - this.player.y) > 150
    );

    if (this.lives <= 0) {
      this.wavePhase = 'GAME_OVER_BEAT';
      this.wavePhaseTimer = PLAYER_CONFIG.gameOverDelay;
      this.audio?.stopBeat?.();
    } else {
      this.player.respawnTimer = PLAYER_CONFIG.respawnDelay;
    }
    this._emitHud(true);
  }

  _registerComboHit(x, y) {
    this.comboStreak++;
    this.comboTimer = COMBO_CONFIG.decaySeconds;
    const prevCombo = this.combo;
    this.combo = Math.min(
      COMBO_CONFIG.maxMultiplier,
      1 + Math.floor(this.comboStreak / COMBO_CONFIG.hitsPerStep)
    );
    if (this.combo > prevCombo) {
      this._spawnPopup(
        x,
        y - 22,
        `${this.combo}x!`,
        this.combo >= 6 ? PALETTE.mint : PALETTE.amber,
        this.combo >= 4
      );
    }
  }

  _addScore(points) {
    this.score += points;
    if (this.score > this.highScore) {
      this.highScore = this.score;
    }
    // Check extra life score thresholds (15,000 and 40,000)
    for (const threshold of PLAYER_CONFIG.extraLifeThresholds) {
      if (this.score >= threshold && !this.claimedExtraLives.has(threshold)) {
        this.claimedExtraLives.add(threshold);
        if (this.lives < PLAYER_CONFIG.maxLives) {
          this.lives++;
          this._spawnPopup(this.player.x, this.player.y - 32, '1UP!', PALETTE.mint, true);
        } else {
          this.score += 1000;
          this._spawnPopup(this.player.x, this.player.y - 32, '+1000!', PALETTE.amber, true);
        }
        this.audio?.playExtraLife?.();
      }
    }
  }

  _pickRandomPowerup() {
    // Slightly boost LIFE odds when player is at 1 life
    const weights = POWERUP_CONFIG.weights.map((entry) => ({
      type: entry.type,
      weight:
        entry.type === POWERUP_TYPES.LIFE && this.lives >= PLAYER_CONFIG.maxLives
          ? 0
          : entry.type === POWERUP_TYPES.LIFE && this.lives === 1
          ? entry.weight * 2.2
          : entry.weight,
    }));
    const total = weights.reduce((s, w) => s + w.weight, 0);
    let r = Math.random() * total;
    for (const w of weights) {
      r -= w.weight;
      if (r <= 0) return w.type;
    }
    return POWERUP_TYPES.RAPID;
  }

  _spawnPowerup(x, y, type) {
    this.powerups.push({
      x: clamp(x, 28, GAME_WIDTH - 28),
      y,
      type,
      bobPhase: Math.random() * Math.PI * 2,
    });
  }

  _collectPowerup(pu) {
    const color = POWERUP_CONFIG.colors[pu.type] || PALETTE.amber;
    const label = POWERUP_CONFIG.labels[pu.type] || pu.type;

    if (pu.type === POWERUP_TYPES.RAPID) {
      this.rapidTimer = Math.max(this.rapidTimer, POWERUP_CONFIG.rapidDuration);
    } else if (pu.type === POWERUP_TYPES.SPREAD) {
      this.spreadTimer = Math.max(this.spreadTimer, POWERUP_CONFIG.spreadDuration);
    } else if (pu.type === POWERUP_TYPES.SHIELD) {
      this.shieldActive = true;
    } else if (pu.type === POWERUP_TYPES.LIFE) {
      if (this.lives < PLAYER_CONFIG.maxLives) {
        this.lives++;
        this.audio?.playExtraLife?.();
      } else {
        this._addScore(1000);
        this.audio?.playPowerUp?.();
      }
    }

    if (pu.type !== POWERUP_TYPES.LIFE) {
      this.audio?.playPowerUp?.();
    }
    this._addScore(200);
    this._spawnParticles(pu.x, pu.y, color, 12, 130);
    this._spawnPopup(pu.x, pu.y - 12, label, color, true);
    this._emitHud(true);
  }

  _checkWaveClear() {
    if (this.wavePhase !== 'FIGHTING' && this.wavePhase !== 'INTRO') return;

    const anyEnemies = this.enemies.some((e) => e.alive);
    const bossAlive = this.boss && this.boss.alive;

    if (!anyEnemies && !bossAlive) {
      const bonus = this.waveConfig.waveClearBonus;
      this._addScore(bonus);
      this.wavePhase = 'CLEAR';
      this.wavePhaseTimer = 1.65;
      this.starWarp = 2.1;
      this.enemyBullets = [];
      this._spawnPopup(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 20, `WAVE CLEAR +${bonus}`, PALETTE.mint, true);
      this._emitHud(true);
    }
  }

  // ---------------------------------------------------------------------------
  // FX helpers
  // ---------------------------------------------------------------------------

  _triggerShake(strength, duration) {
    this.shakeStrength = Math.max(this.shakeStrength, strength);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  _spawnParticles(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const mag = speed * (0.3 + Math.random() * 0.9);
      const size = Math.random() < 0.35 ? 4 : 2;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag,
        color,
        size,
        life: 0.24 + Math.random() * 0.34,
        maxLife: 0.58,
      });
    }
  }

  _spawnExplosion(x, y, size = 'small') {
    if (size === 'player') {
      this._spawnParticles(x, y, PALETTE.white, 14, 210);
      this._spawnParticles(x, y, PALETTE.amber, 22, 180);
      this._spawnParticles(x, y, PALETTE.coral, 20, 150);
    } else if (size === 'large') {
      this._spawnParticles(x, y, PALETTE.white, 8, 160);
      this._spawnParticles(x, y, PALETTE.amber, 16, 150);
      this._spawnParticles(x, y, PALETTE.coral, 14, 120);
    } else {
      this._spawnParticles(x, y, PALETTE.cream, 5, 110);
      this._spawnParticles(x, y, PALETTE.amber, 9, 125);
      this._spawnParticles(x, y, PALETTE.cyan, 6, 95);
    }
  }

  _spawnPopup(x, y, text, color = PALETTE.cream, large = false) {
    this.popups.push({
      x: clamp(x, 48, GAME_WIDTH - 48),
      y,
      text,
      color,
      large,
      vy: large ? -38 : -48,
      life: large ? 1.1 : 0.78,
      maxLife: large ? 1.1 : 0.78,
    });
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------

  _render() {
    const ctx = this.ctx;
    if (!ctx) return;

    ctx.save();

    // Base warm charcoal CRT glass background
    ctx.fillStyle = PALETTE.bg;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Subtle screen shake
    if (this.shakeTimer > 0) {
      const amt = this.shakeStrength * clamp(this.shakeTimer / 0.2, 0.25, 1);
      ctx.translate(
        Math.round((Math.random() - 0.5) * amt * 2),
        Math.round((Math.random() - 0.5) * amt * 2)
      );
    }

    this._renderStarfield(ctx);

    // Entities
    this._renderPowerups(ctx);
    this._renderEnemies(ctx);
    this._renderBoss(ctx);
    this._renderBullets(ctx);
    this._renderPlayer(ctx);
    this._renderParticles(ctx);
    this._renderPopups(ctx);
    this._renderBanners(ctx);

    // Screen flash
    if (this.screenFlashTimer > 0) {
      ctx.save();
      ctx.globalAlpha = clamp(this.screenFlashTimer * 1.4, 0, 0.22);
      ctx.fillStyle = this.screenFlashColor;
      ctx.fillRect(-12, -12, GAME_WIDTH + 24, GAME_HEIGHT + 24);
      ctx.restore();
    }

    ctx.restore();

    // Gentle edge vignette to deepen the phosphor glass
    const grad = ctx.createRadialGradient(
      GAME_WIDTH / 2,
      GAME_HEIGHT / 2,
      GAME_WIDTH * 0.34,
      GAME_WIDTH / 2,
      GAME_HEIGHT / 2,
      GAME_HEIGHT * 0.65
    );
    grad.addColorStop(0, 'rgba(12, 14, 17, 0)');
    grad.addColorStop(1, 'rgba(6, 7, 10, 0.42)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  }

  _renderStarfield(ctx) {
    for (const s of this.stars) {
      const twinkle = 0.72 + Math.sin(s.twinklePhase) * 0.28;
      ctx.globalAlpha = clamp(s.alpha * twinkle, 0.12, 1);
      ctx.fillStyle = s.color;
      const h = Math.round(s.streak * clamp(this.starWarp * 0.75, 1, 2.8));
      ctx.fillRect(Math.round(s.x), Math.round(s.y), s.size, h);
    }
    ctx.globalAlpha = 1;
  }

  _renderPlayer(ctx) {
    const p = this.player;
    if (!p.alive) return;

    // Classic invulnerability blink
    if (p.invulnTimer > 0 && Math.floor(p.invulnTimer * 16) % 2 === 0) {
      return;
    }

    // Active shield pulsing ring
    if (this.shieldActive) {
      ctx.save();
      ctx.translate(Math.round(p.x), Math.round(p.y));
      const pulse = 1 + Math.sin(this.elapsed * 8) * 0.06;
      const r = Math.round(22 * pulse);
      ctx.strokeStyle = PALETTE.mint;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + this.elapsed * 1.4;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    const frameName = `player_${p.thrusterFrame}`;
    drawSprite(ctx, this.sprites, frameName, p.x, p.y, {
      rotation: p.tilt * 0.12,
    });
  }

  _renderEnemies(ctx) {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      let spriteName;
      if (e.type === ENEMY_TYPES.SCOUT) {
        spriteName = `scout_${this.animFrame}`;
      } else if (e.type === ENEMY_TYPES.STRIKER) {
        spriteName = `striker_${this.animFrame}`;
      } else {
        spriteName = e.hp < e.maxHp ? `commander_dmg_${this.animFrame}` : `commander_${this.animFrame}`;
      }

      const isTelegraph = e.mode === 'telegraph';
      const flash = e.hitFlash > 0 || (isTelegraph && Math.floor(this.elapsed * 24) % 2 === 0);

      drawSprite(ctx, this.sprites, spriteName, e.x, e.y, {
        flash,
        rotation: e.mode === 'diving' ? e.diveAngle : 0,
      });

      // Subtle telegraph warning marker above diving alien
      if (isTelegraph) {
        ctx.fillStyle = PALETTE.coral;
        ctx.fillRect(Math.round(e.x) - 2, Math.round(e.y) - 20, 4, 6);
        ctx.fillRect(Math.round(e.x) - 2, Math.round(e.y) - 12, 4, 2);
      }
    }
  }

  _renderBoss(ctx) {
    const boss = this.boss;
    if (!boss || !boss.alive) return;

    const hpRatio = boss.hp / boss.maxHp;
    const angry = hpRatio <= 0.35;

    // Hull
    drawSprite(ctx, this.sprites, 'boss_hull', boss.x, boss.y, {
      flash: boss.hitFlash > 0,
    });

    // Core glow backdrop
    const coreName = angry
      ? `boss_core_angry_${this.animFrame}`
      : `boss_core_${this.animFrame}`;
    drawSprite(ctx, this.sprites, coreName, boss.x, boss.y + 3, {
      flash: boss.hitFlash > 0,
    });

    // Left & right destructible turrets
    for (const t of boss.turrets) {
      const tx = boss.x + t.offsetX;
      const ty = boss.y + t.offsetY;
      const tSprite = t.alive ? `boss_turret_${this.animFrame}` : 'boss_turret_dead';
      drawSprite(ctx, this.sprites, tSprite, tx, ty, {
        flash: t.alive && t.hitFlash > 0,
      });

      // Mini HP pip bar under living damaged turret
      if (t.alive && t.hp < t.maxHp) {
        const barW = 24;
        const pct = clamp(t.hp / t.maxHp, 0, 1);
        ctx.fillStyle = PALETTE.hullDark;
        ctx.fillRect(Math.round(tx - barW / 2), Math.round(ty + 17), barW, 3);
        ctx.fillStyle = pct > 0.45 ? PALETTE.amber : PALETTE.coral;
        ctx.fillRect(Math.round(tx - barW / 2), Math.round(ty + 17), Math.round(barW * pct), 3);
      }
    }
  }

  _renderBullets(ctx) {
    for (const b of this.playerBullets) {
      const name = b.spread ? 'bullet_spread' : 'bullet_player';
      drawSprite(ctx, this.sprites, name, b.x, b.y);
    }

    for (const b of this.enemyBullets) {
      const name = b.boss ? `bullet_boss_${this.animFrame}` : `bullet_enemy_${this.animFrame}`;
      drawSprite(ctx, this.sprites, name, b.x, b.y);
    }
  }

  _renderPowerups(ctx) {
    for (const pu of this.powerups) {
      const bob = Math.sin(pu.bobPhase) * 3;
      const name = `powerup_${pu.type}`;
      drawSprite(ctx, this.sprites, name, pu.x, pu.y + bob);
    }
  }

  _renderParticles(ctx) {
    for (const pt of this.particles) {
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x - pt.size / 2), Math.round(pt.y - pt.size / 2), pt.size, pt.size);
    }
    ctx.globalAlpha = 1;
  }

  _renderPopups(ctx) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const pp of this.popups) {
      ctx.globalAlpha = clamp(pp.life / (pp.maxLife * 0.55), 0, 1);
      ctx.font = pp.large
        ? 'bold 12px "Press Start 2P", "Space Mono", monospace'
        : 'bold 10px "Press Start 2P", "Space Mono", monospace';
      ctx.fillStyle = PALETTE.bgDeep;
      ctx.fillText(pp.text, Math.round(pp.x) + 1, Math.round(pp.y) + 1);
      ctx.fillStyle = pp.color;
      ctx.fillText(pp.text, Math.round(pp.x), Math.round(pp.y));
    }
    ctx.restore();
  }

  _renderBanners(ctx) {
    if (this.state !== STATES.PLAYING) return;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (this.wavePhase === 'INTRO') {
      const alpha = clamp(Math.min(this.wavePhaseTimer * 2, (1.65 - this.wavePhaseTimer) * 3.5), 0, 1);
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 20px "Press Start 2P", "Space Mono", monospace';
      ctx.fillStyle = PALETTE.bgDeep;
      ctx.fillText(`WAVE ${this.wave}`, GAME_WIDTH / 2 + 2, GAME_HEIGHT / 2 - 22 + 2);
      ctx.fillStyle = PALETTE.amber;
      ctx.fillText(`WAVE ${this.wave}`, GAME_WIDTH / 2, GAME_HEIGHT / 2 - 22);

      ctx.font = 'bold 11px "Press Start 2P", "Space Mono", monospace';
      ctx.fillStyle = PALETTE.cream;
      ctx.fillText('READY!', GAME_WIDTH / 2, GAME_HEIGHT / 2 + 8);
    } else if (this.wavePhase === 'BOSS_WARNING') {
      const blink = Math.floor(this.elapsed * 8) % 2 === 0;
      ctx.font = 'bold 16px "Press Start 2P", "Space Mono", monospace';
      ctx.fillStyle = PALETTE.bgDeep;
      ctx.fillText('WARNING', GAME_WIDTH / 2 + 2, GAME_HEIGHT / 2 - 24 + 2);
      ctx.fillStyle = blink ? PALETTE.coral : PALETTE.amber;
      ctx.fillText('WARNING', GAME_WIDTH / 2, GAME_HEIGHT / 2 - 24);

      ctx.font = 'bold 10px "Press Start 2P", "Space Mono", monospace';
      ctx.fillStyle = PALETTE.cream;
      ctx.fillText('MOTHERSHIP APPROACHING', GAME_WIDTH / 2, GAME_HEIGHT / 2 + 8);

      // Subtle warning bars
      ctx.fillStyle = blink ? PALETTE.coral : PALETTE.amberDim;
      ctx.fillRect(48, GAME_HEIGHT / 2 - 46, GAME_WIDTH - 96, 3);
      ctx.fillRect(48, GAME_HEIGHT / 2 + 28, GAME_WIDTH - 96, 3);
    }

    ctx.restore();
  }
}
