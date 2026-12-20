import type Phaser from 'phaser';
import { SIMULATION_CONFIG } from '../core/Constants';
import type { EnemyConfig, EnemySpawnOptions } from '../core/Types';
import { Enemy } from '../entities/Enemy';
import { ObjectPool } from './ObjectPool';

/**
 * Pool especializado de inimigos (Zero-GC).
 */
export class EnemyPool {
  private readonly pool: ObjectPool<Enemy>;
  private readonly toReleaseScratch: Enemy[] = [];

  public constructor(
    scene: Phaser.Scene,
    initialCapacity: number = SIMULATION_CONFIG.ENEMY_POOL_INITIAL_CAPACITY,
    maxCapacity: number = SIMULATION_CONFIG.ENEMY_POOL_MAX_ACTIVE,
  ) {
    this.pool = new ObjectPool<Enemy>(
      () => new Enemy(scene),
      initialCapacity,
      Math.max(initialCapacity, maxCapacity) + 32,
    );
  }

  public spawn(
    config: EnemyConfig,
    x: number,
    y: number,
    options?: EnemySpawnOptions,
  ): Enemy | null {
    const canBypassSoftCap =
      Boolean(options?.forceBypassCap) ||
      options?.role === 'final_boss' ||
      options?.role === 'miniboss' ||
      options?.role === 'elite';

    // Permite que bosses, elites e o anel de evento nasçam mesmo que a horda comum tenha atingido o teto de segurança
    if (
      !canBypassSoftCap &&
      this.pool.getActiveCount() >= SIMULATION_CONFIG.ENEMY_POOL_MAX_ACTIVE
    ) {
      return null;
    }

    const enemy = this.pool.acquire();
    if (!enemy) {
      return null;
    }

    enemy.configure(config, x, y, options);
    return enemy;
  }

  /**
   * Elimina imediatamente todos os mobs normais/elites/minibosses vivos quando o Boss da fase (10 min) surge.
   * Opcionalmente notifica o callback para cada inimigo purgado (garantindo recompensas de Elites/Mini-Boss ativos).
   */
  public killAllNonFinalBossEnemies(onPurgedEnemy?: (enemy: Enemy) => void): number {
    const active = this.pool.getActiveItems();
    this.toReleaseScratch.length = 0;

    for (let i = 0; i < active.length; i++) {
      const enemy = active[i];
      if (enemy && enemy.active && enemy.role !== 'final_boss') {
        this.toReleaseScratch.push(enemy);
      }
    }

    for (let i = 0; i < this.toReleaseScratch.length; i++) {
      const enemy = this.toReleaseScratch[i];
      if (enemy && enemy.active) {
        onPurgedEnemy?.(enemy);
        this.pool.release(enemy);
      }
    }

    const cleared = this.toReleaseScratch.length;
    this.toReleaseScratch.length = 0;
    return cleared;
  }

  /**
   * Retorna o Boss ou Mini-Boss ativo prioritário para exibição da barra de HP no topo da tela.
   */
  public getActiveBossEnemy(): Enemy | null {
    const active = this.pool.getActiveItems();
    let fallbackMiniBoss: Enemy | null = null;

    for (let i = 0; i < active.length; i++) {
      const enemy = active[i];
      if (!enemy || !enemy.active) continue;
      if (enemy.role === 'final_boss') {
        return enemy;
      }
      if (enemy.role === 'miniboss' && !fallbackMiniBoss) {
        fallbackMiniBoss = enemy;
      }
    }

    return fallbackMiniBoss;
  }

  public release(enemy: Enemy): void {
    this.pool.release(enemy);
  }

  public releaseAll(): void {
    this.pool.releaseAll();
  }

  public getActiveEnemies(): readonly Enemy[] {
    return this.pool.getActiveItems();
  }

  public getActiveCount(): number {
    return this.pool.getActiveCount();
  }

  public getTotalCapacity(): number {
    return this.pool.getTotalCreated();
  }
}
