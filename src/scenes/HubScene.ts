import Phaser from 'phaser';
import {
  GAME_RESOLUTION,
  RETRO_DISPLAY_FONT_FAMILY,
  SCENE_KEYS,
  UI_FONT_FAMILY,
} from '../core/Constants';
import type { GameMode, PermanentUpgradeId, SavedPlayerRecords } from '../core/Types';
import { isInfiniteModeUnlocked } from '../data/infinite.data';
import {
  formatPermanentUpgradeEffectSummary,
  getPermanentUpgradeNextCost,
  PERMANENT_UPGRADES_LIST,
} from '../data/upgrades.data';
import { defaultStorageService } from '../utils/StorageService';

type HubView = 'MAIN' | 'STAGES' | 'UPGRADES' | 'COLLECTION';

interface StageTabButton {
  readonly container: Phaser.GameObjects.Container;
  setState(active: boolean, locked: boolean): void;
}

/**
 * Cena do Hub Central (Menu Principal) do jogo em resolução HD (1280x720):
 * - Logo estilizada "Z Survivors" com Z em vermelho-sangue estilizado.
 * - Botões de menu: JOGAR, UPGRADES e COLEÇÃO.
 * - Submenu de Fases (Estilo Mundo): Fase 1-1 desbloqueada, linha conectando com Fase 1-2 bloqueada até zerar a 1-1.
 * - Submenu de Upgrades: Loja funcional dos 13 atributos permanentes com custos escaláveis em DNA.
 * - Submenu de Coleção: Catálogo visual com monstros e chefes.
 */
export class HubScene extends Phaser.Scene {
  private currentView: HubView = 'MAIN';
  private savedRecords!: SavedPlayerRecords;

  private mainContainer!: Phaser.GameObjects.Container;
  private stagesContainer!: Phaser.GameObjects.Container;
  private upgradesContainer!: Phaser.GameObjects.Container;
  private statBoxesContainer!: Phaser.GameObjects.Container;
  private collectionContainer!: Phaser.GameObjects.Container;
  private dnaBadgeText!: Phaser.GameObjects.Text;
  private stage12StatusText!: Phaser.GameObjects.Text;
  private stage12NodeBg!: Phaser.GameObjects.Graphics;
  private stageTab: 'CAMPAIGN' | 'INFINITE' = 'CAMPAIGN';
  private stageTitleText!: Phaser.GameObjects.Text;
  private campaignPanel!: Phaser.GameObjects.Container;
  private infinitePanel?: Phaser.GameObjects.Container;
  private infiniteNodeBg!: Phaser.GameObjects.Graphics;
  private infiniteStatusText!: Phaser.GameObjects.Text;
  private infiniteRecordsText!: Phaser.GameObjects.Text;
  private infiniteHover = false;
  private stageTabCampaign?: StageTabButton;
  private stageTabInfinite?: StageTabButton;
  private isPurchasingUpgrade = false;
  private lastPurchaseTimestampMs = 0;

  public constructor() {
    super({ key: SCENE_KEYS.HUB });
  }

  public create(): void {
    this.currentView = 'MAIN';
    this.stageTab = 'CAMPAIGN';
    this.infiniteHover = false;
    this.isPurchasingUpgrade = false;
    this.infinitePanel = undefined;
    this.stageTabCampaign = undefined;
    this.stageTabInfinite = undefined;
    this.savedRecords = defaultStorageService.loadRecords();

    // Garante que o canvas 3D subjacente fique invisível/limpo durante os menus do Hub
    const threeCanvas = document.getElementById('three-world-canvas') as HTMLCanvasElement | null;
    if (threeCanvas) {
      threeCanvas.style.display = 'none';
    }

    // Fundo atmosférico escuro do Hub preenchendo a tela inteira
    const bg = this.add.graphics();
    const drawBg = (): void => {
      bg.clear();
      const w = Math.max(this.scale.width, GAME_RESOLUTION.WIDTH);
      const h = Math.max(this.scale.height, GAME_RESOLUTION.HEIGHT);
      bg.fillStyle(0x080a12, 1);
      bg.fillRect(0, 0, w, h);

      // Efeito decorativo de grade de radar/névoa
      bg.lineStyle(1, 0x141b2b, 0.7);
      for (let x = 0; x < w; x += 48) {
        bg.lineBetween(x, 0, x, h);
      }
      for (let y = 0; y < h; y += 48) {
        bg.lineBetween(0, y, w, y);
      }
    };
    drawBg();

    // Badge de DNA no topo à direita (permanente no hub)
    const dnaPanel = this.add.graphics();
    const updateDnaPanelPos = (): void => {
      dnaPanel.clear();
      const panelX = this.scale.width - 260;
      dnaPanel.fillStyle(0x111726, 0.94);
      dnaPanel.fillRoundedRect(panelX, 16, 236, 46, 6);
      dnaPanel.lineStyle(2, 0xffbe0b, 0.85);
      dnaPanel.strokeRoundedRect(panelX, 16, 236, 46, 6);
      this.dnaBadgeText.setPosition(panelX + 118, 39);
    };

    this.dnaBadgeText = this.add
      .text(this.scale.width - 142, 39, `DNA: ${this.savedRecords.totalDna ?? 0}`, {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: '#070a12',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0.5);
    updateDnaPanelPos();

    // 1. Constrói as 4 seções de interface
    this.buildMainMenuView();
    this.buildStagesSubmenuView();
    this.buildUpgradesSubmenuView();
    this.buildCollectionSubmenuView();

    const updateContainersPosition = (): void => {
      const scaleX = Math.min(1.0, this.scale.width / GAME_RESOLUTION.WIDTH);
      const scaleY = Math.min(1.0, this.scale.height / GAME_RESOLUTION.HEIGHT);
      const fitScale = Math.min(scaleX, scaleY);

      const effectiveW = GAME_RESOLUTION.WIDTH * fitScale;
      const effectiveH = GAME_RESOLUTION.HEIGHT * fitScale;
      const offsetX = Math.max(0, Math.floor((this.scale.width - effectiveW) / 2));
      const offsetY = Math.max(0, Math.floor((this.scale.height - effectiveH) / 2));

      const containers = [
        this.mainContainer,
        this.stagesContainer,
        this.upgradesContainer,
        this.collectionContainer,
      ];
      for (const container of containers) {
        if (container) {
          container.setScale(fitScale);
          container.setPosition(offsetX, offsetY);
        }
      }
    };
    updateContainersPosition();

    // Tecla ESC para retornar rapidamente ao menu principal de qualquer submenu
    const onEscDown = (): void => {
      if (this.currentView !== 'MAIN') {
        this.switchView('MAIN');
      }
    };
    this.input.keyboard?.on('keydown-ESC', onEscDown);

    const onResize = (): void => {
      drawBg();
      updateDnaPanelPos();
      updateContainersPosition();
    };
    this.scale.on('resize', onResize);

    this.switchView('MAIN');
    this.scheduleWebFontTextRefresh();

    this.events.on('wake', () => {
      this.refreshStateFromStorage();
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.off('keydown-ESC', onEscDown);
      this.scale.off('resize', onResize);
      this.events.off('wake');
      this.infinitePanel = undefined;
      this.stageTabCampaign = undefined;
      this.stageTabInfinite = undefined;
      if (threeCanvas) {
        threeCanvas.style.display = 'block';
      }
    });
  }

  /**
   * Garante que todos os textos da cena sejam redesenhados assim que as webfonts terminarem de carregar,
   * evitando renderização temporária em fonte fallback até o primeiro hover.
   */
  private scheduleWebFontTextRefresh(): void {
    if (typeof document === 'undefined' || !('fonts' in document)) {
      return;
    }

    const refreshNode = (obj: Phaser.GameObjects.GameObject): void => {
      if (obj instanceof Phaser.GameObjects.Text) {
        obj.updateText();
        return;
      }
      if (obj instanceof Phaser.GameObjects.Container) {
        const list = obj.list;
        for (let i = 0; i < list.length; i++) {
          const child = list[i];
          if (child) {
            refreshNode(child);
          }
        }
      }
    };

    void document.fonts.ready.then(() => {
      if (!this.scene.isActive()) {
        return;
      }
      const children = this.children.list;
      for (let i = 0; i < children.length; i++) {
        const child = children[i];
        if (child) {
          refreshNode(child);
        }
      }
    });
  }

  private refreshStateFromStorage(): void {
    this.savedRecords = defaultStorageService.loadRecords();
    this.dnaBadgeText.setText(`DNA: ${this.savedRecords.totalDna ?? 0}`);
    const isStage1Cleared = Boolean(this.savedRecords.clearedStages?.includes('stage_1_1'));
    if (isStage1Cleared) {
      this.stage12StatusText.setText('[ CLIQUE P/ JOGAR ]');
      this.stage12StatusText.setColor('#73f7ff');
    }
    if (this.statBoxesContainer) {
      this.renderUpgradeCards();
    }
    this.refreshInfinitePanel();
  }

  /**
   * Menu Principal com Logo Z Survivors e botões de navegação.
   */
  private buildMainMenuView(): void {
    const cx = GAME_RESOLUTION.WIDTH / 2;

    // --- LOGO Z SURVIVORS ---
    const zLetterShadow = this.add
      .text(cx - 210, 108, 'Z', {
        fontFamily: RETRO_DISPLAY_FONT_FAMILY,
        fontSize: '124px',
        fontStyle: 'bold',
        color: '#470000',
      })
      .setOrigin(0.5, 0.5);

    const zLetter = this.add
      .text(cx - 216, 102, 'Z', {
        fontFamily: RETRO_DISPLAY_FONT_FAMILY,
        fontSize: '124px',
        fontStyle: 'bold',
        color: '#e63946',
        stroke: '#1f0004',
        strokeThickness: 6,
      })
      .setOrigin(0.5, 0.5);

    const survivorsText = this.add
      .text(cx + 62, 104, 'SURVIVORS', {
        fontFamily: RETRO_DISPLAY_FONT_FAMILY,
        fontSize: '78px',
        fontStyle: 'bold',
        color: '#f8f9fa',
        stroke: '#090d16',
        strokeThickness: 6,
        letterSpacing: 4,
      })
      .setOrigin(0.5, 0.5);

    const subTitle = this.add
      .text(cx, 174, '— HD-2D HORDE SURVIVAL —', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#e63946',
        stroke: '#070a12',
        strokeThickness: 3,
        letterSpacing: 4,
      })
      .setOrigin(0.5, 0.5);

    // Efeito sutil de sangue gotejando abaixo do Z
    const bloodDrip = this.add.graphics();
    bloodDrip.fillStyle(0xd90429, 0.95);
    bloodDrip.fillCircle(cx - 216, 162, 6);
    bloodDrip.fillCircle(cx - 210, 178, 4);
    bloodDrip.fillCircle(cx - 194, 158, 5);

    // --- BOTÕES PRINCIPAIS ---
    const btnPlay = this.createMenuButton(cx, 285, 'JOGAR', '#2ec4b6', () => {
      this.switchView('STAGES');
    });

    const btnUpgrades = this.createMenuButton(cx, 390, 'UPGRADES (DNA)', '#ffd166', () => {
      this.switchView('UPGRADES');
    });

    const btnCollection = this.createMenuButton(cx, 495, 'COLEÇÃO', '#72efdd', () => {
      this.switchView('COLLECTION');
    });

    const creditsHint = this.add
      .text(cx, 665, 'V1.1 • Z Survivors HD-2D Engine (1280×720)', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '16px',
        color: '#64748b',
        stroke: '#070a12',
        strokeThickness: 2,
      })
      .setOrigin(0.5, 0.5);

    this.mainContainer = this.add.container(0, 0, [
      zLetterShadow,
      zLetter,
      survivorsText,
      subTitle,
      bloodDrip,
      btnPlay,
      btnUpgrades,
      btnCollection,
      creditsHint,
    ]);
  }

  /**
   * Submenu de Fases (Estilo Mapa / Mundo 1-1 e 1-2 com linha de conexão).
   */
  private buildStagesSubmenuView(): void {
    const cx = GAME_RESOLUTION.WIDTH / 2;
    const cy = GAME_RESOLUTION.HEIGHT / 2;

    const btnTopBack = this.createHeaderBackButton(110, 42, () => {
      this.switchView('MAIN');
    });

    const title = this.add
      .text(cx, 78, 'SELEÇÃO DE FASES • MUNDO 1', {
        fontFamily: RETRO_DISPLAY_FONT_FAMILY,
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#73f7ff',
        stroke: '#070a12',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 0.5);

    // Linha de progressão conectando Fase 1-1 à Fase 1-2
    this.stageTitleText = title;
    const pathLine = this.add.graphics();
    const isStage1Cleared = Boolean(this.savedRecords.clearedStages?.includes('stage_1_1'));

    pathLine.lineStyle(6, isStage1Cleared ? 0x2ec4b6 : 0x334155, 1);
    pathLine.lineBetween(cx - 200, cy, cx + 200, cy);

    // --- NÓ DA FASE 1-1 (Desbloqueada) ---
    const node11Bg = this.add.graphics();
    node11Bg.fillStyle(0x132a2f, 1);
    node11Bg.fillCircle(cx - 200, cy, 74);
    node11Bg.lineStyle(4, 0x2ec4b6, 1);
    node11Bg.strokeCircle(cx - 200, cy, 74);

    const node11Text = this.add
      .text(cx - 200, cy - 14, '1-1', {
        fontFamily: RETRO_DISPLAY_FONT_FAMILY,
        fontSize: '32px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#070a12',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 0.5);

    const node11Sub = this.add
      .text(cx - 200, cy + 22, 'Catacumbas', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#2ec4b6',
        stroke: '#070a12',
        strokeThickness: 2,
      })
      .setOrigin(0.5, 0.5);

    const node11Status = this.add
      .text(cx - 200, cy + 105, isStage1Cleared ? '★ COMPLETADA ★' : '[ CLIQUE P/ JOGAR ]', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '17px',
        fontStyle: 'bold',
        color: isStage1Cleared ? '#ffd166' : '#73f7ff',
        stroke: '#070a12',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0.5);

    const hitZone11 = this.add
      .circle(cx - 200, cy, 80, 0x000000, 0)
      .setInteractive({ useHandCursor: true });

    hitZone11.on('pointerdown', () => {
      this.startStageMatch();
    });

    hitZone11.on('pointerover', () => {
      node11Bg.lineStyle(6, 0x73f7ff, 1);
      node11Bg.strokeCircle(cx - 200, cy, 74);
    });

    hitZone11.on('pointerout', () => {
      node11Bg.lineStyle(4, 0x2ec4b6, 1);
      node11Bg.strokeCircle(cx - 200, cy, 74);
    });

    // --- NÓ DA FASE 1-2 (Bloqueada até zerar 1-1) ---
    this.stage12NodeBg = this.add.graphics();
    this.stage12NodeBg.fillStyle(isStage1Cleared ? 0x1f293d : 0x0f141f, 1);
    this.stage12NodeBg.fillCircle(cx + 200, cy, 74);
    this.stage12NodeBg.lineStyle(4, isStage1Cleared ? 0x73f7ff : 0x334155, 1);
    this.stage12NodeBg.strokeCircle(cx + 200, cy, 74);

    const node12Text = this.add
      .text(cx + 200, cy - 14, '1-2', {
        fontFamily: RETRO_DISPLAY_FONT_FAMILY,
        fontSize: '32px',
        fontStyle: 'bold',
        color: isStage1Cleared ? '#ffffff' : '#64748b',
        stroke: '#070a12',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 0.5);

    const node12Sub = this.add
      .text(cx + 200, cy + 22, 'Pântano Maldito', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '16px',
        fontStyle: 'bold',
        color: isStage1Cleared ? '#73f7ff' : '#475569',
        stroke: '#070a12',
        strokeThickness: 2,
      })
      .setOrigin(0.5, 0.5);

    this.stage12StatusText = this.add
      .text(
        cx + 200,
        cy + 108,
        isStage1Cleared ? '[ CLIQUE P/ JOGAR ]' : '🔒 BLOQUEADA\n(Vença o Boss da 1-1)',
        {
          fontFamily: UI_FONT_FAMILY,
          fontSize: '16px',
          fontStyle: 'bold',
          color: isStage1Cleared ? '#73f7ff' : '#ef4444',
          align: 'center',
          stroke: '#070a12',
          strokeThickness: 3,
        },
      )
      .setOrigin(0.5, 0.5);

    const hitZone12 = this.add
      .circle(cx + 200, cy, 80, 0x000000, 0)
      .setInteractive({ useHandCursor: isStage1Cleared });

    hitZone12.on('pointerdown', () => {
      if (isStage1Cleared) {
        this.startStageMatch();
      }
    });

    // Botão Voltar ao Hub Principal
    const btnBack = this.createSecondaryButton(cx, 650, '← VOLTAR AO HUB', () => {
      this.switchView('MAIN');
    });

    // Painel da CAMPANHA (mapa de fases)
    this.campaignPanel = this.add.container(0, 0, [
      pathLine,
      node11Bg,
      node11Text,
      node11Sub,
      node11Status,
      hitZone11,
      this.stage12NodeBg,
      node12Text,
      node12Sub,
      this.stage12StatusText,
      hitZone12,
    ]);

    // Botões de alternância CAMPANHA / INFINITO no topo da tela
    this.stageTabCampaign = this.createStageTabButton(cx - 112, 42, 'CAMPANHA', () => {
      this.setStageTab('CAMPAIGN');
    });
    this.stageTabInfinite = this.createStageTabButton(cx + 112, 42, '∞ INFINITO', () => {
      this.setStageTab('INFINITE');
    });

    // Painel do MODO INFINITO (criado após os botões de aba para evitar referências antigas)
    this.buildInfinitePanel();

    this.stagesContainer = this.add.container(0, 0, [
      btnTopBack,
      this.stageTabCampaign.container,
      this.stageTabInfinite.container,
      title,
      this.campaignPanel,
      ...(this.infinitePanel ? [this.infinitePanel] : []),
      btnBack,
    ]);
    this.setStageTab('CAMPAIGN');
  }

  /**
   * Painel do Modo Infinito: libera ao completar a Fase 1-1 e exibe recordes do modo.
   */
  private buildInfinitePanel(): void {
    const cx = GAME_RESOLUTION.WIDTH / 2;
    const cy = GAME_RESOLUTION.HEIGHT / 2;

    this.infiniteNodeBg = this.add.graphics();

    const nodeSymbol = this.add
      .text(cx, cy - 30, '∞', {
        fontFamily: RETRO_DISPLAY_FONT_FAMILY,
        fontSize: '64px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#070a12',
        strokeThickness: 5,
      })
      .setOrigin(0.5, 0.5);

    const nodeSub = this.add
      .text(cx, cy + 22, 'Catacumbas', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#d946ef',
        stroke: '#070a12',
        strokeThickness: 2,
      })
      .setOrigin(0.5, 0.5);

    const description = this.add
      .text(
        cx,
        cy + 112,
        'Sobreviva o máximo possível: a dificuldade aumenta com o tempo,\nmultiplicando XP, DNA, vida dos inimigos e a frequência de elites e chefes.',
        {
          fontFamily: UI_FONT_FAMILY,
          fontSize: '16px',
          color: '#94a3b8',
          align: 'center',
          lineSpacing: 6,
          stroke: '#070a12',
          strokeThickness: 2,
        },
      )
      .setOrigin(0.5, 0.5);

    this.infiniteRecordsText = this.add
      .text(cx, cy + 176, '', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#ffd166',
        align: 'center',
        stroke: '#070a12',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0.5);

    this.infiniteStatusText = this.add
      .text(cx, cy - 118, '', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#73f7ff',
        align: 'center',
        stroke: '#070a12',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0.5);

    const hitZone = this.add
      .circle(cx, cy - 10, 84, 0x000000, 0)
      .setInteractive({ useHandCursor: true });

    hitZone.on('pointerdown', () => {
      if (this.isInfiniteUnlocked()) {
        this.startStageMatch('INFINITE');
      }
    });
    hitZone.on('pointerover', () => {
      this.infiniteHover = true;
      this.drawInfiniteNode();
    });
    hitZone.on('pointerout', () => {
      this.infiniteHover = false;
      this.drawInfiniteNode();
    });

    this.infinitePanel = this.add.container(0, 0, [
      this.infiniteNodeBg,
      nodeSymbol,
      nodeSub,
      description,
      this.infiniteRecordsText,
      this.infiniteStatusText,
      hitZone,
    ]);
    this.refreshInfinitePanel();
  }

  private isInfiniteUnlocked(): boolean {
    return isInfiniteModeUnlocked(this.savedRecords?.clearedStages);
  }

  private drawInfiniteNode(): void {
    const cx = GAME_RESOLUTION.WIDTH / 2;
    const cy = GAME_RESOLUTION.HEIGHT / 2;
    const unlocked = this.isInfiniteUnlocked();
    const g = this.infiniteNodeBg;
    g.clear();
    g.fillStyle(unlocked ? 0x2a1633 : 0x0f141f, 1);
    g.fillCircle(cx, cy - 10, 74);
    g.lineStyle(this.infiniteHover && unlocked ? 6 : 4, unlocked ? 0xd946ef : 0x334155, 1);
    g.strokeCircle(cx, cy - 10, 74);
  }

  /**
   * Atualiza bloqueio/recordes do Modo Infinito a partir do armazenamento.
   */
  private refreshInfinitePanel(): void {
    if (!this.infinitePanel) {
      return;
    }
    const unlocked = this.isInfiniteUnlocked();
    this.drawInfiniteNode();

    if (unlocked) {
      this.infiniteStatusText.setText('[ CLIQUE P/ JOGAR ]');
      this.infiniteStatusText.setColor('#73f7ff');
      const bestSec = Math.floor(this.savedRecords.infiniteBestTimeSec ?? 0);
      const mm = Math.floor(bestSec / 60)
        .toString()
        .padStart(2, '0');
      const ss = (bestSec % 60).toString().padStart(2, '0');
      this.infiniteRecordsText.setText(
        `Melhor Tempo: ${mm}:${ss}   •   Abates: ${this.savedRecords.infiniteBestKills ?? 0}   •   Dificuldade Máx: ×${(this.savedRecords.infiniteBestDifficulty ?? 1).toFixed(2)}`,
      );
    } else {
      this.infiniteStatusText.setText('🔒 BLOQUEADO\n(Vença o Boss da Fase 1-1 na Campanha)');
      this.infiniteStatusText.setColor('#ef4444');
      this.infiniteRecordsText.setText('');
    }
    this.refreshStageTabs();
  }

  private setStageTab(tab: 'CAMPAIGN' | 'INFINITE'): void {
    this.stageTab = tab;
    this.campaignPanel.setVisible(tab === 'CAMPAIGN');
    this.infinitePanel?.setVisible(tab === 'INFINITE');
    this.stageTitleText.setText(
      tab === 'CAMPAIGN' ? 'SELEÇÃO DE FASES • MUNDO 1' : 'MODO INFINITO • MUNDO 1',
    );
    this.stageTitleText.setColor(tab === 'CAMPAIGN' ? '#73f7ff' : '#f0abfc');
    this.refreshStageTabs();
  }

  private refreshStageTabs(): void {
    if (!this.stageTabCampaign || !this.stageTabInfinite) {
      return;
    }
    this.stageTabCampaign.setState(this.stageTab === 'CAMPAIGN', false);
    this.stageTabInfinite.setState(this.stageTab === 'INFINITE', !this.isInfiniteUnlocked());
  }

  private createStageTabButton(
    x: number,
    y: number,
    label: string,
    onClick: () => void,
  ): StageTabButton {
    const w = 210;
    const h = 40;
    let active = false;
    let locked = false;
    let hover = false;

    const bg = this.add.graphics();
    const txt = this.add
      .text(0, 0, label, {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#cbd5e1',
        stroke: '#070a12',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0.5);
    const hit = this.add
      .rectangle(0, 0, w, h, 0x000000, 0)
      .setInteractive({ useHandCursor: true });

    const redraw = (): void => {
      bg.clear();
      bg.fillStyle(active ? 0x1f2d47 : hover ? 0x182235 : 0x111726, 0.97);
      bg.fillRoundedRect(-w / 2, -h / 2, w, h, 6);
      bg.lineStyle(active ? 3 : 1.5, active ? 0x73f7ff : hover ? 0xffd166 : 0x475569, 1);
      bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 6);
      txt.setText(locked ? `🔒 ${label}` : label);
      txt.setColor(active ? '#ffffff' : locked ? '#64748b' : hover ? '#ffd166' : '#cbd5e1');
    };

    hit.on('pointerover', () => {
      hover = true;
      redraw();
    });
    hit.on('pointerout', () => {
      hover = false;
      redraw();
    });
    hit.on('pointerdown', onClick);
    redraw();

    return {
      container: this.add.container(x, y, [bg, txt, hit]),
      setState: (isActive: boolean, isLocked: boolean): void => {
        active = isActive;
        locked = isLocked;
        redraw();
      },
    };
  }

  /**
   * Submenu de Upgrades: Loja funcional de compras dos 13 atributos permanentes utilizando DNA.
   */
  private buildUpgradesSubmenuView(): void {
    const cx = GAME_RESOLUTION.WIDTH / 2;

    // Botão de retorno no topo à esquerda (sempre visível no cabeçalho)
    const btnTopBack = this.createHeaderBackButton(110, 36, () => {
      this.switchView('MAIN');
    });

    const title = this.add
      .text(cx, 30, 'LABORATÓRIO DE DNA • UPGRADES PERMANENTES', {
        fontFamily: RETRO_DISPLAY_FONT_FAMILY,
        fontSize: '21px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: '#070a12',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 0.5);

    const sub = this.add
      .text(
        cx,
        54,
        'Evolua seus atributos permanentes e expanda a capacidade do seu inventário (3 → 5 espaços) com DNA',
        {
          fontFamily: UI_FONT_FAMILY,
          fontSize: '14px',
          color: '#cbd5e1',
          stroke: '#070a12',
          strokeThickness: 2,
        },
      )
      .setOrigin(0.5, 0.5);

    this.statBoxesContainer = this.add.container(0, 0);
    this.renderUpgradeCards();

    // Botão de retorno no rodapé (posicionado com segurança abaixo dos cards)
    const btnBack = this.createSecondaryButton(cx, 592, '← VOLTAR AO HUB', () => {
      this.switchView('MAIN');
    });

    this.upgradesContainer = this.add.container(0, 0, [
      title,
      sub,
      btnTopBack,
      this.statBoxesContainer,
      btnBack,
    ]);
  }

  /**
   * Renderiza / atualiza imediatamente os 18 cards de upgrades permanentes da Loja de DNA.
   * Layout em 5 colunas compacto e elegante para que nenhum elemento vaze fora da viewport
   * e o botão de retorno permaneça sempre acessível.
   */
  private renderUpgradeCards(): void {
    if (!this.statBoxesContainer) {
      return;
    }

    this.statBoxesContainer.removeAll(true);

    const currentDna = this.savedRecords.totalDna ?? 0;
    const levels = this.savedRecords.permanentUpgrades ?? {};

    const cols = 5;
    const boxW = 240;
    const boxH = 114;
    const gapX = 8;
    const gapY = 8;
    const startY = 72;
    const totalCount = PERMANENT_UPGRADES_LIST.length;

    for (let i = 0; i < totalCount; i++) {
      const cfg = PERMANENT_UPGRADES_LIST[i]!;
      const col = i % cols;
      const row = Math.floor(i / cols);

      // Centraliza cada linha (inclusive a última linha parcial com o 13º atributo)
      const itemsInThisRow = Math.min(cols, totalCount - row * cols);
      const rowTotalW = itemsInThisRow * boxW + (itemsInThisRow - 1) * gapX;
      const rowStartX = Math.floor((GAME_RESOLUTION.WIDTH - rowTotalW) / 2);

      const bx = rowStartX + col * (boxW + gapX);
      const by = startY + row * (boxH + gapY);

      const currentLevel = levels[cfg.id] ?? 0;
      const isMax = currentLevel >= cfg.maxLevel;
      const nextCost = getPermanentUpgradeNextCost(cfg.id, currentLevel);
      const canAfford = !isMax && nextCost !== null && currentDna >= nextCost;
      const effectSummary = formatPermanentUpgradeEffectSummary(cfg.id, currentLevel);

      const boxBg = this.add.graphics();
      boxBg.fillStyle(0x101726, 0.96);
      boxBg.fillRoundedRect(bx, by, boxW, boxH, 6);
      const borderColor = isMax ? 0x2ec4b6 : canAfford ? 0x64748b : 0x263147;
      boxBg.lineStyle(2, borderColor, 0.95);
      boxBg.strokeRoundedRect(bx, by, boxW, boxH, 6);

      // Linha 1: Ícone gráfico pixel-art + Nome à esquerda e Nível atual/máximo à direita
      const hasTex = Boolean(cfg.iconTextureKey && this.textures.exists(cfg.iconTextureKey));
      if (hasTex && cfg.iconTextureKey) {
        const iconImg = this.add
          .image(bx + 18, by + 14, cfg.iconTextureKey)
          .setDisplaySize(16, 16)
          .setOrigin(0.5, 0.5);
        this.statBoxesContainer.add(iconImg);
      }

      const titleTxt = this.add.text(
        hasTex ? bx + 30 : bx + 10,
        by + 6,
        hasTex ? cfg.name : `${cfg.icon} ${cfg.name}`,
        {
          fontFamily: UI_FONT_FAMILY,
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#f8fafc',
          stroke: '#070a12',
          strokeThickness: 2,
        },
      );

      const levelTxt = this.add
        .text(bx + boxW - 10, by + 7, `Nv.${currentLevel}/${cfg.maxLevel}`, {
          fontFamily: UI_FONT_FAMILY,
          fontSize: '12px',
          fontStyle: 'bold',
          color: isMax ? '#2ec4b6' : '#ffd166',
          stroke: '#070a12',
          strokeThickness: 2,
        })
        .setOrigin(1, 0);

      // Barra visual de progresso do atributo
      const barX = bx + 10;
      const barY = by + 26;
      const barW = boxW - 20;
      const barH = 4;
      boxBg.fillStyle(0x1e293b, 1);
      boxBg.fillRoundedRect(barX, barY, barW, barH, 2);
      const ratio = cfg.maxLevel > 0 ? Math.min(1, currentLevel / cfg.maxLevel) : 0;
      if (ratio > 0) {
        boxBg.fillStyle(isMax ? 0x2ec4b6 : 0xffd166, 1);
        boxBg.fillRoundedRect(barX, barY, Math.max(4, Math.round(barW * ratio)), barH, 2);
      }

      // Linha 2: Descrição com quebra automática contida na largura do card
      const descTxt = this.add.text(bx + 10, by + 34, cfg.description, {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '11px',
        color: '#cbd5e1',
        wordWrap: { width: boxW - 20, useAdvancedWrap: true },
        lineSpacing: 0,
      });

      // Linha 3: Resumo do efeito atual e ganho por nível
      const effectTxt = this.add.text(bx + 10, by + 65, `Efeito: ${effectSummary}`, {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#73f7ff',
        stroke: '#070a12',
        strokeThickness: 2,
      });

      // Linha 4: Custo em DNA à esquerda + Botão de compra à direita
      const costLabel = isMax ? 'NÍVEL MÁXIMO' : `Custo: ${nextCost ?? 0} DNA`;
      const costColor = isMax ? '#2ec4b6' : canAfford ? '#ffd166' : '#ef4444';
      const costTxt = this.add.text(bx + 10, by + 87, costLabel, {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '12px',
        fontStyle: 'bold',
        color: costColor,
        stroke: '#070a12',
        strokeThickness: 2,
      });

      const btnW = 82;
      const btnH = 22;
      const btnX = bx + boxW - btnW - 8;
      const btnY = by + 84;

      const btnBg = this.add.graphics();
      const btnFill = isMax ? 0x0d282a : canAfford ? 0x1e293b : 0x241217;
      const btnStroke = isMax ? 0x2ec4b6 : canAfford ? 0xffd166 : 0xef4444;
      btnBg.fillStyle(btnFill, 1);
      btnBg.fillRoundedRect(btnX, btnY, btnW, btnH, 4);
      btnBg.lineStyle(1.5, btnStroke, 0.95);
      btnBg.strokeRoundedRect(btnX, btnY, btnW, btnH, 4);

      const btnLabel = isMax ? 'MÁXIMO' : canAfford ? 'COMPRAR' : 'SEM DNA';
      const btnTextColor = isMax ? '#2ec4b6' : canAfford ? '#ffd166' : '#ef4444';
      const btnTxt = this.add
        .text(btnX + btnW / 2, btnY + btnH / 2, btnLabel, {
          fontFamily: UI_FONT_FAMILY,
          fontSize: '12px',
          fontStyle: 'bold',
          color: btnTextColor,
          stroke: '#070a12',
          strokeThickness: 2,
        })
        .setOrigin(0.5, 0.5);

      this.statBoxesContainer.add([
        boxBg,
        titleTxt,
        levelTxt,
        descTxt,
        effectTxt,
        costTxt,
        btnBg,
        btnTxt,
      ]);

      if (canAfford) {
        const hitZone = this.add
          .rectangle(btnX + btnW / 2, btnY + btnH / 2, btnW, btnH, 0x000000, 0)
          .setInteractive({ useHandCursor: true });

        hitZone.on('pointerover', () => {
          btnBg.clear();
          btnBg.fillStyle(0x334155, 1);
          btnBg.fillRoundedRect(btnX, btnY, btnW, btnH, 4);
          btnBg.lineStyle(2, 0x73f7ff, 1);
          btnBg.strokeRoundedRect(btnX, btnY, btnW, btnH, 4);
          btnTxt.setColor('#ffffff');
        });

        hitZone.on('pointerout', () => {
          btnBg.clear();
          btnBg.fillStyle(btnFill, 1);
          btnBg.fillRoundedRect(btnX, btnY, btnW, btnH, 4);
          btnBg.lineStyle(1.5, btnStroke, 0.95);
          btnBg.strokeRoundedRect(btnX, btnY, btnW, btnH, 4);
          btnTxt.setColor(btnTextColor);
        });

        hitZone.on('pointerdown', () => {
          this.handlePurchaseUpgrade(cfg.id);
        });

        this.statBoxesContainer.add(hitZone);
      }
    }
  }

  /**
   * Processa a compra de 1 nível de atributo permanente com proteção contra cliques rápidos duplicados.
   */
  private handlePurchaseUpgrade(upgradeId: PermanentUpgradeId): void {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (this.isPurchasingUpgrade || now - this.lastPurchaseTimestampMs < 90) {
      return;
    }

    this.isPurchasingUpgrade = true;
    this.lastPurchaseTimestampMs = now;
    try {
      const result = defaultStorageService.purchasePermanentUpgrade(upgradeId);
      if (result.success) {
        this.savedRecords = result.records;
        this.dnaBadgeText.setText(`DNA: ${this.savedRecords.totalDna ?? 0}`);
        this.renderUpgradeCards();
      }
    } finally {
      this.isPurchasingUpgrade = false;
    }
  }

  /**
   * Submenu de Coleção: Exibe galeria com monstros, armas e relíquias.
   */
  private buildCollectionSubmenuView(): void {
    const cx = GAME_RESOLUTION.WIDTH / 2;

    const btnTopBack = this.createHeaderBackButton(110, 42, () => {
      this.switchView('MAIN');
    });

    const title = this.add
      .text(cx, 64, 'COLEÇÃO & BESTIÁRIO', {
        fontFamily: RETRO_DISPLAY_FONT_FAMILY,
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#72efdd',
        stroke: '#070a12',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 0.5);

    const sub = this.add
      .text(cx, 98, 'Registros de criaturas e chefes enfrentados nas partidas', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '16px',
        color: '#94a3b8',
        stroke: '#070a12',
        strokeThickness: 2,
      })
      .setOrigin(0.5, 0.5);

    const entries = [
      { name: 'Zumbi Pútrido', type: 'Inimigo Comum', desc: 'Horda básica em decomposição.' },
      { name: 'Zumbi Balofo', type: 'Inimigo Tanque', desc: 'Massa colossal obesa e resistente.' },
      { name: 'Fantasma Rastejante', type: 'Espectro Veloz', desc: 'Espírito translúcido assustador.' },
      { name: 'Zumbi Armadurado', type: 'Elite com Armadura', desc: 'Guerreiro de aço que dropa Recompensas.' },
      { name: 'Guardião Colosso', type: 'Mini-Boss (05:00)', desc: 'Colosso que fecha arena com tanques.' },
      { name: 'Senhor do Abismo', type: 'Chefe da Fase (10:00)', desc: 'Soberano das trevas em duelo mortal.' },
    ];

    const collectionCards = this.add.container(0, 0);
    const boxW = 360;
    const boxH = 116;
    const gapX = 32;
    const gapY = 24;
    const startX = cx - boxW - gapX / 2;
    const startY = 148;

    for (let i = 0; i < entries.length; i++) {
      const item = entries[i]!;
      const col = i % 2;
      const row = Math.floor(i / 2);
      const bx = startX + col * (boxW + gapX);
      const by = startY + row * (boxH + gapY);

      const boxBg = this.add.graphics();
      boxBg.fillStyle(0x0e1726, 0.96);
      boxBg.fillRoundedRect(bx, by, boxW, boxH, 6);
      boxBg.lineStyle(2, 0x1e293b, 1);
      boxBg.strokeRoundedRect(bx, by, boxW, boxH, 6);

      const nameTxt = this.add.text(bx + 18, by + 16, item.name, {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#38bdf8',
        stroke: '#070a12',
        strokeThickness: 3,
      });

      const typeTxt = this.add.text(bx + 18, by + 46, item.type, {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#facc15',
      });

      const descTxt = this.add.text(bx + 18, by + 74, item.desc, {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '14px',
        color: '#cbd5e1',
        wordWrap: { width: boxW - 36 },
      });

      collectionCards.add([boxBg, nameTxt, typeTxt, descTxt]);
    }

    const btnBack = this.createSecondaryButton(cx, 610, '← VOLTAR AO HUB', () => {
      this.switchView('MAIN');
    });

    this.collectionContainer = this.add.container(0, 0, [
      btnTopBack,
      title,
      sub,
      collectionCards,
      btnBack,
    ]);
  }

  private switchView(view: HubView): void {
    this.currentView = view;
    if (
      this.currentView === 'MAIN' ||
      this.currentView === 'UPGRADES' ||
      this.currentView === 'STAGES'
    ) {
      this.refreshStateFromStorage();
    }
    this.mainContainer.setVisible(view === 'MAIN');
    this.stagesContainer.setVisible(view === 'STAGES');
    this.upgradesContainer.setVisible(view === 'UPGRADES');
    this.collectionContainer.setVisible(view === 'COLLECTION');
  }

  private startStageMatch(mode: GameMode = 'CAMPAIGN'): void {
    const threeCanvas = document.getElementById('three-world-canvas') as HTMLCanvasElement | null;
    if (threeCanvas) {
      threeCanvas.style.display = 'block';
    }
    this.scene.start(SCENE_KEYS.GAME, { mode });
    this.scene.launch(SCENE_KEYS.UI);
  }

  private createMenuButton(
    x: number,
    y: number,
    label: string,
    accentHex: string,
    onClick: () => void,
  ): Phaser.GameObjects.Container {
    const w = 380;
    const h = 74;
    const accent = Phaser.Display.Color.HexStringToColor(accentHex).color;

    const bg = this.add.graphics();
    bg.fillStyle(0x111726, 0.95);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 8);
    bg.lineStyle(2.5, accent, 0.9);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 8);

    const txt = this.add
      .text(0, 0, label, {
        fontFamily: RETRO_DISPLAY_FONT_FAMILY,
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#070a12',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 0.5);

    const hit = this.add
      .rectangle(0, 0, w, h, 0x000000, 0)
      .setInteractive({ useHandCursor: true });

    hit.on('pointerover', () => {
      bg.clear();
      bg.fillStyle(0x1d273d, 1);
      bg.fillRoundedRect(-w / 2, -h / 2, w, h, 8);
      bg.lineStyle(3, accent, 1);
      bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 8);
      txt.setColor(accentHex);
    });

    hit.on('pointerout', () => {
      bg.clear();
      bg.fillStyle(0x111726, 0.95);
      bg.fillRoundedRect(-w / 2, -h / 2, w, h, 8);
      bg.lineStyle(2.5, accent, 0.9);
      bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 8);
      txt.setColor('#ffffff');
    });

    hit.on('pointerdown', onClick);

    return this.add.container(x, y, [bg, txt, hit]);
  }

  private createSecondaryButton(
    x: number,
    y: number,
    label: string,
    onClick: () => void,
  ): Phaser.GameObjects.Container {
    const w = 260;
    const h = 46;

    const bg = this.add.graphics();
    bg.fillStyle(0x111726, 0.96);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 6);
    bg.lineStyle(2, 0x475569, 0.95);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 6);

    const txt = this.add
      .text(0, 0, label, {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#cbd5e1',
        stroke: '#070a12',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0.5);

    const hit = this.add
      .rectangle(0, 0, w, h, 0x000000, 0)
      .setInteractive({ useHandCursor: true });

    hit.on('pointerover', () => {
      txt.setColor('#ffd166');
    });

    hit.on('pointerout', () => {
      txt.setColor('#cbd5e1');
    });

    hit.on('pointerdown', onClick);

    return this.add.container(x, y, [bg, txt, hit]);
  }

  /**
   * Botão de retorno rápido ancorado no cabeçalho superior esquerdo.
   * Fica sempre acessível e visível na viewport em qualquer resolução de tela.
   */
  private createHeaderBackButton(
    x: number,
    y: number,
    onClick: () => void,
  ): Phaser.GameObjects.Container {
    const w = 150;
    const h = 38;

    const bg = this.add.graphics();
    bg.fillStyle(0x111726, 0.96);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 6);
    bg.lineStyle(1.5, 0x475569, 0.95);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 6);

    const txt = this.add
      .text(0, 0, '← VOLTAR', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#cbd5e1',
        stroke: '#070a12',
        strokeThickness: 2,
      })
      .setOrigin(0.5, 0.5);

    const hit = this.add
      .rectangle(0, 0, w, h, 0x000000, 0)
      .setInteractive({ useHandCursor: true });

    hit.on('pointerover', () => {
      bg.clear();
      bg.fillStyle(0x1e293b, 1);
      bg.fillRoundedRect(-w / 2, -h / 2, w, h, 6);
      bg.lineStyle(2, 0xffd166, 1);
      bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 6);
      txt.setColor('#ffd166');
    });

    hit.on('pointerout', () => {
      bg.clear();
      bg.fillStyle(0x111726, 0.96);
      bg.fillRoundedRect(-w / 2, -h / 2, w, h, 6);
      bg.lineStyle(1.5, 0x475569, 0.95);
      bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 6);
      txt.setColor('#cbd5e1');
    });

    hit.on('pointerdown', onClick);

    return this.add.container(x, y, [bg, txt, hit]);
  }
}
