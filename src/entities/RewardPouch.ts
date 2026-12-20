import Phaser from 'phaser';
import { DEPTH_LAYER, SIMULATION_CONFIG, TEXTURE_KEYS } from '../core/Constants';
import type { UpgradeId } from '../core/Types';
import { UPGRADES_CATALOG } from '../data/upgrades.data';
import type { PoolableItem } from '../pools/ObjectPool';

/**
 * Entidade de Saquinho de Recompensa / Item Coletável (Reward Pouch) reciclável via RewardPouchPool (Zero-GC).
 * - Dropado por inimigos de Elite ao morrer (ou posicionado na arena).
 * - Pode representar um saquinho de escolha livre ou um item específico (`upgradeId`).
 * - Caso a categoria correspondente esteja com todos os slots do inventário ocupados (e seja um item inédito),
 *   a coleta é recusada e o item permanece ativo no cenário sem desaparecer.
 */
export class RewardPouch implements PoolableItem {
  public poolActiveIndex = -1;
  public active = false;

  public x = 0;
  public y = 0;
  public magnetized = false;
  public pullSpeed = 0;
  public upgradeId?: UpgradeId;

  public readonly sprite: Phaser.GameObjects.Image;
  public readonly shadow: Phaser.GameObjects.Image;

  public constructor(scene: Phaser.Scene) {
    this.shadow = scene.add.image(0, 0, TEXTURE_KEYS.SHADOW_ELLIPSE);
    this.shadow.setOrigin(0.5, 0.5);
    this.shadow.setDisplaySize(12, 6);
    this.shadow.setDepth(DEPTH_LAYER.SHADOWS);
    this.shadow.setActive(false);
    this.shadow.setVisible(false);

    this.sprite = scene.add.image(0, 0, TEXTURE_KEYS.REWARD_POUCH);
    this.sprite.setOrigin(0.5, 1.0);
    this.sprite.setDepth(DEPTH_LAYER.PICKUPS);
    this.sprite.setActive(false);
    this.sprite.setVisible(false);
  }

  public configure(x: number, y: number, upgradeId?: UpgradeId): void {
    this.x = x;
    this.y = y;
    this.upgradeId = upgradeId;
    this.magnetized = false;
    this.pullSpeed = SIMULATION_CONFIG.XPGEM_MAGNET_BASE_SPEED;

    const cfg = upgradeId ? UPGRADES_CATALOG[upgradeId] : undefined;
    const texKey = cfg ? cfg.iconTextureKey : TEXTURE_KEYS.REWARD_POUCH;
    if (this.sprite.scene?.textures?.exists(texKey)) {
      this.sprite.setTexture(texKey);
    }

    this.syncVisualPosition();
  }

  public syncVisualPosition(): void {
    this.sprite.setPosition(this.x, this.y);
    this.shadow.setPosition(this.x, this.y);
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
    this.upgradeId = undefined;
    this.sprite.setActive(false);
    this.sprite.setVisible(false);
    this.shadow.setActive(false);
    this.shadow.setVisible(false);
  }
}
