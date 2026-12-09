import { GameDirector } from "../core/GameDirector.js";
import { PlayerControl } from "../core/PlayerControl.js";
import { storyDirector } from "../dialogue/storySession.js";

let activeGameplaySession = null;

/** Creates the map exploration session consumed by WorldGeneration's micro-map view. */
export function createGameplaySession(riderKeys = [], controllerOptions = {}) {
    const director = new GameDirector({ storyDirector });
    director.initializeParty(riderKeys);
    const controller = new PlayerControl(director, controllerOptions);
    activeGameplaySession = { director, controller };
    return activeGameplaySession;
}

export function getActiveGameplaySession() {
    return activeGameplaySession;
}
