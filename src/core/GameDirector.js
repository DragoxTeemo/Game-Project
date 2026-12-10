import { MaskedRiderRegistry } from "../data/riderConfig.js";
import { MaskedRider } from "../entities/MaskedRider.js";
import { EncounterDirector, calculateGroupAverageLevel, distributeAdjustedEXP } from "./EncounterDirector.js";
import { SharedManaPool } from "./ManaSystem.js";
import { executeWeaponAttack } from "../combat/weaponExecutionEngine.js";
import { executeSpellCast } from "../combat/SpellExecutionEngine.js";
import { executeFirearmAction, executeBasicAttack } from "../combat/FirearmEngine.js";
import { getFoeBasicActions } from "../data/foeConfig.js";
import { getReachableTiles, getPathFacing, unitMovePoints } from "../combat/Pathfinding.js";
import { createOpenGrid, placeUnits } from "../combat/Placement.js";
import { isAlive, reviveUnit } from "../data/UnitState.js";
import { PlayerInputManager } from "../combat/PlayerInputManager.js";
import { setFacingFromAim } from "../combat/tactics.js";

export class GameDirector {
    constructor({ storyDirector = null } = {}) {
        this.party = [];
        this.benchedParty = [];
        this.activeEnemies = [];
        this.activeRoomNode = null;
        this.grid = null;
        this.heroMana = new SharedManaPool(20, 100);
        this.villainMana = new SharedManaPool(20, 100);
        this.currentRound = 0;
        this.turnQueue = [];
        this.combatEnded = false;
        this.currentGroupLevel = 1;
        this.gameState = "MAP_EXPLORATION"; // MAP_EXPLORATION, COMBAT, CUTSCENE, FINISHER
        this.rescueTimerId = null;
        this.finisherTimerId = null;
        this.transitionToken = 0;
        this.pendingActor = null;
        this.awaitingHeroInput = false;
        this.inputManager = new PlayerInputManager();
        this.storyDirector = storyDirector;
    }

    get heroManaPool() { return this.heroMana; }
    set heroManaPool(pool) { this.heroMana = pool; }
    get enemies() { return this.activeEnemies; }
    set enemies(value) { this.activeEnemies = Array.isArray(value) ? value : []; }

    startCombat(roomNode = null, grid = null) {
        return this.transitionToCombat(roomNode, grid);
    }

    clearLifecycleTimers() {
        if (this.rescueTimerId !== null) {
            clearTimeout(this.rescueTimerId);
            this.rescueTimerId = null;
        }
        if (this.finisherTimerId !== null) {
            clearTimeout(this.finisherTimerId);
            this.finisherTimerId = null;
        }
    }

    initializeParty(riderKeys) {
        this.party = (Array.isArray(riderKeys) ? riderKeys : []).map(key => {
            const rider = new MaskedRider(key, MaskedRiderRegistry[key]);
            rider.faction = "hero";
            rider.x = 0;
            rider.y = 0;
            return rider;
        });
        this.updateGroupLevel();
    }

    updateGroupLevel() {
        this.currentGroupLevel = calculateGroupAverageLevel(this.party);
    }

    // grid: a micro map from the world generator (grid[x][y]); falls back to roomNode dimensions or open 15x15
    transitionToCombat(roomNode = null, grid = null) {
        this.clearLifecycleTimers();
        const token = ++this.transitionToken;

        this.activeRoomNode = roomNode && typeof roomNode === "object" ? roomNode : null;
        this.gameState = "COMBAT";
        this.currentRound = 0;
        this.combatEnded = false;
        this.pendingActor = null;
        this.awaitingHeroInput = false;

        this.heroMana.reset();
        this.villainMana.reset();
        this.updateGroupLevel();

        const width = Number.isFinite(this.activeRoomNode?.width) ? Math.max(4, this.activeRoomNode.width) : 15;
        const height = Number.isFinite(this.activeRoomNode?.height) ? Math.max(4, this.activeRoomNode.height) : 15;
        this.grid = grid ?? this.activeRoomNode?.grid ?? createOpenGrid(width, height);

        const generated = EncounterDirector.generateRoomEncounter(this.currentGroupLevel, this.activeRoomNode);
        this.activeEnemies = Array.isArray(generated)
            ? generated
            : Array.isArray(generated?.enemies)
                ? generated.enemies
                : [];

        this.activeEnemies.forEach(e => { e.faction = "villain"; });
        placeUnits(this.grid, this.party, this.activeEnemies);
        [...this.party, ...this.activeEnemies].forEach(unit => {
            if (Number.isFinite(unit.x) && Number.isFinite(unit.y)) unit.position = { x: unit.x, y: unit.y };
        });

        if (token === this.transitionToken) {
            this.advanceRound();
        }
    }

    advanceRound() {
        this.currentRound++;
        this.heroMana.advanceRound();
        this.villainMana.advanceRound();
        this.turnQueue = this.buildTurnQueue();
    }

    // Strict Speed-based turn order: every conscious combatant from both sides acts once per round,
    // highest speed first. On a tied speed, hero always goes before villain.
    buildTurnQueue() {
        return [...this.party, ...this.activeEnemies].filter(isAlive).sort((a, b) => {
            const d = (b.speed || 0) - (a.speed || 0);
            if (d !== 0) return d;
            return a.faction === b.faction ? 0 : a.faction === "hero" ? -1 : 1;
        });
    }

    getNextActor() {
        while (this.turnQueue.length) {
            const a = this.turnQueue.shift();
            if (isAlive(a)) return a;
        }
        return null;
    }

    async processNextTurn() {
        if (this.combatEnded || this.gameState !== "COMBAT" || this.awaitingHeroInput) {
            return null;
        }
        const turnToken = this.transitionToken;

        let actor = this.pendingActor && isAlive(this.pendingActor)
            ? this.pendingActor
            : this.getNextActor();
        this.pendingActor = null;

        if (!actor) {
            this.advanceRound();
            actor = this.getNextActor();
        }
        if (!actor) return null;

        const completed = await this.dispatchActorTurn(actor);
        if (turnToken !== this.transitionToken || this.gameState !== "COMBAT") {
            return actor;
        }
        if (!completed) {
            return actor;
        }

        if (this.checkPartyDefeatState()) {
            this.combatEnded = true;
            return actor;
        }
        if (this.checkEnemyDefeatState()) {
            this.combatEnded = true;
        }
        return actor;
    }

    // Move only to a tile inside the unit's budget; prevents UI or AI from teleporting.
    moveUnit(unit, dest) {
        if (!dest || !this.grid) return false;
        const units = [...this.party, ...this.activeEnemies].filter(isAlive);
        const ok = getReachableTiles(this.grid, unit, unitMovePoints(unit), units, unit)
            .some(t => t.x === dest.x && t.y === dest.y);
        if (ok) {
            unit.facing = getPathFacing(this.grid, { x: unit.x, y: unit.y }, dest, units, unit, unit.facing ?? "front");
            unit.x = dest.x;
            unit.y = dest.y;
            if (unit.position && typeof unit.position === "object") {
                unit.position = { x: dest.x, y: dest.y };
            }
        }
        return ok;
    }

    async dispatchActorTurn(actor) {
        if (actor.faction === "hero") {
            const dispatchToken = this.transitionToken;
            let q = this.getQueuePlayerAction(actor);
            if (!q) {
                this.pendingActor = actor;
                this.awaitingHeroInput = true;
                try {
                    const ui = typeof window !== "undefined" ? window.uiController : null;
                    if (ui && typeof ui.promptPlayerAction === "function") {
                        const uiResult = await ui.promptPlayerAction(actor, this.grid, this.activeEnemies);
                        if (dispatchToken !== this.transitionToken || this.gameState !== "COMBAT" || !isAlive(actor)) return false;
                        q = this.getQueuePlayerAction(actor) ?? uiResult ?? null;
                    }
                } finally {
                    this.awaitingHeroInput = false;
                }
            }

            if (dispatchToken !== this.transitionToken || this.gameState !== "COMBAT" || !isAlive(actor)) return false;
            if (!q) {
                // Keep actor pending so the next turn tick resumes this hero instead of skipping them.
                this.pendingActor = actor;
                return false;
            }

            this.pendingActor = null;
            if (q.moveTo) this.moveUnit(actor, q.moveTo);
            if (q.item) {
                this.resolveAction(actor, q.item, q.target, this.heroMana, this.activeEnemies, q);
            }
            return true;
        }

        // Villain / AI turn (supports Virus.takeTurn and safe fallback for MaskedRider enemies)
        const availableActions = getFoeBasicActions(actor.archetype);
        const plan = typeof actor.takeTurn === "function"
            ? actor.takeTurn({
                grid: this.grid,
                party: this.party,
                allies: this.activeEnemies,
                availableActions,
                manaPool: this.villainMana
            })
            : this.buildFallbackUnitPlan(actor, availableActions);

        if (plan?.moveTo) {
            this.moveUnit(actor, plan.moveTo);
        }
        if (plan?.action) {
            this.resolveAction(actor, plan.action, plan.target, this.villainMana, this.party, {});
        }
        return true;
    }

    buildFallbackUnitPlan(actor, availableActions = []) {
        const livingHeroes = this.party.filter(isAlive);
        if (!livingHeroes.length) return { moveTo: null, action: null, target: null };

        const target = livingHeroes.reduce((closest, candidate) => {
            const distCandidate = Math.hypot((candidate.x ?? 0) - (actor.x ?? 0), (candidate.y ?? 0) - (actor.y ?? 0));
            const distClosest = Math.hypot((closest.x ?? 0) - (actor.x ?? 0), (closest.y ?? 0) - (actor.y ?? 0));
            return distCandidate < distClosest ? candidate : closest;
        }, livingHeroes[0]);

        const fallbackAction = actor.weapon ?? (Array.isArray(availableActions) ? availableActions[0] : null) ?? null;
        return { moveTo: null, action: fallbackAction, target };
    }

    // Input handler should return { item, target, rounds, mode: "fire"|"reload", moveTo?, aimDirection? }.
    // BlazE's rifle needs no target. Reload is { item: firearm, mode: "reload" }.
    getQueuePlayerAction(actor) {
        return this.inputManager.consumeAction(actor);
    }

    // Shared routing between the execution engines: a MagicSpell carries numeric magicCost
    // (or type === "Magic"), whereas a CharacterWeapon or Firearm never carries magicCost.
    resolveAction(actor, item, target, manaPool, targetPool, extra = {}) {
        if (!item) return { success: false, reason: "No action item provided." };
        if (extra.aimDirection) setFacingFromAim(actor, extra.aimDirection, true);
        else if (target) setFacingFromAim(actor, target);
        const resolvedItem = extra.minigameType !== undefined ? { ...item, minigameType: extra.minigameType } : item;

        const isSpell = typeof resolvedItem.magicCost === "number" || resolvedItem.type === "Magic";
        if (isSpell) {
            return executeSpellCast(actor, target, resolvedItem, manaPool, targetPool, extra.minigameResult, this.grid);
        }
        if (resolvedItem.type === "FIREARM") {
            return executeFirearmAction(actor, resolvedItem, {
                mode: extra.mode,
                target,
                rounds: extra.rounds,
                grid: this.grid,
                enemies: targetPool,
                minigameResult: extra.minigameResult
            });
        }
        if (resolvedItem.minigameType) {
            return executeWeaponAttack(
                actor,
                target,
                resolvedItem,
                [],
                this.grid,
                targetPool,
                extra.aimDirection ?? null,
                extra.minigameResult
            );
        }
        return executeBasicAttack(actor, resolvedItem, target, this.grid);
    }

    resolveCombatVictory() {
        this.clearLifecycleTimers();
        this.transitionToken++;
        if (!this.activeEnemies.length) return;

        const completedRoom = this.activeRoomNode;
        const pool = this.activeEnemies.reduce((s, e) => s + (e.xpReward || 0), 0);
        distributeAdjustedEXP(pool, this.party, this.benchedParty);
        this.activeEnemies = [];
        this.activeRoomNode = null;
        this.gameState = "MAP_EXPLORATION";
        this.currentRound = 0;
        this.turnQueue = [];
        this.pendingActor = null;
        this.awaitingHeroInput = false;
        this.combatEnded = false;
        this.heroMana.reset();
        this.villainMana.reset();
        this.updateGroupLevel();
        this.storyDirector?.trigger?.("combatVictory", {
            level: this.currentGroupLevel,
            party: this.party,
            room: completedRoom
        })?.catch?.(error => console.error("Story transition failed:", error));
        this.refreshCombatHUD?.();
    }

    checkPartyDefeatState() {
        if (this.party.length > 0 && this.party.every(r => !isAlive(r))) {
            this.triggerRescueCutscene();
            return true;
        }
        return false;
    }

    triggerRescueCutscene() {
        this.clearLifecycleTimers();
        const token = ++this.transitionToken;

        this.gameState = "CUTSCENE";
        const rescueStory = this.storyDirector?.trigger?.("rescue", {
            level: this.currentGroupLevel,
            party: this.party,
            fullParty: true
        });
        this.activeEnemies = [];
        this.turnQueue = [];
        this.pendingActor = null;
        this.awaitingHeroInput = false;

        const finishRescue = () => {
            this.rescueTimerId = null;
            if (token !== this.transitionToken || this.gameState !== "CUTSCENE") {
                return;
            }
            this.party.forEach(r => {
                if (!isAlive(r)) reviveUnit(r);
            });
            this.gameState = "MAP_EXPLORATION";
            this.combatEnded = false;
            this.refreshCombatHUD?.();
        };
        this.rescueTimerId = setTimeout(finishRescue, rescueStory?.then ? 120000 : 3000);
        if (rescueStory?.then) {
            Promise.resolve(rescueStory).then(() => {
                if (this.rescueTimerId !== null) clearTimeout(this.rescueTimerId);
                finishRescue();
            }, error => {
                console.error("Rescue story failed:", error);
                if (this.rescueTimerId !== null) clearTimeout(this.rescueTimerId);
                finishRescue();
            });
        }
    }

    checkEnemyDefeatState() {
        if (this.activeEnemies.length > 0 && this.activeEnemies.every(e => !isAlive(e))) {
            this.triggerRiderFinisher();
            return true;
        }
        return false;
    }

    triggerRiderFinisher() {
        this.clearLifecycleTimers();
        const token = ++this.transitionToken;

        this.gameState = "FINISHER";
        this.finisherTimerId = setTimeout(() => {
            this.finisherTimerId = null;
            if (token !== this.transitionToken || this.gameState !== "FINISHER") {
                return;
            }
            this.activeEnemies.forEach(e => {
                e.hp = 0;
                e.isDefeated = true;
            });
            this.resolveCombatVictory();
        }, 2000);
    }
}
