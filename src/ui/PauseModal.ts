import Phaser from 'phaser';
import {
  GAME_RESOLUTION,
  INVENTORY_CONFIG,
  RETRO_DISPLAY_FONT_FAMILY,
  UI_FONT_FAMILY,
} from '../core/Constants';
import type { EquippedInventoryItem, PauseMenuTelemetry } from '../core/Types';

/**
 * Modal e Painel de Pausa (1280x720) com aba lateral de Estatísticas da Build (13 atributos) e Inventário de Itens.
 * Ativado ao pressionar [ESC] ou [P], ou pelo botão de pausa do HUD.
 */
export class PauseModal {
  private readonly scene: Phaser.Scene;
  private readonly root: Phaser.GameObjects.Container;
  private readonly statsListContainer: Phaser.GameObjects.Container;
  private readonly inventoryListContainer: Phaser.GameObjects.Container;
  private readonly invHoverInfoBg: Phaser.GameObjects.Graphics;
  private readonly invHoverInfoText: Phaser.GameObjects.Text;
  private readonly onResumeCallback: () => void;

  public constructor(scene: Phaser.Scene, onResume: () => void) {
    this.scene = scene;
    this.onResumeCallback = onResume;

    const width = GAME_RESOLUTION.WIDTH;
    const height = GAME_RESOLUTION.HEIGHT;

    // Fundo escuro semitransparente que cobre a tela inteira
    const backdrop = scene.add.graphics();
    backdrop.fillStyle(0x05070c, 0.86);
    backdrop.fillRect(-2000, -2000, 6000, 6000);

    // Painel Principal Central
    const panelW = 1120;
    const panelH = 620;
    const panelX = (width - panelW) / 2;
    const panelY = (height - panelH) / 2;

    const frame = scene.add.graphics();
    frame.fillStyle(0x0e1422, 0.97);
    frame.fillRoundedRect(panelX, panelY, panelW, panelH, 10);
    frame.lineStyle(2.5, 0x3b82f6, 0.9);
    frame.strokeRoundedRect(panelX, panelY, panelW, panelH, 10);

    // Linha divisória vertical separando a Aba Lateral Esquerda (Stats & Inventory) do lado direito (Menu)
    const sidebarW = 560;
    frame.lineStyle(2, 0x1e293b, 1);
    frame.lineBetween(panelX + sidebarW, panelY + 20, panelX + sidebarW, panelY + panelH - 20);

    // Cabeçalho da Aba Lateral
    const statsHeader = scene.add.text(
      panelX + 24,
      panelY + 20,
      'ESTATÍSTICAS DA BUILD',
      {
        fontFamily: RETRO_DISPLAY_FONT_FAMILY,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#73f7ff',
        stroke: '#070a12',
        strokeThickness: 3,
      },
    );

    // Container de linhas de estatísticas
    this.statsListContainer = scene.add.container(panelX + 24, panelY + 54);

    // Divisória do Inventário na Aba Lateral
    const invHeaderY = panelY + 312;
    frame.lineBetween(panelX + 20, invHeaderY - 8, panelX + sidebarW - 20, invHeaderY - 8);

    const invHeader = scene.add.text(
      panelX + 24,
      invHeaderY,
      'INVENTÁRIO & HABILIDADES',
      {
        fontFamily: RETRO_DISPLAY_FONT_FAMILY,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: '#070a12',
        strokeThickness: 3,
      },
    );

    // Container de itens do inventário
    this.inventoryListContainer = scene.add.container(panelX + 24, invHeaderY + 28);

    // Caixa de detalhes ao passar o mouse sobre um item na pausa
    this.invHoverInfoBg = scene.add.graphics();
    this.invHoverInfoText = scene.add.text(
      panelX + 34,
      panelY + panelH - 48,
      'Passe o mouse sobre um item para ver seus detalhes.',
      {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '13px',
        color: '#94a3b8',
        wordWrap: { width: sidebarW - 68 },
      },
    );
    this.drawPauseHoverBox(undefined);

    // LADO DIREITO: Título de Pausa, Atalhos e Botões de Ação
    const rightCenterX = panelX + sidebarW + (panelW - sidebarW) / 2;

    const pauseTitle = scene.add
      .text(rightCenterX, panelY + 72, 'JOGO PAUSADO', {
        fontFamily: RETRO_DISPLAY_FONT_FAMILY,
        fontSize: '34px',
        fontStyle: 'bold',
        color: '#f8fafc',
        stroke: '#070a12',
        strokeThickness: 5,
      })
      .setOrigin(0.5, 0.5);

    const pauseSubtitle = scene.add
      .text(rightCenterX, panelY + 116, 'A partida está congelada', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '18px',
        color: '#94a3b8',
        stroke: '#070a12',
        strokeThickness: 2,
      })
      .setOrigin(0.5, 0.5);

    // Instruções de Teclas no Menu Direito
    const guideBox = scene.add.graphics();
    guideBox.fillStyle(0x131c31, 0.85);
    guideBox.fillRoundedRect(rightCenterX - 230, panelY + 158, 460, 190, 8);
    guideBox.lineStyle(2, 0x223555, 1);
    guideBox.strokeRoundedRect(rightCenterX - 230, panelY + 158, 460, 190, 8);

    const shortcutsText = scene.add
      .text(
        rightCenterX - 208,
        panelY + 170,
        'CONTROLES RÁPIDOS:\n• [WASD / Setas] Mover o Herói\n• [Segure TAB] Inspecionar Inventário\n• [ESC ou P] Pausar / Continuar\n• [M] Ligar / Desligar Som\n• [1, 2, 3] Escolha de Level Up\n• [G] Invocar +100 Inimigos (Teste)',
        {
          fontFamily: UI_FONT_FAMILY,
          fontSize: '15px',
          color: '#cbd5e1',
          lineSpacing: 5,
        },
      );

    // Botão Continuar
    const resumeBtnBg = scene.add.graphics();
    const resumeBtnW = 340;
    const resumeBtnH = 58;
    const resumeBtnX = rightCenterX - resumeBtnW / 2;
    const resumeBtnY = panelY + 394;

    const drawResumeBtn = (hover: boolean): void => {
      resumeBtnBg.clear();
      resumeBtnBg.fillStyle(hover ? 0x2563eb : 0x1d4ed8, 1);
      resumeBtnBg.fillRoundedRect(resumeBtnX, resumeBtnY, resumeBtnW, resumeBtnH, 6);
      resumeBtnBg.lineStyle(2, 0x60a5fa, 1);
      resumeBtnBg.strokeRoundedRect(resumeBtnX, resumeBtnY, resumeBtnW, resumeBtnH, 6);
    };
    drawResumeBtn(false);

    const resumeBtnText = scene.add
      .text(rightCenterX, resumeBtnY + resumeBtnH / 2, 'CONTINUAR [ESC/P]', {
        fontFamily: RETRO_DISPLAY_FONT_FAMILY,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#070a12',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0.5);

    const resumeHitZone = scene.add
      .rectangle(rightCenterX, resumeBtnY + resumeBtnH / 2, resumeBtnW, resumeBtnH, 0x000000, 0)
      .setInteractive({ useHandCursor: true });

    resumeHitZone.on('pointerover', () => drawResumeBtn(true));
    resumeHitZone.on('pointerout', () => drawResumeBtn(false));
    resumeHitZone.on('pointerdown', () => this.resume());

    // Dica no rodapé do menu
    const hintFooter = scene.add
      .text(rightCenterX, panelY + panelH - 36, 'Z Survivors • HD-2D (1280×720)', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '15px',
        color: '#64748b',
      })
      .setOrigin(0.5, 0.5);

    this.root = scene.add.container(0, 0, [
      backdrop,
      frame,
      statsHeader,
      this.statsListContainer,
      invHeader,
      this.inventoryListContainer,
      this.invHoverInfoBg,
      this.invHoverInfoText,
      pauseTitle,
      pauseSubtitle,
      guideBox,
      shortcutsText,
      resumeBtnBg,
      resumeBtnText,
      resumeHitZone,
      hintFooter,
    ]);

    this.root.setVisible(false);
  }

  public show(payload: PauseMenuTelemetry): void {
    const offsetX = Math.floor((this.scene.scale.width - GAME_RESOLUTION.WIDTH) / 2);
    const offsetY = Math.floor((this.scene.scale.height - GAME_RESOLUTION.HEIGHT) / 2);
    this.root.setPosition(offsetX, offsetY);

    this.refreshStats(payload.stats);
    this.refreshInventory(payload.inventory, payload.capacity);
    this.drawPauseHoverBox(undefined);
    this.root.setVisible(true);
  }

  public hide(): void {
    this.drawPauseHoverBox(undefined);
    this.root.setVisible(false);
  }

  public isVisible(): boolean {
    return this.root.visible;
  }

  public getInventoryChildCount(): number {
    return this.inventoryListContainer.list.length;
  }

  private resume(): void {
    this.hide();
    this.onResumeCallback();
  }

  private refreshStats(stats: PauseMenuTelemetry['stats']): void {
    this.statsListContainer.removeAll(true);

    const statRows: { label: string; value: string; color?: string }[] = [
      {
        label: 'Dano',
        value: `${Math.round(stats.damageMultiplier * 100)}%`,
        color: '#ff6b6b',
      },
      {
        label: 'Vida',
        value: `${Math.round(stats.currentHp)} / ${Math.round(stats.maxHp)}`,
        color: '#2ec4b6',
      },
      {
        label: 'Regen',
        value: `${stats.regenPerSec.toFixed(1)}/s`,
        color: '#52b788',
      },
      {
        label: 'Vel. Ataque',
        value: `${Math.round(stats.attackSpeedMultiplier * 100)}%`,
        color: '#4deeea',
      },
      {
        label: 'Vel. Projétil',
        value: `${Math.round((stats.projectileSpeedMultiplier ?? 1) * 100)}%`,
        color: '#38bdf8',
      },
      {
        label: 'Vel. Movimento',
        value: `${Math.round(stats.moveSpeed)} px/s`,
        color: '#06d6a0',
      },
      {
        label: 'Projéteis',
        value: `${stats.projectilesTotal}`,
        color: '#ffd166',
      },
      {
        label: 'Alcance Coleta',
        value: `${Math.round(stats.magnetRadius)} px`,
        color: '#c77dff',
      },
      {
        label: 'Sorte',
        value: `${Math.round(stats.luckMultiplier * 100)}%`,
        color: '#f9bec7',
      },
      {
        label: 'Roubo de Vida',
        value: `${Math.round(stats.lifestealPercent)}%`,
        color: '#e63946',
      },
      {
        label: 'Duração',
        value: `${Math.round(stats.durationMultiplier * 100)}%`,
        color: '#a8dadc',
      },
      {
        label: 'Área',
        value: `${Math.round(stats.areaMultiplier * 100)}%`,
        color: '#48cae4',
      },
      {
        label: 'Dificuldade',
        value: `${stats.difficultyMultiplier.toFixed(1)}x`,
        color: '#ff9f1c',
      },
      {
        label: 'Experiência',
        value: `${Math.round((stats.experienceMultiplier ?? 1) * 100)}%`,
        color: '#fde047',
      },
    ];

    // Divide em 2 colunas dentro da aba lateral (7 linhas na esq, 6 na dir)
    const colWidth = 254;
    const rowHeight = 34;

    for (let i = 0; i < statRows.length; i++) {
      const row = statRows[i]!;
      const colIndex = i < 7 ? 0 : 1;
      const rowIndex = i < 7 ? i : i - 7;

      const rx = colIndex * colWidth;
      const ry = rowIndex * rowHeight;

      const labelTxt = this.scene.add.text(rx, ry, `${row.label}:`, {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '15px',
        color: '#cbd5e1',
      });

      const valTxt = this.scene.add
        .text(rx + colWidth - 18, ry, row.value, {
          fontFamily: UI_FONT_FAMILY,
          fontSize: '15px',
          fontStyle: 'bold',
          color: row.color ?? '#f8fafc',
          stroke: '#070a12',
          strokeThickness: 2,
        })
        .setOrigin(1, 0);

      this.statsListContainer.add([labelTxt, valTxt]);
    }
  }

  private refreshInventory(
    items: PauseMenuTelemetry['inventory'],
    capacity?: PauseMenuTelemetry['capacity'],
  ): void {
    this.inventoryListContainer.removeAll(true);

    const weapons: EquippedInventoryItem[] = capacity
      ? [...capacity.weapons]
      : items.filter((item) => item.kind === 'weapon');
    const passives: EquippedInventoryItem[] = capacity
      ? [...capacity.passives]
      : items.filter((item) => item.kind === 'passive');

    const maxWeaponSlots = capacity?.maxWeaponSlots ?? INVENTORY_CONFIG.BASE_WEAPON_SLOTS;
    const maxPassiveSlots = capacity?.maxPassiveSlots ?? INVENTORY_CONFIG.BASE_PASSIVE_SLOTS;

    const colWidth = 248;
    const colGap = 14;
    const rowHeight = 36;
    const rowGap = 5;

    const wpnHeader = this.scene.add.text(
      0,
      0,
      `ARMAS (${weapons.length}/${maxWeaponSlots})`,
      {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: '#070a12',
        strokeThickness: 2,
      },
    );

    const pasHeader = this.scene.add.text(
      colWidth + colGap,
      0,
      `PASSIVOS (${passives.length}/${maxPassiveSlots})`,
      {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#4deeea',
        stroke: '#070a12',
        strokeThickness: 2,
      },
    );

    this.inventoryListContainer.add([wpnHeader, pasHeader]);

    for (let i = 0; i < maxWeaponSlots; i++) {
      const iy = 22 + i * (rowHeight + rowGap);
      this.renderPauseInventoryRow(0, iy, colWidth, rowHeight, weapons[i], 'weapon');
    }

    for (let i = 0; i < maxPassiveSlots; i++) {
      const iy = 22 + i * (rowHeight + rowGap);
      this.renderPauseInventoryRow(
        colWidth + colGap,
        iy,
        colWidth,
        rowHeight,
        passives[i],
        'passive',
      );
    }
  }

  private renderPauseInventoryRow(
    x: number,
    y: number,
    width: number,
    height: number,
    item: EquippedInventoryItem | undefined,
    kind: 'weapon' | 'passive',
  ): void {
    const itemBg = this.scene.add.graphics();

    if (item) {
      const borderColor = Phaser.Display.Color.HexStringToColor(item.accentColorHex).color;
      const drawRowBg = (hovered: boolean): void => {
        itemBg.clear();
        itemBg.fillStyle(hovered ? 0x1e293b : 0x131a2c, 0.94);
        itemBg.fillRoundedRect(x, y, width, height, 5);
        itemBg.lineStyle(hovered ? 2 : 1.5, hovered ? 0xffffff : borderColor, 0.9);
        itemBg.strokeRoundedRect(x, y, width, height, 5);
      };
      drawRowBg(false);

      this.inventoryListContainer.add(itemBg);

      if (this.scene.textures.exists(item.iconTextureKey)) {
        const iconImg = this.scene.add
          .image(x + 20, y + height / 2, item.iconTextureKey)
          .setDisplaySize(22, 22)
          .setOrigin(0.5, 0.5);
        this.inventoryListContainer.add(iconImg);
      }

      const nameTxt = this.scene.add.text(x + 36, y + 8, item.name, {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '14px',
        fontStyle: 'bold',
        color: item.accentColorHex,
        stroke: '#070a12',
        strokeThickness: 2,
      });

      const rankTxt = this.scene.add
        .text(
          x + width - 10,
          y + 9,
          item.maxRank > 1 ? `Nv.${item.rank}/${item.maxRank}` : 'INI',
          {
            fontFamily: UI_FONT_FAMILY,
            fontSize: '13px',
            fontStyle: 'bold',
            color: '#cbd5e1',
          },
        )
        .setOrigin(1, 0);

      const hitZone = this.scene.add
        .rectangle(x + width / 2, y + height / 2, width, height, 0x000000, 0)
        .setInteractive({ useHandCursor: true });

      hitZone.on('pointerover', () => {
        drawRowBg(true);
        this.drawPauseHoverBox(item);
      });
      hitZone.on('pointerout', () => {
        drawRowBg(false);
        this.drawPauseHoverBox(undefined);
      });

      this.inventoryListContainer.add([nameTxt, rankTxt, hitZone]);
    } else {
      const emptyBorder = kind === 'weapon' ? 0x4b3f28 : 0x224254;
      itemBg.fillStyle(0x090d16, 0.72);
      itemBg.fillRoundedRect(x, y, width, height, 5);
      itemBg.lineStyle(1, emptyBorder, 0.75);
      itemBg.strokeRoundedRect(x, y, width, height, 5);

      const emptyLabel = this.scene.add.text(
        x + 14,
        y + 9,
        kind === 'weapon' ? '[ Espaço de Arma Vazio ]' : '[ Espaço Passivo Vazio ]',
        {
          fontFamily: UI_FONT_FAMILY,
          fontSize: '13px',
          color: '#475569',
        },
      );

      this.inventoryListContainer.add([itemBg, emptyLabel]);
    }
  }

  private drawPauseHoverBox(item: EquippedInventoryItem | undefined): void {
    const panelX = (GAME_RESOLUTION.WIDTH - 1120) / 2;
    const panelY = (GAME_RESOLUTION.HEIGHT - 620) / 2;
    const boxX = panelX + 24;
    const boxY = panelY + 620 - 62;
    const boxW = 510;
    const boxH = 52;

    this.invHoverInfoBg.clear();
    if (item) {
      const borderColor = Phaser.Display.Color.HexStringToColor(item.accentColorHex).color;
      this.invHoverInfoBg.fillStyle(0x11192c, 0.96);
      this.invHoverInfoBg.fillRoundedRect(boxX, boxY, boxW, boxH, 5);
      this.invHoverInfoBg.lineStyle(1.5, borderColor, 0.9);
      this.invHoverInfoBg.strokeRoundedRect(boxX, boxY, boxW, boxH, 5);

      const tag = item.kind === 'weapon' ? '[ARMA]' : '[PASSIVO]';
      const rank = item.maxRank > 1 ? `Nv.${item.rank}/${item.maxRank}` : 'INI';
      const statsLine =
        item.kind === 'weapon'
          ? `Dano Total: ${item.totalDamage ?? 0} | DPS: ${item.dps ?? 0}/s (${item.dpm ?? 0}/min) | Escala: ${item.scalesWith ?? ''}`
          : `${item.currentStatSummary ?? ''} | Escala: ${item.scalesWith ?? ''}`;
      this.invHoverInfoText.setPosition(boxX + 10, boxY + 6);
      this.invHoverInfoText.setColor('#f8fafc');
      this.invHoverInfoText.setText(`${tag} ${item.name} (${rank})\n${statsLine}`);
      this.invHoverInfoText.setVisible(true);
    } else {
      this.invHoverInfoText.setVisible(false);
    }
  }
}
