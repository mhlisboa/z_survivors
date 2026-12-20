import { PERSPECTIVE, SIMULATION_CONFIG } from '../core/Constants';
import type { ArenaConfig, EllipticalFootprint } from '../core/Types';
import type { Enemy } from '../entities/Enemy';
import {
  clampFootprintToArena,
  resolveFootprintObstacleCollision,
} from '../utils/MathUtils';
import type { SpatialHashGrid } from './SpatialHashGrid';

/**
 * Sistema de Movimentação e IA de Horda (Fase 2):
 * - Indexa todos os inimigos ativos na SpatialHashGrid a cada frame (Zero-GC).
 * - Calcula vetor de perseguição em direção aos pés do jogador.
 * - Aplica força de separação suave (boids separation) consultando apenas células vizinhas na grade,
 *   impedindo que centenas de inimigos colapsem em um único pixel.
 * - Resolve colisão contra a base dos obstáculos 3/4 e limites da arena.
 */
export class EnemyMovementSystem {
  private readonly spatialGrid: SpatialHashGrid<Enemy>;
  private readonly neighborScratch: Enemy[] = [];

  public constructor(spatialGrid: SpatialHashGrid<Enemy>) {
    this.spatialGrid = spatialGrid;
  }

  public update(
    dt: number,
    enemies: readonly Enemy[],
    targetX: number,
    targetY: number,
    arena: ArenaConfig,
    obstacles: readonly EllipticalFootprint[],
  ): void {
    // 1. Reconstrói o índice espacial para o frame atual (O(N), zero alocação)
    this.spatialGrid.clear();
    this.spatialGrid.insertAll(enemies);

    const invPerspectiveY = 1 / PERSPECTIVE.GROUND_Y_RATIO;

    // 2. Atualiza cada inimigo ativo
    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      if (!enemy || !enemy.active) continue;

      // Vetor em direção ao jogador
      const toPlayerX = targetX - enemy.x;
      const toPlayerY = targetY - enemy.y;
      const distToPlayerSq = toPlayerX * toPlayerX + toPlayerY * toPlayerY;

      let seekX = 0;
      let seekY = 0;
      if (distToPlayerSq > 4) {
        const invDist = 1 / Math.sqrt(distToPlayerSq);
        seekX = toPlayerX * invDist;
        seekY = toPlayerY * invDist;
      }

      // Força de separação suave contra vizinhos imediatos usando SpatialHashGrid
      const queryRadius = enemy.footprintRadiusX * 2.5;
      this.spatialGrid.queryRadius(enemy.x, enemy.y, queryRadius, this.neighborScratch);

      let sepX = 0;
      let sepY = 0;

      for (let j = 0; j < this.neighborScratch.length; j++) {
        const other = this.neighborScratch[j];
        if (!other || other === enemy || !other.active) continue;

        const dx = enemy.x - other.x;
        // Compensa a proporção elíptica 3/4 no eixo Y
        const dy = (enemy.y - other.y) * invPerspectiveY;
        const minDesiredDist = enemy.footprintRadiusX + other.footprintRadiusX + 2;
        const distSq = dx * dx + dy * dy;

        if (distSq > 0 && distSq < minDesiredDist * minDesiredDist) {
          const dist = Math.sqrt(distSq);
          const overlapRatio = (minDesiredDist - dist) / minDesiredDist;
          sepX += (dx / dist) * overlapRatio;
          sepY += (dy / dist) * overlapRatio * PERSPECTIVE.GROUND_Y_RATIO;
        } else if (distSq === 0 && enemy.poolActiveIndex > other.poolActiveIndex) {
          // Desempate determinístico caso nasçam na mesma coordenada exata
          sepX += 0.5;
        }
      }

      const velocityX =
        seekX * enemy.moveSpeed + sepX * SIMULATION_CONFIG.SEPARATION_STRENGTH;
      const velocityY =
        seekY * enemy.moveSpeed + sepY * SIMULATION_CONFIG.SEPARATION_STRENGTH;

      const kb = enemy.consumeKnockbackDisplacement(dt);
      let nextX = enemy.x + velocityX * dt + kb.dx;
      let nextY = enemy.y + velocityY * dt + kb.dy;

      // Colisão de footprint contra pilares/árvores próximos
      for (let k = 0; k < obstacles.length; k++) {
        const obs = obstacles[k];
        if (!obs) continue;
        // Early-out rápido por bounding box antes da matemática elíptica
        if (
          Math.abs(nextX - obs.x) > obs.radiusX + enemy.footprintRadiusX + 2 ||
          Math.abs(nextY - obs.y) > obs.radiusY + enemy.footprintRadiusY + 2
        ) {
          continue;
        }
        const resolved = resolveFootprintObstacleCollision(
          nextX,
          nextY,
          enemy.footprintRadiusX,
          enemy.footprintRadiusY,
          obs,
        );
        nextX = resolved.x;
        nextY = resolved.y;
      }

      // Restrição aos muros da arena
      const clamped = clampFootprintToArena(
        nextX,
        nextY,
        enemy.footprintRadiusX,
        enemy.footprintRadiusY,
        arena.width,
        arena.height,
        arena.wallThickness,
        arena.northWallDepth ?? arena.wallThickness,
      );

      enemy.x = clamped.x;
      enemy.y = clamped.y;
      enemy.advanceAnimation(dt, seekX);
      enemy.syncVisualPosition();
    }
  }
}
