import { NPCS_DATA, QUESTS_DATA, getNpcDef, getQuestDef } from '../data/questsData';
import { addItem, canFitItems, countItem, getItemDef, hasItems, logEvent, removeItems } from './items';
import {
  DialogueChoiceDef,
  DialogueCondition,
  DialogueNodeDef,
  GameState,
  NpcDef,
  QuestDef,
  QuestProgressState,
  QuestStatus,
  SkillId
} from './types';
import { grantSkillXp } from './xp';

export function getNpcList(): readonly NpcDef[] {
  return NPCS_DATA;
}

export function getQuestList(): readonly QuestDef[] {
  return QUESTS_DATA;
}

export function ensureQuestProgress(state: GameState, questId: string): QuestProgressState {
  if (!state.quests[questId]) {
    state.quests[questId] = {
      status: 'not_started',
      stepIndex: 0,
      stepKillBaseline: {},
      rewardClaimed: false
    };
  }
  return state.quests[questId];
}

function recordKillBaseline(state: GameState, quest: QuestDef, stepIndex: number): void {
  const progress = ensureQuestProgress(state, quest.id);
  const step = quest.steps[stepIndex];
  if (!step) return;
  for (const obj of step.objectives) {
    if (obj.kind === 'kill') {
      progress.stepKillBaseline[obj.enemyId] = state.killCounts[obj.enemyId] ?? 0;
    }
  }
}

export function getStepKills(
  state: GameState,
  questId: string,
  enemyId: string
): number {
  const progress = state.quests[questId];
  const current = state.killCounts[enemyId] ?? 0;
  const baseline = progress?.stepKillBaseline[enemyId] ?? 0;
  return Math.max(0, current - baseline);
}

export function startQuest(state: GameState, questId: string): { ok: boolean; reason?: string } {
  const quest = getQuestDef(questId);
  if (!quest) return { ok: false, reason: `Unknown quest: ${questId}` };
  const progress = ensureQuestProgress(state, questId);
  if (progress.status !== 'not_started') {
    return { ok: false, reason: 'Quest already started or completed.' };
  }
  progress.status = 'in_progress';
  // Accepting from the giver satisfies step 0 if it is a talk objective to that giver.
  const firstStep = quest.steps[0];
  const autoAdvance =
    firstStep &&
    firstStep.objectives.length === 1 &&
    firstStep.objectives[0].kind === 'talk' &&
    firstStep.objectives[0].npcId === quest.giverNpcId &&
    quest.steps.length > 1;
  progress.stepIndex = autoAdvance ? 1 : 0;
  progress.stepKillBaseline = {};
  recordKillBaseline(state, quest, progress.stepIndex);
  logEvent(state, 'quest', `Started quest: ${quest.title}.`);
  return { ok: true };
}

export function advanceQuestStep(state: GameState, questId: string): { ok: boolean; reason?: string } {
  const quest = getQuestDef(questId);
  if (!quest) return { ok: false, reason: `Unknown quest: ${questId}` };
  const progress = ensureQuestProgress(state, questId);
  if (progress.status !== 'in_progress') {
    return { ok: false, reason: 'Quest is not in progress.' };
  }
  if (progress.stepIndex + 1 >= quest.steps.length) {
    return completeQuest(state, questId);
  }
  progress.stepIndex += 1;
  progress.stepKillBaseline = {};
  recordKillBaseline(state, quest, progress.stepIndex);
  const nextStep = quest.steps[progress.stepIndex];
  logEvent(state, 'quest', `Quest updated (${quest.title}): ${nextStep.title}.`);
  return { ok: true };
}

/**
 * Idempotently marks a quest completed and pays out coins, skill XP, and reward items once.
 */
export function completeQuest(state: GameState, questId: string): { ok: boolean; reason?: string } {
  const quest = getQuestDef(questId);
  if (!quest) return { ok: false, reason: `Unknown quest: ${questId}` };
  const progress = ensureQuestProgress(state, questId);
  if (progress.status === 'completed' || progress.rewardClaimed) {
    return { ok: false, reason: 'Quest already completed and rewarded.' };
  }

  const reward = progress.branch
    ? (quest.branchRewards?.[progress.branch] ?? quest.rewards)
    : quest.rewards;
  const rewardEntries = [
    ...(reward.coins > 0 ? [{ itemId: 'coins', quantity: reward.coins }] : []),
    ...reward.items
  ];
  if (rewardEntries.length > 0 && !canFitItems(state.inventory, rewardEntries)) {
    const reason = 'Free inventory space to receive quest rewards.';
    logEvent(state, 'warning', reason);
    return { ok: false, reason };
  }

  progress.status = 'completed';
  progress.stepIndex = quest.steps.length - 1;
  progress.rewardClaimed = true;

  if (reward.coins > 0) {
    addItem(state.inventory, 'coins', reward.coins);
  }
  for (const [skillKey, xp] of Object.entries(reward.xp)) {
    if (xp && xp > 0) {
      const xpRes = grantSkillXp(state.skills, skillKey as SkillId, xp);
      if (xpRes.leveledUp) {
        logEvent(state, 'skill', `${skillKey} leveled up to ${xpRes.newLevel}!`);
      }
    }
  }
  for (const item of reward.items) {
    addItem(state.inventory, item.itemId, item.quantity);
  }

  const branchNote = progress.branch ? ` (${progress.branch} path)` : '';
  logEvent(
    state,
    'quest',
    `Completed quest: ${quest.title}${branchNote}! Received ${reward.coins} Gold.`
  );
  return { ok: true };
}

export function refreshQuestAutoSteps(state: GameState): void {
  for (const quest of QUESTS_DATA) {
    const progress = state.quests[quest.id];
    if (!progress || progress.status !== 'in_progress') continue;
    const step = quest.steps[progress.stepIndex];
    if (!step || step.completeOnNpcId) continue;
    const allMet = step.objectives.every((obj) => {
      if (obj.kind === 'kill') {
        return getStepKills(state, quest.id, obj.enemyId) >= obj.count;
      }
      if (obj.kind === 'skill') {
        return state.skills[obj.skill].level >= obj.level;
      }
      return false;
    });
    if (allMet) {
      advanceQuestStep(state, quest.id);
    }
  }
}

export function matchesDialogueCondition(
  state: GameState,
  condition?: DialogueCondition
): boolean {
  if (!condition) return true;
  const progress = ensureQuestProgress(state, condition.questId);
  if (progress.status !== condition.status) return false;
  if (condition.stepIndex !== undefined && progress.stepIndex !== condition.stepIndex) {
    return false;
  }
  if (condition.requiresBranch !== undefined && progress.branch !== condition.requiresBranch) {
    return false;
  }
  if (condition.requiresSkill) {
    const skillState = state.skills[condition.requiresSkill.skill];
    if (!skillState || skillState.level < condition.requiresSkill.level) return false;
  }
  if (condition.requiresItems && !hasItems(state.inventory, condition.requiresItems)) {
    return false;
  }
  if (condition.requiresKills) {
    const kills = getStepKills(state, condition.questId, condition.requiresKills.enemyId);
    if (kills < condition.requiresKills.count) return false;
  }
  return true;
}

export interface DialogueView {
  npcId: string;
  node: DialogueNodeDef;
  choices: readonly DialogueChoiceDef[];
}

export function getDialogueView(
  state: GameState,
  npcId: string,
  nodeId?: string
): DialogueView | null {
  const npc = getNpcDef(npcId);
  if (!npc) return null;
  const targetNodeId = nodeId ?? npc.initialNodeId;
  const node = npc.nodes[targetNodeId];
  if (!node) return null;
  const choices = node.choices.filter((c) => matchesDialogueCondition(state, c.condition));
  return { npcId: npc.id, node, choices };
}

export interface DialogueChoiceResult {
  ok: boolean;
  reason?: string;
  closed: boolean;
  nextView: DialogueView | null;
}

export function chooseDialogueOption(
  state: GameState,
  npcId: string,
  nodeId: string,
  choiceId: string
): DialogueChoiceResult {
  const npc = getNpcDef(npcId);
  if (!npc) {
    return { ok: false, reason: 'Unknown NPC.', closed: true, nextView: null };
  }
  const node = npc.nodes[nodeId];
  if (!node) {
    return { ok: false, reason: 'Unknown dialogue node.', closed: true, nextView: null };
  }
  const choice = node.choices.find((c) => c.id === choiceId);
  if (!choice) {
    return { ok: false, reason: 'Invalid dialogue choice.', closed: false, nextView: null };
  }
  if (!matchesDialogueCondition(state, choice.condition)) {
    return {
      ok: false,
      reason: 'Requirements for this choice are not met.',
      closed: false,
      nextView: getDialogueView(state, npcId, nodeId)
    };
  }

  const effect = choice.effect;
  if (effect) {
    if (effect.deliverItems && effect.deliverItems.length > 0) {
      if (!hasItems(state.inventory, effect.deliverItems)) {
        return {
          ok: false,
          reason: 'Missing required items for delivery.',
          closed: false,
          nextView: getDialogueView(state, npcId, nodeId)
        };
      }
      // Validate reward room before atomically consuming quest turn-in items
      if (effect.completeQuestId) {
        const quest = getQuestDef(effect.completeQuestId);
        const progress = ensureQuestProgress(state, effect.completeQuestId);
        if (progress.status === 'completed' || progress.rewardClaimed) {
          return {
            ok: false,
            reason: 'Quest already completed.',
            closed: false,
            nextView: getDialogueView(state, npcId, nodeId)
          };
        }
        if (quest) {
          const activeBranch =
            effect.setQuestBranch?.questId === quest.id
              ? effect.setQuestBranch.branch
              : progress.branch;
          const reward = activeBranch
            ? (quest.branchRewards?.[activeBranch] ?? quest.rewards)
            : quest.rewards;
          const rewardEntries = [
            ...(reward.coins > 0 ? [{ itemId: 'coins', quantity: reward.coins }] : []),
            ...reward.items
          ];
          if (rewardEntries.length > 0) {
            const tempInv = state.inventory.map((s) => (s ? { ...s } : null));
            removeItems(tempInv, effect.deliverItems);
            if (!canFitItems(tempInv, rewardEntries)) {
              const reason = 'Free inventory space before turning in this quest.';
              logEvent(state, 'warning', reason);
              return {
                ok: false,
                reason,
                closed: false,
                nextView: getDialogueView(state, npcId, nodeId)
              };
            }
          }
        }
      }
      removeItems(state.inventory, effect.deliverItems);
    }

    if (effect.setQuestBranch) {
      const progress = ensureQuestProgress(state, effect.setQuestBranch.questId);
      progress.branch = effect.setQuestBranch.branch;
      logEvent(
        state,
        'quest',
        `Quest path chosen: ${effect.setQuestBranch.branch}.`
      );
    }
    if (effect.startQuestId) {
      startQuest(state, effect.startQuestId);
    }
    if (effect.advanceQuestId) {
      advanceQuestStep(state, effect.advanceQuestId);
    }
    if (effect.completeQuestId) {
      completeQuest(state, effect.completeQuestId);
    }
  }

  if (choice.close || !choice.nextNodeId) {
    return { ok: true, closed: true, nextView: null };
  }
  return {
    ok: true,
    closed: false,
    nextView: getDialogueView(state, npcId, choice.nextNodeId)
  };
}

export interface JournalObjectiveEntry {
  label: string;
  current: number;
  target: number;
  completed: boolean;
}

export interface JournalStepEntry {
  stepIndex: number;
  title: string;
  description: string;
  state: 'completed' | 'active' | 'pending';
  objectives: JournalObjectiveEntry[];
}

export interface QuestJournalEntry {
  id: string;
  title: string;
  summary: string;
  giverName: string;
  status: QuestStatus;
  branch?: string;
  currentStepIndex: number;
  steps: JournalStepEntry[];
  rewardsSummary: string;
}

export function getQuestJournal(state: GameState): QuestJournalEntry[] {
  return QUESTS_DATA.map((quest) => {
    const progress = ensureQuestProgress(state, quest.id);
    const giver = getNpcDef(quest.giverNpcId);
    const steps: JournalStepEntry[] = quest.steps.map((step) => {
      const stepState: 'completed' | 'active' | 'pending' =
        progress.status === 'completed'
          ? 'completed'
          : progress.status === 'not_started'
            ? 'pending'
            : step.stepIndex < progress.stepIndex
              ? 'completed'
              : step.stepIndex === progress.stepIndex
                ? 'active'
                : 'pending';

      const objectives: JournalObjectiveEntry[] = step.objectives.map((obj) => {
        if (obj.kind === 'talk') {
          const done = stepState === 'completed';
          return { label: obj.label, current: done ? 1 : 0, target: 1, completed: done };
        }
        if (obj.kind === 'items') {
          const parts = obj.items.map((req) => ({
            have: countItem(state.inventory, req.itemId),
            need: req.quantity,
            name: getItemDef(req.itemId)?.name ?? req.itemId
          }));
          const done =
            stepState === 'completed' || parts.every((p) => p.have >= p.need);
          const totalHave = parts.reduce((acc, p) => acc + Math.min(p.have, p.need), 0);
          const totalNeed = parts.reduce((acc, p) => acc + p.need, 0);
          return {
            label: obj.label,
            current: stepState === 'completed' ? totalNeed : totalHave,
            target: totalNeed,
            completed: done
          };
        }
        if (obj.kind === 'kill') {
          const kills =
            stepState === 'completed'
              ? obj.count
              : Math.min(obj.count, getStepKills(state, quest.id, obj.enemyId));
          return {
            label: obj.label,
            current: kills,
            target: obj.count,
            completed: kills >= obj.count
          };
        }
        const level = state.skills[obj.skill].level;
        return {
          label: obj.label,
          current: Math.min(obj.level, level),
          target: obj.level,
          completed: level >= obj.level
        };
      });

      return {
        stepIndex: step.stepIndex,
        title: step.title,
        description: step.description,
        state: stepState,
        objectives
      };
    });

    const activeReward = progress.branch
      ? (quest.branchRewards?.[progress.branch] ?? quest.rewards)
      : quest.rewards;
    const xpParts = Object.entries(activeReward.xp).map(
      ([skill, amount]) => `+${amount} ${skill.charAt(0).toUpperCase() + skill.slice(1)} XP`
    );
    const itemParts = activeReward.items.map(
      (i) => `${i.quantity}x ${getItemDef(i.itemId)?.name ?? i.itemId}`
    );
    const rewardChunks = [`${activeReward.coins} Gold`, ...xpParts, ...itemParts];

    return {
      id: quest.id,
      title: quest.title,
      summary: quest.summary,
      giverName: giver?.name ?? quest.giverNpcId,
      status: progress.status,
      branch: progress.branch,
      currentStepIndex: progress.stepIndex,
      steps,
      rewardsSummary: rewardChunks.join(', ')
    };
  });
}

export interface QuestStartHint {
  questId: string;
  questTitle: string;
  giverName: string;
  giverTitle: string;
  giverLocation: string;
  /** Brief spoiler-free hook used when the quest has not been started yet. */
  hook: string;
  /** "Speak to <NPC> in <location> to start this quest." */
  startSentence: string;
}

/**
 * Builds the OSRS-style "how to start" copy for a quest from its definition and
 * its giver's dialogue data. The giver is quest.giverNpcId, which is the NPC
 * who hands out the quest; their NPC location is the exact place to go.
 *
 * Because this is derived from the quest/NPC definitions, every quest (and any
 * quest added later) gets the same prompt automatically as long as it names a
 * valid giver NPC. Returns null when the giver cannot be resolved so callers can
 * fall back to generic copy instead of naming the wrong NPC.
 */
export function getQuestStartHint(quest: QuestDef): QuestStartHint | null {
  const npc = getNpcDef(quest.giverNpcId);
  if (!npc) return null;
  const location = npc.location.trim();
  const where = location ? ` in ${location}` : '';
  return {
    questId: quest.id,
    questTitle: quest.title,
    giverName: npc.name,
    giverTitle: npc.title,
    giverLocation: location,
    hook: quest.summary.trim(),
    startSentence: `Speak to ${npc.name}${where} to start this quest.`
  };
}

export function getQuestStartHintById(questId: string): QuestStartHint | null {
  const quest = getQuestDef(questId);
  return quest ? getQuestStartHint(quest) : null;
}
