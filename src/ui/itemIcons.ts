import { EquipmentSlot } from '../engine/types';

interface TierPalette {
  main: string;
  light: string;
  dark: string;
  edge: string;
}

const TIER_PALETTES: Record<string, TierPalette> = {
  bronze: { main: '#b87333', light: '#e2a86f', dark: '#6d3f16', edge: '#2b1a0c' },
  iron: { main: '#8a9199', light: '#c3c9d0', dark: '#4c5259', edge: '#1e2226' },
  steel: { main: '#b0bac4', light: '#e4edf5', dark: '#66707a', edge: '#222830' },
  black: { main: '#2a2d34', light: '#585f6d', dark: '#15171b', edge: '#090a0c' },
  silver: { main: '#cfd8e3', light: '#f4f8fc', dark: '#7e8b9b', edge: '#2a323c' },
  gold: { main: '#d8ab35', light: '#fae084', dark: '#8c6614', edge: '#332406' },
  mithril: { main: '#4674b8', light: '#8cb6f0', dark: '#233f6b', edge: '#101d33' },
  adamant: { main: '#447e56', light: '#7dc091', dark: '#24472e', edge: '#102216' },
  rune: { main: '#3ca3b8', light: '#8ae3f2', dark: '#1c5a68', edge: '#0c2930' },
  magic: { main: '#3c7fc4', light: '#8de4ff', dark: '#1a3f68', edge: '#0c1b2e' },
  oak: { main: '#8d6238', light: '#be8f5e', dark: '#54381c', edge: '#24170a' },
  willow: { main: '#6b7548', light: '#99a471', dark: '#3d4427', edge: '#1d2111' },
  maple: { main: '#b45a2d', light: '#e59256', dark: '#6e3214', edge: '#2d1407' },
  yew: { main: '#5b3c2c', light: '#8a624a', dark: '#311e15', edge: '#160d09' },
  leather: { main: '#8b5732', light: '#ba8255', dark: '#502e17', edge: '#24140a' },
  boar: { main: '#6e4e3d', light: '#9c7762', dark: '#3e291e', edge: '#1e130e' },
  wolf: { main: '#7e8082', light: '#b4b6b8', dark: '#4b4d50', edge: '#222426' },
  wyrm: { main: '#8f3926', light: '#cf684c', dark: '#521c12', edge: '#280c07' },
  mystic: { main: '#4c3e8f', light: '#8b7be0', dark: '#2b2059', edge: '#161030' },
  eldorian: { main: '#2e6f73', light: '#68ced4', dark: '#194042', edge: '#0b1e20' },
  default: { main: '#8f969e', light: '#c9d0d6', dark: '#50565c', edge: '#1f2326' }
};

const RUNE_COLORS: Record<string, { fill: string; glyph: string }> = {
  air: { fill: '#e8eff5', glyph: '#6b8ba4' },
  water: { fill: '#3c8fd6', glyph: '#bce2ff' },
  earth: { fill: '#6d573a', glyph: '#c9a97c' },
  fire: { fill: '#d6472f', glyph: '#ffbe66' },
  mind: { fill: '#d8a642', glyph: '#fff2b0' },
  body: { fill: '#5d8ab0', glyph: '#dceeff' },
  chaos: { fill: '#c97834', glyph: '#ffe0a3' },
  cosmic: { fill: '#8866cc', glyph: '#f4d0ff' },
  nature: { fill: '#418c42', glyph: '#b8f59d' },
  law: { fill: '#3f6fb5', glyph: '#ffffff' },
  death: { fill: '#44484f', glyph: '#e8ecf2' },
  blood: { fill: '#8f1f2c', glyph: '#ff96a3' },
  soul: { fill: '#6b7eb5', glyph: '#eef3ff' }
};

const GEM_COLORS: Record<string, { main: string; light: string; dark: string }> = {
  sapphire: { main: '#2c6fe0', light: '#8fc0ff', dark: '#15387a' },
  emerald: { main: '#2ca85e', light: '#85ebac', dark: '#13592f' },
  ruby: { main: '#cc293e', light: '#ff8a99', dark: '#6b101d' },
  diamond: { main: '#cfe8f5', light: '#ffffff', dark: '#7fa1b5' }
};

const iconCache = new Map<string, string>();
const emptySlotCache = new Map<EquipmentSlot, string>();

function pickPalette(id: string): TierPalette {
  const keys = [
    'eldorian',
    'adamant',
    'mithril',
    'bronze',
    'silver',
    'willow',
    'maple',
    'mystic',
    'steel',
    'iron',
    'gold',
    'rune',
    'wyrm',
    'boar',
    'wolf',
    'oak',
    'yew',
    'leather'
  ];
  for (const k of keys) {
    if (id.includes(k)) return TIER_PALETTES[k];
  }
  return TIER_PALETTES.default;
}

function wrapSvg(body: string, cls = 'item-icon-svg'): string {
  return `<svg class="${cls}" viewBox="0 0 36 36" width="24" height="24" aria-hidden="true" focusable="false">${body}</svg>`;
}

function dropShadowEllipse(cx = 18, cy = 31, rx = 10, ry = 2.6): string {
  return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="rgba(0,0,0,0.42)"/>`;
}

function renderSword(p: TierPalette, style: 'dagger' | 'sword' | 'scimitar' | 'greatsword'): string {
  if (style === 'dagger') {
    return wrapSvg(
      `${dropShadowEllipse(18, 30, 8, 2.2)}
      <path d="M13 24 L25 9 L27 11 L15 26 Z" fill="${p.main}" stroke="${p.edge}" stroke-width="1.3" stroke-linejoin="round"/>
      <path d="M14 23 L25 9.5 L25.5 11.5 L15.5 24 Z" fill="${p.light}" opacity="0.72"/>
      <rect x="9.5" y="21.5" width="9" height="2.8" rx="1" transform="rotate(-42 14 23)" fill="#9c6f28" stroke="${p.edge}" stroke-width="1.1"/>
      <path d="M9 27 L12.5 23.5 L14.5 25.5 L11 29 Z" fill="#5e3a1e" stroke="${p.edge}" stroke-width="1.1"/>
      <circle cx="9.2" cy="28.2" r="2" fill="#d4a63a" stroke="${p.edge}" stroke-width="1"/>`
    );
  }
  if (style === 'scimitar') {
    return wrapSvg(
      `${dropShadowEllipse(18, 31, 10, 2.4)}
      <path d="M12 24 C17 19 23 13 27 6 C29 11 26 20 15 26 Z" fill="${p.main}" stroke="${p.edge}" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M14 23 C19 18 24 12 26.5 7.5 C26.5 11.5 23.5 17 16 23.5 Z" fill="${p.light}" opacity="0.75"/>
      <path d="M10 22 L17 28" stroke="#c89b32" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M10 22 L17 28" stroke="${p.edge}" stroke-width="0.9" stroke-linecap="round"/>
      <path d="M8.5 29 L12.5 24.5 L14.5 26.5 L10.5 31 Z" fill="#5b3419" stroke="${p.edge}" stroke-width="1.1"/>
      <circle cx="8.6" cy="30.2" r="2.1" fill="#e0b248" stroke="${p.edge}" stroke-width="1"/>`
    );
  }
  if (style === 'greatsword') {
    return wrapSvg(
      `${dropShadowEllipse(18, 31, 10, 2.4)}
      <path d="M11 24 L27 5 L30 6 L29 9 L14 27 Z" fill="${p.main}" stroke="${p.edge}" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M12.5 23.5 L27.5 6 L28.5 7 L14 25 Z" fill="${p.light}" opacity="0.75"/>
      <line x1="15" y1="22" x2="26" y2="9" stroke="${p.dark}" stroke-width="1.1"/>
      <rect x="7" y="21.5" width="12.5" height="3.2" rx="1.2" transform="rotate(-44 13.2 23)" fill="#d4a63a" stroke="${p.edge}" stroke-width="1.1"/>
      <path d="M6.5 29.5 L11.5 24 L13.8 26.3 L8.8 31.8 Z" fill="#4f2c14" stroke="${p.edge}" stroke-width="1.1"/>
      <circle cx="6.8" cy="30.6" r="2.3" fill="#e6bc55" stroke="${p.edge}" stroke-width="1"/>`
    );
  }
  return wrapSvg(
    `${dropShadowEllipse(18, 31, 9.5, 2.3)}
    <path d="M12 24 L26 7 L28.5 8 L27.5 10.5 L14.5 26.5 Z" fill="${p.main}" stroke="${p.edge}" stroke-width="1.35" stroke-linejoin="round"/>
    <path d="M13 23.5 L26.5 8 L27 9.5 L14 24.5 Z" fill="${p.light}" opacity="0.76"/>
    <rect x="8.2" y="21.8" width="10.8" height="2.8" rx="1" transform="rotate(-44 13.5 23.2)" fill="#cda034" stroke="${p.edge}" stroke-width="1.1"/>
    <path d="M8 29 L12 24.5 L14 26.5 L10 31 Z" fill="#5b341a" stroke="${p.edge}" stroke-width="1.1"/>
    <circle cx="8" cy="30" r="2" fill="#e5b84b" stroke="${p.edge}" stroke-width="1"/>`
  );
}

function renderAxe(p: TierPalette): string {
  return wrapSvg(
    `${dropShadowEllipse(18, 31, 9, 2.3)}
    <path d="M10 30 L24 8 L26.2 9.5 L12.2 31.5 Z" fill="#8b5a2f" stroke="#29170a" stroke-width="1.2"/>
    <path d="M18 11 C22 7 28 8 30 14 C27 17 22 18 17 15 Z" fill="${p.main}" stroke="${p.edge}" stroke-width="1.35" stroke-linejoin="round"/>
    <path d="M23 9 C27 9.5 28.5 12 29 14 C26.5 15.5 24 14.5 22 12 Z" fill="${p.light}" opacity="0.72"/>
    <circle cx="22.8" cy="12" r="1.4" fill="${p.dark}"/>`
  );
}

function renderPickaxe(p: TierPalette): string {
  return wrapSvg(
    `${dropShadowEllipse(18, 31, 9, 2.3)}
    <path d="M9 30 L24 9 L26.5 10.8 L11.5 31.8 Z" fill="#8b5a2f" stroke="#29170a" stroke-width="1.2"/>
    <path d="M12 12 C18 6 26 7 31 15 L27 16 C23 11 19 10 14 14 Z" fill="${p.main}" stroke="${p.edge}" stroke-width="1.35" stroke-linejoin="round"/>
    <path d="M16 9.5 C21 8 25 9.5 28 13 L26.5 13.5 C23.5 10.8 20.5 10 16.5 11 Z" fill="${p.light}" opacity="0.72"/>
    <rect x="20" y="9" width="4.5" height="4" transform="rotate(35 22.2 11)" fill="${p.dark}" stroke="${p.edge}" stroke-width="0.9"/>`
  );
}

function renderBow(p: TierPalette): string {
  return wrapSvg(
    `${dropShadowEllipse(18, 31, 8, 2.2)}
    <line x1="12" y1="6" x2="12" y2="30" stroke="#e6dcc8" stroke-width="1.15"/>
    <path d="M12 5.5 C24 8 26 18 22 25 C19 28.5 15 30 12 30.5" fill="none" stroke="${p.edge}" stroke-width="4.4" stroke-linecap="round"/>
    <path d="M12 5.5 C24 8 26 18 22 25 C19 28.5 15 30 12 30.5" fill="none" stroke="${p.main}" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M14 7 C22 10 23.5 17 20.5 23.5" fill="none" stroke="${p.light}" stroke-width="0.9" stroke-linecap="round" opacity="0.7"/>
    <rect x="22" y="15.5" width="3.2" height="5" rx="0.8" fill="#5e3a1f" stroke="${p.edge}" stroke-width="0.8"/>`
  );
}

function renderStaff(p: TierPalette, id: string): string {
  const orbColor = id.includes('fire')
    ? '#ff7a33'
    : id.includes('water')
      ? '#44b8ff'
      : id.includes('air')
        ? '#e8f6ff'
        : id.includes('eldorian')
          ? '#4ff0f8'
          : '#9e7bff';
  return wrapSvg(
    `${dropShadowEllipse(18, 31, 7, 2.1)}
    <path d="M11 31 L23 9" stroke="${p.edge}" stroke-width="4.2" stroke-linecap="round"/>
    <path d="M11 31 L23 9" stroke="${p.main}" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="24.5" cy="8.5" r="5" fill="${orbColor}" opacity="0.28"/>
    <circle cx="24.5" cy="8.5" r="3.6" fill="${orbColor}" stroke="${p.edge}" stroke-width="1.2"/>
    <circle cx="23.4" cy="7.3" r="1.2" fill="#ffffff" opacity="0.85"/>`
  );
}

function renderArrow(p: TierPalette, kind: 'arrow' | 'head' | 'shaft'): string {
  if (kind === 'head') {
    return wrapSvg(
      `${dropShadowEllipse(18, 29, 8, 2.2)}
      <path d="M18 7 L26 24 L18 20 L10 24 Z" fill="${p.main}" stroke="${p.edge}" stroke-width="1.35" stroke-linejoin="round"/>
      <path d="M18 8 L22 20 L18 18 Z" fill="${p.light}" opacity="0.72"/>
      <path d="M16 20 L16 27 L20 27 L20 20" fill="${p.dark}" stroke="${p.edge}" stroke-width="1"/>`
    );
  }
  if (kind === 'shaft') {
    return wrapSvg(
      `${dropShadowEllipse(18, 30, 9, 2.2)}
      <line x1="8" y1="28" x2="27" y2="8" stroke="#4a2e16" stroke-width="3.6" stroke-linecap="round"/>
      <line x1="8" y1="28" x2="27" y2="8" stroke="#b58350" stroke-width="2" stroke-linecap="round"/>
      <line x1="12" y1="29" x2="29" y2="11" stroke="#4a2e16" stroke-width="3.2" stroke-linecap="round"/>
      <line x1="12" y1="29" x2="29" y2="11" stroke="#c89763" stroke-width="1.7" stroke-linecap="round"/>`
    );
  }
  return wrapSvg(
    `${dropShadowEllipse(18, 30, 9, 2.2)}
    <line x1="9" y1="27" x2="26" y2="10" stroke="#7d532d" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M29 7 L24 8 L28 12 Z" fill="${p.main}" stroke="${p.edge}" stroke-width="1.1"/>
    <path d="M8 28 L7 23 L12 24 Z" fill="#f0ece3" stroke="#5a564f" stroke-width="0.9"/>
    <path d="M8 28 L13 29 L12 24 Z" fill="#d9534f" stroke="#5a2422" stroke-width="0.9"/>`
  );
}

function renderShield(p: TierPalette): string {
  return wrapSvg(
    `${dropShadowEllipse(18, 31, 9, 2.3)}
    <path d="M18 5 L29 9 L28 20 C27 25 22 29 18 31 C14 29 9 25 8 20 L7 9 Z" fill="${p.main}" stroke="${p.edge}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M18 7.5 L26.5 10.6 L25.6 19.4 C24.8 23.3 21.3 26.6 18 28.4 Z" fill="${p.dark}" opacity="0.32"/>
    <path d="M18 7.5 L10 10.6 L10.8 19 C11.4 22.4 14.3 25.5 18 27.6 Z" fill="${p.light}" opacity="0.28"/>
    <line x1="18" y1="8" x2="18" y2="28" stroke="${p.light}" stroke-width="1.3" opacity="0.8"/>
    <circle cx="18" cy="17" r="2.8" fill="#e2b448" stroke="${p.edge}" stroke-width="1"/>`
  );
}

function renderHelm(p: TierPalette, isHood: boolean): string {
  if (isHood) {
    return wrapSvg(
      `${dropShadowEllipse(18, 30, 9.5, 2.3)}
      <path d="M9 26 C9 13 13 7 19 6 C25 7 28 14 27 26 L22 28 L14 28 Z" fill="${p.main}" stroke="${p.edge}" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M13 18 C13 13 16 11 19 11 C22 11 24 14 24 18 C24 22 22 24 18.5 24 C15 24 13 22 13 18 Z" fill="#18121f"/>
      <path d="M11 18 C11 12 14 9 19 8" fill="none" stroke="${p.light}" stroke-width="1.3" opacity="0.6"/>`
    );
  }
  return wrapSvg(
    `${dropShadowEllipse(18, 30, 10, 2.3)}
    <path d="M9 23 C9 11 13 7 18 7 C23 7 27 11 27 23 L25 27 L21 26 L18 27.5 L15 26 L11 27 Z" fill="${p.main}" stroke="${p.edge}" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M11.5 19 C11.5 12 14.5 9.2 18 9.2 C20 9.2 21 10 21 10 L18 23 Z" fill="${p.light}" opacity="0.4"/>
    <rect x="12" y="18" width="12" height="2.6" rx="1" fill="#14181e"/>
    <rect x="17" y="14" width="2" height="10" rx="0.6" fill="${p.dark}" stroke="${p.edge}" stroke-width="0.6"/>
    <path d="M18 4 C20 4 21.5 5.5 21 7.2 L15 7.2 C14.5 5.5 16 4 18 4 Z" fill="${p.dark}" stroke="${p.edge}" stroke-width="1"/>`
  );
}

function renderArmor(p: TierPalette): string {
  return wrapSvg(
    `${dropShadowEllipse(18, 31, 10.5, 2.4)}
    <path d="M11 7 L25 7 L31 12 L27 17 L24 15 L24 29 L12 29 L12 15 L9 17 L5 12 Z" fill="${p.main}" stroke="${p.edge}" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M13 8.5 L18 8.5 L18 27.5 L13.5 27.5 Z" fill="${p.light}" opacity="0.28"/>
    <path d="M14 7 C15.5 10 20.5 10 22 7" fill="${p.dark}" stroke="${p.edge}" stroke-width="1"/>
    <line x1="12" y1="21" x2="24" y2="21" stroke="${p.dark}" stroke-width="2"/>
    <rect x="16.5" y="19.6" width="3" height="2.8" rx="0.5" fill="#d9b04a" stroke="${p.edge}" stroke-width="0.8"/>`
  );
}

function renderCape(p: TierPalette): string {
  return wrapSvg(
    `${dropShadowEllipse(18, 31, 10, 2.3)}
    <path d="M13 6 L23 6 L28 29 L18 26 L8 29 Z" fill="${p.main}" stroke="${p.edge}" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M14 7 L19 7 L17 25.5 L10 27.8 Z" fill="${p.light}" opacity="0.24"/>
    <circle cx="14.5" cy="8.5" r="1.8" fill="#d8ab35" stroke="${p.edge}" stroke-width="0.8"/>
    <circle cx="21.5" cy="8.5" r="1.8" fill="#d8ab35" stroke="${p.edge}" stroke-width="0.8"/>`
  );
}

function renderRing(p: TierPalette, gem?: { main: string; light: string; dark: string }): string {
  return wrapSvg(
    `${dropShadowEllipse(18, 30, 8.5, 2.2)}
    <circle cx="18" cy="20" r="8.2" fill="none" stroke="${p.edge}" stroke-width="5.2"/>
    <circle cx="18" cy="20" r="8.2" fill="none" stroke="${p.main}" stroke-width="3.2"/>
    <path d="M11.5 16 A8.2 8.2 0 0 1 20 12" fill="none" stroke="${p.light}" stroke-width="1.1" stroke-linecap="round"/>
    ${
      gem
        ? `<polygon points="18,6 22.5,11 18,16 13.5,11" fill="${gem.main}" stroke="${p.edge}" stroke-width="1.1"/>
           <polygon points="18,7.2 20.6,10.5 18,12 15.8,10.5" fill="${gem.light}" opacity="0.85"/>`
        : ''
    }`
  );
}

function renderGem(gem: { main: string; light: string; dark: string }, uncut: boolean): string {
  if (uncut) {
    return wrapSvg(
      `${dropShadowEllipse(18, 30, 8.5, 2.3)}
      <polygon points="14,7 24,9 28,18 22,28 11,26 8,16" fill="${gem.main}" stroke="#1a1a22" stroke-width="1.4" stroke-linejoin="round"/>
      <polygon points="14,8.5 22,10.5 19,17 10.5,15.5" fill="${gem.light}" opacity="0.58"/>
      <polygon points="22,10.5 26.5,17.5 21,26 19,17" fill="${gem.dark}" opacity="0.45"/>`
    );
  }
  return wrapSvg(
    `${dropShadowEllipse(18, 30, 8.5, 2.3)}
    <polygon points="12,11 24,11 29,17 18,29 7,17" fill="${gem.main}" stroke="#181822" stroke-width="1.35" stroke-linejoin="round"/>
    <polygon points="12,11 24,11 21,17 15,17" fill="${gem.light}" opacity="0.78"/>
    <polygon points="7,17 15,17 18,29" fill="${gem.dark}" opacity="0.35"/>
    <polygon points="15,17 21,17 18,29" fill="${gem.light}" opacity="0.3"/>`
  );
}

function renderOre(p: TierPalette): string {
  return wrapSvg(
    `${dropShadowEllipse(18, 30, 11, 2.5)}
    <polygon points="7,24 10,12 19,7 27,12 29,24 22,29 12,29" fill="#5e5a56" stroke="#24211f" stroke-width="1.4" stroke-linejoin="round"/>
    <polygon points="10,12 19,7 22,15 12,18" fill="#7c7772" opacity="0.65"/>
    <polygon points="12,18 22,15 26,23 15,27" fill="#46423e" opacity="0.45"/>
    <path d="M13 13 L17 11 L18 16 L14 17 Z" fill="${p.light}" stroke="${p.edge}" stroke-width="0.9"/>
    <path d="M21 15 L25 17 L24 22 L19 20 Z" fill="${p.main}" stroke="${p.edge}" stroke-width="0.9"/>
    <path d="M11 22 L15 21 L16 26 L12 25 Z" fill="${p.main}" stroke="${p.edge}" stroke-width="0.8"/>`
  );
}

function renderBar(p: TierPalette): string {
  return wrapSvg(
    `${dropShadowEllipse(18, 30, 11.5, 2.6)}
    <polygon points="6,23 13,14 29,14 23,23" fill="${p.light}" stroke="${p.edge}" stroke-width="1.35" stroke-linejoin="round"/>
    <polygon points="6,23 23,23 23,28 6,28" fill="${p.main}" stroke="${p.edge}" stroke-width="1.35" stroke-linejoin="round"/>
    <polygon points="23,23 29,14 29,19 23,28" fill="${p.dark}" stroke="${p.edge}" stroke-width="1.35" stroke-linejoin="round"/>
    <line x1="10" y1="21" x2="21" y2="21" stroke="#ffffff" stroke-width="1.2" opacity="0.45"/>`
  );
}

function renderLogs(p: TierPalette): string {
  return wrapSvg(
    `${dropShadowEllipse(18, 30, 11.5, 2.6)}
    <rect x="7" y="13" width="21" height="9" rx="4" transform="rotate(-14 17.5 17.5)" fill="${p.main}" stroke="${p.edge}" stroke-width="1.35"/>
    <ellipse cx="9.2" cy="19.5" rx="3.4" ry="4.4" transform="rotate(-14 9.2 19.5)" fill="${p.light}" stroke="${p.edge}" stroke-width="1.2"/>
    <circle cx="9.2" cy="19.5" r="1.4" fill="${p.dark}" opacity="0.5"/>
    <rect x="9" y="19" width="20" height="8.5" rx="4" transform="rotate(10 19 23)" fill="${p.dark}" stroke="${p.edge}" stroke-width="1.35"/>
    <ellipse cx="27.2" cy="24.5" rx="3.2" ry="4.2" transform="rotate(10 27.2 24.5)" fill="${p.light}" stroke="${p.edge}" stroke-width="1.2"/>`
  );
}

function renderFish(id: string): string {
  const isBurnt = id.includes('burnt');
  const isCooked = id.includes('cooked');
  const isLobster = id.includes('lobster');
  const isShrimp = id.includes('shrimp');
  const isSalmon = id.includes('salmon');

  if (isLobster) {
    const body = isBurnt ? '#2e2b2b' : isCooked ? '#d94c2c' : '#586280';
    const hi = isBurnt ? '#4a4545' : isCooked ? '#ff8966' : '#8590b0';
    return wrapSvg(
      `${dropShadowEllipse(18, 30, 10, 2.4)}
      <path d="M18 10 C22 10 24 16 23 23 L13 23 C12 16 14 10 18 10 Z" fill="${body}" stroke="#1c1515" stroke-width="1.3"/>
      <ellipse cx="18" cy="16" rx="3.2" ry="4.5" fill="${hi}" opacity="0.45"/>
      <path d="M14 23 L11 29 L18 27 L25 29 L22 23 Z" fill="${body}" stroke="#1c1515" stroke-width="1.2"/>
      <path d="M14 12 L8 8 C7 11 9 14 12 14 Z" fill="${body}" stroke="#1c1515" stroke-width="1.15"/>
      <path d="M22 12 L28 8 C29 11 27 14 24 14 Z" fill="${body}" stroke="#1c1515" stroke-width="1.15"/>`
    );
  }
  if (isShrimp) {
    const body = isBurnt ? '#2c2929' : isCooked ? '#e86f43' : '#9aa4b2';
    const hi = isBurnt ? '#474242' : isCooked ? '#ffb394' : '#cbd4df';
    return wrapSvg(
      `${dropShadowEllipse(18, 30, 9.5, 2.3)}
      <path d="M24 12 C24 7 15 7 11 13 C7 19 10 27 17 28 C21 28 24 25 24 22 C20 22 18 20 18 17 C18 14 21 12 24 12 Z" fill="${body}" stroke="#1c1614" stroke-width="1.3" stroke-linejoin="round"/>
      <path d="M21 11 C16 10 13 13 12 18" fill="none" stroke="${hi}" stroke-width="1.6" stroke-linecap="round" opacity="0.7"/>
      <circle cx="22.5" cy="10.2" r="1.1" fill="#181212"/>`
    );
  }
  const body = isBurnt
    ? '#2b2828'
    : isCooked
      ? isSalmon
        ? '#cf6b42'
        : '#c99364'
      : isSalmon
        ? '#d98a7c'
        : '#7aa0b8';
  const hi = isBurnt ? '#4a4545' : isCooked ? '#f0c49a' : '#c4e1f2';
  return wrapSvg(
    `${dropShadowEllipse(18, 30, 11, 2.4)}
    <path d="M8 18 C13 10 23 10 29 18 C23 26 13 26 8 18 Z" fill="${body}" stroke="#1b1c1f" stroke-width="1.35" stroke-linejoin="round"/>
    <path d="M10 18 L5 12 L6 24 Z" fill="${body}" stroke="#1b1c1f" stroke-width="1.25" stroke-linejoin="round"/>
    <path d="M12 15.5 C16 12.5 22 12.5 26 16" fill="none" stroke="${hi}" stroke-width="1.6" stroke-linecap="round" opacity="0.65"/>
    <circle cx="24" cy="16.8" r="1.3" fill="#181414"/>`
  );
}

function renderRune(id: string): string {
  const key = id.replace('_rune', '');
  const rc = RUNE_COLORS[key] ?? { fill: '#b8b2a8', glyph: '#3c3732' };
  return wrapSvg(
    `${dropShadowEllipse(18, 30, 10, 2.4)}
    <ellipse cx="18" cy="19" rx="11.2" ry="9.6" fill="#c8c4bc" stroke="#2f2c29" stroke-width="1.4"/>
    <ellipse cx="18" cy="18" rx="9.2" ry="7.6" fill="#dfdacf" opacity="0.55"/>
    <circle cx="18" cy="18.2" r="5.6" fill="${rc.fill}" stroke="#33302c" stroke-width="1.1"/>
    <path d="M18 14.5 L20.8 18.2 L18 22 L15.2 18.2 Z" fill="${rc.glyph}" opacity="0.92"/>`
  );
}

function renderPotion(id: string): string {
  const liquid = id.includes('attack')
    ? '#4aa3ff'
    : id.includes('strength')
      ? '#e8543c'
      : id.includes('defence')
        ? '#e8c43c'
        : id.includes('magic')
          ? '#9c5cff'
          : id.includes('ranged')
            ? '#47b863'
            : id.includes('healing')
              ? '#e04f6b'
              : id.includes('elder')
                ? '#3ce3c7'
                : '#f07c3e';
  return wrapSvg(
    `${dropShadowEllipse(18, 31, 8.5, 2.2)}
    <rect x="14.5" y="6" width="7" height="3.2" rx="1" fill="#8f6336" stroke="#29190c" stroke-width="1.1"/>
    <rect x="15" y="9" width="6" height="5" fill="#d8ecf5" stroke="#24313b" stroke-width="1.2"/>
    <path d="M15 14 L9 24 C8 27 11 29.5 18 29.5 C25 29.5 28 27 27 24 L21 14 Z" fill="#cde4f2" stroke="#24313b" stroke-width="1.35" stroke-linejoin="round"/>
    <path d="M12.2 19.5 L23.8 19.5 L26 24 C26.6 26.2 24 28.2 18 28.2 C12 28.2 9.4 26.2 10 24 Z" fill="${liquid}"/>
    <ellipse cx="18" cy="19.5" rx="5.8" ry="1.3" fill="#ffffff" opacity="0.35"/>
    <path d="M13 18 L11 23" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round" opacity="0.7"/>`
  );
}

function renderCoins(qty = 1): string {
  const stackCount = qty >= 1000 ? 6 : qty >= 100 ? 4 : qty >= 25 ? 3 : 2;
  let coins = dropShadowEllipse(18, 31, 11.5, 2.7);
  const cx = 18;
  for (let i = 0; i < stackCount; i++) {
    const cy = 27 - i * 3.1;
    const offset = i % 2 === 0 ? -1.5 : 1.5;
    coins += `<ellipse cx="${cx + offset}" cy="${cy}" rx="8.6" ry="3.4" fill="#a87616" stroke="#362205" stroke-width="1.1"/>`;
    coins += `<ellipse cx="${cx + offset}" cy="${cy - 1.1}" rx="8.4" ry="3.1" fill="#f0c84b" stroke="#362205" stroke-width="0.9"/>`;
    coins += `<ellipse cx="${cx + offset - 2}" cy="${cy - 1.6}" rx="3.2" ry="0.9" fill="#fff6bd" opacity="0.75"/>`;
  }
  return wrapSvg(coins);
}

function renderGenericTool(id: string): string {
  if (id.includes('chisel')) {
    return wrapSvg(
      `${dropShadowEllipse(18, 30, 8, 2.1)}
      <path d="M11 28 L24 9 L26.5 10.5 L14 29.5 Z" fill="#b0bac4" stroke="#222830" stroke-width="1.2"/>
      <path d="M22 8 L28 12 L26 14.5 L20 10.5 Z" fill="#8b5a2f" stroke="#28160a" stroke-width="1.2"/>`
    );
  }
  if (id.includes('needle')) {
    return wrapSvg(
      `${dropShadowEllipse(18, 30, 8, 2)}
      <path d="M10 29 L26 7" stroke="#232930" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M10 29 L26 7" stroke="#d9e3ed" stroke-width="1.6" stroke-linecap="round"/>
      <ellipse cx="24" cy="9.6" rx="1.2" ry="2.2" transform="rotate(36 24 9.6)" fill="#181b1f"/>`
    );
  }
  if (id.includes('thread')) {
    return wrapSvg(
      `${dropShadowEllipse(18, 30, 8.5, 2.2)}
      <rect x="12" y="10" width="12" height="16" rx="2" fill="#e8decb" stroke="#362d21" stroke-width="1.3"/>
      <line x1="12" y1="14" x2="24" y2="14" stroke="#c8bfa8" stroke-width="1"/>
      <line x1="12" y1="18" x2="24" y2="18" stroke="#c8bfa8" stroke-width="1"/>
      <line x1="12" y1="22" x2="24" y2="22" stroke="#c8bfa8" stroke-width="1"/>
      <rect x="10" y="8" width="16" height="3.2" rx="1" fill="#8c5a30" stroke="#2b190b" stroke-width="1.1"/>
      <rect x="10" y="24.8" width="16" height="3.2" rx="1" fill="#8c5a30" stroke="#2b190b" stroke-width="1.1"/>`
    );
  }
  if (id.includes('feather')) {
    return wrapSvg(
      `${dropShadowEllipse(18, 30, 9, 2.2)}
      <path d="M10 28 C12 17 20 8 28 7 C26 16 19 24 10 28 Z" fill="#f2ede4" stroke="#3b3630" stroke-width="1.25" stroke-linejoin="round"/>
      <path d="M9 29 L25 9" stroke="#7c6e5e" stroke-width="1.2" stroke-linecap="round"/>`
    );
  }
  if (id.includes('net')) {
    return wrapSvg(
      `${dropShadowEllipse(18, 30, 9.5, 2.2)}
      <path d="M8 24 C8 12 28 12 28 24 L24 29 L12 29 Z" fill="none" stroke="#a68a5b" stroke-width="2.2"/>
      <path d="M10 20 L26 20 M11 24 L25 24 M15 15 L14 29 M21 15 L22 29" stroke="#d9c398" stroke-width="1"/>`
    );
  }
  if (id.includes('fishing_rod')) {
    return wrapSvg(
      `${dropShadowEllipse(18, 30, 8, 2.1)}
      <path d="M9 30 C13 18 19 11 28 7" fill="none" stroke="#301e0f" stroke-width="3.4" stroke-linecap="round"/>
      <path d="M9 30 C13 18 19 11 28 7" fill="none" stroke="#9e6d3d" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M28 7 L28 24" stroke="#e2ebf2" stroke-width="0.9"/>
      <circle cx="28" cy="24.5" r="1.5" fill="#d9534f" stroke="#221010" stroke-width="0.8"/>`
    );
  }
  if (id.includes('lobster_pot')) {
    return wrapSvg(
      `${dropShadowEllipse(18, 30, 10, 2.4)}
      <rect x="7" y="13" width="22" height="14" rx="4" fill="#9c713c" stroke="#2e1d0d" stroke-width="1.4"/>
      <line x1="12" y1="13" x2="12" y2="27" stroke="#523719" stroke-width="1.2"/>
      <line x1="18" y1="13" x2="18" y2="27" stroke="#523719" stroke-width="1.2"/>
      <line x1="24" y1="13" x2="24" y2="27" stroke="#523719" stroke-width="1.2"/>
      <line x1="7" y1="20" x2="29" y2="20" stroke="#c99a5d" stroke-width="1.2"/>`
    );
  }
  if (id.includes('hide') || id.includes('pelt') || id.includes('leather')) {
    const p = pickPalette(id);
    return wrapSvg(
      `${dropShadowEllipse(18, 30, 10.5, 2.4)}
      <path d="M10 9 L15 11 L21 11 L26 9 L28 16 L24 20 L26 27 L18 25 L10 27 L12 20 L8 16 Z" fill="${p.main}" stroke="${p.edge}" stroke-width="1.35" stroke-linejoin="round"/>
      <path d="M13 13 L23 13 L21 22 L15 22 Z" fill="${p.light}" opacity="0.28"/>`
    );
  }
  if (id.includes('ledger') || id.includes('dispatch') || id.includes('scroll')) {
    return wrapSvg(
      `${dropShadowEllipse(18, 30, 10, 2.3)}
      <rect x="9" y="8" width="18" height="20" rx="2" fill="#e6d5b0" stroke="#3c2a17" stroke-width="1.4"/>
      <line x1="13" y1="13" x2="23" y2="13" stroke="#6d5235" stroke-width="1.3"/>
      <line x1="13" y1="17" x2="23" y2="17" stroke="#6d5235" stroke-width="1.3"/>
      <line x1="13" y1="21" x2="20" y2="21" stroke="#6d5235" stroke-width="1.3"/>
      <circle cx="23" cy="23.5" r="3" fill="#a82828" stroke="#360c0c" stroke-width="0.9"/>`
    );
  }
  // Fallback crest / relic / quest item
  const p = pickPalette(id);
  return wrapSvg(
    `${dropShadowEllipse(18, 30, 9.5, 2.3)}
    <polygon points="18,6 28,13 25,27 11,27 8,13" fill="${p.main}" stroke="${p.edge}" stroke-width="1.4" stroke-linejoin="round"/>
    <circle cx="18" cy="17.5" r="4.2" fill="#e8c860" stroke="${p.edge}" stroke-width="1.1"/>
    <circle cx="17" cy="16.5" r="1.4" fill="#ffffff" opacity="0.7"/>`
  );
}

export function getItemIconSvg(itemId: string, quantity = 1): string {
  const isCoins = itemId === 'coins';
  const coinTier = isCoins
    ? quantity >= 1000
      ? '1k'
      : quantity >= 100
        ? '100'
        : quantity >= 25
          ? '25'
          : '1'
    : '';
  const cacheKey = isCoins ? `coins:${coinTier}` : itemId;
  const cached = iconCache.get(cacheKey);
  if (cached) return cached;

  let svg: string;
  const p = pickPalette(itemId);

  if (isCoins) {
    svg = renderCoins(quantity);
  } else if (itemId.endsWith('_rune')) {
    svg = renderRune(itemId);
  } else if (itemId.includes('potion') || itemId.includes('draught') || itemId.includes('elixir')) {
    svg = renderPotion(itemId);
  } else if (itemId.includes('logs')) {
    svg = renderLogs(p);
  } else if (itemId.includes('_ore')) {
    svg = renderOre(p);
  } else if (itemId.includes('_bar')) {
    svg = renderBar(p);
  } else if (
    itemId.includes('shrimp') ||
    itemId.includes('trout') ||
    itemId.includes('salmon') ||
    itemId.includes('lobster')
  ) {
    svg = renderFish(itemId);
  } else if (itemId === 'raw_chicken' || itemId === 'cooked_chicken') {
    const cooked = itemId === 'cooked_chicken';
    const bodyFill = cooked ? '#c47b34' : '#f0c4bc';
    const hiFill = cooked ? '#e8a85e' : '#fae0da';
    const edge = cooked ? '#522c0c' : '#804d46';
    svg = wrapSvg(
      `${dropShadowEllipse(18, 30, 10, 2.4)}
      <path d="M12 24 L8 28 M12 24 L10 29" stroke="#ece6d8" stroke-width="2.4" stroke-linecap="round"/>
      <ellipse cx="19" cy="18" rx="9" ry="7.2" transform="rotate(-18 19 18)" fill="${bodyFill}" stroke="${edge}" stroke-width="1.5"/>
      <ellipse cx="18" cy="15.5" rx="5.5" ry="3" transform="rotate(-18 18 15.5)" fill="${hiFill}" opacity="0.65"/>
      <circle cx="9.2" cy="27.5" r="2" fill="#ece6d8" stroke="#6b6355" stroke-width="1"/>`
    );
  } else if (itemId === 'raw_beef' || itemId === 'cooked_beef') {
    const cooked = itemId === 'cooked_beef';
    const bodyFill = cooked ? '#6e3d20' : '#b83232';
    const rimFill = cooked ? '#42210e' : '#f2dbd4';
    const edge = cooked ? '#261206' : '#521111';
    svg = wrapSvg(
      `${dropShadowEllipse(18, 30, 10, 2.5)}
      <path d="M8 20 C7 13 13 9 21 10 C27 11 29 17 26 23 C23 27 12 28 8 20 Z" fill="${bodyFill}" stroke="${edge}" stroke-width="1.5"/>
      <path d="M11 18 C12 13 18 12 23 14 C24 16 22 20 17 21 C13 21 11 20 11 18 Z" fill="${rimFill}" opacity="${cooked ? '0.28' : '0.68'}"/>
      <ellipse cx="20.5" cy="17.5" rx="2.6" ry="1.8" fill="#efe9da" stroke="#756b59" stroke-width="1"/>`
    );
  } else if (itemId === 'cowhide') {
    svg = wrapSvg(
      `${dropShadowEllipse(18, 30, 10.5, 2.5)}
      <path d="M9 11 L15 9 L18 12 L21 9 L27 11 L25 18 L28 25 L21 27 L18 24 L15 27 L8 25 L11 18 Z" fill="#f0ebe1" stroke="#473c30" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M12 14 C14 13 16 15 15 18 C13 19 11 17 12 14 Z" fill="#3a2f26"/>
      <path d="M20 19 C22 18 25 20 24 23 C21 24 19 22 20 19 Z" fill="#3a2f26"/>
      <circle cx="21" cy="13" r="1.8" fill="#3a2f26"/>`
    );
  } else if (itemId === 'bones') {
    svg = wrapSvg(
      `${dropShadowEllipse(18, 30, 9.5, 2.2)}
      <g transform="rotate(-38 18 18)">
        <rect x="10" y="15.5" width="16" height="5" rx="1.8" fill="#ebe6d8" stroke="#5c5344" stroke-width="1.3"/>
        <circle cx="9.5" cy="15.2" r="2.6" fill="#ebe6d8" stroke="#5c5344" stroke-width="1.2"/>
        <circle cx="9.5" cy="20.6" r="2.6" fill="#ebe6d8" stroke="#5c5344" stroke-width="1.2"/>
        <circle cx="26.5" cy="15.2" r="2.6" fill="#ebe6d8" stroke="#5c5344" stroke-width="1.2"/>
        <circle cx="26.5" cy="20.6" r="2.6" fill="#ebe6d8" stroke="#5c5344" stroke-width="1.2"/>
      </g>`
    );
  } else if (itemId.includes('sapphire') || itemId.includes('emerald') || itemId.includes('ruby') || itemId.includes('diamond')) {
    const gKey = itemId.includes('sapphire')
      ? 'sapphire'
      : itemId.includes('emerald')
        ? 'emerald'
        : itemId.includes('ruby')
          ? 'ruby'
          : 'diamond';
    const gem = GEM_COLORS[gKey];
    if (itemId.includes('ring')) {
      svg = renderRing(TIER_PALETTES.gold, gem);
    } else {
      svg = renderGem(gem, itemId.startsWith('uncut_'));
    }
  } else if (itemId.includes('ring')) {
    svg = renderRing(p);
  } else if (itemId.includes('dagger')) {
    svg = renderSword(p, 'dagger');
  } else if (itemId.includes('scimitar')) {
    svg = renderSword(p, 'scimitar');
  } else if (itemId.includes('greatsword') || itemId.includes('2h')) {
    svg = renderSword(p, 'greatsword');
  } else if (itemId.includes('sword')) {
    svg = renderSword(p, 'sword');
  } else if (itemId.includes('pickaxe')) {
    svg = renderPickaxe(p);
  } else if (itemId.includes('axe')) {
    svg = renderAxe(p);
  } else if (itemId.includes('bow')) {
    svg = renderBow(p);
  } else if (itemId.includes('staff')) {
    svg = renderStaff(p, itemId);
  } else if (itemId.includes('arrowheads') || itemId.includes('arrowhead')) {
    svg = renderArrow(p, 'head');
  } else if (itemId.includes('arrow_shaft')) {
    svg = renderArrow(p, 'shaft');
  } else if (itemId.includes('arrow')) {
    svg = renderArrow(p, 'arrow');
  } else if (itemId.includes('shield')) {
    svg = renderShield(p);
  } else if (itemId.includes('hood') || itemId.includes('hat') || itemId.includes('cowl')) {
    svg = renderHelm(p, true);
  } else if (itemId.includes('helm') || itemId.includes('coif')) {
    svg = renderHelm(p, false);
  } else if (
    itemId.includes('plate') ||
    itemId.includes('chain') ||
    itemId.includes('body') ||
    itemId.includes('robe') ||
    itemId.includes('tunic') ||
    itemId.includes('vest')
  ) {
    svg = renderArmor(p);
  } else if (itemId.includes('cape') || itemId.includes('cloak')) {
    svg = renderCape(p);
  } else if (itemId.includes('legs') || itemId.includes('greaves') || itemId.includes('chaps')) {
    svg = wrapSvg(
      `${dropShadowEllipse(18, 31, 9.5, 2.3)}
      <path d="M11 7 L25 7 L26 29 L20 29 L18 17 L16 29 L10 29 Z" fill="${p.main}" stroke="${p.edge}" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M12.5 8.5 L17 8.5 L15.5 27.5 L11.5 27.5 Z" fill="${p.light}" opacity="0.28"/>`
    );
  } else if (itemId.includes('boots')) {
    svg = wrapSvg(
      `${dropShadowEllipse(18, 31, 10, 2.3)}
      <path d="M12 8 L20 8 L20 22 L27 24 C28 24.5 28 28 26 28 L11 28 L11 8 Z" fill="${p.main}" stroke="${p.edge}" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M13 10 L17 10 L17 24 L13 24 Z" fill="${p.light}" opacity="0.25"/>`
    );
  } else if (itemId.includes('gloves') || itemId.includes('gauntlets') || itemId.includes('bracers')) {
    svg = wrapSvg(
      `${dropShadowEllipse(18, 31, 9.5, 2.2)}
      <path d="M12 26 L12 13 L15 11 L15 17 L17 10 L19.5 10 L19.5 17 L21.5 11 L24 12 L24 26 Z" fill="${p.main}" stroke="${p.edge}" stroke-width="1.35" stroke-linejoin="round"/>`
    );
  } else {
    svg = renderGenericTool(itemId);
  }

  iconCache.set(cacheKey, svg);
  return svg;
}

export function getEmptyEquipSlotIconSvg(slot: EquipmentSlot): string {
  const cached = emptySlotCache.get(slot);
  if (cached) return cached;

  let path = '';
  switch (slot) {
    case 'head':
      path = `<path d="M10 24 C10 12 13 8 18 8 C23 8 26 12 26 24 L23 26 L13 26 Z" fill="none" stroke="currentColor" stroke-width="1.8" opacity="0.52"/>
              <line x1="13" y1="19" x2="23" y2="19" stroke="currentColor" stroke-width="1.4" opacity="0.45"/>`;
      break;
    case 'cape':
      path = `<path d="M13 7 L23 7 L27 28 L18 25 L9 28 Z" fill="none" stroke="currentColor" stroke-width="1.8" opacity="0.52"/>`;
      break;
    case 'weapon':
      path = `<path d="M12 24 L26 8 L28 9.5 L14.5 26 Z" fill="none" stroke="currentColor" stroke-width="1.7" opacity="0.52"/>
              <line x1="10" y1="21" x2="17" y2="27" stroke="currentColor" stroke-width="1.8" opacity="0.52"/>`;
      break;
    case 'body':
      path = `<path d="M11 8 L25 8 L30 13 L26 17 L24 15 L24 28 L12 28 L12 15 L10 17 L6 13 Z" fill="none" stroke="currentColor" stroke-width="1.8" opacity="0.52"/>`;
      break;
    case 'shield':
      path = `<path d="M18 7 L28 10 L27 20 C26 24.5 22 28 18 29.5 C14 28 10 24.5 9 20 L8 10 Z" fill="none" stroke="currentColor" stroke-width="1.8" opacity="0.52"/>`;
      break;
    case 'legs':
      path = `<path d="M12 8 L24 8 L25 28 L20 28 L18 18 L16 28 L11 28 Z" fill="none" stroke="currentColor" stroke-width="1.8" opacity="0.52"/>`;
      break;
    case 'ammo':
      path = `<line x1="10" y1="26" x2="25" y2="11" stroke="currentColor" stroke-width="1.8" opacity="0.52"/>
              <path d="M27 9 L22 10 L26 14 Z" fill="currentColor" opacity="0.45"/>`;
      break;
    case 'ring':
      path = `<circle cx="18" cy="20" r="7.5" fill="none" stroke="currentColor" stroke-width="2" opacity="0.52"/>
              <polygon points="18,9 21,12.5 18,16 15,12.5" fill="none" stroke="currentColor" stroke-width="1.4" opacity="0.45"/>`;
      break;
  }

  const svg = wrapSvg(path, 'equip-empty-svg');
  emptySlotCache.set(slot, svg);
  return svg;
}
