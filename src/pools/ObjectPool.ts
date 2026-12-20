/**
 * Contrato obrigatório para itens gerenciados por ObjectPool.
 */
export interface PoolableItem {
  /** Índice interno na lista de itens ativos para remoção swap-and-pop em O(1) */
  poolActiveIndex: number;
  active: boolean;
  onAcquire(): void;
  onRelease(): void;
}

/**
 * Gerenciador genérico de Object Pooling (Zero-GC em runtime).
 * - Pré-aloca instâncias durante a inicialização da cena.
 * - Usa remoção swap-and-pop em O(1) ao devolver objetos ao pool.
 */
export class ObjectPool<T extends PoolableItem> {
  private readonly freeList: T[] = [];
  private readonly activeList: T[] = [];
  private readonly factory: () => T;
  private readonly maxCapacity: number;
  private totalCreated = 0;

  public constructor(factory: () => T, initialCapacity: number, maxCapacity = initialCapacity * 2) {
    this.factory = factory;
    this.maxCapacity = Math.max(initialCapacity, maxCapacity);
    this.preallocate(initialCapacity);
  }

  public preallocate(count: number): void {
    for (let i = 0; i < count; i++) {
      if (this.totalCreated >= this.maxCapacity) {
        break;
      }
      const item = this.factory();
      item.active = false;
      item.poolActiveIndex = -1;
      item.onRelease();
      this.freeList.push(item);
      this.totalCreated++;
    }
  }

  public acquire(): T | null {
    let item = this.freeList.pop();
    if (!item) {
      if (this.totalCreated >= this.maxCapacity) {
        return null;
      }
      item = this.factory();
      this.totalCreated++;
    }

    item.active = true;
    item.poolActiveIndex = this.activeList.length;
    this.activeList.push(item);
    item.onAcquire();
    return item;
  }

  public release(item: T): void {
    if (!item.active || item.poolActiveIndex < 0) {
      return;
    }

    const index = item.poolActiveIndex;
    const lastIndex = this.activeList.length - 1;

    if (index !== lastIndex) {
      const lastItem = this.activeList[lastIndex];
      if (lastItem) {
        this.activeList[index] = lastItem;
        lastItem.poolActiveIndex = index;
      }
    }

    this.activeList.pop();
    item.active = false;
    item.poolActiveIndex = -1;
    item.onRelease();
    this.freeList.push(item);
  }

  public releaseAll(): void {
    while (this.activeList.length > 0) {
      const item = this.activeList.pop();
      if (item) {
        item.active = false;
        item.poolActiveIndex = -1;
        item.onRelease();
        this.freeList.push(item);
      }
    }
  }

  public getActiveItems(): readonly T[] {
    return this.activeList;
  }

  public getActiveCount(): number {
    return this.activeList.length;
  }

  public getFreeCount(): number {
    return this.freeList.length;
  }

  public getTotalCreated(): number {
    return this.totalCreated;
  }
}
