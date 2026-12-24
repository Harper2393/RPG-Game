import { NpcDef, QuestDef } from '../engine/types';

export const QUESTS_DATA: readonly QuestDef[] = [
  {
    id: 'hearth_of_oakhaven',
    title: 'Hearth of Oakhaven',
    summary:
      'Elara the Hearthkeeper needs firewood and cooked shrimp to keep the keep watch fed through the chilly evening.',
    giverNpcId: 'elara',
    steps: [
      {
        stepIndex: 0,
        title: 'Speak with Elara',
        description: 'Meet Elara by the courtyard hearth to accept her request.',
        objectives: [{ kind: 'talk', npcId: 'elara', label: 'Speak with Elara' }],
        completeOnNpcId: 'elara'
      },
      {
        stepIndex: 1,
        title: 'Gather Kindling & Provisions',
        description: 'Chop 2 Logs from the Courtyard Pine and cook 2 Shrimp over the hearth.',
        objectives: [
          {
            kind: 'items',
            items: [
              { itemId: 'normal_logs', quantity: 2 },
              { itemId: 'cooked_shrimp', quantity: 2 }
            ],
            consumeOnComplete: true,
            label: 'Deliver 2 Logs & 2 Cooked Shrimp'
          }
        ],
        completeOnNpcId: 'elara'
      },
      {
        stepIndex: 2,
        title: 'Clear the Granary Cellar',
        description: 'Drive off 2 Field Rats gnawing at the stored grain.',
        objectives: [
          { kind: 'kill', enemyId: 'field_rat', count: 2, label: 'Defeat 2 Field Rats' }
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
      'Master Smith Torin is short on tempered metal for the gatehouse guards. Smelt bronze and forge a fresh dagger.',
    giverNpcId: 'torin',
    steps: [
      {
        stepIndex: 0,
        title: 'Report to Torin',
        description: 'Find Torin at the Oakhaven forge and learn what the militia lacks.',
        objectives: [{ kind: 'talk', npcId: 'torin', label: 'Speak with Torin' }],
        completeOnNpcId: 'torin'
      },
      {
        stepIndex: 1,
        title: 'Smelt Bronze Ingots',
        description: 'Mine copper and tin ore, then smelt 2 Bronze Bars for the anvil.',
        objectives: [
          {
            kind: 'items',
            items: [{ itemId: 'bronze_bar', quantity: 2 }],
            consumeOnComplete: true,
            label: 'Deliver 2 Bronze Bars'
          }
        ],
        completeOnNpcId: 'torin'
      },
      {
        stepIndex: 2,
        title: 'Forge a Sidearm',
        description: 'Hammer a Bronze Dagger on the anvil and present it to Torin.',
        objectives: [
          {
            kind: 'items',
            items: [{ itemId: 'bronze_dagger', quantity: 1 }],
            consumeOnComplete: true,
            label: 'Deliver 1 Bronze Dagger'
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
      'Captain Aldric has lost contact with a supply caravan. Meet Scout Veylan, thin the goblin ambush, and recover the Sealed Dispatch.',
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
        description: 'Slay 2 Goblin Raiders threatening the Whisperwood Road.',
        objectives: [
          {
            kind: 'kill',
            enemyId: 'goblin_raider',
            count: 2,
            label: 'Defeat 2 Goblin Raiders'
          }
        ]
      },
      {
        stepIndex: 2,
        title: 'Recover the Sealed Dispatch',
        description:
          'Defeat Skeleton Archers along the road until you reclaim the Sealed Dispatch, then return it to Captain Aldric.',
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
            label: 'I brought the 2 Logs and 2 Cooked Shrimp.',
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
            label: 'The Field Rats in the granary are dealt with.',
            nextNodeId: 'elara_complete',
            condition: {
              questId: 'hearth_of_oakhaven',
              status: 'in_progress',
              stepIndex: 2,
              requiresKills: { enemyId: 'field_rat', count: 2 }
            },
            effect: { completeQuestId: 'hearth_of_oakhaven' }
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
        text: 'Indeed I do! Gather 2 Logs from the pines and grill 2 Cooked Shrimp over the hearth. Bring them here when you are ready.',
        choices: [
          {
            id: 'accept_hearth',
            label: "I'll fetch the wood and shrimp right away.",
            nextNodeId: 'elara_accepted',
            effect: { startQuestId: 'hearth_of_oakhaven' }
          },
          { id: 'decline_hearth', label: 'Maybe later.', close: true }
        ]
      },
      elara_accepted: {
        id: 'elara_accepted',
        speaker: 'Elara',
        text: 'Blessings upon you. Return to me once you carry 2 Logs and 2 Cooked Shrimp.',
        choices: [{ id: 'close_ok', label: 'On it.', close: true }]
      },
      elara_remind_items: {
        id: 'elara_remind_items',
        speaker: 'Elara',
        text: 'I still need 2 Logs and 2 Cooked Shrimp to keep the kettle simmering.',
        choices: [{ id: 'close_remind', label: 'Understood.', close: true }]
      },
      elara_rats: {
        id: 'elara_rats',
        speaker: 'Elara',
        text: 'Thank you for the provisions! One last trouble: defeat 2 Field Rats prowling the granary cellar, then tell me it is clear.',
        choices: [{ id: 'close_rats', label: "I'll clear the cellar.", close: true }]
      },
      elara_complete: {
        id: 'elara_complete',
        speaker: 'Elara',
        text: 'The granary is safe and the soup smells divine. Take these coins and trout with the keep’s gratitude.',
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
            label: 'Here are 2 Bronze Bars.',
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
            label: 'I forged a Bronze Dagger for the watch.',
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
        text: 'Aye. Smelt 2 Bronze Bars from copper and tin ore, then bring them back to prove you know the bellows.',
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
        text: 'Each Bronze Bar takes 1 Copper Ore and 1 Tin Ore in the furnace. Bring me 2 bars when they cool.',
        choices: [{ id: 'close_tip', label: 'I will get to work.', close: true }]
      },
      torin_forge_step: {
        id: 'torin_forge_step',
        speaker: 'Torin',
        text: 'Good alloy! Now smelt another bar and forge 1 Bronze Dagger at the anvil. Present it to me for the watch rack.',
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
        text: 'Skeleton Archers picked up the fallen courier’s satchel. Defeat them until you reclaim the Sealed Dispatch.',
        choices: [{ id: 'close_a_disp', label: 'I will recover it.', close: true }]
      },
      aldric_complete: {
        id: 'aldric_complete',
        speaker: 'Captain Aldric',
        text: 'The raven seal is unbroken! You have done Oakhaven a great service. Wear the Oakhaven Signet with honor.',
        choices: [{ id: 'close_a_done', label: 'For Oakhaven!', close: true }]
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
        text: 'A pack of Goblin Raiders holds the bend—clear 2 of them first. Once their ambush breaks, hunt the Skeleton Archers for the Sealed Dispatch.',
        choices: [{ id: 'close_v_brief', label: 'I will clear the road.', close: true }]
      },
      veylan_hint_archers: {
        id: 'veylan_hint_archers',
        speaker: 'Veylan',
        text: 'The raiders are scattered. Take down Skeleton Archers until the Sealed Dispatch drops, then carry it straight to Aldric.',
        choices: [{ id: 'close_v_hint', label: 'Got it.', close: true }]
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
