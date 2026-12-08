function toFiniteNumber(value, fallback = 0) {
    if (typeof value === "boolean" || value === null || value === undefined) {
        return fallback;
    }
    if (typeof value === "string" && value.trim() === "") {
        return fallback;
    }
    const num = Number(value);
    return Number.isFinite(num) ? num : fallback;
}

function roundToTwoDecimals(value) {
    const safe = toFiniteNumber(value, 0);
    if (safe <= 0) return 0;
    return Math.round(safe * 100) / 100;
}

export class CookingSystem {
    constructor(recipes = {}) {
        this.recipes = recipes && typeof recipes === "object" ? recipes : {};
        this.unlockedRecipes = new Set();
    }

    unlockRecipe(recipeName) {
        if (typeof recipeName !== "string" || !recipeName.trim()) {
            return false;
        }
        this.unlockedRecipes.add(recipeName.trim());
        return true;
    }

    hasRecipe(recipeName) {
        if (typeof recipeName !== "string" || !recipeName.trim()) {
            return false;
        }
        const key = recipeName.trim();
        return this.unlockedRecipes.has(key) || Object.prototype.hasOwnProperty.call(this.recipes, key);
    }

    computeCombinedHealing(recipe = {}, bonusHealing = 0, multiplier = 1) {
        const base = Math.max(0, toFiniteNumber(recipe?.baseHealing ?? recipe?.healing, 0));
        const bonus = Math.max(0, toFiniteNumber(bonusHealing, 0));
        const mult = Math.max(0, toFiniteNumber(multiplier, 1));
        const rawCombined = (base + bonus) * mult;
        return roundToTwoDecimals(rawCombined);
    }

    cook(recipeOrName, inventory = null, options = {}) {
        const recipe = typeof recipeOrName === "string"
            ? this.recipes[recipeOrName]
            : recipeOrName;

        if (!recipe || typeof recipe !== "object") {
            return {
                success: false,
                reason: "invalid_recipe",
                combinedHealing: 0,
                item: null
            };
        }

        const ingredients = Array.isArray(recipe.ingredients) ? recipe.ingredients : [];

        if (inventory && ingredients.length > 0) {
            for (const ing of ingredients) {
                if (!ing) continue;
                const itemId = typeof ing === "string" ? ing : ing.id ?? ing.itemId ?? ing.name;
                const qty = Math.max(1, Math.floor(toFiniteNumber(typeof ing === "object" ? ing.quantity ?? ing.count : 1, 1)));
                if (!itemId) continue;

                const hasItem = typeof inventory.hasItem === "function"
                    ? inventory.hasItem(itemId, qty)
                    : typeof inventory.getQuantity === "function"
                        ? inventory.getQuantity(itemId) >= qty
                        : true;

                if (!hasItem) {
                    return {
                        success: false,
                        reason: "missing_ingredients",
                        missingItem: itemId,
                        combinedHealing: 0,
                        item: null
                    };
                }
            }

            for (const ing of ingredients) {
                if (!ing) continue;
                const itemId = typeof ing === "string" ? ing : ing.id ?? ing.itemId ?? ing.name;
                const qty = Math.max(1, Math.floor(toFiniteNumber(typeof ing === "object" ? ing.quantity ?? ing.count : 1, 1)));
                if (!itemId) continue;

                if (typeof inventory.removeItem === "function") {
                    inventory.removeItem(itemId, qty);
                } else if (typeof inventory.consumeItem === "function") {
                    inventory.consumeItem(itemId, qty);
                }
            }
        }

        const combinedHealing = this.computeCombinedHealing(
            recipe,
            options.bonusHealing ?? 0,
            options.multiplier ?? 1
        );

        const cookedItem = {
            id: recipe.id ?? recipe.name ?? "cooked_meal",
            name: recipe.name ?? "Cooked Meal",
            type: "consumable",
            healing: combinedHealing,
            buff: recipe.buff ?? null
        };

        if (inventory && typeof inventory.addItem === "function") {
            inventory.addItem(cookedItem, 1);
        }

        return {
            success: true,
            combinedHealing,
            item: cookedItem
        };
    }
}