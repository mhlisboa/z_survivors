import type Phaser from 'phaser';
import { describe, expect, it } from 'vitest';
import type { EnemyConfig, EnemySpawnOptions } from '../src/core/Types';
import { MVP_ARENA_CONFIG } from '../src/data/arena.data';
import { DEFAULT_CHARACTER } from '../src/data/characters.data';
import {
  buildInfiniteMinuteWave,
  calculateInfiniteDifficultyBonus,
  calculateInfiniteEliteDifficulty,
  calculateInfiniteEliteIntervalSec,
  calculateInfiniteSpawnTuning,
  getInfiniteBossEvent,
  getInfiniteThreatMeter,
  INFINITE_MODE_CONFIG,
  isInfiniteModeUnlocked,
  resolveGameMode,
} from '../src/data/infinite.data';
import { Player } from '../src/entities/Player';
import type { Enemy } from '../src/entities/Enemy';
import type { EnemyPool } from '../src/pools/EnemyPool';
import { SpawnSystem } from '../src/systems/SpawnSystem';
import { type KeyValueStorage, StorageService } from '../src/utils/StorageService';

function createMemoryStorage(): KeyValueStorage {
  const store: Record<string, string> = {};
  return {
    getItem: (k: string): string | null => store[k] ?? null,
    setItem: (k: string, v: string): void => {
      store[k] = v;
    },
  };
}

function createFakeScene(): Phaser.Scene {
  const noop = {
    setOrigin: () => noop,
    setVisible: () => noop,
    setPosition: () => noop,
    setDisplaySize: () => noop,
    setDepth: () => noop,
    setActive: () => noop,
    clear: () => noop,
    fillStyle: () => noop,
    fillRect: () => noop,
  };
  return {
    add: { image: () => noop, sprite: () => noop, graphics: () => noop },
  } as unknown as Phaser.Scene;
}

interface SpawnRecord {
  readonly id: string;
  readonly options?: EnemySpawnOptions;
}

function createFakeEnemyPool(): {
  pool: EnemyPool;
  spawns: SpawnRecord[];
  purgeCalls: { count: number };
} {
  const spawns: SpawnRecord[] = [];
  const purgeCalls = { count: 0 };
  const pool = {
    spawn: (config: EnemyConfig, _x: number, _y: number, options?: EnemySpawnOptions) => {
      spawns.push({ id: config.id, options });
      return {} as Enemy;
    },
    killAllNonFinalBossEnemies: () => {
      purgeCalls.count++;
      return 0;
    },
  } as unknown as EnemyPool;
  return { pool, spawns, purgeCalls };
}

const VIEWPORT = { x: 400, y: 400, width: 640, height: 360 };

function runInfinite(
  system: SpawnSystem,
  untilSec: number,
  level = 10,
  diffForTime: (t: number) => number = (t) => 1 + calculateInfiniteDifficultyBonus(t),
): void {
  const dt = 0.05;
  for (let t = dt; t <= untilSec; t += dt) {
    system.updateInfinite(dt, t, VIEWPORT, 800, 600, level, diffForTime(t));
  }
}

describe('Modo Infinito', () => {
  describe('desbloqueio', () => {
    it('só libera após completar a Fase 1-1', () => {
      expect(isInfiniteModeUnlocked(undefined)).toBe(false);
      expect(isInfiniteModeUnlocked([])).toBe(false);
      expect(isInfiniteModeUnlocked(['stage_1_1'])).toBe(true);
    });

    it('resolve o modo solicitado respeitando o bloqueio', () => {
      expect(resolveGameMode('INFINITE', [])).toBe('CAMPAIGN');
      expect(resolveGameMode('INFINITE', ['stage_1_1'])).toBe('INFINITE');
      expect(resolveGameMode('CAMPAIGN', ['stage_1_1'])).toBe('CAMPAIGN');
      expect(resolveGameMode(undefined, ['stage_1_1'])).toBe('CAMPAIGN');
    });
  });

  describe('curvas de balanceamento', () => {
    it('dificuldade cresce de forma monotônica a partir de zero', () => {
      expect(calculateInfiniteDifficultyBonus(0)).toBe(0);
      let prev = 0;
      for (let t = 30; t <= 3600; t += 30) {
        const b = calculateInfiniteDifficultyBonus(t);
        expect(b).toBeGreaterThan(prev);
        prev = b;
      }
      // Marcos de referência (multiplicador total = 1 + bônus)
      expect(1 + calculateInfiniteDifficultyBonus(300)).toBeCloseTo(1.8, 1);
      expect(1 + calculateInfiniteDifficultyBonus(600)).toBeCloseTo(3.2, 1);
      expect(1 + calculateInfiniteDifficultyBonus(1200)).toBeCloseTo(7.8, 1);
    });

    it('elites e chefes escalam mais devagar que inimigos comuns', () => {
      for (const diff of [1.5, 3, 6, 12]) {
        expect(calculateInfiniteEliteDifficulty(diff)).toBeLessThan(diff);
        expect(calculateInfiniteEliteDifficulty(diff)).toBeGreaterThan(1);
      }
      expect(calculateInfiniteEliteDifficulty(1)).toBe(1);
    });

    it('taxa de spawn, lote e dano de contato respeitam tetos', () => {
      const low = calculateInfiniteSpawnTuning(1);
      expect(low.spawnRateMult).toBe(1);
      expect(low.extraBatch).toBe(0);
      expect(low.enemyDamageMult).toBe(1);

      const high = calculateInfiniteSpawnTuning(500);
      expect(high.spawnRateMult).toBe(INFINITE_MODE_CONFIG.MAX_SPAWN_RATE_MULT);
      expect(high.extraBatch).toBe(INFINITE_MODE_CONFIG.MAX_EXTRA_BATCH);
      expect(high.enemyDamageMult).toBe(INFINITE_MODE_CONFIG.MAX_ENEMY_DAMAGE_MULT);

      const mid = calculateInfiniteSpawnTuning(4);
      expect(mid.spawnRateMult).toBeGreaterThan(low.spawnRateMult);
      expect(mid.extraBatch).toBeGreaterThan(0);
    });

    it('waves de minuto aumentam horda e elites até os tetos', () => {
      expect(buildInfiniteMinuteWave(1).eliteCount).toBe(0);
      expect(buildInfiniteMinuteWave(2).eliteCount).toBe(1);
      expect(buildInfiniteMinuteWave(9).eliteCount).toBeGreaterThan(
        buildInfiniteMinuteWave(2).eliteCount,
      );
      expect(buildInfiniteMinuteWave(200).eliteCount).toBe(
        INFINITE_MODE_CONFIG.MAX_ELITES_PER_WAVE,
      );
      expect(buildInfiniteMinuteWave(200).regularCount).toBe(
        INFINITE_MODE_CONFIG.MAX_REGULAR_PER_WAVE,
      );
      expect(buildInfiniteMinuteWave(5).triggerTimeSec).toBe(300);
    });

    it('intervalo de elites avulsas diminui com o tempo e tem piso', () => {
      expect(calculateInfiniteEliteIntervalSec(60)).toBe(Number.POSITIVE_INFINITY);
      expect(calculateInfiniteEliteIntervalSec(300)).toBeLessThan(
        calculateInfiniteEliteIntervalSec(150),
      );
      expect(calculateInfiniteEliteIntervalSec(99999)).toBe(14);
    });

    it('eventos de chefe alternam Mini-Boss (5m, 15m...) e Boss (10m, 20m...) com HP crescente', () => {
      const e1 = getInfiniteBossEvent(1);
      const e2 = getInfiniteBossEvent(2);
      const e3 = getInfiniteBossEvent(3);
      const e4 = getInfiniteBossEvent(4);
      expect([e1.kind, e2.kind, e3.kind, e4.kind]).toEqual([
        'miniboss',
        'boss',
        'miniboss',
        'boss',
      ]);
      expect([e1.triggerTimeSec, e2.triggerTimeSec, e3.triggerTimeSec]).toEqual([300, 600, 900]);
      expect(e1.tierHpMultiplier).toBe(1);
      expect(e3.tierHpMultiplier).toBeGreaterThan(e1.tierHpMultiplier);
      expect(e4.tierHpMultiplier).toBeGreaterThan(e2.tierHpMultiplier);
    });

    it('medidor de ameaça calcula tier e progresso', () => {
      const m = getInfiniteThreatMeter(3.4);
      expect(m.tier).toBe(3);
      expect(m.progress).toBeCloseTo(0.4, 5);
      expect(getInfiniteThreatMeter(0.2)).toEqual({ tier: 1, progress: 0 });
    });
  });

  describe('Player: dificuldade do Modo Infinito', () => {
    it('soma ao bônus permanente de DNA e afeta o DNA coletado', () => {
      const player = new Player(createFakeScene(), 100, 100, DEFAULT_CHARACTER);
      player.applyPermanentUpgrades({ difficulty: 2 });
      const permOnly = player.difficultyMultiplier;
      expect(permOnly).toBeGreaterThan(1);

      player.setInfiniteDifficultyBonus(1.5);
      expect(player.difficultyMultiplier).toBeCloseTo(permOnly + 1.5, 4);

      // Reaplicar upgrades permanentes não zera o bônus do modo
      player.applyPermanentUpgrades({ difficulty: 2 });
      expect(player.difficultyMultiplier).toBeCloseTo(permOnly + 1.5, 4);

      const gained = player.addDna(10);
      expect(gained).toBe(Math.round(10 * player.difficultyMultiplier));
    });

    it('ignora valores inválidos', () => {
      const player = new Player(createFakeScene(), 100, 100, DEFAULT_CHARACTER);
      player.setInfiniteDifficultyBonus(Number.NaN);
      expect(player.difficultyMultiplier).toBe(1);
      player.setInfiniteDifficultyBonus(-5);
      expect(player.difficultyMultiplier).toBe(1);
    });
  });

  describe('Armazenamento', () => {
    it('recordes do Infinito são separados da Campanha e não completam fases', () => {
      const storage = new StorageService(createMemoryStorage());
      storage.recordMatchResult(400, 120, 8, 50, 'stage_1_1', 'CAMPAIGN');

      const inf = storage.recordMatchResult(900, 700, 20, 400, 'stage_1_1', 'INFINITE', 7.4);
      expect(inf.isNewRecord).toBe(true);
      expect(inf.updated.infiniteBestTimeSec).toBe(900);
      expect(inf.updated.infiniteBestKills).toBe(700);
      expect(inf.updated.infiniteBestDifficulty).toBeCloseTo(7.4, 2);
      // Recordes da campanha permanecem intactos
      expect(inf.updated.bestTimeSec).toBe(400);
      expect(inf.updated.bestKills).toBe(120);

      // Nova run da campanha preserva recordes do Infinito
      const camp = storage.recordMatchResult(500, 150, 9, 20, undefined, 'CAMPAIGN');
      expect(camp.updated.infiniteBestTimeSec).toBe(900);
      expect(camp.updated.infiniteBestKills).toBe(700);
      expect(camp.updated.bestTimeSec).toBe(500);

      const worse = storage.recordMatchResult(100, 10, 2, 5, undefined, 'INFINITE', 1.2);
      expect(worse.isNewRecord).toBe(false);
      expect(worse.updated.infiniteBestTimeSec).toBe(900);
    });

    it('Infinito nunca marca a Fase 1-1 como completada', () => {
      const storage = new StorageService(createMemoryStorage());
      const res = storage.recordMatchResult(900, 700, 20, 400, 'stage_1_1', 'INFINITE', 5);
      expect(res.updated.clearedStages).toEqual([]);
      expect(isInfiniteModeUnlocked(res.updated.clearedStages)).toBe(false);
    });

    it('saves antigos sem campos do Infinito carregam com valores padrão', () => {
      const mem = createMemoryStorage();
      mem.setItem(
        'browser_survivors_records_v1',
        JSON.stringify({
          version: 1,
          bestTimeSec: 100,
          bestKills: 10,
          bestLevel: 3,
          totalRuns: 2,
          audioMuted: false,
          clearedStages: ['stage_1_1'],
        }),
      );
      const records = new StorageService(mem).loadRecords();
      expect(records.infiniteBestTimeSec).toBe(0);
      expect(records.infiniteBestKills).toBe(0);
      expect(records.infiniteBestDifficulty).toBe(1);
      expect(isInfiniteModeUnlocked(records.clearedStages)).toBe(true);
    });
  });

  describe('SpawnSystem.updateInfinite', () => {
    it('não invoca chefes antes de 5 minutos', () => {
      const { pool, spawns, purgeCalls } = createFakeEnemyPool();
      const system = new SpawnSystem(pool, MVP_ARENA_CONFIG);

      runInfinite(system, 299);
      expect(spawns.some((s) => s.options?.role === 'miniboss')).toBe(false);
      expect(spawns.some((s) => s.options?.role === 'final_boss')).toBe(false);
      expect(purgeCalls.count).toBe(0);
    });

    it('chefes surgem nos tempos esperados em uma única simulação contínua', () => {
      const { pool, spawns, purgeCalls } = createFakeEnemyPool();
      const system = new SpawnSystem(pool, MVP_ARENA_CONFIG);
      const dt = 0.05;
      const bossTimes: Array<{ role: string; t: number }> = [];
      let seen = 0;

      for (let t = dt; t <= 1230; t += dt) {
        system.updateInfinite(dt, t, VIEWPORT, 800, 600, 12, 1 + calculateInfiniteDifficultyBonus(t));
        for (; seen < spawns.length; seen++) {
          const role = spawns[seen]!.options?.role;
          if (role === 'miniboss' || role === 'final_boss') {
            bossTimes.push({ role, t });
          }
        }
      }

      expect(bossTimes.map((b) => b.role)).toEqual([
        'miniboss', // 5:00
        'final_boss', // 10:00
        'miniboss', // 15:00
        'final_boss', // 20:00
      ]);
      expect(bossTimes[0]!.t).toBeGreaterThanOrEqual(300);
      expect(bossTimes[0]!.t).toBeLessThan(301);
      expect(bossTimes[1]!.t).toBeGreaterThanOrEqual(600);
      expect(bossTimes[1]!.t).toBeLessThan(601);
      expect(bossTimes[3]!.t).toBeGreaterThanOrEqual(1200);
      // Nunca limpa a arena (diferente da Campanha)
      expect(purgeCalls.count).toBe(0);
    });

    it('elites aparecem só a partir do minuto 2 e em quantidade crescente', () => {
      const { pool, spawns } = createFakeEnemyPool();
      const system = new SpawnSystem(pool, MVP_ARENA_CONFIG);
      const countElites = (): number => spawns.filter((s) => s.options?.role === 'elite').length;

      runInfinite(system, 119);
      expect(countElites()).toBe(0);

      runInfinite(system, 121);
      const afterMin2 = countElites();
      expect(afterMin2).toBeGreaterThanOrEqual(1);
    });

    it('elites por intervalo de tempo aumentam ao longo da partida', () => {
      const early = createFakeEnemyPool();
      const lateSystem = createFakeEnemyPool();
      const sysEarly = new SpawnSystem(early.pool, MVP_ARENA_CONFIG);
      const sysLate = new SpawnSystem(lateSystem.pool, MVP_ARENA_CONFIG);
      const dt = 0.1;
      const eliteInWindow = (
        sys: SpawnSystem,
        spawns: SpawnRecord[],
        from: number,
        to: number,
        start: number,
      ): number => {
        void start;
        const before = spawns.filter((s) => s.options?.role === 'elite').length;
        for (let t = from; t <= to; t += dt) {
          sys.updateInfinite(dt, t, VIEWPORT, 800, 600, 10, 1 + calculateInfiniteDifficultyBonus(t));
        }
        return spawns.filter((s) => s.options?.role === 'elite').length - before;
      };

      // Fast-forward sem contar, depois mede janelas de 5 minutos
      eliteInWindow(sysEarly, early.spawns, dt, 180, 0);
      const earlyWindow = eliteInWindow(sysEarly, early.spawns, 180 + dt, 480, 180);

      eliteInWindow(sysLate, lateSystem.spawns, dt, 900, 0);
      const lateWindow = eliteInWindow(sysLate, lateSystem.spawns, 900 + dt, 1200, 900);

      expect(lateWindow).toBeGreaterThan(earlyWindow);
    });

    it('inimigos comuns recebem HP escalado e dano de contato crescente', () => {
      const { pool, spawns } = createFakeEnemyPool();
      const system = new SpawnSystem(pool, MVP_ARENA_CONFIG);

      // Início: dificuldade 1.0
      system.updateInfinite(0.7, 0.7, VIEWPORT, 800, 600, 1, 1.0);
      const first = spawns.find((s) => s.options?.role === 'normal');
      expect(first?.options?.hpMultiplier).toBe(1);
      expect(first?.options?.damageMultiplier).toBe(1);

      // Dificuldade alta
      spawns.length = 0;
      system.updateInfinite(1.5, 1.5, VIEWPORT, 800, 600, 1, 8);
      const later = spawns.find((s) => s.options?.role === 'normal');
      expect(later?.options?.hpMultiplier).toBe(8);
      expect(later?.options?.damageMultiplier).toBeGreaterThan(1);
      expect(later?.options?.damageMultiplier).toBeLessThanOrEqual(
        INFINITE_MODE_CONFIG.MAX_ENEMY_DAMAGE_MULT,
      );
    });

    it('taxa de spawn aumenta com a dificuldade', () => {
      const countNormals = (diff: number): number => {
        const { pool, spawns } = createFakeEnemyPool();
        const system = new SpawnSystem(pool, MVP_ARENA_CONFIG);
        const dt = 0.05;
        for (let t = dt; t <= 30; t += dt) {
          system.updateInfinite(dt, t, VIEWPORT, 800, 600, 1, diff);
        }
        return spawns.filter((s) => s.options?.role === 'normal').length;
      };
      expect(countNormals(6)).toBeGreaterThan(countNormals(1));
    });

    it('multiplicador de HP de chefes recorrentes é maior que o do primeiro', () => {
      const { pool, spawns } = createFakeEnemyPool();
      const system = new SpawnSystem(pool, MVP_ARENA_CONFIG);
      // Mesma dificuldade fixa para isolar o efeito do tier do chefe
      const dt = 0.1;
      for (let t = dt; t <= 1230; t += dt) {
        system.updateInfinite(dt, t, VIEWPORT, 800, 600, 5, 2);
      }
      const bosses = spawns.filter((s) => s.options?.role === 'final_boss');
      expect(bosses.length).toBe(2);
      expect(bosses[1]!.options!.hpMultiplier!).toBeGreaterThan(bosses[0]!.options!.hpMultiplier!);
      // Teto de dano de chefes é respeitado
      for (const b of bosses) {
        expect(b.options!.damageMultiplier!).toBeLessThanOrEqual(3.5);
      }
    });
  });
});
