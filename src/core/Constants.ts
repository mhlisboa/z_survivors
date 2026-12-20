/**
 * Constantes globais de configuração, resolução lógica, perspectiva 3/4 e camadas de profundidade.
 */

export const GAME_RESOLUTION = {
  WIDTH: 1280,
  HEIGHT: 720,
} as const;

/**
 * Família tipográfica que simula estética retrô/arcade porém com alta legibilidade em monitores HD/FullHD.
 */
export const UI_FONT_FAMILY = '"Chakra Petch", "Consolas", "Lucida Console", "Courier New", monospace';
export const RETRO_DISPLAY_FONT_FAMILY =
  '"Silkscreen", "Chakra Petch", "Impact", "Consolas", monospace';

export const ARENA_DEFAULT = {
  WIDTH: 1920,
  HEIGHT: 1600,
  WALL_THICKNESS: 32,
  TILE_SIZE: 32,
} as const;

/**
 * Proporção elíptica no eixo Y para representar círculos projetados no chão em câmera 3/4 (~60 graus).
 */
export const PERSPECTIVE = {
  GROUND_Y_RATIO: 0.75,
} as const;

/**
 * Configurações da grade espacial (SpatialHashGrid), Object Pooling, Combate e Progressão.
 */
export const SIMULATION_CONFIG = {
  SPATIAL_CELL_SIZE: 48,
  ENEMY_POOL_INITIAL_CAPACITY: 450,
  ENEMY_POOL_MAX_ACTIVE: 420,
  PROJECTILE_POOL_INITIAL_CAPACITY: 140,
  PROJECTILE_POOL_MAX_ACTIVE: 220,
  ORBITAL_BLADES_POOL_CAPACITY: 16,
  GRENADE_POOL_CAPACITY: 8,
  XPGEM_POOL_INITIAL_CAPACITY: 300,
  XPGEM_POOL_MAX_ACTIVE: 280,
  REWARD_POUCH_POOL_CAPACITY: 24,
  DAMAGE_TEXT_POOL_CAPACITY: 90,
  SPAWN_VIEWPORT_MARGIN: 60,
  SEPARATION_STRENGTH: 95,
  PLAYER_CONTACT_INVULN_SEC: 0.45,
  ENEMY_HIT_FLASH_SEC: 0.09,
  PROJECTILE_Z_HEIGHT: 11,
  ORBITAL_Z_HEIGHT: 12,
  XPGEM_COLLECT_RADIUS: 12,
  REWARD_POUCH_COLLECT_RADIUS: 8,
  XPGEM_MAGNET_BASE_SPEED: 190,
  XPGEM_MAGNET_ACCEL: 340,
  STAGE_DURATION_SEC: 600,
  MINIBOSS_SPAWN_TIME_SEC: 300,
  FINAL_BOSS_SPAWN_TIME_SEC: 600,
  MINIBOSS_ARENA_RING_COUNT: 26,
  MINIBOSS_ARENA_RING_RADIUS_X: 215,
  BOSS_FIGHT_SPAWN_INTERVAL_MULT: 3.5,
} as const;


/**
 * Limites base e máximos de capacidade de inventário por categoria.
 */
export const INVENTORY_CONFIG = {
  BASE_WEAPON_SLOTS: 3,
  BASE_PASSIVE_SLOTS: 3,
  MAX_WEAPON_SLOTS: 5,
  MAX_PASSIVE_SLOTS: 5,
} as const;

/**
 * Cargas base e máximas de ações de escolha de Level Up por partida (Reroll, Skip e Banish).
 * Os níveis comprados na Loja de DNA adicionam +1 carga por nível sobre a base.
 */
export const RUN_ACTIONS_CONFIG = {
  BASE_REROLLS_PER_RUN: 1,
  BASE_SKIPS_PER_RUN: 1,
  BASE_BANISHES_PER_RUN: 1,
  MAX_REROLLS_PER_RUN: 5,
  MAX_SKIPS_PER_RUN: 5,
  MAX_BANISHES_PER_RUN: 5,
  REROLLS_PER_RUN: 1,
  SKIPS_PER_RUN: 1,
  BANISHES_PER_RUN: 1,
} as const;

/**
 * Faixas de profundidade (Depth Layers) para ordenação 2.5D determinística.
 * Qualquer entidade terrestre usa: DEPTH_LAYER.WORLD_BASE + entity.y
 */
export const DEPTH_LAYER = {
  GROUND_FLOOR: 0,
  GROUND_DECOR: 10,
  ARENA_BORDER_FLOOR: 20,
  SHADOWS: 100,
  GROUND_INDICATORS: 150,
  PICKUPS: 200,
  WORLD_BASE: 1000,
  PROJECTILE_OFFSET: 14,
  PLAYER_WORLD_UI: 45000,
  DAMAGE_NUMBERS: 48000,
  OVERHEAD_VFX: 50000,
} as const;

export const SCENE_KEYS = {
  BOOT: 'BootScene',
  HUB: 'HubScene',
  GAME: 'GameScene',
  UI: 'UIScene',
} as const;

export const TEXTURE_KEYS = {
  FLOOR_TILE: 'tex_floor_tile',
  WALL_TOP_TILE: 'tex_wall_top_tile',
  SHADOW_ELLIPSE: 'tex_shadow_ellipse',
  PLAYER_IDLE: 'tex_player_idle',
  PLAYER_WALK_1: 'tex_player_walk_1',
  PLAYER_WALK_2: 'tex_player_walk_2',
  PLAYER_WALK_3: 'tex_player_walk_3',
  PLAYER_WALK_4: 'tex_player_walk_4',
  ENEMY_SWARM_1: 'tex_enemy_swarm_1',
  ENEMY_SWARM_2: 'tex_enemy_swarm_2',
  ENEMY_TANK_1: 'tex_enemy_tank_1',
  ENEMY_TANK_2: 'tex_enemy_tank_2',
  ENEMY_WRAITH_1: 'tex_enemy_wraith_1',
  ENEMY_WRAITH_2: 'tex_enemy_wraith_2',
  ENEMY_ELITE_1: 'tex_enemy_elite_1',
  ENEMY_ELITE_2: 'tex_enemy_elite_2',
  ENEMY_MINIBOSS_1: 'tex_enemy_miniboss_1',
  ENEMY_MINIBOSS_2: 'tex_enemy_miniboss_2',
  ENEMY_FINALBOSS_1: 'tex_enemy_finalboss_1',
  ENEMY_FINALBOSS_2: 'tex_enemy_finalboss_2',
  PROJECTILE_ARCANE_BOLT: 'tex_proj_arcane_bolt',
  PROJECTILE_DRONE_DART: 'tex_proj_drone_dart',
  ORBITAL_BLADE: 'tex_orbital_blade',
  NUNCHAKU_CHAIN: 'tex_nunchaku_chain',
  XP_GEM_SMALL: 'tex_xp_gem_small',
  XP_GEM_MEDIUM: 'tex_xp_gem_medium',
  XP_GEM_LARGE: 'tex_xp_gem_large',
  REWARD_POUCH: 'tex_reward_pouch',
  NOVA_RING_PIXEL: 'tex_nova_ring_pixel',
  GRENADE_RING_PIXEL: 'tex_grenade_ring_pixel',
  PROP_PILLAR: 'tex_prop_pillar',
  PROP_TREE: 'tex_prop_tree',
  GRASS_TILE: 'tex_grass_tile',
  PAVER_TILE: 'tex_paver_tile',
  BRICK_WALL_TILE: 'tex_brick_wall_tile',
  ICON_WEAPON_PISTOL: 'tex_icon_weapon_pistol',
  ICON_WEAPON_NUNCHAKU: 'tex_icon_weapon_nunchaku',
  ICON_WEAPON_EMP: 'tex_icon_weapon_emp',
  ICON_WEAPON_GRENADE: 'tex_icon_weapon_grenade',
  ICON_WEAPON_DRONE: 'tex_icon_weapon_drone',
  ICON_PASSIVE_DAMAGE: 'tex_icon_passive_damage',
  ICON_PASSIVE_ATTACK_SPEED: 'tex_icon_passive_attack_speed',
  ICON_PASSIVE_MULTISHOT: 'tex_icon_passive_multishot',
  ICON_PASSIVE_MOVE_SPEED: 'tex_icon_passive_move_speed',
  ICON_PASSIVE_VITALITY: 'tex_icon_passive_vitality',
  ICON_PASSIVE_MAGNET: 'tex_icon_passive_magnet',
  ICON_PASSIVE_DURATION: 'tex_icon_passive_duration',
  ICON_PASSIVE_AREA: 'tex_icon_passive_area',
  ICON_PASSIVE_LUCK: 'tex_icon_passive_luck',
  ICON_FALLBACK_HEAL: 'tex_icon_fallback_heal',
  ICON_FALLBACK_DNA: 'tex_icon_fallback_dna',
  ICON_PERM_REGEN: 'tex_icon_perm_regen',
  ICON_PERM_LUCK: 'tex_icon_perm_luck',
  ICON_PERM_LIFESTEAL: 'tex_icon_perm_lifesteal',
  ICON_PERM_DURATION: 'tex_icon_perm_duration',
  ICON_PERM_AREA: 'tex_icon_perm_area',
  ICON_PERM_DIFFICULTY: 'tex_icon_perm_difficulty',
  ICON_PERM_EXPERIENCE: 'tex_icon_perm_experience',
  ICON_PERM_WEAPON_SLOTS: 'tex_icon_perm_weapon_slots',
  ICON_PERM_PASSIVE_SLOTS: 'tex_icon_perm_passive_slots',
  ICON_PERM_REROLL: 'tex_icon_perm_reroll',
  ICON_PERM_SKIP: 'tex_icon_perm_skip',
  ICON_PERM_BANISH: 'tex_icon_perm_banish',
} as const;
