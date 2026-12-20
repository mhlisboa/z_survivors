import Phaser from 'phaser';
import {
  INVENTORY_CONFIG,
  RETRO_DISPLAY_FONT_FAMILY,
  SCENE_KEYS,
  TEXTURE_KEYS,
  UI_FONT_FAMILY,
} from '../core/Constants';
import {
  EventBus,
  type GameOverPayload,
  type InfiniteDifficultyPayload,
  type LevelUpPromptPayload,
} from '../core/EventBus';
import type {
  EquippedInventoryItem,
  InventoryCapacityState,
  PauseMenuTelemetry,
  PlayerHudTelemetry,
  UpgradeId,
} from '../core/Types';
import { DEFAULT_WEAPON } from '../data/weapons.data';
import { GameOverModal } from '../ui/GameOverModal';
import { LevelUpModal } from '../ui/LevelUpModal';
import { PauseModal } from '../ui/PauseModal';

interface HudInventorySlotVisual {
  readonly kind: 'weapon' | 'passive';
  readonly index: number;
  readonly container: Phaser.GameObjects.Container;
  readonly bg: Phaser.GameObjects.Graphics;
  readonly icon: Phaser.GameObjects.Image;
  readonly nameText: Phaser.GameObjects.Text;
  readonly rankText: Phaser.GameObjects.Text;
  readonly hitZone: Phaser.GameObjects.Rectangle;
  item?: EquippedInventoryItem;
  unlocked: boolean;
  hovered: boolean;
}

/**
 * Cena paralela de Interface (HUD) em resolução HD (1280x720).
 * Exibe Barra de XP global, Nível, Barra de Vida, Cronômetro MM:SS, Recorde Pessoal,
 * Abates, Interface de Inventário sob demanda ([Segure TAB] com inspeção por hover),
 * Modal de Level Up (3 escolhas), Pause e Game Over.
 */
export class UIScene extends Phaser.Scene {
  private static readonly INV_PANEL_W = 660;
  private static readonly INV_PANEL_H = 456;
  private static readonly INV_SLOT_W = 108;
  private static readonly INV_SLOT_H = 100;
  private static readonly INV_SLOT_GAP = 16;

  private topXpBar!: Phaser.GameObjects.Graphics;
  private levelBadgeText!: Phaser.GameObjects.Text;
  private timerText!: Phaser.GameObjects.Text;
  private bossBarContainer!: Phaser.GameObjects.Container;
  private bossBarGraphics!: Phaser.GameObjects.Graphics;
  private bossTitleText!: Phaser.GameObjects.Text;
  private bossHpText!: Phaser.GameObjects.Text;

  // Medidor de Dificuldade do Modo Infinito (visual de "vida de boss", mas representa o multiplicador)
  private infiniteMeterContainer!: Phaser.GameObjects.Container;
  private infiniteMeterGraphics!: Phaser.GameObjects.Graphics;
  private infiniteMeterLabel!: Phaser.GameObjects.Text;
  private infiniteMeterNextText!: Phaser.GameObjects.Text;
  private lastInfiniteMeter?: InfiniteDifficultyPayload;
  private hudHpBar!: Phaser.GameObjects.Graphics;
  private telemetryText!: Phaser.GameObjects.Text;
  private hordeStatsText!: Phaser.GameObjects.Text;
  private debugStatusText!: Phaser.GameObjects.Text;

  // Interface de Inventário sob Demanda (exibida enquanto TAB estiver pressionado; oculta no gameplay normal)
  private inventoryPanelContainer!: Phaser.GameObjects.Container;
  private inventoryPanelBg!: Phaser.GameObjects.Graphics;
  private inventoryTitleText!: Phaser.GameObjects.Text;
  private weaponRowLabel!: Phaser.GameObjects.Text;
  private passiveRowLabel!: Phaser.GameObjects.Text;
  private hoverDetailBg!: Phaser.GameObjects.Graphics;
  private hoverDetailIconFrame!: Phaser.GameObjects.Graphics;
  private hoverDetailIcon!: Phaser.GameObjects.Image;
  private hoverDetailTitle!: Phaser.GameObjects.Text;
  private hoverDetailRank!: Phaser.GameObjects.Text;
  private hoverDetailDesc!: Phaser.GameObjects.Text;
  private hoverDetailStats!: Phaser.GameObjects.Text;
  private hoverDetailScales!: Phaser.GameObjects.Text;
  private hoveredInventorySlot: HudInventorySlotVisual | null = null;
  private readonly weaponSlotVisuals: HudInventorySlotVisual[] = [];
  private readonly passiveSlotVisuals: HudInventorySlotVisual[] = [];

  private lastCurrentXp = 0;
  private lastRequiredXp = 8;
  private lastBossHud?: PlayerHudTelemetry['bossHud'];

  private levelUpModal!: LevelUpModal;
  private gameOverModal!: GameOverModal;
  private pauseModal!: PauseModal;
  private debugActive = false;
  private audioMuted = false;

  public constructor() {
    super({ key: SCENE_KEYS.UI });
  }

  public create(): void {
    this.weaponSlotVisuals.length = 0;
    this.passiveSlotVisuals.length = 0;
    this.hoveredInventorySlot = null;
    this.lastInfiniteMeter = undefined;
    this.lastBossHud = undefined;

    // 1. Barra de XP minimalista no topo da tela (largura total da janela)
    this.topXpBar = this.add.graphics();
    this.drawTopXpBar(0, 8);

    this.levelBadgeText = this.add
      .text(this.scale.width - 16, 12, 'NV. 1', {
        fontFamily: RETRO_DISPLAY_FONT_FAMILY,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#caf0f8',
        stroke: '#070a12',
        strokeThickness: 2,
      })
      .setOrigin(1, 0);

    this.timerText = this.add
      .text(this.scale.width / 2, 12, '00:00', {
        fontFamily: RETRO_DISPLAY_FONT_FAMILY,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#070a12',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0);

    // 1.5. Barra de HP de Boss / Mini-Boss no topo da tela
    this.bossBarGraphics = this.add.graphics();
    this.bossTitleText = this.add
      .text(this.scale.width / 2, 54, 'CHEFE', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: '#070a12',
        strokeThickness: 2,
      })
      .setOrigin(0.5, 0.5);
    this.bossHpText = this.add
      .text(this.scale.width / 2, 74, '1000 / 1000', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#070a12',
        strokeThickness: 2,
      })
      .setOrigin(0.5, 0.5);

    this.bossBarContainer = this.add.container(0, 0, [
      this.bossBarGraphics,
      this.bossTitleText,
      this.bossHpText,
    ]);
    this.bossBarContainer.setVisible(false);

    // 1.6. Medidor de Dificuldade (apenas Modo Infinito)
    this.infiniteMeterGraphics = this.add.graphics();
    this.infiniteMeterLabel = this.add
      .text(this.scale.width / 2, 40, 'DIFICULDADE ×1.00', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: '#070a12',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0.5);
    this.infiniteMeterNextText = this.add
      .text(this.scale.width / 2, 56, '', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#cbd5e1',
        stroke: '#070a12',
        strokeThickness: 2,
      })
      .setOrigin(0, 0.5);
    this.infiniteMeterContainer = this.add.container(0, 0, [
      this.infiniteMeterGraphics,
      this.infiniteMeterLabel,
      this.infiniteMeterNextText,
    ]);
    this.infiniteMeterContainer.setVisible(false);

    // 2. HUD Minimalista no canto superior esquerdo (sem caixa pesada)
    this.hudHpBar = this.add.graphics();
    this.drawHudHpBar(100, 100);

    this.telemetryText = this.add.text(16, 28, '100/100 HP  •  Abates: 0', {
      fontFamily: UI_FONT_FAMILY,
      fontSize: '13px',
      fontStyle: 'bold',
      color: '#cbd5e1',
      stroke: '#070a12',
      strokeThickness: 2,
    });

    // Linhas técnicas de debug ficam ocultas por padrão e só aparecem com [F] Debug ativo
    this.hordeStatsText = this.add
      .text(16, 48, '', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '12px',
        color: '#94a3b8',
        stroke: '#070a12',
        strokeThickness: 2,
      })
      .setVisible(false);

    this.debugStatusText = this.add
      .text(16, 66, '', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '12px',
        color: '#ffd166',
        stroke: '#070a12',
        strokeThickness: 2,
      })
      .setVisible(false);

    // 2.5. Painel Visual de Inventário durante a partida (Armas e Passivos)
    this.createHudInventoryPanel();

    // 3. Modais de Level Up, Game Over e Pause
    this.levelUpModal = new LevelUpModal(
      this,
      (upgradeId: UpgradeId) => {
        EventBus.emit('progression:select-upgrade', upgradeId);
      },
      {
        onReroll: () => EventBus.emit('progression:reroll', undefined),
        onSkip: () => EventBus.emit('progression:skip', undefined),
        onBanish: (upgradeId: UpgradeId) => EventBus.emit('progression:banish', upgradeId),
      },
    );

    this.gameOverModal = new GameOverModal(this, () => {
      this.levelUpModal.hide();
      this.pauseModal.hide();
      EventBus.emit('match:request-restart', undefined);
    });

    const onReturnHub = (): void => {
      this.levelUpModal.hide();
      this.pauseModal.hide();
      this.gameOverModal.hide();
      EventBus.emit('match:return-to-hub', undefined);
    };
    this.events.on('gameover:return-hub', onReturnHub);

    this.pauseModal = new PauseModal(this, () => {
      EventBus.emit('pause:request-resume', undefined);
    });

    // 4. Assinatura de eventos tipados do EventBus
    const onTelemetry = (data: PlayerHudTelemetry): void => {
      const mins = Math.floor(data.elapsedSec / 60)
        .toString()
        .padStart(2, '0');
      const secs = Math.floor(data.elapsedSec % 60)
        .toString()
        .padStart(2, '0');

      this.audioMuted = data.audioMuted;
      if (data.elapsedSec >= 600) {
        this.timerText.setText(`${mins}:${secs}`);
        this.timerText.setColor('#ffbe0b');
      } else {
        this.timerText.setText(`${mins}:${secs}`);
        this.timerText.setColor('#ffffff');
      }

      this.levelBadgeText.setText(`NV. ${data.level}`);
      this.lastCurrentXp = data.currentXp;
      this.lastRequiredXp = data.requiredXp;
      this.lastBossHud = data.bossHud;
      this.drawTopXpBar(data.currentXp, data.requiredXp);
      this.drawHudHpBar(data.hp, data.maxHp);
      this.updateBossHpBar(data.bossHud);

      if (data.inventory) {
        this.updateHudInventoryPanel(data.inventory);
      }

      const dnaTag = (data.dnaCollected ?? 0) > 0 ? `  •  DNA: ${data.dnaCollected}` : '';
      this.telemetryText.setText(
        `${data.hp}/${data.maxHp} HP  •  Abates: ${data.killCount}${dnaTag}`,
      );
      this.hordeStatsText.setText(
        `Horda: ${data.activeEnemies}/${data.pooledEnemies} | Gemas: ${data.activeGems} | ${data.fps} FPS`,
      );
      this.refreshShortcutText();
    };

    const onDebugToggle = (enabled: boolean): void => {
      this.debugActive = enabled;
      this.refreshShortcutText();
    };

    const onAudioMuteToggle = (muted: boolean): void => {
      this.audioMuted = muted;
      this.refreshShortcutText();
    };

    const onInventoryToggle = (visible: boolean): void => {
      this.setHudInventoryVisible(visible);
    };

    const onLevelUpPrompt = (payload: LevelUpPromptPayload): void => {
      this.setHudInventoryVisible(false);
      this.levelUpModal.show(payload);
    };

    const onGameOver = (payload: GameOverPayload): void => {
      this.setHudInventoryVisible(false);
      this.levelUpModal.hide();
      this.pauseModal.hide();
      this.gameOverModal.show(payload);
    };

    const onPauseShow = (payload: PauseMenuTelemetry): void => {
      this.setHudInventoryVisible(false);
      this.pauseModal.show(payload);
    };

    const onPauseHide = (): void => {
      this.setHudInventoryVisible(false);
      this.pauseModal.hide();
    };

    const onInfiniteDifficulty = (payload: InfiniteDifficultyPayload): void => {
      this.updateInfiniteMeter(payload);
    };

    EventBus.on('player:telemetry', onTelemetry);
    EventBus.on('infinite:difficulty', onInfiniteDifficulty);
    EventBus.on('inventory:toggle-hud', onInventoryToggle);
    EventBus.on('debug:toggle-footprints', onDebugToggle);
    EventBus.on('audio:toggle-mute', onAudioMuteToggle);
    EventBus.on('progression:level-up-prompt', onLevelUpPrompt);
    EventBus.on('pause:show', onPauseShow);
    EventBus.on('pause:hide', onPauseHide);
    EventBus.on('match:game-over', onGameOver);

    const onResize = (): void => {
      this.timerText.setX(this.scale.width / 2);
      this.levelBadgeText.setX(this.scale.width - 16);
      this.centerHudInventoryPanel();
      this.drawTopXpBar(this.lastCurrentXp, this.lastRequiredXp);
      this.updateBossHpBar(this.lastBossHud);
      if (this.lastInfiniteMeter) {
        this.updateInfiniteMeter(this.lastInfiniteMeter);
      }
    };
    this.scale.on('resize', onResize);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', onResize);
      this.events.off('gameover:return-hub', onReturnHub);
      EventBus.off('player:telemetry', onTelemetry);
      EventBus.off('infinite:difficulty', onInfiniteDifficulty);
      EventBus.off('inventory:toggle-hud', onInventoryToggle);
      EventBus.off('debug:toggle-footprints', onDebugToggle);
      EventBus.off('audio:toggle-mute', onAudioMuteToggle);
      EventBus.off('progression:level-up-prompt', onLevelUpPrompt);
      EventBus.off('pause:show', onPauseShow);
      EventBus.off('pause:hide', onPauseHide);
      EventBus.off('match:game-over', onGameOver);
    });
  }

  public isHudInventoryVisible(): boolean {
    return this.inventoryPanelContainer?.visible ?? false;
  }

  public setHudInventoryVisible(visible: boolean): void {
    if (!visible && this.hoveredInventorySlot) {
      this.clearHudInventoryHover();
    }
    if (visible) {
      this.centerHudInventoryPanel();
    }
    this.inventoryPanelContainer?.setVisible(visible);
  }

  public isPauseModalVisible(): boolean {
    return this.pauseModal?.isVisible() ?? false;
  }

  public hoverHudInventorySlot(kind: 'weapon' | 'passive', index: number): void {
    const list = kind === 'weapon' ? this.weaponSlotVisuals : this.passiveSlotVisuals;
    const slot = list[index];
    if (!slot || !slot.unlocked) {
      return;
    }
    if (this.hoveredInventorySlot && this.hoveredInventorySlot !== slot) {
      this.hoveredInventorySlot.hovered = false;
      this.renderInventorySlotState(this.hoveredInventorySlot);
    }
    slot.hovered = true;
    this.hoveredInventorySlot = slot;
    this.renderInventorySlotState(slot);
    this.refreshInventoryHoverDetail();
  }

  public clearHudInventoryHover(): void {
    if (this.hoveredInventorySlot) {
      const prev = this.hoveredInventorySlot;
      prev.hovered = false;
      this.hoveredInventorySlot = null;
      this.renderInventorySlotState(prev);
    }
    this.refreshInventoryHoverDetail();
  }

  public getHudInventoryDebugState(): {
    visible: boolean;
    panelWidth: number;
    panelHeight: number;
    containerChildCount: number;
    weaponSlotCount: number;
    passiveSlotCount: number;
    weaponHeader: string;
    passiveHeader: string;
    visibleWeaponSlots: number;
    visiblePassiveSlots: number;
    hoveredTitle: string;
    hoveredRank: string;
    hoveredDescription: string;
    hoveredStats: string;
    hoveredScales: string;
  } {
    return {
      visible: this.isHudInventoryVisible(),
      panelWidth: UIScene.INV_PANEL_W,
      panelHeight: UIScene.INV_PANEL_H,
      containerChildCount: this.inventoryPanelContainer?.list.length ?? 0,
      weaponSlotCount: this.weaponSlotVisuals.length,
      passiveSlotCount: this.passiveSlotVisuals.length,
      weaponHeader: this.weaponRowLabel?.text ?? '',
      passiveHeader: this.passiveRowLabel?.text ?? '',
      visibleWeaponSlots: this.weaponSlotVisuals.filter((s) => s.container.visible).length,
      visiblePassiveSlots: this.passiveSlotVisuals.filter((s) => s.container.visible).length,
      hoveredTitle: this.hoverDetailTitle?.visible ? this.hoverDetailTitle.text : '',
      hoveredRank: this.hoverDetailRank?.visible ? this.hoverDetailRank.text : '',
      hoveredDescription: this.hoverDetailDesc?.visible ? this.hoverDetailDesc.text : '',
      hoveredStats: this.hoverDetailStats?.visible ? this.hoverDetailStats.text : '',
      hoveredScales: this.hoverDetailScales?.visible ? this.hoverDetailScales.text : '',
    };
  }

  private centerHudInventoryPanel(): void {
    if (!this.inventoryPanelContainer) {
      return;
    }
    const px = Math.floor((this.scale.width - UIScene.INV_PANEL_W) / 2);
    const py = Math.floor((this.scale.height - UIScene.INV_PANEL_H) / 2);
    this.inventoryPanelContainer.setPosition(px, py);
  }

  /**
   * Cria os elementos visuais pré-alocados da Interface de Inventário sob demanda ([Segure TAB], Zero-GC).
   */
  private createHudInventoryPanel(): void {
    const slotW = UIScene.INV_SLOT_W;
    const slotH = UIScene.INV_SLOT_H;
    const slotGap = UIScene.INV_SLOT_GAP;
    const marginX = 28;

    this.inventoryPanelBg = this.add.graphics();

    this.inventoryTitleText = this.add.text(marginX, 16, 'INVENTÁRIO', {
      fontFamily: RETRO_DISPLAY_FONT_FAMILY,
      fontSize: '18px',
      fontStyle: 'bold',
      color: '#ffd166',
      stroke: '#070a12',
      strokeThickness: 2,
    });

    this.weaponRowLabel = this.add
      .text(marginX, 62, 'ARMAS', {
        fontFamily: RETRO_DISPLAY_FONT_FAMILY,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: '#070a12',
        strokeThickness: 2,
      })
      .setOrigin(0, 0.5);

    this.passiveRowLabel = this.add
      .text(marginX, 196, 'PASSIVOS', {
        fontFamily: RETRO_DISPLAY_FONT_FAMILY,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#4deeea',
        stroke: '#070a12',
        strokeThickness: 2,
      })
      .setOrigin(0, 0.5);

    for (let i = 0; i < INVENTORY_CONFIG.MAX_WEAPON_SLOTS; i++) {
      const sx = marginX + i * (slotW + slotGap);
      const sy = 78;
      this.weaponSlotVisuals.push(
        this.createSingleInventorySlot('weapon', i, sx, sy, slotW, slotH),
      );
    }

    for (let i = 0; i < INVENTORY_CONFIG.MAX_PASSIVE_SLOTS; i++) {
      const sx = marginX + i * (slotW + slotGap);
      const sy = 212;
      this.passiveSlotVisuals.push(
        this.createSingleInventorySlot('passive', i, sx, sy, slotW, slotH),
      );
    }

    // Card de inspeção de item (só aparece quando o mouse está em hover sobre um item equipado)
    this.hoverDetailBg = this.add.graphics();
    this.hoverDetailIconFrame = this.add.graphics();
    this.hoverDetailIcon = this.add
      .image(marginX + 38, 386, TEXTURE_KEYS.ICON_WEAPON_PISTOL)
      .setDisplaySize(40, 40)
      .setOrigin(0.5, 0.5)
      .setVisible(false);

    this.hoverDetailTitle = this.add
      .text(marginX + 86, 336, '', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: '#070a12',
        strokeThickness: 2,
      })
      .setVisible(false);

    this.hoverDetailRank = this.add
      .text(UIScene.INV_PANEL_W - marginX - 14, 338, '', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#f8fafc',
        stroke: '#070a12',
        strokeThickness: 2,
      })
      .setOrigin(1, 0)
      .setVisible(false);

    this.hoverDetailDesc = this.add
      .text(marginX + 86, 360, '', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '13px',
        color: '#cbd5e1',
        wordWrap: { width: UIScene.INV_PANEL_W - marginX * 2 - 98 },
      })
      .setVisible(false);

    this.hoverDetailStats = this.add
      .text(marginX + 86, 396, '', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#73f7ff',
        stroke: '#070a12',
        strokeThickness: 2,
      })
      .setVisible(false);

    this.hoverDetailScales = this.add
      .text(marginX + 86, 418, '', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '12px',
        color: '#ffd166',
        stroke: '#070a12',
        strokeThickness: 2,
      })
      .setVisible(false);

    this.inventoryPanelContainer = this.add.container(0, 0, [
      this.inventoryPanelBg,
      this.inventoryTitleText,
      this.weaponRowLabel,
      this.passiveRowLabel,
      ...this.weaponSlotVisuals.map((s) => s.container),
      ...this.passiveSlotVisuals.map((s) => s.container),
      this.hoverDetailBg,
      this.hoverDetailIconFrame,
      this.hoverDetailIcon,
      this.hoverDetailTitle,
      this.hoverDetailRank,
      this.hoverDetailDesc,
      this.hoverDetailStats,
      this.hoverDetailScales,
    ]);
    this.centerHudInventoryPanel();
    // Permanece oculto durante o gameplay normal; só é exibido enquanto TAB estiver pressionado
    this.inventoryPanelContainer.setVisible(false);

    // Estado inicial padrão (apenas a Pistola inicial equipada)
    this.updateHudInventoryPanel({
      maxWeaponSlots: INVENTORY_CONFIG.BASE_WEAPON_SLOTS,
      maxPassiveSlots: INVENTORY_CONFIG.BASE_PASSIVE_SLOTS,
      occupiedWeaponSlots: 1,
      occupiedPassiveSlots: 0,
      weapons: [
        {
          id: 'weapon_arcane_wand',
          name: 'Pistola',
          description: DEFAULT_WEAPON.description,
          rank: 1,
          maxRank: 1,
          accentColorHex: '#ffd166',
          iconTextureKey: TEXTURE_KEYS.ICON_WEAPON_PISTOL,
          kind: 'weapon',
          totalDamage: 0,
          dps: 25.6,
          dpm: 1536,
          currentStatSummary: 'Dano/Tiro: 20 • Projéteis: 1 • Recarga: 0.78s',
          scalesWith: 'Dano, Vel. Ataque, Vel. Projétil, Projéteis, Área (Tam. Projétil)',
        },
      ],
      passives: [],
    });
    this.refreshInventoryHoverDetail();
  }

  private createSingleInventorySlot(
    kind: 'weapon' | 'passive',
    index: number,
    x: number,
    y: number,
    width: number,
    height: number,
  ): HudInventorySlotVisual {
    const bg = this.add.graphics();
    const icon = this.add
      .image(width / 2, 34, TEXTURE_KEYS.ICON_WEAPON_PISTOL)
      .setDisplaySize(40, 40)
      .setOrigin(0.5, 0.5)
      .setVisible(false);

    const nameText = this.add
      .text(width / 2, 68, '', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#e2e8f0',
        align: 'center',
        wordWrap: { width: width - 10 },
        stroke: '#070a12',
        strokeThickness: 2,
      })
      .setOrigin(0.5, 0.5)
      .setVisible(false);

    const rankText = this.add
      .text(width - 6, 6, '', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#f8fafc',
        stroke: '#070a12',
        strokeThickness: 2,
      })
      .setOrigin(1, 0);

    const hitZone = this.add
      .rectangle(width / 2, height / 2, width, height, 0x000000, 0)
      .setInteractive({ useHandCursor: true });

    const container = this.add.container(x, y, [bg, icon, nameText, rankText, hitZone]);
    const slotVisual: HudInventorySlotVisual = {
      kind,
      index,
      container,
      bg,
      icon,
      nameText,
      rankText,
      hitZone,
      item: undefined,
      unlocked: true,
      hovered: false,
    };

    hitZone.on('pointerover', () => {
      this.hoverHudInventorySlot(kind, index);
    });
    hitZone.on('pointerout', () => {
      if (this.hoveredInventorySlot === slotVisual) {
        this.clearHudInventoryHover();
      }
    });

    return slotVisual;
  }

  /**
   * Atualiza a interface visual do inventário exibindo APENAS os itens já adquiridos pelo jogador
   * em um painel mais transparente e minimalista.
   */
  private updateHudInventoryPanel(state: InventoryCapacityState): void {
    const panelW = UIScene.INV_PANEL_W;
    const panelH = 330;

    this.inventoryPanelBg.clear();
    // Fundo translúcido leve (permite enxergar claramente o combate ao fundo enquanto segura TAB)
    this.inventoryPanelBg.fillStyle(0x080c16, 0.44);
    this.inventoryPanelBg.fillRoundedRect(0, 0, panelW, panelH, 10);
    this.inventoryPanelBg.lineStyle(1.5, 0x3b82f6, 0.38);
    this.inventoryPanelBg.strokeRoundedRect(0, 0, panelW, panelH, 10);

    this.weaponRowLabel.setText(`ARMAS ${state.occupiedWeaponSlots}/${state.maxWeaponSlots}`);
    this.passiveRowLabel.setText(
      `PASSIVOS ${state.occupiedPassiveSlots}/${state.maxPassiveSlots}`,
    );

    // Exibe apenas os slots das armas que o jogador já possui (oculta quadrados vazios)
    for (let i = 0; i < this.weaponSlotVisuals.length; i++) {
      const slot = this.weaponSlotVisuals[i]!;
      const item = state.weapons[i];
      slot.item = item;
      if (!item) {
        slot.unlocked = false;
        slot.hovered = false;
        slot.container.setVisible(false);
        continue;
      }
      slot.unlocked = true;
      slot.container.setVisible(true);
      this.renderInventorySlotState(slot);
    }

    // Exibe apenas os slots dos passivos que o jogador já possui (oculta quadrados vazios)
    for (let i = 0; i < this.passiveSlotVisuals.length; i++) {
      const slot = this.passiveSlotVisuals[i]!;
      const item = state.passives[i];
      slot.item = item;
      if (!item) {
        slot.unlocked = false;
        slot.hovered = false;
        slot.container.setVisible(false);
        continue;
      }
      slot.unlocked = true;
      slot.container.setVisible(true);
      this.renderInventorySlotState(slot);
    }

    if (this.hoveredInventorySlot && !this.hoveredInventorySlot.item) {
      this.hoveredInventorySlot = null;
    }
    this.refreshInventoryHoverDetail();
  }

  private renderInventorySlotState(slot: HudInventorySlotVisual): void {
    const width = UIScene.INV_SLOT_W;
    const height = UIScene.INV_SLOT_H;
    const item = slot.item;
    const kind = slot.kind;
    slot.bg.clear();

    if (!item) {
      slot.icon.setVisible(false);
      slot.nameText.setVisible(false);
      slot.rankText.setVisible(false);
      return;
    }

    const borderColor = Phaser.Display.Color.HexStringToColor(item.accentColorHex).color;
    const fillHex = slot.hovered
      ? kind === 'weapon'
        ? 0x2a2442
        : 0x1a334a
      : kind === 'weapon'
        ? 0x151424
        : 0x0e1a28;
    slot.bg.fillStyle(fillHex, slot.hovered ? 0.86 : 0.62);
    slot.bg.fillRoundedRect(0, 0, width, height, 7);
    slot.bg.lineStyle(slot.hovered ? 2.5 : 1.5, slot.hovered ? 0xffffff : borderColor, 0.9);
    slot.bg.strokeRoundedRect(0, 0, width, height, 7);

    if (this.textures.exists(item.iconTextureKey)) {
      slot.icon.setTexture(item.iconTextureKey);
    }
    slot.icon.setDisplaySize(40, 40);
    slot.icon.setVisible(true);

    slot.nameText.setText(item.name);
    slot.nameText.setColor(slot.hovered ? '#ffffff' : item.accentColorHex);
    slot.nameText.setVisible(true);

    const isMax = item.rank >= item.maxRank;
    const badge =
      item.maxRank === 1 ? 'INI' : isMax ? 'MÁX' : `Nv.${item.rank}/${item.maxRank}`;
    slot.rankText.setText(badge);
    slot.rankText.setColor(isMax ? '#ffd166' : '#f8fafc');
    slot.rankText.setVisible(true);
  }

  private refreshInventoryHoverDetail(): void {
    const marginX = 28;
    const boxY = 336;
    const boxW = UIScene.INV_PANEL_W - marginX * 2;
    const boxH = 112;

    this.hoverDetailBg.clear();
    this.hoverDetailIconFrame.clear();

    const item = this.hoveredInventorySlot?.item;

    if (!item) {
      // Sem texto fixo desnecessário na parte inferior quando nenhum item está em hover
      this.hoverDetailIcon.setVisible(false);
      this.hoverDetailTitle.setVisible(false);
      this.hoverDetailRank.setVisible(false);
      this.hoverDetailDesc.setVisible(false);
      this.hoverDetailStats.setVisible(false);
      this.hoverDetailScales.setVisible(false);
      return;
    }

    const accentInt = Phaser.Display.Color.HexStringToColor(item.accentColorHex).color;
    this.hoverDetailBg.fillStyle(0x0b1220, 0.78);
    this.hoverDetailBg.fillRoundedRect(marginX, boxY, boxW, boxH, 8);
    this.hoverDetailBg.lineStyle(1.5, accentInt, 0.88);
    this.hoverDetailBg.strokeRoundedRect(marginX, boxY, boxW, boxH, 8);

    this.hoverDetailIconFrame.fillStyle(0x070b14, 0.82);
    this.hoverDetailIconFrame.fillRoundedRect(marginX + 12, boxY + 24, 64, 64, 7);
    this.hoverDetailIconFrame.lineStyle(1.5, accentInt, 0.85);
    this.hoverDetailIconFrame.strokeRoundedRect(marginX + 12, boxY + 24, 64, 64, 7);

    if (this.textures.exists(item.iconTextureKey)) {
      this.hoverDetailIcon.setTexture(item.iconTextureKey);
    }
    this.hoverDetailIcon.setPosition(marginX + 44, boxY + 56);
    this.hoverDetailIcon.setDisplaySize(44, 44);
    this.hoverDetailIcon.setVisible(true);

    const categoryLabel = item.kind === 'weapon' ? '[ARMA]' : '[PASSIVO]';
    this.hoverDetailTitle.setPosition(marginX + 88, boxY + 10);
    this.hoverDetailTitle.setText(`${categoryLabel} ${item.name}`);
    this.hoverDetailTitle.setColor(item.accentColorHex);
    this.hoverDetailTitle.setVisible(true);

    const isMax = item.rank >= item.maxRank;
    const rankLabel =
      item.maxRank === 1
        ? 'Arma Inicial'
        : isMax
          ? `Nível MÁXIMO (${item.rank}/${item.maxRank})`
          : `Nível ${item.rank} / ${item.maxRank}`;
    this.hoverDetailRank.setPosition(marginX + boxW - 14, boxY + 12);
    this.hoverDetailRank.setText(rankLabel);
    this.hoverDetailRank.setColor(isMax ? '#ffd166' : '#cbd5e1');
    this.hoverDetailRank.setVisible(true);

    this.hoverDetailDesc.setPosition(marginX + 88, boxY + 34);
    this.hoverDetailDesc.setText(item.description);
    this.hoverDetailDesc.setVisible(true);

    const statsLine =
      item.kind === 'weapon'
        ? `Dano Total: ${item.totalDamage ?? 0}  •  DPS: ${item.dps ?? 0}/s (${item.dpm ?? 0}/min)${item.currentStatSummary ? `  •  ${item.currentStatSummary}` : ''}`
        : (item.currentStatSummary ?? `Nível ${item.rank}/${item.maxRank}`);
    this.hoverDetailStats.setPosition(marginX + 88, boxY + 66);
    this.hoverDetailStats.setText(statsLine);
    this.hoverDetailStats.setVisible(true);

    this.hoverDetailScales.setPosition(marginX + 88, boxY + 88);
    this.hoverDetailScales.setText(`Escala com: ${item.scalesWith ?? 'Atributos da Build'}`);
    this.hoverDetailScales.setVisible(true);
  }

  private refreshShortcutText(): void {
    this.hordeStatsText.setVisible(this.debugActive);
    this.debugStatusText.setVisible(this.debugActive);
    if (this.debugActive) {
      this.debugStatusText.setText(
        `[F] Debug: ON | [M] Som: ${this.audioMuted ? 'OFF' : 'ON'} | [G] +100`,
      );
    }
  }

  private drawTopXpBar(currentXp: number, requiredXp: number): void {
    this.topXpBar.clear();
    const width = this.scale.width;
    const height = 6;

    this.topXpBar.fillStyle(0x0b132b, 0.55);
    this.topXpBar.fillRect(0, 0, width, height);

    const ratio = requiredXp > 0 ? Math.max(0, Math.min(1, currentXp / requiredXp)) : 0;
    const fillW = Math.round(width * ratio);
    if (fillW > 0) {
      this.topXpBar.fillStyle(0x00b4d8, 0.92);
      this.topXpBar.fillRect(0, 0, fillW, height);
    }
  }

  private drawHudHpBar(hp: number, maxHp: number): void {
    this.hudHpBar.clear();
    const bx = 16;
    const by = 14;
    const bw = 180;
    const bh = 9;

    this.hudHpBar.fillStyle(0x0d1320, 0.65);
    this.hudHpBar.fillRect(bx, by, bw, bh);

    const ratio = maxHp > 0 ? Math.max(0, Math.min(1, hp / maxHp)) : 0;
    const fillW = Math.round(bw * ratio);
    if (fillW > 0) {
      this.hudHpBar.fillStyle(ratio > 0.35 ? 0x2ec4b6 : 0xe71d36, 0.92);
      this.hudHpBar.fillRect(bx, by, fillW, bh);
    }

    this.hudHpBar.lineStyle(1, 0x334155, 0.75);
    this.hudHpBar.strokeRect(bx, by, bw, bh);
  }

  private updateInfiniteMeter(payload: InfiniteDifficultyPayload): void {
    this.lastInfiniteMeter = payload;

    if (!payload.active) {
      if (this.infiniteMeterContainer.visible) {
        this.infiniteMeterContainer.setVisible(false);
        this.bossBarContainer.setY(0);
      }
      return;
    }

    this.infiniteMeterContainer.setVisible(true);
    // Desloca a barra de chefe para baixo para não sobrepor o medidor de dificuldade
    this.bossBarContainer.setY(26);

    const cx = this.scale.width / 2;
    const bw = Math.min(540, Math.max(300, this.scale.width - 520));
    const bh = 10;
    const bx = Math.round(cx - bw / 2);
    const by = 52;

    // Cor evolui com o tier de ameaça: laranja → vermelho → magenta → violeta
    const tier = payload.tier;
    const fillColor = tier >= 7 ? 0x8b5cf6 : tier >= 4 ? 0xd946ef : tier >= 2 ? 0xe63946 : 0xf77f00;
    const frameColor = tier >= 7 ? 0xc4b5fd : tier >= 4 ? 0xf0abfc : tier >= 2 ? 0xff6b6b : 0xffd166;

    this.infiniteMeterLabel.setPosition(cx, 40);
    this.infiniteMeterLabel.setText(`DIFICULDADE ×${payload.multiplier.toFixed(2)}`);
    this.infiniteMeterLabel.setColor(`#${frameColor.toString(16).padStart(6, '0')}`);
    this.infiniteMeterNextText.setPosition(bx + bw + 8, by + bh / 2);
    this.infiniteMeterNextText.setText(`×${tier + 1}`);

    const g = this.infiniteMeterGraphics;
    g.clear();
    g.fillStyle(0x090c12, 0.78);
    g.fillRoundedRect(bx - 3, by - 3, bw + 6, bh + 6, 4);
    g.fillStyle(0x1b1f2b, 0.9);
    g.fillRect(bx, by, bw, bh);
    const fillW = Math.round(bw * Math.max(0, Math.min(1, payload.progress)));
    if (fillW > 0) {
      g.fillStyle(fillColor, 0.95);
      g.fillRect(bx, by, fillW, bh);
    }
    g.lineStyle(2, frameColor, 0.9);
    g.strokeRoundedRect(bx - 3, by - 3, bw + 6, bh + 6, 4);
  }

  public isInfiniteMeterVisible(): boolean {
    return this.infiniteMeterContainer?.visible ?? false;
  }

  public getInfiniteMeterLabel(): string {
    return this.infiniteMeterLabel?.text ?? '';
  }

  private updateBossHpBar(bossHud?: PlayerHudTelemetry['bossHud']): void {
    if (!bossHud || !bossHud.active) {
      if (this.bossBarContainer.visible) {
        this.bossBarContainer.setVisible(false);
      }
      return;
    }

    this.bossBarContainer.setVisible(true);
    this.bossBarGraphics.clear();

    const cx = this.scale.width / 2;
    const bw = Math.min(540, Math.max(300, this.scale.width - 520));
    const bh = 18;
    const bx = Math.round(cx - bw / 2);
    const by = 86;

    this.bossTitleText.setPosition(cx, 70);
    this.bossTitleText.setText(
      bossHud.isFinalBoss ? `CHEFE DA FASE: ${bossHud.name}` : `MINI-BOSS: ${bossHud.name}`,
    );
    this.bossTitleText.setColor(bossHud.isFinalBoss ? '#ff4d4d' : '#ffd166');

    this.bossHpText.setPosition(cx, by + bh / 2);
    this.bossHpText.setText(`${Math.max(0, Math.ceil(bossHud.hp))} / ${bossHud.maxHp}`);

    this.bossBarGraphics.fillStyle(0x090c12, 0.92);
    this.bossBarGraphics.fillRoundedRect(bx - 3, by - 3, bw + 6, bh + 6, 4);

    const ratio = bossHud.maxHp > 0 ? Math.max(0, Math.min(1, bossHud.hp / bossHud.maxHp)) : 0;
    const fillW = Math.round(bw * ratio);
    if (fillW > 0) {
      this.bossBarGraphics.fillStyle(bossHud.isFinalBoss ? 0xd90429 : 0xf77f00, 1);
      this.bossBarGraphics.fillRect(bx, by, fillW, bh);
    }

    this.bossBarGraphics.lineStyle(2, bossHud.isFinalBoss ? 0xff4d4d : 0xffd166, 1);
    this.bossBarGraphics.strokeRoundedRect(bx - 3, by - 3, bw + 6, bh + 6, 4);
  }
}
