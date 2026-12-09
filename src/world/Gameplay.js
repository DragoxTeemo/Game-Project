import { GameDirector } from "../core/GameDirector.js";
import { PlayerControl } from "../core/PlayerControl.js";

/** Creates the map exploration session consumed by WorldGeneration's micro-map view. */
export function createGameplaySession(riderKeys = [], controllerOptions = {}) {
    const director = new GameDirector();
    director.initializeParty(riderKeys);
    const controller = new PlayerControl(director, controllerOptions);
    return { director, controller };
}
