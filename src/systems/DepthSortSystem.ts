import type Phaser from 'phaser';
import { calculateWorldDepth } from '../utils/MathUtils';

export interface YSortableEntity {
  readonly y: number;
  readonly sprite: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image;
}

/**
 * Sistema responsável por atualizar a ordenação de profundidade (Y-Sorting)
 * de todas as entidades móveis na camada do mundo.
 */
export class DepthSortSystem {
  public updateEntityDepth(entity: YSortableEntity, zPriorityOffset = 0): void {
    entity.sprite.setDepth(calculateWorldDepth(entity.y, zPriorityOffset));
  }

  public updateBatch(entities: readonly YSortableEntity[]): void {
    for (let i = 0; i < entities.length; i++) {
      const entity = entities[i];
      if (entity) {
        entity.sprite.setDepth(calculateWorldDepth(entity.y));
      }
    }
  }
}
