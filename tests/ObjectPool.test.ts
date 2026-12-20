import { describe, expect, it } from 'vitest';
import { ObjectPool, type PoolableItem } from '../src/pools/ObjectPool';

class MockPoolEntity implements PoolableItem {
  public poolActiveIndex = -1;
  public active = false;
  public acquireCalls = 0;
  public releaseCalls = 0;

  public onAcquire(): void {
    this.acquireCalls++;
  }

  public onRelease(): void {
    this.releaseCalls++;
  }
}

describe('ObjectPool - Fase 2 (Zero-GC & Swap-and-Pop O(1))', () => {
  it('pré-aloca a capacidade inicial sem ativar os itens', () => {
    const pool = new ObjectPool(() => new MockPoolEntity(), 50, 100);
    expect(pool.getTotalCreated()).toBe(50);
    expect(pool.getActiveCount()).toBe(0);
    expect(pool.getFreeCount()).toBe(50);
  });

  it('adquire e recicla instâncias mantendo integridade dos índices swap-and-pop', () => {
    const pool = new ObjectPool(() => new MockPoolEntity(), 5, 5);

    const a = pool.acquire()!;
    const b = pool.acquire()!;
    const c = pool.acquire()!;

    expect(pool.getActiveCount()).toBe(3);
    expect(a.poolActiveIndex).toBe(0);
    expect(b.poolActiveIndex).toBe(1);
    expect(c.poolActiveIndex).toBe(2);

    // Remove o primeiro item ('a'): 'c' deve assumir o índice 0 via swap-and-pop O(1)
    pool.release(a);
    expect(pool.getActiveCount()).toBe(2);
    expect(a.active).toBe(false);
    expect(a.poolActiveIndex).toBe(-1);
    expect(c.poolActiveIndex).toBe(0);
    expect(b.poolActiveIndex).toBe(1);

    // Re-adquire sem criar novas instâncias na memória (Zero-GC)
    const reused = pool.acquire()!;
    expect(reused).toBe(a);
    expect(pool.getTotalCreated()).toBe(5);
  });

  it('respeita o limite máximo de capacidade retornando null quando esgotado', () => {
    const pool = new ObjectPool(() => new MockPoolEntity(), 2, 3);
    expect(pool.acquire()).not.toBeNull();
    expect(pool.acquire()).not.toBeNull();
    expect(pool.acquire()).not.toBeNull();
    expect(pool.acquire()).toBeNull();
    expect(pool.getTotalCreated()).toBe(3);
  });

  it('releaseAll devolve todos os itens ativos para a fila livre', () => {
    const pool = new ObjectPool(() => new MockPoolEntity(), 10, 10);
    for (let i = 0; i < 8; i++) {
      pool.acquire();
    }
    expect(pool.getActiveCount()).toBe(8);

    pool.releaseAll();
    expect(pool.getActiveCount()).toBe(0);
    expect(pool.getFreeCount()).toBe(10);
  });
});
