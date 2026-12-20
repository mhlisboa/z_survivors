import { PERSPECTIVE } from '../core/Constants';
import type { ArenaConfig, EnemyRole } from '../core/Types';
import {
  ASTRAL_NOVA_WEAPON,
  FRAG_GRENADE_WEAPON,
  ORBITAL_BLADES_WEAPON,
} from '../data/weapons.data';
import type { Enemy } from '../entities/Enemy';
import type { Player } from '../entities/Player';
import type { Projectile } from '../entities/Projectile';
import type { DamageNumberPool } from '../pools/DamageNumberPool';
import type { EnemyPool } from '../pools/EnemyPool';
import type { ProjectilePool } from '../pools/ProjectilePool';
import {
  calculateEffectiveCooldown,
  calculateEffectiveDamage,
  checkGroundCircleOverlap,
} from '../utils/CombatMath';
import { normalizeVector } from '../utils/MathUtils';
import type { AudioSystem } from './AudioSystem';
import type { SpatialHashGrid } from './SpatialHashGrid';
import type { OrbitalBladeVisual } from './WeaponSystem';

export interface EnemyDeathEvent {
  readonly x: number;
  readonly y: number;
  readonly xpValue: number;
  readonly role: EnemyRole;
  readonly dropsRewardPouch: boolean;
}

export type EnemyKilledCallback = (event: EnemyDeathEvent) => void;

/**
 * Sistema de Combate (Fases 3 a 5):
 * - Atualiza trajetória e tempo de vida dos projéteis ativos.
 * - Detecta impactos Projétil -> Inimigo e Lâmina Orbital -> Inimigo usando SpatialHashGrid (O(1)).
 * - Executa o Pulso Astral em área elíptica 3/4.
 * - Aplica dano, números de dano flutuantes (Zero-GC), efeitos sonoros, hit flash e knockback.
 */
export class CombatSystem {
  private readonly enemyPool: EnemyPool;
  private readonly projectilePool: ProjectilePool;
  private readonly damageNumberPool: DamageNumberPool;
  private readonly spatialGrid: SpatialHashGrid<Enemy>;
  private readonly audioSystem: AudioSystem;
  private readonly queryScratch: Enemy[] = [];
  private readonly toReleaseProjectiles: Projectile[] = [];
  private readonly projectToScreen?: (worldX: number, elevationY: number, worldZ: number) => {
    x: number;
    y: number;
  };
  private readonly orbitalHitCooldowns = new Map<Enemy, number>();
  private readonly weaponDamageTotals = new Map<string, number>();
  private killCount = 0;

  public constructor(
    enemyPool: EnemyPool,
    projectilePool: ProjectilePool,
    damageNumberPool: DamageNumberPool,
    spatialGrid: SpatialHashGrid<Enemy>,
    audioSystem: AudioSystem,
    projectToScreen?: (worldX: number, elevationY: number, worldZ: number) => {
      x: number;
      y: number;
    },
  ) {
    this.enemyPool = enemyPool;
    this.projectilePool = projectilePool;
    this.damageNumberPool = damageNumberPool;
    this.spatialGrid = spatialGrid;
    this.audioSystem = audioSystem;
    this.projectToScreen = projectToScreen;
  }

  public update(
    dt: number,
    player: Player,
    arena: ArenaConfig,
    orbitalBlades: readonly OrbitalBladeVisual[],
    onEnemyKilled?: EnemyKilledCallback,
  ): void {
    this.updateProjectilesAndHits(dt, player, arena, onEnemyKilled);
    this.updateOrbitalBladeHits(dt, player, orbitalBlades, onEnemyKilled);
    this.resolvePlayerContactDamage(player);
  }

  /**
   * Aplica dano em área elíptica 3/4 quando o Pulso Astral dispara.
   */
  public applyAstralNovaAreaDamage(
    centerX: number,
    centerY: number,
    radiusX: number,
    damage: number,
    onEnemyKilled?: EnemyKilledCallback,
    player?: Player,
  ): void {
    this.spatialGrid.queryRadius(centerX, centerY, radiusX + 16, this.queryScratch);
    const invYRatio = 1 / PERSPECTIVE.GROUND_Y_RATIO;

    for (let i = 0; i < this.queryScratch.length; i++) {
      const enemy = this.queryScratch[i];
      if (!enemy || !enemy.active) continue;

      const dx = enemy.x - centerX;
      const dyScaled = (enemy.y - centerY) * invYRatio;
      const distSq = dx * dx + dyScaled * dyScaled;

      if (distSq <= radiusX * radiusX) {
        const dir = normalizeVector(dx, enemy.y - centerY);
        this.damageEnemy(
          enemy,
          damage,
          dir.x,
          dir.y,
          ASTRAL_NOVA_WEAPON.knockbackForce,
          true,
          onEnemyKilled,
          player,
          'upgrade_astral_nova',
        );
      }
    }
  }

  /**
   * Aplica dano em área elíptica 3/4 quando a Granada Frag explode no chão,
   * acionando empurrão radial e Roubo de Vida (lifesteal) do jogador.
   */
  public applyGrenadeExplosionAreaDamage(
    centerX: number,
    centerY: number,
    radiusX: number,
    damage: number,
    onEnemyKilled?: EnemyKilledCallback,
    player?: Player,
  ): void {
    this.spatialGrid.queryRadius(centerX, centerY, radiusX + 18, this.queryScratch);
    const invYRatio = 1 / PERSPECTIVE.GROUND_Y_RATIO;

    for (let i = 0; i < this.queryScratch.length; i++) {
      const enemy = this.queryScratch[i];
      if (!enemy || !enemy.active) continue;

      const dx = enemy.x - centerX;
      const dyScaled = (enemy.y - centerY) * invYRatio;
      const distSq = dx * dx + dyScaled * dyScaled;

      if (distSq <= radiusX * radiusX) {
        const dir = normalizeVector(dx, enemy.y - centerY);
        this.damageEnemy(
          enemy,
          damage,
          dir.x,
          dir.y,
          FRAG_GRENADE_WEAPON.knockbackForce,
          true,
          onEnemyKilled,
          player,
          'upgrade_frag_grenade',
        );
      }
    }
  }

  public getKillCount(): number {
    return this.killCount;
  }

  public getWeaponDamageById(weaponId: string): number {
    return this.weaponDamageTotals.get(weaponId) ?? 0;
  }

  public getWeaponDamageMap(): ReadonlyMap<string, number> {
    return this.weaponDamageTotals;
  }

  public resetStats(): void {
    this.killCount = 0;
    this.orbitalHitCooldowns.clear();
    this.weaponDamageTotals.clear();
  }

  private updateProjectilesAndHits(
    dt: number,
    player: Player,
    arena: ArenaConfig,
    onEnemyKilled?: EnemyKilledCallback,
  ): void {
    const activeProjectiles = this.projectilePool.getActiveProjectiles();
    this.toReleaseProjectiles.length = 0;

    const minX = arena.wallThickness;
    const maxX = arena.width - arena.wallThickness;
    const minY = arena.northWallDepth ?? arena.wallThickness;
    const maxY = arena.height - arena.wallThickness;

    for (let i = 0; i < activeProjectiles.length; i++) {
      const proj = activeProjectiles[i];
      if (!proj || !proj.active) continue;

      const alive = proj.update(dt);
      if (
        !alive ||
        proj.x < minX ||
        proj.x > maxX ||
        proj.y < minY ||
        proj.y > maxY
      ) {
        this.toReleaseProjectiles.push(proj);
        continue;
      }

      this.spatialGrid.queryRadius(proj.x, proj.y, proj.radius + 18, this.queryScratch);

      let hitEnemy: Enemy | null = null;
      for (let j = 0; j < this.queryScratch.length; j++) {
        const candidate = this.queryScratch[j];
        if (!candidate || !candidate.active) continue;

        if (
          checkGroundCircleOverlap(
            proj.x,
            proj.y,
            proj.radius,
            candidate.x,
            candidate.y,
            candidate.footprintRadiusX + 3,
          )
        ) {
          hitEnemy = candidate;
          break;
        }
      }

      if (hitEnemy) {
        const dir = normalizeVector(proj.vx, proj.vy);
        this.toReleaseProjectiles.push(proj);
        this.damageEnemy(
          hitEnemy,
          proj.damage,
          dir.x,
          dir.y,
          proj.knockbackForce,
          false,
          onEnemyKilled,
          player,
          proj.sourceWeaponId,
        );
      }
    }

    for (let i = 0; i < this.toReleaseProjectiles.length; i++) {
      const proj = this.toReleaseProjectiles[i];
      if (proj && proj.active) {
        this.projectilePool.release(proj);
      }
    }
    this.toReleaseProjectiles.length = 0;
  }

  private updateOrbitalBladeHits(
    dt: number,
    player: Player,
    orbitalBlades: readonly OrbitalBladeVisual[],
    onEnemyKilled?: EnemyKilledCallback,
  ): void {
    if (this.orbitalHitCooldowns.size > 0) {
      for (const [enemy, remaining] of this.orbitalHitCooldowns.entries()) {
        const next = remaining - dt;
        if (next <= 0 || !enemy.active) {
          this.orbitalHitCooldowns.delete(enemy);
        } else {
          this.orbitalHitCooldowns.set(enemy, next);
        }
      }
    }

    if (player.orbitalBladesCount <= 0) {
      return;
    }

    const perEnemyCooldown = calculateEffectiveCooldown(
      ORBITAL_BLADES_WEAPON.baseCooldownSec,
      player.projectileSpeedMultiplier ?? 1.0,
    );
    const bladeDamage = calculateEffectiveDamage(
      ORBITAL_BLADES_WEAPON.baseDamage,
      player.damageMultiplier,
    );
    const tipRadius = Math.max(
      9,
      Math.round((ORBITAL_BLADES_WEAPON.projectileRadius + 2) * player.areaMultiplier),
    );

    for (let i = 0; i < orbitalBlades.length; i++) {
      const blade = orbitalBlades[i];
      if (!blade || !blade.active) continue;

      const radialDir = normalizeVector(blade.x - player.x, blade.y - player.y);
      const midBatonX = blade.x - radialDir.x * 7;
      const midBatonY = blade.y - radialDir.y * 7;

      this.spatialGrid.queryRadius(blade.x, blade.y, tipRadius + 24, this.queryScratch);

      for (let j = 0; j < this.queryScratch.length; j++) {
        const enemy = this.queryScratch[j];
        if (!enemy || !enemy.active) continue;
        if (this.orbitalHitCooldowns.has(enemy)) continue;

        const enemyRadius = enemy.footprintRadiusX + 3;
        // Verifica colisão contínua na ponta do Nunchaku e no corpo do bastão (incluindo compensação de altura 3/4 do torso)
        const hitsGroundFootprint =
          checkGroundCircleOverlap(blade.x, blade.y, tipRadius, enemy.x, enemy.y, enemyRadius) ||
          checkGroundCircleOverlap(
            midBatonX,
            midBatonY,
            tipRadius * 0.85,
            enemy.x,
            enemy.y,
            enemyRadius,
          );
        const hitsVisualTorso = checkGroundCircleOverlap(
          blade.x,
          blade.y,
          tipRadius,
          enemy.x,
          enemy.y - 6,
          enemyRadius,
        );

        if (hitsGroundFootprint || hitsVisualTorso) {
          this.orbitalHitCooldowns.set(enemy, perEnemyCooldown);
          const pushDir = normalizeVector(enemy.x - player.x, enemy.y - player.y);
          this.damageEnemy(
            enemy,
            bladeDamage,
            pushDir.x,
            pushDir.y,
            ORBITAL_BLADES_WEAPON.knockbackForce,
            true,
            onEnemyKilled,
            player,
            'upgrade_orbital_blades',
          );
        }
      }
    }
  }

  private damageEnemy(
    enemy: Enemy,
    damage: number,
    dirX: number,
    dirY: number,
    knockbackForce: number,
    highlightText: boolean,
    onEnemyKilled?: EnemyKilledCallback,
    player?: Player,
    sourceWeaponId?: string,
  ): void {
    if (sourceWeaponId && damage > 0) {
      this.weaponDamageTotals.set(
        sourceWeaponId,
        (this.weaponDamageTotals.get(sourceWeaponId) ?? 0) + damage,
      );
    }
    const killed = enemy.applyHit(damage, dirX, dirY, knockbackForce);
    const screenPos = this.projectToScreen
      ? this.projectToScreen(enemy.x, 26, enemy.y)
      : { x: enemy.x, y: enemy.y - 22 };
    this.damageNumberPool.spawn(screenPos.x, screenPos.y, damage, highlightText);

    if (player && player.lifestealPercent > 0 && player.hp > 0 && player.hp < player.maxHp) {
      if (Math.random() * 100 < player.lifestealPercent) {
        player.heal(1);
      }
    }

    if (killed) {
      const deadX = enemy.x;
      const deadY = enemy.y;
      const xp = enemy.xpValue;
      const role = enemy.role;
      const dropsRewardPouch = enemy.dropsRewardPouch;
      this.enemyPool.release(enemy);
      this.killCount++;
      this.audioSystem.play('kill');
      onEnemyKilled?.({
        x: deadX,
        y: deadY,
        xpValue: xp,
        role,
        dropsRewardPouch,
      });
    } else {
      this.audioSystem.play('hit');
    }
  }

  private resolvePlayerContactDamage(player: Player): void {
    if (player.isDead()) {
      return;
    }

    this.spatialGrid.queryRadius(
      player.x,
      player.y,
      player.footprintRadiusX + 18,
      this.queryScratch,
    );

    for (let i = 0; i < this.queryScratch.length; i++) {
      const enemy = this.queryScratch[i];
      if (!enemy || !enemy.active) continue;

      if (
        checkGroundCircleOverlap(
          player.x,
          player.y,
          player.footprintRadiusX,
          enemy.x,
          enemy.y,
          enemy.footprintRadiusX,
        )
      ) {
        if (player.tryApplyContactDamage(enemy.contactDamage)) {
          this.audioSystem.play('player_hurt');
        }
        break;
      }
    }
  }
}
