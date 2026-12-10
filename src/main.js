import { DialogueSystem } from "./dialogue/dialogue.js";
import { showTitleScreen } from "./UI/OpeningScreen.js";
import { storyDirector } from "./dialogue/storySession.js";
import { PlayerInventory } from "./systems/PlayerInventory.js";
import { CraftingSystem } from "./systems/craftingsystem.js";
import { hasSavedGame } from "./systems/SaveState.js";
import { blazeArsenal } from "./combat/Loadout.js";
import { createGameplaySession, getActiveGameplaySession } from "./world/Gameplay.js";
import { generateValidatedMacroMap, drawMacroMapVisual, generateMicroMap, createMicroMapGameplaySession } from "./world/WorldGeneration.js";

let currentLevel = 1;
const gameplay = createGameplaySession(["ECHO", "ACE", "BLAZE", "ROSE", "STRIKE", "STAR"]);
const inventory = PlayerInventory;
const hasSaveOnLaunch = hasSavedGame();
inventory.grantStarterSupplies();
const getGameplayDirector = () => (getActiveGameplaySession() ?? gameplay).director;

function getElements() {
    if (typeof document === "undefined") {
        return { canvas: null, ctx: null, statusText: null, macroBtn: null, microBtn: null, endTurnBtn: null };
    }
    const canvas = document.getElementById("mapCanvas");
    const ctx = canvas && typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
    const statusText = document.getElementById("statusText");
    const macroBtn = document.getElementById("macroBtn");
    const microBtn = document.getElementById("microBtn");
    const endTurnBtn = document.getElementById("endTurnBtn");
    return { canvas, ctx, statusText, macroBtn, microBtn, endTurnBtn };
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
    getActiveGameplaySession()?.controller.detach();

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
        statusText.textContent = `Macro map (Level ${targetLevel} | Rooms: ${roomCount} | Valid: ${isValid}). Select Explore Micro to move.`;
    }
    const endTurnBtn = document.getElementById("endTurnBtn");
    if (endTurnBtn) endTurnBtn.hidden = true;
    document.getElementById("macroBtn")?.setAttribute("aria-pressed", "true");
    document.getElementById("microBtn")?.setAttribute("aria-pressed", "false");

    return macro;
}

export function showMicro(width = 15, height = 15) {
    const { canvas, ctx, statusText } = getElements();
    const safeW = Math.max(4, Math.floor(Number(width) || 15));
    const safeH = Math.max(4, Math.floor(Number(height) || 15));
    const oldSession = getActiveGameplaySession();
    oldSession?.controller.detach();
    const grid = generateMicroMap(safeW, safeH);
    const session = createMicroMapGameplaySession(["ECHO", "ACE", "BLAZE", "ROSE", "STRIKE", "STAR"], grid, { targetCanvas: canvas, targetCtx: ctx });
    session.controller.attach();
    if (statusText) statusText.textContent = `Micro map (${safeW}x${safeH}). WASD move on your turn; Space/End Turn cycles Riders; E triggers a random encounter. Spawners are magenta, safehouse is green.`;
    const endTurnBtn = document.getElementById("endTurnBtn");
    if (endTurnBtn) endTurnBtn.hidden = false;
    document.getElementById("macroBtn")?.setAttribute("aria-pressed", "false");
    document.getElementById("microBtn")?.setAttribute("aria-pressed", "true");

    return grid;
}

export function initApp() {
    if (DialogueSystem && typeof DialogueSystem.init === "function") {
        DialogueSystem.init();
    }

    const { macroBtn, microBtn, endTurnBtn } = getElements();
    const inventoryStatus = document.getElementById("inventoryStatus");
    let inventoryMessage = "Starter supplies ready.";
    let lastInventoryAnnouncement = "";
    const report = message => { if (inventoryStatus) inventoryStatus.textContent = message; };
    const showInventory = message => {
        inventoryMessage = message;
        const foods = inventory.items.filter(item => item?.type === "FOOD").reduce((sum, item) => sum + (Number(item.quantity) || 1), 0);
        const announcement = `${message} Scrap: ${inventory.scrap}. Ingredients: ${Object.entries(inventory.ingredients).map(([key, qty]) => `${key} ${qty}`).join(", ") || "none"}. Food: ${foods}. Rifle: ${blazeArsenal.RIFLE.mag}/${blazeArsenal.RIFLE.magSize} magazine, ${blazeArsenal.RIFLE.reserve} reserve. Shotgun: ${blazeArsenal.SHOTGUN.mag}/${blazeArsenal.SHOTGUN.magSize} magazine, ${blazeArsenal.SHOTGUN.reserve} reserve.`;
        if (announcement !== lastInventoryAnnouncement) report(announcement);
        lastInventoryAnnouncement = announcement;
    };
    let inventoryRefreshQueued = false;
    window.addEventListener("inventorychange", () => {
        if (inventoryRefreshQueued) return;
        inventoryRefreshQueued = true;
        queueMicrotask(() => {
            inventoryRefreshQueued = false;
            showInventory(inventoryMessage);
        });
    });
    const craft = recipe => {
        const result = CraftingSystem.executeCrafting(recipe, inventory, blazeArsenal,
            getGameplayDirector().party.find(member => member.codename === "BlazE"),
            getGameplayDirector().party.find(member => member.codename === "Star"));
        showInventory(result.success ? (result.type === "AMMO" ? `Crafted ${result.yielded} rounds.` : result.message) : result.message);
    };
    document.getElementById("rifleAmmoBtn")?.addEventListener("click", () => craft("RIFLE_AMMO"));
    document.getElementById("shotgunAmmoBtn")?.addEventListener("click", () => craft("SHOTGUN_SHELL"));
    document.getElementById("stewBtn")?.addEventListener("click", () => craft("HEALING_STEW"));
    document.getElementById("useFoodBtn")?.addEventListener("click", () => {
        const food = inventory.items.find(item => item?.type === "FOOD");
        if (!food || !inventory.removeItem(food.id, 1)) return showInventory("No healing food available.");
        const healing = Number(food.effect?.hpHeal ?? food.healing ?? 0) || 0;
        getGameplayDirector().party.forEach(member => { member.hp = Math.min(member.maxHp, member.hp + healing); });
        showInventory(`Used ${food.name}; the party recovered up to ${healing} HP each.`);
    });
    document.getElementById("restBtn")?.addEventListener("click", async () => {
        if (storyDirector.playing) return;
        const director = getGameplayDirector();
        director.party.forEach(member => { member.hp = Math.min(member.maxHp, member.hp + Math.ceil(member.maxHp * 0.2)); });
        showInventory("The party rested and recovered 20% HP.");
        try {
            await storyDirector.trigger("campfire", { level: director.currentGroupLevel, party: director.party });
        } catch (error) {
            console.error("Campfire story failed:", error);
            report("Rest complete, but the campfire scene could not be opened.");
        }
    });
    showInventory("Starter supplies ready.");

    if (macroBtn) {
        macroBtn.addEventListener("click", () => {
            showMacro(currentLevel);
        });
    }

    if (microBtn) {
        microBtn.addEventListener("click", () => {
            showMicro(15, 15);
        });
    }

    endTurnBtn?.addEventListener("click", () => getActiveGameplaySession()?.controller.endTurn());

    window.addEventListener("keydown", event => {
        if (event.target?.closest?.("input, textarea, select, [contenteditable='true']")) return;
        if (event.repeat) return;
        const code = event.code;
        const digit = code.startsWith("Numpad") ? code.slice(-1) : (code.startsWith("Digit") ? code.slice(-1) : "");
        if (!["1", "2", "3"].includes(digit)) return;
        event.preventDefault();
        const controller = getActiveGameplaySession()?.controller;
        const director = getGameplayDirector();
        if (!controller || !director) return;
        if (digit === "1") {
            if (director.gameState === "MAP_EXPLORATION") controller.startEncounter?.(controller.player, "debug");
            if (director.gameState === "COMBAT") director.resolveCombatVictory();
        } else if (digit === "2") {
            if (director.gameState === "MAP_EXPLORATION") controller.startEncounter?.(controller.player, "debug");
            if (director.gameState === "COMBAT") {
                director.party.forEach(member => { member.hp = 0; member.isDefeated = true; });
                director.triggerRescueCutscene();
                director.refreshCombatHUD?.();
            }
        } else {
            controller.enterSafehouse?.();
            const { endTurnBtn } = getElements();
            if (endTurnBtn) endTurnBtn.hidden = false;
        }
    });

    // Generate both map views immediately, then leave the playable micro map visible.
    showMacro(1);
    showMicro(15, 15);
}

initApp();

async function startNarrativeOpening() {
    const choice = await showTitleScreen({ hasSave: hasSaveOnLaunch });
    if (choice === "continue") return;
    storyDirector.reset();
    inventory.reset();
    inventory.grantStarterSupplies();
    await storyDirector.playOnce("intro_opening");
    await storyDirector.trigger("enterDungeon", { level: currentLevel });
}

startNarrativeOpening().catch(error => {
    console.error("Unable to start the opening story:", error);
    const { statusText } = getElements();
    if (statusText) statusText.textContent = "The story could not start. You can still explore the map.";
});
