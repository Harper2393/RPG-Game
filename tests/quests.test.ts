import { describe, expect, it } from 'vitest';
import { addItem, countItem } from '../src/engine/items';
import { getQuestDef } from '../src/data/questsData';
import {
  chooseDialogueOption,
  completeQuest,
  getDialogueView,
  getQuestJournal,
  refreshQuestAutoSteps
} from '../src/engine/quests';
import { createInitialGameState } from '../src/engine/state';

describe('Multi-Step Quest System & NPC Dialogue', () => {
  it('completes Hearth of Oakhaven end-to-end with atomic item delivery and idempotent rewards', () => {
    const state = createInitialGameState();
    const startCoins = countItem(state.inventory, 'coins');

    // Talk to Elara and accept quest
    const root = getDialogueView(state, 'elara')!;
    expect(root.choices.some((c) => c.id === 'start_hearth')).toBe(true);
    const offer = chooseDialogueOption(state, 'elara', root.node.id, 'start_hearth');
    expect(offer.ok).toBe(true);
    const accept = chooseDialogueOption(state, 'elara', offer.nextView!.node.id, 'accept_hearth');
    expect(accept.ok).toBe(true);
    expect(state.quests.hearth_of_oakhaven.status).toBe('in_progress');
    expect(state.quests.hearth_of_oakhaven.stepIndex).toBe(1);

    // Without logs, delivery choice is hidden
    const beforeItems = getDialogueView(state, 'elara')!;
    expect(beforeItems.choices.some((c) => c.id === 'deliver_hearth')).toBe(false);

    // Add 2 logs (starter already has 4 cooked shrimp)
    addItem(state.inventory, 'normal_logs', 2);
    const shrimpBefore = countItem(state.inventory, 'cooked_shrimp');
    const withItems = getDialogueView(state, 'elara')!;
    expect(withItems.choices.some((c) => c.id === 'deliver_hearth')).toBe(true);

    const deliver = chooseDialogueOption(state, 'elara', withItems.node.id, 'deliver_hearth');
    expect(deliver.ok).toBe(true);
    expect(countItem(state.inventory, 'normal_logs')).toBe(0);
    expect(countItem(state.inventory, 'cooked_shrimp')).toBe(shrimpBefore - 2);
    expect(state.quests.hearth_of_oakhaven.stepIndex).toBe(2);

    // Kill 2 field rats
    state.killCounts.field_rat = 2;
    // Add cellar provisions required by updated step 2
    addItem(state.inventory, 'cellar_provisions', 1);
    const ready = getDialogueView(state, 'elara')!;
    expect(ready.choices.some((c) => c.id === 'turnin_hearth_rats')).toBe(true);
    const finish = chooseDialogueOption(state, 'elara', ready.node.id, 'turnin_hearth_rats');
    expect(finish.ok).toBe(true);
    expect(state.quests.hearth_of_oakhaven.status).toBe('completed');
    expect(countItem(state.inventory, 'cellar_provisions')).toBe(0);
    expect(countItem(state.inventory, 'coins')).toBe(startCoins + 120);
    expect(state.skills.cooking.xp).toBe(150);
    expect(state.skills.woodcutting.xp).toBe(100);
    expect(countItem(state.inventory, 'cooked_trout')).toBe(2);

    // Idempotency: attempting to reward again fails with no duplicate payout
    const repeat = completeQuest(state, 'hearth_of_oakhaven');
    expect(repeat.ok).toBe(false);
    expect(countItem(state.inventory, 'coins')).toBe(startCoins + 120);
    expect(state.skills.cooking.xp).toBe(150);
  });

  it('progresses Blades for the Watch through Torin dialogue and smelting/forging deliveries', () => {
    const state = createInitialGameState();
    const offer = chooseDialogueOption(state, 'torin', 'torin_root', 'start_blades');
    chooseDialogueOption(state, 'torin', offer.nextView!.node.id, 'accept_blades');

    addItem(state.inventory, 'bronze_bar', 2);
    const deliveredBars = chooseDialogueOption(state, 'torin', 'torin_root', 'deliver_bars');
    expect(deliveredBars.ok).toBe(true);
    expect(countItem(state.inventory, 'bronze_bar')).toBe(0);
    expect(state.quests.blades_for_the_watch.stepIndex).toBe(2);

    addItem(state.inventory, 'bronze_dagger', 1);
    const finished = chooseDialogueOption(state, 'torin', 'torin_root', 'deliver_dagger');
    expect(finished.ok).toBe(true);
    expect(state.quests.blades_for_the_watch.status).toBe('completed');
    expect(countItem(state.inventory, 'iron_bar')).toBe(2);
    expect(state.skills.smithing.xp).toBe(220);
  });

  it('tracks Shadows on the Whisperwood Road across Aldric, Veylan, auto-kill step, and journal', () => {
    const state = createInitialGameState();
    const offer = chooseDialogueOption(state, 'aldric', 'aldric_root', 'start_whisperwood');
    chooseDialogueOption(state, 'aldric', offer.nextView!.node.id, 'accept_whisperwood');

    // Step 0 requires talking to Veylan
    expect(state.quests.shadows_whisperwood.stepIndex).toBe(0);
    const veylanBrief = chooseDialogueOption(state, 'veylan', 'veylan_root', 'brief_veylan');
    expect(veylanBrief.ok).toBe(true);
    expect(state.quests.shadows_whisperwood.stepIndex).toBe(1);

    // Defeat 2 goblin raiders -> auto-advances to step 2
    state.killCounts.goblin_raider = 2;
    refreshQuestAutoSteps(state);
    expect(state.quests.shadows_whisperwood.stepIndex).toBe(2);

    const journal = getQuestJournal(state);
    const whisperwood = journal.find((q) => q.id === 'shadows_whisperwood')!;
    expect(whisperwood.status).toBe('in_progress');
    expect(whisperwood.steps[0].state).toBe('completed');
    expect(whisperwood.steps[1].state).toBe('completed');
    expect(whisperwood.steps[2].state).toBe('active');
    expect(whisperwood.rewardsSummary).toContain('350 Gold');

    addItem(state.inventory, 'sealed_dispatch', 1);
    const turnIn = chooseDialogueOption(state, 'aldric', 'aldric_root', 'turnin_dispatch');
    expect(turnIn.ok).toBe(true);
    expect(state.quests.shadows_whisperwood.status).toBe('completed');
    expect(countItem(state.inventory, 'sealed_dispatch')).toBe(0);
    expect(countItem(state.inventory, 'oakhaven_signet')).toBe(1);
  });

  it('rejects quest completion and dialogue turn-in without consuming items when no slot exists for coin reward', () => {
    const state = createInitialGameState();
    const offer = chooseDialogueOption(state, 'torin', 'torin_root', 'start_blades');
    chooseDialogueOption(state, 'torin', offer.nextView!.node.id, 'accept_blades');
    state.quests.blades_for_the_watch.stepIndex = 2;

    // Replace inventory with 1 bronze_dagger + 27 non-stackable logs (0 coins, 0 free slots).
    // After delivering bronze_dagger, 1 slot opens for iron_bar, leaving 0 slots for coins!
    state.inventory = [
      { itemId: 'bronze_dagger', quantity: 1 },
      ...Array.from({ length: 27 }, () => ({ itemId: 'normal_logs', quantity: 1 }))
    ];

    const directComplete = completeQuest(state, 'blades_for_the_watch');
    expect(directComplete.ok).toBe(false);
    expect(state.quests.blades_for_the_watch.status).toBe('in_progress');
    expect(countItem(state.inventory, 'coins')).toBe(0);

    const turnIn = chooseDialogueOption(state, 'torin', 'torin_root', 'deliver_dagger');
    expect(turnIn.ok).toBe(false);
    expect(state.quests.blades_for_the_watch.status).toBe('in_progress');
    expect(countItem(state.inventory, 'bronze_dagger')).toBe(1);
    expect(countItem(state.inventory, 'coins')).toBe(0);
    expect(countItem(state.inventory, 'iron_bar')).toBe(0);
  });

  it('supports both Scholar and Warden branches in The Sunken Shrine of Eldoria', () => {
    // Scholar branch (requires Magic 15)
    const scholar = createInitialGameState();
    const sOffer = chooseDialogueOption(scholar, 'mirabel', 'mirabel_root', 'start_shrine');
    chooseDialogueOption(scholar, 'mirabel', sOffer.nextView!.node.id, 'accept_shrine');
    scholar.killCounts.dark_cultist = 1;
    refreshQuestAutoSteps(scholar);
    expect(scholar.quests.sunken_shrine.stepIndex).toBe(2);

    // Without Magic 15, Scholar choice is hidden
    expect(getDialogueView(scholar, 'mirabel')!.choices.some((c) => c.id === 'choose_scholar')).toBe(false);

    scholar.skills.magic = { level: 15, xp: 2411 };
    expect(getDialogueView(scholar, 'mirabel')!.choices.some((c) => c.id === 'choose_scholar')).toBe(true);
    const pickScholar = chooseDialogueOption(scholar, 'mirabel', 'mirabel_root', 'choose_scholar');
    expect(pickScholar.ok).toBe(true);
    expect(scholar.quests.sunken_shrine.branch).toBe('scholar');
    expect(scholar.quests.sunken_shrine.stepIndex).toBe(3);

    addItem(scholar.inventory, 'cosmic_rune', 2);
    const sStartCoins = countItem(scholar.inventory, 'coins');
    const sFinish = chooseDialogueOption(scholar, 'mirabel', 'mirabel_root', 'turnin_scholar');
    expect(sFinish.ok).toBe(true);
    expect(scholar.quests.sunken_shrine.status).toBe('completed');
    expect(countItem(scholar.inventory, 'coins')).toBe(sStartCoins + 450);
    expect(countItem(scholar.inventory, 'mystic_hat')).toBe(1);
    expect(scholar.skills.magic.xp).toBe(2811);
    expect(completeQuest(scholar, 'sunken_shrine').ok).toBe(false);

    const sJournal = getQuestJournal(scholar).find((q) => q.id === 'sunken_shrine')!;
    expect(sJournal.branch).toBe('scholar');
    expect(sJournal.rewardsSummary).toContain('450 Gold');

    // Warden branch (martial seal)
    const warden = createInitialGameState();
    const wOffer = chooseDialogueOption(warden, 'mirabel', 'mirabel_root', 'start_shrine');
    chooseDialogueOption(warden, 'mirabel', wOffer.nextView!.node.id, 'accept_shrine');
    warden.killCounts.dark_cultist = 1;
    refreshQuestAutoSteps(warden);
    const pickWarden = chooseDialogueOption(warden, 'mirabel', 'mirabel_root', 'choose_warden');
    expect(pickWarden.ok).toBe(true);
    expect(warden.quests.sunken_shrine.branch).toBe('warden');
    expect(warden.quests.sunken_shrine.stepIndex).toBe(3);

    // Scholar turn-in must not appear on Warden branch
    addItem(warden.inventory, 'cosmic_rune', 2);
    expect(getDialogueView(warden, 'mirabel')!.choices.some((c) => c.id === 'turnin_scholar')).toBe(false);

    addItem(warden.inventory, 'shrine_relic', 1);
    const wStartCoins = countItem(warden.inventory, 'coins');
    const wFinish = chooseDialogueOption(warden, 'mirabel', 'mirabel_root', 'turnin_warden');
    expect(wFinish.ok).toBe(true);
    expect(countItem(warden.inventory, 'shrine_relic')).toBe(0);
    expect(countItem(warden.inventory, 'adamant_shield')).toBe(1);
    expect(countItem(warden.inventory, 'coins')).toBe(wStartCoins + 520);
    expect(warden.skills.strength.xp).toBe(350);
  });

  it("supports both Law and Broker branches in King's Road Contraband", () => {
    // Law branch (turn in to Captain Aldric)
    const law = createInitialGameState();
    const lOffer = chooseDialogueOption(law, 'garrick', 'garrick_root', 'start_contraband');
    chooseDialogueOption(law, 'garrick', lOffer.nextView!.node.id, 'accept_contraband');
    law.killCounts.highway_bandit = 2;
    refreshQuestAutoSteps(law);
    expect(law.quests.kings_road_contraband.stepIndex).toBe(2);

    addItem(law.inventory, 'corrupted_ledger', 1);
    const lStartCoins = countItem(law.inventory, 'coins');
    const lPledge = chooseDialogueOption(law, 'aldric', 'aldric_root', 'choose_law_branch');
    expect(lPledge.ok).toBe(true);
    expect(law.quests.kings_road_contraband.branch).toBe('law');
    expect(law.quests.kings_road_contraband.stepIndex).toBe(3);

    // Broker turn-in hidden on Law branch
    expect(getDialogueView(law, 'garrick')!.choices.some((c) => c.id === 'turnin_ledger_broker')).toBe(false);

    const lFinish = chooseDialogueOption(law, 'aldric', 'aldric_root', 'turnin_ledger_law');
    expect(lFinish.ok).toBe(true);
    expect(countItem(law.inventory, 'corrupted_ledger')).toBe(0);
    expect(countItem(law.inventory, 'royal_seal_stamp')).toBe(1);
    expect(countItem(law.inventory, 'super_combat_potion')).toBe(1);
    expect(countItem(law.inventory, 'coins')).toBe(lStartCoins + 600);
    expect(completeQuest(law, 'kings_road_contraband').ok).toBe(false);

    // Broker branch (turn in to Merchant Garrick)
    const broker = createInitialGameState();
    const bOffer = chooseDialogueOption(broker, 'garrick', 'garrick_root', 'start_contraband');
    chooseDialogueOption(broker, 'garrick', bOffer.nextView!.node.id, 'accept_contraband');
    broker.killCounts.highway_bandit = 2;
    refreshQuestAutoSteps(broker);

    addItem(broker.inventory, 'corrupted_ledger', 1);
    const bStartCoins = countItem(broker.inventory, 'coins');
    const bPledge = chooseDialogueOption(broker, 'garrick', 'garrick_root', 'choose_broker_branch');
    expect(bPledge.ok).toBe(true);
    expect(broker.quests.kings_road_contraband.branch).toBe('broker');
    const bFinish = chooseDialogueOption(broker, 'garrick', 'garrick_root', 'turnin_ledger_broker');
    expect(bFinish.ok).toBe(true);
    expect(countItem(broker.inventory, 'corrupted_ledger')).toBe(0);
    expect(countItem(broker.inventory, 'emerald_ring')).toBe(1);
    expect(countItem(broker.inventory, 'healing_draught')).toBe(2);
    expect(countItem(broker.inventory, 'coins')).toBe(bStartCoins + 850);
    expect(broker.skills.crafting.xp).toBe(350);

    const bJournal = getQuestJournal(broker).find((q) => q.id === 'kings_road_contraband')!;
    expect(bJournal.branch).toBe('broker');
    expect(bJournal.rewardsSummary).toContain('850 Gold');
  });
});

describe('The Sealed Reliquary of Oakhaven', () => {
  it('defines a three-part riddle in quest text: steel offering, passphrase order, hidden reliquary', () => {
    const def = getQuestDef('the_sealed_reliquary')!;
    expect(def.title).toBe('The Sealed Reliquary of Oakhaven');
    expect(def.giverNpcId).toBe('mirabel');

    const text = [def.summary, ...def.steps.map((s) => s.description)].join(' ');
    expect(text).toContain('steel');
    expect(text).toContain('iron before oak');
    expect(text).toContain('seal before storm');
    expect(text).toContain('Silverbrook');
    expect(text).toContain('Sealed Reliquary');

    // Step 2 requires the specific crafted offering: a steel bar
    const offering = def.steps[2].objectives[0];
    expect(offering.kind).toBe('items');
    if (offering.kind === 'items') {
      expect(offering.items).toEqual([{ itemId: 'steel_bar', quantity: 1 }]);
    }

    const relic = def.rewards.items.find((i) => i.itemId === 'sealed_reliquary_relic');
    expect(relic?.quantity).toBe(1);
  });

  it('starts from Mirabel’s rumor in Oakhaven Keep and advances through Bram’s ledger in Dawnport', () => {
    const state = createInitialGameState();

    // Rumor hidden before the quest begins
    expect(getDialogueView(state, 'mirabel')!.choices.some((c) => c.id === 'start_reliquary')).toBe(true);
    expect(getDialogueView(state, 'bram')!.choices.some((c) => c.id === 'reliquary_ledger')).toBe(false);

    const root = getDialogueView(state, 'mirabel')!;
    const offer = chooseDialogueOption(state, 'mirabel', root.node.id, 'start_reliquary');
    expect(offer.ok).toBe(true);
    expect(state.quests.the_sealed_reliquary.status).toBe('in_progress');
    expect(state.quests.the_sealed_reliquary.stepIndex).toBe(1);

    // Mirabel’s offer speech names the forged offering and the reliquary’s resting place
    const offerView = getDialogueView(state, 'mirabel', offer.nextView!.node.id)!;
    expect(offerView.node.text).toContain('steel bar');
    expect(offerView.node.text).toContain('Silverbrook');

    // Mirabel’s reminder is available while on the rumor step
    expect(getDialogueView(state, 'mirabel')!.choices.some((c) => c.id === 'reliquary_remind')).toBe(true);

    // Bram’s ledger choice unlocks only after hearing the rumor and carries the passphrase order
    const bramRoot = getDialogueView(state, 'bram')!;
    expect(bramRoot.choices.some((c) => c.id === 'reliquary_ledger')).toBe(true);
    const ledger = chooseDialogueOption(state, 'bram', bramRoot.node.id, 'reliquary_ledger');
    expect(ledger.ok).toBe(true);
    expect(state.quests.the_sealed_reliquary.stepIndex).toBe(2);

    const ledgerView = getDialogueView(state, 'bram', ledger.nextView!.node.id)!;
    expect(ledgerView.node.text).toContain('iron before oak');
    expect(ledgerView.node.text).toContain('seal before storm');

    // Bram’s reminder is available on the reliquary step
    expect(getDialogueView(state, 'bram')!.choices.some((c) => c.id === 'reliquary_remind')).toBe(true);
  });

  it('rewards the Sealed Reliquary Relic and coins once, idempotently', () => {
    const state = createInitialGameState();

    chooseDialogueOption(state, 'mirabel', 'mirabel_root', 'start_reliquary');
    chooseDialogueOption(state, 'bram', 'bram_root', 'reliquary_ledger');

    const journal = getQuestJournal(state);
    const reliquary = journal.find((q) => q.id === 'the_sealed_reliquary')!;
    expect(reliquary.status).toBe('in_progress');
    expect(reliquary.steps[2].state).toBe('active');

    // Carry the forged offering (consumed by the reliquary chest in-world)
    addItem(state.inventory, 'steel_bar', 1);
    const startCoins = countItem(state.inventory, 'coins');

    const finish = completeQuest(state, 'the_sealed_reliquary');
    expect(finish.ok).toBe(true);
    expect(state.quests.the_sealed_reliquary.status).toBe('completed');
    expect(countItem(state.inventory, 'coins')).toBe(startCoins + 500);
    expect(countItem(state.inventory, 'sealed_reliquary_relic')).toBe(1);
    expect(state.skills.crafting.xp).toBe(200);
    expect(state.skills.mining.xp).toBe(150);

    const finishedJournal = getQuestJournal(state).find((q) => q.id === 'the_sealed_reliquary')!;
    expect(finishedJournal.steps[2].state).toBe('completed');
    expect(finishedJournal.rewardsSummary).toContain('500 Gold');

    // Idempotent: no duplicate payout
    const repeat = completeQuest(state, 'the_sealed_reliquary');
    expect(repeat.ok).toBe(false);
    expect(countItem(state.inventory, 'coins')).toBe(startCoins + 500);
    expect(countItem(state.inventory, 'sealed_reliquary_relic')).toBe(1);
  });
});
