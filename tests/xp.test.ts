import { describe, expect, it } from 'vitest';
import {
  MAX_LEVEL,
  MAX_XP,
  calculateCombatLevel,
  createInitialSkills,
  grantSkillXp,
  levelForXp,
  levelProgress,
  xpForLevel,
  xpToNextLevel
} from '../src/engine/xp';

describe('XP Curve & Combat Level', () => {
  it('matches exact OSRS exponential XP milestones', () => {
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(2)).toBe(83);
    expect(xpForLevel(10)).toBe(1154);
    expect(xpForLevel(99)).toBe(13034431);
    expect(MAX_XP).toBe(13034431);
  });

  it('clamps out-of-range levels to 1..99', () => {
    expect(xpForLevel(0)).toBe(0);
    expect(xpForLevel(-5)).toBe(0);
    expect(xpForLevel(120)).toBe(xpForLevel(MAX_LEVEL));
  });

  it('maps XP back to level monotonically and caps at 99', () => {
    expect(levelForXp(-100)).toBe(1);
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(82)).toBe(1);
    expect(levelForXp(83)).toBe(2);
    expect(levelForXp(1153.9)).toBe(9);
    expect(levelForXp(1154)).toBe(10);
    expect(levelForXp(13034431)).toBe(99);
    expect(levelForXp(50000000)).toBe(99);
  });

  it('computes xpToNextLevel and levelProgress accurately', () => {
    expect(xpToNextLevel(0)).toBe(83);
    expect(xpToNextLevel(83)).toBe(xpForLevel(3) - xpForLevel(2));
    expect(xpToNextLevel(MAX_XP)).toBe(0);

    expect(levelProgress(0)).toBe(0);
    expect(levelProgress(41.5)).toBeCloseTo(0.5, 2);
    expect(levelProgress(MAX_XP)).toBe(1);
  });

  it('initializes Hitpoints at level 10 (1154 XP) and all other skills at level 1', () => {
    const skills = createInitialSkills();
    expect(skills.hitpoints.level).toBe(10);
    expect(skills.hitpoints.xp).toBe(1154);
    expect(skills.attack.level).toBe(1);
    expect(skills.attack.xp).toBe(0);
    expect(skills.ranged.level).toBe(1);
    expect(skills.magic.level).toBe(1);
    expect(skills.smithing.level).toBe(1);
  });

  it('calculates combat level across melee, ranged, and magic builds', () => {
    const starter = createInitialSkills();
    expect(calculateCombatLevel(starter)).toBe(3);

    const melee = createInitialSkills();
    melee.attack.level = 40;
    melee.strength.level = 40;
    melee.defence.level = 30;
    melee.hitpoints.level = 35;
    expect(calculateCombatLevel(melee)).toBe(
      Math.floor(0.25 * (30 + 35) + 0.325 * (40 + 40))
    );

    const ranger = createInitialSkills();
    ranger.ranged.level = 60;
    ranger.defence.level = 20;
    ranger.hitpoints.level = 50;
    expect(calculateCombatLevel(ranger)).toBe(
      Math.floor(0.25 * (20 + 50) + 0.325 * Math.floor(60 * 1.5))
    );

    const mage = createInitialSkills();
    mage.magic.level = 70;
    expect(calculateCombatLevel(mage)).toBe(
      Math.floor(0.25 * (1 + 10) + 0.325 * Math.floor(70 * 1.5))
    );
  });

  it('grants XP, detects level-ups, and caps at MAX_XP', () => {
    const skills = createInitialSkills();
    const res = grantSkillXp(skills, 'attack', 200);
    expect(res.leveledUp).toBe(true);
    expect(res.oldLevel).toBe(1);
    expect(res.newLevel).toBe(levelForXp(200));

    const cap = grantSkillXp(skills, 'attack', 999999999);
    expect(cap.newLevel).toBe(99);
    expect(skills.attack.xp).toBe(MAX_XP);
  });
});
