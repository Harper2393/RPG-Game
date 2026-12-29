// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { NPCS_DATA, QUESTS_DATA, getNpcDef, getQuestDef } from '../src/data/questsData';
import { getQuestStartHint } from '../src/engine/quests';
import type { NpcDef, QuestDef } from '../src/engine/types';
import { GameEngine } from '../src/engine/game';
import { createMemoryStorage } from '../src/engine/persistence';
import { HudController } from '../src/ui/HudController';

const cleanup: Array<() => void> = [];

function mountHud(): { root: HTMLElement; engine: GameEngine; hud: HudController } {
  const root = document.createElement('div');
  document.body.appendChild(root);
  const engine = new GameEngine();
  engine.state.characterCreated = true;
  const hud = new HudController({ root, engine, storage: createMemoryStorage() });
  cleanup.push(() => {
    hud.dispose();
    root.remove();
  });
  return { root, engine, hud };
}

function openQuestLog(root: HTMLElement, questId: string): HTMLElement {
  (root.querySelector('button[data-tab="quests"]') as HTMLButtonElement).click();
  const card = root.querySelector(`.quest-card[data-quest="${questId}"]`) as HTMLButtonElement;
  expect(card, `missing quest card for ${questId}`).not.toBeNull();
  card.click();
  const modal = root.querySelector('[data-role="quest-log-modal"]') as HTMLElement;
  expect(modal, `missing Adventurer's Log for ${questId}`).not.toBeNull();
  return modal;
}

afterEach(() => {
  while (cleanup.length > 0) cleanup.pop()!();
});

describe('Not Started quest starting prompts', () => {
  it('resolves a giver NPC and exact location for every quest definition', () => {
    expect(QUESTS_DATA.length).toBeGreaterThan(0);
    for (const quest of QUESTS_DATA) {
      const hint = getQuestStartHint(quest);
      expect(hint, `quest "${quest.id}" has no resolvable giver NPC`).not.toBeNull();
      const npc = getNpcDef(quest.giverNpcId)!;
      expect(hint!.giverName).toBe(npc.name);
      expect(hint!.giverLocation).toBe(npc.location);
      expect(hint!.startSentence).toBe(
        `Speak to ${npc.name} in ${npc.location} to start this quest.`
      );
      expect(hint!.hook).toBe(quest.summary.trim());
      expect(hint!.hook.length).toBeGreaterThan(0);
    }
  });

  it('shows the starting prompt and hook in the Adventurer\'s Log for every Not Started quest', () => {
    for (const quest of QUESTS_DATA) {
      const { root, hud } = mountHud();
      const modal = openQuestLog(root, quest.id);
      const hint = getQuestStartHint(quest)!;

      expect(modal.querySelector('[data-role="quest-start-prompt"]'), `missing start prompt for ${quest.id}`).not.toBeNull();
      expect(modal.textContent).toContain(hint.startSentence);
      expect(modal.textContent).toContain(hint.hook);
      expect(modal.querySelector('.quest-log-status')?.className).toContain('not_started');
      expect(modal.textContent).not.toContain('No journal notes uncovered yet.');
      hud.dispose();
      root.remove();
    }
  });

  it('keeps journal notes without checklist spoilers once a quest is In Progress', () => {
    for (const quest of QUESTS_DATA) {
      const def = getQuestDef(quest.id)!;
      const stepIndexes = def.steps.length > 1 ? [0, Math.floor(def.steps.length / 2)] : [0];
      for (const stepIndex of stepIndexes) {
        const { root, engine, hud } = mountHud();
        engine.state.quests[quest.id] = {
          status: 'in_progress',
          stepIndex,
          stepKillBaseline: {},
          rewardClaimed: false
        };
        const modal = openQuestLog(root, quest.id);

        expect(modal.querySelector('[data-role="quest-start-prompt"]'), `start prompt leaked for ${quest.id}`).toBeNull();
        expect(modal.textContent).not.toContain('to start this quest.');

        // The active step's journal note is still shown (existing OSRS-style notes).
        expect(modal.textContent).toContain(def.steps[stepIndex].title);
        expect(modal.textContent).toContain(def.steps[stepIndex].description);

        // Completed steps remain in the journal, but future steps, their
        // descriptions, and objective checklist entries stay hidden.
        for (const step of def.steps.slice(0, stepIndex)) {
          expect(modal.textContent).toContain(step.title);
        }
        for (const step of def.steps.slice(stepIndex + 1)) {
          expect(modal.textContent).not.toContain(step.title);
          expect(modal.textContent).not.toContain(step.description);
          for (const objective of step.objectives) {
            expect(modal.textContent).not.toContain(objective.label);
          }
        }
        hud.dispose();
        root.remove();
      }
    }
  });

  it('keeps journal notes once a quest is Completed', () => {
    for (const quest of QUESTS_DATA) {
      const { root, engine, hud } = mountHud();
      const def = getQuestDef(quest.id)!;
      engine.state.quests[quest.id] = {
        status: 'completed',
        stepIndex: def.steps.length - 1,
        stepKillBaseline: {},
        rewardClaimed: true
      };
      const modal = openQuestLog(root, quest.id);

      expect(modal.querySelector('[data-role="quest-start-prompt"]'), `start prompt leaked for ${quest.id}`).toBeNull();
      expect(modal.textContent).not.toContain('to start this quest.');
      for (const step of def.steps) {
        expect(modal.textContent).toContain(step.title);
        expect(modal.textContent).toContain(step.description);
      }
      hud.dispose();
      root.remove();
    }
  });

  it('swaps the start prompt for journal notes when a Not Started quest begins', () => {
    const { root, engine } = mountHud();
    const modal = openQuestLog(root, 'hearth_of_oakhaven');
    expect(modal.textContent).toContain('Speak to Elara in Courtyard Hearth to start this quest.');

    const offer = engine.chooseDialogue('elara', 'elara_root', 'start_hearth');
    expect(offer.ok).toBe(true);
    const accepted = engine.chooseDialogue(
      'elara',
      offer.nextView!.node.id,
      'accept_hearth'
    );
    expect(accepted.ok).toBe(true);
    expect(engine.state.quests.hearth_of_oakhaven.status).toBe('in_progress');

    // The open log refreshes on the engine update and no longer shows the start prompt.
    const updated = root.querySelector('[data-role="quest-log-modal"]') as HTMLElement;
    expect(updated.querySelector('[data-role="quest-start-prompt"]')).toBeNull();
    expect(updated.textContent).toContain('Kindling and Catch');
  });
});

describe('Quests and NPCs added to the definitions later', () => {
  it('picks up a future quest and its NPC automatically', () => {
    const npc: NpcDef = {
      id: 'test_future_wayfinder',
      name: 'Meridian',
      title: 'Wayfinder',
      location: 'The Shattered Steps',
      description: 'Synthetic NPC used to prove future definitions are supported.',
      initialNodeId: 'test_future_root',
      nodes: {
        test_future_root: {
          id: 'test_future_root',
          speaker: 'Meridian',
          text: 'The road ahead is uncertain. Speak plainly and I may help.',
          choices: [
            {
              id: 'test_future_start',
              label: 'What is the Future Quest?',
              nextNodeId: 'test_future_offer',
              effect: { startQuestId: 'test_future_quest' }
            }
          ]
        },
        test_future_offer: {
          id: 'test_future_offer',
          speaker: 'Meridian',
          text: 'Then walk the shattered steps and learn what waits.',
          choices: [{ id: 'test_future_accept', label: 'I will help.', close: true }]
        }
      }
    };
    const quest: QuestDef = {
      id: 'test_future_quest',
      title: 'The Future Quest',
      summary: 'A synthetic hook proving future quest definitions are picked up automatically.',
      giverNpcId: 'test_future_wayfinder',
      steps: [
        {
          stepIndex: 0,
          title: 'Ask Meridian the Way',
          description: 'Ask Meridian about the sealed road.',
          objectives: [
            { kind: 'talk', npcId: 'test_future_wayfinder', label: 'Speak with Meridian' }
          ],
          completeOnNpcId: 'test_future_wayfinder'
        }
      ],
      rewards: { coins: 100, xp: {}, items: [] }
    };

    const npcList = NPCS_DATA as NpcDef[];
    const questList = QUESTS_DATA as QuestDef[];
    npcList.push(npc);
    questList.push(quest);
    try {
      const { root, engine, hud } = mountHud();
      const modal = openQuestLog(root, 'test_future_quest');
      expect(modal.textContent).toContain(
        'Speak to Meridian in The Shattered Steps to start this quest.'
      );
      expect(modal.textContent).toContain(quest.summary);

      // Starting it through the engine flips the open log to journal notes.
      const offer = engine.chooseDialogue('test_future_wayfinder', 'test_future_root', 'test_future_start');
      expect(offer.ok).toBe(true);
      const accepted = engine.chooseDialogue(
        'test_future_wayfinder',
        offer.nextView!.node.id,
        'test_future_accept'
      );
      expect(accepted.ok).toBe(true);
      expect(engine.state.quests.test_future_quest.status).toBe('in_progress');

      const updated = root.querySelector('[data-role="quest-log-modal"]') as HTMLElement;
      expect(updated.querySelector('[data-role="quest-start-prompt"]')).toBeNull();
      expect(updated.textContent).toContain(quest.steps[0].title);
      expect(updated.textContent).toContain(quest.steps[0].description);

      hud.dispose();
      root.remove();
    } finally {
      const npcIndex = npcList.indexOf(npc);
      if (npcIndex >= 0) npcList.splice(npcIndex, 1);
      const questIndex = questList.indexOf(quest);
      if (questIndex >= 0) questList.splice(questIndex, 1);
    }
  });
});