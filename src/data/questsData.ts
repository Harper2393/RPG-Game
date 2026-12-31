import { NpcDef, QuestDef } from '../engine/types';

export const QUESTS_DATA: readonly QuestDef[] = [
  {
    id: 'hearth_of_oakhaven',
    title: 'Hearth of Oakhaven',
    summary:
      'The keep hearthkeeper tends a dying fire as the night watch grows restless. She speaks of hunger in the granary and embers that need feeding.',
    giverNpcId: 'elara',
    steps: [
      {
        stepIndex: 0,
        title: 'The Hearthkeeper\'s Plea',
        description: 'Seek out Elara by the courtyard hearth. She tends the cooking fire and keeps the garrison fed through the chilly evenings.',
        objectives: [{ kind: 'talk', npcId: 'elara', label: 'Speak with Elara' }],
        completeOnNpcId: 'elara'
      },
      {
        stepIndex: 1,
        title: 'Kindling and Catch',
        description: "Elara's kettle hungers for wood from the pines and shrimp fresh from the hearth. Bring her what she needs.",
        objectives: [
          {
            kind: 'items',
            items: [
              { itemId: 'normal_logs', quantity: 2 },
              { itemId: 'cooked_shrimp', quantity: 2 }
            ],
            consumeOnComplete: true,
            label: 'Deliver logs and cooked shrimp'
          }
        ],
        completeOnNpcId: 'elara'
      },
      {
        stepIndex: 2,
        title: 'Cellar Infestation & Provisions',
        description:
          'The keep cellar stores beneath Oakhaven have been overrun by giant rats. Clear the pests and salvage preserved rations from the storage shelves before reporting back to Elara.',
        objectives: [
          { kind: 'kill', enemyId: 'field_rat', count: 2, label: 'Defeat giant rats in the cellar' },
          {
            kind: 'items',
            items: [{ itemId: 'cellar_provisions', quantity: 1 }],
            consumeOnComplete: true,
            label: 'Salvage cellar provisions'
          }
        ],
        completeOnNpcId: 'elara'
      }
    ],
    rewards: {
      coins: 120,
      xp: { cooking: 150, woodcutting: 100 },
      items: [{ itemId: 'cooked_trout', quantity: 2 }]
    }
  },
  {
    id: 'blades_for_the_watch',
    title: 'Blades for the Watch',
    summary:
      'The forge grows quiet as metal runs thin. Master Smith Torin speaks of the bellows, the anvil, and a sidearm the militia lacks.',
    giverNpcId: 'torin',
    steps: [
      {
        stepIndex: 0,
        title: 'Report to Torin',
        description: 'Find Torin at the Oakhaven forge. He shapes blades beside the roaring furnace and knows what the watch lacks.',
        objectives: [{ kind: 'talk', npcId: 'torin', label: 'Speak with Torin' }],
        completeOnNpcId: 'torin'
      },
      {
        stepIndex: 1,
        title: 'Smelt Bronze Ingots',
        description: "The old furnace needs bronze, melted from copper and tin. Bring Torin two bars when they cool.",
        objectives: [
          {
            kind: 'items',
            items: [{ itemId: 'bronze_bar', quantity: 2 }],
            consumeOnComplete: true,
            label: 'Deliver bronze bars'
          }
        ],
        completeOnNpcId: 'torin'
      },
      {
        stepIndex: 2,
        title: 'Forge a Sidearm',
        description: 'Hammer a bronze dagger on the anvil and present it to Torin for the watch rack.',
        objectives: [
          {
            kind: 'items',
            items: [{ itemId: 'bronze_dagger', quantity: 1 }],
            consumeOnComplete: true,
            label: 'Deliver bronze dagger'
          }
        ],
        completeOnNpcId: 'torin'
      }
    ],
    rewards: {
      coins: 200,
      xp: { smithing: 220, mining: 120 },
      items: [{ itemId: 'iron_bar', quantity: 2 }]
    }
  },
  {
    id: 'shadows_whisperwood',
    title: 'Shadows on the Whisperwood Road',
    summary:
      'Captain Aldric has lost contact with a supply caravan. A scout watches the timber gate, goblins hold the road, and a sealed dispatch awaits recovery.',
    giverNpcId: 'aldric',
    steps: [
      {
        stepIndex: 0,
        title: 'Briefing with Veylan',
        description: 'Consult Scout Veylan near the timber gate about the overdue caravan.',
        objectives: [{ kind: 'talk', npcId: 'veylan', label: 'Speak with Scout Veylan' }],
        completeOnNpcId: 'veylan'
      },
      {
        stepIndex: 1,
        title: 'Break the Ambush',
        description: 'Slay the goblin raiders threatening the Whisperwood Road.',
        objectives: [
          {
            kind: 'kill',
            enemyId: 'goblin_raider',
            count: 2,
            label: 'Defeat goblin raiders'
          }
        ]
      },
      {
        stepIndex: 2,
        title: 'Recover the Sealed Dispatch',
        description:
          'Skeleton Archers picked up the fallen courier\'s satchel. Reclaim the Sealed Dispatch and return it to Captain Aldric.',
        objectives: [
          {
            kind: 'items',
            items: [{ itemId: 'sealed_dispatch', quantity: 1 }],
            consumeOnComplete: true,
            label: 'Deliver the Sealed Dispatch to Aldric'
          }
        ],
        completeOnNpcId: 'aldric'
      }
    ],
    rewards: {
      coins: 350,
      xp: { attack: 250, defence: 200, hitpoints: 180 },
      items: [{ itemId: 'oakhaven_signet', quantity: 1 }]
    }
  },
  {
    id: 'sunken_shrine',
    title: 'The Sunken Shrine of Eldoria',
    summary:
      'Lorekeeper Mirabel fears the ancient ward beneath the Sunken Shrine is fracturing. A dark cultist guards the flooded doorway, and a choice awaits: bind the relic with magic or seal it by steel.',
    giverNpcId: 'mirabel',
    steps: [
      {
        stepIndex: 0,
        title: 'Consult Lorekeeper Mirabel',
        description: 'Meet Mirabel in the Keep Library to study the shrine tremors.',
        objectives: [{ kind: 'talk', npcId: 'mirabel', label: 'Speak with Mirabel' }],
        completeOnNpcId: 'mirabel'
      },
      {
        stepIndex: 1,
        title: 'Clear the Shrine Steps',
        description: 'Defeat the dark cultist guarding the flooded doorway.',
        objectives: [
          { kind: 'kill', enemyId: 'dark_cultist', count: 1, label: 'Defeat dark cultist' }
        ]
      },
      {
        stepIndex: 2,
        title: 'Choose the Rite',
        description:
          'Return to Mirabel to choose the Scholar path (Magic 15) or the Warden path (martial seal).',
        objectives: [{ kind: 'talk', npcId: 'mirabel', label: 'Choose a rite with Mirabel' }],
        completeOnNpcId: 'mirabel'
      },
      {
        stepIndex: 3,
        title: 'Complete the Binding',
        description:
          'Scholar: return with air runes and cosmic runes to harmonize the ward. Warden: reclaim the Sunken Shrine Relic from the Frost Wraith and bring it to Mirabel\'s desk.',
        objectives: [{ kind: 'talk', npcId: 'mirabel', label: 'Complete the shrine rite with Mirabel' }],
        completeOnNpcId: 'mirabel'
      }
    ],
    rewards: {
      coins: 450,
      xp: { magic: 300, crafting: 150 },
      items: [{ itemId: 'mystic_hat', quantity: 1 }]
    },
    branchRewards: {
      scholar: {
        coins: 450,
        xp: { magic: 400, crafting: 250 },
        items: [{ itemId: 'mystic_hat', quantity: 1 }]
      },
      warden: {
        coins: 520,
        xp: { strength: 350, defence: 250 },
        items: [{ itemId: 'adamant_shield', quantity: 1 }]
      }
    }
  },
  {
    id: 'kings_road_contraband',
    title: "King's Road Contraband",
    summary:
      'Merchant Garrick suspects turncoats are taxing shipments along the King\'s Road. Highway bandits seized a ledger, and a choice awaits: pledge it to the Watch or strike a private deal.',
    giverNpcId: 'garrick',
    steps: [
      {
        stepIndex: 0,
        title: 'Speak with Garrick',
        description: 'Hear Merchant Garrick\'s complaint beside the market stall.',
        objectives: [{ kind: 'talk', npcId: 'garrick', label: 'Speak with Garrick' }],
        completeOnNpcId: 'garrick'
      },
      {
        stepIndex: 1,
        title: 'Drive Off the Bandits',
        description: "Thin the highway bandits ambushing wagons along the King's Road.",
        objectives: [
          {
            kind: 'kill',
            enemyId: 'highway_bandit',
            count: 2,
            label: 'Defeat highway bandits'
          }
        ]
      },
      {
        stepIndex: 2,
        title: 'Decide the Ledger\'s Fate',
        description:
          'Recover the Corrupted Ledger, then pledge it either to Captain Aldric (Law) or Merchant Garrick (Broker).',
        objectives: [
          {
            kind: 'items',
            items: [{ itemId: 'corrupted_ledger', quantity: 1 }],
            consumeOnComplete: false,
            label: 'Recover the Corrupted Ledger'
          }
        ],
        completeOnNpcId: 'garrick'
      },
      {
        stepIndex: 3,
        title: 'Settle the Accord',
        description:
          'Hand over the Corrupted Ledger to your chosen ally — Aldric for royal honor or Garrick for market profit.',
        objectives: [
          {
            kind: 'items',
            items: [{ itemId: 'corrupted_ledger', quantity: 1 }],
            consumeOnComplete: true,
            label: 'Deliver the Corrupted Ledger'
          }
        ],
        completeOnNpcId: 'aldric'
      }
    ],
    rewards: {
      coins: 600,
      xp: { defence: 300, attack: 250 },
      items: [
        { itemId: 'royal_seal_stamp', quantity: 1 },
        { itemId: 'super_combat_potion', quantity: 1 }
      ]
    },
    branchRewards: {
      law: {
        coins: 600,
        xp: { defence: 300, attack: 250 },
        items: [
          { itemId: 'royal_seal_stamp', quantity: 1 },
          { itemId: 'super_combat_potion', quantity: 1 }
        ]
      },
      broker: {
        coins: 850,
        xp: { crafting: 350, ranged: 200 },
        items: [
          { itemId: 'emerald_ring', quantity: 1 },
          { itemId: 'healing_draught', quantity: 2 }
        ]
      }
    }
  },
  {
    id: 'dawnport_beacon',
    title: 'Light the Dawnport Beacon',
    summary:
      'Harbormaster Selene needs timber and rations to relight the harbor beacon and drive smugglers off the eastern road. Innkeeper Bram waits at The Gilded Anchor.',
    giverNpcId: 'selene',
    steps: [
      {
        stepIndex: 0,
        title: 'Report to Harbormaster Selene',
        description: 'Meet Harbormaster Selene on the Dawnport Harbor plaza.',
        objectives: [{ kind: 'talk', npcId: 'selene', label: 'Speak with Harbormaster Selene' }],
        completeOnNpcId: 'selene'
      },
      {
        stepIndex: 1,
        title: 'Supply the Beacon Crew',
        description: 'Deliver oak logs and cooked chicken to Innkeeper Bram at The Gilded Anchor.',
        objectives: [
          {
            kind: 'items',
            items: [
              { itemId: 'oak_logs', quantity: 2 },
              { itemId: 'cooked_chicken', quantity: 2 }
            ],
            consumeOnComplete: true,
            label: 'Deliver oak logs and cooked chicken to Bram'
          }
        ],
        completeOnNpcId: 'bram'
      },
      {
        stepIndex: 2,
        title: 'Clear the Eastern Smugglers',
        description: 'Defeat coast smugglers harassing harbor supply wagons, then report back to Selene.',
        objectives: [
          {
            kind: 'kill',
            enemyId: 'coast_smuggler',
            count: 2,
            label: 'Defeat coast smugglers'
          }
        ],
        completeOnNpcId: 'selene'
      }
    ],
    rewards: {
      coins: 420,
      xp: { woodcutting: 180, cooking: 150, attack: 220 },
      items: [{ itemId: 'cooked_lobster', quantity: 2 }]
    }
  },
  {
    id: 'harbor_guild_charter',
    title: 'Artisans\' Guild Charter',
    summary:
      'Master Artisan Corin is forging Dawnport\'s black-iron watch gear and needs smelted steel and tanned hides from the valley.',
    giverNpcId: 'corin',
    steps: [
      {
        stepIndex: 0,
        title: 'Speak with Master Artisan Corin',
        description: 'Visit the Artisans\' Guildhall in Dawnport Harbor.',
        objectives: [{ kind: 'talk', npcId: 'corin', label: 'Speak with Master Artisan Corin' }],
        completeOnNpcId: 'corin'
      },
      {
        stepIndex: 1,
        title: 'Deliver Hide & Steel',
        description: 'Bring cowhides and steel bars to Corin for the harbor charter.',
        objectives: [
          {
            kind: 'items',
            items: [
              { itemId: 'cowhide', quantity: 2 },
              { itemId: 'steel_bar', quantity: 2 }
            ],
            consumeOnComplete: true,
            label: 'Deliver cowhides and steel bars'
          }
        ],
        completeOnNpcId: 'corin'
      },
      {
        stepIndex: 2,
        title: 'Verify Harbor Safety',
        description: 'Drive off road highwaymen along Silverbrook Road and report back to Corin.',
        objectives: [
          {
            kind: 'kill',
            enemyId: 'road_highwayman',
            count: 2,
            label: 'Defeat road highwaymen'
          }
        ],
        completeOnNpcId: 'corin'
      }
    ],
    rewards: {
      coins: 500,
      xp: { smithing: 260, crafting: 220, defence: 180 },
      items: [{ itemId: 'black_sword', quantity: 1 }]
    }
  },
  {
    id: 'the_sealed_reliquary',
    title: 'The Sealed Reliquary of Oakhaven',
    summary:
      'Mirabel’s rumor speaks of an age-old ward sealed by three rites: a forged offering laid on the altar, the old passphrase spoken in order, and a resting place where the King’s Road kneels to the Silverbrook. No waymark leads there — only world clues.',
    giverNpcId: 'mirabel',
    steps: [
      {
        stepIndex: 0,
        title: 'The Lorekeeper’s Rumor',
        description:
          'Mirabel in the Keep Library speaks of the Sealed Reliquary: its wards demand a forged offering of steel, words spoken in the old order, and a resting place where the King’s Road dips low to the river.',
        objectives: [
          { kind: 'talk', npcId: 'mirabel', label: 'Speak with Mirabel about the Sealed Reliquary' }
        ],
        completeOnNpcId: 'mirabel'
      },
      {
        stepIndex: 1,
        title: 'The Dusty Ledger',
        description:
          "Bram's ledger at The Gilded Anchor recalls the old order: 'iron before oak, seal before storm.' Speak it in that order when you stand before the sealed door.",
        objectives: [
          { kind: 'talk', npcId: 'bram', label: 'Speak with Bram at the Gilded Anchor' }
        ],
        completeOnNpcId: 'bram'
      },
      {
        stepIndex: 2,
        title: 'Break the Seal',
        description:
          'The Sealed Reliquary rests where the King’s Road kneels to the Silverbrook, beside the mossy wayfarer ruin. Offer a steel bar, speak the old order, and break the seal.',
        objectives: [
          {
            kind: 'items',
            items: [{ itemId: 'steel_bar', quantity: 1 }],
            consumeOnComplete: true,
            label: 'Offer a steel bar at the Sealed Reliquary'
          }
        ]
      }
    ],
    rewards: {
      coins: 500,
      xp: { crafting: 200, mining: 150 },
      items: [{ itemId: 'sealed_reliquary_relic', quantity: 1 }]
    }
  }
];

export const NPCS_DATA: readonly NpcDef[] = [
  {
    id: 'elara',
    name: 'Elara',
    title: 'Hearthkeeper',
    location: 'Courtyard Hearth',
    description: 'Tends the great cooking fire and keeps the garrison fed.',
    initialNodeId: 'elara_root',
    nodes: {
      elara_root: {
        id: 'elara_root',
        speaker: 'Elara',
        text: 'Welcome by the embers, traveler. Evening settles fast over Oakhaven Keep, and the watch grows hungry.',
        choices: [
          {
            id: 'start_hearth',
            label: 'Do you need help tending the hearth?',
            nextNodeId: 'elara_offer',
            condition: { questId: 'hearth_of_oakhaven', status: 'not_started' }
          },
          {
            id: 'deliver_hearth',
            label: 'I bring kindling and catch for the hearth.',
            nextNodeId: 'elara_rats',
            condition: {
              questId: 'hearth_of_oakhaven',
              status: 'in_progress',
              stepIndex: 1,
              requiresItems: [
                { itemId: 'normal_logs', quantity: 2 },
                { itemId: 'cooked_shrimp', quantity: 2 }
              ]
            },
            effect: {
              advanceQuestId: 'hearth_of_oakhaven',
              deliverItems: [
                { itemId: 'normal_logs', quantity: 2 },
                { itemId: 'cooked_shrimp', quantity: 2 }
              ]
            }
          },
          {
            id: 'check_hearth_items',
            label: 'What did you need for the fire again?',
            nextNodeId: 'elara_remind_items',
            condition: { questId: 'hearth_of_oakhaven', status: 'in_progress', stepIndex: 1 }
          },
          {
            id: 'turnin_hearth_rats',
            label: 'The cellar is cleared of pests and provisions are secured.',
            nextNodeId: 'elara_complete',
            condition: {
              questId: 'hearth_of_oakhaven',
              status: 'in_progress',
              stepIndex: 2,
              requiresKills: { enemyId: 'field_rat', count: 2 },
              requiresItems: [{ itemId: 'cellar_provisions', quantity: 1 }]
            },
            effect: {
              completeQuestId: 'hearth_of_oakhaven',
              deliverItems: [{ itemId: 'cellar_provisions', quantity: 1 }]
            }
          },
          {
            id: 'remind_hearth_rats',
            label: 'Where were those Field Rats?',
            nextNodeId: 'elara_rats',
            condition: { questId: 'hearth_of_oakhaven', status: 'in_progress', stepIndex: 2 }
          },
          {
            id: 'elara_done',
            label: 'Glad the watch is well fed.',
            close: true,
            condition: { questId: 'hearth_of_oakhaven', status: 'completed' }
          },
          {
            id: 'elara_bye',
            label: 'I must be going.',
            close: true
          }
        ]
      },
      elara_offer: {
        id: 'elara_offer',
        speaker: 'Elara',
        text: 'Indeed I do! The embers grow cold. Wood from the courtyard pines and shrimp over the hearth would feed the watch through the night.',
        choices: [
          {
            id: 'accept_hearth',
            label: "I'll see to the hearth.",
            nextNodeId: 'elara_accepted',
            effect: { startQuestId: 'hearth_of_oakhaven' }
          },
          { id: 'decline_hearth', label: 'Maybe later.', close: true }
        ]
      },
      elara_accepted: {
        id: 'elara_accepted',
        speaker: 'Elara',
        text: 'Blessings upon you. Return when the kettle simmers once more.',
        choices: [{ id: 'close_ok', label: 'On it.', close: true }]
      },
      elara_remind_items: {
        id: 'elara_remind_items',
        speaker: 'Elara',
        text: 'I still need kindling and shrimp to keep the kettle simmering.',
        choices: [{ id: 'close_remind', label: 'Understood.', close: true }]
      },
      elara_rats: {
        id: 'elara_rats',
        speaker: 'Elara',
        text: 'The cellar trapdoor in the keep kitchen leads down to the old granary. Giant rats have broken into the provisions! Take them down and bring back whatever rations haven\'t been spoiled.',
        choices: [{ id: 'close_rats', label: "I'll clear the cellar.", close: true }]
      },
      elara_complete: {
        id: 'elara_complete',
        speaker: 'Elara',
        text: 'The granary is safe and the soup smells divine. Take these coins and trout with the keep\'s gratitude.',
        choices: [{ id: 'close_complete', label: 'Thank you, Elara.', close: true }]
      }
    }
  },
  {
    id: 'torin',
    name: 'Torin',
    title: 'Master Smith',
    location: 'Oakhaven Forge',
    description: 'Shapes blades, armor, and arrowheads beside the roaring furnace.',
    initialNodeId: 'torin_root',
    nodes: {
      torin_root: {
        id: 'torin_root',
        speaker: 'Torin',
        text: 'Mind the sparks. Iron runs thin since the quarry road grew restless.',
        choices: [
          {
            id: 'start_blades',
            label: 'Need help restocking the forge?',
            nextNodeId: 'torin_offer',
            condition: { questId: 'blades_for_the_watch', status: 'not_started' }
          },
          {
            id: 'deliver_bars',
            label: 'Here are bronze bars.',
            nextNodeId: 'torin_forge_step',
            condition: {
              questId: 'blades_for_the_watch',
              status: 'in_progress',
              stepIndex: 1,
              requiresItems: [{ itemId: 'bronze_bar', quantity: 2 }]
            },
            effect: {
              advanceQuestId: 'blades_for_the_watch',
              deliverItems: [{ itemId: 'bronze_bar', quantity: 2 }]
            }
          },
          {
            id: 'remind_bars',
            label: 'What ore do I need for bronze?',
            nextNodeId: 'torin_ore_tip',
            condition: { questId: 'blades_for_the_watch', status: 'in_progress', stepIndex: 1 }
          },
          {
            id: 'deliver_dagger',
            label: 'I forged a blade for the watch.',
            nextNodeId: 'torin_complete',
            condition: {
              questId: 'blades_for_the_watch',
              status: 'in_progress',
              stepIndex: 2,
              requiresItems: [{ itemId: 'bronze_dagger', quantity: 1 }]
            },
            effect: {
              completeQuestId: 'blades_for_the_watch',
              deliverItems: [{ itemId: 'bronze_dagger', quantity: 1 }]
            }
          },
          {
            id: 'remind_dagger',
            label: 'What blade did you ask me to forge?',
            nextNodeId: 'torin_forge_step',
            condition: { questId: 'blades_for_the_watch', status: 'in_progress', stepIndex: 2 }
          },
          { id: 'torin_bye', label: 'Safe forging, Torin.', close: true }
        ]
      },
      torin_offer: {
        id: 'torin_offer',
        speaker: 'Torin',
        text: 'Aye. The old furnace needs bronze, melted from copper and tin ore. Bring me two bars when they cool.',
        choices: [
          {
            id: 'accept_blades',
            label: 'Leave the bronze to me.',
            nextNodeId: 'torin_ore_tip',
            effect: { startQuestId: 'blades_for_the_watch' }
          },
          { id: 'decline_blades', label: 'Not right now.', close: true }
        ]
      },
      torin_ore_tip: {
        id: 'torin_ore_tip',
        speaker: 'Torin',
        text: 'Each bronze bar takes copper ore and tin ore in the furnace. Bring me two bars when they cool.',
        choices: [{ id: 'close_tip', label: 'I will get to work.', close: true }]
      },
      torin_forge_step: {
        id: 'torin_forge_step',
        speaker: 'Torin',
        text: 'Good alloy! Now hammer a bronze dagger at the anvil. Present it to me for the watch rack.',
        choices: [{ id: 'close_forge', label: 'Back soon with the blade.', close: true }]
      },
      torin_complete: {
        id: 'torin_complete',
        speaker: 'Torin',
        text: 'Clean bevel and steady tang! Take these crowns and a pair of Iron Bars for your own kit.',
        choices: [{ id: 'close_t_done', label: 'Honored, Torin.', close: true }]
      }
    }
  },
  {
    id: 'aldric',
    name: 'Captain Aldric',
    title: 'Warden of Oakhaven',
    location: 'Keep Gatehouse',
    description: 'Commands the watch guarding the stone ramparts and northern road.',
    initialNodeId: 'aldric_root',
    nodes: {
      aldric_root: {
        id: 'aldric_root',
        speaker: 'Captain Aldric',
        text: 'Hold fast, citizen. Our dispatch rider never crossed the timber bridge from Whisperwood.',
        choices: [
          {
            id: 'start_whisperwood',
            label: 'I can investigate the Whisperwood Road.',
            nextNodeId: 'aldric_offer',
            condition: { questId: 'shadows_whisperwood', status: 'not_started' }
          },
          {
            id: 'remind_veylan',
            label: 'Where is Scout Veylan?',
            nextNodeId: 'aldric_veylan_hint',
            condition: { questId: 'shadows_whisperwood', status: 'in_progress', stepIndex: 0 }
          },
          {
            id: 'turnin_dispatch',
            label: 'I recovered the Sealed Dispatch from the road.',
            nextNodeId: 'aldric_complete',
            condition: {
              questId: 'shadows_whisperwood',
              status: 'in_progress',
              stepIndex: 2,
              requiresItems: [{ itemId: 'sealed_dispatch', quantity: 1 }]
            },
            effect: {
              completeQuestId: 'shadows_whisperwood',
              deliverItems: [{ itemId: 'sealed_dispatch', quantity: 1 }]
            }
          },
          {
            id: 'remind_dispatch',
            label: 'What should I bring back from Whisperwood?',
            nextNodeId: 'aldric_dispatch_hint',
            condition: { questId: 'shadows_whisperwood', status: 'in_progress', stepIndex: 2 }
          },
          {
            id: 'choose_law_branch',
            label: "I found a ledger on the King's Road — the Watch should have it.",
            nextNodeId: 'aldric_law_pledge',
            condition: {
              questId: 'kings_road_contraband',
              status: 'in_progress',
              stepIndex: 2,
              requiresItems: [{ itemId: 'corrupted_ledger', quantity: 1 }]
            },
            effect: {
              setQuestBranch: { questId: 'kings_road_contraband', branch: 'law' },
              advanceQuestId: 'kings_road_contraband'
            }
          },
          {
            id: 'turnin_ledger_law',
            label: 'Here is the Corrupted Ledger, Captain.',
            nextNodeId: 'aldric_law_complete',
            condition: {
              questId: 'kings_road_contraband',
              status: 'in_progress',
              stepIndex: 3,
              requiresBranch: 'law',
              requiresItems: [{ itemId: 'corrupted_ledger', quantity: 1 }]
            },
            effect: {
              completeQuestId: 'kings_road_contraband',
              deliverItems: [{ itemId: 'corrupted_ledger', quantity: 1 }]
            }
          },
          { id: 'aldric_bye', label: 'At your service, Captain.', close: true }
        ]
      },
      aldric_offer: {
        id: 'aldric_offer',
        speaker: 'Captain Aldric',
        text: 'Speak with Scout Veylan first—he tracked goblin bootprints past the crossroads. Clear the road and recover the Sealed Dispatch.',
        choices: [
          {
            id: 'accept_whisperwood',
            label: "I'll speak with Veylan immediately.",
            nextNodeId: 'aldric_veylan_hint',
            effect: { startQuestId: 'shadows_whisperwood' }
          },
          { id: 'decline_whisperwood', label: 'I need more preparation.', close: true }
        ]
      },
      aldric_veylan_hint: {
        id: 'aldric_veylan_hint',
        speaker: 'Captain Aldric',
        text: 'Veylan waits beside the gate arch. He will brief you on the raiders.',
        choices: [{ id: 'close_a_hint', label: 'Understood.', close: true }]
      },
      aldric_dispatch_hint: {
        id: 'aldric_dispatch_hint',
        speaker: 'Captain Aldric',
        text: 'Skeleton Archers picked up the fallen courier\'s satchel. Defeat them until you reclaim the Sealed Dispatch.',
        choices: [{ id: 'close_a_disp', label: 'I will recover it.', close: true }]
      },
      aldric_complete: {
        id: 'aldric_complete',
        speaker: 'Captain Aldric',
        text: 'The raven seal is unbroken! You have done Oakhaven a great service. Wear the Oakhaven Signet with honor.',
        choices: [{ id: 'close_a_done', label: 'For Oakhaven!', close: true }]
      },
      aldric_law_pledge: {
        id: 'aldric_law_pledge',
        speaker: 'Captain Aldric',
        text: 'You chose the Watch over coin? Wise judgment. Hand me the Corrupted Ledger so I can seal the indictments.',
        choices: [
          {
            id: 'deliver_ledger_now',
            label: 'Hand over the Corrupted Ledger now.',
            nextNodeId: 'aldric_law_complete',
            condition: {
              questId: 'kings_road_contraband',
              status: 'in_progress',
              stepIndex: 3,
              requiresBranch: 'law',
              requiresItems: [{ itemId: 'corrupted_ledger', quantity: 1 }]
            },
            effect: {
              completeQuestId: 'kings_road_contraband',
              deliverItems: [{ itemId: 'corrupted_ledger', quantity: 1 }]
            }
          },
          { id: 'close_a_pledge', label: 'I will return shortly.', close: true }
        ]
      },
      aldric_law_complete: {
        id: 'aldric_law_complete',
        speaker: 'Captain Aldric',
        text: 'Justice stands tall on the ramparts today. Take the Royal Seal Stamp, a Super Combat Potion, and the crown\'s reward.',
        choices: [{ id: 'close_a_law', label: 'Honor to Oakhaven.', close: true }]
      }
    }
  },
  {
    id: 'veylan',
    name: 'Veylan',
    title: 'Whisperwood Scout',
    location: 'Gate Archway',
    description: 'Tracks goblin warbands and undead pickets beyond the timber walls.',
    initialNodeId: 'veylan_root',
    nodes: {
      veylan_root: {
        id: 'veylan_root',
        speaker: 'Veylan',
        text: 'Keep your voice low. Arrows fly far when the mist settles over the pines.',
        choices: [
          {
            id: 'brief_veylan',
            label: 'Captain Aldric sent me for your report on the ambush.',
            nextNodeId: 'veylan_briefing',
            condition: { questId: 'shadows_whisperwood', status: 'in_progress', stepIndex: 0 },
            effect: { advanceQuestId: 'shadows_whisperwood' }
          },
          {
            id: 'veylan_progress',
            label: 'Any sign of the missing dispatch?',
            nextNodeId: 'veylan_hint_archers',
            condition: { questId: 'shadows_whisperwood', status: 'in_progress', stepIndex: 2 }
          },
          { id: 'veylan_bye', label: 'Stay sharp, Scout.', close: true }
        ]
      },
      veylan_briefing: {
        id: 'veylan_briefing',
        speaker: 'Veylan',
        text: 'A pack of goblin raiders holds the bend. Once their ambush breaks, hunt the Skeleton Archers for the Sealed Dispatch.',
        choices: [{ id: 'close_v_brief', label: 'I will clear the road.', close: true }]
      },
      veylan_hint_archers: {
        id: 'veylan_hint_archers',
        speaker: 'Veylan',
        text: 'The raiders are scattered. Take down Skeleton Archers until the Sealed Dispatch drops, then carry it straight to Aldric.',
        choices: [{ id: 'close_v_hint', label: 'Got it.', close: true }]
      }
    }
  },
  {
    id: 'mirabel',
    name: 'Lorekeeper Mirabel',
    title: 'Keeper of Seals',
    location: 'Keep Library',
    description: 'Preserves Eldorian star-charts, shrine bindings, and arcane chronicles.',
    initialNodeId: 'mirabel_root',
    nodes: {
      mirabel_root: {
        id: 'mirabel_root',
        speaker: 'Lorekeeper Mirabel',
        text: 'The flooded stones beneath the Sunken Shrine hum again, adventurer. Something wakes below the moss.',
        choices: [
          {
            id: 'start_shrine',
            label: 'What troubles the Sunken Shrine?',
            nextNodeId: 'mirabel_offer',
            condition: { questId: 'sunken_shrine', status: 'not_started' }
          },
          {
            id: 'start_reliquary',
            label: 'What can you tell me of the Sealed Reliquary?',
            nextNodeId: 'mirabel_reliquary_offer',
            condition: { questId: 'the_sealed_reliquary', status: 'not_started' },
            effect: { startQuestId: 'the_sealed_reliquary' }
          },
          {
            id: 'choose_scholar',
            label: '[Scholar · Magic 15] I will bind the ward with cosmic runes.',
            nextNodeId: 'mirabel_scholar_brief',
            condition: {
              questId: 'sunken_shrine',
              status: 'in_progress',
              stepIndex: 2,
              requiresSkill: { skill: 'magic', level: 15 }
            },
            effect: {
              setQuestBranch: { questId: 'sunken_shrine', branch: 'scholar' },
              advanceQuestId: 'sunken_shrine'
            }
          },
          {
            id: 'choose_warden',
            label: '[Warden] I will recover the Sunken Shrine Relic by steel.',
            nextNodeId: 'mirabel_warden_brief',
            condition: {
              questId: 'sunken_shrine',
              status: 'in_progress',
              stepIndex: 2
            },
            effect: {
              setQuestBranch: { questId: 'sunken_shrine', branch: 'warden' },
              advanceQuestId: 'sunken_shrine'
            }
          },
          {
            id: 'turnin_scholar',
            label: 'I brought air runes and cosmic runes to bind the shrine.',
            nextNodeId: 'mirabel_scholar_done',
            condition: {
              questId: 'sunken_shrine',
              status: 'in_progress',
              stepIndex: 3,
              requiresBranch: 'scholar',
              requiresItems: [
                { itemId: 'air_rune', quantity: 2 },
                { itemId: 'cosmic_rune', quantity: 2 }
              ]
            },
            effect: {
              completeQuestId: 'sunken_shrine',
              deliverItems: [
                { itemId: 'air_rune', quantity: 2 },
                { itemId: 'cosmic_rune', quantity: 2 }
              ]
            }
          },
          {
            id: 'turnin_warden',
            label: 'I claimed the Sunken Shrine Relic from the Frost Wraith.',
            nextNodeId: 'mirabel_warden_done',
            condition: {
              questId: 'sunken_shrine',
              status: 'in_progress',
              stepIndex: 3,
              requiresBranch: 'warden',
              requiresItems: [{ itemId: 'shrine_relic', quantity: 1 }]
            },
            effect: {
              completeQuestId: 'sunken_shrine',
              deliverItems: [{ itemId: 'shrine_relic', quantity: 1 }]
            }
          },
          {
            id: 'reliquary_remind',
            label: 'Remind me about the Sealed Reliquary.',
            nextNodeId: 'mirabel_reliquary_remind',
            condition: { questId: 'the_sealed_reliquary', status: 'in_progress', stepIndex: 1 }
          },
          {
            id: 'mirabel_remind',
            label: 'Remind me what the shrine needs.',
            nextNodeId: 'mirabel_hint',
            condition: { questId: 'sunken_shrine', status: 'in_progress' }
          },
          { id: 'mirabel_bye', label: 'Farewell, Lorekeeper.', close: true }
        ]
      },
      mirabel_offer: {
        id: 'mirabel_offer',
        speaker: 'Lorekeeper Mirabel',
        text: 'Drive off the dark cultist at the shrine entrance first. Then return here to decide whether to re-bind the seal with runes or remove the relic outright.',
        choices: [
          {
            id: 'accept_shrine',
            label: 'I will break the cultist guard.',
            nextNodeId: 'mirabel_hint',
            effect: { startQuestId: 'sunken_shrine' }
          },
          { id: 'decline_shrine', label: 'Not today.', close: true }
        ]
      },
      mirabel_scholar_brief: {
        id: 'mirabel_scholar_brief',
        speaker: 'Lorekeeper Mirabel',
        text: 'A scholar\'s touch! Gather air runes and cosmic runes so we may harmonize the ward safely.',
        choices: [{ id: 'close_m_sch', label: 'I will fetch the runes.', close: true }]
      },
      mirabel_warden_brief: {
        id: 'mirabel_warden_brief',
        speaker: 'Lorekeeper Mirabel',
        text: 'Bold and direct. Hunt a Frost Wraith inside the flooded vault, reclaim the Sunken Shrine Relic, and bring it to my desk.',
        choices: [{ id: 'close_m_war', label: 'I will claim the relic.', close: true }]
      },
      mirabel_scholar_done: {
        id: 'mirabel_scholar_done',
        speaker: 'Lorekeeper Mirabel',
        text: 'The runes settle like still water. Accept this Mystic Hat and our gratitude for preserving the ancient seal.',
        choices: [{ id: 'close_m_sdone', label: 'May the ward hold.', close: true }]
      },
      mirabel_warden_done: {
        id: 'mirabel_warden_done',
        speaker: 'Lorekeeper Mirabel',
        text: 'The astrolabe is silent at last. Take this Adamant Kiteshield from the keep armory—you earned every ounce of steel.',
        choices: [{ id: 'close_m_wdone', label: 'Glad to help.', close: true }]
      },
      mirabel_hint: {
        id: 'mirabel_hint',
        speaker: 'Lorekeeper Mirabel',
        text: 'Clear a dark cultist first, choose either the Scholar or Warden rite, and bring the required runes or relic back to me.',
        choices: [{ id: 'close_m_hint', label: 'Understood.', close: true }]
      },
      mirabel_reliquary_offer: {
        id: 'mirabel_reliquary_offer',
        speaker: 'Lorekeeper Mirabel',
        text:
          'The Sealed Reliquary was warded by three rites long forgotten. It hungers for an honest forged offering — a steel bar tempered at the keep’s own anvil. The ward yields only to the old passphrase spoken in order, and it rests where the King’s Road kneels to the Silverbrook, beside the mossy wayfarer ruin. Seek it without a waymark.',
        choices: [
          {
            id: 'accept_reliquary',
            label: 'I will seek the Sealed Reliquary.',
            close: true
          }
        ]
      },
      mirabel_reliquary_remind: {
        id: 'mirabel_reliquary_remind',
        speaker: 'Lorekeeper Mirabel',
        text:
          'A steel bar offered at the altar, the old passphrase in order, and the reliquary where the King’s Road dips to the river. Bram’s ledger in Dawnport may recall the passphrase.',
        choices: [{ id: 'close_m_rel', label: 'Understood.', close: true }]
      }
    }
  },
  {
    id: 'garrick',
    name: 'Merchant Garrick',
    title: 'Quartermaster',
    location: 'Market Stall',
    description: 'Trades tools, linen thread, feathers, and rare road shipments.',
    initialNodeId: 'garrick_root',
    nodes: {
      garrick_root: {
        id: 'garrick_root',
        speaker: 'Merchant Garrick',
        text: 'Prices swing sharp when bandits control the crossroads! Care to help clear my supply line?',
        choices: [
          {
            id: 'start_contraband',
            label: "What's happening on the King's Road?",
            nextNodeId: 'garrick_offer',
            condition: { questId: 'kings_road_contraband', status: 'not_started' }
          },
          {
            id: 'choose_broker_branch',
            label: '[Broker] I have the Corrupted Ledger — let us strike a private deal.',
            nextNodeId: 'garrick_broker_pledge',
            condition: {
              questId: 'kings_road_contraband',
              status: 'in_progress',
              stepIndex: 2,
              requiresItems: [{ itemId: 'corrupted_ledger', quantity: 1 }]
            },
            effect: {
              setQuestBranch: { questId: 'kings_road_contraband', branch: 'broker' },
              advanceQuestId: 'kings_road_contraband'
            }
          },
          {
            id: 'turnin_ledger_broker',
            label: 'Here is the Corrupted Ledger for your vault.',
            nextNodeId: 'garrick_broker_complete',
            condition: {
              questId: 'kings_road_contraband',
              status: 'in_progress',
              stepIndex: 3,
              requiresBranch: 'broker',
              requiresItems: [{ itemId: 'corrupted_ledger', quantity: 1 }]
            },
            effect: {
              completeQuestId: 'kings_road_contraband',
              deliverItems: [{ itemId: 'corrupted_ledger', quantity: 1 }]
            }
          },
          {
            id: 'garrick_remind',
            label: 'Where were the smugglers spotted?',
            nextNodeId: 'garrick_hint',
            condition: { questId: 'kings_road_contraband', status: 'in_progress' }
          },
          { id: 'garrick_bye', label: 'Good trading, Garrick.', close: true }
        ]
      },
      garrick_offer: {
        id: 'garrick_offer',
        speaker: 'Merchant Garrick',
        text: "Highway bandits seized my cargo ledger along the King's Road. Thin their numbers, grab the Corrupted Ledger, and bring it to me—or to Captain Aldric if you prefer stiff ceremony.",
        choices: [
          {
            id: 'accept_contraband',
            label: "I'll deal with the Highway Bandits.",
            nextNodeId: 'garrick_hint',
            effect: { startQuestId: 'kings_road_contraband' }
          },
          { id: 'decline_contraband', label: 'Maybe later.', close: true }
        ]
      },
      garrick_broker_pledge: {
        id: 'garrick_broker_pledge',
        speaker: 'Merchant Garrick',
        text: 'Smart merchant instinct! Pass that ledger quietly to my ledger-box and I will pay far better than royal praise.',
        choices: [
          {
            id: 'deliver_broker_now',
            label: 'Hand over the Corrupted Ledger to Garrick.',
            nextNodeId: 'garrick_broker_complete',
            condition: {
              questId: 'kings_road_contraband',
              status: 'in_progress',
              stepIndex: 3,
              requiresBranch: 'broker',
              requiresItems: [{ itemId: 'corrupted_ledger', quantity: 1 }]
            },
            effect: {
              completeQuestId: 'kings_road_contraband',
              deliverItems: [{ itemId: 'corrupted_ledger', quantity: 1 }]
            }
          },
          { id: 'close_g_pledge', label: 'Give me a moment.', close: true }
        ]
      },
      garrick_broker_complete: {
        id: 'garrick_broker_complete',
        speaker: 'Merchant Garrick',
        text: 'Pleasure doing business! 850 crowns, an Emerald Ring, and two Healing Draughts—all clean and square.',
        choices: [{ id: 'close_g_done', label: 'Fair deal.', close: true }]
      },
      garrick_hint: {
        id: 'garrick_hint',
        speaker: 'Merchant Garrick',
        text: 'Thin the highway bandits on the King\'s Road to recover the Corrupted Ledger, then decide between me and Captain Aldric.',
        choices: [{ id: 'close_g_hint', label: 'Understood.', close: true }]
      }
    }
  },
  {
    id: 'selene',
    name: 'Harbormaster Selene',
    title: 'Harbormaster of Dawnport',
    location: 'Dawnport Harbor',
    description: 'Oversees the eastern docks, merchant galleys, and the great harbor beacon.',
    initialNodeId: 'selene_root',
    nodes: {
      selene_root: {
        id: 'selene_root',
        speaker: 'Harbormaster Selene',
        text: 'Fair winds to you, traveler. You crossed Silverbrook Valley in good time—our eastern beacon has gone dark since the smugglers moved in.',
        choices: [
          {
            id: 'start_beacon',
            label: 'How can I help relight the Dawnport Beacon?',
            nextNodeId: 'selene_offer',
            condition: { questId: 'dawnport_beacon', status: 'not_started' }
          },
          {
            id: 'beacon_brief',
            label: 'I am ready to help the beacon crew.',
            nextNodeId: 'selene_supplies_hint',
            condition: { questId: 'dawnport_beacon', status: 'in_progress', stepIndex: 0 },
            effect: { advanceQuestId: 'dawnport_beacon' }
          },
          {
            id: 'turnin_beacon',
            label: 'The coast smugglers on the eastern road are defeated.',
            nextNodeId: 'selene_complete',
            condition: {
              questId: 'dawnport_beacon',
              status: 'in_progress',
              stepIndex: 2,
              requiresKills: { enemyId: 'coast_smuggler', count: 2 }
            },
            effect: { completeQuestId: 'dawnport_beacon' }
          },
          {
            id: 'remind_beacon',
            label: 'Remind me what the beacon needs.',
            nextNodeId: 'selene_supplies_hint',
            condition: { questId: 'dawnport_beacon', status: 'in_progress' }
          },
          { id: 'selene_bye', label: 'Fair winds, Harbormaster.', close: true }
        ]
      },
      selene_offer: {
        id: 'selene_offer',
        speaker: 'Harbormaster Selene',
        text: 'Find Innkeeper Bram at The Gilded Anchor just off the fountain plaza with oak logs and cooked chicken for the beacon crew, then clear coast smugglers threatening our harbor road.',
        choices: [
          {
            id: 'accept_beacon',
            label: 'I will see the beacon lit.',
            nextNodeId: 'selene_supplies_hint',
            effect: { startQuestId: 'dawnport_beacon' }
          },
          { id: 'decline_beacon', label: 'Not right now.', close: true }
        ]
      },
      selene_supplies_hint: {
        id: 'selene_supplies_hint',
        speaker: 'Harbormaster Selene',
        text: 'Find Innkeeper Bram at The Gilded Anchor just off the fountain plaza with oak logs and cooked chicken, then clear coast smugglers.',
        choices: [{ id: 'close_s_hint', label: 'On it.', close: true }]
      },
      selene_complete: {
        id: 'selene_complete',
        speaker: 'Harbormaster Selene',
        text: 'The beacon blazes bright across the eastern sea! Take these crowns and freshly boiled lobsters with Dawnport\'s gratitude.',
        choices: [{ id: 'close_s_done', label: 'Glad to help.', close: true }]
      }
    }
  },
  {
    id: 'bram',
    name: 'Innkeeper Bram',
    title: 'Keeper of The Gilded Anchor',
    location: 'Dawnport Harbor',
    description: 'Serves hearty sea fare and keeps the harbor tavern hearth roaring.',
    initialNodeId: 'bram_root',
    nodes: {
      bram_root: {
        id: 'bram_root',
        speaker: 'Innkeeper Bram',
        text: 'Pull up a stool! The Gilded Anchor hearth is always warm for travelers off the Silverbrook road.',
        choices: [
          {
            id: 'deliver_beacon_supplies',
            label: 'Selene sent supplies for the beacon crew.',
            nextNodeId: 'bram_thanks',
            condition: {
              questId: 'dawnport_beacon',
              status: 'in_progress',
              stepIndex: 1,
              requiresItems: [
                { itemId: 'oak_logs', quantity: 2 },
                { itemId: 'cooked_chicken', quantity: 2 }
              ]
            },
            effect: {
              advanceQuestId: 'dawnport_beacon',
              deliverItems: [
                { itemId: 'oak_logs', quantity: 2 },
                { itemId: 'cooked_chicken', quantity: 2 }
              ]
            }
          },
          {
            id: 'reliquary_ledger',
            label: 'Does your ledger mention a sealed reliquary?',
            nextNodeId: 'bram_reliquary_ledger',
            condition: {
              questId: 'the_sealed_reliquary',
              status: 'in_progress',
              stepIndex: 1
            },
            effect: { advanceQuestId: 'the_sealed_reliquary' }
          },
          {
            id: 'reliquary_remind',
            label: 'What was that old order again?',
            nextNodeId: 'bram_reliquary_remind',
            condition: { questId: 'the_sealed_reliquary', status: 'in_progress', stepIndex: 2 }
          },
          { id: 'bram_bye', label: 'Thanks, Bram.', close: true }
        ]
      },
      bram_thanks: {
        id: 'bram_thanks',
        speaker: 'Innkeeper Bram',
        text: 'Much obliged! The crew will carry this timber straight up the lighthouse. Now clear coast smugglers and report back to Selene.',
        choices: [{ id: 'close_b_done', label: 'Will do.', close: true }]
      },
      bram_reliquary_ledger: {
        id: 'bram_reliquary_ledger',
        speaker: 'Innkeeper Bram',
        text:
          'Aye, I remember an entry. The reliquary seal answers only to the old order spoken aloud: iron before oak, seal before storm. Say it in that order, or the door stays shut. And bring a steel bar — the reliquary hungers for forged steel.',
        choices: [{ id: 'close_b_rel', label: 'Iron before oak.', close: true }]
      },
      bram_reliquary_remind: {
        id: 'bram_reliquary_remind',
        speaker: 'Innkeeper Bram',
        text:
          'The ledger is clear: iron before oak, seal before storm. Speak it in that order at the sealed door, with a steel bar in hand.',
        choices: [{ id: 'close_b_rel2', label: 'Got it.', close: true }]
      }
    }
  },
  {
    id: 'corin',
    name: 'Master Artisan Corin',
    title: 'Guildmaster of Dawnport',
    location: 'Dawnport Harbor',
    description: 'Forges blackened guard armor and guides the Artisans\' Guildhall.',
    initialNodeId: 'corin_root',
    nodes: {
      corin_root: {
        id: 'corin_root',
        speaker: 'Master Artisan Corin',
        text: 'Welcome to the Artisans\' Guildhall. Our blast furnace turns out the finest black-iron plate on the eastern coast.',
        choices: [
          {
            id: 'start_charter',
            label: 'Do you have work for the Guild Charter?',
            nextNodeId: 'corin_offer',
            condition: { questId: 'harbor_guild_charter', status: 'not_started' }
          },
          {
            id: 'charter_brief',
            label: 'I am ready to help with the Guild Charter.',
            nextNodeId: 'corin_hint',
            condition: { questId: 'harbor_guild_charter', status: 'in_progress', stepIndex: 0 },
            effect: { advanceQuestId: 'harbor_guild_charter' }
          },
          {
            id: 'deliver_charter_mats',
            label: 'Here are hides and steel bars.',
            nextNodeId: 'corin_highwaymen',
            condition: {
              questId: 'harbor_guild_charter',
              status: 'in_progress',
              stepIndex: 1,
              requiresItems: [
                { itemId: 'cowhide', quantity: 2 },
                { itemId: 'steel_bar', quantity: 2 }
              ]
            },
            effect: {
              advanceQuestId: 'harbor_guild_charter',
              deliverItems: [
                { itemId: 'cowhide', quantity: 2 },
                { itemId: 'steel_bar', quantity: 2 }
              ]
            }
          },
          {
            id: 'turnin_charter',
            label: 'The road is clear of highwaymen.',
            nextNodeId: 'corin_complete',
            condition: {
              questId: 'harbor_guild_charter',
              status: 'in_progress',
              stepIndex: 2,
              requiresKills: { enemyId: 'road_highwayman', count: 2 }
            },
            effect: { completeQuestId: 'harbor_guild_charter' }
          },
          {
            id: 'remind_charter',
            label: 'What did the Guild Charter require?',
            nextNodeId: 'corin_hint',
            condition: { questId: 'harbor_guild_charter', status: 'in_progress' }
          },
          { id: 'corin_bye', label: 'Keep the forge hot, Corin.', close: true }
        ]
      },
      corin_offer: {
        id: 'corin_offer',
        speaker: 'Master Artisan Corin',
        text: 'Bring me cowhides and steel bars so we can fit out the harbor watch, then clear road highwaymen off Silverbrook Road.',
        choices: [
          {
            id: 'accept_charter',
            label: 'I will fulfill the charter.',
            nextNodeId: 'corin_hint',
            effect: { startQuestId: 'harbor_guild_charter' }
          },
          { id: 'decline_charter', label: 'Maybe later.', close: true }
        ]
      },
      corin_hint: {
        id: 'corin_hint',
        speaker: 'Master Artisan Corin',
        text: 'Deliver cowhides and steel bars, then clear road highwaymen along Silverbrook Road.',
        choices: [{ id: 'close_c_hint', label: 'Understood.', close: true }]
      },
      corin_highwaymen: {
        id: 'corin_highwaymen',
        speaker: 'Master Artisan Corin',
        text: 'Fine hide and clean steel! Now clear road highwaymen from Silverbrook Road so our caravans can move freely.',
        choices: [{ id: 'close_c_step', label: 'I will clear the road.', close: true }]
      },
      corin_complete: {
        id: 'corin_complete',
        speaker: 'Master Artisan Corin',
        text: 'The Guild Charter is fulfilled! Accept these crowns and a forged Black Sword crafted right here in Dawnport.',
        choices: [{ id: 'close_c_done', label: 'Thank you, Corin.', close: true }]
      }
    }
  },
  {
    id: 'dawnport_market_woman',
    name: 'Market Woman',
    title: 'Townsfolk',
    location: 'Harbor Market',
    description: 'A Dawnport townsfolk going about their day.',
    initialNodeId: 'dawnport_market_woman_root',
    nodes: {
      dawnport_market_woman_root: {
        id: 'dawnport_market_woman_root',
        speaker: 'Market Woman',
        text: 'The market\'s busy today. Fresh fish from the pier, warm bread from the bakery—what can I tell you?',
        choices: [{ id: 'close_mw', label: 'Farewell.', close: true }]
      }
    }
  },
  {
    id: 'dawnport_fishmonger',
    name: 'Fishmonger',
    title: 'Harbor Market',
    location: 'Harbor Market',
    description: 'Sells the day\'s catch from the Dawnport pier.',
    initialNodeId: 'dawnport_fishmonger_root',
    nodes: {
      dawnport_fishmonger_root: {
        id: 'dawnport_fishmonger_root',
        speaker: 'Fishmonger',
        text: 'Fresh shrimp, trout, salmon and lobster, straight off the east pier. Need anything for the pot?',
        choices: [{ id: 'close_fm', label: 'Maybe later.', close: true }]
      }
    }
  },
  {
    id: 'dawnport_baker',
    name: 'Baker',
    title: 'Townsfolk',
    location: 'Harbor Market',
    description: 'Bakes bread at the market ovens.',
    initialNodeId: 'dawnport_baker_root',
    nodes: {
      dawnport_baker_root: {
        id: 'dawnport_baker_root',
        speaker: 'Baker',
        text: 'Just pulled a batch from the oven. Smells like home, doesn\'t it?',
        choices: [{ id: 'close_bk', label: 'Smells wonderful.', close: true }]
      }
    }
  },
  {
    id: 'dawnport_dockworker_1',
    name: 'Dockworker',
    title: 'Harbor Dock',
    location: 'East Quay',
    description: 'Loads and unloads merchant ships at the Dawnport pier.',
    initialNodeId: 'dawnport_dockworker_1_root',
    nodes: {
      dawnport_dockworker_1_root: {
        id: 'dawnport_dockworker_1_root',
        speaker: 'Dockworker',
        text: 'Another galley come in with the tide. These crates won\'t unload themselves.',
        choices: [{ id: 'close_dw1', label: 'Hard at it, I see.', close: true }]
      }
    }
  },
  {
    id: 'dawnport_dockworker_2',
    name: 'Dockworker',
    title: 'Harbor Dock',
    location: 'East Quay',
    description: 'Loads and unloads merchant ships at the Dawnport pier.',
    initialNodeId: 'dawnport_dockworker_2_root',
    nodes: {
      dawnport_dockworker_2_root: {
        id: 'dawnport_dockworker_2_root',
        speaker: 'Dockworker',
        text: 'Watch your step on the planks—sea spray makes them slick.',
        choices: [{ id: 'close_dw2', label: 'I will.', close: true }]
      }
    }
  },
  {
    id: 'dawnport_guard_market',
    name: 'City Guard',
    title: 'Dawnport Watch',
    location: 'Harbor Market',
    description: 'Keeps the peace around the market square.',
    initialNodeId: 'dawnport_guard_market_root',
    nodes: {
      dawnport_guard_market_root: {
        id: 'dawnport_guard_market_root',
        speaker: 'City Guard',
        text: 'Move along, citizen. The market stays orderly under the Watch.',
        choices: [{ id: 'close_gm', label: 'Yes, sir.', close: true }]
      }
    }
  },
  {
    id: 'dawnport_guard_docks',
    name: 'City Guard',
    title: 'Dawnport Watch',
    location: 'East Quay',
    description: 'Guards the harbor gate and pier approaches.',
    initialNodeId: 'dawnport_guard_docks_root',
    nodes: {
      dawnport_guard_docks_root: {
        id: 'dawnport_guard_docks_root',
        speaker: 'City Guard',
        text: 'The pier gate is open to honest traders. Smugglers keep clear.',
        choices: [{ id: 'close_gd', label: 'Understood.', close: true }]
      }
    }
  },
  {
    id: 'dawnport_guard_keep',
    name: 'City Guard',
    title: 'Dawnport Watch',
    location: 'Upper Keep',
    description: 'Guards the north gate and keep grounds.',
    initialNodeId: 'dawnport_guard_keep_root',
    nodes: {
      dawnport_guard_keep_root: {
        id: 'dawnport_guard_keep_root',
        speaker: 'City Guard',
        text: 'The keep stands firm. Nothing gets past the Watch on the ramparts.',
        choices: [{ id: 'close_gk', label: 'Safe travels.', close: true }]
      }
    }
  }
  ,
  {
    id: 'guard_caelum',
    name: 'Sergeant Caelum',
    title: 'Keep Gate Guard',
    location: 'Oakhaven Keep Gatehouse',
    description: 'A stern gate guard, sworn to the watch on King\'s Road.',
    initialNodeId: 'guard_caelum_root',
    nodes: {
      guard_caelum_root: {
        id: 'guard_caelum_root',
        speaker: 'Sergeant Caelum',
        text: 'Hold the gate, citizen. The King\'s Road runs south from here to Dawnport, and the watch keeps it clear of trouble.',
        choices: [
          { id: 'close_caelum', label: 'Safe watch, Sergeant.', close: true }
        ]
      }
    }
  },
  {
    id: 'guard_brenna',
    name: 'Guard Brenna',
    title: 'Keep Gate Guard',
    location: 'Oakhaven Keep Gatehouse',
    description: 'A vigilant keeper of the gatehouse.',
    initialNodeId: 'guard_brenna_root',
    nodes: {
      guard_brenna_root: {
        id: 'guard_brenna_root',
        speaker: 'Guard Brenna',
        text: 'Travellers from Dawnport are welcome at Oakhaven Keep. Keep your blade sheathed and your manners civil.',
        choices: [
          { id: 'close_brenna', label: 'Understood.', close: true }
        ]
      }
    }
  },
  {
    id: 'villager_martha',
    name: 'Martha',
    title: 'Townsfolk',
    location: 'Oakhaven Keep Market',
    description: 'A keep townsfolk, on her way between the Bank corner and the market stalls.',
    initialNodeId: 'villager_martha_root',
    nodes: {
      villager_martha_root: {
        id: 'villager_martha_root',
        speaker: 'Martha',
        text: 'The Bank corner moved to the guildhall square, and the market stalls are buzzing. Dawnport traders bring fine cloth up King\'s Road.',
        choices: [
          { id: 'close_martha', label: 'Thanks, Martha.', close: true }
        ]
      }
    }
  },
  {
    id: 'villager_hob',
    name: 'Hob',
    title: 'Townsfolk',
    location: 'Oakhaven Keep Market',
    description: 'A local, humming a tune heard along King\'s Road.',
    initialNodeId: 'villager_hob_root',
    nodes: {
      villager_hob_root: {
        id: 'villager_hob_root',
        speaker: 'Hob',
        text: 'I hear the Dawnport harbor smells of salt and fresh bread. One day I\'ll walk the whole King\'s Road and see it myself.',
        choices: [
          { id: 'close_hob', label: 'Safe travels.', close: true }
        ]
      }
    }
  },
  {
    id: 'noble_isolde',
    name: 'Lady Isolde',
    title: 'Noblewoman',
    location: 'Oakhaven Keep Fountain Plaza',
    description: 'A noblewoman of Oakhaven Keep.',
    initialNodeId: 'noble_isolde_root',
    nodes: {
      noble_isolde_root: {
        id: 'noble_isolde_root',
        speaker: 'Lady Isolde',
        text: 'The fountain plaza is the heart of the keep. From here, King\'s Road runs north to the wilds and south to Dawnport\'s harbor.',
        choices: [
          { id: 'close_isolde', label: 'A lovely place.', close: true }
        ]
      }
    }
  },
  {
    id: 'apprentice_toby',
    name: 'Toby',
    title: "Blacksmith's Apprentice",
    location: 'Oakhaven Keep Smithy',
    description: 'Torin\'s apprentice, ferrying iron between the anvil and the furnace.',
    initialNodeId: 'apprentice_toby_root',
    nodes: {
      apprentice_toby_root: {
        id: 'apprentice_toby_root',
        speaker: 'Toby',
        text: 'Master Torin says the best steel is forged with patience. I carry ore from the furnace to the anvil all day long.',
        choices: [
          { id: 'close_toby', label: 'Keep at it.', close: true }
        ]
      }
    }
  },
  {
    id: 'squire_pip',
    name: 'Pip',
    title: 'Squire',
    location: 'Oakhaven Keep Training Yard',
    description: 'A young squire drilling by the training dummies.',
    initialNodeId: 'squire_pip_root',
    nodes: {
      squire_pip_root: {
        id: 'squire_pip_root',
        speaker: 'Pip',
        text: 'Captain Aldric drills us hard. One day I\'ll march the King\'s Road to Dawnport and prove my worth.',
        choices: [
          { id: 'close_pip', label: 'Train hard, Pip.', close: true }
        ]
      }
    }
  },
  {
    id: 'crier_doran',
    name: 'Doran',
    title: 'Town Crier',
    location: 'Oakhaven Keep Square',
    description: 'The keep\'s crier, calling news from Eldoria, King\'s Road and Dawnport.',
    initialNodeId: 'crier_doran_root',
    nodes: {
      crier_doran_root: {
        id: 'crier_doran_root',
        speaker: 'Doran',
        text: 'Hear ye! Eldoria\'s roads are busy, King\'s Road caravans roll south to Dawnport, and the keep stands strong!',
        choices: [
          { id: 'close_doran', label: 'Thanks, crier.', close: true }
        ]
      }
    }
  }

];

export function getQuestDef(id: string): QuestDef | undefined {
  return QUESTS_DATA.find((q) => q.id === id);
}

export function getNpcDef(id: string): NpcDef | undefined {
  return NPCS_DATA.find((n) => n.id === id);
}
