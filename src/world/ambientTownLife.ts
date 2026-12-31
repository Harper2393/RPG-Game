import * as THREE from 'three';
import type { ProceduralTextureLibrary } from '../renderer/ProceduralTextures';
import type { SceneInteraction } from '../renderer/SceneShell';

export interface AmbientTownLifeContext {
  scene: THREE.Scene;
  textures: ProceduralTextureLibrary;
  getSurfaceY: (x: number, z: number) => number;
  addContactShadow: (getX: () => number, getZ: () => number, scale: number) => void;
  registerInteractive: (object: THREE.Object3D, interaction: SceneInteraction) => void;
  spawnAmbientNpc: (spec: {
    id: string;
    name: string;
    title: string;
    x: number;
    z: number;
    robe: string;
    trim: string;
    district: 'market' | 'docks' | 'artisan' | 'keep';
    speed: number;
    radius: number;
    phase: number;
  }) => { root: THREE.Group } | void;
}

interface TownNpcConfig {
  id: string;
  name: string;
  title: string;
  x: number;
  z: number;
  robe: string;
  trim: string;
  speed: number;
  radius: number;
  phase: number;
  examine: string;
}

const OAKHAVEN_TOWN_NPCS: TownNpcConfig[] = [
  // 2 armored Keep Gate Guards — patrol the gatehouse <-> fountain plaza approach.
  {
    id: 'guard_caelum',
    name: 'Sergeant Caelum',
    title: 'Keep Gate Guard',
    x: 0,
    z: -8,
    robe: '#2f241d',
    trim: '#bcc6d4',
    speed: 1.6,
    radius: 9,
    phase: 0,
    examine: 'A stern gate guard of Oakhaven Keep, sworn to the watch on King\'s Road.'
  },
  {
    id: 'guard_brenna',
    name: 'Guard Brenna',
    title: 'Keep Gate Guard',
    x: 0,
    z: -8,
    robe: '#2f241d',
    trim: '#bcc6d4',
    speed: 1.4,
    radius: 9,
    phase: 2.5,
    examine: 'A vigilant keeper of the gatehouse, greeting travellers from Dawnport and beyond.'
  },
  // 2 Townsfolk — stroll between the relocated Bank corner and the market stalls.
  {
    id: 'villager_martha',
    name: 'Martha',
    title: 'Townsfolk',
    x: -13,
    z: -9,
    robe: '#9f4f2f',
    trim: '#e7c9a9',
    speed: 1.2,
    radius: 5,
    phase: 0,
    examine: 'A keep townsfolk, on her way between the Bank corner and the market stalls.'
  },
  {
    id: 'villager_hob',
    name: 'Hob',
    title: 'Townsfolk',
    x: -14,
    z: -10,
    robe: '#475569',
    trim: '#e0b96e',
    speed: 1.1,
    radius: 5,
    phase: 2,
    examine: 'A local, humming a tune heard along King\'s Road from Dawnport.'
  },
  // 1 Noblewoman — near the central fountain.
  {
    id: 'noble_isolde',
    name: 'Lady Isolde',
    title: 'Noblewoman',
    x: 2.5,
    z: 3.5,
    robe: '#5b21b6',
    trim: '#ddd6fe',
    speed: 0.6,
    radius: 2.5,
    phase: 0,
    examine: 'A noblewoman of Oakhaven Keep, pausing by the central fountain.'
  },
  // 1 Blacksmith Apprentice — walking between the anvil and the furnace.
  {
    id: 'apprentice_toby',
    name: 'Toby',
    title: "Blacksmith's Apprentice",
    x: 10,
    z: 6,
    robe: '#7c2d12',
    trim: '#fbbf24',
    speed: 1.0,
    radius: 3,
    phase: 0,
    examine: 'Torin\'s apprentice, ferrying iron between the anvil and the furnace.'
  },
  // 1 Squire — near the wooden training dummies.
  {
    id: 'squire_pip',
    name: 'Pip',
    title: 'Squire',
    x: 12,
    z: -10.5,
    robe: '#1d4ed8',
    trim: '#eab308',
    speed: 0.7,
    radius: 3,
    phase: 1,
    examine: 'A young squire drilling by the training dummies of the keep yard.'
  },
  // 1 Town Crier — announcing Eldoria rumors near the square.
  {
    id: 'crier_doran',
    name: 'Doran',
    title: 'Town Crier',
    x: -2.5,
    z: 2.5,
    robe: '#155e75',
    trim: '#67e8f9',
    speed: 0.8,
    radius: 2.5,
    phase: 1.5,
    examine: 'The keep\'s crier, calling news from Eldoria, King\'s Road and Dawnport.'
  }
];

export function buildAmbientTownLife(ctx: AmbientTownLifeContext): void {
  const { addContactShadow, registerInteractive, spawnAmbientNpc } = ctx;

  for (const cfg of OAKHAVEN_TOWN_NPCS) {
    const spec = {
      id: cfg.id,
      name: cfg.name,
      title: cfg.title,
      x: cfg.x,
      z: cfg.z,
      robe: cfg.robe,
      trim: cfg.trim,
      district: 'keep' as const,
      speed: cfg.speed,
      radius: cfg.radius,
      phase: cfg.phase
    };

    const rig = spawnAmbientNpc(spec);
    if (!rig) continue;

    addContactShadow(() => rig.root.position.x, () => rig.root.position.z, 0.5);
    registerInteractive(rig.root, {
      type: 'npc',
      id: cfg.id,
      name: cfg.name,
      examine: cfg.examine
    });
  }
}