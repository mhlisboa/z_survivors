import Phaser from 'phaser';
import {
  GAME_RESOLUTION,
  RETRO_DISPLAY_FONT_FAMILY,
  UI_FONT_FAMILY,
} from '../core/Constants';
import type { GameOverPayload } from '../core/EventBus';

/**
 * Componente visual do Modal de Fim de Partida (Game Over) na UIScene (1280x720).
 */
export class GameOverModal {
  private readonly scene: Phaser.Scene;
  private readonly root: Phaser.GameObjects.Container;
  private readonly card: Phaser.GameObjects.Graphics;
  private readonly title: Phaser.GameObjects.Text;
  private readonly summaryText: Phaser.GameObjects.Text;
  private readonly onRestartCallback: () => void;

  public constructor(scene: Phaser.Scene, onRestart: () => void) {
    this.scene = scene;
    this.onRestartCallback = onRestart;

    const cx = GAME_RESOLUTION.WIDTH / 2;
    const cy = GAME_RESOLUTION.HEIGHT / 2;

    const overlay = scene.add.graphics();
    overlay.fillStyle(0x06080e, 0.84);
    overlay.fillRect(-2000, -2000, 6000, 6000);

    this.card = scene.add.graphics();
    this.drawCardBorder(false);

    this.title = scene.add
      .text(cx, cy - 102, 'FIM DE PARTIDA', {
        fontFamily: RETRO_DISPLAY_FONT_FAMILY,
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#ff5a5f',
        stroke: '#070a12',
        strokeThickness: 5,
      })
      .setOrigin(0.5, 0.5);

    this.summaryText = scene.add
      .text(
        cx,
        cy - 12,
        'Tempo Sobrevivido: 00:00\nNível Alcançado: 1\nInimigos Derrotados: 0',
        {
          fontFamily: UI_FONT_FAMILY,
          fontSize: '20px',
          fontStyle: 'bold',
          color: '#e2e8f0',
          align: 'center',
          lineSpacing: 8,
          stroke: '#070a12',
          strokeThickness: 3,
        },
      )
      .setOrigin(0.5, 0.5);

    const restartBtn = scene.add
      .text(cx - 125, cy + 96, '[ R: REINICIAR ]', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#73f7ff',
        backgroundColor: '#1f2d47',
        padding: { x: 16, y: 10 },
        stroke: '#070a12',
        strokeThickness: 2,
      })
      .setOrigin(0.5, 0.5)
      .setInteractive({ useHandCursor: true });

    restartBtn.on('pointerdown', () => {
      this.triggerRestart();
    });

    const hubBtn = scene.add
      .text(cx + 125, cy + 96, '[ HUB / MENU ]', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#ffd166',
        backgroundColor: '#1f2d47',
        padding: { x: 16, y: 10 },
        stroke: '#070a12',
        strokeThickness: 2,
      })
      .setOrigin(0.5, 0.5)
      .setInteractive({ useHandCursor: true });

    hubBtn.on('pointerdown', () => {
      this.hide();
      scene.events.emit('gameover:return-hub');
    });

    const rKey = scene.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.R);
    const onRDown = (): void => {
      if (this.root.visible) {
        this.triggerRestart();
      }
    };
    rKey?.on('down', onRDown);

    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      rKey?.off('down', onRDown);
    });

    this.root = scene.add.container(0, 0, [
      overlay,
      this.card,
      this.title,
      this.summaryText,
      restartBtn,
      hubBtn,
    ]);
    this.root.setVisible(false);
  }

  public show(payload: GameOverPayload): void {
    const offsetX = Math.floor((this.scene.scale.width - GAME_RESOLUTION.WIDTH) / 2);
    const offsetY = Math.floor((this.scene.scale.height - GAME_RESOLUTION.HEIGHT) / 2);
    this.root.setPosition(offsetX, offsetY);

    const isVictory = Boolean(payload.isVictory);
    const isInfinite = payload.mode === 'INFINITE';
    this.drawCardBorder(isVictory);

    if (isVictory) {
      this.title.setText('VITÓRIA! CHEFE DERROTADO');
      this.title.setColor('#ffd166');
    } else if (isInfinite) {
      this.title.setText('FIM DO MODO INFINITO');
      this.title.setColor('#d946ef');
    } else {
      this.title.setText('FIM DE PARTIDA');
      this.title.setColor('#ff5a5f');
    }

    const mins = Math.floor(payload.elapsedSec / 60)
      .toString()
      .padStart(2, '0');
    const secs = Math.floor(payload.elapsedSec % 60)
      .toString()
      .padStart(2, '0');

    const bestMins = Math.floor(payload.bestTimeSec / 60)
      .toString()
      .padStart(2, '0');
    const bestSecs = Math.floor(payload.bestTimeSec % 60)
      .toString()
      .padStart(2, '0');

    const recordBadge = payload.isNewRecord ? '★ NOVO RECORDE! ★\n' : '';
    const dnaEarned = Math.max(0, Math.floor(payload.dnaEarned ?? 0));
    const peakLine = isInfinite
      ? `\nDificuldade Máxima: ×${(payload.peakDifficulty ?? 1).toFixed(2)}`
      : '';
    this.summaryText.setText(
      `${recordBadge}Tempo: ${mins}:${secs} (Recorde: ${bestMins}:${bestSecs})\nNível Alcançado: ${payload.levelReached}  |  DNA Obtido: +${dnaEarned}\nAbates: ${payload.killCount} (Recorde: ${payload.bestKills})${peakLine}`,
    );
    this.root.setVisible(true);
  }

  private drawCardBorder(isVictory: boolean): void {
    const cx = GAME_RESOLUTION.WIDTH / 2;
    const cy = GAME_RESOLUTION.HEIGHT / 2;
    this.card.clear();
    this.card.fillStyle(0x141a29, 0.96);
    this.card.fillRoundedRect(cx - 290, cy - 156, 580, 312, 10);
    this.card.lineStyle(3, isVictory ? 0xffd166 : 0xe71d36, 1);
    this.card.strokeRoundedRect(cx - 290, cy - 156, 580, 312, 10);
  }

  public hide(): void {
    this.root.setVisible(false);
  }

  private triggerRestart(): void {
    this.hide();
    this.onRestartCallback();
  }
}
