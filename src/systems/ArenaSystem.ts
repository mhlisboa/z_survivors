import type Phaser from 'phaser';
import type { ArenaConfig, EllipticalFootprint } from '../core/Types';

/**
 * Gerencia os dados físicos da Arena (limites e footprints elípticos dos obstáculos)
 * enquanto a geometria 3D visual é construída pelo World3DRenderer (Three.js).
 */
export class ArenaSystem {
  public readonly config: ArenaConfig;
  public readonly obstacleFootprints: EllipticalFootprint[] = [];
  private showDebugFootprints = false;

  public constructor(_scene: Phaser.Scene, config: ArenaConfig) {
    this.config = config;
    this.buildObstacleFootprints();
  }

  private buildObstacleFootprints(): void {
    for (let i = 0; i < this.config.obstacles.length; i++) {
      const obsConfig = this.config.obstacles[i];
      if (!obsConfig) continue;

      this.obstacleFootprints.push({
        x: obsConfig.x,
        y: obsConfig.y,
        radiusX: obsConfig.footprintRadiusX,
        radiusY: obsConfig.footprintRadiusY,
      });
    }
  }

  public toggleDebugFootprints(): boolean {
    this.showDebugFootprints = !this.showDebugFootprints;
    return this.showDebugFootprints;
  }
}
