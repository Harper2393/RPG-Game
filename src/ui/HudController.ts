import { soundEffects } from '../audio/SoundEffects';
import { ENEMIES_DATA, getEnemyDef } from '../data/enemiesData';
import { NPCS_DATA } from '../data/questsData';
import { SHOPS_DATA, getShopDef } from '../data/shopsData';
import {
  COOKING_RECIPES_DATA,
  CRAFTING_RECIPES_DATA,
  GATHERING_NODES_DATA,
  SMITHING_RECIPES_DATA,
  SPELLS_DATA,
  getCookingRecipeDef,
  getCraftingRecipeDef,
  getGatheringNodeDef,
  getSmithingRecipeDef
} from '../data/skillsData';
import { getEquipmentBonuses } from '../engine/equipment';
import { GameEngine } from '../engine/game';
import { countItem, getItemDef } from '../engine/items';
import { loadGame, resetSave, saveGame } from '../engine/persistence';
import { DialogueView } from '../engine/quests';
import { getShopBuyPrice, getShopSellPrice } from '../engine/shop';
import {
  ALL_SKILLS,
  BoostableSkillId,
  CombatStyle,
  EQUIPMENT_SLOTS,
  EquipmentSlot,
  GameState,
  SpellId,
  StorageLike
} from '../engine/types';
import { calculateCombatLevel, levelProgress, xpToNextLevel } from '../engine/xp';
import { isPortraitViewport } from '../platform/orientation';

export type RightPanelTab = 'inventory' | 'skills' | 'quests' | 'equipment';
export type ActivityTab = 'combat' | 'gather' | 'artisan' | 'town';
export type ArtisanSubTab = 'cooking' | 'smithing' | 'crafting';
export type TownSubTab = 'npcs' | 'shops';

export interface HudOptions {
  root: HTMLElement;
  engine: GameEngine;
  storage: StorageLike;
  onStateSync?: (state: GameState) => void;
  stageMount?: (stageEl: HTMLElement) => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const COMBAT_STYLES: readonly { id: CombatStyle; label: string }[] = [
  { id: 'accurate', label: 'Accurate' },
  { id: 'aggressive', label: 'Aggressive' },
  { id: 'defensive', label: 'Defensive' },
  { id: 'controlled', label: 'Controlled' },
  { id: 'ranged_accurate', label: 'Ranged' },
  { id: 'longrange', label: 'Longrange' },
  { id: 'magic_autocast', label: 'Magic' }
];

const SLOT_LABELS: Record<EquipmentSlot, string> = {
  head: 'Head',
  cape: 'Cape',
  body: 'Body',
  legs: 'Legs',
  weapon: 'Weapon',
  shield: 'Shield',
  ammo: 'Ammo',
  ring: 'Ring'
};

const BOOSTABLE_SET = new Set<string>(['attack', 'strength', 'defence', 'ranged', 'magic']);

export class HudController {
  private readonly root: HTMLElement;
  private readonly engine: GameEngine;
  private readonly storage: StorageLike;
  private readonly onStateSync?: (state: GameState) => void;

  private activeRightTab: RightPanelTab = 'inventory';
  private activeActivityTab: ActivityTab = 'combat';
  private activeArtisanSubTab: ArtisanSubTab = 'cooking';
  private activeTownSubTab: TownSubTab = 'npcs';
  private selectedShopId: string = SHOPS_DATA[0].id;
  private selectedInventorySlot: number | null = null;
  private activeDialogue: DialogueView | null = null;
  private statusMessage = '';
  private stageHint: string | null = null;
  private lastAutoSaveTick = 0;
  private lastKillTotal = 0;
  private unsubscribe: (() => void) | null = null;

  private hudRoot!: HTMLElement;
  private stageEl!: HTMLElement;
  private statusLeftEl!: HTMLElement;
  private statusCenterEl!: HTMLElement;
  private saveBadgeEl!: HTMLElement;
  private stageTopEl!: HTMLElement;
  private stageBottomEl!: HTMLElement;
  private activityBodyEl!: HTMLElement;
  private activityTabsEl!: HTMLElement;
  private eventLogEl!: HTMLElement;
  private rightTabsEl!: HTMLElement;
  private rightBodyEl!: HTMLElement;
  private modalHostEl!: HTMLElement;

  constructor(options: HudOptions) {
    this.root = options.root;
    this.engine = options.engine;
    this.storage = options.storage;
    this.onStateSync = options.onStateSync;
    this.lastKillTotal = this.getKillTotal(this.engine.state);
    this.lastAutoSaveTick = this.engine.state.tickCount;

    this.buildShell();
    options.stageMount?.(this.stageEl);
    this.bindEvents();

    this.unsubscribe = this.engine.subscribe((state) => {
      this.handleEngineUpdate(state);
    });

    this.updateViewportOrientation();
    this.renderAll();
  }

  private getKillTotal(state: GameState): number {
    return Object.values(state.killCounts).reduce((sum, n) => sum + n, 0);
  }

  private buildShell(): void {
    this.root.innerHTML = `
      <div class="hud-root" data-role="hud-root">
        <header class="status-bar">
          <div class="status-left" data-role="status-left"></div>
          <div class="status-center" data-role="status-center"></div>
          <div class="status-right">
            <span class="save-badge" data-role="save-badge"></span>
            <div class="status-actions">
              <button type="button" class="btn-compact btn-audio" data-action="toggle-audio" aria-pressed="false">SFX On</button>
              <button type="button" class="btn-compact btn-primary" data-action="save">Save</button>
              <button type="button" class="btn-compact" data-action="load">Load</button>
              <button type="button" class="btn-compact btn-danger" data-action="reset">Reset</button>
            </div>
          </div>
        </header>

        <main class="hud-main">
          <section class="stage-column">
            <div class="stage-viewport" data-role="stage-viewport">
              <div class="stage-overlay-top" data-role="stage-overlay-top"></div>
              <div class="stage-overlay-bottom" data-role="stage-overlay-bottom"></div>
            </div>

            <div class="lower-strip">
              <section class="panel">
                <div class="tab-row" data-role="activity-tabs" role="tablist" aria-label="Activities">
                  <button type="button" data-activity-tab="combat" role="tab">Combat</button>
                  <button type="button" data-activity-tab="gather" role="tab">Gather</button>
                  <button type="button" data-activity-tab="artisan" role="tab">Artisan</button>
                  <button type="button" data-activity-tab="town" role="tab">Town</button>
                </div>
                <div class="panel-body" data-role="activity-body"></div>
              </section>

              <section class="panel">
                <div class="panel-header-bar">
                  <span>Chronicle</span>
                  <span data-role="tick-label">Tick 0</span>
                </div>
                <div class="panel-body event-log" data-role="event-log"></div>
              </section>
            </div>
          </section>

          <aside class="panel" aria-label="Character Panel">
            <div class="tab-row" data-role="right-tabs" role="tablist" aria-label="Character Tabs">
              <button type="button" data-tab="inventory" role="tab">Inventory</button>
              <button type="button" data-tab="skills" role="tab">Skills</button>
              <button type="button" data-tab="quests" role="tab">Quests</button>
              <button type="button" data-tab="equipment" role="tab">Equipment</button>
            </div>
            <div class="panel-body" data-role="right-body"></div>
          </aside>
        </main>

        <div data-role="modal-host"></div>

        <div class="rotate-overlay" data-role="rotate-overlay" aria-live="polite">
          <div class="rotate-card">
            <svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">
              <rect x="14" y="6" width="20" height="36" rx="3" stroke="#e0b96e" stroke-width="2.5" />
              <circle cx="24" cy="37" r="2" fill="#e0b96e" />
              <path d="M8 28c-2-5 0-12 5-16" stroke="#c99a49" stroke-width="2.2" stroke-linecap="round" />
              <path d="M40 20c2 5 0 12-5 16" stroke="#c99a49" stroke-width="2.2" stroke-linecap="round" />
            </svg>
            <h2 class="rotate-title">Rotate Device</h2>
            <p class="rotate-text">
              Eldoria: Keep of Oakhaven is designed for landscape play (844×390). Please rotate your device horizontally to continue.
            </p>
          </div>
        </div>
      </div>
    `;

    this.hudRoot = this.root.querySelector('[data-role="hud-root"]')!;
    this.stageEl = this.root.querySelector('[data-role="stage-viewport"]')!;
    this.statusLeftEl = this.root.querySelector('[data-role="status-left"]')!;
    this.statusCenterEl = this.root.querySelector('[data-role="status-center"]')!;
    this.saveBadgeEl = this.root.querySelector('[data-role="save-badge"]')!;
    this.stageTopEl = this.root.querySelector('[data-role="stage-overlay-top"]')!;
    this.stageBottomEl = this.root.querySelector('[data-role="stage-overlay-bottom"]')!;
    this.activityTabsEl = this.root.querySelector('[data-role="activity-tabs"]')!;
    this.activityBodyEl = this.root.querySelector('[data-role="activity-body"]')!;
    this.eventLogEl = this.root.querySelector('[data-role="event-log"]')!;
    this.rightTabsEl = this.root.querySelector('[data-role="right-tabs"]')!;
    this.rightBodyEl = this.root.querySelector('[data-role="right-body"]')!;
    this.modalHostEl = this.root.querySelector('[data-role="modal-host"]')!;
  }

  private bindEvents(): void {
    this.root.addEventListener('click', (event) => {
      const target = (event.target as HTMLElement | null)?.closest('button');
      if (!target) return;
      soundEffects.playUiClick();

      const rightTab = target.getAttribute('data-tab') as RightPanelTab | null;
      if (rightTab) {
        this.setRightTab(rightTab);
        return;
      }

      const activityTab = target.getAttribute('data-activity-tab') as ActivityTab | null;
      if (activityTab) {
        this.activeActivityTab = activityTab;
        this.renderActivityPanel();
        return;
      }

      const action = target.getAttribute('data-action');
      if (!action) return;

      switch (action) {
        case 'toggle-audio':
          soundEffects.toggleMute();
          this.syncAudioButton();
          break;
        case 'save':
          this.handleSave();
          break;
        case 'load':
          this.handleLoad();
          break;
        case 'reset':
          this.handleReset();
          break;
        case 'stop-task':
          this.engine.stopTask();
          break;
        case 'artisan-sub': {
          const sub = target.getAttribute('data-id') as ArtisanSubTab | null;
          if (sub) {
            this.activeArtisanSubTab = sub;
            this.renderActivityPanel();
          }
          break;
        }
        case 'town-sub': {
          const sub = target.getAttribute('data-id') as TownSubTab | null;
          if (sub) {
            this.activeTownSubTab = sub;
            this.renderActivityPanel();
          }
          break;
        }
        case 'select-shop': {
          const shopId = target.getAttribute('data-id');
          if (shopId) {
            this.selectedShopId = shopId;
            this.renderActivityPanel();
          }
          break;
        }
        case 'buy-item': {
          const itemId = target.getAttribute('data-id');
          if (itemId) {
            this.engine.buyFromShop(this.selectedShopId, itemId, 1);
          }
          break;
        }
        case 'sell-slot': {
          const idx = Number(target.getAttribute('data-slot'));
          if (Number.isInteger(idx)) {
            this.engine.sellToShop(this.selectedShopId, idx, 1);
          }
          break;
        }
        case 'fight': {
          const enemyId = target.getAttribute('data-id');
          if (enemyId) this.engine.startCombat(enemyId);
          break;
        }
        case 'set-style': {
          const style = target.getAttribute('data-id') as CombatStyle | null;
          if (style) this.engine.setCombatStyle(style);
          break;
        }
        case 'set-spell': {
          const spellId = target.getAttribute('data-id') as SpellId | null;
          if (spellId) {
            this.engine.setSelectedSpell(spellId);
            this.engine.setCombatStyle('magic_autocast');
          }
          break;
        }
        case 'gather': {
          const nodeId = target.getAttribute('data-id');
          if (nodeId) this.engine.startGathering(nodeId);
          break;
        }
        case 'cook': {
          const recipeId = target.getAttribute('data-id');
          if (recipeId) this.engine.startCooking(recipeId);
          break;
        }
        case 'smith': {
          const recipeId = target.getAttribute('data-id');
          if (recipeId) this.engine.startSmithing(recipeId);
          break;
        }
        case 'craft': {
          const recipeId = target.getAttribute('data-id');
          if (recipeId) this.engine.startCrafting(recipeId);
          break;
        }
        case 'talk-npc': {
          const npcId = target.getAttribute('data-id');
          if (npcId) {
            this.activeDialogue = this.engine.openDialogue(npcId);
            this.renderModal();
          }
          break;
        }
        case 'dialogue-choice': {
          const choiceId = target.getAttribute('data-id');
          if (choiceId && this.activeDialogue) {
            const res = this.engine.chooseDialogue(
              this.activeDialogue.npcId,
              this.activeDialogue.node.id,
              choiceId
            );
            this.activeDialogue = res.closed ? null : res.nextView;
            this.handleSave(true);
            this.renderModal();
          }
          break;
        }
        case 'close-modal':
          this.activeDialogue = null;
          this.renderModal();
          break;
        case 'select-slot': {
          const idx = Number(target.getAttribute('data-slot'));
          if (Number.isInteger(idx) && this.engine.state.inventory[idx]) {
            this.selectedInventorySlot = idx;
            this.renderRightPanel();
          }
          break;
        }
        case 'equip-slot': {
          if (this.selectedInventorySlot !== null) {
            const res = this.engine.equip(this.selectedInventorySlot);
            if (res.ok) this.handleSave(true);
          }
          break;
        }
        case 'eat-slot': {
          if (this.selectedInventorySlot !== null) {
            this.engine.eat(this.selectedInventorySlot);
          }
          break;
        }
        case 'drink-slot': {
          if (this.selectedInventorySlot !== null) {
            this.engine.drink(this.selectedInventorySlot);
            if (!this.engine.state.inventory[this.selectedInventorySlot]) {
              this.selectedInventorySlot = null;
            }
          }
          break;
        }
        case 'drop-slot': {
          if (this.selectedInventorySlot !== null) {
            this.engine.drop(this.selectedInventorySlot);
            if (!this.engine.state.inventory[this.selectedInventorySlot]) {
              this.selectedInventorySlot = null;
            }
          }
          break;
        }
        case 'unequip': {
          const eqSlot = target.getAttribute('data-slot') as EquipmentSlot | null;
          if (eqSlot) {
            const res = this.engine.unequip(eqSlot);
            if (res.ok) this.handleSave(true);
          }
          break;
        }
      }
    });
  }

  public setRightTab(tab: RightPanelTab): void {
    this.activeRightTab = tab;
    this.renderRightPanel();
  }

  public setActivityTab(tab: ActivityTab): void {
    this.activeActivityTab = tab;
    this.renderActivityPanel();
  }

  public updateViewportOrientation(width?: number, height?: number): boolean {
    const w = width ?? (typeof window !== 'undefined' ? window.innerWidth : 844);
    const h = height ?? (typeof window !== 'undefined' ? window.innerHeight : 390);
    const portrait = isPortraitViewport(w, h);
    this.hudRoot.classList.toggle('is-portrait', portrait);
    return portrait;
  }

  public handleSave(silent = false): boolean {
    const res = saveGame(this.engine.state, this.storage);
    this.lastAutoSaveTick = this.engine.state.tickCount;
    if (res.ok) {
      this.statusMessage = silent ? 'Auto-saved' : 'Saved';
    } else {
      this.statusMessage = 'Save failed';
    }
    this.saveBadgeEl.textContent = this.statusMessage;
    return res.ok;
  }

  public handleLoad(): boolean {
    const res = loadGame(this.storage);
    this.engine.replaceState(res.state);
    this.selectedInventorySlot = null;
    this.activeDialogue = null;
    this.lastKillTotal = this.getKillTotal(res.state);
    this.lastAutoSaveTick = res.state.tickCount;
    this.statusMessage = res.ok
      ? 'Loaded'
      : res.recoveredFromError
        ? 'Save corrupt — reset'
        : 'No save found';
    this.saveBadgeEl.textContent = this.statusMessage;
    this.renderModal();
    return res.ok;
  }

  public handleReset(): void {
    const fresh = resetSave(this.storage);
    this.engine.replaceState(fresh);
    this.selectedInventorySlot = null;
    this.activeDialogue = null;
    this.lastKillTotal = 0;
    this.lastAutoSaveTick = 0;
    this.statusMessage = 'Reset';
    this.saveBadgeEl.textContent = this.statusMessage;
    this.renderModal();
  }

  private handleEngineUpdate(state: GameState): void {
    const killTotal = this.getKillTotal(state);
    if (killTotal > this.lastKillTotal || state.tickCount - this.lastAutoSaveTick >= 20) {
      this.lastKillTotal = killTotal;
      this.handleSave(true);
    }
    this.onStateSync?.(state);
    this.renderAll();
  }

  public renderAll(): void {
    this.renderStatusBar();
    this.renderStageOverlay();
    this.renderActivityPanel();
    this.renderEventLog();
    this.renderRightPanel();
    this.saveBadgeEl.textContent = this.statusMessage;
  }

  private getTaskSummary(state: GameState): string {
    const task = state.activeTask;
    switch (task.kind) {
      case 'idle':
        return 'Idle';
      case 'combat': {
        const enemy = getEnemyDef(task.enemyId);
        return enemy ? `Fighting ${enemy.name}` : 'In Combat';
      }
      case 'gathering': {
        const node = getGatheringNodeDef(task.nodeId);
        return node ? node.name : 'Gathering';
      }
      case 'cooking': {
        const recipe = getCookingRecipeDef(task.recipeId);
        return recipe ? recipe.name : 'Cooking';
      }
      case 'smithing': {
        const recipe = getSmithingRecipeDef(task.recipeId);
        return recipe ? recipe.name : 'Smithing';
      }
      case 'crafting': {
        const recipe = getCraftingRecipeDef(task.recipeId);
        return recipe ? recipe.name : 'Crafting';
      }
    }
  }

  private syncAudioButton(): void {
    const btn = this.root.querySelector('button[data-action="toggle-audio"]') as HTMLButtonElement | null;
    if (!btn) return;
    const muted = soundEffects.isMutedState();
    btn.textContent = muted ? 'Muted' : 'SFX On';
    btn.setAttribute('aria-pressed', String(muted));
    btn.classList.toggle('is-muted', muted);
  }

  private renderStatusBar(): void {
    const state = this.engine.state;
    const combatLevel = calculateCombatLevel(state.skills);
    const maxHp = state.skills.hitpoints.level;
    const hpPct = Math.max(0, Math.min(100, (state.currentHp / Math.max(1, maxHp)) * 100));
    const gold = countItem(state.inventory, 'coins');

    this.statusLeftEl.innerHTML = `
      <span class="brand-mark">Eldoria</span>
      <span class="stat-pill" data-role="combat-level">
        <span class="stat-label">Cmb</span>
        <span class="stat-value">${combatLevel}</span>
      </span>
      <div class="bar-wrap" aria-label="Hitpoints">
        <div class="bar-fill hp" style="width:${hpPct.toFixed(1)}%"></div>
        <span class="bar-text" data-role="hp-text">${state.currentHp}/${maxHp} HP</span>
      </div>
      <span class="stat-pill" data-role="gold-display">
        <span class="stat-label">Gold</span>
        <span class="stat-value gold">${gold}</span>
      </span>
    `;

    const pct = Math.round(this.engine.getTickProgressFraction() * 100);
    const summary = this.getTaskSummary(state);
    this.statusCenterEl.innerHTML = `
      <span class="task-label" data-role="active-task">${escapeHtml(summary)}</span>
      <div class="bar-wrap task-bar" aria-label="Task progress">
        <div class="bar-fill progress" style="width:${pct}%"></div>
        <span class="bar-text">${state.activeTask.kind === 'idle' ? 'Ready' : `${pct}%`}</span>
      </div>
    `;
    this.syncAudioButton();
  }

  private renderStageOverlay(): void {
    const state = this.engine.state;
    let enemyCard = '';
    if (state.combat) {
      const enemy = getEnemyDef(state.combat.enemyId);
      if (enemy) {
        const pct = Math.max(0, Math.min(100, (state.combat.enemyHp / enemy.maxHp) * 100));
        enemyCard = `
          <div class="enemy-hud-card" data-role="enemy-hud">
            <div class="enemy-hud-title">
              <span>${escapeHtml(enemy.name)}</span>
              <span>Lv ${enemy.combatLevel}</span>
            </div>
            <div class="bar-wrap" style="width:100%">
              <div class="bar-fill enemy" style="width:${pct.toFixed(1)}%"></div>
              <span class="bar-text">${state.combat.enemyHp}/${enemy.maxHp}</span>
            </div>
          </div>
        `;
      }
    }

    this.stageTopEl.innerHTML = `
      <span class="location-tag">${escapeHtml(state.location)}</span>
      ${enemyCard}
    `;

    const hintText = this.stageHint ?? 'Tap to move • Drag to orbit';
    const stopBtn =
      state.activeTask.kind !== 'idle'
        ? '<button type="button" class="btn-compact btn-danger" data-action="stop-task">Stop</button>'
        : '';
    this.stageBottomEl.innerHTML = `
      <span class="stage-hint-pill" data-role="stage-hint">${escapeHtml(hintText)}</span>
      ${stopBtn}
    `;
  }

  private renderActivityPanel(): void {
    const state = this.engine.state;
    this.activityTabsEl.querySelectorAll('button').forEach((btn) => {
      const tab = btn.getAttribute('data-activity-tab');
      const active = tab === this.activeActivityTab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    if (this.activeActivityTab === 'combat') {
      const styleButtons = COMBAT_STYLES.map(
        (s) =>
          `<button type="button" class="btn-compact ${state.combatStyle === s.id ? 'is-active' : ''}" data-action="set-style" data-id="${s.id}">${escapeHtml(s.label)}</button>`
      ).join('');
      const spellButtons = SPELLS_DATA.map(
        (sp) =>
          `<button type="button" class="btn-compact ${state.combatStyle === 'magic_autocast' && state.selectedSpell === sp.id ? 'is-active' : ''}" data-action="set-spell" data-id="${sp.id}">${escapeHtml(sp.name)} (${sp.levelReq})</button>`
      ).join('');
      const enemyCards = ENEMIES_DATA.map((e) => {
        const active = state.combat?.enemyId === e.id;
        return `
          <button type="button" class="action-card ${active ? 'is-active' : ''}" data-action="fight" data-id="${e.id}">
            <span class="action-card-name">${escapeHtml(e.name)}</span>
            <span class="action-card-meta">Lv ${e.combatLevel} · ${e.maxHp} HP · ${e.attackCategory}</span>
          </button>
        `;
      }).join('');

      this.activityBodyEl.innerHTML = `
        <div class="activity-subrow">${styleButtons}</div>
        <div class="activity-subrow">${spellButtons}</div>
        <div class="action-grid">${enemyCards}</div>
      `;
      return;
    }

    if (this.activeActivityTab === 'gather') {
      const nodes = GATHERING_NODES_DATA.map((node) => {
        const active = state.activeTask.kind === 'gathering' && state.activeTask.nodeId === node.id;
        return `
          <button type="button" class="action-card ${active ? 'is-active' : ''}" data-action="gather" data-id="${node.id}">
            <span class="action-card-name">${escapeHtml(node.name)}</span>
            <span class="action-card-meta">${node.skill} Lv ${node.levelReq} · +${node.xp} XP</span>
          </button>
        `;
      }).join('');
      this.activityBodyEl.innerHTML = `<div class="action-grid">${nodes}</div>`;
      return;
    }

    if (this.activeActivityTab === 'artisan') {
      const subBar = `
        <div class="activity-subrow" data-role="artisan-subtabs">
          <button type="button" class="btn-compact ${this.activeArtisanSubTab === 'cooking' ? 'is-active' : ''}" data-action="artisan-sub" data-id="cooking">Cooking</button>
          <button type="button" class="btn-compact ${this.activeArtisanSubTab === 'smithing' ? 'is-active' : ''}" data-action="artisan-sub" data-id="smithing">Smithing</button>
          <button type="button" class="btn-compact ${this.activeArtisanSubTab === 'crafting' ? 'is-active' : ''}" data-action="artisan-sub" data-id="crafting">Workbench</button>
        </div>
      `;
      if (this.activeArtisanSubTab === 'cooking') {
        const cookCards = COOKING_RECIPES_DATA.map((r) => {
          const active = state.activeTask.kind === 'cooking' && state.activeTask.recipeId === r.id;
          const have = countItem(state.inventory, r.rawItemId);
          return `
            <button type="button" class="action-card ${active ? 'is-active' : ''}" data-action="cook" data-id="${r.id}">
              <span class="action-card-name">${escapeHtml(r.name)}</span>
              <span class="action-card-meta">Cook Lv ${r.levelReq} · Own ${have}</span>
            </button>
          `;
        }).join('');
        this.activityBodyEl.innerHTML = `${subBar}<div class="action-grid">${cookCards}</div>`;
        return;
      }
      if (this.activeArtisanSubTab === 'smithing') {
        const smithCards = SMITHING_RECIPES_DATA.map((r) => {
          const active = state.activeTask.kind === 'smithing' && state.activeTask.recipeId === r.id;
          return `
            <button type="button" class="action-card ${active ? 'is-active' : ''}" data-action="smith" data-id="${r.id}">
              <span class="action-card-name">${escapeHtml(r.name)}</span>
              <span class="action-card-meta">Smith Lv ${r.levelReq} · ${r.tier}</span>
            </button>
          `;
        }).join('');
        this.activityBodyEl.innerHTML = `${subBar}<div class="action-grid">${smithCards}</div>`;
        return;
      }
      const craftCards = CRAFTING_RECIPES_DATA.map((r) => {
        const active = state.activeTask.kind === 'crafting' && state.activeTask.recipeId === r.id;
        return `
          <button type="button" class="action-card ${active ? 'is-active' : ''}" data-action="craft" data-id="${r.id}">
            <span class="action-card-name">${escapeHtml(r.name)}</span>
            <span class="action-card-meta">Craft Lv ${r.levelReq} · ${r.category}</span>
          </button>
        `;
      }).join('');
      this.activityBodyEl.innerHTML = `${subBar}<div class="action-grid" data-role="crafting-grid">${craftCards}</div>`;
      return;
    }

    // Town tab: NPCs vs Shops
    const townSubBar = `
      <div class="activity-subrow" data-role="town-subtabs">
        <button type="button" class="btn-compact ${this.activeTownSubTab === 'npcs' ? 'is-active' : ''}" data-action="town-sub" data-id="npcs">NPCs</button>
        <button type="button" class="btn-compact ${this.activeTownSubTab === 'shops' ? 'is-active' : ''}" data-action="town-sub" data-id="shops">Shops</button>
      </div>
    `;
    if (this.activeTownSubTab === 'npcs') {
      const npcCards = NPCS_DATA.map(
        (npc) => `
          <button type="button" class="action-card" data-action="talk-npc" data-id="${npc.id}">
            <span class="action-card-name">${escapeHtml(npc.name)}</span>
            <span class="action-card-meta">${escapeHtml(npc.title)} · ${escapeHtml(npc.location)}</span>
          </button>
        `
      ).join('');
      this.activityBodyEl.innerHTML = `${townSubBar}<div class="action-grid">${npcCards}</div>`;
      return;
    }

    const shopTabs = SHOPS_DATA.map(
      (s) =>
        `<button type="button" class="btn-compact ${this.selectedShopId === s.id ? 'is-active' : ''}" data-action="select-shop" data-id="${s.id}">${escapeHtml(s.ownerName)}</button>`
    ).join('');
    const shop = getShopDef(this.selectedShopId) ?? SHOPS_DATA[0];
    const buyRows = shop.stock
      .map((entry) => {
        const def = getItemDef(entry.itemId);
        const price = getShopBuyPrice(shop.id, entry.itemId);
        if (!def) return '';
        return `
          <button type="button" class="action-card shop-card" data-action="buy-item" data-id="${entry.itemId}">
            <span class="action-card-name">${escapeHtml(def.name)}</span>
            <span class="action-card-meta shop-price">Buy: ${price}g</span>
          </button>
        `;
      })
      .join('');
    const sellRows = state.inventory
      .map((slot, idx) => {
        if (!slot) return '';
        const def = getItemDef(slot.itemId);
        if (!def) return '';
        const sellPrice = getShopSellPrice(shop.id, slot.itemId);
        if (sellPrice <= 0) return '';
        return `
          <button type="button" class="action-card shop-card" data-action="sell-slot" data-slot="${idx}">
            <span class="action-card-name">${escapeHtml(def.name)}${slot.quantity > 1 ? ` ×${slot.quantity}` : ''}</span>
            <span class="action-card-meta shop-sell">Sell 1: ${sellPrice}g</span>
          </button>
        `;
      })
      .filter(Boolean)
      .join('');

    this.activityBodyEl.innerHTML = `
      <div class="activity-subrow" data-role="town-subtabs">
        <button type="button" class="btn-compact" data-action="town-sub" data-id="npcs">NPCs</button>
        <button type="button" class="btn-compact is-active" data-action="town-sub" data-id="shops">Shops</button>
        <span class="subrow-divider" aria-hidden="true"></span>
        ${shopTabs}
      </div>
      <div class="shop-section-label">${escapeHtml(shop.name)}</div>
      <div class="action-grid" data-role="shop-buy-grid">${buyRows}</div>
      <div class="shop-section-label">Sell from Inventory</div>
      <div class="action-grid" data-role="shop-sell-grid">${sellRows || '<span class="inv-detail-desc">No sellable items in inventory.</span>'}</div>
    `;
  }

  private renderEventLog(): void {
    const state = this.engine.state;
    const tickEl = this.root.querySelector('[data-role="tick-label"]');
    if (tickEl) tickEl.textContent = `Tick ${state.tickCount}`;

    const recent = state.events.slice(-16).reverse();
    this.eventLogEl.innerHTML = recent
      .map(
        (ev) =>
          `<div class="event-line kind-${ev.kind}">[${ev.tick}] ${escapeHtml(ev.message)}</div>`
      )
      .join('');
  }

  private renderRightPanel(): void {
    this.rightTabsEl.querySelectorAll('button').forEach((btn) => {
      const tab = btn.getAttribute('data-tab');
      const active = tab === this.activeRightTab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    if (this.activeRightTab === 'inventory') {
      this.renderInventoryTab();
    } else if (this.activeRightTab === 'skills') {
      this.renderSkillsTab();
    } else if (this.activeRightTab === 'quests') {
      this.renderQuestsTab();
    } else {
      this.renderEquipmentTab();
    }
  }

  private renderInventoryTab(): void {
    const state = this.engine.state;
    const slotsHtml = state.inventory
      .map((slot, idx) => {
        if (!slot) {
          return `<button type="button" class="inv-slot empty" data-slot="${idx}" aria-label="Empty slot ${idx + 1}" disabled></button>`;
        }
        const def = getItemDef(slot.itemId);
        const label = def?.name ?? slot.itemId;
        const selected = this.selectedInventorySlot === idx;
        return `
          <button type="button" class="inv-slot ${selected ? 'selected' : ''}" data-action="select-slot" data-slot="${idx}" title="${escapeHtml(label)}">
            ${slot.quantity > 1 ? `<span class="inv-slot-qty">${slot.quantity}</span>` : ''}
            <span class="inv-slot-name">${escapeHtml(label)}</span>
          </button>
        `;
      })
      .join('');

    let detailHtml = `
      <div class="inv-detail-bar">
        <span class="inv-detail-desc">Tap an item to equip, eat, drink, or drop.</span>
      </div>
    `;
    if (this.selectedInventorySlot !== null) {
      const slot = state.inventory[this.selectedInventorySlot];
      const def = slot ? getItemDef(slot.itemId) : undefined;
      if (slot && def) {
        detailHtml = `
          <div class="inv-detail-bar" data-role="inv-detail">
            <div class="inv-detail-title">${escapeHtml(def.name)} ${slot.quantity > 1 ? `×${slot.quantity}` : ''}</div>
            <div class="inv-detail-desc">${escapeHtml(def.description)}</div>
            <div class="inv-detail-actions">
              <button type="button" class="btn-primary" data-action="equip-slot" ${def.slot ? '' : 'disabled'}>Equip</button>
              <button type="button" data-action="eat-slot" ${def.edible ? '' : 'disabled'}>Eat</button>
              <button type="button" data-action="drink-slot" ${def.drinkable ? '' : 'disabled'}>Drink</button>
              <button type="button" class="btn-danger" data-action="drop-slot">Drop</button>
            </div>
          </div>
        `;
      }
    }

    this.rightBodyEl.innerHTML = `
      <div class="inventory-layout" data-panel="inventory">
        <div class="inventory-grid">${slotsHtml}</div>
        ${detailHtml}
      </div>
    `;
  }

  private renderSkillsTab(): void {
    const state = this.engine.state;
    const rows = ALL_SKILLS.map((skillId) => {
      const s = state.skills[skillId];
      const pct = Math.round(levelProgress(s.xp) * 100);
      const next = Math.ceil(xpToNextLevel(s.xp));
      const boost = BOOSTABLE_SET.has(skillId)
        ? state.skillBoosts[skillId as BoostableSkillId]
        : 0;
      const boostLabel = boost !== 0 ? ` <span class="skill-boost">(${boost > 0 ? `+${boost}` : boost})</span>` : '';
      return `
        <div class="skill-row" data-skill="${skillId}">
          <div class="skill-row-top">
            <span class="skill-name">${escapeHtml(skillId)}</span>
            <span class="skill-level">Lv ${s.level}${boostLabel}</span>
          </div>
          <div class="skill-row-top">
            <span class="skill-xp">${Math.floor(s.xp).toLocaleString()} XP</span>
            <span class="skill-xp">${s.level >= 99 ? 'MAX' : `${next.toLocaleString()} to next`}</span>
          </div>
          <div class="skill-bar-track">
            <div class="skill-bar-fill" style="width:${pct}%"></div>
          </div>
        </div>
      `;
    }).join('');
    this.rightBodyEl.innerHTML = `<div class="skills-list" data-panel="skills">${rows}</div>`;
  }

  private renderQuestsTab(): void {
    const journal = this.engine.getJournal();
    const cards = journal
      .map((q) => {
        const statusLabel =
          q.status === 'not_started'
            ? 'Not Started'
            : q.status === 'in_progress'
              ? 'In Progress'
              : 'Completed';
        const branchPill = q.branch
          ? `<span class="quest-branch">Path: ${escapeHtml(q.branch)}</span>`
          : '';
        const stepsHtml = q.steps
          .map((step) => {
            const objText = step.objectives
              .map((o) => `${o.label} (${o.current}/${o.target})`)
              .join(' · ');
            return `
              <div class="quest-step ${step.state}">
                <strong>${step.stepIndex + 1}. ${escapeHtml(step.title)}</strong>
                <div>${escapeHtml(objText)}</div>
              </div>
            `;
          })
          .join('');
        return `
          <div class="quest-card" data-quest="${q.id}">
            <div class="quest-card-header">
              <span class="quest-title">${escapeHtml(q.title)}</span>
              <span class="quest-status ${q.status}">${statusLabel}</span>
            </div>
            ${branchPill}
            <div class="quest-summary">${escapeHtml(q.summary)}</div>
            <div class="quest-steps">${stepsHtml}</div>
            <div class="quest-rewards">Rewards: ${escapeHtml(q.rewardsSummary)}</div>
          </div>
        `;
      })
      .join('');
    this.rightBodyEl.innerHTML = `<div class="quests-list" data-panel="quests">${cards}</div>`;
  }

  private renderEquipmentTab(): void {
    const state = this.engine.state;
    const bonuses = getEquipmentBonuses(state.equipment);
    const slotCards = EQUIPMENT_SLOTS.map((slot) => {
      const entry = state.equipment[slot];
      const def = entry ? getItemDef(entry.itemId) : undefined;
      const label = entry
        ? `${def?.name ?? entry.itemId}${entry.quantity > 1 ? ` ×${entry.quantity}` : ''}`
        : 'Empty';
      return `
        <button type="button" class="equip-slot" data-action="unequip" data-slot="${slot}" ${entry ? '' : 'disabled'}>
          <span class="equip-slot-label">${SLOT_LABELS[slot]}</span>
          <span class="equip-slot-item">${escapeHtml(label)}</span>
        </button>
      `;
    }).join('');

    this.rightBodyEl.innerHTML = `
      <div data-panel="equipment">
        <div class="equipment-grid">${slotCards}</div>
        <div class="bonuses-box">
          <div class="bonuses-heading">Combat Bonuses</div>
          <div class="bonuses-grid">
            <div class="bonus-row"><span>Melee Atk</span><strong>${bonuses.meleeAttack}</strong></div>
            <div class="bonus-row"><span>Melee Str</span><strong>${bonuses.meleeStrength}</strong></div>
            <div class="bonus-row"><span>Ranged Atk</span><strong>${bonuses.rangedAttack}</strong></div>
            <div class="bonus-row"><span>Ranged Str</span><strong>${bonuses.rangedStrength}</strong></div>
            <div class="bonus-row"><span>Magic Atk</span><strong>${bonuses.magicAttack}</strong></div>
            <div class="bonus-row"><span>Magic Str</span><strong>${bonuses.magicStrength}</strong></div>
            <div class="bonus-row"><span>Melee Def</span><strong>${bonuses.meleeDefence}</strong></div>
            <div class="bonus-row"><span>Ranged Def</span><strong>${bonuses.rangedDefence}</strong></div>
            <div class="bonus-row"><span>Magic Def</span><strong>${bonuses.magicDefence}</strong></div>
          </div>
        </div>
      </div>
    `;
  }

  private renderModal(): void {
    if (!this.activeDialogue) {
      this.modalHostEl.innerHTML = '';
      return;
    }
    const view = this.activeDialogue;
    const choicesHtml = view.choices
      .map(
        (c) =>
          `<button type="button" class="dialogue-choice-btn" data-action="dialogue-choice" data-id="${c.id}">${escapeHtml(c.label)}</button>`
      )
      .join('');
    this.modalHostEl.innerHTML = `
      <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="${escapeHtml(view.node.speaker)} dialogue">
        <div class="dialogue-modal">
          <div class="dialogue-header">
            <span class="dialogue-speaker">${escapeHtml(view.node.speaker)}</span>
            <button type="button" class="btn-compact" data-action="close-modal">Close</button>
          </div>
          <div class="dialogue-body">
            <p class="dialogue-text">${escapeHtml(view.node.text)}</p>
            <div class="dialogue-choices">${choicesHtml}</div>
          </div>
        </div>
      </div>
    `;
  }

  public openNpcDialogue(npcId: string): void {
    this.activeDialogue = this.engine.openDialogue(npcId);
    this.renderModal();
  }

  public openTownShop(shopId: string): void {
    this.activeActivityTab = 'town';
    this.activeTownSubTab = 'shops';
    this.selectedShopId = shopId;
    this.renderActivityPanel();
  }

  public openArtisanTab(sub: ArtisanSubTab): void {
    this.activeActivityTab = 'artisan';
    this.activeArtisanSubTab = sub;
    this.renderActivityPanel();
  }

  public setStageHint(text: string | null): void {
    this.stageHint = text;
    const pill = this.stageBottomEl.querySelector('[data-role="stage-hint"]');
    if (pill) {
      pill.textContent = text ?? 'Tap to move • Drag to orbit';
    }
  }

  dispose(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
  }
}
