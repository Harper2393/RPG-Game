export type PrayerId =
  | 'thick_skin'
  | 'burst_of_strength'
  | 'clarity_of_thought'
  | 'protect_from_melee';

export interface PrayerDef {
  id: PrayerId;
  name: string;
  description: string;
  bonusText: string;
  drainIntervalTicks: number; // Ticks per drain point
  iconSvg: string;
}

export const PRAYERS_DATA: readonly PrayerDef[] = [
  {
    id: 'thick_skin',
    name: 'Thick Skin',
    description: 'Hardens skin and armor, increasing effective defence by 15%.',
    bonusText: '+15% Defence',
    drainIntervalTicks: 6,
    iconSvg:
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>' +
      '</svg>'
  },
  {
    id: 'burst_of_strength',
    name: 'Burst of Strength',
    description: 'Channels divine power into blows, increasing effective strength and max hit by 15%.',
    bonusText: '+15% Strength',
    drainIntervalTicks: 6,
    iconSvg:
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M6 18h12M6 14h12M9 10h6M11 3h2v3h-2zM5 21h14"/>' +
      '</svg>'
  },
  {
    id: 'clarity_of_thought',
    name: 'Clarity of Thought',
    description: 'Sharpens inner focus, increasing attack accuracy roll by 15%.',
    bonusText: '+15% Attack',
    drainIntervalTicks: 6,
    iconSvg:
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<circle cx="12" cy="12" r="10"/>' +
      '<path d="M12 16v-4M12 8h.01"/>' +
      '</svg>'
  },
  {
    id: 'protect_from_melee',
    name: 'Protect from Melee',
    description: 'Erects a protective aura that completely shields against incoming enemy melee attacks.',
    bonusText: 'Blocks 100% Melee Damage',
    drainIntervalTicks: 4,
    iconSvg:
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M14.5 17.5L3 6V3h3l11.5 11.5"/>' +
      '<path d="M13 19l6-6M16 22l5-5M19 13l2-2"/>' +
      '</svg>'
  }
] as const;

export function getPrayerDef(id: PrayerId): PrayerDef | undefined {
  return PRAYERS_DATA.find((p) => p.id === id);
}
