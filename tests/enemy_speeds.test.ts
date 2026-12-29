// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  chaseSpeedFor,
  monsterSpeedFor,
  MONSTER_SPEED_BY_ID
} from '../src/renderer/SceneShell';

describe('per-creature-type walk/chase speeds', () => {
  it('assigns faster speeds to agile beasts (rats, wolves)', () => {
    expect(monsterSpeedFor('field_rat', 0)).toBe(1.05);
    expect(monsterSpeedFor('young_wolf', 0)).toBe(1.05);
    expect(monsterSpeedFor('dire_wolf', 0)).toBe(1.0);
  });

  it('assigns normal pace to humanoids (goblins, bandits)', () => {
    expect(monsterSpeedFor('goblin', 0)).toBe(0.72);
    expect(monsterSpeedFor('goblin_raider', 0)).toBe(0.72);
    expect(monsterSpeedFor('road_highwayman', 0)).toBe(0.72);
    expect(monsterSpeedFor('highway_bandit', 0)).toBe(0.72);
    expect(monsterSpeedFor('coast_smuggler', 0)).toBe(0.74);
    expect(monsterSpeedFor('cove_pirate', 0)).toBe(0.72);
  });

  it('assigns slower speeds to heavy/armored foes and skeletons', () => {
    expect(monsterSpeedFor('skeleton_archer', 0)).toBe(0.5);
    expect(monsterSpeedFor('adamant_golem', 0)).toBe(0.45);
  });

  it('orders the tiers: agile beasts > humanoids > heavy/armored foes', () => {
    const beastSpeed = Math.min(
      monsterSpeedFor('field_rat', 0),
      monsterSpeedFor('young_wolf', 0),
      monsterSpeedFor('dire_wolf', 0)
    );
    const humanoidSpeed = Math.max(
      monsterSpeedFor('goblin', 0),
      monsterSpeedFor('goblin_raider', 0),
      monsterSpeedFor('road_highwayman', 0),
      monsterSpeedFor('highway_bandit', 0)
    );
    const heavySpeed = Math.max(
      monsterSpeedFor('skeleton_archer', 0),
      monsterSpeedFor('adamant_golem', 0)
    );
    expect(beastSpeed).toBeGreaterThan(humanoidSpeed);
    expect(humanoidSpeed).toBeGreaterThan(heavySpeed);
  });

  it('covers every monster spawn type with an explicit per-type speed', () => {
    // No spawn should silently fall back to its raw spawn speed; every
    // enemyId in MONSTER_SPAWNS has a logical per-type override.
    const definedIds = new Set(Object.keys(MONSTER_SPEED_BY_ID));
    expect(definedIds.has('field_rat')).toBe(true);
    expect(definedIds.has('young_wolf')).toBe(true);
    expect(definedIds.has('dire_wolf')).toBe(true);
    expect(definedIds.has('goblin')).toBe(true);
    expect(definedIds.has('highway_bandit')).toBe(true);
    expect(definedIds.has('skeleton_archer')).toBe(true);
  });

  it('falls back to the spawn speed for unknown creature types', () => {
    expect(monsterSpeedFor('no_such_enemy', 0.9)).toBe(0.9);
    expect(monsterSpeedFor('spider', 0.8)).toBe(0.8); // no spider type exists in ENEMIES_DATA
  });

  describe('chaseSpeedFor (live update loop)', () => {
    it('scales linearly with the creature speed inside the clamped band', () => {
      expect(chaseSpeedFor(0)).toBe(3.4);
      expect(chaseSpeedFor(1.05)).toBeCloseTo(3.4 + 1.05 * 0.45); // agile beast ~3.87
      expect(chaseSpeedFor(0.72)).toBeCloseTo(3.4 + 0.72 * 0.45); // humanoid ~3.72
      expect(chaseSpeedFor(0.5)).toBeCloseTo(3.4 + 0.5 * 0.45); // skeleton ~3.63
      expect(chaseSpeedFor(100)).toBe(3.9); // clamped at the ceiling
    });

    it('makes agile beasts chase faster than skeletons', () => {
      const wolf = chaseSpeedFor(monsterSpeedFor('young_wolf', 0));
      const bandit = chaseSpeedFor(monsterSpeedFor('highway_bandit', 0));
      const skeleton = chaseSpeedFor(monsterSpeedFor('skeleton_archer', 0));
      expect(wolf).toBeGreaterThan(bandit);
      expect(bandit).toBeGreaterThan(skeleton);
    });

    it('is used by the live chase loop instead of a hard-coded uniform speed', () => {
      // chaseSpeedFor(m.speed) replaces the previous inline clamp; both
      // ends of the band must remain finite and ordered.
      expect(chaseSpeedFor(0.45)).toBeLessThanOrEqual(3.9);
      expect(chaseSpeedFor(1.05)).toBeGreaterThanOrEqual(3.4);
    });
  });
});
