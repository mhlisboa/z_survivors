import { describe, expect, it } from 'vitest';
import { SpatialHashGrid, type SpatialEntity } from '../src/systems/SpatialHashGrid';

interface TestBody extends SpatialEntity {
  id: number;
  x: number;
  y: number;
  footprintRadiusX: number;
  active: boolean;
}

describe('SpatialHashGrid - Fase 2 (Indexação e Consulta O(1))', () => {
  it('insere entidades e consulta apenas a vizinhança dentro do raio solicitado', () => {
    const grid = new SpatialHashGrid<TestBody>(1600, 1200, 48);
    const b1: TestBody = { id: 1, x: 200, y: 200, footprintRadiusX: 8, active: true };
    const b2: TestBody = { id: 2, x: 215, y: 210, footprintRadiusX: 8, active: true };
    const bFar: TestBody = { id: 3, x: 900, y: 800, footprintRadiusX: 8, active: true };
    const bInactive: TestBody = { id: 4, x: 202, y: 202, footprintRadiusX: 8, active: false };

    grid.insertAll([b1, b2, bFar, bInactive]);

    const results: TestBody[] = [];
    grid.queryRadius(200, 200, 32, results);

    expect(results).toContain(b1);
    expect(results).toContain(b2);
    expect(results).not.toContain(bFar);
    expect(results).not.toContain(bInactive);
  });

  it('encontra a entidade ativa mais próxima com findNearest', () => {
    const grid = new SpatialHashGrid<TestBody>(1600, 1200, 48);
    const near: TestBody = { id: 1, x: 510, y: 500, footprintRadiusX: 8, active: true };
    const mid: TestBody = { id: 2, x: 540, y: 500, footprintRadiusX: 8, active: true };
    const far: TestBody = { id: 3, x: 700, y: 500, footprintRadiusX: 8, active: true };

    grid.insertAll([far, mid, near]);

    const scratch: TestBody[] = [];
    const closest = grid.findNearest(500, 500, 100, scratch);
    expect(closest).toBe(near);
  });

  it('limpa as células ocupadas com clear() sem vazar referências do frame anterior', () => {
    const grid = new SpatialHashGrid<TestBody>(1600, 1200, 48);
    const body: TestBody = { id: 1, x: 300, y: 300, footprintRadiusX: 8, active: true };

    grid.insert(body);
    const scratch: TestBody[] = [];
    expect(grid.queryRadius(300, 300, 24, scratch).length).toBe(1);

    grid.clear();
    expect(grid.queryRadius(300, 300, 24, scratch).length).toBe(0);
  });
});
