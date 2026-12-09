import { Elements } from "../data/elements.js";

function toFiniteNumber(value, fallback) {
    if (typeof value === "boolean" || value === null || value === undefined) {
        return fallback;
    }
    if (typeof value === "string" && value.trim() === "") {
        return fallback;
    }
    const num = Number(value);
    return Number.isFinite(num) ? num : fallback;
}

function normalizeElementName(element) {
    if (!element) return Elements.PHYSICAL.name;
    if (typeof element === "string") {
        const name = element.trim();
        if (!name) return Elements.PHYSICAL.name;
        const knownNames = [...Object.values(Elements).map(value => value.name), "Earth", "Water", "Dark", "None"];
        return knownNames.find(value => value.toLowerCase() === name.toLowerCase()) ?? name;
    }
    if (typeof element === "object" && typeof element.name === "string") {
        return normalizeElementName(element.name);
    }
    return Elements.PHYSICAL.name;
}

export const CombatMath = {
    calculatePhysicalDamage(attacker, defender, power, variance = 0.1) {
        const safeStrength = Math.max(1, toFiniteNumber(attacker?.strength, 1));
        const safeDefense = Math.max(1, toFiniteNumber(defender?.defense, 1));
        const safePower = Math.max(0, toFiniteNumber(power, 0));
        if (safePower <= 0) return 0;
        const safeVariance = Math.max(0, toFiniteNumber(variance, 0.1));

        const ratio = safeStrength / safeDefense;
        const raw = safePower * Math.min(2.0, Math.max(0.25, ratio));
        const jitter = 1 + (Math.random() * safeVariance * 2 - safeVariance);
        return Math.max(1, Math.floor(raw * jitter));
    },

    calculateMagicDamage(attacker, defender, power, variance = 0.1) {
        const safeMagic = Math.max(1, toFiniteNumber(attacker?.magic, 1));
        const safeWard = Math.max(1, toFiniteNumber(defender?.ward, 1));
        const safePower = Math.max(0, toFiniteNumber(power, 0));
        if (safePower <= 0) return 0;
        const safeVariance = Math.max(0, toFiniteNumber(variance, 0.1));

        const ratio = safeMagic / safeWard;
        const raw = safePower * Math.min(2.0, Math.max(0.25, ratio));
        const jitter = 1 + (Math.random() * safeVariance * 2 - safeVariance);
        return Math.max(1, Math.floor(raw * jitter));
    },

    calculateDamage(attacker, defender, action) {
        const power = toFiniteNumber(action?.power ?? action?.basePower, 0);
        return action?.type === "Magic"
            ? this.calculateMagicDamage(attacker, defender, power)
            : this.calculatePhysicalDamage(attacker, defender, power);
    },

    // Weakness / resist / immunity multiplier across Virus and MaskedRider/other unit shapes.
    elementMultiplier(target, element) {
        if (!target) return 1;

        const elName = normalizeElementName(element);

        if (typeof target.evaluateElementalEffect === "function") {
            const evaluated = target.evaluateElementalEffect(elName);
            if (evaluated && typeof evaluated.multiplier === "number") {
                return Math.max(0, toFiniteNumber(evaluated.multiplier, 1));
            }
        }

        // MaskedRider / generic unit fallback: check explicit resist/immune/weak arrays if present
        if (Array.isArray(target.immunities) && target.immunities.includes(elName)) {
            return 0;
        }
        if (Array.isArray(target.resistances) && target.resistances.includes(elName)) {
            return 0.5;
        }
        if (Array.isArray(target.weaknesses) && target.weaknesses.includes(elName)) {
            return 1.5;
        }

        // MaskedRider has `elements` / `allowedElements` / `baseElement` rather than a Virus profile
        return 1;
    },

    // Single place HP is reduced: guards inputs, clamps at 0, and flags defeat.
    applyDamage(target, amount) {
        if (!target) return 0;

        const safeAmount = Math.max(0, toFiniteNumber(amount, 0));
        const maxHp = Math.max(0, toFiniteNumber(target.maxHp ?? target.maxHP, Infinity));
        const currentHp = Math.min(maxHp, Math.max(0, toFiniteNumber(target.hp, 0)));
        const nextHp = Math.min(maxHp, Math.max(0, currentHp - safeAmount));

        target.hp = nextHp;
        if (target.hp === 0) {
            target.isDefeated = true;
        }
        return safeAmount;
    }
};
