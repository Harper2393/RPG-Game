import { addItem, canFitItems, hasItems, logEvent, removeItems } from '../engine/items';
import { completeQuest } from '../engine/quests';
import { GameEngine } from '../engine/game';
import { SceneInteraction } from '../renderer/SceneShell';
import { HudController } from './HudController';

/**
 * App-level handler for a world interaction emitted by SceneShell.
 *
 * Tapping a crafting, smithing, smelting, or cooking station ONLY opens its
 * modal here. The modal starts with no recipe selected and its Make/Cook/Smith
 * button disabled; the player must explicitly tap a recipe and then press that
 * button before any ingredient is consumed or any action timer starts.
 */
export function handleWorldInteraction(
  engine: GameEngine,
  hud: HudController | undefined,
  interaction: SceneInteraction
): void {
  switch (interaction.type) {
    case 'gathering':
      if (interaction.id) {
        engine.startGathering(interaction.id);
      }
      break;
    case 'combat':
      engine.startCombat(interaction.id ?? 'field_rat', interaction.spawnId);
      break;
    case 'loot':
      if (interaction.lootId !== undefined) {
        engine.pickupLoot(interaction.lootId);
      }
      break;
    case 'cooking':
    case 'smithing':
    case 'crafting':
      // Deliberately no pickBest*Recipe / engine.start* call: opening the
      // station must be inert until the player makes an explicit choice.
      hud?.openStationModal(interaction.type);
      break;
    case 'shop':
      if (interaction.id) hud?.openTownShop(interaction.id);
      break;
    case 'bank':
      hud?.openBank();
      break;
    case 'inspect': {
      if (interaction.examine) {
        hud?.setStageHint(`${interaction.name ?? 'Examine'}: ${interaction.examine}`);
        break;
      }
      switch (interaction.id) {
        case 'oakhaven_plaque':
          hud?.setStageHint(
            'Weathered Stone Plaque: “The reliquary hungers for forged steel — a bar tempered at the keep’s anvil — and rests where the King’s Road kneels to the Silverbrook, beside the mossy ruin.”'
          );
          break;
        case 'dawnport_ledger':
          hud?.setStageHint(
            'Dusty Ledger: “The reliquary seal answers only to the old order spoken aloud: iron before oak, seal before storm. Say it in that order at the sealed door, with a steel bar in hand.”'
          );
          break;
        case 'sealed_reliquary': {
          const quest = engine.state.quests.the_sealed_reliquary;
          const hasOffering = hasItems(engine.state.inventory, [{ itemId: 'steel_bar', quantity: 1 }]);
          if (quest && quest.status === 'in_progress' && quest.stepIndex >= 2 && hasOffering) {
            const rewardEntries = [
              { itemId: 'coins', quantity: 500 },
              { itemId: 'sealed_reliquary_relic', quantity: 1 }
            ];
            if (canFitItems(engine.state.inventory, rewardEntries)) {
              removeItems(engine.state.inventory, [{ itemId: 'steel_bar', quantity: 1 }]);
              addItem(engine.state.inventory, 'coins', 500);
              addItem(engine.state.inventory, 'sealed_reliquary_relic', 1);
              completeQuest(engine.state, 'the_sealed_reliquary');
              logEvent(
                engine.state,
                'quest',
                'The Sealed Reliquary yields its relic and a royal reward.'
              );
              hud?.setStageHint('The seal breaks. You claim the Sealed Reliquary Relic and 500 Gold.');
            } else {
              hud?.setStageHint('Free inventory space to claim the relic and reward.');
            }
          } else {
            hud?.setStageHint(
              'The seal holds. Learn the old order and bring a steel bar offering to the reliquary.'
            );
          }
          break;
        }
        case 'cellar_provision_shelf': {
          const quest = engine.state.quests.hearth_of_oakhaven;
          if (quest && quest.status === 'in_progress' && quest.stepIndex >= 2) {
            if (!hasItems(engine.state.inventory, [{ itemId: 'cellar_provisions', quantity: 1 }])) {
              if (canFitItems(engine.state.inventory, [{ itemId: 'cellar_provisions', quantity: 1 }])) {
                addItem(engine.state.inventory, 'cellar_provisions', 1);
                logEvent(engine.state, 'quest', 'You salvage well-preserved rations from the cellar shelves.');
                hud?.setStageHint('Salvaged Cellar Provisions from the shelves.');
              } else {
                hud?.setStageHint('Free inventory space to carry the provisions.');
              }
            } else {
              hud?.setStageHint('You have already salvaged provisions from this shelf.');
            }
          } else {
            hud?.setStageHint('Provision Shelf: Sturdy wooden shelves stacked with flour sacks, cheese wheels, and bread loaves.');
          }
          break;
        }
        case 'cellar_wine_rack': {
          const quest = engine.state.quests.hearth_of_oakhaven;
          if (quest && quest.status === 'in_progress' && quest.stepIndex >= 2) {
            if (!hasItems(engine.state.inventory, [{ itemId: 'vintage_cellar_wine', quantity: 1 }])) {
              if (canFitItems(engine.state.inventory, [{ itemId: 'vintage_cellar_wine', quantity: 1 }])) {
                addItem(engine.state.inventory, 'vintage_cellar_wine', 1);
                logEvent(engine.state, 'quest', 'You carefully draw a dusty bottle of vintage wine from the rack.');
                hud?.setStageHint('Found a bottle of Vintage Cellar Wine.');
              } else {
                hud?.setStageHint('Free inventory space to carry the wine bottle.');
              }
            } else {
              hud?.setStageHint('Only empty cubbies and broken corks remain here.');
            }
          } else {
            hud?.setStageHint('Wine Rack: A tall cellar rack holding dusty vintage wine bottles in wooden cubbies.');
          }
          break;
        }
        case 'cellar_trapdoor': {
          hud?.setStageHint('Cellar Trapdoor: A heavy wooden door leading down into Oakhaven Cellar.');
          break;
        }
        case 'cellar_ladder': {
          hud?.setStageHint('Cellar Ladder: A wooden ladder leading back up into Oakhaven Keep.');
          break;
        }
      }
      break;
    }
    case 'npc':
      if (interaction.id) {
        hud?.openNpcDialogue(interaction.id);
      }
      break;
    case 'move':
      if (engine.state.activeTask.kind !== 'idle') {
        engine.stopTask();
      }
      break;
  }
}