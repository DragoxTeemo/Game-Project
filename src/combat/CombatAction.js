export const ACTION_TYPES = Object.freeze(["Physical", "Magic"]);

export const ACTION_SCOPES = Object.freeze([
    "SINGLE",
    "SINGLE_TARGET",
    "AOE",
    "AOE_CONE",
    "CONE_ADJACENT",
    "ALL_RANDOM",
]);

// Both spellings are accepted for input; helpers should use these predicates.
export function normalizeActionScope(scope) {
    const normalized = normalizeStringEnum(scope, ACTION_SCOPES, "SINGLE");
    return normalized === "SINGLE_TARGET" ? "SINGLE" : normalized;
}

export function isSingleTargetScope(scope) {
    return normalizeActionScope(scope) === "SINGLE";
}

export const ACTION_ELEMENTS = Object.freeze([
    "Physical",
    "Fire",
    "Ice",
    "Lightning",
    "Wind",
    "Earth",
    "Water",
    "Light",
    "Dark",
    "Shadow",
    "None",
]);

function normalizeNonNegativeNumber(value, fallback) {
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

function normalizePower(value, fallback = 0) {
    const num = Number(value);
    if (!Number.isFinite(num)) {
        return fallback;
    }
    return Math.max(0, num);
}

function normalizeStringEnum(value, allowedList, fallback, caseInsensitive = true) {
    if (typeof value !== "string") {
        return fallback;
    }
    const trimmed = value.trim();
    if (!trimmed) {
        return fallback;
    }

    if (!caseInsensitive) {
        return allowedList.includes(trimmed) ? trimmed : fallback;
    }

    const lower = trimmed.toLowerCase();
    const matched = allowedList.find((item) => item.toLowerCase() === lower);
    return matched ?? fallback;
}

export class CombatAction {
    constructor(
        name,
        type = "Physical",
        element = "Physical",
        power = 0,
        scope = "SINGLE",
        range = 1,
        magicCost = 0
    ) {
        const cleanName = typeof name === "string" && name.trim()
            ? name.trim()
            : "Unnamed Action";

        const normalizedType = normalizeStringEnum(type, ACTION_TYPES, "Physical");
        const defaultElement = normalizedType === "Magic" ? "None" : "Physical";
        const normalizedElement = normalizeStringEnum(
            element,
            ACTION_ELEMENTS,
            defaultElement
        );
        const normalizedScope = normalizeActionScope(scope);

        // Guard against NaN/Infinity/negative values with safe defaults:
        // - range defaults to 1 (minimum 0 so melee/point-blank never goes negative)
        // - magicCost defaults to 0 (physical actions also clamp to 0)
        const safeRange = normalizeNonNegativeNumber(range, 1);
        const rawMagicCost = normalizedType === "Physical" ? 0 : magicCost;
        const safeMagicCost = normalizeNonNegativeNumber(rawMagicCost, 0);

        this.name = cleanName;
        this.type = normalizedType;
        this.element = normalizedElement;
        this.power = normalizePower(power, 0);
        this.scope = normalizedScope;
        this.range = safeRange;
        this.magicCost = safeMagicCost;
    }

    isMagic() {
        return this.type === "Magic";
    }

    isPhysical() {
        return this.type === "Physical";
    }

    isAreaOfEffect() {
        return this.scope === "AOE" || this.scope === "AOE_CONE";
    }

    toSummary() {
        return {
            name: this.name,
            type: this.type,
            element: this.element,
            power: this.power,
            scope: this.scope,
            range: this.range,
            magicCost: this.magicCost,
        };
    }
}
