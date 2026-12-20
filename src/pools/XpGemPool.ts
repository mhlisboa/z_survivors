import type Phaser from 'phaser';
import { SIMULATION_CONFIG } from '../core/Constants';
import { XpGem } from '../entities/XpGem';
import { ObjectPool } from './ObjectPool';

/**
 * Pool especializado de Gemas de XP (Zero-GC) com Fusão Automática (Gem Merging).
 * Quando o número de gemas no chão atinge o limite de segurança, novas gemas
 * fundem seu valor de XP na gema ativa mais próxima em vez de instanciar novos sprites.
 */
export class XpGemPool {
  private readonly pool: ObjectPool<XpGem>;

  public constructor(
    scene: Phaser.Scene,
    initialCapacity: number = SIMULATION_CONFIG.XPGEM_POOL_INITIAL_CAPACITY,
    maxCapacity: number = SIMULATION_CONFIG.XPGEM_POOL_MAX_ACTIVE,
  ) {
    this.pool = new ObjectPool<XpGem>(
      () => new XpGem(scene),
      initialCapacity,
      Math.max(initialCapacity, maxCapacity),
    );
  }

  public spawnOrMerge(x: number, y: number, xpValue: number): XpGem | null {
    if (this.pool.getActiveCount() >= SIMULATION_CONFIG.XPGEM_POOL_MAX_ACTIVE) {
      const nearest = this.findNearestActiveGem(x, y);
      if (nearest) {
        nearest.addXpValue(xpValue);
        return nearest;
      }
    }

    const gem = this.pool.acquire();
    if (!gem) {
      const nearest = this.findNearestActiveGem(x, y);
      if (nearest) {
        nearest.addXpValue(xpValue);
      }
      return nearest;
    }

    gem.configure(x, y, xpValue);
    return gem;
  }

  private findNearestActiveGem(x: number, y: number): XpGem | null {
    const active = this.pool.getActiveItems();
    let bestGem: XpGem | null = null;
    let bestDistSq = Number.POSITIVE_INFINITY;

    for (let i = 0; i < active.length; i++) {
      const candidate = active[i];
      if (!candidate || !candidate.active) continue;
      const dx = candidate.x - x;
      const dy = candidate.y - y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestGem = candidate;
      }
    }

    return bestGem;
  }

  public release(gem: XpGem): void {
    this.pool.release(gem);
  }

  public releaseAll(): void {
    this.pool.releaseAll();
  }

  public getActiveGems(): readonly XpGem[] {
    return this.pool.getActiveItems();
  }

  public getActiveCount(): number {
    return this.pool.getActiveCount();
  }
}
