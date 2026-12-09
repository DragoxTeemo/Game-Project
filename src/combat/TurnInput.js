import { evaluateAimState, calculateHitProb, getConeTiles, chebyshev, setFacingFromAim } from "./tactics.js";
import { getReachableTiles, unitMovePoints } from "./Pathfinding.js";
import { isAlive } from "../data/UnitState.js";
import { MiniGameUIController } from "./MiniGameUIController.js";
import { MiniGameSystem } from "./minigame.js";
import { normalizeActionScope } from "./CombatAction.js";

export const DIRECTIONS = {
    UP: { x: 0, y: -1 },
    DOWN: { x: 0, y: 1 },
    LEFT: { x: -1, y: 0 },
    RIGHT: { x: 1, y: 0 }
};

const isAxisDirection = d =>
    !!d &&
    Math.abs(d.x) + Math.abs(d.y) === 1 &&
    Number.isInteger(d.x) &&
    Number.isInteger(d.y);

export function targetFor(item) {
    if (!item || typeof item !== "object") return "single_foe";
    const scope = normalizeActionScope(item.scope);
    const isMagic = item.type === "Magic" || Number.isFinite(Number(item.magicCost));
    if (isMagic && scope === "AOE") {
        return "none";
    }
    if (scope === "AOE_CONE") {
        return "direction";
    }
    if (scope === "ALL_RANDOM") {
        return "none";
    }
    return "single_foe"; // SINGLE and CONE_ADJACENT (shotgun: picked foe plus neighbours)
}

function resolveElementalEffectType(unit, element) {
    if (!unit || !element) return "NORMAL";
    if (typeof unit.evaluateElementalEffect === "function") {
        const res = unit.evaluateElementalEffect(element);
        if (typeof res === "string" && res.trim()) return res;
        if (res && typeof res.type === "string" && res.type.trim()) return res.type;
    }
    if (typeof unit.evaluateElementalAffinity === "function") {
        const res = unit.evaluateElementalAffinity(element);
        if (typeof res === "string" && res.trim()) return res;
        if (res && typeof res.type === "string" && res.type.trim()) return res.type;
    }
    if (Array.isArray(unit.immunities) && unit.immunities.includes(element)) return "IMMUNE";
    if (Array.isArray(unit.weaknesses) && unit.weaknesses.includes(element)) return "WEAK";
    if (Array.isArray(unit.resistances) && unit.resistances.includes(element)) return "RESIST";
    return "NORMAL";
}

// The action menu for one rider. Disabled entries carry a reason so the UI can grey them out.
export function getLegalActions(actor, loadout, { mana }) {
    const out = [];
    const safeLoadout = loadout && typeof loadout === "object" ? loadout : {};
    const canAfford = cost => (mana && typeof mana.canAfford === "function" ? mana.canAfford(cost ?? 0) : true);

    const add = (kind, item, extra = {}) => {
        if (!item || typeof item !== "object") return;
        out.push({
            id: `${kind}:${item.name}`,
            kind,
            item,
            label: item.name,
            targeting: targetFor(item),
            enabled: true,
            reason: null,
            ...extra
        });
    };

    for (const w of safeLoadout.weapons ?? []) {
        if (!w) continue;
        if (w.type === "FIREARM") {
            const mag = Number(w.mag ?? 0);
            const magSize = Number(w.magSize ?? 0);
            const reserve = Number(w.reserve ?? 0);
            add("firearm", w, {
                label: `${w.name} (${mag}/${magSize})`,
                maxRounds: mag,
                enabled: mag > 0,
                reason: mag > 0 ? null : "empty"
            });
            const reloadable = mag < magSize && (reserve > 0 || w.infiniteReserve === true);
            add("reload", w, {
                label: `Reload ${w.name}`,
                targeting: "none",
                enabled: reloadable,
                reason: reloadable ? null : (mag >= magSize ? "full" : "no_reserve")
            });
        } else {
            add("weapon", w);
        }
    }

    for (const s of safeLoadout.spells ?? []) {
        if (!s) continue;
        const ok = canAfford(s.magicCost);
        add("spell", s, {
            label: `${s.name} (${s.magicCost ?? 0} MP)`,
            enabled: ok,
            reason: ok ? null : "mana"
        });
    }

    return out;
}

export function getMoveTiles(actor, { grid, party = [], enemies = [] }) {
    const units = [...(Array.isArray(party) ? party : []), ...(Array.isArray(enemies) ? enemies : [])].filter(isAlive);
    return getReachableTiles(grid, actor, unitMovePoints(actor), units, actor);
}

function hitChanceFor(actor, item, target, aim) {
    if (!item || item.type === "Magic") return 1.0; // spells have no hit roll
    if (item.minigameType === "RNG") {
        const baseAcc = Number(item.accuracy ?? 85);
        const penalty = aim === "yellow" ? 10 : 0;
        return Math.max(0, Math.min(1, (baseAcc - penalty) / 100));
    }
    return calculateHitProb(actor, target); // melee: speed-gap roll (x minigame result)
}

// Foes this actor could pick for a "single_foe" action. Only foes it can see (white) or partly see (yellow); red is never offered.
export function getValidTargets(actor, action, { grid, enemies = [] }) {
    if (!action || action.targeting !== "single_foe") return [];
    const item = action.item;
    if (!item || !Array.isArray(grid) || !Array.isArray(enemies)) return [];

    const range = item.range ?? 1;
    const out = [];
    for (const unit of enemies) {
        if (!isAlive(unit)) continue;
        const aim = evaluateAimState(actor, unit, range, grid);
        if (aim === "red") continue;
        out.push({
            unit,
            aim,
            hitChance: hitChanceFor(actor, item, unit, aim),
            effect: resolveElementalEffectType(unit, item.element)
        });
    }
    return out;
}

export function previewAction(actor, action, ctx = {}, choice = {}) {
    const grid = ctx.grid;
    const enemies = Array.isArray(ctx.enemies) ? ctx.enemies : [];
    const item = action?.item;

    if (!action || !item) {
        return { valid: false, reason: "invalid_action", affected: [] };
    }

    if (action.targeting === "single_foe") {
        const primary = getValidTargets(actor, action, ctx).find(t => t.unit === choice.target);
        if (!primary) return { valid: false, reason: "invalid_target", affected: [] };
        const affected = [primary];
        if (normalizeActionScope(item.scope) === "CONE_ADJACENT") {
            for (const e of enemies) {
                if (e === primary.unit || !isAlive(e) || chebyshev(e, primary.unit) > 1) continue;
                const aim = evaluateAimState(actor, e, item.range, grid);
                if (aim !== "red") {
                    affected.push({
                        unit: e,
                        aim,
                        hitChance: hitChanceFor(actor, item, e, aim) * (item.secondaryMult ?? 0.6),
                        splash: true
                    });
                }
            }
        }
        return { valid: true, affected };
    }

    if (action.targeting === "direction") {
        if (!isAxisDirection(choice.direction)) {
            return { valid: false, reason: "invalid_direction", affected: [] };
        }
        const tiles = getConeTiles(actor, choice.direction, item.range).filter(
            t => t && Array.isArray(grid?.[t.x]) && grid[t.x][t.y]
        );
        const affected = enemies
            .filter(e => isAlive(e) && tiles.some(t => t.x === e.x && t.y === e.y))
            .map(unit => ({ unit, aim: "white", hitChance: 1 }));
        const scrap = tiles.filter(t => grid?.[t.x]?.[t.y]?.type === "scrap");
        return { valid: true, tiles, affected, scrap };
    }

    // targeting "none"
    if (action.kind === "reload") return { valid: true, affected: [] };
    if (normalizeActionScope(item.scope) === "ALL_RANDOM") { // rifle: random pick among foes she can see
        const affected = enemies
            .filter(isAlive)
            .map(unit => ({ unit, aim: evaluateAimState(actor, unit, item.range, grid) }))
            .filter(t => t.aim !== "red")
            .map(t => ({ ...t, hitChance: hitChanceFor(actor, item, t.unit, t.aim) }));
        return affected.length ? { valid: true, affected } : { valid: false, reason: "no_sight", affected: [] };
    }
    return {
        valid: true,
        affected: enemies.filter(isAlive).map(unit => ({ unit, aim: "white", hitChance: 1 }))
    }; // AOE spell
}

// Final gate before the director resolves anything.
export function validatePlayerAction(actor, action, ctx = {}, choice = {}) {
    if (!action) return { ok: false, reason: "unknown_action" };
    if (!action.enabled) return { ok: false, reason: action.reason ?? "disabled" };
    const preview = previewAction(actor, action, ctx, choice);
    return preview.valid ? { ok: true, preview } : { ok: false, reason: preview.reason };
}

export async function buildPlayerAction(actor, weapon, target, grid, enemies = [], extraParams = {}) {
    let minigameResult = extraParams.minigameResult && typeof extraParams.minigameResult === "object"
        ? extraParams.minigameResult
        : null;
    const uiContainer = typeof document !== "undefined"
        ? document.getElementById("minigame-overlay-container")
        : null;
    const activeForm = actor?.forms?.[actor?.activeFormKey];
    const formOverridesMinigame = activeForm && Object.hasOwn(activeForm, "minigameType");
    const minigameType = formOverridesMinigame ? activeForm.minigameType : weapon?.minigameType;

    if (extraParams.aimDirection) setFacingFromAim(actor, extraParams.aimDirection, true);
    else if (target) setFacingFromAim(actor, target);

    if (!minigameResult && extraParams.mode !== "reload" && weapon && typeof weapon === "object") {
        if (minigameType === "SLIDER" && uiContainer) {
            minigameResult = await MiniGameUIController.promptSlider(uiContainer, weapon);
        } else if (minigameType === "TIMING" && uiContainer) {
            minigameResult = await MiniGameUIController.promptTimingBar(
                uiContainer,
                weapon.timingZones || { tStart: 40, tEnd: 60, pStart: 20, pEnd: 80 }
            );
        } else if (minigameType === "SPAM" && uiContainer) {
            minigameResult = await MiniGameUIController.promptSpamClick(
                uiContainer,
                weapon.targetClicks || 12
            );
        } else if (minigameType === "RNG") {
            const aim = target ? evaluateAimState(actor, target, weapon.range, grid) : "white";
            minigameResult = MiniGameSystem.runRNGHitCheck(weapon.accuracy ?? 85, aim === "yellow");
        }
    }

    return {
        item: weapon,
        target,
        rounds: extraParams.rounds || 1,
        mode: extraParams.mode || "fire",
        moveTo: extraParams.moveTo || null,
        aimDirection: extraParams.aimDirection || null,
        minigameType,
        minigameResult
    };
}
