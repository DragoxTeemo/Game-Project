import { isAlive } from "../data/UnitState.js";

function resolveDefaultWeapon(actor) {
    if (!actor || typeof actor !== "object") return null;
    if (actor.weapon && typeof actor.weapon === "object") return actor.weapon;
    if (actor.activeWeapon && typeof actor.activeWeapon === "object") return actor.activeWeapon;
    if (Array.isArray(actor.loadout?.weapons)) {
        return actor.loadout.weapons.find(w => w && typeof w === "object") ?? null;
    }
    return null;
}

function resolveDefaultTarget(enemies = []) {
    if (!Array.isArray(enemies)) return null;
    return enemies.find(unit => unit && isAlive(unit)) ?? enemies[0] ?? null;
}

export class UIController {
    constructor(gameDirector) {
        this.gameDirector = gameDirector ?? null;
        this._promptAbortController = null;
    }

    _resetPromptListeners() {
        if (this._promptAbortController) {
            this._promptAbortController.abort();
            this._promptAbortController = null;
        }
    }

    promptPlayerAction(actor, grid, enemies = [], selectionOverride = {}) {
        this._resetPromptListeners();

        const actorName = actor?.name ?? actor?.id ?? "Rider";
        console.log(`Waiting for player input for ${actorName}`);

        const attackBtn = typeof document !== "undefined"
            ? document.getElementById("attack-btn")
            : null;

        if (!attackBtn) {
            return Promise.resolve(null);
        }

        const abortController = new AbortController();
        this._promptAbortController = abortController;

        return new Promise((resolve) => {
            const handleClick = async () => {
                if (abortController.signal.aborted) return;

                const selectedWeapon = selectionOverride.weapon ?? resolveDefaultWeapon(actor);
                const chosenTarget = selectionOverride.target ?? resolveDefaultTarget(enemies);
                const extraParams = {
                    rounds: selectionOverride.rounds ?? 1,
                    mode: selectionOverride.mode ?? "fire",
                    moveTo: selectionOverride.moveTo ?? null,
                    aimDirection: selectionOverride.aimDirection ?? null
                };

                this._resetPromptListeners();

                const inputManager = this.gameDirector?.inputManager;
                if (!inputManager || typeof inputManager.resolvePlayerTurn !== "function") {
                    resolve({
                        item: selectedWeapon,
                        target: chosenTarget,
                        ...extraParams
                    });
                    return;
                }

                try {
                    const result = await inputManager.resolvePlayerTurn(
                        actor,
                        selectedWeapon,
                        chosenTarget,
                        grid,
                        enemies,
                        extraParams
                    );
                    resolve(result);
                } catch (err) {
                    console.error("Failed to resolve player turn:", err);
                    resolve(null);
                }
            };

            attackBtn.addEventListener("click", handleClick, {
                once: true,
                signal: abortController.signal
            });
        });
    }
}