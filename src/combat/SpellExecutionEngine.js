import { CombatAction } from "./CombatAction.js";
import { CombatMath } from "./CombatMath.js";
import { evaluateAimState } from "./tactics.js";
import { isAlive } from "../data/UnitState.js";

function normalizeMultiplier(minigameResult) {
    if (!minigameResult || typeof minigameResult !== "object") {
        return { multiplier: 1.0, text: "Hit!" };
    }
    const raw = Number(minigameResult.multiplier);
    const multiplier = Number.isFinite(raw) && raw > 0 ? raw : 0;
    const text = typeof minigameResult.text === "string" && minigameResult.text.trim()
        ? minigameResult.text
        : (multiplier > 0 ? "Hit!" : "Miss!");

    return {
        ...minigameResult,
        multiplier,
        text,
    };
}

/**
 * Executes a magic spell against a single target or an AOE target pool.
 *
 * @param {Object} attacker       Caster unit (`MaskedRider` or `Virus`)
 * @param {Object|null} primaryTarget Single target (ignored for AOE)
 * @param {Object} spell          `MagicSpell` definition
 * @param {Object|null} manaPool  Caster side's `SharedManaPool`
 * @param {Array<Object>} targetPool Candidate AOE targets
 * @param {Object|null} minigameResult Optional pre-resolved outcome; defaults to full hit
 * @param {Array<Array<Object>>|null} grid Optional battle grid for single-target range and sight check
 */
export function executeSpellCast(
    attacker,
    primaryTarget,
    spell,
    manaPool,
    targetPool = [],
    minigameResult = null,
    grid = null
) {
    if (!spell || typeof spell !== "object") {
        return {
            success: false,
            reason: "no_spell",
            action: null,
        };
    }

    const action = new CombatAction(
        spell.name,
        "Magic",
        spell.element,
        spell.basePower,
        spell.scope,
        spell.range,
        spell.magicCost
    );

    if (!isAlive(attacker)) {
        return {
            success: false,
            reason: "caster_defeated",
            action,
        };
    }

    const hasCanAfford = Boolean(manaPool && typeof manaPool.canAfford === "function");
    if (hasCanAfford && !manaPool.canAfford(action.magicCost)) {
        return {
            success: false,
            reason: "Not enough shared mana.",
            action,
        };
    }

    const isAoe = typeof action.isAreaOfEffect === "function"
        ? action.isAreaOfEffect()
        : action.scope === "AOE" || action.scope === "AOE_CONE";

    let validTargets = [];
    if (isAoe) {
        const candidates = Array.isArray(targetPool) ? targetPool : [];
        validTargets = candidates.filter((unit) => isAlive(unit));
        if (validTargets.length === 0) {
            return {
                success: false,
                reason: "no_targets",
                action,
            };
        }
    } else {
        if (!isAlive(primaryTarget)) {
            return {
                success: false,
                reason: "no_target",
                action,
            };
        }
        if (grid && evaluateAimState(attacker, primaryTarget, action.range, grid) === "red") {
            return {
                success: false,
                reason: "no_sight",
                action,
            };
        }
        validTargets = [primaryTarget];
    }

    const resolvedMinigame = normalizeMultiplier(minigameResult);

    // Spend mana once target and line-of-sight checks pass, even if the minigame misses.
    if (manaPool && typeof manaPool.spend === "function") {
        manaPool.spend(action.magicCost);
    }

    const hitResults = {
        enemiesDamaged: 0,
        totalDamageDealt: 0,
    };

    if (resolvedMinigame.multiplier > 0) {
        for (const target of validTargets) {
            if (!isAlive(target)) continue;

            const raw = CombatMath.calculateMagicDamage(attacker, target, action.power);
            const fx = CombatMath.elementMultiplier(target, action.element);
            const scaledDamage = Math.max(0, Math.floor(raw * fx * resolvedMinigame.multiplier));
            const appliedDamage = CombatMath.applyDamage(target, scaledDamage);

            hitResults.enemiesDamaged++;
            hitResults.totalDamageDealt += appliedDamage;
        }
    }

    return {
        success: true,
        hit: resolvedMinigame.multiplier > 0,
        action,
        minigameResult: resolvedMinigame,
        hitResults,
    };
}
