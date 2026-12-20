/**
 * Interface mínima para qualquer entidade indexável na SpatialHashGrid.
 */
export interface SpatialEntity {
  readonly x: number;
  readonly y: number;
  readonly footprintRadiusX: number;
  readonly active: boolean;
}

/**
 * Grade de Hash Espacial 2D (SpatialHashGrid) otimizada para Zero-GC.
 * Divide a arena em células fixas (ex.: 48x48 px) para consultas de vizinhança em O(1).
 * Reutiliza os arrays internos das células a cada frame sem alocar novos arrays.
 */
export class SpatialHashGrid<T extends SpatialEntity> {
  private readonly cellSize: number;
  private readonly invCellSize: number;
  private readonly cols: number;
  private readonly rows: number;
  private readonly cells: T[][];
  private readonly nonEmptyCellIndices: number[] = [];

  public constructor(worldWidth: number, worldHeight: number, cellSize: number) {
    this.cellSize = Math.max(8, cellSize);
    this.invCellSize = 1 / this.cellSize;
    this.cols = Math.ceil(worldWidth * this.invCellSize) + 1;
    this.rows = Math.ceil(worldHeight * this.invCellSize) + 1;

    const totalCells = this.cols * this.rows;
    this.cells = new Array<T[]>(totalCells);
    for (let i = 0; i < totalCells; i++) {
      this.cells[i] = [];
    }
  }

  /**
   * Limpa apenas as células que receberam entidades no frame anterior (O(K) onde K = células ocupadas).
   */
  public clear(): void {
    for (let i = 0; i < this.nonEmptyCellIndices.length; i++) {
      const cellIndex = this.nonEmptyCellIndices[i];
      if (cellIndex !== undefined) {
        const bucket = this.cells[cellIndex];
        if (bucket) {
          bucket.length = 0;
        }
      }
    }
    this.nonEmptyCellIndices.length = 0;
  }

  public insert(entity: T): void {
    if (!entity.active) {
      return;
    }

    const col = this.clampCol(Math.floor(entity.x * this.invCellSize));
    const row = this.clampRow(Math.floor(entity.y * this.invCellSize));
    const index = row * this.cols + col;
    const bucket = this.cells[index];

    if (bucket) {
      if (bucket.length === 0) {
        this.nonEmptyCellIndices.push(index);
      }
      bucket.push(entity);
    }
  }

  public insertAll(entities: readonly T[]): void {
    for (let i = 0; i < entities.length; i++) {
      const entity = entities[i];
      if (entity) {
        this.insert(entity);
      }
    }
  }

  /**
   * Preenche `outResults` com todas as entidades presentes nas células que cobrem
   * o retângulo delimitador [x - radius, x + radius] x [y - radius, y + radius].
   * Não aloca novos arrays em memória.
   */
  public queryRadius(x: number, y: number, radius: number, outResults: T[]): T[] {
    outResults.length = 0;

    const minCol = this.clampCol(Math.floor((x - radius) * this.invCellSize));
    const maxCol = this.clampCol(Math.floor((x + radius) * this.invCellSize));
    const minRow = this.clampRow(Math.floor((y - radius) * this.invCellSize));
    const maxRow = this.clampRow(Math.floor((y + radius) * this.invCellSize));

    for (let r = minRow; r <= maxRow; r++) {
      const rowOffset = r * this.cols;
      for (let c = minCol; c <= maxCol; c++) {
        const bucket = this.cells[rowOffset + c];
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const item = bucket[i];
          if (item && item.active) {
            outResults.push(item);
          }
        }
      }
    }

    return outResults;
  }

  /**
   * Encontra a entidade ativa mais próxima de (x, y) dentro de `maxRange`.
   */
  public findNearest(x: number, y: number, maxRange: number, scratchBuffer: T[]): T | null {
    this.queryRadius(x, y, maxRange, scratchBuffer);

    let bestEntity: T | null = null;
    let bestDistSq = maxRange * maxRange;

    for (let i = 0; i < scratchBuffer.length; i++) {
      const candidate = scratchBuffer[i];
      if (!candidate || !candidate.active) continue;

      const dx = candidate.x - x;
      const dy = candidate.y - y;
      const distSq = dx * dx + dy * dy;

      if (distSq <= bestDistSq) {
        bestDistSq = distSq;
        bestEntity = candidate;
      }
    }

    return bestEntity;
  }

  private clampCol(col: number): number {
    return col < 0 ? 0 : col >= this.cols ? this.cols - 1 : col;
  }

  private clampRow(row: number): number {
    return row < 0 ? 0 : row >= this.rows ? this.rows - 1 : row;
  }
}
