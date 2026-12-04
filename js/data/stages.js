// ============================================================================
// Terrain Definitions, Enemy Archetypes & 3 Playable Stages (10x8 Compact Grid)
// ============================================================================

export const GRID_COLS = 10;
export const GRID_ROWS = 8;

export const TERRAIN = {
  plains: {
    id: 'plains',
    code: '.',
    name: 'Ash Plains',
    moveCost: 1,
    defBonus: 0,
    atkBonus: 0,
    avoBonus: 0,
    rangeBonus: 0,
    healPerTurn: 0,
    burnDmg: 0,
    passable: true,
    desc: 'Open terraced ground. Unimpeded footing.'
  },
  forest: {
    id: 'forest',
    code: 'F',
    name: 'Cinder Grove',
    moveCost: 2,
    defBonus: 2,
    atkBonus: 0,
    avoBonus: 15,
    rangeBonus: 0,
    healPerTurn: 0,
    burnDmg: 0,
    passable: true,
    desc: 'Dense canopy cover: +2 DEF, +15% AVO, costs 2 MOV.'
  },
  rock: {
    id: 'rock',
    code: 'R',
    name: 'High Ground',
    moveCost: 2,
    defBonus: 2,
    atkBonus: 2,
    avoBonus: 5,
    rangeBonus: 1,
    healPerTurn: 0,
    burnDmg: 0,
    passable: true,
    desc: 'Elevated basalt ridge: +2 ATK, +2 DEF, +1 Max Range for ranged attacks.'
  },
  wall: {
    id: 'wall',
    code: '#',
    name: 'Basalt Pillar',
    moveCost: 99,
    defBonus: 0,
    atkBonus: 0,
    avoBonus: 0,
    rangeBonus: 0,
    healPerTurn: 0,
    burnDmg: 0,
    passable: false,
    desc: 'Impassable obsidian cliff. Knocking foes into basalt deals +4 crash DMG.'
  },
  shrine: {
    id: 'shrine',
    code: 'S',
    name: 'Sacred Shrine',
    moveCost: 1,
    defBonus: 3,
    atkBonus: 0,
    avoBonus: 10,
    rangeBonus: 0,
    healPerTurn: 5,
    burnDmg: 0,
    passable: true,
    desc: 'Ancestral objective: +3 DEF, heals +5 HP/turn, awards +15 Charisma when held.'
  },
  ember: {
    id: 'ember',
    code: 'E',
    name: 'Smoldering Ash',
    moveCost: 1,
    defBonus: 0,
    atkBonus: 1,
    avoBonus: 0,
    rangeBonus: 0,
    healPerTurn: 0,
    burnDmg: 5,
    passable: true,
    desc: 'Scorching caldera ash: +1 ATK, but deals 5 burn DMG at turn start.'
  }
};

const CODE_TO_TERRAIN = Object.fromEntries(
  Object.values(TERRAIN).map((t) => [t.code, t.id])
);

export function parseStageGrid(rows) {
  return rows.map((rowStr, y) =>
    rowStr.split('').map((ch, x) => ({
      x,
      y,
      terrain: CODE_TO_TERRAIN[ch] || 'plains',
      shrineOwner: null // 'player' | 'enemy' | null
    }))
  );
}

export const ENEMY_TEMPLATES = {
  raider: {
    templateId: 'raider',
    name: 'Ash Raider',
    className: 'Brigand',
    glyph: 'RD',
    weaponType: 'physical',
    stats: { hp: 23, atk: 11, def: 4, mov: 4, minRange: 1, maxRange: 1, crit: 8 }
  },
  skirmisher: {
    templateId: 'skirmisher',
    name: 'Ridge Bowman',
    className: 'Archer',
    glyph: 'AR',
    weaponType: 'physical',
    stats: { hp: 20, atk: 12, def: 3, mov: 4, minRange: 2, maxRange: 2, crit: 14 }
  },
  shieldbearer: {
    templateId: 'shieldbearer',
    name: 'Basalt Brute',
    className: 'Heavy',
    glyph: 'HV',
    weaponType: 'physical',
    stats: { hp: 31, atk: 12, def: 8, mov: 3, minRange: 1, maxRange: 1, crit: 6 }
  },
  pyro_cultist: {
    templateId: 'pyro_cultist',
    name: 'Ember Acolyte',
    className: 'Pyromancer',
    glyph: 'EM',
    weaponType: 'magic',
    stats: { hp: 21, atk: 13, def: 3, mov: 4, minRange: 1, maxRange: 2, crit: 12 }
  },
  captain: {
    templateId: 'captain',
    name: 'Raider Captain Vorn',
    className: 'War Captain',
    glyph: 'CP',
    isBoss: true,
    weaponType: 'physical',
    stats: { hp: 38, atk: 15, def: 7, mov: 4, minRange: 1, maxRange: 1, crit: 16 }
  },
  ash_warden: {
    templateId: 'ash_warden',
    name: 'Ash Warden Torak',
    className: 'Siege Warden',
    glyph: 'AW',
    isBoss: true,
    weaponType: 'physical',
    stats: { hp: 44, atk: 16, def: 9, mov: 3, minRange: 1, maxRange: 1, crit: 14 }
  },
  warlord: {
    templateId: 'warlord',
    name: 'Obsidian Warlord Kaelen',
    className: 'Caldera Warlord',
    glyph: 'WL',
    isBoss: true,
    weaponType: 'physical',
    stats: { hp: 52, atk: 18, def: 9, mov: 4, minRange: 1, maxRange: 2, crit: 20 }
  }
};

export const STAGES = [
  {
    id: 'stage_1',
    index: 0,
    title: 'Border Raid',
    subtitle: 'Outskirts of Desa Kora',
    turnLimit: 6,
    deployCount: 8,
    winType: 'rout_or_seize',
    objectiveText: 'Rout all Raiders or seize the Watch Shrine (East) with a Candidate Leader',
    briefing:
      'Caldera raiders strike the eastern terrace at dusk. Lead Desa Kora’s newly assigned fighters to break the raid before ashfall escalates.',
    mapRows: [
      '..F..R..#.',
      '.F..R....S',
      '....#..F..',
      '..F....R..',
      '..R....F..',
      '....#.....',
      '.F....R.F.',
      '....F.....'
    ],
    playerSpawns: [
      { x: 1, y: 3 },
      { x: 1, y: 4 },
      { x: 2, y: 2 },
      { x: 2, y: 5 },
      { x: 0, y: 2 },
      { x: 0, y: 5 },
      { x: 1, y: 1 },
      { x: 1, y: 6 }
    ],
    enemies: [
      { template: 'raider', x: 6, y: 2 },
      { template: 'raider', x: 6, y: 5 },
      { template: 'skirmisher', x: 7, y: 3 },
      { template: 'shieldbearer', x: 7, y: 1 },
      { template: 'pyro_cultist', x: 8, y: 6 },
      { template: 'captain', x: 8, y: 2 }
    ]
  },
  {
    id: 'stage_2',
    index: 1,
    title: 'Shrine Defense',
    subtitle: 'Heart of the Sacred Grove',
    turnLimit: 7,
    deployCount: 10,
    winType: 'rout_or_defend',
    objectiveText: 'Defeat the Ash Warden & forces, or hold the Central Shrine until Turn 7',
    briefing:
      'Raider reinforcements converge on the ancestral hearth. Hold the Central Sacred Shrine, protect wounded villagers, and prove who deserves the staff.',
    mapRows: [
      '...R..F...',
      '.F..#...R.',
      '....F..F..',
      '.R..S..#..',
      '..#..S..R.',
      '..F..F....',
      '.R...#..F.',
      '...F..R...'
    ],
    playerSpawns: [
      { x: 4, y: 3 },
      { x: 5, y: 4 },
      { x: 3, y: 3 },
      { x: 4, y: 4 },
      { x: 5, y: 3 },
      { x: 3, y: 4 },
      { x: 4, y: 2 },
      { x: 5, y: 5 },
      { x: 2, y: 3 },
      { x: 6, y: 4 }
    ],
    enemies: [
      { template: 'raider', x: 0, y: 1 },
      { template: 'skirmisher', x: 1, y: 6 },
      { template: 'shieldbearer', x: 8, y: 1 },
      { template: 'raider', x: 9, y: 3 },
      { template: 'pyro_cultist', x: 9, y: 6 },
      { template: 'skirmisher', x: 6, y: 0 },
      { template: 'raider', x: 3, y: 7 },
      { template: 'ash_warden', x: 8, y: 5 }
    ]
  },
  {
    id: 'stage_3',
    index: 2,
    title: 'Final Trial',
    subtitle: 'The Ashen Caldera',
    turnLimit: 8,
    deployCount: 12,
    winType: 'boss_or_seize',
    objectiveText: 'Slay Warlord Kaelen or seize the Northern Crown Shrine (Top Center)',
    briefing:
      'At the caldera rim stands Warlord Kaelen. Every strike, rescue, and shrine claim now decides the next Chieftain of Desa Kora.',
    mapRows: [
      '..#..S..#.',
      '.RE....ER.',
      '...F...F..',
      '.S..#.#..S',
      '..R.....R.',
      '.F..E.E..F',
      '..........',
      '..F....F..'
    ],
    playerSpawns: [
      { x: 4, y: 6 },
      { x: 5, y: 6 },
      { x: 3, y: 6 },
      { x: 6, y: 6 },
      { x: 2, y: 6 },
      { x: 7, y: 6 },
      { x: 4, y: 7 },
      { x: 5, y: 7 },
      { x: 3, y: 7 },
      { x: 6, y: 7 },
      { x: 1, y: 6 },
      { x: 8, y: 6 }
    ],
    enemies: [
      { template: 'warlord', x: 5, y: 0 },
      { template: 'shieldbearer', x: 4, y: 1 },
      { template: 'shieldbearer', x: 6, y: 1 },
      { template: 'skirmisher', x: 1, y: 1 },
      { template: 'skirmisher', x: 8, y: 1 },
      { template: 'pyro_cultist', x: 3, y: 2 },
      { template: 'pyro_cultist', x: 6, y: 2 },
      { template: 'raider', x: 1, y: 3 },
      { template: 'raider', x: 8, y: 3 }
    ]
  }
];
