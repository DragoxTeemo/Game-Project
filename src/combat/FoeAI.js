import { FoeArchetypes } from "../data/foeConfig.js";
import { sightState, chebyshev } from "./tactics.js";
import { getReachableTiles, findPath, unitMovePoints, tileCost } from "./Pathfinding.js";
import { isAlive } from "../data/UnitState.js";

function computePathCost(path, grid, actor) {
    if (!Array.isArray(path) || path.length <= 1) return Infinity;
    let total = 0;
    for (let i = 1; i < path.length - 1; i++) {
        const step = path[i];
        const tile = grid?.[step.x]?.[step.y];
        if (!tile) return Infinity;
        const c = tileCost(tile, actor);
        if (!Number.isFinite(c) || c < 0) return Infinity;
        total += c;
    }
    return total;
}

export class FoeAIController {
    static takeTurn(actor, ctx = {}) {
        const { grid, party = [], allies = [], availableActions = [], manaPool = null } = ctx;
        const none = { moveTo: null, action: null, target: null, aimState: null };
        const targets = Array.isArray(party) ? party.filter(isAlive) : [];
        if (!grid || !targets.length || !actor) return none;

        const units = [...(Array.isArray(party) ? party : []), ...(Array.isArray(allies) ? allies : [])].filter(isAlive);
        const budget = Math.max(0, Number(unitMovePoints(actor)) || 0);

        const rawActions = Array.isArray(availableActions) ? availableActions : [];
        const actions = rawActions
            .map(a => (a && typeof a === "object" && a.action ? a.action : a))
            .filter(a => a && (!manaPool || manaPool.canAfford(a.magicCost ?? 0)));

        if (!actions.length) {
            return { ...none, moveTo: this.advance(actor, targets, units, grid, budget) };
        }

        const maxRange = Math.max(0, ...actions.map(a => Number(a.range ?? 1) || 1));
        const reachable = getReachableTiles(grid, actor, budget, units, actor);

        // Score each (action, target) deterministically before evaluating reachable tiles.
        const base = actions.map(a => targets.map(t => this.evaluateActionScore(actor, a, t)));

        let best = null;
        for (const tile of reachable) {
            for (let ti = 0; ti < targets.length; ti++) {
                const dist = chebyshev(tile, targets[ti]);
                if (dist > maxRange) continue;
                const sight = sightState(tile, targets[ti], grid); // one trace, shared by all actions
                if (sight === "red") continue;
                for (let ai = 0; ai < actions.length; ai++) {
                    const actionRange = Number(actions[ai].range ?? 1) || 1;
                    if (dist > actionRange) continue;
                    const tileMoveCost = Number(tile.cost ?? 0) || 0;
                    const score = base[ai][ti] - tileMoveCost * 0.5 - (sight === "yellow" ? 10 : 0);
                    if (!best || score > best.score) {
                        best = {
                            score,
                            tile,
                            action: actions[ai],
                            target: targets[ti],
                            aim: sight
                        };
                    }
                }
            }
        }

        if (best) {
            const stay = best.tile.x === actor.x && best.tile.y === actor.y;
            return {
                moveTo: stay ? null : { x: best.tile.x, y: best.tile.y },
                action: best.action,
                target: best.target,
                aimState: best.aim
            };
        }

        return { ...none, moveTo: this.advance(actor, targets, units, grid, budget) };
    }

    // Walk toward the nearest target by movement cost, picking the furthest affordable free tile within budget.
    static advance(actor, targets, units, grid, budget) {
        if (!grid || !Array.isArray(targets) || !targets.length || budget <= 0) return null;

        let bestPath = null;
        let bestPathCost = Infinity;

        for (const t of targets) {
            const p = findPath(grid, actor, t, units, actor);
            if (!Array.isArray(p) || p.length <= 1) continue;
            const cost = computePathCost(p, grid, actor);
            if (cost < bestPathCost || (cost === bestPathCost && bestPath && p.length < bestPath.length)) {
                bestPath = p;
                bestPathCost = cost;
            }
        }

        if (!bestPath) return null;

        let spent = 0;
        let dest = null;

        // Evaluate candidate tiles along bestPath (excluding start index 0 and target tile at path.length - 1)
        // without breaking early on a single expensive tile so cheaper affordable tiles remain reachable.
        for (let i = 1; i < bestPath.length - 1; i++) {
            const step = bestPath[i];
            const tile = grid?.[step.x]?.[step.y];
            if (!tile) continue;

            const cost = tileCost(tile, actor);
            if (!Number.isFinite(cost) || cost < 0) continue;

            const occupied = units.some(u => u !== actor && u.x === step.x && u.y === step.y);
            if (occupied) continue;

            if (spent + cost <= budget) {
                spent += cost;
                dest = { x: step.x, y: step.y };
            }
        }

        return dest;
    }

    static evaluateActionScore(actor, action, target) {
        let score = Number(action?.power ?? action?.basePower ?? 0) || 0;

        const rawMaxHp = Number(target?.maxHp ?? target?.maxHP);
        const maxHp = Number.isFinite(rawMaxHp) && rawMaxHp > 0 ? rawMaxHp : 1;
        const hp = Number(target?.hp) || 0;
        if (hp / maxHp < 0.3) score += 30; // finish low-HP heroes

        const el = action?.element;
        if (el && target) {
            if (Array.isArray(target.weaknesses) && target.weaknesses.includes(el)) score += 20;
            if (Array.isArray(target.resistances) && target.resistances.includes(el)) score -= 10;
            if (Array.isArray(target.immunities) && target.immunities.includes(el)) score -= 50;
        }

        if (actor?.archetype === FoeArchetypes.AIRBORNE && (Number(action?.range ?? 1) || 1) > 1) {
            score += 20;
        }
        if (actor?.archetype === FoeArchetypes.CYTOPATH && action?.type === "Magic") {
            score += 20;
        }

        return score;
    }
}