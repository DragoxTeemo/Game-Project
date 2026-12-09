import { buildPlayerAction } from "./TurnInput.js";

export class PlayerInputManager {
    constructor() {
        this.pendingAction = null;
        this.isWaitingForInput = false;
        this._activeResolution = Promise.resolve();
    }

    queueAction(actionPayload) {
        this.pendingAction = actionPayload && typeof actionPayload === "object" ? actionPayload : null;
        return this.pendingAction;
    }

    /**
     * Triggered by the UI when the player clicks an action button and selects a target.
     * Serializes concurrent calls and guarantees `isWaitingForInput` resets on error.
     */
    resolvePlayerTurn(actor, weapon, target, grid, enemies, extraParams = {}) {
        const runTurnResolution = async () => {
            this.isWaitingForInput = true;
            try {
                // Awaits minigames (slider, timing, spam) and builds the action payload.
                const actionPayload = await buildPlayerAction(
                    actor,
                    weapon,
                    target,
                    grid,
                    enemies,
                    extraParams
                );
                if (actionPayload) {
                    this.pendingAction = actionPayload;
                }
                return actionPayload;
            } finally {
                this.isWaitingForInput = false;
            }
        };

        const queuedPromise = this._activeResolution.then(runTurnResolution, runTurnResolution);
        this._activeResolution = queuedPromise.catch(() => {});
        return queuedPromise;
    }

    /**
     * Consumes and clears the queued action when GameDirector polls for it.
     */
    consumeAction() {
        const action = this.pendingAction;
        this.pendingAction = null;
        return action;
    }
}
