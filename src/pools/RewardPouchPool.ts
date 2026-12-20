import type Phaser from 'phaser';
import { SIMULATION_CONFIG } from '../core/Constants';
import type { UpgradeId } from '../core/Types';
import { RewardPouch } from '../entities/RewardPouch';
import { ObjectPool } from './ObjectPool';

/**
 * Pool especializado de Saquinhos de Recompensa / Itens Coletáveis (Zero-GC).
 */
export class RewardPouchPool {
  private readonly pool: ObjectPool<RewardPouch>;

  public constructor(
    scene: Phaser.Scene,
    capacity: number = SIMULATION_CONFIG.REWARD_POUCH_POOL_CAPACITY,
  ) {
    this.pool = new ObjectPool<RewardPouch>(
      () => new RewardPouch(scene),
      capacity,
      capacity,
    );
  }

  public spawn(x: number, y: number, upgradeId?: UpgradeId): RewardPouch | null {
    const pouch = this.pool.acquire();
    if (!pouch) {
      return null;
    }
    pouch.configure(x, y, upgradeId);
    return pouch;
  }

  public release(pouch: RewardPouch): void {
    this.pool.release(pouch);
  }

  public releaseAll(): void {
    this.pool.releaseAll();
  }

  public getActivePouches(): readonly RewardPouch[] {
    return this.pool.getActiveItems();
  }

  public getActiveCount(): number {
    return this.pool.getActiveCount();
  }
}
