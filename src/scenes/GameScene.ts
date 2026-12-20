import Phaser from 'phaser';
import { SCENE_KEYS, SIMULATION_CONFIG } from '../core/Constants';
import { EventBus } from '../core/EventBus';
import type {
  GameMode,
  MatchState,
  SavedPlayerRecords,
  UpgradeChoiceOffer,
  UpgradeId,
} from '../core/Types';
import { MVP_ARENA_CONFIG } from '../data/arena.data';
import { DEFAULT_CHARACTER } from '../data/characters.data';
import {
  calculateInfiniteDifficultyBonus,
  getInfiniteThreatMeter,
  resolveGameMode,
} from '../data/infinite.data';
import { WEAPONS_CATALOG } from '../data/weapons.data';
import type { Enemy } from '../entities/Enemy';
import { Player } from '../entities/Player';
import { DamageNumberPool } from '../pools/DamageNumberPool';
import { EnemyPool } from '../pools/EnemyPool';
import { ProjectilePool } from '../pools/ProjectilePool';
import { RewardPouchPool } from '../pools/RewardPouchPool';
import { XpGemPool } from '../pools/XpGemPool';
import { ArenaSystem } from '../systems/ArenaSystem';
import { AudioSystem } from '../systems/AudioSystem';
import { CombatSystem, type EnemyDeathEvent } from '../systems/CombatSystem';
import { DepthSortSystem } from '../systems/DepthSortSystem';
import { EnemyMovementSystem } from '../systems/EnemyMovementSystem';
import { InputSystem } from '../systems/InputSystem';
import { ProgressionSystem } from '../systems/ProgressionSystem';
import { SpatialHashGrid } from '../systems/SpatialHashGrid';
import { SpawnSystem } from '../systems/SpawnSystem';
import { UpgradeSystem } from '../systems/UpgradeSystem';
import { WeaponSystem } from '../systems/WeaponSystem';
import { World3DRenderer } from '../systems/World3DRenderer';
import {
  calculateMatchCompletionDnaReward,
  calculateRoleKillDnaReward,
} from '../utils/CombatMath';
import { defaultStorageService } from '../utils/StorageService';

/** Dados de inicialização da GameScene (modo de jogo escolhido no Hub). */
export interface GameSceneInitData {
  readonly mode?: GameMode;
}

/**
 * Cena principal do mundo (GameScene - HD-2D 3D World + 2D Billboards).
 * Orquestra o jogo completo: Input, Spawn (4 arquétipos), SpatialHashGrid, Horda,
 * Combate, Gemas de XP, Progressão, Upgrades, Áudio WebAudio e o World3DRenderer (Three.js).
 */
export class GameScene extends Phaser.Scene {
  private arenaSystem!: ArenaSystem;
  private world3D!: World3DRenderer;
  private inputSystem!: InputSystem;
  private depthSortSystem!: DepthSortSystem;
  private enemyPool!: EnemyPool;
  private projectilePool!: ProjectilePool;
  private xpGemPool!: XpGemPool;
  private rewardPouchPool!: RewardPouchPool;
  private damageNumberPool!: DamageNumberPool;
  private spatialGrid!: SpatialHashGrid<Enemy>;
  private spawnSystem!: SpawnSystem;
  private enemyMovementSystem!: EnemyMovementSystem;
  private weaponSystem!: WeaponSystem;
  private combatSystem!: CombatSystem;
  private progressionSystem!: ProgressionSystem;
  private upgradeSystem!: UpgradeSystem;
  private audioSystem!: AudioSystem;
  private player!: Player;
  private savedRecords!: SavedPlayerRecords;

  private matchState: MatchState = 'PLAYING';
  private gameMode: GameMode = 'CAMPAIGN';
  private requestedMode: GameMode = 'CAMPAIGN';
  private peakDifficulty = 1;
  private isTabInventoryOpen = false;
  private activeLevelUpPrompt: {
    newLevel: number;
    choices: readonly UpgradeChoiceOffer[];
    isFreeReward: boolean;
  } | null = null;
  private elapsedSec = 0;
  private telemetryTimer = 0;

  public constructor() {
    super({ key: SCENE_KEYS.GAME });
  }

  public init(data?: GameSceneInitData): void {
    this.requestedMode = data?.mode === 'INFINITE' ? 'INFINITE' : 'CAMPAIGN';
  }

  public create(): void {
    this.matchState = 'PLAYING';
    this.isTabInventoryOpen = false;
    this.elapsedSec = 0;
    this.telemetryTimer = 0;
    this.savedRecords = defaultStorageService.loadRecords();
    this.gameMode = resolveGameMode(this.requestedMode, this.savedRecords.clearedStages);
    this.peakDifficulty = 1;

    // 1. Inicializa Áudio Procedural com estado salvo de Mute
    this.audioSystem = new AudioSystem(this.savedRecords.audioMuted);

    // 2. Inicializa física lógica da arena e o Renderizador 3D HD-2D (Three.js)
    this.arenaSystem = new ArenaSystem(this, MVP_ARENA_CONFIG);
    this.world3D = new World3DRenderer(this, MVP_ARENA_CONFIG);

    // 3. Instancia o jogador no centro da arena e aplica os upgrades permanentes de DNA
    const startX = MVP_ARENA_CONFIG.playerStart?.x ?? MVP_ARENA_CONFIG.width / 2;
    const startY = MVP_ARENA_CONFIG.playerStart?.y ?? MVP_ARENA_CONFIG.height / 2;
    this.player = new Player(this, startX, startY, DEFAULT_CHARACTER);
    this.player.applyPermanentUpgrades(this.savedRecords.permanentUpgrades);

    // 4. Inicializa Pools (Zero-GC pre-warming) e SpatialHashGrid (O(1))
    this.enemyPool = new EnemyPool(
      this,
      SIMULATION_CONFIG.ENEMY_POOL_INITIAL_CAPACITY,
      SIMULATION_CONFIG.ENEMY_POOL_MAX_ACTIVE,
    );
    this.projectilePool = new ProjectilePool(
      this,
      SIMULATION_CONFIG.PROJECTILE_POOL_INITIAL_CAPACITY,
      SIMULATION_CONFIG.PROJECTILE_POOL_MAX_ACTIVE,
    );
    this.xpGemPool = new XpGemPool(
      this,
      SIMULATION_CONFIG.XPGEM_POOL_INITIAL_CAPACITY,
      SIMULATION_CONFIG.XPGEM_POOL_MAX_ACTIVE,
    );
    this.rewardPouchPool = new RewardPouchPool(
      this,
      SIMULATION_CONFIG.REWARD_POUCH_POOL_CAPACITY,
    );
    this.damageNumberPool = new DamageNumberPool(
      this,
      SIMULATION_CONFIG.DAMAGE_TEXT_POOL_CAPACITY,
    );
    this.spatialGrid = new SpatialHashGrid<Enemy>(
      MVP_ARENA_CONFIG.width,
      MVP_ARENA_CONFIG.height,
      SIMULATION_CONFIG.SPATIAL_CELL_SIZE,
    );

    // 5. Inicializa sistemas de Gameplay
    this.spawnSystem = new SpawnSystem(this.enemyPool, MVP_ARENA_CONFIG);
    this.enemyMovementSystem = new EnemyMovementSystem(this.spatialGrid);
    const startingWeapon = WEAPONS_CATALOG[DEFAULT_CHARACTER.startingWeaponId];
    this.weaponSystem = new WeaponSystem(
      this,
      startingWeapon,
      this.projectilePool,
      this.spatialGrid,
      this.audioSystem,
    );
    this.combatSystem = new CombatSystem(
      this.enemyPool,
      this.projectilePool,
      this.damageNumberPool,
      this.spatialGrid,
      this.audioSystem,
      (wx, wy, wz) => this.world3D.projectWorldToScreen(wx, wy, wz),
    );
    this.progressionSystem = new ProgressionSystem(this.xpGemPool, this.rewardPouchPool);
    this.upgradeSystem = new UpgradeSystem(
      this.player.maxWeaponSlots,
      this.player.maxPassiveSlots,
      this.player.maxRerolls,
      this.player.maxSkips,
      this.player.maxBanishes,
    );
    this.depthSortSystem = new DepthSortSystem();

    this.inputSystem = new InputSystem(this, {
      onToggleDebugFootprints: () => {
        const enabled = this.arenaSystem.toggleDebugFootprints();
        this.world3D.setDebugVisible(enabled);
        EventBus.emit('debug:toggle-footprints', enabled);
      },
      onTriggerStressSpawn: () => {
        if (this.matchState === 'PLAYING') {
          const viewport3D = this.world3D.getGroundViewportBounds(this.player.x, this.player.y);
          this.spawnSystem.spawnStressBatch(100, viewport3D);
          this.emitHudTelemetry();
        }
      },
      onToggleAudioMute: () => {
        const muted = this.audioSystem.toggleMute();
        this.savedRecords = defaultStorageService.setAudioMuted(muted);
        EventBus.emit('audio:toggle-mute', muted);
        this.emitHudTelemetry();
      },
      onTogglePause: () => {
        this.togglePauseMenu();
      },
      onInventoryHoldChange: (isHeld: boolean) => {
        this.setTabInventoryHeld(isHeld);
      },
    });

    const onSelectUpgrade = (upgradeId: UpgradeId): void => {
      if (this.matchState !== 'PAUSED_LEVEL_UP') {
        return;
      }
      this.upgradeSystem.applyUpgrade(upgradeId, this.player, this.elapsedSec);
      this.checkAndTriggerNextLevelUpOrResume();
    };

    // Reroll: substitui as 3 opções atuais por novas (consome 1 carga)
    const onRerollRequested = (): void => {
      const prompt = this.activeLevelUpPrompt;
      if (this.matchState !== 'PAUSED_LEVEL_UP' || !prompt) {
        return;
      }
      const next = this.upgradeSystem.rerollChoices(
        prompt.choices,
        3,
        Math.random,
        this.player.luckMultiplier,
      );
      // Sem carga/alternativas: reemite o mesmo prompt para manter a UI sincronizada
      this.emitLevelUpPrompt(prompt.newLevel, next ?? prompt.choices, prompt.isFreeReward);
    };

    // Skip: abre mão da escolha atual (consome 1 carga) e volta a jogar (ou segue para o próximo prompt pendente)
    const onSkipRequested = (): void => {
      const prompt = this.activeLevelUpPrompt;
      if (this.matchState !== 'PAUSED_LEVEL_UP' || !prompt) {
        return;
      }
      if (!this.upgradeSystem.consumeSkip()) {
        this.emitLevelUpPrompt(prompt.newLevel, prompt.choices, prompt.isFreeReward);
        return;
      }
      this.activeLevelUpPrompt = null;
      this.checkAndTriggerNextLevelUpOrResume();
    };

    // Banish: bane o item pelo resto da run e o substitui por uma nova opção na mesma posição
    const onBanishRequested = (upgradeId: UpgradeId): void => {
      const prompt = this.activeLevelUpPrompt;
      if (this.matchState !== 'PAUSED_LEVEL_UP' || !prompt) {
        return;
      }
      const next = this.upgradeSystem.banishChoice(
        prompt.choices,
        upgradeId,
        Math.random,
        this.player.luckMultiplier,
      );
      this.emitLevelUpPrompt(prompt.newLevel, next ?? prompt.choices, prompt.isFreeReward);
    };

    const onRestartRequested = (): void => {
      this.scene.restart({ mode: this.gameMode } satisfies GameSceneInitData);
    };

    const onReturnToHubRequested = (): void => {
      this.scene.stop(SCENE_KEYS.UI);
      this.scene.start(SCENE_KEYS.HUB);
    };

    EventBus.on('progression:select-upgrade', onSelectUpgrade);
    EventBus.on('progression:reroll', onRerollRequested);
    EventBus.on('progression:skip', onSkipRequested);
    EventBus.on('progression:banish', onBanishRequested);
    EventBus.on('match:request-restart', onRestartRequested);
    EventBus.on('match:return-to-hub', onReturnToHubRequested);
    EventBus.on('pause:request-resume', () => {
      if (this.matchState === 'PAUSED_MENU') {
        this.togglePauseMenu();
      }
    });

    // Inicia a partida com os primeiros inimigos nascendo também fora da visão da tela
    const initialViewport = this.world3D.getGroundViewportBounds(startX, startY);
    this.spawnSystem.spawnStressBatch(10, initialViewport);

    this.render3DAndProjectedOverlay();
    this.emitHudTelemetry();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      EventBus.off('progression:select-upgrade', onSelectUpgrade);
      EventBus.off('progression:reroll', onRerollRequested);
      EventBus.off('progression:skip', onSkipRequested);
      EventBus.off('progression:banish', onBanishRequested);
      EventBus.off('match:request-restart', onRestartRequested);
      EventBus.off('match:return-to-hub', onReturnToHubRequested);
      EventBus.off('pause:request-resume');
      this.enemyPool.releaseAll();
      this.projectilePool.releaseAll();
      this.xpGemPool.releaseAll();
      this.rewardPouchPool.releaseAll();
      this.damageNumberPool.releaseAll();
    });
  }

  public override update(_time: number, delta: number): void {
    if (this.matchState !== 'PLAYING') {
      return;
    }

    const dt = Math.min(delta / 1000, 0.05);
    this.elapsedSec += dt;

    // Modo Infinito: a dificuldade total sobe com o tempo (XP, DNA, HP e spawns acompanham)
    if (this.gameMode === 'INFINITE') {
      this.player.setInfiniteDifficultyBonus(
        calculateInfiniteDifficultyBonus(this.elapsedSec),
      );
      this.peakDifficulty = Math.max(this.peakDifficulty, this.player.difficultyMultiplier);
    }

    // 1. Lê vetor de movimento normalizado (8 direções / 360°)
    const moveDir = this.inputSystem.getMovementVector();

    // 2. Atualiza posição do jogador + colisão de footprint na base dos obstáculos 3D
    this.player.update(
      dt,
      moveDir,
      this.arenaSystem.config,
      this.arenaSystem.obstacleFootprints,
    );

    let finalBossDefeated = false;
    const handleEnemyKilled = (death: EnemyDeathEvent): void => {
      this.progressionSystem.spawnGem(death.x, death.y, death.xpValue);
      if (death.dropsRewardPouch) {
        this.progressionSystem.spawnRewardPouch(death.x + 10, death.y + 4);
      }
      const roleDna = calculateRoleKillDnaReward(death.role);
      if (roleDna > 0) {
        this.player.addDna(roleDna);
      }
      if (death.role === 'final_boss') {
        finalBossDefeated = true;
      }
    };

    // 3. Spawn contínuo de inimigos, waves especiais e chefes
    const viewport3D = this.world3D.getGroundViewportBounds(this.player.x, this.player.y);
    if (this.gameMode === 'INFINITE') {
      // Modo Infinito: dificuldade cresce com o tempo, afetando spawns, HP, XP e DNA
      this.spawnSystem.updateInfinite(
        dt,
        this.elapsedSec,
        viewport3D,
        this.player.x,
        this.player.y,
        this.progressionSystem.getLevel(),
        this.player.difficultyMultiplier,
      );
    } else {
      this.spawnSystem.update(
        dt,
        this.elapsedSec,
        viewport3D,
        this.player.x,
        this.player.y,
        this.progressionSystem.getLevel(),
        this.player.difficultyMultiplier,
        (purgedEnemy) => {
          if (purgedEnemy.role === 'elite' || purgedEnemy.role === 'miniboss') {
            handleEnemyKilled({
              x: purgedEnemy.x,
              y: purgedEnemy.y,
              xpValue: purgedEnemy.xpValue,
              role: purgedEnemy.role,
              dropsRewardPouch: purgedEnemy.dropsRewardPouch,
            });
          }
        },
      );
    }

    // 4. Atualiza IA de perseguição + separação de horda via SpatialHashGrid
    const activeEnemies = this.enemyPool.getActiveEnemies();
    this.enemyMovementSystem.update(
      dt,
      activeEnemies,
      this.player.x,
      this.player.y,
      this.arenaSystem.config,
      this.arenaSystem.obstacleFootprints,
    );

    // 5. Atualiza Arma Principal, Lâminas Orbitais, Pulso Astral e Granada Frag 3D
    this.weaponSystem.update(
      dt,
      this.player,
      (novaX, novaY, novaRadiusX, novaDamage) => {
        this.combatSystem.applyAstralNovaAreaDamage(
          novaX,
          novaY,
          novaRadiusX,
          novaDamage,
          handleEnemyKilled,
          this.player,
        );
      },
      (grenadeX, grenadeY, grenadeRadiusX, grenadeDamage) => {
        this.combatSystem.applyGrenadeExplosionAreaDamage(
          grenadeX,
          grenadeY,
          grenadeRadiusX,
          grenadeDamage,
          handleEnemyKilled,
          this.player,
        );
      },
    );

    // 6. Resolução de impactos de projéteis, lâminas orbitais, mortes e dano de contato
    this.combatSystem.update(
      dt,
      this.player,
      this.arenaSystem.config,
      this.weaponSystem.getActiveOrbitalBlades(),
      handleEnemyKilled,
    );

    // 7. Atualiza números de dano flutuantes (Zero-GC)
    this.damageNumberPool.update(dt);

    // 8. Verifica condição de Vitória (Boss de 10 minutos derrotado na Campanha) ou Derrota (HP <= 0)
    // No Modo Infinito não existe vitória: a partida só termina com a morte do jogador.
    const campaignVictory = this.gameMode === 'CAMPAIGN' && finalBossDefeated;
    if (campaignVictory || this.player.isDead()) {
      const isVictory = campaignVictory && !this.player.isDead();
      this.matchState = 'GAME_OVER';
      this.closeTabInventory();
      this.audioSystem.play(isVictory ? 'level_up' : 'game_over');

      const completionDna = calculateMatchCompletionDnaReward(
        this.elapsedSec,
        this.combatSystem.getKillCount(),
      );
      if (completionDna > 0) {
        this.player.addDna(completionDna);
      }

      const { updated, isNewRecord } = defaultStorageService.recordMatchResult(
        this.elapsedSec,
        this.combatSystem.getKillCount(),
        this.progressionSystem.getLevel(),
        this.player.dnaCollected,
        isVictory ? 'stage_1_1' : undefined,
        this.gameMode,
        this.peakDifficulty,
      );
      this.savedRecords = updated;
      const isInfinite = this.gameMode === 'INFINITE';

      this.render3DAndProjectedOverlay();
      this.emitHudTelemetry();
      EventBus.emit('match:game-over', {
        elapsedSec: this.elapsedSec,
        killCount: this.combatSystem.getKillCount(),
        levelReached: this.progressionSystem.getLevel(),
        bestTimeSec: isInfinite ? (updated.infiniteBestTimeSec ?? 0) : updated.bestTimeSec,
        bestKills: isInfinite ? (updated.infiniteBestKills ?? 0) : updated.bestKills,
        isNewRecord,
        isVictory,
        dnaEarned: this.player.dnaCollected,
        mode: this.gameMode,
        peakDifficulty: this.peakDifficulty,
      });
      return;
    }

    // 9. Atualiza atração magnética e coleta de Gemas de XP e Saquinhos de Recompensa
    this.progressionSystem.update(
      dt,
      this.player,
      () => {
        this.audioSystem.play('xp_pickup');
      },
      () => {
        this.audioSystem.play('level_up');
      },
      (pouch) => this.upgradeSystem.canCollectDroppedItem(pouch.upgradeId),
    );

    if (
      this.progressionSystem.hasPendingSpecificUpgrade() ||
      this.progressionSystem.hasPendingFreeUpgrade() ||
      this.progressionSystem.hasPendingLevelUp()
    ) {
      this.checkAndTriggerNextLevelUpOrResume();
      if (this.matchState !== 'PLAYING') {
        this.render3DAndProjectedOverlay();
        return;
      }
    }

    // 10. Renderiza o Mundo 3D (Three.js) + Billboards 2D e projeta a barra de vida na tela
    this.depthSortSystem.updateEntityDepth(this.player);
    this.render3DAndProjectedOverlay();

    // 11. Emite telemetria com throttling (~15Hz) para manter a UIScene leve
    this.telemetryTimer += dt;
    if (this.telemetryTimer >= 0.066) {
      this.telemetryTimer = 0;
      this.emitHudTelemetry();
    }
  }

  private render3DAndProjectedOverlay(): void {
    const nova = this.weaponSystem.getNovaVisualState();
    this.world3D.update3DNovaRing(nova.centerX, nova.centerY, nova.maxRadiusX, nova.progress);

    this.world3D.renderFrame(
      this.player,
      this.enemyPool.getActiveEnemies(),
      this.projectilePool.getActiveProjectiles(),
      this.weaponSystem.getActiveOrbitalBlades(),
      this.xpGemPool.getActiveGems(),
      this.rewardPouchPool.getActivePouches(),
      this.weaponSystem.getActiveGrenades(),
      this.weaponSystem.getDroneVisualState(),
    );

    const playerFeetScreen = this.world3D.projectWorldToScreen(
      this.player.x,
      0,
      this.player.y,
    );
    this.player.drawProjectedHealthBar(playerFeetScreen.x, playerFeetScreen.y);
  }

  private checkAndTriggerNextLevelUpOrResume(): void {
    // 0. Aplica imediatamente quaisquer itens específicos coletados no cenário
    while (this.progressionSystem.hasPendingSpecificUpgrade()) {
      const specificId = this.progressionSystem.consumePendingSpecificUpgrade();
      if (specificId) {
        this.upgradeSystem.applyUpgrade(specificId, this.player, this.elapsedSec);
      }
    }

    // 1. Prioriza upgrades gratuitos de Saquinho de Recompensa (NÃO aumentam o nível do jogador)
    while (this.progressionSystem.hasPendingFreeUpgrade()) {
      this.progressionSystem.consumePendingFreeUpgrade();
      const choices = this.upgradeSystem.rollUpgradeChoices(
        3,
        Math.random,
        this.player.luckMultiplier,
      );

      if (choices.length > 0) {
        this.matchState = 'PAUSED_LEVEL_UP';
        this.audioSystem.play('level_up');
        this.emitHudTelemetry();
        this.emitLevelUpPrompt(this.progressionSystem.getLevel(), choices, true);
        return;
      } else {
        this.player.applyUpgradeModifiers({ healAmount: 25 });
      }
    }

    // 2. Processa Level Ups normais por XP
    while (this.progressionSystem.hasPendingLevelUp()) {
      this.progressionSystem.consumePendingLevelUp();
      const choices = this.upgradeSystem.rollUpgradeChoices(
        3,
        Math.random,
        this.player.luckMultiplier,
      );

      if (choices.length > 0) {
        this.matchState = 'PAUSED_LEVEL_UP';
        this.audioSystem.play('level_up');
        this.emitHudTelemetry();
        this.emitLevelUpPrompt(this.progressionSystem.getLevel(), choices, false);
        return;
      } else {
        this.player.applyUpgradeModifiers({ healAmount: 20 });
      }
    }

    this.activeLevelUpPrompt = null;
    this.matchState = 'PLAYING';
    this.emitHudTelemetry();
  }

  /**
   * Emite (ou reemite, após Reroll/Banish) o prompt de escolha de melhorias com as cargas atuais.
   */
  private emitLevelUpPrompt(
    newLevel: number,
    choices: readonly UpgradeChoiceOffer[],
    isFreeReward: boolean,
  ): void {
    this.closeTabInventory();
    this.activeLevelUpPrompt = { newLevel, choices, isFreeReward };
    EventBus.emit('progression:level-up-prompt', {
      newLevel,
      choices,
      isFreeReward,
      rerollsLeft: this.upgradeSystem.getRerollsLeft(),
      skipsLeft: this.upgradeSystem.getSkipsLeft(),
      banishesLeft: this.upgradeSystem.getBanishesLeft(),
      actionsLocked: choices.every((c) => c.config.kind === 'fallback'),
    });
  }

  public setTabInventoryHeld(isHeld: boolean): void {
    if (!isHeld || this.matchState !== 'PLAYING') {
      this.closeTabInventory();
      return;
    }
    if (!this.isTabInventoryOpen) {
      this.isTabInventoryOpen = true;
      this.emitHudTelemetry();
      EventBus.emit('inventory:toggle-hud', true);
    }
  }

  private closeTabInventory(): void {
    this.isTabInventoryOpen = false;
    EventBus.emit('inventory:toggle-hud', false);
  }

  private togglePauseMenu(): void {
    // Não permite pausar se estiver em Game Over ou no modal de Level Up
    if (this.matchState === 'GAME_OVER' || this.matchState === 'PAUSED_LEVEL_UP') {
      return;
    }

    if (this.matchState === 'PAUSED_MENU') {
      this.matchState = 'PLAYING';
      this.closeTabInventory();
      EventBus.emit('pause:hide', undefined);
      this.emitHudTelemetry();
    } else {
      this.matchState = 'PAUSED_MENU';
      this.closeTabInventory();
      const invContext = {
        player: this.player,
        elapsedSec: this.elapsedSec,
        weaponDamageMap: this.combatSystem.getWeaponDamageMap(),
      };
      const stats = this.player.getBuildStats();
      const capacity = this.upgradeSystem.getInventoryCapacityState(invContext);
      const inventory = [...capacity.weapons, ...capacity.passives];
      EventBus.emit('pause:show', { stats, inventory, capacity });
      this.emitHudTelemetry();
    }
  }

  private emitHudTelemetry(): void {
    const activeBoss = this.enemyPool.getActiveBossEnemy();
    const bossHud = activeBoss
      ? {
          active: true,
          name: activeBoss.name,
          hp: activeBoss.hp,
          maxHp: activeBoss.maxHp,
          isFinalBoss: activeBoss.role === 'final_boss',
        }
      : undefined;

    const invContext = {
      player: this.player,
      elapsedSec: this.elapsedSec,
      weaponDamageMap: this.combatSystem.getWeaponDamageMap(),
    };

    const threat = getInfiniteThreatMeter(this.player.difficultyMultiplier);
    EventBus.emit('infinite:difficulty', {
      active: this.gameMode === 'INFINITE',
      multiplier: this.player.difficultyMultiplier,
      tier: threat.tier,
      progress: threat.progress,
    });

    EventBus.emit(
      'player:telemetry',
      this.player.getTelemetry({
        level: this.progressionSystem.getLevel(),
        currentXp: this.progressionSystem.getCurrentXp(),
        requiredXp: this.progressionSystem.getRequiredXp(),
        activeEnemies: this.enemyPool.getActiveCount(),
        pooledEnemies: this.enemyPool.getTotalCapacity(),
        activeProjectiles: this.projectilePool.getActiveCount(),
        activeGems: this.xpGemPool.getActiveCount(),
        killCount: this.combatSystem.getKillCount(),
        elapsedSec: this.elapsedSec,
        bestTimeSec: this.savedRecords.bestTimeSec,
        bestKills: this.savedRecords.bestKills,
        audioMuted: this.audioSystem.isMuted(),
        fps: this.game.loop.actualFps,
        matchState: this.matchState,
        bossHud,
        inventory: this.upgradeSystem.getInventoryCapacityState(invContext),
      }),
    );
  }
}
