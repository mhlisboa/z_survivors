import Phaser from 'phaser';
import { DEPTH_LAYER, PERSPECTIVE, SIMULATION_CONFIG, TEXTURE_KEYS } from '../core/Constants';
import type {
  EnemyArchetypeId,
  EnemyConfig,
  EnemyRole,
  EnemySpawnOptions,
} from '../core/Types';
import type { PoolableItem } from '../pools/ObjectPool';
import type { SpatialEntity } from '../systems/SpatialHashGrid';
import { calculateEffectiveKnockback } from '../utils/CombatMath';
import { calculateWorldDepth } from '../utils/MathUtils';

/**
 * Entidade de Inimigo reciclável (compatível com ObjectPool e SpatialHashGrid).
 * - Criada apenas durante o pré-aquecimento do pool (Zero-GC durante a partida).
 * - Origin nos pés (0.5, 1.0) e sombra elíptica projetada no solo.
 * - Suporta hit flash branco de dano, recuo (knockback) ponderado por resistência,
 *   escalonamento de Elite e papéis especiais (Elite, Mini-Boss, Boss Final).
 */
export class Enemy implements PoolableItem, SpatialEntity {
  public poolActiveIndex = -1;
  public active = false;

  public archetypeId: EnemyArchetypeId = 'enemy_swarm_imp';
  public name = 'Diabrete Sombrio';
  public role: EnemyRole = 'normal';
  public dropsRewardPouch = false;
  public x = 0;
  public y = 0;
  public hp = 20;
  public maxHp = 20;
  public moveSpeed = 80;
  public contactDamage = 8;
  public xpValue = 1;
  public footprintRadiusX = 7;
  public footprintRadiusY = 5;
  public knockbackResistance = 0.1;

  public readonly sprite: Phaser.GameObjects.Sprite;
  public readonly shadow: Phaser.GameObjects.Image;

  private textureFrame1: string = TEXTURE_KEYS.ENEMY_SWARM_1;
  private textureFrame2: string = TEXTURE_KEYS.ENEMY_SWARM_2;
  private animFrameDuration = 0.14;
  private animTimer = 0;
  private animFrameIndex = 0;
  private hitFlashTimer = 0;
  private knockbackVelX = 0;
  private knockbackVelY = 0;

  public constructor(scene: Phaser.Scene) {
    this.shadow = scene.add.image(0, 0, TEXTURE_KEYS.SHADOW_ELLIPSE);
    this.shadow.setOrigin(0.5, 0.5);
    this.shadow.setDepth(DEPTH_LAYER.SHADOWS);
    this.shadow.setActive(false);
    this.shadow.setVisible(false);

    this.sprite = scene.add.sprite(0, 0, TEXTURE_KEYS.ENEMY_SWARM_1);
    this.sprite.setOrigin(0.5, 1.0);
    this.sprite.setActive(false);
    this.sprite.setVisible(false);
  }

  public configure(
    config: EnemyConfig,
    spawnX: number,
    spawnY: number,
    options?: EnemySpawnOptions,
  ): void {
    this.archetypeId = config.id;
    this.name = config.name;

    const defaultRole: EnemyRole =
      config.id === 'enemy_final_boss_overlord'
        ? 'final_boss'
        : config.id === 'enemy_miniboss_champion'
          ? 'miniboss'
          : config.id === 'enemy_elite_warlord'
            ? 'elite'
            : 'normal';

    this.role = options?.role ?? defaultRole;
    this.dropsRewardPouch =
      options?.dropsRewardPouch ?? (this.role === 'elite' || this.role === 'miniboss');

    const hpMult = options?.hpMultiplier ?? 1.0;
    const dmgMult = options?.damageMultiplier ?? 1.0;

    this.x = spawnX;
    this.y = spawnY;
    this.maxHp = Math.max(1, Math.round(config.maxHp * hpMult));
    this.hp = this.maxHp;
    this.moveSpeed = config.moveSpeed;
    this.contactDamage = Math.max(1, Math.round(config.contactDamage * dmgMult));
    this.xpValue = config.xpValue;
    this.footprintRadiusX = config.footprintRadius;
    this.footprintRadiusY = Math.max(
      4,
      Math.round(config.footprintRadius * PERSPECTIVE.GROUND_Y_RATIO),
    );
    this.knockbackResistance = config.knockbackResistance;

    this.textureFrame1 = config.textureFrame1;
    this.textureFrame2 = config.textureFrame2;
    this.animFrameDuration = config.animFrameDuration;
    this.animTimer = (spawnX + spawnY) % 0.1;
    this.animFrameIndex = 0;
    this.hitFlashTimer = 0;
    this.knockbackVelX = 0;
    this.knockbackVelY = 0;

    this.sprite.setTexture(this.textureFrame1);
    this.sprite.setPosition(spawnX, spawnY);
    this.sprite.setDepth(calculateWorldDepth(spawnY));
    this.sprite.clearTint();

    this.shadow.setDisplaySize(this.footprintRadiusX * 2.3, this.footprintRadiusY * 2.1);
    this.shadow.setPosition(spawnX, spawnY + 1);
  }

  /**
   * Aplica dano e recuo (knockback) ao inimigo.
   * @returns `true` se o inimigo morreu (hp <= 0).
   */
  public applyHit(damage: number, dirX: number, dirY: number, knockbackForce: number): boolean {
    this.hp = Math.max(0, this.hp - damage);
    this.hitFlashTimer = SIMULATION_CONFIG.ENEMY_HIT_FLASH_SEC;
    this.sprite.setTintFill(0xffffff);

    const effectiveKb = calculateEffectiveKnockback(knockbackForce, this.knockbackResistance);
    this.knockbackVelX = dirX * effectiveKb;
    this.knockbackVelY = dirY * effectiveKb;

    return this.hp <= 0;
  }

  public consumeKnockbackDisplacement(dt: number): { dx: number; dy: number } {
    const dx = this.knockbackVelX * dt;
    const dy = this.knockbackVelY * dt;
    // Amortecimento rápido exponencial do knockback
    const decay = Math.max(0, 1 - 10 * dt);
    this.knockbackVelX *= decay;
    this.knockbackVelY *= decay;
    return { dx, dy };
  }

  public advanceAnimation(dt: number, moveX: number): void {
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= dt;
      if (this.hitFlashTimer <= 0) {
        this.sprite.clearTint();
      }
    }

    if (Math.abs(moveX) > 0.05) {
      this.sprite.setFlipX(moveX < 0);
    }

    this.animTimer += dt;
    if (this.animTimer >= this.animFrameDuration) {
      this.animTimer -= this.animFrameDuration;
      this.animFrameIndex = (this.animFrameIndex + 1) % 2;
      this.sprite.setTexture(this.animFrameIndex === 0 ? this.textureFrame1 : this.textureFrame2);
    }
  }

  public syncVisualPosition(): void {
    this.sprite.setPosition(this.x, this.y);
    this.shadow.setPosition(this.x, this.y + 1);
  }

  public onAcquire(): void {
    this.sprite.setActive(true);
    // Renderizado em 3D como Billboard pelo World3DRenderer
    this.sprite.setVisible(false);
    this.shadow.setActive(false);
    this.shadow.setVisible(false);
  }

  public onRelease(): void {
    this.sprite.clearTint();
    this.sprite.setActive(false);
    this.sprite.setVisible(false);
    this.shadow.setActive(false);
    this.shadow.setVisible(false);
  }
}
