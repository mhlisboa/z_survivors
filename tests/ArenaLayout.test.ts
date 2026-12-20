import { describe, expect, it } from 'vitest';
import { MVP_ARENA_CONFIG } from '../src/data/arena.data';

describe('Arena - Praça do College (Fase 1-1)', () => {
  const arena = MVP_ARENA_CONFIG;
  const northDepth = arena.northWallDepth ?? arena.wallThickness;

  it('é maior que o mapa anterior (1600x1200) e reserva a faixa norte para a fachada', () => {
    expect(arena.width).toBeGreaterThan(1600);
    expect(arena.height).toBeGreaterThan(1200);
    expect(northDepth).toBeGreaterThan(arena.wallThickness);
  });

  it('contém todos os elementos do layout: fonte, cercas, postes, árvores e pedras', () => {
    const count = (kind: string): number => arena.obstacles.filter((o) => o.kind === kind).length;
    expect(count('fountain')).toBe(1);
    expect(count('lamp')).toBe(8);
    expect(count('tree')).toBe(6);
    expect(count('rock')).toBe(6);
    expect(count('fence')).toBeGreaterThan(0);
    expect(arena.plaza).toBeDefined();
  });

  it('mantém todos os obstáculos dentro da área caminhável', () => {
    for (const o of arena.obstacles) {
      expect(o.x - o.footprintRadiusX).toBeGreaterThanOrEqual(arena.wallThickness);
      expect(o.x + o.footprintRadiusX).toBeLessThanOrEqual(arena.width - arena.wallThickness);
      expect(o.y - o.footprintRadiusY).toBeGreaterThanOrEqual(northDepth);
      expect(o.y + o.footprintRadiusY).toBeLessThanOrEqual(arena.height - arena.wallThickness);
    }
  });

  it('posiciona o jogador fora de qualquer footprint de obstáculo', () => {
    const start = arena.playerStart ?? { x: arena.width / 2, y: arena.height / 2 };
    for (const o of arena.obstacles) {
      const nx = (start.x - o.x) / (o.footprintRadiusX + 14);
      const ny = (start.y - o.y) / (o.footprintRadiusY + 10);
      expect(nx * nx + ny * ny).toBeGreaterThan(1);
    }
  });
});
