// ============================================================================
// Desa Kora Roster (16 Villagers, 4 Candidate Leaders) & 8 Core Classes
// Mandatory Rule: Every one of the 8 core classes must hold exactly 2 villagers.
// ============================================================================

export const REQUIRED_PER_CLASS = 2;

export const CLASSES = {
  vanguard: {
    id: 'vanguard',
    name: 'Vanguard',
    role: 'Spear & Shield',
    glyph: 'VG',
    weaponType: 'physical',
    supportType: null,
    stats: { hp: 34, atk: 12, def: 8, mov: 4, minRange: 1, maxRange: 1, crit: 10 },
    skill: {
      name: 'Shield Bash',
      cooldown: 2,
      kind: 'attack',
      bonusDmg: 3,
      knockback: 1,
      desc: 'Heavy thrust (+3 DMG) that knocks target back 1 tile (+4 crash DMG into walls/units).'
    }
  },
  blademaster: {
    id: 'blademaster',
    name: 'Blademaster',
    role: 'Ash Kris Duelist',
    glyph: 'BM',
    weaponType: 'physical',
    supportType: null,
    stats: { hp: 28, atk: 15, def: 5, mov: 5, minRange: 1, maxRange: 1, crit: 25 },
    skill: {
      name: 'Ash Cleave',
      cooldown: 2,
      kind: 'attack',
      bonusDmg: 5,
      bonusCrit: 30,
      desc: 'Blazing crescent cut dealing +5 DMG with +30% CRIT chance.'
    }
  },
  ranger: {
    id: 'ranger',
    name: 'Ranger',
    role: 'Terrace Longbow',
    glyph: 'RG',
    weaponType: 'physical',
    supportType: null,
    stats: { hp: 26, atk: 13, def: 4, mov: 4, minRange: 2, maxRange: 3, crit: 22 },
    skill: {
      name: 'Pinning Volley',
      cooldown: 2,
      kind: 'attack',
      bonusDmg: 4,
      slowTurns: 1,
      desc: 'Piercing shot (+4 DMG) that pins the target (-2 MOV next turn).'
    }
  },
  pyromancer: {
    id: 'pyromancer',
    name: 'Pyromancer',
    role: 'Cinder Staff',
    glyph: 'PY',
    weaponType: 'magic',
    supportType: null,
    stats: { hp: 25, atk: 14, def: 4, mov: 4, minRange: 1, maxRange: 2, crit: 15 },
    skill: {
      name: 'Cinder Burst',
      cooldown: 3,
      kind: 'attack',
      bonusDmg: 3,
      splashDmg: 6,
      desc: 'Armor-piercing ember blast (+3 DMG) splashing 6 fire DMG to adjacent foes.'
    }
  },
  warden: {
    id: 'warden',
    name: 'Warden',
    role: 'Basalt Halberd',
    glyph: 'WD',
    weaponType: 'physical',
    supportType: 'guard',
    stats: { hp: 38, atk: 11, def: 10, mov: 3, minRange: 1, maxRange: 1, crit: 8 },
    skill: {
      name: 'Bulwark Vow',
      cooldown: 2,
      kind: 'self_or_ally',
      guardDef: 5,
      desc: 'Fortifies self and adjacent allies with +5 DEF until next turn (+10 Charisma).'
    }
  },
  strider: {
    id: 'strider',
    name: 'Strider',
    role: 'Ridge Runner',
    glyph: 'ST',
    weaponType: 'physical',
    supportType: null,
    stats: { hp: 27, atk: 13, def: 5, mov: 6, minRange: 1, maxRange: 1, crit: 18 },
    skill: {
      name: 'Gale Strike',
      cooldown: 2,
      kind: 'attack',
      bonusDmg: 4,
      knockback: 1,
      grantEvasion: true,
      desc: 'Lunging strike (+4 DMG, knockback 1) leaving Strider braced (+25% AVO).'
    }
  },
  mender: {
    id: 'mender',
    name: 'Mender',
    role: 'Shrine Healer',
    glyph: 'MD',
    weaponType: 'magic',
    supportType: 'heal',
    stats: { hp: 26, atk: 10, def: 5, mov: 4, minRange: 1, maxRange: 2, crit: 10 },
    skill: {
      name: 'Sacred Mend',
      cooldown: 1,
      kind: 'heal',
      healAmount: 16,
      desc: 'Restores 16 HP to an ally within 2 tiles & clears slows (+12 Rescue Charisma).'
    }
  },
  tactician: {
    id: 'tactician',
    name: 'Tactician',
    role: 'War Horn & Banner',
    glyph: 'TC',
    weaponType: 'physical',
    supportType: 'rally',
    stats: { hp: 29, atk: 11, def: 6, mov: 4, minRange: 1, maxRange: 2, crit: 12 },
    skill: {
      name: 'Warhorn Rally',
      cooldown: 2,
      kind: 'rally',
      rallyAtk: 4,
      rallyMov: 1,
      desc: 'Rallies target ally & adjacent allies (+4 ATK, +1 MOV, -1 Skill CD).'
    }
  }
};

export const CLASS_LIST = Object.values(CLASSES);

export const CANDIDATE_AURAS = {
  leader_1: {
    id: 'atk',
    name: 'Blaze of Resolve',
    short: '+4 ATK · +10% CRIT (2 tiles)',
    radius: 2,
    color: '#F28C28',
    atkBonus: 4,
    critBonus: 10,
    coronationTitle: 'Chieftain of the Iron Hearth',
    endingSummary:
      'Raka Senjaya claims the ash staff by martial valor. Desa Kora fortifies its basalt ridges into an unbreakable highland citadel, feared by raiders across the caldera.'
  },
  leader_2: {
    id: 'mov',
    name: 'Gale Stride',
    short: '+1 MOV · +12% AVO (2 tiles)',
    radius: 2,
    color: '#0FA373',
    movBonus: 1,
    avoBonus: 12,
    coronationTitle: 'Chieftain of the Swift Wind',
    endingSummary:
      'Nadia Kirana unites the terrace runners and border scouts. Under her swift leadership, Desa Kora opens new highland trade paths and outmaneuvers every threat before it reaches the fields.'
  },
  leader_3: {
    id: 'def',
    name: 'Hearthguard',
    short: '+4 DEF · +3 HP/turn (2 tiles)',
    radius: 2,
    color: '#C5A45D',
    defBonus: 4,
    regenBonus: 3,
    coronationTitle: 'Chieftain of the Enduring Stone',
    endingSummary:
      'Bima Darmawan ascends with the unwavering devotion of the families he shielded. Desa Kora rebuilds its shrines in carved stone, entering a quiet golden age of shelter and harvests.'
  },
  leader_4: {
    id: 'cd',
    name: 'Sacred Resonance',
    short: '-1 Skill CD/turn · +20% Skill Power',
    radius: 2,
    color: '#E6B873',
    cdReduction: 1,
    skillPowerMult: 1.2,
    coronationTitle: 'Chieftain of the Ash Oracle',
    endingSummary:
      'Sari Wulandari inherits the shrine flames with wisdom beyond steel. The village weaves ancient caldera rituals with disciplined tactics, becoming a beacon of counsel for neighboring valleys.'
  }
};

export const VILLAGERS_BASE = [
  // 4 Candidate Leaders (Leader 1–4)
  {
    id: 'leader_1',
    name: 'Raka Senjaya',
    epithet: 'Candidate I · The Iron Ember',
    isLeader: true,
    leaderIndex: 1,
    squadLeaderId: 'leader_1',
    preferredClass: 'blademaster',
    trait: '+2 ATK in melee',
    bonus: { atk: 2, hp: 2 }
  },
  {
    id: 'leader_2',
    name: 'Nadia Kirana',
    epithet: 'Candidate II · The Wind Runner',
    isLeader: true,
    leaderIndex: 2,
    squadLeaderId: 'leader_2',
    preferredClass: 'strider',
    trait: '+8% CRIT · nimble footing',
    bonus: { crit: 8, hp: 1 }
  },
  {
    id: 'leader_3',
    name: 'Bima Darmawan',
    epithet: 'Candidate III · The Stone Hearth',
    isLeader: true,
    leaderIndex: 3,
    squadLeaderId: 'leader_3',
    preferredClass: 'warden',
    trait: '+2 DEF · +3 HP',
    bonus: { def: 2, hp: 3 }
  },
  {
    id: 'leader_4',
    name: 'Sari Wulandari',
    epithet: 'Candidate IV · The Ash Oracle',
    isLeader: true,
    leaderIndex: 4,
    squadLeaderId: 'leader_4',
    preferredClass: 'pyromancer',
    trait: '+2 ATK · arcane focus',
    bonus: { atk: 2, crit: 5 }
  },

  // 12 Regular Villagers (3 per Candidate Squad by default)
  {
    id: 'v_05',
    name: 'Taro Wijaya',
    epithet: 'Blacksmith Apprentice',
    isLeader: false,
    squadLeaderId: 'leader_1',
    preferredClass: 'vanguard',
    trait: '+2 HP · forged shield',
    bonus: { hp: 2, def: 1 }
  },
  {
    id: 'v_06',
    name: 'Lina Mahendra',
    epithet: 'Watchtower Bowman',
    isLeader: false,
    squadLeaderId: 'leader_1',
    preferredClass: 'ranger',
    trait: '+6% CRIT from ridges',
    bonus: { crit: 6, atk: 1 }
  },
  {
    id: 'v_07',
    name: 'Guntur Prakoso',
    epithet: 'Riverboat Hauler',
    isLeader: false,
    squadLeaderId: 'leader_1',
    preferredClass: 'warden',
    trait: '+3 HP · heavy anchor',
    bonus: { hp: 3 }
  },
  {
    id: 'v_08',
    name: 'Dewi Lestari',
    epithet: 'Grove Herbalist',
    isLeader: false,
    squadLeaderId: 'leader_2',
    preferredClass: 'mender',
    trait: '+2 HP · swift poultice',
    bonus: { hp: 2, def: 1 }
  },
  {
    id: 'v_09',
    name: 'Kadek Surya',
    epithet: 'Terrace Messenger',
    isLeader: false,
    squadLeaderId: 'leader_2',
    preferredClass: 'strider',
    trait: '+1 ATK · +5% CRIT',
    bonus: { atk: 1, crit: 5 }
  },
  {
    id: 'v_10',
    name: 'Arjun Santoso',
    epithet: 'Highland Timberman',
    isLeader: false,
    squadLeaderId: 'leader_2',
    preferredClass: 'blademaster',
    trait: '+2 ATK · steady axe-hand',
    bonus: { atk: 2 }
  },
  {
    id: 'v_11',
    name: 'Maya Kusuma',
    epithet: 'Lantern Keeper',
    isLeader: false,
    squadLeaderId: 'leader_3',
    preferredClass: 'pyromancer',
    trait: '+1 ATK · ember wick',
    bonus: { atk: 1, crit: 4 }
  },
  {
    id: 'v_12',
    name: 'Damar Halim',
    epithet: 'Quarry Mason',
    isLeader: false,
    squadLeaderId: 'leader_3',
    preferredClass: 'vanguard',
    trait: '+2 DEF · basalt stance',
    bonus: { def: 2 }
  },
  {
    id: 'v_13',
    name: 'Putri Ananda',
    epithet: 'Shrine Acolyte',
    isLeader: false,
    squadLeaderId: 'leader_3',
    preferredClass: 'mender',
    trait: '+2 HP · calm spirit',
    bonus: { hp: 2, crit: 4 }
  },
  {
    id: 'v_14',
    name: 'Budi Hartono',
    epithet: 'Border Scout',
    isLeader: false,
    squadLeaderId: 'leader_4',
    preferredClass: 'ranger',
    trait: '+1 ATK · keen eye',
    bonus: { atk: 1, crit: 5 }
  },
  {
    id: 'v_15',
    name: 'Rina Permata',
    epithet: 'Village Loom-Weaver',
    isLeader: false,
    squadLeaderId: 'leader_4',
    preferredClass: 'tactician',
    trait: '+1 DEF · sharp plans',
    bonus: { def: 1, hp: 2 }
  },
  {
    id: 'v_16',
    name: 'Seno Prabowo',
    epithet: 'Retired Militia Vet',
    isLeader: false,
    squadLeaderId: 'leader_4',
    preferredClass: 'tactician',
    trait: '+1 ATK · +1 DEF',
    bonus: { atk: 1, def: 1 }
  }
];

export function createInitialRoster() {
  // Pre-assign only the 4 Candidate Leaders so the player immediately sees the
  // mandatory 2-per-class rule in action, while Quick Start fills all 16 in 1 click.
  return VILLAGERS_BASE.map((v) => ({
    ...v,
    classId: v.isLeader ? v.preferredClass : '',
    status: 'READY', // 'READY' | 'INJURED' | 'FALLEN'
    kills: 0,
    rescues: 0,
    objectives: 0,
    battlesFought: 0
  }));
}

export function validateClassAssignments(roster) {
  const counts = {};
  for (const cls of CLASS_LIST) {
    counts[cls.id] = 0;
  }
  let unassigned = 0;
  for (const v of roster) {
    if (!v.classId || !CLASSES[v.classId]) {
      unassigned++;
    } else {
      counts[v.classId]++;
    }
  }
  let filledClasses = 0;
  const issues = [];
  for (const cls of CLASS_LIST) {
    const c = counts[cls.id];
    if (c === REQUIRED_PER_CLASS) {
      filledClasses++;
    } else if (c < REQUIRED_PER_CLASS) {
      issues.push(`${cls.name} needs ${REQUIRED_PER_CLASS - c} more`);
    } else {
      issues.push(`${cls.name} has ${c - REQUIRED_PER_CLASS} too many`);
    }
  }
  const valid = unassigned === 0 && filledClasses === CLASS_LIST.length;
  return { valid, counts, filledClasses, totalClasses: CLASS_LIST.length, unassigned, issues };
}
