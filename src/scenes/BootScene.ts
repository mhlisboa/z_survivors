import Phaser from 'phaser';
import { SCENE_KEYS } from '../core/Constants';
import { ProceduralArtGenerator } from '../systems/ProceduralArtGenerator';

/**
 * Cena inicial responsável por preparar assets e gerar texturas procedurais 3/4 em Pixel Art.
 */
export class BootScene extends Phaser.Scene {
  public constructor() {
    super({ key: SCENE_KEYS.BOOT });
  }

  public preload(): void {
    // Gera as texturas 3/4 de alta nitidez para o MVP
    ProceduralArtGenerator.generateAll(this);
  }

  public create(): void {
    void this.waitForFontsThenStartHub();
  }

  private async waitForFontsThenStartHub(): Promise<void> {
    if (typeof document !== 'undefined' && 'fonts' in document) {
      try {
        await Promise.race([
          Promise.all([
            document.fonts.load('700 22px "Silkscreen"'),
            document.fonts.load('400 22px "Silkscreen"'),
            document.fonts.load('700 16px "Chakra Petch"'),
            document.fonts.load('600 16px "Chakra Petch"'),
            document.fonts.ready,
          ]),
          new Promise<void>((resolve) => {
            setTimeout(resolve, 1500);
          }),
        ]);
      } catch {
        // Segue normalmente mesmo se as fontes externas falharem
      }
    }

    if (this.scene.isActive(SCENE_KEYS.BOOT)) {
      this.scene.start(SCENE_KEYS.HUB);
    }
  }
}
