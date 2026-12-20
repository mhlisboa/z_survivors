import { PERSPECTIVE, SIMULATION_CONFIG } from '../core/Constants';
import type {
  ArenaConfig,
  EnemyArchetypeId,
  SpecialMinuteWaveEntry,
  Vector2D,
  WaveScheduleEntry,
} from '../core/Types';
import { calculateEliteScalingMultipliers, ENEMIES_CATALOG } from '../data/enemies.data';
import {
  buildInfiniteMinuteWave,
  calculateInfiniteEliteDifficulty,
  calculateInfiniteEliteIntervalSec,
  calculateInfiniteSpawnTuning,
  getInfiniteBossEvent,
  INFINITE_MODE_CONFIG,
} from '../data/infinite.data';
import { MVP_WAVE_SCHEDULE, SPECIAL_MINUTE_WAVES } from '../data/waves.data';
import type { Enemy } from '../entities/Enemy';
import type { EnemyPool } from '../pools/EnemyPool';
import { clampFootprintToArena } from '../utils/MathUtils';

/** Teto de seguran�a do multiplicador de dano de Elites e Chefes (evita one-shot em dificuldades altas). */
const MAX_BOSS_DAMAGE_MULT = 3.5;

export interface CameraViewportBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Gera coordenadas em círculo/elipse 3/4 ao redor do jogador para fechar a arena com mobs Tank.
 */
export function computeTankRingPositions(
  centerX: number,
  centerY: number,
  count: number,
  radiusX: number,
  arena: ArenaConfig,
  footprintRadius: number,
): Vector2D[] {
  const positions: Vector2D[] = [];
  const safeCount = Math.max(1, count);
  const radiusY = radiusX * PERSPECTIVE.GROUND_Y_RATIO;

  for (let i = 0; i < safeCount; i++) {
    const angle = (i / safeCount) * Math.PI * 2;
    const rawX = centerX + Math.cos(angle) * radiusX;
    const rawY = centerY + Math.sin(angle) * radiusY;
    const clamped = clampFootprintToArena(
      rawX,
      rawY,
      footprintRadius,
      footprintRadius,
      arena.width,
      arena.height,
      arena.wallThickness,
      arena.northWallDepth ?? arena.wallThickness,
    );
    positions.push(clamped);
  }

  return positions;
}

/**
 * Sistema de Spawn de Inimigos, Waves Especiais por Minuto, Mini-Boss (5 min) e Boss da Fase (10 min):
 * - Seleciona a onda ativa com base no tempo decorrido da partida (0 a 10 minutos).
 * - A cada minuto (1..9), invoca uma wave especial com inimigos e Elites escalados.
 * - Aos 5 minutos (300s), invoca o Mini-Boss e fecha uma arena circular de mobs Tank ao redor do jogador.
 * - Aos 10 minutos (600s), elimina todos os mobs vivos, invoca o Boss da Fase e reduz a taxa de spawn regular.
 */
export class SpawnSystem {
  private readonly enemyPool: EnemyPool;
  private readonly arena: ArenaConfig;
  private spawnTimer = 0;
  private readonly triggeredMinuteWaves = new Set<number>();
  private miniBossSpawned = false;
  private finalBossSpawned = false;
  private finalBossFightActive = false;

  // Estado do Modo Infinito
  private infiniteEventIndex = 1;
  private infiniteLastMinuteWave = 0;
  private infiniteEliteTimer = 0;
  private infiniteEnemyDamageMult = 1.0;

  public constructor(enemyPool: EnemyPool, arena: ArenaConfig) {
    this.enemyPool = enemyPool;
    this.arena = arena;
  }

  /**
   * Atualização de spawns do Modo Infinito:
   * - Spawn contínuo usa a última wave da tabela, com taxa e lote crescentes conforme a dificuldade total.
   * - Waves especiais a cada minuto (horda rotativa + Elites crescentes).
   * - Eventos de chefe a cada 5 minutos: ímpares = Mini-Boss com anel de Tanks; pares = Boss da Fase
   *   (sem limpar a arena e sem encerrar a partida).
   * - Elites avulsas em intervalos cada vez menores.
   */
  public updateInfinite(
    dt: number,
    elapsedSec: number,
    viewport: CameraViewportBounds,
    playerX: number,
    playerY: number,
    playerLevel: number,
    difficultyMultiplier = 1.0,
  ): void {
    const safeDiff = Math.max(0.5, difficultyMultiplier);
    const eliteDiff = calculateInfiniteEliteDifficulty(safeDiff);
    const tuning = calculateInfiniteSpawnTuning(safeDiff);
    this.infiniteEnemyDamageMult = tuning.enemyDamageMult;

    // 1. Eventos de chefe a cada 5 minutos
    while (
      elapsedSec >=
      getInfiniteBossEvent(this.infiniteEventIndex).triggerTimeSec
    ) {
      const event = getInfiniteBossEvent(this.infiniteEventIndex);
      this.infiniteEventIndex++;
      if (event.kind === 'miniboss') {
        this.triggerMiniBossEncounter(
          viewport,
          playerX,
          playerY,
          playerLevel,
          elapsedSec,
          eliteDiff * event.tierHpMultiplier,
        );
      } else {
        this.triggerInfiniteBoss(
          viewport,
          playerLevel,
          elapsedSec,
          eliteDiff * event.tierHpMultiplier,
        );
      }
    }

    // 2. Waves especiais a cada minuto
    const currentMinute = Math.floor(
      elapsedSec / INFINITE_MODE_CONFIG.MINUTE_WAVE_INTERVAL_SEC,
    );
    while (this.infiniteLastMinuteWave < currentMinute) {
      this.infiniteLastMinuteWave++;
      this.spawnSpecialMinuteWave(
        buildInfiniteMinuteWave(this.infiniteLastMinuteWave),
        viewport,
        playerLevel,
        elapsedSec,
        safeDiff,
        eliteDiff,
      );
    }

    // 3. Elites avulsas com intervalo decrescente
    const eliteInterval = calculateInfiniteEliteIntervalSec(elapsedSec);
    if (Number.isFinite(eliteInterval)) {
      this.infiniteEliteTimer += dt;
      if (this.infiniteEliteTimer >= eliteInterval) {
        this.infiniteEliteTimer = 0;
        this.spawnScaledElite(viewport, playerLevel, elapsedSec, 0, eliteDiff);
      }
    }

    // 4. Spawn regular contínuo (taxa e lote crescentes)
    const wave = this.getCurrentWave(elapsedSec);
    const effectiveInterval = wave.spawnIntervalSec / tuning.spawnRateMult;
    const effectiveBatchSize = wave.batchSize + tuning.extraBatch;

    this.spawnTimer += dt;
    if (this.spawnTimer >= effectiveInterval) {
      this.spawnTimer -= effectiveInterval;
      for (let i = 0; i < effectiveBatchSize; i++) {
        this.spawnEnemyByArchetype(
          this.pickWeightedArchetype(wave),
          viewport,
          playerLevel,
          elapsedSec,
          i * 0.25,
          safeDiff,
        );
      }
    }
  }

  /**
   * Boss da Fase do Modo Infinito: nasce na borda da câmera sem limpar os demais inimigos.
   */
  private triggerInfiniteBoss(
    viewport: CameraViewportBounds,
    playerLevel: number,
    elapsedSec: number,
    difficultyMultiplier: number,
  ): Enemy | null {
    const safeDiff = Math.max(0.5, difficultyMultiplier);
    const bossConfig = ENEMIES_CATALOG.enemy_final_boss_overlord;
    const bossPos = this.computePerimeterSpawnPoint(viewport, bossConfig.footprintRadius);
    const scaling = calculateEliteScalingMultipliers(playerLevel, elapsedSec);

    return this.enemyPool.spawn(bossConfig, bossPos.x, bossPos.y, {
      role: 'final_boss',
      hpMultiplier: Math.max(1, scaling.hpMultiplier * 0.55 * safeDiff),
      damageMultiplier: Math.min(MAX_BOSS_DAMAGE_MULT, Math.max(1, Math.min(1.55, scaling.damageMultiplier * 0.9) * safeDiff)),
      dropsRewardPouch: true,
    });
  }

  public update(
    dt: number,
    elapsedSec: number,
    viewport: CameraViewportBounds,
    playerX: number,
    playerY: number,
    playerLevel: number,
    difficultyMultiplier = 1.0,
    onPurgedEnemy?: (enemy: Enemy) => void,
  ): void {
    const safeDiff = Math.max(0.5, difficultyMultiplier);

    // 1. Verifica gatilho do Boss Final aos 10 minutos (600s)
    if (!this.finalBossSpawned && elapsedSec >= SIMULATION_CONFIG.FINAL_BOSS_SPAWN_TIME_SEC) {
      this.triggerFinalBossEncounter(viewport, playerLevel, elapsedSec, safeDiff, onPurgedEnemy);
    }

    // 2. Verifica gatilho do Mini-Boss aos 5 minutos (300s) + Arena Circular de Tanks
    if (!this.miniBossSpawned && elapsedSec >= SIMULATION_CONFIG.MINIBOSS_SPAWN_TIME_SEC) {
      this.triggerMiniBossEncounter(
        viewport,
        playerX,
        playerY,
        playerLevel,
        elapsedSec,
        safeDiff,
      );
    }

    // 3. Verifica Waves Especiais a cada minuto (1 min a 9 min)
    for (let i = 0; i < SPECIAL_MINUTE_WAVES.length; i++) {
      const specialWave = SPECIAL_MINUTE_WAVES[i];
      if (!specialWave) continue;

      if (
        elapsedSec >= specialWave.triggerTimeSec &&
        !this.triggeredMinuteWaves.has(specialWave.minute)
      ) {
        this.triggeredMinuteWaves.add(specialWave.minute);
        this.spawnSpecialMinuteWave(specialWave, viewport, playerLevel, elapsedSec, safeDiff);
      }
    }

    // 4. Spawn regular contínuo (com spawn rate reduzido durante a luta contra o Boss de 10 min)
    const wave = this.getCurrentWave(elapsedSec);
    const baseInterval = this.finalBossFightActive
      ? wave.spawnIntervalSec * SIMULATION_CONFIG.BOSS_FIGHT_SPAWN_INTERVAL_MULT
      : wave.spawnIntervalSec;
    const effectiveInterval = baseInterval / safeDiff;
    const effectiveBatchSize = this.finalBossFightActive
      ? Math.max(1, Math.floor(wave.batchSize * 0.35))
      : wave.batchSize;

    this.spawnTimer += dt;

    if (this.spawnTimer >= effectiveInterval) {
      this.spawnTimer -= effectiveInterval;
      for (let i = 0; i < effectiveBatchSize; i++) {
        // Durante a luta do Boss Final, spawna apenas lacaios comuns em ritmo reduzido
        const archetypeId = this.finalBossFightActive
          ? i % 2 === 0
            ? 'enemy_swarm_imp'
            : 'enemy_wraith_swift'
          : this.pickWeightedArchetype(wave);

        this.spawnEnemyByArchetype(
          archetypeId,
          viewport,
          playerLevel,
          elapsedSec,
          i * 0.25,
          safeDiff,
        );
      }
    }
  }

  /**
   * Dispara uma Wave Especial de Minuto (horda extra + Elites escalados com nível, tempo e dificuldade).
   */
  public spawnSpecialMinuteWave(
    entry: SpecialMinuteWaveEntry,
    viewport: CameraViewportBounds,
    playerLevel: number,
    elapsedSec: number,
    difficultyMultiplier = 1.0,
    eliteDifficultyMultiplier = difficultyMultiplier,
  ): void {
    const safeDiff = Math.max(0.5, difficultyMultiplier);
    const safeEliteDiff = Math.max(0.5, eliteDifficultyMultiplier);
    const regularConfig = ENEMIES_CATALOG[entry.regularArchetype];
    for (let i = 0; i < entry.regularCount; i++) {
      const pos = this.computePerimeterSpawnPoint(viewport, regularConfig.footprintRadius, i * 0.5);
      this.enemyPool.spawn(regularConfig, pos.x, pos.y, {
        role: 'normal',
        hpMultiplier: safeDiff,
        damageMultiplier: this.infiniteEnemyDamageMult,
      });
    }

    for (let e = 0; e < entry.eliteCount; e++) {
      this.spawnScaledElite(viewport, playerLevel, elapsedSec, e * 1.2, safeEliteDiff);
    }
  }

  /**
   * Invoca um inimigo de Elite com Vida e Dano escalados pelo nível do jogador, tempo de partida e dificuldade.
   */
  public spawnScaledElite(
    viewport: CameraViewportBounds,
    playerLevel: number,
    elapsedSec: number,
    jitter = 0,
    difficultyMultiplier = 1.0,
  ): Enemy | null {
    const safeDiff = Math.max(0.5, difficultyMultiplier);
    const config = ENEMIES_CATALOG.enemy_elite_warlord;
    const pos = this.computePerimeterSpawnPoint(viewport, config.footprintRadius, jitter);
    const scaling = calculateEliteScalingMultipliers(playerLevel, elapsedSec);

    return this.enemyPool.spawn(config, pos.x, pos.y, {
      role: 'elite',
      hpMultiplier: scaling.hpMultiplier * safeDiff,
      damageMultiplier: Math.min(MAX_BOSS_DAMAGE_MULT, scaling.damageMultiplier * safeDiff),
      dropsRewardPouch: true,
    });
  }

  /**
   * Evento de 5 Minutos (05:00):
   * - Spawna vários mobs "tank" em círculo fechando uma arena ao redor do jogador.
   * - Spawna o Mini-Boss dentro da arena circular para evitar bloqueio de mira pelos Tanks.
   */
  public triggerMiniBossEncounter(
    _viewport: CameraViewportBounds,
    playerX: number,
    playerY: number,
    playerLevel: number,
    elapsedSec: number,
    difficultyMultiplier = 1.0,
  ): Enemy | null {
    this.miniBossSpawned = true;
    const safeDiff = Math.max(0.5, difficultyMultiplier);

    // 1. Fecha a arena circular com Golems Tank ao redor do jogador
    const tankConfig = ENEMIES_CATALOG.enemy_tank_golem;
    const ringPositions = computeTankRingPositions(
      playerX,
      playerY,
      SIMULATION_CONFIG.MINIBOSS_ARENA_RING_COUNT,
      SIMULATION_CONFIG.MINIBOSS_ARENA_RING_RADIUS_X,
      this.arena,
      tankConfig.footprintRadius,
    );

    const tankHpMult = (1 + Math.max(0, playerLevel - 1) * 0.1) * safeDiff;
    for (let i = 0; i < ringPositions.length; i++) {
      const p = ringPositions[i]!;
      this.enemyPool.spawn(tankConfig, p.x, p.y, {
        role: 'normal',
        hpMultiplier: tankHpMult,
        dropsRewardPouch: false,
        forceBypassCap: true,
      });
    }

    // 2. Spawna o Mini-Boss dentro do anel circular (a ~135px do jogador) para que o anel não bloqueie a mira
    const miniBossConfig = ENEMIES_CATALOG.enemy_miniboss_champion;
    const innerSpawnRadiusX = Math.min(
      135,
      SIMULATION_CONFIG.MINIBOSS_ARENA_RING_RADIUS_X - miniBossConfig.footprintRadius * 2,
    );
    const bossPos = clampFootprintToArena(
      playerX + innerSpawnRadiusX,
      playerY,
      miniBossConfig.footprintRadius,
      miniBossConfig.footprintRadius,
      this.arena.width,
      this.arena.height,
      this.arena.wallThickness,
      this.arena.northWallDepth ?? this.arena.wallThickness,
    );
    const scaling = calculateEliteScalingMultipliers(playerLevel, elapsedSec);

    return this.enemyPool.spawn(miniBossConfig, bossPos.x, bossPos.y, {
      role: 'miniboss',
      hpMultiplier: Math.max(1, scaling.hpMultiplier * 0.65 * safeDiff),
      damageMultiplier: Math.min(MAX_BOSS_DAMAGE_MULT, Math.max(1, Math.min(1.75, scaling.damageMultiplier * 0.85) * safeDiff)),
      dropsRewardPouch: true,
    });
  }

  /**
   * Evento de 10 Minutos (10:00):
   * - Elimina todos os outros mobs vivos no momento (preservando recompensas de Elites/Mini-Boss ativos).
   * - Spawna o Boss da Fase (sem fechar arena).
   * - Diminui o spawn rate regular enquanto a luta contra o Boss continuar.
   */
  public triggerFinalBossEncounter(
    viewport: CameraViewportBounds,
    playerLevel: number,
    elapsedSec: number,
    difficultyMultiplier = 1.0,
    onPurgedEnemy?: (enemy: Enemy) => void,
  ): Enemy | null {
    this.finalBossSpawned = true;
    this.finalBossFightActive = true;
    const safeDiff = Math.max(0.5, difficultyMultiplier);

    // Mata/limpa todos os outros mobs vivos no momento
    this.enemyPool.killAllNonFinalBossEnemies(onPurgedEnemy);

    const finalBossConfig = ENEMIES_CATALOG.enemy_final_boss_overlord;
    const bossPos = this.computePerimeterSpawnPoint(viewport, finalBossConfig.footprintRadius);
    const scaling = calculateEliteScalingMultipliers(playerLevel, elapsedSec);

    return this.enemyPool.spawn(finalBossConfig, bossPos.x, bossPos.y, {
      role: 'final_boss',
      hpMultiplier: Math.max(1, scaling.hpMultiplier * 0.55 * safeDiff),
      damageMultiplier: Math.min(MAX_BOSS_DAMAGE_MULT, Math.max(1, Math.min(1.55, scaling.damageMultiplier * 0.9) * safeDiff)),
      dropsRewardPouch: false,
    });
  }

  public isFinalBossFightActive(): boolean {
    return this.finalBossFightActive;
  }

  public hasMiniBossSpawned(): boolean {
    return this.miniBossSpawned;
  }

  public hasFinalBossSpawned(): boolean {
    return this.finalBossSpawned;
  }

  private spawnEnemyByArchetype(
    archetypeId: EnemyArchetypeId,
    viewport: CameraViewportBounds,
    playerLevel: number,
    elapsedSec: number,
    jitter = 0,
    difficultyMultiplier = 1.0,
  ): Enemy | null {
    if (archetypeId === 'enemy_elite_warlord') {
      return this.spawnScaledElite(
        viewport,
        playerLevel,
        elapsedSec,
        jitter,
        difficultyMultiplier,
      );
    }

    const config = ENEMIES_CATALOG[archetypeId];
    const pos = this.computePerimeterSpawnPoint(viewport, config.footprintRadius, jitter);
    return this.enemyPool.spawn(config, pos.x, pos.y, {
      role: 'normal',
      hpMultiplier: difficultyMultiplier,
      damageMultiplier: this.infiniteEnemyDamageMult,
    });
  }

  /**
   * Invoca imediatamente um lote grande de inimigos ao redor da câmera para teste de estresse (60 FPS).
   */
  public spawnStressBatch(count: number, viewport: CameraViewportBounds): number {
    let spawned = 0;
    for (let i = 0; i < count; i++) {
      const archetypeId: EnemyArchetypeId = i % 4 === 0 ? 'enemy_tank_golem' : 'enemy_swarm_imp';
      const config = ENEMIES_CATALOG[archetypeId];
      const pos = this.computePerimeterSpawnPoint(viewport, config.footprintRadius, i * 0.4);
      if (this.enemyPool.spawn(config, pos.x, pos.y, { role: 'normal' })) {
        spawned++;
      }
    }
    return spawned;
  }

  public getCurrentWave(elapsedSec: number): WaveScheduleEntry {
    let selected = MVP_WAVE_SCHEDULE[0]!;
    for (let i = 0; i < MVP_WAVE_SCHEDULE.length; i++) {
      const entry = MVP_WAVE_SCHEDULE[i];
      if (entry && elapsedSec >= entry.startTimeSec) {
        selected = entry;
      }
    }
    return selected;
  }

  public pickWeightedArchetype(
    wave: WaveScheduleEntry,
    randomValue = Math.random(),
  ): EnemyArchetypeId {
    const entries: EnemyArchetypeId[] = [
      'enemy_swarm_imp',
      'enemy_tank_golem',
      'enemy_wraith_swift',
      'enemy_elite_warlord',
    ];

    let total = 0;
    for (let i = 0; i < entries.length; i++) {
      const id = entries[i]!;
      total += wave.weights[id] ?? 0;
    }

    if (total <= 0) {
      return 'enemy_swarm_imp';
    }

    let roll = randomValue * total;
    for (let i = 0; i < entries.length; i++) {
      const id = entries[i]!;
      roll -= wave.weights[id] ?? 0;
      if (roll <= 0) {
        return id;
      }
    }

    return 'enemy_swarm_imp';
  }

  /**
   * Calcula um ponto logo fora do retângulo visível da câmera (`viewport`),
   * garantindo que caso a câmera esteja encostada em um muro da arena, o ponto
   * seja projetado para uma borda válida dentro da arena.
   */
  public computePerimeterSpawnPoint(
    viewport: CameraViewportBounds,
    footprintRadius: number,
    jitterBonus = 0,
  ): Vector2D {
    const margin = SIMULATION_CONFIG.SPAWN_VIEWPORT_MARGIN + (jitterBonus % 36);
    const minArenaX = this.arena.wallThickness + footprintRadius + 4;
    const maxArenaX = this.arena.width - this.arena.wallThickness - footprintRadius - 4;
    const minArenaY = (this.arena.northWallDepth ?? this.arena.wallThickness) + footprintRadius + 4;
    const maxArenaY = this.arena.height - this.arena.wallThickness - footprintRadius - 4;

    // Identifica quais lados da câmera possuem espaço livre até os muros da arena
    const validSides: number[] = [];
    if (viewport.y - margin > minArenaY) validSides.push(0); // Norte
    if (viewport.x + viewport.width + margin < maxArenaX) validSides.push(1); // Leste
    if (viewport.y + viewport.height + margin < maxArenaY) validSides.push(2); // Sul
    if (viewport.x - margin > minArenaX) validSides.push(3); // Oeste

    const side =
      validSides.length > 0
        ? validSides[Math.floor(Math.random() * validSides.length)]!
        : Math.floor(Math.random() * 4);

    let x = viewport.x + viewport.width * 0.5;
    let y = viewport.y + viewport.height * 0.5;

    switch (side) {
      case 0: // Norte
        x = viewport.x - margin + Math.random() * (viewport.width + margin * 2);
        y = viewport.y - margin;
        break;
      case 1: // Leste
        x = viewport.x + viewport.width + margin;
        y = viewport.y - margin + Math.random() * (viewport.height + margin * 2);
        break;
      case 2: // Sul
        x = viewport.x - margin + Math.random() * (viewport.width + margin * 2);
        y = viewport.y + viewport.height + margin;
        break;
      default: // Oeste
        x = viewport.x - margin;
        y = viewport.y - margin + Math.random() * (viewport.height + margin * 2);
        break;
    }

    return clampFootprintToArena(
      x,
      y,
      footprintRadius,
      footprintRadius,
      this.arena.width,
      this.arena.height,
      this.arena.wallThickness,
      this.arena.northWallDepth ?? this.arena.wallThickness,
    );
  }
}
