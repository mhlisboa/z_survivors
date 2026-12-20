import type { SpecialMinuteWaveEntry, WaveScheduleEntry } from '../core/Types';

/**
 * Tabela de progressão de ondas regulares por tempo de partida (0s a 600s / 10 minutos).
 * - Inimigos de Elite são escassos durante a partida regular e só começam a aparecer
 *   no spawn contínuo com baixa probabilidade perto do limite de tempo da fase (a partir de 7m30s / 450s).
 */
export const MVP_WAVE_SCHEDULE: readonly WaveScheduleEntry[] = [
  {
    startTimeSec: 0,
    spawnIntervalSec: 0.65,
    batchSize: 2,
    weights: {
      enemy_swarm_imp: 85,
      enemy_tank_golem: 15,
      enemy_wraith_swift: 0,
      enemy_elite_warlord: 0,
    },
  },
  {
    startTimeSec: 45,
    spawnIntervalSec: 0.52,
    batchSize: 4,
    weights: {
      enemy_swarm_imp: 65,
      enemy_tank_golem: 20,
      enemy_wraith_swift: 15,
      enemy_elite_warlord: 0,
    },
  },
  {
    startTimeSec: 120,
    spawnIntervalSec: 0.42,
    batchSize: 5,
    weights: {
      enemy_swarm_imp: 54,
      enemy_tank_golem: 23,
      enemy_wraith_swift: 23,
      enemy_elite_warlord: 0,
    },
  },
  {
    startTimeSec: 210,
    spawnIntervalSec: 0.34,
    batchSize: 5,
    weights: {
      enemy_swarm_imp: 46,
      enemy_tank_golem: 27,
      enemy_wraith_swift: 27,
      enemy_elite_warlord: 0,
    },
  },
  {
    startTimeSec: 330,
    spawnIntervalSec: 0.28,
    batchSize: 6,
    weights: {
      enemy_swarm_imp: 40,
      enemy_tank_golem: 30,
      enemy_wraith_swift: 30,
      enemy_elite_warlord: 0,
    },
  },
  {
    startTimeSec: 450,
    spawnIntervalSec: 0.25,
    batchSize: 6,
    weights: {
      enemy_swarm_imp: 36,
      enemy_tank_golem: 32,
      enemy_wraith_swift: 32,
      enemy_elite_warlord: 0,
    },
  },
  {
    startTimeSec: 540,
    spawnIntervalSec: 0.22,
    batchSize: 7,
    weights: {
      enemy_swarm_imp: 34,
      enemy_tank_golem: 33,
      enemy_wraith_swift: 33,
      enemy_elite_warlord: 0,
    },
  },
] as const;

/**
 * Waves especiais disparadas exatamente a cada minuto da partida (1 min até 9 min).
 * - Elites são raros no início/meio da partida e aumentam gradualmente apenas perto dos 10 minutos.
 * - No minuto 5 o foco é o Mini-Boss com círculo de Tanks (0 elites extras).
 */
export const SPECIAL_MINUTE_WAVES: readonly SpecialMinuteWaveEntry[] = [
  {
    minute: 1,
    triggerTimeSec: 60,
    regularCount: 14,
    regularArchetype: 'enemy_swarm_imp',
    eliteCount: 0,
  },
  {
    minute: 2,
    triggerTimeSec: 120,
    regularCount: 16,
    regularArchetype: 'enemy_wraith_swift',
    eliteCount: 1,
  },
  {
    minute: 3,
    triggerTimeSec: 180,
    regularCount: 16,
    regularArchetype: 'enemy_tank_golem',
    eliteCount: 0,
  },
  {
    minute: 4,
    triggerTimeSec: 240,
    regularCount: 20,
    regularArchetype: 'enemy_wraith_swift',
    eliteCount: 1,
  },
  {
    minute: 5,
    triggerTimeSec: 300,
    regularCount: 14,
    regularArchetype: 'enemy_swarm_imp',
    eliteCount: 0,
  },
  {
    minute: 6,
    triggerTimeSec: 360,
    regularCount: 22,
    regularArchetype: 'enemy_wraith_swift',
    eliteCount: 1,
  },
  {
    minute: 7,
    triggerTimeSec: 420,
    regularCount: 20,
    regularArchetype: 'enemy_tank_golem',
    eliteCount: 1,
  },
  {
    minute: 8,
    triggerTimeSec: 480,
    regularCount: 24,
    regularArchetype: 'enemy_wraith_swift',
    eliteCount: 2,
  },
  {
    minute: 9,
    triggerTimeSec: 540,
    regularCount: 26,
    regularArchetype: 'enemy_tank_golem',
    eliteCount: 3,
  },
] as const;
