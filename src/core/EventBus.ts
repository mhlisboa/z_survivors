import Phaser from 'phaser';
import type {
  GameMode,
  PauseMenuTelemetry,
  PlayerHudTelemetry,
  UpgradeChoiceOffer,
  UpgradeId,
} from './Types';

export interface LevelUpPromptPayload {
  readonly newLevel: number;
  readonly choices: readonly UpgradeChoiceOffer[];
  readonly isFreeReward?: boolean;
  /** Cargas restantes de Reroll/Skip/Banish na run (ausente = ações indisponíveis). */
  readonly rerollsLeft?: number;
  readonly skipsLeft?: number;
  readonly banishesLeft?: number;
  /** Quando `true`, as ofertas são apenas de fallback e Reroll/Banish ficam desabilitados. */
  readonly actionsLocked?: boolean;
}

export interface GameOverPayload {
  readonly elapsedSec: number;
  readonly killCount: number;
  readonly levelReached: number;
  readonly bestTimeSec: number;
  readonly bestKills: number;
  readonly isNewRecord: boolean;
  readonly isVictory?: boolean;
  readonly dnaEarned?: number;
  readonly mode?: GameMode;
  /** Maior multiplicador de dificuldade total alcançado (Modo Infinito). */
  readonly peakDifficulty?: number;
}

/** Estado do medidor de dificuldade exibido no Modo Infinito. */
export interface InfiniteDifficultyPayload {
  readonly active: boolean;
  /** Multiplicador total de dificuldade (DNA + tempo). */
  readonly multiplier: number;
  readonly tier: number;
  /** Progresso (0..1) até o próximo tier. */
  readonly progress: number;
}

/**
 * Mapa de eventos fortemente tipados para desacoplar GameScene e UIScene.
 */
export interface GameEventMap {
  'player:telemetry': PlayerHudTelemetry;
  'infinite:difficulty': InfiniteDifficultyPayload;
  'inventory:toggle-hud': boolean;
  'debug:toggle-footprints': boolean;
  'audio:toggle-mute': boolean;
  'pause:toggle': undefined;
  'pause:show': PauseMenuTelemetry;
  'pause:hide': undefined;
  'pause:request-resume': undefined;
  'progression:level-up-prompt': LevelUpPromptPayload;
  'progression:select-upgrade': UpgradeId;
  'progression:reroll': undefined;
  'progression:skip': undefined;
  'progression:banish': UpgradeId;
  'match:game-over': GameOverPayload;
  'match:request-restart': undefined;
  'match:return-to-hub': undefined;
}

class TypedEventBus {
  private readonly emitter = new Phaser.Events.EventEmitter();

  public emit<K extends keyof GameEventMap>(event: K, payload: GameEventMap[K]): void {
    this.emitter.emit(event, payload);
  }

  public on<K extends keyof GameEventMap>(
    event: K,
    listener: (payload: GameEventMap[K]) => void,
    context?: unknown,
  ): void {
    this.emitter.on(event, listener, context);
  }

  public off<K extends keyof GameEventMap>(
    event: K,
    listener?: (payload: GameEventMap[K]) => void,
    context?: unknown,
  ): void {
    this.emitter.off(event, listener, context);
  }

  public removeAllListeners(): void {
    this.emitter.removeAllListeners();
  }
}

export const EventBus = new TypedEventBus();
