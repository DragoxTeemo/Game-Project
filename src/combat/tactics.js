import { CombatMath } from "./CombatMath.js";
import { isAlive } from "../data/UnitState.js";
import { normalizeActionScope } from "./CombatAction.js";
import { faceToward } from "../data/UnitFacing.js";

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

/** Updates a unit's directional sprite frame from an explicit aim vector or target. */
export function setFacingFromAim(unit, targetOrDirection, isDirection = false) {
    return faceToward(unit, targetOrDirection, isDirection);
}

function extractCoords(pointOrEntity) {
    if (!pointOrEntity || typeof pointOrEntity !== "object") return null;

    if (
        pointOrEntity.position &&
        typeof pointOrEntity.position.x === "number" &&
        typeof pointOrEntity.position.y === "number" &&
        Number.isFinite(pointOrEntity.position.x) &&
        Number.isFinite(pointOrEntity.position.y)
    ) {
        return { x: pointOrEntity.position.x, y: pointOrEntity.position.y };
    }

    if (
        typeof pointOrEntity.x === "number" &&
        typeof pointOrEntity.y === "number" &&
        Number.isFinite(pointOrEntity.x) &&
        Number.isFinite(pointOrEntity.y)
    ) {
        return { x: pointOrEntity.x, y: pointOrEntity.y };
    }

    return null;
}

function normalizeObstacles(gridOrObstacles) {
    if (Array.isArray(gridOrObstacles) && gridOrObstacles.length > 0 && Array.isArray(gridOrObstacles[0])) {
        const extracted = [];
        for (let x = 0; x < gridOrObstacles.length; x++) {
            const col = gridOrObstacles[x];
            if (!Array.isArray(col)) continue;
            for (let y = 0; y < col.length; y++) {
                const tile = col[y];
                if (!tile || typeof tile !== "object") continue;
                const tx = typeof tile.x === "number" ? tile.x : x;
                const ty = typeof tile.y === "number" ? tile.y : y;
                const isWallType = ["wall", "natural_wall"].includes(tile.type);
                const isSolid = Boolean(tile.isSolid || tile.blocksSight || tile.passable === false || isWallType);
                const isCover = Boolean(tile.isCover || tile.type === "scrap" || tile.type === "column");
                if (isSolid || isCover) {
                    extracted.push({
                        x: tx,
                        y: ty,
                        isSolid,
                        isCover
                    });
                }
            }
        }
        return extracted;
    }

    if (Array.isArray(gridOrObstacles)) {
        return gridOrObstacles.filter(
            (obs) => obs && typeof obs === "object" && typeof obs.x === "number" && typeof obs.y === "number"
        );
    }

    return [];
}

function resolveMaxRange(weaponOrRange, fallback = Infinity) {
    if (typeof weaponOrRange === "number" || typeof weaponOrRange === "string") {
        const parsed = toFiniteNumber(weaponOrRange, fallback);
        return parsed >= 0 ? parsed : fallback;
    }
    if (weaponOrRange && typeof weaponOrRange === "object") {
        const raw = weaponOrRange.maxRange ?? weaponOrRange.range ?? fallback;
        const parsed = toFiniteNumber(raw, fallback);
        return parsed >= 0 ? parsed : fallback;
    }
    return fallback;
}

function resolveEvasionModifier(target, explicitModifier) {
    const hasExplicit = explicitModifier !== undefined && explicitModifier !== null;
    const baseExplicit = hasExplicit ? toFiniteNumber(explicitModifier, 0) : 0;

    if (!target || typeof target !== "object") {
        return baseExplicit;
    }

    let unitMod = 0;
    if (typeof target.evasionModifier === "number" && Number.isFinite(target.evasionModifier)) {
        unitMod += target.evasionModifier;
    }
    if (typeof target.incomingHitModifier === "number" && Number.isFinite(target.incomingHitModifier)) {
        unitMod += target.incomingHitModifier;
    }

    const buffList = Array.isArray(target.activeBuffs)
        ? target.activeBuffs
        : Array.isArray(target.buffs)
            ? target.buffs
            : [];

    for (const buff of buffList) {
        if (!buff || typeof buff !== "object") continue;
        if (typeof buff.evasionModifier === "number" && Number.isFinite(buff.evasionModifier)) {
            unitMod += buff.evasionModifier;
        } else if (
            (buff.stat === "evasion" || buff.stat === "incomingHit") &&
            typeof buff.value === "number" &&
            Number.isFinite(buff.value)
        ) {
            unitMod += buff.value;
        }
    }

    if (unitMod === 0) {
        const identity = [target.name, target.id, target.form, target.archetype]
            .filter(value => typeof value === "string").map(value => value.toLowerCase());
        if (identity.some(value => value === "strike")) {
            unitMod -= 0.10;
        }
        if (identity.some(value => value === "rose")) {
            const roseStacks = Math.max(1, Math.min(4, toFiniteNumber(target.roseStacks ?? target.petalStacks, 4)));
            unitMod -= Math.min(0.20, roseStacks * 0.05);
        }
    }

    return baseExplicit + unitMod;
}

export function chebyshev(a, b) {
    const posA = extractCoords(a);
    const posB = extractCoords(b);
    if (!posA || !posB) return Infinity;
    return Math.max(Math.abs(posA.x - posB.x), Math.abs(posA.y - posB.y));
}

export class TacticalEnvironment {
    static getTilesAlongLine(source, target) {
        const start = extractCoords(source);
        const end = extractCoords(target);
        if (!start || !end) return [];

        const tiles = [];
        const dx = Math.abs(end.x - start.x);
        const dy = Math.abs(end.y - start.y);
        const sx = start.x < end.x ? 1 : -1;
        const sy = start.y < end.y ? 1 : -1;
        let err = dx - dy;

        const current = { x: start.x, y: start.y };

        while (true) {
            if (
                (current.x !== start.x || current.y !== start.y) &&
                (current.x !== end.x || current.y !== end.y)
            ) {
                tiles.push({ x: current.x, y: current.y });
            }

            if (current.x === end.x && current.y === end.y) break;
            const e2 = 2 * err;
            if (e2 > -dy) {
                err -= dy;
                current.x += sx;
            }
            if (e2 < dx) {
                err += dx;
                current.y += sy;
            }
        }
        return tiles;
    }

    /**
     * Evaluates whether an obstacle blocks the line of sight between shooter and target.
     */
    static evaluateCoverState(shooterPos, enemyPos, obstacles) {
        const start = extractCoords(shooterPos);
        const end = extractCoords(enemyPos);
        if (!start || !end) return false;

        const dx = end.x - start.x;
        const dy = end.y - start.y;

        if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) {
            return false;
        }

        const obsList = normalizeObstacles(obstacles);
        const pathTiles = this.getTilesAlongLine(start, end);
        return obsList.some(obs =>
            pathTiles.some(tile => tile.x === obs.x && tile.y === obs.y)
        );
    }
}

/**
 * Evaluates aim state between attacker/position and target/position.
 * Supports both (playerPos, targetPos, weapon, obstacles) and
 * (attacker, target, rangeOrWeapon, gridOrObstacles).
 *
 * @returns {"red"|"yellow"|"white"}
 */
export function evaluateAimState(playerOrAttacker, targetOrPos, weaponOrRange, obstaclesOrGrid = []) {
    const start = extractCoords(playerOrAttacker);
    const end = extractCoords(targetOrPos);
    if (!start || !end) {
        return "red";
    }

    const maxRange = resolveMaxRange(weaponOrRange, Infinity);
    // Grid range is measured in Chebyshev tiles, matching diagonal movement and cone targeting.
    const distance = Math.max(Math.abs(end.x - start.x), Math.abs(end.y - start.y));
    if (distance > maxRange) {
        return "red"; // Out of range
    }

    const obstacles = normalizeObstacles(obstaclesOrGrid);
    const pathTiles = TacticalEnvironment.getTilesAlongLine(start, end);
    let hasSolidBlock = false;
    let hasCover = false;

    for (const tile of pathTiles) {
        const obstacle = obstacles.find(o => o.x === tile.x && o.y === tile.y);
        if (obstacle) {
            if (obstacle.isSolid) {
                hasSolidBlock = true;
                break;
            } else if (obstacle.isCover) {
                hasCover = true;
            }
        }
    }

    if (hasSolidBlock) return "red";
    if (hasCover) return "yellow";
    return "white";
}

// Compatibility name used by FoeAI; uses the same Chebyshev range and grid LOS contract.
export function sightState(source, target, gridOrObstacles = []) {
    return evaluateAimState(source, target, Infinity, gridOrObstacles);
}

/**
 * Calculates tiles within a forward-facing cone.
 */
export function getConeTiles(origin, direction, range) {
    const start = extractCoords(origin);
    if (!start) return [];

    const safeRange = Math.max(1, Math.floor(toFiniteNumber(range, 1)));
    const rawDx = toFiniteNumber(direction?.x, 0);
    const rawDy = toFiniteNumber(direction?.y, -1);

    let dirX = rawDx;
    let dirY = rawDy;
    if (dirX === 0 && dirY === 0) {
        dirY = -1;
    } else if (Math.abs(dirX) > 1 || Math.abs(dirY) > 1) {
        const len = Math.hypot(dirX, dirY) || 1;
        dirX = Math.round(dirX / len);
        dirY = Math.round(dirY / len);
    }

    const affectedTiles = [];

    for (let d = 1; d <= safeRange; d++) {
        const centerX = start.x + (dirX * d);
        const centerY = start.y + (dirY * d);

        affectedTiles.push({ x: centerX, y: centerY });

        const perpX = dirY;
        const perpY = -dirX;

        for (let w = 1; w <= d; w++) {
            affectedTiles.push({ x: centerX + (perpX * w), y: centerY + (perpY * w) });
            affectedTiles.push({ x: centerX - (perpX * w), y: centerY - (perpY * w) });
        }
    }

    return affectedTiles;
}

/**
 * Executes Ace's Titan Greatsword swing against a target cone on the grid.
 * Clears breakable scrap to floor tiles and applies damage to living enemies via CombatMath.
 */
export function executeAceGreatSword(
    character,
    originPos,
    aimDirection,
    grid,
    enemiesInRoom = [],
    minigameMultiplier = 1.0,
    weaponFallback = null
) {
    const weapon = character?.weapon ?? character?.activeWeapon ?? weaponFallback;
    if (!character || !weapon) {
        return { enemiesDamaged: 0, scrapDestroyed: 0, totalDamage: 0 };
    }

    const scope = normalizeActionScope(weapon.scope ?? character.action?.scope ?? "AOE_CONE");
    if (scope !== "AOE_CONE" && scope !== "CONE_ADJACENT") {
        return { enemiesDamaged: 0, scrapDestroyed: 0, totalDamage: 0 };
    }

    const coneOrigin = extractCoords(originPos) ?? extractCoords(character);
    if (!coneOrigin || !Array.isArray(grid) || grid.length === 0) {
        return { enemiesDamaged: 0, scrapDestroyed: 0, totalDamage: 0 };
    }

    const range = Math.max(1, toFiniteNumber(weapon.range ?? weapon.maxRange, 2));
    const basePower = Math.max(0, toFiniteNumber(weapon.basePower ?? weapon.power ?? character.strength, 10));
    const mult = Math.max(0, toFiniteNumber(minigameMultiplier, 1.0));
    const element = weapon.element ?? character.elements ?? character.element ?? "Physical";

    const targetTiles = getConeTiles(coneOrigin, aimDirection, range);
    const hitResults = { enemiesDamaged: 0, scrapDestroyed: 0, totalDamage: 0 };
    const hitEnemyIds = new Set();
    const enemiesList = Array.isArray(enemiesInRoom) ? enemiesInRoom : [];

    for (const pos of targetTiles) {
        if (pos.x < 0 || pos.x >= grid.length) continue;
        const col = grid[pos.x];
        if (!Array.isArray(col) || pos.y < 0 || pos.y >= col.length) continue;

        const tile = col[pos.y];
        if (tile && tile.type === "scrap" && !tile.isIndestructible) {
            col[pos.y] = { x: pos.x, y: pos.y, type: "floor", isIndestructible: false, isCover: false };
            hitResults.scrapDestroyed++;
        }

        if (mult <= 0) continue;

        for (const enemy of enemiesList) {
            if (!enemy || !isAlive(enemy) || hitEnemyIds.has(enemy)) continue;
            const enemyPos = extractCoords(enemy);
            if (!enemyPos || enemyPos.x !== pos.x || enemyPos.y !== pos.y) continue;

            hitEnemyIds.add(enemy);
            const rawDamage = CombatMath.calculatePhysicalDamage(character, enemy, basePower);
            const elementMult = CombatMath.elementMultiplier(enemy, element);
            const scaledDamage = Math.max(0, Math.floor(rawDamage * elementMult * mult));
            const applied = CombatMath.applyDamage(enemy, scaledDamage);

            hitResults.totalDamage += applied;
            hitResults.enemiesDamaged++;
        }
    }

    return hitResults;
}

/**
 * Calculates the dynamic hit probability between an attacker and a target.
 * Enforces a guaranteed floor and ceiling to prevent frustrating RNG lockouts.
 */
export function calculateHitProb(attacker, target, characterEvasionModifier = 0) {
    const BASE_HIT_CHANCE = 0.75;

    const attackSpeed = Math.max(1, toFiniteNumber(attacker?.speed, 10));
    const targetSpeed = Math.max(1, toFiniteNumber(target?.speed, 10));

    const rawSpeedDelta = (attackSpeed - targetSpeed) * 0.005;
    const speedDelta = Math.max(-0.20, Math.min(0.20, rawSpeedDelta));

    const resolvedMod = resolveEvasionModifier(target, characterEvasionModifier);

    const finalHitChance = BASE_HIT_CHANCE + speedDelta + resolvedMod;
    return Math.min(0.95, Math.max(0.15, finalHitChance));
}
