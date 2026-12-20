import { describe, expect, it } from 'vitest';
import { ENEMIES_CATALOG } from '../src/data/enemies.data';
import { AudioSystem } from '../src/systems/AudioSystem';
import { computeEllipticalOrbitPoint } from '../src/utils/CombatMath';
import { StorageService } from '../src/utils/StorageService';

describe('Fase 5 - Persistência, Áudio Throttling, Órbita 3/4 e Conteúdo Expandido', () => {
  describe('StorageService', () => {
    it('salva e recupera recordes de partida com validação de esquema', () => {
      let storeData: string | null = null;
      const service = new StorageService({
        getItem: () => storeData,
        setItem: (_k, val) => {
          storeData = val;
        },
      });

      const initial = service.loadRecords();
      expect(initial.bestKills).toBe(0);
      expect(initial.totalRuns).toBe(0);

      const firstRun = service.recordMatchResult(75.8, 42, 6);
      expect(firstRun.isNewRecord).toBe(true);
      expect(firstRun.updated.bestTimeSec).toBe(75);
      expect(firstRun.updated.bestKills).toBe(42);
      expect(firstRun.updated.bestLevel).toBe(6);
      expect(firstRun.updated.totalRuns).toBe(1);

      // Partida menor não sobrescreve o recorde máximo, apenas incrementa totalRuns
      const secondRun = service.recordMatchResult(30, 15, 3);
      expect(secondRun.isNewRecord).toBe(false);
      expect(secondRun.updated.bestTimeSec).toBe(75);
      expect(secondRun.updated.bestKills).toBe(42);
      expect(secondRun.updated.totalRuns).toBe(2);
    });
  });

  describe('AudioSystem Throttling', () => {
    it('impede disparos sonoros repetidos dentro da janela mínima de throttling e respeita o Mute', () => {
      const audio = new AudioSystem(false);

      expect(audio.canPlaySfx('hit', 1000)).toBe(true);
      // 15ms depois (< 45ms de intervalo mínimo para 'hit') -> bloqueado
      expect(audio.canPlaySfx('hit', 1015)).toBe(false);
      // 50ms depois -> permitido
      expect(audio.canPlaySfx('hit', 1050)).toBe(true);

      audio.setMuted(true);
      expect(audio.canPlaySfx('hit', 2000)).toBe(false);
    });
  });

  describe('computeEllipticalOrbitPoint (Lâminas Orbitais 3/4)', () => {
    it('calcula trajetória elíptica com raio horizontal maior que o raio vertical (perspectiva 3/4)', () => {
      const east = computeEllipticalOrbitPoint(500, 500, 54, 40, 0);
      expect(east.x).toBeCloseTo(554, 5);
      expect(east.y).toBeCloseTo(500, 5);

      const south = computeEllipticalOrbitPoint(500, 500, 54, 40, Math.PI / 2);
      expect(south.x).toBeCloseTo(500, 5);
      expect(south.y).toBeCloseTo(540, 5);
    });
  });

  describe('Catálogo Expandido de Inimigos (Fase 5)', () => {
    it('contém os 4 arquétipos configurados com atributos progressivos', () => {
      expect(ENEMIES_CATALOG.enemy_swarm_imp.maxHp).toBeLessThan(
        ENEMIES_CATALOG.enemy_wraith_swift.maxHp,
      );
      expect(ENEMIES_CATALOG.enemy_wraith_swift.maxHp).toBeLessThan(
        ENEMIES_CATALOG.enemy_tank_golem.maxHp,
      );
      expect(ENEMIES_CATALOG.enemy_tank_golem.maxHp).toBeLessThan(
        ENEMIES_CATALOG.enemy_elite_warlord.maxHp,
      );
    });
  });
});
