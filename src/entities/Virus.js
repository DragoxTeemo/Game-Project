import { FoeArchetypes, FoeTiers, MasterFoeRegistry } from "../data/foeConfig.js";
import { FoeAIController } from "../combat/FoeAI.js";
import { unitMovePoints } from "../combat/Pathfinding.js";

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

function normalizeElementList(elementsInput) {
    if (!elementsInput) return [];
    const list = Array.isArray(elementsInput) ? elementsInput : [elementsInput];
    const names = [];
    for (const item of list) {
        if (!item) continue;
        if (typeof item === "string" && item.trim()) {
            names.push(item.trim());
        } else if (typeof item === "object" && typeof item.name === "string" && item.name.trim()) {
            names.push(item.name.trim());
        }
    }
    return names;
}

export class Virus {
    constructor(title, archetype, tier, groupLevel) {
        this.title = title;
        this.archetype = archetype;
        this.tier = tier;
        this.level = this.calculateScaledLevel(groupLevel, tier);

        this.faction = "villain";
        this.facing = "front";
        this.isDefeated = false;
        this.isImmuneToMud = false;
        this.x = 0; // tile coordinates, set by placeUnits()
        this.y = 0;

        this.applyArchetypeScaling();
        this.applyElementalProfile();
        this.xpReward = this.calculateStaticXpReward();
    }

    get movePoints() { return unitMovePoints(this); }

    calculateScaledLevel(groupLevel, tier) {
        const safeGroupLevel = Math.max(1, Math.floor(toFiniteNonNegative(groupLevel, 1)));
        const tierBonus = {
            [FoeTiers.RED]: 0,
            [FoeTiers.BLUE]: Math.floor(safeGroupLevel * 0.2),
            [FoeTiers.BLACK]: Math.floor(safeGroupLevel * 0.3),
            [FoeTiers.SILVER]: Math.floor(safeGroupLevel * 0.5)
        }[tier] || 0;
        return Math.min(99, Math.max(1, safeGroupLevel + tierBonus));
    }

    _tierData() {
        const entry = MasterFoeRegistry[this.archetype] || MasterFoeRegistry[FoeArchetypes.VIRION];
        const tiers = entry?.tiers || {};
        return { entry, tierData: tiers[this.tier] || tiers[FoeTiers.RED] || {} };
    }

    applyArchetypeScaling() {
        const { entry, tierData } = this._tierData();
        const mod = entry?.baseStats || { hp: 1, str: 1, def: 1, mag: 1, wrd: 1, spd: 1 };
        const m = toFiniteNonNegative(tierData?.tierMult, 1.0);
        this.maxHp = Math.max(1, Math.floor((30 + this.level * 5.5) * toFiniteNonNegative(mod.hp, 1) * m));
        this.maxHP = this.maxHp; // legacy alias; remove once nothing reads it
        this.hp = this.maxHp;
        this.strength = Math.max(1, Math.floor((4 + this.level * 0.55) * toFiniteNonNegative(mod.str, 1) * m));
        this.defense  = Math.max(1, Math.floor((4 + this.level * 0.50) * toFiniteNonNegative(mod.def, 1) * m));
        this.magic    = Math.max(1, Math.floor((4 + this.level * 0.50) * toFiniteNonNegative(mod.mag, 1) * m));
        this.ward     = Math.max(1, Math.floor((4 + this.level * 0.45) * toFiniteNonNegative(mod.wrd, 1) * m));
        this.speed    = Math.max(1, Math.floor((5 + this.level * 0.60) * toFiniteNonNegative(mod.spd, 1) * m));
    }

    calculateStaticXpReward() {
        const { tierData } = this._tierData();
        const mult = {
            [FoeArchetypes.VIRION]: 1.0,
            [FoeArchetypes.AIRBORNE]: 1.2,
            [FoeArchetypes.CYTOPATH]: 1.5
        }[this.archetype] || 1.0;

        let minXp = toFiniteNonNegative(tierData?.xpMin, 0);
        let maxXp = toFiniteNonNegative(tierData?.xpMax, minXp);
        if (minXp > maxXp) {
            [minXp, maxXp] = [maxXp, minXp];
        }

        const span = Math.max(0, Math.floor(maxXp) - Math.floor(minXp));
        const base = Math.floor(minXp) + (span > 0 ? Math.floor(Math.random() * (span + 1)) : 0);
        return Math.max(0, Math.floor(base * mult));
    }

    applyElementalProfile() {
        const profile = this._tierData()?.tierData?.profile || {};
        this.weaknesses = Array.isArray(profile.weak) ? [...profile.weak] : [];
        this.resistances = Array.isArray(profile.resist) ? [...profile.resist] : [];
        this.immunities = Array.isArray(profile.immune) ? [...profile.immune] : [];
    }

    evaluateElementalEffect(el) {
        const candidates = normalizeElementList(el);
        if (candidates.length === 0) {
            return { type: "NORMAL", multiplier: 1.0, message: "" };
        }

        const immunities = Array.isArray(this.immunities) ? this.immunities : [];
        const resistances = Array.isArray(this.resistances) ? this.resistances : [];
        const weaknesses = Array.isArray(this.weaknesses) ? this.weaknesses : [];

        for (const name of candidates) {
            if (immunities.includes(name)) {
                return { type: "IMMUNE", multiplier: 0.0, message: "Blocked" };
            }
        }
        for (const name of candidates) {
            if (resistances.includes(name)) {
                return { type: "RESIST", multiplier: 0.5, message: "Resisted" };
            }
        }
        for (const name of candidates) {
            if (weaknesses.includes(name)) {
                return { type: "WEAK", multiplier: 1.5, message: "Weak" };
            }
        }

        return { type: "NORMAL", multiplier: 1.0, message: "" };
    }

    // ctx: { grid, party, allies, availableActions, manaPool }
    takeTurn(ctx) { return FoeAIController.takeTurn(this, ctx); }
}
