// Star Vanguard — Shared constants, palette, state enums, and wave/enemy configs.

export const GAME_WIDTH = 480;
export const GAME_HEIGHT = 640;

export const FIXED_DT = 1 / 60;
export const MAX_FRAME_DT = 0.05;

export const PALETTE = Object.freeze({
  bg: '#0c0e11',        // Warm charcoal CRT glass
  bgDeep: '#080a0d',
  panel: '#151920',     // Dim arcade panel
  cream: '#f2f0e4',     // Phosphor cream
  creamDim: '#b8b5a7',
  white: '#fffdf5',
  amber: '#ffb338',     // Classic amber phosphor
  amberDim: '#a86f18',
  coral: '#ff4e42',     // Arcade coral red
  coralDim: '#a62d25',
  mint: '#3ce8a4',      // Crisp CRT mint
  mintDim: '#1e8a60',
  cyan: '#4fd1ff',      // Cool CRT cyan
  cyanDim: '#247c9e',
  slate: '#7a828c',     // Neutral steel slate
  slateDim: '#3d444d',
  hullDark: '#1d222a',
  hullMid: '#2d3440',
});

export const STATES = Object.freeze({
  TITLE: 'TITLE',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  GAME_OVER: 'GAME_OVER',
});

export const POWERUP_TYPES = Object.freeze({
  RAPID: 'RAPID',
  SPREAD: 'SPREAD',
  SHIELD: 'SHIELD',
  LIFE: 'LIFE',
});

export const PLAYER_CONFIG = Object.freeze({
  speed: 270,
  width: 30,
  height: 32,
  hitboxW: 16,
  hitboxH: 18,
  bottomY: GAME_HEIGHT - 56,
  sideMargin: 24,
  startingLives: 3,
  maxLives: 6,
  fireCooldown: 0.24,
  rapidFireCooldown: 0.11,
  bulletSpeed: 560,
  spreadAngle: 0.22,
  invulnDuration: 2.2,
  shieldHitInvuln: 1.0,
  extraLifeThresholds: Object.freeze([15000, 40000]),
  respawnDelay: 0.55,
  gameOverDelay: 1.0,
});

export const POWERUP_CONFIG = Object.freeze({
  fallSpeed: 108,
  width: 22,
  height: 22,
  rapidDuration: 8.5,
  spreadDuration: 9.5,
  baseDropChance: 0.13,
  diveBonusDropChance: 0.08,
  labels: Object.freeze({
    [POWERUP_TYPES.RAPID]: 'RAPID!',
    [POWERUP_TYPES.SPREAD]: 'SPREAD!',
    [POWERUP_TYPES.SHIELD]: 'SHIELD!',
    [POWERUP_TYPES.LIFE]: '1UP!',
  }),
  colors: Object.freeze({
    [POWERUP_TYPES.RAPID]: PALETTE.amber,
    [POWERUP_TYPES.SPREAD]: PALETTE.cyan,
    [POWERUP_TYPES.SHIELD]: PALETTE.mint,
    [POWERUP_TYPES.LIFE]: PALETTE.coral,
  }),
  // Relative drop weights (LIFE is rare unless player is low on lives)
  weights: Object.freeze([
    { type: POWERUP_TYPES.RAPID, weight: 34 },
    { type: POWERUP_TYPES.SPREAD, weight: 34 },
    { type: POWERUP_TYPES.SHIELD, weight: 24 },
    { type: POWERUP_TYPES.LIFE, weight: 8 },
  ]),
});

export const COMBO_CONFIG = Object.freeze({
  maxMultiplier: 8,
  hitsPerStep: 2,
  decaySeconds: 2.6,
});

export const ENEMY_TYPES = Object.freeze({
  SCOUT: 'SCOUT',
  STRIKER: 'STRIKER',
  COMMANDER: 'COMMANDER',
});

export const ENEMY_CONFIGS = Object.freeze({
  [ENEMY_TYPES.SCOUT]: Object.freeze({
    type: ENEMY_TYPES.SCOUT,
    hp: 1,
    score: 100,
    diveScore: 200,
    width: 26,
    height: 20,
    hitboxW: 22,
    hitboxH: 16,
    color: PALETTE.cyan,
    explosionSize: 'small',
  }),
  [ENEMY_TYPES.STRIKER]: Object.freeze({
    type: ENEMY_TYPES.STRIKER,
    hp: 1,
    score: 150,
    diveScore: 300,
    width: 26,
    height: 22,
    hitboxW: 22,
    hitboxH: 18,
    color: PALETTE.amber,
    explosionSize: 'small',
  }),
  [ENEMY_TYPES.COMMANDER]: Object.freeze({
    type: ENEMY_TYPES.COMMANDER,
    hp: 2,
    score: 300,
    diveScore: 600,
    width: 30,
    height: 22,
    hitboxW: 26,
    hitboxH: 18,
    color: PALETTE.coral,
    explosionSize: 'large',
  }),
});

export const BOSS_CONFIG = Object.freeze({
  width: 132,
  height: 60,
  hitboxW: 112,
  hitboxH: 48,
  coreHitboxW: 52,
  coreHitboxH: 38,
  turretOffsetX: 46,
  turretOffsetY: 22,
  turretHitboxW: 24,
  turretHitboxH: 24,
  targetY: 124,
  baseCoreHp: 34,
  coreHpPerTier: 18,
  baseTurretHp: 10,
  turretHpPerTier: 5,
  coreScore: 2500,
  turretScore: 800,
  sweepMargin: 78,
  baseSweepSpeed: 58,
  bulletSpeed: 215,
});

export const FORMATION_LAYOUT = Object.freeze({
  cellX: 38,
  cellY: 36,
  topY: 98,
  maxAmplitude: 50,
  edgeMargin: 28,
});

export function isBossWave(wave) {
  return wave > 0 && wave % 3 === 0;
}

export function getWaveConfig(wave) {
  const safeWave = Math.max(1, Math.floor(wave));
  const boss = isBossWave(safeWave);
  const tier = Math.floor((safeWave - 1) / 3);
  const cycle = (safeWave - 1) % 3;

  // Non-boss wave rows escalate gently from 4 rows (W1) to 5 rows (W2+)
  const rows = safeWave === 1
    ? [
        ENEMY_TYPES.COMMANDER,
        ENEMY_TYPES.STRIKER,
        ENEMY_TYPES.SCOUT,
        ENEMY_TYPES.SCOUT,
      ]
    : [
        ENEMY_TYPES.COMMANDER,
        ENEMY_TYPES.STRIKER,
        ENEMY_TYPES.STRIKER,
        ENEMY_TYPES.SCOUT,
        ENEMY_TYPES.SCOUT,
      ];

  const cols = safeWave === 1 ? 8 : Math.min(10, 8 + Math.min(2, tier + (cycle >= 1 ? 1 : 0)));

  return {
    wave: safeWave,
    tier,
    isBoss: boss,
    cols,
    rows,
    marchSpeed: Math.min(92, 34 + (safeWave - 1) * 6),
    enemyFireInterval: Math.max(0.45, 1.55 - (safeWave - 1) * 0.1),
    enemyBulletSpeed: Math.min(340, 200 + (safeWave - 1) * 14),
    diveInterval: Math.max(1.35, 3.6 - (safeWave - 1) * 0.22),
    maxSimultaneousDivers: Math.min(4, 1 + Math.floor(safeWave / 2)),
    pairDiveChance: Math.min(0.65, 0.2 + (safeWave - 1) * 0.07),
    diveSpeed: Math.min(330, 215 + (safeWave - 1) * 12),
    baseTempo: Math.min(176, 98 + (safeWave - 1) * 7),
    maxTempo: Math.min(220, 178 + tier * 10),
    waveClearBonus: 400 + safeWave * 150,
    bossCoreHp: BOSS_CONFIG.baseCoreHp + tier * BOSS_CONFIG.coreHpPerTier,
    bossTurretHp: BOSS_CONFIG.baseTurretHp + tier * BOSS_CONFIG.turretHpPerTier,
    bossSweepSpeed: Math.min(126, BOSS_CONFIG.baseSweepSpeed + tier * 16),
    bossBulletSpeed: Math.min(320, BOSS_CONFIG.bulletSpeed + tier * 20),
  };
}
