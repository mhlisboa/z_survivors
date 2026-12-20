import type { EnemyArchetypeId, GameMode, SpecialMinuteWaveEntry } from '../core/Types';

/**
 * Configuração e curvas de balanceamento do Modo Infinito.
 * Todas as funções são puras (sem estado) para facilitar testes e ajustes de balanceamento.
 */
export const INFINITE_MODE_CONFIG = {
  /** Fase que precisa ser completada para liberar o Modo Infinito. */
  UNLOCK_STAGE_ID: 'stage_1_1',
  /** Intervalo entre eventos de chefe: ímpares = Mini-Boss, pares = Boss da Fase. */
  EVENT_INTERVAL_SEC: 300,
  /** Intervalo entre waves especiais (horda extra + elites). */
  MINUTE_WAVE_INTERVAL_SEC: 60,
  /** Primeiro minuto em que elites passam a aparecer. */
  FIRST_ELITE_MINUTE: 2,
  /** Teto do multiplicador de taxa de spawn (o pool de inimigos já limita a horda total). */
  MAX_SPAWN_RATE_MULT: 3.2,
  /** Teto de inimigos extras por lote de spawn. */
  MAX_EXTRA_BATCH: 8,
  /** Teto do multiplicador de dano de contato dos inimigos comuns. */
  MAX_ENEMY_DAMAGE_MULT: 3.0,
  /** Teto de elites simultâneas geradas por wave de minuto. */
  MAX_ELITES_PER_WAVE: 12,
  /** Teto de inimigos comuns por wave de minuto. */
  MAX_REGULAR_PER_WAVE: 70,
  /** Fração do bônus de dificuldade aplicada a Elites e Chefes (comuns recebem 100%). */
  ELITE_DIFFICULTY_SHARE: 0.55,
  /** Crescimento de HP por chefe sucessivo (+25% por chefe do mesmo tipo já derrotado/invocado). */
  BOSS_TIER_HP_GROWTH: 0.25,
} as const;

export const INFINITE_REGULAR_ROTATION: readonly EnemyArchetypeId[] = [
  'enemy_swarm_imp',
  'enemy_wraith_swift',
  'enemy_tank_golem',
] as const;

/**
 * Bônus de dificuldade somado ao multiplicador base (1.0 + Dificuldade do DNA) conforme o tempo.
 * Curva: 0.10/min + 0.012/min² → ~x1.8 (5m), ~x3.2 (10m), ~x7.8 (20m), ~x14.8 (30m).
 */
export function calculateInfiniteDifficultyBonus(elapsedSec: number): number {
  const m = Math.max(0, elapsedSec) / 60;
  return Number((0.1 * m + 0.012 * m * m).toFixed(4));
}

/**
 * Multiplicador de dificuldade aplicado a Elites, Mini-Bosses e Chefes
 * (cresce mais devagar que o dos inimigos comuns para evitar picos injustos).
 */
export function calculateInfiniteEliteDifficulty(totalDifficulty: number): number {
  const safe = Math.max(1, totalDifficulty);
  return Number((1 + (safe - 1) * INFINITE_MODE_CONFIG.ELITE_DIFFICULTY_SHARE).toFixed(4));
}

export interface InfiniteSpawnTuning {
  /** Divide o intervalo entre lotes (mais alto = spawns mais frequentes). */
  readonly spawnRateMult: number;
  /** Inimigos extras somados ao tamanho base do lote. */
  readonly extraBatch: number;
  /** Multiplicador de dano de contato dos inimigos comuns. */
  readonly enemyDamageMult: number;
}

export function calculateInfiniteSpawnTuning(totalDifficulty: number): InfiniteSpawnTuning {
  const safe = Math.max(1, totalDifficulty);
  return {
    spawnRateMult: Math.min(INFINITE_MODE_CONFIG.MAX_SPAWN_RATE_MULT, Math.sqrt(safe)),
    extraBatch: Math.min(
      INFINITE_MODE_CONFIG.MAX_EXTRA_BATCH,
      Math.floor((safe - 1) * 0.6),
    ),
    enemyDamageMult: Math.min(
      INFINITE_MODE_CONFIG.MAX_ENEMY_DAMAGE_MULT,
      1 + (safe - 1) * 0.2,
    ),
  };
}

/**
 * Gera a wave especial do minuto `minute` (>= 1): horda extra rotativa + Elites crescentes.
 */
export function buildInfiniteMinuteWave(minute: number): SpecialMinuteWaveEntry {
  const m = Math.max(1, Math.floor(minute));
  const archetype =
    INFINITE_REGULAR_ROTATION[(m - 1) % INFINITE_REGULAR_ROTATION.length] ?? 'enemy_swarm_imp';
  const eliteCount =
    m < INFINITE_MODE_CONFIG.FIRST_ELITE_MINUTE
      ? 0
      : Math.min(
          INFINITE_MODE_CONFIG.MAX_ELITES_PER_WAVE,
          1 + Math.floor((m - INFINITE_MODE_CONFIG.FIRST_ELITE_MINUTE) * 0.5),
        );

  return {
    minute: m,
    triggerTimeSec: m * INFINITE_MODE_CONFIG.MINUTE_WAVE_INTERVAL_SEC,
    regularCount: Math.min(INFINITE_MODE_CONFIG.MAX_REGULAR_PER_WAVE, 14 + m * 2),
    regularArchetype: archetype,
    eliteCount,
  };
}

/**
 * Intervalo entre Elites avulsas no spawn contínuo (diminui com o tempo, piso de 14s).
 * Retorna `Infinity` antes de `FIRST_ELITE_MINUTE`.
 */
export function calculateInfiniteEliteIntervalSec(elapsedSec: number): number {
  const m = Math.max(0, elapsedSec) / 60;
  if (m < INFINITE_MODE_CONFIG.FIRST_ELITE_MINUTE) {
    return Number.POSITIVE_INFINITY;
  }
  return Math.max(14, 80 - m * 3);
}

export interface InfiniteBossEvent {
  readonly kind: 'miniboss' | 'boss';
  /** Número sequencial do chefe do mesmo tipo (1, 2, 3, ...). */
  readonly tier: number;
  readonly triggerTimeSec: number;
  /** Multiplicador extra de HP pelo número de chefes anteriores do mesmo tipo. */
  readonly tierHpMultiplier: number;
}

/**
 * Evento de chefe `eventIndex` (>= 1): ímpares são Mini-Boss (5m, 15m, 25m...) e
 * pares são o Boss da Fase (10m, 20m, 30m...).
 */
export function getInfiniteBossEvent(eventIndex: number): InfiniteBossEvent {
  const idx = Math.max(1, Math.floor(eventIndex));
  const isMini = idx % 2 === 1;
  const tier = isMini ? (idx + 1) / 2 : idx / 2;
  return {
    kind: isMini ? 'miniboss' : 'boss',
    tier,
    triggerTimeSec: idx * INFINITE_MODE_CONFIG.EVENT_INTERVAL_SEC,
    tierHpMultiplier: 1 + (tier - 1) * INFINITE_MODE_CONFIG.BOSS_TIER_HP_GROWTH,
  };
}

export interface InfiniteThreatMeter {
  /** Tier de ameaça atual (parte inteira do multiplicador total). */
  readonly tier: number;
  /** Progresso (0..1) até o próximo tier de ameaça. */
  readonly progress: number;
}

export function getInfiniteThreatMeter(totalDifficulty: number): InfiniteThreatMeter {
  const safe = Math.max(1, totalDifficulty);
  const tier = Math.floor(safe);
  return { tier, progress: Math.min(1, Math.max(0, safe - tier)) };
}

export function isInfiniteModeUnlocked(
  clearedStages: readonly string[] | undefined,
): boolean {
  return Boolean(clearedStages?.includes(INFINITE_MODE_CONFIG.UNLOCK_STAGE_ID));
}

export function resolveGameMode(
  requested: GameMode | undefined,
  clearedStages: readonly string[] | undefined,
): GameMode {
  return requested === 'INFINITE' && isInfiniteModeUnlocked(clearedStages)
    ? 'INFINITE'
    : 'CAMPAIGN';
}
