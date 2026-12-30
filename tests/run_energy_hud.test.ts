// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createEmptyEquipment } from '../src/engine/equipment';
import { GameEngine } from '../src/engine/game';
import { getWeightSummary } from '../src/engine/items';
import { createMemoryStorage } from '../src/engine/persistence';
import { EquipmentState } from '../src/engine/types';
import { HudController } from '../src/ui/HudController';

function equipIronPlate(equipment: EquipmentState): void {
  equipment.body = { itemId: 'iron_body', quantity: 1 };
  equipment.legs = { itemId: 'iron_legs', quantity: 1 };
  equipment.head = { itemId: 'iron_helm', quantity: 1 };
  equipment.shield = { itemId: 'iron_shield', quantity: 1 };
}

function openEquipmentTab(root: HTMLElement): void {
  (root.querySelector('button[data-tab="equipment"]') as HTMLButtonElement).click();
}

describe('HUD: Run Energy display & Equipment weight summary', () => {
  it('shows current Run Energy on the run orb and refreshes it from the engine state', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const engine = new GameEngine();
    engine.state.characterCreated = true;
    const hud = new HudController({ root, engine, storage: createMemoryStorage() });

    // Initial orb reflects current energy (100).
    expect(root.querySelector('[data-role="run-val"]')?.textContent).toBe('100%');

    engine.state.runEnergy = 42;
    hud.renderAll();
    expect(root.querySelector('[data-role="run-val"]')?.textContent).toBe('42%');

    // Empty energy reads as WLK (walking).
    engine.state.runEnergy = 0;
    hud.renderAll();
    expect(root.querySelector('[data-role="run-val"]')?.textContent).toBe('WLK');

    hud.dispose();
    root.remove();
  });

  it('auto-switches to walking when Run Energy hits 0', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const engine = new GameEngine();
    engine.state.characterCreated = true;
    let runEnabled: boolean | null = null;
    const hud = new HudController({
      root,
      engine,
      storage: createMemoryStorage(),
      onRunToggle: (enabled) => {
        runEnabled = enabled;
      }
    });

    engine.state.runEnergy = 0;
    hud.renderAll();
    expect(runEnabled).toBe(false);
    expect(root.querySelector('[data-role="run-val"]')?.textContent).toBe('WLK');

    hud.dispose();
    root.remove();
  });

  it('displays total worn+carried weight in the Equipment tab summary', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const engine = new GameEngine();
    engine.state.characterCreated = true;
    engine.state.equipment = createEmptyEquipment();
    equipIronPlate(engine.state.equipment);
    const hud = new HudController({ root, engine, storage: createMemoryStorage() });

    openEquipmentTab(root);
    const weightEl = root.querySelector('[data-role="equipment-weight"]');
    expect(weightEl).not.toBeNull();

    const expected = getWeightSummary(engine.state.inventory, engine.state.equipment);
    expect(weightEl?.textContent).toBe(`${expected.totalKg.toFixed(1)} kg`);
    // Breakdown is shown alongside the total.
    const summary = root.querySelector('[data-role="equipment-weight-summary"]');
    expect(summary?.textContent).toContain('Carried');
    expect(summary?.textContent).toContain('Worn');

    // Heavier load changes the displayed total.
    engine.state.equipment.body = { itemId: 'rune_body', quantity: 1 };
    hud.renderAll();
    const upgraded = getWeightSummary(engine.state.inventory, engine.state.equipment);
    const upgradedEl = root.querySelector('[data-role="equipment-weight"]');
    expect(upgradedEl?.textContent).toBe(`${upgraded.totalKg.toFixed(1)} kg`);
    expect(Number(upgraded.totalKg)).toBeGreaterThan(Number(expected.totalKg));

    hud.dispose();
    root.remove();
  });

  it('updates the run orb as the engine drains energy while running', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const engine = new GameEngine();
    engine.state.characterCreated = true;
    engine.state.equipment = createEmptyEquipment();
    equipIronPlate(engine.state.equipment);
    const hud = new HudController({ root, engine, storage: createMemoryStorage() });

    // Prime position tracking, then simulate running with heavy armor.
    engine.tick(1);
    for (let i = 0; i < 60; i++) {
      engine.state.playerX += 3.6;
      engine.tick(1);
    }
    const orb = root.querySelector('[data-role="run-val"]')?.textContent ?? '100%';
    expect(Number(orb.replace('%', ''))).toBeLessThan(100);

    hud.dispose();
    root.remove();
  });
});