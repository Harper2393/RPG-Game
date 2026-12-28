import { describe, expect, it } from 'vitest';
import { addItem, countItem } from '../src/engine/items';
import {
  SAVE_KEY,
  SAVE_VERSION,
  createMemoryStorage,
  DEFAULT_PLAYER_SPAWN,
  loadGame,
  resolvePlayerSpawn,
  resetSave,
  saveGame,
  validateSaveData
} from '../src/engine/persistence';
import { DEFAULT_CHARACTER_APPEARANCE, createInitialGameState } from '../src/engine/state';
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

  it('round-trips crafting, skillBoosts, totalCrafted, and quest branch, and defaults legacy v1 saves', () => {
    const storage = createMemoryStorage();
    const state = createInitialGameState('Lyra');
    state.skills.crafting = { level: 18, xp: xpForLevel(18) };
    state.skillBoosts = { attack: 5, strength: 4, defence: 0, ranged: 2, magic: 0 };
    state.stats.totalCrafted = 14;
    state.quests.sunken_shrine = {
      status: 'in_progress',
      stepIndex: 3,
      stepKillBaseline: { dark_cultist: 0 },
      rewardClaimed: false,
      branch: 'scholar'
    };

    saveGame(state, storage);
    const loaded = loadGame(storage);
    expect(loaded.ok).toBe(true);
    expect(loaded.state.skills.crafting.level).toBe(18);
    expect(loaded.state.skillBoosts.attack).toBe(5);
    expect(loaded.state.skillBoosts.ranged).toBe(2);
    expect(loaded.state.stats.totalCrafted).toBe(14);
    expect(loaded.state.quests.sunken_shrine.branch).toBe('scholar');

    // Legacy v1 payload missing crafting, skillBoosts, totalCrafted, and quest branch
    const legacy = JSON.parse(storage.getItem(SAVE_KEY)!);
    delete legacy.skills.crafting;
    delete legacy.skillBoosts;
    delete legacy.stats.totalCrafted;
    delete legacy.quests.sunken_shrine.branch;
    storage.setItem(SAVE_KEY, JSON.stringify(legacy));

    const migrated = loadGame(storage);
    expect(migrated.ok).toBe(true);
    expect(migrated.state.skills.crafting).toEqual({ level: 1, xp: 0 });
    expect(migrated.state.skillBoosts).toEqual({
      attack: 0,
      strength: 0,
      defence: 0,
      ranged: 0,
      magic: 0
    });
    expect(migrated.state.stats.totalCrafted).toBe(0);
    expect(migrated.state.quests.sunken_shrine.branch).toBeUndefined();
    expect(migrated.state.autoRetaliate).toBe(true);
  });

  it('round-trips autoRetaliate=false cleanly', () => {
    const storage = createMemoryStorage();
    const state = createInitialGameState('Bram');
    state.autoRetaliate = false;
    saveGame(state, storage);
    const loaded = loadGame(storage);
    expect(loaded.ok).toBe(true);
    expect(loaded.state.autoRetaliate).toBe(false);
  });

  it('round-trips bank contents and rejects invalid bank slots', () => {
    const storage = createMemoryStorage();
    const state = createInitialGameState('Rowan');
    state.bank.push({ itemId: 'bronze_sword', quantity: 1 });
    state.bank.push({ itemId: 'coins', quantity: 500 });

    saveGame(state, storage);
    const loaded = loadGame(storage);
    expect(loaded.ok).toBe(true);
    expect(loaded.state.bank).toEqual([
      { itemId: 'bronze_sword', quantity: 1 },
      { itemId: 'coins', quantity: 500 }
    ]);

    const raw = JSON.parse(storage.getItem(SAVE_KEY)!);
    expect(
      validateSaveData({ ...raw, bank: [{ itemId: 'nonexistent_item', quantity: 1 }] }).ok
    ).toBe(false);
    expect(validateSaveData({ ...raw, bank: 'not-an-array' }).ok).toBe(false);
  });

  it('round-trips character appearance, starterClass, characterCreated, and migrates legacy v1 saves', () => {
    const storage = createMemoryStorage();
    const state = createInitialGameState('Seren');
    state.appearance = {
      headgear: 'hair',
      hairStyle: 'ponytail',
      hairColor: '#d4a24c',
      tunicColor: '#244c8a',
      capeColor: '#262338',
      skinColor: '#d2aa86'
    };
    state.starterClass = 'battlemage';
    state.characterCreated = true;

    saveGame(state, storage);
    const loaded = loadGame(storage);
    expect(loaded.ok).toBe(true);
    expect(loaded.state.appearance).toEqual(state.appearance);
    expect(loaded.state.starterClass).toBe('battlemage');
    expect(loaded.state.characterCreated).toBe(true);

    // Legacy custom-named save missing new fields migrates characterCreated=true & defaults
    const legacyCustom = JSON.parse(storage.getItem(SAVE_KEY)!);
    delete legacyCustom.appearance;
    delete legacyCustom.starterClass;
    delete legacyCustom.characterCreated;
    storage.setItem(SAVE_KEY, JSON.stringify(legacyCustom));
    const migratedCustom = loadGame(storage);
    expect(migratedCustom.ok).toBe(true);
    expect(migratedCustom.state.appearance).toEqual(DEFAULT_CHARACTER_APPEARANCE);
    expect(migratedCustom.state.starterClass).toBe('swordsman');
    expect(migratedCustom.state.characterCreated).toBe(true);

    // Legacy default 'Alden' save missing characterCreated migrates to false
    const legacyAlden = { ...legacyCustom, playerName: 'Alden' };
    storage.setItem(SAVE_KEY, JSON.stringify(legacyAlden));
    const migratedAlden = loadGame(storage);
    expect(migratedAlden.ok).toBe(true);
    expect(migratedAlden.state.characterCreated).toBe(false);

    const badHeadgear = { ...legacyCustom, appearance: { ...DEFAULT_CHARACTER_APPEARANCE, headgear: 'crown' } };
    expect(validateSaveData(badHeadgear).ok).toBe(false);
    const badHair = { ...legacyCustom, appearance: { ...DEFAULT_CHARACTER_APPEARANCE, hairStyle: 'mohawk' } };
    expect(validateSaveData(badHair).ok).toBe(false);
    const badColor = { ...legacyCustom, appearance: { ...DEFAULT_CHARACTER_APPEARANCE, hairColor: 'blonde' } };
    expect(validateSaveData(badColor).ok).toBe(false);
    const badClass = { ...legacyCustom, starterClass: 'paladin' };
    expect(validateSaveData(badClass).ok).toBe(false);
  });

  it('round-trips player world position and facing rotation', () => {
    const storage = createMemoryStorage();
    const state = createInitialGameState('Rowan');
    state.playerX = 12.5;
    state.playerY = 0.18;
    state.playerZ = -3.0;
    state.playerRotY = 1.0;

    const fixedNow = 1766558400000;
    const saved = saveGame(state, storage, fixedNow);
    expect(saved.ok).toBe(true);

    const payload = JSON.parse(storage.getItem(SAVE_KEY)!);
    expect(payload.playerX).toBe(12.5);
    expect(payload.playerY).toBe(0.18);
    expect(payload.playerZ).toBe(-3.0);
    expect(payload.playerRotY).toBe(1.0);

    const loaded = loadGame(storage);
    expect(loaded.ok).toBe(true);
    expect(loaded.state.playerX).toBe(12.5);
    expect(loaded.state.playerY).toBe(0.18);
    expect(loaded.state.playerZ).toBe(-3.0);
    expect(loaded.state.playerRotY).toBe(1.0);
    expect(loaded.state.playerName).toBe('Rowan');
    expect(loaded.state.location).toBe('Oakhaven Keep');
  });

  it('falls back to default spawn when position is missing or non-finite, without losing the save', () => {
    const storage = createMemoryStorage();
    const state = createInitialGameState('Rowan');
    state.skills.attack = { level: 22, xp: xpForLevel(22) };
    saveGame(state, storage);

    // Legacy payload without position fields migrates to defaults
    const legacy = JSON.parse(storage.getItem(SAVE_KEY)!);
    delete legacy.playerX;
    delete legacy.playerY;
    delete legacy.playerZ;
    delete legacy.playerRotY;
    storage.setItem(SAVE_KEY, JSON.stringify(legacy));

    const migrated = loadGame(storage);
    expect(migrated.ok).toBe(true);
    expect(migrated.state.playerX).toBe(DEFAULT_PLAYER_SPAWN.x);
    expect(migrated.state.playerY).toBe(DEFAULT_PLAYER_SPAWN.y);
    expect(migrated.state.playerZ).toBe(DEFAULT_PLAYER_SPAWN.z);
    expect(migrated.state.playerRotY).toBe(DEFAULT_PLAYER_SPAWN.rotY);
    expect(migrated.state.skills.attack.level).toBe(22);

    // Non-finite values coerce to defaults instead of invalidating the save
    const bad = { ...legacy, playerX: NaN, playerZ: Infinity, playerRotY: 'north' };
    storage.setItem(SAVE_KEY, JSON.stringify(bad));
    const coerced = loadGame(storage);
    expect(coerced.ok).toBe(true);
    expect(coerced.state.playerX).toBe(DEFAULT_PLAYER_SPAWN.x);
    expect(coerced.state.playerZ).toBe(DEFAULT_PLAYER_SPAWN.z);
    expect(coerced.state.playerRotY).toBe(DEFAULT_PLAYER_SPAWN.rotY);
  });

  it('resolvePlayerSpawn restores a walkable saved position and falls back otherwise', () => {
    const open = () => true;
    const blocked = () => false;

    expect(
      resolvePlayerSpawn({ playerX: 12.5, playerY: 0.5, playerZ: -3.0, playerRotY: 1.0 }, open)
    ).toEqual({ x: 12.5, y: 0.5, z: -3.0, rotY: 1.0 });

    // Blocked by WorldCollision -> default spawn
    expect(
      resolvePlayerSpawn({ playerX: 12.5, playerY: 0.5, playerZ: -3.0, playerRotY: 1.0 }, blocked)
    ).toEqual(DEFAULT_PLAYER_SPAWN);

    // Non-finite values -> default spawn
    expect(
      resolvePlayerSpawn({ playerX: NaN, playerY: 0, playerZ: 4.4, playerRotY: Math.PI }, open)
    ).toEqual(DEFAULT_PLAYER_SPAWN);
    expect(
      resolvePlayerSpawn({ playerX: 0, playerY: 0, playerZ: 4.4, playerRotY: Infinity }, open)
    ).toEqual(DEFAULT_PLAYER_SPAWN);

    // Missing fields (legacy saves) -> default spawn
    expect(resolvePlayerSpawn({}, open)).toEqual(DEFAULT_PLAYER_SPAWN);
  });
});
