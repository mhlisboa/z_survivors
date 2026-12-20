import Phaser from 'phaser';
import { DEPTH_LAYER, TEXTURE_KEYS } from '../core/Constants';
import type { EllipticalFootprint, ObstaclePlacementConfig } from '../core/Types';
import { calculateWorldDepth } from '../utils/MathUtils';

/**
 * Representa um objeto estático de cenário com volume 3/4 (ex.: Pilar ou Árvore).
 * - Ponto de ancoragem (origin) nos pés: (0.5, 1.0).
 * - Sombra projetada no chão na camada DEPTH_LAYER.SHADOWS.
 * - Profundidade Y-Sorted na camada do mundo: DEPTH_LAYER.WORLD_BASE + y.
 * - Colisão física restrita apenas à base (footprint), permitindo que o jogador
 *   passe por trás da parte superior (quando ao norte) e pela frente (quando ao sul).
 */
export class PropObstacle {
  public readonly id: string;
  public readonly x: number;
  public readonly y: number;
  public readonly footprint: EllipticalFootprint;
  public readonly sprite: Phaser.GameObjects.Image;
  public readonly shadow: Phaser.GameObjects.Image;

  public constructor(scene: Phaser.Scene, config: ObstaclePlacementConfig) {
    this.id = config.id;
    this.x = config.x;
    this.y = config.y;

    this.footprint = {
      x: config.x,
      y: config.y,
      radiusX: config.footprintRadiusX,
      radiusY: config.footprintRadiusY,
    };

    // Sombra elíptica projetada na base do objeto
    this.shadow = scene.add.image(config.x, config.y + 2, TEXTURE_KEYS.SHADOW_ELLIPSE);
    this.shadow.setOrigin(0.5, 0.5);
    this.shadow.setDisplaySize(config.footprintRadiusX * 2.6, config.footprintRadiusY * 2.4);
    this.shadow.setDepth(DEPTH_LAYER.SHADOWS);

    // Sprite principal 3/4 ancorado na base inferior (0.5, 1.0)
    const textureKey =
      config.kind === 'pillar' ? TEXTURE_KEYS.PROP_PILLAR : TEXTURE_KEYS.PROP_TREE;
    this.sprite = scene.add.image(config.x, config.y, textureKey);
    this.sprite.setOrigin(0.5, 1.0);
    this.sprite.setDepth(calculateWorldDepth(config.y));
  }

  public destroy(): void {
    this.sprite.destroy();
    this.shadow.destroy();
  }
}
