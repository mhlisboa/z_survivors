import { TEXTURE_KEYS } from '../core/Constants';
import type { WeaponConfig, WeaponId } from '../core/Types';

/**
 * Catálogo Data-Driven de armas e habilidades automáticas (Fases 3 a 5).
 */
export const DEFAULT_WEAPON: WeaponConfig = {
  id: 'weapon_arcane_wand',
  name: 'Pistola',
  description: 'Arma inicial automática. Dispara projéteis balísticos no inimigo mais próximo.',
  baseDamage: 20,
  baseCooldownSec: 0.78,
  projectileSpeed: 360,
  projectileRadius: 6,
  projectileLifetimeSec: 1.6,
  maxRange: 576,
  baseProjectileCount: 1,
  spreadAngleRad: 0.18,
  targetRange: 310,
  knockbackForce: 110,
  textureKey: TEXTURE_KEYS.PROJECTILE_ARCANE_BOLT,
} as const;

export const ORBITAL_BLADES_WEAPON: WeaponConfig = {
  id: 'weapon_orbital_blades',
  name: 'Nunchakus',
  description:
    'Correntes de nunchaku que giram periodicamente ao redor do sobrevivente, golpeando e empurrando inimigos próximos.',
  baseDamage: 10,
  baseCooldownSec: 0.22,
  projectileSpeed: 0,
  projectileRadius: 10,
  projectileLifetimeSec: 0,
  baseProjectileCount: 1,
  spreadAngleRad: 0,
  targetRange: 54,
  knockbackForce: 85,
  textureKey: TEXTURE_KEYS.ORBITAL_BLADE,
} as const;

export const ASTRAL_NOVA_WEAPON: WeaponConfig = {
  id: 'weapon_astral_nova',
  name: 'Pulso Eletromagnético',
  description:
    'Emite pulsos eletromagnéticos ao redor do sobrevivente que causam dano em área e empurram a horda.',
  baseDamage: 18,
  baseCooldownSec: 3.8,
  projectileSpeed: 0,
  projectileRadius: 96,
  projectileLifetimeSec: 0.28,
  baseProjectileCount: 1,
  spreadAngleRad: 0,
  targetRange: 96,
  knockbackForce: 165,
  textureKey: TEXTURE_KEYS.PROJECTILE_ARCANE_BOLT,
} as const;

export const FRAG_GRENADE_WEAPON: WeaponConfig = {
  id: 'weapon_frag_grenade',
  name: 'Granada Frag (Área)',
  description:
    'Arremessa uma granada na maior concentração de inimigos próximos, causando alto dano e empurrão em área.',
  baseDamage: 52,
  baseCooldownSec: 5.2,
  projectileSpeed: 310,
  projectileRadius: 90,
  projectileLifetimeSec: 0.85,
  baseProjectileCount: 1,
  spreadAngleRad: 0,
  targetRange: 265,
  knockbackForce: 210,
  textureKey: TEXTURE_KEYS.GRENADE_RING_PIXEL,
} as const;

export const COMBAT_DRONE_WEAPON: WeaponConfig = {
  id: 'weapon_combat_drone',
  name: 'Drone de Combate',
  description:
    'Drone tático que sobrevoa o sobrevivente periodicamente, metralhando o inimigo mais próximo em alta cadência.',
  baseDamage: 5,
  baseCooldownSec: 0.16,
  projectileSpeed: 420,
  projectileRadius: 4,
  projectileLifetimeSec: 0.95,
  maxRange: 400,
  baseProjectileCount: 1,
  spreadAngleRad: 0.10,
  targetRange: 280,
  knockbackForce: 25,
  textureKey: TEXTURE_KEYS.PROJECTILE_DRONE_DART,
} as const;

export const WEAPONS_CATALOG: Readonly<Record<WeaponId, WeaponConfig>> = {
  weapon_arcane_wand: DEFAULT_WEAPON,
  weapon_orbital_blades: ORBITAL_BLADES_WEAPON,
  weapon_astral_nova: ASTRAL_NOVA_WEAPON,
  weapon_frag_grenade: FRAG_GRENADE_WEAPON,
  weapon_combat_drone: COMBAT_DRONE_WEAPON,
} as const;
