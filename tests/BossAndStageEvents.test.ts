import { describe, expect, it } from 'vitest';
import { SIMULATION_CONFIG } from '../src/core/Constants';
import { MVP_ARENA_CONFIG } from '../src/data/arena.data';
import {
  calculateEliteScalingMultipliers,
  ENEMIES_CATALOG,
} from '../src/data/enemies.data';
import { MVP_WAVE_SCHEDULE, SPECIAL_MINUTE_WAVES } from '../src/data/waves.data';
import { DEFAULT_WEAPON } from '../src/data/weapons.data';
import { ProgressionSystem } from '../src/systems/ProgressionSystem';
import { computeTankRingPositions, SpawnSystem } from '../src/systems/SpawnSystem';

describe('Progressão de 10 Minutos, Waves por Minuto, Elites Escaláveis, Saquinho de Recompensa, Mini-Boss (5m) e Boss Final (10m)', () => {
  describe('Escalonamento de Inimigos de Elite (calculateEliteScalingMultipliers)', () => {
    it('escala a vida e o dano de Elites proporcionalmente ao nível do jogador e ao tempo de partida', () => {
      const base = calculateEliteScalingMultipliers(1, 0);
      expect(base.hpMultiplier).toBe(1);
      expect(base.damageMultiplier).toBe(1);

      const midGame = calculateEliteScalingMultipliers(5, 180); // Nível 5, 3 minutos
      expect(midGame.hpMultiplier).toBeGreaterThan(base.hpMultiplier);
      expect(midGame.damageMultiplier).toBeGreaterThan(base.damageMultiplier);

      const lateGame = calculateEliteScalingMultipliers(12, 540); // Nível 12, 9 minutos
      expect(lateGame.hpMultiplier).toBeGreaterThan(midGame.hpMultiplier);
      expect(lateGame.damageMultiplier).toBeGreaterThan(midGame.damageMultiplier);
      expect(lateGame.damageMultiplier).toBeLessThanOrEqual(2.2);
    });

    it('garante que o Cajado Rúnico base (20 de dano) abate Diabretes (20 HP) em 1 disparo no Nível 1 e que ondas contínuas não spawnam Elites infinitos', () => {
      expect(DEFAULT_WEAPON.baseDamage).toBeGreaterThanOrEqual(
        ENEMIES_CATALOG.enemy_swarm_imp.maxHp,
      );
      for (const wave of MVP_WAVE_SCHEDULE) {
        expect(wave.weights.enemy_elite_warlord ?? 0).toBe(0);
      }
    });
  });

  describe('Saquinho de Recompensa (Upgrade sem aumentar Nível)', () => {
    it('concede um upgrade pendente gratuito sem incrementar o nível nem alterar o XP requerido', () => {
      const fakeGemPool = {
        spawnOrMerge: () => null,
        getActiveGems: () => [],
        release: () => undefined,
      } as unknown as ConstructorParameters<typeof ProgressionSystem>[0];

      const progression = new ProgressionSystem(fakeGemPool);
      expect(progression.getLevel()).toBe(1);
      const initialReqXp = progression.getRequiredXp();

      // Ganha um pouco de XP (mas sem upar)
      progression.addXp(4);
      expect(progression.getLevel()).toBe(1);
      expect(progression.getCurrentXp()).toBe(4);

      // Coleta um Saquinho de Recompensa de Elite
      progression.grantFreeRewardUpgrade();

      expect(progression.hasPendingFreeUpgrade()).toBe(true);
      expect(progression.getLevel()).toBe(1);
      expect(progression.getCurrentXp()).toBe(4);
      expect(progression.getRequiredXp()).toBe(initialReqXp);

      // Consome a recompensa gratuita e confirma que o nível continua 1
      expect(progression.consumePendingFreeUpgrade()).toBe(true);
      expect(progression.hasPendingFreeUpgrade()).toBe(false);
      expect(progression.getLevel()).toBe(1);
    });

    it('o saquinho de recompensa não é atraído pelo magnetRadius e só é coletado ao tocar diretamente o jogador', () => {
      const activePouches: { x: number; y: number; active: boolean; magnetized: boolean }[] = [
        { x: 100, y: 100, active: true, magnetized: false },
        { x: 300, y: 300, active: true, magnetized: false },
      ];

      const fakePouchPool = {
        getActivePouches: () => activePouches,
        release: (p: typeof activePouches[0]) => {
          p.active = false;
        },
      } as unknown as ConstructorParameters<typeof ProgressionSystem>[1];

      const fakeGemPool = {
        spawnOrMerge: () => null,
        getActiveGems: () => [],
        release: () => undefined,
      } as unknown as ConstructorParameters<typeof ProgressionSystem>[0];

      const progression = new ProgressionSystem(fakeGemPool, fakePouchPool);

      // Jogador a distância moderada (ex: x=140, y=100 - dentro do magnetRadius de 100px, mas fora do touchRadius de ~15px)
      const fakePlayerNear = {
        x: 140,
        y: 100,
        magnetRadius: 100,
        footprintRadiusX: 8,
      } as Parameters<ProgressionSystem['update']>[1];

      progression.update(0.016, fakePlayerNear);
      // O saquinho NÃO deve ser magnetizado nem coletado
      expect(activePouches[0]!.magnetized).toBe(false);
      expect(activePouches[0]!.active).toBe(true);
      expect(progression.hasPendingFreeUpgrade()).toBe(false);

      // Jogador encosta exatamente em cima do saquinho (x=105, y=100)
      const fakePlayerTouch = {
        x: 105,
        y: 100,
        magnetRadius: 100,
        footprintRadiusX: 8,
      } as Parameters<ProgressionSystem['update']>[1];

      progression.update(0.016, fakePlayerTouch);
      // Agora o saquinho deve ser coletado
      expect(activePouches[0]!.active).toBe(false);
      expect(progression.hasPendingFreeUpgrade()).toBe(true);
    });
  });

  describe('Waves Especiais por Minuto, Mini-Boss (5m) e Boss Final (10m)', () => {
    it('possui waves especiais configuradas para cada minuto de 1 a 9 (60s a 540s)', () => {
      expect(SPECIAL_MINUTE_WAVES.length).toBe(9);
      expect(SPECIAL_MINUTE_WAVES.map((w) => w.triggerTimeSec)).toEqual([
        60, 120, 180, 240, 300, 360, 420, 480, 540,
      ]);
    });

    it('gera um círculo fechado de mobs Tank ao redor do jogador aos 5 minutos (computeTankRingPositions)', () => {
      const ring = computeTankRingPositions(
        800,
        600,
        SIMULATION_CONFIG.MINIBOSS_ARENA_RING_COUNT,
        SIMULATION_CONFIG.MINIBOSS_ARENA_RING_RADIUS_X,
        MVP_ARENA_CONFIG,
        ENEMIES_CATALOG.enemy_tank_golem.footprintRadius,
      );

      expect(ring.length).toBe(SIMULATION_CONFIG.MINIBOSS_ARENA_RING_COUNT);
      for (const pos of ring) {
        const dx = pos.x - 800;
        const dy = pos.y - 600;
        const dist = Math.hypot(dx, dy);
        expect(dist).toBeGreaterThan(120);
        expect(dist).toBeLessThanOrEqual(SIMULATION_CONFIG.MINIBOSS_ARENA_RING_RADIUS_X + 2);
      }
    });

    it('aos 5 minutos spawna o Mini-Boss dentro do anel de Tanks, e aos 10 minutos limpa os outros mobs (notificando purga) e spawna o Boss da Fase', () => {
      interface FakeEnemyRecord {
        id: string;
        x: number;
        y: number;
        role?: string;
        hpMultiplier?: number;
        damageMultiplier?: number;
        forceBypassCap?: boolean;
        active: boolean;
      }
      const activeEnemies: FakeEnemyRecord[] = [];
      const purgedRoles: string[] = [];

      const fakeEnemyPool = {
        spawn: (
          config: { id: string },
          x: number,
          y: number,
          options?: {
            role?: string;
            hpMultiplier?: number;
            damageMultiplier?: number;
            forceBypassCap?: boolean;
          },
        ) => {
          const rec: FakeEnemyRecord = {
            id: config.id,
            x,
            y,
            role: options?.role ?? 'normal',
            hpMultiplier: options?.hpMultiplier,
            damageMultiplier: options?.damageMultiplier,
            forceBypassCap: options?.forceBypassCap,
            active: true,
          };
          activeEnemies.push(rec);
          return rec;
        },
        killAllNonFinalBossEnemies: (onPurged?: (enemy: FakeEnemyRecord) => void) => {
          let killed = 0;
          for (let i = activeEnemies.length - 1; i >= 0; i--) {
            if (activeEnemies[i]!.role !== 'final_boss') {
              onPurged?.(activeEnemies[i]!);
              activeEnemies.splice(i, 1);
              killed++;
            }
          }
          return killed;
        },
      } as unknown as ConstructorParameters<typeof SpawnSystem>[0];

      const spawnSys = new SpawnSystem(fakeEnemyPool, MVP_ARENA_CONFIG);
      const viewport = { x: 500, y: 350, width: 600, height: 500 };

      // Avança para 300s (5 minutos) -> deve spawnar Mini-Boss dentro do anel de 26 Tanks
      spawnSys.update(0.016, 300, viewport, 800, 600, 6, 1.2);
      expect(spawnSys.hasMiniBossSpawned()).toBe(true);
      const miniBoss = activeEnemies.find((e) => e.role === 'miniboss');
      expect(miniBoss).toBeDefined();
      const miniBossDist = Math.hypot(miniBoss!.x - 800, miniBoss!.y - 600);
      expect(miniBossDist).toBeLessThan(SIMULATION_CONFIG.MINIBOSS_ARENA_RING_RADIUS_X);

      const tankRingAt5Min = activeEnemies.filter(
        (e) => e.id === 'enemy_tank_golem' && e.forceBypassCap === true,
      );
      expect(tankRingAt5Min.length).toBe(SIMULATION_CONFIG.MINIBOSS_ARENA_RING_COUNT);

      // Avança para 600s (10 minutos) -> deve matar todos os outros mobs vivos e spawnar o Boss Final
      spawnSys.update(0.016, 600, viewport, 800, 600, 12, 1.0, (purged) => {
        if (purged.role === 'elite' || purged.role === 'miniboss') {
          purgedRoles.push(purged.role);
        }
      });
      expect(spawnSys.hasFinalBossSpawned()).toBe(true);
      expect(spawnSys.isFinalBossFightActive()).toBe(true);
      expect(purgedRoles).toContain('miniboss');

      // Todos os mobs anteriores (incluindo o miniboss se ainda estivesse vivo) foram mortos no segundo 600
      expect(activeEnemies.some((e) => e.role === 'miniboss')).toBe(false);
      const finalBoss = activeEnemies.find((e) => e.role === 'final_boss');
      expect(finalBoss).toBeDefined();
      // O dano de contato do Boss Final nunca deve causar hit-kill em um jogador base de 100 HP (base 38 * <=1.55 < 100)
      const finalBossContactDamage = Math.round(
        ENEMIES_CATALOG.enemy_final_boss_overlord.contactDamage *
          (finalBoss!.damageMultiplier ?? 1),
      );
      expect(finalBossContactDamage).toBeLessThan(100);
    });
  });
});
