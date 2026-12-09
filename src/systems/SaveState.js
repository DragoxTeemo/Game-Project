const SAVE_KEY = "between-worlds-save";
const LEGACY_STORY_KEY = "between-worlds-story";

function readSave() {
    try {
        return JSON.parse(localStorage.getItem(SAVE_KEY)) ?? {};
    } catch {
        return {};
    }
}

function writeSave(save) {
    try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch {
        // Browser storage may be disabled; the game remains usable for this session.
    }
}

export function loadStoryFlags() {
    const save = readSave();
    if (save.storyFlags && typeof save.storyFlags === "object") return save.storyFlags;
    try {
        return JSON.parse(localStorage.getItem(LEGACY_STORY_KEY)) ?? {};
    } catch {
        return {};
    }
}

export function saveStoryFlags(flags) {
    const save = readSave();
    save.storyFlags = flags && typeof flags === "object" ? flags : {};
    writeSave(save);
    try { localStorage.removeItem(LEGACY_STORY_KEY); } catch { /* storage can be disabled */ }
}

export function loadInventoryState() {
    const saved = readSave().inventory;
    return saved && typeof saved === "object" ? saved : null;
}

export function saveInventoryState(inventory) {
    const save = readSave();
    save.inventory = inventory;
    writeSave(save);
}

export function hasSavedGame() {
    const save = readSave();
    return Boolean(save.inventory || Object.keys(save.storyFlags ?? loadStoryFlags()).length);
}

export function clearSavedGame() {
    try {
        localStorage.removeItem(SAVE_KEY);
        localStorage.removeItem(LEGACY_STORY_KEY);
    } catch {
        // In-memory reset still works when storage is unavailable.
    }
}
