import type { CharacterConfig } from '../core/Types';

/**
 * Catálogo Data-Driven de personagens jogáveis.
 * Na Fase 1–3 (MVP), definimos o herói inicial com pegada (footprint) calibrada para câmera 3/4.
 */
export const DEFAULT_CHARACTER: CharacterConfig = {
  id: 'char_vanguard_mage',
  name: 'Leon (Oficial Sobrevivente)',
  description: 'Policial tático com armamento automático e treinamento contra hordas de mortos-vivos.',
  footprintRadius: 9,
  visualHeight: 30,
  startingWeaponId: 'weapon_arcane_wand',
  baseStats: {
    maxHp: 100,
    moveSpeed: 135,
    magnetRadius: 72,
    damageMultiplier: 1.0,
    attackSpeedMultiplier: 1.0,
    projectileSpeedMultiplier: 1.0,
  },
} as const;

export const CHARACTERS_CATALOG: Readonly<Record<string, CharacterConfig>> = {
  [DEFAULT_CHARACTER.id]: DEFAULT_CHARACTER,
} as const;
