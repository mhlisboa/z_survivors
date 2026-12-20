import Phaser from 'phaser';
import { DEPTH_LAYER, SIMULATION_CONFIG, TEXTURE_KEYS } from '../core/Constants';
import type { PoolableItem } from '../pools/ObjectPool';

/**
 * Entidade de Gema de Experiência (XP) reciclável via XpGemPool (Zero-GC).
 * - Permanece estática no chão (custo zero de física) até entrar no raio magnético do jogador.
 * - Suporta fusão de valor (Gem Merging) mudando automaticamente de cor (Safira -> Esmeralda -> Ouro).
 */
export class XpGem implements PoolableItem {
  public poolActiveIndex = -1;
  public active = false;

  public x = 0;
  public y = 0;
  public xpValue = 1;
  public magnetized = false;
  public pullSpeed = 0;

  public readonly sprite: Phaser.GameObjects.Image;
  public readonly shadow: Phaser.GameObjects.Image;

  public constructor(scene: Phaser.Scene) {
    this.shadow = scene.add.image(0, 0, TEXTURE_KEYS.SHADOW_ELLIPSE);
    this.shadow.setOrigin(0.5, 0.5);
    this.shadow.setDisplaySize(8, 4);
    this.shadow.setDepth(DEPTH_LAYER.SHADOWS);
    this.shadow.setActive(false);
    this.shadow.setVisible(false);

    this.sprite = scene.add.image(0, 0, TEXTURE_KEYS.XP_GEM_SMALL);
    this.sprite.setOrigin(0.5, 1.0);
    this.sprite.setDepth(DEPTH_LAYER.PICKUPS);
    this.sprite.setActive(false);
    this.sprite.setVisible(false);
  }

  public configure(x: number, y: number, xpValue: number): void {
    this.x = x;
    this.y = y;
    this.xpValue = Math.max(1, xpValue);
    this.magnetized = false;
    this.pullSpeed = SIMULATION_CONFIG.XPGEM_MAGNET_BASE_SPEED;

    this.refreshVisualTier();
    this.syncVisualPosition();
  }

  public addXpValue(extraXp: number): void {
    this.xpValue += Math.max(1, extraXp);
    this.refreshVisualTier();
  }

  public syncVisualPosition(): void {
    this.sprite.setPosition(this.x, this.y);
    this.shadow.setPosition(this.x, this.y);
  }

  private refreshVisualTier(): void {
    if (this.xpValue >= 10) {
      this.sprite.setTexture(TEXTURE_KEYS.XP_GEM_LARGE);
    } else if (this.xpValue >= 4) {
      this.sprite.setTexture(TEXTURE_KEYS.XP_GEM_MEDIUM);
    } else {
      this.sprite.setTexture(TEXTURE_KEYS.XP_GEM_SMALL);
    }
  }

  public onAcquire(): void {
    this.sprite.setActive(true);
    // Renderizado em 3D como Billboard pelo World3DRenderer
    this.sprite.setVisible(false);
    this.shadow.setActive(false);
    this.shadow.setVisible(false);
  }

  public onRelease(): void {
    this.magnetized = false;
    this.sprite.setActive(false);
    this.sprite.setVisible(false);
    this.shadow.setActive(false);
    this.shadow.setVisible(false);
  }
}
