// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { GameEngine } from '../src/engine/game';
import { addItem } from '../src/engine/items';
import { createMemoryStorage } from '../src/engine/persistence';
import { handleWorldInteraction } from '../src/ui/worldInteraction';
import { HudController } from '../src/ui/HudController';

type StationInteraction = {
  label: string;
  type: 'cooking' | 'smithing' | 'crafting';
  recipeId: string;
  makeAction: 'cook' | 'smith' | 'craft';
  seed: (engine: GameEngine) => void;
};

const stations: StationInteraction[] = [
  {
    label: 'cooking',
    type: 'cooking',
    recipeId: 'cook_shrimp',
    makeAction: 'cook',
    seed: (engine) => addItem(engine.state.inventory, 'raw_shrimp', 2)
  },
  {
    label: 'smithing',
    type: 'smithing',
    recipeId: 'smelt_bronze_bar',
    makeAction: 'smith',
    seed: (engine) => {
      addItem(engine.state.inventory, 'copper_ore', 1);
      addItem(engine.state.inventory, 'tin_ore', 1);
    }
  },
  {
    label: 'crafting',
    type: 'crafting',
    recipeId: 'craft_arrow_shafts',
    makeAction: 'craft',
    seed: (engine) => addItem(engine.state.inventory, 'normal_logs', 1)
  }
];

describe('tapping a crafting station never starts a recipe', () => {
  for (const station of stations) {
    it(`${station.label}: tapping the station opens the modal with zero items made and only an explicit Make/Cook/Smith click starts it`, () => {
      const root = document.createElement('div');
      document.body.appendChild(root);
      const storage = createMemoryStorage();
      const engine = new GameEngine();
      engine.state.characterCreated = true;
      station.seed(engine);

      const hud = new HudController({ root, engine, storage });
      const inventoryBefore = [...engine.state.inventory];
      const statsBefore = {
        totalCooked: engine.state.stats.totalCooked,
        totalSmithed: engine.state.stats.totalSmithed,
        totalCrafted: engine.state.stats.totalCrafted
      };

      // This is the exact onInteract path SceneShell fires when the player taps
      // the range/furnace/anvil/bench (or follows the "Use" context-menu action).
      handleWorldInteraction(engine, hud, {
        type: station.type,
        id: station.recipeId
      });

      // The station modal opens...
      expect(root.querySelector('[data-role="station-modal"]')).not.toBeNull();
      expect(
        root.querySelectorAll('[data-role="station-grid"] .modal-item-card').length
      ).toBeGreaterThan(0);

      // ...but nothing was auto-selected, auto-started, cooked, smithed, or crafted.
      expect(engine.state.activeTask.kind).toBe('idle');
      expect(engine.state.inventory).toEqual(inventoryBefore);
      expect(engine.state.stats.totalCooked).toBe(statsBefore.totalCooked);
      expect(engine.state.stats.totalSmithed).toBe(statsBefore.totalSmithed);
      expect(engine.state.stats.totalCrafted).toBe(statsBefore.totalCrafted);
      expect(root.querySelector('.modal-item-card.is-selected')).toBeNull();

      const getMakeButton = () =>
        root.querySelector(
          `button.btn-primary[data-action="${station.makeAction}"]`
        ) as HTMLButtonElement;
      expect(getMakeButton().disabled).toBe(true);

      // Time passing with the modal open must not run an action timer.
      engine.advanceTime(10_000);
      expect(engine.state.activeTask.kind).toBe('idle');
      expect(engine.state.inventory).toEqual(inventoryBefore);

      // Tapping a recipe merely selects it; it still starts nothing.
      (
        root.querySelector(
          `button[data-action="select-station-recipe"][data-id="${station.recipeId}"]`
        ) as HTMLButtonElement
      ).click();
      expect(engine.state.activeTask.kind).toBe('idle');
      expect(engine.state.inventory).toEqual(inventoryBefore);
      expect(root.querySelector('.modal-item-card.is-selected')).not.toBeNull();
      expect(getMakeButton().disabled).toBe(false);

      // Only the explicit action button starts the task.
      getMakeButton().click();
      expect(engine.state.activeTask.kind).toBe(station.type);
      expect((engine.state.activeTask as { recipeId: string }).recipeId).toBe(
        station.recipeId
      );
      expect(root.querySelector('[data-role="station-modal"]')).toBeNull();

      hud.dispose();
      root.remove();
    });
  }
});