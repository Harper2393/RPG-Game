import { getTotalCarriedWeightKg } from './items';
import { GameState } from './types';

/**
 * OSRS-style Run Energy economy.
 *
 * A tick is 600 ms (TICK_MS in combat.ts). Moving at run speed (~6 tiles/s)
 * covers ~3.6 tiles per tick; walking (~3.3 tiles/s) covers ~2.0 tiles per
 * tick; standing still covers ~0. The threshold below splits those regimes.
 *
 * Drain scales smoothly with total worn+carried weight: 1x at 0 kg, linear up
 * to 2x at 40 kg, then capped at 2x.
 */

/** Drain per movement tick at 0 kg (on a 0–100 energy scale). */
export const RUN_BASE_DRAIN_PER_TICK = 0.6;

/** Passive regeneration per tick while walking or standing still. */
export const RUN_REGEN_PER_TICK = 0.4;

/** Total weight (kg) at which the drain reaches its 2x cap. */
export const RUN_WEIGHT_MULTIPLIER_REF_KG = 40;

/** Hard cap on the drain multiplier (~2x at 40+ kg). */
export const RUN_MAX_DRAIN_MULTIPLIER = 2;

/**
 * Tiles per tick that separate walking (~2.0) from running (~3.6) at a 600 ms
 * tick. Movement below this regen/regenerates; at or above it drains.
 */
export const RUN_WALK_SPLIT_TILES = 2.6;

/**
 * Movement per tick above this distance is a teleport/respawn, not
 * locomotion, so it neither drains nor regenerates run energy.
 */
export const RUN_TELEPORT_DISTANCE_TILES = 40;

/**
 * Drain multiplier for a given total weight: 1x at 0 kg, reaching 2x at
 * RUN_WEIGHT_MULTIPLIER_REF_KG and staying capped there beyond it.
 */
export function getRunEnergyDrainMultiplier(totalKg: number): number {
  if (!Number.isFinite(totalKg) || totalKg <= 0) return 1;
  return Math.min(
    RUN_MAX_DRAIN_MULTIPLIER,
    1 + totalKg / RUN_WEIGHT_MULTIPLIER_REF_KG
  );
}

/** Actual run-energy drained per movement tick at the given total weight. */
export function getRunEnergyDrainPerTick(totalKg: number): number {
  return RUN_BASE_DRAIN_PER_TICK * getRunEnergyDrainMultiplier(totalKg);
}

export interface RunEnergyTickResult {
  /** Energy after applying this tick (0–100). */
  energy: number;
  /** True when this tick drained energy (running at run speed). */
  drained: boolean;
  /** True when this tick passively regenerated energy (walking/standing). */
  regen: boolean;
  /** Drain multiplier applied this tick (1 when not draining). */
  multiplier: number;
}

/**
 * Apply one tick of Run Energy change based on how far the player moved since
 * the last tick and their total worn+carried weight.
 *
 * - Teleport/respawn (> RUN_TELEPORT_DISTANCE_TILES): no change.
 * - Running (moved >= RUN_WALK_SPLIT_TILES): drain, scaled by weight.
 * - Walking/standing (moved < threshold): passive regeneration.
 */
export function stepRunEnergy(
  state: GameState,
  movedDistanceTiles: number
): RunEnergyTickResult {
  const current =
    Number.isFinite(state.runEnergy) && state.runEnergy >= 0
      ? state.runEnergy
      : 100;

  if (!Number.isFinite(movedDistanceTiles)) {
    return { energy: current, drained: false, regen: false, multiplier: 1 };
  }

  // Teleport / respawn: skip economy changes entirely.
  if (movedDistanceTiles > RUN_TELEPORT_DISTANCE_TILES) {
    return { energy: current, drained: false, regen: false, multiplier: 1 };
  }

  if (movedDistanceTiles >= RUN_WALK_SPLIT_TILES) {
    const totalKg = getTotalCarriedWeightKg(state);
    const multiplier = getRunEnergyDrainMultiplier(totalKg);
    const energy = Math.max(0, current - getRunEnergyDrainPerTick(totalKg));
    state.runEnergy = energy;
    return { energy, drained: true, regen: false, multiplier };
  }

  const energy = Math.min(100, current + RUN_REGEN_PER_TICK);
  state.runEnergy = energy;
  return { energy, drained: false, regen: true, multiplier: 1 };
}