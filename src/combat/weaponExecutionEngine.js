import { MiniGameSystem } from "./minigame.js";
import { CombatAction } from "./CombatAction.js";
import { CombatMath } from "./CombatMath.js";
import { evaluateAimState, calculateHitProb, executeAceGreatSword, setFacingFromAim } from "./tactics.js";
import { isAlive } from "../data/UnitState.js";
import { normalizeActionScope } from "./CombatAction.js";

function toFiniteNonNegative(value, fallback) {
    if (typeof value === "boolean" || value === null || value === undefined) {
        return fallback;
    }
    if (typeof value === "string" && value.trim() === "") {
        return fallback;
    }
    const num = Number(value);
    return Number.isFinite(num) && num >= 0 ? num : fallback;
}

function getEntityCoords(entity) {
    if (!entity || typeof entity !== "object") return null;
    if (
        entity.position &&
        typeof entity.position.x === "number" &&
        typeof entity.position.y === "number" &&
        Number.isFinite(entity.position.x) &&
        Number.isFinite(entity.position.y)
    ) {
        return { x: entity.position.x, y: entity.position.y };
    }
    if (
        typeof entity.x === "number" &&
        typeof entity.y === "number" &&
        Number.isFinite(entity.x) &&
        Number.isFinite(entity.y)
    ) {
        return { x: entity.x, y: entity.y };
    }
    return null;
}

function resolveAttackerElement(attacker, weapon) {
    const candidate =
        weapon?.element ??
        (Array.isArray(attacker?.elements) ? attacker.elements[0] : attacker?.elements) ??
        attacker?.element ??
        attacker?.baseElement ??
        "Physical";

    if (typeof candidate === "string" && candidate.trim()) {
        return candidate.trim();
    }
    if (candidate && typeof candidate === "object" && typeof candidate.name === "string" && candidate.name.trim()) {
        return candidate.name.trim();
    }
    return "Physical";
}

function buildAimWeapon(weapon) {
    const maxRange = toFiniteNonNegative(weapon?.maxRange ?? weapon?.range, 1);
    return {
        ...(weapon && typeof weapon === "object" ? weapon : {}),
        maxRange
    };
}

export function executeWeaponAttack(
    attacker,
    primaryTarget,
    weapon,
    obstacles = [],
    grid = [],
    enemiesInRoom = [],
    aimDirection = null,
    preResolvedMinigame = null
) {
    if (!weapon || typeof weapon !== "object") {
        return { success: false, reason: "no_weapon" };
    }

    if (!isAlive(attacker)) {
        return { success: false, reason: "attacker_defeated" };
    }

    const attackerPos = getEntityCoords(attacker);
    if (!attackerPos) {
        return { success: false, reason: "no_origin" };
    }

    const normalizedScope = normalizeActionScope(weapon.scope);
    const isCone = normalizedScope === "AOE_CONE" || normalizedScope === "CONE_ADJACENT";
    let aimState = "white";
    const aimWeapon = buildAimWeapon(weapon);
    const obstacleList = Array.isArray(obstacles) ? obstacles : [];

    if (isCone) {
        if (!aimDirection) {
            return { success: false, reason: "no_direction" };
        }
        setFacingFromAim(attacker, aimDirection, true);
    } else {
        if (!isAlive(primaryTarget)) {
            return { success: false, reason: "no_target" };
        }
        const targetPos = getEntityCoords(primaryTarget);
        if (!targetPos) {
            return { success: false, reason: "no_target_pos" };
        }
        setFacingFromAim(attacker, targetPos);
        aimState = evaluateAimState(attackerPos, targetPos, aimWeapon, obstacleList);
        if (aimState === "red") {
            return { success: false, reason: "Unable to target" };
        }
    }

    let minigameResult = preResolvedMinigame;
    if (!minigameResult || typeof minigameResult !== "object") {
        if (weapon.minigameType === "RNG") {
            const baseAccuracy = toFiniteNonNegative(weapon.accuracy, 85);
            const isCovered = aimState === "yellow";
            minigameResult = MiniGameSystem.runRNGHitCheck(baseAccuracy, isCovered);
        } else {
            minigameResult = { multiplier: 1.0, text: "Hit!" };
        }
    }

    const multiplier = toFiniteNonNegative(minigameResult.multiplier, 1.0);
    const elementName = resolveAttackerElement(attacker, weapon);
    const basePower = toFiniteNonNegative(weapon.basePower ?? weapon.power, 0);
    const range = toFiniteNonNegative(weapon.range ?? weapon.maxRange, 1);

    let hitResults = { enemiesDamaged: 0, scrapDestroyed: 0, totalDamage: 0 };
    let hit = false;

    if (isCone) {
        hitResults = executeAceGreatSword(
            attacker,
            attackerPos,
            aimDirection,
            grid,
            enemiesInRoom,
            multiplier,
            weapon
        );
        hit = multiplier > 0 && (hitResults.enemiesDamaged > 0 || hitResults.scrapDestroyed > 0);
    } else if (multiplier > 0 && Math.random() <= calculateHitProb(attacker, primaryTarget)) {
        const raw = CombatMath.calculatePhysicalDamage(attacker, primaryTarget, basePower);
        const fx = CombatMath.elementMultiplier(primaryTarget, elementName);
        const damage = Math.max(0, Math.floor(raw * fx * multiplier));
        const applied = CombatMath.applyDamage(primaryTarget, damage);
        hitResults = {
            enemiesDamaged: 1,
            scrapDestroyed: 0,
            totalDamage: applied
        };
        hit = true;
    }

    const action = new CombatAction(
        weapon.name,
        "Physical",
        elementName,
        basePower,
        normalizedScope,
        range
    );

    return {
        success: true,
        hit,
        action,
        minigameResult,
        aimState,
        hitResults
    };
}
