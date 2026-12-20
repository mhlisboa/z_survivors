/**
 * Contratos e interfaces de dados estaticamente tipados para o projeto.
 */

export interface Vector2D {
  x: number;
  y: number;
}

export interface EllipticalFootprint {
  readonly x: number;
  readonly y: number;
  /** Raio horizontal da base onde o objeto toca o chão */
  readonly radiusX: number;
  /** Raio vertical da base no chão (normalmente radiusX * PERSPECTIVE.GROUND_Y_RATIO) */
  readonly radiusY: number;
}

export interface CharacterStatsConfig {
  readonly maxHp: number;
  readonly moveSpeed: number;
  readonly magnetRadius: number;
  readonly damageMultiplier: number;
  readonly attackSpeedMultiplier: number;
  readonly projectileSpeedMultiplier?: number;
}

export interface CharacterConfig {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly footprintRadius: number;
  readonly visualHeight: number;
  readonly startingWeaponId: WeaponId;
  readonly baseStats: CharacterStatsConfig;
}

export type EnemyArchetypeId =
  | 'enemy_swarm_imp'
  | 'enemy_tank_golem'
  | 'enemy_wraith_swift'
  | 'enemy_elite_warlord'
  | 'enemy_miniboss_champion'
  | 'enemy_final_boss_overlord';

export type EnemyRole = 'normal' | 'elite' | 'miniboss' | 'final_boss';

export interface EnemySpawnOptions {
  readonly role?: EnemyRole;
  readonly hpMultiplier?: number;
  readonly damageMultiplier?: number;
  readonly dropsRewardPouch?: boolean;
  readonly forceBypassCap?: boolean;
}

export interface EnemyConfig {
  readonly id: EnemyArchetypeId;
  readonly name: string;
  readonly maxHp: number;
  readonly moveSpeed: number;
  readonly contactDamage: number;
  readonly xpValue: number;
  readonly footprintRadius: number;
  readonly visualWidth: number;
  readonly visualHeight: number;
  readonly textureFrame1: string;
  readonly textureFrame2: string;
  readonly animFrameDuration: number;
  readonly knockbackResistance: number;
}

export type WeaponId =
  | 'weapon_arcane_wand'
  | 'weapon_orbital_blades'
  | 'weapon_astral_nova'
  | 'weapon_frag_grenade'
  | 'weapon_combat_drone';

export interface WeaponConfig {
  readonly id: WeaponId;
  readonly name: string;
  readonly description: string;
  readonly baseDamage: number;
  readonly baseCooldownSec: number;
  readonly projectileSpeed: number;
  readonly projectileRadius: number;
  readonly projectileLifetimeSec: number;
  /** Alcance máximo fixo (px) percorrido pelos projéteis disparados pela arma. */
  readonly maxRange?: number;
  readonly baseProjectileCount: number;
  readonly spreadAngleRad: number;
  readonly targetRange: number;
  readonly knockbackForce: number;
  readonly textureKey: string;
}

export type UpgradeId =
  | 'upgrade_damage'
  | 'upgrade_attack_speed'
  | 'upgrade_multishot'
  | 'upgrade_move_speed'
  | 'upgrade_vitality'
  | 'upgrade_magnet'
  | 'upgrade_duration'
  | 'upgrade_area'
  | 'upgrade_luck'
  | 'upgrade_orbital_blades'
  | 'upgrade_astral_nova'
  | 'upgrade_frag_grenade'
  | 'upgrade_combat_drone'
  | 'fallback_heal_25'
  | 'fallback_dna_15';

export interface UpgradeEffectModifiers {
  readonly damageMultiplierAdd?: number;
  readonly attackSpeedMultiplierAdd?: number;
  readonly projectileSpeedMultiplierAdd?: number;
  readonly bonusProjectilesAdd?: number;
  readonly moveSpeedMultiplierAdd?: number;
  readonly maxHpAdd?: number;
  readonly healAmount?: number;
  readonly dnaAmount?: number;
  readonly magnetRadiusMultiplierAdd?: number;
  readonly durationMultiplierAdd?: number;
  readonly areaMultiplierAdd?: number;
  /** WIP: acumulado em `Player`, mas sem efeito até o sistema de Sorte ser implementado. */
  readonly luckMultiplierAdd?: number;
  readonly orbitalBladesAdd?: number;
  readonly astralNovaRankAdd?: number;
  readonly fragGrenadeRankAdd?: number;
  readonly combatDroneRankAdd?: number;
}

export interface UpgradeConfig {
  readonly id: UpgradeId;
  readonly name: string;
  readonly description: string;
  readonly accentColorHex: string;
  readonly iconTextureKey: string;
  readonly kind: 'weapon' | 'passive' | 'fallback';
  readonly maxRank: number;
  readonly weight: number;
  /** Item integrado estruturalmente, mas com efeito ainda não implementado (não é sorteado no Level Up). */
  readonly wip?: boolean;
  readonly modifiers: UpgradeEffectModifiers;
}

export interface UpgradeChoiceOffer {
  readonly config: UpgradeConfig;
  readonly currentRank: number;
  readonly nextRank: number;
}

export interface WaveScheduleEntry {
  /** Tempo inicial da onda em segundos desde o início da partida */
  readonly startTimeSec: number;
  /** Intervalo médio entre spawns em segundos */
  readonly spawnIntervalSec: number;
  /** Quantidade de inimigos gerados por ciclo de spawn */
  readonly batchSize: number;
  /** Pesos de probabilidade por tipo de inimigo */
  readonly weights: Readonly<Partial<Record<EnemyArchetypeId, number>>>;
}

export interface SpecialMinuteWaveEntry {
  readonly minute: number;
  readonly triggerTimeSec: number;
  readonly regularCount: number;
  readonly regularArchetype: EnemyArchetypeId;
  readonly eliteCount: number;
}

export type ObstacleKind = 'pillar' | 'tree' | 'lamp' | 'rock' | 'fence' | 'fountain';

export interface ObstaclePlacementConfig {
  readonly id: string;
  readonly kind: ObstacleKind;
  readonly x: number;
  readonly y: number;
  readonly footprintRadiusX: number;
  readonly footprintRadiusY: number;
  readonly visualWidth: number;
  readonly visualHeight: number;
}

/** Praça central com piso de blocos de pedra e fonte (retângulo no plano do chão). */
export interface PlazaConfig {
  readonly centerX: number;
  readonly centerY: number;
  readonly halfWidth: number;
  readonly halfHeight: number;
}

export interface ArenaConfig {
  readonly id: string;
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly wallThickness: number;
  /** Profundidade da faixa norte ocupada pela fachada da universidade (padrão: wallThickness). */
  readonly northWallDepth?: number;
  readonly plaza?: PlazaConfig;
  /** Posição inicial do jogador (padrão: centro da arena). */
  readonly playerStart?: Vector2D;
  readonly obstacles: readonly ObstaclePlacementConfig[];
}

export type MatchState = 'PLAYING' | 'PAUSED_LEVEL_UP' | 'PAUSED_MENU' | 'GAME_OVER';

/** Modo de jogo: Campanha (10 minutos + Boss) ou Infinito (sobrevivência com dificuldade crescente). */
export type GameMode = 'CAMPAIGN' | 'INFINITE';

export interface PlayerBuildStats {
  readonly damageMultiplier: number;
  readonly currentHp: number;
  readonly maxHp: number;
  readonly regenPerSec: number;
  readonly attackSpeedMultiplier: number;
  readonly projectileSpeedMultiplier: number;
  readonly moveSpeed: number;
  readonly projectilesTotal: number;
  readonly magnetRadius: number;
  readonly luckMultiplier: number;
  readonly lifestealPercent: number;
  readonly durationMultiplier: number;
  readonly areaMultiplier: number;
  readonly difficultyMultiplier: number;
  readonly experienceMultiplier: number;
}

export interface EquippedInventoryItem {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly rank: number;
  readonly maxRank: number;
  readonly accentColorHex: string;
  readonly iconTextureKey: string;
  readonly kind: 'weapon' | 'passive';
  /** Dano total acumulado causado pela arma na partida. */
  readonly totalDamage?: number;
  /** Dano por segundo (DPS) médio/estimado da arma. */
  readonly dps?: number;
  /** Dano por minuto (DPM) médio/estimado da arma. */
  readonly dpm?: number;
  /** Resumo dos atributos atuais do item (ex.: Dano por golpe/disparo ou bônus total do passivo). */
  readonly currentStatSummary?: string;
  /** Lista legível dos atributos com os quais o item escala. */
  readonly scalesWith?: string;
}

export interface InventoryCapacityState {
  readonly maxWeaponSlots: number;
  readonly maxPassiveSlots: number;
  readonly occupiedWeaponSlots: number;
  readonly occupiedPassiveSlots: number;
  readonly weapons: readonly EquippedInventoryItem[];
  readonly passives: readonly EquippedInventoryItem[];
}

export interface PauseMenuTelemetry {
  readonly stats: PlayerBuildStats;
  readonly inventory: readonly EquippedInventoryItem[];
  readonly capacity?: InventoryCapacityState;
}

export type PermanentUpgradeId =
  | 'damage'
  | 'max_hp'
  | 'regen'
  | 'attack_speed'
  | 'move_speed'
  | 'projectiles'
  | 'magnet'
  | 'luck'
  | 'lifesteal'
  | 'duration'
  | 'area'
  | 'difficulty'
  | 'experience'
  | 'weapon_slots'
  | 'passive_slots'
  | 'reroll'
  | 'skip'
  | 'banish';

export type PermanentUpgradeLevels = Readonly<Partial<Record<PermanentUpgradeId, number>>>;

export interface PermanentUpgradeConfig {
  readonly id: PermanentUpgradeId;
  readonly name: string;
  readonly icon: string;
  readonly iconTextureKey?: string;
  readonly description: string;
  readonly effectLabel: string;
  readonly maxLevel: number;
  readonly costs: readonly number[];
  readonly bonusPerLevel: number;
}

export interface SavedPlayerRecords {
  readonly version: number;
  readonly bestTimeSec: number;
  readonly bestKills: number;
  readonly bestLevel: number;
  readonly totalRuns: number;
  readonly audioMuted: boolean;
  readonly totalDna?: number;
  readonly clearedStages?: readonly string[];
  readonly permanentUpgrades?: PermanentUpgradeLevels;
  /** Melhor tempo sobrevivido no Modo Infinito (segundos). */
  readonly infiniteBestTimeSec?: number;
  /** Maior número de abates em uma run do Modo Infinito. */
  readonly infiniteBestKills?: number;
  /** Maior multiplicador de dificuldade total alcançado no Modo Infinito. */
  readonly infiniteBestDifficulty?: number;
}

export interface BossHudState {
  readonly active: boolean;
  readonly name: string;
  readonly hp: number;
  readonly maxHp: number;
  readonly isFinalBoss: boolean;
}

export interface PlayerHudTelemetry {
  readonly x: number;
  readonly y: number;
  readonly depth: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly level: number;
  readonly currentXp: number;
  readonly requiredXp: number;
  readonly isMoving: boolean;
  readonly facingX: number;
  readonly facingY: number;
  readonly activeEnemies: number;
  readonly pooledEnemies: number;
  readonly activeProjectiles: number;
  readonly activeGems: number;
  readonly killCount: number;
  readonly elapsedSec: number;
  readonly bestTimeSec: number;
  readonly bestKills: number;
  readonly audioMuted: boolean;
  readonly fps: number;
  readonly matchState: MatchState;
  readonly dnaCollected?: number;
  readonly bossHud?: BossHudState;
  readonly inventory?: InventoryCapacityState;
}
