import { describe, expect, it } from 'vitest';
import {
  calculateEffectiveCooldown,
  calculateEffectiveDamage,
  calculateEffectiveKnockback,
  calculateMatchCompletionDnaReward,
  calculateRoleKillDnaReward,
  checkGroundCircleOverlap,
  computeProjectileSpreadAngle,
  findDensestEnemyClusterTarget,
} from '../src/utils/CombatMath';

describe('CombatMath - Fase 3 (Dano, Cooldown, Knockback e Colisão)', () => {
  describe('calculateEffectiveDamage', () => {
    it('calcula o dano arredondado com multiplicador e garante mínimo de 1', () => {
      expect(calculateEffectiveDamage(14, 1.0)).toBe(14);
      expect(calculateEffectiveDamage(14, 1.5)).toBe(21);
      expect(calculateEffectiveDamage(10, 0)).toBe(1);
    });
  });

  describe('calculateEffectiveCooldown', () => {
    it('reduz o intervalo entre disparos proporcionalmente à velocidade de ataque', () => {
      expect(calculateEffectiveCooldown(0.5, 1.0)).toBeCloseTo(0.5, 5);
      expect(calculateEffectiveCooldown(0.5, 2.0)).toBeCloseTo(0.25, 5);
    });

    it('respeita o piso mínimo de segurança de cooldown (0.06s)', () => {
      expect(calculateEffectiveCooldown(0.2, 100)).toBeCloseTo(0.06, 5);
    });
  });

  describe('calculateEffectiveKnockback', () => {
    it('reduz a força de knockback conforme a resistência do inimigo (Swarm vs Tank)', () => {
      // Diabrete (10% resistência) recebe 90% do knockback
      expect(calculateEffectiveKnockback(100, 0.1)).toBeCloseTo(90, 4);
      // Golem Tanque (70% resistência) recebe apenas 30% do knockback
      expect(calculateEffectiveKnockback(100, 0.7)).toBeCloseTo(30, 4);
      // Imune (100% resistência)
      expect(calculateEffectiveKnockback(100, 1.5)).toBe(0);
    });
  });

  describe('computeProjectileSpreadAngle', () => {
    it('mantém o ângulo central exato quando dispara 1 único projétil', () => {
      expect(computeProjectileSpreadAngle(1.2, 0, 1, 0.2)).toBeCloseTo(1.2, 6);
    });

    it('distribui múltiplos projéteis simetricamente ao redor do ângulo alvo', () => {
      const a0 = computeProjectileSpreadAngle(0, 0, 3, 0.2);
      const a1 = computeProjectileSpreadAngle(0, 1, 3, 0.2);
      const a2 = computeProjectileSpreadAngle(0, 2, 3, 0.2);

      expect(a0).toBeCloseTo(-0.2, 5);
      expect(a1).toBeCloseTo(0.0, 5);
      expect(a2).toBeCloseTo(0.2, 5);
    });
  });

  describe('checkGroundCircleOverlap', () => {
    it('detecta impacto corretamente quando a distância é menor ou igual à soma dos raios', () => {
      expect(checkGroundCircleOverlap(100, 100, 6, 110, 100, 8)).toBe(true);
      expect(checkGroundCircleOverlap(100, 100, 6, 120, 100, 8)).toBe(false);
    });
  });

  describe('Recompensas de DNA em Combate e Fim de Partida (Fase 2.1)', () => {
    it('concede DNA base ao abater Elites (4), Mini-Boss (20) e Boss Final (60), e 0 para mobs normais', () => {
      expect(calculateRoleKillDnaReward('normal')).toBe(0);
      expect(calculateRoleKillDnaReward('elite')).toBe(4);
      expect(calculateRoleKillDnaReward('miniboss')).toBe(20);
      expect(calculateRoleKillDnaReward('final_boss')).toBe(60);
    });

    it('calcula o bônus de DNA de fim de partida por tempo sobrevivido (a cada 30s) e abates (a cada 60)', () => {
      expect(calculateMatchCompletionDnaReward(0, 0)).toBe(0);
      expect(calculateMatchCompletionDnaReward(120, 180)).toBe(4 + 3);
      expect(calculateMatchCompletionDnaReward(600, 900)).toBe(20 + 15);
    });
  });

  describe('findDensestEnemyClusterTarget (Mira da Granada Frag)', () => {
    it('seleciona o centroide da maior concentração de inimigos dentro do alcance', () => {
      const candidates = [
        // 1 inimigo isolado perto do jogador (x=130, y=100)
        { x: 130, y: 100, active: true },
        // Cluster denso de 4 inimigos a leste (x~260, y~100)
        { x: 250, y: 95, active: true },
        { x: 260, y: 100, active: true },
        { x: 270, y: 105, active: true },
        { x: 260, y: 90, active: true },
        // Cluster ainda maior mas fora do alcance (x=900, y=900)
        { x: 900, y: 900, active: true },
        { x: 905, y: 900, active: true },
        { x: 910, y: 900, active: true },
        { x: 915, y: 900, active: true },
        { x: 920, y: 900, active: true },
      ];

      const cluster = findDensestEnemyClusterTarget(100, 100, candidates, 250, 60);
      expect(cluster).not.toBeNull();
      expect(cluster!.count).toBe(4);
      expect(cluster!.x).toBeCloseTo(260, 0);
      expect(cluster!.y).toBeCloseTo(97.5, 1);
    });

    it('retorna null quando não há inimigos ativos dentro do alcance máximo', () => {
      const farCandidates = [{ x: 600, y: 600, active: true }];
      expect(findDensestEnemyClusterTarget(100, 100, farCandidates, 250, 80)).toBeNull();
    });
  });
});
