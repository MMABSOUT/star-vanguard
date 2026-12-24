// Star Vanguard — Procedural pixel-art sprite matrices rendered to offscreen canvases.
// Zero external assets. Crisp integer scaling only.

import { PALETTE, POWERUP_TYPES } from './constants.js';

const COLOR_MAP = Object.freeze({
  '.': null,
  W: PALETTE.cream,
  w: PALETTE.white,
  D: PALETTE.creamDim,
  A: PALETTE.amber,
  a: PALETTE.amberDim,
  R: PALETTE.coral,
  r: PALETTE.coralDim,
  M: PALETTE.mint,
  m: PALETTE.mintDim,
  C: PALETTE.cyan,
  c: PALETTE.cyanDim,
  S: PALETTE.slate,
  s: PALETTE.slateDim,
  H: PALETTE.hullMid,
  h: PALETTE.hullDark,
});

// All sprites strictly symmetric where appropriate, with clean integer scaling.
export const SPRITE_MATRICES = Object.freeze({
  // Player starfighter — 15x14 (scale 2 -> 30x28), thruster frames add bottom flame
  player_0: [
    '.......w.......',
    '.......W.......',
    '......WCW......',
    '......WCW......',
    '.....WWcWW.....',
    '.R...WSWSW...R.',
    '.W...WWWWW...W.',
    '.W..WWHWHWW..W.',
    '.W.WWWRWRWWW.W.',
    'WWWWWWRWRWWWWWW',
    'WWHWWWSWSWWHWWW',
    'W.W...a.a...W.W',
    '......A.A......',
    '.......a.......',
    '...............',
    '...............',
  ],
  player_1: [
    '.......w.......',
    '.......W.......',
    '......WCW......',
    '......WCW......',
    '.....WWcWW.....',
    '.R...WSWSW...R.',
    '.W...WWWWW...W.',
    '.W..WWHWHWW..W.',
    '.W.WWWRWRWWW.W.',
    'WWWWWWRWRWWWWWW',
    'WWHWWWSWSWWHWWW',
    'W.W...A.A...W.W',
    '......w.w......',
    '......A.A......',
    '.......a.......',
    '...............',
  ],
  player_2: [
    '.......w.......',
    '.......W.......',
    '......WCW......',
    '......WCW......',
    '.....WWcWW.....',
    '.R...WSWSW...R.',
    '.W...WWWWW...W.',
    '.W..WWHWHWW..W.',
    '.W.WWWRWRWWW.W.',
    'WWWWWWRWRWWWWWW',
    'WWHWWWSWSWWHWWW',
    'W.W...w.w...W.W',
    '......A.A......',
    '......A.A......',
    '......a.a......',
    '.......a.......',
  ],

  // Alien 1: SCOUT (cyan/cream agile drone) — 13x10 (scale 2 -> 26x20)
  scout_0: [
    '....C...C....',
    '.....C.C.....',
    '...cCCCCCc...',
    '..CCWCCCWCC..',
    '.CCCCCCCCCCC.',
    'C.CCWWWWWCC.C',
    'C.c.c...c.c.C',
    '....C...C....',
    '...c.....c...',
    '.............',
  ],
  scout_1: [
    '...C.....C...',
    '....C...C....',
    '...cCCCCCc...',
    '..CCWCCCWCC..',
    '.CCCCCCCCCCC.',
    '.CCCWWWWWCCC.',
    '..c.c...c.c..',
    'C...C...C...C',
    'C..c.....c..C',
    '.............',
  ],

  // Alien 2: STRIKER (amber/cream winged interceptor) — 13x11 (scale 2 -> 26x22)
  striker_0: [
    '..A.......A..',
    '.aAA.....AAa.',
    '..AAAAAAAAA..',
    '.AAWWAAAWWAA.',
    'AAAaAAAAAaAAA',
    'AA.AAWWWAA.AA',
    'A..A.AAA.A..A',
    'a...a...a...a',
    '...A.....A...',
    '.............',
    '.............',
  ],
  striker_1: [
    '....A...A....',
    '...AA...AA...',
    '..AAAAAAAAA..',
    '.AAWWAAAWWAA.',
    'AAAaAAAAAaAAA',
    'aA.AAWWWAA.Aa',
    'A..A.AAA.A..A',
    'A..a.....a..A',
    '.a..A...A..a.',
    '.............',
    '.............',
  ],

  // Alien 3: COMMANDER (coral/amber heavy beetle escort, 2 HP) — 15x11 (scale 2 -> 30x22)
  commander_0: [
    '...M.......M...',
    '....R.AAA.R....',
    '..rRRRRRRRRRr..',
    '.RRRWWWRWWWRRR.',
    'RRRRAARARARRRRR',
    'RR.RRRRRRRRR.RR',
    'R..R.aRRRa.R..R',
    '...r..A.A..r...',
    '..R..a...a..R..',
    '...............',
    '...............',
  ],
  commander_1: [
    '..M.........M..',
    '...RR.AAA.RR...',
    '..rRRRRRRRRRr..',
    '.RRRWWWRWWWRRR.',
    'RRRRAARARARRRRR',
    'rR.RRRRRRRRR.Rr',
    'R..R.aRRRa.R..R',
    '.R.r..A.A..r.R.',
    '....a.....a....',
    '...............',
    '...............',
  ],
  // Damaged commander (1 HP left — cracked amber/mint plating)
  commander_dmg_0: [
    '...S.......S...',
    '....r.ARA.r....',
    '..sRrRRRRRrRs..',
    '.RrRWWWRWWWrRR.',
    'RRRRAAR.RArRRRR',
    'RR.RrRRSRRrR.RR',
    'R..R.aRRRa.R..R',
    '...r..a.a..r...',
    '..R..s...s..R..',
    '...............',
    '...............',
  ],
  commander_dmg_1: [
    '..S.........S..',
    '...rr.ARA.rr...',
    '..sRrRRRRRrRs..',
    '.RrRWWWRWWWrRR.',
    'RRRRAAR.RArRRRR',
    'rR.RrRRSRRrR.Rr',
    'R..R.aRRRa.R..R',
    '.R.r..a.a..r.R.',
    '....s.....s....',
    '...............',
    '...............',
  ],

  // Boss Mothership Hull — 44x20 (scale 3 -> 132x60)
  boss_hull: [
    '...............sSSSSSSSSSSSSs...............',
    '.............sSSHHHHHHHHHHHHSSs.............',
    '...........sSHHHWWWWWWWWWWWWWHHSs...........',
    '.........sSHHHSSHHHHHHHHHHHHSSHHHSs.........',
    '.......sSHHHSSsRRRRRRRRRRRRRRsSSHHHSs.......',
    '.....sSHHHSSsrrHHHHHHHHHHHHHHrrsSSHHHSs.....',
    '...sSHHHSSsHHHhssHHHHHHHHHHsshHHHsSSHHHSs...',
    '..sSHHHSSsHHHh...sHHHHHHHHs...hHHHsSSHHHSs..',
    '.sSHHSSssHHHHs...h........h...sHHHHssSSHHHs.',
    '.SHHSSsHHHHHHs..h..........h..sHHHHHHsSSHHHS',
    '.SHHSsHHAAHHHs..h..........h..sHHHAAHHsSSHHS',
    '.SHHSSsHHHHHHs..h..........h..sHHHHHHsSSHHHS',
    '..SHHSSsHHsHHs...h........h...sHHsHHsSSHHHS.',
    '..sSHHSSssHsHs...sHHHHHHHHs...sHsHssSSHHHs..',
    '...sSHHHSSsssHh..sshHHHHhss..hHsssSSHHHSs...',
    '.....sSSHHHSsSHHhhsssssssshhHHSsSHHHSSs.....',
    '.......ssSSSs.sSHHHssSSssHHHSs.sSSSss.......',
    '..........ss...ssSSs.ss.sSSss...ss..........',
    '.................s........s.................',
    '............................................',
  ],

  // Boss Wing Turret (alive, 2 frames) — 9x10 (scale 3 -> 27x30)
  boss_turret_0: [
    '..sSSSs..',
    '.sSHHHSs.',
    'sSHHRHHSs',
    'SHHAAAHHS',
    'SHHARAHHS',
    'sSHHHHHSs',
    '.sSSASSs.',
    '..sRARs..',
    '..sRrRs..',
    '...a.a...',
  ],
  boss_turret_1: [
    '..sSSSs..',
    '.sSHHHSs.',
    'sSHHRHHSs',
    'SHHAAAHHS',
    'SHHwRAHHS',
    'sSHHHHHSs',
    '.sSSwSSs.',
    '..sRARs..',
    '..sRwRs..',
    '...A.A...',
  ],
  // Destroyed turret crater
  boss_turret_dead: [
    '..s...s..',
    '.s.hh..s.',
    '.h.DDh.s.',
    's.hhhh..s',
    '.h.hh.h..',
    '.s..h..s.',
    '..s..s...',
    '.........',
    '.........',
    '.........',
  ],

  // Boss glowing core (2 healthy frames + 2 enraged frames) — 10x6 (scale 3 -> 30x18)
  boss_core_0: [
    '..aAAAAa..',
    '.AAMMMMAA.',
    'AAMwwwwMAA',
    'AAMwwwwMAA',
    '.AAMMMMAA.',
    '..aAAAAa..',
  ],
  boss_core_1: [
    '..AAAAAA..',
    '.AMwMMwMA.',
    'AMwAAAAwMA',
    'AMwAAAAwMA',
    '.AMwMMwMA.',
    '..AAAAAA..',
  ],
  boss_core_angry_0: [
    '..rRRRRr..',
    '.RRAAAARR.',
    'RRAwwwwARR',
    'RRAwwwwARR',
    '.RRAAAARR.',
    '..rRRRRr..',
  ],
  boss_core_angry_1: [
    '..RWWWWw..',
    '.RwRRRRwR.',
    'RwRAAAAwRR',
    'RwRAAAAwRR',
    '.RwRRRRwR.',
    '..wWWWWR..',
  ],

  // Player primary bullet — 3x10 (scale 2 -> 6x20)
  bullet_player: [
    '.w.',
    'wWw',
    'CMC',
    'CMC',
    'CMC',
    'cMc',
    'c.c',
    '.C.',
    '.c.',
    '...',
  ],

  // Player spread bullet — 4x8 (scale 2 -> 8x16)
  bullet_spread: [
    '.ww.',
    'wAAw',
    'AWWA',
    'aAAa',
    '.AA.',
    '.aa.',
    '....',
    '....',
  ],

  // Enemy zigzag plasma bolt — 5x9 (scale 2 -> 10x18)
  bullet_enemy_0: [
    '..R..',
    '.RWR.',
    'RAA..',
    '.RWR.',
    '..RAA',
    '.RWR.',
    'RA...',
    '.R...',
    '.....',
  ],
  bullet_enemy_1: [
    '..R..',
    '.RWR.',
    '..AAR',
    '.RWR.',
    'AAR..',
    '.RWR.',
    '...AR',
    '...R.',
    '.....',
  ],

  // Boss orb bullet — 6x6 (scale 2 -> 12x12)
  bullet_boss_0: [
    '.rRRr.',
    'rAAAAa',
    'RAwwAR',
    'RAwwAR',
    'aAAAAr',
    '.rRRr.',
  ],
  bullet_boss_1: [
    '.aAAa.',
    'aRRRRr',
    'ARwwRA',
    'ARwwRA',
    'rRRRRA',
    '.aAAa.',
  ],

  // Power-up icons — 11x11 (scale 2 -> 22x22)
  [`powerup_${POWERUP_TYPES.RAPID}`]: [
    '..AAAAAAA..',
    '.ADDDDDDDA.',
    'AD...ww..DA',
    'AD..ww...DA',
    'AD.wwAA..DA',
    'AD.AAAAA.DA',
    'AD...AA..DA',
    'AD..ww...DA',
    'AD.ww....DA',
    '.ADDDDDDDA.',
    '..AAAAAAA..',
  ],
  [`powerup_${POWERUP_TYPES.SPREAD}`]: [
    '..CCCCCCC..',
    '.CDDDDDDDC.',
    'CD.w...w.DC',
    'CD..cwc..DC',
    'CD.c.w.c.DC',
    'CD...w...DC',
    'CD..CwC..DC',
    'CD...w...DC',
    'CD...C...DC',
    '.CDDDDDDDC.',
    '..CCCCCCC..',
  ],
  [`powerup_${POWERUP_TYPES.SHIELD}`]: [
    '..MMMMMMM..',
    '.MDDDDDDDM.',
    'MD..www..DM',
    'MD.wMMMw.DM',
    'MD.wMWMw.DM',
    'MD.wMMMw.DM',
    'MD..wMw..DM',
    'MD...w...DM',
    'MD...M...DM',
    '.MDDDDDDDM.',
    '..MMMMMMM..',
  ],
  [`powerup_${POWERUP_TYPES.LIFE}`]: [
    '..RRRRRRR..',
    '.RDDDDDDDR.',
    'RD.RR.RR.DR',
    'RDRwRRRwRDR',
    'RDRRRRRRRDR',
    'RDRRwRwRRDR',
    'RD.RRRRR.DR',
    'RD..RRR..DR',
    'RD...R...DR',
    '.RDDDDDDDR.',
    '..RRRRRRR..',
  ],
});

const SPRITE_SCALES = Object.freeze({
  player_0: 2,
  player_1: 2,
  player_2: 2,
  scout_0: 2,
  scout_1: 2,
  striker_0: 2,
  striker_1: 2,
  commander_0: 2,
  commander_1: 2,
  commander_dmg_0: 2,
  commander_dmg_1: 2,
  boss_hull: 3,
  boss_turret_0: 3,
  boss_turret_1: 3,
  boss_turret_dead: 3,
  boss_core_0: 3,
  boss_core_1: 3,
  boss_core_angry_0: 3,
  boss_core_angry_1: 3,
  bullet_player: 2,
  bullet_spread: 2,
  bullet_enemy_0: 2,
  bullet_enemy_1: 2,
  bullet_boss_0: 2,
  bullet_boss_1: 2,
  [`powerup_${POWERUP_TYPES.RAPID}`]: 2,
  [`powerup_${POWERUP_TYPES.SPREAD}`]: 2,
  [`powerup_${POWERUP_TYPES.SHIELD}`]: 2,
  [`powerup_${POWERUP_TYPES.LIFE}`]: 2,
});

function renderMatrixToCanvas(matrix, scale, solidColor = null) {
  const rows = matrix.length;
  const cols = matrix[0].length;
  const canvas = document.createElement('canvas');
  canvas.width = cols * scale;
  canvas.height = rows * scale;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  for (let r = 0; r < rows; r++) {
    const line = matrix[r];
    for (let c = 0; c < cols; c++) {
      const ch = line[c];
      const color = COLOR_MAP[ch];
      if (!color) continue;
      ctx.fillStyle = solidColor || color;
      ctx.fillRect(c * scale, r * scale, scale, scale);
    }
  }
  return canvas;
}

/**
 * Renders all procedural pixel-art matrices into offscreen canvases with integer scaling.
 * Returns null safely in non-DOM (Node) environments.
 */
export function createSpriteBank() {
  if (typeof document === 'undefined' || !document.createElement) {
    return null;
  }

  const sprites = {};
  const flashSprites = {};

  for (const [name, matrix] of Object.entries(SPRITE_MATRICES)) {
    const scale = SPRITE_SCALES[name] || 2;
    const canvas = renderMatrixToCanvas(matrix, scale);
    sprites[name] = {
      canvas,
      w: canvas.width,
      h: canvas.height,
      scale,
    };

    // Pre-generate crisp white hit-flash masks for damageable enemies/boss parts
    if (
      name.startsWith('scout_') ||
      name.startsWith('striker_') ||
      name.startsWith('commander_') ||
      name === 'boss_hull' ||
      name.startsWith('boss_turret_') ||
      name.startsWith('boss_core_')
    ) {
      flashSprites[name] = renderMatrixToCanvas(matrix, scale, PALETTE.white);
    }
  }

  // Replace dark power-up badge interiors with translucent panel fill via direct draw
  for (const type of Object.values(POWERUP_TYPES)) {
    const key = `powerup_${type}`;
    const entry = sprites[key];
    if (!entry) continue;
    const matrix = SPRITE_MATRICES[key];
    const scale = entry.scale;
    const ctx = entry.canvas.getContext('2d');
    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix[r].length; c++) {
        if (matrix[r][c] === 'D') {
          ctx.fillStyle = PALETTE.panel;
          ctx.fillRect(c * scale, r * scale, scale, scale);
        }
      }
    }
  }

  return { sprites, flashSprites };
}

/**
 * Draws a pre-rendered sprite centered at (x, y) using integer pixel snapping.
 */
export function drawSprite(ctx, bank, name, x, y, options = {}) {
  if (!bank || !ctx) return;
  const entry = bank.sprites[name];
  if (!entry) return;

  const { flash = false, alpha = 1, rotation = 0, scaleX = 1, scaleY = 1 } = options;
  const img = flash && bank.flashSprites[name] ? bank.flashSprites[name] : entry.canvas;

  const drawX = Math.round(x);
  const drawY = Math.round(y);

  ctx.save();
  if (alpha !== 1) ctx.globalAlpha = alpha;
  if (rotation !== 0 || scaleX !== 1 || scaleY !== 1) {
    ctx.translate(drawX, drawY);
    if (rotation !== 0) ctx.rotate(rotation);
    if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);
    ctx.drawImage(img, Math.round(-entry.w / 2), Math.round(-entry.h / 2));
  } else {
    ctx.drawImage(img, Math.round(drawX - entry.w / 2), Math.round(drawY - entry.h / 2));
  }
  ctx.restore();
}
