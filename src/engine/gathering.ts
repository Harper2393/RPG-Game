import { getGatheringNodeDef } from '../data/skillsData';
import { disengagePlayerCombat } from './combat';
import { findBestTool, findLockedToolHint } from './equipment';
import { addItem, getFreeSlots, getItemDef, logEvent } from './items';
import { GatheringNodeDef, GameState, RngFn } from './types';
import { grantSkillXp } from './xp';

export function computeGatheringTicks(node: GatheringNodeDef, toolTier: number): number {
  const reduction = toolTier >= 4 ? 2 : toolTier >= 2 ? 1 : 0;
  return Math.max(2, node.baseTicks - reduction);
}

export function computeGatheringSuccessChance(
  node: GatheringNodeDef,
  skillLevel: number,
  toolTier: number
): number {
  const levelBonus = Math.max(0, skillLevel - node.levelReq) * 0.008;
  const toolBonus = toolTier >= 4 ? 0.15 : toolTier >= 3 ? 0.08 : toolTier >= 2 ? 0.04 : 0;
  return Math.max(0.15, Math.min(0.95, node.successChanceBase + levelBonus + toolBonus));
}

export interface ActionResult {
  ok: boolean;
  reason?: string;
}

export function startGathering(state: GameState, nodeId: string): ActionResult {
  const node = getGatheringNodeDef(nodeId);
  if (!node) {
    return { ok: false, reason: `Unknown gathering node: ${nodeId}` };
  }
  const skill = state.skills[node.skill];
  if (skill.level < node.levelReq) {
    const label = node.skill.charAt(0).toUpperCase() + node.skill.slice(1);
    const reason = `Requires ${label} level ${node.levelReq} for ${node.name}.`;
    logEvent(state, 'warning', reason);
    return { ok: false, reason };
  }
  const tool = findBestTool(state, node.requiredTool);
  if (!tool) {
    const locked = findLockedToolHint(state, node.requiredTool);
    if (locked) {
      const skillLabel = locked.skill.charAt(0).toUpperCase() + locked.skill.slice(1);
      const reason = `Requires ${skillLabel} level ${locked.levelReq} to use ${locked.name}.`;
      logEvent(state, 'warning', reason);
      return { ok: false, reason };
    }
    const toolLabel = node.requiredTool.replace('_', ' ');
    const reason = `You need a ${toolLabel} to gather from ${node.name}.`;
    logEvent(state, 'warning', reason);
    return { ok: false, reason };
  }
  if (getFreeSlots(state.inventory) === 0) {
    const reason = 'Your inventory is full.';
    logEvent(state, 'warning', reason);
    return { ok: false, reason };
  }

  disengagePlayerCombat(state);
  state.location = node.location;
  const ticksRequired = computeGatheringTicks(node, tool.tier);
  state.activeTask = {
    kind: 'gathering',
    nodeId: node.id,
    ticksElapsed: 0,
    ticksRequired
  };
  logEvent(state, 'skill', `Started gathering at ${node.name}.`);
  return { ok: true };
}

export interface GatherTickOutcome {
  attempted: boolean;
  gathered: boolean;
  itemId?: string;
  xpGained: number;
  stopped?: boolean;
  reason?: string;
}

export function stepGatheringTick(state: GameState, rng: RngFn = Math.random): GatherTickOutcome {
  if (state.activeTask.kind !== 'gathering') {
    return { attempted: false, gathered: false, xpGained: 0 };
  }
  const task = state.activeTask;
  const node = getGatheringNodeDef(task.nodeId);
  if (!node) {
    state.activeTask = { kind: 'idle' };
    return { attempted: false, gathered: false, xpGained: 0, stopped: true, reason: 'Invalid node.' };
  }

  const tool = findBestTool(state, node.requiredTool);
  if (!tool) {
    state.activeTask = { kind: 'idle' };
    const reason = `Missing required ${node.requiredTool.replace('_', ' ')}.`;
    logEvent(state, 'warning', reason);
    return { attempted: false, gathered: false, xpGained: 0, stopped: true, reason };
  }

  if (getFreeSlots(state.inventory) === 0) {
    state.activeTask = { kind: 'idle' };
    const reason = 'Inventory is full. Stopped gathering.';
    logEvent(state, 'warning', reason);
    return { attempted: false, gathered: false, xpGained: 0, stopped: true, reason };
  }

  task.ticksElapsed += 1;
  if (task.ticksElapsed < task.ticksRequired) {
    return { attempted: false, gathered: false, xpGained: 0 };
  }

  task.ticksElapsed = 0;
  task.ticksRequired = computeGatheringTicks(node, tool.tier);

  const chance = computeGatheringSuccessChance(node, state.skills[node.skill].level, tool.tier);
  if (rng() < chance) {
    const added = addItem(state.inventory, node.itemId, 1);
    if (!added.ok) {
      state.activeTask = { kind: 'idle' };
      logEvent(state, 'warning', 'Inventory is full. Stopped gathering.');
      return {
        attempted: true,
        gathered: false,
        xpGained: 0,
        stopped: true,
        reason: 'Inventory is full.'
      };
    }
    const xpResult = grantSkillXp(state.skills, node.skill, node.xp);
    state.stats.totalGathered += 1;
    const itemDef = getItemDef(node.itemId);
    logEvent(
      state,
      'skill',
      `Gathered 1x ${itemDef?.name ?? node.itemId} (+${xpResult.xpAdded} ${node.skill} XP).`
    );
    if (xpResult.leveledUp) {
      logEvent(state, 'skill', `${node.skill} leveled up to ${xpResult.newLevel}!`);
    }
    if (getFreeSlots(state.inventory) === 0) {
      state.activeTask = { kind: 'idle' };
      logEvent(state, 'warning', 'Inventory is now full. Stopped gathering.');
      return {
        attempted: true,
        gathered: true,
        itemId: node.itemId,
        xpGained: xpResult.xpAdded,
        stopped: true,
        reason: 'Inventory is full.'
      };
    }
    return { attempted: true, gathered: true, itemId: node.itemId, xpGained: xpResult.xpAdded };
  }

  return { attempted: true, gathered: false, xpGained: 0 };
}
