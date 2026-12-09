import { Elements } from "../data/elements.js";
import { normalizeActionScope } from "./CombatAction.js";
import { PlayerInventory } from "../systems/PlayerInventory.js";

export const WeaponType = {
    MELEE_SWORD: "Greatsword",   // Ace and Echo Blade (Cone AOE)
    RANGED_GUN: "FIREARM",       // BlazE and Echo Range. Must equal "FIREARM": GameDirector routes on it
    WHIP: "Whip",                // Rose and Echo Flow (Cone AOE)
    GAUNTLET: "Gauntlet",        // Strike and Echo Speed
    HAMMER: "Hammer",            // Echo's base weapon
    DRAGON_CLAW: "Dragon Claws"  // Star's Dragon Form 
};

function toFiniteNonNegative(value, fallback) {
    if (typeof value === "boolean" || value === null || value === undefined) {
        return fallback;
    }
    if (typeof value === "string" && value.trim() === "") {
        return fallback;
    }
    const num = Number(value);
    if (!Number.isFinite(num) || num < 0) {
        return fallback;
    }
    return num;
}

export class CharacterWeapon {
    constructor(name, type, basePower, range, scope, minigameType) {
        this.name = name;
        this.type = type;
        this.basePower = basePower;
        this.range = range;               // tiles
        this.scope = normalizeActionScope(scope); // Canonical scope names, case-insensitive.
        this.minigameType = minigameType; // SLIDER, RNG, TIMING or SPAM
    }
}

export const CHARACTER_WEAPONS = {
    // --- ECHO'S WEAPONS ---
    ECHO_HAMMER: new CharacterWeapon("Shock Hammer", WeaponType.HAMMER, 50, 1, "SINGLE", null),
    ECHO_BLADE: new CharacterWeapon("Echo Blade", WeaponType.MELEE_SWORD, 55, 2, "AOE_CONE", "SLIDER"), // Ace base (65) - 10
    ECHO_FLOW: new CharacterWeapon("Echo Flow", WeaponType.WHIP, 40, 3, "AOE_CONE", "TIMING"),           // Rose base (45) - 5
    ECHO_SPEED: new CharacterWeapon("Echo Speed", WeaponType.GAUNTLET, 35, 1, "SINGLE", "SPAM"),         // Strike base (40) - 5

    // --- ACE, ROSE, STRIKE, BLAZE ---
    ACE: new CharacterWeapon("Titan Greatsword", WeaponType.MELEE_SWORD, 65, 2, "AOE_CONE", "SLIDER"),
    ROSE: new CharacterWeapon("Plasma Whip", WeaponType.WHIP, 45, 3, "AOE_CONE", "TIMING"),
    STRIKE: new CharacterWeapon("Pulse Gauntlets", WeaponType.GAUNTLET, 40, 1, "SINGLE", "SPAM"),

    // --- STAR'S FORM WEAPONS ---
    STAR_DRAGON_CLAW: new CharacterWeapon("Dragon Claws", WeaponType.DRAGON_CLAW, 55, 1, "SINGLE", "TIMING"), // Dragon Form
    STAR_UNI_LANCE: new CharacterWeapon("Uni-Lance", WeaponType.MELEE_SWORD, 50, 2, "SINGLE", null),          // Unicorn Form
    STAR_FEATHER_SWORD: new CharacterWeapon("Feather Sword", WeaponType.MELEE_SWORD, 45, 1, "SINGLE", null),  // Pixie/Feather Form alternative
    STAR_ROYAL_SCEPTER: new CharacterWeapon("Royal Scepter", WeaponType.MELEE_SWORD, 30, 1, "SINGLE", null)   // Princess Form
};

export const FirearmSpec = {
    PISTOL: {
        name: "Pistol", type: WeaponType.RANGED_GUN, scope: "Single", minigameType: "RNG", element: "Physical", 
        basePower: 18, range: 8, accuracy: 90, magSize: 8, infiniteReserve: true
    }, 
    SHOTGUN: {
        name: "Shotgun", type: WeaponType.RANGED_GUN, scope: "CONE_ADJACENT", minigameType: "RNG", element: "Physical",
        basePower: 22, range: 5, accuracy: 85, magSize: 6, defaultReserve: 12, secondaryMult: 0.6
    },
    RIFLE: {
        name: "Rifle", type: WeaponType.RANGED_GUN, scope: "ALL_RANDOM", minigameType: "RNG", element: "Physical",
        basePower: 14, range: 99, accuracy: 70, magSize: 30, defaultReserve: 60
    },
    // Echo Range: 10 damage, 6 magSize, infinite ammo, firearm reload logic when mag == 0
    ECHO_RANGE: {
        name: "Echo Range", type: WeaponType.RANGED_GUN, scope: "Single", minigameType: "RNG", element: "Physical",
        basePower: 10, range: 8, accuracy: 85, magSize: 6, infiniteReserve: true
    },
    // Star Pixie: Like BlazE's pistol but 5 damage, mag of 10
    STAR_PIXIE: {
        name: "Pixie Blaster", type: WeaponType.RANGED_GUN, scope: "Single", minigameType: "RNG", element: "Physical",
        basePower: 5, range: 8, accuracy: 90, magSize: 10, infiniteReserve: true
    }
};

export function createFirearm(key, reserve) {
    const spec = FirearmSpec[key];
    if (!spec) return null;

    const fallbackReserve = toFiniteNonNegative(spec.defaultReserve, 0);
    const initialReserve = reserve === undefined
        ? fallbackReserve
        : toFiniteNonNegative(reserve, fallbackReserve);

    return {
        ...spec,
        key,
        mag: spec.magSize,
        reserve: spec.infiniteReserve ? Infinity : initialReserve
    };
}

export function addReserve(firearm, amount) {
    if (!firearm || typeof firearm !== "object") {
        return firearm;
    }
    if (firearm.infiniteReserve || firearm.reserve === Infinity) {
        firearm.reserve = Infinity;
        return firearm;
    }

    const safeAmount = toFiniteNonNegative(amount, 0);
    const currentReserve = toFiniteNonNegative(firearm.reserve, 0);

    firearm.reserve = currentReserve + safeAmount;
    return firearm;
}

export function reloadFirearm(firearm) {
    if (!firearm || typeof firearm !== "object") return { success: false, reason: "no_weapon" };
    const capacity = Math.max(0, Number(firearm.magSize) || 0);
    const current = Math.max(0, Number(firearm.mag) || 0);
    const needed = Math.max(0, capacity - current);
    if (needed === 0) return { success: false, reason: "full", roundsLoaded: 0 };
    if (firearm.infiniteReserve || firearm.reserve === Infinity) {
        firearm.mag = capacity;
        return { success: true, roundsLoaded: needed, magRemaining: capacity };
    }
    const reserve = Math.max(0, Number(firearm.reserve) || 0);
    if (reserve === 0) return { success: false, reason: "no_reserve", roundsLoaded: 0 };
    const loaded = Math.min(needed, reserve);
    firearm.mag = current + loaded;
    firearm.reserve = reserve - loaded;
    return { success: true, roundsLoaded: loaded, magRemaining: firearm.mag, reserveRemaining: firearm.reserve };
}

function bindPersistentAmmo(firearm, inventory) {
    if (!firearm || !inventory) return firearm;
    const key = firearm.key;
    if (key !== "RIFLE" && key !== "SHOTGUN") return firearm;
    inventory.ammo ??= {};
    inventory.magazines ??= {};
    inventory.ammo[key] = Math.max(0, Number(inventory.ammo[key] ?? firearm.reserve) || 0);
    inventory.magazines[key] = Math.max(0, Number(inventory.magazines[key] ?? firearm.mag) || 0);
    Object.defineProperty(firearm, "reserve", {
        enumerable: true, configurable: true,
        get: () => Number(inventory.ammo[key]) || 0,
        set: value => {
            const reserve = Math.max(0, Math.floor(Number(value) || 0));
            if (typeof inventory.setReserve === "function") inventory.setReserve(key, reserve);
            else { inventory.ammo[key] = reserve; inventory.save?.(); }
        }
    });
    Object.defineProperty(firearm, "mag", {
        enumerable: true, configurable: true,
        get: () => Number(inventory.magazines[key]) || 0,
        set: value => {
            const mag = Math.max(0, Math.floor(Number(value) || 0));
            if (typeof inventory.setMagazine === "function") inventory.setMagazine(key, mag);
            else { inventory.magazines[key] = mag; inventory.save?.(); }
        }
    });
    return firearm;
}

export const createBlazeArsenal = (
    rifleReserve = PlayerInventory.ammo.RIFLE,
    shotgunReserve = PlayerInventory.ammo.SHOTGUN,
    inventory = PlayerInventory
) => {
    if (Number.isFinite(Number(rifleReserve))) inventory.ammo.RIFLE = Math.max(0, Number(rifleReserve));
    if (Number.isFinite(Number(shotgunReserve))) inventory.ammo.SHOTGUN = Math.max(0, Number(shotgunReserve));
    return {
        PISTOL: createFirearm("PISTOL"),
        RIFLE: bindPersistentAmmo(createFirearm("RIFLE", inventory.ammo.RIFLE), inventory),
        SHOTGUN: bindPersistentAmmo(createFirearm("SHOTGUN", inventory.ammo.SHOTGUN), inventory)
    };
};
