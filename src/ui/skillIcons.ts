import { SkillId } from '../engine/types';

/**
 * Crisp procedural SVG icons for all 12 Eldoria RPG / OSRS skills.
 * Designed with high-contrast silhouettes, distinct color palettes,
 * and scalable vector paths optimized for small badges and full guides.
 */

export const SKILL_ICONS: Record<SkillId, string> = {
  attack: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="100%" height="100%" class="skill-icon-svg attack-icon" aria-hidden="true">
  <defs>
    <linearGradient id="atk-blade" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="50%" stop-color="#cbd5e1"/>
      <stop offset="100%" stop-color="#64748b"/>
    </linearGradient>
    <linearGradient id="atk-hilt" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fbbf24"/>
      <stop offset="100%" stop-color="#b45309"/>
    </linearGradient>
  </defs>
  <!-- Crossed Swords -->
  <path d="M26 4 L28 6 L12 22 L9 21 L8 24 L5 24 L5 21 L8 20 L7 17 L23 3 Z" fill="url(#atk-blade)" stroke="#1e293b" stroke-width="0.8"/>
  <path d="M6 4 L4 6 L20 22 L23 21 L24 24 L27 24 L27 21 L24 20 L25 17 L9 3 Z" fill="url(#atk-blade)" stroke="#1e293b" stroke-width="0.8"/>
  <rect x="6.5" y="19" width="3" height="3" rx="0.5" transform="rotate(45 8 20.5)" fill="url(#atk-hilt)" stroke="#78350f" stroke-width="0.6"/>
  <rect x="22.5" y="19" width="3" height="3" rx="0.5" transform="rotate(45 24 20.5)" fill="url(#atk-hilt)" stroke="#78350f" stroke-width="0.6"/>
  <circle cx="4.5" cy="24.5" r="1.5" fill="url(#atk-hilt)"/>
  <circle cx="27.5" cy="24.5" r="1.5" fill="url(#atk-hilt)"/>
</svg>`,

  strength: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="100%" height="100%" class="skill-icon-svg strength-icon" aria-hidden="true">
  <defs>
    <linearGradient id="str-grad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fca5a5"/>
      <stop offset="40%" stop-color="#ef4444"/>
      <stop offset="100%" stop-color="#991b1b"/>
    </linearGradient>
  </defs>
  <!-- Flexing Bicep & Fist -->
  <path d="M7 26 C7 21, 10 18, 14 18 C17 18, 18 15, 18 12 C18 9, 21 7, 24 8 C27 9, 28 12, 27 15 C26 17, 25 18, 23 18 C25 20, 26 23, 24 26 C22 28, 17 28, 13 28 Z" fill="url(#str-grad)" stroke="#450a0a" stroke-width="1.2"/>
  <!-- Muscle Definition Lines -->
  <path d="M15 17 C17 14, 21 11, 23 12" stroke="#fecaca" stroke-width="1.2" stroke-linecap="round" fill="none"/>
  <path d="M19 19 C21 18, 23 19, 24 21" stroke="#7f1d1d" stroke-width="1" stroke-linecap="round" fill="none"/>
  <!-- Clenched Knuckles -->
  <circle cx="25" cy="9.5" r="1.4" fill="#fecaca"/>
  <circle cx="27" cy="11.5" r="1.4" fill="#fecaca"/>
</svg>`,

  defence: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="100%" height="100%" class="skill-icon-svg defence-icon" aria-hidden="true">
  <defs>
    <linearGradient id="def-shield" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#93c5fd"/>
      <stop offset="45%" stop-color="#3b82f6"/>
      <stop offset="100%" stop-color="#1e3a8a"/>
    </linearGradient>
    <linearGradient id="def-rim" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#fef08a"/>
      <stop offset="100%" stop-color="#ca8a04"/>
    </linearGradient>
  </defs>
  <!-- Kite Shield -->
  <path d="M16 3 C22 3, 27 5, 27 9 C27 19, 22 26, 16 29 C10 26, 5 19, 5 9 C5 5, 10 3, 16 3 Z" fill="url(#def-shield)" stroke="url(#def-rim)" stroke-width="2"/>
  <!-- Shield Boss & Emblems -->
  <path d="M16 6 L24 9.5 C24 17.5, 20.5 23.5, 16 26 C11.5 23.5, 8 17.5, 8 9.5 Z" fill="none" stroke="#60a5fa" stroke-width="0.9" opacity="0.75"/>
  <circle cx="16" cy="15" r="3.5" fill="url(#def-rim)" stroke="#713f12" stroke-width="0.8"/>
  <circle cx="16" cy="15" r="1.5" fill="#fef9c3"/>
</svg>`,

  hitpoints: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="100%" height="100%" class="skill-icon-svg hitpoints-icon" aria-hidden="true">
  <defs>
    <linearGradient id="hp-grad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#f87171"/>
      <stop offset="35%" stop-color="#dc2626"/>
      <stop offset="100%" stop-color="#7f1d1d"/>
    </linearGradient>
  </defs>
  <!-- Anatomical OSRS Heart -->
  <path d="M16 28 C14 26, 4 19, 4 11 C4 6.5, 7.5 3.5, 12 3.5 C14.5 3.5, 15.5 4.5, 16 6 C16.5 4.5, 17.5 3.5, 20 3.5 C24.5 3.5, 28 6.5, 28 11 C28 19, 18 26, 16 28 Z" fill="url(#hp-grad)" stroke="#450a0a" stroke-width="1.4"/>
  <!-- Gloss Specular Highlight -->
  <path d="M8 8 C9.5 5.5, 12 5.5, 13.5 7 C12 7.5, 9 9, 8 12 C7.5 10.5, 7.5 9, 8 8 Z" fill="#fecaca" opacity="0.85"/>
  <circle cx="22" cy="7.5" r="1.2" fill="#fecaca" opacity="0.7"/>
</svg>`,

  ranged: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="100%" height="100%" class="skill-icon-svg ranged-icon" aria-hidden="true">
  <defs>
    <linearGradient id="rng-wood" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#d97706"/>
      <stop offset="100%" stop-color="#78350f"/>
    </linearGradient>
  </defs>
  <!-- Longbow Stave -->
  <path d="M7 6 C18 10, 24 16, 26 26" fill="none" stroke="url(#rng-wood)" stroke-width="2.8" stroke-linecap="round"/>
  <!-- Bowstring -->
  <line x1="7" y1="6" x2="26" y2="26" stroke="#f8fafc" stroke-width="0.9" stroke-dasharray="0"/>
  <!-- Arrow -->
  <line x1="5" y1="27" x2="24" y2="8" stroke="#cbd5e1" stroke-width="1.6"/>
  <!-- Arrowhead -->
  <path d="M22 6 L27 5 L26 10 Z" fill="#94a3b8" stroke="#1e293b" stroke-width="0.6"/>
  <!-- Fletching Feathers -->
  <path d="M5 27 L4 23 L7 25 Z" fill="#ef4444"/>
  <path d="M5 27 L9 28 L7 25 Z" fill="#3b82f6"/>
</svg>`,

  magic: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="100%" height="100%" class="skill-icon-svg magic-icon" aria-hidden="true">
  <defs>
    <linearGradient id="mag-core" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#c084fc"/>
      <stop offset="50%" stop-color="#9333ea"/>
      <stop offset="100%" stop-color="#581c87"/>
    </linearGradient>
    <radialGradient id="mag-glow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#67e8f9" stop-opacity="1"/>
      <stop offset="60%" stop-color="#3b82f6" stop-opacity="0.6"/>
      <stop offset="100%" stop-color="#1d4ed8" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <!-- Magic Aura -->
  <circle cx="16" cy="16" r="13" fill="url(#mag-glow)"/>
  <!-- Four-Point Arcane Star -->
  <path d="M16 3 L18.5 12 L28 16 L18.5 20 L16 29 L13.5 20 L4 16 L13.5 12 Z" fill="url(#mag-core)" stroke="#fae8ff" stroke-width="1.2"/>
  <!-- Inner Rune Spark -->
  <path d="M16 8 L17.5 14.5 L24 16 L17.5 17.5 L16 24 L14.5 17.5 L8 16 L14.5 14.5 Z" fill="#38bdf8"/>
  <circle cx="16" cy="16" r="2.5" fill="#ffffff"/>
</svg>`,

  woodcutting: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="100%" height="100%" class="skill-icon-svg woodcutting-icon" aria-hidden="true">
  <defs>
    <linearGradient id="wc-steel" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#e2e8f0"/>
      <stop offset="60%" stop-color="#94a3b8"/>
      <stop offset="100%" stop-color="#475569"/>
    </linearGradient>
    <linearGradient id="wc-handle" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#d97706"/>
      <stop offset="100%" stop-color="#78350f"/>
    </linearGradient>
  </defs>
  <!-- Timber Log Base -->
  <ellipse cx="16" cy="26" rx="10" ry="3.5" fill="#78350f" stroke="#451a03" stroke-width="1.2"/>
  <ellipse cx="16" cy="26" rx="6" ry="2" fill="#b45309"/>
  <!-- Axe Shaft -->
  <path d="M18 6 L8 25" stroke="url(#wc-handle)" stroke-width="2.5" stroke-linecap="round"/>
  <!-- Axe Head -->
  <path d="M17 5 C21 3, 27 6, 26 12 C24 13, 20 12, 17 11 Z" fill="url(#wc-steel)" stroke="#1e293b" stroke-width="1"/>
  <path d="M15 7 L14 10 L18 10 L18 7 Z" fill="#94a3b8"/>
</svg>`,

  mining: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="100%" height="100%" class="skill-icon-svg mining-icon" aria-hidden="true">
  <defs>
    <linearGradient id="min-pick" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#f1f5f9"/>
      <stop offset="50%" stop-color="#94a3b8"/>
      <stop offset="100%" stop-color="#334155"/>
    </linearGradient>
    <linearGradient id="min-ore" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#38bdf8"/>
      <stop offset="50%" stop-color="#0284c7"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
  </defs>
  <!-- Ore Rock -->
  <path d="M12 28 L6 22 L9 17 L16 19 L19 25 L16 29 Z" fill="url(#min-ore)" stroke="#0c4a6e" stroke-width="1"/>
  <polygon points="9,19 12,22 10,24" fill="#bae6fd" opacity="0.8"/>
  <!-- Pickaxe Shaft -->
  <line x1="8" y1="26" x2="25" y2="7" stroke="#b45309" stroke-width="2.4" stroke-linecap="round"/>
  <!-- Curved Pick Head -->
  <path d="M18 5 C23 7, 27 12, 28 17 C26 16, 24 14, 21 14 C19 11, 17 8, 14 6 C15 5.5, 16.5 5, 18 5 Z" fill="url(#min-pick)" stroke="#0f172a" stroke-width="1"/>
</svg>`,

  fishing: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="100%" height="100%" class="skill-icon-svg fishing-icon" aria-hidden="true">
  <defs>
    <linearGradient id="fish-scale" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#67e8f9"/>
      <stop offset="40%" stop-color="#0284c7"/>
      <stop offset="100%" stop-color="#0369a1"/>
    </linearGradient>
  </defs>
  <!-- Leaping Fish Body -->
  <path d="M26 11 C23 7, 16 7, 10 11 C7 13, 5 17, 7 20 C10 24, 18 24, 23 20 C25 18, 27 15, 26 11 Z" fill="url(#fish-scale)" stroke="#082f49" stroke-width="1.2"/>
  <!-- Tail Fin -->
  <path d="M7 20 L3 24 L5 18 L3 14 L7 17 Z" fill="#38bdf8" stroke="#082f49" stroke-width="0.8"/>
  <!-- Dorsal Fin -->
  <path d="M16 8 C18 5, 21 6, 22 8 Z" fill="#38bdf8"/>
  <!-- Eye & Gill -->
  <circle cx="22" cy="14" r="1.5" fill="#f8fafc"/>
  <circle cx="22.5" cy="14" r="0.8" fill="#0f172a"/>
  <path d="M19 12 C18 14, 18 16, 19 18" stroke="#0369a1" stroke-width="1" fill="none"/>
  <!-- Water Splash Ripples -->
  <path d="M6 26 C12 28, 20 28, 26 26" stroke="#93c5fd" stroke-width="1.4" stroke-linecap="round" fill="none"/>
</svg>`,

  cooking: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="100%" height="100%" class="skill-icon-svg cooking-icon" aria-hidden="true">
  <defs>
    <linearGradient id="cook-flame" x1="0%" y1="100%" x2="0%" y2="0%">
      <stop offset="0%" stop-color="#dc2626"/>
      <stop offset="50%" stop-color="#f97316"/>
      <stop offset="100%" stop-color="#facc15"/>
    </linearGradient>
    <linearGradient id="cook-pot" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#475569"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
  </defs>
  <!-- Roasting Cauldron / Pan -->
  <path d="M6 14 L26 14 C25 21, 21 24, 16 24 C11 24, 7 21, 6 14 Z" fill="url(#cook-pot)" stroke="#020617" stroke-width="1.2"/>
  <rect x="4" y="12" width="24" height="3" rx="1.5" fill="#64748b" stroke="#020617" stroke-width="0.8"/>
  <!-- Roasting Fire Beneath -->
  <path d="M11 29 C9 27, 9 25, 11 24 C13 25, 14 27, 16 25 C18 27, 19 25, 21 24 C23 25, 23 27, 21 29 Z" fill="url(#cook-flame)"/>
  <!-- Steam Plumes -->
  <path d="M12 9 C11 7, 13 5, 12 3" stroke="#f1f5f9" stroke-width="1.2" stroke-linecap="round" fill="none" opacity="0.85"/>
  <path d="M16 10 C15 7, 17 5, 16 3" stroke="#f1f5f9" stroke-width="1.4" stroke-linecap="round" fill="none" opacity="0.9"/>
  <path d="M20 9 C19 7, 21 5, 20 3" stroke="#f1f5f9" stroke-width="1.2" stroke-linecap="round" fill="none" opacity="0.85"/>
</svg>`,

  smithing: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="100%" height="100%" class="skill-icon-svg smithing-icon" aria-hidden="true">
  <defs>
    <linearGradient id="smith-anvil" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#64748b"/>
      <stop offset="60%" stop-color="#334155"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
    <linearGradient id="smith-hot" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#f97316"/>
      <stop offset="50%" stop-color="#fde047"/>
      <stop offset="100%" stop-color="#ea580c"/>
    </linearGradient>
  </defs>
  <!-- Blacksmith Anvil -->
  <path d="M5 16 L22 16 C25 16, 27 18, 28 20 L24 20 L25 24 L27 27 L5 27 L7 24 L8 20 L5 20 Z" fill="url(#smith-anvil)" stroke="#020617" stroke-width="1.2"/>
  <!-- Red-Hot Glowing Metal Bar on Anvil -->
  <rect x="10" y="14" width="9" height="3" rx="0.6" fill="url(#smith-hot)" stroke="#b45309" stroke-width="0.6"/>
  <!-- Hammer Striking -->
  <rect x="17" y="5" width="8" height="4.5" rx="1" transform="rotate(-25 21 7)" fill="#cbd5e1" stroke="#1e293b" stroke-width="0.8"/>
  <line x1="21" y1="7" x2="15" y2="2" stroke="#b45309" stroke-width="2" stroke-linecap="round"/>
  <!-- Sparks -->
  <circle cx="11" cy="12" r="0.8" fill="#fde047"/>
  <circle cx="19" cy="11" r="0.9" fill="#fde047"/>
</svg>`,

  crafting: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="100%" height="100%" class="skill-icon-svg crafting-icon" aria-hidden="true">
  <defs>
    <linearGradient id="craft-gem" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#6ee7b7"/>
      <stop offset="40%" stop-color="#10b981"/>
      <stop offset="100%" stop-color="#064e3b"/>
    </linearGradient>
    <linearGradient id="craft-needle" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="100%" stop-color="#94a3b8"/>
    </linearGradient>
  </defs>
  <!-- Faceted Emerald Gem -->
  <polygon points="16,6 23,11 20,20 12,20 9,11" fill="url(#craft-gem)" stroke="#022c22" stroke-width="1.2"/>
  <polygon points="16,6 20,11 16,15 12,11" fill="#a7f3d0" opacity="0.8"/>
  <line x1="16" y1="15" x2="16" y2="20" stroke="#047857" stroke-width="0.8"/>
  <line x1="12" y1="11" x2="12" y2="20" stroke="#047857" stroke-width="0.8"/>
  <line x1="20" y1="11" x2="20" y2="20" stroke="#047857" stroke-width="0.8"/>
  <!-- Crafting Needle Crossing -->
  <line x1="6" y1="26" x2="26" y2="6" stroke="url(#craft-needle)" stroke-width="1.4" stroke-linecap="round"/>
  <!-- Needle Eye -->
  <ellipse cx="24.5" cy="7.5" rx="0.9" ry="1.8" transform="rotate(-45 24.5 7.5)" fill="#0f172a"/>
  <!-- Spool / Golden Thread Swirl -->
  <path d="M23 9 C26 14, 21 19, 17 21 C13 23, 8 21, 6 25" stroke="#f59e0b" stroke-width="1" stroke-dasharray="2,1.5" fill="none"/>
</svg>`
};

export function getSkillIconSvg(skillId: SkillId): string {
  return SKILL_ICONS[skillId] ?? '';
}

export const SKILL_ICON_SVGS = SKILL_ICONS;
