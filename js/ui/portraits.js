// ============================================================================
// Procedural Dark-Warm SVG Tactical Character Portraits
// Generates unique illustrated bust portraits for all 16 villagers, 4 Leaders,
// and enemy archetypes based on identity + assigned class (100% offline).
// ============================================================================

import { CANDIDATE_AURAS } from '../data/rosterAndClasses.js';

const SKIN_TONES = ['#D6A27E', '#C9906A', '#DFB18F', '#BA805A', '#CFA07E', '#C28A65'];
const HAIR_TONES = ['#1E1A18', '#2C221D', '#382B24', '#161413', '#4A3628', '#26211F'];

const CLASS_PALETTES = {
  vanguard: { primary: '#0B6E4F', trim: '#C5A45D', accent: '#E6D6B8' },
  blademaster: { primary: '#9A3F20', trim: '#F28C28', accent: '#FFF3DF' },
  ranger: { primary: '#1F5C43', trim: '#A8B88C', accent: '#E0C482' },
  pyromancer: { primary: '#6E2B1C', trim: '#F28C28', accent: '#FFD18C' },
  warden: { primary: '#3A3A38', trim: '#C5A45D', accent: '#8CC9B1' },
  strider: { primary: '#0F7A5B', trim: '#7EE3BD', accent: '#FFF9F0' },
  mender: { primary: '#1E5B4C', trim: '#E0C482', accent: '#9BF0CF' },
  tactician: { primary: '#6A4F25', trim: '#E0C482', accent: '#F28C28' },
  // Enemies
  raider: { primary: '#4D261C', trim: '#D96B2B', accent: '#F28C28' },
  skirmisher: { primary: '#3F281E', trim: '#C8783C', accent: '#F2A354' },
  shieldbearer: { primary: '#322926', trim: '#B85B2D', accent: '#E68A47' },
  pyro_cultist: { primary: '#4E1D17', trim: '#F28C28', accent: '#FFC978' },
  captain: { primary: '#5E2018', trim: '#F28C28', accent: '#FFE0A3' },
  ash_warden: { primary: '#42221B', trim: '#E35D25', accent: '#FFD08A' },
  warlord: { primary: '#3B120E', trim: '#F28C28', accent: '#FFF2CC' }
};

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function getWeaponMotif(classId, pal) {
  switch (classId) {
    case 'blademaster':
      return `<path d="M50 16 C54 24 49 32 53 40 L49 41 C46 33 50 25 46 18 Z" fill="${pal.accent}" stroke="${pal.trim}" stroke-width="0.9"/>`;
    case 'vanguard':
      return `<line x1="51" y1="10" x2="48" y2="56" stroke="${pal.trim}" stroke-width="2.2"/><polygon points="51,7 55,15 47,15" fill="${pal.accent}"/>`;
    case 'ranger':
      return `<path d="M47 13 Q57 32 47 51" fill="none" stroke="${pal.trim}" stroke-width="2.2" stroke-linecap="round"/><line x1="47" y1="14" x2="47" y2="50" stroke="rgba(255,249,240,0.45)" stroke-width="0.8"/>`;
    case 'pyromancer':
    case 'pyro_cultist':
      return `<line x1="51" y1="22" x2="49" y2="56" stroke="#7A5A3A" stroke-width="2.4"/><circle cx="51" cy="18" r="5.5" fill="#F28C28" opacity="0.9"/><circle cx="51" cy="17.5" r="2.7" fill="#FFF4D6"/>`;
    case 'warden':
    case 'shieldbearer':
      return `<path d="M44 26 L56 29 L55 47 L49 54 L43 47 Z" fill="#2A2724" stroke="${pal.trim}" stroke-width="1.8"/><line x1="49.5" y1="30" x2="49.5" y2="49" stroke="${pal.trim}" stroke-width="1.2"/>`;
    case 'strider':
      return `<path d="M46 21 L56 14 L52 29 Z" fill="${pal.accent}" stroke="${pal.trim}" stroke-width="0.9"/><path d="M11 38 Q18 33 23 39" fill="none" stroke="${pal.trim}" stroke-width="2.2" stroke-linecap="round"/>`;
    case 'mender':
      return `<line x1="50" y1="18" x2="49" y2="56" stroke="${pal.trim}" stroke-width="2"/><path d="M50 11 L54 17 L50 23 L46 17 Z" fill="#0FA373" stroke="#FFF9F0" stroke-width="0.9"/>`;
    case 'tactician':
      return `<line x1="51" y1="10" x2="51" y2="56" stroke="${pal.trim}" stroke-width="2"/><path d="M51 12 L61 16 L51 24 Z" fill="${pal.accent}"/>`;
    case 'warlord':
    case 'captain':
    case 'ash_warden':
      return `<line x1="52" y1="12" x2="49" y2="56" stroke="#6E4E37" stroke-width="2.6"/><path d="M45 14 L56 10 L58 24 L47 21 Z" fill="${pal.trim}" stroke="${pal.accent}" stroke-width="0.9"/>`;
    default:
      return '';
  }
}

function getHeadgear(unit, classId, pal, hairColor, hairStyle) {
  const isEnemy = unit.team === 'enemy';
  if (isEnemy) {
    if (unit.isBoss || classId === 'warlord') {
      return `
        <path d="M19 25 Q32 10 45 25 L43 32 L21 32 Z" fill="#231B19" stroke="${pal.trim}" stroke-width="1.4"/>
        <path d="M21 23 L13 10 L25 18 Z M43 23 L51 10 L39 18 Z" fill="#F28C28"/>
        <circle cx="27.5" cy="29" r="1.7" fill="#FFBE6B"/>
        <circle cx="36.5" cy="29" r="1.7" fill="#FFBE6B"/>
      `;
    }
    return `
      <path d="M20 26 Q32 13 44 26 L42 31 L22 31 Z" fill="#2A201D" stroke="${pal.trim}" stroke-width="1.2"/>
      <rect x="25.5" y="28" width="4" height="1.8" rx="0.8" fill="#F28C28"/>
      <rect x="34.5" y="28" width="4" height="1.8" rx="0.8" fill="#F28C28"/>
    `;
  }

  let crown = '';
  if (unit.isLeader) {
    const aura = CANDIDATE_AURAS[unit.id];
    const crownCol = aura ? aura.color : '#E0C482';
    crown = `<path d="M23 18 L25 10 L29 15 L32 8 L35 15 L39 10 L41 18 Z" fill="${crownCol}" stroke="#FFF9F0" stroke-width="0.7"/>`;
  }

  // Class hood / helm / hair styling
  if (classId === 'ranger' || classId === 'pyromancer') {
    return `
      <path d="M17 37 Q17 14 32 14 Q47 14 47 37 L42 39 Q41 21 32 21 Q23 21 22 39 Z" fill="${pal.primary}" stroke="${pal.trim}" stroke-width="1.1"/>
      ${crown}
    `;
  }
  if (classId === 'vanguard' || classId === 'warden') {
    return `
      <path d="M20 27 Q32 12 44 27 L42 30 L22 30 Z" fill="#3B3732" stroke="${pal.trim}" stroke-width="1.2"/>
      <path d="M32 13 L32 25" stroke="${pal.trim}" stroke-width="1.5"/>
      ${crown}
    `;
  }

  // Distinct hair silhouettes for unhelmeted classes
  let hairSvg = '';
  if (hairStyle === 0) {
    hairSvg = `<path d="M19 30 Q19 14 32 15 Q45 14 45 30 Q41 22 32 22 Q23 22 19 30 Z" fill="${hairColor}"/>`;
  } else if (hairStyle === 1) {
    hairSvg = `<path d="M18 39 Q17 15 32 15 Q47 15 46 39 L41 37 Q41 22 32 22 Q23 22 23 37 Z" fill="${hairColor}"/>`;
  } else {
    hairSvg = `<path d="M20 29 Q21 15 32 14 Q43 15 44 29 L41 25 Q32 20 23 25 Z" fill="${hairColor}"/><circle cx="32" cy="13" r="4" fill="${hairColor}"/>`;
  }

  const band =
    classId === 'strider' || classId === 'blademaster'
      ? `<rect x="21" y="22.5" width="22" height="3" rx="1.2" fill="${pal.trim}"/>`
      : classId === 'mender'
      ? `<circle cx="32" cy="23" r="2.2" fill="#0FA373" stroke="#FFF9F0" stroke-width="0.7"/>`
      : '';

  return `${hairSvg}${band}${crown}`;
}

export function renderPortraitSVG(unit, size = 48) {
  const idStr = unit.rosterId || unit.id || unit.name || 'unit';
  const seed = hashString(idStr);
  const classId = unit.classId || 'vanguard';
  const pal = CLASS_PALETTES[classId] || CLASS_PALETTES.vanguard;
  const isEnemy = unit.team === 'enemy';
  const aura = unit.isLeader ? CANDIDATE_AURAS[unit.id] : null;

  const skin = isEnemy ? '#5B4A44' : SKIN_TONES[seed % SKIN_TONES.length];
  const hair = HAIR_TONES[(seed >> 2) % HAIR_TONES.length];
  const hairStyle = (seed >> 4) % 3;

  const bgAccent = aura
    ? aura.color
    : isEnemy
    ? '#F28C28'
    : '#0FA373';

  const haloSvg = aura
    ? `<circle cx="32" cy="28" r="22" fill="none" stroke="${aura.color}" stroke-width="1.3" stroke-dasharray="3 2.5" opacity="0.7"/>`
    : unit.isBoss
    ? `<circle cx="32" cy="28" r="22" fill="none" stroke="#F28C28" stroke-width="1.5" opacity="0.75"/>`
    : '';

  const faceSvg = isEnemy
    ? `<ellipse cx="32" cy="29" rx="10" ry="11" fill="#2A2220"/>`
    : `
      <ellipse cx="32" cy="29" rx="9.6" ry="10.8" fill="${skin}"/>
      <ellipse cx="35.5" cy="31" rx="5.5" ry="7.5" fill="rgba(0,0,0,0.12)"/>
      <circle cx="28.3" cy="29.5" r="1.25" fill="#171717"/>
      <circle cx="35.7" cy="29.5" r="1.25" fill="#171717"/>
      <path d="M29.5 34.2 Q32 35.6 34.5 34.2" fill="none" stroke="rgba(40,22,14,0.65)" stroke-width="1.1" stroke-linecap="round"/>
    `;

  const weaponSvg = getWeaponMotif(classId, pal);
  const headgearSvg = getHeadgear(unit, classId, pal, hair, hairStyle);

  const gradId = `pg_${seed % 9999}_${classId}`;

  return `
    <svg class="portrait-svg" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true">
      <defs>
        <radialGradient id="${gradId}" cx="50%" cy="38%" r="65%">
          <stop offset="0%" stop-color="${bgAccent}" stop-opacity="0.34"/>
          <stop offset="70%" stop-color="#1E1B18" stop-opacity="0.96"/>
          <stop offset="100%" stop-color="#121110" stop-opacity="1"/>
        </radialGradient>
      </defs>
      <rect width="64" height="64" rx="8" fill="url(#${gradId})"/>
      ${haloSvg}
      <!-- Shoulders & Class Cloak -->
      <path d="M9 64 Q12 43 32 42 Q52 43 55 64 Z" fill="${pal.primary}"/>
      <path d="M18 45 L32 53 L46 45 L43 64 L21 64 Z" fill="rgba(0,0,0,0.22)"/>
      <path d="M21 43 L32 51 L43 43" fill="none" stroke="${pal.trim}" stroke-width="2.2" stroke-linejoin="round"/>
      <!-- Neck -->
      <rect x="28.5" y="37" width="7" height="8" rx="3" fill="${skin}"/>
      ${weaponSvg}
      ${faceSvg}
      ${headgearSvg}
      <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="7.5" fill="none" stroke="${
        aura ? aura.color : isEnemy ? 'rgba(242,140,40,0.5)' : 'rgba(197,164,93,0.35)'
      }" stroke-width="1.5"/>
    </svg>
  `;
}
