/**
 * Shared Minigame Manager
 * Every minigame resolves to a multiplier that multiplies the final damage:
 * - 0.0  = Miss / Failure
 * - 0.6  = Partial Hit / Grazed
 * - 1.0  = Full Standard Hit
 * - 1.2+ = Critical / Perfect Hit
 */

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

function clamp01to100(value, fallback = 0) {
    const num = toFiniteNumber(value, fallback);
    return Math.min(100, Math.max(0, num));
}

function normalizeWindow(startVal, endVal, defaultStart, defaultEnd) {
    const a = clamp01to100(startVal, defaultStart);
    const b = clamp01to100(endVal, defaultEnd);
    return a <= b ? [a, b] : [b, a];
}

export class MiniGameSystem {
    static _sliderRunner = null;

    static registerSliderRunner(runnerFn) {
        this._sliderRunner = typeof runnerFn === "function" ? runnerFn : null;
    }

    static resolveSliderStop(pos, targetMin = 35, targetMax = 65, perfectMin = 45, perfectMax = 55) {
        const safePos = clamp01to100(pos, 50);
        const [pStart, pEnd] = normalizeWindow(perfectMin, perfectMax, 45, 55);
        const [tStart, tEnd] = normalizeWindow(targetMin, targetMax, 35, 65);

        if (safePos >= pStart && safePos <= pEnd) {
            return { multiplier: 1.2, text: "Perfect!" };
        }
        if (safePos >= tStart && safePos <= tEnd) {
            return { multiplier: 1.0, text: "Hit!" };
        }
        return { multiplier: 0.6, text: "Graze!" };
    }

    static runSliderMiniGame(containerElement, onComplete, zones = {}) {
        const done = typeof onComplete === "function" ? onComplete : () => {};
        if (typeof this._sliderRunner === "function") {
            return this._sliderRunner(containerElement, done, zones, this.resolveSliderStop.bind(this));
        }
        const fallbackResult = this.resolveSliderStop(
            50,
            zones?.targetMin ?? 35,
            zones?.targetMax ?? 65,
            zones?.perfectMin ?? 45,
            zones?.perfectMax ?? 55
        );
        done(fallbackResult.multiplier, fallbackResult);
        return fallbackResult;
    }

    // Fallout Style RNG with scrap/cover affecting accuracy
    static runRNGHitCheck(baseAccuracy = 85, isBehindCover = false) {
        const rawAcc = clamp01to100(baseAccuracy, 85);
        const coverPenalty = isBehindCover ? 10 : 0;
        const chance = Math.min(100, Math.max(0, rawAcc - coverPenalty));

        const roll = Math.random() * 100;
        if (roll < chance) {
            return { multiplier: 1.0, text: "Hit!" };
        }
        return { multiplier: 0.0, text: "Miss!" };
    }

    // Rose's Undertale/Deltarune timing bar resolution
    static resolveTimingBar(pos, tStart, tEnd, pStart, pEnd) {
        const safePos = clamp01to100(pos, 0);
        const [perfMin, perfMax] = normalizeWindow(pStart, pEnd, 45, 55);
        const [targMin, targMax] = normalizeWindow(tStart, tEnd, 25, 75);

        if (safePos >= perfMin && safePos <= perfMax) {
            return { multiplier: 1.2, text: "Perfect!" };
        }
        if (safePos >= targMin && safePos <= targMax) {
            return { multiplier: 1.0, text: "Hit" };
        }
        return { multiplier: 0.6, text: "Graze!" };
    }

    // Strike's speed punch (spam click)
    static runSpamClick(clickCount, targetClickNeeded) {
        const clicks = Math.max(0, toFiniteNumber(clickCount, 0));
        const target = toFiniteNumber(targetClickNeeded, 0);

        if (!Number.isFinite(target) || target <= 0) {
            return { multiplier: 0.0, text: "Missed!" };
        }

        const ratio = clicks / target;
        if (ratio >= 1.0) return { multiplier: 1.0, text: "" };
        if (ratio >= 0.7) return { multiplier: 0.7, text: "" };
        if (ratio >= 0.4) return { multiplier: 0.4, text: "" };
        return { multiplier: 0.0, text: "Missed!" };
    }
}