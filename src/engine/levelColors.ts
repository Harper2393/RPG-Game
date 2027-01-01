/**
 * OSRS-style enemy level colours relative to the player's combat level.
 *
 * Green = weaker, yellow = equal, orange = slightly stronger, red = much
 * stronger. The thresholds mirror the classic OSRS nameplate palette.
 */
export function getOsrsLevelColor(monsterLevel: number, playerLevel: number): string {
  const diff = monsterLevel - playerLevel;
  if (diff <= -10) return '#00ff00';
  if (diff <= -7) return '#40ff00';
  if (diff <= -4) return '#80ff00';
  if (diff <= -1) return '#c0ff00';
  if (diff === 0) return '#ffff00';
  if (diff <= 3) return '#ffc000';
  if (diff <= 6) return '#ff8000';
  if (diff <= 9) return '#ff4000';
  return '#ff0000';
}