import { INVENTORY_CONFIG, RUN_ACTIONS_CONFIG, TEXTURE_KEYS } from '../core/Constants';
import type {
  PermanentUpgradeConfig,
  PermanentUpgradeId,
  UpgradeConfig,
  UpgradeId,
} from '../core/Types';

/**
 * Catálogo Data-Driven de Melhorias e Habilidades (MVP + Expansão Fase 5).
 */
export const UPGRADES_LIST: readonly UpgradeConfig[] = [
  {
    id: 'upgrade_orbital_blades',
    name: 'Nunchakus',
    description:
      '+1 Nunchaku em corrente que gira periodicamente ao redor do sobrevivente. Cada nível aumenta o tempo ativo e reduz a recarga.',
    accentColorHex: '#ffbe0b',
    iconTextureKey: TEXTURE_KEYS.ICON_WEAPON_NUNCHAKU,
    kind: 'weapon',
    maxRank: 5,
    weight: 95,
    modifiers: {
      orbitalBladesAdd: 1,
    },
  },
  {
    id: 'upgrade_astral_nova',
    name: 'Pulso Eletromagnético',
    description:
      'Emite pulsos eletromagnéticos ao redor do sobrevivente com dano em área e empurrão. Cada nível aumenta o dano, o raio e reduz a recarga.',
    accentColorHex: '#72efdd',
    iconTextureKey: TEXTURE_KEYS.ICON_WEAPON_EMP,
    kind: 'weapon',
    maxRank: 5,
    weight: 90,
    modifiers: {
      astralNovaRankAdd: 1,
    },
  },
  {
    id: 'upgrade_frag_grenade',
    name: 'Granada Frag (Área)',
    description:
      'Arremessa uma granada na maior concentração de inimigos próximos, explodindo em área. Cada nível aumenta o dano, o raio e reduz a recarga.',
    accentColorHex: '#ff4d4d',
    iconTextureKey: TEXTURE_KEYS.ICON_WEAPON_GRENADE,
    kind: 'weapon',
    maxRank: 5,
    weight: 92,
    modifiers: {
      fragGrenadeRankAdd: 1,
    },
  },
  {
    id: 'upgrade_combat_drone',
    name: 'Drone de Combate',
    description:
      'Sobrevoa o sobrevivente periodicamente e metralha o alvo mais próximo. Cada nível aumenta o dano por tiro, o tempo de voo e reduz a recarga.',
    accentColorHex: '#00f5d4',
    iconTextureKey: TEXTURE_KEYS.ICON_WEAPON_DRONE,
    kind: 'weapon',
    maxRank: 5,
    weight: 90,
    modifiers: {
      combatDroneRankAdd: 1,
    },
  },
  {
    id: 'upgrade_damage',
    name: 'Soro Mutagênico',
    description: '+25% de Dano em todas as armas por nível.',
    accentColorHex: '#ff6b6b',
    iconTextureKey: TEXTURE_KEYS.ICON_PASSIVE_DAMAGE,
    kind: 'passive',
    maxRank: 8,
    weight: 100,
    modifiers: {
      damageMultiplierAdd: 0.25,
    },
  },
  {
    id: 'upgrade_attack_speed',
    name: 'Injeção de Adrenalina',
    description:
      '+14% de Velocidade de Ataque por nível, reduzindo o tempo de recarga das armas.',
    accentColorHex: '#4deeea',
    iconTextureKey: TEXTURE_KEYS.ICON_PASSIVE_ATTACK_SPEED,
    kind: 'passive',
    maxRank: 8,
    weight: 100,
    modifiers: {
      attackSpeedMultiplierAdd: 0.14,
    },
  },
  {
    id: 'upgrade_multishot',
    name: 'Cano Serrado',
    description:
      '+1 Projétil por nível nos disparos da Pistola e +1 corrente ativa nos Nunchakus.',
    accentColorHex: '#ffd166',
    iconTextureKey: TEXTURE_KEYS.ICON_PASSIVE_MULTISHOT,
    kind: 'passive',
    maxRank: 5,
    weight: 70,
    modifiers: {
      bonusProjectilesAdd: 1,
    },
  },
  {
    id: 'upgrade_move_speed',
    name: 'Energético',
    description: '+14% de Velocidade de Movimento por nível.',
    accentColorHex: '#06d6a0',
    iconTextureKey: TEXTURE_KEYS.ICON_PASSIVE_MOVE_SPEED,
    kind: 'passive',
    maxRank: 5,
    weight: 85,
    modifiers: {
      moveSpeedMultiplierAdd: 0.14,
    },
  },
  {
    id: 'upgrade_vitality',
    name: 'Kit de Primeiros Socorros',
    description: '+25 de Vida Máxima e recupera 35 de Vida imediatamente a cada nível.',
    accentColorHex: '#2ec4b6',
    iconTextureKey: TEXTURE_KEYS.ICON_PASSIVE_VITALITY,
    kind: 'passive',
    maxRank: 6,
    weight: 85,
    modifiers: {
      maxHpAdd: 25,
      healAmount: 35,
    },
  },
  {
    id: 'upgrade_magnet',
    name: 'Radar Portátil',
    description: '+35% de Alcance de Coleta de Gemas de XP por nível.',
    accentColorHex: '#c77dff',
    iconTextureKey: TEXTURE_KEYS.ICON_PASSIVE_MAGNET,
    kind: 'passive',
    maxRank: 5,
    weight: 75,
    modifiers: {
      magnetRadiusMultiplierAdd: 0.35,
    },
  },
  {
    id: 'upgrade_duration',
    name: 'Máscara de Oxigênio',
    description:
      '+10% de Duração por nível: prolonga o tempo ativo dos Nunchakus e do Drone de Combate.',
    accentColorHex: '#8ecae6',
    iconTextureKey: TEXTURE_KEYS.ICON_PASSIVE_DURATION,
    kind: 'passive',
    maxRank: 5,
    weight: 80,
    modifiers: {
      durationMultiplierAdd: 0.1,
    },
  },
  {
    id: 'upgrade_area',
    name: 'Munições Modificadas',
    description:
      '+8% de Área por nível: aumenta o tamanho dos projéteis e o raio dos Nunchakus, Pulso Eletromagnético e Granada Frag.',
    accentColorHex: '#f4a261',
    iconTextureKey: TEXTURE_KEYS.ICON_PASSIVE_AREA,
    kind: 'passive',
    maxRank: 5,
    weight: 80,
    modifiers: {
      areaMultiplierAdd: 0.08,
    },
  },
  {
    id: 'upgrade_luck',
    name: 'Biscoito da Sorte (WIP)',
    description:
      '[WIP] Item em desenvolvimento (+8% de Sorte por nível). Desativado nos sorteios e sem efeito ativo na partida.',
    accentColorHex: '#80ed99',
    iconTextureKey: TEXTURE_KEYS.ICON_PASSIVE_LUCK,
    kind: 'passive',
    maxRank: 5,
    weight: 60,
    wip: true,
    modifiers: {
      luckMultiplierAdd: 0.08,
    },
  },
] as const;

export const FALLBACK_MAX_UPGRADES_LIST: readonly UpgradeConfig[] = [
  {
    id: 'fallback_heal_25',
    name: 'Kit de Emergência',
    description: 'Recupera imediatamente 25 pontos de Vida.',
    accentColorHex: '#2ec4b6',
    iconTextureKey: TEXTURE_KEYS.ICON_FALLBACK_HEAL,
    kind: 'fallback',
    maxRank: 999,
    weight: 100,
    modifiers: {
      healAmount: 25,
    },
  },
  {
    id: 'fallback_dna_15',
    name: 'Recursos Genéticos',
    description: 'Concede 15 de DNA imediato (escalado pela Dificuldade) para o Laboratório de DNA.',
    accentColorHex: '#ffd166',
    iconTextureKey: TEXTURE_KEYS.ICON_FALLBACK_DNA,
    kind: 'fallback',
    maxRank: 999,
    weight: 100,
    modifiers: {
      dnaAmount: 15,
    },
  },
] as const;

export const UPGRADES_CATALOG: Readonly<Record<UpgradeId, UpgradeConfig>> = {
  upgrade_orbital_blades: UPGRADES_LIST[0]!,
  upgrade_astral_nova: UPGRADES_LIST[1]!,
  upgrade_frag_grenade: UPGRADES_LIST[2]!,
  upgrade_combat_drone: UPGRADES_LIST[3]!,
  upgrade_damage: UPGRADES_LIST[4]!,
  upgrade_attack_speed: UPGRADES_LIST[5]!,
  upgrade_multishot: UPGRADES_LIST[6]!,
  upgrade_move_speed: UPGRADES_LIST[7]!,
  upgrade_vitality: UPGRADES_LIST[8]!,
  upgrade_magnet: UPGRADES_LIST[9]!,
  upgrade_duration: UPGRADES_LIST[10]!,
  upgrade_area: UPGRADES_LIST[11]!,
  upgrade_luck: UPGRADES_LIST[12]!,
  fallback_heal_25: FALLBACK_MAX_UPGRADES_LIST[0]!,
  fallback_dna_15: FALLBACK_MAX_UPGRADES_LIST[1]!,
} as const;

/**
 * Catálogo Data-Driven dos 18 Upgrades Permanentes da Conta (Loja de DNA).
 * Inclui os 13 atributos de combate, 2 expansões de capacidade de inventário (3 -> 4 -> 5 slots)
 * e 3 expansões de ações de escolha (Reroll, Skip e Banish: 1 -> até 5 cargas por run).
 */
export const PERMANENT_UPGRADES_LIST: readonly PermanentUpgradeConfig[] = [
  {
    id: 'damage',
    name: 'Dano',
    icon: 'DMG',
    iconTextureKey: TEXTURE_KEYS.ICON_PASSIVE_DAMAGE,
    description: 'Aumenta em +5% por nível o dano de todas as armas.',
    effectLabel: '+5% Dano',
    maxLevel: 10,
    costs: [30, 75, 150, 280, 480, 800, 1250, 1900, 2850, 4200],
    bonusPerLevel: 0.05,
  },
  {
    id: 'max_hp',
    name: 'Vida',
    icon: 'HP',
    iconTextureKey: TEXTURE_KEYS.ICON_PASSIVE_VITALITY,
    description: 'Aumenta em +10 por nível a Vida Máxima e inicial.',
    effectLabel: '+10 HP Máx.',
    maxLevel: 10,
    costs: [25, 60, 120, 220, 380, 620, 980, 1500, 2250, 3300],
    bonusPerLevel: 10,
  },
  {
    id: 'regen',
    name: 'Regen',
    icon: 'REG',
    iconTextureKey: TEXTURE_KEYS.ICON_PERM_REGEN,
    description: 'Regenera continuamente +0,4 de Vida por segundo por nível.',
    effectLabel: '+0.4 HP/s',
    maxLevel: 10,
    costs: [30, 75, 150, 280, 480, 800, 1250, 1900, 2850, 4200],
    bonusPerLevel: 0.4,
  },
  {
    id: 'attack_speed',
    name: 'Velocidade de Ataque',
    icon: 'SPD',
    iconTextureKey: TEXTURE_KEYS.ICON_PASSIVE_ATTACK_SPEED,
    description: 'Reduz o tempo de recarga de todas as armas em +5% por nível.',
    effectLabel: '+5% Vel. Ataque',
    maxLevel: 10,
    costs: [30, 75, 150, 280, 480, 800, 1250, 1900, 2850, 4200],
    bonusPerLevel: 0.05,
  },
  {
    id: 'move_speed',
    name: 'Velocidade de Movimento',
    icon: 'MOV',
    iconTextureKey: TEXTURE_KEYS.ICON_PASSIVE_MOVE_SPEED,
    description: 'Aumenta em +3% por nível a velocidade de movimento.',
    effectLabel: '+3% Vel. Mov.',
    maxLevel: 10,
    costs: [25, 60, 120, 220, 380, 620, 980, 1500, 2250, 3300],
    bonusPerLevel: 0.03,
  },
  {
    id: 'projectiles',
    name: 'Projéteis',
    icon: 'PRJ',
    iconTextureKey: TEXTURE_KEYS.ICON_PASSIVE_MULTISHOT,
    description: 'Adiciona +1 disparo à Pistola e +1 corrente aos Nunchakus.',
    effectLabel: '+1 Projétil',
    maxLevel: 4,
    costs: [150, 450, 1200, 3000],
    bonusPerLevel: 1,
  },
  {
    id: 'magnet',
    name: 'Alcance de Coleta',
    icon: 'MAG',
    iconTextureKey: TEXTURE_KEYS.ICON_PASSIVE_MAGNET,
    description: 'Aumenta em +12% por nível o raio de atração de Gemas de XP.',
    effectLabel: '+12% Alcance',
    maxLevel: 10,
    costs: [25, 60, 120, 220, 380, 620, 980, 1500, 2250, 3300],
    bonusPerLevel: 0.12,
  },
  {
    id: 'luck',
    name: 'Sorte',
    icon: 'LCK',
    iconTextureKey: TEXTURE_KEYS.ICON_PERM_LUCK,
    description: 'Favorece melhorias menos comuns no Level Up e dá leve bônus de XP.',
    effectLabel: '+8% Sorte',
    maxLevel: 10,
    costs: [30, 75, 150, 280, 480, 800, 1250, 1900, 2850, 4200],
    bonusPerLevel: 0.08,
  },
  {
    id: 'lifesteal',
    name: 'Roubo de Vida',
    icon: 'VMP',
    iconTextureKey: TEXTURE_KEYS.ICON_PERM_LIFESTEAL,
    description: 'Concede +1% de chance por nível de curar 1 HP ao acertar inimigos.',
    effectLabel: '+1% Roubo Vida',
    maxLevel: 10,
    costs: [45, 110, 220, 400, 700, 1150, 1800, 2750, 4100, 6000],
    bonusPerLevel: 1,
  },
  {
    id: 'duration',
    name: 'Duração',
    icon: 'DUR',
    iconTextureKey: TEXTURE_KEYS.ICON_PERM_DURATION,
    description: 'Aumenta em +8% por nível o tempo ativo dos Nunchakus e do Drone.',
    effectLabel: '+8% Duração',
    maxLevel: 10,
    costs: [25, 60, 120, 220, 380, 620, 980, 1500, 2250, 3300],
    bonusPerLevel: 0.08,
  },
  {
    id: 'area',
    name: 'Área',
    icon: 'ARE',
    iconTextureKey: TEXTURE_KEYS.ICON_PERM_AREA,
    description: 'Aumenta em +6% por nível o raio de explosões, Nunchakus e tiros.',
    effectLabel: '+6% Área',
    maxLevel: 10,
    costs: [30, 75, 150, 280, 480, 800, 1250, 1900, 2850, 4200],
    bonusPerLevel: 0.06,
  },
  {
    id: 'difficulty',
    name: 'Dificuldade',
    icon: 'DIF',
    iconTextureKey: TEXTURE_KEYS.ICON_PERM_DIFFICULTY,
    description: 'Aumenta em +10% a força da horda e +10% o ganho de XP e DNA.',
    effectLabel: '+10% Dif/XP/DNA',
    maxLevel: 10,
    costs: [30, 75, 150, 280, 480, 800, 1250, 1900, 2850, 4200],
    bonusPerLevel: 0.1,
  },
  {
    id: 'experience',
    name: 'Experiência',
    icon: 'EXP',
    iconTextureKey: TEXTURE_KEYS.ICON_PERM_EXPERIENCE,
    description: 'Aumenta em +8% por nível todo o XP coletado nas partidas.',
    effectLabel: '+8% XP Ganho',
    maxLevel: 10,
    costs: [25, 60, 120, 220, 380, 620, 980, 1500, 2250, 3300],
    bonusPerLevel: 0.08,
  },
  {
    id: 'weapon_slots',
    name: 'Coldres de Armas',
    icon: 'WPN',
    iconTextureKey: TEXTURE_KEYS.ICON_PERM_WEAPON_SLOTS,
    description: 'Expande a capacidade máxima de armas na partida (3 → 4 → 5).',
    effectLabel: '+1 Espaço Arma',
    maxLevel: 2,
    costs: [150, 400],
    bonusPerLevel: 1,
  },
  {
    id: 'passive_slots',
    name: 'Compartimentos Táticos',
    icon: 'PAS',
    iconTextureKey: TEXTURE_KEYS.ICON_PERM_PASSIVE_SLOTS,
    description: 'Expande a capacidade máxima de itens passivos (3 → 4 → 5).',
    effectLabel: '+1 Espaço Passivo',
    maxLevel: 2,
    costs: [120, 320],
    bonusPerLevel: 1,
  },
  {
    id: 'reroll',
    name: 'Re-rolar',
    icon: 'RRL',
    iconTextureKey: TEXTURE_KEYS.ICON_PERM_REROLL,
    description: 'Soma +1 carga por partida para re-rolar opções no Level Up (1 → 5).',
    effectLabel: '+1 Re-rolar',
    maxLevel: 4,
    costs: [60, 150, 320, 600],
    bonusPerLevel: 1,
  },
  {
    id: 'skip',
    name: 'Pular',
    icon: 'SKP',
    iconTextureKey: TEXTURE_KEYS.ICON_PERM_SKIP,
    description: 'Soma +1 carga por partida para pular uma escolha no Level Up (1 → 5).',
    effectLabel: '+1 Pular',
    maxLevel: 4,
    costs: [50, 120, 260, 500],
    bonusPerLevel: 1,
  },
  {
    id: 'banish',
    name: 'Banir',
    icon: 'BNH',
    iconTextureKey: TEXTURE_KEYS.ICON_PERM_BANISH,
    description: 'Soma +1 carga para banir um item pelo resto da partida (1 → 5).',
    effectLabel: '+1 Banir',
    maxLevel: 4,
    costs: [75, 180, 380, 720],
    bonusPerLevel: 1,
  },
] as const;

export const PERMANENT_UPGRADES_CATALOG: Readonly<
  Record<PermanentUpgradeId, PermanentUpgradeConfig>
> = {
  damage: PERMANENT_UPGRADES_LIST[0]!,
  max_hp: PERMANENT_UPGRADES_LIST[1]!,
  regen: PERMANENT_UPGRADES_LIST[2]!,
  attack_speed: PERMANENT_UPGRADES_LIST[3]!,
  move_speed: PERMANENT_UPGRADES_LIST[4]!,
  projectiles: PERMANENT_UPGRADES_LIST[5]!,
  magnet: PERMANENT_UPGRADES_LIST[6]!,
  luck: PERMANENT_UPGRADES_LIST[7]!,
  lifesteal: PERMANENT_UPGRADES_LIST[8]!,
  duration: PERMANENT_UPGRADES_LIST[9]!,
  area: PERMANENT_UPGRADES_LIST[10]!,
  difficulty: PERMANENT_UPGRADES_LIST[11]!,
  experience: PERMANENT_UPGRADES_LIST[12]!,
  weapon_slots: PERMANENT_UPGRADES_LIST[13]!,
  passive_slots: PERMANENT_UPGRADES_LIST[14]!,
  reroll: PERMANENT_UPGRADES_LIST[15]!,
  skip: PERMANENT_UPGRADES_LIST[16]!,
  banish: PERMANENT_UPGRADES_LIST[17]!,
} as const;

/**
 * Retorna o custo em DNA do próximo nível para um atributo permanente,
 * ou `null` caso o atributo já tenha atingido seu nível máximo.
 */
export function getPermanentUpgradeNextCost(
  id: PermanentUpgradeId,
  currentLevel: number,
): number | null {
  const cfg = PERMANENT_UPGRADES_CATALOG[id];
  if (!cfg) return null;
  const safeLevel = Math.max(0, Math.floor(currentLevel));
  if (safeLevel >= cfg.maxLevel) {
    return null;
  }
  const cost = cfg.costs[safeLevel];
  return typeof cost === 'number' ? cost : null;
}

/**
 * Formata o resumo visual do bônus atual e do próximo nível para exibição na Loja.
 */
export function formatPermanentUpgradeEffectSummary(
  id: PermanentUpgradeId,
  currentLevel: number,
): string {
  const cfg = PERMANENT_UPGRADES_CATALOG[id];
  const safeLevel = Math.max(0, Math.min(cfg.maxLevel, Math.floor(currentLevel)));
  const totalBonus = safeLevel * cfg.bonusPerLevel;

  switch (id) {
    case 'max_hp':
      return `${cfg.effectLabel}/nv (Atual: +${Math.round(totalBonus)} HP)`;
    case 'regen':
      return `${cfg.effectLabel}/nv (Atual: +${totalBonus.toFixed(1)}/s)`;
    case 'projectiles':
      return `${cfg.effectLabel}/nv (Atual: +${Math.round(totalBonus)})`;
    case 'lifesteal':
      return `${cfg.effectLabel}/nv (Atual: +${Math.round(totalBonus)}%)`;
    case 'weapon_slots': {
      const slots = Math.min(
        INVENTORY_CONFIG.MAX_WEAPON_SLOTS,
        INVENTORY_CONFIG.BASE_WEAPON_SLOTS + Math.round(totalBonus),
      );
      return `${cfg.effectLabel}/nv (Atual: ${slots}/${INVENTORY_CONFIG.MAX_WEAPON_SLOTS})`;
    }
    case 'passive_slots': {
      const slots = Math.min(
        INVENTORY_CONFIG.MAX_PASSIVE_SLOTS,
        INVENTORY_CONFIG.BASE_PASSIVE_SLOTS + Math.round(totalBonus),
      );
      return `${cfg.effectLabel}/nv (Atual: ${slots}/${INVENTORY_CONFIG.MAX_PASSIVE_SLOTS})`;
    }
    case 'reroll': {
      const total = Math.min(
        RUN_ACTIONS_CONFIG.MAX_REROLLS_PER_RUN,
        RUN_ACTIONS_CONFIG.BASE_REROLLS_PER_RUN + Math.round(totalBonus),
      );
      return `${cfg.effectLabel}/nv (Atual: ${total}/${RUN_ACTIONS_CONFIG.MAX_REROLLS_PER_RUN})`;
    }
    case 'skip': {
      const total = Math.min(
        RUN_ACTIONS_CONFIG.MAX_SKIPS_PER_RUN,
        RUN_ACTIONS_CONFIG.BASE_SKIPS_PER_RUN + Math.round(totalBonus),
      );
      return `${cfg.effectLabel}/nv (Atual: ${total}/${RUN_ACTIONS_CONFIG.MAX_SKIPS_PER_RUN})`;
    }
    case 'banish': {
      const total = Math.min(
        RUN_ACTIONS_CONFIG.MAX_BANISHES_PER_RUN,
        RUN_ACTIONS_CONFIG.BASE_BANISHES_PER_RUN + Math.round(totalBonus),
      );
      return `${cfg.effectLabel}/nv (Atual: ${total}/${RUN_ACTIONS_CONFIG.MAX_BANISHES_PER_RUN})`;
    }
    default:
      return `${cfg.effectLabel}/nv (Atual: +${Math.round(totalBonus * 100)}%)`;
  }
}
