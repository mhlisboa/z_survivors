import type { EnemyRole, Vector2D } from '../core/Types';

/**
 * Funções matemáticas puras do Sistema de Combate (Fases 3 a 5).
 * Isoladas de dependências do Phaser para testes unitários determinísticos.
 */

const MIN_COOLDOWN_SEC = 0.06;

/**
 * Calcula o dano efetivo causado por um ataque após aplicar o multiplicador de poder do jogador.
 * Sempre retorna pelo menos 1 de dano inteiro arredondado.
 */
export function calculateEffectiveDamage(baseDamage: number, damageMultiplier: number): number {
  const safeMult = Math.max(0.1, damageMultiplier);
  return Math.max(1, Math.round(baseDamage * safeMult));
}

/**
 * Calcula o tempo de recarga (cooldown) efetivo da arma em segundos.
 * Ex: baseCooldown = 0.5s com attackSpeedMultiplier = 2.0 -> 0.25s.
 */
export function calculateEffectiveCooldown(
  baseCooldownSec: number,
  attackSpeedMultiplier: number,
): number {
  const safeSpeed = Math.max(0.1, attackSpeedMultiplier);
  return Math.max(MIN_COOLDOWN_SEC, baseCooldownSec / safeSpeed);
}

/**
 * Calcula o deslocamento de recuo (knockback) efetivo considerando a resistência do inimigo (0.0 a 1.0).
 */
export function calculateEffectiveKnockback(
  knockbackForce: number,
  knockbackResistance: number,
): number {
  const clampedRes = Math.max(0, Math.min(1, knockbackResistance));
  return Math.max(0, knockbackForce * (1 - clampedRes));
}

/**
 * Calcula o ângulo de disparo individual quando a arma dispara múltiplos projéteis em leque.
 */
export function computeProjectileSpreadAngle(
  baseAngleRad: number,
  projectileIndex: number,
  totalProjectiles: number,
  spreadStepRad: number,
): number {
  if (totalProjectiles <= 1) {
    return baseAngleRad;
  }
  const centerIndex = (totalProjectiles - 1) * 0.5;
  return baseAngleRad + (projectileIndex - centerIndex) * spreadStepRad;
}

/**
 * Calcula a posição no plano do chão para uma habilidade orbital em elipse 3/4 (2.5D).
 */
export function computeEllipticalOrbitPoint(
  centerX: number,
  centerY: number,
  radiusX: number,
  radiusY: number,
  angleRad: number,
): Vector2D {
  return {
    x: centerX + Math.cos(angleRad) * radiusX,
    y: centerY + Math.sin(angleRad) * radiusY,
  };
}

/**
 * Verifica colisão rápida entre dois círculos no plano lógico do chão.
 */
export function checkGroundCircleOverlap(
  ax: number,
  ay: number,
  aRadius: number,
  bx: number,
  by: number,
  bRadius: number,
): boolean {
  const dx = ax - bx;
  const dy = ay - by;
  const combinedRadius = aRadius + bRadius;
  return dx * dx + dy * dy <= combinedRadius * combinedRadius;
}

/**
 * Calcula a quantidade total de projéteis para qualquer arma que utilize projéteis.
 * Soma os projéteis base da arma com o bônus global de projéteis do jogador (temporários + permanentes).
 */
export function calculateWeaponProjectileCount(
  baseProjectileCount: number,
  bonusProjectiles: number,
): number {
  if (baseProjectileCount <= 0) {
    return 0;
  }
  return Math.max(1, Math.floor(baseProjectileCount) + Math.max(0, Math.floor(bonusProjectiles)));
}

/**
 * Calcula a recompensa base de DNA concedida ao abater inimigos especiais (Elites, Mini-Boss e Boss Final).
 * O valor retornado é escalado pelo `difficultyMultiplier` em `Player.addDna`.
 */
export function calculateRoleKillDnaReward(role: EnemyRole): number {
  switch (role) {
    case 'elite':
      return 4;
    case 'miniboss':
      return 20;
    case 'final_boss':
      return 60;
    default:
      return 0;
  }
}

/**
 * Calcula o bônus base de DNA concedido ao encerrar a partida por tempo sobrevivido (a cada 30s)
 * e volume de abates (a cada 60 inimigos derrotados).
 */
export function calculateMatchCompletionDnaReward(
  elapsedSec: number,
  killCount: number,
): number {
  const timeBonus = Math.floor(Math.max(0, elapsedSec) / 30);
  const killBonus = Math.floor(Math.max(0, killCount) / 60);
  return timeBonus + killBonus;
}

export interface ClusterTargetPoint {
  readonly x: number;
  readonly y: number;
  readonly count: number;
}

/**
 * Encontra o ponto central da maior concentração (cluster) de inimigos próximos dentro de `maxTargetRange`.
 * Em caso de empate na quantidade de inimigos no cluster, prioriza o cluster mais próximo do jogador.
 */
export function findDensestEnemyClusterTarget(
  originX: number,
  originY: number,
  candidates: readonly { readonly x: number; readonly y: number; readonly active?: boolean }[],
  maxTargetRange: number,
  clusterRadius: number,
): ClusterTargetPoint | null {
  const maxRangeSq = maxTargetRange * maxTargetRange;
  const clusterRadiusSq = clusterRadius * clusterRadius;
  const maxSamples = Math.min(candidates.length, 64);

  let bestCount = 0;
  let bestDistSq = Number.POSITIVE_INFINITY;
  let bestX = 0;
  let bestY = 0;

  for (let i = 0; i < maxSamples; i++) {
    const center = candidates[i];
    if (!center || center.active === false) continue;

    const dxOrigin = center.x - originX;
    const dyOrigin = center.y - originY;
    const distOriginSq = dxOrigin * dxOrigin + dyOrigin * dyOrigin;
    if (distOriginSq > maxRangeSq) {
      continue;
    }

    let neighborCount = 0;
    let sumX = 0;
    let sumY = 0;

    for (let j = 0; j < candidates.length; j++) {
      const other = candidates[j];
      if (!other || other.active === false) continue;

      const dx = other.x - center.x;
      const dy = other.y - center.y;
      if (dx * dx + dy * dy <= clusterRadiusSq) {
        neighborCount++;
        sumX += other.x;
        sumY += other.y;
      }
    }

    if (
      neighborCount > bestCount ||
      (neighborCount === bestCount && neighborCount > 0 && distOriginSq < bestDistSq)
    ) {
      bestCount = neighborCount;
      bestDistSq = distOriginSq;
      bestX = sumX / neighborCount;
      bestY = sumY / neighborCount;
    }
  }

  if (bestCount <= 0) {
    return null;
  }

  return {
    x: bestX,
    y: bestY,
    count: bestCount,
  };
}
