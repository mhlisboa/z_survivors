import { ARENA_DEFAULT, PERSPECTIVE } from '../core/Constants';
import type { ArenaConfig, ObstacleKind, ObstaclePlacementConfig } from '../core/Types';

function createProp(
  id: string,
  kind: ObstacleKind,
  x: number,
  y: number,
  radiusX: number,
  visualWidth: number,
  visualHeight: number,
): ObstaclePlacementConfig {
  return {
    id,
    kind,
    x,
    y,
    footprintRadiusX: radiusX,
    footprintRadiusY: Math.round(radiusX * PERSPECTIVE.GROUND_Y_RATIO),
    visualWidth,
    visualHeight,
  };
}

// O tronco na base é estreito (footprint pequeno nos pés), mas a copa visual é alta e larga.
function createTree(id: string, x: number, y: number): ObstaclePlacementConfig {
  return createProp(id, 'tree', x, y, 11, 48, 64);
}

function createLamp(id: string, x: number, y: number): ObstaclePlacementConfig {
  return createProp(id, 'lamp', x, y, 6, 8, 58);
}

function createRock(id: string, x: number, y: number, radius: number): ObstaclePlacementConfig {
  return createProp(id, 'rock', x, y, radius, radius * 2, radius * 1.4);
}

const W = ARENA_DEFAULT.WIDTH;
const H = ARENA_DEFAULT.HEIGHT;
const cx = W / 2;
const cy = H / 2;

/** Faixa norte ocupada pela fachada da universidade (não caminhável). */
const BUILDING_DEPTH = 220;

/** Praça central: piso de blocos de pedra, fonte e cercas de ferro nos cantos. */
const PLAZA_HALF_WIDTH = 320;
const PLAZA_HALF_HEIGHT = 300;
const FENCE_ARM_LENGTH = 200;
const FENCE_STEP = 20;
const FENCE_POST_RADIUS = 10;

/**
 * Cercas de ferro em "L" nos 4 cantos da praça. Cada segmento é um footprint colidível;
 * visualWidth/visualHeight definem a orientação do segmento (horizontal ou vertical).
 */
function createPlazaFences(): ObstaclePlacementConfig[] {
  const fences: ObstaclePlacementConfig[] = [];
  const signs: readonly (readonly [number, number, string])[] = [
    [-1, -1, 'nw'],
    [1, -1, 'ne'],
    [-1, 1, 'sw'],
    [1, 1, 'se'],
  ];
  const steps = Math.round(FENCE_ARM_LENGTH / FENCE_STEP);
  for (const [sx, sy, tag] of signs) {
    for (let i = 0; i <= steps; i++) {
      fences.push(
        createProp(
          `fence_${tag}_h${i}`,
          'fence',
          cx + sx * (PLAZA_HALF_WIDTH - i * FENCE_STEP),
          cy + sy * PLAZA_HALF_HEIGHT,
          FENCE_POST_RADIUS,
          FENCE_STEP,
          2,
        ),
      );
    }
    for (let j = 0; j <= steps; j++) {
      fences.push(
        createProp(
          `fence_${tag}_v${j}`,
          'fence',
          cx + sx * PLAZA_HALF_WIDTH,
          cy + sy * (PLAZA_HALF_HEIGHT - j * FENCE_STEP),
          FENCE_POST_RADIUS,
          2,
          FENCE_STEP,
        ),
      );
    }
  }
  return fences;
}

export const MVP_ARENA_CONFIG: ArenaConfig = {
  id: 'arena_college_front_yard',
  name: 'Praça do College',
  width: W,
  height: H,
  wallThickness: ARENA_DEFAULT.WALL_THICKNESS,
  northWallDepth: BUILDING_DEPTH,
  plaza: {
    centerX: cx,
    centerY: cy,
    halfWidth: PLAZA_HALF_WIDTH,
    halfHeight: PLAZA_HALF_HEIGHT,
  },
  // A fonte ocupa o centro da praça; o jogador começa logo ao sul dela.
  playerStart: { x: cx, y: cy + 130 },
  obstacles: [
    // Fonte central
    createProp('plaza_fountain', 'fountain', cx, cy, 48, 104, 34),

    // Cercas de ferro da praça (L nos quatro cantos)
    ...createPlazaFences(),

    // Postes de luz: cantos da fachada, quatro ao redor da praça, um no canto sudeste e um ao sul
    createLamp('lamp_building_w', 110, BUILDING_DEPTH + 18),
    createLamp('lamp_building_e', W - 110, BUILDING_DEPTH + 18),
    createLamp('lamp_plaza_nw', cx - 380, cy - 285),
    createLamp('lamp_plaza_ne', cx + 380, cy - 285),
    createLamp('lamp_plaza_sw', cx - 380, cy + 285),
    createLamp('lamp_plaza_se', cx + 380, cy + 285),
    createLamp('lamp_corner_se', W - 120, H - 150),
    createLamp('lamp_south_center', cx, 1350),

    // Árvores espalhadas pelo gramado
    createTree('tree_n_left', 760, 390),
    createTree('tree_n_right', 1130, 380),
    createTree('tree_w_upper', 240, 530),
    createTree('tree_e_upper', 1540, 520),
    createTree('tree_w_lower', 240, 1150),
    createTree('tree_e_lower', 1600, 1090),

    // Pedras: grupo nordeste e grupo sudeste
    createRock('rock_ne_1', 1740, 380, 8),
    createRock('rock_ne_2', 1778, 404, 6),
    createRock('rock_ne_3', 1728, 424, 12),
    createRock('rock_se_1', 1415, 1300, 8),
    createRock('rock_se_2', 1420, 1372, 12),
    createRock('rock_se_3', 1560, 1398, 12),
  ],
} as const;
