import Phaser from 'phaser';
import { DEPTH_LAYER, SIMULATION_CONFIG, TEXTURE_KEYS } from '../core/Constants';
import type { PoolableItem } from '../pools/ObjectPool';
import { calculateWorldDepth } from '../utils/MathUtils';

/**
 * Entidade de Projétil 2.5D reciclável (Zero-GC via ProjectilePool).
 * - Posição lógica (this.x, this.y) fica no plano do chão para colisão precisa com footprints/hurtboxes.
 * - Sombra elíptica renderizada no plano do chão em (this.x, this.y).
 * - Sprite do projétil renderizado com deslocamento de altura (zHeight) em (this.x, this.y - zHeight),
 *   criando sensação real de projétil voando acima do solo em perspectiva 3/4.
 */
export class Projectile implements PoolableItem {
  public poolActiveIndex = -1;
  public active = false;

  public x = 0;
  public y = 0;
  public vx = 0;
  public vy = 0;
  public radius = 6;
  public damage = 14;
  public knockbackForce = 100;
  public remainingLifetimeSec = 1.5;
  public sourceWeaponId = 'weapon_arcane_wand';

  public readonly sprite: Phaser.GameObjects.Image;
  public readonly shadow: Phaser.GameObjects.Image;

  public constructor(scene: Phaser.Scene) {
    this.shadow = scene.add.image(0, 0, TEXTURE_KEYS.SHADOW_ELLIPSE);
    this.shadow.setOrigin(0.5, 0.5);
    this.shadow.setDisplaySize(10, 6);
    this.shadow.setDepth(DEPTH_LAYER.SHADOWS);
    this.shadow.setActive(false);
    this.shadow.setVisible(false);

    this.sprite = scene.add.image(0, 0, TEXTURE_KEYS.PROJECTILE_ARCANE_BOLT);
    this.sprite.setOrigin(0.5, 0.5);
    this.sprite.setActive(false);
    this.sprite.setVisible(false);
  }

  public configure(
    startX: number,
    startY: number,
    dirX: number,
    dirY: number,
    speed: number,
    radius: number,
    damage: number,
    knockbackForce: number,
    lifetimeSec: number,
    textureKey: string,
    sourceWeaponId: string = 'weapon_arcane_wand',
  ): void {
    this.x = startX;
    this.y = startY;
    this.vx = dirX * speed;
    this.vy = dirY * speed;
    this.radius = radius;
    this.damage = damage;
    this.knockbackForce = knockbackForce;
    this.remainingLifetimeSec = lifetimeSec;
    this.sourceWeaponId = sourceWeaponId;

    this.sprite.setTexture(textureKey);
    this.syncVisualPosition();
  }

  public update(dt: number): boolean {
    this.remainingLifetimeSec -= dt;
    if (this.remainingLifetimeSec <= 0) {
      return false;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.syncVisualPosition();
    return true;
  }

  public syncVisualPosition(): void {
    this.shadow.setPosition(this.x, this.y);
    this.sprite.setPosition(this.x, this.y - SIMULATION_CONFIG.PROJECTILE_Z_HEIGHT);
    this.sprite.setDepth(calculateWorldDepth(this.y, DEPTH_LAYER.PROJECTILE_OFFSET));
  }

  public onAcquire(): void {
    this.sprite.setActive(true);
    // Renderizado em 3D como Billboard pelo World3DRenderer
    this.sprite.setVisible(false);
    this.shadow.setActive(false);
    this.shadow.setVisible(false);
  }

  public onRelease(): void {
    this.sprite.setActive(false);
    this.sprite.setVisible(false);
    this.shadow.setActive(false);
    this.shadow.setVisible(false);
  }
}
