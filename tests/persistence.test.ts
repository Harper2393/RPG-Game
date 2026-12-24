import { describe, expect, it } from 'vitest';
import { addItem, countItem } from '../src/engine/items';
import {
  SAVE_KEY,
  SAVE_VERSION,
  createMemoryStorage,
  loadGame,
  resetSave,
  saveGame,
  validateSaveData
} from '../src/engine/persistence';
import { createInitialGameState } from '../src/engine/state';
import { xpForLevel } from '../src/engine/xp';

describe('Versioned localStorage Persistence', () => {
  it('round-trips skills, HP, inventory, equipment, quests, kill counts, combat style, and timestamp', () => {
    const storage = createMemoryStorage();
    const state = createInitialGameState('Rowan');
    state.skills.attack = { level: 22, xp: xpForLevel(22) };
    state.skills.hitpoints = { level: 25, xp: xpForLevel(25) };
    state.currentHp = 19;
    state.combatStyle = 'magic_autocast';
    state.selectedSpell = 'water_bolt';
    state.killCounts.goblin_raider = 7;
    state.quests.hearth_of_oakhaven = {
      status: 'in_progress',
      stepIndex: 2,
      stepKillBaseline: { field_rat: 1 },
      rewardClaimed: false
    };
    addItem(state.inventory, 'coins', 420);
    state.equipment.head = { itemId: 'bronze_helm', quantity: 1 };

    const fixedNow = 1766558400000;
    const saved = saveGame(state, storage, fixedNow);
    expect(saved.ok).toBe(true);
    expect(saved.savedAt).toBe(fixedNow);
    expect(storage.getItem(SAVE_KEY)).not.toBeNull();

    const loaded = loadGame(storage);
    expect(loaded.ok).toBe(true);
    expect(loaded.savedAt).toBe(fixedNow);
    expect(loaded.state.playerName).toBe('Rowan');
    expect(loaded.state.skills.attack.level).toBe(22);
    expect(loaded.state.currentHp).toBe(19);
    expect(loaded.state.combatStyle).toBe('magic_autocast');
    expect(loaded.state.selectedSpell).toBe('water_bolt');
    expect(loaded.state.killCounts.goblin_raider).toBe(7);
    expect(loaded.state.quests.hearth_of_oakhaven.stepIndex).toBe(2);
    expect(loaded.state.equipment.head?.itemId).toBe('bronze_helm');
    expect(countItem(loaded.state.inventory, 'coins')).toBe(470);
  });

  it('rejects invalid schema versions, bad items, and invalid combat styles', () => {
    const state = createInitialGameState();
    const raw = JSON.parse(
      JSON.stringify({
        version: SAVE_VERSION,
        savedAt: Date.now(),
        playerName: 'Alden',
        location: 'Oakhaven Keep',
        tickCount: 5,
        skills: state.skills,
        currentHp: 10,
        combatStyle: 'accurate',
        selectedSpell: 'wind_strike',
        inventory: state.inventory,
        equipment: state.equipment,
        quests: state.quests,
        killCounts: {},
        stats: state.stats
      })
    );

    expect(validateSaveData(raw).ok).toBe(true);
    expect(validateSaveData({ ...raw, version: 99 }).ok).toBe(false);
    expect(validateSaveData({ ...raw, combatStyle: 'laser_beam' }).ok).toBe(false);
    expect(
      validateSaveData({ ...raw, inventory: [{ itemId: 'nonexistent_item', quantity: 1 }] }).ok
    ).toBe(false);
    expect(validateSaveData({ ...raw, savedAt: -1 }).ok).toBe(false);
  });

  it('recovers safely from corrupt JSON or truncated payloads and supports reset', () => {
    const storage = createMemoryStorage();
    storage.setItem(SAVE_KEY, '{not-valid-json');
    const corrupt = loadGame(storage);
    expect(corrupt.ok).toBe(false);
    expect(corrupt.recoveredFromError).toBe(true);
    expect(corrupt.state.skills.hitpoints.level).toBe(10);

    const state = createInitialGameState();
    addItem(state.inventory, 'coins', 999);
    saveGame(state, storage);
    const resetState = resetSave(storage);
    expect(storage.getItem(SAVE_KEY)).toBeNull();
    expect(countItem(resetState.inventory, 'coins')).toBe(50);
  });
});
