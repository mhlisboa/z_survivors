import type {
  GameMode,
  PermanentUpgradeId,
  PermanentUpgradeLevels,
  SavedPlayerRecords,
} from '../core/Types';
import {
  getPermanentUpgradeNextCost,
  PERMANENT_UPGRADES_CATALOG,
  PERMANENT_UPGRADES_LIST,
} from '../data/upgrades.data';

const STORAGE_KEY = 'browser_survivors_records_v1';

export const DEFAULT_RECORDS: SavedPlayerRecords = {
  version: 1,
  bestTimeSec: 0,
  bestKills: 0,
  bestLevel: 1,
  totalRuns: 0,
  audioMuted: false,
  totalDna: 0,
  clearedStages: [],
  permanentUpgrades: {},
  infiniteBestTimeSec: 0,
  infiniteBestKills: 0,
  infiniteBestDifficulty: 1,
} as const;

export type PurchaseFailureReason =
  | 'insufficient_dna'
  | 'max_level'
  | 'invalid_id'
  | 'locked';

export interface PurchaseUpgradeResult {
  readonly success: boolean;
  readonly reason?: PurchaseFailureReason;
  readonly records: SavedPlayerRecords;
  readonly costPaid: number;
  readonly newLevel: number;
}

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function sanitizePermanentUpgrades(raw: unknown): PermanentUpgradeLevels {
  if (!raw || typeof raw !== 'object') {
    return {};
  }
  const source = raw as Record<string, unknown>;
  const sanitized: Partial<Record<PermanentUpgradeId, number>> = {};

  for (let i = 0; i < PERMANENT_UPGRADES_LIST.length; i++) {
    const cfg = PERMANENT_UPGRADES_LIST[i]!;
    const val = source[cfg.id];
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      sanitized[cfg.id] = Math.min(cfg.maxLevel, Math.max(0, Math.floor(val)));
    }
  }

  return sanitized;
}

/**
 * Serviço de persistência local seguro com validação de esquema e fallback em memória.
 */
export class StorageService {
  private readonly backend: KeyValueStorage;
  private memoryFallback: string | null = null;
  private isPurchasing = false;

  public constructor(customBackend?: KeyValueStorage) {
    if (customBackend) {
      this.backend = customBackend;
    } else if (typeof window !== 'undefined' && window.localStorage) {
      this.backend = window.localStorage;
    } else {
      this.backend = {
        getItem: (): string | null => this.memoryFallback,
        setItem: (_k: string, val: string): void => {
          this.memoryFallback = val;
        },
      };
    }
  }

  public loadRecords(): SavedPlayerRecords {
    try {
      const raw = this.backend.getItem(STORAGE_KEY);
      if (!raw) {
        return { ...DEFAULT_RECORDS, permanentUpgrades: {} };
      }
      const parsed = JSON.parse(raw) as Partial<SavedPlayerRecords>;
      return {
        version: 1,
        bestTimeSec:
          typeof parsed.bestTimeSec === 'number' && parsed.bestTimeSec >= 0
            ? parsed.bestTimeSec
            : 0,
        bestKills:
          typeof parsed.bestKills === 'number' && parsed.bestKills >= 0
            ? Math.floor(parsed.bestKills)
            : 0,
        bestLevel:
          typeof parsed.bestLevel === 'number' && parsed.bestLevel >= 1
            ? Math.floor(parsed.bestLevel)
            : 1,
        totalRuns:
          typeof parsed.totalRuns === 'number' && parsed.totalRuns >= 0
            ? Math.floor(parsed.totalRuns)
            : 0,
        audioMuted: typeof parsed.audioMuted === 'boolean' ? parsed.audioMuted : false,
        totalDna:
          typeof parsed.totalDna === 'number' && parsed.totalDna >= 0
            ? Math.floor(parsed.totalDna)
            : 0,
        clearedStages: Array.isArray(parsed.clearedStages) ? parsed.clearedStages : [],
        permanentUpgrades: sanitizePermanentUpgrades(parsed.permanentUpgrades),
        infiniteBestTimeSec:
          typeof parsed.infiniteBestTimeSec === 'number' && parsed.infiniteBestTimeSec >= 0
            ? parsed.infiniteBestTimeSec
            : 0,
        infiniteBestKills:
          typeof parsed.infiniteBestKills === 'number' && parsed.infiniteBestKills >= 0
            ? Math.floor(parsed.infiniteBestKills)
            : 0,
        infiniteBestDifficulty:
          typeof parsed.infiniteBestDifficulty === 'number' && parsed.infiniteBestDifficulty >= 1
            ? parsed.infiniteBestDifficulty
            : 1,
      };
    } catch {
      return { ...DEFAULT_RECORDS, permanentUpgrades: {} };
    }
  }

  public saveRecords(records: SavedPlayerRecords): void {
    try {
      this.backend.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch {
      // Ignora erros de quota/modo privado sem interromper o jogo
    }
  }

  public getPermanentUpgradeLevel(
    id: PermanentUpgradeId,
    records?: SavedPlayerRecords,
  ): number {
    const cfg = PERMANENT_UPGRADES_CATALOG[id];
    if (!cfg) return 0;
    const source = records ?? this.loadRecords();
    const raw = source.permanentUpgrades?.[id] ?? 0;
    return Math.min(cfg.maxLevel, Math.max(0, Math.floor(raw)));
  }

  /**
   * Realiza a compra de 1 nível de um atributo permanente utilizando o saldo de DNA.
   * Garante transação atômica, proteção contra reentrância/duplicação, limite máximo e saldo suficiente.
   */
  public purchasePermanentUpgrade(id: PermanentUpgradeId): PurchaseUpgradeResult {
    const current = this.loadRecords();

    if (this.isPurchasing) {
      return {
        success: false,
        reason: 'locked',
        records: current,
        costPaid: 0,
        newLevel: this.getPermanentUpgradeLevel(id, current),
      };
    }

    this.isPurchasing = true;
    try {
      const cfg = PERMANENT_UPGRADES_CATALOG[id];
      if (!cfg) {
        return {
          success: false,
          reason: 'invalid_id',
          records: current,
          costPaid: 0,
          newLevel: 0,
        };
      }

      const currentLevel = this.getPermanentUpgradeLevel(id, current);
      if (currentLevel >= cfg.maxLevel) {
        return {
          success: false,
          reason: 'max_level',
          records: current,
          costPaid: 0,
          newLevel: currentLevel,
        };
      }

      const nextCost = getPermanentUpgradeNextCost(id, currentLevel);
      const currentDna = current.totalDna ?? 0;

      if (nextCost === null || currentDna < nextCost) {
        return {
          success: false,
          reason: 'insufficient_dna',
          records: current,
          costPaid: 0,
          newLevel: currentLevel,
        };
      }

      const newLevel = currentLevel + 1;
      const updatedUpgrades: PermanentUpgradeLevels = {
        ...(current.permanentUpgrades ?? {}),
        [id]: newLevel,
      };

      const updated: SavedPlayerRecords = {
        ...current,
        totalDna: currentDna - nextCost,
        permanentUpgrades: updatedUpgrades,
      };

      this.saveRecords(updated);
      return {
        success: true,
        records: updated,
        costPaid: nextCost,
        newLevel,
      };
    } finally {
      this.isPurchasing = false;
    }
  }

  /**
   * Atualiza os recordes ao final de uma partida e informa se houve novo recorde de tempo ou abates.
   * No Modo Infinito (`mode === 'INFINITE'`) os recordes são mantidos separadamente da Campanha
   * e nenhuma fase é marcada como completada.
   */
  public recordMatchResult(
    elapsedSec: number,
    kills: number,
    level: number,
    dnaCollected = 0,
    stageClearedId?: string,
    mode: GameMode = 'CAMPAIGN',
    peakDifficulty = 1,
  ): { updated: SavedPlayerRecords; isNewRecord: boolean } {
    const current = this.loadRecords();
    const isInfinite = mode === 'INFINITE';
    const isNewRecord = isInfinite
      ? elapsedSec > (current.infiniteBestTimeSec ?? 0) || kills > (current.infiniteBestKills ?? 0)
      : elapsedSec > current.bestTimeSec || kills > current.bestKills;

    const clearedSet = new Set(current.clearedStages ?? []);
    if (stageClearedId && !isInfinite) {
      clearedSet.add(stageClearedId);
    }

    const updated: SavedPlayerRecords = {
      ...current,
      version: 1,
      bestTimeSec: isInfinite
        ? current.bestTimeSec
        : Math.max(current.bestTimeSec, Math.floor(elapsedSec)),
      bestKills: isInfinite ? current.bestKills : Math.max(current.bestKills, Math.floor(kills)),
      bestLevel: Math.max(current.bestLevel, Math.floor(level)),
      totalRuns: current.totalRuns + 1,
      audioMuted: current.audioMuted,
      totalDna: (current.totalDna ?? 0) + Math.max(0, Math.floor(dnaCollected)),
      clearedStages: Array.from(clearedSet),
      permanentUpgrades: current.permanentUpgrades ?? {},
      infiniteBestTimeSec: isInfinite
        ? Math.max(current.infiniteBestTimeSec ?? 0, Math.floor(elapsedSec))
        : (current.infiniteBestTimeSec ?? 0),
      infiniteBestKills: isInfinite
        ? Math.max(current.infiniteBestKills ?? 0, Math.floor(kills))
        : (current.infiniteBestKills ?? 0),
      infiniteBestDifficulty: isInfinite
        ? Math.max(current.infiniteBestDifficulty ?? 1, Number(peakDifficulty.toFixed(2)))
        : (current.infiniteBestDifficulty ?? 1),
    };

    this.saveRecords(updated);
    return { updated, isNewRecord };
  }

  public setAudioMuted(muted: boolean): SavedPlayerRecords {
    const current = this.loadRecords();
    const updated: SavedPlayerRecords = {
      ...current,
      audioMuted: muted,
    };
    this.saveRecords(updated);
    return updated;
  }
}

export const defaultStorageService = new StorageService();
