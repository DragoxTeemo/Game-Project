import { CHARACTER_WEAPONS, createFirearm, createBlazeArsenal } from "./weapons.js";
import * as MagicSpellsModule from "./MagicSpells.js";
import { PlayerInventory } from "../systems/PlayerInventory.js";

const { Spells = {}, StarSpells = null, EchoSpells = null } = MagicSpellsModule;

function compactList(items) {
    if (!Array.isArray(items)) return [];
    return items.filter((item) => item !== null && item !== undefined);
}

function flattenSpellCollection(collection) {
    if (!collection) return [];
    if (Array.isArray(collection)) {
        return compactList(collection.flat(Infinity));
    }
    if (typeof collection === "object") {
        return compactList(Object.values(collection).flatMap(flattenSpellCollection));
    }
    return [];
}

function resolveCharacterSpells(characterKey, explicitBuckets = []) {
    for (const bucket of explicitBuckets) {
        const flat = flattenSpellCollection(bucket);
        if (flat.length > 0) return flat;
    }

    const candidates = [
        Spells?.[characterKey],
        Spells?.[characterKey.toLowerCase()],
        Spells?.[characterKey[0] + characterKey.slice(1).toLowerCase()]
    ];

    for (const candidate of candidates) {
        const flat = flattenSpellCollection(candidate);
        if (flat.length > 0) return flat;
    }

    return [];
}

export const blazeArsenal = createBlazeArsenal(
    PlayerInventory.ammo.RIFLE,
    PlayerInventory.ammo.SHOTGUN,
    PlayerInventory
);

export function buildLoadout(arsenal = blazeArsenal) {
    const safeArsenal = arsenal && typeof arsenal === "object" ? arsenal : blazeArsenal;

    const echoLoadout = {
        weapons: compactList([
            CHARACTER_WEAPONS.ECHO_HAMMER,
            CHARACTER_WEAPONS.ECHO_BLADE,
            CHARACTER_WEAPONS.ECHO_FLOW,
            CHARACTER_WEAPONS.ECHO_SPEED,
            createFirearm("ECHO_RANGE") // Echo Range Form weapon
        ]),
        spells: resolveCharacterSpells("ECHO", [EchoSpells, Spells.ECHO])
    };

    const aceLoadout = {
        weapons: compactList([CHARACTER_WEAPONS.ACE]),
        spells: resolveCharacterSpells("ACE", [Spells.ACE])
    };

    const blazeLoadout = {
        weapons: compactList([
            safeArsenal.PISTOL ?? createFirearm("PISTOL"),
            safeArsenal.SHOTGUN ?? createFirearm("SHOTGUN"),
            safeArsenal.RIFLE ?? createFirearm("RIFLE")
        ]),
        spells: resolveCharacterSpells("BLAZE", [Spells.BLAZE])
    };

    const roseLoadout = {
        weapons: compactList([CHARACTER_WEAPONS.ROSE]),
        spells: resolveCharacterSpells("ROSE", [Spells.ROSE])
    };

    const strikeLoadout = {
        weapons: compactList([CHARACTER_WEAPONS.STRIKE]),
        spells: resolveCharacterSpells("STRIKE", [Spells.STRIKE])
    };

    const starLoadout = {
        weapons: compactList([
            CHARACTER_WEAPONS.STAR_DRAGON_CLAW,
            CHARACTER_WEAPONS.STAR_UNI_LANCE,
            CHARACTER_WEAPONS.STAR_FEATHER_SWORD,
            CHARACTER_WEAPONS.STAR_ROYAL_SCEPTER,
            createFirearm("STAR_PIXIE") // Star Pixie Form weapon (Star Phoenix uses spells only)
        ]),
        spells: resolveCharacterSpells("STAR", [StarSpells, Spells.STAR])
    };

    return {
        ECHO: echoLoadout,
        ACE: aceLoadout,
        Ace: aceLoadout,
        BLAZE: blazeLoadout,
        ROSE: roseLoadout,
        STRIKE: strikeLoadout,
        STAR: starLoadout
    };
}
