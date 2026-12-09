import { addReserve } from "../combat/weapons.js";

function toFiniteNonNegative(value, fallback = 0) {
    if (typeof value === "boolean" || value === null || value === undefined) {
        return fallback;
    }
    if (typeof value === "string" && value.trim() === "") {
        return fallback;
    }
    const num = Number(value);
    return Number.isFinite(num) && num >= 0 ? num : fallback;
}

function resolveUnitLevel(unit, fallback = 1) {
    if (!unit || typeof unit !== "object") return fallback;
    const raw = unit.level ?? unit.currentLevel ?? fallback;
    return Math.max(1, Math.floor(toFiniteNonNegative(raw, fallback)));
}

export class CraftingSystem {
    static getCraftingRecipes() {
        return {
            // Ammo Recipes
            RIFLE_AMMO: { type: "AMMO", name: "Rifle Rounds", baseYield: 8, scrapCost: 20, target: "RIFLE" },
            SHOTGUN_SHELL: { type: "AMMO", name: "Shotgun Shells", baseYield: 3, scrapCost: 35, target: "SHOTGUN" },

            // Food Recipes
            HEALING_STEW: {
                type: "FOOD",
                name: "Vitality Stew",
                scrapCost: 10,
                ingredientsRequired: { MUSHROOM: 2, HERB: 1 },
                effect: { hpHeal: 50 }
            }
        };
    }

    static getStarDiceSides(level) {
        const lvl = Math.max(1, Math.floor(toFiniteNonNegative(level, 1)));
        if (lvl >= 75) return 12;
        if (lvl >= 50) return 10;
        if (lvl >= 25) return 8;
        return 6;
    }

    /**
     * Universal crafting dispatcher handling both combat ammo and food recipes.
     */
    static executeCrafting(recipeKey, inventory, blazeArsenal = null, blazE = null, star = null) {
        const recipes = this.getCraftingRecipes();
        const recipe = recipes[recipeKey];

        if (!recipe) {
            return { success: false, message: "Unknown recipe." };
        }

        if (!inventory || typeof inventory !== "object") {
            return { success: false, message: "Missing inventory." };
        }

        const scrapCost = Math.max(0, toFiniteNonNegative(recipe.scrapCost, 0));
        const currentScrap = toFiniteNonNegative(inventory.scrap, 0);
        if (currentScrap < scrapCost) {
            return { success: false, message: "Not enough scrap." };
        }

        const ingredientsMap = inventory.ingredients && typeof inventory.ingredients === "object"
            ? inventory.ingredients
            : {};

        if (recipe.ingredientsRequired && typeof recipe.ingredientsRequired === "object") {
            for (const [item, qty] of Object.entries(recipe.ingredientsRequired)) {
                const requiredQty = Math.max(0, toFiniteNonNegative(qty, 0));
                const availableQty = toFiniteNonNegative(ingredientsMap[item], 0);
                if (availableQty < requiredQty) {
                    return { success: false, message: `Missing ingredient: ${item}` };
                }
            }
        }

        inventory.scrap = Math.max(0, currentScrap - scrapCost);
        if (recipe.ingredientsRequired && typeof recipe.ingredientsRequired === "object") {
            for (const [item, qty] of Object.entries(recipe.ingredientsRequired)) {
                const requiredQty = Math.max(0, toFiniteNonNegative(qty, 0));
                if (typeof inventory.consumeIngredient === "function") {
                    inventory.consumeIngredient(item, requiredQty);
                } else {
                    ingredientsMap[item] = Math.max(0, toFiniteNonNegative(ingredientsMap[item], 0) - requiredQty);
                }
            }
        }

        if (recipe.type === "AMMO") {
            const blazeLevel = resolveUnitLevel(blazE, 1);
            const starLevel = resolveUnitLevel(star, 1);
            const baseYield = Math.max(1, Math.floor(toFiniteNonNegative(recipe.baseYield, 1)));

            const blazeBonus = Math.floor(blazeLevel / 10);
            const diceSides = this.getStarDiceSides(starLevel);
            const starRoll = Math.floor(Math.random() * diceSides) + 1;
            const starBonus = Math.floor(starRoll / 3);
            const totalYield = Math.max(1, baseYield + blazeBonus + starBonus);

            if (!inventory.ammo || typeof inventory.ammo !== "object") {
                inventory.ammo = {};
            }
            const equippedFirearm = blazeArsenal && typeof blazeArsenal === "object"
                ? blazeArsenal[recipe.target]
                : null;
            if (equippedFirearm) {
                addReserve(equippedFirearm, totalYield);
                // The inventory counter is the canonical usable reserve for the bound weapon.
                inventory.ammo[recipe.target] = toFiniteNonNegative(equippedFirearm.reserve, 0);
            } else {
                inventory.ammo[recipe.target] = toFiniteNonNegative(inventory.ammo[recipe.target], 0) + totalYield;
            }
            inventory.save?.();

            return {
                success: true,
                type: "AMMO",
                yielded: totalYield,
                breakdown: {
                    base: baseYield,
                    blazeAdded: blazeBonus,
                    diceUsed: `d${diceSides}`,
                    starRoll,
                    starAdded: starBonus
                }
            };
        }

        if (recipe.type === "FOOD") {
            if (!Array.isArray(inventory.items)) {
                inventory.items = [];
            }
            inventory.items.push({
                id: recipeKey,
                name: recipe.name,
                type: "FOOD",
                effect: recipe.effect ?? null
            });
            inventory.save?.();

            return {
                success: true,
                type: "FOOD",
                message: `Successfully cooked ${recipe.name}!`
            };
        }

        return { success: false, message: "Invalid recipe type." };
    }
}
