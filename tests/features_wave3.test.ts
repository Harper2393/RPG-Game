// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { soundEffects } from '../src/audio/SoundEffects';
import { ENEMIES_DATA, getEnemyDef } from '../src/data/enemiesData';
import { getSkillGuide, SKILL_GUIDES_DATA } from '../src/data/skillGuidesData';
import {
  ENEMY_REGEN_INTERVAL_TICKS,
  startCombat,
  stepEnemyRegeneration,
  stopActiveTask
} from '../src/engine/combat';
import { GameEngine } from '../src/engine/game';
import { createMemoryStorage, loadGame, saveGame } from '../src/engine/persistence';
import { createInitialGameState } from '../src/engine/state';
import { SkillName } from '../src/engine/types';
import {
  DEFAULT_STAGE_HEIGHT,
  DEFAULT_STAGE_WIDTH,
  SceneInteraction,
  SceneShell
} from '../src/renderer/SceneShell';
import { HudController } from '../src/ui/HudController';
import { getSkillIconSvg, SKILL_ICON_SVGS, SKILL_ICONS } from '../src/ui/skillIcons';

function createDomEvent(
  type: string,
  options: {
    bubbles?: boolean;
    cancelable?: boolean;
    clientX?: number;
    clientY?: number;
    pointerId?: number;
    button?: number;
  } = {}
): any {
  const isPointer = type.startsWith('pointer');
  const isMouse = type === 'contextmenu' || type.startsWith('mouse') || type === 'click';

  let evt: any = null;
  const init: any = {
    bubbles: options.bubbles ?? true,
    cancelable: options.cancelable ?? true,
    clientX: options.clientX ?? 0,
    clientY: options.clientY ?? 0,
    button: options.button ?? 0
  };

  if (isPointer && typeof (globalThis as any).window?.PointerEvent === 'function') {
    try {
      evt = new (globalThis as any).window.PointerEvent(type, {
        ...init,
        pointerId: options.pointerId ?? 1
      });
    } catch {
      evt = null;
    }
  }

  if (!evt && isMouse && typeof (globalThis as any).window?.MouseEvent === 'function') {
    try {
      evt = new (globalThis as any).window.MouseEvent(type, init);
    } catch {
      evt = null;
    }
  }

  if (!evt) {
    try {
      evt = new Event(type, { bubbles: init.bubbles, cancelable: init.cancelable });
    } catch {
      evt = { type, bubbles: init.bubbles, cancelable: init.cancelable };
    }
  }

  if (options.clientX !== undefined) {
    try {
      Object.defineProperty(evt, 'clientX', {
        value: options.clientX,
        configurable: true,
        writable: true
      });
    } catch {
      evt.clientX = options.clientX;
    }
  }
  if (options.clientY !== undefined) {
    try {
      Object.defineProperty(evt, 'clientY', {
        value: options.clientY,
        configurable: true,
        writable: true
      });
    } catch {
      evt.clientY = options.clientY;
    }
  }
  if (options.pointerId !== undefined) {
    try {
      Object.defineProperty(evt, 'pointerId', {
        value: options.pointerId,
        configurable: true,
        writable: true
      });
    } catch {
      evt.pointerId = options.pointerId;
    }
  }
  return evt;
}

describe('Wave 3 Features: OSRS Context Menu, Skill Guides, Persistent HP & Leash AI', () => {
  describe('Feature 1: OSRS Long-Press / Right-Click Context Menu ("Choose Option")', () => {
    let container: HTMLDivElement;
    let shell: SceneShell;
    let interactionsTriggered: SceneInteraction[] = [];

    beforeAll(() => {
      container = document.createElement('div');
      Object.defineProperty(container, 'clientWidth', { value: 844, configurable: true });
      Object.defineProperty(container, 'clientHeight', { value: 390, configurable: true });
      document.body.appendChild(container);

      shell = new SceneShell(container, (act) => {
        interactionsTriggered.push(act);
      });
    });

    afterAll(() => {
      shell.dispose();
      container.remove();
    });

    it('mounts dark translucent OSRS context menu element into container', () => {
      const menuEl = shell.getContextMenuElement();
      expect(menuEl).not.toBeNull();
      expect(menuEl?.classList.contains('osrs-context-menu')).toBe(true);
      expect(menuEl?.getAttribute('role')).toBe('menu');
      expect(shell.isContextMenuOpen()).toBe(false);
    });

    it('returns actions sorted strictly by priority: Attack -> Take -> Gather/Use/Trade -> Talk-to -> Walk here -> Cancel', () => {
      // Screen point with ground hit
      const actions = shell.getActionsAtScreenPoint(400, 200);
      expect(actions.length).toBeGreaterThanOrEqual(2);

      // Verify Walk here is always second to last and Cancel is always last
      const walkAction = actions[actions.length - 2];
      const cancelAction = actions[actions.length - 1];
      expect(walkAction.label).toBe('Walk here');
      expect(walkAction.priority).toBe(5);
      expect(cancelAction.label).toBe('Cancel');
      expect(cancelAction.priority).toBe(6);
      expect(cancelAction.isCancel).toBe(true);

      // Verify ascending priority order across all entries
      for (let i = 0; i < actions.length - 1; i++) {
        expect(actions[i].priority).toBeLessThanOrEqual(actions[i + 1].priority);
      }
    });

    it('opens context menu and clamps position within 844x390 container viewport', () => {
      // Open near the extreme bottom-right edge
      shell.openContextMenu(840, 385);
      expect(shell.isContextMenuOpen()).toBe(true);

      const menuEl = shell.getContextMenuElement()!;
      expect(menuEl.style.display).toBe('block');

      const header = menuEl.querySelector('.context-menu-header');
      expect(header).not.toBeNull();
      expect(header?.textContent).toBe('Choose Option');

      // Verify clamped coordinates
      const leftVal = Number.parseFloat(menuEl.style.left);
      const topVal = Number.parseFloat(menuEl.style.top);
      expect(leftVal).toBeGreaterThanOrEqual(0);
      expect(leftVal).toBeLessThanOrEqual(844 - 100);
      expect(topVal).toBeGreaterThanOrEqual(0);
      expect(topVal).toBeLessThanOrEqual(390 - 40);

      // Verify Cancel row is present
      const rows = Array.from(menuEl.querySelectorAll('button'));
      const cancelRow = rows.find((b) => b.textContent === 'Cancel');
      expect(cancelRow).toBeDefined();
      expect(cancelRow?.classList.contains('is-cancel')).toBe(true);

      // Clicking Cancel dismisses the menu
      cancelRow?.click();
      expect(shell.isContextMenuOpen()).toBe(false);
    });

    it('dismisses context menu on outside tap', () => {
      shell.openContextMenu(200, 150);
      expect(shell.isContextMenuOpen()).toBe(true);

      // Dispatch outside pointerdown on shell DOM element
      const targetEl = shell.getDomElement();
      const outsideEvent = createDomEvent('pointerdown', {
        clientX: 10,
        clientY: 10,
        bubbles: true,
        cancelable: true
      });
      targetEl.dispatchEvent(outsideEvent);

      expect(shell.isContextMenuOpen()).toBe(false);
    });

    it('desktop contextmenu event opens context menu and prevents default browser menu', () => {
      const targetEl = shell.getDomElement();
      let defaultPrevented = false;
      const ctxMenuEvent = createDomEvent('contextmenu', {
        clientX: 300,
        clientY: 180,
        bubbles: true,
        cancelable: true
      });
      const origPreventDefault =
        typeof ctxMenuEvent.preventDefault === 'function'
          ? ctxMenuEvent.preventDefault.bind(ctxMenuEvent)
          : null;
      try {
        ctxMenuEvent.preventDefault = () => {
          defaultPrevented = true;
          origPreventDefault?.();
        };
      } catch {
        // Safe if preventDefault is not writable
      }

      targetEl.dispatchEvent(ctxMenuEvent);
      expect(defaultPrevented || ctxMenuEvent.defaultPrevented).toBe(true);
      expect(shell.isContextMenuOpen()).toBe(true);

      shell.closeContextMenu();
      expect(shell.isContextMenuOpen()).toBe(false);
    });

    it('touch long-press (~350ms without movement) opens context menu, while >8px movement cancels it', async () => {
      const targetEl = shell.getDomElement();
      const hasFakeTimers = typeof (vi as any)?.useFakeTimers === 'function';

      if (hasFakeTimers) {
        (vi as any).useFakeTimers();
      }

      // 1. Long-press hold for 350ms
      const pDown1 = createDomEvent('pointerdown', {
        pointerId: 1,
        clientX: 250,
        clientY: 150,
        bubbles: true
      });
      targetEl.dispatchEvent(pDown1);

      if (hasFakeTimers) {
        (vi as any).advanceTimersByTime(400);
      } else {
        const waitForMenu = async (timeoutMs = 1500): Promise<boolean> => {
          const start = Date.now();
          while (Date.now() - start < timeoutMs) {
            if (shell.isContextMenuOpen()) return true;
            await new Promise((r) => setTimeout(r, 20));
          }
          return shell.isContextMenuOpen();
        };
        await waitForMenu(1500);
      }

      expect(shell.isContextMenuOpen()).toBe(true);
      shell.closeContextMenu();
      expect(shell.isContextMenuOpen()).toBe(false);

      // 2. Touch move > 8px cancels long press
      const pDown2 = createDomEvent('pointerdown', {
        pointerId: 2,
        clientX: 250,
        clientY: 150,
        bubbles: true
      });
      targetEl.dispatchEvent(pDown2);

      const pMove = createDomEvent('pointermove', {
        pointerId: 2,
        clientX: 265,
        clientY: 150,
        bubbles: true
      });
      targetEl.dispatchEvent(pMove);

      if (hasFakeTimers) {
        (vi as any).advanceTimersByTime(400);
      } else {
        await new Promise((r) => setTimeout(r, 450));
      }
      expect(shell.isContextMenuOpen()).toBe(false);

      const pUp = createDomEvent('pointerup', {
        pointerId: 2,
        clientX: 265,
        clientY: 150,
        bubbles: true
      });
      targetEl.dispatchEvent(pUp);
      expect(shell.isContextMenuOpen()).toBe(false);

      if (hasFakeTimers) {
        (vi as any).useRealTimers();
      }
    });
  });

  describe('Feature 2: Illustrated Skill Icons & Clickable OSRS Skill Guides', () => {
    const allSkills: SkillName[] = [
      'attack',
      'strength',
      'defence',
      'hitpoints',
      'ranged',
      'magic',
      'woodcutting',
      'mining',
      'fishing',
      'cooking',
      'smithing',
      'crafting'
    ];

    it('provides crisp procedural SVG icons for all 12 skills', () => {
      for (const skill of allSkills) {
        const svg = getSkillIconSvg(skill);
        expect(svg).toBeDefined();
        expect(svg).toContain('<svg');
        expect(svg).toContain('viewBox="0 0 32 32"');
        expect(svg).toContain('</svg>');
        expect(SKILL_ICON_SVGS[skill]).toBe(svg);
        expect(SKILL_ICONS[skill]).toBe(svg);
      }
    });

    it('provides Level 1-99 unlock guides with required tools and XP for all 12 skills', () => {
      for (const skill of allSkills) {
        const guide = getSkillGuide(skill);
        expect(guide).toBeDefined();
        expect(guide.skillId).toBe(skill);
        expect(guide.skillName.length).toBeGreaterThan(0);
        expect(guide.entries.length).toBeGreaterThanOrEqual(5);

        // Verify unlocks are sorted by level
        for (let i = 0; i < guide.entries.length - 1; i++) {
          expect(guide.entries[i].level).toBeLessThanOrEqual(guide.entries[i + 1].level);
        }

        // Verify starting unlock exists (level 10 for hitpoints, level 1 for other skills)
        expect(guide.entries[0].level).toBe(skill === 'hitpoints' ? 10 : 1);

        // Verify Level 85-99 high tier unlock exists
        const maxUnlock = guide.entries[guide.entries.length - 1];
        expect(maxUnlock.level).toBeGreaterThanOrEqual(80);
      }
    });

    it('renders clickable skill tiles with SVG icons, level badges, and wires Skill Guide modal', () => {
      const root = document.createElement('div');
      document.body.appendChild(root);

      const engine = new GameEngine();
      const storage = createMemoryStorage();
      const hud = new HudController({
        root,
        engine,
        storage
      });

      // Switch to Skills tab
      const skillsTabBtn = root.querySelector('button[data-tab="skills"]') as HTMLButtonElement;
      expect(skillsTabBtn).not.toBeNull();
      skillsTabBtn.click();

      // Verify all 12 skill tiles render as buttons with icons and level badges
      const skillButtons = root.querySelectorAll('button.skill-row[data-action="open-skill-guide"]');
      expect(skillButtons.length).toBe(12);

      const firstBtn = skillButtons[0] as HTMLButtonElement;
      expect(firstBtn.querySelector('.skill-icon-cell')?.innerHTML).toContain('<svg');
      expect(firstBtn.querySelector('.skill-level-badge')).not.toBeNull();
      expect(firstBtn.querySelector('.skill-bar-track')).not.toBeNull();

      // Click Woodcutting skill tile to open Skill Guide modal
      const wcBtn = Array.from(skillButtons).find(
        (b) => b.getAttribute('data-skill') === 'woodcutting'
      ) as HTMLButtonElement;
      expect(wcBtn).toBeDefined();
      wcBtn.click();

      // Verify Skill Guide modal is displayed
      const guideModal = root.querySelector('.skill-guide-panel');
      expect(guideModal).not.toBeNull();
      expect(guideModal?.textContent).toContain('Woodcutting Skill Guide');
      expect(guideModal?.textContent).toContain('Courtyard Pine');
      expect(guideModal?.textContent).toContain('Magic Tree');

      // Click Back button to return to Skills tab
      const backBtn = root.querySelector('button[data-action="close-skill-guide"]') as HTMLButtonElement;
      expect(backBtn).not.toBeNull();
      backBtn.click();

      expect(root.querySelector('.skill-guide-panel')).toBeNull();
      expect(root.querySelectorAll('button.skill-row').length).toBe(12);

      hud.dispose();
      root.remove();
    });
  });

  describe('Feature 3: Persistent Enemy HP & Gradual Out-of-Combat Regeneration', () => {
    it('initializes worldEnemies with full HP for every enemy in state', () => {
      const state = createInitialGameState();
      expect(state.worldEnemies).toBeDefined();

      for (const def of ENEMIES_DATA) {
        const we = state.worldEnemies[def.id];
        expect(we).toBeDefined();
        expect(we.currentHp).toBe(def.maxHp);
        expect(we.maxHp).toBe(def.maxHp);
        expect(we.inCombat).toBe(false);
      }
    });

    it('persists damaged enemy HP across combat fleeing without snapping back', () => {
      const state = createInitialGameState();
      const enemyDef = getEnemyDef('field_rat')!;

      // Engage field rat
      startCombat(state, 'field_rat', 'rat_1');
      expect(state.combat).not.toBeNull();
      expect(state.combat?.enemyHp).toBe(enemyDef.maxHp);

      // Deal 3 damage
      state.combat!.enemyHp = enemyDef.maxHp - 3;

      // Player flees / stops active task
      stopActiveTask(state);
      expect(state.combat).toBeNull();
      expect(state.activeTask.kind).toBe('idle');

      // Verify worldEnemies retained the damaged HP
      const rat = state.worldEnemies['rat_1'] ?? state.worldEnemies['field_rat'];
      expect(rat).toBeDefined();
      expect(rat.currentHp).toBe(enemyDef.maxHp - 3);

      // Re-engage combat loads the preserved damaged HP
      startCombat(state, 'field_rat', 'rat_1');
      expect(state.combat?.enemyHp).toBe(enemyDef.maxHp - 3);

      stopActiveTask(state);
    });

    it('regenerates 1 HP every 6 ticks (3.6s) while out of combat until full HP', () => {
      const engine = new GameEngine();
      const ratDef = getEnemyDef('field_rat')!;

      // Manually set field rat to damaged state (2 HP remaining out of 8)
      engine.state.worldEnemies['field_rat'].currentHp = 2;
      engine.state.worldEnemies['field_rat'].inCombat = false;

      // Tick 5 times -> should not have regenerated yet
      for (let t = 0; t < 5; t++) {
        engine.tick();
      }
      expect(engine.state.worldEnemies['field_rat'].currentHp).toBe(2);

      // 6th tick -> regenerates 1 HP (from 2 to 3)
      engine.tick();
      expect(engine.state.worldEnemies['field_rat'].currentHp).toBe(3);

      // 6 more ticks -> regenerates another 1 HP (from 3 to 4)
      for (let t = 0; t < 6; t++) {
        engine.tick();
      }
      expect(engine.state.worldEnemies['field_rat'].currentHp).toBe(4);

      // Fast forward until capped at maxHp
      for (let t = 0; t < 60; t++) {
        engine.tick();
      }
      expect(engine.state.worldEnemies['field_rat'].currentHp).toBe(ratDef.maxHp);
    });

    it('persists worldEnemies across save and load rounds', () => {
      const storage = createMemoryStorage();
      const state = createInitialGameState();
      state.worldEnemies['field_rat'].currentHp = 3;

      saveGame(state, storage);
      const loaded = loadGame(storage);

      expect(loaded.state.worldEnemies['field_rat'].currentHp).toBe(3);
      expect(loaded.state.worldEnemies['field_rat'].maxHp).toBe(getEnemyDef('field_rat')!.maxHp);
    });
  });

  describe('Feature 4: Enemy Aggro Pursuit & Tile Leash AI', () => {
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

    it('initializes world monsters with idle state and default 10 tile leash radius', () => {
      const monsters = shell.getMonsters();
      expect(monsters.length).toBeGreaterThan(0);

      for (const m of monsters) {
        expect(m.aiState).toBe('idle');
        expect(m.leashRadius).toBe(10.0);
        expect(m.curX).toBeCloseTo(m.homeX, 1);
        expect(m.curZ).toBeCloseTo(m.homeZ, 1);
      }
    });

    it('transitions monster to chasing when player engages combat', () => {
      const engine = new GameEngine();
      engine.startCombat('field_rat', 'rat_1');
      shell.syncState(engine.state);

      const rat = shell.getMonsterInstance('rat_1');
      expect(rat).toBeDefined();
      expect(rat?.aiState).toBe('chasing');
    });

    it('makes the enemy actively chase the player when player flees', () => {
      const rat = shell.getMonsterInstance('rat_1')!;
      expect(rat).toBeDefined();
      rat.aiState = 'chasing';

      // Step render loop
      shell.render(100);

      // Rat should remain chasing within leash distance
      expect(rat.aiState).toBe('chasing');
    });

    it('drops aggro and returns calmly to spawn when exceeding leash distance without snapping', () => {
      const rat = shell.getMonsterInstance('rat_1')!;
      expect(rat).toBeDefined();

      // Simulate rat being lured beyond 10 tile leash radius
      rat.aiState = 'chasing';
      rat.curX = rat.homeX + 11.5;
      rat.curZ = rat.homeZ + 0.5;

      // Render step should detect leash distance exceeded
      shell.render(16.6);

      // Dropped aggro and transitioned to returning
      expect(rat.aiState).toBe('returning');

      // Position did not teleport or snap back to home immediately
      expect(rat.curX).toBeGreaterThan(rat.homeX + 5);

      // Progressively steps back towards home across frames
      const prevX = rat.curX;
      shell.render(100);
      expect(rat.curX).toBeLessThan(prevX);
      expect(rat.curX).toBeGreaterThan(rat.homeX);

      // Bring rat close to home (e.g. within 0.8 units) and render frames to reach home (<0.2)
      rat.curX = rat.homeX + 0.5;
      rat.curZ = rat.homeZ;

      for (let i = 0; i < 15; i++) {
        shell.render(100);
      }
      expect(rat.aiState).toBe('idle');
      expect(Math.hypot(rat.curX - rat.homeX, rat.curZ - rat.homeZ)).toBeLessThanOrEqual(rat.radius + 0.1);
    });
  });
});
