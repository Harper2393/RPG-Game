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
  GROUND_LOOT_DESPAWN_TICKS,
  MAX_GROUND_LOOT,
  TICK_MS,
  decaySkillBoosts,
  drinkPotion,
  eatFood,
  pickupGroundLoot,
  setAutoRetaliate,
  setCombatStyle,
  setSelectedSpell,
  startCombat,
  stepCombatTick,
  stopActiveTask,
  triggerEnemyAggro
} from './combat';
import { equipItem, unequipItem } from './equipment';
import { startGathering, stepGatheringTick } from './gathering';
import { dropItemFromSlot, getItemDef, logEvent } from './items';
import { chooseDialogueOption, getDialogueView, getQuestJournal } from './quests';
import { buyFromShop, sellToShop } from './shop';
import { createInitialGameState } from './state';
import {
  CharacterAppearance,
  CombatStyle,
  EquipmentSlot,
  GameState,
  HeadgearStyle,
  RngFn,
  SpellId
} from './types';

const VALID_HEADGEAR_STYLES: ReadonlySet<string> = new Set<HeadgearStyle>(['hood', 'helm', 'hair']);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export type EngineListener = (state: GameState) => void;

export class GameEngine {
  public state: GameState;
  private rng: RngFn;
  private accumulatorMs = 0;
  private listeners = new Set<EngineListener>();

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

      switch (this.state.activeTask.kind) {
        case 'combat':
          stepCombatTick(this.state, this.rng);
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

  startCombat(enemyId: string) {
    const res = startCombat(this.state, enemyId);
    this.emit();
    return res;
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

  stopTask(): void {
    stopActiveTask(this.state);
    this.emit();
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
      .trim()
      .slice(0, 20)
      .trim();
    if (!cleaned) {
      return { ok: false, playerName: this.state.playerName, reason: 'Enter a valid name.' };
    }
    this.state.playerName = cleaned;
    logEvent(this.state, 'info', `Hero known across Eldoria as ${cleaned}.`);
    this.emit();
    return { ok: true, playerName: cleaned };
  }

  setAppearance(patch: Partial<CharacterAppearance>): void {
    const next: CharacterAppearance = { ...this.state.appearance };
    if (patch.headgear !== undefined && VALID_HEADGEAR_STYLES.has(patch.headgear)) {
      next.headgear = patch.headgear;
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
    this.state.appearance = next;
    this.emit();
  }

  triggerAggro(enemyId: string) {
    const res = triggerEnemyAggro(this.state, enemyId, this.rng);
    this.emit();
    return res;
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

  chooseDialogue(npcId: string, nodeId: string, choiceId: string) {
    const res = chooseDialogueOption(this.state, npcId, nodeId, choiceId);
    this.emit();
    return res;
  }

  getJournal() {
    return getQuestJournal(this.state);
  }
}
