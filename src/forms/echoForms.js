import { Elements } from "../data/elements.js";
import { MiniGameSystem } from "../combat/minigame.js";

const ECHO_COMBAT_ELEMENTS = Object.freeze([
    Elements.FIRE.name,
    Elements.ICE.name,
    Elements.WIND.name,
    Elements.LIGHTNING.name
]);

function invokeSlider(arg1, arg2) {
    if (arg1 && typeof arg1 === "object" && !Array.isArray(arg1) && typeof arg1.onComplete === "function") {
        return MiniGameSystem.runSliderMiniGame(arg1.container ?? null, arg1.onComplete);
    }
    return MiniGameSystem.runSliderMiniGame(arg1 ?? null, arg2);
}

function invokeRng(arg1, arg2) {
    if (arg1 && typeof arg1 === "object" && !Array.isArray(arg1)) {
        return MiniGameSystem.runRNGHitCheck(arg1.accuracy ?? 85, Boolean(arg1.isCovered));
    }
    return MiniGameSystem.runRNGHitCheck(arg1 ?? 85, Boolean(arg2));
}

function invokeTiming(arg1, tStart, tEnd, pStart, pEnd) {
    if (arg1 && typeof arg1 === "object" && !Array.isArray(arg1)) {
        return MiniGameSystem.resolveTimingBar(
            arg1.position ?? arg1.pos ?? 50,
            arg1.tStart ?? 40,
            arg1.tEnd ?? 60,
            arg1.pStart ?? 20,
            arg1.pEnd ?? 80
        );
    }
    return MiniGameSystem.resolveTimingBar(arg1 ?? 50, tStart ?? 40, tEnd ?? 60, pStart ?? 20, pEnd ?? 80);
}

function invokeSpam(arg1, arg2) {
    if (arg1 && typeof arg1 === "object" && !Array.isArray(arg1)) {
        return MiniGameSystem.runSpamClick(arg1.clicks ?? 0, arg1.target ?? 12);
    }
    return MiniGameSystem.runSpamClick(arg1 ?? 0, arg2 ?? 12);
}

export const EchoForms = {
    BASE: {
        formName: "Base Form",
        elements: Elements.PHYSICAL.name,
        allowedElements: [], // Base form lacks elemental selection
        statWeight: { strength: 1.0, defense: 1.0, magic: 1.0, ward: 1.0, speed: 1.0 },
        minigameType: null,
        executeMiniGame: null
    },
    BLADE: {
        formName: "Blade Form",
        elements: Elements.PHYSICAL.name,
        allowedElements: [...ECHO_COMBAT_ELEMENTS],
        statWeight: { strength: 1.3, defense: 1.2, magic: 0.5, ward: 0.9, speed: 0.6 },
        minigameType: "SLIDER",
        executeMiniGame: invokeSlider
    },
    RANGE: {
        formName: "Range Form",
        elements: Elements.PHYSICAL.name,
        allowedElements: [...ECHO_COMBAT_ELEMENTS],
        statWeight: { strength: 0.8, defense: 1.1, magic: 0.7, ward: 1.1, speed: 0.8 },
        minigameType: "RNG",
        executeMiniGame: invokeRng
    },
    FLOW: {
        formName: "Flow Form",
        elements: Elements.PHYSICAL.name,
        allowedElements: [...ECHO_COMBAT_ELEMENTS],
        statWeight: { strength: 0.6, defense: 0.7, magic: 1.3, ward: 0.9, speed: 1.0 },
        minigameType: "TIMING",
        executeMiniGame: invokeTiming
    },
    SPEED: {
        formName: "Speed Form",
        elements: Elements.PHYSICAL.name,
        allowedElements: [...ECHO_COMBAT_ELEMENTS],
        statWeight: { strength: 0.9, defense: 0.8, magic: 0.7, ward: 0.8, speed: 1.3 },
        minigameType: "SPAM",
        executeMiniGame: invokeSpam
    }
};
