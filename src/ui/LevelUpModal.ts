import Phaser from 'phaser';
import {
  GAME_RESOLUTION,
  RETRO_DISPLAY_FONT_FAMILY,
  TEXTURE_KEYS,
  UI_FONT_FAMILY,
} from '../core/Constants';
import type { LevelUpPromptPayload } from '../core/EventBus';
import type { UpgradeChoiceOffer, UpgradeId } from '../core/Types';

interface CardElements {
  readonly container: Phaser.GameObjects.Container;
  readonly bg: Phaser.GameObjects.Graphics;
  readonly iconFrame: Phaser.GameObjects.Graphics;
  readonly iconImage: Phaser.GameObjects.Image;
  readonly keyHintText: Phaser.GameObjects.Text;
  readonly titleText: Phaser.GameObjects.Text;
  readonly rankText: Phaser.GameObjects.Text;
  readonly descText: Phaser.GameObjects.Text;
  readonly hitZone: Phaser.GameObjects.Rectangle;
  readonly banishBg: Phaser.GameObjects.Graphics;
  readonly banishText: Phaser.GameObjects.Text;
  readonly banishZone: Phaser.GameObjects.Rectangle;
}

export interface LevelUpModalActions {
  readonly onReroll: () => void;
  readonly onSkip: () => void;
  readonly onBanish: (upgradeId: UpgradeId) => void;
}

interface ActionButton {
  readonly bg: Phaser.GameObjects.Graphics;
  readonly text: Phaser.GameObjects.Text;
  readonly zone: Phaser.GameObjects.Rectangle;
}

/**
 * Componente visual do Modal de Seleção de Melhorias (Level Up) na UIScene (1280x720).
 * Exibe o ícone gráfico de cada item, etiqueta de categoria ([ARMA] / [PASSIVO]) e suporta
 * seleção por clique ou pelas teclas numéricas [1], [2], [3].
 */
export class LevelUpModal {
  private readonly scene: Phaser.Scene;
  private readonly root: Phaser.GameObjects.Container;
  private readonly headerText: Phaser.GameObjects.Text;
  private readonly cards: CardElements[] = [];
  private currentOffers: readonly UpgradeChoiceOffer[] = [];
  private readonly onSelectCallback: (upgradeId: UpgradeId) => void;
  private readonly actions: LevelUpModalActions;
  private readonly rerollButton: ActionButton;
  private readonly skipButton: ActionButton;
  private rerollsLeft = 0;
  private skipsLeft = 0;
  private banishesLeft = 0;
  private actionsLocked = false;

  public constructor(
    scene: Phaser.Scene,
    onSelect: (upgradeId: UpgradeId) => void,
    actions: LevelUpModalActions,
  ) {
    this.scene = scene;
    this.onSelectCallback = onSelect;
    this.actions = actions;

    const cx = GAME_RESOLUTION.WIDTH / 2;
    const cy = GAME_RESOLUTION.HEIGHT / 2;

    const backdrop = scene.add.graphics();
    backdrop.fillStyle(0x060911, 0.84);
    backdrop.fillRect(-2000, -2000, 6000, 6000);

    const frame = scene.add.graphics();
    frame.fillStyle(0x111726, 0.96);
    frame.fillRoundedRect(cx - 390, cy - 230, 780, 460, 10);
    frame.lineStyle(3, 0xffd166, 1);
    frame.strokeRoundedRect(cx - 390, cy - 230, 780, 460, 10);

    this.headerText = scene.add
      .text(cx, cy - 188, 'NÍVEL ALCANÇADO! ESCOLHA UMA MELHORIA', {
        fontFamily: RETRO_DISPLAY_FONT_FAMILY,
        fontSize: '21px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: '#070a12',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 0.5);

    const footerHint = scene.add
      .text(
        cx,
        cy + 212,
        'Clique para escolher ou [1][2][3]  |  [Shift+1/2/3] Banir  |  [R] Re-rolar  |  [X] Pular',
        {
          fontFamily: UI_FONT_FAMILY,
          fontSize: '14px',
          color: '#94a3b8',
          stroke: '#070a12',
          strokeThickness: 2,
        },
      )
      .setOrigin(0.5, 0.5);

    this.root = scene.add.container(0, 0, [backdrop, frame, this.headerText, footerHint]);

    for (let i = 0; i < 3; i++) {
      const cardY = cy - 110 + i * 106;
      const card = this.createCardSlot(i, cx, cardY);
      this.cards.push(card);
      this.root.add(card.container);
    }

    this.rerollButton = this.createActionButton(cx - 140, cy + 180, 'RE-ROLAR', () => {
      this.triggerReroll();
    });
    this.skipButton = this.createActionButton(cx + 140, cy + 180, 'PULAR', () => {
      this.triggerSkip();
    });
    this.root.add([
      this.rerollButton.bg,
      this.rerollButton.text,
      this.rerollButton.zone,
      this.skipButton.bg,
      this.skipButton.text,
      this.skipButton.zone,
    ]);

    this.setupKeyboardShortcuts();
    this.root.setVisible(false);
  }

  public show(payload: LevelUpPromptPayload): void {
    const offsetX = Math.floor((this.scene.scale.width - GAME_RESOLUTION.WIDTH) / 2);
    const offsetY = Math.floor((this.scene.scale.height - GAME_RESOLUTION.HEIGHT) / 2);
    this.root.setPosition(offsetX, offsetY);

    this.currentOffers = payload.choices;
    this.rerollsLeft = payload.rerollsLeft ?? 0;
    this.skipsLeft = payload.skipsLeft ?? 0;
    this.banishesLeft = payload.banishesLeft ?? 0;
    this.actionsLocked = payload.actionsLocked ?? false;
    if (payload.isFreeReward) {
      this.headerText.setText(
        `SAQUINHO DE RECOMPENSA! MELHORIA BÔNUS (NÍVEL ${payload.newLevel})`,
      );
      this.headerText.setColor('#00f5d4');
    } else {
      this.headerText.setText(`NÍVEL ${payload.newLevel} ALCANÇADO! ESCOLHA UMA MELHORIA`);
      this.headerText.setColor('#ffd166');
    }

    for (let i = 0; i < this.cards.length; i++) {
      const card = this.cards[i];
      const offer = payload.choices[i];
      if (!card) continue;

      if (!offer) {
        card.container.setVisible(false);
        continue;
      }

      card.container.setVisible(true);
      this.drawCardBackground(card.bg, offer.config.accentColorHex, false);

      const accentInt = Phaser.Display.Color.HexStringToColor(offer.config.accentColorHex).color;
      card.iconFrame.clear();
      card.iconFrame.fillStyle(0x0c121e, 0.96);
      card.iconFrame.fillRoundedRect(-284, -24, 48, 48, 6);
      card.iconFrame.lineStyle(2, accentInt, 0.95);
      card.iconFrame.strokeRoundedRect(-284, -24, 48, 48, 6);

      if (this.scene.textures.exists(offer.config.iconTextureKey)) {
        card.iconImage.setTexture(offer.config.iconTextureKey);
      }
      card.iconImage.setDisplaySize(32, 32);

      const kindTag =
        offer.config.kind === 'weapon'
          ? '[ARMA]'
          : offer.config.kind === 'passive'
            ? '[PASSIVO]'
            : '[BÔNUS]';

      card.keyHintText.setText(`[${i + 1}]`);
      card.titleText.setText(`${kindTag} ${offer.config.name}`);
      card.titleText.setColor(offer.config.accentColorHex);
      card.rankText.setText(
        offer.config.kind === 'fallback'
          ? 'Instantâneo'
          : offer.currentRank === 0
            ? `NOVO! (Nv. 1/${offer.config.maxRank})`
            : `Nv. ${offer.currentRank} -> ${offer.nextRank}/${offer.config.maxRank}`,
      );
      card.descText.setText(offer.config.description);

      const canBanish = this.canBanishOffer(offer);
      card.banishBg.setVisible(true);
      this.drawBanishButton(card.banishBg, canBanish, false);
      card.banishText.setText(canBanish ? 'BANIR' : 'BANIR —');
      card.banishText.setAlpha(canBanish ? 1 : 0.4);
      card.banishZone.setVisible(true);
      if (canBanish) {
        card.banishZone.setInteractive({ useHandCursor: true });
      } else {
        card.banishZone.disableInteractive();
      }
      card.banishBg.setVisible(offer.config.kind !== 'fallback');
      card.banishText.setVisible(offer.config.kind !== 'fallback');
      card.banishZone.setVisible(offer.config.kind !== 'fallback');
    }

    this.refreshActionButtons();
    this.root.setVisible(true);
  }

  public hide(): void {
    this.root.setVisible(false);
    this.currentOffers = [];
  }

  public isVisible(): boolean {
    return this.root.visible;
  }

  private createCardSlot(index: number, cx: number, cy: number): CardElements {
    const width = 710;
    const height = 90;

    const bg = this.scene.add.graphics();
    this.drawCardBackground(bg, '#4deeea', false);

    const keyHintText = this.scene.add
      .text(-width / 2 + 16, 0, `[${index + 1}]`, {
        fontFamily: RETRO_DISPLAY_FONT_FAMILY,
        fontSize: '19px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: '#070a12',
        strokeThickness: 3,
      })
      .setOrigin(0, 0.5);

    const iconFrame = this.scene.add.graphics();
    const iconImage = this.scene.add
      .image(-260, 0, TEXTURE_KEYS.ICON_WEAPON_PISTOL)
      .setDisplaySize(32, 32)
      .setOrigin(0.5, 0.5);

    const titleText = this.scene.add
      .text(-224, -18, 'Melhoria', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '19px',
        fontStyle: 'bold',
        color: '#73f7ff',
        stroke: '#070a12',
        strokeThickness: 3,
      })
      .setOrigin(0, 0.5);

    const rankText = this.scene.add
      .text(width / 2 - 20, -18, 'Nv. 0 -> 1', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#cbd5e1',
        stroke: '#070a12',
        strokeThickness: 2,
      })
      .setOrigin(1, 0.5);

    const descText = this.scene.add
      .text(-224, 16, 'Descrição da melhoria', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '15px',
        color: '#e2e8f0',
        wordWrap: { width: width - 270, useAdvancedWrap: true },
      })
      .setOrigin(0, 0.5);

    // Botão BANIR (canto inferior direito do cartão)
    const banishBg = this.scene.add.graphics();
    this.drawBanishButton(banishBg, true, false);
    const banishText = this.scene.add
      .text(width / 2 - 56, 22, 'BANIR', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ff8a8a',
        stroke: '#070a12',
        strokeThickness: 2,
      })
      .setOrigin(0.5, 0.5);
    const banishZone = this.scene.add
      .rectangle(width / 2 - 56, 22, 84, 24, 0x000000, 0)
      .setInteractive({ useHandCursor: true });
    banishZone.on('pointerover', () => {
      if (this.canBanishOffer(this.currentOffers[index])) {
        this.drawBanishButton(banishBg, true, true);
      }
    });
    banishZone.on('pointerout', () => {
      this.drawBanishButton(banishBg, this.canBanishOffer(this.currentOffers[index]), false);
    });
    banishZone.on('pointerdown', () => {
      this.banishIndex(index);
    });

    const hitZone = this.scene.add
      .rectangle(0, 0, width, height, 0x000000, 0)
      .setInteractive({ useHandCursor: true });

    hitZone.on('pointerover', () => {
      const offer = this.currentOffers[index];
      if (offer) {
        this.drawCardBackground(bg, offer.config.accentColorHex, true);
      }
    });

    hitZone.on('pointerout', () => {
      const offer = this.currentOffers[index];
      if (offer) {
        this.drawCardBackground(bg, offer.config.accentColorHex, false);
      }
    });

    hitZone.on('pointerdown', () => {
      this.pickIndex(index);
    });

    const container = this.scene.add.container(cx, cy, [
      bg,
      keyHintText,
      iconFrame,
      iconImage,
      titleText,
      rankText,
      descText,
      hitZone,
      banishBg,
      banishText,
      banishZone,
    ]);

    return {
      container,
      bg,
      iconFrame,
      iconImage,
      keyHintText,
      titleText,
      rankText,
      descText,
      hitZone,
      banishBg,
      banishText,
      banishZone,
    };
  }

  private canBanishOffer(offer: UpgradeChoiceOffer | undefined): boolean {
    return (
      !!offer && offer.config.kind !== 'fallback' && !this.actionsLocked && this.banishesLeft > 0
    );
  }

  private drawBanishButton(g: Phaser.GameObjects.Graphics, enabled: boolean, hovered: boolean): void {
    const width = 710;
    const cx = width / 2 - 56;
    g.clear();
    g.fillStyle(hovered ? 0x5a2230 : 0x2a1520, enabled ? 0.95 : 0.5);
    g.fillRoundedRect(cx - 42, 22 - 12, 84, 24, 5);
    g.lineStyle(2, enabled ? 0xff6b6b : 0x6b4a4a, enabled ? 1 : 0.6);
    g.strokeRoundedRect(cx - 42, 22 - 12, 84, 24, 5);
  }

  private createActionButton(
    x: number,
    y: number,
    label: string,
    onClick: () => void,
  ): ActionButton {
    const bg = this.scene.add.graphics();
    const text = this.scene.add
      .text(x, y, label, {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#e2e8f0',
        stroke: '#070a12',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0.5);
    const zone = this.scene.add
      .rectangle(x, y, 230, 32, 0x000000, 0)
      .setInteractive({ useHandCursor: true });
    zone.on('pointerdown', onClick);
    zone.on('pointerover', () => this.drawActionButton(bg, x, y, this.isButtonEnabled(label), true));
    zone.on('pointerout', () => this.drawActionButton(bg, x, y, this.isButtonEnabled(label), false));
    this.drawActionButton(bg, x, y, true, false);
    return { bg, text, zone };
  }

  private isButtonEnabled(label: string): boolean {
    if (label === 'RE-ROLAR') {
      return !this.actionsLocked && this.rerollsLeft > 0;
    }
    if (label === 'PULAR') {
      return this.skipsLeft > 0;
    }
    return true;
  }

  private drawActionButton(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    enabled: boolean,
    hovered: boolean,
  ): void {
    g.clear();
    g.fillStyle(hovered && enabled ? 0x24314d : 0x182136, enabled ? 0.96 : 0.55);
    g.fillRoundedRect(x - 115, y - 16, 230, 32, 6);
    g.lineStyle(2, enabled ? 0x4deeea : 0x4b5565, enabled ? 1 : 0.7);
    g.strokeRoundedRect(x - 115, y - 16, 230, 32, 6);
  }

  private refreshActionButtons(): void {
    const rerollEnabled = this.isButtonEnabled('RE-ROLAR');
    this.rerollButton.text.setText(`RE-ROLAR (${this.rerollsLeft})  [R]`);
    this.rerollButton.text.setAlpha(rerollEnabled ? 1 : 0.45);
    this.drawActionButton(
      this.rerollButton.bg,
      this.rerollButton.zone.x,
      this.rerollButton.zone.y,
      rerollEnabled,
      false,
    );
    const skipEnabled = this.isButtonEnabled('PULAR');
    this.skipButton.text.setText(`PULAR (${this.skipsLeft})  [X]`);
    this.skipButton.text.setAlpha(skipEnabled ? 1 : 0.45);
    this.drawActionButton(
      this.skipButton.bg,
      this.skipButton.zone.x,
      this.skipButton.zone.y,
      skipEnabled,
      false,
    );
  }

  private triggerReroll(): void {
    if (!this.root.visible || !this.isButtonEnabled('RE-ROLAR')) {
      return;
    }
    this.actions.onReroll();
  }

  private triggerSkip(): void {
    if (!this.root.visible || !this.isButtonEnabled('PULAR')) {
      return;
    }
    this.hide();
    this.actions.onSkip();
  }

  private banishIndex(index: number): void {
    if (!this.root.visible) {
      return;
    }
    const offer = this.currentOffers[index];
    if (!this.canBanishOffer(offer)) {
      return;
    }
    this.actions.onBanish(offer!.config.id);
  }

  private drawCardBackground(
    bg: Phaser.GameObjects.Graphics,
    accentHex: string,
    hovered: boolean,
  ): void {
    const width = 710;
    const height = 90;
    const borderColor = Phaser.Display.Color.HexStringToColor(accentHex).color;

    bg.clear();
    bg.fillStyle(hovered ? 0x24314d : 0x182136, 0.96);
    bg.fillRoundedRect(-width / 2, -height / 2, width, height, 6);
    bg.lineStyle(hovered ? 3 : 2, borderColor, 1);
    bg.strokeRoundedRect(-width / 2, -height / 2, width, height, 6);
  }

  private setupKeyboardShortcuts(): void {
    const kb = this.scene.input.keyboard;
    if (!kb) return;

    const k1 = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ONE);
    const k2 = kb.addKey(Phaser.Input.Keyboard.KeyCodes.TWO);
    const k3 = kb.addKey(Phaser.Input.Keyboard.KeyCodes.THREE);
    const kR = kb.addKey(Phaser.Input.Keyboard.KeyCodes.R);
    const kX = kb.addKey(Phaser.Input.Keyboard.KeyCodes.X);

    // Shift + número = Banir; apenas número = escolher
    const makeNumberHandler =
      (index: number) =>
      (_key: Phaser.Input.Keyboard.Key, event?: KeyboardEvent): void => {
        if (event?.shiftKey) {
          this.banishIndex(index);
        } else {
          this.pickIndex(index);
        }
      };
    const onKey1 = makeNumberHandler(0);
    const onKey2 = makeNumberHandler(1);
    const onKey3 = makeNumberHandler(2);
    const onKeyR = (): void => this.triggerReroll();
    const onKeyS = (): void => this.triggerSkip();

    k1.on('down', onKey1);
    k2.on('down', onKey2);
    k3.on('down', onKey3);
    kR.on('down', onKeyR);
    kX.on('down', onKeyS);

    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      k1.off('down', onKey1);
      k2.off('down', onKey2);
      k3.off('down', onKey3);
      kR.off('down', onKeyR);
      kX.off('down', onKeyS);
    });
  }

  private pickIndex(index: number): void {
    if (!this.root.visible) {
      return;
    }
    const offer = this.currentOffers[index];
    if (!offer) {
      return;
    }
    this.hide();
    this.onSelectCallback(offer.config.id);
  }
}
