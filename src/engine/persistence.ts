import { QUESTS_DATA } from '../data/questsData';
import { SPELLS_DATA } from '../data/skillsData';
import { createEmptyEquipment } from './equipment';
import { INVENTORY_SIZE, createEmptyInventory, isValidItemId } from './items';
import {
  DEFAULT_CHARACTER_APPEARANCE,
  DEFAULT_PLAYER_ROT_Y,
  DEFAULT_PLAYER_X,
  DEFAULT_PLAYER_Y,
  DEFAULT_PLAYER_Z,
  createInitialGameState,
  createInitialQuests,
  createInitialWorldEnemies
} from './state';
import { createInitialBountyState } from './bounties';
import {
  ALL_SKILLS,
  BOOSTABLE_SKILLS,
  BountyState,
  CharacterAppearance,
  CombatStyle,
  Gender,
  EQUIPMENT_SLOTS,
  GameState,
  HairStyle,
  HeadgearStyle,
  InventorySlot,
  PrayerId,
  QuestProgressState,
  QuestStatus,
  SkillBoostsMap,
  SpellId,
  StorageLike,
  WorldEnemyState
} from './types';
import { MAX_XP, calculateCombatLevel, createEmptySkillBoosts, levelForXp } from './xp';

export const SAVE_KEY = 'eldoria_rpg_save_v1';
export const SAVE_VERSION = 1;

export const CHARACTERS_KEY = 'eldoria_characters_v1';
export const CHARACTERS_VERSION = 1;
export const MAX_CHARACTER_SLOTS = 5;

export interface CharacterSlotMeta {
  slotId: string;
  name: string;
  location: string;
  combatLevel: number;
  savedAt: number;
}

export interface CharactersStore {
  version: typeof CHARACTERS_VERSION;
  slots: Record<string, SavePayloadV1>;
}

const VALID_COMBAT_STYLES: ReadonlySet<string> = new Set<CombatStyle>([
  'accurate',
  'aggressive',
  'defensive',
  'controlled',
  'ranged_accurate',
  'longrange',
  'magic_autocast'
]);

const VALID_SPELLS: ReadonlySet<string> = new Set<string>(SPELLS_DATA.map((s) => s.id));
const VALID_QUEST_STATUS: ReadonlySet<string> = new Set<QuestStatus>([
  'not_started',
  'in_progress',
  'completed'
]);
const VALID_HEADGEAR: ReadonlySet<string> = new Set<HeadgearStyle>(['hood', 'helm', 'hair']);
const VALID_HAIR_STYLES: ReadonlySet<string> = new Set<HairStyle>([
  'swept',
  'shaggy',
  'side_part',
  'short',
  'long',
  'ponytail',
  'twin_braids',
  'top_knot',
  'wavy_curls'
]);
const VALID_GENDERS: ReadonlySet<string> = new Set<Gender>(['male', 'female']);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export interface SavePayloadV1 {
  version: typeof SAVE_VERSION;
  savedAt: number;
  playerName: string;
  appearance?: CharacterAppearance;
  characterCreated?: boolean;
  /** Persisted world position (x, y, z) and facing rotation (radians around Y). */
  playerX: number;
  playerY: number;
  playerZ: number;
  playerRotY: number;
  location: string;
  tickCount: number;
  skills: GameState['skills'];
  skillBoosts?: SkillBoostsMap;
  currentHp: number;
  currentPrayer?: number;
  maxPrayer?: number;
  activePrayers?: PrayerId[];
  prayerDrainAccumulator?: number;
  runEnergy?: number;
  combatStyle: CombatStyle;
  selectedSpell: SpellId;
  autoRetaliate?: boolean;
  inventory: (InventorySlot | null)[];
  equipment: GameState['equipment'];
  bank: InventorySlot[];
  worldEnemies?: Record<string, WorldEnemyState>;
  quests: Record<string, QuestProgressState>;
  bounties?: BountyState;
  killCounts: Record<string, number>;
  stats: GameState['stats'];
}

export interface SaveResult {
  ok: boolean;
  savedAt?: number;
  error?: string;
}

export interface LoadResult {
  ok: boolean;
  state: GameState;
  savedAt?: number;
  recoveredFromError?: boolean;
  error?: string;
}

export function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    }
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export interface PlayerSpawn {
  x: number;
  y: number;
  z: number;
  rotY: number;
}

export const DEFAULT_PLAYER_SPAWN: PlayerSpawn = {
  x: DEFAULT_PLAYER_X,
  y: DEFAULT_PLAYER_Y,
  z: DEFAULT_PLAYER_Z,
  rotY: DEFAULT_PLAYER_ROT_Y
};

/**
 * Resolves the spawn to restore on load. Falls back to the default starter spawn
 * when the saved position is missing, non-finite, or WorldCollision blocks the spot.
 */
export function resolvePlayerSpawn(
  saved: { playerX?: number; playerY?: number; playerZ?: number; playerRotY?: number },
  isWalkable: (x: number, z: number) => boolean
): PlayerSpawn {
  const x =
    typeof saved.playerX === 'number' && Number.isFinite(saved.playerX) ? saved.playerX : DEFAULT_PLAYER_SPAWN.x;
  const y =
    typeof saved.playerY === 'number' && Number.isFinite(saved.playerY) ? saved.playerY : DEFAULT_PLAYER_SPAWN.y;
  const z =
    typeof saved.playerZ === 'number' && Number.isFinite(saved.playerZ) ? saved.playerZ : DEFAULT_PLAYER_SPAWN.z;
  const rotY =
    typeof saved.playerRotY === 'number' && Number.isFinite(saved.playerRotY)
      ? saved.playerRotY
      : DEFAULT_PLAYER_SPAWN.rotY;

  if (!isWalkable(x, z)) {
    return { ...DEFAULT_PLAYER_SPAWN };
  }
  return { x, y, z, rotY };
}

export function serializeGameState(state: GameState, now = Date.now()): SavePayloadV1 {
  return {
    version: SAVE_VERSION,
    savedAt: now,
    playerName: state.playerName,
    appearance: { ...state.appearance },
    characterCreated: state.characterCreated,
    playerX: state.playerX,
    playerY: state.playerY,
    playerZ: state.playerZ,
    playerRotY: state.playerRotY,
    location: state.location,
    tickCount: state.tickCount,
    skills: structuredClone(state.skills),
    skillBoosts: structuredClone(state.skillBoosts),
    currentHp: state.currentHp,
    currentPrayer: state.currentPrayer,
    maxPrayer: state.maxPrayer,
    activePrayers: [...(state.activePrayers ?? [])],
    prayerDrainAccumulator: state.prayerDrainAccumulator ?? 0,
    runEnergy: state.runEnergy,
    combatStyle: state.combatStyle,
    selectedSpell: state.selectedSpell,
    autoRetaliate: state.autoRetaliate,
    inventory: state.inventory.map((slot) =>
      slot ? { itemId: slot.itemId, quantity: slot.quantity } : null
    ),
    equipment: structuredClone(state.equipment),
    bank: state.bank.map((slot) => ({ itemId: slot.itemId, quantity: slot.quantity })),
    worldEnemies: structuredClone(state.worldEnemies ?? {}),
    quests: structuredClone(state.quests),
    bounties: structuredClone(state.bounties),
    killCounts: { ...state.killCounts },
    stats: { ...state.stats }
  };
}

export function validateSaveData(raw: unknown):
  | { ok: true; payload: SavePayloadV1 }
  | { ok: false; error: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Save data is not an object.' };
  }
  if (raw.version !== SAVE_VERSION) {
    return { ok: false, error: `Unsupported save version: ${String(raw.version)}.` };
  }
  if (typeof raw.savedAt !== 'number' || !Number.isFinite(raw.savedAt) || raw.savedAt <= 0) {
    return { ok: false, error: 'Invalid save timestamp.' };
  }
  if (typeof raw.playerName !== 'string' || raw.playerName.trim().length === 0) {
    return { ok: false, error: 'Invalid player name.' };
  }
  if (typeof raw.location !== 'string') {
    return { ok: false, error: 'Invalid location.' };
  }
  if (!isFiniteNonNegative(raw.tickCount)) {
    return { ok: false, error: 'Invalid tick count.' };
  }
  if (!isPlainObject(raw.skills)) {
    return { ok: false, error: 'Missing skills map.' };
  }

  const base = createInitialGameState(raw.playerName);
  for (const skillId of ALL_SKILLS) {
    const entry = raw.skills[skillId];
    // Backwards-compatible default for crafting in older v1 saves
    if (entry === undefined && skillId === 'crafting') {
      base.skills.crafting = { level: 1, xp: 0 };
      continue;
    }
    if (!isPlainObject(entry) || !isFiniteNonNegative(entry.xp) || entry.xp > MAX_XP) {
      return { ok: false, error: `Invalid skill entry for "${skillId}".` };
    }
    const recomputedLevel = levelForXp(entry.xp);
    if (
      typeof entry.level !== 'number' ||
      !Number.isFinite(entry.level) ||
      entry.level < 1 ||
      entry.level > 99
    ) {
      return { ok: false, error: `Invalid level for "${skillId}".` };
    }
    base.skills[skillId] = { xp: entry.xp, level: recomputedLevel };
  }

  const skillBoosts = createEmptySkillBoosts();
  if (raw.skillBoosts !== undefined) {
    if (!isPlainObject(raw.skillBoosts)) {
      return { ok: false, error: 'Invalid skillBoosts map.' };
    }
    for (const skill of BOOSTABLE_SKILLS) {
      const val = raw.skillBoosts[skill];
      if (val === undefined) continue;
      if (typeof val !== 'number' || !Number.isFinite(val)) {
        return { ok: false, error: `Invalid boost value for "${skill}".` };
      }
      skillBoosts[skill] = Math.trunc(val);
    }
  }

  if (typeof raw.currentHp !== 'number' || !Number.isFinite(raw.currentHp) || raw.currentHp < 0) {
    return { ok: false, error: 'Invalid current HP.' };
  }
  if (typeof raw.combatStyle !== 'string' || !VALID_COMBAT_STYLES.has(raw.combatStyle)) {
    return { ok: false, error: 'Invalid combat style.' };
  }
  if (typeof raw.selectedSpell !== 'string' || !VALID_SPELLS.has(raw.selectedSpell)) {
    return { ok: false, error: 'Invalid selected spell.' };
  }

  if (!Array.isArray(raw.inventory) || raw.inventory.length > INVENTORY_SIZE) {
    return { ok: false, error: 'Invalid inventory array.' };
  }
  const inventory = createEmptyInventory();
  for (let i = 0; i < raw.inventory.length; i++) {
    const slot = raw.inventory[i];
    if (slot === null || slot === undefined) continue;
    if (
      !isPlainObject(slot) ||
      typeof slot.itemId !== 'string' ||
      !isValidItemId(slot.itemId) ||
      !isFiniteNonNegative(slot.quantity) ||
      Math.floor(slot.quantity) < 1
    ) {
      return { ok: false, error: `Invalid inventory slot at index ${i}.` };
    }
    inventory[i] = { itemId: slot.itemId, quantity: Math.floor(slot.quantity) };
  }

  if (!isPlainObject(raw.equipment)) {
    return { ok: false, error: 'Missing equipment map.' };
  }
  const equipment = createEmptyEquipment();
  for (const eqSlot of EQUIPMENT_SLOTS) {
    const entry = raw.equipment[eqSlot];
    if (entry === null || entry === undefined) {
      equipment[eqSlot] = null;
      continue;
    }
    if (
      !isPlainObject(entry) ||
      typeof entry.itemId !== 'string' ||
      !isValidItemId(entry.itemId) ||
      !isFiniteNonNegative(entry.quantity) ||
      Math.floor(entry.quantity) < 1
    ) {
      return { ok: false, error: `Invalid equipment slot "${eqSlot}".` };
    }
    equipment[eqSlot] = { itemId: entry.itemId, quantity: Math.floor(entry.quantity) };
  }

  let bank: InventorySlot[] = [];
  if (raw.bank !== undefined) {
    if (!Array.isArray(raw.bank)) {
      return { ok: false, error: 'Invalid bank array.' };
    }
    bank = [];
    for (let i = 0; i < raw.bank.length; i++) {
      const slot = raw.bank[i];
      if (
        !isPlainObject(slot) ||
        typeof slot.itemId !== 'string' ||
        !isValidItemId(slot.itemId) ||
        !isFiniteNonNegative(slot.quantity) ||
        Math.floor(slot.quantity) < 1
      ) {
        return { ok: false, error: `Invalid bank slot at index ${i}.` };
      }
      const q = Math.floor(slot.quantity);
      const existing = bank.find((b) => b.itemId === slot.itemId);
      if (existing) existing.quantity += q;
      else bank.push({ itemId: slot.itemId, quantity: q });
    }
  }

  if (!isPlainObject(raw.quests)) {
    return { ok: false, error: 'Missing quests map.' };
  }
  const quests = createInitialQuests();
  for (const quest of QUESTS_DATA) {
    const qEntry = raw.quests[quest.id];
    if (qEntry === undefined) continue;
    if (
      !isPlainObject(qEntry) ||
      typeof qEntry.status !== 'string' ||
      !VALID_QUEST_STATUS.has(qEntry.status) ||
      !isFiniteNonNegative(qEntry.stepIndex) ||
      qEntry.stepIndex >= quest.steps.length ||
      typeof qEntry.rewardClaimed !== 'boolean'
    ) {
      return { ok: false, error: `Invalid quest state for "${quest.id}".` };
    }
    if (qEntry.branch !== undefined && typeof qEntry.branch !== 'string') {
      return { ok: false, error: `Invalid quest branch for "${quest.id}".` };
    }
    const baseline: Record<string, number> = {};
    if (isPlainObject(qEntry.stepKillBaseline)) {
      for (const [enemyId, count] of Object.entries(qEntry.stepKillBaseline)) {
        if (!isFiniteNonNegative(count)) {
          return { ok: false, error: `Invalid kill baseline for "${quest.id}".` };
        }
        baseline[enemyId] = Math.floor(count);
      }
    }
    quests[quest.id] = {
      status: qEntry.status as QuestStatus,
      stepIndex: Math.floor(qEntry.stepIndex),
      stepKillBaseline: baseline,
      rewardClaimed: qEntry.rewardClaimed,
      ...(typeof qEntry.branch === 'string' ? { branch: qEntry.branch } : {})
    };
  }

  if (!isPlainObject(raw.killCounts)) {
    return { ok: false, error: 'Missing killCounts map.' };
  }
  const killCounts: Record<string, number> = {};
  for (const [enemyId, count] of Object.entries(raw.killCounts)) {
    if (!isFiniteNonNegative(count)) {
      return { ok: false, error: `Invalid kill count for "${enemyId}".` };
    }
    killCounts[enemyId] = Math.floor(count);
  }

  if (!isPlainObject(raw.stats)) {
    return { ok: false, error: 'Missing stats object.' };
  }
  const stats = {
    totalGathered: isFiniteNonNegative(raw.stats.totalGathered) ? Math.floor(raw.stats.totalGathered) : 0,
    totalCooked: isFiniteNonNegative(raw.stats.totalCooked) ? Math.floor(raw.stats.totalCooked) : 0,
    totalBurnt: isFiniteNonNegative(raw.stats.totalBurnt) ? Math.floor(raw.stats.totalBurnt) : 0,
    totalSmithed: isFiniteNonNegative(raw.stats.totalSmithed) ? Math.floor(raw.stats.totalSmithed) : 0,
    totalCrafted: isFiniteNonNegative(raw.stats.totalCrafted) ? Math.floor(raw.stats.totalCrafted) : 0,
    totalDeaths: isFiniteNonNegative(raw.stats.totalDeaths) ? Math.floor(raw.stats.totalDeaths) : 0,
    totalDamageDealt: isFiniteNonNegative(raw.stats.totalDamageDealt)
      ? Math.floor(raw.stats.totalDamageDealt)
      : 0
  };

  const maxHp = base.skills.hitpoints.level;
  const clampedHp =
    raw.currentHp <= 0 ? maxHp : Math.min(maxHp, Math.max(1, Math.floor(raw.currentHp)));

  base.autoRetaliate = typeof raw.autoRetaliate === 'boolean' ? raw.autoRetaliate : true;

  const appearance: CharacterAppearance = { ...DEFAULT_CHARACTER_APPEARANCE };
  if (raw.appearance !== undefined) {
    if (!isPlainObject(raw.appearance)) {
      return { ok: false, error: 'Invalid appearance object.' };
    }
    if (raw.appearance.headgear !== undefined) {
      if (
        typeof raw.appearance.headgear !== 'string' ||
        !VALID_HEADGEAR.has(raw.appearance.headgear)
      ) {
        return { ok: false, error: 'Invalid headgear style.' };
      }
      appearance.headgear = raw.appearance.headgear as HeadgearStyle;
    }
    if (raw.appearance.hairStyle !== undefined) {
      if (
        typeof raw.appearance.hairStyle !== 'string' ||
        !VALID_HAIR_STYLES.has(raw.appearance.hairStyle)
      ) {
        return { ok: false, error: 'Invalid hair style.' };
      }
      appearance.hairStyle = raw.appearance.hairStyle as HairStyle;
    }
    for (const colorKey of ['hairColor', 'tunicColor', 'capeColor', 'skinColor'] as const) {
      const val = raw.appearance[colorKey];
      if (val === undefined) continue;
      if (typeof val !== 'string' || !HEX_COLOR_RE.test(val)) {
        return { ok: false, error: `Invalid appearance color for "${colorKey}".` };
      }
      appearance[colorKey] = val;
    }
    if (raw.appearance.gender !== undefined) {
      if (
        typeof raw.appearance.gender !== 'string' ||
        !VALID_GENDERS.has(raw.appearance.gender)
      ) {
        return { ok: false, error: 'Invalid gender.' };
      }
      appearance.gender = raw.appearance.gender as Gender;
    }
  }

  const characterCreated =
    typeof raw.characterCreated === 'boolean'
      ? raw.characterCreated
      : raw.playerName.trim().toLowerCase() !== 'alden';

  // Position is restored defensively: non-finite or missing values fall back to
  // the default spawn without invalidating the rest of the save. WorldCollision
  // walkability is checked at restore time in the render layer.
  const playerX =
    typeof raw.playerX === 'number' && Number.isFinite(raw.playerX) ? raw.playerX : DEFAULT_PLAYER_SPAWN.x;
  const playerY =
    typeof raw.playerY === 'number' && Number.isFinite(raw.playerY) ? raw.playerY : DEFAULT_PLAYER_SPAWN.y;
  const playerZ =
    typeof raw.playerZ === 'number' && Number.isFinite(raw.playerZ) ? raw.playerZ : DEFAULT_PLAYER_SPAWN.z;
  const playerRotY =
    typeof raw.playerRotY === 'number' && Number.isFinite(raw.playerRotY)
      ? raw.playerRotY
      : DEFAULT_PLAYER_SPAWN.rotY;

  const worldEnemies: Record<string, WorldEnemyState> = {};
  if (raw.worldEnemies !== undefined && isPlainObject(raw.worldEnemies)) {
    for (const [key, val] of Object.entries(raw.worldEnemies)) {
      if (
        isPlainObject(val) &&
        typeof val.enemyId === 'string' &&
        typeof val.currentHp === 'number' &&
        typeof val.maxHp === 'number'
      ) {
        worldEnemies[key] = {
          enemyId: val.enemyId,
          currentHp: Math.max(0, Math.min(val.maxHp, Math.floor(val.currentHp))),
          maxHp: Math.floor(val.maxHp),
          inCombat: false
        };
      }
    }
  }

  return {
    ok: true,
    payload: {
      version: SAVE_VERSION,
      savedAt: raw.savedAt,
      playerName: raw.playerName,
      appearance,
      characterCreated,
      playerX,
      playerY,
      playerZ,
      playerRotY,
      location: raw.location,
      tickCount: Math.floor(raw.tickCount),
      skills: base.skills,
      skillBoosts,
      currentHp: clampedHp,
      currentPrayer:
        typeof raw.currentPrayer === 'number' && Number.isFinite(raw.currentPrayer)
          ? raw.currentPrayer
          : undefined,
      maxPrayer:
        typeof raw.maxPrayer === 'number' && Number.isFinite(raw.maxPrayer)
          ? raw.maxPrayer
          : undefined,
      activePrayers: Array.isArray(raw.activePrayers)
        ? (raw.activePrayers as PrayerId[])
        : undefined,
      prayerDrainAccumulator:
        typeof raw.prayerDrainAccumulator === 'number' && Number.isFinite(raw.prayerDrainAccumulator)
          ? raw.prayerDrainAccumulator
          : undefined,
      combatStyle: raw.combatStyle as CombatStyle,
      selectedSpell: raw.selectedSpell as SpellId,
      autoRetaliate: base.autoRetaliate,
      inventory,
      equipment,
      bank,
      worldEnemies: Object.keys(worldEnemies).length > 0 ? worldEnemies : undefined,
      quests,
      bounties:
        raw.bounties && isPlainObject(raw.bounties)
          ? (raw.bounties as unknown as BountyState)
          : undefined,
      killCounts,
      stats
    }
  };
}

export function saveGame(state: GameState, storage: StorageLike, now = Date.now()): SaveResult {
  try {
    const payload = serializeGameState(state, now);
    storage.setItem(SAVE_KEY, JSON.stringify(payload));
    return { ok: true, savedAt: payload.savedAt };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to persist save data.'
    };
  }
}

export function loadGame(storage: StorageLike): LoadResult {
  let rawText: string | null = null;
  try {
    rawText = storage.getItem(SAVE_KEY);
  } catch (err) {
    return {
      ok: false,
      recoveredFromError: true,
      error: err instanceof Error ? err.message : 'Storage read failed.',
      state: createInitialGameState()
    };
  }

  if (!rawText) {
    return {
      ok: false,
      error: 'No saved game found.',
      state: createInitialGameState()
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      recoveredFromError: true,
      error: 'Corrupt save data (invalid JSON). Loaded fresh state.',
      state: createInitialGameState()
    };
  }

  const validation = validateSaveData(parsed);
  if (!validation.ok) {
    return {
      ok: false,
      recoveredFromError: true,
      error: `Invalid save data: ${validation.error}`,
      state: createInitialGameState()
    };
  }

  return { ok: true, savedAt: validation.payload.savedAt, state: buildStateFromPayload(validation.payload) };
}

/**
 * Rebuilds a GameState from a validated save payload. Shared by the legacy
 * single-slot loader and the per-character slot loader.
 */
function buildStateFromPayload(p: SavePayloadV1): GameState {
  const fresh = createInitialGameState(p.playerName);
  fresh.appearance = p.appearance
    ? { ...p.appearance }
    : { ...DEFAULT_CHARACTER_APPEARANCE };
  fresh.characterCreated = p.characterCreated ?? false;
  fresh.location = p.location;
  fresh.playerX = p.playerX;
  fresh.playerY = p.playerY;
  fresh.playerZ = p.playerZ;
  fresh.playerRotY = p.playerRotY;
  fresh.tickCount = p.tickCount;
  fresh.skills = p.skills;
  fresh.skillBoosts = p.skillBoosts ?? createEmptySkillBoosts();
  fresh.currentHp = p.currentHp;
  const maxPray =
    typeof p.maxPrayer === 'number' && Number.isFinite(p.maxPrayer) && p.maxPrayer > 0
      ? Math.floor(p.maxPrayer)
      : 10;
  fresh.maxPrayer = maxPray;
  fresh.currentPrayer =
    typeof p.currentPrayer === 'number' && Number.isFinite(p.currentPrayer)
      ? Math.max(0, Math.min(maxPray, Math.floor(p.currentPrayer)))
      : maxPray;
  const validPrayerIds: Set<string> = new Set([
    'thick_skin',
    'burst_of_strength',
    'clarity_of_thought',
    'protect_from_melee'
  ]);
  fresh.activePrayers = Array.isArray(p.activePrayers)
    ? p.activePrayers.filter((id): id is PrayerId => validPrayerIds.has(id))
    : [];
  fresh.prayerDrainAccumulator =
    typeof p.prayerDrainAccumulator === 'number' && Number.isFinite(p.prayerDrainAccumulator)
      ? Math.max(0, p.prayerDrainAccumulator)
      : 0;
  fresh.runEnergy =
    typeof p.runEnergy === 'number' && Number.isFinite(p.runEnergy)
      ? Math.min(100, Math.max(0, p.runEnergy))
      : 100;
  fresh.combatStyle = p.combatStyle;
  fresh.selectedSpell = p.selectedSpell;
  fresh.autoRetaliate = p.autoRetaliate ?? true;
  fresh.inventory = p.inventory;
  fresh.equipment = p.equipment;
  fresh.bank = p.bank;
  fresh.worldEnemies =
    p.worldEnemies && Object.keys(p.worldEnemies).length > 0
      ? { ...createInitialWorldEnemies(), ...p.worldEnemies }
      : createInitialWorldEnemies();
  fresh.quests = p.quests;
  fresh.bounties =
    p.bounties && Array.isArray(p.bounties.availableContracts)
      ? structuredClone(p.bounties)
      : createInitialBountyState(calculateCombatLevel(fresh.skills));
  fresh.killCounts = p.killCounts;
  fresh.stats = p.stats;
  fresh.events = [
    {
      id: 1,
      tick: p.tickCount,
      kind: 'info',
      message: `Loaded saved adventure at ${p.location}.`
    }
  ];
  fresh.nextEventId = 2;
  return fresh;
}

export function resetSave(storage: StorageLike): GameState {
  try {
    storage.removeItem(SAVE_KEY);
  } catch {
    // Ignore storage removal errors in restricted environments.
  }
  return createInitialGameState();
}

/**
 * Auto-migrates a legacy eldoria_rpg_save_v1 save into Slot 1 of the new
 * multi-character store, so no player progress is lost. Returns true when a
 * migration was performed. Idempotent: once the character store exists, nothing
 * is overwritten and the legacy key is left alone.
 */
export function migrateLegacySaveToSlot(storage: StorageLike): boolean {
  try {
    if (storage.getItem(CHARACTERS_KEY) !== null) return false;
  } catch {
    return false;
  }
  let raw: string | null = null;
  try {
    raw = storage.getItem(SAVE_KEY);
  } catch {
    return false;
  }
  if (!raw) return false;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return false;
  }

  const validation = validateSaveData(parsed);
  if (!validation.ok) return false;

  try {
    const store: CharactersStore = {
      version: CHARACTERS_VERSION,
      slots: { '1': validation.payload }
    };
    storage.setItem(CHARACTERS_KEY, JSON.stringify(store));
    storage.removeItem(SAVE_KEY);
    return true;
  } catch {
    // Quota-exceeded or otherwise unwritable: leave the legacy save in place.
    return false;
  }
}

/**
 * Lists every character slot, migrating a legacy v1 save into Slot 1 on first
 * launch. Slots are returned in numeric order with display metadata computed
 * from each saved payload.
 */
export function listCharacterSlots(storage: StorageLike): {
  slots: CharacterSlotMeta[];
  migratedFromLegacy: boolean;
} {
  const migratedFromLegacy = migrateLegacySaveToSlot(storage);
  const slots: CharacterSlotMeta[] = [];

  let raw: string | null = null;
  try {
    raw = storage.getItem(CHARACTERS_KEY);
  } catch {
    raw = null;
  }
  if (!raw) return { slots, migratedFromLegacy };

  let store: unknown;
  try {
    store = JSON.parse(raw);
  } catch {
    return { slots, migratedFromLegacy };
  }
  if (!isPlainObject(store)) return { slots, migratedFromLegacy };

  const slotMap = (store as unknown as CharactersStore).slots;
  if (!isPlainObject(slotMap)) return { slots, migratedFromLegacy };

  for (const [slotId, payload] of Object.entries(slotMap)) {
    if (!isPlainObject(payload)) continue;
    const name =
      typeof payload.playerName === 'string' && payload.playerName.trim().length > 0
        ? payload.playerName
        : 'Unknown';
    const location = typeof payload.location === 'string' ? payload.location : 'Unknown';
    const savedAt =
      typeof payload.savedAt === 'number' && Number.isFinite(payload.savedAt) ? payload.savedAt : 0;

    let combatLevel = 0;
    try {
      combatLevel = calculateCombatLevel(payload.skills);
    } catch {
      combatLevel = 0;
    }

    slots.push({ slotId, name, location, combatLevel, savedAt });
  }

  slots.sort(
    (a, b) => Number(a.slotId) - Number(b.slotId) || a.slotId.localeCompare(b.slotId)
  );
  return { slots, migratedFromLegacy };
}

/**
 * Loads one character slot into a full GameState. Falls back to fresh state on
 * any storage or validation problem.
 */
export function loadCharacterSlot(storage: StorageLike, slotId: string): LoadResult {
  let raw: string | null = null;
  try {
    raw = storage.getItem(CHARACTERS_KEY);
  } catch {
    return {
      ok: false,
      recoveredFromError: true,
      error: 'Storage read failed.',
      state: createInitialGameState()
    };
  }

  if (!raw) {
    return {
      ok: false,
      error: 'No character store found.',
      state: createInitialGameState()
    };
  }

  let store: unknown;
  try {
    store = JSON.parse(raw);
  } catch {
    return {
      ok: false,
      recoveredFromError: true,
      error: 'Corrupt character store (invalid JSON). Loaded fresh state.',
      state: createInitialGameState()
    };
  }

  if (!isPlainObject(store)) {
    return {
      ok: false,
      error: 'Character store is not an object.',
      state: createInitialGameState()
    };
  }

  const slotMap = (store as unknown as CharactersStore).slots;
  if (!isPlainObject(slotMap) || !(slotId in slotMap)) {
    return {
      ok: false,
      error: `Character slot "${slotId}" not found.`,
      state: createInitialGameState()
    };
  }

  const validation = validateSaveData(slotMap[slotId]);
  if (!validation.ok) {
    return {
      ok: false,
      recoveredFromError: true,
      error: `Invalid save data: ${validation.error}`,
      state: createInitialGameState()
    };
  }

  return { ok: true, savedAt: validation.payload.savedAt, state: buildStateFromPayload(validation.payload) };
}

/**
 * Persists a GameState into one character slot, merging into the existing
 * character store. Caps the total number of slots at MAX_CHARACTER_SLOTS.
 */
export function saveCharacterSlot(
  storage: StorageLike,
  slotId: string,
  state: GameState,
  now = Date.now()
): SaveResult {
  try {
    let store: CharactersStore = { version: CHARACTERS_VERSION, slots: {} };

    let raw: string | null = null;
    try {
      raw = storage.getItem(CHARACTERS_KEY);
    } catch {
      raw = null;
    }
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (
          isPlainObject(parsed) &&
          isPlainObject((parsed as unknown as CharactersStore).slots)
        ) {
          store = {
            version: CHARACTERS_VERSION,
            slots: { ...(parsed as unknown as CharactersStore).slots }
          };
        }
      } catch {
        store = { version: CHARACTERS_VERSION, slots: {} };
      }
    }

    const slots = store.slots;
    if (!(slotId in slots) && Object.keys(slots).length >= MAX_CHARACTER_SLOTS) {
      return { ok: false, error: 'Maximum character slots reached.' };
    }

    slots[slotId] = serializeGameState(state, now);
    storage.setItem(CHARACTERS_KEY, JSON.stringify(store));
    return { ok: true, savedAt: now };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to persist character slot.'
    };
  }
}

/**
 * Removes one character slot from the store. Removes the store key entirely
 * when no slots remain.
 */
export function deleteCharacterSlot(storage: StorageLike, slotId: string): void {
  try {
    let raw: string | null = null;
    try {
      raw = storage.getItem(CHARACTERS_KEY);
    } catch {
      raw = null;
    }
    if (!raw) return;

    let store: unknown;
    try {
      store = JSON.parse(raw);
    } catch {
      return;
    }
    if (!isPlainObject(store)) return;
    const slotMap = (store as unknown as CharactersStore).slots;
    if (!isPlainObject(slotMap) || !(slotId in slotMap)) return;

    const slots = { ...slotMap };
    delete slots[slotId];
    if (Object.keys(slots).length === 0) {
      storage.removeItem(CHARACTERS_KEY);
    } else {
      storage.setItem(CHARACTERS_KEY, JSON.stringify({ version: CHARACTERS_VERSION, slots }));
    }
  } catch {
    // Ignore storage errors during deletion.
  }
}
