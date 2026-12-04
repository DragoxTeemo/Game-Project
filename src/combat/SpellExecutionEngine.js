import { CombatAction } from "./CombatAction.js";
import { CombatMath } from "./CombatMath.js";
import { evaluateAimState } from "./tactics.js";
import { isAlive } from "./unitState.js";

/**
 * @param attacker       caster (MaskedRider or Virus)
 * @param primaryTarget  single target (ignored for AOE)
 * @param spell          MagicSpell
 * @param manaPool       the caster side's SharedManaPool
 * @param targetPool     all valid AOE targets (heroes cast with activeEnemies, villains with party)
 * @param minigameResult optional pre-resolved outcome; defaults to a guaranteed hit
 * @param grid           when given, single-target casts need range + line of sight and fail before spending mana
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
    const action = new CombatAction(
        spell?.name,
        "Magic",
        spell?.element,
        spell?.basePower,
        spell?.scope,
        spell?.range,
        spell?.magicCost
    );

    if (manaPool && typeof manaPool.canAfford === "function" && !manaPool.canAfford(action.magicCost)) {
        return {
            success: false,
            reason: "Not enough shared mana.",
            action,
        };
    }

    const isAoe = action.isAreaOfEffect();
    if (!isAoe && grid) {
        if (!isAlive(primaryTarget)) {
            return {
                success: false,
                reason: "no_target",
                action,
            };
        }
        if (evaluateAimState(attacker, primaryTarget, action.range, grid) === "red") {
            return {
                success: false,
                reason: "no_sight",
                action,
            };
        }
    }

    const rawMultiplier = minigameResult && typeof minigameResult === "object"
        ? Number(minigameResult.multiplier)
        : 1.0;
    const multiplier = Number.isFinite(rawMultiplier) ? Math.max(0, rawMultiplier) : 0;
    const result = {
        ...(minigameResult && typeof minigameResult === "object" ? minigameResult : {}),
        multiplier,
        text: typeof minigameResult?.text === "string"
            ? minigameResult.text
            : (multiplier > 0 ? "Hit!" : "Miss!"),
    };

    // Casting costs mana even on a miss once pre-cast validation passes
    if (manaPool && typeof manaPool.spend === "function") {
        manaPool.spend(action.magicCost);
    }

    const hitResults = {
        enemiesDamaged: 0,
        totalDamageDealt: 0,
    };

    if (multiplier > 0) {
        const targets = isAoe
            ? (Array.isArray(targetPool) ? targetPool : [])
            : [primaryTarget];

        for (const target of targets) {
            if (!isAlive(target)) continue;

            const raw = CombatMath.calculateMagicDamage(attacker, target, action.power);
            const fx = CombatMath.elementMultiplier(target, action.element);
            const scaledDamage = Math.max(0, Math.floor(raw * fx * multiplier));
            const appliedDamage = CombatMath.applyDamage(target, scaledDamage);

            hitResults.enemiesDamaged++;
            hitResults.totalDamageDealt += appliedDamage;
        }
    }

    return {
        success: true,
        hit: multiplier > 0,
        action,
        minigameResult: result,
        hitResults,
    };
}