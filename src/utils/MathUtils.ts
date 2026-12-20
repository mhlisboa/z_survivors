import { DEPTH_LAYER } from '../core/Constants';
import type { EllipticalFootprint, Vector2D } from '../core/Types';

/**
 * Normaliza um vetor 2D para garantir velocidade idêntica em movimentos ortogonais e diagonais.
 * Se o vetor tiver comprimento zero, retorna { x: 0, y: 0 }.
 */
export function normalizeVector(vx: number, vy: number): Vector2D {
  const lengthSq = vx * vx + vy * vy;
  if (lengthSq === 0) {
    return { x: 0, y: 0 };
  }
  if (Math.abs(lengthSq - 1) < 1e-6) {
    return { x: vx, y: vy };
  }
  const invLength = 1 / Math.sqrt(lengthSq);
  return {
    x: vx * invLength,
    y: vy * invLength,
  };
}

/**
 * Calcula a profundidade de renderização (Y-Sorting) para qualquer entidade no plano do chão.
 * Entidades mais ao sul (maior Y) possuem maior depth e são desenhadas na frente.
 */
export function calculateWorldDepth(footY: number, zPriorityOffset = 0): number {
  return DEPTH_LAYER.WORLD_BASE + footY + zPriorityOffset;
}

/**
 * Restringe a posição dos pés (footprint) dentro dos limites internos caminháveis da arena.
 */
export function clampFootprintToArena(
  x: number,
  y: number,
  footprintRadiusX: number,
  footprintRadiusY: number,
  arenaWidth: number,
  arenaHeight: number,
  wallThickness: number,
  northWallThickness: number = wallThickness,
): Vector2D {
  const minX = wallThickness + footprintRadiusX;
  const maxX = arenaWidth - wallThickness - footprintRadiusX;
  const minY = northWallThickness + footprintRadiusY;
  const maxY = arenaHeight - wallThickness - footprintRadiusY;

  return {
    x: Math.max(minX, Math.min(maxX, x)),
    y: Math.max(minY, Math.min(maxY, y)),
  };
}

/**
 * Resolve colisão suave (deslizante) entre o footprint elíptico de uma entidade móvel (ex: pés do jogador)
 * e o footprint elíptico estático da base de um obstáculo 3/4 (ex: pilar ou tronco de árvore).
 *
 * Transforma o espaço da soma das elipses em um círculo unitário para empurrar a entidade
 * apenas pela superfície da base, permitindo que a cabeça/corpo se sobreponham visualmente (2.5D).
 */
export function resolveFootprintObstacleCollision(
  moverX: number,
  moverY: number,
  moverRadiusX: number,
  moverRadiusY: number,
  obstacle: EllipticalFootprint,
): Vector2D {
  const combinedRadiusX = moverRadiusX + obstacle.radiusX;
  const combinedRadiusY = moverRadiusY + obstacle.radiusY;

  if (combinedRadiusX <= 0 || combinedRadiusY <= 0) {
    return { x: moverX, y: moverY };
  }

  const dx = moverX - obstacle.x;
  const dy = moverY - obstacle.y;

  // Normaliza para o espaço da elipse combinada
  const nx = dx / combinedRadiusX;
  const ny = dy / combinedRadiusY;
  const distSq = nx * nx + ny * ny;

  // Sem penetração
  if (distSq >= 1) {
    return { x: moverX, y: moverY };
  }

  // Caso degenerado: centros exatamente iguais (empurra para o sul)
  if (distSq < 1e-8) {
    return {
      x: obstacle.x,
      y: obstacle.y + combinedRadiusY,
    };
  }

  const dist = Math.sqrt(distSq);
  const unitX = nx / dist;
  const unitY = ny / dist;

  return {
    x: obstacle.x + unitX * combinedRadiusX,
    y: obstacle.y + unitY * combinedRadiusY,
  };
}
