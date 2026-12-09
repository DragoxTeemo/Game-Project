import { MiniGameSystem } from "./minigame.js";
import { CombatMath } from "./CombatMath.js";
import { evaluateAimState, chebyshev, setFacingFromAim } from "./tactics.js";
import { reloadFirearm } from "./weapons.js";
import { normalizeActionScope } from "./CombatAction.js";
import { isAlive } from "../data/UnitState.js";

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

function getUnitPosition(unit) {
    if (!unit) return null;
    if (unit.position && typeof unit.position.x === "number" && typeof unit.position.y === "number") {
        return { x: unit.position.x, y: unit.position.y };
    }
    if (typeof unit.x === "number" && typeof unit.y === "number") {
        return { x: unit.x, y: unit.y };
    }
    return null;
}

function extractObstacles(grid, attacker, target) {
    const obstacles = [];
    if (!Array.isArray(grid)) return obstacles;

    for (let x = 0; x < grid.length; x++) {
        const col = grid[x];
        if (!Array.isArray(col)) continue;
        for (let y = 0; y < col.length; y++) {
            const tile = col[y];
            if (!tile) continue;
            const isBlockedTile = tile.blocksSight === true || tile.isObstacle === true || tile.passable === false ||
                tile.type === "wall" || tile.type === "natural_wall";
            const isCoverTile = tile.isCover === true || tile.type === "scrap" || tile.type === "column";
            const occupant = tile.occupant ?? tile.unit ?? null;
            const isBlockingOccupant =
                occupant &&
                occupant !== attacker &&
                occupant !== target &&
                isAlive(occupant) &&
                occupant.blocksSight === true;

            if (isBlockedTile || isCoverTile || isBlockingOccupant) {
                obstacles.push({ x: tile.x ?? x, y: tile.y ?? y, ...tile });
            }
        }
    }
    return obstacles;
}

function buildAimWeaponSpec(weaponOrAction, fallbackRange = 1) {
    const maxRange = toFiniteNonNegative(
        weaponOrAction?.maxRange ?? weaponOrAction?.range,
        fallbackRange
    );
    return {
        ...(weaponOrAction && typeof weaponOrAction === "object" ? weaponOrAction : {}),
        maxRange
    };
}

function checkAim(attacker, target, weaponOrAction, grid, fallbackRange = 1) {
    const playerPos = getUnitPosition(attacker);
    const targetPos = getUnitPosition(target);
    if (!playerPos || !targetPos) return "red";

    const aimWeapon = buildAimWeaponSpec(weaponOrAction, fallbackRange);
    const obstacles = extractObstacles(grid, attacker, target);
    return evaluateAimState(playerPos, targetPos, aimWeapon, obstacles);
}

function safeDeductMagazine(weapon, spent) {
    const currentMag = toFiniteNonNegative(weapon?.mag, 0);
    const deduction = Math.min(currentMag, toFiniteNonNegative(spent, 0));
    const nextMag = Math.max(0, currentMag - deduction);

    if (weapon && typeof weapon === "object") {
        try {
            weapon.mag = nextMag;
        } catch {
            // Ignore write errors on frozen or read-only weapon objects; return computed remaining count.
        }
    }
    return nextMag;
}

function resolveShot(attacker, weapon, target, grid, damageMult = 1, preResolvedMinigame = null) {
    if (!isAlive(target)) return null;
    setFacingFromAim(attacker, target);

    const aim = checkAim(attacker, target, weapon, grid, weapon?.range ?? 1);
    if (aim === "red") return null; // cannot see target

    const safeAccuracy = toFiniteNonNegative(weapon?.accuracy, 0);
    const safeBasePower = toFiniteNonNegative(weapon?.basePower ?? weapon?.power, 0);
    const safeDamageMult = toFiniteNonNegative(damageMult, 1);

    const roll = preResolvedMinigame && typeof preResolvedMinigame === "object"
        ? preResolvedMinigame
        : MiniGameSystem.runRNGHitCheck(safeAccuracy, aim === "yellow");
    const multiplier = toFiniteNonNegative(roll.multiplier, 0);
    let damage = 0;
    if (multiplier > 0) {
        const raw = CombatMath.calculatePhysicalDamage(attacker, target, safeBasePower);
        const fx = CombatMath.elementMultiplier(target, weapon?.element);
        damage = CombatMath.applyDamage(target, Math.floor(raw * fx * safeDamageMult * multiplier));
    }

    return {
        target,
        hit: multiplier > 0,
        damage,
        aim,
        minigameResult: { ...roll, multiplier, text: typeof roll.text === "string" ? roll.text : (multiplier > 0 ? "Hit!" : "Miss!") }
    };
}

/*
 * BlazE's turn with a firearm. Always ends her turn.
 * ctx: { mode: "fire" | "reload", target, rounds, grid, enemies }
 * Rejects invalid round counts (> magSize) or non-positive/invalid counts, and only
 * deducts rounds when a legal shot is executed. If the target is defeated or line of
 * sight is lost mid-volley, remaining unspent rounds stay in the magazine.
 */
export function executeFirearmAction(
    attacker,
    weapon,
    { mode = "fire", target = null, rounds = 1, grid, enemies = [], minigameResult = null } = {}
) {
    if (!weapon || typeof weapon !== "object") {
        return { success: false, reason: "no_weapon", roundsFired: 0, hits: 0, totalDamage: 0, shots: [], magRemaining: 0 };
    }

    if (mode === "reload") {
        return reloadFirearm(weapon);
    }

    const currentMag = toFiniteNonNegative(weapon.mag, 0);
    if (currentMag <= 0) {
        return {
            success: false,
            reason: "empty",
            roundsFired: 0,
            hits: 0,
            totalDamage: 0,
            shots: [],
            magRemaining: 0
        };
    }

    const parsedRounds = Number(rounds);
    if (!Number.isFinite(parsedRounds) || parsedRounds <= 0) {
        return {
            success: false,
            reason: "invalid_rounds",
            roundsFired: 0,
            hits: 0,
            totalDamage: 0,
            shots: [],
            magRemaining: currentMag
        };
    }

    const requestedRounds = Math.floor(parsedRounds);
    const magSize = Number.isFinite(Number(weapon.magSize)) && Number(weapon.magSize) > 0
        ? Number(weapon.magSize)
        : Infinity;

    if (requestedRounds > magSize) {
        return {
            success: false,
            reason: "exceeds_mag_size",
            roundsFired: 0,
            hits: 0,
            totalDamage: 0,
            shots: [],
            magRemaining: currentMag
        };
    }

    const want = Math.min(requestedRounds, currentMag);
    const safeEnemies = Array.isArray(enemies) ? enemies : [];
    const shots = [];
    let spent = 0;
    let stopReason = null;

    for (let i = 0; i < want; i++) {
        let primary = null;

        const scope = normalizeActionScope(weapon.scope);
        if (scope === "ALL_RANDOM") {
            // Pool rebuilt every round: kills and visibility are re-checked each time.
            const pool = safeEnemies.filter(
                (e) => isAlive(e) && checkAim(attacker, e, weapon, grid, weapon.range ?? 1) !== "red"
            );
            if (!pool.length) {
                stopReason = "no_sight";
                break;
            }
            primary = pool[Math.floor(Math.random() * pool.length)];
        } else {
            primary = target;
            if (!isAlive(primary)) {
                stopReason = "no_target";
                break;
            }
            if (checkAim(attacker, primary, weapon, grid, weapon.range ?? 1) === "red") {
                stopReason = "no_sight";
                break;
            }
        }

        const primaryShot = resolveShot(attacker, weapon, primary, grid, 1, minigameResult);
        if (!primaryShot) {
            stopReason = !isAlive(primary) ? "no_target" : "no_sight";
            break;
        }

        spent++;
        shots.push(primaryShot);

        if (normalizeActionScope(weapon.scope) === "CONE_ADJACENT") {
            const secondaryMult = toFiniteNonNegative(weapon.secondaryMult, 0.6);
            for (const e of safeEnemies) {
                if (e === primary || !isAlive(e) || chebyshev(e, primary) > 1) continue;
                const s = resolveShot(attacker, weapon, e, grid, secondaryMult, minigameResult);
                if (s) shots.push(s);
            }
        }
    }

    const magRemaining = safeDeductMagazine(weapon, spent);

    return {
        success: spent > 0,
        reason: stopReason,
        roundsFired: spent,
        hits: shots.filter((s) => s.hit).length,
        totalDamage: shots.reduce((sum, s) => sum + s.damage, 0),
        shots,
        magRemaining
    };
}

// Non-firearm, non-spell attacks (foe basic attacks): range + sight check, hit roll, damage.
export function executeBasicAttack(attacker, action, target, grid) {
    if (!isAlive(target)) {
        return { success: false, reason: "no_target" };
    }

    const aim = checkAim(attacker, target, action, grid, action?.range ?? 1);
    if (aim === "red") {
        return { success: false, reason: "no_sight" };
    }

    const safeAccuracy = toFiniteNonNegative(action?.accuracy, 90);
    const roll = MiniGameSystem.runRNGHitCheck(safeAccuracy, aim === "yellow");
    let damage = 0;

    if (roll && roll.multiplier > 0) {
        const raw = CombatMath.calculateDamage(attacker, target, action);
        const mult = CombatMath.elementMultiplier(target, action?.element);
        damage = CombatMath.applyDamage(target, Math.floor(raw * mult));
    }

    return {
        success: true,
        hit: Boolean(roll && roll.multiplier > 0),
        damage,
        aim,
        target
    };
}
