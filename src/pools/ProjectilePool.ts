import type Phaser from 'phaser';
import { SIMULATION_CONFIG } from '../core/Constants';
import { Projectile } from '../entities/Projectile';
import { ObjectPool } from './ObjectPool';

export interface ProjectileSpawnParams {
  readonly x: number;
  readonly y: number;
  readonly dirX: number;
  readonly dirY: number;
  readonly speed: number;
  readonly radius: number;
  readonly damage: number;
  readonly knockbackForce: number;
  readonly lifetimeSec: number;
  readonly textureKey: string;
  readonly sourceWeaponId?: string;
}

/**
 * Pool especializado de projéteis 2.5D (Zero-GC).
 */
export class ProjectilePool {
  private readonly pool: ObjectPool<Projectile>;

  public constructor(
    scene: Phaser.Scene,
    initialCapacity: number = SIMULATION_CONFIG.PROJECTILE_POOL_INITIAL_CAPACITY,
    maxCapacity: number = SIMULATION_CONFIG.PROJECTILE_POOL_MAX_ACTIVE,
  ) {
    this.pool = new ObjectPool<Projectile>(
      () => new Projectile(scene),
      initialCapacity,
      Math.max(initialCapacity, maxCapacity),
    );
  }

  public spawn(params: ProjectileSpawnParams): Projectile | null {
    const proj = this.pool.acquire();
    if (!proj) {
      return null;
    }

    proj.configure(
      params.x,
      params.y,
      params.dirX,
      params.dirY,
      params.speed,
      params.radius,
      params.damage,
      params.knockbackForce,
      params.lifetimeSec,
      params.textureKey,
      params.sourceWeaponId ?? 'weapon_arcane_wand',
    );
    return proj;
  }

  public release(projectile: Projectile): void {
    this.pool.release(projectile);
  }

  public releaseAll(): void {
    this.pool.releaseAll();
  }

  public getActiveProjectiles(): readonly Projectile[] {
    return this.pool.getActiveItems();
  }

  public getActiveCount(): number {
    return this.pool.getActiveCount();
  }
}
