import { Elements } from "./elements.js";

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

export class MaskedRider {
    constructor(id, registryData = {}) {
        const safeRegistry = registryData && typeof registryData === "object" ? registryData : {};
        this.id = id;
        this.name = safeRegistry.name ?? id;
        this.codename = safeRegistry.codename ?? safeRegistry.name ?? id;
        this.level = 1;
        this.xp = 0;

        this.coefficients = {
            a: toFiniteNumber(safeRegistry.coefficients?.a, 1),
            b: toFiniteNumber(safeRegistry.coefficients?.b, 1),
            c: toFiniteNumber(safeRegistry.coefficients?.c, 1)
        };
        this.a = this.coefficients.a;
        this.b = this.coefficients.b;
        this.c = this.coefficients.c;

        this.curvePowerFactor = this.calculateCurvePower();
        this.baseElement = safeRegistry.elements || Elements.PHYSICAL.name;
        this.elements = this.baseElement;
        this.allowedElements = Array.isArray(safeRegistry.allowedElements)
            ? [...safeRegistry.allowedElements]
            : [];

        if (safeRegistry.forms && typeof safeRegistry.forms === "object") {
            this.hasForms = true;
            this.forms = safeRegistry.forms;
            const defaultFormKey = Object.keys(this.forms)[0] ?? null;
            this.activeFormKey = defaultFormKey;

            const initialForm = defaultFormKey ? this.forms[defaultFormKey] : null;
            this.statAffinities = {
                ...(initialForm?.statWeight ?? initialForm?.statAffinities ?? {})
            };
            if (initialForm?.elements) {
                this.elements = initialForm.elements;
            }
            if (Array.isArray(initialForm?.allowedElements)) {
                this.allowedElements = [...initialForm.allowedElements];
            }
        } else {
            this.hasForms = false;
            this.forms = null;
            this.activeFormKey = null;
            this.statAffinities = {
                ...(safeRegistry.statAffinities ?? safeRegistry.statWeight ?? {
                    strength: 1.0,
                    defense: 1.0,
                    magic: 1.0,
                    ward: 1.0,
                    speed: 1.0
                })
            };
        }

        const baseStatBaseline = 3;
        this.baseStats = {
            strength: baseStatBaseline,
            defense: baseStatBaseline,
            magic: baseStatBaseline,
            ward: baseStatBaseline,
            speed: baseStatBaseline
        };

        this.strength = baseStatBaseline;
        this.defense = baseStatBaseline;
        this.magic = baseStatBaseline;
        this.ward = baseStatBaseline;
        this.speed = baseStatBaseline;

        this.statAccumulators = {
            strength: baseStatBaseline / (toFiniteNumber(this.statAffinities.strength, 1.0) || 1.0),
            defense: baseStatBaseline / (toFiniteNumber(this.statAffinities.defense, 1.0) || 1.0),
            magic: baseStatBaseline / (toFiniteNumber(this.statAffinities.magic, 1.0) || 1.0),
            ward: baseStatBaseline / (toFiniteNumber(this.statAffinities.ward, 1.0) || 1.0),
            speed: baseStatBaseline / (toFiniteNumber(this.statAffinities.speed, 1.0) || 1.0)
        };

        this.maxHp = this.calculateMaxHpForLevel(1);
        this.hp = this.maxHp;

        this.isDefeated = false;
        this.hasBonusAction = false;

        // --- STATUS & BUFF TRACKING (3-Round Durations) ---
        this.activeBuffs = []; // Array of { stat, modifier, duration }
        this.extraMovementTiles = 0; // For Strike's speed buff
    }

    /**
     * Validates element against the active form or registry's allowed list.
     */
    setElement(elementName) {
        if (!Array.isArray(this.allowedElements) || this.allowedElements.length === 0) {
            console.warn(`${this.codename}'s current form (${this.activeFormKey}) does not support elemental infusion.`);
            return false;
        }

        if (!this.allowedElements.includes(elementName)) {
            console.warn(`${elementName} is not accessible in ${this.activeFormKey} form.`);
            return false;
        }

        this.elements = elementName;
        console.log(`${this.codename} successfully infused active element: ${elementName}`);
        return true;
    }

    transform(formKey) {
        if (!this.hasForms || !this.forms || !this.forms[formKey]) return false;

        const targetForm = this.forms[formKey];
        const newAffinities = {
            ...(targetForm.statWeight ?? targetForm.statAffinities ?? {})
        };

        this.activeFormKey = formKey;
        this.statAffinities = newAffinities;

        // 1. Update allowed elements pool based on the form configuration
        this.allowedElements = Array.isArray(targetForm.allowedElements)
            ? [...targetForm.allowedElements]
            : [];

        // 2. Base form or element-less forms fall back to baseElement / Physical string
        if (targetForm.elements === null || targetForm.elements === undefined || this.allowedElements.length === 0) {
            this.elements = targetForm.elements || this.baseElement || Elements.PHYSICAL.name;
            console.log(`${this.codename} transformed into ${targetForm.formName || formKey}. Elemental infusion reset to ${this.elements}.`);
        } else {
            if (!this.allowedElements.includes(this.elements)) {
                this.elements = this.allowedElements[0];
            }
            console.log(`${this.codename} transformed into ${targetForm.formName || formKey}. Allowed elements updated.`);
        }

        const changesStatsImmediately = (this.codename === "Star" || this.codename === "Echo");
        if (changesStatsImmediately) {
            this.updateAllStats();
        } else {
            this.statAccumulators.strength = this.strength / (toFiniteNumber(newAffinities.strength, 1.0) || 1.0);
            this.statAccumulators.defense  = this.defense  / (toFiniteNumber(newAffinities.defense, 1.0) || 1.0);
            this.statAccumulators.magic    = this.magic    / (toFiniteNumber(newAffinities.magic, 1.0) || 1.0);
            this.statAccumulators.ward     = this.ward     / (toFiniteNumber(newAffinities.ward, 1.0) || 1.0);
            this.statAccumulators.speed    = this.speed    / (toFiniteNumber(newAffinities.speed, 1.0) || 1.0);
            this.maxHp = this.calculateMaxHpForLevel(this.level);
            this.hp = Math.min(this.maxHp, Math.max(0, this.hp));
        }

        return true;
    }

    // --- 3-ROUND BUFF / DEBUFF SYSTEM ---

    applyBuff(stat, modifier, duration = 3) {
        const safeMod = toFiniteNumber(modifier, 0);
        const safeDur = Math.max(1, Math.floor(toFiniteNumber(duration, 3)));
        if (!stat || safeMod === 0) return;

        this.activeBuffs.push({ stat, modifier: safeMod, duration: safeDur });
        this.updateAllStats();
        console.log(`${this.codename}'s ${stat} boosted by ${safeMod} for ${safeDur} rounds.`);
    }

    tickBuffs() {
        let changed = false;
        this.activeBuffs.forEach(buff => {
            buff.duration--;
        });
        this.activeBuffs = this.activeBuffs.filter(buff => {
            if (buff.duration <= 0) {
                changed = true;
                console.log(`${this.codename}'s buff to ${buff.stat} has worn off.`);
                return false;
            }
            return true;
        });
        if (this.extraMovementTiles > 0) {
            this.extraMovementTiles--;
        }
        if (changed) {
            this.updateAllStats();
        }
    }

    // --- CHARACTER SPECIAL SUPPORT ACTIONS ---

    static supportAce(targetAlly) {
        if (!targetAlly || typeof targetAlly.applyBuff !== "function") return;
        targetAlly.applyBuff("defense", 0.25, 3);
    }

    static supportBlazE(targetAlly) {
        if (!targetAlly || typeof targetAlly.applyBuff !== "function") return;
        targetAlly.applyBuff("strength", 0.25, 3);
    }

    supportRose(partyAllies = []) {
        const allies = Array.isArray(partyAllies) ? partyAllies.filter(Boolean) : [];
        if (allies.length === 0) return;

        allies.forEach(ally => ally.applyBuff?.("magic", 0.20, 3));

        const possibleStats = ["strength", "speed", "ward", "defense", "magic"];
        const chosenStat = possibleStats[Math.floor(Math.random() * possibleStats.length)];

        if (chosenStat === "magic") {
            allies.forEach(ally => ally.applyBuff?.(chosenStat, 0.15, 3));
            console.log("Rose's song rolled Magic! Boosted Magic for the entire team.");
        } else {
            const targetAlly = allies[Math.floor(Math.random() * allies.length)];
            targetAlly.applyBuff?.(chosenStat, 0.30, 3);
            console.log(`Rose's song rolled ${chosenStat}! Boosted ${chosenStat} for ${targetAlly.name}.`);
        }
    }

    static supportStrike(targetAlly) {
        if (!targetAlly || typeof targetAlly.applyBuff !== "function") return;
        targetAlly.applyBuff("speed", 0.30, 3);
        targetAlly.extraMovementTiles = (toFiniteNumber(targetAlly.extraMovementTiles, 0)) + 1;
        console.log(`${targetAlly.name} gains +1 movement tile and increased speed for 3 rounds!`);
    }

    executeStarFormAction(target) {
        if (!target || typeof target.applyBuff !== "function") {
            console.log("No valid target for special form action.");
            return;
        }
        switch (this.activeFormKey) {
            case "DRAGON":
                target.applyBuff("strength", -0.25, 3);
                break;
            case "PIXIE":
                target.applyBuff("speed", -0.25, 3);
                break;
            case "PHOENIX":
                target.applyBuff("magic", -0.25, 3);
                break;
            case "PEACOCK":
                target.applyBuff("defense", -0.25, 3);
                break;
            case "PRINCESS":
                target.applyBuff("ward", 0.30, 3);
                break;
            case "UNICORN":
                target.applyBuff("ward", -0.25, 3);
                break;
            default:
                console.log("No special form action available.");
        }
    }

    calculateCurvePower() {
        const coefficientSum = this.a + (this.b / 10) + (this.c / 100);
        return Math.min(1.5, Math.max(0.8, coefficientSum / 3.0));
    }

    getXpRequirementPerLevel(targetLevel) {
        const x = toFiniteNumber(targetLevel, 1);
        return Math.floor(this.a * Math.pow(x, 3) + this.b * Math.pow(x, 2) + this.c * x);
    }

    calculateMaxHpForLevel(targetLevel) {
        const lvl = toFiniteNumber(targetLevel, 1);
        const rawCurve = (this.a * Math.pow(lvl, 3) + this.b * Math.pow(lvl, 2) + this.c * lvl);
        const calculatedHp = Math.floor(rawCurve / 2200) + 50;
        return Math.min(999, Math.max(20, calculatedHp));
    }

    gainXp(amount) {
        const gained = toFiniteNumber(amount, NaN);
        if (!Number.isFinite(gained) || gained <= 0 || this.level >= 99) return;

        this.xp = toFiniteNumber(this.xp, 0) + gained;
        while (this.level < 99 && this.xp >= this.getXpRequirementPerLevel(this.level + 1)) {
            this.level++;
            const oldMaxHp = this.maxHp;
            this.calculateStatGrowth();
            const hpGain = this.maxHp - oldMaxHp;
            this.hp = Math.min(this.maxHp, this.hp + Math.max(0, hpGain));
        }
        if (this.level >= 99) this.level = 99;
    }

    calculateStatGrowth() {
        const baseScaling = 0.45;
        this.strength = this.updateSingleStat("strength", baseScaling);
        this.defense  = this.updateSingleStat("defense", baseScaling);
        this.magic    = this.updateSingleStat("magic", baseScaling);
        this.ward     = this.updateSingleStat("ward", baseScaling);
        this.speed    = this.updateSingleStat("speed", baseScaling);
        this.maxHp = this.calculateMaxHpForLevel(this.level);
        this.hp = Math.min(this.maxHp, Math.max(0, this.hp));
    }

    updateSingleStat(statName, baseScaling) {
        const levelProgressRatio = this.level / 99;
        const diminishingFactor = 1.0 - (levelProgressRatio * 0.6);
        const growthIncrement = toFiniteNumber(baseScaling, 0) * this.curvePowerFactor * diminishingFactor;
        this.statAccumulators[statName] = toFiniteNumber(this.statAccumulators[statName], 0) + growthIncrement;

        const affinity = toFiniteNumber(this.statAffinities[statName], 1.0);
        let finalStat = Math.floor(this.statAccumulators[statName] * affinity);

        const totalBuffMod = this.activeBuffs
            .filter(b => b && b.stat === statName)
            .reduce((sum, b) => sum + toFiniteNumber(b.modifier, 0), 0);

        if (totalBuffMod !== 0) {
            finalStat = Math.floor(finalStat * (1 + totalBuffMod));
        }
        return Math.min(99, Math.max(1, finalStat));
    }

    updateAllStats() {
        this.strength = this.updateSingleStat("strength", 0);
        this.defense  = this.updateSingleStat("defense", 0);
        this.magic    = this.updateSingleStat("magic", 0);
        this.ward     = this.updateSingleStat("ward", 0);
        this.speed    = this.updateSingleStat("speed", 0);
        this.maxHp = this.calculateMaxHpForLevel(this.level);
        this.hp = Math.min(this.maxHp, Math.max(0, this.hp));
    }
}