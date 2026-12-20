import { TEXTURE_KEYS } from '../core/Constants';
import type { EnemyArchetypeId, EnemyConfig } from '../core/Types';

/**
 * Catálogo Data-Driven de inimigos (MVP + Expansão Fase 5):
 * 1. Diabrete Sombrio (Rápido/Frágil - enxame).
 * 2. Golem de Obsidiana (Tanque/Forte - alta vida e resistência a knockback).
 * 3. Espectro Etéreo (Assassino Veloz - surge em ondas intermediárias/avançadas).
 * 4. Arconte Abissal (Elite / Mini-Boss - alto HP, grande silhueta 3/4 e gema dourada de XP).
 */
export const ENEMIES_CATALOG: Readonly<Record<EnemyArchetypeId, EnemyConfig>> = {
  enemy_swarm_imp: {
    id: 'enemy_swarm_imp',
    name: 'Zumbi Pútrido',
    maxHp: 20,
    moveSpeed: 86,
    contactDamage: 8,
    xpValue: 1,
    footprintRadius: 7,
    visualWidth: 20,
    visualHeight: 24,
    textureFrame1: TEXTURE_KEYS.ENEMY_SWARM_1,
    textureFrame2: TEXTURE_KEYS.ENEMY_SWARM_2,
    animFrameDuration: 0.12,
    knockbackResistance: 0.1,
  },
  enemy_tank_golem: {
    id: 'enemy_tank_golem',
    name: 'Zumbi Balofo',
    maxHp: 95,
    moveSpeed: 48,
    contactDamage: 18,
    xpValue: 5,
    footprintRadius: 12,
    visualWidth: 32,
    visualHeight: 40,
    textureFrame1: TEXTURE_KEYS.ENEMY_TANK_1,
    textureFrame2: TEXTURE_KEYS.ENEMY_TANK_2,
    animFrameDuration: 0.22,
    knockbackResistance: 0.7,
  },
  enemy_wraith_swift: {
    id: 'enemy_wraith_swift',
    name: 'Fantasma Rastejante',
    maxHp: 38,
    moveSpeed: 108,
    contactDamage: 12,
    xpValue: 3,
    footprintRadius: 8,
    visualWidth: 22,
    visualHeight: 28,
    textureFrame1: TEXTURE_KEYS.ENEMY_WRAITH_1,
    textureFrame2: TEXTURE_KEYS.ENEMY_WRAITH_2,
    animFrameDuration: 0.11,
    knockbackResistance: 0.25,
  },
  enemy_elite_warlord: {
    id: 'enemy_elite_warlord',
    name: 'Zumbi Armadurado (Elite)',
    maxHp: 320,
    moveSpeed: 58,
    contactDamage: 28,
    xpValue: 20,
    footprintRadius: 15,
    visualWidth: 38,
    visualHeight: 48,
    textureFrame1: TEXTURE_KEYS.ENEMY_ELITE_1,
    textureFrame2: TEXTURE_KEYS.ENEMY_ELITE_2,
    animFrameDuration: 0.2,
    knockbackResistance: 0.85,
  },
  enemy_miniboss_champion: {
    id: 'enemy_miniboss_champion',
    name: 'Guardião Colosso',
    maxHp: 2600,
    moveSpeed: 54,
    contactDamage: 35,
    xpValue: 80,
    footprintRadius: 19,
    visualWidth: 44,
    visualHeight: 54,
    textureFrame1: TEXTURE_KEYS.ENEMY_MINIBOSS_1,
    textureFrame2: TEXTURE_KEYS.ENEMY_MINIBOSS_2,
    animFrameDuration: 0.18,
    knockbackResistance: 0.94,
  },
  enemy_final_boss_overlord: {
    id: 'enemy_final_boss_overlord',
    name: 'Senhor do Abismo',
    maxHp: 8500,
    moveSpeed: 62,
    contactDamage: 48,
    xpValue: 250,
    footprintRadius: 24,
    visualWidth: 52,
    visualHeight: 64,
    textureFrame1: TEXTURE_KEYS.ENEMY_FINALBOSS_1,
    textureFrame2: TEXTURE_KEYS.ENEMY_FINALBOSS_2,
    animFrameDuration: 0.16,
    knockbackResistance: 0.98,
  },
} as const;

/**
 * Calcula multiplicadores de Vida e Dano escaláveis para inimigos de Elite e Chefes
 * com base no Nível do Jogador e no Tempo de Partida (em segundos),
 * aplicando teto de segurança no multiplicador de dano para evitar One-Shot injusto em 100 HP base.
 */
export function calculateEliteScalingMultipliers(
  playerLevel: number,
  elapsedSec: number,
): { hpMultiplier: number; damageMultiplier: number } {
  const safeLevel = Math.max(1, playerLevel);
  const safeMinutes = Math.max(0, elapsedSec) / 60;

  // Escala progressiva equilibrada: +10% HP por nível acima do 1 e +22% HP por minuto decorrido
  const hpMultiplier = 1 + (safeLevel - 1) * 0.1 + safeMinutes * 0.22;
  // Escala de dano com teto de segurança (máx 2.2x) para impedir Hit-Kill instantâneo em builds de 100 HP
  const rawDamageMult = 1 + (safeLevel - 1) * 0.03 + safeMinutes * 0.06;
  const damageMultiplier = Math.min(2.2, rawDamageMult);

  return {
    hpMultiplier: Number(hpMultiplier.toFixed(3)),
    damageMultiplier: Number(damageMultiplier.toFixed(3)),
  };
}
