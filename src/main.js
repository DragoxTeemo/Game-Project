import { DialogueSystem } from "./dialogue/dialogue.js";
import { showTitleScreen } from "./UI/OpeningScreen.js";
import { storyDirector } from "./dialogue/storySession.js";
import {
    generateValidatedMacroMap,
    drawMacroMapVisual,
    generateMicroMap,
    drawMicroMapVisual
} from "./world/WorldGeneration.js";

let currentLevel = 1;

function getElements() {
    if (typeof document === "undefined") {
        return { canvas: null, ctx: null, statusText: null, macroBtn: null, microBtn: null };
    }
    const canvas = document.getElementById("mapCanvas");
    const ctx = canvas && typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
    const statusText = document.getElementById("statusText");
    const macroBtn = document.getElementById("macroBtn");
    const microBtn = document.getElementById("microBtn");
    return { canvas, ctx, statusText, macroBtn, microBtn };
}

function resolveNextLevel(requestedLevel) {
    if (typeof requestedLevel === "number" && Number.isFinite(requestedLevel)) {
        return Math.max(1, Math.min(99, Math.floor(requestedLevel)));
    }
    const next = currentLevel >= 99 ? 1 : currentLevel + 1;
    return next;
}

export function showMacro(levelOrNext) {
    const { canvas, ctx, statusText } = getElements();
    const targetLevel = resolveNextLevel(levelOrNext);
    currentLevel = targetLevel;

    const macro = generateValidatedMacroMap(targetLevel);
    if (canvas && ctx) {
        drawMacroMapVisual(macro, canvas, ctx);
    }

    if (DialogueSystem && typeof DialogueSystem.showAliceQuote === "function") {
        if (targetLevel >= 40) {
            DialogueSystem.showAliceQuote("level_40");
        } else if (typeof DialogueSystem.hide === "function") {
            DialogueSystem.hide();
        }
    }

    if (statusText) {
        const roomCount = macro?.allNodes?.size ?? 0;
        const isValid = Boolean(macro?.success);
        statusText.textContent = `Macro map (Level ${targetLevel} | Rooms: ${roomCount} | Valid: ${isValid})`;
    }

    return macro;
}

export function showMicro(width = 15, height = 15) {
    const { canvas, ctx, statusText } = getElements();
    const safeW = Math.max(4, Math.floor(Number(width) || 15));
    const safeH = Math.max(4, Math.floor(Number(height) || 15));
    const grid = generateMicroMap(safeW, safeH);

    if (canvas && ctx) {
        drawMicroMapVisual(grid, canvas, ctx);
    }

    if (statusText) {
        statusText.textContent = `Micro map (${safeW}x${safeH})`;
    }

    return grid;
}

export function initApp() {
    if (DialogueSystem && typeof DialogueSystem.init === "function") {
        DialogueSystem.init();
    }

    const { macroBtn, microBtn } = getElements();

    if (macroBtn) {
        macroBtn.addEventListener("click", () => {
            showMacro();
        });
    }

    if (microBtn) {
        microBtn.addEventListener("click", () => {
            showMicro(15, 15);
        });
    }

    showMacro(1);
}

initApp();

async function startNarrativeOpening() {
    const choice = await showTitleScreen({ hasSave: false });
    if (choice !== "new") return;
    await storyDirector.playOnce("intro_opening");
    await storyDirector.trigger("enterDungeon", { level: currentLevel });
}

startNarrativeOpening().catch(error => {
    console.error("Unable to start the opening story:", error);
    const { statusText } = getElements();
    if (statusText) statusText.textContent = "The story could not start. You can still explore the map.";
});
