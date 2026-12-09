import { Elements } from "./elements.js";
import { Spells, StarSpells, EchoSpells } from "../combat/MagicSpells.js";

function pickSpell(list, fallback) {
    if (Array.isArray(list) && list.length > 0 && list[0]) {
        return list[0];
    }
    return fallback;
}

const DEFAULT_SPELL = {
    name: "Pulse",
    type: "Magic",
    element: Elements.PHYSICAL?.name ?? "Physical",
    basePower: 25,
    scope: "SINGLE",
    range: 3,
    magicCost: 10
};

const ROM = pickSpell(Spells?.BLAZE?.SINGLE, DEFAULT_SPELL);
const NAROM = pickSpell(Spells?.BLAZE?.AOE, ROM);
const LUA = pickSpell(Spells?.ROSE?.SINGLE, DEFAULT_SPELL);
const NALUA = pickSpell(Spells?.ROSE?.AOE, LUA);
const ZO = pickSpell(Spells?.STRIKE?.SINGLE, DEFAULT_SPELL);
const NAZO = pickSpell(Spells?.STRIKE?.AOE, ZO);

const ECHO_DA = pickSpell(EchoSpells?.ECHO_ICE?.SINGLE, DEFAULT_SPELL);
const ECHO_NADA = pickSpell(EchoSpells?.ECHO_ICE?.AOE, ECHO_DA);
const UNICORN_SANG = pickSpell(StarSpells?.UNICORN?.SINGLE, DEFAULT_SPELL);
const PEACOCK_TOI = pickSpell(StarSpells?.PEACOCK?.SINGLE, DEFAULT_SPELL);
const PEACOCK_NATOI = pickSpell(StarSpells?.PEACOCK?.AOE, PEACOCK_TOI);

export const CANONICAL_FOE_ARCHETYPES = {
    VIRION: "Virions",
    CYTOPATH: "Cytopaths",
    AIRBORNE: "Airbornes"
};

export const CANONICAL_FOE_TIERS = {
    RED: "Red",
    BLUE: "Blue",
    BLACK: "Black",
    SILVER: "Silver"
};

const ARCHETYPE_ALIASES = {
    virion: CANONICAL_FOE_ARCHETYPES.VIRION,
    virions: CANONICAL_FOE_ARCHETYPES.VIRION,
    cytopath: CANONICAL_FOE_ARCHETYPES.CYTOPATH,
    cytopaths: CANONICAL_FOE_ARCHETYPES.CYTOPATH,
    airborne: CANONICAL_FOE_ARCHETYPES.AIRBORNE,
    airbornes: CANONICAL_FOE_ARCHETYPES.AIRBORNE
};

const TIER_ALIASES = {
    red: CANONICAL_FOE_TIERS.RED,
    blue: CANONICAL_FOE_TIERS.BLUE,
    black: CANONICAL_FOE_TIERS.BLACK,
    silver: CANONICAL_FOE_TIERS.SILVER
};

export function normalizeFoeArchetype(archetype) {
    if (typeof archetype !== "string" || !archetype.trim()) {
        return CANONICAL_FOE_ARCHETYPES.VIRION;
    }
    const key = archetype.trim().toLowerCase();
    return ARCHETYPE_ALIASES[key] ?? CANONICAL_FOE_ARCHETYPES.VIRION;
}

export function normalizeFoeTier(tier) {
    if (typeof tier !== "string" || !tier.trim()) {
        return CANONICAL_FOE_TIERS.RED;
    }
    const key = tier.trim().toLowerCase();
    return TIER_ALIASES[key] ?? CANONICAL_FOE_TIERS.RED;
}

/**
 * Foe Basic Attacks (Unlimited physical strikes keyed by canonical archetype).
 */
export const FoeBasicAttacks = {
    [CANONICAL_FOE_ARCHETYPES.VIRION]: {
        name: "Claw",
        type: "Physical",
        element: Elements.PHYSICAL?.name ?? "Physical",
        basePower: 20,
        scope: "SINGLE",
        range: 1,
        accuracy: 90,
        magicCost: 0
    },
    [CANONICAL_FOE_ARCHETYPES.CYTOPATH]: {
        name: "Slam",
        type: "Physical",
        element: Elements.PHYSICAL?.name ?? "Physical",
        basePower: 30,
        scope: "SINGLE",
        range: 1,
        accuracy: 90,
        magicCost: 0
    },
    [CANONICAL_FOE_ARCHETYPES.AIRBORNE]: {
        name: "Spit",
        type: "Physical",
        element: Elements.PHYSICAL?.name ?? "Physical",
        basePower: 18,
        scope: "SINGLE",
        range: 6,
        accuracy: 90,
        magicCost: 0
    }
};

/**
 * Tiered Foe Spells reusing shared spell definitions from the main registries.
 * Mapped by Foe Archetype ("Virions", "Airbornes", "Cytopaths") and Threat Tier.
 */
export const FoeTieredAbilities = {
    [CANONICAL_FOE_ARCHETYPES.VIRION]: {
        Red: [ROM],
        Blue: [ECHO_DA, ECHO_NADA],
        Black: [PEACOCK_NATOI, ZO],
        Silver: [NALUA, PEACOCK_TOI]
    },
    [CANONICAL_FOE_ARCHETYPES.AIRBORNE]: {
        Red: [ROM],
        Blue: [ROM, NAROM],
        Black: [ZO, NAZO],
        Silver: [NAROM, UNICORN_SANG]
    },
    [CANONICAL_FOE_ARCHETYPES.CYTOPATH]: {
        Red: [LUA],
        Blue: [ECHO_DA, ECHO_NADA],
        Black: [PEACOCK_TOI, NAZO],
        Silver: [NALUA, ECHO_DA]
    }
};

/**
 * Retrieves all available actions (basic physical strike + unlocked tiered elemental spells)
 * for a foe instance based on its archetype and rarity tier.
 *
 * @param {string} archetype
 * @param {string} tier
 * @returns {Array<Object>}
 */
export function getFoeActions(archetype, tier = CANONICAL_FOE_TIERS.RED) {
    const resolvedArchetype = normalizeFoeArchetype(archetype);
    const resolvedTier = normalizeFoeTier(tier);

    const basicAttack = FoeBasicAttacks[resolvedArchetype] ?? FoeBasicAttacks[CANONICAL_FOE_ARCHETYPES.VIRION];
    const tierSpells = FoeTieredAbilities[resolvedArchetype]?.[resolvedTier] ?? [];

    return [basicAttack, ...tierSpells].filter(Boolean);
}