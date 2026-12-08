function normalizeManaAmount(value, fallback = 0) {
    if (typeof value === "boolean" || value === null || value === undefined) {
        return fallback;
    }
    if (typeof value === "string" && value.trim() === "") {
        return fallback;
    }
    const num = Number(value);
    return Number.isFinite(num) ? num : fallback;
}

function clampMana(value, cap) {
    const safeCap = Math.max(0, normalizeManaAmount(cap, 100));
    const safeVal = normalizeManaAmount(value, 0);
    return Math.min(safeCap, Math.max(0, safeVal));
}

/**
 * Heroes and villains each have one shared pool.
 * Each round increases current mana up to `cap`:
 * - Round 1 = 20
 * - Round 2 = 40
 * - ...
 * - Round 5 = 100
 * - Round n = 100
 */
export class SharedManaPool {
    constructor(incrementPerRound = 20, cap = 100) {
        this.cap = Math.max(0, normalizeManaAmount(cap, 100));
        this.incrementPerRound = Math.max(0, normalizeManaAmount(incrementPerRound, 20));
        this.current = 0;
    }

    advanceRound() {
        const prev = clampMana(this.current, this.cap);
        this.current = clampMana(prev + this.incrementPerRound, this.cap);
        return this.current;
    }

    canAfford(amount) {
        const cost = normalizeManaAmount(amount, NaN);
        if (!Number.isFinite(cost) || cost < 0) {
            return false;
        }
        return clampMana(this.current, this.cap) >= cost;
    }

    spend(amount) {
        const cost = normalizeManaAmount(amount, NaN);
        if (!Number.isFinite(cost) || cost < 0) {
            return false;
        }
        const currentSafe = clampMana(this.current, this.cap);
        if (currentSafe < cost) {
            return false;
        }
        this.current = clampMana(currentSafe - cost, this.cap);
        return true;
    }

    addMana(amount) {
        const gain = normalizeManaAmount(amount, NaN);
        if (!Number.isFinite(gain) || gain <= 0) {
            return this.current;
        }
        const currentSafe = clampMana(this.current, this.cap);
        this.current = clampMana(currentSafe + gain, this.cap);
        return this.current;
    }

    reset() {
        this.current = 0;
    }
}