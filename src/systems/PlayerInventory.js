function toPositiveFiniteNumber(value, fallback = NaN) {
    if (typeof value === "boolean" || value === null || value === undefined) {
        return fallback;
    }
    if (typeof value === "string" && value.trim() === "") {
        return fallback;
    }
    const num = Number(value);
    return Number.isFinite(num) && num > 0 ? num : fallback;
}

export const PlayerInventory = {
    scrap: 0,
    recipes: [],
    items: [],
    ammo: {
        RIFLE: 0,
        SHOTGUN: 0
    },
    ingredients: {
        // Common ingredients: POTATO, RICE, FISH, MEAT, ONION, MILK, MUSHROOM, HERB
    },

    unlockRecipes(recipeName) {
        if (typeof recipeName !== "string" || !recipeName.trim()) {
            return false;
        }
        const cleanName = recipeName.trim();
        if (!this.recipes.includes(cleanName)) {
            this.recipes.push(cleanName);
            return true;
        }
        return false;
    },

    addScrap(amount) {
        const qty = toPositiveFiniteNumber(amount, NaN);
        if (!Number.isFinite(qty)) {
            return false;
        }
        const currentScrap = Number.isFinite(Number(this.scrap)) ? Math.max(0, Number(this.scrap)) : 0;
        this.scrap = currentScrap + qty;
        return true;
    },

    addIngredient(itemKey, quantity = 1) {
        if (typeof itemKey !== "string" || !itemKey.trim()) {
            return false;
        }
        const qty = toPositiveFiniteNumber(quantity, NaN);
        if (!Number.isFinite(qty)) {
            return false;
        }
        const key = itemKey.trim();
        const currentQty = Number.isFinite(Number(this.ingredients[key]))
            ? Math.max(0, Number(this.ingredients[key]))
            : 0;
        this.ingredients[key] = currentQty + qty;
        return true;
    },

    consumeIngredient(itemKey, quantity = 1) {
        if (typeof itemKey !== "string" || !itemKey.trim()) {
            return false;
        }
        const qty = toPositiveFiniteNumber(quantity, NaN);
        if (!Number.isFinite(qty)) {
            return false;
        }
        const key = itemKey.trim();
        const currentQty = Number.isFinite(Number(this.ingredients[key]))
            ? Math.max(0, Number(this.ingredients[key]))
            : 0;
        if (currentQty < qty) {
            return false;
        }
        this.ingredients[key] = Math.max(0, currentQty - qty);
        return true;
    }
};