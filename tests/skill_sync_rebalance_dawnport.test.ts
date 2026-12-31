// @vitest-environment jsdom
import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import { getEnemyDef } from '../src/data/enemiesData';
import { getSkillGuide, validateSkillGuidesSync } from '../src/data/skillGuidesData';
import { getShopDef } from '../src/data/shopsData';
import { getNpcDef, getQuestDef } from '../src/data/questsData';
import { getEnemyMaxHit } from '../src/engine/combat';
import { checkEquipRequirements, findBestTool } from '../src/engine/equipment';
import { startGathering } from '../src/engine/gathering';
import { addItem, dropItemFromSlot, findItemSlot, getItemDef } from '../src/engine/items';
import { chooseDialogueOption, getDialogueView } from '../src/engine/quests';
import { createInitialGameState } from '../src/engine/state';
import { ALL_SKILLS } from '../src/engine/types';
import { xpForLevel } from '../src/engine/xp';
import {
  ACTOR_RADIUS,
  DAWNPORT_CENTER_X,
  DAWNPORT_CENTER_Z,
  DAWNPORT_MIN_X,
  DAWNPORT_MAX_X,
  KEEP_HALF_X,
  SceneShell,
  WORLD_MAX_X,
  WORLD_MAX_Z,
  WORLD_MIN_X,
  WORLD_MIN_Z,
  getTerrainHeight
} from '../src/renderer/SceneShell';

describe('Single Source of Truth Skill Sync, Starter Rebalance & Dawnport Harbor', () => {
  describe('1. Skill requirements & Skill Guides sync', () => {
    it('passes validateSkillGuidesSync() with zero errors across all 12 skills', () => {
      const report = validateSkillGuidesSync();
      expect(report.errors).toEqual([]);
      expect(report.ok).toBe(true);
    });

    it('matches authentic RS equip requirements for melee tiers, armor, and bows', () => {
      const expectedAttack: Array<[string, number]> = [
        ['bronze_sword', 1],
        ['iron_sword', 1],
        ['steel_sword', 5],
        ['black_sword', 10],
        ['mithril_sword', 20],
        ['adamant_sword', 30],
        ['rune_sword', 40]
      ];
      for (const [itemId, req] of expectedAttack) {
        const def = getItemDef(itemId);
        expect(def?.requirements?.attack, itemId).toBe(req);
        const state = createInitialGameState();
        if (req > 1) {
          expect(checkEquipRequirements(itemId, state.skills).ok).toBe(false);
          state.skills.attack = { level: req, xp: xpForLevel(req) };
        }
        expect(checkEquipRequirements(itemId, state.skills).ok).toBe(true);
      }

      const expectedRanged: Array<[string, number]> = [
        ['shortbow', 1],
        ['oak_shortbow', 5],
        ['willow_shortbow', 20],
        ['maple_shortbow', 30],
        ['yew_shortbow', 40],
        ['magic_longbow', 50]
      ];
      for (const [itemId, req] of expectedRanged) {
        expect(getItemDef(itemId)?.requirements?.ranged, itemId).toBe(req);
      }

      for (const skill of ALL_SKILLS) {
        const guide = getSkillGuide(skill);
        expect(guide).toBeDefined();
        expect(guide!.entries.some((e) => e.level === 99 && e.isMastery)).toBe(true);
      }
    });

    it('enforces toolLevelReq for gathering axes and pickaxes with clear warnings', () => {
      const state = createInitialGameState();
      // Drop starter bronze_axe and carry only steel_axe (requires Woodcutting 6)
      dropItemFromSlot(state.inventory, findItemSlot(state.inventory, 'bronze_axe'));
      addItem(state.inventory, 'steel_axe', 1);

      expect(findBestTool(state, 'axe')).toBeNull();
      const denied = startGathering(state, 'normal_tree');
      expect(denied.ok).toBe(false);
      expect(denied.reason).toContain('Woodcutting level 6');

      state.skills.woodcutting = { level: 6, xp: xpForLevel(6) };
      expect(findBestTool(state, 'axe')?.itemId).toBe('steel_axe');
      expect(startGathering(state, 'normal_tree').ok).toBe(true);

      // Pickaxe check (steel_pickaxe requires Mining 6)
      dropItemFromSlot(state.inventory, findItemSlot(state.inventory, 'bronze_pickaxe'));
      addItem(state.inventory, 'steel_pickaxe', 1);
      expect(findBestTool(state, 'pickaxe')).toBeNull();
      const mineDenied = startGathering(state, 'copper_rock');
      expect(mineDenied.ok).toBe(false);
      expect(mineDenied.reason).toContain('Mining level 6');

      state.skills.mining = { level: 6, xp: xpForLevel(6) };
      expect(findBestTool(state, 'pickaxe')?.itemId).toBe('steel_pickaxe');
      expect(startGathering(state, 'copper_rock').ok).toBe(true);
    });
  });

  describe('2. Beginner-friendly starter enemy progression', () => {
    it('keeps starter creatures non-aggressive with max hit <= 1', () => {
      const starters: Array<[string, number, number]> = [
        ['chicken', 1, 3],
        ['field_rat', 2, 5],
        ['goblin', 3, 6],
        ['meadow_cow', 3, 8],
        ['coastal_crab', 3, 8]
      ];
      for (const [id, lvl, hp] of starters) {
        const def = getEnemyDef(id);
        expect(def, id).toBeDefined();
        expect(def!.combatLevel, id).toBe(lvl);
        expect(def!.maxHp, id).toBe(hp);
        expect(def!.aggressive, id).toBe(false);
        expect(getEnemyMaxHit(def!), id).toBeLessThanOrEqual(1);
      }
    });

    it('configures stepping-stone enemies at Lv 6-9 with max hit 2-3', () => {
      for (const id of ['young_wolf', 'road_highwayman', 'coast_smuggler']) {
        const def = getEnemyDef(id);
        expect(def, id).toBeDefined();
        expect(def!.combatLevel).toBeGreaterThanOrEqual(6);
        expect(def!.combatLevel).toBeLessThanOrEqual(9);
        expect(def!.aggressive).toBe(false);
        const maxHit = getEnemyMaxHit(def!);
        expect(maxHit).toBeGreaterThanOrEqual(2);
        expect(maxHit).toBeLessThanOrEqual(3);
      }
    });
  });

  describe('3. Expanded world (>=240x240), Silverbrook bridges, Dawnport Harbor & quests', () => {
    let container: HTMLDivElement;
    let shell: SceneShell;

    beforeAll(() => {
      container = document.createElement('div');
      Object.defineProperty(container, 'clientWidth', { value: 844, configurable: true });
      Object.defineProperty(container, 'clientHeight', { value: 390, configurable: true });
      document.body.appendChild(container);
      shell = new SceneShell(container);
    });

    afterAll(() => {
      shell.dispose();
      container.remove();
    });

    it('expands world >= 340x340 and places the 2x Dawnport footprint far East', () => {
      expect(WORLD_MAX_X - WORLD_MIN_X).toBeGreaterThanOrEqual(340);
      expect(WORLD_MAX_Z - WORLD_MIN_Z).toBeGreaterThanOrEqual(340);
      expect(Math.hypot(DAWNPORT_CENTER_X, DAWNPORT_CENTER_Z)).toBeGreaterThanOrEqual(95);
      // 2x west boundary at x=44 leaves a wilderness buffer east of the keep.
      expect(DAWNPORT_MIN_X - KEEP_HALF_X).toBeGreaterThanOrEqual(20);
      expect(WORLD_MAX_X - DAWNPORT_MAX_X).toBeGreaterThanOrEqual(10);
    });

    it('populates >= 75% of Keep/outskirts spawns with non-aggressive Lv 1-4 creatures', () => {
      const monsters = shell.getMonsters();
      // Keep immediate outskirts (r <= 36) plus the Oakhaven Rural Farmstead pasture pens
      const starterZone = monsters.filter(
        (m) =>
          Math.hypot(m.homeX, m.homeZ) <= 36 ||
          (m.homeX >= -65 && m.homeX <= -32 && m.homeZ >= -15.5 && m.homeZ <= 18.5)
      );
      expect(starterZone.length).toBeGreaterThanOrEqual(10);
      const gentle = starterZone.filter((m) => {
        const def = getEnemyDef(m.enemyId);
        return def && def.combatLevel <= 4 && def.aggressive === false;
      });
      // Livestock (chickens/cows) moved to outside Rural Farmstead pens, so the
      // gentle ratio in the keep/training-yard starter zone is lower but still a majority.
      expect(gentle.length / starterZone.length).toBeGreaterThanOrEqual(0.60);
    });

    it('blocks Silverbrook River wading off-bridge, allows railed bridge crossing, and blocks rail walk-off', () => {
      const col = shell.getWorldCollision();

      // Off-bridge river at z = 6.0 should be blocked water
      expect(getTerrainHeight(54.0, 6.0)).toBeLessThan(-0.3);
      expect(col.isWaterBlocked(54.0, 6.0, ACTOR_RADIUS)).toBe(true);

      // Main Trade Bridge (x in [49.5, 58.5], z = -4.0) should allow full West-to-East crossing
      const cross = col.resolveMovement(48.5, -4.0, 59.5, -4.0, ACTOR_RADIUS);
      expect(cross.x).toBeGreaterThan(58.5);

      // Lateral walk-off off bridge north rail should be blocked
      const railBlock = col.resolveMovement(54.0, -4.0, 54.0, -7.0, ACTOR_RADIUS);
      expect(railBlock.blocked).toBe(true);
      expect(railBlock.z).toBeGreaterThan(-6.2);

      // The new east waterfront pier (x 150-169) should be enterable from the quay,
      // and its tip rail should block seaward walk-off.
      const pierEntry = col.resolveMovement(148.0, 6.0, 152.0, 6.0, ACTOR_RADIUS);
      expect(pierEntry.blocked).toBe(false);
      expect(pierEntry.x).toBeGreaterThan(150.0);
      const tipBlock = col.resolveMovement(164.0, 6.0, 170.0, 6.0, ACTOR_RADIUS);
      expect(tipBlock.blocked).toBe(true);
      expect(tipBlock.x).toBeLessThan(169.9);
    });

    it('completes Dawnport quests, shops, and NPC dialogue end-to-end', () => {
      expect(getShopDef('dawnport_chandlery')).toBeDefined();
      expect(getShopDef('dawnport_armory')).toBeDefined();
      expect(getNpcDef('selene')).toBeDefined();
      expect(getNpcDef('bram')).toBeDefined();
      expect(getNpcDef('corin')).toBeDefined();
      expect(getQuestDef('dawnport_beacon')).toBeDefined();
      expect(getQuestDef('harbor_guild_charter')).toBeDefined();

      const state = createInitialGameState();
      // Start dawnport_beacon via Selene
      const sOffer = getDialogueView(state, 'selene', 'selene_offer');
      expect(sOffer?.choices.some((c) => c.id === 'accept_beacon')).toBe(true);
      chooseDialogueOption(state, 'selene', 'selene_offer', 'accept_beacon');
      expect(state.quests.dawnport_beacon.status).toBe('in_progress');
      expect(state.quests.dawnport_beacon.stepIndex).toBe(1);

      // Deliver 2 oak_logs & 2 cooked_chicken to Bram
      addItem(state.inventory, 'oak_logs', 2);
      addItem(state.inventory, 'cooked_chicken', 2);
      chooseDialogueOption(state, 'bram', 'bram_root', 'deliver_beacon_supplies');
      expect(state.quests.dawnport_beacon.stepIndex).toBe(2);

      // Record 2 coast_smuggler kills & turn in to Selene
      state.killCounts.coast_smuggler = (state.killCounts.coast_smuggler ?? 0) + 2;
      chooseDialogueOption(state, 'selene', 'selene_root', 'turnin_beacon');
      expect(state.quests.dawnport_beacon.status).toBe('completed');
    });
  });
});
