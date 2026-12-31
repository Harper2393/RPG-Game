/**
 * Canonical Dawnport region bounds (zone boundary config).
 *
 * Single source of truth shared by the world builder (dawnportExpansion.ts) and
 * the audio/banner zone detection (MusicPlayer.detectMusicZone) so the area
 * banner and the Dawnport harbor theme always agree.
 *
 * The 2x-expanded city land footprint is x ∈ [44, 160], z ∈ [-64, 76]. The east
 * waterfront pier / dock deck extends seaward over the harbor to x ≈ 170 for
 * z ∈ [0, 12] (registered as the `dawnport_east_quay` walkable deck), so those
 * walkable dock tiles are part of the Dawnport region too — otherwise the music
 * and banner would drop to "wilderness" while standing on the pier.
 */

// Land footprint (2x expanded).
export const DAWNPORT_REGION_MIN_X = 44.0;
export const DAWNPORT_REGION_MAX_X = 160.0;
export const DAWNPORT_REGION_MIN_Z = -64.0;
export const DAWNPORT_REGION_MAX_Z = 76.0;

// East waterfront pier / dock deck (extends seaward over the harbor).
export const DAWNPORT_PIER_MIN_X = 150.0;
export const DAWNPORT_PIER_MAX_X = 170.0;
export const DAWNPORT_PIER_MIN_Z = 0.0;
export const DAWNPORT_PIER_MAX_Z = 12.0;

export function isInDawnportRegion(x: number, z: number): boolean {
  if (
    x >= DAWNPORT_REGION_MIN_X && x <= DAWNPORT_REGION_MAX_X &&
    z >= DAWNPORT_REGION_MIN_Z && z <= DAWNPORT_REGION_MAX_Z
  ) {
    return true;
  }
  return (
    x >= DAWNPORT_PIER_MIN_X && x <= DAWNPORT_PIER_MAX_X &&
    z >= DAWNPORT_PIER_MIN_Z && z <= DAWNPORT_PIER_MAX_Z
  );
}
