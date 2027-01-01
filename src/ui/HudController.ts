import { soundEffects } from '../audio/SoundEffects';
import { MusicPlayer, detectMusicZone } from '../audio/MusicPlayer';import { getEnemyDef } from '../data/enemiesData';
import { getShopDef } from '../data/shopsData';
import {
  COOKING_RECIPES_DATA,
  CRAFTING_RECIPES_DATA,
  SMITHING_RECIPES_DATA,
  SPELLS_DATA,
  getCookingRecipeDef,
  getCraftingRecipeDef,
  getGatheringNodeDef,
  getSmithingRecipeDef
} from '../data/skillsData';
import { getSkillGuide } from '../data/skillGuidesData';
import { getEquipmentBonuses } from '../engine/equipment';
import { GameEngine } from '../engine/game';
import {
  DEV_MODE_PARAM,
  DEV_MODE_STORAGE_KEY,
  DEV_MODE_TOKEN,
  TESTER_TELEPORTS
} from '../engine/devSandbox';
import { createInitialGameState } from '../engine/state';
import {
  ALL_ITEMS,
  countItem,
  formatWeightKg,
  getItemDef,
  getItemExamineLine,
  getPrimaryItemAction,
  getWeightSummary
} from '../engine/items';
import {
  deleteCharacterSlot,
  loadCharacterSlot,
  loadGame,
  resetSave,
  saveCharacterSlot,
  saveGame,
  type LoadResult
} from '../engine/persistence';
import { DialogueView, getQuestStartHintById, type QuestJournalEntry } from '../engine/quests';
import { getShopBuyPrice, getShopSellPrice } from '../engine/shop';
import {
  ALL_SKILLS,
  BoostableSkillId,
  CombatStyle,
  EQUIPMENT_SLOTS,
  EquipmentSlot,
  GameState,
  HairStyle,
  HeadgearStyle,
  InventorySlot,
  PrayerId,
  SkillId,
  SpellId,
  Gender,
  StorageLike
} from '../engine/types';
import { PRAYERS_DATA, getPrayerDef } from '../data/prayersData';
import { calculateCombatLevel, levelProgress, xpToNextLevel } from '../engine/xp';
import { getOsrsLevelColor } from '../engine/levelColors';

export { getOsrsLevelColor };
import { getEmptyEquipSlotIconSvg, getItemIconSvg } from './itemIcons';
import { isPortraitViewport } from '../platform/orientation';
import { getSkillIconSvg } from './skillIcons';
import {
  SPELLBOOK_TELEPORTS,
  CHARTER_ROUTES,
  RUNE_DISPLAY_NAMES,
  attemptSpellbookTeleport,
  attemptCharterTravel,
  canAffordSpellbookTeleport,
  canAffordCharterTravel
} from '../world/travelNetwork';

export type RightPanelTab =
  | 'combat'
  | 'magic'
  | 'prayer'
  | 'inventory'
  | 'skills'
  | 'quests'
  | 'equipment'
  | 'settings';
export type ArtisanSubTab = 'cooking' | 'smithing' | 'crafting';
export type HudCameraFocusMode = 'gameplay' | 'character_creation' | 'npc_dialogue';

export interface HudOptions {
  root: HTMLElement;
  engine: GameEngine;
  storage: StorageLike;
  /** Active character save slot id. When set, all saves go to that slot instead of the legacy single save key. */
  characterSlotId?: string;
  /** Shared MusicPlayer (created in main.ts) so the menu theme can play during
   * loading / character select and crossfade into the world zone theme. */
  musicPlayer?: MusicPlayer;
  onStateSync?: (state: GameState) => void;
  stageMount?: (stageEl: HTMLElement) => void;
  onRunToggle?: (enabled: boolean) => void;
  onCameraFocusChange?: (mode: HudCameraFocusMode, npcId?: string, immediate?: boolean) => void;
  onZoomChange?: (distance: number) => void;
  /** Teleports the player to the default spawn and snaps the camera. Returns the new pose. */
  onRespawn?: () => { x: number; y: number; z: number; rotY: number } | null;
  /** Applies a Tester Sandbox quick teleport to the 3D scene (in production the
   * global debug hook is used when this is omitted). */
  onTeleport?: (pose: { x: number; y: number; z: number; rotY: number }) => void;
  /** Switches back to the Character Selection screen without reloading. */
  onSwitchCharacter?: () => void;
  initialZoomDistance?: number;
}

const ZOOM_MIN = 2.2;
const ZOOM_MAX = 14.0;
const ZOOM_DEFAULT = 9.4;
const ZOOM_STEP = 1.4;

// Hold-to-lift item drag (OSRS-style inventory/bank reordering).
const DRAG_PRESS_MS = 350; // hold duration before an item lifts
const DRAG_THRESHOLD_PX = 8; // movement that cancels a pre-lift press (keeps pan-y scroll)
const DRAG_EDGE_PX = 44; // finger proximity to a scroll container edge that triggers auto-scroll
const DRAG_SCROLL_PX = 16; // pixels scrolled per animation frame while the finger is at an edge

// Non-passive touchmove options so e.preventDefault() can cancel native scroll
// while an item is lifted (typed via a variable to avoid excess-property checks).
const TOUCH_MOVE_OPTIONS: AddEventListenerOptions = { passive: false };

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getWeaponRangeLabel(style: CombatStyle): string {
  if (style === 'ranged_accurate') return '6 tiles ranged';
  if (style === 'longrange') return '7 tiles ranged';
  if (style === 'magic_autocast') return '7 tiles magic';
  return '1 tile melee';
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

const ICON_COMBAT =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
  '<path d="M5 19l11-11M14 5h5v5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />' +
  '<path d="M19 19L8 8M5 10V5h5" stroke="#e0b96e" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />' +
  '<line x1="6" y1="15" x2="9" y2="18" stroke="currentColor" stroke-width="2" stroke-linecap="round" />' +
  '<line x1="15" y1="18" x2="18" y2="15" stroke="#e0b96e" stroke-width="1.8" stroke-linecap="round" />' +
  '</svg>';

const ICON_PRAYER =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<circle cx="12" cy="12" r="4" fill="rgba(56,189,248,0.25)" />' +
  '<path d="M12 2v4M12 18v4M2 12h4M18 12h4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />' +
  '</svg>';

const ICON_INVENTORY =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
  '<rect x="2.5" y="10" width="2.8" height="8" rx="1.4" fill="#6b4423" stroke="#d4a359" stroke-width="1.2" />' +
  '<rect x="18.7" y="10" width="2.8" height="8" rx="1.4" fill="#6b4423" stroke="#d4a359" stroke-width="1.2" />' +
  '<path d="M9 5.5V4.5a3 3 0 016 0v1" stroke="#e0b96e" stroke-width="1.7" stroke-linecap="round" />' +
  '<rect x="5" y="6" width="14" height="14.5" rx="3" fill="#7a4e28" stroke="#e0b96e" stroke-width="1.6" />' +
  '<path d="M5 9.2c0-2 1.2-3.2 3-3.2h8c1.8 0 3 1.2 3 3.2v2.4c0 .8-.6 1.4-1.4 1.4H6.4C5.6 13 5 12.4 5 11.6V9.2z" fill="#9a6434" stroke="#f0ca7d" stroke-width="1.2" />' +
  '<line x1="9" y1="6.5" x2="9" y2="19.5" stroke="#4a2c12" stroke-width="1.6" />' +
  '<line x1="15" y1="6.5" x2="15" y2="19.5" stroke="#4a2c12" stroke-width="1.6" />' +
  '<rect x="7.7" y="11.5" width="2.6" height="2.6" rx="0.5" fill="#fde047" stroke="#78350f" stroke-width="0.9" />' +
  '<rect x="13.7" y="11.5" width="2.6" height="2.6" rx="0.5" fill="#fde047" stroke="#78350f" stroke-width="0.9" />' +
  '</svg>';

const ICON_SKILLS =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
  '<rect x="4" y="13" width="4" height="7" rx="1" stroke="#4ade80" stroke-width="1.8" />' +
  '<rect x="10" y="9" width="4" height="11" rx="1" stroke="#e0b96e" stroke-width="1.8" />' +
  '<rect x="16" y="4" width="4" height="16" rx="1" stroke="currentColor" stroke-width="1.8" />' +
  '</svg>';

const ICON_QUESTS =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
  '<circle cx="12" cy="12" r="8.5" stroke="#60a5fa" stroke-width="1.8" />' +
  '<polygon points="12,6 14.5,12 12,18 9.5,12" stroke="#e0b96e" stroke-width="1.4" fill="rgba(224,185,110,0.35)" />' +
  '<circle cx="12" cy="12" r="1.4" fill="#ffffff" />' +
  '</svg>';

const ICON_EQUIPMENT =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
  '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z" stroke="#e0b96e" stroke-width="1.9" stroke-linejoin="round" />' +
  '<line x1="12" y1="6.5" x2="12" y2="17.5" stroke="currentColor" stroke-width="1.4" />' +
  '<line x1="8" y1="11" x2="16" y2="11" stroke="currentColor" stroke-width="1.4" />' +
  '</svg>';

const ICON_COIN =
  '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">' +
  '<circle cx="8" cy="8" r="6.5" fill="#f59e0b" stroke="#fde047" stroke-width="1.4" />' +
  '<circle cx="8" cy="8" r="3.5" stroke="#92400e" stroke-width="1" />' +
  '</svg>';

const ICON_SETTINGS =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<circle cx="12" cy="12" r="3.2" />' +
  '<path d="M12 2.5v2.4M12 19.1v2.4M4.9 4.9l1.7 1.7M17.4 17.4l1.7 1.7M2.5 12h2.4M19.1 12h2.4M4.9 19.1l1.7-1.7M17.4 6.6l1.7-1.7" />' +
  '</svg>';

const ICON_MAGIC =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#c084fc" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<circle cx="12" cy="12" r="4" fill="rgba(192,132,252,0.2)" />' +
  '<path d="M12 2v4M12 18v4M2 12h4M18 12h4M5.66 5.66l1.41 1.41M18.34 18.34l1.41 1.41M5.66 18.34l1.41-1.41M18.34 5.66l1.41-1.41" />' +
  '<path d="M12 16a4 4 0 01-4-4V5a2 2 0 012-2h2a2 2 0 012 2v7a4 4 0 01-4 4z" opacity="0.5" />' +
  '</svg>';

const TAB_LABELS: Record<RightPanelTab, string> = {
  combat: 'Combat Options',
  magic: 'Spellbook',
  prayer: 'Prayer',
  inventory: 'Backpack',
  skills: 'Skills',
  quests: 'Quests',
  equipment: 'Worn Equipment',
  settings: 'Settings'
};

export interface BugReportContext {
  areaName?: string | null;
  player?: { x: number; y: number; z: number };
  combatLevel?: number;
  totalLevel?: number;
  activeQuests?: string[];
  viewport?: { width: number; height: number };
  userAgent?: string;
  chronicle?: string[];
  description?: string;
}

export function buildBugReport(ctx: BugReportContext): string {
  const lines: string[] = [];
  lines.push('## Bug Report');
  lines.push('');
  lines.push(`**What happened?** ${ctx.description ?? ''}`);
  lines.push('');
  lines.push('### Diagnostics');
  lines.push(`- Area/Zone: ${ctx.areaName ?? 'Unknown'}`);
  if (ctx.player) lines.push(`- Player (x, y, z): ${ctx.player.x}, ${ctx.player.y}, ${ctx.player.z}`);
  lines.push(`- Combat Level: ${ctx.combatLevel ?? 0}`);
  lines.push(`- Total Level: ${ctx.totalLevel ?? 0}`);
  lines.push(`- Active Quests: ${(ctx.activeQuests ?? []).join(', ') || 'None'}`);
  if (ctx.viewport) lines.push(`- Viewport: ${ctx.viewport.width}x${ctx.viewport.height}`);
  lines.push(`- User Agent: ${ctx.userAgent ?? ''}`);
  lines.push('');
  lines.push('### Last 10 Chronicle entries');
  for (const e of (ctx.chronicle ?? []).slice(-10)) lines.push(`- ${e}`);
  return lines.join('\\n');
}

export function buildBugReportUrl(ctx: BugReportContext): string {
  const title = encodeURIComponent('Bug Report');
  const body = encodeURIComponent(buildBugReport(ctx));
  return `https://github.com/Harper2393/RPG-Game/issues/new?title=${title}&body=${body}`;
}

export class HudController {
  private readonly root: HTMLElement;
  private readonly engine: GameEngine;
  private readonly storage: StorageLike;
  private readonly onStateSync?: (state: GameState) => void;
  private readonly onRunToggle?: (enabled: boolean) => void;
  private readonly onCameraFocusChange?: (
    mode: HudCameraFocusMode,
    npcId?: string,
    immediate?: boolean
  ) => void;
  private readonly onZoomChange?: (distance: number) => void;
  private readonly onRespawn?: () => { x: number; y: number; z: number; rotY: number } | null;
  private readonly onTeleport?: (pose: { x: number; y: number; z: number; rotY: number }) => void;
  private readonly onSwitchCharacter?: () => void;
  private readonly characterSlotId: string | null;
  private devMode = false;
  private isTesterSandboxOpen = false;
  private sandboxSearchQuery = '';
  private sandboxQty: 1 | 10 | 100 | 1000 = 1;
  private sandboxSkillId: SkillId = 'attack';

  public static readonly AUDIO_SETTINGS_KEY = 'eldoria_audio_settings_v1';
  private readonly musicPlayer: MusicPlayer;
  private areaBannerEl: HTMLElement | null = null;
  private currentAreaName: string | null = null;
  private areaBannerTimer: number | null = null;
  private activeRightTab: RightPanelTab = 'inventory';
  private questSubTab: 'story' | 'bounties' = 'story';
  private isDrawerOpen = false;
  private isChatExpanded = true;
  public get isPrayerActive(): boolean {
    return (this.engine.state.activePrayers?.length ?? 0) > 0;
  }
  public set isPrayerActive(active: boolean) {
    if (active && (!this.engine.state.activePrayers || this.engine.state.activePrayers.length === 0)) {
      this.engine.togglePrayer('thick_skin');
    } else if (!active && this.engine.state.activePrayers?.length) {
      this.engine.deactivateAllPrayers();
    }
  }
  private isRunEnabled = true;
  private currentZoomDistance = ZOOM_DEFAULT;

  // The merchant whose shop is open. It is set only from the world interaction
  // the player physically used (a specific stall/shopkeeper), and there is no
  // UI or state path that can switch it to another shop. Shops are therefore
  // always scoped to the merchant visited.
  private activeShopId: string | null = null;
  private selectedInventorySlot: number | null = null;
  private activeDialogue: DialogueView | null = null;
  private activeStationModal: ArtisanSubTab | null = null;
  // The recipe the player explicitly picked in the open station modal. Opening a
  // station or switching sub-tabs clears it; nothing is cooked/smithed/crafted
  // until the player taps the Make/Cook/Smith button for this recipe.
  private selectedStationRecipe: { sub: ArtisanSubTab; id: string } | null = null;
  private activeSkillGuideModal: SkillId | null = null;
  private activeQuestLogModal: string | null = null;
  private isBugReportModalOpen = false;
  private isShopModalOpen = false;
  private lastShopRenderSig = '';
  private isBankModalOpen = false;
  private bankSource: 'inventory' | 'bank' | null = null;
  private bankSlot: number | null = null;
  private bankQty: 1 | 5 | 10 | 'all' = 1;
  private lastBankRenderSig = '';

  // The slot whose short-tap action already ran on pointerup (or whose drag
  // completed on pointerup). iOS Safari synthesizes a click on the same
  // screen position a few hundred ms later, possibly against a re-rendered
  // button, so the guard matches by grid side + slot index rather than by
  // element identity. It makes the deposit / withdraw (or primary inventory
  // action) fire exactly once instead of once on pointerup and again on the
  // synthesized click. Populated by handleSlotTap and completeDrag,
  // consumed/expiring in the root click handler.
  private pointerTapSlot: { side: 'inventory' | 'bank'; slot: number; time: number } | null = null;
  private readonly POINTER_TAP_CLICK_WINDOW_MS = 450;

  // Hold-to-lift drag state
  private dragPressTimer: ReturnType<typeof setTimeout> | null = null;
  private dragIconEl: HTMLElement | null = null;
  private dragSourceEl: HTMLElement | null = null;
  private dragSource: { side: 'inventory' | 'bank'; index: number } | null = null;
  private dragHover: { el: HTMLElement; side: 'inventory' | 'bank'; index: number } | null = null;
  private dragCandidate: { el: HTMLElement; side: 'inventory' | 'bank'; index: number } | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private isDragging = false;

  // The scroll container whose native scroll is locked while an item is lifted,
  // plus the non-passive touchmove listener that cancels scroll on iOS Safari.
  private dragScrollEl: HTMLElement | null = null;
  private dragTouchMoveListener: ((e: Event) => void) | null = null;
  private dragRaf: number | null = null;
  private dragLastX = 0;
  private dragLastY = 0;

  private isCharacterCreationOpen = false;
  private draftHeroName = '';
  private charCreateNote = '';

  private statusMessage = '';
  private stageHint: string | null = null;
  private stageHintTimer: ReturnType<typeof setTimeout> | null = null;
  private lastAutoSaveTick = 0;
  private lastKillTotal = 0;
  private topLeftBuilt = false;
  private lastTopCenterSig = '';
  private lastEventLogSig = '';
  private lastRightPanelSig = '';
  private unsubscribe: (() => void) | null = null;
  private hudRoot!: HTMLElement;
  private stageEl!: HTMLElement;
  private topLeftEl!: HTMLElement;
  private topCenterEl!: HTMLElement;
  private chatBoxEl!: HTMLElement;
  private eventLogEl!: HTMLElement;
  private rightTabsEl!: HTMLElement;
  private rightDrawerEl!: HTMLElement;
  private drawerTitleEl!: HTMLElement;
  private rightBodyEl!: HTMLElement;
  private saveBadgeEl!: HTMLElement;
  private modalHostEl!: HTMLElement;

  // Window focus / visibilitychange handlers: when the game regains focus
  // after the user opened GitHub in a new tab, dismiss the Report Bug modal
  // so a stale issue form is never left behind.
  private readonly handleWindowFocus = (): void => {
    this.maybeCloseBugReportOnFocus();
  };
  private readonly handleVisibilityChange = (): void => {
    this.maybeCloseBugReportOnFocus();
  };

  constructor(options: HudOptions) {
    this.root = options.root;
    this.engine = options.engine;
    this.storage = options.storage;
    this.onStateSync = options.onStateSync;
    this.onRunToggle = options.onRunToggle;
    this.onCameraFocusChange = options.onCameraFocusChange;
    this.onZoomChange = options.onZoomChange;
    this.onRespawn = options.onRespawn;
    this.characterSlotId = options.characterSlotId ?? null;
    this.onTeleport = options.onTeleport;
    this.onSwitchCharacter = options.onSwitchCharacter;
    this.devMode = this.readDevMode();
    this.musicPlayer = options.musicPlayer ?? new MusicPlayer();
    this.currentZoomDistance = Math.max(
      ZOOM_MIN,
      Math.min(ZOOM_MAX, options.initialZoomDistance ?? ZOOM_DEFAULT)
    );
    this.draftHeroName = this.engine.state.playerName;
    this.lastKillTotal = this.getKillTotal(this.engine.state);
    this.lastAutoSaveTick = this.engine.state.tickCount;

    this.buildShell();
    this.areaBannerEl = this.root.querySelector('[data-role="area-banner"]');
    options.stageMount?.(this.stageEl);    this.bindEvents();

    this.unsubscribe = this.engine.subscribe((state) => {
      this.handleEngineUpdate(state);
    });

    const audioSettings = this.loadAudioSettings();
    soundEffects.setMuted(!audioSettings.sfxOn);
    this.musicPlayer.setEnabled(audioSettings.musicOn);
    this.musicPlayer.updateZone(this.engine.state);

    this.updateViewportOrientation();
    this.renderAll();

    if (!this.engine.state.characterCreated) {
      this.draftHeroName =
        this.engine.state.playerName.trim().toLowerCase() === 'alden'
          ? 'Rowan'
          : this.engine.state.playerName;
      this.openCharacterCreation(true);
    }
  }

  private getKillTotal(state: GameState): number {
    return Object.values(state.killCounts).reduce((sum, n) => sum + n, 0);
  }

  private buildShell(): void {
    this.root.innerHTML = `
      <div class="hud-root" data-role="hud-root">
        <div class="stage-viewport" data-role="stage-viewport"></div>

        <div class="hud-top-left" data-role="hud-top-left"></div>
        <div class="hud-top-center" data-role="hud-top-center"></div>

<div class="area-banner" data-role="area-banner" aria-live="polite"></div>
        <div class="hud-zoom-bar" data-role="hud-zoom-bar" aria-label="Camera Zoom">
          <button type="button" class="zoom-btn" data-action="zoom-out" aria-label="Zoom out">−</button>
          <input type="range" class="zoom-slider" data-role="zoom-slider" min="0" max="100" value="${this.distanceToSliderValue(this.currentZoomDistance)}" aria-label="Camera zoom slider" />
          <button type="button" class="zoom-btn" data-action="zoom-in" aria-label="Zoom in">+</button>
        </div>

        <div class="hud-bottom-left" data-role="hud-bottom-left">
          <div class="chat-panel" data-role="chat-panel">
            <div class="chat-header">
              <span class="chat-title">Chronicle</span>
              <span class="chat-tick" data-role="tick-label">Tick 0</span>
              <button type="button" class="chat-toggle-btn" data-action="toggle-chat" aria-expanded="true" aria-label="Toggle Chronicle">▾</button>
            </div>
            <div class="event-log" data-role="event-log"></div>
          </div>
        </div>

        <div class="hud-right-dock" data-role="hud-right-dock">
          <aside class="right-drawer is-collapsed" data-role="right-drawer" aria-label="Character Drawer">
            <div class="drawer-header">
              <span class="drawer-title" data-role="drawer-title">Backpack</span>
              <button type="button" class="drawer-close-btn" data-action="close-drawer" aria-label="Close panel">×</button>
            </div>
            <div class="drawer-body" data-role="right-body"></div>
            <div class="drawer-footer">
              <button type="button" class="btn-util btn-audio" data-action="toggle-audio" aria-pressed="false">SFX On</button>
              <button type="button" class="btn-util btn-audio btn-music" data-action="toggle-music" aria-pressed="false">Music On</button>
              <span class="save-badge" data-role="save-badge"></span>
            </div>
          </aside>

          <nav class="right-rail" data-role="right-tabs" role="tablist" aria-label="Menu">
            <button type="button" class="rail-tab-btn" data-tab="combat" role="tab" aria-label="Combat Options" title="Combat">${ICON_COMBAT}</button>
            <button type="button" class="rail-tab-btn" data-tab="magic" role="tab" aria-label="Spellbook Teleports" title="Magic">${ICON_MAGIC}</button>
            <button type="button" class="rail-tab-btn" data-tab="prayer" role="tab" aria-label="Prayer" title="Prayer">${ICON_PRAYER}</button>
            <button type="button" class="rail-tab-btn" data-tab="inventory" role="tab" aria-label="Inventory" title="Inventory">${ICON_INVENTORY}</button>
            <button type="button" class="rail-tab-btn" data-tab="skills" role="tab" aria-label="Skills" title="Skills">${ICON_SKILLS}</button>
            <button type="button" class="rail-tab-btn" data-tab="quests" role="tab" aria-label="Quests" title="Quests">${ICON_QUESTS}</button>
            <button type="button" class="rail-tab-btn" data-tab="equipment" role="tab" aria-label="Equipment" title="Equipment">${ICON_EQUIPMENT}</button>
            <button type="button" class="rail-tab-btn" data-tab="settings" role="tab" aria-label="Settings" title="Settings">${ICON_SETTINGS}</button>
          </nav>
        </div>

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
              Eldoria: Keep of Oakhaven is designed for landscape play. Please rotate your device horizontally to continue.
            </p>
          </div>
        </div>
      </div>
    `;

    this.hudRoot = this.root.querySelector('[data-role="hud-root"]')!;
    this.stageEl = this.root.querySelector('[data-role="stage-viewport"]')!;
    this.topLeftEl = this.root.querySelector('[data-role="hud-top-left"]')!;
    this.topCenterEl = this.root.querySelector('[data-role="hud-top-center"]')!;
    this.chatBoxEl = this.root.querySelector('[data-role="chat-panel"]')!;
    this.eventLogEl = this.root.querySelector('[data-role="event-log"]')!;
    this.rightTabsEl = this.root.querySelector('[data-role="right-tabs"]')!;
    this.rightDrawerEl = this.root.querySelector('[data-role="right-drawer"]')!;
    this.drawerTitleEl = this.root.querySelector('[data-role="drawer-title"]')!;
    this.rightBodyEl = this.root.querySelector('[data-role="right-body"]')!;
    this.saveBadgeEl = this.root.querySelector('[data-role="save-badge"]')!;
    this.modalHostEl = this.root.querySelector('[data-role="modal-host"]')!;
  }

  private distanceToSliderValue(distance: number): number {
    const clamped = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, distance));
    return Math.round(((ZOOM_MAX - clamped) / (ZOOM_MAX - ZOOM_MIN)) * 100);
  }

  private sliderValueToDistance(val: number): number {
    const clamped = Math.max(0, Math.min(100, Number.isFinite(val) ? val : 0));
    return ZOOM_MAX - (clamped / 100) * (ZOOM_MAX - ZOOM_MIN);
  }

  public syncZoomDistance(distance: number): void {
    const clamped = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, distance));
    this.currentZoomDistance = clamped;
    const slider = this.root.querySelector('input[data-role="zoom-slider"]') as HTMLInputElement | null;
    if (slider) {
      slider.value = String(this.distanceToSliderValue(clamped));
    }
  }

  private bindEvents(): void {
    const handleSliderInput = (event: Event) => {
      const target = event.target as HTMLInputElement | null;
      if (!target || target.getAttribute('data-role') !== 'zoom-slider') return;
      const dist = this.sliderValueToDistance(Number(target.value));
      this.currentZoomDistance = dist;
      this.onZoomChange?.(dist);
    };
    this.root.addEventListener('input', handleSliderInput);
    this.root.addEventListener('change', handleSliderInput);

    // Tester Sandbox search: re-render only the item list so the search field
    // keeps focus while filtering.
    this.root.addEventListener('input', (event: Event) => {
      const target = event.target as HTMLInputElement | null;
      if (!target || target.getAttribute('data-role') !== 'sandbox-search') return;
      this.sandboxSearchQuery = target.value;
      this.updateSandboxItemList(target.value);
    });

    this.root.addEventListener('click', (event) => {
      const clickEl = event.target as HTMLElement | null;
      if (clickEl && clickEl.classList.contains('modal-backdrop')) {
        if (this.isBugReportModalOpen) {
          this.closeBugReportModal();
          return;
        }
        if (this.activeSkillGuideModal) {
          this.closeSkillGuide();
          return;
        }
        if (this.activeQuestLogModal) {
          this.closeQuestLog();
          return;
        }
      }
      const target = clickEl?.closest('button');
      if (!target) return;

      // Short taps on slots run their action on pointerup (deposit/withdraw
      // while the bank is open, or the inventory primary action). iOS Safari
      // synthesizes a click on the same screen position a few hundred ms
      // later (possibly against a re-rendered button): swallow it when it
      // hits the same grid slot so the action fires exactly once.
      const pending = this.pointerTapSlot;
      const now = Date.now();
      if (pending) {
        const targetSide = target.closest('[data-role="bank-bank-grid"]') ? 'bank' : 'inventory';
        const targetSlot = this.slotIndex(target);
        if (
          targetSlot !== null &&
          targetSide === pending.side &&
          targetSlot === pending.slot &&
          now - pending.time < this.POINTER_TAP_CLICK_WINDOW_MS
        ) {
          this.pointerTapSlot = null;
          return;
        }
        if (now - pending.time >= this.POINTER_TAP_CLICK_WINDOW_MS) this.pointerTapSlot = null;
      }

      soundEffects.playUiClick();

      const rightTab = target.getAttribute('data-tab') as RightPanelTab | null;
      if (rightTab) {
        if (this.isDrawerOpen && this.activeRightTab === rightTab) {
          this.isDrawerOpen = false;
        } else {
          this.activeRightTab = rightTab;
          this.isDrawerOpen = true;
        }
        this.renderRightPanel();
        return;
      }

      if (target.getAttribute('data-action') === 'open-quest-log') {
        const questId = target.getAttribute('data-quest');
        if (questId) this.openQuestLog(questId);
        return;
      }

      const action = target.getAttribute('data-action');
      if (!action) return;

      switch (action) {
        case 'close-drawer':
          this.isDrawerOpen = false;
          this.renderRightPanel();
          break;
        case 'toggle-chat':
          this.isChatExpanded = !this.isChatExpanded;
          this.syncChatState();
          break;
        case 'toggle-prayer':
          if (this.engine.state.activePrayers && this.engine.state.activePrayers.length > 0) {
            this.engine.deactivateAllPrayers();
            this.showToast('Prayers deactivated.');
          } else {
            if (this.engine.state.currentPrayer <= 0) {
              this.showToast('You have no Prayer points! Pray at an altar.');
            } else {
              this.engine.togglePrayer('thick_skin');
              this.showToast('Quick-Prayer: Thick Skin activated.');
            }
          }
          this.renderTopLeftOrbs();
          this.renderRightPanel();
          break;
        case 'toggle-prayer-id': {
          const prayerId = target.getAttribute('data-prayer') as PrayerId | null;
          if (prayerId) {
            soundEffects.playUiClick();
            const on = this.engine.togglePrayer(prayerId);
            this.renderTopLeftOrbs();
            this.renderRightPanel();
            if (on) {
              const def = getPrayerDef(prayerId);
              if (def) this.showToast(`Activated ${def.name}.`);
            }
          }
          break;
        }
        case 'pray-at-altar': {
          this.prayAtAltar();
          break;
        }
        case 'quest-subtab-story': {
          this.questSubTab = 'story';
          this.renderRightPanel();
          break;
        }
        case 'quest-subtab-bounties': {
          this.questSubTab = 'bounties';
          this.renderRightPanel();
          break;
        }
        case 'accept-bounty': {
          const contractId = target.getAttribute('data-contract-id');
          if (contractId) {
            const res = this.engine.acceptBounty(contractId);
            if (!res.ok) {
              this.showToast(res.reason ?? 'Failed to accept contract.');
            } else {
              soundEffects.playUiClick();
              this.showToast('Bounty contract accepted!');
              this.renderRightPanel();
            }
          }
          break;
        }
        case 'abandon-bounty': {
          const res = this.engine.abandonBounty();
          if (!res.ok) {
            this.showToast(res.reason ?? 'Failed to abandon contract.');
          } else {
            soundEffects.playUiClick();
            this.showToast('Bounty contract abandoned.');
            this.renderRightPanel();
          }
          break;
        }
        case 'reroll-bounties': {
          this.engine.rerollBounties();
          soundEffects.playUiClick();
          this.showToast('Bounty board refreshed.');
          this.renderRightPanel();
          break;
        }
        case 'claim-bounty': {
          const res = this.engine.claimBountyReward();
          if (!res.ok) {
            this.showToast(res.reason ?? 'Cannot claim reward.');
          } else {
            soundEffects.playCoinPickupChime();
            this.showToast(`Claimed ${res.rewardCoins} Coins and bounty rewards!`);
            this.renderRightPanel();
            this.renderTopLeftOrbs();
          }
          break;
        }
        case 'toggle-run':
          this.isRunEnabled = !this.isRunEnabled;
          this.onRunToggle?.(this.isRunEnabled);
          this.renderTopLeftOrbs();
          break;
        case 'toggle-auto-retaliate':
          this.engine.setAutoRetaliate(!this.engine.state.autoRetaliate);
          break;
        case 'toggle-audio':
          soundEffects.toggleMute();
          this.syncAudioButton();
          this.saveAudioSettings();
          break;
        case 'toggle-music':
          this.musicPlayer.toggle();
          this.syncMusicButton();
          this.saveAudioSettings();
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
        case 'switch-character':
          this.handleSave(true);
          this.engine.stopTask?.();
          this.onSwitchCharacter?.();
          break;
        case 'report-bug':
          this.openBugReportModal();
          break;
        case 'report-bug-github': {
          const desc = (this.root.querySelector('[data-role="bug-desc"]') as HTMLTextAreaElement | null)?.value ?? '';
          const url = buildBugReportUrl(this.collectBugContext(desc));
          window.open(url, '_blank');
          // The issue is submitted in GitHub; close the in-game form immediately
          // so it cannot linger behind the browser tab.
          this.closeBugReportModal();
          break;
        }
        case 'report-bug-copy': {
          const desc = (this.root.querySelector('[data-role="bug-desc"]') as HTMLTextAreaElement | null)?.value ?? '';
          const text = buildBugReport(this.collectBugContext(desc));
          navigator.clipboard?.writeText(text);
          this.showToast('Report copied to clipboard');
          break;
        }
        case 'respawn': {
          const pose = this.onRespawn?.();
          if (pose) {
            this.engine.state.playerX = pose.x;
            this.engine.state.playerY = pose.y;
            this.engine.state.playerZ = pose.z;
            this.engine.state.playerRotY = pose.rotY;
            // Clear all enemy aggro/combat pursuit so nothing chases the player
            // after the teleport.
            const enemies = this.engine.state.worldEnemies;
            if (enemies) {
              for (const key of Object.keys(enemies)) {
                this.engine.dropEnemyAggro(key);
              }
            }
          }
          this.handleSave(true);
          break;
        }
        case 'stop-task':
          this.engine.stopTask();
          break;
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
        case 'cast-teleport': {
          const teleportId = target.getAttribute('data-id');
          if (teleportId && canAffordSpellbookTeleport(this.engine.state, teleportId)) {
            const res = attemptSpellbookTeleport(this.engine.state, teleportId);
            if (res.ok) {
              soundEffects.playSpellCast();
              this.showToast(`Teleported to ${res.teleport!.destination.name}.`);
            } else {
              this.showToast(res.reason ?? 'Teleport failed.');
            }
            this.engine.replaceState(this.engine.state);
            this.renderRightPanel();
          }
          break;
        }
        case 'board-charter': {
          const routeId = target.getAttribute('data-id');
          if (routeId && canAffordCharterTravel(this.engine.state, routeId)) {
            const res = attemptCharterTravel(this.engine.state, routeId);
            if (res.ok) {
              soundEffects.playCoinPickupChime();
              this.showToast(`Traveled by ${res.route!.vesselName} to ${res.route!.to.name}.`);
            } else {
              this.showToast(res.reason ?? 'Charter failed.');
            }
            this.engine.replaceState(this.engine.state);
            this.renderRightPanel();
          }
          break;
        }
        case 'station-sub': {
          const sub = target.getAttribute('data-id') as ArtisanSubTab | null;
          if (sub) {
            this.activeStationModal = sub;
            this.selectedStationRecipe = null; // new sub-tab: wait for explicit choice
            this.renderModal();
          }
          break;
        }
        case 'select-station-recipe': {
          const recipeId = target.getAttribute('data-id');
          if (recipeId && this.activeStationModal) {
            this.selectedStationRecipe = { sub: this.activeStationModal, id: recipeId };
            this.renderModal();
          }
          break;
        }
        case 'cook': {
          if (this.selectedStationRecipe?.sub === 'cooking') {
            this.engine.startCooking(this.selectedStationRecipe.id);
            this.selectedStationRecipe = null;
            this.activeStationModal = null;
            this.renderModal();
          }
          break;
        }
        case 'smith': {
          if (this.selectedStationRecipe?.sub === 'smithing') {
            this.engine.startSmithing(this.selectedStationRecipe.id);
            this.selectedStationRecipe = null;
            this.activeStationModal = null;
            this.renderModal();
          }
          break;
        }
        case 'craft': {
          if (this.selectedStationRecipe?.sub === 'crafting') {
            this.engine.startCrafting(this.selectedStationRecipe.id);
            this.selectedStationRecipe = null;
            this.activeStationModal = null;
            this.renderModal();
          }
          break;
        }
        case 'buy-item': {
          const itemId = target.getAttribute('data-id');
          const shopId = this.activeShopId;
          if (itemId && shopId) {
            this.engine.buyFromShop(shopId, itemId, 1);
            if (this.isShopModalOpen) this.refreshShopLists();
          }
          break;
        }
        case 'sell-slot': {
          const idx = Number(target.getAttribute('data-slot'));
          const shopId = this.activeShopId;
          if (Number.isInteger(idx) && shopId) {
            this.engine.sellToShop(shopId, idx, 1);
            if (this.isShopModalOpen) this.refreshShopLists();
          }
          break;
        }
        case 'zoom-out': {
          const dist = Math.min(ZOOM_MAX, this.currentZoomDistance + ZOOM_STEP);
          this.syncZoomDistance(dist);
          this.onZoomChange?.(dist);
          break;
        }
        case 'zoom-in': {
          const dist = Math.max(ZOOM_MIN, this.currentZoomDistance - ZOOM_STEP);
          this.syncZoomDistance(dist);
          this.onZoomChange?.(dist);
          break;
        }
        case 'zoom-reset':
          this.syncZoomDistance(ZOOM_DEFAULT);
          this.onZoomChange?.(ZOOM_DEFAULT);
          break;
        case 'open-char-create':
          this.isDrawerOpen = false;
          this.renderRightPanel();
          this.openCharacterCreation();
          break;
        case 'set-gender': {
          const gender = target.getAttribute('data-id') as Gender | null;
          if (gender) {
            this.captureDraftHeroName();
            this.engine.setGender(gender);
            this.renderModal();
          }
          break;
        }
        case 'set-hair-style': {
          const hairStyle = target.getAttribute('data-id') as HairStyle | null;
          if (hairStyle) {
            this.captureDraftHeroName();
            this.engine.setAppearance({ hairStyle });
            this.renderModal();
          }
          break;
        }
        case 'set-hair-color': {
          const hairColor = target.getAttribute('data-id');
          if (hairColor) {
            this.captureDraftHeroName();
            this.engine.setAppearance({ hairColor });
            this.renderModal();
          }
          break;
        }
        case 'set-skin-color': {
          const skinColor = target.getAttribute('data-id');
          if (skinColor) {
            this.captureDraftHeroName();
            this.engine.setAppearance({ skinColor });
            this.renderModal();
          }
          break;
        }
        case 'set-headgear': {
          const headgear = target.getAttribute('data-id') as HeadgearStyle | null;
          if (headgear) {
            this.captureDraftHeroName();
            this.engine.setAppearance({ headgear });
            this.renderModal();
          }
          break;
        }
        case 'set-tunic': {
          const tunicColor = target.getAttribute('data-id');
          if (tunicColor) {
            this.captureDraftHeroName();
            this.engine.setAppearance({ tunicColor });
            this.renderModal();
          }
          break;
        }
        case 'set-cape': {
          const capeColor = target.getAttribute('data-id');
          if (capeColor) {
            this.captureDraftHeroName();
            this.engine.setAppearance({ capeColor });
            this.renderModal();
          }
          break;
        }
        case 'save-char-create': {
          const input = this.root.querySelector('[data-role="hero-name-input"]') as HTMLInputElement | null;
          const val = input ? input.value : this.draftHeroName;
          const res = this.engine.setPlayerName(val);
          if (!res.ok) {
            this.draftHeroName = val;
            this.charCreateNote = res.reason ?? 'Name must be 2–16 characters.';
            this.renderModal();
            break;
          }
          this.engine.markCharacterCreated(true);
          this.draftHeroName = res.playerName;
          this.charCreateNote = '';
          this.isCharacterCreationOpen = false;
          this.handleSave(true);
          this.renderTopLeftOrbs(false);
          this.renderModal();
          this.onCameraFocusChange?.('gameplay');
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
            if (res.closed) {
              this.onCameraFocusChange?.('gameplay');
            }
          }
          break;
        }
        case 'open-skill-guide': {
          const skillId = (target.getAttribute('data-id') ||
            target.getAttribute('data-skill') ||
            target.closest('.skill-row')?.getAttribute('data-skill')) as SkillId | null;
          if (skillId && ALL_SKILLS.includes(skillId)) {
            this.openSkillGuide(skillId);
          }
          break;
        }
        case 'close-skill-guide': {
          this.closeSkillGuide();
          break;
        }
        case 'close-bug-report': {
          this.closeBugReportModal();
          break;
        }
        case 'close-modal': {
          const hadFocus = this.activeDialogue !== null || this.isCharacterCreationOpen;
          this.activeDialogue = null;
          this.activeStationModal = null;
          this.activeSkillGuideModal = null;
          this.activeQuestLogModal = null;
          this.isShopModalOpen = false;
          this.isBankModalOpen = false;
          this.bankSource = null;
          this.bankSlot = null;
          this.bankQty = 1;
          this.isTesterSandboxOpen = false;
          this.isCharacterCreationOpen = false;
          this.charCreateNote = '';
          this.renderModal();
          if (hadFocus) {
            this.onCameraFocusChange?.('gameplay');
          }
          break;
        }
        case 'close-quest-log': {
          this.closeQuestLog();
          break;
        }
        case 'select-slot': {
          const idx = Number(target.getAttribute('data-slot'));
          if (Number.isInteger(idx) && this.engine.state.inventory[idx]) {
            if (this.isBankModalOpen) {
              // While bank is open, tapping inventory deposits immediately.
              const slot = this.engine.state.inventory[idx];
              if (slot) {
                const qty =
                  this.bankQty === 'all'
                    ? countItem(this.engine.state.inventory, slot.itemId)
                    : this.bankQty;
                const res = this.engine.deposit(slot.itemId, qty);
                if (res.ok) this.handleSave(true);
                if (this.isBankModalOpen) this.refreshBankGrids();
              }
              break;
            }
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
        case 'bank-select-inventory': {
          const idx = Number(target.getAttribute('data-slot'));
          if (Number.isInteger(idx)) {
            const slot = this.engine.state.inventory[idx];
            if (slot) {
              const qty =
                this.bankQty === 'all'
                  ? countItem(this.engine.state.inventory, slot.itemId)
                  : this.bankQty;
              const res = this.engine.deposit(slot.itemId, qty);
              if (res.ok) this.handleSave(true);
              this.bankSlot = null;
              if (this.isBankModalOpen) this.refreshBankGrids();
            }
          }
          break;
        }
        case 'bank-select-bank': {
          const idx = Number(target.getAttribute('data-slot'));
          if (Number.isInteger(idx)) {
            const slot = this.engine.state.bank[idx];
            if (slot) {
              const qty = this.bankQty === 'all' ? slot.quantity : this.bankQty;
              const res = this.engine.withdraw(slot.itemId, qty);
              if (res.ok) this.handleSave(true);
              this.bankSlot = null;
              if (this.isBankModalOpen) this.refreshBankGrids();
            }
          }
          break;
        }
        case 'bank-qty': {
          const qty = target.getAttribute('data-qty');
          if (qty === '1' || qty === '5' || qty === '10' || qty === 'all') {
            this.bankQty = (qty === 'all' ? 'all' : Number(qty)) as 1 | 5 | 10 | 'all';
            this.renderModal();
          }
          break;
        }
        case 'bank-deposit': {
          if (this.bankSource === 'inventory' && this.bankSlot !== null) {
            const slot = this.engine.state.inventory[this.bankSlot];
            if (slot) {
              const qty =
                this.bankQty === 'all'
                  ? countItem(this.engine.state.inventory, slot.itemId)
                  : this.bankQty;
              const res = this.engine.deposit(slot.itemId, qty);
              if (res.ok) this.handleSave(true);
              this.bankSlot = null;
              if (this.isBankModalOpen) this.refreshBankGrids();
            }
          }
          break;
        }
        case 'bank-withdraw': {
          if (this.bankSource === 'bank' && this.bankSlot !== null) {
            const slot = this.engine.state.bank[this.bankSlot];
            if (slot) {
              const qty = this.bankQty === 'all' ? slot.quantity : this.bankQty;
              const res = this.engine.withdraw(slot.itemId, qty);
              if (res.ok) this.handleSave(true);
              this.bankSlot = null;
              if (this.isBankModalOpen) this.refreshBankGrids();
            }
          }
          break;
        }
        case 'bank-deposit-all': {
          const res = this.engine.depositInventory();
          if (res.ok) this.handleSave(true);
          this.bankSlot = null;
          if (this.isBankModalOpen) this.refreshBankGrids();
          break;
        }
        case 'open-tester-sandbox': {
          this.openTesterSandbox();
          break;
        }
        case 'lock-dev-mode': {
          this.lockDevMode();
          break;
        }
        case 'sandbox-qty': {
          const qty = target.getAttribute('data-qty');
          if (qty === '1' || qty === '10' || qty === '100' || qty === '1000') {
            this.sandboxQty = Number(qty) as 1 | 10 | 100 | 1000;
            this.renderModal();
          }
          break;
        }
        case 'sandbox-spawn-item': {
          const itemId = target.getAttribute('data-id');
          if (!itemId) break;
          const res = this.engine.spawnItem(itemId, this.sandboxQty);
          this.showToast(
            res.ok
              ? `Spawned ${res.added}x ${getItemDef(itemId)?.name ?? itemId}.`
              : (res.reason ?? 'Spawn failed.')
          );
          if (res.ok) this.handleSave(true);
          this.renderModal();
          break;
        }
        case 'sandbox-gold': {
          const res = this.engine.spawnItem('coins', 10000);
          this.showToast(res.ok ? 'Added 10,000 Gold.' : (res.reason ?? 'Spawn failed.'));
          if (res.ok) this.handleSave(true);
          this.renderModal();
          break;
        }
        case 'sandbox-set-skill': {
          const skillId = this.root.querySelector(
            '[data-role="sandbox-skill"]'
          ) as HTMLSelectElement | null;
          const levelInput = this.root.querySelector(
            '[data-role="sandbox-skill-level"]'
          ) as HTMLInputElement | null;
          if (!skillId || !levelInput) break;
          const skill = skillId.value as SkillId;
          const level = Number(levelInput.value);
          this.sandboxSkillId = skill;
          const res = this.engine.setSkillLevel(skill, level);
          if (res.ok) {
            this.handleSave(true);
            this.showToast(`${skill} set to level ${Math.floor(level)}.`);
            this.renderModal();
          } else {
            this.showToast(res.reason ?? 'Could not set skill level.');
          }
          break;
        }
        case 'sandbox-teleport': {
          const teleportId = target.getAttribute('data-id');
          if (!teleportId) break;
          const destination = TESTER_TELEPORTS.find((t) => t.id === teleportId);
          if (!destination) break;
          const res = this.engine.teleportTo(destination.id);
          if (!res.ok) {
            this.showToast(res.reason ?? 'Teleport failed.');
            break;
          }
          if (this.onTeleport) {
            this.onTeleport({
              x: destination.x,
              y: this.engine.state.playerY,
              z: destination.z,
              rotY: destination.rotY
            });
          } else {
            const debugApi = (
              window as unknown as {
                __ELDORIA_DEBUG__?: {
                  setPlayerPosition: (x: number, z: number, rotY?: number) => void;
                };
              }
            ).__ELDORIA_DEBUG__;
            debugApi?.setPlayerPosition(destination.x, destination.z, destination.rotY);
          }
          this.handleSave(true);
          this.renderModal();
          this.showToast(`Teleported to ${destination.label}.`);
          break;
        }
        case 'sandbox-full-restore': {
          this.engine.restoreFull();
          // Prayer points are not persisted in GameState; the quick-prayer orb
          // is restored to its active/full visual state alongside HP and RN.
          this.isPrayerActive = true;
          this.renderTopLeftOrbs(true);
          this.handleSave(true);
          this.renderModal();
          this.showToast('HP, PR and RN restored.');
          break;
        }
      }
    });

    // OSRS-style hold-to-lift item dragging for Inventory and Bank grids.
    // pointerdown on a filled slot starts a ~350ms press; lifting creates a
    // floating icon that follows the pointer. Releasing over another slot
    // swaps/moves the item and persists the new order; releasing on the same
    // slot without dragging still opens "Choose Option" via the click path.
    this.root.addEventListener('pointerdown', (event) => this.onRootPointerDown(event as PointerEvent));
    this.root.addEventListener('pointermove', (event) => this.onRootPointerMove(event as PointerEvent));
    this.root.addEventListener('pointerup', (event) => this.onRootPointerUp(event as PointerEvent));
    this.root.addEventListener('pointercancel', () => this.onRootPointerCancel());
    this.root.addEventListener('touchend', (event) => this.onRootTouchEnd(event as TouchEvent));
    this.root.addEventListener('touchcancel', () => this.onRootTouchCancel());

    window.addEventListener('focus', this.handleWindowFocus);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private cancelDragPress(): void {
    if (this.dragPressTimer) {
      clearTimeout(this.dragPressTimer);
      this.dragPressTimer = null;
    }
  }

  private slotSide(slotEl: HTMLElement): 'inventory' | 'bank' {
    return slotEl.closest('[data-role="bank-bank-grid"]') ? 'bank' : 'inventory';
  }

  private slotIndex(slotEl: HTMLElement): number | null {
    const idx = Number(slotEl.getAttribute('data-slot-index') ?? slotEl.getAttribute('data-slot'));
    return Number.isInteger(idx) ? idx : null;
  }

  /** Deposits the tapped inventory slot into the bank right away while the Bank modal is open. */
  private depositInventorySlot(index: number): void {
    const slot = this.engine.state.inventory[index];
    if (!slot) return;
    const qty =
      this.bankQty === 'all'
        ? countItem(this.engine.state.inventory, slot.itemId)
        : this.bankQty;
    const res = this.engine.deposit(slot.itemId, qty);
    if (res.ok) this.handleSave(true);
    this.bankSource = null;
    this.bankSlot = null;
    this.selectedInventorySlot = null;
    if (this.isBankModalOpen) {
      this.refreshBankGrids();
      this.renderRightPanel(); // keeps an open Backpack drawer in sync
    }
  }

  /** Withdraws the tapped bank slot right away while the Bank modal is open. */
  private withdrawBankSlot(index: number): void {
    const slot = this.engine.state.bank[index];
    if (!slot) return;
    const qty = this.bankQty === 'all' ? slot.quantity : this.bankQty;
    const res = this.engine.withdraw(slot.itemId, qty);
    if (res.ok) this.handleSave(true);
    this.bankSource = null;
    this.bankSlot = null;
    this.selectedInventorySlot = null;
    if (this.isBankModalOpen) {
      this.refreshBankGrids();
      this.renderRightPanel();
    }
  }

  // OSRS-style hold-to-lift: ~350ms press on a filled slot lifts the item with
  // a floating icon. Moving > 8px before lift cancels the press so pan-y
  // scrolling keeps working.
  private onRootPointerDown(event: PointerEvent): void {
    if (this.isDragging) return;
    const slotEl = ((event.target as HTMLElement | null)?.closest(
      '.inv-slot:not(.empty):not([disabled]), .bank-slot:not(.empty):not([disabled])'
    ) as HTMLElement | null);
    if (!slotEl) return;
    const index = this.slotIndex(slotEl);
    if (index === null) return;
    const side = this.slotSide(slotEl);
    if (side === 'bank' && !this.isBankModalOpen) return;
    if (side === 'inventory' && this.activeRightTab !== 'inventory' && !this.isBankModalOpen) return;
    this.cancelDragPress();
    this.dragCandidate = { el: slotEl, side, index };
    this.dragStartX = event.clientX;
    this.dragStartY = event.clientY;
    this.dragPressTimer = setTimeout(() => this.startDrag(slotEl, event.clientX, event.clientY), DRAG_PRESS_MS);
  }

  private startDrag(slotEl: HTMLElement, clientX: number, clientY: number): void {
    this.dragPressTimer = null;
    this.isDragging = true;
    this.dragSource = { side: this.dragCandidate!.side, index: this.dragCandidate!.index };
    this.dragSourceEl = slotEl;
    this.dragCandidate = null;
    this.dragLastX = clientX;
    this.dragLastY = clientY;
    this.dragIconEl = this.createDragIcon(slotEl);
    this.dragIconEl.style.left = `${clientX}px`;
    this.dragIconEl.style.top = `${clientY}px`;
    slotEl.classList.add('is-dragging');
    slotEl.style.touchAction = 'none';

    // Lock native scrolling on the scroll container the instant the item lifts,
    // so iOS Safari cannot scroll the panel and never fires pointercancel.
    // touch-action: pan-y is restored in endDrag() on pointerup/pointercancel.
    this.dragScrollEl = this.dragScrollContainerFor(slotEl);
    if (this.dragScrollEl) {
      this.dragScrollEl.style.touchAction = 'none';
      this.dragTouchMoveListener = (e: Event) => e.preventDefault();
      this.dragScrollEl.addEventListener('touchmove', this.dragTouchMoveListener, TOUCH_MOVE_OPTIONS);
    }
    this.startDragScrollLoop();
  }

  // Picks the scroll container that moves under the finger while dragging:
  // a bank grid inside the bank modal, otherwise the right drawer body.
  private dragScrollContainerFor(slotEl: HTMLElement): HTMLElement | null {
    const bankGrid = slotEl.closest(
      '[data-role="bank-inv-grid"], [data-role="bank-bank-grid"]'
    ) as HTMLElement | null;
    if (bankGrid) return bankGrid;
    return this.rightBodyEl;
  }

  private createDragIcon(slotEl: HTMLElement): HTMLElement {
    const icon = slotEl.querySelector('[data-role="item-icon"]');
    const qtyText = slotEl.querySelector('.inv-slot-qty')?.textContent;
    const el = document.createElement('div');
    el.className = 'inv-drag-icon';
    el.style.position = 'fixed';
    el.style.left = '0';
    el.style.top = '0';
    el.style.width = '28px';
    el.style.height = '28px';
    el.style.pointerEvents = 'none';
    el.style.zIndex = '2000';
    el.style.opacity = '0.95';
    el.style.border = '1px solid var(--brass-bright)';
    el.style.borderRadius = '3px';
    el.style.background = 'rgba(255, 255, 255, 0.06)';
    el.style.padding = '2px';
    el.style.display = 'inline-flex';
    el.style.alignItems = 'center';
    el.style.justifyContent = 'center';
    el.style.filter = 'drop-shadow(0 4px 12px rgba(0, 0, 0, 0.75))';
    el.style.touchAction = 'none';
    if (icon) el.appendChild(icon.cloneNode(true));
    if (qtyText) {
      const qty = document.createElement('span');
      qty.textContent = qtyText;
      qty.style.fontSize = '8px';
      qty.style.fontWeight = '800';
      qty.style.color = '#fde047';
      qty.style.position = 'absolute';
      qty.style.bottom = '2px';
      qty.style.right = '2px';
      qty.style.textShadow = '0 1px 2px #000';
      el.appendChild(qty);
    }
    document.body.appendChild(el);
    return el;
  }

  private elementUnderPointer(event: PointerEvent): HTMLElement | null {
    if (typeof document.elementFromPoint === "function") {
      try {
        return document.elementFromPoint(event.clientX, event.clientY) as HTMLElement | null;
      } catch (e) {
        // fall through
      }
    }
    return (event.target as HTMLElement | null);
  }

  private onRootPointerMove(event: PointerEvent): void {
    if (this.isDragging) {
      event.preventDefault();
      this.dragLastX = event.clientX;
      this.dragLastY = event.clientY;
      if (this.dragIconEl) {
        this.dragIconEl.style.left = `${event.clientX}px`;
        this.dragIconEl.style.top = `${event.clientY}px`;
      }
      const under = this.elementUnderPointer(event) as HTMLElement | null;
      this.updateDragHover(under);
      this.startDragScrollLoop();
      return;
    }
    if (!this.dragCandidate) return;
    const dx = event.clientX - this.dragStartX;
    const dy = event.clientY - this.dragStartY;
    if (Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
      // Move before lift: cancel the hold so pan-y scrolling still works, but
      // keep the candidate so a release on the same slot still selects it.
      this.cancelDragPress();
    }
  }

  private updateDragHover(target: HTMLElement | null): void {
    if (!target || !this.dragSourceEl) return;
    const under = target.closest('[data-slot-index], [data-slot], .inv-slot, .bank-slot') as HTMLElement | null;
    this.applyDragHover(under);
  }

  // Highlights the slot under the pointer. Re-run every frame while
  // auto-scrolling so the hovered slot stays live as the list scrolls.
  private applyDragHover(slotEl: HTMLElement | null): void {
    if (this.dragHover?.el && this.dragHover.el !== slotEl) {
      this.dragHover.el.classList.remove('is-drag-over');
    }
    this.dragHover = null;
    if (!slotEl || !this.dragSourceEl) return;
    const index = this.slotIndex(slotEl);
    if (index === null) return;
    this.dragHover = { el: slotEl, side: this.slotSide(slotEl), index };
    slotEl.classList.add('is-drag-over');
  }

  // Hit-tests the slot under the given viewport point, exactly as required
  // during drag: document.elementFromPoint(x, y)?.closest('[data-slot-index]'),
  // falling back to the plain data-slot attribute and slot classes.
  private slotAtPoint(x: number, y: number): HTMLElement | null {
    let under: HTMLElement | null = null;
    if (typeof document.elementFromPoint === 'function') {
      try {
        under = document.elementFromPoint(x, y) as HTMLElement | null;
      } catch {
        // jsdom / non-browser environments: no hit-testing available.
      }
    }
    if (!under) return null;
    return under.closest('[data-slot-index], [data-slot], .inv-slot, .bank-slot') as HTMLElement | null;
  }

  private onRootPointerUp(event: PointerEvent): void {
    this.cancelDragPress();
    if (this.isDragging) {
      this.completeDrag(event);
      return;
    }
    // Short tap (release without lifting): still opens "Choose Option"
    // (select-slot detail, or bank select) on the slot under the pointer,
    // mirroring the synthesized click that short taps produce on real devices.
    if (this.dragCandidate) {
      const upUnder = this.elementUnderPointer(event) as HTMLElement | null;
      const upSlot = (upUnder?.closest('[data-slot-index], [data-slot], .inv-slot, .bank-slot') as HTMLElement | null);
      this.dragCandidate = null;
      if (upSlot) this.handleSlotTap(upSlot);
    }
  }

  private handleSlotTap(slotEl: HTMLElement): void {
    const index = this.slotIndex(slotEl);
    if (index === null) return;
    const side = this.slotSide(slotEl);
    this.pointerTapSlot = { side, slot: index, time: Date.now() };

    // While the Bank modal is open, tapping ANY item slot is an immediate
    // bank transaction using the active quantity selector (1 / 5 / 10 / All):
    // inventory slots deposit into the bank, bank slots withdraw from it.
    // This applies both inside the modal's inventory grid and in the main
    // Backpack side drawer; the backpack's equip / eat / drink / drop actions
    // are never available while the bank is open.
    if (this.isBankModalOpen) {
      soundEffects.playUiClick();
      if (side === 'inventory') this.depositInventorySlot(index);
      else this.withdrawBankSlot(index);
      return;
    }

    if (side === 'inventory') {
      const slot = this.engine.state.inventory[index];
      if (!slot) return;
      const action = getPrimaryItemAction(slot.itemId);
      if (action === 'eat' || action === 'drink' || action === 'equip') {
        // One tap executes the item's primary usable action (OSRS-style):
        // Eat for food, Drink for potions, Equip/Wield for gear. Bury (bones)
        // and Read (quest notes/clues) have no engine verb in this build, so
        // they fall through to select + action bar below.
        const res =
          action === 'eat'
            ? this.engine.eat(index)
            : action === 'drink'
              ? this.engine.drink(index)
              : this.engine.equip(index);
        if (res.ok) this.handleSave(true);
        // Keep the selection highlight only while the tapped item still
        // occupies the slot (a displaced/stacked replacement is a different
        // item and can be tapped on its own).
        const remaining = this.engine.state.inventory[index];
        this.selectedInventorySlot = remaining && remaining.itemId === slot.itemId ? index : null;
        this.renderRightPanel();
      } else {
        // No usable primary action (Drop only, e.g. Thread, Water Rune,
        // Iron Bar): select the item and reveal the action bar. A single tap
        // never drops the item, so materials can't be lost by accident.
        this.selectedInventorySlot = index;
        this.renderRightPanel();
      }
      return;
    }
    const bankAction = slotEl.getAttribute('data-action');
    if (bankAction === 'bank-select-inventory') {
      this.bankSource = 'inventory';
      this.bankSlot = index;
      this.renderModal();
    } else if (bankAction === 'bank-select-bank') {
      this.bankSource = 'bank';
      this.bankSlot = index;
      this.renderModal();
    }
  }

  private completeDrag(event: PointerEvent): void {
    const source = this.dragSource;
    const sourceEl = this.dragSourceEl;
    const under = this.elementUnderPointer(event) as HTMLElement | null;
    const target =
      this.dragHover?.el ??
      (under?.closest('[data-slot-index], [data-slot], .inv-slot, .bank-slot') as HTMLElement | null) ??
      null;
    this.endDrag();
    if (!source || !sourceEl || !target) return;
    const targetIndex = this.slotIndex(target);
    if (targetIndex === null) return;
    const targetSide = this.slotSide(target);

    if (targetSide === source.side) {
      // Reorder within the same grid: OSRS drag swaps the two slots.
      if (source.side === 'inventory') {
        this.engine.swapInventorySlots(source.index, targetIndex);
      } else {
        this.engine.swapBankSlots(source.index, targetIndex);
      }
    } else if (source.side === 'inventory' && targetSide === 'bank') {
      // Drag an inventory slot onto the bank: deposit the whole stack.
      const slot = this.engine.state.inventory[source.index];
      if (slot) this.engine.deposit(slot.itemId, slot.quantity);
    } else if (source.side === 'bank' && targetSide === 'inventory') {
      // Drag a bank slot onto the inventory: withdraw the whole stack.
      const slot = this.engine.state.bank[source.index];
      if (slot) this.engine.withdraw(slot.itemId, slot.quantity);
    } else {
      return; // drop target not part of this inventory/bank context
    }

    this.handleSave(true); // persist reorder to eldoria_rpg_save_v1
    this.selectedInventorySlot = null;
    this.bankSource = null;
    this.bankSlot = null;
    this.renderRightPanel();
    if (this.isBankModalOpen) this.refreshBankGrids();
    // A drag ends on pointerup; the synthesized click that follows on iOS
    // must not re-run the slot action against the drop target.
    this.pointerTapSlot = {
      side: targetSide ?? this.dragSource?.side,
      slot: targetIndex ?? this.dragSource?.index,
      time: Date.now()
    };
  }

  private endDrag(): void {
    if (this.dragRaf !== null) {
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this.dragRaf);
      this.dragRaf = null;
    }
    if (this.dragTouchMoveListener && this.dragScrollEl) {
      this.dragScrollEl.removeEventListener('touchmove', this.dragTouchMoveListener, TOUCH_MOVE_OPTIONS);
      this.dragTouchMoveListener = null;
    }
    if (this.dragScrollEl) {
      // Restore native pan-y scrolling immediately once the finger releases.
      this.dragScrollEl.style.touchAction = '';
      this.dragScrollEl = null;
    }
    if (this.dragIconEl) {
      this.dragIconEl.remove();
      this.dragIconEl = null;
    }
    if (this.dragSourceEl) {
      this.dragSourceEl.classList.remove('is-dragging');
      this.dragSourceEl.style.touchAction = '';
      this.dragSourceEl = null;
    }
    if (this.dragHover?.el) {
      this.dragHover.el.classList.remove('is-drag-over');
    }
    this.dragHover = null;
    this.dragSource = null;
    this.isDragging = false;
  }

  private startDragScrollLoop(): void {
    if (this.dragRaf !== null) return;
    if (typeof requestAnimationFrame !== 'function') return;
    this.dragRaf = requestAnimationFrame(() => this.dragScrollLoop());
  }

  private dragScrollLoop(): void {
    if (!this.isDragging || !this.dragScrollEl) {
      this.dragRaf = null;
      return;
    }
    const container = this.dragScrollEl;
    const rect = container.getBoundingClientRect();
    const y = this.dragLastY;
    let delta = 0;
    if (y < rect.top + DRAG_EDGE_PX) delta = -DRAG_SCROLL_PX; // finger near top edge
    else if (y > rect.bottom - DRAG_EDGE_PX) delta = DRAG_SCROLL_PX; // finger near bottom edge
    if (delta !== 0) {
      const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
      container.scrollTop = Math.min(maxScroll, Math.max(0, container.scrollTop + delta));
    }
    // Re-run the hit-test on every frame so the slot under the finger updates
    // live while the list scrolls under the drag icon.
    this.applyDragHover(this.slotAtPoint(this.dragLastX, this.dragLastY));
    if (this.isDragging) {
      this.dragRaf = requestAnimationFrame(() => this.dragScrollLoop());
    } else {
      this.dragRaf = null;
    }
  }

  private onRootTouchEnd(event: TouchEvent): void {
    if (!this.isDragging) return;
    const touch = event.changedTouches[0];
    this.completeDrag({
      clientX: touch.clientX,
      clientY: touch.clientY,
      target: touch.target as HTMLElement | null
    } as unknown as PointerEvent);
  }

  private onRootTouchCancel(): void {
    this.cancelDragPress();
    this.dragCandidate = null;
    this.endDrag();
  }

  private onRootPointerCancel(): void {
    this.cancelDragPress();
    this.dragCandidate = null;
    this.endDrag();
  }

  public isDrawerOpenState(): boolean {
    return this.isDrawerOpen;
  }

  public setRightTab(tab: RightPanelTab, open = true): void {
    this.activeRightTab = tab;
    this.isDrawerOpen = open;
    this.renderRightPanel();
  }

  public updateViewportOrientation(width?: number, height?: number): boolean {
    const w = width ?? (typeof window !== 'undefined' ? window.innerWidth : 844);
    const h = height ?? (typeof window !== 'undefined' ? window.innerHeight : 390);
    const portrait = isPortraitViewport(w, h);
    this.hudRoot.classList.toggle('is-portrait', portrait);
    return portrait;
  }

  public unlockAudio(): void {
    soundEffects.unlock();
    this.musicPlayer.unlock();
  }

  /**
   * Call every frame from the render loop after the player pose has been
   * synced, so the music zone follows the authoritative world coordinates
   * (playerX/playerZ) even when the engine emits nothing that frame.
   */
  public syncMusicZone(): void {
    this.musicPlayer.updateZone(this.engine.state);
  }

  public syncAreaTitle(): void {
    const zone = detectMusicZone(this.engine.state);
    const nameMap: Record<string, string> = {
      oakhaven: 'Oakhaven Keep',
      dawnport: 'Dawnport',
      wilderness: "King's Road",
      combat: null as any
    };
    const name = nameMap[zone];
    if (!name || name === this.currentAreaName) return;
    this.currentAreaName = name;
    const el = this.areaBannerEl;
    if (!el) return;
    if (this.areaBannerTimer !== null) window.clearTimeout(this.areaBannerTimer);
    el.textContent = '';
    const title = document.createElement('div');
    title.className = 'area-banner__title';
    title.textContent = name;
    const divider = document.createElement('div');
    divider.className = 'area-banner__divider';
    el.appendChild(title);
    el.appendChild(divider);
    el.classList.remove('area-banner--out');
    el.classList.add('area-banner--in');
    this.areaBannerTimer = window.setTimeout(() => {
      el.classList.remove('area-banner--in');
      el.classList.add('area-banner--out');
      this.areaBannerTimer = null;
    }, 2200);
  }
  public handleSave(silent = false): boolean {
    const res = this.characterSlotId
      ? saveCharacterSlot(this.storage, this.characterSlotId, this.engine.state)
      : saveGame(this.engine.state, this.storage);
    this.lastAutoSaveTick = this.engine.state.tickCount;
    this.statusMessage = res.ok ? (silent ? 'Auto-saved' : 'Saved') : 'Save failed';
    this.saveBadgeEl.textContent = this.statusMessage;
    return res.ok;
  }

  public handleLoad(): boolean {
    const res: LoadResult = this.characterSlotId
      ? loadCharacterSlot(this.storage, this.characterSlotId)
      : loadGame(this.storage);
    this.engine.replaceState(res.state);
    this.selectedInventorySlot = null;
    const hadFocus = this.activeDialogue !== null || this.isCharacterCreationOpen;
    this.activeDialogue = null;
    this.activeStationModal = null;
    this.isShopModalOpen = false;
    this.isCharacterCreationOpen = false;
    this.charCreateNote = '';
    this.draftHeroName = res.state.playerName;
    this.lastKillTotal = this.getKillTotal(res.state);
    this.lastAutoSaveTick = res.state.tickCount;
    this.statusMessage = res.ok
      ? 'Loaded'
      : res.recoveredFromError
        ? 'Save corrupt — reset'
        : 'No save found';
    this.saveBadgeEl.textContent = this.statusMessage;
    this.renderModal();
    if (hadFocus) this.onCameraFocusChange?.('gameplay');
    return res.ok;
  }

  public handleReset(): void {
    if (this.characterSlotId) {
      deleteCharacterSlot(this.storage, this.characterSlotId);
    } else {
      resetSave(this.storage);
    }
    const fresh = createInitialGameState();
    this.engine.replaceState(fresh);
    this.selectedInventorySlot = null;
    this.activeDialogue = null;
    this.activeStationModal = null;
    this.isShopModalOpen = false;
    this.charCreateNote = '';
    this.draftHeroName = 'Rowan';
    this.lastKillTotal = 0;
    this.lastAutoSaveTick = 0;
    this.statusMessage = 'Reset';
    this.saveBadgeEl.textContent = this.statusMessage;
    this.isCharacterCreationOpen = true;
    this.renderModal();
    this.onCameraFocusChange?.('character_creation', undefined, true);
  }

  private handleEngineUpdate(state: GameState): void {
    const killTotal = this.getKillTotal(state);
    if (killTotal > this.lastKillTotal || state.tickCount - this.lastAutoSaveTick >= 20) {
      this.lastKillTotal = killTotal;
      this.handleSave(true);
    }
    this.onStateSync?.(state);
    this.musicPlayer.updateZone(state);
    this.renderLiveUpdate();
    if (this.isShopModalOpen) {
      const sig = JSON.stringify({ inv: this.engine.state.inventory, shop: this.activeShopId });
      if (sig !== this.lastShopRenderSig) {
        this.lastShopRenderSig = sig;
        this.refreshShopLists();
      }
    }
    if (this.isBankModalOpen) {
      const sig = JSON.stringify({ inv: this.engine.state.inventory, bank: this.engine.state.bank });
      if (sig !== this.lastBankRenderSig) {
        this.lastBankRenderSig = sig;
        this.refreshBankGrids();
      }
    }
    if (this.activeQuestLogModal) {
      this.refreshQuestLog();
    }
  }

  public renderAll(): void {
    this.renderTopLeftOrbs(true);
    this.renderTopCenter(true);
    this.renderEventLog(true);
    this.renderRightPanel(true);
    this.syncAudioButton();
    this.syncMusicButton();
    this.saveBadgeEl.textContent = this.statusMessage;
  }

  private renderLiveUpdate(): void {
    this.renderTopLeftOrbs(false);
    this.renderTopCenter(false);
    this.renderEventLog(false);
    this.renderRightPanel(false);
    this.syncAudioButton();
    this.syncMusicButton();
    this.saveBadgeEl.textContent = this.statusMessage;
  }

  private syncAudioButton(): void {
    const muted = soundEffects.isMutedState();
    this.root.querySelectorAll('button[data-action="toggle-audio"]').forEach((btn) => {
      btn.textContent = muted ? 'Muted' : 'SFX On';
      btn.setAttribute('aria-pressed', String(muted));
      btn.classList.toggle('is-muted', muted);
    });
  }

  private syncMusicButton(): void {
    const on = this.musicPlayer.isEnabled();
    this.root.querySelectorAll('button[data-action="toggle-music"]').forEach((btn) => {
      btn.textContent = on ? 'Music On' : 'Music Off';
      btn.setAttribute('aria-pressed', String(on));
      btn.classList.toggle('is-muted', !on);
    });
  }

  private syncChatState(): void {
    this.chatBoxEl.classList.toggle('is-collapsed', !this.isChatExpanded);
    const btn = this.chatBoxEl.querySelector('button[data-action="toggle-chat"]');
    if (btn) {
      btn.setAttribute('aria-expanded', String(this.isChatExpanded));
      btn.textContent = this.isChatExpanded ? '▾' : '▸';
    }
    this.renderEventLog(true);
  }

  private getRunOrbValue(): string {
    if (!this.isRunEnabled) return 'WLK';
    const energy = this.engine.state.runEnergy;
    if (!Number.isFinite(energy) || energy <= 0) return 'WLK';
    return `${Math.max(1, Math.round(energy))}%`;
  }

  /** Auto-drop to walking once Run Energy is exhausted so the player can regen. */
  private syncRunEnergyState(): void {
    const energy = this.engine.state.runEnergy;
    if (this.isRunEnabled && Number.isFinite(energy) && energy <= 0) {
      this.isRunEnabled = false;
      this.onRunToggle?.(false);
    }
  }

  private syncHpOrbPulse(hpPct: number): void {
    const hpOrb = this.topLeftEl.querySelector('[data-role="hp-orb"]') as HTMLElement | null;
    if (!hpOrb) return;
    const isLow = hpPct < 30;
    hpOrb.classList.toggle('is-low', isLow);
    hpOrb.classList.toggle('is-critical', isLow);
    hpOrb.classList.toggle('low', isLow);
    hpOrb.setAttribute('data-low-hp', isLow ? 'true' : 'false');
    hpOrb.setAttribute('aria-label', isLow ? 'Hitpoints low' : 'Hitpoints');
  }

  private renderTopLeftOrbs(force = false): void {
    this.syncRunEnergyState();
    const state = this.engine.state;
    const combatLevel = calculateCombatLevel(state.skills);
    const maxHp = Math.max(1, state.skills.hitpoints.level);
    const hpPct = Math.max(0, Math.min(100, (state.currentHp / maxHp) * 100));
    const currentPr = state.currentPrayer ?? 10;
    const maxPr = Math.max(1, state.maxPrayer ?? 10);
    const prayerPct = Math.max(0, Math.min(100, (currentPr / maxPr) * 100));
    const hasActivePrayers = (state.activePrayers?.length ?? 0) > 0;
    const gold = countItem(state.inventory, 'coins');
    const hintText = this.stageHint ?? 'Tap world to act • Drag to orbit';

    if (!this.topLeftBuilt || force) {
      this.topLeftBuilt = true;
      this.topLeftEl.innerHTML = `
        <div class="orb-cluster">
          <div class="osrs-orb hp-orb" data-role="hp-orb" title="Hitpoints">
            <div class="orb-liquid" data-role="hp-liquid" style="height:${hpPct.toFixed(1)}%"></div>
            <span class="orb-value" data-role="hp-text">${state.currentHp}/${maxHp}</span>
            <span class="orb-tag">HP</span>
          </div>

          <button type="button" class="osrs-orb prayer-orb ${hasActivePrayers ? 'is-active' : ''}" data-role="prayer-orb" data-action="toggle-prayer" aria-pressed="${hasActivePrayers}" title="Quick-Prayers">
            <div class="orb-liquid prayer-liquid" data-role="prayer-liquid" style="height:${prayerPct.toFixed(1)}%"></div>
            <span class="orb-value" data-role="prayer-text">${currentPr}/${maxPr}</span>
            <span class="orb-tag">PR</span>
          </button>

          <button type="button" class="osrs-orb run-orb ${this.isRunEnabled ? 'is-active' : ''}" data-role="run-orb" data-action="toggle-run" aria-pressed="${this.isRunEnabled}" title="Toggle Run / Walk">
            <div class="orb-liquid run-liquid" style="height:100%"></div>
            <span class="orb-value" data-role="run-val">${this.getRunOrbValue()}</span>
            <span class="orb-tag">RN</span>
          </button>

          <div class="mini-stat-stack">
            <button type="button" class="mini-pill hero-name-btn" data-action="open-char-create" data-role="hero-name-btn" title="Customize Hero &amp; Name"><span data-role="hero-name-val">${escapeHtml(state.playerName)}</span> · <span data-role="combat-level">Cmb <strong data-role="combat-level-val">${combatLevel}</strong></span></button>
            <span class="mini-pill gold-pill" data-role="gold-display">${ICON_COIN}<strong data-role="gold-val">${gold}</strong></span>
          </div>
        </div>
        <div class="stage-hint-pill" data-role="stage-hint">${escapeHtml(hintText)}</div>
      `;
      this.syncHpOrbPulse(hpPct);
      return;
    }

    // In-place patch so clickable orb buttons are never detached mid-click
    const hpLiq = this.topLeftEl.querySelector('[data-role="hp-liquid"]') as HTMLElement | null;
    if (hpLiq) hpLiq.style.height = `${hpPct.toFixed(1)}%`;
    this.syncHpOrbPulse(hpPct);
    const hpText = this.topLeftEl.querySelector('[data-role="hp-text"]');
    if (hpText) hpText.textContent = `${state.currentHp}/${maxHp}`;
    const pLiq = this.topLeftEl.querySelector('[data-role="prayer-liquid"]') as HTMLElement | null;
    if (pLiq) pLiq.style.height = `${prayerPct.toFixed(1)}%`;
    const pText = this.topLeftEl.querySelector('[data-role="prayer-text"]');
    if (pText) pText.textContent = `${currentPr}/${maxPr}`;
    const pOrb = this.topLeftEl.querySelector('button[data-role="prayer-orb"]');
    if (pOrb) {
      pOrb.classList.toggle('is-active', hasActivePrayers);
      pOrb.setAttribute('aria-pressed', String(hasActivePrayers));
    }
    const rOrb = this.topLeftEl.querySelector('button[data-role="run-orb"]');
    if (rOrb) {
      rOrb.classList.toggle('is-active', this.isRunEnabled);
      rOrb.setAttribute('aria-pressed', String(this.isRunEnabled));
    }
    const rVal = this.topLeftEl.querySelector('[data-role="run-val"]');
    if (rVal) rVal.textContent = this.getRunOrbValue();
    const heroNameEl = this.topLeftEl.querySelector('[data-role="hero-name-val"]');
    if (heroNameEl) heroNameEl.textContent = state.playerName;
    const cmbVal = this.topLeftEl.querySelector('[data-role="combat-level-val"]');
    if (cmbVal) cmbVal.textContent = String(combatLevel);
    const goldVal = this.topLeftEl.querySelector('[data-role="gold-val"]');
    if (goldVal) goldVal.textContent = String(gold);
    const hintEl = this.topLeftEl.querySelector('[data-role="stage-hint"]');
    if (hintEl) hintEl.textContent = hintText;
  }

  private renderTopCenter(force = false): void {
    const state = this.engine.state;
    const task = state.activeTask;
    const playerLv = calculateCombatLevel(state.skills);

    if (task.kind === 'combat' && state.combat) {
      const enemy = getEnemyDef(state.combat.enemyId);
      if (enemy) {
        const pct = Math.max(0, Math.min(100, (state.combat.enemyHp / Math.max(1, enemy.maxHp)) * 100));
        const lvlColor = getOsrsLevelColor(enemy.combatLevel, playerLv);
        const sig = `combat:${enemy.id}:${playerLv}`;
        if (!force && this.lastTopCenterSig === sig) {
          const fillEl = this.topCenterEl.querySelector('[data-role="enemy-hp-fill"]') as HTMLElement | null;
          if (fillEl) fillEl.style.width = `${pct.toFixed(1)}%`;
          const textEl = this.topCenterEl.querySelector('[data-role="enemy-hp-text"]');
          if (textEl) textEl.textContent = `${state.combat.enemyHp}/${enemy.maxHp}`;
          return;
        }
        this.lastTopCenterSig = sig;
        this.topCenterEl.innerHTML = `
          <div class="enemy-hud-card" data-role="enemy-hud">
            <div class="enemy-hud-main">
              <div class="enemy-hud-title">
                <span class="enemy-name">${escapeHtml(enemy.name)}</span>
                <span class="enemy-lvl" style="color:${lvlColor}">Lv ${enemy.combatLevel}</span>
              </div>
              <div class="enemy-hp-track">
                <div class="enemy-hp-fill" data-role="enemy-hp-fill" style="width:${pct.toFixed(1)}%"></div>
                <span class="enemy-hp-text" data-role="enemy-hp-text">${state.combat.enemyHp}/${enemy.maxHp}</span>
              </div>
            </div>
            <button type="button" class="stop-x-btn" data-action="stop-task" aria-label="Stop combat">×</button>
          </div>
        `;
        return;
      }
    }

    if (task.kind !== 'idle') {
      const pct = Math.round(this.engine.getTickProgressFraction() * 100);
      let label = 'Working';
      let idKey = '';
      if (task.kind === 'gathering') {
        idKey = task.nodeId;
        label = getGatheringNodeDef(task.nodeId)?.name ?? 'Gathering';
      } else if (task.kind === 'cooking') {
        idKey = task.recipeId;
        label = getCookingRecipeDef(task.recipeId)?.name ?? 'Cooking';
      } else if (task.kind === 'smithing') {
        idKey = task.recipeId;
        label = getSmithingRecipeDef(task.recipeId)?.name ?? 'Smithing';
      } else if (task.kind === 'crafting') {
        idKey = task.recipeId;
        label = getCraftingRecipeDef(task.recipeId)?.name ?? 'Crafting';
      }
      const sig = `task:${task.kind}:${idKey}`;
      if (!force && this.lastTopCenterSig === sig) {
        const lblEl = this.topCenterEl.querySelector('[data-role="task-pill-label"]');
        if (lblEl) lblEl.textContent = `${label} · ${pct}%`;
        return;
      }
      this.lastTopCenterSig = sig;
      this.topCenterEl.innerHTML = `
        <div class="task-pill" data-role="active-task">
          <span class="task-pill-label" data-role="task-pill-label">${escapeHtml(label)} · ${pct}%</span>
          <button type="button" class="stop-x-btn" data-action="stop-task" aria-label="Stop task">×</button>
        </div>
      `;
      return;
    }

    if (force || this.lastTopCenterSig !== 'idle') {
      this.lastTopCenterSig = 'idle';
      this.topCenterEl.innerHTML = '';
    }
  }

  private renderEventLog(force = false): void {
    const state = this.engine.state;
    const tickEl = this.root.querySelector('[data-role="tick-label"]');
    if (tickEl) tickEl.textContent = `Tick ${state.tickCount}`;

    const lastEvt = state.events[state.events.length - 1];
    const sig = `${this.isChatExpanded ? 'E' : 'C'}:${state.events.length}:${lastEvt?.id ?? 0}`;
    if (!force && this.lastEventLogSig === sig) return;
    this.lastEventLogSig = sig;

    const recent = this.isChatExpanded ? state.events.slice(-12).reverse() : state.events.slice(-1);
    this.eventLogEl.innerHTML = recent
      .map(
        (ev) =>
          `<div class="event-line kind-${ev.kind}"><span class="ev-tick">[${ev.tick}]</span> ${escapeHtml(ev.message)}</div>`
      )
      .join('');
  }

  private computeRightPanelSig(): string {
    const s = this.engine.state;
    const open = this.isDrawerOpen ? 'O' : 'C';
    if (this.activeRightTab === 'combat') {
      return `${open}:combat:${calculateCombatLevel(s.skills)}:${s.equipment.weapon?.itemId ?? ''}:${s.combatStyle}:${s.selectedSpell}:${s.autoRetaliate}`;
    }
    if (this.activeRightTab === 'inventory') {
      const invSig = s.inventory.map((slot) => (slot ? `${slot.itemId}x${slot.quantity}` : '')).join(',');
      return `${open}:inv:${this.selectedInventorySlot ?? -1}:${invSig}`;
    }
    if (this.activeRightTab === 'skills') {
      const skSig = ALL_SKILLS.map((k) => {
        const boost = BOOSTABLE_SET.has(k) ? s.skillBoosts[k as BoostableSkillId] : 0;
        return `${s.skills[k].level}:${Math.floor(s.skills[k].xp)}:${boost}`;
      }).join(',');
      return `${open}:skills:${skSig}`;
    }
    if (this.activeRightTab === 'prayer') {
      const activeP = (s.activePrayers ?? []).join(',');
      return `${open}:prayer:${s.currentPrayer}:${s.maxPrayer}:${activeP}`;
    }
    if (this.activeRightTab === 'quests') {
      const qSig = Object.entries(s.quests)
        .map(([id, q]) => `${id}:${q.status}:${q.stepIndex}:${q.branch ?? ''}`)
        .join(',');
      const bSig = `${this.questSubTab}:${s.bounties?.activeContract?.contract.id ?? ''}:${s.bounties?.activeContract?.currentKills ?? 0}:${s.bounties?.activeContract?.completed ?? false}:${s.bounties?.availableContracts?.length ?? 0}`;
      return `${open}:quests:${qSig}:${bSig}:${Object.values(s.killCounts).join(',')}`;
    }
    if (this.activeRightTab === 'settings') {
      return `${open}:settings:${soundEffects.isMutedState()}:${this.musicPlayer.isEnabled() ? 1 : 0}:${this.isRunEnabled}:${s.autoRetaliate}:${Math.round(this.currentZoomDistance * 10)}`;
    }
    const eqSig = EQUIPMENT_SLOTS.map((sl) => {
      const e = s.equipment[sl];
      return e ? `${e.itemId}x${e.quantity}` : '';
    }).join(',');
    // Include total carried weight so the Equipment tab summary refreshes
    // whenever inventory contents change, not just equipment swaps.
    const weightKg = getWeightSummary(s.inventory, s.equipment).totalKg;
    return `${open}:equip:${eqSig}:${weightKg.toFixed(2)}`;
  }

  private renderRightPanel(force = true): void {
    this.rightDrawerEl.classList.toggle('is-open', this.isDrawerOpen);
    this.rightDrawerEl.classList.toggle('is-collapsed', !this.isDrawerOpen);
    this.drawerTitleEl.textContent = TAB_LABELS[this.activeRightTab];

    this.rightTabsEl.querySelectorAll('button').forEach((btn) => {
      const tab = btn.getAttribute('data-tab');
      const active = this.isDrawerOpen && tab === this.activeRightTab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    const sig = this.computeRightPanelSig();
    if (!force && sig === this.lastRightPanelSig) return;
    this.lastRightPanelSig = sig;

    if (this.activeRightTab === 'combat') this.renderCombatTab();
    else if (this.activeRightTab === 'magic') this.renderMagicTab();
    else if (this.activeRightTab === 'prayer') this.renderPrayerTab();
    else if (this.activeRightTab === 'inventory') this.renderInventoryTab();
    else if (this.activeRightTab === 'skills') this.renderSkillsTab();
    else if (this.activeRightTab === 'quests') this.renderQuestsTab();
    else if (this.activeRightTab === 'settings') this.renderSettingsTab();
    else this.renderEquipmentTab();
  }

  private renderSettingsTab(): void {
    const muted = soundEffects.isMutedState();
    const musicOn = this.musicPlayer.isEnabled();
    const autoRet = this.engine.state.autoRetaliate;
    this.rightBodyEl.innerHTML = `
      <div class="settings-panel" data-panel="settings">
        <button type="button" class="btn-primary char-create-open-btn" data-action="open-char-create" data-role="settings-customize-btn">Create / Customize Character</button>
        <button type="button" class="btn-primary" data-action="switch-character" data-role="settings-switch-character-btn">Switch Character</button>
        <div class="section-cap">Camera Zoom</div>
        <div class="settings-row">
          <button type="button" class="drawer-chip" data-action="zoom-out">Zoom Out</button>
          <button type="button" class="drawer-chip" data-action="zoom-reset">Reset 28° View</button>
          <button type="button" class="drawer-chip" data-action="zoom-in">Zoom In</button>
        </div>
        <div class="section-cap">Audio &amp; Controls</div>
        <div class="settings-row">
          <button type="button" class="drawer-chip ${muted ? '' : 'is-active'}" data-action="toggle-audio">${muted ? 'SFX Off' : 'SFX On'}</button>
          <button type="button" class="drawer-chip ${musicOn ? 'is-active' : ''}" data-action="toggle-music">${musicOn ? 'Music On' : 'Music Off'}</button>
          <button type="button" class="drawer-chip ${this.isRunEnabled ? 'is-active' : ''}" data-action="toggle-run">${this.isRunEnabled ? 'Run: On' : 'Walk'}</button>
          <button type="button" class="drawer-chip ${autoRet ? 'is-active' : ''}" data-action="toggle-auto-retaliate">Retaliate: ${autoRet ? 'On' : 'Off'}</button>
        </div>
        <div class="section-cap">DEBUG</div>
        <div class="settings-row">
          <button type="button" class="btn-util" data-action="respawn">Respawn / Unstuck</button>
        </div>
        ${this.devMode
          ? `<div class="settings-row">
              <button type="button" class="btn-util btn-danger" data-action="open-tester-sandbox">Tester Sandbox</button>
              <button type="button" class="btn-util btn-danger" data-action="lock-dev-mode">Lock Dev Mode</button>
            </div>`
          : ''}
        <div class="section-cap">Playtest</div>
        <div class="settings-row">
          <button type="button" class="btn-util" data-action="report-bug" data-role="report-bug-btn">Report Bug</button>
        </div>
      </div>
    `;
  }

  private openBugReportModal(): void {
    this.isBugReportModalOpen = true;
    this.renderModal();
  }

  private closeBugReportModal(): void {
    if (!this.isBugReportModalOpen) return;
    this.isBugReportModalOpen = false;
    this.renderModal();
  }

  // Closing on window focus / visibilitychange covers returning from GitHub
  // after submitting, committing, pushing, or opening a PR.
  private maybeCloseBugReportOnFocus(): void {
    if (!this.isBugReportModalOpen) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    this.closeBugReportModal();
  }

  private renderBugReportModal(): void {
    this.modalHostEl.innerHTML = `
      <div class="modal-backdrop" data-role="bug-modal" role="dialog" aria-modal="true" aria-label="Report Bug">
        <div class="bug-modal" data-role="bug-card">
          <button
            type="button"
            class="bug-modal-close btn-util btn-danger"
            data-action="close-bug-report"
            aria-label="Close Report Bug"
            title="Close"
          >Close</button>
          <h3>Report Bug</h3>
          <textarea data-role="bug-desc" placeholder="What happened?" aria-label="Bug description"></textarea>
          <div class="settings-row">
            <button type="button" class="btn-util btn-primary" data-action="report-bug-github">Open GitHub Issue</button>
            <button type="button" class="btn-util" data-action="report-bug-copy">Copy Report</button>
          </div>
        </div>
      </div>
    `;
  }

  private collectBugContext(desc: string): BugReportContext {
    const state = this.engine.state;
    const combatLevel = calculateCombatLevel(state.skills);
    const totalLevel = Object.values(state.skills).reduce((s, sk) => s + sk.level, 0);
    const activeQuests = Object.entries(state.quests).filter(([, q]) => q.status === 'in_progress').map(([id]) => id);
    const lastChronicle = state.events.slice(-10).map((e) => e.message);
    return {
      areaName: this.currentAreaName,
      player: { x: state.playerX, y: state.playerY, z: state.playerZ },
      combatLevel,
      totalLevel,
      activeQuests,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      userAgent: navigator.userAgent,
      chronicle: lastChronicle,
      description: desc
    };
  }

  private showToast(msg: string): void {
    const el = document.createElement('div');
    el.textContent = msg;
    el.style.position = 'fixed';
    el.style.bottom = '12px';
    el.style.left = '50%';
    el.style.transform = 'translateX(-50%)';
    el.style.background = '#222';
    el.style.color = '#fff';
    el.style.padding = '8px 12px';
    el.style.borderRadius = '6px';
    el.style.zIndex = '9999';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1500);
  }

  private renderCombatTab(): void {
    const state = this.engine.state;
    const combatLevel = calculateCombatLevel(state.skills);
    const weaponDef = state.equipment.weapon ? getItemDef(state.equipment.weapon.itemId) : undefined;
    const rangeLabel = getWeaponRangeLabel(state.combatStyle);

    const meleeStyles = COMBAT_STYLES.slice(0, 4).map(
      (s) =>
        `<button type="button" class="drawer-chip ${state.combatStyle === s.id ? 'is-active' : ''}" data-action="set-style" data-id="${s.id}">${escapeHtml(s.label)}</button>`
    ).join('');
    const rangeMagicStyles = COMBAT_STYLES.slice(4).map(
      (s) =>
        `<button type="button" class="drawer-chip ${state.combatStyle === s.id ? 'is-active' : ''}" data-action="set-style" data-id="${s.id}">${escapeHtml(s.label)}</button>`
    ).join('');

    const spellButtons = SPELLS_DATA.map(
      (sp) =>
        `<button type="button" class="drawer-chip ${state.combatStyle === 'magic_autocast' && state.selectedSpell === sp.id ? 'is-active' : ''}" data-action="set-spell" data-id="${sp.id}">${escapeHtml(sp.name)} (${sp.levelReq})</button>`
    ).join('');

    this.rightBodyEl.innerHTML = `
      <div class="combat-panel" data-panel="combat">
        <div class="combat-summary">
          <div><span class="sub-label">Combat Lv</span> <strong>${combatLevel}</strong></div>
          <div><span class="sub-label">Weapon</span> <strong>${escapeHtml(weaponDef?.name ?? 'Unarmed')}</strong></div>
          <div><span class="sub-label">Range</span> <strong>${rangeLabel}</strong></div>
        </div>
        <div class="section-cap">Attack Styles</div>
        <div class="style-grid-melee">${meleeStyles}</div>
        <div class="style-grid-range">${rangeMagicStyles}</div>
        <div class="section-cap">Autocast Spells</div>
        <div class="chip-grid">${spellButtons}</div>
        <button type="button" class="retaliate-btn ${state.autoRetaliate ? 'is-active' : ''}" data-action="toggle-auto-retaliate" aria-pressed="${state.autoRetaliate}">
          Auto-Retaliate: ${state.autoRetaliate ? 'ON' : 'OFF'}
        </button>
      </div>
    `;
  }

  private renderMagicTab(): void {
    const state = this.engine.state;
    const magicLevel = state.skills.magic.level;
    const coins = countItem(state.inventory, 'coins');

    const spellRows = SPELLBOOK_TELEPORTS.map((spell) => {
      const affordable = canAffordSpellbookTeleport(state, spell.id);
      const runesHtml = spell.runeCosts.map((rune) => {
        const name = RUNE_DISPLAY_NAMES[rune.itemId] ?? getItemDef(rune.itemId)?.name ?? rune.itemId;
        return `<span class="rune-cost" aria-label="${escapeHtml(name)} x${rune.quantity}">${getItemIconSvg(rune.itemId, rune.quantity)}<span class="rune-qty">${rune.quantity}</span><span class="rune-name">${escapeHtml(name)}</span></span>`;
      }).join('');

      return `
        <div class="spell-row ${affordable ? '' : 'spell-row--locked'}" data-spell="${spell.id}">
          <div class="spell-info">
            <div class="spell-name">${escapeHtml(spell.name)}</div>
            <div class="spell-desc">${escapeHtml(spell.description)}</div>
            <div class="spell-reqs">
              <span class="lvl-badge ${magicLevel >= spell.magicLevelReq ? 'lvl-badge--ok' : 'lvl-badge--locked'}">Magic ${spell.magicLevelReq}</span>
              <span class="xp-reward">+${spell.xpReward} Magic XP</span>
            </div>
            <div class="rune-costs">${runesHtml}</div>
          </div>
          <button type="button" class="btn-primary spell-cast-btn ${affordable ? '' : 'is-disabled'}" ${affordable ? 'data-action="cast-teleport" data-id="' + spell.id + '"' : 'disabled'}>${affordable ? 'Cast' : 'Locked'}</button>
        </div>
      `;
    }).join('');

    const charterRows = CHARTER_ROUTES.map((route) => {
      const affordable = canAffordCharterTravel(state, route.id);
      return `
        <div class="charter-row ${affordable ? '' : 'charter-row--locked'}" data-route="${route.id}">
          <div class="charter-info">
            <div class="charter-name">${escapeHtml(route.name)}</div>
            <div class="charter-desc">${escapeHtml(route.description)}</div>
            <div class="charter-fare">${route.fare} gp</div>
          </div>
          <button type="button" class="btn-primary charter-board-btn ${affordable ? '' : 'is-disabled'}" ${affordable ? 'data-action="board-charter" data-id="' + route.id + '"' : 'disabled'}>${affordable ? 'Board' : 'Locked'}</button>
        </div>
      `;
    }).join('');

    this.rightBodyEl.innerHTML = `
      <div class="magic-panel" data-panel="magic">
        <div class="magic-summary">
          <span class="magic-summary-item">Magic ${magicLevel}</span>
          <span class="magic-summary-item">${ICON_COIN} ${coins} gp</span>
        </div>
        <div class="section-cap">Spellbook Teleports</div>
        <div class="spell-grid">${spellRows}</div>
        <div class="section-cap">Charter Travel</div>
        <div class="charter-grid">${charterRows}</div>
        <p class="magic-hint">Teleports require the Magic level and runes shown; runes are consumed on a successful cast. Charters cost coin and are the fallback when you lack runes.</p>
      </div>
    `;
  }

  private renderInventoryTab(): void {
    const state = this.engine.state;
    const slotsHtml = state.inventory
      .map((slot, idx) => {
        if (!slot) {
          return `<button type="button" class="inv-slot empty" data-slot="${idx}" data-slot-index="${idx}" aria-label="Empty slot ${idx + 1}" disabled></button>`;
        }
        const def = getItemDef(slot.itemId);
        const label = def?.name ?? slot.itemId;
        const cat = def?.category ?? 'misc';
        const selected = this.selectedInventorySlot === idx;
        return `
          <button type="button" class="inv-slot cat-${cat} ${selected ? 'selected' : ''}" data-action="select-slot" data-slot="${idx}" data-slot-index="${idx}" title="${escapeHtml(label)}">
            <span class="inv-slot-icon" data-role="item-icon">${getItemIconSvg(slot.itemId, slot.quantity)}</span>
            <span class="inv-cat-dot cat-${cat}" aria-hidden="true"></span>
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
        const examine = getItemExamineLine(def);
        detailHtml = `
          <div class="inv-detail-bar" data-role="inv-detail">
            <div class="inv-detail-title">
              <span class="inv-detail-icon" data-role="item-detail-icon">${getItemIconSvg(slot.itemId, slot.quantity)}</span>
              <div class="inv-detail-text">
                <span class="inv-detail-name">${escapeHtml(def.name)}${slot.quantity > 1 ? ` ×${slot.quantity}` : ''}</span>
                ${examine ? `<span class="inv-detail-subtitle">${escapeHtml(examine)}</span>` : ''}
              </div>
            </div>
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
      const boost = BOOSTABLE_SET.has(skillId) ? state.skillBoosts[skillId as BoostableSkillId] : 0;
      const effLevel = s.level + boost;
      const boostLabel = boost !== 0 ? ` <span class="skill-boost">(${boost > 0 ? `+${boost}` : boost})</span>` : '';
      const svgIcon = getSkillIconSvg(skillId);
      const skillNameCap = skillId.charAt(0).toUpperCase() + skillId.slice(1);
      return `
        <button type="button" class="skill-row" data-skill="${skillId}" data-action="open-skill-guide" data-id="${skillId}" title="${escapeHtml(skillNameCap)}: Level ${s.level}${boostLabel} — ${Math.floor(s.xp).toLocaleString()} XP (${s.level >= 99 ? 'MAX' : `${next.toLocaleString()} to next`}) — Click to view Skill Guide">
          <div class="skill-icon-cell">${svgIcon}</div>
          <div class="skill-content-cell">
            <div class="skill-row-top">
              <span class="skill-name">${escapeHtml(skillId)}</span>
              <div class="skill-level-badge">
                <span class="skill-lvl-cur">${effLevel}</span><span class="skill-lvl-slash">/</span><span class="skill-lvl-max">99</span>${boostLabel}
              </div>
            </div>
            <div class="skill-bar-track">
              <div class="skill-bar-fill" style="width:${pct}%"></div>
            </div>
          </div>
        </button>
      `;
    }).join('');
    this.rightBodyEl.innerHTML = `<div class="skills-grid" data-panel="skills">${rows}</div>`;
  }

  private renderPrayerTab(): void {
    const state = this.engine.state;
    const current = state.currentPrayer ?? 10;
    const max = state.maxPrayer ?? 10;
    const activePrayers = state.activePrayers ?? [];
    const pct = Math.max(0, Math.min(100, (current / Math.max(1, max)) * 100));

    const prayerCards = PRAYERS_DATA.map((prayer) => {
      const isActive = activePrayers.includes(prayer.id);
      return `
        <div class="prayer-card ${isActive ? 'is-active' : ''}">
          <div class="prayer-icon-wrap" aria-hidden="true">${prayer.iconSvg}</div>
          <div class="prayer-info">
            <div class="prayer-title-row">
              <span class="prayer-name">${escapeHtml(prayer.name)}</span>
              <span class="prayer-bonus-badge">${escapeHtml(prayer.bonusText)}</span>
            </div>
            <div class="prayer-desc">${escapeHtml(prayer.description)}</div>
          </div>
          <button type="button"
            class="prayer-toggle-btn ${isActive ? 'is-active' : ''}"
            data-action="toggle-prayer-id"
            data-prayer="${prayer.id}"
            aria-pressed="${isActive}">
            ${isActive ? 'Active' : 'Activate'}
          </button>
        </div>
      `;
    }).join('');

    this.rightBodyEl.innerHTML = `
      <div class="prayer-panel" data-panel="prayer">
        <div class="prayer-status-card">
          <div class="prayer-status-header">
            <span class="prayer-status-label">Prayer Points</span>
            <span class="prayer-status-value">${current} / ${max} PR</span>
          </div>
          <div class="prayer-bar-wrap">
            <div class="prayer-bar-fill" style="width: ${pct.toFixed(1)}%"></div>
          </div>
          <div class="prayer-status-footer">
            <span class="prayer-active-summary">${activePrayers.length > 0 ? `${activePrayers.length} active` : 'No active prayers'}</span>
            <button type="button" class="btn-pray-altar" data-action="pray-at-altar" title="Pray at Altar to recharge Prayer points to full">Pray at Altar</button>
          </div>
        </div>
        <div class="prayer-cards-list">
          ${prayerCards}
        </div>
      </div>
    `;
  }

  private renderQuestsTab(): void {
    const journal = this.engine.getJournal();
    const cards = journal
      .map((q) => {
        const statusLabel =
          q.status === 'not_started'
            ? 'Not Started'
            : q.status === 'in_progress'
              ? 'Active'
              : 'Done';
        return `
          <button type="button" class="quest-card ${q.status}" data-action="open-quest-log" data-quest="${q.id}" aria-label="${escapeHtml(q.title)} — ${statusLabel}">
            <span class="quest-title ${q.status}">${escapeHtml(q.title)}</span>
          </button>
        `;
      })
      .join('');

    const subtabsHtml = `
      <div class="quest-subtabs" role="tablist">
        <button type="button" class="quest-subtab-btn ${this.questSubTab === 'story' ? 'is-active' : ''}" data-action="quest-subtab-story" role="tab" aria-selected="${this.questSubTab === 'story'}">Story Quests</button>
        <button type="button" class="quest-subtab-btn ${this.questSubTab === 'bounties' ? 'is-active' : ''}" data-action="quest-subtab-bounties" role="tab" aria-selected="${this.questSubTab === 'bounties'}">Bounty Board</button>
      </div>
    `;

    if (this.questSubTab === 'bounties') {
      this.rightBodyEl.innerHTML = `
        <div class="quests-tab-wrapper">
          ${subtabsHtml}
          ${this.renderBountyBoardHtml()}
        </div>
      `;
    } else {
      this.rightBodyEl.innerHTML = `
        <div class="quests-tab-wrapper">
          ${subtabsHtml}
          <div class="quests-list" data-panel="quests">${cards}</div>
        </div>
      `;
    }
  }

  private renderBountyBoardHtml(): string {
    const state = this.engine.state;
    const bounties = state.bounties;
    const active = bounties?.activeContract;
    const available = bounties?.availableContracts ?? [];

    let activeCardHtml = '';
    if (active) {
      const pct = Math.min(100, (active.currentKills / Math.max(1, active.contract.requiredKills)) * 100);
      const itemsText = active.contract.rewardItems
        .map((it) => {
          const d = getItemDef(it.itemId);
          return `${it.quantity}x ${d?.name ?? it.itemId}`;
        })
        .join(', ');
      const rewardSummary = [
        `${active.contract.rewardCoins} Gold`,
        itemsText
      ].filter(Boolean).join(' + ');

      activeCardHtml = `
        <div class="bounty-active-section">
          <div class="bounty-section-header">Active Bounty</div>
          <div class="bounty-card is-active-contract ${active.completed ? 'is-ready' : ''}">
            <div class="bounty-card-header">
              <span class="bounty-target-name">${escapeHtml(active.contract.targetName)}</span>
              <span class="bounty-target-level">Lv ${active.contract.targetCombatLevel}</span>
            </div>
            <div class="bounty-location">${ICON_QUESTS} ${escapeHtml(active.contract.location)}</div>
            <div class="bounty-progress-wrap">
              <div class="bounty-progress-bar">
                <div class="bounty-progress-fill" style="width: ${pct.toFixed(1)}%"></div>
              </div>
              <span class="bounty-progress-text">${active.currentKills} / ${active.contract.requiredKills} slain</span>
            </div>
            <div class="bounty-reward-pill">
              <span class="reward-title">Reward:</span>
              <span class="reward-content">${ICON_COIN} ${escapeHtml(rewardSummary)}</span>
            </div>
            <div class="bounty-actions">
              ${
                active.completed
                  ? `<button type="button" class="btn-bounty-claim" data-action="claim-bounty">Claim Reward</button>`
                  : `<button type="button" class="btn-bounty-abandon" data-action="abandon-bounty">Abandon Contract</button>`
              }
            </div>
          </div>
        </div>
      `;
    }

    const availableCards = available.map((c) => {
      const itemsText = c.rewardItems
        .map((it) => {
          const d = getItemDef(it.itemId);
          return `${it.quantity}x ${d?.name ?? it.itemId}`;
        })
        .join(', ');
      const rewardSummary = [
        `${c.rewardCoins} Gold`,
        itemsText
      ].filter(Boolean).join(' + ');

      const canAccept = !active;

      return `
        <div class="bounty-card available-contract">
          <div class="bounty-card-header">
            <span class="bounty-target-name">${escapeHtml(c.targetName)}</span>
            <span class="bounty-target-level">Lv ${c.targetCombatLevel}</span>
          </div>
          <div class="bounty-location">${ICON_QUESTS} ${escapeHtml(c.location)}</div>
          <div class="bounty-requirement">Hunt <strong>${c.requiredKills}</strong> targets</div>
          <div class="bounty-reward-pill">
            <span class="reward-title">Reward:</span>
            <span class="reward-content">${ICON_COIN} ${escapeHtml(rewardSummary)}</span>
          </div>
          <button type="button" class="btn-bounty-accept" data-action="accept-bounty" data-contract-id="${c.id}" ${canAccept ? '' : 'disabled title="Complete or abandon your active bounty first"'}>
            Accept Contract
          </button>
        </div>
      `;
    }).join('');

    return `
      <div class="bounty-board-panel" data-panel="bounties">
        ${activeCardHtml}
        <div class="bounty-available-section">
          <div class="bounty-section-header">
            <span>Available Contracts</span>
            <button type="button" class="btn-bounty-refresh" data-action="reroll-bounties" title="Refresh board with new contracts">Refresh Board</button>
          </div>
          <div class="bounty-cards-list">
            ${availableCards.length > 0 ? availableCards : '<div class="bounty-empty-state">No contracts on the board. Tap Refresh Board.</div>'}
          </div>
        </div>
      </div>
    `;
  }

  private renderEquipmentTab(): void {
    const state = this.engine.state;
    const bonuses = getEquipmentBonuses(state.equipment);
    const weights = getWeightSummary(state.inventory, state.equipment);
    const slotCards = EQUIPMENT_SLOTS.map((slot) => {
      const entry = state.equipment[slot];
      const def = entry ? getItemDef(entry.itemId) : undefined;
      const label = entry
        ? `${def?.name ?? entry.itemId}${entry.quantity > 1 ? ` ×${entry.quantity}` : ''}`
        : 'Empty';
      return `
        <button type="button" class="equip-slot ${entry ? 'is-filled' : 'is-empty'}" data-action="unequip" data-slot="${slot}" ${entry ? '' : 'disabled'}>
          <span class="equip-slot-icon" data-role="equip-icon">${entry ? getItemIconSvg(entry.itemId, entry.quantity) : getEmptyEquipSlotIconSvg(slot)}</span>
          <span class="equip-slot-text">
            <span class="equip-slot-label">${SLOT_LABELS[slot]}</span>
            <span class="equip-slot-item">${escapeHtml(label)}</span>
          </span>
        </button>
      `;
    }).join('');

    this.rightBodyEl.innerHTML = `
      <div data-panel="equipment">
        <button type="button" class="btn-primary char-create-open-btn" data-action="open-char-create">Customize Hero</button>
        <div class="equipment-weight-summary" data-role="equipment-weight-summary">
          <div class="equipment-weight-total">
            <span class="equipment-weight-label">Total weight</span>
            <strong data-role="equipment-weight">${formatWeightKg(weights.totalKg)}</strong>
          </div>
          <div class="equipment-weight-breakdown">
            Carried ${formatWeightKg(weights.carriedKg)} · Worn ${formatWeightKg(weights.equippedKg)}
          </div>
        </div>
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

  private captureDraftHeroName(): void {
    const input = this.root.querySelector('[data-role="hero-name-input"]') as HTMLInputElement | null;
    if (input) {
      this.draftHeroName = input.value;
    }
  }

  // Builds the Buy and Sell list markup for the currently open shop without
  // touching the shop modal's scroll container (.dialogue-body). Used to refresh
  // list contents in place while the shop stays open, preserving scroll position.
  private buildShopLists(): { buyRows: string; sellRows: string } {
    const state = this.engine.state;
    const shop = this.activeShopId ? getShopDef(this.activeShopId) : undefined;
    if (!shop) return { buyRows: '', sellRows: '' };
    const buyRows = shop.stock
      .map((entry) => {
        const def = getItemDef(entry.itemId);
        if (!def) return '';
        const price = getShopBuyPrice(shop.id, entry.itemId);
        return `<button type="button" class="modal-item-card" data-action="buy-item" data-id="${entry.itemId}"><span class="m-name">${escapeHtml(def.name)}</span><span class="m-meta shop-price">Buy ${price}g</span></button>`;
      })
      .join('');
    const sellRows = state.inventory
      .map((slot, idx) => {
        if (!slot) return '';
        const def = getItemDef(slot.itemId);
        if (!def) return '';
        const price = getShopSellPrice(shop.id, slot.itemId);
        if (price <= 0) return '';
        return `<button type="button" class="modal-item-card" data-action="sell-slot" data-slot="${idx}"><span class="m-name">${escapeHtml(def.name)}${slot.quantity > 1 ? ` ×${slot.quantity}` : ''}</span><span class="m-meta shop-sell">Sell ${price}g</span></button>`;
      })
      .filter(Boolean)
      .join('');
    return { buyRows, sellRows };
  }

  // Refreshes only the Buy/Sell grid innerHTML in place. The .dialogue-body
  // scroll container is never destroyed or repositioned, so scrollTop is
  // preserved across game ticks and shop state updates on mobile.
  private refreshShopLists(): void {
    if (!this.isShopModalOpen) return;
    const { buyRows, sellRows } = this.buildShopLists();
    const buyGrid = this.modalHostEl.querySelector(
      '[data-role="shop-buy-grid"]'
    ) as HTMLElement | null;
    const sellGrid = this.modalHostEl.querySelector(
      '[data-role="shop-sell-grid"]'
    ) as HTMLElement | null;
    if (buyGrid) buyGrid.innerHTML = buyRows;
    if (sellGrid)
      sellGrid.innerHTML = sellRows || '<span class="inv-detail-desc">No sellable items.</span>';
  }

  // Builds the clickable item grid for one bank side (inventory or bank).
  private buildBankGrid(
    slots: readonly (InventorySlot | null)[],
    side: 'inventory' | 'bank'
  ): string {
    return slots
      .map((slot, idx) => {
        if (!slot) {
          return `<button type="button" class="inv-slot empty bank-slot" data-action="bank-select-${side}" data-slot="${idx}" data-slot-index="${idx}" disabled></button>`;
        }
        const def = getItemDef(slot.itemId);
        const label = def?.name ?? slot.itemId;
        const cat = def?.category ?? 'misc';
        const selected = this.bankSource === side && this.bankSlot === idx;
        return `
          <button type="button" class="inv-slot bank-slot cat-${cat} ${selected ? 'selected' : ''}" data-action="bank-select-${side}" data-slot="${idx}" data-slot-index="${idx}" title="${escapeHtml(label)}">
            <span class="inv-slot-icon" data-role="item-icon">${getItemIconSvg(slot.itemId, slot.quantity)}</span>
            <span class="inv-cat-dot cat-${cat}" aria-hidden="true"></span>
            ${slot.quantity > 1 ? `<span class="inv-slot-qty">${slot.quantity}</span>` : ''}
            <span class="inv-slot-name">${escapeHtml(label)}</span>
          </button>
        `;
      })
      .join('');
  }

  // Refreshes both bank grids in place, preserving the .dialogue-body scrollTop.
  private refreshBankGrids(): void {
    if (!this.isBankModalOpen) return;
    const state = this.engine.state;
    const body = this.modalHostEl.querySelector(
      '[data-role="bank-body"]'
    ) as HTMLElement | null;
    const prevScroll = body?.scrollTop ?? 0;
    const invGrid = this.modalHostEl.querySelector(
      '[data-role="bank-inv-grid"]'
    ) as HTMLElement | null;
    const bankGrid = this.modalHostEl.querySelector(
      '[data-role="bank-bank-grid"]'
    ) as HTMLElement | null;
    if (invGrid) invGrid.innerHTML = this.buildBankGrid(state.inventory, 'inventory');
    if (bankGrid) bankGrid.innerHTML = this.buildBankGrid(state.bank, 'bank');
    if (body) body.scrollTop = prevScroll;
  }

  private renderModal(): void {
    if (this.isBugReportModalOpen) {
      const hasOtherModal =
        this.activeDialogue !== null ||
        this.activeStationModal !== null ||
        this.activeSkillGuideModal !== null ||
        this.activeQuestLogModal !== null ||
        this.isShopModalOpen ||
        this.isBankModalOpen ||
        this.isCharacterCreationOpen;
      if (hasOtherModal) {
        // Another modal was opened while the bug form was active; it takes
        // precedence and the bug form is dismissed.
        this.isBugReportModalOpen = false;
      } else {
        this.renderBugReportModal();
        return;
      }
    }
    this.hudRoot.classList.toggle('is-char-create-open', this.isCharacterCreationOpen);
    this.hudRoot.classList.toggle('is-dialogue-open', this.activeDialogue !== null);
    if (this.isCharacterCreationOpen) {
      const state = this.engine.state;
      const app = state.appearance;
      const genderButtons = (
        [
          { id: 'male', label: 'Male' },
          { id: 'female', label: 'Female' }
        ] as const
      )
        .map(
          (g) =>
            `<button type="button" class="drawer-chip ${app.gender === g.id ? 'is-active' : ''}" data-action="set-gender" data-id="${g.id}">${g.label}</button>`
        )
        .join('');
      const hairButtons = (
        [
          { id: 'swept', label: 'Swept Hero' },
          { id: 'shaggy', label: 'Shaggy Wolf' },
          { id: 'side_part', label: 'Side Part' },
          { id: 'long', label: 'Long Flowing' },
          { id: 'ponytail', label: 'High Ponytail' },
          { id: 'twin_braids', label: 'Twin Braids' },
          { id: 'top_knot', label: 'Top Knot' },
          { id: 'wavy_curls', label: 'Wavy Curls' }
        ] as const
      )
        .map(
          (h) =>
            `<button type="button" class="drawer-chip ${app.headgear === 'hair' && app.hairStyle === h.id ? 'is-active' : ''}" data-action="set-hair-style" data-id="${h.id}">${h.label}</button>`
        )
        .join('');
      const headgearChips = (
        [
          { id: 'hood', label: 'Ranger Hood' },
          { id: 'helm', label: 'Knight Helm' }
        ] as const
      )
        .map(
          (hg) =>
            `<button type="button" class="drawer-chip ${app.headgear === hg.id ? 'is-active' : ''}" data-action="set-headgear" data-id="${hg.id}">${hg.label}</button>`
        )
        .join('');
      const swatchRow = (colors: string[], activeHex: string, action: string, label: string) =>
        colors
          .map(
            (hex) =>
              `<button type="button" class="swatch-btn ${activeHex.toLowerCase() === hex ? 'is-active' : ''}" data-action="${action}" data-id="${hex}" style="background:${hex}" aria-label="${label} ${hex}"></button>`
          )
          .join('');
      const hairSwatches = swatchRow(
        ['#6b4423', '#d4a24c', '#1f1c24', '#8f3324', '#cbd5e1'],
        app.hairColor,
        'set-hair-color',
        'Hair'
      );
      const skinSwatches = swatchRow(
        ['#f2d6be', '#e2c2a3', '#c99b72', '#9c6b49', '#633f29'],
        app.skinColor,
        'set-skin-color',
        'Skin'
      );
      const tunicSwatches = swatchRow(
        ['#2d5a36', '#244c8a', '#7f2329', '#343246', '#8a6220'],
        app.tunicColor,
        'set-tunic',
        'Tunic'
      );
      const capeSwatches = swatchRow(
        ['#7c1d26', '#262338', '#26452c', '#855d1e'],
        app.capeColor,
        'set-cape',
        'Cape'
      );
      const noteHtml = this.charCreateNote
        ? `<div class="char-create-note" data-role="char-create-note">${escapeHtml(this.charCreateNote)}</div>`
        : '';
      const closeBtnHtml = state.characterCreated
        ? `<button type="button" class="btn-util" data-action="close-modal">Close</button>`
        : '';

      this.modalHostEl.innerHTML = `
        <div class="modal-backdrop is-char-create" role="dialog" aria-modal="false" aria-label="Character Creation">
          <div class="char-create-card" data-role="char-create-modal">
            <div class="dialogue-header char-create-header">
              <span class="dialogue-speaker">Character Creation</span>
              ${closeBtnHtml}
            </div>
            <div class="dialogue-body char-create-body">
              <label class="section-cap" for="hero-name-input">Hero Name (2–16)</label>
              <input id="hero-name-input" type="text" class="hero-name-input" data-role="hero-name-input" value="${escapeHtml(this.draftHeroName)}" minlength="2" maxlength="16" aria-label="Hero Name" />
              <div class="section-cap">Gender</div>
              <div class="modal-subtabs">${genderButtons}</div>
              ${noteHtml}
              <div class="section-cap">Hair Style &amp; Gear</div>
              <div class="modal-subtabs">${hairButtons}${headgearChips}</div>
              <div class="section-cap">Hair Color</div>
              <div class="swatch-row">${hairSwatches}</div>
              <div class="section-cap">Skin Tone</div>
              <div class="swatch-row">${skinSwatches}</div>
              <div class="section-cap">Tunic / Armor</div>
              <div class="swatch-row">${tunicSwatches}</div>
              <div class="section-cap">Cloak Dye</div>
              <div class="swatch-row">${capeSwatches}</div>
            </div>
            <div class="char-create-footer">
              <button type="button" class="btn-primary char-confirm-btn" data-action="save-char-create">Begin Adventure</button>
            </div>
          </div>
        </div>
      `;
      return;
    }

    if (this.activeDialogue) {
      const view = this.activeDialogue;
      const choicesHtml = view.choices
        .map(
          (c) =>
            `<button type="button" class="dialogue-choice-btn" data-action="dialogue-choice" data-id="${c.id}">${escapeHtml(c.label)}</button>`
        )
        .join('');
      this.modalHostEl.innerHTML = `
        <div class="modal-backdrop is-dialogue" role="dialog" aria-modal="true" aria-label="${escapeHtml(view.node.speaker)} dialogue">
          <div class="dialogue-modal">
            <div class="dialogue-header">
              <span class="dialogue-speaker">${escapeHtml(view.node.speaker)}</span>
              <button type="button" class="btn-util" data-action="close-modal">Close</button>
            </div>
            <div class="dialogue-body">
              <p class="dialogue-text">${escapeHtml(view.node.text)}</p>
              <div class="dialogue-choices">${choicesHtml}</div>
            </div>
          </div>
        </div>
      `;
      return;
    }

    if (this.activeStationModal) {
      const sub = this.activeStationModal;
      const state = this.engine.state;
      const selected = this.selectedStationRecipe;
      const chosen = (id: string) => Boolean(selected && selected.sub === sub && selected.id === id);
      const tabsHtml = `
        <div class="modal-subtabs">
          <button type="button" class="drawer-chip ${sub === 'cooking' ? 'is-active' : ''}" data-action="station-sub" data-id="cooking">Hearth</button>
          <button type="button" class="drawer-chip ${sub === 'smithing' ? 'is-active' : ''}" data-action="station-sub" data-id="smithing">Forge</button>
          <button type="button" class="drawer-chip ${sub === 'crafting' ? 'is-active' : ''}" data-action="station-sub" data-id="crafting">Workbench</button>
        </div>
      `;
      let cards = '';
      let makeLabel = 'Cook';
      let makeAction = 'cook';
      if (sub === 'cooking') {
        cards = COOKING_RECIPES_DATA.map((r) => {
          const have = countItem(state.inventory, r.rawItemId);
          return `<button type="button" class="modal-item-card ${chosen(r.id) ? 'is-selected' : ''}" data-action="select-station-recipe" data-id="${r.id}" ${chosen(r.id) ? 'style="border:2px solid var(--brass-bright)"' : ''}><span class="m-name">${escapeHtml(r.name)}</span><span class="m-meta">Cook Lv ${r.levelReq} · Own ${have}</span></button>`;
        }).join('');
        makeLabel = 'Cook';
        makeAction = 'cook';
      } else if (sub === 'smithing') {
        cards = SMITHING_RECIPES_DATA.map(
          (r) => {
            return `<button type="button" class="modal-item-card ${chosen(r.id) ? 'is-selected' : ''}" data-action="select-station-recipe" data-id="${r.id}" ${chosen(r.id) ? 'style="border:2px solid var(--brass-bright)"' : ''}><span class="m-name">${escapeHtml(r.name)}</span><span class="m-meta">Smith Lv ${r.levelReq} · ${r.tier}</span></button>`;
          }
        ).join('');
        makeLabel = 'Smith';
        makeAction = 'smith';
      } else {
        cards = CRAFTING_RECIPES_DATA.map(
          (r) => {
            return `<button type="button" class="modal-item-card ${chosen(r.id) ? 'is-selected' : ''}" data-action="select-station-recipe" data-id="${r.id}" ${chosen(r.id) ? 'style="border:2px solid var(--brass-bright)"' : ''}><span class="m-name">${escapeHtml(r.name)}</span><span class="m-meta">Craft Lv ${r.levelReq} · ${r.category}</span></button>`;
          }
        ).join('');
        makeLabel = 'Make';
        makeAction = 'craft';
      }
      const title = sub === 'cooking' ? 'Courtyard Hearth' : sub === 'smithing' ? 'Oakhaven Forge' : 'Artisan Workbench';
      const canMake = Boolean(selected && selected.sub === sub);
      this.modalHostEl.innerHTML = `
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="${title}">
          <div class="station-modal" data-role="station-modal">
            <div class="dialogue-header">
              <span class="dialogue-speaker">${title}</span>
              <button type="button" class="btn-util" data-action="close-modal">Close</button>
            </div>
            <div class="dialogue-body">
              ${tabsHtml}
              <div class="modal-item-grid" data-role="station-grid">${cards}</div>
              <div class="station-make-row">
                <button type="button" class="btn-primary" data-action="${makeAction}" ${!canMake ? 'disabled' : ''}>${makeLabel}</button>
              </div>
            </div>
          </div>
        </div>
      `;
      return;
    }

    if (this.isShopModalOpen) {
      const shop = this.activeShopId ? getShopDef(this.activeShopId) : undefined;
      if (!shop) {
        // No valid merchant binding: never render another shop's inventory.
        this.lastShopRenderSig = JSON.stringify({
          inv: this.engine.state.inventory,
          shop: this.activeShopId
        });
        this.modalHostEl.innerHTML = '';
        return;
      }
      const { buyRows, sellRows } = this.buildShopLists();
      const _prevShopScroll = (this.modalHostEl.querySelector('.dialogue-body') as HTMLElement | null)?.scrollTop ?? 0;
      this.modalHostEl.innerHTML = `
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="${escapeHtml(shop.name)}">
          <div class="station-modal shop-modal" data-role="shop-modal">
            <div class="dialogue-header">
              <span class="dialogue-speaker">${escapeHtml(shop.name)}</span>
              <button type="button" class="btn-util" data-action="close-modal">Close</button>
            </div>
            <div class="dialogue-body">
              <div class="shop-merchant">Merchant: ${escapeHtml(shop.ownerName)}</div>
              <div class="section-cap">Buy</div>
              <div class="modal-item-grid" data-role="shop-buy-grid">${buyRows}</div>
              <div class="section-cap">Sell</div>
              <div class="modal-item-grid" data-role="shop-sell-grid">${sellRows || '<span class="inv-detail-desc">No sellable items.</span>'}</div>
            </div>
          </div>
        </div>
      `;
      const _newShopBody = this.modalHostEl.querySelector('.dialogue-body') as HTMLElement | null;
      if (_newShopBody) _newShopBody.scrollTop = _prevShopScroll;
      return;
    }

    if (this.activeSkillGuideModal) {
      const guide = getSkillGuide(this.activeSkillGuideModal);
      if (guide) {
        const state = this.engine.state;
        const s = state.skills[guide.skillId];
        const boost = BOOSTABLE_SET.has(guide.skillId)
          ? state.skillBoosts[guide.skillId as BoostableSkillId]
          : 0;
        const effLevel = s.level + boost;
        const boostStr = boost !== 0 ? ` (${boost > 0 ? `+${boost}` : boost})` : '';
        const nextXp = Math.ceil(xpToNextLevel(s.xp));

        const rows = guide.entries
          .map((entry) => {
            const unlocked = s.level >= entry.level;
            return `
              <tr class="guide-table-row ${unlocked ? 'is-unlocked' : 'is-locked'}">
                <td class="guide-col-lvl">
                  <span class="guide-lvl-badge ${unlocked ? 'badge-unlocked' : 'badge-locked'}">${entry.level}</span>
                </td>
                <td class="guide-col-item">
                  <div class="guide-entry-title">${escapeHtml(entry.title)}</div>
                  <div class="guide-entry-desc">${escapeHtml(entry.description)}</div>
                </td>
                <td class="guide-col-cat">
                  <span class="guide-cat-pill">${escapeHtml(entry.category)}</span>
                </td>
                <td class="guide-col-xp">
                  <span class="guide-xp-text">${escapeHtml(String(entry.xp ?? '—'))}</span>
                  ${entry.requirements ? `<div class="guide-req-text">${escapeHtml(entry.requirements)}</div>` : ''}
                </td>
              </tr>
            `;
          })
          .join('');

        this.modalHostEl.innerHTML = `
          <div class="modal-backdrop" data-action="close-skill-guide">
            <div class="dialogue-panel skill-guide-panel" data-role="skill-guide-modal">
              <div class="dialogue-header skill-guide-header">
                <div class="skill-guide-title-wrap">
                  <div class="guide-header-icon">${getSkillIconSvg(guide.skillId)}</div>
                  <div class="guide-header-text">
                    <span class="dialogue-speaker">${escapeHtml(guide.skillName)} Skill Guide</span>
                    <span class="guide-tagline">${escapeHtml(guide.tagline)}</span>
                  </div>
                </div>
                <button type="button" class="btn-util btn-guide-back" data-action="close-skill-guide">Back to Skills</button>
              </div>
              <div class="skill-guide-stats-strip">
                <div class="guide-stat-box">
                  <span class="stat-box-label">Current Level</span>
                  <span class="stat-box-value">${effLevel}/99${boostStr}</span>
                </div>
                <div class="guide-stat-box">
                  <span class="stat-box-label">Current XP</span>
                  <span class="stat-box-value">${Math.floor(s.xp).toLocaleString()}</span>
                </div>
                <div class="guide-stat-box">
                  <span class="stat-box-label">To Next Level</span>
                  <span class="stat-box-value">${s.level >= 99 ? 'MAX' : nextXp.toLocaleString()}</span>
                </div>
              </div>
              <div class="dialogue-body skill-guide-body">
                <table class="skill-guide-table">
                  <thead>
                    <tr>
                      <th class="guide-col-lvl">Level</th>
                      <th class="guide-col-item">Unlock / Action</th>
                      <th class="guide-col-cat">Category</th>
                      <th class="guide-col-xp">XP / Requirements</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${rows}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        `;
        return;
      }
    }

    if (this.isBankModalOpen) {
      const state = this.engine.state;
      const qtyButtons = [1, 5, 10]
        .map(
          (q) =>
            `<button type="button" class="drawer-chip ${this.bankQty === q ? 'is-active' : ''}" data-action="bank-qty" data-qty="${q}">${q}</button>`
        )
        .join('');
      const allBtn = `<button type="button" class="drawer-chip ${this.bankQty === 'all' ? 'is-active' : ''}" data-action="bank-qty" data-qty="all">All</button>`;
      const selected = this.bankSlot !== null;
      const canDeposit = this.bankSource === 'inventory' && selected;
      const canWithdraw = this.bankSource === 'bank' && selected;
      const _prevBankScroll = (this.modalHostEl.querySelector(
        '[data-role="bank-body"]'
      ) as HTMLElement | null)?.scrollTop ?? 0;
      this.modalHostEl.innerHTML = `
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Bank">
          <div class="bank-modal" data-role="bank-modal">
            <div class="dialogue-header">
              <span class="dialogue-speaker">Bank</span>
              <button type="button" class="btn-util" data-action="close-modal">Close</button>
            </div>
            <div class="dialogue-body bank-body" data-role="bank-body">
              <div class="bank-columns">
                <div class="bank-side">
                  <div class="section-cap">Inventory</div>
                  <div class="bank-grid" data-role="bank-inv-grid">${this.buildBankGrid(
                    state.inventory,
                    'inventory'
                  )}</div>
                </div>
                <div class="bank-side">
                  <div class="section-cap">Bank</div>
                  <div class="bank-grid" data-role="bank-bank-grid">${this.buildBankGrid(
                    state.bank,
                    'bank'
                  )}</div>
                </div>
              </div>
              <div class="bank-qty">
                ${qtyButtons}${allBtn}
              </div>
              <div class="bank-actions">
                <button type="button" class="btn-primary" data-action="bank-deposit" ${!canDeposit ? 'disabled' : ''}>Deposit</button>
                <button type="button" data-action="bank-withdraw" ${!canWithdraw ? 'disabled' : ''}>Withdraw</button>
                <button type="button" class="btn-util" data-action="bank-deposit-all">Deposit Inventory</button>
              </div>
            </div>
          </div>
        </div>
      `;
      const _newBankBody = this.modalHostEl.querySelector('[data-role="bank-body"]') as HTMLElement | null;
      if (_newBankBody) _newBankBody.scrollTop = _prevBankScroll;
      return;
    }

    if (this.activeQuestLogModal) {
      const journal = this.engine.getJournal();
      const entry = journal.find((q) => q.id === this.activeQuestLogModal);
      if (!entry) {
        this.activeQuestLogModal = null;
        this.modalHostEl.innerHTML = '';
        return;
      }
      const statusLabel =
        entry.status === 'not_started'
          ? 'Not Started'
          : entry.status === 'in_progress'
            ? 'Active'
            : 'Done';
      const uncovered = entry.steps.filter(
        (step) => step.state === 'completed' || step.state === 'active'
      );
      const notesHtml = uncovered
        .map(
          (step) =>
            `<div class="quest-log-note">
              <div class="quest-log-step">${escapeHtml(step.title)}</div>
              <p class="quest-log-note-text">${escapeHtml(step.description)}</p>
            </div>`
        )
        .join('');
      // Not-started quests show an OSRS-style "how to start" prompt built from
      // the quest and giver definitions (exact NPC + location + spoiler-free
      // hook). Active/completed quests keep only the journal notes uncovered so
      // far, with no checklist or future-step spoilers.
      const startPromptHtml =
        entry.status === 'not_started' ? this.renderQuestStartPrompt(entry) : '';
      this.modalHostEl.innerHTML = `
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Adventurer's Log — ${escapeHtml(entry.title)}">
          <div class="quest-log-modal" data-role="quest-log-modal">
            <div class="dialogue-header quest-log-header">
              <span class="dialogue-speaker">Adventurer's Log</span>
              <button type="button" class="btn-util" data-action="close-modal">Close</button>
            </div>
            <div class="quest-log-body" data-role="quest-log-body">
              <div class="quest-log-title">${escapeHtml(entry.title)}</div>
              <div class="quest-log-status ${entry.status}">${statusLabel}</div>
              ${startPromptHtml || notesHtml || `<p class="quest-log-empty">No journal notes uncovered yet.</p>`}
            </div>
          </div>
        </div>
      `;
      return;
    }

    if (this.isTesterSandboxOpen) {
      this.renderTesterSandboxModal();
      return;
    }

    this.modalHostEl.innerHTML = '';
  }

  public openSkillGuide(skillId: SkillId): void {
    const hadFocus = this.activeDialogue !== null || this.isCharacterCreationOpen;
    this.activeDialogue = null;
    this.activeStationModal = null;
    this.isShopModalOpen = false;
    this.isCharacterCreationOpen = false;
    this.activeSkillGuideModal = skillId;
    this.renderModal();
    if (hadFocus) this.onCameraFocusChange?.('gameplay');
  }

  public closeSkillGuide(): void {
    this.activeSkillGuideModal = null;
    this.renderModal();
  }

  // Builds the "How to Start" block for a Not Started quest from the quest and
  // giver definitions. Derived data means every quest (and any future quest
  // added to the definitions) gets the prompt automatically.
  private renderQuestStartPrompt(entry: QuestJournalEntry): string {
    const hint = getQuestStartHintById(entry.id);
    const startSentence =
      hint?.startSentence ?? 'Speak to the quest giver to start this quest.';
    const hook = hint?.hook ?? entry.summary;
    return `
      <div class="quest-log-start" data-role="quest-start-prompt" data-quest="${escapeHtml(entry.id)}">
        <div class="quest-log-start-kicker">How to Start</div>
        <p class="quest-log-start-line">${escapeHtml(startSentence)}</p>
        <div class="quest-log-hook">
          <span class="quest-log-hook-label">Hook</span>
          <span class="quest-log-hook-text">${escapeHtml(hook)}</span>
        </div>
      </div>
    `;
  }

  public openQuestLog(questId: string): void {
    const journal = this.engine.getJournal();
    if (!journal.some((q) => q.id === questId)) return;
    const hadFocus = this.activeDialogue !== null || this.isCharacterCreationOpen;
    this.activeDialogue = null;
    this.activeStationModal = null;
    this.activeSkillGuideModal = null;
    this.isShopModalOpen = false;
    this.isBankModalOpen = false;
    this.isCharacterCreationOpen = false;
    this.isDrawerOpen = false;
    this.activeQuestLogModal = questId;
    this.renderRightPanel();
    this.renderModal();
    if (hadFocus) this.onCameraFocusChange?.('gameplay');
  }

  public closeQuestLog(): void {
    this.activeQuestLogModal = null;
    this.renderModal();
    this.renderRightPanel();
  }

  // Rebuilds only the Adventurer's Log body in place so newly uncovered
  // journal notes appear while the scroll position stays put on mobile.
  private refreshQuestLog(): void {
    if (!this.activeQuestLogModal) return;
    const body = this.modalHostEl.querySelector(
      '[data-role="quest-log-body"]'
    ) as HTMLElement | null;
    const prevScroll = body?.scrollTop ?? 0;
    this.renderModal();
    const nextBody = this.modalHostEl.querySelector(
      '[data-role="quest-log-body"]'
    ) as HTMLElement | null;
    if (nextBody) nextBody.scrollTop = prevScroll;
  }

  public openCharacterCreation(immediate = false): void {
    this.activeDialogue = null;
    this.activeStationModal = null;
    this.activeSkillGuideModal = null;
    this.isShopModalOpen = false;
    this.isCharacterCreationOpen = true;
    if (!immediate || !this.draftHeroName) {
      this.draftHeroName =
        !this.engine.state.characterCreated &&
        this.engine.state.playerName.trim().toLowerCase() === 'alden'
          ? 'Rowan'
          : this.engine.state.playerName;
    }
    this.charCreateNote = '';
    this.onCameraFocusChange?.('character_creation', undefined, immediate);
    this.renderModal();
  }

  public openNpcDialogue(npcId: string): void {
    this.activeStationModal = null;
    this.activeSkillGuideModal = null;
    this.isShopModalOpen = false;
    this.isCharacterCreationOpen = false;
    this.charCreateNote = '';
    this.activeDialogue = this.engine.openDialogue(npcId);
    this.onCameraFocusChange?.('npc_dialogue', npcId);
    this.renderModal();
  }

  public openStationModal(sub: ArtisanSubTab): void {
    const hadFocus = this.activeDialogue !== null || this.isCharacterCreationOpen;
    this.activeDialogue = null;
    this.activeSkillGuideModal = null;
    this.isShopModalOpen = false;
    this.isCharacterCreationOpen = false;
    this.charCreateNote = '';
    this.activeStationModal = sub;
    this.selectedStationRecipe = null; // wait for the player to pick a recipe
    this.renderModal();
    if (hadFocus) this.onCameraFocusChange?.('gameplay');
  }

  public openArtisanTab(sub: ArtisanSubTab): void {
    this.openStationModal(sub);
  }

  public openTownShop(shopId: string): void {
    const shop = getShopDef(shopId);
    if (!shop) {
      // Unknown shop id: never fall back to another merchant's shop.
      return;
    }
    const hadFocus = this.activeDialogue !== null || this.isCharacterCreationOpen;
    this.activeDialogue = null;
    this.activeStationModal = null;
    this.activeSkillGuideModal = null;
    this.isCharacterCreationOpen = false;
    this.charCreateNote = '';
    this.isShopModalOpen = true;
    this.activeShopId = shop.id;
    this.lastShopRenderSig = JSON.stringify({ inv: this.engine.state.inventory, shop: this.activeShopId });
    this.renderModal();
    if (hadFocus) this.onCameraFocusChange?.('gameplay');
  }

  public openBank(): void {
    const hadFocus = this.activeDialogue !== null || this.isCharacterCreationOpen;
    this.activeDialogue = null;
    this.activeStationModal = null;
    this.activeSkillGuideModal = null;
    this.isShopModalOpen = false;
    this.isCharacterCreationOpen = false;
    this.charCreateNote = '';
    this.isBankModalOpen = true;
    this.bankSource = null;
    this.bankSlot = null;
    this.bankQty = 1;
    this.renderModal();
    if (hadFocus) this.onCameraFocusChange?.('gameplay');
  }

  /** Opens the Tester Sandbox (dev mode only). */
  public openTesterSandbox(): void {
    if (!this.devMode) return;
    this.activeDialogue = null;
    this.activeStationModal = null;
    this.activeSkillGuideModal = null;
    this.activeQuestLogModal = null;
    this.isShopModalOpen = false;
    this.isBankModalOpen = false;
    this.isCharacterCreationOpen = false;
    this.isBugReportModalOpen = false;
    this.isTesterSandboxOpen = true;
    this.charCreateNote = '';
    this.renderModal();
  }

  /** Clears the persisted Dev Mode unlock so the sandbox is hidden again. */
  public lockDevMode(): void {
    this.devMode = false;
    this.isTesterSandboxOpen = false;
    try {
      window.localStorage.removeItem(DEV_MODE_STORAGE_KEY);
    } catch {
      // Storage may be unavailable; the in-memory flag is still cleared.
    }
    this.lastRightPanelSig = '';
    this.renderRightPanel(true);
    this.showToast('Dev Mode locked.');
  }

  private renderTesterSandboxModal(): void {
    const state = this.engine.state;
    const combatLevel = calculateCombatLevel(state.skills);
    const skillOptions = ALL_SKILLS.map((id) => {
      const lvl = state.skills[id].level;
      return `<option value="${id}"${id === this.sandboxSkillId ? ' selected' : ''}>${id} (Lv ${lvl})</option>`;
    }).join('');
    const selectedSkill = state.skills[this.sandboxSkillId];
    const qtyButtons = (['1', '10', '100', '1000'] as const)
      .map(
        (q) =>
          `<button type="button" class="drawer-chip ${this.sandboxQty === Number(q) ? 'is-active' : ''}" data-action="sandbox-qty" data-qty="${q}">${q}</button>`
      )
      .join('');
    const teleportButtons = TESTER_TELEPORTS.map(
      (tp) =>
        `<button type="button" class="btn-primary sandbox-teleport-btn" data-action="sandbox-teleport" data-id="${tp.id}">${escapeHtml(tp.label)}</button>`
    ).join('');

    this.modalHostEl.innerHTML = `
      <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Tester Sandbox">
        <div class="tester-modal" data-role="tester-modal">
          <div class="dialogue-header">
            <span class="dialogue-speaker">Tester Sandbox</span>
            <button type="button" class="btn-util" data-action="close-modal">Close</button>
          </div>
          <div class="dialogue-body tester-body" data-role="tester-body">
            <div class="tester-section">
              <div class="section-cap">Item Spawner</div>
              <input type="search" class="sandbox-search" data-role="sandbox-search" placeholder="Search items by name or id..." aria-label="Search items" value="${escapeHtml(this.sandboxSearchQuery)}" />
              <div class="sandbox-qty-row">${qtyButtons}</div>
              <div class="sandbox-item-list" data-role="sandbox-item-list">${this.buildSandboxItemList(this.sandboxSearchQuery)}</div>
              <div class="sandbox-gold-row">
                <button type="button" class="btn-primary" data-action="sandbox-gold">+ 10,000 Gold</button>
              </div>
            </div>
            <div class="tester-section">
              <div class="section-cap">Skill Level Setter</div>
              <div class="sandbox-skill-row">
                <select class="sandbox-select" data-role="sandbox-skill" aria-label="Skill">${skillOptions}</select>
                <input type="number" class="sandbox-number" data-role="sandbox-skill-level" min="1" max="99" value="${selectedSkill?.level ?? 1}" aria-label="Skill level" />
                <button type="button" class="btn-primary" data-action="sandbox-set-skill">Set Level</button>
              </div>
              <div class="sandbox-note" data-role="sandbox-combat-level">Combat Lv: ${combatLevel}${selectedSkill ? ` · ${this.sandboxSkillId} ${selectedSkill.level}/99` : ''}</div>
            </div>
            <div class="tester-section">
              <div class="section-cap">Quick Teleports</div>
              <div class="sandbox-teleport-grid">${teleportButtons}</div>
            </div>
            <div class="tester-section">
              <div class="section-cap">Full Restore</div>
              <button type="button" class="btn-primary" data-action="sandbox-full-restore">Restore HP / PR / RN</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  /** Renders the filtered spawner list (with a result count / empty state). */
  private buildSandboxItemList(query: string): string {
    const q = query.trim().toLowerCase();
    const matches = ALL_ITEMS.filter(
      (def) => !q || def.name.toLowerCase().includes(q) || def.id.toLowerCase().includes(q)
    );
    if (matches.length === 0) return '<span class="inv-detail-desc">No items match.</span>';
    const shown = matches.slice(0, 200);
    const cards = shown
      .map(
        (def) =>
          `<button type="button" class="modal-item-card sandbox-item-card" data-action="sandbox-spawn-item" data-id="${escapeHtml(def.id)}"><span class="m-name">${escapeHtml(def.name)}</span><span class="m-meta">${escapeHtml(def.category)} · x${this.sandboxQty}</span></button>`
      )
      .join('');
    const count =
      matches.length > shown.length
        ? `<div class="sandbox-item-count">Showing first ${shown.length} of ${matches.length} matches.</div>`
        : `<div class="sandbox-item-count">${matches.length} item${matches.length === 1 ? '' : 's'}</div>`;
    return `${count}<div class="modal-item-grid sandbox-item-grid">${cards}</div>`;
  }

  /** Updates only the spawner list while keeping focus in the search box. */
  private updateSandboxItemList(query: string): void {
    if (!this.isTesterSandboxOpen) return;
    const list = this.modalHostEl.querySelector(
      '[data-role="sandbox-item-list"]'
    ) as HTMLElement | null;
    if (!list) return;
    list.innerHTML = this.buildSandboxItemList(query);
  }

  public prayAtAltar(): boolean {
    const res = this.engine.prayAtAltar();
    soundEffects.playCoinPickupChime();
    this.renderTopLeftOrbs(true);
    this.renderRightPanel();
    this.showToast('Your Prayer points have been fully restored!');
    return res;
  }

  public setStageHint(text: string | null): void {
    if (this.stageHintTimer) {
      clearTimeout(this.stageHintTimer);
      this.stageHintTimer = null;
    }
    this.stageHint = text;
    const pill = this.topLeftEl.querySelector('[data-role="stage-hint"]');
    if (pill) {
      pill.textContent = text ?? 'Tap world to act • Drag to orbit';
    }
    if (text) {
      this.stageHintTimer = setTimeout(() => {
        this.stageHint = null;
        const p = this.topLeftEl.querySelector('[data-role="stage-hint"]');
        if (p) p.textContent = 'Tap world to act • Drag to orbit';
        this.stageHintTimer = null;
      }, 4000);
    }
    if (text && /altar|shrine/i.test(text)) {
      this.prayAtAltar();
    }
  }

  /**
   * Dev mode unlocks ONLY through `?dev=eldoria2393` and persists the unlock
   * in localStorage until "Lock Dev Mode" clears it. Anything else (including
   * a tampered query value) does not unlock.
   */
  private readDevMode(): boolean {
    try {
      if (typeof window === 'undefined') return false;
      const params = new URLSearchParams(window.location.search);
      if (params.get(DEV_MODE_PARAM) === DEV_MODE_TOKEN) {
        window.localStorage.setItem(DEV_MODE_STORAGE_KEY, '1');
        return true;
      }
    } catch {
      // Ignore blocked/corrupted storage and fall through to the persisted flag.
    }
    try {
      return window.localStorage.getItem(DEV_MODE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  private loadAudioSettings(): { sfxOn: boolean; musicOn: boolean } {
    try {
      const raw = this.storage.getItem(HudController.AUDIO_SETTINGS_KEY);
      if (!raw) return { sfxOn: true, musicOn: true };
      const parsed = JSON.parse(raw);
      return {
        sfxOn: typeof parsed.sfxOn === 'boolean' ? parsed.sfxOn : true,
        musicOn: typeof parsed.musicOn === 'boolean' ? parsed.musicOn : true
      };
    } catch {
      return { sfxOn: true, musicOn: true };
    }
  }

  private saveAudioSettings(): void {
    try {
      this.storage.setItem(
        HudController.AUDIO_SETTINGS_KEY,
        JSON.stringify({
          sfxOn: !soundEffects.isMutedState(),
          musicOn: this.musicPlayer.isEnabled()
        })
      );
    } catch {
      // Safe no-op if storage is unavailable or quota-exceeded.
    }
  }

  dispose(): void {
    this.musicPlayer.dispose();
    this.unsubscribe?.();
    this.unsubscribe = null;
    window.removeEventListener('focus', this.handleWindowFocus);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
  }
}
