import { loadInventoryState, saveInventoryState } from "./SaveState.js";

function toPositiveFiniteNumber(value, fallback = NaN) {
    if (typeof value === "boolean" || value === null || value === undefined) return fallback;
    if (typeof value === "string" && value.trim() === "") return fallback;
    const num = Number(value);
    return Number.isFinite(num) && num > 0 ? num : fallback;
}

const DEFAULT_STATE = Object.freeze({
    scrap: 0,
    recipes: [],
    items: [],
    ammo: { RIFLE: 60, SHOTGUN: 12 },
    magazines: { RIFLE: 30, SHOTGUN: 6 },
    equippedFirearms: { BLAZE: "RIFLE" },
    ingredients: {},
    starterSuppliesGranted: false,
});

function copyState(state = {}) {
    return {
        scrap: Math.max(0, Number(state.scrap) || 0),
        recipes: Array.isArray(state.recipes) ? [...state.recipes] : [],
        items: Array.isArray(state.items) ? state.items.map(item => item && typeof item === "object" ? { ...item } : item) : [],
        ammo: { ...DEFAULT_STATE.ammo, ...(state.ammo && typeof state.ammo === "object" ? state.ammo : {}) },
        magazines: { ...DEFAULT_STATE.magazines, ...(state.magazines && typeof state.magazines === "object" ? state.magazines : {}) },
        equippedFirearms: { ...DEFAULT_STATE.equippedFirearms, ...(state.equippedFirearms && typeof state.equippedFirearms === "object" ? state.equippedFirearms : {}) },
        ingredients: state.ingredients && typeof state.ingredients === "object" ? { ...state.ingredients } : {},
        starterSuppliesGranted: state.starterSuppliesGranted === true,
    };
}

const initialState = copyState(loadInventoryState() ?? DEFAULT_STATE);

export const PlayerInventory = {
    ...initialState,

    save() {
        saveInventoryState(copyState(this));
        if (typeof window !== "undefined") window.dispatchEvent(new Event("inventorychange"));
    },

    reset() {
        Object.assign(this, copyState(DEFAULT_STATE));
        this.save();
    },

    grantStarterSupplies() {
        if (this.starterSuppliesGranted) return false;
        this.scrap += 65;
        this.addIngredient("MUSHROOM", 2);
        this.addIngredient("HERB", 1);
        this.starterSuppliesGranted = true;
        this.save();
        return true;
    },

    unlockRecipes(recipeName) {
        if (typeof recipeName !== "string" || !recipeName.trim()) return false;
        const cleanName = recipeName.trim();
        if (this.recipes.includes(cleanName)) return false;
        this.recipes.push(cleanName);
        this.save();
        return true;
    },

    addScrap(amount) {
        const qty = toPositiveFiniteNumber(amount, NaN);
        if (!Number.isFinite(qty)) return false;
        this.scrap = Math.max(0, Number(this.scrap) || 0) + qty;
        this.save();
        return true;
    },

    addIngredient(itemKey, quantity = 1) {
        if (typeof itemKey !== "string" || !itemKey.trim()) return false;
        const qty = toPositiveFiniteNumber(quantity, NaN);
        if (!Number.isFinite(qty)) return false;
        const key = itemKey.trim();
        this.ingredients[key] = Math.max(0, Number(this.ingredients[key]) || 0) + qty;
        this.save();
        return true;
    },

    consumeIngredient(itemKey, quantity = 1) {
        if (typeof itemKey !== "string" || !itemKey.trim()) return false;
        const qty = toPositiveFiniteNumber(quantity, NaN);
        if (!Number.isFinite(qty)) return false;
        const key = itemKey.trim();
        const current = Math.max(0, Number(this.ingredients[key]) || 0);
        if (current < qty) return false;
        this.ingredients[key] = current - qty;
        this.save();
        return true;
    },

    getQuantity(itemId) {
        if (typeof itemId !== "string") return 0;
        const item = this.items.find(entry => entry && (entry.id === itemId || entry.name === itemId));
        return item ? Math.max(0, Number(item.quantity ?? 1) || 0) : 0;
    },

    hasItem(itemId, quantity = 1) {
        return this.getQuantity(itemId) >= Math.max(0, Number(quantity) || 0);
    },

    addItem(item, quantity = 1) {
        if (!item || typeof item !== "object") return false;
        const amount = toPositiveFiniteNumber(quantity, NaN);
        if (!Number.isFinite(amount)) return false;
        const id = item.id ?? item.name;
        const existing = this.items.find(entry => entry && (entry.id ?? entry.name) === id);
        if (existing) existing.quantity = (Number(existing.quantity) || 1) + amount;
        else this.items.push({ ...item, quantity: amount });
        this.save();
        return true;
    },

    removeItem(itemId, quantity = 1) {
        const amount = toPositiveFiniteNumber(quantity, NaN);
        if (!Number.isFinite(amount) || !this.hasItem(itemId, amount)) return false;
        const index = this.items.findIndex(entry => entry && (entry.id === itemId || entry.name === itemId));
        const item = this.items[index];
        const remaining = (Number(item.quantity) || 1) - amount;
        if (remaining > 0) item.quantity = remaining;
        else this.items.splice(index, 1);
        this.save();
        return true;
    },

    setEquippedFirearm(characterKey, firearmKey) {
        if (!characterKey || !firearmKey) return false;
        this.equippedFirearms[String(characterKey).toUpperCase()] = String(firearmKey).toUpperCase();
        this.save();
        return true;
    },

    setMagazine(firearmKey, value) {
        const mag = Math.max(0, Math.floor(Number(value) || 0));
        this.magazines[String(firearmKey).toUpperCase()] = mag;
        this.save();
    },

    setReserve(firearmKey, value) {
        const reserve = Math.max(0, Math.floor(Number(value) || 0));
        this.ammo[String(firearmKey).toUpperCase()] = reserve;
        this.save();
    },
};
