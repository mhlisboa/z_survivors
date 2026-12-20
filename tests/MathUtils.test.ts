import { describe, expect, it } from 'vitest';
import { DEPTH_LAYER } from '../src/core/Constants';
import type { EllipticalFootprint } from '../src/core/Types';
import {
  calculateWorldDepth,
  clampFootprintToArena,
  normalizeVector,
  resolveFootprintObstacleCollision,
} from '../src/utils/MathUtils';

describe('MathUtils - Fase 1 (Movimentação 3/4, Y-Sorting e Footprints)', () => {
  describe('normalizeVector', () => {
    it('retorna (0, 0) para vetor nulo', () => {
      const res = normalizeVector(0, 0);
      expect(res.x).toBe(0);
      expect(res.y).toBe(0);
    });

    it('mantém comprimento unitário em direções cardeais', () => {
      const right = normalizeVector(1, 0);
      expect(right.x).toBeCloseTo(1, 5);
      expect(right.y).toBeCloseTo(0, 5);

      const up = normalizeVector(0, -1);
      expect(up.x).toBeCloseTo(0, 5);
      expect(up.y).toBeCloseTo(-1, 5);
    });

    it('normaliza movimento diagonal impedindo ganho de velocidade extra (raiz de 2)', () => {
      const diag = normalizeVector(1, 1);
      const magnitude = Math.hypot(diag.x, diag.y);
      expect(magnitude).toBeCloseTo(1.0, 6);
      expect(diag.x).toBeCloseTo(Math.SQRT1_2, 5);
      expect(diag.y).toBeCloseTo(Math.SQRT1_2, 5);
    });
  });

  describe('calculateWorldDepth (Y-Sorting)', () => {
    it('garante que entidades mais ao sul (maior Y) tenham depth maior que entidades ao norte', () => {
      const obstacleY = 500;
      const playerNorthY = 485; // Jogador atrás do pilar/copa
      const playerSouthY = 515; // Jogador na frente do pilar/tronco

      const obstacleDepth = calculateWorldDepth(obstacleY);
      const northDepth = calculateWorldDepth(playerNorthY);
      const southDepth = calculateWorldDepth(playerSouthY);

      expect(obstacleDepth).toBe(DEPTH_LAYER.WORLD_BASE + 500);
      expect(northDepth).toBeLessThan(obstacleDepth);
      expect(southDepth).toBeGreaterThan(obstacleDepth);
    });
  });

  describe('clampFootprintToArena', () => {
    it('restringe o footprint dentro da espessura das muralhas da arena', () => {
      const clampedTopLeft = clampFootprintToArena(5, 5, 10, 8, 1600, 1200, 32);
      expect(clampedTopLeft.x).toBe(42); // 32 + 10
      expect(clampedTopLeft.y).toBe(40); // 32 + 8

      const clampedBottomRight = clampFootprintToArena(1595, 1195, 10, 8, 1600, 1200, 32);
      expect(clampedBottomRight.x).toBe(1558); // 1600 - 32 - 10
      expect(clampedBottomRight.y).toBe(1160); // 1200 - 32 - 8
    });
  });

  describe('resolveFootprintObstacleCollision', () => {
    const pillarFootprint: EllipticalFootprint = {
      x: 400,
      y: 300,
      radiusX: 14,
      radiusY: 10,
    };

    it('não altera a posição quando o jogador está fora do footprint da base do obstáculo', () => {
      const pos = resolveFootprintObstacleCollision(450, 300, 9, 7, pillarFootprint);
      expect(pos.x).toBe(450);
      expect(pos.y).toBe(300);
    });

    it('empurra suavemente os pés do jogador para fora da borda elíptica quando há penetração', () => {
      // Raio X combinado = 9 + 14 = 23. Testando em x = 415 (penetração de 8px pela direita)
      const pos = resolveFootprintObstacleCollision(415, 300, 9, 7, pillarFootprint);
      expect(pos.x).toBeCloseTo(423, 4);
      expect(pos.y).toBeCloseTo(300, 4);
    });

    it('permite aproximação vertical mais estreita devido à perspectiva 3/4 (radiusY < radiusX)', () => {
      // Raio Y combinado = 7 + 10 = 17. A 18px ao norte (y = 282), o jogador NÃO colide com a base,
      // permitindo que seu corpo passe visualmente atrás da copa/topo do obstáculo!
      const posNorth = resolveFootprintObstacleCollision(400, 282, 9, 7, pillarFootprint);
      expect(posNorth.x).toBe(400);
      expect(posNorth.y).toBe(282);
    });
  });
});
