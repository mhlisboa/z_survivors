import Phaser from 'phaser';
import { DEPTH_LAYER, SIMULATION_CONFIG, UI_FONT_FAMILY } from '../core/Constants';
import { ObjectPool, type PoolableItem } from './ObjectPool';

class FloatingDamageItem implements PoolableItem {
  public poolActiveIndex = -1;
  public active = false;

  public x = 0;
  public y = 0;
  public vy = -76;
  public elapsedSec = 0;
  public readonly durationSec = 0.46;
  public readonly textObj: Phaser.GameObjects.Text;

  public constructor(scene: Phaser.Scene) {
    this.textObj = scene.add
      .text(0, 0, '0', {
        fontFamily: UI_FONT_FAMILY,
        fontSize: '19px',
        fontStyle: 'bold',
        color: '#fff3b0',
        stroke: '#0d111a',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 1.0)
      .setDepth(DEPTH_LAYER.DAMAGE_NUMBERS)
      .setActive(false)
      .setVisible(false);
  }

  public configure(x: number, y: number, amount: number, isCriticalColor: boolean): void {
    this.x = x;
    this.y = y;
    this.vy = -82;
    this.elapsedSec = 0;
    this.textObj.setText(amount.toString());
    this.textObj.setColor(isCriticalColor ? '#ffbe0b' : '#ffffff');
    this.textObj.setAlpha(1);
    this.textObj.setPosition(x, y);
  }

  public update(dt: number): boolean {
    this.elapsedSec += dt;
    if (this.elapsedSec >= this.durationSec) {
      return false;
    }

    this.y += this.vy * dt;
    this.textObj.setPosition(this.x, this.y);
    const remainingRatio = 1 - this.elapsedSec / this.durationSec;
    this.textObj.setAlpha(Math.min(1, remainingRatio * 1.4));
    return true;
  }

  public onAcquire(): void {
    this.textObj.setActive(true);
    this.textObj.setVisible(true);
  }

  public onRelease(): void {
    this.textObj.setActive(false);
    this.textObj.setVisible(false);
  }
}

/**
 * Pool Zero-GC de Números de Dano Flutuantes (Fase 5).
 */
export class DamageNumberPool {
  private readonly pool: ObjectPool<FloatingDamageItem>;
  private readonly toRelease: FloatingDamageItem[] = [];

  public constructor(
    scene: Phaser.Scene,
    capacity: number = SIMULATION_CONFIG.DAMAGE_TEXT_POOL_CAPACITY,
  ) {
    this.pool = new ObjectPool<FloatingDamageItem>(
      () => new FloatingDamageItem(scene),
      capacity,
      capacity,
    );
  }

  public spawn(x: number, y: number, damage: number, highlight = false): void {
    const item = this.pool.acquire();
    if (!item) {
      return;
    }
    item.configure(x, y, damage, highlight);
  }

  public update(dt: number): void {
    const active = this.pool.getActiveItems();
    this.toRelease.length = 0;

    for (let i = 0; i < active.length; i++) {
      const item = active[i];
      if (!item || !item.active) continue;
      if (!item.update(dt)) {
        this.toRelease.push(item);
      }
    }

    for (let i = 0; i < this.toRelease.length; i++) {
      const item = this.toRelease[i];
      if (item && item.active) {
        this.pool.release(item);
      }
    }
    this.toRelease.length = 0;
  }

  public releaseAll(): void {
    this.pool.releaseAll();
  }
}
