import { isAlive } from "../data/UnitState.js";
import { FoeAIController } from "../combat/FoeAI.js";
import { executeWeaponAttack } from "../combat/weaponExecutionEngine.js";
import { executeSpellCast } from "../combat/SpellExecutionEngine.js";
import { executeFirearmAttack, reloadFirearm } from "../combat/FirearmEngine.js";

export class GameDirector {
    constructor(config = {}) {
        this.grid = config.grid ?? [];
        this.obstacles = config.obstacles ?? [];
        this.party = Array.isArray(config.party) ? config.party : [];
        this.enemies = Array.isArray(config.enemies) ? config.enemies : [];
        this.heroManaPool = config.heroManaPool ?? null;
        this.foeManaPool = config.foeManaPool ?? null;
        this.inputManager = config.inputManager ?? null;
        this.uiController = config.uiController ?? null;
        this.encounterDirector = config.encounterDirector ?? null;

        this.combatId = 0;
        this.inCombat = false;
        this.turnQueue = [];
        this.currentActor = null;
        this._activeTimers = new Set();
        this._pendingInputPromise = null;
    }

    _scheduleTimer(callback, delayMs) {
        const expectedCombatId = this.combatId;
        const timerId = setTimeout(() => {
            this._activeTimers.delete(timerId);
            if (!this.inCombat || this.combatId !== expectedCombatId) return;
            callback();
        }, delayMs);
        this._activeTimers.add(timerId);
        return timerId;
    }

    clearPendingTimers() {
        for (const timerId of this._activeTimers) {
            clearTimeout(timerId);
        }
        this._activeTimers.clear();
    }

    startCombat({ grid, obstacles, party, enemies } = {}) {
        this.clearPendingTimers();
        this.combatId += 1;
        this.inCombat = true;
        this._pendingInputPromise = null;

        if (grid) this.grid = grid;
        if (obstacles) this.obstacles = obstacles;
        if (Array.isArray(party)) this.party = party;
        if (Array.isArray(enemies)) this.enemies = enemies;

        this.buildTurnQueue();
    }

    endCombat() {
        this.clearPendingTimers();
        this.inCombat = false;
        this.currentActor = null;
        this._pendingInputPromise = null;
    }

    buildTurnQueue() {
        const living = [...this.party, ...this.enemies].filter(isAlive);
        this.turnQueue = living.sort((a, b) => (Number(b.speed) || 0) - (Number(a.speed) || 0));
        return this.turnQueue;
    }

    getQueuePlayerAction() {
        if (this.inputManager && typeof this.inputManager.consumeAction === "function") {
            return this.inputManager.consumeAction();
        }
        return null;
    }

    promptPlayerAction(actor, ctx) {
        if (this._pendingInputPromise) {
            return this._pendingInputPromise;
        }

        if (this.uiController && typeof this.uiController.promptAction === "function") {
            this._pendingInputPromise = Promise.resolve(this.uiController.promptAction(actor, ctx))
                .finally(() => {
                    this._pendingInputPromise = null;
                });
            return this._pendingInputPromise;
        }

        if (this.inputManager && typeof this.inputManager.waitForAction === "function") {
            this._pendingInputPromise = Promise.resolve(this.inputManager.waitForAction(actor, ctx))
                .finally(() => {
                    this._pendingInputPromise = null;
                });
            return this._pendingInputPromise;
        }

        return Promise.resolve(null);
    }

    isHero(actor) {
        return this.party.includes(actor) || actor?.faction === "hero" || actor?.isHero === true;
    }

    async dispatchActorTurn(actor) {
        if (!this.inCombat || !isAlive(actor)) {
            return { skipped: true, reason: "inactive_or_defeated" };
        }

        this.currentActor = actor;
        const heroTurn = this.isHero(actor);
        const ctx = {
            grid: this.grid,
            obstacles: this.obstacles,
            party: this.party,
            enemies: this.enemies,
            allies: heroTurn ? this.party : this.enemies,
            manaPool: heroTurn ? this.heroManaPool : this.foeManaPool
        };

        if (heroTurn) {
            let queued = this.getQueuePlayerAction();
            if (!queued) {
                const prompted = await this.promptPlayerAction(actor, ctx);
                if (!this.inCombat || !isAlive(actor)) {
                    return { skipped: true, reason: "combat_state_changed" };
                }
                queued = this.getQueuePlayerAction() ?? prompted;
            }

            if (!queued) {
                return { waiting: true, actor };
            }

            return this.resolveAction(actor, queued, ctx);
        }

        const aiDecision = typeof actor.takeTurn === "function"
            ? actor.takeTurn(ctx)
            : FoeAIController.takeTurn(actor, {
                ...ctx,
                availableActions: actor.actions ?? actor.availableActions ?? []
            });

        if (aiDecision?.moveTo && Number.isInteger(aiDecision.moveTo.x) && Number.isInteger(aiDecision.moveTo.y)) {
            actor.x = aiDecision.moveTo.x;
            actor.y = aiDecision.moveTo.y;
        }

        if (!aiDecision?.action) {
            return { movedOnly: true, moveTo: aiDecision?.moveTo ?? null };
        }

        return this.resolveAction(actor, {
            item: aiDecision.action,
            target: aiDecision.target,
            aimState: aiDecision.aimState ?? "white"
        }, ctx);
    }

    resolveAction(actor, actionPayload, ctx = {}) {
        if (!actionPayload || typeof actionPayload !== "object") {
            return { success: false, reason: "no_action_payload" };
        }

        if (actionPayload.moveTo && Number.isInteger(actionPayload.moveTo.x) && Number.isInteger(actionPayload.moveTo.y)) {
            actor.x = actionPayload.moveTo.x;
            actor.y = actionPayload.moveTo.y;
        }

        const item = actionPayload.item ?? actionPayload.action ?? null;
        if (!item) {
            return { success: true, movedOnly: true };
        }

        const heroTurn = this.isHero(actor);
        const manaPool = ctx.manaPool ?? (heroTurn ? this.heroManaPool : this.foeManaPool);
        const targetPool = heroTurn ? this.enemies : this.party;
        const grid = ctx.grid ?? this.grid;
        const obstacles = ctx.obstacles ?? this.obstacles;

        if (actionPayload.mode === "reload" || actionPayload.kind === "reload") {
            return reloadFirearm(item);
        }

        if (item.type === "FIREARM") {
            return executeFirearmAttack(
                actor,
                actionPayload.target,
                item,
                actionPayload.rounds ?? 1,
                obstacles,
                targetPool,
                actionPayload.minigameResult ?? null
            );
        }

        const isMagic = item.type === "Magic" ||
            (typeof item.magicCost === "number" && item.magicCost > 0);

        if (isMagic) {
            return executeSpellCast(
                actor,
                actionPayload.target,
                item,
                manaPool,
                targetPool,
                actionPayload.minigameResult ?? null,
                grid
            );
        }

        return executeWeaponAttack(
            actor,
            actionPayload.target,
            item,
            obstacles,
            grid,
            targetPool,
            actionPayload.aimDirection ?? null,
            actionPayload.minigameResult ?? null
        );
    }

    triggerRescueCutscene(rescuedRiders = this.party, onComplete = null) {
        const list = Array.isArray(rescuedRiders) ? rescuedRiders : [];
        for (const r of list) {
            if (!r || typeof r !== "object") continue;
            const maxHp = Math.max(1, Number(r.maxHp ?? r.maxHP) || 1);
            if (!isAlive(r)) {
                r.hp = Math.max(1, Math.floor(maxHp * 0.25));
            }
        }

        return this._scheduleTimer(() => {
            if (typeof onComplete === "function") {
                onComplete();
            }
        }, 3000);
    }

    triggerRiderFinisher(finisherData = {}, onComplete = null) {
        return this._scheduleTimer(() => {
            if (typeof onComplete === "function") {
                onComplete(finisherData);
            }
        }, 2000);
    }

    checkCombatOutcome() {
        const anyHeroAlive = this.party.some(isAlive);
        const anyFoeAlive = this.enemies.some(isAlive);

        if (!anyHeroAlive && !anyFoeAlive) return "draw";
        if (!anyFoeAlive) return "victory";
        if (!anyHeroAlive) return "defeat";
        return "ongoing";
    }

    prepareRoomEncounter(roomNode = {}, options = {}) {
        if (!this.encounterDirector || typeof this.encounterDirector.generateRoomEncounter !== "function") {
            throw new Error("EncounterDirector is not configured on GameDirector.");
        }
        const encounter = this.encounterDirector.generateRoomEncounter(roomNode, options);
        this.enemies = encounter.enemies;
        return encounter;
    }

    awardCombatXp(totalXpPool, benchedParty = [], benchShareRatio = 0.5) {
        if (!this.encounterDirector || typeof this.encounterDirector.distributeAdjustedEXP !== "function") {
            return { distributed: 0, recipients: [] };
        }
        return this.encounterDirector.distributeAdjustedEXP(
            totalXpPool,
            this.party,
            benchedParty,
            benchShareRatio
        );
    }
}