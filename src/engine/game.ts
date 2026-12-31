import {
  cookOne,
  craftOne,
  smithOne,
  startCooking,
  startCrafting,
  startSmithing,
  stepCookingTick,
  stepCraftingTick,
  stepSmithingTick
} from './artisan';
import {
  BOOST_DECAY_INTERVAL_TICKS,
  ENEMY_REGEN_INTERVAL_TICKS,
  GROUND_LOOT_DESPAWN_TICKS,
  MAX_GROUND_LOOT,
  TICK_MS,
  decaySkillBoosts,
  drinkPotion,
  dropEnemyAggro,
  getAttackCategoryForStyle,
  eatFood,
  pickupGroundLoot,
  setAutoRetaliate,
  setCombatStyle,
  setEnemyPursuitState,
  setSelectedSpell,
  startCombat,
  stepChasingEnemiesTick,
  stepCombatTick,
  stepEnemyRegeneration,
  stopActiveTask,
  triggerEnemyAggro
} from './combat';
import { equipItem, unequipItem } from './equipment';
import { startGathering, stepGatheringTick } from './gathering';
import { addItem, canFitItems, countItem, dropItemFromSlot, getItemDef, logEvent, removeItem } from './items';
import { chooseDialogueOption, getDialogueView, getQuestJournal } from './quests';
import { buyFromShop, sellToShop } from './shop';
import { createInitialGameState } from './state';
import {
  fullRestorePlayer,
  setSkillLevelExact,
  spawnItemInInventory,
  teleportPlayerTo
} from './devSandbox';
import { stepRunEnergy } from './runEnergy';
import {
  acceptBountyContract,
  abandonBountyContract,
  claimBountyReward,
  rerollBountyContracts
} from './bounties';
import {
  CharacterAppearance,
  CombatStyle,
  EquipmentSlot,
  GameState,
  Gender,
  HairStyle,
  HeadgearStyle,
  PrayerId,
  RngFn,
  SkillId,
  SpellId
} from './types';

const VALID_HEADGEAR_STYLES: ReadonlySet<string> = new Set<HeadgearStyle>(['hood', 'helm', 'hair']);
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

// Strict weapon ranges (tiles) enforced at the moment an attack executes.
// Melee ~1.8 tiles; ranged/magic ~7 tiles. Out-of-range attacks never connect.
const MELEE_ATTACK_RANGE_TILES = 1.8;
const RANGED_ATTACK_RANGE_TILES = 7.0;

export type EngineListener = (state: GameState) => void;

export interface BankResult {
  ok: boolean;
  reason?: string;
  itemId?: string;
  quantity?: number;
  deposited?: number;
  withdrawn?: number;
}

export class GameEngine {
  public state: GameState;
  private rng: RngFn;
  private accumulatorMs = 0;
  private listeners = new Set<EngineListener>();
  /**
   * Last known world position of each enemy, keyed by spawnId (falls back to
   * enemyId). Populated by the scene layer via setEnemyPosition. Used to gate
   * damage by strict 3D tile distance. Unknown positions default to in-range so
   * position-blind callers see no behaviour change.
   */
  private enemyPositions = new Map<string, { x: number; y: number; z: number }>();

  /**
   * Last tracked player position (x/z) used to detect locomotion per tick so
   * Run Energy can drain while running and regenerate while walking/standing.
   * Initialized on the first tick; teleports are detected by a large distance
   * jump and skip the economy change.
   */
  private lastTrackedPlayerX = Number.NaN;
  private lastTrackedPlayerZ = Number.NaN;

  constructor(initialState?: GameState, rng: RngFn = Math.random) {
    this.state = initialState ?? createInitialGameState();
    this.rng = rng;
  }

  subscribe(listener: EngineListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  replaceState(nextState: GameState): void {
    this.state = nextState;
    this.accumulatorMs = 0;
    this.emit();
  }

  tick(count = 1): number {
    const steps = Math.max(0, Math.floor(count));
    for (let i = 0; i < steps; i++) {
      this.state.tickCount += 1;
      if (this.state.eatCooldownTicks > 0) {
        this.state.eatCooldownTicks -= 1;
      }
      if (this.state.potionCooldownTicks > 0) {
        this.state.potionCooldownTicks -= 1;
      }
      if (this.state.tickCount % BOOST_DECAY_INTERVAL_TICKS === 0) {
        decaySkillBoosts(this.state);
      }
      if (this.state.tickCount % ENEMY_REGEN_INTERVAL_TICKS === 0) {
        stepEnemyRegeneration(this.state);
      }

      switch (this.state.activeTask.kind) {
        case 'combat':
          // Enforce strict 3D tile-distance at the exact moment the attack
          // executes: out-of-range melee/ranged attacks never deal damage.
          if (this.isCombatTargetInRange()) {
            stepCombatTick(this.state, this.rng);
          }
          break;
        case 'gathering':
          stepGatheringTick(this.state, this.rng);
          break;
        case 'cooking':
          stepCookingTick(this.state, this.rng);
          break;
        case 'smithing':
          stepSmithingTick(this.state);
          break;
        case 'crafting':
          stepCraftingTick(this.state);
          break;
        case 'idle':
          break;
      }
      // Aggroed/chasing enemies keep attacking on their own tick timer even while player flees
      stepChasingEnemiesTick(this.state, this.rng);
      this.stepRunEnergyForTick();
      if (this.state.groundLoot.length > 0) {
        this.state.groundLoot = this.state.groundLoot.filter(
          (item) => this.state.tickCount - item.spawnedAtTick < GROUND_LOOT_DESPAWN_TICKS
        );
      }
    }
    if (steps > 0) {
      this.emit();
    }
    return steps;
  }

  advanceTime(deltaMs: number): number {
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) return 0;
    // Cap burst to prevent runaway simulation after background tab throttling.
    const clamped = Math.min(deltaMs, TICK_MS * 20);
    this.accumulatorMs += clamped;
    let ticks = 0;
    while (this.accumulatorMs >= TICK_MS) {
      this.accumulatorMs -= TICK_MS;
      ticks += 1;
    }
    if (ticks > 0) {
      this.tick(ticks);
    }
    return ticks;
  }

  getTickProgressFraction(): number {
    const task = this.state.activeTask;
    if (task.kind === 'idle') return 0;
    if (task.ticksRequired <= 0) return 0;
    return Math.max(0, Math.min(1, task.ticksElapsed / task.ticksRequired));
  }

  private stepRunEnergyForTick(): void {
    const state = this.state;
    if (Number.isNaN(this.lastTrackedPlayerX)) {
      // Prime on the first tick; no movement is assumed yet.
      this.lastTrackedPlayerX = state.playerX;
      this.lastTrackedPlayerZ = state.playerZ;
      return;
    }
    const movedDistance = Math.hypot(
      state.playerX - this.lastTrackedPlayerX,
      state.playerZ - this.lastTrackedPlayerZ
    );
    this.lastTrackedPlayerX = state.playerX;
    this.lastTrackedPlayerZ = state.playerZ;
    stepRunEnergy(state, movedDistance);
  }

  startCombat(enemyId: string, spawnId?: string) {
    const res = startCombat(this.state, enemyId, spawnId);
    this.emit();
    return res;
  }

  private getPlayerAttackRange(): number {
    const category = getAttackCategoryForStyle(this.state.combatStyle);
    return category === 'melee' ? MELEE_ATTACK_RANGE_TILES : RANGED_ATTACK_RANGE_TILES;
  }

  /**
   * True when the active combat target is within weapon range of the player,
   * measured as strict 3D tile distance at the moment the attack executes.
   * Out-of-range melee (~1.8 tiles) and ranged (~7 tiles) attacks never connect.
   * When the scene has not reported a position for the target, defaults to
   * in-range so position-blind callers are unaffected.
   */
  private isCombatTargetInRange(): boolean {
    const combat = this.state.combat;
    if (!combat) return true;
    const key = combat.spawnId ?? combat.enemyId;
    const target = this.enemyPositions.get(key);
    if (!target) return true;
    const p = this.state;
    const dist = Math.hypot(target.x - p.playerX, target.y - p.playerY, target.z - p.playerZ);
    return dist <= this.getPlayerAttackRange();
  }

  startGathering(nodeId: string) {
    const res = startGathering(this.state, nodeId);
    this.emit();
    return res;
  }

  startCooking(recipeId: string) {
    const res = startCooking(this.state, recipeId);
    this.emit();
    return res;
  }

  cookOnce(recipeId: string) {
    const res = cookOne(this.state, recipeId, this.rng);
    this.emit();
    return res;
  }

  startSmithing(recipeId: string) {
    const res = startSmithing(this.state, recipeId);
    this.emit();
    return res;
  }

  smithOnce(recipeId: string) {
    const res = smithOne(this.state, recipeId);
    this.emit();
    return res;
  }

  startCrafting(recipeId: string) {
    const res = startCrafting(this.state, recipeId);
    this.emit();
    return res;
  }

  craftOnce(recipeId: string) {
    const res = craftOne(this.state, recipeId);
    this.emit();
    return res;
  }

  buyFromShop(shopId: string, itemId: string, quantity = 1) {
    const res = buyFromShop(this.state, shopId, itemId, quantity);
    this.emit();
    return res;
  }

  sellToShop(shopId: string, slotIndex: number, quantity = 1) {
    const res = sellToShop(this.state, shopId, slotIndex, quantity);
    this.emit();
    return res;
  }

  deposit(itemId: string, quantity = 1): BankResult {
    const state = this.state;
    const def = getItemDef(itemId);
    if (!def) {
      return { ok: false, reason: `Unknown item: ${itemId}` };
    }
    const requested = Math.floor(quantity);
    if (!Number.isFinite(requested) || requested <= 0) {
      return { ok: false, reason: 'Quantity must be a positive integer.' };
    }
    const have = countItem(state.inventory, itemId);
    const qty = Math.min(requested, have);
    if (qty <= 0) {
      return { ok: false, reason: `Not enough ${def.name} in inventory.` };
    }

    removeItem(state.inventory, itemId, qty);
    const idx = state.bank.findIndex((slot) => slot.itemId === itemId);
    if (idx !== -1) {
      state.bank[idx].quantity += qty;
    } else {
      state.bank.push({ itemId, quantity: qty });
    }
    logEvent(state, 'bank', `Deposited ${qty}x ${def.name}.`);
    this.emit();
    return { ok: true, itemId, quantity: qty };
  }

  withdraw(itemId: string, quantity = 1): BankResult {
    const state = this.state;
    const def = getItemDef(itemId);
    if (!def) {
      return { ok: false, reason: `Unknown item: ${itemId}` };
    }
    const requested = Math.floor(quantity);
    if (!Number.isFinite(requested) || requested <= 0) {
      return { ok: false, reason: 'Quantity must be a positive integer.' };
    }
    const idx = state.bank.findIndex((slot) => slot.itemId === itemId);
    if (idx === -1) {
      return { ok: false, reason: `Not enough ${def.name} in bank.` };
    }
    const qty = Math.min(requested, state.bank[idx].quantity);
    if (qty <= 0) {
      return { ok: false, reason: `Not enough ${def.name} in bank.` };
    }
    if (!canFitItems(state.inventory, [{ itemId, quantity: qty }])) {
      return { ok: false, reason: 'Not enough inventory space.' };
    }

    if (state.bank[idx].quantity === qty) {
      state.bank.splice(idx, 1);
    } else {
      state.bank[idx].quantity -= qty;
    }
    addItem(state.inventory, itemId, qty);
    logEvent(state, 'bank', `Withdrew ${qty}x ${def.name}.`);
    this.emit();
    return { ok: true, itemId, quantity: qty };
  }

  depositInventory(): BankResult {
    const state = this.state;
    let deposited = 0;
    const itemIds = Array.from(
      new Set(state.inventory.map((slot) => slot?.itemId).filter((id): id is string => Boolean(id)))
    );
    for (const itemId of itemIds) {
      const qty = countItem(state.inventory, itemId);
      if (qty <= 0) continue;
      removeItem(state.inventory, itemId, qty);
      const idx = state.bank.findIndex((slot) => slot.itemId === itemId);
      if (idx !== -1) {
        state.bank[idx].quantity += qty;
      } else {
        state.bank.push({ itemId, quantity: qty });
      }
      deposited += qty;
    }
    if (deposited > 0) {
      logEvent(state, 'bank', `Deposited inventory (${deposited} items).`);
    }
    this.emit();
    return { ok: true, deposited };
  }

  stopTask(): void {
    stopActiveTask(this.state);
    this.emit();
  }

  /**
   * Reorders two inventory slots by swapping their contents. Used by
   * hold-to-lift item dragging; the new order is persisted by the HUD layer.
   */
  swapInventorySlots(fromIndex: number, toIndex: number): void {
    const inv = this.state.inventory;
    if (!this.isValidSlotIndex(inv, fromIndex) || !this.isValidSlotIndex(inv, toIndex)) return;
    if (fromIndex === toIndex) return;
    const tmp = inv[fromIndex];
    inv[fromIndex] = inv[toIndex];
    inv[toIndex] = tmp;
    this.emit();
  }

  /**
   * Reorders two bank slots by swapping their contents. Used by
   * hold-to-lift item dragging; the new order is persisted by the HUD layer.
   */
  swapBankSlots(fromIndex: number, toIndex: number): void {
    const bank = this.state.bank;
    if (!this.isValidSlotIndex(bank, fromIndex) || !this.isValidSlotIndex(bank, toIndex)) return;
    if (fromIndex === toIndex) return;
    const tmp = bank[fromIndex];
    bank[fromIndex] = bank[toIndex];
    bank[toIndex] = tmp;
    this.emit();
  }

  private isValidSlotIndex<T>(slots: readonly T[], index: number): index is number {
    return Number.isInteger(index) && index >= 0 && index < slots.length;
  }

  setCombatStyle(style: CombatStyle): void {
    setCombatStyle(this.state, style);
    this.emit();
  }

  setSelectedSpell(spellId: SpellId) {
    const res = setSelectedSpell(this.state, spellId);
    this.emit();
    return res;
  }

  eat(slotIndex: number) {
    const res = eatFood(this.state, slotIndex);
    this.emit();
    return res;
  }

  drink(slotIndex: number) {
    const res = drinkPotion(this.state, slotIndex);
    this.emit();
    return res;
  }

  equip(slotIndex: number) {
    const res = equipItem(this.state, slotIndex);
    this.emit();
    return res;
  }

  unequip(slot: EquipmentSlot) {
    const res = unequipItem(this.state, slot);
    this.emit();
    return res;
  }

  pickupLoot(lootId: number) {
    const res = pickupGroundLoot(this.state, lootId);
    this.emit();
    return res;
  }

  setAutoRetaliate(enabled: boolean): void {
    setAutoRetaliate(this.state, enabled);
    this.emit();
  }

  setPlayerName(name: string): { ok: boolean; playerName: string; reason?: string } {
    const cleaned = name
      .replace(/\s+/g, ' ')
      .replace(/[\x00-\x1f\x7f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned.length < 2 || cleaned.length > 16) {
      return {
        ok: false,
        playerName: this.state.playerName,
        reason: 'Name must be 2–16 characters.'
      };
    }
    this.state.playerName = cleaned;
    logEvent(this.state, 'info', `Hero known across Eldoria as ${cleaned}.`);
    this.emit();
    return { ok: true, playerName: cleaned };
  }

  setAppearance(patch: Partial<CharacterAppearance>): void {
    const next: CharacterAppearance = { ...this.state.appearance };
    if (patch.hairStyle !== undefined && VALID_HAIR_STYLES.has(patch.hairStyle)) {
      next.hairStyle = patch.hairStyle;
      if (patch.headgear === undefined) {
        next.headgear = 'hair';
      }
    }
    if (patch.headgear !== undefined && VALID_HEADGEAR_STYLES.has(patch.headgear)) {
      next.headgear = patch.headgear;
    }
    if (patch.hairColor !== undefined && HEX_COLOR_RE.test(patch.hairColor)) {
      next.hairColor = patch.hairColor;
    }
    if (patch.tunicColor !== undefined && HEX_COLOR_RE.test(patch.tunicColor)) {
      next.tunicColor = patch.tunicColor;
    }
    if (patch.capeColor !== undefined && HEX_COLOR_RE.test(patch.capeColor)) {
      next.capeColor = patch.capeColor;
    }
    if (patch.skinColor !== undefined && HEX_COLOR_RE.test(patch.skinColor)) {
      next.skinColor = patch.skinColor;
    }
    if (patch.gender !== undefined && VALID_GENDERS.has(patch.gender)) {
      next.gender = patch.gender;
    }
    this.state.appearance = next;
    this.emit();
  }

  setGender(gender: Gender): void {
    if (!VALID_GENDERS.has(gender)) return;
    this.state.appearance.gender = gender;
    this.emit();
  }

  markCharacterCreated(created = true): void {
    this.state.characterCreated = created;
    this.emit();
  }

  triggerAggro(enemyId: string) {
    const res = triggerEnemyAggro(this.state, enemyId, this.rng);
    this.emit();
    return res;
  }

  setEnemyPursuitState(
    key: string,
    enemyId: string,
    aggroed: boolean,
    inAttackRange: boolean
  ): void {
    setEnemyPursuitState(this.state, key, enemyId, aggroed, inAttackRange);
    this.emit();
  }

  dropEnemyAggro(key: string): void {
    dropEnemyAggro(this.state, key);
    this.emit();
  }

  /**
   * Records the world position of an enemy (keyed by spawnId) so the engine can
   * enforce strict 3D tile-distance checks before dealing damage. Called by the
   * scene layer each frame for each tracked monster.
   */
  setEnemyPosition(spawnId: string, x: number, y: number, z: number): void {
    this.enemyPositions.set(spawnId, { x, y, z });
  }

  /** Returns the last known world position of an enemy, or null if unknown. */
  getEnemyPosition(spawnId: string): { x: number; y: number; z: number } | null {
    return this.enemyPositions.get(spawnId) ?? null;
  }

  /** Clears the stored position for an enemy (e.g. when it despawns). */
  clearEnemyPosition(spawnId: string): void {
    this.enemyPositions.delete(spawnId);
  }

  /**
   * Spawn-generation counter per enemy spawn id, incremented every time an
   * enemy respawns. A respawned enemy is a new instance: its generation
   * changes so stale combat-target, aggro, last-attacker, or retaliation
   * references from its previous life can never match it.
   */
  private enemySpawnGenerations = new Map<string, number>();

  /** Current spawn generation for an enemy spawn id (0 = first life). */
  public getEnemySpawnGeneration(spawnId: string): number {
    return this.enemySpawnGenerations.get(spawnId) ?? 0;
  }

  /**
   * Advances an enemy to its next life at the end of its respawn timer:
   * increments its spawn generation, restores full HP, and wipes all
   * combat/aggro state (aggroTarget, lastAttacker, timers) so it respawns
   * passive unless its static creature definition is aggressive.
   */
  public respawnEnemy(spawnId: string): void {
    const gen = (this.enemySpawnGenerations.get(spawnId) ?? 0) + 1;
    this.enemySpawnGenerations.set(spawnId, gen);
    const state = this.state;
    if (!state.worldEnemies) return;
    const we = state.worldEnemies[spawnId];
    if (!we) return;
    we.currentHp = we.maxHp;
    we.inCombat = false;
    we.aggroed = false;
    we.inAttackRange = false;
    we.attackCooldownTicks = undefined;
  }

  drop(slotIndex: number, quantity?: number) {
    const res = dropItemFromSlot(this.state.inventory, slotIndex, quantity);
    if (res.ok && res.dropped) {
      this.state.groundLoot.push({
        id: this.state.nextLootId++,
        itemId: res.dropped.itemId,
        quantity: res.dropped.quantity,
        spawnedAtTick: this.state.tickCount
      });
      if (this.state.groundLoot.length > MAX_GROUND_LOOT) {
        this.state.groundLoot.splice(0, this.state.groundLoot.length - MAX_GROUND_LOOT);
      }
      const def = getItemDef(res.dropped.itemId);
      logEvent(
        this.state,
        'info',
        `Dropped ${res.dropped.quantity}x ${def?.name ?? res.dropped.itemId}.`
      );
    }
    this.emit();
    return res;
  }

  openDialogue(npcId: string, nodeId?: string) {
    return getDialogueView(this.state, npcId, nodeId);
  }

  // --- Tester Sandbox helpers (unlocked via ?dev=eldoria2393) ---

  /** Adds an item (and quantity) to the inventory. */
  spawnItem(itemId: string, quantity = 1) {
    const res = spawnItemInInventory(this.state, itemId, quantity);
    if (res.ok) this.emit();
    return res;
  }

  /** Sets a combat/gathering/artisan skill to an exact level 1–99. */
  setSkillLevel(skillId: SkillId, level: number) {
    const res = setSkillLevelExact(this.state, skillId, level);
    if (res.ok) this.emit();
    return res;
  }

  /** Teleports the player to a Tester Sandbox destination (Oakhaven / Road / Dawnport). */
  teleportTo(teleportId: string) {
    const res = teleportPlayerTo(this.state, teleportId);
    if (res.ok) this.emit();
    return res;
  }

  /** Full restore: HP to max, Run Energy to full, cooldowns cleared. */
  restoreFull() {
    fullRestorePlayer(this.state);
    this.emit();
  }

  /** Restores Prayer points to max at an altar with a Chronicle message. */
  prayAtAltar(): boolean {
    const wasFull = this.state.currentPrayer >= this.state.maxPrayer;
    this.state.currentPrayer = this.state.maxPrayer;
    this.state.prayerDrainAccumulator = 0;
    if (wasFull) {
      logEvent(this.state, 'heal', 'You pray at the altar. Your Prayer points are already fully restored.');
    } else {
      logEvent(this.state, 'heal', 'You pray at the altar. Your Prayer points have been fully restored!');
    }
    this.emit();
    return true;
  }

  /** Toggles an individual combat prayer on or off. */
  togglePrayer(prayerId: PrayerId): boolean {
    if (!this.state.activePrayers) {
      this.state.activePrayers = [];
    }
    const idx = this.state.activePrayers.indexOf(prayerId);
    if (idx !== -1) {
      this.state.activePrayers.splice(idx, 1);
      this.emit();
      return false;
    }
    if (this.state.currentPrayer <= 0) {
      logEvent(this.state, 'warning', 'You have no Prayer points! Pray at an altar to restore them.');
      this.emit();
      return false;
    }
    this.state.activePrayers.push(prayerId);
    this.emit();
    return true;
  }

  /** Deactivates all active prayers. */
  deactivateAllPrayers(): void {
    if (this.state.activePrayers && this.state.activePrayers.length > 0) {
      this.state.activePrayers = [];
      this.emit();
    }
  }

  // --- Bounty Contracts helpers ---

  acceptBounty(contractId: string) {
    const res = acceptBountyContract(this.state, contractId);
    if (res.ok) this.emit();
    return res;
  }

  abandonBounty() {
    const res = abandonBountyContract(this.state);
    if (res.ok) this.emit();
    return res;
  }

  rerollBounties() {
    const res = rerollBountyContracts(this.state);
    if (res.ok) this.emit();
    return res;
  }

  claimBountyReward() {
    const res = claimBountyReward(this.state);
    if (res.ok) this.emit();
    return res;
  }

  chooseDialogue(npcId: string, nodeId: string, choiceId: string) {
    const res = chooseDialogueOption(this.state, npcId, nodeId, choiceId);
    this.emit();
    return res;
  }

  getJournal() {
    return getQuestJournal(this.state);
  }
}
