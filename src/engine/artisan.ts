import { getCookingRecipeDef, getCraftingRecipeDef, getSmithingRecipeDef } from '../data/skillsData';
import { disengagePlayerCombat } from './combat';
import { findBestTool } from './equipment';
import {
  addItem,
  canExchangeItems,
  countItem,
  getItemDef,
  hasItems,
  logEvent,
  removeItem,
  removeItems
} from './items';
import { CookingRecipeDef, GameState, RngFn } from './types';
import { grantSkillXp } from './xp';

export function calculateBurnChance(recipe: CookingRecipeDef, cookingLevel: number): number {
  if (cookingLevel >= recipe.stopBurnLevel) return 0;
  if (cookingLevel < recipe.levelReq) return 1;
  const span = recipe.stopBurnLevel - recipe.levelReq;
  if (span <= 0) return 0;
  const progress = (cookingLevel - recipe.levelReq) / span;
  return Math.max(0, Math.min(1, recipe.baseBurnChance * (1 - progress)));
}

export interface CraftResult {
  ok: boolean;
  reason?: string;
  burnt?: boolean;
  outputItemId?: string;
  outputQuantity?: number;
  xpGained: number;
}

export function cookOne(
  state: GameState,
  recipeId: string,
  rng: RngFn = Math.random
): CraftResult {
  const recipe = getCookingRecipeDef(recipeId);
  if (!recipe) {
    return { ok: false, reason: `Unknown cooking recipe: ${recipeId}`, xpGained: 0 };
  }
  if (state.skills.cooking.level < recipe.levelReq) {
    const reason = `Requires Cooking level ${recipe.levelReq} for ${recipe.name}.`;
    logEvent(state, 'warning', reason);
    return { ok: false, reason, xpGained: 0 };
  }
  if (countItem(state.inventory, recipe.rawItemId) < 1) {
    const rawDef = getItemDef(recipe.rawItemId);
    const reason = `No ${rawDef?.name ?? recipe.rawItemId} left to cook.`;
    logEvent(state, 'warning', reason);
    return { ok: false, reason, xpGained: 0 };
  }

  removeItem(state.inventory, recipe.rawItemId, 1);
  const burnChance = calculateBurnChance(recipe, state.skills.cooking.level);
  const burnt = rng() < burnChance;

  if (burnt) {
    addItem(state.inventory, recipe.burntItemId, 1);
    state.stats.totalBurnt += 1;
    const rawDef = getItemDef(recipe.rawItemId);
    logEvent(state, 'warning', `You accidentally burn the ${rawDef?.name ?? recipe.rawItemId}.`);
    return {
      ok: true,
      burnt: true,
      outputItemId: recipe.burntItemId,
      outputQuantity: 1,
      xpGained: 0
    };
  }

  addItem(state.inventory, recipe.cookedItemId, 1);
  state.stats.totalCooked += 1;
  const xpResult = grantSkillXp(state.skills, 'cooking', recipe.xp);
  const cookedDef = getItemDef(recipe.cookedItemId);
  logEvent(
    state,
    'skill',
    `Cooked 1x ${cookedDef?.name ?? recipe.cookedItemId} (+${xpResult.xpAdded} cooking XP).`
  );
  if (xpResult.leveledUp) {
    logEvent(state, 'skill', `Cooking leveled up to ${xpResult.newLevel}!`);
  }
  return {
    ok: true,
    burnt: false,
    outputItemId: recipe.cookedItemId,
    outputQuantity: 1,
    xpGained: xpResult.xpAdded
  };
}

export function startCooking(state: GameState, recipeId: string): { ok: boolean; reason?: string } {
  const recipe = getCookingRecipeDef(recipeId);
  if (!recipe) {
    return { ok: false, reason: `Unknown cooking recipe: ${recipeId}` };
  }
  if (state.skills.cooking.level < recipe.levelReq) {
    const reason = `Requires Cooking level ${recipe.levelReq} for ${recipe.name}.`;
    logEvent(state, 'warning', reason);
    return { ok: false, reason };
  }
  if (countItem(state.inventory, recipe.rawItemId) < 1) {
    const rawDef = getItemDef(recipe.rawItemId);
    const reason = `You need ${rawDef?.name ?? recipe.rawItemId} to cook.`;
    logEvent(state, 'warning', reason);
    return { ok: false, reason };
  }
  disengagePlayerCombat(state);
  state.location = 'Courtyard Hearth';
  state.activeTask = {
    kind: 'cooking',
    recipeId: recipe.id,
    ticksElapsed: 0,
    ticksRequired: recipe.ticks
  };
  logEvent(state, 'skill', `Started ${recipe.name} over the hearth.`);
  return { ok: true };
}

export function stepCookingTick(state: GameState, rng: RngFn = Math.random): CraftResult & {
  attempted: boolean;
  stopped?: boolean;
} {
  if (state.activeTask.kind !== 'cooking') {
    return { ok: false, attempted: false, xpGained: 0 };
  }
  const task = state.activeTask;
  const recipe = getCookingRecipeDef(task.recipeId);
  if (!recipe) {
    state.activeTask = { kind: 'idle' };
    return { ok: false, attempted: false, stopped: true, xpGained: 0, reason: 'Invalid recipe.' };
  }
  if (countItem(state.inventory, recipe.rawItemId) < 1) {
    state.activeTask = { kind: 'idle' };
    return { ok: false, attempted: false, stopped: true, xpGained: 0, reason: 'Out of raw fish.' };
  }

  task.ticksElapsed += 1;
  if (task.ticksElapsed < task.ticksRequired) {
    return { ok: true, attempted: false, xpGained: 0 };
  }

  task.ticksElapsed = 0;
  const result = cookOne(state, recipe.id, rng);
  if (!result.ok || countItem(state.inventory, recipe.rawItemId) < 1) {
    state.activeTask = { kind: 'idle' };
    return { ...result, attempted: true, stopped: true };
  }
  return { ...result, attempted: true };
}

export function smithOne(state: GameState, recipeId: string): CraftResult {
  const recipe = getSmithingRecipeDef(recipeId);
  if (!recipe) {
    return { ok: false, reason: `Unknown smithing recipe: ${recipeId}`, xpGained: 0 };
  }
  if (state.skills.smithing.level < recipe.levelReq) {
    const reason = `Requires Smithing level ${recipe.levelReq} for ${recipe.name}.`;
    logEvent(state, 'warning', reason);
    return { ok: false, reason, xpGained: 0 };
  }
  if (!hasItems(state.inventory, recipe.ingredients)) {
    const reason = `Missing ingredients for ${recipe.name}.`;
    logEvent(state, 'warning', reason);
    return { ok: false, reason, xpGained: 0 };
  }
  const outputSpec = [{ itemId: recipe.outputItemId, quantity: recipe.outputQuantity }];
  if (!canExchangeItems(state.inventory, recipe.ingredients, outputSpec)) {
    const reason = 'Not enough inventory space for the smithed item.';
    logEvent(state, 'warning', reason);
    return { ok: false, reason, xpGained: 0 };
  }

  removeItems(state.inventory, recipe.ingredients);
  addItem(state.inventory, recipe.outputItemId, recipe.outputQuantity);
  state.stats.totalSmithed += 1;
  const xpResult = grantSkillXp(state.skills, 'smithing', recipe.xp);
  const outDef = getItemDef(recipe.outputItemId);
  const verb = recipe.kind === 'smelt' ? 'Smelted' : 'Forged';
  logEvent(
    state,
    'skill',
    `${verb} ${recipe.outputQuantity}x ${outDef?.name ?? recipe.outputItemId} (+${xpResult.xpAdded} smithing XP).`
  );
  if (xpResult.leveledUp) {
    logEvent(state, 'skill', `Smithing leveled up to ${xpResult.newLevel}!`);
  }
  return {
    ok: true,
    outputItemId: recipe.outputItemId,
    outputQuantity: recipe.outputQuantity,
    xpGained: xpResult.xpAdded
  };
}

export const smeltOne = smithOne;
export const forgeOne = smithOne;

export function startSmithing(state: GameState, recipeId: string): { ok: boolean; reason?: string } {
  const recipe = getSmithingRecipeDef(recipeId);
  if (!recipe) {
    return { ok: false, reason: `Unknown smithing recipe: ${recipeId}` };
  }
  if (state.skills.smithing.level < recipe.levelReq) {
    const reason = `Requires Smithing level ${recipe.levelReq} for ${recipe.name}.`;
    logEvent(state, 'warning', reason);
    return { ok: false, reason };
  }
  if (!hasItems(state.inventory, recipe.ingredients)) {
    const reason = `Missing ingredients for ${recipe.name}.`;
    logEvent(state, 'warning', reason);
    return { ok: false, reason };
  }
  const outputSpec = [{ itemId: recipe.outputItemId, quantity: recipe.outputQuantity }];
  if (!canExchangeItems(state.inventory, recipe.ingredients, outputSpec)) {
    const reason = 'Not enough inventory space.';
    logEvent(state, 'warning', reason);
    return { ok: false, reason };
  }

  disengagePlayerCombat(state);
  state.location = 'Oakhaven Forge';
  state.activeTask = {
    kind: 'smithing',
    recipeId: recipe.id,
    ticksElapsed: 0,
    ticksRequired: recipe.ticks
  };
  logEvent(state, 'skill', `Started ${recipe.name} at the forge.`);
  return { ok: true };
}

export function stepSmithingTick(state: GameState): CraftResult & {
  attempted: boolean;
  stopped?: boolean;
} {
  if (state.activeTask.kind !== 'smithing') {
    return { ok: false, attempted: false, xpGained: 0 };
  }
  const task = state.activeTask;
  const recipe = getSmithingRecipeDef(task.recipeId);
  if (!recipe) {
    state.activeTask = { kind: 'idle' };
    return { ok: false, attempted: false, stopped: true, xpGained: 0, reason: 'Invalid recipe.' };
  }
  if (!hasItems(state.inventory, recipe.ingredients)) {
    state.activeTask = { kind: 'idle' };
    return {
      ok: false,
      attempted: false,
      stopped: true,
      xpGained: 0,
      reason: 'Missing ingredients.'
    };
  }

  task.ticksElapsed += 1;
  if (task.ticksElapsed < task.ticksRequired) {
    return { ok: true, attempted: false, xpGained: 0 };
  }

  task.ticksElapsed = 0;
  const result = smithOne(state, recipe.id);
  const canContinue =
    result.ok &&
    hasItems(state.inventory, recipe.ingredients) &&
    canExchangeItems(state.inventory, recipe.ingredients, [
      { itemId: recipe.outputItemId, quantity: recipe.outputQuantity }
    ]);
  if (!canContinue) {
    state.activeTask = { kind: 'idle' };
    return { ...result, attempted: true, stopped: true };
  }
  return { ...result, attempted: true };
}

export function craftOne(state: GameState, recipeId: string): CraftResult {
  const recipe = getCraftingRecipeDef(recipeId);
  if (!recipe) {
    return { ok: false, reason: `Unknown crafting recipe: ${recipeId}`, xpGained: 0 };
  }
  if (state.skills.crafting.level < recipe.levelReq) {
    const reason = `Requires Crafting level ${recipe.levelReq} for ${recipe.name}.`;
    logEvent(state, 'warning', reason);
    return { ok: false, reason, xpGained: 0 };
  }
  if (recipe.requiredTool && !findBestTool(state, recipe.requiredTool)) {
    const toolLabel = recipe.requiredTool.replace('_', ' ');
    const reason = `You need a ${toolLabel} to craft ${recipe.name}.`;
    logEvent(state, 'warning', reason);
    return { ok: false, reason, xpGained: 0 };
  }
  if (!hasItems(state.inventory, recipe.ingredients)) {
    const reason = `Missing ingredients for ${recipe.name}.`;
    logEvent(state, 'warning', reason);
    return { ok: false, reason, xpGained: 0 };
  }
  const outputSpec = [{ itemId: recipe.outputItemId, quantity: recipe.outputQuantity }];
  if (!canExchangeItems(state.inventory, recipe.ingredients, outputSpec)) {
    const reason = 'Not enough inventory space for the crafted item.';
    logEvent(state, 'warning', reason);
    return { ok: false, reason, xpGained: 0 };
  }

  removeItems(state.inventory, recipe.ingredients);
  addItem(state.inventory, recipe.outputItemId, recipe.outputQuantity);
  state.stats.totalCrafted += 1;
  const xpResult = grantSkillXp(state.skills, 'crafting', recipe.xp);
  const outDef = getItemDef(recipe.outputItemId);
  logEvent(
    state,
    'skill',
    `Crafted ${recipe.outputQuantity}x ${outDef?.name ?? recipe.outputItemId} (+${xpResult.xpAdded} crafting XP).`
  );
  if (xpResult.leveledUp) {
    logEvent(state, 'skill', `Crafting leveled up to ${xpResult.newLevel}!`);
  }
  return {
    ok: true,
    outputItemId: recipe.outputItemId,
    outputQuantity: recipe.outputQuantity,
    xpGained: xpResult.xpAdded
  };
}

export function startCrafting(state: GameState, recipeId: string): { ok: boolean; reason?: string } {
  const recipe = getCraftingRecipeDef(recipeId);
  if (!recipe) {
    return { ok: false, reason: `Unknown crafting recipe: ${recipeId}` };
  }
  if (state.skills.crafting.level < recipe.levelReq) {
    const reason = `Requires Crafting level ${recipe.levelReq} for ${recipe.name}.`;
    logEvent(state, 'warning', reason);
    return { ok: false, reason };
  }
  if (recipe.requiredTool && !findBestTool(state, recipe.requiredTool)) {
    const toolLabel = recipe.requiredTool.replace('_', ' ');
    const reason = `You need a ${toolLabel} to craft ${recipe.name}.`;
    logEvent(state, 'warning', reason);
    return { ok: false, reason };
  }
  if (!hasItems(state.inventory, recipe.ingredients)) {
    const reason = `Missing ingredients for ${recipe.name}.`;
    logEvent(state, 'warning', reason);
    return { ok: false, reason };
  }
  const outputSpec = [{ itemId: recipe.outputItemId, quantity: recipe.outputQuantity }];
  if (!canExchangeItems(state.inventory, recipe.ingredients, outputSpec)) {
    const reason = 'Not enough inventory space.';
    logEvent(state, 'warning', reason);
    return { ok: false, reason };
  }

  disengagePlayerCombat(state);
  state.location = 'Oakhaven Workbench';
  state.activeTask = {
    kind: 'crafting',
    recipeId: recipe.id,
    ticksElapsed: 0,
    ticksRequired: recipe.ticks
  };
  logEvent(state, 'skill', `Started crafting ${recipe.name}.`);
  return { ok: true };
}

export function stepCraftingTick(state: GameState): CraftResult & {
  attempted: boolean;
  stopped?: boolean;
} {
  if (state.activeTask.kind !== 'crafting') {
    return { ok: false, attempted: false, xpGained: 0 };
  }
  const task = state.activeTask;
  const recipe = getCraftingRecipeDef(task.recipeId);
  if (!recipe) {
    state.activeTask = { kind: 'idle' };
    return { ok: false, attempted: false, stopped: true, xpGained: 0, reason: 'Invalid recipe.' };
  }
  if (recipe.requiredTool && !findBestTool(state, recipe.requiredTool)) {
    state.activeTask = { kind: 'idle' };
    const reason = `Missing required ${recipe.requiredTool.replace('_', ' ')}.`;
    logEvent(state, 'warning', reason);
    return { ok: false, attempted: false, stopped: true, xpGained: 0, reason };
  }
  if (!hasItems(state.inventory, recipe.ingredients)) {
    state.activeTask = { kind: 'idle' };
    return {
      ok: false,
      attempted: false,
      stopped: true,
      xpGained: 0,
      reason: 'Missing ingredients.'
    };
  }

  task.ticksElapsed += 1;
  if (task.ticksElapsed < task.ticksRequired) {
    return { ok: true, attempted: false, xpGained: 0 };
  }

  task.ticksElapsed = 0;
  const result = craftOne(state, recipe.id);
  const canContinue =
    result.ok &&
    hasItems(state.inventory, recipe.ingredients) &&
    canExchangeItems(state.inventory, recipe.ingredients, [
      { itemId: recipe.outputItemId, quantity: recipe.outputQuantity }
    ]);
  if (!canContinue) {
    state.activeTask = { kind: 'idle' };
    return { ...result, attempted: true, stopped: true };
  }
  return { ...result, attempted: true };
}
