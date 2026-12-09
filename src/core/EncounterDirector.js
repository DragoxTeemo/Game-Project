import { Virus } from "../entities/Virus.js";
import { FoeArchetypes, FoeTiers } from "../data/foeConfig.js";
import { isAlive } from "../data/UnitState.js";

const TIER_ORDER = [FoeTiers.RED, FoeTiers.BLUE, FoeTiers.BLACK, FoeTiers.SILVER];
const ARCHETYPES = [FoeArchetypes.VIRION, FoeArchetypes.AIRBORNE, FoeArchetypes.CYTOPATH];

export function calculateGroupAverageLevel(party = []) {
    const members = (Array.isArray(party) ? party : []).filter(isAlive);
    if (members.length === 0) return 1;
    return Math.max(1, Math.floor(members.reduce((sum, member) => sum + (Number(member.level) || 1), 0) / members.length));
}

export function distributeAdjustedEXP(totalXpPool, activeParty = [], benchedParty = [], benchShareRatio = 0.5) {
    const pool = Math.max(0, Math.floor(Number(totalXpPool) || 0));
    const active = (Array.isArray(activeParty) ? activeParty : []).filter(Boolean);
    const benched = (Array.isArray(benchedParty) ? benchedParty : []).filter(Boolean);
    const ratio = Math.max(0, Math.min(1, Number(benchShareRatio) || 0));
    const benchPool = benched.length ? Math.floor(pool * ratio) : 0;
    const activePool = pool - benchPool;
    const recipients = [];

    const award = (units, share) => {
        if (!units.length || share <= 0) return;
        const each = Math.floor(share / units.length);
        let remainder = share - each * units.length;
        for (const unit of units) {
            const amount = each + (remainder-- > 0 ? 1 : 0);
            if (amount > 0 && typeof unit.gainXp === "function") {
                unit.gainXp(amount);
                recipients.push({ unit, amount });
            }
        }
    };

    award(active, activePool);
    award(benched, benchPool);
    return { distributed: recipients.reduce((sum, row) => sum + row.amount, 0), recipients };
}

/** Creates room foes from an explicit room encounter or a level-scaled default. */
export class EncounterDirector {
    static generateRoomEncounter(groupLevel = 1, roomNode = null) {
        const explicit = roomNode?.encounter;
        if (Array.isArray(explicit)) return explicit;
        if (Array.isArray(explicit?.enemies)) return explicit.enemies;

        const level = Math.max(1, Math.min(99, Math.floor(Number(groupLevel) || 1)));
        const tierIndex = TIER_ORDER.reduce((index, tier, i) => level >= [1, 8, 25, 45][i] ? i : index, 0);
        const count = Math.max(1, Math.min(4, Number(roomNode?.enemyCount) || (level >= 20 ? 3 : level >= 8 ? 2 : 1)));
        return Array.from({ length: count }, (_, index) => {
            const seed = Number.isFinite(Number(roomNode?.seed)) ? Math.floor(Number(roomNode.seed)) : 0;
            const archetypeIndex = ((seed + index) % ARCHETYPES.length + ARCHETYPES.length) % ARCHETYPES.length;
            const archetype = ARCHETYPES[archetypeIndex];
            const title = `${TIER_ORDER[tierIndex]} ${archetype.replace(/s$/, "")} ${index + 1}`;
            return new Virus(title, archetype, TIER_ORDER[tierIndex], level);
        });
    }

    static distributeAdjustedEXP(totalXpPool, activeParty, benchedParty, benchShareRatio) {
        return distributeAdjustedEXP(totalXpPool, activeParty, benchedParty, benchShareRatio);
    }
}
